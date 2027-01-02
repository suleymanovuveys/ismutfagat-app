import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  makeDocId,
} from './lib/firebase';
import { type AppLang, LANGUAGE_OPTIONS } from './lib/i18n';
import {
  clearAllLocalMediaBlobs,
  sanitizeHandle,
  saveLocalMediaBlob,
  toMillis,
} from './lib/mediaUtils';
import { clearAllOfflineVideos } from './lib/offlineVideos';
import { uploadVideoToServer } from './lib/mediaUploadClient';
import type {
  ActiveView,
  ChallengeItem,
  ChannelItem,
  ChatMessage,
  CommunityItem,
  CommunityMemberRole,
  ConversationItem,
  MessageType,
  NavTab,
  NotificationItem,
  PollItem,
  ProfileSettings,
  PublicProfile,
  StoryItem,
  StorySurfaceTheme,
  VideoComment,
  VideoItem,
  VideoKind,
  VideoMeta,
} from './types';
import { AppLockScreen, AppLockSetupPrompt } from './components/AppLockScreen';
import { AuthScreens } from './components/AuthScreens';
import { BottomNav } from './components/BottomNav';
import { hasSeenAppLockPrompt, isAppLockEnabled } from './lib/appLock';
import {
  ChannelProfileView,
  type PublishVideoMetaPayload,
} from './components/ChannelProfileView';
import { CreateSheet } from './components/CreateSheet';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExploreHubView } from './components/ExploreHubView';
import { HomeView } from './components/HomeView';
import { LongVideoPlayer } from './components/LongVideoPlayer';
import { MessagesView } from './components/MessagesView';
import { NotificationsView } from './components/NotificationsView';
import { SearchOverlay } from './components/SearchOverlay';
import { type SettingsPage, SettingsView } from './components/SettingsView';
import {
  clearRecoverySessionToken,
  fetchAccountAbout,
  getPersistedRecoverySession,
  hasActiveRecoverySession,
  type RecoverySessionInfo,
} from './lib/accountRecoveryClient';
import { ShortsView } from './components/ShortsView';
import { TopBar } from './components/TopBar';
import { UveysAIView } from './components/UveysAIView';
import { ReportBlockModal } from './components/ReportBlockModal';
import { AdminActionModal, type AdminActionTarget } from './components/AdminActionModal';
import { evaluateLinkSafety } from './lib/securityAudit';
import {
  fetchAllVideoMeta,
  fetchChallenges,
  fetchCommunities,
  fetchMyChallengeVotes,
  fetchMyCommunityMemberships,
  fetchMyPollVotes,
  fetchPolls,
  fetchProfileSettings,
  respondToCollabInvite,
  saveProfileSettings,
  saveVideoMeta,
} from './lib/socialHubService';
import {
  type AdminRoleType,
  type ReportReason,
  type ReportTargetType,
  adminDeleteAnyVideo,
  adminDeleteChannel,
  blockUserInDb,
  checkActionRateLimit,
  checkFakeOrSpamContent,
  isPrimaryAdminEmail,
  recordSecurityEvent,
  resolveMyAdminRole,
  sendAdminWarning,
  submitReport,
  unblockUserInDb,
} from './lib/securityService';
import {
  type BannedAccountRecord,
  type ModerationLogEntry,
  loadBannedAccounts,
  loadModerationLogs,
  makeModLogEntry,
  saveBannedAccounts,
  saveModerationLogs,
} from './lib/moderationStore';
import {
  type ChannelProfileOverride,
  loadChannelOverrides,
  saveChannelOverride,
} from './lib/localChannelOverrides';
import {
  type AdminControlState,
  type AdminWarningRecord,
  addAdminWarningRecord,
  deleteAdminWarningForUser,
  loadAdminControlState,
  markAccountDeletedByAdmin,
  markAdminWarningRead,
  markVideoDeletedByAdmin,
} from './lib/adminControlStore';
import {
  type ProCurrency,
  type ScheduledAiMessage,
  type UveysProState,
  loadProState,
  loadScheduledMessages,
  saveProState,
  saveScheduledMessages,
} from './lib/proStore';
import {
  type DiagnosticIssue,
  type ModerationFinding,
  moderateContent,
  runSystemDiagnostics,
  scanPlatformContent,
} from './lib/uveysAiEngine';
import {
  loadAllLocalDeltas,
  loadLocalComments,
  loadLocalUserEdges,
  mergeComments,
  persistLocalComment,
  persistLocalFollow,
  persistLocalLike,
  persistLocalSavedVideo,
  persistLocalSubscribe,
  removeLocalComment,
} from './lib/localSocialStore';
import {
  appendLocalMessage,
  loadLocalConversations,
  loadLocalMessages,
  mergeConversations,
  mergeMessages,
  removeLocalMessage,
  upsertLocalConversation,
} from './lib/localChatStore';

const SEEN_STORIES_KEY = 'qaim_zeki_seen_stories';
const LANG_KEY = 'qaimzeki_lang';
const THEME_KEY = 'qaimzeki_theme';
const VIDEOS_RESET_CUTOFF_MS = Date.parse('2026-12-30T19:17:00.000Z');
const VIDEOS_CLEARED_FLAG_KEY = 'ismutfagat_videos_cleared_v1';
const LOCAL_VIDEOS_KEY = 'ismutfagat_local_videos_v1';
const LEGACY_CLEARED_VIDEO_IDS = new Set([
  'vid_mxywvsbe_9l0d4hy4',
  'vid_my5nmyh5_ikaahxhx',
  'vid_my35qxfz_dp4es25j',
  'vid_my5vp090_aznv27rk',
  'vid_my5vn65c_7envu3w4',
  'vid_mxywqfx9_q36lt5f8',
]);

function isLegacyClearedVideo(video: { id: string; createdAt?: VideoItem['createdAt'] }): boolean {
  if (LEGACY_CLEARED_VIDEO_IDS.has(video.id)) return true;
  const createdMs = toMillis(video.createdAt);
  return createdMs > 0 && createdMs < VIDEOS_RESET_CUTOFF_MS;
}

function loadLocalVideos(): VideoItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_VIDEOS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is VideoItem =>
        Boolean(item && typeof item === 'object' && typeof (item as VideoItem).id === 'string')
    );
  } catch {
    return [];
  }
}

function saveLocalVideos(items: VideoItem[]): void {
  try {
    localStorage.setItem(LOCAL_VIDEOS_KEY, JSON.stringify(items.slice(0, 60)));
  } catch {
    // ignore storage quota errors
  }
}

function mergeVideosWithLocal(remoteVideos: VideoItem[]): VideoItem[] {
  const local = loadLocalVideos();
  if (local.length === 0) return remoteVideos;
  const remoteIds = new Set(remoteVideos.map((v) => v.id));
  const onlyLocal = local.filter((v) => !remoteIds.has(v.id));
  return [...onlyLocal, ...remoteVideos];
}

function loadInitialLang(): AppLang {
  try {
    const saved = localStorage.getItem(LANG_KEY) as AppLang | null;
    if (saved && LANGUAGE_OPTIONS.some((l) => l.code === saved)) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'az';
}

function loadInitialDark(): boolean {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light') return false;
  } catch {
    // ignore storage errors
  }
  return true;
}

function QaimZekiApp() {
  const [activeView, setActiveView] = useState<ActiveView>('home');
  const [lang, setLang] = useState<AppLang>(loadInitialLang);
  const [isDark, setIsDark] = useState<boolean>(loadInitialDark);
  const [authReady, setAuthReady] = useState(false);
  const [currentProfile, setCurrentProfile] = useState<PublicProfile | null>(null);
  const [savedVideoIds, setSavedVideoIds] = useState<string[]>([]);

  // Overlays & navigation helpers
  const [showAuthScreens, setShowAuthScreens] = useState(false);
  const [showCreateSheet, setShowCreateSheet] = useState(false);
  const [showSearchOverlay, setShowSearchOverlay] = useState(false);
  const [soundVideoSeed, setSoundVideoSeed] = useState<VideoItem | null>(null);
  const [initialShortId, setInitialShortId] = useState<string | null>(null);
  const [autoOpenUpload, setAutoOpenUpload] = useState<VideoKind | null>(null);
  const [recoveryUserEmail, setRecoveryUserEmail] = useState<string | null>(null);
  const [settingsInitialPage, setSettingsInitialPage] = useState<SettingsPage>('main');
  const [returnToAuthAfterLang, setReturnToAuthAfterLang] = useState(false);
  const [appLocked, setAppLocked] = useState<boolean>(() => isAppLockEnabled());
  const [showLockSetupPrompt, setShowLockSetupPrompt] = useState<boolean>(
    () => !isAppLockEnabled() && !hasSeenAppLockPrompt()
  );
  const [offlinePlayingVideo, setOfflinePlayingVideo] = useState<VideoItem | null>(null);
  const lastPublicLoadRef = useRef(0);
  const fetchedSettingsRef = useRef<Set<string>>(new Set());

  // Live Firestore collections (merged with curated showcase catalog)
  const [dbProfiles, setDbProfiles] = useState<PublicProfile[]>([]);
  const [dbChannels, setDbChannels] = useState<ChannelItem[]>([]);
  const [channelOverrides, setChannelOverrides] = useState<Record<string, ChannelProfileOverride>>(
    () => loadChannelOverrides()
  );
  const [dbVideos, setDbVideos] = useState<VideoItem[]>(() => loadLocalVideos());
  const [dbStories, setDbStories] = useState<StoryItem[]>([]);

  // Viral social hub state (challenges, polls, communities, extended videoMeta, custom profile settings)
  const [exploreTab, setExploreTab] = useState<'trend' | 'challenges' | 'polls' | 'communities'>('trend');
  const [challenges, setChallenges] = useState<ChallengeItem[]>([]);
  const [polls, setPolls] = useState<PollItem[]>([]);
  const [communities, setCommunities] = useState<CommunityItem[]>([]);
  const [videoMetaById, setVideoMetaById] = useState<Record<string, VideoMeta>>({});
  const [myPollVotes, setMyPollVotes] = useState<Record<string, number>>({});
  const [myChallengeVotes, setMyChallengeVotes] = useState<Set<string>>(new Set());
  const [myCommunityRoles, setMyCommunityRoles] = useState<Record<string, CommunityMemberRole>>({});
  const [profileSettingsByUid, setProfileSettingsByUid] = useState<Record<string, ProfileSettings>>({});
  const [replySeedVideo, setReplySeedVideo] = useState<VideoItem | null>(null);
  const [collabSeedProfile, setCollabSeedProfile] = useState<PublicProfile | null>(null);

  // User social edge sets
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [subscribedIds, setSubscribedIds] = useState<Set<string>>(new Set());
  const [likedVideoIds, setLikedVideoIds] = useState<Set<string>>(new Set());
  const [localLikesOverlay, setLocalLikesOverlay] = useState<Record<string, number>>(
    () => loadAllLocalDeltas().likeDeltas
  );
  const [localSubsOverlay, setLocalSubsOverlay] = useState<Record<string, number>>(
    () => loadAllLocalDeltas().subDeltas
  );
  const [localFollowsOverlay, setLocalFollowsOverlay] = useState<Record<string, number>>(
    () => loadAllLocalDeltas().followDeltas
  );

  // Comments cached per videoId
  const [commentsByVideo, setCommentsByVideo] = useState<Record<string, VideoComment[]>>({});

  // Real-time private state
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  // UI selection states
  const [playingVideoId, setPlayingVideoId] = useState<string | null>(null);
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
  const [viewedProfileUid, setViewedProfileUid] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [seenStoryIds, setSeenStoryIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(SEEN_STORIES_KEY);
      return new Set(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      return new Set();
    }
  });

  // UveysAI Moderation & Account Ban State (persisted locally)
  const [bannedAccounts, setBannedAccounts] = useState<BannedAccountRecord[]>(loadBannedAccounts);
  const [moderationLogs, setModerationLogs] = useState<ModerationLogEntry[]>(loadModerationLogs);
  const [banNotice, setBanNotice] = useState<{
    title: string;
    reason: string;
    matchedTerms: string[];
    deletedCount: number;
  } | null>(null);

  useEffect(() => {
    saveBannedAccounts(bannedAccounts);
  }, [bannedAccounts]);

  useEffect(() => {
    saveModerationLogs(moderationLogs);
  }, [moderationLogs]);

  // UveysAI Pro & Scheduled AI Messaging State (persisted locally)
  const [proState, setProState] = useState<UveysProState>(loadProState);
  const [scheduledMessages, setScheduledMessages] =
    useState<ScheduledAiMessage[]>(loadScheduledMessages);
  const sendingScheduledRef = useRef<Set<string>>(new Set());
  const failedScheduledRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    saveProState(proState);
  }, [proState]);

  useEffect(() => {
    saveScheduledMessages(scheduledMessages);
  }, [scheduledMessages]);

  const [adminControl, setAdminControl] = useState<AdminControlState>(() =>
    loadAdminControlState()
  );

  const bannedUidSet = useMemo(() => {
    const next = new Set(bannedAccounts.map((b) => b.uid));
    for (const uid of adminControl.deletedAccountUids) next.add(uid);
    return next;
  }, [bannedAccounts, adminControl.deletedAccountUids]);

  const adminDeletedVideoSet = useMemo(
    () => new Set(adminControl.deletedVideoIds),
    [adminControl.deletedVideoIds]
  );

  const adminDeletedChannelSet = useMemo(
    () => new Set(adminControl.deletedChannelIds),
    [adminControl.deletedChannelIds]
  );

  // Real Firestore user blocking, server RBAC role & report modal state
  const [blockedUserIds, setBlockedUserIds] = useState<Set<string>>(new Set());
  const [myAdminRole, setMyAdminRole] = useState<AdminRoleType | null>(null);
  const [adminActionTarget, setAdminActionTarget] = useState<AdminActionTarget | null>(null);
  const isAdminPowerUser =
    myAdminRole === 'super_admin' ||
    myAdminRole === 'moderator' ||
    isPrimaryAdminEmail(auth.currentUser?.email || recoveryUserEmail);
  const [reportTarget, setReportTarget] = useState<{
    targetType: ReportTargetType;
    targetId: string;
    targetAuthorId?: string;
    targetLabel: string;
  } | null>(null);

  const addModLog = useCallback(
    (
      action: ModerationLogEntry['action'],
      targetName: string,
      detail: string,
      severity: ModerationLogEntry['severity']
    ) => {
      setModerationLogs((prev) => [makeModLogEntry(action, targetName, detail, severity), ...prev]);
    },
    []
  );

  // Sync language & RTL dir
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  // Sync dark/light theme
  useEffect(() => {
    document.documentElement.classList.toggle('light', !isDark);
    document.documentElement.classList.toggle('dark', isDark);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', isDark ? '#0a0e17' : '#f3f6fb');
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  const showToast = useCallback((text: string) => {
    setToast(text);
    window.setTimeout(() => {
      setToast((prev) => (prev === text ? null : prev));
    }, 2600);
  }, []);

  const openAuth = useCallback(() => {
    setShowAuthScreens(true);
  }, []);

  // Load public catalog data from Firestore (deduplicated to avoid double startup fetches)
  const loadPublicData = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && now - lastPublicLoadRef.current < 15_000) return;
    lastPublicLoadRef.current = now;
    try {
      const [profSnap, chSnap, vidSnap, storySnap, chList, pollList, commList, metaMap] =
        await Promise.all([
          getDocs(query(collection(db, 'publicProfiles'), where('uid', '>', ''), limit(40))),
          getDocs(query(collection(db, 'channels'), where('ownerId', '>', ''), limit(40))),
          getDocs(
            query(collection(db, 'videos'), where('kind', 'in', ['long', 'short']), limit(60))
          ),
          getDocs(query(collection(db, 'stories'), where('expiresAtMs', '>', 0), limit(40))),
          fetchChallenges().catch(() => [] as ChallengeItem[]),
          fetchPolls().catch(() => [] as PollItem[]),
          fetchCommunities().catch(() => [] as CommunityItem[]),
          fetchAllVideoMeta().catch(() => ({} as Record<string, VideoMeta>)),
        ]);

      setDbProfiles(profSnap.docs.map((d) => ({ ...(d.data() as PublicProfile), uid: d.id })));
      setDbChannels(chSnap.docs.map((d) => ({ ...(d.data() as ChannelItem), id: d.id })));
      setDbVideos(
        mergeVideosWithLocal(
          vidSnap.docs
            .map((d) => ({ ...(d.data() as VideoItem), id: d.id }))
            .filter((v) => !isLegacyClearedVideo(v))
        )
      );
      setDbStories(storySnap.docs.map((d) => ({ ...(d.data() as StoryItem), id: d.id })));
      setChallenges(chList);
      setPolls(pollList);
      setCommunities(commList);
      setVideoMetaById(metaMap);
    } catch (error) {
      lastPublicLoadRef.current = 0;
      console.error('Public feed fetch notice:', error);
    }
  }, []);

  // One-time wipe of old cached local/offline videos on each device
  useEffect(() => {
    try {
      if (localStorage.getItem(VIDEOS_CLEARED_FLAG_KEY) === '1') return;
      localStorage.setItem(VIDEOS_CLEARED_FLAG_KEY, '1');
    } catch {
      // still proceed with cache wipe
    }
    void clearAllLocalMediaBlobs();
    void clearAllOfflineVideos();
  }, []);

  useEffect(() => {
    void loadPublicData(true);
  }, [loadPublicData]);

  // Permanently delete legacy Firestore video documents when their owner or admin signs in
  const legacyCleanupUidRef = useRef<string | null>(null);
  useEffect(() => {
    const uid = currentProfile?.uid;
    if (!uid) {
      legacyCleanupUidRef.current = null;
      return;
    }
    const runKey = `${uid}:${myAdminRole || 'user'}`;
    if (legacyCleanupUidRef.current === runKey) return;
    legacyCleanupUidRef.current = runKey;

    void (async () => {
      try {
        const snap = await getDocs(
          query(collection(db, 'videos'), where('kind', 'in', ['long', 'short']), limit(60))
        );
        const toDelete = snap.docs.filter((d) => {
          const data = d.data() as Partial<VideoItem>;
          if (!isLegacyClearedVideo({ id: d.id, createdAt: data.createdAt })) return false;
          return data.authorId === uid || myAdminRole !== null;
        });
        await Promise.all(
          toDelete.map((d) =>
            deleteDoc(doc(db, 'videos', d.id)).catch(() => {
              // ignore permission errors cleanly
            })
          )
        );
      } catch {
        // ignore network/permission errors
      }
    })();
  }, [currentProfile?.uid, myAdminRole]);

  // Auth listener & profile provisioning
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        const persisted = getPersistedRecoverySession();
        if (persisted?.account) {
          setRecoveryUserEmail(persisted.account.email || null);
          const isLocalOnlyToken = Boolean(persisted.token?.startsWith('umlloc.'));
          setMyAdminRole(
            !isLocalOnlyToken && isPrimaryAdminEmail(persisted.account.email) ? 'super_admin' : null
          );
          setCurrentProfile((prev) =>
            prev?.uid === persisted.account.uid
              ? prev
              : {
                  uid: persisted.account.uid,
                  displayName: persisted.account.displayName || 'ismutfagat Üzvü',
                  handle: persisted.account.handle || '',
                  bio: '',
                  avatarUrl: persisted.account.avatarUrl || '',
                  followersCount: 0,
                  followingCount: 0,
                  postsCount: 0,
                  createdAt: persisted.account.joinedAtMs,
                }
          );
          setAuthReady(true);
          return;
        }
        if (hasActiveRecoverySession()) {
          setAuthReady(true);
          return;
        }
        setCurrentProfile(null);
        setRecoveryUserEmail(null);
        setMyAdminRole(null);
        setSavedVideoIds([]);
        setFollowingIds(new Set());
        setSubscribedIds(new Set());
        setLikedVideoIds(new Set());
        setMyPollVotes({});
        setMyChallengeVotes(new Set());
        setMyCommunityRoles({});
        setConversations([]);
        setMessages([]);
        setNotifications([]);
        setAuthReady(true);
        return;
      }

      const existingBan = loadBannedAccounts().find((b) => b.uid === user.uid);
      if (existingBan) {
        setBanNotice({
          title: 'Hesabınız bloklanıb / silinib',
          reason: existingBan.reason,
          matchedTerms: existingBan.matchedRule ? existingBan.matchedRule.split(', ') : [],
          deletedCount: existingBan.deletedContentCount,
        });
        await signOut(auth).catch(() => {});
        setCurrentProfile(null);
        setAuthReady(true);
        return;
      }

      try {
        const pubRef = doc(db, 'publicProfiles', user.uid);
        const privRef = doc(db, 'usersPrivate', user.uid);
        const [pubSnap, privSnap] = await Promise.all([getDoc(pubRef), getDoc(privRef)]);

        if (!pubSnap.exists()) {
          const defaultHandle = sanitizeHandle(
            (user.email || user.displayName || user.uid.slice(0, 8)).split('@')[0]
          );
          const created = {
            uid: user.uid,
            displayName: (user.displayName || 'ismutfagat Üzvü').slice(0, 60),
            handle: defaultHandle,
            bio: '',
            avatarUrl: (user.photoURL || '').slice(0, 350000),
            followersCount: 0,
            followingCount: 0,
            postsCount: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(pubRef, created);
          setCurrentProfile({
            uid: user.uid,
            displayName: created.displayName,
            handle: created.handle,
            bio: '',
            avatarUrl: created.avatarUrl,
            followersCount: 0,
            followingCount: 0,
            postsCount: 0,
          });
        } else {
          setCurrentProfile({ ...(pubSnap.data() as PublicProfile), uid: user.uid });
        }

        if (!privSnap.exists()) {
          await setDoc(privRef, {
            uid: user.uid,
            email: (user.email || '').slice(0, 160),
            savedVideoIds: [],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setSavedVideoIds([]);
        } else {
          const pData = privSnap.data() as { savedVideoIds?: string[] };
          setSavedVideoIds(Array.isArray(pData.savedVideoIds) ? pData.savedVideoIds : []);
        }

        const [folSnap, subSnap, likeSnap, blockSnap, role, pollVotes, chVotes, commRoles] =
          await Promise.all([
            getDocs(query(collection(db, 'follows'), where('followerId', '==', user.uid), limit(100))),
            getDocs(
              query(
                collection(db, 'channelSubscriptions'),
                where('subscriberId', '==', user.uid),
                limit(100)
              )
            ),
            getDocs(query(collection(db, 'videoLikes'), where('userId', '==', user.uid), limit(100))),
            getDocs(
              query(collection(db, 'blockedUsers'), where('blockerId', '==', user.uid), limit(100))
            ).catch(() => null),
            resolveMyAdminRole(user.uid, user.email),
            fetchMyPollVotes(user.uid).catch(() => ({} as Record<string, number>)),
            fetchMyChallengeVotes(user.uid).catch(() => new Set<string>()),
            fetchMyCommunityMemberships(user.uid).catch(() => ({} as Record<string, CommunityMemberRole>)),
          ]);
        const localEdges = loadLocalUserEdges(user.uid);
        setFollowingIds(
          new Set([...folSnap.docs.map((d) => String(d.data().targetId)), ...localEdges.followingIds])
        );
        setSubscribedIds(
          new Set([
            ...subSnap.docs.map((d) => String(d.data().channelId)),
            ...localEdges.subscribedIds,
          ])
        );
        setLikedVideoIds(
          new Set([...likeSnap.docs.map((d) => String(d.data().videoId)), ...localEdges.likedIds])
        );
        setLocalLikesOverlay(localEdges.likeDeltas);
        setLocalSubsOverlay(localEdges.subDeltas);
        setLocalFollowsOverlay(localEdges.followDeltas);
        setSavedVideoIds((prev) =>
          Array.from(new Set([...prev, ...localEdges.savedVideoIds]))
        );
        setBlockedUserIds(
          blockSnap ? new Set(blockSnap.docs.map((d) => String(d.data().blockedId))) : new Set()
        );
        setMyAdminRole(role);
        setMyPollVotes(pollVotes);
        setMyChallengeVotes(chVotes);
        setMyCommunityRoles(commRoles);
        setRecoveryUserEmail(user.email || null);
        // Provision immutable unique recovery code on the server for this account
        void fetchAccountAbout({
          displayName: user.displayName || undefined,
        });
        loadPublicData();
      } catch (error) {
        // Keep the signed-in user profile intact on transient network/Firestore errors
        console.warn('Auth profile sync notice:', error);
        setCurrentProfile((prev) =>
          prev?.uid === user.uid
            ? prev
            : {
                uid: user.uid,
                displayName: (user.displayName || 'ismutfagat Üzvü').slice(0, 60),
                handle: sanitizeHandle(
                  (user.email || user.displayName || user.uid.slice(0, 8)).split('@')[0]
                ),
                bio: '',
                avatarUrl: (user.photoURL || '').slice(0, 350000),
                followersCount: 0,
                followingCount: 0,
                postsCount: 0,
              }
        );
        setRecoveryUserEmail(user.email || null);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, [loadPublicData]);

  // Hydrate persisted local likes/follows/subscriptions/saved items for Umail & recovery sessions
  useEffect(() => {
    const profileUid = currentProfile?.uid;
    if (!profileUid || auth.currentUser) return;
    const localEdges = loadLocalUserEdges(profileUid);
    setLikedVideoIds(new Set(localEdges.likedIds));
    setSubscribedIds(new Set(localEdges.subscribedIds));
    setFollowingIds(new Set(localEdges.followingIds));
    setSavedVideoIds(localEdges.savedVideoIds);
    setLocalLikesOverlay(localEdges.likeDeltas);
    setLocalSubsOverlay(localEdges.subDeltas);
    setLocalFollowsOverlay(localEdges.followDeltas);
  }, [currentProfile?.uid]);

  // Real-time conversations listener (falls back cleanly to local store for Umail/recovery sessions)
  const uid = currentProfile?.uid;
  useEffect(() => {
    if (!uid) {
      setConversations([]);
      return;
    }
    const localList = loadLocalConversations(uid);
    if (!auth.currentUser) {
      setConversations(localList);
      return;
    }
    if (!authReady) return;
    if (localList.length > 0) {
      setConversations((prev) => mergeConversations(prev, localList));
    }
    const convQuery = query(
      collection(db, 'conversations'),
      where('participantIds', 'array-contains', uid),
      limit(50)
    );
    const unsub = onSnapshot(
      convQuery,
      (snap) => {
        const remoteList = snap.docs
          .map((d) => ({ ...(d.data() as ConversationItem), id: d.id }))
          .sort((a, b) => toMillis(b.lastMessageAt) - toMillis(a.lastMessageAt));
        setConversations(mergeConversations(remoteList, loadLocalConversations(uid)));
      },
      (error) => {
        setConversations(loadLocalConversations(uid));
        console.warn('conversations listener notice:', error);
      }
    );
    return unsub;
  }, [authReady, uid]);

  // Real-time active thread messages listener
  useEffect(() => {
    if (!uid || !activeConversationId) {
      setMessages([]);
      return;
    }
    const localMsgs = loadLocalMessages(activeConversationId);
    if (!auth.currentUser) {
      setMessages(localMsgs);
      return;
    }
    if (!authReady) return;
    setMessages((prev) => mergeMessages(prev, localMsgs));
    const msgPath = `conversations/${activeConversationId}/messages`;
    const msgQuery = query(collection(db, msgPath), orderBy('createdAt', 'asc'), limit(120));
    const unsub = onSnapshot(
      msgQuery,
      (snap) => {
        const remoteList = snap.docs.map((d) => ({ ...(d.data() as ChatMessage), id: d.id }));
        setMessages(mergeMessages(remoteList, loadLocalMessages(activeConversationId)));
      },
      (error) => {
        setMessages(loadLocalMessages(activeConversationId));
        console.warn('messages listener notice:', error);
      }
    );
    return unsub;
  }, [authReady, uid, activeConversationId]);

  // Real-time notifications listener (Firebase Auth sessions only)
  useEffect(() => {
    if (!authReady || !uid || !auth.currentUser) return;
    const notifQuery = query(
      collection(db, 'notifications'),
      where('recipientId', '==', uid),
      limit(50)
    );
    const unsub = onSnapshot(
      notifQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as NotificationItem), id: d.id }))
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setNotifications(list);
      },
      (error) => {
        console.warn('notifications listener notice:', error);
      }
    );
    return unsub;
  }, [authReady, uid]);

  // Real Firestore datasets merged with local engagement deltas & saved profile overrides
  const allProfiles = useMemo(() => {
    const byId = new Map<string, PublicProfile>();
    for (const p of dbProfiles) {
      if (bannedUidSet.has(p.uid)) continue;
      const ov = channelOverrides[p.uid];
      const delta = localFollowsOverlay[p.uid] || 0;
      const base: PublicProfile = ov
        ? {
            ...p,
            displayName: ov.name || p.displayName,
            handle: ov.handle || p.handle,
            bio: ov.description ?? p.bio,
            avatarUrl: ov.avatarUrl !== undefined ? ov.avatarUrl : p.avatarUrl,
          }
        : p;
      byId.set(
        p.uid,
        delta !== 0
          ? { ...base, followersCount: Math.max(0, (base.followersCount || 0) + delta) }
          : base
      );
    }
    if (currentProfile && !bannedUidSet.has(currentProfile.uid)) {
      const ov = channelOverrides[currentProfile.uid];
      const delta = localFollowsOverlay[currentProfile.uid] || 0;
      const base: PublicProfile = ov
        ? {
            ...currentProfile,
            displayName: ov.name || currentProfile.displayName,
            handle: ov.handle || currentProfile.handle,
            bio: ov.description ?? currentProfile.bio,
            avatarUrl: ov.avatarUrl !== undefined ? ov.avatarUrl : currentProfile.avatarUrl,
          }
        : currentProfile;
      byId.set(
        currentProfile.uid,
        delta !== 0
          ? {
              ...base,
              followersCount: Math.max(0, (base.followersCount || 0) + delta),
            }
          : base
      );
    }
    return Array.from(byId.values());
  }, [dbProfiles, currentProfile, bannedUidSet, localFollowsOverlay, channelOverrides]);

  const allChannels = useMemo(() => {
    const byId = new Map<string, ChannelItem>();
    const coveredOwners = new Set<string>();
    for (const c of dbChannels) {
      if (bannedUidSet.has(c.ownerId) || adminDeletedChannelSet.has(c.id)) continue;
      coveredOwners.add(c.ownerId);
      const ov = channelOverrides[c.ownerId];
      const delta = localSubsOverlay[c.id] || 0;
      const base: ChannelItem = ov
        ? {
            ...c,
            name: ov.name || c.name,
            handle: ov.handle || c.handle,
            description: ov.description ?? c.description,
            avatarUrl: ov.avatarUrl !== undefined ? ov.avatarUrl : c.avatarUrl,
            bannerUrl: ov.bannerUrl !== undefined ? ov.bannerUrl : c.bannerUrl,
            ownerName: ov.name || c.ownerName,
            ownerAvatarUrl: ov.avatarUrl !== undefined ? ov.avatarUrl : c.ownerAvatarUrl,
          }
        : c;
      byId.set(
        c.id,
        delta !== 0
          ? { ...base, subscribersCount: Math.max(0, (base.subscribersCount || 0) + delta) }
          : base
      );
    }
    // Synthesize channel cards for owners who saved local overrides (e.g. Umail accounts)
    for (const ov of Object.values(channelOverrides)) {
      if (coveredOwners.has(ov.uid) || bannedUidSet.has(ov.uid)) continue;
      const synthId = `ch_${ov.uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16)}`;
      if (adminDeletedChannelSet.has(synthId)) continue;
      const delta = localSubsOverlay[synthId] || 0;
      byId.set(synthId, {
        id: synthId,
        ownerId: ov.uid,
        ownerName: ov.name,
        ownerAvatarUrl: ov.avatarUrl,
        name: ov.name,
        handle: ov.handle,
        description: ov.description,
        bannerUrl: ov.bannerUrl,
        avatarUrl: ov.avatarUrl,
        subscribersCount: Math.max(0, delta),
        videosCount: 0,
        createdAt: ov.updatedAtMs,
      });
    }
    return Array.from(byId.values()).sort(
      (a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)
    );
  }, [dbChannels, bannedUidSet, adminDeletedChannelSet, localSubsOverlay, channelOverrides]);

  const allVideos = useMemo(() => {
    const byId = new Map<string, VideoItem>();
    for (const v of dbVideos) {
      if (isLegacyClearedVideo(v) || adminDeletedVideoSet.has(v.id)) continue;
      if (bannedUidSet.has(v.authorId) || blockedUserIds.has(v.authorId)) continue;
      const likeDelta = localLikesOverlay[v.id] || 0;
      byId.set(
        v.id,
        likeDelta !== 0
          ? { ...v, likesCount: Math.max(0, (v.likesCount || 0) + likeDelta) }
          : v
      );
    }
    return Array.from(byId.values()).sort(
      (a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)
    );
  }, [dbVideos, bannedUidSet, blockedUserIds, localLikesOverlay, adminDeletedVideoSet]);

  const mergedNotifications = useMemo(() => {
    const viewerUid = currentProfile?.uid || '';
    const extra: NotificationItem[] = viewerUid
      ? adminControl.warnings
          .filter(
            (w) =>
              (w.recipientId === '*' || w.recipientId === viewerUid) &&
              !w.deletedByUids.includes(viewerUid)
          )
          .map((w) => ({
            id: w.id,
            recipientId: viewerUid,
            actorId: 'admin',
            actorName: w.actorName || 'Admin',
            actorAvatarUrl: '',
            type: 'warning',
            summary: w.message,
            targetRoute: 'home',
            targetId: w.targetId,
            read: w.readByUids.includes(viewerUid),
            createdAt: w.createdAtMs,
          }))
      : [];
    return [...extra, ...notifications].sort(
      (a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)
    );
  }, [notifications, adminControl.warnings, currentProfile?.uid]);

  const allStories = useMemo(() => {
    const byId = new Map<string, StoryItem>();
    for (const s of dbStories) {
      if (bannedUidSet.has(s.authorId) || blockedUserIds.has(s.authorId)) continue;
      byId.set(s.id, s);
    }
    return Array.from(byId.values())
      .filter((s) => s.expiresAtMs > Date.now())
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  }, [dbStories, bannedUidSet, blockedUserIds]);

  // UveysAI live moderation scan & diagnostics
  const uveysViolations = useMemo(
    () =>
      scanPlatformContent({
        videos: allVideos,
        stories: allStories,
        commentsByVideo,
        profiles: allProfiles,
      }),
    [allVideos, allStories, commentsByVideo, allProfiles]
  );

  const uveysDiagnostics = useMemo(
    () =>
      runSystemDiagnostics({
        videos: allVideos,
        rawStories: dbStories,
        savedVideoIds,
        currentProfile,
        channels: allChannels,
        violations: uveysViolations,
      }),
    [allVideos, dbStories, savedVideoIds, currentProfile, allChannels, uveysViolations]
  );

  // Zero-tolerance self-enforcement when current user attempts to share pornographic/explicit content
  const handleEnforceSelfBanAndDelete = useCallback(
    async (reason: string, matchedTerms: string[]) => {
      if (!currentProfile) return;
      const targetUid = currentProfile.uid;
      let deletedCount = 0;

      // Attempt real deletion of the offending user's own uploaded Firestore docs
      const ownVideos = dbVideos.filter((v) => v.authorId === targetUid && !v.isShowcase);
      for (const v of ownVideos) {
        try {
          await deleteDoc(doc(db, 'videos', v.id));
          deletedCount++;
        } catch {
          // continue cleanup
        }
      }
      const ownStories = dbStories.filter((s) => s.authorId === targetUid && !s.isShowcase);
      for (const s of ownStories) {
        try {
          await deleteDoc(doc(db, 'stories', s.id));
          deletedCount++;
        } catch {
          // continue cleanup
        }
      }
      try {
        await deleteDoc(doc(db, 'publicProfiles', targetUid));
      } catch {
        // rules/state safe fallback
      }

      const record: BannedAccountRecord = {
        uid: targetUid,
        handle: currentProfile.handle,
        displayName: currentProfile.displayName,
        reason,
        matchedRule: matchedTerms.join(', '),
        bannedAtMs: Date.now(),
        deletedContentCount: deletedCount,
        source: 'auto',
        scope: 'self_deleted',
      };

      setBannedAccounts((prev) => [record, ...prev.filter((b) => b.uid !== targetUid)]);
      setDbVideos((prev) => prev.filter((v) => v.authorId !== targetUid));
      setDbStories((prev) => prev.filter((s) => s.authorId !== targetUid));
      setDbProfiles((prev) => prev.filter((p) => p.uid !== targetUid));
      setDbChannels((prev) => prev.filter((c) => c.ownerId !== targetUid));
      addModLog(
        'ACCOUNT_DELETED',
        `${currentProfile.displayName} (@${currentProfile.handle})`,
        `${reason} (${matchedTerms.join(', ')}) — hesab silindi və ${deletedCount} məzmun təmizləndi.`,
        'severe'
      );

      setBanNotice({
        title: 'UveysAI: Hesabınız Silindi',
        reason,
        matchedTerms,
        deletedCount,
      });

      await signOut(auth).catch(() => {});
      setCurrentProfile(null);
      setActiveView('home');
    },
    [currentProfile, dbVideos, dbStories, addModLog]
  );

  const handleBanAndPurgeViolation = useCallback(
    async (finding: ModerationFinding) => {
      if (currentProfile && finding.authorId === currentProfile.uid) {
        await handleEnforceSelfBanAndDelete(finding.reason, finding.matchedTerms);
        return;
      }
      let deletedCount = 0;
      const offendingVideos = dbVideos.filter((v) => v.authorId === finding.authorId && !v.isShowcase);
      const offendingStories = dbStories.filter(
        (s) => s.authorId === finding.authorId && !s.isShowcase
      );
      if (finding.targetType === 'comment') {
        try {
          await deleteDoc(doc(db, 'videoComments', finding.targetId));
          deletedCount++;
        } catch {
          // non-owner deletion restricted by Firestore rules; purged from app view below
        }
        setCommentsByVideo((prev) => {
          const next: Record<string, VideoComment[]> = {};
          for (const [vid, list] of Object.entries(prev)) {
            next[vid] = list.filter((c) => c.authorId !== finding.authorId);
          }
          return next;
        });
      }
      deletedCount += offendingVideos.length + offendingStories.length;
      const record: BannedAccountRecord = {
        uid: finding.authorId,
        handle: finding.authorHandle,
        displayName: finding.authorName,
        reason: finding.reason,
        matchedRule: finding.matchedTerms.join(', '),
        bannedAtMs: Date.now(),
        deletedContentCount: Math.max(1, deletedCount),
        source: 'manual',
        scope: 'app_purged',
      };
      setBannedAccounts((prev) => [record, ...prev.filter((b) => b.uid !== finding.authorId)]);
      addModLog(
        'ACCOUNT_DELETED',
        `${finding.authorName} (@${finding.authorHandle})`,
        `${finding.reason} — hesab bloklandı və məzmunu silindi.`,
        'severe'
      );
      showToast('Hesab bloklandı və məzmun silindi');
    },
    [currentProfile, dbVideos, dbStories, handleEnforceSelfBanAndDelete, addModLog, showToast]
  );

  const handleFixIssue = useCallback(
    async (issue: DiagnosticIssue) => {
      if (issue.fixType === 'policy_violation' && issue.targetId) {
        const finding = uveysViolations.find((v) => v.id === issue.targetId);
        if (finding) await handleBanAndPurgeViolation(finding);
        return;
      }
      if (issue.fixType === 'expired_story') {
        const now = Date.now();
        const expired = dbStories.filter((s) => s.expiresAtMs <= now && !s.isShowcase);
        for (const s of expired) {
          if (currentProfile && s.authorId === currentProfile.uid) {
            await deleteDoc(doc(db, 'stories', s.id)).catch(() => {});
          }
        }
        setDbStories((prev) => prev.filter((s) => s.expiresAtMs > now || s.isShowcase));
        addModLog('AUTO_FIX', 'Status Təmizliyi', `${expired.length} köhnə status silindi.`, 'info');
        showToast('Köhnə statuslar təmizləndi');
        return;
      }
      if (issue.fixType === 'stale_saved_ids') {
        const validIds = new Set(allVideos.map((v) => v.id));
        const cleaned = savedVideoIds.filter((id) => validIds.has(id));
        setSavedVideoIds(cleaned);
        if (currentProfile) {
          await updateDoc(doc(db, 'usersPrivate', currentProfile.uid), {
            savedVideoIds: cleaned,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
        addModLog('AUTO_FIX', 'Saxlananlar Təmizliyi', 'Silinmiş video linkləri çıxarıldı.', 'info');
        showToast('Saxlananlar siyahısı təmizləndi');
        return;
      }
      if (issue.fixType === 'invalid_video_title' && issue.targetId) {
        const nextTitle = 'Adsız video';
        await updateDoc(doc(db, 'videos', issue.targetId), {
          title: nextTitle,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
        setDbVideos((prev) =>
          prev.map((v) => (v.id === issue.targetId ? { ...v, title: nextTitle } : v))
        );
        addModLog('AUTO_FIX', 'Video Başlığı', 'Boş video başlığı bərpa olundu.', 'info');
        showToast('Video başlığı düzəldildi');
        return;
      }
      if (issue.fixType === 'profile_handle' && currentProfile) {
        const cleanHandle = sanitizeHandle(currentProfile.handle || currentProfile.displayName);
        await updateDoc(doc(db, 'publicProfiles', currentProfile.uid), {
          handle: cleanHandle,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
        setCurrentProfile((prev) => (prev ? { ...prev, handle: cleanHandle } : prev));
        addModLog('AUTO_FIX', 'Profil Handle', `İstifadəçi adı @${cleanHandle} edildi.`, 'info');
        showToast('İstifadəçi adı düzəldildi');
        return;
      }
      if (issue.fixType === 'corrupt_cache') {
        for (const key of [
          'qaimzeki_recent_searches',
          'qaim_zeki_seen_stories',
          'qaimzeki_settings_prefs',
        ]) {
          try {
            const raw = localStorage.getItem(key);
            if (raw) JSON.parse(raw);
          } catch {
            localStorage.removeItem(key);
          }
        }
        addModLog('AUTO_FIX', 'Yaddaş Təmizliyi', 'Zədələnmiş brauzer yaddaşı yeniləndi.', 'info');
        showToast('Zədələnmiş yaddaş təmizləndi');
      }
    },
    [
      uveysViolations,
      handleBanAndPurgeViolation,
      dbStories,
      allVideos,
      savedVideoIds,
      currentProfile,
      addModLog,
      showToast,
    ]
  );

  const handleFixAllIssues = useCallback(async () => {
    const fixable = uveysDiagnostics.filter((d) => d.fixable);
    for (const issue of fixable) {
      await handleFixIssue(issue);
    }
    if (fixable.length > 0) {
      showToast(`${fixable.length} xəta düzəldildi`);
    }
    return fixable.length;
  }, [uveysDiagnostics, handleFixIssue, showToast]);

  const handleRunUveysScan = useCallback(() => {
    addModLog(
      'SCAN',
      'UveysAI Skan',
      `${allVideos.length} video, ${allStories.length} status və ${allProfiles.length} profil yoxlandı (${uveysDiagnostics.length} qeyd, ${uveysViolations.length} pozuntu).`,
      uveysViolations.length > 0 ? 'warning' : 'info'
    );
    showToast(
      uveysViolations.length > 0
        ? `${uveysViolations.length} qayda pozuntusu tapıldı`
        : uveysDiagnostics.length > 0
          ? `${uveysDiagnostics.length} texniki qeyd tapıldı`
          : 'Sistem tam təmizdir'
    );
  }, [
    addModLog,
    allVideos.length,
    allStories.length,
    allProfiles.length,
    uveysDiagnostics.length,
    uveysViolations.length,
    showToast,
  ]);

  const handleUnbanAccount = useCallback(
    (targetUid: string) => {
      setBannedAccounts((prev) => prev.filter((b) => b.uid !== targetUid));
      addModLog('AUTO_FIX', 'Bərpa', 'Hesab blok siyahısından çıxarıldı.', 'info');
      showToast('Hesab bərpa olundu');
    },
    [addModLog, showToast]
  );

  const playingVideo = useMemo(
    () => (playingVideoId ? allVideos.find((v) => v.id === playingVideoId) || null : null),
    [playingVideoId, allVideos]
  );

  // Open shared ?video=, ?short=, ?channel=, ?profile=, ?challenge=, or ?community= link
  const deepLinkHandledRef = useRef(false);
  useEffect(() => {
    if (deepLinkHandledRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const sharedVideoId = params.get('video');
    const sharedShortId = params.get('short');
    const sharedChannelHandle = params.get('channel');
    const sharedProfile = params.get('profile');
    const sharedChallenge = params.get('challenge');
    const sharedCommunity = params.get('community');
    if (
      !sharedVideoId &&
      !sharedShortId &&
      !sharedChannelHandle &&
      !sharedProfile &&
      !sharedChallenge &&
      !sharedCommunity
    ) {
      deepLinkHandledRef.current = true;
      return;
    }
    if (sharedVideoId) {
      const target = allVideos.find((v) => v.id === sharedVideoId);
      if (target) {
        deepLinkHandledRef.current = true;
        setPlayingVideoId(target.id);
      }
      return;
    }
    if (sharedShortId) {
      const target = allVideos.find((v) => v.id === sharedShortId);
      if (target) {
        deepLinkHandledRef.current = true;
        setInitialShortId(target.id);
        setActiveView('shorts');
      }
      return;
    }
    if (sharedChannelHandle) {
      const normalized = sharedChannelHandle.toLowerCase();
      const targetCh = allChannels.find((c) => c.handle.toLowerCase() === normalized);
      if (targetCh) {
        deepLinkHandledRef.current = true;
        setSelectedChannelId(targetCh.id);
        setViewedProfileUid(null);
        setActiveView('channels');
      }
      return;
    }
    if (sharedProfile) {
      const normalized = sharedProfile.toLowerCase();
      const targetProf = allProfiles.find(
        (p) => p.handle.toLowerCase() === normalized || p.uid === sharedProfile
      );
      if (targetProf) {
        deepLinkHandledRef.current = true;
        setSelectedChannelId(null);
        setViewedProfileUid(targetProf.uid);
        setActiveView('profile');
      }
      return;
    }
    if (sharedChallenge) {
      deepLinkHandledRef.current = true;
      setExploreTab('challenges');
      setActiveView('explore');
      return;
    }
    if (sharedCommunity) {
      deepLinkHandledRef.current = true;
      setExploreTab('communities');
      setActiveView('explore');
    }
  }, [allVideos, allChannels, allProfiles]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const unreadMessagesCount = useMemo(
    () =>
      uid
        ? conversations.filter(
            (c) => c.lastMessageSenderId && c.lastMessageSenderId !== uid
          ).length
        : 0,
    [conversations, uid]
  );

  // Actions
  const sendNotification = useCallback(
    async (
      recipientId: string,
      type: NotificationItem['type'],
      summary: string,
      targetRoute: ActiveView,
      targetId: string
    ) => {
      if (!currentProfile || !recipientId || recipientId === currentProfile.uid) return;
      if (recipientId.startsWith('creator_')) return;
      try {
        const nid = makeDocId('ntf');
        await setDoc(doc(db, 'notifications', nid), {
          recipientId,
          actorId: currentProfile.uid,
          actorName: currentProfile.displayName,
          actorAvatarUrl: currentProfile.avatarUrl,
          type,
          summary: summary.slice(0, 160),
          targetRoute,
          targetId,
          read: false,
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking notification failure
      }
    },
    [currentProfile]
  );

  const loadComments = useCallback(async (videoId: string) => {
    const localList = loadLocalComments(videoId);
    if (localList.length > 0) {
      setCommentsByVideo((prev) => ({
        ...prev,
        [videoId]: mergeComments(prev[videoId] || [], localList),
      }));
    }
    try {
      const snap = await getDocs(
        query(collection(db, 'videoComments'), where('videoId', '==', videoId), limit(60))
      );
      const remoteList = snap.docs
        .map((d) => ({ ...(d.data() as VideoComment), id: d.id }))
        .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      setCommentsByVideo((prev) => ({
        ...prev,
        [videoId]: mergeComments(remoteList, localList),
      }));
    } catch (error) {
      console.warn('videoComments load notice:', error);
    }
  }, []);

  const handlePlayVideo = useCallback(
    (video: VideoItem) => {
      setPlayingVideoId(video.id);
      void loadComments(video.id);
      if (!video.isShowcase && currentProfile) {
        updateDoc(doc(db, 'videos', video.id), {
          viewsCount: increment(1),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    },
    [currentProfile, loadComments]
  );

  const handleToggleLikeVideo = useCallback(
    async (video: VideoItem) => {
      if (!currentProfile) {
        openAuth();
        return;
      }
      const already = likedVideoIds.has(video.id);
      const nextLiked = !already;
      const delta = nextLiked ? 1 : -1;

      setLikedVideoIds((prev) => {
        const next = new Set(prev);
        if (nextLiked) next.add(video.id);
        else next.delete(video.id);
        return next;
      });

      const isLocalVideo = loadLocalVideos().some((v) => v.id === video.id);
      if (video.isShowcase || isLocalVideo || !auth.currentUser) {
        setLocalLikesOverlay(persistLocalLike(currentProfile.uid, video.id, nextLiked));
        return;
      }

      // Optimistic count update so the number never stays stuck at 0
      setDbVideos((prev) =>
        prev.map((v) =>
          v.id === video.id
            ? { ...v, likesCount: Math.max(0, (v.likesCount || 0) + delta) }
            : v
        )
      );

      const likeId = `${currentProfile.uid}_${video.id}`;
      try {
        const batch = writeBatch(db);
        const likeRef = doc(db, 'videoLikes', likeId);
        const videoRef = doc(db, 'videos', video.id);
        if (already) {
          batch.delete(likeRef);
          batch.update(videoRef, { likesCount: increment(-1), updatedAt: serverTimestamp() });
        } else {
          batch.set(likeRef, {
            userId: currentProfile.uid,
            videoId: video.id,
            createdAt: serverTimestamp(),
          });
          batch.update(videoRef, { likesCount: increment(1), updatedAt: serverTimestamp() });
        }
        await batch.commit();
        if (nextLiked) {
          sendNotification(
            video.authorId,
            'like',
            `liked "${video.title.slice(0, 60)}"`,
            video.kind === 'long' ? 'home' : 'shorts',
            video.id
          );
        }
      } catch (error) {
        // Revert raw dbVideos bump and persist in local delta overlay so like + count stay working
        setDbVideos((prev) =>
          prev.map((v) =>
            v.id === video.id
              ? { ...v, likesCount: Math.max(0, (v.likesCount || 0) - delta) }
              : v
          )
        );
        setLocalLikesOverlay(persistLocalLike(currentProfile.uid, video.id, nextLiked));
        console.warn('videoLike local fallback:', error);
      }
    },
    [currentProfile, likedVideoIds, openAuth, sendNotification]
  );

  const handleToggleSaveVideo = useCallback(
    async (video: VideoItem) => {
      if (!currentProfile) {
        openAuth();
        return;
      }
      const already = savedVideoIds.includes(video.id);
      const nextSaved = !already;
      setSavedVideoIds((prev) =>
        already ? prev.filter((id) => id !== video.id) : [...prev, video.id]
      );
      if (!auth.currentUser) {
        persistLocalSavedVideo(currentProfile.uid, video.id, nextSaved);
        showToast(already ? 'Yaddaşdan çıxarıldı' : 'Saxlanıldı');
        return;
      }
      try {
        await updateDoc(doc(db, 'usersPrivate', currentProfile.uid), {
          savedVideoIds: already ? arrayRemove(video.id) : arrayUnion(video.id),
          updatedAt: serverTimestamp(),
        });
        showToast(already ? 'Yaddaşdan çıxarıldı' : 'Saxlanıldı');
      } catch (error) {
        persistLocalSavedVideo(currentProfile.uid, video.id, nextSaved);
        showToast(already ? 'Yaddaşdan çıxarıldı' : 'Saxlanıldı');
        console.warn('saveVideo local fallback:', error);
      }
    },
    [currentProfile, savedVideoIds, openAuth, showToast]
  );

  const handleAddComment = useCallback(
    async (video: VideoItem, text: string) => {
      if (!currentProfile) {
        openAuth();
        return;
      }
      const cleanText = text.trim().slice(0, 500);
      if (!cleanText) return;
      const mod = moderateContent([cleanText]);
      if (!mod.allowed) {
        await handleEnforceSelfBanAndDelete(mod.reason, mod.matchedTerms);
        return;
      }
      const cid = makeDocId('cmt');
      const newComment: VideoComment = {
        id: cid,
        videoId: video.id,
        authorId: currentProfile.uid,
        authorName: currentProfile.displayName,
        authorAvatarUrl: currentProfile.avatarUrl,
        text: cleanText,
        createdAt: Date.now(),
      };

      // Update UI immediately so comments appear and count increments right away
      setCommentsByVideo((prev) => ({
        ...prev,
        [video.id]: [newComment, ...(prev[video.id] || [])],
      }));
      setDbVideos((prev) =>
        prev.map((v) =>
          v.id === video.id ? { ...v, commentsCount: (v.commentsCount || 0) + 1 } : v
        )
      );

      const isLocalVideo = loadLocalVideos().some((v) => v.id === video.id);
      if (video.isShowcase || isLocalVideo || !auth.currentUser) {
        persistLocalComment(newComment);
        showToast('Yorumunuz əlavə edildi');
        return;
      }

      try {
        await setDoc(doc(db, 'videoComments', cid), {
          videoId: video.id,
          authorId: currentProfile.uid,
          authorName: currentProfile.displayName,
          authorAvatarUrl: currentProfile.avatarUrl,
          text: cleanText,
          createdAt: serverTimestamp(),
        });
        updateDoc(doc(db, 'videos', video.id), {
          commentsCount: increment(1),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
        sendNotification(
          video.authorId,
          'comment',
          `commented on "${video.title.slice(0, 60)}"`,
          video.kind === 'long' ? 'home' : 'shorts',
          video.id
        );
      } catch (error) {
        persistLocalComment(newComment);
        showToast('Yorumunuz əlavə edildi');
        console.warn('videoComment local fallback:', error);
      }
    },
    [currentProfile, openAuth, sendNotification, showToast, handleEnforceSelfBanAndDelete]
  );

  const handleDeleteComment = useCallback(async (comment: VideoComment, video: VideoItem) => {
    removeLocalComment(video.id, comment.id);
    setCommentsByVideo((prev) => ({
      ...prev,
      [video.id]: (prev[video.id] || []).filter((c) => c.id !== comment.id),
    }));
    setDbVideos((prev) =>
      prev.map((v) =>
        v.id === video.id ? { ...v, commentsCount: Math.max(0, (v.commentsCount || 0) - 1) } : v
      )
    );
    if (!auth.currentUser) return;
    try {
      await deleteDoc(doc(db, 'videoComments', comment.id));
    } catch (error) {
      console.warn('deleteComment notice:', error);
    }
  }, []);

  const handleToggleFollow = useCallback(
    async (targetUid: string) => {
      if (!currentProfile) {
        openAuth();
        return;
      }
      if (!targetUid || targetUid === currentProfile.uid) return;
      const already = followingIds.has(targetUid);
      const nextFollowing = !already;
      const delta = nextFollowing ? 1 : -1;

      setFollowingIds((prev) => {
        const next = new Set(prev);
        if (nextFollowing) next.add(targetUid);
        else next.delete(targetUid);
        return next;
      });

      const hasTargetProfileDoc = dbProfiles.some((p) => p.uid === targetUid);
      if (targetUid.startsWith('creator_') || !auth.currentUser || !hasTargetProfileDoc) {
        setLocalFollowsOverlay(persistLocalFollow(currentProfile.uid, targetUid, nextFollowing));
        setCurrentProfile((prev) =>
          prev ? { ...prev, followingCount: Math.max(0, prev.followingCount + delta) } : prev
        );
        showToast(already ? 'Takip dayandırıldı' : 'Takip edilir');
        return;
      }

      setCurrentProfile((prev) =>
        prev ? { ...prev, followingCount: Math.max(0, prev.followingCount + delta) } : prev
      );
      setDbProfiles((prev) =>
        prev.map((p) =>
          p.uid === targetUid
            ? { ...p, followersCount: Math.max(0, p.followersCount + delta) }
            : p
        )
      );

      const followId = `${currentProfile.uid}_${targetUid}`;
      try {
        const batch = writeBatch(db);
        const edgeRef = doc(db, 'follows', followId);
        const targetRef = doc(db, 'publicProfiles', targetUid);
        const selfRef = doc(db, 'publicProfiles', currentProfile.uid);
        if (already) {
          batch.delete(edgeRef);
          batch.update(targetRef, { followersCount: increment(-1), updatedAt: serverTimestamp() });
          batch.update(selfRef, { followingCount: increment(-1), updatedAt: serverTimestamp() });
        } else {
          batch.set(edgeRef, {
            followerId: currentProfile.uid,
            targetId: targetUid,
            createdAt: serverTimestamp(),
          });
          batch.update(targetRef, { followersCount: increment(1), updatedAt: serverTimestamp() });
          batch.update(selfRef, { followingCount: increment(1), updatedAt: serverTimestamp() });
        }
        await batch.commit();
        showToast(already ? 'Takip dayandırıldı' : 'Takip edilir');
        if (nextFollowing) {
          sendNotification(
            targetUid,
            'follow',
            'səni izləməyə başladı',
            'profile',
            currentProfile.uid
          );
        }
      } catch (error) {
        setDbProfiles((prev) =>
          prev.map((p) =>
            p.uid === targetUid
              ? { ...p, followersCount: Math.max(0, p.followersCount - delta) }
              : p
          )
        );
        setLocalFollowsOverlay(persistLocalFollow(currentProfile.uid, targetUid, nextFollowing));
        showToast(already ? 'Takip dayandırıldı' : 'Takip edilir');
        console.warn('follow local fallback:', error);
      }
    },
    [currentProfile, dbProfiles, followingIds, openAuth, sendNotification, showToast]
  );

  const handleToggleSubscribe = useCallback(
    async (channelId: string) => {
      if (!currentProfile) {
        openAuth();
        return;
      }
      if (!channelId) return;
      const target = allChannels.find((c) => c.id === channelId);
      const already = subscribedIds.has(channelId);
      const nextSubscribed = !already;
      const delta = nextSubscribed ? 1 : -1;

      setSubscribedIds((prev) => {
        const next = new Set(prev);
        if (nextSubscribed) next.add(channelId);
        else next.delete(channelId);
        return next;
      });

      const isRealDbChannel = dbChannels.some((c) => c.id === channelId);
      if (target?.isShowcase || !auth.currentUser || !isRealDbChannel) {
        setLocalSubsOverlay(persistLocalSubscribe(currentProfile.uid, channelId, nextSubscribed));
        showToast(
          already
            ? 'Takip dayandırıldı'
            : target
              ? `${target.name} kanalını takip etdiniz`
              : 'Kanal takip edildi'
        );
        return;
      }

      setDbChannels((prev) =>
        prev.map((c) =>
          c.id === channelId
            ? { ...c, subscribersCount: Math.max(0, c.subscribersCount + delta) }
            : c
        )
      );

      const subId = `${currentProfile.uid}_${channelId}`;
      try {
        const batch = writeBatch(db);
        const subRef = doc(db, 'channelSubscriptions', subId);
        const chRef = doc(db, 'channels', channelId);
        if (already) {
          batch.delete(subRef);
          batch.update(chRef, { subscribersCount: increment(-1), updatedAt: serverTimestamp() });
        } else {
          batch.set(subRef, {
            subscriberId: currentProfile.uid,
            channelId,
            createdAt: serverTimestamp(),
          });
          batch.update(chRef, { subscribersCount: increment(1), updatedAt: serverTimestamp() });
        }
        await batch.commit();
        showToast(
          already
            ? 'Takip dayandırıldı'
            : target
              ? `${target.name} kanalını takip etdiniz`
              : 'Kanal takip edildi'
        );
        if (nextSubscribed && target?.ownerId) {
          sendNotification(
            target.ownerId,
            'subscribe',
            `${target.name} kanalını takip etdi`,
            'channels',
            channelId
          );
        }
      } catch (error) {
        setDbChannels((prev) =>
          prev.map((c) =>
            c.id === channelId
              ? { ...c, subscribersCount: Math.max(0, c.subscribersCount - delta) }
              : c
          )
        );
        setLocalSubsOverlay(persistLocalSubscribe(currentProfile.uid, channelId, nextSubscribed));
        showToast(
          already
            ? 'Takip dayandırıldı'
            : target
              ? `${target.name} kanalını takip etdiniz`
              : 'Kanal takip edildi'
        );
        console.warn('subscribe local fallback:', error);
      }
    },
    [currentProfile, allChannels, dbChannels, subscribedIds, openAuth, sendNotification, showToast]
  );

  const handlePublishVideo = useCallback(
    async (data: {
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
    }) => {
      if (!currentProfile) {
        openAuth();
        throw new Error('Video yükləmək üçün əvvəlcə hesaba daxil olun.');
      }
      const mod = moderateContent([data.title, data.description, data.category, data.mediaUrl]);
      if (!mod.allowed) {
        await handleEnforceSelfBanAndDelete(mod.reason, mod.matchedTerms);
        return;
      }
      const vidRate = checkActionRateLimit(`video_${currentProfile.uid}`, 8, 60 * 60_000);
      if (!vidRate.allowed) {
        void recordSecurityEvent({
          actorId: currentProfile.uid,
          actorEmail: auth.currentUser?.email,
          eventType: 'spam_blocked',
          severity: 'warning',
          summary: 'Sürətli ardıcıl video paylaşımı müvəqqəti məhdudlaşdırıldı.',
        });
        showToast(`Spam qoruması: ${vidRate.retryAfterSec} san gözləyin.`);
        return;
      }
      const vidSpam = checkFakeOrSpamContent([data.title, data.description]);
      if (vidSpam.suspicious) {
        void recordSecurityEvent({
          actorId: currentProfile.uid,
          actorEmail: auth.currentUser?.email,
          eventType: 'spam_blocked',
          severity: 'warning',
          summary: vidSpam.reason || 'Şübhəli spam paylaşım bloklandı.',
        });
        showToast(vidSpam.reason || 'Şübhəli spam paylaşım bloklandı.');
        return;
      }
      if (data.storageMode === 'url' && data.mediaUrl) {
        const linkCheck = evaluateLinkSafety(data.mediaUrl);
        if (linkCheck.level === 'problem') {
          void recordSecurityEvent({
            actorId: currentProfile.uid,
            actorEmail: auth.currentUser?.email,
            eventType: 'malicious_link',
            severity: 'warning',
            summary: `Video URL bloklandı: ${linkCheck.reasons[0] || ''}`,
          });
          showToast(linkCheck.reasons[0] || 'Təhlükəli link bloklandı.');
          return;
        }
      }
      const vid = makeDocId('vid');
      let effectiveMediaUrl = data.mediaUrl;
      let effectiveStorageMode: 'url' | 'inline' | 'local' = data.storageMode;
      let saveLocallyOnly = !auth.currentUser;
      let savedLocalBlob = false;
      try {
        if (data.localBlob) {
          // Upload video to server so EVERYONE globally can watch and stream it when backend is available
          const uploaded = await uploadVideoToServer(
            data.localBlob,
            data.localBlob.type,
            data.onProgress
          );
          if (uploaded.ok) {
            // Cache a local copy in IndexedDB only after upload succeeds
            await saveLocalMediaBlob(vid, data.localBlob);
            savedLocalBlob = true;
            effectiveMediaUrl = uploaded.url;
            effectiveStorageMode = 'url';
          } else if (uploaded.unavailable) {
            // Static host or local-only Umail session: save video directly in device IndexedDB
            await saveLocalMediaBlob(vid, data.localBlob);
            savedLocalBlob = true;
            data.onProgress?.(100);
            effectiveMediaUrl = '';
            effectiveStorageMode = 'local';
            saveLocallyOnly = true;
          } else {
            throw new Error(uploaded.message);
          }
        }

        // Guard against showcase/missing channelId by ensuring a real user channel doc exists
        const existingDbChannel =
          dbChannels.find((c) => c.id === data.channelId) ||
          dbChannels.find((c) => c.ownerId === currentProfile.uid);
        const targetChannelId =
          existingDbChannel?.id || `ch_${currentProfile.uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16)}`;
        const targetChannelName = existingDbChannel?.name || currentProfile.displayName;

        const nowMs = Date.now();
        const createdVideo: VideoItem = {
          id: vid,
          authorId: currentProfile.uid,
          authorName: currentProfile.displayName,
          authorAvatarUrl: currentProfile.avatarUrl,
          channelId: targetChannelId,
          channelName: targetChannelName,
          kind: data.kind,
          title: data.title,
          description: data.description,
          category: data.category,
          durationSec: data.durationSec,
          thumbnailUrl: data.thumbnailUrl,
          mediaUrl: effectiveMediaUrl,
          storageMode: effectiveStorageMode,
          viewsCount: 0,
          likesCount: 0,
          commentsCount: 0,
          createdAt: nowMs,
          updatedAt: nowMs,
        };

        if (!saveLocallyOnly) {
          if (!existingDbChannel) {
            await setDoc(doc(db, 'channels', targetChannelId), {
              ownerId: currentProfile.uid,
              ownerName: currentProfile.displayName,
              ownerAvatarUrl: currentProfile.avatarUrl,
              name: targetChannelName,
              handle: currentProfile.handle,
              description: currentProfile.bio || '',
              bannerUrl: '',
              avatarUrl: currentProfile.avatarUrl,
              subscribersCount: 0,
              videosCount: 0,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          const batch = writeBatch(db);
          batch.update(doc(db, 'channels', targetChannelId), {
            videosCount: increment(1),
            updatedAt: serverTimestamp(),
          });

          batch.set(doc(db, 'videos', vid), {
            authorId: currentProfile.uid,
            authorName: currentProfile.displayName,
            authorAvatarUrl: currentProfile.avatarUrl,
            channelId: targetChannelId,
            channelName: targetChannelName,
            kind: data.kind,
            title: data.title,
            description: data.description,
            category: data.category,
            durationSec: data.durationSec,
            thumbnailUrl: data.thumbnailUrl,
            mediaUrl: effectiveMediaUrl,
            storageMode: effectiveStorageMode,
            viewsCount: 0,
            likesCount: 0,
            commentsCount: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } else {
          saveLocalVideos([createdVideo, ...loadLocalVideos().filter((v) => v.id !== vid)]);
        }

        if (!existingDbChannel) {
          setDbChannels((prev) => [
            {
              id: targetChannelId,
              ownerId: currentProfile.uid,
              ownerName: currentProfile.displayName,
              ownerAvatarUrl: currentProfile.avatarUrl,
              name: targetChannelName,
              handle: currentProfile.handle,
              description: currentProfile.bio || '',
              bannerUrl: '',
              avatarUrl: currentProfile.avatarUrl,
              subscribersCount: 0,
              videosCount: 1,
              createdAt: nowMs,
              updatedAt: nowMs,
            },
            ...prev,
          ]);
        } else {
          setDbChannels((prev) =>
            prev.map((c) =>
              c.id === targetChannelId ? { ...c, videosCount: c.videosCount + 1 } : c
            )
          );
        }

        setDbVideos((prev) => [createdVideo, ...prev.filter((v) => v.id !== vid)]);

        if (data.meta && !saveLocallyOnly) {
          try {
            const savedMeta = await saveVideoMeta({
              videoId: vid,
              authorId: currentProfile.uid,
              hashtags: data.meta.hashtags,
              transcript: data.meta.transcript,
              subtitles: data.meta.subtitles,
              replyToVideoId: data.meta.replyToVideoId,
              replyToTitle: data.meta.replyToTitle,
              replyToAuthorName: data.meta.replyToAuthorName,
              collabWithUid: data.meta.collabWithUid,
              collabWithName: data.meta.collabWithName,
              collabStatus: data.meta.collabWithUid ? 'pending' : 'none',
              memoryResharedFromId: data.meta.memoryResharedFromId,
            });
            setVideoMetaById((prev) => ({ ...prev, [vid]: savedMeta }));
          } catch (metaErr) {
            console.error('videoMeta save notice:', metaErr);
          }
        }
        if (data.kind === 'short') {
          showToast(
            effectiveStorageMode === 'local'
              ? 'Shorts cihazda yükləndi və açılır...'
              : 'Shorts yükləndi və açılır...'
          );
          setInitialShortId(vid);
          setActiveView('shorts');
        } else {
          showToast(
            effectiveStorageMode === 'local'
              ? 'Video cihazda yükləndi və kanalınızda hazırdır'
              : saveLocallyOnly
                ? 'Video yükləndi və kanalınızda hazırdır'
                : 'Video serverə yükləndi və bütün istifadəçilər üçün paylaşıldı'
          );
        }
      } catch (error) {
        if (error instanceof Error && data.localBlob && !savedLocalBlob) {
          showToast(error.message);
          throw error;
        }
        if (error instanceof Error && saveLocallyOnly) {
          showToast(error.message || 'Video yadda saxlanıla bilmədi.');
          throw error;
        }
        handleFirestoreError(error, OperationType.CREATE, `videos/${vid}`);
      }
    },
    [currentProfile, dbChannels, openAuth, showToast, handleEnforceSelfBanAndDelete]
  );

  const handleSaveProfileSettings = useCallback(async (next: ProfileSettings) => {
    await saveProfileSettings(next);
    setProfileSettingsByUid((prev) => ({ ...prev, [next.uid]: next }));
  }, []);

  const handleUpdateChannel = useCallback(
    async (data: {
      name: string;
      handle: string;
      description: string;
      avatarUrl: string;
      bannerUrl: string;
      bannerVideoBlob?: Blob;
    }) => {
      if (!currentProfile) {
        openAuth();
        return;
      }
      const nextName = data.name.trim().slice(0, 60);
      if (nextName.length < 2) {
        showToast('Kanalın adı ən azı 2 simvol olmalıdır.');
        throw new Error('INVALID_NAME');
      }
      const rawHandle =
        sanitizeHandle(data.handle || nextName) ||
        currentProfile.handle ||
        `user${currentProfile.uid.slice(0, 6)}`;
      const nextHandle = rawHandle.length >= 2 ? rawHandle.slice(0, 32) : `u_${rawHandle || 'user'}`;
      const nextDesc = data.description.trim().slice(0, 220);
      const nextAvatarUrl = data.avatarUrl.trim();
      const nextBannerUrl = data.bannerUrl.trim();

      if (nextAvatarUrl.length > 350_000 || nextBannerUrl.length > 350_000) {
        showToast('Şəkil ölçüsü çox böyükdür. Daha kiçik şəkil seçin.');
        throw new Error('MEDIA_TOO_LARGE');
      }

      const mod = moderateContent([nextName, nextHandle, nextDesc, nextAvatarUrl, nextBannerUrl]);
      if (!mod.allowed) {
        showToast(mod.reason || 'Təhlükəsizlik filtri bu dəyişikliyi blokladı.');
        throw new Error('MODERATION_BLOCKED');
      }

      for (const candidateUrl of [nextAvatarUrl, nextBannerUrl]) {
        if (candidateUrl.startsWith('https://')) {
          const check = evaluateLinkSafety(candidateUrl);
          if (check.level === 'problem') {
            showToast(check.reasons[0] || 'Etibarsız link bloklandı.');
            throw new Error('UNSAFE_LINK');
          }
        }
      }

      if (data.bannerVideoBlob && nextBannerUrl.startsWith('local:')) {
        try {
          await saveLocalMediaBlob(nextBannerUrl.slice(6), data.bannerVideoBlob);
        } catch (err) {
          console.warn('Local banner video save notice:', err);
        }
      }

      const existingDbChannel = dbChannels.find((c) => c.ownerId === currentProfile.uid);
      const targetChannelId =
        existingDbChannel?.id || `ch_${currentProfile.uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16)}`;

      // 1) Always persist locally first so Umail / recovery / offline saves NEVER fail
      const savedOverrides = saveChannelOverride({
        uid: currentProfile.uid,
        name: nextName,
        handle: nextHandle,
        description: nextDesc,
        avatarUrl: nextAvatarUrl,
        bannerUrl: nextBannerUrl,
        updatedAtMs: Date.now(),
      });
      setChannelOverrides(savedOverrides);

      // 2) Best-effort cloud sync for verified Firebase Auth users
      const fbUser = auth.currentUser;
      if (fbUser && fbUser.uid === currentProfile.uid && fbUser.emailVerified) {
        const channelPayload = {
          name: nextName,
          handle: nextHandle,
          description: nextDesc,
          avatarUrl: nextAvatarUrl,
          bannerUrl: nextBannerUrl,
          ownerName: nextName,
          ownerAvatarUrl: nextAvatarUrl,
          updatedAt: serverTimestamp(),
        };

        try {
          if (existingDbChannel) {
            await updateDoc(doc(db, 'channels', targetChannelId), channelPayload);
          } else {
            await setDoc(doc(db, 'channels', targetChannelId), {
              ownerId: currentProfile.uid,
              ...channelPayload,
              subscribersCount: 0,
              videosCount: 0,
              createdAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.warn('Channel cloud sync notice:', err);
        }

        try {
          const pubRef = doc(db, 'publicProfiles', currentProfile.uid);
          const pubSnap = await getDoc(pubRef);
          if (pubSnap.exists()) {
            await updateDoc(pubRef, {
              displayName: nextName,
              handle: nextHandle,
              bio: nextDesc,
              avatarUrl: nextAvatarUrl,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(pubRef, {
              uid: currentProfile.uid,
              displayName: nextName,
              handle: nextHandle,
              bio: nextDesc,
              avatarUrl: nextAvatarUrl,
              followersCount: 0,
              followingCount: 0,
              postsCount: 0,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.warn('Profile cloud sync notice:', err);
        }
      }

      setCurrentProfile((prev) =>
        prev
          ? {
              ...prev,
              displayName: nextName,
              handle: nextHandle,
              bio: nextDesc,
              avatarUrl: nextAvatarUrl,
            }
          : prev
      );
      setDbProfiles((prev) =>
        prev.map((p) =>
          p.uid === currentProfile.uid
            ? {
                ...p,
                displayName: nextName,
                handle: nextHandle,
                bio: nextDesc,
                avatarUrl: nextAvatarUrl,
              }
            : p
        )
      );
      setDbChannels((prev) => {
        const exists = prev.some((c) => c.id === targetChannelId);
        if (exists) {
          return prev.map((c) =>
            c.id === targetChannelId
              ? {
                  ...c,
                  name: nextName,
                  handle: nextHandle,
                  description: nextDesc,
                  avatarUrl: nextAvatarUrl,
                  bannerUrl: nextBannerUrl,
                  ownerName: nextName,
                  ownerAvatarUrl: nextAvatarUrl,
                }
              : c
          );
        }
        return [
          {
            id: targetChannelId,
            ownerId: currentProfile.uid,
            ownerName: nextName,
            ownerAvatarUrl: nextAvatarUrl,
            name: nextName,
            handle: nextHandle,
            description: nextDesc,
            bannerUrl: nextBannerUrl,
            avatarUrl: nextAvatarUrl,
            subscribersCount: 0,
            videosCount: 0,
            createdAt: Date.now(),
          },
          ...prev,
        ];
      });

      showToast('Kanal və profil yeniləndi');
    },
    [currentProfile, dbChannels, openAuth, showToast]
  );

  const handleReplyWithVideo = useCallback(
    (target: VideoItem) => {
      if (!currentProfile) {
        openAuth();
        return;
      }
      setPlayingVideoId(null);
      setSelectedChannelId(null);
      setViewedProfileUid(null);
      setReplySeedVideo(target);
      setActiveView('profile');
    },
    [currentProfile, openAuth]
  );

  const handleStartCollab = useCallback(
    (target: VideoItem) => {
      if (!currentProfile) {
        openAuth();
        return;
      }
      const partner =
        allProfiles.find((p) => p.uid === target.authorId && p.uid !== currentProfile.uid) || null;
      setPlayingVideoId(null);
      setSelectedChannelId(null);
      setViewedProfileUid(null);
      setCollabSeedProfile(partner);
      if (!partner) setAutoOpenUpload(target.kind);
      setActiveView('profile');
    },
    [currentProfile, allProfiles, openAuth]
  );

  const handleAcceptCollab = useCallback(
    async (videoId: string) => {
      await respondToCollabInvite(videoId, 'accepted');
      setVideoMetaById((prev) =>
        prev[videoId] ? { ...prev, [videoId]: { ...prev[videoId], collabStatus: 'accepted' } } : prev
      );
      showToast('Birgə video dəvəti qəbul edildi');
    },
    [showToast]
  );

  const handleUpdateVideo = useCallback(
    async (video: VideoItem, updates: { title: string; description: string }) => {
      if (!currentProfile || video.isShowcase) {
        showToast('Nümunə video redaktə edilə bilməz');
        return;
      }
      const nextTitle = updates.title.trim().slice(0, 120);
      const nextDesc = updates.description.trim().slice(0, 1000);
      if (!nextTitle) return;
      const mod = moderateContent([nextTitle, nextDesc]);
      if (!mod.allowed) {
        await handleEnforceSelfBanAndDelete(mod.reason, mod.matchedTerms);
        return;
      }
      try {
        await updateDoc(doc(db, 'videos', video.id), {
          title: nextTitle,
          description: nextDesc,
          updatedAt: serverTimestamp(),
        });
        setDbVideos((prev) =>
          prev.map((v) =>
            v.id === video.id
              ? { ...v, title: nextTitle, description: nextDesc, updatedAt: Date.now() }
              : v
          )
        );
        showToast('Yeniləndi');
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `videos/${video.id}`);
      }
    },
    [currentProfile, showToast, handleEnforceSelfBanAndDelete]
  );

  const handleDeleteVideo = useCallback(
    async (video: VideoItem) => {
      if (video.isShowcase) {
        showToast('Nümunə video silinə bilməz');
        return;
      }
      const localList = loadLocalVideos();
      const isLocalVideo = localList.some((v) => v.id === video.id);
      if (isLocalVideo || !auth.currentUser) {
        if (isLocalVideo) {
          saveLocalVideos(localList.filter((v) => v.id !== video.id));
        }
        setDbVideos((prev) => prev.filter((v) => v.id !== video.id));
        setDbChannels((prev) =>
          prev.map((c) =>
            c.id === video.channelId
              ? { ...c, videosCount: Math.max(0, c.videosCount - 1) }
              : c
          )
        );
        showToast('Video silindi');
        return;
      }
      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'videos', video.id));
        const hasChannel = Boolean(
          video.channelId && dbChannels.some((c) => c.id === video.channelId)
        );
        if (hasChannel) {
          batch.update(doc(db, 'channels', video.channelId), {
            videosCount: increment(-1),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        setDbVideos((prev) => prev.filter((v) => v.id !== video.id));
        if (hasChannel) {
          setDbChannels((prev) =>
            prev.map((c) =>
              c.id === video.channelId
                ? { ...c, videosCount: Math.max(0, c.videosCount - 1) }
                : c
            )
          );
        }
        showToast('Video silindi');
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `videos/${video.id}`);
      }
    },
    [dbChannels, showToast]
  );

  const handleCreateStory = useCallback(
    async (data: {
      mediaType: 'text' | 'photo';
      text: string;
      mediaUrl: string;
      surfaceTheme: StorySurfaceTheme;
    }) => {
      if (!currentProfile) {
        openAuth();
        return;
      }
      const mod = moderateContent([data.text, data.mediaUrl]);
      if (!mod.allowed) {
        await handleEnforceSelfBanAndDelete(mod.reason, mod.matchedTerms);
        return;
      }
      const stRate = checkActionRateLimit(`story_${currentProfile.uid}`, 12, 30 * 60_000);
      if (!stRate.allowed) {
        void recordSecurityEvent({
          actorId: currentProfile.uid,
          actorEmail: auth.currentUser?.email,
          eventType: 'spam_blocked',
          severity: 'warning',
          summary: 'Sürətli ardıcıl status paylaşımı bloklandı.',
        });
        showToast(`Spam qoruması: ${stRate.retryAfterSec} san gözləyin.`);
        return;
      }
      const sid = makeDocId('st');
      const expiresAtMs = Date.now() + 24 * 3600 * 1000;
      try {
        await setDoc(doc(db, 'stories', sid), {
          authorId: currentProfile.uid,
          authorName: currentProfile.displayName,
          authorAvatarUrl: currentProfile.avatarUrl,
          mediaType: data.mediaType,
          text: data.text,
          mediaUrl: data.mediaUrl,
          surfaceTheme: data.surfaceTheme,
          createdAt: serverTimestamp(),
          expiresAtMs,
        });
        setDbStories((prev) => [
          {
            id: sid,
            authorId: currentProfile.uid,
            authorName: currentProfile.displayName,
            authorAvatarUrl: currentProfile.avatarUrl,
            mediaType: data.mediaType,
            text: data.text,
            mediaUrl: data.mediaUrl,
            surfaceTheme: data.surfaceTheme,
            createdAt: Date.now(),
            expiresAtMs,
          },
          ...prev,
        ]);
        showToast('Status 24 saatlıq paylaşıldı');
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `stories/${sid}`);
      }
    },
    [currentProfile, openAuth, showToast, handleEnforceSelfBanAndDelete]
  );

  const handleDeleteStory = useCallback(
    async (story: StoryItem) => {
      if (story.isShowcase) return;
      try {
        await deleteDoc(doc(db, 'stories', story.id));
        setDbStories((prev) => prev.filter((s) => s.id !== story.id));
        showToast('Status silindi');
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `stories/${story.id}`);
      }
    },
    [showToast]
  );

  const handleMarkStorySeen = useCallback((storyId: string) => {
    setSeenStoryIds((prev) => {
      if (prev.has(storyId)) return prev;
      const next = new Set(prev);
      next.add(storyId);
      try {
        localStorage.setItem(SEEN_STORIES_KEY, JSON.stringify(Array.from(next)));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const handleStartConversation = useCallback(
    async (target: PublicProfile) => {
      if (!currentProfile) {
        openAuth();
        return;
      }
      if (!target?.uid || target.uid === currentProfile.uid) {
        showToast('Başqa bir istifadəçi seçin');
        return;
      }
      const sorted = [currentProfile.uid, target.uid].sort() as [string, string];
      const convId = `${sorted[0]}__${sorted[1]}`.replace(/[^a-zA-Z0-9_-]/g, '_');
      const existingConv =
        conversations.find((c) => c.id === convId) ||
        loadLocalConversations(currentProfile.uid).find((c) => c.id === convId);
      if (existingConv) {
        setConversations((prev) =>
          prev.some((c) => c.id === existingConv.id) ? prev : [existingConv, ...prev]
        );
        setActiveConversationId(existingConv.id);
        setActiveView('messages');
        return;
      }

      const isA = sorted[0] === currentProfile.uid;
      const nowMs = Date.now();
      const newConv: ConversationItem = {
        id: convId,
        participantIds: sorted,
        participantAName: (isA ? currentProfile.displayName : target.displayName || 'İstifadəçi').slice(0, 60),
        participantAAvatar: isA ? currentProfile.avatarUrl : target.avatarUrl || '',
        participantBName: (isA ? target.displayName || 'İstifadəçi' : currentProfile.displayName).slice(0, 60),
        participantBAvatar: isA ? target.avatarUrl || '' : currentProfile.avatarUrl,
        lastMessageText: '',
        lastMessageType: 'text',
        lastMessageSenderId: '',
        lastMessageAt: nowMs,
        createdAt: nowMs,
      };

      // Add to state immediately so thread view opens without waiting for Firestore roundtrip
      setConversations((prev) => [newConv, ...prev.filter((c) => c.id !== convId)]);
      setActiveConversationId(convId);
      setActiveView('messages');

      if (!auth.currentUser) {
        upsertLocalConversation(newConv);
        return;
      }

      try {
        const convRef = doc(db, 'conversations', convId);
        const snap = await getDoc(convRef).catch(() => null);
        if (snap && snap.exists()) {
          return;
        }
        await setDoc(convRef, {
          participantIds: newConv.participantIds,
          participantAName: newConv.participantAName,
          participantAAvatar: newConv.participantAAvatar,
          participantBName: newConv.participantBName,
          participantBAvatar: newConv.participantBAvatar,
          lastMessageText: '',
          lastMessageType: 'text',
          lastMessageSenderId: '',
          lastMessageAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        upsertLocalConversation(newConv);
        console.warn('conversation local fallback:', error);
      }
    },
    [currentProfile, conversations, openAuth, showToast]
  );

  const handleSendMessage = useCallback(
    async (payload: {
      type: MessageType;
      text: string;
      mediaUrl: string;
      durationSec: number;
      waveform: number[];
      storageMode: 'none' | 'url' | 'inline' | 'local';
      localBlob?: Blob;
    }) => {
      if (!currentProfile || !activeConversationId) return;
      const mod = moderateContent([payload.text, payload.mediaUrl]);
      if (!mod.allowed) {
        await handleEnforceSelfBanAndDelete(mod.reason, mod.matchedTerms);
        return;
      }
      const msgRate = checkActionRateLimit(`msg_${currentProfile.uid}`, 25, 60_000);
      if (!msgRate.allowed) {
        void recordSecurityEvent({
          actorId: currentProfile.uid,
          actorEmail: auth.currentUser?.email,
          eventType: 'spam_blocked',
          severity: 'warning',
          summary: 'Mesaj spam sürət limiti işə düşdü.',
        });
        showToast(`Mesaj limiti: ${msgRate.retryAfterSec} san gözləyin.`);
        return;
      }
      const msgSpam = checkFakeOrSpamContent([payload.text]);
      if (msgSpam.suspicious) {
        showToast(msgSpam.reason || 'Şübhəli spam mesaj bloklandı.');
        return;
      }
      const mid = makeDocId('msg');
      const nowMs = Date.now();
      const conv = conversations.find((c) => c.id === activeConversationId);
      const previewText =
        payload.type === 'text'
          ? payload.text.slice(0, 180)
          : payload.type === 'voice'
            ? 'Səs mesajı'
            : payload.type === 'photo'
              ? 'Şəkil'
              : 'Video';

      const newMsg: ChatMessage = {
        id: mid,
        senderId: currentProfile.uid,
        type: payload.type,
        text: payload.text.slice(0, 1000),
        mediaUrl: payload.mediaUrl,
        durationSec: payload.durationSec,
        waveform: payload.waveform,
        storageMode: payload.storageMode,
        readBy: [currentProfile.uid],
        createdAt: nowMs,
      };

      if (payload.storageMode === 'local' && payload.localBlob) {
        await saveLocalMediaBlob(mid, payload.localBlob);
      }

      // Optimistic message + conversation preview update so messages always appear immediately
      setMessages((prev) => [...prev.filter((m) => m.id !== mid), newMsg]);
      setConversations((prev) =>
        prev
          .map((c) =>
            c.id === activeConversationId
              ? {
                  ...c,
                  lastMessageText: previewText,
                  lastMessageType: payload.type,
                  lastMessageSenderId: currentProfile.uid,
                  lastMessageAt: nowMs,
                }
              : c
          )
          .sort((a, b) => toMillis(b.lastMessageAt) - toMillis(a.lastMessageAt))
      );

      if (!auth.currentUser) {
        if (conv) upsertLocalConversation(conv);
        appendLocalMessage(activeConversationId, newMsg, previewText);
        return;
      }

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, `conversations/${activeConversationId}/messages`, mid), {
          senderId: currentProfile.uid,
          type: payload.type,
          text: newMsg.text,
          mediaUrl: payload.mediaUrl,
          durationSec: payload.durationSec,
          waveform: payload.waveform,
          storageMode: payload.storageMode,
          readBy: [currentProfile.uid],
          createdAt: serverTimestamp(),
        });
        batch.update(doc(db, 'conversations', activeConversationId), {
          lastMessageText: previewText,
          lastMessageType: payload.type,
          lastMessageSenderId: currentProfile.uid,
          lastMessageAt: serverTimestamp(),
        });
        await batch.commit();

        if (conv) {
          const partnerId = conv.participantIds.find((id) => id !== currentProfile.uid);
          if (partnerId) {
            sendNotification(
              partnerId,
              'message',
              `${payload.type === 'text' ? 'mesaj' : previewText.toLowerCase()} göndərdi`,
              'messages',
              activeConversationId
            );
          }
        }
      } catch (error) {
        if (conv) upsertLocalConversation(conv);
        appendLocalMessage(activeConversationId, newMsg, previewText);
        console.warn('message local fallback:', error);
      }
    },
    [
      currentProfile,
      activeConversationId,
      conversations,
      sendNotification,
      showToast,
      handleEnforceSelfBanAndDelete,
    ]
  );

  const handleDeleteMessage = useCallback(
    async (msgId: string) => {
      if (!activeConversationId) return;
      removeLocalMessage(activeConversationId, msgId);
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
      if (!auth.currentUser) return;
      try {
        await deleteDoc(doc(db, `conversations/${activeConversationId}/messages`, msgId));
      } catch (error) {
        console.warn('deleteMessage notice:', error);
      }
    },
    [activeConversationId]
  );

  const handleSendScheduledNow = useCallback(
    async (item: ScheduledAiMessage) => {
      if (item.status === 'sent' || sendingScheduledRef.current.has(item.id)) return;
      if (!currentProfile) {
        failedScheduledRef.current.add(item.id);
        setScheduledMessages((prev) =>
          prev.map((m) =>
            m.id === item.id ? { ...m, lastError: 'Göndərmək üçün hesabına daxil ol.' } : m
          )
        );
        showToast('Mesaj göndərmək üçün əvvəlcə daxil olun');
        openAuth();
        return;
      }
      if (item.recipientUid === currentProfile.uid) {
        failedScheduledRef.current.add(item.id);
        setScheduledMessages((prev) =>
          prev.map((m) =>
            m.id === item.id ? { ...m, lastError: 'Özünə mesaj göndərilə bilməz.' } : m
          )
        );
        showToast('Başqa bir istifadəçi seçin');
        return;
      }

      const safeText = item.text.trim().slice(0, 1000);
      if (!safeText) {
        failedScheduledRef.current.add(item.id);
        showToast('Mesaj mətni boşdur');
        return;
      }

      sendingScheduledRef.current.add(item.id);
      const sorted = [currentProfile.uid, item.recipientUid].sort() as [string, string];
      const convId = `${sorted[0]}__${sorted[1]}`.replace(/[^a-zA-Z0-9_-]/g, '_');

      try {
        const existingConv = conversations.find((c) => c.id === convId);
        const targetProfile = allProfiles.find((p) => p.uid === item.recipientUid);
        const isA = sorted[0] === currentProfile.uid;
        const myName = (currentProfile.displayName || 'İstifadəçi').trim().slice(0, 60);
        const theirName = (item.recipientName || targetProfile?.displayName || 'İstifadəçi')
          .trim()
          .slice(0, 60);
        const myAvatar = (currentProfile.avatarUrl || '').slice(0, 350000);
        const theirAvatar = (targetProfile?.avatarUrl || '').slice(0, 350000);

        if (!existingConv) {
          try {
            await setDoc(doc(db, 'conversations', convId), {
              participantIds: sorted,
              participantAName: isA ? myName : theirName,
              participantAAvatar: isA ? myAvatar : theirAvatar,
              participantBName: isA ? theirName : myName,
              participantBAvatar: isA ? theirAvatar : myAvatar,
              lastMessageText: '',
              lastMessageType: 'text',
              lastMessageSenderId: '',
              lastMessageAt: serverTimestamp(),
              createdAt: serverTimestamp(),
            });
          } catch {
            // Conversation may already exist in Firestore before listener sync; batch below verifies
          }
        }

        const mid = makeDocId('msg');
        const batch = writeBatch(db);
        batch.set(doc(db, `conversations/${convId}/messages`, mid), {
          senderId: currentProfile.uid,
          type: 'text',
          text: safeText,
          mediaUrl: '',
          durationSec: 0,
          waveform: [],
          storageMode: 'none',
          readBy: [currentProfile.uid],
          createdAt: serverTimestamp(),
        });
        batch.update(doc(db, 'conversations', convId), {
          lastMessageText: safeText.slice(0, 180),
          lastMessageType: 'text',
          lastMessageSenderId: currentProfile.uid,
          lastMessageAt: serverTimestamp(),
        });
        await batch.commit();

        sendNotification(
          item.recipientUid,
          'message',
          'planlı AI mesajı göndərdi',
          'messages',
          convId
        );

        failedScheduledRef.current.delete(item.id);
        setScheduledMessages((prev) =>
          prev.map((m) =>
            m.id === item.id
              ? {
                  ...m,
                  status: 'sent',
                  sentAtMs: Date.now(),
                  conversationId: convId,
                  lastError: undefined,
                }
              : m
          )
        );
        addModLog(
          'AUTO_FIX',
          `Planlı mesaj: ${theirName}`,
          safeText.slice(0, 80),
          'info'
        );
        showToast(`${theirName} üçün mesaj Mesajlara göndərildi`);
      } catch (error) {
        failedScheduledRef.current.add(item.id);
        const reason =
          error instanceof Error && /permission/i.test(error.message)
            ? 'İcazə xətası — yenidən daxil olub cəhd et.'
            : 'Mesaj göndərilmədi — yenidən cəhd et.';
        setScheduledMessages((prev) =>
          prev.map((m) => (m.id === item.id ? { ...m, lastError: reason } : m))
        );
        handleFirestoreError(error, OperationType.CREATE, `conversations/${convId}/messages`);
        showToast(reason);
      } finally {
        sendingScheduledRef.current.delete(item.id);
      }
    },
    [currentProfile, conversations, allProfiles, sendNotification, addModLog, showToast, openAuth]
  );

  const handleScheduleMessage = useCallback(
    (payload: { recipient: PublicProfile; text: string; sendAtMs: number }): boolean => {
      if (!proState.isPro) {
        showToast('Bu funksiya UveysAI Pro üçündür');
        return false;
      }
      if (!currentProfile) {
        showToast('Planlı mesaj üçün əvvəlcə daxil olun');
        openAuth();
        return false;
      }
      const trimmed = payload.text.trim();
      if (!trimmed || !Number.isFinite(payload.sendAtMs)) {
        showToast('Mesaj mətni və vaxtı düzgün seçin');
        return false;
      }
      if (payload.sendAtMs < Date.now() + 1000) {
        showToast('Keçmiş vaxt seçilə bilməz');
        return false;
      }
      const mod = moderateContent([trimmed]);
      if (!mod.allowed) {
        void handleEnforceSelfBanAndDelete(mod.reason, mod.matchedTerms);
        return false;
      }
      const item: ScheduledAiMessage = {
        id: makeDocId('sched'),
        recipientUid: payload.recipient.uid,
        recipientName: payload.recipient.displayName,
        recipientHandle: payload.recipient.handle,
        text: trimmed.slice(0, 1000),
        sendAtMs: payload.sendAtMs,
        status: 'pending',
        createdAtMs: Date.now(),
      };
      setScheduledMessages((prev) => [item, ...prev]);
      showToast('Mesaj planlaşdırıldı');
      return true;
    },
    [proState.isPro, currentProfile, handleEnforceSelfBanAndDelete, showToast, openAuth]
  );

  const handleOpenScheduledConversation = useCallback(
    (item: ScheduledAiMessage) => {
      if (!currentProfile) {
        openAuth();
        return;
      }
      const sorted = [currentProfile.uid, item.recipientUid].sort() as [string, string];
      const fallbackId = `${sorted[0]}__${sorted[1]}`.replace(/[^a-zA-Z0-9_-]/g, '_');
      const targetId = item.conversationId || fallbackId;
      if (!item.conversationId && !conversations.some((c) => c.id === targetId)) {
        setActiveConversationId(null);
        setActiveView('messages');
        showToast('Bu köhnə sınaq mesajıdır — yenisini göndər');
        return;
      }
      setActiveConversationId(targetId);
      setActiveView('messages');
    },
    [currentProfile, conversations, openAuth, showToast]
  );

  const hasPendingScheduled = useMemo(
    () => scheduledMessages.some((m) => m.status === 'pending'),
    [scheduledMessages]
  );

  useEffect(() => {
    if (!proState.isPro || !hasPendingScheduled) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      for (const item of scheduledMessages) {
        if (
          item.status === 'pending' &&
          item.sendAtMs <= now &&
          !sendingScheduledRef.current.has(item.id) &&
          !failedScheduledRef.current.has(item.id)
        ) {
          void handleSendScheduledNow(item);
        }
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [proState.isPro, hasPendingScheduled, scheduledMessages, handleSendScheduledNow]);

  const handleOpenProfile = useCallback(
    (targetUid: string) => {
      if (!targetUid) return;
      setPlayingVideoId(null);
      setOfflinePlayingVideo(null);
      setViewedProfileUid(targetUid);
      setSelectedChannelId(null);
      setActiveView('profile');

      // Ensure missing profile/channel documents are fetched directly from Firestore
      if (!dbProfiles.some((p) => p.uid === targetUid)) {
        getDoc(doc(db, 'publicProfiles', targetUid))
          .then((snap) => {
            if (snap.exists()) {
              const fetched = { ...(snap.data() as PublicProfile), uid: snap.id };
              setDbProfiles((prev) =>
                prev.some((p) => p.uid === fetched.uid) ? prev : [fetched, ...prev]
              );
            }
          })
          .catch(() => {});
      }
      if (!dbChannels.some((c) => c.ownerId === targetUid)) {
        getDocs(
          query(collection(db, 'channels'), where('ownerId', '==', targetUid), limit(1))
        )
          .then((snap) => {
            const first = snap.docs[0];
            if (first) {
              const fetched = { ...(first.data() as ChannelItem), id: first.id };
              setDbChannels((prev) =>
                prev.some((c) => c.id === fetched.id) ? prev : [fetched, ...prev]
              );
            }
          })
          .catch(() => {});
      }
    },
    [dbProfiles, dbChannels]
  );

  const handleOpenChannel = useCallback(
    (channelId: string) => {
      if (!channelId) return;
      setPlayingVideoId(null);
      setOfflinePlayingVideo(null);
      setSelectedChannelId(channelId);
      setViewedProfileUid(null);
      setActiveView('channels');

      const knownCh = dbChannels.find((c) => c.id === channelId);
      if (!knownCh) {
        getDoc(doc(db, 'channels', channelId))
          .then((snap) => {
            if (!snap.exists()) return;
            const fetched = { ...(snap.data() as ChannelItem), id: snap.id };
            setDbChannels((prev) =>
              prev.some((c) => c.id === fetched.id) ? prev : [fetched, ...prev]
            );
            if (fetched.ownerId && !dbProfiles.some((p) => p.uid === fetched.ownerId)) {
              getDoc(doc(db, 'publicProfiles', fetched.ownerId))
                .then((pSnap) => {
                  if (pSnap.exists()) {
                    const p = { ...(pSnap.data() as PublicProfile), uid: pSnap.id };
                    setDbProfiles((prev) =>
                      prev.some((x) => x.uid === p.uid) ? prev : [p, ...prev]
                    );
                  }
                })
                .catch(() => {});
            }
          })
          .catch(() => {});
      } else if (knownCh.ownerId && !dbProfiles.some((p) => p.uid === knownCh.ownerId)) {
        getDoc(doc(db, 'publicProfiles', knownCh.ownerId))
          .then((pSnap) => {
            if (pSnap.exists()) {
              const p = { ...(pSnap.data() as PublicProfile), uid: pSnap.id };
              setDbProfiles((prev) =>
                prev.some((x) => x.uid === p.uid) ? prev : [p, ...prev]
              );
            }
          })
          .catch(() => {});
      }
    },
    [dbChannels, dbProfiles]
  );

  const handleSelectNav = useCallback((tab: NavTab) => {
    setPlayingVideoId(null);
    setOfflinePlayingVideo(null);
    setActiveView(tab);
  }, []);

  const viewedProfile = useMemo<PublicProfile | null>(() => {
    if (selectedChannelId) {
      const ch = allChannels.find((c) => c.id === selectedChannelId);
      if (ch) {
        const found = allProfiles.find((p) => p.uid === ch.ownerId);
        if (found) return found;
        return {
          uid: ch.ownerId,
          displayName: ch.ownerName || ch.name,
          handle: ch.handle || sanitizeHandle(ch.name),
          bio: ch.description || '',
          avatarUrl: ch.ownerAvatarUrl || ch.avatarUrl || '',
          followersCount: ch.subscribersCount || 0,
          followingCount: 0,
          postsCount: ch.videosCount || 0,
        };
      }
      const vid = allVideos.find((v) => v.channelId === selectedChannelId);
      if (vid) {
        const found = allProfiles.find((p) => p.uid === vid.authorId);
        if (found) return found;
        return {
          uid: vid.authorId,
          displayName: vid.authorName || vid.channelName || 'Kanal',
          handle: sanitizeHandle(vid.channelName || vid.authorName || 'kanal'),
          bio: '',
          avatarUrl: vid.authorAvatarUrl || '',
          followersCount: localFollowsOverlay[vid.authorId] || 0,
          followingCount: 0,
          postsCount: 0,
        };
      }
      // Never fall back to currentProfile when a specific other channel was clicked
      return {
        uid: selectedChannelId,
        displayName: 'Kanal',
        handle: sanitizeHandle(selectedChannelId),
        bio: '',
        avatarUrl: '',
        followersCount: 0,
        followingCount: 0,
        postsCount: 0,
      };
    }

    if (viewedProfileUid) {
      const found = allProfiles.find((p) => p.uid === viewedProfileUid);
      if (found) return found;
      const ch = allChannels.find((c) => c.ownerId === viewedProfileUid);
      if (ch) {
        return {
          uid: ch.ownerId,
          displayName: ch.ownerName || ch.name,
          handle: ch.handle || sanitizeHandle(ch.name),
          bio: ch.description || '',
          avatarUrl: ch.ownerAvatarUrl || ch.avatarUrl || '',
          followersCount: ch.subscribersCount || 0,
          followingCount: 0,
          postsCount: ch.videosCount || 0,
        };
      }
      const vid = allVideos.find((v) => v.authorId === viewedProfileUid);
      if (vid) {
        return {
          uid: vid.authorId,
          displayName: vid.authorName || vid.channelName || 'Kanal',
          handle: sanitizeHandle(vid.authorName || vid.channelName || 'kanal'),
          bio: '',
          avatarUrl: vid.authorAvatarUrl || '',
          followersCount: Math.max(0, localFollowsOverlay[vid.authorId] || 0),
          followingCount: 0,
          postsCount: 0,
        };
      }
      const story = allStories.find((s) => s.authorId === viewedProfileUid);
      if (story) {
        return {
          uid: story.authorId,
          displayName: story.authorName || 'Kanal',
          handle: sanitizeHandle(story.authorName || 'kanal'),
          bio: '',
          avatarUrl: story.authorAvatarUrl || '',
          followersCount: Math.max(0, localFollowsOverlay[story.authorId] || 0),
          followingCount: 0,
          postsCount: 0,
        };
      }
      // Never fall back to currentProfile when a specific other user was clicked
      return {
        uid: viewedProfileUid,
        displayName: 'İstifadəçi',
        handle: sanitizeHandle(viewedProfileUid.slice(0, 12)),
        bio: '',
        avatarUrl: '',
        followersCount: Math.max(0, localFollowsOverlay[viewedProfileUid] || 0),
        followingCount: 0,
        postsCount: 0,
      };
    }

    return currentProfile || null;
  }, [
    selectedChannelId,
    viewedProfileUid,
    allChannels,
    allProfiles,
    allVideos,
    allStories,
    currentProfile,
    localFollowsOverlay,
  ]);

  const activeChannel = useMemo<ChannelItem | null>(() => {
    if (selectedChannelId) {
      const found = allChannels.find((c) => c.id === selectedChannelId);
      if (found) return found;
      const vid = allVideos.find((v) => v.channelId === selectedChannelId);
      if (vid) {
        return {
          id: selectedChannelId,
          ownerId: vid.authorId,
          ownerName: vid.authorName,
          ownerAvatarUrl: vid.authorAvatarUrl,
          name: vid.channelName || vid.authorName,
          handle: sanitizeHandle(vid.channelName || vid.authorName || 'kanal'),
          description: '',
          bannerUrl: '',
          avatarUrl: vid.authorAvatarUrl,
          subscribersCount: Math.max(0, localSubsOverlay[selectedChannelId] || 0),
          videosCount: allVideos.filter((v) => v.channelId === selectedChannelId).length,
          createdAt: vid.createdAt,
          updatedAt: vid.updatedAt,
        };
      }
    }
    if (viewedProfile) {
      const found = allChannels.find((c) => c.ownerId === viewedProfile.uid);
      if (found) return found;
      const fallbackId = `ch_${viewedProfile.uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16)}`;
      return {
        id: fallbackId,
        ownerId: viewedProfile.uid,
        ownerName: viewedProfile.displayName,
        ownerAvatarUrl: viewedProfile.avatarUrl,
        name: viewedProfile.displayName,
        handle: viewedProfile.handle,
        description: viewedProfile.bio || '',
        bannerUrl: '',
        avatarUrl: viewedProfile.avatarUrl,
        subscribersCount: Math.max(
          0,
          (viewedProfile.followersCount || 0) + (localSubsOverlay[fallbackId] || 0)
        ),
        videosCount: allVideos.filter((v) => v.authorId === viewedProfile.uid).length,
        createdAt: viewedProfile.createdAt || Date.now(),
        updatedAt: Date.now(),
      };
    }
    return null;
  }, [selectedChannelId, viewedProfile, allChannels, allVideos, localSubsOverlay]);

  useEffect(() => {
    const targets = [uid, viewedProfile?.uid].filter((v): v is string => Boolean(v));
    for (const targetUid of targets) {
      if (profileSettingsByUid[targetUid] || fetchedSettingsRef.current.has(targetUid)) continue;
      fetchedSettingsRef.current.add(targetUid);
      fetchProfileSettings(targetUid)
        .then((settings) => {
          setProfileSettingsByUid((prev) => ({ ...prev, [targetUid]: settings }));
        })
        .catch(() => {
          // default used; keep marked fetched to prevent retry loops
        });
    }
  }, [uid, viewedProfile?.uid, profileSettingsByUid]);

  const countryByUid = useMemo(() => {
    const map: Record<string, string> = {};
    for (const [k, s] of Object.entries(profileSettingsByUid)) {
      if (s?.country) map[k] = s.country;
    }
    return map;
  }, [profileSettingsByUid]);

  const followerCountByUid = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of allProfiles) {
      map[p.uid] = Math.max(map[p.uid] || 0, p.followersCount || 0);
    }
    for (const c of allChannels) {
      if (c.ownerId) {
        map[c.ownerId] = Math.max(map[c.ownerId] || 0, c.subscribersCount || 0);
      }
    }
    return map;
  }, [allProfiles, allChannels]);

  const hideTopBar =
    activeView === 'shorts' ||
    activeView === 'settings' ||
    activeView === 'messages' ||
    activeView === 'uveysai';

  const hideBottomNav =
    activeView === 'shorts' ||
    activeView === 'settings' ||
    activeView === 'messages' ||
    activeView === 'uveysai';

  return (
    <div className="min-h-screen bg-[#0a0e17] text-[#f5f7fb] flex flex-col">
      {!hideTopBar && (
        <TopBar
          currentProfile={currentProfile}
          unreadCount={unreadNotificationsCount}
          onOpenProfile={() => {
            setPlayingVideoId(null);
            setSelectedChannelId(null);
            setViewedProfileUid(null);
            setActiveView('profile');
          }}
          onOpenNotifications={() => {
            setPlayingVideoId(null);
            setActiveView('notifications');
          }}
          onGoHome={() => {
            setPlayingVideoId(null);
            setActiveView('home');
          }}
        />
      )}

      <main className="flex-1">
        {activeView === 'home' && (
          <HomeView
            videos={allVideos}
            lang={lang}
            subscribedIds={subscribedIds}
            countryByUid={countryByUid}
            followerCountByUid={followerCountByUid}
            onOpenSearch={() => setShowSearchOverlay(true)}
            onOpenExplore={() => {
              setExploreTab('trend');
              setActiveView('explore');
            }}
            onPlayVideo={handlePlayVideo}
            onOpenShorts={(shortId) => {
              setSoundVideoSeed(null);
              setInitialShortId(shortId || null);
              setActiveView('shorts');
            }}
            onOpenProfile={handleOpenProfile}
          />
        )}

        {activeView === 'explore' && (
          <ExploreHubView
            lang={lang}
            initialTab={exploreTab}
            currentUser={currentProfile}
            videos={allVideos}
            videoMetaById={videoMetaById}
            profiles={allProfiles}
            subscribedIds={subscribedIds}
            followingIds={followingIds}
            likedVideoIds={likedVideoIds}
            challenges={challenges}
            polls={polls}
            communities={communities}
            myPollVotes={myPollVotes}
            myChallengeVotes={myChallengeVotes}
            myCommunityRoles={myCommunityRoles}
            onUpdateChallenges={setChallenges}
            onUpdatePolls={setPolls}
            onUpdateCommunities={setCommunities}
            onUpdateMyPollVotes={setMyPollVotes}
            onUpdateMyChallengeVotes={setMyChallengeVotes}
            onUpdateMyCommunityRoles={setMyCommunityRoles}
            onPlayVideo={handlePlayVideo}
            onOpenShorts={(shortId) => {
              setSoundVideoSeed(null);
              setInitialShortId(shortId || null);
              setActiveView('shorts');
            }}
            onOpenProfile={handleOpenProfile}
            onRequireAuth={openAuth}
            onReportTarget={(payload) => {
              if (!currentProfile) {
                openAuth();
                return;
              }
              setReportTarget(payload);
            }}
            onNotify={showToast}
            onBack={() => setActiveView('home')}
          />
        )}

        {activeView === 'shorts' && (
          <ShortsView
            videos={allVideos}
            lang={lang}
            profiles={allProfiles}
            videoMetaById={videoMetaById}
            likedIds={likedVideoIds}
            savedVideoIds={savedVideoIds}
            followingIds={followingIds}
            currentUid={currentProfile?.uid || null}
            commentsByVideo={commentsByVideo}
            soundVideoSeed={soundVideoSeed}
            initialShortId={initialShortId}
            onClearInitialShort={() => setInitialShortId(null)}
            onClearSoundSeed={() => setSoundVideoSeed(null)}
            onLoadComments={loadComments}
            onToggleLike={handleToggleLikeVideo}
            onToggleSave={handleToggleSaveVideo}
            onToggleFollow={handleToggleFollow}
            onAddComment={handleAddComment}
            onPlayVideo={handlePlayVideo}
            onOpenProfile={handleOpenProfile}
            onOpenSearch={() => setShowSearchOverlay(true)}
            onReplyWithVideo={handleReplyWithVideo}
            onReportVideo={(video) => {
              if (!currentProfile) {
                openAuth();
                return;
              }
              setReportTarget({
                targetType: video.kind === 'short' ? 'short' : 'video',
                targetId: video.id,
                targetAuthorId: video.authorId,
                targetLabel: video.title,
              });
            }}
            isAdmin={isAdminPowerUser}
            onAdminAction={(target) => setAdminActionTarget(target)}
            onNotify={showToast}
            onBack={() => setActiveView('home')}
            onShootWithSound={() => {
              setSelectedChannelId(null);
              setViewedProfileUid(null);
              setAutoOpenUpload('short');
              setActiveView('profile');
            }}
          />
        )}

        {activeView === 'messages' && (
          <MessagesView
            lang={lang}
            currentUser={currentProfile}
            conversations={conversations}
            activeConversationId={activeConversationId}
            messages={messages}
            allProfiles={allProfiles}
            stories={allStories}
            seenStoryIds={seenStoryIds}
            videos={allVideos}
            countryByUid={countryByUid}
            followerCountByUid={followerCountByUid}
            onSignIn={openAuth}
            onSelectConversation={setActiveConversationId}
            onStartConversation={handleStartConversation}
            onSendMessage={handleSendMessage}
            onDeleteMessage={handleDeleteMessage}
            onMarkStorySeen={handleMarkStorySeen}
            onDeleteStory={handleDeleteStory}
            onPlayVideo={handlePlayVideo}
            onOpenProfile={handleOpenProfile}
            onBack={() => setActiveView('home')}
          />
        )}

        {(activeView === 'profile' || activeView === 'channels') && (
          <ChannelProfileView
            lang={lang}
            viewedProfile={viewedProfile}
            currentUser={currentProfile}
            allProfiles={allProfiles}
            channel={activeChannel}
            videos={allVideos}
            videoMetaById={videoMetaById}
            stories={allStories}
            seenStoryIds={seenStoryIds}
            isSubscribed={Boolean(activeChannel && subscribedIds.has(activeChannel.id))}
            profileSettings={
              viewedProfile ? profileSettingsByUid[viewedProfile.uid] : undefined
            }
            onSaveProfileSettings={handleSaveProfileSettings}
            onUpdateChannel={handleUpdateChannel}
            challenges={challenges}
            polls={polls}
            myCommunityRoles={myCommunityRoles}
            replySeedVideo={replySeedVideo}
            onClearReplySeed={() => setReplySeedVideo(null)}
            collabSeedProfile={collabSeedProfile}
            onClearCollabSeed={() => setCollabSeedProfile(null)}
            autoOpenUpload={autoOpenUpload}
            onClearAutoOpenUpload={() => setAutoOpenUpload(null)}
            onOpenSettings={() => {
              setSettingsInitialPage('main');
              setActiveView('settings');
            }}
            onOpenAuth={openAuth}
            onOpenProfile={handleOpenProfile}
            onToggleSubscribe={handleToggleSubscribe}
            onMessageUser={handleStartConversation}
            onPlayVideo={handlePlayVideo}
            onOpenShorts={(shortId) => {
              setSoundVideoSeed(null);
              setInitialShortId(shortId || null);
              setActiveView('shorts');
            }}
            onUpdateVideo={handleUpdateVideo}
            onDeleteVideo={handleDeleteVideo}
            onPublishVideo={handlePublishVideo}
            onCreateStory={handleCreateStory}
            onDeleteStory={handleDeleteStory}
            onMarkStorySeen={handleMarkStorySeen}
            onReportProfile={(target) => {
              if (!currentProfile) {
                openAuth();
                return;
              }
              setReportTarget({
                targetType: 'profile',
                targetId: target.uid,
                targetAuthorId: target.uid,
                targetLabel: `${target.displayName} (@${target.handle})`,
              });
            }}
            onReportTarget={(payload) => {
              if (!currentProfile) {
                openAuth();
                return;
              }
              setReportTarget(payload);
            }}
            isAdmin={isAdminPowerUser}
            onAdminAction={(target) => setAdminActionTarget(target)}
            onNotify={showToast}
          />
        )}

        {activeView === 'notifications' && (
          <NotificationsView
            lang={lang}
            isSignedIn={Boolean(currentProfile)}
            notifications={mergedNotifications}
            onSignIn={openAuth}
            onMarkRead={(item) => {
              if (item.id.startsWith('aw_') && currentProfile) {
                setAdminControl(markAdminWarningRead(item.id, currentProfile.uid));
                return;
              }
              updateDoc(doc(db, 'notifications', item.id), { read: true }).catch(() => {});
            }}
            onMarkAllRead={async () => {
              const unread = mergedNotifications.filter((n) => !n.read);
              if (unread.length === 0) return;
              const localUnread = unread.filter((n) => n.id.startsWith('aw_'));
              if (localUnread.length > 0 && currentProfile) {
                let nextState = adminControl;
                localUnread.forEach((n) => {
                  nextState = markAdminWarningRead(n.id, currentProfile.uid);
                });
                setAdminControl(nextState);
              }
              const remoteUnread = unread.filter((n) => !n.id.startsWith('aw_'));
              if (remoteUnread.length > 0) {
                const batch = writeBatch(db);
                remoteUnread.forEach((n) => batch.update(doc(db, 'notifications', n.id), { read: true }));
                await batch.commit().catch(() => {});
              }
            }}
            onDelete={(item) => {
              if (item.id.startsWith('aw_') && currentProfile) {
                setAdminControl(deleteAdminWarningForUser(item.id, currentProfile.uid));
                return;
              }
              deleteDoc(doc(db, 'notifications', item.id)).catch(() => {});
            }}
            onNavigate={(item) => {
              if (item.id.startsWith('aw_') && currentProfile) {
                setAdminControl(markAdminWarningRead(item.id, currentProfile.uid));
                setActiveView(item.targetRoute || 'home');
                return;
              }
              updateDoc(doc(db, 'notifications', item.id), { read: true }).catch(() => {});
              setActiveView(item.targetRoute || 'home');
            }}
          />
        )}

        {activeView === 'settings' && (
          <SettingsView
            lang={lang}
            isDark={isDark}
            currentUser={currentProfile}
            channelName={
              currentProfile
                ? allChannels.find((c) => c.ownerId === currentProfile.uid)?.name ||
                  currentProfile.displayName
                : undefined
            }
            channelCreatedAt={
              currentProfile
                ? allChannels.find((c) => c.ownerId === currentProfile.uid)?.createdAt
                : undefined
            }
            fallbackEmail={auth.currentUser?.email || recoveryUserEmail}
            initialPage={settingsInitialPage}
            securityAuditContext={{
              currentUserEmail: auth.currentUser?.email || recoveryUserEmail || null,
              myAdminRole,
              blockedUsersCount: blockedUserIds.size,
              rulesDeployed: true,
              videosCount: allVideos.length,
              storiesCount: allStories.length,
              profilesCount: allProfiles.length,
              channelsCount: allChannels.length,
              violations: uveysViolations,
              diagnostics: uveysDiagnostics,
              bannedAccounts,
              moderationLogs,
              externalMediaUrls: [
                ...allVideos.flatMap((v) => [v.mediaUrl, v.thumbnailUrl]),
                ...allStories.map((st) => st.mediaUrl),
                ...allChannels.flatMap((c) => [c.avatarUrl, c.bannerUrl]),
              ].filter((u): u is string => Boolean(u && /^https?:/i.test(u))),
            }}
            adminData={{
              videos: allVideos,
              profiles: allProfiles,
              channels: allChannels,
              warnings: adminControl.warnings,
              onDeleteVideo: async (video, reason) => {
                setAdminControl(markVideoDeletedByAdmin(video.id));
                setDbVideos((prev) => prev.filter((v) => v.id !== video.id));
                if (playingVideoId === video.id) {
                  setPlayingVideoId(null);
                  setOfflinePlayingVideo(null);
                }
                if (currentProfile && auth.currentUser?.emailVerified) {
                  await adminDeleteAnyVideo({
                    videoId: video.id,
                    title: video.title,
                    actorId: currentProfile.uid,
                    actorEmail: auth.currentUser.email,
                    reason,
                  }).catch(() => {});
                }
                addModLog('CONTENT_DELETED', video.title, reason, 'warning');
              },
              onDeleteAccount: async (target) => {
                setAdminControl(markAccountDeletedByAdmin(target.uid, target.channelId));
                setDbVideos((prev) => prev.filter((v) => v.authorId !== target.uid));
                setSelectedChannelId((prev) => (prev === target.channelId ? null : prev));
                if (currentProfile && auth.currentUser?.emailVerified && target.channelId) {
                  await adminDeleteChannel({
                    channelId: target.channelId,
                    channelName: target.displayName,
                    actorId: currentProfile.uid,
                    actorEmail: auth.currentUser.email,
                    reason: target.reason,
                  }).catch(() => {});
                }
                addModLog('ACCOUNT_DELETED', target.displayName, target.reason, 'severe');
              },
              onSendWarning: async (params) => {
                setAdminControl(
                  addAdminWarningRecord({
                    recipientId: params.recipientId,
                    recipientLabel: params.recipientLabel,
                    targetType: params.targetType,
                    targetId: params.targetId,
                    message: params.message,
                    actorName: currentProfile?.displayName || 'Admin',
                  })
                );
                if (
                  currentProfile &&
                  auth.currentUser?.emailVerified &&
                  params.recipientId !== '*'
                ) {
                  await sendAdminWarning({
                    actorId: currentProfile.uid,
                    actorName: currentProfile.displayName || 'Admin',
                    actorAvatarUrl: currentProfile.avatarUrl || '',
                    actorEmail: auth.currentUser.email,
                    recipientId: params.recipientId,
                    targetType: params.targetType === 'video' ? 'video' : params.targetType === 'short' ? 'short' : 'channel',
                    targetId: params.targetId,
                    targetLabel: params.recipientLabel,
                    reason: params.message,
                  }).catch(() => {});
                }
              },
            }}
            onChangeLang={(next) => {
              setLang(next);
              showToast(
                LANGUAGE_OPTIONS.find((l) => l.code === next)?.nativeName || next.toUpperCase()
              );
            }}
            onToggleTheme={() => setIsDark((prev) => !prev)}
            onOpenProfile={() => {
              setSelectedChannelId(null);
              setViewedProfileUid(null);
              setActiveView('profile');
            }}
            onOpenAuth={openAuth}
            onPlayOfflineVideo={(vid) => {
              setOfflinePlayingVideo(vid);
            }}
            onNotify={showToast}
            onSignOut={async () => {
              clearRecoverySessionToken();
              setRecoveryUserEmail(null);
              setMyAdminRole(null);
              setCurrentProfile(null);
              await signOut(auth).catch(() => {});
              setActiveView('home');
              setShowAuthScreens(true);
            }}
            onBack={() => {
              if (returnToAuthAfterLang) {
                setReturnToAuthAfterLang(false);
                setShowAuthScreens(true);
                setActiveView('home');
              } else {
                setActiveView('profile');
              }
            }}
          />
        )}
        {activeView === 'uveysai' && (
          <UveysAIView
            currentUser={currentProfile}
            videos={allVideos}
            stories={allStories}
            channels={allChannels}
            profiles={allProfiles}
            commentsByVideo={commentsByVideo}
            diagnostics={uveysDiagnostics}
            violations={uveysViolations}
            bannedAccounts={bannedAccounts}
            moderationLogs={moderationLogs}
            lang={lang}
            isDark={isDark}
            isPro={proState.isPro}
            proCurrency={proState.currency}
            scheduledMessages={scheduledMessages}
            onChangeProCurrency={(currency: ProCurrency) =>
              setProState((prev) => ({ ...prev, currency }))
            }
            onActivatePro={() => {
              setProState((prev) => ({ ...prev, isPro: true, activatedAtMs: Date.now() }));
              showToast('UveysAI Pro aktiv edildi (Test)');
            }}
            onDeactivatePro={() => {
              setProState((prev) => ({ ...prev, isPro: false }));
              showToast('UveysAI Pro söndürüldü');
            }}
            onScheduleMessage={handleScheduleMessage}
            onDeleteScheduled={(id) => {
              failedScheduledRef.current.delete(id);
              setScheduledMessages((prev) => prev.filter((m) => m.id !== id));
              showToast('Planlı mesaj silindi');
            }}
            onSendScheduledNow={handleSendScheduledNow}
            onOpenScheduledConversation={handleOpenScheduledConversation}
            onRequireAuth={openAuth}
            onRunScan={handleRunUveysScan}
            onFixIssue={handleFixIssue}
            onFixAllIssues={handleFixAllIssues}
            onBanAndPurgeViolation={handleBanAndPurgeViolation}
            onUnbanAccount={handleUnbanAccount}
            onClearLogs={() => setModerationLogs([])}
            onNotify={showToast}
            onBack={() => setActiveView('home')}
          />
        )}
      </main>

      {!hideBottomNav && (
        <BottomNav
          activeView={activeView}
          lang={lang}
          unreadMessagesCount={unreadMessagesCount}
          uveysAlertCount={uveysDiagnostics.length}
          onSelect={handleSelectNav}
          onOpenCreate={() => setShowCreateSheet(true)}
        />
      )}

      {/* Full-screen Video Watch Player (supports online + offline downloaded videos) */}
      {(playingVideo || offlinePlayingVideo) && (() => {
        const activeWatchVideo = playingVideo || offlinePlayingVideo!;
        return (
          <LongVideoPlayer
            video={activeWatchVideo}
            lang={lang}
            channel={allChannels.find((c) => c.id === activeWatchVideo.channelId) || null}
            relatedVideos={allVideos.filter(
              (v) => v.id !== activeWatchVideo.id && v.kind === 'long'
            )}
            comments={commentsByVideo[activeWatchVideo.id] || []}
            videoMeta={videoMetaById[activeWatchVideo.id] || null}
            originalVideo={
              videoMetaById[activeWatchVideo.id]?.replyToVideoId
                ? allVideos.find((v) => v.id === videoMetaById[activeWatchVideo.id]?.replyToVideoId) || null
                : null
            }
            isLiked={likedVideoIds.has(activeWatchVideo.id)}
            isSaved={savedVideoIds.includes(activeWatchVideo.id)}
            isSubscribed={subscribedIds.has(
              activeWatchVideo.channelId ||
                `ch_${activeWatchVideo.authorId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16)}`
            )}
            currentUid={currentProfile?.uid || null}
            isAdmin={isAdminPowerUser}
            onAdminAction={(target) => setAdminActionTarget(target)}
            onClose={() => {
              setPlayingVideoId(null);
              setOfflinePlayingVideo(null);
            }}
            onSelectVideo={(vid) => {
              setOfflinePlayingVideo(null);
              handlePlayVideo(vid);
            }}
            onToggleLike={handleToggleLikeVideo}
            onToggleSave={handleToggleSaveVideo}
            onToggleSubscribe={handleToggleSubscribe}
            onUseSound={(video) => {
              setPlayingVideoId(null);
              setOfflinePlayingVideo(null);
              setSoundVideoSeed(video);
              setActiveView('shorts');
            }}
            onReplyWithVideo={handleReplyWithVideo}
            onStartCollab={handleStartCollab}
            onAcceptCollab={handleAcceptCollab}
            onAddComment={handleAddComment}
            onDeleteComment={handleDeleteComment}
            onOpenProfile={handleOpenProfile}
            onOpenChannel={handleOpenChannel}
            onNotify={showToast}
          />
        );
      })()}

      {appLocked && <AppLockScreen onUnlock={() => setAppLocked(false)} />}
      {!appLocked && showLockSetupPrompt && (
        <AppLockSetupPrompt
          onDone={(enabled) => {
            setShowLockSetupPrompt(false);
            if (enabled) {
              showToast('Proqram şifrəsi aktiv edildi. Növbəti girişdə soruşacaq.');
            }
          }}
        />
      )}

      {/* Global Search Overlay */}
      <SearchOverlay
        open={showSearchOverlay}
        lang={lang}
        videos={allVideos}
        videoMetaById={videoMetaById}
        onOpenExplore={() => {
          setShowSearchOverlay(false);
          setExploreTab('trend');
          setActiveView('explore');
        }}
        onClose={() => setShowSearchOverlay(false)}
        onSelectVideo={(video) => {
          setShowSearchOverlay(false);
          if (video.kind === 'short') {
            setSoundVideoSeed(null);
            setInitialShortId(video.id);
            setActiveView('shorts');
          } else {
            handlePlayVideo(video);
          }
        }}
      />

      {/* Global Create Sheet (+ button) */}
      <CreateSheet
        open={showCreateSheet}
        lang={lang}
        onClose={() => setShowCreateSheet(false)}
        onOpenExploreTab={(tTab) => {
          setShowCreateSheet(false);
          setExploreTab(tTab);
          setActiveView('explore');
        }}
        onUploadVideo={() => {
          if (!currentProfile) {
            openAuth();
            return;
          }
          setSelectedChannelId(null);
          setViewedProfileUid(null);
          setAutoOpenUpload('long');
          setActiveView('profile');
        }}
        onCreateShort={() => {
          if (!currentProfile) {
            openAuth();
            return;
          }
          setSelectedChannelId(null);
          setViewedProfileUid(null);
          setAutoOpenUpload('short');
          setActiveView('profile');
        }}
        onPickSound={() => {
          const seed = allVideos.find((v) => v.kind === 'short') || allVideos[0] || null;
          if (seed) {
            setSoundVideoSeed(seed);
            setActiveView('shorts');
          }
        }}
      />

      {/* Auth Flow Screens (Xoş gəldin / Daxil ol / Hesab yarat / Şifrəni bərpa et) */}
      {showAuthScreens && (
        <AuthScreens
          lang={lang}
          onOpenLanguage={() => {
            setShowAuthScreens(false);
            setReturnToAuthAfterLang(true);
            setSettingsInitialPage('language');
            setActiveView('settings');
          }}
          onSuccess={() => {
            setShowAuthScreens(false);
            setReturnToAuthAfterLang(false);
            showToast('Xoş gəldin!');
          }}
          onRecoverySuccess={(session: RecoverySessionInfo) => {
            const isUmailSession =
              session.token.startsWith('uml.') || session.token.startsWith('umlloc.');
            const isLocalOnlyToken = session.token.startsWith('umlloc.');
            setRecoveryUserEmail(session.account.email || null);
            setMyAdminRole(
              !isLocalOnlyToken && isPrimaryAdminEmail(session.account.email) ? 'super_admin' : null
            );
            setCurrentProfile({
              uid: session.account.uid,
              displayName: session.account.displayName,
              handle: session.account.handle,
              bio: '',
              avatarUrl: session.account.avatarUrl,
              followersCount: 0,
              followingCount: 0,
              postsCount: 0,
              createdAt: session.account.joinedAtMs,
            });
            setShowAuthScreens(false);
            setReturnToAuthAfterLang(false);
            if (isUmailSession) {
              setActiveView('home');
              showToast(`Umail ilə daxil oldunuz: ${session.account.email}`);
            } else {
              setSettingsInitialPage('accountAbout');
              setActiveView('settings');
              showToast('Bərpa kodu ilə daxil oldunuz');
            }
          }}
          onClose={() => setShowAuthScreens(false)}
        />
      )}

      {/* UveysAI Zero-Tolerance Account Ban / Deletion Notice */}
      {banNotice && (
        <div className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#131823] border border-rose-500/40 p-5 space-y-3 shadow-2xl">
            <h2 className="font-display text-lg font-bold text-rose-400">{banNotice.title}</h2>
            <p className="text-xs text-[#dbe4f0] leading-relaxed">{banNotice.reason}</p>
            {banNotice.matchedTerms.length > 0 && (
              <p className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg px-3 py-2">
                Aşkarlanan qayda pozuntusu: {banNotice.matchedTerms.join(', ')}
              </p>
            )}
            <p className="text-xs text-[#8b95a7] leading-relaxed">
              ismutfagat-da porno və pornoya oxşar məzmun qəti qadağandır. Hesab bloklandı və{' '}
              {banNotice.deletedCount} məzmun silindi.
            </p>
            <button
              onClick={() => setBanNotice(null)}
              className="w-full h-10 rounded-xl bg-rose-600 hover:bg-rose-500 text-white keep-white text-sm font-semibold cursor-pointer"
            >
              Bağla
            </button>
          </div>
        </div>
      )}

      {/* Global Real Report & Block Modal */}
      {reportTarget && (
        <ReportBlockModal
          open={Boolean(reportTarget)}
          targetType={reportTarget.targetType}
          targetId={reportTarget.targetId}
          targetAuthorId={reportTarget.targetAuthorId}
          targetLabel={reportTarget.targetLabel}
          canBlock={Boolean(
            currentProfile &&
              reportTarget.targetAuthorId &&
              reportTarget.targetAuthorId !== currentProfile.uid
          )}
          isBlocked={Boolean(
            reportTarget.targetAuthorId && blockedUserIds.has(reportTarget.targetAuthorId)
          )}
          onSubmitReport={async (payload: {
            targetType: ReportTargetType;
            targetId: string;
            targetAuthorId?: string;
            targetLabel: string;
            reason: ReportReason;
            details: string;
          }) => {
            if (!currentProfile) {
              openAuth();
              return;
            }
            const repRate = checkActionRateLimit(`rep_${currentProfile.uid}`, 10, 60 * 60_000);
            if (!repRate.allowed) {
              throw new Error(`Şikayət limiti: ${repRate.retryAfterSec} san gözləyin.`);
            }
            await submitReport({
              reporterId: currentProfile.uid,
              reporterName: currentProfile.displayName,
              ...payload,
            });
            showToast('Şikayət moderasiyaya göndərildi.');
          }}
          onToggleBlock={
            currentProfile && reportTarget.targetAuthorId
              ? async () => {
                  const targetUid = reportTarget.targetAuthorId!;
                  if (blockedUserIds.has(targetUid)) {
                    await unblockUserInDb(currentProfile.uid, targetUid);
                    setBlockedUserIds((prev) => {
                      const next = new Set(prev);
                      next.delete(targetUid);
                      return next;
                    });
                    showToast('İstifadəçi blokdan çıxarıldı.');
                  } else {
                    await blockUserInDb({
                      blockerId: currentProfile.uid,
                      blockedId: targetUid,
                      blockedName: reportTarget.targetLabel,
                    });
                    setBlockedUserIds((prev) => {
                      const next = new Set(prev);
                      next.add(targetUid);
                      return next;
                    });
                    showToast('İstifadəçi bloklandı.');
                  }
                }
              : undefined
          }
          onClose={() => setReportTarget(null)}
        />
      )}

      {/* Admin Moderation Confirmation Modal (suleymanovuveys@umail.com) */}
      <AdminActionModal
        target={adminActionTarget}
        onClose={() => setAdminActionTarget(null)}
        onConfirm={async (target, reason) => {
          if (!currentProfile || !isAdminPowerUser) {
            throw new Error('Bu əməliyyat üçün admin icazəsi lazımdır.');
          }
          if (target.mode === 'warn') {
            if (!target.recipientId) {
              throw new Error('İstifadəçi hesabı tapılmadı.');
            }
            setAdminControl(
              addAdminWarningRecord({
                recipientId: target.recipientId,
                recipientLabel: target.targetLabel,
                targetType: target.targetType,
                targetId: target.targetId,
                message: reason,
                actorName: currentProfile.displayName || 'Admin',
              })
            );
            if (auth.currentUser?.emailVerified) {
              await sendAdminWarning({
                actorId: currentProfile.uid,
                actorName: currentProfile.displayName || 'Admin',
                actorAvatarUrl: currentProfile.avatarUrl || '',
                actorEmail: auth.currentUser.email,
                recipientId: target.recipientId,
                targetType: target.targetType,
                targetId: target.targetId,
                targetLabel: target.targetLabel,
                reason,
              }).catch(() => {});
            }
            showToast('Xəbərdarlıq istifadəçiyə göndərildi.');
            return;
          }
          if (target.targetType === 'channel') {
            setAdminControl(markAccountDeletedByAdmin(target.recipientId || '', target.targetId));
            if (auth.currentUser?.emailVerified) {
              await adminDeleteChannel({
                channelId: target.targetId,
                channelName: target.targetLabel,
                actorId: currentProfile.uid,
                actorEmail: auth.currentUser.email,
                reason,
              }).catch(() => {});
            }
            setSelectedChannelId((prev) => (prev === target.targetId ? null : prev));
            showToast('Kanal admin tərəfindən silindi.');
            if (activeView === 'channels' || activeView === 'profile') {
              setActiveView('home');
            }
          } else {
            setAdminControl(markVideoDeletedByAdmin(target.targetId));
            setDbVideos((prev) => prev.filter((v) => v.id !== target.targetId));
            if (auth.currentUser?.emailVerified) {
              await adminDeleteAnyVideo({
                videoId: target.targetId,
                title: target.targetLabel,
                actorId: currentProfile.uid,
                actorEmail: auth.currentUser.email,
                reason,
              }).catch(() => {});
            }
            if (playingVideoId === target.targetId) {
              setPlayingVideoId(null);
              setOfflinePlayingVideo(null);
            }
            showToast('Video admin tərəfindən silindi.');
          }
        }}
      />

      {/* Subtle Toast */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-full bg-[#151c2b]/95 border border-white/15 text-xs font-medium text-white keep-white shadow-lg backdrop-blur-md">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QaimZekiApp />
    </ErrorBoundary>
  );
}
