import {
  getBearerToken,
  setRecoverySessionToken,
  type RecoverySessionInfo,
} from './accountRecoveryClient';

export interface UmailMessageItem {
  id: string;
  fromUmail: string;
  fromName: string;
  toUmail: string;
  subject: string;
  body: string;
  createdAtMs: number;
  readByRecipient: boolean;
}

export interface UmailDirectoryEntry {
  umail: string;
  displayName: string;
}

export interface UmailMailboxData {
  umail: string;
  displayName: string;
  source: 'umail' | 'linked';
  unreadCount: number;
  inbox: UmailMessageItem[];
  sent: UmailMessageItem[];
  directory: UmailDirectoryEntry[];
}

export function formatUmailPreview(raw: string): string {
  let clean = raw.trim().toLowerCase();
  if (clean.endsWith('@umail.com')) {
    clean = clean.slice(0, -'@umail.com'.length);
  }
  return clean.replace(/[^a-z0-9._-]/g, '').slice(0, 32);
}

async function umailAuthFetch(url: string, init: RequestInit = {}): Promise<Response | null> {
  const token = await getBearerToken(false);
  if (!token) return null;
  const resp = await fetch(url, {
    ...init,
    headers: {
      ...(init.headers || {}),
      Authorization: `Bearer ${token}`,
    },
  });
  if (resp.status === 401) {
    const fresh = await getBearerToken(true);
    if (fresh && fresh !== token) {
      return fetch(url, {
        ...init,
        headers: {
          ...(init.headers || {}),
          Authorization: `Bearer ${fresh}`,
        },
      });
    }
  }
  return resp;
}

export async function registerUmail(payload: {
  umail: string;
  password: string;
  displayName?: string;
}): Promise<{ ok: true; session: RecoverySessionInfo } | { ok: false; message: string }> {
  try {
    const resp = await fetch('/api/umail/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json()) as {
      ok?: boolean;
      sessionToken?: string;
      expiresAtMs?: number;
      account?: RecoverySessionInfo['account'];
      message?: string;
    };
    if (!resp.ok || !data.ok || !data.sessionToken || !data.account) {
      return { ok: false, message: data.message || 'Qeydiyyat alınmadı.' };
    }
    const expiresAtMs = data.expiresAtMs || Date.now() + 7 * 24 * 60 * 60_000;
    setRecoverySessionToken(data.sessionToken, expiresAtMs);
    return {
      ok: true,
      session: { token: data.sessionToken, expiresAtMs, account: data.account },
    };
  } catch {
    return { ok: false, message: 'Serverlə əlaqə yaradıla bilmədi.' };
  }
}

export async function loginUmail(payload: {
  umail: string;
  password: string;
}): Promise<{ ok: true; session: RecoverySessionInfo } | { ok: false; message: string }> {
  try {
    const resp = await fetch('/api/umail/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json()) as {
      ok?: boolean;
      sessionToken?: string;
      expiresAtMs?: number;
      account?: RecoverySessionInfo['account'];
      message?: string;
    };
    if (!resp.ok || !data.ok || !data.sessionToken || !data.account) {
      return { ok: false, message: data.message || 'Giriş alınmadı.' };
    }
    const expiresAtMs = data.expiresAtMs || Date.now() + 7 * 24 * 60 * 60_000;
    setRecoverySessionToken(data.sessionToken, expiresAtMs);
    return {
      ok: true,
      session: { token: data.sessionToken, expiresAtMs, account: data.account },
    };
  } catch {
    return { ok: false, message: 'Serverlə əlaqə yaradıla bilmədi.' };
  }
}

export async function fetchUmailMailbox(): Promise<
  { ok: true; data: UmailMailboxData } | { ok: false; message: string }
> {
  try {
    const resp = await umailAuthFetch('/api/umail/me');
    if (!resp) {
      return { ok: false, message: 'Umail qutusuna baxmaq üçün daxil olun.' };
    }
    const json = (await resp.json()) as Partial<UmailMailboxData> & {
      ok?: boolean;
      message?: string;
    };
    if (!resp.ok || !json.ok || !json.umail) {
      return { ok: false, message: json.message || 'Umail yüklənmədi.' };
    }
    return {
      ok: true,
      data: {
        umail: json.umail,
        displayName: json.displayName || '',
        source: json.source === 'umail' ? 'umail' : 'linked',
        unreadCount: Number(json.unreadCount || 0),
        inbox: Array.isArray(json.inbox) ? json.inbox : [],
        sent: Array.isArray(json.sent) ? json.sent : [],
        directory: Array.isArray(json.directory) ? json.directory : [],
      },
    };
  } catch {
    return { ok: false, message: 'Serverlə əlaqə yaradıla bilmədi.' };
  }
}

export async function claimUmailAddress(
  umail: string
): Promise<{ ok: true; umail: string } | { ok: false; message: string }> {
  try {
    const resp = await umailAuthFetch('/api/umail/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ umail }),
    });
    if (!resp) return { ok: false, message: 'Əvvəlcə daxil olun.' };
    const json = (await resp.json()) as { ok?: boolean; umail?: string; message?: string };
    if (!resp.ok || !json.ok || !json.umail) {
      return { ok: false, message: json.message || 'Ünvan dəyişdirilmədi.' };
    }
    return { ok: true, umail: json.umail };
  } catch {
    return { ok: false, message: 'Serverlə əlaqə yaradıla bilmədi.' };
  }
}

export async function sendUmailMessage(payload: {
  to: string;
  subject: string;
  body: string;
}): Promise<{ ok: true; deliveredToRegistered: boolean; message: UmailMessageItem } | { ok: false; message: string }> {
  try {
    const resp = await umailAuthFetch('/api/umail/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!resp) return { ok: false, message: 'Əvvəlcə daxil olun.' };
    const json = (await resp.json()) as {
      ok?: boolean;
      deliveredToRegistered?: boolean;
      message?: UmailMessageItem | string;
    };
    if (!resp.ok || !json.ok || !json.message || typeof json.message === 'string') {
      return {
        ok: false,
        message: typeof json.message === 'string' ? json.message : 'Məktub göndərilmədi.',
      };
    }
    return {
      ok: true,
      deliveredToRegistered: Boolean(json.deliveredToRegistered),
      message: json.message,
    };
  } catch {
    return { ok: false, message: 'Serverlə əlaqə yaradıla bilmədi.' };
  }
}

export async function markUmailRead(id: string): Promise<void> {
  await umailAuthFetch(`/api/umail/messages/${encodeURIComponent(id)}/read`, {
    method: 'PATCH',
  }).catch(() => {});
}

export async function deleteUmailMessage(id: string): Promise<boolean> {
  try {
    const resp = await umailAuthFetch(`/api/umail/messages/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return Boolean(resp?.ok);
  } catch {
    return false;
  }
}
