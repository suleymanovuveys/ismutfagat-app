import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Film,
  KeyRound,
  Mail,
  RefreshCw,
  Search,
  Send,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import type { ChannelItem, PublicProfile, VideoItem } from '../types';
import {
  changeUmailPassword,
  deleteAdminUmailAccount,
  fetchAdminOverview,
  sendAdminUmailWarning,
  type AdminOverviewData,
} from '../lib/umailClient';
import { PRIMARY_ADMIN_EMAIL } from '../lib/securityService';
import type { AdminWarningRecord } from '../lib/adminControlStore';
import { Avatar } from './Avatar';

type AdminTab = 'videos' | 'accounts' | 'warn' | 'password';

interface AdminControlPanelProps {
  adminEmail: string;
  videos: VideoItem[];
  profiles: PublicProfile[];
  channels: ChannelItem[];
  warnings: AdminWarningRecord[];
  onDeleteVideo: (video: VideoItem, reason: string) => Promise<void>;
  onDeleteAccount: (target: {
    uid: string;
    channelId?: string;
    displayName: string;
    reason: string;
  }) => Promise<void>;
  onSendWarning: (params: {
    recipientId: string; // uid or '*'
    recipientLabel: string;
    recipientUmail?: string;
    targetType: AdminWarningRecord['targetType'];
    targetId: string;
    message: string;
  }) => Promise<void>;
  onOpenSecurityCenter?: () => void;
  onNotify?: (msg: string) => void;
  onBack: () => void;
}

export const AdminControlPanel: React.FC<AdminControlPanelProps> = ({
  adminEmail,
  videos,
  profiles,
  channels,
  warnings,
  onDeleteVideo,
  onDeleteAccount,
  onSendWarning,
  onOpenSecurityCenter,
  onNotify,
  onBack,
}) => {
  const [tab, setTab] = useState<AdminTab>('videos');
  const [search, setSearch] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);

  // Server Umail accounts overview
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);

  // Warning composer
  const [warnMode, setWarnMode] = useState<'single' | 'broadcast'>('single');
  const [warnRecipientUid, setWarnRecipientUid] = useState('');
  const [warnSubject, setWarnSubject] = useState('Rəsmi Admin Xəbərdarlığı');
  const [warnMessage, setWarnMessage] = useState('');
  const [sendingWarn, setSendingWarn] = useState(false);

  // Password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [savingPw, setSavingPw] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    const res = await fetchAdminOverview();
    setLoadingOverview(false);
    if (res.ok) {
      setOverview(res.data);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const filteredVideos = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return videos;
    return videos.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        (v.authorName || '').toLowerCase().includes(q) ||
        v.id.toLowerCase().includes(q)
    );
  }, [videos, search]);

  const mergedAccounts = useMemo(() => {
    const map = new Map<
      string,
      {
        uid: string;
        displayName: string;
        handle: string;
        avatarUrl: string;
        umail?: string;
        channelId?: string;
        followersCount: number;
        source: 'app' | 'umail' | 'both';
        isPrimaryAdmin: boolean;
      }
    >();

    for (const p of profiles) {
      const ch = channels.find((c) => c.ownerId === p.uid);
      map.set(p.uid, {
        uid: p.uid,
        displayName: p.displayName || ch?.name || 'İstifadəçi',
        handle: p.handle || ch?.handle || 'user',
        avatarUrl: p.avatarUrl || ch?.avatarUrl || '',
        channelId: ch?.id,
        followersCount: Math.max(p.followersCount || 0, ch?.subscribersCount || 0),
        source: 'app',
        isPrimaryAdmin: false,
      });
    }

    for (const u of overview?.accounts || []) {
      const existing = map.get(u.uid);
      if (existing) {
        existing.umail = u.umail;
        existing.source = 'both';
        existing.isPrimaryAdmin = u.isAdmin || u.umail === PRIMARY_ADMIN_EMAIL;
      } else {
        map.set(u.uid, {
          uid: u.uid,
          displayName: u.displayName || u.handle,
          handle: u.handle,
          avatarUrl: '',
          umail: u.umail,
          followersCount: 0,
          source: 'umail',
          isPrimaryAdmin: u.isAdmin || u.umail === PRIMARY_ADMIN_EMAIL,
        });
      }
    }

    const q = search.trim().toLowerCase();
    return Array.from(map.values()).filter((acc) => {
      if (!q) return true;
      return (
        acc.displayName.toLowerCase().includes(q) ||
        acc.handle.toLowerCase().includes(q) ||
        (acc.umail || '').toLowerCase().includes(q)
      );
    });
  }, [profiles, channels, overview, search]);

  const handleQuickWarn = (params: {
    recipientUid: string;
    label: string;
    umail?: string;
    subject?: string;
  }) => {
    setWarnMode('single');
    setWarnRecipientUid(params.recipientUid);
    setWarnSubject(params.subject || 'Rəsmi Admin Xəbərdarlığı');
    setWarnMessage(`Hörmətli ${params.label}, `);
    setTab('warn');
  };

  const handleDeleteVideoClick = async (video: VideoItem) => {
    const key = `vid:${video.id}`;
    if (confirmKey !== key) {
      setConfirmKey(key);
      return;
    }
    setBusyKey(key);
    try {
      await onDeleteVideo(video, 'Admin tərəfindən silindi');
      setConfirmKey(null);
      onNotify?.('Video silindi.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Video silinə bilmədi.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteAccountClick = async (acc: (typeof mergedAccounts)[number]) => {
    if (acc.isPrimaryAdmin) {
      onNotify?.('Baş admin hesabı silinə bilməz.');
      return;
    }
    const key = `acc:${acc.uid}`;
    if (confirmKey !== key) {
      setConfirmKey(key);
      return;
    }
    setBusyKey(key);
    try {
      if (acc.source === 'umail' || acc.source === 'both') {
        await deleteAdminUmailAccount(acc.uid).catch(() => {});
      }
      await onDeleteAccount({
        uid: acc.uid,
        channelId: acc.channelId,
        displayName: acc.displayName,
        reason: 'Admin tərəfindən silindi',
      });
      setConfirmKey(null);
      await loadOverview();
      onNotify?.('Hesab və kanal silindi.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Hesab silinə bilmədi.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSendWarningSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = warnMessage.trim();
    if (!msg) {
      onNotify?.('Xəbərdarlıq mətnini yazın.');
      return;
    }

    if (warnMode === 'single' && !warnRecipientUid) {
      onNotify?.('Zəhmət olmasa alıcı seçin.');
      return;
    }

    setSendingWarn(true);
    try {
      const targetAcc = mergedAccounts.find((a) => a.uid === warnRecipientUid);
      await onSendWarning({
        recipientId: warnMode === 'broadcast' ? '*' : warnRecipientUid,
        recipientLabel:
          warnMode === 'broadcast' ? 'Bütün istifadəçilər' : targetAcc?.displayName || 'İstifadəçi',
        recipientUmail: targetAcc?.umail,
        targetType: warnMode === 'broadcast' ? 'broadcast' : 'account',
        targetId: warnMode === 'broadcast' ? 'all' : warnRecipientUid,
        message: msg,
      });

      // Also deliver into Umail inbox when server is available
      await sendAdminUmailWarning({
        broadcast: warnMode === 'broadcast',
        toUmail: warnMode === 'single' ? targetAcc?.umail : undefined,
        subject: warnSubject.trim() || 'Rəsmi Admin Xəbərdarlığı',
        message: msg,
      }).catch(() => {});

      setWarnMessage('');
      onNotify?.(
        warnMode === 'broadcast'
          ? 'Xəbərdarlıq bütün istifadəçilərə göndərildi.'
          : 'Xəbərdarlıq istifadəçiyə göndərildi.'
      );
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Xəbərdarlıq göndərilmədi.');
    } finally {
      setSendingWarn(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    if (newPassword.length < 4) {
      setPwMsg({ ok: false, text: 'Yeni şifrə ən azı 4 simvol olmalıdır.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwMsg({ ok: false, text: 'Yeni şifrələr uyğun gəlmir.' });
      return;
    }
    setSavingPw(true);
    const res = await changeUmailPassword({
      currentPassword,
      newPassword,
    });
    setSavingPw(false);
    if (!res.ok) {
      setPwMsg({ ok: false, text: res.message });
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPwMsg({ ok: true, text: res.message });
    onNotify?.(res.message);
  };

  const totalLong = videos.filter((v) => v.kind === 'long').length;
  const totalShorts = videos.filter((v) => v.kind === 'short').length;

  return (
    <div className="qz-page-enter max-w-2xl mx-auto px-4 pt-4 pb-24 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Geri"
            className="w-10 h-10 rounded-xl bg-[#131823] border border-white/[0.08] flex items-center justify-center text-white cursor-pointer shrink-0 hover:bg-[#1a2234]"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-lg font-bold text-white flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Admin Paneli</span>
            </h1>
            <p className="text-[11px] text-[#8b95a7] truncate">{adminEmail || PRIMARY_ADMIN_EMAIL}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loadingOverview}
          className="h-9 px-3 rounded-xl bg-[#131823] border border-white/[0.08] text-xs font-medium text-[#cbd5e1] flex items-center gap-1.5 cursor-pointer hover:bg-[#1a2234] disabled:opacity-50 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingOverview ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Yenilə</span>
        </button>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl bg-[#131823] border border-white/[0.07] p-3">
          <div className="text-[11px] text-[#8b95a7]">Videolar</div>
          <div className="text-lg font-bold text-white tabular-nums mt-0.5">{videos.length}</div>
          <div className="text-[10px] text-[#64748b]">
            {totalLong} uzun · {totalShorts} qısa
          </div>
        </div>
        <div className="rounded-2xl bg-[#131823] border border-white/[0.07] p-3">
          <div className="text-[11px] text-[#8b95a7]">Hesablar</div>
          <div className="text-lg font-bold text-white tabular-nums mt-0.5">{mergedAccounts.length}</div>
          <div className="text-[10px] text-[#64748b]">
            {overview ? `${overview.accountsCount} Umail` : 'Aktiv'}
          </div>
        </div>
        <div className="rounded-2xl bg-[#131823] border border-white/[0.07] p-3">
          <div className="text-[11px] text-[#8b95a7]">Uyarılar</div>
          <div className="text-lg font-bold text-amber-400 tabular-nums mt-0.5">{warnings.length}</div>
          <div className="text-[10px] text-[#64748b]">Göndərilib</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-[#131823] border border-white/[0.08]">
        {(
          [
            { id: 'videos', label: 'Videolar', icon: Film },
            { id: 'accounts', label: 'Hesablar', icon: Users },
            { id: 'warn', label: 'Uyarı', icon: AlertTriangle },
            { id: 'password', label: 'Şifrə', icon: KeyRound },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setConfirmKey(null);
              }}
              className={`min-h-[38px] px-1.5 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                active ? 'bg-amber-500 text-[#0a0e17]' : 'text-[#9aa4b5] hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Search bar for Videos & Accounts */}
      {(tab === 'videos' || tab === 'accounts') && (
        <div className="relative">
          <Search className="w-4 h-4 text-[#6f7b91] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tab === 'videos' ? 'Video və ya müəllif axtar...' : 'Hesab, @ad və ya Umail axtar...'}
            className="w-full min-h-[42px] pl-10 pr-4 rounded-xl bg-[#131823] border border-white/[0.08] text-sm text-white placeholder:text-[#6f7b91] focus:outline-none focus:border-amber-400"
          />
        </div>
      )}

      {/* VIDEOS TAB */}
      {tab === 'videos' && (
        <div className="space-y-2">
          {filteredVideos.length === 0 ? (
            <div className="rounded-2xl bg-[#131823] border border-white/[0.07] p-8 text-center text-xs text-[#8b95a7]">
              Heç bir video tapılmadı.
            </div>
          ) : (
            filteredVideos.map((v) => {
              const key = `vid:${v.id}`;
              const confirming = confirmKey === key;
              const busy = busyKey === key;
              return (
                <div
                  key={v.id}
                  className="rounded-2xl bg-[#131823] border border-white/[0.07] p-3 flex items-center gap-3"
                >
                  <div className="w-16 h-11 rounded-lg bg-[#0a0e17] overflow-hidden shrink-0 border border-white/[0.06]">
                    {v.thumbnailUrl ? (
                      <img src={v.thumbnailUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#64748b]">
                        <Film className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{v.title}</p>
                    <p className="text-[11px] text-[#8b95a7] truncate">
                      {v.authorName || 'İstifadəçi'} · {v.kind === 'short' ? 'Shorts' : 'Uzun'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        handleQuickWarn({
                          recipientUid: v.authorId,
                          label: v.authorName || 'İstifadəçi',
                          subject: `Video xəbərdarlığı: ${v.title.slice(0, 40)}`,
                        })
                      }
                      title="Xəbərdarlıq göndər"
                      className="h-8 w-8 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 flex items-center justify-center cursor-pointer hover:bg-amber-500/25"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDeleteVideoClick(v)}
                      className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50 ${
                        confirming
                          ? 'bg-rose-500 text-white'
                          : 'bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{busy ? '...' : confirming ? 'Təsdiq?' : 'Sil'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ACCOUNTS TAB */}
      {tab === 'accounts' && (
        <div className="space-y-2">
          {mergedAccounts.length === 0 ? (
            <div className="rounded-2xl bg-[#131823] border border-white/[0.07] p-8 text-center text-xs text-[#8b95a7]">
              Heç bir hesab tapılmadı.
            </div>
          ) : (
            mergedAccounts.map((acc) => {
              const key = `acc:${acc.uid}`;
              const confirming = confirmKey === key;
              const busy = busyKey === key;
              return (
                <div
                  key={acc.uid}
                  className="rounded-2xl bg-[#131823] border border-white/[0.07] p-3 flex items-center gap-3"
                >
                  <Avatar src={acc.avatarUrl} name={acc.displayName} size="sm" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{acc.displayName}</p>
                      {acc.isPrimaryAdmin && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-bold shrink-0">
                          ADMIN
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#8b95a7] truncate">
                      @{acc.handle}
                      {acc.umail ? ` · ${acc.umail}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!acc.isPrimaryAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickWarn({
                              recipientUid: acc.uid,
                              label: acc.displayName,
                              umail: acc.umail,
                            })
                          }
                          title="Xəbərdarlıq göndər"
                          className="h-8 w-8 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 flex items-center justify-center cursor-pointer hover:bg-amber-500/25"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteAccountClick(acc)}
                          className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50 ${
                            confirming
                              ? 'bg-rose-500 text-white'
                              : 'bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{busy ? '...' : confirming ? 'Silinsin?' : 'Sil'}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* WARNINGS TAB */}
      {tab === 'warn' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSendWarningSubmit}
            className="rounded-2xl bg-[#131823] border border-white/[0.08] p-4 space-y-3.5"
          >
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0a0e17] border border-white/[0.07]">
              <button
                type="button"
                onClick={() => setWarnMode('single')}
                className={`min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer ${
                  warnMode === 'single' ? 'bg-amber-500 text-[#0a0e17]' : 'text-[#8b95a7]'
                }`}
              >
                Tək istifadəçi
              </button>
              <button
                type="button"
                onClick={() => setWarnMode('broadcast')}
                className={`min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer ${
                  warnMode === 'broadcast' ? 'bg-amber-500 text-[#0a0e17]' : 'text-[#8b95a7]'
                }`}
              >
                Hamıya uyarı
              </button>
            </div>

            {warnMode === 'single' && (
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-[#8b95a7]">İstifadəçi seçin</label>
                <select
                  value={warnRecipientUid}
                  onChange={(e) => setWarnRecipientUid(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0a0e17] border border-white/12 text-xs text-white focus:outline-none focus:border-amber-400"
                >
                  <option value="">Seçin...</option>
                  {mergedAccounts
                    .filter((a) => !a.isPrimaryAdmin)
                    .map((a) => (
                      <option key={a.uid} value={a.uid}>
                        {a.displayName} (@{a.handle}){a.umail ? ` — ${a.umail}` : ''}
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[#8b95a7]">Başlıq (Umail üçün)</label>
              <input
                value={warnSubject}
                onChange={(e) => setWarnSubject(e.target.value)}
                maxLength={120}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#0a0e17] border border-white/12 text-xs text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[#8b95a7]">Xəbərdarlıq mətni</label>
              <textarea
                required
                rows={4}
                value={warnMessage}
                onChange={(e) => setWarnMessage(e.target.value)}
                placeholder="Qayda pozuntusu və ya vacib elan..."
                maxLength={500}
                className="w-full px-3 py-2.5 rounded-xl bg-[#0a0e17] border border-white/12 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-amber-400 resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={sendingWarn}
              className="w-full min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0a0e17] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{sendingWarn ? 'Göndərilir...' : 'Uyarı göndər (Bildiriş + Umail)'}</span>
            </button>
          </form>

          {warnings.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-xs font-semibold text-[#8b95a7] px-1">Göndərilən xəbərdarlıqlar</h2>
              <div className="divide-y divide-white/[0.06] rounded-2xl bg-[#131823] border border-white/[0.07] overflow-hidden">
                {warnings.slice(0, 20).map((w) => (
                  <div key={w.id} className="p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-amber-300 truncate">
                        {w.recipientLabel}
                      </span>
                      <span className="text-[10px] text-[#64748b] shrink-0">
                        {new Date(w.createdAtMs).toLocaleString('az-AZ', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-xs text-[#cbd5e1] leading-relaxed">{w.message}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* PASSWORD TAB */}
      {tab === 'password' && (
        <form
          onSubmit={handlePasswordSubmit}
          className="rounded-2xl bg-[#131823] border border-white/[0.08] p-4 space-y-3.5"
        >
          <div className="flex items-center gap-2.5 pb-1">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4 text-amber-400" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Admin şifrəsini dəyiş</h2>
              <p className="text-[11px] text-[#8b95a7]">{PRIMARY_ADMIN_EMAIL}</p>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-[#8b95a7]">Cari şifrə</label>
            <div className="relative">
              <input
                type={showPw ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="İlk təyinatdırsa boş qoyula bilər"
                className="w-full min-h-[42px] pl-3.5 pr-10 rounded-xl bg-[#0a0e17] border border-white/12 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8b95a7] cursor-pointer"
              >
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-[#8b95a7]">Yeni şifrə</label>
            <input
              type={showPw ? 'text' : 'password'}
              required
              minLength={4}
              maxLength={64}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Ən azı 4 simvol"
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0a0e17] border border-white/12 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-[#8b95a7]">Yeni şifrəni təkrarlayın</label>
            <input
              type={showPw ? 'text' : 'password'}
              required
              minLength={4}
              maxLength={64}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Təkrar yazın"
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0a0e17] border border-white/12 text-sm text-white placeholder:text-[#64748b] focus:outline-none focus:border-amber-400"
            />
          </div>

          {pwMsg && (
            <div
              className={`rounded-xl px-3 py-2 text-xs flex items-center gap-2 ${
                pwMsg.ok
                  ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/15 border border-rose-500/30 text-rose-300'
              }`}
            >
              {pwMsg.ok ? <Check className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
              <span>{pwMsg.text}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={savingPw}
            className="w-full min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0a0e17] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <KeyRound className="w-4 h-4" />
            <span>{savingPw ? 'Yadda saxlanılır...' : 'Yeni şifrəni yadda saxla'}</span>
          </button>

          <p className="text-[11px] text-[#64748b] flex items-center gap-1.5 leading-relaxed">
            <Mail className="w-3.5 h-3.5 shrink-0" />
            <span>Şifrə serverdə şifrələnmiş şəkildə saxlanılır və növbəti girişdə dərhal qüvvəyə minir.</span>
          </p>
        </form>
      )}

      {/* Optional link to full Security Center */}
      {onOpenSecurityCenter && (
        <button
          type="button"
          onClick={onOpenSecurityCenter}
          className="w-full rounded-2xl bg-[#131823] border border-white/[0.07] px-4 py-3.5 flex items-center justify-between text-left hover:bg-[#1a2234] cursor-pointer"
        >
          <span className="flex items-center gap-2.5 text-xs font-semibold text-white">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Təhlükəsizlik Mərkəzi & Hesabatlar</span>
          </span>
          <span className="text-xs text-[#6f7b91]">›</span>
        </button>
      )}
    </div>
  );
};
