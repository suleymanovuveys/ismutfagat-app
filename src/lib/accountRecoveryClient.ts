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

const ACTIVE_SESSION_STORAGE_KEY = 'ismutfagat_active_session_v1';

interface PersistedActiveSession {
  token: string;
  expiresAtMs: number;
  account?: RecoverySessionInfo['account'];
}

let inMemoryRecoveryToken: string | null = null;
let inMemoryRecoveryExpiresAtMs = 0;
let inMemoryRecoveryAccount: RecoverySessionInfo['account'] | null = null;

function hydratePersistedSession(): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as PersistedActiveSession;
    if (
      parsed &&
      typeof parsed.token === 'string' &&
      parsed.token.length > 0 &&
      typeof parsed.expiresAtMs === 'number' &&
      parsed.expiresAtMs > Date.now()
    ) {
      inMemoryRecoveryToken = parsed.token;
      inMemoryRecoveryExpiresAtMs = parsed.expiresAtMs;
      inMemoryRecoveryAccount = parsed.account || null;
    } else {
      localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

hydratePersistedSession();

export function setRecoverySessionToken(
  token: string | null,
  expiresAtMs = 0,
  account?: RecoverySessionInfo['account'] | null
): void {
  inMemoryRecoveryToken = token;
  inMemoryRecoveryExpiresAtMs = expiresAtMs;
  if (account !== undefined) {
    inMemoryRecoveryAccount = account || null;
  }
  if (typeof window === 'undefined') return;
  try {
    if (token && expiresAtMs > Date.now()) {
      const payload: PersistedActiveSession = {
        token,
        expiresAtMs,
        account: inMemoryRecoveryAccount || undefined,
      };
      localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, JSON.stringify(payload));
    } else {
      localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getPersistedRecoverySession(): RecoverySessionInfo | null {
  if (!inMemoryRecoveryToken || Date.now() >= inMemoryRecoveryExpiresAtMs) {
    hydratePersistedSession();
  }
  if (
    inMemoryRecoveryToken &&
    Date.now() < inMemoryRecoveryExpiresAtMs &&
    inMemoryRecoveryAccount
  ) {
    return {
      token: inMemoryRecoveryToken,
      expiresAtMs: inMemoryRecoveryExpiresAtMs,
      account: inMemoryRecoveryAccount,
    };
  }
  return null;
}

export function clearRecoverySessionToken(): void {
  inMemoryRecoveryToken = null;
  inMemoryRecoveryExpiresAtMs = 0;
  inMemoryRecoveryAccount = null;
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function hasActiveRecoverySession(): boolean {
  if (!inMemoryRecoveryToken || Date.now() >= inMemoryRecoveryExpiresAtMs) {
    hydratePersistedSession();
  }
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

export interface AccountHints {
  uid?: string;
  email?: string;
  displayName?: string;
  handle?: string;
  avatarUrl?: string;
  joinedAtMs?: number;
}

const LOCAL_RECOVERY_KEY = 'ismutfagat_recovery_local_v1';
const LOCAL_RECOVERY_TOKEN_PREFIX = 'recloc.';
const LOCAL_UMAIL_TOKEN_PREFIX = 'umlloc.';
const LOCAL_RECOVERY_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // Omits confusing I and O
const LOCAL_RECOVERY_TTL_MS = 7 * 24 * 60 * 60_000;

interface LocalRecoveryRecord {
  uid: string;
  email: string;
  displayName: string;
  handle: string;
  avatarUrl: string;
  realName: string;
  joinedAtMs: number;
  code: string; // normalized e.g. "1234ABCD"
  createdAtMs: number;
  updatedAtMs: number;
}

interface LocalRecoveryStore {
  accounts: Record<string, LocalRecoveryRecord>;
}

export function isLocalSessionToken(token: string | null | undefined): boolean {
  return Boolean(
    token &&
      (token.startsWith(LOCAL_UMAIL_TOKEN_PREFIX) || token.startsWith(LOCAL_RECOVERY_TOKEN_PREFIX))
  );
}

function isBackendUnavailableResponse(resp: Response): boolean {
  if (
    resp.status === 404 ||
    resp.status === 405 ||
    resp.status === 502 ||
    resp.status === 503 ||
    resp.status === 504
  ) {
    return true;
  }
  const ct = (resp.headers.get('content-type') || '').toLowerCase();
  return !ct.includes('application/json');
}

function generateLocalRecoveryCode(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let digits = '';
  let letters = '';
  for (let i = 0; i < 4; i++) {
    digits += String(bytes[i] % 10);
  }
  for (let i = 4; i < 8; i++) {
    letters += LOCAL_RECOVERY_LETTERS[bytes[i] % LOCAL_RECOVERY_LETTERS.length];
  }
  return `${digits}${letters}`;
}

function formatRecoveryCode(code: string): string {
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length === 8) {
    return `${clean.slice(0, 4)} ${clean.slice(4)}`;
  }
  return clean;
}

function normalizeRecoveryCodeInput(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function readLocalRecoveryStore(): LocalRecoveryStore {
  try {
    const raw = localStorage.getItem(LOCAL_RECOVERY_KEY);
    if (!raw) return { accounts: {} };
    const parsed = JSON.parse(raw) as Partial<LocalRecoveryStore>;
    if (!parsed || typeof parsed !== 'object' || !parsed.accounts || typeof parsed.accounts !== 'object') {
      return { accounts: {} };
    }
    return { accounts: parsed.accounts as Record<string, LocalRecoveryRecord> };
  } catch {
    return { accounts: {} };
  }
}

function writeLocalRecoveryStore(store: LocalRecoveryStore): void {
  try {
    localStorage.setItem(LOCAL_RECOVERY_KEY, JSON.stringify(store));
  } catch {
    // ignore storage quota errors
  }
}

function decodeLocalTokenPayload(token: string | null): { uid?: string; umail?: string; email?: string } | null {
  if (!token) return null;
  if (!token.startsWith(LOCAL_UMAIL_TOKEN_PREFIX) && !token.startsWith(LOCAL_RECOVERY_TOKEN_PREFIX)) {
    return null;
  }
  try {
    const raw = token.slice(LOCAL_UMAIL_TOKEN_PREFIX.length);
    const parts = raw.split('.');
    if (!parts[0]) return null;
    const b64 = parts[0].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const json = atob(padded);
    return JSON.parse(json) as { uid?: string; umail?: string; email?: string };
  } catch {
    return null;
  }
}

function makeLocalRecoveryToken(uid: string, email: string): string {
  const payload = btoa(JSON.stringify({ uid, email, exp: Date.now() + LOCAL_RECOVERY_TTL_MS }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  return `${LOCAL_RECOVERY_TOKEN_PREFIX}${payload}.local`;
}

function upsertLocalRecoveryRecord(hints?: AccountHints): LocalRecoveryRecord | null {
  const tokenPayload = decodeLocalTokenPayload(inMemoryRecoveryToken);
  const uid = (hints?.uid || auth.currentUser?.uid || tokenPayload?.uid || '').trim();
  if (!uid) return null;

  const store = readLocalRecoveryStore();
  const existing = store.accounts[uid];
  const now = Date.now();
  const resolvedEmail = (
    hints?.email ||
    auth.currentUser?.email ||
    tokenPayload?.umail ||
    tokenPayload?.email ||
    existing?.email ||
    ''
  )
    .trim()
    .toLowerCase();
  const resolvedDisplayName = (
    hints?.displayName ||
    auth.currentUser?.displayName ||
    existing?.displayName ||
    'ismutfagat Üzvü'
  ).trim();
  const resolvedHandle = (hints?.handle || existing?.handle || '').trim();
  const resolvedAvatar = hints?.avatarUrl ?? existing?.avatarUrl ?? '';
  const candidateJoined =
    hints?.joinedAtMs && hints.joinedAtMs > 0
      ? hints.joinedAtMs
      : existing?.joinedAtMs && existing.joinedAtMs > 0
        ? existing.joinedAtMs
        : now;

  const next: LocalRecoveryRecord = {
    uid,
    email: resolvedEmail,
    displayName: resolvedDisplayName,
    handle: resolvedHandle,
    avatarUrl: resolvedAvatar,
    realName: existing?.realName || '',
    joinedAtMs: existing?.joinedAtMs ? Math.min(existing.joinedAtMs, candidateJoined) : candidateJoined,
    code: existing?.code && /^\d{4}[A-Z]{4}$/.test(existing.code) ? existing.code : generateLocalRecoveryCode(),
    createdAtMs: existing?.createdAtMs || now,
    updatedAtMs: now,
  };

  store.accounts[uid] = next;
  writeLocalRecoveryStore(store);
  return next;
}

function toAccountAboutData(rec: LocalRecoveryRecord): AccountAboutData {
  return {
    uid: rec.uid,
    email: rec.email,
    displayName: rec.displayName,
    handle: rec.handle,
    avatarUrl: rec.avatarUrl,
    realName: rec.realName,
    joinedAtMs: rec.joinedAtMs,
    hasRecoveryCode: true,
    codeDecryptable: true,
    secretConfigured: true,
  };
}

function loginWithLocalRecoveryCode(payload: {
  email?: string;
  code: string;
}):
  | { ok: true; session: RecoverySessionInfo }
  | { ok: false; code?: string; message: string } {
  const normalizedCode = normalizeRecoveryCodeInput(payload.code);
  if (!/^\d{4}[A-Z]{4}$/.test(normalizedCode)) {
    return {
      ok: false,
      code: 'invalid_format',
      message: 'Bərpa kodu 4 rəqəm və 4 hərfdən ibarət olmalıdır (məsələn: 1234 ABCD).',
    };
  }

  const emailFilter = (payload.email || '').trim().toLowerCase();
  const store = readLocalRecoveryStore();
  const matches = Object.values(store.accounts).filter((rec) => {
    if (rec.code !== normalizedCode) return false;
    if (emailFilter && rec.email.toLowerCase() !== emailFilter) return false;
    return true;
  });

  if (matches.length === 0) {
    return {
      ok: false,
      code: 'not_found',
      message: 'Bu bərpa kodu tapılmadı. Kodu və e-poçtu yenidən yoxlayın.',
    };
  }

  if (matches.length > 1 && !emailFilter) {
    return {
      ok: false,
      code: 'email_required',
      message: 'Eyni kodlu hesab tapıldı. Zəhmət olmasa e-poçt ünvanınızı da yazın.',
    };
  }

  const acc = matches[0];
  const expiresAtMs = Date.now() + LOCAL_RECOVERY_TTL_MS;
  const token = makeLocalRecoveryToken(acc.uid, acc.email);
  const accountObj = {
    uid: acc.uid,
    email: acc.email,
    displayName: acc.displayName,
    handle: acc.handle,
    avatarUrl: acc.avatarUrl,
    realName: acc.realName,
    joinedAtMs: acc.joinedAtMs,
  };
  setRecoverySessionToken(token, expiresAtMs, accountObj);
  return {
    ok: true,
    session: {
      token,
      expiresAtMs,
      account: accountObj,
    },
  };
}

export async function fetchAccountAbout(
  hints?: AccountHints
): Promise<{ ok: true; account: AccountAboutData } | { ok: false; message: string }> {
  const token = await getBearerToken(false);
  if (isLocalSessionToken(token)) {
    const rec = upsertLocalRecoveryRecord(hints);
    if (!rec) {
      return { ok: false, message: 'Hesab məlumatlarını görmək üçün daxil olun.' };
    }
    return { ok: true, account: toAccountAboutData(rec) };
  }

  const params = new URLSearchParams();
  if (hints?.displayName) params.set('displayName', hints.displayName);
  if (hints?.handle) params.set('handle', hints.handle);
  const qs = params.toString();

  try {
    const resp = await fetchWithAuthRetry(`/api/auth/account-about${qs ? `?${qs}` : ''}`);
    if (!resp) {
      const rec = upsertLocalRecoveryRecord(hints);
      if (rec) return { ok: true, account: toAccountAboutData(rec) };
      return { ok: false, message: 'Hesab məlumatlarını görmək üçün daxil olun.' };
    }
    if (isBackendUnavailableResponse(resp)) {
      const rec = upsertLocalRecoveryRecord(hints);
      if (rec) return { ok: true, account: toAccountAboutData(rec) };
      return { ok: false, message: 'Hesab məlumatı yüklənmədi.' };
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
    const rec = upsertLocalRecoveryRecord(hints);
    if (rec) return { ok: true, account: toAccountAboutData(rec) };
    return { ok: false, message: 'Hesab məlumatı yüklənmədi.' };
  }
}

export async function updateAccountRealName(
  realName: string,
  hints?: AccountHints
): Promise<{ ok: true; realName: string } | { ok: false; message: string }> {
  const cleanName = realName.trim().slice(0, 60);
  const saveLocal = () => {
    const rec = upsertLocalRecoveryRecord(hints);
    if (!rec) return null;
    const store = readLocalRecoveryStore();
    rec.realName = cleanName;
    rec.updatedAtMs = Date.now();
    store.accounts[rec.uid] = rec;
    writeLocalRecoveryStore(store);
    return rec.realName;
  };

  const token = await getBearerToken(false);
  if (isLocalSessionToken(token)) {
    const saved = saveLocal();
    if (saved === null) return { ok: false, message: 'Əvvəlcə daxil olun.' };
    return { ok: true, realName: saved };
  }

  try {
    const resp = await fetchWithAuthRetry('/api/auth/account-about', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ realName: cleanName }),
    });
    if (!resp) {
      const saved = saveLocal();
      if (saved !== null) return { ok: true, realName: saved };
      return { ok: false, message: 'Əvvəlcə daxil olun.' };
    }
    if (isBackendUnavailableResponse(resp)) {
      const saved = saveLocal();
      if (saved !== null) return { ok: true, realName: saved };
      return { ok: false, message: 'Gerçək ad yadda saxlanılmadı.' };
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
    const saved = saveLocal();
    if (saved !== null) return { ok: true, realName: saved };
    return { ok: false, message: 'Gerçək ad yadda saxlanılmadı.' };
  }
}

export async function revealMyRecoveryCode(
  hints?: AccountHints
): Promise<{ ok: true; recoveryCode: string } | { ok: false; message: string }> {
  const token = await getBearerToken(false);
  if (isLocalSessionToken(token)) {
    const rec = upsertLocalRecoveryRecord(hints);
    if (!rec) {
      return { ok: false, message: 'Bərpa kodunu yalnız hesab sahibi görə bilər.' };
    }
    return { ok: true, recoveryCode: formatRecoveryCode(rec.code) };
  }

  try {
    const resp = await fetchWithAuthRetry('/api/auth/recovery-reveal', {
      method: 'POST',
    });
    if (!resp) {
      const rec = upsertLocalRecoveryRecord(hints);
      if (rec) return { ok: true, recoveryCode: formatRecoveryCode(rec.code) };
      return { ok: false, message: 'Bərpa kodunu yalnız hesab sahibi görə bilər.' };
    }
    if (isBackendUnavailableResponse(resp)) {
      const rec = upsertLocalRecoveryRecord(hints);
      if (rec) return { ok: true, recoveryCode: formatRecoveryCode(rec.code) };
      return { ok: false, message: 'Kod açıla bilmədi.' };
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
    const rec = upsertLocalRecoveryRecord(hints);
    if (rec) return { ok: true, recoveryCode: formatRecoveryCode(rec.code) };
    return { ok: false, message: 'Kod açıla bilmədi.' };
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
    if (isBackendUnavailableResponse(resp)) {
      return loginWithLocalRecoveryCode(payload);
    }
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
    setRecoverySessionToken(data.sessionToken, expiresAtMs, data.account);
    return {
      ok: true,
      session: {
        token: data.sessionToken,
        expiresAtMs,
        account: data.account,
      },
    };
  } catch {
    return loginWithLocalRecoveryCode(payload);
  }
}
