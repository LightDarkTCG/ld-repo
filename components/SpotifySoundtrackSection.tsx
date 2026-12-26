import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, SkipBack, SkipForward, Music, X } from 'lucide-react';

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
export const DUEL_TRACK_SALAZAR_ID = '5lUBZv6TQhs'; // The Chosen — Salazar Dias
export const DUEL_TRACK_MAHINA_ID = 'O50KYgW7bm0'; // Heir of Chaos — Salazar Dias
const DUEL_BGM_VOLUME_PERCENT = 18; // Volume neutro e discreto para fundo de duelo

class GlobalSoundtrackController {
  private tracks = buildShuffledTracks(FULL_LIGHT_DARK_TRACKS);
  private currentIndex = 0;
  private isPlaying = false;
  private userPaused = false;
  private isHomePage = true;
  private manualPlayOutsideHome = false;
  private duelOverrideActive = false;
  private duelTrackId: string | null = null;
  private duelMuted = false;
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

  private isTabVisible(): boolean {
    return typeof document !== 'undefined'
      ? !document.hidden && document.visibilityState !== 'hidden'
      : true;
  }

  private isAllowedToPlay(): boolean {
    if (!this.isTabVisible()) return false;
    if (this.duelOverrideActive) {
      return !this.duelMuted && Boolean(this.duelTrackId);
    }
    return !this.userPaused;
  }

  public setIsHomePage(val: boolean) {
    if (this.isHomePage === val) return;
    this.isHomePage = val;
    // Se estiver tocando, mantém tocando ao trocar de aba.
    // Se o usuário pausou uma vez (userPaused = true), mantém pausado sempre até ele dar play novamente.
  }

  public pauseForTabChange() {
    // Mantém estado atual de reprodução entre abas conforme escolha do usuário
  }

  public startOrUpdateDuelTrack(videoId: string, muted: boolean) {
    this.ensureInitialized();
    const trackChanged = !this.duelOverrideActive || this.duelTrackId !== videoId;
    this.duelOverrideActive = true;
    this.duelTrackId = videoId;
    this.duelMuted = muted;
    this.manualPlayOutsideHome = false;
    if (this.isPlaying) {
      this.isPlaying = false;
      this.emit();
    }

    if (!muted) {
      this.bindFirstInteraction();
    }

    if (!this.player || !this.playerReady) return;

    try {
      if (muted || !this.isTabVisible()) {
        this.player.mute?.();
        this.player.pauseVideo?.();
      } else {
        this.player.unMute?.();
        this.player.setVolume?.(DUEL_BGM_VOLUME_PERCENT);
        if (trackChanged) {
          this.player.loadVideoById(videoId);
        }
        this.player.playVideo?.();
      }
    } catch {
      // ignore
    }
  }

  public stopDuelTrack() {
    if (!this.duelOverrideActive) return;
    this.duelOverrideActive = false;
    this.duelTrackId = null;
    this.duelMuted = false;

    if (this.player && this.playerReady) {
      try {
        this.player.pauseVideo?.();
        this.player.setVolume?.(DEFAULT_VOLUME_PERCENT);
        this.player.cueVideoById(this.tracks[this.currentIndex].youtubeId);
      } catch {
        // ignore
      }
    }

    if (this.isPlaying) {
      this.isPlaying = false;
      this.emit();
    }

    if (!this.userPaused) {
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
    if (this.duelOverrideActive && this.duelTrackId) {
      try {
        this.player.unMute?.();
        this.player.setVolume?.(DUEL_BGM_VOLUME_PERCENT);
        this.player.playVideo?.();
      } catch {
        // ignore
      }
      return;
    }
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
    const target = e.target as HTMLElement | null;
    if (
      target?.closest('[data-spotify-micro-toggle="true"]') ||
      target?.closest('[data-spotify-micro-control="true"]') ||
      target?.closest('[data-duel-music-toggle="true"]')
    ) {
      // Usuário clicou diretamente nos controles do player — deixa o botão decidir!
      return;
    }

    if (this.duelOverrideActive) {
      if (this.duelMuted || !this.duelTrackId || !this.isTabVisible() || !this.player || !this.playerReady) {
        return;
      }
      try {
        const state = this.player.getPlayerState?.();
        if (state !== 1) {
          this.player.unMute?.();
          this.player.setVolume?.(DUEL_BGM_VOLUME_PERCENT);
          this.player.playVideo?.();
        } else {
          this.unbindFirstInteraction();
        }
      } catch {
        // ignore
      }
      return;
    }

    if (this.userPaused) {
      this.unbindFirstInteraction();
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

      const initialVideoId =
        this.duelOverrideActive && this.duelTrackId
          ? this.duelTrackId
          : this.tracks[this.currentIndex].youtubeId;

      this.player = new window.YT.Player(targetEl, {
        host: 'https://www.youtube-nocookie.com',
        height: '1',
        width: '1',
        videoId: initialVideoId,
        playerVars: {
          autoplay: this.isAllowedToPlay() ? 1 : 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          origin: window.location.origin
        },
        events: {
          onReady: (event: any) => {
            this.playerReady = true;
            try {
              if (this.duelOverrideActive && this.duelTrackId) {
                if (!this.duelMuted && this.isTabVisible()) {
                  event.target.unMute?.();
                  event.target.setVolume?.(DUEL_BGM_VOLUME_PERCENT);
                  event.target.loadVideoById(this.duelTrackId);
                  event.target.playVideo?.();
                } else {
                  event.target.mute?.();
                  event.target.pauseVideo?.();
                }
                return;
              }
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
              if (this.duelOverrideActive && this.duelTrackId) {
                if (!this.duelMuted && this.isTabVisible()) {
                  try {
                    event.target.seekTo?.(0);
                    event.target.setVolume?.(DUEL_BGM_VOLUME_PERCENT);
                    event.target.playVideo?.();
                  } catch {
                    // ignore
                  }
                }
                return;
              }
              this.advanceTrack(1);
            } else if (event.data === 1) {
              if (this.duelOverrideActive) {
                if (this.duelMuted || !this.isTabVisible()) {
                  try {
                    event.target.mute?.();
                    event.target.pauseVideo?.();
                  } catch {
                    // ignore
                  }
                  return;
                }
                try {
                  event.target.unMute?.();
                  event.target.setVolume?.(DUEL_BGM_VOLUME_PERCENT);
                } catch {
                  // ignore
                }
                this.unbindFirstInteraction();
                return;
              }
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
            if (!this.duelOverrideActive && !this.userPaused) {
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
    if (this.duelOverrideActive) return;
    const p = this.player;
    let ytState = -1;
    try {
      ytState = p && this.playerReady ? p.getPlayerState?.() : -1;
    } catch {
      ytState = -1;
    }

    // Se está tocando ou carregando para tocar: PAUSA e mantém pausado em todas as abas até novo Play
    const shouldPause = this.isPlaying || ytState === 1 || ytState === 3;
    if (shouldPause) {
      this.userPaused = true;
      this.manualPlayOutsideHome = false;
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

    // Caso contrário, retoma/inicia a reprodução em qualquer aba
    this.userPaused = false;
    this.unbindFirstInteraction();
    if (!this.isTabVisible()) {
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
    if (this.duelOverrideActive) return;
    const shouldKeepPlaying = !this.userPaused;
    this.unbindFirstInteraction();
    this.currentIndex = (this.currentIndex + delta + this.tracks.length) % this.tracks.length;

    if (this.player && this.playerReady) {
      try {
        if (shouldKeepPlaying && this.isAllowedToPlay()) {
          this.player.unMute?.();
          this.player.setVolume?.(DEFAULT_VOLUME_PERCENT);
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

export function setDuelBackgroundMusic(videoId: string, muted: boolean) {
  globalSoundtrack.startOrUpdateDuelTrack(videoId, muted);
}

export function stopDuelBackgroundMusic() {
  globalSoundtrack.stopDuelTrack();
}

export function pauseGlobalMusicForTabChange() {
  globalSoundtrack.pauseForTabChange();
}

interface NavbarSpotifyMicroPlayerProps {
  isHomePage?: boolean;
  compact?: boolean;
  floatingMini?: boolean;
}

export const NavbarSpotifyMicroPlayer: React.FC<NavbarSpotifyMicroPlayerProps> = ({
  isHomePage = true,
  compact = false,
  floatingMini = false
}) => {
  const [state, setState] = useState<MusicSnapshot>(() => globalSoundtrack.getState());
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isHolding, setIsHolding] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTriggeredRef = useRef(false);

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

  useEffect(() => {
    if (!isDrawerOpen) return;
    const handlePointerDownOutside = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsDrawerOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDrawerOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDownOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDownOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDrawerOpen]);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current) {
        clearTimeout(holdTimerRef.current);
      }
    };
  }, []);

  const clearHoldTimer = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setIsHolding(false);
  };

  const handleHoldPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    longPressTriggeredRef.current = false;
    setIsHolding(true);
    holdTimerRef.current = setTimeout(() => {
      longPressTriggeredRef.current = true;
      setIsHolding(false);
      setIsDrawerOpen((prev) => !prev);
    }, 360);
  };

  const handleHoldPointerEnd = () => {
    clearHoldTimer();
  };

  const handleHoldButtonClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    globalSoundtrack.togglePlay();
  };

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

  // Mini player discreto visível nas demais abas (mantém o estado de play/pause entre abas)
  if (floatingMini) {
    return (
      <div
        data-spotify-micro-control="true"
        className="flex items-center gap-1 bg-[#141019]/95 border border-[#c8a252]/40 rounded-[3px] px-1.5 h-[28px] w-[154px] shrink-0 shadow-[0_8px_24px_rgba(0,0,0,0.8)] backdrop-blur-md"
        title={`${currentTrack.fullTitle} (${currentTrack.durationLabel})`}
      >
        <button
          type="button"
          data-spotify-micro-control="true"
          onClick={handlePrev}
          className="w-5 h-5 shrink-0 flex items-center justify-center text-[#b5a78e] hover:text-[#e8c367] transition active:scale-90 touch-manipulation cursor-pointer"
          title="Música anterior"
          aria-label="Música anterior"
        >
          <SkipBack size={11} />
        </button>

        <button
          type="button"
          data-spotify-micro-control="true"
          data-spotify-micro-toggle="true"
          onClick={handleToggle}
          className={`w-5 h-5 shrink-0 flex items-center justify-center rounded-[2px] transition active:scale-90 touch-manipulation cursor-pointer ${
            state.isPlaying
              ? 'text-[#e8c367] bg-[#c8a252]/20 hover:bg-[#c8a252]/30'
              : 'text-[#d4c7ae] bg-[#211a2b] hover:text-[#f5ecda]'
          }`}
          title={state.isPlaying ? 'Pausar música' : 'Tocar música'}
          aria-label={state.isPlaying ? 'Pausar música' : 'Tocar música'}
        >
          {state.isPlaying ? <Pause size={11} /> : <Play size={11} />}
        </button>

        <button
          type="button"
          data-spotify-micro-control="true"
          onClick={handleNext}
          className="w-5 h-5 shrink-0 flex items-center justify-center text-[#b5a78e] hover:text-[#e8c367] transition active:scale-90 touch-manipulation cursor-pointer"
          title="Próxima música"
          aria-label="Próxima música"
        >
          <SkipForward size={11} />
        </button>

        <span className="flex-1 min-w-0 text-[9px] font-medium text-[#dfd4be] truncate select-none ml-0.5 text-left">
          {currentTrack.title}
        </span>
      </div>
    );
  }

  // Botão minimalista (somente Play/Pause) — clicar e segurar abre a janela inferior com nome da faixa e controles
  return (
    <div
      ref={containerRef}
      data-tour-id="tour-music-player"
      data-spotify-micro-control="true"
      className="relative inline-flex items-center shrink-0"
    >
      <button
        type="button"
        data-spotify-micro-control="true"
        data-spotify-micro-toggle="true"
        onPointerDown={handleHoldPointerDown}
        onPointerUp={handleHoldPointerEnd}
        onPointerLeave={handleHoldPointerEnd}
        onPointerCancel={handleHoldPointerEnd}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDrawerOpen((prev) => !prev);
        }}
        onClick={handleHoldButtonClick}
        className={`arena-btn flex items-center justify-center rounded-[3px] border transition-all duration-150 select-none touch-manipulation cursor-pointer shrink-0 ${
          compact ? 'w-[34px] h-[34px]' : 'w-[30px] h-[30px]'
        } ${
          isHolding
            ? 'scale-95 bg-[#2a1f12] border-[#f0d27a] text-[#fff1c2] shadow-[0_0_16px_rgba(232,195,103,0.45)]'
            : state.isPlaying
            ? 'bg-[#1f1811] border-[#c8a252]/70 hover:border-[#e8c367] text-[#e8c367] shadow-[0_2px_10px_rgba(200,162,82,0.22),inset_0_1px_0_rgba(232,195,103,0.22)]'
            : 'bg-[#120e17] border-[#c8a252]/35 hover:border-[#c8a252]/75 text-[#b5a78e] hover:text-[#f5ecda]'
        }`}
        title={
          state.isPlaying
            ? `Pausar música (${currentTrack.title}) • Segure para abrir controles`
            : `Tocar música (${currentTrack.title}) • Segure para abrir controles`
        }
        aria-label={state.isPlaying ? 'Pausar música (segure para controles)' : 'Tocar música (segure para controles)'}
        aria-expanded={isDrawerOpen}
      >
        {state.isPlaying ? (
          <Pause size={13} className="shrink-0" />
        ) : (
          <Play size={13} className="shrink-0 translate-x-[0.5px]" />
        )}
      </button>

      {isDrawerOpen && (
        <div
          data-spotify-micro-control="true"
          className="absolute top-full right-0 mt-2 w-[264px] bg-[#0f0c14] border border-[#c8a252]/65 rounded-[3px] shadow-[0_18px_42px_rgba(0,0,0,0.92)] p-3 z-[120] animate-in fade-in slide-in-from-top-1 duration-150"
        >
          <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-[#c8a252]/20">
            <div className="flex items-center gap-1.5 min-w-0">
              <Music size={12} className="text-[#e8c367] shrink-0" />
              <span className="text-[10px] font-cinzel font-bold uppercase tracking-[0.14em] text-[#e8c367] truncate">
                Trilha Sonora
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[10px] font-mono text-[#9d907a]">
                {state.currentIndex + 1}/{tracks.length}
              </span>
              <button
                type="button"
                data-spotify-micro-control="true"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsDrawerOpen(false);
                }}
                className="p-0.5 text-[#9d907a] hover:text-[#f5ecda] transition cursor-pointer"
                aria-label="Fechar controles de música"
              >
                <X size={13} />
              </button>
            </div>
          </div>

          <div className="mb-3 text-left">
            <div className="text-xs font-cinzel font-bold text-[#f5ecda] truncate" title={currentTrack.fullTitle}>
              {currentTrack.title}
            </div>
            <div className="text-[10px] text-[#a89b85] flex items-center justify-between gap-2 mt-0.5">
              <span className="truncate">Salazar Dias · Light Dark</span>
              <span className="font-mono text-[#c8a252] shrink-0">{currentTrack.durationLabel}</span>
            </div>
          </div>

          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              data-spotify-micro-control="true"
              onClick={handlePrev}
              className="flex-1 h-8 rounded-[3px] bg-[#17121e] hover:bg-[#241c2e] border border-[#c8a252]/30 hover:border-[#e8c367]/70 text-[#dfd4be] hover:text-[#f5ecda] flex items-center justify-center transition cursor-pointer"
              title="Música anterior"
              aria-label="Música anterior"
            >
              <SkipBack size={14} />
            </button>

            <button
              type="button"
              data-spotify-micro-control="true"
              data-spotify-micro-toggle="true"
              onClick={handleToggle}
              className={`flex-[1.3] h-8 rounded-[3px] border font-cinzel font-bold text-[11px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition cursor-pointer ${
                state.isPlaying
                  ? 'bg-[#2a1f12] hover:bg-[#382917] border-[#e8c367] text-[#f5dc93]'
                  : 'ld-forged-cta border-[#e8c367]'
              }`}
              title={state.isPlaying ? 'Pausar música' : 'Tocar música'}
              aria-label={state.isPlaying ? 'Pausar música' : 'Tocar música'}
            >
              {state.isPlaying ? (
                <>
                  <Pause size={13} />
                  <span>Pausar</span>
                </>
              ) : (
                <>
                  <Play size={13} />
                  <span>Tocar</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-spotify-micro-control="true"
              onClick={handleNext}
              className="flex-1 h-8 rounded-[3px] bg-[#17121e] hover:bg-[#241c2e] border border-[#c8a252]/30 hover:border-[#e8c367]/70 text-[#dfd4be] hover:text-[#f5ecda] flex items-center justify-center transition cursor-pointer"
              title="Próxima música"
              aria-label="Próxima música"
            >
              <SkipForward size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

