import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Languages,
  Loader2,
  MessageCircle,
  Mic,
  Paperclip,
  Pause,
  Phone,
  PhoneCall,
  Play,
  Plus,
  Search,
  Send,
  Square,
  Trash2,
  Video,
  X,
  Zap,
} from 'lucide-react';
import { type AppLang, t } from '../lib/i18n';
import { translateTextViaServer } from '../lib/socialHubService';
import {
  type CallKind,
  type CallSignalEvent,
  getMyPhone,
  getUserPhone,
  inviteCall,
  type MyPhoneRecord,
  type PhoneVisibility,
  saveMyPhone,
  subscribeCallEvents,
} from '../lib/callService';
import {
  MAX_INLINE_BYTES,
  blobToDataUrl,
  buildDeterministicWaveform,
  compressImageToDataUrl,
  extractVideoMeta,
  formatDuration,
  formatRelativeTime,
  loadLocalMediaBlobUrl,
  validateUploadedFile,
} from '../lib/mediaUtils';
import { recordSecurityEvent } from '../lib/securityService';
import { getCountryFlag } from '../lib/countryFlags';
import type {
  ChatMessage,
  ConversationItem,
  MessageType,
  PublicProfile,
  StoryItem,
  VideoItem,
} from '../types';
import { Avatar } from './Avatar';
import { StoryViewer } from './StoryViewer';
import { type CallSessionState, MessageCallModal } from './MessageCallModal';

interface MessagesViewProps {
  lang: AppLang;
  currentUser: PublicProfile | null;
  conversations: ConversationItem[];
  activeConversationId: string | null;
  messages: ChatMessage[];
  allProfiles: PublicProfile[];
  stories: StoryItem[];
  seenStoryIds: Set<string>;
  videos: VideoItem[];
  countryByUid?: Record<string, string>;
  onSignIn: () => void;
  onSelectConversation: (id: string | null) => void;
  onStartConversation: (target: PublicProfile) => Promise<void>;
  onSendMessage: (payload: {
    type: MessageType;
    text: string;
    mediaUrl: string;
    durationSec: number;
    waveform: number[];
    storageMode: 'none' | 'url' | 'inline' | 'local';
    localBlob?: Blob;
  }) => Promise<void>;
  onDeleteMessage: (msgId: string) => Promise<void>;
  onMarkStorySeen: (storyId: string) => void;
  onDeleteStory: (story: StoryItem) => Promise<void>;
  onPlayVideo: (video: VideoItem) => void;
  onOpenProfile?: (uid: string) => void;
  onSecurityAlert?: (msg: string) => void;
  onBack?: () => void;
}

const VoiceBubble = memo<{ msg: ChatMessage; mine: boolean }>(({ msg, mine }) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [url, setUrl] = useState(msg.mediaUrl);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let active = true;
    let revoke: string | null = null;
    if (msg.storageMode === 'local') {
      loadLocalMediaBlobUrl(msg.id).then((res) => {
        if (!res) return;
        if (!active) {
          URL.revokeObjectURL(res);
          return;
        }
        revoke = res;
        setUrl(res);
      });
    } else {
      setUrl(msg.mediaUrl);
    }
    return () => {
      active = false;
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, [msg.id, msg.mediaUrl, msg.storageMode]);

  const bars = useMemo(
    () =>
      msg.waveform && msg.waveform.length > 0
        ? msg.waveform
        : buildDeterministicWaveform(msg.id, 22),
    [msg.id, msg.waveform]
  );

  return (
    <div className="flex items-center gap-2 min-w-[180px] keep-white">
      {url && (
        <audio
          ref={audioRef}
          src={url}
          preload="none"
          onTimeUpdate={(e) => {
            const d = e.currentTarget.duration || msg.durationSec || 1;
            setProgress(e.currentTarget.currentTime / d);
          }}
          onEnded={() => {
            setPlaying(false);
            setProgress(0);
          }}
        />
      )}
      <button
        type="button"
        onClick={() => {
          const el = audioRef.current;
          if (!el || !url) return;
          if (playing) {
            el.pause();
            setPlaying(false);
          } else {
            el.play().catch(() => {});
            setPlaying(true);
          }
        }}
        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer ${
          mine ? 'bg-white text-[#2563eb]' : 'bg-[#2563eb] text-white'
        }`}
      >
        {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
      </button>
      <div className="flex-1 flex items-center gap-[2px] h-6">
        {bars.slice(0, 22).map((h, i) => {
          const active = i / 22 <= progress;
          return (
            <span
              key={i}
              style={{ height: `${Math.max(22, Math.min(100, h))}%` }}
              className={`w-[2.5px] rounded-full ${
                active ? 'bg-white' : mine ? 'bg-white/45' : 'bg-[#3b82f6]/50'
              }`}
            />
          );
        })}
      </div>
      <span className="text-[10px] font-mono tabular-nums opacity-85">
        {formatDuration(msg.durationSec || 0)}
      </span>
    </div>
  );
});
VoiceBubble.displayName = 'VoiceBubble';

const VideoBubble = memo<{ msg: ChatMessage }>(({ msg }) => {
  const [url, setUrl] = useState(msg.mediaUrl);

  useEffect(() => {
    let active = true;
    let revoke: string | null = null;
    if (msg.storageMode === 'local') {
      loadLocalMediaBlobUrl(msg.id).then((res) => {
        if (!res) return;
        if (!active) {
          URL.revokeObjectURL(res);
          return;
        }
        revoke = res;
        setUrl(res);
      });
    } else {
      setUrl(msg.mediaUrl);
    }
    return () => {
      active = false;
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, [msg.id, msg.mediaUrl, msg.storageMode]);

  if (!url) {
    return (
      <div className="w-48 h-28 rounded-xl bg-black/30 flex items-center justify-center gap-2 text-xs text-white/75">
        <Film className="w-4 h-4" />
        <span>Video yüklənir...</span>
      </div>
    );
  }

  return (
    <video
      src={url}
      controls
      playsInline
      preload="metadata"
      className="rounded-xl max-h-64 w-full max-w-[260px] bg-black"
    />
  );
});
VideoBubble.displayName = 'VideoBubble';

interface MessageRowProps {
  msg: ChatMessage;
  mine: boolean;
  lang: AppLang;
  translatedText?: string;
  isTranslating: boolean;
  onToggleTranslate: (msg: ChatMessage) => void;
  onDelete: (msgId: string) => void;
}

const MessageRow = memo<MessageRowProps>(
  ({ msg, mine, lang, translatedText, isTranslating, onToggleTranslate, onDelete }) => {
    return (
      <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
        <div
          className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 space-y-1.5 ${
            mine
              ? 'qz-blue-btn text-white rounded-br-sm keep-white'
              : 'bg-[#171f30] text-[#f1f5f9] rounded-bl-sm border border-white/[0.06]'
          }`}
        >
          {msg.type === 'photo' && msg.mediaUrl && (
            <img
              src={msg.mediaUrl}
              alt=""
              loading="lazy"
              decoding="async"
              className="rounded-xl max-h-64 object-cover"
            />
          )}
          {msg.type === 'video' && <VideoBubble msg={msg} />}
          {msg.type === 'voice' && <VoiceBubble msg={msg} mine={mine} />}
          {msg.text && (
            <div className="space-y-1">
              <p className="text-sm leading-relaxed break-words">{translatedText || msg.text}</p>
              {translatedText && (
                <span className="inline-block text-[10px] opacity-75 italic">
                  ({lang.toUpperCase()} tərcümə)
                </span>
              )}
            </div>
          )}
          <div className="flex items-center justify-end gap-1.5 text-[10px] opacity-80">
            {msg.type === 'text' && msg.text && (
              <button
                type="button"
                disabled={isTranslating}
                onClick={() => onToggleTranslate(msg)}
                title="Tərcümə et"
                className="mr-1 opacity-80 hover:opacity-100 cursor-pointer flex items-center gap-0.5"
              >
                <Languages className="w-3 h-3" />
                <span>{isTranslating ? '...' : translatedText ? 'Orijinal' : 'Tərcümə'}</span>
              </button>
            )}
            <span>{formatRelativeTime(msg.createdAt)}</span>
            {mine &&
              (msg.readBy.length > 1 ? (
                <CheckCheck className="w-3.5 h-3.5" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              ))}
            {mine && (
              <button
                type="button"
                onClick={() => onDelete(msg.id)}
                aria-label="Delete"
                className="ml-0.5 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
);
MessageRow.displayName = 'MessageRow';

interface ConversationRowProps {
  id: string;
  partnerName: string;
  partnerFlag?: string;
  partnerAvatar: string;
  preview: string;
  timeText: string;
  isUnread: boolean;
  onSelect: (id: string) => void;
}

const ConversationRow = memo<ConversationRowProps>(
  ({ id, partnerName, partnerFlag, partnerAvatar, preview, timeText, isUnread, onSelect }) => (
    <button
      type="button"
      onClick={() => onSelect(id)}
      className="w-full py-3 flex items-center gap-3 text-left hover:bg-white/[0.03] px-1 rounded-xl cursor-pointer transition-colors"
    >
      <Avatar src={partnerAvatar} name={partnerName} size="md" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold text-white truncate flex items-center gap-1 min-w-0">
            <span className="truncate">{partnerName}</span>
            {partnerFlag && <span className="shrink-0 leading-none">{partnerFlag}</span>}
          </span>
          <span className="text-[11px] text-[#6f7b91] shrink-0 tabular-nums">{timeText}</span>
        </div>
        <div className="flex items-center justify-between gap-2 mt-0.5">
          <p className={`text-xs truncate ${isUnread ? 'text-white font-medium' : 'text-[#8b95a7]'}`}>
            {preview}
          </p>
          {isUnread && (
            <span className="w-2 h-2 rounded-full bg-[#3b82f6] shrink-0" aria-label="Oxunmamış" />
          )}
        </div>
      </div>
    </button>
  )
);
ConversationRow.displayName = 'ConversationRow';

interface ChatComposerProps {
  placeholder: string;
  recording: boolean;
  recSec: number;
  onSendText: (text: string) => Promise<void>;
  onOpenAttach: () => void;
  onStartVoice: () => void;
  onStopVoice: (discard?: boolean) => void;
}

// Isolated input state prevents typing keystrokes from re-rendering the entire message thread!
const ChatComposer = memo<ChatComposerProps>(
  ({ placeholder, recording, recSec, onSendText, onOpenAttach, onStartVoice, onStopVoice }) => {
    const [draft, setDraft] = useState('');

    const handleSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      const text = draft.trim();
      if (!text) return;
      setDraft('');
      void onSendText(text);
    };

    if (recording) {
      return (
        <div className="flex items-center gap-3 px-3 min-h-[44px] rounded-full bg-[#171f30] border border-white/[0.08]">
          <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
          <span className="text-xs font-mono text-white tabular-nums">
            {formatDuration(recSec)}
          </span>
          <span className="flex-1 h-[2px] bg-[#3b82f6] rounded-full" />
          <button
            type="button"
            onClick={() => onStopVoice(true)}
            aria-label="Ləğv et"
            className="text-[#9aa4b5] hover:text-rose-300 cursor-pointer p-1"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onStopVoice(false)}
            aria-label="Göndər"
            className="w-8 h-8 rounded-full qz-blue-btn text-white flex items-center justify-center cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" fill="currentColor" />
          </button>
        </div>
      );
    }

    return (
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenAttach}
          aria-label="Attach"
          className="w-10 h-10 rounded-full bg-[#1a2234] border border-white/[0.08] text-[#cbd5e1] hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
        >
          <Plus className="w-5 h-5" />
        </button>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={placeholder}
          className="flex-1 min-h-[42px] px-4 rounded-full bg-[#171f30] border border-white/[0.08] text-sm text-white placeholder:text-[#6f7b91] focus:outline-none focus:border-[#2f7cf6]"
        />
        {draft.trim() ? (
          <button
            type="submit"
            aria-label="Send"
            className="w-10 h-10 rounded-full qz-blue-btn text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onStartVoice}
            aria-label="Voice message"
            className="w-10 h-10 rounded-full bg-[#1a2234] border border-white/[0.08] text-[#cbd5e1] hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <Mic className="w-4 h-4" />
          </button>
        )}
      </form>
    );
  }
);
ChatComposer.displayName = 'ChatComposer';

export const MessagesView: React.FC<MessagesViewProps> = ({
  lang,
  currentUser,
  conversations,
  activeConversationId,
  messages,
  allProfiles,
  stories,
  seenStoryIds,
  videos,
  countryByUid,
  onSignIn,
  onSelectConversation,
  onStartConversation,
  onSendMessage,
  onDeleteMessage,
  onMarkStorySeen,
  onDeleteStory,
  onOpenProfile,
  onBack,
}) => {
  const s = t(lang);
  const [search, setSearch] = useState('');
  const [newChatSearch, setNewChatSearch] = useState('');
  const [inboxFilter, setInboxFilter] = useState<'all' | 'unread'>('all');
  const [showNewChat, setShowNewChat] = useState(false);
  const [showAttach, setShowAttach] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [storyViewerIdx, setStoryViewerIdx] = useState<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const [translatedById, setTranslatedById] = useState<Record<string, string>>({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);

  // Optional Phone Number modal state (inbox) + partner phone state (active chat)
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [myPhone, setMyPhone] = useState<MyPhoneRecord | null>(null);
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneVis, setPhoneVis] = useState<PhoneVisibility>('everyone');
  const [savingPhone, setSavingPhone] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [partnerPhone, setPartnerPhone] = useState<{ phone: string; telUri: string } | null>(null);

  // Real WebRTC Audio/Video Call state
  const [callSession, setCallSession] = useState<CallSessionState | null>(null);
  const [acceptedSignal, setAcceptedSignal] = useState<{ callId: string; ts: number } | null>(null);
  const [incomingSignal, setIncomingSignal] = useState<(CallSignalEvent & { ts: number }) | null>(
    null
  );
  const [callingBusy, setCallingBusy] = useState(false);

  const photoRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const recSecRef = useRef(0);
  const streamRef = useRef<MediaStream | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const prevConvIdRef = useRef<string | null>(null);

  // Unmount cleanup so microphone/timer never leak when leaving Messages
  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
    };
  }, []);

  // Load saved optional phone number once signed in
  useEffect(() => {
    if (!currentUser) {
      setMyPhone(null);
      return;
    }
    let active = true;
    void getMyPhone().then((rec) => {
      if (!active) return;
      setMyPhone(rec);
      setPhoneInput(rec?.phone || '');
      setPhoneVis(rec?.visibility || 'everyone');
    });
    return () => {
      active = false;
    };
  }, [currentUser]);

  // Subscribe to real-time call signaling SSE while signed in
  useEffect(() => {
    if (!currentUser) return;
    return subscribeCallEvents({
      onIncoming: (ev) => {
        setCallSession((prev) => {
          if (prev && prev.phase !== 'ended' && prev.phase !== 'offline') {
            return prev;
          }
          return {
            direction: 'incoming',
            phase: 'incoming',
            callId: ev.callId,
            kind: ev.kind,
            peerUid: ev.fromUid,
            peerName: ev.fromName,
            peerAvatar: ev.fromAvatar,
          };
        });
      },
      onAccepted: (ev) => {
        setAcceptedSignal({ callId: ev.callId, ts: Date.now() });
      },
      onSignal: (ev) => {
        setIncomingSignal({ ...ev, ts: Date.now() });
      },
      onEnded: (ev) => {
        setCallSession((prev) => {
          if (!prev || prev.callId !== ev.callId) return prev;
          return {
            ...prev,
            phase: 'ended',
            statusText:
              ev.reason === 'declined'
                ? 'Zəng rədd edildi.'
                : ev.reason === 'timeout'
                ? 'Cavab verilmədi.'
                : 'Zəng bitdi.',
          };
        });
      },
    });
  }, [currentUser]);

  // Smooth scrolling without layout thrashing on thread switch
  useEffect(() => {
    const switching = prevConvIdRef.current !== activeConversationId;
    prevConvIdRef.current = activeConversationId;
    if (!activeConversationId) return;
    const raf = window.requestAnimationFrame(() => {
      bottomRef.current?.scrollIntoView({ behavior: switching ? 'auto' : 'smooth' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [messages.length, activeConversationId]);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  const getPartner = useCallback(
    (conv: ConversationItem) => {
      const isA = currentUser && conv.participantIds[0] === currentUser.uid;
      return isA
        ? {
            uid: conv.participantIds[1],
            name: conv.participantBName,
            avatar: conv.participantBAvatar,
          }
        : {
            uid: conv.participantIds[0],
            name: conv.participantAName,
            avatar: conv.participantAAvatar,
          };
    },
    [currentUser]
  );

  const activePartner = useMemo(
    () => (activeConv ? getPartner(activeConv) : null),
    [activeConv, getPartner]
  );

  // Load partner's voluntarily shared phone number when entering chat
  useEffect(() => {
    if (!currentUser || !activePartner) {
      setPartnerPhone(null);
      return;
    }
    let active = true;
    void getUserPhone(activePartner.uid).then((info) => {
      if (!active) return;
      if (info.phone && info.telUri) {
        setPartnerPhone({ phone: info.phone, telUri: info.telUri });
      } else {
        setPartnerPhone(null);
      }
    });
    return () => {
      active = false;
    };
  }, [currentUser, activePartner]);

  const activeStories = useMemo(() => stories.filter((st) => st.expiresAtMs > Date.now()), [stories]);
  const featuredShort = useMemo(() => videos.find((v) => v.kind === 'short') || videos[0], [videos]);

  const showTempNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((prev) => (prev === msg ? null : prev)), 2400);
  }, []);

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((conv) => {
      if (inboxFilter === 'unread') {
        const isUnread = Boolean(
          currentUser && conv.lastMessageSenderId && conv.lastMessageSenderId !== currentUser.uid
        );
        if (!isUnread) return false;
      }
      if (!q) return true;
      const partner = getPartner(conv);
      return (
        partner.name.toLowerCase().includes(q) ||
        (conv.lastMessageText || '').toLowerCase().includes(q)
      );
    });
  }, [conversations, search, inboxFilter, currentUser, getPartner]);

  const filteredNewChatProfiles = useMemo(() => {
    const q = newChatSearch.trim().toLowerCase();
    return allProfiles
      .filter((p) => p.uid !== currentUser?.uid)
      .filter((p) => {
        if (!q) return true;
        return p.displayName.toLowerCase().includes(q) || p.handle.toLowerCase().includes(q);
      });
  }, [allProfiles, currentUser?.uid, newChatSearch]);

  const startVoice = useCallback(async () => {
    if (!currentUser) {
      onSignIn();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.start();
      recorderRef.current = recorder;
      recSecRef.current = 0;
      setRecSec(0);
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        recSecRef.current += 1;
        setRecSec(recSecRef.current);
      }, 1000);
    } catch {
      showTempNotice('Mikrofon icazəsi verilmədi.');
    }
  }, [currentUser, onSignIn, showTempNotice]);

  const stopVoice = useCallback(
    async (discard = false) => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      const dur = Math.max(1, recSecRef.current);
      setRecording(false);
      recSecRef.current = 0;
      setRecSec(0);
      const rec = recorderRef.current;
      recorderRef.current = null;
      if (!rec) return;
      await new Promise<void>((res) => {
        rec.onstop = () => res();
        try {
          rec.stop();
        } catch {
          res();
        }
      });
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
      if (discard || chunksRef.current.length === 0) return;

      const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
      const dataUrl = await blobToDataUrl(blob);
      const wf = buildDeterministicWaveform(`${Date.now()}`, 24);
      await onSendMessage({
        type: 'voice',
        text: '',
        mediaUrl: dataUrl.length <= MAX_INLINE_BYTES ? dataUrl : '',
        durationSec: Math.min(300, dur),
        waveform: wf,
        storageMode: dataUrl.length <= MAX_INLINE_BYTES ? 'inline' : 'local',
        localBlob: dataUrl.length <= MAX_INLINE_BYTES ? undefined : blob,
      });
    },
    [onSendMessage]
  );

  const handleToggleTranslate = useCallback(
    async (msg: ChatMessage) => {
      if (translatedById[msg.id]) {
        setTranslatedById((prev) => {
          const next = { ...prev };
          delete next[msg.id];
          return next;
        });
        return;
      }
      setTranslatingId(msg.id);
      const res = await translateTextViaServer(msg.text, lang);
      setTranslatingId(null);
      if (res.ok) {
        setTranslatedById((prev) => ({ ...prev, [msg.id]: res.translatedText }));
      } else {
        showTempNotice(res.message);
      }
    },
    [lang, showTempNotice, translatedById]
  );

  const handleSendText = useCallback(
    async (text: string) => {
      await onSendMessage({
        type: 'text',
        text,
        mediaUrl: '',
        durationSec: 0,
        waveform: [],
        storageMode: 'none',
      });
    },
    [onSendMessage]
  );

  const handleStartCall = useCallback(
    async (kind: CallKind) => {
      if (!currentUser) {
        onSignIn();
        return;
      }
      if (!activePartner || callingBusy) return;
      setCallingBusy(true);
      setCallSession({
        direction: 'outgoing',
        phase: 'dialing',
        callId: null,
        kind,
        peerUid: activePartner.uid,
        peerName: activePartner.name,
        peerAvatar: activePartner.avatar,
        peerPhone: partnerPhone,
      });
      const res = await inviteCall({
        targetUid: activePartner.uid,
        targetName: activePartner.name,
        callerName: currentUser.displayName,
        callerAvatar: currentUser.avatarUrl,
        kind,
      });
      setCallingBusy(false);

      if (!res.ok) {
        setCallSession((prev) =>
          prev ? { ...prev, phase: 'ended', statusText: res.message } : null
        );
        return;
      }
      if (!res.recipientOnline || !res.callId) {
        setCallSession((prev) =>
          prev && prev.direction === 'outgoing'
            ? {
                ...prev,
                phase: 'offline',
                peerPhone: res.targetPhone || partnerPhone,
                statusText: res.message || 'İstifadəçi hazırda onlayn deyil.',
              }
            : prev
        );
        return;
      }
      setCallSession((prev) =>
        prev && prev.direction === 'outgoing'
          ? {
              ...prev,
              phase: 'ringing',
              callId: res.callId || null,
              peerPhone: res.targetPhone || partnerPhone,
            }
          : prev
      );
    },
    [activePartner, callingBusy, currentUser, onSignIn, partnerPhone]
  );

  const handleSavePhoneForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneError('');
    setSavingPhone(true);
    const res = await saveMyPhone(phoneInput, phoneVis);
    setSavingPhone(false);
    if (!res.ok) {
      setPhoneError(res.message);
      return;
    }
    setMyPhone(res.record);
    setPhoneInput(res.record?.phone || '');
    setPhoneVis(res.record?.visibility || 'everyone');
    setShowPhoneModal(false);
    showTempNotice(res.record ? 'Telefon nömrəsi yadda saxlandı.' : 'Nömrə silindi.');
  };

  const handleRemovePhone = async () => {
    setSavingPhone(true);
    setPhoneError('');
    const res = await saveMyPhone('', 'hidden');
    setSavingPhone(false);
    if (!res.ok) {
      setPhoneError(res.message);
      return;
    }
    setMyPhone(null);
    setPhoneInput('');
    setShowPhoneModal(false);
    showTempNotice('Telefon nömrəsi silindi.');
  };

  const callModalElement = callSession ? (
    <MessageCallModal
      session={callSession}
      acceptedSignal={acceptedSignal}
      incomingSignal={incomingSignal}
      onUpdateSession={setCallSession}
      onClose={() => {
        setCallSession(null);
        setAcceptedSignal(null);
        setIncomingSignal(null);
      }}
    />
  ) : null;

  // New chat overlay
  if (showNewChat) {
    return (
      <div className="qz-page-enter min-h-[100dvh] bg-[#0a0e17] pt-[env(safe-area-inset-top,0px)] pb-[max(2rem,env(safe-area-inset-bottom,0px))]">
        {callModalElement}
        <div className="max-w-2xl mx-auto px-4 pt-3 space-y-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                setShowNewChat(false);
                setNewChatSearch('');
              }}
              aria-label="Back"
              className="w-10 h-10 rounded-xl bg-[#151c2b] border border-white/[0.08] flex items-center justify-center text-white cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h1 className="font-display text-lg font-bold text-white">{s.newChat}</h1>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#6f7b91] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={newChatSearch}
              onChange={(e) => setNewChatSearch(e.target.value)}
              placeholder={s.searchUser}
              className="w-full min-h-[42px] pl-10 pr-4 rounded-full bg-[#151c2b] border border-white/[0.08] text-sm text-white placeholder:text-[#6f7b91] focus:outline-none focus:border-[#2f7cf6]"
            />
          </div>

          {!currentUser && (
            <div className="rounded-2xl bg-[#131823] border border-white/[0.08] p-4 flex items-center justify-between gap-3">
              <p className="text-xs text-[#cbd5e1]">Real mesajlaşmaq üçün hesabına daxil ol.</p>
              <button
                onClick={onSignIn}
                className="min-h-[36px] px-4 rounded-full qz-blue-btn text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                {s.signIn}
              </button>
            </div>
          )}

          <div className="space-y-1 pt-1">
            {filteredNewChatProfiles.length === 0 ? (
              <p className="text-xs text-[#8b95a7] px-1 py-8 text-center">
                Hələ qeydiyyatdan keçmiş istifadəçi tapılmadı.
              </p>
            ) : (
              filteredNewChatProfiles.map((p) => (
                <div key={p.uid} className="flex items-center justify-between gap-3 py-2.5 px-1">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar src={p.avatarUrl} name={p.displayName} size="md" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">{p.displayName}</div>
                      <div className="text-xs text-[#8b95a7] truncate">@{p.handle}</div>
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      if (!currentUser) {
                        onSignIn();
                        return;
                      }
                      setShowNewChat(false);
                      setNewChatSearch('');
                      await onStartConversation(p);
                    }}
                    className="min-h-[34px] px-4 rounded-full bg-[#192234] border border-white/10 text-xs font-semibold text-white hover:bg-[#2563eb] hover:text-white transition-colors cursor-pointer shrink-0"
                  >
                    {s.write}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  // Active Real Chat Thread
  if (activeConv && activePartner) {
    const partnerProfile = allProfiles.find((p) => p.uid === activePartner.uid) || null;

    return (
      <div className="qz-page-enter fixed inset-0 z-50 bg-[#0a0e17] flex flex-col pt-[env(safe-area-inset-top,0px)]">
        {callModalElement}
        <div className="flex-1 min-h-0 flex flex-col max-w-2xl w-full mx-auto">
          {/* Chat Header with Audio Call, Video Call & Optional shared tel: link */}
          <header className="h-16 px-3 border-b border-white/[0.08] bg-[#101522] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => onSelectConversation(null)}
                aria-label="Back"
                className="min-h-[42px] min-w-[42px] flex items-center justify-center text-white cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => onOpenProfile?.(activePartner.uid)}
                className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
              >
                <Avatar src={activePartner.avatar} name={activePartner.name} size="sm" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate flex items-center gap-1 min-w-0">
                    <span className="truncate">{activePartner.name}</span>
                    {getCountryFlag(countryByUid?.[activePartner.uid]) && (
                      <span className="shrink-0 leading-none">
                        {getCountryFlag(countryByUid?.[activePartner.uid])}
                      </span>
                    )}
                  </div>
                  {partnerPhone ? (
                    <div className="text-[11px] text-emerald-400 truncate tabular-nums">
                      {partnerPhone.phone}
                    </div>
                  ) : (
                    partnerProfile?.handle && (
                      <div className="text-[11px] text-[#8b95a7] truncate">
                        @{partnerProfile.handle}
                      </div>
                    )
                  )}
                </div>
              </button>
            </div>

            {/* Right: Optional direct tel: call + real Audio Call + Video Call */}
            <div className="flex items-center gap-1.5 shrink-0">
              {partnerPhone && (
                <a
                  href={`tel:${partnerPhone.telUri}`}
                  title={`Nömrə ilə zəng et: ${partnerPhone.phone}`}
                  aria-label="Nömrə ilə zəng et"
                  className="w-9 h-9 rounded-full bg-emerald-500/18 border border-emerald-400/35 text-emerald-300 hover:bg-emerald-500/28 flex items-center justify-center transition-colors"
                >
                  <PhoneCall className="w-4 h-4" />
                </a>
              )}
              <button
                type="button"
                disabled={callingBusy}
                onClick={() => void handleStartCall('audio')}
                title="Səsli zəng"
                aria-label="Səsli zəng"
                className="w-9 h-9 rounded-full bg-[#1a2234] border border-white/[0.08] text-[#cbd5e1] hover:text-sky-300 hover:border-sky-400/40 flex items-center justify-center cursor-pointer transition-colors disabled:opacity-50"
              >
                <Phone className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={callingBusy}
                onClick={() => void handleStartCall('video')}
                title="Görüntülü zəng"
                aria-label="Görüntülü zəng"
                className="w-9 h-9 rounded-full bg-[#1a2234] border border-white/[0.08] text-[#cbd5e1] hover:text-sky-300 hover:border-sky-400/40 flex items-center justify-center cursor-pointer transition-colors disabled:opacity-50"
              >
                <Video className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Messages body */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 overscroll-contain">
            {notice && (
              <div className="text-center">
                <span className="inline-block px-3 py-1.5 rounded-xl bg-[#151c2b] border border-[#2f7cf6]/30 text-xs text-[#38bdf8]">
                  {notice}
                </span>
              </div>
            )}

            {messages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-center py-12">
                <p className="text-xs text-[#8b95a7]">Söhbətə başlamaq üçün ilk mesajını yaz.</p>
              </div>
            ) : (
              messages.map((msg) => (
                <MessageRow
                  key={msg.id}
                  msg={msg}
                  mine={currentUser ? msg.senderId === currentUser.uid : false}
                  lang={lang}
                  translatedText={translatedById[msg.id]}
                  isTranslating={translatingId === msg.id}
                  onToggleTranslate={handleToggleTranslate}
                  onDelete={onDeleteMessage}
                />
              ))
            )}
            <div ref={bottomRef} />
          </div>

          {/* Composer */}
          <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] bg-[#101522] border-t border-white/[0.08]">
            <input
              ref={photoRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                const check = await validateUploadedFile(f, 'image');
                if (!check.ok) {
                  if (currentUser) {
                    void recordSecurityEvent({
                      actorId: currentUser.uid,
                      eventType: 'malicious_file',
                      severity: 'warning',
                      summary: `Mesajda şəkil faylı bloklandı: ${check.reason || f.name}`,
                    });
                  }
                  return;
                }
                const data = await compressImageToDataUrl(f, 760);
                await onSendMessage({
                  type: 'photo',
                  text: '',
                  mediaUrl: data,
                  durationSec: 0,
                  waveform: [],
                  storageMode: 'inline',
                });
              }}
            />
            <input
              ref={videoRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime,video/x-m4v"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                const check = await validateUploadedFile(f, 'video');
                if (!check.ok) {
                  if (currentUser) {
                    void recordSecurityEvent({
                      actorId: currentUser.uid,
                      eventType: 'malicious_file',
                      severity: 'warning',
                      summary: `Mesajda video faylı bloklandı: ${check.reason || f.name}`,
                    });
                  }
                  return;
                }
                const meta = await extractVideoMeta(f);
                await onSendMessage({
                  type: 'video',
                  text: '',
                  mediaUrl: '',
                  durationSec: Math.min(300, meta.durationSec),
                  waveform: [],
                  storageMode: 'local',
                  localBlob: f,
                });
              }}
            />
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.txt,.csv,.doc,.docx,image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                const ext = (f.name.split('.').pop() || '').toLowerCase();
                if (
                  ['exe', 'apk', 'sh', 'bat', 'js', 'html', 'svg', 'php', 'msi', 'scr', 'vbs'].includes(
                    ext
                  )
                ) {
                  if (currentUser) {
                    void recordSecurityEvent({
                      actorId: currentUser.uid,
                      eventType: 'malicious_file',
                      severity: 'warning',
                      summary: `Mesajda təhlükəli fayl növü bloklandı (.${ext})`,
                    });
                  }
                  return;
                }
                void onSendMessage({
                  type: 'text',
                  text: `📎 ${f.name.slice(0, 80)}`,
                  mediaUrl: '',
                  durationSec: 0,
                  waveform: [],
                  storageMode: 'none',
                });
              }}
            />

            <ChatComposer
              placeholder={s.messagePlaceholder}
              recording={recording}
              recSec={recSec}
              onSendText={handleSendText}
              onOpenAttach={() => setShowAttach(true)}
              onStartVoice={startVoice}
              onStopVoice={stopVoice}
            />
          </div>

          {/* Attach Bottom Sheet */}
          {showAttach && (
            <div
              className="fixed inset-0 z-60 bg-black/65 flex items-end justify-center"
              onClick={() => setShowAttach(false)}
            >
              <div
                className="w-full max-w-md bg-[#121826] border-t border-white/10 rounded-t-[24px] p-5 pb-safe space-y-3"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="w-10 h-1 bg-white/20 rounded-full mx-auto" />
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">{s.attachSend}</h3>
                  <button
                    onClick={() => setShowAttach(false)}
                    className="text-[#8b95a7] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="space-y-1">
                  {[
                    { label: s.photo, icon: ImageIcon, action: () => photoRef.current?.click() },
                    { label: s.video, icon: Film, action: () => videoRef.current?.click() },
                    ...(featuredShort
                      ? [
                          {
                            label: s.shareShort,
                            icon: Zap,
                            action: () => {
                              void onSendMessage({
                                type: 'text',
                                text: `⚡ ${featuredShort.title} — ${window.location.origin}/?short=${featuredShort.id}`,
                                mediaUrl: '',
                                durationSec: 0,
                                waveform: [],
                                storageMode: 'none',
                              });
                            },
                          },
                        ]
                      : []),
                    { label: s.voiceMessage, icon: Mic, action: () => startVoice() },
                    { label: s.file, icon: Paperclip, action: () => fileRef.current?.click() },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        onClick={() => {
                          setShowAttach(false);
                          item.action();
                        }}
                        className="w-full p-3 rounded-xl hover:bg-white/[0.05] flex items-center gap-3.5 text-sm text-white cursor-pointer"
                      >
                        <Icon className="w-5 h-5 text-[#38bdf8]" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Inbox List View — Full Screen (Real Firestore Conversations Only)
  return (
    <div className="qz-page-enter min-h-[100dvh] bg-[#0a0e17] pt-[env(safe-area-inset-top,0px)] pb-[max(2rem,env(safe-area-inset-bottom,0px))]">
      {callModalElement}
      <div className="max-w-2xl mx-auto px-4 pt-3 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="Geri qayıt"
                className="w-10 h-10 rounded-xl bg-[#151c2b] border border-white/[0.08] flex items-center justify-center text-white cursor-pointer hover:bg-[#1c263b] shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h1 className="font-display text-2xl font-bold text-white truncate">{s.messages}</h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {currentUser && (
              <button
                type="button"
                onClick={() => {
                  setPhoneError('');
                  setPhoneInput(myPhone?.phone || '');
                  setPhoneVis(myPhone?.visibility || 'everyone');
                  setShowPhoneModal(true);
                }}
                title="İstəyə görə nömrə əlavə et"
                className={`min-h-[36px] px-3 rounded-full border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  myPhone
                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                    : 'bg-[#151c2b] border-white/[0.09] text-[#cbd5e1] hover:text-white'
                }`}
              >
                <Phone className="w-3.5 h-3.5" />
                <span>{myPhone ? 'Nömrəm' : 'Nömrə'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowNewChat(true)}
              className="min-h-[36px] px-3.5 rounded-full qz-blue-btn text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{s.newChat}</span>
            </button>
          </div>
        </div>

        {notice && (
          <div className="rounded-xl bg-[#151c2b] border border-[#2f7cf6]/30 px-3.5 py-2 text-xs text-[#38bdf8]">
            {notice}
          </div>
        )}

        {/* Search */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#6f7b91] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={s.searchChat}
            className="w-full min-h-[42px] pl-10 pr-4 rounded-full bg-[#151c2b] border border-white/[0.07] text-sm text-white placeholder:text-[#6f7b91] focus:outline-none focus:border-[#2f7cf6]"
          />
        </div>

        {/* Real 24-hour Status / Stories row (hidden when none exist) */}
        {activeStories.length > 0 && (
          <div className="flex items-center gap-3.5 overflow-x-auto no-scrollbar py-1">
            {activeStories.map((st, idx) => (
              <button
                key={st.id}
                onClick={() => setStoryViewerIdx(idx)}
                className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Avatar
                  src={st.authorAvatarUrl}
                  name={st.authorName}
                  size="md"
                  hasStory
                  storySeen={seenStoryIds.has(st.id)}
                />
                <span className="text-[11px] text-[#cbd5e1] max-w-[56px] truncate">
                  {st.authorName.split(' ')[0]}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Filter tabs */}
        <div className="flex items-center gap-2">
          {(
            [
              { id: 'all', label: s.all },
              { id: 'unread', label: s.unread },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setInboxFilter(tab.id)}
              className={`min-h-[34px] px-4 rounded-full text-xs font-semibold cursor-pointer ${
                inboxFilter === tab.id
                  ? 'bg-white text-[#0a0e17]'
                  : 'bg-[#151c2b] text-[#9aa4b5] border border-white/[0.07]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Conversations list */}
        {!currentUser ? (
          <div className="rounded-2xl bg-[#131823] border border-white/[0.07] py-12 px-6 text-center space-y-3">
            <MessageCircle className="w-8 h-8 text-[#38bdf8] mx-auto" />
            <p className="text-sm font-semibold text-white">Mesajlar üçün daxil ol</p>
            <p className="text-xs text-[#8b95a7]">
              Real istifadəçilərlə yazışmaq və zəng etmək üçün hesabına daxil ol.
            </p>
            <button
              onClick={onSignIn}
              className="min-h-[38px] px-5 rounded-full qz-blue-btn text-white text-xs font-semibold cursor-pointer"
            >
              {s.signIn}
            </button>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {filteredConversations.map((conv) => {
              const partner = getPartner(conv);
              const isUnread = Boolean(
                conv.lastMessageSenderId && conv.lastMessageSenderId !== currentUser.uid
              );
              return (
                <ConversationRow
                  key={conv.id}
                  id={conv.id}
                  partnerName={partner.name}
                  partnerFlag={getCountryFlag(countryByUid?.[partner.uid])}
                  partnerAvatar={partner.avatar}
                  preview={conv.lastMessageText || conv.lastMessageType}
                  timeText={formatRelativeTime(conv.lastMessageAt)}
                  isUnread={isUnread}
                  onSelect={(id) => onSelectConversation(id)}
                />
              );
            })}

            {filteredConversations.length === 0 && (
              <div className="py-12 text-center space-y-3">
                <p className="text-xs text-[#6f7b91]">
                  {inboxFilter === 'unread' ? 'Oxunmamış mesaj yoxdur.' : 'Hələ söhbət yoxdur.'}
                </p>
                {inboxFilter === 'all' && (
                  <button
                    onClick={() => setShowNewChat(true)}
                    className="min-h-[36px] px-4 rounded-full qz-blue-btn text-white text-xs font-semibold cursor-pointer"
                  >
                    {s.newChat}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Optional Phone Number Modal */}
        {showPhoneModal && (
          <div
            className="fixed inset-0 z-70 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowPhoneModal(false)}
          >
            <form
              onSubmit={handleSavePhoneForm}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-[#121826] border border-white/12 p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-[#38bdf8]" />
                  <h2 className="text-sm font-bold text-white">Əlaqə nömrəsi (istəyə görə)</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPhoneModal(false)}
                  aria-label="Bağla"
                  className="text-[#8b95a7] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-[#8b95a7] leading-relaxed">
                Bu hissə tamamilə istəyə görədir. Nömrənizi əlavə etsəniz və görünür seçsəniz,
                mesajlaşdığınız şəxslər sizə birbaşa nömrə ilə zəng edə bilər.
              </p>

              <div className="space-y-2">
                <label className="block text-[11px] font-semibold text-[#cbd5e1]">
                  Telefon nömrəsi
                </label>
                <input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value);
                    if (phoneError) setPhoneError('');
                  }}
                  placeholder="+994 50 123 45 67"
                  maxLength={24}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0a0e17] border border-white/12 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#2f7cf6]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPhoneVis('everyone')}
                  className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                    phoneVis === 'everyone'
                      ? 'bg-[#2563eb]/20 border-[#38bdf8]/55 text-white'
                      : 'bg-[#0a0e17] border-white/10 text-[#8b95a7]'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Görünür</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPhoneVis('hidden')}
                  className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                    phoneVis === 'hidden'
                      ? 'bg-amber-500/20 border-amber-400/55 text-amber-200'
                      : 'bg-[#0a0e17] border-white/10 text-[#8b95a7]'
                  }`}
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Gizli</span>
                </button>
              </div>

              {phoneError && (
                <p className="text-xs text-rose-300 bg-rose-500/15 border border-rose-400/30 rounded-xl px-3 py-2">
                  {phoneError}
                </p>
              )}

              <div className="flex items-center gap-2 pt-1">
                {myPhone && (
                  <button
                    type="button"
                    disabled={savingPhone}
                    onClick={() => void handleRemovePhone()}
                    className="min-h-[40px] px-3.5 rounded-xl bg-rose-500/18 border border-rose-400/35 text-rose-200 text-xs font-semibold cursor-pointer hover:bg-rose-500/28 disabled:opacity-50"
                  >
                    Sil
                  </button>
                )}
                <button
                  type="submit"
                  disabled={savingPhone}
                  className="flex-1 min-h-[40px] rounded-xl qz-blue-btn text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {savingPhone && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Yadda saxla</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {storyViewerIdx !== null && (
          <StoryViewer
            stories={activeStories}
            initialIndex={storyViewerIdx}
            currentUid={currentUser?.uid || null}
            onClose={() => setStoryViewerIdx(null)}
            onMarkSeen={onMarkStorySeen}
            onDelete={onDeleteStory}
          />
        )}
      </div>
    </div>
  );
};
