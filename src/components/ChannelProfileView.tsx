import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  BellOff,
  Calendar,
  Camera,
  Check,
  CornerUpLeft,
  Eye,
  Flag,
  Image as ImageIcon,
  Link2,
  Mic,
  MicOff,
  Pause,
  Pencil,
  Play,
  Plus,
  QrCode,
  Settings,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { type AppLang, t } from '../lib/i18n';
import {
  MAX_LONG_DURATION_SEC,
  MAX_SHORT_DURATION_SEC,
  compressImageToDataUrl,
  extractVideoMeta,
  formatCompactCount,
  formatDuration,
  formatRelativeTime,
  loadLocalMediaBlobUrl,
  sanitizeHandle,
  toMillis,
  validateUploadedFile,
} from '../lib/mediaUtils';
import { evaluateLinkSafety } from '../lib/securityAudit';
import { recordSecurityEvent, type ReportTargetType } from '../lib/securityService';
import {
  DEFAULT_PROFILE_SETTINGS,
  buildRealCreatorAnalytics,
  buildSubtitlesFromTranscript,
  computeMemoriesOnThisDay,
  computeRealAchievements,
  parseHashtagList,
  runVideoAssistViaServer,
} from '../lib/socialHubService';
import type {
  ChallengeItem,
  ChannelItem,
  CommunityMemberRole,
  PollItem,
  ProfileAccentId,
  ProfileLayoutId,
  ProfileSettings,
  ProfileThemeId,
  PublicProfile,
  StoryItem,
  StorySurfaceTheme,
  SubtitleCue,
  VideoItem,
  VideoKind,
  VideoMeta,
} from '../types';
import { Avatar } from './Avatar';
import { getSceneVariant } from './HomeView';
import { ProfileInsightsPanel } from './ProfileInsightsPanel';
import { ProfileQrModal } from './ProfileQrModal';
import { QuestionBoxPanel } from './QuestionBoxPanel';
import { SceneArtwork } from './SceneArtwork';
import { StoryViewer } from './StoryViewer';
import {
  WORLD_COUNTRIES,
  detectLocalCountry,
  getCountryDisplayName,
  getCountryFlag,
} from '../lib/countryFlags';

export interface PublishVideoMetaPayload {
  hashtags: string[];
  transcript: string;
  subtitles: SubtitleCue[];
  replyToVideoId: string;
  replyToTitle: string;
  replyToAuthorName: string;
  collabWithUid: string;
  collabWithName: string;
  memoryResharedFromId: string;
}

interface ChannelProfileViewProps {
  lang: AppLang;
  viewedProfile: PublicProfile | null;
  currentUser: PublicProfile | null;
  allProfiles?: PublicProfile[];
  channel: ChannelItem | null;
  videos: VideoItem[];
  videoMetaById?: Record<string, VideoMeta>;
  stories: StoryItem[];
  seenStoryIds: Set<string>;
  isSubscribed: boolean;
  profileSettings?: ProfileSettings;
  onSaveProfileSettings?: (next: ProfileSettings) => Promise<void>;
  onUpdateChannel?: (data: {
    name: string;
    handle: string;
    description: string;
    avatarUrl: string;
    bannerUrl: string;
    bannerVideoBlob?: Blob;
  }) => Promise<void>;
  challenges?: ChallengeItem[];
  polls?: PollItem[];
  myCommunityRoles?: Record<string, CommunityMemberRole>;
  replySeedVideo?: VideoItem | null;
  onClearReplySeed?: () => void;
  collabSeedProfile?: PublicProfile | null;
  onClearCollabSeed?: () => void;
  onOpenSettings: () => void;
  onOpenAuth: () => void;
  onOpenProfile?: (uid: string) => void;
  onToggleSubscribe: (channelId: string) => void;
  onMessageUser: (target: PublicProfile) => void;
  onPlayVideo: (video: VideoItem) => void;
  onOpenShorts: (shortId?: string) => void;
  onDeleteVideo: (video: VideoItem) => Promise<void>;
  onUpdateVideo?: (video: VideoItem, updates: { title: string; description: string }) => Promise<void>;
  onPublishVideo: (data: {
    channelId: string;
    channelName: string;
    kind: VideoKind;
    title: string;
    description: string;
    category: string;
    durationSec: number;
    thumbnailUrl: string;
    mediaUrl: string;
    storageMode: 'url' | 'inline' | 'local';
    localBlob?: Blob;
    onProgress?: (percent: number) => void;
    meta?: PublishVideoMetaPayload;
  }) => Promise<void>;
  onCreateStory: (data: {
    mediaType: 'text' | 'photo';
    text: string;
    mediaUrl: string;
    surfaceTheme: StorySurfaceTheme;
  }) => Promise<void>;
  onDeleteStory: (story: StoryItem) => Promise<void>;
  onMarkStorySeen: (storyId: string) => void;
  autoOpenUpload?: VideoKind | null;
  onClearAutoOpenUpload?: () => void;
  onReportProfile?: (target: PublicProfile) => void;
  onReportTarget?: (payload: {
    targetType: ReportTargetType;
    targetId: string;
    targetAuthorId?: string;
    targetLabel: string;
  }) => void;
  isAdmin?: boolean;
  onAdminAction?: (target: {
    mode: 'warn' | 'delete';
    targetType: 'video' | 'short' | 'channel';
    targetId: string;
    targetLabel: string;
    recipientId: string;
  }) => void;
  onNotify?: (msg: string) => void;
}

const THEME_SURFACE_MAP: Record<ProfileThemeId, string> = {
  obsidian: 'bg-[#0a0e17]',
  midnight: 'bg-[#081021]',
  graphite: 'bg-[#121418]',
  alabaster: 'bg-[#151821]',
};

const THEME_BANNER_MAP: Record<ProfileThemeId, string> = {
  obsidian: 'qz-banner-gradient',
  midnight: 'bg-gradient-to-br from-[#0f172a] via-[#1d4ed8] to-[#0ea5e9]',
  graphite: 'bg-gradient-to-br from-[#18181b] via-[#3f3f46] to-[#71717a]',
  alabaster: 'bg-gradient-to-br from-[#e2e8f0] via-[#94a3b8] to-[#334155]',
};

const ACCENT_RING_MAP: Record<ProfileAccentId, string> = {
  silver: 'bg-white',
  cyan: 'bg-[#38bdf8]',
  emerald: 'bg-emerald-400',
  amber: 'bg-amber-400',
};

const BANNER_PRESETS: Array<{ id: string; label: string; className: string }> = [
  {
    id: 'local:preset_aurora',
    label: 'Aurora',
    className: 'bg-gradient-to-br from-[#081226] via-[#0e7490] to-[#38bdf8]',
  },
  {
    id: 'local:preset_cyber',
    label: 'Neon Göy',
    className: 'bg-gradient-to-r from-[#1e1b4b] via-[#2563eb] to-[#06b6d4]',
  },
  {
    id: 'local:preset_sunset',
    label: 'Günəş',
    className: 'bg-gradient-to-br from-[#450a0a] via-[#c2410c] to-[#f59e0b]',
  },
  {
    id: 'local:preset_obsidian',
    label: 'Titan',
    className: 'bg-gradient-to-br from-[#090d16] via-[#1e293b] to-[#475569]',
  },
  {
    id: 'local:preset_emerald',
    label: 'Zümrüd',
    className: 'bg-gradient-to-br from-[#022c22] via-[#047857] to-[#34d399]',
  },
  {
    id: 'local:preset_platinum',
    label: 'Platin',
    className: 'bg-gradient-to-br from-[#0f172a] via-[#334155] to-[#cbd5e1]',
  },
];

function isRemoteOrDataVideo(url: string): boolean {
  if (!url) return false;
  return /^https:\/\/.+\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(url) || url.startsWith('data:video/');
}

function isVideoBannerRef(url: string): boolean {
  return url.startsWith('local:bnr_') || isRemoteOrDataVideo(url);
}

function getBannerPresetClass(url: string): string | null {
  return BANNER_PRESETS.find((p) => p.id === url)?.className || null;
}

const SPEECH_LANG_MAP: Record<AppLang, string> = {
  az: 'az-AZ',
  tr: 'tr-TR',
  en: 'en-US',
  ru: 'ru-RU',
  de: 'de-DE',
  ar: 'ar-SA',
  es: 'es-ES',
  zh: 'zh-CN',
  ja: 'ja-JP',
  ko: 'ko-KR',
};

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal?: boolean }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const ChannelProfileView: React.FC<ChannelProfileViewProps> = ({
  lang,
  viewedProfile,
  currentUser,
  allProfiles = [],
  channel,
  videos,
  videoMetaById = {},
  stories,
  seenStoryIds,
  isSubscribed,
  profileSettings,
  onSaveProfileSettings,
  onUpdateChannel,
  challenges = [],
  polls = [],
  myCommunityRoles = {},
  replySeedVideo = null,
  onClearReplySeed,
  collabSeedProfile = null,
  onClearCollabSeed,
  onOpenSettings,
  onOpenAuth,
  onOpenProfile,
  onToggleSubscribe,
  onMessageUser,
  onPlayVideo,
  onOpenShorts,
  onDeleteVideo,
  onUpdateVideo,
  onPublishVideo,
  onCreateStory,
  onDeleteStory,
  onMarkStorySeen,
  autoOpenUpload,
  onClearAutoOpenUpload,
  onReportProfile,
  onReportTarget,
  isAdmin = false,
  onAdminAction,
  onNotify,
}) => {
  const s = t(lang);
  const [tab, setTab] = useState<
    'videos' | 'shorts' | 'questions' | 'achievements' | 'memories' | 'analytics' | 'about'
  >('videos');
  const [showStats, setShowStats] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [editingVideo, setEditingVideo] = useState<VideoItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [showStoryCreate, setShowStoryCreate] = useState(false);
  const [storyViewerIdx, setStoryViewerIdx] = useState<number | null>(null);
  const [bellMuted, setBellMuted] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Upload state
  const [upKind, setUpKind] = useState<VideoKind>('long');
  const [upTitle, setUpTitle] = useState('');
  const [upDesc, setUpDesc] = useState('');
  const [upHashtags, setUpHashtags] = useState('');
  const [upTranscript, setUpTranscript] = useState('');
  const [upReplyVideoId, setUpReplyVideoId] = useState('');
  const [upCollabUid, setUpCollabUid] = useState('');
  const [upMemoryFromId, setUpMemoryFromId] = useState('');
  const [upDur, setUpDur] = useState(42);
  const [upThumb, setUpThumb] = useState('');
  const [upFile, setUpFile] = useState<File | null>(null);
  const [upMemoryMediaUrl, setUpMemoryMediaUrl] = useState('');
  const [upError, setUpError] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<{ titles: string[]; ideas: string[] } | null>(null);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const [storyText, setStoryText] = useState('');
  const vidRef = useRef<HTMLInputElement>(null);

  // Channel & Profile Edit state
  const [showEditChannel, setShowEditChannel] = useState(false);
  const [editChName, setEditChName] = useState('');
  const [editChHandle, setEditChHandle] = useState('');
  const [editChDesc, setEditChDesc] = useState('');
  const [editChCountry, setEditChCountry] = useState('');
  const [editChAvatar, setEditChAvatar] = useState('');
  const [editChBanner, setEditChBanner] = useState('');
  const [editChBannerBlob, setEditChBannerBlob] = useState<Blob | null>(null);
  const [editChBannerPreview, setEditChBannerPreview] = useState('');
  const [editBannerTab, setEditBannerTab] = useState<'video' | 'image' | 'preset'>('video');
  const [editChError, setEditChError] = useState('');
  const [savingChannel, setSavingChannel] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerImgInputRef = useRef<HTMLInputElement>(null);
  const bannerVidInputRef = useRef<HTMLInputElement>(null);

  // Live banner playback controls
  const bannerVideoRef = useRef<HTMLVideoElement>(null);
  const [resolvedBannerVideoUrl, setResolvedBannerVideoUrl] = useState('');
  const [bannerPaused, setBannerPaused] = useState(false);
  const [bannerMuted, setBannerMuted] = useState(true);

  const profile = viewedProfile || currentUser;
  const isOwner = Boolean(
    currentUser && viewedProfile && viewedProfile.uid === currentUser.uid
  );
  const activeSettings = useMemo<ProfileSettings>(
    () => profileSettings || DEFAULT_PROFILE_SETTINGS(profile?.uid || 'guest'),
    [profileSettings, profile?.uid]
  );
  const detectedCountry = useMemo(() => detectLocalCountry(), []);
  const displayCountry =
    (activeSettings.country || '').trim() || (isOwner ? detectedCountry.nameAz : '');
  const displayCountryFlag = getCountryFlag(displayCountry);
  const [draftSettings, setDraftSettings] = useState<ProfileSettings>(() => ({
    ...activeSettings,
    country: activeSettings.country || '',
  }));
  const [savingSettings, setSavingSettings] = useState(false);
  const autoCountrySavedUidRef = useRef<string | null>(null);

  useEffect(() => {
    setDraftSettings({
      ...activeSettings,
      country: activeSettings.country || '',
    });
  }, [activeSettings]);

  // Automatically save the owner's detected country once so other users also see their flag
  useEffect(() => {
    if (
      !isOwner ||
      !currentUser ||
      !onSaveProfileSettings ||
      !profileSettings ||
      (profileSettings.country || '').trim() ||
      autoCountrySavedUidRef.current === currentUser.uid
    ) {
      return;
    }
    autoCountrySavedUidRef.current = currentUser.uid;
    void onSaveProfileSettings({
      ...profileSettings,
      uid: currentUser.uid,
      country: detectedCountry.nameAz,
    }).catch(() => {
      // non-blocking; owner can still set country manually
    });
  }, [isOwner, currentUser, onSaveProfileSettings, profileSettings, detectedCountry.nameAz]);

  useEffect(() => {
    if (autoOpenUpload) {
      setUpKind(autoOpenUpload);
      setShowUpload(true);
      onClearAutoOpenUpload?.();
    }
  }, [autoOpenUpload, onClearAutoOpenUpload]);

  useEffect(() => {
    if (replySeedVideo) {
      setUpKind(replySeedVideo.kind);
      setUpReplyVideoId(replySeedVideo.id);
      setUpTitle((prev) => prev || `Cavab: ${replySeedVideo.title.slice(0, 60)}`);
      setShowUpload(true);
      onClearReplySeed?.();
    }
  }, [replySeedVideo, onClearReplySeed]);

  useEffect(() => {
    if (collabSeedProfile) {
      setUpCollabUid(collabSeedProfile.uid);
      setShowUpload(true);
      onClearCollabSeed?.();
    }
  }, [collabSeedProfile, onClearCollabSeed]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const displayName = channel?.name || profile?.displayName || 'İstifadəçi';
  const avatarSrc = channel?.avatarUrl || profile?.avatarUrl || '';
  const handle = channel?.handle || profile?.handle || '';
  const bio =
    channel?.description ||
    profile?.bio ||
    (isOwner ? 'Kanalınızın təsvirini burada paylaşın.' : 'Bio əlavə edilməyib.');
  const rawBannerUrl = channel?.bannerUrl || '';
  const activePresetClass = getBannerPresetClass(rawBannerUrl);
  const isBannerVideo = isVideoBannerRef(rawBannerUrl);
  const isBannerImage =
    Boolean(rawBannerUrl) &&
    !isBannerVideo &&
    !activePresetClass &&
    (rawBannerUrl.startsWith('https://') || rawBannerUrl.startsWith('data:image/'));

  useEffect(() => {
    let active = true;
    let objectUrlToRevoke = '';
    if (!rawBannerUrl) {
      setResolvedBannerVideoUrl('');
      return;
    }
    if (isRemoteOrDataVideo(rawBannerUrl)) {
      setResolvedBannerVideoUrl(rawBannerUrl);
      return;
    }
    if (rawBannerUrl.startsWith('local:bnr_')) {
      loadLocalMediaBlobUrl(rawBannerUrl.slice(6))
        .then((url) => {
          if (!active) {
            if (url) URL.revokeObjectURL(url);
            return;
          }
          if (url) objectUrlToRevoke = url;
          setResolvedBannerVideoUrl(url || '');
        })
        .catch(() => {
          if (active) setResolvedBannerVideoUrl('');
        });
    } else {
      setResolvedBannerVideoUrl('');
    }
    return () => {
      active = false;
      if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
    };
  }, [rawBannerUrl]);

  useEffect(() => {
    return () => {
      if (editChBannerPreview && editChBannerPreview.startsWith('blob:')) {
        URL.revokeObjectURL(editChBannerPreview);
      }
    };
  }, [editChBannerPreview]);

  const openChannelEditor = () => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    setEditChName(channel?.name || currentUser.displayName || '');
    setEditChHandle(channel?.handle || currentUser.handle || '');
    setEditChDesc(channel?.description || currentUser.bio || '');
    setEditChCountry(activeSettings.country || detectedCountry.nameAz || '');
    setEditChAvatar(channel?.avatarUrl || currentUser.avatarUrl || '');
    const initialBanner = channel?.bannerUrl || '';
    setEditChBanner(initialBanner);
    setEditChBannerBlob(null);
    setEditChBannerPreview(
      initialBanner.startsWith('local:bnr_') ? resolvedBannerVideoUrl : initialBanner
    );
    setEditBannerTab(
      initialBanner.startsWith('local:preset_')
        ? 'preset'
        : isVideoBannerRef(initialBanner) || !initialBanner
          ? 'video'
          : 'image'
    );
    setEditChError('');
    setShowEditChannel(true);
  };

  const handleSaveChannelEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateChannel || !currentUser) return;
    const cleanName = editChName.trim();
    if (cleanName.length < 2) {
      setEditChError('Kanalın adı ən azı 2 simvol olmalıdır.');
      return;
    }
    if (editChBanner.startsWith('https://')) {
      const linkCheck = evaluateLinkSafety(editChBanner);
      if (linkCheck.level === 'problem') {
        setEditChError(linkCheck.reasons[0] || 'Banner linki təhlükəsiz deyil.');
        return;
      }
    }
    if (editChAvatar.startsWith('https://')) {
      const linkCheck = evaluateLinkSafety(editChAvatar);
      if (linkCheck.level === 'problem') {
        setEditChError(linkCheck.reasons[0] || 'Profil şəkil linki təhlükəsiz deyil.');
        return;
      }
    }
    setEditChError('');
    setSavingChannel(true);
    try {
      await onUpdateChannel({
        name: cleanName,
        handle: sanitizeHandle(editChHandle || cleanName),
        description: editChDesc.trim(),
        avatarUrl: editChAvatar.trim(),
        bannerUrl: editChBanner.trim(),
        bannerVideoBlob: editChBannerBlob || undefined,
      });
      if (onSaveProfileSettings && editChCountry.trim() !== (activeSettings.country || '').trim()) {
        await onSaveProfileSettings({
          ...activeSettings,
          uid: currentUser.uid,
          country: editChCountry.trim().slice(0, 40),
        });
      }
      setShowEditChannel(false);
    } catch (err) {
      if (err instanceof Error && err.message && !['INVALID_NAME', 'MEDIA_TOO_LARGE', 'MODERATION_BLOCKED', 'UNSAFE_LINK'].includes(err.message)) {
        setEditChError('Dəyişikliklər saxlanılarkən xəta baş verdi. Yenidən cəhd edin.');
      }
    } finally {
      setSavingChannel(false);
    }
  };

  const authorVideos = useMemo(() => {
    const uid = profile?.uid;
    if (!uid) return [];
    return videos.filter((v) => v.authorId === uid || (channel && v.channelId === channel.id && v.authorId === uid));
  }, [videos, profile, channel]);

  const longVideos = authorVideos.filter((v) => v.kind === 'long');
  const shortVideos = authorVideos.filter((v) => v.kind === 'short');
  const totalViews = authorVideos.reduce((acc, v) => acc + v.viewsCount, 0);
  const totalLikes = authorVideos.reduce((acc, v) => acc + v.likesCount, 0);
  const activeStories = stories.filter((st) => st.expiresAtMs > Date.now());

  const creatorAnalytics = useMemo(
    () =>
      buildRealCreatorAnalytics({
        authorVideos,
        followersCount: channel?.subscribersCount ?? profile?.followersCount ?? 0,
        metaByVideoId: videoMetaById,
      }),
    [authorVideos, channel?.subscribersCount, profile?.followersCount, videoMetaById]
  );

  const realMemories = useMemo(
    () => (profile?.uid ? computeMemoriesOnThisDay(videos, stories, profile.uid) : []),
    [videos, stories, profile?.uid]
  );

  const achievementBadges = useMemo(() => {
    const uid = profile?.uid || '';
    const collabsCount = authorVideos.filter(
      (v) =>
        videoMetaById[v.id]?.collabStatus === 'accepted' ||
        (videoMetaById[v.id]?.collabWithUid && videoMetaById[v.id]?.collabWithUid !== '')
    ).length;
    const challengeWins = challenges.filter(
      (c) => Boolean(c.winnerEntryId) && Boolean(profile?.displayName) && c.winnerAuthorName === profile?.displayName
    ).length;
    const pollsCreated = polls.filter((p) => p.authorId === uid).length;
    const communitiesJoined = Object.keys(myCommunityRoles).length;
    return computeRealAchievements({
      authorVideos,
      followersCount: channel?.subscribersCount ?? profile?.followersCount ?? 0,
      repliesCount: creatorAnalytics.repliesCount,
      collabsCount,
      challengesJoined: 0,
      challengeWins,
      pollsCreated,
      communitiesJoined: isOwner ? communitiesJoined : 0,
    });
  }, [
    profile?.uid,
    profile?.followersCount,
    channel?.subscribersCount,
    authorVideos,
    videoMetaById,
    challenges,
    polls,
    myCommunityRoles,
    creatorAnalytics.repliesCount,
    isOwner,
  ]);

  const handleToggleSpeechRecognition = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      setUpError(
        'Brauzer səs tanımanı (Web Speech API) dəstəkləmir. Android Chrome istifadə edin və ya mətni əl ilə yazın.'
      );
      return;
    }
    setUpError('');
    try {
      const rec = new Ctor();
      rec.lang = SPEECH_LANG_MAP[lang] || 'az-AZ';
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (ev) => {
        const chunks: string[] = [];
        for (let i = 0; i < ev.results.length; i++) {
          const item = ev.results[i];
          if (item?.isFinal !== false && item?.[0]?.transcript) {
            chunks.push(item[0].transcript.trim());
          }
        }
        if (chunks.length > 0) {
          setUpTranscript((prev) => `${prev ? `${prev} ` : ''}${chunks[chunks.length - 1]}`.slice(0, 4000));
        }
      };
      rec.onerror = () => {
        setListening(false);
        setUpError('Mikrofon icazəsi alınmadı və ya səs tanıma dayandı.');
      };
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
      setUpError('Səs tanıma başladıla bilmədi.');
    }
  };

  const handleRunVideoAssist = async () => {
    const topic = (upTitle || upDesc || upTranscript).trim();
    if (!topic) {
      setUpError('Qaim AI üçün əvvəlcə başlıq və ya altyazı mətni daxil edin.');
      return;
    }
    setUpError('');
    setAiBusy(true);
    try {
      const res = await runVideoAssistViaServer({
        topic,
        transcript: upTranscript,
        preferredLang: lang,
      });
      if (!res.ok) {
        setUpError(res.message);
        return;
      }
      if (res.data.description && !upDesc.trim()) {
        setUpDesc(res.data.description);
      }
      if (res.data.hashtags.length > 0) {
        setUpHashtags(res.data.hashtags.join(' '));
      }
      if (res.data.cleanTranscript && upTranscript.trim()) {
        setUpTranscript(res.data.cleanTranscript);
      }
      setAiSuggestions({
        titles: res.data.titles,
        ideas: res.data.ideas,
      });
      onNotify?.('Qaim AI təklifləri hazırdır');
    } finally {
      setAiBusy(false);
    }
  };

  const handleReshareMemory = (video: VideoItem) => {
    setUpKind(video.kind);
    setUpTitle(`Xatirə: ${video.title}`.slice(0, 120));
    setUpDesc(video.description);
    setUpMemoryMediaUrl(video.storageMode === 'url' ? video.mediaUrl : '');
    setUpThumb(video.thumbnailUrl);
    setUpMemoryFromId(video.id);
    setShowUpload(true);
  };

  const handleCopyChannelUrl = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/?channel=${encodeURIComponent(handle)}`);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    if (!upTitle.trim()) return;
    setUpError('');
    setBusy(true);
    try {
      const maxD = upKind === 'long' ? MAX_LONG_DURATION_SEC : MAX_SHORT_DURATION_SEC;
      let mediaUrl = upMemoryMediaUrl;
      let storageMode: 'url' | 'inline' | 'local' = mediaUrl ? 'url' : 'inline';
      let localBlob: Blob | undefined;
      if (!upFile && !mediaUrl) {
        setUpError('Zəhmət olmasa cihazdan bir video faylı seçin.');
        return;
      }
      if (upFile) {
        if (upDur > maxD) {
          setUpError(
            upKind === 'short'
              ? 'Qısa video (Shorts) maksimum 10 dəqiqə ola bilər.'
              : 'Uzun video maksimum 3 saat ola bilər.'
          );
          return;
        }
        if (upFile.size > 150 * 1024 * 1024) {
          setUpError('Video faylı 150 MB-dan böyükdür. Daha kiçik həcmli video seçin.');
          return;
        }
        const check = await validateUploadedFile(upFile, 'video');
        if (!check.ok) {
          setUpError(check.reason || 'Bu video faylı təhlükəsizlik yoxlamasından keçmədi.');
          void recordSecurityEvent({
            actorId: currentUser.uid,
            eventType: 'malicious_file',
            severity: 'warning',
            summary: `Video faylı bloklandı: ${check.reason || upFile.name}`,
          });
          return;
        }
        // Always upload gallery videos to the server so all users globally can watch them
        mediaUrl = '';
        storageMode = 'local';
        localBlob = upFile;
        setUploadProgress(0);
      }
      const replyTarget = upReplyVideoId
        ? videos.find((v) => v.id === upReplyVideoId) || null
        : null;
      const collabTarget = upCollabUid
        ? allProfiles.find((p) => p.uid === upCollabUid) || null
        : null;
      const durationSec = Math.min(maxD, Math.max(1, upDur));
      const parsedHashtags = parseHashtagList(upHashtags);
      const cleanTranscript = upTranscript.trim().slice(0, 4000);
      const subtitles = cleanTranscript
        ? buildSubtitlesFromTranscript(cleanTranscript, durationSec)
        : [];
      const hasMeta =
        parsedHashtags.length > 0 ||
        cleanTranscript.length > 0 ||
        Boolean(replyTarget) ||
        Boolean(collabTarget) ||
        Boolean(upMemoryFromId);

      await onPublishVideo({
        channelId: channel?.id || '',
        channelName: channel?.name || displayName,
        kind: upKind,
        title: upTitle.trim(),
        description: upDesc.trim(),
        category: 'Craft',
        durationSec,
        thumbnailUrl: upThumb,
        mediaUrl,
        storageMode,
        localBlob,
        onProgress: upFile ? (pct) => setUploadProgress(pct) : undefined,
        meta: hasMeta
          ? {
              hashtags: parsedHashtags,
              transcript: cleanTranscript,
              subtitles,
              replyToVideoId: replyTarget?.id || '',
              replyToTitle: replyTarget?.title || '',
              replyToAuthorName: replyTarget?.authorName || '',
              collabWithUid: collabTarget?.uid || '',
              collabWithName: collabTarget?.displayName || '',
              memoryResharedFromId: upMemoryFromId,
            }
          : undefined,
      });
      setUpTitle('');
      setUpDesc('');
      setUpHashtags('');
      setUpTranscript('');
      setUpReplyVideoId('');
      setUpCollabUid('');
      setUpMemoryFromId('');
      setAiSuggestions(null);
      setUpMemoryMediaUrl('');
      setUpFile(null);
      setUpThumb('');
      setUpError('');
      setUploadProgress(null);
      setShowUpload(false);
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Video yüklənərkən xəta baş verdi. Zəhmət olmasa yenidən cəhd edin.';
      setUpError(msg);
      setUploadProgress(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`qz-page-enter max-w-3xl mx-auto pb-24 ${THEME_SURFACE_MAP[activeSettings.theme] || ''}`}>
      {/* Cinematic photo / video / preset hero banner */}
      <div
        className={`h-44 sm:h-56 sm:mt-3 sm:mx-4 sm:rounded-3xl relative overflow-hidden ring-1 ring-white/10 ${
          activePresetClass || THEME_BANNER_MAP[activeSettings.theme] || 'qz-banner-gradient'
        }`}
      >
        {isBannerVideo && resolvedBannerVideoUrl ? (
          <video
            ref={bannerVideoRef}
            key={resolvedBannerVideoUrl}
            src={resolvedBannerVideoUrl}
            autoPlay
            loop
            muted={bannerMuted}
            playsInline
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : isBannerImage ? (
          <img
            src={rawBannerUrl}
            alt={displayName}
            className="absolute inset-0 w-full h-full object-cover qz-ambient-play"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(circle_at_18%_22%,rgba(255,255,255,0.22),transparent_48%),radial-gradient(circle_at_84%_78%,rgba(56,189,248,0.24),transparent_52%)]"
          />
        )}

        {/* Smooth cinematic vignette scrim */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0a0e17]/80 via-[#0a0e17]/15 to-black/25 pointer-events-none"
        />

        {/* Top-left owner edit trigger */}
        {isOwner && currentUser && onUpdateChannel && (
          <button
            type="button"
            onClick={openChannelEditor}
            className="absolute top-3 left-3 min-h-[38px] px-3.5 rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-black/65 transition-colors keep-white"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Kanalı düzəlt</span>
          </button>
        )}

        {/* Top-right media + action controls */}
        <div className="absolute top-3 right-3 flex items-center gap-2">
          {isBannerVideo && resolvedBannerVideoUrl && (
            <>
              <button
                type="button"
                onClick={() => {
                  const v = bannerVideoRef.current;
                  if (!v) return;
                  if (v.paused) {
                    v.play().catch(() => {});
                    setBannerPaused(false);
                  } else {
                    v.pause();
                    setBannerPaused(true);
                  }
                }}
                aria-label={bannerPaused ? 'Banner videosunu oynat' : 'Banner videosunu saxla'}
                className="min-h-[38px] min-w-[38px] rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-white flex items-center justify-center cursor-pointer hover:bg-black/65 keep-white"
              >
                {bannerPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !bannerMuted;
                  setBannerMuted(next);
                  if (bannerVideoRef.current) bannerVideoRef.current.muted = next;
                }}
                aria-label={bannerMuted ? 'Səsi aç' : 'Səsi bağla'}
                className="min-h-[38px] min-w-[38px] rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-white flex items-center justify-center cursor-pointer hover:bg-black/65 keep-white"
              >
                {bannerMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </>
          )}
          <button
            onClick={() => setShowQrModal(true)}
            aria-label="Profil QR kodu"
            title="QR kod"
            className="min-h-[38px] min-w-[38px] rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-white flex items-center justify-center cursor-pointer hover:bg-black/65 keep-white"
          >
            <QrCode className="w-4 h-4" />
          </button>
          <button
            onClick={onOpenSettings}
            aria-label={s.settings}
            className="min-h-[38px] min-w-[38px] rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-white flex items-center justify-center cursor-pointer hover:bg-black/65 keep-white"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="px-4 -mt-10 relative space-y-4">
        {/* Avatar + Name + Camera badge */}
        <div className="flex items-end gap-3.5">
          <div className="relative shrink-0">
            <button
              onClick={() => {
                if (activeStories.length > 0) setStoryViewerIdx(0);
                else if (isOwner && onUpdateChannel && currentUser) openChannelEditor();
                else if (isOwner) setShowStoryCreate(true);
              }}
              className="cursor-pointer block"
            >
              <Avatar
                src={avatarSrc}
                name={displayName}
                size="lg"
                hasStory={activeStories.length > 0}
                gradientClass="bg-gradient-to-br from-[#22d3ee] to-[#2563eb]"
                className="border-[3.5px] border-[#0a0e17] w-[78px] h-[78px] text-2xl shadow-xl"
              />
            </button>
            {isOwner && currentUser && onUpdateChannel && (
              <button
                type="button"
                onClick={openChannelEditor}
                aria-label="Profil şəkli və kanalı dəyiş"
                title="Profil şəkli dəyiş"
                className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-[#2563eb] border-2 border-[#0a0e17] text-white flex items-center justify-center cursor-pointer hover:bg-[#3b82f6] shadow-md keep-white"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="pb-1 min-w-0 flex-1">
            <h1 className="font-display text-xl font-bold text-white flex items-center gap-1.5 min-w-0">
              <span className="truncate">{displayName}</span>
              {displayCountryFlag && (
                <span
                  title={getCountryDisplayName(displayCountry)}
                  aria-label={getCountryDisplayName(displayCountry)}
                  className="shrink-0 text-[20px] leading-none select-none"
                >
                  {displayCountryFlag}
                </span>
              )}
            </h1>
            <p className="text-xs text-[#8b95a7] truncate">
              {handle ? `@${handle}` : 'ismutfagat'}
              {displayCountry ? ` · ${getCountryDisplayName(displayCountry)}` : ''}
            </p>
          </div>
        </div>

        {/* 3-column stats box */}
        <div className="grid grid-cols-3 rounded-2xl bg-[#131823] border border-white/[0.07] py-3 text-center">
          <div>
            <div className="text-base font-bold text-white tabular-nums">
              {formatCompactCount(channel?.subscribersCount ?? profile?.followersCount ?? 0)}
            </div>
            <div className="text-[11px] text-[#8b95a7]">{s.subscribers}</div>
          </div>
          <div className="border-x border-white/[0.07]">
            <div className="text-base font-bold text-white tabular-nums">{authorVideos.length}</div>
            <div className="text-[11px] text-[#8b95a7]">{s.video.toLowerCase()}</div>
          </div>
          <div>
            <div className="text-base font-bold text-white tabular-nums">
              {formatCompactCount(totalViews)}
            </div>
            <div className="text-[11px] text-[#8b95a7]">{s.views}</div>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-[#cbd5e1] leading-relaxed">{bio}</p>

        {/* Action row */}
        {isOwner ? (
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => (currentUser ? setShowUpload(true) : onOpenAuth())}
              className="flex-1 min-h-[42px] rounded-full qz-blue-btn text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>{currentUser ? s.manageChannel : s.signIn}</span>
            </button>
            <button
              onClick={() => setShowStats(true)}
              className="flex-1 min-h-[42px] rounded-full bg-[#151c2b] border border-white/[0.08] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <BarChart3 className="w-4 h-4" />
              <span>{s.statistics}</span>
            </button>
            <button
              onClick={() => (currentUser ? setShowStoryCreate(true) : onOpenAuth())}
              aria-label="24h status"
              title="24h status"
              className="w-11 h-11 rounded-full bg-[#151c2b] border border-white/[0.08] text-[#cbd5e1] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => {
                const targetChannelId =
                  channel?.id ||
                  (profile ? `ch_${profile.uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16)}` : '');
                if (targetChannelId) onToggleSubscribe(targetChannelId);
              }}
              className={`flex-1 min-h-[42px] rounded-full text-xs sm:text-sm font-semibold cursor-pointer ${
                isSubscribed
                  ? 'bg-[#151c2b] border border-white/15 text-[#cbd5e1]'
                  : 'qz-blue-btn text-white'
              }`}
            >
              {isSubscribed ? s.subscribed : s.subscribe}
            </button>
            <button
              onClick={() => profile && onMessageUser(profile)}
              className="flex-1 min-h-[42px] rounded-full bg-[#151c2b] border border-white/[0.08] text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              {s.writeMessage}
            </button>
            <button
              onClick={() => setBellMuted((m) => !m)}
              aria-label="Notifications"
              title={bellMuted ? 'Bildirişləri aç' : 'Bildirişləri susdur'}
              className={`w-11 h-11 rounded-full bg-[#151c2b] border border-white/[0.08] flex items-center justify-center shrink-0 cursor-pointer ${
                bellMuted ? 'text-[#6f7b91]' : 'text-[#f59e0b]'
              }`}
            >
              {bellMuted ? (
                <BellOff className="w-4 h-4" />
              ) : (
                <Bell className="w-4 h-4" fill="currentColor" />
              )}
            </button>
            {viewedProfile && onReportProfile && (
              <button
                onClick={() => onReportProfile(viewedProfile)}
                aria-label="Şikayət və ya blokla"
                title="Şikayət et / Blokla"
                className="w-11 h-11 rounded-full bg-[#151c2b] border border-white/[0.08] flex items-center justify-center shrink-0 cursor-pointer text-[#8b95a7] hover:text-rose-400"
              >
                <Flag className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Admin moderation bar (visible strictly to verified primary admin) */}
        {isAdmin && onAdminAction && channel && !isOwner && (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Admin idarəsi (kanal)</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onAdminAction({
                    mode: 'warn',
                    targetType: 'channel',
                    targetId: channel.id,
                    targetLabel: channel.name || displayName,
                    recipientId: channel.ownerId || profile?.uid || '',
                  })
                }
                className="h-8 px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Uyarı göndər</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onAdminAction({
                    mode: 'delete',
                    targetType: 'channel',
                    targetId: channel.id,
                    targetLabel: channel.name || displayName,
                    recipientId: channel.ownerId || profile?.uid || '',
                  })
                }
                className="h-8 px-3 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Kanalı sil</span>
              </button>
            </div>
          </div>
        )}

        {/* Horizontally scrollable tabs */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-white/[0.08] pt-1">
          {(
            [
              { id: 'videos', label: s.videosTab },
              { id: 'shorts', label: s.shortsTab },
              { id: 'questions', label: 'Suallar' },
              { id: 'achievements', label: 'Nailiyyətlər' },
              { id: 'memories', label: 'Xatirələr' },
              { id: 'analytics', label: 'Statistika' },
              { id: 'about', label: s.aboutTab },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`px-3 py-2.5 text-xs sm:text-sm font-semibold relative shrink-0 whitespace-nowrap cursor-pointer ${
                tab === item.id ? 'text-white' : 'text-[#8b95a7]'
              }`}
            >
              {item.label}
              {tab === item.id && (
                <span
                  className={`absolute bottom-0 inset-x-2 h-[2px] ${
                    ACCENT_RING_MAP[activeSettings.accentColor] || 'bg-[#2f7cf6]'
                  }`}
                />
              )}
            </button>
          ))}
        </div>

        {/* Videolar Tab */}
        {tab === 'videos' && (
          <div
            className={
              activeSettings.layout === 'showcase'
                ? 'grid grid-cols-1 sm:grid-cols-2 gap-3'
                : 'space-y-3'
            }
          >
            {longVideos.length === 0 ? (
              <div className="sm:col-span-2 py-12 px-6 text-center rounded-2xl bg-[#131823] border border-white/[0.07] space-y-3">
                <p className="text-sm font-semibold text-white">Hələ uzun video yoxdur</p>
                {isOwner && currentUser && (
                  <button
                    onClick={() => {
                      setUpKind('long');
                      setShowUpload(true);
                    }}
                    className="min-h-[38px] px-5 rounded-full qz-blue-btn text-white text-xs font-semibold cursor-pointer"
                  >
                    {s.uploadVideo}
                  </button>
                )}
              </div>
            ) : (
              longVideos.map((vid) => {
                const vMeta = videoMetaById[vid.id];
                const isShowcase = activeSettings.layout === 'showcase';
                const isCompact = activeSettings.layout === 'compact';
                return (
                  <div
                    key={vid.id}
                    className={
                      isShowcase
                        ? 'rounded-2xl bg-[#131823] border border-white/[0.07] overflow-hidden'
                        : 'flex items-start gap-3 p-1 rounded-xl hover:bg-white/[0.03]'
                    }
                  >
                    <button
                      onClick={() => onPlayVideo(vid)}
                      className={`relative aspect-video overflow-hidden bg-[#131823] shrink-0 cursor-pointer keep-white ${
                        isShowcase
                          ? 'w-full'
                          : isCompact
                            ? 'w-24 rounded-lg'
                            : 'w-32 sm:w-40 rounded-xl'
                      }`}
                    >
                      {vid.thumbnailUrl ? (
                        <img src={vid.thumbnailUrl} alt={vid.title} className="w-full h-full object-cover" />
                      ) : (
                        <SceneArtwork variant={getSceneVariant(vid.id)} />
                      )}
                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-white font-mono text-[10px] tabular-nums">
                        {formatDuration(vid.durationSec)}
                      </span>
                    </button>
                    <div className={`min-w-0 flex-1 space-y-1 ${isShowcase ? 'p-3' : ''}`}>
                      <button
                        onClick={() => onPlayVideo(vid)}
                        className="text-left text-sm font-semibold text-white line-clamp-2 cursor-pointer"
                      >
                        {vid.title}
                      </button>
                      <p className="text-[11px] text-[#8b95a7] tabular-nums">
                        {formatCompactCount(vid.viewsCount)} {s.views} · {formatRelativeTime(vid.createdAt)}
                      </p>
                      {(vMeta?.replyToVideoId || (vMeta?.collabWithName && vMeta.collabStatus !== 'none')) && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {vMeta.replyToVideoId && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-[#94a3b8] bg-white/[0.06] px-1.5 py-0.5 rounded">
                              <CornerUpLeft className="w-2.5 h-2.5" /> Cavab
                            </span>
                          )}
                          {vMeta.collabWithName && vMeta.collabStatus !== 'none' && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-[#94a3b8] bg-white/[0.06] px-1.5 py-0.5 rounded">
                              <Users className="w-2.5 h-2.5" /> {vMeta.collabWithName}
                            </span>
                          )}
                        </div>
                      )}
                      {((isOwner && !vid.isShowcase) || (isAdmin && !isOwner && onAdminAction)) && (
                        <div className="flex items-center gap-3 pt-1 text-[11px]">
                          {isOwner && !vid.isShowcase && (
                            <>
                              <button
                                onClick={() => {
                                  setEditingVideo(vid);
                                  setEditTitle(vid.title);
                                  setEditDesc(vid.description);
                                }}
                                className="text-[#3b82f6] flex items-center gap-1 cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" /> {s.edit}
                              </button>
                              <button
                                onClick={() => onDeleteVideo(vid)}
                                className="text-rose-400 flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" /> {s.delete}
                              </button>
                            </>
                          )}
                          {isAdmin && !isOwner && onAdminAction && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  onAdminAction({
                                    mode: 'warn',
                                    targetType: vid.kind === 'short' ? 'short' : 'video',
                                    targetId: vid.id,
                                    targetLabel: vid.title,
                                    recipientId: vid.authorId,
                                  })
                                }
                                className="text-amber-400 flex items-center gap-1 cursor-pointer"
                              >
                                <AlertTriangle className="w-3 h-3" /> Uyarı
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onAdminAction({
                                    mode: 'delete',
                                    targetType: vid.kind === 'short' ? 'short' : 'video',
                                    targetId: vid.id,
                                    targetLabel: vid.title,
                                    recipientId: vid.authorId,
                                  })
                                }
                                className="text-rose-400 flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" /> Sil
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Question Box Tab */}
        {tab === 'questions' && profile?.uid && (
          <QuestionBoxPanel
            profileUid={profile.uid}
            profileName={displayName}
            isOwner={isOwner}
            isOpen={activeSettings.questionBoxOpen}
            currentUser={currentUser}
            onRequireAuth={onOpenAuth}
            onReportTarget={onReportTarget}
            onNotify={(m) => onNotify?.(m)}
          />
        )}

        {/* Achievements Tab */}
        {tab === 'achievements' && (
          <ProfileInsightsPanel
            mode="achievements"
            isOwner={isOwner}
            settings={activeSettings}
            badges={achievementBadges}
          />
        )}

        {/* Memories Tab */}
        {tab === 'memories' && (
          <ProfileInsightsPanel
            mode="memories"
            isOwner={isOwner}
            settings={activeSettings}
            memories={realMemories}
            onPlayVideo={onPlayVideo}
            onReshareMemory={isOwner ? handleReshareMemory : undefined}
          />
        )}

        {/* Real Analytics Tab */}
        {tab === 'analytics' && (
          <ProfileInsightsPanel
            mode="analytics"
            isOwner={isOwner}
            settings={activeSettings}
            analytics={creatorAnalytics}
            onPlayVideo={onPlayVideo}
          />
        )}

        {/* Shorts Tab (3-column grid) */}
        {tab === 'shorts' && (
          shortVideos.length === 0 ? (
            <div className="py-12 px-6 text-center rounded-2xl bg-[#131823] border border-white/[0.07] space-y-3">
              <p className="text-sm font-semibold text-white">Hələ Shorts yoxdur</p>
              {isOwner && currentUser && (
                <button
                  onClick={() => {
                    setUpKind('short');
                    setShowUpload(true);
                  }}
                  className="min-h-[38px] px-5 rounded-full qz-blue-btn text-white text-xs font-semibold cursor-pointer"
                >
                  {s.shootShort}
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {shortVideos.map((sh) => (
                <button
                  key={sh.id}
                  onClick={() => onOpenShorts(sh.id)}
                  className="relative aspect-[9/14] rounded-xl overflow-hidden bg-[#131823] cursor-pointer keep-white"
                >
                  {sh.thumbnailUrl ? (
                    <img src={sh.thumbnailUrl} alt={sh.title} className="w-full h-full object-cover" />
                  ) : (
                    <SceneArtwork variant={getSceneVariant(sh.id)} />
                  )}
                  <span className="absolute bottom-1.5 left-1.5 text-[10px] font-semibold text-white tabular-nums flex items-center gap-0.5">
                    <Play className="w-3 h-3" fill="currentColor" />
                    {formatCompactCount(sh.viewsCount)}
                  </span>
                </button>
              ))}
            </div>
          )
        )}

        {/* Haqqında Tab */}
        {tab === 'about' && (
          <div className="space-y-3">
            <div className="p-4 rounded-2xl bg-[#131823] border border-white/[0.07] space-y-1.5">
              <h2 className="text-xs font-bold text-white">{s.description}</h2>
              <p className="text-xs text-[#cbd5e1] leading-relaxed">
                {channel?.description || bio}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#131823] border border-white/[0.07] space-y-3 text-xs text-[#cbd5e1]">
              <button
                onClick={handleCopyChannelUrl}
                className="flex items-center gap-2.5 hover:text-[#3b82f6] transition-colors cursor-pointer"
              >
                {copiedUrl ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Link2 className="w-4 h-4 text-[#8b95a7]" />
                )}
                <span>{window.location.host}/@{handle}</span>
                {copiedUrl && <span className="text-emerald-400 text-[11px]">Kopyalandı</span>}
              </button>
              {profile?.createdAt ? (
                <div className="flex items-center gap-2.5">
                  <Calendar className="w-4 h-4 text-[#8b95a7]" />
                  <span>
                    {s.joined}:{' '}
                    {new Date(toMillis(profile.createdAt)).toLocaleDateString('az-AZ', {
                      month: 'long',
                      year: 'numeric',
                    })}
                  </span>
                </div>
              ) : null}
              <div className="flex items-center gap-2.5">
                <Eye className="w-4 h-4 text-[#8b95a7]" />
                <span className="tabular-nums">
                  {s.totalViews}: {formatCompactCount(totalViews)}
                </span>
              </div>
              {displayCountry && (
                <div className="flex items-center gap-2 text-[#cbd5e1]">
                  {displayCountryFlag && (
                    <span className="text-base leading-none">{displayCountryFlag}</span>
                  )}
                  <span>Ölkə: {getCountryDisplayName(displayCountry)}</span>
                </div>
              )}
            </div>

            {isOwner && currentUser && onSaveProfileSettings && (
              <div className="p-4 rounded-2xl bg-[#131823] border border-white/[0.07] space-y-4">
                <h2 className="text-xs font-bold text-white">Profil dizaynı və məxfilik</h2>

                <div className="space-y-1.5">
                  <p className="text-[11px] text-[#8b95a7]">Mövzu</p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['obsidian', 'midnight', 'graphite', 'alabaster'] as ProfileThemeId[]).map(
                      (th) => (
                        <button
                          key={th}
                          type="button"
                          onClick={() => setDraftSettings((p) => ({ ...p, theme: th }))}
                          className={`py-2 rounded-lg text-[11px] font-semibold capitalize border cursor-pointer ${
                            draftSettings.theme === th
                              ? 'bg-white text-[#0a0e17] border-white'
                              : 'bg-[#0a0e17] text-[#cbd5e1] border-white/10'
                          }`}
                        >
                          {th}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] text-[#8b95a7]">Video düzülüşü</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'grid', label: 'Standart' },
                        { id: 'showcase', label: 'Vitrin' },
                        { id: 'compact', label: 'Kompakt' },
                      ] as Array<{ id: ProfileLayoutId; label: string }>
                    ).map((ly) => (
                      <button
                        key={ly.id}
                        type="button"
                        onClick={() => setDraftSettings((p) => ({ ...p, layout: ly.id }))}
                        className={`py-2 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                          draftSettings.layout === ly.id
                            ? 'bg-white text-[#0a0e17] border-white'
                            : 'bg-[#0a0e17] text-[#cbd5e1] border-white/10'
                        }`}
                      >
                        {ly.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] text-[#8b95a7]">Vurğu rəngi</p>
                  <div className="flex items-center gap-2">
                    {(['silver', 'cyan', 'emerald', 'amber'] as ProfileAccentId[]).map((ac) => (
                      <button
                        key={ac}
                        type="button"
                        onClick={() => setDraftSettings((p) => ({ ...p, accentColor: ac }))}
                        aria-label={ac}
                        className={`w-8 h-8 rounded-full border-2 cursor-pointer ${
                          ACCENT_RING_MAP[ac]
                        } ${draftSettings.accentColor === ac ? 'border-white scale-110' : 'border-transparent opacity-60'}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] text-[#8b95a7]">
                    Yaşadığınız ölkə (kanal adının yanında bayraq)
                  </label>
                  <select
                    value={draftSettings.country || ''}
                    onChange={(e) =>
                      setDraftSettings((p) => ({ ...p, country: e.target.value.slice(0, 40) }))
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#0a0e17] border border-white/10 text-xs text-white focus:outline-none focus:border-white/30"
                  >
                    <option value="">Seçilməyib</option>
                    {WORLD_COUNTRIES.map((c) => (
                      <option key={c.code} value={c.nameAz}>
                        {c.flag} {c.nameAz}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2 text-xs text-[#cbd5e1]">
                  {(
                    [
                      ['questionBoxOpen', 'Sual qutusu açıqdır'],
                      ['memoriesPrivate', 'Xatirələri yalnız mən görüm'],
                      ['showStats', 'Statistikanı profilimdə göstər'],
                      ['videoReplyAllowed', 'Videolarıma cavab videosuna icazə ver'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center justify-between gap-3 cursor-pointer">
                      <span>{label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(draftSettings[key])}
                        onChange={(e) =>
                          setDraftSettings((p) => ({ ...p, [key]: e.target.checked }))
                        }
                        className="accent-white w-4 h-4"
                      />
                    </label>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={async () => {
                    setSavingSettings(true);
                    try {
                      await onSaveProfileSettings({
                        ...draftSettings,
                        country: (draftSettings.country || '').trim().slice(0, 40),
                        uid: currentUser.uid,
                      });
                      onNotify?.('Profil parametrləri yadda saxlanıldı');
                    } catch {
                      onNotify?.('Parametrlər saxlanılmadı');
                    } finally {
                      setSavingSettings(false);
                    }
                  }}
                  className="w-full min-h-[40px] rounded-xl bg-white text-[#0a0e17] text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingSettings ? 'Saxlanır...' : 'Dizayn və məxfiliyi saxla'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Stats sheet */}
      {showStats && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowStats(false)}
        >
          <div
            className="w-full sm:max-w-sm bg-[#121826] border border-white/10 rounded-t-2xl sm:rounded-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white">{s.statistics}</h2>
              <button onClick={() => setShowStats(false)} className="text-[#8b95a7] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="p-4 rounded-xl bg-[#182135] border border-white/[0.06]">
                <div className="text-xl font-bold text-white tabular-nums">
                  {formatCompactCount(totalViews)}
                </div>
                <div className="text-xs text-[#8b95a7]">{s.totalViews}</div>
              </div>
              <div className="p-4 rounded-xl bg-[#182135] border border-white/[0.06]">
                <div className="text-xl font-bold text-white tabular-nums">
                  {authorVideos.length}
                </div>
                <div className="text-xs text-[#8b95a7]">{s.videosTab}</div>
              </div>
              <div className="p-4 rounded-xl bg-[#182135] border border-white/[0.06]">
                <div className="text-xl font-bold text-white tabular-nums">
                  {formatCompactCount(totalLikes)}
                </div>
                <div className="text-xs text-[#8b95a7]">{s.likes}</div>
              </div>
              <div className="p-4 rounded-xl bg-[#182135] border border-white/[0.06]">
                <div className="text-xl font-bold text-white tabular-nums">
                  {formatCompactCount(channel?.subscribersCount ?? profile?.followersCount ?? 0)}
                </div>
                <div className="text-xs text-[#8b95a7]">{s.subscribers}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Video Modal */}
      {editingVideo && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setEditingVideo(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!editTitle.trim() || !onUpdateVideo) return;
              await onUpdateVideo(editingVideo, {
                title: editTitle.trim(),
                description: editDesc.trim(),
              });
              setEditingVideo(null);
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-[#121826] border border-white/10 rounded-t-2xl sm:rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white">{s.edit}</h2>
              <button type="button" onClick={() => setEditingVideo(null)} className="text-[#8b95a7] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              required
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              placeholder={s.title}
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0a0e17] border border-white/10 text-sm text-white focus:outline-none focus:border-[#2f7cf6]"
            />
            <textarea
              rows={3}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              placeholder={s.description}
              className="w-full p-3 rounded-xl bg-[#0a0e17] border border-white/10 text-sm text-white focus:outline-none resize-none"
            />
            <button
              type="submit"
              className="w-full min-h-[42px] rounded-xl qz-blue-btn text-white text-sm font-semibold cursor-pointer"
            >
              {s.save}
            </button>
          </form>
        </div>
      )}

      {/* Upload Video / Short modal */}
      {showUpload && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => !busy && setShowUpload(false)}
        >
          <form
            onSubmit={handleUploadSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-[#121826] border border-white/10 rounded-t-2xl sm:rounded-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white">{s.uploadVideo}</h2>
              <button
                type="button"
                disabled={busy}
                onClick={() => setShowUpload(false)}
                className="text-[#8b95a7] cursor-pointer disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#0a0e17] rounded-xl">
              {(['long', 'short'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  disabled={busy}
                  onClick={() => setUpKind(k)}
                  className={`py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    upKind === k ? 'qz-blue-btn text-white' : 'text-[#8b95a7]'
                  }`}
                >
                  {k === 'long' ? 'Video (≤ 5h)' : 'Shorts (≤ 5m)'}
                </button>
              ))}
            </div>

            <input
              required
              value={upTitle}
              onChange={(e) => setUpTitle(e.target.value)}
              placeholder={s.title}
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0a0e17] border border-white/10 text-sm text-white focus:outline-none focus:border-[#2f7cf6]"
            />
            <textarea
              rows={2}
              value={upDesc}
              onChange={(e) => setUpDesc(e.target.value)}
              placeholder={s.description}
              className="w-full p-3 rounded-xl bg-[#0a0e17] border border-white/10 text-sm text-white focus:outline-none resize-none"
            />
            <input
              value={upHashtags}
              onChange={(e) => setUpHashtags(e.target.value)}
              placeholder="Həştəqlər (məs. #baku #texnologiya)"
              className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#0a0e17] border border-white/10 text-xs text-white focus:outline-none"
            />

            {/* Transcript & Auto-subtitles + Qaim AI Editor */}
            <div className="space-y-2 rounded-xl bg-[#0a0e17] border border-white/10 p-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-semibold text-[#cbd5e1]">
                  Altyazı / Danışılan mətn
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleToggleSpeechRecognition}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                      listening
                        ? 'bg-rose-500 text-white'
                        : 'bg-white/10 hover:bg-white/20 text-white'
                    }`}
                  >
                    {listening ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                    <span>{listening ? 'Dayandır' : 'Avto-altyazı'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={handleRunVideoAssist}
                    className="px-2.5 py-1 rounded-lg bg-white text-[#0a0e17] text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{aiBusy ? 'AI...' : 'Qaim AI'}</span>
                  </button>
                </div>
              </div>
              <textarea
                rows={3}
                value={upTranscript}
                onChange={(e) => setUpTranscript(e.target.value)}
                placeholder="Videoda danışılan sözlər (axtarış və avtomatik altyazı seqmentləri üçün)..."
                className="w-full p-2.5 rounded-lg bg-[#121826] border border-white/10 text-xs text-white focus:outline-none resize-none"
              />
              {aiSuggestions && (aiSuggestions.titles.length > 0 || aiSuggestions.ideas.length > 0) && (
                <div className="space-y-1.5 pt-1 border-t border-white/[0.06]">
                  {aiSuggestions.titles.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {aiSuggestions.titles.slice(0, 3).map((ttl) => (
                        <button
                          key={ttl}
                          type="button"
                          onClick={() => setUpTitle(ttl)}
                          className="text-[10px] px-2 py-1 rounded-md bg-white/[0.08] hover:bg-white/[0.16] text-white text-left cursor-pointer"
                        >
                          {ttl}
                        </button>
                      ))}
                    </div>
                  )}
                  {aiSuggestions.ideas.length > 0 && (
                    <p className="text-[10px] text-[#8b95a7] leading-relaxed">
                      İdeya: {aiSuggestions.ideas[0]}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Reply-to video & Collab partner pickers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={upReplyVideoId}
                onChange={(e) => setUpReplyVideoId(e.target.value)}
                className="min-h-[38px] px-3 rounded-xl bg-[#0a0e17] border border-white/10 text-xs text-white focus:outline-none"
              >
                <option value="">Cavab video deyil</option>
                {videos.slice(0, 40).map((v) => (
                  <option key={v.id} value={v.id}>
                    ↩ {v.title.slice(0, 36)}
                  </option>
                ))}
              </select>

              <select
                value={upCollabUid}
                onChange={(e) => setUpCollabUid(e.target.value)}
                className="min-h-[38px] px-3 rounded-xl bg-[#0a0e17] border border-white/10 text-xs text-white focus:outline-none"
              >
                <option value="">Birgə video partnyoru (yoxdur)</option>
                {allProfiles
                  .filter((p) => p.uid !== currentUser?.uid)
                  .slice(0, 40)
                  .map((p) => (
                    <option key={p.uid} value={p.uid}>
                      × {p.displayName} (@{p.handle})
                    </option>
                  ))}
              </select>
            </div>

            <input
              ref={vidRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime,video/x-m4v,video/3gpp,video/3gpp2,video/*"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                setUpError('');
                setUploadProgress(null);
                const check = await validateUploadedFile(f, 'video');
                if (!check.ok) {
                  setUpError(check.reason || 'Bu video faylı təhlükəsizlik yoxlamasından keçmədi.');
                  setUpFile(null);
                  if (currentUser) {
                    void recordSecurityEvent({
                      actorId: currentUser.uid,
                      eventType: 'malicious_file',
                      severity: 'warning',
                      summary: `Video faylı bloklandı: ${check.reason || f.name}`,
                    });
                  }
                  return;
                }
                try {
                  const meta = await extractVideoMeta(f);
                  const maxD = upKind === 'long' ? MAX_LONG_DURATION_SEC : MAX_SHORT_DURATION_SEC;
                  if (meta.durationSec > maxD) {
                    setUpFile(null);
                    setUpError(
                      upKind === 'short'
                        ? `Qısa video (Shorts) maksimum 10 dəqiqə ola bilər (seçilən: ${formatDuration(meta.durationSec)}).`
                        : `Uzun video maksimum 3 saat ola bilər (seçilən: ${formatDuration(meta.durationSec)}).`
                    );
                    return;
                  }
                  setUpFile(f);
                  setUpDur(meta.durationSec);
                  setUpThumb(meta.thumbnailUrl);
                } catch {
                  setUpFile(null);
                  setUpError('Bu video faylı oxuna bilmədi. Zəhmət olmasa MP4/H.264 və ya WebM formatlı video seçin.');
                }
              }}
            />
            <p className="text-[11px] text-[#9aa4b5] px-1">
              {upKind === 'short'
                ? 'Qısa video (Shorts): maksimum 10 dəqiqə · MP4, WebM, MOV, M4V, 3GP · maks. 150 MB'
                : 'Uzun video: maksimum 3 saat · MP4, WebM, MOV, M4V, 3GP · maks. 150 MB'}
            </p>
            {upError && (
              <p className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
                {upError}
              </p>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => vidRef.current?.click()}
              className="w-full min-h-[40px] rounded-xl bg-[#182135] border border-white/10 text-xs text-white cursor-pointer disabled:opacity-50"
            >
              {upFile ? `✓ ${upFile.name} (${formatDuration(upDur)})` : s.uploadVideo}
            </button>
            {upFile && !busy && (
              <p className="text-[11px] text-[#9aa4b5] leading-relaxed px-1">
                {upFile.size <= 150 * 1024 * 1024
                  ? 'Video təhlükəsiz serverə yüklənəcək və bütün istifadəçilər baxa biləcək.'
                  : 'Fayl 150 MB-dan böyükdür — zəhmət olmasa daha kiçik həcmli video seçin.'}
              </p>
            )}
            {busy && uploadProgress !== null && (
              <div className="space-y-1.5 rounded-xl bg-[#0a0e17] border border-white/10 p-3">
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span className="text-[#cbd5e1]">
                    {uploadProgress >= 100
                      ? 'Tamamlanır...'
                      : uploadProgress >= 96
                        ? 'Serverdə yoxlanılır...'
                        : 'Serverə yüklənir...'}
                  </span>
                  <span className="text-[#38bdf8] tabular-nums">{uploadProgress}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#2563eb] to-[#38bdf8] transition-[width] duration-200"
                    style={{ width: `${Math.max(2, uploadProgress)}%` }}
                  />
                </div>
              </div>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] rounded-xl qz-blue-btn text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {busy
                ? uploadProgress !== null
                  ? `Yüklənir... ${uploadProgress}%`
                  : 'Yüklənir...'
                : s.publish}
            </button>
          </form>
        </div>
      )}

      {/* Quick 24h status modal */}
      {showStoryCreate && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setShowStoryCreate(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!storyText.trim()) return;
              await onCreateStory({
                mediaType: 'text',
                text: storyText.trim(),
                mediaUrl: '',
                surfaceTheme: 'obsidian',
              });
              setStoryText('');
              setShowStoryCreate(false);
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-[#121826] border border-white/10 rounded-2xl p-5 space-y-4"
          >
            <h2 className="font-display text-base font-bold text-white">24h status</h2>
            <textarea
              rows={3}
              required
              maxLength={220}
              value={storyText}
              onChange={(e) => setStoryText(e.target.value)}
              placeholder="24 saatlıq status yaz..."
              className="w-full p-3 rounded-xl bg-[#0a0e17] border border-white/10 text-sm text-white focus:outline-none resize-none"
            />
            <button
              type="submit"
              className="w-full min-h-[42px] rounded-xl qz-blue-btn text-white text-sm font-semibold cursor-pointer"
            >
              {s.publish}
            </button>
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

      {profile && (
        <ProfileQrModal
          open={showQrModal}
          profile={profile}
          allProfiles={allProfiles.length > 0 ? allProfiles : [profile]}
          onOpenProfileByUid={(targetUid) => {
            onOpenProfile?.(targetUid);
          }}
          onClose={() => setShowQrModal(false)}
        />
      )}

      {/* Channel & Profile Edit Modal (name, handle, bio, avatar, video/photo/preset banner) */}
      {showEditChannel && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => !savingChannel && setShowEditChannel(false)}
        >
          <form
            onSubmit={handleSaveChannelEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg bg-[#121826] border border-white/10 rounded-t-3xl sm:rounded-3xl overflow-hidden max-h-[92vh] flex flex-col"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.07]">
              <h2 className="font-display text-base font-bold text-white">
                Kanal və profili düzəlt
              </h2>
              <button
                type="button"
                disabled={savingChannel}
                onClick={() => setShowEditChannel(false)}
                className="text-[#8b95a7] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-4">
              {/* Live preview banner + overlapping avatar */}
              <div className="space-y-1">
                <div
                  className={`h-28 sm:h-32 rounded-2xl relative overflow-hidden ring-1 ring-white/10 ${
                    getBannerPresetClass(editChBanner) ||
                    THEME_BANNER_MAP[activeSettings.theme] ||
                    'qz-banner-gradient'
                  }`}
                >
                  {isVideoBannerRef(editChBanner) && editChBannerPreview ? (
                    <video
                      key={editChBannerPreview}
                      src={editChBannerPreview}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : editChBanner &&
                    !getBannerPresetClass(editChBanner) &&
                    (editChBanner.startsWith('https://') ||
                      editChBanner.startsWith('data:image/')) ? (
                    <img
                      src={editChBanner}
                      alt="Banner önizləmə"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : null}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0a0e17]/75 via-transparent to-black/15 pointer-events-none" />
                </div>

                <div className="flex items-end justify-between px-3 -mt-9 relative">
                  <div className="relative">
                    <Avatar
                      src={editChAvatar}
                      name={editChName || displayName}
                      size="lg"
                      gradientClass="bg-gradient-to-br from-[#22d3ee] to-[#2563eb]"
                      className="border-[3px] border-[#121826] w-[66px] h-[66px] text-xl shadow-lg"
                    />
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-[#2563eb] border-2 border-[#121826] text-white flex items-center justify-center cursor-pointer keep-white"
                      aria-label="Profil şəkli yüklə"
                    >
                      <Camera className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 pb-1">
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      className="min-h-[32px] px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-white text-xs font-semibold cursor-pointer"
                    >
                      Profil şəkli seç
                    </button>
                    {editChAvatar && (
                      <button
                        type="button"
                        onClick={() => setEditChAvatar('')}
                        className="min-h-[32px] px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-semibold cursor-pointer"
                      >
                        Sil
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Hidden file inputs */}
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  setEditChError('');
                  const check = await validateUploadedFile(f, 'image');
                  if (!check.ok) {
                    setEditChError(check.reason || 'Şəkil təhlükəsizlik yoxlamasından keçmədi.');
                    return;
                  }
                  try {
                    const compressed = await compressImageToDataUrl(f, 512);
                    setEditChAvatar(compressed);
                  } catch {
                    setEditChError('Şəkil emal edilə bilmədi. Başqa şəkil seçin.');
                  }
                }}
              />
              <input
                ref={bannerImgInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  setEditChError('');
                  const check = await validateUploadedFile(f, 'image');
                  if (!check.ok) {
                    setEditChError(check.reason || 'Banner şəkli yoxlamadan keçmədi.');
                    return;
                  }
                  try {
                    const compressed = await compressImageToDataUrl(f, 1200);
                    setEditChBanner(compressed);
                    setEditChBannerBlob(null);
                    setEditChBannerPreview(compressed);
                  } catch {
                    setEditChError('Banner şəkli sıxıla bilmədi. Daha kiçik şəkil seçin.');
                  }
                }}
              />
              <input
                ref={bannerVidInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/x-m4v"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  setEditChError('');
                  const check = await validateUploadedFile(f, 'video');
                  if (!check.ok) {
                    setEditChError(check.reason || 'Video faylı yoxlamadan keçmədi.');
                    return;
                  }
                  const uidKey = (currentUser?.uid || 'u').replace(/[^a-zA-Z0-9]/g, '').slice(0, 10);
                  const localRef = `local:bnr_${uidKey}_${Date.now().toString(36)}`;
                  if (editChBannerPreview && editChBannerPreview.startsWith('blob:')) {
                    URL.revokeObjectURL(editChBannerPreview);
                  }
                  const previewUrl = URL.createObjectURL(f);
                  setEditChBanner(localRef);
                  setEditChBannerBlob(f);
                  setEditChBannerPreview(previewUrl);
                }}
              />

              {/* Name / Handle / Bio */}
              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#94a3b8] mb-1">
                    Kanalın adı
                  </label>
                  <input
                    required
                    minLength={2}
                    maxLength={60}
                    value={editChName}
                    onChange={(e) => setEditChName(e.target.value)}
                    placeholder="Məs: ismutfagat Studiyası"
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0a0e17] border border-white/10 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#38bdf8]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#94a3b8] mb-1">
                    İstifadəçi adı (@handle)
                  </label>
                  <input
                    maxLength={32}
                    value={editChHandle}
                    onChange={(e) => setEditChHandle(e.target.value.replace(/^@/, ''))}
                    placeholder="istifadeci_adi"
                    className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#0a0e17] border border-white/10 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#38bdf8]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#94a3b8] mb-1">
                    Haqqında / Bio
                  </label>
                  <textarea
                    rows={2}
                    maxLength={220}
                    value={editChDesc}
                    onChange={(e) => setEditChDesc(e.target.value)}
                    placeholder="Kanalınız haqqında qısa məlumat..."
                    className="w-full p-3 rounded-xl bg-[#0a0e17] border border-white/10 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#38bdf8] resize-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#94a3b8] mb-1">
                    Yaşadığınız ölkə {getCountryFlag(editChCountry) ? `(${getCountryFlag(editChCountry)})` : ''}
                  </label>
                  <select
                    value={editChCountry || ''}
                    onChange={(e) => setEditChCountry(e.target.value.slice(0, 40))}
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0a0e17] border border-white/10 text-sm text-white focus:outline-none focus:border-white/30"
                  >
                    <option value="">Ölkə seçin (adın yanında bayraq görünəcək)</option>
                    {WORLD_COUNTRIES.map((c) => (
                      <option key={c.code} value={c.nameAz}>
                        {c.flag} {c.nameAz}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Banner Studio Picker */}
              <div className="space-y-3 rounded-2xl bg-[#0a0e17] border border-white/[0.08] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">Banner</span>
                  {editChBanner && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditChBanner('');
                        setEditChBannerBlob(null);
                        setEditChBannerPreview('');
                      }}
                      className="text-[11px] text-rose-400 hover:text-rose-300 cursor-pointer"
                    >
                      Banneri təmizlə
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#121826] rounded-xl">
                  {(
                    [
                      { id: 'video', label: 'Video', icon: Video },
                      { id: 'image', label: 'Şəkil', icon: ImageIcon },
                      { id: 'preset', label: 'Hazır fon', icon: Sparkles },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setEditBannerTab(id)}
                      className={`py-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        editBannerTab === id
                          ? 'bg-white text-[#0a0e17]'
                          : 'text-[#8b95a7] hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                {editBannerTab === 'video' && (
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => bannerVidInputRef.current?.click()}
                      className="w-full min-h-[42px] rounded-xl bg-[#182135] hover:bg-[#1f2b44] border border-white/10 text-xs font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Video className="w-4 h-4 text-[#38bdf8]" />
                      <span>
                        {editChBannerBlob
                          ? 'Yeni video seçildi (dəyişmək üçün kliklə)'
                          : 'Cihazdan video yüklə (MP4 / WebM / MOV)'}
                      </span>
                    </button>
                    <input
                      value={isRemoteOrDataVideo(editChBanner) ? editChBanner : ''}
                      onChange={(e) => {
                        const val = e.target.value.trim();
                        setEditChBannerBlob(null);
                        setEditChBanner(val);
                        setEditChBannerPreview(val);
                      }}
                      placeholder="və ya HTTPS video linki (https://...mp4)"
                      className="w-full min-h-[38px] px-3 rounded-xl bg-[#121826] border border-white/10 text-xs text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#38bdf8]"
                    />
                    <p className="text-[10.5px] text-[#8b95a7] leading-snug">
                      Cihazdan yüklənən video banner bu brauzerdə yadda saxlanılır. Bütün cihazlarda görünməsi üçün birbaşa HTTPS video linki istifadə edə bilərsiniz.
                    </p>
                  </div>
                )}

                {editBannerTab === 'image' && (
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => bannerImgInputRef.current?.click()}
                      className="w-full min-h-[42px] rounded-xl bg-[#182135] hover:bg-[#1f2b44] border border-white/10 text-xs font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ImageIcon className="w-4 h-4 text-[#38bdf8]" />
                      <span>Cihazdan banner şəkli seç</span>
                    </button>
                    <input
                      value={
                        editChBanner.startsWith('https://') && !isRemoteOrDataVideo(editChBanner)
                          ? editChBanner
                          : ''
                      }
                      onChange={(e) => {
                        const val = e.target.value.trim();
                        setEditChBannerBlob(null);
                        setEditChBanner(val);
                        setEditChBannerPreview(val);
                      }}
                      placeholder="və ya HTTPS şəkil linki (https://...)"
                      className="w-full min-h-[38px] px-3 rounded-xl bg-[#121826] border border-white/10 text-xs text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#38bdf8]"
                    />
                  </div>
                )}

                {editBannerTab === 'preset' && (
                  <div className="grid grid-cols-3 gap-2">
                    {BANNER_PRESETS.map((preset) => {
                      const active = editChBanner === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setEditChBanner(preset.id);
                            setEditChBannerBlob(null);
                            setEditChBannerPreview('');
                          }}
                          className={`relative h-14 rounded-xl overflow-hidden cursor-pointer border-2 transition-transform ${
                            preset.className
                          } ${active ? 'border-white scale-[1.03]' : 'border-transparent opacity-85 hover:opacity-100'}`}
                        >
                          <span className="absolute bottom-1 left-2 text-[10px] font-semibold text-white drop-shadow">
                            {preset.label}
                          </span>
                          {active && (
                            <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-white text-[#0a0e17] flex items-center justify-center">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {editChError && (
                <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
                  {editChError}
                </p>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-white/[0.07] bg-[#121826] flex items-center gap-2.5">
              <button
                type="button"
                disabled={savingChannel}
                onClick={() => setShowEditChannel(false)}
                className="flex-1 min-h-[42px] rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-xs font-semibold text-white cursor-pointer"
              >
                Ləğv et
              </button>
              <button
                type="submit"
                disabled={savingChannel}
                className="flex-1 min-h-[42px] rounded-xl qz-blue-btn text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {savingChannel ? 'Saxlanılır...' : 'Dəyişiklikləri saxla'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
