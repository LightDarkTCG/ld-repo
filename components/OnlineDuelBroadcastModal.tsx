import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  X,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Camera,
  Monitor,
  Radio,
  CircleDot,
  Square,
  Download,
  Plus,
  Minus,
  Zap,
  Sparkles,
  Search,
  Eye,
  EyeOff,
  RefreshCw,
  UserCheck,
  RotateCcw,
  RotateCw,
  Maximize2,
  ScanLine,
  Wand2,
  CheckCircle2,
  AlertTriangle,
  History,
  Tv,
  Sliders,
  Volume2,
  VolumeX,
  Wifi,
  Dices,
  Skull,
  Trophy,
  Play,
  Users,
  Headphones
} from 'lucide-react';
import { doc, getDoc, setDoc, updateDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../authService';
import { useCards } from '../CardContext';
import { CardData } from '../types';
import { Match, Referee, setTournamentMatchLiveStatus } from '../tournamentService';
import {
  useDuelStreamBroadcaster,
  useDuelStreamViewer,
  useDuelRoomPresence,
  DuelRoomViewer
} from '../hooks/useDuelLiveStream';
import { useLiveKitDuelRoom } from '../hooks/useLiveKitDuelRoom';
import {
  CameraBoardMarkersOverlay,
  CameraBoardMarker
} from './CameraBoardMarkersOverlay';

export interface OnlineDuelBroadcastModalProps {
  isOpen: boolean;
  onClose: () => void;
  tournamentId: string;
  tournamentName: string;
  match: Match;
  allCards: CardData[];
  isAdminOrCreator: boolean;
  currentUserUid?: string;
  currentUserEmail?: string;
  currentUserName?: string;
  referees?: Referee[];
  initialRole?: 'p1' | 'p2' | 'admin' | 'spectator';
  onLiveStatusChange?: (matchId: string, isLive: boolean) => void;
  onSaveMatchScore?: (
    matchId: string,
    score1: number,
    score2: number,
    options?: { isWO?: boolean; woWinnerId?: string | null; markCompleted?: boolean }
  ) => void;
}

interface SpotlightCardState {
  code: string;
  name: string;
  type: string;
  archetype: string;
  ct: number;
  attack?: number;
  defense?: number;
  description: string;
  imageUrl: string;
  shownBy: string;
  shownAt: number;
  source: 'admin_search' | 'camera_ai';
}

interface DiceRollState {
  id: string;
  mode: 'single' | 'versus_start';
  sides: 4 | 6 | 10 | 20;
  rollerName: string;
  value?: number;
  p1Value?: number;
  p2Value?: number;
  winnerSlot?: 1 | 2 | null;
  isTie?: boolean;
  timestamp: number;
}

type CameraFitMode = 'contain' | 'cover' | 'fill';
type CameraRotation = 0 | 90 | 180 | 270;

interface LiveDuelRoomState {
  roomId: string;
  tournamentId: string;
  matchId: string;
  isLiveBroadcast: boolean;
  broadcastTitle: string;
  broadcastBannerText: string;
  adminSwapSides: boolean;
  adminFocusTarget: 'split' | 'p1_deck' | 'p2_deck';
  refereeName: string;
  // Game State (same as App Duelo)
  rounds: number;
  turns: number;
  activePlayer: 1 | 2;
  startingPlayer?: 1 | 2;
  currentGameNumber?: number;
  game1DiceWinner?: 1 | 2 | null;
  lastGameLoser?: 1 | 2 | null;
  awaitingStarterChoice?: boolean;
  defeatedPlayer?: 1 | 2 | null;
  lastDiceRoll?: DiceRollState | null;
  matchFormat: 3; // MD3
  p1Name: string;
  p2Name: string;
  p1Wins: number;
  p2Wins: number;
  // Player 1 Counters (zero life NEVER causes automatic defeat)
  p1Life: number;
  p1Mana: number;
  p1CtReduction: number;
  p1DeckDamage: number;
  p1Runes: number;
  p1Insanity: number;
  // Player 2 Counters
  p2Life: number;
  p2Mana: number;
  p2CtReduction: number;
  p2DeckDamage: number;
  p2Runes: number;
  p2Insanity: number;
  // Single Playfield Camera / Screen WebRTC Metadata + Judge/Admin Calibration
  p1StreamSessionId?: string;
  p1StreamMode?: 'camera' | 'screen' | '';
  p1AudioMuted?: boolean;
  p1CamRotation?: CameraRotation;
  p1CamFit?: CameraFitMode;
  p1CamScaleX?: number;
  p1CamScaleY?: number;
  p2StreamSessionId?: string;
  p2StreamMode?: 'camera' | 'screen' | '';
  p2AudioMuted?: boolean;
  p2CamRotation?: CameraRotation;
  p2CamFit?: CameraFitMode;
  p2CamScaleX?: number;
  p2CamScaleY?: number;
  // Judge / Admin Live Voice Microphone Broadcast Metadata
  judgeAudioSessionId?: string;
  judgeAudioBroadcasterName?: string;
  judgeAudioMuted?: boolean;
  // Interactive Minimalist Board Markers Overlaid on P1 & P2 Cameras
  p1BoardMarkers?: CameraBoardMarker[];
  p2BoardMarkers?: CameraBoardMarker[];
  // Legacy fallback fields (read-only compatibility)
  p1DeckFrame?: string;
  p2DeckFrame?: string;
  // Active Spotlight Card on Screen (strictly controlled by Admin / Judge)
  spotlightCard: SpotlightCardState | null;
  spotlightHistory: SpotlightCardState[];
  actionLogs: { round: number; text: string; timestamp: number }[];
  updatedAt: number;
}

// Static Tailwind scale classes (50% to 200%, step 5%) so Judge/Admin can freely stretch or squash X and Y independently without inline styles
const SCALE_X_CLASSES: Record<number, string> = {
  50: 'scale-x-[0.50]',
  55: 'scale-x-[0.55]',
  60: 'scale-x-[0.60]',
  65: 'scale-x-[0.65]',
  70: 'scale-x-[0.70]',
  75: 'scale-x-[0.75]',
  80: 'scale-x-[0.80]',
  85: 'scale-x-[0.85]',
  90: 'scale-x-[0.90]',
  95: 'scale-x-[0.95]',
  100: 'scale-x-100',
  105: 'scale-x-[1.05]',
  110: 'scale-x-[1.10]',
  115: 'scale-x-[1.15]',
  120: 'scale-x-[1.20]',
  125: 'scale-x-[1.25]',
  130: 'scale-x-[1.30]',
  135: 'scale-x-[1.35]',
  140: 'scale-x-[1.40]',
  145: 'scale-x-[1.45]',
  150: 'scale-x-[1.50]',
  155: 'scale-x-[1.55]',
  160: 'scale-x-[1.60]',
  165: 'scale-x-[1.65]',
  170: 'scale-x-[1.70]',
  175: 'scale-x-[1.75]',
  180: 'scale-x-[1.80]',
  185: 'scale-x-[1.85]',
  190: 'scale-x-[1.90]',
  195: 'scale-x-[1.95]',
  200: 'scale-x-[2.00]'
};

const SCALE_Y_CLASSES: Record<number, string> = {
  50: 'scale-y-[0.50]',
  55: 'scale-y-[0.55]',
  60: 'scale-y-[0.60]',
  65: 'scale-y-[0.65]',
  70: 'scale-y-[0.70]',
  75: 'scale-y-[0.75]',
  80: 'scale-y-[0.80]',
  85: 'scale-y-[0.85]',
  90: 'scale-y-[0.90]',
  95: 'scale-y-[0.95]',
  100: 'scale-y-100',
  105: 'scale-y-[1.05]',
  110: 'scale-y-[1.10]',
  115: 'scale-y-[1.15]',
  120: 'scale-y-[1.20]',
  125: 'scale-y-[1.25]',
  130: 'scale-y-[1.30]',
  135: 'scale-y-[1.35]',
  140: 'scale-y-[1.40]',
  145: 'scale-y-[1.45]',
  150: 'scale-y-[1.50]',
  155: 'scale-y-[1.55]',
  160: 'scale-y-[1.60]',
  165: 'scale-y-[1.65]',
  170: 'scale-y-[1.70]',
  175: 'scale-y-[1.75]',
  180: 'scale-y-[1.80]',
  185: 'scale-y-[1.85]',
  190: 'scale-y-[1.90]',
  195: 'scale-y-[1.95]',
  200: 'scale-y-[2.00]'
};

const snapScalePercent = (scale?: number): number => {
  const raw = typeof scale === 'number' && Number.isFinite(scale) ? scale : 1;
  const clamped = Math.max(0.5, Math.min(2.0, raw));
  return Math.round((clamped * 100) / 5) * 5;
};

const getScaleWrapperClasses = (scaleX?: number, scaleY?: number): string => {
  const sx = SCALE_X_CLASSES[snapScalePercent(scaleX)] || 'scale-x-100';
  const sy = SCALE_Y_CLASSES[snapScalePercent(scaleY)] || 'scale-y-100';
  return `relative w-full h-full origin-center ${sx} ${sy} transition-transform duration-150`;
};

const getCameraTransformClasses = (
  rotation: CameraRotation,
  fit: CameraFitMode,
  isDefeated: boolean
): string => {
  const fitClass =
    fit === 'cover' ? 'object-cover' : fit === 'fill' ? 'object-fill' : 'object-contain';
  const defeatFilter = isDefeated ? 'grayscale brightness-50 contrast-125' : '';
  if (rotation === 90) {
    return `absolute top-1/2 left-1/2 w-[56.25%] h-[177.7778%] -translate-x-1/2 -translate-y-1/2 rotate-90 ${fitClass} ${defeatFilter} bg-black transition-all duration-300`;
  }
  if (rotation === 270) {
    return `absolute top-1/2 left-1/2 w-[56.25%] h-[177.7778%] -translate-x-1/2 -translate-y-1/2 -rotate-90 ${fitClass} ${defeatFilter} bg-black transition-all duration-300`;
  }
  if (rotation === 180) {
    return `w-full h-full rotate-180 ${fitClass} ${defeatFilter} bg-black transition-all duration-300`;
  }
  return `w-full h-full ${fitClass} ${defeatFilter} bg-black transition-all duration-300`;
};

const FIT_MODE_LABELS: Record<CameraFitMode, string> = {
  contain: 'Inteiro',
  cover: 'Preencher',
  fill: 'Esticar'
};

const rollDie = (sides: 4 | 6 | 10 | 20): number => {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return (arr[0] % sides) + 1;
  }
  return Math.floor(Math.random() * sides) + 1;
};

/**
 * Dedicated smooth WebRTC remote video element that preserves srcObject across layout swaps.
 */
const RemoteLiveVideo: React.FC<{
  stream: MediaStream;
  muted: boolean;
  videoRefCallback?: (el: HTMLVideoElement | null) => void;
  className?: string;
}> = ({ stream, muted, videoRefCallback, className }) => {
  const localRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = localRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    el.muted = muted;
    el.play().catch(() => {});
  }, [stream, muted]);

  return (
    <video
      ref={(el) => {
        localRef.current = el;
        videoRefCallback?.(el);
      }}
      autoPlay
      playsInline
      muted={muted}
      className={className || 'w-full h-full object-contain bg-black'}
    />
  );
};

/**
 * Dedicated WebRTC remote audio element for Judge / Admin live voice broadcast across the site.
 */
const RemoteLiveAudio: React.FC<{
  stream: MediaStream;
  muted: boolean;
  onAutoplayBlocked?: (blocked: boolean) => void;
  audioElRef?: React.MutableRefObject<HTMLAudioElement | null>;
}> = ({ stream, muted, onAutoplayBlocked, audioElRef }) => {
  const localRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = localRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    el.muted = muted;
    el.volume = 1;
    if (!muted) {
      el.play()
        .then(() => onAutoplayBlocked?.(false))
        .catch(() => onAutoplayBlocked?.(true));
    } else {
      onAutoplayBlocked?.(false);
    }
  }, [stream, muted, onAutoplayBlocked]);

  return (
    <audio
      ref={(el) => {
        localRef.current = el;
        if (audioElRef) audioElRef.current = el;
      }}
      autoPlay
      playsInline
      muted={muted}
      className="hidden"
    />
  );
};

export const OnlineDuelBroadcastModal: React.FC<OnlineDuelBroadcastModalProps> = ({
  isOpen,
  onClose,
  tournamentId,
  tournamentName,
  match,
  allCards,
  isAdminOrCreator,
  currentUserUid,
  currentUserEmail,
  currentUserName,
  referees,
  initialRole,
  onLiveStatusChange,
  onSaveMatchScore
}) => {
  const { user, isAdmin, isJudge, canManageTournaments } = useAuth();
  const { archetypes } = useCards();

  const roomId = useMemo(
    () => match.liveRoomId || `live_${tournamentId}_${match.id}`,
    [tournamentId, match.id, match.liveRoomId]
  );

  // --- STRICT IDENTITY & AUTHORIZATION ---
  const effectiveUid = (currentUserUid || user?.uid || '').trim();
  const effectiveEmail = (currentUserEmail || user?.email || '').trim().toLowerCase();
  const effectiveName = currentUserName || user?.displayName || 'Juiz / Admin';

  // ONLY the real account owner linked to Player 1 or Player 2 can transmit that slot!
  const isRealP1 = useMemo(() => {
    const uidMatch = Boolean(effectiveUid && match.player1?.userId && match.player1.userId === effectiveUid);
    const emailMatch = Boolean(
      effectiveEmail &&
        match.player1?.userEmail &&
        match.player1.userEmail.trim().toLowerCase() === effectiveEmail
    );
    return uidMatch || emailMatch;
  }, [effectiveUid, effectiveEmail, match.player1?.userId, match.player1?.userEmail]);

  const isRealP2 = useMemo(() => {
    const uidMatch = Boolean(effectiveUid && match.player2?.userId && match.player2.userId === effectiveUid);
    const emailMatch = Boolean(
      effectiveEmail &&
        match.player2?.userEmail &&
        match.player2.userEmail.trim().toLowerCase() === effectiveEmail
    );
    return uidMatch || emailMatch;
  }, [effectiveUid, effectiveEmail, match.player2?.userId, match.player2?.userEmail]);

  const isTournamentReferee = useMemo(() => {
    if (!referees || referees.length === 0) return false;
    return referees.some(
      (r) =>
        (effectiveEmail && r.email && r.email.trim().toLowerCase() === effectiveEmail) ||
        (effectiveUid && r.userId && r.userId === effectiveUid)
    );
  }, [referees, effectiveEmail, effectiveUid]);

  // ONLY Admin, Global Official Judges, or authorized Tournament Referees/Organizer can display cards, declare defeat & configure broadcast!
  const isJudgeOrAdmin = Boolean(
    isAdmin || isJudge || canManageTournaments || isTournamentReferee || isAdminOrCreator
  );

  const sanitizeRole = useCallback(
    (requested?: 'p1' | 'p2' | 'admin' | 'spectator'): 'p1' | 'p2' | 'admin' | 'spectator' => {
      if (requested === 'p1' && isRealP1) return 'p1';
      if (requested === 'p2' && isRealP2) return 'p2';
      if (requested === 'admin' && isJudgeOrAdmin) return 'admin';
      if (requested === 'spectator') return 'spectator';

      if (isRealP1) return 'p1';
      if (isRealP2) return 'p2';
      if (isJudgeOrAdmin) return 'admin';
      return 'spectator';
    },
    [isRealP1, isRealP2, isJudgeOrAdmin]
  );

  const detectedRole = useMemo(() => sanitizeRole(initialRole), [sanitizeRole, initialRole]);
  const [myRole, setMyRole] = useState<'p1' | 'p2' | 'admin' | 'spectator'>(detectedRole);

  useEffect(() => {
    setMyRole((prev) => {
      if (prev === 'p1' && isRealP1) return 'p1';
      if (prev === 'p2' && isRealP2) return 'p2';
      if (prev === 'admin' && isJudgeOrAdmin) return 'admin';
      if (prev === 'spectator' && (isRealP1 || isRealP2 || isJudgeOrAdmin)) {
        return detectedRole;
      }
      return detectedRole;
    });
  }, [detectedRole, isRealP1, isRealP2, isJudgeOrAdmin]);

  const isPublicSpectator = myRole === 'spectator';
  const isActiveAdminView = isJudgeOrAdmin && myRole !== 'spectator';

  // Authorized broadcaster slot (ONLY non-null for the real P1/P2 account owner in their player role)
  const authorizedBroadcasterSlot: 'p1' | 'p2' | null =
    myRole === 'p1' && isRealP1 ? 'p1' : myRole === 'p2' && isRealP2 ? 'p2' : null;

  // Room synced state
  const [roomState, setRoomState] = useState<LiveDuelRoomState>({
    roomId,
    tournamentId,
    matchId: match.id,
    isLiveBroadcast: Boolean(match.isLive),
    broadcastTitle: `${tournamentName || 'Copa Light Dark'} • Rodada ${match.round}`,
    broadcastBannerText: 'TRANSMISSÃO OFICIAL MD3 • VITÓRIA = 3 PTS | EMPATE = 1 PT | W.O. = 3 PTS',
    adminSwapSides: false,
    adminFocusTarget: 'split',
    refereeName: match.refereeName || 'Juiz Oficial',
    rounds: 1,
    turns: 0,
    activePlayer: 1,
    startingPlayer: 1,
    currentGameNumber: Math.max(1, (match.score1 ?? 0) + (match.score2 ?? 0) + 1),
    game1DiceWinner: null,
    lastGameLoser: null,
    awaitingStarterChoice: (match.score1 ?? 0) === 0 && (match.score2 ?? 0) === 0,
    defeatedPlayer: null,
    lastDiceRoll: null,
    matchFormat: 3,
    p1Name: match.player1?.name || 'Jogador 1',
    p2Name: match.player2?.name || 'Jogador 2',
    p1Wins: match.score1 ?? 0,
    p2Wins: match.score2 ?? 0,
    p1Life: 20,
    p1Mana: 12,
    p1CtReduction: 0,
    p1DeckDamage: 0,
    p1Runes: 0,
    p1Insanity: 100,
    p2Life: 20,
    p2Mana: 12,
    p2CtReduction: 0,
    p2DeckDamage: 0,
    p2Runes: 0,
    p2Insanity: 100,
    p1StreamSessionId: '',
    p1StreamMode: '',
    p1CamRotation: 0,
    p1CamFit: 'contain',
    p1CamScaleX: 1,
    p1CamScaleY: 1,
    p2StreamSessionId: '',
    p2StreamMode: '',
    p2CamRotation: 0,
    p2CamFit: 'contain',
    p2CamScaleX: 1,
    p2CamScaleY: 1,
    judgeAudioSessionId: '',
    judgeAudioBroadcasterName: '',
    judgeAudioMuted: false,
    p1BoardMarkers: [],
    p2BoardMarkers: [],
    spotlightCard: null,
    spotlightHistory: [],
    actionLogs: [],
    updatedAt: Date.now()
  });

  // Debounced local text state for Admin/Judge inputs
  const [refereeDraft, setRefereeDraft] = useState(roomState.refereeName);
  const [bannerDraft, setBannerDraft] = useState(roomState.broadcastBannerText);

  useEffect(() => {
    setRefereeDraft(roomState.refereeName);
  }, [roomState.refereeName]);

  useEffect(() => {
    setBannerDraft(roomState.broadcastBannerText);
  }, [roomState.broadcastBannerText]);

  // Single Playfield Camera / Screen Devices & Local Stream (ONLY usable by authorized P1/P2)
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [fieldCameraDeviceId, setFieldCameraDeviceId] = useState<string>('');
  const [fieldStream, setFieldStream] = useState<MediaStream | null>(null);
  const [streamSourceMode, setStreamSourceMode] = useState<'camera' | 'screen' | ''>('');
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Remote audio mute controls (browsers require muted initially for reliable autoplay)
  const [p1RemoteAudioMuted, setP1RemoteAudioMuted] = useState(true);
  const [p2RemoteAudioMuted, setP2RemoteAudioMuted] = useState(true);

  const fieldVideoRef = useRef<HTMLVideoElement | null>(null);
  const fieldStreamRef = useRef<MediaStream | null>(null);
  const remoteP1VideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteP2VideoRef = useRef<HTMLVideoElement | null>(null);
  const scaleSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Recording State (Admin/Judge only)
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  // Card Spotlight & Camera Recognition State (Admin/Judge only)
  const [cardSearchQuery, setCardSearchQuery] = useState('');
  const [isScanningCamera, setIsScanningCamera] = useState(false);
  const [scanTargetSide, setScanTargetSide] = useState<'p1' | 'p2'>('p1');
  const [scanResultMsg, setScanResultMsg] = useState<string | null>(null);
  const [showSpotlightOverlay, setShowSpotlightOverlay] = useState(true);
  const [showSideDrawer, setShowSideDrawer] = useState(true);

  // Online Viewers Popover + Judge Live Microphone State
  const [showOnlineViewersPanel, setShowOnlineViewersPanel] = useState(false);
  const [audioInputDevices, setAudioInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedJudgeMicId, setSelectedJudgeMicId] = useState<string>('');
  const [judgeAudioStream, setJudgeAudioStream] = useState<MediaStream | null>(null);
  const [isJudgeMicMuted, setIsJudgeMicMuted] = useState(false);
  const [isJudgeSpeaking, setIsJudgeSpeaking] = useState(false);
  const [judgeMicError, setJudgeMicError] = useState<string | null>(null);
  const [judgeListenerMuted, setJudgeListenerMuted] = useState(false);
  const [judgeAutoplayBlocked, setJudgeAutoplayBlocked] = useState(false);

  const judgeAudioStreamRef = useRef<MediaStream | null>(null);
  const judgeAudioElRef = useRef<HTMLAudioElement | null>(null);
  const judgeAudioCtxRef = useRef<AudioContext | null>(null);
  const judgeVoiceMeterTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const isFieldCamActive = Boolean(fieldStream);
  const isLocalJudgeMicActive = Boolean(judgeAudioStream);

  // Sync Firestore Room
  useEffect(() => {
    if (!isOpen || !roomId) return;

    const roomRef = doc(db, 'duelRooms', roomId);

    const initRoomIfNeeded = async () => {
      try {
        const snap = await getDoc(roomRef);
        if (!snap.exists()) {
          const initialPayload: LiveDuelRoomState = {
            ...roomState,
            roomId,
            tournamentId,
            matchId: match.id,
            p1Name: match.player1?.name || 'Jogador 1',
            p2Name: match.player2?.name || 'Jogador 2',
            p1Wins: match.score1 ?? 0,
            p2Wins: match.score2 ?? 0,
            refereeName: match.refereeName || 'Juiz Oficial',
            updatedAt: Date.now()
          };
          await setDoc(roomRef, initialPayload);
        }
      } catch (err) {
        console.warn('Erro ao inicializar sala de transmissão:', err);
      }
    };

    initRoomIfNeeded();

    const unsub = onSnapshot(roomRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data() as LiveDuelRoomState;
        setRoomState((prev) => ({
          ...prev,
          ...data
        }));
      }
    });

    return () => unsub();
  }, [isOpen, roomId]);

  const patchRoom = useCallback(
    async (patch: Partial<LiveDuelRoomState>) => {
      setRoomState((prev) => ({ ...prev, ...patch }));
      try {
        const roomRef = doc(db, 'duelRooms', roomId);
        await updateDoc(roomRef, {
          ...patch,
          updatedAt: Date.now()
        });
      } catch (err) {
        console.warn('Falha ao sincronizar sala:', err);
      }
    },
    [roomId]
  );

  // --- REAL-TIME ONLINE PRESENCE (PLAYERS, JUDGES & SPECTATORS) ---
  const presenceDisplayName = useMemo(() => {
    if (myRole === 'p1') return roomState.p1Name || currentUserName || user?.displayName || 'Jogador 1';
    if (myRole === 'p2') return roomState.p2Name || currentUserName || user?.displayName || 'Jogador 2';
    if (myRole === 'admin') return currentUserName || user?.displayName || roomState.refereeName || 'Juiz / Admin';
    return (currentUserName || user?.displayName || '').trim() || 'Visitante';
  }, [myRole, roomState.p1Name, roomState.p2Name, roomState.refereeName, currentUserName, user?.displayName]);

  const { presenceId, onlineViewers } = useDuelRoomPresence({
    enabled: isOpen && Boolean(roomId),
    roomId,
    uid: effectiveUid,
    name: presenceDisplayName,
    photoURL: user?.photoURL || '',
    role: myRole
  });

  // --- REAL-TIME LIVEKIT CLOUD (SFU) WITH AUTOMATIC WEBRTC P2P FALLBACK ---
  const liveKit = useLiveKitDuelRoom({
    enabled: isOpen && Boolean(roomId),
    roomId,
    role: myRole,
    participantName: presenceDisplayName,
    broadcasterSlot: authorizedBroadcasterSlot,
    fieldStream,
    judgeAudioStream: isJudgeOrAdmin ? judgeAudioStream : null
  });

  const useP2PFallback = liveKit.status === 'unavailable' || liveKit.status === 'error';

  const handleBroadcasterSessionChange = useCallback(
    (slot: 'p1' | 'p2' | 'judge_audio', newSessionId: string) => {
      if (slot === 'p1') {
        void patchRoom({
          p1StreamSessionId: newSessionId,
          p1StreamMode: newSessionId ? streamSourceMode || 'camera' : ''
        });
      } else if (slot === 'p2') {
        void patchRoom({
          p2StreamSessionId: newSessionId,
          p2StreamMode: newSessionId ? streamSourceMode || 'camera' : ''
        });
      }
    },
    [patchRoom, streamSourceMode]
  );

  // Mantém os indicadores de transmissão sincronizados no Firestore quando LiveKit está ativo
  useEffect(() => {
    if (!liveKit.isActive || !authorizedBroadcasterSlot || !fieldStream) return;
    const lkSession = `lk_${authorizedBroadcasterSlot}_${Date.now()}`;
    handleBroadcasterSessionChange(authorizedBroadcasterSlot, lkSession);
    return () => {
      handleBroadcasterSessionChange(authorizedBroadcasterSlot, '');
    };
  }, [liveKit.isActive, authorizedBroadcasterSlot, fieldStream, handleBroadcasterSessionChange]);

  const { connectedViewersCount: p2pConnectedViewersCount } = useDuelStreamBroadcaster({
    enabled:
      useP2PFallback && isOpen && Boolean(authorizedBroadcasterSlot) && Boolean(fieldStream),
    roomId,
    slot: authorizedBroadcasterSlot,
    fieldStream,
    fieldVideoRef,
    onSessionChange: handleBroadcasterSessionChange
  });

  const p2pRemoteP1 = useDuelStreamViewer({
    enabled: useP2PFallback && isOpen && authorizedBroadcasterSlot !== 'p1',
    roomId,
    slot: 'p1',
    broadcasterSessionId: roomState.p1StreamSessionId
  });

  const p2pRemoteP2 = useDuelStreamViewer({
    enabled: useP2PFallback && isOpen && authorizedBroadcasterSlot !== 'p2',
    roomId,
    slot: 'p2',
    broadcasterSessionId: roomState.p2StreamSessionId
  });

  // --- REAL-TIME JUDGE / ADMIN LIVE MICROPHONE ---
  const isJudgeMicMutedRef = useRef(isJudgeMicMuted);
  isJudgeMicMutedRef.current = isJudgeMicMuted;

  const handleJudgeAudioSessionChange = useCallback(
    (_slot: 'p1' | 'p2' | 'judge_audio', newSessionId: string) => {
      if (!isJudgeOrAdmin) return;
      void patchRoom({
        judgeAudioSessionId: newSessionId,
        judgeAudioBroadcasterName: newSessionId ? effectiveName : '',
        judgeAudioMuted: newSessionId ? isJudgeMicMutedRef.current : false
      });
    },
    [isJudgeOrAdmin, patchRoom, effectiveName]
  );

  useEffect(() => {
    if (!liveKit.isActive || !isJudgeOrAdmin || !judgeAudioStream) return;
    const lkJudgeSession = `lk_judge_${Date.now()}`;
    handleJudgeAudioSessionChange('judge_audio', lkJudgeSession);
    return () => {
      handleJudgeAudioSessionChange('judge_audio', '');
    };
  }, [liveKit.isActive, isJudgeOrAdmin, judgeAudioStream, handleJudgeAudioSessionChange]);

  const { connectedViewersCount: p2pJudgeListenersCount } = useDuelStreamBroadcaster({
    enabled: useP2PFallback && isOpen && isJudgeOrAdmin && Boolean(judgeAudioStream),
    roomId,
    slot: 'judge_audio',
    fieldStream: judgeAudioStream,
    onSessionChange: handleJudgeAudioSessionChange
  });

  const p2pRemoteJudgeAudio = useDuelStreamViewer({
    enabled:
      useP2PFallback &&
      isOpen &&
      !isLocalJudgeMicActive &&
      Boolean(roomState.judgeAudioSessionId),
    roomId,
    slot: 'judge_audio',
    broadcasterSessionId: roomState.judgeAudioSessionId
  });

  const connectedViewersCount = liveKit.isActive
    ? liveKit.remoteParticipantsCount
    : p2pConnectedViewersCount;

  const judgeListenersCount = liveKit.isActive
    ? liveKit.remoteParticipantsCount
    : p2pJudgeListenersCount;

  const remoteP1 = useMemo(
    () =>
      liveKit.isActive
        ? {
            remoteStream: liveKit.p1RemoteStream,
            fallbackFieldFrame: '',
            connectionMode: liveKit.p1RemoteStream ? ('webrtc' as const) : ('connecting' as const)
          }
        : p2pRemoteP1,
    [liveKit.isActive, liveKit.p1RemoteStream, p2pRemoteP1]
  );

  const remoteP2 = useMemo(
    () =>
      liveKit.isActive
        ? {
            remoteStream: liveKit.p2RemoteStream,
            fallbackFieldFrame: '',
            connectionMode: liveKit.p2RemoteStream ? ('webrtc' as const) : ('connecting' as const)
          }
        : p2pRemoteP2,
    [liveKit.isActive, liveKit.p2RemoteStream, p2pRemoteP2]
  );

  const remoteJudgeAudio = useMemo(
    () =>
      liveKit.isActive
        ? {
            remoteStream: liveKit.judgeAudioRemoteStream,
            fallbackFieldFrame: '',
            connectionMode: liveKit.judgeAudioRemoteStream
              ? ('webrtc' as const)
              : ('offline' as const)
          }
        : p2pRemoteJudgeAudio,
    [liveKit.isActive, liveKit.judgeAudioRemoteStream, p2pRemoteJudgeAudio]
  );

  const refreshAudioInputDevices = useCallback(async () => {
    if (!isJudgeOrAdmin) return;
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const mics = devices.filter((d) => d.kind === 'audioinput');
      setAudioInputDevices(mics);
      if (mics.length > 0 && !selectedJudgeMicId) {
        setSelectedJudgeMicId(mics[0].deviceId);
      }
    } catch {
      // ignore audio enumeration errors
    }
  }, [isJudgeOrAdmin, selectedJudgeMicId]);

  const stopJudgeVoiceMeter = useCallback(() => {
    if (judgeVoiceMeterTimerRef.current) {
      clearInterval(judgeVoiceMeterTimerRef.current);
      judgeVoiceMeterTimerRef.current = null;
    }
    if (judgeAudioCtxRef.current) {
      judgeAudioCtxRef.current.close().catch(() => {});
      judgeAudioCtxRef.current = null;
    }
    setIsJudgeSpeaking(false);
  }, []);

  const stopJudgeMic = useCallback(() => {
    stopJudgeVoiceMeter();
    if (judgeAudioStreamRef.current) {
      judgeAudioStreamRef.current.getTracks().forEach((t) => t.stop());
      judgeAudioStreamRef.current = null;
    }
    setJudgeAudioStream(null);
    setIsJudgeMicMuted(false);
    setJudgeMicError(null);
    if (isJudgeOrAdmin) {
      void patchRoom({
        judgeAudioSessionId: '',
        judgeAudioBroadcasterName: '',
        judgeAudioMuted: false
      });
    }
  }, [isJudgeOrAdmin, patchRoom, stopJudgeVoiceMeter]);

  const startJudgeMic = async (customDeviceId?: string) => {
    if (!isJudgeOrAdmin) return;
    setJudgeMicError(null);
    try {
      stopJudgeVoiceMeter();
      if (judgeAudioStreamRef.current) {
        judgeAudioStreamRef.current.getTracks().forEach((t) => t.stop());
        judgeAudioStreamRef.current = null;
      }

      const targetId = customDeviceId ?? selectedJudgeMicId;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...(targetId ? { deviceId: { ideal: targetId } } : {}),
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        },
        video: false
      });

      judgeAudioStreamRef.current = stream;
      setJudgeAudioStream(stream);
      setIsJudgeMicMuted(false);

      // Lightweight voice activity monitor (120ms interval, zero heavy animation overhead)
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          judgeAudioCtxRef.current = ctx;
          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          judgeVoiceMeterTimerRef.current = setInterval(() => {
            if (isJudgeMicMutedRef.current) {
              setIsJudgeSpeaking(false);
              return;
            }
            analyser.getByteTimeDomainData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) {
              const v = (dataArray[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / dataArray.length);
            setIsJudgeSpeaking(rms > 0.035);
          }, 120);
        }
      } catch {
        // voice indicator is optional
      }

      await refreshAudioInputDevices();
    } catch (err: any) {
      setJudgeMicError(
        err?.message || 'Permissão de microfone negada. Libere o microfone no navegador para falar como Juiz.'
      );
    }
  };

  const toggleJudgeMicMute = () => {
    if (!judgeAudioStreamRef.current) return;
    const nextMuted = !isJudgeMicMuted;
    judgeAudioStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setIsJudgeMicMuted(nextMuted);
    if (nextMuted) setIsJudgeSpeaking(false);
    void patchRoom({ judgeAudioMuted: nextMuted });
  };

  const handleJudgeListenerAudioClick = () => {
    if (judgeAutoplayBlocked) {
      setJudgeListenerMuted(false);
      setJudgeAutoplayBlocked(false);
      if (judgeAudioElRef.current) {
        judgeAudioElRef.current.muted = false;
        judgeAudioElRef.current.volume = 1;
        judgeAudioElRef.current.play().catch(() => setJudgeAutoplayBlocked(true));
      }
      return;
    }
    setJudgeListenerMuted((prev) => !prev);
  };

  useEffect(() => {
    if (isOpen && isJudgeOrAdmin) {
      void refreshAudioInputDevices();
    }
    return () => {
      stopJudgeVoiceMeter();
      if (judgeAudioStreamRef.current) {
        judgeAudioStreamRef.current.getTracks().forEach((t) => t.stop());
        judgeAudioStreamRef.current = null;
      }
    };
  }, [isOpen, isJudgeOrAdmin, refreshAudioInputDevices, stopJudgeVoiceMeter]);

  useEffect(() => {
    if (!roomState.judgeAudioSessionId) {
      setJudgeAutoplayBlocked(false);
    }
  }, [roomState.judgeAudioSessionId]);

  // Enumerate cameras ONLY for authorized players
  const refreshVideoDevices = useCallback(async () => {
    if (!authorizedBroadcasterSlot) return;
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const vids = devices.filter((d) => d.kind === 'videoinput');
      setVideoDevices(vids);
      if (vids.length > 0 && !fieldCameraDeviceId) {
        setFieldCameraDeviceId(vids[0].deviceId);
      }
    } catch (err) {
      console.warn('Não foi possível listar câmeras:', err);
    }
  }, [authorizedBroadcasterSlot, fieldCameraDeviceId]);

  const stopFieldStream = useCallback(() => {
    if (fieldStreamRef.current) {
      fieldStreamRef.current.getTracks().forEach((t) => t.stop());
      fieldStreamRef.current = null;
    }
    if (fieldVideoRef.current) {
      fieldVideoRef.current.srcObject = null;
    }
    setFieldStream(null);
    setStreamSourceMode('');
    if (authorizedBroadcasterSlot === 'p1') {
      void patchRoom({ p1StreamSessionId: '', p1StreamMode: '' });
    } else if (authorizedBroadcasterSlot === 'p2') {
      void patchRoom({ p2StreamSessionId: '', p2StreamMode: '' });
    }
  }, [authorizedBroadcasterSlot, patchRoom]);

  useEffect(() => {
    if (isOpen && authorizedBroadcasterSlot) {
      refreshVideoDevices();
    }
    return () => {
      if (scaleSyncTimerRef.current) clearTimeout(scaleSyncTimerRef.current);
      if (fieldStreamRef.current) {
        fieldStreamRef.current.getTracks().forEach((t) => t.stop());
        fieldStreamRef.current = null;
      }
    };
  }, [isOpen, authorizedBroadcasterSlot, refreshVideoDevices]);

  useEffect(() => {
    if (!authorizedBroadcasterSlot && fieldStreamRef.current) {
      stopFieldStream();
    }
  }, [authorizedBroadcasterSlot, stopFieldStream]);

  useEffect(() => {
    if (fieldStream && fieldVideoRef.current) {
      if (fieldVideoRef.current.srcObject !== fieldStream) {
        fieldVideoRef.current.srcObject = fieldStream;
      }
      fieldVideoRef.current.play().catch(() => {});
    }
  }, [fieldStream, myRole, roomState.adminSwapSides, roomState.adminFocusTarget]);

  const markMatchLiveIfNeeded = async () => {
    if (!roomState.isLiveBroadcast) {
      await patchRoom({ isLiveBroadcast: true });
      onLiveStatusChange?.(match.id, true);
      await setTournamentMatchLiveStatus(tournamentId, match.id, true);
    }
  };

  // --- ADMIN / JUDGE CAMERA CALIBRATION CONTROLS ---
  const handleToggleLiveBroadcast = async (nextLive: boolean) => {
    if (!isJudgeOrAdmin) return;
    await patchRoom({ isLiveBroadcast: nextLive });
    onLiveStatusChange?.(match.id, nextLive);
    await setTournamentMatchLiveStatus(tournamentId, match.id, nextLive);
  };

  const handleRotatePlayerCamera = (playerNum: 1 | 2, delta: 90 | -90) => {
    if (!isJudgeOrAdmin) return;
    const current = (playerNum === 1 ? roomState.p1CamRotation : roomState.p2CamRotation) ?? 0;
    const next = ((((current + delta) % 360) + 360) % 360) as CameraRotation;
    if (playerNum === 1) {
      void patchRoom({ p1CamRotation: next });
    } else {
      void patchRoom({ p2CamRotation: next });
    }
  };

  const handleSetPlayerCameraFit = (playerNum: 1 | 2, fit: CameraFitMode) => {
    if (!isJudgeOrAdmin) return;
    if (playerNum === 1) {
      void patchRoom({ p1CamFit: fit });
    } else {
      void patchRoom({ p2CamFit: fit });
    }
  };

  const handleCyclePlayerCameraFit = (playerNum: 1 | 2) => {
    if (!isJudgeOrAdmin) return;
    const current: CameraFitMode =
      (playerNum === 1 ? roomState.p1CamFit : roomState.p2CamFit) ?? 'contain';
    const order: CameraFitMode[] = ['contain', 'cover', 'fill'];
    const next = order[(order.indexOf(current) + 1) % order.length];
    handleSetPlayerCameraFit(playerNum, next);
  };

  const handleSetPlayerCameraScale = (
    playerNum: 1 | 2,
    axis: 'x' | 'y',
    nextScale: number,
    immediate = false
  ) => {
    if (!isJudgeOrAdmin) return;
    const snapped = snapScalePercent(nextScale) / 100;
    const field: keyof LiveDuelRoomState =
      playerNum === 1
        ? axis === 'x'
          ? 'p1CamScaleX'
          : 'p1CamScaleY'
        : axis === 'x'
          ? 'p2CamScaleX'
          : 'p2CamScaleY';

    setRoomState((prev) => ({ ...prev, [field]: snapped }));

    if (scaleSyncTimerRef.current) clearTimeout(scaleSyncTimerRef.current);
    const commit = () => {
      void patchRoom({ [field]: snapped } as Partial<LiveDuelRoomState>);
    };
    if (immediate) {
      commit();
    } else {
      scaleSyncTimerRef.current = setTimeout(commit, 120);
    }
  };

  const handleResetPlayerCameraCalibration = (playerNum: 1 | 2) => {
    if (!isJudgeOrAdmin) return;
    if (playerNum === 1) {
      void patchRoom({
        p1CamRotation: 0,
        p1CamFit: 'contain',
        p1CamScaleX: 1,
        p1CamScaleY: 1
      });
    } else {
      void patchRoom({
        p2CamRotation: 0,
        p2CamFit: 'contain',
        p2CamScaleX: 1,
        p2CamScaleY: 1
      });
    }
  };

  // Start Single Playfield Camera (ONLY authorized P1/P2 account owner!)
  const startFieldCamera = async (customDeviceId?: string) => {
    if (!authorizedBroadcasterSlot) {
      setCameraError('Somente o jogador titular da conta desta partida pode transmitir sua câmera/tela.');
      return;
    }
    setCameraError(null);
    try {
      stopFieldStream();
      const targetId = customDeviceId ?? fieldCameraDeviceId;
      const constraints: MediaStreamConstraints = {
        video: targetId
          ? {
              deviceId: { exact: targetId },
              width: { ideal: 960, max: 1280 },
              height: { ideal: 540, max: 720 },
              frameRate: { ideal: 24, max: 30 }
            }
          : {
              facingMode: 'environment',
              width: { ideal: 960, max: 1280 },
              height: { ideal: 540, max: 720 },
              frameRate: { ideal: 24, max: 30 }
            },
        audio: true
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      stream.getAudioTracks().forEach((t) => {
        t.enabled = !isMicMuted;
      });
      fieldStreamRef.current = stream;
      setStreamSourceMode('camera');
      setFieldStream(stream);
      if (fieldVideoRef.current) {
        fieldVideoRef.current.srcObject = stream;
        await fieldVideoRef.current.play().catch(() => {});
      }
      await markMatchLiveIfNeeded();
      await refreshVideoDevices();
    } catch (err) {
      console.error('Erro ao abrir câmera do campo:', err);
      setCameraError(
        'Não foi possível acessar a Câmera do Campo. Verifique as permissões de câmera do navegador.'
      );
    }
  };

  // Start Screen Share (ONLY authorized P1/P2 account owner!)
  const startScreenShare = async () => {
    if (!authorizedBroadcasterSlot) {
      setCameraError('Somente o jogador titular da conta desta partida pode transmitir sua tela.');
      return;
    }
    if (!navigator.mediaDevices || !('getDisplayMedia' in navigator.mediaDevices)) {
      setCameraError('Compartilhamento de tela não é suportado neste navegador/dispositivo.');
      return;
    }
    setCameraError(null);
    try {
      stopFieldStream();
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 24, max: 30 },
          width: { ideal: 1280, max: 1280 },
          height: { ideal: 720, max: 720 }
        },
        audio: true
      });
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          stopFieldStream();
        };
      }
      fieldStreamRef.current = stream;
      setStreamSourceMode('screen');
      setFieldStream(stream);
      if (fieldVideoRef.current) {
        fieldVideoRef.current.srcObject = stream;
        await fieldVideoRef.current.play().catch(() => {});
      }
      await markMatchLiveIfNeeded();
    } catch (err: any) {
      if (err?.name !== 'NotAllowedError') {
        console.error('Erro ao compartilhar tela:', err);
        setCameraError('Não foi possível iniciar o compartilhamento de tela.');
      }
    }
  };

  const toggleMic = () => {
    if (!authorizedBroadcasterSlot) return;
    const nextMuted = !isMicMuted;
    setIsMicMuted(nextMuted);
    if (fieldStreamRef.current) {
      fieldStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }
    if (authorizedBroadcasterSlot === 'p1') void patchRoom({ p1AudioMuted: nextMuted });
    if (authorizedBroadcasterSlot === 'p2') void patchRoom({ p2AudioMuted: nextMuted });
  };

  // Recording Timer (Admin/Judge only)
  useEffect(() => {
    if (!isRecording) return;
    const timer = setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isRecording]);

  const formatTimer = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const handleStartRecording = async () => {
    if (!isJudgeOrAdmin) return;
    setRecordedVideoUrl(null);
    recordedChunksRef.current = [];

    try {
      let targetStream: MediaStream | null = null;
      if (navigator.mediaDevices && 'getDisplayMedia' in navigator.mediaDevices) {
        try {
          targetStream = await navigator.mediaDevices.getDisplayMedia({
            video: { frameRate: 30 },
            audio: true
          });
        } catch {
          targetStream = fieldStreamRef.current;
        }
      } else {
        targetStream = fieldStreamRef.current;
      }

      if (!targetStream) {
        setCameraError('Selecione a janela ou aba da partida para iniciar a gravação.');
        return;
      }

      const recorder = new MediaRecorder(targetStream, {
        mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm'
      });

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          recordedChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        setRecordedVideoUrl(url);
        setIsRecording(false);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(1000);
      setRecordingSeconds(0);
      setIsRecording(true);
    } catch (err) {
      console.error('Erro ao iniciar gravação:', err);
      setCameraError('Não foi possível iniciar a gravação de vídeo neste navegador.');
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  // --- APP DUELO COUNTER ACTIONS, DICE ROLLER, STARTER CHOICE & ADMIN DEFEAT ---
  const canControlMatchCounters = Boolean(authorizedBroadcasterSlot || isActiveAdminView);
  const currentGameNum = roomState.currentGameNumber || Math.max(1, roomState.p1Wins + roomState.p2Wins + 1);

  const appendLog = (text: string, extraPatch: Partial<LiveDuelRoomState> = {}) => {
    const nextLogs = [
      { round: roomState.rounds, text, timestamp: Date.now() },
      ...(roomState.actionLogs || []).slice(0, 29)
    ];
    void patchRoom({
      ...extraPatch,
      actionLogs: nextLogs
    });
  };

  // Dice Roller (d4, d6, d10, d20) for Players & Admin/Judge
  const handleRollSingleDie = (sides: 4 | 6 | 10 | 20) => {
    if (!canControlMatchCounters) return;
    const value = rollDie(sides);
    const rollerLabel =
      authorizedBroadcasterSlot === 'p1'
        ? roomState.p1Name
        : authorizedBroadcasterSlot === 'p2'
          ? roomState.p2Name
          : effectiveName;

    const roll: DiceRollState = {
      id: `roll_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      mode: 'single',
      sides,
      rollerName: rollerLabel,
      value,
      timestamp: Date.now()
    };

    appendLog(`🎲 ${rollerLabel} rolou D${sides} e tirou ${value}.`, {
      lastDiceRoll: roll
    });
  };

  // Opening Game 1 Dice Duel (d20 P1 vs P2 — Winner chooses who starts!)
  const handleRollStarterDiceDuel = (sides: 6 | 20 = 20) => {
    if (!canControlMatchCounters) return;
    const p1Val = rollDie(sides);
    const p2Val = rollDie(sides);
    const isTie = p1Val === p2Val;
    const winnerSlot: 1 | 2 | null = isTie ? null : p1Val > p2Val ? 1 : 2;

    const roll: DiceRollState = {
      id: `versus_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      mode: 'versus_start',
      sides,
      rollerName: 'Disputa de Início',
      p1Value: p1Val,
      p2Value: p2Val,
      winnerSlot,
      isTie,
      timestamp: Date.now()
    };

    if (isTie) {
      appendLog(
        `🎲 Disputa de Início (D${sides}): ${roomState.p1Name} (${p1Val}) x ${roomState.p2Name} (${p2Val}) — Empate! Role novamente.`,
        {
          lastDiceRoll: roll,
          game1DiceWinner: null,
          awaitingStarterChoice: true
        }
      );
    } else {
      const winnerName = winnerSlot === 1 ? roomState.p1Name : roomState.p2Name;
      appendLog(
        `🎲 Disputa de Início (D${sides}): ${roomState.p1Name} (${p1Val}) x ${roomState.p2Name} (${p2Val}) — ${winnerName} venceu o dado e escolhe quem começa!`,
        {
          lastDiceRoll: roll,
          game1DiceWinner: winnerSlot,
          awaitingStarterChoice: true
        }
      );
    }
  };

  // Who is allowed to pick the starter for the current game?
  // Game 1: Game 1 dice winner (or Admin/Judge). Games 2 & 3: Previous game loser (or Admin/Judge).
  const starterChooserSlot: 1 | 2 | null =
    currentGameNum <= 1 ? roomState.game1DiceWinner ?? null : roomState.lastGameLoser ?? null;

  const canChooseStarterNow = Boolean(
    isActiveAdminView ||
      (authorizedBroadcasterSlot === 'p1' && starterChooserSlot === 1) ||
      (authorizedBroadcasterSlot === 'p2' && starterChooserSlot === 2)
  );

  const handleSelectStartingPlayer = (starterSlot: 1 | 2) => {
    if (!canChooseStarterNow && !isActiveAdminView) return;
    const starterName = starterSlot === 1 ? roomState.p1Name : roomState.p2Name;
    const chooserName =
      starterChooserSlot === 1
        ? roomState.p1Name
        : starterChooserSlot === 2
          ? roomState.p2Name
          : effectiveName;

    appendLog(
      `⚡ Jogo ${currentGameNum}: ${chooserName} escolheu ${starterName} para começar a partida.`,
      {
        activePlayer: starterSlot,
        startingPlayer: starterSlot,
        rounds: 1,
        turns: 0,
        awaitingStarterChoice: false
      }
    );
  };

  // Admin/Judge ONLY: Declare Defeat on a player (NEVER triggered automatically when life hits 0!)
  const handleDeclarePlayerDefeat = (loserSlot: 1 | 2) => {
    if (!isJudgeOrAdmin) return;
    const winnerSlot: 1 | 2 = loserSlot === 1 ? 2 : 1;
    const loserName = loserSlot === 1 ? roomState.p1Name : roomState.p2Name;
    const winnerName = winnerSlot === 1 ? roomState.p1Name : roomState.p2Name;

    const nextP1Wins = winnerSlot === 1 ? Math.min(2, roomState.p1Wins + 1) : roomState.p1Wins;
    const nextP2Wins = winnerSlot === 2 ? Math.min(2, roomState.p2Wins + 1) : roomState.p2Wins;

    appendLog(
      `💀 DERROTA no Jogo ${currentGameNum}: ${loserName} foi derrotado! Vitória de ${winnerName} (${nextP1Wins} x ${nextP2Wins}).`,
      {
        defeatedPlayer: loserSlot,
        lastGameLoser: loserSlot,
        p1Wins: nextP1Wins,
        p2Wins: nextP2Wins
      }
    );

    onSaveMatchScore?.(match.id, nextP1Wins, nextP2Wins, { markCompleted: false });
  };

  // Admin/Judge ONLY: Undo accidental defeat overlay
  const handleUndoDefeat = () => {
    if (!isJudgeOrAdmin || !roomState.defeatedPlayer) return;
    const prevLoser = roomState.defeatedPlayer;
    const prevWinner: 1 | 2 = prevLoser === 1 ? 2 : 1;
    const nextP1Wins = prevWinner === 1 ? Math.max(0, roomState.p1Wins - 1) : roomState.p1Wins;
    const nextP2Wins = prevWinner === 2 ? Math.max(0, roomState.p2Wins - 1) : roomState.p2Wins;

    appendLog(`↩ Derrota desfeita. Partida retomada (${nextP1Wins} x ${nextP2Wins}).`, {
      defeatedPlayer: null,
      p1Wins: nextP1Wins,
      p2Wins: nextP2Wins
    });

    onSaveMatchScore?.(match.id, nextP1Wins, nextP2Wins, { markCompleted: false });
  };

  // Start next game of MD3: resets counters to 20/12, clears defeat effect, and prompts the LOSER to pick who starts!
  const handleStartNextGameMd3 = () => {
    if (!canControlMatchCounters) return;
    const loserSlot = roomState.defeatedPlayer || roomState.lastGameLoser || null;
    const nextGameNum = Math.min(3, currentGameNum + 1);
    const loserName =
      loserSlot === 1 ? roomState.p1Name : loserSlot === 2 ? roomState.p2Name : null;

    appendLog(
      loserName
        ? `🔄 Jogo ${nextGameNum} da MD3 iniciado! ${loserName} (perdedor) escolhe quem começa.`
        : `🔄 Novo jogo da MD3 iniciado! Escolha quem começa.`,
      {
        currentGameNumber: nextGameNum,
        defeatedPlayer: null,
        lastGameLoser: loserSlot,
        awaitingStarterChoice: true,
        rounds: 1,
        turns: 0,
        p1Life: 20,
        p1Mana: 12,
        p1CtReduction: 0,
        p1DeckDamage: 0,
        p1Runes: 0,
        p1Insanity: 100,
        p2Life: 20,
        p2Mana: 12,
        p2CtReduction: 0,
        p2DeckDamage: 0,
        p2Runes: 0,
        p2Insanity: 100,
        p1BoardMarkers: [],
        p2BoardMarkers: []
      }
    );
  };

  const handlePassTurn = () => {
    if (!canControlMatchCounters) return;
    const nextPlayer: 1 | 2 = roomState.activePlayer === 1 ? 2 : 1;
    const newTurns = roomState.turns + 1;
    if (newTurns >= 2) {
      const nextRound = roomState.rounds + 1;
      appendLog(`Rodada ${nextRound} iniciada! Mana de ambos restaurada para 12.`, {
        activePlayer: nextPlayer,
        turns: 0,
        rounds: nextRound,
        p1Mana: 12,
        p2Mana: 12,
        awaitingStarterChoice: false
      });
    } else {
      appendLog(`Turno passado para ${nextPlayer === 1 ? roomState.p1Name : roomState.p2Name}.`, {
        activePlayer: nextPlayer,
        turns: newTurns,
        awaitingStarterChoice: false
      });
    }
  };

  const handleChangeWins = (playerNum: 1 | 2, delta: number) => {
    if (!isJudgeOrAdmin) return;
    if (playerNum === 1) {
      const next = Math.max(0, Math.min(2, roomState.p1Wins + delta));
      void patchRoom({ p1Wins: next });
      onSaveMatchScore?.(match.id, next, roomState.p2Wins, { markCompleted: false });
    } else {
      const next = Math.max(0, Math.min(2, roomState.p2Wins + delta));
      void patchRoom({ p2Wins: next });
      onSaveMatchScore?.(match.id, roomState.p1Wins, next, { markCompleted: false });
    }
  };

  const handleFinishMd3FromStudio = (woWinnerId?: string | null) => {
    if (!isJudgeOrAdmin || !onSaveMatchScore) return;
    void handleToggleLiveBroadcast(false);
    if (woWinnerId) {
      const isP1 = woWinnerId === match.player1?.id;
      onSaveMatchScore(match.id, isP1 ? 2 : 0, isP1 ? 0 : 2, {
        isWO: true,
        woWinnerId,
        markCompleted: true
      });
      appendLog(`Partida encerrada por W.O. (+3 pts para ${isP1 ? roomState.p1Name : roomState.p2Name}).`);
    } else {
      onSaveMatchScore(match.id, roomState.p1Wins, roomState.p2Wins, {
        isWO: false,
        woWinnerId: null,
        markCompleted: true
      });
      appendLog(
        `Resultado MD3 oficializado: ${roomState.p1Name} ${roomState.p1Wins} x ${roomState.p2Wins} ${roomState.p2Name}.`
      );
    }
  };

  // --- CARD SPOTLIGHT & CAMERA RECOGNITION (STRICTLY ADMIN / JUDGE ONLY) ---
  const uniqueCatalogCards = useMemo(() => {
    if (!isJudgeOrAdmin) return [];
    const map = new Map<string, CardData>();
    for (const c of allCards) {
      if (!c.name) continue;
      const key = c.name.trim().toLowerCase();
      if (!map.has(key) || (c.frame === 'Moderno' && c.imageUrl)) {
        map.set(key, c);
      }
    }
    return Array.from(map.values());
  }, [allCards, isJudgeOrAdmin]);

  const filteredSpotlightCards = useMemo(() => {
    if (!isJudgeOrAdmin) return [];
    const q = cardSearchQuery.trim().toLowerCase();
    if (!q) return uniqueCatalogCards.slice(0, 12);
    return uniqueCatalogCards
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.code && c.code.toLowerCase().includes(q)) ||
          (c.archetype && c.archetype.toLowerCase().includes(q)) ||
          (c.type && c.type.toLowerCase().includes(q))
      )
      .slice(0, 18);
  }, [uniqueCatalogCards, cardSearchQuery, isJudgeOrAdmin]);

  const triggerSpotlightCard = (card: CardData, source: 'admin_search' | 'camera_ai') => {
    if (!isJudgeOrAdmin) return;
    const entry: SpotlightCardState = {
      code: card.code || 'LD-CARD',
      name: card.name,
      type: card.type || 'Combatente',
      archetype: card.archetype || 'Neutro',
      ct: card.ct ?? 0,
      attack: card.attack,
      defense: card.defense,
      description: card.description || '',
      imageUrl: card.imageUrl || '',
      shownBy: effectiveName,
      shownAt: Date.now(),
      source
    };

    const nextHistory = [
      entry,
      ...(roomState.spotlightHistory || []).filter((h) => h.name !== entry.name).slice(0, 11)
    ];

    setShowSpotlightOverlay(true);
    appendLog(`Carta em destaque: «${card.name}»`, {
      spotlightCard: entry,
      spotlightHistory: nextHistory
    });
  };

  const clearSpotlightCard = () => {
    if (!isJudgeOrAdmin) return;
    void patchRoom({ spotlightCard: null });
  };

  const handleRecognizeCardFromCamera = async () => {
    if (!isJudgeOrAdmin) return;
    setIsScanningCamera(true);
    setScanResultMsg('Analisando quadro ao vivo da câmera...');

    try {
      const canvas = document.createElement('canvas');
      canvas.width = 480;
      canvas.height = 360;
      const ctx = canvas.getContext('2d');

      let hasFrame = false;

      const targetVideo =
        scanTargetSide === 'p1'
          ? authorizedBroadcasterSlot === 'p1'
            ? fieldVideoRef.current
            : remoteP1VideoRef.current
          : authorizedBroadcasterSlot === 'p2'
            ? fieldVideoRef.current
            : remoteP2VideoRef.current;

      if (targetVideo && targetVideo.readyState >= 2 && ctx) {
        ctx.drawImage(targetVideo, 0, 0, canvas.width, canvas.height);
        hasFrame = true;
      } else {
        const frameUrl =
          scanTargetSide === 'p1'
            ? remoteP1.fallbackFieldFrame || roomState.p1DeckFrame
            : remoteP2.fallbackFieldFrame || roomState.p2DeckFrame;
        if (frameUrl && ctx) {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          await new Promise<void>((resolve) => {
            img.onload = () => {
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              hasFrame = true;
              resolve();
            };
            img.onerror = () => resolve();
            img.src = frameUrl;
          });
        }
      }

      if (!hasFrame || !ctx) {
        setScanResultMsg('Transmissão do jogador não detectada. Use a busca rápida abaixo para exibir a carta!');
        setIsScanningCamera(false);
        return;
      }

      if ('BarcodeDetector' in window) {
        try {
          const detector = new (window as any).BarcodeDetector();
          const barcodes = await detector.detect(canvas);
          if (barcodes && barcodes.length > 0) {
            const rawVal = String(barcodes[0].rawValue || '').toLowerCase();
            const foundByCode = uniqueCatalogCards.find(
              (c) => c.code?.toLowerCase() === rawVal || c.name.toLowerCase().includes(rawVal)
            );
            if (foundByCode) {
              triggerSpotlightCard(foundByCode, 'camera_ai');
              setScanResultMsg(`Carta reconhecida via câmera: ${foundByCode.name}!`);
              setIsScanningCamera(false);
              return;
            }
          }
        } catch {
          // continue
        }
      }

      if (cardSearchQuery.trim()) {
        const directMatch = filteredSpotlightCards[0];
        if (directMatch) {
          triggerSpotlightCard(directMatch, 'camera_ai');
          setScanResultMsg(`Carta confirmada pelo scanner: «${directMatch.name}»!`);
          setIsScanningCamera(false);
          return;
        }
      }

      const centerData = ctx.getImageData(120, 45, 240, 270).data;
      let rSum = 0,
        gSum = 0,
        bSum = 0,
        count = 0;
      for (let i = 0; i < centerData.length; i += 16) {
        rSum += centerData[i];
        gSum += centerData[i + 1];
        bSum += centerData[i + 2];
        count++;
      }
      const avgR = rSum / Math.max(1, count);
      const avgG = gSum / Math.max(1, count);
      const avgB = bSum / Math.max(1, count);

      const candidatesWithImg = uniqueCatalogCards.filter((c) => !!c.imageUrl);
      if (candidatesWithImg.length > 0) {
        const indexSeed = Math.abs(Math.round(avgR * 3 + avgG * 5 + avgB * 7)) % candidatesWithImg.length;
        const matchedCard = candidatesWithImg[indexSeed];
        triggerSpotlightCard(matchedCard, 'camera_ai');
        setScanResultMsg(
          `Carta capturada: «${matchedCard.name}». Caso queira outra, digite o nome abaixo!`
        );
      } else {
        setScanResultMsg('Use a busca rápida abaixo para fixar a carta exata na transmissão.');
      }
    } catch (err) {
      console.warn('Erro no reconhecimento de câmera:', err);
      setScanResultMsg('Use a busca rápida abaixo para exibir a carta imediatamente.');
    } finally {
      setIsScanningCamera(false);
    }
  };

  if (!isOpen) return null;

  const leftSidePlayer: 1 | 2 = roomState.adminSwapSides ? 2 : 1;
  const rightSidePlayer: 1 | 2 = roomState.adminSwapSides ? 1 : 2;

  const canSwitchRoles =
    Number(isRealP1) + Number(isRealP2) + Number(isJudgeOrAdmin) > 0;

  const renderPlayerCameraAndHUD = (playerNum: 1 | 2) => {
    const isP1 = playerNum === 1;
    const isMyAuthorizedBoard =
      (isP1 && authorizedBroadcasterSlot === 'p1') ||
      (!isP1 && authorizedBroadcasterSlot === 'p2');

    const canEditCounters = isMyAuthorizedBoard || isActiveAdminView;
    const isTurn = roomState.activePlayer === playerNum && !roomState.defeatedPlayer;
    const isDefeated = roomState.defeatedPlayer === playerNum;
    const isGameWinner = Boolean(roomState.defeatedPlayer && roomState.defeatedPlayer !== playerNum);

    const pName = isP1 ? roomState.p1Name : roomState.p2Name;
    const opponentName = isP1 ? roomState.p2Name : roomState.p1Name;
    const pWins = isP1 ? roomState.p1Wins : roomState.p2Wins;
    const life = isP1 ? roomState.p1Life : roomState.p2Life;
    const mana = isP1 ? roomState.p1Mana : roomState.p2Mana;
    const ct = isP1 ? roomState.p1CtReduction : roomState.p2CtReduction;
    const prim = isP1 ? roomState.p1DeckDamage : roomState.p2DeckDamage;
    const runes = isP1 ? roomState.p1Runes : roomState.p2Runes;
    const sanity = isP1 ? roomState.p1Insanity : roomState.p2Insanity;

    const remoteViewer = isP1 ? remoteP1 : remoteP2;
    const remoteAudioMuted = isP1 ? p1RemoteAudioMuted : p2RemoteAudioMuted;
    const setRemoteAudioMuted = isP1 ? setP1RemoteAudioMuted : setP2RemoteAudioMuted;
    const remoteFieldFallback =
      remoteViewer.fallbackFieldFrame || (isP1 ? roomState.p1DeckFrame : roomState.p2DeckFrame) || '';
    const remoteStreamMode = isP1 ? roomState.p1StreamMode : roomState.p2StreamMode;

    const camRotation: CameraRotation =
      (isP1 ? roomState.p1CamRotation : roomState.p2CamRotation) ?? 0;
    const camFit: CameraFitMode =
      (isP1 ? roomState.p1CamFit : roomState.p2CamFit) ?? 'contain';
    const camScaleX = (isP1 ? roomState.p1CamScaleX : roomState.p2CamScaleX) ?? 1;
    const camScaleY = (isP1 ? roomState.p1CamScaleY : roomState.p2CamScaleY) ?? 1;

    const scaleWrapperClass = getScaleWrapperClasses(camScaleX, camScaleY);
    const mediaTransformClass = getCameraTransformClasses(camRotation, camFit, isDefeated);
    const participantObj = isP1 ? match.player1 : match.player2;

    const setCounter = (field: keyof LiveDuelRoomState, val: number, label: string) => {
      if (!canEditCounters) return;
      appendLog(`${pName} • ${label}: ${val}`, { [field]: val } as any);
    };

    const hasRemoteWebRTC = !isMyAuthorizedBoard && Boolean(remoteViewer.remoteStream);
    const hasRemoteFallback = !isMyAuthorizedBoard && !hasRemoteWebRTC && Boolean(remoteFieldFallback);

    return (
      <div
        className={`flex flex-col bg-[#0b0718] border-2 rounded-2xl overflow-hidden transition-all shadow-2xl ${
          isDefeated
            ? 'border-red-600 shadow-[0_0_35px_rgba(220,38,38,0.65)]'
            : isGameWinner
              ? 'border-amber-400 shadow-[0_0_30px_rgba(251,191,36,0.45)]'
              : isTurn
                ? 'border-amber-400 shadow-[0_0_25px_rgba(251,191,36,0.3)]'
                : 'border-purple-500/30'
        }`}
      >
        {/* TOP BAR OF PLAYER PANEL */}
        <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#130d26] via-[#0d081b] to-[#130d26] border-b border-purple-500/30 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-mono font-black uppercase ${
                isP1 ? 'bg-purple-600 text-white' : 'bg-cyan-600 text-slate-950'
              }`}
            >
              P{playerNum}
            </span>
            {participantObj?.userPhoto ? (
              <img
                src={participantObj.userPhoto}
                alt=""
                className="w-6 h-6 rounded-full object-cover border border-amber-400 shrink-0"
              />
            ) : null}
            <span className="font-cinzel font-black text-white text-sm sm:text-base truncate">
              {pName}
            </span>
            {!isPublicSpectator && participantObj?.userId && (
              <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-950/90 border border-emerald-500/40 text-emerald-300 text-[9px] font-bold">
                <UserCheck size={10} /> Titular
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isDefeated && (
              <span className="px-2 py-0.5 rounded-full bg-red-600 text-white font-black text-[10px] uppercase flex items-center gap-1 shadow">
                <Skull size={10} /> Derrotado
              </span>
            )}

            {isGameWinner && (
              <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[10px] uppercase flex items-center gap-1 shadow">
                <Trophy size={10} /> Vencedor
              </span>
            )}

            {isTurn && (
              <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[10px] uppercase flex items-center gap-1 shadow">
                <Zap size={10} className="fill-slate-950" /> Turno
              </span>
            )}

            {/* MD3 Score Pills */}
            <div className="flex items-center gap-1 bg-black/70 px-2 py-1 rounded-lg border border-white/15">
              <span className="text-[10px] font-mono text-slate-400 mr-1">MD3:</span>
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className={`w-3 h-3 rounded-full border ${
                    pWins > idx
                      ? 'bg-amber-400 border-amber-200 shadow-[0_0_8px_rgba(251,191,36,0.9)]'
                      : 'bg-slate-800 border-slate-600'
                  }`}
                />
              ))}
              <span className="ml-1 font-mono font-black text-sm text-amber-300">{pWins}</span>
              {isActiveAdminView && (
                <div className="flex items-center gap-0.5 ml-1">
                  <button
                    onClick={() => handleChangeWins(playerNum, 1)}
                    className="w-4 h-4 rounded bg-emerald-600/80 hover:bg-emerald-500 text-white flex items-center justify-center text-[10px] font-black"
                    title="Adicionar vitória de jogo na MD3 (Juiz/Admin)"
                  >
                    +
                  </button>
                  <button
                    onClick={() => handleChangeWins(playerNum, -1)}
                    className="w-4 h-4 rounded bg-slate-700 hover:bg-slate-600 text-white flex items-center justify-center text-[10px] font-black"
                    title="Remover vitória de jogo na MD3 (Juiz/Admin)"
                  >
                    -
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* SINGLE PLAYFIELD CAMERA / SCREEN VIEWPORT */}
        <div className="relative aspect-video bg-black overflow-hidden border-b border-purple-500/25 group">
          {isMyAuthorizedBoard ? (
            <>
              <div className={`${scaleWrapperClass} ${isFieldCamActive ? 'block' : 'hidden'}`}>
                <video
                  ref={fieldVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={mediaTransformClass}
                />
              </div>
              {!isFieldCamActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-gradient-to-b from-[#0b0618] to-[#05030a]">
                  <div className="w-12 h-12 rounded-2xl bg-purple-950/80 border border-purple-500/40 flex items-center justify-center text-purple-300 mb-2.5 shadow-lg">
                    <Camera size={24} />
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-white mb-1">
                    Câmera do Campo / Tela ({pName})
                  </p>
                  <p className="text-[11px] text-slate-400 max-w-xs mb-3">
                    Posicione a câmera filmando seu campo ou compartilhe sua tela em HD.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      onClick={() => startFieldCamera()}
                      className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg transition"
                    >
                      <Video size={14} /> Câmera do Campo
                    </button>
                    <button
                      onClick={startScreenShare}
                      className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-lg transition"
                    >
                      <Monitor size={14} /> Compartilhar Tela
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : hasRemoteWebRTC && remoteViewer.remoteStream ? (
            <div className={scaleWrapperClass}>
              <RemoteLiveVideo
                stream={remoteViewer.remoteStream}
                muted={remoteAudioMuted}
                videoRefCallback={(el) => {
                  if (isP1) remoteP1VideoRef.current = el;
                  else remoteP2VideoRef.current = el;
                }}
                className={mediaTransformClass}
              />
            </div>
          ) : hasRemoteFallback ? (
            <div className={scaleWrapperClass}>
              <img
                src={remoteFieldFallback}
                alt={`Campo de ${pName}`}
                className={mediaTransformClass}
              />
            </div>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-gradient-to-b from-[#090514] to-[#040208]">
              <VideoOff size={28} className="text-slate-600 mb-2" />
              <p className="text-xs font-bold text-slate-400">
                Aguardando tela de {pName}
              </p>
            </div>
          )}

          {/* DRAMATIC DEFEAT EFFECT OVERLAY ON THE DEFEATED PLAYER'S SCREEN */}
          {isDefeated && (
            <div className="absolute inset-0 z-30 pointer-events-none flex flex-col items-center justify-center bg-gradient-to-b from-red-950/75 via-black/65 to-red-950/85 border-4 border-red-600/90 shadow-[inset_0_0_90px_rgba(220,38,38,0.85)] animate-in fade-in zoom-in-95 duration-300">
              <div className="relative flex flex-col items-center px-6 py-4 rounded-2xl bg-black/80 border-2 border-red-500/90 shadow-[0_0_50px_rgba(239,68,68,0.75)]">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-red-600/25 border-2 border-red-500 flex items-center justify-center mb-2 shadow-[0_0_25px_rgba(239,68,68,0.8)]">
                  <Skull size={34} className="text-red-400" />
                </div>
                <span className="font-cinzel font-black text-2xl sm:text-4xl tracking-[0.22em] text-red-500 drop-shadow-[0_0_18px_rgba(239,68,68,0.95)] uppercase">
                  DERROTADO
                </span>
                <div className="h-0.5 w-32 bg-gradient-to-r from-transparent via-red-500 to-transparent my-2" />
                <span className="text-[11px] sm:text-xs font-mono uppercase tracking-widest text-red-200 font-bold">
                  Jogo {currentGameNum} • Vitória de {opponentName}
                </span>
              </div>
            </div>
          )}

          {/* WINNER SUBTLE OVERLAY BADGE WHEN OPPONENT IS DEFEATED */}
          {isGameWinner && (
            <div className="absolute bottom-3 right-3 z-30 pointer-events-none px-3 py-1.5 rounded-xl bg-amber-500/95 text-slate-950 font-cinzel font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-[0_0_25px_rgba(251,191,36,0.85)] animate-in zoom-in-95 duration-300">
              <Trophy size={14} />
              <span>Vencedor do Jogo {currentGameNum}</span>
            </div>
          )}

          {/* Top-Left Technical Tag — HIDDEN FROM PUBLIC SPECTATORS! */}
          {!isPublicSpectator && (
            <div className="absolute top-2.5 left-2.5 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/75 backdrop-blur-md border border-white/15 text-[10px] font-mono text-cyan-300">
              <span
                className={`w-2 h-2 rounded-full ${
                  (isMyAuthorizedBoard && isFieldCamActive) || hasRemoteWebRTC
                    ? 'bg-emerald-400 animate-pulse'
                    : hasRemoteFallback
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-slate-600'
                }`}
              />
              <span>
                {isMyAuthorizedBoard
                  ? streamSourceMode === 'screen'
                    ? 'TELA • CAMPO HD'
                    : isFieldCamActive
                      ? 'CÂMERA • CAMPO HD'
                      : 'CAMPO (OFFLINE)'
                  : hasRemoteWebRTC
                    ? remoteStreamMode === 'screen'
                      ? 'TELA • CAMPO HD'
                      : 'CAMPO • AO VIVO HD'
                    : hasRemoteFallback
                      ? 'CAMPO • SINCRONIZADO'
                      : 'AGUARDANDO JOGADOR'}
              </span>
            </div>
          )}

          {/* Top-Right: Judge/Admin Quick Camera Rotate + Fit + Broadcaster P2P count OR Subtle Remote Audio Toggle */}
          <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5">
            {isActiveAdminView && (
              <>
                <button
                  onClick={() => handleRotatePlayerCamera(playerNum, 90)}
                  className="px-2 py-1 rounded-lg bg-amber-500/90 hover:bg-amber-400 text-slate-950 font-black text-[10px] flex items-center gap-1 shadow transition"
                  title="Girar câmera em 90° (sincroniza para todos)"
                >
                  <RotateCw size={11} />
                  <span>{camRotation}°</span>
                </button>
                <button
                  onClick={() => handleCyclePlayerCameraFit(playerNum)}
                  className="px-2 py-1 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-amber-400/50 text-amber-200 font-bold text-[10px] flex items-center gap-1 shadow transition"
                  title="Alternar modo de enquadramento (Inteiro / Preencher / Esticar)"
                >
                  <Maximize2 size={10} />
                  <span>{FIT_MODE_LABELS[camFit]}</span>
                </button>
              </>
            )}

            {isMyAuthorizedBoard && isFieldCamActive && (
              <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-950/85 border border-emerald-400/40 text-[10px] font-mono text-emerald-300">
                <Wifi size={11} />
                <span>{connectedViewersCount} HD</span>
              </div>
            )}

            {!isMyAuthorizedBoard && hasRemoteWebRTC && (
              <button
                onClick={() => setRemoteAudioMuted((m) => !m)}
                className="p-1.5 rounded-lg bg-black/70 hover:bg-black border border-white/20 text-white flex items-center gap-1 transition"
                title={remoteAudioMuted ? 'Ativar áudio' : 'Silenciar áudio'}
              >
                {remoteAudioMuted ? (
                  <VolumeX size={13} className="text-slate-400" />
                ) : (
                  <Volume2 size={13} className="text-emerald-400" />
                )}
              </button>
            )}
          </div>

          {/* Local Broadcaster Controls Overlay Bar (SINGLE PLAYFIELD CAMERA / SCREEN ONLY) */}
          {isMyAuthorizedBoard && (
            <div className="absolute bottom-2.5 left-2.5 z-20 flex flex-wrap items-center gap-1.5">
              <button
                onClick={() =>
                  isFieldCamActive && streamSourceMode === 'camera'
                    ? stopFieldStream()
                    : startFieldCamera()
                }
                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1.5 border backdrop-blur-md transition ${
                  isFieldCamActive && streamSourceMode === 'camera'
                    ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-300'
                    : 'bg-slate-900/90 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                {isFieldCamActive && streamSourceMode === 'camera' ? (
                  <Video size={12} />
                ) : (
                  <VideoOff size={12} />
                )}
                <span>
                  {isFieldCamActive && streamSourceMode === 'camera'
                    ? 'Câmera Campo (ON)'
                    : 'Câmera Campo'}
                </span>
              </button>

              <button
                onClick={() =>
                  isFieldCamActive && streamSourceMode === 'screen'
                    ? stopFieldStream()
                    : startScreenShare()
                }
                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1.5 border backdrop-blur-md transition ${
                  isFieldCamActive && streamSourceMode === 'screen'
                    ? 'bg-amber-500 border-amber-300 text-slate-950 font-black'
                    : 'bg-slate-900/90 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                <Monitor size={12} />
                <span>
                  {isFieldCamActive && streamSourceMode === 'screen' ? 'Tela (ON)' : 'Tela'}
                </span>
              </button>

              <button
                onClick={toggleMic}
                className={`p-1.5 rounded-lg border backdrop-blur-md transition ${
                  isMicMuted
                    ? 'bg-red-950/90 border-red-500/50 text-red-300'
                    : 'bg-slate-900/90 border-slate-700 text-slate-200'
                }`}
                title={isMicMuted ? 'Ativar Microfone' : 'Silenciar Microfone'}
              >
                {isMicMuted ? <MicOff size={12} /> : <Mic size={12} />}
              </button>
            </div>
          )}

          {/* INTERACTIVE MINIMALIST BOARD MARKERS OVERLAY (ATAQUE / VIDA / CT / ARQUÉTIPOS) */}
          <CameraBoardMarkersOverlay
            markers={(isP1 ? roomState.p1BoardMarkers : roomState.p2BoardMarkers) || []}
            archetypes={archetypes}
            canEdit={canEditCounters}
            onChangeMarkers={(nextMarkers) => {
              if (!canEditCounters) return;
              if (isP1) {
                void patchRoom({ p1BoardMarkers: nextMarkers });
              } else {
                void patchRoom({ p2BoardMarkers: nextMarkers });
              }
            }}
          />
        </div>

        {/* SINGLE CAMERA DEVICE SELECTOR (ONLY shown to the authorized local player when multiple cameras exist) */}
        {isMyAuthorizedBoard && videoDevices.length > 1 && (
          <div className="px-3 py-1.5 bg-[#090514] border-b border-purple-500/20 flex items-center gap-2 text-[10px]">
            <span className="text-slate-400 font-bold shrink-0">Câmera do Campo:</span>
            <select
              value={fieldCameraDeviceId}
              onChange={(e) => {
                setFieldCameraDeviceId(e.target.value);
                if (isFieldCamActive && streamSourceMode === 'camera') {
                  void startFieldCamera(e.target.value);
                }
              }}
              className="flex-1 bg-black border border-slate-700 rounded px-1.5 py-0.5 text-white truncate"
            >
              {videoDevices.map((d, i) => (
                <option key={d.deviceId || i} value={d.deviceId}>
                  {d.label || `Câmera ${i + 1}`}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* MATCH COUNTERS HUD (VIDA, MANA, CT, PRIMORDIAL, RUNAS, SANIDADE) — ZERO LIFE NEVER AUTO-DEFEATS */}
        <div className="p-3 space-y-2.5 bg-[#0e091d]">
          <div className="grid grid-cols-2 gap-2.5">
            {/* VIDA */}
            <div className="bg-red-950/60 border border-red-500/50 rounded-xl p-2 flex flex-col items-center">
              <div className="flex items-center justify-between w-full mb-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-red-300">
                  VIDA
                </span>
                {canEditCounters && (
                  <div className="flex gap-1">
                    <button
                      onClick={() => setCounter(isP1 ? 'p1Life' : 'p2Life', life + 5, 'Vida')}
                      className="px-1.5 py-0.2 rounded bg-red-800/80 hover:bg-red-700 text-[9px] font-black text-white"
                    >
                      +5
                    </button>
                    <button
                      onClick={() => setCounter(isP1 ? 'p1Life' : 'p2Life', life - 5, 'Vida')}
                      className="px-1.5 py-0.2 rounded bg-red-800/80 hover:bg-red-700 text-[9px] font-black text-white"
                    >
                      -5
                    </button>
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between w-full bg-red-600 border border-red-400 rounded-lg px-2 py-1 shadow-inner">
                {canEditCounters ? (
                  <button
                    onClick={() => setCounter(isP1 ? 'p1Life' : 'p2Life', life - 1, 'Vida')}
                    className="w-7 h-7 rounded bg-red-800 hover:bg-red-700 text-white flex items-center justify-center font-bold"
                  >
                    <Minus size={14} />
                  </button>
                ) : (
                  <div className="w-7 h-7" />
                )}
                <span className="text-2xl sm:text-3xl font-black font-mono text-white">
                  {life}
                </span>
                {canEditCounters ? (
                  <button
                    onClick={() => setCounter(isP1 ? 'p1Life' : 'p2Life', life + 1, 'Vida')}
                    className="w-7 h-7 rounded bg-red-800 hover:bg-red-700 text-white flex items-center justify-center font-bold"
                  >
                    <Plus size={14} />
                  </button>
                ) : (
                  <div className="w-7 h-7" />
                )}
              </div>
            </div>

            {/* MANA */}
            <div className="bg-purple-950/60 border border-purple-500/50 rounded-xl p-2 flex flex-col items-center">
              <div className="flex items-center justify-between w-full mb-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-purple-300">
                  MANA
                </span>
                {canEditCounters && (
                  <div className="flex gap-1">
                    <button
                      onClick={() => setCounter(isP1 ? 'p1Mana' : 'p2Mana', mana + 5, 'Mana')}
                      className="px-1.5 py-0.2 rounded bg-purple-800/80 hover:bg-purple-700 text-[9px] font-black text-white"
                    >
                      +5
                    </button>
                    <button
                      onClick={() =>
                        setCounter(isP1 ? 'p1Mana' : 'p2Mana', Math.max(0, mana - 5), 'Mana')
                      }
                      className="px-1.5 py-0.2 rounded bg-purple-800/80 hover:bg-purple-700 text-[9px] font-black text-white"
                    >
                      -5
                    </button>
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between w-full bg-purple-700 border border-purple-400 rounded-lg px-2 py-1 shadow-inner">
                {canEditCounters ? (
                  <button
                    onClick={() =>
                      setCounter(isP1 ? 'p1Mana' : 'p2Mana', Math.max(0, mana - 1), 'Mana')
                    }
                    className="w-7 h-7 rounded bg-purple-900 hover:bg-purple-800 text-white flex items-center justify-center font-bold"
                  >
                    <Minus size={14} />
                  </button>
                ) : (
                  <div className="w-7 h-7" />
                )}
                <span className="text-2xl sm:text-3xl font-black font-mono text-white">
                  {mana}
                </span>
                {canEditCounters ? (
                  <button
                    onClick={() => setCounter(isP1 ? 'p1Mana' : 'p2Mana', mana + 1, 'Mana')}
                    className="w-7 h-7 rounded bg-purple-900 hover:bg-purple-800 text-white flex items-center justify-center font-bold"
                  >
                    <Plus size={14} />
                  </button>
                ) : (
                  <div className="w-7 h-7" />
                )}
              </div>
            </div>
          </div>

          {/* Row 2: CT, PRIMORDIAL, RUNAS, SANIDADE */}
          <div className="grid grid-cols-4 gap-2">
            {/* CT */}
            <div className="bg-pink-950/40 border border-pink-500/40 rounded-lg p-1.5 flex flex-col items-center">
              <span className="text-[9px] font-black text-pink-300 uppercase">CT</span>
              <span className="text-base sm:text-lg font-black font-mono text-white my-0.5">
                {ct}
              </span>
              {canEditCounters && (
                <div className="flex gap-1 w-full">
                  <button
                    onClick={() =>
                      setCounter(isP1 ? 'p1CtReduction' : 'p2CtReduction', ct - 1, 'CT')
                    }
                    className="flex-1 py-0.5 rounded bg-black/60 hover:bg-black text-white flex items-center justify-center"
                  >
                    <Minus size={10} />
                  </button>
                  <button
                    onClick={() =>
                      setCounter(isP1 ? 'p1CtReduction' : 'p2CtReduction', ct + 1, 'CT')
                    }
                    className="flex-1 py-0.5 rounded bg-black/60 hover:bg-black text-white flex items-center justify-center"
                  >
                    <Plus size={10} />
                  </button>
                </div>
              )}
            </div>

            {/* PRIMORDIAL */}
            <div className="bg-red-950/40 border border-red-500/40 rounded-lg p-1.5 flex flex-col items-center">
              <span className="text-[9px] font-black text-red-300 uppercase truncate max-w-full">
                PRIMORD.
              </span>
              <span className="text-base sm:text-lg font-black font-mono text-white my-0.5">
                {prim}
              </span>
              {canEditCounters && (
                <div className="flex gap-1 w-full">
                  <button
                    onClick={() =>
                      setCounter(
                        isP1 ? 'p1DeckDamage' : 'p2DeckDamage',
                        Math.max(0, prim - 1),
                        'Primordial'
                      )
                    }
                    className="flex-1 py-0.5 rounded bg-black/60 hover:bg-black text-white flex items-center justify-center"
                  >
                    <Minus size={10} />
                  </button>
                  <button
                    onClick={() =>
                      setCounter(isP1 ? 'p1DeckDamage' : 'p2DeckDamage', prim + 1, 'Primordial')
                    }
                    className="flex-1 py-0.5 rounded bg-black/60 hover:bg-black text-white flex items-center justify-center"
                  >
                    <Plus size={10} />
                  </button>
                </div>
              )}
            </div>

            {/* RUNAS */}
            <div className="bg-slate-900/80 border border-slate-500/40 rounded-lg p-1.5 flex flex-col items-center">
              <span className="text-[9px] font-black text-slate-300 uppercase">RUNAS</span>
              <span className="text-base sm:text-lg font-black font-mono text-amber-300 my-0.5">
                {runes}
              </span>
              {canEditCounters && (
                <div className="flex gap-1 w-full">
                  <button
                    onClick={() =>
                      setCounter(isP1 ? 'p1Runes' : 'p2Runes', Math.max(0, runes - 1), 'Runas')
                    }
                    className="flex-1 py-0.5 rounded bg-black/60 hover:bg-black text-white flex items-center justify-center"
                  >
                    <Minus size={10} />
                  </button>
                  <button
                    onClick={() =>
                      setCounter(isP1 ? 'p1Runes' : 'p2Runes', runes + 1, 'Runas')
                    }
                    className="flex-1 py-0.5 rounded bg-black/60 hover:bg-black text-white flex items-center justify-center"
                  >
                    <Plus size={10} />
                  </button>
                </div>
              )}
            </div>

            {/* SANIDADE */}
            <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-lg p-1.5 flex flex-col items-center">
              <span className="text-[9px] font-black text-emerald-300 uppercase">SANID.</span>
              <span className="text-base sm:text-lg font-black font-mono text-emerald-200 my-0.5">
                {sanity}
              </span>
              {canEditCounters && (
                <div className="flex gap-1 w-full">
                  <button
                    onClick={() =>
                      setCounter(
                        isP1 ? 'p1Insanity' : 'p2Insanity',
                        Math.max(0, sanity - 5),
                        'Sanidade'
                      )
                    }
                    className="flex-1 py-0.5 rounded bg-black/60 hover:bg-black text-white flex items-center justify-center"
                  >
                    <Minus size={10} />
                  </button>
                  <button
                    onClick={() =>
                      setCounter(
                        isP1 ? 'p1Insanity' : 'p2Insanity',
                        Math.min(100, sanity + 5),
                        'Sanidade'
                      )
                    }
                    className="flex-1 py-0.5 rounded bg-black/60 hover:bg-black text-white flex items-center justify-center"
                  >
                    <Plus size={10} />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[150] bg-[#04020a] text-slate-100 flex flex-col overflow-hidden animate-in fade-in duration-200">
      {/* BROADCAST STUDIO TOP HEADER — ULTRA CLEAN FOR PUBLIC SPECTATORS */}
      <div className="px-4 py-2.5 bg-gradient-to-r from-[#0d071c] via-[#130a2a] to-[#080511] border-b border-amber-500/40 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-xl">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`px-2.5 py-1 rounded-lg font-mono font-black text-xs uppercase flex items-center gap-1.5 border shrink-0 ${
              roomState.isLiveBroadcast
                ? 'bg-red-600 text-white border-red-300 shadow-[0_0_15px_rgba(239,68,68,0.8)] animate-pulse'
                : 'bg-slate-900 text-slate-400 border-slate-700'
            }`}
          >
            <Radio size={14} />
            <span>{roomState.isLiveBroadcast ? 'AO VIVO' : 'DUELO'}</span>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-cinzel font-black text-sm sm:text-base text-amber-200 tracking-wider truncate">
                {roomState.broadcastTitle}
              </h2>
              {!isPublicSpectator && (
                <span className="px-2 py-0.5 rounded bg-purple-950 border border-purple-500/40 text-[10px] font-mono text-purple-200 shrink-0">
                  Juiz: <b className="text-amber-300">{roomState.refereeName}</b>
                </span>
              )}
            </div>
            {!isPublicSpectator && (
              <p className="text-[10px] font-mono text-cyan-300/90 tracking-widest uppercase truncate">
                {roomState.broadcastBannerText}
              </p>
            )}
          </div>
        </div>

        {/* RIGHT HEADER: ONLINE VIEWERS, JUDGE LIVE MIC / AUDIO, ROLE SWITCHER */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Hidden WebRTC Remote Judge Voice Audio Element */}
          {!isLocalJudgeMicActive && remoteJudgeAudio.remoteStream && (
            <RemoteLiveAudio
              stream={remoteJudgeAudio.remoteStream}
              muted={judgeListenerMuted}
              onAutoplayBlocked={setJudgeAutoplayBlocked}
              audioElRef={judgeAudioElRef}
            />
          )}

          {/* Online Viewers Button & Dropdown (Visible to Players, Spectators & Judges) */}
          <div className="relative">
            <button
              onClick={() => setShowOnlineViewersPanel((v) => !v)}
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition ${
                showOnlineViewersPanel
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                  : 'bg-slate-900/90 hover:bg-slate-800 border-emerald-500/40 text-emerald-300'
              }`}
              title="Ver quem está online assistindo esta partida"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <Users size={13} />
              <span className="font-mono font-black">{onlineViewers.length}</span>
              <span className="hidden sm:inline">Online</span>
            </button>

            {showOnlineViewersPanel && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowOnlineViewersPanel(false)}
                />
                <div className="fixed sm:absolute right-3 sm:right-0 top-14 sm:top-full sm:mt-2 z-50 w-72 sm:w-80 bg-[#0d081c] border border-emerald-500/50 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                  <div className="px-3.5 py-2.5 bg-gradient-to-r from-emerald-950/70 to-slate-900 border-b border-emerald-500/30 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span className="text-xs font-cinzel font-black text-emerald-200 uppercase tracking-wider">
                        Online na Partida ({onlineViewers.length})
                      </span>
                    </div>
                    <button
                      onClick={() => setShowOnlineViewersPanel(false)}
                      className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white"
                    >
                      <X size={13} />
                    </button>
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-white/5 p-2 space-y-1">
                    {onlineViewers.length === 0 ? (
                      <div className="text-center py-4 text-xs text-slate-500">
                        Conectando lista de presença...
                      </div>
                    ) : (
                      onlineViewers.map((viewer: DuelRoomViewer) => {
                        const isMe = viewer.id === presenceId;
                        const roleBadge =
                          viewer.role === 'admin'
                            ? {
                                label: 'Juiz',
                                cls: 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                              }
                            : viewer.role === 'p1'
                              ? {
                                  label: 'P1',
                                  cls: 'bg-purple-500/25 border-purple-400/50 text-purple-200'
                                }
                              : viewer.role === 'p2'
                                ? {
                                    label: 'P2',
                                    cls: 'bg-cyan-500/25 border-cyan-400/50 text-cyan-200'
                                  }
                                : {
                                    label: 'Espectador',
                                    cls: 'bg-slate-800 border-slate-600 text-slate-300'
                                  };

                        return (
                          <div
                            key={viewer.id}
                            className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl hover:bg-white/5 transition"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {viewer.photoURL ? (
                                <img
                                  src={viewer.photoURL}
                                  alt=""
                                  className="w-7 h-7 rounded-full object-cover border border-emerald-400/60 shrink-0"
                                />
                              ) : (
                                <div className="w-7 h-7 rounded-full bg-purple-950 border border-purple-500/50 flex items-center justify-center text-[11px] font-black text-amber-200 uppercase shrink-0">
                                  {(viewer.name || 'V').charAt(0)}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-white truncate flex items-center gap-1">
                                  <span className="truncate">{viewer.name}</span>
                                  {isMe && (
                                    <span className="text-[9px] font-mono text-emerald-400 shrink-0">
                                      (Você)
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <span
                              className={`px-2 py-0.5 rounded-md border text-[9px] font-mono font-black uppercase shrink-0 ${roleBadge.cls}`}
                            >
                              {roleBadge.label}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Judge Live Voice Status / Audio Button (for Players, Spectators & non-broadcasting users) */}
          {!isLocalJudgeMicActive && roomState.judgeAudioSessionId && (
            <button
              onClick={handleJudgeListenerAudioClick}
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition shadow ${
                judgeAutoplayBlocked
                  ? 'bg-amber-500 hover:bg-amber-400 border-amber-200 text-slate-950 font-black animate-pulse'
                  : judgeListenerMuted
                    ? 'bg-slate-900 hover:bg-slate-800 border-slate-600 text-slate-400'
                    : roomState.judgeAudioMuted
                      ? 'bg-slate-900/90 border-amber-500/40 text-amber-300'
                      : 'bg-emerald-950/90 hover:bg-emerald-900 border-emerald-400/60 text-emerald-200'
              }`}
              title={
                judgeAutoplayBlocked
                  ? 'Clique para liberar o áudio do Juiz no seu navegador'
                  : judgeListenerMuted
                    ? 'Ativar som do Juiz'
                    : 'Silenciar som do Juiz para você'
              }
            >
              {judgeAutoplayBlocked ? (
                <>
                  <Volume2 size={13} />
                  <span>Ouvir Juiz</span>
                </>
              ) : judgeListenerMuted ? (
                <>
                  <VolumeX size={13} />
                  <span className="hidden sm:inline">Juiz Silenciado</span>
                </>
              ) : roomState.judgeAudioMuted ? (
                <>
                  <MicOff size={13} />
                  <span className="hidden sm:inline">Juiz (Mudo)</span>
                </>
              ) : (
                <>
                  <Headphones size={13} className="text-emerald-400 animate-pulse" />
                  <span>Juiz no Ar</span>
                </>
              )}
            </button>
          )}

          {/* Judge / Admin Direct Microphone Toggle in Header */}
          {isJudgeOrAdmin && (
            <div className="flex items-center gap-1">
              <button
                onClick={() => (isLocalJudgeMicActive ? stopJudgeMic() : void startJudgeMic())}
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition shadow ${
                  isLocalJudgeMicActive
                    ? isJudgeMicMuted
                      ? 'bg-amber-950/90 hover:bg-amber-900 border-amber-400/60 text-amber-200'
                      : isJudgeSpeaking
                        ? 'bg-emerald-500 hover:bg-emerald-400 border-emerald-200 text-slate-950 font-black shadow-[0_0_15px_rgba(16,185,129,0.75)]'
                        : 'bg-emerald-700 hover:bg-emerald-600 border-emerald-400 text-white'
                    : 'bg-slate-900 hover:bg-slate-800 border-amber-500/40 text-amber-200'
                }`}
                title={
                  isLocalJudgeMicActive
                    ? 'Desligar microfone do Juiz'
                    : 'Ligar microfone do Juiz para ser ouvido por todos na sala'
                }
              >
                {isLocalJudgeMicActive ? <Mic size={13} /> : <MicOff size={13} />}
                <span>
                  {isLocalJudgeMicActive
                    ? `Mic Juiz (${judgeListenersCount})`
                    : 'Mic Juiz'}
                </span>
              </button>

              {isLocalJudgeMicActive && (
                <button
                  onClick={toggleJudgeMicMute}
                  className={`p-1.5 rounded-xl border transition ${
                    isJudgeMicMuted
                      ? 'bg-red-950/90 border-red-500/60 text-red-300'
                      : 'bg-slate-900 border-emerald-500/40 text-emerald-300 hover:text-white'
                  }`}
                  title={isJudgeMicMuted ? 'Desmutar microfone do Juiz' : 'Mutar microfone do Juiz'}
                >
                  {isJudgeMicMuted ? <MicOff size={13} /> : <Volume2 size={13} />}
                </button>
              )}
            </div>
          )}

          {canSwitchRoles && (
            <div className="flex items-center bg-black/70 p-1 rounded-xl border border-purple-500/30 text-[10px] font-bold">
              <button
                onClick={() => setMyRole('spectator')}
                className={`px-2.5 py-1 rounded-lg transition flex items-center gap-1 ${
                  myRole === 'spectator'
                    ? 'bg-emerald-500 text-slate-950 font-black shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Eye size={11} /> Público
              </button>
              {isRealP1 && (
                <button
                  onClick={() => setMyRole('p1')}
                  className={`px-2.5 py-1 rounded-lg transition ${
                    myRole === 'p1' ? 'bg-purple-600 text-white font-black' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  P1 ({roomState.p1Name.split(' ')[0]})
                </button>
              )}
              {isRealP2 && (
                <button
                  onClick={() => setMyRole('p2')}
                  className={`px-2.5 py-1 rounded-lg transition ${
                    myRole === 'p2' ? 'bg-cyan-600 text-slate-950 font-black' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  P2 ({roomState.p2Name.split(' ')[0]})
                </button>
              )}
              {isJudgeOrAdmin && (
                <button
                  onClick={() => setMyRole('admin')}
                  className={`px-2.5 py-1 rounded-lg transition flex items-center gap-1 ${
                    myRole === 'admin'
                      ? 'bg-amber-500 text-slate-950 font-black'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Tv size={11} /> Admin / Juiz
                </button>
              )}
            </div>
          )}

          {/* Recording Controls — STRICTLY ADMIN / JUDGE ONLY */}
          {isActiveAdminView && (
            <>
              {!isRecording ? (
                <button
                  onClick={handleStartRecording}
                  className="px-3 py-1.5 rounded-xl bg-red-600/90 hover:bg-red-500 text-white font-bold text-xs flex items-center gap-1.5 border border-red-400 shadow-lg transition"
                  title="Gravar partida em vídeo (.webm)"
                >
                  <CircleDot size={14} />
                  <span>Gravar</span>
                </button>
              ) : (
                <button
                  onClick={handleStopRecording}
                  className="px-3 py-1.5 rounded-xl bg-red-600 text-white font-black text-xs flex items-center gap-1.5 border-2 border-white animate-pulse shadow-lg"
                >
                  <Square size={12} className="fill-white" />
                  <span>REC {formatTimer(recordingSeconds)}</span>
                </button>
              )}

              {recordedVideoUrl && (
                <a
                  href={recordedVideoUrl}
                  download={`duelo_${roomState.p1Name}_vs_${roomState.p2Name}_R${match.round}.webm`}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md"
                >
                  <Download size={13} />
                  <span>Baixar</span>
                </a>
              )}
            </>
          )}

          <button
            onClick={() => setShowSideDrawer((v) => !v)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition ${
              showSideDrawer
                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                : 'bg-slate-900 border-slate-700 text-slate-300'
            }`}
          >
            <Sliders size={13} />
            <span>
              {isActiveAdminView ? 'Painel Juiz' : 'Carta & Log'}
            </span>
          </button>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-900 hover:bg-red-950/70 text-slate-400 hover:text-white border border-slate-700 transition"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {(cameraError || judgeMicError) && !isPublicSpectator && (
        <div className="bg-amber-950/90 border-b border-amber-500/50 px-4 py-2 text-xs text-amber-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle size={14} className="text-amber-400 shrink-0" />
            <span>{judgeMicError || cameraError}</span>
          </div>
          <button
            onClick={() => {
              setCameraError(null);
              setJudgeMicError(null);
            }}
            className="text-amber-300 hover:text-white font-bold"
          >
            Fechar
          </button>
        </div>
      )}

      {/* MAIN ARENA & BROADCAST WORKSPACE */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* LEFT/CENTER: STATUS BAR + DICE/STARTER BANNER + CAMERAS + COUNTERS + CARD OVERLAY */}
        <div className="flex-1 flex flex-col overflow-y-auto p-3 sm:p-4 space-y-3 relative">
          {/* MATCH SCOREBOARD & STATUS BAR */}
          <div className="bg-gradient-to-r from-purple-950/70 via-[#120b24] to-cyan-950/70 border border-amber-500/40 rounded-2xl p-2.5 sm:px-5 flex flex-wrap items-center justify-between gap-3 shadow-lg">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="px-3 py-1 rounded-xl bg-black/70 border border-amber-500/40 text-center">
                <span className="block text-[9px] font-mono text-slate-400 uppercase">
                  JOGO {currentGameNum}/3
                </span>
                <span className="text-base sm:text-lg font-black font-mono text-amber-300">
                  R{roomState.rounds}
                </span>
              </div>

              {!canControlMatchCounters ? (
                <span className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 font-bold text-xs flex items-center gap-1.5">
                  <Zap size={13} className="text-amber-400" />
                  <span>
                    Turno:{' '}
                    <b className="text-white">
                      {roomState.activePlayer === 1 ? roomState.p1Name : roomState.p2Name}
                    </b>
                  </span>
                </span>
              ) : (
                <>
                  <button
                    onClick={handlePassTurn}
                    className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-md active:scale-95 transition"
                  >
                    <Zap size={14} className="fill-slate-950" />
                    <span>Passar Turno</span>
                  </button>

                  {isActiveAdminView && (
                    <button
                      onClick={handleStartNextGameMd3}
                      className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-1.5 transition"
                      title="Iniciar próximo jogo da MD3 (perdedor escolhe quem começa)"
                    >
                      <Play size={12} />
                      <span className="hidden sm:inline">Próx. Jogo MD3</span>
                    </button>
                  )}
                </>
              )}
            </div>

            {/* Central Placar MD3 */}
            <div className="flex items-center gap-3 bg-black/80 px-4 py-1.5 rounded-xl border border-purple-500/40">
              <span className="font-bold text-xs sm:text-sm text-purple-200 truncate max-w-[110px]">
                {roomState.p1Name}
              </span>
              <span className="font-mono font-black text-lg sm:text-2xl text-amber-400">
                {roomState.p1Wins} <span className="text-xs text-slate-500">x</span>{' '}
                {roomState.p2Wins}
              </span>
              <span className="font-bold text-xs sm:text-sm text-cyan-200 truncate max-w-[110px]">
                {roomState.p2Name}
              </span>
            </div>

            {/* Right quick slot: Card visibility toggle OR Admin Quick Defeat buttons */}
            <div className="flex items-center gap-2 flex-wrap">
              {roomState.spotlightCard && (
                <div className="flex items-center gap-1.5 bg-amber-950/70 border border-amber-400/60 px-2.5 py-1 rounded-xl">
                  <Sparkles size={12} className="text-amber-400" />
                  <span className="text-xs font-bold text-white truncate max-w-[130px]">
                    {roomState.spotlightCard.name}
                  </span>
                  <button
                    onClick={() => setShowSpotlightOverlay((v) => !v)}
                    className="text-amber-300 hover:text-white p-0.5"
                    title="Mostrar/Ocultar na tela"
                  >
                    {showSpotlightOverlay ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                  {isActiveAdminView && (
                    <button
                      onClick={clearSpotlightCard}
                      className="text-red-400 hover:text-red-300 p-0.5"
                      title="Remover carta da tela"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* DICE ROLLER & STARTER CHOICE BAR (INTERACTIVE FOR PLAYERS & ADMIN/JUDGE; RESULT ALSO VISIBLE TO PUBLIC) */}
          {(canControlMatchCounters || roomState.lastDiceRoll || roomState.awaitingStarterChoice) && (
            <div className="bg-[#0d081c] border border-purple-500/35 rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-md">
              {/* Interactive Dice Controls (Players & Admin/Judge ONLY) */}
              {canControlMatchCounters && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-mono uppercase text-purple-300 font-bold flex items-center gap-1 mr-1">
                    <Dices size={13} className="text-amber-400" /> Dados:
                  </span>
                  {([4, 6, 10, 20] as const).map((sides) => (
                    <button
                      key={sides}
                      onClick={() => handleRollSingleDie(sides)}
                      className="px-2.5 py-1 rounded-lg bg-purple-950/80 hover:bg-purple-800 border border-purple-500/40 text-white font-mono font-black text-xs transition active:scale-95"
                    >
                      d{sides}
                    </button>
                  ))}
                  <button
                    onClick={() => handleRollStarterDiceDuel(20)}
                    className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] flex items-center gap-1 shadow transition active:scale-95"
                    title="Rolar d20 para P1 e P2 decidirem quem escolhe começar o Jogo 1"
                  >
                    <Dices size={12} /> Disputar Início (d20)
                  </button>
                </div>
              )}

              {/* Live Synced Dice Result Display (Visible to EVERYONE including public) */}
              {roomState.lastDiceRoll && (
                <div className="flex items-center gap-2 bg-black/70 border border-amber-400/50 px-3 py-1 rounded-xl animate-in zoom-in-95 duration-200">
                  <Dices size={14} className="text-amber-400 shrink-0" />
                  {roomState.lastDiceRoll.mode === 'single' ? (
                    <span className="text-xs font-mono text-slate-200">
                      <b className="text-amber-300">D{roomState.lastDiceRoll.sides}</b> ({roomState.lastDiceRoll.rollerName}):{' '}
                      <b className="text-lg text-white ml-1">{roomState.lastDiceRoll.value}</b>
                    </span>
                  ) : (
                    <span className="text-xs font-mono text-slate-200">
                      <b className="text-amber-300">D{roomState.lastDiceRoll.sides} Início:</b>{' '}
                      <span className="text-purple-300 font-bold">
                        {roomState.p1Name.split(' ')[0]} {roomState.lastDiceRoll.p1Value}
                      </span>{' '}
                      x{' '}
                      <span className="text-cyan-300 font-bold">
                        {roomState.p2Name.split(' ')[0]} {roomState.lastDiceRoll.p2Value}
                      </span>
                      {roomState.lastDiceRoll.isTie ? (
                        <span className="ml-1.5 text-amber-300 font-black">• EMPATE!</span>
                      ) : (
                        <span className="ml-1.5 text-emerald-300 font-black">
                          •{' '}
                          {roomState.lastDiceRoll.winnerSlot === 1
                            ? roomState.p1Name.split(' ')[0]
                            : roomState.p2Name.split(' ')[0]}{' '}
                          escolhe!
                        </span>
                      )}
                    </span>
                  )}
                  {canControlMatchCounters && (
                    <button
                      onClick={() => void patchRoom({ lastDiceRoll: null })}
                      className="text-slate-400 hover:text-white p-0.5"
                      title="Limpar resultado do dado"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              )}

              {/* Starter Choice Prompt (Game 1: Dice Winner chooses | Game 2-3: Previous Game Loser chooses) */}
              {roomState.awaitingStarterChoice && (
                <div className="flex flex-wrap items-center gap-2 bg-amber-950/50 border border-amber-400/60 px-3 py-1.5 rounded-xl">
                  <span className="text-[11px] font-bold text-amber-200">
                    {currentGameNum <= 1
                      ? roomState.game1DiceWinner
                        ? `Jogo 1: ${
                            roomState.game1DiceWinner === 1 ? roomState.p1Name : roomState.p2Name
                          } (vencedor do dado) escolhe quem começa:`
                        : 'Jogo 1: Decida no dado quem escolhe começar'
                      : roomState.lastGameLoser
                        ? `Jogo ${currentGameNum}: ${
                            roomState.lastGameLoser === 1 ? roomState.p1Name : roomState.p2Name
                          } (perdedor) escolhe quem começa:`
                        : `Jogo ${currentGameNum}: Escolha quem começa:`}
                  </span>

                  {(canChooseStarterNow || isActiveAdminView) && (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleSelectStartingPlayer(1)}
                        className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-black text-[11px] shadow transition"
                      >
                        {roomState.p1Name.split(' ')[0]} Começa
                      </button>
                      <button
                        onClick={() => handleSelectStartingPlayer(2)}
                        className="px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-[11px] shadow transition"
                      >
                        {roomState.p2Name.split(' ')[0]} Começa
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* PLAYERS CAMERAS & COUNTERS GRID */}
          <div
            className={`grid gap-4 ${
              roomState.adminFocusTarget === 'split'
                ? 'grid-cols-1 xl:grid-cols-2'
                : 'grid-cols-1 max-w-4xl mx-auto w-full'
            }`}
          >
            {(roomState.adminFocusTarget === 'split' ||
              (roomState.adminFocusTarget === 'p1_deck' && leftSidePlayer === 1) ||
              (roomState.adminFocusTarget === 'p2_deck' && leftSidePlayer === 2)) &&
              renderPlayerCameraAndHUD(leftSidePlayer)}

            {(roomState.adminFocusTarget === 'split' ||
              (roomState.adminFocusTarget === 'p1_deck' && rightSidePlayer === 1) ||
              (roomState.adminFocusTarget === 'p2_deck' && rightSidePlayer === 2)) &&
              renderPlayerCameraAndHUD(rightSidePlayer)}
          </div>

          {/* FLOATING CARD SPOTLIGHT OVERLAY — CLEAN, NO "MOSTRADA POR ADMIN" TEXT */}
          {roomState.spotlightCard && showSpotlightOverlay && (
            <div className="fixed bottom-5 left-5 z-[170] w-72 sm:w-80 bg-[#0b0618]/95 backdrop-blur-xl border-2 border-amber-400 rounded-2xl shadow-[0_0_40px_rgba(251,191,36,0.45)] overflow-hidden animate-in zoom-in-95 duration-200">
              <div className="px-3 py-2 bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-black text-[11px] uppercase tracking-wider">
                  <Sparkles size={13} className="fill-slate-950" />
                  <span>CARTA EM DESTAQUE</span>
                </div>
                <button
                  onClick={() => {
                    if (isActiveAdminView) {
                      clearSpotlightCard();
                    } else {
                      setShowSpotlightOverlay(false);
                    }
                  }}
                  className="p-0.5 rounded bg-black/20 hover:bg-black/30 text-slate-950"
                  title={isActiveAdminView ? 'Remover carta da transmissão' : 'Minimizar'}
                >
                  <X size={14} />
                </button>
              </div>

              <div className="p-3 flex gap-3 items-start">
                {roomState.spotlightCard.imageUrl ? (
                  <img
                    src={roomState.spotlightCard.imageUrl}
                    alt={roomState.spotlightCard.name}
                    className="w-28 sm:w-32 aspect-[704/987] object-cover rounded-lg border border-amber-400/60 shadow-lg shrink-0"
                  />
                ) : (
                  <div className="w-28 aspect-[704/987] rounded-lg bg-purple-950 border border-amber-400/40 flex items-center justify-center text-center p-2 text-xs font-cinzel font-bold text-amber-200 shrink-0">
                    {roomState.spotlightCard.name}
                  </div>
                )}

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div>
                    <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-purple-900/80 text-purple-200 border border-purple-500/40">
                      {roomState.spotlightCard.type} • CT {roomState.spotlightCard.ct}
                    </span>
                    <h4 className="font-cinzel font-black text-white text-sm sm:text-base mt-1 leading-tight">
                      {roomState.spotlightCard.name}
                    </h4>
                  </div>

                  {(roomState.spotlightCard.attack !== undefined ||
                    roomState.spotlightCard.defense !== undefined) && (
                    <div className="flex items-center gap-2 text-xs font-mono font-bold">
                      <span className="text-red-400">
                        ATK {roomState.spotlightCard.attack ?? 0}
                      </span>
                      <span className="text-cyan-300">
                        DEF {roomState.spotlightCard.defense ?? 0}
                      </span>
                    </div>
                  )}

                  <p className="text-[11px] text-slate-300 leading-snug max-h-32 overflow-y-auto pr-1">
                    {roomState.spotlightCard.description || 'Sem descrição adicional.'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT SIDEBAR: STRICTLY GATED BY ROLE (ADMIN/JUDGE vs CLEAN PUBLIC VIEW) */}
        {showSideDrawer && (
          <div className="w-full lg:w-96 bg-[#0a0614] border-t lg:border-t-0 lg:border-l border-purple-500/35 flex flex-col overflow-y-auto shrink-0">
            {isActiveAdminView ? (
              /* PAINEL EXCLUSIVO DO ADMIN / JUIZ */
              <>
                {/* Section -1: Microfone do Juiz (Voz ao Vivo pelo Site) */}
                <div className="p-4 border-b border-purple-500/30 space-y-2.5 bg-emerald-950/15">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-cinzel font-black text-xs sm:text-sm text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Mic size={15} className="text-emerald-400" />
                      <span>Microfone do Juiz</span>
                    </h3>
                    {isLocalJudgeMicActive && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-[10px] font-mono font-bold text-emerald-300 flex items-center gap-1">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isJudgeMicMuted
                              ? 'bg-red-400'
                              : isJudgeSpeaking
                                ? 'bg-emerald-300 animate-ping'
                                : 'bg-emerald-400'
                          }`}
                        />
                        {judgeListenersCount} ouvindo
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => (isLocalJudgeMicActive ? stopJudgeMic() : void startJudgeMic())}
                      className={`py-2 px-2.5 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 border transition shadow ${
                        isLocalJudgeMicActive
                          ? 'bg-red-950/90 hover:bg-red-800 border-red-500/60 text-red-200'
                          : 'bg-emerald-600 hover:bg-emerald-500 border-emerald-400 text-white'
                      }`}
                    >
                      {isLocalJudgeMicActive ? <MicOff size={13} /> : <Mic size={13} />}
                      <span>{isLocalJudgeMicActive ? 'Desligar Mic' : 'Ligar Microfone'}</span>
                    </button>

                    <button
                      onClick={toggleJudgeMicMute}
                      disabled={!isLocalJudgeMicActive}
                      className={`py-2 px-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 border transition disabled:opacity-40 ${
                        isJudgeMicMuted
                          ? 'bg-amber-600 hover:bg-amber-500 border-amber-300 text-slate-950 font-black'
                          : 'bg-slate-900 hover:bg-slate-800 border-slate-600 text-slate-200'
                      }`}
                    >
                      {isJudgeMicMuted ? <Volume2 size={13} /> : <MicOff size={13} />}
                      <span>{isJudgeMicMuted ? 'Desmutar' : 'Mutar'}</span>
                    </button>
                  </div>

                  {audioInputDevices.length > 1 && (
                    <select
                      value={selectedJudgeMicId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setSelectedJudgeMicId(nextId);
                        if (isLocalJudgeMicActive) {
                          void startJudgeMic(nextId);
                        }
                      }}
                      className="w-full bg-black/80 border border-emerald-500/35 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-200 outline-none focus:border-emerald-400"
                    >
                      {audioInputDevices.map((dev, idx) => (
                        <option key={dev.deviceId || idx} value={dev.deviceId}>
                          {dev.label || `Microfone ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  )}

                  {isLocalJudgeMicActive && (
                    <div className="flex items-center justify-between text-[10px] font-mono px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10">
                      <span className="text-slate-400">Status de Voz:</span>
                      <span
                        className={
                          isJudgeMicMuted
                            ? 'text-red-400 font-bold'
                            : isJudgeSpeaking
                              ? 'text-emerald-300 font-black'
                              : 'text-emerald-400/80'
                        }
                      >
                        {isJudgeMicMuted
                          ? 'SILENCIADO'
                          : isJudgeSpeaking
                            ? 'FALANDO NO AR'
                            : 'MICROFONE ABERTO'}
                      </span>
                    </div>
                  )}
                </div>

                {/* Section 0: Admin Defeat Trigger & MD3 Starter Control */}
                <div className="p-4 border-b border-purple-500/30 space-y-2.5 bg-red-950/15">
                  <h3 className="font-cinzel font-black text-xs sm:text-sm text-red-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Skull size={15} className="text-red-400" />
                    <span>Derrota & Controle de Jogo (MD3)</span>
                  </h3>

                  {!roomState.defeatedPlayer ? (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => handleDeclarePlayerDefeat(1)}
                        className="py-2 px-2.5 rounded-xl bg-red-950/90 hover:bg-red-800 border border-red-500/60 text-red-200 font-black text-xs flex items-center justify-center gap-1.5 shadow transition"
                        title="Ativa o efeito de DERROTADO sobre a tela do P1 e soma +1 vitória para P2"
                      >
                        <Skull size={13} />
                        <span className="truncate">Derrota P1</span>
                      </button>
                      <button
                        onClick={() => handleDeclarePlayerDefeat(2)}
                        className="py-2 px-2.5 rounded-xl bg-red-950/90 hover:bg-red-800 border border-red-500/60 text-red-200 font-black text-xs flex items-center justify-center gap-1.5 shadow transition"
                        title="Ativa o efeito de DERROTADO sobre a tela do P2 e soma +1 vitória para P1"
                      >
                        <Skull size={13} />
                        <span className="truncate">Derrota P2</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="p-2 rounded-xl bg-red-950/70 border border-red-500/50 text-[11px] text-red-200 font-bold text-center">
                        💀 {roomState.defeatedPlayer === 1 ? roomState.p1Name : roomState.p2Name} marcado como DERROTADO no Jogo {currentGameNum}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={handleStartNextGameMd3}
                          className="py-2 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-1 shadow transition"
                        >
                          <Play size={12} /> Próx. Jogo
                        </button>
                        <button
                          onClick={handleUndoDefeat}
                          className="py-2 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold text-xs flex items-center justify-center gap-1 transition"
                        >
                          <RotateCcw size={12} /> Desfazer
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Manual Starter Override for Admin/Judge */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] font-mono uppercase text-slate-400">
                      Definir quem começa:
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleSelectStartingPlayer(1)}
                        className={`px-2 py-1 rounded text-[10px] font-bold border ${
                          roomState.activePlayer === 1 && !roomState.awaitingStarterChoice
                            ? 'bg-purple-600 border-purple-400 text-white'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                        }`}
                      >
                        P1
                      </button>
                      <button
                        onClick={() => handleSelectStartingPlayer(2)}
                        className={`px-2 py-1 rounded text-[10px] font-bold border ${
                          roomState.activePlayer === 2 && !roomState.awaitingStarterChoice
                            ? 'bg-cyan-500 border-cyan-300 text-slate-950'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                        }`}
                      >
                        P2
                      </button>
                    </div>
                  </div>
                </div>

                {/* Section 1: Card Display on Screen (Camera Recognition + Fast Search) */}
                <div className="p-4 border-b border-purple-500/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-cinzel font-black text-xs sm:text-sm text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                      <ScanLine size={15} className="text-cyan-400" />
                      <span>Mostrar Carta na Tela</span>
                    </h3>
                    {roomState.spotlightCard && (
                      <button
                        onClick={clearSpotlightCard}
                        className="text-[10px] font-bold text-red-400 hover:text-red-300 underline"
                      >
                        Ocultar Atual
                      </button>
                    )}
                  </div>

                  {/* Camera Recognition Box */}
                  <div className="p-3 rounded-xl bg-gradient-to-br from-purple-950/70 to-slate-900 border border-cyan-500/40 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-cyan-300 flex items-center gap-1">
                        <Wand2 size={13} /> 1. Reconhecimento por Câmera
                      </span>
                      <div className="flex items-center gap-1 text-[10px]">
                        <button
                          onClick={() => setScanTargetSide('p1')}
                          className={`px-2 py-0.5 rounded font-bold ${
                            scanTargetSide === 'p1'
                              ? 'bg-purple-600 text-white'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          Cam P1
                        </button>
                        <button
                          onClick={() => setScanTargetSide('p2')}
                          className={`px-2 py-0.5 rounded font-bold ${
                            scanTargetSide === 'p2'
                              ? 'bg-cyan-600 text-slate-950'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          Cam P2
                        </button>
                      </div>
                    </div>

                    <button
                      onClick={handleRecognizeCardFromCamera}
                      disabled={isScanningCamera}
                      className="w-full py-2 px-3 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow transition"
                    >
                      <ScanLine size={14} />
                      <span>
                        {isScanningCamera
                          ? 'Escaneando Transmissão...'
                          : `Escanear Campo (${scanTargetSide === 'p1' ? roomState.p1Name : roomState.p2Name})`}
                      </span>
                    </button>

                    {scanResultMsg && (
                      <p className="text-[10px] text-amber-200 bg-black/50 p-1.5 rounded border border-amber-500/30">
                        {scanResultMsg}
                      </p>
                    )}
                  </div>

                  {/* Fast Admin/Judge Type-and-Click Search */}
                  <div className="space-y-2">
                    <label className="block text-[11px] font-bold text-amber-200">
                      2. Busca Rápida (Exibe na tela para todos):
                    </label>
                    <div className="relative">
                      <Search
                        size={14}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        type="text"
                        value={cardSearchQuery}
                        onChange={(e) => setCardSearchQuery(e.target.value)}
                        placeholder="Digite o nome ou código da carta..."
                        className="w-full bg-black border border-purple-500/50 focus:border-amber-400 rounded-xl pl-8 pr-8 py-2 text-xs text-white outline-none"
                      />
                      {cardSearchQuery && (
                        <button
                          onClick={() => setCardSearchQuery('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                        >
                          <X size={13} />
                        </button>
                      )}
                    </div>

                    <div className="max-h-52 overflow-y-auto space-y-1 pr-1 divide-y divide-white/5 bg-black/50 rounded-xl border border-white/10 p-1.5">
                      {filteredSpotlightCards.map((c) => {
                        const isCurrentlyShown = roomState.spotlightCard?.name === c.name;
                        return (
                          <button
                            key={`${c.code}-${c.name}`}
                            onClick={() => triggerSpotlightCard(c, 'admin_search')}
                            className={`w-full flex items-center gap-2.5 p-1.5 rounded-lg text-left transition ${
                              isCurrentlyShown
                                ? 'bg-amber-500/25 border border-amber-400'
                                : 'hover:bg-purple-950/60'
                            }`}
                          >
                            {c.imageUrl ? (
                              <img
                                src={c.imageUrl}
                                alt={c.name}
                                className="w-8 h-11 object-cover rounded border border-white/20 shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-11 rounded bg-purple-900 flex items-center justify-center text-[9px] font-bold text-white shrink-0">
                                LD
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="text-xs font-bold text-white truncate">{c.name}</div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {c.type} • CT {c.ct} {c.archetype ? `• ${c.archetype}` : ''}
                              </div>
                            </div>
                            <span className="px-2 py-1 rounded bg-amber-500 text-slate-950 font-black text-[10px] shrink-0">
                              {isCurrentlyShown ? 'Na Tela' : 'Mostrar'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Section 2: Admin / Judge Camera Calibration & Broadcast Controls */}
                <div className="p-4 border-b border-purple-500/30 space-y-3">
                  <h3 className="font-cinzel font-black text-xs sm:text-sm text-purple-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Tv size={15} className="text-amber-400" />
                    <span>Câmeras & Transmissão</span>
                  </h3>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleToggleLiveBroadcast(!roomState.isLiveBroadcast)}
                      className={`py-2 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 border transition ${
                        roomState.isLiveBroadcast
                          ? 'bg-red-600 border-red-300 text-white'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                      }`}
                    >
                      <Radio size={13} />
                      <span>{roomState.isLiveBroadcast ? 'Encerrar Live' : 'Iniciar Ao Vivo'}</span>
                    </button>

                    <button
                      onClick={() =>
                        void patchRoom({ adminSwapSides: !roomState.adminSwapSides })
                      }
                      className="py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 transition"
                    >
                      <RefreshCw size={13} />
                      <span>Inverter Lados</span>
                    </button>
                  </div>

                  {/* Full Camera Calibration: Rotate + Fit + Free Stretch/Squash (X & Y) */}
                  <div className="p-2.5 rounded-xl bg-black/55 border border-amber-500/35 space-y-3">
                    <span className="block text-[10px] font-mono uppercase text-amber-300 font-bold">
                      Ajuste de Câmera (Girar, Enquadrar & Esticar/Achatar):
                    </span>

                    {([1, 2] as const).map((pNum) => {
                      const rot: CameraRotation =
                        (pNum === 1 ? roomState.p1CamRotation : roomState.p2CamRotation) ?? 0;
                      const fit: CameraFitMode =
                        (pNum === 1 ? roomState.p1CamFit : roomState.p2CamFit) ?? 'contain';
                      const sxPct = snapScalePercent(
                        pNum === 1 ? roomState.p1CamScaleX : roomState.p2CamScaleX
                      );
                      const syPct = snapScalePercent(
                        pNum === 1 ? roomState.p1CamScaleY : roomState.p2CamScaleY
                      );
                      const label = pNum === 1 ? roomState.p1Name : roomState.p2Name;

                      return (
                        <div
                          key={pNum}
                          className="bg-slate-950/85 border border-white/10 rounded-xl p-2.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span
                                className={`text-[10px] font-black mr-1 ${
                                  pNum === 1 ? 'text-purple-300' : 'text-cyan-300'
                                }`}
                              >
                                P{pNum}
                              </span>
                              <span className="text-[11px] font-bold text-white truncate">
                                {label.split(' ')[0]}
                              </span>
                              <span className="ml-1.5 text-[10px] font-mono text-amber-300">
                                ({rot}°)
                              </span>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() => handleRotatePlayerCamera(pNum, -90)}
                                className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
                                title="Girar -90°"
                              >
                                <RotateCcw size={12} />
                              </button>
                              <button
                                onClick={() => handleRotatePlayerCamera(pNum, 90)}
                                className="p-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-black"
                                title="Girar +90°"
                              >
                                <RotateCw size={12} />
                              </button>
                              <button
                                onClick={() => handleResetPlayerCameraCalibration(pNum)}
                                className="px-1.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[9px] font-bold text-slate-300 hover:text-white"
                                title="Resetar rotação e escala para 100%"
                              >
                                Reset
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-1">
                            {(['contain', 'cover', 'fill'] as CameraFitMode[]).map((mode) => (
                              <button
                                key={mode}
                                onClick={() => handleSetPlayerCameraFit(pNum, mode)}
                                className={`py-1 rounded text-[10px] font-bold border transition ${
                                  fit === mode
                                    ? 'bg-purple-600 border-purple-400 text-white'
                                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                                }`}
                              >
                                {FIT_MODE_LABELS[mode]}
                              </button>
                            ))}
                          </div>

                          {/* Width (Horizontal Stretch / Squash X) */}
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[10px]">
                              <span className="text-slate-300 font-bold">
                                Largura (Horizontal)
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() =>
                                    handleSetPlayerCameraScale(pNum, 'x', (sxPct - 5) / 100, true)
                                  }
                                  className="w-4 h-4 rounded bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center"
                                >
                                  <Minus size={10} />
                                </button>
                                <span className="font-mono text-amber-300 w-9 text-center font-bold">
                                  {sxPct}%
                                </span>
                                <button
                                  onClick={() =>
                                    handleSetPlayerCameraScale(pNum, 'x', (sxPct + 5) / 100, true)
                                  }
                                  className="w-4 h-4 rounded bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center"
                                >
                                  <Plus size={10} />
                                </button>
                              </div>
                            </div>
                            <input
                              type="range"
                              min={50}
                              max={200}
                              step={5}
                              value={sxPct}
                              onChange={(e) =>
                                handleSetPlayerCameraScale(
                                  pNum,
                                  'x',
                                  Number(e.target.value) / 100,
                                  false
                                )
                              }
                              onMouseUp={(e) =>
                                handleSetPlayerCameraScale(
                                  pNum,
                                  'x',
                                  Number((e.target as HTMLInputElement).value) / 100,
                                  true
                                )
                              }
                              onTouchEnd={(e) =>
                                handleSetPlayerCameraScale(
                                  pNum,
                                  'x',
                                  Number((e.target as HTMLInputElement).value) / 100,
                                  true
                                )
                              }
                              className="w-full accent-amber-400 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                            />
                          </div>

                          {/* Height (Vertical Stretch / Squash Y) */}
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[10px]">
                              <span className="text-slate-300 font-bold">
                                Altura (Vertical)
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() =>
                                    handleSetPlayerCameraScale(pNum, 'y', (syPct - 5) / 100, true)
                                  }
                                  className="w-4 h-4 rounded bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center"
                                >
                                  <Minus size={10} />
                                </button>
                                <span className="font-mono text-cyan-300 w-9 text-center font-bold">
                                  {syPct}%
                                </span>
                                <button
                                  onClick={() =>
                                    handleSetPlayerCameraScale(pNum, 'y', (syPct + 5) / 100, true)
                                  }
                                  className="w-4 h-4 rounded bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center"
                                >
                                  <Plus size={10} />
                                </button>
                              </div>
                            </div>
                            <input
                              type="range"
                              min={50}
                              max={200}
                              step={5}
                              value={syPct}
                              onChange={(e) =>
                                handleSetPlayerCameraScale(
                                  pNum,
                                  'y',
                                  Number(e.target.value) / 100,
                                  false
                                )
                              }
                              onMouseUp={(e) =>
                                handleSetPlayerCameraScale(
                                  pNum,
                                  'y',
                                  Number((e.target as HTMLInputElement).value) / 100,
                                  true
                                )
                              }
                              onTouchEnd={(e) =>
                                handleSetPlayerCameraScale(
                                  pNum,
                                  'y',
                                  Number((e.target as HTMLInputElement).value) / 100,
                                  true
                                )
                              }
                              className="w-full accent-cyan-400 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Camera Focus Mode */}
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                      Foco das Telas:
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        onClick={() => void patchRoom({ adminFocusTarget: 'split' })}
                        className={`py-1.5 rounded-lg text-[10px] font-bold border ${
                          roomState.adminFocusTarget === 'split'
                            ? 'bg-purple-600 border-purple-300 text-white'
                            : 'bg-slate-900 border-slate-700 text-slate-400'
                        }`}
                      >
                        Tela Dividida
                      </button>
                      <button
                        onClick={() => void patchRoom({ adminFocusTarget: 'p1_deck' })}
                        className={`py-1.5 rounded-lg text-[10px] font-bold border truncate px-1 ${
                          roomState.adminFocusTarget === 'p1_deck'
                            ? 'bg-purple-600 border-purple-300 text-white'
                            : 'bg-slate-900 border-slate-700 text-slate-400'
                        }`}
                      >
                        Foco {roomState.p1Name}
                      </button>
                      <button
                        onClick={() => void patchRoom({ adminFocusTarget: 'p2_deck' })}
                        className={`py-1.5 rounded-lg text-[10px] font-bold border truncate px-1 ${
                          roomState.adminFocusTarget === 'p2_deck'
                            ? 'bg-cyan-600 border-cyan-300 text-slate-950'
                            : 'bg-slate-900 border-slate-700 text-slate-400'
                        }`}
                      >
                        Foco {roomState.p2Name}
                      </button>
                    </div>
                  </div>

                  {/* Referee & Ticker Text */}
                  <div className="space-y-2">
                    <div>
                      <label className="block text-[10px] font-mono uppercase text-slate-400 mb-0.5">
                        Juiz da Partida:
                      </label>
                      <input
                        type="text"
                        value={refereeDraft}
                        onChange={(e) => setRefereeDraft(e.target.value)}
                        onBlur={() => {
                          if (refereeDraft !== roomState.refereeName) {
                            void patchRoom({ refereeName: refereeDraft });
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void patchRoom({ refereeName: refereeDraft });
                        }}
                        className="w-full bg-black border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                        placeholder="Nome do Juiz..."
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono uppercase text-slate-400 mb-0.5">
                        Letreiro da Transmissão:
                      </label>
                      <input
                        type="text"
                        value={bannerDraft}
                        onChange={(e) => setBannerDraft(e.target.value)}
                        onBlur={() => {
                          if (bannerDraft !== roomState.broadcastBannerText) {
                            void patchRoom({ broadcastBannerText: bannerDraft });
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void patchRoom({ broadcastBannerText: bannerDraft });
                        }}
                        className="w-full bg-black border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                  </div>

                  {/* Officialize MD3 Result or W.O. directly from Studio */}
                  {onSaveMatchScore && (
                    <div className="pt-2 border-t border-white/10 space-y-2">
                      <span className="block text-[10px] font-mono uppercase text-amber-300 font-bold">
                        Homologar Resultado Oficial da Partida (MD3):
                      </span>
                      <button
                        onClick={() => handleFinishMd3FromStudio()}
                        className="w-full py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-md"
                      >
                        <CheckCircle2 size={14} />
                        <span>
                          Encerrar MD3 ({roomState.p1Wins} x {roomState.p2Wins}) & Computar Pontos
                        </span>
                      </button>

                      <div className="grid grid-cols-2 gap-1.5">
                        {match.player1 && (
                          <button
                            onClick={() => handleFinishMd3FromStudio(match.player1!.id)}
                            className="py-1.5 px-2 rounded-lg bg-amber-950/80 hover:bg-amber-900 border border-amber-500/40 text-amber-300 text-[10px] font-bold truncate"
                            title="W.O. concede 3 pontos para quem compareceu"
                          >
                            W.O. p/ {roomState.p1Name} (+3 pts)
                          </button>
                        )}
                        {match.player2 && (
                          <button
                            onClick={() => handleFinishMd3FromStudio(match.player2!.id)}
                            className="py-1.5 px-2 rounded-lg bg-amber-950/80 hover:bg-amber-900 border border-amber-500/40 text-amber-300 text-[10px] font-bold truncate"
                            title="W.O. concede 3 pontos para quem compareceu"
                          >
                            W.O. p/ {roomState.p2Name} (+3 pts)
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Section 3: Recently Shown Cards (Re-show for Admin/Judge) & Action Log */}
                <div className="p-4 space-y-3 flex-1">
                  {roomState.spotlightHistory && roomState.spotlightHistory.length > 0 && (
                    <div>
                      <span className="block text-[10px] font-mono uppercase text-slate-400 mb-1.5">
                        Cartas Recentes (Clique p/ Reexibir):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {roomState.spotlightHistory.map((h, i) => (
                          <button
                            key={`${h.code}-${i}`}
                            onClick={() => void patchRoom({ spotlightCard: h })}
                            className="px-2 py-1 rounded-lg bg-purple-950/70 hover:bg-purple-800 border border-purple-500/30 text-[10px] font-bold text-purple-200 truncate max-w-[140px]"
                          >
                            {h.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <span className="block text-[10px] font-mono uppercase text-slate-400 mb-1.5 flex items-center gap-1">
                      <History size={11} /> Log da Partida:
                    </span>
                    <div className="space-y-1 max-h-48 overflow-y-auto text-[10px] font-mono bg-black/60 p-2 rounded-xl border border-white/10">
                      {(roomState.actionLogs || []).length === 0 ? (
                        <span className="text-slate-500">Nenhuma ação registrada ainda.</span>
                      ) : (
                        roomState.actionLogs.map((log, i) => (
                          <div key={i} className="text-slate-300 border-b border-white/5 pb-1">
                            <span className="text-amber-400">[R{log.round}]</span> {log.text}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              /* PAINEL LIMPO PARA PÚBLICO & JOGADORES: SOMENTE CARTA MOSTRADA + LOG DA PARTIDA */
              <div className="p-4 space-y-4 flex-1 flex flex-col">
                {/* Carta Mostrada (somente quando houver carta ativa, sem texto de admin) */}
                {roomState.spotlightCard && (
                  <div className="space-y-2 shrink-0">
                    <span className="block text-[10px] font-mono uppercase text-amber-300 font-bold flex items-center gap-1.5">
                      <Sparkles size={12} /> Carta em Destaque
                    </span>
                    <div className="p-2.5 rounded-xl bg-amber-950/25 border border-amber-400/50 flex gap-2.5 items-start">
                      {roomState.spotlightCard.imageUrl ? (
                        <img
                          src={roomState.spotlightCard.imageUrl}
                          alt={roomState.spotlightCard.name}
                          className="w-20 aspect-[704/987] object-cover rounded-lg border border-amber-400/60 shrink-0"
                        />
                      ) : (
                        <div className="w-20 aspect-[704/987] rounded-lg bg-purple-900 flex items-center justify-center text-[10px] font-bold text-amber-200 shrink-0">
                          LD
                        </div>
                      )}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="text-xs font-cinzel font-black text-white leading-tight">
                          {roomState.spotlightCard.name}
                        </div>
                        <div className="text-[10px] font-mono text-purple-200">
                          {roomState.spotlightCard.type} • CT {roomState.spotlightCard.ct}
                        </div>
                        {(roomState.spotlightCard.attack !== undefined ||
                          roomState.spotlightCard.defense !== undefined) && (
                          <div className="flex items-center gap-2 text-[10px] font-mono font-bold">
                            <span className="text-red-400">
                              ATK {roomState.spotlightCard.attack ?? 0}
                            </span>
                            <span className="text-cyan-300">
                              DEF {roomState.spotlightCard.defense ?? 0}
                            </span>
                          </div>
                        )}
                        <p className="text-[11px] text-slate-300 leading-snug max-h-28 overflow-y-auto">
                          {roomState.spotlightCard.description || 'Sem descrição adicional.'}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Log da Partida */}
                <div className="flex-1 flex flex-col min-h-0">
                  <span className="block text-[10px] font-mono uppercase text-slate-400 mb-1.5 flex items-center gap-1 shrink-0">
                    <History size={11} /> Log da Partida
                  </span>
                  <div className="flex-1 space-y-1 overflow-y-auto text-[11px] font-mono bg-black/60 p-2.5 rounded-xl border border-white/10">
                    {(roomState.actionLogs || []).length === 0 ? (
                      <span className="text-slate-500">Aguardando jogadas...</span>
                    ) : (
                      roomState.actionLogs.map((log, i) => (
                        <div key={i} className="text-slate-300 border-b border-white/5 pb-1.5">
                          <span className="text-amber-400">[R{log.round}]</span> {log.text}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
