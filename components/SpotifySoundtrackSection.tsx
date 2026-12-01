import React, { useState, useEffect } from 'react';
import { Play, Pause, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react';

export interface FullMicroTrack {
  youtubeId: string;
  title: string;
  fullTitle: string;
  durationLabel: string;
}

const DEFAULT_VOLUME_PERCENT = 40; // 40%

// Todas as faixas completas oficiais de Salazar Dias (YouTube Music / Topic)
export const FULL_LIGHT_DARK_TRACKS: FullMicroTrack[] = [
  {
    youtubeId: 'OD4j3ot0l8U',
    title: 'The Dragon and Elf',
    fullTitle: 'The Dragon and Elf (Toca do Salazar) — Salazar Dias',
    durationLabel: '3:52'
  },
  {
    youtubeId: 'b_75bsZrbJk',
    title: 'The Blank Sheet',
    fullTitle: 'The Blank Sheet — Salazar Dias',
    durationLabel: '5:31'
  },
  {
    youtubeId: '7YRvEWN6h_8',
    title: 'My Moon',
    fullTitle: 'My Moon — Salazar Dias',
    durationLabel: '4:46'
  },
  {
    youtubeId: 'JmiLjKTZV64',
    title: 'Blood Soldier',
    fullTitle: 'Blood Soldier — Salazar Dias',
    durationLabel: '3:35'
  },
  {
    youtubeId: 'zhNRyugrM8A',
    title: 'Broken Doll',
    fullTitle: 'Broken Doll — Salazar Dias',
    durationLabel: '2:46'
  },
  {
    youtubeId: 'O50KYgW7bm0',
    title: 'Heir of Chaos',
    fullTitle: 'Heir of Chaos — Salazar Dias',
    durationLabel: '5:48'
  },
  {
    youtubeId: 'kZrh7MLjAvg',
    title: 'ACROSS THE MACROVERSE',
    fullTitle: 'ACROSS THE MACROVERSE — Salazar Dias',
    durationLabel: '4:50'
  },
  {
    youtubeId: 'oFDJASwEdgI',
    title: 'Shadows of Arkham',
    fullTitle: 'Shadows of Arkham (Toca do Salazar) — Salazar Dias',
    durationLabel: '4:50'
  },
  {
    youtubeId: 'drgKwlW7ME0',
    title: 'Last Drink',
    fullTitle: 'Last Drink — Salazar Dias',
    durationLabel: '4:55'
  },
  {
    youtubeId: 'aS-X3uLN2bo',
    title: 'Sacrifice',
    fullTitle: 'Sacrifice — Salazar Dias',
    durationLabel: '4:20'
  },
  {
    youtubeId: 'rN_nGWQHpMo',
    title: 'Fall of Macroverse',
    fullTitle: 'Fall of Macroverse — Salazar Dias',
    durationLabel: '5:20'
  },
  {
    youtubeId: 'UGBUoXlg5Qs',
    title: 'The Lady of Time',
    fullTitle: 'The Lady of Time (Toca do Salazar) — Salazar Dias',
    durationLabel: '4:32'
  },
  {
    youtubeId: 'gddLujQfsVE',
    title: 'Reverse Universe',
    fullTitle: 'Reverse Universe — Salazar Dias',
    durationLabel: '3:24'
  },
  {
    youtubeId: 'dCgDGlHDZ9o',
    title: 'For The Glory',
    fullTitle: 'For The Glory — Salazar Dias',
    durationLabel: '5:32'
  },
  {
    youtubeId: 'yoeXf9-W9IA',
    title: "The night's true light!",
    fullTitle: "The night's true light! — Salazar Dias",
    durationLabel: '4:31'
  },
  {
    youtubeId: 'OosH6HzKzX0',
    title: 'I Promisse',
    fullTitle: 'I Promisse — Salazar Dias',
    durationLabel: '5:18'
  },
  {
    youtubeId: 'n7bOOcFaPcc',
    title: 'I Dare You',
    fullTitle: 'I Dare You — Salazar Dias',
    durationLabel: '4:12'
  },
  {
    youtubeId: 'go5Gekjpe2c',
    title: 'Destino',
    fullTitle: 'Destino — Salazar Dias',
    durationLabel: '4:50'
  },
  {
    youtubeId: '5lUBZv6TQhs',
    title: 'The Chosen',
    fullTitle: 'The Chosen — Salazar Dias',
    durationLabel: '4:25'
  },
  {
    youtubeId: 'FcBWUaV5lH0',
    title: 'Madness is Clarity',
    fullTitle: 'Madness is Clarity — Salazar Dias',
    durationLabel: '4:05'
  },
  {
    youtubeId: 'y7xSgnIEkoo',
    title: 'My Lady',
    fullTitle: 'My Lady — Salazar Dias',
    durationLabel: '5:28'
  },
  {
    youtubeId: 'MZnW-9tzF_8',
    title: 'Never be like you.',
    fullTitle: 'Never be like you. — Salazar Dias',
    durationLabel: '6:32'
  }
];

declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady: () => void;
  }
}

interface MusicSnapshot {
  currentIndex: number;
  isPlaying: boolean;
  userPaused: boolean;
}

const LAST_OPENING_TRACK_STORAGE_KEY = 'ld_last_opening_track_id';

function buildShuffledTracks(source: FullMicroTrack[]): FullMicroTrack[] {
  const list = [...source];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  if (typeof window !== 'undefined' && list.length > 1) {
    try {
      const lastId = window.localStorage.getItem(LAST_OPENING_TRACK_STORAGE_KEY);
      if (lastId && list[0].youtubeId === lastId) {
        const swapIdx = 1 + Math.floor(Math.random() * (list.length - 1));
        [list[0], list[swapIdx]] = [list[swapIdx], list[0]];
      }
      window.localStorage.setItem(LAST_OPENING_TRACK_STORAGE_KEY, list[0].youtubeId);
    } catch {
      // ignore storage errors in restricted environments
    }
  }
  return list;
}

/**
 * SINGLETON Global YouTube Audio Engine
 * Garante que EXISTA APENAS UM ÚNICO player de áudio no site inteiro
 * (evita o bug de 2 players tocando ao mesmo tempo no Desktop oculto + Menu Mobile,
 * e faz o botão Pausar funcionar instantaneamente no celular mesmo durante buffering).
 */
class GlobalSoundtrackController {
  private tracks = buildShuffledTracks(FULL_LIGHT_DARK_TRACKS);
  private currentIndex = 0;
  private isPlaying = false;
  private userPaused = false;
  private isHomePage = true;
  private player: any = null;
  private playerReady = false;
  private initialized = false;
  private listeners = new Set<() => void>();
  private firstInteractionBound = false;
  private visibilityBound = false;

  private get snapshot(): MusicSnapshot {
    return {
      currentIndex: this.currentIndex,
      isPlaying: this.isPlaying,
      userPaused: this.userPaused
    };
  }

  private emit() {
    this.listeners.forEach((fn) => fn());
  }

  public subscribe(listener: () => void) {
    this.listeners.add(listener);
    this.ensureInitialized();
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getState(): MusicSnapshot {
    return this.snapshot;
  }

  public getTracks(): FullMicroTrack[] {
    return this.tracks;
  }

  private isAllowedToPlay(): boolean {
    const isTabVisible =
      typeof document !== 'undefined'
        ? !document.hidden && document.visibilityState !== 'hidden'
        : true;
    return this.isHomePage && isTabVisible && !this.userPaused;
  }

  public setIsHomePage(val: boolean) {
    if (this.isHomePage === val) return;
    this.isHomePage = val;
    if (!val) {
      this.pauseSilently();
    } else {
      this.resumeIfAllowed();
    }
  }

  private pauseSilently() {
    if (this.player && this.playerReady) {
      try {
        this.player.pauseVideo?.();
      } catch {
        // ignore
      }
    }
    if (this.isPlaying) {
      this.isPlaying = false;
      this.emit();
    }
  }

  private resumeIfAllowed() {
    if (!this.isAllowedToPlay() || !this.player || !this.playerReady) return;
    try {
      this.player.unMute?.();
      this.player.setVolume?.(DEFAULT_VOLUME_PERCENT);
      this.player.playVideo?.();
      this.isPlaying = true;
      this.emit();
    } catch {
      // ignore
    }
  }

  private handleVisibilityChange = () => {
    if (document.hidden || document.visibilityState === 'hidden') {
      this.pauseSilently();
    } else {
      this.resumeIfAllowed();
    }
  };

  private handlePageHide = () => {
    this.pauseSilently();
  };

  private handleFirstInteraction = (e: Event) => {
    if (this.userPaused) {
      this.unbindFirstInteraction();
      return;
    }
    const target = e.target as HTMLElement | null;
    if (
      target?.closest('[data-spotify-micro-toggle="true"]') ||
      target?.closest('[data-spotify-micro-control="true"]')
    ) {
      // Usuário clicou diretamente nos controles do player — deixa o botão decidir!
      return;
    }
    if (!this.isAllowedToPlay() || !this.player || !this.playerReady) return;

    try {
      const state = this.player.getPlayerState?.();
      if (state !== 1) {
        this.player.unMute?.();
        this.player.setVolume?.(DEFAULT_VOLUME_PERCENT);
        this.player.playVideo?.();
      } else {
        this.unbindFirstInteraction();
      }
    } catch {
      // ignore
    }
  };

  private bindFirstInteraction() {
    if (this.firstInteractionBound || typeof window === 'undefined') return;
    this.firstInteractionBound = true;
    window.addEventListener('click', this.handleFirstInteraction, { passive: true });
    window.addEventListener('keydown', this.handleFirstInteraction, { passive: true });
  }

  private unbindFirstInteraction() {
    if (!this.firstInteractionBound || typeof window === 'undefined') return;
    this.firstInteractionBound = false;
    window.removeEventListener('click', this.handleFirstInteraction);
    window.removeEventListener('keydown', this.handleFirstInteraction);
  }

  private ensureInitialized() {
    if (this.initialized || typeof window === 'undefined' || typeof document === 'undefined') return;
    this.initialized = true;

    if (!this.visibilityBound) {
      this.visibilityBound = true;
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      window.addEventListener('pagehide', this.handlePageHide);
    }

    this.bindFirstInteraction();

    const mountHostId = 'ld-global-yt-audio-host';
    let host = document.getElementById(mountHostId);
    if (!host) {
      host = document.createElement('div');
      host.id = mountHostId;
      host.setAttribute('aria-hidden', 'true');
      host.style.position = 'fixed';
      host.style.width = '1px';
      host.style.height = '1px';
      host.style.left = '-9999px';
      host.style.top = '-9999px';
      host.style.opacity = '0';
      host.style.pointerEvents = 'none';
      host.style.overflow = 'hidden';
      const inner = document.createElement('div');
      inner.id = `${mountHostId}-player`;
      host.appendChild(inner);
      document.body.appendChild(host);
    }

    const createYTPlayer = () => {
      if (this.player || !window.YT || !window.YT.Player) return;
      const targetEl = document.getElementById(`${mountHostId}-player`);
      if (!targetEl) return;

      this.player = new window.YT.Player(targetEl, {
        height: '1',
        width: '1',
        videoId: this.tracks[this.currentIndex].youtubeId,
        playerVars: {
          autoplay: this.isAllowedToPlay() ? 1 : 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          playsinline: 1,
          rel: 0
        },
        events: {
          onReady: (event: any) => {
            this.playerReady = true;
            try {
              if (this.isAllowedToPlay()) {
                event.target.unMute?.();
                event.target.setVolume?.(DEFAULT_VOLUME_PERCENT);
                event.target.playVideo?.();
              } else {
                event.target.mute?.();
                event.target.pauseVideo?.();
                this.isPlaying = false;
                this.emit();
              }
            } catch {
              // ignore
            }
          },
          onStateChange: (event: any) => {
            // YT.PlayerState: ENDED = 0, PLAYING = 1, PAUSED = 2, BUFFERING = 3
            if (event.data === 0) {
              this.advanceTrack(1);
            } else if (event.data === 1) {
              if (!this.isAllowedToPlay()) {
                try {
                  event.target.mute?.();
                  event.target.pauseVideo?.();
                } catch {
                  // ignore
                }
                this.isPlaying = false;
                this.emit();
                return;
              }
              try {
                event.target.unMute?.();
                event.target.setVolume?.(DEFAULT_VOLUME_PERCENT);
              } catch {
                // ignore
              }
              this.isPlaying = true;
              this.unbindFirstInteraction();
              this.emit();
            } else if (event.data === 2) {
              if (this.isPlaying) {
                this.isPlaying = false;
                this.emit();
              }
            }
          },
          onError: () => {
            if (!this.userPaused) {
              this.advanceTrack(1);
            }
          }
        }
      });
    };

    if (window.YT && window.YT.Player) {
      createYTPlayer();
    } else {
      const existingScript = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
      if (!existingScript) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        document.head.appendChild(tag);
      }
      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (prevCallback) prevCallback();
        createYTPlayer();
      };
    }
  }

  public togglePlay() {
    this.ensureInitialized();
    const p = this.player;
    let ytState = -1;
    try {
      ytState = p && this.playerReady ? p.getPlayerState?.() : -1;
    } catch {
      ytState = -1;
    }

    // Se está tocando, carregando/buffering com intenção de tocar, ou ainda não pausado pelo usuário: PAUSA IMEDIATAMENTE
    const shouldPause = this.isPlaying || ytState === 1 || ytState === 3;
    if (shouldPause) {
      this.userPaused = true;
      this.isPlaying = false;
      this.unbindFirstInteraction();
      if (p && this.playerReady) {
        try {
          p.mute?.();
          p.pauseVideo?.();
        } catch {
          // ignore
        }
      }
      this.emit();
      return;
    }

    // Caso contrário, retoma a reprodução (mesmo no celular, usando este gesto direto de clique!)
    this.userPaused = false;
    this.unbindFirstInteraction();
    if (!this.isHomePage || (typeof document !== 'undefined' && document.hidden)) {
      this.emit();
      return;
    }

    if (p && this.playerReady) {
      try {
        p.unMute?.();
        p.setVolume?.(DEFAULT_VOLUME_PERCENT);
        p.playVideo?.();
        this.isPlaying = true;
      } catch {
        // ignore
      }
    }
    this.emit();
  }

  public advanceTrack(delta: number) {
    this.ensureInitialized();
    this.userPaused = false;
    this.unbindFirstInteraction();
    this.currentIndex = (this.currentIndex + delta + this.tracks.length) % this.tracks.length;

    if (this.player && this.playerReady) {
      try {
        this.player.unMute?.();
        this.player.setVolume?.(DEFAULT_VOLUME_PERCENT);
        if (this.isAllowedToPlay()) {
          this.player.loadVideoById(this.tracks[this.currentIndex].youtubeId);
          this.player.playVideo?.();
          this.isPlaying = true;
        } else {
          this.player.cueVideoById(this.tracks[this.currentIndex].youtubeId);
          this.isPlaying = false;
        }
      } catch {
        // ignore
      }
    }
    this.emit();
  }
}

const globalSoundtrack = new GlobalSoundtrackController();

interface NavbarSpotifyMicroPlayerProps {
  isHomePage?: boolean;
  compact?: boolean;
}

export const NavbarSpotifyMicroPlayer: React.FC<NavbarSpotifyMicroPlayerProps> = ({
  isHomePage = true,
  compact = false
}) => {
  const [state, setState] = useState<MusicSnapshot>(() => globalSoundtrack.getState());
  const tracks = globalSoundtrack.getTracks();
  const currentTrack = tracks[state.currentIndex] || tracks[0];

  useEffect(() => {
    const unsub = globalSoundtrack.subscribe(() => {
      setState(globalSoundtrack.getState());
    });
    setState(globalSoundtrack.getState());
    return unsub;
  }, []);

  useEffect(() => {
    globalSoundtrack.setIsHomePage(isHomePage);
  }, [isHomePage]);

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    globalSoundtrack.togglePlay();
  };

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    globalSoundtrack.advanceTrack(-1);
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    globalSoundtrack.advanceTrack(1);
  };

  // Modo compacto para barra superior no celular (1 toque para pausar/tocar sem precisar abrir o menu)
  if (compact) {
    return (
      <button
        type="button"
        data-spotify-micro-control="true"
        data-spotify-micro-toggle="true"
        onClick={handleToggle}
        className={`flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition active:scale-95 touch-manipulation shrink-0 ${
          state.isPlaying
            ? 'bg-emerald-950/90 border-emerald-500/60 text-emerald-300'
            : 'bg-[#0d0b18]/90 border-slate-700 text-slate-400'
        }`}
        title={state.isPlaying ? `Pausar música (${currentTrack.title})` : `Tocar música (${currentTrack.title})`}
        aria-label={state.isPlaying ? 'Pausar música' : 'Tocar música'}
      >
        {state.isPlaying ? <Volume2 size={15} /> : <VolumeX size={15} />}
        <span className="text-[10px] font-mono uppercase">
          {state.isPlaying ? 'Som' : 'Mudo'}
        </span>
      </button>
    );
  }

  return (
    <div
      data-tour-id="tour-music-player"
      data-spotify-micro-control="true"
      className="flex items-center gap-0.5 sm:gap-1 bg-slate-950/90 border border-slate-800 rounded-lg px-1.5 sm:px-2 py-0.5 h-[34px] sm:h-[30px] shrink-0 relative"
      title={`${currentTrack.fullTitle} (${currentTrack.durationLabel}) • Volume 40%`}
    >
      <button
        type="button"
        data-spotify-micro-control="true"
        onClick={handlePrev}
        className="w-7 h-7 sm:w-5 sm:h-5 flex items-center justify-center text-slate-400 hover:text-white transition active:scale-90 touch-manipulation"
        title="Música anterior"
        aria-label="Música anterior"
      >
        <SkipBack size={12} />
      </button>

      <button
        type="button"
        data-spotify-micro-control="true"
        data-spotify-micro-toggle="true"
        onClick={handleToggle}
        className={`w-7 h-7 sm:w-6 sm:h-6 flex items-center justify-center rounded transition active:scale-90 touch-manipulation ${
          state.isPlaying
            ? 'text-emerald-400 hover:text-emerald-300 bg-emerald-500/10'
            : 'text-purple-400 hover:text-white bg-purple-500/10'
        }`}
        title={state.isPlaying ? 'Pausar música' : 'Tocar música'}
        aria-label={state.isPlaying ? 'Pausar música' : 'Tocar música'}
      >
        {state.isPlaying ? <Pause size={13} /> : <Play size={13} />}
      </button>

      <button
        type="button"
        data-spotify-micro-control="true"
        onClick={handleNext}
        className="w-7 h-7 sm:w-5 sm:h-5 flex items-center justify-center text-slate-400 hover:text-white transition active:scale-90 touch-manipulation"
        title="Próxima música"
        aria-label="Próxima música"
      >
        <SkipForward size={12} />
      </button>

      <span className="text-[10px] font-medium text-slate-300 max-w-[95px] xl:max-w-[115px] truncate select-none ml-0.5">
        {currentTrack.title}
      </span>
    </div>
  );
};
