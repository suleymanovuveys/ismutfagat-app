import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, Trash2, X } from 'lucide-react';
import type { StoryItem, StorySurfaceTheme } from '../types';
import { formatRelativeTime, formatRemainingHours } from '../lib/mediaUtils';
import { Avatar } from './Avatar';

interface StoryViewerProps {
  stories: StoryItem[];
  initialIndex: number;
  currentUid: string | null;
  onClose: () => void;
  onMarkSeen: (storyId: string) => void;
  onDelete: (story: StoryItem) => Promise<void>;
}

const THEME_CLASSES: Record<StorySurfaceTheme, string> = {
  obsidian: 'bg-[#09090b] text-[#fafafa]',
  charcoal: 'bg-[#18181b] text-[#fafafa]',
  silver: 'bg-[#d4d4d8] text-[#09090b]',
  ivory: 'bg-[#fafafa] text-[#09090b]',
};

const STORY_DURATION_MS = 6000;

export const StoryViewer: React.FC<StoryViewerProps> = ({
  stories,
  initialIndex,
  currentUid,
  onClose,
  onMarkSeen,
  onDelete,
}) => {
  const [index, setIndex] = useState(initialIndex);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);

  const story = stories[index];

  useEffect(() => {
    if (!story) {
      onClose();
      return;
    }
    onMarkSeen(story.id);
    setProgress(0);
  }, [index, story?.id]);

  useEffect(() => {
    if (paused || !story) return;
    const step = 100 / (STORY_DURATION_MS / 60);
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev + step >= 100) {
          if (index + 1 < stories.length) {
            setIndex((i) => i + 1);
          } else {
            onClose();
          }
          return 0;
        }
        return prev + step;
      });
    }, 60);
    return () => window.clearInterval(timer);
  }, [paused, index, stories.length, story]);

  if (!story) return null;

  const isLightSurface =
    story.mediaType === 'text' &&
    (story.surfaceTheme === 'silver' || story.surfaceTheme === 'ivory');

  return (
    <div className="fixed inset-0 z-50 bg-black flex items-center justify-center">
      <div
        className={`relative w-full h-full sm:max-w-[420px] sm:h-[88vh] sm:rounded-2xl overflow-hidden flex flex-col ${
          story.mediaType === 'photo'
            ? 'bg-black text-[#fafafa]'
            : THEME_CLASSES[story.surfaceTheme]
        }`}
      >
        {story.mediaType === 'photo' && story.mediaUrl && (
          <img
            src={story.mediaUrl}
            alt={story.text || story.authorName}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}

        {/* Top scrim */}
        <div
          className={`relative z-10 pt-3 px-3 pb-6 space-y-3 ${
            story.mediaType === 'photo'
              ? 'bg-gradient-to-b from-black/75 to-transparent'
              : ''
          }`}
        >
          {/* Segmented 24h story progress */}
          <div className="flex gap-1">
            {stories.map((s, i) => (
              <div
                key={s.id}
                className={`h-[2px] flex-1 rounded-full overflow-hidden ${
                  isLightSurface ? 'bg-black/20' : 'bg-white/25'
                }`}
              >
                <div
                  className={`h-full ${isLightSurface ? 'bg-[#09090b]' : 'bg-[#fafafa]'}`}
                  style={{
                    width: i < index ? '100%' : i === index ? `${progress}%` : '0%',
                  }}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <Avatar src={story.authorAvatarUrl} name={story.authorName} size="xs" />
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">{story.authorName}</div>
                <div className={`text-[10px] ${isLightSurface ? 'text-black/60' : 'text-white/70'}`}>
                  {formatRelativeTime(story.createdAt)} · {formatRemainingHours(story.expiresAtMs)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? 'Resume story' : 'Pause story'}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center cursor-pointer"
              >
                {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              {currentUid === story.authorId && (
                <button
                  onClick={async () => {
                    await onDelete(story);
                    onClose();
                  }}
                  aria-label="Delete story"
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                onClick={onClose}
                aria-label="Close story"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Center story body */}
        <div className="relative z-10 flex-1 flex items-center justify-center px-8 text-center">
          {story.mediaType === 'text' && (
            <p className="font-display text-2xl font-semibold leading-snug tracking-tight">
              {story.text}
            </p>
          )}
        </div>

        {/* Bottom caption for photo stories */}
        {story.mediaType === 'photo' && story.text && (
          <div className="relative z-10 px-5 pt-10 pb-6 bg-gradient-to-t from-black/85 to-transparent">
            <p className="text-sm text-[#fafafa] leading-relaxed">{story.text}</p>
          </div>
        )}

        {/* Tap areas for prev/next */}
        <button
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
          aria-label="Previous story"
          className="absolute inset-y-20 left-0 w-1/3 z-[5] cursor-pointer flex items-center justify-start pl-2 opacity-0 hover:opacity-100 transition-opacity"
        >
          {index > 0 && <ChevronLeft className="w-6 h-6" />}
        </button>
        <button
          onClick={() => {
            if (index + 1 < stories.length) setIndex((i) => i + 1);
            else onClose();
          }}
          aria-label="Next story"
          className="absolute inset-y-20 right-0 w-1/3 z-[5] cursor-pointer flex items-center justify-end pr-2 opacity-0 hover:opacity-100 transition-opacity"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
};
