import { auth } from './firebase';

export interface AccountAboutData {
  uid: string;
  email: string;
  displayName: string;
  handle: string;
  avatarUrl: string;
  realName: string;
  joinedAtMs: number;
  hasRecoveryCode: boolean;
  codeDecryptable: boolean;
  secretConfigured: boolean;
}

export interface RecoverySessionInfo {
  token: string;
  expiresAtMs: number;
  account: {
    uid: string;
    email: string;
    displayName: string;
    handle: string;
    avatarUrl: string;
    realName: string;
    joinedAtMs: number;
  };
}

// Held strictly in JS memory (never written to localStorage/sessionStorage)
let inMemoryRecoveryToken: string | null = null;
let inMemoryRecoveryExpiresAtMs = 0;

export function setRecoverySessionToken(token: string | null, expiresAtMs = 0): void {
  inMemoryRecoveryToken = token;
  inMemoryRecoveryExpiresAtMs = expiresAtMs;
}

export function clearRecoverySessionToken(): void {
  inMemoryRecoveryToken = null;
  inMemoryRecoveryExpiresAtMs = 0;
}

export function hasActiveRecoverySession(): boolean {
  return Boolean(inMemoryRecoveryToken && Date.now() < inMemoryRecoveryExpiresAtMs);
}

export async function getBearerToken(forceRefresh = false): Promise<string | null> {
  if (auth.currentUser) {
    try {
      return await auth.currentUser.getIdToken(forceRefresh);
    } catch {
      // fall through to recovery token if present
    }
  }
  if (!forceRefresh && inMemoryRecoveryToken && Date.now() < inMemoryRecoveryExpiresAtMs) {
    return inMemoryRecoveryToken;
  }
  return null;
}

async function fetchWithAuthRetry(url: string, init: RequestInit = {}): Promise<Response | null> {
  const token = await getBearerToken(false);
  if (!token) return null;
  const resp = await fetch(url, {
    ...init,
    headers: {
      ...(init.headers || {}),
      Authorization: `Bearer ${token}`,
    },
  });
  if (resp.status === 401 && auth.currentUser) {
    const freshToken = await getBearerToken(true);
    if (freshToken && freshToken !== token) {
      return fetch(url, {
        ...init,
        headers: {
          ...(init.headers || {}),
          Authorization: `Bearer ${freshToken}`,
        },
      });
    }
  }
  return resp;
}

export async function fetchAccountAbout(hints?: {
  displayName?: string;
  handle?: string;
}): Promise<{ ok: true; account: AccountAboutData } | { ok: false; message: string }> {
  const params = new URLSearchParams();
  if (hints?.displayName) params.set('displayName', hints.displayName);
  if (hints?.handle) params.set('handle', hints.handle);
  const qs = params.toString();

  try {
    const resp = await fetchWithAuthRetry(`/api/auth/account-about${qs ? `?${qs}` : ''}`);
    if (!resp) {
      return { ok: false, message: 'Hesab məlumatlarını görmək üçün daxil olun.' };
    }
    const data = (await resp.json()) as {
      ok?: boolean;
      account?: AccountAboutData;
      message?: string;
    };
    if (!resp.ok || !data.ok || !data.account) {
      return { ok: false, message: data.message || 'Hesab məlumatı yüklənmədi.' };
    }
    return { ok: true, account: data.account };
  } catch {
    return { ok: false, message: 'Serverlə əlaqə yaradıla bilmədi.' };
  }
}

export async function updateAccountRealName(
  realName: string
): Promise<{ ok: true; realName: string } | { ok: false; message: string }> {
  try {
    const resp = await fetchWithAuthRetry('/api/auth/account-about', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ realName }),
    });
    if (!resp) {
      return { ok: false, message: 'Əvvəlcə daxil olun.' };
    }
    const data = (await resp.json()) as {
      ok?: boolean;
      realName?: string;
      message?: string;
    };
    if (!resp.ok || !data.ok) {
      return { ok: false, message: data.message || 'Gerçək ad yadda saxlanılmadı.' };
    }
    return { ok: true, realName: data.realName || '' };
  } catch {
    return { ok: false, message: 'Serverlə əlaqə yaradıla bilmədi.' };
  }
}

export async function revealMyRecoveryCode(): Promise<
  { ok: true; recoveryCode: string } | { ok: false; message: string }
> {
  try {
    const resp = await fetchWithAuthRetry('/api/auth/recovery-reveal', {
      method: 'POST',
    });
    if (!resp) {
      return { ok: false, message: 'Bərpa kodunu yalnız hesab sahibi görə bilər.' };
    }
    const data = (await resp.json()) as {
      ok?: boolean;
      recoveryCode?: string;
      message?: string;
    };
    if (!resp.ok || !data.ok || !data.recoveryCode) {
      return { ok: false, message: data.message || 'Kod açıla bilmədi.' };
    }
    return { ok: true, recoveryCode: data.recoveryCode };
  } catch {
    return { ok: false, message: 'Serverlə əlaqə yaradıla bilmədi.' };
  }
}

export async function loginWithRecoveryCode(payload: {
  email?: string;
  code: string;
}): Promise<
  | { ok: true; session: RecoverySessionInfo }
  | { ok: false; code?: string; remainingAttempts?: number; lockedUntilMs?: number; message: string }
> {
  try {
    const resp = await fetch('/api/auth/recovery-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: payload.email?.trim() || '',
        code: payload.code,
      }),
    });
    const data = (await resp.json()) as {
      ok?: boolean;
      sessionToken?: string;
      expiresAtMs?: number;
      account?: RecoverySessionInfo['account'];
      code?: string;
      remainingAttempts?: number;
      lockedUntilMs?: number;
      message?: string;
    };
    if (!resp.ok || !data.ok || !data.sessionToken || !data.account) {
      return {
        ok: false,
        code: data.code,
        remainingAttempts: data.remainingAttempts,
        lockedUntilMs: data.lockedUntilMs,
        message: data.message || 'Giriş alınmadı.',
      };
    }
    const expiresAtMs = data.expiresAtMs || Date.now() + 2 * 60 * 60_000;
    setRecoverySessionToken(data.sessionToken, expiresAtMs);
    return {
      ok: true,
      session: {
        token: data.sessionToken,
        expiresAtMs,
        account: data.account,
      },
    };
  } catch {
    return { ok: false, message: 'Serverlə əlaqə yaradıla bilmədi.' };
  }
}
