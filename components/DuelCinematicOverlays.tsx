import React, { useEffect, useMemo, useRef } from 'react';
import gsap from 'gsap';
import { Skull, Trophy, Flame, Sparkles } from 'lucide-react';
import lightMarbleTex from '../src/assets/images/arena_marble_light_1796143562415.jpg';
import darkMarbleTex from '../src/assets/images/arena_marble_dark_1796143562656.jpg';
import arenaTableTex from '../src/assets/images/arena_table_stone_1796143564304.jpg';
import {
  DiabloLifeOrbVfx,
  ManaParticlesVfx,
  ResourceWingWebGLVfx,
  StageWebGLVfx
} from './DuelWebGLVfx';

export { DiabloLifeOrbVfx, ManaParticlesVfx, ResourceWingWebGLVfx };

export const ARENA_TEXTURES = {
  lightMarble: lightMarbleTex,
  darkMarble: darkMarbleTex,
  arenaTable: arenaTableTex
} as const;

export const LOW_LIFE_THRESHOLD = 5;

export interface BroadcastCinematicEvent {
  id: number;
  kind: 'turn_change' | 'round_start' | 'damage' | 'heal' | 'resource' | 'aura_trigger' | 'defeat';
  targetPlayer?: 1 | 2;
  delta?: number;
  statLabel?: string;
  label: string;
  subLabel?: string;
  auraBursts?: {
    targetPlayer: 1 | 2;
    text: string;
    subText: string;
    fullLabel?: string;
    cardImageUrl?: string;
  }[];
}

export interface StageBurstItem {
  id: string;
  kind: 'damage' | 'heal' | 'resource' | 'aura';
  text: string;
  subText?: string;
  cardImageUrl?: string;
}

/**
 * Diablo-style liquid blood orb + localized crimson particles for the Life crest.
 */
export const LowLifeEmberAura: React.FC<{ active: boolean; life?: number }> = ({
  active,
  life = 5
}) => {
  return <DiabloLifeOrbVfx life={life} isLowLife={active} isDefeated={life <= 0} />;
};

const FloatingBurstChip: React.FC<{ burst: StageBurstItem; index: number }> = ({
  burst,
  index
}) => {
  const chipRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = chipRef.current;
    if (!el) return;

    const tl = gsap.timeline();
    if (burst.kind === 'damage') {
      tl.fromTo(
        el,
        { opacity: 0, scale: 0.42, y: 18, rotation: -5 },
        { opacity: 1, scale: 1.18, y: -8, rotation: 2, duration: 0.17, ease: 'back.out(2.6)' }
      )
        .to(el, { scale: 1.0, rotation: 0, y: -14, duration: 0.14, ease: 'power2.out' })
        .to(el, { y: -56, opacity: 0, scale: 0.9, duration: 1.05, delay: 0.2, ease: 'power2.in' });
    } else if (burst.kind === 'aura') {
      tl.fromTo(
        el,
        { opacity: 0, scale: 0.72, y: 18 },
        { opacity: 1, scale: 1.04, y: -4, duration: 0.28, ease: 'back.out(1.7)' }
      )
        .to(el, { scale: 1.0, y: -10, duration: 0.22, ease: 'power1.out' })
        .to(el, { y: -44, opacity: 0, scale: 0.96, duration: 0.75, delay: 1.55, ease: 'power2.in' });
    } else {
      tl.fromTo(
        el,
        { opacity: 0, scale: 0.65, y: 20 },
        { opacity: 1, scale: 1.08, y: -6, duration: 0.24, ease: 'back.out(1.9)' }
      )
        .to(el, { scale: 1.0, y: -16, duration: 0.2, ease: 'power1.out' })
        .to(el, { y: -62, opacity: 0, scale: 0.94, duration: 1.0, delay: 0.18, ease: 'power2.in' });
    }

    return () => {
      tl.kill();
    };
  }, [burst.id, burst.kind]);

  const topClass =
    burst.kind === 'aura'
      ? index % 3 === 0
        ? 'top-[24%]'
        : index % 3 === 1
          ? 'top-[36%]'
          : 'top-[48%]'
      : index % 2 === 0
        ? 'top-[40%]'
        : 'top-[28%]';
  const badgeStyle =
    burst.kind === 'damage'
      ? 'bg-gradient-to-b from-[#991b1b] to-[#450a0a] border-[#f87171] text-white shadow-[0_10px_34px_rgba(185,28,28,0.9)]'
      : burst.kind === 'heal'
        ? 'bg-gradient-to-b from-[#c8962e] to-[#6b4910] border-[#fef08a] text-[#fffdf5] shadow-[0_10px_34px_rgba(212,175,55,0.82)]'
        : burst.kind === 'aura'
          ? 'bg-gradient-to-r from-[#1a130b]/96 via-[#2b2012]/96 to-[#1a130b]/96 border-[#e8c367] text-[#fcf0cc] shadow-[0_12px_36px_rgba(0,0,0,0.92),0_0_24px_rgba(212,175,55,0.45)]'
          : 'bg-gradient-to-b from-[#3b1f54] to-[#1b0d29] border-[#d8b4fe] text-white shadow-[0_10px_28px_rgba(126,34,206,0.75)]';

  if (burst.kind === 'aura') {
    const isNegative = burst.text.trim().startsWith('-');
    return (
      <div
        ref={chipRef}
        className={`absolute left-1/2 -translate-x-1/2 ${topClass} max-w-[92%] flex flex-col items-center will-change-transform`}
      >
        <div
          className={`px-3.5 py-2 border-2 rounded-lg flex items-center gap-2 backdrop-blur-md ${badgeStyle}`}
        >
          {burst.cardImageUrl ? (
            <img
              src={burst.cardImageUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="w-6 h-8 object-cover rounded border border-[#e8c367]/70 shrink-0 shadow"
            />
          ) : (
            <Sparkles size={16} className="text-[#f5d57a] shrink-0" />
          )}
          <div className="text-xs sm:text-sm font-bold leading-snug tracking-wide whitespace-nowrap">
            {burst.subText && <span className="text-[#f7eedc]">{burst.subText}: </span>}
            <span
              className={`font-cinzel font-black ${
                isNegative ? 'text-rose-300' : 'text-[#fde047]'
              }`}
            >
              {burst.text}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={chipRef}
      className={`absolute left-1/2 -translate-x-1/2 ${topClass} flex flex-col items-center will-change-transform`}
    >
      <div
        className={`lor-banner-ribbon px-6 py-1.5 border font-cinzel font-black text-2xl sm:text-3xl tracking-wide tabular-nums whitespace-nowrap flex items-center gap-1.5 ${badgeStyle}`}
      >
        <span>{burst.text}</span>
      </div>
      {burst.subText && (
        <span className="mt-1 px-2.5 py-0.5 bg-black/88 border border-[#c8a252]/55 text-[10px] font-bold text-[#f3e5c0] whitespace-nowrap shadow">
          {burst.subText}
        </span>
      )}
    </div>
  );
};

interface StageCinematicLayerProps {
  life: number;
  isDefeated: boolean;
  isGameWinner: boolean;
  currentGameNum: number;
  opponentName: string;
  playerName: string;
  bursts: StageBurstItem[];
  flashKind: 'damage' | 'heal' | null;
}

/**
 * Silent GPU-accelerated cinematic overlay rendered over each player's camera viewport:
 * - Three.js GLSL shader shockwaves (Damage slash, Heal caustics, Aura vortex)
 * - 3D InstancedMesh obsidian crystal shatter on Defeat & golden sunburst shards on Victory
 * - GSAP-choreographed burst chips, defeat seal impact slam, and victory crest rise
 */
export const StageCinematicLayer: React.FC<StageCinematicLayerProps> = ({
  isDefeated,
  isGameWinner,
  currentGameNum,
  opponentName,
  playerName,
  bursts,
  flashKind
}) => {
  const defeatCardRef = useRef<HTMLDivElement | null>(null);
  const victoryCardRef = useRef<HTMLDivElement | null>(null);

  const auraPulseKey = useMemo(() => {
    const auraBurst = bursts.find((b) => b.kind === 'aura');
    if (!auraBurst) return 0;
    let hash = 0;
    for (let i = 0; i < auraBurst.id.length; i++) {
      hash = (hash * 31 + auraBurst.id.charCodeAt(i)) | 0;
    }
    return Math.abs(hash) || 1;
  }, [bursts]);

  useEffect(() => {
    if (!isDefeated || !defeatCardRef.current) return;
    const el = defeatCardRef.current;
    const tl = gsap.timeline();
    tl.fromTo(
      el,
      { opacity: 0, scale: 1.48, y: -14 },
      { opacity: 1, scale: 0.96, y: 0, duration: 0.28, delay: 0.26, ease: 'power4.out' }
    )
      .to(el, { x: -5, duration: 0.04, ease: 'none' })
      .to(el, { x: 5, duration: 0.04, ease: 'none' })
      .to(el, { x: -3, duration: 0.04, ease: 'none' })
      .to(el, { x: 0, scale: 1, duration: 0.18, ease: 'back.out(1.8)' });
    return () => {
      tl.kill();
    };
  }, [isDefeated]);

  useEffect(() => {
    if (!isGameWinner || !victoryCardRef.current) return;
    const el = victoryCardRef.current;
    const tl = gsap.timeline();
    tl.fromTo(
      el,
      { opacity: 0, scale: 0.72, y: 26 },
      { opacity: 1, scale: 1.04, y: -2, duration: 0.42, ease: 'back.out(1.8)' }
    ).to(el, { scale: 1, y: 0, duration: 0.22, ease: 'power2.out' });
    return () => {
      tl.kill();
    };
  }, [isGameWinner]);

  const latestImpactKey = bursts.length > 0 ? bursts[bursts.length - 1].id : '';

  return (
    <>
      {/* 1. DEFEAT / VICTORY DARK VIGNETTE (PURE PROCEDURAL WEBGL SHATTER RENDERS ON TOP — NO PNG!) */}
      {isDefeated && (
        <div className="absolute inset-0 z-[20] pointer-events-none overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-b from-[#160407]/62 via-black/52 to-[#180407]/78 shadow-[inset_0_0_110px_rgba(153,27,27,0.85)]" />
        </div>
      )}
      {isGameWinner && (
        <div className="absolute inset-0 z-[20] pointer-events-none shadow-[inset_0_0_95px_rgba(212,175,55,0.45)]" />
      )}

      {/* 2. GPU WEBGL GLSL SHADERS + 3D CRYSTAL SHARDS (z-[23]) */}
      <StageWebGLVfx
        flashKind={flashKind}
        impactKey={latestImpactKey}
        auraPulseKey={auraPulseKey}
        isDefeated={isDefeated}
        isGameWinner={isGameWinner}
      />

      {/* 3. GSAP-CHOREOGRAPHED FLOATING IMPACT / HEAL / AURA BURST NUMBERS */}
      {bursts.length > 0 && (
        <div className="absolute inset-0 z-[24] pointer-events-none overflow-hidden">
          {bursts.map((burst, idx) => (
            <FloatingBurstChip key={burst.id} burst={burst} index={idx} />
          ))}
        </div>
      )}

      {/* 4. CINEMATIC SHATTERED OBSIDIAN DEFEAT SEAL */}
      {isDefeated && (
        <div className="absolute inset-0 z-[26] pointer-events-none flex flex-col items-center justify-center overflow-hidden pb-16">
          <div
            ref={defeatCardRef}
            className="relative flex flex-col items-center px-9 py-6 bg-[#11080a]/92 border-y-2 border-[#c8a252]/75 shadow-[0_22px_70px_rgba(0,0,0,0.95)] will-change-transform"
          >
            <div className="lor-nexus-octagon w-16 h-16 bg-gradient-to-b from-[#5a1016] to-[#1b0507] border-2 border-[#d4af37]/85 flex items-center justify-center mb-3 shadow-[0_0_32px_rgba(185,28,28,0.85)]">
              <Skull size={30} className="text-[#f3c6c6]" />
            </div>
            <span className="font-cinzel font-black text-3xl sm:text-5xl tracking-[0.24em] text-[#f5d0c5] drop-shadow-[0_2px_20px_rgba(185,28,28,0.95)]">
              DERROTADO
            </span>
            <div className="h-[1px] w-48 bg-gradient-to-r from-transparent via-[#d4af37] to-transparent my-2.5" />
            <span className="text-xs font-mono tracking-wider text-[#e3d2b4] font-semibold">
              Jogo {currentGameNum} · Vitória de {opponentName}
            </span>
          </div>
        </div>
      )}

      {/* 5. CINEMATIC GILDED VICTORY CREST */}
      {isGameWinner && (
        <div className="absolute inset-0 z-[26] pointer-events-none flex flex-col items-center justify-center pb-16">
          <div
            ref={victoryCardRef}
            className="lor-banner-ribbon relative px-10 py-3.5 bg-gradient-to-r from-[#241a0d]/95 via-[#432f13]/96 to-[#241a0d]/95 border-y-2 border-[#f0ce78] shadow-[0_16px_48px_rgba(0,0,0,0.88)] flex items-center gap-3 will-change-transform"
          >
            <Trophy size={22} className="text-[#f5d57a] shrink-0" />
            <div className="flex flex-col">
              <span className="font-cinzel font-black text-sm sm:text-lg tracking-[0.18em] text-[#fce7a8]">
                VITÓRIA · JOGO {currentGameNum}
              </span>
              <span className="text-[11px] font-mono text-[#e2cfa2] truncate max-w-[240px]">
                {playerName} triunfa no campo
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

interface TurnTransitionBannerProps {
  event: BroadcastCinematicEvent | null;
}

/**
 * GSAP-choreographed obsidian stone & antique gold ribbon banner
 * with specular light sweep across the top-center on every turn/round shift.
 */
export const TurnTransitionBanner: React.FC<TurnTransitionBannerProps> = ({ event }) => {
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!event || (event.kind !== 'turn_change' && event.kind !== 'round_start')) return;
    const el = bannerRef.current;
    const sheen = sheenRef.current;
    if (!el) return;

    const hasAuraTriggers = Boolean(event.auraBursts && event.auraBursts.length > 0);
    const tl = gsap.timeline();
    tl.fromTo(
      el,
      { opacity: 0, y: -16, scaleX: 0.72, scaleY: 0.92 },
      { opacity: 1, y: 0, scaleX: 1, scaleY: 1, duration: 0.28, ease: 'expo.out' }
    ).to(el, {
      opacity: 0,
      y: -8,
      scaleX: 0.94,
      duration: 0.34,
      delay: hasAuraTriggers ? 3.1 : 1.48,
      ease: 'power2.in'
    });

    if (sheen) {
      gsap.fromTo(
        sheen,
        { xPercent: -140, opacity: 0.9 },
        { xPercent: 180, opacity: 0.2, duration: 0.75, delay: 0.08, ease: 'power2.out' }
      );
    }

    return () => {
      tl.kill();
      if (sheen) gsap.killTweensOf(sheen);
    };
  }, [event]);

  if (!event || (event.kind !== 'turn_change' && event.kind !== 'round_start')) {
    return null;
  }

  const auraBursts = Array.isArray(event.auraBursts) ? event.auraBursts : [];

  return (
    <div
      key={event.id}
      ref={bannerRef}
      className="absolute top-16 left-1/2 -translate-x-1/2 z-[165] pointer-events-none max-w-[94%] flex flex-col items-center gap-2 will-change-transform"
    >
      <div className="lor-banner-ribbon relative px-12 py-3 border-y-2 border-[#e6c062] text-[#f7eedc] shadow-[0_20px_60px_rgba(0,0,0,0.92)] overflow-hidden flex flex-col items-center text-center">
        <img
          src={ARENA_TEXTURES.darkMarble}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0d0a11]/92 via-[#191420]/84 to-[#0d0a11]/92" />

        {/* Animated specular antique-gold sheen sweeping across the carved ribbon */}
        <div
          ref={sheenRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-[#fce598]/45 to-transparent skew-x-[-20deg]"
        />

        <div className="relative flex items-center gap-2.5">
          <Flame size={15} className="text-[#e8c367]" />
          <span className="font-cinzel font-black text-sm sm:text-lg tracking-[0.18em] whitespace-nowrap">
            {event.label}
          </span>
          <Flame size={15} className="text-[#e8c367]" />
        </div>

        {event.subLabel && auraBursts.length === 0 && (
          <div className="relative mt-0.5 text-[11px] font-mono font-bold tracking-wide text-[#e0c682]">
            {event.subLabel}
          </div>
        )}
      </div>

      {/* DEDICATED ON-SCREEN PASSIVE EFFECT NOTIFICATIONS (EX: Busca pela Eternidade: +1 Runa) */}
      {auraBursts.length > 0 && (
        <div className="flex flex-col items-center gap-1.5 max-w-full">
          {auraBursts.map((ab, idx) => {
            const isNegative = ab.text.trim().startsWith('-');
            return (
              <div
                key={`${ab.subText}_${ab.text}_${ab.targetPlayer}_${idx}`}
                className="flex items-center gap-2 px-4 py-1.5 bg-[#120d0a]/96 backdrop-blur-md border border-[#e6c062] rounded-lg shadow-[0_12px_34px_rgba(0,0,0,0.92),0_0_20px_rgba(212,175,55,0.35)]"
              >
                {ab.cardImageUrl ? (
                  <img
                    src={ab.cardImageUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-5 h-7 object-cover rounded border border-[#e6c062]/70 shrink-0"
                  />
                ) : (
                  <Sparkles size={14} className="text-[#f5d57a] shrink-0" />
                )}
                <span className="text-xs sm:text-sm font-bold text-[#f7eedc] tracking-wide">
                  {ab.subText}:{' '}
                  <span
                    className={`font-cinzel font-black ${
                      isNegative ? 'text-rose-300' : 'text-[#fde047]'
                    }`}
                  >
                    {ab.text}
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
