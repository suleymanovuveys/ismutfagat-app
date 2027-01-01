import type { UveysChatMessage } from './moderationStore';
import type { UveysChatMemory } from './uveysAiEngine';

export interface UveysChatThread {
  id: string;
  title: string;
  createdAtMs: number;
  updatedAtMs: number;
  messages: UveysChatMessage[];
}

const THREADS_PREFIX = 'uveysai_threads_v2:';
const MEMORY_PREFIX = 'uveysai_memory_v2:';
const LEGACY_CHAT_KEY = 'uveysai_chat_history_v1';
const MAX_THREADS_PER_ACCOUNT = 50;
const MAX_MESSAGES_PER_THREAD = 80;

function scopeKey(accountUid?: string | null): string {
  const clean = (accountUid || '').trim();
  return clean ? clean.replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 80) : 'guest';
}

function sanitizeMessages(list: UveysChatMessage[]): UveysChatMessage[] {
  return list.slice(-MAX_MESSAGES_PER_THREAD).map((msg) => {
    if (msg.attachment?.kind === 'photo_editor') {
      return {
        ...msg,
        text: 'Şəkil redaktoru sessiyası bitib — düzəliş üçün şəkli yenidən yükləyə bilərsən.',
        attachment: undefined,
      };
    }
    return msg;
  });
}

export function deriveThreadTitle(messages: UveysChatMessage[]): string {
  const firstUser = messages.find((m) => m.role === 'user' && m.text.trim().length > 0);
  if (!firstUser) return 'Yeni söhbət';
  const clean = firstUser.text.replace(/^📷\s*/, '').replace(/\s+/g, ' ').trim();
  if (!clean) return 'Yeni söhbət';
  return clean.length > 48 ? `${clean.slice(0, 45).trim()}...` : clean;
}

export function loadAccountThreads(accountUid?: string | null): UveysChatThread[] {
  if (typeof window === 'undefined') return [];
  const key = `${THREADS_PREFIX}${scopeKey(accountUid)}`;
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        return parsed
          .filter(
            (t): t is UveysChatThread =>
              Boolean(t && typeof t === 'object' && typeof (t as UveysChatThread).id === 'string')
          )
          .map((t) => ({
            ...t,
            messages: Array.isArray(t.messages) ? t.messages : [],
          }))
          .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      }
    }
    // Clear legacy global key so it never bleeds across accounts
    if (localStorage.getItem(LEGACY_CHAT_KEY)) {
      const legacyRaw = localStorage.getItem(LEGACY_CHAT_KEY);
      localStorage.removeItem(LEGACY_CHAT_KEY);
      if (legacyRaw && accountUid) {
        const legacyMsgs = JSON.parse(legacyRaw) as unknown;
        if (Array.isArray(legacyMsgs) && legacyMsgs.length > 0) {
          const validMsgs = sanitizeMessages(legacyMsgs as UveysChatMessage[]);
          const migrated: UveysChatThread = {
            id: `thr_${Date.now()}_migrated`,
            title: deriveThreadTitle(validMsgs),
            createdAtMs: validMsgs[0]?.createdAtMs || Date.now(),
            updatedAtMs: validMsgs[validMsgs.length - 1]?.createdAtMs || Date.now(),
            messages: validMsgs,
          };
          saveAccountThreads(accountUid, [migrated]);
          return [migrated];
        }
      }
    }
    return [];
  } catch {
    return [];
  }
}

export function saveAccountThreads(
  accountUid: string | null | undefined,
  threads: UveysChatThread[]
): void {
  if (typeof window === 'undefined') return;
  const key = `${THREADS_PREFIX}${scopeKey(accountUid)}`;
  const sanitized = threads
    .filter((t) => t.messages.length > 0)
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
    .slice(0, MAX_THREADS_PER_ACCOUNT)
    .map((t) => ({
      ...t,
      title: t.title?.trim() || deriveThreadTitle(t.messages),
      messages: sanitizeMessages(t.messages),
    }));
  try {
    localStorage.setItem(key, JSON.stringify(sanitized));
  } catch {
    // storage quota fallback: keep fewer threads
    try {
      localStorage.setItem(key, JSON.stringify(sanitized.slice(0, 15)));
    } catch {
      // ignore
    }
  }
}

export function upsertAccountThread(
  accountUid: string | null | undefined,
  threadId: string,
  messages: UveysChatMessage[]
): UveysChatThread[] {
  const existing = loadAccountThreads(accountUid);
  if (messages.length === 0) {
    return existing;
  }
  const now = Date.now();
  const prev = existing.find((t) => t.id === threadId);
  const nextThread: UveysChatThread = {
    id: threadId,
    title: prev?.title && prev.title !== 'Yeni söhbət' ? prev.title : deriveThreadTitle(messages),
    createdAtMs: prev?.createdAtMs || messages[0]?.createdAtMs || now,
    updatedAtMs: now,
    messages: sanitizeMessages(messages),
  };
  const next = [nextThread, ...existing.filter((t) => t.id !== threadId)];
  saveAccountThreads(accountUid, next);
  return next.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

export function deleteAccountThread(
  accountUid: string | null | undefined,
  threadId: string
): UveysChatThread[] {
  const next = loadAccountThreads(accountUid).filter((t) => t.id !== threadId);
  saveAccountThreads(accountUid, next);
  return next;
}

export function clearAllAccountThreads(accountUid: string | null | undefined): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(`${THREADS_PREFIX}${scopeKey(accountUid)}`);
  } catch {
    // ignore
  }
}

export function loadAccountMemory(accountUid?: string | null): UveysChatMemory {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(`${MEMORY_PREFIX}${scopeKey(accountUid)}`);
    return raw ? (JSON.parse(raw) as UveysChatMemory) : {};
  } catch {
    return {};
  }
}

export function saveAccountMemory(
  accountUid: string | null | undefined,
  memory: UveysChatMemory
): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${MEMORY_PREFIX}${scopeKey(accountUid)}`, JSON.stringify(memory));
  } catch {
    // ignore
  }
}
