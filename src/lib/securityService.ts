import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, makeDocId } from './firebase';

export const PRIMARY_ADMIN_EMAIL = 'sulleymanovuveys@gmail.com';

export function isPrimaryAdminEmail(email?: string | null): boolean {
  return typeof email === 'string' && email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL;
}

export type AdminRoleType = 'super_admin' | 'moderator' | 'security_viewer';

export interface AdminRoleRecord {
  uid: string;
  email: string;
  role: AdminRoleType;
  active: boolean;
  assignedBy: string;
  createdAt?: Timestamp | number;
  updatedAt?: Timestamp | number;
}

export interface AdminAuditLogRecord {
  id: string;
  actorId: string;
  actorEmail: string;
  actorRole: AdminRoleType;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt?: Timestamp | number;
}

export type ReportTargetType =
  | 'video'
  | 'short'
  | 'story'
  | 'comment'
  | 'profile'
  | 'message'
  | 'challenge'
  | 'poll'
  | 'question'
  | 'community';

export type ReportReason =
  | 'spam'
  | 'fake_account'
  | 'adult_content'
  | 'harassment'
  | 'malicious_link'
  | 'other';

export type ReportStatus = 'open' | 'reviewing' | 'resolved' | 'dismissed';

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  spam: 'Spam və təkrarlanan məzmun',
  fake_account: 'Saxta hesab',
  adult_content: '18+ / qadağan olunmuş məzmun',
  harassment: 'Təhqir və ya narahatçılıq',
  malicious_link: 'Şübhəli / zərərli link',
  other: 'Digər səbəb',
};

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  open: 'Açıq',
  reviewing: 'Baxılır',
  resolved: 'Həll edildi',
  dismissed: 'Rədd edildi',
};

export const ADMIN_ROLE_LABELS: Record<AdminRoleType, string> = {
  super_admin: 'Baş Admin',
  moderator: 'Moderator',
  security_viewer: 'Təhlükəsizlik Müşahidəçisi',
};

export interface ReportRecord {
  id: string;
  reporterId: string;
  reporterName: string;
  targetType: ReportTargetType;
  targetId: string;
  targetAuthorId: string;
  targetLabel: string;
  reason: ReportReason;
  details: string;
  status: ReportStatus;
  reviewedBy: string;
  resolutionNote: string;
  createdAt?: Timestamp | number;
  updatedAt?: Timestamp | number;
}

export interface BlockedUserRecord {
  id: string;
  blockerId: string;
  blockedId: string;
  blockedName: string;
  createdAt?: Timestamp | number;
}

export type SecurityEventType =
  | 'login_check'
  | 'suspicious_login'
  | 'unauthorized_attempt'
  | 'malicious_file'
  | 'malicious_link'
  | 'spam_blocked'
  | 'recovery_request'
  | 'backup_created'
  | 'role_change';

export type SecuritySeverity = 'info' | 'warning' | 'critical';

export interface SecurityEventRecord {
  id: string;
  actorId: string;
  actorEmail: string;
  eventType: SecurityEventType;
  severity: SecuritySeverity;
  summary: string;
  deviceHash: string;
  createdAt?: Timestamp | number;
}

export const SECURITY_EVENT_LABELS: Record<SecurityEventType, string> = {
  login_check: 'Giriş yoxlaması',
  suspicious_login: 'Şübhəli giriş',
  unauthorized_attempt: 'İcazəsiz cəhd',
  malicious_file: 'Zərərli fayl bloklandı',
  malicious_link: 'Zərərli link bloklandı',
  spam_blocked: 'Spam bloklandı',
  recovery_request: 'Hesab bərpa tələbi',
  backup_created: 'Ehtiyat nüsxə yaradıldı',
  role_change: 'Admin icazəsi dəyişdi',
};

const KNOWN_DEVICES_KEY = 'qaimzeki_known_devices_v1';
const RATE_LIMIT_KEY = 'qaimzeki_rate_limits_v1';
const LAST_BACKUP_KEY = 'qaimzeki_last_backup_at_v1';

export function getDeviceFingerprintHash(): string {
  if (typeof window === 'undefined') return 'server';
  const raw = [
    navigator.userAgent || '',
    navigator.platform || '',
    navigator.language || '',
    Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    `${window.screen?.width || 0}x${window.screen?.height || 0}`,
  ].join('|');
  let h1 = 2166136261;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 16777619);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 2246822519);
  }
  return `dev_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0)
    .toString(16)
    .padStart(8, '0')}`;
}

export function getLastBackupTimestamp(): number | null {
  try {
    const raw = localStorage.getItem(LAST_BACKUP_KEY);
    if (!raw) return null;
    const val = Number(raw);
    return Number.isFinite(val) && val > 0 ? val : null;
  } catch {
    return null;
  }
}

export function recordBackupTimestamp(ts = Date.now()): void {
  try {
    localStorage.setItem(LAST_BACKUP_KEY, String(ts));
  } catch {
    // ignore
  }
}

export async function recordSecurityEvent(params: {
  actorId: string;
  actorEmail?: string | null;
  eventType: SecurityEventType;
  severity: SecuritySeverity;
  summary: string;
}): Promise<void> {
  if (!params.actorId) return;
  try {
    const id = makeDocId('sec');
    await setDoc(doc(db, 'securityEvents', id), {
      actorId: params.actorId.slice(0, 128),
      actorEmail: (params.actorEmail || '').slice(0, 160),
      eventType: params.eventType,
      severity: params.severity,
      summary: params.summary.trim().slice(0, 240) || 'Təhlükəsizlik hadisəsi',
      deviceHash: getDeviceFingerprintHash().slice(0, 64),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Fail-soft so security telemetry never disrupts core user actions
  }
}

export interface LoginSecurityCheckResult {
  suspicious: boolean;
  warnings: string[];
  deviceHash: string;
}

export async function recordLoginSecurityCheck(
  user: User
): Promise<LoginSecurityCheckResult> {
  const deviceHash = getDeviceFingerprintHash();
  const warnings: string[] = [];

  if (!user.emailVerified) {
    warnings.push('E-poçt ünvanı hələ doğrulanmayıb.');
  }
  if (
    typeof window !== 'undefined' &&
    window.location.protocol !== 'https:' &&
    window.location.hostname !== 'localhost'
  ) {
    warnings.push('Təhlükəsiz olmayan HTTP bağlantısı aşkarlandı.');
  }

  // Track known devices for this UID
  let isNewDevice = false;
  try {
    const raw = localStorage.getItem(KNOWN_DEVICES_KEY);
    const map = (raw ? JSON.parse(raw) : {}) as Record<string, string[]>;
    const seen = Array.isArray(map[user.uid]) ? map[user.uid] : [];
    if (seen.length > 0 && !seen.includes(deviceHash)) {
      isNewDevice = true;
      warnings.push('Bu hesab üçün yeni cihaz/brauzer aşkarlandı.');
    }
    if (!seen.includes(deviceHash)) {
      map[user.uid] = [...seen.slice(-9), deviceHash];
      localStorage.setItem(KNOWN_DEVICES_KEY, JSON.stringify(map));
    }
  } catch {
    // ignore storage limits
  }

  // Detect rapid repeated sign-ins
  const rate = checkActionRateLimit(`login_${user.uid}`, 8, 5 * 60_000);
  if (!rate.allowed) {
    warnings.push('Qısa müddətdə çox sayda giriş cəhdi qeydə alındı.');
  }

  const suspicious = warnings.length > 0 || isNewDevice;
  await recordSecurityEvent({
    actorId: user.uid,
    actorEmail: user.email,
    eventType: suspicious ? 'suspicious_login' : 'login_check',
    severity: !user.emailVerified || !rate.allowed ? 'warning' : suspicious ? 'warning' : 'info',
    summary: suspicious
      ? `Giriş xəbərdarlığı: ${warnings.join(' ')}`
      : 'Giriş təhlükəsizlik yoxlamasından uğurla keçdi.',
  });

  return { suspicious, warnings, deviceHash };
}

export function checkActionRateLimit(
  bucket: string,
  maxActions: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  try {
    const raw = localStorage.getItem(RATE_LIMIT_KEY);
    const store = (raw ? JSON.parse(raw) : {}) as Record<string, number[]>;
    const recent = (store[bucket] || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxActions) {
      const oldest = Math.min(...recent);
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
      store[bucket] = recent;
      localStorage.setItem(RATE_LIMIT_KEY, JSON.stringify(store));
      return { allowed: false, retryAfterSec };
    }
    store[bucket] = [...recent, now];
    localStorage.setItem(RATE_LIMIT_KEY, JSON.stringify(store));
    return { allowed: true, retryAfterSec: 0 };
  } catch {
    return { allowed: true, retryAfterSec: 0 };
  }
}

export interface SpamCheckResult {
  suspicious: boolean;
  reason?: string;
}

export function checkFakeOrSpamContent(texts: string[]): SpamCheckResult {
  const combined = texts.filter(Boolean).join(' ').trim();
  if (!combined) return { suspicious: false };

  // Too many links in a single post/message
  const urlMatches = combined.match(/https?:\/\/\S+/gi) || [];
  if (urlMatches.length >= 4) {
    return { suspicious: true, reason: 'Bir paylaşımda həddən artıq link var (spam riski).' };
  }

  // Repeated character flood (e.g., "aaaaaaaaaaaa")
  if (/(.)\1{14,}/.test(combined)) {
    return { suspicious: true, reason: 'Təkrarlanan simvol spamı aşkarlandı.' };
  }

  // Common scam / fake-account solicitation patterns
  const lower = combined.toLowerCase();
  const scamPatterns = [
    'pulsuz pul qazan',
    'şifrəni göndər',
    'kodunu göndər',
    'kart məlumatlarını',
    'send your password',
    'seed phrase',
    'double your crypto',
    'free followers',
    'guaranteed profit',
  ];
  const hit = scamPatterns.find((p) => lower.includes(p));
  if (hit) {
    return { suspicious: true, reason: `Dələduzluq/spam şübhəsi ("${hit}").` };
  }

  return { suspicious: false };
}

export async function resolveMyAdminRole(
  uid?: string | null,
  email?: string | null
): Promise<AdminRoleType | null> {
  if (!uid) return null;
  if (email && email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase()) {
    return 'super_admin';
  }
  try {
    const snap = await getDoc(doc(db, 'adminRoles', uid));
    if (snap.exists()) {
      const data = snap.data() as Partial<AdminRoleRecord>;
      if (data.active && data.role && ['super_admin', 'moderator', 'security_viewer'].includes(data.role)) {
        return data.role;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export async function logAdminAction(params: {
  actorId: string;
  actorEmail?: string | null;
  actorRole: AdminRoleType;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
}): Promise<void> {
  const id = makeDocId('alog');
  await setDoc(doc(db, 'adminAuditLogs', id), {
    actorId: params.actorId,
    actorEmail: (params.actorEmail || '').slice(0, 160),
    actorRole: params.actorRole,
    action: params.action.slice(0, 64),
    targetType: params.targetType.slice(0, 40),
    targetId: params.targetId.slice(0, 128),
    details: params.details.slice(0, 400),
    createdAt: serverTimestamp(),
  });
}

export async function submitReport(params: {
  reporterId: string;
  reporterName: string;
  targetType: ReportTargetType;
  targetId: string;
  targetAuthorId?: string;
  targetLabel?: string;
  reason: ReportReason;
  details?: string;
}): Promise<string> {
  const id = makeDocId('rep');
  await setDoc(doc(db, 'reports', id), {
    reporterId: params.reporterId,
    reporterName: (params.reporterName || 'İstifadəçi').slice(0, 60),
    targetType: params.targetType,
    targetId: params.targetId.slice(0, 128),
    targetAuthorId: (params.targetAuthorId || '').slice(0, 128),
    targetLabel: (params.targetLabel || '').slice(0, 120),
    reason: params.reason,
    details: (params.details || '').trim().slice(0, 400),
    status: 'open',
    reviewedBy: '',
    resolutionNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return id;
}

export async function blockUserInDb(params: {
  blockerId: string;
  blockedId: string;
  blockedName: string;
}): Promise<void> {
  if (!params.blockerId || !params.blockedId || params.blockerId === params.blockedId) return;
  const blockId = `${params.blockerId}_${params.blockedId}`;
  await setDoc(doc(db, 'blockedUsers', blockId), {
    blockerId: params.blockerId,
    blockedId: params.blockedId,
    blockedName: (params.blockedName || '').slice(0, 60),
    createdAt: serverTimestamp(),
  });
}

export async function unblockUserInDb(blockerId: string, blockedId: string): Promise<void> {
  if (!blockerId || !blockedId) return;
  await deleteDoc(doc(db, 'blockedUsers', `${blockerId}_${blockedId}`));
}

export async function updateReportStatus(params: {
  reportId: string;
  status: ReportStatus;
  resolutionNote: string;
  actorId: string;
  actorEmail?: string | null;
  actorRole: AdminRoleType;
}): Promise<void> {
  await updateDoc(doc(db, 'reports', params.reportId), {
    status: params.status,
    reviewedBy: params.actorId,
    resolutionNote: params.resolutionNote.trim().slice(0, 300),
    updatedAt: serverTimestamp(),
  });
  await logAdminAction({
    actorId: params.actorId,
    actorEmail: params.actorEmail,
    actorRole: params.actorRole,
    action: `report_${params.status}`,
    targetType: 'report',
    targetId: params.reportId,
    details: params.resolutionNote.trim() || `Status: ${params.status}`,
  });
}

export async function deleteViolatingContent(params: {
  targetType: ReportTargetType;
  targetId: string;
  actorId: string;
  actorEmail?: string | null;
  actorRole: AdminRoleType;
  reason: string;
}): Promise<void> {
  const collectionName =
    params.targetType === 'video' || params.targetType === 'short'
      ? 'videos'
      : params.targetType === 'story'
        ? 'stories'
        : params.targetType === 'comment'
          ? 'videoComments'
          : null;
  if (!collectionName) return;
  await deleteDoc(doc(db, collectionName, params.targetId));
  await logAdminAction({
    actorId: params.actorId,
    actorEmail: params.actorEmail,
    actorRole: params.actorRole,
    action: 'content_removed',
    targetType: params.targetType,
    targetId: params.targetId,
    details: params.reason.slice(0, 400),
  });
}

export async function assignAdminRole(params: {
  targetUid: string;
  targetEmail: string;
  role: AdminRoleType;
  active: boolean;
  actorId: string;
  actorEmail?: string | null;
}): Promise<void> {
  const cleanUid = params.targetUid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanUid) throw new Error('Düzgün istifadəçi ID-si daxil edin.');
  const ref = doc(db, 'adminRoles', cleanUid);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    await updateDoc(ref, {
      role: params.role,
      active: params.active,
      assignedBy: params.actorId,
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(ref, {
      uid: cleanUid,
      email: params.targetEmail.trim().slice(0, 160),
      role: params.role,
      active: params.active,
      assignedBy: params.actorId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  await logAdminAction({
    actorId: params.actorId,
    actorEmail: params.actorEmail,
    actorRole: 'super_admin',
    action: params.active ? 'role_assigned' : 'role_disabled',
    targetType: 'adminRole',
    targetId: cleanUid,
    details: `${params.targetEmail} → ${params.role} (${params.active ? 'aktiv' : 'deaktiv'})`,
  });
  await recordSecurityEvent({
    actorId: params.actorId,
    actorEmail: params.actorEmail,
    eventType: 'role_change',
    severity: 'warning',
    summary: `Admin icazəsi yeniləndi: ${params.role} (${params.active ? 'aktiv' : 'deaktiv'}).`,
  });
}

export function downloadSafeBackupSnapshot(data: {
  videosCount: number;
  storiesCount: number;
  profilesCount: number;
  channelsCount: number;
  reports: ReportRecord[];
  auditLogs: AdminAuditLogRecord[];
  securityEvents: SecurityEventRecord[];
  adminRoles: AdminRoleRecord[];
  localModerationLogs: unknown[];
  localBannedAccounts: unknown[];
}): number {
  const now = Date.now();
  const payload = {
    app: 'ismutfagat',
    backupType: 'safe_metadata_snapshot',
    createdAt: new Date(now).toISOString(),
    secretsIncluded: false,
    privateEmailsIncluded: false,
    counts: {
      videos: data.videosCount,
      stories: data.storiesCount,
      profiles: data.profilesCount,
      channels: data.channelsCount,
      reports: data.reports.length,
      auditLogs: data.auditLogs.length,
      securityEvents: data.securityEvents.length,
      adminRoles: data.adminRoles.length,
    },
    adminRoles: data.adminRoles.map((r) => ({
      uid: r.uid,
      role: r.role,
      active: r.active,
      assignedBy: r.assignedBy,
    })),
    reports: data.reports,
    auditLogs: data.auditLogs,
    securityEvents: data.securityEvents.map((e) => ({
      id: e.id,
      eventType: e.eventType,
      severity: e.severity,
      summary: e.summary,
      deviceHash: e.deviceHash,
    })),
    localModerationLogs: data.localModerationLogs,
    localBannedAccounts: data.localBannedAccounts,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ismutfagat-safe-backup-${new Date(now).toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  recordBackupTimestamp(now);
  return now;
}

export async function sendAdminWarning(params: {
  actorId: string;
  actorName: string;
  actorAvatarUrl?: string;
  actorEmail?: string | null;
  recipientId: string;
  targetType: 'video' | 'short' | 'channel';
  targetId: string;
  targetLabel: string;
  reason: string;
}): Promise<void> {
  const cleanReason = params.reason.trim().slice(0, 200);
  if (!cleanReason) {
    throw new Error('Xəbərdarlıq səbəbini yazın.');
  }
  const kindLabel =
    params.targetType === 'channel'
      ? `Kanal (${params.targetLabel})`
      : params.targetType === 'short'
      ? `Shorts (${params.targetLabel})`
      : `Video (${params.targetLabel})`;
  const summary = `${kindLabel}: ${cleanReason}`.slice(0, 240);
  const notifId = makeDocId('warn');
  await setDoc(doc(db, 'notifications', notifId), {
    recipientId: params.recipientId,
    actorId: params.actorId,
    actorName: (params.actorName || 'Admin').slice(0, 60),
    actorAvatarUrl: params.actorAvatarUrl || '',
    type: 'warning',
    summary,
    targetRoute: params.targetType === 'channel' ? 'channels' : params.targetType === 'short' ? 'shorts' : 'home',
    targetId: (params.targetId || '').slice(0, 128),
    read: false,
    createdAt: serverTimestamp(),
  });
  await logAdminAction({
    actorId: params.actorId,
    actorEmail: params.actorEmail,
    actorRole: 'super_admin',
    action: `warn_${params.targetType}`,
    targetType: params.targetType,
    targetId: params.targetId,
    details: summary,
  });
}

export async function adminDeleteAnyVideo(params: {
  videoId: string;
  title: string;
  actorId: string;
  actorEmail?: string | null;
  reason?: string;
}): Promise<void> {
  await deleteDoc(doc(db, 'videos', params.videoId));
  await deleteDoc(doc(db, 'videoMeta', params.videoId)).catch(() => {});
  await logAdminAction({
    actorId: params.actorId,
    actorEmail: params.actorEmail,
    actorRole: 'super_admin',
    action: 'admin_delete_video',
    targetType: 'video',
    targetId: params.videoId,
    details: `${params.title.slice(0, 80)} — ${(params.reason || 'Admin tərəfindən silindi').slice(0, 200)}`,
  });
}

export async function adminDeleteChannel(params: {
  channelId: string;
  channelName: string;
  actorId: string;
  actorEmail?: string | null;
  reason?: string;
}): Promise<void> {
  await deleteDoc(doc(db, 'channels', params.channelId));
  await logAdminAction({
    actorId: params.actorId,
    actorEmail: params.actorEmail,
    actorRole: 'super_admin',
    action: 'admin_delete_channel',
    targetType: 'channel',
    targetId: params.channelId,
    details: `${params.channelName.slice(0, 80)} — ${(params.reason || 'Admin tərəfindən silindi').slice(0, 200)}`,
  });
}

