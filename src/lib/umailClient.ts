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
  storageMode?: 'server' | 'local';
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

// ============================================================
// Static-host fallback (e.g. Vercel SPA without Express /api/*)
// Uses salted Web Crypto PBKDF2-SHA256 so Umail stays usable
// immediately whenever the backend /api/umail/* route is absent.
// ============================================================
const LOCAL_STORE_KEY = 'ismutfagat_umail_local_v1';
const LOCAL_TOKEN_PREFIX = 'umlloc.';
const LOCAL_SESSION_TTL_MS = 7 * 24 * 60 * 60_000;

interface LocalUmailAccount {
  uid: string;
  umail: string;
  displayName: string;
  handle: string;
  saltHex: string;
  hashHex: string;
  createdAtMs: number;
}

interface LocalUmailMessage extends UmailMessageItem {
  deletedBySender?: boolean;
  deletedByRecipient?: boolean;
}

interface LocalUmailStore {
  accounts: Record<string, LocalUmailAccount>;
  messages: LocalUmailMessage[];
}

let inMemoryLocalUid: string | null = null;

function readLocalStore(): LocalUmailStore {
  try {
    const raw = localStorage.getItem(LOCAL_STORE_KEY);
    if (!raw) return { accounts: {}, messages: [] };
    const parsed = JSON.parse(raw) as Partial<LocalUmailStore>;
    return {
      accounts: parsed && typeof parsed.accounts === 'object' && parsed.accounts ? parsed.accounts : {},
      messages: Array.isArray(parsed?.messages) ? parsed.messages : [],
    };
  } catch {
    return { accounts: {}, messages: [] };
  }
}

function writeLocalStore(store: LocalUmailStore): void {
  try {
    localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const buf = new ArrayBuffer(Math.floor(hex.length / 2));
  const out = new Uint8Array(buf);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function randomHex(byteCount: number): string {
  const arr = new Uint8Array(byteCount);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return bytesToHex(arr);
}

async function hashLocalPassword(password: string, saltHex: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      enc.encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const derived = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: hexToBytes(saltHex),
        iterations: 50_000,
        hash: 'SHA-256',
      },
      keyMaterial,
      256
    );
    return bytesToHex(new Uint8Array(derived));
  }
  // Minimal fallback when subtle crypto is unavailable in insecure HTTP preview
  let h = 2166136261;
  const combined = `${saltHex}:${password}`;
  for (let i = 0; i < combined.length; i++) {
    h ^= combined.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function makeLocalToken(uid: string): { token: string; expiresAtMs: number } {
  const expiresAtMs = Date.now() + LOCAL_SESSION_TTL_MS;
  inMemoryLocalUid = uid;
  return { token: `${LOCAL_TOKEN_PREFIX}${uid}.${expiresAtMs}`, expiresAtMs };
}

function resolveLocalSessionUid(token: string | null): string | null {
  if (token && token.startsWith(LOCAL_TOKEN_PREFIX)) {
    const rest = token.slice(LOCAL_TOKEN_PREFIX.length);
    const dot = rest.lastIndexOf('.');
    if (dot > 0) {
      const uid = rest.slice(0, dot);
      const exp = Number(rest.slice(dot + 1));
      if (Number.isFinite(exp) && Date.now() < exp) {
        return uid;
      }
    }
  }
  return inMemoryLocalUid;
}

function pushLocalWelcome(store: LocalUmailStore, account: LocalUmailAccount): void {
  store.messages.unshift({
    id: `lum_${randomHex(6)}`,
    fromUmail: 'sistem@umail.com',
    fromName: 'Umail · ismutfagat',
    toUmail: account.umail,
    subject: 'Umail qutunuz hazırdır',
    body:
      `Salam, ${account.displayName}!\n\n` +
      `Sizin Umail ünvanınız aktivdir: ${account.umail}\n` +
      `Bu cihazda qeydiyyat uğurla tamamlandı — məktubları Ayarlar → Umail bölməsindən yaza və oxuya bilərsiniz.`,
    createdAtMs: Date.now(),
    readByRecipient: false,
  });
}

async function localRegisterUmail(payload: {
  umail: string;
  password: string;
  displayName?: string;
}): Promise<{ ok: true; session: RecoverySessionInfo } | { ok: false; message: string }> {
  const local = formatUmailPreview(payload.umail);
  if (local.length < 2) {
    return {
      ok: false,
      message: 'Umail adı ən azı 2 simvol olmalıdır (yalnız hərf, rəqəm, nöqtə və tire).',
    };
  }
  if (local === 'sistem' || local === 'admin' || local === 'support' || local === 'suleymanovuveys') {
    return { ok: false, message: 'Bu Umail adı sistem üçün ayrılıb. Server bağlantısı tələb olunur.' };
  }
  if (payload.password.length < 4 || payload.password.length > 64) {
    return { ok: false, message: 'Şifrə ən azı 4 simvol olmalıdır.' };
  }

  const umail = `${local}@umail.com`;
  const store = readLocalStore();
  if (Object.values(store.accounts).some((a) => a.umail === umail)) {
    return {
      ok: false,
      message: 'Bu Umail ünvanı artıq istifadə olunur. Daxil ol bölməsinə keçin və ya başqa ad seçin.',
    };
  }

  const now = Date.now();
  const uid = `uml_local_${randomHex(8)}`;
  const saltHex = randomHex(16);
  const hashHex = await hashLocalPassword(payload.password, saltHex);
  const displayName = (payload.displayName?.trim().replace(/[<>]/g, '') || local).slice(0, 60);

  const account: LocalUmailAccount = {
    uid,
    umail,
    displayName,
    handle: local,
    saltHex,
    hashHex,
    createdAtMs: now,
  };
  store.accounts[uid] = account;
  pushLocalWelcome(store, account);
  writeLocalStore(store);

  const { token, expiresAtMs } = makeLocalToken(uid);
  const accountObj = {
    uid: account.uid,
    email: account.umail,
    displayName: account.displayName,
    handle: account.handle,
    avatarUrl: '',
    realName: account.displayName,
    joinedAtMs: account.createdAtMs,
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

async function localLoginUmail(payload: {
  umail: string;
  password: string;
}): Promise<{ ok: true; session: RecoverySessionInfo } | { ok: false; message: string }> {
  const local = formatUmailPreview(payload.umail);
  if (local.length < 2 || !payload.password) {
    return { ok: false, message: 'Umail ünvanını və şifrəni yazın.' };
  }
  const umail = `${local}@umail.com`;
  const store = readLocalStore();
  const account = Object.values(store.accounts).find((a) => a.umail === umail);
  if (!account) {
    return { ok: false, message: 'Umail ünvanı və ya şifrə düzgün deyil.' };
  }
  const candidate = await hashLocalPassword(payload.password, account.saltHex);
  if (candidate !== account.hashHex) {
    return { ok: false, message: 'Umail ünvanı və ya şifrə düzgün deyil.' };
  }

  const { token, expiresAtMs } = makeLocalToken(account.uid);
  const accountObj = {
    uid: account.uid,
    email: account.umail,
    displayName: account.displayName,
    handle: account.handle,
    avatarUrl: '',
    realName: account.displayName,
    joinedAtMs: account.createdAtMs,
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

function getLocalAccountForCaller(store: LocalUmailStore, uid: string | null): LocalUmailAccount | null {
  if (!uid) return null;
  return store.accounts[uid] || null;
}

function buildLocalMailbox(uid: string | null): UmailMailboxData | null {
  const store = readLocalStore();
  const acc = getLocalAccountForCaller(store, uid) || Object.values(store.accounts)[0] || null;
  if (!acc) return null;
  const inbox = store.messages
    .filter((m) => m.toUmail === acc.umail && !m.deletedByRecipient)
    .sort((a, b) => b.createdAtMs - a.createdAtMs);
  const sent = store.messages
    .filter((m) => m.fromUmail === acc.umail && !m.deletedBySender)
    .sort((a, b) => b.createdAtMs - a.createdAtMs);
  const directory = Object.values(store.accounts)
    .filter((a) => a.umail !== acc.umail)
    .slice(0, 30)
    .map((a) => ({ umail: a.umail, displayName: a.displayName }));
  return {
    umail: acc.umail,
    displayName: acc.displayName,
    source: 'umail',
    storageMode: 'local',
    unreadCount: inbox.filter((m) => !m.readByRecipient).length,
    inbox,
    sent,
    directory,
  };
}

// Helper: detect when /api/umail/* is missing or returning SPA HTML (e.g. Vercel static build)
function isBackendUnavailableResponse(resp: Response): boolean {
  if (resp.status === 404 || resp.status === 405 || resp.status === 502 || resp.status === 503 || resp.status === 504) {
    return true;
  }
  const ct = resp.headers.get('content-type') || '';
  return !ct.includes('application/json');
}

async function umailAuthFetch(url: string, init: RequestInit = {}): Promise<Response | null> {
  const token = await getBearerToken(false);
  if (!token) return null;
  if (token.startsWith(LOCAL_TOKEN_PREFIX)) return null;
  const resp = await fetch(url, {
    ...init,
    headers: {
      ...(init.headers || {}),
      Authorization: `Bearer ${token}`,
    },
  });
  if (resp.status === 401) {
    const fresh = await getBearerToken(true);
    if (fresh && fresh !== token && !fresh.startsWith(LOCAL_TOKEN_PREFIX)) {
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
    if (isBackendUnavailableResponse(resp)) {
      return localRegisterUmail(payload);
    }
    const data = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      sessionToken?: string;
      expiresAtMs?: number;
      account?: RecoverySessionInfo['account'];
      message?: string;
    } | null;
    if (!data) {
      return localRegisterUmail(payload);
    }
    if (!resp.ok || !data.ok || !data.sessionToken || !data.account) {
      return { ok: false, message: data.message || 'Qeydiyyat alınmadı.' };
    }
    const expiresAtMs = data.expiresAtMs || Date.now() + LOCAL_SESSION_TTL_MS;
    setRecoverySessionToken(data.sessionToken, expiresAtMs, data.account);
    return {
      ok: true,
      session: { token: data.sessionToken, expiresAtMs, account: data.account },
    };
  } catch {
    return localRegisterUmail(payload);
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
    if (isBackendUnavailableResponse(resp)) {
      return localLoginUmail(payload);
    }
    const data = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      sessionToken?: string;
      expiresAtMs?: number;
      account?: RecoverySessionInfo['account'];
      message?: string;
    } | null;
    if (!data) {
      return localLoginUmail(payload);
    }
    if (!resp.ok || !data.ok || !data.sessionToken || !data.account) {
      return { ok: false, message: data.message || 'Giriş alınmadı.' };
    }
    const expiresAtMs = data.expiresAtMs || Date.now() + LOCAL_SESSION_TTL_MS;
    setRecoverySessionToken(data.sessionToken, expiresAtMs, data.account);
    return {
      ok: true,
      session: { token: data.sessionToken, expiresAtMs, account: data.account },
    };
  } catch {
    return localLoginUmail(payload);
  }
}

export async function fetchUmailMailbox(): Promise<
  { ok: true; data: UmailMailboxData } | { ok: false; message: string }
> {
  const token = await getBearerToken(false);
  if (token?.startsWith(LOCAL_TOKEN_PREFIX)) {
    const localData = buildLocalMailbox(resolveLocalSessionUid(token));
    if (localData) return { ok: true, data: localData };
    return { ok: false, message: 'Umail qutusuna baxmaq üçün daxil olun.' };
  }

  try {
    const resp = await umailAuthFetch('/api/umail/me');
    if (!resp) {
      const localData = buildLocalMailbox(inMemoryLocalUid);
      if (localData) return { ok: true, data: localData };
      return { ok: false, message: 'Umail qutusuna baxmaq üçün daxil olun.' };
    }
    if (isBackendUnavailableResponse(resp)) {
      const localData = buildLocalMailbox(inMemoryLocalUid);
      if (localData) return { ok: true, data: localData };
      return { ok: false, message: 'Umail xidməti hazırda lokal rejimdə aktivləşdirilə bilmədi.' };
    }
    const json = (await resp.json().catch(() => null)) as
      | (Partial<UmailMailboxData> & { ok?: boolean; message?: string })
      | null;
    if (!json) {
      const localData = buildLocalMailbox(inMemoryLocalUid);
      if (localData) return { ok: true, data: localData };
      return { ok: false, message: 'Umail yüklənmədi.' };
    }
    if (!resp.ok || !json.ok || !json.umail) {
      return { ok: false, message: json.message || 'Umail yüklənmədi.' };
    }
    return {
      ok: true,
      data: {
        umail: json.umail,
        displayName: json.displayName || '',
        source: json.source === 'umail' ? 'umail' : 'linked',
        storageMode: 'server',
        unreadCount: Number(json.unreadCount || 0),
        inbox: Array.isArray(json.inbox) ? json.inbox : [],
        sent: Array.isArray(json.sent) ? json.sent : [],
        directory: Array.isArray(json.directory) ? json.directory : [],
      },
    };
  } catch {
    const localData = buildLocalMailbox(inMemoryLocalUid);
    if (localData) return { ok: true, data: localData };
    return { ok: false, message: 'Umail qutusuna qoşulmaq alınmadı.' };
  }
}

export async function claimUmailAddress(
  umail: string
): Promise<{ ok: true; umail: string } | { ok: false; message: string }> {
  const local = formatUmailPreview(umail);
  const runLocal = (): { ok: true; umail: string } | { ok: false; message: string } => {
    if (local.length < 2) return { ok: false, message: 'Umail adı ən azı 2 simvol olmalıdır.' };
    if (local === 'sistem' || local === 'admin' || local === 'support' || local === 'suleymanovuveys') {
      return { ok: false, message: 'Bu ad sistem üçün ayrılıb.' };
    }
    const store = readLocalStore();
    const acc = getLocalAccountForCaller(store, inMemoryLocalUid) || Object.values(store.accounts)[0];
    if (!acc) return { ok: false, message: 'Əvvəlcə daxil olun.' };
    const target = `${local}@umail.com`;
    const conflict = Object.values(store.accounts).find((a) => a.umail === target && a.uid !== acc.uid);
    if (conflict) return { ok: false, message: 'Bu Umail ünvanı artıq başqasına məxsusdur.' };
    const old = acc.umail;
    acc.umail = target;
    acc.handle = local;
    for (const m of store.messages) {
      if (m.toUmail === old) m.toUmail = target;
      if (m.fromUmail === old) m.fromUmail = target;
    }
    writeLocalStore(store);
    return { ok: true, umail: target };
  };

  const token = await getBearerToken(false);
  if (token?.startsWith(LOCAL_TOKEN_PREFIX)) return runLocal();

  try {
    const resp = await umailAuthFetch('/api/umail/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ umail }),
    });
    if (!resp || isBackendUnavailableResponse(resp)) return runLocal();
    const json = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      umail?: string;
      message?: string;
    } | null;
    if (!json) return runLocal();
    if (!resp.ok || !json.ok || !json.umail) {
      return { ok: false, message: json.message || 'Ünvan dəyişdirilmədi.' };
    }
    return { ok: true, umail: json.umail };
  } catch {
    return runLocal();
  }
}

export async function sendUmailMessage(payload: {
  to: string;
  subject: string;
  body: string;
}): Promise<{ ok: true; deliveredToRegistered: boolean; message: UmailMessageItem } | { ok: false; message: string }> {
  const runLocal = ():
    | { ok: true; deliveredToRegistered: boolean; message: UmailMessageItem }
    | { ok: false; message: string } => {
    const toLocal = formatUmailPreview(payload.to);
    if (toLocal.length < 2) {
      return { ok: false, message: 'Düzgün @umail.com alıcı ünvanı yazın.' };
    }
    if (!payload.body.trim()) {
      return { ok: false, message: 'Məktub mətni boş ola bilməz.' };
    }
    const store = readLocalStore();
    const sender = getLocalAccountForCaller(store, inMemoryLocalUid) || Object.values(store.accounts)[0];
    if (!sender) return { ok: false, message: 'Əvvəlcə daxil olun.' };
    const toUmail = `${toLocal}@umail.com`;
    const recipient = Object.values(store.accounts).find((a) => a.umail === toUmail);
    const msg: LocalUmailMessage = {
      id: `lum_${randomHex(6)}`,
      fromUmail: sender.umail,
      fromName: sender.displayName,
      toUmail,
      subject: payload.subject.trim() || '(Mövzusuz)',
      body: payload.body.trim().slice(0, 4000),
      createdAtMs: Date.now(),
      readByRecipient: false,
    };
    store.messages.unshift(msg);
    writeLocalStore(store);
    return { ok: true, deliveredToRegistered: Boolean(recipient), message: msg };
  };

  const token = await getBearerToken(false);
  if (token?.startsWith(LOCAL_TOKEN_PREFIX)) return runLocal();

  try {
    const resp = await umailAuthFetch('/api/umail/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!resp || isBackendUnavailableResponse(resp)) return runLocal();
    const json = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      deliveredToRegistered?: boolean;
      message?: UmailMessageItem | string;
    } | null;
    if (!json) return runLocal();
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
    return runLocal();
  }
}

export async function markUmailRead(id: string): Promise<void> {
  if (id.startsWith('lum_')) {
    const store = readLocalStore();
    const msg = store.messages.find((m) => m.id === id);
    if (msg && !msg.readByRecipient) {
      msg.readByRecipient = true;
      writeLocalStore(store);
    }
    return;
  }
  await umailAuthFetch(`/api/umail/messages/${encodeURIComponent(id)}/read`, {
    method: 'PATCH',
  }).catch(() => {});
}

export async function deleteUmailMessage(id: string): Promise<boolean> {
  if (id.startsWith('lum_')) {
    const store = readLocalStore();
    const acc = getLocalAccountForCaller(store, inMemoryLocalUid) || Object.values(store.accounts)[0];
    const msg = store.messages.find((m) => m.id === id);
    if (!msg || !acc) return false;
    if (msg.toUmail === acc.umail) msg.deletedByRecipient = true;
    if (msg.fromUmail === acc.umail) msg.deletedBySender = true;
    if (msg.deletedByRecipient && msg.deletedBySender) {
      store.messages = store.messages.filter((m) => m.id !== id);
    }
    writeLocalStore(store);
    return true;
  }
  try {
    const resp = await umailAuthFetch(`/api/umail/messages/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return Boolean(resp?.ok);
  } catch {
    return false;
  }
}

export async function changeUmailPassword(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const newPassword = payload.newPassword || '';
  if (newPassword.length < 4 || newPassword.length > 64) {
    return { ok: false, message: 'Yeni şifrə 4–64 simvol arasında olmalıdır.' };
  }

  const runLocal = async (): Promise<{ ok: true; message: string } | { ok: false; message: string }> => {
    const store = readLocalStore();
    const acc = getLocalAccountForCaller(store, inMemoryLocalUid) || Object.values(store.accounts)[0];
    if (!acc) return { ok: false, message: 'Əvvəlcə Umail hesabınıza daxil olun.' };
    if (acc.hashHex) {
      const check = await hashLocalPassword(payload.currentPassword || '', acc.saltHex);
      if (check !== acc.hashHex) {
        return { ok: false, message: 'Cari şifrə düzgün deyil.' };
      }
    }
    const nextSalt = randomHex(16);
    acc.saltHex = nextSalt;
    acc.hashHex = await hashLocalPassword(newPassword, nextSalt);
    writeLocalStore(store);
    return { ok: true, message: 'Şifrə uğurla yeniləndi.' };
  };

  const token = await getBearerToken(false);
  if (token?.startsWith(LOCAL_TOKEN_PREFIX)) return runLocal();

  try {
    const resp = await umailAuthFetch('/api/umail/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!resp || isBackendUnavailableResponse(resp)) return runLocal();
    const json = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      message?: string;
    } | null;
    if (!json) return runLocal();
    if (!resp.ok || !json.ok) {
      return { ok: false, message: json.message || 'Şifrə dəyişdirilə bilmədi.' };
    }
    return { ok: true, message: json.message || 'Şifrə uğurla yeniləndi.' };
  } catch {
    return runLocal();
  }
}

export interface AdminUmailAccount {
  uid: string;
  umail: string;
  displayName: string;
  handle: string;
  source: 'umail' | 'linked';
  isAdmin: boolean;
  createdAtMs: number;
}

export interface AdminOverviewData {
  adminUmail: string;
  accountsCount: number;
  messagesCount: number;
  accounts: AdminUmailAccount[];
}

export async function fetchAdminOverview(): Promise<
  { ok: true; data: AdminOverviewData } | { ok: false; message: string }
> {
  try {
    const resp = await umailAuthFetch('/api/admin/overview');
    if (!resp || isBackendUnavailableResponse(resp)) {
      return { ok: false, message: 'Server bağlantısı tapılmadı.' };
    }
    const json = (await resp.json().catch(() => null)) as
      | (Partial<AdminOverviewData> & { ok?: boolean; message?: string })
      | null;
    if (!resp.ok || !json?.ok) {
      return { ok: false, message: json?.message || 'Admin məlumatları yüklənmədi.' };
    }
    return {
      ok: true,
      data: {
        adminUmail: json.adminUmail || 'suleymanovuveys@umail.com',
        accountsCount: Number(json.accountsCount || 0),
        messagesCount: Number(json.messagesCount || 0),
        accounts: Array.isArray(json.accounts) ? json.accounts : [],
      },
    };
  } catch {
    return { ok: false, message: 'Serverlə əlaqə yaradıla bilmədi.' };
  }
}

export async function deleteAdminUmailAccount(
  uid: string
): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const resp = await umailAuthFetch(`/api/admin/accounts/${encodeURIComponent(uid)}`, {
      method: 'DELETE',
    });
    if (!resp || isBackendUnavailableResponse(resp)) {
      return { ok: false, message: 'Server bağlantısı tapılmadı.' };
    }
    const json = (await resp.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
    if (!resp.ok || !json?.ok) {
      return { ok: false, message: json?.message || 'Hesab silinə bilmədi.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, message: 'Serverlə əlaqə yaradıla bilmədi.' };
  }
}

export async function sendAdminUmailWarning(payload: {
  toUmail?: string;
  broadcast?: boolean;
  subject?: string;
  message: string;
}): Promise<{ ok: true; deliveredCount: number } | { ok: false; message: string }> {
  try {
    const resp = await umailAuthFetch('/api/admin/warn', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!resp || isBackendUnavailableResponse(resp)) {
      return { ok: false, message: 'Server bağlantısı tapılmadı.' };
    }
    const json = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      deliveredCount?: number;
      message?: string;
    } | null;
    if (!resp.ok || !json?.ok) {
      return { ok: false, message: json?.message || 'Xəbərdarlıq göndərilmədi.' };
    }
    return { ok: true, deliveredCount: Number(json.deliveredCount || 0) };
  } catch {
    return { ok: false, message: 'Serverlə əlaqə yaradıla bilmədi.' };
  }
}

