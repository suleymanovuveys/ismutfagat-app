export interface BannedAccountRecord {
  uid: string;
  handle: string;
  displayName: string;
  reason: string;
  matchedRule: string;
  bannedAtMs: number;
  deletedContentCount: number;
  source: 'auto' | 'manual';
  scope: 'self_deleted' | 'app_purged';
}

export type ModerationLogAction =
  | 'BLOCKED'
  | 'CONTENT_DELETED'
  | 'ACCOUNT_DELETED'
  | 'AUTO_FIX'
  | 'SCAN';

export interface ModerationLogEntry {
  id: string;
  timestampMs: number;
  action: ModerationLogAction;
  targetName: string;
  detail: string;
  severity: 'severe' | 'warning' | 'info';
}

const BANNED_KEY = 'uveysai_banned_accounts_v1';
const LOGS_KEY = 'uveysai_moderation_logs_v1';
const CHAT_KEY = 'uveysai_chat_history_v1';

export interface UveysChatAction {
  id: string;
  label: string;
  kind: 'scan_errors' | 'fix_all' | 'scan_moderation' | 'open_diagnostics' | 'open_moderation';
}

export type UveysChatAttachment =
  | {
      kind: 'generated_image';
      prompt: string;
      style: 'cinema' | 'neon' | 'minimal' | 'gold' | 'nature' | 'space';
      aspect: '1:1' | '16:9' | '9:16';
      overlayText: string;
      seed?: number;
    }
  | {
      kind: 'photo_editor';
      photoUrl: string;
      fileName?: string;
    }
  | {
      kind: 'diagnostics';
    }
  | {
      kind: 'moderation';
    };

export type UveysSourceTrust = 'trusted' | 'normal' | 'caution';

export interface UveysWebSource {
  url: string;
  title: string;
  siteName: string;
  snippet?: string;
  date?: string;
  trust: UveysSourceTrust;
  trustNote?: string;
}

export interface UveysChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAtMs: number;
  actions?: UveysChatAction[];
  badge?: string;
  attachment?: UveysChatAttachment;
  webSources?: UveysWebSource[];
  searchQuery?: string;
  searchedAtMs?: number;
  sourceMode?: 'ai' | 'web' | 'local' | 'error';
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

export function loadBannedAccounts(): BannedAccountRecord[] {
  const list = safeReadJson<BannedAccountRecord[]>(BANNED_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function saveBannedAccounts(list: BannedAccountRecord[]): void {
  safeWriteJson(BANNED_KEY, list.slice(0, 200));
}

export function loadModerationLogs(): ModerationLogEntry[] {
  const list = safeReadJson<ModerationLogEntry[]>(LOGS_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function saveModerationLogs(list: ModerationLogEntry[]): void {
  safeWriteJson(LOGS_KEY, list.slice(0, 120));
}

export function makeModLogEntry(
  action: ModerationLogAction,
  targetName: string,
  detail: string,
  severity: 'severe' | 'warning' | 'info'
): ModerationLogEntry {
  return {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestampMs: Date.now(),
    action,
    targetName,
    detail,
    severity,
  };
}

export function loadUveysChatHistory(): UveysChatMessage[] {
  const list = safeReadJson<UveysChatMessage[]>(CHAT_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function saveUveysChatHistory(list: UveysChatMessage[]): void {
  const sanitized = list.slice(-60).map((msg) => {
    if (msg.attachment?.kind === 'photo_editor') {
      return {
        ...msg,
        text: 'Şəkil redaktoru sessiyası bitib — düzəliş üçün şəkli yenidən yükləyə bilərsən.',
        attachment: undefined,
      };
    }
    return msg;
  });
  safeWriteJson(CHAT_KEY, sanitized);
}

export function clearUveysChatHistory(): void {
  try {
    localStorage.removeItem(CHAT_KEY);
  } catch {
    // ignore
  }
}
