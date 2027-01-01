import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  Check,
  Copy,
  CornerUpLeft,
  Download,
  Flag,
  Heart,
  Link2,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Music2,
  Play,
  Plus,
  Search,
  Send,
  Share2,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { PublicProfile, VideoComment, VideoItem, VideoMeta } from '../types';
import { type AppLang, t } from '../lib/i18n';
import {
  formatCompactCount,
  formatDuration,
  formatRelativeTime,
  loadLocalMediaBlobUrl,
  parseVideoSourceUrl,
} from '../lib/mediaUtils';
import {
  downloadVideoOffline,
  getOfflineVideoBlobUrl,
} from '../lib/offlineVideos';
import { Avatar } from './Avatar';
import { getSceneVariant } from './HomeView';
import { SceneArtwork } from './SceneArtwork';
import { VerificationTick } from './VerificationTick';

interface ShortsViewProps {
  videos: VideoItem[];
  lang: AppLang;
  profiles: PublicProfile[];
  videoMetaById?: Record<string, VideoMeta>;
  likedIds: Set<string>;
  followingIds: Set<string>;
  savedVideoIds?: string[];
  currentUid: string | null;
  commentsByVideo: Record<string, VideoComment[]>;
  soundVideoSeed: VideoItem | null;
  initialShortId?: string | null;
  onClearInitialShort?: () => void;
  onClearSoundSeed: () => void;
  onLoadComments: (videoId: string) => void;
  onToggleLike: (video: VideoItem) => void;
  onToggleSave?: (video: VideoItem) => void;
  onToggleFollow: (targetUid: string) => void;
  onAddComment: (video: VideoItem, text: string) => Promise<void>;
  onOpenProfile: (uid: string) => void;
  onOpenSearch: () => void;
  onPlayVideo?: (video: VideoItem) => void;
  onShootWithSound: () => void;
  onReplyWithVideo?: (video: VideoItem) => void;
  onReportVideo?: (video: VideoItem) => void;
  isAdmin?: boolean;
  onAdminAction?: (target: {
    mode: 'warn' | 'delete';
    targetType: 'video' | 'short' | 'channel';
    targetId: string;
    targetLabel: string;
    recipientId: string;
  }) => void;
  onNotify?: (msg: string) => void;
  onBack?: () => void;
}

const ShortVideoMedia: React.FC<{
  src: string;
  title: string;
  poster?: string;
  active: boolean;
  playing: boolean;
  muted: boolean;
  preloadMode: 'auto' | 'metadata' | 'none';
  onTogglePlay: () => void;
  onProgress: (sec: number) => void;
  onDuration?: (sec: number) => void;
  onAutoMuted: () => void;
  onPlayStateChange?: (isPlaying: boolean) => void;
  onErrorFallback?: () => void;
}> = ({
  src,
  title,
  poster,
  active,
  playing,
  muted,
  preloadMode,
  onTogglePlay,
  onProgress,
  onDuration,
  onAutoMuted,
  onPlayStateChange,
  onErrorFallback,
}) => {
  const ref = useRef<HTMLVideoElement>(null);
  const onAutoMutedRef = useRef(onAutoMuted);
  const onPlayStateChangeRef = useRef(onPlayStateChange);
  const onDurationRef = useRef(onDuration);
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);
  useEffect(() => {
    onAutoMutedRef.current = onAutoMuted;
  }, [onAutoMuted]);
  useEffect(() => {
    onPlayStateChangeRef.current = onPlayStateChange;
  }, [onPlayStateChange]);
  useEffect(() => {
    onDurationRef.current = onDuration;
  }, [onDuration]);
  const lastProgressSentRef = useRef(-1);
  const [buffering, setBuffering] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const parsed = useMemo(() => parseVideoSourceUrl(src), [src]);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  useEffect(() => {
    const el = ref.current;
    if (el) el.muted = muted;
  }, [muted]);

  useEffect(() => {
    if (parsed.kind !== 'direct') return;
    const el = ref.current;
    if (!el) return;
    let cancelled = false;
    if (active && playing && !failed) {
      el.play().catch(() => {
        if (cancelled || !activeRef.current) return;
        el.muted = true;
        onAutoMutedRef.current();
        el.play().catch(() => {});
      });
    } else {
      el.pause();
    }
    return () => {
      cancelled = true;
    };
  }, [parsed.kind, src, active, playing, failed, retryKey]);

  if (failed || parsed.kind !== 'direct') {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full h-full bg-black/90 flex flex-col items-center justify-center text-center px-6 gap-2.5"
      >
        <AlertCircle className="w-8 h-8 text-amber-300" />
        <p className="text-sm font-semibold text-white">Video açıla bilmədi</p>
        <p className="text-xs text-white/70">Video faylı yüklənə bilmədi və ya bağlantı kəsildi.</p>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setFailed(false);
            setRetryKey((k) => k + 1);
          }}
          className="mt-1 px-4 py-1.5 rounded-full bg-white text-[#0a0e17] text-xs font-bold cursor-pointer"
        >
          Yenidən yoxla
        </button>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-black">
      <video
        key={`${parsed.src}_${retryKey}`}
        ref={ref}
        src={parsed.src}
        title={title}
        poster={poster || undefined}
        loop
        autoPlay={active}
        muted={muted}
        playsInline
        preload={preloadMode}
        onClick={onTogglePlay}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            onDurationRef.current?.(d);
          }
        }}
        onPlay={() => {
          if (activeRef.current) onPlayStateChangeRef.current?.(true);
        }}
        onPause={() => {
          if (activeRef.current) onPlayStateChangeRef.current?.(false);
        }}
        onWaiting={() => setBuffering(true)}
        onPlaying={() => {
          setBuffering(false);
          if (activeRef.current) onPlayStateChangeRef.current?.(true);
        }}
        onCanPlay={() => setBuffering(false)}
        onTimeUpdate={(e) => {
          if (!activeRef.current) return;
          const tNow = e.currentTarget.currentTime;
          if (Math.abs(tNow - lastProgressSentRef.current) >= 0.25 || tNow < 0.2) {
            lastProgressSentRef.current = tNow;
            onProgress(tNow);
          }
        }}
        onError={() => {
          setBuffering(false);
          if (onErrorFallback) {
            onErrorFallback();
          } else {
            setFailed(true);
          }
        }}
        className="w-full h-full object-cover cursor-pointer"
      />
      {active && buffering && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="w-11 h-11 rounded-full bg-black/50 backdrop-blur-sm flex items-center justify-center">
            <Loader2 className="w-5 h-5 text-white animate-spin" />
          </div>
        </div>
      )}
    </div>
  );
};

export const ShortsView: React.FC<ShortsViewProps> = ({
  videos,
  lang,
  profiles,
  videoMetaById = {},
  likedIds,
  followingIds,
  savedVideoIds = [],
  currentUid,
  commentsByVideo,
  soundVideoSeed,
  initialShortId,
  onClearInitialShort,
  onClearSoundSeed,
  onLoadComments,
  onToggleLike,
  onToggleSave,
  onToggleFollow,
  onAddComment,
  onOpenProfile,
  onOpenSearch,
  onPlayVideo,
  onShootWithSound,
  onReplyWithVideo,
  onReportVideo,
  isAdmin = false,
  onAdminAction,
  onNotify,
  onBack,
}) => {
  const s = t(lang);
  const shorts = useMemo(() => videos.filter((v) => v.kind === 'short'), [videos]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [progressSec, setProgressSec] = useState(0);
  const [commentVideo, setCommentVideo] = useState<VideoItem | null>(null);
  const [shareVideo, setShareVideo] = useState<VideoItem | null>(null);
  const [soundPageVideo, setSoundPageVideo] = useState<VideoItem | null>(soundVideoSeed);
  const [soundTab, setSoundTab] = useState<'shorts' | 'main'>('shorts');
  const [commentInput, setCommentInput] = useState('');
  const [copiedId, setCopiedId] = useState<'link' | 'copy' | null>(null);
  const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({});
  const [missingLocalIds, setMissingLocalIds] = useState<Record<string, boolean>>({});
  const [realDurations, setRealDurations] = useState<Record<string, number>>({});
  const resolvedUrlsRef = useRef<Record<string, string>>({});
  const missingLocalIdsRef = useRef<Record<string, boolean>>({});
  const fallbackTriedRef = useRef<Set<string>>(new Set());
  const mountedRef = useRef(true);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const handleShortErrorFallback = React.useCallback(async (videoId: string) => {
    if (fallbackTriedRef.current.has(videoId)) {
      if (mountedRef.current) setMissingLocalIds((prev) => ({ ...prev, [videoId]: true }));
      return;
    }
    fallbackTriedRef.current.add(videoId);
    const offlineUrl = await getOfflineVideoBlobUrl(videoId);
    if (!mountedRef.current) {
      if (offlineUrl) URL.revokeObjectURL(offlineUrl);
      return;
    }
    if (offlineUrl) {
      setResolvedUrls((prev) => {
        const old = prev[videoId];
        if (old && old !== offlineUrl && old.startsWith('blob:')) URL.revokeObjectURL(old);
        return { ...prev, [videoId]: offlineUrl };
      });
      setMissingLocalIds((prev) => ({ ...prev, [videoId]: false }));
      return;
    }
    const localUrl = await loadLocalMediaBlobUrl(videoId);
    if (!mountedRef.current) {
      if (localUrl) URL.revokeObjectURL(localUrl);
      return;
    }
    if (localUrl) {
      setResolvedUrls((prev) => {
        const old = prev[videoId];
        if (old && old !== localUrl && old.startsWith('blob:')) URL.revokeObjectURL(old);
        return { ...prev, [videoId]: localUrl };
      });
      setMissingLocalIds((prev) => ({ ...prev, [videoId]: false }));
      return;
    }
    setMissingLocalIds((prev) => ({ ...prev, [videoId]: true }));
  }, []);

  useEffect(() => {
    resolvedUrlsRef.current = resolvedUrls;
  }, [resolvedUrls]);

  useEffect(() => {
    missingLocalIdsRef.current = missingLocalIds;
  }, [missingLocalIds]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      Object.values(resolvedUrlsRef.current).forEach((u) => {
        if (u.startsWith('blob:')) URL.revokeObjectURL(u);
      });
    };
  }, []);

  useEffect(() => {
    if (soundVideoSeed) {
      setSoundPageVideo(soundVideoSeed);
    }
  }, [soundVideoSeed]);

  // Jump directly to clicked Short from Home/Channel
  useEffect(() => {
    if (!initialShortId || shorts.length === 0) return;
    const idx = shorts.findIndex((sh) => sh.id === initialShortId);
    if (idx >= 0) {
      setActiveIndex(idx);
      requestAnimationFrame(() => {
        const el = scrollerRef.current;
        if (el) el.scrollTo({ top: idx * el.clientHeight, behavior: 'auto' });
      });
    }
    onClearInitialShort?.();
  }, [initialShortId, shorts, onClearInitialShort]);

  const activeShort = shorts[activeIndex];

  useEffect(() => {
    if (!activeShort) return;
    setProgressSec(0);
    setPlaying(true);
    let cancelled = false;
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (
      (activeShort.storageMode === 'local' || isOffline) &&
      !resolvedUrlsRef.current[activeShort.id] &&
      !missingLocalIdsRef.current[activeShort.id]
    ) {
      getOfflineVideoBlobUrl(activeShort.id).then((offlineUrl) => {
        if (cancelled) {
          if (offlineUrl) URL.revokeObjectURL(offlineUrl);
          return;
        }
        if (offlineUrl) {
          setResolvedUrls((prev) => ({ ...prev, [activeShort.id]: offlineUrl }));
          return;
        }
        if (activeShort.storageMode === 'local') {
          loadLocalMediaBlobUrl(activeShort.id).then((url) => {
            if (cancelled) {
              if (url) URL.revokeObjectURL(url);
              return;
            }
            if (url) {
              setResolvedUrls((prev) => ({ ...prev, [activeShort.id]: url }));
            } else {
              setMissingLocalIds((prev) => ({ ...prev, [activeShort.id]: true }));
            }
          });
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [activeShort]);

  useEffect(() => {
    if (!activeShort || !playing || soundPageVideo) return;
    const hasReal = Boolean(activeShort.mediaUrl) || Boolean(resolvedUrls[activeShort.id]);
    if (hasReal || missingLocalIds[activeShort.id]) return;
    const dur = Math.min(600, Math.max(1, activeShort.durationSec));
    const timer = window.setInterval(() => {
      setProgressSec((p) => (p + 1 >= dur ? 0 : p + 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeShort, playing, resolvedUrls, missingLocalIds, soundPageVideo]);

  const handleScroll = () => {
    const el = scrollerRef.current;
    if (!el || el.clientHeight === 0) return;
    const idx = Math.round(el.scrollTop / el.clientHeight);
    if (idx !== activeIndex && idx >= 0 && idx < shorts.length) setActiveIndex(idx);
  };

  // Sound page (← Səs)
  if (soundPageVideo) {
    return (
      <div className="qz-page-enter min-h-[100dvh] bg-[#0a0e17] max-w-lg mx-auto px-4 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-10 space-y-5">
        <div className="flex items-center justify-between">
          <button
            onClick={() => {
              setSoundPageVideo(null);
              onClearSoundSeed();
            }}
            className="flex items-center gap-2 text-sm font-semibold text-white cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>{s.sound}</span>
          </button>
          <button
            onClick={() => setShareVideo(soundPageVideo)}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center text-[#cbd5e1] cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-4">
          <div className="w-20 h-20 rounded-2xl overflow-hidden bg-[#161e2e] border border-white/10 shrink-0 relative keep-white">
            {soundPageVideo.thumbnailUrl ? (
              <img
                src={soundPageVideo.thumbnailUrl}
                alt={soundPageVideo.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <SceneArtwork variant={getSceneVariant(soundPageVideo.id)} />
            )}
            <span className="absolute inset-0 bg-black/30 flex items-center justify-center">
              <Play className="w-6 h-6 text-white" fill="currentColor" />
            </span>
          </div>
          <div className="min-w-0 space-y-1">
            <h1 className="font-display text-base font-bold text-white leading-snug">
              {s.originalSound} – {soundPageVideo.title.slice(0, 28)}
            </h1>
            <p className="text-xs text-[#8b95a7]">{soundPageVideo.authorName}</p>
            <p className="text-xs text-[#6f7b91] tabular-nums">
              {formatDuration(soundPageVideo.durationSec)} · {shorts.length} Shorts
            </p>
          </div>
        </div>

        <button
          onClick={() => {
            setSoundPageVideo(null);
            onClearSoundSeed();
            onShootWithSound();
          }}
          className="w-full min-h-[44px] rounded-full qz-blue-btn text-white text-sm font-semibold cursor-pointer"
        >
          {s.useThisSound}
        </button>

        <div className="grid grid-cols-2 border-b border-white/[0.08]">
          {(['shorts', 'main'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setSoundTab(tab)}
              className={`py-2.5 text-xs font-semibold relative cursor-pointer ${
                soundTab === tab ? 'text-white' : 'text-[#8b95a7]'
              }`}
            >
              {tab === 'shorts' ? s.shortsWithSound : s.mainVideo}
              {soundTab === tab && (
                <span className="absolute bottom-0 inset-x-4 h-[2px] bg-[#2f7cf6]" />
              )}
            </button>
          ))}
        </div>

        {soundTab === 'shorts' ? (
          <div className="grid grid-cols-3 gap-1.5">
            {shorts.map((sh) => (
              <button
                key={sh.id}
                onClick={() => {
                  const idx = shorts.findIndex((x) => x.id === sh.id);
                  if (idx >= 0) setActiveIndex(idx);
                  setSoundPageVideo(null);
                  onClearSoundSeed();
                }}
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
        ) : (
          <button
            onClick={() => {
              if (onPlayVideo) {
                setSoundPageVideo(null);
                onClearSoundSeed();
                onPlayVideo(soundPageVideo);
              }
            }}
            className="w-full p-4 rounded-2xl bg-[#131823] border border-white/[0.08] flex gap-3 items-center text-left hover:border-[#2f7cf6]/50 transition-colors cursor-pointer"
          >
            <div className="w-28 aspect-video rounded-lg overflow-hidden bg-black shrink-0">
              {soundPageVideo.thumbnailUrl ? (
                <img
                  src={soundPageVideo.thumbnailUrl}
                  alt={soundPageVideo.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <SceneArtwork variant={getSceneVariant(soundPageVideo.id)} />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white line-clamp-2">
                {soundPageVideo.title}
              </div>
              <div className="text-xs text-[#8b95a7] mt-1">{soundPageVideo.authorName}</div>
            </div>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="qz-page-enter fixed inset-0 z-30 bg-black flex items-center justify-center overflow-hidden keep-white">
      {/* Clean top overlay bar with Back + Search */}
      <div className="absolute top-0 inset-x-0 z-20 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-4 px-3.5 bg-gradient-to-b from-black/65 via-black/25 to-transparent flex items-center justify-between pointer-events-none">
        <div className="flex items-center gap-2.5">
          {onBack && (
            <button
              onClick={onBack}
              aria-label="Geri qayıt"
              className="pointer-events-auto w-10 h-10 rounded-full bg-black/60 border border-white/15 text-white flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <span className="font-display text-lg font-bold text-white drop-shadow">Shorts</span>
        </div>
        <button
          onClick={onOpenSearch}
          aria-label="Search Shorts"
          className="pointer-events-auto w-10 h-10 rounded-full bg-black/60 border border-white/15 text-white flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
        >
          <Search className="w-4 h-4" />
        </button>
      </div>

      {shorts.length === 0 ? (
        <div className="text-center px-6 space-y-2">
          <p className="text-base font-bold text-white">Hələ Shorts yoxdur</p>
          <p className="text-xs text-white/60">Yeni Shorts paylaşdığın zaman burada görünəcək.</p>
        </div>
      ) : (
        <div
          ref={scrollerRef}
          onScroll={handleScroll}
          className="w-full h-full overflow-y-scroll snap-y snap-mandatory no-scrollbar"
        >
          {shorts.map((short, idx) => {
            const isCurrent = idx === activeIndex;
            const isLiked = likedIds.has(short.id);
            const isFollowing = followingIds.has(short.authorId);
            const dur = Math.min(
              600,
              Math.max(1, realDurations[short.id] || short.durationSec || 1)
            );
            const realUrl = resolvedUrls[short.id] || short.mediaUrl;
            const currentSec = isCurrent ? progressSec : 0;
            const shortMeta = videoMetaById[short.id];
            const activeCue = shortMeta?.subtitles?.find(
              (c) => currentSec >= c.startSec && currentSec <= c.endSec
            );

            return (
              <section
                key={short.id}
                className="w-full h-full snap-start snap-always flex items-center justify-center sm:py-3"
              >
                <div className="relative w-full h-full sm:max-w-[420px] sm:rounded-[26px] overflow-hidden bg-black sm:border sm:border-white/10">
                  {realUrl && !missingLocalIds[short.id] && Math.abs(idx - activeIndex) <= 1 ? (
                    <ShortVideoMedia
                      src={realUrl}
                      title={short.title}
                      poster={short.thumbnailUrl || undefined}
                      active={isCurrent}
                      playing={playing}
                      muted={muted}
                      preloadMode={isCurrent ? 'auto' : 'metadata'}
                      onTogglePlay={() => setPlaying((p) => !p)}
                      onProgress={setProgressSec}
                      onDuration={(sec) =>
                        setRealDurations((prev) =>
                          prev[short.id] && Math.abs(prev[short.id] - sec) < 0.5
                            ? prev
                            : { ...prev, [short.id]: sec }
                        )
                      }
                      onAutoMuted={() => setMuted(true)}
                      onPlayStateChange={setPlaying}
                      onErrorFallback={() => void handleShortErrorFallback(short.id)}
                    />
                  ) : (
                    <div
                      onClick={() => {
                        if (!missingLocalIds[short.id]) setPlaying((p) => !p);
                      }}
                      className={`relative w-full h-full ${missingLocalIds[short.id] ? '' : 'cursor-pointer'}`}
                    >
                      {short.thumbnailUrl ? (
                        <img
                          src={short.thumbnailUrl}
                          alt={short.title}
                          referrerPolicy="no-referrer"
                          className={`w-full h-full object-cover ${
                            missingLocalIds[short.id]
                              ? 'opacity-35 blur-[2px]'
                              : `qz-ambient-play ${isCurrent && playing ? '' : 'qz-ambient-paused'}`
                          }`}
                        />
                      ) : (
                        <div className={missingLocalIds[short.id] ? 'opacity-35 w-full h-full' : 'w-full h-full'}>
                          <SceneArtwork variant={getSceneVariant(short.id)} />
                        </div>
                      )}
                      {missingLocalIds[short.id] && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-8 gap-2.5 bg-black/65">
                          <AlertCircle className="w-8 h-8 text-amber-300" />
                          <p className="text-sm font-bold text-white">
                            Bu video faylı tapılmadı
                          </p>
                          <p className="text-xs text-white/75 leading-relaxed">
                            {short.storageMode === 'local'
                              ? 'Bu video yalnız yükləndiyi cihazda saxlanılıb. Hamının baxması üçün yenidən yükləyin.'
                              : 'Köhnə server faylı silinib və ya bağlantı kəsilib. Yenidən yoxlayın və ya videonu təkrar yükləyin.'}
                          </p>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              fallbackTriedRef.current.delete(short.id);
                              setMissingLocalIds((prev) => ({ ...prev, [short.id]: false }));
                            }}
                            className="mt-1 px-4 py-1.5 rounded-full bg-white text-[#0a0e17] text-xs font-bold cursor-pointer"
                          >
                            Yenidən yoxla
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {isCurrent && !playing && !missingLocalIds[short.id] && (
                    <div className="absolute inset-0 bg-black/25 flex items-center justify-center pointer-events-none">
                      <div className="w-16 h-16 rounded-full bg-black/60 flex items-center justify-center">
                        <Play className="w-8 h-8 text-white ml-0.5" fill="currentColor" />
                      </div>
                    </div>
                  )}

                  {/* Tidy Bottom Info Scrim */}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/92 via-black/45 to-transparent pt-28 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] px-4 pr-20 space-y-2.5">
                    {activeCue && (
                      <div className="inline-block max-w-full px-2.5 py-1 rounded-lg bg-black/80 text-white text-xs font-medium leading-snug">
                        {activeCue.text}
                      </div>
                    )}

                    {(shortMeta?.replyToVideoId || (shortMeta?.collabWithName && shortMeta.collabStatus !== 'none')) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {shortMeta.replyToVideoId && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/55 text-[10px] font-semibold text-white">
                            <CornerUpLeft className="w-3 h-3" />
                            <span>@{shortMeta.replyToAuthorName || 'video'}</span>
                          </span>
                        )}
                        {shortMeta.collabWithName && shortMeta.collabStatus !== 'none' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/55 text-[10px] font-semibold text-white">
                            <Users className="w-3 h-3" />
                            <span>{shortMeta.collabWithName}</span>
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => onOpenProfile(short.authorId)}
                        className="flex items-center gap-2 min-w-0 cursor-pointer"
                      >
                        <Avatar src={short.authorAvatarUrl} name={short.authorName} size="xs" />
                        <span className="text-[13.5px] font-bold text-white truncate drop-shadow">
                          {short.authorName}
                        </span>
                        <VerificationTick
                          count={profiles.find((p) => p.uid === short.authorId)?.followersCount ?? 0}
                          size="xs"
                        />
                      </button>
                      {short.authorId !== currentUid && (
                        <button
                          onClick={() => onToggleFollow(short.authorId)}
                          className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer shrink-0 ${
                            isFollowing
                              ? 'bg-white/15 border border-white/25 text-white'
                              : 'bg-white text-[#0a0e17]'
                          }`}
                        >
                          {isFollowing ? s.following : s.follow}
                        </button>
                      )}
                    </div>

                    <p className="text-[13px] text-white/95 leading-snug line-clamp-2 drop-shadow">
                      {short.title}
                    </p>

                    <button
                      onClick={() => setSoundPageVideo(short)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 border border-white/15 text-[11px] text-white/90 cursor-pointer max-w-full"
                    >
                      <Music2 className="w-3 h-3 shrink-0" />
                      <span className="truncate">
                        {s.originalSound} · {short.authorName}
                      </span>
                    </button>
                  </div>

                  {/* Clean Right Action Rail */}
                  <div className="absolute right-3 bottom-[max(1.5rem,env(safe-area-inset-bottom,0px))] flex flex-col items-center gap-3.5">
                    <div className="relative mb-1">
                      <button
                        onClick={() => onOpenProfile(short.authorId)}
                        className="block rounded-full ring-2 ring-white/40 cursor-pointer"
                      >
                        <Avatar src={short.authorAvatarUrl} name={short.authorName} size="md" />
                      </button>
                      {!isFollowing && short.authorId !== currentUid && (
                        <button
                          onClick={() => onToggleFollow(short.authorId)}
                          aria-label="Follow"
                          className="w-5 h-5 rounded-full qz-blue-btn text-white flex items-center justify-center absolute -bottom-2 left-1/2 -translate-x-1/2 border border-black cursor-pointer"
                        >
                          <Plus className="w-3 h-3" strokeWidth={3} />
                        </button>
                      )}
                    </div>

                    <button
                      onClick={() => onToggleLike(short)}
                      className="flex flex-col items-center gap-1 text-white cursor-pointer"
                    >
                      <div className="w-11 h-11 rounded-full bg-black/55 border border-white/10 flex items-center justify-center active:scale-90 transition-transform">
                        <Heart
                          className={`w-5 h-5 ${isLiked ? 'text-rose-500' : 'text-white'}`}
                          fill={isLiked ? '#f43f5e' : 'none'}
                        />
                      </div>
                      <span className="text-[11px] font-semibold tabular-nums drop-shadow">
                        {formatCompactCount(short.likesCount)}
                      </span>
                    </button>

                    <button
                      onClick={() => {
                        setCommentVideo(short);
                        onLoadComments(short.id);
                      }}
                      className="flex flex-col items-center gap-1 text-white cursor-pointer"
                    >
                      <div className="w-11 h-11 rounded-full bg-black/55 border border-white/10 flex items-center justify-center active:scale-90 transition-transform">
                        <MessageCircle className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-semibold tabular-nums drop-shadow">
                        {formatCompactCount(
                          Math.max(short.commentsCount || 0, (commentsByVideo[short.id] || []).length)
                        )}
                      </span>
                    </button>

                    <button
                      onClick={() => setShareVideo(short)}
                      className="flex flex-col items-center gap-1 text-white cursor-pointer"
                    >
                      <div className="w-11 h-11 rounded-full bg-black/55 border border-white/10 flex items-center justify-center active:scale-90 transition-transform">
                        <Share2 className="w-5 h-5" />
                      </div>
                      <span className="text-[10px] font-semibold drop-shadow">{s.share}</span>
                    </button>

                    {onReplyWithVideo && (
                      <button
                        onClick={() => onReplyWithVideo(short)}
                        className="flex flex-col items-center gap-1 text-white cursor-pointer"
                      >
                        <div className="w-11 h-11 rounded-full bg-black/55 border border-white/10 flex items-center justify-center active:scale-90 transition-transform">
                          <CornerUpLeft className="w-5 h-5" />
                        </div>
                        <span className="text-[10px] font-semibold drop-shadow">Cavab</span>
                      </button>
                    )}

                    <button
                      onClick={() => setMuted((m) => !m)}
                      aria-label="Mute"
                      className="w-10 h-10 rounded-full bg-black/55 border border-white/10 flex items-center justify-center text-white cursor-pointer active:scale-90 transition-transform"
                    >
                      {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>

                    <button
                      onClick={() => setSoundPageVideo(short)}
                      aria-label="Sound"
                      className={`w-9 h-9 rounded-full overflow-hidden border-2 border-white/60 cursor-pointer mt-0.5 ${
                        isCurrent && playing ? 'qz-spin-slow' : ''
                      }`}
                    >
                      {short.thumbnailUrl ? (
                        <img src={short.thumbnailUrl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <SceneArtwork variant={getSceneVariant(short.id)} />
                      )}
                    </button>
                  </div>

                  {/* Thin Edge-to-Edge Progress Bar */}
                  <div className="absolute bottom-0 inset-x-0 h-[3px] bg-white/20">
                    <div
                      className="h-full bg-[#38bdf8] transition-[width] duration-300"
                      style={{ width: `${Math.min(100, (currentSec / dur) * 100)}%` }}
                    />
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Comments bottom sheet */}
      {commentVideo && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-end justify-center"
          onClick={() => setCommentVideo(null)}
        >
          <div
            className="w-full max-w-md max-h-[68vh] bg-[#121826] border-t border-white/10 rounded-t-[24px] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-2.5 pb-3 px-4 border-b border-white/[0.08] flex flex-col items-center gap-2 relative">
              <div className="w-10 h-1 bg-white/20 rounded-full" />
              <span className="text-sm font-bold text-white tabular-nums">
                {Math.max(
                  commentVideo.commentsCount || 0,
                  (commentsByVideo[commentVideo.id] || []).length
                )}{' '}
                {s.comments}
              </span>
              <button
                onClick={() => setCommentVideo(null)}
                className="absolute right-3 top-4 text-[#8b95a7] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {(commentsByVideo[commentVideo.id] || []).map((c) => (
                <div key={c.id} className="flex items-start gap-3">
                  <Avatar src={c.authorAvatarUrl} name={c.authorName} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs">
                      <span className="font-semibold text-white">{c.authorName}</span>
                      <span className="text-[#6f7b91] ml-1.5">{formatRelativeTime(c.createdAt)}</span>
                    </div>
                    <p className="text-sm text-[#e2e8f0] mt-0.5">{c.text}</p>
                  </div>
                </div>
              ))}
              {(commentsByVideo[commentVideo.id] || []).length === 0 && (
                <p className="text-center text-xs text-[#8b95a7] py-8">{s.firstComment}</p>
              )}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!commentInput.trim()) return;
                await onAddComment(commentVideo, commentInput.trim());
                setCommentInput('');
              }}
              className="p-3 border-t border-white/[0.08] flex items-center gap-2 pb-safe"
            >
              <input
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                placeholder={s.addComment}
                className="flex-1 min-h-[40px] px-4 rounded-full bg-[#1a2234] text-sm text-white placeholder:text-[#6f7b91] focus:outline-none"
              />
              <button
                type="submit"
                className="w-10 h-10 rounded-full qz-blue-btn text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Share bottom sheet */}
      {shareVideo && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-end justify-center"
          onClick={() => setShareVideo(null)}
        >
          <div
            className="w-full max-w-md bg-[#121826] border-t border-white/10 rounded-t-[24px] p-5 pb-safe space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-white/20 rounded-full mx-auto" />
            <h3 className="text-sm font-bold text-center text-white">{s.share}</h3>

            {isAdmin && onAdminAction && (
              <div className="flex items-center gap-2 rounded-xl bg-amber-500/10 border border-amber-500/25 p-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const target = shareVideo;
                    setShareVideo(null);
                    onAdminAction({
                      mode: 'warn',
                      targetType: 'short',
                      targetId: target.id,
                      targetLabel: target.title,
                      recipientId: target.authorId,
                    });
                  }}
                  className="flex-1 h-9 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>Admin uyarı</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = shareVideo;
                    setShareVideo(null);
                    onAdminAction({
                      mode: 'delete',
                      targetType: 'short',
                      targetId: target.id,
                      targetLabel: target.title,
                      recipientId: target.authorId,
                    });
                  }}
                  className="flex-1 h-9 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Admin sil</span>
                </button>
              </div>
            )}

            <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1">
              {profiles.slice(0, 4).map((p) => (
                <button
                  key={p.uid}
                  onClick={() => setShareVideo(null)}
                  className="flex flex-col items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Avatar src={p.avatarUrl} name={p.displayName} size="md" />
                  <span className="text-[11px] text-[#cbd5e1]">{p.displayName.split(' ')[0]}</span>
                </button>
              ))}
              <button
                onClick={() => setShareVideo(null)}
                className="flex flex-col items-center gap-1 shrink-0 cursor-pointer"
              >
                <div className="w-11 h-11 rounded-full bg-[#1d2638] border border-white/15 flex items-center justify-center text-white">
                  <Plus className="w-5 h-5" />
                </div>
                <span className="text-[11px] text-[#8b95a7]">{s.more}</span>
              </button>
            </div>

            <div className="grid grid-cols-4 gap-3 text-center">
              {(
                [
                  { id: 'msg', label: s.messages, icon: MessageCircle },
                  {
                    id: 'link',
                    label: copiedId === 'link' ? 'Kopyalandı' : s.link,
                    icon: copiedId === 'link' ? Check : Link2,
                  },
                  { id: 'download', label: s.download, icon: Download },
                  {
                    id: 'save',
                    label: savedVideoIds.includes(shareVideo.id) ? s.saved : s.save,
                    icon: Bookmark,
                  },
                  { id: 'sound', label: s.useSound, icon: Music2 },
                  { id: 'report', label: s.report, icon: Flag },
                  {
                    id: 'copy',
                    label: copiedId === 'copy' ? 'Kopyalandı' : s.copy,
                    icon: copiedId === 'copy' ? Check : Copy,
                  },
                  { id: 'more', label: s.more, icon: MoreHorizontal },
                ] as const
              ).map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.id}
                    onClick={async () => {
                      if (action.id === 'link' || action.id === 'copy') {
                        const shareUrl = `${window.location.origin}/?short=${shareVideo.id}`;
                        try {
                          await navigator.clipboard.writeText(shareUrl);
                        } catch {
                          // ignore
                        }
                        setCopiedId(action.id);
                        window.setTimeout(() => setCopiedId(null), 1500);
                      } else if (action.id === 'download') {
                        const target = shareVideo;
                        setShareVideo(null);
                        onNotify?.('Shorts oflayn yüklənir...');
                        const res = await downloadVideoOffline(target);
                        if (res.ok) {
                          onNotify?.('Shorts oflayn yaddaşa yükləndi');
                        } else {
                          onNotify?.(res.message);
                        }
                      } else if (action.id === 'save') {
                        onToggleSave?.(shareVideo);
                        setShareVideo(null);
                      } else if (action.id === 'sound') {
                        setSoundPageVideo(shareVideo);
                        setShareVideo(null);
                      } else if (action.id === 'report') {
                        onReportVideo?.(shareVideo);
                        setShareVideo(null);
                      } else {
                        setShareVideo(null);
                      }
                    }}
                    className="flex flex-col items-center gap-1.5 cursor-pointer"
                  >
                    <div className="w-11 h-11 rounded-full bg-[#1a2234] flex items-center justify-center text-[#e2e8f0]">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-[10px] text-[#cbd5e1]">{action.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
