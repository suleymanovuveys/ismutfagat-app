import React from 'react';
import { BarChart3, Film, Music2, Trophy, Users, Zap } from 'lucide-react';
import { type AppLang, t } from '../lib/i18n';

interface CreateSheetProps {
  open: boolean;
  lang: AppLang;
  onClose: () => void;
  onUploadVideo: () => void;
  onCreateShort: () => void;
  onPickSound: () => void;
  onOpenExploreTab?: (tab: 'challenges' | 'polls' | 'communities') => void;
}

export const CreateSheet: React.FC<CreateSheetProps> = ({
  open,
  lang,
  onClose,
  onUploadVideo,
  onCreateShort,
  onPickSound,
  onOpenExploreTab,
}) => {
  if (!open) return null;
  const s = t(lang);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#121826] border-t border-x border-white/10 rounded-t-[28px] px-5 pt-3 pb-7 pb-safe space-y-4 qz-page-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-white/20 rounded-full mx-auto" />
        <h2 className="font-display text-lg font-bold text-center text-white">{s.create}</h2>

        <div className="space-y-1.5">
          <button
            onClick={() => {
              onClose();
              onUploadVideo();
            }}
            className="w-full p-3.5 rounded-2xl hover:bg-white/[0.05] flex items-center gap-4 text-left transition-colors cursor-pointer"
          >
            <div className="w-11 h-11 rounded-xl bg-[#18233a] border border-[#2f7cf6]/30 flex items-center justify-center text-[#38bdf8] shrink-0">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">{s.uploadVideo}</div>
              <div className="text-xs text-[#8b95a7]">{s.uploadVideoSub} · Qaim AI altyazı</div>
            </div>
          </button>

          <button
            onClick={() => {
              onClose();
              onCreateShort();
            }}
            className="w-full p-3.5 rounded-2xl hover:bg-white/[0.05] flex items-center gap-4 text-left transition-colors cursor-pointer"
          >
            <div className="w-11 h-11 rounded-xl bg-[#18233a] border border-amber-400/25 flex items-center justify-center text-amber-400 shrink-0">
              <Zap className="w-5 h-5" fill="currentColor" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">{s.shootShort}</div>
              <div className="text-xs text-[#8b95a7]">{s.shootShortSub}</div>
            </div>
          </button>

          <button
            onClick={() => {
              onClose();
              onPickSound();
            }}
            className="w-full p-3.5 rounded-2xl hover:bg-white/[0.05] flex items-center gap-4 text-left transition-colors cursor-pointer"
          >
            <div className="w-11 h-11 rounded-xl bg-[#18233a] border border-white/15 flex items-center justify-center text-[#cbd5e1] shrink-0">
              <Music2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">{s.pickSound}</div>
              <div className="text-xs text-[#8b95a7]">{s.pickSoundSub}</div>
            </div>
          </button>

          {onOpenExploreTab && (
            <div className="grid grid-cols-3 gap-2 pt-2">
              <button
                onClick={() => {
                  onClose();
                  onOpenExploreTab('challenges');
                }}
                className="p-3 rounded-2xl bg-[#182135] border border-white/[0.08] flex flex-col items-center gap-1.5 text-[11px] font-semibold text-white cursor-pointer"
              >
                <Trophy className="w-4 h-4 text-amber-400" />
                <span>Challenge</span>
              </button>
              <button
                onClick={() => {
                  onClose();
                  onOpenExploreTab('polls');
                }}
                className="p-3 rounded-2xl bg-[#182135] border border-white/[0.08] flex flex-col items-center gap-1.5 text-[11px] font-semibold text-white cursor-pointer"
              >
                <BarChart3 className="w-4 h-4 text-[#38bdf8]" />
                <span>Sorğu</span>
              </button>
              <button
                onClick={() => {
                  onClose();
                  onOpenExploreTab('communities');
                }}
                className="p-3 rounded-2xl bg-[#182135] border border-white/[0.08] flex flex-col items-center gap-1.5 text-[11px] font-semibold text-white cursor-pointer"
              >
                <Users className="w-4 h-4 text-white" />
                <span>İcma</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
