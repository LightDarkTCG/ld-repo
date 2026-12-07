import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from '../firebase';
import { CameraBoardMarker } from '../components/CameraBoardMarkersOverlay';
import { MatchAuditScreenshot } from '../tournamentService';

export interface PlayerCaptureVisualConfig {
  playerNum: 1 | 2;
  name: string;
  wins: number;
  life: number;
  mana: number;
  ct: number;
  primordial: number;
  runes: number;
  sanity: number;
  isTurn: boolean;
  isDefeated: boolean;
  videoEl: HTMLVideoElement | null;
  fallbackFrameUrl?: string;
  rotation?: 0 | 90 | 180 | 270;
  fit?: 'contain' | 'cover' | 'fill';
  scaleX?: number;
  scaleY?: number;
  markers?: CameraBoardMarker[];
}

export interface BroadcastScreenshotParams {
  tournamentId: string;
  matchId: string;
  broadcastTitle: string;
  refereeName: string;
  noJudgeMode?: boolean;
  isLiveBroadcast: boolean;
  currentGameNumber: number;
  roundNumber: number;
  activePlayer: 1 | 2;
  adminSwapSides?: boolean;
  adminFocusTarget?: 'split' | 'p1_deck' | 'p2_deck';
  triggerKey: string;
  triggerLabel: string;
  capturedBy?: string;
  p1: PlayerCaptureVisualConfig;
  p2: PlayerCaptureVisualConfig;
  spotlightCard?: {
    name: string;
    type?: string;
    ct?: number;
    imageUrl?: string;
  } | null;
}

export function formatAuditDateTime(ms?: number): string {
  if (!ms) return '--:--:--';
  const d = new Date(ms);
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

export function formatAuditTimeOnly(ms?: number): string {
  if (!ms) return '--:--:--';
  const d = new Date(ms);
  return d.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

export function formatDurationMs(startMs?: number, endMs?: number): string {
  if (!startMs || !endMs || endMs < startMs) return '--';
  const totalSec = Math.max(0, Math.floor((endMs - startMs) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

async function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  if (!src) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 3500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawMediaIntoSlot(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLImageElement,
  srcW: number,
  srcH: number,
  slotX: number,
  slotY: number,
  slotW: number,
  slotH: number,
  rotation: 0 | 90 | 180 | 270,
  fit: 'contain' | 'cover' | 'fill',
  scaleX: number,
  scaleY: number,
  isDefeated: boolean
) {
  if (!srcW || !srcH) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(slotX, slotY, slotW, slotH);
  ctx.clip();

  if (isDefeated) {
    ctx.filter = 'grayscale(100%) brightness(55%) contrast(120%)';
  }

  const cx = slotX + slotW / 2;
  const cy = slotY + slotH / 2;
  ctx.translate(cx, cy);
  ctx.scale(scaleX || 1, scaleY || 1);
  if (rotation) {
    ctx.rotate((rotation * Math.PI) / 180);
  }

  const rotated = rotation === 90 || rotation === 270;
  const targetW = rotated ? slotH : slotW;
  const targetH = rotated ? slotW : slotH;

  let drawW = targetW;
  let drawH = targetH;
  if (fit === 'contain') {
    const ratio = Math.min(targetW / srcW, targetH / srcH);
    drawW = srcW * ratio;
    drawH = srcH * ratio;
  } else if (fit === 'cover') {
    const ratio = Math.max(targetW / srcW, targetH / srcH);
    drawW = srcW * ratio;
    drawH = srcH * ratio;
  }

  ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

function drawBoardMarkersInSlot(
  ctx: CanvasRenderingContext2D,
  markers: CameraBoardMarker[] | undefined,
  slotX: number,
  slotY: number,
  slotW: number,
  slotH: number
) {
  if (!markers || markers.length === 0) return;
  for (const m of markers) {
    const mx = slotX + (Math.max(0, Math.min(100, m.x)) / 100) * slotW;
    const my = slotY + (Math.max(0, Math.min(100, m.y)) / 100) * slotH;

    ctx.save();
    let bg = 'rgba(20, 16, 28, 0.92)';
    let border = '#d4af37';
    let label = '';
    if (m.kind === 'life') {
      bg = 'rgba(127, 29, 29, 0.92)';
      border = '#f87171';
      label = `VIDA ${m.value ?? 0}`;
    } else if (m.kind === 'attack') {
      bg = 'rgba(120, 53, 15, 0.92)';
      border = '#fbbf24';
      label = `ATK ${m.value ?? 0}`;
    } else if (m.kind === 'ct') {
      bg = 'rgba(88, 28, 135, 0.92)';
      border = '#e879f9';
      label = `CT ${m.value ?? 0}`;
    } else {
      bg = 'rgba(15, 23, 42, 0.92)';
      border = '#38bdf8';
      label = (m.archetypeName || 'ARQ').slice(0, 12);
    }

    ctx.font = 'bold 12px monospace';
    const textW = ctx.measureText(label).width;
    const bw = textW + 16;
    const bh = 24;
    drawRoundedRect(ctx, mx - bw / 2, my - bh / 2, bw, bh, 6);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, mx, my + 0.5);
    ctx.restore();
  }
}

function drawPlayerHudInSlot(
  ctx: CanvasRenderingContext2D,
  player: PlayerCaptureVisualConfig,
  slotX: number,
  slotY: number,
  slotW: number,
  slotH: number
) {
  const hudH = 104;
  const hudY = slotY + slotH - hudH;

  // Bottom HUD dark bar matching spectator view
  const grad = ctx.createLinearGradient(slotX, hudY - 24, slotX, slotY + slotH);
  grad.addColorStop(0, 'rgba(6, 5, 10, 0)');
  grad.addColorStop(0.28, 'rgba(10, 8, 16, 0.88)');
  grad.addColorStop(1, 'rgba(6, 5, 10, 0.96)');
  ctx.fillStyle = grad;
  ctx.fillRect(slotX, hudY - 24, slotW, hudH + 24);

  // Top gold accent hairline on HUD
  ctx.strokeStyle = player.isTurn ? '#f5d27a' : 'rgba(200, 162, 82, 0.35)';
  ctx.lineWidth = player.isTurn ? 2 : 1;
  ctx.beginPath();
  ctx.moveTo(slotX + 12, hudY + 2);
  ctx.lineTo(slotX + slotW - 12, hudY + 2);
  ctx.stroke();

  // Player Name + Turn Badge
  ctx.save();
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = player.isTurn ? '#f7df99' : '#e6decb';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`P${player.playerNum} · ${player.name}`, slotX + 18, hudY + 11);

  if (player.isTurn && !player.isDefeated) {
    const tag = 'TURNO ATIVO';
    ctx.font = 'bold 10px monospace';
    const tw = ctx.measureText(tag).width + 14;
    drawRoundedRect(ctx, slotX + slotW - tw - 16, hudY + 10, tw, 18, 4);
    ctx.fillStyle = '#d4af37';
    ctx.fill();
    ctx.fillStyle = '#140e06';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, slotX + slotW - tw / 2 - 16, hudY + 19);
  }
  ctx.restore();

  // Life Orb (Diablo crimson)
  const orbY = hudY + 62;
  const lifeOrbX = slotX + 46;
  const orbR = 30;
  const lifePct = Math.max(0, Math.min(1, player.life / 20));

  ctx.save();
  ctx.beginPath();
  ctx.arc(lifeOrbX, orbY, orbR, 0, Math.PI * 2);
  ctx.fillStyle = '#140608';
  ctx.fill();
  ctx.save();
  ctx.clip();
  const fillH = orbR * 2 * lifePct;
  const lifeGrad = ctx.createLinearGradient(lifeOrbX, orbY + orbR - fillH, lifeOrbX, orbY + orbR);
  lifeGrad.addColorStop(0, '#ef4444');
  lifeGrad.addColorStop(1, '#7f1d1d');
  ctx.fillStyle = lifeGrad;
  ctx.fillRect(lifeOrbX - orbR, orbY + orbR - fillH, orbR * 2, fillH);
  ctx.restore();
  ctx.strokeStyle = player.life <= 5 ? '#f87171' : '#d4af37';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.life), lifeOrbX, orbY - 2);
  ctx.font = 'bold 9px monospace';
  ctx.fillStyle = '#fecaca';
  ctx.fillText('VIDA', lifeOrbX, orbY + 15);
  ctx.restore();

  // Mana Orb (Diablo arcane violet)
  const manaOrbX = slotX + 118;
  const manaPct = Math.max(0, Math.min(1, player.mana / 12));

  ctx.save();
  ctx.beginPath();
  ctx.arc(manaOrbX, orbY, orbR, 0, Math.PI * 2);
  ctx.fillStyle = '#0c0618';
  ctx.fill();
  ctx.save();
  ctx.clip();
  const mFillH = orbR * 2 * manaPct;
  const manaGrad = ctx.createLinearGradient(manaOrbX, orbY + orbR - mFillH, manaOrbX, orbY + orbR);
  manaGrad.addColorStop(0, '#a855f7');
  manaGrad.addColorStop(1, '#3b0764');
  ctx.fillStyle = manaGrad;
  ctx.fillRect(manaOrbX - orbR, orbY + orbR - mFillH, orbR * 2, mFillH);
  ctx.restore();
  ctx.strokeStyle = '#c084fc';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.mana), manaOrbX, orbY - 2);
  ctx.font = 'bold 9px monospace';
  ctx.fillStyle = '#e9d5ff';
  ctx.fillText('MANA', manaOrbX, orbY + 15);
  ctx.restore();

  // 4 Secondary Resource Cells (CT, PRIM, RUNAS, SANID)
  const cells = [
    { label: 'CT', val: String(player.ct), color: '#f472b6' },
    { label: 'PRIM.', val: String(player.primordial), color: '#fb923c' },
    { label: 'RUNAS', val: String(player.runes), color: '#cbd5e1' },
    { label: 'SANID.', val: String(player.sanity), color: '#4ade80' }
  ];
  const startX = slotX + 162;
  const availW = Math.max(180, slotW - 178);
  const gap = 8;
  const cellW = (availW - gap * 3) / 4;

  cells.forEach((c, idx) => {
    const cx = startX + idx * (cellW + gap);
    const cy = hudY + 38;
    const ch = 48;
    drawRoundedRect(ctx, cx, cy, cellW, ch, 6);
    ctx.fillStyle = 'rgba(18, 14, 28, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(200, 162, 82, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = c.color;
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(c.label, cx + cellW / 2, cy + 6);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 18px monospace';
    ctx.textBaseline = 'bottom';
    ctx.fillText(c.val, cx + cellW / 2, cy + ch - 5);
  });

  // Defeated stamp over slot if defeated
  if (player.isDefeated) {
    ctx.save();
    ctx.fillStyle = 'rgba(80, 10, 16, 0.42)';
    ctx.fillRect(slotX, slotY, slotW, slotH);
    ctx.fillStyle = 'rgba(15, 6, 10, 0.88)';
    ctx.fillRect(slotX + 40, slotY + slotH / 2 - 28, slotW - 80, 56);
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.strokeRect(slotX + 40, slotY + slotH / 2 - 28, slotW - 80, 56);
    ctx.fillStyle = '#fca5a5';
    ctx.font = '900 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DERROTADO', slotX + slotW / 2, slotY + slotH / 2);
    ctx.restore();
  }
}

/**
 * Captura um print fiel da tela da plataforma (exatamente o que um espectador assiste:
 * câmeras dos dois jogadores, marcadores, placar MD3, vida/mana/recursos, carta em destaque
 * e carimbo de auditoria com horário exato) e faz upload para o Firebase Storage.
 */
export async function captureAndUploadPlatformScreenshot(
  params: BroadcastScreenshotParams
): Promise<MatchAuditScreenshot | null> {
  if (typeof document === 'undefined') return null;

  const nowMs = Date.now();
  const W = 1280;
  const H = 720;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Base dark background
  ctx.fillStyle = '#060508';
  ctx.fillRect(0, 0, W, H);

  const leftPlayer = params.adminSwapSides ? params.p2 : params.p1;
  const rightPlayer = params.adminSwapSides ? params.p1 : params.p2;
  const focus = params.adminFocusTarget || 'split';

  const slots: Array<{ player: PlayerCaptureVisualConfig; x: number; y: number; w: number; h: number }> =
    focus === 'split'
      ? [
          { player: leftPlayer, x: 0, y: 0, w: W / 2, h: H },
          { player: rightPlayer, x: W / 2, y: 0, w: W / 2, h: H }
        ]
      : focus === 'p1_deck'
        ? [{ player: params.p1, x: 0, y: 0, w: W, h: H }]
        : [{ player: params.p2, x: 0, y: 0, w: W, h: H }];

  // 1. Draw live cameras / fallback images + board markers + active turn ring + bottom HUD
  for (const slot of slots) {
    const { player, x, y, w, h } = slot;
    ctx.fillStyle = '#08070c';
    ctx.fillRect(x, y, w, h);

    let drewMedia = false;
    if (player.videoEl && player.videoEl.readyState >= 2 && player.videoEl.videoWidth > 0) {
      try {
        drawMediaIntoSlot(
          ctx,
          player.videoEl,
          player.videoEl.videoWidth,
          player.videoEl.videoHeight,
          x,
          y,
          w,
          h,
          player.rotation || 0,
          player.fit || 'contain',
          player.scaleX || 1,
          player.scaleY || 1,
          player.isDefeated
        );
        drewMedia = true;
      } catch {
        drewMedia = false;
      }
    }

    if (!drewMedia && player.fallbackFrameUrl) {
      const img = await loadImageSafe(player.fallbackFrameUrl);
      if (img && img.naturalWidth > 0) {
        try {
          drawMediaIntoSlot(
            ctx,
            img,
            img.naturalWidth,
            img.naturalHeight,
            x,
            y,
            w,
            h,
            player.rotation || 0,
            player.fit || 'contain',
            player.scaleX || 1,
            player.scaleY || 1,
            player.isDefeated
          );
          drewMedia = true;
        } catch {
          drewMedia = false;
        }
      }
    }

    if (!drewMedia) {
      ctx.save();
      ctx.fillStyle = '#120e1a';
      ctx.fillRect(x + w / 2 - 150, y + h / 2 - 36, 300, 72);
      ctx.strokeStyle = 'rgba(200, 162, 82, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + w / 2 - 150, y + h / 2 - 36, 300, 72);
      ctx.fillStyle = '#e8cf8e';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`P${player.playerNum} · ${player.name}`, x + w / 2, y + h / 2 - 10);
      ctx.fillStyle = '#a69a86';
      ctx.font = '11px monospace';
      ctx.fillText('Câmera aguardando sinal', x + w / 2, y + h / 2 + 12);
      ctx.restore();
    }

    // Active turn gold inset ring
    if (player.isTurn && !player.isDefeated) {
      ctx.save();
      ctx.strokeStyle = '#e8c367';
      ctx.lineWidth = 4;
      ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.restore();
    }

    // Interactive board markers on camera
    drawBoardMarkersInSlot(ctx, player.markers, x, y, w, h);

    // Bottom spectator HUD
    drawPlayerHudInSlot(ctx, player, x, y, w, h);
  }

  // 2. Center Gold Meridian Line (split mode)
  if (focus === 'split') {
    const mGrad = ctx.createLinearGradient(W / 2, 0, W / 2, H);
    mGrad.addColorStop(0, 'rgba(212, 175, 55, 0.3)');
    mGrad.addColorStop(0.5, 'rgba(232, 195, 103, 0.95)');
    mGrad.addColorStop(1, 'rgba(212, 175, 55, 0.3)');
    ctx.fillStyle = mGrad;
    ctx.fillRect(W / 2 - 1.5, 0, 3, H);
  }

  // 3. Top-Center Scoreboard Crest (Exact spectator header)
  const crestW = 460;
  const crestH = 54;
  const crestX = (W - crestW) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(crestX, 0);
  ctx.lineTo(crestX + crestW, 0);
  ctx.lineTo(crestX + crestW - 22, crestH);
  ctx.lineTo(crestX + 22, crestH);
  ctx.closePath();
  ctx.fillStyle = 'rgba(17, 14, 22, 0.96)';
  ctx.fill();
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Left player name & wins
  ctx.fillStyle = leftPlayer.isTurn ? '#f7df99' : '#e6decb';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(leftPlayer.name.slice(0, 14), W / 2 - 86, 27);

  ctx.fillStyle = '#f7dc84';
  ctx.font = '900 22px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(String(leftPlayer.wins), W / 2 - 64, 27);

  // Center Jogo / Rodada
  ctx.fillStyle = '#d4af37';
  ctx.font = 'bold 10px monospace';
  ctx.fillText(`JOGO ${params.currentGameNumber}/3`, W / 2, 17);
  ctx.fillStyle = '#fff6df';
  ctx.font = '900 16px monospace';
  ctx.fillText(`R${params.roundNumber}`, W / 2, 37);

  // Right player wins & name
  ctx.fillStyle = '#f7dc84';
  ctx.font = '900 22px monospace';
  ctx.fillText(String(rightPlayer.wins), W / 2 + 64, 27);

  ctx.fillStyle = rightPlayer.isTurn ? '#f7df99' : '#e6decb';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(rightPlayer.name.slice(0, 14), W / 2 + 86, 27);
  ctx.restore();

  // 4. Top-Left Tournament & Referee / Sem Juiz Badge
  ctx.save();
  drawRoundedRect(ctx, 14, 10, 355, 42, 6);
  ctx.fillStyle = 'rgba(14, 11, 19, 0.9)';
  ctx.fill();
  ctx.strokeStyle = params.noJudgeMode ? 'rgba(251, 191, 36, 0.7)' : 'rgba(200, 162, 82, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = params.isLiveBroadcast ? '#ef4444' : '#d4af37';
  ctx.font = '900 10px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(
    params.noJudgeMode ? 'SEM JUIZ (ACORDO)' : params.isLiveBroadcast ? 'AO VIVO' : 'DUELO OFICIAL',
    24,
    16
  );

  ctx.fillStyle = '#f3ece0';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText(params.broadcastTitle.slice(0, 38), 24, 31);
  ctx.restore();

  // 5. Top-Right Forensic Audit Stamp (Trigger + Exact Date/Time)
  ctx.save();
  const stampW = 365;
  const stampX = W - stampW - 14;
  drawRoundedRect(ctx, stampX, 10, stampW, 42, 6);
  ctx.fillStyle = 'rgba(14, 11, 19, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 10px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`PRINT AUTOMÁTICO • ${params.triggerLabel.toUpperCase().slice(0, 34)}`, stampX + 10, 16);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 11px monospace';
  ctx.fillText(
    `${formatAuditDateTime(nowMs)}  |  P1 ${params.p1.life}PV x P2 ${params.p2.life}PV`,
    stampX + 10,
    31
  );
  ctx.restore();

  // 6. Optional Spotlight Card overlay (if visible to spectators)
  if (params.spotlightCard?.name) {
    ctx.save();
    const cardBoxW = 240;
    const cardBoxH = 82;
    const cardBoxX = (W - cardBoxW) / 2;
    const cardBoxY = 64;
    drawRoundedRect(ctx, cardBoxX, cardBoxY, cardBoxW, cardBoxH, 6);
    ctx.fillStyle = 'rgba(16, 13, 21, 0.94)';
    ctx.fill();
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (params.spotlightCard.imageUrl) {
      const cardImg = await loadImageSafe(params.spotlightCard.imageUrl);
      if (cardImg) {
        try {
          ctx.drawImage(cardImg, cardBoxX + 8, cardBoxY + 8, 48, 66);
        } catch {
          // ignore tainted image
        }
      }
    }
    ctx.fillStyle = '#f0d27a';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('CARTA EM DESTAQUE', cardBoxX + 64, cardBoxY + 12);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(params.spotlightCard.name.slice(0, 22), cardBoxX + 64, cardBoxY + 28);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '11px monospace';
    ctx.fillText(
      `${params.spotlightCard.type || 'Carta'} · CT ${params.spotlightCard.ct ?? 0}`,
      cardBoxX + 64,
      cardBoxY + 48
    );
    ctx.restore();
  }

  // 7. Export JPEG Blob & upload to Firebase Storage
  const shotId = `shot_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  let imageUrl = '';

  try {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.8)
    );
    if (blob) {
      const safeTour = (params.tournamentId || 'torneio').replace(/[^a-zA-Z0-9_-]/g, '');
      const safeMatch = (params.matchId || 'partida').replace(/[^a-zA-Z0-9_-]/g, '');
      const path = `match_audits/${safeTour}/${safeMatch}/${shotId}_${params.triggerKey.replace(/[^a-zA-Z0-9_-]/g, '')}.jpg`;
      const fileRef = storageRef(storage, path);
      await uploadBytes(fileRef, blob, {
        contentType: 'image/jpeg',
        cacheControl: 'public, max-age=31536000'
      });
      imageUrl = await getDownloadURL(fileRef);
    }
  } catch (err) {
    console.warn('Fallback local para print de auditoria (Storage indisponível):', err);
    try {
      // Compact fallback thumbnail so Firestore doc stays lightweight
      const thumb = document.createElement('canvas');
      thumb.width = 640;
      thumb.height = 360;
      const tCtx = thumb.getContext('2d');
      if (tCtx) {
        tCtx.drawImage(canvas, 0, 0, 640, 360);
        imageUrl = thumb.toDataURL('image/jpeg', 0.58);
      }
    } catch {
      imageUrl = '';
    }
  }

  if (!imageUrl) return null;

  return {
    id: shotId,
    triggerKey: params.triggerKey,
    triggerLabel: params.triggerLabel,
    gameNumber: params.currentGameNumber,
    roundNumber: params.roundNumber,
    timestampMs: nowMs,
    imageUrl,
    p1Name: params.p1.name,
    p2Name: params.p2.name,
    p1Life: params.p1.life,
    p2Life: params.p2.life,
    p1Wins: params.p1.wins,
    p2Wins: params.p2.wins,
    capturedBy: params.capturedBy || 'Plataforma'
  };
}
