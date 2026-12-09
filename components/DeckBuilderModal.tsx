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
  const [codeCopied, setCodeCopied] = useState<boolean>(false);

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
    <div data-tour-id="tour-deckbuilder-main" className="fixed inset-0 z-[100] w-screen h-dvh max-w-full overflow-hidden flex flex-col bg-[#09070c] animate-in fade-in zoom-in duration-200">
      
      {/* Tela Inicial de Escolha do Formato: Deck Normal ou Deck Mesão */}
      {!hasSelectedMode && (
        <div className="absolute inset-0 z-[200] bg-black/90 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-[#120e17] border border-[#c8a252]/50 rounded-[3px] max-w-lg w-full p-6 sm:p-8 shadow-[0_24px_70px_rgba(0,0,0,0.9)] relative">
            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-2 rounded-[2px] bg-[#17121e] border border-[#c8a252]/30 text-[#b8aa93] hover:text-[#f5ecda] hover:bg-[#3b151e] transition cursor-pointer"
              title="Fechar"
            >
              <X size={18} />
            </button>

            <div className="text-center mb-6">
              <div className="w-12 h-12 rounded-[3px] bg-[#1e170f] border border-[#c8a252]/45 flex items-center justify-center text-[#e8c367] mx-auto mb-3">
                <Layers size={24} />
              </div>
              <span className="block text-[10px] font-cinzel font-bold uppercase tracking-[0.24em] text-[#c8a252] mb-1">
                Forja de Grimório · Light Dark TCG
              </span>
              <h2 className="text-xl sm:text-2xl font-cinzel font-black text-[#f5ecda] tracking-wider uppercase">
                Escolha o Modo de Deck
              </h2>
              <p className="text-xs sm:text-sm font-lore text-[#b8aa93] mt-1">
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
                className="p-5 rounded-[3px] bg-[#0c0910] hover:bg-[#1b150e] border border-[#c8a252]/45 hover:border-[#e8c367] text-left transition-all group shadow-lg flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div>
                  <span className="inline-block px-2 py-0.5 rounded-[2px] text-[9px] font-cinzel font-black uppercase tracking-wider bg-[#c8a252] text-[#0b090e] mb-2">
                    1v1 Oficial
                  </span>
                  <h3 className="text-base font-cinzel font-black text-[#f5ecda] group-hover:text-[#e8c367] transition uppercase tracking-wide">
                    Deck Normal
                  </h3>
                  <p className="text-xs font-lore text-[#b8aa93] mt-1 leading-relaxed">
                    De <strong className="text-[#f5ecda]">30 a 35 cartas</strong> no Deck Principal (contando com Heróis) + até 5 no Side Deck.
                  </p>
                </div>
                <span className="text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#e8c367] flex items-center gap-1">
                  Montar Deck Normal →
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDeckMode('mesao');
                  setHasSelectedMode(true);
                }}
                className="p-5 rounded-[3px] bg-[#0c0910] hover:bg-[#12221b] border border-[#34d399]/40 hover:border-[#6ee7b7] text-left transition-all group shadow-lg flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div>
                  <span className="inline-block px-2 py-0.5 rounded-[2px] text-[9px] font-cinzel font-black uppercase tracking-wider bg-[#1e5c42] text-[#ecfdf5] border border-[#6ee7b7]/40 mb-2">
                    4 Jogadores
                  </span>
                  <h3 className="text-base font-cinzel font-black text-[#f5ecda] group-hover:text-[#6ee7b7] transition uppercase tracking-wide">
                    Deck Mesão
                  </h3>
                  <p className="text-xs font-lore text-[#b8aa93] mt-1 leading-relaxed">
                    De <strong className="text-[#f5ecda]">35 a 40 cartas</strong> no Deck Principal (contando com Heróis) + até 5 no Side Deck.
                  </p>
                </div>
                <span className="text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#6ee7b7] flex items-center gap-1">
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
        <div className="w-full max-w-full bg-[#120e17] border-b border-[#c8a252]/35 px-3 py-1 flex items-center justify-center shrink-0 relative z-30 shadow-md">
          <button
            type="button"
            onClick={() => setIsTopBarMinimized(false)}
            className="arena-btn px-4 py-0.5 rounded-[3px] bg-[#1a1410] hover:bg-[#2a2114] border border-[#c8a252]/45 text-[#e8c367] hover:text-[#f5ecda] transition flex items-center gap-1.5 text-[10px] font-cinzel font-bold uppercase tracking-wider shadow cursor-pointer"
            title="Expandir barra superior do Monte Seu Deck"
          >
            <ChevronDown size={15} className="text-[#e8c367]" />
          </button>
        </div>
      ) : (
        <div data-tour-id="tour-deckbuilder-tools" className="w-full max-w-full overflow-hidden bg-[#120e17] border-b border-[#c8a252]/32 px-3 py-2 md:px-4 md:py-2.5 flex flex-col gap-2 shadow-[0_10px_30px_rgba(0,0,0,0.85)] shrink-0 relative z-30">
          {/* Linha 1: Identidade + Seletor de Formato + Contador + Controles */}
          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-[3px] bg-[#1e170f] border border-[#c8a252]/45 flex items-center justify-center text-[#e8c367] shrink-0">
                <Save size={15} />
              </div>
              <div className="min-w-0">
                <span className="block text-[9px] font-cinzel font-bold uppercase tracking-[0.22em] text-[#c8a252] truncate">
                  Forja de Grimório · Deckbuilder
                </span>
                <h2 className="text-sm md:text-lg font-cinzel font-black text-[#f5ecda] tracking-wider whitespace-nowrap leading-tight">
                  MONTE SEU DECK
                </h2>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 md:gap-2 shrink-0">
              {/* Seletor de Formato de Deck: Normal (30-35) vs Mesão (35-40) */}
              <div className="flex bg-[#0c0910] p-0.5 border border-[#c8a252]/32 rounded-[3px]">
                <button
                  type="button"
                  onClick={() => setDeckMode('normal')}
                  className={`arena-btn px-2 md:px-2.5 py-1 rounded-[2px] text-[10px] md:text-[11px] font-cinzel font-bold uppercase tracking-wider transition whitespace-nowrap cursor-pointer ${
                    deckMode === 'normal'
                      ? 'ld-forged-cta'
                      : 'text-[#b8aa93] hover:text-[#f5ecda]'
                  }`}
                  title="Deck Normal: 30 a 35 cartas no Deck Principal (contando com Heróis)"
                >
                  Normal
                </button>
                <button
                  type="button"
                  onClick={() => setDeckMode('mesao')}
                  className={`arena-btn px-2 md:px-2.5 py-1 rounded-[2px] text-[10px] md:text-[11px] font-cinzel font-bold uppercase tracking-wider transition whitespace-nowrap cursor-pointer ${
                    deckMode === 'mesao'
                      ? 'bg-[#1e5c42] text-[#ecfdf5] border border-[#6ee7b7]/50'
                      : 'text-[#86efac]/85 hover:text-[#ecfdf5]'
                  }`}
                  title="Deck Mesão: 35 a 40 cartas no Deck Principal (contando com Heróis)"
                >
                  Mesão
                </button>
              </div>

              <div className={`px-2.5 py-1 rounded-[3px] border flex items-center gap-1.5 ${isValidDeckSize ? 'bg-[#142d22]/85 border-[#34d399]/55 text-[#86efac]' : 'bg-[#2a1216]/85 border-red-500/55 text-red-300'}`}>
                <span className="font-mono font-bold text-xs md:text-sm">{deck.length}</span>
                <span className="text-[10px] font-mono uppercase">/ {minMainCards}-{maxMainCards}</span>
              </div>

              <button
                type="button"
                onClick={() => setIsTopBarMinimized(true)}
                className="arena-btn p-1.5 rounded-[3px] bg-[#16111c] hover:bg-[#241c2c] border border-[#c8a252]/30 text-[#b8aa93] hover:text-[#e8c367] transition cursor-pointer"
                title="Minimizar barra superior"
              >
                <ChevronUp size={16} />
              </button>
              <button
                onClick={onClose}
                className="arena-btn p-1.5 rounded-[3px] bg-[#16111c] hover:bg-[#3b151e] border border-[#c8a252]/35 text-[#dfd4be] hover:text-white transition cursor-pointer"
                title="Fechar Construtor"
              >
                <X size={17} />
              </button>
            </div>
          </div>

          {/* Linha 2: Abas Principais + Ferramentas Auxiliares (quebra limpa sem vazar da tela) */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
            <div className="flex flex-wrap items-center bg-[#0c0910] border border-[#c8a252]/28 rounded-[3px] p-1 gap-1 min-w-0">
              <button 
                onClick={() => setActiveTab('build')}
                className={`arena-btn px-2.5 py-1 rounded-[2px] text-[10px] md:text-[11px] font-cinzel font-bold uppercase tracking-wider transition whitespace-nowrap cursor-pointer ${activeTab === 'build' ? 'ld-forged-cta' : 'text-[#b8aa93] hover:text-[#f5ecda]'}`}
              >
                Montar
              </button>
              <button 
                onClick={() => setActiveTab('mulligan')}
                className={`arena-btn px-2.5 py-1 rounded-[2px] text-[10px] md:text-[11px] font-cinzel font-bold uppercase tracking-wider transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${activeTab === 'mulligan' ? 'bg-[#1e4d3a] text-[#ecfdf5] border border-[#6ee7b7]/50' : 'text-[#86efac]/85 hover:text-[#f5ecda]'}`}
                title="Simular Mão Inicial de 5 cartas, Mulligan 1x e Probabilidades exatas"
              >
                <Dices size={13} className={activeTab === 'mulligan' ? 'text-[#ecfdf5]' : 'text-[#6ee7b7]'} />
                <span>Mão Inicial</span>
              </button>
              <button 
                onClick={() => setActiveTab('neural')}
                className={`arena-btn px-2.5 py-1 rounded-[2px] text-[10px] md:text-[11px] font-cinzel font-bold uppercase tracking-wider transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${activeTab === 'neural' ? 'bg-[#3b151e] text-[#f5ecda] border border-[#e8c367]/60' : 'text-[#d5c8b0] hover:text-[#f5ecda]'}`}
                title="Visualizar Mapa Neural interativo de sinergias do Deck"
              >
                <Network size={13} className="text-[#e8c367]" />
                <span>Mapa Neural</span>
              </button>
              <button 
                onClick={() => setActiveTab('compare')}
                className={`arena-btn px-2.5 py-1 rounded-[2px] text-[10px] md:text-[11px] font-cinzel font-bold uppercase tracking-wider transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${activeTab === 'compare' ? 'bg-[#2a1f10] text-[#f5ecda] border border-[#e8c367]/60' : 'text-[#d5c8b0] hover:text-[#f5ecda]'}`}
                title="Comparar dois decks lado a lado (Cartas em comum, exclusivas e curva CT)"
              >
                <GitCompare size={13} className="text-[#c8a252]" />
                <span>Comparar Decks</span>
              </button>
              <button 
                onClick={() => setActiveTab('stats')}
                className={`arena-btn px-2.5 py-1 rounded-[2px] text-[10px] md:text-[11px] font-cinzel font-bold uppercase tracking-wider transition whitespace-nowrap cursor-pointer ${activeTab === 'stats' ? 'ld-forged-cta' : 'text-[#b8aa93] hover:text-[#f5ecda]'}`}
              >
                Estatísticas
              </button>
              <button 
                onClick={() => setActiveTab('save')}
                className={`arena-btn px-2.5 py-1 rounded-[2px] text-[10px] md:text-[11px] font-cinzel font-bold uppercase tracking-wider transition whitespace-nowrap cursor-pointer ${activeTab === 'save' ? 'ld-forged-cta' : 'text-[#b8aa93] hover:text-[#f5ecda]'}`}
              >
                Salvar/Carregar
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1 min-w-0">
              <button 
                onClick={() => setShowCommunityDecksModal(true)}
                className="arena-btn px-2.5 py-1 rounded-[2px] text-[10px] md:text-[11px] font-cinzel font-bold uppercase tracking-wider transition whitespace-nowrap flex items-center gap-1.5 bg-[#1b1510] hover:bg-[#2a2114] text-[#e8c367] border border-[#c8a252]/40 cursor-pointer"
                title="Explorar e publicar Decklists no Mural da Comunidade"
              >
                <Users size={12} className="text-[#c8a252]" />
                <span>Mural</span>
              </button>
              <button 
                onClick={() => setShowCloudDecksModal(true)}
                className="arena-btn px-2.5 py-1 rounded-[2px] text-[10px] md:text-[11px] font-cinzel font-bold uppercase tracking-wider transition whitespace-nowrap flex items-center gap-1.5 bg-[#16111c] hover:bg-[#231b2c] text-[#dfd4be] border border-[#c8a252]/32 cursor-pointer"
                title="Acessar meus decks salvos na nuvem"
              >
                <Cloud size={12} className="text-[#c8a252]" />
                <span>Nuvem</span>
              </button>
              <button 
                onClick={() => setShowPopularModal(true)}
                className="arena-btn px-2.5 py-1 rounded-[2px] text-[10px] md:text-[11px] font-cinzel font-bold uppercase tracking-wider transition whitespace-nowrap flex items-center gap-1.5 bg-[#2a1319] hover:bg-[#3b1922] text-[#f5ecda] border border-[#c8a252]/38 cursor-pointer"
                title="Ver as 10 cartas mais usadas no Meta por categoria"
              >
                <Flame size={12} className="text-[#e8c367]" />
                <span>Populares</span>
              </button>
              <button 
                onClick={() => setShowDeckImageModal(true)}
                className="arena-btn px-2.5 py-1 rounded-[2px] text-[10px] md:text-[11px] font-cinzel font-bold uppercase tracking-wider transition whitespace-nowrap flex items-center gap-1.5 bg-[#142d22] hover:bg-[#1b3d2e] text-[#d1fae5] border border-[#34d399]/40 cursor-pointer"
                title="Gerar Lista de Deck para Torneio + Imagem do Deck (PDF / PNG)"
              >
                <FileText size={12} className="text-[#6ee7b7]" />
                <span>PDF Torneio</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Content Area */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden relative min-w-0 min-h-0">
        
        {/* Floating Expand Button (Mobile Only) */}
        {activeTab === 'build' && isDeckCollapsed && (
          <button 
            onClick={() => setIsDeckCollapsed(false)}
            className="md:hidden absolute bottom-6 right-6 z-50 ld-forged-cta p-3.5 rounded-[4px] shadow-xl animate-in fade-in zoom-in cursor-pointer"
            title="Ver Deck"
          >
            <div className="flex flex-col items-center gap-0.5">
               <ChevronUp size={20} />
               <span className="text-[10px] font-mono font-black">{deck.length}</span>
            </div>
          </button>
        )}

        {/* LEFT SIDE: Card Pool (Only visible in Build tab) */}
        {activeTab === 'build' && (
          <div className={`flex flex-col border-r border-[#c8a252]/25 bg-[#09070c] transition-all duration-300 min-w-0 min-h-0 ${isDeckCollapsed ? 'w-full flex-1' : 'w-full md:w-1/2 h-1/2 md:h-full'}`}>
            {/* Filters */}
            {!isTopBarMinimized && (
              <div className="border-b border-[#c8a252]/25 bg-[#120e17]">
                <div 
                  className="p-2 md:p-3.5 flex justify-between items-center cursor-pointer md:cursor-default"
                  onClick={() => setIsFiltersCollapsed(!isFiltersCollapsed)}
                >
                  <div className="text-[11px] font-cinzel font-bold text-[#c8a252] uppercase tracking-[0.16em] flex items-center gap-2">
                    <Search size={13} /> Filtros do Acervo
                  </div>
                  <button className="md:hidden text-[#c8a252]">
                    {isFiltersCollapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                  </button>
                </div>
                
                {!isFiltersCollapsed && (
                  <div className="px-2 pb-2.5 md:px-3.5 md:pb-3.5 pt-0 space-y-2 animate-in slide-in-from-top-2">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8e8270]" size={15} />
                      <input 
                        type="text" 
                        placeholder="Nome ou Código..." 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full bg-[#09070c] border border-[#c8a252]/30 rounded-[2px] py-1.5 pl-9 pr-3 text-[#f5ecda] placeholder:text-[#7c7060] text-xs font-lore focus:border-[#e8c367] outline-none"
                      />
                    </div>
                    
                    <div className="flex flex-wrap gap-1.5">
                      <select 
                        className="bg-[#09070c] text-xs font-lore text-[#f5ecda] border border-[#c8a252]/28 rounded-[2px] px-2 py-1 outline-none focus:border-[#e8c367] flex-1 min-w-[80px]"
                        value={filters.frame} onChange={(e) => setFilters({...filters, frame: e.target.value})}
                      >
                        <option value="Todos">Frame: Todos</option>
                        <option value="Legado">Legado</option>
                        <option value="Moderno">Moderno</option>
                      </select>

                      <select 
                        className="bg-[#09070c] text-xs font-lore text-[#f5ecda] border border-[#c8a252]/28 rounded-[2px] px-2 py-1 outline-none focus:border-[#e8c367] flex-1 min-w-[80px]"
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
                        className="bg-[#09070c] text-xs font-lore text-[#f5ecda] border border-[#c8a252]/28 rounded-[2px] px-2 py-1 outline-none focus:border-[#e8c367] flex-1 min-w-[95px]"
                        value={filters.archetype} onChange={(e) => setFilters({...filters, archetype: e.target.value})}
                      >
                        <option value="Todos">Arq: Todos</option>
                        {Array.from(new Set(allCards.map(c => c.archetype).filter(Boolean).flatMap(a => a?.split(' / ') || []))).sort().map(a => <option key={a} value={a}>{a}</option>)}
                      </select>

                      <select 
                        className="bg-[#09070c] text-xs font-mono text-[#e8c367] border border-[#c8a252]/28 rounded-[2px] px-2 py-1 outline-none focus:border-[#e8c367] w-16"
                        value={filters.ct} onChange={(e) => setFilters({...filters, ct: e.target.value})}
                      >
                        <option value="Todos">CT</option>
                        {[...Array(21)].map((_, i) => <option key={i} value={i}>{i}</option>)}
                      </select>
                    </div>

                    <div className="flex gap-1.5">
                      <select 
                        className="bg-[#09070c] text-xs font-lore text-[#f5ecda] border border-[#c8a252]/28 rounded-[2px] px-2 py-1 outline-none focus:border-[#e8c367] flex-1 min-w-0"
                        value={filters.collection} onChange={(e) => setFilters({...filters, collection: e.target.value})}
                      >
                        <option value="Todos">Coleção: Todas</option>
                        {Array.from(new Set(allCards.map(c => c.collection).filter(Boolean))).sort().map(c => <option key={c} value={c}>{c}</option>)}
                      </select>

                      <input 
                        type="number" 
                        placeholder="ATK" 
                        className="w-14 bg-[#09070c] border border-[#c8a252]/28 rounded-[2px] px-2 py-1 text-xs font-mono text-[#f5ecda] placeholder:text-[#7c7060] focus:border-[#e8c367] outline-none"
                        value={filters.minAtk}
                        onChange={(e) => setFilters({...filters, minAtk: e.target.value})}
                      />
                      
                      <input 
                        type="number" 
                        placeholder="VIDA" 
                        className="w-14 bg-[#09070c] border border-[#c8a252]/28 rounded-[2px] px-2 py-1 text-xs font-mono text-[#f5ecda] placeholder:text-[#7c7060] focus:border-[#e8c367] outline-none"
                        value={filters.minDef}
                        onChange={(e) => setFilters({...filters, minDef: e.target.value})}
                      />
                    </div>

                    <div className="flex gap-2 items-center">
                      <input 
                        type="text" 
                        placeholder="Palavra no Efeito (ex: Qualquer momento)" 
                        className="flex-1 min-w-0 bg-[#09070c] border border-[#c8a252]/28 rounded-[2px] px-2.5 py-1 text-xs font-lore text-[#f5ecda] placeholder:text-[#7c7060] focus:border-[#e8c367] outline-none"
                        value={filters.effectWord}
                        onChange={(e) => setFilters({...filters, effectWord: e.target.value})}
                      />
                      <button 
                        onClick={() => setFilters({ type: "Todos", archetype: "Todos", collection: "Todos", frame: "Todos", ct: "Todos", minAtk: "", minDef: "", effectWord: "" })}
                        className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#b8aa93] hover:text-[#e8c367] px-2 py-1 rounded-[2px] border border-[#c8a252]/25 hover:border-[#c8a252]/55 transition shrink-0 cursor-pointer"
                      >
                        Limpar
                      </button>
                    </div>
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
                    className="arena-btn flex items-center gap-2 text-xs font-cinzel font-bold uppercase tracking-wider text-[#e8c367] hover:text-[#f5ecda] bg-[#16111c] px-4 py-1.5 rounded-[3px] border border-[#c8a252]/40 transition cursor-pointer"
                  >
                    Carregando mais ({displayedPool.length} de {filteredPool.length}) — Mostrar todas
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* RIGHT SIDE: Current Deck (or Stats/Save view) */}
        <div className={`${activeTab === 'build' ? (isDeckCollapsed ? 'h-0 md:h-full md:w-12 overflow-hidden transition-all duration-300 border-t md:border-t-0 md:border-l border-[#c8a252]/25' : 'h-1/2 md:h-full md:w-1/2 transition-all duration-300 border-t md:border-t-0 md:border-l border-[#c8a252]/25') : 'w-full h-full border-none transition-none'} flex flex-col bg-[#09070c] relative min-w-0 min-h-0`}>
          
          {activeTab === 'build' && (
            <>
              <div 
                className="p-2 md:p-4 border-b border-[#c8a252]/25 flex justify-between items-center bg-[#120e17] cursor-pointer md:cursor-default shrink-0"
                onClick={() => setIsDeckCollapsed(!isDeckCollapsed)}
              >
                <div className="flex items-center gap-2">
                   <button className="md:hidden text-[#c8a252]">
                      {isDeckCollapsed ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                   </button>
                   <h3 className="font-cinzel font-bold text-[#f5ecda] text-sm md:text-base whitespace-nowrap tracking-wide">Seu Deck ({deck.length + sideDeck.length})</h3>
                   <button
                     onClick={(e) => { e.stopPropagation(); setActiveTab('neural'); }}
                     className="arena-btn ml-1 text-[11px] bg-[#2a1319] hover:bg-[#3b1922] text-[#e8c367] border border-[#c8a252]/45 px-2.5 py-0.5 rounded-[2px] flex items-center gap-1 transition font-cinzel font-bold uppercase tracking-wider cursor-pointer"
                     title="Ver conexões e sinergias no Mapa Neural"
                   >
                     <Network size={12} className="text-[#c8a252]" />
                     <span className="hidden sm:inline">Mapa Neural</span>
                   </button>
                </div>
                
                {!isDeckCollapsed && (
                  <button onClick={(e) => { e.stopPropagation(); clearDeck(); }} className={`text-xs font-cinzel font-bold uppercase tracking-wider flex items-center gap-1 px-2.5 py-1 rounded-[2px] transition cursor-pointer ${confirmClear ? 'text-white bg-red-800' : 'text-red-300 hover:text-white hover:bg-[#3b151e]'}`}>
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
                  className="flex-1 overflow-y-auto p-2 md:p-4 min-h-0 flex flex-col gap-6"
                  style={{ backgroundImage: 'var(--ld-tex-stone)', backgroundSize: 'cover', backgroundPosition: 'center' }}
                >
                  {deck.length === 0 && sideDeck.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-[#9c8e78]">
                      <div className="bg-[#15111a] border border-[#c8a252]/25 p-4 rounded-[4px] mb-4 text-[#c8a252]">
                        <Save size={30} />
                      </div>
                      <p className="text-sm font-lore text-center px-4">Selecione cartas à esquerda (ou acima) para adicionar.</p>
                    </div>
                  ) : (
                    <>
                      {/* Main Deck */}
                      <div>
                        <h4 className="font-cinzel text-[#f5ecda] font-bold mb-3 border-b border-[#c8a252]/25 pb-1.5 flex justify-between items-center tracking-wide">
                          <span>Deck Principal ({deckMode === 'mesao' ? 'Modo Mesão' : 'Modo Normal'})</span>
                          <span className={`text-xs font-mono px-2 py-0.5 rounded-[2px] border ${deck.length >= minMainCards && deck.length <= maxMainCards ? 'bg-[#142d22] text-[#86efac] border-[#34d399]/40' : 'bg-[#2a1216] text-red-300 border-red-500/40'}`}>{deck.length} / {minMainCards}-{maxMainCards}</span>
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
              className="w-full h-full min-w-0 min-h-0 flex-1 overflow-y-auto p-3 md:p-6 bg-[#09070c]"
            >
              <div className="max-w-6xl mx-auto min-w-0">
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
            <div className="w-full h-full min-w-0 min-h-0 flex-1 flex flex-col overflow-hidden">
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
            <div className="w-full h-full min-w-0 min-h-0 flex-1 flex flex-col overflow-hidden">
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
              className="w-full h-full min-w-0 min-h-0 flex-1 overflow-y-auto p-3 md:p-8 bg-[#09070c]"
            >
              <div className="max-w-5xl mx-auto space-y-5">
                <div className="bg-[#120e17] border border-[#c8a252]/35 rounded-[3px] p-4 sm:p-5 flex items-center gap-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.65)]">
                  <div className="p-2.5 rounded-[3px] bg-[#1e170f] border border-[#c8a252]/45 text-[#e8c367] shrink-0">
                    <BarChart3 size={22} />
                  </div>
                  <div>
                    <span className="block text-[9px] font-cinzel font-bold uppercase tracking-[0.22em] text-[#c8a252]">
                      Diagnóstico de Grimório · Métricas
                    </span>
                    <h3 className="text-base md:text-xl font-cinzel font-black text-[#f5ecda] uppercase tracking-wider">
                      Análise do Deck
                    </h3>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
                  {/* Count Stats */}
                  <div className="bg-[#120e17] border border-[#c8a252]/30 rounded-[3px] p-4 md:p-5">
                    <h4 className="text-xs md:text-sm font-cinzel font-black uppercase tracking-[0.16em] text-[#e8c367] mb-4 border-b border-[#c8a252]/20 pb-2.5">
                      Distribuição de Tipos
                    </h4>
                    <div className="space-y-3">
                      {[
                        { label: 'Heróis', count: stats.counts.Heroi, color: 'bg-[#b44353]' },
                        { label: 'Combatentes', count: stats.counts.Combatente, color: 'bg-[#5a84bd]' },
                        { label: 'Equipamentos', count: stats.counts.Equipamento, color: 'bg-[#34d399]' },
                        { label: 'Efeitos', count: stats.counts.Efeito, color: 'bg-[#9270c9]' },
                        { label: 'Tokens', count: stats.counts.Token, color: 'bg-[#c8a252]' },
                      ].map((stat) => (
                        <div key={stat.label}>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="font-lore text-[#dfd4be]">{stat.label}</span>
                            <span className="font-mono font-bold text-[#f5ecda]">{stat.count}</span>
                          </div>
                          <div className="h-2 bg-[#0c0910] border border-[#c8a252]/15 rounded-[1px] overflow-hidden">
                            <div 
                              className={`h-full ${stat.color}`} 
                              style={{ width: `${stats.counts.Total > 0 ? (stat.count / stats.counts.Total) * 100 : 0}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Validation */}
                  <div className="bg-[#120e17] border border-[#c8a252]/30 rounded-[3px] p-4 md:p-5">
                    <h4 className="text-xs md:text-sm font-cinzel font-black uppercase tracking-[0.16em] text-[#e8c367] mb-4 border-b border-[#c8a252]/20 pb-2.5">
                      Validação Oficial ({deckMode === 'mesao' ? 'Mesão' : 'Normal'})
                    </h4>
                    <div className="space-y-2">
                      <div className={`flex items-center gap-2.5 p-2.5 rounded-[2px] border text-xs font-lore ${deck.length >= minMainCards ? 'bg-[#12261e]/80 border-[#34d399]/40 text-[#86efac]' : 'bg-[#2a1216]/80 border-[#a84452]/50 text-[#f2a3ae]'}`}>
                        {deck.length >= minMainCards ? <CheckCircle size={16} className="shrink-0" /> : <AlertTriangle size={16} className="shrink-0" />}
                        <span>Mínimo {minMainCards} cartas no Principal ({deck.length})</span>
                      </div>
                      <div className={`flex items-center gap-2.5 p-2.5 rounded-[2px] border text-xs font-lore ${deck.length <= maxMainCards ? 'bg-[#12261e]/80 border-[#34d399]/40 text-[#86efac]' : 'bg-[#2a1216]/80 border-[#a84452]/50 text-[#f2a3ae]'}`}>
                        {deck.length <= maxMainCards ? <CheckCircle size={16} className="shrink-0" /> : <AlertTriangle size={16} className="shrink-0" />}
                        <span>Máximo {maxMainCards} cartas no Principal ({deck.length})</span>
                      </div>
                      <div className={`flex items-center gap-2.5 p-2.5 rounded-[2px] border text-xs font-lore ${sideDeck.length <= 5 ? 'bg-[#12261e]/80 border-[#34d399]/40 text-[#86efac]' : 'bg-[#2a1216]/80 border-[#a84452]/50 text-[#f2a3ae]'}`}>
                        {sideDeck.length <= 5 ? <CheckCircle size={16} className="shrink-0" /> : <AlertTriangle size={16} className="shrink-0" />}
                        <span>Máximo 5 cartas no Side Deck ({sideDeck.length})</span>
                      </div>
                      <div className={`flex items-center gap-2.5 p-2.5 rounded-[2px] border text-xs font-lore ${deck.filter(c => c.type === 'Herói').length <= 1 || deck.filter(c => c.type === 'Herói').every(h => getIdentity(h.name) === getIdentity(deck.filter(c => c.type === 'Herói')[0].name)) ? 'bg-[#12261e]/80 border-[#34d399]/40 text-[#86efac]' : 'bg-[#2a1216]/80 border-[#a84452]/50 text-[#f2a3ae]'}`}>
                        {deck.filter(c => c.type === 'Herói').length <= 1 || deck.filter(c => c.type === 'Herói').every(h => getIdentity(h.name) === getIdentity(deck.filter(c => c.type === 'Herói')[0].name)) ? <CheckCircle size={16} className="shrink-0" /> : <AlertTriangle size={16} className="shrink-0" />}
                        <span>Apenas 1 tipo de Herói no Principal</span>
                      </div>
                      <div className={`flex items-center gap-2.5 p-2.5 rounded-[2px] border text-xs font-lore ${new Set([...deck, ...sideDeck].map(c => c.name)).size === deck.length + sideDeck.length ? 'bg-[#12261e]/80 border-[#34d399]/40 text-[#86efac]' : 'bg-[#2a1216]/80 border-[#a84452]/50 text-[#f2a3ae]'}`}>
                        {new Set([...deck, ...sideDeck].map(c => c.name)).size === deck.length + sideDeck.length ? <CheckCircle size={16} className="shrink-0" /> : <AlertTriangle size={16} className="shrink-0" />}
                        <span>Sem nomes repetidos (Deck + Side Deck)</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Mana Curve */}
                <div className="bg-[#120e17] border border-[#c8a252]/30 rounded-[3px] p-4 md:p-5">
                  <h4 className="text-xs md:text-sm font-cinzel font-black uppercase tracking-[0.16em] text-[#e8c367] mb-5 border-b border-[#c8a252]/20 pb-2.5">
                    Curva de Custo (CT)
                  </h4>
                  <div className="h-40 md:h-48 flex items-end gap-1 md:gap-2 justify-center w-full pt-5">
                    {[...Array(13)].map((_, i) => {
                      const count = stats.ctDistribution[i] || 0;
                      const maxCount = Math.max(...(Object.values(stats.ctDistribution) as number[]), 1);
                      const height = (count / maxCount) * 100;
                      const label = i === 12 ? '12+' : i.toString();

                      return (
                        <div key={i} className="flex flex-col items-center gap-1.5 group flex-1 h-full justify-end min-w-0">
                          <div className="relative w-full bg-[#0c0910] border border-[#c8a252]/15 rounded-t-[2px] flex items-end justify-center transition" style={{ height: '100%' }}>
                            <div 
                              className="w-full bg-gradient-to-t from-[#9a7630] to-[#e8c367] transition-all rounded-t-[1px]"
                              style={{ height: `${height}%` }}
                            />
                            {count > 0 && (
                              <span className="absolute -top-5 text-[10px] md:text-xs font-mono font-bold text-[#e8c367]">{count}</span>
                            )}
                          </div>
                          <span className="text-[10px] md:text-xs text-[#b8aa93] font-mono border-t border-[#c8a252]/25 w-full text-center pt-1">{label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'save' && (
            <div className="w-full h-full min-w-0 min-h-0 flex-1 overflow-y-auto p-4 md:p-8 bg-[#09070c] flex flex-col justify-center">
              <div className="max-w-2xl mx-auto w-full bg-[#120e17] border border-[#c8a252]/38 rounded-[3px] p-5 sm:p-8 text-center space-y-6 shadow-[0_16px_48px_rgba(0,0,0,0.75)]">
                
                {/* Export */}
                <div>
                  <span className="block text-[9px] font-cinzel font-bold uppercase tracking-[0.22em] text-[#c8a252] mb-1">
                    Exportar Grimório
                  </span>
                  <h3 className="text-lg sm:text-2xl font-cinzel font-black text-[#f5ecda] uppercase tracking-wider mb-1.5">
                    Salvar Deck
                  </h3>
                  <p className="text-xs sm:text-sm font-lore text-[#b8aa93] mb-4">
                    Copie o código compacto abaixo para salvar ou compartilhar seu deck.
                  </p>
                  
                  {deck.length > 0 || sideDeck.length > 0 ? (
                    isValidToSave ? (
                      <div className="space-y-3">
                        <div className="flex gap-2">
                          <input 
                            readOnly
                            value={generateDeckCode()}
                            className="flex-1 min-w-0 bg-[#09070c] border border-[#c8a252]/35 rounded-[2px] p-2.5 text-xs font-mono text-[#6ee7b7] overflow-hidden text-ellipsis select-all outline-none"
                            title="Código compacto do deck"
                          />
                          <button 
                            onClick={() => {
                              navigator.clipboard.writeText(generateDeckCode());
                              setCodeCopied(true);
                              setTimeout(() => setCodeCopied(false), 2200);
                            }}
                            className="bg-[#1e170f] hover:bg-[#2c2114] text-[#e8c367] px-3.5 rounded-[2px] border border-[#c8a252]/45 transition flex items-center gap-1.5 text-xs font-cinzel font-bold uppercase tracking-wider cursor-pointer shrink-0"
                            title="Copiar Código"
                          >
                            <Copy size={16} />
                            <span>{codeCopied ? 'Copiado!' : 'Copiar'}</span>
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <button 
                            onClick={() => setShowCloudDecksModal(true)}
                            className="w-full py-2.5 px-3 rounded-[2px] bg-[#16111c] hover:bg-[#231b2c] border border-[#c8a252]/40 text-[#f5ecda] font-cinzel font-bold uppercase tracking-wider text-[11px] flex items-center justify-center gap-2 transition cursor-pointer"
                          >
                            <Cloud size={15} className="text-[#c8a252]" />
                            <span>Salvar na Nuvem</span>
                          </button>
                          <button 
                            onClick={() => setShowCommunityDecksModal(true)}
                            className="w-full py-2.5 px-3 rounded-[2px] ld-forged-cta font-cinzel font-bold uppercase tracking-wider text-[11px] flex items-center justify-center gap-2 transition cursor-pointer"
                          >
                            <Users size={15} />
                            <span>Publicar no Mural</span>
                          </button>
                          <button 
                            onClick={() => setShowDeckImageModal(true)}
                            className="w-full py-2.5 px-3 rounded-[2px] bg-[#142d22] hover:bg-[#1b3d2e] border border-[#34d399]/45 text-[#d1fae5] font-cinzel font-bold uppercase tracking-wider text-[11px] flex items-center justify-center gap-2 transition cursor-pointer"
                          >
                            <FileText size={15} className="text-[#6ee7b7]" />
                            <span>PDF p/ Torneio</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-[#f2a3ae] bg-[#2a1216]/85 p-4 rounded-[2px] border border-[#a84452]/50 text-left text-xs sm:text-sm font-lore space-y-1.5">
                        <p className="font-cinzel font-bold text-[#f5ecda] uppercase tracking-wider text-xs mb-2">O deck não cumpre as regras de montagem e não pode ser salvo:</p>
                        {deck.length < minMainCards && <p>• O deck principal ({deckMode === 'mesao' ? 'Deck Mesão' : 'Deck Normal'}) precisa ter no mínimo {minMainCards} cartas. (Atual: {deck.length})</p>}
                        {deck.length > maxMainCards && <p>• O deck principal ({deckMode === 'mesao' ? 'Deck Mesão' : 'Deck Normal'}) pode ter no máximo {maxMainCards} cartas. (Atual: {deck.length})</p>}
                        {sideDeck.length > 5 && <p>• O Side Deck pode ter no máximo 5 cartas. (Atual: {sideDeck.length})</p>}
                        {deck.filter(c => c.type === 'Herói').length > 1 && !deck.filter(c => c.type === 'Herói').every(h => getIdentity(h.name) === getIdentity(deck.filter(c => c.type === 'Herói')[0].name)) && <p>• O deck principal só pode ter Heróis de um único tipo/identidade.</p>}
                        {new Set([...deck, ...sideDeck].map(c => c.name)).size !== deck.length + sideDeck.length && <p>• Você tem cartas com nomes repetidos.</p>}
                      </div>
                    )
                  ) : (
                    <div className="text-[#e8c367] bg-[#1e170f] p-4 rounded-[2px] border border-[#c8a252]/40 font-lore text-sm">
                      Monte um deck primeiro para gerar um código.
                    </div>
                  )}
                </div>

                <div className="w-full h-px bg-[#c8a252]/20 my-6" />

                {/* Import */}
                <div>
                  <span className="block text-[9px] font-cinzel font-bold uppercase tracking-[0.22em] text-[#c8a252] mb-1">
                    Importar Grimório
                  </span>
                  <h3 className="text-lg sm:text-2xl font-cinzel font-black text-[#f5ecda] uppercase tracking-wider mb-1.5">
                    Carregar Deck
                  </h3>
                  <p className="text-xs sm:text-sm font-lore text-[#b8aa93] mb-4">
                    Cole um código de deck aqui para editar (suporta o formato compacto LDT e códigos antigos).
                  </p>
                  <div className="flex flex-col md:flex-row gap-2">
                    <input 
                      value={importCode}
                      onChange={(e) => setImportCode(e.target.value)}
                      placeholder="Cole o código do deck aqui (ex: LDT:1,2,3...)"
                      className="flex-1 min-w-0 bg-[#09070c] border border-[#c8a252]/32 rounded-[2px] p-2.5 text-xs sm:text-sm font-mono text-[#f5ecda] placeholder:text-[#7c7060] focus:border-[#e8c367] outline-none"
                    />
                    <button 
                      onClick={loadDeckFromCode}
                      disabled={!importCode}
                      className="ld-forged-cta disabled:opacity-40 disabled:cursor-not-allowed px-5 py-2.5 rounded-[2px] font-cinzel font-bold uppercase tracking-wider text-xs transition flex items-center justify-center gap-2 cursor-pointer shrink-0"
                    >
                      <Download size={16} /> Carregar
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
