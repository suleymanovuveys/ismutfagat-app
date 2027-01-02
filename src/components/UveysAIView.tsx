import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  BookOpen,
  Brain,
  CalendarClock,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Crown,
  Film,
  Globe,
  History,
  Image as ImageIcon,
  Languages,
  MessageSquare,
  Mic,
  MicOff,
  Plus,
  RotateCcw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Square,
  SquarePen,
  Trash2,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import type {
  ChannelItem,
  PublicProfile,
  StoryItem,
  VideoComment,
  VideoItem,
} from '../types';
import {
  type BannedAccountRecord,
  type ModerationLogEntry,
  type UveysChatAction,
  type UveysChatMessage,
} from '../lib/moderationStore';
import {
  type UveysChatThread,
  clearAllAccountThreads,
  deleteAccountThread,
  loadAccountMemory,
  loadAccountThreads,
  saveAccountMemory,
  upsertAccountThread,
} from '../lib/uveysChatHistory';
import {
  type ProCurrency,
  type ScheduledAiMessage,
  UVEYS_PRO_PRICES,
} from '../lib/proStore';
import { pickStyleFromPrompt } from '../lib/imageRenderer';
import {
  type DiagnosticIssue,
  type ModerationFinding,
  type ModerationResult,
  type UveysChatMemory,
  answerUveysQuestion,
  answerUveysQuestionAsync,
  moderateContent,
} from '../lib/uveysAiEngine';
import { getHebrewRefusal, isHebrewBlocked } from '../lib/uveysMultilingual';
import {
  askUveysBrain,
  fetchUveysHealth,
  isExplicitWebSearch,
  isNonSearchChatMessage,
  searchUveysWeb,
  shouldAutoSearchWeb,
  streamUveysBrain,
  type UveysAiMode,
  type UveysHistoryTurn,
  type UveysImageAttachment,
} from '../lib/uveysServerClient';
import { type AppLang, t } from '../lib/i18n';
import { Avatar } from './Avatar';
import { InlineGeneratedImageCard, InlinePhotoEditorCard } from './UveysInlineImageCards';
import { UveysAILogo } from './UveysAILogo';
import { UveysVideoStudioModal } from './UveysVideoStudioModal';

interface UveysAIViewProps {
  currentUser: PublicProfile | null;
  videos: VideoItem[];
  stories: StoryItem[];
  channels: ChannelItem[];
  profiles: PublicProfile[];
  commentsByVideo: Record<string, VideoComment[]>;
  diagnostics: DiagnosticIssue[];
  violations: ModerationFinding[];
  bannedAccounts: BannedAccountRecord[];
  moderationLogs: ModerationLogEntry[];
  lang: string;
  isDark: boolean;
  isPro: boolean;
  proCurrency: ProCurrency;
  scheduledMessages: ScheduledAiMessage[];
  onChangeProCurrency: (currency: ProCurrency) => void;
  onActivatePro: () => void;
  onDeactivatePro: () => void;
  onScheduleMessage: (payload: {
    recipient: PublicProfile;
    text: string;
    sendAtMs: number;
  }) => boolean;
  onDeleteScheduled: (id: string) => void;
  onSendScheduledNow: (item: ScheduledAiMessage) => Promise<void>;
  onOpenScheduledConversation?: (item: ScheduledAiMessage) => void;
  onRequireAuth?: () => void;
  onRunScan: () => void;
  onFixIssue: (issue: DiagnosticIssue) => Promise<void>;
  onFixAllIssues: () => Promise<number>;
  onBanAndPurgeViolation: (finding: ModerationFinding) => Promise<void>;
  onUnbanAccount: (uid: string) => void;
  onClearLogs: () => void;
  onNotify?: (text: string) => void;
  onBack?: () => void;
}

function makeThreadId(): string {
  return `thr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function renderInlineMarkdown(text: string): React.ReactNode {
  const segments = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g);
  return segments.map((seg, idx) => {
    if (seg.startsWith('**') && seg.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {seg.slice(2, -2)}
        </strong>
      );
    }
    if (seg.startsWith('`') && seg.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded-md bg-white/[0.08] font-mono text-[12px] text-[#38bdf8] break-all"
        >
          {seg.slice(1, -1)}
        </code>
      );
    }
    if (seg.startsWith('*') && seg.endsWith('*') && seg.length > 2) {
      return (
        <em key={idx} className="italic opacity-85">
          {seg.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{seg}</React.Fragment>;
  });
}

const CodeBlockCard: React.FC<{ codeLang: string; codeBody: string }> = ({
  codeLang,
  codeBody,
}) => {
  const [copied, setCopied] = useState(false);
  const cleanCode = codeBody.replace(/\n$/, '');
  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(cleanCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // ignore
    }
  };
  return (
    <div className="my-2 rounded-xl overflow-hidden bg-[#0a0f1c] border border-white/[0.09] text-left">
      <div className="px-3 py-1.5 bg-white/[0.04] border-b border-white/[0.06] flex items-center justify-between gap-2">
        <span className="text-[10px] font-mono uppercase tracking-wider text-[#94a3b8]">
          {codeLang || 'kod'}
        </span>
        <button
          type="button"
          onClick={handleCopyCode}
          className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#cbd5e1] hover:text-white cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-400" />
              <span className="text-emerald-400">Kopyalandı</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>Kopyala</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-[12px] leading-relaxed font-mono text-[#e2e8f0]">
        <code>{cleanCode}</code>
      </pre>
    </div>
  );
};

function renderRichText(text: string): React.ReactNode {
  const normalized = text.replace(/\r\n/g, '\n');
  const blocks = normalized.split(/(```[\w-]*\n[\s\S]*?```)/g);
  return blocks.map((block, bIdx) => {
    if (block.startsWith('```') && block.endsWith('```')) {
      const inner = block.slice(3, -3);
      const newlineIdx = inner.indexOf('\n');
      const codeLang = newlineIdx > -1 ? inner.slice(0, newlineIdx).trim() : '';
      const codeBody = newlineIdx > -1 ? inner.slice(newlineIdx + 1) : inner;
      return <CodeBlockCard key={`code_${bIdx}`} codeLang={codeLang} codeBody={codeBody} />;
    }

    const lines = block.split('\n');
    const nodes: React.ReactNode[] = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      // Markdown Table detection
      if (
        line.includes('|') &&
        i + 1 < lines.length &&
        /^\s*\|?[\s:-]+\|[\s|:-]+\|?\s*$/.test(lines[i + 1])
      ) {
        const parseRow = (r: string) =>
          r
            .trim()
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((c) => c.trim());
        const headers = parseRow(line);
        const rows: string[][] = [];
        let j = i + 2;
        while (j < lines.length && lines[j].includes('|') && lines[j].trim().length > 0) {
          rows.push(parseRow(lines[j]));
          j += 1;
        }
        nodes.push(
          <div
            key={`tbl_${bIdx}_${i}`}
            className="my-2 overflow-x-auto rounded-xl border border-white/[0.1] bg-[#0a0f1c]"
          >
            <table className="w-full text-left text-[12px] border-collapse">
              <thead>
                <tr className="bg-white/[0.05] border-b border-white/[0.08]">
                  {headers.map((h, hi) => (
                    <th key={hi} className="px-2.5 py-1.5 font-semibold text-white whitespace-nowrap">
                      {renderInlineMarkdown(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, ri) => (
                  <tr key={ri} className="border-b border-white/[0.05] last:border-b-0">
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-2.5 py-1.5 text-[#cbd5e1] align-top">
                        {renderInlineMarkdown(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        i = j - 1;
        continue;
      }

      const headingMatch = line.match(/^(#{1,4})\s+(.*)$/);
      const bulletMatch = line.match(/^\s*[-*•]\s+(.*)$/);
      const numMatch = line.match(/^\s*(\d+)\.\s+(.*)$/);
      const quoteMatch = line.match(/^\s*>\s?(.*)$/);
      const isLast = i === lines.length - 1;

      if (headingMatch) {
        nodes.push(
          <div
            key={`h_${bIdx}_${i}`}
            className="font-semibold text-white text-[14px] mt-2 mb-0.5 leading-snug"
          >
            {renderInlineMarkdown(headingMatch[2])}
          </div>
        );
      } else if (bulletMatch) {
        nodes.push(
          <div key={`li_${bIdx}_${i}`} className="flex items-start gap-2 pl-1 my-0.5">
            <span className="text-[#38bdf8] leading-relaxed select-none">•</span>
            <span className="flex-1 min-w-0">{renderInlineMarkdown(bulletMatch[1])}</span>
          </div>
        );
      } else if (numMatch) {
        nodes.push(
          <div key={`ol_${bIdx}_${i}`} className="flex items-start gap-2 pl-0.5 my-0.5">
            <span className="text-[#38bdf8] font-semibold text-[12px] tabular-nums min-w-[16px] leading-relaxed select-none">
              {numMatch[1]}.
            </span>
            <span className="flex-1 min-w-0">{renderInlineMarkdown(numMatch[2])}</span>
          </div>
        );
      } else if (quoteMatch) {
        nodes.push(
          <div
            key={`bq_${bIdx}_${i}`}
            className="my-1 pl-3 border-l-2 border-[#38bdf8]/60 text-[#cbd5e1] italic"
          >
            {renderInlineMarkdown(quoteMatch[1])}
          </div>
        );
      } else {
        nodes.push(
          <React.Fragment key={`ln_${bIdx}_${i}`}>
            {renderInlineMarkdown(line)}
            {!isLast && '\n'}
          </React.Fragment>
        );
      }
    }
    return <React.Fragment key={`blk_${bIdx}`}>{nodes}</React.Fragment>;
  });
}

function stripMarkdownForCopy(text: string): string {
  return text
    .replace(/```[\w-]*\n?/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/^#{1,4}\s+/gm, '');
}

function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString('az-AZ', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function toDatetimeLocalValue(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function extractImagePrompt(text: string): string | null {
  const norm = text.trim();
  if (/(?:nec[əe]|nece|n[əe]c[əe]|how\s+to|qayda|öyrət|oyret|izah)/i.test(norm)) {
    return null;
  }
  const hit =
    /(?:şəkil|sekil|foto|rəsm|resm|şəkl|sekl)\s*(?:yarat|düzəlt|duzelt|duzet|çək|cek|hazırla|hazirla)/i.test(
      norm
    ) ||
    /(?:yarat|düzəlt|duzelt|duzet|çək|cek)\s*(?:şəkil|sekil|foto|rəsm|resm)/i.test(norm);
  if (!hit) return null;
  const cleaned = norm
    .replace(
      /(?:şəkil|sekil|foto|rəsm|resm|şəkl|sekl|yarat|düzəlt|duzelt|duzet|çək|cek|hazırla|hazirla|mənə|mene|bir|istəyirəm|isteyirem|üçün|ucun)/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length >= 2 ? cleaned : 'Bakı gecə şəhəri';
}

const AI_MESSAGE_TEMPLATES = [
  (name: string) => `Salam ${name}! Necəsən? Vaxtın olanda danışaq.`,
  (name: string) => `${name}, bu gün üçün xoş və uğurlu gün arzulayıram!`,
  (name: string) => `Salam ${name}, yeni videonu izlədim — çox yaxşı alınıb!`,
  (name: string) => `${name}, xatırlatma: danışdığımız işə bu gün baxaq.`,
];

export const UveysAIView: React.FC<UveysAIViewProps> = ({
  currentUser,
  videos,
  stories,
  channels,
  profiles,
  diagnostics,
  violations,
  bannedAccounts,
  moderationLogs,
  lang,
  isDark,
  isPro,
  proCurrency,
  scheduledMessages,
  onChangeProCurrency,
  onActivatePro,
  onDeactivatePro,
  onScheduleMessage,
  onDeleteScheduled,
  onSendScheduledNow,
  onOpenScheduledConversation,
  onRequireAuth,
  onRunScan,
  onFixIssue,
  onFixAllIssues,
  onBanAndPurgeViolation,
  onUnbanAccount,
  onClearLogs,
  onNotify,
  onBack,
}) => {
  const s = t((lang as AppLang) || 'az');
  const [showPro, setShowPro] = useState(false);
  const [showUveysSettings, setShowUveysSettings] = useState(false);
  const [showVideoStudio, setShowVideoStudio] = useState(false);
  const [aiMode, setAiMode] = useState<UveysAiMode>('general');
  const [listeningVoice, setListeningVoice] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const speechRecRef = useRef<{ stop?: () => void } | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [pendingPhoto, setPendingPhoto] = useState<{
    dataUrl: string;
    mimeType: string;
    dataBase64: string;
    fileName: string;
  } | null>(null);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [loadingMode, setLoadingMode] = useState<'idle' | 'chat' | 'search'>('idle');
  const [webSearchMode, setWebSearchMode] = useState(false);
  const [showQuickDrawer, setShowQuickDrawer] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [fixingAll, setFixingAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [testText, setTestText] = useState('');
  const [testResult, setTestResult] = useState<ModerationResult | null>(null);
  const accountUid = currentUser?.uid || null;
  const [showHistory, setShowHistory] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [threads, setThreads] = useState<UveysChatThread[]>(() => loadAccountThreads(accountUid));
  const [activeThreadId, setActiveThreadId] = useState<string>(() => makeThreadId());
  const [memory, setMemory] = useState<UveysChatMemory>(() => loadAccountMemory(accountUid));
  const [messages, setMessages] = useState<UveysChatMessage[]>([]);
  const lastAccountUidRef = useRef<string | null>(accountUid);

  // Pro Scheduler Form State
  const recipients = useMemo(
    () => profiles.filter((p) => !currentUser || p.uid !== currentUser.uid),
    [profiles, currentUser]
  );
  const [selectedRecipientUid, setSelectedRecipientUid] = useState<string>(
    () => recipients[0]?.uid || ''
  );
  const [schedText, setSchedText] = useState('');
  const [schedDateTime, setSchedDateTime] = useState<string>(() =>
    toDatetimeLocalValue(Date.now() + 5 * 60 * 1000)
  );
  const [schedError, setSchedError] = useState<string | null>(null);
  const [sendingItemId, setSendingItemId] = useState<string | null>(null);
  const [templateIdx, setTemplateIdx] = useState(0);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const reqIdRef = useRef(0);
  const msgSeqRef = useRef(0);
  const serverChatCooldownUntilRef = useRef(0);

  useEffect(() => {
    let active = true;
    void fetchUveysHealth().then((h) => {
      if (!active || !h) return;
      if (h.chatAvailable === false && (h.retryAfterMs ?? 0) > 0) {
        serverChatCooldownUntilRef.current = Date.now() + (h.retryAfterMs ?? 0);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const nextMsgId = (prefix: string) => {
    msgSeqRef.current += 1;
    return `${prefix}_${Date.now()}_${msgSeqRef.current}`;
  };

  useEffect(() => {
    if (recipients.length === 0) {
      if (selectedRecipientUid) setSelectedRecipientUid('');
      return;
    }
    if (!recipients.some((r) => r.uid === selectedRecipientUid)) {
      setSelectedRecipientUid(recipients[0].uid);
    }
  }, [recipients, selectedRecipientUid]);

  // Strictly isolate UveysAI chats & reset active view when switching accounts
  useEffect(() => {
    if (lastAccountUidRef.current === accountUid) return;
    lastAccountUidRef.current = accountUid;
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    reqIdRef.current += 1;
    setStreamingMsgId(null);
    setThinking(false);
    setLoadingMode('idle');
    setInput('');
    setPendingPhoto(null);
    setShowHistory(false);
    setShowPro(false);
    setShowQuickDrawer(false);
    setActiveThreadId(makeThreadId());
    setMessages([]);
    setThreads(loadAccountThreads(accountUid));
    setMemory(loadAccountMemory(accountUid));
  }, [accountUid]);

  // Persist current conversation into this account's history list
  useEffect(() => {
    if (messages.length === 0) return;
    const updated = upsertAccountThread(accountUid, activeThreadId, messages);
    setThreads(updated);
  }, [accountUid, activeThreadId, messages]);

  useEffect(() => {
    saveAccountMemory(accountUid, memory);
  }, [accountUid, memory]);

  useEffect(() => {
    if (!showPro) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, thinking, showPro]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 108)}px`;
  }, [input]);

  const contextSnapshot = useMemo(
    () => ({
      userDisplayName: currentUser?.displayName || null,
      userHandle: currentUser?.handle || null,
      isSignedIn: Boolean(currentUser),
      videosCount: videos.length,
      longVideosCount: videos.filter((v) => v.kind === 'long').length,
      shortsCount: videos.filter((v) => v.kind === 'short').length,
      storiesCount: stories.length,
      channelsCount: channels.length,
      profilesCount: profiles.length,
      bannedCount: bannedAccounts.length,
      issuesCount: diagnostics.length,
      violationsCount: violations.length,
      lang,
      isDark,
    }),
    [
      currentUser,
      videos,
      stories,
      channels,
      profiles,
      bannedAccounts.length,
      diagnostics.length,
      violations.length,
      lang,
      isDark,
    ]
  );

  const healthScore = useMemo(() => {
    const critical = diagnostics.filter((d) => d.severity === 'critical').length;
    const warning = diagnostics.filter((d) => d.severity === 'warning').length;
    const info = diagnostics.filter((d) => d.severity === 'info').length;
    return Math.max(0, Math.min(100, 100 - critical * 25 - warning * 10 - info * 4));
  }, [diagnostics]);

  const pushMessage = (msg: UveysChatMessage) => {
    setMessages((prev) => [...prev, msg]);
  };

  const sendMessage = async (
    raw: string,
    opts?: { forceWebSearch?: boolean; imageOverride?: UveysImageAttachment; skipUserBubble?: boolean }
  ) => {
    const attached = opts?.imageOverride
      ? { mimeType: opts.imageOverride.mimeType, dataBase64: opts.imageOverride.dataBase64, fileName: 'şəkil', dataUrl: '' }
      : pendingPhoto;
    const rawTrimmed = raw.trim();
    const text = rawTrimmed || (attached ? 'Bu şəkildə nə var? Ətraflı təhlil et və kömək ol.' : '');
    if (!text || thinking) return;

    const currentReqId = ++reqIdRef.current;
    const recentHistory: UveysHistoryTurn[] = messages
      .filter((m) => m.sourceMode !== 'error' && m.text.trim().length > 0 && !isHebrewBlocked(m.text))
      .slice(-8)
      .map((m) => ({
        role: m.role,
        text: m.text.slice(0, 900),
      }));

    const hasImage = Boolean(attached);
    const wantsWebSearch =
      !hasImage &&
      Boolean(
        opts?.forceWebSearch ||
          shouldAutoSearchWeb(text) ||
          (webSearchMode && !isNonSearchChatMessage(text))
      );

    setShowPro(false);
    setShowQuickDrawer(false);
    if (!opts?.skipUserBubble) {
      pushMessage({
        id: nextMsgId('u'),
        role: 'user',
        text: hasImage ? `📷 ${text}` : text,
        createdAtMs: Date.now(),
      });
    }
    setInput('');
    if (!opts?.imageOverride && pendingPhoto) {
      setPendingPhoto(null);
    }
    setThinking(true);
    setLoadingMode(wantsWebSearch ? 'search' : 'chat');

    const lower = text.toLowerCase();

    // 0) Hard block: Hebrew / Israeli language is not supported
    if (isHebrewBlocked(text)) {
      const refusal = getHebrewRefusal(lang || memory.preferredLang || 'az');
      pushMessage({
        id: nextMsgId('a'),
        role: 'assistant',
        badge: refusal.badge,
        text: refusal.text,
        createdAtMs: Date.now(),
      });
      setThinking(false);
      setLoadingMode('idle');
      return;
    }

    // 1) Inline Image Generation right inside the single chat
    const imgPrompt = extractImagePrompt(text);
    if (imgPrompt) {
      pushMessage({
        id: nextMsgId('a'),
        role: 'assistant',
        badge: 'Şəkil Yaradıcı',
        text: `**"${imgPrompt}"** üçün şəkil hazırdır — stili, ölçünü və yazını aşağıdan dəyişib yükləyə bilərsən.`,
        attachment: {
          kind: 'generated_image',
          prompt: imgPrompt,
          style: pickStyleFromPrompt(imgPrompt),
          aspect: '1:1',
          overlayText: imgPrompt.length <= 28 ? imgPrompt : '',
          seed: Math.floor(Math.random() * 9999),
        },
        createdAtMs: Date.now(),
      });
      setThinking(false);
      setLoadingMode('idle');
      return;
    }

    // 2) Inline Diagnostics & Auto-Fix card (only for app/system error intents)
    if (
      /(diaqnostika|sağlamlıq\s*yoxla|saglamliq\s*yoxla|sistem(?:i|də|de)?\s*(?:yoxla|düzəlt|duzelt|təmir|temir)|tətbiq(?:i|də|de)?\s*(?:xəta|xeta|problem|bug)|tetbiq(?:i|de)?\s*(?:xeta|problem|bug)|səhvləri\s*(?:yoxla|düzəlt)|sehvleri\s*(?:yoxla|duzelt)|xətaları\s*(?:yoxla|düzəlt)|xetalari\s*(?:yoxla|duzelt)|qaimz[əe]ki.*(?:xəta|xeta|bug|problem))/i.test(
        lower
      ) &&
      !/(söz|soz|mətn|metn|yazı|yazi|cümlə|cumle|nədir|nedir|nə\s*deməkdir|tarixdə)/.test(lower)
    ) {
      onRunScan();
      pushMessage({
        id: nextMsgId('a'),
        role: 'assistant',
        badge: 'Canlı Diaqnostika',
        text: 'Canlı skan yeniləndi — nəticəyə və düzəliş düymələrinə aşağıdakı kartdan baxa bilərsən.',
        attachment: { kind: 'diagnostics' },
        createdAtMs: Date.now(),
      });
      setThinking(false);
      setLoadingMode('idle');
      return;
    }

    // 3) Inline Moderation & 18+ Safety card (Free for everyone — strict triggers so normal questions aren't hijacked)
    if (
      /(porno|porn|18\+|nsfw|moderasiya|porno\s*skan|qayda\s*skan|qayda\s*pozuntu|pozuntu\s*skan|bloklanm[ıi]ş\s*hesab|bloklanmis\s*hesab|qayda\s*test)/i.test(
        lower
      )
    ) {
      onRunScan();
      pushMessage({
        id: nextMsgId('a'),
        role: 'assistant',
        badge: 'Hamı üçün pulsuz qoruma',
        text: 'Porno və 18+ qoruyucusu aktivdir və bütün istifadəçilər üçün pulsuzdur. Canlı skan nəticəsinə və test alətinə aşağıdan baxa bilərsən.',
        attachment: { kind: 'moderation' },
        createdAtMs: Date.now(),
      });
      setThinking(false);
      setLoadingMode('idle');
      return;
    }

    // 3b) 0ms Deterministic Fast-Path strictly for pure math, units, dates, passwords, and games.
    // All real questions go directly to the AI brain so replies stay accurate and on-topic.
    const explicitSearch = Boolean(opts?.forceWebSearch || isExplicitWebSearch(text));
    const looksLikePureUtility =
      /^[\d\s+\-*/%^():.,=√?]+$/.test(text) ||
      /(?:\d+\s*(?:[-–]?(?:[üu]n|in|nin|nun))?\s*\d+(?:[.,]\d+)?\s*%|kvadrat\s*k[öo]k|k[öo]kalt[ıi]|sqrt\s*\d|\d+\s*(?:[-–]?(?:in|un|nin|nun))?\s*(?:kvadrat[ıi]|kubu)|(?:^|\s)\d+\s*(?:vur|b[öo]l|[üu]st[əe]g[əe]l|[çc][ıi]x)\s*\d+|şifr[əe]\s*yarat|sifre\s*yarat|parol\s*yarat|q[əe]pik\s*at|z[əe]r\s*at|saat\s*ne[çc][əe]|tarix\s*n[əe]dir|bu\s*g[üu]n\s*ay[ıi]n|n[əe]\s*vaxt\s*(?:qurul|yaran|yarad[ıi]l))/i.test(
        text
      );
    if (!hasImage && !explicitSearch && !shouldAutoSearchWeb(text) && looksLikePureUtility) {
      const fastReply = answerUveysQuestion(
        text,
        contextSnapshot,
        diagnostics,
        violations,
        memory,
        { profiles, channels, videos }
      );
      if (fastReply.isDeterministic) {
        if (fastReply.nextMemory) {
          setMemory((prev) => ({ ...prev, ...fastReply.nextMemory, lastUserText: text }));
        } else {
          setMemory((prev) => ({ ...prev, lastUserText: text }));
        }
        pushMessage({
          id: nextMsgId('a'),
          role: 'assistant',
          text: fastReply.text,
          badge: fastReply.badge,
          actions: fastReply.actions,
          sourceMode: 'local',
          createdAtMs: Date.now(),
        });
        setThinking(false);
        setLoadingMode('idle');
        return;
      }
    }

    // 4) Real Internet Search (always open for factual/live queries without asking permission)
    if (wantsWebSearch && !extractImagePrompt(text)) {
      setLoadingMode('search');
      const searchRes = await searchUveysWeb({
        query: text,
        history: recentHistory,
        preferredLang: lang || memory.preferredLang || 'az',
      });
      if (reqIdRef.current !== currentReqId) return;
      if (searchRes.ok) {
        pushMessage({
          id: nextMsgId('a'),
          role: 'assistant',
          badge: 'UveysAI',
          text: searchRes.answer,
          searchQuery: searchRes.query,
          searchedAtMs: searchRes.searchedAtMs,
          sourceMode: 'web',
          createdAtMs: Date.now(),
        });
        setThinking(false);
        setLoadingMode('idle');
        return;
      }

      // Honest refusal for Hebrew or true offline state
      if (searchRes.code === 'HEBREW_BLOCKED' || searchRes.code === 'OFFLINE' || explicitSearch) {
        pushMessage({
          id: nextMsgId('a'),
          role: 'assistant',
          badge:
            searchRes.code === 'HEBREW_BLOCKED'
              ? 'Dil məhdudiyyəti'
              : searchRes.code === 'OFFLINE'
                ? 'İnternet bağlantısı yoxdur'
                : searchRes.code === 'NO_RESULTS'
                  ? 'Nəticə tapılmadı'
                  : 'Axtarış xətası',
          text: searchRes.message,
          sourceMode: 'error',
          createdAtMs: Date.now(),
        });
        setThinking(false);
        setLoadingMode('idle');
        return;
      }
      // For automatic (non-explicit) queries with no web matches or temporary search error,
      // seamlessly continue to the Stage 1 AI Brain instead of showing an error bubble.
    }

    // 5) Stage 1: Real-time Streaming UveysAI Brain (multimodal + mode-routed)
    setLoadingMode('chat');
    try {
      const canCallServerChat = Date.now() >= serverChatCooldownUntilRef.current;
      if (canCallServerChat) {
        const appContextPayload = {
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
        };
        const imagePayload: UveysImageAttachment | undefined = attached
          ? { mimeType: attached.mimeType, dataBase64: attached.dataBase64 }
          : undefined;

        const streamId = nextMsgId('a');
        const abortCtrl = new AbortController();
        streamAbortRef.current = abortCtrl;
        let createdBubble = false;

        const streamRes = await streamUveysBrain(
          {
            message: text,
            history: recentHistory,
            preferredLang: lang || memory.preferredLang || 'az',
            mode: aiMode,
            image: imagePayload,
            appContext: appContextPayload,
          },
          {
            signal: abortCtrl.signal,
            onDelta: (_chunk, fullText) => {
              if (reqIdRef.current !== currentReqId) return;
              if (!createdBubble) {
                createdBubble = true;
                setStreamingMsgId(streamId);
                pushMessage({
                  id: streamId,
                  role: 'assistant',
                  text: fullText,
                  badge: 'UveysAI',
                  sourceMode: 'ai',
                  createdAtMs: Date.now(),
                });
              } else {
                setMessages((prev) =>
                  prev.map((m) => (m.id === streamId ? { ...m, text: fullText } : m))
                );
              }
            },
          }
        );

        streamAbortRef.current = null;
        setStreamingMsgId(null);
        if (reqIdRef.current !== currentReqId) return;

        if (streamRes.ok) {
          if (streamRes.aborted) {
            return;
          }
          const finalText = streamRes.truncated
            ? `${streamRes.text}\n\n*Qeyd: Cavab uzun olduğu üçün qısaldıldı — **"davam et"** yazsanız qalan hissəni tamamlayım.*`
            : streamRes.text;
          setMemory((prev) => ({ ...prev, lastUserText: text }));
          if (createdBubble) {
            setMessages((prev) =>
              prev.map((m) => (m.id === streamId ? { ...m, text: finalText } : m))
            );
          } else {
            pushMessage({
              id: streamId,
              role: 'assistant',
              text: finalText,
              badge: streamRes.badge,
              sourceMode: 'ai',
              createdAtMs: Date.now(),
            });
          }
          return;
        }

        if (streamRes.code === 'HEBREW_BLOCKED' || streamRes.code === 'OFFLINE') {
          pushMessage({
            id: nextMsgId('a'),
            role: 'assistant',
            badge: streamRes.code === 'HEBREW_BLOCKED' ? 'Dil məhdudiyyəti' : 'Bağlantı xətası',
            text: streamRes.message,
            sourceMode: 'error',
            createdAtMs: Date.now(),
          });
          return;
        }

        // Non-stream fallback attempt before local engine
        if (streamRes.code !== 'RATE_LIMIT') {
          const brainRes = await askUveysBrain({
            message: text,
            history: recentHistory,
            preferredLang: lang || memory.preferredLang || 'az',
            mode: aiMode,
            image: imagePayload,
            appContext: appContextPayload,
          });
          if (reqIdRef.current !== currentReqId) return;

          if (brainRes.ok) {
            setMemory((prev) => ({ ...prev, lastUserText: text }));
            pushMessage({
              id: nextMsgId('a'),
              role: 'assistant',
              text: brainRes.text,
              badge: brainRes.badge,
              sourceMode: 'ai',
              createdAtMs: Date.now(),
            });
            return;
          }

          if (brainRes.code === 'RATE_LIMIT' && brainRes.retryAfterMs) {
            serverChatCooldownUntilRef.current = Date.now() + brainRes.retryAfterMs;
          }
          if (brainRes.code === 'HEBREW_BLOCKED' || brainRes.code === 'OFFLINE') {
            pushMessage({
              id: nextMsgId('a'),
              role: 'assistant',
              badge: brainRes.code === 'HEBREW_BLOCKED' ? 'Dil məhdudiyyəti' : 'Bağlantı xətası',
              text: brainRes.message,
              sourceMode: 'error',
              createdAtMs: Date.now(),
            });
            return;
          }
        } else if (streamRes.retryAfterMs) {
          serverChatCooldownUntilRef.current = Date.now() + streamRes.retryAfterMs;
        }
      }

      // Seamless local fallback when server AI is unavailable, timed out, or in quota cooldown
      const reply = await answerUveysQuestionAsync(
        text,
        contextSnapshot,
        diagnostics,
        violations,
        memory,
        { profiles, channels, videos }
      );
      if (reqIdRef.current !== currentReqId) return;
      if (reply.nextMemory) {
        setMemory((prev) => ({ ...prev, ...reply.nextMemory, lastUserText: text }));
      } else {
        setMemory((prev) => ({ ...prev, lastUserText: text }));
      }
      pushMessage({
        id: nextMsgId('a'),
        role: 'assistant',
        text: reply.text,
        badge: reply.badge,
        actions: reply.actions,
        sourceMode: 'local',
        createdAtMs: Date.now(),
      });
    } catch {
      if (reqIdRef.current !== currentReqId) return;
      try {
        const reply = await answerUveysQuestionAsync(
          text,
          contextSnapshot,
          diagnostics,
          violations,
          memory,
          { profiles, channels, videos }
        );
        if (reqIdRef.current !== currentReqId) return;
        if (reply.nextMemory) {
          setMemory((prev) => ({ ...prev, ...reply.nextMemory, lastUserText: text }));
        } else {
          setMemory((prev) => ({ ...prev, lastUserText: text }));
        }
        pushMessage({
          id: nextMsgId('a'),
          role: 'assistant',
          text: reply.text,
          badge: reply.badge,
          actions: reply.actions,
          sourceMode: 'local',
          createdAtMs: Date.now(),
        });
      } catch {
        pushMessage({
          id: nextMsgId('a'),
          role: 'assistant',
          badge: 'UveysAI',
          text: 'Cavab hazırlayarkən texniki problem yarandı. Sualı bir az sonra yenidən yoxla.',
          sourceMode: 'error',
          createdAtMs: Date.now(),
        });
      }
    } finally {
      if (reqIdRef.current === currentReqId) {
        setThinking(false);
        setLoadingMode('idle');
      }
    }
  };

  const handleStopGeneration = () => {
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    setStreamingMsgId(null);
    setThinking(false);
    setLoadingMode('idle');
  };

  const handleRegenerateLast = () => {
    if (thinking) return;
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    const cleanText = lastUser.text.replace(/^📷\s*/, '').trim();
    if (!cleanText) return;
    void sendMessage(cleanText, { skipUserBubble: true });
  };

  const handleOpenPhotoEditor = (photo: { dataUrl: string; fileName: string }) => {
    setShowPro(false);
    setShowQuickDrawer(false);
    setPendingPhoto(null);
    pushMessage({
      id: nextMsgId('u'),
      role: 'user',
      text: `Şəkil yükləndi: ${photo.fileName}`,
      createdAtMs: Date.now(),
    });
    pushMessage({
      id: nextMsgId('a'),
      role: 'assistant',
      badge: 'Foto Redaktor',
      text: 'Şəklin hazırdır — filtr, işıq, kontrast, fırlatma və mətn əlavə edib PNG kimi yükləyə bilərsən.',
      attachment: {
        kind: 'photo_editor',
        photoUrl: photo.dataUrl,
        fileName: photo.fileName,
      },
      createdAtMs: Date.now(),
    });
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify?.('Zəhmət olmasa şəkil faylı seçin');
      return;
    }
    if (file.size > 4.5 * 1024 * 1024) {
      onNotify?.('Şəkil çox böyükdür (maks. 4.5 MB)');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const commaIdx = dataUrl.indexOf(',');
      const dataBase64 = commaIdx > -1 ? dataUrl.slice(commaIdx + 1) : '';
      const allowedMime =
        file.type === 'image/png' || file.type === 'image/webp' || file.type === 'image/gif'
          ? file.type
          : 'image/jpeg';
      setPendingPhoto({
        dataUrl,
        mimeType: allowedMime,
        dataBase64,
        fileName: file.name,
      });
      setShowPro(false);
      setShowQuickDrawer(false);
      textareaRef.current?.focus();
    };
    reader.onerror = () => {
      onNotify?.('Şəkil oxunmadı — başqa fayl seçin');
    };
    reader.readAsDataURL(file);
  };

  const handleAction = async (action: UveysChatAction) => {
    if (action.kind === 'open_diagnostics' || action.kind === 'scan_errors') {
      onRunScan();
      pushMessage({
        id: nextMsgId('a'),
        role: 'assistant',
        badge: 'Canlı Diaqnostika',
        text: 'Canlı skan yeniləndi — nəticəyə aşağıdakı kartdan baxa bilərsən.',
        attachment: { kind: 'diagnostics' },
        createdAtMs: Date.now(),
      });
      return;
    }
    if (action.kind === 'open_moderation' || action.kind === 'scan_moderation') {
      onRunScan();
      pushMessage({
        id: nextMsgId('a'),
        role: 'assistant',
        badge: 'Hamı üçün pulsuz qoruma',
        text: 'Canlı skan yeniləndi — qayda pozuntularına və test alətinə aşağıdan baxa bilərsən.',
        attachment: { kind: 'moderation' },
        createdAtMs: Date.now(),
      });
      return;
    }
    if (action.kind === 'fix_all') {
      setFixingAll(true);
      const count = await onFixAllIssues();
      setFixingAll(false);
      pushMessage({
        id: nextMsgId('a'),
        role: 'assistant',
        badge: 'Avto-Düzəliş',
        text:
          count > 0
            ? `**${count}** texniki xəta uğurla düzəldildi.`
            : 'Düzəldiləsi xəta tapılmadı — sistem qaydasındadır.',
        createdAtMs: Date.now(),
      });
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(stripMarkdownForCopy(text));
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
    } catch {
      // ignore
    }
  };

  const handleResetChat = () => {
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    reqIdRef.current += 1;
    setStreamingMsgId(null);
    setThinking(false);
    setLoadingMode('idle');
    setActiveThreadId(makeThreadId());
    setMessages([]);
    setMemory((prev) => ({ ...prev, pendingQuiz: null, lastTopic: undefined }));
    setShowQuickDrawer(false);
    setShowHistory(false);
    setShowPro(false);
  };

  const handleOpenThread = (thread: UveysChatThread) => {
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    reqIdRef.current += 1;
    setStreamingMsgId(null);
    setThinking(false);
    setLoadingMode('idle');
    setActiveThreadId(thread.id);
    setMessages(thread.messages);
    setShowHistory(false);
    setShowPro(false);
    setShowQuickDrawer(false);
  };

  const handleDeleteThread = (threadId: string) => {
    const updated = deleteAccountThread(accountUid, threadId);
    setThreads(updated);
    if (activeThreadId === threadId) {
      setActiveThreadId(makeThreadId());
      setMessages([]);
    }
    onNotify?.('Söhbət tarixçədən silindi');
  };

  const handleClearAllHistory = () => {
    clearAllAccountThreads(accountUid);
    setThreads([]);
    setActiveThreadId(makeThreadId());
    setMessages([]);
    onNotify?.('Bütün söhbət tarixçəsi təmizləndi');
  };

  const handleTestCheck = (e: React.FormEvent) => {
    e.preventDefault();
    if (!testText.trim()) return;
    setTestResult(moderateContent([testText]));
  };

  const handleComposeWithAI = () => {
    const rec = recipients.find((p) => p.uid === selectedRecipientUid);
    const name = rec?.displayName || 'dost';
    const currentIdx = templateIdx % AI_MESSAGE_TEMPLATES.length;
    setSchedText(AI_MESSAGE_TEMPLATES[currentIdx](name));
    setTemplateIdx((currentIdx + 1) % AI_MESSAGE_TEMPLATES.length);
    setSchedError(null);
  };

  const handleScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSchedError(null);
    const rec = recipients.find((p) => p.uid === selectedRecipientUid);
    if (!rec) {
      const msg = 'Zəhmət olmasa alıcı seçin.';
      setSchedError(msg);
      onNotify?.(msg);
      return;
    }
    if (!schedText.trim()) {
      const msg = 'Göndəriləcək mesaj mətnini yazın.';
      setSchedError(msg);
      onNotify?.(msg);
      return;
    }
    const ts = new Date(schedDateTime).getTime();
    if (!Number.isFinite(ts)) {
      const msg = 'Düzgün tarix və vaxt seçin.';
      setSchedError(msg);
      onNotify?.(msg);
      return;
    }
    if (ts < Date.now() + 5000) {
      const msg = 'Keçmiş vaxt seçilə bilməz — gələcək tarix və saat seçin.';
      setSchedError(msg);
      onNotify?.(msg);
      return;
    }
    const ok = onScheduleMessage({
      recipient: rec,
      text: schedText.trim(),
      sendAtMs: ts,
    });
    if (ok) {
      setSchedText('');
      setSchedError(null);
      setSchedDateTime(toDatetimeLocalValue(Date.now() + 5 * 60 * 1000));
    }
  };

  const handleSendNowClick = async (item: ScheduledAiMessage) => {
    if (sendingItemId === item.id) return;
    setSendingItemId(item.id);
    try {
      await onSendScheduledNow(item);
    } finally {
      setSendingItemId((prev) => (prev === item.id ? null : prev));
    }
  };

  const setQuickTime = (minutesFromNow: number, tomorrowMorning = false) => {
    setSchedError(null);
    if (tomorrowMorning) {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(9, 0, 0, 0);
      setSchedDateTime(toDatetimeLocalValue(d.getTime()));
      return;
    }
    setSchedDateTime(toDatetimeLocalValue(Date.now() + minutesFromNow * 60 * 1000));
  };

  const fixableCount = diagnostics.filter((d) => d.fixable).length;
  const activePrice = UVEYS_PRO_PRICES[proCurrency];
  const formattedPrice =
    activePrice.code === 'AZN'
      ? `${activePrice.amount} ${activePrice.symbol}`
      : `${activePrice.symbol}${activePrice.amount}`;
  const pendingCount = scheduledMessages.filter((m) => m.status === 'pending').length;

  return (
    <div className="fixed inset-0 z-30 flex flex-col overflow-hidden bg-[#0a0e17] pt-[env(safe-area-inset-top,0px)]">
      {/* Hidden photo upload input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoUpload}
        className="hidden"
      />

      {/* Clean Full-Screen Header — Back + UveysAI on left, ONLY Settings button on right */}
      <header className="shrink-0 h-14 border-b border-white/[0.08] bg-[#0a0e17]/95 backdrop-blur-md">
        <div className="max-w-3xl mx-auto h-full px-3 sm:px-4 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {showPro ? (
              <button
                onClick={() => setShowPro(false)}
                aria-label={s.uveysClose}
                className="w-8 h-8 rounded-xl bg-[#131823] border border-white/[0.08] flex items-center justify-center text-white cursor-pointer hover:bg-[#1a2234] shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : onBack ? (
              <button
                onClick={onBack}
                aria-label={s.uveysClose}
                className="w-8 h-8 rounded-xl bg-[#131823] border border-white/[0.08] flex items-center justify-center text-white cursor-pointer hover:bg-[#1a2234] shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : null}

            <UveysAILogo size="md" className="shrink-0" />

            <div className="min-w-0">
              <h1 className="font-display text-[16px] font-bold tracking-tight text-white leading-tight whitespace-nowrap">
                {showPro ? 'UveysAI Pro' : 'UveysAI'}
              </h1>
              <p className="text-[11px] text-[#8b95a7] leading-tight truncate">
                {showPro
                  ? isPro
                    ? `${pendingCount} planlı mesaj`
                    : activePrice.label
                  : s.uveysSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowHistory(false);
              setShowUveysSettings((v) => !v);
            }}
            aria-label={s.settings}
            title={s.settings}
            className={`relative h-9 w-9 rounded-xl border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              showUveysSettings
                ? 'bg-[#2563eb] border-[#3b82f6] text-white keep-white'
                : 'bg-[#131823] border-white/[0.08] text-[#cbd5e1] hover:text-white hover:bg-[#1a2234]'
            }`}
          >
            <Settings className="w-4 h-4" />
            {(pendingCount > 0 || (isPro && !showUveysSettings)) && (
              <span
                className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#0a0e17] ${
                  isPro ? 'bg-amber-400' : 'bg-[#38bdf8]'
                }`}
              />
            )}
          </button>
        </div>
      </header>

      {/* UveysAI Settings Drawer (opened from top-right gear button) */}
      {showUveysSettings && (
        <div
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-xs flex justify-end"
          onClick={() => setShowUveysSettings(false)}
        >
          <div
            className="w-full max-w-xs h-full bg-[#0d1320] border-l border-white/[0.08] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 h-14 border-b border-white/[0.07] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Settings className="w-4 h-4 text-[#38bdf8] shrink-0" />
                <h2 className="text-sm font-bold text-white truncate">UveysAI {s.settings}</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowUveysSettings(false)}
                aria-label={s.uveysClose}
                className="w-8 h-8 rounded-lg bg-white/[0.05] text-[#94a3b8] hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {/* UveysAI Pro Card */}
              <button
                type="button"
                onClick={() => {
                  setShowUveysSettings(false);
                  setShowHistory(false);
                  setShowPro(true);
                }}
                className="w-full rounded-2xl bg-gradient-to-br from-amber-500/20 to-orange-500/10 border border-amber-500/40 p-3.5 text-left hover:border-amber-400 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/25 border border-amber-400/40 flex items-center justify-center shrink-0">
                      <Crown className="w-4 h-4 text-amber-300" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white">UveysAI Pro</p>
                      <p className="text-[11px] text-amber-200/80 truncate">
                        {isPro ? 'Aktivdir · Planlı mesajlar' : `${formattedPrice} · Video & Planlı mesaj`}
                      </p>
                    </div>
                  </div>
                  {isPro && pendingCount > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-amber-400 text-[#0a0e17] text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {pendingCount}
                    </span>
                  )}
                </div>
              </button>

              {/* Quick Actions */}
              <div className="rounded-2xl bg-[#131823] border border-white/[0.07] divide-y divide-white/[0.06] overflow-hidden">
                <button
                  type="button"
                  onClick={() => {
                    setShowUveysSettings(false);
                    setShowPro(false);
                    handleResetChat();
                  }}
                  className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.04] cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 text-xs font-semibold text-white">
                    <SquarePen className="w-4 h-4 text-[#38bdf8]" />
                    <span>{s.uveysNewChat}</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowUveysSettings(false);
                    setShowPro(false);
                    setShowHistory(true);
                  }}
                  className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.04] cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 text-xs font-semibold text-white">
                    <History className="w-4 h-4 text-sky-400" />
                    <span>{s.uveysHistory}</span>
                  </span>
                  <span className="text-[11px] font-semibold text-[#8b95a7] tabular-nums">
                    {threads.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowUveysSettings(false);
                    setShowVideoStudio(true);
                  }}
                  className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.04] cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 text-xs font-semibold text-white">
                    <Film className="w-4 h-4 text-indigo-400" />
                    <span>{s.uveysCreateVideo}</span>
                  </span>
                  <span className="text-[10px] font-semibold text-[#93c5fd]">MP4</span>
                </button>
              </div>

              {/* Preferences */}
              <div className="rounded-2xl bg-[#131823] border border-white/[0.07] divide-y divide-white/[0.06] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setWebSearchMode((v) => !v)}
                  className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.04] cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 text-xs font-semibold text-white">
                    <Globe className="w-4 h-4 text-emerald-400" />
                    <span>{s.uveysWebSearch}</span>
                  </span>
                  <span
                    className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                      webSearchMode ? 'bg-emerald-500 justify-end' : 'bg-[#253047] justify-start'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow" />
                  </span>
                </button>

                {memory.rememberedName && (
                  <div className="px-3.5 py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] text-[#8b95a7]">Yadda saxlanan ad</p>
                      <p className="text-xs font-semibold text-white truncate">{memory.rememberedName}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const cleared: UveysChatMemory = { ...memory, rememberedName: undefined };
                        setMemory(cleared);
                        saveAccountMemory(accountUid, cleared);
                        onNotify?.('Yaddaş təmizləndi.');
                      }}
                      className="text-[11px] font-semibold text-rose-300 hover:text-rose-200 cursor-pointer shrink-0"
                    >
                      Sil
                    </button>
                  </div>
                )}

                {threads.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClearAllHistory();
                      setShowUveysSettings(false);
                    }}
                    className="w-full px-3.5 py-3 flex items-center gap-2.5 text-left text-xs font-semibold text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>{s.uveysClearHistory}</span>
                  </button>
                )}
              </div>

              {showPro && (
                <button
                  type="button"
                  onClick={() => {
                    setShowPro(false);
                    setShowUveysSettings(false);
                  }}
                  className="w-full h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-white cursor-pointer"
                >
                  Söhbətə qayıt
                </button>
              )}
            </div>

            <div className="px-4 py-3 border-t border-white/[0.06] text-[10px] text-[#64748b] leading-relaxed shrink-0">
              Bütün dillərdə aktivdir (ivrit/İsrail dili istisna) · Canlı internet axtarışı aktivdir
            </div>
          </div>
        </div>
      )}

      {/* Per-account UveysAI History Drawer */}
      {showHistory && !showPro && (
        <div
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-xs flex"
          onClick={() => setShowHistory(false)}
        >
          <div
            className="w-full max-w-xs h-full bg-[#0d1320] border-r border-white/[0.08] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 h-14 border-b border-white/[0.07] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <History className="w-4 h-4 text-[#38bdf8] shrink-0" />
                <h2 className="text-sm font-bold text-white truncate">{s.uveysHistory}</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                aria-label={s.uveysClose}
                className="w-8 h-8 rounded-lg bg-white/[0.05] text-[#94a3b8] hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 space-y-2 border-b border-white/[0.06] shrink-0">
              <button
                type="button"
                onClick={handleResetChat}
                className="w-full h-9 rounded-xl qz-blue-btn text-white keep-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <SquarePen className="w-3.5 h-3.5" />
                <span>{s.uveysStartNewChat}</span>
              </button>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#64748b] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder={s.uveysSearchHistory}
                  className="w-full h-8 pl-8 pr-3 rounded-lg bg-[#0a0e17] border border-white/[0.08] text-xs text-white placeholder:text-[#64748b] outline-none focus:border-[#38bdf8]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
              {threads
                .filter((thr) => {
                  const q = historySearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    thr.title.toLowerCase().includes(q) ||
                    thr.messages.some((m) => m.text.toLowerCase().includes(q))
                  );
                })
                .map((thr) => {
                  const isActive = thr.id === activeThreadId;
                  return (
                    <div
                      key={thr.id}
                      className={`group flex items-center gap-2 px-2.5 py-2 rounded-xl border transition-colors ${
                        isActive
                          ? 'bg-[#2563eb]/20 border-[#3b82f6]/50'
                          : 'bg-[#131823]/70 border-white/[0.05] hover:border-white/15'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenThread(thr)}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <p className="text-xs font-semibold text-white truncate">{thr.title}</p>
                        <p className="text-[10px] text-[#8b95a7] tabular-nums mt-0.5">
                          {thr.messages.length} mesaj ·{' '}
                          {new Date(thr.updatedAtMs).toLocaleDateString('az-AZ', {
                            day: '2-digit',
                            month: 'short',
                          })}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteThread(thr.id)}
                        aria-label="Söhbəti sil"
                        className="w-7 h-7 rounded-lg text-[#64748b] hover:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              {threads.length === 0 && (
                <div className="py-12 px-4 text-center space-y-2">
                  <MessageSquare className="w-7 h-7 text-[#475569] mx-auto" />
                  <p className="text-xs text-[#8b95a7]">
                    {s.uveysNoHistory}
                  </p>
                </div>
              )}
            </div>

            {threads.length > 0 && (
              <div className="p-3 border-t border-white/[0.06] shrink-0">
                <button
                  type="button"
                  onClick={handleClearAllHistory}
                  className="w-full h-8 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-[11px] font-semibold text-rose-300 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{s.uveysClearHistory}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="flex-1 min-h-0 flex flex-col max-w-3xl w-full mx-auto">

      {/* ================= UNIFIED SINGLE CHAT ================= */}
      {!showPro && (
        <>
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
            {messages.length === 0 ? (
              <div className="min-h-full flex flex-col items-center justify-center text-center py-8 px-2">
                <UveysAILogo size="lg" className="shadow-[0_10px_28px_rgba(0,0,0,0.45)] mb-4" />
                <h2 className="font-display text-xl font-bold text-white">
                  {s.uveysEmptyGreeting}
                  {memory.rememberedName || currentUser?.displayName
                    ? `, ${memory.rememberedName || currentUser?.displayName}`
                    : ''}
                  !
                </h2>
                <p className="text-xs text-[#8b95a7] max-w-xs mt-1.5 leading-relaxed">
                  {s.uveysEmptyDesc}
                </p>

                <div className="grid grid-cols-2 gap-2 w-full max-w-sm mt-6">
                  <button
                    type="button"
                    onClick={() => setShowVideoStudio(true)}
                    className="col-span-2 text-left px-3.5 py-3 rounded-xl bg-gradient-to-r from-[#2563eb]/20 to-[#0ea5e9]/15 border border-[#3b82f6]/45 hover:border-[#38bdf8] transition-colors cursor-pointer flex items-center gap-3"
                  >
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2563eb] to-[#0ea5e9] flex items-center justify-center shrink-0">
                      <Film className="w-4 h-4 text-white" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white">{s.uveysVideoCardTitle}</p>
                      <p className="text-[10px] text-[#93c5fd]">
                        {s.uveysVideoCardSub}
                      </p>
                    </div>
                  </button>

                  <button
                    onClick={() => {
                      setWebSearchMode(true);
                      textareaRef.current?.focus();
                    }}
                    className="col-span-2 text-left px-3.5 py-3 rounded-xl bg-[#131823] border border-[#38bdf8]/35 hover:border-[#38bdf8]/80 transition-colors cursor-pointer flex items-center gap-3"
                  >
                    <div className="w-9 h-9 rounded-xl bg-[#38bdf8]/15 flex items-center justify-center shrink-0">
                      <Globe className="w-4 h-4 text-[#38bdf8]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white">{s.uveysWebSearch}</p>
                      <p className="text-[10px] text-[#8b95a7]">
                        {s.uveysWebSearchSub}
                      </p>
                    </div>
                  </button>

                  <button
                    onClick={() => sendMessage('Bakı gecə şəkil yarat')}
                    className="text-left px-3.5 py-3 rounded-xl bg-[#131823] border border-white/[0.08] hover:border-[#3b82f6]/60 transition-colors cursor-pointer space-y-1"
                  >
                    <ImageIcon className="w-4 h-4 text-[#38bdf8]" />
                    <p className="text-xs font-semibold text-white">{s.uveysGenImage}</p>
                    <p className="text-[10px] text-[#8b95a7]">{s.uveysGenImageSub}</p>
                  </button>

                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="text-left px-3.5 py-3 rounded-xl bg-[#131823] border border-white/[0.08] hover:border-[#3b82f6]/60 transition-colors cursor-pointer space-y-1"
                  >
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                    <p className="text-xs font-semibold text-white">{s.uveysEditPhoto}</p>
                    <p className="text-[10px] text-[#8b95a7]">{s.uveysEditPhotoSub}</p>
                  </button>

                  <button
                    onClick={() => sendMessage('Xətaları yoxla və düzəlt')}
                    className="text-left px-3.5 py-3 rounded-xl bg-[#131823] border border-white/[0.08] hover:border-[#3b82f6]/60 transition-colors cursor-pointer space-y-1"
                  >
                    <Wrench className="w-4 h-4 text-amber-400" />
                    <p className="text-xs font-semibold text-white">{s.uveysFixIssue}</p>
                    <p className="text-[10px] text-[#8b95a7]">{healthScore}%</p>
                  </button>

                  <button
                    onClick={() => sendMessage('Porno skanı et')}
                    className="text-left px-3.5 py-3 rounded-xl bg-[#131823] border border-white/[0.08] hover:border-rose-500/60 transition-colors cursor-pointer space-y-1"
                  >
                    <ShieldCheck className="w-4 h-4 text-rose-400" />
                    <p className="text-xs font-semibold text-white">{s.uveysSafetyScan}</p>
                    <p className="text-[10px] text-[#8b95a7]">{s.uveysSafetyScanSub}</p>
                  </button>

                  <button
                    onClick={() => sendMessage('YouTube və Shorts üçün maraqlı video ssenarisi və başlıqlar yaz')}
                    className="text-left px-3.5 py-3 rounded-xl bg-[#131823] border border-white/[0.08] hover:border-purple-500/60 transition-colors cursor-pointer space-y-1"
                  >
                    <MessageSquare className="w-4 h-4 text-purple-400" />
                    <p className="text-xs font-semibold text-white">{s.uveysScriptCard}</p>
                    <p className="text-[10px] text-[#8b95a7]">{s.uveysScriptCardSub}</p>
                  </button>

                  <button
                    onClick={() => sendMessage('Mənə HTML, CSS və JavaScript ilə sadə veb səhifə kodu yaz')}
                    className="text-left px-3.5 py-3 rounded-xl bg-[#131823] border border-white/[0.08] hover:border-cyan-500/60 transition-colors cursor-pointer space-y-1"
                  >
                    <Send className="w-4 h-4 text-cyan-400" />
                    <p className="text-xs font-semibold text-white">{s.uveysCodeCard}</p>
                    <p className="text-[10px] text-[#8b95a7]">{s.uveysCodeCardSub}</p>
                  </button>
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`flex gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      {!isUser && <UveysAILogo size="sm" className="mt-0.5" />}

                      <div
                        className={`${
                          msg.attachment ? 'w-full max-w-[92%]' : 'max-w-[84%]'
                        } space-y-1 ${isUser ? 'items-end flex flex-col' : ''}`}
                      >
                        <div
                          className={`rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed whitespace-pre-wrap break-words ${
                            isUser
                              ? 'bg-[#2563eb] text-white keep-white rounded-br-sm'
                              : msg.sourceMode === 'error'
                                ? 'bg-rose-500/10 border border-rose-500/30 text-[#fecdd3] rounded-bl-sm'
                                : 'bg-[#131823] border border-white/[0.08] text-[#e2e8f0] rounded-bl-sm'
                          }`}
                        >
                          {!isUser && msg.badge && (
                            <div
                              className={`inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide mb-1 ${
                                msg.sourceMode === 'error' ? 'text-rose-400' : 'text-[#38bdf8]'
                              }`}
                            >
                              {msg.sourceMode === 'error' ? (
                                <AlertTriangle className="w-3 h-3" />
                              ) : (
                                <ShieldCheck className="w-3 h-3" />
                              )}
                              <span>{msg.sourceMode === 'web' ? 'UveysAI' : msg.badge}</span>
                            </div>
                          )}
                          <div>
                            {isUser ? msg.text : renderRichText(msg.text)}
                            {!isUser && streamingMsgId === msg.id && (
                              <span className="inline-block w-1.5 h-3.5 ml-0.5 bg-[#38bdf8] align-middle animate-pulse rounded-sm" />
                            )}
                          </div>

                          {/* Inline Generated Image */}
                          {msg.attachment?.kind === 'generated_image' && (
                            <InlineGeneratedImageCard
                              prompt={msg.attachment.prompt}
                              initialStyle={msg.attachment.style}
                              initialAspect={msg.attachment.aspect}
                              initialOverlayText={msg.attachment.overlayText}
                              initialSeed={msg.attachment.seed}
                              onNotify={onNotify}
                            />
                          )}

                          {/* Inline Uploaded Photo Editor */}
                          {msg.attachment?.kind === 'photo_editor' && (
                            <InlinePhotoEditorCard
                              photoUrl={msg.attachment.photoUrl}
                              onNotify={onNotify}
                            />
                          )}

                          {/* Inline Diagnostics & Auto-Fix Card */}
                          {msg.attachment?.kind === 'diagnostics' && (
                            <div className="mt-2.5 pt-2.5 border-t border-white/[0.07] space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-white">
                                  Sağlamlıq: {healthScore}%
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    onClick={onRunScan}
                                    className="h-7 px-2.5 rounded-lg bg-[#0a0e17] border border-white/[0.08] text-[10px] font-semibold text-[#cbd5e1] cursor-pointer"
                                  >
                                    Yenilə
                                  </button>
                                  {fixableCount > 0 && (
                                    <button
                                      disabled={fixingAll}
                                      onClick={async () => {
                                        setFixingAll(true);
                                        await onFixAllIssues();
                                        setFixingAll(false);
                                      }}
                                      className="h-7 px-2.5 rounded-lg qz-blue-btn text-white keep-white text-[10px] font-semibold cursor-pointer disabled:opacity-60"
                                    >
                                      {fixingAll
                                        ? 'Düzəlir...'
                                        : `Hamısını düzəlt (${fixableCount})`}
                                    </button>
                                  )}
                                </div>
                              </div>

                              {diagnostics.length === 0 ? (
                                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-[11px] text-emerald-400 flex items-center gap-2">
                                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                                  <span>Heç bir texniki xəta yoxdur.</span>
                                </div>
                              ) : (
                                <div className="space-y-1.5">
                                  {diagnostics.map((issue) => (
                                    <div
                                      key={issue.id}
                                      className="rounded-xl bg-[#0a0e17] border border-white/[0.08] p-2.5 flex items-center justify-between gap-2"
                                    >
                                      <div className="min-w-0">
                                        <p className="text-xs font-semibold text-white truncate">
                                          {issue.title}
                                        </p>
                                        <p className="text-[10px] text-[#8b95a7] truncate">
                                          {issue.detail}
                                        </p>
                                      </div>
                                      {issue.fixable && (
                                        <button
                                          disabled={busyId === issue.id}
                                          onClick={async () => {
                                            setBusyId(issue.id);
                                            await onFixIssue(issue);
                                            setBusyId(null);
                                          }}
                                          className="h-7 px-2.5 rounded-lg qz-blue-btn text-white keep-white text-[10px] font-semibold shrink-0 cursor-pointer disabled:opacity-60"
                                        >
                                          {busyId === issue.id ? '...' : 'Düzəlt'}
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Inline Moderation & Safety Card */}
                          {msg.attachment?.kind === 'moderation' && (
                            <div className="mt-2.5 pt-2.5 border-t border-white/[0.07] space-y-2.5">
                              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-2.5 text-[11px] text-[#e2e8f0]">
                                <strong className="text-emerald-400">Pulsuz qoruma:</strong> Porno
                                və 18+ paylaşan hesablar Pro almayanlar daxil hamı üçün avtomatik
                                bloklanır və silinir.
                              </div>

                              {/* Quick moderation tester */}
                              <form onSubmit={handleTestCheck} className="flex gap-1.5">
                                <div className="relative flex-1">
                                  <Search className="w-3 h-3 text-[#6f7b91] absolute left-2.5 top-1/2 -translate-y-1/2" />
                                  <input
                                    type="text"
                                    value={testText}
                                    onChange={(e) => {
                                      setTestText(e.target.value);
                                      if (!e.target.value) setTestResult(null);
                                    }}
                                    placeholder="Mətni yoxla..."
                                    className="w-full h-8 pl-7 pr-2.5 rounded-lg bg-[#0a0e17] border border-white/[0.08] text-[11px] text-white placeholder:text-[#6f7b91] outline-none focus:border-[#3b82f6]"
                                  />
                                </div>
                                <button
                                  type="submit"
                                  className="h-8 px-3 rounded-lg qz-blue-btn text-white keep-white text-[11px] font-semibold cursor-pointer"
                                >
                                  Yoxla
                                </button>
                              </form>
                              {testResult && (
                                <div
                                  className={`rounded-lg px-2.5 py-1.5 text-[11px] border ${
                                    testResult.allowed
                                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                                      : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                                  }`}
                                >
                                  {testResult.allowed
                                    ? 'Təmizdir — qayda pozuntusu yoxdur.'
                                    : `Bloklanacaq: ${testResult.matchedTerms.join(', ')}`}
                                </div>
                              )}

                              {/* Active violations */}
                              {violations.length > 0 && (
                                <div className="space-y-1.5">
                                  {violations.map((v) => (
                                    <div
                                      key={v.id}
                                      className="rounded-xl bg-[#0a0e17] border border-rose-500/35 p-2.5 flex items-center justify-between gap-2"
                                    >
                                      <div className="min-w-0">
                                        <p className="text-xs font-semibold text-white truncate">
                                          {v.authorName}
                                        </p>
                                        <p className="text-[10px] text-rose-400 truncate">
                                          {v.matchedTerms.join(', ')}
                                        </p>
                                      </div>
                                      <button
                                        disabled={busyId === v.id}
                                        onClick={async () => {
                                          setBusyId(v.id);
                                          await onBanAndPurgeViolation(v);
                                          setBusyId(null);
                                        }}
                                        className="h-7 px-2.5 rounded-lg bg-rose-600 text-white keep-white text-[10px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-60"
                                      >
                                        <Ban className="w-3 h-3" />
                                        <span>Sil və blokla</span>
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Banned accounts */}
                              {bannedAccounts.length > 0 && (
                                <div className="space-y-1.5">
                                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8b95a7]">
                                    Bloklanmış hesablar ({bannedAccounts.length})
                                  </p>
                                  {bannedAccounts.slice(0, 5).map((acc) => (
                                    <div
                                      key={acc.uid}
                                      className="rounded-xl bg-[#0a0e17] border border-white/[0.08] px-2.5 py-2 flex items-center justify-between gap-2"
                                    >
                                      <div className="min-w-0">
                                        <p className="text-xs font-semibold text-white truncate">
                                          {acc.displayName}
                                        </p>
                                        <p className="text-[10px] text-[#8b95a7] truncate">
                                          @{acc.handle}
                                        </p>
                                      </div>
                                      <button
                                        onClick={() => onUnbanAccount(acc.uid)}
                                        className="h-6 px-2 rounded-md bg-white/10 text-[10px] text-white cursor-pointer"
                                      >
                                        Bərpa et
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Compact logs clear */}
                              {moderationLogs.length > 0 && (
                                <div className="flex items-center justify-between text-[10px] text-[#8b95a7] pt-1">
                                  <span>{moderationLogs.length} jurnal qeydi</span>
                                  <button
                                    onClick={onClearLogs}
                                    className="text-rose-400 hover:underline cursor-pointer"
                                  >
                                    Jurnalı təmizlə
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                          {!isUser && msg.actions && msg.actions.length > 0 && !msg.attachment && (
                            <div className="flex flex-wrap gap-1.5 mt-2.5 pt-2.5 border-t border-white/[0.07]">
                              {msg.actions.map((act) => (
                                <button
                                  key={act.id}
                                  onClick={() => handleAction(act)}
                                  disabled={fixingAll}
                                  className="h-7 px-3 rounded-lg qz-blue-btn text-white keep-white text-[11px] font-semibold cursor-pointer active:scale-95 transition-transform disabled:opacity-60"
                                >
                                  {act.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-3 px-1 text-[10px] text-[#8b95a7]">
                          <span className="tabular-nums">{formatClock(msg.createdAtMs)}</span>
                          {!isUser && (
                            <>
                              <button
                                onClick={() => handleCopy(msg.id, msg.text)}
                                className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
                              >
                                {copiedId === msg.id ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-400" />
                                    <span className="text-emerald-400">Kopyalandı</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>Kopyala</span>
                                  </>
                                )}
                              </button>
                              {typeof window !== 'undefined' && 'speechSynthesis' in window && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (speakingMsgId === msg.id) {
                                      window.speechSynthesis.cancel();
                                      setSpeakingMsgId(null);
                                      return;
                                    }
                                    window.speechSynthesis.cancel();
                                    const utter = new SpeechSynthesisUtterance(
                                      stripMarkdownForCopy(msg.text).slice(0, 600)
                                    );
                                    utter.lang = 'az-AZ';
                                    utter.onend = () => setSpeakingMsgId(null);
                                    utter.onerror = () => setSpeakingMsgId(null);
                                    setSpeakingMsgId(msg.id);
                                    window.speechSynthesis.speak(utter);
                                  }}
                                  className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
                                >
                                  {speakingMsgId === msg.id ? (
                                    <>
                                      <VolumeX className="w-3 h-3 text-[#38bdf8]" />
                                      <span className="text-[#38bdf8]">Dayandır</span>
                                    </>
                                  ) : (
                                    <>
                                      <Volume2 className="w-3 h-3" />
                                      <span>Dinlə</span>
                                    </>
                                  )}
                                </button>
                              )}
                              {msg.id === messages[messages.length - 1]?.id && (
                                <button
                                  type="button"
                                  onClick={handleRegenerateLast}
                                  disabled={thinking}
                                  className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer disabled:opacity-40"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Yenidən</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                        {!isUser &&
                          msg.id === messages[messages.length - 1]?.id &&
                          !thinking &&
                          !msg.attachment && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {[
                                { label: 'Qısa yaz', prompt: 'Bunu daha qısa və sadə yaz.' },
                                { label: 'Ətraflı izah', prompt: 'Bunu daha ətraflı və nümunələrlə izah et.' },
                                { label: 'Video ssenarisi', prompt: 'Bu mövzuda 30 saniyəlik video ssenarisi yaz.' },
                                { label: 'Video yarat', action: () => setShowVideoStudio(true) },
                              ].map((chip) => (
                                <button
                                  key={chip.label}
                                  type="button"
                                  onClick={() => {
                                    if (chip.action) chip.action();
                                    else if (chip.prompt) void sendMessage(chip.prompt);
                                  }}
                                  className="h-7 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.08] text-[10px] font-medium text-[#cbd5e1] cursor-pointer"
                                >
                                  {chip.label}
                                </button>
                              ))}
                            </div>
                          )}
                      </div>
                    </div>
                  );
                })}

                {thinking && !streamingMsgId && (
                  <div className="flex gap-2.5 justify-start">
                    <UveysAILogo size="sm" />
                    <div className="bg-[#131823] border border-white/[0.08] rounded-2xl rounded-bl-sm px-4 py-3 flex items-center gap-2">
                      {loadingMode === 'search' ? (
                        <>
                          <Globe className="w-3.5 h-3.5 text-[#38bdf8] animate-spin" />
                          <span className="text-xs text-[#cbd5e1]">İnternetdə axtarılır...</span>
                        </>
                      ) : aiMode === 'deep' ? (
                        <>
                          <Brain className="w-3.5 h-3.5 text-[#38bdf8] animate-pulse" />
                          <span className="text-xs text-[#cbd5e1]">Dərindən düşünülür...</span>
                        </>
                      ) : (
                        <>
                          <span className="w-1.5 h-1.5 rounded-full bg-[#38bdf8] animate-bounce" />
                          <span className="w-1.5 h-1.5 rounded-full bg-[#38bdf8] animate-bounce [animation-delay:120ms]" />
                          <span className="w-1.5 h-1.5 rounded-full bg-[#38bdf8] animate-bounce [animation-delay:240ms]" />
                        </>
                      )}
                    </div>
                  </div>
                )}
                <div ref={scrollEndRef} />
              </>
            )}
          </div>

          {showQuickDrawer && (
            <div className="shrink-0 px-4 py-2.5 border-t border-white/[0.06] bg-[#131823]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold text-[#8b95a7]">Sürətli alətlər</span>
                <button
                  onClick={() => setShowQuickDrawer(false)}
                  className="text-[#8b95a7] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  {
                    label: s.uveysWebSearch,
                    action: () => {
                      setWebSearchMode((v) => !v);
                      textareaRef.current?.focus();
                    },
                  },
                  {
                    label: s.uveysGenImage,
                    action: () => sendMessage('Bakı gecə şəkil yarat'),
                  },
                  {
                    label: s.uveysEditPhoto,
                    action: () => fileInputRef.current?.click(),
                  },
                  {
                    label: s.uveysFixIssue,
                    action: () => sendMessage('Xətaları yoxla və düzəlt'),
                  },
                  {
                    label: s.uveysSafetyScan,
                    action: () => sendMessage('Porno skanı et'),
                  },
                  {
                    label: s.uveysScheduledMsg,
                    action: () => setShowPro(true),
                  },
                  ...(messages.length > 0
                    ? [{ label: s.uveysNewChat, action: handleResetChat }]
                    : []),
                ].map((item) => (
                  <button
                    key={item.label}
                    onClick={() => {
                      setShowQuickDrawer(false);
                      item.action();
                    }}
                    className="h-7 px-2.5 rounded-lg bg-[#0a0e17] border border-white/[0.08] text-[11px] text-[#cbd5e1] hover:border-[#3b82f6]/60 hover:text-white cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Smart AI Mode Selector */}
          <div className="shrink-0 flex items-center gap-1.5 px-3 pt-2 pb-1 overflow-x-auto no-scrollbar border-t border-white/[0.06] bg-[#0a0e17]">
            {(
              [
                { id: 'general', label: s.uveysModeGeneral, icon: Sparkles },
                { id: 'deep', label: s.uveysModeDeep, icon: Brain },
                { id: 'code', label: s.uveysModeCode, icon: Code2 },
                { id: 'script', label: s.uveysModeScript, icon: MessageSquare },
                { id: 'translate', label: s.uveysModeTranslate, icon: Languages },
                { id: 'study', label: s.uveysModeStudy, icon: BookOpen },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = aiMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setAiMode(id)}
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer border transition-colors ${
                    active
                      ? 'bg-[#2563eb]/25 border-[#38bdf8]/60 text-white'
                      : 'bg-[#131823] border-white/[0.07] text-[#94a3b8] hover:text-white'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShowVideoStudio(true)}
              className="h-7 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer border bg-gradient-to-r from-[#2563eb]/25 to-[#0ea5e9]/20 border-[#3b82f6]/50 text-[#93c5fd] hover:text-white"
            >
              <Film className="w-3 h-3" />
              <span>{s.uveysCreateVideo}</span>
            </button>
          </div>

          {/* Multimodal Image Preview Chip */}
          {pendingPhoto && (
            <div className="shrink-0 px-3 pt-1.5 bg-[#0a0e17]">
              <div className="flex items-center gap-2.5 p-2 rounded-xl bg-[#131823] border border-[#38bdf8]/40">
                <img
                  src={pendingPhoto.dataUrl}
                  alt={pendingPhoto.fileName}
                  className="w-11 h-11 rounded-lg object-cover shrink-0 border border-white/10"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-white truncate">
                    {pendingPhoto.fileName}
                  </p>
                  <p className="text-[10px] text-[#93c5fd]">
                    Sual yaz və ya birbaşa göndər — AI şəkli oxuyub izah edəcək
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenPhotoEditor(pendingPhoto)}
                  className="h-7 px-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-[10px] font-semibold text-white cursor-pointer shrink-0"
                >
                  Redaktə et
                </button>
                <button
                  type="button"
                  onClick={() => setPendingPhoto(null)}
                  aria-label="Şəkli çıxar"
                  className="w-7 h-7 rounded-lg bg-white/[0.06] hover:bg-rose-500/20 text-[#94a3b8] hover:text-rose-300 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Pinned Unified Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="shrink-0 px-3 pt-1.5 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] bg-[#0a0e17]"
          >
            <div className="flex items-end gap-1.5 bg-[#131823] border border-white/[0.09] focus-within:border-[#3b82f6] rounded-2xl p-1.5 transition-colors">
              <button
                type="button"
                onClick={() => setShowQuickDrawer((v) => !v)}
                aria-label="Alətlər"
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  showQuickDrawer
                    ? 'bg-[#2563eb] text-white keep-white'
                    : 'text-[#8b95a7] hover:text-white'
                }`}
              >
                <Plus
                  className={`w-4 h-4 transition-transform ${showQuickDrawer ? 'rotate-45' : ''}`}
                />
              </button>

              <button
                type="button"
                onClick={() => setWebSearchMode((v) => !v)}
                aria-label="İnternetdə axtarış"
                title="İnternetdə axtarış"
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  webSearchMode
                    ? 'bg-[#0284c7] text-white keep-white'
                    : 'text-[#8b95a7] hover:text-white'
                }`}
              >
                <Globe className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Foto yüklə"
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-[#8b95a7] hover:text-white transition-colors cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const win = window as unknown as {
                    SpeechRecognition?: new () => {
                      lang: string;
                      interimResults: boolean;
                      onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
                      onerror: () => void;
                      onend: () => void;
                      start: () => void;
                      stop: () => void;
                    };
                    webkitSpeechRecognition?: new () => {
                      lang: string;
                      interimResults: boolean;
                      onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
                      onerror: () => void;
                      onend: () => void;
                      start: () => void;
                      stop: () => void;
                    };
                  };
                  if (listeningVoice) {
                    speechRecRef.current?.stop?.();
                    setListeningVoice(false);
                    return;
                  }
                  const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
                  if (!Rec) {
                    onNotify?.('Bu brauzer səsli yazmanı dəstəkləmir.');
                    return;
                  }
                  const rec = new Rec();
                  rec.lang = 'az-AZ';
                  rec.interimResults = false;
                  rec.onresult = (ev) => {
                    const transcript = ev.results?.[0]?.[0]?.transcript || '';
                    if (transcript) {
                      setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
                    }
                  };
                  rec.onerror = () => setListeningVoice(false);
                  rec.onend = () => setListeningVoice(false);
                  speechRecRef.current = rec;
                  setListeningVoice(true);
                  rec.start();
                }}
                aria-label="Səsli yaz"
                title="Səsli yaz (mikrofon)"
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  listeningVoice
                    ? 'bg-rose-500 text-white animate-pulse'
                    : 'text-[#8b95a7] hover:text-white'
                }`}
              >
                {listeningVoice ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage(input);
                  }
                }}
                placeholder={
                  pendingPhoto
                    ? s.uveysAskPlaceholder
                    : aiMode === 'deep'
                      ? `${s.uveysModeDeep} — ${s.uveysAskPlaceholder}`
                      : aiMode === 'code'
                        ? `${s.uveysModeCode} — ${s.uveysAskPlaceholder}`
                        : aiMode === 'script'
                          ? `${s.uveysModeScript} — ${s.uveysAskPlaceholder}`
                          : aiMode === 'translate'
                            ? `${s.uveysModeTranslate} — ${s.uveysAskPlaceholder}`
                            : aiMode === 'study'
                              ? `${s.uveysModeStudy} — ${s.uveysAskPlaceholder}`
                              : s.uveysAskPlaceholder
                }
                className="flex-1 bg-transparent text-[13.5px] text-white placeholder:text-[#6f7b91] outline-none resize-none max-h-[108px] py-2 leading-snug"
              />

              {thinking ? (
                <button
                  type="button"
                  onClick={handleStopGeneration}
                  aria-label="Dayandır"
                  title="Cavabı dayandır"
                  className="w-9 h-9 rounded-xl bg-rose-500 hover:bg-rose-400 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim() && !pendingPhoto}
                  aria-label="Göndər"
                  className="w-9 h-9 rounded-xl qz-blue-btn text-white keep-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 transition-opacity"
                >
                  <Send className="w-4 h-4" />
                </button>
              )}
            </div>
          </form>
        </>
      )}

      {/* ================= UVEYSAI PRO PANEL ================= */}
      {showPro && (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!isPro ? (
            <div className="rounded-2xl bg-[#131823] border border-amber-500/35 p-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center keep-white shrink-0">
                  <Crown className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-white">UveysAI Pro</h2>
                  <p className="text-xs text-[#8b95a7]">AI Video Studio + Planlı mesajlaşma</p>
                </div>
              </div>

              {/* Direct Video Studio card inside UveysAI Pro */}
              <div className="rounded-2xl bg-gradient-to-r from-[#2563eb]/20 to-[#0ea5e9]/15 border border-[#3b82f6]/45 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2563eb] to-[#0ea5e9] flex items-center justify-center shrink-0">
                    <Film className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">AI Video Yarat (1 dəqiqə MP4)</h3>
                    <p className="text-[11px] text-[#bfdbfe] mt-0.5 leading-relaxed">
                      <strong>10 ədəd pulsuz</strong> · maks. 60 saniyə · sonrası 5 AZN Pro
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowVideoStudio(true)}
                  className="h-9 px-4 rounded-xl bg-[#2563eb] hover:bg-[#3b82f6] text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  Video yarat
                </button>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8b95a7]">
                  Valyuta seçin
                </p>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0a0e17] border border-white/[0.08]">
                  {(['AZN', 'USD', 'EUR'] as ProCurrency[]).map((code) => (
                    <button
                      key={code}
                      onClick={() => onChangeProCurrency(code)}
                      className={`h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        proCurrency === code
                          ? 'bg-amber-500 text-[#0a0e17]'
                          : 'text-[#cbd5e1] hover:text-white'
                      }`}
                    >
                      {code === 'AZN' ? '₼ AZN' : code === 'USD' ? '$ USD' : '€ EUR'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-[#0a0e17] border border-white/[0.08] p-4 flex items-baseline justify-between">
                <div>
                  <span className="font-display text-3xl font-extrabold text-white tabular-nums">
                    {formattedPrice}
                  </span>
                  <span className="text-xs text-[#8b95a7] ml-1.5">/ ay</span>
                </div>
                <span className="text-[11px] font-medium text-[#8b95a7]">
                  5 ₼ · $2.94 · €2.70
                </span>
              </div>

              <ul className="space-y-2.5 text-xs text-[#e2e8f0]">
                {[
                  '1 dəqiqəlik (60 san) MP4 AI video yaradıcısı — ilk 10 video pulsuzdur',
                  'İstənilən şəxsi seçib dəqiq tarix və saatda AI ilə avtomatik mesaj göndər',
                  'UveysAI ilə bir kliklə hazır mesaj mətni və video ssenari yaz',
                  'Gözləyən və göndərilən bütün planlı mesajları idarə et',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <p className="text-[11px] text-[#e2e8f0] leading-relaxed">
                  <strong className="text-emerald-400">Hamı üçün pulsuz qoruma:</strong> Porno və
                  18+ filtri Pro xüsusiyyəti deyil — Pro almayanlar daxil bütün istifadəçilər üçün
                  avtomatik aktivdir.
                </p>
              </div>

              <button
                onClick={onActivatePro}
                className="w-full h-11 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:opacity-95 text-[#0a0e17] font-bold text-sm cursor-pointer transition-opacity"
              >
                UveysAI Pro-nu aktiv et ({formattedPrice}/ay)
              </button>

              <p className="text-[11px] text-[#8b95a7] text-center leading-relaxed">
                Qeyd: Bu rejimdə kart ödənişi alınmır — sınaq üçün dərhal aktivləşir. Real ödəniş
                üçün gələcəkdə ödəniş sistemi (məs. Stripe) qoşulmalıdır.
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Crown className="w-5 h-5 text-amber-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">UveysAI Pro aktivdir</p>
                      <p className="text-[11px] text-[#cbd5e1]">{activePrice.label}</p>
                    </div>
                  </div>
                  <button
                    onClick={onDeactivatePro}
                    className="h-8 px-2.5 rounded-lg bg-[#131823] border border-white/[0.1] text-[11px] text-[#cbd5e1] hover:text-white cursor-pointer shrink-0"
                  >
                    Bağla
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  {(['AZN', 'USD', 'EUR'] as ProCurrency[]).map((code) => (
                    <button
                      key={code}
                      onClick={() => onChangeProCurrency(code)}
                      className={`h-7 px-2.5 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer ${
                        proCurrency === code
                          ? 'bg-amber-500 text-[#0a0e17]'
                          : 'bg-[#131823] border border-white/[0.08] text-[#cbd5e1] hover:text-white'
                      }`}
                    >
                      {code === 'AZN' ? '5 ₼ AZN' : code === 'USD' ? '$2.94 USD' : '€2.70 EUR'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Active Pro Video Studio Card */}
              <div className="rounded-2xl bg-gradient-to-r from-[#2563eb]/20 to-[#0ea5e9]/15 border border-[#3b82f6]/45 p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2563eb] to-[#0ea5e9] flex items-center justify-center shrink-0">
                    <Film className="w-5 h-5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">UveysAI Pro Video Studio</p>
                    <p className="text-[11px] text-[#bfdbfe] truncate">
                      10 pulsuz 1 dəqiqəlik MP4 video yarat və yüklə
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowVideoStudio(true)}
                  className="h-9 px-3.5 rounded-xl bg-[#2563eb] hover:bg-[#3b82f6] text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  Video yarat
                </button>
              </div>

              {!currentUser && (
                <div className="rounded-2xl bg-[#131823] border border-[#3b82f6]/35 p-3.5 flex items-center justify-between gap-3">
                  <p className="text-xs text-[#e2e8f0] leading-relaxed">
                    Planlı mesajın <strong className="text-white">Mesajlar</strong> bölməsinə real
                    göndərilməsi üçün hesabına daxil ol.
                  </p>
                  {onRequireAuth && (
                    <button
                      type="button"
                      onClick={onRequireAuth}
                      className="h-8 px-3 rounded-lg qz-blue-btn text-white keep-white text-[11px] font-semibold shrink-0 cursor-pointer"
                    >
                      Daxil ol
                    </button>
                  )}
                </div>
              )}

              <form
                onSubmit={handleScheduleSubmit}
                className="rounded-2xl bg-[#131823] border border-white/[0.08] p-4 space-y-3.5"
              >
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-[#38bdf8]" />
                  <h2 className="text-sm font-bold text-white">Planlı mesaj yarat</h2>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-[#8b95a7] block">
                    Kimə göndərilsin?
                  </label>
                  {recipients.length === 0 ? (
                    <div className="rounded-xl bg-[#0a0e17] border border-white/[0.08] p-3 text-xs text-[#8b95a7]">
                      Hazırda seçilə bilən istifadəçi tapılmadı.
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                      {recipients.map((person) => {
                        const active = selectedRecipientUid === person.uid;
                        return (
                          <button
                            type="button"
                            key={person.uid}
                            onClick={() => {
                              setSelectedRecipientUid(person.uid);
                              setSchedError(null);
                            }}
                            className={`shrink-0 flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-xs transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#2563eb]/20 border-[#3b82f6] text-white'
                                : 'bg-[#0a0e17] border-white/[0.08] text-[#cbd5e1]'
                            }`}
                          >
                            <Avatar
                              src={person.avatarUrl}
                              name={person.displayName}
                              size="xs"
                              className="w-6 h-6 text-[10px]"
                            />
                            <span className="max-w-[90px] truncate">{person.displayName}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-[#8b95a7] block">
                    Nə vaxt göndərilsin?
                  </label>
                  <input
                    type="datetime-local"
                    min={toDatetimeLocalValue(Date.now())}
                    value={schedDateTime || ''}
                    onChange={(e) => {
                      setSchedDateTime(e.target.value);
                      setSchedError(null);
                    }}
                    className="w-full h-10 px-3 rounded-xl bg-[#0a0e17] border border-white/[0.09] text-xs text-white outline-none focus:border-[#3b82f6] [color-scheme:dark]"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setQuickTime(1)}
                      className="h-7 px-2.5 rounded-lg bg-[#0a0e17] border border-white/[0.08] text-[11px] text-[#cbd5e1] cursor-pointer"
                    >
                      1 dəq sonra
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickTime(5)}
                      className="h-7 px-2.5 rounded-lg bg-[#0a0e17] border border-white/[0.08] text-[11px] text-[#cbd5e1] cursor-pointer"
                    >
                      5 dəq sonra
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickTime(60)}
                      className="h-7 px-2.5 rounded-lg bg-[#0a0e17] border border-white/[0.08] text-[11px] text-[#cbd5e1] cursor-pointer"
                    >
                      1 saat sonra
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickTime(0, true)}
                      className="h-7 px-2.5 rounded-lg bg-[#0a0e17] border border-white/[0.08] text-[11px] text-[#cbd5e1] cursor-pointer"
                    >
                      Sabah 09:00
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold text-[#8b95a7]">Mesaj mətni</label>
                    <button
                      type="button"
                      onClick={handleComposeWithAI}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#38bdf8] hover:underline cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>UveysAI ilə yaz</span>
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={schedText}
                    onChange={(e) => {
                      setSchedText(e.target.value);
                      setSchedError(null);
                    }}
                    placeholder="Göndəriləcək mesajı yazın..."
                    className="w-full p-3 rounded-xl bg-[#0a0e17] border border-white/[0.09] text-xs text-white placeholder:text-[#6f7b91] outline-none focus:border-[#3b82f6] resize-none"
                  />
                </div>

                {schedError && (
                  <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-[11px] text-rose-400">
                    {schedError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={recipients.length === 0}
                  className="w-full h-10 rounded-xl qz-blue-btn text-white keep-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CalendarClock className="w-4 h-4" />
                  <span>Vaxtı təyin et və planlaşdır</span>
                </button>
              </form>

              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#8b95a7] px-1">
                  Planlaşdırılmış Mesajlar ({scheduledMessages.length})
                </h3>
                {scheduledMessages.length === 0 ? (
                  <div className="rounded-2xl bg-[#131823] border border-white/[0.08] p-5 text-center text-xs text-[#8b95a7]">
                    Hələ planlaşdırılmış mesaj yoxdur.
                  </div>
                ) : (
                  scheduledMessages.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl bg-[#131823] border border-white/[0.08] p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">
                            {item.recipientName}{' '}
                            <span className="text-xs font-normal text-[#8b95a7]">
                              @{item.recipientHandle}
                            </span>
                          </p>
                          <p className="text-xs text-[#cbd5e1] mt-0.5 break-words">{item.text}</p>
                        </div>
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                            item.status === 'sent'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : item.lastError
                                ? 'bg-rose-500/15 text-rose-400'
                                : 'bg-amber-500/15 text-amber-400'
                          }`}
                        >
                          {item.status === 'sent'
                            ? 'Göndərildi'
                            : item.lastError
                              ? 'Xəta'
                              : 'Gözləyir'}
                        </span>
                      </div>

                      {item.status === 'pending' && item.lastError && (
                        <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 px-2.5 py-1.5 text-[11px] text-rose-400">
                          {item.lastError}
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
                        <span className="text-[10px] text-[#8b95a7] tabular-nums">
                          {new Date(
                            item.status === 'sent' && item.sentAtMs ? item.sentAtMs : item.sendAtMs
                          ).toLocaleString('az-AZ')}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {item.status === 'sent' && onOpenScheduledConversation && (
                            <button
                              onClick={() => onOpenScheduledConversation(item)}
                              className="h-7 px-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-emerald-500/25"
                            >
                              <MessageSquare className="w-3 h-3" />
                              <span>Söhbəti aç</span>
                            </button>
                          )}
                          {item.status === 'pending' && (
                            <button
                              disabled={sendingItemId === item.id}
                              onClick={() => void handleSendNowClick(item)}
                              className="h-7 px-2.5 rounded-lg qz-blue-btn text-white keep-white text-[11px] font-semibold cursor-pointer disabled:opacity-60"
                            >
                              {sendingItemId === item.id ? 'Göndərilir...' : 'İndi göndər'}
                            </button>
                          )}
                          <button
                            onClick={() => onDeleteScheduled(item.id)}
                            aria-label="Sil"
                            className="w-7 h-7 rounded-lg bg-[#0a0e17] border border-white/[0.08] flex items-center justify-center text-[#8b95a7] hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      )}
      </div>
      <UveysVideoStudioModal
        open={showVideoStudio}
        onClose={() => setShowVideoStudio(false)}
        onOpenPro={() => setShowPro(true)}
        onNotify={onNotify}
      />
    </div>
  );
};
