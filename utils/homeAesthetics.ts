import type React from 'react';

export type VideoOverlayStyle = 'vignette' | 'uniform' | 'top_bottom' | 'radial' | 'bottom_only';
export type HeroHeightPreset = 'compact' | 'normal' | 'tall';
export type HeroAlign = 'left' | 'center' | 'right';
export type TitleFontFamily = 'cinzel' | 'playfair' | 'lore' | 'sans' | 'mono';
export type TitleTransform = 'none' | 'uppercase' | 'capitalize';
export type SideTextPosition = 'inline' | 'below' | 'above';
export type SynopsisFontFamily = 'lore' | 'cinzel' | 'sans';

export type HeroTitleEffect =
  | 'none'
  | 'glitch'
  | 'pulse'
  | 'gold_shimmer'
  | 'neon_breathe'
  | 'floating'
  | 'flicker'
  | 'ember_glow'
  | 'chromatic';

export type SideTextEffect =
  | 'none'
  | 'flicker'
  | 'pulse'
  | 'glitch'
  | 'gold_shimmer'
  | 'neon_breathe'
  | 'floating'
  | 'ember_glow';

export type SubtitleEffect = 'none' | 'pulse' | 'gold_shimmer' | 'neon_breathe';
export type SectionTitleEffect = 'none' | 'glow' | 'gold_shimmer' | 'neon_breathe' | 'ember_glow';

export interface HomeAestheticSettings {
  // Video & dark overlay
  videoOpacity: number; // 10 - 100 (%)
  videoOverlayOpacity: number; // 0 - 95 (%)
  videoOverlayColor: string;
  videoOverlayStyle: VideoOverlayStyle;
  videoBottomFadeOpacity: number; // 0 - 100 (%)
  videoBlur: number; // 0 - 12 (px)
  videoBrightness: number; // 40 - 150 (%)
  videoContrast: number; // 70 - 150 (%)
  videoSaturation: number; // 0 - 180 (%)
  heroHeight: HeroHeightPreset;
  heroAlign: HeroAlign;
  heroVerticalOffset: number; // -60 to 60 (px)

  // Main title
  titleFont: TitleFontFamily;
  titleSizeDesktop: number; // 36 - 136 (px)
  titleSizeMobile: number; // 24 - 72 (px)
  titleLetterSpacing: number; // -4 to 20 (px)
  titleWeight: number; // 500 - 900
  titleTransform: TitleTransform;
  titleUseGradient: boolean;
  titleGradientEndColor: string;
  titleGradientAngle: number; // 0 - 360 (deg)
  titleStrokeWidth: number; // 0 - 4 (px)
  titleStrokeColor: string;
  titleDropShadowDepth: number; // 0 - 100 (%)

  // Top subtitle
  topSubtitleColor: string; // empty = inherits primaryColor
  topSubtitleSize: number; // 9 - 24 (px)
  topSubtitleTracking: number; // 0 - 14 (px)
  topSubtitleShowLines: boolean;
  topSubtitleLineColor: string;
  topSubtitleEffect: SubtitleEffect;

  // Side text
  sideTextPosition: SideTextPosition;
  sideTextSizeDesktop: number; // 16 - 96 (px)
  sideTextSizeMobile: number; // 14 - 52 (px)

  // Synopsis
  synopsisColor: string;
  synopsisSize: number; // 13 - 28 (px)
  synopsisFont: SynopsisFontFamily;
  synopsisMaxWidth: number; // 420 - 960 (px)
  synopsisBackdropOpacity: number; // 0 - 85 (%)

  // Home section headings ("Tipos de Cartas", "Sobre Light Dark", etc.)
  sectionTitleColor: string;
  sectionAccentColor: string;
  sectionTitleScale: number; // 80 - 140 (%)
  sectionTitleEffect: SectionTitleEffect;
}

export const DEFAULT_HOME_AESTHETICS: HomeAestheticSettings = {
  videoOpacity: 55,
  videoOverlayOpacity: 55,
  videoOverlayColor: '#0b090e',
  videoOverlayStyle: 'vignette',
  videoBottomFadeOpacity: 90,
  videoBlur: 0,
  videoBrightness: 100,
  videoContrast: 100,
  videoSaturation: 100,
  heroHeight: 'normal',
  heroAlign: 'center',
  heroVerticalOffset: 0,

  titleFont: 'cinzel',
  titleSizeDesktop: 96,
  titleSizeMobile: 40,
  titleLetterSpacing: -1,
  titleWeight: 900,
  titleTransform: 'none',
  titleUseGradient: false,
  titleGradientEndColor: '#f7e2a4',
  titleGradientAngle: 90,
  titleStrokeWidth: 0,
  titleStrokeColor: '#09070d',
  titleDropShadowDepth: 65,

  topSubtitleColor: '',
  topSubtitleSize: 12,
  topSubtitleTracking: 4,
  topSubtitleShowLines: true,
  topSubtitleLineColor: '#c8a252',
  topSubtitleEffect: 'none',

  sideTextPosition: 'inline',
  sideTextSizeDesktop: 56,
  sideTextSizeMobile: 26,

  synopsisColor: '#e6decb',
  synopsisSize: 19,
  synopsisFont: 'lore',
  synopsisMaxWidth: 672,
  synopsisBackdropOpacity: 0,

  sectionTitleColor: '#f5ecda',
  sectionAccentColor: '#c8a252',
  sectionTitleScale: 100,
  sectionTitleEffect: 'none'
};

export interface HomeAestheticPreset {
  id: string;
  name: string;
  subtitle: string;
  swatches: [string, string, string];
  patch: Partial<HomeAestheticSettings> & {
    primaryColor?: string;
    titleShadowColor?: string;
    titleShadowIntensity?: number;
    titleEffect?: HeroTitleEffect;
    sideTextColor?: string;
    sideTextShadowColor?: string;
    sideTextShadowIntensity?: number;
    sideTextEffect?: SideTextEffect;
  };
}

export const HOME_AESTHETIC_PRESETS: HomeAestheticPreset[] = [
  {
    id: 'forged_brass',
    name: 'Obsidiana & Latão Forjado',
    subtitle: 'Visual clássico medieval do site com vinheta equilibrada e ouro quente.',
    swatches: ['#0b090e', '#e8c367', '#c8a252'],
    patch: {
      ...DEFAULT_HOME_AESTHETICS,
      primaryColor: '#e8c367',
      titleShadowColor: '#c8a252',
      titleShadowIntensity: 20,
      titleEffect: 'none',
      sideTextColor: '#f3ead8',
      sideTextShadowColor: '#c8a252',
      sideTextShadowIntensity: 12,
      sideTextEffect: 'none'
    }
  },
  {
    id: 'cinema_clear',
    name: 'Vídeo em Destaque (Transparente)',
    subtitle: 'Sobreposição escura bem leve para valorizar o vídeo, título dourado com contorno nítido.',
    swatches: ['#09070c', '#f5d78e', '#ffffff'],
    patch: {
      videoOpacity: 88,
      videoOverlayOpacity: 20,
      videoOverlayColor: '#09070c',
      videoOverlayStyle: 'bottom_only',
      videoBottomFadeOpacity: 75,
      videoBlur: 0,
      videoBrightness: 105,
      videoContrast: 105,
      videoSaturation: 112,
      titleUseGradient: true,
      primaryColor: '#fff1c1',
      titleGradientEndColor: '#c89b3c',
      titleGradientAngle: 180,
      titleStrokeWidth: 1.5,
      titleStrokeColor: '#09070c',
      titleShadowColor: '#000000',
      titleShadowIntensity: 26,
      titleDropShadowDepth: 85,
      titleEffect: 'gold_shimmer',
      sideTextColor: '#ffffff',
      sideTextShadowColor: '#c8a252',
      sideTextShadowIntensity: 14,
      sideTextEffect: 'none',
      synopsisBackdropOpacity: 35,
      sectionTitleColor: '#f8efd9',
      sectionAccentColor: '#e8c367',
      sectionTitleEffect: 'glow'
    }
  },
  {
    id: 'arcane_void',
    name: 'Abismo Arcano Neon',
    subtitle: 'Atmosfera sombria violeta com título em degradê luminoso e respiração mágica.',
    swatches: ['#110720', '#c084fc', '#38bdf8'],
    patch: {
      videoOpacity: 62,
      videoOverlayOpacity: 52,
      videoOverlayColor: '#110720',
      videoOverlayStyle: 'radial',
      videoBottomFadeOpacity: 92,
      videoBlur: 1,
      videoBrightness: 95,
      videoContrast: 110,
      videoSaturation: 118,
      titleUseGradient: true,
      primaryColor: '#d8b4fe',
      titleGradientEndColor: '#38bdf8',
      titleGradientAngle: 90,
      titleStrokeWidth: 0,
      titleShadowColor: '#a855f7',
      titleShadowIntensity: 32,
      titleDropShadowDepth: 75,
      titleEffect: 'neon_breathe',
      topSubtitleColor: '#c4b5fd',
      topSubtitleLineColor: '#a855f7',
      sideTextColor: '#e0f2fe',
      sideTextShadowColor: '#38bdf8',
      sideTextShadowIntensity: 18,
      sideTextEffect: 'pulse',
      synopsisColor: '#e2e8f0',
      synopsisBackdropOpacity: 18,
      sectionTitleColor: '#ede9fe',
      sectionAccentColor: '#a855f7',
      sectionTitleEffect: 'neon_breathe'
    }
  },
  {
    id: 'crimson_ritual',
    name: 'Ritual Carmesim',
    subtitle: 'Tom rubi escuro sobre o vídeo com brilho de brasa ardente nos títulos.',
    swatches: ['#1c060a', '#fb7185', '#f59e0b'],
    patch: {
      videoOpacity: 65,
      videoOverlayOpacity: 48,
      videoOverlayColor: '#1c060a',
      videoOverlayStyle: 'vignette',
      videoBottomFadeOpacity: 95,
      videoBlur: 0,
      videoBrightness: 96,
      videoContrast: 112,
      videoSaturation: 108,
      titleUseGradient: true,
      primaryColor: '#fde68a',
      titleGradientEndColor: '#e11d48',
      titleGradientAngle: 135,
      titleStrokeWidth: 1,
      titleStrokeColor: '#1c060a',
      titleShadowColor: '#dc2626',
      titleShadowIntensity: 28,
      titleDropShadowDepth: 80,
      titleEffect: 'ember_glow',
      topSubtitleColor: '#fda4af',
      topSubtitleLineColor: '#e11d48',
      sideTextColor: '#fef3c7',
      sideTextShadowColor: '#f59e0b',
      sideTextShadowIntensity: 16,
      sideTextEffect: 'flicker',
      synopsisColor: '#f5e7e0',
      synopsisBackdropOpacity: 20,
      sectionTitleColor: '#fff1f2',
      sectionAccentColor: '#f43f5e',
      sectionTitleEffect: 'ember_glow'
    }
  },
  {
    id: 'editorial_clean',
    name: 'Editorial Limpo',
    subtitle: 'Tipografia imponente sem distrações, contraste suave e leitura impecável.',
    swatches: ['#0b090e', '#f5ecda', '#94a3b8'],
    patch: {
      videoOpacity: 50,
      videoOverlayOpacity: 62,
      videoOverlayColor: '#0b090e',
      videoOverlayStyle: 'uniform',
      videoBottomFadeOpacity: 85,
      videoBlur: 2,
      videoBrightness: 92,
      videoContrast: 100,
      videoSaturation: 85,
      titleFont: 'playfair',
      titleUseGradient: false,
      primaryColor: '#f8f1e4',
      titleStrokeWidth: 0,
      titleShadowColor: '#000000',
      titleShadowIntensity: 16,
      titleDropShadowDepth: 60,
      titleEffect: 'none',
      topSubtitleColor: '#cbd5e1',
      topSubtitleLineColor: '#94a3b8',
      sideTextColor: '#e2e8f0',
      sideTextShadowColor: '#000000',
      sideTextShadowIntensity: 8,
      sideTextEffect: 'none',
      synopsisColor: '#e2ded6',
      synopsisBackdropOpacity: 0,
      sectionTitleColor: '#f8f1e4',
      sectionAccentColor: '#c8a252',
      sectionTitleEffect: 'none'
    }
  }
];

export const TITLE_EFFECT_OPTIONS: { value: HeroTitleEffect; label: string; hint: string }[] = [
  { value: 'none', label: 'Nenhum (Limpo)', hint: 'Sem animação contínua' },
  { value: 'gold_shimmer', label: 'Brilho Metálico', hint: 'Reflexo luminoso deslizante' },
  { value: 'neon_breathe', label: 'Respiração Luminosa', hint: 'Halo que expande e suaviza' },
  { value: 'ember_glow', label: 'Brasa Ardente', hint: 'Pulso quente estilo forja' },
  { value: 'floating', label: 'Flutuação Arcana', hint: 'Leve levitação vertical' },
  { value: 'chromatic', label: 'Aberração Cromática', hint: 'Separação prismática 3D' },
  { value: 'glitch', label: 'Glitch Cibernético', hint: 'Falhas digitais dinâmicas' },
  { value: 'pulse', label: 'Pulso Suave', hint: 'Oscilação de opacidade' },
  { value: 'flicker', label: 'Oscilação Elétrica', hint: 'Piscar irregular cinematográfico' }
];

export const SIDE_TEXT_EFFECT_OPTIONS: { value: SideTextEffect; label: string }[] = [
  { value: 'none', label: 'Nenhum' },
  { value: 'flicker', label: 'Flicker (Piscar Raro)' },
  { value: 'pulse', label: 'Pulso Suave' },
  { value: 'glitch', label: 'Glitch' },
  { value: 'gold_shimmer', label: 'Brilho Metálico' },
  { value: 'neon_breathe', label: 'Respiração Luminosa' },
  { value: 'floating', label: 'Flutuação Suave' },
  { value: 'ember_glow', label: 'Brasa Ardente' }
];

export const OVERLAY_STYLE_OPTIONS: { value: VideoOverlayStyle; label: string; desc: string }[] = [
  { value: 'vignette', label: 'Vinheta Cinematográfica', desc: 'Mais escuro no topo e base, centro mais aberto' },
  { value: 'uniform', label: 'Escurecimento Uniforme', desc: 'Camada homogênea sobre todo o vídeo' },
  { value: 'top_bottom', label: 'Topo e Base Marcados', desc: 'Protege o menu superior e a transição inferior' },
  { value: 'radial', label: 'Foco Radial (Bordas)', desc: 'Centro mais claro, bordas escurecidas' },
  { value: 'bottom_only', label: 'Apenas na Base', desc: 'Deixa o topo do vídeo livre e escurece só embaixo' }
];

export const TITLE_FONT_OPTIONS: { value: TitleFontFamily; label: string; cssFamily: string }[] = [
  { value: 'cinzel', label: 'Cinzel (Medieval Épico)', cssFamily: "'Cinzel', Georgia, serif" },
  { value: 'playfair', label: 'Playfair Display (Editorial)', cssFamily: "'Playfair Display', Georgia, serif" },
  { value: 'lore', label: 'Lora (Clássica Literária)', cssFamily: "'Lora', Georgia, serif" },
  { value: 'sans', label: 'Sans Moderna (Limpa)', cssFamily: "'Inter', system-ui, sans-serif" },
  { value: 'mono', label: 'JetBrains Mono (Tech)', cssFamily: "'JetBrains Mono', monospace" }
];

export const hexToRgba = (hex: string, alpha: number): string => {
  const safeAlpha = Math.max(0, Math.min(1, alpha));
  const cleaned = (hex || '#0b090e').trim().replace('#', '');
  let r = 11;
  let g = 9;
  let b = 14;
  if (cleaned.length === 3) {
    r = parseInt(cleaned[0] + cleaned[0], 16) || 11;
    g = parseInt(cleaned[1] + cleaned[1], 16) || 9;
    b = parseInt(cleaned[2] + cleaned[2], 16) || 14;
  } else if (cleaned.length >= 6) {
    r = parseInt(cleaned.slice(0, 2), 16);
    g = parseInt(cleaned.slice(2, 4), 16);
    b = parseInt(cleaned.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
      r = 11;
      g = 9;
      b = 14;
    }
  }
  return `rgba(${r}, ${g}, ${b}, ${safeAlpha.toFixed(3)})`;
};

const clampNum = (val: unknown, fallback: number, min: number, max: number): number => {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
};

export const resolveHomeAesthetics = (raw?: Record<string, any> | null): HomeAestheticSettings => {
  const src = raw || {};
  return {
    videoOpacity: clampNum(src.videoOpacity, DEFAULT_HOME_AESTHETICS.videoOpacity, 10, 100),
    videoOverlayOpacity: clampNum(src.videoOverlayOpacity, DEFAULT_HOME_AESTHETICS.videoOverlayOpacity, 0, 95),
    videoOverlayColor:
      typeof src.videoOverlayColor === 'string' && src.videoOverlayColor.trim()
        ? src.videoOverlayColor.trim()
        : DEFAULT_HOME_AESTHETICS.videoOverlayColor,
    videoOverlayStyle: (['vignette', 'uniform', 'top_bottom', 'radial', 'bottom_only'].includes(
      src.videoOverlayStyle
    )
      ? src.videoOverlayStyle
      : DEFAULT_HOME_AESTHETICS.videoOverlayStyle) as VideoOverlayStyle,
    videoBottomFadeOpacity: clampNum(
      src.videoBottomFadeOpacity,
      DEFAULT_HOME_AESTHETICS.videoBottomFadeOpacity,
      0,
      100
    ),
    videoBlur: clampNum(src.videoBlur, DEFAULT_HOME_AESTHETICS.videoBlur, 0, 12),
    videoBrightness: clampNum(src.videoBrightness, DEFAULT_HOME_AESTHETICS.videoBrightness, 40, 150),
    videoContrast: clampNum(src.videoContrast, DEFAULT_HOME_AESTHETICS.videoContrast, 70, 150),
    videoSaturation: clampNum(src.videoSaturation, DEFAULT_HOME_AESTHETICS.videoSaturation, 0, 180),
    heroHeight: (['compact', 'normal', 'tall'].includes(src.heroHeight)
      ? src.heroHeight
      : DEFAULT_HOME_AESTHETICS.heroHeight) as HeroHeightPreset,
    heroAlign: (['left', 'center', 'right'].includes(src.heroAlign)
      ? src.heroAlign
      : DEFAULT_HOME_AESTHETICS.heroAlign) as HeroAlign,
    heroVerticalOffset: clampNum(
      src.heroVerticalOffset,
      DEFAULT_HOME_AESTHETICS.heroVerticalOffset,
      -60,
      60
    ),

    titleFont: (['cinzel', 'playfair', 'lore', 'sans', 'mono'].includes(src.titleFont)
      ? src.titleFont
      : DEFAULT_HOME_AESTHETICS.titleFont) as TitleFontFamily,
    titleSizeDesktop: clampNum(src.titleSizeDesktop, DEFAULT_HOME_AESTHETICS.titleSizeDesktop, 36, 136),
    titleSizeMobile: clampNum(src.titleSizeMobile, DEFAULT_HOME_AESTHETICS.titleSizeMobile, 24, 72),
    titleLetterSpacing: clampNum(
      src.titleLetterSpacing,
      DEFAULT_HOME_AESTHETICS.titleLetterSpacing,
      -4,
      20
    ),
    titleWeight: clampNum(src.titleWeight, DEFAULT_HOME_AESTHETICS.titleWeight, 500, 900),
    titleTransform: (['none', 'uppercase', 'capitalize'].includes(src.titleTransform)
      ? src.titleTransform
      : DEFAULT_HOME_AESTHETICS.titleTransform) as TitleTransform,
    titleUseGradient: Boolean(src.titleUseGradient),
    titleGradientEndColor:
      typeof src.titleGradientEndColor === 'string' && src.titleGradientEndColor.trim()
        ? src.titleGradientEndColor.trim()
        : DEFAULT_HOME_AESTHETICS.titleGradientEndColor,
    titleGradientAngle: clampNum(
      src.titleGradientAngle,
      DEFAULT_HOME_AESTHETICS.titleGradientAngle,
      0,
      360
    ),
    titleStrokeWidth: clampNum(src.titleStrokeWidth, DEFAULT_HOME_AESTHETICS.titleStrokeWidth, 0, 4),
    titleStrokeColor:
      typeof src.titleStrokeColor === 'string' && src.titleStrokeColor.trim()
        ? src.titleStrokeColor.trim()
        : DEFAULT_HOME_AESTHETICS.titleStrokeColor,
    titleDropShadowDepth: clampNum(
      src.titleDropShadowDepth,
      DEFAULT_HOME_AESTHETICS.titleDropShadowDepth,
      0,
      100
    ),

    topSubtitleColor: typeof src.topSubtitleColor === 'string' ? src.topSubtitleColor.trim() : '',
    topSubtitleSize: clampNum(src.topSubtitleSize, DEFAULT_HOME_AESTHETICS.topSubtitleSize, 9, 24),
    topSubtitleTracking: clampNum(
      src.topSubtitleTracking,
      DEFAULT_HOME_AESTHETICS.topSubtitleTracking,
      0,
      14
    ),
    topSubtitleShowLines:
      typeof src.topSubtitleShowLines === 'boolean'
        ? src.topSubtitleShowLines
        : DEFAULT_HOME_AESTHETICS.topSubtitleShowLines,
    topSubtitleLineColor:
      typeof src.topSubtitleLineColor === 'string' && src.topSubtitleLineColor.trim()
        ? src.topSubtitleLineColor.trim()
        : DEFAULT_HOME_AESTHETICS.topSubtitleLineColor,
    topSubtitleEffect: (['none', 'pulse', 'gold_shimmer', 'neon_breathe'].includes(
      src.topSubtitleEffect
    )
      ? src.topSubtitleEffect
      : DEFAULT_HOME_AESTHETICS.topSubtitleEffect) as SubtitleEffect,

    sideTextPosition: (['inline', 'below', 'above'].includes(src.sideTextPosition)
      ? src.sideTextPosition
      : DEFAULT_HOME_AESTHETICS.sideTextPosition) as SideTextPosition,
    sideTextSizeDesktop: clampNum(
      src.sideTextSizeDesktop,
      DEFAULT_HOME_AESTHETICS.sideTextSizeDesktop,
      16,
      96
    ),
    sideTextSizeMobile: clampNum(
      src.sideTextSizeMobile,
      DEFAULT_HOME_AESTHETICS.sideTextSizeMobile,
      14,
      52
    ),

    synopsisColor:
      typeof src.synopsisColor === 'string' && src.synopsisColor.trim()
        ? src.synopsisColor.trim()
        : DEFAULT_HOME_AESTHETICS.synopsisColor,
    synopsisSize: clampNum(src.synopsisSize, DEFAULT_HOME_AESTHETICS.synopsisSize, 13, 28),
    synopsisFont: (['lore', 'cinzel', 'sans'].includes(src.synopsisFont)
      ? src.synopsisFont
      : DEFAULT_HOME_AESTHETICS.synopsisFont) as SynopsisFontFamily,
    synopsisMaxWidth: clampNum(
      src.synopsisMaxWidth,
      DEFAULT_HOME_AESTHETICS.synopsisMaxWidth,
      420,
      960
    ),
    synopsisBackdropOpacity: clampNum(
      src.synopsisBackdropOpacity,
      DEFAULT_HOME_AESTHETICS.synopsisBackdropOpacity,
      0,
      85
    ),

    sectionTitleColor:
      typeof src.sectionTitleColor === 'string' && src.sectionTitleColor.trim()
        ? src.sectionTitleColor.trim()
        : DEFAULT_HOME_AESTHETICS.sectionTitleColor,
    sectionAccentColor:
      typeof src.sectionAccentColor === 'string' && src.sectionAccentColor.trim()
        ? src.sectionAccentColor.trim()
        : DEFAULT_HOME_AESTHETICS.sectionAccentColor,
    sectionTitleScale: clampNum(
      src.sectionTitleScale,
      DEFAULT_HOME_AESTHETICS.sectionTitleScale,
      80,
      140
    ),
    sectionTitleEffect: (['none', 'glow', 'gold_shimmer', 'neon_breathe', 'ember_glow'].includes(
      src.sectionTitleEffect
    )
      ? src.sectionTitleEffect
      : DEFAULT_HOME_AESTHETICS.sectionTitleEffect) as SectionTitleEffect
  };
};

export const buildVideoOverlayBackground = (aesthetics: HomeAestheticSettings): string => {
  const baseAlpha = aesthetics.videoOverlayOpacity / 100;
  const col = aesthetics.videoOverlayColor || '#0b090e';

  switch (aesthetics.videoOverlayStyle) {
    case 'uniform':
      return hexToRgba(col, baseAlpha);
    case 'top_bottom':
      return `linear-gradient(180deg, ${hexToRgba(col, Math.min(0.98, baseAlpha * 1.25))} 0%, ${hexToRgba(
        col,
        baseAlpha * 0.25
      )} 45%, ${hexToRgba(col, Math.min(0.98, baseAlpha * 1.25))} 100%)`;
    case 'radial':
      return `radial-gradient(ellipse 75% 65% at 50% 45%, ${hexToRgba(
        col,
        baseAlpha * 0.28
      )} 0%, ${hexToRgba(col, Math.min(0.98, baseAlpha * 1.28))} 100%)`;
    case 'bottom_only':
      return `linear-gradient(180deg, ${hexToRgba(col, baseAlpha * 0.12)} 0%, ${hexToRgba(
        col,
        baseAlpha * 0.35
      )} 52%, ${hexToRgba(col, Math.min(0.98, baseAlpha * 1.35))} 100%)`;
    case 'vignette':
    default:
      return `linear-gradient(180deg, ${hexToRgba(
        col,
        Math.min(0.96, baseAlpha * 1.35)
      )} 0%, ${hexToRgba(col, baseAlpha * 0.52)} 48%, ${hexToRgba(
        col,
        Math.min(0.98, baseAlpha * 1.45)
      )} 100%)`;
  }
};

export const buildVideoBottomFadeBackground = (aesthetics: HomeAestheticSettings): string => {
  const alpha = aesthetics.videoBottomFadeOpacity / 100;
  if (alpha <= 0.01) return 'transparent';
  const col = '#0b090e';
  return `linear-gradient(to top, ${hexToRgba(col, alpha)} 0%, ${hexToRgba(
    col,
    alpha * 0.72
  )} 42%, transparent 100%)`;
};

export const buildVideoFilterCss = (aesthetics: HomeAestheticSettings): string => {
  const parts: string[] = [];
  if (aesthetics.videoBlur > 0) parts.push(`blur(${aesthetics.videoBlur}px)`);
  if (aesthetics.videoBrightness !== 100) parts.push(`brightness(${aesthetics.videoBrightness}%)`);
  if (aesthetics.videoContrast !== 100) parts.push(`contrast(${aesthetics.videoContrast}%)`);
  if (aesthetics.videoSaturation !== 100) parts.push(`saturate(${aesthetics.videoSaturation}%)`);
  return parts.length > 0 ? parts.join(' ') : 'none';
};

export const getTitleFontCss = (font: TitleFontFamily): string => {
  return TITLE_FONT_OPTIONS.find((f) => f.value === font)?.cssFamily || "'Cinzel', Georgia, serif";
};

export const getSynopsisFontCss = (font: SynopsisFontFamily): string => {
  if (font === 'cinzel') return "'Cinzel', Georgia, serif";
  if (font === 'sans') return "'Inter', system-ui, sans-serif";
  return "'Lora', 'Playfair Display', Georgia, serif";
};

export const getTitleEffectClass = (effect?: string, enabled: boolean = true): string => {
  if (!enabled || !effect || effect === 'none') return '';
  switch (effect) {
    case 'glitch':
      return 'glitch-text';
    case 'pulse':
      return 'animate-pulse';
    case 'flicker':
      return 'animate-flicker';
    case 'gold_shimmer':
      return 'ld-title-fx-shimmer';
    case 'neon_breathe':
      return 'ld-title-fx-breathe';
    case 'floating':
      return 'ld-title-fx-float';
    case 'ember_glow':
      return 'ld-title-fx-ember';
    case 'chromatic':
      return 'ld-title-fx-chromatic';
    default:
      return '';
  }
};

export const getSideTextEffectClass = (effect?: string, enabled: boolean = true): string => {
  if (!enabled || !effect || effect === 'none') return '';
  if (effect === 'flicker') return 'animate-flicker-rare';
  return getTitleEffectClass(effect, enabled);
};

export const getSectionTitleEffectClass = (
  effect?: SectionTitleEffect,
  enabled: boolean = true
): string => {
  if (!enabled || !effect || effect === 'none') return '';
  switch (effect) {
    case 'gold_shimmer':
      return 'ld-title-fx-shimmer';
    case 'neon_breathe':
      return 'ld-title-fx-breathe';
    case 'ember_glow':
      return 'ld-title-fx-ember';
    case 'glow':
      return '';
    default:
      return '';
  }
};

export const buildMainTitleInlineStyle = (
  homeSettings: Record<string, any> | null | undefined,
  aesthetics: HomeAestheticSettings,
  options: {
    isChristmasTheme?: boolean;
    siteEffectsEnabled?: boolean;
    scaleMultiplier?: number;
    viewportMode?: 'responsive' | 'desktop' | 'mobile';
  } = {}
): React.CSSProperties => {
  const {
    isChristmasTheme = false,
    siteEffectsEnabled = true,
    scaleMultiplier = 1,
    viewportMode = 'responsive'
  } = options;

  const primary = isChristmasTheme ? '#ef4444' : (homeSettings?.primaryColor || '#e8c367');
  const shadowColor = isChristmasTheme
    ? '#dc2626'
    : (homeSettings?.titleShadowColor || 'rgba(200,162,82,0.45)');
  const shadowRadius = Math.max(0, Number(homeSettings?.titleShadowIntensity ?? 20));
  const depthAlpha = aesthetics.titleDropShadowDepth / 100;

  let fontSize: string;
  if (viewportMode === 'desktop') {
    fontSize = `${Math.round(aesthetics.titleSizeDesktop * scaleMultiplier)}px`;
  } else if (viewportMode === 'mobile') {
    fontSize = `${Math.round(aesthetics.titleSizeMobile * scaleMultiplier)}px`;
  } else {
    const minPx = Math.min(aesthetics.titleSizeMobile, aesthetics.titleSizeDesktop);
    const maxPx = Math.max(aesthetics.titleSizeMobile, aesthetics.titleSizeDesktop);
    const vwTerm = ((maxPx / 1440) * 100 * 1.15).toFixed(2);
    fontSize = `clamp(${minPx}px, ${vwTerm}vw, ${maxPx}px)`;
  }

  const filters: string[] = [];
  if (depthAlpha > 0.01) {
    filters.push(`drop-shadow(0 4px 12px rgba(0, 0, 0, ${(depthAlpha * 0.92).toFixed(2)}))`);
  }
  if (siteEffectsEnabled && shadowRadius > 0) {
    filters.push(
      `drop-shadow(0 2px ${Math.round(shadowRadius * scaleMultiplier)}px ${shadowColor})`
    );
  }

  const style: React.CSSProperties = {
    fontFamily: getTitleFontCss(aesthetics.titleFont),
    fontSize,
    fontWeight: aesthetics.titleWeight,
    letterSpacing: `${(aesthetics.titleLetterSpacing * scaleMultiplier).toFixed(2)}px`,
    textTransform: aesthetics.titleTransform,
    lineHeight: 1.06,
    filter: filters.length > 0 ? filters.join(' ') : 'none',
    ['--ld-glow-color' as any]: shadowColor
  };

  if (aesthetics.titleStrokeWidth > 0) {
    style.WebkitTextStroke = `${(aesthetics.titleStrokeWidth * scaleMultiplier).toFixed(2)}px ${
      aesthetics.titleStrokeColor
    }`;
  }

  if (aesthetics.titleUseGradient && !isChristmasTheme) {
    style.backgroundImage = `linear-gradient(${aesthetics.titleGradientAngle}deg, ${primary} 0%, ${aesthetics.titleGradientEndColor} 100%)`;
    style.WebkitBackgroundClip = 'text';
    style.backgroundClip = 'text';
    style.color = 'transparent';
    style.WebkitTextFillColor = 'transparent';
  } else {
    style.color = primary;
  }

  return style;
};

export const buildSideTextInlineStyle = (
  homeSettings: Record<string, any> | null | undefined,
  aesthetics: HomeAestheticSettings,
  options: {
    isChristmasTheme?: boolean;
    siteEffectsEnabled?: boolean;
    scaleMultiplier?: number;
    viewportMode?: 'responsive' | 'desktop' | 'mobile';
  } = {}
): React.CSSProperties => {
  const {
    isChristmasTheme = false,
    siteEffectsEnabled = true,
    scaleMultiplier = 1,
    viewportMode = 'responsive'
  } = options;

  const color = isChristmasTheme ? '#fbbf24' : (homeSettings?.sideTextColor || '#f3ead8');
  const shadowColor = isChristmasTheme
    ? '#ef4444'
    : (homeSettings?.sideTextShadowColor || 'rgba(200,162,82,0.4)');
  const shadowRadius = Math.max(0, Number(homeSettings?.sideTextShadowIntensity ?? 12));

  let fontSize: string;
  if (viewportMode === 'desktop') {
    fontSize = `${Math.round(aesthetics.sideTextSizeDesktop * scaleMultiplier)}px`;
  } else if (viewportMode === 'mobile') {
    fontSize = `${Math.round(aesthetics.sideTextSizeMobile * scaleMultiplier)}px`;
  } else {
    const minPx = Math.min(aesthetics.sideTextSizeMobile, aesthetics.sideTextSizeDesktop);
    const maxPx = Math.max(aesthetics.sideTextSizeMobile, aesthetics.sideTextSizeDesktop);
    const vwTerm = ((maxPx / 1440) * 100 * 1.1).toFixed(2);
    fontSize = `clamp(${minPx}px, ${vwTerm}vw, ${maxPx}px)`;
  }

  return {
    fontFamily: getTitleFontCss(aesthetics.titleFont),
    fontSize,
    color,
    lineHeight: 1.1,
    filter:
      siteEffectsEnabled && shadowRadius > 0
        ? `drop-shadow(0 2px ${Math.round(shadowRadius * scaleMultiplier)}px ${shadowColor})`
        : 'none',
    ['--ld-glow-color' as any]: shadowColor
  };
};

export const getHeroHeightClasses = (preset: HeroHeightPreset): string => {
  switch (preset) {
    case 'compact':
      return 'pt-28 pb-16 lg:pt-32 lg:pb-20 min-h-[52vh] lg:min-h-[58vh]';
    case 'tall':
      return 'pt-36 pb-28 lg:pt-44 lg:pb-36 min-h-[84vh] lg:min-h-[92vh]';
    case 'normal':
    default:
      return 'pt-32 pb-24 lg:pt-40 lg:pb-32 min-h-[70vh] lg:min-h-[78vh]';
  }
};
