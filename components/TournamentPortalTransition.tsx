import React, { useEffect, useRef } from 'react';

interface TournamentPortalTransitionProps {
  active: boolean;
  onPortalPeak: () => void;
  onComplete: () => void;
}

/**
 * Fullscreen 60fps Canvas2D Light & Dark (Silver & Obsidian) Eclipse Arena Transition
 * Triggered when clicking TORNEIO: tears open a stark silver-and-black eclipse rift,
 * swirls opposing light-silver and shadow-obsidian ribbons around engraved arena seals,
 * erupts in a crisp lunar-silver flash at peak immersion to reveal TournamentManager underneath,
 * and dissolves cleanly.
 */
export const TournamentPortalTransition: React.FC<TournamentPortalTransitionProps> = ({
  active,
  onPortalPeak,
  onComplete
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const peakFiredRef = useRef(false);
  const onPeakRef = useRef(onPortalPeak);
  const onCompleteRef = useRef(onComplete);

  onPeakRef.current = onPortalPeak;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!active) {
      peakFiredRef.current = false;
      return;
    }

    peakFiredRef.current = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
    };
    resize();
    window.addEventListener('resize', resize);

    // Radial silver-blade streaks & shadow shards for Light & Dark plunge
    const streakCount = 240;
    const streaks = Array.from({ length: streakCount }, (_, i) => {
      const angle = (i / streakCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.16;
      return {
        angle,
        dist: 0.04 + Math.random() * 0.95,
        speed: 0.7 + Math.random() * 1.45,
        width: 1 + Math.random() * 2.5,
        tone: Math.random()
      };
    });

    // Opposing Light (pure silver/white) & Dark (obsidian-rimmed slate) duality ribbons
    const spiralCount = 16;
    const spirals = Array.from({ length: spiralCount }, (_, i) => ({
      baseAngle: (i / spiralCount) * Math.PI * 2,
      twist: 2.35 + (i % 3) * 0.65,
      isLight: i % 2 === 0,
      color:
        i % 4 === 0
          ? '#f8fafc'
          : i % 4 === 1
          ? '#64748b'
          : i % 4 === 2
          ? '#cbd5e1'
          : '#334155'
    }));

    const ARENA_SIGILS = ['⚔', '◈', '☽', '☀', '✦', '❖', '⟐', '✧', '♛', '⟡', '✵', '⟁'];

    const TOTAL_DURATION = 1520;
    const PEAK_TIME = 980;
    let startTime: number | null = null;
    let rafId = 0;

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (!peakFiredRef.current) {
          peakFiredRef.current = true;
          onPeakRef.current();
        }
        onCompleteRef.current();
      }
    };
    window.addEventListener('keydown', handleKey);

    const drawFrame = (now: number) => {
      if (startTime === null) startTime = now;
      const elapsed = Math.max(0, now - startTime);
      const t = Math.max(0, Math.min(1, elapsed / TOTAL_DURATION));

      if (!peakFiredRef.current && elapsed >= PEAK_TIME) {
        peakFiredRef.current = true;
        onPeakRef.current();
      }

      const w = canvas.width;
      const h = canvas.height;
      if (w <= 0 || h <= 0) {
        if (t < 1) rafId = requestAnimationFrame(drawFrame);
        else onCompleteRef.current();
        return;
      }

      const cx = w * 0.5;
      const cy = h * 0.5;
      const maxR = Math.max(1, Math.hypot(cx, cy));

      const diveT = Math.max(0, Math.min(1, elapsed / PEAK_TIME));
      const easeInExpo = diveT <= 0 ? 0 : Math.pow(diveT, 2.35);
      const easeOutCubic = 1 - Math.pow(1 - diveT, 3);
      const fadeOutT =
        elapsed > PEAK_TIME
          ? Math.max(0, Math.min(1, (elapsed - PEAK_TIME) / (TOTAL_DURATION - PEAK_TIME)))
          : 0;
      const globalAlpha = Math.max(0, 1 - fadeOutT * fadeOutT);

      ctx.save();
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = globalAlpha;

      // 1. Stark Obsidian Void Backdrop with metallic silver horizon glow
      const bgAlpha = Math.min(0.97, diveT * 4.4);
      const bgGrad = ctx.createRadialGradient(cx, cy, maxR * 0.02, cx, cy, maxR);
      bgGrad.addColorStop(0, `rgba(38, 42, 52, ${bgAlpha})`);
      bgGrad.addColorStop(0.32, `rgba(14, 15, 20, ${bgAlpha})`);
      bgGrad.addColorStop(0.7, `rgba(5, 6, 9, ${bgAlpha})`);
      bgGrad.addColorStop(1, `rgba(2, 2, 4, ${bgAlpha})`);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(cx, cy);

      // 2. Duality Split Aura — subtle Light vs Dark diagonal contrast wash
      const splitAngle = diveT * 1.45 - 0.65;
      ctx.save();
      ctx.rotate(splitAngle);
      const halfGrad = ctx.createLinearGradient(-maxR * 0.7, 0, maxR * 0.7, 0);
      halfGrad.addColorStop(0, `rgba(0, 0, 0, ${0.42 * diveT})`);
      halfGrad.addColorStop(0.46, 'rgba(15, 17, 22, 0)');
      halfGrad.addColorStop(0.54, 'rgba(226, 232, 240, 0)');
      halfGrad.addColorStop(1, `rgba(226, 232, 240, ${0.14 * diveT})`);
      ctx.fillStyle = halfGrad;
      ctx.fillRect(-maxR, -maxR, maxR * 2, maxR * 2);
      ctx.restore();

      // 3. Swirling Silver & Obsidian Vortex Ribbons
      ctx.globalCompositeOperation = 'lighter';
      const portalBaseR = maxR * (0.06 + easeOutCubic * 0.42 + easeInExpo * 0.95);

      spirals.forEach((sp, idx) => {
        ctx.beginPath();
        const rot = sp.baseAngle + diveT * (sp.isLight ? 4.9 : -3.7);
        const steps = 26;
        for (let s = 0; s <= steps; s++) {
          const f = s / steps;
          const r = portalBaseR * (0.12 + f * 1.45);
          const a = rot + f * sp.twist * (1 - diveT * 0.35);
          const x = Math.cos(a) * r;
          const y = Math.sin(a) * r;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = sp.color;
        ctx.globalAlpha = globalAlpha * (sp.isLight ? 0.18 + diveT * 0.32 : 0.1 + diveT * 0.18);
        ctx.lineWidth = ((sp.isLight ? 1.8 : 2.6) + easeInExpo * 3.4) * dpr;
        ctx.stroke();
      });

      // 4. Hyperspace Radial Silver-Blade Warp Streaks
      streaks.forEach((st) => {
        const progress = Math.max(0, (st.dist + easeInExpo * st.speed * 1.7) % 1.05);
        const rInner = Math.max(8 * dpr, Math.pow(progress, 1.9) * maxR * 1.15);
        const streakLen = (16 + easeInExpo * 195 * st.speed) * dpr * (0.35 + progress);
        const rOuter = rInner + streakLen;

        const spinAngle = st.angle + (1 - progress) * 0.42 * diveT;
        const x1 = Math.cos(spinAngle) * rInner;
        const y1 = Math.sin(spinAngle) * rInner;
        const x2 = Math.cos(spinAngle) * rOuter;
        const y2 = Math.sin(spinAngle) * rOuter;
        if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) {
          return;
        }

        const grad = ctx.createLinearGradient(x1, y1, x2, y2);
        if (st.tone > 0.58) {
          // Pure bright lunar silver
          grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
          grad.addColorStop(0.55, 'rgba(226, 232, 240, 0.88)');
          grad.addColorStop(1, 'rgba(255, 255, 255, 1)');
        } else if (st.tone > 0.24) {
          // Burnished steel silver
          grad.addColorStop(0, 'rgba(148, 163, 184, 0)');
          grad.addColorStop(0.55, 'rgba(186, 198, 214, 0.78)');
          grad.addColorStop(1, 'rgba(241, 245, 249, 0.96)');
        } else {
          // Deep gunmetal smoke highlight
          grad.addColorStop(0, 'rgba(71, 85, 105, 0)');
          grad.addColorStop(0.6, 'rgba(100, 116, 139, 0.65)');
          grad.addColorStop(1, 'rgba(203, 213, 225, 0.85)');
        }

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = grad;
        ctx.lineWidth = st.width * dpr * (0.65 + progress * 0.9);
        ctx.globalAlpha = globalAlpha * Math.min(1, diveT * 2.5);
        ctx.stroke();
      });

      // 5. Concentric Rotating Silver & Obsidian Arena Seal Rings
      const ringConfigs = [
        { scale: 0.23, speed: 2.35, dash: [14, 9], color: '#f8fafc', sigils: true },
        { scale: 0.41, speed: -1.8, dash: [28, 12], color: '#94a3b8', sigils: false },
        { scale: 0.63, speed: 1.4, dash: [10, 14], color: '#e2e8f0', sigils: true },
        { scale: 0.9, speed: -1.15, dash: [36, 16], color: '#64748b', sigils: false }
      ];

      ringConfigs.forEach((rc, rIdx) => {
        const zoomFactor = 0.28 + easeOutCubic * 0.72 + Math.pow(diveT, 3.1) * (2.6 + rIdx * 0.6);
        const r = maxR * rc.scale * zoomFactor;
        if (r > maxR * 1.8) return;

        ctx.save();
        ctx.rotate(diveT * rc.speed + rIdx * 0.75);

        // Dark obsidian shadow ring behind the metallic silver stroke for sharp Light & Dark contrast
        ctx.globalCompositeOperation = 'source-over';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(4, 5, 8, 0.88)';
        ctx.lineWidth = (5.5 + (1 - rIdx * 0.15) * 2.6) * dpr;
        ctx.globalAlpha = globalAlpha * Math.min(0.85, diveT * 2.6);
        ctx.stroke();

        ctx.globalCompositeOperation = 'lighter';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.strokeStyle = rc.color;
        ctx.lineWidth = (2.1 + (1 - rIdx * 0.15) * 2.1) * dpr;
        ctx.globalAlpha = globalAlpha * Math.min(0.92, diveT * 3.0);
        ctx.setLineDash(rc.dash.map((d) => d * dpr));
        ctx.stroke();
        ctx.setLineDash([]);

        // Crisp hairline inner ring
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
        ctx.lineWidth = 1 * dpr;
        ctx.globalAlpha = globalAlpha * 0.45;
        ctx.stroke();

        // Orbiting Engraved Martial & Eclipse Sigils
        if (rc.sigils && r > 40 * dpr && r < maxR * 1.25) {
          ctx.font = `700 ${Math.round(Math.max(12, r * 0.085))}px serif`;
          ctx.fillStyle = '#f8fafc';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.globalAlpha = globalAlpha * Math.min(0.95, diveT * 2.8);
          for (let k = 0; k < ARENA_SIGILS.length; k++) {
            const ang = (k / ARENA_SIGILS.length) * Math.PI * 2;
            const rx = Math.cos(ang) * (r * 0.97);
            const ry = Math.sin(ang) * (r * 0.97);
            ctx.save();
            ctx.translate(rx, ry);
            ctx.rotate(ang + Math.PI / 2);
            ctx.fillText(ARENA_SIGILS[k], 0, 0);
            ctx.restore();
          }
        }
        ctx.restore();
      });

      // 6. Eclipse Singularity Core (Obsidian Center + Blinding Silver Corona -> Lunar Flash)
      const eclipseR = maxR * (0.045 + Math.pow(diveT, 2.2) * 0.22);
      const heartRadius = maxR * (0.05 + Math.pow(diveT, 2.8) * 1.38 + fadeOutT * 0.55);
      const flashStrength =
        elapsed < PEAK_TIME
          ? Math.pow(diveT, 3.2) * 0.95
          : Math.max(0, 1 - fadeOutT * 1.15);

      // Silver corona halo
      ctx.globalCompositeOperation = 'lighter';
      const coreGrad = ctx.createRadialGradient(0, 0, eclipseR * 0.35, 0, 0, heartRadius);
      coreGrad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(1, 0.65 + flashStrength * 0.45)})`);
      coreGrad.addColorStop(0.26, `rgba(218, 226, 236, ${0.46 + flashStrength * 0.52})`);
      coreGrad.addColorStop(0.58, `rgba(118, 132, 152, ${0.22 + flashStrength * 0.42})`);
      coreGrad.addColorStop(1, 'rgba(10, 12, 18, 0)');
      ctx.fillStyle = coreGrad;
      ctx.globalAlpha = globalAlpha;
      ctx.beginPath();
      ctx.arc(0, 0, heartRadius, 0, Math.PI * 2);
      ctx.fill();

      // Dark Eclipse Disc at center before the peak silver burst overtakes the screen
      if (diveT < 0.88 && elapsed < PEAK_TIME) {
        ctx.globalCompositeOperation = 'source-over';
        const discAlpha = globalAlpha * Math.max(0, 1 - Math.pow(diveT / 0.88, 2.4));
        ctx.fillStyle = `rgba(3, 4, 7, ${discAlpha * 0.96})`;
        ctx.beginPath();
        ctx.arc(0, 0, eclipseR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(241, 245, 249, ${discAlpha * 0.95})`;
        ctx.lineWidth = 2.2 * dpr;
        ctx.beginPath();
        ctx.arc(0, 0, eclipseR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Full-screen Peak Lunar-Silver Flash right as TournamentManager mounts underneath
      if (flashStrength > 0.08) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = `rgba(232, 238, 246, ${Math.min(0.92, flashStrength * 0.92)})`;
        ctx.fillRect(-cx, -cy, w, h);
      }

      ctx.restore();
      ctx.restore();

      if (t < 1) {
        rafId = requestAnimationFrame(drawFrame);
      } else {
        onCompleteRef.current();
      }
    };

    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', handleKey);
    };
  }, [active]);

  if (!active) return null;

  return (
    <div
      onClick={() => {
        if (!peakFiredRef.current) {
          peakFiredRef.current = true;
          onPortalPeak();
        }
        onComplete();
      }}
      className="fixed inset-0 z-[300] pointer-events-auto overflow-hidden select-none cursor-pointer"
      aria-label="Atravessando Portal para os Torneios"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
};
