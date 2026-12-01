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

type StreamSlot = 'p1' | 'p2';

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
    params.encodings[0].maxBitrate = 950_000; // ~950 kbps: crisp 540p/720p @ 24-30fps without choking mobile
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
  deckStream: MediaStream | null;
  faceStream: MediaStream | null;
  deckVideoRef: RefObject<HTMLVideoElement | null>;
  faceVideoRef: RefObject<HTMLVideoElement | null>;
  onSessionChange?: (slot: StreamSlot, sessionId: string) => void;
}

/**
 * Broadcaster hook for P1 or P2:
 * - Streams live 24-30 FPS video + audio via WebRTC P2P to all viewers (opponent, judge/admin, guests).
 * - Runs a separate, non-overlapping lightweight fallback frame publisher in `duelRooms/{roomId}/liveFrames/{slot}`
 *   so the main `duelRooms/{roomId}` document never gets bloated with base64 frames.
 */
export function useDuelStreamBroadcaster({
  enabled,
  roomId,
  slot,
  deckStream,
  faceStream,
  deckVideoRef,
  faceVideoRef,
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
    if (!enabled || !roomId || !slot || !deckStream) {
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

      // Attach all live video & audio tracks
      deckStream.getTracks().forEach((track) => {
        const sender = pc.addTrack(track, deckStream);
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

          // Ignore very stale peer requests (> 2 minutes old)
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

        // Close peers whose docs were deleted (viewer left)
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
      // Best-effort cleanup of this session's peer docs
      getDocs(peersQuery)
        .then((snap) => {
          snap.forEach((d) => {
            void deleteDoc(d.ref).catch(() => {});
          });
        })
        .catch(() => {});
    };
  }, [enabled, roomId, slot, deckStream]);

  // 2. Isolated Lightweight Fallback Frame Publisher for Deck/Screen (never bloats main duelRooms doc!)
  useEffect(() => {
    if (!enabled || !roomId || !slot || !deckStream) return;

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
      if (!inFlight && ctx && deckVideoRef.current && deckVideoRef.current.readyState >= 2) {
        inFlight = true;
        try {
          const vw = deckVideoRef.current.videoWidth || 640;
          const vh = deckVideoRef.current.videoHeight || 360;
          const maxSide = 480;
          const scale = maxSide / Math.max(vw, vh, 1);
          const targetW = Math.max(160, Math.round(vw * scale));
          const targetH = Math.max(160, Math.round(vh * scale));
          canvas.width = targetW;
          canvas.height = targetH;
          ctx.drawImage(deckVideoRef.current, 0, 0, targetW, targetH);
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
      // Fast 420ms fallback if WebRTC hasn't connected to viewers yet or during first 10s;
      // otherwise gently throttle to 3.5s thumbnail refresh so CPU & bandwidth stay super light!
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
  }, [enabled, roomId, slot, deckStream, deckVideoRef]);

  // 3. Isolated Lightweight Publisher for Optional Cam 2 (Face PiP)
  useEffect(() => {
    if (!enabled || !roomId || !slot || !faceStream) return;

    let cancelled = false;
    let inFlight = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const { mime, quality } = detectBestImageMime();
    const faceDocRef = doc(db, 'duelRooms', roomId, 'liveFrames', `${slot}_face`);

    const publishFace = async () => {
      if (cancelled) return;
      if (!inFlight && ctx && faceVideoRef.current && faceVideoRef.current.readyState >= 2) {
        inFlight = true;
        try {
          canvas.width = 200;
          canvas.height = 150;
          ctx.drawImage(faceVideoRef.current, 0, 0, 200, 150);
          const dataUrl = canvas.toDataURL(mime, Math.min(0.55, quality));
          await setDoc(faceDocRef, {
            frame: dataUrl,
            slot: `${slot}_face`,
            updatedAt: Date.now()
          });
        } catch {
          // ignore transient errors
        } finally {
          inFlight = false;
        }
      }
      if (!cancelled) {
        timer = setTimeout(publishFace, 550);
      }
    };

    timer = setTimeout(publishFace, 200);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      void setDoc(faceDocRef, { frame: '', slot: `${slot}_face`, updatedAt: Date.now() }).catch(() => {});
    };
  }, [enabled, roomId, slot, faceStream, faceVideoRef]);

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
  faceEnabled?: boolean;
}

/**
 * Viewer hook for watching P1 or P2:
 * - Connects via WebRTC P2P for smooth 24-30 FPS real-time video & audio.
 * - Subscribes to `duelRooms/{roomId}/liveFrames/{slot}` as instant first-paint and firewall fallback.
 */
export function useDuelStreamViewer({
  enabled,
  roomId,
  slot,
  broadcasterSessionId,
  faceEnabled
}: UseDuelStreamViewerOptions) {
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [fallbackDeckFrame, setFallbackDeckFrame] = useState<string>('');
  const [fallbackFaceFrame, setFallbackFaceFrame] = useState<string>('');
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

    // Announce join request to broadcaster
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

    // If WebRTC doesn't connect within 6s (strict corporate NAT), display fallback smoothly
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

  // 2. Fallback Deck Frame Listener (only active when WebRTC isn't streaming yet!)
  useEffect(() => {
    if (!enabled || !roomId || connectionMode === 'webrtc') {
      return;
    }

    const frameDocRef = doc(db, 'duelRooms', roomId, 'liveFrames', slot);
    const unsub = onSnapshot(
      frameDocRef,
      (snap) => {
        if (!snap.exists()) {
          setFallbackDeckFrame('');
          return;
        }
        const data = snap.data() as { frame?: string; updatedAt?: number };
        const fresh = data.frame && Date.now() - (data.updatedAt || 0) < 30_000;
        setFallbackDeckFrame(fresh ? data.frame! : '');
      },
      () => {}
    );

    return () => unsub();
  }, [enabled, roomId, slot, connectionMode]);

  // 3. Optional Cam 2 (Face PiP) Listener
  useEffect(() => {
    if (!enabled || !roomId || !faceEnabled) {
      setFallbackFaceFrame('');
      return;
    }

    const faceDocRef = doc(db, 'duelRooms', roomId, 'liveFrames', `${slot}_face`);
    const unsub = onSnapshot(
      faceDocRef,
      (snap) => {
        if (!snap.exists()) {
          setFallbackFaceFrame('');
          return;
        }
        const data = snap.data() as { frame?: string; updatedAt?: number };
        const fresh = data.frame && Date.now() - (data.updatedAt || 0) < 30_000;
        setFallbackFaceFrame(fresh ? data.frame! : '');
      },
      () => {}
    );

    return () => unsub();
  }, [enabled, roomId, slot, faceEnabled]);

  return {
    remoteStream,
    fallbackDeckFrame,
    fallbackFaceFrame,
    connectionMode
  };
}
