import React, { useState, useMemo, useEffect } from 'react';
import {
  GitCompare,
  Layers,
  Cloud,
  Sparkles,
  CheckCircle2,
  Eye,
  ArrowRight,
  Download,
  BarChart3,
  Shield,
  Sword,
  Zap
} from 'lucide-react';
import { CardData } from '../types';
import { cleanCardCode } from '../CardContext';
import { decodeDeckCode, getStructuralDeck, compareCardCodes } from '../deckUtils';
import { useAuth } from '../authService';
import { useSavedDecks, UserSavedDeck } from '../savedDecksService';

interface DeckComparatorProps {
  currentMainDeck: CardData[];
  currentSideDeck: CardData[];
  allCards: CardData[];
  onInspectCard: (card: CardData) => void;
  onLoadDeckIntoBuilder: (main: CardData[], side: CardData[]) => void;
}

interface ComparedDeckState {
  title: string;
  main: CardData[];
  side: CardData[];
}

const STRUCTURAL_OPTIONS = [
  'Insanis',
  'Príncipe do Macroverso',
  'Herdeiro do Caos',
  'Mechs e Mangas',
  'Mundo em Chamas',
  'Corruptor Profano',
  'O Escolhido',
  'Deusa da Lua',
  'Invasão do Caos'
];

export const DeckComparatorView: React.FC<DeckComparatorProps> = ({
  currentMainDeck,
  currentSideDeck,
  allCards,
  onInspectCard,
  onLoadDeckIntoBuilder
}) => {
  const { user } = useAuth();
  const { decks: cloudDecks } = useSavedDecks(user?.uid);

  const [deckA, setDeckA] = useState<ComparedDeckState>(() => {
    if (currentMainDeck && currentMainDeck.length > 0) {
      return {
        title: 'Deck Estrutural: Insanis',
        main: currentMainDeck,
        side: currentSideDeck
      };
    }
    const structA = getStructuralDeck('Insanis', allCards);
    return {
      title: 'Deck Estrutural: Insanis',
      main: structA.mainDeck,
      side: structA.sideDeck
    };
  });

  const [deckB, setDeckB] = useState<ComparedDeckState>(() => {
    const structB = getStructuralDeck('Príncipe do Macroverso', allCards);
    return {
      title: 'Deck Estrutural: Príncipe do Macroverso',
      main: structB.mainDeck,
      side: structB.sideDeck
    };
  });

  const [codeInputA, setCodeInputA] = useState('');
  const [codeInputB, setCodeInputB] = useState('');

  // Sincroniza caso allCards termine de carregar após a montagem inicial
  useEffect(() => {
    if (deckA.main.length === 0 && allCards.length > 0) {
      if (currentMainDeck.length > 0) {
        setDeckA({
          title: 'Deck Estrutural: Insanis',
          main: currentMainDeck,
          side: currentSideDeck
        });
      } else {
        const structA = getStructuralDeck('Insanis', allCards);
        setDeckA({
          title: 'Deck Estrutural: Insanis',
          main: structA.mainDeck,
          side: structA.sideDeck
        });
      }
    }
    if (deckB.main.length === 0 && allCards.length > 0) {
      const structB = getStructuralDeck('Príncipe do Macroverso', allCards);
      setDeckB({
        title: 'Deck Estrutural: Príncipe do Macroverso',
        main: structB.mainDeck,
        side: structB.sideDeck
      });
    }
  }, [currentMainDeck, currentSideDeck, allCards.length]);

  const reconstructFromSaved = (saved: UserSavedDeck): { main: CardData[]; side: CardData[] } => {
    const mainList: CardData[] = [];
    (saved.mainDeckCodes || []).forEach((code) => {
      const cleanTarget = cleanCardCode(code).toLowerCase();
      const match =
        allCards.find((c) => !c.isVariation && cleanCardCode(c.code).toLowerCase() === cleanTarget) ||
        allCards.find((c) => cleanCardCode(c.code).toLowerCase() === cleanTarget);
      if (match) mainList.push(match);
    });
    const sideList: CardData[] = [];
    (saved.sideDeckCodes || []).forEach((code) => {
      const cleanTarget = cleanCardCode(code).toLowerCase();
      const match =
        allCards.find((c) => !c.isVariation && cleanCardCode(c.code).toLowerCase() === cleanTarget) ||
        allCards.find((c) => cleanCardCode(c.code).toLowerCase() === cleanTarget);
      if (match) sideList.push(match);
    });
    mainList.sort((a, b) => compareCardCodes(a.code, b.code));
    sideList.sort((a, b) => compareCardCodes(a.code, b.code));
    return { main: mainList, side: sideList };
  };

  const handleLoadCode = (target: 'A' | 'B') => {
    const raw = target === 'A' ? codeInputA : codeInputB;
    if (!raw.trim()) return;
    const decoded = decodeDeckCode(raw, allCards);
    if (!decoded.isValid && decoded.main.length === 0) return;

    const hero = decoded.main.find((c) => c.type === 'Herói');
    const newTitle = hero ? `Deck ${hero.name.split(' - ')[0]}` : `Deck Importado ${target}`;

    if (target === 'A') {
      setDeckA({ title: newTitle, main: decoded.main, side: decoded.side });
      setCodeInputA('');
    } else {
      setDeckB({ title: newTitle, main: decoded.main, side: decoded.side });
      setCodeInputB('');
    }
  };

  // Estatísticas e Comparação
  const analysis = useMemo(() => {
    const mapA = new Map<string, CardData>();
    deckA.main.forEach((c) => mapA.set(c.name.toLowerCase().trim(), c));

    const mapB = new Map<string, CardData>();
    deckB.main.forEach((c) => mapB.set(c.name.toLowerCase().trim(), c));

    const onlyA: CardData[] = [];
    const common: CardData[] = [];
    const onlyB: CardData[] = [];

    deckA.main.forEach((c) => {
      const key = c.name.toLowerCase().trim();
      if (mapB.has(key)) {
        common.push(c);
      } else {
        onlyA.push(c);
      }
    });

    deckB.main.forEach((c) => {
      const key = c.name.toLowerCase().trim();
      if (!mapA.has(key)) {
        onlyB.push(c);
      }
    });

    const maxLen = Math.max(deckA.main.length, deckB.main.length, 1);
    const similarityPct = Math.round((common.length / maxLen) * 100);

    const calcStats = (list: CardData[]) => {
      const counts = { Herói: 0, Combatente: 0, Equipamento: 0, Efeito: 0, Token: 0 };
      const ctCurve: number[] = Array(13).fill(0);
      let ctSum = 0;
      let atkSum = 0;
      let defSum = 0;
      let unitCount = 0;

      list.forEach((c) => {
        if (c.type in counts) counts[c.type as keyof typeof counts]++;
        const ct = Math.min(12, Math.max(0, c.ct || 0));
        ctCurve[ct]++;
        ctSum += c.ct || 0;
        if (c.type === 'Herói' || c.type === 'Combatente') {
          atkSum += c.attack || 0;
          defSum += c.defense || 0;
          unitCount++;
        }
      });

      return {
        counts,
        ctCurve,
        avgCt: list.length > 0 ? (ctSum / list.length).toFixed(1) : '0.0',
        avgAtk: unitCount > 0 ? (atkSum / unitCount).toFixed(1) : '0.0',
        avgDef: unitCount > 0 ? (defSum / unitCount).toFixed(1) : '0.0',
        hero: list.find((c) => c.type === 'Herói') || null
      };
    };

    return {
      onlyA,
      common,
      onlyB,
      similarityPct,
      statsA: calcStats(deckA.main),
      statsB: calcStats(deckB.main)
    };
  }, [deckA, deckB]);

  const renderMiniCardRow = (card: CardData, accentBorder: string) => {
    const typeBadgeColor =
      card.type === 'Herói'
        ? 'text-[#f2a3a3] bg-[#2a1216] border-[#9b3a44]/60'
        : card.type === 'Combatente'
        ? 'text-[#a8c5eb] bg-[#131d2c] border-[#4b72a6]/50'
        : card.type === 'Equipamento'
        ? 'text-[#86efac] bg-[#12261e] border-[#34d399]/40'
        : card.type === 'Token'
        ? 'text-[#e8c367] bg-[#241b10] border-[#c8a252]/50'
        : 'text-[#d8c4f2] bg-[#1e1529] border-[#8b6bbf]/45';

    return (
      <div
        key={`${card.code}_${card.name}`}
        onClick={() => onInspectCard(card)}
        className={`p-2 rounded-[2px] bg-[#0c0910] border ${accentBorder} hover:border-[#e8c367]/65 hover:bg-[#17121e] transition cursor-pointer flex items-center justify-between gap-2 group`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-12 rounded-[2px] bg-[#09070c] border border-[#c8a252]/25 overflow-hidden shrink-0">
            {card.imageUrl ? (
              <img src={card.imageUrl} alt={card.name} className="w-full h-full object-cover" loading="lazy" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[8px] font-cinzel font-bold text-[#e8c367]">
                {card.type.slice(0, 3)}
              </div>
            )}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-cinzel font-bold text-[#f5ecda] truncate group-hover:text-[#e8c367] transition">
              {card.name}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className={`text-[9px] font-cinzel font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-[2px] border ${typeBadgeColor}`}>
                {card.type}
              </span>
              <span className="text-[10px] font-mono text-[#e8c367] font-bold">CT {card.ct ?? 0}</span>
            </div>
          </div>
        </div>
        <Eye size={14} className="text-[#8e8270] group-hover:text-[#e8c367] shrink-0 transition" />
      </div>
    );
  };

  return (
    <div className="w-full h-full min-w-0 overflow-y-auto p-3 sm:p-6 bg-[#09070c] space-y-5">
      <div className="max-w-7xl mx-auto space-y-5 min-w-0">
        {/* Topo Explicativo */}
        <div className="bg-[#120e17] border border-[#c8a252]/35 rounded-[3px] p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-[0_12px_36px_rgba(0,0,0,0.65)]">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="p-3 rounded-[3px] bg-[#1e170f] border border-[#c8a252]/45 text-[#e8c367] shrink-0">
              <GitCompare size={22} />
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] font-cinzel font-bold uppercase tracking-[0.22em] text-[#c8a252]">
                Análise Comparativa · Grimórios
              </span>
              <h3 className="text-base sm:text-xl font-cinzel font-black text-[#f5ecda] uppercase tracking-wider">
                Comparador Oficial de Decks
              </h3>
              <p className="text-xs font-lore text-[#b8aa93] mt-0.5">
                Compare dois decks lado a lado: analise cartas em comum, diferenças exclusivas, curva de CT e proporção de tipos.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 bg-[#0c0910] border border-[#c8a252]/35 px-4 py-2.5 rounded-[3px] shrink-0">
            <div className="text-left md:text-right">
              <span className="text-[9px] font-cinzel uppercase tracking-[0.18em] text-[#b8aa93] font-bold block">
                Semelhança entre as Listas
              </span>
              <span className="text-base sm:text-lg font-mono font-black text-[#6ee7b7]">
                {analysis.similarityPct}%{' '}
                <span className="text-xs font-lore font-normal text-[#dfd4be]">
                  ({analysis.common.length} em comum)
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* Seletores Lado a Lado: Deck A vs Deck B */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* SELETOR DECK A */}
          <div className="bg-[#120e17] border border-[#c8a252]/45 rounded-[3px] p-4 space-y-3 shadow-[0_8px_28px_rgba(0,0,0,0.55)]">
            <div className="flex items-center justify-between gap-2 border-b border-[#c8a252]/25 pb-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="px-2.5 py-0.5 rounded-[2px] bg-[#c8a252] text-[#0b090e] text-[10px] font-cinzel font-black uppercase tracking-wider shrink-0">
                  Deck A
                </span>
                <h4 className="font-cinzel font-bold text-[#f5ecda] text-sm truncate">{deckA.title}</h4>
              </div>
              <button
                type="button"
                disabled={deckA.main.length === 0}
                onClick={() => onLoadDeckIntoBuilder(deckA.main, deckA.side)}
                className="text-[10px] font-cinzel font-bold uppercase tracking-wider px-2.5 py-1 rounded-[2px] bg-[#1e170f] hover:bg-[#2c2114] disabled:opacity-40 text-[#e8c367] border border-[#c8a252]/45 transition cursor-pointer shrink-0"
              >
                Editar no Construtor
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() =>
                  setDeckA({
                    title: 'Deck Atual em Montagem',
                    main: currentMainDeck,
                    side: currentSideDeck
                  })
                }
                className="px-3 py-2 rounded-[2px] bg-[#0c0910] hover:bg-[#1e170f] border border-[#c8a252]/35 text-[11px] font-cinzel font-bold text-[#e8c367] flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Layers size={13} />
                <span className="truncate">Deck Atual ({currentMainDeck.length})</span>
              </button>

              <select
                value=""
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) return;
                  const saved = cloudDecks.find((d) => d.id === val);
                  if (saved) {
                    const rec = reconstructFromSaved(saved);
                    setDeckA({ title: saved.name, main: rec.main, side: rec.side });
                  }
                }}
                className="bg-[#0c0910] border border-[#c8a252]/30 rounded-[2px] px-2.5 py-2 text-xs font-lore text-[#f5ecda] outline-none focus:border-[#e8c367]"
              >
                <option value="">Meus Decks na Nuvem...</option>
                {cloudDecks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.cardCount})
                  </option>
                ))}
              </select>

              <select
                value=""
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) return;
                  const st = getStructuralDeck(val, allCards);
                  setDeckA({ title: `Estrutural: ${val}`, main: st.mainDeck, side: st.sideDeck });
                }}
                className="bg-[#0c0910] border border-[#c8a252]/30 rounded-[2px] px-2.5 py-2 text-xs font-lore text-[#f5ecda] outline-none focus:border-[#e8c367]"
              >
                <option value="">Deck Estrutural...</option>
                {STRUCTURAL_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={codeInputA}
                onChange={(e) => setCodeInputA(e.target.value)}
                placeholder="Ou cole um código LDT:... para o Deck A"
                className="flex-1 min-w-0 bg-[#09070c] border border-[#c8a252]/28 rounded-[2px] px-3 py-1.5 text-xs font-mono text-[#f5ecda] placeholder:text-[#7c7060] outline-none focus:border-[#e8c367]"
              />
              <button
                type="button"
                onClick={() => handleLoadCode('A')}
                className="px-3.5 py-1.5 rounded-[2px] ld-forged-cta text-[11px] font-cinzel font-bold uppercase tracking-wider cursor-pointer shrink-0"
              >
                Carregar
              </button>
            </div>
          </div>

          {/* SELETOR DECK B */}
          <div className="bg-[#120e17] border border-[#a84452]/50 rounded-[3px] p-4 space-y-3 shadow-[0_8px_28px_rgba(0,0,0,0.55)]">
            <div className="flex items-center justify-between gap-2 border-b border-[#a84452]/30 pb-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="px-2.5 py-0.5 rounded-[2px] bg-[#7f2634] border border-[#d97785]/45 text-[#f5ecda] text-[10px] font-cinzel font-black uppercase tracking-wider shrink-0">
                  Deck B
                </span>
                <h4 className="font-cinzel font-bold text-[#f5ecda] text-sm truncate">{deckB.title}</h4>
              </div>
              <button
                type="button"
                disabled={deckB.main.length === 0}
                onClick={() => onLoadDeckIntoBuilder(deckB.main, deckB.side)}
                className="text-[10px] font-cinzel font-bold uppercase tracking-wider px-2.5 py-1 rounded-[2px] bg-[#2a1218] hover:bg-[#3b1922] disabled:opacity-40 text-[#f2b3bc] border border-[#a84452]/50 transition cursor-pointer shrink-0"
              >
                Editar no Construtor
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() =>
                  setDeckB({
                    title: 'Deck Atual em Montagem',
                    main: currentMainDeck,
                    side: currentSideDeck
                  })
                }
                className="px-3 py-2 rounded-[2px] bg-[#0c0910] hover:bg-[#2a1218] border border-[#a84452]/40 text-[11px] font-cinzel font-bold text-[#f2b3bc] flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Layers size={13} />
                <span className="truncate">Deck Atual ({currentMainDeck.length})</span>
              </button>

              <select
                value=""
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) return;
                  const saved = cloudDecks.find((d) => d.id === val);
                  if (saved) {
                    const rec = reconstructFromSaved(saved);
                    setDeckB({ title: saved.name, main: rec.main, side: rec.side });
                  }
                }}
                className="bg-[#0c0910] border border-[#a84452]/35 rounded-[2px] px-2.5 py-2 text-xs font-lore text-[#f5ecda] outline-none focus:border-[#d97785]"
              >
                <option value="">Meus Decks na Nuvem...</option>
                {cloudDecks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.cardCount})
                  </option>
                ))}
              </select>

              <select
                value=""
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) return;
                  const st = getStructuralDeck(val, allCards);
                  setDeckB({ title: `Estrutural: ${val}`, main: st.mainDeck, side: st.sideDeck });
                }}
                className="bg-[#0c0910] border border-[#a84452]/35 rounded-[2px] px-2.5 py-2 text-xs font-lore text-[#f5ecda] outline-none focus:border-[#d97785]"
              >
                <option value="">Deck Estrutural...</option>
                {STRUCTURAL_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={codeInputB}
                onChange={(e) => setCodeInputB(e.target.value)}
                placeholder="Ou cole um código LDT:... para o Deck B"
                className="flex-1 min-w-0 bg-[#09070c] border border-[#a84452]/30 rounded-[2px] px-3 py-1.5 text-xs font-mono text-[#f5ecda] placeholder:text-[#7c7060] outline-none focus:border-[#d97785]"
              />
              <button
                type="button"
                onClick={() => handleLoadCode('B')}
                className="px-3.5 py-1.5 rounded-[2px] bg-[#6e1f2c] hover:bg-[#8a2838] border border-[#d97785]/50 text-[#f5ecda] text-[11px] font-cinzel font-bold uppercase tracking-wider transition cursor-pointer shrink-0"
              >
                Carregar
              </button>
            </div>
          </div>
        </div>

        {/* Painel de Métricas e Curva de CT Comparada */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Resumo Numérico */}
          <div className="lg:col-span-5 bg-[#120e17] border border-[#c8a252]/30 rounded-[3px] p-4 space-y-3">
            <h4 className="text-xs font-cinzel font-black uppercase tracking-[0.16em] text-[#e8c367] flex items-center gap-2 border-b border-[#c8a252]/20 pb-2.5">
              <BarChart3 size={15} className="text-[#c8a252]" />
              <span>Comparativo de Estrutura</span>
            </h4>

            <div className="space-y-1.5 text-xs">
              {[
                {
                  label: 'Herói Principal',
                  valA: analysis.statsA.hero?.name || 'Nenhum',
                  valB: analysis.statsB.hero?.name || 'Nenhum'
                },
                {
                  label: 'Principal / Side',
                  valA: `${deckA.main.length} / ${deckA.side.length}`,
                  valB: `${deckB.main.length} / ${deckB.side.length}`
                },
                {
                  label: 'Custo Médio (CT)',
                  valA: analysis.statsA.avgCt,
                  valB: analysis.statsB.avgCt
                },
                {
                  label: 'Média ATK / VIDA',
                  valA: `${analysis.statsA.avgAtk} / ${analysis.statsA.avgDef}`,
                  valB: `${analysis.statsB.avgAtk} / ${analysis.statsB.avgDef}`
                },
                {
                  label: 'Combatentes',
                  valA: analysis.statsA.counts.Combatente,
                  valB: analysis.statsB.counts.Combatente
                },
                {
                  label: 'Equipamentos',
                  valA: analysis.statsA.counts.Equipamento,
                  valB: analysis.statsB.counts.Equipamento
                },
                {
                  label: 'Cartas de Efeito',
                  valA: analysis.statsA.counts.Efeito,
                  valB: analysis.statsB.counts.Efeito
                },
                {
                  label: 'Tokens',
                  valA: analysis.statsA.counts.Token,
                  valB: analysis.statsB.counts.Token
                }
              ].map((row, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 items-center bg-[#0c0910] border border-[#c8a252]/18 rounded-[2px] px-3 py-2"
                >
                  <span className="col-span-4 font-mono font-bold text-[#e8c367] truncate">{row.valA}</span>
                  <span className="col-span-4 text-center text-[11px] font-lore text-[#b8aa93]">
                    {row.label}
                  </span>
                  <span className="col-span-4 font-mono font-bold text-[#f2a3ae] text-right truncate">{row.valB}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Curva de CT Dupla */}
          <div className="lg:col-span-7 bg-[#120e17] border border-[#c8a252]/30 rounded-[3px] p-4 flex flex-col justify-between">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4 border-b border-[#c8a252]/20 pb-2.5">
              <h4 className="text-xs font-cinzel font-black uppercase tracking-[0.16em] text-[#e8c367]">
                Curva de Custo (CT) Lado a Lado
              </h4>
              <div className="flex items-center gap-4 text-[11px] font-cinzel font-bold uppercase tracking-wider">
                <span className="flex items-center gap-1.5 text-[#e8c367]">
                  <span className="w-3 h-3 rounded-[2px] bg-[#c8a252] inline-block" /> Deck A
                </span>
                <span className="flex items-center gap-1.5 text-[#f2a3ae]">
                  <span className="w-3 h-3 rounded-[2px] bg-[#b44353] inline-block" /> Deck B
                </span>
              </div>
            </div>

            <div className="h-52 flex items-end gap-1 sm:gap-2 pt-6 pb-2 px-1 sm:px-2">
              {[...Array(13)].map((_, ctIdx) => {
                const cA = analysis.statsA.ctCurve[ctIdx] || 0;
                const cB = analysis.statsB.ctCurve[ctIdx] || 0;
                const maxVal = Math.max(
                  ...analysis.statsA.ctCurve,
                  ...analysis.statsB.ctCurve,
                  1
                );
                const hA = (cA / maxVal) * 100;
                const hB = (cB / maxVal) * 100;

                return (
                  <div key={ctIdx} className="flex-1 flex flex-col items-center h-full justify-end min-w-0">
                    <div className="w-full flex-1 flex items-end justify-center gap-0.5 bg-[#0c0910] border border-[#c8a252]/12 rounded-t-[2px] p-0.5">
                      <div className="flex-1 h-full flex flex-col justify-end items-center relative">
                        {cA > 0 && (
                          <span className="text-[9px] font-mono font-bold text-[#e8c367] mb-0.5">
                            {cA}
                          </span>
                        )}
                        <div
                          className="w-full bg-gradient-to-t from-[#9a7630] to-[#e8c367] rounded-t-[1px] transition-all"
                          style={{ height: `${Math.max(cA > 0 ? 6 : 0, hA)}%` }}
                        />
                      </div>
                      <div className="flex-1 h-full flex flex-col justify-end items-center relative">
                        {cB > 0 && (
                          <span className="text-[9px] font-mono font-bold text-[#f2a3ae] mb-0.5">
                            {cB}
                          </span>
                        )}
                        <div
                          className="w-full bg-gradient-to-t from-[#6e1f2c] to-[#d96a7a] rounded-t-[1px] transition-all"
                          style={{ height: `${Math.max(cB > 0 ? 6 : 0, hB)}%` }}
                        />
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-[#b8aa93] mt-1.5 border-t border-[#c8a252]/25 w-full text-center pt-1">
                      {ctIdx === 12 ? '12+' : ctIdx}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 3 Colunas de Cartas: Exclusivas Deck A | Núcleo em Comum | Exclusivas Deck B */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Exclusivas A */}
          <div className="bg-[#120e17] border border-[#c8a252]/40 rounded-[3px] p-4 flex flex-col max-h-[540px]">
            <div className="flex items-center justify-between border-b border-[#c8a252]/25 pb-3 mb-3">
              <div>
                <h4 className="text-xs sm:text-sm font-cinzel font-black text-[#e8c367] uppercase tracking-wider">
                  Exclusivas do Deck A
                </h4>
                <p className="text-[11px] font-lore text-[#b8aa93]">Cartas ausentes no Deck B</p>
              </div>
              <span className="px-2.5 py-1 rounded-[2px] bg-[#1e170f] border border-[#c8a252]/45 text-[#e8c367] font-mono font-bold text-xs">
                {analysis.onlyA.length}
              </span>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {analysis.onlyA.length === 0 ? (
                <p className="text-xs font-lore text-[#8e8270] italic py-8 text-center">
                  Nenhuma carta exclusiva no Deck A.
                </p>
              ) : (
                analysis.onlyA.map((c) => renderMiniCardRow(c, 'border-[#c8a252]/30'))
              )}
            </div>
          </div>

          {/* Em Comum */}
          <div className="bg-[#120e17] border border-[#34d399]/35 rounded-[3px] p-4 flex flex-col max-h-[540px]">
            <div className="flex items-center justify-between border-b border-[#34d399]/25 pb-3 mb-3">
              <div>
                <h4 className="text-xs sm:text-sm font-cinzel font-black text-[#6ee7b7] uppercase tracking-wider flex items-center gap-1.5">
                  <CheckCircle2 size={15} className="text-[#6ee7b7]" />
                  <span>Cartas em Comum</span>
                </h4>
                <p className="text-[11px] font-lore text-[#b8aa93]">Núcleo compartilhado pelos dois decks</p>
              </div>
              <span className="px-2.5 py-1 rounded-[2px] bg-[#12261e] border border-[#34d399]/40 text-[#86efac] font-mono font-bold text-xs">
                {analysis.common.length}
              </span>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {analysis.common.length === 0 ? (
                <p className="text-xs font-lore text-[#8e8270] italic py-8 text-center">
                  Os dois decks não possuem cartas em comum.
                </p>
              ) : (
                analysis.common.map((c) => renderMiniCardRow(c, 'border-[#34d399]/30'))
              )}
            </div>
          </div>

          {/* Exclusivas B */}
          <div className="bg-[#120e17] border border-[#a84452]/45 rounded-[3px] p-4 flex flex-col max-h-[540px]">
            <div className="flex items-center justify-between border-b border-[#a84452]/30 pb-3 mb-3">
              <div>
                <h4 className="text-xs sm:text-sm font-cinzel font-black text-[#f2a3ae] uppercase tracking-wider">
                  Exclusivas do Deck B
                </h4>
                <p className="text-[11px] font-lore text-[#b8aa93]">Cartas ausentes no Deck A</p>
              </div>
              <span className="px-2.5 py-1 rounded-[2px] bg-[#2a1218] border border-[#a84452]/45 text-[#f2b3bc] font-mono font-bold text-xs">
                {analysis.onlyB.length}
              </span>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {analysis.onlyB.length === 0 ? (
                <p className="text-xs font-lore text-[#8e8270] italic py-8 text-center">
                  Nenhuma carta exclusiva no Deck B.
                </p>
              ) : (
                analysis.onlyB.map((c) => renderMiniCardRow(c, 'border-[#a84452]/35'))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
