import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request, Response } from 'express';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'recovery_accounts.json');
const FIREBASE_CONFIG_PATH = path.resolve(process.cwd(), 'firebase-applet-config.json');

const RECOVERY_CODE_FORMAT = /^\d{4}[A-Z]{4}$/;
const RECOVERY_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // Omits confusing I and O
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60_000;
const SESSION_TTL_MS = 2 * 60 * 60_000;
const ATTEMPT_WINDOW_MS = 30 * 60_000;

interface RecoveryAccountRecord {
  uid: string;
  email: string; // normalized lowercase
  displayName: string;
  handle: string;
  avatarUrl: string;
  realName: string;
  joinedAtMs: number;
  codeSalt: string;
  codeHash: string;
  codeEnc: string; // ivHex:tagHex:cipherHex (AES-256-GCM)
  createdAtMs: number;
  updatedAtMs: number;
}

interface RecoveryStore {
  accounts: Record<string, RecoveryAccountRecord>;
}

interface AttemptBucket {
  fails: number;
  firstFailMs: number;
  lockedUntilMs: number;
}

export interface VerifiedCaller {
  uid: string;
  email: string;
  displayName: string;
  avatarUrl: string;
  joinedAtMs: number;
  source: 'firebase' | 'recovery';
}

const MASTER_KEY_PATH = path.resolve(DATA_DIR, '.recovery_master');

// Runtime secret derived from process.env.RECOVERY_CODE_SECRET, or a persistent
// server-only random 32-byte key in gitignored .data/ so codes survive restarts.
let cachedStableFallback: Buffer | null = null;

function getEnvSecretActive(): boolean {
  return Boolean(process.env.RECOVERY_CODE_SECRET && process.env.RECOVERY_CODE_SECRET.trim().length > 0);
}

function getStableFallbackKey(): Buffer {
  if (cachedStableFallback) return cachedStableFallback;
  if (MASTER_KEY_PATH.startsWith(DATA_DIR + path.sep)) {
    try {
      if (fs.existsSync(MASTER_KEY_PATH)) {
        const hex = fs.readFileSync(MASTER_KEY_PATH, 'utf8').trim();
        if (/^[0-9a-f]{64}$/i.test(hex)) {
          cachedStableFallback = Buffer.from(hex, 'hex');
          return cachedStableFallback;
        }
      }
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
      }
      const generated = crypto.randomBytes(32);
      fs.writeFileSync(MASTER_KEY_PATH, generated.toString('hex'), { encoding: 'utf8', mode: 0o600 });
      cachedStableFallback = generated;
      return cachedStableFallback;
    } catch {
      // fall through to in-memory key only if filesystem is read-only
    }
  }
  cachedStableFallback = crypto.randomBytes(32);
  return cachedStableFallback;
}

function deriveKey(purpose: string): Buffer {
  const envRaw = process.env.RECOVERY_CODE_SECRET?.trim();
  if (envRaw && envRaw.length > 0) {
    return crypto.createHash('sha256').update(`${envRaw}::${purpose}`).digest();
  }
  return crypto.createHmac('sha256', getStableFallbackKey()).update(purpose).digest();
}

export function getStableSigningKey(purpose: string): Buffer {
  return deriveKey(purpose);
}

type ExtraTokenResolver = (token: string) => VerifiedCaller | null;
const extraTokenResolvers: ExtraTokenResolver[] = [];

export function registerExtraTokenResolver(fn: ExtraTokenResolver): void {
  extraTokenResolvers.push(fn);
}

function getFirebaseApiKey(): string | null {
  try {
    if (!fs.existsSync(FIREBASE_CONFIG_PATH)) return null;
    const raw = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf8')) as { apiKey?: unknown };
    return typeof raw.apiKey === 'string' && raw.apiKey.trim().length > 10 ? raw.apiKey.trim() : null;
  } catch {
    return null;
  }
}

function ensureStorePathSafe(): boolean {
  return STORE_PATH.startsWith(DATA_DIR + path.sep);
}

function readStore(): RecoveryStore {
  if (!ensureStorePathSafe()) return { accounts: {} };
  try {
    if (!fs.existsSync(STORE_PATH)) return { accounts: {} };
    const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as Partial<RecoveryStore>;
    if (parsed && typeof parsed.accounts === 'object' && parsed.accounts) {
      return { accounts: parsed.accounts as Record<string, RecoveryAccountRecord> };
    }
  } catch {
    // ignore corrupt/empty store
  }
  return { accounts: {} };
}

function writeStore(store: RecoveryStore): void {
  if (!ensureStorePathSafe()) {
    throw new Error('Unsafe storage path');
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
  const tmpPath = path.resolve(DATA_DIR, `recovery_accounts.${process.pid}.${Date.now()}.tmp`);
  if (!tmpPath.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Unsafe temp path');
  }
  fs.writeFileSync(tmpPath, JSON.stringify(store), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, STORE_PATH);
}

export function normalizeRecoveryCode(raw: string): string {
  return raw.replace(/[\s\-_]+/g, '').toUpperCase();
}

export function formatRecoveryCode(normalized: string): string {
  if (!RECOVERY_CODE_FORMAT.test(normalized)) return normalized;
  return `${normalized.slice(0, 4)} ${normalized.slice(4, 8)}`;
}

function hashRecoveryCode(normalizedCode: string, saltHex: string): string {
  return crypto.scryptSync(normalizedCode, Buffer.from(saltHex, 'hex'), 32).toString('hex');
}

function verifyRecoveryCodeHash(normalizedCode: string, saltHex: string, storedHashHex: string): boolean {
  try {
    const candidate = crypto.scryptSync(normalizedCode, Buffer.from(saltHex, 'hex'), 32);
    const stored = Buffer.from(storedHashHex, 'hex');
    if (candidate.length !== stored.length) return false;
    return crypto.timingSafeEqual(candidate, stored);
  } catch {
    return false;
  }
}

function encryptRecoveryCode(normalizedCode: string): string {
  const key = deriveKey('aes-gcm-recovery-v1');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(normalizedCode, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptRecoveryCode(encoded: string): string | null {
  try {
    const parts = encoded.split(':');
    if (parts.length !== 3) return null;
    const [ivHex, tagHex, dataHex] = parts;
    const key = deriveKey('aes-gcm-recovery-v1');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]).toString('utf8');
    return RECOVERY_CODE_FORMAT.test(decrypted) ? decrypted : null;
  } catch {
    return null;
  }
}

function generateCandidateCode(): string {
  let digits = '';
  for (let i = 0; i < 4; i++) {
    digits += String(crypto.randomInt(0, 10));
  }
  let letters = '';
  for (let i = 0; i < 4; i++) {
    letters += RECOVERY_LETTERS[crypto.randomInt(0, RECOVERY_LETTERS.length)];
  }
  return `${digits}${letters}`;
}

function generateUniqueRecoveryCode(store: RecoveryStore): string {
  const existing = Object.values(store.accounts);
  for (let attempt = 0; attempt < 50; attempt++) {
    const candidate = generateCandidateCode();
    const collides = existing.some((acc) => verifyRecoveryCodeHash(candidate, acc.codeSalt, acc.codeHash));
    if (!collides) return candidate;
  }
  return generateCandidateCode();
}

function signRecoverySessionToken(uid: string): { token: string; expiresAtMs: number } {
  const expiresAtMs = Date.now() + SESSION_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ uid, exp: expiresAtMs, typ: 'rc' }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', deriveKey('session-hmac-v1')).update(payload).digest('base64url');
  return { token: `qzr.${payload}.${sig}`, expiresAtMs };
}

function verifyRecoverySessionToken(token: string): { uid: string } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || parts[0] !== 'qzr') return null;
    const [, payload, sig] = parts;
    const expected = crypto.createHmac('sha256', deriveKey('session-hmac-v1')).update(payload).digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: unknown;
      exp?: unknown;
      typ?: unknown;
    };
    if (decoded.typ !== 'rc' || typeof decoded.uid !== 'string' || typeof decoded.exp !== 'number') {
      return null;
    }
    if (Date.now() > decoded.exp) return null;
    return { uid: decoded.uid };
  } catch {
    return null;
  }
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedCaller | null> {
  const apiKey = getFirebaseApiKey();
  if (!apiKey) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7_000);
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: controller.signal,
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        displayName?: string;
        photoUrl?: string;
        createdAt?: string;
      }>;
    };
    const u = data.users?.[0];
    if (!u?.localId) return null;
    const createdNum = u.createdAt ? Number(u.createdAt) : NaN;
    return {
      uid: u.localId,
      email: (u.email || '').trim().toLowerCase(),
      displayName: (u.displayName || '').trim().slice(0, 60),
      avatarUrl: (u.photoUrl || '').trim().slice(0, 350_000),
      joinedAtMs: Number.isFinite(createdNum) && createdNum > 0 ? createdNum : Date.now(),
      source: 'firebase',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function resolveAuthenticatedCaller(
  req: Request,
  rawTokenOverride?: string
): Promise<VerifiedCaller | null> {
  let token = '';
  if (rawTokenOverride && rawTokenOverride.trim().length > 0) {
    token = rawTokenOverride.trim();
  } else {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) return null;
    token = header.slice(7).trim();
  }
  if (!token || token.length > 4096) return null;

  if (token.startsWith('qzr.')) {
    const parsed = verifyRecoverySessionToken(token);
    if (!parsed) return null;
    const store = readStore();
    const rec = store.accounts[parsed.uid];
    if (!rec) return null;
    return {
      uid: rec.uid,
      email: rec.email,
      displayName: rec.displayName,
      avatarUrl: rec.avatarUrl,
      joinedAtMs: rec.joinedAtMs,
      source: 'recovery',
    };
  }

  for (const resolver of extraTokenResolvers) {
    const resolved = resolver(token);
    if (resolved) return resolved;
  }

  return verifyFirebaseIdToken(token);
}

export async function verifyAuthenticatedUid(req: Request): Promise<string | null> {
  const caller = await resolveAuthenticatedCaller(req);
  return caller ? caller.uid : null;
}

function ensureAccountRecord(store: RecoveryStore, caller: VerifiedCaller, hints?: { handle?: string; displayName?: string; avatarUrl?: string }): RecoveryAccountRecord {
  const now = Date.now();
  const existing = store.accounts[caller.uid];
  if (existing) {
    let changed = false;
    if (caller.email && existing.email !== caller.email) {
      existing.email = caller.email;
      changed = true;
    }
    if (hints?.displayName && hints.displayName !== existing.displayName) {
      existing.displayName = hints.displayName.slice(0, 60);
      changed = true;
    } else if (!existing.displayName && caller.displayName) {
      existing.displayName = caller.displayName.slice(0, 60);
      changed = true;
    }
    if (hints?.handle && hints.handle !== existing.handle) {
      existing.handle = hints.handle.slice(0, 40);
      changed = true;
    }
    if (typeof hints?.avatarUrl === 'string' && hints.avatarUrl.startsWith('https://') && hints.avatarUrl !== existing.avatarUrl) {
      existing.avatarUrl = hints.avatarUrl.slice(0, 350_000);
      changed = true;
    } else if (!existing.avatarUrl && caller.avatarUrl) {
      existing.avatarUrl = caller.avatarUrl;
      changed = true;
    }
    if (caller.joinedAtMs > 0 && (!existing.joinedAtMs || caller.joinedAtMs < existing.joinedAtMs)) {
      existing.joinedAtMs = caller.joinedAtMs;
      changed = true;
    }
    if (changed) {
      existing.updatedAtMs = now;
      writeStore(store);
    }
    return existing;
  }

  // First time for this account: generate immutable unique 4-digit + 4-letter recovery code
  const newCode = generateUniqueRecoveryCode(store);
  const salt = crypto.randomBytes(16).toString('hex');
  const record: RecoveryAccountRecord = {
    uid: caller.uid,
    email: caller.email,
    displayName: (hints?.displayName || caller.displayName || 'ismutfagat Üzvü').slice(0, 60),
    handle: (hints?.handle || caller.email.split('@')[0] || `user${caller.uid.slice(0, 6)}`).replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 40),
    avatarUrl: (hints?.avatarUrl || caller.avatarUrl || '').slice(0, 350_000),
    realName: '',
    joinedAtMs: caller.joinedAtMs || now,
    codeSalt: salt,
    codeHash: hashRecoveryCode(newCode, salt),
    codeEnc: encryptRecoveryCode(newCode),
    createdAtMs: now,
    updatedAtMs: now,
  };
  store.accounts[caller.uid] = record;
  writeStore(store);
  return record;
}

// Per-IP and per-email failed attempt tracker (5 failed attempts -> 15 min block)
const attemptBuckets = new Map<string, AttemptBucket>();

function getClientIp(req: Request): string {
  return (req.ip || req.socket.remoteAddress || 'unknown').trim().slice(0, 80);
}

function getActiveLockRemainingMs(key: string): number {
  const b = attemptBuckets.get(key);
  if (!b) return 0;
  if (b.lockedUntilMs > Date.now()) {
    return b.lockedUntilMs - Date.now();
  }
  if (Date.now() - b.firstFailMs > ATTEMPT_WINDOW_MS) {
    attemptBuckets.delete(key);
  }
  return 0;
}

function recordFailedAttempt(key: string): { locked: boolean; remainingAttempts: number; lockedUntilMs: number } {
  const now = Date.now();
  const prev = attemptBuckets.get(key);
  if (!prev || now - prev.firstFailMs > ATTEMPT_WINDOW_MS) {
    const next: AttemptBucket = { fails: 1, firstFailMs: now, lockedUntilMs: 0 };
    attemptBuckets.set(key, next);
    return { locked: false, remainingAttempts: MAX_FAILED_ATTEMPTS - 1, lockedUntilMs: 0 };
  }
  const fails = prev.fails + 1;
  const locked = fails >= MAX_FAILED_ATTEMPTS;
  const lockedUntilMs = locked ? now + LOCKOUT_MS : 0;
  attemptBuckets.set(key, { fails, firstFailMs: prev.firstFailMs, lockedUntilMs });
  return {
    locked,
    remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - fails),
    lockedUntilMs,
  };
}

function clearAttempts(keys: string[]): void {
  for (const k of keys) attemptBuckets.delete(k);
}

export async function handleGetAccountAbout(req: Request, res: Response): Promise<void> {
  const caller = await resolveAuthenticatedCaller(req);
  if (!caller) {
    res.status(401).json({
      ok: false,
      code: 'UNAUTHORIZED',
      message: 'Hesab məlumatlarına baxmaq üçün əvvəlcə daxil olun.',
    });
    return;
  }

  const hintDisplayName = typeof req.query.displayName === 'string' ? req.query.displayName.trim() : undefined;
  const hintHandle = typeof req.query.handle === 'string' ? req.query.handle.trim() : undefined;

  const store = readStore();
  const rec = ensureAccountRecord(store, caller, {
    displayName: hintDisplayName,
    handle: hintHandle,
  });

  res.json({
    ok: true,
    account: {
      uid: rec.uid,
      email: rec.email,
      displayName: rec.displayName,
      handle: rec.handle,
      avatarUrl: rec.avatarUrl,
      realName: rec.realName,
      joinedAtMs: rec.joinedAtMs,
      hasRecoveryCode: Boolean(rec.codeHash),
      codeDecryptable: decryptRecoveryCode(rec.codeEnc) !== null,
      secretConfigured: getEnvSecretActive(),
    },
  });
}

export async function handleUpdateAccountAbout(req: Request, res: Response): Promise<void> {
  const caller = await resolveAuthenticatedCaller(req);
  if (!caller) {
    res.status(401).json({
      ok: false,
      code: 'UNAUTHORIZED',
      message: 'Dəyişiklik etmək üçün əvvəlcə daxil olun.',
    });
    return;
  }

  const rawRealName = typeof req.body?.realName === 'string' ? req.body.realName : '';
  const cleanRealName = rawRealName.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);

  const store = readStore();
  const rec = ensureAccountRecord(store, caller);
  rec.realName = cleanRealName;
  rec.updatedAtMs = Date.now();
  writeStore(store);

  res.json({
    ok: true,
    realName: rec.realName,
  });
}

export async function handleRevealRecoveryCode(req: Request, res: Response): Promise<void> {
  const caller = await resolveAuthenticatedCaller(req);
  if (!caller) {
    res.status(401).json({
      ok: false,
      code: 'UNAUTHORIZED',
      message: 'Bərpa kodunu yalnız hesab sahibi görə bilər.',
    });
    return;
  }

  const store = readStore();
  const rec = ensureAccountRecord(store, caller);
  let decrypted = decryptRecoveryCode(rec.codeEnc);
  if (!decrypted) {
    // One-time recovery for accounts created before the persistent server key existed.
    // Once saved with the persistent key (or RECOVERY_CODE_SECRET), the code never changes again.
    const freshCode = generateUniqueRecoveryCode(store);
    const freshSalt = crypto.randomBytes(16).toString('hex');
    rec.codeSalt = freshSalt;
    rec.codeHash = hashRecoveryCode(freshCode, freshSalt);
    rec.codeEnc = encryptRecoveryCode(freshCode);
    rec.updatedAtMs = Date.now();
    writeStore(store);
    decrypted = freshCode;
  }

  res.json({
    ok: true,
    recoveryCode: formatRecoveryCode(decrypted),
  });
}

export async function handleRecoveryCodeLogin(req: Request, res: Response): Promise<void> {
  const ip = getClientIp(req);
  const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const rawCode = typeof req.body?.code === 'string' ? req.body.code : '';
  const normalizedCode = normalizeRecoveryCode(rawCode);

  const ipKey = `ip:${ip}`;
  const emailKey = rawEmail ? `email:${rawEmail}` : '';

  const ipLockMs = getActiveLockRemainingMs(ipKey);
  const emailLockMs = emailKey ? getActiveLockRemainingMs(emailKey) : 0;
  const maxLockMs = Math.max(ipLockMs, emailLockMs);

  if (maxLockMs > 0) {
    const minutesLeft = Math.max(1, Math.ceil(maxLockMs / 60_000));
    res.status(429).json({
      ok: false,
      code: 'LOCKED_OUT',
      lockedUntilMs: Date.now() + maxLockMs,
      remainingSeconds: Math.ceil(maxLockMs / 1000),
      message: `5 səhv cəhdə görə giriş müvəqqəti bloklanıb. ${minutesLeft} dəqiqə sonra yenidən cəhd edin.`,
    });
    return;
  }

  if (!RECOVERY_CODE_FORMAT.test(normalizedCode)) {
    const resIp = recordFailedAttempt(ipKey);
    const resEmail = emailKey ? recordFailedAttempt(emailKey) : null;
    const locked = resIp.locked || Boolean(resEmail?.locked);
    const remaining = resEmail
      ? Math.min(resIp.remainingAttempts, resEmail.remainingAttempts)
      : resIp.remainingAttempts;
    res.status(locked ? 429 : 400).json({
      ok: false,
      code: locked ? 'LOCKED_OUT' : 'INVALID_CODE_FORMAT',
      remainingAttempts: remaining,
      message: locked
        ? '5 səhv cəhdə görə giriş 15 dəqiqəlik bloklandı.'
        : `Kod 4 rəqəm və 4 hərfdən ibarət olmalıdır (məs: 4821 KMRT). Qalan cəhd: ${remaining}.`,
    });
    return;
  }

  const store = readStore();
  const candidates = Object.values(store.accounts).filter((acc) =>
    rawEmail ? acc.email === rawEmail : true
  );

  let matched: RecoveryAccountRecord | null = null;
  for (const acc of candidates) {
    if (verifyRecoveryCodeHash(normalizedCode, acc.codeSalt, acc.codeHash)) {
      matched = acc;
      break;
    }
  }

  if (!matched) {
    const resIp = recordFailedAttempt(ipKey);
    const resEmail = emailKey ? recordFailedAttempt(emailKey) : null;
    const locked = resIp.locked || Boolean(resEmail?.locked);
    const remaining = resEmail
      ? Math.min(resIp.remainingAttempts, resEmail.remainingAttempts)
      : resIp.remainingAttempts;
    res.status(locked ? 429 : 401).json({
      ok: false,
      code: locked ? 'LOCKED_OUT' : 'INVALID_CREDENTIALS',
      remainingAttempts: remaining,
      message: locked
        ? '5 səhv cəhdə görə giriş 15 dəqiqəlik bloklandı.'
        : `Məlumatlar və ya bərpa kodu düzgün deyil. Qalan cəhd: ${remaining}.`,
    });
    return;
  }

  clearAttempts(emailKey ? [ipKey, emailKey] : [ipKey]);
  const { token, expiresAtMs } = signRecoverySessionToken(matched.uid);

  res.json({
    ok: true,
    sessionToken: token,
    expiresAtMs,
    account: {
      uid: matched.uid,
      email: matched.email,
      displayName: matched.displayName,
      handle: matched.handle,
      avatarUrl: matched.avatarUrl,
      realName: matched.realName,
      joinedAtMs: matched.joinedAtMs,
    },
  });
}
