import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileCheck2,
  Flag,
  HelpCircle,
  KeyRound,
  Link2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCog,
} from 'lucide-react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  SECURITY_CATEGORY_LABELS,
  SECURITY_STATUS_LABELS,
  type SecurityAuditContext,
  type SecurityCheckStatus,
  checkPasswordStrength,
  downloadSecurityReportJson,
  evaluateLinkSafety,
  isAdminEmail,
  runRealSecurityAudit,
} from '../lib/securityAudit';
import { auth, db } from '../lib/firebase';
import {
  ADMIN_ROLE_LABELS,
  REPORT_REASON_LABELS,
  REPORT_STATUS_LABELS,
  SECURITY_EVENT_LABELS,
  type AdminAuditLogRecord,
  type AdminRoleRecord,
  type AdminRoleType,
  type ReportRecord,
  type ReportStatus,
  type SecurityEventRecord,
  assignAdminRole,
  deleteViolatingContent,
  downloadSafeBackupSnapshot,
  recordSecurityEvent,
  resolveMyAdminRole,
  updateReportStatus,
} from '../lib/securityService';
import { formatRelativeTime, validateUploadedFile } from '../lib/mediaUtils';

interface SecurityReportPanelProps {
  auditContext: SecurityAuditContext;
  onBack: () => void;
}

type CenterTab = 'overview' | 'alerts' | 'reports' | 'admins' | 'backup';

const STATUS_STYLES: Record<
  SecurityCheckStatus,
  { color: string; bg: string; border: string; icon: React.ReactNode }
> = {
  safe: {
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/12',
    border: 'border-emerald-500/25',
    icon: <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />,
  },
  attention: {
    color: 'text-amber-400',
    bg: 'bg-amber-500/12',
    border: 'border-amber-500/25',
    icon: <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />,
  },
  problem: {
    color: 'text-rose-400',
    bg: 'bg-rose-500/12',
    border: 'border-rose-500/25',
    icon: <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />,
  },
  unchecked: {
    color: 'text-[#8b95a7]',
    bg: 'bg-white/[0.06]',
    border: 'border-white/10',
    icon: <HelpCircle className="w-4 h-4 text-[#8b95a7] shrink-0" />,
  },
};

export const SecurityReportPanel: React.FC<SecurityReportPanelProps> = ({
  auditContext,
  onBack,
}) => {
  const [tab, setTab] = useState<CenterTab>('overview');
  const [refreshTick, setRefreshTick] = useState(0);
  const [filter, setFilter] = useState<'all' | SecurityCheckStatus>('all');
  const [linkInput, setLinkInput] = useState('');
  const [pwInput, setPwInput] = useState('');
  const [fileTestMsg, setFileTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [toast, setToast] = useState('');

  // Real Firestore-backed RBAC & security collections
  const [myRole, setMyRole] = useState<AdminRoleType | null>(
    isAdminEmail(auth.currentUser?.email || auditContext.currentUserEmail) ? 'super_admin' : null
  );
  const [roleChecked, setRoleChecked] = useState(false);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRecord[]>([]);
  const [securityEvents, setSecurityEvents] = useState<SecurityEventRecord[]>([]);
  const [adminRoles, setAdminRoles] = useState<AdminRoleRecord[]>([]);
  const [lastBackupAtMs, setLastBackupAtMs] = useState<number | null>(
    auditContext.lastBackupAtMs ?? null
  );

  // Add/update admin role form state (super_admin only)
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<AdminRoleType>('moderator');
  const [actionBusy, setActionBusy] = useState(false);

  const showNotice = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2800);
  };

  // Resolve real server-backed admin role
  useEffect(() => {
    let active = true;
    const uid = auth.currentUser?.uid;
    const email = auth.currentUser?.email || auditContext.currentUserEmail;
    resolveMyAdminRole(uid, email).then((resolved) => {
      if (!active) return;
      setMyRole(resolved);
      setRoleChecked(true);
      // Log unauthorized access attempt if a non-admin reaches this screen
      if (!resolved && uid) {
        void recordSecurityEvent({
          actorId: uid,
          actorEmail: email,
          eventType: 'unauthorized_attempt',
          severity: 'critical',
          summary: 'İcazəsiz istifadəçi Təhlükəsizlik Mərkəzinə daxil olmağa çalışdı.',
        });
      }
    });
    return () => {
      active = false;
    };
  }, [auditContext.currentUserEmail]);

  // Live Firestore subscriptions for authorized admins/moderators/security viewers
  useEffect(() => {
    if (!myRole) return;
    const unsubs: (() => void)[] = [];

    try {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(50)),
          (snap) => {
            setReports(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReportRecord, 'id'>) }))
            );
          },
          () => {}
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'adminAuditLogs'), orderBy('createdAt', 'desc'), limit(60)),
          (snap) => {
            setAuditLogs(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<AdminAuditLogRecord, 'id'>),
              }))
            );
          },
          () => {}
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'securityEvents'), orderBy('createdAt', 'desc'), limit(60)),
          (snap) => {
            setSecurityEvents(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<SecurityEventRecord, 'id'>),
              }))
            );
          },
          () => {}
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'adminRoles'), limit(30)),
          (snap) => {
            setAdminRoles(snap.docs.map((d) => d.data() as AdminRoleRecord));
          },
          () => {}
        )
      );
    } catch {
      // ignore subscription error
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [myRole]);

  const report = useMemo(() => {
    void refreshTick;
    return runRealSecurityAudit({
      ...auditContext,
      myAdminRole: myRole,
      reports,
      auditLogs,
      securityEvents,
      adminRoles,
      lastBackupAtMs,
      rulesDeployed: true,
    });
  }, [auditContext, myRole, reports, auditLogs, securityEvents, adminRoles, lastBackupAtMs, refreshTick]);

  const linkResult = useMemo(
    () => (linkInput.trim() ? evaluateLinkSafety(linkInput) : null),
    [linkInput]
  );

  const pwResult = useMemo(
    () => (pwInput ? checkPasswordStrength(pwInput) : null),
    [pwInput]
  );

  const visibleItems = useMemo(
    () =>
      filter === 'all'
        ? report.items
        : report.items.filter((item) => item.status === filter),
    [report.items, filter]
  );

  const openReportsCount = reports.filter(
    (r) => r.status === 'open' || r.status === 'reviewing'
  ).length;
  const warningEventsCount = securityEvents.filter(
    (e) => e.severity === 'warning' || e.severity === 'critical'
  ).length;

  const canModerate = myRole === 'super_admin' || myRole === 'moderator';
  const isSuper = myRole === 'super_admin';

  if (roleChecked && !myRole) {
    return (
      <div className="qz-page-enter max-w-2xl mx-auto px-4 pt-4 pb-24 space-y-5">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            aria-label="Geri"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-white cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="font-display text-lg font-bold text-white">Təhlükəsizlik Mərkəzi</h1>
        </div>
        <div className="rounded-2xl bg-[#131823] border border-white/[0.08] p-6 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5 text-rose-400" />
          </div>
          <h2 className="text-base font-bold text-white">İcazə məhdudlaşdırılıb</h2>
          <p className="text-xs text-[#8b95a7] max-w-xs mx-auto leading-relaxed">
            Bu bölmə yalnız server tərəfində təsdiqlənmiş administrator, moderator və ya
            təhlükəsizlik müşahidəçisi hesabları üçün açıqdır.
          </p>
        </div>
      </div>
    );
  }

  const lastCheckedStr = new Date(report.summary.lastCheckedAtMs).toLocaleString('az-AZ', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const overallStyle = STATUS_STYLES[report.summary.overallStatus];

  const handleReportDecision = async (rep: ReportRecord, status: ReportStatus, removeContent = false) => {
    if (!auth.currentUser || !myRole || !canModerate) return;
    setActionBusy(true);
    try {
      if (removeContent && ['video', 'short', 'story', 'comment'].includes(rep.targetType)) {
        await deleteViolatingContent({
          targetType: rep.targetType,
          targetId: rep.targetId,
          actorId: auth.currentUser.uid,
          actorEmail: auth.currentUser.email,
          actorRole: myRole,
          reason: `Şikayət əsasında silindi (${REPORT_REASON_LABELS[rep.reason]})`,
        });
      }
      await updateReportStatus({
        reportId: rep.id,
        status,
        resolutionNote: removeContent ? 'Məzmun silindi və şikayət bağlandı.' : `Status: ${REPORT_STATUS_LABELS[status]}`,
        actorId: auth.currentUser.uid,
        actorEmail: auth.currentUser.email,
        actorRole: myRole,
      });
      showNotice(removeContent ? 'Məzmun silindi və qeydə alındı.' : 'Şikayət statusu yeniləndi.');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Əməliyyat alınmadı.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleAssignRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser || !isSuper) return;
    setActionBusy(true);
    try {
      await assignAdminRole({
        targetUid: newAdminUid,
        targetEmail: newAdminEmail,
        role: newAdminRole,
        active: true,
        actorId: auth.currentUser.uid,
        actorEmail: auth.currentUser.email,
      });
      setNewAdminUid('');
      setNewAdminEmail('');
      showNotice('Admin icazəsi Firestore-da qeydə alındı.');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'İcazə verilə bilmədi.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCreateBackup = async () => {
    const ts = downloadSafeBackupSnapshot({
      videosCount: auditContext.videosCount,
      storiesCount: auditContext.storiesCount,
      profilesCount: auditContext.profilesCount,
      channelsCount: auditContext.channelsCount,
      reports,
      auditLogs,
      securityEvents,
      adminRoles,
      localModerationLogs: auditContext.moderationLogs,
      localBannedAccounts: auditContext.bannedAccounts,
    });
    setLastBackupAtMs(ts);
    if (auth.currentUser) {
      await recordSecurityEvent({
        actorId: auth.currentUser.uid,
        actorEmail: auth.currentUser.email,
        eventType: 'backup_created',
        severity: 'info',
        summary: 'Təhlükəsiz metadata JSON ehtiyat nüsxəsi yaradıldı.',
      });
    }
    showNotice('Ehtiyat nüsxə faylı endirildi.');
  };

  return (
    <div className="qz-page-enter max-w-3xl mx-auto px-4 pt-4 pb-24 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onBack}
            aria-label="Geri"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-white cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-lg font-bold text-white truncate">
              Təhlükəsizlik Mərkəzi
            </h1>
            <p className="text-[11px] text-[#8b95a7] tabular-nums truncate">
              Son yoxlama: {lastCheckedStr} · Rol: {myRole ? ADMIN_ROLE_LABELS[myRole] : '...'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setRefreshTick((v) => v + 1)}
            className="h-9 px-3 rounded-xl bg-[#151c2b] border border-white/[0.08] text-xs font-semibold text-white flex items-center gap-1.5 hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Yenidən yoxla</span>
          </button>
          <button
            onClick={() => downloadSecurityReportJson(report)}
            className="h-9 px-3 rounded-xl qz-blue-btn text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Hesabat</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl bg-[#151c2b] border border-[#2f7cf6]/40 px-3.5 py-2.5 text-xs text-white font-medium">
          {toast}
        </div>
      )}

      {/* Overall Status Banner */}
      <div className={`rounded-2xl bg-[#131823] border ${overallStyle.border} p-4 flex items-start gap-3`}>
        <div className={`w-10 h-10 rounded-xl ${overallStyle.bg} flex items-center justify-center shrink-0`}>
          <ShieldCheck className={`w-5 h-5 ${overallStyle.color}`} />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-[#8b95a7]">Ümumi vəziyyət:</span>
            <span className={`text-sm font-bold ${overallStyle.color}`}>
              {SECURITY_STATUS_LABELS[report.summary.overallStatus]}
            </span>
          </div>
          <p className="text-xs text-[#cbd5e1] leading-relaxed">
            Bütün nəticələr real Firestore qaydaları, canlı müdafiə yoxlamaları və qeydə alınmış
            təhlükəsizlik hadisələrinə əsaslanır. Yoxlanılmamış bölmələr təhlükəsiz kimi
            göstərilmir.
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-2xl bg-[#131823] border border-white/[0.07] p-3.5">
          <div className="text-[11px] text-emerald-400">Həll / Təhlükəsiz</div>
          <div className="text-xl font-bold text-emerald-400 tabular-nums mt-0.5">
            {report.summary.safe}/{report.summary.total}
          </div>
        </div>
        <div className="rounded-2xl bg-[#131823] border border-white/[0.07] p-3.5">
          <div className="text-[11px] text-rose-400">Tapılan problem</div>
          <div className="text-xl font-bold text-rose-400 tabular-nums mt-0.5">
            {report.summary.problem}
          </div>
        </div>
        <div className="rounded-2xl bg-[#131823] border border-white/[0.07] p-3.5">
          <div className="text-[11px] text-amber-400">Gözləyən yoxlama</div>
          <div className="text-xl font-bold text-amber-400 tabular-nums mt-0.5">
            {report.summary.attention + report.summary.unchecked}
          </div>
        </div>
        <div className="rounded-2xl bg-[#131823] border border-white/[0.07] p-3.5">
          <div className="text-[11px] text-[#38bdf8]">Bildiriş / Şikayət</div>
          <div className="text-xl font-bold text-white tabular-nums mt-0.5">
            {warningEventsCount} / {openReportsCount}
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { id: 'overview', label: 'Ümumi yoxlama', icon: ShieldCheck },
            { id: 'alerts', label: `Bildirişlər (${securityEvents.length})`, icon: Bell },
            { id: 'reports', label: `Şikayətlər (${openReportsCount})`, icon: Flag },
            { id: 'admins', label: 'Admin və İcazələr', icon: UserCog },
            { id: 'backup', label: 'Ehtiyat Nüsxə', icon: DatabaseBackup },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-white text-[#0a0e17]'
                  : 'bg-[#151c2b] text-[#9aa4b5] border border-white/[0.07] hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB: Overview */}
      {tab === 'overview' && (
        <div className="space-y-4">
          {/* Resolved vs Pending */}
          <div className="grid sm:grid-cols-2 gap-3">
            <section className="rounded-2xl bg-[#131823] border border-emerald-500/20 p-4 space-y-2.5">
              <h2 className="text-xs font-bold text-emerald-400">
                Həll edilmiş problemlər ({report.resolvedItems.length})
              </h2>
              <ul className="space-y-1.5 text-[11px] text-[#cbd5e1] leading-relaxed">
                {report.resolvedItems.map((line, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section className="rounded-2xl bg-[#131823] border border-amber-500/20 p-4 space-y-2.5">
              <h2 className="text-xs font-bold text-amber-400">
                Gözləyən / diqqət tələb edən ({report.pendingItems.length})
              </h2>
              {report.pendingItems.length === 0 ? (
                <p className="text-[11px] text-[#8b95a7]">Hazırda gözləyən xəbərdarlıq yoxdur.</p>
              ) : (
                <ul className="space-y-1.5 text-[11px] text-[#cbd5e1] leading-relaxed">
                  {report.pendingItems.map((line, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Interactive Tools: Link + Password + File Checkers */}
          <div className="grid sm:grid-cols-2 gap-3">
            <section className="rounded-2xl bg-[#131823] border border-white/[0.07] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Link2 className="w-4 h-4 text-[#38bdf8]" />
                <span>Zərərli link yoxlayıcısı</span>
              </div>
              <input
                value={linkInput}
                onChange={(e) => setLinkInput(e.target.value)}
                placeholder="https://example.com"
                className="w-full min-h-[38px] px-3 rounded-xl bg-[#0a0e17] border border-white/10 text-xs text-white placeholder:text-[#6f7b91] focus:outline-none focus:border-[#2f7cf6]"
              />
              {linkResult && (
                <p className={`text-[11px] ${STATUS_STYLES[linkResult.level].color}`}>
                  {SECURITY_STATUS_LABELS[linkResult.level]}: {linkResult.reasons[0]}
                </p>
              )}
            </section>

            <section className="rounded-2xl bg-[#131823] border border-white/[0.07] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <KeyRound className="w-4 h-4 text-[#f59e0b]" />
                <span>Şifrə gücü yoxlayıcısı</span>
              </div>
              <input
                type="password"
                value={pwInput}
                onChange={(e) => setPwInput(e.target.value)}
                placeholder="Şifrə nümunəsi daxil edin"
                className="w-full min-h-[38px] px-3 rounded-xl bg-[#0a0e17] border border-white/10 text-xs text-white placeholder:text-[#6f7b91] focus:outline-none focus:border-[#2f7cf6]"
              />
              {pwResult && (
                <p className={`text-[11px] ${STATUS_STYLES[pwResult.level].color}`}>
                  {pwResult.label} ({pwResult.score}/5)
                  {pwResult.missing.length > 0 ? ` — lazımdır: ${pwResult.missing.join(', ')}` : ''}
                </p>
              )}
            </section>
          </div>

          <section className="rounded-2xl bg-[#131823] border border-white/[0.07] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <FileCheck2 className="w-4 h-4 text-emerald-400" />
                <span>Fayl təhlükəsizlik testi (heç yerə yüklənmir)</span>
              </div>
              <label className="min-h-[34px] px-3 rounded-xl bg-[#151c2b] border border-white/10 text-[11px] font-semibold text-white flex items-center cursor-pointer hover:bg-white/[0.06]">
                Fayl seç və yoxla
                <input
                  type="file"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    const kind = f.type.startsWith('video/')
                      ? 'video'
                      : f.type.startsWith('audio/')
                        ? 'audio'
                        : 'image';
                    const res = await evaluateFileTest(f, kind);
                    setFileTestMsg(res);
                  }}
                />
              </label>
            </div>
            {fileTestMsg && (
              <p className={`text-[11px] ${fileTestMsg.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                {fileTestMsg.text}
              </p>
            )}
          </section>

          {/* Status Filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(
              [
                { id: 'all', label: `Hamısı (${report.summary.total})` },
                { id: 'problem', label: `Problem (${report.summary.problem})` },
                { id: 'attention', label: `Diqqət (${report.summary.attention})` },
                { id: 'safe', label: `Təhlükəsiz (${report.summary.safe})` },
                { id: 'unchecked', label: `Yoxlanılmayıb (${report.summary.unchecked})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`min-h-[32px] px-3 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === f.id
                    ? 'bg-white text-[#0a0e17]'
                    : 'bg-[#151c2b] text-[#9aa4b5] border border-white/[0.07]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* 18-item Real Audit List */}
          <div className="divide-y divide-white/[0.06] rounded-2xl bg-[#131823] border border-white/[0.07] overflow-hidden">
            {visibleItems.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#8b95a7]">
                Bu kateqoriyada maddə yoxdur.
              </div>
            ) : (
              visibleItems.map((item, idx) => {
                const st = STATUS_STYLES[item.status];
                return (
                  <div key={item.id} className="p-4 space-y-1.5">
                    <div className="flex items-start gap-2.5">
                      {st.icon}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <h3 className="text-sm font-semibold text-white">
                            {idx + 1}. {item.title}
                          </h3>
                          <span className={`text-[11px] font-semibold ${st.color}`}>
                            {SECURITY_STATUS_LABELS[item.status]}
                          </span>
                        </div>
                        <p className="text-[10px] text-[#6f7b91]">
                          {SECURITY_CATEGORY_LABELS[item.category]}
                        </p>
                      </div>
                    </div>
                    <p className="text-xs text-[#cbd5e1] leading-relaxed pl-6">{item.finding}</p>
                    <p className="text-[11px] text-[#8b95a7] leading-relaxed pl-6">
                      Tövsiyə: {item.recommendation}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB: Security Alerts & Notifications */}
      {tab === 'alerts' && (
        <div className="rounded-2xl bg-[#131823] border border-white/[0.07] divide-y divide-white/[0.06] overflow-hidden">
          {securityEvents.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Bell className="w-6 h-6 text-[#6f7b91] mx-auto" />
              <p className="text-xs text-[#8b95a7]">
                Hələ heç bir təhlükəsizlik bildirişi qeydə alınmayıb.
              </p>
            </div>
          ) : (
            securityEvents.map((ev) => (
              <div key={ev.id} className="p-4 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-xs font-semibold ${
                      ev.severity === 'critical'
                        ? 'text-rose-400'
                        : ev.severity === 'warning'
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                    }`}
                  >
                    {SECURITY_EVENT_LABELS[ev.eventType] || ev.eventType}
                  </span>
                  <span className="text-[10px] text-[#6f7b91] tabular-nums">
                    {formatRelativeTime(ev.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-[#cbd5e1] leading-relaxed">{ev.summary}</p>
                <p className="text-[10px] text-[#6f7b91] font-mono">
                  Cihaz: {ev.deviceHash || '-'} · {ev.actorEmail || ev.actorId}
                </p>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: Real Reports Queue */}
      {tab === 'reports' && (
        <div className="rounded-2xl bg-[#131823] border border-white/[0.07] divide-y divide-white/[0.06] overflow-hidden">
          {reports.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Flag className="w-6 h-6 text-[#6f7b91] mx-auto" />
              <p className="text-xs text-[#8b95a7]">
                Hələ heç bir şikayət göndərilməyib.
              </p>
            </div>
          ) : (
            reports.map((rep) => (
              <div key={rep.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">
                      {rep.targetLabel || `${rep.targetType}: ${rep.targetId}`}
                    </div>
                    <div className="text-[11px] text-[#8b95a7]">
                      {REPORT_REASON_LABELS[rep.reason]} · Göndərən: {rep.reporterName} ·{' '}
                      {formatRelativeTime(rep.createdAt)}
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-semibold shrink-0 ${
                      rep.status === 'open'
                        ? 'text-rose-400'
                        : rep.status === 'reviewing'
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                    }`}
                  >
                    {REPORT_STATUS_LABELS[rep.status]}
                  </span>
                </div>
                {rep.details && <p className="text-xs text-[#cbd5e1]">{rep.details}</p>}
                {rep.resolutionNote && (
                  <p className="text-[11px] text-[#8b95a7]">Qeyd: {rep.resolutionNote}</p>
                )}
                {canModerate && (rep.status === 'open' || rep.status === 'reviewing' || isSuper) && (
                  <div className="flex items-center gap-2 flex-wrap pt-1">
                    <button
                      disabled={actionBusy}
                      onClick={() => handleReportDecision(rep, 'reviewing')}
                      className="min-h-[32px] px-3 rounded-lg bg-[#151c2b] border border-white/10 text-[11px] text-amber-300 font-semibold cursor-pointer"
                    >
                      Baxışa götür
                    </button>
                    <button
                      disabled={actionBusy}
                      onClick={() => handleReportDecision(rep, 'resolved')}
                      className="min-h-[32px] px-3 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-[11px] text-emerald-300 font-semibold cursor-pointer"
                    >
                      Həll edildi
                    </button>
                    <button
                      disabled={actionBusy}
                      onClick={() => handleReportDecision(rep, 'dismissed')}
                      className="min-h-[32px] px-3 rounded-lg bg-white/[0.06] border border-white/10 text-[11px] text-[#cbd5e1] font-semibold cursor-pointer"
                    >
                      Rədd et
                    </button>
                    {['video', 'short', 'story', 'comment'].includes(rep.targetType) && (
                      <button
                        disabled={actionBusy}
                        onClick={() => handleReportDecision(rep, 'resolved', true)}
                        className="min-h-[32px] px-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-[11px] text-rose-300 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Məzmunu sil
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: Admin Roles & Immutable Audit Logs */}
      {tab === 'admins' && (
        <div className="space-y-4">
          {isSuper && (
            <form
              onSubmit={handleAssignRole}
              className="rounded-2xl bg-[#131823] border border-white/[0.07] p-4 space-y-3"
            >
              <h2 className="text-xs font-bold text-white">
                Yeni admin / moderator icazəsi ver (yalnız Baş Admin)
              </h2>
              <div className="grid sm:grid-cols-3 gap-2">
                <input
                  required
                  value={newAdminUid}
                  onChange={(e) => setNewAdminUid(e.target.value)}
                  placeholder="İstifadəçi UID"
                  className="min-h-[38px] px-3 rounded-xl bg-[#0a0e17] border border-white/10 text-xs text-white"
                />
                <input
                  required
                  type="email"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="E-poçt ünvanı"
                  className="min-h-[38px] px-3 rounded-xl bg-[#0a0e17] border border-white/10 text-xs text-white"
                />
                <select
                  value={newAdminRole}
                  onChange={(e) => setNewAdminRole(e.target.value as AdminRoleType)}
                  className="min-h-[38px] px-3 rounded-xl bg-[#0a0e17] border border-white/10 text-xs text-white"
                >
                  <option value="moderator">Moderator</option>
                  <option value="security_viewer">Təhlükəsizlik Müşahidəçisi</option>
                  <option value="super_admin">Baş Admin</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={actionBusy}
                className="min-h-[38px] px-4 rounded-xl qz-blue-btn text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                İcazəni qeydə al
              </button>
            </form>
          )}

          <section className="rounded-2xl bg-[#131823] border border-white/[0.07] divide-y divide-white/[0.06] overflow-hidden">
            <div className="px-4 py-3 text-xs font-bold text-white">Aktiv rollar</div>
            <div className="px-4 py-3 flex items-center justify-between text-xs">
              <div>
                <div className="text-white font-semibold">Əsas Administrator (Bootstrapped)</div>
                <div className="text-[11px] text-[#8b95a7]">Server-doğrulanmış e-poçt</div>
              </div>
              <span className="text-emerald-400 font-semibold">Baş Admin</span>
            </div>
            {adminRoles.map((r) => (
              <div key={r.uid} className="px-4 py-3 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="text-white font-semibold truncate">{r.email}</div>
                  <div className="text-[10px] text-[#6f7b91] font-mono truncate">{r.uid}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={r.active ? 'text-[#38bdf8] font-semibold' : 'text-[#6f7b91]'}>
                    {ADMIN_ROLE_LABELS[r.role]} {r.active ? '' : '(deaktiv)'}
                  </span>
                  {isSuper && (
                    <button
                      onClick={() =>
                        assignAdminRole({
                          targetUid: r.uid,
                          targetEmail: r.email,
                          role: r.role,
                          active: !r.active,
                          actorId: auth.currentUser?.uid || '',
                          actorEmail: auth.currentUser?.email,
                        }).then(() => showNotice('Rol statusu dəyişdirildi.'))
                      }
                      className="min-h-[28px] px-2.5 rounded-lg bg-[#151c2b] border border-white/10 text-[10px] text-white cursor-pointer"
                    >
                      {r.active ? 'Deaktiv et' : 'Aktiv et'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </section>

          <section className="rounded-2xl bg-[#131823] border border-white/[0.07] divide-y divide-white/[0.06] overflow-hidden">
            <div className="px-4 py-3 text-xs font-bold text-white">
              Admin fəaliyyət tarixçəsi (silinməz / dəyişdirilməz)
            </div>
            {auditLogs.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#8b95a7]">
                Hələ heç bir admin əməliyyatı qeydə alınmayıb.
              </div>
            ) : (
              auditLogs.map((log) => (
                <div key={log.id} className="px-4 py-3 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">{log.action}</span>
                    <span className="text-[10px] text-[#6f7b91] tabular-nums">
                      {formatRelativeTime(log.createdAt)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#cbd5e1]">{log.details}</p>
                  <p className="text-[10px] text-[#6f7b91]">
                    {ADMIN_ROLE_LABELS[log.actorRole]} · {log.actorEmail || log.actorId}
                  </p>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {/* TAB: Backup & Safe Updates */}
      {tab === 'backup' && (
        <div className="space-y-3">
          <section className="rounded-2xl bg-[#131823] border border-white/[0.07] p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <DatabaseBackup className="w-4 h-4 text-[#38bdf8]" />
              <span>Təhlükəsiz ehtiyat nüsxə (Backup)</span>
            </div>
            <p className="text-xs text-[#cbd5e1] leading-relaxed">
              Son snapshot:{' '}
              <span className="text-white font-semibold">
                {lastBackupAtMs
                  ? new Date(lastBackupAtMs).toLocaleString('az-AZ')
                  : 'Hələ yaradılmayıb'}
              </span>
            </p>
            <p className="text-[11px] text-[#8b95a7] leading-relaxed">
              Yüklənən JSON snapshot heç bir API açarı, şifrə və ya istifadəçilərin şəxsi e-poçt
              ünvanını daxil etmir. Tam mənbə kodu və şəkillər üçün `BACKUP_RESTORE.md` təlimatına
              və Private GitHub repozitoriyasına baxın.
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={handleCreateBackup}
                className="min-h-[40px] px-4 rounded-xl qz-blue-btn text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Snapshot Backup yüklə</span>
              </button>
              <button
                onClick={() => downloadSecurityReportJson(report)}
                className="min-h-[40px] px-4 rounded-xl bg-[#151c2b] border border-white/10 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Təhlükəsizlik hesabatı</span>
              </button>
            </div>
          </section>

          <section className="rounded-2xl bg-[#131823] border border-amber-500/20 p-4 space-y-2">
            <h3 className="text-xs font-bold text-amber-400">
              Bulud Firestore avtomatik backup (manual addım)
            </h3>
            <p className="text-[11px] text-[#cbd5e1] leading-relaxed">
              Verilənlər bazasının tam avtomatik gündəlik ehtiyat nüsxəsi və Point-in-Time Recovery
              (PITR) üçün Firebase / Google Cloud Console → Firestore → Backups bölməsindən planlı
              nüsxələməni aktivləşdirin. Bu addım yalnız sizin bulud hesabınızdan edilə bilər.
            </p>
          </section>
        </div>
      )}
    </div>
  );
};

async function evaluateFileTest(
  file: File,
  kind: 'image' | 'video' | 'audio'
): Promise<{ ok: boolean; text: string }> {
  const res = await validateUploadedFile(file, kind);
  if (res.ok) {
    return {
      ok: true,
      text: `Təhlükəsiz: "${file.name}" (${kind}) MIME, ölçü və fayl başlığı yoxlamasından keçdi.`,
    };
  }
  return {
    ok: false,
    text: `Bloklandı: ${res.reason || 'Fayl təhlükəsizlik yoxlamasından keçmədi.'}`,
  };
}
