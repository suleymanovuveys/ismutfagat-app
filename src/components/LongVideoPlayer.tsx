import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bookmark,
  Check,
  ChevronDown,
  CornerUpLeft,
  Download,
  ExternalLink,
  Heart,
  Languages,
  Loader2,
  Maximize,
  Minimize,
  MoreVertical,
  Music2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Send,
  Share2,
  Subtitles,
  Trash2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ChannelItem, VideoComment, VideoItem, VideoMeta } from '../types';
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
  isVideoOffline,
  removeOfflineVideo,
} from '../lib/offlineVideos';
import { translateTextViaServer } from '../lib/socialHubService';
import { VerificationTick } from './VerificationTick';
import { Avatar } from './Avatar';
import { getSceneVariant } from './HomeView';
import { SceneArtwork } from './SceneArtwork';

interface LongVideoPlayerProps {
  video: VideoItem;
  lang: AppLang;
  channel: ChannelItem | null;
  relatedVideos: VideoItem[];
  comments: VideoComment[];
  videoMeta?: VideoMeta | null;
  originalVideo?: VideoItem | null;
  isLiked: boolean;
  isSaved: boolean;
  isSubscribed: boolean;
  currentUid: string | null;
  onClose: () => void;
  onSelectVideo: (video: VideoItem) => void;
  onToggleLike: (video: VideoItem) => void;
  onToggleSave: (video: VideoItem) => void;
  onToggleSubscribe: (channelId: string) => void;
  onUseSound: (video: VideoItem) => void;
  onReplyWithVideo?: (video: VideoItem) => void;
  onStartCollab?: (video: VideoItem) => void;
  onAcceptCollab?: (videoId: string) => Promise<void>;
  onAddComment: (video: VideoItem, text: string) => Promise<void>;
  onDeleteComment: (comment: VideoComment, video: VideoItem) => Promise<void>;
  onOpenProfile: (uid: string) => void;
  onOpenChannel: (channelId: string) => void;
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

const SPEED_OPTIONS = [1, 1.25, 1.5, 2] as const;

type FullscreenEl = HTMLDivElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

type WebkitVideoEl = HTMLVideoElement & {
  webkitEnterFullscreen?: () => void;
};

type FullscreenDoc = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: string) => Promise<void>;
  unlock?: () => void;
};

export const LongVideoPlayer: React.FC<LongVideoPlayerProps> = ({
  video,
  lang,
  channel,
  relatedVideos,
  comments,
  videoMeta,
  originalVideo,
  isLiked,
  isSaved,
  isSubscribed,
  currentUid,
  onClose,
  onSelectVideo,
  onToggleLike,
  onToggleSave,
  onToggleSubscribe,
  onUseSound,
  onReplyWithVideo,
  onStartCollab,
  onAcceptCollab,
  onAddComment,
  onDeleteComment,
  onOpenProfile,
  onOpenChannel,
  isAdmin = false,
  onAdminAction,
  onNotify,
}) => {
  const s = t(lang);
  const playerContainerRef = useRef<FullscreenEl>(null);
  const videoElRef = useRef<WebkitVideoEl>(null);
  const hideTimerRef = useRef<number | null>(null);

  const [resolvedUrl, setResolvedUrl] = useState('');
  const [loadingLocal, setLoadingLocal] = useState(false);
  const [missingLocal, setMissingLocal] = useState(false);
  const [mediaError, setMediaError] = useState('');
  const [buffering, setBuffering] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [realDuration, setRealDuration] = useState<number | null>(null);
  const fallbackAttemptedRef = useRef(false);
  const localBlobUrlRef = useRef<string | null>(null);
  const activeVideoIdRef = useRef<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<(typeof SPEED_OPTIONS)[number]>(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [showComments, setShowComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [translatedCues, setTranslatedCues] = useState<Record<number, string>>({});
  const [translatingSubs, setTranslatingSubs] = useState(false);
  const [subTranslateError, setSubTranslateError] = useState('');
  const [showingTranslatedSubs, setShowingTranslatedSubs] = useState(false);
  const [collabBusy, setCollabBusy] = useState(false);
  const [offlineSaved, setOfflineSaved] = useState(false);
  const [offlinePct, setOfflinePct] = useState<number | null>(null);
  const parsedSource = parseVideoSourceUrl(resolvedUrl);
  const duration = Math.min(
    18000,
    Math.max(1, realDuration && Number.isFinite(realDuration) ? realDuration : video.durationSec)
  );
  const subtitleCues = videoMeta?.subtitles || [];
  const activeCueIndex = subtitleCues.findIndex(
    (c) => currentSec >= c.startSec && currentSec <= c.endSec
  );
  const activeCueText =
    activeCueIndex >= 0
      ? showingTranslatedSubs && translatedCues[activeCueIndex]
        ? translatedCues[activeCueIndex]
        : subtitleCues[activeCueIndex].text
      : '';

  const scheduleHideControls = useCallback(() => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (playing) {
      hideTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 2800);
    }
  }, [playing]);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    scheduleHideControls();
  }, [scheduleHideControls]);

  useEffect(() => {
    if (!playing) {
      setControlsVisible(true);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    } else {
      scheduleHideControls();
    }
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [playing, scheduleHideControls]);

  useEffect(() => {
    setCurrentSec(0);
    setRealDuration(null);
    setControlsVisible(true);
    setTranslatedCues({});
    setShowingTranslatedSubs(false);
    setSubTranslateError('');
    setMediaError('');
    setMissingLocal(false);
    setBuffering(false);
    fallbackAttemptedRef.current = false;
    if (localBlobUrlRef.current) {
      URL.revokeObjectURL(localBlobUrlRef.current);
      localBlobUrlRef.current = null;
    }
    let revoke: string | null = null;
    let cancelled = false;
    activeVideoIdRef.current = video.id;

    void isVideoOffline(video.id).then((saved) => {
      if (!cancelled) setOfflineSaved(saved);
    });

    const resolvePlayable = async () => {
      // Check offline cache first if local or device is offline
      if (video.storageMode === 'local' || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        setLoadingLocal(true);
        setResolvedUrl('');
        setPlaying(false);
        const offlineUrl = await getOfflineVideoBlobUrl(video.id);
        if (cancelled) {
          if (offlineUrl) URL.revokeObjectURL(offlineUrl);
          return;
        }
        if (offlineUrl) {
          setLoadingLocal(false);
          revoke = offlineUrl;
          setResolvedUrl(offlineUrl);
          setMissingLocal(false);
          return;
        }
        if (video.storageMode === 'local') {
          const url = await loadLocalMediaBlobUrl(video.id);
          if (cancelled) {
            if (url) URL.revokeObjectURL(url);
            return;
          }
          setLoadingLocal(false);
          if (url) {
            revoke = url;
            setResolvedUrl(url);
            setMissingLocal(false);
          } else {
            setResolvedUrl('');
            setMissingLocal(true);
          }
          return;
        }
      }
      setLoadingLocal(false);
      const nextUrl = video.mediaUrl || '';
      setResolvedUrl(nextUrl);
      setPlaying(Boolean(nextUrl) || video.storageMode === 'showcase');
    };
    void resolvePlayable();

    return () => {
      cancelled = true;
      if (activeVideoIdRef.current === video.id) {
        activeVideoIdRef.current = null;
      }
      if (revoke) URL.revokeObjectURL(revoke);
      if (localBlobUrlRef.current) {
        URL.revokeObjectURL(localBlobUrlRef.current);
        localBlobUrlRef.current = null;
      }
    };
  }, [video.id, video.mediaUrl, video.storageMode, reloadKey]);

  // Attempt safe autoplay on mobile/desktop; fall back to muted autoplay if browser blocks sound
  useEffect(() => {
    if (parsedSource.kind !== 'direct') return;
    const el = videoElRef.current;
    if (!el) return;
    let cancelled = false;
    el.playbackRate = playbackRate;
    setBuffering(true);
    const attemptPlay = async () => {
      try {
        await el.play();
        if (!cancelled) {
          setPlaying(true);
          setBuffering(false);
        }
      } catch {
        if (cancelled) return;
        // Mobile Chrome / Safari block unmuted autoplay — retry muted so video opens immediately
        try {
          el.muted = true;
          setMuted(true);
          await el.play();
          if (!cancelled) {
            setPlaying(true);
            setBuffering(false);
          }
        } catch {
          if (!cancelled) {
            setPlaying(false);
            setBuffering(false);
          }
        }
      }
    };
    void attemptPlay();
    return () => {
      cancelled = true;
    };
  }, [parsedSource.kind, parsedSource.src, reloadKey]);

  useEffect(() => {
    if (videoElRef.current) {
      videoElRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, resolvedUrl]);

  useEffect(() => {
    if (parsedSource.kind !== 'empty' || missingLocal || loadingLocal || !playing) return;
    const timer = window.setInterval(() => {
      setCurrentSec((p) => {
        const next = p + playbackRate;
        return next >= duration ? duration : next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [parsedSource.kind, missingLocal, loadingLocal, playing, duration, playbackRate]);

  // Listen for native fullscreen exits (e.g. pressing Esc)
  useEffect(() => {
    const handleFsChange = () => {
      const fdoc = document as FullscreenDoc;
      const active = Boolean(fdoc.fullscreenElement || fdoc.webkitFullscreenElement);
      if (!active) {
        setIsFullscreen(false);
        try {
          (screen.orientation as LockableOrientation | undefined)?.unlock?.();
        } catch {
          // ignore
        }
      } else {
        setIsFullscreen(true);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
    };
  }, []);

  const exitFullscreen = useCallback(async () => {
    const fdoc = document as FullscreenDoc;
    try {
      if (fdoc.fullscreenElement && fdoc.exitFullscreen) {
        await fdoc.exitFullscreen();
      } else if (fdoc.webkitFullscreenElement && fdoc.webkitExitFullscreen) {
        await fdoc.webkitExitFullscreen();
      }
    } catch {
      // fallback handled below
    }
    try {
      (screen.orientation as LockableOrientation | undefined)?.unlock?.();
    } catch {
      // ignore
    }
    setIsFullscreen(false);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (isFullscreen) {
      await exitFullscreen();
      return;
    }

    const container = playerContainerRef.current;
    const vid = videoElRef.current;
    let enteredNative = false;

    if (container?.requestFullscreen) {
      try {
        await container.requestFullscreen();
        enteredNative = true;
      } catch {
        enteredNative = false;
      }
    } else if (container?.webkitRequestFullscreen) {
      try {
        await container.webkitRequestFullscreen();
        enteredNative = true;
      } catch {
        enteredNative = false;
      }
    } else if (vid?.webkitEnterFullscreen) {
      try {
        vid.webkitEnterFullscreen();
        enteredNative = true;
      } catch {
        enteredNative = false;
      }
    }

    if (enteredNative) {
      try {
        await (screen.orientation as LockableOrientation | undefined)?.lock?.('landscape');
      } catch {
        // orientation lock is optional on desktop/iframes
      }
    }

    // Always enable full-viewport state so restricted iframes still get crisp full-screen playback
    setIsFullscreen(true);
    revealControls();
  }, [isFullscreen, exitFullscreen, revealControls]);

  const togglePlay = useCallback(() => {
    if (missingLocal || loadingLocal) return;
    const el = videoElRef.current;
    if (parsedSource.kind === 'direct' && el) {
      if (!el.paused && !el.ended) {
        el.pause();
        setPlaying(false);
      } else {
        setMediaError('');
        el.play()
          .then(() => setPlaying(true))
          .catch(() => {
            el.muted = true;
            setMuted(true);
            el.play()
              .then(() => setPlaying(true))
              .catch(() => {
                setPlaying(false);
                setMediaError('Video bu brauzerdə açıla bilmədi.');
              });
          });
      }
    } else {
      setPlaying((p) => !p);
    }
    revealControls();
  }, [missingLocal, loadingLocal, parsedSource.kind, revealControls]);

  const seek = useCallback(
    (sec: number) => {
      const clamped = Math.max(0, Math.min(duration, sec));
      setCurrentSec(clamped);
      const el = videoElRef.current;
      if (resolvedUrl && el && el.readyState >= 1) {
        try {
          el.currentTime = clamped;
        } catch {
          // ignore if browser rejects seek before buffer ready
        }
      }
      revealControls();
    },
    [duration, resolvedUrl, revealControls]
  );

  // Clean keyboard shortcuts for desktop web users
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === ' ' || e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        setMuted((m) => !m);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seek(currentSec + 10);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seek(currentSec - 10);
      } else if (e.key === 'Escape') {
        if (isFullscreen) {
          exitFullscreen();
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleFullscreen, togglePlay, seek, currentSec, isFullscreen, exitFullscreen, onClose]);

  const cycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(playbackRate);
    setPlaybackRate(SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length]);
    revealControls();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onAddComment(video, commentText.trim());
      setCommentText('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/?video=${video.id}`);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleToggleTranslateSubtitles = async () => {
    if (subtitleCues.length === 0) return;
    if (showingTranslatedSubs) {
      setShowingTranslatedSubs(false);
      return;
    }
    if (Object.keys(translatedCues).length > 0) {
      setShowingTranslatedSubs(true);
      return;
    }
    setTranslatingSubs(true);
    setSubTranslateError('');
    try {
      const joined = subtitleCues.map((c) => c.text).join('\n|||\n');
      const res = await translateTextViaServer(joined, lang);
      if (!res.ok) {
        setSubTranslateError(res.message);
        return;
      }
      const parts = res.translatedText.split(/\n?\|\|\|\n?/);
      const map: Record<number, string> = {};
      subtitleCues.forEach((_, idx) => {
        if (parts[idx]?.trim()) map[idx] = parts[idx].trim();
      });
      setTranslatedCues(map);
      setShowingTranslatedSubs(true);
    } finally {
      setTranslatingSubs(false);
    }
  };

  return (
    <div className={`fixed inset-0 z-50 bg-[#0a0e17] ${isFullscreen ? 'overflow-hidden' : 'overflow-y-auto'}`}>
      <div className="max-w-7xl mx-auto lg:px-6 lg:py-5 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-6">
        {/* Primary Column: Player + Details */}
        <div className="min-w-0">
          {/* Video Player Container */}
          <div
            ref={playerContainerRef}
            onMouseMove={revealControls}
            onTouchStart={revealControls}
            className={
              isFullscreen
                ? 'fixed inset-0 z-[100] w-screen h-[100dvh] bg-black flex items-center justify-center overflow-hidden select-none keep-white'
                : 'relative aspect-video bg-black overflow-hidden lg:rounded-2xl lg:border lg:border-white/[0.08] select-none keep-white'
            }
          >
            {parsedSource.kind === 'direct' && !mediaError ? (
              <video
                key={`${video.id}_${reloadKey}`}
                ref={videoElRef}
                src={parsedSource.src}
                poster={video.thumbnailUrl || undefined}
                autoPlay
                muted={muted}
                playsInline
                preload="auto"
                onClick={togglePlay}
                onDoubleClick={toggleFullscreen}
                onLoadedMetadata={(e) => {
                  const d = e.currentTarget.duration;
                  if (Number.isFinite(d) && d > 0) setRealDuration(Math.round(d));
                }}
                onPlay={() => {
                  setPlaying(true);
                  setMediaError('');
                }}
                onPlaying={() => {
                  setPlaying(true);
                  setBuffering(false);
                  setMediaError('');
                }}
                onPause={() => setPlaying(false)}
                onWaiting={() => setBuffering(true)}
                onCanPlay={() => setBuffering(false)}
                onTimeUpdate={(e) => setCurrentSec(e.currentTarget.currentTime)}
                onEnded={() => {
                  setPlaying(false);
                  setBuffering(false);
                }}
                onError={() => {
                  const errVideoId = video.id;
                  if (!fallbackAttemptedRef.current) {
                    fallbackAttemptedRef.current = true;
                    setBuffering(true);
                    void (async () => {
                      const offlineUrl = await getOfflineVideoBlobUrl(errVideoId);
                      if (activeVideoIdRef.current !== errVideoId) {
                        if (offlineUrl) URL.revokeObjectURL(offlineUrl);
                        return;
                      }
                      if (offlineUrl) {
                        if (localBlobUrlRef.current) URL.revokeObjectURL(localBlobUrlRef.current);
                        localBlobUrlRef.current = offlineUrl;
                        setResolvedUrl(offlineUrl);
                        setMediaError('');
                        setMissingLocal(false);
                        setBuffering(false);
                        return;
                      }
                      const localUrl = await loadLocalMediaBlobUrl(errVideoId);
                      if (activeVideoIdRef.current !== errVideoId) {
                        if (localUrl) URL.revokeObjectURL(localUrl);
                        return;
                      }
                      if (localUrl) {
                        if (localBlobUrlRef.current) URL.revokeObjectURL(localBlobUrlRef.current);
                        localBlobUrlRef.current = localUrl;
                        setResolvedUrl(localUrl);
                        setMediaError('');
                        setMissingLocal(false);
                        setBuffering(false);
                        return;
                      }
                      setPlaying(false);
                      setBuffering(false);
                      setMediaError(
                        'Bu video faylı serverdə tapılmadı (köhnə yükləmə silinmiş ola bilər). Videonu yenidən yükləyin.'
                      );
                    })();
                    return;
                  }
                  setPlaying(false);
                  setBuffering(false);
                  setMediaError('Video yüklənə bilmədi. Linkin düzgün və açıq olduğunu yoxlayın.');
                }}
                className="w-full h-full object-contain cursor-pointer bg-black"
              />
            ) : (
              <div
                onClick={!missingLocal && !mediaError ? togglePlay : undefined}
                onDoubleClick={!missingLocal && !mediaError ? toggleFullscreen : undefined}
                className={`w-full h-full relative ${!missingLocal && !mediaError ? 'cursor-pointer' : ''}`}
              >
                {video.thumbnailUrl ? (
                  <img
                    src={video.thumbnailUrl}
                    alt={video.title}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full ${isFullscreen ? 'object-contain bg-black' : 'object-cover'} ${
                      !missingLocal && !mediaError
                        ? `qz-ambient-play ${playing ? '' : 'qz-ambient-paused'}`
                        : 'opacity-35 blur-[2px]'
                    }`}
                  />
                ) : (
                  <div className={missingLocal || mediaError ? 'opacity-35 w-full h-full' : 'w-full h-full'}>
                    <SceneArtwork variant={getSceneVariant(video.id)} />
                  </div>
                )}

                {loadingLocal && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/50 text-white">
                    <Loader2 className="w-8 h-8 animate-spin" />
                    <span className="text-xs font-medium">Video hazırlanır...</span>
                  </div>
                )}

                {(missingLocal || mediaError) && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-5 gap-3 bg-black/65">
                    <AlertCircle className="w-9 h-9 text-amber-300 shrink-0" />
                    <div className="space-y-1 max-w-sm">
                      <p className="text-sm font-bold text-white">
                        {missingLocal
                          ? 'Bu video yalnız yükləndiyi cihazda saxlanılıb'
                          : 'Video açıla bilmədi'}
                      </p>
                      <p className="text-xs text-white/75 leading-relaxed">
                        {missingLocal
                          ? 'Bütün istifadəçilərin baxması üçün bu videonu birbaşa ismutfagat-a yenidən yükləyin.'
                          : mediaError}
                      </p>
                    </div>
                    {!missingLocal && (
                      <div className="flex items-center gap-2 flex-wrap justify-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            fallbackAttemptedRef.current = false;
                            if (localBlobUrlRef.current) {
                              URL.revokeObjectURL(localBlobUrlRef.current);
                              localBlobUrlRef.current = null;
                            }
                            setMediaError('');
                            setMissingLocal(false);
                            setReloadKey((k) => k + 1);
                          }}
                          className="min-h-[34px] px-4 rounded-full bg-white text-[#0a0e17] text-xs font-bold cursor-pointer"
                        >
                          Yenidən yoxla
                        </button>
                        {parsedSource.externalUrl?.startsWith('https://') && (
                          <a
                            href={parsedSource.externalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="min-h-[34px] px-4 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Linki aç</span>
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Buffering spinner for direct video playback */}
            {parsedSource.kind === 'direct' && !mediaError && buffering && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="w-12 h-12 rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center">
                  <Loader2 className="w-6 h-6 text-white animate-spin" />
                </div>
              </div>
            )}

            {/* Center Play/Pause overlay button */}
            {!missingLocal && !mediaError && !loadingLocal && (
              <div
                className={`absolute inset-0 flex items-center justify-center gap-6 pointer-events-none transition-opacity duration-200 ${
                  !playing || controlsVisible ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    seek(currentSec - 10);
                  }}
                  aria-label="10 saniyə geri"
                  className="pointer-events-auto hidden sm:flex w-11 h-11 rounded-full bg-black/55 hover:bg-black/75 text-white items-center justify-center backdrop-blur-sm transition cursor-pointer"
                >
                  <RotateCcw className="w-5 h-5" />
                </button>

                {!playing && !buffering && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      togglePlay();
                    }}
                    aria-label="Oynat"
                    className="pointer-events-auto w-14 h-14 rounded-full bg-black/65 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-sm border border-white/15 transition cursor-pointer"
                  >
                    <Play className="w-6 h-6 translate-x-0.5" fill="currentColor" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    seek(currentSec + 10);
                  }}
                  aria-label="10 saniyə irəli"
                  className="pointer-events-auto hidden sm:flex w-11 h-11 rounded-full bg-black/55 hover:bg-black/75 text-white items-center justify-center backdrop-blur-sm transition cursor-pointer"
                >
                  <RotateCw className="w-5 h-5" />
                </button>
              </div>
            )}

            {/* Top Overlay Bar */}
            <div
              className={`absolute top-0 inset-x-0 px-3 pt-3 pb-6 bg-gradient-to-b from-black/75 to-transparent flex items-center justify-between gap-3 transition-opacity duration-200 pointer-events-none ${
                controlsVisible || !playing || missingLocal || mediaError
                  ? 'opacity-100'
                  : 'opacity-0'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => (isFullscreen ? exitFullscreen() : onClose())}
                  aria-label={isFullscreen ? 'Tam ekrandan çıx' : 'Bağla'}
                  className="pointer-events-auto min-h-[38px] min-w-[38px] rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-sm cursor-pointer shrink-0"
                >
                  {isFullscreen ? (
                    <Minimize className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-5 h-5" />
                  )}
                </button>
                {isFullscreen && (
                  <span className="text-sm font-semibold text-white truncate drop-shadow">
                    {video.title}
                  </span>
                )}
              </div>

              {!missingLocal && !mediaError && (
                <button
                  type="button"
                  onClick={() => {
                    const nextMuted = !muted;
                    setMuted(nextMuted);
                    if (videoElRef.current) videoElRef.current.muted = nextMuted;
                    revealControls();
                  }}
                  aria-label={muted ? 'Səsi aç' : 'Səsi bağla'}
                  className="pointer-events-auto min-h-[38px] min-w-[38px] rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-sm cursor-pointer shrink-0"
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
              )}
            </div>

            {/* Live Subtitle Overlay */}
            {showSubtitles && activeCueText && (
              <div className="pointer-events-none absolute inset-x-4 bottom-16 sm:bottom-20 flex justify-center z-10">
                <div className="max-w-[92%] px-3 py-1.5 rounded-lg bg-black/75 backdrop-blur-sm text-white text-xs sm:text-sm font-medium text-center leading-snug shadow-lg">
                  {activeCueText}
                </div>
              </div>
            )}

            {/* Bottom Controls & Scrubber */}
            {!missingLocal && !mediaError && (
              <div
                className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent pt-10 pb-3 px-3.5 space-y-2 transition-opacity duration-200 ${
                  controlsVisible || !playing ? 'opacity-100' : 'opacity-0 pointer-events-none'
                }`}
              >
                <input
                  type="range"
                  min={0}
                  max={duration}
                  value={
                    Number.isFinite(duration) && Number.isFinite(currentSec)
                      ? Math.min(duration, Math.max(0, currentSec))
                      : 0
                  }
                  onChange={(e) => seek(Number(e.target.value))}
                  className="w-full qz-range cursor-pointer"
                  aria-label="Videoda vaxt seçimi"
                />

                <div className="flex items-center justify-between gap-2 text-xs text-white">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={togglePlay}
                      aria-label={playing ? 'Dayandır' : 'Oynat'}
                      className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg hover:bg-white/10 transition cursor-pointer"
                    >
                      {playing ? (
                        <Pause className="w-4 h-4" fill="currentColor" />
                      ) : (
                        <Play className="w-4 h-4" fill="currentColor" />
                      )}
                    </button>

                    <span className="font-mono text-[11px] tabular-nums text-white/90 truncate">
                      {formatDuration(currentSec)} / {formatDuration(duration)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {subtitleCues.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowSubtitles((v) => !v);
                          revealControls();
                        }}
                        aria-label="Altyazı"
                        title={showSubtitles ? 'Altyazını gizlət' : 'Altyazını göstər'}
                        className={`min-h-[32px] px-2 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                          showSubtitles
                            ? 'bg-white text-[#0a0e17]'
                            : 'bg-white/10 hover:bg-white/20 text-white'
                        }`}
                      >
                        CC
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={cycleSpeed}
                      aria-label="Oynatma sürəti"
                      className="min-h-[32px] px-2 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold font-mono tabular-nums transition cursor-pointer"
                    >
                      {playbackRate}x
                    </button>

                    <button
                      type="button"
                      onClick={toggleFullscreen}
                      aria-label={isFullscreen ? 'Tam ekrandan çıx' : 'Tam ekran'}
                      title={isFullscreen ? 'Tam ekrandan çıx (Esc)' : 'Tam ekran (F)'}
                      className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 transition cursor-pointer"
                    >
                      {isFullscreen ? (
                        <Minimize className="w-4 h-4" />
                      ) : (
                        <Maximize className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Video Details */}
          <div className="px-4 lg:px-0 py-4 space-y-4 pb-10 lg:pb-16">
            <div>
              <h1 className="font-display text-lg sm:text-xl font-bold text-white leading-snug">
                {video.title}
              </h1>
              <p className="text-xs text-[#8b95a7] mt-1 tabular-nums">
                {formatCompactCount(video.viewsCount)} {s.views} · {formatRelativeTime(video.createdAt)}
              </p>
            </div>

            {/* Creator row */}
            <div className="flex items-center justify-between gap-3">
              <button
                onClick={() =>
                  video.channelId ? onOpenChannel(video.channelId) : onOpenProfile(video.authorId)
                }
                className="flex items-center gap-2.5 min-w-0 cursor-pointer"
              >
                <Avatar src={video.authorAvatarUrl} name={video.authorName} size="sm" />
                <div className="text-left min-w-0">
                  <div className="text-sm font-semibold text-white flex items-center gap-1 min-w-0">
                    <span className="truncate">{video.authorName}</span>
                    <VerificationTick count={channel?.subscribersCount ?? 0} size="sm" />
                  </div>
                  <div className="text-[11px] text-[#8b95a7] tabular-nums">
                    {channel ? formatCompactCount(channel.subscribersCount) : 0} {s.subscribers}
                  </div>
                </div>
              </button>

              <button
                onClick={() =>
                  onToggleSubscribe(
                    video.channelId ||
                      `ch_${video.authorId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16)}`
                  )
                }
                className={`min-h-[36px] px-4 rounded-full text-xs font-semibold cursor-pointer transition-colors shrink-0 ${
                  isSubscribed
                    ? 'bg-[#1a2234] text-[#cbd5e1] border border-white/10'
                    : 'qz-blue-btn text-white'
                }`}
              >
                {isSubscribed ? s.subscribed : s.subscribe}
              </button>
            </div>

            {/* Horizontal action pills */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              <button
                onClick={() => onToggleLike(video)}
                className={`min-h-[36px] px-3.5 rounded-full text-xs font-medium flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  isLiked
                    ? 'bg-[#2563eb] text-white'
                    : 'bg-[#151c2b] border border-white/[0.08] text-[#e2e8f0]'
                }`}
              >
                <Heart className="w-4 h-4" fill={isLiked ? '#ef4444' : 'none'} />
                <span className="tabular-nums">{formatCompactCount(video.likesCount)}</span>
              </button>

              <button
                onClick={handleShare}
                className="min-h-[36px] px-3.5 rounded-full bg-[#151c2b] border border-white/[0.08] text-xs font-medium text-[#e2e8f0] flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-4 h-4 text-[#22c55e]" />
                    <span>Kopyalandı</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4" />
                    <span>{s.share}</span>
                  </>
                )}
              </button>

              <button
                onClick={() => onUseSound(video)}
                className="min-h-[36px] px-3.5 rounded-full bg-[#151c2b] border border-white/[0.08] text-xs font-medium text-[#e2e8f0] flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Music2 className="w-4 h-4" />
                <span>{s.useSound}</span>
              </button>

              <button
                onClick={() => onToggleSave(video)}
                className={`min-h-[36px] px-3.5 rounded-full text-xs font-medium flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  isSaved
                    ? 'bg-white text-[#0a0e17]'
                    : 'bg-[#151c2b] border border-white/[0.08] text-[#e2e8f0]'
                }`}
              >
                <Bookmark className="w-4 h-4" fill={isSaved ? 'currentColor' : 'none'} />
                <span>{isSaved ? s.saved : s.save}</span>
              </button>

              {isAdmin && onAdminAction && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      onAdminAction({
                        mode: 'warn',
                        targetType: video.kind === 'short' ? 'short' : 'video',
                        targetId: video.id,
                        targetLabel: video.title,
                        recipientId: video.authorId,
                      })
                    }
                    className="min-h-[36px] px-3.5 rounded-full bg-amber-500/18 border border-amber-400/40 text-amber-300 text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer hover:bg-amber-500/28"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Uyarı</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onAdminAction({
                        mode: 'delete',
                        targetType: video.kind === 'short' ? 'short' : 'video',
                        targetId: video.id,
                        targetLabel: video.title,
                        recipientId: video.authorId,
                      })
                    }
                    className="min-h-[36px] px-3.5 rounded-full bg-rose-500/18 border border-rose-400/40 text-rose-300 text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer hover:bg-rose-500/28"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Sil</span>
                  </button>
                </>
              )}

              <button
                type="button"
                disabled={offlinePct !== null}
                onClick={async () => {
                  if (offlineSaved) {
                    await removeOfflineVideo(video.id);
                    setOfflineSaved(false);
                    onNotify?.('Video oflayn yaddaşdan silindi');
                    return;
                  }
                  setOfflinePct(1);
                  const res = await downloadVideoOffline(video, (pct) => setOfflinePct(pct));
                  setOfflinePct(null);
                  if (res.ok) {
                    setOfflineSaved(true);
                    onNotify?.('Video oflayn izləmək üçün yükləndi');
                  } else {
                    onNotify?.(res.message);
                  }
                }}
                className={`min-h-[36px] px-3.5 rounded-full text-xs font-medium flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-65 ${
                  offlineSaved
                    ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
                    : 'bg-[#151c2b] border border-white/[0.08] text-[#e2e8f0]'
                }`}
              >
                {offlinePct !== null ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span className="tabular-nums">{offlinePct}%</span>
                  </>
                ) : offlineSaved ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Yükləndi</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Oflayn</span>
                  </>
                )}
              </button>

              <button
                onClick={toggleFullscreen}
                className="min-h-[36px] px-3.5 rounded-full bg-[#151c2b] border border-white/[0.08] text-xs font-medium text-[#e2e8f0] flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Maximize className="w-4 h-4" />
                <span>Tam ekran</span>
              </button>

              {onReplyWithVideo && (
                <button
                  onClick={() => onReplyWithVideo(video)}
                  className="min-h-[36px] px-3.5 rounded-full bg-[#151c2b] border border-white/[0.08] text-xs font-medium text-[#e2e8f0] flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <CornerUpLeft className="w-4 h-4" />
                  <span>Cavab video</span>
                </button>
              )}

              {onStartCollab && (
                <button
                  onClick={() => onStartCollab(video)}
                  className="min-h-[36px] px-3.5 rounded-full bg-[#151c2b] border border-white/[0.08] text-xs font-medium text-[#e2e8f0] flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  <span>Birgə</span>
                </button>
              )}

              {subtitleCues.length > 0 && (
                <button
                  onClick={handleToggleTranslateSubtitles}
                  disabled={translatingSubs}
                  className={`min-h-[36px] px-3.5 rounded-full text-xs font-medium flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50 ${
                    showingTranslatedSubs
                      ? 'bg-white text-[#0a0e17]'
                      : 'bg-[#151c2b] border border-white/[0.08] text-[#e2e8f0]'
                  }`}
                >
                  <Languages className="w-4 h-4" />
                  <span>
                    {translatingSubs
                      ? 'Tərcümə...'
                      : showingTranslatedSubs
                        ? 'Orijinal CC'
                        : `CC → ${lang.toUpperCase()}`}
                  </span>
                </button>
              )}
            </div>

            {subTranslateError && (
              <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
                {subTranslateError}
              </p>
            )}

            {/* Video Reply Original Badge */}
            {videoMeta?.replyToVideoId && (
              <button
                type="button"
                onClick={() => {
                  if (originalVideo) onSelectVideo(originalVideo);
                }}
                disabled={!originalVideo}
                className="w-full text-left flex items-center gap-2.5 p-3 rounded-2xl bg-[#131823] border border-white/[0.08] hover:border-white/20 transition cursor-pointer disabled:cursor-default"
              >
                <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center shrink-0 text-white">
                  <CornerUpLeft className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] text-[#8b95a7]">
                    Video cavab · {videoMeta.replyToAuthorName || 'Orijinal video'}
                  </p>
                  <p className="text-xs font-semibold text-white truncate">
                    {originalVideo?.title || videoMeta.replyToTitle || 'Orijinal video'}
                  </p>
                </div>
              </button>
            )}

            {/* Collaborative Video Badge */}
            {videoMeta?.collabWithName && videoMeta.collabStatus !== 'none' && (
              <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#131823] border border-white/[0.08]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center shrink-0 text-white">
                    <Users className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] text-[#8b95a7]">
                      {videoMeta.collabStatus === 'accepted'
                        ? 'Birgə video (təsdiqlənib)'
                        : 'Birgə video dəvəti (gözləyir)'}
                    </p>
                    <p className="text-xs font-semibold text-white truncate">
                      {video.authorName} × {videoMeta.collabWithName}
                    </p>
                  </div>
                </div>
                {currentUid === videoMeta.collabWithUid &&
                  videoMeta.collabStatus === 'pending' &&
                  onAcceptCollab && (
                    <button
                      type="button"
                      disabled={collabBusy}
                      onClick={async () => {
                        setCollabBusy(true);
                        try {
                          await onAcceptCollab(video.id);
                        } finally {
                          setCollabBusy(false);
                        }
                      }}
                      className="min-h-[32px] px-3 rounded-full bg-white text-[#0a0e17] text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {collabBusy ? '...' : 'Qəbul et'}
                    </button>
                  )}
              </div>
            )}

            {(video.description || (videoMeta?.hashtags?.length || 0) > 0) && (
              <div className="text-xs text-[#cbd5e1] leading-relaxed bg-[#131823] border border-white/[0.06] rounded-2xl p-3.5 space-y-2">
                {video.description && (
                  <p className="whitespace-pre-line">{video.description}</p>
                )}
                {videoMeta?.hashtags && videoMeta.hashtags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {videoMeta.hashtags.map((tag) => (
                      <span
                        key={tag}
                        className="text-[11px] font-medium text-[#7dd3fc] bg-white/[0.06] px-2 py-0.5 rounded-md"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {subtitleCues.length > 0 && (
              <div className="flex items-center gap-2 text-[11px] text-[#8b95a7] px-1">
                <Subtitles className="w-3.5 h-3.5" />
                <span>{subtitleCues.length} altyazı seqmenti mövcuddur</span>
              </div>
            )}

            {/* Comment Preview Card */}
            <div className="rounded-2xl bg-[#131823] border border-white/[0.07] p-3.5 space-y-3">
              <button
                onClick={() => setShowComments((v) => !v)}
                className="w-full text-left flex items-center justify-between text-xs cursor-pointer"
              >
                <span>
                  <span className="font-semibold text-white tabular-nums">
                    {Math.max(video.commentsCount || 0, comments.length)} {s.comments}
                  </span>
                  <span className="text-[#8b95a7] ml-2">
                    {comments[0]?.text || s.firstComment}
                  </span>
                </span>
              </button>

              {showComments && (
                <div className="space-y-3 pt-2 border-t border-white/[0.06]">
                  <form onSubmit={handleSubmit} className="flex items-center gap-2">
                    <input
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder={s.addComment}
                      className="flex-1 min-h-[38px] px-3.5 rounded-full bg-[#0a0e17] border border-white/10 text-xs text-white placeholder:text-[#6f7b91] focus:outline-none focus:border-[#2f7cf6]"
                    />
                    <button
                      type="submit"
                      disabled={!commentText.trim() || submitting}
                      className="w-9 h-9 rounded-full qz-blue-btn text-white flex items-center justify-center disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>

                  {comments.map((c) => (
                    <div key={c.id} className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <Avatar src={c.authorAvatarUrl} name={c.authorName} size="xs" />
                        <div className="min-w-0">
                          <div className="text-xs">
                            <span className="font-semibold text-white">{c.authorName}</span>
                            <span className="text-[#6f7b91] ml-1.5">
                              {formatRelativeTime(c.createdAt)}
                            </span>
                          </div>
                          <p className="text-xs text-[#d8e0ef] mt-0.5">{c.text}</p>
                        </div>
                      </div>
                      {currentUid === c.authorId && (
                        <button
                          onClick={() => onDeleteComment(c, video)}
                          className="text-[#6f7b91] hover:text-white cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Related videos (stacks below on mobile, crisp right sidebar on desktop) */}
        <aside className="px-4 lg:px-0 pb-16 space-y-3">
          {relatedVideos.map((rel) => (
            <button
              key={rel.id}
              onClick={() => onSelectVideo(rel)}
              className="w-full flex gap-3 text-left group cursor-pointer rounded-xl p-1 -m-1 hover:bg-white/[0.03] transition-colors"
            >
              <div className="relative w-36 aspect-video rounded-xl overflow-hidden bg-[#131823] shrink-0 keep-white">
                {rel.thumbnailUrl ? (
                  <img src={rel.thumbnailUrl} alt={rel.title} className="w-full h-full object-cover" />
                ) : (
                  <SceneArtwork variant={getSceneVariant(rel.id)} />
                )}
                <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-white font-mono text-[10px] tabular-nums">
                  {formatDuration(rel.durationSec)}
                </span>
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-sm font-semibold text-white line-clamp-2 group-hover:text-[#60a5fa] transition-colors">
                  {rel.title}
                </div>
                <div className="text-xs text-[#8b95a7] tabular-nums">
                  {rel.authorName} · {formatCompactCount(rel.viewsCount)} {s.views}
                </div>
              </div>
              <MoreVertical className="w-4 h-4 text-[#6f7b91] shrink-0 mt-0.5" />
            </button>
          ))}
        </aside>
      </div>
    </div>
  );
};
