import React from 'react';
import { Award, BarChart3, Clock, Globe2, Lock, RotateCcw } from 'lucide-react';
import type { AchievementBadge, ProfileSettings, VideoItem } from '../types';
import { formatCompactCount } from '../lib/mediaUtils';
import type { CreatorAnalyticsSummary, MemoryItem } from '../lib/socialHubService';

interface ProfileInsightsPanelProps {
  mode: 'achievements' | 'memories' | 'analytics';
  isOwner: boolean;
  settings: ProfileSettings;
  badges?: AchievementBadge[];
  memories?: MemoryItem[];
  analytics?: CreatorAnalyticsSummary;
  onReshareMemory?: (video: VideoItem) => void;
  onPlayVideo?: (video: VideoItem) => void;
}

export const ProfileInsightsPanel: React.FC<ProfileInsightsPanelProps> = ({
  mode,
  isOwner,
  settings,
  badges = [],
  memories = [],
  analytics,
  onReshareMemory,
  onPlayVideo,
}) => {
  if (mode === 'achievements') {
    const unlockedCount = badges.filter((b) => b.unlocked).length;
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1 text-xs text-[#8b95a7]">
          <span className="flex items-center gap-1.5 font-semibold text-white">
            <Award className="w-4 h-4 text-amber-400" />
            <span>Nailiyyətlər</span>
          </span>
          <span className="tabular-nums">
            {unlockedCount} / {badges.length} açılıb
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {badges.map((b) => {
            const pct = b.target > 0 ? Math.min(100, Math.round((b.progress / b.target) * 100)) : 0;
            return (
              <div
                key={b.id}
                className={`rounded-2xl border p-3.5 space-y-2 ${
                  b.unlocked
                    ? 'bg-[#171f30] border-white/25'
                    : 'bg-[#111621] border-white/[0.06] opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">{b.title}</span>
                  <span
                    className={`text-[10px] font-semibold ${
                      b.unlocked ? 'text-emerald-400' : 'text-[#6f7b91]'
                    }`}
                  >
                    {b.unlocked ? 'Qazanıldı ✓' : `${b.progress}/${b.target}`}
                  </span>
                </div>
                <p className="text-[11px] text-[#9aa4b5]">{b.description}</p>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${b.unlocked ? 'bg-white' : 'bg-[#38bdf8]/60'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (mode === 'memories') {
    if (!isOwner && settings.memoriesPrivate) {
      return (
        <div className="rounded-2xl bg-[#131823] border border-white/[0.07] py-10 px-4 text-center space-y-2">
          <Lock className="w-6 h-6 text-[#8b95a7] mx-auto" />
          <p className="text-xs text-[#cbd5e1]">Bu istifadəçinin xatirələri gizli saxlanılır.</p>
        </div>
      );
    }
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1 text-xs">
          <span className="flex items-center gap-1.5 font-semibold text-white">
            <Clock className="w-4 h-4 text-[#38bdf8]" />
            <span>Bu gün keçmişdə</span>
          </span>
          <span className="text-[#8b95a7] text-[11px]">
            {settings.memoriesPrivate ? 'Yalnız siz görürsünüz' : 'İctimai'}
          </span>
        </div>
        {memories.length === 0 ? (
          <div className="rounded-2xl bg-[#131823] border border-white/[0.07] py-10 px-5 text-center space-y-1.5">
            <p className="text-sm font-semibold text-white">Keçmiş illərdən bu günə xatirə yoxdur</p>
            <p className="text-xs text-[#8b95a7]">
              Bu gün paylaşdığınız videolar və statuslar gələn il eyni tarixdə burada görünəcək.
            </p>
          </div>
        ) : (
          memories.map((mem) => (
            <div
              key={mem.id}
              className="rounded-2xl bg-[#131823] border border-white/[0.08] p-3.5 flex items-center gap-3"
            >
              <div className="w-16 h-16 rounded-xl overflow-hidden bg-black shrink-0">
                {mem.thumbnailUrl ? (
                  <img src={mem.thumbnailUrl} alt={mem.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[10px] text-[#8b95a7]">
                    {mem.yearsAgo} il
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-[11px] font-semibold text-[#38bdf8]">
                  {mem.yearsAgo} il əvvəl bu gün
                </div>
                <button
                  onClick={() => mem.sourceVideo && onPlayVideo?.(mem.sourceVideo)}
                  className="text-left text-xs font-semibold text-white line-clamp-2 cursor-pointer"
                >
                  {mem.title}
                </button>
              </div>
              {isOwner && mem.sourceVideo && onReshareMemory && (
                <button
                  onClick={() => onReshareMemory(mem.sourceVideo!)}
                  className="min-h-[34px] px-3 rounded-full bg-white text-[#0a0e17] text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Yenidən</span>
                </button>
              )}
            </div>
          ))
        )}
      </div>
    );
  }

  // Real Creator Analytics (ZERO fabricated country data!)
  if (!isOwner && !settings.showStats) {
    return (
      <div className="rounded-2xl bg-[#131823] border border-white/[0.07] py-10 text-center text-xs text-[#8b95a7]">
        Statistika bu profil üçün gizli saxlanılır.
      </div>
    );
  }

  if (!analytics) return null;
  const maxMonthViews = Math.max(1, ...analytics.monthlyActivity.map((m) => m.views));

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-1.5 px-1 text-xs font-semibold text-white">
        <BarChart3 className="w-4 h-4 text-[#38bdf8]" />
        <span>Real İzləyici Statistikası</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-center">
        {[
          { label: 'Baxış', value: formatCompactCount(analytics.totalViews) },
          { label: 'Bəyənmə', value: formatCompactCount(analytics.totalLikes) },
          { label: 'Şərh', value: formatCompactCount(analytics.totalComments) },
          { label: 'İzləyici', value: formatCompactCount(analytics.followersCount) },
          { label: 'Uzun / Shorts', value: `${analytics.longCount} / ${analytics.shortsCount}` },
          { label: 'Video cavab', value: String(analytics.repliesCount) },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl bg-[#131823] border border-white/[0.07] p-3.5"
          >
            <div className="text-lg font-bold text-white tabular-nums">{stat.value}</div>
            <div className="text-[11px] text-[#8b95a7]">{stat.label}</div>
          </div>
        ))}
      </div>

      {analytics.monthlyActivity.length > 0 && (
        <div className="rounded-2xl bg-[#131823] border border-white/[0.07] p-4 space-y-2.5">
          <div className="text-xs font-semibold text-white">Aylıq aktivlik (baxış)</div>
          <div className="flex items-end gap-2 h-24">
            {analytics.monthlyActivity.map((m) => (
              <div key={m.label} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                <div
                  className="w-full max-w-[32px] rounded-t-md bg-white/80"
                  style={{ height: `${Math.max(8, Math.round((m.views / maxMonthViews) * 100))}%` }}
                  title={`${m.label}: ${m.views} baxış, ${m.videos} video`}
                />
                <span className="text-[9px] text-[#8b95a7] font-mono">{m.label.slice(2)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-2xl bg-[#131823] border border-white/[0.07] p-3.5 flex items-start gap-2.5">
        <Globe2 className="w-4 h-4 text-[#8b95a7] shrink-0 mt-0.5" />
        <div className="text-[11px] text-[#9aa4b5] leading-relaxed">
          {settings.country ? (
            <>
              Profil ölkəsi (istifadəçi qeydi): <strong className="text-white">{settings.country}</strong>.
              <br />
            </>
          ) : null}
          İzləyicilərin ölkələr üzrə dəqiq geolokasiya analitikası server tərəfində toplanmır — uydurma faizlər göstərilmir.
        </div>
      </div>
    </div>
  );
};
