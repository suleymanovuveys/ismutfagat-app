import React from 'react';
import { Home, LayoutGrid, MessageCircle, Plus } from 'lucide-react';
import type { ActiveView, NavTab } from '../types';
import { type AppLang, t } from '../lib/i18n';
import { UveysAILogo } from './UveysAILogo';

interface BottomNavProps {
  activeView: ActiveView;
  lang: AppLang;
  unreadMessagesCount: number;
  uveysAlertCount?: number;
  onSelect: (tab: NavTab) => void;
  onOpenCreate: () => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeView,
  lang,
  unreadMessagesCount,
  uveysAlertCount = 0,
  onSelect,
  onOpenCreate,
}) => {
  const s = t(lang);

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-[#0a0e17]/98 border-t border-white/[0.08]"
    >
      <div className="max-w-lg mx-auto h-full grid grid-cols-5 items-center px-1.5">
        {/* 1. Ev (Ana səhifə) */}
        <button
          type="button"
          onClick={() => onSelect('home')}
          className={`relative flex flex-col items-center justify-center gap-1 min-h-[48px] min-w-0 px-0.5 rounded-xl transition-colors cursor-pointer ${
            activeView === 'home' ? 'text-[#3b82f6]' : 'text-[#8b95a7] hover:text-white'
          }`}
        >
          <Home className="w-[20px] h-[20px]" strokeWidth={activeView === 'home' ? 2.25 : 1.75} />
          <span className="text-[10px] font-semibold leading-none truncate max-w-full">
            {lang === 'az' ? 'Ev' : s.home}
          </span>
        </button>

        {/* 2. Shorts */}
        <button
          type="button"
          onClick={() => onSelect('shorts')}
          className={`relative flex flex-col items-center justify-center gap-1 min-h-[48px] min-w-0 px-0.5 rounded-xl transition-colors cursor-pointer ${
            activeView === 'shorts' ? 'text-[#3b82f6]' : 'text-[#8b95a7] hover:text-white'
          }`}
        >
          <LayoutGrid
            className="w-[20px] h-[20px]"
            strokeWidth={activeView === 'shorts' ? 2.25 : 1.75}
          />
          <span className="text-[10px] font-semibold leading-none truncate max-w-full">
            {s.shorts}
          </span>
        </button>

        {/* 3. Central blue + Create button */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={onOpenCreate}
            aria-label={s.create}
            className="w-12 h-9 rounded-xl qz-blue-btn text-white keep-white flex items-center justify-center shadow-[0_4px_16px_rgba(37,99,235,0.45)] active:scale-95 transition-transform cursor-pointer"
          >
            <Plus className="w-5 h-5" strokeWidth={2.5} />
          </button>
        </div>

        {/* 4. Mesajlar */}
        <button
          type="button"
          onClick={() => onSelect('messages')}
          className={`relative flex flex-col items-center justify-center gap-1 min-h-[48px] min-w-0 px-0.5 rounded-xl transition-colors cursor-pointer ${
            activeView === 'messages' ? 'text-[#3b82f6]' : 'text-[#8b95a7] hover:text-white'
          }`}
        >
          <span className="relative inline-flex">
            <MessageCircle
              className="w-[20px] h-[20px]"
              strokeWidth={activeView === 'messages' ? 2.25 : 1.75}
            />
            {unreadMessagesCount > 0 && (
              <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-[#2563eb] text-white keep-white text-[9px] font-bold leading-[15px] text-center tabular-nums">
                {unreadMessagesCount > 9 ? '9+' : unreadMessagesCount}
              </span>
            )}
          </span>
          <span className="text-[10px] font-semibold leading-none truncate max-w-full">
            {lang === 'az' ? 'Mesaj' : s.messages}
          </span>
        </button>

        {/* 5. UveysAI */}
        <button
          type="button"
          onClick={() => onSelect('uveysai')}
          className={`relative flex flex-col items-center justify-center gap-1 min-h-[48px] min-w-0 px-0.5 rounded-xl transition-colors cursor-pointer ${
            activeView === 'uveysai' ? 'text-[#38bdf8]' : 'text-[#8b95a7] hover:text-white'
          }`}
        >
          <span className="relative inline-flex">
            <UveysAILogo
              size="xs"
              className={activeView === 'uveysai' ? 'ring-1.5 ring-[#38bdf8]' : 'opacity-85'}
            />
            {uveysAlertCount > 0 && (
              <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-white keep-white text-[9px] font-bold leading-[15px] text-center tabular-nums">
                {uveysAlertCount > 9 ? '9+' : uveysAlertCount}
              </span>
            )}
          </span>
          <span className="text-[10px] font-semibold leading-none truncate max-w-full">
            {s.uveysai}
          </span>
        </button>
      </div>
    </nav>
  );
};
