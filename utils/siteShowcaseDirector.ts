import { BLAIR_TOUR_SLIDES, BlairTourSlide, BlairTourSettingsDoc } from '../components/BlairSiteTourModal';

export type DirectorEdition = 'full_real' | 'highlights' | 'blair_44';

export type DirectorTransitionStyle =
  | 'auto'
  | 'gold_slash'
  | 'obsidian_curtain'
  | 'arcane_flash'
  | 'radial_portal'
  | 'cinematic_fade';

export interface DirectorSceneItem {
  slide: BlairTourSlide;
  chapterLabel: string;
  transition: Exclude<DirectorTransitionStyle, 'auto'>;
  enabled: boolean;
}

const TRANSITION_ORDER: Array<Exclude<DirectorTransitionStyle, 'auto'>> = [
  'gold_slash',
  'obsidian_curtain',
  'arcane_flash',
  'radial_portal',
  'cinematic_fade'
];

// Telas reais do site na ordem exata da apresentação da Blair (sem passos redundantes de clique em botão quando o próximo já abre a tela real)
const FULL_REAL_SLIDE_IDS: string[] = [
  'step_01_welcome',
  'step_05_novidades',
  'step_06_card_types',
  'step_07_manual_modes',
  'step_08_manual_patch',
  'step_10_manual_cartas',
  'step_12_manual_arquetipos',
  'step_13_manual_campos',
  'step_14_manual_raridades',
  'step_15_manual_faq',
  'step_15b_manual_videos',
  'step_15c_btn_tutorial',
  'step_17_catalog_open',
  'step_18_catalog_card_detail',
  'step_20_lore_archivum',
  'step_21_lore_map3d',
  'step_22_lore_relations_quiz',
  'step_22b_lore_quiz',
  'step_22c_lore_music',
  'step_22d_lore_archives',
  'step_24_duelo_setup',
  'step_25_duelo_board',
  'step_26_btn_sorteio',
  'step_28_torneio_open',
  'step_30_deckbuilder_build',
  'step_31_deckbuilder_mulligan',
  'step_32_deckbuilder_neural',
  'step_33_deckbuilder_compare',
  'step_34_deckbuilder_stats',
  'step_36_populares_open',
  'step_38_mercado_open',
  'step_39_btn_conta'
];

// Versão mais curta (~1 min) passando pelas principais áreas reais do site
const HIGHLIGHTS_SLIDE_IDS: string[] = [
  'step_01_welcome',
  'step_05_novidades',
  'step_06_card_types',
  'step_13_manual_campos',
  'step_17_catalog_open',
  'step_18_catalog_card_detail',
  'step_21_lore_map3d',
  'step_22_lore_relations_quiz',
  'step_22b_lore_quiz',
  'step_25_duelo_board',
  'step_28_torneio_open',
  'step_30_deckbuilder_build',
  'step_32_deckbuilder_neural',
  'step_36_populares_open',
  'step_38_mercado_open',
  'step_39_btn_conta'
];

export const TRANSITION_LABELS: Record<DirectorTransitionStyle, string> = {
  auto: 'Automático (Varia entre os 5 Efeitos)',
  gold_slash: 'Corte Dourado Diagonal',
  obsidian_curtain: 'Cortina Real de Obsidiana',
  arcane_flash: 'Clarão Luz & Trevas',
  radial_portal: 'Portal Arcano Radial',
  cinematic_fade: 'Fade Cinematográfico'
};

export function getEditionSlides(edition: DirectorEdition): DirectorSceneItem[] {
  let chosen: BlairTourSlide[];

  if (edition === 'blair_44') {
    chosen = [...BLAIR_TOUR_SLIDES];
  } else {
    const idList = edition === 'highlights' ? HIGHLIGHTS_SLIDE_IDS : FULL_REAL_SLIDE_IDS;
    const byId = new Map(BLAIR_TOUR_SLIDES.map((s) => [s.id, s]));
    chosen = idList.map((id) => byId.get(id)).filter((s): s is BlairTourSlide => Boolean(s));
  }

  return chosen.map((slide, idx) => ({
    slide,
    chapterLabel: String(idx + 1).padStart(2, '0'),
    transition: TRANSITION_ORDER[idx % TRANSITION_ORDER.length],
    enabled: true
  }));
}

export function getSlideResolvedTitle(slide: BlairTourSlide, tourSettings: BlairTourSettingsDoc): string {
  return tourSettings.stepBlairCustomTitles?.[slide.id]?.trim() || slide.title;
}

export function getSlideResolvedSpeech(slide: BlairTourSlide, tourSettings: BlairTourSettingsDoc): string {
  return tourSettings.stepBlairCustomTexts?.[slide.id]?.trim() || slide.blairSpeech;
}

export function getSlideResolvedBlairPng(slide: BlairTourSlide, tourSettings: BlairTourSettingsDoc): string {
  return (
    tourSettings.stepBlairPngUrls?.[slide.id]?.trim() ||
    tourSettings.defaultBlairPngUrl?.trim() ||
    tourSettings.welcomePromptPngUrl?.trim() ||
    ''
  );
}

export function getSlideResolvedAudioUrl(slide: BlairTourSlide, tourSettings: BlairTourSettingsDoc): string {
  return tourSettings.stepBlairAudioUrls?.[slide.id]?.trim() || '';
}

/**
 * Motor leve de trilha sonora (Web Audio API) + suporte a arquivo MP3/WAV local do usuário.
 */
export class LiveShowcaseAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private customBuffer: AudioBuffer | null = null;
  private customSource: AudioBufferSourceNode | null = null;
  private synthTimer: number | null = null;
  private isPlaying = false;
  private chordStep = 0;
  private baseVolume = 0.24;

  private ensureContext() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.baseVolume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMuted(muted: boolean) {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.baseVolume, this.ctx.currentTime, 0.08);
    }
  }

  public setDucking(ducked: boolean) {
    if (this.masterGain && this.ctx) {
      const target = ducked ? this.baseVolume * 0.35 : this.baseVolume;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.15);
    }
  }

  public async loadCustomAudioFile(file: File): Promise<boolean> {
    this.ensureContext();
    if (!this.ctx) return false;
    try {
      const ab = await file.arrayBuffer();
      this.customBuffer = await this.ctx.decodeAudioData(ab);
      return true;
    } catch {
      this.customBuffer = null;
      return false;
    }
  }

  public clearCustomAudio() {
    this.stopCustomSource();
    this.customBuffer = null;
  }

  private stopCustomSource() {
    if (this.customSource) {
      try {
        this.customSource.stop();
        this.customSource.disconnect();
      } catch {
        // ignore
      }
      this.customSource = null;
    }
  }

  public start(useBuiltInSynth: boolean) {
    this.ensureContext();
    if (!this.ctx || !this.masterGain) return;
    this.stop();
    this.isPlaying = true;

    if (this.customBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.customBuffer;
      src.loop = true;
      src.connect(this.masterGain);
      src.start(0);
      this.customSource = src;
      return;
    }

    if (!useBuiltInSynth) return;

    const chords: number[][] = [
      [146.83, 220.0, 293.66, 349.23],
      [116.54, 174.61, 233.08, 293.66],
      [174.61, 220.0, 261.63, 349.23],
      [130.81, 196.0, 261.63, 329.63],
      [196.0, 233.08, 293.66, 392.0],
      [110.0, 164.81, 220.0, 277.18]
    ];

    const triggerBar = () => {
      if (!this.isPlaying || !this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      const chord = chords[this.chordStep % chords.length];
      this.chordStep += 1;

      chord.forEach((freq, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(900, now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(idx === 0 ? 0.14 : 0.07, now + 0.5);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 2.9);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 2.95);
      });

      chord.forEach((freq, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const t = now + idx * 0.34;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq * 2, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.exponentialRampToValueAtTime(0.045, t + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.95);
      });
    };

    triggerBar();
    this.synthTimer = window.setInterval(triggerBar, 2700);
  }

  public playTransitionSfx() {
    if (!this.isPlaying || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.24);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public stop() {
    this.isPlaying = false;
    this.stopCustomSource();
    if (this.synthTimer !== null) {
      window.clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
  }

  public dispose() {
    this.stop();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
