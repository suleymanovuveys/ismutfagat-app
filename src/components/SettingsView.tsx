import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  ChevronRight,
  Download,
  Globe,
  HelpCircle,
  Info,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Moon,
  Play,
  Search,
  Shield,
  ShieldCheck,
  Smartphone,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { type AppLang, LANGUAGE_OPTIONS, t } from '../lib/i18n';
import type { ChannelItem, PublicProfile, VideoItem } from '../types';
import type { AdminWarningRecord } from '../lib/adminControlStore';
import { AccountAboutPage } from './AccountAboutPage';
import { AdminControlPanel } from './AdminControlPanel';
import { Avatar } from './Avatar';
import { OfflineVideosView } from './OfflineVideosView';
import { SecurityReportPanel } from './SecurityReportPanel';
import { UmailView } from './UmailView';
import { UmailLogo } from './UmailLogo';
import { fetchUmailMailbox } from '../lib/umailClient';

const LazyQaimzekiMapView = lazy(() =>
  import('./QaimzekiMapView').then((m) => ({ default: m.QaimzekiMapView }))
);
import { isAdminEmail, type SecurityAuditContext } from '../lib/securityAudit';
import { auth } from '../lib/firebase';
import {
  disableAppLock,
  isAppLockEnabled,
  setAppLockPasscode,
} from '../lib/appLock';
import {
  MAX_OFFLINE_LONG_VIDEOS,
  MAX_OFFLINE_SHORT_VIDEOS,
  getOfflineCounts,
} from '../lib/offlineVideos';

export type SettingsPage =
  | 'main'
  | 'accountAbout'
  | 'umail'
  | 'language'
  | 'notifications'
  | 'privacy'
  | 'offline'
  | 'map'
  | 'security'
  | 'admin';

interface SettingsViewProps {
  lang: AppLang;
  isDark: boolean;
  currentUser: PublicProfile | null;
  channelName?: string;
  channelCreatedAt?: number | { toMillis?: () => number };
  fallbackEmail?: string | null;
  initialPage?: SettingsPage;
  securityAuditContext?: SecurityAuditContext;
  adminData?: {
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
      recipientId: string;
      recipientLabel: string;
      recipientUmail?: string;
      targetType: AdminWarningRecord['targetType'];
      targetId: string;
      message: string;
    }) => Promise<void>;
  };
  onChangeLang: (lang: AppLang) => void;
  onToggleTheme: () => void;
  onOpenProfile: () => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onPlayOfflineVideo?: (video: VideoItem) => void;
  onNotify?: (msg: string) => void;
  onBack: () => void;
}

const PREFS_KEY = 'qaimzeki_settings_prefs';
const QUALITY_OPTIONS = ['Avto', '1080p', '720p', '480p'] as const;
const MSG_PRIVACY_OPTIONS = ['Hamıdan', 'İzlədiklərim', 'Heç kim'] as const;

const DEFAULT_TOGGLES = {
  push: true,
  email: false,
  likes: true,
  comments: true,
  subs: true,
  subVideos: true,
  soundUsers: false,
  newMsgs: true,
  quiet: false,
  privateAcc: false,
  allowSound: true,
};

const ToggleSwitch: React.FC<{ checked: boolean; onChange: () => void }> = ({
  checked,
  onChange,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={onChange}
    className={`w-11 h-6 rounded-full relative transition-colors shrink-0 cursor-pointer ${
      checked ? 'bg-[#2563eb]' : 'bg-[#64748b]/40'
    }`}
  >
    <span
      className={`w-4.5 h-4.5 rounded-full bg-white absolute top-[3px] transition-transform shadow-sm ${
        checked ? 'translate-x-[23px]' : 'translate-x-[3px]'
      }`}
    />
  </button>
);

export const SettingsView: React.FC<SettingsViewProps> = ({
  lang,
  isDark,
  currentUser,
  channelName,
  channelCreatedAt,
  fallbackEmail,
  initialPage = 'main',
  securityAuditContext,
  adminData,
  onChangeLang,
  onToggleTheme,
  onOpenProfile,
  onOpenAuth,
  onSignOut,
  onPlayOfflineVideo,
  onNotify,
  onBack,
}) => {
  const s = t(lang);
  const [page, setPage] = useState<SettingsPage>(initialPage);
  const [langSearch, setLangSearch] = useState('');
  const [infoModal, setInfoModal] = useState<'help' | 'about' | 'delete' | 'security' | null>(null);
  const [appLockOn, setAppLockOn] = useState<boolean>(() => isAppLockEnabled());
  const [showLockModal, setShowLockModal] = useState(false);
  const [lockPin, setLockPin] = useState('');
  const [lockPinConfirm, setLockPinConfirm] = useState('');
  const [lockError, setLockError] = useState('');
  const [offlineSummary, setOfflineSummary] = useState({ long: 0, short: 0 });
  const [umailSummary, setUmailSummary] = useState<{ umail: string; unread: number }>({
    umail: '',
    unread: 0,
  });

  const [toggles, setToggles] = useState(() => {
    try {
      const saved = localStorage.getItem(PREFS_KEY);
      if (saved) return { ...DEFAULT_TOGGLES, ...(JSON.parse(saved).toggles || {}) };
    } catch {
      // ignore
    }
    return DEFAULT_TOGGLES;
  });

  const [videoQuality, setVideoQuality] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(PREFS_KEY);
      if (saved) return JSON.parse(saved).videoQuality || 'Avto';
    } catch {
      // ignore
    }
    return 'Avto';
  });

  const [msgPrivacy, setMsgPrivacy] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(PREFS_KEY);
      if (saved) return JSON.parse(saved).msgPrivacy || 'Hamıdan';
    } catch {
      // ignore
    }
    return 'Hamıdan';
  });

  useEffect(() => {
    setPage(initialPage);
  }, [initialPage]);

  useEffect(() => {
    setAppLockOn(isAppLockEnabled());
    if (page === 'main') {
      void getOfflineCounts().then((c) => setOfflineSummary({ long: c.long, short: c.short }));
      if (currentUser) {
        void fetchUmailMailbox().then((res) => {
          if (res.ok) {
            setUmailSummary({ umail: res.data.umail, unread: res.data.unreadCount });
          }
        });
      }
    }
  }, [page, currentUser]);

  const openLockSetupModal = () => {
    setLockPin('');
    setLockPinConfirm('');
    setLockError('');
    setShowLockModal(true);
  };

  const handleToggleAppLock = () => {
    if (appLockOn) {
      disableAppLock();
      setAppLockOn(false);
      onNotify?.('Proqram şifrəsi söndürüldü');
    } else {
      openLockSetupModal();
    }
  };

  const renderLockModal = () =>
    showLockModal ? (
      <div
        className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
        onClick={() => setShowLockModal(false)}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (lockPin.trim().length < 4) {
              setLockError('Şifrə ən azı 4 simvol olmalıdır.');
              return;
            }
            if (lockPin.trim() !== lockPinConfirm.trim()) {
              setLockError('Yazdığınız şifrələr uyğun gəlmir.');
              return;
            }
            const res = await setAppLockPasscode(lockPin);
            if (!res.ok) {
              setLockError(res.message || 'Şifrə saxlanıla bilmədi.');
              return;
            }
            setAppLockOn(true);
            setShowLockModal(false);
            onNotify?.('İstəyə bağlı proqram şifrəsi aktiv edildi');
          }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-sm rounded-2xl bg-[#121826] border border-white/10 p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white">Proqram şifrəsi</h2>
            <button
              type="button"
              onClick={() => setShowLockModal(false)}
              className="text-[#8b95a7] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <p className="text-xs text-[#8b95a7] leading-relaxed">
            Bu şifrə tam istəyə bağlıdır. Aktiv etsəniz, ismutfagat-ı hər dəfə açanda bu şifrəni soruşacaq.
          </p>
          <input
            type="password"
            value={lockPin}
            onChange={(e) => {
              setLockPin(e.target.value);
              setLockError('');
            }}
            placeholder="Yeni şifrə (4–16 simvol)"
            maxLength={16}
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0a0e17] border border-white/10 text-sm text-white focus:outline-none focus:border-[#38bdf8]"
          />
          <input
            type="password"
            value={lockPinConfirm}
            onChange={(e) => {
              setLockPinConfirm(e.target.value);
              setLockError('');
            }}
            placeholder="Şifrəni təkrar yazın"
            maxLength={16}
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0a0e17] border border-white/10 text-sm text-white focus:outline-none focus:border-[#38bdf8]"
          />
          {lockError && (
            <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
              {lockError}
            </p>
          )}
          <button
            type="submit"
            className="w-full min-h-[42px] rounded-xl qz-blue-btn text-white text-sm font-semibold cursor-pointer"
          >
            Şifrəni saxla
          </button>
        </form>
      </div>
    ) : null;

  useEffect(() => {
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({ toggles, videoQuality, msgPrivacy })
      );
    } catch {
      // ignore
    }
  }, [toggles, videoQuality, msgPrivacy]);

  const flip = (k: keyof typeof DEFAULT_TOGGLES) =>
    setToggles((prev: typeof DEFAULT_TOGGLES) => ({ ...prev, [k]: !prev[k] }));

  const cycleQuality = () => {
    const idx = QUALITY_OPTIONS.indexOf(videoQuality as (typeof QUALITY_OPTIONS)[number]);
    setVideoQuality(QUALITY_OPTIONS[(idx + 1) % QUALITY_OPTIONS.length]);
  };

  const cycleMsgPrivacy = () => {
    const idx = MSG_PRIVACY_OPTIONS.indexOf(msgPrivacy as (typeof MSG_PRIVACY_OPTIONS)[number]);
    setMsgPrivacy(MSG_PRIVACY_OPTIONS[(idx + 1) % MSG_PRIVACY_OPTIONS.length]);
  };

  const currentLangLabel =
    LANGUAGE_OPTIONS.find((l) => l.code === lang)?.nativeName || 'Azərbaycanca';

  const filteredLangs = useMemo(() => {
    const q = langSearch.trim().toLowerCase();
    if (!q) return LANGUAGE_OPTIONS;
    return LANGUAGE_OPTIONS.filter(
      (l) =>
        l.nativeName.toLowerCase().includes(q) ||
        l.englishName.toLowerCase().includes(q) ||
        (l.azName ? l.azName.toLowerCase().includes(q) : false) ||
        l.code.includes(q)
    );
  }, [langSearch]);

  const isAdmin =
    Boolean(securityAuditContext?.myAdminRole) ||
    isAdminEmail(auth.currentUser?.email || securityAuditContext?.currentUserEmail);

  // Account About sub-page
  if (page === 'accountAbout') {
    return (
      <AccountAboutPage
        currentUser={currentUser}
        channelName={channelName}
        channelCreatedAt={channelCreatedAt}
        fallbackEmail={fallbackEmail || securityAuditContext?.currentUserEmail}
        onOpenAuth={onOpenAuth}
        onBack={() => setPage('main')}
      />
    );
  }

  // Umail (@umail.com) sub-page
  if (page === 'umail') {
    return (
      <UmailView
        isAuthenticated={Boolean(currentUser)}
        onOpenAuth={onOpenAuth}
        onNotify={onNotify}
        onUnreadChange={(count, umail) => setUmailSummary({ umail, unread: count })}
        onBack={() => setPage('main')}
      />
    );
  }

  // U xəritə sub-page (lazy-loaded to keep app startup fast)
  if (page === 'map') {
    return (
      <Suspense
        fallback={
          <div className="fixed inset-0 z-50 bg-[#07080a] text-white flex flex-col items-center justify-center gap-3">
            <div className="w-8 h-8 rounded-full border-2 border-white/25 border-t-white animate-spin" />
            <p className="text-xs font-semibold text-[#9ca3af]">U xəritə 3D yüklənir...</p>
          </div>
        }
      >
        <LazyQaimzekiMapView
          isDark={isDark}
          onBack={() => setPage('main')}
          onNotify={onNotify}
        />
      </Suspense>
    );
  }

  // Offline Videos sub-page
  if (page === 'offline') {
    return (
      <OfflineVideosView
        onBack={() => setPage('main')}
        onPlayOfflineVideo={(vid) => onPlayOfflineVideo?.(vid)}
        onNotify={onNotify}
      />
    );
  }

  // Admin Control Panel sub-page
  if (page === 'admin' && isAdmin && adminData) {
    return (
      <AdminControlPanel
        adminEmail={auth.currentUser?.email || fallbackEmail || securityAuditContext?.currentUserEmail || ''}
        videos={adminData.videos}
        profiles={adminData.profiles}
        channels={adminData.channels}
        warnings={adminData.warnings}
        onDeleteVideo={adminData.onDeleteVideo}
        onDeleteAccount={adminData.onDeleteAccount}
        onSendWarning={adminData.onSendWarning}
        onOpenSecurityCenter={() => setPage('security')}
        onNotify={onNotify}
        onBack={() => setPage('main')}
      />
    );
  }

  // Admin Security Report sub-page
  if (page === 'security') {
    const fallbackCtx: SecurityAuditContext = {
      currentUserEmail: auth.currentUser?.email || null,
      videosCount: 0,
      storiesCount: 0,
      profilesCount: 0,
      channelsCount: 0,
      violations: [],
      diagnostics: [],
      bannedAccounts: [],
      moderationLogs: [],
      externalMediaUrls: [],
    };
    return (
      <SecurityReportPanel
        auditContext={securityAuditContext || fallbackCtx}
        onBack={() => setPage('main')}
      />
    );
  }

  // Language sub-page
  if (page === 'language') {
    return (
      <div className="qz-page-enter max-w-2xl mx-auto px-4 pt-4 pb-24 space-y-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setPage('main')}
            aria-label="Back"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-white cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="font-display text-lg font-bold text-white">{s.language}</h1>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#6f7b91] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={langSearch}
            onChange={(e) => setLangSearch(e.target.value)}
            placeholder={s.searchLang}
            className="w-full min-h-[40px] pl-10 pr-4 rounded-full bg-[#151c2b] border border-white/[0.08] text-sm text-white placeholder:text-[#6f7b91] focus:outline-none focus:border-[#2f7cf6]"
          />
        </div>

        <div className="divide-y divide-white/[0.06] rounded-2xl bg-[#131823] border border-white/[0.07] overflow-hidden">
          {filteredLangs.map((item) => {
            const active = item.code === lang;
            return (
              <button
                key={item.code}
                onClick={() => onChangeLang(item.code)}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.04] cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-[#1c2538] border border-white/10 text-[#cbd5e1] text-[11px] font-bold flex items-center justify-center">
                    {item.badge}
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-white">{item.nativeName}</div>
                    <div className="text-[11px] text-[#8b95a7]">{item.englishName}</div>
                  </div>
                </div>
                {active && <Check className="w-4 h-4 text-[#3b82f6]" />}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // Notifications sub-page
  if (page === 'notifications') {
    return (
      <div className="qz-page-enter max-w-2xl mx-auto px-4 pt-4 pb-24 space-y-5">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setPage('main')}
            aria-label="Back"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-white cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="font-display text-lg font-bold text-white">{s.notifications}</h1>
        </div>

        <section className="space-y-2">
          <div className="text-[11px] font-semibold tracking-wider text-[#6f7b91] px-1">
            {s.general}
          </div>
          <div className="rounded-2xl bg-[#131823] border border-white/[0.07] divide-y divide-white/[0.06]">
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Bell className="w-4 h-4 text-[#f59e0b]" />
                <span className="text-sm text-white">{s.pushNotif}</span>
              </div>
              <ToggleSwitch checked={toggles.push} onChange={() => flip('push')} />
            </div>
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-[#38bdf8]" />
                <span className="text-sm text-white">{s.emailNotif}</span>
              </div>
              <ToggleSwitch checked={toggles.email} onChange={() => flip('email')} />
            </div>
          </div>
        </section>

        <section className="space-y-2">
          <div className="text-[11px] font-semibold tracking-wider text-[#6f7b91] px-1">
            {s.activity}
          </div>
          <div className="rounded-2xl bg-[#131823] border border-white/[0.07] divide-y divide-white/[0.06]">
            {(
              [
                ['likes', s.likes],
                ['comments', s.commentsReplies],
                ['subs', s.newSubscribers],
                ['subVideos', s.subVideos],
                ['soundUsers', s.soundUsers],
              ] as const
            ).map(([k, label]) => (
              <div key={k} className="px-4 py-3 flex items-center justify-between gap-3">
                <span className="text-sm text-white">{label}</span>
                <ToggleSwitch checked={toggles[k]} onChange={() => flip(k)} />
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-2">
          <div className="text-[11px] font-semibold tracking-wider text-[#6f7b91] px-1">
            {s.messages.toUpperCase()}
          </div>
          <div className="rounded-2xl bg-[#131823] border border-white/[0.07] divide-y divide-white/[0.06]">
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <span className="text-sm text-white">{s.newMessages}</span>
              <ToggleSwitch checked={toggles.newMsgs} onChange={() => flip('newMsgs')} />
            </div>
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm text-white">{s.quietMode}</div>
                <div className="text-[11px] text-[#6f7b91]">{s.quietModeSub}</div>
              </div>
              <ToggleSwitch checked={toggles.quiet} onChange={() => flip('quiet')} />
            </div>
          </div>
        </section>
      </div>
    );
  }

  // Privacy & Security sub-page
  if (page === 'privacy') {
    return (
      <div className="qz-page-enter max-w-2xl mx-auto px-4 pt-4 pb-24 space-y-5">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setPage('main')}
            aria-label="Back"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-white cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="font-display text-lg font-bold text-white">{s.privacySecurity}</h1>
        </div>

        <section className="space-y-2">
          <div className="text-[11px] font-semibold tracking-wider text-[#6f7b91] px-1">
            {s.privacy}
          </div>
          <div className="rounded-2xl bg-[#131823] border border-white/[0.07] divide-y divide-white/[0.06]">
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm text-white">{s.privateAccount}</div>
                <div className="text-[11px] text-[#6f7b91]">{s.privateAccountSub}</div>
              </div>
              <ToggleSwitch checked={toggles.privateAcc} onChange={() => flip('privateAcc')} />
            </div>
            <button
              onClick={cycleMsgPrivacy}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.03] cursor-pointer"
            >
              <div>
                <div className="text-sm text-white">{s.whoCanMsg}</div>
                <div className="text-[11px] text-[#6f7b91]">{msgPrivacy}</div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#6f7b91]" />
            </button>
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm text-white">{s.allowSound}</div>
                <div className="text-[11px] text-[#6f7b91]">{s.allowSoundSub}</div>
              </div>
              <ToggleSwitch checked={toggles.allowSound} onChange={() => flip('allowSound')} />
            </div>
          </div>
        </section>

        <section className="space-y-2">
          <div className="text-[11px] font-semibold tracking-wider text-[#6f7b91] px-1">
            {s.security}
          </div>
          <div className="rounded-2xl bg-[#131823] border border-white/[0.07] divide-y divide-white/[0.06]">
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm text-white">Proqram şifrəsi (istəyə bağlı)</div>
                <div className="text-[11px] text-[#6f7b91]">
                  {appLockOn
                    ? 'Aktivdir — proqrama girəndə şifrə istənəcək'
                    : 'İstəyə bağlıdır — aktivləşdirsəniz girişdə şifrə soruşacaq'}
                </div>
              </div>
              <ToggleSwitch checked={appLockOn} onChange={handleToggleAppLock} />
            </div>
            {appLockOn && (
              <button
                onClick={openLockSetupModal}
                className="w-full px-4 py-3 flex items-center justify-between text-sm text-white hover:bg-white/[0.03] cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <KeyRound className="w-4 h-4 text-[#38bdf8]" /> Şifrəni/kodu dəyiş
                </span>
                <ChevronRight className="w-4 h-4 text-[#6f7b91]" />
              </button>
            )}
            <button
              onClick={() => setInfoModal('security')}
              className="w-full px-4 py-3 flex items-center justify-between text-sm text-white hover:bg-white/[0.03] cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <KeyRound className="w-4 h-4 text-[#f59e0b]" /> {s.changePassword}
              </span>
              <ChevronRight className="w-4 h-4 text-[#6f7b91]" />
            </button>
            <button
              onClick={() => setInfoModal('security')}
              className="w-full px-4 py-3 flex items-center justify-between text-sm text-white hover:bg-white/[0.03] cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <ShieldCheck className="w-4 h-4 text-[#38bdf8]" /> {s.twoFactor}
              </span>
              <span className="text-xs text-[#6f7b91]">Google ›</span>
            </button>
            <button
              onClick={() => setInfoModal('security')}
              className="w-full px-4 py-3 flex items-center justify-between text-sm text-white hover:bg-white/[0.03] cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <Smartphone className="w-4 h-4 text-[#8b95a7]" /> {s.activeDevices}
              </span>
              <ChevronRight className="w-4 h-4 text-[#6f7b91]" />
            </button>
          </div>
        </section>

        {renderLockModal()}

        <div className="space-y-2.5 pt-2">
          <button
            onClick={currentUser ? onSignOut : onOpenAuth}
            className="w-full min-h-[46px] rounded-2xl bg-[#151c2b] border border-white/[0.08] text-sm font-semibold text-white hover:bg-white/[0.04] cursor-pointer"
          >
            {currentUser ? s.signOut : s.signIn}
          </button>
          {currentUser && (
            <button
              onClick={() => setInfoModal('delete')}
              className="w-full min-h-[46px] rounded-2xl bg-[#1b141a] border border-rose-500/25 text-sm font-semibold text-rose-500 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>{s.deleteAccount}</span>
            </button>
          )}
        </div>

        {/* Confirm / Security Info Modal */}
        {infoModal && (
          <div
            className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
            onClick={() => setInfoModal(null)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-[#121826] border border-white/10 p-5 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-white">
                  {infoModal === 'delete' ? s.deleteAccount : s.security}
                </h2>
                <button onClick={() => setInfoModal(null)} className="text-[#8b95a7] cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-xs text-[#cbd5e1] leading-relaxed">
                {infoModal === 'delete'
                  ? 'Sessiyanı bitirmək və hesabdan çıxmaq istəyirsiniz? Tam hesab silinməsi üçün Google hesabı parametrlərindən girişi ləğv edin.'
                  : 'ismutfagat təhlükəsiz giriş üçün Google Auth istifadə edir. Şifrə və 2FA ayarlarını Google hesabınızda idarə edə bilərsiniz.'}
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setInfoModal(null)}
                  className="flex-1 min-h-[40px] rounded-xl bg-[#151c2b] border border-white/10 text-xs font-semibold text-white cursor-pointer"
                >
                  Bağla
                </button>
                {infoModal === 'delete' && (
                  <button
                    onClick={() => {
                      setInfoModal(null);
                      onSignOut();
                    }}
                    className="flex-1 min-h-[40px] rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer keep-white"
                  >
                    {s.signOut}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Main Settings Page
  return (
    <div className="qz-page-enter max-w-2xl mx-auto px-4 pt-4 pb-24 space-y-4">
      <div className="flex items-center gap-3">
        <button
          onClick={onBack}
          aria-label="Back"
          className="min-h-[40px] min-w-[40px] flex items-center justify-center text-white cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="font-display text-lg font-bold text-white">{s.settings}</h1>
      </div>

      {/* User card */}
      <button
        onClick={currentUser ? onOpenProfile : onOpenAuth}
        className="w-full p-3.5 rounded-2xl bg-[#131823] border border-white/[0.07] flex items-center justify-between gap-3 cursor-pointer hover:bg-white/[0.03]"
      >
        <div className="flex items-center gap-3 min-w-0">
          <Avatar
            src={currentUser?.avatarUrl}
            name={currentUser?.displayName || 'Q'}
            size="md"
          />
          <div className="text-left min-w-0">
            <div className="text-sm font-bold text-white truncate">
              {currentUser?.displayName || 'Qonaq istifadəçi'}
            </div>
            <div className="text-xs text-[#8b95a7] truncate">
              {currentUser ? `@${currentUser.handle}` : s.signIn}
            </div>
          </div>
        </div>
        <span className="text-xs font-semibold text-[#3b82f6] shrink-0">
          {currentUser ? `${s.profile} ›` : `${s.signIn} ›`}
        </span>
      </button>

      {/* Group 1 */}
      <div className="rounded-2xl bg-[#131823] border border-white/[0.07] divide-y divide-white/[0.06]">
        <button
          onClick={() => setPage('accountAbout')}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-white/[0.03]"
        >
          <span className="flex items-center gap-3">
            <User className="w-4 h-4 text-[#3b82f6]" />
            <span>
              <span className="block text-sm font-medium text-white">{s.accountAbout}</span>
              <span className="block text-[11px] text-[#6f7b91]">
                Gmail, qoşulma tarixi və gizli bərpa kodu
              </span>
            </span>
          </span>
          <ChevronRight className="w-4 h-4 text-[#6f7b91]" />
        </button>

        <button
          onClick={() => setPage('umail')}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-white/[0.03]"
        >
          <span className="flex items-center gap-3 min-w-0">
            <UmailLogo size={28} />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-white">Umail (@umail.com)</span>
              <span className="block text-[11px] text-[#6f7b91] truncate">
                {umailSummary.umail
                  ? umailSummary.umail
                  : 'Gələn məktubları oxumaq və göndərmək üçün'}
              </span>
            </span>
          </span>
          <span className="flex items-center gap-2 shrink-0">
            {umailSummary.unread > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#2563eb] text-white text-[10px] font-bold flex items-center justify-center">
                {umailSummary.unread}
              </span>
            )}
            <ChevronRight className="w-4 h-4 text-[#6f7b91]" />
          </span>
        </button>

        <button
          onClick={() => setPage('notifications')}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-white/[0.03]"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-white">
            <Bell className="w-4 h-4 text-[#f59e0b]" /> {s.notifications}
          </span>
          <ChevronRight className="w-4 h-4 text-[#6f7b91]" />
        </button>

        <button
          onClick={() => setPage('privacy')}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-white/[0.03]"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-white">
            <Lock className="w-4 h-4 text-amber-500" /> {s.privacySecurity}
          </span>
          <ChevronRight className="w-4 h-4 text-[#6f7b91]" />
        </button>

        <div className="px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <KeyRound className="w-4 h-4 text-[#38bdf8] shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-medium text-white">Proqram şifrəsi (istəyə bağlı)</div>
              <div className="text-[11px] text-[#6f7b91]">
                {appLockOn
                  ? 'Aktivdir — proqrama girəndə şifrə soruşacaq'
                  : 'Söndürülüb — istəsəniz aktiv edib şifrə qoyun'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {appLockOn && (
              <button
                type="button"
                onClick={openLockSetupModal}
                className="text-[11px] font-semibold text-[#38bdf8] hover:underline cursor-pointer"
              >
                Dəyiş
              </button>
            )}
            <ToggleSwitch checked={appLockOn} onChange={handleToggleAppLock} />
          </div>
        </div>
      </div>

      {/* Group 2 */}
      <div className="rounded-2xl bg-[#131823] border border-white/[0.07] divide-y divide-white/[0.06]">
        <button
          onClick={() => setPage('language')}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-white/[0.03]"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-white">
            <Globe className="w-4 h-4 text-[#38bdf8]" /> {s.language}
          </span>
          <span className="text-xs text-[#8b95a7]">{currentLangLabel} ›</span>
        </button>

        <button
          onClick={onToggleTheme}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-white/[0.03]"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-white">
            <Moon className="w-4 h-4 text-[#fbbf24]" /> {s.appearance}
          </span>
          <span className="text-xs text-[#8b95a7]">{isDark ? s.dark : s.light} ›</span>
        </button>

        <button
          onClick={() => setPage('map')}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-white/[0.03]"
        >
          <span className="flex items-center gap-3">
            <MapPin className="w-4 h-4 text-[#38bdf8]" />
            <span>
              <span className="block text-sm font-medium text-white">U xəritə</span>
              <span className="block text-[11px] text-[#6f7b91]">
                3D xəritə, Peyk, Bakı Metrosu və GPS
              </span>
            </span>
          </span>
          <ChevronRight className="w-4 h-4 text-[#6f7b91]" />
        </button>

        <button
          onClick={() => setPage('offline')}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-white/[0.03]"
        >
          <span className="flex items-center gap-3">
            <Download className="w-4 h-4 text-[#38bdf8]" />
            <span>
              <span className="block text-sm font-medium text-white">Oflayn videolar</span>
              <span className="block text-[11px] text-[#6f7b91] tabular-nums">
                Uzun: {offlineSummary.long}/{MAX_OFFLINE_LONG_VIDEOS.toLocaleString('az-AZ')} · Shorts:{' '}
                {offlineSummary.short}/{MAX_OFFLINE_SHORT_VIDEOS.toLocaleString('az-AZ')}
              </span>
            </span>
          </span>
          <ChevronRight className="w-4 h-4 text-[#6f7b91]" />
        </button>

        <button
          onClick={cycleQuality}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-white/[0.03]"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-white">
            <Play className="w-4 h-4 text-[#60a5fa]" /> {s.videoQuality}
          </span>
          <span className="text-xs text-[#8b95a7]">{videoQuality} ›</span>
        </button>
      </div>

      {/* Group 3 */}
      <div className="rounded-2xl bg-[#131823] border border-white/[0.07] divide-y divide-white/[0.06]">
        {isAdmin && (
          <>
            <button
              onClick={() => setPage('admin')}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-amber-500/[0.06]"
            >
              <span className="flex items-center gap-3 text-sm font-semibold text-amber-300">
                <Shield className="w-4 h-4 text-amber-400" /> Admin Paneli
              </span>
              <ChevronRight className="w-4 h-4 text-amber-400/80" />
            </button>
            <button
              onClick={() => setPage('security')}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-white/[0.03]"
            >
              <span className="flex items-center gap-3 text-sm font-medium text-white">
                <ShieldCheck className="w-4 h-4 text-emerald-400" /> {s.securityCenter}
              </span>
              <ChevronRight className="w-4 h-4 text-[#6f7b91]" />
            </button>
          </>
        )}
        <button
          onClick={() => setInfoModal('help')}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-white/[0.03]"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-white">
            <HelpCircle className="w-4 h-4 text-rose-400" /> {s.helpSupport}
          </span>
          <ChevronRight className="w-4 h-4 text-[#6f7b91]" />
        </button>
        <button
          onClick={() => setInfoModal('about')}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-white/[0.03]"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-white">
            <Info className="w-4 h-4 text-[#8b95a7]" /> {s.about}
          </span>
          <span className="text-xs text-[#8b95a7]">v1.0 ›</span>
        </button>
      </div>

      {infoModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setInfoModal(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[#121826] border border-white/10 p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white">
                {infoModal === 'about' ? s.about : s.helpSupport}
              </h2>
              <button onClick={() => setInfoModal(null)} className="text-[#8b95a7] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {infoModal === 'about' ? (
              <div className="text-xs text-[#cbd5e1] space-y-2 leading-relaxed">
                <p className="font-semibold text-white">ismutfagat v1.0</p>
                <p>{s.tagline}</p>
                <p className="text-[#3b82f6] break-all">{window.location.host}</p>
              </div>
            ) : (
              <div className="text-xs text-[#cbd5e1] space-y-2 leading-relaxed">
                <p>Sual və təklifləriniz üçün bizimlə əlaqə saxlayın.</p>
                <p className="text-[#3b82f6] break-all">{window.location.host}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {renderLockModal()}
    </div>
  );
};
