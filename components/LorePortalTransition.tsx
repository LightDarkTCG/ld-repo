import React, { useEffect, useRef } from 'react';

interface LorePortalTransitionProps {
  active: boolean;
  onPortalPeak: () => void;
  onComplete: () => void;
}

/**
 * Fullscreen 60fps Canvas2D + Arcane Runic Portal Dive Transition
 * Triggered when clicking LORE: tears open a dimensional golden-violet rift,
 * plunges the viewer through rotating astrolabe rune rings & hyperspace warp streaks,
 * flashes at peak immersion to reveal LoreView underneath, and dissolves cleanly.
 */
export const LorePortalTransition: React.FC<LorePortalTransitionProps> = ({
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

    // Pre-generate radial warp stars & arcane sparks for zero-GC 60fps plunge
    const starCount = 240;
    const stars = Array.from({ length: starCount }, (_, i) => {
      const angle = (i / starCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.18;
      return {
        angle,
        dist: 0.04 + Math.random() * 0.95,
        speed: 0.65 + Math.random() * 1.45,
        width: 1 + Math.random() * 2.4,
        huePick: Math.random()
      };
    });

    const spiralCount = 16;
    const spirals = Array.from({ length: spiralCount }, (_, i) => ({
      baseAngle: (i / spiralCount) * Math.PI * 2,
      twist: 2.2 + (i % 3) * 0.65,
      color: i % 3 === 0 ? '#e8c367' : i % 3 === 1 ? '#a855f7' : '#818cf8'
    }));

    const RUNES = ['◈', '✦', '⟐', '✧', '❖', '⟡', '✵', '☉', '☽', '⧗', '⟁', '⊹'];

    const TOTAL_DURATION = 1520; // ms — snappy, epic, never sluggish
    const PEAK_TIME = 980;       // ms — mount LoreView at peak dimensional flash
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

      // Phase curves (clamped strictly to [0, 1] so fractional Math.pow never returns NaN)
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

      // 1. Deep Cosmic Void Backdrop (darkens quickly then turns luminous near peak)
      const bgAlpha = Math.min(0.96, diveT * 4.2);
      const bgGrad = ctx.createRadialGradient(cx, cy, maxR * 0.02, cx, cy, maxR);
      bgGrad.addColorStop(0, `rgba(42, 18, 78, ${bgAlpha})`);
      bgGrad.addColorStop(0.38, `rgba(17, 10, 32, ${bgAlpha})`);
      bgGrad.addColorStop(1, `rgba(5, 3, 10, ${bgAlpha})`);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Swirling Dimensional Vortex Nebula Ribbons pulling/rushing around the portal
      ctx.save();
      ctx.translate(cx, cy);
      ctx.globalCompositeOperation = 'lighter';
      const portalBaseR = maxR * (0.06 + easeOutCubic * 0.42 + easeInExpo * 0.95);

      spirals.forEach((sp, idx) => {
        ctx.beginPath();
        const rot = sp.baseAngle + diveT * (idx % 2 === 0 ? 4.8 : -3.4);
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
        ctx.globalAlpha = globalAlpha * (0.14 + diveT * 0.28);
        ctx.lineWidth = (1.6 + easeInExpo * 3.5) * dpr;
        ctx.stroke();
      });

      // 3. Hyperspace Radial Warp Streaks (physical sensation of flying INTO the portal)
      stars.forEach((st) => {
        const progress = Math.max(0, (st.dist + easeInExpo * st.speed * 1.65) % 1.05);
        const rInner = Math.max(8 * dpr, Math.pow(progress, 1.9) * maxR * 1.15);
        const streakLen = (14 + easeInExpo * 185 * st.speed) * dpr * (0.35 + progress);
        const rOuter = rInner + streakLen;

        const spinAngle = st.angle + (1 - progress) * 0.45 * diveT;
        const x1 = Math.cos(spinAngle) * rInner;
        const y1 = Math.sin(spinAngle) * rInner;
        const x2 = Math.cos(spinAngle) * rOuter;
        const y2 = Math.sin(spinAngle) * rOuter;
        if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) {
          return;
        }

        const grad = ctx.createLinearGradient(x1, y1, x2, y2);
        if (st.huePick > 0.62) {
          grad.addColorStop(0, 'rgba(255, 240, 195, 0)');
          grad.addColorStop(0.55, 'rgba(232, 195, 103, 0.85)');
          grad.addColorStop(1, 'rgba(255, 250, 235, 1)');
        } else if (st.huePick > 0.25) {
          grad.addColorStop(0, 'rgba(168, 85, 247, 0)');
          grad.addColorStop(0.55, 'rgba(192, 132, 252, 0.85)');
          grad.addColorStop(1, 'rgba(245, 208, 254, 1)');
        } else {
          grad.addColorStop(0, 'rgba(99, 102, 241, 0)');
          grad.addColorStop(0.6, 'rgba(165, 180, 252, 0.8)');
          grad.addColorStop(1, 'rgba(255, 255, 255, 0.95)');
        }

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = grad;
        ctx.lineWidth = st.width * dpr * (0.65 + progress * 0.9);
        ctx.globalAlpha = globalAlpha * Math.min(1, diveT * 2.5);
        ctx.stroke();
      });

      // 4. Concentric Rotating Golden Arcane Portal Rings rushing past the camera
      const ringConfigs = [
        { scale: 0.24, speed: 2.2, dash: [14, 10], color: '#f3d997', runes: true },
        { scale: 0.42, speed: -1.7, dash: [28, 12], color: '#c084fc', runes: false },
        { scale: 0.64, speed: 1.35, dash: [10, 14], color: '#d4af37', runes: true },
        { scale: 0.92, speed: -1.1, dash: [34, 18], color: '#818cf8', runes: false }
      ];

      ringConfigs.forEach((rc, rIdx) => {
        // Each ring zooms outward toward camera smoothly as you fly through it
        const zoomFactor = 0.28 + easeOutCubic * 0.72 + Math.pow(diveT, 3.1) * (2.6 + rIdx * 0.6);
        const r = maxR * rc.scale * zoomFactor;
        if (r > maxR * 1.8) return;

        ctx.save();
        ctx.rotate(diveT * rc.speed + rIdx * 0.7);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.strokeStyle = rc.color;
        ctx.lineWidth = (2.2 + (1 - rIdx * 0.15) * 2.2) * dpr;
        ctx.globalAlpha = globalAlpha * Math.min(0.9, diveT * 3.0);
        ctx.setLineDash(rc.dash.map((d) => d * dpr));
        ctx.stroke();
        ctx.setLineDash([]);

        // Secondary delicate inner hairline ring
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
        ctx.lineWidth = 1 * dpr;
        ctx.globalAlpha = globalAlpha * 0.42;
        ctx.stroke();

        // Orbiting Engraved Arcane Runes on golden rings
        if (rc.runes && r > 40 * dpr && r < maxR * 1.25) {
          ctx.font = `700 ${Math.round(Math.max(12, r * 0.085))}px serif`;
          ctx.fillStyle = '#fff3ce';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.globalAlpha = globalAlpha * Math.min(0.95, diveT * 2.8);
          for (let k = 0; k < RUNES.length; k++) {
            const ang = (k / RUNES.length) * Math.PI * 2;
            const rx = Math.cos(ang) * (r * 0.97);
            const ry = Math.sin(ang) * (r * 0.97);
            ctx.save();
            ctx.translate(rx, ry);
            ctx.rotate(ang + Math.PI / 2);
            ctx.fillText(RUNES[k], 0, 0);
            ctx.restore();
          }
        }
        ctx.restore();
      });

      // 5. Blinding Portal Heart & Dimensional Crossing Flash
      const heartRadius = maxR * (0.04 + Math.pow(diveT, 2.8) * 1.35 + fadeOutT * 0.55);
      const flashStrength =
        elapsed < PEAK_TIME
          ? Math.pow(diveT, 3.2) * 0.95
          : Math.max(0, 1 - fadeOutT * 1.15);

      const coreGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, heartRadius);
      coreGrad.addColorStop(0, `rgba(255, 252, 240, ${Math.min(1, 0.55 + flashStrength * 0.55)})`);
      coreGrad.addColorStop(0.28, `rgba(244, 212, 130, ${0.42 + flashStrength * 0.55})`);
      coreGrad.addColorStop(0.62, `rgba(139, 92, 246, ${0.24 + flashStrength * 0.45})`);
      coreGrad.addColorStop(1, 'rgba(30, 12, 60, 0)');
      ctx.fillStyle = coreGrad;
      ctx.globalAlpha = globalAlpha;
      ctx.beginPath();
      ctx.arc(0, 0, heartRadius, 0, Math.PI * 2);
      ctx.fill();

      // Full-screen Peak Dimensional Flash veil right as LoreView mounts underneath
      if (flashStrength > 0.08) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = `rgba(248, 236, 206, ${Math.min(0.92, flashStrength * 0.92)})`;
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
      aria-label="Atravessando Portal para a Lore"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
};
