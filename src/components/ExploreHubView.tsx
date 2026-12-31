import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Check,
  Crown,
  Flag,
  Flame,
  Hash,
  Lock,
  Play,
  Plus,
  Search,
  Send,
  Shield,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type {
  ChallengeEntry,
  ChallengeItem,
  CommunityItem,
  CommunityMember,
  CommunityMemberRole,
  CommunityPost,
  CommunityVisibility,
  PollItem,
  PublicProfile,
  VideoItem,
  VideoMeta,
} from '../types';
import { type AppLang, t } from '../lib/i18n';
import { formatCompactCount, formatDuration, formatRelativeTime } from '../lib/mediaUtils';
import { moderateContent } from '../lib/uveysAiEngine';
import {
  checkActionRateLimit,
  checkFakeOrSpamContent,
  type ReportTargetType,
} from '../lib/securityService';
import {
  closeChallengeAndPickWinner,
  closePoll,
  createChallenge,
  createCommunity,
  createCommunityPost,
  createPoll,
  deleteCommunityPost,
  deletePoll,
  fetchChallengeEntries,
  fetchCommunityMembers,
  fetchCommunityPosts,
  getCurrentWeekKey,
  joinCommunity,
  leaveCommunity,
  rankExploreVideos,
  searchVideosWithTranscript,
  setCommunityMemberRole,
  submitChallengeEntry,
  toggleChallengeVote,
  voteInPoll,
} from '../lib/socialHubService';
import { Avatar } from './Avatar';
import { getSceneVariant } from './HomeView';
import { SceneArtwork } from './SceneArtwork';

interface ExploreHubViewProps {
  lang: AppLang;
  initialTab?: 'trend' | 'challenges' | 'polls' | 'communities';
  currentUser: PublicProfile | null;
  videos: VideoItem[];
  videoMetaById: Record<string, VideoMeta>;
  profiles: PublicProfile[];
  subscribedIds: Set<string>;
  followingIds: Set<string>;
  likedVideoIds: Set<string>;
  challenges: ChallengeItem[];
  polls: PollItem[];
  communities: CommunityItem[];
  myPollVotes: Record<string, number>;
  myChallengeVotes: Set<string>;
  myCommunityRoles: Record<string, CommunityMemberRole>;
  onUpdateChallenges: React.Dispatch<React.SetStateAction<ChallengeItem[]>>;
  onUpdatePolls: React.Dispatch<React.SetStateAction<PollItem[]>>;
  onUpdateCommunities: React.Dispatch<React.SetStateAction<CommunityItem[]>>;
  onUpdateMyPollVotes: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  onUpdateMyChallengeVotes: React.Dispatch<React.SetStateAction<Set<string>>>;
  onUpdateMyCommunityRoles: React.Dispatch<React.SetStateAction<Record<string, CommunityMemberRole>>>;
  onPlayVideo: (video: VideoItem) => void;
  onOpenShorts: (shortId?: string) => void;
  onOpenProfile: (uid: string) => void;
  onRequireAuth: () => void;
  onReportTarget: (payload: {
    targetType: ReportTargetType;
    targetId: string;
    targetAuthorId?: string;
    targetLabel: string;
  }) => void;
  onNotify: (msg: string) => void;
  onBack: () => void;
}

export const ExploreHubView: React.FC<ExploreHubViewProps> = ({
  lang,
  initialTab = 'trend',
  currentUser,
  videos,
  videoMetaById,
  profiles,
  subscribedIds,
  followingIds,
  likedVideoIds,
  challenges,
  polls,
  communities,
  myPollVotes,
  myChallengeVotes,
  myCommunityRoles,
  onUpdateChallenges,
  onUpdatePolls,
  onUpdateCommunities,
  onUpdateMyPollVotes,
  onUpdateMyChallengeVotes,
  onUpdateMyCommunityRoles,
  onPlayVideo,
  onOpenShorts,
  onOpenProfile,
  onRequireAuth,
  onReportTarget,
  onNotify,
  onBack,
}) => {
  const s = t(lang);
  const [tab, setTab] = useState<'trend' | 'challenges' | 'polls' | 'communities'>(initialTab);
  const [query, setQuery] = useState('');

  // Challenge detail state
  const [selectedChallenge, setSelectedChallenge] = useState<ChallengeItem | null>(null);
  const [challengeEntries, setChallengeEntries] = useState<ChallengeEntry[]>([]);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [showCreateChallenge, setShowCreateChallenge] = useState(false);
  const [chgTitle, setChgTitle] = useState('');
  const [chgDesc, setChgDesc] = useState('');
  const [chgTag, setChgTag] = useState('#');
  const [selectedJoinVideoId, setSelectedJoinVideoId] = useState('');

  // Poll create state
  const [showCreatePoll, setShowCreatePoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);

  // Community detail & create state
  const [selectedCommunity, setSelectedCommunity] = useState<CommunityItem | null>(null);
  const [communityPosts, setCommunityPosts] = useState<CommunityPost[]>([]);
  const [communityMembers, setCommunityMembers] = useState<CommunityMember[]>([]);
  const [communityPostText, setCommunityPostText] = useState('');
  const [loadingCommunity, setLoadingCommunity] = useState(false);
  const [showCreateCommunity, setShowCreateCommunity] = useState(false);
  const [comName, setComName] = useState('');
  const [comDesc, setComDesc] = useState('');
  const [comCategory, setComCategory] = useState('Texnologiya');
  const [comVisibility, setComVisibility] = useState<CommunityVisibility>('public');

  const [busy, setBusy] = useState(false);

  const qLower = query.trim().toLowerCase();

  const rankedVideos = useMemo(
    () => rankExploreVideos(videos, subscribedIds, followingIds, likedVideoIds),
    [videos, subscribedIds, followingIds, likedVideoIds]
  );

  const searchVideoHits = useMemo(() => {
    if (!qLower) {
      return rankedVideos.map((v) => ({ video: v, matchedInTranscript: false, matchedHashtag: undefined }));
    }
    return searchVideosWithTranscript(rankedVideos, videoMetaById, qLower);
  }, [rankedVideos, videoMetaById, qLower]);

  const popularCreators = useMemo(
    () =>
      [...profiles]
        .filter((p) => !qLower || p.displayName.toLowerCase().includes(qLower) || p.handle.toLowerCase().includes(qLower))
        .sort((a, b) => b.followersCount - a.followersCount)
        .slice(0, 8),
    [profiles, qLower]
  );

  const filteredChallenges = useMemo(
    () =>
      challenges.filter(
        (c) =>
          !qLower ||
          c.title.toLowerCase().includes(qLower) ||
          c.hashtag.toLowerCase().includes(qLower) ||
          c.description.toLowerCase().includes(qLower)
      ),
    [challenges, qLower]
  );

  const filteredPolls = useMemo(
    () =>
      polls.filter(
        (p) =>
          !qLower ||
          p.question.toLowerCase().includes(qLower) ||
          p.options.some((o) => o.toLowerCase().includes(qLower))
      ),
    [polls, qLower]
  );

  const filteredCommunities = useMemo(
    () =>
      communities.filter(
        (c) =>
          !qLower ||
          c.name.toLowerCase().includes(qLower) ||
          c.category.toLowerCase().includes(qLower) ||
          c.description.toLowerCase().includes(qLower)
      ),
    [communities, qLower]
  );

  const myRealVideos = useMemo(
    () => (currentUser ? videos.filter((v) => v.authorId === currentUser.uid && !v.isShowcase) : []),
    [videos, currentUser]
  );

  useEffect(() => {
    if (!selectedChallenge) return;
    setLoadingEntries(true);
    fetchChallengeEntries(selectedChallenge.id)
      .then(setChallengeEntries)
      .catch(() => setChallengeEntries([]))
      .finally(() => setLoadingEntries(false));
  }, [selectedChallenge?.id]);

  useEffect(() => {
    if (!selectedCommunity) return;
    setLoadingCommunity(true);
    const canViewPosts =
      selectedCommunity.visibility === 'public' || Boolean(myCommunityRoles[selectedCommunity.id]);
    Promise.all([
      canViewPosts ? fetchCommunityPosts(selectedCommunity.id).catch(() => []) : Promise.resolve([]),
      currentUser ? fetchCommunityMembers(selectedCommunity.id).catch(() => []) : Promise.resolve([]),
    ])
      .then(([postsRes, memRes]) => {
        setCommunityPosts(postsRes);
        setCommunityMembers(memRes);
      })
      .finally(() => setLoadingCommunity(false));
  }, [selectedCommunity?.id, currentUser?.uid, myCommunityRoles]);

  const openVideo = (v: VideoItem) => {
    if (v.kind === 'short') onOpenShorts(v.id);
    else onPlayVideo(v);
  };

  const handleCreateChallengeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const mod = moderateContent([chgTitle, chgDesc, chgTag]);
    if (!mod.allowed) {
      onNotify(mod.reason || 'Qaydalara zidd məzmun bloklandı.');
      return;
    }
    const spam = checkFakeOrSpamContent([chgTitle, chgDesc]);
    if (spam.suspicious) {
      onNotify(spam.reason || 'Spam şübhəsi.');
      return;
    }
    const rate = checkActionRateLimit(`chg_${currentUser.uid}`, 5, 3600_000);
    if (!rate.allowed) {
      onNotify(`Limit: ${rate.retryAfterSec} san gözləyin.`);
      return;
    }
    setBusy(true);
    try {
      const created = await createChallenge({
        creator: currentUser,
        title: chgTitle,
        description: chgDesc,
        hashtag: chgTag,
      });
      onUpdateChallenges((prev) => [created, ...prev]);
      setChgTitle('');
      setChgDesc('');
      setChgTag('#');
      setShowCreateChallenge(false);
      onNotify('Challenge yaradıldı!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Challenge yaradılmadı.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinChallenge = async () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!selectedChallenge || !selectedJoinVideoId) return;
    const vid = myRealVideos.find((v) => v.id === selectedJoinVideoId);
    if (!vid) return;
    setBusy(true);
    try {
      const entry = await submitChallengeEntry({
        challengeId: selectedChallenge.id,
        video: vid,
        author: currentUser,
      });
      setChallengeEntries((prev) => [entry, ...prev]);
      setSelectedJoinVideoId('');
      onUpdateChallenges((prev) =>
        prev.map((c) => (c.id === selectedChallenge.id ? { ...c, entriesCount: c.entriesCount + 1 } : c))
      );
      setSelectedChallenge((prev) => (prev ? { ...prev, entriesCount: prev.entriesCount + 1 } : prev));
      onNotify('Videonuz challenge-ə əlavə edildi!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Əlavə etmək alınmadı.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleEntryVote = async (entry: ChallengeEntry) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const already = myChallengeVotes.has(entry.id);
    try {
      const nowVoted = await toggleChallengeVote({
        entryId: entry.id,
        userId: currentUser.uid,
        alreadyVoted: already,
      });
      onUpdateMyChallengeVotes((prev) => {
        const next = new Set(prev);
        if (nowVoted) next.add(entry.id);
        else next.delete(entry.id);
        return next;
      });
      setChallengeEntries((prev) =>
        prev
          .map((e) =>
            e.id === entry.id ? { ...e, votesCount: Math.max(0, e.votesCount + (nowVoted ? 1 : -1)) } : e
          )
          .sort((a, b) => b.votesCount - a.votesCount)
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Səs qeydə alınmadı.');
    }
  };

  const handleCloseChallenge = async () => {
    if (!currentUser || !selectedChallenge) return;
    const winner = challengeEntries.length > 0 ? challengeEntries[0] : null;
    try {
      await closeChallengeAndPickWinner({
        challengeId: selectedChallenge.id,
        winnerEntry: winner,
      });
      onUpdateChallenges((prev) =>
        prev.map((c) =>
          c.id === selectedChallenge.id
            ? {
                ...c,
                status: 'closed',
                winnerEntryId: winner?.id || '',
                winnerAuthorName: winner?.authorName || '',
              }
            : c
        )
      );
      setSelectedChallenge((prev) =>
        prev
          ? {
              ...prev,
              status: 'closed',
              winnerEntryId: winner?.id || '',
              winnerAuthorName: winner?.authorName || '',
            }
          : prev
      );
      onNotify(winner ? `Qalib seçildi: ${winner.authorName}` : 'Challenge bağlandı.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bağlamaq alınmadı.');
    }
  };

  const handleCreatePollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const mod = moderateContent([pollQuestion, ...pollOptions]);
    if (!mod.allowed) {
      onNotify(mod.reason || 'Qaydalara zidd məzmun bloklandı.');
      return;
    }
    const rate = checkActionRateLimit(`poll_${currentUser.uid}`, 8, 3600_000);
    if (!rate.allowed) {
      onNotify(`Limit: ${rate.retryAfterSec} san gözləyin.`);
      return;
    }
    setBusy(true);
    try {
      const created = await createPoll({
        author: currentUser,
        question: pollQuestion,
        options: pollOptions,
      });
      onUpdatePolls((prev) => [created, ...prev]);
      setPollQuestion('');
      setPollOptions(['', '']);
      setShowCreatePoll(false);
      onNotify('Sorğu paylaşıldı!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Sorğu yaradılmadı.');
    } finally {
      setBusy(false);
    }
  };

  const handleVotePoll = async (poll: PollItem, optionIndex: number) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (myPollVotes[poll.id] !== undefined) {
      onNotify('Siz bu sorğuda artıq səs vermisiniz.');
      return;
    }
    try {
      const updated = await voteInPoll({ poll, userId: currentUser.uid, optionIndex });
      onUpdatePolls((prev) => prev.map((p) => (p.id === poll.id ? updated : p)));
      onUpdateMyPollVotes((prev) => ({ ...prev, [poll.id]: optionIndex }));
      onNotify('Səsiniz qeydə alındı!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Səs vermək alınmadı.');
    }
  };

  const handleCreateCommunitySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const mod = moderateContent([comName, comDesc, comCategory]);
    if (!mod.allowed) {
      onNotify(mod.reason || 'Qaydalara zidd məzmun bloklandı.');
      return;
    }
    const rate = checkActionRateLimit(`com_${currentUser.uid}`, 5, 3600_000);
    if (!rate.allowed) {
      onNotify(`Limit: ${rate.retryAfterSec} san gözləyin.`);
      return;
    }
    setBusy(true);
    try {
      const created = await createCommunity({
        owner: currentUser,
        name: comName,
        description: comDesc,
        category: comCategory,
        visibility: comVisibility,
      });
      onUpdateCommunities((prev) => [created, ...prev]);
      onUpdateMyCommunityRoles((prev) => ({ ...prev, [created.id]: 'owner' }));
      setComName('');
      setComDesc('');
      setShowCreateCommunity(false);
      setSelectedCommunity(created);
      onNotify('İcma yaradıldı!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'İcma yaradılmadı.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleCommunityMembership = async (com: CommunityItem) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const role = myCommunityRoles[com.id];
    if (role === 'owner') {
      onNotify('İcma sahibi icmanı tərk edə bilməz.');
      return;
    }
    try {
      if (role) {
        await leaveCommunity({ communityId: com.id, userId: currentUser.uid });
        onUpdateMyCommunityRoles((prev) => {
          const next = { ...prev };
          delete next[com.id];
          return next;
        });
        onUpdateCommunities((prev) =>
          prev.map((c) => (c.id === com.id ? { ...c, membersCount: Math.max(0, c.membersCount - 1) } : c))
        );
        if (selectedCommunity?.id === com.id) {
          setSelectedCommunity({ ...com, membersCount: Math.max(0, com.membersCount - 1) });
        }
        onNotify('İcmadan çıxdınız.');
      } else {
        await joinCommunity({ community: com, user: currentUser });
        onUpdateMyCommunityRoles((prev) => ({ ...prev, [com.id]: 'member' }));
        onUpdateCommunities((prev) =>
          prev.map((c) => (c.id === com.id ? { ...c, membersCount: c.membersCount + 1 } : c))
        );
        if (selectedCommunity?.id === com.id) {
          setSelectedCommunity({ ...com, membersCount: com.membersCount + 1 });
        }
        onNotify('İcmaya qoşuldunuz!');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Əməliyyat alınmadı.');
    }
  };

  const handlePostToCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !selectedCommunity || !communityPostText.trim()) return;
    const mod = moderateContent([communityPostText]);
    if (!mod.allowed) {
      onNotify(mod.reason || 'Qaydalara zidd məzmun bloklandı.');
      return;
    }
    const spam = checkFakeOrSpamContent([communityPostText]);
    if (spam.suspicious) {
      onNotify(spam.reason || 'Spam şübhəsi.');
      return;
    }
    setBusy(true);
    try {
      const post = await createCommunityPost({
        communityId: selectedCommunity.id,
        author: currentUser,
        text: communityPostText,
      });
      setCommunityPosts((prev) => [post, ...prev]);
      setCommunityPostText('');
      onUpdateCommunities((prev) =>
        prev.map((c) => (c.id === selectedCommunity.id ? { ...c, postsCount: c.postsCount + 1 } : c))
      );
      onNotify('Paylaşıldı!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Paylaşım alınmadı.');
    } finally {
      setBusy(false);
    }
  };

  // Subview: Selected Challenge Detail
  if (selectedChallenge) {
    const canClose =
      currentUser && selectedChallenge.creatorId === currentUser.uid && selectedChallenge.status === 'active';
    return (
      <div className="qz-page-enter max-w-3xl mx-auto px-4 pt-3 pb-24 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => setSelectedChallenge(null)}
            className="flex items-center gap-2 text-sm font-semibold text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Challenge</span>
          </button>
          <button
            onClick={() =>
              onReportTarget({
                targetType: 'challenge',
                targetId: selectedChallenge.id,
                targetAuthorId: selectedChallenge.creatorId,
                targetLabel: selectedChallenge.title,
              })
            }
            className="text-xs text-[#8b95a7] hover:text-rose-400 flex items-center gap-1 cursor-pointer"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Şikayət</span>
          </button>
        </div>

        <div className="rounded-2xl bg-[#131823] border border-white/[0.08] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#38bdf8] flex items-center gap-1">
              <Hash className="w-3.5 h-3.5" />
              {selectedChallenge.hashtag.replace(/^#/, '')} · {selectedChallenge.weekKey}
            </span>
            <span className="text-[11px] text-[#8b95a7]">
              {selectedChallenge.status === 'active' ? 'Aktiv' : 'Bağlandı'}
            </span>
          </div>
          <h1 className="font-display text-xl font-bold text-white">{selectedChallenge.title}</h1>
          {selectedChallenge.description && (
            <p className="text-xs text-[#cbd5e1] leading-relaxed">{selectedChallenge.description}</p>
          )}
          <div className="flex items-center justify-between text-xs text-[#8b95a7] pt-1">
            <span>Təşkilatçı: {selectedChallenge.creatorName}</span>
            <span className="tabular-nums">{selectedChallenge.entriesCount} video</span>
          </div>

          {selectedChallenge.winnerAuthorName && (
            <div className="rounded-xl bg-amber-500/12 border border-amber-400/25 px-3 py-2 flex items-center gap-2 text-xs text-amber-200">
              <Crown className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Həftənin qalibi: <strong>{selectedChallenge.winnerAuthorName}</strong>
              </span>
            </div>
          )}

          {canClose && (
            <button
              onClick={handleCloseChallenge}
              className="w-full min-h-[38px] rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              Challenge-i bitir və ən çox səs alan qalibi seç
            </button>
          )}
        </div>

        {/* Join challenge with user's real video */}
        {selectedChallenge.status === 'active' && (
          <div className="rounded-2xl bg-[#131823] border border-white/[0.08] p-4 space-y-2.5">
            <h2 className="text-xs font-bold text-white">Videonuzla qoşulun</h2>
            {!currentUser ? (
              <button
                onClick={onRequireAuth}
                className="min-h-[38px] px-4 rounded-xl qz-blue-btn text-white text-xs font-semibold cursor-pointer"
              >
                {s.signIn}
              </button>
            ) : myRealVideos.length === 0 ? (
              <p className="text-xs text-[#8b95a7]">
                Qoşulmaq üçün əvvəlcə profilinizdən ən azı 1 video və ya Shorts paylaşın.
              </p>
            ) : (
              <div className="flex gap-2">
                <select
                  value={selectedJoinVideoId}
                  onChange={(e) => setSelectedJoinVideoId(e.target.value)}
                  className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#0a0e17] border border-white/10 text-xs text-white focus:outline-none"
                >
                  <option value="">Video seçin...</option>
                  {myRealVideos.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.title} ({v.kind === 'short' ? 'Shorts' : 'Video'})
                    </option>
                  ))}
                </select>
                <button
                  disabled={!selectedJoinVideoId || busy}
                  onClick={handleJoinChallenge}
                  className="min-h-[40px] px-4 rounded-xl qz-blue-btn text-white text-xs font-semibold disabled:opacity-40 cursor-pointer shrink-0"
                >
                  Qoşul
                </button>
              </div>
            )}
          </div>
        )}

        {/* Entries Leaderboard */}
        <div className="space-y-2.5">
          <h2 className="text-xs font-bold text-[#8b95a7] uppercase tracking-wider px-1">
            İştirakçılar ({challengeEntries.length})
          </h2>
          {loadingEntries ? (
            <p className="text-xs text-[#8b95a7] py-6 text-center">Yüklənir...</p>
          ) : challengeEntries.length === 0 ? (
            <div className="rounded-2xl bg-[#131823] border border-white/[0.07] py-10 text-center text-xs text-[#8b95a7]">
              Hələ video əlavə edilməyib. İlk sən qoşul!
            </div>
          ) : (
            challengeEntries.map((entry, idx) => {
              const targetVideo = videos.find((v) => v.id === entry.videoId);
              const voted = myChallengeVotes.has(entry.id);
              return (
                <div
                  key={entry.id}
                  className="rounded-2xl bg-[#131823] border border-white/[0.07] p-3 flex items-center gap-3"
                >
                  <span className="w-6 text-center text-xs font-bold text-[#8b95a7] tabular-nums shrink-0">
                    {idx === 0 ? '🏆' : `#${idx + 1}`}
                  </span>
                  <button
                    onClick={() => targetVideo && openVideo(targetVideo)}
                    className="w-20 aspect-video rounded-lg overflow-hidden bg-black shrink-0 cursor-pointer"
                  >
                    {entry.thumbnailUrl ? (
                      <img src={entry.thumbnailUrl} alt={entry.videoTitle} className="w-full h-full object-cover" />
                    ) : (
                      <SceneArtwork variant={getSceneVariant(entry.videoId)} />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <button
                      onClick={() => targetVideo && openVideo(targetVideo)}
                      className="text-left text-sm font-semibold text-white line-clamp-1 cursor-pointer"
                    >
                      {entry.videoTitle}
                    </button>
                    <p className="text-[11px] text-[#8b95a7] truncate">{entry.authorName}</p>
                  </div>
                  <button
                    onClick={() => handleToggleEntryVote(entry)}
                    className={`min-h-[34px] px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 ${
                      voted
                        ? 'bg-white text-[#0a0e17]'
                        : 'bg-[#1a2234] border border-white/10 text-white'
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5" />
                    <span className="tabular-nums">{entry.votesCount}</span>
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // Subview: Selected Community Detail
  if (selectedCommunity) {
    const myRole = myCommunityRoles[selectedCommunity.id];
    const isMember = Boolean(myRole);
    const isOwner = myRole === 'owner';
    const canSeePosts = selectedCommunity.visibility === 'public' || isMember;

    return (
      <div className="qz-page-enter max-w-3xl mx-auto px-4 pt-3 pb-24 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => setSelectedCommunity(null)}
            className="flex items-center gap-2 text-sm font-semibold text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>İcmalar</span>
          </button>
          <button
            onClick={() =>
              onReportTarget({
                targetType: 'community',
                targetId: selectedCommunity.id,
                targetAuthorId: selectedCommunity.ownerId,
                targetLabel: selectedCommunity.name,
              })
            }
            className="text-xs text-[#8b95a7] hover:text-rose-400 flex items-center gap-1 cursor-pointer"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Şikayət</span>
          </button>
        </div>

        <div className="rounded-2xl bg-[#131823] border border-white/[0.08] p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-[#8b95a7]">
                {selectedCommunity.visibility === 'private' ? (
                  <Lock className="w-3 h-3 text-amber-400" />
                ) : (
                  <Users className="w-3 h-3 text-[#38bdf8]" />
                )}
                <span>
                  {selectedCommunity.category} ·{' '}
                  {selectedCommunity.visibility === 'private' ? 'Gizli icma' : 'Açıq icma'}
                </span>
              </div>
              <h1 className="font-display text-xl font-bold text-white mt-0.5">
                {selectedCommunity.name}
              </h1>
            </div>
            {myRole !== 'owner' && (
              <button
                onClick={() => handleToggleCommunityMembership(selectedCommunity)}
                className={`min-h-[36px] px-4 rounded-full text-xs font-semibold cursor-pointer shrink-0 ${
                  isMember
                    ? 'bg-[#1a2234] border border-white/15 text-[#cbd5e1]'
                    : 'qz-blue-btn text-white'
                }`}
              >
                {isMember ? 'Çıx' : selectedCommunity.visibility === 'private' ? 'Gizli' : 'Qoşul'}
              </button>
            )}
          </div>
          {selectedCommunity.description && (
            <p className="text-xs text-[#cbd5e1] leading-relaxed">{selectedCommunity.description}</p>
          )}
          <div className="flex items-center gap-4 text-[11px] text-[#8b95a7] tabular-nums">
            <span>{selectedCommunity.membersCount} üzv</span>
            <span>{selectedCommunity.postsCount} paylaşım</span>
            <span>Sahibi: {selectedCommunity.ownerName}</span>
          </div>
        </div>

        {/* Post composer (members only) */}
        {isMember && (
          <form onSubmit={handlePostToCommunity} className="flex gap-2">
            <input
              value={communityPostText}
              onChange={(e) => setCommunityPostText(e.target.value)}
              maxLength={600}
              placeholder="İcmada müzakirə başlat..."
              className="flex-1 min-h-[42px] px-4 rounded-full bg-[#151c2b] border border-white/10 text-sm text-white placeholder:text-[#6f7b91] focus:outline-none focus:border-[#38bdf8]"
            />
            <button
              type="submit"
              disabled={!communityPostText.trim() || busy}
              className="w-11 h-11 rounded-full qz-blue-btn text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        )}

        {!canSeePosts ? (
          <div className="rounded-2xl bg-[#131823] border border-white/[0.08] py-10 px-4 text-center space-y-2">
            <Lock className="w-6 h-6 text-amber-400 mx-auto" />
            <p className="text-xs text-[#cbd5e1]">
              Bu gizli icmanın paylaşımları yalnız üzvlər üçün görünür.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {loadingCommunity ? (
              <p className="text-xs text-[#8b95a7] py-6 text-center">Yüklənir...</p>
            ) : communityPosts.length === 0 ? (
              <div className="rounded-2xl bg-[#131823] border border-white/[0.07] py-10 text-center text-xs text-[#8b95a7]">
                Hələ müzakirə yoxdur.
              </div>
            ) : (
              communityPosts.map((post) => {
                const canDelete =
                  currentUser &&
                  (post.authorId === currentUser.uid || myRole === 'owner' || myRole === 'moderator');
                return (
                  <div
                    key={post.id}
                    className="rounded-2xl bg-[#131823] border border-white/[0.07] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar src={post.authorAvatarUrl} name={post.authorName} size="xs" />
                        <span className="text-xs font-semibold text-white truncate">
                          {post.authorName}
                        </span>
                        <span className="text-[11px] text-[#6f7b91]">
                          {formatRelativeTime(post.createdAt)}
                        </span>
                      </div>
                      {canDelete && (
                        <button
                          onClick={async () => {
                            await deleteCommunityPost({
                              communityId: selectedCommunity.id,
                              postId: post.id,
                            });
                            setCommunityPosts((prev) => prev.filter((p) => p.id !== post.id));
                          }}
                          className="text-[#6f7b91] hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-[#e2e8f0] leading-relaxed whitespace-pre-line">
                      {post.text}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Members & moderator management for owner */}
        {isOwner && communityMembers.length > 0 && (
          <div className="rounded-2xl bg-[#131823] border border-white/[0.07] p-4 space-y-2.5">
            <h2 className="text-xs font-bold text-white flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-[#38bdf8]" />
              <span>Üzvlər və moderatorlar ({communityMembers.length})</span>
            </h2>
            {communityMembers.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-2 py-1">
                <div className="flex items-center gap-2 min-w-0">
                  <Avatar src={m.userAvatarUrl} name={m.userName} size="xs" />
                  <span className="text-xs text-white truncate">{m.userName}</span>
                </div>
                {m.role === 'owner' ? (
                  <span className="text-[10px] text-amber-300 font-semibold">Sahib</span>
                ) : (
                  <button
                    onClick={async () => {
                      const nextRole = m.role === 'moderator' ? 'member' : 'moderator';
                      await setCommunityMemberRole({
                        communityId: selectedCommunity.id,
                        targetUserId: m.userId,
                        role: nextRole,
                      });
                      setCommunityMembers((prev) =>
                        prev.map((x) => (x.userId === m.userId ? { ...x, role: nextRole } : x))
                      );
                      onNotify(nextRole === 'moderator' ? 'Moderator təyin edildi.' : 'Moderatorluq alındı.');
                    }}
                    className="text-[11px] px-2.5 py-1 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
                  >
                    {m.role === 'moderator' ? 'Moderator ✓' : 'Moderator et'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="qz-page-enter max-w-5xl mx-auto px-4 sm:px-6 pt-3 pb-24 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <button
            onClick={onBack}
            aria-label="Geri"
            className="w-9 h-9 rounded-xl bg-[#151c2b] border border-white/[0.08] flex items-center justify-center text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="font-display text-xl font-bold text-white">Kəşf</h1>
        </div>

        {tab === 'challenges' && (
          <button
            onClick={() => (currentUser ? setShowCreateChallenge(true) : onRequireAuth())}
            className="min-h-[34px] px-3.5 rounded-full bg-white text-[#0a0e17] text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Yeni</span>
          </button>
        )}
        {tab === 'polls' && (
          <button
            onClick={() => (currentUser ? setShowCreatePoll(true) : onRequireAuth())}
            className="min-h-[34px] px-3.5 rounded-full bg-white text-[#0a0e17] text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Sorğu</span>
          </button>
        )}
        {tab === 'communities' && (
          <button
            onClick={() => (currentUser ? setShowCreateCommunity(true) : onRequireAuth())}
            className="min-h-[34px] px-3.5 rounded-full bg-white text-[#0a0e17] text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>İcma</span>
          </button>
        )}
      </div>

      {/* Unified Search (videos, transcripts, hashtags, creators, challenges, communities) */}
      <div className="relative">
        <Search className="w-4 h-4 text-[#6f7b91] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Video, danışılan söz, #həştəq, challenge və ya icma axtar..."
          className="w-full min-h-[42px] pl-10 pr-9 rounded-full bg-[#151c2b] border border-white/[0.08] text-sm text-white placeholder:text-[#6f7b91] focus:outline-none focus:border-white/25"
        />
        {query && (
          <button
            onClick={() => setQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8b95a7] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Clean Tabs */}
      <div className="grid grid-cols-4 border-b border-white/[0.08]">
        {(
          [
            { id: 'trend', label: 'Trend' },
            { id: 'challenges', label: 'Challenge' },
            { id: 'polls', label: 'Sorğular' },
            { id: 'communities', label: 'İcmalar' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`py-2.5 text-xs sm:text-sm font-semibold relative cursor-pointer ${
              tab === item.id ? 'text-white' : 'text-[#8b95a7]'
            }`}
          >
            {item.label}
            {tab === item.id && <span className="absolute bottom-0 inset-x-3 h-[2px] bg-white" />}
          </button>
        ))}
      </div>

      {/* Tab 1: Trend & Personalized Discovery */}
      {tab === 'trend' && (
        <div className="space-y-6">
          {popularCreators.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-xs font-bold text-[#8b95a7] uppercase tracking-wider px-0.5">
                Populyar Yaradıcılar
              </h2>
              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                {popularCreators.map((p) => (
                  <button
                    key={p.uid}
                    onClick={() => onOpenProfile(p.uid)}
                    className="w-24 shrink-0 rounded-2xl bg-[#131823] border border-white/[0.07] p-2.5 flex flex-col items-center gap-1.5 text-center cursor-pointer hover:border-white/20"
                  >
                    <Avatar src={p.avatarUrl} name={p.displayName} size="md" />
                    <span className="text-[11px] font-semibold text-white w-full truncate">
                      {p.displayName}
                    </span>
                    <span className="text-[10px] text-[#8b95a7] tabular-nums">
                      {formatCompactCount(p.followersCount)}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-3">
            <h2 className="text-xs font-bold text-[#8b95a7] uppercase tracking-wider px-0.5">
              {qLower ? `Axtarış nəticələri (${searchVideoHits.length})` : 'Sizin üçün və Trend'}
            </h2>
            {searchVideoHits.length === 0 ? (
              <div className="rounded-2xl bg-[#131823] border border-white/[0.07] py-12 text-center text-xs text-[#8b95a7]">
                Bu sorğuya uyğun video və ya altyazı tapılmadı.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {searchVideoHits.slice(0, 18).map(({ video, matchedInTranscript, matchedHashtag }) => (
                  <button
                    key={video.id}
                    onClick={() => openVideo(video)}
                    className="text-left rounded-2xl bg-[#131823] border border-white/[0.07] overflow-hidden hover:border-white/20 transition-colors cursor-pointer"
                  >
                    <div className="relative aspect-video bg-black keep-white">
                      {video.thumbnailUrl ? (
                        <img
                          src={video.thumbnailUrl}
                          alt={video.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <SceneArtwork variant={getSceneVariant(video.id)} />
                      )}
                      <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-white font-mono text-[10px] tabular-nums">
                        {formatDuration(video.durationSec)}
                      </span>
                      {video.kind === 'short' && (
                        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-white text-[10px] font-semibold flex items-center gap-0.5">
                          <Play className="w-2.5 h-2.5" fill="currentColor" /> Shorts
                        </span>
                      )}
                    </div>
                    <div className="p-3 space-y-1">
                      <div className="text-sm font-semibold text-white line-clamp-2">{video.title}</div>
                      <div className="text-[11px] text-[#8b95a7] tabular-nums truncate">
                        {video.authorName} · {formatCompactCount(video.viewsCount)} {s.views}
                      </div>
                      {(matchedInTranscript || matchedHashtag) && (
                        <div className="text-[10px] text-[#38bdf8]">
                          {matchedHashtag ? matchedHashtag : 'Videoda danışılan sözdə tapıldı'}
                        </div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Tab 2: Challenges */}
      {tab === 'challenges' && (
        <div className="space-y-3">
          {filteredChallenges.length === 0 ? (
            <div className="rounded-2xl bg-[#131823] border border-white/[0.07] py-12 px-4 text-center space-y-3">
              <Trophy className="w-7 h-7 text-[#cbd5e1] mx-auto opacity-80" />
              <p className="text-sm font-semibold text-white">Hələ challenge yaradılmayıb</p>
              <p className="text-xs text-[#8b95a7]">
                Həftəlik video yarışı başlat və ilk qalibi müəyyənləşdir.
              </p>
              <button
                onClick={() => (currentUser ? setShowCreateChallenge(true) : onRequireAuth())}
                className="min-h-[38px] px-5 rounded-full bg-white text-[#0a0e17] text-xs font-semibold cursor-pointer"
              >
                İlk challenge-i yarat
              </button>
            </div>
          ) : (
            filteredChallenges.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedChallenge(c)}
                className="w-full text-left rounded-2xl bg-[#131823] border border-white/[0.07] hover:border-white/20 p-4 space-y-2 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#38bdf8]">
                    {c.hashtag} · {c.weekKey}
                  </span>
                  <span className="text-[11px] text-[#8b95a7]">
                    {c.status === 'active' ? 'Aktiv' : 'Bitdi'}
                  </span>
                </div>
                <div className="text-base font-bold text-white">{c.title}</div>
                {c.description && (
                  <p className="text-xs text-[#cbd5e1] line-clamp-2">{c.description}</p>
                )}
                <div className="flex items-center justify-between text-[11px] text-[#8b95a7] pt-1">
                  <span>{c.creatorName}</span>
                  <span className="tabular-nums">
                    {c.entriesCount} iştirakçı
                    {c.winnerAuthorName ? ` · 🏆 ${c.winnerAuthorName}` : ''}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      )}

      {/* Tab 3: Interactive Polls */}
      {tab === 'polls' && (
        <div className="space-y-3">
          {filteredPolls.length === 0 ? (
            <div className="rounded-2xl bg-[#131823] border border-white/[0.07] py-12 px-4 text-center space-y-3">
              <BarChart3 className="w-7 h-7 text-[#cbd5e1] mx-auto opacity-80" />
              <p className="text-sm font-semibold text-white">Hələ sorğu yoxdur</p>
              <button
                onClick={() => (currentUser ? setShowCreatePoll(true) : onRequireAuth())}
                className="min-h-[38px] px-5 rounded-full bg-white text-[#0a0e17] text-xs font-semibold cursor-pointer"
              >
                İlk sorğunu yarat
              </button>
            </div>
          ) : (
            filteredPolls.map((poll) => {
              const myChoice = myPollVotes[poll.id];
              const hasVoted = myChoice !== undefined;
              const isOwner = currentUser?.uid === poll.authorId;
              return (
                <div
                  key={poll.id}
                  className="rounded-2xl bg-[#131823] border border-white/[0.07] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar src={poll.authorAvatarUrl} name={poll.authorName} size="xs" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{poll.authorName}</div>
                        <div className="text-[10px] text-[#6f7b91]">
                          {formatRelativeTime(poll.createdAt)} · {poll.status === 'closed' ? 'Bağlandı' : 'Aktiv'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isOwner && poll.status === 'active' && (
                        <button
                          onClick={async () => {
                            await closePoll(poll.id);
                            onUpdatePolls((prev) =>
                              prev.map((p) => (p.id === poll.id ? { ...p, status: 'closed' } : p))
                            );
                          }}
                          className="text-[11px] text-[#8b95a7] hover:text-white cursor-pointer"
                        >
                          Bağla
                        </button>
                      )}
                      {isOwner && (
                        <button
                          onClick={async () => {
                            await deletePoll(poll.id);
                            onUpdatePolls((prev) => prev.filter((p) => p.id !== poll.id));
                          }}
                          className="text-[#8b95a7] hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {!isOwner && (
                        <button
                          onClick={() =>
                            onReportTarget({
                              targetType: 'poll',
                              targetId: poll.id,
                              targetAuthorId: poll.authorId,
                              targetLabel: poll.question,
                            })
                          }
                          className="text-[#8b95a7] hover:text-rose-400 cursor-pointer"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-sm font-bold text-white leading-snug">{poll.question}</p>

                  <div className="space-y-2">
                    {poll.options.map((opt, idx) => {
                      const votes = poll.optionVotes[idx] || 0;
                      const pct = poll.totalVotes > 0 ? Math.round((votes / poll.totalVotes) * 100) : 0;
                      const picked = myChoice === idx;
                      const showBar = hasVoted || poll.status === 'closed' || isOwner;
                      return (
                        <button
                          key={`${poll.id}_${idx}`}
                          disabled={hasVoted || poll.status === 'closed'}
                          onClick={() => handleVotePoll(poll, idx)}
                          className={`relative w-full text-left px-3.5 py-2.5 rounded-xl border overflow-hidden cursor-pointer disabled:cursor-default ${
                            picked
                              ? 'border-white/50 bg-[#1a2234]'
                              : 'border-white/[0.08] bg-[#0d121d] hover:border-white/25'
                          }`}
                        >
                          {showBar && (
                            <span
                              className="absolute inset-y-0 left-0 bg-white/[0.11] transition-[width] duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          )}
                          <div className="relative flex items-center justify-between gap-2 text-xs">
                            <span className="text-white font-medium flex items-center gap-1.5">
                              {picked && <Check className="w-3.5 h-3.5 text-[#38bdf8]" />}
                              {opt}
                            </span>
                            {showBar && (
                              <span className="font-mono text-[11px] text-[#cbd5e1] tabular-nums shrink-0">
                                {pct}% ({votes})
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="text-[11px] text-[#6f7b91] tabular-nums">
                    Cəmi {poll.totalVotes} səs{hasVoted ? ' · Səs verdiniz' : ''}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Tab 4: Communities */}
      {tab === 'communities' && (
        <div className="space-y-3">
          {filteredCommunities.length === 0 ? (
            <div className="rounded-2xl bg-[#131823] border border-white/[0.07] py-12 px-4 text-center space-y-3">
              <Users className="w-7 h-7 text-[#cbd5e1] mx-auto opacity-80" />
              <p className="text-sm font-semibold text-white">Hələ icma yaradılmayıb</p>
              <button
                onClick={() => (currentUser ? setShowCreateCommunity(true) : onRequireAuth())}
                className="min-h-[38px] px-5 rounded-full bg-white text-[#0a0e17] text-xs font-semibold cursor-pointer"
              >
                İlk icmanı yarat
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredCommunities.map((com) => {
                const isMember = Boolean(myCommunityRoles[com.id]);
                return (
                  <button
                    key={com.id}
                    onClick={() => setSelectedCommunity(com)}
                    className="text-left rounded-2xl bg-[#131823] border border-white/[0.07] hover:border-white/20 p-4 space-y-2 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#8b95a7]">
                      <span className="flex items-center gap-1">
                        {com.visibility === 'private' ? (
                          <Lock className="w-3 h-3 text-amber-400" />
                        ) : (
                          <Users className="w-3 h-3 text-[#38bdf8]" />
                        )}
                        {com.category}
                      </span>
                      {isMember && <span className="text-emerald-400 font-semibold">Üzvsünüz</span>}
                    </div>
                    <div className="text-base font-bold text-white truncate">{com.name}</div>
                    {com.description && (
                      <p className="text-xs text-[#cbd5e1] line-clamp-2">{com.description}</p>
                    )}
                    <div className="text-[11px] text-[#6f7b91] tabular-nums">
                      {com.membersCount} üzv · {com.postsCount} paylaşım
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal: Create Challenge */}
      {showCreateChallenge && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowCreateChallenge(false)}
        >
          <form
            onSubmit={handleCreateChallengeSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[#121826] border border-white/10 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white">Yeni Challenge</h2>
              <button type="button" onClick={() => setShowCreateChallenge(false)} className="text-[#8b95a7] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              required
              maxLength={80}
              value={chgTitle}
              onChange={(e) => setChgTitle(e.target.value)}
              placeholder="Challenge adı"
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0a0e17] border border-white/10 text-sm text-white focus:outline-none"
            />
            <input
              required
              maxLength={32}
              value={chgTag}
              onChange={(e) => setChgTag(e.target.value)}
              placeholder="#həştəq (məs: #BakiGunbatimi)"
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0a0e17] border border-white/10 text-sm text-white focus:outline-none"
            />
            <textarea
              rows={2}
              maxLength={400}
              value={chgDesc}
              onChange={(e) => setChgDesc(e.target.value)}
              placeholder="Qaydalar və təsvir..."
              className="w-full p-3 rounded-xl bg-[#0a0e17] border border-white/10 text-sm text-white focus:outline-none resize-none"
            />
            <p className="text-[11px] text-[#6f7b91]">Həftə: {getCurrentWeekKey()}</p>
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[42px] rounded-xl bg-white text-[#0a0e17] text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Yaradılır...' : 'Paylaş'}
            </button>
          </form>
        </div>
      )}

      {/* Modal: Create Poll */}
      {showCreatePoll && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowCreatePoll(false)}
        >
          <form
            onSubmit={handleCreatePollSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[#121826] border border-white/10 p-5 space-y-3 max-h-[88vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white">Yeni Sorğu</h2>
              <button type="button" onClick={() => setShowCreatePoll(false)} className="text-[#8b95a7] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              required
              maxLength={200}
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Sualınız..."
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0a0e17] border border-white/10 text-sm text-white focus:outline-none"
            />
            {pollOptions.map((opt, idx) => (
              <div key={idx} className="flex gap-2">
                <input
                  required
                  maxLength={80}
                  value={opt}
                  onChange={(e) =>
                    setPollOptions((prev) => prev.map((x, i) => (i === idx ? e.target.value : x)))
                  }
                  placeholder={`Variant ${idx + 1}`}
                  className="flex-1 min-h-[40px] px-3.5 rounded-xl bg-[#0a0e17] border border-white/10 text-sm text-white focus:outline-none"
                />
                {pollOptions.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setPollOptions((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-[#8b95a7] hover:text-rose-400 cursor-pointer px-1"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
            {pollOptions.length < 6 && (
              <button
                type="button"
                onClick={() => setPollOptions((prev) => [...prev, ''])}
                className="text-xs text-[#38bdf8] font-semibold cursor-pointer"
              >
                + Variant əlavə et
              </button>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[42px] rounded-xl bg-white text-[#0a0e17] text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Paylaşılır...' : 'Sorğunu paylaş'}
            </button>
          </form>
        </div>
      )}

      {/* Modal: Create Community */}
      {showCreateCommunity && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowCreateCommunity(false)}
        >
          <form
            onSubmit={handleCreateCommunitySubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[#121826] border border-white/10 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white">Yeni İcma</h2>
              <button type="button" onClick={() => setShowCreateCommunity(false)} className="text-[#8b95a7] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              required
              maxLength={60}
              value={comName}
              onChange={(e) => setComName(e.target.value)}
              placeholder="İcma adı"
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0a0e17] border border-white/10 text-sm text-white focus:outline-none"
            />
            <input
              maxLength={32}
              value={comCategory}
              onChange={(e) => setComCategory(e.target.value)}
              placeholder="Kateqoriya (məs: İdman, Texnologiya)"
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0a0e17] border border-white/10 text-sm text-white focus:outline-none"
            />
            <textarea
              rows={2}
              maxLength={300}
              value={comDesc}
              onChange={(e) => setComDesc(e.target.value)}
              placeholder="İcma haqqında qısa məlumat..."
              className="w-full p-3 rounded-xl bg-[#0a0e17] border border-white/10 text-sm text-white focus:outline-none resize-none"
            />
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'public', label: 'Açıq icma' },
                  { id: 'private', label: 'Gizli icma' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setComVisibility(opt.id)}
                  className={`min-h-[38px] rounded-xl text-xs font-semibold border cursor-pointer ${
                    comVisibility === opt.id
                      ? 'bg-white text-[#0a0e17] border-white'
                      : 'bg-[#0a0e17] text-[#8b95a7] border-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[42px] rounded-xl bg-white text-[#0a0e17] text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Yaradılır...' : 'İcmanı yarat'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
