import React from 'react';
import { AlertTriangle, Bell, CheckCheck, Trash2 } from 'lucide-react';
import type { NotificationItem } from '../types';
import { type AppLang, t } from '../lib/i18n';
import { formatRelativeTime } from '../lib/mediaUtils';
import { Avatar } from './Avatar';

interface NotificationsViewProps {
  lang: AppLang;
  isSignedIn: boolean;
  notifications: NotificationItem[];
  onSignIn: () => void;
  onMarkRead: (item: NotificationItem) => void;
  onMarkAllRead: () => void;
  onDelete: (item: NotificationItem) => void;
  onNavigate: (item: NotificationItem) => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  lang,
  isSignedIn,
  notifications,
  onSignIn,
  onMarkRead,
  onMarkAllRead,
  onDelete,
  onNavigate,
}) => {
  const s = t(lang);
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="qz-page-enter max-w-2xl mx-auto px-4 pt-5 pb-24 space-y-5">
      <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-3.5">
        <div>
          <h1 className="font-display text-xl font-bold text-white">{s.notifications}</h1>
          <p className="text-xs text-[#8b95a7] mt-0.5 tabular-nums">
            {unreadCount > 0 ? `${unreadCount} ${s.unread.toLowerCase()}` : s.all}
          </p>
        </div>

        {isSignedIn && unreadCount > 0 && (
          <button
            onClick={onMarkAllRead}
            className="min-h-[36px] px-3 rounded-full bg-[#151c2b] border border-white/10 text-xs font-medium text-[#cbd5e1] flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCheck className="w-4 h-4 text-[#3b82f6]" />
            <span>{s.markAllRead}</span>
          </button>
        )}
      </div>

      {!isSignedIn ? (
        <div className="py-14 px-6 text-center rounded-2xl bg-[#131823] border border-white/[0.08] space-y-4">
          <Bell className="w-8 h-8 text-[#f59e0b] mx-auto" />
          <p className="text-sm font-medium text-white">{s.notifications}</p>
          <button
            onClick={onSignIn}
            className="min-h-[42px] px-6 rounded-full qz-blue-btn text-white text-sm font-semibold cursor-pointer"
          >
            {s.signIn}
          </button>
        </div>
      ) : notifications.length === 0 ? (
        <div className="py-14 text-center rounded-2xl bg-[#131823] border border-white/[0.08]">
          <p className="text-sm text-[#8b95a7]">{s.noNotifs}</p>
        </div>
      ) : (
        <div className="divide-y divide-white/[0.06] rounded-2xl bg-[#131823] border border-white/[0.08] overflow-hidden">
          {notifications.map((item) => {
            const isWarning = item.type === 'warning';
            return (
              <div
                key={item.id}
                className={`px-4 py-3 flex items-center justify-between gap-3 ${
                  isWarning
                    ? item.read
                      ? 'bg-amber-500/8 border-l-2 border-l-amber-500/60'
                      : 'bg-amber-500/15 border-l-2 border-l-amber-400'
                    : item.read
                    ? ''
                    : 'bg-[#2563eb]/10'
                }`}
              >
                <button
                  onClick={() => {
                    if (!item.read) onMarkRead(item);
                    onNavigate(item);
                  }}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                >
                  {isWarning ? (
                    <div className="w-9 h-9 rounded-full bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-4 h-4 text-amber-400" />
                    </div>
                  ) : (
                    <Avatar src={item.actorAvatarUrl} name={item.actorName} size="sm" />
                  )}
                  <div className="min-w-0">
                    {isWarning && (
                      <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400 mb-0.5">
                        Admin xəbərdarlığı
                      </div>
                    )}
                    <p className={`text-sm ${isWarning ? 'text-amber-100' : 'text-[#e2e8f0]'}`}>
                      {!isWarning && <span className="font-bold text-white">{item.actorName} </span>}
                      {item.summary}
                    </p>
                    <span className="text-xs text-[#6f7b91]">{formatRelativeTime(item.createdAt)}</span>
                  </div>
                </button>
                <button
                  onClick={() => onDelete(item)}
                  className="text-[#6f7b91] hover:text-white cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
