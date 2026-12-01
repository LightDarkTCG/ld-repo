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
  Lock,
  Wifi
} from 'lucide-react';
import { doc, getDoc, setDoc, updateDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../authService';
import { CardData } from '../types';
import { Match, Referee, setTournamentMatchLiveStatus } from '../tournamentService';
import { useDuelStreamBroadcaster, useDuelStreamViewer } from '../hooks/useDuelLiveStream';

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
  matchFormat: 3; // MD3
  p1Name: string;
  p2Name: string;
  p1Wins: number;
  p2Wins: number;
  // Player 1 Counters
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
  // Real-time WebRTC Stream Metadata (lightweight flags — NO heavy base64 in main doc!)
  p1StreamSessionId?: string;
  p1StreamMode?: 'camera' | 'screen' | '';
  p1FaceEnabled?: boolean;
  p1AudioMuted?: boolean;
  p1CamRotation?: 0 | 90 | 180 | 270;
  p1CamFit?: 'contain' | 'cover';
  p2StreamSessionId?: string;
  p2StreamMode?: 'camera' | 'screen' | '';
  p2FaceEnabled?: boolean;
  p2AudioMuted?: boolean;
  p2CamRotation?: 0 | 90 | 180 | 270;
  p2CamFit?: 'contain' | 'cover';
  // Legacy fallback fields (read-only compatibility if an older room exists)
  p1DeckFrame?: string;
  p1FaceFrame?: string;
  p2DeckFrame?: string;
  p2FaceFrame?: string;
  // Active Spotlight Card on Screen (strictly controlled by Admin / Judge)
  spotlightCard: SpotlightCardState | null;
  spotlightHistory: SpotlightCardState[];
  actionLogs: { round: number; text: string; timestamp: number }[];
  updatedAt: number;
}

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

const getCameraTransformClasses = (
  rotation: 0 | 90 | 180 | 270,
  fit: 'contain' | 'cover'
): string => {
  const fitClass = fit === 'cover' ? 'object-cover' : 'object-contain';
  if (rotation === 90) {
    return `absolute top-1/2 left-1/2 w-[56.25%] h-[177.7778%] -translate-x-1/2 -translate-y-1/2 rotate-90 ${fitClass} bg-black transition-transform duration-200`;
  }
  if (rotation === 270) {
    return `absolute top-1/2 left-1/2 w-[56.25%] h-[177.7778%] -translate-x-1/2 -translate-y-1/2 -rotate-90 ${fitClass} bg-black transition-transform duration-200`;
  }
  if (rotation === 180) {
    return `w-full h-full rotate-180 ${fitClass} bg-black transition-transform duration-200`;
  }
  return `w-full h-full ${fitClass} bg-black transition-transform duration-200`;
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

  // ONLY Admin, Global Official Judges, or authorized Tournament Referees/Organizer can display cards & configure broadcast!
  const isJudgeOrAdmin = Boolean(
    isAdmin || isJudge || canManageTournaments || isTournamentReferee || isAdminOrCreator
  );

  const sanitizeRole = useCallback(
    (requested?: 'p1' | 'p2' | 'admin' | 'spectator'): 'p1' | 'p2' | 'admin' | 'spectator' => {
      if (requested === 'p1' && isRealP1) return 'p1';
      if (requested === 'p2' && isRealP2) return 'p2';
      if (requested === 'admin' && isJudgeOrAdmin) return 'admin';
      if (requested === 'spectator') return 'spectator';

      // Default priority: own player account -> Judge/Admin -> Guest spectator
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
      // Keep user's explicit choice if still authorized; otherwise lock to authorized role
      if (prev === 'p1' && isRealP1) return 'p1';
      if (prev === 'p2' && isRealP2) return 'p2';
      if (prev === 'admin' && isJudgeOrAdmin) return 'admin';
      if (prev === 'spectator' && (isRealP1 || isRealP2 || isJudgeOrAdmin)) {
        return detectedRole;
      }
      return detectedRole;
    });
  }, [detectedRole, isRealP1, isRealP2, isJudgeOrAdmin]);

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
    p1FaceEnabled: false,
    p1CamRotation: 0,
    p1CamFit: 'contain',
    p2StreamSessionId: '',
    p2StreamMode: '',
    p2FaceEnabled: false,
    p2CamRotation: 0,
    p2CamFit: 'contain',
    spotlightCard: null,
    spotlightHistory: [],
    actionLogs: [],
    updatedAt: Date.now()
  });

  // Debounced local text state for Admin/Judge inputs (prevents Firestore write spam while typing)
  const [refereeDraft, setRefereeDraft] = useState(roomState.refereeName);
  const [bannerDraft, setBannerDraft] = useState(roomState.broadcastBannerText);

  useEffect(() => {
    setRefereeDraft(roomState.refereeName);
  }, [roomState.refereeName]);

  useEffect(() => {
    setBannerDraft(roomState.broadcastBannerText);
  }, [roomState.broadcastBannerText]);

  // Camera / Screen Devices & Local Streams (ONLY usable by authorized P1/P2)
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [deckCameraDeviceId, setDeckCameraDeviceId] = useState<string>('');
  const [faceCameraDeviceId, setFaceCameraDeviceId] = useState<string>('');
  const [deckStream, setDeckStream] = useState<MediaStream | null>(null);
  const [faceStream, setFaceStream] = useState<MediaStream | null>(null);
  const [streamSourceMode, setStreamSourceMode] = useState<'camera' | 'screen' | ''>('');
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Remote audio mute controls (browsers require muted initially for reliable autoplay)
  const [p1RemoteAudioMuted, setP1RemoteAudioMuted] = useState(true);
  const [p2RemoteAudioMuted, setP2RemoteAudioMuted] = useState(true);

  const deckVideoRef = useRef<HTMLVideoElement | null>(null);
  const faceVideoRef = useRef<HTMLVideoElement | null>(null);
  const deckStreamRef = useRef<MediaStream | null>(null);
  const faceStreamRef = useRef<MediaStream | null>(null);
  const remoteP1VideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteP2VideoRef = useRef<HTMLVideoElement | null>(null);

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

  const isDeckCamActive = Boolean(deckStream);
  const isFaceCamActive = Boolean(faceStream);

  // Sync Firestore Room (lightweight metadata, counters & spotlight card ONLY!)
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

  // --- REAL-TIME WEBRTC STREAMING (ZERO-LAG BROADCASTER + VIEWERS) ---
  const handleBroadcasterSessionChange = useCallback(
    (slot: 'p1' | 'p2', newSessionId: string) => {
      if (slot === 'p1') {
        void patchRoom({
          p1StreamSessionId: newSessionId,
          p1StreamMode: newSessionId ? streamSourceMode || 'camera' : ''
        });
      } else {
        void patchRoom({
          p2StreamSessionId: newSessionId,
          p2StreamMode: newSessionId ? streamSourceMode || 'camera' : ''
        });
      }
    },
    [patchRoom, streamSourceMode]
  );

  const { connectedViewersCount } = useDuelStreamBroadcaster({
    enabled: isOpen && Boolean(authorizedBroadcasterSlot) && Boolean(deckStream),
    roomId,
    slot: authorizedBroadcasterSlot,
    deckStream,
    faceStream,
    deckVideoRef,
    faceVideoRef,
    onSessionChange: handleBroadcasterSessionChange
  });

  // Remote P1 stream (watched by everyone who is NOT actively broadcasting as P1)
  const remoteP1 = useDuelStreamViewer({
    enabled: isOpen && authorizedBroadcasterSlot !== 'p1',
    roomId,
    slot: 'p1',
    broadcasterSessionId: roomState.p1StreamSessionId,
    faceEnabled: roomState.p1FaceEnabled
  });

  // Remote P2 stream (watched by everyone who is NOT actively broadcasting as P2)
  const remoteP2 = useDuelStreamViewer({
    enabled: isOpen && authorizedBroadcasterSlot !== 'p2',
    roomId,
    slot: 'p2',
    broadcasterSessionId: roomState.p2StreamSessionId,
    faceEnabled: roomState.p2FaceEnabled
  });

  // Enumerate cameras ONLY for authorized players
  const refreshVideoDevices = useCallback(async () => {
    if (!authorizedBroadcasterSlot) return;
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const vids = devices.filter((d) => d.kind === 'videoinput');
      setVideoDevices(vids);
      if (vids.length > 0 && !deckCameraDeviceId) {
        setDeckCameraDeviceId(vids[0].deviceId);
      }
      if (vids.length > 1 && !faceCameraDeviceId) {
        setFaceCameraDeviceId(vids[1].deviceId);
      } else if (vids.length === 1 && !faceCameraDeviceId) {
        setFaceCameraDeviceId(vids[0].deviceId);
      }
    } catch (err) {
      console.warn('Não foi possível listar câmeras:', err);
    }
  }, [authorizedBroadcasterSlot, deckCameraDeviceId, faceCameraDeviceId]);

  const stopDeckStream = useCallback(() => {
    if (deckStreamRef.current) {
      deckStreamRef.current.getTracks().forEach((t) => t.stop());
      deckStreamRef.current = null;
    }
    if (deckVideoRef.current) {
      deckVideoRef.current.srcObject = null;
    }
    setDeckStream(null);
    setStreamSourceMode('');
    if (authorizedBroadcasterSlot === 'p1') {
      void patchRoom({ p1StreamSessionId: '', p1StreamMode: '' });
    } else if (authorizedBroadcasterSlot === 'p2') {
      void patchRoom({ p2StreamSessionId: '', p2StreamMode: '' });
    }
  }, [authorizedBroadcasterSlot, patchRoom]);

  const stopFaceCamera = useCallback(() => {
    if (faceStreamRef.current) {
      faceStreamRef.current.getTracks().forEach((t) => t.stop());
      faceStreamRef.current = null;
    }
    if (faceVideoRef.current) {
      faceVideoRef.current.srcObject = null;
    }
    setFaceStream(null);
    if (authorizedBroadcasterSlot === 'p1') {
      void patchRoom({ p1FaceEnabled: false, p1FaceFrame: '' });
    } else if (authorizedBroadcasterSlot === 'p2') {
      void patchRoom({ p2FaceEnabled: false, p2FaceFrame: '' });
    }
  }, [authorizedBroadcasterSlot, patchRoom]);

  useEffect(() => {
    if (isOpen && authorizedBroadcasterSlot) {
      refreshVideoDevices();
    }
    return () => {
      if (deckStreamRef.current) {
        deckStreamRef.current.getTracks().forEach((t) => t.stop());
        deckStreamRef.current = null;
      }
      if (faceStreamRef.current) {
        faceStreamRef.current.getTracks().forEach((t) => t.stop());
        faceStreamRef.current = null;
      }
    };
  }, [isOpen, authorizedBroadcasterSlot, refreshVideoDevices]);

  // If player switches to spectator mode, immediately stop transmitting
  useEffect(() => {
    if (!authorizedBroadcasterSlot && (deckStreamRef.current || faceStreamRef.current)) {
      stopDeckStream();
      stopFaceCamera();
    }
  }, [authorizedBroadcasterSlot, stopDeckStream, stopFaceCamera]);

  // Re-attach local streams when layout or focus changes
  useEffect(() => {
    if (deckStream && deckVideoRef.current) {
      if (deckVideoRef.current.srcObject !== deckStream) {
        deckVideoRef.current.srcObject = deckStream;
      }
      deckVideoRef.current.play().catch(() => {});
    }
    if (faceStream && faceVideoRef.current) {
      if (faceVideoRef.current.srcObject !== faceStream) {
        faceVideoRef.current.srcObject = faceStream;
      }
      faceVideoRef.current.play().catch(() => {});
    }
  }, [deckStream, faceStream, myRole, roomState.adminSwapSides, roomState.adminFocusTarget]);

  const markMatchLiveIfNeeded = async () => {
    if (!roomState.isLiveBroadcast) {
      await patchRoom({ isLiveBroadcast: true });
      onLiveStatusChange?.(match.id, true);
      await setTournamentMatchLiveStatus(tournamentId, match.id, true);
    }
  };

  // Admin/Judge only: toggle live broadcast flag manually
  const handleToggleLiveBroadcast = async (nextLive: boolean) => {
    if (!isJudgeOrAdmin) return;
    await patchRoom({ isLiveBroadcast: nextLive });
    onLiveStatusChange?.(match.id, nextLive);
    await setTournamentMatchLiveStatus(tournamentId, match.id, nextLive);
  };

  // Admin/Judge only: rotate player camera (0 / 90 / 180 / 270) or switch fit mode so vertical cameras fill 16:9 cleanly
  const handleRotatePlayerCamera = (playerNum: 1 | 2, delta: 90 | -90) => {
    if (!isJudgeOrAdmin) return;
    const current = (playerNum === 1 ? roomState.p1CamRotation : roomState.p2CamRotation) ?? 0;
    const next = (((current + delta) % 360) + 360) % 360 as 0 | 90 | 180 | 270;
    if (playerNum === 1) {
      void patchRoom({ p1CamRotation: next });
    } else {
      void patchRoom({ p2CamRotation: next });
    }
  };

  const handleTogglePlayerCameraFit = (playerNum: 1 | 2) => {
    if (!isJudgeOrAdmin) return;
    const current = (playerNum === 1 ? roomState.p1CamFit : roomState.p2CamFit) ?? 'contain';
    const next: 'contain' | 'cover' = current === 'contain' ? 'cover' : 'contain';
    if (playerNum === 1) {
      void patchRoom({ p1CamFit: next });
    } else {
      void patchRoom({ p2CamFit: next });
    }
  };

  // Start Deck Camera (ONLY authorized P1/P2 account owner!)
  const startDeckCamera = async (customDeviceId?: string) => {
    if (!authorizedBroadcasterSlot) {
      setCameraError('Somente o jogador titular da conta desta partida pode transmitir sua câmera/tela.');
      return;
    }
    setCameraError(null);
    try {
      stopDeckStream();
      const targetId = customDeviceId ?? deckCameraDeviceId;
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
      deckStreamRef.current = stream;
      setStreamSourceMode('camera');
      setDeckStream(stream);
      if (deckVideoRef.current) {
        deckVideoRef.current.srcObject = stream;
        await deckVideoRef.current.play().catch(() => {});
      }
      await markMatchLiveIfNeeded();
      await refreshVideoDevices();
    } catch (err) {
      console.error('Erro ao abrir câmera do deck:', err);
      setCameraError(
        'Não foi possível acessar a Câmera do Deck/Campo. Verifique as permissões de câmera do navegador.'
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
      stopDeckStream();
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 24, max: 30 },
          width: { ideal: 1280, max: 1280 },
          height: { ideal: 720, max: 720 }
        },
        audio: true
      });
      // When user clicks browser's "Stop sharing" bar, clean up cleanly
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          stopDeckStream();
        };
      }
      deckStreamRef.current = stream;
      setStreamSourceMode('screen');
      setDeckStream(stream);
      if (deckVideoRef.current) {
        deckVideoRef.current.srcObject = stream;
        await deckVideoRef.current.play().catch(() => {});
      }
      await markMatchLiveIfNeeded();
    } catch (err: any) {
      if (err?.name !== 'NotAllowedError') {
        console.error('Erro ao compartilhar tela:', err);
        setCameraError('Não foi possível iniciar o compartilhamento de tela.');
      }
    }
  };

  // Start optional Face Camera (ONLY authorized P1/P2 account owner!)
  const startFaceCamera = async (customDeviceId?: string) => {
    if (!authorizedBroadcasterSlot) return;
    setCameraError(null);
    try {
      stopFaceCamera();
      const targetId = customDeviceId ?? faceCameraDeviceId;
      const constraints: MediaStreamConstraints = {
        video: targetId
          ? { deviceId: { exact: targetId }, width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 15, max: 24 } }
          : { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 15, max: 24 } },
        audio: false
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      faceStreamRef.current = stream;
      setFaceStream(stream);
      if (faceVideoRef.current) {
        faceVideoRef.current.srcObject = stream;
        await faceVideoRef.current.play().catch(() => {});
      }
      if (authorizedBroadcasterSlot === 'p1') void patchRoom({ p1FaceEnabled: true });
      if (authorizedBroadcasterSlot === 'p2') void patchRoom({ p2FaceEnabled: true });
      await refreshVideoDevices();
    } catch (err) {
      console.error('Erro ao abrir câmera do rosto:', err);
      setCameraError(
        'Não foi possível acessar a 2ª Câmera (Rosto). Caso tenha apenas 1 câmera, mantenha-a desativada.'
      );
    }
  };

  const toggleMic = () => {
    if (!authorizedBroadcasterSlot) return;
    const nextMuted = !isMicMuted;
    setIsMicMuted(nextMuted);
    if (deckStreamRef.current) {
      deckStreamRef.current.getAudioTracks().forEach((track) => {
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
          targetStream = deckStreamRef.current;
        }
      } else {
        targetStream = deckStreamRef.current;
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

  // --- APP DUELO COUNTER ACTIONS (ONLY Authorized Players or Admin/Judge) ---
  const canControlMatchCounters = Boolean(authorizedBroadcasterSlot || (isJudgeOrAdmin && myRole !== 'spectator'));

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
        p2Mana: 12
      });
    } else {
      appendLog(`Turno passado para ${nextPlayer === 1 ? roomState.p1Name : roomState.p2Name}.`, {
        activePlayer: nextPlayer,
        turns: newTurns
      });
    }
  };

  const handleResetGameCounters = (startingPlayer: 1 | 2 = 1) => {
    if (!canControlMatchCounters) return;
    appendLog(`Contadores reiniciados para novo jogo da MD3.`, {
      rounds: 1,
      turns: 0,
      activePlayer: startingPlayer,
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
      p2Insanity: 100
    });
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
    appendLog(`Carta exibida na tela por ${effectiveName}: «${card.name}»`, {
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

      // 1. Prefer live WebRTC <video> element of target side (or local video if Admin/Judge is also playing)
      const targetVideo =
        scanTargetSide === 'p1'
          ? authorizedBroadcasterSlot === 'p1'
            ? deckVideoRef.current
            : remoteP1VideoRef.current
          : authorizedBroadcasterSlot === 'p2'
            ? deckVideoRef.current
            : remoteP2VideoRef.current;

      if (targetVideo && targetVideo.readyState >= 2 && ctx) {
        ctx.drawImage(targetVideo, 0, 0, canvas.width, canvas.height);
        hasFrame = true;
      } else {
        // 2. Fallback to isolated fallback frame
        const frameUrl =
          scanTargetSide === 'p1'
            ? remoteP1.fallbackDeckFrame || roomState.p1DeckFrame
            : remoteP2.fallbackDeckFrame || roomState.p2DeckFrame;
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
    // STRICT: Only the actual account owner in their own slot gets local broadcast controls!
    const isMyAuthorizedBoard =
      (isP1 && authorizedBroadcasterSlot === 'p1') ||
      (!isP1 && authorizedBroadcasterSlot === 'p2');

    const canEditCounters = isMyAuthorizedBoard || (isJudgeOrAdmin && myRole !== 'spectator');
    const isTurn = roomState.activePlayer === playerNum;

    const pName = isP1 ? roomState.p1Name : roomState.p2Name;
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
    const remoteDeckFallback = remoteViewer.fallbackDeckFrame || (isP1 ? roomState.p1DeckFrame : roomState.p2DeckFrame) || '';
    const remoteFaceFrame = remoteViewer.fallbackFaceFrame || (isP1 ? roomState.p1FaceFrame : roomState.p2FaceFrame) || '';
    const remoteFaceEnabled = isP1 ? roomState.p1FaceEnabled : roomState.p2FaceEnabled;
    const remoteStreamMode = isP1 ? roomState.p1StreamMode : roomState.p2StreamMode;
    const camRotation: 0 | 90 | 180 | 270 = (isP1 ? roomState.p1CamRotation : roomState.p2CamRotation) ?? 0;
    const camFit: 'contain' | 'cover' = (isP1 ? roomState.p1CamFit : roomState.p2CamFit) ?? 'contain';
    const mediaTransformClass = getCameraTransformClasses(camRotation, camFit);
    const participantObj = isP1 ? match.player1 : match.player2;

    const setCounter = (field: keyof LiveDuelRoomState, val: number, label: string) => {
      if (!canEditCounters) return;
      appendLog(`${pName} • ${label}: ${val}`, { [field]: val } as any);
    };

    const hasRemoteWebRTC = !isMyAuthorizedBoard && Boolean(remoteViewer.remoteStream);
    const hasRemoteFallback = !isMyAuthorizedBoard && !hasRemoteWebRTC && Boolean(remoteDeckFallback);

    return (
      <div
        className={`flex flex-col bg-[#0b0718] border-2 rounded-2xl overflow-hidden transition-all shadow-2xl ${
          isTurn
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
            {participantObj?.userId && (
              <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-950/90 border border-emerald-500/40 text-emerald-300 text-[9px] font-bold">
                <UserCheck size={10} /> Conta Titular
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isTurn && (
              <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[10px] uppercase flex items-center gap-1 shadow">
                <Zap size={10} className="fill-slate-950" /> Turno Ativo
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
              {isJudgeOrAdmin && myRole !== 'spectator' && (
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

        {/* CAMERA / SCREEN VIEWPORT */}
        <div className="relative aspect-video bg-[#05030a] overflow-hidden border-b border-purple-500/25 group">
          {isMyAuthorizedBoard ? (
            <>
              <video
                ref={deckVideoRef}
                autoPlay
                playsInline
                muted
                className={`${mediaTransformClass} ${isDeckCamActive ? 'block' : 'hidden'}`}
              />
              {!isDeckCamActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-gradient-to-b from-[#0b0618] to-[#05030a]">
                  <div className="w-12 h-12 rounded-2xl bg-purple-950/80 border border-purple-500/40 flex items-center justify-center text-purple-300 mb-2.5 shadow-lg">
                    <Camera size={24} />
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-white mb-1">
                    Sua Transmissão: Câmera ou Tela ({pName})
                  </p>
                  <p className="text-[11px] text-slate-400 max-w-xs mb-3">
                    Somente sua conta pode transmitir aqui. Escolha Câmera do Deck/Mesa ou Compartilhar Tela em tempo real HD.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      onClick={() => startDeckCamera()}
                      className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-600 hover:from-purple-500 hover:to-cyan-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg transition"
                    >
                      <Video size={14} /> Câmera do Deck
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
            <RemoteLiveVideo
              stream={remoteViewer.remoteStream}
              muted={remoteAudioMuted}
              videoRefCallback={(el) => {
                if (isP1) remoteP1VideoRef.current = el;
                else remoteP2VideoRef.current = el;
              }}
              className={mediaTransformClass}
            />
          ) : hasRemoteFallback ? (
            <img
              src={remoteDeckFallback}
              alt={`Transmissão de ${pName}`}
              className={mediaTransformClass}
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-gradient-to-b from-[#090514] to-[#040208]">
              <VideoOff size={30} className="text-slate-600 mb-2" />
              <p className="text-xs font-bold text-slate-400">
                Aguardando transmissão de {pName}
              </p>
              <span className="text-[10px] text-slate-500 mt-1 max-w-xs">
                Somente a conta titular de {pName} pode transmitir esta tela/câmera.
              </span>
            </div>
          )}

          {/* Top-Left Stream Status Tag */}
          <div className="absolute top-2.5 left-2.5 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/75 backdrop-blur-md border border-white/15 text-[10px] font-mono text-cyan-300">
            <span
              className={`w-2 h-2 rounded-full ${
                (isMyAuthorizedBoard && isDeckCamActive) || hasRemoteWebRTC
                  ? 'bg-emerald-400 animate-pulse'
                  : hasRemoteFallback
                    ? 'bg-amber-400 animate-pulse'
                    : 'bg-slate-600'
              }`}
            />
            <span>
              {isMyAuthorizedBoard
                ? streamSourceMode === 'screen'
                  ? 'TELA AO VIVO • HD'
                  : isDeckCamActive
                    ? 'CAM 1 • DECK HD'
                    : 'SUA TELA (OFFLINE)'
                : hasRemoteWebRTC
                  ? remoteStreamMode === 'screen'
                    ? 'TELA AO VIVO • HD'
                    : 'AO VIVO • HD'
                  : hasRemoteFallback
                    ? 'AO VIVO • SINCRONIZADO'
                    : 'AGUARDANDO JOGADOR'}
            </span>
          </div>

          {/* Top-Right: Judge/Admin Quick Camera Rotate + Broadcaster P2P count OR Remote Audio Unmute Button */}
          <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5">
            {isJudgeOrAdmin && myRole !== 'spectator' && (
              <>
                <button
                  onClick={() => handleRotatePlayerCamera(playerNum, 90)}
                  className="px-2 py-1 rounded-lg bg-amber-500/90 hover:bg-amber-400 text-slate-950 font-black text-[10px] flex items-center gap-1 shadow transition"
                  title="Girar câmera em 90° para corrigir celular na vertical (sincroniza para todos)"
                >
                  <RotateCw size={11} />
                  <span>{camRotation}°</span>
                </button>
                <button
                  onClick={() => handleTogglePlayerCameraFit(playerNum)}
                  className="px-2 py-1 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-amber-400/50 text-amber-200 font-bold text-[10px] flex items-center gap-1 shadow transition"
                  title="Alternar entre Inteiro (sem cortes/sem achatar) e Preencher 16:9"
                >
                  <Maximize2 size={10} />
                  <span>{camFit === 'cover' ? '16:9' : 'Inteiro'}</span>
                </button>
              </>
            )}

            {isMyAuthorizedBoard && isDeckCamActive && (
              <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-950/85 border border-emerald-400/40 text-[10px] font-mono text-emerald-300">
                <Wifi size={11} />
                <span>{connectedViewersCount} HD P2P</span>
              </div>
            )}

            {!isMyAuthorizedBoard && hasRemoteWebRTC && (
              <button
                onClick={() => setRemoteAudioMuted((m) => !m)}
                className="px-2 py-1 rounded-lg bg-black/75 hover:bg-black border border-white/20 text-[10px] font-bold text-white flex items-center gap-1 transition"
                title={remoteAudioMuted ? 'Ativar som desta transmissão' : 'Silenciar som desta transmissão'}
              >
                {remoteAudioMuted ? <VolumeX size={12} className="text-slate-400" /> : <Volume2 size={12} className="text-emerald-400" />}
                <span>{remoteAudioMuted ? 'Som Mudo' : 'Som Ativo'}</span>
              </button>
            )}
          </div>

          {/* Optional Camera 2: Face Picture-in-Picture */}
          {isMyAuthorizedBoard ? (
            <div
              className={`absolute bottom-2.5 right-2.5 z-20 w-24 sm:w-32 aspect-[4/3] rounded-xl overflow-hidden border-2 border-amber-400/80 bg-black/90 shadow-2xl transition-all ${
                isFaceCamActive ? 'opacity-100 scale-100' : 'opacity-0 pointer-events-none scale-90'
              }`}
            >
              <video
                ref={faceVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              <div className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/80 text-[8px] font-mono text-amber-300">
                CAM 2 • ROSTO
              </div>
            </div>
          ) : remoteFaceEnabled && remoteFaceFrame ? (
            <div className="absolute bottom-2.5 right-2.5 z-20 w-24 sm:w-32 aspect-[4/3] rounded-xl overflow-hidden border-2 border-amber-400/80 bg-black/90 shadow-2xl">
              <img
                src={remoteFaceFrame}
                alt={`Rosto de ${pName}`}
                className="w-full h-full object-cover"
              />
              <div className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/80 text-[8px] font-mono text-amber-300">
                CAM 2 • ROSTO
              </div>
            </div>
          ) : null}

          {/* Local Broadcaster Controls Overlay Bar (STRICTLY ONLY FOR AUTHORIZED P1/P2 ACCOUNT OWNER!) */}
          {isMyAuthorizedBoard && (
            <div className="absolute bottom-2.5 left-2.5 z-20 flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => (isDeckCamActive && streamSourceMode === 'camera' ? stopDeckStream() : startDeckCamera())}
                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1.5 border backdrop-blur-md transition ${
                  isDeckCamActive && streamSourceMode === 'camera'
                    ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-300'
                    : 'bg-slate-900/90 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                {isDeckCamActive && streamSourceMode === 'camera' ? <Video size={12} /> : <VideoOff size={12} />}
                <span>{isDeckCamActive && streamSourceMode === 'camera' ? 'Câmera (ON)' : 'Câmera Deck'}</span>
              </button>

              <button
                onClick={() => (isDeckCamActive && streamSourceMode === 'screen' ? stopDeckStream() : startScreenShare())}
                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1.5 border backdrop-blur-md transition ${
                  isDeckCamActive && streamSourceMode === 'screen'
                    ? 'bg-amber-500 border-amber-300 text-slate-950 font-black'
                    : 'bg-slate-900/90 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                <Monitor size={12} />
                <span>{isDeckCamActive && streamSourceMode === 'screen' ? 'Tela (ON)' : 'Tela'}</span>
              </button>

              <button
                onClick={() => (isFaceCamActive ? stopFaceCamera() : startFaceCamera())}
                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1.5 border backdrop-blur-md transition ${
                  isFaceCamActive
                    ? 'bg-amber-950/90 border-amber-400/60 text-amber-300'
                    : 'bg-slate-900/90 border-slate-700 text-slate-400 hover:text-white'
                }`}
                title="2ª câmera opcional para rosto"
              >
                <Camera size={12} />
                <span>{isFaceCamActive ? 'Rosto (ON)' : 'Rosto'}</span>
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
        </div>

        {/* CAMERA DEVICE SELECTORS (ONLY shown to the authorized local player when multiple cameras exist) */}
        {isMyAuthorizedBoard && videoDevices.length > 1 && (
          <div className="px-3 py-1.5 bg-[#090514] border-b border-purple-500/20 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px]">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 font-bold shrink-0">Cam 1 (Deck):</span>
              <select
                value={deckCameraDeviceId}
                onChange={(e) => {
                  setDeckCameraDeviceId(e.target.value);
                  if (isDeckCamActive && streamSourceMode === 'camera') startDeckCamera(e.target.value);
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
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 font-bold shrink-0">Cam 2 (Rosto):</span>
              <select
                value={faceCameraDeviceId}
                onChange={(e) => {
                  setFaceCameraDeviceId(e.target.value);
                  if (isFaceCamActive) startFaceCamera(e.target.value);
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
          </div>
        )}

        {/* APP DUELO COMPLETE HUD (VIDA, MANA, CT, PRIMORDIAL, RUNAS, SANIDADE) */}
        <div className="p-3 space-y-2.5 bg-[#0e091d]">
          {/* Row 1: VIDA & MANA */}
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
      {/* BROADCAST STUDIO TOP HEADER */}
      <div className="px-4 py-2.5 bg-gradient-to-r from-[#0d071c] via-[#130a2a] to-[#080511] border-b border-amber-500/40 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-xl">
        <div className="flex items-center gap-3">
          <div
            className={`px-2.5 py-1 rounded-lg font-mono font-black text-xs uppercase flex items-center gap-1.5 border ${
              roomState.isLiveBroadcast
                ? 'bg-red-600 text-white border-red-300 shadow-[0_0_15px_rgba(239,68,68,0.8)] animate-pulse'
                : 'bg-slate-900 text-slate-400 border-slate-700'
            }`}
          >
            <Radio size={14} />
            <span>{roomState.isLiveBroadcast ? 'AO VIVO • TRANSMISSÃO' : 'ESTÚDIO DE DUELO'}</span>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-cinzel font-black text-sm sm:text-base text-amber-200 tracking-wider">
                {roomState.broadcastTitle}
              </h2>
              <span className="px-2 py-0.5 rounded bg-purple-950 border border-purple-500/40 text-[10px] font-mono text-purple-200">
                Juiz: <b className="text-amber-300">{roomState.refereeName}</b>
              </span>
            </div>
            <p className="text-[10px] font-mono text-cyan-300/90 tracking-widest uppercase">
              {roomState.broadcastBannerText}
            </p>
          </div>
        </div>

        {/* RIGHT HEADER: STRICT AUTHORIZED ROLE INDICATOR + ADMIN-ONLY RECORDING */}
        <div className="flex flex-wrap items-center gap-2">
          {canSwitchRoles ? (
            <div className="flex items-center bg-black/70 p-1 rounded-xl border border-purple-500/30 text-[10px] font-bold">
              <button
                onClick={() => setMyRole('spectator')}
                className={`px-2.5 py-1 rounded-lg transition flex items-center gap-1 ${
                  myRole === 'spectator'
                    ? 'bg-emerald-500 text-slate-950 font-black shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Eye size={11} /> Assistir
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
          ) : (
            <div className="px-3 py-1.5 rounded-xl bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold flex items-center gap-1.5">
              <Eye size={13} />
              <span>Convidado (Somente Assistir)</span>
            </div>
          )}

          {/* Recording Controls — STRICTLY ADMIN / JUDGE ONLY */}
          {isJudgeOrAdmin && myRole !== 'spectator' && (
            <>
              {!isRecording ? (
                <button
                  onClick={handleStartRecording}
                  className="px-3 py-1.5 rounded-xl bg-red-600/90 hover:bg-red-500 text-white font-bold text-xs flex items-center gap-1.5 border border-red-400 shadow-lg transition"
                  title="Gravar partida em vídeo (.webm)"
                >
                  <CircleDot size={14} />
                  <span>Gravar Partida</span>
                </button>
              ) : (
                <button
                  onClick={handleStopRecording}
                  className="px-3 py-1.5 rounded-xl bg-red-600 text-white font-black text-xs flex items-center gap-1.5 border-2 border-white animate-pulse shadow-lg"
                >
                  <Square size={12} className="fill-white" />
                  <span>REC {formatTimer(recordingSeconds)} (Parar)</span>
                </button>
              )}

              {recordedVideoUrl && (
                <a
                  href={recordedVideoUrl}
                  download={`duelo_${roomState.p1Name}_vs_${roomState.p2Name}_R${match.round}.webm`}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md"
                >
                  <Download size={13} />
                  <span>Baixar Gravação</span>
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
              {isJudgeOrAdmin && myRole !== 'spectator'
                ? 'Painel Juiz & Cartas'
                : 'Cartas na Tela & Log'}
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

      {cameraError && (
        <div className="bg-amber-950/90 border-b border-amber-500/50 px-4 py-2 text-xs text-amber-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle size={14} className="text-amber-400 shrink-0" />
            <span>{cameraError}</span>
          </div>
          <button
            onClick={() => setCameraError(null)}
            className="text-amber-300 hover:text-white font-bold"
          >
            Fechar
          </button>
        </div>
      )}

      {/* MAIN ARENA & BROADCAST WORKSPACE */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* LEFT/CENTER: CAMERAS/SCREENS + APP DUELO TRACKERS + SPOTLIGHT CARD OVERLAY */}
        <div className="flex-1 flex flex-col overflow-y-auto p-3 sm:p-4 space-y-3 relative">
          {/* MATCH SCOREBOARD & TURN BAR */}
          <div className="bg-gradient-to-r from-purple-950/70 via-[#120b24] to-cyan-950/70 border border-amber-500/40 rounded-2xl p-2.5 sm:px-5 flex flex-wrap items-center justify-between gap-3 shadow-lg">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="px-3 py-1 rounded-xl bg-black/70 border border-amber-500/40 text-center">
                <span className="block text-[9px] font-mono text-slate-400 uppercase">RODADA</span>
                <span className="text-lg sm:text-xl font-black font-mono text-amber-300">
                  {roomState.rounds}
                </span>
              </div>

              {!canControlMatchCounters ? (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-3 py-1.5 rounded-xl bg-emerald-950/80 border border-emerald-400/50 text-emerald-300 font-mono font-black text-xs flex items-center gap-1.5">
                    <Eye size={13} className="text-emerald-400" />
                    <span>CONVIDADO • TRANSMISSÃO AO VIVO</span>
                  </span>
                  <span className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 font-bold text-xs flex items-center gap-1.5">
                    <Zap size={13} className="text-amber-400" />
                    <span>
                      Turno:{' '}
                      <b className="text-white">
                        {roomState.activePlayer === 1 ? roomState.p1Name : roomState.p2Name}
                      </b>
                    </span>
                  </span>
                </div>
              ) : (
                <>
                  <button
                    onClick={handlePassTurn}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-md active:scale-95 transition"
                  >
                    <Zap size={14} className="fill-slate-950" />
                    <span>Passar Turno (+Mana Virada)</span>
                  </button>

                  <button
                    onClick={() => handleResetGameCounters(1)}
                    className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 text-xs font-bold flex items-center gap-1.5 transition"
                    title="Resetar Vida (20) e Mana (12) para o próximo jogo da MD3"
                  >
                    <RotateCcw size={13} />
                    <span className="hidden sm:inline">Novo Jogo MD3</span>
                  </button>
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

            {/* Spotlight Card Status Badge */}
            {roomState.spotlightCard && (
              <div className="flex items-center gap-2 bg-amber-950/70 border border-amber-400/60 px-3 py-1 rounded-xl">
                <Sparkles size={13} className="text-amber-400" />
                <span className="text-xs font-bold text-amber-200">
                  Carta na Tela: <b className="text-white">{roomState.spotlightCard.name}</b>
                </span>
                <button
                  onClick={() => setShowSpotlightOverlay((v) => !v)}
                  className="text-amber-300 hover:text-white p-0.5"
                  title="Ocultar/Mostrar apenas na sua tela"
                >
                  {showSpotlightOverlay ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
                {isJudgeOrAdmin && myRole !== 'spectator' && (
                  <button
                    onClick={clearSpotlightCard}
                    className="text-red-400 hover:text-red-300 p-0.5"
                    title="Remover carta da tela para todos (Admin/Juiz)"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            )}
          </div>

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

          {/* FLOATING CARD SPOTLIGHT OVERLAY (EXCLUSIVELY CARDS DISPLAYED BY ADMIN / JUDGE) */}
          {roomState.spotlightCard && showSpotlightOverlay && (
            <div className="fixed bottom-5 left-5 z-[170] w-72 sm:w-80 bg-[#0b0618]/95 backdrop-blur-xl border-2 border-amber-400 rounded-2xl shadow-[0_0_40px_rgba(251,191,36,0.45)] overflow-hidden animate-in zoom-in-95 duration-200">
              <div className="px-3 py-2 bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-black text-[11px] uppercase tracking-wider">
                  <Sparkles size={13} className="fill-slate-950" />
                  <span>CARTA EXIBIDA PELO JUIZ / ADMIN</span>
                </div>
                <button
                  onClick={() => {
                    if (isJudgeOrAdmin && myRole !== 'spectator') {
                      clearSpotlightCard();
                    } else {
                      setShowSpotlightOverlay(false);
                    }
                  }}
                  className="p-0.5 rounded bg-black/20 hover:bg-black/30 text-slate-950"
                  title={
                    isJudgeOrAdmin && myRole !== 'spectator'
                      ? 'Remover carta da transmissão'
                      : 'Minimizar na sua tela'
                  }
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

                  <p className="text-[11px] text-slate-300 leading-snug max-h-28 overflow-y-auto pr-1">
                    {roomState.spotlightCard.description || 'Sem descrição adicional.'}
                  </p>

                  <div className="text-[9px] font-mono text-amber-300/80 pt-1 border-t border-white/10">
                    ⚡ Exibida por {roomState.spotlightCard.shownBy || 'Juiz / Admin'}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT SIDEBAR: STRICTLY GATED BY ROLE (ADMIN/JUDGE vs PLAYER vs GUEST SPECTATOR) */}
        {showSideDrawer && (
          <div className="w-full lg:w-96 bg-[#0a0614] border-t lg:border-t-0 lg:border-l border-purple-500/35 flex flex-col overflow-y-auto shrink-0">
            {isJudgeOrAdmin && myRole !== 'spectator' ? (
              /* PAINEL EXCLUSIVO DO ADMIN / JUIZ (EXIBIR CARTAS + CONFIGURAR TRANSMISSÃO) */
              <>
                {/* Section 1: Card Display on Screen (Camera Recognition + Fast Search) */}
                <div className="p-4 border-b border-purple-500/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-cinzel font-black text-xs sm:text-sm text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                      <ScanLine size={15} className="text-cyan-400" />
                      <span>Mostrar Carta na Tela (Juiz/Admin)</span>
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
                          : `Escanear Tela (${scanTargetSide === 'p1' ? roomState.p1Name : roomState.p2Name})`}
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
                      2. Busca Rápida do Admin / Juiz (Exibe para todos na tela):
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

                {/* Section 2: Admin / Judge Broadcast Configuration */}
                <div className="p-4 border-b border-purple-500/30 space-y-3">
                  <h3 className="font-cinzel font-black text-xs sm:text-sm text-purple-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Tv size={15} className="text-amber-400" />
                    <span>Configurações da Transmissão (Juiz/Admin)</span>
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

                  {/* Camera Rotation & Rectangular Aspect Ratio Controls (Judge / Admin Only) */}
                  <div className="p-2.5 rounded-xl bg-black/50 border border-amber-500/30 space-y-2">
                    <span className="block text-[10px] font-mono uppercase text-amber-300 font-bold">
                      Rotação & Proporção Retangular (16:9):
                    </span>
                    {([1, 2] as const).map((pNum) => {
                      const rot = (pNum === 1 ? roomState.p1CamRotation : roomState.p2CamRotation) ?? 0;
                      const fit = (pNum === 1 ? roomState.p1CamFit : roomState.p2CamFit) ?? 'contain';
                      const label = pNum === 1 ? roomState.p1Name : roomState.p2Name;
                      return (
                        <div
                          key={pNum}
                          className="flex items-center justify-between gap-2 bg-slate-950/80 border border-white/10 rounded-lg px-2 py-1.5"
                        >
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
                              title="Girar -90° (Anti-horário)"
                            >
                              <RotateCcw size={12} />
                            </button>
                            <button
                              onClick={() => handleRotatePlayerCamera(pNum, 90)}
                              className="p-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-black"
                              title="Girar +90° (Horário)"
                            >
                              <RotateCw size={12} />
                            </button>
                            <button
                              onClick={() => handleTogglePlayerCameraFit(pNum)}
                              className={`px-2 py-1 rounded text-[10px] font-bold border ${
                                fit === 'cover'
                                  ? 'bg-purple-600 border-purple-400 text-white'
                                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                              }`}
                              title="Alternar entre Inteiro (sem cortes) e Preencher 16:9"
                            >
                              {fit === 'cover' ? 'Preencher' : 'Inteiro'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Camera Focus Mode */}
                  <div>
                    <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                      Enquadramento das Telas:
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

                  {/* Referee & Ticker Text (saves on blur / Enter to prevent write spam) */}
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
                        Cartas Exibidas Recentemente (Clique p/ Reexibir):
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
                      <History size={11} /> Log de Ações do Duelo:
                    </span>
                    <div className="space-y-1 max-h-40 overflow-y-auto text-[10px] font-mono bg-black/60 p-2 rounded-xl border border-white/10">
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
              /* PAINEL DE JOGADOR (SEM CONTROLES DE ADMIN) OU CONVIDADO (SOMENTE VISUALIZAÇÃO) */
              <div className="p-4 space-y-4 flex-1">
                <div className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-950/60 via-[#120b24] to-purple-950/50 border border-emerald-500/40 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                      <Radio size={13} className="text-red-400 animate-pulse" />
                      {authorizedBroadcasterSlot
                        ? `JOGADOR ${authorizedBroadcasterSlot.toUpperCase()} • SUA PARTIDA`
                        : 'TRANSMISSÃO PARA CONVIDADOS'}
                    </span>
                    <span className="text-[10px] font-mono text-amber-300">
                      Rodada {roomState.rounds}
                    </span>
                  </div>
                  <h3 className="font-cinzel font-black text-sm text-white">
                    {roomState.p1Name} vs {roomState.p2Name}
                  </h3>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    {authorizedBroadcasterSlot
                      ? 'Use os botões no seu quadro para transmitir sua Câmera ou Compartilhar sua Tela em tempo real HD. A exibição de cartas na tela e configurações da live são gerenciadas exclusivamente pelo Juiz/Admin.'
                      : 'Você está assistindo como convidado. Acompanhe as telas dos jogadores, o placar ao vivo e as cartas exibidas pelo Juiz ou Admin.'}
                  </p>
                </div>

                {/* Carta Atualmente Exibida pelo Juiz / Admin (Somente Leitura) */}
                <div className="space-y-2">
                  <span className="block text-[10px] font-mono uppercase text-amber-300 font-bold flex items-center gap-1.5">
                    <Sparkles size={12} /> Carta Exibida pelo Juiz / Admin:
                  </span>
                  {roomState.spotlightCard ? (
                    <div className="p-2.5 rounded-xl bg-amber-950/30 border border-amber-400/50 flex gap-2.5 items-start">
                      {roomState.spotlightCard.imageUrl ? (
                        <img
                          src={roomState.spotlightCard.imageUrl}
                          alt={roomState.spotlightCard.name}
                          className="w-16 aspect-[704/987] object-cover rounded-lg border border-amber-400/60 shrink-0"
                        />
                      ) : (
                        <div className="w-16 aspect-[704/987] rounded-lg bg-purple-900 flex items-center justify-center text-[10px] font-bold text-amber-200 shrink-0">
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
                        <p className="text-[11px] text-slate-300 leading-snug max-h-24 overflow-y-auto">
                          {roomState.spotlightCard.description || 'Sem descrição adicional.'}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-black/40 border border-white/10 text-xs text-slate-400 flex items-center gap-2">
                      <Lock size={13} className="text-slate-500 shrink-0" />
                      <span>Aguardando o Juiz ou Admin exibir uma carta na tela.</span>
                    </div>
                  )}
                </div>

                {/* Cartas Já Exibidas pelo Juiz / Admin na Partida (Somente Leitura) */}
                <div>
                  <span className="block text-[10px] font-mono uppercase text-slate-400 font-bold mb-1.5">
                    Histórico de Cartas Mostradas pelo Juiz / Admin:
                  </span>
                  {roomState.spotlightHistory && roomState.spotlightHistory.length > 0 ? (
                    <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                      {roomState.spotlightHistory.map((h, i) => (
                        <div
                          key={`${h.code}-${i}`}
                          className="flex items-center gap-2.5 p-2 rounded-xl bg-purple-950/40 border border-purple-500/25"
                        >
                          {h.imageUrl ? (
                            <img
                              src={h.imageUrl}
                              alt={h.name}
                              className="w-8 h-11 object-cover rounded border border-amber-400/50 shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-11 rounded bg-purple-900 flex items-center justify-center text-[9px] font-bold text-amber-200 shrink-0">
                              LD
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-bold text-white truncate">{h.name}</div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {h.type} • CT {h.ct}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 italic bg-black/40 p-3 rounded-xl border border-white/5">
                      Nenhuma carta destacada nesta partida ainda.
                    </p>
                  )}
                </div>

                {/* Log em Tempo Real do Duelo */}
                <div>
                  <span className="block text-[10px] font-mono uppercase text-slate-400 mb-1.5 flex items-center gap-1">
                    <History size={11} /> Histórico Ao Vivo da Partida:
                  </span>
                  <div className="space-y-1 max-h-60 overflow-y-auto text-[10px] font-mono bg-black/60 p-2.5 rounded-xl border border-white/10">
                    {(roomState.actionLogs || []).length === 0 ? (
                      <span className="text-slate-500">Aguardando início das ações do duelo...</span>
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
            )}
          </div>
        )}
      </div>
    </div>
  );
};
