import React, { useState, useMemo, useRef, useEffect } from 'react';
import { X, Search, Save, Download, Trash2, Plus, Minus, AlertTriangle, CheckCircle, BarChart3, Copy, Eye, ChevronDown, ChevronUp, ChevronRight, ChevronLeft, Layers, Network, Cloud, Flame, Dices, Users, FileText, Image as ImageIcon, GitCompare } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { CardData } from '../types';
import { collectionsList, archetypesList } from '../data';
import { useCards, cleanCardCode, getBaseCardCode, getCardDisplayPriority, resolveModernFrameOnly } from '../CardContext';
import { compareCardCodes, isHeroGroupValid, getStructuralDeck, encodeDeckCode, decodeDeckCode } from '../deckUtils';
import { Card } from './Card';
import { CardDetailModal } from './CardDetailModal';
import { CardNeuralMap } from './CardNeuralMap';
import { SavedDecksModal } from './SavedDecksModal';
import { PopularCardsModal } from './PopularCardsModal';
import { MulliganSimulator } from './MulliganSimulatorModal';
import { CommunityDecksModal } from './CommunityDecksModal';
import { DeckImageGeneratorModal } from './DeckImageGeneratorModal';
import { DeckComparatorView } from './DeckComparatorModal';

interface DeckBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  tourForceReady?: boolean;
  tourForceTab?: 'build' | 'mulligan' | 'neural' | 'compare' | 'stats';
}

export const DeckBuilderModal: React.FC<DeckBuilderModalProps> = ({
  isOpen,
  onClose,
  tourForceReady = false,
  tourForceTab
}) => {
  const { cards: allCards } = useCards();
  const [deck, setDeck] = useState<CardData[]>([]);
  const [sideDeck, setSideDeck] = useState<CardData[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [importCode, setImportCode] = useState("");
  const [activeTab, setActiveTab] = useState<'build' | 'neural' | 'mulligan' | 'compare' | 'stats' | 'save'>('build');
  const [inspectCard, setInspectCard] = useState<CardData | null>(null);
  const [showCloudDecksModal, setShowCloudDecksModal] = useState(false);
  const [showPopularModal, setShowPopularModal] = useState(false);
  const [showCommunityDecksModal, setShowCommunityDecksModal] = useState(false);
  const [showDeckImageModal, setShowDeckImageModal] = useState(false);
  const [filters, setFilters] = useState({
    type: "Todos",
    archetype: "Todos",
    collection: "Todos",
    frame: "Todos",
    ct: "Todos",
    minAtk: "",
    minDef: "",
    effectWord: ""
  });

  const [isFiltersCollapsed, setIsFiltersCollapsed] = useState(false);
  const [isDeckCollapsed, setIsDeckCollapsed] = useState(false);
  const [isTopBarMinimized, setIsTopBarMinimized] = useState(false);
  const [deckMode, setDeckMode] = useState<'normal' | 'mesao'>('normal');
  const [hasSelectedMode, setHasSelectedMode] = useState<boolean>(tourForceReady);

  const minMainCards = deckMode === 'mesao' ? 35 : 30;
  const maxMainCards = deckMode === 'mesao' ? 40 : 35;

  useEffect(() => {
    if (isOpen) {
      setIsTopBarMinimized(false);
      if (tourForceReady || tourForceTab) {
        setHasSelectedMode(true);
        setIsFiltersCollapsed(false);
        setIsDeckCollapsed(false);
        if (tourForceTab) {
          setActiveTab(tourForceTab);
        }
        if (deck.length === 0 && allCards.length > 0) {
          const insanis = getStructuralDeck('Insanis', allCards);
          if (insanis.mainDeck.length > 0) {
            setDeckMode('normal');
            setDeck(insanis.mainDeck);
            setSideDeck(insanis.sideDeck);
          }
        }
      }
    }
  }, [isOpen, tourForceReady, tourForceTab, allCards.length]);

  // Helper to determine Hero Identity
  const getIdentity = (name: string) => {
    const n = (name || "").toLowerCase();
    // Regras Específicas
    if (n.includes("mahina")) return "Mahina";
    if (n.includes("otto") || n.includes("asmonious")) return "Asmonious";
    if (n.includes("vellret")) return "Vellret";
    
    // Padrão: Primeira palavra
    return (name || "").split(/[\s-]/)[0];
  };

  // --- Logic ---

  const addToDeck = (card: CardData, isSide: boolean = false) => {
    // Deck size limit (max 35 cards in normal main deck or 40 in mesao, max 5 cards in side deck)
    if (!isSide && deck.length >= maxMainCards) {
      alert(`O deck principal já atingiu o limite máximo de ${maxMainCards} cartas (${deckMode === 'mesao' ? 'Deck Mesão' : 'Deck Normal'}).`);
      return;
    }
    if (isSide && sideDeck.length >= 5) {
      alert("O side deck já atingiu o limite máximo de 5 cartas.");
      return;
    }

    // 1 Copy Limit Rule (by name)
    if (deck.some(c => c.name === card.name) || sideDeck.some(c => c.name === card.name)) {
      alert(`Você já possui uma carta chamada "${card.name}" no deck. Apenas 1 cópia com o mesmo nome é permitida (Deck + Side Deck).`);
      return;
    }

    // Hero Restriction Logic: Somente 1 herói no deck (com exceções para heróis que interagem)
    if (card.type === 'Herói' && !isSide) {
      const existingHeroes = deck.filter(c => c.type === 'Herói');
      const testHeroes = [...existingHeroes, card];
      
      if (!isHeroGroupValid(testHeroes)) {
        alert(`O herói "${card.name}" não pôde ser adicionado. Regras de deck build: permitido somente 1 Herói no deck principal (exceto variações do mesmo herói como Mahina, ou heróis com nomes diferentes que citem seus nomes completos nos efeitos, ex: Salazar Sucumbido pelo Caos + Conceito Caos, Von Linden + Selena Macroverso Inverso, Labri + Jenos Destinado).`);
        return;
      }
    }

    if (isSide) {
      setSideDeck([...sideDeck, card].sort((a, b) => compareCardCodes(a.code, b.code)));
    } else {
      setDeck([...deck, card].sort((a, b) => compareCardCodes(a.code, b.code)));
    }
  };

  const removeFromDeck = (indexToRemove: number, isSide: boolean = false) => {
    if (isSide) {
      setSideDeck(sideDeck.filter((_, index) => index !== indexToRemove));
    } else {
      setDeck(deck.filter((_, index) => index !== indexToRemove));
    }
  };

  const clearDeck = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setDeck([]);
    setSideDeck([]);
    setConfirmClear(false);
  };

  // --- Import / Export ---

  const isValidToSave = useMemo(() => {
    const hasValidSize = deck.length >= minMainCards && deck.length <= maxMainCards && sideDeck.length <= 5;
    const mainHeroes = deck.filter(c => c.type === 'Herói');
    
    const hasSingleHeroIdentity = isHeroGroupValid(mainHeroes);

    const allCards = [...deck, ...sideDeck];
    const uniqueNames = new Set(allCards.map(c => c.name));
    const hasNoDuplicates = uniqueNames.size === allCards.length;

    return hasValidSize && hasSingleHeroIdentity && hasNoDuplicates;
  }, [deck, sideDeck, minMainCards, maxMainCards]);

  const generateDeckCode = () => {
    if (!isValidToSave) return "";
    return encodeDeckCode(deck, sideDeck);
  };

  const loadDeckFromCode = () => {
    try {
      const decoded = decodeDeckCode(importCode, allCards);
      if (!decoded.isValid && decoded.main.length === 0 && decoded.side.length === 0) {
        alert("Código de deck inválido ou vazio. Verifique se copiou o código completo.");
        return;
      }

      if (decoded.main.length > 35) {
        setDeckMode('mesao');
      }
      setDeck(decoded.main);
      setSideDeck(decoded.side);
      setImportCode("");
      setActiveTab('build');
      alert(`Deck carregado com sucesso! ${decoded.main.length} cartas no principal, ${decoded.side.length} no side deck.${decoded.missingCount > 0 ? ` (${decoded.missingCount} cartas não identificadas).` : ''}`);
    } catch (e) {
      alert("Código de deck inválido. Verifique se o código está correto.");
    }
  };

  // --- Stats ---

  const stats = useMemo(() => {
    const counts = {
      Heroi: 0,
      Combatente: 0,
      Equipamento: 0,
      Efeito: 0,
      Token: 0,
      Total: deck.length
    };
    
    // Initialize buckets 0 to 12 (12 will be 12+)
    const ctDistribution: Record<number, number> = {};
    for (let i = 0; i <= 12; i++) {
      ctDistribution[i] = 0;
    }

    deck.forEach(card => {
      // Count Types
      if (card.type === 'Herói') counts.Heroi++;
      else if (card.type === 'Combatente') counts.Combatente++;
      else if (card.type === 'Equipamento') counts.Equipamento++;
      else if (card.type === 'Efeito') counts.Efeito++;
      else if (card.type === 'Token') counts.Token++;

      // Count CT
      let ct = card.ct || 0;
      if (ct > 12) ct = 12; // Group 12+
      ctDistribution[ct] = (ctDistribution[ct] || 0) + 1;
    });

    return { counts, ctDistribution };
  }, [deck]);

  const isValidDeckSize = deck.length >= minMainCards && deck.length <= maxMainCards && sideDeck.length <= 5;

  // --- Filtered Pool ---
  const filteredPool = useMemo(() => {
    // Agrupar allCards por código base canônico para que variações (skins, artes alternativas,
    // mesmo de outras coleções como LOUCURAS CAÓTICAS) usem o MESMO ESPAÇO como variação!
    const groupedByCard = new Map<string, CardData[]>();
    for (const card of allCards) {
      const baseCode = getBaseCardCode(card.code, card.parentCode);
      const key = baseCode;
      if (!groupedByCard.has(key)) {
        groupedByCard.set(key, []);
      }
      groupedByCard.get(key)!.push(card);
    }

    const poolCards: CardData[] = [];
    groupedByCard.forEach((group) => {
      // Preserva a identidade canônica da carta: cartas de origem Legado aparecem com frame Legado!
      const legacyBase = group.find(c => (c.frame || 'Legado') === 'Legado' && !c.code?.endsWith('-M'));
      let chosenCard = legacyBase || group[0];

      // Consolida variantes
      const allVariants: any[] = [];
      const baseGroupCode = getBaseCardCode(chosenCard.code, chosenCard.parentCode);
      group.forEach(item => {
        if (item.variants && item.variants.length > 0) {
          item.variants.forEach(v => {
            const vBase = getBaseCardCode(v.code || item.code);
            if (vBase === baseGroupCode && !allVariants.some(existing => existing.imageUrl === v.imageUrl)) {
              allVariants.push({
                ...v,
                code: cleanCardCode(v.code)
              });
            }
          });
        }
        if (item.imageUrl && item.imageUrl !== chosenCard.imageUrl) {
          if (!allVariants.some(existing => existing.imageUrl === item.imageUrl)) {
            allVariants.push({
              id: item.id || `var_${item.code}`,
              name: item.variationType || (item.frame === 'Moderno' ? 'Novo Frame' : 'Legado'),
              imageUrl: item.imageUrl,
              frame: item.frame || 'Legado',
              code: cleanCardCode(item.code),
              collection: item.collection,
              rarity: item.rarity,
              tier: item.tier
            });
          }
        }
      });

      poolCards.push({
        ...chosenCard,
        code: cleanCardCode(chosenCard.code),
        variants: allVariants.length > 0 ? allVariants : chosenCard.variants
      });
    });

    return poolCards.filter(card => {
      const matchesSearch = (card.name || "").toLowerCase().includes((searchTerm || "").toLowerCase()) || 
                            (card.code || "").toLowerCase().includes((searchTerm || "").toLowerCase());
      
      const matchesType = filters.type === "Todos" || card.type === filters.type;
      const matchesArch = filters.archetype === "Todos" || (card.archetype || "").includes(filters.archetype);
      const matchesColl = filters.collection === "Todos" || 
                          card.collection === filters.collection ||
                          Boolean(card.variants && card.variants.some((v: any) => v.collection === filters.collection));
      const matchesFrame = filters.frame === "Todos" || (card.frame || "Legado") === filters.frame;
      const matchesCt = filters.ct === "Todos" || card.ct === parseInt(filters.ct);
      
      const matchesAtk = filters.minAtk === "" || (card.attack !== undefined && card.attack === parseInt(filters.minAtk));
      const matchesDef = filters.minDef === "" || (card.defense !== undefined && card.defense === parseInt(filters.minDef));
      const matchesEffectWord = filters.effectWord === "" || (card.description || "").toLowerCase().includes((filters.effectWord || "").toLowerCase());
      
      return matchesSearch && matchesType && matchesArch && matchesColl && matchesFrame && matchesCt && matchesAtk && matchesDef && matchesEffectWord;
    }).sort((a, b) => compareCardCodes(a.code, b.code));
  }, [allCards, searchTerm, filters]);

  const [visibleCount, setVisibleCount] = useState(60);
  const poolScrollContainerRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  // Reset pagination when search or filters change or when modal opens
  useEffect(() => {
    setVisibleCount(60);
    if (poolScrollContainerRef.current) {
      poolScrollContainerRef.current.scrollTop = 0;
    }
  }, [searchTerm, filters, isOpen]);

  // Infinite scroll intersection observer for pool library
  useEffect(() => {
    if (!isOpen || activeTab !== 'build' || visibleCount >= filteredPool.length) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + 40, filteredPool.length));
        }
      },
      {
        root: poolScrollContainerRef.current,
        rootMargin: '450px',
        threshold: 0.01,
      }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [isOpen, activeTab, visibleCount, filteredPool.length]);

  const displayedPool = filteredPool.slice(0, visibleCount);

  if (!isOpen) return null;

  return (
    <div data-tour-id="tour-deckbuilder-main" className="fixed inset-0 z-[100] flex flex-col bg-[#0a0a0c] animate-in fade-in zoom-in duration-200">
      
      {/* Tela Inicial de Escolha do Formato: Deck Normal ou Deck Mesão */}
      {!hasSelectedMode && (
        <div className="absolute inset-0 z-[200] bg-black/90 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-slate-900 border-2 border-purple-500/40 rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-[0_0_50px_rgba(168,85,247,0.25)] relative">
            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-2 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition"
              title="Fechar"
            >
              <X size={20} />
            </button>

            <div className="text-center mb-6">
              <div className="w-12 h-12 rounded-2xl bg-purple-600/20 border border-purple-500/40 flex items-center justify-center text-purple-400 mx-auto mb-3">
                <Layers size={26} />
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                ESCOLHA O MODO DE DECK
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                Selecione qual formato de deck você deseja montar agora:
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <button
                type="button"
                onClick={() => {
                  setDeckMode('normal');
                  setHasSelectedMode(true);
                }}
                className="p-5 rounded-2xl bg-slate-950 hover:bg-purple-950/40 border-2 border-purple-500/50 hover:border-purple-400 text-left transition-all group shadow-lg hover:scale-[1.02] active:scale-95 flex flex-col justify-between gap-3"
              >
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-purple-600 text-white mb-2">
                    1v1 Oficial
                  </span>
                  <h3 className="text-lg font-black text-white group-hover:text-purple-300 transition">
                    Deck Normal
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    De <strong>30 a 35 cartas</strong> no Deck Principal (contando com Heróis) + até 5 no Side Deck.
                  </p>
                </div>
                <span className="text-xs font-bold text-purple-400 group-hover:text-purple-300 flex items-center gap-1">
                  Montar Deck Normal →
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDeckMode('mesao');
                  setHasSelectedMode(true);
                }}
                className="p-5 rounded-2xl bg-slate-950 hover:bg-amber-950/30 border-2 border-amber-500/50 hover:border-amber-400 text-left transition-all group shadow-lg hover:scale-[1.02] active:scale-95 flex flex-col justify-between gap-3"
              >
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-500 text-slate-950 mb-2">
                    4 Jogadores
                  </span>
                  <h3 className="text-lg font-black text-white group-hover:text-amber-300 transition">
                    Deck Mesão
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    De <strong>35 a 40 cartas</strong> no Deck Principal (contando com Heróis) + até 5 no Side Deck.
                  </p>
                </div>
                <span className="text-xs font-bold text-amber-400 group-hover:text-amber-300 flex items-center gap-1">
                  Montar Deck Mesão →
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cloud Decks Modal */}
      <SavedDecksModal
        isOpen={showCloudDecksModal}
        onClose={() => setShowCloudDecksModal(false)}
        currentMainDeck={deck}
        currentSideDeck={sideDeck}
        currentDeckMode={deckMode}
        onLoadDeck={(m, s, mode) => {
          if (mode === 'mesao' || m.length > 35) setDeckMode('mesao');
          else if (mode === 'normal') setDeckMode('normal');
          setDeck(m);
          setSideDeck(s);
          setHasSelectedMode(true);
        }}
        allCards={allCards}
      />

      {/* Community Decks Mural Modal */}
      <CommunityDecksModal
        isOpen={showCommunityDecksModal}
        onClose={() => setShowCommunityDecksModal(false)}
        currentMainDeck={deck}
        currentSideDeck={sideDeck}
        currentDeckMode={deckMode}
        onLoadDeck={(m, s, mode) => {
          if (mode === 'mesao' || m.length > 35) setDeckMode('mesao');
          else if (mode === 'normal') setDeckMode('normal');
          setDeck(m);
          setSideDeck(s);
          setHasSelectedMode(true);
          setActiveTab('build');
        }}
        allCards={allCards}
      />

      {/* Popular Cards Meta Modal */}
      <PopularCardsModal
        isOpen={showPopularModal}
        onClose={() => setShowPopularModal(false)}
        allCards={allCards}
        onSelectCard={(c) => setInspectCard(c)}
      />

      {/* Deck Image Generator Modal (PNG) */}
      <DeckImageGeneratorModal
        isOpen={showDeckImageModal}
        onClose={() => setShowDeckImageModal(false)}
        deck={deck}
        sideDeck={sideDeck}
        isValidDeck={isValidToSave}
      />

      {/* Inspect Modal (rendered after and with z-[180] so it always appears above PopularCardsModal) */}
      <CardDetailModal 
        card={inspectCard} 
        onClose={() => setInspectCard(null)} 
        onSelectRelated={(related) => setInspectCard(related)}
      />

      {/* Header */}
      {isTopBarMinimized ? (
        <div className="bg-[#070510]/95 border-b border-amber-500/35 px-3 py-1 flex items-center justify-center shrink-0 relative z-30 shadow-md">
          <button
            type="button"
            onClick={() => setIsTopBarMinimized(false)}
            className="px-4 py-0.5 rounded-full bg-purple-950/80 hover:bg-purple-900 border border-amber-500/45 text-amber-300 hover:text-white transition flex items-center gap-1.5 text-[10px] font-cyber font-bold uppercase tracking-wider shadow cursor-pointer"
            title="Expandir barra superior do Monte Seu Deck"
          >
            <ChevronDown size={15} className="text-amber-400 animate-bounce" />
          </button>
        </div>
      ) : (
        <div data-tour-id="tour-deckbuilder-tools" className="bg-[#070510]/95 border-b border-amber-500/35 p-2 md:p-4 flex flex-col md:flex-row justify-between items-center shadow-[0_10px_30px_rgba(0,0,0,0.85)] gap-2 md:gap-0 shrink-0 relative">
          <div className="flex flex-col md:flex-row items-center gap-2 md:gap-4 w-full md:w-auto">
            <div className="flex items-center gap-2.5">
              <div className="cyber-arcane-btn w-8 h-8 bg-purple-950/80 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
                <Save size={16} />
              </div>
              <div>
                <span className="block text-[9px] font-mono uppercase tracking-[0.22em] text-cyan-400">
                  FORJA DE GRIMÓRIO // DECKBUILDER
                </span>
                <h2 className="text-base md:text-xl font-cinzel font-black text-white tracking-wider whitespace-nowrap">
                  MONTE SEU DECK
                </h2>
              </div>
            </div>
            <div className="flex bg-[#0c0918] border border-purple-500/30 p-1 w-full md:w-auto overflow-x-auto gap-1">
              <button 
                onClick={() => setActiveTab('build')}
                className={`cyber-arcane-btn flex-1 md:flex-none px-2.5 md:px-3.5 py-1.5 text-[10px] md:text-xs font-cyber font-bold uppercase tracking-wider transition whitespace-nowrap ${activeTab === 'build' ? 'bg-purple-700 text-white border border-amber-400/50 shadow-[0_0_12px_rgba(168,85,247,0.4)]' : 'text-slate-400 hover:text-white'}`}
              >
                Montar
              </button>
              <button 
                onClick={() => setActiveTab('mulligan')}
                className={`cyber-arcane-btn flex-1 md:flex-none px-2.5 md:px-3.5 py-1.5 text-[10px] md:text-xs font-cyber font-bold uppercase tracking-wider transition whitespace-nowrap flex items-center justify-center gap-1.5 ${activeTab === 'mulligan' ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-950/50 border border-emerald-400/50' : 'text-emerald-300 hover:text-white'}`}
                title="Simular Mão Inicial de 5 cartas, Mulligan 1x e Probabilidades exatas"
              >
                <Dices size={14} className={activeTab === 'mulligan' ? 'text-white' : 'text-emerald-400'} />
                <span>Mão Inicial / Mulligan</span>
              </button>
              <button 
                onClick={() => setActiveTab('neural')}
                className={`cyber-arcane-btn flex-1 md:flex-none px-2.5 md:px-3.5 py-1.5 text-[10px] md:text-xs font-cyber font-bold uppercase tracking-wider transition whitespace-nowrap flex items-center justify-center gap-1.5 ${activeTab === 'neural' ? 'bg-gradient-to-r from-purple-700 to-indigo-700 text-white shadow-lg shadow-purple-900/50 border border-cyan-400/50' : 'text-slate-400 hover:text-white'}`}
                title="Visualizar Mapa Neural interativo de sinergias do Deck"
              >
                <Network size={14} className={activeTab === 'neural' ? 'text-cyan-300 animate-pulse' : 'text-cyan-400'} />
                <span>Mapa Neural</span>
              </button>
              <button 
                onClick={() => setActiveTab('compare')}
                className={`cyber-arcane-btn flex-1 md:flex-none px-2.5 md:px-3.5 py-1.5 text-[10px] md:text-xs font-cyber font-bold uppercase tracking-wider transition whitespace-nowrap flex items-center justify-center gap-1.5 ${activeTab === 'compare' ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-lg shadow-cyan-950/50 border border-cyan-400/50' : 'text-cyan-300 hover:text-white'}`}
                title="Comparar dois decks lado a lado (Cartas em comum, exclusivas e curva CT)"
              >
                <GitCompare size={14} className={activeTab === 'compare' ? 'text-white' : 'text-cyan-400'} />
                <span>Comparar Decks</span>
              </button>
              <button 
                onClick={() => setActiveTab('stats')}
                className={`cyber-arcane-btn flex-1 md:flex-none px-2.5 md:px-3.5 py-1.5 text-[10px] md:text-xs font-cyber font-bold uppercase tracking-wider transition whitespace-nowrap ${activeTab === 'stats' ? 'bg-purple-700 text-white border border-amber-400/50' : 'text-slate-400 hover:text-white'}`}
              >
                Estatísticas
              </button>
              <button 
                onClick={() => setActiveTab('save')}
                className={`cyber-arcane-btn flex-1 md:flex-none px-2.5 md:px-3.5 py-1.5 text-[10px] md:text-xs font-cyber font-bold uppercase tracking-wider transition whitespace-nowrap ${activeTab === 'save' ? 'bg-purple-700 text-white border border-amber-400/50' : 'text-slate-400 hover:text-white'}`}
              >
                Salvar/Carregar
              </button>
              <button 
                onClick={() => setShowCommunityDecksModal(true)}
                className="cyber-arcane-btn flex-1 md:flex-none px-2.5 md:px-3 py-1.5 text-[10px] md:text-xs font-cyber font-bold uppercase tracking-wider transition whitespace-nowrap flex items-center justify-center gap-1.5 bg-gradient-to-r from-amber-600/30 to-purple-800/70 text-amber-200 hover:text-white border border-amber-500/40 shadow-sm active:scale-95"
                title="Explorar e publicar Decklists no Mural da Comunidade"
              >
                <Users size={13} className="text-amber-300" />
                <span>Mural de Decks</span>
              </button>
              <button 
                onClick={() => setShowCloudDecksModal(true)}
                className="cyber-arcane-btn flex-1 md:flex-none px-2.5 md:px-3 py-1.5 text-[10px] md:text-xs font-cyber font-bold uppercase tracking-wider transition whitespace-nowrap flex items-center justify-center gap-1.5 bg-gradient-to-r from-purple-800 to-indigo-800 text-purple-200 hover:text-white border border-purple-600/40 shadow-sm active:scale-95"
                title="Acessar meus decks salvos na nuvem"
              >
                <Cloud size={13} className="text-purple-300" />
                <span>Decks na Nuvem</span>
              </button>
              <button 
                onClick={() => setShowPopularModal(true)}
                className="cyber-arcane-btn flex-1 md:flex-none px-2.5 md:px-3 py-1.5 text-[10px] md:text-xs font-cyber font-bold uppercase tracking-wider transition whitespace-nowrap flex items-center justify-center gap-1.5 bg-gradient-to-r from-red-950/80 to-amber-950/80 text-amber-200 hover:text-white border border-amber-600/40 shadow-sm active:scale-95"
                title="Ver as 10 cartas mais usadas no Meta por categoria"
              >
                <Flame size={13} className="text-red-400" />
                <span>Cartas Populares</span>
              </button>
              <button 
                onClick={() => setShowDeckImageModal(true)}
                className="cyber-arcane-btn flex-1 md:flex-none px-2.5 md:px-3 py-1.5 text-[10px] md:text-xs font-cyber font-bold uppercase tracking-wider transition whitespace-nowrap flex items-center justify-center gap-1.5 bg-gradient-to-r from-emerald-800 to-teal-800 text-emerald-100 hover:text-white border border-emerald-500/40 shadow-sm active:scale-95"
                title="Gerar Lista de Deck para Torneio + Imagem do Deck (PDF / PNG)"
              >
                <FileText size={13} className="text-emerald-300" />
                <span>Lista & Imagem p/ Torneio (PDF)</span>
              </button>
            </div>
          </div>
          
          <div className="flex items-center gap-2 md:gap-3 w-full md:w-auto justify-between md:justify-end">
            {/* Seletor de Formato de Deck: Normal (30-35) vs Mesão (35-40) */}
            <div className="flex bg-[#0c0918] p-0.5 border border-purple-500/35">
              <button
                type="button"
                onClick={() => setDeckMode('normal')}
                className={`cyber-arcane-btn px-2 md:px-2.5 py-1 text-[10px] md:text-xs font-cyber font-bold uppercase tracking-wider transition whitespace-nowrap ${
                  deckMode === 'normal'
                    ? 'bg-purple-700 text-white border border-purple-400/50 shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Deck Normal: 30 a 35 cartas no Deck Principal (contando com Heróis)"
              >
                Deck Normal
              </button>
              <button
                type="button"
                onClick={() => setDeckMode('mesao')}
                className={`cyber-arcane-btn px-2 md:px-2.5 py-1 text-[10px] md:text-xs font-cyber font-bold uppercase tracking-wider transition whitespace-nowrap ${
                  deckMode === 'mesao'
                    ? 'bg-amber-500 text-slate-950 border border-amber-300 shadow'
                    : 'text-amber-300/80 hover:text-amber-200'
                }`}
                title="Deck Mesão: 35 a 40 cartas no Deck Principal (contando com Heróis)"
              >
                Deck Mesão
              </button>
            </div>

            <div className={`cyber-arcane-btn px-2.5 md:px-3 py-1 border flex items-center gap-2 ${isValidDeckSize ? 'bg-emerald-950/60 border-emerald-500/60 text-emerald-400' : 'bg-red-950/60 border-red-500/60 text-red-400'}`}>
              <span className="font-mono font-bold text-sm md:text-lg">{deck.length}</span>
              <span className="text-[10px] md:text-xs font-mono uppercase">/ {minMainCards}-{maxMainCards} Cartas</span>
            </div>
            <button
              type="button"
              onClick={() => setIsTopBarMinimized(true)}
              className="cyber-arcane-btn p-2 bg-[#0c0918] hover:bg-purple-950/60 border border-purple-500/30 text-slate-400 hover:text-amber-300 transition"
              title="Minimizar barra superior"
            >
              <ChevronUp size={18} />
            </button>
            <button onClick={onClose} className="cyber-arcane-btn p-2 bg-[#0c0918] hover:bg-red-950/60 border border-amber-500/30 hover:border-red-500/50 text-slate-300 hover:text-white transition">
              <X size={20} />
            </button>
          </div>
        </div>
      )}

      {/* Content Area */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden relative">
        
        {/* Floating Expand Button (Mobile Only) */}
        {activeTab === 'build' && isDeckCollapsed && (
          <button 
            onClick={() => setIsDeckCollapsed(false)}
            className="md:hidden absolute bottom-6 right-6 z-50 bg-purple-600 hover:bg-purple-500 text-white p-4 rounded-full shadow-xl shadow-purple-900/50 animate-in fade-in zoom-in border border-white/10"
            title="Ver Deck"
          >
            <div className="flex flex-col items-center gap-1">
               <ChevronUp size={24} />
               <span className="text-[10px] font-bold">{deck.length}</span>
            </div>
          </button>
        )}

        {/* LEFT SIDE: Card Pool (Only visible in Build tab) */}
        {activeTab === 'build' && (
          <div className={`flex flex-col border-r border-slate-800 bg-[#0f0f13] transition-all duration-300 min-h-0 ${isDeckCollapsed ? 'w-full flex-1' : 'w-full md:w-1/2 h-1/2 md:h-full'}`}>
            {/* Filters */}
            {!isTopBarMinimized && (
              <div className="border-b border-slate-800 bg-slate-900/30">
                <div 
                  className="p-2 md:p-4 flex justify-between items-center cursor-pointer md:cursor-default"
                  onClick={() => setIsFiltersCollapsed(!isFiltersCollapsed)}
                >
                  <div className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                    <Search size={14} /> Filtros
                  </div>
                  <button className="md:hidden text-slate-400">
                    {isFiltersCollapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                  </button>
                </div>
                
                {!isFiltersCollapsed && (
                  <div className="p-2 md:p-4 pt-0 space-y-2 md:space-y-3 animate-in slide-in-from-top-2">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
                      <input 
                        type="text" 
                        placeholder="Nome ou Código..." 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg py-2 pl-10 pr-4 text-white text-sm focus:border-purple-500 outline-none"
                      />
                    </div>
                    
                      <div className="flex flex-wrap gap-2">
                        <select 
                          className="bg-slate-900 text-xs text-white border border-slate-700 rounded px-2 py-1 outline-none flex-1 min-w-[80px]"
                          value={filters.frame} onChange={(e) => setFilters({...filters, frame: e.target.value})}
                        >
                          <option value="Todos">Frame: Todos</option>
                          <option value="Legado">Legado</option>
                          <option value="Moderno">Moderno</option>
                        </select>

                        <select 
                          className="bg-slate-900 text-xs text-white border border-slate-700 rounded px-2 py-1 outline-none flex-1 min-w-[80px]"
                          value={filters.type} onChange={(e) => setFilters({...filters, type: e.target.value})}
                        >
                        <option value="Todos">Tipo: Todos</option>
                        <option value="Herói">Herói</option>
                        <option value="Combatente">Combatente</option>
                        <option value="Equipamento">Equipamento</option>
                        <option value="Efeito">Efeito</option>
                        <option value="Token">Token</option>
                      </select>

                      <select 
                        className="bg-slate-900 text-xs text-white border border-slate-700 rounded px-2 py-1 outline-none flex-1 min-w-[100px]"
                        value={filters.archetype} onChange={(e) => setFilters({...filters, archetype: e.target.value})}
                      >
                        <option value="Todos">Arq: Todos</option>
                        {Array.from(new Set(allCards.map(c => c.archetype).filter(Boolean).flatMap(a => a?.split(' / ') || []))).sort().map(a => <option key={a} value={a}>{a}</option>)}
                      </select>

                      <select 
                        className="bg-slate-900 text-xs text-white border border-slate-700 rounded px-2 py-1 outline-none w-16"
                        value={filters.ct} onChange={(e) => setFilters({...filters, ct: e.target.value})}
                      >
                        <option value="Todos">CT</option>
                        {[...Array(21)].map((_, i) => <option key={i} value={i}>{i}</option>)}
                      </select>
                    </div>

                    <div className="flex gap-2">
                       <select 
                        className="bg-slate-900 text-xs text-white border border-slate-700 rounded px-2 py-1 outline-none flex-1"
                        value={filters.collection} onChange={(e) => setFilters({...filters, collection: e.target.value})}
                      >
                        <option value="Todos">Coleção: Todas</option>
                        {Array.from(new Set(allCards.map(c => c.collection).filter(Boolean))).sort().map(c => <option key={c} value={c}>{c}</option>)}
                      </select>

                      <input 
                        type="number" 
                        placeholder="ATK" 
                        className="w-14 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-white focus:border-red-500 outline-none"
                        value={filters.minAtk}
                        onChange={(e) => setFilters({...filters, minAtk: e.target.value})}
                      />
                      
                      <input 
                        type="number" 
                        placeholder="VIDA" 
                        className="w-14 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-white focus:border-blue-500 outline-none"
                        value={filters.minDef}
                        onChange={(e) => setFilters({...filters, minDef: e.target.value})}
                      />
                    </div>

                    <div className="flex gap-2">
                      <input 
                        type="text" 
                        placeholder="Palavra no Efeito (ex: Qualquer momento)" 
                        className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-white focus:border-purple-500 outline-none"
                        value={filters.effectWord}
                        onChange={(e) => setFilters({...filters, effectWord: e.target.value})}
                      />
                    </div>

                    <button 
                      onClick={() => setFilters({ type: "Todos", archetype: "Todos", collection: "Todos", frame: "Todos", ct: "Todos", minAtk: "", minDef: "", effectWord: "" })}
                      className="w-full text-center text-xs text-slate-500 hover:text-white underline py-1"
                    >
                      Limpar Filtros
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* List */}
            <div
              ref={poolScrollContainerRef}
              onScroll={(e) => {
                if (!tourForceReady && e.currentTarget.scrollTop > 35 && !isTopBarMinimized) {
                  setIsTopBarMinimized(true);
                }
              }}
              className="flex-1 overflow-y-auto p-2 md:p-4"
            >
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2 md:gap-3">
                {displayedPool.map((card, idx) => {
                  const isInMain = deck.some(c => c.name === card.name);
                  const isInSide = sideDeck.some(c => c.name === card.name);
                  const isInDeck = isInMain || isInSide;
                  return (
                    <div 
                      key={`${card.code || card.name}_${card.collection || ''}_${card.frame || ''}_${idx}`} 
                      className={`cursor-pointer group relative ${isInDeck ? 'opacity-50' : ''}`}
                    >
                      <div className="absolute top-1 right-1 z-10 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity flex flex-col gap-1">
                         {/* Info Button */}
                         <button 
                           type="button"
                           onClick={(e) => { e.stopPropagation(); setInspectCard(card); }}
                           className="bg-blue-600/95 text-white rounded-full p-1.5 md:p-1 shadow-lg hover:scale-110 transition-transform touch-manipulation"
                           title="Ver Detalhes"
                         >
                            <Eye size={13} />
                         </button>
                         {/* Add Button */}
                         {!isInDeck && (
                           <>
                             <button 
                               type="button"
                               onClick={(e) => { e.stopPropagation(); addToDeck(card, false); }}
                               className="bg-green-600/95 text-white rounded-full p-1.5 md:p-1 shadow-lg hover:scale-110 transition-transform touch-manipulation"
                               title="Adicionar ao Deck Principal"
                             >
                                <Plus size={13} />
                             </button>
                             <button 
                               type="button"
                               onClick={(e) => { e.stopPropagation(); addToDeck(card, true); }}
                               className="bg-teal-600/95 text-white rounded-full p-1.5 md:p-1 shadow-lg hover:scale-110 transition-transform touch-manipulation"
                               title="Adicionar ao Side Deck"
                             >
                                <Layers size={13} />
                             </button>
                           </>
                         )}
                      </div>
                      
                      <div 
                        onClick={() => !isInDeck && addToDeck(card, false)}
                        className={`pointer-events-none scale-[0.6] origin-top-left w-[170%] h-[170%] mb-[-70%] mr-[-70%] ${isInDeck ? 'grayscale' : ''}`}
                      >
                         <Card {...card} priority={idx < 24} />
                      </div>
                      
                      {isInDeck && (
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <CheckCircle className="text-green-500 drop-shadow-lg" size={24} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {visibleCount < filteredPool.length && (
                <div ref={sentinelRef} className="h-16 w-full flex items-center justify-center pt-4 pb-2">
                  <button
                    type="button"
                    onClick={() => setVisibleCount(filteredPool.length)}
                    className="flex items-center gap-2 text-xs font-mono text-purple-300 hover:text-white bg-slate-900/90 px-3 py-1.5 rounded-full border border-purple-700/40 transition cursor-pointer"
                  >
                    <div className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-ping" />
                    Carregando mais ({displayedPool.length} de {filteredPool.length}) — Mostrar todas
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* RIGHT SIDE: Current Deck (or Stats/Save view) */}
        <div className={`${activeTab === 'build' ? (isDeckCollapsed ? 'h-0 md:h-full md:w-12 overflow-hidden transition-all duration-300 border-t md:border-t-0 md:border-l border-slate-800' : 'h-1/2 md:h-full md:w-1/2 transition-all duration-300 border-t md:border-t-0 md:border-l border-slate-800') : 'w-full h-full border-none transition-none'} flex flex-col bg-[#0a0a0c] relative min-h-0`}>
          
          {activeTab === 'build' && (
            <>
              <div 
                className="p-2 md:p-4 border-b border-slate-800 flex justify-between items-center bg-slate-900/50 cursor-pointer md:cursor-default shrink-0"
                onClick={() => setIsDeckCollapsed(!isDeckCollapsed)}
              >
                <div className="flex items-center gap-2">
                   <button className="md:hidden text-slate-400">
                      {isDeckCollapsed ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                   </button>
                   <h3 className="font-bold text-white text-sm md:text-base whitespace-nowrap">Seu Deck ({deck.length + sideDeck.length})</h3>
                   <button
                     onClick={(e) => { e.stopPropagation(); setActiveTab('neural'); }}
                     className="ml-1 text-[11px] bg-cyan-950/70 hover:bg-cyan-900/80 text-cyan-300 border border-cyan-700/50 px-2 py-0.5 rounded-md flex items-center gap-1 transition shadow-sm"
                     title="Ver conexões e sinergias no Mapa Neural"
                   >
                     <Network size={12} className="text-cyan-400" />
                     <span className="hidden sm:inline">Mapa Neural</span>
                   </button>
                </div>
                
                {!isDeckCollapsed && (
                  <button onClick={(e) => { e.stopPropagation(); clearDeck(); }} className={`text-xs flex items-center gap-1 px-2 py-1 rounded transition ${confirmClear ? 'text-white bg-red-800 animate-pulse' : 'text-red-400 hover:text-red-300 hover:bg-red-900/20'}`}>
                    <Trash2 size={14} /> <span className="hidden md:inline">{confirmClear ? 'Certeza?' : 'Limpar'}</span>
                  </button>
                )}
              </div>

              {!isDeckCollapsed && (
                <div
                  onScroll={(e) => {
                    if (!tourForceReady && e.currentTarget.scrollTop > 35 && !isTopBarMinimized) {
                      setIsTopBarMinimized(true);
                    }
                  }}
                  className="flex-1 overflow-y-auto p-2 md:p-4 bg-[url('https://www.transparenttextures.com/patterns/carbon-fibre.png')] min-h-0 flex flex-col gap-6"
                >
                  {deck.length === 0 && sideDeck.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-600">
                      <div className="bg-slate-900 p-4 rounded-full mb-4">
                        <Save size={32} />
                      </div>
                      <p className="text-sm text-center px-4">Selecione cartas à esquerda (ou acima) para adicionar.</p>
                    </div>
                  ) : (
                    <>
                      {/* Main Deck */}
                      <div>
                        <h4 className="text-white font-bold mb-3 border-b border-slate-700 pb-1 flex justify-between items-center">
                          <span>Deck Principal ({deckMode === 'mesao' ? 'Modo Mesão' : 'Modo Normal'})</span>
                          <span className={`text-xs px-2 py-0.5 rounded ${deck.length >= minMainCards && deck.length <= maxMainCards ? 'bg-green-900/50 text-green-400' : 'bg-red-900/50 text-red-400'}`}>{deck.length} / {minMainCards}-{maxMainCards}</span>
                        </h4>
                        {deck.length === 0 ? (
                          <div className="text-slate-500 text-sm italic">Vazio</div>
                        ) : (
                          <div className="grid grid-cols-3 md:grid-cols-3 lg:grid-cols-4 gap-2 md:gap-3">
                            {deck.map((card, idx) => (
                              <div key={`main-${idx}`} className="cursor-pointer group relative hover:-translate-y-1 transition-transform">
                                <div className="absolute -top-2 -right-2 z-10 opacity-100 md:opacity-0 group-hover:opacity-100 transition flex gap-1">
                                  <button 
                                     onClick={(e) => { e.stopPropagation(); setInspectCard(card); }}
                                     className="bg-blue-600 text-white rounded-full p-1 shadow-lg hover:scale-110 transition"
                                     title="Ver Detalhes"
                                   >
                                      <Eye size={12} />
                                   </button>
                                  <button 
                                    onClick={() => removeFromDeck(idx, false)}
                                    className="bg-red-600 text-white rounded-full p-1 shadow-lg hover:scale-110 transition"
                                    title="Remover"
                                  >
                                    <Minus size={12} />
                                  </button>
                                </div>
                                {/* Mini Card Representation */}
                                <div 
                                  className={`rounded-lg border p-1 md:p-2 h-24 md:h-32 flex flex-col justify-between overflow-hidden relative ${
                                  card.type === 'Herói' ? 'bg-red-950/50 border-red-800' :
                                  card.type === 'Combatente' ? 'bg-blue-950/50 border-blue-800' :
                                  card.type === 'Equipamento' ? 'bg-green-950/50 border-green-800' :
                                  card.type === 'Token' ? 'bg-yellow-950/50 border-yellow-600' :
                                  'bg-purple-950/50 border-purple-800'
                                }`}>
                                  {card.imageUrl && (
                                    <img src={card.imageUrl} className="absolute inset-0 w-full h-full object-cover opacity-30 pointer-events-none select-none" alt="" loading="lazy" decoding="async" />
                                  )}
                                  <div className="relative z-10">
                                    <div className="text-[8px] md:text-[10px] uppercase font-bold tracking-wider opacity-70 truncate">{card.type}</div>
                                    <div className="font-bold text-[10px] md:text-xs leading-tight line-clamp-2">{card.name}</div>
                                  </div>
                                  <div className="relative z-10 self-end bg-black/50 px-1 md:px-2 rounded text-[10px] md:text-xs font-mono text-yellow-400">
                                    CT {card.ct}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Side Deck */}
                      <div>
                        <h4 className="text-white font-bold mb-3 border-b border-slate-700 pb-1 flex justify-between items-center">
                          <span>Side Deck</span>
                          <span className={`text-xs px-2 py-0.5 rounded ${sideDeck.length <= 5 ? 'bg-green-900/50 text-green-400' : 'bg-red-900/50 text-red-400'}`}>{sideDeck.length} / 5</span>
                        </h4>
                        {sideDeck.length === 0 ? (
                          <div className="text-slate-500 text-sm italic">Vazio</div>
                        ) : (
                          <div className="grid grid-cols-3 md:grid-cols-3 lg:grid-cols-4 gap-2 md:gap-3">
                            {sideDeck.map((card, idx) => (
                              <div key={`side-${idx}`} className="cursor-pointer group relative hover:-translate-y-1 transition-transform">
                                <div className="absolute -top-2 -right-2 z-10 opacity-100 md:opacity-0 group-hover:opacity-100 transition flex gap-1">
                                  <button 
                                     onClick={(e) => { e.stopPropagation(); setInspectCard(card); }}
                                     className="bg-blue-600 text-white rounded-full p-1 shadow-lg hover:scale-110 transition"
                                     title="Ver Detalhes"
                                  >
                                      <Eye size={12} />
                                   </button>
                                  <button 
                                    onClick={() => removeFromDeck(idx, true)}
                                    className="bg-red-600 text-white rounded-full p-1 shadow-lg hover:scale-110 transition"
                                    title="Remover"
                                  >
                                    <Minus size={12} />
                                  </button>
                                </div>
                                {/* Mini Card Representation */}
                                <div 
                                  className={`rounded-lg border p-1 md:p-2 h-24 md:h-32 flex flex-col justify-between overflow-hidden relative ${
                                  card.type === 'Herói' ? 'bg-red-950/50 border-red-800' :
                                  card.type === 'Combatente' ? 'bg-blue-950/50 border-blue-800' :
                                  card.type === 'Equipamento' ? 'bg-green-950/50 border-green-800' :
                                  card.type === 'Token' ? 'bg-yellow-950/50 border-yellow-600' :
                                  'bg-purple-950/50 border-purple-800'
                                }`}>
                                  {card.imageUrl && (
                                    <img src={card.imageUrl} className="absolute inset-0 w-full h-full object-cover opacity-30 pointer-events-none select-none" alt="" loading="lazy" decoding="async" />
                                  )}
                                  <div className="relative z-10">
                                    <div className="text-[8px] md:text-[10px] uppercase font-bold tracking-wider opacity-70 truncate">{card.type}</div>
                                    <div className="font-bold text-[10px] md:text-xs leading-tight line-clamp-2">{card.name}</div>
                                  </div>
                                  <div className="relative z-10 self-end bg-black/50 px-1 md:px-2 rounded text-[10px] md:text-xs font-mono text-yellow-400">
                                    CT {card.ct}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          )}

          {activeTab === 'mulligan' && (
            <div
              onScroll={(e) => {
                if (!tourForceReady && e.currentTarget.scrollTop > 35 && !isTopBarMinimized) {
                  setIsTopBarMinimized(true);
                }
              }}
              className="w-full h-full min-h-0 flex-1 overflow-y-auto p-3 md:p-6 bg-[#0a0a0f]"
            >
              <div className="max-w-6xl mx-auto">
                <MulliganSimulator
                  deck={deck}
                  sideDeck={sideDeck}
                  isEmbedded
                  onInspectCard={(card) => setInspectCard(card)}
                />
              </div>
            </div>
          )}

          {activeTab === 'neural' && (
            <div className="w-full h-full min-h-0 flex-1 flex flex-col">
              <CardNeuralMap
                deck={deck}
                sideDeck={sideDeck}
                allCards={allCards}
                onInspectCard={(card) => setInspectCard(card)}
                onAddToDeck={(card) => addToDeck(card, false)}
                onRemoveFromDeck={(index) => removeFromDeck(index, false)}
                onClearDeck={() => {
                  setDeck([]);
                  setSideDeck([]);
                }}
                onLoadSampleDeck={(sampleName) => {
                  const { mainDeck, sideDeck: loadedSide } = getStructuralDeck(sampleName, allCards);
                  if (mainDeck.length > 0) {
                    setDeck(mainDeck);
                    setSideDeck(loadedSide);
                  }
                }}
              />
            </div>
          )}

          {activeTab === 'compare' && (
            <div className="w-full h-full min-h-0 flex-1 flex flex-col">
              <DeckComparatorView
                currentMainDeck={deck}
                currentSideDeck={sideDeck}
                allCards={allCards}
                onInspectCard={(card) => setInspectCard(card)}
                onLoadDeckIntoBuilder={(m, s) => {
                  if (m.length > 35) setDeckMode('mesao');
                  setDeck(m);
                  setSideDeck(s);
                  setActiveTab('build');
                }}
              />
            </div>
          )}

          {activeTab === 'stats' && (
            <div
              onScroll={(e) => {
                if (!tourForceReady && e.currentTarget.scrollTop > 35 && !isTopBarMinimized) {
                  setIsTopBarMinimized(true);
                }
              }}
              className="p-2 md:p-8 max-w-4xl mx-auto w-full overflow-y-auto"
            >
              <h3 className="text-lg md:text-2xl font-bold text-white mb-4 md:mb-8 flex items-center gap-2">
                <BarChart3 className="text-purple-500" /> Análise do Deck
              </h3>
              
              <div className="flex flex-col gap-4 md:gap-8 mb-4 md:mb-8">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-8">
                  {/* Count Stats */}
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 md:p-6">
                    <h4 className="text-sm md:text-lg font-bold text-slate-300 mb-2 md:mb-4">Distribuição de Tipos</h4>
                    <div className="space-y-2 md:space-y-4">
                      {[
                        { label: 'Heróis', count: stats.counts.Heroi, color: 'bg-red-500' },
                        { label: 'Combatentes', count: stats.counts.Combatente, color: 'bg-blue-500' },
                        { label: 'Equipamentos', count: stats.counts.Equipamento, color: 'bg-green-500' },
                        { label: 'Efeitos', count: stats.counts.Efeito, color: 'bg-purple-500' },
                        { label: 'Tokens', count: stats.counts.Token, color: 'bg-yellow-500' },
                      ].map((stat) => (
                        <div key={stat.label}>
                          <div className="flex justify-between text-xs md:text-sm mb-1">
                            <span className="text-slate-400">{stat.label}</span>
                            <span className="font-bold text-white">{stat.count}</span>
                          </div>
                          <div className="h-1.5 md:h-2 bg-slate-800 rounded-full overflow-hidden">
                            <div 
                              className={`h-full ${stat.color}`} 
                              style={{ width: `${stats.counts.Total > 0 ? (stat.count / stats.counts.Total) * 100 : 0}%` }}
                            ></div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Validation */}
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 md:p-6">
                    <h4 className="text-sm md:text-lg font-bold text-slate-300 mb-2 md:mb-4">Validação</h4>
                    <div className="space-y-2 md:space-y-3">
                      <div className={`flex items-center gap-2 md:gap-3 p-2 md:p-3 rounded border ${deck.length >= minMainCards ? 'bg-green-900/20 border-green-800 text-green-400' : 'bg-red-900/20 border-red-800 text-red-400'}`}>
                        {deck.length >= minMainCards ? <CheckCircle size={16} className="md:w-5 md:h-5" /> : <AlertTriangle size={16} className="md:w-5 md:h-5" />}
                        <span className="text-xs md:text-base">Mínimo {minMainCards} cartas no Principal ({deck.length})</span>
                      </div>
                      <div className={`flex items-center gap-2 md:gap-3 p-2 md:p-3 rounded border ${deck.length <= maxMainCards ? 'bg-green-900/20 border-green-800 text-green-400' : 'bg-red-900/20 border-red-800 text-red-400'}`}>
                        {deck.length <= maxMainCards ? <CheckCircle size={16} className="md:w-5 md:h-5" /> : <AlertTriangle size={16} className="md:w-5 md:h-5" />}
                        <span className="text-xs md:text-base">Máximo {maxMainCards} cartas no Principal ({deck.length})</span>
                      </div>
                      <div className={`flex items-center gap-2 md:gap-3 p-2 md:p-3 rounded border ${sideDeck.length <= 5 ? 'bg-green-900/20 border-green-800 text-green-400' : 'bg-red-900/20 border-red-800 text-red-400'}`}>
                        {sideDeck.length <= 5 ? <CheckCircle size={16} className="md:w-5 md:h-5" /> : <AlertTriangle size={16} className="md:w-5 md:h-5" />}
                        <span className="text-xs md:text-base">Máximo 5 cartas no Side Deck ({sideDeck.length})</span>
                      </div>
                      <div className={`flex items-center gap-2 md:gap-3 p-2 md:p-3 rounded border ${deck.filter(c => c.type === 'Herói').length <= 1 || deck.filter(c => c.type === 'Herói').every(h => getIdentity(h.name) === getIdentity(deck.filter(c => c.type === 'Herói')[0].name)) ? 'bg-green-900/20 border-green-800 text-green-400' : 'bg-red-900/20 border-red-800 text-red-400'}`}>
                        {deck.filter(c => c.type === 'Herói').length <= 1 || deck.filter(c => c.type === 'Herói').every(h => getIdentity(h.name) === getIdentity(deck.filter(c => c.type === 'Herói')[0].name)) ? <CheckCircle size={16} className="md:w-5 md:h-5" /> : <AlertTriangle size={16} className="md:w-5 md:h-5" />}
                        <span className="text-xs md:text-base">Apenas 1 tipo de Herói no Principal</span>
                      </div>
                      <div className={`flex items-center gap-2 md:gap-3 p-2 md:p-3 rounded border ${new Set([...deck, ...sideDeck].map(c => c.name)).size === deck.length + sideDeck.length ? 'bg-green-900/20 border-green-800 text-green-400' : 'bg-red-900/20 border-red-800 text-red-400'}`}>
                        {new Set([...deck, ...sideDeck].map(c => c.name)).size === deck.length + sideDeck.length ? <CheckCircle size={16} className="md:w-5 md:h-5" /> : <AlertTriangle size={16} className="md:w-5 md:h-5" />}
                        <span className="text-xs md:text-base">Sem nomes repetidos (Deck + Side Deck)</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Mana Curve */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 md:p-6">
                  <h4 className="text-sm md:text-lg font-bold text-slate-300 mb-4 md:mb-6">Curva de Custo (CT)</h4>
                  <div className="h-32 md:h-40 flex items-end gap-1 md:gap-2 justify-center w-full">
                    {[...Array(13)].map((_, i) => {
                      const count = stats.ctDistribution[i] || 0;
                      const maxCount = Math.max(...(Object.values(stats.ctDistribution) as number[]), 1);
                      const height = (count / maxCount) * 100;
                      const label = i === 12 ? '12+' : i.toString();

                      return (
                        <div key={i} className="flex flex-col items-center gap-1 md:gap-2 group flex-1 h-full justify-end">
                          <div className="relative w-full bg-slate-800 rounded-t-sm flex items-end justify-center group-hover:bg-slate-700 transition" style={{ height: '100%' }}>
                            <div 
                              className="w-full bg-indigo-500 opacity-80 hover:opacity-100 transition-all rounded-t-sm"
                              style={{ height: `${height}%` }}
                            ></div>
                            {count > 0 && (
                              <span className="absolute -top-4 md:-top-6 text-[10px] md:text-xs font-bold text-indigo-400">{count}</span>
                            )}
                          </div>
                          <span className="text-[10px] md:text-xs text-slate-500 font-mono border-t border-slate-700 w-full text-center pt-1">{label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'save' && (
            <div className="p-8 max-w-2xl mx-auto w-full flex flex-col justify-center h-full">
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center space-y-6">
                
                {/* Export */}
                <div>
                  <h3 className="text-2xl font-bold text-white mb-2">Salvar Deck</h3>
                  <p className="text-slate-400 mb-4">Copie o código compacto abaixo para salvar ou compartilhar seu deck.</p>
                  
                  {deck.length > 0 || sideDeck.length > 0 ? (
                    isValidToSave ? (
                      <div className="space-y-3">
                        <div className="flex gap-2">
                          <input 
                            readOnly
                            value={generateDeckCode()}
                            className="flex-1 bg-black border border-slate-700 rounded p-3 text-xs font-mono text-green-400 overflow-hidden text-ellipsis select-all"
                            title="Código compacto do deck"
                          />
                          <button 
                            onClick={() => {
                              navigator.clipboard.writeText(generateDeckCode());
                              alert("Código compacto copiado!");
                            }}
                            className="bg-slate-800 hover:bg-slate-700 text-white p-3 rounded border border-slate-600 transition"
                            title="Copiar Código"
                          >
                            <Copy size={20} />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <button 
                            onClick={() => setShowCloudDecksModal(true)}
                            className="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-purple-900/40 transition"
                          >
                            <Cloud size={16} />
                            <span>Salvar na Nuvem</span>
                          </button>
                          <button 
                            onClick={() => setShowCommunityDecksModal(true)}
                            className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-amber-900/40 transition"
                          >
                            <Users size={16} />
                            <span>Publicar no Mural</span>
                          </button>
                          <button 
                            onClick={() => setShowDeckImageModal(true)}
                            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/40 transition"
                          >
                            <FileText size={16} />
                            <span>Lista & Imagem p/ Torneio (PDF)</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-red-500 bg-red-900/20 p-4 rounded border border-red-800 text-left text-sm space-y-2">
                        <p className="font-bold mb-2">O deck não cumpre as regras de montagem e não pode ser salvo:</p>
                        {deck.length < minMainCards && <p>• O deck principal ({deckMode === 'mesao' ? 'Deck Mesão' : 'Deck Normal'}) precisa ter no mínimo {minMainCards} cartas. (Atual: {deck.length})</p>}
                        {deck.length > maxMainCards && <p>• O deck principal ({deckMode === 'mesao' ? 'Deck Mesão' : 'Deck Normal'}) pode ter no máximo {maxMainCards} cartas. (Atual: {deck.length})</p>}
                        {sideDeck.length > 5 && <p>• O Side Deck pode ter no máximo 5 cartas. (Atual: {sideDeck.length})</p>}
                        {deck.filter(c => c.type === 'Herói').length > 1 && !deck.filter(c => c.type === 'Herói').every(h => getIdentity(h.name) === getIdentity(deck.filter(c => c.type === 'Herói')[0].name)) && <p>• O deck principal só pode ter Heróis de um único tipo/identidade.</p>}
                        {new Set([...deck, ...sideDeck].map(c => c.name)).size !== deck.length + sideDeck.length && <p>• Você tem cartas com nomes repetidos.</p>}
                      </div>
                    )
                  ) : (
                    <div className="text-yellow-500 bg-yellow-900/20 p-4 rounded border border-yellow-800">
                      Monte um deck primeiro para gerar um código.
                    </div>
                  )}
                </div>

                <div className="w-full h-px bg-slate-800 my-8"></div>

                {/* Import */}
                <div>
                  <h3 className="text-2xl font-bold text-white mb-2">Carregar Deck</h3>
                  <p className="text-slate-400 mb-4">Cole um código de deck aqui para editar (suporta o formato compacto LDT e códigos antigos).</p>
                  <div className="flex flex-col md:flex-row gap-2">
                    <input 
                      value={importCode}
                      onChange={(e) => setImportCode(e.target.value)}
                      placeholder="Cole o código do deck aqui (ex: LDT:1,2,3... ou código antigo)..."
                      className="flex-1 bg-black border border-slate-700 rounded p-3 text-sm text-white focus:border-purple-500 outline-none"
                    />
                    <button 
                      onClick={loadDeckFromCode}
                      disabled={!importCode}
                      className="bg-purple-600 hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed text-white px-6 py-3 md:py-0 rounded font-bold transition flex items-center justify-center gap-2"
                    >
                      <Download size={18} /> Carregar
                    </button>
                  </div>
                </div>

              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
