import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LocalTrackPublication,
  Room,
  RoomEvent,
  Track
} from 'livekit-client';
import { auth } from '../firebase';

export type LiveKitDuelRole = 'p1' | 'p2' | 'admin' | 'spectator';

export interface UseLiveKitDuelRoomOptions {
  enabled: boolean;
  roomId: string;
  role: LiveKitDuelRole;
  participantName: string;
  broadcasterSlot: 'p1' | 'p2' | null;
  fieldStream: MediaStream | null;
  judgeAudioStream: MediaStream | null;
}

export interface UseLiveKitDuelRoomResult {
  /** True when LiveKit Cloud is configured on the server and actively handling video/audio */
  isActive: boolean;
  status: 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'unavailable' | 'error';
  p1RemoteStream: MediaStream | null;
  p2RemoteStream: MediaStream | null;
  judgeAudioRemoteStream: MediaStream | null;
  remoteParticipantsCount: number;
}

const P1_VIDEO_TRACK_NAME = 'p1_field_video';
const P1_AUDIO_TRACK_NAME = 'p1_field_audio';
const P2_VIDEO_TRACK_NAME = 'p2_field_video';
const P2_AUDIO_TRACK_NAME = 'p2_field_audio';
const JUDGE_MIC_TRACK_NAME = 'judge_mic_audio';

/**
 * Connects the duel broadcast modal to LiveKit Cloud (SFU) via the secure `/api/livekit/token` route.
 * - If LiveKit environment variables are not configured on the server, returns `isActive: false`
 *   so the room seamlessly falls back to the built-in WebRTC P2P engine.
 * - Publishes local P1/P2 field video+audio tracks and Judge microphone audio tracks without stopping
 *   or taking ownership of the caller's MediaStream tracks (`stopLocalTrackOnUnpublish: false`).
 * - Subscribes to remote tracks and exposes standard browser `MediaStream` instances per slot.
 */
export function useLiveKitDuelRoom({
  enabled,
  roomId,
  role,
  participantName,
  broadcasterSlot,
  fieldStream,
  judgeAudioStream
}: UseLiveKitDuelRoomOptions): UseLiveKitDuelRoomResult {
  const [status, setStatus] = useState<UseLiveKitDuelRoomResult['status']>('idle');
  const [p1RemoteStream, setP1RemoteStream] = useState<MediaStream | null>(null);
  const [p2RemoteStream, setP2RemoteStream] = useState<MediaStream | null>(null);
  const [judgeAudioRemoteStream, setJudgeAudioRemoteStream] = useState<MediaStream | null>(null);
  const [remoteParticipantsCount, setRemoteParticipantsCount] = useState<number>(0);

  const roomRef = useRef<Room | null>(null);
  const canPublishRef = useRef<boolean>(false);
  const publishedFieldPubsRef = useRef<LocalTrackPublication[]>([]);
  const publishedJudgePubsRef = useRef<LocalTrackPublication[]>([]);
  const participantNameRef = useRef<string>(participantName);
  participantNameRef.current = participantName;

  const rebuildRemoteStreams = useCallback((room: Room | null) => {
    if (!room) {
      setP1RemoteStream(null);
      setP2RemoteStream(null);
      setJudgeAudioRemoteStream(null);
      setRemoteParticipantsCount(0);
      return;
    }

    const p1Tracks: MediaStreamTrack[] = [];
    const p2Tracks: MediaStreamTrack[] = [];
    const judgeTracks: MediaStreamTrack[] = [];

    room.remoteParticipants.forEach((participant) => {
      participant.trackPublications.forEach((pub) => {
        const mediaTrack = pub.track?.mediaStreamTrack;
        if (!pub.isSubscribed || !mediaTrack || mediaTrack.readyState === 'ended') return;

        const tName = (pub.trackName || '').toLowerCase();
        if (tName === P1_VIDEO_TRACK_NAME || tName === P1_AUDIO_TRACK_NAME) {
          p1Tracks.push(mediaTrack);
        } else if (tName === P2_VIDEO_TRACK_NAME || tName === P2_AUDIO_TRACK_NAME) {
          p2Tracks.push(mediaTrack);
        } else if (tName === JUDGE_MIC_TRACK_NAME) {
          judgeTracks.push(mediaTrack);
        }
      });
    });

    setRemoteParticipantsCount(room.remoteParticipants.size);
    setP1RemoteStream(p1Tracks.length > 0 ? new MediaStream(p1Tracks) : null);
    setP2RemoteStream(p2Tracks.length > 0 ? new MediaStream(p2Tracks) : null);
    setJudgeAudioRemoteStream(judgeTracks.length > 0 ? new MediaStream(judgeTracks) : null);
  }, []);

  // Determine the privilege tier needed for this connection (re-fetch token if role upgrades to publisher)
  const effectiveTokenRole: LiveKitDuelRole =
    broadcasterSlot === 'p1'
      ? 'p1'
      : broadcasterSlot === 'p2'
        ? 'p2'
        : role;

  // 1. Connect / Disconnect LiveKit Room lifecycle
  useEffect(() => {
    if (!enabled || !roomId) {
      setStatus('idle');
      rebuildRemoteStreams(null);
      return;
    }

    let cancelled = false;
    const abortController = new AbortController();

    const connectToLiveKit = async () => {
      setStatus('connecting');
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json'
        };

        const currentUser = auth.currentUser;
        if (currentUser) {
          try {
            const idToken = await currentUser.getIdToken();
            if (idToken) {
              headers.Authorization = `Bearer ${idToken}`;
            }
          } catch {
            // Proceed as spectator if ID token unavailable
          }
        }

        const tokenResp = await fetch('/api/livekit/token', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            roomId,
            role: effectiveTokenRole,
            participantName: participantNameRef.current || 'Visitante'
          }),
          signal: abortController.signal
        });

        if (cancelled) return;

        if (!tokenResp.ok) {
          setStatus('unavailable');
          return;
        }

        const tokenData = await tokenResp.json();
        if (cancelled) return;

        if (!tokenData?.configured || !tokenData?.token || !tokenData?.url) {
          setStatus('unavailable');
          return;
        }

        const room = new Room({
          adaptiveStream: true,
          dynacast: true,
          stopLocalTrackOnUnpublish: false
        });

        canPublishRef.current = Boolean(tokenData.canPublish);

        const syncAll = () => {
          if (!cancelled) rebuildRemoteStreams(room);
        };

        room
          .on(RoomEvent.TrackSubscribed, syncAll)
          .on(RoomEvent.TrackUnsubscribed, syncAll)
          .on(RoomEvent.TrackMuted, syncAll)
          .on(RoomEvent.TrackUnmuted, syncAll)
          .on(RoomEvent.ParticipantConnected, syncAll)
          .on(RoomEvent.ParticipantDisconnected, syncAll)
          .on(RoomEvent.Reconnecting, () => {
            if (!cancelled) setStatus('reconnecting');
          })
          .on(RoomEvent.Reconnected, () => {
            if (!cancelled) {
              setStatus('connected');
              syncAll();
            }
          })
          .on(RoomEvent.Disconnected, () => {
            if (!cancelled) {
              rebuildRemoteStreams(null);
              setStatus('unavailable');
            }
          });

        await room.connect(tokenData.url, tokenData.token);

        if (cancelled) {
          await room.disconnect().catch(() => {});
          return;
        }

        roomRef.current = room;
        setStatus('connected');
        rebuildRemoteStreams(room);
      } catch (err: any) {
        if (cancelled || err?.name === 'AbortError') return;
        console.warn('LiveKit indisponível, mantendo fallback P2P:', err);
        setStatus('unavailable');
      }
    };

    void connectToLiveKit();

    return () => {
      cancelled = true;
      abortController.abort();
      publishedFieldPubsRef.current = [];
      publishedJudgePubsRef.current = [];
      canPublishRef.current = false;
      const activeRoom = roomRef.current;
      roomRef.current = null;
      if (activeRoom) {
        void activeRoom.disconnect().catch(() => {});
      }
      rebuildRemoteStreams(null);
    };
  }, [enabled, roomId, effectiveTokenRole, rebuildRemoteStreams]);

  // 2. Publish / Unpublish P1 or P2 Playfield Stream (Video + Audio)
  useEffect(() => {
    const room = roomRef.current;
    if (status !== 'connected' || !room || !canPublishRef.current) return;

    let cancelled = false;

    const unpublishFieldTracks = async () => {
      const existing = publishedFieldPubsRef.current;
      publishedFieldPubsRef.current = [];
      for (const pub of existing) {
        if (pub.track) {
          await room.localParticipant.unpublishTrack(pub.track, false).catch(() => {});
        }
      }
    };

    const syncFieldStream = async () => {
      await unpublishFieldTracks();
      if (cancelled || !broadcasterSlot || !fieldStream) return;

      const videoTrackName = broadcasterSlot === 'p1' ? P1_VIDEO_TRACK_NAME : P2_VIDEO_TRACK_NAME;
      const audioTrackName = broadcasterSlot === 'p1' ? P1_AUDIO_TRACK_NAME : P2_AUDIO_TRACK_NAME;

      const nextPubs: LocalTrackPublication[] = [];

      for (const track of fieldStream.getVideoTracks()) {
        if (track.readyState === 'ended' || cancelled) continue;
        try {
          const pub = await room.localParticipant.publishTrack(track, {
            name: videoTrackName,
            source: Track.Source.Camera,
            simulcast: true,
            videoEncoding: {
              maxBitrate: 1_500_000,
              maxFramerate: 30
            }
          });
          if (!cancelled) nextPubs.push(pub);
        } catch (err) {
          console.warn('Erro ao publicar vídeo do campo no LiveKit:', err);
        }
      }

      for (const track of fieldStream.getAudioTracks()) {
        if (track.readyState === 'ended' || cancelled) continue;
        try {
          const pub = await room.localParticipant.publishTrack(track, {
            name: audioTrackName,
            source: Track.Source.Microphone
          });
          if (!cancelled) nextPubs.push(pub);
        } catch (err) {
          console.warn('Erro ao publicar áudio do jogador no LiveKit:', err);
        }
      }

      if (cancelled) {
        for (const pub of nextPubs) {
          if (pub.track) {
            await room.localParticipant.unpublishTrack(pub.track, false).catch(() => {});
          }
        }
      } else {
        publishedFieldPubsRef.current = nextPubs;
      }
    };

    void syncFieldStream();

    return () => {
      cancelled = true;
      void unpublishFieldTracks();
    };
  }, [status, broadcasterSlot, fieldStream]);

  // 3. Publish / Unpublish Judge Microphone Audio Stream
  useEffect(() => {
    const room = roomRef.current;
    if (status !== 'connected' || !room || !canPublishRef.current) return;

    let cancelled = false;

    const unpublishJudgeTracks = async () => {
      const existing = publishedJudgePubsRef.current;
      publishedJudgePubsRef.current = [];
      for (const pub of existing) {
        if (pub.track) {
          await room.localParticipant.unpublishTrack(pub.track, false).catch(() => {});
        }
      }
    };

    const syncJudgeAudio = async () => {
      await unpublishJudgeTracks();
      if (cancelled || !judgeAudioStream) return;

      const nextPubs: LocalTrackPublication[] = [];
      for (const track of judgeAudioStream.getAudioTracks()) {
        if (track.readyState === 'ended' || cancelled) continue;
        try {
          const pub = await room.localParticipant.publishTrack(track, {
            name: JUDGE_MIC_TRACK_NAME,
            source: Track.Source.Microphone
          });
          if (!cancelled) nextPubs.push(pub);
        } catch (err) {
          console.warn('Erro ao publicar microfone do juiz no LiveKit:', err);
        }
      }

      if (cancelled) {
        for (const pub of nextPubs) {
          if (pub.track) {
            await room.localParticipant.unpublishTrack(pub.track, false).catch(() => {});
          }
        }
      } else {
        publishedJudgePubsRef.current = nextPubs;
      }
    };

    void syncJudgeAudio();

    return () => {
      cancelled = true;
      void unpublishJudgeTracks();
    };
  }, [status, judgeAudioStream]);

  return {
    isActive: status === 'connected' || status === 'reconnecting',
    status,
    p1RemoteStream,
    p2RemoteStream,
    judgeAudioRemoteStream,
    remoteParticipantsCount
  };
}
