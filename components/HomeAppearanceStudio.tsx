import React, { useState, useMemo, useRef } from 'react';
import {
  Palette,
  Film,
  Type,
  Sparkles,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Monitor,
  Smartphone,
  RotateCcw,
  Save,
  Check,
  ChevronRight,
  ChevronLeft,
  Sliders,
  Layers,
  Eye,
  Play,
  Pause,
  Wand2
} from 'lucide-react';
import {
  DEFAULT_HOME_AESTHETICS,
  HOME_AESTHETIC_PRESETS,
  TITLE_EFFECT_OPTIONS,
  SIDE_TEXT_EFFECT_OPTIONS,
  OVERLAY_STYLE_OPTIONS,
  TITLE_FONT_OPTIONS,
  HomeAestheticSettings,
  VideoOverlayStyle,
  HeroHeightPreset,
  HeroAlign,
  TitleFontFamily,
  TitleTransform,
  SideTextPosition,
  SynopsisFontFamily,
  SubtitleEffect,
  SectionTitleEffect,
  resolveHomeAesthetics,
  buildVideoOverlayBackground,
  buildVideoBottomFadeBackground,
  buildVideoFilterCss,
  buildMainTitleInlineStyle,
  buildSideTextInlineStyle,
  getTitleEffectClass,
  getSideTextEffectClass,
  getSectionTitleEffectClass,
  getSynopsisFontCss,
  hexToRgba
} from '../utils/homeAesthetics';

type StudioTab = 'video_overlay' | 'main_title' | 'sub_side' | 'synopsis_sections' | 'presets';

interface HomeAppearanceStudioProps {
  homeSettings: Record<string, any>;
  onChangeHomeSettings: (next: Record<string, any>) => void;
  onSave: () => Promise<void>;
  saving: boolean;
  onOpenVideosTab: () => void;
  fallbackVideoUrls?: string[];
}

const OVERLAY_COLOR_SWATCHES = [
  { hex: '#0b090e', label: 'Obsidiana' },
  { hex: '#000000', label: 'Preto Puro' },
  { hex: '#14081f', label: 'Abismo Roxo' },
  { hex: '#1c060a', label: 'Carmesim' },
  { hex: '#071122', label: 'Azul Noite' },
  { hex: '#141008', label: 'Bronze Escuro' }
];

const TITLE_COLOR_SWATCHES = [
  '#e8c367',
  '#f5ecda',
  '#ffffff',
  '#c084fc',
  '#a855f7',
  '#38bdf8',
  '#f43f5e',
  '#ef4444',
  '#f59e0b',
  '#34d399'
];

const RangeControl: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  helper?: string;
  onChange: (val: number) => void;
}> = ({ label, value, min, max, step = 1, unit = '', helper, onChange }) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-semibold text-[#dfd4be]">{label}</span>
      <span className="text-xs font-mono tabular-nums text-[#e8c367]">
        {Number.isInteger(step) ? Math.round(value) : value.toFixed(1)}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full h-1.5 bg-[#09070d] rounded-sm appearance-none cursor-pointer accent-[#c8a252]"
    />
    {helper && <p className="text-[11px] text-[#9b8e78] leading-snug">{helper}</p>}
  </div>
);

const ColorSwatchPicker: React.FC<{
  label: string;
  value: string;
  swatches?: string[];
  onChange: (hex: string) => void;
}> = ({ label, value, swatches = TITLE_COLOR_SWATCHES, onChange }) => (
  <div className="space-y-1.5">
    <label className="text-xs font-semibold text-[#dfd4be] block">{label}</label>
    <div className="flex items-center gap-2">
      <input
        type="color"
        value={value && value.startsWith('#') ? value : '#e8c367'}
        onChange={(e) => onChange(e.target.value)}
        className="w-9 h-9 rounded-[3px] cursor-pointer bg-[#09070d] border border-[#c8a252]/40 shrink-0"
      />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={24}
        placeholder="#e8c367"
        className="w-24 bg-[#09070d] border border-[#c8a252]/30 rounded-[3px] px-2 py-1.5 text-xs font-mono text-[#f5ecda] outline-none focus:border-[#e8c367]"
      />
      <div className="flex items-center gap-1 flex-wrap">
        {swatches.slice(0, 6).map((hex) => (
          <button
            key={hex}
            type="button"
            onClick={() => onChange(hex)}
            title={hex}
            className={`w-5 h-5 rounded-[2px] border transition-transform hover:scale-110 cursor-pointer ${
              value.toLowerCase() === hex.toLowerCase()
                ? 'border-white ring-1 ring-[#e8c367]'
                : 'border-white/20'
            }`}
            style={{ backgroundColor: hex }}
          />
        ))}
      </div>
    </div>
  </div>
);

export const HomeAppearanceStudio: React.FC<HomeAppearanceStudioProps> = ({
  homeSettings,
  onChangeHomeSettings,
  onSave,
  saving,
  onOpenVideosTab,
  fallbackVideoUrls = []
}) => {
  const [activeTab, setActiveTab] = useState<StudioTab>('video_overlay');
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [previewEffectsOn, setPreviewEffectsOn] = useState<boolean>(true);
  const [previewVideoIndex, setPreviewVideoIndex] = useState<number>(0);
  const [previewVideoPlaying, setPreviewVideoPlaying] = useState<boolean>(true);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  const aesthetics: HomeAestheticSettings = useMemo(
    () => resolveHomeAesthetics(homeSettings),
    [homeSettings]
  );

  const availableVideos = useMemo(() => {
    const configured = Array.isArray(homeSettings?.videos)
      ? homeSettings.videos.filter(
          (v: any) => v && typeof v.url === 'string' && v.url.trim().length > 0 && !v.hidden
        )
      : [];
    if (configured.length > 0) return configured;
    return fallbackVideoUrls.map((url, idx) => ({
      url,
      position: 'center',
      label: `Vídeo #${idx + 1}`
    }));
  }, [homeSettings?.videos, fallbackVideoUrls]);

  const activePreviewVideo =
    availableVideos.length > 0
      ? availableVideos[previewVideoIndex % availableVideos.length]
      : null;

  const patchSettings = (patch: Record<string, any>) => {
    onChangeHomeSettings({
      ...homeSettings,
      ...patch
    });
  };

  const handleResetAesthetics = () => {
    patchSettings({
      ...DEFAULT_HOME_AESTHETICS,
      primaryColor: '#e8c367',
      titleShadowColor: '#c8a252',
      titleShadowIntensity: 20,
      titleEffect: 'none',
      sideTextColor: '#f3ead8',
      sideTextShadowColor: '#c8a252',
      sideTextShadowIntensity: 12,
      sideTextEffect: 'none'
    });
    setSavedNotice('Valores visuais restaurados para o padrão. Clique em Salvar Aparência para publicar.');
    setTimeout(() => setSavedNotice(null), 3800);
  };

  const handleSaveClick = async () => {
    await onSave();
    setSavedNotice('Aparência salva e aplicada em tempo real na página inicial.');
    setTimeout(() => setSavedNotice(null), 3500);
  };

  const handleTogglePreviewPlay = () => {
    const el = previewVideoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().then(() => setPreviewVideoPlaying(true)).catch(() => {});
    } else {
      el.pause();
      setPreviewVideoPlaying(false);
    }
  };

  // Shared computed styles for the miniature preview
  const isMobilePreview = previewViewport === 'mobile';
  const scaleMultiplier = isMobilePreview ? 0.62 : 0.44;
  const overlayBg = buildVideoOverlayBackground(aesthetics);
  const bottomFadeBg = buildVideoBottomFadeBackground(aesthetics);
  const videoFilterCss = buildVideoFilterCss(aesthetics);

  const mainTitleStyle = buildMainTitleInlineStyle(homeSettings, aesthetics, {
    isChristmasTheme: false,
    siteEffectsEnabled: previewEffectsOn,
    scaleMultiplier,
    viewportMode: isMobilePreview ? 'mobile' : 'desktop'
  });

  const sideTextStyle = buildSideTextInlineStyle(homeSettings, aesthetics, {
    isChristmasTheme: false,
    siteEffectsEnabled: previewEffectsOn,
    scaleMultiplier,
    viewportMode: isMobilePreview ? 'mobile' : 'desktop'
  });

  const titleEffectClass = getTitleEffectClass(homeSettings?.titleEffect, previewEffectsOn);
  const sideTextEffectClass = getSideTextEffectClass(homeSettings?.sideTextEffect, previewEffectsOn);
  const subtitleEffectClass = getTitleEffectClass(aesthetics.topSubtitleEffect, previewEffectsOn);
  const sectionEffectClass = getSectionTitleEffectClass(
    aesthetics.sectionTitleEffect,
    previewEffectsOn
  );

  const alignTextClass =
    aesthetics.heroAlign === 'left'
      ? 'text-left items-start'
      : aesthetics.heroAlign === 'right'
      ? 'text-right items-end'
      : 'text-center items-center';

  const alignJustifyClass =
    aesthetics.heroAlign === 'left'
      ? 'justify-start'
      : aesthetics.heroAlign === 'right'
      ? 'justify-end'
      : 'justify-center';

  const previewTitleText = (homeSettings?.title || '').trim() || 'LIGHT DARK';
  const previewTopSub = (homeSettings?.topSubtitle || '').trim() || 'CARD GAME ESTRATÉGICO';
  const previewSideText = (homeSettings?.sideText || '').trim();
  const previewSynopsis =
    (homeSettings?.synopsis || '').trim() ||
    'Forje seu grimório, invoque heróis lendários e domine o campo de batalha em duelos táticos de Ação e Reação.';

  const resolvedTopSubColor =
    aesthetics.topSubtitleColor || homeSettings?.primaryColor || '#e8c367';

  const previewMinHeight =
    aesthetics.heroHeight === 'compact'
      ? isMobilePreview
        ? '270px'
        : '260px'
      : aesthetics.heroHeight === 'tall'
      ? isMobilePreview
        ? '390px'
        : '360px'
      : isMobilePreview
      ? '330px'
      : '310px';

  const menuTabs: { id: StudioTab; label: string; icon: React.ReactNode }[] = [
    { id: 'video_overlay', label: 'Vídeo & Escuro', icon: <Film size={14} /> },
    { id: 'main_title', label: 'Título Principal', icon: <Type size={14} /> },
    { id: 'sub_side', label: 'Subtítulo & Lateral', icon: <Sparkles size={14} /> },
    { id: 'synopsis_sections', label: 'Sinopse & Seções', icon: <Layers size={14} /> },
    { id: 'presets', label: 'Presets', icon: <Wand2 size={14} /> }
  ];

  const activeTitleEffectLabel =
    TITLE_EFFECT_OPTIONS.find((e) => e.value === (homeSettings?.titleEffect || 'none'))?.label ||
    'Nenhum';

  return (
    <div className="space-y-5">
      {/* Studio Top Bar */}
      <div className="bg-[#120f17] border border-[#c8a252]/30 rounded-[4px] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h3 className="font-cinzel text-lg sm:text-xl font-black text-[#f5ecda] tracking-wide flex items-center gap-2.5">
            <Palette size={19} className="text-[#e8c367] shrink-0" />
            <span>Estúdio Estético da Página Inicial</span>
          </h3>
          <p className="text-xs text-[#a89b85] mt-1">
            Ajuste a transparência sobre os vídeos, tamanho, cores, degradês e efeitos dos títulos visualizando a miniatura em tempo real ao lado.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleResetAesthetics}
            className="px-3.5 py-2 rounded-[3px] bg-[#1a1521] hover:bg-[#241e2e] border border-[#c8a252]/30 text-[#dfd4be] text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw size={13} />
            <span>Restaurar Padrão</span>
          </button>

          <button
            type="button"
            onClick={handleSaveClick}
            disabled={saving}
            className="ld-forged-cta px-5 py-2 text-xs flex items-center gap-2 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save size={14} />
            <span>{saving ? 'Salvando...' : 'Salvar Aparência'}</span>
          </button>
        </div>
      </div>

      {savedNotice && (
        <div className="px-4 py-2.5 rounded-[3px] bg-[#132920] border border-[#2d7a58] text-[#a7f3d0] text-xs font-semibold flex items-center gap-2">
          <Check size={14} className="text-[#34d399] shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* 2-Column Studio Workspace: Controls Menu (Left) + Live Miniature Preview (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: Categorized Controls Menu */}
        <div className="xl:col-span-6 bg-[#120f17] border border-[#c8a252]/30 rounded-[4px] overflow-hidden">
          {/* Category Menu Bar */}
          <div className="p-2.5 bg-[#0c0910] border-b border-[#c8a252]/20 flex items-center gap-1 overflow-x-auto no-scrollbar">
            {menuTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-2 rounded-[3px] text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#2a1f14] text-[#f5dc93] border border-[#c8a252]/65'
                      : 'text-[#a89b85] hover:text-[#f0e5d1] hover:bg-[#17131e] border border-transparent'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Active Tab Controls */}
          <div className="p-5 space-y-5 max-h-[68vh] overflow-y-auto custom-scrollbar">
            {/* ==================== TAB 1: VÍDEO & SOBREPOSIÇÃO ESCURA ==================== */}
            {activeTab === 'video_overlay' && (
              <div className="space-y-5">
                <div className="pb-3 border-b border-[#c8a252]/15">
                  <h4 className="font-cinzel text-sm font-bold text-[#e8c367]">
                    Sobreposição Escura &amp; Vídeo de Fundo
                  </h4>
                  <p className="text-xs text-[#9b8e78] mt-0.5">
                    Controle o quanto o véu escuro cobre os vídeos do Hero e ajuste brilho, contraste e enquadramento.
                  </p>
                </div>

                {/* Primary requested control: Dark overlay transparency */}
                <RangeControl
                  label="Transparência da Sobreposição Escura"
                  value={aesthetics.videoOverlayOpacity}
                  min={0}
                  max={95}
                  step={1}
                  unit="%"
                  helper="0% deixa o vídeo totalmente limpo sem escurecer; valores maiores aumentam a leitura dos textos."
                  onChange={(val) => patchSettings({ videoOverlayOpacity: val })}
                />

                <RangeControl
                  label="Visibilidade (Opacidade) do Vídeo"
                  value={aesthetics.videoOpacity}
                  min={10}
                  max={100}
                  step={1}
                  unit="%"
                  helper="Aumente para 80%–100% se quiser o vídeo bem vivo e brilhante."
                  onChange={(val) => patchSettings({ videoOpacity: val })}
                />

                <RangeControl
                  label="Intensidade do Degradê Inferior (Fusão com o Fundo)"
                  value={aesthetics.videoBottomFadeOpacity}
                  min={0}
                  max={100}
                  step={1}
                  unit="%"
                  onChange={(val) => patchSettings({ videoBottomFadeOpacity: val })}
                />

                <div className="pt-2 border-t border-[#c8a252]/15 space-y-3">
                  <label className="text-xs font-semibold text-[#dfd4be] block">
                    Estilo da Sobreposição
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {OVERLAY_STYLE_OPTIONS.map((opt) => {
                      const active = aesthetics.videoOverlayStyle === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            patchSettings({ videoOverlayStyle: opt.value as VideoOverlayStyle })
                          }
                          className={`p-2.5 rounded-[3px] border text-left transition cursor-pointer ${
                            active
                              ? 'bg-[#261d13] border-[#e8c367] text-[#f5ecda]'
                              : 'bg-[#0b090f] border-[#c8a252]/20 text-[#b4a792] hover:border-[#c8a252]/50'
                          }`}
                        >
                          <div className="text-xs font-bold">{opt.label}</div>
                          <div className="text-[11px] text-[#9b8e78] mt-0.5 leading-snug">
                            {opt.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2 border-t border-[#c8a252]/15 space-y-2.5">
                  <label className="text-xs font-semibold text-[#dfd4be] block">
                    Cor da Sobreposição (Tonalidade)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="color"
                      value={aesthetics.videoOverlayColor}
                      onChange={(e) => patchSettings({ videoOverlayColor: e.target.value })}
                      className="w-9 h-9 rounded-[3px] cursor-pointer bg-[#09070d] border border-[#c8a252]/40"
                    />
                    {OVERLAY_COLOR_SWATCHES.map((sw) => (
                      <button
                        key={sw.hex}
                        type="button"
                        onClick={() => patchSettings({ videoOverlayColor: sw.hex })}
                        className={`px-2.5 py-1.5 rounded-[3px] border text-[11px] flex items-center gap-1.5 transition cursor-pointer ${
                          aesthetics.videoOverlayColor.toLowerCase() === sw.hex.toLowerCase()
                            ? 'bg-[#261d13] border-[#e8c367] text-[#f5ecda]'
                            : 'bg-[#0b090f] border-[#c8a252]/20 text-[#b4a792] hover:border-[#c8a252]/45'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-[2px] border border-white/25 inline-block shrink-0"
                          style={{ backgroundColor: sw.hex }}
                        />
                        <span>{sw.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-[#c8a252]/15 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <RangeControl
                    label="Desfoque (Blur) do Vídeo"
                    value={aesthetics.videoBlur}
                    min={0}
                    max={12}
                    step={0.5}
                    unit="px"
                    onChange={(val) => patchSettings({ videoBlur: val })}
                  />
                  <RangeControl
                    label="Brilho do Vídeo"
                    value={aesthetics.videoBrightness}
                    min={40}
                    max={150}
                    step={2}
                    unit="%"
                    onChange={(val) => patchSettings({ videoBrightness: val })}
                  />
                  <RangeControl
                    label="Contraste do Vídeo"
                    value={aesthetics.videoContrast}
                    min={70}
                    max={150}
                    step={2}
                    unit="%"
                    onChange={(val) => patchSettings({ videoContrast: val })}
                  />
                  <RangeControl
                    label="Saturação de Cores"
                    value={aesthetics.videoSaturation}
                    min={0}
                    max={180}
                    step={5}
                    unit="%"
                    onChange={(val) => patchSettings({ videoSaturation: val })}
                  />
                </div>

                <div className="pt-2 border-t border-[#c8a252]/15 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#dfd4be] block">
                      Altura da Faixa do Vídeo (Hero)
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'compact', label: 'Compacto' },
                          { id: 'normal', label: 'Padrão' },
                          { id: 'tall', label: 'Cinema' }
                        ] as { id: HeroHeightPreset; label: string }[]
                      ).map((h) => (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => patchSettings({ heroHeight: h.id })}
                          className={`py-2 px-2 rounded-[3px] border text-xs font-semibold transition cursor-pointer ${
                            aesthetics.heroHeight === h.id
                              ? 'bg-[#261d13] border-[#e8c367] text-[#f5dc93]'
                              : 'bg-[#0b090f] border-[#c8a252]/20 text-[#a89b85] hover:text-white'
                          }`}
                        >
                          {h.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#dfd4be] block">
                      Alinhamento dos Textos
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'left', label: 'Esq.', icon: <AlignLeft size={13} /> },
                          { id: 'center', label: 'Centro', icon: <AlignCenter size={13} /> },
                          { id: 'right', label: 'Dir.', icon: <AlignRight size={13} /> }
                        ] as { id: HeroAlign; label: string; icon: React.ReactNode }[]
                      ).map((al) => (
                        <button
                          key={al.id}
                          type="button"
                          onClick={() => patchSettings({ heroAlign: al.id })}
                          className={`py-2 px-2 rounded-[3px] border text-xs font-semibold flex items-center justify-center gap-1 transition cursor-pointer ${
                            aesthetics.heroAlign === al.id
                              ? 'bg-[#261d13] border-[#e8c367] text-[#f5dc93]'
                              : 'bg-[#0b090f] border-[#c8a252]/20 text-[#a89b85] hover:text-white'
                          }`}
                        >
                          {al.icon}
                          <span>{al.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <RangeControl
                  label="Deslocamento Vertical do Bloco de Títulos"
                  value={aesthetics.heroVerticalOffset}
                  min={-60}
                  max={60}
                  step={2}
                  unit="px"
                  onChange={(val) => patchSettings({ heroVerticalOffset: val })}
                />

                {/* Shortcut to Videos Manager */}
                <div className="pt-3 border-t border-[#c8a252]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-[#a89b85]">
                    <span className="font-semibold text-[#f0e5d1] block">
                      Gerenciar arquivos de vídeo do fundo
                    </span>
                    {availableVideos.length} vídeo(s) ativo(s) disponível(is) na rotação.
                  </div>
                  <button
                    type="button"
                    onClick={onOpenVideosTab}
                    className="px-3.5 py-2 rounded-[3px] bg-[#1a1521] hover:bg-[#261e30] border border-[#c8a252]/40 text-[#e8c367] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Film size={14} />
                    <span>Central de Vídeos</span>
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}

            {/* ==================== TAB 2: TÍTULO PRINCIPAL ==================== */}
            {activeTab === 'main_title' && (
              <div className="space-y-5">
                <div className="pb-3 border-b border-[#c8a252]/15">
                  <h4 className="font-cinzel text-sm font-bold text-[#e8c367]">
                    Título Principal (Hero)
                  </h4>
                  <p className="text-xs text-[#9b8e78] mt-0.5">
                    Personalize texto, fonte, tamanhos, cores ou degradê, contorno e animação visual.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#dfd4be] block">
                    Texto do Título Principal
                  </label>
                  <input
                    type="text"
                    value={homeSettings.title || ''}
                    onChange={(e) => patchSettings({ title: e.target.value })}
                    placeholder="LIGHT DARK"
                    className="w-full bg-[#09070d] border border-[#c8a252]/30 rounded-[3px] px-3 py-2 text-sm text-[#f5ecda] outline-none focus:border-[#e8c367]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#dfd4be] block">
                      Fonte do Título
                    </label>
                    <select
                      value={aesthetics.titleFont}
                      onChange={(e) =>
                        patchSettings({ titleFont: e.target.value as TitleFontFamily })
                      }
                      className="w-full bg-[#09070d] border border-[#c8a252]/30 rounded-[3px] px-3 py-2 text-xs text-[#f5ecda] outline-none focus:border-[#e8c367]"
                    >
                      {TITLE_FONT_OPTIONS.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#dfd4be] block">
                      Formato das Letras
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'none', label: 'Normal' },
                          { id: 'uppercase', label: 'MAIÚSC.' },
                          { id: 'capitalize', label: 'Iniciais' }
                        ] as { id: TitleTransform; label: string }[]
                      ).map((tr) => (
                        <button
                          key={tr.id}
                          type="button"
                          onClick={() => patchSettings({ titleTransform: tr.id })}
                          className={`py-2 px-1.5 rounded-[3px] border text-[11px] font-semibold transition cursor-pointer ${
                            aesthetics.titleTransform === tr.id
                              ? 'bg-[#261d13] border-[#e8c367] text-[#f5dc93]'
                              : 'bg-[#0b090f] border-[#c8a252]/20 text-[#a89b85] hover:text-white'
                          }`}
                        >
                          {tr.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Size & Typography Sliders */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#c8a252]/15">
                  <RangeControl
                    label="Tamanho no Computador"
                    value={aesthetics.titleSizeDesktop}
                    min={36}
                    max={136}
                    step={2}
                    unit="px"
                    onChange={(val) => patchSettings({ titleSizeDesktop: val })}
                  />
                  <RangeControl
                    label="Tamanho no Celular"
                    value={aesthetics.titleSizeMobile}
                    min={24}
                    max={72}
                    step={1}
                    unit="px"
                    onChange={(val) => patchSettings({ titleSizeMobile: val })}
                  />
                  <RangeControl
                    label="Espaçamento entre Letras"
                    value={aesthetics.titleLetterSpacing}
                    min={-4}
                    max={20}
                    step={0.5}
                    unit="px"
                    onChange={(val) => patchSettings({ titleLetterSpacing: val })}
                  />
                  <RangeControl
                    label="Peso / Espessura da Fonte"
                    value={aesthetics.titleWeight}
                    min={500}
                    max={900}
                    step={100}
                    onChange={(val) => patchSettings({ titleWeight: val })}
                  />
                </div>

                {/* Color vs Gradient */}
                <div className="pt-2 border-t border-[#c8a252]/15 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#dfd4be]">
                      Preenchimento de Cor
                    </span>
                    <div className="flex items-center gap-1 p-0.5 bg-[#09070d] border border-[#c8a252]/25 rounded-[3px]">
                      <button
                        type="button"
                        onClick={() => patchSettings({ titleUseGradient: false })}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-[2px] transition cursor-pointer ${
                          !aesthetics.titleUseGradient
                            ? 'bg-[#261d13] text-[#f5dc93]'
                            : 'text-[#9b8e78] hover:text-white'
                        }`}
                      >
                        Cor Sólida
                      </button>
                      <button
                        type="button"
                        onClick={() => patchSettings({ titleUseGradient: true })}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-[2px] transition cursor-pointer ${
                          aesthetics.titleUseGradient
                            ? 'bg-[#261d13] text-[#f5dc93]'
                            : 'text-[#9b8e78] hover:text-white'
                        }`}
                      >
                        Degradê
                      </button>
                    </div>
                  </div>

                  <ColorSwatchPicker
                    label={aesthetics.titleUseGradient ? 'Cor Inicial do Degradê' : 'Cor do Título'}
                    value={homeSettings.primaryColor || '#e8c367'}
                    onChange={(hex) => patchSettings({ primaryColor: hex })}
                  />

                  {aesthetics.titleUseGradient && (
                    <div className="space-y-3 pl-3 border-l border-[#c8a252]/30">
                      <ColorSwatchPicker
                        label="Cor Final do Degradê"
                        value={aesthetics.titleGradientEndColor}
                        onChange={(hex) => patchSettings({ titleGradientEndColor: hex })}
                      />
                      <RangeControl
                        label="Ângulo do Degradê"
                        value={aesthetics.titleGradientAngle}
                        min={0}
                        max={360}
                        step={15}
                        unit="°"
                        onChange={(val) => patchSettings({ titleGradientAngle: val })}
                      />
                    </div>
                  )}
                </div>

                {/* Glow, Shadow & Stroke */}
                <div className="pt-2 border-t border-[#c8a252]/15 space-y-4">
                  <ColorSwatchPicker
                    label="Cor do Brilho / Aura"
                    value={homeSettings.titleShadowColor || '#c8a252'}
                    onChange={(hex) => patchSettings({ titleShadowColor: hex })}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <RangeControl
                      label="Intensidade do Brilho"
                      value={Number(homeSettings.titleShadowIntensity ?? 20)}
                      min={0}
                      max={100}
                      step={1}
                      unit="px"
                      onChange={(val) => patchSettings({ titleShadowIntensity: val })}
                    />
                    <RangeControl
                      label="Sombra Escura de Contraste"
                      value={aesthetics.titleDropShadowDepth}
                      min={0}
                      max={100}
                      step={5}
                      unit="%"
                      onChange={(val) => patchSettings({ titleDropShadowDepth: val })}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                    <RangeControl
                      label="Espessura do Contorno (Stroke)"
                      value={aesthetics.titleStrokeWidth}
                      min={0}
                      max={4}
                      step={0.5}
                      unit="px"
                      onChange={(val) => patchSettings({ titleStrokeWidth: val })}
                    />
                    {aesthetics.titleStrokeWidth > 0 && (
                      <ColorSwatchPicker
                        label="Cor do Contorno"
                        value={aesthetics.titleStrokeColor}
                        swatches={['#09070d', '#000000', '#3d2a12', '#c8a252', '#ffffff', '#6b1419']}
                        onChange={(hex) => patchSettings({ titleStrokeColor: hex })}
                      />
                    )}
                  </div>
                </div>

                {/* Animated Title Effects */}
                <div className="pt-2 border-t border-[#c8a252]/15 space-y-2.5">
                  <label className="text-xs font-semibold text-[#dfd4be] block">
                    Efeito Animado do Título
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {TITLE_EFFECT_OPTIONS.map((fx) => {
                      const active = (homeSettings.titleEffect || 'none') === fx.value;
                      return (
                        <button
                          key={fx.value}
                          type="button"
                          onClick={() => patchSettings({ titleEffect: fx.value })}
                          className={`p-2.5 rounded-[3px] border text-left transition cursor-pointer ${
                            active
                              ? 'bg-[#261d13] border-[#e8c367] text-[#f5dc93]'
                              : 'bg-[#0b090f] border-[#c8a252]/20 text-[#b4a792] hover:border-[#c8a252]/50'
                          }`}
                        >
                          <div className="text-xs font-bold">{fx.label}</div>
                          <div className="text-[11px] text-[#9b8e78] mt-0.5">{fx.hint}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* ==================== TAB 3: SUBTÍTULO SUPERIOR & TEXTO LATERAL ==================== */}
            {activeTab === 'sub_side' && (
              <div className="space-y-6">
                {/* Top Subtitle */}
                <div className="space-y-4">
                  <div className="pb-2.5 border-b border-[#c8a252]/15">
                    <h4 className="font-cinzel text-sm font-bold text-[#e8c367]">
                      Subtítulo Superior (Acima do Título)
                    </h4>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#dfd4be] block">
                      Texto do Subtítulo Superior
                    </label>
                    <input
                      type="text"
                      value={homeSettings.topSubtitle || ''}
                      onChange={(e) => patchSettings({ topSubtitle: e.target.value })}
                      placeholder="Ex: CARD GAME ESTRATÉGICO"
                      className="w-full bg-[#09070d] border border-[#c8a252]/30 rounded-[3px] px-3 py-2 text-xs text-[#f5ecda] outline-none focus:border-[#e8c367]"
                    />
                  </div>

                  <ColorSwatchPicker
                    label="Cor do Subtítulo Superior"
                    value={resolvedTopSubColor}
                    onChange={(hex) => patchSettings({ topSubtitleColor: hex })}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <RangeControl
                      label="Tamanho do Subtítulo"
                      value={aesthetics.topSubtitleSize}
                      min={9}
                      max={24}
                      step={1}
                      unit="px"
                      onChange={(val) => patchSettings({ topSubtitleSize: val })}
                    />
                    <RangeControl
                      label="Espaçamento entre Letras"
                      value={aesthetics.topSubtitleTracking}
                      min={0}
                      max={14}
                      step={0.5}
                      unit="px"
                      onChange={(val) => patchSettings({ topSubtitleTracking: val })}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                    <label className="flex items-center gap-2 text-xs font-semibold text-[#dfd4be] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={aesthetics.topSubtitleShowLines}
                        onChange={(e) =>
                          patchSettings({ topSubtitleShowLines: e.target.checked })
                        }
                        className="w-4 h-4 accent-[#c8a252] cursor-pointer"
                      />
                      <span>Exibir linhas decorativas laterais</span>
                    </label>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#dfd4be] block">
                        Efeito do Subtítulo
                      </label>
                      <select
                        value={aesthetics.topSubtitleEffect}
                        onChange={(e) =>
                          patchSettings({
                            topSubtitleEffect: e.target.value as SubtitleEffect
                          })
                        }
                        className="w-full bg-[#09070d] border border-[#c8a252]/30 rounded-[3px] px-2.5 py-1.5 text-xs text-[#f5ecda] outline-none"
                      >
                        <option value="none">Nenhum</option>
                        <option value="gold_shimmer">Brilho Metálico</option>
                        <option value="neon_breathe">Respiração Luminosa</option>
                        <option value="pulse">Pulso Suave</option>
                      </select>
                    </div>
                  </div>

                  {aesthetics.topSubtitleShowLines && (
                    <ColorSwatchPicker
                      label="Cor das Linhas Decorativas"
                      value={aesthetics.topSubtitleLineColor}
                      onChange={(hex) => patchSettings({ topSubtitleLineColor: hex })}
                    />
                  )}
                </div>

                {/* Side Text */}
                <div className="pt-4 border-t border-[#c8a252]/25 space-y-4">
                  <div className="pb-2 border-b border-[#c8a252]/15">
                    <h4 className="font-cinzel text-sm font-bold text-[#e8c367]">
                      Texto Lateral / Destaque (Ex: 16/06, Temporada, Edição)
                    </h4>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#dfd4be] block">
                      Texto Lateral
                    </label>
                    <input
                      type="text"
                      value={homeSettings.sideText || ''}
                      onChange={(e) => patchSettings({ sideText: e.target.value })}
                      placeholder="Ex: 16/06 ou Edição 2026"
                      className="w-full bg-[#09070d] border border-[#c8a252]/30 rounded-[3px] px-3 py-2 text-xs text-[#f5ecda] outline-none focus:border-[#e8c367]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#dfd4be] block">
                      Posição em Relação ao Título
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'inline', label: 'Ao Lado' },
                          { id: 'below', label: 'Abaixo' },
                          { id: 'above', label: 'Acima' }
                        ] as { id: SideTextPosition; label: string }[]
                      ).map((pos) => (
                        <button
                          key={pos.id}
                          type="button"
                          onClick={() => patchSettings({ sideTextPosition: pos.id })}
                          className={`py-2 px-2 rounded-[3px] border text-xs font-semibold transition cursor-pointer ${
                            aesthetics.sideTextPosition === pos.id
                              ? 'bg-[#261d13] border-[#e8c367] text-[#f5dc93]'
                              : 'bg-[#0b090f] border-[#c8a252]/20 text-[#a89b85] hover:text-white'
                          }`}
                        >
                          {pos.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <RangeControl
                      label="Tamanho no Computador"
                      value={aesthetics.sideTextSizeDesktop}
                      min={16}
                      max={96}
                      step={2}
                      unit="px"
                      onChange={(val) => patchSettings({ sideTextSizeDesktop: val })}
                    />
                    <RangeControl
                      label="Tamanho no Celular"
                      value={aesthetics.sideTextSizeMobile}
                      min={14}
                      max={52}
                      step={1}
                      unit="px"
                      onChange={(val) => patchSettings({ sideTextSizeMobile: val })}
                    />
                  </div>

                  <ColorSwatchPicker
                    label="Cor do Texto Lateral"
                    value={homeSettings.sideTextColor || '#f3ead8'}
                    onChange={(hex) => patchSettings({ sideTextColor: hex })}
                  />

                  <ColorSwatchPicker
                    label="Cor do Brilho do Texto Lateral"
                    value={homeSettings.sideTextShadowColor || '#c8a252'}
                    onChange={(hex) => patchSettings({ sideTextShadowColor: hex })}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <RangeControl
                      label="Intensidade do Brilho"
                      value={Number(homeSettings.sideTextShadowIntensity ?? 12)}
                      min={0}
                      max={100}
                      step={1}
                      unit="px"
                      onChange={(val) => patchSettings({ sideTextShadowIntensity: val })}
                    />
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#dfd4be] block">
                        Efeito do Texto Lateral
                      </label>
                      <select
                        value={homeSettings.sideTextEffect || 'none'}
                        onChange={(e) => patchSettings({ sideTextEffect: e.target.value })}
                        className="w-full bg-[#09070d] border border-[#c8a252]/30 rounded-[3px] px-2.5 py-2 text-xs text-[#f5ecda] outline-none"
                      >
                        {SIDE_TEXT_EFFECT_OPTIONS.map((fx) => (
                          <option key={fx.value} value={fx.value}>
                            {fx.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== TAB 4: SINOPSE & TÍTULOS DAS SEÇÕES ==================== */}
            {activeTab === 'synopsis_sections' && (
              <div className="space-y-6">
                <div className="space-y-4">
                  <div className="pb-2.5 border-b border-[#c8a252]/15">
                    <h4 className="font-cinzel text-sm font-bold text-[#e8c367]">
                      Sinopse (Texto Abaixo do Título)
                    </h4>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#dfd4be] block">
                      Texto da Sinopse
                    </label>
                    <textarea
                      value={homeSettings.synopsis || ''}
                      onChange={(e) => patchSettings({ synopsis: e.target.value })}
                      rows={3}
                      className="w-full bg-[#09070d] border border-[#c8a252]/30 rounded-[3px] p-3 text-xs text-[#f5ecda] outline-none focus:border-[#e8c367] resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#dfd4be] block">
                        Fonte da Sinopse
                      </label>
                      <select
                        value={aesthetics.synopsisFont}
                        onChange={(e) =>
                          patchSettings({ synopsisFont: e.target.value as SynopsisFontFamily })
                        }
                        className="w-full bg-[#09070d] border border-[#c8a252]/30 rounded-[3px] px-3 py-2 text-xs text-[#f5ecda] outline-none"
                      >
                        <option value="lore">Lora (Editorial Clássica)</option>
                        <option value="cinzel">Cinzel (Medieval)</option>
                        <option value="sans">Sans Moderna (Limpa)</option>
                      </select>
                    </div>

                    <RangeControl
                      label="Tamanho da Sinopse"
                      value={aesthetics.synopsisSize}
                      min={13}
                      max={28}
                      step={1}
                      unit="px"
                      onChange={(val) => patchSettings({ synopsisSize: val })}
                    />
                  </div>

                  <ColorSwatchPicker
                    label="Cor do Texto da Sinopse"
                    value={aesthetics.synopsisColor}
                    swatches={['#e6decb', '#ffffff', '#f5dc93', '#cbd5e1', '#fbcfe8', '#fde68a']}
                    onChange={(hex) => patchSettings({ synopsisColor: hex })}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <RangeControl
                      label="Largura Máxima do Parágrafo"
                      value={aesthetics.synopsisMaxWidth}
                      min={420}
                      max={960}
                      step={16}
                      unit="px"
                      onChange={(val) => patchSettings({ synopsisMaxWidth: val })}
                    />
                    <RangeControl
                      label="Fundo Escuro Atrás da Sinopse"
                      value={aesthetics.synopsisBackdropOpacity}
                      min={0}
                      max={85}
                      step={5}
                      unit="%"
                      helper="Ajuda a manter leitura perfeita quando o vídeo está bem claro."
                      onChange={(val) => patchSettings({ synopsisBackdropOpacity: val })}
                    />
                  </div>
                </div>

                {/* Section Titles on the Home Page */}
                <div className="pt-4 border-t border-[#c8a252]/25 space-y-4">
                  <div className="pb-2 border-b border-[#c8a252]/15">
                    <h4 className="font-cinzel text-sm font-bold text-[#e8c367]">
                      Títulos das Seções da Página Inicial
                    </h4>
                    <p className="text-xs text-[#9b8e78] mt-0.5">
                      Personaliza títulos como &ldquo;Sobre Light Dark&rdquo; e &ldquo;Tipos de Cartas&rdquo; na página inicial.
                    </p>
                  </div>

                  <ColorSwatchPicker
                    label="Cor dos Títulos das Seções"
                    value={aesthetics.sectionTitleColor}
                    onChange={(hex) => patchSettings({ sectionTitleColor: hex })}
                  />

                  <ColorSwatchPicker
                    label="Cor dos Subtítulos e Ornamentos"
                    value={aesthetics.sectionAccentColor}
                    onChange={(hex) => patchSettings({ sectionAccentColor: hex })}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <RangeControl
                      label="Escala de Tamanho dos Títulos"
                      value={aesthetics.sectionTitleScale}
                      min={80}
                      max={140}
                      step={5}
                      unit="%"
                      onChange={(val) => patchSettings({ sectionTitleScale: val })}
                    />

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#dfd4be] block">
                        Efeito nos Títulos das Seções
                      </label>
                      <select
                        value={aesthetics.sectionTitleEffect}
                        onChange={(e) =>
                          patchSettings({
                            sectionTitleEffect: e.target.value as SectionTitleEffect
                          })
                        }
                        className="w-full bg-[#09070d] border border-[#c8a252]/30 rounded-[3px] px-2.5 py-2 text-xs text-[#f5ecda] outline-none"
                      >
                        <option value="none">Nenhum (Limpo)</option>
                        <option value="glow">Brilho Suave Fixo</option>
                        <option value="gold_shimmer">Brilho Metálico</option>
                        <option value="neon_breathe">Respiração Luminosa</option>
                        <option value="ember_glow">Brasa Ardente</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== TAB 5: PRESETS PRONTOS ==================== */}
            {activeTab === 'presets' && (
              <div className="space-y-4">
                <div className="pb-2.5 border-b border-[#c8a252]/15">
                  <h4 className="font-cinzel text-sm font-bold text-[#e8c367]">
                    Estilos Prontos em 1 Clique
                  </h4>
                  <p className="text-xs text-[#9b8e78] mt-0.5">
                    Aplique uma base estética completa na miniatura e depois ajuste qualquer detalhe fino nas outras abas.
                  </p>
                </div>

                <div className="space-y-2.5">
                  {HOME_AESTHETIC_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => patchSettings(preset.patch)}
                      className="w-full p-3.5 rounded-[3px] bg-[#0c0910] hover:bg-[#191420] border border-[#c8a252]/25 hover:border-[#e8c367]/75 text-left transition flex items-center justify-between gap-4 cursor-pointer group"
                    >
                      <div className="min-w-0">
                        <div className="font-cinzel text-sm font-bold text-[#f5ecda] group-hover:text-[#e8c367] transition-colors">
                          {preset.name}
                        </div>
                        <p className="text-xs text-[#9b8e78] mt-0.5 leading-snug">
                          {preset.subtitle}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {preset.swatches.map((hex, i) => (
                          <span
                            key={i}
                            className="w-5 h-5 rounded-[2px] border border-white/25"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Sticky Live Miniature Preview */}
        <div className="xl:col-span-6 xl:sticky xl:top-2 space-y-3">
          <div className="bg-[#120f17] border border-[#c8a252]/35 rounded-[4px] overflow-hidden">
            {/* Miniature Header Controls */}
            <div className="px-4 py-2.5 bg-[#0c0910] border-b border-[#c8a252]/20 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Eye size={14} className="text-[#e8c367]" />
                <span className="font-cinzel text-xs font-bold uppercase tracking-wider text-[#f5ecda]">
                  Miniatura ao Vivo
                </span>
              </div>

              <div className="flex items-center gap-2">
                {/* Desktop / Mobile Switcher */}
                <div className="flex items-center gap-0.5 p-0.5 bg-[#16121d] border border-[#c8a252]/25 rounded-[3px]">
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('desktop')}
                    className={`px-2 py-1 rounded-[2px] text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer ${
                      previewViewport === 'desktop'
                        ? 'bg-[#2a1f14] text-[#f5dc93]'
                        : 'text-[#9b8e78] hover:text-white'
                    }`}
                  >
                    <Monitor size={12} />
                    <span>Desktop</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('mobile')}
                    className={`px-2 py-1 rounded-[2px] text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer ${
                      previewViewport === 'mobile'
                        ? 'bg-[#2a1f14] text-[#f5dc93]'
                        : 'text-[#9b8e78] hover:text-white'
                    }`}
                  >
                    <Smartphone size={12} />
                    <span>Celular</span>
                  </button>
                </div>

                {/* Toggle FX in Preview */}
                <button
                  type="button"
                  onClick={() => setPreviewEffectsOn((prev) => !prev)}
                  className={`px-2.5 py-1 rounded-[3px] border text-[11px] font-semibold transition cursor-pointer ${
                    previewEffectsOn
                      ? 'bg-[#261d13] border-[#c8a252]/60 text-[#f5dc93]'
                      : 'bg-[#15111c] border-[#c8a252]/20 text-[#8a7d68]'
                  }`}
                  title="Alternar efeitos animados na miniatura"
                >
                  FX {previewEffectsOn ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            {/* Preview Stage Frame */}
            <div className="p-4 bg-[#07060a] flex flex-col items-center">
              <div
                className={`w-full transition-all duration-200 border border-[#c8a252]/30 rounded-[3px] overflow-hidden bg-[#0b090e] shadow-2xl ${
                  isMobilePreview ? 'max-w-[300px]' : 'w-full'
                }`}
              >
                {/* Live Hero Miniature */}
                <div
                  className="relative w-full overflow-hidden flex items-center"
                  style={{ minHeight: previewMinHeight }}
                >
                  {/* Simulated Mini Navbar Strip */}
                  <div className="absolute top-0 left-0 right-0 z-30 px-3 py-2 bg-gradient-to-b from-[#0b090e]/90 to-transparent flex items-center justify-between border-b border-[#c8a252]/15 pointer-events-none">
                    <div className="flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 rounded-[2px] bg-gradient-to-br from-[#e8c367] to-[#8c641c] inline-block" />
                      <span className="font-cinzel text-[9px] font-bold tracking-widest text-[#e8c367]">
                        LIGHT DARK
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[8px] font-cinzel uppercase tracking-wider text-[#cfc3ab]/80">
                      <span>Mercado</span>
                      <span>Catálogo</span>
                      {!isMobilePreview && <span>Lore</span>}
                    </div>
                  </div>

                  {/* Background Video Layer */}
                  <div className="absolute inset-0 z-0 bg-[#0b090e] overflow-hidden">
                    {activePreviewVideo?.url ? (
                      <video
                        key={activePreviewVideo.url}
                        ref={previewVideoRef}
                        src={activePreviewVideo.url}
                        autoPlay
                        muted
                        loop
                        playsInline
                        preload="metadata"
                        controlsList="nodownload noplaybackrate"
                        disablePictureInPicture
                        disableRemotePlayback
                        draggable={false}
                        onContextMenu={(e) => e.preventDefault()}
                        className="w-full h-full object-cover pointer-events-none"
                        style={{
                          opacity: aesthetics.videoOpacity / 100,
                          filter: videoFilterCss,
                          objectPosition:
                            !activePreviewVideo.position ||
                            activePreviewVideo.position === 'center'
                              ? 'center top'
                              : activePreviewVideo.position
                        }}
                      />
                    ) : (
                      <div
                        className="w-full h-full"
                        style={{
                          opacity: aesthetics.videoOpacity / 100,
                          filter: videoFilterCss,
                          background:
                            'radial-gradient(circle at 30% 35%, #5b2c6f 0%, #2a173b 35%, #16101f 70%, #0b090e 100%)'
                        }}
                      />
                    )}

                    {/* Dark Overlay Layer (Controlled live by slider!) */}
                    <div
                      className="absolute inset-0 pointer-events-none transition-all duration-150"
                      style={{ background: overlayBg }}
                    />

                    {/* Bottom Fade Layer */}
                    <div
                      className="absolute bottom-0 left-0 right-0 h-24 pointer-events-none z-10 transition-all duration-150"
                      style={{ background: bottomFadeBg }}
                    />
                  </div>

                  {/* Hero Typography Layer */}
                  <div
                    className={`relative z-20 w-full px-5 pt-11 pb-8 flex flex-col ${alignTextClass}`}
                    style={{
                      transform: `translateY(${Math.round(
                        aesthetics.heroVerticalOffset * scaleMultiplier
                      )}px)`
                    }}
                  >
                    {previewTopSub && (
                      <div
                        className={`inline-flex items-center gap-2 mb-2.5 ${alignJustifyClass}`}
                      >
                        {aesthetics.topSubtitleShowLines && (
                          <span
                            className="h-[1px] w-6 inline-block"
                            style={{
                              background: `linear-gradient(to right, transparent, ${hexToRgba(
                                aesthetics.topSubtitleLineColor,
                                0.85
                              )})`
                            }}
                          />
                        )}
                        <span
                          className={`font-cinzel font-bold uppercase ${subtitleEffectClass}`}
                          style={{
                            color: resolvedTopSubColor,
                            fontSize: `${Math.max(
                              7,
                              Math.round(aesthetics.topSubtitleSize * (isMobilePreview ? 0.78 : 0.72))
                            )}px`,
                            letterSpacing: `${(
                              aesthetics.topSubtitleTracking * (isMobilePreview ? 0.6 : 0.65)
                            ).toFixed(1)}px`,
                            ['--ld-glow-color' as any]: resolvedTopSubColor
                          }}
                        >
                          {previewTopSub}
                        </span>
                        {aesthetics.topSubtitleShowLines && (
                          <span
                            className="h-[1px] w-6 inline-block"
                            style={{
                              background: `linear-gradient(to left, transparent, ${hexToRgba(
                                aesthetics.topSubtitleLineColor,
                                0.85
                              )})`
                            }}
                          />
                        )}
                      </div>
                    )}

                    {/* Main Title + Side Text */}
                    <div
                      className={`flex ${
                        aesthetics.sideTextPosition === 'inline'
                          ? `flex-wrap items-baseline gap-x-2.5 gap-y-1 ${alignJustifyClass}`
                          : aesthetics.sideTextPosition === 'above'
                          ? `flex-col-reverse gap-1 ${alignTextClass}`
                          : `flex-col gap-1 ${alignTextClass}`
                      } mb-2.5 max-w-full`}
                    >
                      <div
                        className={`break-words ${titleEffectClass}`}
                        data-text={previewTitleText}
                        style={mainTitleStyle}
                      >
                        {previewTitleText}
                      </div>

                      {previewSideText && (
                        <span
                          className={`font-bold tracking-wider pointer-events-none ${sideTextEffectClass}`}
                          data-text={previewSideText}
                          style={sideTextStyle}
                        >
                          {previewSideText}
                        </span>
                      )}
                    </div>

                    {/* Synopsis */}
                    <p
                      className="leading-relaxed"
                      style={{
                        fontFamily: getSynopsisFontCss(aesthetics.synopsisFont),
                        color: aesthetics.synopsisColor,
                        fontSize: `${Math.max(
                          9,
                          Math.round(aesthetics.synopsisSize * (isMobilePreview ? 0.68 : 0.62))
                        )}px`,
                        maxWidth: `${Math.round(
                          aesthetics.synopsisMaxWidth * (isMobilePreview ? 0.42 : 0.65)
                        )}px`,
                        backgroundColor:
                          aesthetics.synopsisBackdropOpacity > 0
                            ? hexToRgba('#09070d', aesthetics.synopsisBackdropOpacity / 100)
                            : 'transparent',
                        padding:
                          aesthetics.synopsisBackdropOpacity > 0 ? '6px 10px' : '0px',
                        borderRadius: aesthetics.synopsisBackdropOpacity > 0 ? '3px' : '0px',
                        border:
                          aesthetics.synopsisBackdropOpacity > 0
                            ? `1px solid ${hexToRgba('#c8a252', 0.22)}`
                            : 'none',
                        textShadow: '0 2px 10px rgba(0, 0, 0, 0.92)'
                      }}
                    >
                      {previewSynopsis}
                    </p>
                  </div>
                </div>

                {/* Miniature Section Title Preview Strip */}
                <div className="px-4 py-4 bg-[#0d0a12] border-t border-[#c8a252]/20 text-center">
                  <span
                    className="block font-cinzel uppercase tracking-[0.26em] mb-1"
                    style={{
                      color: hexToRgba(aesthetics.sectionAccentColor, 0.9),
                      fontSize: '8px'
                    }}
                  >
                    Os Cinco Pilares do Grimório
                  </span>
                  <div
                    className={`font-cinzel font-black uppercase tracking-[0.09em] ${sectionEffectClass}`}
                    style={{
                      color: aesthetics.sectionTitleColor,
                      fontSize: `${Math.round(16 * (aesthetics.sectionTitleScale / 100))}px`,
                      filter:
                        previewEffectsOn && aesthetics.sectionTitleEffect === 'glow'
                          ? `drop-shadow(0 0 12px ${aesthetics.sectionAccentColor})`
                          : undefined,
                      ['--ld-glow-color' as any]: aesthetics.sectionAccentColor
                    }}
                  >
                    Tipos de Cartas
                  </div>
                  <div className="flex items-center justify-center gap-2 mt-2">
                    <div
                      className="w-10 h-[1px]"
                      style={{
                        background: `linear-gradient(to right, transparent, ${hexToRgba(
                          aesthetics.sectionAccentColor,
                          0.75
                        )})`
                      }}
                    />
                    <div
                      className="w-1.5 h-1.5 rotate-45 border"
                      style={{
                        borderColor: aesthetics.sectionAccentColor,
                        backgroundColor: '#6b1419'
                      }}
                    />
                    <div
                      className="w-10 h-[1px]"
                      style={{
                        background: `linear-gradient(to left, transparent, ${hexToRgba(
                          aesthetics.sectionAccentColor,
                          0.75
                        )})`
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Preview Video Switcher & Live Numeric Readout */}
              <div className="w-full mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9b8e78]">
                <div className="flex items-center gap-1.5 font-mono tabular-nums">
                  <span>Escuro {aesthetics.videoOverlayOpacity}%</span>
                  <span aria-hidden="true">·</span>
                  <span>Vídeo {aesthetics.videoOpacity}%</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Título{' '}
                    {isMobilePreview ? aesthetics.titleSizeMobile : aesthetics.titleSizeDesktop}px
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#e8c367]">{activeTitleEffectLabel}</span>
                </div>

                {availableVideos.length > 0 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handleTogglePreviewPlay}
                      className="p-1.5 rounded-[3px] bg-[#14101a] hover:bg-[#1f1928] border border-[#c8a252]/25 text-[#dfd4be] cursor-pointer"
                      title={previewVideoPlaying ? 'Pausar vídeo na prévia' : 'Reproduzir vídeo na prévia'}
                    >
                      {previewVideoPlaying ? <Pause size={12} /> : <Play size={12} />}
                    </button>
                    {availableVideos.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewVideoIndex(
                              (prev) => (prev - 1 + availableVideos.length) % availableVideos.length
                            )
                          }
                          className="p-1.5 rounded-[3px] bg-[#14101a] hover:bg-[#1f1928] border border-[#c8a252]/25 text-[#dfd4be] cursor-pointer"
                          title="Vídeo anterior na miniatura"
                        >
                          <ChevronLeft size={12} />
                        </button>
                        <span className="px-1.5 font-mono tabular-nums text-[10px] text-[#dfd4be]">
                          {(previewVideoIndex % availableVideos.length) + 1}/{availableVideos.length}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewVideoIndex((prev) => (prev + 1) % availableVideos.length)
                          }
                          className="p-1.5 rounded-[3px] bg-[#14101a] hover:bg-[#1f1928] border border-[#c8a252]/25 text-[#dfd4be] cursor-pointer"
                          title="Próximo vídeo na miniatura"
                        >
                          <ChevronRight size={12} />
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Quick Bottom Tip (clean inline prose) */}
          <div className="px-3.5 py-2.5 rounded-[3px] bg-[#0e0b13] border border-[#c8a252]/20 text-[11px] text-[#a89b85] flex items-center gap-2">
            <Sliders size={13} className="text-[#c8a252] shrink-0" />
            <span>
              As alterações aparecem instantaneamente na miniatura acima. Clique em{' '}
              <strong className="text-[#f5ecda]">Salvar Aparência</strong> para publicar para todos os visitantes.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
