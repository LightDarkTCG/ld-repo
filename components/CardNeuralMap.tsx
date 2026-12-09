import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { 
  Network, Zap, Sparkles, Filter, ZoomIn, ZoomOut, RotateCcw, 
  Play, Pause, Eye, Plus, Trash2, X, ChevronRight, ChevronDown, Info, 
  Layers, Shield, Sword, Box, Search, ArrowRight, Check, Sparkle,
  Maximize2, LayoutGrid, Orbit, Columns3, Lock, Unlock, Link2
} from 'lucide-react';
import { CardData, CardType } from '../types';
import { compareCardCodes, isHeroGroupValid, isModernCard } from '../deckUtils';

export type InteractionType = 'same_name' | 'effect_interaction' | 'same_archetype' | 'same_collection' | 'custom';
export type LayoutMode = 'orbits' | 'grid' | 'types';

export interface NeuralLink {
  id: string;
  sourceId: string;
  targetId: string;
  type: InteractionType;
  archetype?: string;
  label: string;
  strength: number; // 1 to 3
  color: string;
  pulseOffset: number;
}

export interface NeuralNode {
  id: string;
  card: CardData;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  radius: number; // approximate bounding radius for physics
  type: CardType;
  isDeck: boolean;
  isHero: boolean;
  color: string;
  glowColor: string;
  borderColor: string;
  connectionsCount: number;
}

export type NeuralFilterType = 'Todos' | 'Combatente' | 'Herói' | 'Equipamento' | 'Efeito' | 'Arquétipos' | 'Nome';
export const NEURAL_FILTERS: NeuralFilterType[] = ['Todos', 'Combatente', 'Herói', 'Equipamento', 'Efeito', 'Arquétipos', 'Nome'];

export interface SuggestedSynergyCard {
  card: CardData;
  score: number;
  interactionCount: number;
  interactionScore: number;
  reasons: string[];
  matchedArchetypes?: string[];
  matchedPrincipalKeywords?: string[];
}

interface CardNeuralMapProps {
  deck: CardData[];
  sideDeck?: CardData[];
  allCards: CardData[];
  onInspectCard: (card: CardData) => void;
  onAddToDeck: (card: CardData) => void;
  onRemoveFromDeck: (index: number) => void;
  onLoadSampleDeck?: (name: string) => void;
  onClearDeck?: () => void;
}

// Colors for card types:
// Herói = Vermelho, Combatente = Azul, Equipamento = Verde, Efeito = Roxo
const TYPE_COLORS: Record<CardType, { color: string; glow: string; border: string; bgBadge: string; textBadge: string }> = {
  'Herói': { 
    color: '#ef4444', 
    glow: 'rgba(239, 68, 68, 0.75)', 
    border: '#ef4444', 
    bgBadge: 'rgba(239, 68, 68, 0.2)', 
    textBadge: '#fca5a5' 
  },
  'Combatente': { 
    color: '#3b82f6', 
    glow: 'rgba(59, 130, 246, 0.75)', 
    border: '#3b82f6', 
    bgBadge: 'rgba(59, 130, 246, 0.2)', 
    textBadge: '#93c5fd' 
  },
  'Equipamento': { 
    color: '#10b981', 
    glow: 'rgba(16, 185, 129, 0.75)', 
    border: '#10b981', 
    bgBadge: 'rgba(16, 185, 129, 0.2)', 
    textBadge: '#86efac' 
  },
  'Efeito': { 
    color: '#a855f7', 
    glow: 'rgba(168, 85, 247, 0.75)', 
    border: '#a855f7', 
    bgBadge: 'rgba(168, 85, 247, 0.2)', 
    textBadge: '#d8b4fe' 
  },
  'Token': {
    color: '#c8a252',
    glow: 'rgba(200, 162, 82, 0.75)',
    border: '#c8a252',
    bgBadge: 'rgba(200, 162, 82, 0.2)',
    textBadge: '#e8c367'
  }
};

// Colors for link interaction types
const LINK_COLORS: Record<InteractionType, { color: string; glow: string; label: string }> = {
  same_name: { color: '#f59e0b', glow: 'rgba(245, 158, 11, 0.85)', label: 'Mesmo Nome / Palavra-Chave' },
  effect_interaction: { color: '#06b6d4', glow: 'rgba(6, 182, 212, 0.85)', label: 'Interação de Efeito' },
  same_archetype: { color: '#a855f7', glow: 'rgba(168, 85, 247, 0.75)', label: 'Mesmo Arquétipo' },
  same_collection: { color: '#6366f1', glow: 'rgba(99, 102, 241, 0.5)', label: 'Mesma Coleção' },
  custom: { color: '#10b981', glow: 'rgba(16, 185, 129, 0.85)', label: 'Ligação Customizada' }
};

export const STRUCTURAL_DECKS = [
  { id: 'Insanis', name: 'Insanis' },
  { id: 'Príncipe do Macroverso', name: 'Príncipe do Macroverso' },
  { id: 'Herdeiro do Caos', name: 'Herdeiro do Caos' },
  { id: 'Mechs e Mangas', name: 'Mechs e Mangas' },
  { id: 'Mundo em Chamas', name: 'Mundo em Chamas' },
  { id: 'Corruptor Profano', name: 'Corruptor Profano' },
  { id: 'O Escolhido', name: 'O Escolhido' },
  { id: 'Deusa da Lua', name: 'Deusa da Lua' },
  { id: 'Invasão do Caos', name: 'Invasão do Caos' },
];

// Palavras-chave principais exigidas pelo usuário:
// "Mesmo nome somente se for o nome principal, exemplo: Jim, Spear, Aventureiro, que são nomes palavras chave."
export const PRINCIPAL_KEYWORDS = [
  'Jim', 'Spear', 'Aventureiro', 'Aventureira',
  'Jenos', 'Mahina', 'Otto', 'Asmonious', 'Vellret', 'Velrret',
  'Selena', 'Salazar', 'Donnie', 'Blair', 'Kiara', 'Hyummeng',
  'Till Von Linden', 'Von Linden', 'Criven', 'Kevin', 'Argor', 'Ikari', 
  'Dalvo', 'Solus', 'Arqcuia', 'Goor', 'Talenia',
  'Karn', 'Viorie', 'Sábio', 'Errante',
  'Destinado', 'Destinada', 'Gema Macroversal', 'Crueldade', 'Conceito Caos',
  'Valquíria', 'Lorde', 'Corrompido', 'Corrompida', 'Sanguinário', 'Sanguinária',
  'Caótico', 'Caótica'
];

export const CANONICAL_KEYWORD_MAP: Record<string, string> = {
  'destinado': 'Destinado(a)',
  'destinada': 'Destinado(a)',
  'aventureiro': 'Aventureiro(a)',
  'aventureira': 'Aventureiro(a)',
  'corrompido': 'Corrompido(a)',
  'corrompida': 'Corrompido(a)',
  'sanguinario': 'Sanguinário(a)',
  'sanguinário': 'Sanguinário(a)',
  'sanguinaria': 'Sanguinário(a)',
  'sanguinária': 'Sanguinário(a)',
  'caotico': 'Caótico(a)',
  'caótico': 'Caótico(a)',
  'caotica': 'Caótico(a)',
  'caótica': 'Caótico(a)',
  'till von linden': 'Von Linden',
  'von linden': 'Von Linden',
  'velrret': 'Vellret',
  'vellret': 'Vellret'
};

export function normalizeText(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function cleanForMatching(str: string): string {
  if (!str) return '';
  const norm = normalizeText(str);
  return (' ' + norm.replace(/[^a-z0-9]/g, ' ') + ' ').replace(/\s+/g, ' ');
}

export function getBaseCardName(name: string): string {
  return normalizeText(name)
    .replace(/\s*\((alt|skin|promo|evento|variante|moderno|legado|beta)[^)]*\)/gi, '')
    .trim();
}

export function extractPrincipalIdentities(name?: string): string[] {
  if (!name || typeof name !== 'string') return [];
  const result = new Set<string>();
  const cleanedName = cleanForMatching(name);

  for (const kw of PRINCIPAL_KEYWORDS) {
    const cleanedKw = cleanForMatching(kw).trim();
    if (cleanedKw && cleanedName.includes(` ${cleanedKw} `)) {
      const canon = CANONICAL_KEYWORD_MAP[kw.toLowerCase()] || kw;
      result.add(canon);
    }
  }

  if (name.includes(' - ')) {
    const prefix = name.split(' - ')[0].trim();
    const cleanedPrefix = cleanForMatching(prefix).trim();
    const matched = PRINCIPAL_KEYWORDS.find(k => cleanForMatching(k).trim() === cleanedPrefix);
    if (matched) {
      const canon = CANONICAL_KEYWORD_MAP[matched.toLowerCase()] || matched;
      result.add(canon);
    }
  }

  return Array.from(result);
}

export function textMentionsTarget(text: string, target: string): boolean {
  if (!text || !target) return false;
  const cleanedText = cleanForMatching(text);
  const cleanedTarget = cleanForMatching(target).trim();
  if (cleanedTarget.length < 2) return false;

  // Exact word boundary match
  if (cleanedText.includes(` ${cleanedTarget} `)) return true;

  // Minor Portuguese inflection, plural, and gender variants (e.g. Mahina / Mahinas, Lúmen / Lúmeni)
  if (cleanedTarget.length >= 4) {
    if (
      cleanedText.includes(` ${cleanedTarget}s `) ||
      cleanedText.includes(` ${cleanedTarget}es `) ||
      cleanedText.includes(` ${cleanedTarget}i `) ||
      (cleanedTarget.endsWith('s') && cleanedText.includes(` ${cleanedTarget.slice(0, -1)} `)) ||
      (cleanedTarget.endsWith('i') && cleanedText.includes(` ${cleanedTarget.slice(0, -1)} `))
    ) {
      return true;
    }
  }

  return false;
}

// Calculate deterministic, beautifully spaced non-overlapping positions for cards
// REQUISITO: "cartas sem ligação nenhuma, coloque elas sempre alinhadas em cima"
function calculateLayoutPositions(
  items: Array<{ card: CardData; id: string }>, 
  mode: LayoutMode,
  connCounts: Record<string, number> = {}
): Map<string, { x: number; y: number }> {
  const positions = new Map<string, { x: number; y: number }>();
  const total = items.length;
  if (total === 0) return positions;

  // Separate cards that have no connections at all vs cards that have connections
  // Herói cards are always placed centrally
  const unconnected = items.filter(it => (connCounts[it.id] || 0) === 0 && it.card.type !== 'Herói');
  const connected = items.filter(it => (connCounts[it.id] || 0) > 0 || it.card.type === 'Herói');

  const placeConnectedItems = (list: typeof items) => {
    const subTotal = list.length;
    if (subTotal === 0) return;

    if (mode === 'grid') {
      const sorted = [...list].sort((a, b) => {
        const typeOrder: Record<string, number> = { 
          'Herói': 0, 'Combatente': 1, 'Equipamento': 2, 'Magia': 3, 'Intervenção': 4, 'Terreno': 5 
        };
        const orderA = typeOrder[a.card.type] ?? 9;
        const orderB = typeOrder[b.card.type] ?? 9;
        if (orderA !== orderB) return orderA - orderB;
        return (a.card.name || '').localeCompare(b.card.name || '');
      });

      const cols = Math.min(8, Math.max(5, Math.ceil(Math.sqrt(subTotal * 1.2))));
      const colSpacing = 48;
      const rowSpacing = 62;

      sorted.forEach((item, index) => {
        const col = index % cols;
        const row = Math.floor(index / cols);
        const x = (col - (cols - 1) / 2) * colSpacing;
        const y = (row - (Math.ceil(subTotal / cols) - 1) / 2) * rowSpacing + 20;
        positions.set(item.id, { x, y });
      });
      return;
    }

    if (mode === 'types') {
      const groups: Record<string, typeof list> = {
        'Herói': [],
        'Combatente': [],
        'Equipamento': [],
        'Efeito': [],
        'Magia': [],
        'Intervenção': [],
        'Outros': []
      };

      list.forEach(item => {
        if (groups[item.card.type]) {
          groups[item.card.type].push(item);
        } else {
          groups['Outros'].push(item);
        }
      });

      const activeGroups = Object.entries(groups).filter(([_, l]) => l.length > 0);
      const groupCount = activeGroups.length;
      const colSpacing = 70;
      const rowSpacing = 44;

      activeGroups.forEach(([_, groupItems], colIdx) => {
        const colX = (colIdx - (groupCount - 1) / 2) * colSpacing;
        groupItems.sort((a, b) => (a.card.name || '').localeCompare(b.card.name || ''));

        // Prevent excessively tall columns by splitting groups > 7 into 2 side-by-side sub-columns
        if (groupItems.length > 7) {
          const half = Math.ceil(groupItems.length / 2);
          groupItems.forEach((item, idx) => {
            const subCol = idx >= half ? 1 : 0;
            const subRow = idx >= half ? idx - half : idx;
            const x = colX + (subCol === 0 ? -18 : 18);
            const y = (subRow - (half - 1) / 2) * rowSpacing + 20;
            positions.set(item.id, { x, y });
          });
        } else {
          groupItems.forEach((item, rowIdx) => {
            const rowY = (rowIdx - (groupItems.length - 1) / 2) * rowSpacing + 20;
            positions.set(item.id, { x: colX, y: rowY });
          });
        }
      });
      return;
    }

    // Mode: 'orbits'
    const heroes = list.filter(i => i.card.type === 'Herói');
    const nonHeroes = list.filter(i => i.card.type !== 'Herói');

    nonHeroes.sort((a, b) => {
      const archA = a.card.archetype || 'Z';
      const archB = b.card.archetype || 'Z';
      if (archA !== archB) return archA.localeCompare(archB);
      return (a.card.name || '').localeCompare(b.card.name || '');
    });

    const centerY = 20;
    if (heroes.length === 1) {
      positions.set(heroes[0].id, { x: 0, y: centerY });
    } else if (heroes.length > 1) {
      const heroRadius = Math.max(24, Math.min(48, heroes.length * 9));
      heroes.forEach((h, i) => {
        const angle = (i / heroes.length) * Math.PI * 2 - Math.PI / 2;
        positions.set(h.id, {
          x: Math.cos(angle) * heroRadius,
          y: centerY + Math.sin(angle) * heroRadius
        });
      });
    }

    const remaining = [...nonHeroes];
    // Compact, beautifully spaced orbit rings so cards NEVER appear far away
    const ringConfigs = [
      { radius: heroes.length > 2 ? 95 : 78, capacity: 8 },
      { radius: heroes.length > 2 ? 155 : 138, capacity: 14 },
      { radius: heroes.length > 2 ? 215 : 198, capacity: 20 },
      { radius: heroes.length > 2 ? 265 : 248, capacity: 26 }
    ];

    let currentRingIdx = 0;
    while (remaining.length > 0 && currentRingIdx < ringConfigs.length) {
      const ring = ringConfigs[currentRingIdx];
      const countInRing = Math.min(ring.capacity, remaining.length);
      const cardsInThisRing = remaining.splice(0, countInRing);
      const angleOffset = currentRingIdx * 0.35;

      cardsInThisRing.forEach((item, i) => {
        const angle = (i / countInRing) * Math.PI * 2 + angleOffset;
        positions.set(item.id, {
          x: Math.cos(angle) * ring.radius,
          y: centerY + Math.sin(angle) * ring.radius
        });
      });

      currentRingIdx++;
    }

    if (remaining.length > 0) {
      const lastRadius = heroes.length > 2 ? 260 : 245;
      remaining.forEach((item, i) => {
        const angle = (i / remaining.length) * Math.PI * 2;
        positions.set(item.id, {
          x: Math.cos(angle) * lastRadius,
          y: centerY + Math.sin(angle) * lastRadius
        });
      });
    }
  };

  // 1. Place connected cards according to mode
  placeConnectedItems(connected);

  // 2. REQUISITO: "cartas sem ligação nenhuma, coloque elas sempre alinhadas em cima"
  // Posicionamento próximo e harmônico logo acima da rede conectada
  if (unconnected.length > 0) {
    const topBaseY = -185;
    const colSpacing = 38;
    const maxPerLine = 15;

    if (unconnected.length <= maxPerLine) {
      unconnected.forEach((item, idx) => {
        const x = (idx - (unconnected.length - 1) / 2) * colSpacing;
        positions.set(item.id, { x, y: topBaseY });
      });
    } else {
      unconnected.forEach((item, idx) => {
        const row = Math.floor(idx / maxPerLine);
        const col = idx % maxPerLine;
        const countInThisRow = Math.min(maxPerLine, unconnected.length - row * maxPerLine);
        const x = (col - (countInThisRow - 1) / 2) * colSpacing;
        const y = topBaseY - row * 44;
        positions.set(item.id, { x, y });
      });
    }
  }

  return positions;
}

// Global Image Cache across renders and mounts for instantaneous rendering
export const GLOBAL_NEURAL_IMAGE_CACHE = new Map<string, HTMLImageElement>();

export function getOrCreateNeuralImage(url?: string, onLoadCallback?: () => void): HTMLImageElement | null {
  if (!url) return null;
  const existing = GLOBAL_NEURAL_IMAGE_CACHE.get(url);
  if (existing) {
    if (existing.complete && existing.naturalWidth > 0) return existing;
    if (onLoadCallback) {
      const prevOnload = existing.onload;
      existing.onload = (e) => {
        if (typeof prevOnload === 'function') (prevOnload as any)(e);
        onLoadCallback();
      };
    }
    return null;
  }
  const img = new Image();
  img.referrerPolicy = 'no-referrer';
  img.decoding = 'async';
  if (onLoadCallback) {
    img.onload = onLoadCallback;
  }
  img.src = url;
  GLOBAL_NEURAL_IMAGE_CACHE.set(url, img);
  return null;
}

export const CardNeuralMap: React.FC<CardNeuralMapProps> = ({
  deck,
  sideDeck = [],
  allCards,
  onInspectCard,
  onAddToDeck,
  onRemoveFromDeck,
  onLoadSampleDeck,
  onClearDeck
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Clear confirmation state
  const [confirmClear, setConfirmClear] = useState<boolean>(false);

  const handleClearMap = () => {
    if (onClearDeck) {
      onClearDeck();
    } else {
      for (let i = deck.length - 1; i >= 0; i--) {
        onRemoveFromDeck(i);
      }
    }
    setSelectedNodeId(null);
    setLinkingSourceNodeId(null);
    setConfirmClear(false);
  };

  // Viewport / Camera state
  const [camera, setCamera] = useState({ x: 0, y: 0, zoom: 1 });
  const [isDraggingCanvas, setIsDraggingCanvas] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [draggedNodeId, setDraggedNodeId] = useState<string | null>(null);
  
  // Selection, layout and physics state
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('orbits');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  // Physics is permanently disabled per user requirement: "NAO QUERO AS CARTAS ANDANDO PELO MAPA"

  // Suggested Cards Drawer State (User requested: "Sugerir cartas = mostrar lista de cartas em vez de adicionar elas diretamente")
  const [showSuggestionsDrawer, setShowSuggestionsDrawer] = useState(false);
  const [suggestionSearch, setSuggestionSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<NeuralFilterType>('Todos');
  const [showStructuralMenu, setShowStructuralMenu] = useState(false);

  // Custom Links state (REQUISITO: "fazer ligação customizadas")
  const [customLinks, setCustomLinks] = useState<Array<{ id: string; sourceId: string; targetId: string; label?: string }>>([]);
  const [isLinkingMode, setIsLinkingMode] = useState<boolean>(false);
  const [linkingSourceNodeId, setLinkingSourceNodeId] = useState<string | null>(null);

  // Quick Add Card Modal (REQUISITO: "adicionar carta clicando em areas vazias do mapa")
  const [quickAddModal, setQuickAddModal] = useState<{ isOpen: boolean; x: number; y: number } | null>(null);
  const [quickAddSearch, setQuickAddSearch] = useState('');
  const [quickAddTypeFilter, setQuickAddTypeFilter] = useState<string>('Todos');
  const mouseDownPosRef = useRef<{ x: number; y: number; time: number }>({ x: 0, y: 0, time: 0 });

  // Link type filters
  const [activeLinkFilters, setActiveLinkFilters] = useState<Record<InteractionType, boolean>>({
    same_name: true,
    effect_interaction: true,
    same_archetype: true,
    same_collection: false,
    custom: true
  });
  // Archetype connection filter (REQUISITO: "adicione o filtro de arquetipo na ligação de arquétipos")
  const [selectedArchetypeLinkFilter, setSelectedArchetypeLinkFilter] = useState<string>('Todos');

  // Global Image Cache across renders and mounts
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  // Nodes and simulation ref
  const nodesRef = useRef<NeuralNode[]>([]);
  const linksRef = useRef<NeuralLink[]>([]);
  const animFrameRef = useRef<number | null>(null);

  // Pre-load images for cards and re-render on load
  const triggerRepaint = useCallback(() => {
    // triggers canvas redraw
  }, []);

  // Archetypes available among deck cards for link filtering
  const availableLinkArchetypes = useMemo(() => {
    const archSet = new Set<string>();
    deck.forEach(c => {
      (c?.archetype || '').split('/').map(a => a.trim()).filter(a => a && a !== 'Desconhecido').forEach(a => archSet.add(a));
    });
    return Array.from(archSet).sort();
  }, [deck]);

  // Check if a link is active based on type filters and archetype filter
  const isLinkActive = useCallback((link: NeuralLink) => {
    if (!activeLinkFilters[link.type]) return false;
    if (link.type === 'same_archetype' && selectedArchetypeLinkFilter !== 'Todos') {
      return link.archetype === selectedArchetypeLinkFilter;
    }
    return true;
  }, [activeLinkFilters, selectedArchetypeLinkFilter]);

  useEffect(() => {
    const cardsToPreload = [...deck, ...sideDeck];
    cardsToPreload.forEach(card => {
      if (card.imageUrl) {
        let img = GLOBAL_NEURAL_IMAGE_CACHE.get(card.imageUrl);
        if (!img) {
          img = new Image();
          img.referrerPolicy = 'no-referrer';
          img.decoding = 'async';
          img.onload = () => {
            imageCacheRef.current.set(card.imageUrl!, img!);
          };
          img.src = card.imageUrl;
          GLOBAL_NEURAL_IMAGE_CACHE.set(card.imageUrl, img);
        } else if (img.complete && img.naturalWidth > 0) {
          imageCacheRef.current.set(card.imageUrl, img);
        } else {
          const prevOnload = img.onload;
          img.onload = (e) => {
            if (typeof prevOnload === 'function') (prevOnload as any)(e);
            imageCacheRef.current.set(card.imageUrl!, img!);
          };
        }
      }
    });
  }, [deck, sideDeck]);

  // Active deck cards representation
  // REQUISITOS DO USUÁRIO:
  // - "COLOQUE SOMENTE AS MODERNAS" (se houver versão moderna, exiba estritamente a moderna e descarte legado)
  // - "nada de carta repetida" (máximo 1 cópia por carta por nome no mapa neural)
  // - Exibir todas as 30 cartas do deck estrutural
  const activeDeckCards = useMemo(() => {
    if (!deck || deck.length === 0) return [];

    // 1. Group deck cards by normalized name
    const byName = new Map<string, CardData>();
    deck.forEach(c => {
      if (!c) return;
      const key = normalizeText(c.name || '');
      if (!byName.has(key)) {
        let chosen = c;
        // Se a carta for Legado, verificar se existe versão moderna correspondente em allCards
        if (!isModernCard(chosen)) {
          const modernMatch = allCards.find(ac => 
            isModernCard(ac) && 
            normalizeText(ac.name) === key && 
            (!ac.collection || !c.collection || ac.collection === c.collection)
          );
          if (modernMatch) {
            chosen = modernMatch;
          }
        }
        byName.set(key, chosen);
      } else {
        // Se a já cadastrada for Legado e a atual for Moderno, faz o upgrade para a versão Moderna
        const existing = byName.get(key)!;
        if (!isModernCard(existing) && isModernCard(c)) {
          byName.set(key, c);
        }
      }
    });

    const uniqueCards = Array.from(byName.values()).sort((a, b) => compareCardCodes(a.code, b.code));

    return uniqueCards.map((card, index) => ({
      card,
      id: `deck-${card.code}-${index}`,
      isDeck: true
    }));
  }, [deck, allCards]);

  // Calculate intelligent suggestions list based on current deck synergies
  // REGRAS DO USUÁRIO:
  // - NÃO SUGERIR CARTAS QUE SÃO SKIN OU ARTES ALTERNATIVAS DE CARTAS QUE JÁ ESTÃO NO DECK
  // - NÃO SUGERIR OUTROS HERÓIS QUE NÃO INTERAGEM COM O HERÓI ATUAL DO DECK
  const suggestedSynergyCards = useMemo(() => {
    if (!deck || deck.length === 0 || !allCards) return [];
    
    const deckCodes = new Set(deck.map(c => c?.code).filter(Boolean));
    const deckExactNames = new Set(deck.map(c => normalizeText(c?.name || '')));
    const deckBaseNames = new Set(deck.map(c => getBaseCardName(c?.name || '')));
    const deckHeroes = deck.filter(c => c?.type === 'Herói');

    const deckArchetypes: Set<string> = new Set(
      deck.flatMap(c => (c?.archetype || '').split('/').map(a => a.trim()).filter(Boolean))
    );
    const deckPrincipalKeywords: string[] = Array.from(
      new Set(deck.flatMap(c => extractPrincipalIdentities(c?.name)))
    );
    const deckCardsNormalized = deck.map(c => ({
      name: normalizeText(c?.name || ''),
      desc: c?.description || '',
      card: c
    }));

    const scored: SuggestedSynergyCard[] = [];

    allCards.forEach(candidate => {
      if (!candidate || !candidate.code) return;

      // 1. Já está no deck por código
      if (deckCodes.has(candidate.code)) return;

      // 2. REGRA: NAO SUGERIR CARTAS QUE SAO SKIN OU ARTES ALTERNATIVAS DE CARTAS QUE JÁ ESTAO NO DECK
      const candNormName = normalizeText(candidate.name || '');
      const candBaseName = getBaseCardName(candidate.name || '');
      if (deckExactNames.has(candNormName)) return;
      if (deckBaseNames.has(candBaseName)) return;

      // REGRA: Somente frame moderno (não sugerir versão legado se houver versão moderna)
      if (!isModernCard(candidate)) {
        const hasModern = allCards.some(ac => isModernCard(ac) && normalizeText(ac.name) === candNormName);
        if (hasModern) return;
      }

      // 3. REGRA: Somente 1 herói no deck principal (regras de deck build: não sugerir outros heróis que violem isHeroGroupValid)
      if (candidate.type === 'Herói' && deckHeroes.length > 0) {
        if (!isHeroGroupValid([...deckHeroes, candidate])) {
          return;
        }
        const candDesc = candidate.description || '';
        const candIdents = extractPrincipalIdentities(candidate.name);
        const candArchs = (candidate.archetype || '').split('/').map(a => a.trim()).filter(Boolean);

        const interactsWithDeckHero = deckHeroes.some(hero => {
          const heroDesc = hero.description || '';
          const heroIdents = extractPrincipalIdentities(hero.name);
          const heroArchs = (hero.archetype || '').split('/').map(a => a.trim()).filter(Boolean);

          // Candidato cita o Herói do deck ou palavra-chave do Herói
          if (textMentionsTarget(candDesc, hero.name)) return true;
          if (heroIdents.some(id => textMentionsTarget(candDesc, id))) return true;

          // Herói do deck cita o candidato ou palavra-chave do candidato
          if (textMentionsTarget(heroDesc, candidate.name)) return true;
          if (candIdents.some(id => textMentionsTarget(heroDesc, id))) return true;

          // Cita o arquétipo do herói ou herói cita o arquétipo do candidato
          if (heroArchs.some(arch => textMentionsTarget(candDesc, arch))) return true;
          if (candArchs.some(arch => textMentionsTarget(heroDesc, arch))) return true;

          // Compartilha arquétipo com o Herói
          if (candArchs.some(a => heroArchs.includes(a))) return true;

          // Parceiros Canônicos de lore
          const hNorm = normalizeText(hero.name);
          const cNorm = normalizeText(candidate.name);
          if ((hNorm.includes('otto') && cNorm.includes('asmonious')) || (hNorm.includes('asmonious') && cNorm.includes('otto'))) return true;
          if ((hNorm.includes('von linden') && cNorm.includes('selena')) || (hNorm.includes('selena') && cNorm.includes('von linden'))) return true;
          if ((hNorm.includes('conceito caos') && cNorm.includes('salazar')) || (hNorm.includes('salazar') && cNorm.includes('conceito caos'))) return true;

          return false;
        });

        if (!interactsWithDeckHero) {
          return; // Herói não interage com o herói atual: excluir da sugestão!
        }
      }

      let score = 0;
      const reasons: string[] = [];
      const matchedArchetypes: string[] = [];
      const matchedPrincipalKeywords: string[] = [];
      const interactingDeckCardCodes = new Set<string>();

      // Sinergia de Arquétipo
      const candidateArchs = (candidate.archetype || '').split('/').map(a => a.trim()).filter(Boolean);
      candidateArchs.forEach(a => {
        if (deckArchetypes.has(a)) {
          score += 8;
          matchedArchetypes.push(a);
        }
      });
      if (matchedArchetypes.length > 0) {
        reasons.push(`Mesmo Arquétipo: ${matchedArchetypes.join(', ')}`);
        deckCardsNormalized.forEach(dc => {
          const dcArchs = (dc.card.archetype || '').split('/').map(x => x.trim());
          if (candidateArchs.some(a => dcArchs.includes(a))) {
            interactingDeckCardCodes.add(dc.card.code);
          }
        });
      }

      // Sinergia de Nome Principal / Personagem (Jim, Spear, Aventureiro, etc.)
      const candidateIdents = extractPrincipalIdentities(candidate.name);
      candidateIdents.forEach(id => {
        if (deckPrincipalKeywords.includes(id)) {
          score += 12;
          matchedPrincipalKeywords.push(id);
        }
      });
      if (matchedPrincipalKeywords.length > 0) {
        reasons.push(`Mesmo Personagem Principal: ${matchedPrincipalKeywords.join(', ')}`);
        deckCardsNormalized.forEach(dc => {
          const dcIdents = extractPrincipalIdentities(dc.card.name);
          if (candidateIdents.some(id => dcIdents.includes(id))) {
            interactingDeckCardCodes.add(dc.card.code);
          }
        });
      }

      // Efeito do candidato cita cartas ou palavras-chave do deck
      const candDesc = candidate.description || '';
      deckPrincipalKeywords.forEach(id => {
        if (textMentionsTarget(candDesc, id)) {
          score += 10;
          reasons.push(`Efeito cita a palavra-chave «${id}»`);
          deckCardsNormalized.forEach(dc => {
            if (extractPrincipalIdentities(dc.card.name).includes(id)) {
              interactingDeckCardCodes.add(dc.card.code);
            }
          });
        }
      });
      deckCardsNormalized.forEach(dc => {
        if (textMentionsTarget(candDesc, dc.card.name)) {
          score += 16;
          reasons.push(`Efeito cita diretamente «${dc.card.name}»`);
          interactingDeckCardCodes.add(dc.card.code);
        }
      });

      // Cartas do deck citam o candidato ou palavras-chave dele
      deckCardsNormalized.forEach(dc => {
        candidateIdents.forEach(id => {
          if (textMentionsTarget(dc.desc, id)) {
            score += 10;
            reasons.push(`«${dc.card.name}» no deck cita «${id}»`);
            interactingDeckCardCodes.add(dc.card.code);
          }
        });
        if (textMentionsTarget(dc.desc, candidate.name)) {
          score += 16;
          reasons.push(`«${dc.card.name}» no deck cita esta carta`);
          interactingDeckCardCodes.add(dc.card.code);
        }
      });

      // Citação de Arquétipos mútuos ("tambem se citar arquétipos")
      candidateArchs.forEach(arch => {
        deckCardsNormalized.forEach(dc => {
          if (textMentionsTarget(dc.desc, arch)) {
            score += 8;
            reasons.push(`«${dc.card.name}» interage com o arquétipo «${arch}»`);
            interactingDeckCardCodes.add(dc.card.code);
          }
        });
      });
      deckArchetypes.forEach(arch => {
        if (textMentionsTarget(candDesc, arch)) {
          score += 8;
          reasons.push(`Efeito interage com o arquétipo «${arch}»`);
          deckCardsNormalized.forEach(dc => {
            if ((dc.card.archetype || '').includes(arch)) {
              interactingDeckCardCodes.add(dc.card.code);
            }
          });
        }
      });

      // Sinergia Herói + Equipamento
      if (candidate.type === 'Equipamento' && textMentionsTarget(candDesc, 'heroi') && deckHeroes.length > 0) {
        score += 7;
        reasons.push(`Equipamento compatível com o Herói do deck`);
        deckHeroes.forEach(h => interactingDeckCardCodes.add(h.code));
      }

      const interactionCount = interactingDeckCardCodes.size;
      const interactionScore = (interactionCount * 25) + score;

      if (score > 0 || interactionCount > 0) {
        scored.push({
          card: candidate,
          score,
          interactionCount,
          interactionScore,
          reasons: Array.from(new Set(reasons)),
          matchedArchetypes,
          matchedPrincipalKeywords
        });
      }
    });

    // REQUISITO: "em sugerir cartas, classifique inicialmente as cartas com maior interação com o deck para menor"
    return scored.sort((a, b) => {
      if (b.interactionScore !== a.interactionScore) {
        return b.interactionScore - a.interactionScore;
      }
      if (b.interactionCount !== a.interactionCount) {
        return b.interactionCount - a.interactionCount;
      }
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      if (b.reasons.length !== a.reasons.length) {
        return b.reasons.length - a.reasons.length;
      }
      return (a.card.name || '').localeCompare(b.card.name || '');
    });
  }, [deck, allCards]);

  // Filtered suggestions for drawer
  // Filtros= Todos, Combatente, Heroi, Equipamento, Efeito, Arquétipos, Nome
  const filteredSuggestions = useMemo(() => {
    return suggestedSynergyCards.filter(item => {
      if (!item || !item.card) return false;

      if (activeFilter === 'Combatente' && item.card.type !== 'Combatente') return false;
      if (activeFilter === 'Herói' && item.card.type !== 'Herói') return false;
      if (activeFilter === 'Equipamento' && item.card.type !== 'Equipamento') return false;
      if (activeFilter === 'Efeito' && item.card.type !== 'Efeito') return false;
      if (activeFilter === 'Arquétipos') {
        const hasArch = (item.matchedArchetypes && item.matchedArchetypes.length > 0) ||
          item.reasons.some(r => r.toLowerCase().includes('arquétipo'));
        if (!hasArch) return false;
      }
      if (activeFilter === 'Nome') {
        const hasName = (item.matchedPrincipalKeywords && item.matchedPrincipalKeywords.length > 0) ||
          item.reasons.some(r => 
            r.toLowerCase().includes('nome') || 
            r.toLowerCase().includes('personagem') || 
            r.toLowerCase().includes('palavra-chave') || 
            r.toLowerCase().includes('variante')
          );
        if (!hasName) return false;
      }

      if (suggestionSearch.trim()) {
        const query = normalizeText(suggestionSearch);
        const matchesName = normalizeText(item.card.name || '').includes(query);
        const matchesArch = normalizeText(item.card.archetype || '').includes(query);
        const matchesDesc = normalizeText(item.card.description || '').includes(query);
        return matchesName || matchesArch || matchesDesc;
      }
      return true;
    });
  }, [suggestedSynergyCards, suggestionSearch, activeFilter]);

  // Detect synergy links between deck cards
  // REGRAS DO USUÁRIO:
  // - Mesmo nome somente se for o nome principal (ex: Jim, Spear, Aventureiro)
  // - Interação somente se citar outras cartas ou palavras-chave que remetem a outras cartas, também se citar arquétipos
  const { nodesData, linksData } = useMemo(() => {
    const combinedCards = activeDeckCards;

    const links: NeuralLink[] = [];
    const linkKeys = new Set<string>();

    for (let i = 0; i < combinedCards.length; i++) {
      for (let j = i + 1; j < combinedCards.length; j++) {
        const itemA = combinedCards[i];
        const itemB = combinedCards[j];
        const cardA = itemA.card;
        const cardB = itemB.card;

        const idA = itemA.id;
        const idB = itemB.id;
        const linkPairKey = `${idA}_${idB}`;

        // 1. Mesmo Nome: ONLY if both share a principal keyword or exact duplicate card name
        const identsA = extractPrincipalIdentities(cardA.name);
        const identsB = extractPrincipalIdentities(cardB.name);
        const commonIdent = identsA.find(id => identsB.includes(id));
        const isExactSameName = normalizeText(cardA.name) === normalizeText(cardB.name);

        if (commonIdent || isExactSameName) {
          const matchLabel = commonIdent || cardA.name;
          links.push({
            id: `link-name-${linkPairKey}`,
            sourceId: idA,
            targetId: idB,
            type: 'same_name',
            label: `Mesmo Nome Principal: «${matchLabel}»`,
            strength: 2.5,
            color: LINK_COLORS.same_name.color,
            pulseOffset: Math.random() * 100
          });
          linkKeys.add(linkPairKey);
        }

        // 2. Interação: somente se citar outras cartas ou palavras chave que remetem a outras cartas, tambem se citar arquétipos
        const descA = cardA.description || '';
        const descB = cardB.description || '';
        const archsA = (cardA.archetype || '').split('/').map(a => a.trim()).filter(Boolean);
        const archsB = (cardB.archetype || '').split('/').map(a => a.trim()).filter(Boolean);

        let effectInteractionLabel = '';

        // Cita o nome da outra carta
        const aQuotesBName = textMentionsTarget(descA, cardB.name);
        const bQuotesAName = textMentionsTarget(descB, cardA.name);

        // Cita palavras-chave principais da outra carta
        const citedBKeyword = identsB.find(id => textMentionsTarget(descA, id));
        const citedAKeyword = identsA.find(id => textMentionsTarget(descB, id));

        // Cita arquétipos da outra carta ("tambem se citar arquétipos")
        const citedArchOfB = archsB.find(arch => textMentionsTarget(descA, arch));
        const citedArchOfA = archsA.find(arch => textMentionsTarget(descB, arch));

        // Interações com Herói
        const isHeroEquipCombo = 
          (cardA.type === 'Equipamento' && textMentionsTarget(descA, 'heroi') && cardB.type === 'Herói') ||
          (cardB.type === 'Equipamento' && textMentionsTarget(descB, 'heroi') && cardA.type === 'Herói');

        const isHeroInvocationSynergy = 
          ((normalizeText(descA).includes('mesmo nome do heroi') || normalizeText(descA).includes('invoque um heroi')) && cardB.type === 'Herói') ||
          ((normalizeText(descB).includes('mesmo nome do heroi') || normalizeText(descB).includes('invoque um heroi')) && cardA.type === 'Herói');

        const isRunaSynergy = 
          ((cardA.archetype?.includes('Cósmico') || normalizeText(descA).includes('runa')) && normalizeText(descB).includes('runas')) ||
          ((cardB.archetype?.includes('Cósmico') || normalizeText(descB).includes('runa')) && normalizeText(descA).includes('runas'));

        const nameANorm = normalizeText(cardA.name);
        const nameBNorm = normalizeText(cardB.name);
        const isPartnerCombo = 
          (nameANorm.includes('otto') && nameBNorm.includes('asmonious')) ||
          (nameANorm.includes('asmonious') && nameBNorm.includes('otto')) ||
          (nameANorm.includes('von linden') && nameBNorm.includes('selena')) ||
          (nameANorm.includes('selena') && nameBNorm.includes('von linden')) ||
          (nameANorm.includes('conceito caos') && nameBNorm.includes('salazar')) ||
          (nameANorm.includes('salazar') && nameBNorm.includes('conceito caos'));

        if (aQuotesBName) {
          effectInteractionLabel = `«${cardA.name}» cita «${cardB.name}» em seu efeito`;
        } else if (bQuotesAName) {
          effectInteractionLabel = `«${cardB.name}» cita «${cardA.name}» em seu efeito`;
        } else if (citedBKeyword) {
          effectInteractionLabel = `«${cardA.name}» cita a palavra-chave «${citedBKeyword}» de «${cardB.name}»`;
        } else if (citedAKeyword) {
          effectInteractionLabel = `«${cardB.name}» cita a palavra-chave «${citedAKeyword}» de «${cardA.name}»`;
        } else if (citedArchOfB) {
          effectInteractionLabel = `«${cardA.name}» cita o arquétipo «${citedArchOfB}» de «${cardB.name}»`;
        } else if (citedArchOfA) {
          effectInteractionLabel = `«${cardB.name}» cita o arquétipo «${citedArchOfA}» de «${cardA.name}»`;
        } else if (isHeroEquipCombo) {
          effectInteractionLabel = `Equipamento de sinergia com o Herói em campo`;
        } else if (isHeroInvocationSynergy) {
          effectInteractionLabel = `Efeito interage diretamente com o Herói do deck`;
        } else if (isRunaSynergy) {
          effectInteractionLabel = `Sinergia de Geração e Consumo de Runas Cósmicas`;
        } else if (isPartnerCombo) {
          effectInteractionLabel = `Parceiros Canônicos de Sinergia (Regra Especial)`;
        }

        if (effectInteractionLabel) {
          links.push({
            id: `link-eff-${linkPairKey}`,
            sourceId: idA,
            targetId: idB,
            type: 'effect_interaction',
            label: effectInteractionLabel,
            strength: 2.8,
            color: LINK_COLORS.effect_interaction.color,
            pulseOffset: Math.random() * 100
          });
          linkKeys.add(linkPairKey);
        }

        // 3. Same Archetype
        const commonArch = archsA.find(a => archsB.includes(a));

        if (commonArch && !linkKeys.has(linkPairKey)) {
          links.push({
            id: `link-arch-${linkPairKey}`,
            sourceId: idA,
            targetId: idB,
            type: 'same_archetype',
            archetype: commonArch,
            label: `Mesmo Arquétipo: «${commonArch}»`,
            strength: 1.5,
            color: LINK_COLORS.same_archetype.color,
            pulseOffset: Math.random() * 100
          });
          linkKeys.add(linkPairKey);
        }

        // 4. Same Collection
        if (cardA.collection && cardA.collection === cardB.collection && !linkKeys.has(linkPairKey)) {
          links.push({
            id: `link-coll-${linkPairKey}`,
            sourceId: idA,
            targetId: idB,
            type: 'same_collection',
            label: `Mesma Coleção: «${cardA.collection}»`,
            strength: 0.8,
            color: LINK_COLORS.same_collection.color,
            pulseOffset: Math.random() * 100
          });
        }
      }
    }

    // 5. Custom Links (REQUISITO: "fazer ligação customizadas")
    customLinks.forEach((cl, idx) => {
      const existsA = combinedCards.some(c => c.id === cl.sourceId);
      const existsB = combinedCards.some(c => c.id === cl.targetId);
      if (existsA && existsB) {
        links.push({
          id: cl.id || `custom-link-${cl.sourceId}-${cl.targetId}-${idx}`,
          sourceId: cl.sourceId,
          targetId: cl.targetId,
          type: 'custom',
          label: cl.label || 'Ligação Personalizada',
          strength: 2,
          color: LINK_COLORS.custom.color,
          pulseOffset: idx * 25
        });
      }
    });

    const connCounts: Record<string, number> = {};
    links.forEach(l => {
      connCounts[l.sourceId] = (connCounts[l.sourceId] || 0) + 1;
      connCounts[l.targetId] = (connCounts[l.targetId] || 0) + 1;
    });

    const layoutPositions = calculateLayoutPositions(combinedCards, layoutMode, connCounts);

    // Card Miniature Proportions: Compact TCG ratio (~1 : 1.4)
    // REQUISITO: "no mapa neural reduza o tamanho das cartas, com todas elas ligadas e proximas, mau dá pra ver as linhas q as interligam"
    const nodes: NeuralNode[] = combinedCards.map((item) => {
      const isHero = item.card.type === 'Herói';
      
      // Card width & height reduced for clear visibility of interconnection lines
      const width = isHero ? 28 : 22;
      const height = isHero ? 39 : 31;
      const radius = Math.hypot(width, height) / 2;

      const typeStyle = TYPE_COLORS[item.card.type] || TYPE_COLORS['Combatente'];
      const pos = layoutPositions.get(item.id) || { x: 0, y: 0 };

      return {
        id: item.id,
        card: item.card,
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        width,
        height,
        radius,
        type: item.card.type,
        isDeck: item.isDeck,
        isHero,
        color: typeStyle.color,
        glowColor: typeStyle.glow,
        borderColor: typeStyle.border,
        connectionsCount: connCounts[item.id] || 0
      };
    });

    return { nodesData: nodes, linksData: links };
  }, [activeDeckCards, layoutMode, customLinks]);

  // Sync ref with calculated nodes
  useEffect(() => {
    nodesRef.current = nodesData;
    linksRef.current = linksData;
  }, [nodesData, linksData]);

  // Canvas Animation Loop: strictly static cards, NO physics motion, NO wandering or drifting!
  // Pulse animation on synapse links is rendered smoothly with high precision.
  useEffect(() => {
    let pulseTime = 0;

    const tick = () => {
      pulseTime += 0.035;

      // Cards never move on their own: velocities stay strictly zero
      const nodes = nodesRef.current;
      for (let i = 0; i < nodes.length; i++) {
        nodes[i].vx = 0;
        nodes[i].vy = 0;
      }

      renderCanvas(pulseTime);
      animFrameRef.current = requestAnimationFrame(tick);
    };

    animFrameRef.current = requestAnimationFrame(tick);
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [layoutMode, draggedNodeId, activeLinkFilters, camera, hoveredNodeId, selectedNodeId, activeFilter]);

  // Main Canvas Render with High-DPI (Retina) support for sharp numbers and names
  const renderCanvas = (pulseTime: number = 0) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const cssWidth = canvas.clientWidth;
    const cssHeight = canvas.clientHeight;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();

    // Apply DPR scale first
    ctx.scale(dpr, dpr);

    // High quality text and image rendering
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Safe camera parameters
    const safeZoom = Number.isFinite(camera.zoom) && camera.zoom > 0 ? camera.zoom : 1;
    const safeCamX = Number.isFinite(camera.x) ? camera.x : 0;
    const safeCamY = Number.isFinite(camera.y) ? camera.y : 0;

    // Center camera in CSS coordinates
    ctx.translate(cssWidth / 2 + safeCamX, cssHeight / 2 + safeCamY);
    ctx.scale(safeZoom, safeZoom);

    // Draw Subtle Cybernetic / Cosmic Grid
    drawGrid(ctx);

    const nodes = nodesRef.current;
    const links = linksRef.current;
    const focusNodeId = hoveredNodeId || selectedNodeId;

    const connectedNodeIds = new Set<string>();
    if (focusNodeId) {
      connectedNodeIds.add(focusNodeId);
      links.forEach(l => {
        if (!isLinkActive(l)) return;
        if (l.sourceId === focusNodeId) connectedNodeIds.add(l.targetId);
        if (l.targetId === focusNodeId) connectedNodeIds.add(l.sourceId);
      });
    }

    // Filter matching logic for visualization
    const doesNodeMatchActiveFilter = (node: NeuralNode): boolean => {
      if (activeFilter === 'Todos') return true;
      if (activeFilter === 'Combatente') return node.type === 'Combatente';
      if (activeFilter === 'Herói') return node.type === 'Herói';
      if (activeFilter === 'Equipamento') return node.type === 'Equipamento';
      if (activeFilter === 'Efeito') return node.type === 'Efeito';
      if (activeFilter === 'Arquétipos') {
        return links.some(l => l.type === 'same_archetype' && isLinkActive(l) && (l.sourceId === node.id || l.targetId === node.id));
      }
      if (activeFilter === 'Nome') {
        return links.some(l => l.type === 'same_name' && isLinkActive(l) && (l.sourceId === node.id || l.targetId === node.id));
      }
      return true;
    };

    // Draw header and demarcation line for unconnected cards if present
    const unconnectedNodes = nodes.filter(n => n.connectionsCount === 0 && !n.isHero);
    if (unconnectedNodes.length > 0) {
      let minUnconnectedY = 0;
      let maxUnconnectedY = -Infinity;
      let minUnconnectedX = Infinity;
      let maxUnconnectedX = -Infinity;

      unconnectedNodes.forEach(n => {
        if (n.y < minUnconnectedY) minUnconnectedY = n.y;
        if (n.y > maxUnconnectedY) maxUnconnectedY = n.y;
        if (n.x < minUnconnectedX) minUnconnectedX = n.x;
        if (n.x > maxUnconnectedX) maxUnconnectedX = n.x;
      });

      const headerY = minUnconnectedY - 18;
      const dividerY = maxUnconnectedY + 16;
      const lineWidth = Math.max(300, (maxUnconnectedX - minUnconnectedX) + 60);

      ctx.save();
      // Label
      ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';
      ctx.font = 'bold 9px monospace, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`— CARTAS SEM LIGAÇÃO (${unconnectedNodes.length}) —`, 0, headerY);

      // Subtle horizontal divider line separating unconnected cards from connected cards below
      ctx.beginPath();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
      ctx.lineWidth = 1;
      ctx.moveTo(-lineWidth / 2, dividerY);
      ctx.lineTo(lineWidth / 2, dividerY);
      ctx.stroke();
      ctx.restore();
    }

    // 1. Draw Links
    links.forEach(link => {
      if (!isLinkActive(link)) return;

      const a = nodes.find(n => n.id === link.sourceId);
      const b = nodes.find(n => n.id === link.targetId);
      if (!a || !b || !Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(b.x) || !Number.isFinite(b.y)) return;

      const isConnectedToFocus = focusNodeId 
        ? (link.sourceId === focusNodeId || link.targetId === focusNodeId)
        : true;

      // Filter modulation
      let filterAlpha = 1;
      if (activeFilter === 'Arquétipos') {
        filterAlpha = link.type === 'same_archetype' ? 1 : 0.12;
      } else if (activeFilter === 'Nome') {
        filterAlpha = link.type === 'same_name' ? 1 : 0.12;
      } else if (activeFilter !== 'Todos') {
        const aMatch = doesNodeMatchActiveFilter(a);
        const bMatch = doesNodeMatchActiveFilter(b);
        filterAlpha = (aMatch && bMatch) ? 1 : ((aMatch || bMatch) ? 0.35 : 0.08);
      }

      const alpha = (focusNodeId 
        ? (isConnectedToFocus ? 0.98 : 0.08)
        : (link.type === 'same_collection' ? 0.35 : 0.85)) * filterAlpha;

      // REQUISITO: "coloca só 1px"
      const lineWidth = 1.0;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = link.color;
      ctx.lineWidth = lineWidth;

      if (isConnectedToFocus && focusNodeId) {
        ctx.shadowColor = link.color;
        ctx.shadowBlur = 3;
      }

      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // Synapse glowing energy pulse traveling along the link
      if (isConnectedToFocus && filterAlpha > 0.3) {
        const pulseProgress = ((pulseTime * 0.8 + link.pulseOffset) % 10) / 10;
        const px = a.x + (b.x - a.x) * pulseProgress;
        const py = a.y + (b.y - a.y) * pulseProgress;

        if (Number.isFinite(px) && Number.isFinite(py)) {
          ctx.fillStyle = '#ffffff';
          ctx.shadowColor = link.color;
          ctx.shadowBlur = 4;
          ctx.beginPath();
          ctx.arc(px, py, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    });

    // 2. Draw Nodes as Compact Card Miniatures
    // REQUISITO: "no mapa neural reduza o tamanho das cartas, com todas elas ligadas e proximas, mau dá pra ver as linhas q as interligam"
    nodes.forEach(node => {
      if (!node || !Number.isFinite(node.x) || !Number.isFinite(node.y)) return;

      const isFocused = node.id === focusNodeId;
      const isConnected = !focusNodeId || connectedNodeIds.has(node.id);
      const isFilterMatch = doesNodeMatchActiveFilter(node);
      const nodeAlpha = (isConnected ? 1 : 0.25) * (isFilterMatch ? 1 : 0.2);

      const cardW = Number.isFinite(node.width) && node.width > 0 ? node.width : 22;
      const cardH = Number.isFinite(node.height) && node.height > 0 ? node.height : 31;
      const cardX = node.x - cardW / 2;
      const cardY = node.y - cardH / 2;
      const cornerR = 3;

      if (!Number.isFinite(cardX) || !Number.isFinite(cardY)) return;

      ctx.save();
      ctx.globalAlpha = nodeAlpha;

      // Glow halo when focused or Hero
      if (isFocused || node.isHero) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(cardX - 3, cardY - 3, cardW + 6, cardH + 6, cornerR + 2);
        ctx.fillStyle = node.glowColor;
        ctx.shadowColor = node.color;
        ctx.shadowBlur = isFocused ? 18 : 10;
        ctx.fill();
        ctx.restore();
      }

      // Card Body Background
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, cardH, cornerR);
      ctx.fillStyle = '#0a0e17';
      ctx.fill();

      // Card Image (in correct card aspect ratio)
      let cachedImg = node.card.imageUrl ? (imageCacheRef.current.get(node.card.imageUrl) || GLOBAL_NEURAL_IMAGE_CACHE.get(node.card.imageUrl)) : null;
      if (!cachedImg && node.card.imageUrl) {
        cachedImg = getOrCreateNeuralImage(node.card.imageUrl, () => {
          triggerRepaint();
        });
        if (cachedImg) {
          imageCacheRef.current.set(node.card.imageUrl, cachedImg);
        }
      }
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(cardX + 1, cardY + 1, cardW - 2, cardH - 2, cornerR - 0.5);
      ctx.clip();

      if (cachedImg && cachedImg.complete && cachedImg.naturalWidth > 0) {
        ctx.drawImage(cachedImg, cardX, cardY, cardW, cardH);
        
        // Subtle gradient shading at bottom for text contrast
        const gradTop = cardY + cardH * 0.45;
        const gradBottom = cardY + cardH;
        if (Number.isFinite(cardX) && Number.isFinite(gradTop) && Number.isFinite(gradBottom)) {
          try {
            const grad = ctx.createLinearGradient(cardX, gradTop, cardX, gradBottom);
            grad.addColorStop(0, 'rgba(0,0,0,0)');
            grad.addColorStop(1, 'rgba(10,14,23,0.85)');
            ctx.fillStyle = grad;
            ctx.fillRect(cardX, cardY, cardW, cardH);
          } catch {
            ctx.fillStyle = 'rgba(10,14,23,0.6)';
            ctx.fillRect(cardX, gradTop, cardW, cardH * 0.55);
          }
        }
      } else {
        // Fallback card illustration with stylized background
        ctx.fillStyle = '#111827';
        ctx.fillRect(cardX, cardY, cardW, cardH);

        ctx.fillStyle = node.color;
        ctx.font = `bold 12px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const initial = ((node.card?.name || '?').charAt(0) || '?').toUpperCase();
        ctx.fillText(initial, node.x, node.y);
      }
      ctx.restore();

      // Card Border Outlines: Color by Card Type
      // Herói = vermelho (#ef4444), Combatente = azul (#3b82f6), Equipamento = verde (#10b981), Efeito = roxo (#a855f7)
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, cardH, cornerR);
      ctx.lineWidth = isFocused ? 2.5 : (node.isHero ? 2.0 : 1.4);
      ctx.strokeStyle = isFocused ? '#ffffff' : node.borderColor;
      ctx.stroke();

      // Hero Crown Indicator 👑
      if (node.isHero) {
        ctx.fillStyle = '#fbbf24';
        ctx.font = `bold 10px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('👑', node.x, cardY - 5);
      }

      // Custo de Tempo (CT) Badge - Top Left
      const ctVal = node.card.ct ?? 0;
      const badgeW = 12;
      const badgeH = 10;
      const badgeX = cardX + 1.5;
      const badgeY = cardY + 1.5;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 2);
      ctx.fill();
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = '#eab308';
      ctx.stroke();

      // High-resolution CT number
      ctx.fillStyle = '#fef08a';
      ctx.font = `bold 7.5px monospace, "Courier New", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${ctVal}`, badgeX + badgeW / 2, badgeY + badgeH / 2);

      // (b) Ataque e Vida (ATK & DEF) on Focus
      const isCombatType = node.card.type === 'Herói' || node.card.type === 'Combatente';
      const hasCombatStats = isCombatType && node.card.attack !== undefined && node.card.defense !== undefined;

      if (isFocused && hasCombatStats) {
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 0.8;
        const statW = 34;
        const statH = 11;
        const statX = node.x - statW / 2;
        const statY = cardY + cardH - statH - 1.5;
        ctx.beginPath();
        ctx.roundRect(statX, statY, statW, statH, 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f87171';
        ctx.font = `bold 7px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`⚔${node.card.attack} 🛡${node.card.defense}`, node.x, statY + statH / 2);
        ctx.restore();
      }

      // (c) Card Name Pill Label (Crystal Clear High Resolution)
      const name = node.card?.name || 'Carta';
      const isHovered = node.id === hoveredNodeId;
      const shortName = isFocused || isHovered 
        ? name 
        : (name.length > 14 ? name.slice(0, 12) + '…' : name);
      
      ctx.font = `bold ${isFocused || isHovered ? '9.5px' : '8px'} -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
      const textMetrics = ctx.measureText(shortName);
      const pillWidth = Math.max(cardW + 6, textMetrics.width + 8);
      const pillHeight = 14;
      const pillX = node.x - pillWidth / 2;
      const pillY = cardY + cardH + 3;

      ctx.fillStyle = isFocused ? 'rgba(26, 20, 34, 0.98)' : 'rgba(14, 11, 19, 0.95)';
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillWidth, pillHeight, 2);
      ctx.fill();

      ctx.strokeStyle = isFocused ? '#e8c367' : 'rgba(200, 162, 82, 0.32)';
      ctx.lineWidth = 0.85;
      ctx.stroke();

      ctx.fillStyle = isFocused ? '#f5ecda' : '#dfd4be';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(shortName, node.x, pillY + pillHeight / 2);

      ctx.restore();
    });

    ctx.restore();
  };

  // Draw subtle forged brass arcane grid
  const drawGrid = (ctx: CanvasRenderingContext2D) => {
    ctx.save();
    ctx.strokeStyle = 'rgba(200, 162, 82, 0.06)';
    ctx.lineWidth = 1;
    const gridSize = 70;
    const range = 2000;

    for (let x = -range; x <= range; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, -range);
      ctx.lineTo(x, range);
      ctx.stroke();
    }
    for (let y = -range; y <= range; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(-range, y);
      ctx.lineTo(range, y);
      ctx.stroke();
    }

    // Origin point
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(200, 162, 82, 0.22)';
    ctx.fill();
    ctx.restore();
  };

  // Convert client coordinates to simulation coordinates
  const getCanvasCoords = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const screenX = clientX - rect.left;
    const screenY = clientY - rect.top;

    const zoom = Number.isFinite(camera.zoom) && camera.zoom > 0 ? camera.zoom : 1;
    const camX = Number.isFinite(camera.x) ? camera.x : 0;
    const camY = Number.isFinite(camera.y) ? camera.y : 0;

    const simX = (screenX - (rect.width / 2 + camX)) / zoom;
    const simY = (screenY - (rect.height / 2 + camY)) / zoom;
    return { 
      x: Number.isFinite(simX) ? simX : 0, 
      y: Number.isFinite(simY) ? simY : 0 
    };
  }, [camera]);

  // Find node under mouse (testing against card rectangle bounds)
  const getNodeAtCoords = useCallback((simX: number, simY: number) => {
    const nodes = nodesRef.current;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const node = nodes[i];
      const halfW = node.width / 2;
      const halfH = node.height / 2;

      // Check card miniature rectangle + name pill below
      const inX = simX >= node.x - halfW - 6 && simX <= node.x + halfW + 6;
      const inY = simY >= node.y - halfH - 6 && simY <= node.y + halfH + 26;

      if (inX && inY) {
        return node;
      }
    }
    return null;
  }, []);

  // Mouse / Touch Event Handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    mouseDownPosRef.current = { x: e.clientX, y: e.clientY, time: Date.now() };
    const { x: simX, y: simY } = getCanvasCoords(e.clientX, e.clientY);
    const clickedNode = getNodeAtCoords(simX, simY);

    if (clickedNode) {
      if (isLinkingMode && linkingSourceNodeId) {
        if (clickedNode.id !== linkingSourceNodeId) {
          // Criar ligação customizada entre as duas cartas
          const newLinkId = `custom-${linkingSourceNodeId}-${clickedNode.id}-${Date.now()}`;
          setCustomLinks(prev => {
            const exists = prev.some(
              l => (l.sourceId === linkingSourceNodeId && l.targetId === clickedNode.id) ||
                   (l.sourceId === clickedNode.id && l.targetId === linkingSourceNodeId)
            );
            if (exists) return prev;
            return [...prev, { id: newLinkId, sourceId: linkingSourceNodeId, targetId: clickedNode.id, label: 'Ligação Personalizada' }];
          });
          setIsLinkingMode(false);
          setLinkingSourceNodeId(null);
          setSelectedNodeId(clickedNode.id);
          return;
        } else {
          // Clicou na mesma carta, cancela modo de ligação
          setIsLinkingMode(false);
          setLinkingSourceNodeId(null);
          return;
        }
      }

      setDraggedNodeId(clickedNode.id);
      setSelectedNodeId(clickedNode.id);
    } else {
      if (isLinkingMode) {
        setIsLinkingMode(false);
        setLinkingSourceNodeId(null);
      }
      setIsDraggingCanvas(true);
      setDragStart({ x: e.clientX - camera.x, y: e.clientY - camera.y });
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x: simX, y: simY } = getCanvasCoords(e.clientX, e.clientY);

    if (draggedNodeId) {
      const node = nodesRef.current.find(n => n.id === draggedNodeId);
      if (node && Number.isFinite(simX) && Number.isFinite(simY)) {
        node.x = simX;
        node.y = simY;
        node.vx = 0;
        node.vy = 0;
      }
    } else if (isDraggingCanvas) {
      setCamera(prev => ({
        ...prev,
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y
      }));
    } else {
      const hovered = getNodeAtCoords(simX, simY);
      setHoveredNodeId(hovered ? hovered.id : null);
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const clickDist = Math.hypot(e.clientX - mouseDownPosRef.current.x, e.clientY - mouseDownPosRef.current.y);
    const clickDuration = Date.now() - mouseDownPosRef.current.time;

    // REQUISITO: "adicione tambem opção de adicionar carta clicando em areas vazias do mapa"
    if (!draggedNodeId && clickDist < 6 && clickDuration < 350) {
      const { x: simX, y: simY } = getCanvasCoords(e.clientX, e.clientY);
      const clickedNode = getNodeAtCoords(simX, simY);
      if (!clickedNode && !isLinkingMode) {
        setQuickAddModal({ isOpen: true, x: e.clientX, y: e.clientY });
      }
    }

    setDraggedNodeId(null);
    setIsDraggingCanvas(false);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.12 : 0.89;
    setCamera(prev => ({
      ...prev,
      zoom: Math.min(2.5, Math.max(0.35, prev.zoom * zoomFactor))
    }));
  };

  const handleZoom = (direction: 'in' | 'out') => {
    setCamera(prev => ({
      ...prev,
      zoom: Math.min(2.5, Math.max(0.35, prev.zoom * (direction === 'in' ? 1.25 : 0.8)))
    }));
  };

  const handleResetCamera = () => {
    setCamera({ x: 0, y: 0, zoom: 1 });
  };

  // Fit all cards cleanly into view on screen with comfortable padding inside toolbars
  const handleFitToScreen = useCallback(() => {
    const nodes = nodesRef.current;
    if (nodes.length === 0) {
      setCamera({ x: 0, y: 0, zoom: 1 });
      return;
    }

    const cont = containerRef.current;
    const canvas = canvasRef.current;
    const width = cont?.clientWidth || canvas?.clientWidth || 800;
    const height = cont?.clientHeight || canvas?.clientHeight || 600;

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    nodes.forEach(n => {
      minX = Math.min(minX, n.x - n.width / 2 - 14);
      maxX = Math.max(maxX, n.x + n.width / 2 + 14);
      minY = Math.min(minY, n.y - n.height / 2 - 10);
      maxY = Math.max(maxY, n.y + n.height / 2 + 22);
    });

    const topInset = 110;
    const bottomInset = 68;
    const sideInset = 36;
    const usableW = Math.max(200, width - sideInset * 2);
    const usableH = Math.max(200, height - topInset - bottomInset);

    const graphWidth = Math.max(120, maxX - minX);
    const graphHeight = Math.max(120, maxY - minY);
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;

    const scaleX = usableW / graphWidth;
    const scaleY = usableH / graphHeight;
    const fitZoom = Math.min(1.35, Math.max(0.42, Math.min(scaleX, scaleY)));
    const verticalOffset = (topInset - bottomInset) / 2;

    setCamera({
      x: -centerX * fitZoom,
      y: -centerY * fitZoom + verticalOffset,
      zoom: fitZoom
    });
  }, []);

  // Resize canvas with ResizeObserver and devicePixelRatio for maximum sharpness (without locking CSS width)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let resizeTimeout: any = null;

    const handleResize = () => {
      const canvas = canvasRef.current;
      const cont = containerRef.current;
      if (!canvas || !cont) return;

      const rect = cont.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dpr = window.devicePixelRatio || 1;
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);

      let dimsChanged = false;
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        dimsChanged = true;
      }

      if (dimsChanged) {
        if (resizeTimeout) clearTimeout(resizeTimeout);
        resizeTimeout = setTimeout(() => {
          handleFitToScreen();
        }, 90);
      }
    };

    handleResize();

    const ro = new ResizeObserver(() => {
      handleResize();
    });
    ro.observe(container);

    window.addEventListener('resize', handleResize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', handleResize);
      if (resizeTimeout) clearTimeout(resizeTimeout);
    };
  }, [handleFitToScreen]);

  // Reorganize and reset positions according to layoutMode
  const handleReorganize = useCallback(() => {
    const combinedCards = activeDeckCards;
    const connCounts: Record<string, number> = {};
    linksRef.current.forEach(l => {
      connCounts[l.sourceId] = (connCounts[l.sourceId] || 0) + 1;
      connCounts[l.targetId] = (connCounts[l.targetId] || 0) + 1;
    });
    const newPos = calculateLayoutPositions(combinedCards, layoutMode, connCounts);
    nodesRef.current.forEach(n => {
      const p = newPos.get(n.id);
      if (p) {
        n.x = p.x;
        n.y = p.y;
      }
      n.vx = 0;
      n.vy = 0;
    });
    setTimeout(() => {
      handleFitToScreen();
    }, 50);
  }, [activeDeckCards, layoutMode, handleFitToScreen]);

  // Automatically fit cards onto screen when cards change or layout changes
  useEffect(() => {
    const timer = setTimeout(() => {
      handleFitToScreen();
    }, 100);
    return () => clearTimeout(timer);
  }, [deck.length, layoutMode, handleFitToScreen]);

  // Selected card details
  const selectedNode = useMemo(() => {
    if (!selectedNodeId) return null;
    return nodesRef.current.find(n => n.id === selectedNodeId) || null;
  }, [selectedNodeId]);

  // Synergies connected to selected node
  const selectedNodeSynergies = useMemo(() => {
    if (!selectedNodeId) return [];
    const connected: { link: NeuralLink; otherNode: NeuralNode; reason: string }[] = [];

    linksRef.current.forEach(link => {
      let otherId: string | null = null;
      if (link.sourceId === selectedNodeId) otherId = link.targetId;
      else if (link.targetId === selectedNodeId) otherId = link.sourceId;

      if (otherId) {
        const otherNode = nodesRef.current.find(n => n.id === otherId);
        if (otherNode) {
          connected.push({
            link,
            otherNode,
            reason: link.label
          });
        }
      }
    });

    return connected;
  }, [selectedNodeId]);

  // Deck synergy metrics
  const synergyStats = useMemo(() => {
    const totalNodes = activeDeckCards.length;
    const links = linksData.filter(isLinkActive);
    const totalLinks = links.length;
    const sameNameCount = linksData.filter(l => l.type === 'same_name').length;
    const effectCount = linksData.filter(l => l.type === 'effect_interaction').length;
    const archCount = linksData.filter(l => l.type === 'same_archetype' && (selectedArchetypeLinkFilter === 'Todos' || l.archetype === selectedArchetypeLinkFilter)).length;

    const cohesionIndex = Math.min(100, Math.round((totalLinks / Math.max(1, totalNodes * 1.5)) * 100));

    return { totalNodes, totalLinks, sameNameCount, effectCount, archCount, cohesionIndex };
  }, [activeDeckCards, linksData, isLinkActive, selectedArchetypeLinkFilter]);

  // Filtered cards for Quick Add modal - ONLY Modern frame versions!
  const filteredQuickAddCards = useMemo(() => {
    const search = quickAddSearch.toLowerCase().trim();

    // Group cards by normalized name to show ONLY the Modern version
    const grouped = new Map<string, CardData[]>();
    allCards.forEach(c => {
      if (!c) return;
      const key = normalizeText(c.name || '');
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key)!.push(c);
    });

    const modernOnlyPool: CardData[] = [];
    grouped.forEach(cardsGroup => {
      const modern = cardsGroup.find(isModernCard);
      modernOnlyPool.push(modern || cardsGroup[0]);
    });

    return modernOnlyPool.filter(c => {
      if (quickAddTypeFilter !== 'Todos' && c.type !== quickAddTypeFilter) return false;
      if (search) {
        const matchName = (c.name || '').toLowerCase().includes(search);
        const matchDesc = (c.description || '').toLowerCase().includes(search);
        const matchArch = (c.archetype || '').toLowerCase().includes(search);
        const matchCode = (c.code || '').toLowerCase().includes(search);
        return matchName || matchDesc || matchArch || matchCode;
      }
      return true;
    }).sort((a, b) => compareCardCodes(a.code, b.code));
  }, [allCards, quickAddSearch, quickAddTypeFilter]);

  return (
    <div ref={containerRef} className="relative w-full h-full min-w-0 min-h-0 bg-[#09070c] overflow-hidden select-none">
      
      {/* Background canvas */}
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
        className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing block"
      />

      {/* TOP CONTROLS: Line 1 (Metrics & Link Types) and Line 2 (Filtros) */}
      <div className="absolute top-3 inset-x-3 flex flex-col gap-1.5 pointer-events-none z-10 max-w-full">
        
        {/* LINHA 1: Quantidade de cartas / Sinapses / Nome / Interação / Arquétipo / Coleção / Estruturais / Sugerir cartas */}
        <div className="flex items-center gap-1.5 bg-[#120e17]/95 backdrop-blur-md px-2.5 py-1.5 rounded-[3px] border border-[#c8a252]/38 shadow-[0_10px_28px_rgba(0,0,0,0.82)] pointer-events-auto flex-wrap text-xs">
          {/* Título / Identificador */}
          <div className="flex items-center gap-1.5 text-[#e8c367] font-cinzel font-black uppercase tracking-wider text-[11px] mr-0.5 shrink-0">
            <Network size={15} className="text-[#c8a252] shrink-0" />
            <span className="hidden sm:inline">Mapa Neural</span>
          </div>

          <span className="text-[#c8a252]/30 hidden sm:inline">|</span>

          {/* Quantidade de Cartas */}
          <div className="flex items-center gap-1 bg-[#0c0910] px-2 py-0.5 rounded-[2px] border border-[#c8a252]/25">
            <span className="font-mono text-[#e8c367] font-bold">{synergyStats.totalNodes}</span>
            <span className="text-[#b8aa93] text-[10px] font-cinzel uppercase">Cartas</span>
          </div>

          {/* Sinapses */}
          <div className="flex items-center gap-1 bg-[#0c0910] px-2 py-0.5 rounded-[2px] border border-[#c8a252]/25">
            <span className="font-mono text-[#f5ecda] font-bold">{synergyStats.totalLinks}</span>
            <span className="text-[#b8aa93] text-[10px] font-cinzel uppercase">Sinapses</span>
          </div>

          <span className="text-[#c8a252]/30 hidden md:inline">|</span>

          {/* Mesmo Nome */}
          <button
            type="button"
            onClick={() => setActiveLinkFilters(f => ({ ...f, same_name: !f.same_name }))}
            className={`px-2 py-1 rounded-[2px] text-[10px] font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-1.5 border cursor-pointer ${
              activeLinkFilters.same_name 
                ? 'bg-[#2a1f10] text-[#f3d997] border-[#d4af37]/60' 
                : 'text-[#8e8270] hover:text-[#dfd4be] bg-[#0c0910] border-[#c8a252]/18'
            }`}
            title="Conexões entre variantes do mesmo personagem/nome"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
            Nome ({synergyStats.sameNameCount})
          </button>

          {/* Interação */}
          <button
            type="button"
            onClick={() => setActiveLinkFilters(f => ({ ...f, effect_interaction: !f.effect_interaction }))}
            className={`px-2 py-1 rounded-[2px] text-[10px] font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-1.5 border cursor-pointer ${
              activeLinkFilters.effect_interaction 
                ? 'bg-[#10242c] text-[#a5f3fc] border-[#22d3ee]/45' 
                : 'text-[#8e8270] hover:text-[#dfd4be] bg-[#0c0910] border-[#c8a252]/18'
            }`}
            title="Conexões de cartas que mencionam ou ativam efeitos mútuos"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
            Interação ({synergyStats.effectCount})
          </button>

          {/* Arquétipo com seletor Todos */}
          <div className="flex items-center gap-1 bg-[#16111d] p-0.5 rounded-[2px] border border-[#c8a252]/28">
            <button
              type="button"
              onClick={() => setActiveLinkFilters(f => ({ ...f, same_archetype: !f.same_archetype }))}
              className={`px-2 py-0.5 rounded-[2px] text-[10px] font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-1.5 cursor-pointer ${
                activeLinkFilters.same_archetype 
                  ? 'bg-[#2b1a3b] text-[#e9d5ff]' 
                  : 'text-[#8e8270] hover:text-[#dfd4be]'
              }`}
              title="Conexões de cartas do mesmo arquétipo"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-purple-400" />
              Arquétipo ({synergyStats.archCount})
            </button>

            {activeLinkFilters.same_archetype && availableLinkArchetypes.length > 0 && (
              <select
                value={selectedArchetypeLinkFilter}
                onChange={(e) => setSelectedArchetypeLinkFilter(e.target.value)}
                className="bg-[#0c0910] hover:bg-[#1a1422] text-[#dfd4be] border border-[#c8a252]/35 rounded-[2px] text-[10px] font-semibold py-0.5 px-1.5 outline-none cursor-pointer"
                title="Filtrar conexões de arquétipos por arquétipo específico"
              >
                <option value="Todos">Todos ({availableLinkArchetypes.length})</option>
                {availableLinkArchetypes.map(arch => {
                  const count = linksData.filter(l => l.type === 'same_archetype' && l.archetype === arch).length;
                  return (
                    <option key={arch} value={arch}>{arch} {count > 0 ? `(${count})` : ''}</option>
                  );
                })}
              </select>
            )}
          </div>

          {/* Coleção */}
          <button
            type="button"
            onClick={() => setActiveLinkFilters(f => ({ ...f, same_collection: !f.same_collection }))}
            className={`px-2 py-1 rounded-[2px] text-[10px] font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-1.5 border cursor-pointer ${
              activeLinkFilters.same_collection 
                ? 'bg-[#1c1b33] text-[#c7d2fe] border-[#818cf8]/50' 
                : 'text-[#8e8270] hover:text-[#dfd4be] bg-[#0c0910] border-[#c8a252]/18'
            }`}
            title="Conexões de cartas da mesma coleção"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
            Coleção
          </button>

          {/* Decks Estruturais Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowStructuralMenu(prev => !prev)}
              className="px-2.5 py-1 rounded-[2px] text-[10px] font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-1.5 bg-[#1b1510] hover:bg-[#2a2114] text-[#e8c367] border border-[#c8a252]/45 cursor-pointer"
              title="Carregar um dos Decks Estruturais (30 cartas modernas)"
            >
              <Layers size={12} className="text-[#c8a252]" />
              <span>Estruturais</span>
              <ChevronDown size={12} className={`text-[#c8a252] transition-transform ${showStructuralMenu ? 'rotate-180' : ''}`} />
            </button>
            {showStructuralMenu && (
              <div 
                className="absolute top-full left-0 mt-1.5 w-64 bg-[#120e17] border border-[#c8a252]/50 rounded-[3px] shadow-[0_18px_40px_rgba(0,0,0,0.9)] z-50 p-1.5 space-y-1 animate-in zoom-in-95 duration-100"
                onMouseLeave={() => setShowStructuralMenu(false)}
              >
                <div className="px-2 py-1 text-[10px] font-cinzel font-bold text-[#c8a252] uppercase tracking-wider border-b border-[#c8a252]/20">
                  Decks Estruturais (30 Modernas)
                </div>
                {STRUCTURAL_DECKS.map(st => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      if (onLoadSampleDeck) onLoadSampleDeck(st.id);
                      setShowStructuralMenu(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-[2px] text-xs font-medium text-[#dfd4be] hover:text-[#f5ecda] hover:bg-[#241b13] transition flex items-center justify-between group cursor-pointer"
                  >
                    <span className="truncate group-hover:text-[#e8c367]">{st.name}</span>
                    <span className="text-[10px] bg-[#0c0910] text-[#c8a252] border border-[#c8a252]/35 px-1.5 py-0.2 rounded-[2px] font-mono">30</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Sugerir Cartas */}
          <button
            type="button"
            onClick={() => setShowSuggestionsDrawer(prev => !prev)}
            className={`ml-auto px-2.5 py-1 rounded-[2px] text-[10px] font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-1.5 border cursor-pointer ${
              showSuggestionsDrawer 
                ? 'ld-forged-cta' 
                : 'bg-[#142a21] text-[#a7f3d0] border-[#34d399]/40 hover:bg-[#1b3a2e]'
            }`}
            title="Ver lista de cartas sugeridas com alta sinergia para adicionar ao deck"
          >
            <Sparkles size={12} />
            <span>Sugerir Cartas</span>
            {suggestedSynergyCards.length > 0 && (
              <span className="ml-0.5 bg-black/35 px-1.5 py-0.2 rounded-[2px] text-[10px] font-mono">
                {suggestedSynergyCards.length}
              </span>
            )}
          </button>

          {/* Botão Limpar Deck */}
          {deck.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (confirmClear) {
                  handleClearMap();
                } else {
                  setConfirmClear(true);
                }
              }}
              onMouseLeave={() => setConfirmClear(false)}
              className={`px-2.5 py-1 rounded-[2px] text-[10px] font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-1 border cursor-pointer ${
                confirmClear 
                  ? 'bg-[#7a1921] text-white border-red-400 animate-pulse' 
                  : 'text-[#e88a8a] hover:text-white bg-[#241115] hover:bg-[#3a171e] border-red-900/60'
              }`}
              title={confirmClear ? "Clique novamente para confirmar a limpeza do mapa" : "Limpar todas as cartas do mapa neural"}
            >
              <Trash2 size={12} />
              <span>{confirmClear ? "Confirmar?" : "Limpar"}</span>
            </button>
          )}
        </div>

        {/* LINHA 2: Filtros */}
        <div className="flex items-center gap-1 bg-[#120e17]/95 backdrop-blur-md px-2 py-1 rounded-[3px] border border-[#c8a252]/30 shadow-lg pointer-events-auto flex-wrap w-fit max-w-full">
          <span className="text-[10px] font-cinzel font-bold text-[#c8a252] px-1.5 uppercase tracking-wider">Filtros:</span>
          {NEURAL_FILTERS.map(f => {
            const isActive = activeFilter === f;
            return (
              <button
                key={f}
                type="button"
                onClick={() => setActiveFilter(f)}
                className={`px-2 py-0.5 rounded-[2px] text-[10px] font-cinzel font-bold uppercase tracking-wider transition flex items-center gap-1 border cursor-pointer ${
                  isActive
                    ? 'bg-[#2a1f10] text-[#f3d997] border-[#d4af37]/65'
                    : 'text-[#b8aa93] hover:text-[#f5ecda] hover:bg-[#1c1623] border-transparent'
                }`}
              >
                {f}
              </button>
            );
          })}
        </div>
      </div>

      {/* FLOATING CAMERA & LAYOUT CONTROLS */}
      <div className="absolute bottom-3 left-3 right-3 sm:right-auto flex flex-wrap items-center gap-2 z-10 pointer-events-none">
        {/* Layout Modes */}
        <div className="flex items-center gap-1 bg-[#120e17]/95 backdrop-blur-md p-1 rounded-[3px] border border-[#c8a252]/35 shadow-[0_10px_28px_rgba(0,0,0,0.8)] pointer-events-auto">
          <button
            type="button"
            onClick={() => setLayoutMode('orbits')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] text-[10px] font-cinzel font-bold uppercase tracking-wider transition cursor-pointer ${
              layoutMode === 'orbits'
                ? 'ld-forged-cta'
                : 'text-[#b8aa93] hover:text-[#f5ecda] hover:bg-[#1c1623]'
            }`}
            title="Organização em Órbitas (Herói ao centro com anéis de sinergia)"
          >
            <Orbit size={13} />
            <span>Órbitas</span>
          </button>
          <button
            type="button"
            onClick={() => setLayoutMode('grid')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] text-[10px] font-cinzel font-bold uppercase tracking-wider transition cursor-pointer ${
              layoutMode === 'grid'
                ? 'ld-forged-cta'
                : 'text-[#b8aa93] hover:text-[#f5ecda] hover:bg-[#1c1623]'
            }`}
            title="Organização em Grade (Todas as cartas alinhadas e visíveis)"
          >
            <LayoutGrid size={13} />
            <span>Grade</span>
          </button>
          <button
            type="button"
            onClick={() => setLayoutMode('types')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] text-[10px] font-cinzel font-bold uppercase tracking-wider transition cursor-pointer ${
              layoutMode === 'types'
                ? 'ld-forged-cta'
                : 'text-[#b8aa93] hover:text-[#f5ecda] hover:bg-[#1c1623]'
            }`}
            title="Organização em Colunas por Tipo (Herói, Combatente, Equipamento...)"
          >
            <Columns3 size={13} />
            <span>Por Tipo</span>
          </button>
        </div>

        {/* Viewport & Lock Controls */}
        <div className="flex items-center gap-1 bg-[#120e17]/95 backdrop-blur-md p-1 rounded-[3px] border border-[#c8a252]/35 shadow-[0_10px_28px_rgba(0,0,0,0.8)] pointer-events-auto">
          <button
            type="button"
            onClick={handleFitToScreen}
            className="flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#e8c367] hover:text-[#f5ecda] hover:bg-[#241b13] rounded-[2px] transition cursor-pointer"
            title="Enquadrar todas as cartas na tela"
          >
            <Maximize2 size={13} />
            <span>Enquadrar</span>
          </button>
          <div className="w-px h-4 bg-[#c8a252]/25 mx-0.5"></div>
          <button
            type="button"
            onClick={() => handleZoom('in')}
            className="p-1 text-[#dfd4be] hover:text-[#e8c367] hover:bg-[#1c1623] rounded-[2px] transition cursor-pointer"
            title="Aumentar Zoom"
          >
            <ZoomIn size={15} />
          </button>
          <button
            type="button"
            onClick={() => handleZoom('out')}
            className="p-1 text-[#dfd4be] hover:text-[#e8c367] hover:bg-[#1c1623] rounded-[2px] transition cursor-pointer"
            title="Diminuir Zoom"
          >
            <ZoomOut size={15} />
          </button>
          <button
            type="button"
            onClick={handleReorganize}
            className="p-1 text-[#dfd4be] hover:text-[#e8c367] hover:bg-[#1c1623] rounded-[2px] transition cursor-pointer"
            title="Resetar e Reorganizar Posições"
          >
            <RotateCcw size={15} />
          </button>
          <div className="w-px h-4 bg-[#c8a252]/25 mx-0.5"></div>
          <div
            className="flex items-center gap-1 px-2 py-1 rounded-[2px] text-[10px] font-cinzel font-bold uppercase tracking-wider bg-[#0c0910] text-[#b8aa93] border border-[#c8a252]/25 select-none"
            title="Posições das cartas fixas (sem movimento automático pelo mapa)"
          >
            <Lock size={11} className="text-[#c8a252]" />
            <span className="hidden sm:inline">Fixas</span>
          </div>
        </div>
      </div>

      {/* LINKING MODE FLOATING BANNER */}
      {isLinkingMode && linkingSourceNodeId && (
        <div className="absolute top-28 left-1/2 -translate-x-1/2 z-30 bg-[#14261f] border border-[#34d399]/60 text-[#d1fae5] px-4 py-2 rounded-[3px] shadow-2xl flex items-center gap-3 max-w-[92%]">
          <Link2 size={16} className="text-[#6ee7b7] shrink-0" />
          <span className="text-xs font-lore">
            Clique na carta que deseja conectar com <strong className="text-[#e8c367]">{nodesRef.current.find(n => n.id === linkingSourceNodeId)?.card.name || 'a carta selecionada'}</strong>
          </span>
          <button
            type="button"
            onClick={() => {
              setIsLinkingMode(false);
              setLinkingSourceNodeId(null);
            }}
            className="text-[10px] font-cinzel font-bold uppercase tracking-wider bg-[#0c0910] hover:bg-[#241b13] text-[#dfd4be] px-2.5 py-1 rounded-[2px] border border-[#c8a252]/35 transition cursor-pointer"
          >
            Cancelar
          </button>
        </div>
      )}

      {/* EMPTY DECK GUIDANCE BANNER - DECKS ESTRUTURAIS */}
      {deck.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center p-4 z-20 pointer-events-none">
          <div className="bg-[#120e17] border border-[#c8a252]/45 p-5 md:p-6 rounded-[3px] max-w-xl w-full shadow-[0_24px_60px_rgba(0,0,0,0.9)] pointer-events-auto max-h-[82vh] flex flex-col">
            <div className="text-center mb-4">
              <div className="w-11 h-11 rounded-[3px] bg-[#1e170f] border border-[#c8a252]/50 flex items-center justify-center mx-auto mb-2.5 text-[#e8c367]">
                <Network size={22} />
              </div>
              <span className="block text-[10px] font-cinzel uppercase tracking-[0.25em] text-[#c8a252] mb-1">
                Grimórios Prontos
              </span>
              <h3 className="text-lg font-cinzel font-black text-[#f5ecda] uppercase tracking-wider mb-1">
                Decks Estruturais
              </h3>
              <p className="text-xs font-lore text-[#b8aa93] leading-relaxed max-w-md mx-auto">
                Seu deck está vazio. Carregue um dos decks estruturais oficiais para visualizar as conexões neurais instantaneamente:
              </p>
            </div>

            <div className="overflow-y-auto space-y-1.5 pr-1 flex-1 max-h-72">
              {STRUCTURAL_DECKS.map((stDeck) => (
                <button
                  key={stDeck.id}
                  type="button"
                  onClick={() => onLoadSampleDeck && onLoadSampleDeck(stDeck.id)}
                  className="w-full text-left bg-[#17121e] hover:bg-[#221a14] border border-[#c8a252]/25 hover:border-[#e8c367]/60 px-3 py-2.5 rounded-[3px] transition flex items-center justify-between group cursor-pointer"
                >
                  <div className="font-cinzel font-bold text-xs sm:text-sm text-[#f5ecda] group-hover:text-[#e8c367] transition flex items-center gap-2">
                    <Layers size={14} className="text-[#c8a252] shrink-0" />
                    <span>{stDeck.name}</span>
                  </div>
                  <span className="shrink-0 text-[10px] font-cinzel font-bold uppercase tracking-wider bg-[#2a1f10] text-[#e8c367] border border-[#c8a252]/45 px-3 py-1 rounded-[2px] group-hover:bg-[#d4af37] group-hover:text-[#161006] transition">
                    Carregar
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* QUICK ADD CARD MODAL */}
      {quickAddModal && quickAddModal.isOpen && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => setQuickAddModal(null)}
        >
          <div 
            className="bg-[#120e17] border border-[#c8a252]/50 rounded-[3px] w-full max-w-lg shadow-[0_24px_60px_rgba(0,0,0,0.92)] overflow-hidden flex flex-col max-h-[80vh] animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 bg-[#0c0910] border-b border-[#c8a252]/30 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-[3px] bg-[#1e170f] border border-[#c8a252]/45 flex items-center justify-center text-[#e8c367]">
                  <Plus size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-cinzel font-black uppercase tracking-wider text-[#f5ecda]">Adicionar Carta ao Deck</h3>
                  <p className="text-[11px] font-lore text-[#b8aa93]">Clique para incluir no mapa neural</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickAddModal(null)}
                className="text-[#b8aa93] hover:text-[#f5ecda] p-1.5 rounded-[2px] hover:bg-[#241b13] transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Search & Type filter */}
            <div className="p-3 bg-[#0e0b13] border-b border-[#c8a252]/20 space-y-2">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#c8a252]/70" />
                <input
                  type="text"
                  value={quickAddSearch}
                  onChange={(e) => setQuickAddSearch(e.target.value)}
                  placeholder="Pesquisar por nome ou efeito..."
                  className="w-full bg-[#09070c] border border-[#c8a252]/30 rounded-[2px] pl-8 pr-3 py-1.5 text-xs text-[#f5ecda] placeholder-[#7f7462] outline-none focus:border-[#e8c367]"
                  autoFocus
                />
              </div>

              <div className="flex gap-1 overflow-x-auto pb-1 text-xs">
                {['Todos', 'Combatente', 'Herói', 'Equipamento', 'Efeito'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setQuickAddTypeFilter(t)}
                    className={`px-2.5 py-1 rounded-[2px] font-cinzel font-bold uppercase tracking-wider text-[10px] transition whitespace-nowrap border cursor-pointer ${
                      quickAddTypeFilter === t
                        ? 'ld-forged-cta'
                        : 'bg-[#17121e] text-[#b8aa93] border-[#c8a252]/20 hover:text-[#f5ecda]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {/* Cards List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2 divide-y divide-[#c8a252]/12">
              {filteredQuickAddCards.slice(0, 40).map((card, idx) => {
                const countInDeck = deck.filter(c => c.name === card.name).length;
                return (
                  <div key={`${card.id || card.code || card.name}-${idx}`} className="pt-2 first:pt-0 flex items-center justify-between gap-3 group">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-12 rounded-[2px] bg-[#09070c] border border-[#c8a252]/30 overflow-hidden shrink-0 flex items-center justify-center">
                        {card.imageUrl ? (
                          <img src={card.imageUrl} alt={card.name} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-xs font-bold text-[#7f7462]">{(card.name || '?')[0]}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-cinzel font-bold text-xs text-[#f5ecda] truncate group-hover:text-[#e8c367] transition">
                          {card.name}
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-[#b8aa93]">
                          <span className={
                            card.type === 'Herói' ? 'text-red-400' :
                            card.type === 'Combatente' ? 'text-blue-400' :
                            card.type === 'Equipamento' ? 'text-emerald-400' : 'text-purple-400'
                          }>
                            {card.type}
                          </span>
                          <span>•</span>
                          <span className="font-mono text-[#e8c367]">CT {card.ct ?? card.cost ?? 0}</span>
                          {countInDeck > 0 && (
                            <span className="bg-[#2a1f10] text-[#e8c367] px-1 rounded-[2px] border border-[#c8a252]/40 font-semibold">
                              Já no deck
                            </span>
                          )}
                          {countInDeck === 0 && card.type === 'Herói' && deck.filter(c => c.type === 'Herói').length > 0 && !isHeroGroupValid([...deck.filter(c => c.type === 'Herói'), card]) && (
                            <span className="bg-[#361318] text-red-300 px-1 rounded-[2px] border border-red-800/60 font-semibold">
                              Herói único
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {(() => {
                      const isDup = countInDeck > 0;
                      const isHeroBlocked = card.type === 'Herói' && deck.filter(c => c.type === 'Herói').length > 0 && !isHeroGroupValid([...deck.filter(c => c.type === 'Herói'), card]);
                      const isFull = deck.length >= 35;
                      const blocked = isDup || isHeroBlocked || isFull;

                      return (
                        <button
                          type="button"
                          disabled={blocked}
                          onClick={() => {
                            if (blocked) return;
                            onAddToDeck(card);
                          }}
                          className={`font-cinzel font-bold uppercase tracking-wider px-2.5 py-1.5 rounded-[2px] text-[10px] transition flex items-center gap-1 shrink-0 cursor-pointer ${
                            blocked 
                              ? 'bg-[#17121e] text-[#6d6355] cursor-not-allowed border border-[#c8a252]/15' 
                              : 'ld-forged-cta'
                          }`}
                        >
                          {isDup ? 'No deck' : isHeroBlocked ? 'Herói único' : isFull ? 'Deck Cheio' : <><Plus size={12} /> Adicionar</>}
                        </button>
                      );
                    })()}
                  </div>
                );
              })}
              {filteredQuickAddCards.length === 0 && (
                <div className="text-center py-8 text-[#8e8270] text-xs font-lore">
                  Nenhuma carta encontrada com os filtros atuais.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUGGESTED CARDS LIST DRAWER */}
      {showSuggestionsDrawer && (
        <div className="absolute top-[104px] left-3 right-3 sm:right-auto bottom-16 sm:w-88 bg-[#120e17]/95 backdrop-blur-xl border border-[#c8a252]/45 rounded-[3px] shadow-[0_20px_50px_rgba(0,0,0,0.9)] flex flex-col z-30 animate-in slide-in-from-left duration-200 overflow-hidden">
          {/* Drawer Header */}
          <div className="p-3.5 border-b border-[#c8a252]/28 bg-[#0c0910] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-[3px] bg-[#1e170f] border border-[#c8a252]/45 flex items-center justify-center text-[#e8c367] shrink-0">
                <Sparkles size={15} />
              </div>
              <div className="min-w-0">
                <h4 className="font-cinzel font-bold text-xs uppercase tracking-wider text-[#f5ecda] flex items-center gap-2 truncate">
                  <span>Cartas Sugeridas</span>
                  <span className="text-[10px] font-mono text-[#e8c367] bg-[#1e170f] px-1.5 py-0.5 rounded-[2px] border border-[#c8a252]/40">
                    {filteredSuggestions.length}
                  </span>
                </h4>
                <p className="text-[11px] font-lore text-[#b8aa93] truncate">Sinergia calculada com seu deck atual</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowSuggestionsDrawer(false)}
              className="p-1.5 text-[#b8aa93] hover:text-[#f5ecda] rounded-[2px] hover:bg-[#241b13] transition cursor-pointer"
              title="Fechar sugestões"
            >
              <X size={16} />
            </button>
          </div>

          {/* Search & Filters */}
          <div className="p-3 border-b border-[#c8a252]/20 bg-[#0e0b13] space-y-2">
            <div className="relative">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#c8a252]/70" />
              <input
                type="text"
                value={suggestionSearch}
                onChange={(e) => setSuggestionSearch(e.target.value)}
                placeholder="Buscar por nome, arquétipo ou efeito..."
                className="w-full bg-[#09070c] border border-[#c8a252]/28 rounded-[2px] pl-8 pr-3 py-1.5 text-xs text-[#f5ecda] placeholder-[#7f7462] focus:outline-none focus:border-[#e8c367] transition"
              />
              {suggestionSearch && (
                <button 
                  type="button"
                  onClick={() => setSuggestionSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#b8aa93] hover:text-white cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <div className="flex gap-1 overflow-x-auto pb-1 text-[10px]">
              {NEURAL_FILTERS.map(f => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setActiveFilter(f)}
                  className={`px-2 py-0.5 rounded-[2px] font-cinzel font-bold uppercase tracking-wider whitespace-nowrap transition border cursor-pointer ${
                    activeFilter === f
                      ? 'bg-[#2a1f10] text-[#f3d997] border-[#d4af37]/60'
                      : 'bg-[#17121e] text-[#b8aa93] border-[#c8a252]/18 hover:text-[#f5ecda]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {/* List of Cards */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {filteredSuggestions.length > 0 ? (
              filteredSuggestions.map(({ card, reasons }, idx) => {
                const typeStyle = TYPE_COLORS[card.type] || TYPE_COLORS['Combatente'];
                return (
                  <div
                    key={`${card.id || card.code || card.name}-${idx}`}
                    className="bg-[#0e0b13] border border-[#c8a252]/25 hover:border-[#e8c367]/55 rounded-[3px] p-3 transition flex flex-col gap-2 group"
                  >
                    <div className="flex items-start gap-3">
                      <div 
                        onClick={() => onInspectCard(card)}
                        className="w-12 h-16 rounded-[2px] overflow-hidden bg-[#09070c] border shrink-0 cursor-pointer shadow relative transition"
                        style={{ borderColor: typeStyle.border }}
                      >
                        {card.imageUrl ? (
                          <img src={card.imageUrl} alt={card.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center font-bold text-base" style={{ color: typeStyle.color }}>
                            {(card.name || '?').charAt(0)}
                          </div>
                        )}
                        <span className="absolute top-0.5 left-0.5 bg-black/85 text-[#e8c367] font-mono text-[9px] font-bold px-1 rounded-[2px]">
                          {card.ct}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                          <span 
                            className="text-[9px] font-cinzel font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-[2px] border"
                            style={{ 
                              backgroundColor: typeStyle.bgBadge, 
                              color: typeStyle.textBadge, 
                              borderColor: typeStyle.border 
                            }}
                          >
                            {card.type}
                          </span>
                          {card.archetype && (
                            <span className="text-[9px] text-[#b8aa93] truncate max-w-[120px]">
                              {card.archetype}
                            </span>
                          )}
                        </div>

                        <h5 
                          onClick={() => onInspectCard(card)}
                          className="text-xs font-cinzel font-bold text-[#f5ecda] group-hover:text-[#e8c367] transition truncate cursor-pointer"
                        >
                          {card.name}
                        </h5>

                        <div className="flex items-center gap-2 mt-1 text-[11px] font-mono text-[#b8aa93]">
                          <span className="text-[#e8c367] font-bold">CT {card.ct}</span>
                          {card.attack !== undefined && card.defense !== undefined && (
                            <span>• <span className="text-red-400 font-bold">⚔{card.attack}</span> / <span className="text-emerald-400 font-bold">🛡{card.defense}</span></span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1 pt-1.5 border-t border-[#c8a252]/15">
                      {reasons.map((r, rIdx) => (
                        <div key={rIdx} className="text-[11px] font-lore text-[#dfd4be] flex items-start gap-1.5">
                          <Sparkle size={11} className="text-[#c8a252] shrink-0 mt-0.5" />
                          <span className="leading-tight">{r}</span>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 pt-1 mt-0.5">
                      <button
                        type="button"
                        onClick={() => onInspectCard(card)}
                        className="px-2.5 py-1.5 rounded-[2px] bg-[#17121e] hover:bg-[#241b13] text-[#dfd4be] hover:text-[#f5ecda] text-[10px] font-cinzel font-bold uppercase tracking-wider transition flex items-center justify-center gap-1 border border-[#c8a252]/30 cursor-pointer"
                        title="Inspecionar carta"
                      >
                        <Eye size={12} />
                        <span>Ver</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onAddToDeck(card)}
                        className="flex-1 py-1.5 px-3 rounded-[2px] ld-forged-cta text-[10px] font-cinzel font-black uppercase tracking-wider transition flex items-center justify-center gap-1 cursor-pointer"
                        title="Adicionar carta ao deck"
                      >
                        <Plus size={13} />
                        <span>Adicionar ao Deck</span>
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="text-center py-12 text-[#8e8270]">
                <Sparkles size={28} className="mx-auto mb-2 opacity-40 text-[#c8a252]" />
                <p className="text-xs font-cinzel font-bold text-[#dfd4be]">Nenhuma sugestão encontrada.</p>
                <p className="text-[11px] font-lore text-[#8e8270] mt-1">Adicione mais cartas ao deck para descobrir sinergias.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SELECTED CARD / SYNERGY INSPECTOR DRAWER */}
      {selectedNode && (
        <div className="absolute top-[104px] right-3 left-3 sm:left-auto bottom-16 sm:w-88 bg-[#120e17]/95 backdrop-blur-xl border border-[#c8a252]/45 rounded-[3px] shadow-[0_20px_50px_rgba(0,0,0,0.9)] flex flex-col z-30 animate-in slide-in-from-right duration-200 overflow-hidden">
          
          {/* Header */}
          <div className="p-3.5 border-b border-[#c8a252]/28 flex items-start justify-between gap-3 bg-[#0c0910]">
            <div className="flex items-center gap-3 min-w-0">
              {selectedNode.card.imageUrl ? (
                <img 
                  src={selectedNode.card.imageUrl} 
                  alt={selectedNode.card.name} 
                  className="w-12 h-16 object-cover rounded-[2px] border shrink-0 shadow"
                  style={{ borderColor: selectedNode.borderColor }}
                />
              ) : (
                <div 
                  className="w-12 h-16 rounded-[2px] bg-[#09070c] border flex items-center justify-center font-bold text-lg shrink-0"
                  style={{ borderColor: selectedNode.borderColor, color: selectedNode.color }}
                >
                  {(selectedNode.card?.name || '?').charAt(0)}
                </div>
              )}
              <div className="min-w-0">
                <span 
                  className="inline-block text-[9px] font-cinzel font-bold uppercase tracking-wider px-2 py-0.5 rounded-[2px] mb-1 border"
                  style={{ 
                    backgroundColor: TYPE_COLORS[selectedNode.type]?.bgBadge, 
                    color: TYPE_COLORS[selectedNode.type]?.textBadge,
                    borderColor: selectedNode.borderColor
                  }}
                >
                  {selectedNode.type}
                </span>
                <h4 className="text-sm font-cinzel font-bold text-[#f5ecda] leading-tight truncate">
                  {selectedNode.card.name}
                </h4>
                <div className="flex items-center gap-2 mt-1 text-xs font-mono text-[#b8aa93]">
                  <span className="text-[#e8c367] font-bold">CT {selectedNode.card.ct}</span>
                  {selectedNode.card.attack !== undefined && selectedNode.card.defense !== undefined && (
                    <span>• <span className="text-red-400">⚔{selectedNode.card.attack}</span> / <span className="text-emerald-400">🛡{selectedNode.card.defense}</span></span>
                  )}
                </div>
              </div>
            </div>
            
            <button 
              type="button"
              onClick={() => setSelectedNodeId(null)}
              className="p-1.5 text-[#b8aa93] hover:text-[#f5ecda] rounded-[2px] hover:bg-[#241b13] transition shrink-0 cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          {/* Action Buttons */}
          <div className="p-3 bg-[#0e0b13] border-b border-[#c8a252]/20 flex gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => onInspectCard(selectedNode.card)}
              className="flex-1 ld-forged-cta py-1.5 px-2.5 rounded-[2px] text-[10px] font-cinzel font-black uppercase tracking-wider transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Eye size={13} /> Detalhes
            </button>

            <button
              type="button"
              onClick={() => {
                setIsLinkingMode(true);
                setLinkingSourceNodeId(selectedNode.id);
              }}
              className="flex-1 bg-[#142a21] hover:bg-[#1b3a2e] border border-[#34d399]/40 text-[#a7f3d0] font-cinzel font-bold uppercase tracking-wider py-1.5 px-2.5 rounded-[2px] text-[10px] transition flex items-center justify-center gap-1.5 cursor-pointer"
              title="Ligar esta carta a outra carta no mapa neural"
            >
              <Link2 size={13} /> Ligar
            </button>
            
            <button
              type="button"
              onClick={() => {
                const idx = deck.findIndex(c => c.name === selectedNode.card.name);
                if (idx !== -1) {
                  onRemoveFromDeck(idx);
                  setSelectedNodeId(null);
                }
              }}
              className="bg-[#2c1216] hover:bg-[#441920] border border-red-800/60 text-red-300 font-cinzel font-bold uppercase tracking-wider py-1.5 px-2.5 rounded-[2px] text-[10px] transition flex items-center justify-center gap-1.5 cursor-pointer"
              title="Remover do Deck"
            >
              <Trash2 size={13} /> Remover
            </button>
          </div>

          {/* Synergy List Section */}
          <div className="flex-1 p-3.5 overflow-y-auto space-y-2.5">
            <div className="flex items-center justify-between text-[10px] font-cinzel font-bold text-[#c8a252] uppercase tracking-wider mb-1">
              <span>Sinergias Ativas no Deck</span>
              <span className="text-[#e8c367] font-mono">({selectedNodeSynergies.length})</span>
            </div>

            {selectedNodeSynergies.length > 0 ? (
              <div className="space-y-2">
                {selectedNodeSynergies.map((item, i) => (
                  <div 
                    key={i}
                    onClick={() => setSelectedNodeId(item.otherNode.id)}
                    className="bg-[#0e0b13] hover:bg-[#1a1421] border border-[#c8a252]/22 hover:border-[#e8c367]/55 p-2.5 rounded-[3px] transition cursor-pointer group"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-cinzel font-bold text-xs text-[#f5ecda] group-hover:text-[#e8c367] transition truncate">
                        {item.otherNode.card.name}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`text-[9px] font-cinzel font-bold uppercase px-1.5 py-0.5 rounded-[2px] whitespace-nowrap border ${
                          item.link.type === 'same_name' ? 'bg-[#2a1f10] text-[#f3d997] border-[#d4af37]/50' :
                          item.link.type === 'effect_interaction' ? 'bg-[#10242c] text-[#a5f3fc] border-[#22d3ee]/40' :
                          item.link.type === 'same_archetype' ? 'bg-[#221530] text-[#e9d5ff] border-[#a855f7]/40' :
                          item.link.type === 'custom' ? 'bg-[#142a21] text-[#a7f3d0] border-[#34d399]/40' :
                          'bg-[#191930] text-[#c7d2fe] border-[#818cf8]/40'
                        }`}>
                          {LINK_COLORS[item.link.type].label}
                        </span>
                        {item.link.type === 'custom' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCustomLinks(prev => prev.filter(l => l.id !== item.link.id));
                            }}
                            className="text-red-400 hover:text-red-300 p-1 hover:bg-red-950/60 rounded-[2px] transition cursor-pointer"
                            title="Remover ligação customizada"
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-[11px] font-lore text-[#b8aa93] leading-relaxed">
                      {item.reason}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 text-[#8e8270]">
                <Info size={24} className="mx-auto mb-2 opacity-50 text-[#c8a252]" />
                <p className="text-xs font-lore">Nenhuma conexão direta ativa com os filtros atuais.</p>
              </div>
            )}
          </div>

          {/* Footer Card Description snippet */}
          <div className="p-3 bg-[#0c0910] border-t border-[#c8a252]/22 text-[11px] font-lore text-[#b8aa93] line-clamp-3">
            {selectedNode.card.description}
          </div>
        </div>
      )}

    </div>
  );
};
