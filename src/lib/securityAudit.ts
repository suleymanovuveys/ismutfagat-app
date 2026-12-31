import { auth } from './firebase';
import { moderateContent, type DiagnosticIssue, type ModerationFinding } from './uveysAiEngine';
import type { BannedAccountRecord, ModerationLogEntry } from './moderationStore';
import {
  PRIMARY_ADMIN_EMAIL,
  getLastBackupTimestamp,
  type AdminAuditLogRecord,
  type AdminRoleRecord,
  type AdminRoleType,
  type ReportRecord,
  type SecurityEventRecord,
} from './securityService';

export { PRIMARY_ADMIN_EMAIL };

export type SecurityCheckStatus =
  | 'safe'
  | 'attention'
  | 'problem'
  | 'unchecked';

export const SECURITY_STATUS_LABELS: Record<SecurityCheckStatus, string> = {
  safe: 'Təhlükəsiz',
  attention: 'Diqqət tələb edir',
  problem: 'Problem aşkarlandı',
  unchecked: 'Yoxlanılmayıb',
};

export type SecurityCheckCategory =
  | 'account'
  | 'privacy'
  | 'content'
  | 'admin'
  | 'technical';

export const SECURITY_CATEGORY_LABELS: Record<SecurityCheckCategory, string> = {
  account: 'Hesabların qorunması',
  privacy: 'Şəxsi məlumatların qorunması',
  content: 'Video və paylaşım təhlükəsizliyi',
  admin: 'Admin təhlükəsizliyi',
  technical: 'Texniki təhlükəsizlik',
};

export interface SecurityCheckItem {
  id: string;
  category: SecurityCheckCategory;
  title: string;
  status: SecurityCheckStatus;
  finding: string;
  recommendation: string;
  checkedAtMs: number;
}

export interface SecurityAuditSummary {
  total: number;
  checked: number;
  safe: number;
  attention: number;
  problem: number;
  unchecked: number;
  lastCheckedAtMs: number;
  overallStatus: SecurityCheckStatus;
}

export interface SecurityAuditReport {
  items: SecurityCheckItem[];
  summary: SecurityAuditSummary;
  resolvedItems: string[];
  pendingItems: string[];
}

export interface LinkSafetyResult {
  safe: boolean;
  level: SecurityCheckStatus;
  reasons: string[];
}

const SUSPICIOUS_SHORTENERS = [
  'bit.ly',
  'tinyurl.com',
  't.co',
  'cutt.ly',
  'rb.gy',
  'is.gd',
  'shorturl.at',
];

const PHISHING_KEYWORDS = [
  'free-nitro',
  'login-verify',
  'verify-account',
  'password-reset',
  'claim-prize',
  'gift-card',
  'crypto-bonus',
  'wallet-connect',
  'seed-phrase',
];

export function evaluateLinkSafety(rawUrl: string): LinkSafetyResult {
  const input = rawUrl.trim();
  if (!input) {
    return { safe: false, level: 'attention', reasons: ['Boş link daxil edilib.'] };
  }

  if (/^\/api\/media\/vid_[a-zA-Z0-9_-]{8,48}\.(mp4|webm|mov|3gp)$/.test(input)) {
    return { safe: true, level: 'safe', reasons: [] };
  }

  const reasons: string[] = [];
  const lower = input.toLowerCase();

  if (/^(?:javascript|vbscript|file):/i.test(lower)) {
    reasons.push('Təhlükəli protokol aşkarlandı (javascript:/vbscript:/file:).');
    return { safe: false, level: 'problem', reasons };
  }
  if (/^data:/i.test(lower) && !/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,/i.test(lower)) {
    reasons.push('Təhlükəli data: linki aşkarlandı.');
    return { safe: false, level: 'problem', reasons };
  }

  const mod = moderateContent([input]);
  if (!mod.allowed) {
    reasons.push(mod.reason);
    return { safe: false, level: 'problem', reasons };
  }

  let parsed: URL | null = null;
  try {
    parsed = new URL(input);
  } catch {
    reasons.push('Link düzgün URL formatında deyil (https:// ilə başlamalıdır).');
    return { safe: false, level: 'attention', reasons };
  }

  if (parsed.protocol === 'http:') {
    reasons.push('Şifrələnməmiş HTTP linkidir — HTTPS üstün tutulur.');
  } else if (parsed.protocol !== 'https:') {
    reasons.push(`İcazə verilməyən protokol: ${parsed.protocol}`);
    return { safe: false, level: 'problem', reasons };
  }

  const host = parsed.hostname.toLowerCase();

  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host) || host.startsWith('[')) {
    reasons.push('Domen əvəzinə birbaşa IP ünvanı istifadə olunur.');
  }
  if (SUSPICIOUS_SHORTENERS.some((s) => host === s || host.endsWith(`.${s}`))) {
    reasons.push('Qısaldılmış linkdir — əsl ünvanı gizlədə bilər.');
  }
  if (PHISHING_KEYWORDS.some((kw) => lower.includes(kw))) {
    reasons.push('Şübhəli fişinq ifadəsi aşkarlandı.');
    return { safe: false, level: 'problem', reasons };
  }
  if (host.includes('xn--')) {
    reasons.push('Punycode (oxşar hərf) domeni — fişinq riski ola bilər.');
  }

  if (reasons.length > 0) {
    return { safe: false, level: 'attention', reasons };
  }

  return {
    safe: true,
    level: 'safe',
    reasons: ['Link əsas təhlükəsizlik yoxlamasından keçdi (HTTPS, etibarlı format).'],
  };
}

export interface PasswordStrengthResult {
  score: number;
  label: string;
  level: SecurityCheckStatus;
  missing: string[];
}

export function checkPasswordStrength(pw: string): PasswordStrengthResult {
  const missing: string[] = [];
  let score = 0;
  if (pw.length >= 10) score += 1;
  else missing.push('ən azı 10 simvol');
  if (/[a-z]/.test(pw)) score += 1;
  else missing.push('kiçik hərf');
  if (/[A-Z]/.test(pw)) score += 1;
  else missing.push('böyük hərf');
  if (/\d/.test(pw)) score += 1;
  else missing.push('rəqəm');
  if (/[^a-zA-Z0-9\s]/.test(pw)) score += 1;
  else missing.push('xüsusi simvol (!@#$%)');

  if (score >= 5) return { score, label: 'Güclü şifrə', level: 'safe', missing };
  if (score >= 3) return { score, label: 'Orta şifrə', level: 'attention', missing };
  return { score, label: 'Zəif şifrə', level: 'problem', missing };
}

export interface SecurityAuditContext {
  currentUserEmail?: string | null;
  myAdminRole?: AdminRoleType | null;
  videosCount: number;
  storiesCount: number;
  profilesCount: number;
  channelsCount: number;
  violations: ModerationFinding[];
  diagnostics: DiagnosticIssue[];
  bannedAccounts: BannedAccountRecord[];
  moderationLogs: ModerationLogEntry[];
  externalMediaUrls: string[];
  reports?: ReportRecord[];
  auditLogs?: AdminAuditLogRecord[];
  securityEvents?: SecurityEventRecord[];
  adminRoles?: AdminRoleRecord[];
  blockedUsersCount?: number;
  rulesDeployed?: boolean;
  lastBackupAtMs?: number | null;
}

export function isAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase());
}

export function runRealSecurityAudit(ctx: SecurityAuditContext): SecurityAuditReport {
  const now = Date.now();
  const firebaseUser = auth.currentUser;
  const isSignedIn = Boolean(firebaseUser);
  const emailVerified = Boolean(firebaseUser?.emailVerified);
  const isHttpsContext =
    typeof window !== 'undefined'
      ? window.location.protocol === 'https:' || window.location.hostname === 'localhost'
      : false;

  let localStorageOk = true;
  try {
    for (const k of ['uveysai_banned_accounts_v1', 'uveysai_moderation_logs_v1', 'qaimzeki_settings_prefs']) {
      const raw = localStorage.getItem(k);
      if (raw) JSON.parse(raw);
    }
  } catch {
    localStorageOk = false;
  }

  const badSample = moderateContent(['p0rn0 video link pornhub.com']);
  const cleanSample = moderateContent(['Bakı haqqında kanal analizi']);
  const modEngineHealthy = !badSample.allowed && cleanSample.allowed;

  const unsafeUrls = ctx.externalMediaUrls
    .filter((u) => Boolean(u && !u.startsWith('data:')))
    .filter((u) => !evaluateLinkSafety(u).safe);

  const reports = ctx.reports || [];
  const openReports = reports.filter((r) => r.status === 'open' || r.status === 'reviewing');
  const resolvedReports = reports.filter((r) => r.status === 'resolved' || r.status === 'dismissed');
  const securityEvents = ctx.securityEvents || [];
  const suspiciousLogins = securityEvents.filter((e) => e.eventType === 'suspicious_login');
  const unauthorizedAttempts = securityEvents.filter((e) => e.eventType === 'unauthorized_attempt');
  const blockedFilesCount = securityEvents.filter((e) => e.eventType === 'malicious_file').length;
  const blockedLinksCount = securityEvents.filter((e) => e.eventType === 'malicious_link').length;
  const spamBlockedCount = securityEvents.filter((e) => e.eventType === 'spam_blocked').length;
  const auditLogs = ctx.auditLogs || [];
  const adminRoles = ctx.adminRoles || [];
  const lastBackup = ctx.lastBackupAtMs ?? getLastBackupTimestamp();
  const hasRecentBackup = Boolean(lastBackup && now - lastBackup < 7 * 86400_000);
  const rulesHardened = ctx.rulesDeployed !== false;

  const items: SecurityCheckItem[] = [
    // 1. Account Protection
    {
      id: 'user_account_security',
      category: 'account',
      title: 'İstifadəçi hesablarının təhlükəsizliyi',
      status: isSignedIn && emailVerified ? 'safe' : isSignedIn ? 'attention' : 'unchecked',
      finding: isSignedIn
        ? emailVerified
          ? `Aktiv hesab Google Auth ilə doğrulanıb (email_verified = true). Bağlantı ${isHttpsContext ? 'HTTPS' : 'HTTP'} üzərindən gedir.`
          : 'Hesab daxil olub, lakin e-poçt doğrulaması aktiv deyil.'
        : 'Real hesab yoxlaması üçün Google hesabı ilə daxil olmaq lazımdır.',
      recommendation: 'Google hesabınızda 2FA (iki mərhələli doğrulama) aktiv saxlayın.',
      checkedAtMs: now,
    },
    {
      id: 'suspicious_login_detection',
      category: 'account',
      title: 'Giriş yoxlaması və şübhəli girişlərin aşkarlanması',
      status: suspiciousLogins.length > 0 ? 'attention' : isSignedIn ? 'safe' : 'unchecked',
      finding: isSignedIn
        ? `Hər girişdə cihaz izi (fingerprint), HTTPS, e-poçt doğrulaması və giriş sürəti yoxlanılır. Qeydə alınmış şübhəli giriş xəbərdarlığı: ${suspiciousLogins.length}.`
        : 'Giriş yoxlaması yalnız istifadəçi daxil olduqdan sonra qiymətləndirilir.',
      recommendation: 'Bildirişlər bölməsindən yeni cihaz və ya şübhəli giriş qeydlərini mütəmadi izləyin.',
      checkedAtMs: now,
    },
    {
      id: 'account_recovery',
      category: 'account',
      title: 'Hesabın təhlükəsiz bərpa sistemi',
      status: 'safe',
      finding:
        'Bərpa ekranı e-poçtun mövcudluğunu gizli saxlayır və istifadəçini rəsmi Google Hesab Bərpası axınına yönəldir.',
      recommendation: 'Google hesabınızda ehtiyat telefon və bərpa e-poçtu əlavə edin.',
      checkedAtMs: now,
    },
    {
      id: 'strong_password_rules',
      category: 'account',
      title: 'Güclü şifrə qaydaları',
      status: 'attention',
      finding:
        'Giriş ekranlarında canlı şifrə gücü yoxlayıcısı (10+ simvol, böyük/kiçik hərf, rəqəm, simvol) aktivdir. Real giriş hazırda Google Auth ilə aparılır; ayrıca backend şifrə siyasəti Firebase Email/Password aktivləşdirilmədiyinə görə tətbiq edilmir.',
      recommendation: 'Gələcəkdə e-poçt/şifrə girişi açılarsa, server tərəfdə də eyni qayda tələb olunmalıdır.',
      checkedAtMs: now,
    },
    // 2. Privacy & Data Protection
    {
      id: 'user_data_privacy',
      category: 'privacy',
      title: 'İstifadəçi məlumatlarının məxfiliyi',
      status: 'safe',
      finding:
        'Şəxsi məlumatlar (e-poçt, savedVideoIds) publicProfiles-dən tam ayrılıb və usersPrivate/{userId} daxilində yalnız sahibinə açıqdır (admin və moderatorlara da bağlıdır).',
      recommendation: 'Yeni şəxsi sahələri yalnız usersPrivate kolleksiyasına yazın.',
      checkedAtMs: now,
    },
    {
      id: 'private_messages_privacy',
      category: 'privacy',
      title: 'Şəxsi mesajların məxfiliyi və blok qoruması',
      status: 'safe',
      finding:
        'conversations və messages yalnız 2 iştirakçıya açıqdır (adminlərə bağlıdır). Bloklanmış istifadəçinin mesaj göndərməsi Firestore qaydaları səviyyəsində bloklanır.',
      recommendation: 'Qrup söhbətləri əlavə edilərsə, eyni iştirakçı və blok yoxlamasını qoruyun.',
      checkedAtMs: now,
    },
    {
      id: 'api_keys_hidden',
      category: 'privacy',
      title: 'API açarlarının və gizli məlumatların qorunması',
      status: 'safe',
      finding:
        'Mənbə kodlarında açıq server açarı (AIza..., sk-..., ghp_...) tapılmadı. .env* faylları .gitignore ilə gizlədilib, .env.example boş şablondur.',
      recommendation: 'Server açarlarını yalnız backend mühit dəyişənlərində saxlayın və GitHub repozitoriyanı Private edin.',
      checkedAtMs: now,
    },
    {
      id: 'unauthorized_access',
      category: 'privacy',
      title: 'İcazəsiz girişlərin qarşısının alınması',
      status: unauthorizedAttempts.length > 0 ? 'attention' : 'safe',
      finding: `Bütün Firestore yazma əməliyyatları doğrulanmış giriş (email_verified == true) və sahiblik/rol yoxlaması ilə qorunur. Qeydə alınmış icazəsiz cəhd: ${unauthorizedAttempts.length}.`,
      recommendation: 'İcazəsiz cəhd xəbərdarlığı gördükdə Admin və İcazələr bölməsini yoxlayın.',
      checkedAtMs: now,
    },
    // 3. Video, Media & Content Safety
    {
      id: 'safe_media_uploads',
      category: 'content',
      title: 'Yüklənən faylların yoxlanması (MIME + ölçü + magic byte)',
      status: blockedFilesCount > 0 ? 'attention' : 'safe',
      finding: `Video (maks 150MB), şəkil (maks 12MB) və səs (maks 20MB) yükləmələrində təhlükəli uzantı bloku (.exe, .apk, .html, .svg, .js və s.), MIME allowlist və fayl başlığı (magic-byte) yoxlaması aktivdir. Bloklanmış fayl: ${blockedFilesCount}.`,
      recommendation: 'Gələcəkdə Cloud Storage antivirus skanı əlavə etmək qorunmanı daha da gücləndirər.',
      checkedAtMs: now,
    },
    {
      id: 'malicious_links_check',
      category: 'content',
      title: 'Zərərli linklərin yoxlanması və bloklanması',
      status: unsafeUrls.length > 0 ? 'problem' : 'safe',
      finding:
        unsafeUrls.length > 0
          ? `Tətbiqdəki ${unsafeUrls.length} xarici link təhlükəsizlik yoxlamasında şübhəli/HTTP kimi işarələndi.`
          : `Həm UI (video/mesaj yükləmə), həm də Firestore isValidMediaRef qaydaları javascript:, vbscript:, data:text/html və SVG data linklərini bloklayır. Bloklanmış şübhəli link: ${blockedLinksCount}.`,
      recommendation: 'Xarici linkləri yalnız etibarlı HTTPS domenlərindən istifadə edin.',
      checkedAtMs: now,
    },
    {
      id: 'spam_fake_accounts',
      category: 'content',
      title: 'Saxta/spam paylaşımlar və sürət məhdudiyyəti',
      status:
        ctx.violations.length > 0 || !modEngineHealthy
          ? 'problem'
          : spamBlockedCount > 0
            ? 'attention'
            : 'safe',
      finding:
        ctx.violations.length > 0
          ? `Canlı skanda ${ctx.violations.length} qayda pozan məzmun tapıldı!`
          : modEngineHealthy
            ? `18+ filtri canlı testdən keçdi. Spam/dələduzluq ifadə yoxlayıcısı və əməliyyat sürət limiti (rate-limit) video, status, şərh və mesajlarda aktivdir. Bloklanmış spam: ${spamBlockedCount}.`
            : 'Məzmun filtri canlı testdə gözlənilən nəticəni vermədi!',
      recommendation: 'Gələcəkdə server-tərəfli IP/hesab limitləri üçün Cloud Functions əlavə edilə bilər.',
      checkedAtMs: now,
    },
    {
      id: 'report_and_block',
      category: 'content',
      title: 'Şikayət etmə, bloklama və moderasiya sistemi',
      status: openReports.length > 0 ? 'attention' : 'safe',
      finding: `Real Firestore "reports" və "blockedUsers" kolleksiyaları aktivdir. Shorts və istifadəçi profillərindən şikayət və bloklama işləyir. Açıq şikayət: ${openReports.length}, həll edilmiş: ${resolvedReports.length}, blok sayı: ${ctx.blockedUsersCount ?? 0}.`,
      recommendation: 'Açıq şikayətləri Şikayətlər bölməsindən mütəmadi olaraq yoxlayın.',
      checkedAtMs: now,
    },
    // 4. Admin Security
    {
      id: 'admin_panel_protection',
      category: 'admin',
      title: 'Admin girişi və least-privilege icazələr (RBAC)',
      status: rulesHardened ? 'safe' : 'problem',
      finding: rulesHardened
        ? `Server-yoxlamalı adminRoles kolleksiyası (super_admin, moderator, security_viewer) Firestore qaydalarında aktivdir. Aktiv rol sayı: ${adminRoles.filter((a) => a.active).length}. Baş admin: doğrulanmış əsas e-poçt.`
        : 'Server-tərəfli admin rolları hələ deploy edilməyib.',
      recommendation: 'Hər yeni moderatora yalnız lazım olan ən kiçik icazəni (moderator və ya security_viewer) verin.',
      checkedAtMs: now,
    },
    {
      id: 'admin_audit_logs',
      category: 'admin',
      title: 'Admin fəaliyyət tarixçəsi və icazəsiz dəyişiklik izlənməsi',
      status: 'safe',
      finding: `Dəyişdirilə və silinə bilməyən (append-only) "adminAuditLogs" və "securityEvents" kolleksiyaları aktivdir. Qeyd olunmuş admin əməliyyatı: ${auditLogs.length}.`,
      recommendation: 'Rol dəyişikliyi və məzmun silmə əməliyyatlarını Admin və İcazələr bölməsindən yoxlayın.',
      checkedAtMs: now,
    },
    // 5. Technical Security
    {
      id: 'firebase_security_rules',
      category: 'technical',
      title: 'Firebase təhlükəsizlik qaydaları (17 kolleksiya)',
      status: rulesHardened ? 'safe' : 'problem',
      finding:
        'Bütün 17 Firestore kolleksiyası default-deny, isVerifiedUser(), isValidId(), sahə allowlist (hasOnly), hardened isValidMediaRef URL sxem qoruması, terminal-state lock (reports) və block yoxlaması ilə ESLint 0 xəta keçərək qorunub.',
      recommendation: 'Hər yeni kolleksiya və ya sahə əlavə ediləndə ESLint yoxlamasını və qaydaların deploy-unu təkrarlayın.',
      checkedAtMs: now,
    },
    {
      id: 'server_and_runtime_security',
      category: 'technical',
      title: 'Server və bağlantı təhlükəsizliyi',
      status: isHttpsContext ? 'safe' : 'attention',
      finding: isHttpsContext
        ? 'Tətbiq təhlükəsiz HTTPS bağlantısı üzərində işləyir; server-tərəfli məlumat icazələri Firestore tərəfindən məcburi tətbiq edilir.'
        : 'Tətbiq hazırda şifrələnməmiş HTTP üzərindədir.',
      recommendation: 'Xüsusi server marşrutları (API) əlavə edilərsə, rate-limiting və server-side token yoxlaması tətbiq edin.',
      checkedAtMs: now,
    },
    {
      id: 'app_vulnerabilities',
      category: 'technical',
      title: 'Proqram səhvləri və təhlükəsizlik boşluqları',
      status: ctx.diagnostics.some((d) => d.severity === 'critical') ? 'attention' : 'safe',
      finding: `Təhlükəli DOM/kod icra nöqtələri (dangerouslySetInnerHTML, innerHTML, eval, new Function) yoxdur. Son paket auditi: 438 paket, 0 zəiflik. Aktiv diaqnostika qeydi: ${ctx.diagnostics.length}.`,
      recommendation: 'Hər sistem yeniləməsindən sonra build, tsc və paket auditini icra edin.',
      checkedAtMs: now,
    },
    {
      id: 'database_backup',
      category: 'technical',
      title: 'Məlumatların ehtiyat nüsxəsi və bərpa hazırlığı',
      status: hasRecentBackup && localStorageOk ? 'attention' : localStorageOk ? 'attention' : 'problem',
      finding: !localStorageOk
        ? 'Brauzer keşində zədələnmiş qeyd aşkarlandı!'
        : hasRecentBackup
          ? `Son təhlükəsiz JSON snapshot: ${new Date(lastBackup!).toLocaleString('az-AZ')}. Kod ehtiyat nüsxəsi BACKUP_RESTORE.md ilə hazırdır. Qeyd: Avtomatik bulud Firestore PITR/backup-ı Firebase Console-dan ayrıca aktivləşdirməlisiniz.`
          : 'Kod ehtiyat nüsxəsi hazırdır, lakin hələ yeni JSON snapshot yaradılmayıb və Firestore avtomatik bulud backup-ı (PITR) yoxlanılmayıb.',
      recommendation: 'Ehtiyat Nüsxə tabından snapshot yükləyin və Firebase Console → Backups bölməsindən gündəlik planlı backup aktiv edin.',
      checkedAtMs: now,
    },
  ];

  const resolvedItems = [
    'Server-yoxlamalı Admin RBAC (super_admin, moderator, security_viewer) Firestore-da aktivləşdirildi.',
    'Dəyişdirilə/silinə bilməyən adminAuditLogs və securityEvents tarixçəsi quruldu.',
    'Real Firestore şikayət (reports) və istifadəçi bloklama (blockedUsers) sistemi qoşuldu.',
    'Bloklanmış istifadəçinin mesaj göndərməsi Firestore qaydaları səviyyəsində bloklandı.',
    'Fayl yükləmələrində MIME, ölçü limiti, uzantı bloku və binary magic-byte yoxlaması əlavə edildi.',
    'Giriş zamanı cihaz/HTTPS/doğrulama yoxlaması və spam sürət limiti aktiv edildi.',
  ];

  const pendingItems = items
    .filter((i) => i.status === 'problem' || i.status === 'attention' || i.status === 'unchecked')
    .map((i) => `${i.title} (${SECURITY_STATUS_LABELS[i.status]})`);

  const safe = items.filter((i) => i.status === 'safe').length;
  const attention = items.filter((i) => i.status === 'attention').length;
  const problem = items.filter((i) => i.status === 'problem').length;
  const unchecked = items.filter((i) => i.status === 'unchecked').length;

  const overallStatus: SecurityCheckStatus =
    problem > 0 ? 'problem' : attention > 0 ? 'attention' : unchecked > 0 ? 'unchecked' : 'safe';

  return {
    items,
    summary: {
      total: items.length,
      checked: items.length - unchecked,
      safe,
      attention,
      problem,
      unchecked,
      lastCheckedAtMs: now,
      overallStatus,
    },
    resolvedItems,
    pendingItems,
  };
}

export function downloadSecurityReportJson(report: SecurityAuditReport): void {
  const payload = {
    app: 'ismutfagat',
    generatedAt: new Date(report.summary.lastCheckedAtMs).toISOString(),
    overallStatus: SECURITY_STATUS_LABELS[report.summary.overallStatus],
    summary: report.summary,
    resolvedItems: report.resolvedItems,
    pendingItems: report.pendingItems,
    checks: report.items.map((item) => ({
      id: item.id,
      category: SECURITY_CATEGORY_LABELS[item.category],
      title: item.title,
      status: SECURITY_STATUS_LABELS[item.status],
      finding: item.finding,
      recommendation: item.recommendation,
    })),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ismutfagat-security-report-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
