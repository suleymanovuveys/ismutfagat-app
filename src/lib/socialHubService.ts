import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { db, makeDocId } from './firebase';
import { toMillis } from './mediaUtils';
import { getHebrewRefusal, isHebrewBlocked } from './uveysMultilingual';
import type { AppLang } from './i18n';
import type {
  AchievementBadge,
  ChallengeEntry,
  ChallengeItem,
  CommunityItem,
  CommunityMember,
  CommunityMemberRole,
  CommunityPost,
  CommunityVisibility,
  PollItem,
  ProfileAccentId,
  ProfileLayoutId,
  ProfileSettings,
  ProfileThemeId,
  PublicProfile,
  QuestionAnswerMediaType,
  QuestionItem,
  StoryItem,
  SubtitleCue,
  VideoItem,
  VideoMeta,
} from '../types';

export const DEFAULT_PROFILE_SETTINGS = (uid: string): ProfileSettings => ({
  uid,
  theme: 'obsidian',
  layout: 'grid',
  accentColor: 'cyan',
  questionBoxOpen: true,
  memoriesPrivate: true,
  showStats: true,
  videoReplyAllowed: true,
  country: '',
});

export function getCurrentWeekKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNr = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNr + 3);
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const diff = target.getTime() - firstThursday.getTime();
  const week = 1 + Math.round(diff / (7 * 86_400_000));
  return `${target.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function normalizeHashtag(raw: string): string {
  const bare = raw
    .trim()
    .replace(/^#+/, '')
    .replace(/[^a-zA-Z0-9_əğıöüçşƏĞİÖÜÇŞ]/g, '')
    .slice(0, 30);
  return bare ? `#${bare}` : '';
}

export function parseHashtagList(raw: string): string[] {
  const parts = raw
    .split(/[\s,;]+/)
    .map(normalizeHashtag)
    .filter(Boolean);
  return Array.from(new Set(parts)).slice(0, 10);
}

// ============================================================
// Server AI Translation & Video Assistant Helpers
// ============================================================

export async function translateTextViaServer(
  text: string,
  targetLang: AppLang
): Promise<{ ok: true; translatedText: string } | { ok: false; message: string }> {
  const clean = text.trim();
  if (!clean) return { ok: false, message: 'Tərcümə ediləcək mətn boşdur.' };
  if (isHebrewBlocked(clean)) {
    return { ok: false, message: getHebrewRefusal(targetLang).text };
  }
  try {
    const res = await fetch('/api/qaim/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: clean.slice(0, 2500), targetLang }),
    });
    const data = (await res.json()) as { ok?: boolean; translatedText?: string; message?: string };
    if (!res.ok || !data.ok || !data.translatedText) {
      return { ok: false, message: data.message || 'Tərcümə alınmadı.' };
    }
    return { ok: true, translatedText: data.translatedText };
  } catch {
    return { ok: false, message: 'Şəbəkə xətası — internet bağlantısını yoxlayın.' };
  }
}

export interface VideoAssistResult {
  titles: string[];
  description: string;
  hashtags: string[];
  cleanTranscript: string;
  ideas: string[];
}

export async function runVideoAssistViaServer(params: {
  topic: string;
  transcript: string;
  preferredLang: AppLang;
}): Promise<{ ok: true; data: VideoAssistResult } | { ok: false; message: string }> {
  if (isHebrewBlocked(params.topic) || isHebrewBlocked(params.transcript)) {
    return { ok: false, message: getHebrewRefusal(params.preferredLang).text };
  }
  try {
    const res = await fetch('/api/qaim/video-assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic: params.topic.trim().slice(0, 500),
        transcript: params.transcript.trim().slice(0, 4000),
        preferredLang: params.preferredLang,
      }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      message?: string;
      titles?: string[];
      description?: string;
      hashtags?: string[];
      cleanTranscript?: string;
      ideas?: string[];
    };
    if (!res.ok || !json.ok) {
      return { ok: false, message: json.message || 'Qaim AI cavabı alınmadı.' };
    }
    return {
      ok: true,
      data: {
        titles: Array.isArray(json.titles) ? json.titles : [],
        description: typeof json.description === 'string' ? json.description : '',
        hashtags: Array.isArray(json.hashtags) ? json.hashtags : [],
        cleanTranscript: typeof json.cleanTranscript === 'string' ? json.cleanTranscript : '',
        ideas: Array.isArray(json.ideas) ? json.ideas : [],
      },
    };
  } catch {
    return { ok: false, message: 'Şəbəkə xətası — internet bağlantısını yoxlayın.' };
  }
}

// ============================================================
// Challenges CRUD
// ============================================================

export async function fetchChallenges(maxCount = 30): Promise<ChallengeItem[]> {
  const snap = await getDocs(
    query(collection(db, 'challenges'), where('status', 'in', ['active', 'closed']), limit(maxCount))
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<ChallengeItem, 'id'>) }))
    .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
}

export async function createChallenge(params: {
  creator: PublicProfile;
  title: string;
  description: string;
  hashtag: string;
}): Promise<ChallengeItem> {
  const id = makeDocId('chg');
  const safeTag = normalizeHashtag(params.hashtag);
  if (!safeTag) throw new Error('Düzgün həştəq daxil edin (məs: #QaimChallenge).');
  const weekKey = getCurrentWeekKey();
  const payload = {
    creatorId: params.creator.uid,
    creatorName: params.creator.displayName.slice(0, 60),
    creatorAvatarUrl: params.creator.avatarUrl.slice(0, 350000),
    title: params.title.trim().slice(0, 80),
    description: params.description.trim().slice(0, 400),
    hashtag: safeTag,
    weekKey,
    status: 'active' as const,
    winnerEntryId: '',
    winnerAuthorName: '',
    entriesCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'challenges', id), payload);
  return { id, ...payload, createdAt: Date.now(), updatedAt: Date.now() };
}

export async function fetchChallengeEntries(challengeId: string): Promise<ChallengeEntry[]> {
  const snap = await getDocs(
    query(collection(db, 'challengeEntries'), where('challengeId', '==', challengeId), limit(50))
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<ChallengeEntry, 'id'>) }))
    .sort((a, b) => b.votesCount - a.votesCount || toMillis(b.createdAt) - toMillis(a.createdAt));
}

export async function fetchMyChallengeVotes(uid: string): Promise<Set<string>> {
  const snap = await getDocs(
    query(collection(db, 'challengeVotes'), where('userId', '==', uid), limit(100))
  );
  return new Set(snap.docs.map((d) => String((d.data() as { entryId?: string }).entryId || '')));
}

export async function submitChallengeEntry(params: {
  challengeId: string;
  video: VideoItem;
  author: PublicProfile;
}): Promise<ChallengeEntry> {
  const entryId = `${params.challengeId}_${params.video.id}`;
  const entryRef = doc(db, 'challengeEntries', entryId);
  const existing = await getDoc(entryRef);
  if (existing.exists()) throw new Error('Bu video artıq bu challenge-ə əlavə edilib.');

  const batch = writeBatch(db);
  const payload = {
    challengeId: params.challengeId,
    videoId: params.video.id,
    authorId: params.author.uid,
    authorName: params.author.displayName.slice(0, 60),
    authorAvatarUrl: params.author.avatarUrl.slice(0, 350000),
    videoTitle: params.video.title.slice(0, 120),
    thumbnailUrl: (params.video.thumbnailUrl || '').slice(0, 350000),
    votesCount: 0,
    createdAt: serverTimestamp(),
  };
  batch.set(entryRef, payload);
  batch.update(doc(db, 'challenges', params.challengeId), {
    entriesCount: increment(1),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  return { id: entryId, ...payload, createdAt: Date.now() };
}

export async function toggleChallengeVote(params: {
  entryId: string;
  userId: string;
  alreadyVoted: boolean;
}): Promise<boolean> {
  const voteId = `${params.userId}_${params.entryId}`;
  const voteRef = doc(db, 'challengeVotes', voteId);
  const entryRef = doc(db, 'challengeEntries', params.entryId);
  const batch = writeBatch(db);
  if (params.alreadyVoted) {
    batch.delete(voteRef);
    batch.update(entryRef, { votesCount: increment(-1) });
    await batch.commit();
    return false;
  }
  batch.set(voteRef, {
    entryId: params.entryId,
    userId: params.userId,
    createdAt: serverTimestamp(),
  });
  batch.update(entryRef, { votesCount: increment(1) });
  await batch.commit();
  return true;
}

export async function closeChallengeAndPickWinner(params: {
  challengeId: string;
  winnerEntry: ChallengeEntry | null;
}): Promise<void> {
  await updateDoc(doc(db, 'challenges', params.challengeId), {
    status: 'closed',
    winnerEntryId: params.winnerEntry ? params.winnerEntry.id : '',
    winnerAuthorName: params.winnerEntry ? params.winnerEntry.authorName.slice(0, 60) : '',
    updatedAt: serverTimestamp(),
  });
}

// ============================================================
// Interactive Polls CRUD (duplicate-safe voting)
// ============================================================

export async function fetchPolls(maxCount = 30): Promise<PollItem[]> {
  const snap = await getDocs(
    query(collection(db, 'polls'), where('status', 'in', ['active', 'closed']), limit(maxCount))
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<PollItem, 'id'>) }))
    .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
}

export async function fetchMyPollVotes(uid: string): Promise<Record<string, number>> {
  const snap = await getDocs(
    query(collection(db, 'pollVotes'), where('userId', '==', uid), limit(100))
  );
  const map: Record<string, number> = {};
  snap.docs.forEach((d) => {
    const data = d.data() as { pollId?: string; optionIndex?: number };
    if (data.pollId && typeof data.optionIndex === 'number') {
      map[data.pollId] = data.optionIndex;
    }
  });
  return map;
}

export async function createPoll(params: {
  author: PublicProfile;
  question: string;
  options: string[];
}): Promise<PollItem> {
  const cleanOptions = params.options.map((o) => o.trim().slice(0, 80)).filter(Boolean).slice(0, 6);
  if (cleanOptions.length < 2) throw new Error('Ən azı 2 cavab variantı əlavə edin.');
  const id = makeDocId('poll');
  const zeroVotes = cleanOptions.map(() => 0);
  const payload = {
    authorId: params.author.uid,
    authorName: params.author.displayName.slice(0, 60),
    authorAvatarUrl: params.author.avatarUrl.slice(0, 350000),
    question: params.question.trim().slice(0, 200),
    options: cleanOptions,
    optionVotes: zeroVotes,
    totalVotes: 0,
    status: 'active' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'polls', id), payload);
  return { id, ...payload, createdAt: Date.now(), updatedAt: Date.now() };
}

export async function voteInPoll(params: {
  poll: PollItem;
  userId: string;
  optionIndex: number;
}): Promise<PollItem> {
  if (params.poll.status !== 'active') throw new Error('Bu sorğu bağlanıb.');
  if (params.optionIndex < 0 || params.optionIndex >= params.poll.options.length) {
    throw new Error('Yanlış variant seçilib.');
  }
  const voteId = `${params.userId}_${params.poll.id}`;
  const voteRef = doc(db, 'pollVotes', voteId);
  const existingVote = await getDoc(voteRef);
  if (existingVote.exists()) {
    throw new Error('Siz bu sorğuda artıq səs vermisiniz.');
  }
  const pollRef = doc(db, 'polls', params.poll.id);
  const freshSnap = await getDoc(pollRef);
  if (!freshSnap.exists()) throw new Error('Sorğu tapılmadı.');
  const fresh = freshSnap.data() as PollItem;
  const nextOptionVotes = [...fresh.optionVotes];
  nextOptionVotes[params.optionIndex] = (nextOptionVotes[params.optionIndex] || 0) + 1;
  const nextTotal = (fresh.totalVotes || 0) + 1;

  const batch = writeBatch(db);
  batch.set(voteRef, {
    pollId: params.poll.id,
    userId: params.userId,
    optionIndex: params.optionIndex,
    createdAt: serverTimestamp(),
  });
  batch.update(pollRef, {
    optionVotes: nextOptionVotes,
    totalVotes: nextTotal,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();

  return {
    ...params.poll,
    optionVotes: nextOptionVotes,
    totalVotes: nextTotal,
    updatedAt: Date.now(),
  };
}

export async function closePoll(pollId: string): Promise<void> {
  await updateDoc(doc(db, 'polls', pollId), {
    status: 'closed',
    updatedAt: serverTimestamp(),
  });
}

export async function deletePoll(pollId: string): Promise<void> {
  await deleteDoc(doc(db, 'polls', pollId));
}

// ============================================================
// Profile Question Box CRUD
// ============================================================

export async function fetchProfileQuestions(params: {
  recipientId: string;
  viewerUid: string | null;
}): Promise<QuestionItem[]> {
  const results = new Map<string, QuestionItem>();

  // Always fetch public answered questions
  const pubSnap = await getDocs(
    query(
      collection(db, 'questions'),
      where('recipientId', '==', params.recipientId),
      where('isPublic', '==', true),
      where('status', '==', 'answered'),
      limit(50)
    )
  );
  pubSnap.docs.forEach((d) =>
    results.set(d.id, { id: d.id, ...(d.data() as Omit<QuestionItem, 'id'>) })
  );

  // If viewer is the recipient, also load pending/hidden inbox questions
  if (params.viewerUid && params.viewerUid === params.recipientId) {
    const inboxSnap = await getDocs(
      query(collection(db, 'questions'), where('recipientId', '==', params.recipientId), limit(60))
    );
    inboxSnap.docs.forEach((d) =>
      results.set(d.id, { id: d.id, ...(d.data() as Omit<QuestionItem, 'id'>) })
    );
  }

  return Array.from(results.values()).sort(
    (a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)
  );
}

export async function sendQuestion(params: {
  recipientId: string;
  sender: PublicProfile;
  questionText: string;
  isAnonymous: boolean;
}): Promise<QuestionItem> {
  if (params.recipientId === params.sender.uid) {
    throw new Error('Özünə sual göndərə bilməzsən.');
  }
  const id = makeDocId('qst');
  const payload = {
    recipientId: params.recipientId,
    senderId: params.sender.uid,
    senderName: params.isAnonymous ? '' : params.sender.displayName.slice(0, 60),
    isAnonymous: params.isAnonymous,
    questionText: params.questionText.trim().slice(0, 300),
    answerText: '',
    answerMediaType: 'none' as QuestionAnswerMediaType,
    answerMediaUrl: '',
    status: 'pending' as const,
    isPublic: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'questions', id), payload);
  return { id, ...payload, createdAt: Date.now(), updatedAt: Date.now() };
}

export async function answerQuestion(params: {
  questionId: string;
  answerText: string;
  answerMediaType: QuestionAnswerMediaType;
  answerMediaUrl: string;
  isPublic: boolean;
}): Promise<void> {
  await updateDoc(doc(db, 'questions', params.questionId), {
    answerText: params.answerText.trim().slice(0, 500),
    answerMediaType: params.answerMediaType,
    answerMediaUrl: params.answerMediaUrl.slice(0, 350000),
    status: 'answered',
    isPublic: params.isPublic,
    updatedAt: serverTimestamp(),
  });
}

export async function hideQuestion(questionId: string): Promise<void> {
  await updateDoc(doc(db, 'questions', questionId), {
    status: 'hidden',
    isPublic: false,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteQuestion(questionId: string): Promise<void> {
  await deleteDoc(doc(db, 'questions', questionId));
}

// ============================================================
// Communities CRUD
// ============================================================

export async function fetchCommunities(maxCount = 40): Promise<CommunityItem[]> {
  const snap = await getDocs(
    query(
      collection(db, 'communities'),
      where('visibility', 'in', ['public', 'private']),
      limit(maxCount)
    )
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityItem, 'id'>) }))
    .sort((a, b) => b.membersCount - a.membersCount || toMillis(b.createdAt) - toMillis(a.createdAt));
}

export async function fetchMyCommunityMemberships(
  uid: string
): Promise<Record<string, CommunityMemberRole>> {
  const snap = await getDocs(
    query(collection(db, 'communityMembers'), where('userId', '==', uid), limit(100))
  );
  const map: Record<string, CommunityMemberRole> = {};
  snap.docs.forEach((d) => {
    const data = d.data() as { communityId?: string; role?: CommunityMemberRole };
    if (data.communityId && data.role) map[data.communityId] = data.role;
  });
  return map;
}

export async function fetchCommunityMembers(communityId: string): Promise<CommunityMember[]> {
  const snap = await getDocs(
    query(collection(db, 'communityMembers'), where('communityId', '==', communityId), limit(60))
  );
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityMember, 'id'>) }));
}

export async function createCommunity(params: {
  owner: PublicProfile;
  name: string;
  description: string;
  category: string;
  visibility: CommunityVisibility;
}): Promise<CommunityItem> {
  const id = makeDocId('com');
  const memberId = `${params.owner.uid}_${id}`;
  const batch = writeBatch(db);
  const payload = {
    ownerId: params.owner.uid,
    ownerName: params.owner.displayName.slice(0, 60),
    name: params.name.trim().slice(0, 60),
    description: params.description.trim().slice(0, 300),
    category: params.category.trim().slice(0, 32) || 'Ümumi',
    visibility: params.visibility,
    avatarUrl: '',
    membersCount: 1,
    postsCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  batch.set(doc(db, 'communities', id), payload);
  batch.set(doc(db, 'communityMembers', memberId), {
    communityId: id,
    userId: params.owner.uid,
    userName: params.owner.displayName.slice(0, 60),
    userAvatarUrl: params.owner.avatarUrl.slice(0, 350000),
    role: 'owner',
    createdAt: serverTimestamp(),
  });
  await batch.commit();
  return { id, ...payload, createdAt: Date.now(), updatedAt: Date.now() };
}

export async function joinCommunity(params: {
  community: CommunityItem;
  user: PublicProfile;
}): Promise<void> {
  if (params.community.visibility !== 'public') {
    throw new Error('Bu gizli icmadır — yalnız icma sahibi dəvət edə bilər.');
  }
  const memberId = `${params.user.uid}_${params.community.id}`;
  const batch = writeBatch(db);
  batch.set(doc(db, 'communityMembers', memberId), {
    communityId: params.community.id,
    userId: params.user.uid,
    userName: params.user.displayName.slice(0, 60),
    userAvatarUrl: params.user.avatarUrl.slice(0, 350000),
    role: 'member',
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'communities', params.community.id), {
    membersCount: increment(1),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function leaveCommunity(params: {
  communityId: string;
  userId: string;
}): Promise<void> {
  const memberId = `${params.userId}_${params.communityId}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'communityMembers', memberId));
  batch.update(doc(db, 'communities', params.communityId), {
    membersCount: increment(-1),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function setCommunityMemberRole(params: {
  communityId: string;
  targetUserId: string;
  role: 'member' | 'moderator';
}): Promise<void> {
  const memberId = `${params.targetUserId}_${params.communityId}`;
  await updateDoc(doc(db, 'communityMembers', memberId), { role: params.role });
}

export async function fetchCommunityPosts(communityId: string): Promise<CommunityPost[]> {
  const snap = await getDocs(
    query(collection(db, 'communityPosts'), where('communityId', '==', communityId), limit(50))
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityPost, 'id'>) }))
    .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
}

export async function createCommunityPost(params: {
  communityId: string;
  author: PublicProfile;
  text: string;
  videoId?: string;
}): Promise<CommunityPost> {
  const id = makeDocId('cpost');
  const payload = {
    communityId: params.communityId,
    authorId: params.author.uid,
    authorName: params.author.displayName.slice(0, 60),
    authorAvatarUrl: params.author.avatarUrl.slice(0, 350000),
    text: params.text.trim().slice(0, 600),
    videoId: (params.videoId || '').slice(0, 128),
    mediaUrl: '',
    createdAt: serverTimestamp(),
  };
  const batch = writeBatch(db);
  batch.set(doc(db, 'communityPosts', id), payload);
  batch.update(doc(db, 'communities', params.communityId), {
    postsCount: increment(1),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  return { id, ...payload, createdAt: Date.now() };
}

export async function deleteCommunityPost(params: {
  communityId: string;
  postId: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'communityPosts', params.postId));
  batch.update(doc(db, 'communities', params.communityId), {
    postsCount: increment(-1),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

// ============================================================
// Custom Profile Settings CRUD
// ============================================================

export async function fetchProfileSettings(uid: string): Promise<ProfileSettings> {
  try {
    const snap = await getDoc(doc(db, 'profileSettings', uid));
    if (!snap.exists()) return DEFAULT_PROFILE_SETTINGS(uid);
    const data = snap.data() as Partial<ProfileSettings>;
    return {
      uid,
      theme: (data.theme as ProfileThemeId) || 'obsidian',
      layout: (data.layout as ProfileLayoutId) || 'grid',
      accentColor: (data.accentColor as ProfileAccentId) || 'cyan',
      questionBoxOpen: data.questionBoxOpen ?? true,
      memoriesPrivate: data.memoriesPrivate ?? true,
      showStats: data.showStats ?? true,
      videoReplyAllowed: data.videoReplyAllowed ?? true,
      country: typeof data.country === 'string' ? data.country : '',
      updatedAt: data.updatedAt as Timestamp | number | undefined,
    };
  } catch {
    return DEFAULT_PROFILE_SETTINGS(uid);
  }
}

export async function saveProfileSettings(settings: ProfileSettings): Promise<void> {
  await setDoc(doc(db, 'profileSettings', settings.uid), {
    uid: settings.uid,
    theme: settings.theme,
    layout: settings.layout,
    accentColor: settings.accentColor,
    questionBoxOpen: Boolean(settings.questionBoxOpen),
    memoriesPrivate: Boolean(settings.memoriesPrivate),
    showStats: Boolean(settings.showStats),
    videoReplyAllowed: Boolean(settings.videoReplyAllowed),
    country: (settings.country || '').trim().slice(0, 40),
    updatedAt: serverTimestamp(),
  });
}

// ============================================================
// Extended Video Metadata (hashtags, transcript, subtitles, replies, collabs)
// ============================================================

export async function fetchAllVideoMeta(maxCount = 120): Promise<Record<string, VideoMeta>> {
  const snap = await getDocs(
    query(collection(db, 'videoMeta'), where('videoId', '>', ''), limit(maxCount))
  );
  const map: Record<string, VideoMeta> = {};
  snap.docs.forEach((d) => {
    const data = d.data() as VideoMeta;
    if (data.videoId) map[data.videoId] = data;
  });
  return map;
}

export async function saveVideoMeta(params: {
  videoId: string;
  authorId: string;
  hashtags?: string[];
  transcript?: string;
  subtitles?: SubtitleCue[];
  replyToVideoId?: string;
  replyToTitle?: string;
  replyToAuthorName?: string;
  collabWithUid?: string;
  collabWithName?: string;
  collabStatus?: 'none' | 'pending' | 'accepted';
  memoryResharedFromId?: string;
}): Promise<VideoMeta> {
  const cleanSubtitles = (params.subtitles || []).slice(0, 40).map((c) => ({
    startSec: Math.max(0, Math.round(Number(c.startSec) || 0)),
    endSec: Math.max(1, Math.round(Number(c.endSec) || 2)),
    text: String(c.text || '').trim().slice(0, 180),
  })).filter((c) => c.text.length > 0);

  const cleanTags = (params.hashtags || []).map(normalizeHashtag).filter(Boolean).slice(0, 10);
  const payload = {
    videoId: params.videoId,
    authorId: params.authorId,
    hashtags: cleanTags,
    transcript: (params.transcript || '').trim().slice(0, 4000),
    subtitles: cleanSubtitles,
    replyToVideoId: (params.replyToVideoId || '').slice(0, 128),
    replyToTitle: (params.replyToTitle || '').slice(0, 120),
    replyToAuthorName: (params.replyToAuthorName || '').slice(0, 60),
    collabWithUid: (params.collabWithUid || '').slice(0, 128),
    collabWithName: (params.collabWithName || '').slice(0, 60),
    collabStatus: params.collabStatus || (params.collabWithUid ? 'pending' : 'none'),
    memoryResharedFromId: (params.memoryResharedFromId || '').slice(0, 128),
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'videoMeta', params.videoId), payload);
  return { ...payload, updatedAt: Date.now() };
}

export async function respondToCollabInvite(
  videoId: string,
  status: 'accepted' | 'none'
): Promise<void> {
  await updateDoc(doc(db, 'videoMeta', videoId), {
    collabStatus: status,
    updatedAt: serverTimestamp(),
  });
}

// ============================================================
// Pure Logic Helpers (Memories, Achievements, Search, Analytics)
// ============================================================

export interface MemoryItem {
  id: string;
  kind: 'video' | 'short' | 'story';
  title: string;
  thumbnailUrl: string;
  createdAtMs: number;
  yearsAgo: number;
  sourceVideo?: VideoItem;
}

export function computeMemoriesOnThisDay(
  videos: VideoItem[],
  stories: StoryItem[],
  ownerUid: string,
  nowMs = Date.now()
): MemoryItem[] {
  const today = new Date(nowMs);
  const month = today.getMonth();
  const date = today.getDate();
  const year = today.getFullYear();

  const out: MemoryItem[] = [];

  for (const v of videos) {
    if (v.authorId !== ownerUid || v.isShowcase) continue;
    const ts = toMillis(v.createdAt);
    if (!ts) continue;
    const d = new Date(ts);
    if (d.getMonth() === month && d.getDate() === date && d.getFullYear() < year) {
      out.push({
        id: `vid_${v.id}`,
        kind: v.kind === 'short' ? 'short' : 'video',
        title: v.title,
        thumbnailUrl: v.thumbnailUrl,
        createdAtMs: ts,
        yearsAgo: year - d.getFullYear(),
        sourceVideo: v,
      });
    }
  }

  for (const st of stories) {
    if (st.authorId !== ownerUid || st.isShowcase) continue;
    const ts = toMillis(st.createdAt);
    if (!ts) continue;
    const d = new Date(ts);
    if (d.getMonth() === month && d.getDate() === date && d.getFullYear() < year) {
      out.push({
        id: `st_${st.id}`,
        kind: 'story',
        title: st.text || '24 saatlıq status xatirəsi',
        thumbnailUrl: st.mediaUrl,
        createdAtMs: ts,
        yearsAgo: year - d.getFullYear(),
      });
    }
  }

  return out.sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export function computeRealAchievements(params: {
  authorVideos: VideoItem[];
  followersCount: number;
  repliesCount: number;
  collabsCount: number;
  challengesJoined: number;
  challengeWins: number;
  pollsCreated: number;
  communitiesJoined: number;
}): AchievementBadge[] {
  const totalViews = params.authorVideos.reduce((a, v) => a + v.viewsCount, 0);
  const totalLikes = params.authorVideos.reduce((a, v) => a + v.likesCount, 0);

  const items: AchievementBadge[] = [
    {
      id: 'first_video',
      title: 'İlk Addım',
      description: 'İlk real video və ya Shorts paylaş',
      category: 'creator',
      unlocked: params.authorVideos.length >= 1,
      progress: Math.min(params.authorVideos.length, 1),
      target: 1,
    },
    {
      id: 'creator_5',
      title: 'Aktiv Yaradıcı',
      description: '5 video və ya Shorts dərc et',
      category: 'creator',
      unlocked: params.authorVideos.length >= 5,
      progress: Math.min(params.authorVideos.length, 5),
      target: 5,
    },
    {
      id: 'views_100',
      title: 'Baxış Dalğası',
      description: 'Ümumilikdə 100+ real baxış topla',
      category: 'creator',
      unlocked: totalViews >= 100,
      progress: Math.min(totalViews, 100),
      target: 100,
    },
    {
      id: 'likes_25',
      title: 'Sevilən Məzmun',
      description: '25+ real bəyənmə qazan',
      category: 'social',
      unlocked: totalLikes >= 25,
      progress: Math.min(totalLikes, 25),
      target: 25,
    },
    {
      id: 'followers_10',
      title: 'İlk İcma',
      description: '10+ izləyici/takipçi topla',
      category: 'social',
      unlocked: params.followersCount >= 10,
      progress: Math.min(params.followersCount, 10),
      target: 10,
    },
    {
      id: 'reply_master',
      title: 'Dialoq Yaradıcısı',
      description: 'Video ilə cavab və ya birgə video paylaş',
      category: 'social',
      unlocked: params.repliesCount + params.collabsCount >= 1,
      progress: Math.min(params.repliesCount + params.collabsCount, 1),
      target: 1,
    },
    {
      id: 'challenge_join',
      title: 'Challenge İştirakçısı',
      description: 'Ən azı 1 ismutfagat Challenge-inə qoşul',
      category: 'challenge',
      unlocked: params.challengesJoined >= 1,
      progress: Math.min(params.challengesJoined, 1),
      target: 1,
    },
    {
      id: 'challenge_winner',
      title: 'Həftənin Qalibi',
      description: 'Həftəlik challenge-də 1-ci yeri qazan',
      category: 'challenge',
      unlocked: params.challengeWins >= 1,
      progress: Math.min(params.challengeWins, 1),
      target: 1,
    },
    {
      id: 'community_builder',
      title: 'İcma Üzvü',
      description: 'Ən azı 1 icmaya qoşul və ya sorğu yarat',
      category: 'community',
      unlocked: params.communitiesJoined + params.pollsCreated >= 1,
      progress: Math.min(params.communitiesJoined + params.pollsCreated, 1),
      target: 1,
    },
  ];
  return items;
}

export function searchVideosWithTranscript(
  videos: VideoItem[],
  metaByVideoId: Record<string, VideoMeta>,
  rawQuery: string
): Array<{ video: VideoItem; matchedInTranscript: boolean; matchedHashtag?: string }> {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const results: Array<{ video: VideoItem; matchedInTranscript: boolean; matchedHashtag?: string }> = [];

  for (const v of videos) {
    const meta = metaByVideoId[v.id];
    const inCore =
      v.title.toLowerCase().includes(q) ||
      v.authorName.toLowerCase().includes(q) ||
      v.description.toLowerCase().includes(q) ||
      v.category.toLowerCase().includes(q);
    const matchedTag = meta?.hashtags?.find((h) => h.toLowerCase().includes(q));
    const inTranscript = Boolean(
      meta?.transcript?.toLowerCase().includes(q) ||
        meta?.subtitles?.some((c) => c.text.toLowerCase().includes(q))
    );

    if (inCore || matchedTag || inTranscript) {
      results.push({
        video: v,
        matchedInTranscript: inTranscript && !inCore,
        matchedHashtag: matchedTag,
      });
    }
  }
  return results;
}

export function rankExploreVideos(
  videos: VideoItem[],
  subscribedChannelIds: Set<string>,
  followingIds: Set<string>,
  likedVideoIds: Set<string>
): VideoItem[] {
  return [...videos].sort((a, b) => {
    const score = (v: VideoItem) => {
      const eng = v.viewsCount + v.likesCount * 4 + v.commentsCount * 6;
      const affinity =
        (subscribedChannelIds.has(v.channelId) ? 20 : 0) +
        (followingIds.has(v.authorId) ? 15 : 0) +
        (likedVideoIds.has(v.id) ? 5 : 0);
      const ageDays = Math.max(1, (Date.now() - toMillis(v.createdAt)) / 86_400_000);
      return eng / Math.pow(ageDays + 1, 0.35) + affinity;
    };
    return score(b) - score(a);
  });
}

export interface CreatorAnalyticsSummary {
  totalVideos: number;
  longCount: number;
  shortsCount: number;
  totalViews: number;
  totalLikes: number;
  totalComments: number;
  followersCount: number;
  repliesCount: number;
  monthlyActivity: Array<{ label: string; videos: number; views: number; likes: number }>;
  topVideo: VideoItem | null;
}

export function buildRealCreatorAnalytics(params: {
  authorVideos: VideoItem[];
  followersCount: number;
  metaByVideoId: Record<string, VideoMeta>;
}): CreatorAnalyticsSummary {
  const realVids = params.authorVideos.filter((v) => !v.isShowcase);
  const longCount = realVids.filter((v) => v.kind === 'long').length;
  const shortsCount = realVids.filter((v) => v.kind === 'short').length;
  const totalViews = params.authorVideos.reduce((a, v) => a + v.viewsCount, 0);
  const totalLikes = params.authorVideos.reduce((a, v) => a + v.likesCount, 0);
  const totalComments = params.authorVideos.reduce((a, v) => a + v.commentsCount, 0);
  const repliesCount = realVids.filter((v) => Boolean(params.metaByVideoId[v.id]?.replyToVideoId)).length;

  // Group real videos by YYYY-MM (last 6 buckets with activity)
  const bucketMap = new Map<string, { videos: number; views: number; likes: number }>();
  for (const v of params.authorVideos) {
    const ms = toMillis(v.createdAt);
    if (!ms) continue;
    const d = new Date(ms);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const curr = bucketMap.get(key) || { videos: 0, views: 0, likes: 0 };
    curr.videos += 1;
    curr.views += v.viewsCount;
    curr.likes += v.likesCount;
    bucketMap.set(key, curr);
  }
  const monthlyActivity = Array.from(bucketMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-6)
    .map(([label, stats]) => ({ label, ...stats }));

  const topVideo =
    params.authorVideos.length > 0
      ? [...params.authorVideos].sort((a, b) => b.viewsCount - a.viewsCount)[0]
      : null;

  return {
    totalVideos: params.authorVideos.length,
    longCount,
    shortsCount,
    totalViews,
    totalLikes,
    totalComments,
    followersCount: params.followersCount,
    repliesCount,
    monthlyActivity,
    topVideo,
  };
}

export function buildSubtitlesFromTranscript(
  transcript: string,
  durationSec: number
): SubtitleCue[] {
  const clean = transcript.trim();
  if (!clean) return [];
  const sentences = clean
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 40);
  if (sentences.length === 0) return [];
  const totalDur = Math.max(sentences.length * 2, Math.min(18000, Math.round(durationSec || 30)));
  const step = totalDur / sentences.length;
  return sentences.map((text, idx) => ({
    startSec: Math.round(idx * step),
    endSec: Math.max(Math.round(idx * step) + 1, Math.round((idx + 1) * step)),
    text: text.slice(0, 180),
  }));
}
