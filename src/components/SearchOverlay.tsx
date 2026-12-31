import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpLeft, Search, X } from 'lucide-react';
import type { VideoItem, VideoMeta } from '../types';
import { type AppLang, t } from '../lib/i18n';
import { formatCompactCount } from '../lib/mediaUtils';
import { searchVideosWithTranscript } from '../lib/socialHubService';
import { getSceneVariant } from './HomeView';
import { SceneArtwork } from './SceneArtwork';

interface SearchOverlayProps {
  open: boolean;
  lang: AppLang;
  videos: VideoItem[];
  videoMetaById?: Record<string, VideoMeta>;
  onClose: () => void;
  onSelectVideo: (video: VideoItem) => void;
  onOpenExplore?: (tab?: 'trend' | 'challenges' | 'polls' | 'communities') => void;
}

const RECENTS_KEY = 'qaimzeki_recent_searches';

const DEFAULT_RECENTS: string[] = [];

export const SearchOverlay: React.FC<SearchOverlayProps> = ({
  open,
  lang,
  videos,
  videoMetaById = {},
  onClose,
  onSelectVideo,
  onOpenExplore,
}) => {
  const s = t(lang);
  const [query, setQuery] = useState('');
  const [recents, setRecents] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as string[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_RECENTS;
  });

  const results = useMemo(() => {
    const q = query.trim();
    if (!q) return [];
    return searchVideosWithTranscript(videos, videoMetaById, q);
  }, [query, videos, videoMetaById]);

  if (!open) return null;

  const persistRecents = (next: string[]) => {
    setRecents(next);
    try {
      localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const commitRecent = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    persistRecents([clean, ...recents.filter((r) => r !== clean)].slice(0, 6));
  };

  const removeRecent = (term: string) => {
    persistRecents(recents.filter((r) => r !== term));
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0a0e17] text-[#f5f7fb] flex flex-col max-w-2xl mx-auto w-full">
      <div className="h-16 px-3 flex items-center gap-2 border-b border-white/[0.08]">
        <button
          onClick={onClose}
          aria-label="Back"
          className="min-h-[42px] min-w-[42px] flex items-center justify-center text-[#cbd5e1] hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="relative flex-1">
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRecent(query);
            }}
            placeholder={s.searchVideo}
            className="w-full min-h-[42px] px-4 pr-9 rounded-full bg-[#151c2b] border border-white/10 text-sm text-white placeholder:text-[#6f7b91] focus:outline-none focus:border-[#2f7cf6]"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              aria-label="Clear"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8b95a7] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {recents.length > 0 && (
          <div className="space-y-1">
            <div className="text-[11px] font-semibold tracking-wider text-[#6f7b91] px-1 pb-2">
              {s.recentSearches}
            </div>
            {recents.map((item) => (
              <div
                key={item}
                className="w-full py-2 px-2 rounded-xl hover:bg-white/[0.04] flex items-center justify-between gap-2"
              >
                <button
                  onClick={() => setQuery(item)}
                  className="flex items-center gap-3 text-sm text-[#e2e8f0] flex-1 text-left cursor-pointer"
                >
                  <Search className="w-4 h-4 text-[#6f7b91] shrink-0" />
                  <span className="truncate">{item}</span>
                </button>
                <button
                  onClick={() => removeRecent(item)}
                  aria-label="Remove"
                  className="text-[#6f7b91] hover:text-white p-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setQuery(item)}
                  aria-label="Fill"
                  className="text-[#6f7b91] hover:text-white p-1 cursor-pointer"
                >
                  <ArrowUpLeft className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {query.trim() && (
          <div className="space-y-3">
            <div className="text-[11px] font-semibold tracking-wider text-[#6f7b91] px-1">
              {s.results}
            </div>
            {results.length === 0 ? (
              <p className="text-sm text-[#8b95a7] px-1 py-4">Heç bir nəticə tapılmadı.</p>
            ) : (
              results.map(({ video: vid, matchedInTranscript, matchedHashtag }) => (
                <button
                  key={vid.id}
                  onClick={() => {
                    commitRecent(query);
                    onClose();
                    onSelectVideo(vid);
                  }}
                  className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/[0.04] text-left cursor-pointer"
                >
                  <div className="w-28 aspect-video rounded-lg overflow-hidden bg-[#161e2e] shrink-0 keep-white">
                    {vid.thumbnailUrl ? (
                      <img src={vid.thumbnailUrl} alt={vid.title} className="w-full h-full object-cover" />
                    ) : (
                      <SceneArtwork variant={getSceneVariant(vid.id)} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-white line-clamp-2">{vid.title}</div>
                    <div className="text-xs text-[#8b95a7] mt-1 tabular-nums">
                      {vid.authorName} · {formatCompactCount(vid.viewsCount)} {s.views}
                    </div>
                    {(matchedInTranscript || matchedHashtag) && (
                      <div className="text-[10px] text-[#38bdf8] mt-0.5">
                        {matchedHashtag ? matchedHashtag : 'Videoda danışılan sözdə tapıldı'}
                      </div>
                    )}
                  </div>
                </button>
              ))
            )}
          </div>
        )}
        {onOpenExplore && (
          <button
            onClick={() => {
              onClose();
              onOpenExplore('trend');
            }}
            className="w-full min-h-[42px] rounded-xl bg-[#151c2b] border border-white/10 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
          >
            Kəşf, Challenge, Sorğular və İcmaları aç
          </button>
        )}
      </div>
    </div>
  );
};
