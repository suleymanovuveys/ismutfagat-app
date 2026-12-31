import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  PhoneOff,
  RefreshCw,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import {
  type CallKind,
  type CallSignalEvent,
  hangupCall,
  sendCallSignal,
} from '../lib/callService';

export type CallSessionState =
  | {
      direction: 'outgoing';
      phase: 'dialing' | 'ringing' | 'connected' | 'offline' | 'ended';
      callId: string | null;
      kind: CallKind;
      peerUid: string;
      peerName: string;
      peerAvatar: string;
      peerPhone?: { phone: string; telUri: string } | null;
      statusText?: string;
    }
  | {
      direction: 'incoming';
      phase: 'incoming' | 'connecting' | 'connected' | 'ended';
      callId: string;
      kind: CallKind;
      peerUid: string;
      peerName: string;
      peerAvatar: string;
      peerPhone?: { phone: string; telUri: string } | null;
      statusText?: string;
    };

interface MessageCallModalProps {
  session: CallSessionState;
  acceptedSignal: { callId: string; ts: number } | null;
  incomingSignal: (CallSignalEvent & { ts: number }) | null;
  onUpdateSession: (updater: (prev: CallSessionState | null) => CallSessionState | null) => void;
  onClose: () => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function formatCallTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const MessageCallModal: React.FC<MessageCallModalProps> = ({
  session,
  acceptedSignal,
  incomingSignal,
  onUpdateSession,
  onClose,
}) => {
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(session.kind !== 'video');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [mediaError, setMediaError] = useState<string | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const callIdRef = useRef<string | null>(session.callId);
  const cleanedRef = useRef(false);

  useEffect(() => {
    callIdRef.current = session.callId;
  }, [session.callId]);

  const cleanupMediaAndPeer = useCallback(() => {
    if (cleanedRef.current) return;
    cleanedRef.current = true;
    if (pcRef.current) {
      try {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((tr) => tr.stop());
      localStreamRef.current = null;
    }
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((tr) => tr.stop());
      remoteStreamRef.current = null;
    }
  }, []);

  useEffect(() => {
    cleanedRef.current = false;
    return () => {
      cleanupMediaAndPeer();
    };
  }, [cleanupMediaAndPeer]);

  // Call duration timer while connected
  useEffect(() => {
    if (session.phase !== 'connected') {
      setElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => setElapsedSec((x) => x + 1), 1000);
    return () => window.clearInterval(id);
  }, [session.phase]);

  const attachLocalStream = useCallback((stream: MediaStream) => {
    localStreamRef.current = stream;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
    }
  }, []);

  const ensurePeerConnection = useCallback(
    async (withVideo: boolean): Promise<RTCPeerConnection | null> => {
      if (pcRef.current) return pcRef.current;
      if (typeof RTCPeerConnection === 'undefined') {
        setMediaError('Bu brauzer canlı zəngi dəstəkləmir.');
        return null;
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: withVideo ? { facingMode } : false,
        });
      } catch {
        if (withVideo) {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
            setCamOff(true);
            setMediaError('Kamera icazəsi verilmədi — yalnız səsli davam edir.');
          } catch {
            setMediaError('Mikrofon icazəsi verilmədi.');
            return null;
          }
        } else {
          setMediaError('Mikrofon icazəsi verilmədi.');
          return null;
        }
      }

      attachLocalStream(stream);

      const pc = new RTCPeerConnection(RTC_CONFIG);
      const remoteStream = new MediaStream();
      remoteStreamRef.current = remoteStream;

      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      pc.ontrack = (ev) => {
        ev.streams[0]?.getTracks().forEach((t) => {
          remoteStream.addTrack(t);
        });
        if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream;
        if (remoteAudioRef.current) remoteAudioRef.current.srcObject = remoteStream;
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate && callIdRef.current) {
          void sendCallSignal(callIdRef.current, 'ice', {
            candidate: ev.candidate.toJSON(),
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          onUpdateSession((prev) =>
            prev ? { ...prev, phase: 'connected', statusText: undefined } : null
          );
        } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          onUpdateSession((prev) =>
            prev
              ? {
                  ...prev,
                  phase: 'ended',
                  statusText: 'Bağlantı kəsildi.',
                }
              : null
          );
        }
      };

      pcRef.current = pc;
      return pc;
    },
    [attachLocalStream, facingMode, onUpdateSession]
  );

  // Caller side: once callee accepts, create WebRTC offer
  useEffect(() => {
    if (
      session.direction !== 'outgoing' ||
      !acceptedSignal ||
      !session.callId ||
      acceptedSignal.callId !== session.callId
    ) {
      return;
    }

    let cancelled = false;
    (async () => {
      const pc = await ensurePeerConnection(session.kind === 'video');
      if (!pc || cancelled) return;
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await sendCallSignal(session.callId!, 'offer', { sdp: offer });
        onUpdateSession((prev) =>
          prev ? { ...prev, phase: 'connected', statusText: 'Qoşulur...' } : null
        );
      } catch {
        setMediaError('Zəng qoşulmadı.');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [acceptedSignal, ensurePeerConnection, onUpdateSession, session.callId, session.direction, session.kind]);

  // Both sides: handle WebRTC offer/answer/ICE signals
  useEffect(() => {
    if (!incomingSignal || !session.callId || incomingSignal.callId !== session.callId) return;
    let cancelled = false;

    (async () => {
      if (incomingSignal.type === 'offer') {
        const pc = await ensurePeerConnection(session.kind === 'video');
        if (!pc || cancelled) return;
        const sdp = incomingSignal.payload.sdp as RTCSessionDescriptionInit | undefined;
        if (!sdp) return;
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        for (const c of pendingIceRef.current) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(c));
          } catch {
            // ignore stale candidate
          }
        }
        pendingIceRef.current = [];
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await sendCallSignal(session.callId!, 'answer', { sdp: answer });
        onUpdateSession((prev) =>
          prev ? { ...prev, phase: 'connected', statusText: undefined } : null
        );
      } else if (incomingSignal.type === 'answer') {
        const pc = pcRef.current;
        const sdp = incomingSignal.payload.sdp as RTCSessionDescriptionInit | undefined;
        if (!pc || !sdp) return;
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        for (const c of pendingIceRef.current) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(c));
          } catch {
            // ignore
          }
        }
        pendingIceRef.current = [];
      } else if (incomingSignal.type === 'ice') {
        const cand = incomingSignal.payload.candidate as RTCIceCandidateInit | undefined;
        if (!cand) return;
        const pc = pcRef.current;
        if (pc && pc.remoteDescription) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          } catch {
            // ignore
          }
        } else {
          pendingIceRef.current.push(cand);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [ensurePeerConnection, incomingSignal, onUpdateSession, session.callId, session.kind]);

  const handleAccept = async () => {
    if (session.direction !== 'incoming') return;
    onUpdateSession((prev) =>
      prev && prev.direction === 'incoming' ? { ...prev, phase: 'connecting' } : prev
    );
    const pc = await ensurePeerConnection(session.kind === 'video');
    if (!pc) {
      await sendCallSignal(session.callId, 'decline');
      cleanupMediaAndPeer();
      onClose();
      return;
    }
    await sendCallSignal(session.callId, 'accept');
  };

  const handleDeclineOrHangup = async () => {
    const id = callIdRef.current;
    if (id) {
      if (session.direction === 'incoming' && session.phase === 'incoming') {
        await sendCallSignal(id, 'decline');
      } else if (session.phase !== 'offline' && session.phase !== 'ended') {
        await hangupCall(id);
      }
    }
    cleanupMediaAndPeer();
    onClose();
  };

  const toggleMic = () => {
    const next = !micMuted;
    setMicMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((tr) => {
      tr.enabled = !next;
    });
  };

  const toggleCam = () => {
    const next = !camOff;
    setCamOff(next);
    localStreamRef.current?.getVideoTracks().forEach((tr) => {
      tr.enabled = !next;
    });
  };

  const switchCamera = async () => {
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextFacing);
    const pc = pcRef.current;
    const oldStream = localStreamRef.current;
    if (!pc || !oldStream || session.kind !== 'video') return;
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing },
        audio: false,
      });
      const newTrack = newStream.getVideoTracks()[0];
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender && newTrack) {
        await sender.replaceTrack(newTrack);
      }
      oldStream.getVideoTracks().forEach((tr) => {
        tr.stop();
        oldStream.removeTrack(tr);
      });
      if (newTrack) {
        newTrack.enabled = !camOff;
        oldStream.addTrack(newTrack);
      }
      if (localVideoRef.current) localVideoRef.current.srcObject = oldStream;
    } catch {
      setMediaError('Kamera dəyişdirilmədi.');
    }
  };

  const statusLabel = (() => {
    if (session.phase === 'dialing') return 'Zəng edilir...';
    if (session.phase === 'ringing') return 'Zəng çalır...';
    if (session.phase === 'incoming')
      return session.kind === 'video' ? 'Görüntülü zəng gəlir...' : 'Səsli zəng gəlir...';
    if (session.phase === 'connecting') return 'Qoşulur...';
    if (session.phase === 'connected') return formatCallTimer(elapsedSec);
    if (session.phase === 'offline')
      return session.statusText || 'İstifadəçi hazırda onlayn deyil.';
    return session.statusText || 'Zəng bitdi.';
  })();

  const isVideo = session.kind === 'video';

  return (
    <div className="qz-map-scope fixed inset-0 z-[90] bg-[#060a12]/96 backdrop-blur-xl flex flex-col items-center justify-between px-5 py-8 pt-[max(2rem,env(safe-area-inset-top,0px))] pb-[max(2rem,env(safe-area-inset-bottom,0px))] text-white">
      {/* Hidden audio element for remote audio stream */}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Remote video background when in video call */}
      {isVideo && session.phase === 'connected' && (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className="absolute inset-0 w-full h-full object-cover z-0 bg-[#060a12]"
        />
      )}

      {/* Subtle gradient overlay over remote video so text/controls remain crisp */}
      {isVideo && session.phase === 'connected' && (
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/75 z-[1]" />
      )}

      {/* Top info bar */}
      <div className="relative z-10 w-full max-w-md flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 bg-white/[0.08] border border-white/12 px-3 py-1 rounded-full">
          {isVideo ? <Video className="w-3.5 h-3.5" /> : <Phone className="w-3.5 h-3.5" />}
          <span>{isVideo ? 'Görüntülü zəng' : 'Səsli zəng'}</span>
        </span>
        <button
          type="button"
          onClick={() => void handleDeclineOrHangup()}
          aria-label="Bağla"
          className="w-9 h-9 rounded-full bg-white/[0.1] hover:bg-white/[0.18] flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Center avatar / status */}
      <div className="relative z-10 flex flex-col items-center text-center space-y-4 my-auto">
        {(!isVideo || session.phase !== 'connected') && (
          <div className="relative">
            {(session.phase === 'ringing' || session.phase === 'incoming') && (
              <span className="qz-gps-pulse-ring absolute -inset-4 rounded-full bg-sky-500/35" />
            )}
            <div className="relative rounded-full ring-2 ring-white/20 shadow-2xl">
              <Avatar src={session.peerAvatar} name={session.peerName} size="lg" />
            </div>
          </div>
        )}
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-bold text-white drop-shadow">
            {session.peerName}
          </h2>
          <p className="text-sm font-medium text-sky-200 tabular-nums drop-shadow">
            {statusLabel}
          </p>
          {mediaError && (
            <p className="text-xs text-amber-300 bg-amber-500/15 border border-amber-400/30 rounded-xl px-3 py-1.5 mt-2">
              {mediaError}
            </p>
          )}
        </div>

        {/* Honest offline state with optional direct phone call link if user shared a number */}
        {session.phase === 'offline' && session.peerPhone && (
          <a
            href={`tel:${session.peerPhone.telUri}`}
            className="mt-3 inline-flex items-center gap-2 min-h-[44px] px-5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-[#06120c] text-sm font-bold shadow-lg transition-colors"
          >
            <PhoneCall className="w-4 h-4" />
            <span>Nömrə ilə zəng et: {session.peerPhone.phone}</span>
          </a>
        )}
      </div>

      {/* Local PiP video preview */}
      {isVideo && session.phase !== 'offline' && session.phase !== 'ended' && (
        <video
          ref={localVideoRef}
          autoPlay
          muted
          playsInline
          className={`absolute right-4 bottom-28 z-20 w-24 h-36 rounded-2xl object-cover border border-white/25 shadow-2xl bg-[#0f172a] transition-opacity ${
            camOff ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        />
      )}

      {/* Bottom controls */}
      <div className="relative z-10 w-full max-w-md flex items-center justify-center gap-4">
        {session.direction === 'incoming' && session.phase === 'incoming' ? (
          <>
            <button
              type="button"
              onClick={() => void handleDeclineOrHangup()}
              aria-label="Rədd et"
              className="w-15 h-15 rounded-full bg-rose-500 hover:bg-rose-400 text-white flex items-center justify-center shadow-[0_8px_24px_rgba(244,63,94,0.45)] cursor-pointer transition-transform active:scale-95"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
            <button
              type="button"
              onClick={() => void handleAccept()}
              aria-label="Qəbul et"
              className="w-15 h-15 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white flex items-center justify-center shadow-[0_8px_24px_rgba(16,185,129,0.45)] cursor-pointer transition-transform active:scale-95"
            >
              {isVideo ? <Video className="w-6 h-6" /> : <Phone className="w-6 h-6" />}
            </button>
          </>
        ) : session.phase === 'offline' || session.phase === 'ended' ? (
          <button
            type="button"
            onClick={() => {
              cleanupMediaAndPeer();
              onClose();
            }}
            className="min-h-[46px] px-8 rounded-full bg-white/[0.14] hover:bg-white/[0.22] text-white text-sm font-semibold cursor-pointer transition-colors"
          >
            Bağla
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={toggleMic}
              aria-label={micMuted ? 'Mikrofonu aç' : 'Mikrofonu söndür'}
              className={`w-13 h-13 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                micMuted
                  ? 'bg-white text-[#0a0e17]'
                  : 'bg-white/[0.14] hover:bg-white/[0.22] text-white'
              }`}
            >
              {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            {isVideo && (
              <>
                <button
                  type="button"
                  onClick={toggleCam}
                  aria-label={camOff ? 'Kameranı aç' : 'Kameranı söndür'}
                  className={`w-13 h-13 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                    camOff
                      ? 'bg-white text-[#0a0e17]'
                      : 'bg-white/[0.14] hover:bg-white/[0.22] text-white'
                  }`}
                >
                  {camOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                </button>
                <button
                  type="button"
                  onClick={() => void switchCamera()}
                  aria-label="Kameranı dəyiş"
                  className="w-13 h-13 rounded-full bg-white/[0.14] hover:bg-white/[0.22] text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-5 h-5" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => void handleDeclineOrHangup()}
              aria-label="Zəngi bitir"
              className="w-14 h-14 rounded-full bg-rose-500 hover:bg-rose-400 text-white flex items-center justify-center shadow-[0_8px_24px_rgba(244,63,94,0.45)] cursor-pointer transition-transform active:scale-95"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
          </>
        )}
      </div>
    </div>
  );
};
