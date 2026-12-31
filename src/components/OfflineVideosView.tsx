import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Download, Play, Trash2, WifiOff } from 'lucide-react';
import {
  MAX_OFFLINE_LONG_VIDEOS,
  MAX_OFFLINE_SHORT_VIDEOS,
  type OfflineVideoMeta,
  clearAllOfflineVideos,
  formatBytesCompact,
  listOfflineVideos,
  offlineMetaToVideoItem,
  removeOfflineVideo,
} from '../lib/offlineVideos';
import { formatDuration } from '../lib/mediaUtils';
import type { VideoItem } from '../types';
import { getSceneVariant } from './HomeView';
import { SceneArtwork } from './SceneArtwork';

interface OfflineVideosViewProps {
  onBack: () => void;
  onPlayOfflineVideo: (video: VideoItem) => void;
  onNotify?: (msg: string) => void;
}

export const OfflineVideosView: React.FC<OfflineVideosViewProps> = ({
  onBack,
  onPlayOfflineVideo,
  onNotify,
}) => {
  const [items, setItems] = useState<OfflineVideoMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'long' | 'short'>('all');

  const reload = async () => {
    setLoading(true);
    const list = await listOfflineVideos();
    setItems(list);
    setLoading(false);
  };

  useEffect(() => {
    void reload();
  }, []);

  const stats = useMemo(() => {
    let long = 0;
    let short = 0;
    let bytes = 0;
    for (const item of items) {
      if (item.kind === 'long') long += 1;
      else short += 1;
      bytes += item.sizeBytes || 0;
    }
    return { long, short, bytes };
  }, [items]);

  const filtered = useMemo(() => {
    if (filter === 'all') return items;
    return items.filter((i) => i.kind === filter);
  }, [items, filter]);

  const handleDelete = async (id: string) => {
    await removeOfflineVideo(id);
    setItems((prev) => prev.filter((i) => i.id !== id));
    onNotify?.('Video oflayn yaddaşdan silindi');
  };

  const handleClearAll = async () => {
    if (items.length === 0) return;
    await clearAllOfflineVideos();
    setItems([]);
    onNotify?.('Bütün oflayn videolar silindi');
  };

  return (
    <div className="qz-page-enter max-w-2xl mx-auto px-4 pt-4 pb-24 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            aria-label="Geri"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-white cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="font-display text-lg font-bold text-white">Oflayn videolar</h1>
            <p className="text-[11px] text-[#8b95a7] flex items-center gap-1">
              <WifiOff className="w-3 h-3 text-[#38bdf8]" />
              <span>İnternetsiz izləmək üçün cihazda saxlanılır</span>
            </p>
          </div>
        </div>
        {items.length > 0 && (
          <button
            onClick={() => void handleClearAll()}
            className="text-xs font-semibold text-rose-400 hover:text-rose-300 cursor-pointer shrink-0"
          >
            Hamısını sil
          </button>
        )}
      </div>

      {/* Quota cards */}
      <div className="grid grid-cols-3 gap-2.5 text-center">
        <div className="p-3 rounded-2xl bg-[#131823] border border-white/[0.07]">
          <div className="text-sm font-bold text-white tabular-nums">
            {stats.long.toLocaleString('az-AZ')}
            <span className="text-[10px] font-normal text-[#6f7b91]">
              /{MAX_OFFLINE_LONG_VIDEOS.toLocaleString('az-AZ')}
            </span>
          </div>
          <div className="text-[10.5px] text-[#8b95a7] mt-0.5">Uzun video</div>
        </div>
        <div className="p-3 rounded-2xl bg-[#131823] border border-white/[0.07]">
          <div className="text-sm font-bold text-white tabular-nums">
            {stats.short.toLocaleString('az-AZ')}
            <span className="text-[10px] font-normal text-[#6f7b91]">
              /{MAX_OFFLINE_SHORT_VIDEOS.toLocaleString('az-AZ')}
            </span>
          </div>
          <div className="text-[10.5px] text-[#8b95a7] mt-0.5">Qısa (Shorts)</div>
        </div>
        <div className="p-3 rounded-2xl bg-[#131823] border border-white/[0.07]">
          <div className="text-sm font-bold text-[#38bdf8] tabular-nums">
            {formatBytesCompact(stats.bytes)}
          </div>
          <div className="text-[10.5px] text-[#8b95a7] mt-0.5">Yaddaş</div>
        </div>
      </div>

      {/* Filter pills */}
      <div className="flex items-center gap-2">
        {(
          [
            { id: 'all', label: `Hamısı (${items.length})` },
            { id: 'long', label: `Uzun (${stats.long})` },
            { id: 'short', label: `Shorts (${stats.short})` },
          ] as const
        ).map((pill) => (
          <button
            key={pill.id}
            onClick={() => setFilter(pill.id)}
            className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold cursor-pointer ${
              filter === pill.id
                ? 'bg-white text-[#0a0e17]'
                : 'bg-[#151c2b] border border-white/[0.08] text-[#9aa4b5]'
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-[#8b95a7]">Yüklənir...</div>
      ) : filtered.length === 0 ? (
        <div className="py-14 px-6 rounded-2xl bg-[#131823] border border-white/[0.07] text-center space-y-2.5">
          <Download className="w-8 h-8 text-[#38bdf8] mx-auto opacity-80" />
          <p className="text-sm font-semibold text-white">Hələ oflayn video yoxdur</p>
          <p className="text-xs text-[#8b95a7] max-w-xs mx-auto leading-relaxed">
            İstənilən videoda və ya Shorts paylaşım menyusunda &ldquo;Yüklə&rdquo; düyməsini basaraq internetsiz izləmək üçün saxlaya bilərsiniz.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="flex items-center gap-3 p-2 rounded-2xl bg-[#131823] border border-white/[0.07]"
            >
              <button
                onClick={() => onPlayOfflineVideo(offlineMetaToVideoItem(item))}
                className="relative w-28 aspect-video rounded-xl overflow-hidden bg-black shrink-0 cursor-pointer keep-white"
              >
                {item.thumbnailUrl ? (
                  <img
                    src={item.thumbnailUrl}
                    alt={item.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <SceneArtwork variant={getSceneVariant(item.id)} />
                )}
                <span className="absolute inset-0 bg-black/25 flex items-center justify-center">
                  <Play className="w-5 h-5 text-white" fill="currentColor" />
                </span>
                <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono text-white tabular-nums">
                  {formatDuration(item.durationSec)}
                </span>
              </button>

              <button
                onClick={() => onPlayOfflineVideo(offlineMetaToVideoItem(item))}
                className="min-w-0 flex-1 text-left space-y-1 cursor-pointer"
              >
                <p className="text-sm font-semibold text-white line-clamp-2 leading-snug">
                  {item.title}
                </p>
                <p className="text-[11px] text-[#8b95a7] truncate">
                  {item.authorName} · {item.kind === 'short' ? 'Shorts' : 'Video'} ·{' '}
                  {formatBytesCompact(item.sizeBytes)}
                </p>
              </button>

              <button
                onClick={() => void handleDelete(item.id)}
                aria-label="Sil"
                className="w-9 h-9 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
