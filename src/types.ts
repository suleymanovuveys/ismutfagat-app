import type { Timestamp } from 'firebase/firestore';

export type NavTab = 'home' | 'shorts' | 'messages' | 'uveysai' | 'channels';
export type ActiveView = NavTab | 'profile' | 'notifications' | 'settings' | 'explore';

export interface PublicProfile {
  uid: string;
  displayName: string;
  handle: string;
  bio: string;
  avatarUrl: string;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  createdAt?: Timestamp | number;
  updatedAt?: Timestamp | number;
  isShowcase?: boolean;
}

export interface UserPrivate {
  uid: string;
  email: string;
  savedVideoIds: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ChannelItem {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerAvatarUrl: string;
  name: string;
  handle: string;
  description: string;
  bannerUrl: string;
  avatarUrl: string;
  subscribersCount: number;
  videosCount: number;
  createdAt?: Timestamp | number;
  updatedAt?: Timestamp | number;
  isShowcase?: boolean;
}

export type VideoKind = 'long' | 'short';
export type StorageMode = 'url' | 'inline' | 'local' | 'showcase';

export interface VideoChapter {
  timeSec: number;
  label: string;
}

export interface VideoItem {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string;
  channelId: string;
  channelName: string;
  kind: VideoKind;
  title: string;
  description: string;
  category: string;
  durationSec: number; // long: 1..18000 (5h), short: 1..300 (5m)
  thumbnailUrl: string;
  mediaUrl: string;
  storageMode: StorageMode;
  viewsCount: number;
  likesCount: number;
  commentsCount: number;
  createdAt?: Timestamp | number;
  updatedAt?: Timestamp | number;
  chapters?: VideoChapter[];
  isShowcase?: boolean;
}

export interface VideoComment {
  id: string;
  videoId: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string;
  text: string;
  createdAt?: Timestamp | number;
}

export interface ProfilePost {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string;
  mediaType: 'photo' | 'video';
  mediaUrl: string;
  thumbnailUrl: string;
  caption: string;
  likesCount: number;
  createdAt?: Timestamp | number;
  isShowcase?: boolean;
}

export type StorySurfaceTheme = 'obsidian' | 'charcoal' | 'silver' | 'ivory';

export interface StoryItem {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string;
  mediaType: 'text' | 'photo';
  text: string;
  mediaUrl: string;
  surfaceTheme: StorySurfaceTheme;
  createdAt?: Timestamp | number;
  expiresAtMs: number;
  isShowcase?: boolean;
}

export type MessageType = 'text' | 'photo' | 'video' | 'voice';

export interface ConversationItem {
  id: string;
  participantIds: [string, string];
  participantAName: string;
  participantAAvatar: string;
  participantBName: string;
  participantBAvatar: string;
  lastMessageText: string;
  lastMessageType: MessageType;
  lastMessageSenderId: string;
  lastMessageAt?: Timestamp | number;
  createdAt?: Timestamp | number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  type: MessageType;
  text: string;
  mediaUrl: string;
  durationSec: number;
  waveform: number[];
  storageMode: 'none' | 'url' | 'inline' | 'local';
  readBy: string[];
  createdAt?: Timestamp | number;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  actorId: string;
  actorName: string;
  actorAvatarUrl: string;
  type: 'follow' | 'subscribe' | 'like' | 'comment' | 'message' | 'warning';
  summary: string;
  targetRoute: ActiveView;
  targetId: string;
  read: boolean;
  createdAt?: Timestamp | number;
}

// ============================================================
// QaimZəki Viral Social Network Upgrade Types
// ============================================================

export interface ChallengeItem {
  id: string;
  creatorId: string;
  creatorName: string;
  creatorAvatarUrl: string;
  title: string;
  description: string;
  hashtag: string;
  weekKey: string;
  status: 'active' | 'closed';
  winnerEntryId: string;
  winnerAuthorName: string;
  entriesCount: number;
  createdAt?: Timestamp | number;
  updatedAt?: Timestamp | number;
}

export interface ChallengeEntry {
  id: string;
  challengeId: string;
  videoId: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string;
  videoTitle: string;
  thumbnailUrl: string;
  votesCount: number;
  createdAt?: Timestamp | number;
}

export interface PollItem {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string;
  question: string;
  options: string[];
  optionVotes: number[];
  totalVotes: number;
  status: 'active' | 'closed';
  createdAt?: Timestamp | number;
  updatedAt?: Timestamp | number;
}

export interface PollVoteRecord {
  id: string;
  pollId: string;
  userId: string;
  optionIndex: number;
  createdAt?: Timestamp | number;
}

export type QuestionStatus = 'pending' | 'answered' | 'hidden';
export type QuestionAnswerMediaType = 'none' | 'photo' | 'video';

export interface QuestionItem {
  id: string;
  recipientId: string;
  senderId: string;
  senderName: string;
  isAnonymous: boolean;
  questionText: string;
  answerText: string;
  answerMediaType: QuestionAnswerMediaType;
  answerMediaUrl: string;
  status: QuestionStatus;
  isPublic: boolean;
  createdAt?: Timestamp | number;
  updatedAt?: Timestamp | number;
}

export type CommunityVisibility = 'public' | 'private';
export type CommunityMemberRole = 'owner' | 'moderator' | 'member';

export interface CommunityItem {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  description: string;
  category: string;
  visibility: CommunityVisibility;
  avatarUrl: string;
  membersCount: number;
  postsCount: number;
  createdAt?: Timestamp | number;
  updatedAt?: Timestamp | number;
}

export interface CommunityMember {
  id: string;
  communityId: string;
  userId: string;
  userName: string;
  userAvatarUrl: string;
  role: CommunityMemberRole;
  createdAt?: Timestamp | number;
}

export interface CommunityPost {
  id: string;
  communityId: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string;
  text: string;
  videoId: string;
  mediaUrl: string;
  createdAt?: Timestamp | number;
}

export type ProfileThemeId = 'obsidian' | 'midnight' | 'graphite' | 'alabaster';
export type ProfileLayoutId = 'grid' | 'showcase' | 'compact';
export type ProfileAccentId = 'silver' | 'cyan' | 'emerald' | 'amber';

export interface ProfileSettings {
  uid: string;
  theme: ProfileThemeId;
  layout: ProfileLayoutId;
  accentColor: ProfileAccentId;
  questionBoxOpen: boolean;
  memoriesPrivate: boolean;
  showStats: boolean;
  videoReplyAllowed: boolean;
  country: string;
  updatedAt?: Timestamp | number;
}

export interface SubtitleCue {
  startSec: number;
  endSec: number;
  text: string;
}

export interface VideoMeta {
  videoId: string;
  authorId: string;
  hashtags: string[];
  transcript: string;
  subtitles: SubtitleCue[];
  replyToVideoId: string;
  replyToTitle: string;
  replyToAuthorName: string;
  collabWithUid: string;
  collabWithName: string;
  collabStatus: 'none' | 'pending' | 'accepted';
  memoryResharedFromId: string;
  updatedAt?: Timestamp | number;
}

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  category: 'creator' | 'community' | 'challenge' | 'social';
  unlocked: boolean;
  progress: number;
  target: number;
}

