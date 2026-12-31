import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ChannelItem, PublicProfile, VideoItem } from '../types';
import {
  type DiagnosticIssue,
  type ModerationFinding,
  type UveysChatMemory,
  answerUveysQuestionAsync,
} from '../lib/uveysAiEngine';
import {
  askUveysBrain,
  searchUveysWeb,
  shouldAutoSearchWeb,
  type UveysHistoryTurn,
} from '../lib/uveysServerClient';
import robotAvatarUrl from '../assets/images/uveysai_robot_avatar_1798377076877.jpg';

const ROBOT_AVATAR_URL = robotAvatarUrl;

type CallPhase = 'greeting' | 'idle' | 'listening' | 'thinking' | 'speaking';

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal?: boolean }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface UveysVideoCallModalProps {
  currentUser: PublicProfile | null;
  profiles: PublicProfile[];
  channels: ChannelItem[];
  videos: VideoItem[];
  storiesCount: number;
  diagnostics: DiagnosticIssue[];
  violations: ModerationFinding[];
  memory: UveysChatMemory;
  lang: string;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

function stripMarkdownForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[•#>_~|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 600);
}

function stripMarkdownForDisplay(raw: string): string {
  return raw
    .replace(/```[\w-]*\n?/g, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/^#{1,4}\s+/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function getSpeechLangTag(lang: string): string {
  const map: Record<string, string> = {
    az: 'az-AZ',
    tr: 'tr-TR',
    en: 'en-US',
    ru: 'ru-RU',
    de: 'de-DE',
    es: 'es-ES',
    ar: 'ar-SA',
    fr: 'fr-FR',
    zh: 'zh-CN',
    ja: 'ja-JP',
    ko: 'ko-KR',
  };
  return map[(lang || 'az').slice(0, 2).toLowerCase()] || 'az-AZ';
}

function formatCallTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const UveysVideoCallModal: React.FC<UveysVideoCallModalProps> = ({
  currentUser,
  profiles,
  channels,
  videos,
  storiesCount,
  diagnostics,
  violations,
  memory,
  lang,
  onClose,
  onNotify,
}) => {
  const [phase, setPhase] = useState<CallPhase>('greeting');
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [camEnabled, setCamEnabled] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [callSec, setCallSec] = useState(0);
  const [robotText, setRobotText] = useState(
    `Salam${currentUser?.displayName ? `, ${currentUser.displayName.split(' ')[0]}` : ''}! Mən UveysAI-yam. Səni dinləyirəm — danış və ya aşağıdan yaz.`
  );
  const [userCaption, setUserCaption] = useState('');
  const [textInput, setTextInput] = useState('');

  const historyRef = useRef<UveysHistoryTurn[]>([]);
  const mountedRef = useRef(true);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const userVideoRef = useRef<HTMLVideoElement>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const speakerMutedRef = useRef(speakerMuted);
  const phaseRef = useRef<CallPhase>(phase);
  const reqIdRef = useRef(0);

  useEffect(() => {
    speakerMutedRef.current = speakerMuted;
  }, [speakerMuted]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const stopSpeech = useCallback(() => {
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
  }, []);

  const stopMic = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    if (mountedRef.current) setMicActive(false);
  }, []);

  const stopCam = useCallback(() => {
    if (camStreamRef.current) {
      camStreamRef.current.getTracks().forEach((tr) => tr.stop());
      camStreamRef.current = null;
    }
    if (userVideoRef.current) {
      userVideoRef.current.srcObject = null;
    }
    if (mountedRef.current) setCamEnabled(false);
  }, []);

  const speakText = useCallback(
    (text: string) => {
      if (!mountedRef.current) return;
      stopSpeech();
      const spoken = stripMarkdownForSpeech(text);
      if (!spoken || speakerMutedRef.current || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setPhase('idle');
        return;
      }
      try {
        const utter = new SpeechSynthesisUtterance(spoken);
        const targetLang = getSpeechLangTag(lang);
        utter.lang = targetLang;
        utter.rate = 1.02;
        utter.pitch = 0.96;

        const voices = window.speechSynthesis.getVoices();
        const match =
          voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.slice(0, 2))) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('tr')) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('en'));
        if (match) utter.voice = match;

        utter.onstart = () => {
          if (mountedRef.current) setPhase('speaking');
        };
        utter.onend = () => {
          if (mountedRef.current) setPhase('idle');
        };
        utter.onerror = () => {
          if (mountedRef.current) setPhase('idle');
        };

        setPhase('speaking');
        window.speechSynthesis.speak(utter);
      } catch {
        setPhase('idle');
      }
    },
    [lang, stopSpeech]
  );

  // Call duration timer
  useEffect(() => {
    const timer = window.setInterval(() => setCallSec((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Greet smoothly on open and clean up everything on unmount
  useEffect(() => {
    mountedRef.current = true;
    const greetTimer = window.setTimeout(() => {
      if (mountedRef.current) {
        speakText(robotText);
      }
    }, 320);
    return () => {
      mountedRef.current = false;
      window.clearTimeout(greetTimer);
      stopSpeech();
      stopMic();
      stopCam();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const askRobot = useCallback(
    async (rawQuestion: string) => {
      const q = rawQuestion.trim();
      if (!q) return;
      stopMic();
      stopSpeech();
      setUserCaption(q);
      setPhase('thinking');

      const recentHistory = historyRef.current.slice(-6);
      const longCount = videos.filter((v) => v.kind === 'long').length;
      const shortCount = videos.filter((v) => v.kind === 'short').length;
      const contextSnapshot = {
        userDisplayName: currentUser?.displayName || null,
        userHandle: currentUser?.handle || null,
        isSignedIn: Boolean(currentUser),
        videosCount: longCount + shortCount,
        longVideosCount: longCount,
        shortsCount: shortCount,
        storiesCount,
        channelsCount: channels.length,
        profilesCount: profiles.length,
        issuesCount: diagnostics.length,
        violationsCount: violations.length,
        bannedCount: 0,
        lang: lang || 'az',
        isDark: true,
      };

      const currentReqId = ++reqIdRef.current;
      let replyText = '';
      let hebrewBlocked = false;
      try {
        if (shouldAutoSearchWeb(q)) {
          const searchRes = await searchUveysWeb({
            query: q,
            history: recentHistory.slice(-4),
            preferredLang: lang || 'az',
          });
          if (searchRes.ok && searchRes.answer) {
            replyText = searchRes.answer;
          } else if (!searchRes.ok && searchRes.code === 'HEBREW_BLOCKED') {
            hebrewBlocked = true;
            replyText = searchRes.message;
          }
        }
        if (!replyText && !hebrewBlocked) {
          const res = await askUveysBrain({
            message: q,
            history: recentHistory,
            preferredLang: lang || 'az',
            appContext: {
              userDisplayName: contextSnapshot.userDisplayName,
              isSignedIn: contextSnapshot.isSignedIn,
              videosCount: contextSnapshot.videosCount,
              shortsCount: contextSnapshot.shortsCount,
              storiesCount: contextSnapshot.storiesCount,
              channelsCount: contextSnapshot.channelsCount,
              profilesCount: contextSnapshot.profilesCount,
              issuesCount: contextSnapshot.issuesCount,
              violationsCount: contextSnapshot.violationsCount,
              lang: contextSnapshot.lang,
            },
          });
          if (res.ok && res.text) {
            replyText = res.text;
          } else if (!res.ok && res.code === 'HEBREW_BLOCKED') {
            hebrewBlocked = true;
            replyText = res.message;
          }
        }
      } catch {
        // fall through to local engine
      }

      if (!replyText && !hebrewBlocked) {
        try {
          const local = await answerUveysQuestionAsync(
            q,
            contextSnapshot,
            diagnostics,
            violations,
            memory,
            { profiles, channels, videos }
          );
          replyText = local.text;
        } catch {
          replyText = 'Hazırda cavab verə bilmədim. Bir az sonra yenidən söylə.';
        }
      }

      if (!mountedRef.current || reqIdRef.current !== currentReqId) return;
      if (!hebrewBlocked) {
        historyRef.current = [
          ...historyRef.current.slice(-8),
          { role: 'user', text: q },
          { role: 'assistant', text: replyText },
        ];
      }
      const cleanDisplay = stripMarkdownForDisplay(replyText) || replyText;
      setRobotText(cleanDisplay);
      speakText(replyText);
    },
    [
      currentUser,
      videos,
      storiesCount,
      channels,
      profiles,
      diagnostics,
      violations,
      memory,
      lang,
      speakText,
      stopMic,
      stopSpeech,
    ]
  );

  const toggleMic = () => {
    if (micActive) {
      stopMic();
      if (phase === 'listening') setPhase('idle');
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      onNotify?.('Brauzer səs tanımanı dəstəkləmir — aşağıdakı yazı sahəsindən danışa bilərsiniz.');
      return;
    }
    stopSpeech();
    try {
      const rec = new Ctor();
      rec.lang = getSpeechLangTag(lang);
      rec.continuous = false;
      rec.interimResults = true;
      let finalTranscript = '';

      rec.onresult = (ev) => {
        let interim = '';
        for (let i = 0; i < ev.results.length; i++) {
          const item = ev.results[i];
          const chunk = item?.[0]?.transcript || '';
          if (item?.isFinal) finalTranscript += chunk;
          else interim += chunk;
        }
        const live = (finalTranscript || interim).trim();
        if (live && mountedRef.current) setUserCaption(live);
      };

      rec.onerror = () => {
        stopMic();
        if (mountedRef.current) setPhase('idle');
        onNotify?.('Mikrofon icazəsi alınmadı və ya səs eşidilmədi.');
      };

      rec.onend = () => {
        if (mountedRef.current) setMicActive(false);
        const spoken = finalTranscript.trim();
        if (spoken && mountedRef.current) {
          void askRobot(spoken);
        } else if (mountedRef.current && phaseRef.current === 'listening') {
          setPhase('idle');
        }
      };

      recognitionRef.current = rec;
      rec.start();
      setMicActive(true);
      setPhase('listening');
    } catch {
      setMicActive(false);
      setPhase('idle');
      onNotify?.('Mikrofon açıla bilmədi.');
    }
  };

  const toggleCam = async () => {
    if (camEnabled) {
      stopCam();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      onNotify?.('Bu cihazda kamera dəstəklənmir.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 420 } },
        audio: false,
      });
      if (!mountedRef.current) {
        stream.getTracks().forEach((tr) => tr.stop());
        return;
      }
      camStreamRef.current = stream;
      setCamEnabled(true);
      requestAnimationFrame(() => {
        if (userVideoRef.current) {
          userVideoRef.current.srcObject = stream;
          void userVideoRef.current.play().catch(() => {});
        }
      });
    } catch {
      onNotify?.('Kamera icazəsi verilmədi — səsli danışma davam edir.');
    }
  };

  const statusLabel =
    phase === 'listening'
      ? 'Dinləyir...'
      : phase === 'thinking'
        ? 'Düşünür...'
        : phase === 'speaking'
          ? 'Danışır...'
          : 'Hazırdır';

  const handleEndCall = () => {
    stopSpeech();
    stopMic();
    stopCam();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] bg-[#060a14] text-white flex flex-col overflow-hidden keep-white">
      {/* Ambient robot background */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <img
          src={ROBOT_AVATAR_URL}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-18 scale-110 blur-2xl"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#060a14]/70 via-[#060a14]/55 to-[#060a14]" />
      </div>

      {/* Top Call Bar */}
      <div className="relative z-10 px-4 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-2 flex items-center justify-between">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="font-display text-base font-bold text-white">UveysAI Robot</span>
            <span className="px-2 py-0.5 rounded-full bg-[#22d3ee]/15 border border-[#22d3ee]/35 text-[10px] font-semibold text-[#38bdf8]">
              {statusLabel}
            </span>
          </div>
          <p className="text-xs font-mono text-[#9aa4b5] tabular-nums">{formatCallTimer(callSec)}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            const next = !speakerMuted;
            setSpeakerMuted(next);
            if (next) stopSpeech();
          }}
          aria-label={speakerMuted ? 'Səsi aç' : 'Səsi söndür'}
          className="w-10 h-10 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-white cursor-pointer"
        >
          {speakerMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Center Animated Robot Portrait Stage */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center px-5 gap-4">
        <div className="relative flex items-center justify-center">
          {/* Outer animated speaking halo */}
          <div
            className={`absolute -inset-4 rounded-[38px] border border-[#38bdf8]/40 transition-opacity duration-300 pointer-events-none ${
              phase === 'speaking' || phase === 'listening'
                ? 'opacity-100 qz-robot-pulse'
                : 'opacity-20'
            }`}
          />
          <div
            className={`absolute -inset-8 rounded-[46px] bg-[radial-gradient(circle,rgba(34,211,238,0.28),transparent_70%)] transition-opacity duration-300 pointer-events-none ${
              phase === 'speaking' ? 'opacity-100' : phase === 'listening' ? 'opacity-70' : 'opacity-25'
            }`}
          />

          {/* Main Robot Frame */}
          <div className="relative w-64 sm:w-72 aspect-[3/4] rounded-[30px] overflow-hidden border border-[#38bdf8]/35 bg-[#0a0e17] shadow-[0_24px_60px_rgba(14,165,233,0.28)]">
            <img
              src={ROBOT_AVATAR_URL}
              alt="UveysAI Robot"
              referrerPolicy="no-referrer"
              className={`w-full h-full object-cover transition-transform duration-500 ${
                phase === 'speaking' ? 'scale-[1.03]' : phase === 'listening' ? 'scale-[1.015]' : 'scale-100'
              }`}
            />
            <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#060a14]/90 to-transparent" />

            {/* Live animated voice equalizer bar inside robot frame */}
            <div className="absolute bottom-4 inset-x-0 flex items-center justify-center gap-1.5">
              {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
                <span
                  key={idx}
                  className={`w-1.5 rounded-full transition-all duration-200 ${
                    phase === 'speaking'
                      ? 'bg-[#38bdf8] qz-wave-bar'
                      : phase === 'listening'
                        ? 'bg-emerald-400 qz-wave-bar'
                        : phase === 'thinking'
                          ? 'bg-amber-400 h-2'
                          : 'bg-white/35 h-1.5'
                  }`}
                  style={
                    phase === 'speaking' || phase === 'listening'
                      ? { animationDelay: `${idx * 90}ms` }
                      : undefined
                  }
                />
              ))}
            </div>

            {phase === 'thinking' && (
              <div className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/55 border border-white/15 flex items-center justify-center">
                <Loader2 className="w-4 h-4 text-[#38bdf8] animate-spin" />
              </div>
            )}
          </div>

          {/* Optional user PiP camera preview */}
          {camEnabled && (
            <div className="absolute -bottom-2 -right-3 w-20 aspect-[3/4] rounded-2xl overflow-hidden border-2 border-[#38bdf8]/60 bg-black shadow-xl">
              <video
                ref={userVideoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-cover scale-x-[-1]"
              />
            </div>
          )}
        </div>

        {/* Live Subtitle Captions */}
        <div className="w-full max-w-md space-y-1.5 text-center">
          {userCaption && (
            <p className="text-[11px] text-[#38bdf8] line-clamp-1">
              Siz: &ldquo;{userCaption}&rdquo;
            </p>
          )}
          <div className="px-4 py-2.5 rounded-2xl bg-white/[0.06] border border-white/10 max-h-24 overflow-y-auto no-scrollbar">
            <p className="text-xs sm:text-sm text-[#e2e8f0] leading-relaxed">{robotText}</p>
          </div>
        </div>
      </div>

      {/* Bottom Text Fallback + Call Controls */}
      <div className="relative z-10 px-4 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] max-w-md w-full mx-auto space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!textInput.trim()) return;
            const val = textInput.trim();
            setTextInput('');
            void askRobot(val);
          }}
          className="flex items-center gap-2"
        >
          <input
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Robota mesaj yaz..."
            className="flex-1 min-h-[42px] px-4 rounded-full bg-white/[0.08] border border-white/12 text-xs sm:text-sm text-white placeholder:text-[#9aa4b5] focus:outline-none focus:border-[#38bdf8]"
          />
          <button
            type="submit"
            disabled={!textInput.trim() || phase === 'thinking'}
            aria-label="Göndər"
            className="w-10 h-10 rounded-full qz-blue-btn text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-45"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        <div className="flex items-center justify-center gap-5">
          <button
            type="button"
            onClick={() => void toggleCam()}
            aria-label={camEnabled ? 'Kameranı bağla' : 'Kameranı aç'}
            className={`w-13 h-13 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
              camEnabled
                ? 'bg-white text-[#0a0e17] border-white'
                : 'bg-white/10 text-white border-white/15 hover:bg-white/15'
            }`}
          >
            {camEnabled ? <Camera className="w-5 h-5" /> : <CameraOff className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={toggleMic}
            aria-label={micActive ? 'Mikrofonu dayandır' : 'Danış'}
            className={`w-16 h-16 rounded-full flex items-center justify-center cursor-pointer transition-all shadow-lg ${
              micActive
                ? 'bg-emerald-500 text-white scale-105'
                : 'qz-blue-btn text-white'
            }`}
          >
            {micActive ? <Mic className="w-6 h-6" /> : <MicOff className="w-6 h-6" />}
          </button>

          <button
            type="button"
            onClick={handleEndCall}
            aria-label="Zəngi bitir"
            className="w-13 h-13 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center cursor-pointer shadow-lg"
          >
            <PhoneOff className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
