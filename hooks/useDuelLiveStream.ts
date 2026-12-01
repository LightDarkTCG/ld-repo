import { RefObject, useEffect, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import { db } from '../firebase';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' }
  ],
  iceCandidatePoolSize: 4
};

export type StreamSlot = 'p1' | 'p2' | 'judge_audio';

interface RtcPeerDoc {
  slot: StreamSlot;
  sessionId: string;
  viewerId: string;
  status: 'requesting' | 'offered' | 'answered';
  offer?: { type: RTCSdpType; sdp: string };
  answer?: { type: RTCSdpType; sdp: string };
  broadcasterCandidates?: RTCIceCandidateInit[];
  viewerCandidates?: RTCIceCandidateInit[];
  createdAt: number;
  updatedAt: number;
}

interface BroadcasterPeerEntry {
  pc: RTCPeerConnection;
  hasRemoteDesc: boolean;
  appliedViewerCandidates: number;
  pendingViewerCandidates: RTCIceCandidateInit[];
  localCandidates: RTCIceCandidateInit[];
  flushTimer: ReturnType<typeof setTimeout> | null;
  connected: boolean;
}

function detectBestImageMime(): { mime: string; quality: number } {
  try {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 4;
    if (c.toDataURL('image/webp').startsWith('data:image/webp')) {
      return { mime: 'image/webp', quality: 0.56 };
    }
  } catch {
    // fallback to jpeg
  }
  return { mime: 'image/jpeg', quality: 0.55 };
}

async function tuneVideoSender(sender: RTCRtpSender) {
  try {
    const params = sender.getParameters();
    if (!params.encodings || params.encodings.length === 0) {
      params.encodings = [{}];
    }
    params.encodings[0].maxBitrate = 950_000;
    params.encodings[0].maxFramerate = 30;
    (params as any).degradationPreference = 'maintain-framerate';
    await sender.setParameters(params);
  } catch {
    // Some mobile browsers ignore optional encoding tweaks
  }
}

export interface UseDuelStreamBroadcasterOptions {
  enabled: boolean;
  roomId: string;
  slot: StreamSlot | null;
  fieldStream: MediaStream | null;
  fieldVideoRef?: RefObject<HTMLVideoElement | null>;
  onSessionChange?: (slot: StreamSlot, sessionId: string) => void;
}

/**
 * Single-camera (playfield / screen) broadcaster hook for P1 or P2:
 * - Streams live 24-30 FPS video + audio via WebRTC P2P to all viewers (opponent, judge/admin, guests).
 * - Runs a separate, non-overlapping lightweight fallback frame publisher in `duelRooms/{roomId}/liveFrames/{slot}`
 *   preserving native aspect ratio so the main `duelRooms/{roomId}` document stays tiny and lag-free.
 */
export function useDuelStreamBroadcaster({
  enabled,
  roomId,
  slot,
  fieldStream,
  fieldVideoRef,
  onSessionChange
}: UseDuelStreamBroadcasterOptions) {
  const [sessionId, setSessionId] = useState<string>('');
  const [connectedViewersCount, setConnectedViewersCount] = useState<number>(0);

  const peersRef = useRef<Map<string, BroadcasterPeerEntry>>(new Map());
  const connectedCountRef = useRef<number>(0);
  const onSessionChangeRef = useRef(onSessionChange);
  onSessionChangeRef.current = onSessionChange;

  const updateConnectedCount = () => {
    let count = 0;
    peersRef.current.forEach((entry) => {
      if (entry.connected) count += 1;
    });
    connectedCountRef.current = count;
    setConnectedViewersCount(count);
  };

  // 1. WebRTC Broadcaster Signaling Lifecycle
  useEffect(() => {
    if (!enabled || !roomId || !slot || !fieldStream) {
      setSessionId('');
      setConnectedViewersCount(0);
      return;
    }

    const activeSessionId = `${slot}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    setSessionId(activeSessionId);
    onSessionChangeRef.current?.(slot, activeSessionId);

    const peersCol = collection(db, 'duelRooms', roomId, 'rtcPeers');
    const peersQuery = query(
      peersCol,
      where('slot', '==', slot),
      where('sessionId', '==', activeSessionId)
    );

    const closePeer = (peerDocId: string) => {
      const entry = peersRef.current.get(peerDocId);
      if (!entry) return;
      if (entry.flushTimer) clearTimeout(entry.flushTimer);
      try {
        entry.pc.onicecandidate = null;
        entry.pc.onconnectionstatechange = null;
        entry.pc.oniceconnectionstatechange = null;
        entry.pc.close();
      } catch {
        // ignore close errors
      }
      peersRef.current.delete(peerDocId);
      updateConnectedCount();
    };

    const scheduleFlushCandidates = (peerDocId: string) => {
      const entry = peersRef.current.get(peerDocId);
      if (!entry || entry.flushTimer) return;
      entry.flushTimer = setTimeout(async () => {
        const current = peersRef.current.get(peerDocId);
        if (!current) return;
        current.flushTimer = null;
        if (current.localCandidates.length === 0) return;
        try {
          await updateDoc(doc(db, 'duelRooms', roomId, 'rtcPeers', peerDocId), {
            broadcasterCandidates: current.localCandidates.slice(0, 40),
            updatedAt: Date.now()
          });
        } catch {
          // peer doc may have been deleted when viewer left
        }
      }, 180);
    };

    const startPeerOffer = async (peerDocId: string) => {
      if (peersRef.current.has(peerDocId)) return;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      const entry: BroadcasterPeerEntry = {
        pc,
        hasRemoteDesc: false,
        appliedViewerCandidates: 0,
        pendingViewerCandidates: [],
        localCandidates: [],
        flushTimer: null,
        connected: false
      };
      peersRef.current.set(peerDocId, entry);

      fieldStream.getTracks().forEach((track) => {
        const sender = pc.addTrack(track, fieldStream);
        if (track.kind === 'video') {
          void tuneVideoSender(sender);
        }
      });

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        const current = peersRef.current.get(peerDocId);
        if (!current) return;
        current.localCandidates.push(event.candidate.toJSON());
        scheduleFlushCandidates(peerDocId);
      };

      const handleState = () => {
        const current = peersRef.current.get(peerDocId);
        if (!current) return;
        const connState = pc.connectionState;
        const iceState = pc.iceConnectionState;
        const isNowConnected =
          connState === 'connected' || iceState === 'connected' || iceState === 'completed';
        if (current.connected !== isNowConnected) {
          current.connected = isNowConnected;
          updateConnectedCount();
        }
        if (connState === 'failed' || connState === 'closed' || iceState === 'failed') {
          closePeer(peerDocId);
        }
      };

      pc.onconnectionstatechange = handleState;
      pc.oniceconnectionstatechange = handleState;

      try {
        const offer = await pc.createOffer({
          offerToReceiveAudio: false,
          offerToReceiveVideo: false
        });
        await pc.setLocalDescription(offer);

        await updateDoc(doc(db, 'duelRooms', roomId, 'rtcPeers', peerDocId), {
          offer: {
            type: offer.type,
            sdp: offer.sdp || ''
          },
          status: 'offered',
          updatedAt: Date.now()
        });
      } catch (err) {
        console.warn('WebRTC offer error:', err);
        closePeer(peerDocId);
      }
    };

    const unsub = onSnapshot(
      peersQuery,
      (snap) => {
        const activeIds = new Set<string>();

        snap.forEach((docSnap) => {
          const peerDocId = docSnap.id;
          activeIds.add(peerDocId);
          const data = docSnap.data() as RtcPeerDoc;

          if (data.status === 'requesting' && Date.now() - (data.createdAt || 0) > 120_000) {
            return;
          }

          if (data.status === 'requesting' && !peersRef.current.has(peerDocId)) {
            void startPeerOffer(peerDocId);
            return;
          }

          const entry = peersRef.current.get(peerDocId);
          if (!entry) return;

          if (data.answer && !entry.hasRemoteDesc) {
            entry.hasRemoteDesc = true;
            entry.pc
              .setRemoteDescription(new RTCSessionDescription(data.answer))
              .then(async () => {
                while (entry.pendingViewerCandidates.length > 0) {
                  const cand = entry.pendingViewerCandidates.shift();
                  if (cand) {
                    await entry.pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
                  }
                }
              })
              .catch(() => {});
          }

          const incomingCandidates = data.viewerCandidates || [];
          if (incomingCandidates.length > entry.appliedViewerCandidates) {
            const newOnes = incomingCandidates.slice(entry.appliedViewerCandidates);
            entry.appliedViewerCandidates = incomingCandidates.length;
            newOnes.forEach((cand) => {
              if (entry.hasRemoteDesc) {
                entry.pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
              } else {
                entry.pendingViewerCandidates.push(cand);
              }
            });
          }
        });

        for (const existingId of peersRef.current.keys()) {
          if (!activeIds.has(existingId)) {
            closePeer(existingId);
          }
        }
      },
      (err) => {
        console.warn('Erro ao ouvir peers WebRTC:', err);
      }
    );

    return () => {
      unsub();
      for (const id of peersRef.current.keys()) {
        closePeer(id);
      }
      onSessionChangeRef.current?.(slot, '');
      getDocs(peersQuery)
        .then((snap) => {
          snap.forEach((d) => {
            void deleteDoc(d.ref).catch(() => {});
          });
        })
        .catch(() => {});
    };
  }, [enabled, roomId, slot, fieldStream]);

  // 2. Isolated Lightweight Fallback Frame Publisher (video slots p1/p2 only; audio-only slots skip frames)
  useEffect(() => {
    if (!enabled || !roomId || !slot || slot === 'judge_audio' || !fieldStream || !fieldVideoRef) return;

    let cancelled = false;
    let inFlight = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const { mime, quality } = detectBestImageMime();
    const frameDocRef = doc(db, 'duelRooms', roomId, 'liveFrames', slot);
    const startedAt = Date.now();

    const publishOnce = async () => {
      if (cancelled) return;
      if (!inFlight && ctx && fieldVideoRef.current && fieldVideoRef.current.readyState >= 2) {
        inFlight = true;
        try {
          const vw = fieldVideoRef.current.videoWidth || 640;
          const vh = fieldVideoRef.current.videoHeight || 360;
          const maxSide = 480;
          const scale = maxSide / Math.max(vw, vh, 1);
          const targetW = Math.max(160, Math.round(vw * scale));
          const targetH = Math.max(160, Math.round(vh * scale));
          canvas.width = targetW;
          canvas.height = targetH;
          ctx.drawImage(fieldVideoRef.current, 0, 0, targetW, targetH);
          const dataUrl = canvas.toDataURL(mime, quality);
          await setDoc(frameDocRef, {
            frame: dataUrl,
            slot,
            updatedAt: Date.now()
          });
        } catch {
          // ignore transient network errors
        } finally {
          inFlight = false;
        }
      }

      if (cancelled) return;
      const elapsed = Date.now() - startedAt;
      const nextDelay = connectedCountRef.current > 0 && elapsed > 10_000 ? 3500 : 420;
      timer = setTimeout(publishOnce, nextDelay);
    };

    timer = setTimeout(publishOnce, 250);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      void setDoc(frameDocRef, { frame: '', slot, updatedAt: Date.now() }).catch(() => {});
    };
  }, [enabled, roomId, slot, fieldStream, fieldVideoRef]);

  return {
    sessionId,
    connectedViewersCount
  };
}

export interface UseDuelStreamViewerOptions {
  enabled: boolean;
  roomId: string;
  slot: StreamSlot;
  broadcasterSessionId?: string;
}

/**
 * Single-camera viewer hook for watching P1 or P2:
 * - Connects via WebRTC P2P for smooth 24-30 FPS real-time video & audio.
 * - Subscribes to `duelRooms/{roomId}/liveFrames/{slot}` as instant first-paint and firewall fallback.
 */
export function useDuelStreamViewer({
  enabled,
  roomId,
  slot,
  broadcasterSessionId
}: UseDuelStreamViewerOptions) {
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [fallbackFieldFrame, setFallbackFieldFrame] = useState<string>('');
  const [connectionMode, setConnectionMode] = useState<'webrtc' | 'fallback' | 'connecting' | 'offline'>('offline');

  const viewerIdRef = useRef<string>(
    `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
  );

  // 1. WebRTC Viewer Handshake
  useEffect(() => {
    if (!enabled || !roomId || !broadcasterSessionId) {
      setRemoteStream(null);
      setConnectionMode('offline');
      return;
    }

    let cancelled = false;
    setConnectionMode('connecting');

    const viewerId = viewerIdRef.current;
    const peerDocId = `${slot}_${broadcasterSessionId}_${viewerId}`;
    const peerDocRef = doc(db, 'duelRooms', roomId, 'rtcPeers', peerDocId);

    const pc = new RTCPeerConnection(RTC_CONFIG);
    let hasRemoteDesc = false;
    let appliedBroadcasterCandidates = 0;
    const pendingBroadcasterCandidates: RTCIceCandidateInit[] = [];
    const localCandidates: RTCIceCandidateInit[] = [];
    let flushTimer: ReturnType<typeof setTimeout> | null = null;
    const assembledStream = new MediaStream();

    const scheduleFlushViewerCandidates = () => {
      if (flushTimer || cancelled) return;
      flushTimer = setTimeout(async () => {
        flushTimer = null;
        if (cancelled || localCandidates.length === 0) return;
        try {
          await updateDoc(peerDocRef, {
            viewerCandidates: localCandidates.slice(0, 40),
            updatedAt: Date.now()
          });
        } catch {
          // ignore if peer doc removed
        }
      }, 180);
    };

    pc.onicecandidate = (event) => {
      if (!event.candidate || cancelled) return;
      localCandidates.push(event.candidate.toJSON());
      scheduleFlushViewerCandidates();
    };

    pc.ontrack = (event) => {
      if (cancelled) return;
      if (event.streams && event.streams[0]) {
        setRemoteStream(event.streams[0]);
      } else {
        assembledStream.addTrack(event.track);
        setRemoteStream(new MediaStream(assembledStream.getTracks()));
      }
      setConnectionMode('webrtc');
    };

    const handleState = () => {
      if (cancelled) return;
      const conn = pc.connectionState;
      const ice = pc.iceConnectionState;
      if (conn === 'connected' || ice === 'connected' || ice === 'completed') {
        setConnectionMode('webrtc');
      } else if (conn === 'failed' || ice === 'failed' || conn === 'disconnected') {
        setRemoteStream(null);
        setConnectionMode('fallback');
      }
    };

    pc.onconnectionstatechange = handleState;
    pc.oniceconnectionstatechange = handleState;

    void setDoc(peerDocRef, {
      slot,
      sessionId: broadcasterSessionId,
      viewerId,
      status: 'requesting',
      broadcasterCandidates: [],
      viewerCandidates: [],
      createdAt: Date.now(),
      updatedAt: Date.now()
    }).catch(() => {});

    const unsub = onSnapshot(
      peerDocRef,
      (snap) => {
        if (cancelled || !snap.exists()) return;
        const data = snap.data() as RtcPeerDoc;

        if (data.offer && !hasRemoteDesc) {
          hasRemoteDesc = true;
          pc.setRemoteDescription(new RTCSessionDescription(data.offer))
            .then(async () => {
              while (pendingBroadcasterCandidates.length > 0) {
                const cand = pendingBroadcasterCandidates.shift();
                if (cand) {
                  await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
                }
              }
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              await updateDoc(peerDocRef, {
                answer: {
                  type: answer.type,
                  sdp: answer.sdp || ''
                },
                status: 'answered',
                updatedAt: Date.now()
              });
            })
            .catch(() => {
              if (!cancelled) setConnectionMode('fallback');
            });
        }

        const incoming = data.broadcasterCandidates || [];
        if (incoming.length > appliedBroadcasterCandidates) {
          const newOnes = incoming.slice(appliedBroadcasterCandidates);
          appliedBroadcasterCandidates = incoming.length;
          newOnes.forEach((cand) => {
            if (hasRemoteDesc) {
              pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            } else {
              pendingBroadcasterCandidates.push(cand);
            }
          });
        }
      },
      () => {
        if (!cancelled) setConnectionMode('fallback');
      }
    );

    const fallbackTimeout = setTimeout(() => {
      if (!cancelled && pc.connectionState !== 'connected' && pc.iceConnectionState !== 'connected') {
        setConnectionMode((prev) => (prev === 'webrtc' ? 'webrtc' : 'fallback'));
      }
    }, 6000);

    return () => {
      cancelled = true;
      clearTimeout(fallbackTimeout);
      if (flushTimer) clearTimeout(flushTimer);
      unsub();
      try {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.oniceconnectionstatechange = null;
        pc.close();
      } catch {
        // ignore
      }
      setRemoteStream(null);
      void deleteDoc(peerDocRef).catch(() => {});
    };
  }, [enabled, roomId, slot, broadcasterSessionId]);

  // 2. Fallback Frame Listener (only active for video slots when WebRTC isn't streaming yet)
  useEffect(() => {
    if (!enabled || !roomId || slot === 'judge_audio' || connectionMode === 'webrtc') {
      return;
    }

    const frameDocRef = doc(db, 'duelRooms', roomId, 'liveFrames', slot);
    const unsub = onSnapshot(
      frameDocRef,
      (snap) => {
        if (!snap.exists()) {
          setFallbackFieldFrame('');
          return;
        }
        const data = snap.data() as { frame?: string; updatedAt?: number };
        const fresh = data.frame && Date.now() - (data.updatedAt || 0) < 30_000;
        setFallbackFieldFrame(fresh ? data.frame! : '');
      },
      () => {}
    );

    return () => unsub();
  }, [enabled, roomId, slot, connectionMode]);

  return {
    remoteStream,
    fallbackFieldFrame,
    connectionMode
  };
}

// ============================================================================
// REAL-TIME ONLINE PRESENCE (PLAYERS, JUDGES & SPECTATORS WATCHING THE MATCH)
// ============================================================================

export type DuelPresenceRole = 'p1' | 'p2' | 'admin' | 'spectator';

export interface DuelRoomViewer {
  id: string;
  uid?: string;
  name: string;
  photoURL?: string;
  role: DuelPresenceRole;
  joinedAt: number;
  lastSeenAt: number;
}

export interface UseDuelRoomPresenceOptions {
  enabled: boolean;
  roomId: string;
  uid?: string;
  name: string;
  photoURL?: string;
  role: DuelPresenceRole;
}

const PRESENCE_HEARTBEAT_MS = 20_000;
const PRESENCE_STALE_MS = 55_000;

export function useDuelRoomPresence({
  enabled,
  roomId,
  uid,
  name,
  photoURL,
  role
}: UseDuelRoomPresenceOptions) {
  const [rawViewers, setRawViewers] = useState<DuelRoomViewer[]>([]);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const guestSessionIdRef = useRef<string>(
    `g_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
  );
  const joinedAtRef = useRef<number>(Date.now());

  const cleanUid = (uid || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  const presenceId = cleanUid ? `u_${cleanUid.slice(0, 90)}` : guestSessionIdRef.current;

  // 1. Publish own presence + heartbeat + clean leave
  useEffect(() => {
    if (!enabled || !roomId) return;

    const presenceRef = doc(db, 'duelRooms', roomId, 'presence', presenceId);
    const safeName = (name || 'Visitante').trim().slice(0, 80) || 'Visitante';
    const safePhoto = (photoURL || '').trim().slice(0, 500);

    const writeHeartbeat = () => {
      void setDoc(
        presenceRef,
        {
          id: presenceId,
          uid: cleanUid,
          name: safeName,
          photoURL: safePhoto,
          role,
          joinedAt: joinedAtRef.current,
          lastSeenAt: Date.now()
        },
        { merge: true }
      ).catch(() => {});
    };

    writeHeartbeat();
    const interval = setInterval(writeHeartbeat, PRESENCE_HEARTBEAT_MS);

    const handleLeave = () => {
      void deleteDoc(presenceRef).catch(() => {});
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', handleLeave);
      window.addEventListener('beforeunload', handleLeave);
    }

    return () => {
      clearInterval(interval);
      if (typeof window !== 'undefined') {
        window.removeEventListener('pagehide', handleLeave);
        window.removeEventListener('beforeunload', handleLeave);
      }
      handleLeave();
    };
  }, [enabled, roomId, presenceId, cleanUid, name, photoURL, role]);

  // 2. Subscribe to everyone currently in the room
  useEffect(() => {
    if (!enabled || !roomId) {
      setRawViewers([]);
      return;
    }

    const presenceCol = collection(db, 'duelRooms', roomId, 'presence');
    const unsub = onSnapshot(
      presenceCol,
      (snap) => {
        const list: DuelRoomViewer[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as Partial<DuelRoomViewer> | undefined;
          if (!data || typeof data.lastSeenAt !== 'number') return;
          list.push({
            id: data.id || docSnap.id,
            uid: data.uid || '',
            name: (data.name || 'Visitante').trim(),
            photoURL: data.photoURL || '',
            role: (data.role as DuelPresenceRole) || 'spectator',
            joinedAt: typeof data.joinedAt === 'number' ? data.joinedAt : data.lastSeenAt,
            lastSeenAt: data.lastSeenAt
          });
        });
        setRawViewers(list);
        setNowTick(Date.now());
      },
      () => {}
    );

    const freshnessTimer = setInterval(() => {
      setNowTick(Date.now());
    }, 15_000);

    return () => {
      unsub();
      clearInterval(freshnessTimer);
    };
  }, [enabled, roomId]);

  const rolePriority: Record<DuelPresenceRole, number> = {
    admin: 0,
    p1: 1,
    p2: 2,
    spectator: 3
  };

  const onlineViewers = rawViewers
    .filter((v) => v.id === presenceId || nowTick - v.lastSeenAt <= PRESENCE_STALE_MS)
    .sort((a, b) => {
      const rp = rolePriority[a.role] - rolePriority[b.role];
      if (rp !== 0) return rp;
      return a.name.localeCompare(b.name, 'pt-BR');
    });

  return {
    presenceId,
    onlineViewers
  };
}

