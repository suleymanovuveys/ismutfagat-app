import type { VideoComment } from '../types';
import { toMillis } from './mediaUtils';

const STORAGE_KEY = 'ismutfagat_local_social_v1';

interface UserEdgeState {
  likedIds: string[];
  subscribedIds: string[];
  followingIds: string[];
  savedVideoIds: string[];
}

interface LocalSocialData {
  byUser: Record<string, UserEdgeState>;
  likeDeltas: Record<string, number>;
  subDeltas: Record<string, number>;
  followDeltas: Record<string, number>;
  commentsByVideo: Record<string, VideoComment[]>;
}

const EMPTY_USER: UserEdgeState = {
  likedIds: [],
  subscribedIds: [],
  followingIds: [],
  savedVideoIds: [],
};

function readStore(): LocalSocialData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { byUser: {}, likeDeltas: {}, subDeltas: {}, followDeltas: {}, commentsByVideo: {} };
    }
    const parsed = JSON.parse(raw) as Partial<LocalSocialData>;
    return {
      byUser: parsed.byUser && typeof parsed.byUser === 'object' ? parsed.byUser : {},
      likeDeltas: parsed.likeDeltas && typeof parsed.likeDeltas === 'object' ? parsed.likeDeltas : {},
      subDeltas: parsed.subDeltas && typeof parsed.subDeltas === 'object' ? parsed.subDeltas : {},
      followDeltas:
        parsed.followDeltas && typeof parsed.followDeltas === 'object' ? parsed.followDeltas : {},
      commentsByVideo:
        parsed.commentsByVideo && typeof parsed.commentsByVideo === 'object'
          ? parsed.commentsByVideo
          : {},
    };
  } catch {
    return { byUser: {}, likeDeltas: {}, subDeltas: {}, followDeltas: {}, commentsByVideo: {} };
  }
}

function writeStore(data: LocalSocialData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

function getUserState(data: LocalSocialData, uid: string): UserEdgeState {
  const existing = data.byUser[uid];
  if (!existing) return { ...EMPTY_USER, likedIds: [], subscribedIds: [], followingIds: [], savedVideoIds: [] };
  return {
    likedIds: Array.isArray(existing.likedIds) ? existing.likedIds : [],
    subscribedIds: Array.isArray(existing.subscribedIds) ? existing.subscribedIds : [],
    followingIds: Array.isArray(existing.followingIds) ? existing.followingIds : [],
    savedVideoIds: Array.isArray(existing.savedVideoIds) ? existing.savedVideoIds : [],
  };
}

export function loadLocalUserEdges(uid: string): {
  likedIds: string[];
  subscribedIds: string[];
  followingIds: string[];
  savedVideoIds: string[];
  likeDeltas: Record<string, number>;
  subDeltas: Record<string, number>;
  followDeltas: Record<string, number>;
} {
  const data = readStore();
  const user = getUserState(data, uid);
  return {
    ...user,
    likeDeltas: data.likeDeltas,
    subDeltas: data.subDeltas,
    followDeltas: data.followDeltas,
  };
}

export function loadAllLocalDeltas(): {
  likeDeltas: Record<string, number>;
  subDeltas: Record<string, number>;
  followDeltas: Record<string, number>;
} {
  const data = readStore();
  return {
    likeDeltas: data.likeDeltas,
    subDeltas: data.subDeltas,
    followDeltas: data.followDeltas,
  };
}

export function persistLocalLike(uid: string, videoId: string, liked: boolean): Record<string, number> {
  const data = readStore();
  const user = getUserState(data, uid);
  const wasLiked = user.likedIds.includes(videoId);
  const set = new Set(user.likedIds);
  if (liked) set.add(videoId);
  else set.delete(videoId);
  user.likedIds = Array.from(set).slice(-500);
  data.byUser[uid] = user;

  if (wasLiked !== liked) {
    const nextDelta = (data.likeDeltas[videoId] || 0) + (liked ? 1 : -1);
    if (nextDelta === 0) delete data.likeDeltas[videoId];
    else data.likeDeltas[videoId] = nextDelta;
  }
  writeStore(data);
  return { ...data.likeDeltas };
}

export function persistLocalSubscribe(
  uid: string,
  channelId: string,
  subscribed: boolean
): Record<string, number> {
  const data = readStore();
  const user = getUserState(data, uid);
  const wasSub = user.subscribedIds.includes(channelId);
  const set = new Set(user.subscribedIds);
  if (subscribed) set.add(channelId);
  else set.delete(channelId);
  user.subscribedIds = Array.from(set).slice(-500);
  data.byUser[uid] = user;

  if (wasSub !== subscribed) {
    const nextDelta = (data.subDeltas[channelId] || 0) + (subscribed ? 1 : -1);
    if (nextDelta === 0) delete data.subDeltas[channelId];
    else data.subDeltas[channelId] = nextDelta;
  }
  writeStore(data);
  return { ...data.subDeltas };
}

export function persistLocalFollow(
  uid: string,
  targetUid: string,
  following: boolean
): Record<string, number> {
  const data = readStore();
  const user = getUserState(data, uid);
  const wasFollowing = user.followingIds.includes(targetUid);
  const set = new Set(user.followingIds);
  if (following) set.add(targetUid);
  else set.delete(targetUid);
  user.followingIds = Array.from(set).slice(-500);
  data.byUser[uid] = user;

  if (wasFollowing !== following) {
    const nextDelta = (data.followDeltas[targetUid] || 0) + (following ? 1 : -1);
    if (nextDelta === 0) delete data.followDeltas[targetUid];
    else data.followDeltas[targetUid] = nextDelta;
  }
  writeStore(data);
  return { ...data.followDeltas };
}

export function persistLocalSavedVideo(uid: string, videoId: string, saved: boolean): void {
  const data = readStore();
  const user = getUserState(data, uid);
  const set = new Set(user.savedVideoIds);
  if (saved) set.add(videoId);
  else set.delete(videoId);
  user.savedVideoIds = Array.from(set).slice(-200);
  data.byUser[uid] = user;
  writeStore(data);
}

export function loadLocalComments(videoId: string): VideoComment[] {
  const data = readStore();
  const list = data.commentsByVideo[videoId];
  return Array.isArray(list) ? list : [];
}

export function persistLocalComment(comment: VideoComment): void {
  const data = readStore();
  const existing = Array.isArray(data.commentsByVideo[comment.videoId])
    ? data.commentsByVideo[comment.videoId]
    : [];
  const next = [comment, ...existing.filter((c) => c.id !== comment.id)].slice(0, 120);
  data.commentsByVideo[comment.videoId] = next;
  writeStore(data);
}

export function removeLocalComment(videoId: string, commentId: string): void {
  const data = readStore();
  const existing = data.commentsByVideo[videoId];
  if (!Array.isArray(existing)) return;
  data.commentsByVideo[videoId] = existing.filter((c) => c.id !== commentId);
  writeStore(data);
}

export function mergeComments(remote: VideoComment[], local: VideoComment[]): VideoComment[] {
  if (local.length === 0) return remote;
  const byId = new Map<string, VideoComment>();
  for (const c of local) byId.set(c.id, c);
  for (const c of remote) byId.set(c.id, c);
  return Array.from(byId.values()).sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
}
