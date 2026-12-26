import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  X,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Download,
  Film,
  Volume2,
  VolumeX,
  Music,
  Upload,
  Trash2,
  Check,
  Loader2,
  Eye,
  EyeOff,
  Square,
  Sliders,
  ListVideo,
  Video,
  AlertCircle,
  Sparkles,
  RotateCcw
} from 'lucide-react';
import { BlairTourSlide, BlairTourSettingsDoc } from './BlairSiteTourModal';
import {
  DirectorEdition,
  DirectorTransitionStyle,
  DirectorSceneItem,
  TRANSITION_LABELS,
  getEditionSlides,
  getSlideResolvedTitle,
  getSlideResolvedSpeech,
  getSlideResolvedBlairPng,
  getSlideResolvedAudioUrl,
  LiveShowcaseAudioEngine
} from '../utils/siteShowcaseDirector';

interface SiteShowcaseVideoModalProps {
  isOpen: boolean;
  onClose: () => void;
  tourSettings: BlairTourSettingsDoc;
  logoUrl?: string;
  onDirectorStateChange: (active: boolean, slide: BlairTourSlide | null) => void;
}

type DirectorMode = 'setup' | 'countdown' | 'intro' | 'playing' | 'outro';
type TransitionPhase = 'idle' | 'in' | 'hold' | 'out';

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const formatDuration = (sec: number): string => {
  const safe = Math.max(0, Math.round(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

export const SiteShowcaseVideoModal: React.FC<SiteShowcaseVideoModalProps> = ({
  isOpen,
  onClose,
  tourSettings,
  logoUrl,
  onDirectorStateChange
}) => {
  // Setup & configuration (stable, never reset by background re-renders)
  const [edition, setEdition] = useState<DirectorEdition>('full_real');
  const [scenes, setScenes] = useState<DirectorSceneItem[]>(() => getEditionSlides('full_real'));
  const [transitionPref, setTransitionPref] = useState<DirectorTransitionStyle>('auto');
  const [secondsPerScene, setSecondsPerScene] = useState<number>(5.5);
  const [hudStyle, setHudStyle] = useState<'blair' | 'minimal' | 'none'>('blair');
  const [includeIntroOutro, setIncludeIntroOutro] = useState<boolean>(true);
  const [highlightTarget, setHighlightTarget] = useState<boolean>(true);
  const [cleanRecordMode, setCleanRecordMode] = useState<boolean>(false);
  const [useBuiltInMusic, setUseBuiltInMusic] = useState<boolean>(true);
  const [useBlairVoice, setUseBlairVoice] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [customAudioName, setCustomAudioName] = useState<string | null>(null);
  const [setupTab, setSetupTab] = useState<'config' | 'scenes'>('config');

  // Live playback state
  const [mode, setMode] = useState<DirectorMode>('setup');
  const [countdownVal, setCountdownVal] = useState<number>(3);
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [sceneProgressPct, setSceneProgressPct] = useState<number>(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [hoverTopControls, setHoverTopControls] = useState<boolean>(false);

  // Transition curtain state
  const [transitionPhase, setTransitionPhase] = useState<TransitionPhase>('idle');
  const [activeTransitionStyle, setActiveTransitionStyle] =
    useState<Exclude<DirectorTransitionStyle, 'auto'>>('gold_slash');
  const [transitionBannerTitle, setTransitionBannerTitle] = useState<string>('');
  const [transitionBannerCode, setTransitionBannerCode] = useState<string>('');

  // Screen recording & MP4 export state
  const [recordingState, setRecordingState] = useState<'idle' | 'recording' | 'converting' | 'done' | 'blocked' | 'error'>('idle');
  const [recordingMessage, setRecordingMessage] = useState<string>('');
  const [lastDownloadUrl, setLastDownloadUrl] = useState<string | null>(null);
  const [lastDownloadExt, setLastDownloadExt] = useState<'mp4' | 'webm'>('mp4');

  // Stable refs so background Firestore snapshots NEVER reset or flicker the video
  const tourSettingsRef = useRef(tourSettings);
  tourSettingsRef.current = tourSettings;

  const onDirectorStateChangeRef = useRef(onDirectorStateChange);
  onDirectorStateChangeRef.current = onDirectorStateChange;

  const audioEngineRef = useRef<LiveShowcaseAudioEngine | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const runTokenRef = useRef<number>(0);
  const pausedRef = useRef<boolean>(false);
  pausedRef.current = isPaused;

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const captureStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const isRecordingSessionRef = useRef<boolean>(false);
  const cancelledRecordingRef = useRef<boolean>(false);

  const enabledScenes = useMemo(() => scenes.filter((s) => s.enabled), [scenes]);
  const totalEstimatedSec = useMemo(() => {
    const base = enabledScenes.length * (secondsPerScene + 1.1);
    return includeIntroOutro ? base + 6 : base;
  }, [enabledScenes.length, secondsPerScene, includeIntroOutro]);

  // Update scene list ONLY when user explicitly switches edition
  const handleChangeEdition = (nextEdition: DirectorEdition) => {
    setEdition(nextEdition);
    setScenes(getEditionSlides(nextEdition));
  };

  // Lifecycle of audio engine
  useEffect(() => {
    if (!isOpen) return;
    const engine = new LiveShowcaseAudioEngine();
    audioEngineRef.current = engine;
    return () => {
      engine.dispose();
      audioEngineRef.current = null;
    };
  }, [isOpen]);

  // Sync mute state
  useEffect(() => {
    audioEngineRef.current?.setMuted(isMuted);
    if (voiceAudioRef.current) {
      voiceAudioRef.current.muted = isMuted;
    }
  }, [isMuted]);

  // Cleanup download URL
  useEffect(() => {
    return () => {
      if (lastDownloadUrl) {
        URL.revokeObjectURL(lastDownloadUrl);
      }
    };
  }, [lastDownloadUrl]);

  const stopBlairVoice = useCallback(() => {
    if (voiceAudioRef.current) {
      voiceAudioRef.current.pause();
      voiceAudioRef.current.src = '';
      voiceAudioRef.current = null;
    }
    audioEngineRef.current?.setDucking(false);
  }, []);

  const stopCaptureTracks = useCallback(() => {
    if (captureStreamRef.current) {
      captureStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      captureStreamRef.current = null;
    }
  }, []);

  // Scroll real website smoothly to the current Home section & measure spotlight frame
  const focusRealDomTarget = useCallback((slide: BlairTourSlide) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const findEl = (): HTMLElement | null => {
      const selector = slide.targetSelector
        ? slide.targetSelector
        : slide.targetTourId
          ? `[data-tour-id="${slide.targetTourId}"]`
          : '';
      if (!selector) return null;
      const list = Array.from(document.querySelectorAll<HTMLElement>(selector));
      for (const el of list) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return el;
      }
      return list[0] || null;
    };

    const isHome = slide.envView === 'home' || slide.envView === 'home_account';
    const isTopBar =
      slide.targetTourId === 'tour-hero-main' ||
      Boolean(slide.targetTourId?.startsWith('tour-btn-')) ||
      slide.targetTourId === 'tour-music-player';

    const measureAndScroll = () => {
      const el = findEl();
      if (isHome) {
        if (isTopBar) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else if (el) {
          const r = el.getBoundingClientRect();
          const vh = window.innerHeight;
          const desiredTop = slide.manualSection === 'campos' ? Math.max(16, vh - 170 - r.height) : 76;
          const targetY = Math.max(0, window.scrollY + r.top - desiredTop);
          window.scrollTo({ top: targetY, behavior: 'smooth' });
        }
      }

      window.setTimeout(() => {
        const freshEl = findEl();
        if (!freshEl) {
          setTargetRect(null);
          return;
        }
        const raw = freshEl.getBoundingClientRect();
        if (raw.width <= 0 || raw.height <= 0) {
          setTargetRect(null);
          return;
        }
        // Only highlight compact buttons/sections on Home; full-screen modals don't need a box
        if (!isHome && raw.width > window.innerWidth * 0.72 && raw.height > window.innerHeight * 0.65) {
          setTargetRect(null);
          return;
        }
        const pad = slide.padding ?? 8;
        setTargetRect({
          top: Math.max(4, raw.top - pad),
          left: Math.max(4, raw.left - pad),
          width: Math.min(window.innerWidth - 8, raw.width + pad * 2),
          height: Math.min(window.innerHeight - 8, raw.height + pad * 2)
        });
      }, 360);
    };

    measureAndScroll();
    window.setTimeout(measureAndScroll, 420);
  }, []);

  // Interruptible wait helper that respects Pause and Run Token cancellation
  const waitPausableMs = useCallback(
    (ms: number, token: number, onTick?: (pct: number) => void): Promise<boolean> => {
      return new Promise((resolve) => {
        let elapsed = 0;
        let lastTs = performance.now();
        const step = (now: number) => {
          if (runTokenRef.current !== token) {
            resolve(false);
            return;
          }
          const delta = Math.min(100, now - lastTs);
          lastTs = now;
          if (!pausedRef.current) {
            elapsed += delta;
            if (onTick) {
              onTick(Math.min(100, (elapsed / Math.max(1, ms)) * 100));
            }
          }
          if (elapsed >= ms) {
            resolve(true);
            return;
          }
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    },
    []
  );

  // Trigger download helper
  const triggerFileDownload = useCallback(
    (blob: Blob, ext: 'mp4' | 'webm') => {
      if (lastDownloadUrl) {
        URL.revokeObjectURL(lastDownloadUrl);
      }
      const url = URL.createObjectURL(blob);
      setLastDownloadUrl(url);
      setLastDownloadExt(ext);
      const a = document.createElement('a');
      a.href = url;
      a.download = `light-dark-tcg-apresentacao-site.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    },
    [lastDownloadUrl]
  );

  // Stop playback & restore setup modal cleanly
  const stopPlayback = useCallback(
    (returnToSetup = true) => {
      runTokenRef.current += 1;
      stopBlairVoice();
      audioEngineRef.current?.stop();
      setTransitionPhase('idle');
      setTargetRect(null);
      setIsPaused(false);
      setSceneProgressPct(0);

      if (isRecordingSessionRef.current) {
        cancelledRecordingRef.current = true;
        isRecordingSessionRef.current = false;
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          try {
            mediaRecorderRef.current.stop();
          } catch {
            // ignore
          }
        }
        stopCaptureTracks();
      }

      onDirectorStateChangeRef.current(false, null);
      if (returnToSetup) {
        setMode('setup');
      }
    },
    [stopBlairVoice, stopCaptureTracks]
  );

  // Clean up if modal closes externally
  useEffect(() => {
    if (!isOpen) {
      stopPlayback(true);
    }
  }, [isOpen, stopPlayback]);

  // ESC shortcut to exit live playback cleanly
  useEffect(() => {
    if (!isOpen || mode === 'setup') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopPlayback(true);
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, mode, stopPlayback]);

  // Play a single scene's real Blair voiceover if configured & enabled
  const playBlairVoiceForSlide = useCallback(
    (slide: BlairTourSlide, token: number): Promise<number | null> => {
      stopBlairVoice();
      if (!useBlairVoice) return Promise.resolve(null);
      const audioUrl = getSlideResolvedAudioUrl(slide, tourSettingsRef.current);
      if (!audioUrl) return Promise.resolve(null);

      return new Promise((resolve) => {
        const audio = new Audio(audioUrl);
        audio.muted = isMuted;
        voiceAudioRef.current = audio;

        let settled = false;
        const finish = (dur: number | null) => {
          if (settled) return;
          settled = true;
          resolve(dur);
        };

        audio.onloadedmetadata = () => {
          if (runTokenRef.current !== token) {
            audio.pause();
            finish(null);
            return;
          }
          const durSec = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : null;
          audioEngineRef.current?.setDucking(true);
          audio.play().catch(() => {
            audioEngineRef.current?.setDucking(false);
          });
          finish(durSec);
        };
        audio.onended = () => {
          audioEngineRef.current?.setDucking(false);
        };
        audio.onerror = () => {
          audioEngineRef.current?.setDucking(false);
          finish(null);
        };
        // Safety fallback if metadata stalls
        window.setTimeout(() => finish(null), 1500);
      });
    },
    [useBlairVoice, isMuted, stopBlairVoice]
  );

  // Core cinematic sequence runner driving the REAL website
  const runCinematicSequence = useCallback(
    async (startIndex: number, withCountdown: boolean, skipIntro: boolean) => {
      const list = enabledScenes;
      if (list.length === 0) return;

      const token = runTokenRef.current + 1;
      runTokenRef.current = token;
      setIsPaused(false);
      setTargetRect(null);

      // Optional 3-2-1 countdown (great for OBS / system screen recording!)
      if (withCountdown) {
        setMode('countdown');
        for (let c = 3; c >= 1; c--) {
          if (runTokenRef.current !== token) return;
          setCountdownVal(c);
          const ok = await waitPausableMs(850, token);
          if (!ok) return;
        }
      }

      // Start background soundtrack if enabled
      if (!isMuted && (useBuiltInMusic || Boolean(customAudioName))) {
        audioEngineRef.current?.start(useBuiltInMusic);
      }

      // Optional Intro Title Card
      if (includeIntroOutro && !skipIntro && startIndex === 0) {
        setMode('intro');
        onDirectorStateChangeRef.current(true, list[0].slide);
        const ok = await waitPausableMs(2700, token);
        if (!ok) return;
      }

      setMode('playing');

      for (let i = startIndex; i < list.length; i++) {
        if (runTokenRef.current !== token) return;

        const item = list[i];
        const resolvedTitle = getSlideResolvedTitle(item.slide, tourSettingsRef.current);
        const chosenTransition: Exclude<DirectorTransitionStyle, 'auto'> =
          transitionPref === 'auto' ? item.transition : transitionPref;

        // 1. Transition Curtain IN (covers the screen cleanly before swapping real website view)
        setActiveTransitionStyle(chosenTransition);
        setTransitionBannerCode(`${item.chapterLabel}/${String(list.length).padStart(2, '0')}`);
        setTransitionBannerTitle(resolvedTitle);
        setTransitionPhase('in');
        audioEngineRef.current?.playTransitionSfx();

        const okIn = await waitPausableMs(440, token);
        if (!okIn) return;

        // 2. Peak of transition: switch the REAL site to this exact screen while covered!
        setTransitionPhase('hold');
        setCurrentIdx(i);
        setSceneProgressPct(0);
        setTargetRect(null);
        onDirectorStateChangeRef.current(true, item.slide);

        // Give the real modal / 3D Lore map / Home scroll a moment to mount cleanly
        window.setTimeout(() => {
          if (runTokenRef.current === token) {
            focusRealDomTarget(item.slide);
          }
        }, 120);

        const holdMs = item.slide.envView === 'lore_map' ? 680 : 380;
        const okHold = await waitPausableMs(holdMs, token);
        if (!okHold) return;

        // 3. Transition Curtain OUT (reveals the 100% REAL website!)
        setTransitionPhase('out');
        const okOut = await waitPausableMs(480, token);
        if (!okOut) return;
        setTransitionPhase('idle');

        // 4. Play Blair's real step voiceover (if configured) and hold on the real website
        const voiceDurSec = await playBlairVoiceForSlide(item.slide, token);
        if (runTokenRef.current !== token) return;

        const effectiveDurationMs = Math.max(
          secondsPerScene * 1000,
          voiceDurSec ? Math.ceil((voiceDurSec + 0.8) * 1000) : 0
        );

        const okScene = await waitPausableMs(effectiveDurationMs, token, (pct) => {
          setSceneProgressPct(pct);
        });
        stopBlairVoice();
        if (!okScene) return;
      }

      // Optional Outro Title Card
      if (includeIntroOutro) {
        setTransitionPhase('in');
        setActiveTransitionStyle('cinematic_fade');
        setTransitionBannerCode('FIM');
        setTransitionBannerTitle('LIGHT DARK TCG');
        const okIn = await waitPausableMs(420, token);
        if (!okIn) return;

        setMode('outro');
        setTransitionPhase('idle');
        const okOutro = await waitPausableMs(3000, token);
        if (!okOutro) return;
      }

      // Sequence completed naturally!
      audioEngineRef.current?.stop();
      stopBlairVoice();
      onDirectorStateChangeRef.current(false, null);

      if (isRecordingSessionRef.current) {
        isRecordingSessionRef.current = false;
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
        stopCaptureTracks();
      }

      setMode('setup');
    },
    [
      enabledScenes,
      includeIntroOutro,
      transitionPref,
      secondsPerScene,
      isMuted,
      useBuiltInMusic,
      customAudioName,
      waitPausableMs,
      focusRealDomTarget,
      playBlairVoiceForSlide,
      stopBlairVoice,
      stopCaptureTracks
    ]
  );

  // Jump manually to previous/next real screen during live preview
  const handleManualJump = (nextIndex: number) => {
    const clamped = Math.max(0, Math.min(enabledScenes.length - 1, nextIndex));
    runCinematicSequence(clamped, false, true);
  };

  // Start direct browser tab capture + automated tour -> real MP4 download
  const handleStartScreenRecording = async () => {
    if (enabledScenes.length === 0) return;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getDisplayMedia !== 'function'
    ) {
      setRecordingState('blocked');
      setRecordingMessage(
        'Este navegador não libera captura automática de tela nesta janela. Use o modo "Assistir em Tela Limpa" com seu gravador de tela ou abra o site em uma aba normal do Chrome/Edge.'
      );
      return;
    }

    setRecordingState('idle');
    setRecordingMessage('');
    cancelledRecordingRef.current = false;
    recordedChunksRef.current = [];

    try {
      const displayOptions = {
        video: {
          frameRate: { ideal: 30, max: 60 },
          displaySurface: 'browser'
        },
        audio: true,
        preferCurrentTab: true,
        selfBrowserSurface: 'include'
      } as DisplayMediaStreamOptions;

      const stream = await navigator.mediaDevices.getDisplayMedia(displayOptions);
      captureStreamRef.current = stream;

      const mimeCandidates = [
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm'
      ];
      const supportedMime =
        mimeCandidates.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) ||
        'video/webm';

      const recorder = new MediaRecorder(stream, {
        mimeType: supportedMime,
        videoBitsPerSecond: 7_000_000,
        audioBitsPerSecond: 160_000
      });
      mediaRecorderRef.current = recorder;
      isRecordingSessionRef.current = true;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      // If user clicks browser's native "Stop sharing" button, finish gracefully
      stream.getVideoTracks().forEach((track) => {
        track.onended = () => {
          if (isRecordingSessionRef.current) {
            isRecordingSessionRef.current = false;
            runTokenRef.current += 1;
            audioEngineRef.current?.stop();
            stopBlairVoice();
            onDirectorStateChangeRef.current(false, null);
            if (recorder.state !== 'inactive') {
              recorder.stop();
            }
            setMode('setup');
          }
        };
      });

      recorder.onstop = async () => {
        stopCaptureTracks();
        if (cancelledRecordingRef.current) {
          setRecordingState('idle');
          setRecordingMessage('');
          return;
        }

        const rawBlob = new Blob(recordedChunksRef.current, { type: supportedMime });
        if (rawBlob.size === 0) {
          setRecordingState('error');
          setRecordingMessage('Nenhum quadro foi gravado. Tente novamente.');
          return;
        }

        if (supportedMime.startsWith('video/mp4')) {
          triggerFileDownload(rawBlob, 'mp4');
          setRecordingState('done');
          setRecordingMessage('Vídeo MP4 real do site gravado e baixado com sucesso!');
          return;
        }

        setRecordingState('converting');
        setRecordingMessage('Convertendo gravação real do site para MP4 (compatível com WhatsApp, Instagram e YouTube)...');

        try {
          const resp = await fetch('/api/video/convert-mp4', {
            method: 'POST',
            headers: { 'Content-Type': 'video/webm' },
            body: rawBlob
          });
          if (resp.ok) {
            const mp4Blob = await resp.blob();
            if (mp4Blob.size > 0) {
              triggerFileDownload(mp4Blob, 'mp4');
              setRecordingState('done');
              setRecordingMessage('Vídeo MP4 real do site finalizado e baixado com sucesso!');
              return;
            }
          }
          triggerFileDownload(rawBlob, 'webm');
          setRecordingState('done');
          setRecordingMessage('Gravação real do site baixada em WebM de alta qualidade!');
        } catch {
          triggerFileDownload(rawBlob, 'webm');
          setRecordingState('done');
          setRecordingMessage('Gravação real do site baixada em WebM de alta qualidade!');
        }
      };

      setCleanRecordMode(true);
      setRecordingState('recording');
      setRecordingMessage('Gravando o site real em tempo real...');
      recorder.start(500);

      // Run the full automated tour right after capture starts
      runCinematicSequence(0, false, false);
    } catch (err: unknown) {
      stopCaptureTracks();
      isRecordingSessionRef.current = false;
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'SecurityError') {
        setRecordingState('blocked');
        setRecordingMessage(
          'A captura direta da tela foi bloqueada por esta janela de preview (iframe) ou cancelada. Para baixar o MP4 direto por aqui, abra o site em uma nova aba normal — ou clique em "Assistir em Tela Limpa (3-2-1)" para gravar com OBS / gravador do seu aparelho sem nenhum botão na tela!'
        );
      } else {
        setRecordingState('error');
        setRecordingMessage('Não foi possível iniciar a captura de tela neste navegador.');
      }
    }
  };

  const handleToggleScene = (slideId: string) => {
    setScenes((prev) => {
      const enabledCount = prev.filter((s) => s.enabled).length;
      return prev.map((s) => {
        if (s.slide.id !== slideId) return s;
        if (s.enabled && enabledCount <= 1) return s;
        return { ...s, enabled: !s.enabled };
      });
    });
  };

  const handleCustomAudioUpload = async (file: File) => {
    if (!audioEngineRef.current) return;
    const ok = await audioEngineRef.current.loadCustomAudioFile(file);
    if (ok) {
      setCustomAudioName(file.name);
      setIsMuted(false);
    }
  };

  if (!isOpen) return null;

  const activeItem = enabledScenes[currentIdx] || enabledScenes[0];
  const activeTitle = activeItem ? getSlideResolvedTitle(activeItem.slide, tourSettings) : '';
  const activeSpeech = activeItem ? getSlideResolvedSpeech(activeItem.slide, tourSettings) : '';
  const activeBlairPng = activeItem ? getSlideResolvedBlairPng(activeItem.slide, tourSettings) : '';
  const overallPct =
    enabledScenes.length > 0
      ? ((currentIdx + sceneProgressPct / 100) / enabledScenes.length) * 100
      : 0;

  // ============================================================================
  // 1. SETUP & DIRECTOR PANEL (BEFORE PLAYBACK STARTS)
  // ============================================================================
  if (mode === 'setup') {
    return (
      <div className="fixed inset-0 z-[240] bg-black/82 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-4 overflow-hidden">
        <div className="w-full max-w-4xl max-h-[92vh] bg-[#090711] border border-[#c8a252]/50 shadow-[0_24px_80px_rgba(0,0,0,0.95)] rounded-[6px] flex flex-col overflow-hidden">
          {/* Header */}
          <div className="px-4 sm:px-6 py-4 bg-gradient-to-r from-[#140e24] via-[#0d0a19] to-[#140e24] border-b border-[#c8a252]/30 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[4px] bg-[#c8a252]/15 border border-[#c8a252]/55 flex items-center justify-center text-[#f5dc93] shrink-0">
                <Film size={20} />
              </div>
              <div className="min-w-0">
                <h2 className="font-cinzel font-black text-sm sm:text-lg text-[#fdf4df] uppercase tracking-[0.06em] truncate">
                  Apresentação Real em Vídeo — Tour da Blair
                </h2>
                <p className="text-[11px] sm:text-xs text-[#bfb5a0]">
                  Navega automaticamente pelo <strong>site real ao vivo</strong> (Home, Manual, Catálogo, Lore 3D, App Duelo, Torneios, DeckBuilder e Mercado) com transições cinematográficas e gravação em MP4.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-[#b9ae98] hover:text-white hover:bg-white/10 rounded-[4px] transition cursor-pointer shrink-0"
              title="Fechar"
            >
              <X size={18} />
            </button>
          </div>

          {/* Recording Conversion / Status Banner */}
          {(recordingState === 'converting' ||
            recordingState === 'done' ||
            recordingState === 'blocked' ||
            recordingState === 'error') && (
            <div
              className={`px-4 sm:px-6 py-3 border-b flex flex-wrap items-center justify-between gap-3 text-xs ${
                recordingState === 'done'
                  ? 'bg-emerald-950/60 border-emerald-500/35 text-emerald-200'
                  : recordingState === 'converting'
                    ? 'bg-amber-950/50 border-amber-500/35 text-amber-200'
                    : 'bg-[#1f1318] border-amber-500/40 text-amber-100'
              }`}
            >
              <div className="flex items-start gap-2.5 flex-1 min-w-[220px]">
                {recordingState === 'converting' ? (
                  <Loader2 size={16} className="animate-spin text-amber-300 shrink-0 mt-0.5" />
                ) : recordingState === 'done' ? (
                  <Check size={16} className="text-emerald-300 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle size={16} className="text-amber-300 shrink-0 mt-0.5" />
                )}
                <span className="leading-relaxed">{recordingMessage}</span>
              </div>

              {recordingState === 'done' && lastDownloadUrl && (
                <a
                  href={lastDownloadUrl}
                  download={`light-dark-tcg-apresentacao-site.${lastDownloadExt}`}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-[4px] flex items-center gap-1.5 shrink-0"
                >
                  <Download size={13} />
                  <span>Baixar novamente (.{lastDownloadExt.toUpperCase()})</span>
                </a>
              )}

              {recordingState === 'blocked' && (
                <button
                  type="button"
                  onClick={() => {
                    setCleanRecordMode(true);
                    runCinematicSequence(0, true, false);
                  }}
                  className="px-3.5 py-1.5 bg-[#d4af37] hover:bg-[#e8c367] text-[#090710] font-cinzel font-black text-[11px] uppercase tracking-wider rounded-[4px] shrink-0 cursor-pointer"
                >
                  Assistir em Tela Limpa (3-2-1)
                </button>
              )}
            </div>
          )}

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 border-b border-white/10 bg-[#0d0a17] shrink-0">
            <button
              type="button"
              onClick={() => setSetupTab('config')}
              className={`py-2.5 text-xs font-cinzel font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition cursor-pointer ${
                setupTab === 'config'
                  ? 'text-[#f5dc93] border-b-2 border-[#d4af37] bg-white/[0.03]'
                  : 'text-[#a39986] hover:text-white'
              }`}
            >
              <Sliders size={14} />
              <span>Roteiro, Transições &amp; Áudio</span>
            </button>
            <button
              type="button"
              onClick={() => setSetupTab('scenes')}
              className={`py-2.5 text-xs font-cinzel font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition cursor-pointer ${
                setupTab === 'scenes'
                  ? 'text-[#f5dc93] border-b-2 border-[#d4af37] bg-white/[0.03]'
                  : 'text-[#a39986] hover:text-white'
              }`}
            >
              <ListVideo size={14} />
              <span>Telas Reais Incluídas ({enabledScenes.length})</span>
            </button>
          </div>

          {/* Content Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            {setupTab === 'config' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Column 1: Edition + Transitions + Pacing */}
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#f5dc93]">
                      1. Qual roteiro do site mostrar?
                    </label>
                    <div className="space-y-2">
                      {(
                        [
                          {
                            id: 'full_real',
                            title: 'Tour Completo do Site Real (32 telas)',
                            desc: 'Mostra TODAS as telas reais do site: Home, Manual, Campo, Catálogo, Lore 3D, Árvore, Quiz, Músicas, App Duelo, Torneios, DeckBuilder completo, Populares, Mercado e Conta.'
                          },
                          {
                            id: 'highlights',
                            title: 'Destaques Rápidos (16 telas)',
                            desc: 'Versão mais ágil (~1m30s) passando pelas áreas principais do site real.'
                          },
                          {
                            id: 'blair_44',
                            title: 'Apresentação Exata da Blair (Todos os 44 passos)',
                            desc: 'Executa cada um dos 44 passos originais da Blair na ordem exata, incluindo botões da barra.'
                          }
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleChangeEdition(opt.id)}
                          className={`w-full p-3 rounded-[5px] border text-left transition cursor-pointer ${
                            edition === opt.id
                              ? 'bg-[#c8a252]/16 border-[#e8c367]'
                              : 'bg-white/[0.02] border-white/10 hover:border-white/25'
                          }`}
                        >
                          <div className="font-cinzel font-bold text-xs text-[#fdf4df]">{opt.title}</div>
                          <div className="text-[11px] text-[#afa694] mt-0.5 leading-snug">{opt.desc}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#f5dc93]">
                      2. Transições entre Telas
                    </label>
                    <select
                      value={transitionPref}
                      onChange={(e) => setTransitionPref(e.target.value as DirectorTransitionStyle)}
                      className="w-full bg-[#06050c] border border-[#c8a252]/40 rounded-[4px] px-3 py-2 text-xs text-[#fdf4df] outline-none focus:border-[#e8c367]"
                    >
                      {(Object.keys(TRANSITION_LABELS) as DirectorTransitionStyle[]).map((k) => (
                        <option key={k} value={k}>
                          {TRANSITION_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#f5dc93]">
                      3. Tempo em cada Tela Real
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { val: 4.0, label: 'Ágil (4s)' },
                        { val: 5.5, label: 'Padrão (5.5s)' },
                        { val: 7.5, label: 'Calmo (7.5s)' }
                      ].map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => setSecondsPerScene(opt.val)}
                          className={`py-2 text-xs font-bold rounded-[4px] border transition cursor-pointer ${
                            secondsPerScene === opt.val
                              ? 'bg-[#d4af37] text-[#090710] border-[#f5dc93]'
                              : 'bg-white/[0.03] text-[#c7bda8] border-white/10 hover:border-white/25'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <p className="text-[10px] text-[#9b917e]">
                      Duração estimada: <strong className="text-[#f5dc93]">{formatDuration(totalEstimatedSec)}</strong> (se o passo tiver áudio da voz da Blair, espera a fala terminar automaticamente).
                    </p>
                  </div>
                </div>

                {/* Column 2: Visual HUD + Audio */}
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#f5dc93]">
                      4. Estilo de Apresentação na Tela
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'blair', label: 'Blair + Falas' },
                          { id: 'minimal', label: 'Só Título' },
                          { id: 'none', label: 'Tela Limpa' }
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setHudStyle(opt.id)}
                          className={`py-2 px-2 text-xs font-bold rounded-[4px] border transition cursor-pointer ${
                            hudStyle === opt.id
                              ? 'bg-[#c8a252]/20 text-[#fdf4df] border-[#e8c367]'
                              : 'bg-white/[0.03] text-[#b4aa96] border-white/10 hover:border-white/25'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-2 pt-1">
                      <label className="flex items-center justify-between text-xs text-[#e5dccb] cursor-pointer">
                        <span>Abertura e encerramento cinematográficos</span>
                        <input
                          type="checkbox"
                          checked={includeIntroOutro}
                          onChange={(e) => setIncludeIntroOutro(e.target.checked)}
                          className="accent-[#d4af37]"
                        />
                      </label>
                      <label className="flex items-center justify-between text-xs text-[#e5dccb] cursor-pointer">
                        <span>Moldura dourada no setor da Home focado</span>
                        <input
                          type="checkbox"
                          checked={highlightTarget}
                          onChange={(e) => setHighlightTarget(e.target.checked)}
                          className="accent-[#d4af37]"
                        />
                      </label>
                      <label className="flex items-center justify-between text-xs text-[#e5dccb] cursor-pointer">
                        <span>Ocultar barra de botões ao tocar (Modo Limpo)</span>
                        <input
                          type="checkbox"
                          checked={cleanRecordMode}
                          onChange={(e) => setCleanRecordMode(e.target.checked)}
                          className="accent-[#d4af37]"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-3 border-t border-white/10">
                    <label className="text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#f5dc93] flex items-center gap-1.5">
                      <Music size={13} /> 5. Voz da Blair &amp; Trilha Sonora
                    </label>

                    <label className="flex items-center justify-between text-xs text-[#e5dccb] cursor-pointer">
                      <span>Reproduzir áudios gravados da Blair (se houver)</span>
                      <input
                        type="checkbox"
                        checked={useBlairVoice}
                        onChange={(e) => setUseBlairVoice(e.target.checked)}
                        className="accent-[#d4af37]"
                      />
                    </label>

                    <label className="flex items-center justify-between text-xs text-[#e5dccb] cursor-pointer">
                      <span>Trilha instrumental épica embutida</span>
                      <input
                        type="checkbox"
                        checked={useBuiltInMusic}
                        disabled={Boolean(customAudioName)}
                        onChange={(e) => setUseBuiltInMusic(e.target.checked)}
                        className="accent-[#d4af37]"
                      />
                    </label>

                    <div className="p-3 bg-white/[0.025] border border-white/10 rounded-[4px] space-y-2">
                      <div className="text-[11px] text-[#b4aa96]">
                        Opcional: use sua própria música (MP3 / WAV) como trilha da apresentação:
                      </div>
                      {customAudioName ? (
                        <div className="flex items-center justify-between gap-2 bg-[#c8a252]/15 border border-[#c8a252]/40 px-2.5 py-1.5 rounded-[3px]">
                          <span className="text-xs text-[#fdf4df] truncate">{customAudioName}</span>
                          <button
                            type="button"
                            onClick={() => {
                              audioEngineRef.current?.clearCustomAudio();
                              setCustomAudioName(null);
                            }}
                            className="text-red-300 hover:text-red-200 cursor-pointer shrink-0"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ) : (
                        <label className="w-full py-2 px-3 bg-[#171226] hover:bg-[#221a38] border border-[#c8a252]/40 text-[#f5dc93] text-xs font-bold rounded-[4px] flex items-center justify-center gap-1.5 cursor-pointer transition">
                          <Upload size={13} />
                          <span>Carregar Música (MP3 / WAV)</span>
                          <input
                            type="file"
                            accept="audio/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleCustomAudioUpload(f);
                            }}
                          />
                        </label>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-[#b9ae98]">
                    Desmarque qualquer tela que não queira mostrar no vídeo. Cada item abre a tela <strong>real</strong> do site ao vivo.
                  </p>
                  <button
                    type="button"
                    onClick={() => setScenes((prev) => prev.map((s) => ({ ...s, enabled: true })))}
                    className="text-xs text-[#e8c367] hover:underline font-bold cursor-pointer shrink-0"
                  >
                    Marcar todas
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {scenes.map((item) => {
                    const title = getSlideResolvedTitle(item.slide, tourSettings);
                    return (
                      <label
                        key={item.slide.id}
                        className={`p-2.5 rounded-[4px] border flex items-start gap-2.5 cursor-pointer transition ${
                          item.enabled
                            ? 'bg-white/[0.03] border-[#c8a252]/35'
                            : 'bg-white/[0.01] border-white/10 opacity-45'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={item.enabled}
                          onChange={() => handleToggleScene(item.slide.id)}
                          className="mt-0.5 accent-[#d4af37]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] font-mono text-[#e8c367]">
                            #{item.chapterLabel} • {TRANSITION_LABELS[item.transition]}
                          </div>
                          <div className="text-xs font-cinzel font-bold text-[#fdf4df] truncate">
                            {title}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Footer Primary CTAs */}
          <div className="px-4 sm:px-6 py-3.5 bg-[#0d0a17] border-t border-[#c8a252]/30 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 text-[11px] text-[#a99f8c]">
              <Sparkles size={14} className="text-[#e8c367] shrink-0" />
              <span>
                Pressione <kbd className="px-1.5 py-0.5 bg-white/10 rounded text-[#fdf4df] font-mono">Espaço</kbd> para pausar ou{' '}
                <kbd className="px-1.5 py-0.5 bg-white/10 rounded text-[#fdf4df] font-mono">ESC</kbd> para encerrar.
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={recordingState === 'converting'}
                onClick={() => runCinematicSequence(0, cleanRecordMode, false)}
                className="px-4 sm:px-5 py-2.5 bg-[#1b1429] hover:bg-[#271d3c] text-[#f5dc93] border border-[#c8a252]/65 hover:border-[#f5dc93] font-cinzel font-bold text-xs uppercase tracking-wider rounded-[4px] flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                <Play size={15} className="fill-[#f5dc93]" />
                <span>Assistir Vídeo Agora</span>
              </button>

              <button
                type="button"
                disabled={recordingState === 'converting'}
                onClick={handleStartScreenRecording}
                className="px-4 sm:px-5 py-2.5 bg-gradient-to-r from-[#c8a252] via-[#e8c367] to-[#c8a252] hover:brightness-110 text-[#090710] font-cinzel font-black text-xs uppercase tracking-wider rounded-[4px] shadow-[0_0_24px_rgba(212,175,55,0.35)] flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                <Video size={15} />
                <span>Gravar e Baixar Vídeo (MP4)</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 2. LIVE CINEMATIC OVERLAY LAYER (OVER THE 100% REAL LIVE WEBSITE!)
  // ============================================================================
  const showTopControlBar = !cleanRecordMode || hoverTopControls || isPaused;

  return (
    <div className="fixed inset-0 z-[245] pointer-events-none select-none overflow-hidden">
      {/* Inline keyframes for silky GPU transitions over the live real site */}
      <style>{`
        @keyframes ldGoldSlashIn {
          0% { clip-path: polygon(-30% 0, -5% 0, -25% 100%, -50% 100%); opacity: 0.95; }
          100% { clip-path: polygon(-20% 0, 130% 0, 110% 100%, -40% 100%); opacity: 1; }
        }
        @keyframes ldGoldSlashOut {
          0% { clip-path: polygon(-20% 0, 130% 0, 110% 100%, -40% 100%); opacity: 1; }
          100% { clip-path: polygon(115% 0, 145% 0, 125% 100%, 95% 100%); opacity: 0.95; }
        }
        @keyframes ldRadialIn {
          0% { clip-path: circle(0% at 50% 50%); opacity: 0.95; }
          100% { clip-path: circle(85% at 50% 50%); opacity: 1; }
        }
        @keyframes ldRadialOut {
          0% { clip-path: circle(85% at 50% 50%); opacity: 1; }
          100% { clip-path: circle(0% at 50% 50%); opacity: 0.95; }
        }
      `}</style>

      {/* Top hover zone so user can always reveal controls even in Clean Mode */}
      <div
        className="fixed top-0 inset-x-0 h-14 z-[265] pointer-events-auto"
        onMouseEnter={() => setHoverTopControls(true)}
        onMouseLeave={() => setHoverTopControls(false)}
      >
        {showTopControlBar && (
          <div className="mx-auto mt-2.5 w-fit max-w-[96vw] px-3 py-1.5 bg-[#090712]/92 border border-[#c8a252]/55 rounded-[5px] shadow-[0_10px_30px_rgba(0,0,0,0.85)] backdrop-blur-md flex items-center gap-2 sm:gap-3">
            {recordingState === 'recording' && (
              <span className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase text-red-400 pr-1 border-r border-white/15">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                REC
              </span>
            )}

            <button
              type="button"
              onClick={() => handleManualJump(currentIdx - 1)}
              disabled={currentIdx <= 0 || mode !== 'playing'}
              className="p-1 text-[#d4cab5] hover:text-[#f5dc93] disabled:opacity-35 cursor-pointer"
              title="Tela anterior"
            >
              <SkipBack size={14} />
            </button>

            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              className="px-2.5 py-1 bg-[#d4af37] hover:bg-[#e8c367] text-[#090710] font-cinzel font-black text-[10px] uppercase tracking-wider rounded-[3px] flex items-center gap-1 cursor-pointer"
            >
              {isPaused ? <Play size={11} /> : <Pause size={11} />}
              <span>{isPaused ? 'Retomar' : 'Pausar'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleManualJump(currentIdx + 1)}
              disabled={currentIdx >= enabledScenes.length - 1 || mode !== 'playing'}
              className="p-1 text-[#d4cab5] hover:text-[#f5dc93] disabled:opacity-35 cursor-pointer"
              title="Próxima tela"
            >
              <SkipForward size={14} />
            </button>

            <span className="text-[11px] font-mono text-[#f5dc93] hidden sm:inline truncate max-w-[230px]">
              {activeItem ? `${currentIdx + 1}/${enabledScenes.length} • ${activeTitle}` : ''}
            </span>

            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              className="p-1 text-[#e8c367] hover:text-white cursor-pointer"
              title={isMuted ? 'Ativar áudio' : 'Silenciar'}
            >
              {isMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>

            <button
              type="button"
              onClick={() => setCleanRecordMode((c) => !c)}
              className="p-1 text-[#c7bda8] hover:text-white cursor-pointer"
              title={cleanRecordMode ? 'Fixar barra de controle' : 'Ocultar barra (Modo Limpo)'}
            >
              {cleanRecordMode ? <Eye size={14} /> : <EyeOff size={14} />}
            </button>

            <button
              type="button"
              onClick={() => runCinematicSequence(0, false, false)}
              className="p-1 text-[#c7bda8] hover:text-white cursor-pointer"
              title="Reiniciar do início"
            >
              <RotateCcw size={13} />
            </button>

            <button
              type="button"
              onClick={() => stopPlayback(true)}
              className="px-2 py-1 bg-red-950/90 hover:bg-red-900 text-red-200 border border-red-500/40 rounded-[3px] text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer"
              title="Encerrar apresentação (ESC)"
            >
              <Square size={10} />
              <span>Parar</span>
            </button>
          </div>
        )}
      </div>

      {/* Subtle Golden Target Focus Frame (ONLY highlights target on Home without blurring the site!) */}
      {mode === 'playing' && highlightTarget && targetRect && transitionPhase === 'idle' && (
        <div
          className="fixed border-2 border-[#e8c367] shadow-[0_0_26px_rgba(232,195,103,0.55),inset_0_0_12px_rgba(232,195,103,0.18)] rounded-[4px] transition-all duration-300 pointer-events-none z-[246]"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height
          }}
        />
      )}

      {/* Optional Countdown Overlay (3 - 2 - 1) */}
      {mode === 'countdown' && (
        <div className="fixed inset-0 z-[260] bg-[#06050d]/95 flex flex-col items-center justify-center gap-4 pointer-events-auto">
          <div className="text-xs font-cinzel font-bold uppercase tracking-[0.28em] text-[#e8c367]">
            Iniciando Gravação / Apresentação Real
          </div>
          <div className="w-28 h-28 rounded-full border-2 border-[#e8c367] bg-[#120d22] flex items-center justify-center shadow-[0_0_45px_rgba(232,195,103,0.45)]">
            <span className="font-cinzel font-black text-6xl text-[#fdf4df]">{countdownVal}</span>
          </div>
          <div className="text-xs text-[#b9ae98]">
            Aperte <strong className="text-white">ESC</strong> a qualquer momento para parar.
          </div>
        </div>
      )}

      {/* Cinematic Intro / Outro Title Cards */}
      {(mode === 'intro' || mode === 'outro') && (
        <div className="fixed inset-0 z-[258] bg-gradient-to-br from-[#06050d] via-[#120c24] to-[#060914] flex flex-col items-center justify-center text-center px-6 animate-in fade-in duration-500">
          <div className="absolute inset-6 border border-[#c8a252]/30 pointer-events-none" />
          <div className="text-xs sm:text-sm font-cinzel font-bold uppercase tracking-[0.35em] text-[#e8c367] mb-4">
            {mode === 'intro' ? 'APRESENTAÇÃO OFICIAL DA PLATAFORMA' : 'PREPARE SEU DECK • BONS DUELOS'}
          </div>
          {logoUrl ? (
            <img
              src={logoUrl}
              alt="Light Dark TCG"
              className="max-w-[320px] sm:max-w-[460px] max-h-36 object-contain drop-shadow-[0_0_32px_rgba(232,195,103,0.45)] mb-4"
            />
          ) : (
            <h1 className="font-cinzel font-black text-4xl sm:text-6xl text-[#fdf4df] tracking-[0.12em] drop-shadow-[0_0_30px_rgba(232,195,103,0.45)] mb-4">
              LIGHT DARK TCG
            </h1>
          )}
          <div className="w-36 h-[2px] bg-gradient-to-r from-transparent via-[#e8c367] to-transparent mb-4" />
          <p className="text-sm sm:text-base text-[#d5cbb7] max-w-xl">
            {mode === 'intro'
              ? 'Conheça ao vivo cada ferramenta, coleção, lore, marcador de duelo, deck builder e loja oficial.'
              : 'lightdark.com.br — Tudo o que você precisa para jogar, colecionar e competir.'}
          </p>
        </div>
      )}

      {/* Full-Screen Cinematic Transitions Between Real Site Screens */}
      {transitionPhase !== 'idle' && (
        <div className="fixed inset-0 z-[259] pointer-events-none overflow-hidden">
          {activeTransitionStyle === 'obsidian_curtain' ? (
            <>
              <div
                className="fixed inset-y-0 left-0 w-1/2 bg-gradient-to-r from-[#06050c] to-[#130d24] border-r-2 border-[#e8c367] transition-transform duration-[420ms] ease-in-out"
                style={{
                  transform:
                    transitionPhase === 'in' || transitionPhase === 'hold'
                      ? 'translateX(0%)'
                      : 'translateX(-105%)'
                }}
              />
              <div
                className="fixed inset-y-0 right-0 w-1/2 bg-gradient-to-l from-[#06050c] to-[#130d24] border-l-2 border-[#e8c367] transition-transform duration-[420ms] ease-in-out"
                style={{
                  transform:
                    transitionPhase === 'in' || transitionPhase === 'hold'
                      ? 'translateX(0%)'
                      : 'translateX(105%)'
                }}
              />
            </>
          ) : activeTransitionStyle === 'gold_slash' ? (
            <div
              className="fixed inset-0 bg-gradient-to-br from-[#07050f] via-[#1b122e] to-[#080612] border-y-2 border-[#e8c367]/60"
              style={{
                animation:
                  transitionPhase === 'in'
                    ? 'ldGoldSlashIn 420ms cubic-bezier(0.22,1,0.36,1) forwards'
                    : transitionPhase === 'out'
                      ? 'ldGoldSlashOut 460ms cubic-bezier(0.22,1,0.36,1) forwards'
                      : 'none'
              }}
            />
          ) : activeTransitionStyle === 'radial_portal' ? (
            <div
              className="fixed inset-0 bg-[radial-gradient(circle_at_center,#221542_0%,#090712_65%,#040308_100%)]"
              style={{
                animation:
                  transitionPhase === 'in'
                    ? 'ldRadialIn 420ms ease-out forwards'
                    : transitionPhase === 'out'
                      ? 'ldRadialOut 460ms ease-in forwards'
                      : 'none'
              }}
            />
          ) : activeTransitionStyle === 'arcane_flash' ? (
            <div
              className="fixed inset-0 bg-[radial-gradient(circle_at_center,rgba(253,230,138,0.92)_0%,rgba(126,34,206,0.88)_45%,rgba(7,5,15,0.98)_100%)] transition-opacity duration-[400ms]"
              style={{ opacity: transitionPhase === 'out' ? 0 : 1 }}
            />
          ) : (
            <div
              className="fixed inset-0 bg-[#07050f] transition-opacity duration-[400ms]"
              style={{ opacity: transitionPhase === 'out' ? 0 : 0.96 }}
            />
          )}

          {/* Crisp Chapter Title Flash during transition peak */}
          {(transitionPhase === 'in' || transitionPhase === 'hold') && (
            <div className="fixed inset-0 flex flex-col items-center justify-center text-center px-6 z-10">
              <span className="text-[11px] sm:text-xs font-mono uppercase tracking-[0.35em] text-[#e8c367] mb-2">
                CAPÍTULO {transitionBannerCode}
              </span>
              <h3 className="font-cinzel font-black text-2xl sm:text-4xl text-[#fdf4df] uppercase tracking-[0.08em] drop-shadow-[0_4px_24px_rgba(0,0,0,0.9)] max-w-3xl">
                {transitionBannerTitle}
              </h3>
              <div className="w-28 h-[2px] bg-gradient-to-r from-transparent via-[#e8c367] to-transparent mt-3" />
            </div>
          )}
        </div>
      )}

      {/* Bottom Presentation HUD (Blair Visual Novel Bar OR Minimal Lower-Third) */}
      {mode === 'playing' && activeItem && hudStyle !== 'none' && (
        <div className="fixed bottom-3 inset-x-0 z-[250] px-3 sm:px-5 flex justify-center pointer-events-none">
          {hudStyle === 'blair' ? (
            <div className="w-full max-w-4xl flex items-end gap-0 shadow-[0_12px_45px_rgba(0,0,0,0.9)]">
              {/* Real Blair PNG portrait */}
              {activeBlairPng && (
                <div className="w-20 h-24 sm:w-32 sm:h-36 shrink-0 bg-gradient-to-t from-[#080611] via-[#130e24]/95 to-[#1b1335]/85 border-2 border-[#d4af37]/75 border-r-0 overflow-hidden flex items-end justify-center">
                  <img
                    src={activeBlairPng}
                    alt="Blair"
                    className="w-full h-full object-contain object-bottom"
                  />
                </div>
              )}

              <div className="flex-1 min-w-0 bg-[#080611]/92 backdrop-blur-md border-2 border-[#d4af37]/75 px-3.5 sm:px-5 py-2.5 sm:py-3.5">
                <div className="flex items-center justify-between gap-2 border-b border-[#d4af37]/25 pb-1.5 mb-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="px-2 py-0.5 bg-gradient-to-r from-[#d4af37] to-amber-400 text-[#090710] font-cinzel font-black text-[10px] uppercase tracking-widest shrink-0">
                      BLAIR
                    </span>
                    <span className="font-cinzel font-bold text-xs sm:text-sm text-[#f5dc93] truncate">
                      {activeTitle}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-[#a79c87] shrink-0">
                    {activeItem.chapterLabel}/{String(enabledScenes.length).padStart(2, '0')}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#f3efe6] leading-relaxed line-clamp-3">
                  “{activeSpeech}”
                </p>
              </div>
            </div>
          ) : (
            <div className="w-full max-w-6xl flex justify-start">
              <div className="bg-[#080611]/88 backdrop-blur-md border-l-4 border-[#e8c367] border-y border-r border-white/15 px-4 py-2.5 rounded-r-[4px] shadow-2xl max-w-xl">
                <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-[#e8c367]">
                  CAPÍTULO {activeItem.chapterLabel} • LIGHT DARK TCG
                </div>
                <div className="font-cinzel font-black text-sm sm:text-base text-[#fdf4df] mt-0.5">
                  {activeTitle}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Slim Cinematic Timeline Progress Bar along bottom edge */}
      {mode === 'playing' && (
        <div className="fixed bottom-0 inset-x-0 h-1.5 bg-black/50 z-[255]">
          <div
            className="h-full bg-gradient-to-r from-[#c8a252] via-[#f5dc93] to-[#38bdf8] transition-[width] duration-150"
            style={{ width: `${Math.min(100, Math.max(0, overallPct))}%` }}
          />
        </div>
      )}
    </div>
  );
};
