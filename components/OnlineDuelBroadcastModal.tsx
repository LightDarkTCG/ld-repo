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
  Headphones,
  ChevronLeft,
  ChevronRight,
  Heart,
  Flame,
  Droplet,
  Gem,
  Brain,
  Layers,
  ShieldCheck,
  Lock,
  Clock,
  Check,
  Flag
} from 'lucide-react';
import { doc, getDoc, setDoc, updateDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../authService';
import { useCards } from '../CardContext';
import { CardData } from '../types';
import {
  Match,
  Referee,
  MatchAuditRecord,
  setTournamentMatchLiveStatus,
  mergeMatchAuditRecords,
  agreeNoJudgeModeForMatch,
  syncMatchAuditRecordToTournament,
  submitNoJudgeMatchResult
} from '../tournamentService';
import {
  captureAndUploadPlatformScreenshot,
  formatAuditTimeOnly
} from '../utils/duelScreenshotCompositor';
import { MatchAuditViewerModal } from './MatchAuditViewerModal';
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
import {
  ActiveFieldEffect,
  DuelFieldAutomationPanel,
  ActiveFieldAurasBar,
  applyActiveFieldEffectsOnTurnStart
} from './DuelFieldAutomationPanel';
import {
  ARENA_TEXTURES,
  LOW_LIFE_THRESHOLD,
  BroadcastCinematicEvent,
  StageBurstItem,
  DiabloLifeOrbVfx,
  ManaParticlesVfx,
  ResourceWingWebGLVfx,
  StageCinematicLayer,
  TurnTransitionBanner
} from './DuelCinematicOverlays';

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
  /** Permite que ambos os jogadores concordem em jogar sem juiz e salvem para aprovação posterior */
  allowNoJudgeMatches?: boolean;
  onNoJudgeMatchUpdated?: (updatedMatch: Match) => void;
  /** Modo local de teste/preview da estética e ferramentas sem gravar nada no Firestore */
  sandboxMode?: boolean;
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
  // Active Per-Turn Card Field Automation (e.g. Busca Pela Eternidade, Arqcuia, or any catalog card)
  activeFieldEffects?: ActiveFieldEffect[];
  // Synced Broadcast Cinematic Events (Damage, Heal, Resource, Turn Banner, Defeat)
  lastBroadcastEvent?: BroadcastCinematicEvent | null;
  // Legacy fallback fields (read-only compatibility)
  p1DeckFrame?: string;
  p2DeckFrame?: string;
  // Active Spotlight Card on Screen (strictly controlled by Admin / Judge)
  spotlightCard: SpotlightCardState | null;
  spotlightHistory: SpotlightCardState[];
  actionLogs: CompactActionLogEntry[];
  // Modo Sem Juiz (Acordo entre Jogadores) & Fila de Aprovação
  noJudgeMode?: boolean;
  p1NoJudgeAgreed?: boolean;
  p2NoJudgeAgreed?: boolean;
  p1SubmittedScore?: { score1: number; score2: number; atMs: number } | null;
  p2SubmittedScore?: { score1: number; score2: number; atMs: number } | null;
  approvalStatus?: 'none' | 'pending_approval' | 'approved' | 'rejected';
  // Auditoria Automática (Prints da Plataforma & Horários)
  auditRecord?: MatchAuditRecord;
  p1LifeLostInGame?: number;
  p2LifeLostInGame?: number;
  capturedAuditTriggers?: Record<string, boolean>;
  updatedAt: number;
}

export type ActionLogKind =
  | 'life'
  | 'mana'
  | 'ct'
  | 'primordial'
  | 'runes'
  | 'sanity'
  | 'turn'
  | 'card'
  | 'aura'
  | 'dice'
  | 'defeat'
  | 'match';

export interface CompactActionLogEntry {
  round: number;
  text: string;
  timestamp: number;
  actor?: 'P1' | 'P2' | 'JUIZ';
  kind?: ActionLogKind;
  value?: string;
  cardImageUrl?: string;
  cardName?: string;
}

const ARENA_FACTIONS = [
  'Herdeiros do Caos',
  'Escolhidos',
  'Seguidores da Lua',
  'Soldado da Ordem',
  'Disruptores',
  'Conceitos'
] as const;

function pickRandomMatchFactions(): [string, string] {
  const pool = [...ARENA_FACTIONS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return [pool[0], pool[1]];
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
  const solidMedia = 'opacity-100 mix-blend-normal bg-black transition-transform duration-300';
  if (rotation === 90) {
    return `absolute top-1/2 left-1/2 w-[56.25%] h-[177.7778%] -translate-x-1/2 -translate-y-1/2 rotate-90 ${fitClass} ${defeatFilter} ${solidMedia}`;
  }
  if (rotation === 270) {
    return `absolute top-1/2 left-1/2 w-[56.25%] h-[177.7778%] -translate-x-1/2 -translate-y-1/2 -rotate-90 ${fitClass} ${defeatFilter} ${solidMedia}`;
  }
  if (rotation === 180) {
    return `w-full h-full rotate-180 ${fitClass} ${defeatFilter} ${solidMedia}`;
  }
  return `w-full h-full ${fitClass} ${defeatFilter} ${solidMedia}`;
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
  onSaveMatchScore,
  allowNoJudgeMatches = true,
  onNoJudgeMatchUpdated,
  sandboxMode = false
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
    sandboxMode || isAdmin || isJudge || canManageTournaments || isTournamentReferee || isAdminOrCreator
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
    isLiveBroadcast: sandboxMode ? true : Boolean(match.isLive),
    broadcastTitle: sandboxMode
      ? 'Estúdio de Teste · Arena Luz vs Trevas'
      : `${tournamentName || 'Copa Light Dark'} • Rodada ${match.round}`,
    broadcastBannerText: sandboxMode
      ? 'MODO DE TESTE LOCAL • EXPERIMENTE ANIMAÇÕES, VIDA CRÍTICA, EFEITOS POR TURNO E PAINEL DO JUIZ'
      : 'TRANSMISSÃO OFICIAL MD3 • VITÓRIA = 3 PTS | EMPATE = 1 PT | W.O. = 3 PTS',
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
    awaitingStarterChoice: sandboxMode ? false : (match.score1 ?? 0) === 0 && (match.score2 ?? 0) === 0,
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
    activeFieldEffects: [],
    lastBroadcastEvent: null,
    spotlightCard: null,
    spotlightHistory: [],
    actionLogs: [],
    noJudgeMode: Boolean(match.noJudgeMode),
    p1NoJudgeAgreed: Boolean(match.p1NoJudgeAgreed),
    p2NoJudgeAgreed: Boolean(match.p2NoJudgeAgreed),
    p1SubmittedScore: match.p1SubmittedScore || null,
    p2SubmittedScore: match.p2SubmittedScore || null,
    approvalStatus: match.approvalStatus || 'none',
    auditRecord: match.auditRecord || {
      roundTimestamps: [],
      gameTimestamps: [],
      screenshots: []
    },
    p1LifeLostInGame: 0,
    p2LifeLostInGame: 0,
    capturedAuditTriggers: {},
    updatedAt: Date.now()
  });

  const roomStateRef = useRef<LiveDuelRoomState>(roomState);
  roomStateRef.current = roomState;
  const inFlightAuditTriggersRef = useRef<Set<string>>(new Set());

  // Modo Sem Juiz + Auditoria Modal UI
  const [showNoJudgePanel, setShowNoJudgePanel] = useState(false);
  const [noJudgeS1, setNoJudgeS1] = useState<number>(match.score1 ?? 0);
  const [noJudgeS2, setNoJudgeS2] = useState<number>(match.score2 ?? 0);
  const [noJudgeBusy, setNoJudgeBusy] = useState(false);
  const [noJudgeFeedback, setNoJudgeFeedback] = useState<string | null>(null);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [manualShotBusy, setManualShotBusy] = useState(false);

  const effectiveNoJudgeMode = Boolean(
    roomState.noJudgeMode ||
      match.noJudgeMode ||
      ((roomState.p1NoJudgeAgreed || match.p1NoJudgeAgreed) &&
        (roomState.p2NoJudgeAgreed || match.p2NoJudgeAgreed))
  );
  const effectiveP1Agreed = Boolean(
    roomState.p1NoJudgeAgreed || match.p1NoJudgeAgreed || effectiveNoJudgeMode
  );
  const effectiveP2Agreed = Boolean(
    roomState.p2NoJudgeAgreed || match.p2NoJudgeAgreed || effectiveNoJudgeMode
  );
  const effectiveApprovalStatus = roomState.approvalStatus || match.approvalStatus || 'none';

  useEffect(() => {
    setNoJudgeS1(roomState.p1Wins);
    setNoJudgeS2(roomState.p2Wins);
  }, [roomState.p1Wins, roomState.p2Wins]);

  useEffect(() => {
    setRoomState((prev) => ({
      ...prev,
      noJudgeMode: Boolean(prev.noJudgeMode || match.noJudgeMode),
      p1NoJudgeAgreed: Boolean(prev.p1NoJudgeAgreed || match.p1NoJudgeAgreed),
      p2NoJudgeAgreed: Boolean(prev.p2NoJudgeAgreed || match.p2NoJudgeAgreed),
      approvalStatus: match.approvalStatus || prev.approvalStatus || 'none',
      p1SubmittedScore: match.p1SubmittedScore !== undefined ? match.p1SubmittedScore : prev.p1SubmittedScore,
      p2SubmittedScore: match.p2SubmittedScore !== undefined ? match.p2SubmittedScore : prev.p2SubmittedScore,
      auditRecord: mergeMatchAuditRecords(prev.auditRecord, match.auditRecord)
    }));
  }, [
    match.noJudgeMode,
    match.p1NoJudgeAgreed,
    match.p2NoJudgeAgreed,
    match.approvalStatus,
    match.p1SubmittedScore,
    match.p2SubmittedScore,
    match.auditRecord
  ]);

  // Silent Cinematic Feedback State + Randomized Faction Titles per Match
  const [matchFactions, setMatchFactions] = useState<[string, string]>(() =>
    pickRandomMatchFactions()
  );
  const [activeTurnBanner, setActiveTurnBanner] = useState<BroadcastCinematicEvent | null>(null);
  const [p1Bursts, setP1Bursts] = useState<StageBurstItem[]>([]);
  const [p2Bursts, setP2Bursts] = useState<StageBurstItem[]>([]);
  const [p1Flash, setP1Flash] = useState<'damage' | 'heal' | null>(null);
  const [p2Flash, setP2Flash] = useState<'damage' | 'heal' | null>(null);
  const [p1ShakeKey, setP1ShakeKey] = useState(0);
  const [p2ShakeKey, setP2ShakeKey] = useState(0);
  const lastHandledEventIdRef = useRef<number>(0);

  useEffect(() => {
    if (isOpen) {
      setMatchFactions(pickRandomMatchFactions());
    }
  }, [isOpen, match.id]);

  const pushStageBurst = useCallback(
    (targetPlayer: 1 | 2, burst: Omit<StageBurstItem, 'id'>, durationMs = 1500) => {
      const id = `burst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const setter = targetPlayer === 1 ? setP1Bursts : setP2Bursts;
      setter((prev) => [...prev.slice(-3), { ...burst, id }]);
      window.setTimeout(() => {
        setter((prev) => prev.filter((item) => item.id !== id));
      }, durationMs);
    },
    []
  );

  const triggerStageFlash = useCallback((targetPlayer: 1 | 2, kind: 'damage' | 'heal') => {
    const setFlash = targetPlayer === 1 ? setP1Flash : setP2Flash;
    setFlash(kind);
    if (kind === 'damage') {
      if (targetPlayer === 1) setP1ShakeKey((k) => k + 1);
      else setP2ShakeKey((k) => k + 1);
    }
    window.setTimeout(() => {
      setFlash((curr) => (curr === kind ? null : curr));
    }, 850);
  }, []);

  // React to synced room cinematic events (100% silent visual feedback)
  useEffect(() => {
    const ev = roomState.lastBroadcastEvent;
    if (!ev || !ev.id) return;
    if (ev.id === lastHandledEventIdRef.current) return;
    if (Date.now() - ev.id > 12_000) {
      lastHandledEventIdRef.current = ev.id;
      return;
    }
    lastHandledEventIdRef.current = ev.id;

    if (ev.kind === 'turn_change' || ev.kind === 'round_start') {
      setActiveTurnBanner(ev);
      const hasAuraBursts = Array.isArray(ev.auraBursts) && ev.auraBursts.length > 0;
      if (hasAuraBursts && ev.auraBursts) {
        ev.auraBursts.forEach((ab, idx) => {
          window.setTimeout(() => {
            pushStageBurst(
              ab.targetPlayer,
              {
                kind: 'aura',
                text: ab.text,
                subText: ab.subText,
                cardImageUrl: ab.cardImageUrl
              },
              2900
            );
          }, 240 + idx * 240);
        });
      }
      const timer = window.setTimeout(
        () => {
          setActiveTurnBanner((curr) => (curr?.id === ev.id ? null : curr));
        },
        hasAuraBursts ? 3850 : 2250
      );
      return () => window.clearTimeout(timer);
    }

    if (ev.kind === 'damage' && ev.targetPlayer) {
      const amount = Math.abs(ev.delta || 0);
      pushStageBurst(ev.targetPlayer, {
        kind: 'damage',
        text: amount > 0 ? `-${amount}` : ev.label,
        subText: ev.statLabel
      });
      triggerStageFlash(ev.targetPlayer, 'damage');
    } else if (ev.kind === 'heal' && ev.targetPlayer) {
      const amount = Math.abs(ev.delta || 0);
      pushStageBurst(ev.targetPlayer, {
        kind: 'heal',
        text: amount > 0 ? `+${amount}` : ev.label,
        subText: ev.statLabel
      });
      triggerStageFlash(ev.targetPlayer, 'heal');
    } else if (ev.kind === 'resource' && ev.targetPlayer) {
      const d = ev.delta || 0;
      const sign = d > 0 ? `+${d}` : `${d}`;
      pushStageBurst(ev.targetPlayer, {
        kind: 'resource',
        text: `${sign} ${ev.statLabel || ''}`.trim(),
        subText: ev.subLabel
      });
    }
  }, [roomState.lastBroadcastEvent, pushStageBurst, triggerStageFlash]);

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
  const [showSideDrawer, setShowSideDrawer] = useState(false);
  const [showDicePopover, setShowDicePopover] = useState(false);
  const [showPlayerAurasPanel, setShowPlayerAurasPanel] = useState(false);
  const [judgeDrawerTab, setJudgeDrawerTab] = useState<'auras' | 'card' | 'media' | 'match'>('auras');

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
    if (sandboxMode || !isOpen || !roomId) return;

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
  }, [sandboxMode, isOpen, roomId]);

  const patchRoom = useCallback(
    async (patch: Partial<LiveDuelRoomState>) => {
      setRoomState((prev) => ({ ...prev, ...patch, updatedAt: Date.now() }));
      if (sandboxMode) return;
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
    [roomId, sandboxMode]
  );

  // --- REAL-TIME ONLINE PRESENCE (PLAYERS, JUDGES & SPECTATORS) ---
  const presenceDisplayName = useMemo(() => {
    if (myRole === 'p1') return roomState.p1Name || currentUserName || user?.displayName || 'Jogador 1';
    if (myRole === 'p2') return roomState.p2Name || currentUserName || user?.displayName || 'Jogador 2';
    if (myRole === 'admin') return currentUserName || user?.displayName || roomState.refereeName || 'Juiz / Admin';
    return (currentUserName || user?.displayName || '').trim() || 'Visitante';
  }, [myRole, roomState.p1Name, roomState.p2Name, roomState.refereeName, currentUserName, user?.displayName]);

  const { presenceId, onlineViewers } = useDuelRoomPresence({
    enabled: !sandboxMode && isOpen && Boolean(roomId),
    roomId,
    uid: effectiveUid,
    name: presenceDisplayName,
    photoURL: user?.photoURL || '',
    role: myRole
  });

  // --- REAL-TIME LIVEKIT CLOUD (SFU) WITH AUTOMATIC WEBRTC P2P FALLBACK ---
  const liveKit = useLiveKitDuelRoom({
    enabled: !sandboxMode && isOpen && Boolean(roomId),
    roomId,
    role: myRole,
    participantName: presenceDisplayName,
    broadcasterSlot: authorizedBroadcasterSlot,
    fieldStream,
    judgeAudioStream: isJudgeOrAdmin ? judgeAudioStream : null
  });

  const useP2PFallback = !sandboxMode && (liveKit.status === 'unavailable' || liveKit.status === 'error');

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

  const appendLog = (
    text: string,
    extraPatch: Partial<LiveDuelRoomState> = {},
    meta?: Partial<Omit<CompactActionLogEntry, 'round' | 'text' | 'timestamp'>>
  ) => {
    const entry: CompactActionLogEntry = {
      round: roomState.rounds,
      text,
      timestamp: Date.now(),
      ...(meta || {})
    };
    const nextLogs = [entry, ...(roomState.actionLogs || []).slice(0, 29)];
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
    const actor: 'P1' | 'P2' | 'JUIZ' =
      authorizedBroadcasterSlot === 'p1'
        ? 'P1'
        : authorizedBroadcasterSlot === 'p2'
          ? 'P2'
          : 'JUIZ';

    const roll: DiceRollState = {
      id: `roll_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      mode: 'single',
      sides,
      rollerName: rollerLabel,
      value,
      timestamp: Date.now()
    };

    appendLog(
      `D${sides}: ${value}`,
      { lastDiceRoll: roll },
      { actor, kind: 'dice', value: `D${sides} → ${value}` }
    );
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

  // Strict Active-Turn Passing: ONLY the player whose turn it currently is can pass the turn (or Judge/Admin in Judge view)
  const isMyActiveTurn = Boolean(
    sandboxMode ||
      (myRole === 'p1' && isRealP1 && roomState.activePlayer === 1) ||
      (myRole === 'p2' && isRealP2 && roomState.activePlayer === 2)
  );
  const canPassTurnNow = Boolean(
    !roomState.defeatedPlayer &&
      (isMyActiveTurn || (myRole === 'admin' && isJudgeOrAdmin))
  );

  // Automatic Platform-Only Spectator Screenshot Capture + Persistence to DuelRoom & Tournament Match
  const triggerAutoAuditScreenshot = useCallback(
    async (
      triggerKey: string,
      triggerLabel: string,
      snapshotOverride?: Partial<LiveDuelRoomState>,
      options?: { forceManual?: boolean }
    ) => {
      if (sandboxMode || !tournamentId || !match.id) return;
      const latest = { ...roomStateRef.current, ...(snapshotOverride || {}) };
      if (!options?.forceManual) {
        if (inFlightAuditTriggersRef.current.has(triggerKey)) return;
        if (latest.capturedAuditTriggers?.[triggerKey]) return;
      }

      inFlightAuditTriggersRef.current.add(triggerKey);
      const nextCapturedMap = {
        ...(latest.capturedAuditTriggers || {}),
        [triggerKey]: true
      };
      if (!options?.forceManual) {
        void patchRoom({ capturedAuditTriggers: nextCapturedMap });
      }

      try {
        const gNum = latest.currentGameNumber || Math.max(1, latest.p1Wins + latest.p2Wins + 1);
        const shot = await captureAndUploadPlatformScreenshot({
          tournamentId,
          matchId: match.id,
          broadcastTitle: latest.broadcastTitle,
          refereeName: latest.refereeName || 'Juiz Oficial',
          noJudgeMode: Boolean(latest.noJudgeMode || effectiveNoJudgeMode),
          isLiveBroadcast: Boolean(latest.isLiveBroadcast),
          currentGameNumber: gNum,
          roundNumber: latest.rounds || 1,
          activePlayer: latest.activePlayer || 1,
          adminSwapSides: Boolean(latest.adminSwapSides),
          adminFocusTarget: latest.adminFocusTarget || 'split',
          triggerKey,
          triggerLabel,
          capturedBy: effectiveName,
          p1: {
            playerNum: 1,
            name: latest.p1Name,
            wins: latest.p1Wins,
            life: latest.p1Life,
            mana: latest.p1Mana,
            ct: latest.p1CtReduction,
            primordial: latest.p1DeckDamage,
            runes: latest.p1Runes,
            sanity: latest.p1Insanity,
            isTurn: latest.activePlayer === 1 && !latest.defeatedPlayer,
            isDefeated: latest.defeatedPlayer === 1,
            videoEl: authorizedBroadcasterSlot === 'p1' ? fieldVideoRef.current : remoteP1VideoRef.current,
            fallbackFrameUrl: remoteP1.fallbackFieldFrame || latest.p1DeckFrame,
            rotation: latest.p1CamRotation ?? 0,
            fit: latest.p1CamFit ?? 'contain',
            scaleX: latest.p1CamScaleX ?? 1,
            scaleY: latest.p1CamScaleY ?? 1,
            markers: latest.p1BoardMarkers || []
          },
          p2: {
            playerNum: 2,
            name: latest.p2Name,
            wins: latest.p2Wins,
            life: latest.p2Life,
            mana: latest.p2Mana,
            ct: latest.p2CtReduction,
            primordial: latest.p2DeckDamage,
            runes: latest.p2Runes,
            sanity: latest.p2Insanity,
            isTurn: latest.activePlayer === 2 && !latest.defeatedPlayer,
            isDefeated: latest.defeatedPlayer === 2,
            videoEl: authorizedBroadcasterSlot === 'p2' ? fieldVideoRef.current : remoteP2VideoRef.current,
            fallbackFrameUrl: remoteP2.fallbackFieldFrame || latest.p2DeckFrame,
            rotation: latest.p2CamRotation ?? 0,
            fit: latest.p2CamFit ?? 'contain',
            scaleX: latest.p2CamScaleX ?? 1,
            scaleY: latest.p2CamScaleY ?? 1,
            markers: latest.p2BoardMarkers || []
          },
          spotlightCard:
            latest.spotlightCard && showSpotlightOverlay
              ? {
                  name: latest.spotlightCard.name,
                  type: latest.spotlightCard.type,
                  ct: latest.spotlightCard.ct,
                  imageUrl: latest.spotlightCard.imageUrl
                }
              : null
        });

        const mergedAudit = mergeMatchAuditRecords(roomStateRef.current.auditRecord, {
          screenshots: [shot]
        });
        await patchRoom({
          auditRecord: mergedAudit,
          capturedAuditTriggers: {
            ...(roomStateRef.current.capturedAuditTriggers || {}),
            [triggerKey]: true
          }
        });
        await syncMatchAuditRecordToTournament(tournamentId, match.id, mergedAudit);
      } catch (err) {
        console.warn('Erro ao capturar print automático da partida:', err);
        inFlightAuditTriggersRef.current.delete(triggerKey);
      }
    },
    [
      sandboxMode,
      tournamentId,
      match.id,
      patchRoom,
      effectiveNoJudgeMode,
      effectiveName,
      authorizedBroadcasterSlot,
      remoteP1.fallbackFieldFrame,
      remoteP2.fallbackFieldFrame,
      showSpotlightOverlay
    ]
  );

  // Fallback auto-capture for Game Start (Jogo 1, 2, 3) when awaitingStarterChoice is already false
  useEffect(() => {
    if (!isOpen || sandboxMode || roomState.awaitingStarterChoice) return;
    const gNum = roomState.currentGameNumber || Math.max(1, roomState.p1Wins + roomState.p2Wins + 1);
    const startKey = `g${gNum}_start`;
    if (roomState.capturedAuditTriggers?.[startKey] || inFlightAuditTriggersRef.current.has(startKey)) {
      return;
    }

    const isDesignatedCapturer =
      isActiveAdminView ||
      authorizedBroadcasterSlot === 'p1' ||
      (authorizedBroadcasterSlot === 'p2' && !roomState.p1StreamSessionId);
    if (!isDesignatedCapturer) return;

    const timer = window.setTimeout(() => {
      const latest = roomStateRef.current;
      if (latest.capturedAuditTriggers?.[startKey] || inFlightAuditTriggersRef.current.has(startKey)) {
        return;
      }
      const now = Date.now();
      const existingGame = latest.auditRecord?.gameTimestamps?.find((gt) => gt.gameNumber === gNum);
      const nextAudit = mergeMatchAuditRecords(latest.auditRecord, {
        matchStartedAtMs: latest.auditRecord?.matchStartedAtMs || now,
        gameTimestamps: existingGame?.startedAtMs
          ? []
          : [{ gameNumber: gNum, startedAtMs: now }]
      });
      void patchRoom({ auditRecord: nextAudit });
      void syncMatchAuditRecordToTournament(tournamentId, match.id, nextAudit);
      void triggerAutoAuditScreenshot(startKey, `Começo da Partida ${gNum}`, {
        auditRecord: nextAudit
      });
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [
    isOpen,
    sandboxMode,
    roomState.awaitingStarterChoice,
    roomState.currentGameNumber,
    roomState.p1Wins,
    roomState.p2Wins,
    roomState.capturedAuditTriggers,
    roomState.p1StreamSessionId,
    isActiveAdminView,
    authorizedBroadcasterSlot,
    patchRoom,
    tournamentId,
    match.id,
    triggerAutoAuditScreenshot
  ]);

  const handleSelectStartingPlayer = (starterSlot: 1 | 2) => {
    if (!canChooseStarterNow && !isActiveAdminView) return;
    const starterName = starterSlot === 1 ? roomState.p1Name : roomState.p2Name;
    const chooserName =
      starterChooserSlot === 1
        ? roomState.p1Name
        : starterChooserSlot === 2
          ? roomState.p2Name
          : effectiveName;

    const now = Date.now();
    const nextAudit = mergeMatchAuditRecords(roomStateRef.current.auditRecord, {
      matchStartedAtMs: roomStateRef.current.auditRecord?.matchStartedAtMs || now,
      gameTimestamps: [{ gameNumber: currentGameNum, startedAtMs: now }]
    });

    const startPatch: Partial<LiveDuelRoomState> = {
      activePlayer: starterSlot,
      startingPlayer: starterSlot,
      rounds: 1,
      turns: 0,
      awaitingStarterChoice: false,
      p1LifeLostInGame: 0,
      p2LifeLostInGame: 0,
      auditRecord: nextAudit
    };

    appendLog(
      `⚡ Jogo ${currentGameNum}: ${chooserName} escolheu ${starterName} para começar a partida.`,
      startPatch
    );

    if (!sandboxMode) {
      void syncMatchAuditRecordToTournament(tournamentId, match.id, nextAudit);
      const startKey = `g${currentGameNum}_start`;
      window.setTimeout(() => {
        void triggerAutoAuditScreenshot(
          startKey,
          `Começo da Partida ${currentGameNum}`,
          startPatch
        );
      }, 450);
    }
  };

  // Declare Defeat: Admin/Judge can declare either side; in No-Judge mode, a player can concede their own slot!
  const handleDeclarePlayerDefeat = (loserSlot: 1 | 2) => {
    const canSelfConcedeNoJudge =
      effectiveNoJudgeMode &&
      ((loserSlot === 1 && authorizedBroadcasterSlot === 'p1') ||
        (loserSlot === 2 && authorizedBroadcasterSlot === 'p2'));
    if (!isJudgeOrAdmin && !canSelfConcedeNoJudge) return;

    const winnerSlot: 1 | 2 = loserSlot === 1 ? 2 : 1;
    const winnerName = winnerSlot === 1 ? roomState.p1Name : roomState.p2Name;

    const nextP1Wins = winnerSlot === 1 ? Math.min(2, roomState.p1Wins + 1) : roomState.p1Wins;
    const nextP2Wins = winnerSlot === 2 ? Math.min(2, roomState.p2Wins + 1) : roomState.p2Wins;

    const now = Date.now();
    const nextAudit = mergeMatchAuditRecords(roomStateRef.current.auditRecord, {
      matchStartedAtMs: roomStateRef.current.auditRecord?.matchStartedAtMs || now,
      gameTimestamps: [
        {
          gameNumber: currentGameNum,
          endedAtMs: now,
          winnerSlot,
          winnerName,
          p1LifeAtEnd: roomState.p1Life,
          p2LifeAtEnd: roomState.p2Life,
          totalRounds: roomState.rounds
        }
      ],
      roundTimestamps: [
        {
          gameNumber: currentGameNum,
          roundNumber: roomState.rounds,
          endedAtMs: now,
          p1Life: roomState.p1Life,
          p2Life: roomState.p2Life,
          p1Wins: nextP1Wins,
          p2Wins: nextP2Wins
        }
      ]
    });

    const defeatEvent: BroadcastCinematicEvent = {
      id: now,
      kind: 'defeat',
      targetPlayer: loserSlot,
      label: 'DERROTADO',
      subLabel: `Vitória de ${winnerName}`
    };

    appendLog(
      `P${loserSlot} derrotado`,
      {
        defeatedPlayer: loserSlot,
        lastGameLoser: loserSlot,
        p1Wins: nextP1Wins,
        p2Wins: nextP2Wins,
        lastBroadcastEvent: defeatEvent,
        auditRecord: nextAudit
      },
      { actor: loserSlot === 1 ? 'P1' : 'P2', kind: 'defeat', value: 'Derrotado' }
    );

    if (!sandboxMode) {
      void syncMatchAuditRecordToTournament(tournamentId, match.id, nextAudit);
    }

    if (isJudgeOrAdmin) {
      onSaveMatchScore?.(match.id, nextP1Wins, nextP2Wins, { markCompleted: false });
    }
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
      p2Wins: nextP2Wins,
      lastBroadcastEvent: null
    });

    onSaveMatchScore?.(match.id, nextP1Wins, nextP2Wins, { markCompleted: false });
  };

  // Start next game of MD3: resets counters to 20/12, clears defeat effect & active auras, resets life-lost trackers for Game 2/3 prints, and prompts the LOSER to pick who starts!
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
        p1LifeLostInGame: 0,
        p2LifeLostInGame: 0,
        p1BoardMarkers: [],
        p2BoardMarkers: [],
        activeFieldEffects: [],
        lastBroadcastEvent: null
      }
    );
  };

  const canManageFieldAuras = Boolean(isActiveAdminView || authorizedBroadcasterSlot);

  const handleChangeActiveFieldEffects = (
    nextEffects: ActiveFieldEffect[],
    logMessage?: string
  ) => {
    if (!canManageFieldAuras) return;
    if (logMessage) {
      appendLog(logMessage, { activeFieldEffects: nextEffects });
    } else {
      void patchRoom({ activeFieldEffects: nextEffects });
    }
  };

  const handlePassTurn = () => {
    // STRICT RULE: ONLY the player whose turn it currently is (or Judge/Admin in Judge view) can pass the turn!
    if (!canPassTurnNow) return;
    const nextPlayer: 1 | 2 = roomState.activePlayer === 1 ? 2 : 1;
    const nextPlayerName = nextPlayer === 1 ? roomState.p1Name : roomState.p2Name;
    const newTurns = roomState.turns + 1;
    const isNewRound = newTurns >= 2;
    const nextRound = isNewRound ? roomState.rounds + 1 : roomState.rounds;

    const baseStats = {
      p1Life: roomState.p1Life,
      p1Mana: isNewRound ? 12 : roomState.p1Mana,
      p1CtReduction: roomState.p1CtReduction,
      p1DeckDamage: roomState.p1DeckDamage,
      p1Runes: roomState.p1Runes,
      p1Insanity: roomState.p1Insanity,
      p2Life: roomState.p2Life,
      p2Mana: isNewRound ? 12 : roomState.p2Mana,
      p2CtReduction: roomState.p2CtReduction,
      p2DeckDamage: roomState.p2DeckDamage,
      p2Runes: roomState.p2Runes,
      p2Insanity: roomState.p2Insanity
    };

    // Authoritatively evaluate all active per-turn and start-of-round card automations
    const autoRes = applyActiveFieldEffectsOnTurnStart(
      roomState.activeFieldEffects,
      nextPlayer,
      baseStats,
      roomState.p1Name,
      roomState.p2Name,
      isNewRound
    );

    const now = Date.now();
    // Stamp end-of-round timestamp whenever a round concludes!
    let nextAudit = roomStateRef.current.auditRecord;
    if (isNewRound) {
      nextAudit = mergeMatchAuditRecords(roomStateRef.current.auditRecord, {
        matchStartedAtMs: roomStateRef.current.auditRecord?.matchStartedAtMs || now,
        roundTimestamps: [
          {
            gameNumber: currentGameNum,
            roundNumber: roomState.rounds,
            endedAtMs: now,
            p1Life: roomState.p1Life,
            p2Life: roomState.p2Life,
            p1Wins: roomState.p1Wins,
            p2Wins: roomState.p2Wins
          }
        ]
      });
    }

    const newLogEntries: CompactActionLogEntry[] = [
      ...autoRes.bursts.map((b, i) => ({
        round: nextRound,
        text: b.summary,
        timestamp: now + i + 1,
        actor: (b.targetPlayer === 1 ? 'P1' : 'P2') as 'P1' | 'P2',
        kind: 'aura' as const,
        value: `${b.delta > 0 ? `+${b.delta}` : b.delta} ${
          b.stat === 'runes'
            ? 'Runa'
            : b.stat === 'ct'
              ? 'CT'
              : b.stat === 'life'
                ? 'Vida'
                : b.stat === 'mana'
                  ? 'Mana'
                  : b.stat === 'primordial'
                    ? 'Prim.'
                    : 'Sanid.'
        }`,
        cardImageUrl: b.cardImageUrl,
        cardName: b.cardName
      })),
      {
        round: nextRound,
        text: isNewRound ? `Rodada ${nextRound}` : `Turno → P${nextPlayer}`,
        timestamp: now,
        actor: nextPlayer === 1 ? 'P1' : 'P2',
        kind: 'turn',
        value: isNewRound ? `Turno (R${nextRound})` : 'Turno'
      }
    ];

    const auraSummaryText =
      autoRes.bursts.length > 0
        ? autoRes.bursts.map((b) => b.summary).join(' · ')
        : isNewRound
          ? 'Mana de ambos restaurada para 12'
          : `Rodada ${nextRound}`;

    const turnEvent: BroadcastCinematicEvent = {
      id: now,
      kind: isNewRound ? 'round_start' : 'turn_change',
      targetPlayer: nextPlayer,
      label: isNewRound
        ? `RODADA ${nextRound} · ${nextPlayerName.toUpperCase()}`
        : `TURNO DE ${nextPlayerName.toUpperCase()}`,
      subLabel: auraSummaryText,
      auraBursts: autoRes.bursts.map((b) => ({
        targetPlayer: b.targetPlayer,
        text: `${b.delta > 0 ? `+${b.delta}` : b.delta} ${
          b.stat === 'runes'
            ? 'Runa'
            : b.stat === 'ct'
              ? 'CT'
              : b.stat === 'life'
                ? 'Vida'
                : b.stat === 'mana'
                  ? 'Mana'
                  : b.stat === 'primordial'
                    ? 'Primord.'
                    : 'Sanid.'
        }`,
        subText: b.cardName,
        fullLabel: b.summary,
        cardImageUrl: b.cardImageUrl
      }))
    };

    const nextLogs = [...newLogEntries, ...(roomState.actionLogs || [])].slice(0, 30);

    const patch: Partial<LiveDuelRoomState> = {
      activePlayer: nextPlayer,
      turns: isNewRound ? 0 : newTurns,
      rounds: nextRound,
      ...(isNewRound ? { p1Mana: 12, p2Mana: 12 } : {}),
      ...autoRes.statPatches,
      ...(isNewRound && nextAudit ? { auditRecord: nextAudit } : {}),
      awaitingStarterChoice: false,
      lastBroadcastEvent: turnEvent,
      actionLogs: nextLogs
    };

    void patchRoom(patch);

    if (isNewRound && nextAudit && !sandboxMode) {
      void syncMatchAuditRecordToTournament(tournamentId, match.id, nextAudit);
    }
  };

  // --- NO-JUDGE MODE (MUTUAL AGREEMENT & SCORE SUBMISSION FOR ADMIN/JUDGE APPROVAL) ---
  const handleAgreeNoJudge = async () => {
    if (!authorizedBroadcasterSlot || sandboxMode || !allowNoJudgeMatches) return;
    setNoJudgeBusy(true);
    setNoJudgeFeedback(null);
    try {
      const slotNum: 1 | 2 = authorizedBroadcasterSlot === 'p1' ? 1 : 2;
      const updatedMatch = await agreeNoJudgeModeForMatch(tournamentId, match.id, slotNum, true);
      if (updatedMatch) {
        await patchRoom({
          p1NoJudgeAgreed: Boolean(updatedMatch.p1NoJudgeAgreed),
          p2NoJudgeAgreed: Boolean(updatedMatch.p2NoJudgeAgreed),
          noJudgeMode: Boolean(updatedMatch.noJudgeMode)
        });
        onNoJudgeMatchUpdated?.(updatedMatch);
        setNoJudgeFeedback(
          updatedMatch.noJudgeMode
            ? 'Acordo confirmado! Modo Sem Juiz ativado — prints e horários serão salvos para aprovação.'
            : 'Seu acordo foi registrado! Aguardando o adversário concordar.'
        );
      }
    } catch (err: any) {
      setNoJudgeFeedback(err?.message || 'Erro ao registrar acordo.');
    } finally {
      setNoJudgeBusy(false);
    }
  };

  const handleSubmitNoJudgeScore = async () => {
    if (!authorizedBroadcasterSlot || sandboxMode || !effectiveNoJudgeMode) return;
    setNoJudgeBusy(true);
    setNoJudgeFeedback(null);
    try {
      const slotNum: 1 | 2 = authorizedBroadcasterSlot === 'p1' ? 1 : 2;
      const now = Date.now();
      const finalAudit = mergeMatchAuditRecords(roomStateRef.current.auditRecord, {
        matchStartedAtMs: roomStateRef.current.auditRecord?.matchStartedAtMs || now,
        matchEndedAtMs: now
      });

      const res = await submitNoJudgeMatchResult(
        tournamentId,
        match.id,
        slotNum,
        noJudgeS1,
        noJudgeS2,
        finalAudit
      );

      if (res.match) {
        await patchRoom({
          p1SubmittedScore: res.match.p1SubmittedScore || null,
          p2SubmittedScore: res.match.p2SubmittedScore || null,
          approvalStatus: res.match.approvalStatus || 'none',
          auditRecord: res.match.auditRecord || finalAudit
        });
        onNoJudgeMatchUpdated?.(res.match);
      }

      if (res.bothConfirmed) {
        void handleToggleLiveBroadcast(false);
        setNoJudgeFeedback(
          `Placar ${noJudgeS1} x ${noJudgeS2} confirmado por ambos! Partida salva com prints e horários para aprovação do Admin/Juiz.`
        );
      } else {
        setNoJudgeFeedback(
          `Seu placar (${noJudgeS1} x ${noJudgeS2}) foi enviado! Aguardando o adversário confirmar o mesmo placar.`
        );
      }
    } catch (err: any) {
      setNoJudgeFeedback(err?.message || 'Erro ao enviar placar para aprovação.');
    } finally {
      setNoJudgeBusy(false);
    }
  };

  const handleManualAuditCapture = async () => {
    if (sandboxMode || manualShotBusy) return;
    setManualShotBusy(true);
    try {
      const manualKey = `manual_g${currentGameNum}_r${roomState.rounds}_${Date.now()}`;
      await triggerAutoAuditScreenshot(
        manualKey,
        `Print Manual · Jogo ${currentGameNum} R${roomState.rounds}`,
        undefined,
        { forceManual: true }
      );
    } finally {
      setManualShotBusy(false);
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
    const now = Date.now();
    const finalAudit = mergeMatchAuditRecords(roomStateRef.current.auditRecord, {
      matchStartedAtMs: roomStateRef.current.auditRecord?.matchStartedAtMs || now,
      matchEndedAtMs: now
    });
    if (!sandboxMode) {
      void patchRoom({ auditRecord: finalAudit });
      void syncMatchAuditRecordToTournament(tournamentId, match.id, finalAudit);
    }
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
    appendLog(
      card.name,
      {
        spotlightCard: entry,
        spotlightHistory: nextHistory
      },
      {
        actor: roomState.activePlayer === 1 ? 'P1' : 'P2',
        kind: 'card',
        cardImageUrl: card.imageUrl || '',
        cardName: card.name,
        value: card.name
      }
    );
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

  const applyCounterChange = (
    playerNum: 1 | 2,
    field: keyof LiveDuelRoomState,
    val: number,
    label: string
  ) => {
    const pName = playerNum === 1 ? roomState.p1Name : roomState.p2Name;
    const prevVal = Number((roomState[field] as number | undefined) ?? 0);
    const delta = val - prevVal;
    const isLifeField = field === 'p1Life' || field === 'p2Life';

    let cinematicEvent: BroadcastCinematicEvent | undefined;
    if (delta !== 0) {
      if (isLifeField) {
        cinematicEvent = {
          id: Date.now(),
          kind: delta < 0 ? 'damage' : 'heal',
          targetPlayer: playerNum,
          delta,
          statLabel: 'Vida',
          label: delta < 0 ? `${delta} Vida` : `+${delta} Vida`
        };
      } else {
        cinematicEvent = {
          id: Date.now(),
          kind: 'resource',
          targetPlayer: playerNum,
          delta,
          statLabel: label,
          label: `${delta > 0 ? `+${delta}` : delta} ${label}`
        };
      }
    }

    const statKind: ActionLogKind =
      field === 'p1Life' || field === 'p2Life'
        ? 'life'
        : field === 'p1Mana' || field === 'p2Mana'
          ? 'mana'
          : field === 'p1CtReduction' || field === 'p2CtReduction'
            ? 'ct'
            : field === 'p1DeckDamage' || field === 'p2DeckDamage'
              ? 'primordial'
              : field === 'p1Runes' || field === 'p2Runes'
                ? 'runes'
                : 'sanity';

    // Track cumulative life lost in the current game for automatic audit screenshots (-10 life, <=5 life, 0 life)
    const prevLifeLost =
      playerNum === 1
        ? roomState.p1LifeLostInGame ?? Math.max(0, 20 - prevVal)
        : roomState.p2LifeLostInGame ?? Math.max(0, 20 - prevVal);
    const nextLifeLost = isLifeField && delta < 0 ? prevLifeLost + Math.abs(delta) : prevLifeLost;

    const lifeLostPatch: Partial<LiveDuelRoomState> =
      isLifeField && delta < 0
        ? playerNum === 1
          ? { p1LifeLostInGame: nextLifeLost }
          : { p2LifeLostInGame: nextLifeLost }
        : {};

    const deltaStr = delta > 0 ? `+${delta}` : `${delta}`;
    const counterPatch = {
      [field]: val,
      ...lifeLostPatch,
      ...(cinematicEvent ? { lastBroadcastEvent: cinematicEvent } : {})
    } as Partial<LiveDuelRoomState>;

    appendLog(`${pName} • ${label}: ${val}`, counterPatch, {
      actor: playerNum === 1 ? 'P1' : 'P2',
      kind: statKind,
      value: delta !== 0 ? `${deltaStr} (${val})` : `${val}`
    });

    // Automatic platform screenshot milestones for Game 1, Game 2 & Game 3
    if (isLifeField && delta < 0 && !sandboxMode) {
      const g = currentGameNum;
      const p = playerNum;
      const triggers = roomStateRef.current.capturedAuditTriggers || {};
      const zeroKey = `g${g}_p${p}_zero`;
      const low5Key = `g${g}_p${p}_low5`;
      const lost10Key = `g${g}_p${p}_lost10`;

      if (val <= 0 && !triggers[zeroKey]) {
        window.setTimeout(() => {
          void triggerAutoAuditScreenshot(
            zeroKey,
            `Jogo ${g}: ${pName} chegou a 0 de Vida`,
            counterPatch
          );
        }, 120);
      } else if (val <= 5 && val > 0 && !triggers[low5Key]) {
        window.setTimeout(() => {
          void triggerAutoAuditScreenshot(
            low5Key,
            `Jogo ${g}: ${pName} ficou com ${val} de Vida (<= 5)`,
            counterPatch
          );
        }, 120);
      } else if ((nextLifeLost >= 10 || val <= 10) && !triggers[lost10Key]) {
        window.setTimeout(() => {
          void triggerAutoAuditScreenshot(
            lost10Key,
            `Jogo ${g}: ${pName} perdeu 10 de Vida (Vida: ${val})`,
            counterPatch
          );
        }, 120);
      }
    }
  };

  const renderCompactLogItem = (log: CompactActionLogEntry, idx: number) => {
    // Infer compact actor & kind gracefully for both new structured entries and any legacy logs
    let actor: 'P1' | 'P2' | 'JUIZ' = log.actor || 'JUIZ';
    if (!log.actor) {
      if (log.text.includes(roomState.p1Name) || log.text.includes('P1')) actor = 'P1';
      else if (log.text.includes(roomState.p2Name) || log.text.includes('P2')) actor = 'P2';
    }

    let kind: ActionLogKind = log.kind || 'match';
    if (!log.kind) {
      const low = log.text.toLowerCase();
      if (low.includes('turno') || low.includes('rodada')) kind = 'turn';
      else if (low.includes('vida')) kind = 'life';
      else if (low.includes('mana')) kind = 'mana';
      else if (low.includes('ct')) kind = 'ct';
      else if (low.includes('primord')) kind = 'primordial';
      else if (low.includes('runa')) kind = 'runes';
      else if (low.includes('sanid')) kind = 'sanity';
      else if (low.includes('derrot')) kind = 'defeat';
      else if (low.includes('dado') || low.includes('d20') || low.includes('d6') || low.includes('d10') || low.includes('d4')) kind = 'dice';
      else if (low.includes('carta') || low.includes('aura')) kind = 'card';
    }

    const shortLabel =
      log.value ||
      (kind === 'turn'
        ? 'Turno'
        : kind === 'defeat'
          ? 'Derrota'
          : log.cardName || log.text.slice(0, 22));

    const actorCls =
      actor === 'P1'
        ? 'bg-[#e8dec9] text-[#17120c] border-[#c8a252]'
        : actor === 'P2'
          ? 'bg-[#221c2c] text-[#f3e4bd] border-[#c8a252]/70'
          : 'bg-[#1a1622] text-[#c8a252] border-[#c8a252]/40';

    const renderIcon = () => {
      if ((kind === 'card' || kind === 'aura') && log.cardImageUrl) {
        return (
          <img
            src={log.cardImageUrl}
            alt={log.cardName || 'Carta'}
            referrerPolicy="no-referrer"
            className="w-4 h-5 object-cover border border-[#d4af37]/70 shrink-0"
          />
        );
      }
      switch (kind) {
        case 'life':
          return <Heart size={12} className="text-[#f87171] shrink-0" />;
        case 'mana':
          return <Droplet size={12} className="text-[#c084fc] shrink-0" />;
        case 'ct':
          return <Layers size={12} className="text-[#f472b6] shrink-0" />;
        case 'primordial':
          return <Flame size={12} className="text-[#fb923c] shrink-0" />;
        case 'runes':
          return <Gem size={12} className="text-[#cbd5e1] shrink-0" />;
        case 'sanity':
          return <Brain size={12} className="text-[#4ade80] shrink-0" />;
        case 'turn':
          return <Zap size={12} className="text-[#f0d27a] fill-[#f0d27a] shrink-0" />;
        case 'dice':
          return <Dices size={12} className="text-[#e8c367] shrink-0" />;
        case 'defeat':
          return <Skull size={12} className="text-red-400 shrink-0" />;
        case 'aura':
        case 'card':
          return <Sparkles size={12} className="text-[#e8c367] shrink-0" />;
        default:
          return <History size={11} className="text-[#a69a86] shrink-0" />;
      }
    };

    return (
      <div
        key={`${log.timestamp}-${idx}`}
        className="flex items-center justify-between gap-2 px-2 py-1 bg-[#14101b]/85 border border-[#c8a252]/18"
        title={log.text}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`px-1.5 py-0.5 border text-[9px] font-mono font-black leading-none shrink-0 ${actorCls}`}
          >
            {actor}
          </span>
          {renderIcon()}
          <span className="text-[11px] font-mono font-bold text-[#ede3d0] truncate">
            {shortLabel}
          </span>
        </div>
        <span className="text-[9px] font-mono text-[#8e8270] shrink-0">R{log.round}</span>
      </div>
    );
  };

  const renderPlayerRealm = (playerNum: 1 | 2, side: 'left' | 'right') => {
    const isP1 = playerNum === 1;
    const isLeft = side === 'left';
    const isMyAuthorizedBoard =
      (isP1 && authorizedBroadcasterSlot === 'p1') ||
      (!isP1 && authorizedBroadcasterSlot === 'p2');

    const canEditCounters = isMyAuthorizedBoard || isActiveAdminView;
    const isTurn = roomState.activePlayer === playerNum && !roomState.defeatedPlayer;
    const isDefeated = roomState.defeatedPlayer === playerNum;
    const isGameWinner = Boolean(roomState.defeatedPlayer && roomState.defeatedPlayer !== playerNum);

    const pName = isP1 ? roomState.p1Name : roomState.p2Name;
    const factionTitle = isP1 ? matchFactions[0] : matchFactions[1];
    const opponentName = isP1 ? roomState.p2Name : roomState.p1Name;
    const life = isP1 ? roomState.p1Life : roomState.p2Life;
    const mana = isP1 ? roomState.p1Mana : roomState.p2Mana;
    const ct = isP1 ? roomState.p1CtReduction : roomState.p2CtReduction;
    const prim = isP1 ? roomState.p1DeckDamage : roomState.p2DeckDamage;
    const runes = isP1 ? roomState.p1Runes : roomState.p2Runes;
    const sanity = isP1 ? roomState.p1Insanity : roomState.p2Insanity;

    const isLowLife = !isDefeated && life <= LOW_LIFE_THRESHOLD;
    const stageBursts = isP1 ? p1Bursts : p2Bursts;
    const stageFlash = isP1 ? p1Flash : p2Flash;
    const stageShakeKey = isP1 ? p1ShakeKey : p2ShakeKey;
    const playerFieldEffects = (roomState.activeFieldEffects || []).filter(
      (e) => e.ownerPlayer === playerNum
    );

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
      applyCounterChange(playerNum, field, val, label);
    };

    const hasRemoteWebRTC = !isMyAuthorizedBoard && Boolean(remoteViewer.remoteStream);
    const hasRemoteFallback = !isMyAuthorizedBoard && !hasRemoteWebRTC && Boolean(remoteFieldFallback);
    const hasLiveFeed =
      (isMyAuthorizedBoard && isFieldCamActive) || hasRemoteWebRTC || hasRemoteFallback;

    // Subtle inset ambient tint complementing the WebGL GLSL magic shaders (no harsh outer box borders)
    const ctGlowCls =
      ct < 0
        ? 'bg-[#d946ef]/10 shadow-[inset_0_0_14px_rgba(244,114,182,0.32)]'
        : ct > 0
          ? 'bg-[#7e22ce]/16 shadow-[inset_0_0_16px_rgba(168,85,247,0.42)]'
          : '';
    const ctValCls =
      ct < 0
        ? 'text-[#f5d0fe] drop-shadow-[0_0_10px_rgba(244,114,182,0.95)]'
        : ct > 0
          ? 'text-[#e9d5ff] drop-shadow-[0_0_10px_rgba(168,85,247,1)]'
          : 'text-[#f8f1e4]';

    const primGlowCls =
      prim > 0
        ? 'bg-[#ea580c]/12 shadow-[inset_0_-10px_18px_rgba(249,115,22,0.34)]'
        : '';
    const primValCls =
      prim > 0
        ? 'text-[#fed7aa] drop-shadow-[0_0_10px_rgba(249,115,22,0.95)]'
        : 'text-[#f8f1e4]';

    const runesGlowCls =
      runes > 0
        ? 'bg-[#090512]/35 shadow-[inset_0_0_18px_rgba(109,40,217,0.35)]'
        : '';
    const runesValCls =
      runes > 0
        ? 'text-[#f1f5f9] drop-shadow-[0_0_10px_rgba(167,139,250,0.9)]'
        : 'text-[#d8ccb2]';

    // Sanity: the closer to 0, the stronger the Lovecraftian eldritch green presence
    const sanityGlowCls =
      sanity <= 20
        ? 'bg-[#052e16]/32 shadow-[inset_0_-12px_22px_rgba(34,197,94,0.52)]'
        : sanity <= 55
          ? 'bg-[#052e16]/20 shadow-[inset_0_-10px_16px_rgba(34,197,94,0.34)]'
          : sanity < 100
            ? 'bg-[#052e16]/12 shadow-[inset_0_-8px_12px_rgba(34,197,94,0.2)]'
            : '';
    const sanityValCls =
      sanity <= 25
        ? 'text-[#bbf7d0] drop-shadow-[0_0_12px_rgba(34,197,94,1)]'
        : sanity <= 60
          ? 'text-[#86efac] drop-shadow-[0_0_8px_rgba(34,197,94,0.75)]'
          : sanity < 100
            ? 'text-[#a7f3d0] drop-shadow-[0_0_5px_rgba(34,197,94,0.45)]'
            : 'text-[#e4f0e8]';

    const wingStats = [
      {
        key: 'ct',
        label: 'CT',
        value: ct,
        labelCls: ct < 0 ? 'text-[#f9a8d4]' : ct > 0 ? 'text-[#ec4899]' : 'text-[#d8a7c4]',
        cellCls: ctGlowCls,
        valueCls: ctValCls,
        onDec: () => setCounter(isP1 ? 'p1CtReduction' : 'p2CtReduction', ct - 1, 'CT'),
        onInc: () => setCounter(isP1 ? 'p1CtReduction' : 'p2CtReduction', ct + 1, 'CT')
      },
      {
        key: 'prim',
        label: 'PRIM.',
        value: prim,
        labelCls: prim > 0 ? 'text-[#fdba74]' : 'text-[#d8a99a]',
        cellCls: primGlowCls,
        valueCls: primValCls,
        onDec: () =>
          setCounter(isP1 ? 'p1DeckDamage' : 'p2DeckDamage', Math.max(0, prim - 1), 'Primordial'),
        onInc: () => setCounter(isP1 ? 'p1DeckDamage' : 'p2DeckDamage', prim + 1, 'Primordial')
      },
      {
        key: 'runes',
        label: 'RUNAS',
        value: runes,
        labelCls: runes > 0 ? 'text-[#e2e8f0]' : 'text-[#b7bcc4]',
        cellCls: runesGlowCls,
        valueCls: runesValCls,
        onDec: () =>
          setCounter(isP1 ? 'p1Runes' : 'p2Runes', Math.max(0, runes - 1), 'Runas'),
        onInc: () => setCounter(isP1 ? 'p1Runes' : 'p2Runes', runes + 1, 'Runas')
      },
      {
        key: 'sanity',
        label: 'SANID.',
        value: sanity,
        labelCls: sanity < 100 ? 'text-[#4ade80]' : 'text-[#9bd0b4]',
        cellCls: sanityGlowCls,
        valueCls: sanityValCls,
        onDec: () =>
          setCounter(isP1 ? 'p1Insanity' : 'p2Insanity', Math.max(0, sanity - 5), 'Sanidade'),
        onInc: () =>
          setCounter(isP1 ? 'p1Insanity' : 'p2Insanity', Math.min(100, sanity + 5), 'Sanidade')
      }
    ];

    return (
      <section
        key={playerNum}
        className={`relative w-full h-full overflow-hidden bg-black ${
          stageFlash === 'damage' && stageShakeKey > 0 ? 'lor-stage-hit' : ''
        }`}
      >
        {/* Active Turn Crisp Gold Perimeter Border (zero translucent wash over camera) */}
        {isTurn && (
          <div
            className="absolute inset-0 z-[12] pointer-events-none ring-2 ring-inset ring-[#e8c367]/90"
            aria-hidden="true"
          />
        )}

        {/* 1. FULL-BLEED 100% OPAQUE LIVE CAMERA / SCREEN SHARE FEED */}
        <div className="absolute inset-0 z-[5] overflow-hidden bg-black opacity-100">
          {isMyAuthorizedBoard ? (
            <>
              <div className={`${scaleWrapperClass} bg-black opacity-100 ${isFieldCamActive ? 'block' : 'hidden'}`}>
                <video
                  ref={fieldVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={mediaTransformClass}
                />
              </div>
              {!isFieldCamActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center pointer-events-none bg-[#08070c]">
                  <div className="pointer-events-auto relative overflow-hidden flex flex-col items-center max-w-xs px-5 py-4 bg-[#100d16] border border-[#c8a252]/65 shadow-[0_14px_40px_rgba(0,0,0,0.88)]">
                    <div className="relative flex flex-col items-center">
                      <div className="w-10 h-10 bg-[#1e1710] border border-[#d4af37]/70 flex items-center justify-center text-[#f0d27a] mb-2">
                        <Camera size={19} />
                      </div>
                      <span className="text-[10px] font-cinzel font-bold tracking-[0.2em] text-[#d4af37] uppercase">
                        {factionTitle}
                      </span>
                      <p className="text-xs font-cinzel font-black tracking-wider text-[#f5ecd9] mt-0.5 mb-1">
                        P{playerNum} · {pName}
                      </p>
                      <p className="text-[10px] text-[#c7b9a2] mb-3 leading-snug">
                        Ative sua câmera sobre a mesa ou compartilhe sua tela em HD.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          onClick={() => startFieldCamera()}
                          className="arena-btn px-3 py-1.5 bg-[#241d15] hover:bg-[#33291d] border border-[#c8a252]/70 text-[#f5dfa0] font-bold text-[11px] flex items-center gap-1.5 shadow cursor-pointer"
                        >
                          <Video size={13} /> Câmera
                        </button>
                        <button
                          onClick={startScreenShare}
                          className="arena-btn px-3 py-1.5 bg-gradient-to-r from-[#b8892b] to-[#dfba5c] hover:from-[#c99834] hover:to-[#ebca72] text-[#161008] font-black text-[11px] flex items-center gap-1.5 shadow cursor-pointer"
                        >
                          <Monitor size={13} /> Tela HD
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : hasRemoteWebRTC && remoteViewer.remoteStream ? (
            <div className={`${scaleWrapperClass} bg-black opacity-100`}>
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
            <div className={`${scaleWrapperClass} bg-black opacity-100`}>
              <img
                src={remoteFieldFallback}
                alt={`Campo de ${pName}`}
                referrerPolicy="no-referrer"
                className={mediaTransformClass}
              />
            </div>
          ) : !isDefeated ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none px-4 bg-[#08070c]">
              <div className="relative overflow-hidden px-5 py-3 border border-[#c8a252]/55 bg-[#100d15] text-center shadow-[0_12px_36px_rgba(0,0,0,0.85)]">
                <div className="relative">
                  <div className="text-[11px] font-cinzel font-black tracking-[0.22em] text-[#e8cf8e] uppercase">
                    {factionTitle}
                  </div>
                  <div className="text-[10px] font-mono text-[#a69a86] mt-1">
                    {sandboxMode
                      ? `P${playerNum} · Área da Câmera (Preview)`
                      : `Aguardando câmera de P${playerNum} (${pName})`}
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* 2. INTERACTIVE BOARD MARKERS OVERLAY (ATAQUE / VIDA / CT / ARQUÉTIPOS) */}
        <div className="absolute inset-0 z-[38] pointer-events-none">
          <CameraBoardMarkersOverlay
            markers={(isP1 ? roomState.p1BoardMarkers : roomState.p2BoardMarkers) || []}
            archetypes={archetypes}
            canEdit={canEditCounters}
            paletteBottomClass={sandboxMode ? 'bottom-2.5' : 'bottom-[132px] sm:bottom-[138px]'}
            paletteAlign={isLeft ? 'left' : 'right'}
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

        {/* 3. SILENT CINEMATIC OVERLAYS: HIT/HEAL FLASH, BURSTS, SHATTERED DEFEAT & VICTORY */}
        <StageCinematicLayer
          life={life}
          isDefeated={isDefeated}
          isGameWinner={isGameWinner}
          currentGameNum={currentGameNum}
          opponentName={opponentName}
          playerName={pName}
          bursts={stageBursts}
          flashKind={stageFlash}
        />

        {/* 4. ICON-ONLY ACTIVE FIELD AURAS DOCKED ON OUTER UPPER FLANK (CLICK TO INSPECT) */}
        <div
          className={`absolute top-14 sm:top-16 z-[28] pointer-events-none ${
            isLeft ? 'left-3' : 'right-3'
          }`}
        >
          <ActiveFieldAurasBar
            effects={playerFieldEffects}
            canRemove={canManageFieldAuras}
            alignSide={side}
            onRemoveEffect={(effectId) => {
              const target = (roomState.activeFieldEffects || []).find((e) => e.id === effectId);
              handleChangeActiveFieldEffects(
                (roomState.activeFieldEffects || []).filter((e) => e.id !== effectId),
                target ? `Aura removida: ${target.cardName}` : undefined
              );
            }}
          />
        </div>

        {/* 5. COMPACT CAMERA / AUDIO UTILITY STRIP */}
        <div
          className={`absolute top-14 sm:top-16 z-[26] flex items-center gap-1.5 ${
            isLeft ? 'right-3 md:right-12' : 'left-3 md:left-12'
          }`}
        >
          {!isPublicSpectator && hasLiveFeed && (
            <span className="px-2 py-0.5 bg-[#0c0a10]/85 border border-[#c8a252]/40 text-[9px] font-mono text-[#e8cf8e] flex items-center gap-1">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  (isMyAuthorizedBoard && isFieldCamActive) || hasRemoteWebRTC
                    ? 'bg-emerald-400'
                    : 'bg-[#d4af37]'
                }`}
              />
              {isMyAuthorizedBoard
                ? streamSourceMode === 'screen'
                  ? `TELA · ${connectedViewersCount} HD`
                  : `CAM · ${connectedViewersCount} HD`
                : hasRemoteWebRTC
                  ? remoteStreamMode === 'screen'
                    ? 'TELA HD'
                    : 'AO VIVO HD'
                  : 'SYNC'}
            </span>
          )}

          {isActiveAdminView && (
            <>
              <button
                onClick={() => handleRotatePlayerCamera(playerNum, 90)}
                className="arena-btn px-1.5 py-1 bg-[#141118]/92 hover:bg-[#d4af37] text-[#f0dca0] hover:text-[#161008] border border-[#c8a252]/55 font-mono font-bold text-[10px] flex items-center gap-1 shadow cursor-pointer"
                title="Girar câmera em 90°"
              >
                <RotateCw size={10} />
                <span>{camRotation}°</span>
              </button>
              <button
                onClick={() => handleCyclePlayerCameraFit(playerNum)}
                className="arena-btn px-1.5 py-1 bg-[#141118]/92 hover:bg-[#241e2b] border border-[#c8a252]/45 text-[#e8dcc4] font-bold text-[10px] flex items-center gap-1 shadow cursor-pointer"
                title="Alternar enquadramento"
              >
                <Maximize2 size={9} />
                <span className="hidden xl:inline">{FIT_MODE_LABELS[camFit]}</span>
              </button>
            </>
          )}

          {!isMyAuthorizedBoard && hasRemoteWebRTC && (
            <button
              onClick={() => setRemoteAudioMuted((m) => !m)}
              className="arena-btn p-1.5 bg-[#120f14]/88 hover:bg-[#1e1a22] border border-[#c8a252]/45 text-[#f3ece0] cursor-pointer"
              title={remoteAudioMuted ? 'Ativar áudio do jogador' : 'Silenciar áudio do jogador'}
            >
              {remoteAudioMuted ? (
                <VolumeX size={12} className="text-[#9e927f]" />
              ) : (
                <Volume2 size={12} className="text-[#7fd99f]" />
              )}
            </button>
          )}
        </div>

        {/* 6. SCULPTED BOTTOM GAME HUD (ZERO TRANSLUCENT WASH OVER CAMERA FEED) */}
        <div
          className={`absolute inset-x-0 bottom-0 z-[26] pointer-events-none ${
            sandboxMode ? 'pb-11 sm:pb-12' : 'pb-2.5 sm:pb-3.5'
          } px-3 sm:px-4`}
        >
          {/* Player Identity Ribbon + Broadcaster Controls */}
          <div
            className={`flex items-center justify-between gap-2 mb-1.5 pointer-events-auto ${
              isLeft ? 'flex-row pr-2 md:pr-10' : 'flex-row-reverse pl-2 md:pl-10'
            }`}
          >
            <div
              className={`flex items-center gap-1.5 min-w-0 ${
                isLeft ? 'flex-row' : 'flex-row-reverse text-right'
              }`}
            >
              {participantObj?.userPhoto && (
                <img
                  src={participantObj.userPhoto}
                  alt={pName}
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-full object-cover border border-[#d4af37] shadow shrink-0"
                />
              )}
              <span className="px-1.5 py-0.5 text-[9px] font-mono font-black tracking-wider bg-[#16121d]/92 border border-[#d4af37]/75 text-[#f7df99] shrink-0">
                P{playerNum}
              </span>
              <span className="font-cinzel font-black text-xs sm:text-sm text-[#f7f0e2] drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] truncate max-w-[120px] sm:max-w-[175px]">
                {pName}
              </span>
              <span className="hidden xl:inline-block text-[9px] font-cinzel tracking-[0.14em] text-[#c8a252]/90 uppercase truncate max-w-[130px]">
                · {factionTitle}
              </span>
              {isTurn && (
                <span className="px-1.5 py-0.5 bg-gradient-to-r from-[#b8892b] to-[#e6c062] text-[#140e06] font-cinzel font-black text-[9px] tracking-wider flex items-center gap-0.5 shadow shrink-0">
                  <Zap size={9} className="fill-[#140e06]" /> TURNO
                </span>
              )}
              {isDefeated && (
                <span className="px-1.5 py-0.5 bg-[#7f1d1d] border border-[#f87171]/70 text-[#fde2e2] font-cinzel font-black text-[9px] tracking-wider flex items-center gap-0.5 shrink-0">
                  <Skull size={9} /> DERROTADO
                </span>
              )}
              {isGameWinner && (
                <span className="px-1.5 py-0.5 bg-gradient-to-r from-[#b8892b] to-[#e6c062] text-[#140e06] font-cinzel font-black text-[9px] tracking-wider flex items-center gap-0.5 shrink-0">
                  <Trophy size={9} /> VENCEDOR
                </span>
              )}
            </div>

            {/* Broadcaster Local Stream Controls */}
            {isMyAuthorizedBoard && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() =>
                    isFieldCamActive && streamSourceMode === 'camera'
                      ? stopFieldStream()
                      : startFieldCamera()
                  }
                  className={`arena-btn px-2 py-1 text-[10px] font-bold flex items-center gap-1 border backdrop-blur-md cursor-pointer ${
                    isFieldCamActive && streamSourceMode === 'camera'
                      ? 'bg-[#12261b]/90 border-[#52a872]/60 text-[#a7e8be]'
                      : 'bg-[#141117]/90 border-[#c8a252]/40 text-[#dcd0bc] hover:text-white'
                  }`}
                  title="Ligar/Desligar Câmera do Campo"
                >
                  {isFieldCamActive && streamSourceMode === 'camera' ? (
                    <Video size={11} />
                  ) : (
                    <VideoOff size={11} />
                  )}
                  <span className="hidden sm:inline">Cam</span>
                </button>

                <button
                  onClick={() =>
                    isFieldCamActive && streamSourceMode === 'screen'
                      ? stopFieldStream()
                      : startScreenShare()
                  }
                  className={`arena-btn px-2 py-1 text-[10px] font-bold flex items-center gap-1 border backdrop-blur-md cursor-pointer ${
                    isFieldCamActive && streamSourceMode === 'screen'
                      ? 'bg-[#d4af37] border-[#f6e2a1] text-[#161008] font-black'
                      : 'bg-[#141117]/90 border-[#c8a252]/40 text-[#dcd0bc] hover:text-white'
                  }`}
                  title="Compartilhar Tela HD"
                >
                  <Monitor size={11} />
                  <span className="hidden sm:inline">Tela</span>
                </button>

                <button
                  onClick={toggleMic}
                  className={`arena-btn p-1 border backdrop-blur-md cursor-pointer ${
                    isMicMuted
                      ? 'bg-[#450a0a]/90 border-red-500/60 text-red-200'
                      : 'bg-[#141117]/90 border-[#c8a252]/40 text-[#e6decb]'
                  }`}
                  title={isMicMuted ? 'Ativar Microfone' : 'Silenciar Microfone'}
                >
                  {isMicMuted ? <MicOff size={11} /> : <Mic size={11} />}
                </button>

                {videoDevices.length > 1 && (
                  <select
                    value={fieldCameraDeviceId}
                    onChange={(e) => {
                      setFieldCameraDeviceId(e.target.value);
                      if (isFieldCamActive && streamSourceMode === 'camera') {
                        void startFieldCamera(e.target.value);
                      }
                    }}
                    className="max-w-[100px] bg-[#100d14]/92 border border-[#c8a252]/45 px-1.5 py-0.5 text-[10px] text-[#f3ece0] truncate"
                    title="Trocar câmera"
                  >
                    {videoDevices.map((d, i) => (
                      <option key={d.deviceId || i} value={d.deviceId}>
                        {d.label || `Cam ${i + 1}`}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>

          {/* Sculpted Game HUD Row: [Octagonal Life + Localized Embers] + [Hexagonal Mana] + [Textured Brass Resource Wing] */}
          <div
            className={`flex items-end gap-2 sm:gap-2.5 pointer-events-auto ${
              isLeft ? 'flex-row pr-2 md:pr-9' : 'flex-row-reverse pl-2 md:pl-9'
            }`}
          >
            {/* DIABLO-STYLE LIQUID BLOOD LIFE ORB + COMPACT CRIMSON PARTICLES */}
            <div className="relative flex flex-col items-center shrink-0">
              {canEditCounters && (
                <div className="relative z-[14] flex items-center gap-1 mb-0.5">
                  <button
                    onClick={() => setCounter(isP1 ? 'p1Life' : 'p2Life', life - 5, 'Vida')}
                    className="arena-btn px-1.5 py-0.5 bg-[#4a0c10]/94 hover:bg-[#7a161d] border border-[#e0b863]/55 text-[9px] font-mono font-black text-[#fff0eb] cursor-pointer"
                    title="-5 Vida"
                  >
                    -5
                  </button>
                  <button
                    onClick={() => setCounter(isP1 ? 'p1Life' : 'p2Life', life + 5, 'Vida')}
                    className="arena-btn px-1.5 py-0.5 bg-[#4a0c10]/94 hover:bg-[#7a161d] border border-[#e0b863]/55 text-[9px] font-mono font-black text-[#fff0eb] cursor-pointer"
                    title="+5 Vida"
                  >
                    +5
                  </button>
                </div>
              )}

              <div className="relative flex items-center">
                {canEditCounters && (
                  <button
                    onClick={() => setCounter(isP1 ? 'p1Life' : 'p2Life', life - 1, 'Vida')}
                    className="arena-btn w-6 h-8 bg-[#2e070a]/94 hover:bg-[#5c1117] border border-[#d4af37]/65 text-[#fff0eb] flex items-center justify-center cursor-pointer z-[14] -mr-1.5"
                    title="-1 Vida"
                  >
                    <Minus size={12} />
                  </button>
                )}

                <div
                  className={`relative z-[5] transition-all ${
                    isLowLife ? 'lor-life-crest-critical' : 'drop-shadow-[0_8px_18px_rgba(0,0,0,0.88)]'
                  }`}
                >
                  {/* Diablo Liquid Blood Glass Orb & Compact Crimson Particles */}
                  <DiabloLifeOrbVfx
                    life={life}
                    isLowLife={isLowLife}
                    isDefeated={isDefeated}
                  />

                  <div
                    className={`relative z-[10] rounded-full w-[70px] h-[70px] sm:w-[74px] sm:h-[74px] flex flex-col items-center justify-center border-[2.5px] transition-colors ${
                      isLowLife
                        ? 'border-[#ff9e8e] shadow-[inset_0_0_16px_rgba(255,68,56,0.55),0_0_20px_rgba(220,38,38,0.6)]'
                        : 'border-[#d4af37]/90 shadow-[inset_0_2px_10px_rgba(255,244,220,0.22),inset_0_-6px_14px_rgba(0,0,0,0.72)]'
                    }`}
                  >
                    <span className="relative z-[12] text-[8px] font-cinzel font-bold tracking-[0.18em] text-[#ffe4dc]/92 leading-none drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                      VIDA
                    </span>
                    <span
                      className={`relative z-[12] text-2xl sm:text-3xl font-black font-mono tabular-nums text-[#fffaf5] leading-none mt-0.5 drop-shadow-[0_2px_8px_rgba(0,0,0,0.98)] ${
                        isLowLife ? 'lor-lowlife-heart text-red-50' : ''
                      }`}
                    >
                      {life}
                    </span>
                  </div>
                </div>

                {canEditCounters && (
                  <button
                    onClick={() => setCounter(isP1 ? 'p1Life' : 'p2Life', life + 1, 'Vida')}
                    className="arena-btn w-6 h-8 bg-[#2e070a]/94 hover:bg-[#5c1117] border border-[#d4af37]/65 text-[#fff0eb] flex items-center justify-center cursor-pointer z-[14] -ml-1.5"
                    title="+1 Vida"
                  >
                    <Plus size={12} />
                  </button>
                )}
              </div>
            </div>

            {/* HEXAGONAL AMETHYST MANA CRYSTAL + PURPLE PARTICLES ON SPEND/RENEW */}
            <div className="relative flex flex-col items-center shrink-0">
              {canEditCounters && (
                <div className="relative z-[14] flex items-center gap-1 mb-0.5">
                  <button
                    onClick={() =>
                      setCounter(isP1 ? 'p1Mana' : 'p2Mana', Math.max(0, mana - 5), 'Mana')
                    }
                    className="arena-btn px-1 py-0.5 bg-[#261240]/94 hover:bg-[#3f1f69] border border-[#c8a252]/55 text-[8px] font-mono font-black text-[#efe3ff] cursor-pointer"
                    title="-5 Mana"
                  >
                    -5
                  </button>
                  <button
                    onClick={() => setCounter(isP1 ? 'p1Mana' : 'p2Mana', mana + 5, 'Mana')}
                    className="arena-btn px-1 py-0.5 bg-[#261240]/94 hover:bg-[#3f1f69] border border-[#c8a252]/55 text-[8px] font-mono font-black text-[#efe3ff] cursor-pointer"
                    title="+5 Mana"
                  >
                    +5
                  </button>
                </div>
              )}

              <div className="relative flex items-center">
                {canEditCounters && (
                  <button
                    onClick={() =>
                      setCounter(isP1 ? 'p1Mana' : 'p2Mana', Math.max(0, mana - 1), 'Mana')
                    }
                    className="arena-btn w-5 h-7 bg-[#1b0d2e]/94 hover:bg-[#351959] border border-[#c8a252]/55 text-[#f3e8ff] flex items-center justify-center cursor-pointer z-[14] -mr-1"
                    title="-1 Mana"
                  >
                    <Minus size={10} />
                  </button>
                )}

                <div className="relative z-[5] drop-shadow-[0_6px_16px_rgba(0,0,0,0.88)]">
                  {/* Diablo Liquid Arcane Mana Glass Orb & Purple Particles */}
                  <ManaParticlesVfx mana={mana} isDefeated={isDefeated} />

                  <div className="relative z-[10] rounded-full w-[58px] h-[58px] sm:w-[62px] sm:h-[62px] flex flex-col items-center justify-center border-[2px] border-[#d4af37]/90 shadow-[inset_0_2px_9px_rgba(240,224,255,0.24),inset_0_-5px_12px_rgba(0,0,0,0.72)]">
                    <span className="relative z-[12] text-[7px] font-cinzel font-bold tracking-[0.16em] text-[#efe0ff]/92 leading-none drop-shadow-[0_1px_4px_rgba(0,0,0,0.98)]">
                      MANA
                    </span>
                    <span className="relative z-[12] text-xl sm:text-2xl font-black font-mono tabular-nums text-[#faf6ff] leading-none mt-0.5 drop-shadow-[0_2px_7px_rgba(0,0,0,0.98)]">
                      {mana}
                    </span>
                  </div>
                </div>

                {canEditCounters && (
                  <button
                    onClick={() => setCounter(isP1 ? 'p1Mana' : 'p2Mana', mana + 1, 'Mana')}
                    className="arena-btn w-5 h-7 bg-[#1b0d2e]/94 hover:bg-[#351959] border border-[#c8a252]/55 text-[#f3e8ff] flex items-center justify-center cursor-pointer z-[14] -ml-1"
                    title="+1 Mana"
                  >
                    <Plus size={10} />
                  </button>
                )}
              </div>
            </div>

            {/* TEXTURED STONE & ANTIQUE BRASS RESOURCE WING (UNIFIED WEBGL GLSL SHADER PER STAT) */}
            <div className="relative flex-1 min-w-0 max-w-[350px] overflow-visible shadow-[0_10px_28px_rgba(0,0,0,0.85)]">
              {/* Clipped stone texture + chamfered wing frame behind stats */}
              <div
                className={`absolute inset-0 overflow-hidden pointer-events-none ${
                  isLeft ? 'lor-hud-wing-left' : 'lor-hud-wing-right'
                } bg-[#100d15]/95 border border-[#c8a252]/65`}
              >
                <img
                  src={ARENA_TEXTURES.arenaTable}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
                />
              </div>

              {/* Single shared Three.js GLSL shader + GPU particles strictly aligned to bottom gold rail */}
              <ResourceWingWebGLVfx ct={ct} prim={prim} runes={runes} sanity={sanity} />

              <div className="relative z-[6] grid grid-cols-4 divide-x divide-[#c8a252]/30">
                {wingStats.map((st) => (
                  <div
                    key={st.key}
                    className={`relative flex flex-col items-center justify-center px-1 py-1.5 transition-all duration-300 ${st.cellCls}`}
                  >
                    <span
                      className={`relative z-10 text-[8px] sm:text-[9px] font-cinzel font-bold tracking-[0.1em] leading-none lor-stat-text-outline ${st.labelCls}`}
                    >
                      {st.label}
                    </span>
                    <div className="relative z-10 flex items-center justify-center gap-0.5 sm:gap-1 mt-1 w-full">
                      {canEditCounters && (
                        <button
                          onClick={st.onDec}
                          className="arena-btn w-4 h-4 bg-[#0b090e]/94 hover:bg-[#2a2233] border border-[#c8a252]/55 text-[#efe5d2] flex items-center justify-center cursor-pointer shrink-0 shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
                          title={`- ${st.label}`}
                        >
                          <Minus size={9} />
                        </button>
                      )}
                      <span
                        className={`min-w-[18px] text-center text-sm sm:text-base font-black font-mono tabular-nums leading-none transition-all duration-300 lor-stat-text-outline ${st.valueCls}`}
                      >
                        {st.value}
                      </span>
                      {canEditCounters && (
                        <button
                          onClick={st.onInc}
                          className="arena-btn w-4 h-4 bg-[#0b090e]/94 hover:bg-[#2a2233] border border-[#c8a252]/55 text-[#efe5d2] flex items-center justify-center cursor-pointer shrink-0 shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
                          title={`+ ${st.label}`}
                        >
                          <Plus size={9} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  };

  const leftPlayerWins = leftSidePlayer === 1 ? roomState.p1Wins : roomState.p2Wins;
  const rightPlayerWins = rightSidePlayer === 1 ? roomState.p1Wins : roomState.p2Wins;
  const leftPlayerName = leftSidePlayer === 1 ? roomState.p1Name : roomState.p2Name;
  const rightPlayerName = rightSidePlayer === 1 ? roomState.p1Name : roomState.p2Name;
  const leftPlayerPhoto =
    leftSidePlayer === 1 ? match.player1?.userPhoto : match.player2?.userPhoto;
  const rightPlayerPhoto =
    rightSidePlayer === 1 ? match.player1?.userPhoto : match.player2?.userPhoto;

  const renderJudgeGrimoireBody = () => (
    <>
      {/* 4 Clean Tabs for Admin / Judge */}
      <div className="relative grid grid-cols-4 border-b border-[#c8a252]/35 bg-[#0c0911]/90 shrink-0">
        {(
          [
            { id: 'auras', label: 'Auras' },
            { id: 'card', label: 'Carta' },
            { id: 'media', label: 'Câmeras' },
            { id: 'match', label: 'Partida' }
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setJudgeDrawerTab(tab.id)}
            className={`arena-btn py-2.5 text-[10px] font-cinzel font-black tracking-wider border-b-2 cursor-pointer ${
              judgeDrawerTab === tab.id
                ? 'border-[#e8c367] text-[#f7df99] bg-[#1e1710]/90'
                : 'border-transparent text-[#9c8f7a] hover:text-[#f3ece0]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content Area */}
      <div className="relative flex-1 overflow-y-auto custom-scrollbar">
        {/* TAB 1: AURAS AUTOMÁTICAS POR TURNO */}
        {judgeDrawerTab === 'auras' && (
          <DuelFieldAutomationPanel
            allCards={uniqueCatalogCards}
            p1Name={roomState.p1Name}
            p2Name={roomState.p2Name}
            activeEffects={roomState.activeFieldEffects || []}
            onChangeEffects={handleChangeActiveFieldEffects}
          />
        )}

        {/* TAB 2: MOSTRAR CARTA NA TELA (SCANNER + BUSCA RÁPIDA + HISTÓRICO) */}
        {judgeDrawerTab === 'card' && (
          <div className="p-3.5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="font-cinzel font-bold text-xs text-[#f0dca0] tracking-wide flex items-center gap-1.5">
                <ScanLine size={14} className="text-[#d4af37]" />
                <span>Mostrar Carta na Tela</span>
              </h3>
              {roomState.spotlightCard && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowSpotlightOverlay((v) => !v)}
                    className="arena-btn p-1 text-[#e8c367] hover:text-white cursor-pointer"
                  >
                    {showSpotlightOverlay ? <EyeOff size={12} /> : <Eye size={12} />}
                  </button>
                  <button
                    onClick={clearSpotlightCard}
                    className="arena-btn px-1.5 py-0.5 text-[10px] font-bold text-red-400 hover:text-red-300 underline cursor-pointer"
                  >
                    Ocultar
                  </button>
                </div>
              )}
            </div>

            <div className="p-3 bg-[#15111b]/90 border border-[#c8a252]/35 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#e8cf8e] flex items-center gap-1">
                  <Wand2 size={12} className="text-[#d4af37]" /> Scanner Câmera
                </span>
                <div className="flex items-center gap-1 text-[10px]">
                  <button
                    onClick={() => setScanTargetSide('p1')}
                    className={`arena-btn px-2 py-0.5 font-bold cursor-pointer ${
                      scanTargetSide === 'p1'
                        ? 'bg-[#ebe2cf] text-[#1c150c]'
                        : 'bg-[#221e28] text-[#a69a86]'
                    }`}
                  >
                    P1
                  </button>
                  <button
                    onClick={() => setScanTargetSide('p2')}
                    className={`arena-btn px-2 py-0.5 font-bold cursor-pointer ${
                      scanTargetSide === 'p2'
                        ? 'bg-[#2a231c] border border-[#c8a252]/60 text-[#f5dfa0]'
                        : 'bg-[#221e28] text-[#a69a86]'
                    }`}
                  >
                    P2
                  </button>
                </div>
              </div>

              <button
                onClick={handleRecognizeCardFromCamera}
                disabled={isScanningCamera}
                className="arena-btn w-full py-2 px-3 bg-gradient-to-r from-[#b8892b] to-[#dfba5c] hover:from-[#c99834] hover:to-[#ebca72] disabled:opacity-50 text-[#161008] font-black text-xs flex items-center justify-center gap-1.5 shadow cursor-pointer"
              >
                <ScanLine size={14} />
                <span>
                  {isScanningCamera
                    ? 'Escaneando...'
                    : `Escanear ${scanTargetSide === 'p1' ? 'P1' : 'P2'}`}
                </span>
              </button>

              {scanResultMsg && (
                <p className="text-[10px] text-[#f0dca0] bg-[#0c0a0f] p-1.5 border border-[#c8a252]/30">
                  {scanResultMsg}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label className="block text-[11px] font-bold text-[#e5cfa0]">
                Busca Rápida no Acervo:
              </label>
              <div className="relative">
                <Search
                  size={13}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9c8f7a]"
                />
                <input
                  type="text"
                  value={cardSearchQuery}
                  onChange={(e) => setCardSearchQuery(e.target.value)}
                  placeholder="Nome ou código da carta..."
                  className="w-full bg-[#0b090e] border border-[#c8a252]/40 focus:border-[#d4af37] pl-8 pr-8 py-2 text-xs text-[#f3ece0] outline-none"
                />
                {cardSearchQuery && (
                  <button
                    onClick={() => setCardSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9c8f7a] hover:text-white cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <div className="max-h-72 overflow-y-auto space-y-1 pr-1 divide-y divide-[#c8a252]/10 bg-[#0d0b10] border border-[#c8a252]/20 p-1.5">
                {filteredSpotlightCards.map((c) => {
                  const isCurrentlyShown = roomState.spotlightCard?.name === c.name;
                  return (
                    <button
                      key={`${c.code}-${c.name}`}
                      onClick={() => triggerSpotlightCard(c, 'admin_search')}
                      className={`arena-btn w-full flex items-center gap-2 p-1.5 text-left cursor-pointer ${
                        isCurrentlyShown
                          ? 'bg-[#2c2214] border border-[#d4af37]'
                          : 'hover:bg-[#1e1a24]'
                      }`}
                    >
                      {c.imageUrl ? (
                        <img
                          src={c.imageUrl}
                          alt={c.name}
                          referrerPolicy="no-referrer"
                          className="w-7 h-10 object-cover border border-[#c8a252]/40 shrink-0"
                        />
                      ) : (
                        <div className="w-7 h-10 bg-[#231d16] flex items-center justify-center text-[9px] font-bold text-[#e8cf8e] shrink-0">
                          LD
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-[#f3ece0] truncate">{c.name}</div>
                        <div className="text-[10px] text-[#9c8f7a] truncate">
                          {c.type} · CT {c.ct}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 bg-[#d4af37] text-[#161008] font-black text-[10px] shrink-0">
                        {isCurrentlyShown ? 'Na Tela' : 'Mostrar'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {roomState.spotlightHistory && roomState.spotlightHistory.length > 0 && (
              <div>
                <span className="block text-[10px] font-mono uppercase text-[#a69a86] mb-1.5">
                  Recentes:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {roomState.spotlightHistory.map((h, i) => (
                    <button
                      key={`${h.code}-${i}`}
                      onClick={() => void patchRoom({ spotlightCard: h })}
                      className="arena-btn px-2 py-1 bg-[#1b1720] hover:bg-[#2a2432] border border-[#c8a252]/30 text-[10px] font-bold text-[#e6decb] truncate max-w-[130px] cursor-pointer"
                    >
                      {h.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: CÂMERAS, MICROFONE DO JUIZ & TRANSMISSÃO */}
        {judgeDrawerTab === 'media' && (
          <div className="divide-y divide-[#c8a252]/20">
            <div className="p-3.5 space-y-2.5 bg-[#121815]/60">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-cinzel font-bold text-xs text-[#9fe2b8] tracking-wide flex items-center gap-1.5">
                  <Mic size={13} className="text-[#69c98d]" />
                  <span>Microfone do Juiz</span>
                </h3>
                {isLocalJudgeMicActive && (
                  <span className="px-2 py-0.5 bg-[#142c1f] border border-[#52a872]/50 text-[10px] font-mono font-bold text-[#a7e8be] flex items-center gap-1">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isJudgeMicMuted
                          ? 'bg-red-400'
                          : isJudgeSpeaking
                            ? 'bg-emerald-300'
                            : 'bg-emerald-500'
                      }`}
                    />
                    {judgeListenersCount} ouvindo
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => (isLocalJudgeMicActive ? stopJudgeMic() : void startJudgeMic())}
                  className={`arena-btn py-2 px-2.5 font-black text-xs flex items-center justify-center gap-1.5 border cursor-pointer ${
                    isLocalJudgeMicActive
                      ? 'bg-[#5c161a] hover:bg-[#751d22] border-red-500/60 text-red-100'
                      : 'bg-[#1e5c42] hover:bg-[#267353] border-[#52a872]/60 text-white'
                  }`}
                >
                  {isLocalJudgeMicActive ? <MicOff size={13} /> : <Mic size={13} />}
                  <span>{isLocalJudgeMicActive ? 'Desligar Mic' : 'Ligar Mic'}</span>
                </button>
                <button
                  onClick={toggleJudgeMicMute}
                  disabled={!isLocalJudgeMicActive}
                  className={`arena-btn py-2 px-2.5 font-bold text-xs flex items-center justify-center gap-1.5 border disabled:opacity-40 cursor-pointer ${
                    isJudgeMicMuted
                      ? 'bg-[#d4af37] text-[#161008] font-black border-[#fff0b8]'
                      : 'bg-[#1b1720] hover:bg-[#25202c] border-[#c8a252]/30 text-[#e6decb]'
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
                    if (isLocalJudgeMicActive) void startJudgeMic(nextId);
                  }}
                  className="w-full bg-[#0b090e] border border-[#c8a252]/35 px-2.5 py-1.5 text-[11px] text-[#f3ece0] outline-none"
                >
                  {audioInputDevices.map((dev, idx) => (
                    <option key={dev.deviceId || idx} value={dev.deviceId}>
                      {dev.label || `Microfone ${idx + 1}`}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="p-3.5 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => handleToggleLiveBroadcast(!roomState.isLiveBroadcast)}
                  className={`arena-btn py-2 px-3 font-black text-xs flex items-center justify-center gap-1.5 border cursor-pointer ${
                    roomState.isLiveBroadcast
                      ? 'bg-[#8f1d24] border-[#f87171]/60 text-white'
                      : 'bg-[#19161e] border-[#c8a252]/30 text-[#d8cbb4] hover:text-white'
                  }`}
                >
                  <Radio size={13} />
                  <span>{roomState.isLiveBroadcast ? 'Encerrar Live' : 'Iniciar Live'}</span>
                </button>
                <button
                  onClick={() => void patchRoom({ adminSwapSides: !roomState.adminSwapSides })}
                  className="arena-btn py-2 px-3 bg-[#19161e] hover:bg-[#241f2b] border border-[#c8a252]/30 text-[#e6decb] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw size={13} />
                  <span>Inverter Lados</span>
                </button>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase text-[#a69a86] mb-1">
                  Foco das Telas:
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    onClick={() => void patchRoom({ adminFocusTarget: 'split' })}
                    className={`arena-btn py-1.5 text-[10px] font-bold border cursor-pointer ${
                      roomState.adminFocusTarget === 'split'
                        ? 'bg-[#2c2214] border-[#d4af37] text-[#f5dfa0]'
                        : 'bg-[#17141c] border-[#c8a252]/25 text-[#a69a86]'
                    }`}
                  >
                    Dividida
                  </button>
                  <button
                    onClick={() => void patchRoom({ adminFocusTarget: 'p1_deck' })}
                    className={`arena-btn py-1.5 text-[10px] font-bold border truncate px-1 cursor-pointer ${
                      roomState.adminFocusTarget === 'p1_deck'
                        ? 'bg-[#ebe2cf] border-[#c8a252] text-[#1c150c]'
                        : 'bg-[#17141c] border-[#c8a252]/25 text-[#a69a86]'
                    }`}
                  >
                    P1
                  </button>
                  <button
                    onClick={() => void patchRoom({ adminFocusTarget: 'p2_deck' })}
                    className={`arena-btn py-1.5 text-[10px] font-bold border truncate px-1 cursor-pointer ${
                      roomState.adminFocusTarget === 'p2_deck'
                        ? 'bg-[#2a231c] border-[#d4af37] text-[#f5dfa0]'
                        : 'bg-[#17141c] border-[#c8a252]/25 text-[#a69a86]'
                    }`}
                  >
                    P2
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                <span className="block text-[10px] font-mono uppercase text-[#e5cfa0] font-bold">
                  Calibração de Câmeras:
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
                      className="bg-[#16131a] border border-[#c8a252]/25 p-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#f3ece0] truncate">
                          P{pNum} · {label.split(' ')[0]}{' '}
                          <span className="font-mono text-[#e8c367]">({rot}°)</span>
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => handleRotatePlayerCamera(pNum, -90)}
                            className="arena-btn p-1 bg-[#221e28] hover:bg-[#302a38] text-[#e6decb] border border-[#c8a252]/25 cursor-pointer"
                          >
                            <RotateCcw size={11} />
                          </button>
                          <button
                            onClick={() => handleRotatePlayerCamera(pNum, 90)}
                            className="arena-btn p-1 bg-[#d4af37] hover:bg-[#e5c465] text-[#161008] font-black cursor-pointer"
                          >
                            <RotateCw size={11} />
                          </button>
                          <button
                            onClick={() => handleResetPlayerCameraCalibration(pNum)}
                            className="arena-btn px-1.5 py-1 bg-[#1d1922] border border-[#c8a252]/25 text-[9px] font-bold text-[#c7b9a2] cursor-pointer"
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
                            className={`arena-btn py-1 text-[10px] font-bold border cursor-pointer ${
                              fit === mode
                                ? 'bg-[#2c2214] border-[#d4af37] text-[#f5dfa0]'
                                : 'bg-[#100e14] border-[#c8a252]/20 text-[#9c8f7a]'
                            }`}
                          >
                            {FIT_MODE_LABELS[mode]}
                          </button>
                        ))}
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-[#c7b9a2]">Largura X</span>
                          <span className="font-mono text-[#f0d27a] font-bold">{sxPct}%</span>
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
                          className="w-full accent-[#d4af37] h-1.5 bg-[#242029] cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-[#c7b9a2]">Altura Y</span>
                          <span className="font-mono text-[#d8cbb4] font-bold">{syPct}%</span>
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
                          className="w-full accent-[#d4af37] h-1.5 bg-[#242029] cursor-pointer"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-2 pt-1">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-[#a69a86] mb-0.5">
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
                    className="w-full bg-[#0b090e] border border-[#c8a252]/30 focus:border-[#d4af37] px-2.5 py-1.5 text-xs text-[#f3ece0] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-[#a69a86] mb-0.5">
                    Letreiro:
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
                      if (e.key === 'Enter') {
                        void patchRoom({ broadcastBannerText: bannerDraft });
                      }
                    }}
                    className="w-full bg-[#0b090e] border border-[#c8a252]/30 focus:border-[#d4af37] px-2.5 py-1.5 text-xs text-[#f3ece0] outline-none"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: PARTIDA (DERROTA, PRÓXIMO JOGO MD3, HOMOLOGAÇÃO & LOG COMPACTO) */}
        {judgeDrawerTab === 'match' && (
          <div className="p-3.5 space-y-3.5">
            <div className="space-y-2">
              <h3 className="font-cinzel font-bold text-xs text-[#f3b6b2] tracking-wide flex items-center gap-1.5">
                <Skull size={14} className="text-[#e87a7a]" />
                <span>Derrota & MD3</span>
              </h3>

              {!roomState.defeatedPlayer ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => handleDeclarePlayerDefeat(1)}
                    className="arena-btn py-2 px-2.5 bg-[#5e1418] hover:bg-[#7a1b20] border border-[#d4af37]/45 text-[#fde8e8] font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Skull size={13} /> Derrota P1
                  </button>
                  <button
                    onClick={() => handleDeclarePlayerDefeat(2)}
                    className="arena-btn py-2 px-2.5 bg-[#5e1418] hover:bg-[#7a1b20] border border-[#d4af37]/45 text-[#fde8e8] font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Skull size={13} /> Derrota P2
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="p-2 bg-[#3b0c10] border border-red-500/50 text-[11px] text-[#f8d0d0] font-bold text-center">
                    P{roomState.defeatedPlayer} marcado como DERROTADO (Jogo {currentGameNum})
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={handleStartNextGameMd3}
                      className="arena-btn py-2 px-2.5 bg-[#1e5c42] hover:bg-[#267353] text-white font-black text-xs flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Play size={12} /> Próx. Jogo
                    </button>
                    <button
                      onClick={handleUndoDefeat}
                      className="arena-btn py-2 px-2.5 bg-[#1d1922] hover:bg-[#292330] border border-[#c8a252]/30 text-[#e6decb] font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <RotateCcw size={12} /> Desfazer
                    </button>
                  </div>
                </div>
              )}

              <button
                onClick={handleStartNextGameMd3}
                className="arena-btn w-full py-2 bg-[#1d1922] hover:bg-[#28222f] text-[#e6decb] border border-[#c8a252]/35 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Play size={12} className="text-[#d4af37]" /> Iniciar Próximo Jogo MD3
              </button>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[10px] font-mono uppercase text-[#a69a86]">
                  Quem começa:
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleSelectStartingPlayer(1)}
                    className={`arena-btn px-2.5 py-1 text-[10px] font-bold border cursor-pointer ${
                      roomState.activePlayer === 1 && !roomState.awaitingStarterChoice
                        ? 'bg-[#ebe2cf] border-[#c8a252] text-[#1c150c]'
                        : 'bg-[#19161e] border-[#c8a252]/25 text-[#c7b9a2]'
                    }`}
                  >
                    P1
                  </button>
                  <button
                    onClick={() => handleSelectStartingPlayer(2)}
                    className={`arena-btn px-2.5 py-1 text-[10px] font-bold border cursor-pointer ${
                      roomState.activePlayer === 2 && !roomState.awaitingStarterChoice
                        ? 'bg-[#2a231c] border-[#d4af37] text-[#f5dfa0]'
                        : 'bg-[#19161e] border-[#c8a252]/25 text-[#c7b9a2]'
                    }`}
                  >
                    P2
                  </button>
                </div>
              </div>
            </div>

            {/* Auditoria Automática: Prints da Plataforma & Horários */}
            {!sandboxMode && (
              <div className="pt-3 border-t border-[#c8a252]/20 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase text-[#a69a86] font-bold flex items-center gap-1">
                    <Camera size={11} className="text-[#d4af37]" />
                    Auditoria ({roomState.auditRecord?.screenshots?.length || 0} prints)
                  </span>
                  {roomState.auditRecord?.matchStartedAtMs && (
                    <span className="text-[9px] font-mono text-emerald-300 flex items-center gap-1">
                      <Clock size={10} />
                      Início {formatAuditTimeOnly(roomState.auditRecord.matchStartedAtMs)}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowAuditModal(true)}
                    className="arena-btn py-1.5 px-2 bg-[#1e1928] hover:bg-[#2c243a] border border-[#c8a252]/40 text-[#f5dfa0] text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <ShieldCheck size={12} /> Ver Prints/Horas
                  </button>
                  <button
                    type="button"
                    disabled={manualShotBusy}
                    onClick={() => void handleManualAuditCapture()}
                    className="arena-btn py-1.5 px-2 bg-[#162721] hover:bg-[#1f3930] border border-emerald-500/40 text-emerald-200 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Camera size={12} /> {manualShotBusy ? 'Salvando...' : 'Print Agora'}
                  </button>
                </div>
              </div>
            )}

            {onSaveMatchScore && (
              <div className="pt-3 border-t border-[#c8a252]/20 space-y-2">
                <span className="block text-[10px] font-mono uppercase text-[#e5cfa0] font-bold">
                  Homologar Resultado MD3:
                </span>
                <button
                  onClick={() => handleFinishMd3FromStudio()}
                  className="arena-btn w-full py-2 bg-[#1e5c42] hover:bg-[#267353] text-white font-black text-xs flex items-center justify-center gap-1.5 shadow cursor-pointer"
                >
                  <CheckCircle2 size={14} />
                  <span>
                    Encerrar MD3 ({roomState.p1Wins} x {roomState.p2Wins})
                  </span>
                </button>
                <div className="grid grid-cols-2 gap-1.5">
                  {match.player1 && (
                    <button
                      onClick={() => handleFinishMd3FromStudio(match.player1!.id)}
                      className="arena-btn py-1.5 px-2 bg-[#2b2012] hover:bg-[#3b2c18] border border-[#c8a252]/40 text-[#f0dca0] text-[10px] font-bold truncate cursor-pointer"
                    >
                      W.O. P1 (+3)
                    </button>
                  )}
                  {match.player2 && (
                    <button
                      onClick={() => handleFinishMd3FromStudio(match.player2!.id)}
                      className="arena-btn py-1.5 px-2 bg-[#2b2012] hover:bg-[#3b2c18] border border-[#c8a252]/40 text-[#f0dca0] text-[10px] font-bold truncate cursor-pointer"
                    >
                      W.O. P2 (+3)
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Compact Icon Log */}
            <div className="pt-3 border-t border-[#c8a252]/20">
              <span className="block text-[10px] font-mono uppercase text-[#a69a86] mb-1.5 flex items-center gap-1">
                <History size={11} /> Log Rápido:
              </span>
              <div className="space-y-1 max-h-56 overflow-y-auto bg-[#0b090e] p-1.5 border border-[#c8a252]/20">
                {(roomState.actionLogs || []).length === 0 ? (
                  <span className="block p-1.5 text-[10px] font-mono text-[#786e5e]">
                    Sem ações ainda.
                  </span>
                ) : (
                  roomState.actionLogs.map((log, i) => renderCompactLogItem(log, i))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className="fixed inset-0 z-[150] h-screen w-screen overflow-hidden bg-[#060508] text-[#f3ece0] flex flex-row select-none animate-in fade-in duration-200">
      {/* Hidden WebRTC Remote Judge Voice Audio Element */}
      {!isLocalJudgeMicActive && remoteJudgeAudio.remoteStream && (
        <RemoteLiveAudio
          stream={remoteJudgeAudio.remoteStream}
          muted={judgeListenerMuted}
          onAutoplayBlocked={setJudgeAutoplayBlocked}
          audioElRef={judgeAudioElRef}
        />
      )}

      {/* MAIN ARENA STAGE (ALWAYS FILLS 100% OF REMAINING SPACE — ZERO OVERLAP WITH JUDGE GRIMOIRE!) */}
      <div className="relative flex-1 min-w-0 h-full overflow-hidden">
        {/* DUAL-REALM CAMERA GRID */}
        <div
          className={`absolute inset-0 grid ${
            roomState.adminFocusTarget === 'split' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {(roomState.adminFocusTarget === 'split' ||
            (roomState.adminFocusTarget === 'p1_deck' && leftSidePlayer === 1) ||
            (roomState.adminFocusTarget === 'p2_deck' && leftSidePlayer === 2)) &&
            renderPlayerRealm(leftSidePlayer, 'left')}

          {(roomState.adminFocusTarget === 'split' ||
            (roomState.adminFocusTarget === 'p1_deck' && rightSidePlayer === 1) ||
            (roomState.adminFocusTarget === 'p2_deck' && rightSidePlayer === 2)) &&
            renderPlayerRealm(rightSidePlayer, 'right')}
        </div>

        {/* CENTER ANTIQUE-GOLD MERIDIAN BLADE */}
        {roomState.adminFocusTarget === 'split' && (
          <div
            className="hidden md:block absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[2px] z-[22] pointer-events-none bg-gradient-to-b from-[#d4af37]/25 via-[#e8c367]/85 to-[#d4af37]/25 shadow-[0_0_16px_rgba(212,175,55,0.55)]"
            aria-hidden="true"
          />
        )}

        {/* CARVED STONE & ANTIQUE GOLD TURN TRANSITION RIBBON */}
        <TurnTransitionBanner event={activeTurnBanner} />

        {/* FLOATING TOP-EDGE GAME CHROME */}
        <header className="absolute top-0 inset-x-0 z-[35] pointer-events-none flex items-start justify-between px-2.5 sm:px-3.5 pt-2 gap-2">
          {/* TOP-LEFT: LIVE SEAL + TITLE + VIEWERS */}
          <div className="pointer-events-auto flex items-center gap-1.5 min-w-0">
            <div
              className={`px-2 py-1 border text-[10px] font-cinzel font-black tracking-wider flex items-center gap-1 shadow-lg shrink-0 ${
                roomState.isLiveBroadcast
                  ? 'bg-[#8f1d24]/95 text-[#fff6f2] border-[#f87171]/70 shadow-[0_0_14px_rgba(185,28,28,0.65)]'
                  : 'bg-[#120f17]/90 text-[#e6d5b2] border-[#c8a252]/45'
              }`}
            >
              <Radio size={11} />
              <span>
                {roomState.isLiveBroadcast ? 'AO VIVO' : sandboxMode ? 'PREVIEW' : 'DUELO'}
              </span>
            </div>

            <div className="hidden xl:flex flex-col min-w-0 px-2.5 py-0.5 bg-[#0e0b13]/85 border border-[#c8a252]/30">
              <span className="font-cinzel font-black text-[11px] text-[#f0dca0] tracking-wider truncate max-w-[180px]">
                {roomState.broadcastTitle}
              </span>
              {!isPublicSpectator && (
                <span className="text-[9px] font-mono text-[#b8a98e] truncate max-w-[180px]">
                  Juiz: {roomState.refereeName}
                </span>
              )}
            </div>

            {/* Online Viewers Counter + Popover */}
            <div className="relative">
              <button
                onClick={() => setShowOnlineViewersPanel((v) => !v)}
                className={`arena-btn px-2 py-1.5 border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                  showOnlineViewersPanel
                    ? 'bg-[#173024]/92 border-[#52a872] text-[#c7f2d6]'
                    : 'bg-[#120f17]/88 hover:bg-[#1e1926] border-[#c8a252]/35 text-[#dcd0bc]'
                }`}
                title="Ver quem está online"
              >
                <Users size={12} className="text-[#7fd99f]" />
                <span className="font-mono font-black tabular-nums">{onlineViewers.length}</span>
              </button>

              {showOnlineViewersPanel && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setShowOnlineViewersPanel(false)}
                  />
                  <div className="fixed sm:absolute left-3 sm:left-0 top-12 sm:top-full sm:mt-2 z-50 w-72 bg-[#121016]/96 backdrop-blur-xl border border-[#c8a252]/60 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                    <div className="px-3 py-2 bg-[#1b1720] border-b border-[#c8a252]/30 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Users size={12} className="text-[#d4af37]" />
                        <span className="text-[11px] font-cinzel font-black text-[#f0dca0] tracking-wider">
                          Online ({onlineViewers.length})
                        </span>
                      </div>
                      <button
                        onClick={() => setShowOnlineViewersPanel(false)}
                        className="p-0.5 text-[#a69a86] hover:text-white cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    </div>

                    <div className="max-h-60 overflow-y-auto divide-y divide-[#c8a252]/10 p-2 space-y-1">
                      {onlineViewers.length === 0 ? (
                        <div className="text-center py-4 text-xs text-[#8d816f]">
                          Conectando presença...
                        </div>
                      ) : (
                        onlineViewers.map((viewer: DuelRoomViewer) => {
                          const isMe = viewer.id === presenceId;
                          const roleBadge =
                            viewer.role === 'admin'
                              ? {
                                  label: 'Juiz',
                                  cls: 'bg-[#2e2415] border-[#d4af37]/60 text-[#f5dfa0]'
                                }
                              : viewer.role === 'p1'
                                ? {
                                    label: 'P1',
                                    cls: 'bg-[#ebe2cf] border-[#c8a252] text-[#1c150c]'
                                  }
                                : viewer.role === 'p2'
                                  ? {
                                      label: 'P2',
                                      cls: 'bg-[#1d1822] border-[#c8a252]/50 text-[#f3ece0]'
                                    }
                                  : {
                                      label: 'Público',
                                      cls: 'bg-[#1a171f] border-[#665c4d]/50 text-[#bfb39f]'
                                    };

                          return (
                            <div
                              key={viewer.id}
                              className="flex items-center justify-between gap-2 px-2 py-1.5 hover:bg-white/5"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {viewer.photoURL ? (
                                  <img
                                    src={viewer.photoURL}
                                    alt={viewer.name}
                                    referrerPolicy="no-referrer"
                                    className="w-6 h-6 rounded-full object-cover border border-[#c8a252]/60 shrink-0"
                                  />
                                ) : (
                                  <div className="w-6 h-6 rounded-full bg-[#241e18] border border-[#c8a252]/50 flex items-center justify-center text-[10px] font-black text-[#f0dca0] uppercase shrink-0">
                                    {(viewer.name || 'V').charAt(0)}
                                  </div>
                                )}
                                <span className="text-xs font-bold text-[#f3ece0] truncate">
                                  {viewer.name}
                                  {isMe && (
                                    <span className="ml-1 text-[9px] font-mono text-[#7fd99f]">
                                      (Você)
                                    </span>
                                  )}
                                </span>
                              </div>
                              <span
                                className={`px-1.5 py-0.5 border text-[9px] font-mono font-black uppercase shrink-0 ${roleBadge.cls}`}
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
          </div>

          {/* TOP-CENTER: TEXTURED TRAPEZOID ANTIQUE-GOLD SCORE CREST */}
          <div className="pointer-events-auto absolute left-1/2 -translate-x-1/2 top-0 z-[36]">
            <div className="lor-crest-trapezoid p-[1.5px] pt-0 bg-gradient-to-b from-[#e8c367] via-[#b8892b] to-[#634817] shadow-[0_12px_32px_rgba(0,0,0,0.88)]">
              <div className="lor-crest-trapezoid relative overflow-hidden bg-[#110e16]/98 px-5 sm:px-8 py-1.5 flex items-center gap-2 sm:gap-3.5">
                <img
                  src={ARENA_TEXTURES.darkMarble}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover opacity-40 pointer-events-none"
                />

                {/* Left Player Crest */}
                <div className="relative flex items-center gap-1.5">
                  {leftPlayerPhoto && (
                    <img
                      src={leftPlayerPhoto}
                      alt={leftPlayerName}
                      referrerPolicy="no-referrer"
                      className="hidden sm:block w-5 h-5 rounded-full object-cover border border-[#d4af37]"
                    />
                  )}
                  <span
                    className={`font-cinzel font-black text-[10px] sm:text-xs truncate max-w-[64px] sm:max-w-[96px] ${
                      roomState.activePlayer === leftSidePlayer && !roomState.defeatedPlayer
                        ? 'text-[#f7df99]'
                        : 'text-[#d8cbb4]'
                    }`}
                  >
                    {leftPlayerName.split(' ')[0]}
                  </span>
                  <div className="flex items-center gap-1">
                    {[0, 1].map((idx) => (
                      <span
                        key={idx}
                        className={`w-2 h-2 rotate-45 border ${
                          leftPlayerWins > idx
                            ? 'bg-[#e8c367] border-[#fff4cc] shadow-[0_0_8px_rgba(212,175,55,0.9)]'
                            : 'bg-[#252028] border-[#6e5d3c]'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="font-mono font-black tabular-nums text-base sm:text-lg text-[#f7dc84]">
                    {leftPlayerWins}
                  </span>
                  {isActiveAdminView && (
                    <div className="hidden sm:flex flex-col gap-0.5">
                      <button
                        onClick={() => handleChangeWins(leftSidePlayer, 1)}
                        className="arena-btn w-3.5 h-3 bg-[#1e5c42] hover:bg-[#2a7a59] text-white flex items-center justify-center text-[8px] font-black leading-none cursor-pointer"
                        title="+1 vitória MD3"
                      >
                        +
                      </button>
                      <button
                        onClick={() => handleChangeWins(leftSidePlayer, -1)}
                        className="arena-btn w-3.5 h-3 bg-[#2a2420] hover:bg-[#3f3630] text-[#e6decb] flex items-center justify-center text-[8px] font-black leading-none cursor-pointer"
                        title="-1 vitória MD3"
                      >
                        -
                      </button>
                    </div>
                  )}
                </div>

                {/* Center Match Seal */}
                <div className="relative flex flex-col items-center px-2 border-x border-[#c8a252]/40 leading-none">
                  <span className="text-[8px] font-cinzel font-bold tracking-[0.16em] text-[#d4af37]">
                    JOGO {currentGameNum}/3
                  </span>
                  <span className="font-mono font-black tabular-nums text-xs sm:text-sm text-[#fff6df] mt-0.5">
                    R{roomState.rounds}
                  </span>
                </div>

                {/* Right Player Crest */}
                <div className="relative flex items-center gap-1.5">
                  {isActiveAdminView && (
                    <div className="hidden sm:flex flex-col gap-0.5">
                      <button
                        onClick={() => handleChangeWins(rightSidePlayer, 1)}
                        className="arena-btn w-3.5 h-3 bg-[#1e5c42] hover:bg-[#2a7a59] text-white flex items-center justify-center text-[8px] font-black leading-none cursor-pointer"
                        title="+1 vitória MD3"
                      >
                        +
                      </button>
                      <button
                        onClick={() => handleChangeWins(rightSidePlayer, -1)}
                        className="arena-btn w-3.5 h-3 bg-[#2a2420] hover:bg-[#3f3630] text-[#e6decb] flex items-center justify-center text-[8px] font-black leading-none cursor-pointer"
                        title="-1 vitória MD3"
                      >
                        -
                      </button>
                    </div>
                  )}
                  <span className="font-mono font-black tabular-nums text-base sm:text-lg text-[#f7dc84]">
                    {rightPlayerWins}
                  </span>
                  <div className="flex items-center gap-1">
                    {[0, 1].map((idx) => (
                      <span
                        key={idx}
                        className={`w-2 h-2 rotate-45 border ${
                          rightPlayerWins > idx
                            ? 'bg-[#e8c367] border-[#fff4cc] shadow-[0_0_8px_rgba(212,175,55,0.9)]'
                            : 'bg-[#252028] border-[#6e5d3c]'
                        }`}
                      />
                    ))}
                  </div>
                  <span
                    className={`font-cinzel font-black text-[10px] sm:text-xs truncate max-w-[64px] sm:max-w-[96px] ${
                      roomState.activePlayer === rightSidePlayer && !roomState.defeatedPlayer
                        ? 'text-[#f7df99]'
                        : 'text-[#d8cbb4]'
                    }`}
                  >
                    {rightPlayerName.split(' ')[0]}
                  </span>
                  {rightPlayerPhoto && (
                    <img
                      src={rightPlayerPhoto}
                      alt={rightPlayerName}
                      referrerPolicy="no-referrer"
                      className="hidden sm:block w-5 h-5 rounded-full object-cover border border-[#d4af37]"
                    />
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* TOP-RIGHT: JUDGE AUDIO, DICE, ROLE SWITCHER, RECORD, LOG (PUBLIC), CLOSE */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            {!isLocalJudgeMicActive && roomState.judgeAudioSessionId && (
              <button
                onClick={handleJudgeListenerAudioClick}
                className={`arena-btn px-2 py-1.5 border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                  judgeAutoplayBlocked
                    ? 'bg-[#d4af37] border-[#fff0b8] text-[#161008] font-black'
                    : judgeListenerMuted
                      ? 'bg-[#120f17]/88 border-[#665c4d]/50 text-[#9c8f7a]'
                      : roomState.judgeAudioMuted
                        ? 'bg-[#1b1720]/88 border-[#c8a252]/45 text-[#e8cf8e]'
                        : 'bg-[#13291e]/92 border-[#52a872]/60 text-[#b5efd0]'
                }`}
              >
                {judgeAutoplayBlocked ? (
                  <Volume2 size={12} />
                ) : judgeListenerMuted ? (
                  <VolumeX size={12} />
                ) : roomState.judgeAudioMuted ? (
                  <MicOff size={12} />
                ) : (
                  <Headphones size={12} className="text-[#7fd99f]" />
                )}
                <span className="hidden xl:inline">
                  {judgeAutoplayBlocked ? 'Ouvir Juiz' : 'Juiz'}
                </span>
              </button>
            )}

            {isJudgeOrAdmin && (
              <div className="flex items-center gap-1">
                <button
                  onClick={() => (isLocalJudgeMicActive ? stopJudgeMic() : void startJudgeMic())}
                  className={`arena-btn px-2 py-1.5 border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                    isLocalJudgeMicActive
                      ? isJudgeMicMuted
                        ? 'bg-[#362614]/92 border-[#d4af37]/60 text-[#f5dfa0]'
                        : isJudgeSpeaking
                          ? 'bg-[#2d8659] border-[#8ce8b6] text-white font-black'
                          : 'bg-[#1a4731]/92 border-[#52a872] text-[#e8fbf0]'
                      : 'bg-[#120f17]/88 hover:bg-[#1e1926] border-[#c8a252]/40 text-[#e8cf8e]'
                  }`}
                  title={isLocalJudgeMicActive ? 'Desligar Mic Juiz' : 'Ligar Mic Juiz'}
                >
                  {isLocalJudgeMicActive ? <Mic size={12} /> : <MicOff size={12} />}
                </button>
                {isLocalJudgeMicActive && (
                  <button
                    onClick={toggleJudgeMicMute}
                    className={`arena-btn p-1.5 border cursor-pointer ${
                      isJudgeMicMuted
                        ? 'bg-[#4a1114]/92 border-red-500/60 text-red-200'
                        : 'bg-[#120f17]/88 border-[#52a872]/50 text-[#7fd99f]'
                    }`}
                  >
                    {isJudgeMicMuted ? <MicOff size={12} /> : <Volume2 size={12} />}
                  </button>
                )}
              </div>
            )}

            {canControlMatchCounters && (
              <button
                onClick={() => setShowDicePopover((v) => !v)}
                className={`arena-btn px-2 py-1.5 border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                  showDicePopover
                    ? 'bg-[#2c2214]/95 border-[#e8c367] text-[#f7df99]'
                    : 'bg-[#120f17]/88 hover:bg-[#1e1926] border-[#c8a252]/40 text-[#e8cf8e]'
                }`}
                title="Bandeja de Dados"
              >
                <Dices size={13} />
                <span className="hidden 2xl:inline">Dados</span>
              </button>
            )}

            {/* CARTAS POR TURNO / RODADA (EFEITOS PASSIVOS PARA OS JOGADORES) */}
            {authorizedBroadcasterSlot && !isActiveAdminView && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowPlayerAurasPanel((v) => !v)}
                  className={`arena-btn px-2 py-1.5 border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                    showPlayerAurasPanel
                      ? 'bg-[#2c2214]/95 border-[#e8c367] text-[#f7df99]'
                      : (roomState.activeFieldEffects || []).length > 0
                        ? 'bg-[#231a0f]/92 hover:bg-[#312414] border-[#d4af37]/75 text-[#f5d57a]'
                        : 'bg-[#120f17]/88 hover:bg-[#1e1926] border-[#c8a252]/40 text-[#e8cf8e]'
                  }`}
                  title="Adicionar ou remover cartas com efeitos automáticos por turno/rodada"
                >
                  <Sparkles size={13} />
                  <span className="hidden lg:inline">Efeitos/Turno</span>
                  {(roomState.activeFieldEffects || []).length > 0 && (
                    <span className="px-1 py-0.2 bg-[#d4af37] text-[#140e07] text-[9px] font-mono font-black rounded-sm leading-tight">
                      {(roomState.activeFieldEffects || []).length}
                    </span>
                  )}
                </button>

                {showPlayerAurasPanel && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setShowPlayerAurasPanel(false)}
                    />
                    <div className="fixed sm:absolute right-2 sm:right-0 top-12 sm:top-full sm:mt-2 z-50 w-[350px] max-w-[94vw] max-h-[80vh] overflow-y-auto custom-scrollbar bg-[#110e17]/98 backdrop-blur-xl border border-[#d4af37]/75 shadow-[0_24px_60px_rgba(0,0,0,0.95)] text-left animate-in fade-in zoom-in-95 duration-150">
                      <div className="sticky top-0 z-10 flex items-center justify-between px-3.5 py-2.5 bg-[#16111e]/98 border-b border-[#c8a252]/30">
                        <div className="flex items-center gap-1.5">
                          <Sparkles size={14} className="text-[#e8c367]" />
                          <span className="font-cinzel font-black text-xs text-[#f5dfa0] tracking-wide">
                            EFEITOS POR TURNO / RODADA
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowPlayerAurasPanel(false)}
                          className="text-[#a69a86] hover:text-white cursor-pointer"
                        >
                          <X size={14} />
                        </button>
                      </div>
                      <DuelFieldAutomationPanel
                        allCards={uniqueCatalogCards}
                        p1Name={roomState.p1Name}
                        p2Name={roomState.p2Name}
                        activeEffects={roomState.activeFieldEffects || []}
                        onChangeEffects={handleChangeActiveFieldEffects}
                        defaultOwner={authorizedBroadcasterSlot === 'p1' ? 1 : 2}
                      />
                    </div>
                  </>
                )}
              </div>
            )}

            {/* MODO SEM JUIZ (ACORDO ENTRE JOGADORES + ENVIO PARA APROVAÇÃO) */}
            {!sandboxMode && authorizedBroadcasterSlot && allowNoJudgeMatches && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowNoJudgePanel((v) => !v)}
                  className={`arena-btn px-2 py-1.5 border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                    effectiveApprovalStatus === 'pending_approval'
                      ? 'bg-amber-900/90 border-amber-400 text-amber-100'
                      : effectiveNoJudgeMode
                        ? 'bg-emerald-950/90 border-emerald-400/70 text-emerald-200'
                        : 'bg-[#120f17]/88 hover:bg-[#1e1926] border-[#c8a252]/40 text-[#e8cf8e]'
                  }`}
                  title="Jogar sem Juiz (acordo entre os dois jogadores + aprovação posterior)"
                >
                  <ShieldCheck size={13} />
                  <span className="hidden lg:inline">
                    {effectiveApprovalStatus === 'pending_approval'
                      ? 'Em Aprovação'
                      : effectiveNoJudgeMode
                        ? 'Sem Juiz ✓'
                        : 'Sem Juiz'}
                  </span>
                </button>

                {showNoJudgePanel && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setShowNoJudgePanel(false)}
                    />
                    <div className="fixed sm:absolute right-3 sm:right-0 top-12 sm:top-full sm:mt-2 z-50 w-80 max-w-[92vw] bg-[#110e17]/98 backdrop-blur-xl border border-[#d4af37]/70 shadow-2xl p-3.5 space-y-3 text-left animate-in fade-in zoom-in-95 duration-150">
                      <div className="flex items-center justify-between border-b border-[#c8a252]/25 pb-2">
                        <div className="flex items-center gap-1.5">
                          <ShieldCheck size={14} className="text-[#e8c367]" />
                          <span className="font-cinzel font-black text-xs text-[#f5dfa0]">
                            MODO SEM JUIZ
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowNoJudgePanel(false)}
                          className="text-[#a69a86] hover:text-white cursor-pointer"
                        >
                          <X size={13} />
                        </button>
                      </div>

                      {!effectiveNoJudgeMode ? (
                        <div className="space-y-2.5">
                          <p className="text-[11px] text-[#d6cbb7] leading-relaxed">
                            Se ambos os jogadores concordarem, vocês podem jogar esta partida sem
                            juiz ao vivo. A plataforma tira prints automáticos e marca os horários,
                            e ao final o resultado fica salvo para aprovação do Admin/Juiz.
                          </p>
                          <div className="grid grid-cols-2 gap-1.5 text-[10px] font-bold">
                            <div
                              className={`px-2 py-1.5 border flex items-center justify-between ${
                                effectiveP1Agreed
                                  ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
                                  : 'bg-[#17131e] border-[#c8a252]/25 text-[#9c8f7a]'
                              }`}
                            >
                              <span className="truncate">P1: {roomState.p1Name.split(' ')[0]}</span>
                              <span>{effectiveP1Agreed ? '✓' : '…'}</span>
                            </div>
                            <div
                              className={`px-2 py-1.5 border flex items-center justify-between ${
                                effectiveP2Agreed
                                  ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
                                  : 'bg-[#17131e] border-[#c8a252]/25 text-[#9c8f7a]'
                              }`}
                            >
                              <span className="truncate">P2: {roomState.p2Name.split(' ')[0]}</span>
                              <span>{effectiveP2Agreed ? '✓' : '…'}</span>
                            </div>
                          </div>

                          {((authorizedBroadcasterSlot === 'p1' && !effectiveP1Agreed) ||
                            (authorizedBroadcasterSlot === 'p2' && !effectiveP2Agreed)) ? (
                            <button
                              type="button"
                              disabled={noJudgeBusy}
                              onClick={() => void handleAgreeNoJudge()}
                              className="arena-btn w-full py-2 bg-gradient-to-r from-[#b8892b] to-[#dfba5c] hover:from-[#c99834] hover:to-[#ebca6d] text-[#161008] font-cinzel font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <Check size={14} />
                              <span>Concordar em Jogar Sem Juiz</span>
                            </button>
                          ) : (
                            <div className="p-2 bg-amber-950/50 border border-amber-500/40 text-[11px] text-amber-200 text-center font-bold">
                              Você já concordou! Aguardando o adversário aceitar.
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="p-2 bg-emerald-950/50 border border-emerald-500/40 text-[10px] text-emerald-200 flex items-center justify-between">
                            <span className="font-bold">✓ Acordo Ativo (Sem Juiz)</span>
                            <span className="font-mono">
                              {roomState.auditRecord?.screenshots?.length || 0} print(s)
                            </span>
                          </div>

                          {/* Controle de Jogo da MD3 sem Juiz */}
                          <div className="space-y-1.5">
                            {!roomState.defeatedPlayer ? (
                              <button
                                type="button"
                                onClick={() =>
                                  handleDeclarePlayerDefeat(
                                    authorizedBroadcasterSlot === 'p1' ? 1 : 2
                                  )
                                }
                                className="arena-btn w-full py-1.5 px-2.5 bg-[#5e1418] hover:bg-[#7a1b20] border border-red-400/40 text-red-100 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <Flag size={12} />
                                <span>Reconhecer Minha Derrota (Jogo {currentGameNum})</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={handleStartNextGameMd3}
                                className="arena-btn w-full py-1.5 px-2.5 bg-[#1e5c42] hover:bg-[#267353] text-white text-[11px] font-black flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <Play size={12} />
                                <span>Iniciar Próximo Jogo MD3</span>
                              </button>
                            )}
                          </div>

                          {/* Finalizar e Enviar para Aprovação */}
                          <div className="pt-2 border-t border-[#c8a252]/20 space-y-2">
                            <span className="block text-[10px] font-mono uppercase text-[#f0dca0] font-bold">
                              Finalizar Partida p/ Aprovação do Admin/Juiz:
                            </span>

                            {effectiveApprovalStatus === 'pending_approval' ? (
                              <div className="p-2.5 bg-amber-950/60 border border-amber-400/60 text-[11px] text-amber-100 space-y-1">
                                <div className="font-black text-amber-300">
                                  ⏳ Aguardando Aprovação do Admin/Juiz
                                </div>
                                <div>
                                  Placar enviado:{' '}
                                  <b>
                                    {roomState.p1Name.split(' ')[0]} {roomState.p1SubmittedScore?.score1 ?? noJudgeS1} x{' '}
                                    {roomState.p1SubmittedScore?.score2 ?? noJudgeS2} {roomState.p2Name.split(' ')[0]}
                                  </b>
                                </div>
                              </div>
                            ) : (
                              <>
                                <div className="flex items-center justify-between gap-2 bg-[#0b090e] p-2 border border-[#c8a252]/25">
                                  <div className="flex flex-col items-center flex-1">
                                    <span className="text-[9px] text-[#c7b9a2] truncate max-w-[95px]">
                                      {roomState.p1Name}
                                    </span>
                                    <div className="flex items-center gap-1 mt-1">
                                      {[0, 1, 2].map((n) => (
                                        <button
                                          key={n}
                                          type="button"
                                          onClick={() => setNoJudgeS1(n)}
                                          className={`w-6 h-6 text-xs font-mono font-black border cursor-pointer ${
                                            noJudgeS1 === n
                                              ? 'bg-[#d4af37] text-[#140e06] border-[#fff0b8]'
                                              : 'bg-[#191520] text-[#c7b9a2] border-[#c8a252]/30'
                                          }`}
                                        >
                                          {n}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                  <span className="text-xs font-black text-[#d4af37]">X</span>
                                  <div className="flex flex-col items-center flex-1">
                                    <span className="text-[9px] text-[#c7b9a2] truncate max-w-[95px]">
                                      {roomState.p2Name}
                                    </span>
                                    <div className="flex items-center gap-1 mt-1">
                                      {[0, 1, 2].map((n) => (
                                        <button
                                          key={n}
                                          type="button"
                                          onClick={() => setNoJudgeS2(n)}
                                          className={`w-6 h-6 text-xs font-mono font-black border cursor-pointer ${
                                            noJudgeS2 === n
                                              ? 'bg-[#d4af37] text-[#140e06] border-[#fff0b8]'
                                              : 'bg-[#191520] text-[#c7b9a2] border-[#c8a252]/30'
                                          }`}
                                        >
                                          {n}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                </div>

                                {(roomState.p1SubmittedScore || roomState.p2SubmittedScore) && (
                                  <div className="text-[10px] font-mono text-[#c7b9a2] space-y-0.5">
                                    {roomState.p1SubmittedScore && (
                                      <div>
                                        • P1 confirmou: {roomState.p1SubmittedScore.score1} x{' '}
                                        {roomState.p1SubmittedScore.score2}
                                      </div>
                                    )}
                                    {roomState.p2SubmittedScore && (
                                      <div>
                                        • P2 confirmou: {roomState.p2SubmittedScore.score1} x{' '}
                                        {roomState.p2SubmittedScore.score2}
                                      </div>
                                    )}
                                  </div>
                                )}

                                <button
                                  type="button"
                                  disabled={noJudgeBusy}
                                  onClick={() => void handleSubmitNoJudgeScore()}
                                  className="arena-btn w-full py-2 bg-[#1e5c42] hover:bg-[#267353] text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                                >
                                  <CheckCircle2 size={13} />
                                  <span>
                                    Confirmar Placar ({noJudgeS1} x {noJudgeS2}) p/ Aprovação
                                  </span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      )}

                      {noJudgeFeedback && (
                        <div className="p-2 bg-[#1a1524] border border-[#c8a252]/40 text-[10px] text-[#f5dfa0] leading-snug">
                          {noJudgeFeedback}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {canSwitchRoles && (
              <div className="hidden sm:flex items-center bg-[#0d0a12]/92 p-0.5 border border-[#c8a252]/35 text-[10px] font-bold">
                <button
                  onClick={() => setMyRole('spectator')}
                  className={`arena-btn px-2 py-1 flex items-center gap-1 cursor-pointer ${
                    myRole === 'spectator'
                      ? 'bg-[#1e5c42] text-white font-black'
                      : 'text-[#a69a86] hover:text-[#f3ece0]'
                  }`}
                >
                  <Eye size={10} /> Público
                </button>
                {isRealP1 && (
                  <button
                    onClick={() => setMyRole('p1')}
                    className={`arena-btn px-2 py-1 cursor-pointer ${
                      myRole === 'p1'
                        ? 'bg-[#ebe2cf] text-[#1c150c] font-black'
                        : 'text-[#a69a86] hover:text-[#f3ece0]'
                    }`}
                  >
                    P1
                  </button>
                )}
                {isRealP2 && (
                  <button
                    onClick={() => setMyRole('p2')}
                    className={`arena-btn px-2 py-1 cursor-pointer ${
                      myRole === 'p2'
                        ? 'bg-[#2a231c] text-[#f5dfa0] font-black'
                        : 'text-[#a69a86] hover:text-[#f3ece0]'
                    }`}
                  >
                    P2
                  </button>
                )}
                {isJudgeOrAdmin && (
                  <button
                    onClick={() => setMyRole('admin')}
                    className={`arena-btn px-2 py-1 flex items-center gap-1 cursor-pointer ${
                      myRole === 'admin'
                        ? 'bg-gradient-to-r from-[#b8892b] to-[#dfba5c] text-[#161008] font-black'
                        : 'text-[#a69a86] hover:text-[#f3ece0]'
                    }`}
                  >
                    <Tv size={10} /> Juiz
                  </button>
                )}
              </div>
            )}

            {isActiveAdminView && (
              <>
                {!isRecording ? (
                  <button
                    onClick={handleStartRecording}
                    className="arena-btn p-1.5 bg-[#6b1419]/92 hover:bg-[#8f1d24] text-[#fff5f2] font-bold text-[11px] flex items-center gap-1 border border-[#f87171]/45 cursor-pointer"
                    title="Gravar partida (.webm)"
                  >
                    <CircleDot size={12} />
                  </button>
                ) : (
                  <button
                    onClick={handleStopRecording}
                    className="arena-btn px-2 py-1.5 bg-[#b91c1c] text-white font-black text-[10px] flex items-center gap-1 border border-[#fecaca] cursor-pointer"
                  >
                    <Square size={10} className="fill-white" />
                    <span className="font-mono tabular-nums">{formatTimer(recordingSeconds)}</span>
                  </button>
                )}
                {recordedVideoUrl && (
                  <a
                    href={recordedVideoUrl}
                    download={`duelo_${roomState.p1Name}_vs_${roomState.p2Name}_R${match.round}.webm`}
                    className="arena-btn p-1.5 bg-[#1e5c42] hover:bg-[#267353] text-white border border-[#52a872]/50"
                    title="Baixar gravação"
                  >
                    <Download size={12} />
                  </a>
                )}
              </>
            )}

            {/* Compact Log Toggle (Shown ONLY for Public & Players; Judge has permanent docked Grimoire!) */}
            {!isActiveAdminView && (
              <button
                onClick={() => setShowSideDrawer((v) => !v)}
                className={`arena-btn px-2.5 py-1.5 border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                  showSideDrawer
                    ? 'bg-[#2c2214]/95 border-[#e8c367] text-[#f7df99]'
                    : 'bg-[#120f17]/90 hover:bg-[#1e1926] border-[#c8a252]/45 text-[#e8dcc4]'
                }`}
              >
                <History size={12} className="text-[#d4af37]" />
                <span>Log</span>
              </button>
            )}

            {/* Close Arena Button (when in Public/Player mode; Judge also has Close in Grimoire header) */}
            {!isActiveAdminView && (
              <button
                onClick={onClose}
                className="arena-btn p-1.5 bg-[#120f17]/90 hover:bg-[#5c1218] text-[#c7b9a2] hover:text-white border border-[#c8a252]/35 cursor-pointer"
                title="Fechar arena"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </header>

        {/* FLOATING ERROR TOAST */}
        {(cameraError || judgeMicError) && !isPublicSpectator && (
          <div className="absolute top-14 left-1/2 -translate-x-1/2 z-[160] bg-[#2a1909]/95 border border-[#e8c367]/60 px-3.5 py-1.5 text-[11px] text-[#f5dfa0] flex items-center gap-2.5 shadow-2xl">
            <AlertTriangle size={13} className="text-[#e6c062] shrink-0" />
            <span>{judgeMicError || cameraError}</span>
            <button
              onClick={() => {
                setCameraError(null);
                setJudgeMicError(null);
              }}
              className="text-white/80 hover:text-white font-bold cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>
        )}

        {/* HIGH-CONTRAST CENTER MERIDIAN TURN COIN + DICE TRAY + STARTER SEAL */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-[32] flex flex-col items-center gap-2 pointer-events-none">
          {showDicePopover && canControlMatchCounters && (
            <div className="pointer-events-auto bg-[#100d16]/96 backdrop-blur-xl border border-[#d4af37]/75 px-3 py-2 shadow-[0_14px_38px_rgba(0,0,0,0.9)] flex flex-col items-center gap-1.5 animate-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between w-full gap-4">
                <span className="text-[9px] font-cinzel font-black tracking-[0.18em] text-[#f0d27a] flex items-center gap-1">
                  <Dices size={11} /> DADOS
                </span>
                <button
                  onClick={() => setShowDicePopover(false)}
                  className="text-[#9c8f7a] hover:text-white cursor-pointer"
                >
                  <X size={12} />
                </button>
              </div>
              <div className="flex items-center gap-1">
                {([4, 6, 10, 20] as const).map((sides) => (
                  <button
                    key={sides}
                    onClick={() => handleRollSingleDie(sides)}
                    className="arena-btn px-2.5 py-1 bg-[#1f1a27] hover:bg-[#32293e] border border-[#c8a252]/45 text-[#f7f0e2] font-mono font-black text-xs cursor-pointer"
                  >
                    d{sides}
                  </button>
                ))}
              </div>
              <button
                onClick={() => handleRollStarterDiceDuel(20)}
                className="arena-btn w-full py-1 px-2.5 bg-gradient-to-r from-[#b8892b] to-[#e6c062] hover:from-[#c99834] hover:to-[#f0ce75] text-[#161008] font-cinzel font-black text-[10px] tracking-wider flex items-center justify-center gap-1 shadow cursor-pointer"
              >
                <Dices size={11} /> DISPUTAR INÍCIO (D20)
              </button>
            </div>
          )}

          {roomState.awaitingStarterChoice && (
            <div className="pointer-events-auto bg-[#16110a]/96 backdrop-blur-xl border border-[#e6c062]/80 px-3.5 py-2 shadow-[0_12px_34px_rgba(0,0,0,0.9)] flex flex-col items-center gap-1.5 max-w-[260px] text-center">
              <span className="text-[10px] font-cinzel font-bold text-[#f7df99] leading-tight">
                {currentGameNum <= 1
                  ? roomState.game1DiceWinner
                    ? `P${roomState.game1DiceWinner} escolhe quem começa:`
                    : 'Quem começa o Jogo 1?'
                  : roomState.lastGameLoser
                    ? `Jogo ${currentGameNum}: P${roomState.lastGameLoser} escolhe:`
                    : `Quem começa o Jogo ${currentGameNum}?`}
              </span>
              {(canChooseStarterNow || isActiveAdminView) && (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleSelectStartingPlayer(1)}
                    className="arena-btn px-2.5 py-1 bg-[#f0e5d1] hover:bg-white text-[#1c150c] font-cinzel font-black text-[10px] shadow cursor-pointer"
                  >
                    P1 · {roomState.p1Name.split(' ')[0]}
                  </button>
                  <button
                    onClick={() => handleSelectStartingPlayer(2)}
                    className="arena-btn px-2.5 py-1 bg-[#221b14] hover:bg-[#352a1e] border border-[#d4af37] text-[#f5dfa0] font-cinzel font-black text-[10px] shadow cursor-pointer"
                  >
                    P2 · {roomState.p2Name.split(' ')[0]}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* HIGH-CONTRAST CENTRAL TURN MEDALLION — STRICTLY ACTIVE PLAYER (OR JUDGE) ONLY */}
          {canPassTurnNow ? (
            <button
              type="button"
              onClick={handlePassTurn}
              className="pointer-events-auto lor-turn-coin w-[84px] h-[84px] sm:w-[94px] sm:h-[94px] rounded-full flex flex-col items-center justify-center text-center group cursor-pointer"
              title="Passar o seu turno e disparar auras automáticas"
            >
              <Zap
                size={15}
                className="text-[#f7df99] fill-[#f7df99] mb-0.5 drop-shadow-[0_0_8px_rgba(247,223,153,0.9)] group-hover:scale-110 transition-transform"
              />
              <span className="font-cinzel font-black text-[10px] sm:text-[11px] tracking-[0.14em] text-[#fff9e8] leading-none drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                PASSAR
              </span>
              <span className="mt-1 px-2 py-0.5 bg-[#d4af37] text-[#140e06] font-mono font-black text-[9px] leading-none tracking-wider shadow">
                P{roomState.activePlayer}
              </span>
            </button>
          ) : authorizedBroadcasterSlot ? (
            <div
              className="pointer-events-auto lor-turn-coin w-[80px] h-[80px] sm:w-[88px] sm:h-[88px] rounded-full flex flex-col items-center justify-center text-center opacity-75 cursor-not-allowed"
              title={`Apenas P${roomState.activePlayer} pode passar o turno atual`}
            >
              <Lock size={13} className="text-[#c8b896] mb-0.5" />
              <span className="font-cinzel font-black text-[9px] tracking-[0.12em] text-[#d8cbb4] leading-none">
                VEZ DE
              </span>
              <span className="mt-1 px-2 py-0.5 bg-[#2a241b] border border-[#c8a252]/50 text-[#f5dfa0] font-mono font-black text-[9px] leading-none">
                P{roomState.activePlayer}
              </span>
            </div>
          ) : (
            <div className="pointer-events-auto lor-turn-coin w-[78px] h-[78px] sm:w-[86px] sm:h-[86px] rounded-full flex flex-col items-center justify-center text-center">
              <Zap
                size={14}
                className="text-[#f7df99] fill-[#f7df99] mb-0.5 drop-shadow-[0_0_8px_rgba(247,223,153,0.9)]"
              />
              <span className="font-cinzel font-black text-[9px] tracking-[0.14em] text-[#fff9e8] leading-none">
                TURNO
              </span>
              <span className="mt-1 px-2 py-0.5 bg-[#d4af37] text-[#140e06] font-mono font-black text-[9px] leading-none">
                P{roomState.activePlayer}
              </span>
            </div>
          )}

          {roomState.lastDiceRoll && (
            <div className="pointer-events-auto bg-[#0f0c14]/96 backdrop-blur-xl border border-[#e6c062]/75 px-3 py-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.92)] flex items-center gap-2 animate-in zoom-in-95 duration-200">
              <Dices size={13} className="text-[#e8c367] shrink-0" />
              {roomState.lastDiceRoll.mode === 'single' ? (
                <span className="text-[11px] font-mono text-[#e6decb] whitespace-nowrap">
                  <b className="text-[#f0d27a]">D{roomState.lastDiceRoll.sides}</b>:{' '}
                  <b className="text-base text-white tabular-nums">{roomState.lastDiceRoll.value}</b>
                </span>
              ) : (
                <span className="text-[11px] font-mono text-[#e6decb] whitespace-nowrap">
                  <b className="text-[#f0d27a]">D{roomState.lastDiceRoll.sides}</b> P1{' '}
                  <b>{roomState.lastDiceRoll.p1Value}</b> x <b>{roomState.lastDiceRoll.p2Value}</b> P2
                  {roomState.lastDiceRoll.isTie ? (
                    <span className="ml-1.5 text-[#f0d27a] font-black">EMPATE</span>
                  ) : (
                    <span className="ml-1.5 text-[#7fd99f] font-black">
                      P{roomState.lastDiceRoll.winnerSlot} escolhe
                    </span>
                  )}
                </span>
              )}
              {canControlMatchCounters && (
                <button
                  onClick={() => void patchRoom({ lastDiceRoll: null })}
                  className="text-[#9c8f7a] hover:text-white cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          )}
        </div>

        {/* FLOATING CARD SPOTLIGHT ZOOM OVERLAY (CENTER-TOP OF ARENA) */}
        {roomState.spotlightCard && showSpotlightOverlay && (
          <div className="absolute top-14 left-1/2 -translate-x-1/2 z-[155] w-[290px] sm:w-[330px] bg-[#100d15]/96 backdrop-blur-xl border-2 border-[#d4af37] shadow-[0_20px_54px_rgba(0,0,0,0.92)] overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="px-3 py-1.5 bg-gradient-to-r from-[#b8892b] to-[#e6c062] text-[#161008] flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-cinzel font-black text-[10px] tracking-[0.14em]">
                <Sparkles size={12} className="fill-[#161008]" />
                <span>CARTA EM DESTAQUE</span>
              </div>
              <button
                onClick={() => {
                  if (isActiveAdminView) clearSpotlightCard();
                  else setShowSpotlightOverlay(false);
                }}
                className="p-0.5 bg-black/15 hover:bg-black/25 text-[#161008] cursor-pointer"
              >
                <X size={13} />
              </button>
            </div>

            <div className="p-2.5 flex gap-2.5 items-start">
              {roomState.spotlightCard.imageUrl ? (
                <img
                  src={roomState.spotlightCard.imageUrl}
                  alt={roomState.spotlightCard.name}
                  referrerPolicy="no-referrer"
                  className="w-24 sm:w-28 aspect-[704/987] object-cover border border-[#d4af37]/70 shadow-lg shrink-0"
                />
              ) : (
                <div className="w-24 aspect-[704/987] bg-[#1d1822] border border-[#c8a252]/40 flex items-center justify-center text-center p-2 text-xs font-cinzel font-bold text-[#f0dca0] shrink-0">
                  {roomState.spotlightCard.name}
                </div>
              )}

              <div className="flex-1 min-w-0 space-y-1">
                <span className="inline-block text-[9px] font-mono uppercase px-1.5 py-0.5 bg-[#211c26] text-[#e5cfa0] border border-[#c8a252]/40">
                  {roomState.spotlightCard.type} · CT {roomState.spotlightCard.ct}
                </span>
                <h4 className="font-cinzel font-black text-[#f7f0e2] text-sm leading-tight">
                  {roomState.spotlightCard.name}
                </h4>
                {(roomState.spotlightCard.attack !== undefined ||
                  roomState.spotlightCard.defense !== undefined) && (
                  <div className="flex items-center gap-2 text-[11px] font-mono font-bold tabular-nums">
                    <span className="text-[#f59c9c]">ATK {roomState.spotlightCard.attack ?? 0}</span>
                    <span className="text-[#d6c9b4]">DEF {roomState.spotlightCard.defense ?? 0}</span>
                  </div>
                )}
                <p className="text-[11px] text-[#d6cbb8] leading-snug max-h-28 overflow-y-auto pr-1">
                  {roomState.spotlightCard.description || 'Sem descrição adicional.'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* FLOATING BOTTOM-CENTER SANDBOX QUICK-TEST DOCK (STRICTLY P1 / P2) */}
        {sandboxMode && (
          <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 z-[40] flex items-center gap-1 px-2 py-1 bg-[#110e16]/95 border border-[#d4af37]/65 shadow-[0_8px_28px_rgba(0,0,0,0.92)] max-w-[96%] overflow-x-auto">
            <span className="text-[9px] font-cinzel font-black tracking-wider text-[#f0d27a] px-1 flex items-center gap-1 shrink-0">
              <Sparkles size={10} /> TESTE
            </span>
            <button
              type="button"
              onClick={() => applyCounterChange(1, 'p1Life', roomState.p1Life - 5, 'Vida')}
              className="arena-btn px-2 py-0.5 bg-[#5c1218] hover:bg-[#7a1921] border border-[#e0a96d]/40 text-[10px] font-bold text-[#fff2ed] shrink-0 cursor-pointer"
            >
              -5 P1
            </button>
            <button
              type="button"
              onClick={() => applyCounterChange(2, 'p2Life', roomState.p2Life - 5, 'Vida')}
              className="arena-btn px-2 py-0.5 bg-[#5c1218] hover:bg-[#7a1921] border border-[#e0a96d]/40 text-[10px] font-bold text-[#fff2ed] shrink-0 cursor-pointer"
            >
              -5 P2
            </button>
            <button
              type="button"
              onClick={() => applyCounterChange(1, 'p1Life', 4, 'Vida')}
              className="arena-btn px-2 py-0.5 bg-[#3b0b10] hover:bg-[#591118] border border-red-400/60 text-[10px] font-bold text-red-200 shrink-0 cursor-pointer"
            >
              4 HP P1
            </button>
            <button
              type="button"
              onClick={() => applyCounterChange(1, 'p1Life', roomState.p1Life + 5, 'Vida')}
              className="arena-btn px-2 py-0.5 bg-[#143325] hover:bg-[#1b4733] border border-[#52a872]/55 text-[10px] font-bold text-[#c9f7dc] shrink-0 cursor-pointer"
            >
              +5 P1
            </button>
            {roomState.defeatedPlayer ? (
              <button
                type="button"
                onClick={handleUndoDefeat}
                className="arena-btn px-2 py-0.5 bg-[#2a2216] hover:bg-[#3a2f1e] border border-[#d4af37]/60 text-[10px] font-bold text-[#f5dfa0] shrink-0 cursor-pointer"
              >
                Desfazer
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleDeclarePlayerDefeat(roomState.activePlayer)}
                className="arena-btn px-2 py-0.5 bg-[#281217] hover:bg-[#401a22] border border-red-500/50 text-[10px] font-bold text-red-300 shrink-0 cursor-pointer"
              >
                Derrota
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMatchFactions(pickRandomMatchFactions());
                void patchRoom({
                  defeatedPlayer: null,
                  p1Life: 20,
                  p2Life: 20,
                  p1Mana: 12,
                  p2Mana: 12,
                  p1Runes: 0,
                  p2Runes: 0,
                  p1CtReduction: 0,
                  p2CtReduction: 0,
                  p1DeckDamage: 0,
                  p2DeckDamage: 0,
                  p1Insanity: 100,
                  p2Insanity: 100,
                  p1Wins: 0,
                  p2Wins: 0,
                  rounds: 1,
                  turns: 0,
                  activePlayer: 1,
                  lastBroadcastEvent: null
                });
              }}
              className="arena-btn px-2 py-0.5 bg-[#1b1821] hover:bg-[#27222f] border border-[#c8a252]/35 text-[10px] font-bold text-[#d8cbb4] shrink-0 cursor-pointer"
            >
              Reset
            </button>
          </div>
        )}

        {/* COMPACT PUBLIC / PLAYER SLIDE-OVER LOG DRAWER (NARROW, ICON-DRIVEN, NEVER HUGE) */}
        {!isActiveAdminView && !showSideDrawer && (
          <button
            type="button"
            onClick={() => setShowSideDrawer(true)}
            className="arena-btn fixed right-0 top-1/2 -translate-y-1/2 z-[156] py-3.5 px-1.5 bg-[#120f17]/92 hover:bg-[#241c11] border-y border-l border-[#d4af37]/65 text-[#f0d27a] shadow-[-6px_0_24px_rgba(0,0,0,0.75)] flex flex-col items-center gap-1 cursor-pointer"
            title="Abrir Log Compacto"
          >
            <ChevronLeft size={13} />
            <span className="[writing-mode:vertical-rl] rotate-180 text-[9px] font-cinzel font-black tracking-[0.2em]">
              LOG
            </span>
          </button>
        )}

        {!isActiveAdminView && showSideDrawer && (
          <>
            <div
              className="fixed inset-0 z-[160] bg-black/35"
              onClick={() => setShowSideDrawer(false)}
            />
            <aside className="fixed top-0 right-0 bottom-0 z-[165] w-[265px] max-w-[85vw] bg-[#100d15]/96 backdrop-blur-xl border-l-2 border-[#c8a252]/65 shadow-[-14px_0_42px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
              <img
                src={ARENA_TEXTURES.darkMarble}
                alt=""
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none"
              />
              <div className="relative px-3 py-2.5 bg-[#17131d]/95 border-b border-[#c8a252]/40 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-1.5">
                  <History size={13} className="text-[#d4af37]" />
                  <span className="font-cinzel font-black text-[11px] tracking-[0.16em] text-[#f5dfa0]">
                    LOG DO DUELO
                  </span>
                </div>
                <button
                  onClick={() => setShowSideDrawer(false)}
                  className="arena-btn p-1 text-[#b4a792] hover:text-white cursor-pointer"
                >
                  <ChevronRight size={15} />
                </button>
              </div>

              <div className="relative p-2.5 space-y-2.5 flex-1 flex flex-col overflow-hidden">
                {roomState.spotlightCard && (
                  <div className="p-2 bg-[#18141c]/95 border border-[#d4af37]/55 flex gap-2 items-center shrink-0">
                    {roomState.spotlightCard.imageUrl ? (
                      <img
                        src={roomState.spotlightCard.imageUrl}
                        alt={roomState.spotlightCard.name}
                        referrerPolicy="no-referrer"
                        className="w-11 aspect-[704/987] object-cover border border-[#d4af37]/60 shrink-0"
                      />
                    ) : (
                      <div className="w-11 aspect-[704/987] bg-[#231d16] flex items-center justify-center text-[9px] font-bold text-[#f0dca0] shrink-0">
                        LD
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-cinzel font-black text-[#f7f0e2] truncate">
                        {roomState.spotlightCard.name}
                      </div>
                      <div className="text-[9px] font-mono text-[#d8c494]">
                        {roomState.spotlightCard.type} · CT {roomState.spotlightCard.ct}
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex-1 space-y-1 overflow-y-auto custom-scrollbar pr-0.5">
                  {(roomState.actionLogs || []).length === 0 ? (
                    <div className="text-center py-6 text-[10px] font-mono text-[#786e5e]">
                      Aguardando jogadas...
                    </div>
                  ) : (
                    roomState.actionLogs.map((log, i) => renderCompactLogItem(log, i))
                  )}
                </div>
              </div>
            </aside>
          </>
        )}
      </div>

      {/* DEDICATED JUDGE VIEW: PERMANENT NON-OVERLAPPING DOCKED GRIMOIRE BAR */}
      {isActiveAdminView && (
        <aside className="relative w-[330px] xl:w-[368px] h-full shrink-0 bg-[#100d15] border-l-2 border-[#c8a252]/70 shadow-[-12px_0_36px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden z-[30]">
          {/* Textured dark marble surface on the Judge Grimoire platform */}
          <img
            src={ARENA_TEXTURES.darkMarble}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-30 pointer-events-none"
          />

          <div className="relative px-3.5 py-2.5 bg-[#17131d]/95 border-b border-[#c8a252]/45 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Sliders size={14} className="text-[#d4af37] shrink-0" />
              <span className="font-cinzel font-black text-xs tracking-[0.16em] text-[#f5dfa0] truncate">
                GRIMÓRIO DO JUIZ
              </span>
            </div>
            <button
              onClick={onClose}
              className="arena-btn p-1.5 bg-[#120f17]/90 hover:bg-[#5c1218] text-[#c7b9a2] hover:text-white border border-[#c8a252]/35 cursor-pointer shrink-0"
              title="Fechar arena"
            >
              <X size={14} />
            </button>
          </div>

          {renderJudgeGrimoireBody()}
        </aside>
      )}

      {/* MODAL DE AUDITORIA (PRINTS AUTOMÁTICOS & HORÁRIOS) */}
      <MatchAuditViewerModal
        isOpen={showAuditModal}
        onClose={() => setShowAuditModal(false)}
        match={{
          ...match,
          score1: roomState.p1Wins,
          score2: roomState.p2Wins,
          noJudgeMode: effectiveNoJudgeMode,
          approvalStatus: effectiveApprovalStatus,
          auditRecord: roomState.auditRecord
        }}
        canApprove={false}
      />
    </div>
  );
};
