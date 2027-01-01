import React, { useMemo, useState } from 'react';
import { MoreVertical, Play, Search, Zap } from 'lucide-react';
import type { VideoItem } from '../types';
import { type AppLang, t } from '../lib/i18n';
import { formatCompactCount, formatDuration, formatRelativeTime, toMillis } from '../lib/mediaUtils';
import { getCountryFlag } from '../lib/countryFlags';
import { Avatar } from './Avatar';
import { SceneArtwork } from './SceneArtwork';

interface HomeViewProps {
  videos: VideoItem[];
  lang: AppLang;
  subscribedIds: Set<string>;
  countryByUid?: Record<string, string>;
  onOpenSearch: () => void;
  onOpenExplore?: (tab?: 'trend' | 'challenges' | 'polls' | 'communities') => void;
  onPlayVideo: (video: VideoItem) => void;
  onOpenShorts: (shortId?: string) => void;
  onOpenProfile: (uid: string) => void;
}

export const getSceneVariant = (id: string): 'sunset' | 'nightcity' | 'moonridge' => {
  if (id.includes('2') || id.includes('sunset')) return 'sunset';
  if (id.includes('3') || id.includes('city')) return 'nightcity';
  return 'moonridge';
};

export const HomeView: React.FC<HomeViewProps> = ({
  videos,
  lang,
  subscribedIds,
  countryByUid,
  onOpenSearch,
  onOpenExplore,
  onPlayVideo,
  onOpenShorts,
  onOpenProfile,
}) => {
  const s = t(lang);
  const [filter, setFilter] = useState<'all' | 'new' | 'trend' | 'subs'>('all');

  const longVideos = useMemo(() => {
    const base = videos.filter((v) => v.kind === 'long');
    if (filter === 'subs') {
      return base.filter((v) => subscribedIds.has(v.channelId));
    }
    if (filter === 'trend') {
      return [...base].sort((a, b) => b.viewsCount - a.viewsCount);
    }
    if (filter === 'new') {
      return [...base].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
    }
    return base;
  }, [videos, filter, subscribedIds]);

  const shortPreviews = useMemo(() => videos.filter((v) => v.kind === 'short').slice(0, 8), [videos]);

  const renderCard = (video: VideoItem) => (
    <article key={video.id} className="space-y-2.5 group qz-cv-card">
      <button
        onClick={() => onPlayVideo(video)}
        className="relative block w-full aspect-video rounded-2xl overflow-hidden bg-[#131823] border border-white/[0.06] cursor-pointer keep-white"
      >
        {video.thumbnailUrl ? (
          <img
            src={video.thumbnailUrl}
            alt={video.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
          />
        ) : (
          <SceneArtwork variant={getSceneVariant(video.id)} />
        )}
        <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded-md bg-black/80 text-white font-mono text-[11px] font-medium tabular-nums">
          {formatDuration(video.durationSec)}
        </span>
      </button>

      <div className="flex items-start gap-3 px-0.5">
        <button
          onClick={() => onOpenProfile(video.authorId)}
          className="shrink-0 mt-0.5 cursor-pointer"
        >
          <Avatar src={video.authorAvatarUrl} name={video.authorName} size="sm" />
        </button>
        <div className="min-w-0 flex-1">
          <button
            onClick={() => onPlayVideo(video)}
            className="text-left text-[15px] font-semibold text-white leading-snug line-clamp-2 cursor-pointer"
          >
            {video.title}
          </button>
          <button
            type="button"
            onClick={() => onOpenProfile(video.authorId)}
            className="text-left text-xs text-[#8b95a7] hover:text-white mt-0.5 tabular-nums truncate block max-w-full cursor-pointer transition-colors"
          >
            {video.authorName}
            {(() => {
              const flag = getCountryFlag(countryByUid?.[video.authorId]);
              return flag ? ` ${flag}` : '';
            })()}{' '}
            · {formatCompactCount(video.viewsCount)} {s.views} ·{' '}
            {formatRelativeTime(video.createdAt)}
          </button>
        </div>
        <button
          onClick={() => onPlayVideo(video)}
          aria-label="More"
          className="min-h-[32px] min-w-[28px] flex items-center justify-center text-[#8b95a7] hover:text-white cursor-pointer"
        >
          <MoreVertical className="w-4 h-4" />
        </button>
      </div>
    </article>
  );

  return (
    <div className="qz-page-enter max-w-6xl mx-auto px-4 sm:px-6 pt-3 pb-24 space-y-4">
      {/* Search Bar */}
      <button
        onClick={onOpenSearch}
        className="w-full min-h-[42px] px-4 rounded-full bg-[#151c2b] border border-white/[0.07] flex items-center gap-2.5 text-sm text-[#6f7b91] hover:border-white/20 transition-colors cursor-pointer"
      >
        <Search className="w-4 h-4 shrink-0" />
        <span className="truncate">{s.searchVideo}</span>
      </button>

      {/* Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { id: 'all', label: s.all },
            { id: 'new', label: s.new },
            { id: 'trend', label: s.trend },
            { id: 'subs', label: s.subscriptions },
          ] as const
        ).map((pill) => {
          const active = filter === pill.id;
          return (
            <button
              key={pill.id}
              onClick={() => setFilter(pill.id)}
              className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-white text-[#0a0e17]'
                  : 'bg-[#151c2b] text-[#9aa4b5] border border-white/[0.07] hover:text-white'
              }`}
            >
              {pill.label}
            </button>
          );
        })}
        {onOpenExplore && (
          <button
            onClick={() => onOpenExplore('trend')}
            className="min-h-[34px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 bg-[#151c2b] border border-white/20 text-white hover:bg-white hover:text-[#0a0e17] transition-colors cursor-pointer"
          >
            Kəşf · Challenge
          </button>
        )}
      </div>

      {/* Empty state for Subscriptions filter */}
      {filter === 'subs' && longVideos.length === 0 ? (
        <div className="rounded-2xl bg-[#131823] border border-white/[0.07] py-12 px-6 text-center space-y-3">
          <p className="text-sm font-semibold text-white">Hələ takip etdiyiniz kanal yoxdur</p>
          <p className="text-xs text-[#8b95a7]">
            Kanalları takip etdikdə yeni videolar burada görünəcək.
          </p>
          <button
            onClick={() => setFilter('all')}
            className="min-h-[36px] px-4 rounded-full qz-blue-btn text-white text-xs font-semibold cursor-pointer"
          >
            {s.all}
          </button>
        </div>
      ) : longVideos.length === 0 && shortPreviews.length === 0 ? (
        <div className="rounded-2xl bg-[#131823] border border-white/[0.07] py-14 px-6 text-center space-y-2.5">
          <Play className="w-8 h-8 text-[#38bdf8] mx-auto opacity-80" />
          <p className="text-sm font-semibold text-white">Hələ video paylaşılmayıb</p>
          <p className="text-xs text-[#8b95a7] max-w-sm mx-auto">
            Yüklənən real videolar və Shorts-lar burada görünəcək.
          </p>
        </div>
      ) : (
        <>
          {/* First long videos */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {longVideos.slice(0, 3).map(renderCard)}
          </div>
        </>
      )}

      {/* Inline Shorts Shelf */}
      {shortPreviews.length > 0 && (
        <section className="space-y-3 pt-2 pb-1">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-[#38bdf8]" fill="currentColor" />
              <span>{s.shorts}</span>
            </h2>
            <button
              onClick={() => onOpenShorts()}
              className="text-xs font-semibold text-[#3b82f6] hover:underline cursor-pointer"
            >
              {s.all}
            </button>
          </div>

          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
            {shortPreviews.map((sh) => (
              <button
                key={sh.id}
                onClick={() => onOpenShorts(sh.id)}
                className="relative w-32 sm:w-36 aspect-[9/15] shrink-0 rounded-2xl overflow-hidden bg-[#131823] border border-white/[0.08] cursor-pointer group keep-white"
              >
                {sh.thumbnailUrl ? (
                  <img
                    src={sh.thumbnailUrl}
                    alt={sh.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                  />
                ) : (
                  <SceneArtwork variant={getSceneVariant(sh.id)} />
                )}
                <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/85 to-transparent" />
                <span className="absolute bottom-2 left-2 text-[11px] font-semibold text-white tabular-nums flex items-center gap-1">
                  <Play className="w-3 h-3" fill="currentColor" />
                  {formatCompactCount(sh.viewsCount)}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Remaining long videos */}
      {filter !== 'subs' && longVideos.length > 3 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {longVideos.slice(3).map(renderCard)}
        </div>
      )}
    </div>
  );
};
