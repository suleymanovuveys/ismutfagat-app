import React from 'react';
import { Bell } from 'lucide-react';
import type { PublicProfile } from '../types';
import { Avatar } from './Avatar';
import { QaimzekiLogo } from './QaimzekiLogo';

interface TopBarProps {
  currentProfile: PublicProfile | null;
  unreadCount: number;
  onOpenProfile: () => void;
  onOpenNotifications: () => void;
  onGoHome: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  currentProfile,
  unreadCount,
  onOpenProfile,
  onOpenNotifications,
  onGoHome,
}) => {
  return (
    <header className="sticky top-0 z-40 h-14 pt-safe bg-[#0a0e17]/97 border-b border-white/[0.06]">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Left: ismutfagat logo + wordmark */}
        <button
          onClick={onGoHome}
          aria-label="ismutfagat Home"
          className="cursor-pointer hover:opacity-90 transition-opacity flex items-center"
        >
          <QaimzekiLogo size={28} withWordmark wordmarkClassName="text-[17px]" />
        </button>

        {/* Right: Notification bell + user avatar */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Bildirişlər"
            className="relative min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-[#f59e0b] hover:bg-white/[0.05] transition-colors cursor-pointer"
          >
            <Bell className="w-[20px] h-[20px]" fill={unreadCount > 0 ? 'currentColor' : 'none'} />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#2563eb] text-white keep-white text-[9px] font-bold leading-[16px] text-center tabular-nums">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Profil və kanal"
            className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center hover:bg-white/[0.05] transition-colors cursor-pointer"
          >
            <Avatar
              src={currentProfile?.avatarUrl}
              name={currentProfile?.displayName || 'U'}
              size="xs"
              gradientClass="bg-gradient-to-br from-[#22d3ee] to-[#2563eb]"
              className="w-8 h-8 text-xs font-bold ring-1 ring-white/10"
            />
          </button>
        </div>
      </div>
    </header>
  );
};
