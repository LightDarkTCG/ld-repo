import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  Search,
  Plus,
  Trash2,
  Pause,
  Play,
  Wand2,
  X,
  Clock
} from 'lucide-react';
import { CardData } from '../types';

export type FieldEffectTriggerWhen = 'owner_turn' | 'opponent_turn' | 'every_turn';
export type FieldEffectTriggerTarget = 'owner' | 'opponent' | 'both';
export type FieldEffectStat = 'life' | 'mana' | 'ct' | 'primordial' | 'runes' | 'sanity';

export interface FieldEffectTriggerRule {
  when: FieldEffectTriggerWhen;
  target: FieldEffectTriggerTarget;
  stat: FieldEffectStat;
  delta: number;
}

export interface ActiveFieldEffect {
  id: string;
  ownerPlayer: 1 | 2;
  cardName: string;
  cardImageUrl?: string;
  cardCode?: string;
  enabled: boolean;
  triggers: FieldEffectTriggerRule[];
  createdAt: number;
}

export interface PlayerNumericStats {
  p1Life: number;
  p1Mana: number;
  p1CtReduction: number;
  p1DeckDamage: number;
  p1Runes: number;
  p1Insanity: number;
  p2Life: number;
  p2Mana: number;
  p2CtReduction: number;
  p2DeckDamage: number;
  p2Runes: number;
  p2Insanity: number;
}

export interface AuraTriggerBurst {
  targetPlayer: 1 | 2;
  stat: FieldEffectStat;
  delta: number;
  cardName: string;
  cardImageUrl?: string;
  summary: string;
}

const STAT_META: Record<
  FieldEffectStat,
  {
    label: string;
    short: string;
    p1Field: keyof PlayerNumericStats;
    p2Field: keyof PlayerNumericStats;
    min?: number;
    max?: number;
  }
> = {
  runes: { label: 'Runas', short: 'Runa', p1Field: 'p1Runes', p2Field: 'p2Runes', min: 0 },
  ct: { label: 'CT', short: 'CT', p1Field: 'p1CtReduction', p2Field: 'p2CtReduction' },
  life: { label: 'Vida', short: 'Vida', p1Field: 'p1Life', p2Field: 'p2Life' },
  mana: { label: 'Mana', short: 'Mana', p1Field: 'p1Mana', p2Field: 'p2Mana', min: 0 },
  primordial: {
    label: 'Primordial',
    short: 'Primord.',
    p1Field: 'p1DeckDamage',
    p2Field: 'p2DeckDamage',
    min: 0
  },
  sanity: {
    label: 'Sanidade',
    short: 'Sanid.',
    p1Field: 'p1Insanity',
    p2Field: 'p2Insanity',
    min: 0,
    max: 100
  }
};

const WHEN_LABELS: Record<FieldEffectTriggerWhen, string> = {
  owner_turn: 'No turno do dono',
  opponent_turn: 'No turno do oponente',
  every_turn: 'Em todo turno'
};

const TARGET_LABELS: Record<FieldEffectTriggerTarget, string> = {
  owner: 'Dono',
  opponent: 'Oponente',
  both: 'Ambos'
};

export function formatTriggerRuleShort(rule: FieldEffectTriggerRule): string {
  const sign = rule.delta > 0 ? `+${rule.delta}` : `${rule.delta}`;
  const statLabel = STAT_META[rule.stat]?.short || rule.stat;
  const whenShort =
    rule.when === 'every_turn'
      ? 'todo turno'
      : rule.when === 'owner_turn'
        ? 'seu turno'
        : 'turno inimigo';
  const targetShort =
    rule.target === 'owner' ? '' : rule.target === 'opponent' ? ' (oponente)' : ' (ambos)';
  return `${sign} ${statLabel}${targetShort} · ${whenShort}`;
}

/**
 * Pure authoritative turn-start evaluator.
 * Executes inside `handlePassTurn` before writing to Firestore so multi-client rooms
 * NEVER double-trigger automatic card effects.
 */
export function applyActiveFieldEffectsOnTurnStart(
  effects: ActiveFieldEffect[] | undefined,
  nextActivePlayer: 1 | 2,
  baseStats: PlayerNumericStats,
  p1Name: string,
  p2Name: string
): {
  statPatches: Partial<PlayerNumericStats>;
  logLines: string[];
  bursts: AuraTriggerBurst[];
} {
  if (!Array.isArray(effects) || effects.length === 0) {
    return { statPatches: {}, logLines: [], bursts: [] };
  }

  const working: PlayerNumericStats = { ...baseStats };
  const touchedKeys = new Set<keyof PlayerNumericStats>();
  const logLines: string[] = [];
  const bursts: AuraTriggerBurst[] = [];

  for (const eff of effects) {
    if (!eff || !eff.enabled || !Array.isArray(eff.triggers)) continue;

    const ownerPlayer: 1 | 2 = eff.ownerPlayer === 2 ? 2 : 1;
    const opponentPlayer: 1 | 2 = ownerPlayer === 1 ? 2 : 1;
    const isOwnersTurn = nextActivePlayer === ownerPlayer;

    for (const rule of eff.triggers) {
      if (!rule || !rule.delta || !STAT_META[rule.stat]) continue;

      const shouldFire =
        rule.when === 'every_turn' ||
        (rule.when === 'owner_turn' && isOwnersTurn) ||
        (rule.when === 'opponent_turn' && !isOwnersTurn);

      if (!shouldFire) continue;

      const targets: (1 | 2)[] =
        rule.target === 'both'
          ? [ownerPlayer, opponentPlayer]
          : rule.target === 'opponent'
            ? [opponentPlayer]
            : [ownerPlayer];

      const meta = STAT_META[rule.stat];
      const deltaStr = rule.delta > 0 ? `+${rule.delta}` : `${rule.delta}`;

      for (const targetPlayer of targets) {
        const fieldKey = targetPlayer === 1 ? meta.p1Field : meta.p2Field;
        const prevVal = Number(working[fieldKey] ?? 0);
        let nextVal = prevVal + rule.delta;
        if (typeof meta.min === 'number') nextVal = Math.max(meta.min, nextVal);
        if (typeof meta.max === 'number') nextVal = Math.min(meta.max, nextVal);

        working[fieldKey] = nextVal;
        touchedKeys.add(fieldKey);

        const targetName = targetPlayer === 1 ? p1Name : p2Name;
        logLines.push(
          `[Auto] ${eff.cardName}: ${targetName} ${deltaStr} ${meta.label} (${nextVal}).`
        );
        bursts.push({
          targetPlayer,
          stat: rule.stat,
          delta: rule.delta,
          cardName: eff.cardName,
          cardImageUrl: eff.cardImageUrl,
          summary: `${eff.cardName} · ${deltaStr} ${meta.short}`
        });
      }
    }
  }

  const statPatches: Partial<PlayerNumericStats> = {};
  touchedKeys.forEach((k) => {
    statPatches[k] = working[k];
  });

  return { statPatches, logLines, bursts };
}

interface PresetDefinition {
  key: string;
  matchQuery: string;
  displayName: string;
  subtitle: string;
  triggers: FieldEffectTriggerRule[];
}

const OFFICIAL_PRESETS: PresetDefinition[] = [
  {
    key: 'busca_eternidade',
    matchQuery: 'busca pela eternidade',
    displayName: 'Busca Pela Eternidade',
    subtitle: '+1 Runa para o dono em todo turno',
    triggers: [
      {
        when: 'every_turn',
        target: 'owner',
        stat: 'runes',
        delta: 1
      }
    ]
  },
  {
    key: 'arqcuia_tempo',
    matchQuery: 'arqcuia - o conceito do tempo',
    displayName: 'Arqcuia - O Conceito do Tempo',
    subtitle: '-1 CT no seu turno · +1 CT no turno inimigo',
    triggers: [
      {
        when: 'owner_turn',
        target: 'owner',
        stat: 'ct',
        delta: -1
      },
      {
        when: 'opponent_turn',
        target: 'opponent',
        stat: 'ct',
        delta: 1
      }
    ]
  }
];

interface DuelFieldAutomationPanelProps {
  allCards: CardData[];
  p1Name: string;
  p2Name: string;
  activeEffects: ActiveFieldEffect[];
  onChangeEffects: (nextEffects: ActiveFieldEffect[], logMessage?: string) => void;
}

export const DuelFieldAutomationPanel: React.FC<DuelFieldAutomationPanelProps> = ({
  allCards,
  p1Name,
  p2Name,
  activeEffects,
  onChangeEffects
}) => {
  const [selectedOwner, setSelectedOwner] = useState<1 | 2>(1);
  const [showCustomBuilder, setShowCustomBuilder] = useState(false);
  const [cardQuery, setCardQuery] = useState('');
  const [selectedCard, setSelectedCard] = useState<CardData | null>(null);
  const [draftRules, setDraftRules] = useState<FieldEffectTriggerRule[]>([
    { when: 'owner_turn', target: 'owner', stat: 'runes', delta: 1 }
  ]);

  const findCardInCatalog = (queryName: string): CardData | undefined => {
    const q = queryName.toLowerCase();
    return (
      allCards.find((c) => c.name.toLowerCase() === q) ||
      allCards.find((c) => c.name.toLowerCase().includes(q))
    );
  };

  const filteredCards = useMemo(() => {
    const q = cardQuery.trim().toLowerCase();
    if (!q) return allCards.slice(0, 12);
    return allCards
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.code || '').toLowerCase().includes(q) ||
          (c.description || '').toLowerCase().includes(q)
      )
      .slice(0, 16);
  }, [allCards, cardQuery]);

  const handleActivatePreset = (preset: PresetDefinition) => {
    const matched = findCardInCatalog(preset.matchQuery);
    const ownerName = selectedOwner === 1 ? p1Name : p2Name;
    const newEff: ActiveFieldEffect = {
      id: `aura_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ownerPlayer: selectedOwner,
      cardName: matched?.name || preset.displayName,
      cardImageUrl: matched?.imageUrl || '',
      cardCode: matched?.code || '',
      enabled: true,
      triggers: preset.triggers.map((r) => ({ ...r })),
      createdAt: Date.now()
    };
    onChangeEffects(
      [...activeEffects, newEff],
      `Aura automática ativada (${ownerName}): ${newEff.cardName} (${preset.subtitle}).`
    );
  };

  const handleAddDraftRule = () => {
    setDraftRules((prev) => [
      ...prev,
      { when: 'opponent_turn', target: 'opponent', stat: 'ct', delta: 1 }
    ]);
  };

  const handleUpdateDraftRule = (
    idx: number,
    patch: Partial<FieldEffectTriggerRule>
  ) => {
    setDraftRules((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const handleRemoveDraftRule = (idx: number) => {
    setDraftRules((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  };

  const handleSaveCustomEffect = () => {
    if (!selectedCard) return;
    const validRules = draftRules.filter((r) => Number.isFinite(r.delta) && r.delta !== 0);
    if (validRules.length === 0) return;

    const ownerName = selectedOwner === 1 ? p1Name : p2Name;
    const newEff: ActiveFieldEffect = {
      id: `aura_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ownerPlayer: selectedOwner,
      cardName: selectedCard.name,
      cardImageUrl: selectedCard.imageUrl || '',
      cardCode: selectedCard.code || '',
      enabled: true,
      triggers: validRules,
      createdAt: Date.now()
    };
    const summary = validRules.map(formatTriggerRuleShort).join(' | ');
    onChangeEffects(
      [...activeEffects, newEff],
      `Aura automática ativada (${ownerName}): ${newEff.cardName} (${summary}).`
    );
    setSelectedCard(null);
    setCardQuery('');
    setDraftRules([{ when: 'owner_turn', target: 'owner', stat: 'runes', delta: 1 }]);
    setShowCustomBuilder(false);
  };

  const handleToggleEffect = (effectId: string) => {
    const target = activeEffects.find((e) => e.id === effectId);
    if (!target) return;
    const nextEnabled = !target.enabled;
    onChangeEffects(
      activeEffects.map((e) => (e.id === effectId ? { ...e, enabled: nextEnabled } : e)),
      `${target.cardName} ${nextEnabled ? 'reativada' : 'pausada'} na automação de turnos.`
    );
  };

  const handleRemoveEffect = (effectId: string) => {
    const target = activeEffects.find((e) => e.id === effectId);
    onChangeEffects(
      activeEffects.filter((e) => e.id !== effectId),
      target ? `Aura removida de campo: ${target.cardName}.` : undefined
    );
  };

  return (
    <div className="p-4 border-b border-[#c8a252]/25 space-y-3 bg-[#121015]/85">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-cinzel font-bold text-xs sm:text-sm text-[#e8cf8e] tracking-wide flex items-center gap-1.5">
          <Clock size={14} className="text-[#d4af37]" />
          <span>Auras Automáticas por Turno</span>
        </h3>
        <span className="text-[11px] font-mono tabular-nums text-[#a69a86]">
          {activeEffects.filter((e) => e.enabled).length} ativa(s)
        </span>
      </div>

      {/* Dono do efeito (P1 / P2) */}
      <div className="flex items-center gap-1.5 p-1 bg-[#0a090d] border border-[#c8a252]/30">
        <button
          type="button"
          onClick={() => setSelectedOwner(1)}
          className={`arena-btn flex-1 py-1.5 px-2 text-xs font-bold transition truncate cursor-pointer ${
            selectedOwner === 1
              ? 'bg-[#e6decb] text-[#1a1510] shadow-sm'
              : 'text-[#a69a86] hover:text-[#f3ece0]'
          }`}
        >
          P1 · {p1Name.split(' ')[0]}
        </button>
        <button
          type="button"
          onClick={() => setSelectedOwner(2)}
          className={`arena-btn flex-1 py-1.5 px-2 text-xs font-bold transition truncate cursor-pointer ${
            selectedOwner === 2
              ? 'bg-[#2a231c] border border-[#c8a252]/60 text-[#f3ece0] shadow-sm'
              : 'text-[#a69a86] hover:text-[#f3ece0]'
          }`}
        >
          P2 · {p2Name.split(' ')[0]}
        </button>
      </div>

      {/* Presets Rápidos Oficiais (1 clique) */}
      <div className="space-y-1.5">
        <div className="text-[11px] text-[#a69a86] font-semibold">
          Ativação rápida para {selectedOwner === 1 ? 'P1' : 'P2'} ({selectedOwner === 1 ? p1Name.split(' ')[0] : p2Name.split(' ')[0]}):
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {OFFICIAL_PRESETS.map((preset) => {
            const cardMatch = findCardInCatalog(preset.matchQuery);
            return (
              <button
                key={preset.key}
                type="button"
                onClick={() => handleActivatePreset(preset)}
                className="arena-btn w-full flex items-center gap-2.5 p-2 bg-[#19161d] hover:bg-[#231e28] border border-[#c8a252]/35 hover:border-[#d4af37]/75 text-left transition cursor-pointer group"
              >
                {cardMatch?.imageUrl ? (
                  <img
                    src={cardMatch.imageUrl}
                    alt={preset.displayName}
                    referrerPolicy="no-referrer"
                    className="w-8 h-11 object-cover border border-[#c8a252]/50 shrink-0"
                  />
                ) : (
                  <div className="w-8 h-11 bg-[#241f18] border border-[#c8a252]/40 flex items-center justify-center shrink-0">
                    <Sparkles size={13} className="text-[#d4af37]" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[#f3ece0] truncate group-hover:text-[#f5dfa0]">
                    {preset.displayName}
                  </div>
                  <div className="text-[11px] text-[#b4a792] truncate">{preset.subtitle}</div>
                </div>
                <span className="px-2 py-1 bg-[#d4af37]/15 border border-[#d4af37]/40 text-[#e8cf8e] text-[10px] font-bold shrink-0">
                  + Ativar
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Botão para Vincular Qualquer Carta do Acervo */}
      <button
        type="button"
        onClick={() => setShowCustomBuilder((v) => !v)}
        className={`arena-btn w-full py-2 px-3 border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
          showCustomBuilder
            ? 'bg-[#2a2216] border-[#d4af37]/70 text-[#f5dfa0]'
            : 'bg-[#17141b] hover:bg-[#211c26] border-[#c8a252]/35 text-[#e6decb]'
        }`}
      >
        <Wand2 size={13} className="text-[#d4af37]" />
        <span>
          {showCustomBuilder
            ? 'Fechar criador de efeito'
            : 'Escolher qualquer carta do acervo'}
        </span>
      </button>

      {/* Construtor de Efeito Vinculado a Qualquer Carta */}
      {showCustomBuilder && (
        <div className="p-3 rounded-xl bg-[#0d0b10] border border-[#c8a252]/40 space-y-2.5">
          {!selectedCard ? (
            <div className="space-y-2">
              <div className="relative">
                <Search
                  size={13}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#9c8f7a]"
                />
                <input
                  type="text"
                  value={cardQuery}
                  onChange={(e) => setCardQuery(e.target.value)}
                  placeholder="Buscar carta no acervo oficial..."
                  className="w-full bg-[#151218] border border-[#c8a252]/35 focus:border-[#d4af37] rounded-lg pl-8 pr-7 py-1.5 text-xs text-[#f3ece0] outline-none"
                />
                {cardQuery && (
                  <button
                    type="button"
                    onClick={() => setCardQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#9c8f7a] hover:text-white"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
              <div className="max-h-40 overflow-y-auto divide-y divide-[#c8a252]/10 bg-[#141117] rounded-lg border border-[#c8a252]/20 p-1 custom-scrollbar">
                {filteredCards.map((c) => (
                  <button
                    key={`${c.code}-${c.name}`}
                    type="button"
                    onClick={() => setSelectedCard(c)}
                    className="w-full flex items-center gap-2 p-1.5 rounded hover:bg-[#241f2a] text-left transition cursor-pointer"
                  >
                    {c.imageUrl ? (
                      <img
                        src={c.imageUrl}
                        alt={c.name}
                        referrerPolicy="no-referrer"
                        className="w-6 h-8 rounded object-cover border border-[#c8a252]/40 shrink-0"
                      />
                    ) : (
                      <div className="w-6 h-8 rounded bg-[#231d16] shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[#f3ece0] truncate">{c.name}</div>
                      <div className="text-[10px] text-[#9c8f7a] truncate">
                        {c.type} · CT {c.ct}
                      </div>
                    </div>
                  </button>
                ))}
                {filteredCards.length === 0 && (
                  <div className="p-2 text-center text-[11px] text-[#8a7f6d]">
                    Nenhuma carta encontrada.
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* Carta selecionada */}
              <div className="flex items-center gap-2.5 p-2 rounded-lg bg-[#19161d] border border-[#d4af37]/45">
                {selectedCard.imageUrl && (
                  <img
                    src={selectedCard.imageUrl}
                    alt={selectedCard.name}
                    referrerPolicy="no-referrer"
                    className="w-8 h-11 rounded object-cover border border-[#d4af37]/50 shrink-0"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[#f5dfa0] truncate">
                    {selectedCard.name}
                  </div>
                  <div className="text-[10px] text-[#a69a86]">
                    Dono: {selectedOwner === 1 ? p1Name : p2Name}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCard(null)}
                  className="p-1 rounded hover:bg-white/10 text-[#a69a86] hover:text-white cursor-pointer"
                  title="Trocar carta"
                >
                  <X size={13} />
                </button>
              </div>

              {/* Lista de regras de gatilho */}
              <div className="space-y-2">
                {draftRules.map((rule, idx) => (
                  <div
                    key={idx}
                    className="p-2 rounded-lg bg-[#16131a] border border-[#c8a252]/20 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[10px] font-bold text-[#c8a252]">
                        Gatilho #{idx + 1}
                      </span>
                      {draftRules.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveDraftRule(idx)}
                          className="text-red-400 hover:text-red-300 text-[10px] cursor-pointer"
                        >
                          Remover
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={rule.when}
                        onChange={(e) =>
                          handleUpdateDraftRule(idx, {
                            when: e.target.value as FieldEffectTriggerWhen
                          })
                        }
                        className="bg-[#0c0a0f] border border-[#c8a252]/30 rounded px-2 py-1 text-[11px] text-[#f3ece0]"
                      >
                        {(Object.keys(WHEN_LABELS) as FieldEffectTriggerWhen[]).map((k) => (
                          <option key={k} value={k}>
                            {WHEN_LABELS[k]}
                          </option>
                        ))}
                      </select>

                      <select
                        value={rule.target}
                        onChange={(e) =>
                          handleUpdateDraftRule(idx, {
                            target: e.target.value as FieldEffectTriggerTarget
                          })
                        }
                        className="bg-[#0c0a0f] border border-[#c8a252]/30 rounded px-2 py-1 text-[11px] text-[#f3ece0]"
                      >
                        {(Object.keys(TARGET_LABELS) as FieldEffectTriggerTarget[]).map((k) => (
                          <option key={k} value={k}>
                            Alvo: {TARGET_LABELS[k]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-[1fr_auto] gap-1.5 items-center">
                      <select
                        value={rule.stat}
                        onChange={(e) =>
                          handleUpdateDraftRule(idx, {
                            stat: e.target.value as FieldEffectStat
                          })
                        }
                        className="bg-[#0c0a0f] border border-[#c8a252]/30 rounded px-2 py-1 text-[11px] text-[#f3ece0]"
                      >
                        {(Object.keys(STAT_META) as FieldEffectStat[]).map((k) => (
                          <option key={k} value={k}>
                            {STAT_META[k].label}
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center gap-1 bg-[#0c0a0f] border border-[#c8a252]/30 rounded px-1.5 py-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateDraftRule(idx, {
                              delta: rule.delta - 1 === 0 ? -1 : rule.delta - 1
                            })
                          }
                          className="w-5 h-5 rounded bg-[#231d16] hover:bg-[#352b20] text-[#f3ece0] text-xs font-bold cursor-pointer"
                        >
                          -
                        </button>
                        <span className="w-8 text-center font-mono tabular-nums text-xs font-bold text-[#f5dfa0]">
                          {rule.delta > 0 ? `+${rule.delta}` : rule.delta}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateDraftRule(idx, {
                              delta: rule.delta + 1 === 0 ? 1 : rule.delta + 1
                            })
                          }
                          className="w-5 h-5 rounded bg-[#231d16] hover:bg-[#352b20] text-[#f3ece0] text-xs font-bold cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAddDraftRule}
                  className="px-2.5 py-1.5 rounded-lg bg-[#1b1720] hover:bg-[#26202d] border border-[#c8a252]/30 text-[#d9ccb6] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={12} /> Regra
                </button>
                <button
                  type="button"
                  onClick={handleSaveCustomEffect}
                  className="flex-1 py-1.5 px-3 rounded-lg bg-gradient-to-r from-[#b8892b] to-[#d9b252] hover:from-[#c99834] hover:to-[#e5c166] text-[#16110a] font-black text-xs shadow cursor-pointer"
                >
                  Ativar em Campo
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Lista de Efeitos Ativos na Mesa */}
      {activeEffects.length > 0 && (
        <div className="space-y-1.5 pt-1">
          {activeEffects.map((eff) => {
            const ownerLabel = eff.ownerPlayer === 1 ? p1Name.split(' ')[0] : p2Name.split(' ')[0];
            return (
              <div
                key={eff.id}
                className={`p-2 rounded-lg border flex items-center gap-2 transition ${
                  eff.enabled
                    ? 'bg-[#1a171f] border-[#d4af37]/45'
                    : 'bg-[#110f14] border-white/10 opacity-60'
                }`}
              >
                {eff.cardImageUrl ? (
                  <img
                    src={eff.cardImageUrl}
                    alt={eff.cardName}
                    referrerPolicy="no-referrer"
                    className="w-7 h-10 rounded object-cover border border-[#c8a252]/50 shrink-0"
                  />
                ) : (
                  <div className="w-7 h-10 rounded bg-[#231d16] border border-[#c8a252]/40 flex items-center justify-center shrink-0">
                    <Sparkles size={11} className="text-[#d4af37]" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-[#f3ece0] truncate">
                      {eff.cardName}
                    </span>
                    <span className="text-[10px] font-mono text-[#c8a252] shrink-0">
                      · {ownerLabel}
                    </span>
                  </div>
                  <div className="text-[10px] text-[#a69a86] truncate">
                    {eff.triggers.map(formatTriggerRuleShort).join(' · ')}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleEffect(eff.id)}
                    className="p-1.5 rounded bg-[#0e0c11] hover:bg-[#241f29] border border-[#c8a252]/25 text-[#d4af37] cursor-pointer"
                    title={eff.enabled ? 'Pausar automação' : 'Reativar automação'}
                  >
                    {eff.enabled ? <Pause size={11} /> : <Play size={11} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveEffect(eff.id)}
                    className="p-1.5 rounded bg-[#0e0c11] hover:bg-red-950/80 border border-red-500/30 text-red-400 cursor-pointer"
                    title="Remover carta de campo"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface ActiveFieldAurasBarProps {
  effects: ActiveFieldEffect[];
  canRemove?: boolean;
  onRemoveEffect?: (effectId: string) => void;
  alignSide?: 'left' | 'right';
}

/**
 * Icon-only active field aura tokens docked on each player's side of the arena.
 * Shows ONLY the card's artwork icon on the board; anyone (public, player, or judge)
 * can click an icon to inspect its full card image, name, and active per-turn triggers.
 */
export const ActiveFieldAurasBar: React.FC<ActiveFieldAurasBarProps> = ({
  effects,
  canRemove = false,
  onRemoveEffect,
  alignSide = 'left'
}) => {
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const visible = effects.filter((e) => e.enabled);
  if (visible.length === 0) return null;

  const inspected = visible.find((e) => e.id === inspectedId) || null;

  return (
    <div
      className={`relative flex flex-col gap-2 pointer-events-auto ${
        alignSide === 'right' ? 'items-end' : 'items-start'
      }`}
    >
      <div className="flex flex-wrap gap-1.5">
        {visible.map((eff) => {
          const isOpen = inspected?.id === eff.id;
          return (
            <button
              key={eff.id}
              type="button"
              onClick={() => setInspectedId((prev) => (prev === eff.id ? null : eff.id))}
              className={`arena-btn group relative w-11 h-[60px] p-[2px] border transition cursor-pointer shadow-[0_8px_22px_rgba(0,0,0,0.82)] ${
                isOpen
                  ? 'border-[#fff0b8] bg-gradient-to-b from-[#f7df99] to-[#a87c24] scale-105'
                  : 'border-[#d4af37]/80 bg-[#14101a]/92 hover:border-[#f7df99]'
              }`}
              title={`${eff.cardName} (clique para ver efeito)`}
            >
              {eff.cardImageUrl ? (
                <img
                  src={eff.cardImageUrl}
                  alt={eff.cardName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-b from-[#251d14] to-[#110d14] flex items-center justify-center">
                  <Sparkles size={15} className="text-[#e8c367]" />
                </div>
              )}
              <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#120e17] border border-[#e8c367] flex items-center justify-center shadow">
                <Sparkles size={8} className="text-[#f7df99]" />
              </span>
            </button>
          );
        })}
      </div>

      {/* Click-to-Inspect Popover (Accessible to Public, Players & Judge) */}
      {inspected && (
        <>
          <div className="fixed inset-0 z-[55]" onClick={() => setInspectedId(null)} />
          <div
            className={`relative z-[60] w-64 bg-[#100d15]/96 backdrop-blur-xl border-2 border-[#d4af37]/80 p-2.5 shadow-[0_18px_48px_rgba(0,0,0,0.92)] animate-in fade-in zoom-in-95 duration-150 ${
              alignSide === 'right' ? 'text-right' : 'text-left'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {inspected.cardImageUrl ? (
                <img
                  src={inspected.cardImageUrl}
                  alt={inspected.cardName}
                  referrerPolicy="no-referrer"
                  className="w-16 aspect-[704/987] object-cover border border-[#d4af37]/70 shrink-0 shadow"
                />
              ) : (
                <div className="w-16 aspect-[704/987] bg-[#211a12] border border-[#d4af37]/50 flex items-center justify-center shrink-0">
                  <Sparkles size={18} className="text-[#e8c367]" />
                </div>
              )}

              <div className="flex-1 min-w-0 text-left space-y-1">
                <div className="flex items-start justify-between gap-1">
                  <h4 className="font-cinzel font-black text-xs text-[#f7e7ba] leading-tight">
                    {inspected.cardName}
                  </h4>
                  <button
                    type="button"
                    onClick={() => setInspectedId(null)}
                    className="p-0.5 text-[#a69a86] hover:text-white cursor-pointer shrink-0"
                  >
                    <X size={12} />
                  </button>
                </div>

                <div className="space-y-1 pt-0.5">
                  {inspected.triggers.map((rule, i) => (
                    <div
                      key={i}
                      className="px-1.5 py-0.5 bg-[#1b1622] border border-[#c8a252]/30 text-[10px] font-mono text-[#e8cf8e]"
                    >
                      {formatTriggerRuleShort(rule)}
                    </div>
                  ))}
                </div>

                {canRemove && onRemoveEffect && (
                  <button
                    type="button"
                    onClick={() => {
                      onRemoveEffect(inspected.id);
                      setInspectedId(null);
                    }}
                    className="arena-btn mt-1.5 w-full py-1 px-2 bg-[#4a1014] hover:bg-[#6e171e] border border-red-400/50 text-[10px] font-bold text-red-100 flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Trash2 size={10} /> Remover do Campo
                  </button>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

