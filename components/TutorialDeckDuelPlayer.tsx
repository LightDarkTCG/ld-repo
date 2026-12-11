import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crown,
  Droplet,
  Edit2,
  Flame,
  Gem,
  Heart,
  Lock,
  RotateCcw,
  Save,
  Shield,
  Skull,
  Sparkles,
  Sword,
  Trophy,
  Unlock,
  X,
} from 'lucide-react';
import { CardData } from '../types';
import {
  BoardUnitSpec,
  DeckDuelId,
  DeckDuelOverride,
  DeckDuelScenario,
  markDeckDuelCompleted,
  resolveDeckDuelCard,
} from './tutorialDeckDuelsData';

const normalizeMatch = (s?: string | null) =>
  (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const sameCardName = (a?: string, b?: string) =>
  Boolean(a && b && normalizeMatch(a) === normalizeMatch(b));

/* ============================================================================
   INTERACTIVE DECK GUIDED DUEL PLAYER (DUELOS 2 A 9)
============================================================================ */
interface TutorialDeckDuelPlayerProps {
  scenario: DeckDuelScenario;
  liveCards: CardData[];
  isAdmin: boolean;
  onBackToChapters: () => void;
  onOpenAdminEditor: (duelId: DeckDuelId) => void;
  onTogglePublish: (duelId: DeckDuelId) => void;
  onOpenNextDuel?: () => void;
  nextDuelLabel?: string;
  savingPublish?: boolean;
}

export const TutorialDeckDuelPlayer: React.FC<TutorialDeckDuelPlayerProps> = ({
  scenario,
  liveCards,
  isAdmin,
  onBackToChapters,
  onOpenAdminEditor,
  onTogglePublish,
  onOpenNextDuel,
  nextDuelLabel,
  savingPublish = false,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [selectedAttackerName, setSelectedAttackerName] = useState<string | null>(null);
  const [impactBanner, setImpactBanner] = useState<string | null>(null);
  const [duelFinished, setDuelFinished] = useState(false);
  const [inspectedCard, setInspectedCard] = useState<CardData | null>(null);

  useEffect(() => {
    setStepIndex(0);
    setSelectedAttackerName(null);
    setImpactBanner(null);
    setDuelFinished(false);
  }, [scenario.id]);

  const steps = scenario.steps;
  const safeIdx = Math.min(stepIndex, Math.max(0, steps.length - 1));
  const currentStep = steps[safeIdx];
  const board = currentStep?.board;

  const triggerBanner = (text?: string) => {
    if (!text) return;
    setImpactBanner(text);
  };

  useEffect(() => {
    if (!impactBanner) return;
    const t = window.setTimeout(() => setImpactBanner(null), 3200);
    return () => window.clearTimeout(t);
  }, [impactBanner]);

  const advanceStep = () => {
    if (!currentStep) return;
    triggerBanner(currentStep.impactBanner);
    setSelectedAttackerName(null);

    if (safeIdx < steps.length - 1) {
      setStepIndex(safeIdx + 1);
    } else {
      markDeckDuelCompleted(scenario.id);
      setDuelFinished(true);
    }
  };

  const resetDuel = () => {
    setStepIndex(0);
    setSelectedAttackerName(null);
    setImpactBanner(null);
    setDuelFinished(false);
  };

  const handleClickHandCard = (cardName: string, resolved: CardData) => {
    if (
      !duelFinished &&
      currentStep?.kind === 'play_hand' &&
      sameCardName(cardName, currentStep.targetCardName)
    ) {
      advanceStep();
      return;
    }
    setInspectedCard(resolved);
  };

  const handleClickAllyUnit = (unit: BoardUnitSpec, resolved: CardData) => {
    if (!duelFinished && currentStep) {
      if (
        currentStep.kind === 'use_ally' &&
        sameCardName(unit.name, currentStep.targetCardName)
      ) {
        advanceStep();
        return;
      }
      if (
        (currentStep.kind === 'attack_enemy' || currentStep.kind === 'attack_direct') &&
        sameCardName(unit.name, currentStep.targetCardName)
      ) {
        setSelectedAttackerName((prev) => (sameCardName(prev || '', unit.name) ? null : unit.name));
        return;
      }
    }
    setInspectedCard(resolved);
  };

  const handleClickEnemyUnit = (unit: BoardUnitSpec, resolved: CardData) => {
    if (
      !duelFinished &&
      currentStep?.kind === 'attack_enemy' &&
      selectedAttackerName &&
      sameCardName(selectedAttackerName, currentStep.targetCardName) &&
      sameCardName(unit.name, currentStep.targetEnemyName)
    ) {
      advanceStep();
      return;
    }
    setInspectedCard(resolved);
  };

  const handleClickDirectAttack = () => {
    if (
      !duelFinished &&
      currentStep?.kind === 'attack_direct' &&
      selectedAttackerName &&
      sameCardName(selectedAttackerName, currentStep.targetCardName)
    ) {
      advanceStep();
    }
  };

  const isDirectAttackReady =
    !duelFinished &&
    currentStep?.kind === 'attack_direct' &&
    Boolean(selectedAttackerName) &&
    sameCardName(selectedAttackerName || '', currentStep.targetCardName);

  const isEnemyTargetReady = (enemyName: string) =>
    !duelFinished &&
    currentStep?.kind === 'attack_enemy' &&
    Boolean(selectedAttackerName) &&
    sameCardName(selectedAttackerName || '', currentStep.targetCardName) &&
    sameCardName(enemyName, currentStep.targetEnemyName);

  const isAllyActionHighlighted = (allyName: string) => {
    if (duelFinished || !currentStep) return false;
    if (currentStep.kind === 'use_ally') {
      return sameCardName(allyName, currentStep.targetCardName);
    }
    if (currentStep.kind === 'attack_enemy' || currentStep.kind === 'attack_direct') {
      return (
        sameCardName(allyName, currentStep.targetCardName) &&
        !sameCardName(selectedAttackerName || '', allyName)
      );
    }
    return false;
  };

  const isAllySelectedAsAttacker = (allyName: string) =>
    Boolean(selectedAttackerName) && sameCardName(selectedAttackerName || '', allyName);

  const isHandActionHighlighted = (cardName: string) =>
    !duelFinished &&
    currentStep?.kind === 'play_hand' &&
    sameCardName(cardName, currentStep.targetCardName);

  const resolvedEnemyEffects = useMemo(
    () => (board?.enemyEffects || []).map((n) => resolveDeckDuelCard(n, liveCards)),
    [board?.enemyEffects, liveCards]
  );

  const resolvedPlayerEffects = useMemo(
    () => (board?.playerEffects || []).map((n) => resolveDeckDuelCard(n, liveCards)),
    [board?.playerEffects, liveCards]
  );

  if (!currentStep || !board) return null;

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[radial-gradient(ellipse_at_center,rgba(200,162,82,0.07),transparent_65%),#09070c] relative">
      {/* SUB-BARRA DO DUELO + CONTROLES ADM */}
      <div className="bg-[#0e0b13] border-b border-[#c8a252]/25 px-3 sm:px-5 py-1.5 flex items-center justify-between gap-2 flex-wrap shrink-0 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBackToChapters}
            className="px-2.5 py-1 bg-[#16111e] hover:bg-[#221a2d] border border-[#c8a252]/30 text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#dfd4be] hover:text-[#e8c367] flex items-center gap-1 cursor-pointer shrink-0"
          >
            <ChevronLeft size={12} />
            <span>Fases</span>
          </button>

          <span className="px-2 py-0.5 rounded-[2px] bg-[#241c0d] border border-[#c8a252]/45 text-[10px] font-cinzel font-black uppercase tracking-wider text-[#e8c367] shrink-0">
            Duelo {scenario.duelNumber}/9
          </span>
          <span className="text-xs font-cinzel font-bold text-[#f5ecda] truncate">
            {scenario.deckName}
          </span>
          <span className="hidden sm:inline text-[11px] font-mono text-[#9e917a] shrink-0">
            · Etapa {safeIdx + 1}/{steps.length} · Rodada {board.round}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isAdmin && (
            <>
              <div className="hidden md:flex items-center bg-[#0b090e] border border-[#c8a252]/30">
                <button
                  type="button"
                  disabled={safeIdx === 0}
                  onClick={() => {
                    setDuelFinished(false);
                    setSelectedAttackerName(null);
                    setStepIndex((p) => Math.max(0, p - 1));
                  }}
                  className="p-1 text-[#b8aa93] hover:text-[#e8c367] disabled:opacity-30 cursor-pointer"
                  title="Etapa Anterior (ADM)"
                >
                  <ChevronLeft size={13} />
                </button>
                <span className="px-1.5 text-[10px] font-mono text-[#c8a252]">
                  {safeIdx + 1}/{steps.length}
                </span>
                <button
                  type="button"
                  disabled={safeIdx >= steps.length - 1}
                  onClick={() => {
                    setDuelFinished(false);
                    setSelectedAttackerName(null);
                    setStepIndex((p) => Math.min(steps.length - 1, p + 1));
                  }}
                  className="p-1 text-[#b8aa93] hover:text-[#e8c367] disabled:opacity-30 cursor-pointer"
                  title="Próxima Etapa (ADM)"
                >
                  <ChevronRight size={13} />
                </button>
              </div>

              <button
                type="button"
                disabled={savingPublish}
                onClick={() => onTogglePublish(scenario.id)}
                className={`px-2 py-1 border text-[10px] font-cinzel font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                  scenario.publishedForPublic
                    ? 'bg-emerald-950/60 border-emerald-500/45 text-emerald-200'
                    : 'bg-[#241a10] border-[#c8a252]/45 text-[#e8c367]'
                }`}
                title="Alternar bloqueio para o público"
              >
                {scenario.publishedForPublic ? <Unlock size={11} /> : <Lock size={11} />}
                <span className="hidden sm:inline">
                  {scenario.publishedForPublic ? 'Público Liberado' : 'Público Bloqueado'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onOpenAdminEditor(scenario.id)}
                className="px-2 py-1 bg-[#2a2013] hover:bg-[#3a2c19] border border-[#e8c367]/60 text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#f4e5c2] flex items-center gap-1 cursor-pointer"
              >
                <Edit2 size={11} />
                <span className="hidden sm:inline">Editar Duelo</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={resetDuel}
            className="p-1.5 bg-[#17131e] hover:bg-[#241d2e] border border-[#c8a252]/35 text-[#dfd4be] hover:text-[#e8c367] cursor-pointer"
            title="Reiniciar Duelo"
          >
            <RotateCcw size={13} />
          </button>
        </div>
      </div>

      {/* BANNER DE IMPACTO NO CENTRO */}
      <AnimatePresence>
        {impactBanner && (
          <motion.div
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-40 max-w-xl w-[92%] px-4 py-2.5 bg-gradient-to-r from-[#1a121f] via-[#261a0e] to-[#1a121f] border border-[#e8c367] shadow-[0_12px_36px_rgba(0,0,0,0.85)] text-center"
          >
            <p className="text-xs sm:text-sm font-cinzel font-bold text-[#f7e5b7] tracking-wide">
              {impactBanner}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ARENA PRINCIPAL */}
      <div className="flex-1 min-h-0 flex flex-col justify-between gap-2 px-3 sm:px-5 py-2.5 overflow-y-auto">
        {/* ================= LADO DO OPONENTE ================= */}
        <div className="space-y-2">
          {/* HUD do Oponente */}
          <div className="flex items-center justify-between gap-2 flex-wrap bg-[#120e17]/90 border border-[#c8a252]/25 px-3 py-1.5 rounded-[3px]">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleClickDirectAttack}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] border font-mono text-xs font-black transition ${
                  isDirectAttackReady
                    ? 'bg-red-950/80 border-red-400 text-red-100 ring-2 ring-red-400/70 animate-pulse cursor-pointer shadow-[0_0_20px_rgba(248,113,113,0.55)]'
                    : 'bg-[#1c1015] border-red-500/35 text-red-200 cursor-default'
                }`}
              >
                <Heart size={13} className="text-red-400 fill-red-500/40" />
                <span>{duelFinished ? 0 : board.enemyLife}</span>
                {isDirectAttackReady && (
                  <span className="ml-1 text-[10px] font-cinzel uppercase tracking-wider text-amber-200">
                    · Atacar Direto!
                  </span>
                )}
              </button>

              <span className="text-xs font-cinzel font-bold text-[#dfd4be]">
                {scenario.opponentName}
              </span>
            </div>

            <div className="flex items-center gap-3 text-[11px] font-mono text-[#b8aa93]">
              <span className="flex items-center gap-1">
                <Droplet size={12} className="text-sky-400" /> {board.enemyMana}
              </span>
              <span className="flex items-center gap-1">
                <Gem size={12} className="text-purple-400" /> {board.enemyRunes}
              </span>
              {resolvedEnemyEffects.length > 0 && (
                <span className="text-[10px] text-[#c8a252]">
                  Efeitos: {resolvedEnemyEffects.map((c) => c.name).join(', ')}
                </span>
              )}
            </div>
          </div>

          {/* Linha de Frente do Oponente */}
          <div className="min-h-[116px] sm:min-h-[132px] bg-[#0e0a13]/75 border border-[#c8a252]/18 rounded-[3px] p-2 flex items-center justify-center gap-2.5 sm:gap-3 flex-wrap">
            {board.enemyFront.length === 0 ? (
              <div
                onClick={isDirectAttackReady ? handleClickDirectAttack : undefined}
                className={`px-4 py-3 rounded-[3px] border text-xs font-cinzel uppercase tracking-widest transition ${
                  isDirectAttackReady
                    ? 'bg-red-950/60 border-red-400 text-red-100 animate-pulse cursor-pointer shadow-[0_0_24px_rgba(248,113,113,0.45)]'
                    : 'bg-[#120e17]/50 border-[#c8a252]/15 text-[#7f7463]'
                }`}
              >
                {isDirectAttackReady
                  ? 'Clique aqui ou na Vida Inimiga para Ataque Direto Letal!'
                  : 'Campo Inimigo Vazio'}
              </div>
            ) : (
              board.enemyFront.map((unit, idx) => {
                const card = resolveDeckDuelCard(unit.name, liveCards, unit.code);
                const targetable = isEnemyTargetReady(unit.name);
                return (
                  <button
                    key={`${unit.name}_${idx}`}
                    type="button"
                    onClick={() => handleClickEnemyUnit(unit, card)}
                    className={`relative w-[92px] sm:w-[106px] rounded-[3px] overflow-hidden border text-left transition cursor-pointer group ${
                      targetable
                        ? 'border-red-400 ring-2 ring-red-400/80 scale-105 shadow-[0_0_24px_rgba(248,113,113,0.65)]'
                        : 'border-[#c8a252]/30 hover:border-[#e8c367]/60'
                    }`}
                  >
                    <div className="aspect-[704/987] bg-[#16111e] relative">
                      {card.imageUrl ? (
                        <img
                          src={card.imageUrl}
                          alt={unit.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center p-2 text-center text-[10px] font-cinzel font-bold text-[#dfd4be]">
                          {unit.name}
                        </div>
                      )}
                      {unit.isHero && (
                        <span className="absolute top-1 left-1 px-1 py-0.5 bg-[#241c0d]/95 border border-[#e8c367]/70 text-[#e8c367]">
                          <Crown size={10} />
                        </span>
                      )}
                      {targetable && (
                        <span className="absolute top-1 right-1 px-1.5 py-0.5 bg-red-600 text-white text-[9px] font-cinzel font-black uppercase tracking-wider">
                          Alvo
                        </span>
                      )}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/90 to-transparent px-1.5 pt-4 pb-1">
                        <p className="text-[9px] font-bold text-white truncate">{unit.name}</p>
                        <div className="flex items-center justify-between text-[10px] font-mono font-black mt-0.5">
                          <span className="text-red-300 flex items-center gap-0.5">
                            <Sword size={9} /> {unit.atk}
                          </span>
                          <span className="text-emerald-300 flex items-center gap-0.5">
                            <Shield size={9} /> {unit.hp}
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* ================= PAINEL GUIA (COACH-MARK) ================= */}
        <div className="bg-gradient-to-r from-[#16111e] via-[#1c1524] to-[#16111e] border border-[#e8c367]/55 rounded-[3px] px-4 py-3 shadow-[0_12px_30px_rgba(0,0,0,0.65)] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1 flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded-[2px] bg-[#2a2013] border border-[#e8c367]/60 text-[10px] font-cinzel font-black uppercase tracking-[0.14em] text-[#f4e5c2]">
                {currentStep.tag}
              </span>
              <span className="text-xs sm:text-sm font-cinzel font-black text-[#f5ecda]">
                {currentStep.title}
              </span>
            </div>
            <p className="text-xs font-lore text-[#dfd4be] leading-relaxed">
              {currentStep.body}
            </p>
            <p className="text-[11px] font-cinzel font-bold text-[#e8c367] flex items-center gap-1.5">
              <Sparkles size={12} className="shrink-0" />
              <span>
                {selectedAttackerName &&
                (currentStep.kind === 'attack_enemy' || currentStep.kind === 'attack_direct')
                  ? currentStep.kind === 'attack_direct'
                    ? `Atacante «${selectedAttackerName}» selecionado! Agora clique na Vida do oponente para desferir o ataque direto.`
                    : `Atacante «${selectedAttackerName}» selecionado! Agora clique no alvo «${currentStep.targetEnemyName}».`
                  : currentStep.goal}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {currentStep.kind === 'explain' && !duelFinished && (
              <button
                type="button"
                onClick={advanceStep}
                className="ld-forged-cta px-4 py-2 text-xs font-cinzel font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
              >
                <span>Continuar</span>
                <ChevronRight size={14} />
              </button>
            )}
            {isAdmin && currentStep.kind !== 'explain' && !duelFinished && (
              <button
                type="button"
                onClick={advanceStep}
                className="px-3 py-1.5 rounded-[3px] bg-[#1a1421] hover:bg-[#251d30] border border-[#c8a252]/40 text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#c8a252] cursor-pointer"
                title="Avançar etapa diretamente (atalho ADM)"
              >
                Pular (ADM) →
              </button>
            )}
          </div>
        </div>

        {/* ================= LADO DO JOGADOR ================= */}
        <div className="space-y-2">
          {/* Linha de Frente do Jogador */}
          <div className="min-h-[120px] sm:min-h-[136px] bg-[#0e0a13]/75 border border-[#c8a252]/25 rounded-[3px] p-2 flex items-center justify-center gap-2.5 sm:gap-3 flex-wrap">
            {board.playerFront.map((unit, idx) => {
              const card = resolveDeckDuelCard(unit.name, liveCards, unit.code);
              const actionGlow = isAllyActionHighlighted(unit.name);
              const selectedAttacker = isAllySelectedAsAttacker(unit.name);

              return (
                <button
                  key={`${unit.name}_${idx}`}
                  type="button"
                  onClick={() => handleClickAllyUnit(unit, card)}
                  className={`relative w-[94px] sm:w-[110px] rounded-[3px] overflow-hidden border text-left transition cursor-pointer ${
                    selectedAttacker
                      ? 'border-amber-300 ring-2 ring-amber-300 -translate-y-1.5 shadow-[0_0_24px_rgba(232,195,103,0.75)]'
                      : actionGlow
                      ? 'border-[#e8c367] ring-2 ring-[#e8c367]/80 animate-pulse shadow-[0_0_22px_rgba(232,195,103,0.55)]'
                      : 'border-[#c8a252]/35 hover:border-[#e8c367]/70'
                  }`}
                >
                  <div className="aspect-[704/987] bg-[#16111e] relative">
                    {card.imageUrl ? (
                      <img
                        src={card.imageUrl}
                        alt={unit.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center p-2 text-center text-[10px] font-cinzel font-bold text-[#dfd4be]">
                        {unit.name}
                      </div>
                    )}

                    {unit.isHero && (
                      <span className="absolute top-1 left-1 px-1 py-0.5 bg-[#241c0d]/95 border border-[#e8c367]/80 text-[#e8c367]">
                        <Crown size={10} />
                      </span>
                    )}

                    {(actionGlow || selectedAttacker) && (
                      <span className="absolute top-1 right-1 px-1.5 py-0.5 bg-[#e8c367] text-[#140e05] text-[8px] font-cinzel font-black uppercase tracking-wider">
                        {selectedAttacker
                          ? 'Atacando'
                          : currentStep.kind === 'use_ally'
                          ? 'Ativar'
                          : 'Atacar'}
                      </span>
                    )}

                    {unit.equippedNames && unit.equippedNames.length > 0 && (
                      <span className="absolute top-6 left-1 right-1 px-1 py-0.5 bg-[#120d1a]/90 border border-sky-400/50 text-[8px] text-sky-200 truncate">
                        ⚡ {unit.equippedNames.join(' + ')}
                      </span>
                    )}

                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/90 to-transparent px-1.5 pt-4 pb-1">
                      <p className="text-[9px] font-bold text-white truncate">{unit.name}</p>
                      {unit.note && (
                        <p className="text-[8px] text-[#e8c367] truncate">{unit.note}</p>
                      )}
                      <div className="flex items-center justify-between text-[10px] font-mono font-black mt-0.5">
                        <span className="text-amber-300 flex items-center gap-0.5">
                          <Sword size={9} /> {unit.atk}
                        </span>
                        <span className="text-emerald-300 flex items-center gap-0.5">
                          <Shield size={9} /> {unit.hp}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* HUD do Jogador + Efeitos + Zonas */}
          <div className="flex items-center justify-between gap-2 flex-wrap bg-[#120e17]/90 border border-[#c8a252]/30 px-3 py-1.5 rounded-[3px] text-[11px]">
            <div className="flex items-center gap-3 font-mono font-bold">
              <span className="flex items-center gap-1 text-emerald-300">
                <Heart size={13} className="text-emerald-400 fill-emerald-500/35" />
                {board.playerLife}
              </span>
              <span className="flex items-center gap-1 text-sky-300">
                <Droplet size={13} className="text-sky-400" />
                Mana {board.playerMana}
              </span>
              <span className="flex items-center gap-1 text-purple-300">
                <Gem size={13} className="text-purple-400" />
                Runas {board.playerRunes}
              </span>
            </div>

            <div className="flex items-center gap-3 text-[10px] font-mono text-[#b8aa93] flex-wrap">
              {resolvedPlayerEffects.length > 0 && (
                <span className="px-2 py-0.5 bg-[#1b1426] border border-[#c8a252]/35 text-[#e8c367]">
                  Z. Efeito: {resolvedPlayerEffects.map((c) => c.name).join(', ')}
                </span>
              )}
              <span className="flex items-center gap-1">
                <Skull size={11} className="text-[#9e917a]" /> Z. Morta: {board.playerDead.length}
              </span>
              <span className="flex items-center gap-1 text-[#e8c367]">
                <Ban size={11} /> Z. Apagada: {board.playerBanished.length}
              </span>
            </div>
          </div>

          {/* MÃO DO JOGADOR */}
          <div className="min-h-[106px] sm:min-h-[118px] flex items-end justify-center gap-2 sm:gap-2.5 flex-wrap pt-1 pb-1">
            {board.playerHand.length === 0 ? (
              <span className="text-[11px] font-cinzel uppercase tracking-wider text-[#7f7463] py-4">
                Mão vazia — conclua o combate em campo!
              </span>
            ) : (
              board.playerHand.map((hCard, idx) => {
                const resolved = resolveDeckDuelCard(hCard.name, liveCards, hCard.code);
                const highlighted = isHandActionHighlighted(hCard.name);
                const displayCt = hCard.effectiveCt ?? resolved.ct;
                const isDiscounted =
                  typeof hCard.effectiveCt === 'number' && hCard.effectiveCt < resolved.ct;

                return (
                  <button
                    key={`${hCard.name}_${idx}`}
                    type="button"
                    onClick={() => handleClickHandCard(hCard.name, resolved)}
                    className={`relative w-[78px] sm:w-[88px] rounded-[3px] overflow-hidden border text-left transition cursor-pointer ${
                      highlighted
                        ? 'border-[#e8c367] ring-2 ring-[#e8c367] -translate-y-2 shadow-[0_0_24px_rgba(232,195,103,0.7)]'
                        : 'border-[#c8a252]/35 hover:-translate-y-1 hover:border-[#e8c367]/70'
                    }`}
                  >
                    <div className="aspect-[704/987] bg-[#16111e] relative">
                      {resolved.imageUrl ? (
                        <img
                          src={resolved.imageUrl}
                          alt={hCard.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center p-1.5 text-center text-[9px] font-cinzel font-bold text-[#dfd4be]">
                          {hCard.name}
                        </div>
                      )}

                      <span
                        className={`absolute top-1 left-1 px-1 py-0.5 rounded-[2px] text-[9px] font-mono font-black border ${
                          isDiscounted
                            ? 'bg-emerald-950/95 border-emerald-400 text-emerald-200'
                            : 'bg-[#0b090e]/90 border-[#c8a252]/50 text-[#e8c367]'
                        }`}
                      >
                        CT {displayCt}
                      </span>

                      {highlighted && (
                        <span className="absolute top-1 right-1 px-1 py-0.5 bg-[#e8c367] text-[#140e05] text-[8px] font-cinzel font-black uppercase">
                          Jogar
                        </span>
                      )}

                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/90 to-transparent px-1 pt-3 pb-1">
                        <p className="text-[8px] font-bold text-white truncate">{hCard.name}</p>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* OVERLAY DE VITÓRIA DO DUELO */}
      <AnimatePresence>
        {duelFinished && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 bg-[#0b090e]/95 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.92, y: 14 }}
              animate={{ scale: 1, y: 0 }}
              className="bg-[#14101b] border-2 border-[#e8c367] max-w-md w-full p-6 text-center space-y-4 shadow-2xl rounded-[3px]"
            >
              <div className="w-12 h-12 mx-auto bg-[#2a2013] border border-[#e8c367] flex items-center justify-center text-[#e8c367]">
                <Trophy size={24} />
              </div>
              <div>
                <p className="text-[10px] font-cinzel font-bold uppercase tracking-[0.2em] text-[#c8a252]">
                  Duelo {scenario.duelNumber}/9 Concluído
                </p>
                <h3 className="font-cinzel font-black text-xl text-[#f5ecda] mt-1">
                  Vitória com {scenario.deckName}!
                </h3>
              </div>
              <p className="text-xs sm:text-sm font-lore text-[#dfd4be] leading-relaxed">
                {scenario.victoryMessage}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={resetDuel}
                  className="px-4 py-2 bg-[#1a1421] hover:bg-[#251d30] border border-[#c8a252]/40 text-xs font-cinzel font-bold uppercase text-[#dfd4be] cursor-pointer"
                >
                  Jogar Novamente
                </button>
                {onOpenNextDuel && (
                  <button
                    type="button"
                    onClick={onOpenNextDuel}
                    className="ld-forged-cta px-4 py-2 text-xs font-cinzel font-black uppercase cursor-pointer"
                  >
                    {nextDuelLabel || 'Próximo Duelo'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onBackToChapters}
                  className="px-4 py-2 bg-[#120e17] border border-[#c8a252]/35 text-xs font-cinzel font-bold uppercase text-[#e8c367] hover:text-[#f5ecda] cursor-pointer"
                >
                  Ver 9 Fases
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* INSPETOR DE CARTA */}
      <AnimatePresence>
        {inspectedCard && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setInspectedCard(null)}
            className="fixed inset-0 z-[175] bg-black/85 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.92, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.92, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-[#14101b] border border-[#c8a252]/65 max-w-xl w-full p-5 grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-4 shadow-2xl rounded-[3px]"
            >
              {inspectedCard.imageUrl ? (
                <img
                  src={inspectedCard.imageUrl}
                  alt={inspectedCard.name}
                  referrerPolicy="no-referrer"
                  className="w-44 sm:w-full mx-auto aspect-[704/987] object-cover rounded-[2px] border border-[#c8a252]/40"
                />
              ) : (
                <div className="w-44 sm:w-full mx-auto aspect-[704/987] bg-[#1a1421] border border-[#c8a252]/40 flex items-center justify-center p-4 text-center font-cinzel font-bold text-sm text-[#e8c367]">
                  {inspectedCard.name}
                </div>
              )}
              <div className="flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-cinzel font-black text-lg text-[#f5ecda]">
                      {inspectedCard.name}
                    </h4>
                    <button
                      type="button"
                      onClick={() => setInspectedCard(null)}
                      className="text-[#b7aa92] hover:text-white cursor-pointer"
                    >
                      <X size={18} />
                    </button>
                  </div>
                  <div className="text-xs font-cinzel text-[#e8c367]">
                    {inspectedCard.type} · CT {inspectedCard.ct}
                    {(inspectedCard.type === 'Combatente' || inspectedCard.type === 'Herói') &&
                      ` · Ataque ${inspectedCard.attack ?? 0} · Vida ${inspectedCard.defense ?? 0}`}
                  </div>
                  {inspectedCard.archetype && (
                    <div className="text-xs font-lore text-[#cfc3ab]">
                      Arquétipo: {inspectedCard.archetype}
                    </div>
                  )}
                  <p className="text-sm font-lore text-[#efe5d2] leading-relaxed whitespace-pre-line">
                    {inspectedCard.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedCard(null)}
                  className="px-4 py-2 bg-[#1c1624] border border-[#c8a252]/40 text-xs font-cinzel font-bold uppercase text-[#f5ecda] cursor-pointer self-end"
                >
                  Fechar
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

/* ============================================================================
   ADMIN EDITOR MODAL PARA OS DUELOS GUIADOS (DUELOS 2 A 9)
============================================================================ */
interface DeckDuelAdminEditorModalProps {
  scenario: DeckDuelScenario;
  saving: boolean;
  feedback: string | null;
  onClose: () => void;
  onSave: (duelId: DeckDuelId, override: DeckDuelOverride) => Promise<void>;
}

export const DeckDuelAdminEditorModal: React.FC<DeckDuelAdminEditorModalProps> = ({
  scenario,
  saving,
  feedback,
  onClose,
  onSave,
}) => {
  const [deckName, setDeckName] = useState(scenario.deckName);
  const [duration, setDuration] = useState(scenario.duration);
  const [summary, setSummary] = useState(scenario.summary);
  const [victoryMessage, setVictoryMessage] = useState(scenario.victoryMessage);
  const [publishedForPublic, setPublishedForPublic] = useState(scenario.publishedForPublic);
  const [selectedStepId, setSelectedStepId] = useState(scenario.steps[0]?.id || '');
  const [stepDrafts, setStepDrafts] = useState<
    Record<string, { tag: string; title: string; body: string; goal: string; impactBanner: string }>
  >(() => {
    const map: Record<
      string,
      { tag: string; title: string; body: string; goal: string; impactBanner: string }
    > = {};
    for (const st of scenario.steps) {
      map[st.id] = {
        tag: st.tag,
        title: st.title,
        body: st.body,
        goal: st.goal,
        impactBanner: st.impactBanner || '',
      };
    }
    return map;
  });

  useEffect(() => {
    setDeckName(scenario.deckName);
    setDuration(scenario.duration);
    setSummary(scenario.summary);
    setVictoryMessage(scenario.victoryMessage);
    setPublishedForPublic(scenario.publishedForPublic);
    setSelectedStepId(scenario.steps[0]?.id || '');
    const map: Record<
      string,
      { tag: string; title: string; body: string; goal: string; impactBanner: string }
    > = {};
    for (const st of scenario.steps) {
      map[st.id] = {
        tag: st.tag,
        title: st.title,
        body: st.body,
        goal: st.goal,
        impactBanner: st.impactBanner || '',
      };
    }
    setStepDrafts(map);
  }, [scenario]);

  const currentStepDraft = stepDrafts[selectedStepId];

  const updateCurrentStepDraft = (
    patch: Partial<{ tag: string; title: string; body: string; goal: string; impactBanner: string }>
  ) => {
    setStepDrafts((prev) => ({
      ...prev,
      [selectedStepId]: { ...prev[selectedStepId], ...patch },
    }));
  };

  const handleSaveClick = async () => {
    await onSave(scenario.id, {
      deckName,
      duration,
      summary,
      victoryMessage,
      publishedForPublic,
      steps: stepDrafts,
    });
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[185] bg-black/85 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#14101b] border border-[#c8a252]/70 max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl rounded-[3px]"
      >
        <div className="px-5 py-3.5 border-b border-[#c8a252]/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Edit2 size={16} className="text-[#e8c367]" />
            <h3 className="font-cinzel font-bold text-sm uppercase tracking-wider text-[#f5ecda]">
              Editar Duelo {scenario.duelNumber}/9 · {scenario.deckName} (ADM)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#b7aa92] hover:text-white cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* Visibilidade + Info Geral */}
          <div className="p-4 rounded-[3px] bg-[#0e0b13] border border-[#c8a252]/25 space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <p className="text-xs font-cinzel font-bold uppercase tracking-wider text-[#e8c367]">
                  Visibilidade para o Público
                </p>
                <p className="text-[11px] text-[#9e917a]">
                  Você como ADM sempre pode abrir e revisar. Só o público fica bloqueado até você liberar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPublishedForPublic((p) => !p)}
                className={`px-3 py-1.5 rounded-[3px] border text-xs font-cinzel font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer ${
                  publishedForPublic
                    ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
                    : 'bg-[#241a10] border-[#c8a252]/50 text-[#e8c367]'
                }`}
              >
                {publishedForPublic ? <Unlock size={13} /> : <Lock size={13} />}
                <span>
                  {publishedForPublic ? 'Liberado para o Público' : 'Bloqueado para o Público'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-cinzel text-[#c8a252] mb-1">
                  Nome do Deck / Duelo
                </label>
                <input
                  type="text"
                  value={deckName}
                  onChange={(e) => setDeckName(e.target.value)}
                  className="w-full bg-[#0b090e] border border-[#c8a252]/35 px-3 py-1.5 text-xs text-[#f5ecda]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-cinzel text-[#c8a252] mb-1">
                  Rótulo de Duração
                </label>
                <input
                  type="text"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  className="w-full bg-[#0b090e] border border-[#c8a252]/35 px-3 py-1.5 text-xs text-[#f5ecda]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-cinzel text-[#c8a252] mb-1">
                Resumo do Duelo na Trilha
              </label>
              <textarea
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className="w-full bg-[#0b090e] border border-[#c8a252]/35 px-3 py-1.5 text-xs text-[#f5ecda]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-cinzel text-[#c8a252] mb-1">
                Mensagem de Vitória
              </label>
              <textarea
                rows={2}
                value={victoryMessage}
                onChange={(e) => setVictoryMessage(e.target.value)}
                className="w-full bg-[#0b090e] border border-[#c8a252]/35 px-3 py-1.5 text-xs text-[#f5ecda]"
              />
            </div>
          </div>

          {/* Editor de Etapas */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-cinzel font-bold text-[#c8a252] mb-1">
                Selecionar Etapa do Duelo ({scenario.steps.length} etapas)
              </label>
              <select
                value={selectedStepId}
                onChange={(e) => setSelectedStepId(e.target.value)}
                className="w-full bg-[#0c0910] border border-[#c8a252]/40 px-3 py-2 text-xs text-[#f5ecda]"
              >
                {scenario.steps.map((st, idx) => (
                  <option key={st.id} value={st.id}>
                    Etapa {idx + 1} · {stepDrafts[st.id]?.title || st.title}
                  </option>
                ))}
              </select>
            </div>

            {currentStepDraft && (
              <div className="p-4 rounded-[3px] bg-[#0e0b13] border border-[#c8a252]/25 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-cinzel text-[#c8a252] mb-1">
                      Rótulo / Tag
                    </label>
                    <input
                      type="text"
                      value={currentStepDraft.tag}
                      onChange={(e) => updateCurrentStepDraft({ tag: e.target.value })}
                      className="w-full bg-[#0b090e] border border-[#c8a252]/35 px-3 py-1.5 text-xs text-[#f5ecda]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-cinzel text-[#c8a252] mb-1">
                      Título da Etapa
                    </label>
                    <input
                      type="text"
                      value={currentStepDraft.title}
                      onChange={(e) => updateCurrentStepDraft({ title: e.target.value })}
                      className="w-full bg-[#0b090e] border border-[#c8a252]/35 px-3 py-1.5 text-xs text-[#f5ecda]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-cinzel text-[#c8a252] mb-1">
                    Explicação da Mecânica / Combo
                  </label>
                  <textarea
                    rows={3}
                    value={currentStepDraft.body}
                    onChange={(e) => updateCurrentStepDraft({ body: e.target.value })}
                    className="w-full bg-[#0b090e] border border-[#c8a252]/35 px-3 py-1.5 text-xs text-[#f5ecda]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-cinzel text-[#c8a252] mb-1">
                    Instrução / Objetivo na Tela
                  </label>
                  <input
                    type="text"
                    value={currentStepDraft.goal}
                    onChange={(e) => updateCurrentStepDraft({ goal: e.target.value })}
                    className="w-full bg-[#0b090e] border border-[#c8a252]/35 px-3 py-1.5 text-xs text-[#f5ecda]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-cinzel text-[#c8a252] mb-1">
                    Banner de Impacto (ao concluir a jogada)
                  </label>
                  <input
                    type="text"
                    value={currentStepDraft.impactBanner}
                    onChange={(e) => updateCurrentStepDraft({ impactBanner: e.target.value })}
                    className="w-full bg-[#0b090e] border border-[#c8a252]/35 px-3 py-1.5 text-xs text-[#f5ecda]"
                  />
                </div>
              </div>
            )}
          </div>

          {feedback && (
            <div className="px-3 py-2 bg-[#1a2417] border border-emerald-500/40 text-xs text-emerald-200 flex items-center gap-1.5">
              <CheckCircle2 size={14} /> {feedback}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-[#c8a252]/30 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-[#100d15] border border-[#c8a252]/30 text-xs font-cinzel font-bold uppercase text-[#b7aa92] cursor-pointer"
          >
            Fechar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveClick}
            className="ld-forged-cta px-4 py-2 text-xs font-cinzel font-black uppercase flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save size={13} /> {saving ? 'Salvando...' : 'Salvar Duelo'}
          </button>
        </div>
      </div>
    </div>
  );
};
