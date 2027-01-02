import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import {
  getStableSigningKey,
  resolveAuthenticatedCaller,
  type VerifiedCaller,
} from './server-recovery.js';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'umail_store.json');
const UMAIL_DOMAIN = 'umail.com';
const SESSION_TTL_MS = 7 * 24 * 60 * 60_000;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 10 * 60_000;
const ATTEMPT_WINDOW_MS = 20 * 60_000;
const ADMIN_UMAIL_LOCAL = 'suleymanovuveys';
const ADMIN_UMAIL_ADDRESS = `${ADMIN_UMAIL_LOCAL}@${UMAIL_DOMAIN}`;

function isSystemReservedLocal(local: string): boolean {
  return local === 'sistem' || local === 'admin' || local === 'support';
}

function getConfiguredAdminUmailPassword(): string {
  const val = process.env.ADMIN_UMAIL_PASSWORD;
  return typeof val === 'string' && val.trim().length > 0 ? val : '';
}

function verifySecretEquals(candidate: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(candidate, 'utf8').digest();
  const b = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

export interface UmailAccount {
  uid: string;
  umail: string; // normalized lowercase e.g. uveys@umail.com
  displayName: string;
  handle: string;
  avatarUrl: string;
  passwordSalt: string; // empty for linked Google/Firebase users
  passwordHash: string; // empty for linked Google/Firebase users
  source: 'umail' | 'linked';
  passwordChangedAtMs?: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UmailMessage {
  id: string;
  fromUid: string;
  fromUmail: string;
  fromName: string;
  toUid: string;
  toUmail: string;
  subject: string;
  body: string;
  createdAtMs: number;
  readByRecipient: boolean;
  deletedBySender: boolean;
  deletedByRecipient: boolean;
}

interface UmailStore {
  accounts: Record<string, UmailAccount>;
  messages: UmailMessage[];
}

interface AttemptBucket {
  fails: number;
  firstFailMs: number;
  lockedUntilMs: number;
}

const attemptBuckets = new Map<string, AttemptBucket>();

function ensureStorePathSafe(): boolean {
  return STORE_PATH.startsWith(DATA_DIR + path.sep);
}

function readStore(): UmailStore {
  if (!ensureStorePathSafe()) return { accounts: {}, messages: [] };
  try {
    if (!fs.existsSync(STORE_PATH)) return { accounts: {}, messages: [] };
    const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as Partial<UmailStore>;
    return {
      accounts: parsed && typeof parsed.accounts === 'object' && parsed.accounts ? parsed.accounts : {},
      messages: Array.isArray(parsed?.messages) ? parsed.messages : [],
    };
  } catch {
    return { accounts: {}, messages: [] };
  }
}

function writeStore(store: UmailStore): void {
  if (!ensureStorePathSafe()) {
    throw new Error('Unsafe storage path');
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
  const tmpPath = path.resolve(DATA_DIR, `umail_store.${process.pid}.${Date.now()}.tmp`);
  if (!tmpPath.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Unsafe temp path');
  }
  fs.writeFileSync(tmpPath, JSON.stringify(store), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, STORE_PATH);
}

export function normalizeUmailLocal(raw: string): string {
  let clean = raw.trim().toLowerCase();
  if (clean.endsWith(`@${UMAIL_DOMAIN}`)) {
    clean = clean.slice(0, -(UMAIL_DOMAIN.length + 1));
  } else if (clean.includes('@')) {
    return '';
  }
  clean = clean.replace(/[^a-z0-9._-]/g, '').replace(/^[._-]+|[._-]+$/g, '');
  return clean.slice(0, 32);
}

export function normalizeUmailAddress(raw: string): string {
  const local = normalizeUmailLocal(raw);
  if (!local || local.length < 2) return '';
  return `${local}@${UMAIL_DOMAIN}`;
}

function hashPassword(password: string, saltHex: string): string {
  return crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 32).toString('hex');
}

function verifyPasswordHash(password: string, saltHex: string, storedHashHex: string): boolean {
  if (!saltHex || !storedHashHex) return false;
  try {
    const candidate = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 32);
    const stored = Buffer.from(storedHashHex, 'hex');
    if (candidate.length !== stored.length) return false;
    return crypto.timingSafeEqual(candidate, stored);
  } catch {
    return false;
  }
}

function signUmailSessionToken(uid: string): { token: string; expiresAtMs: number } {
  const expiresAtMs = Date.now() + SESSION_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ uid, exp: expiresAtMs, typ: 'uml' }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getStableSigningKey('umail-session-v1')).update(payload).digest('base64url');
  return { token: `uml.${payload}.${sig}`, expiresAtMs };
}

export function resolveUmailCallerFromToken(token: string): VerifiedCaller | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || parts[0] !== 'uml') return null;
    const [, payload, sig] = parts;
    const expected = crypto.createHmac('sha256', getStableSigningKey('umail-session-v1')).update(payload).digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: unknown;
      exp?: unknown;
      typ?: unknown;
    };
    if (decoded.typ !== 'uml' || typeof decoded.uid !== 'string' || typeof decoded.exp !== 'number') {
      return null;
    }
    if (Date.now() > decoded.exp) return null;
    const store = readStore();
    const acc = store.accounts[decoded.uid];
    if (!acc) return null;
    return {
      uid: acc.uid,
      email: acc.umail,
      displayName: acc.displayName,
      avatarUrl: acc.avatarUrl,
      joinedAtMs: acc.createdAtMs,
      source: 'recovery',
    };
  } catch {
    return null;
  }
}

function getClientIp(req: Request): string {
  return (req.ip || req.socket.remoteAddress || 'unknown').trim().slice(0, 80);
}

function getLockRemainingMs(key: string): number {
  const b = attemptBuckets.get(key);
  if (!b) return 0;
  if (b.lockedUntilMs > Date.now()) return b.lockedUntilMs - Date.now();
  if (Date.now() - b.firstFailMs > ATTEMPT_WINDOW_MS) {
    attemptBuckets.delete(key);
  }
  return 0;
}

function recordFail(key: string): boolean {
  const now = Date.now();
  const prev = attemptBuckets.get(key);
  if (!prev || now - prev.firstFailMs > ATTEMPT_WINDOW_MS) {
    attemptBuckets.set(key, { fails: 1, firstFailMs: now, lockedUntilMs: 0 });
    return false;
  }
  const fails = prev.fails + 1;
  const locked = fails >= MAX_FAILED_ATTEMPTS;
  attemptBuckets.set(key, {
    fails,
    firstFailMs: prev.firstFailMs,
    lockedUntilMs: locked ? now + LOCKOUT_MS : 0,
  });
  return locked;
}

function clearFails(keys: string[]): void {
  for (const k of keys) attemptBuckets.delete(k);
}

function findAccountByUmail(store: UmailStore, umail: string): UmailAccount | null {
  const target = umail.trim().toLowerCase();
  return Object.values(store.accounts).find((a) => a.umail === target) || null;
}

function pushWelcomeMessage(store: UmailStore, account: UmailAccount): void {
  store.messages.unshift({
    id: `um_${crypto.randomBytes(10).toString('hex')}`,
    fromUid: 'system',
    fromUmail: `sistem@${UMAIL_DOMAIN}`,
    fromName: 'Umail · ismutfagat',
    toUid: account.uid,
    toUmail: account.umail,
    subject: 'Umail qutunuz hazırdır',
    body:
      `Salam, ${account.displayName}!\n\n` +
      `Sizin şəxsi Umail ünvanınız aktivdir: ${account.umail}\n` +
      `Digər istifadəçilər bu ünvana məktub yaza bilər və siz Ayarlar → Umail bölməsindən bütün gələn məktubları oxuyub cavablaya bilərsiniz.`,
    createdAtMs: Date.now(),
    readByRecipient: false,
    deletedBySender: false,
    deletedByRecipient: false,
  });
}

function ensureCallerUmailAccount(store: UmailStore, caller: VerifiedCaller): UmailAccount {
  const existing = store.accounts[caller.uid];
  if (existing) return existing;

  // Derive a clean unique @umail.com address for Google / Firebase users
  const rawBase =
    (caller.email && caller.email.endsWith(`@${UMAIL_DOMAIN}`)
      ? caller.email
      : caller.email?.split('@')[0]) ||
    caller.displayName ||
    `user${caller.uid.slice(0, 6)}`;
  let baseLocal = normalizeUmailLocal(rawBase) || `user${caller.uid.slice(0, 6)}`;
  if (baseLocal.length < 2 || isSystemReservedLocal(baseLocal) || baseLocal === ADMIN_UMAIL_LOCAL) {
    baseLocal = `u${caller.uid.slice(0, 5).toLowerCase()}`;
  }

  let candidate = `${baseLocal}@${UMAIL_DOMAIN}`;
  let suffix = 1;
  while ((findAccountByUmail(store, candidate) || candidate === ADMIN_UMAIL_ADDRESS) && suffix < 100) {
    candidate = `${baseLocal.slice(0, 26)}${suffix}@${UMAIL_DOMAIN}`;
    suffix += 1;
  }

  const now = Date.now();
  const acc: UmailAccount = {
    uid: caller.uid,
    umail: candidate,
    displayName: (caller.displayName || baseLocal).slice(0, 60),
    handle: baseLocal.slice(0, 32),
    avatarUrl: (caller.avatarUrl || '').slice(0, 350_000),
    passwordSalt: '',
    passwordHash: '',
    source: 'linked',
    createdAtMs: now,
    updatedAtMs: now,
  };
  store.accounts[caller.uid] = acc;
  pushWelcomeMessage(store, acc);
  writeStore(store);
  return acc;
}

function sanitizeMessageView(m: UmailMessage) {
  return {
    id: m.id,
    fromUmail: m.fromUmail,
    fromName: m.fromName,
    toUmail: m.toUmail,
    subject: m.subject,
    body: m.body,
    createdAtMs: m.createdAtMs,
    readByRecipient: m.readByRecipient,
  };
}

export async function handleUmailRegister(req: Request, res: Response): Promise<void> {
  const body = (req.body || {}) as {
    umail?: unknown;
    password?: unknown;
    displayName?: unknown;
  };
  const rawUmail = typeof body.umail === 'string' ? body.umail : '';
  const local = normalizeUmailLocal(rawUmail);
  const umail = local.length >= 2 ? `${local}@${UMAIL_DOMAIN}` : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const rawName = typeof body.displayName === 'string' ? body.displayName.trim() : '';

  if (!umail) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_UMAIL',
      message: 'Umail adı ən azı 2 simvol olmalıdır (yalnız hərf, rəqəm, nöqtə və tire).',
    });
    return;
  }
  if (isSystemReservedLocal(local)) {
    res.status(400).json({
      ok: false,
      code: 'RESERVED_UMAIL',
      message: 'Bu Umail adı sistem üçün ayrılıb. Başqa ad seçin.',
    });
    return;
  }
  if (password.length < 4 || password.length > 64) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_PASSWORD',
      message: 'Şifrə ən azı 4 simvol olmalıdır.',
    });
    return;
  }
  if (local === ADMIN_UMAIL_LOCAL) {
    const envAdminPw = getConfiguredAdminUmailPassword();
    if (envAdminPw && !verifySecretEquals(password, envAdminPw)) {
      res.status(403).json({
        ok: false,
        code: 'ADMIN_PASSWORD_MISMATCH',
        message: 'Bu admin Umail ünvanı üçün şifrə düzgün deyil.',
      });
      return;
    }
  }

  const store = readStore();
  if (findAccountByUmail(store, umail)) {
    res.status(409).json({
      ok: false,
      code: 'UMAIL_TAKEN',
      message: 'Bu Umail ünvanı artıq istifadə olunur. Daxil ol bölməsinə keçin və ya başqa ad seçin.',
    });
    return;
  }

  const now = Date.now();
  const uid = `uml_${crypto.randomBytes(10).toString('hex')}`;
  const salt = crypto.randomBytes(16).toString('hex');
  const displayName = (rawName.replace(/[<>]/g, '') || local).slice(0, 60);

  const account: UmailAccount = {
    uid,
    umail,
    displayName,
    handle: local.slice(0, 32),
    avatarUrl: '',
    passwordSalt: salt,
    passwordHash: hashPassword(password, salt),
    source: 'umail',
    createdAtMs: now,
    updatedAtMs: now,
  };

  store.accounts[uid] = account;
  pushWelcomeMessage(store, account);
  writeStore(store);

  const { token, expiresAtMs } = signUmailSessionToken(uid);
  res.status(201).json({
    ok: true,
    sessionToken: token,
    expiresAtMs,
    account: {
      uid: account.uid,
      email: account.umail,
      displayName: account.displayName,
      handle: account.handle,
      avatarUrl: account.avatarUrl,
      realName: account.displayName,
      joinedAtMs: account.createdAtMs,
    },
  });
}

export async function handleUmailLogin(req: Request, res: Response): Promise<void> {
  const ip = getClientIp(req);
  const body = (req.body || {}) as { umail?: unknown; password?: unknown };
  const rawUmail = typeof body.umail === 'string' ? body.umail : '';
  const umail = normalizeUmailAddress(rawUmail);
  const password = typeof body.password === 'string' ? body.password : '';

  const ipKey = `uml-ip:${ip}`;
  const mailKey = umail ? `uml-mail:${umail}` : '';
  const lockMs = Math.max(getLockRemainingMs(ipKey), mailKey ? getLockRemainingMs(mailKey) : 0);
  if (lockMs > 0) {
    res.status(429).json({
      ok: false,
      code: 'LOCKED_OUT',
      message: `Çox səhv cəhd edildi. ${Math.max(1, Math.ceil(lockMs / 60_000))} dəqiqə sonra yenidən cəhd edin.`,
    });
    return;
  }

  if (!umail || !password) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Umail ünvanını və şifrəni yazın.',
    });
    return;
  }

  const store = readStore();
  let account = findAccountByUmail(store, umail);

  if (umail === ADMIN_UMAIL_ADDRESS) {
    const envAdminPw = getConfiguredAdminUmailPassword();
    const hasCustomChangedHash = Boolean(account?.passwordHash && account?.passwordChangedAtMs);
    if (envAdminPw && !hasCustomChangedHash) {
      if (!verifySecretEquals(password, envAdminPw)) {
        const locked = recordFail(ipKey) || (mailKey ? recordFail(mailKey) : false);
        res.status(locked ? 429 : 401).json({
          ok: false,
          code: locked ? 'LOCKED_OUT' : 'INVALID_CREDENTIALS',
          message: locked
            ? '5 səhv cəhdə görə giriş 10 dəqiqəlik bloklandı.'
            : 'Umail ünvanı və ya şifrə düzgün deyil.',
        });
        return;
      }
      if (!account) {
        const now = Date.now();
        const uid = `uml_admin_${crypto.randomBytes(8).toString('hex')}`;
        const salt = crypto.randomBytes(16).toString('hex');
        account = {
          uid,
          umail: ADMIN_UMAIL_ADDRESS,
          displayName: 'Admin',
          handle: ADMIN_UMAIL_LOCAL,
          avatarUrl: '',
          passwordSalt: salt,
          passwordHash: hashPassword(envAdminPw, salt),
          source: 'umail',
          createdAtMs: now,
          updatedAtMs: now,
        };
        store.accounts[uid] = account;
        pushWelcomeMessage(store, account);
        writeStore(store);
      }
      clearFails(mailKey ? [ipKey, mailKey] : [ipKey]);
      const { token, expiresAtMs } = signUmailSessionToken(account.uid);
      res.json({
        ok: true,
        sessionToken: token,
        expiresAtMs,
        account: {
          uid: account.uid,
          email: account.umail,
          displayName: account.displayName,
          handle: account.handle,
          avatarUrl: account.avatarUrl,
          realName: account.displayName,
          joinedAtMs: account.createdAtMs,
        },
      });
      return;
    }
  }

  if (!account || !account.passwordHash || !verifyPasswordHash(password, account.passwordSalt, account.passwordHash)) {
    const locked = recordFail(ipKey) || (mailKey ? recordFail(mailKey) : false);
    res.status(locked ? 429 : 401).json({
      ok: false,
      code: locked ? 'LOCKED_OUT' : 'INVALID_CREDENTIALS',
      message: locked
        ? '5 səhv cəhdə görə giriş 10 dəqiqəlik bloklandı.'
        : 'Umail ünvanı və ya şifrə düzgün deyil.',
    });
    return;
  }

  clearFails(mailKey ? [ipKey, mailKey] : [ipKey]);
  const { token, expiresAtMs } = signUmailSessionToken(account.uid);
  res.json({
    ok: true,
    sessionToken: token,
    expiresAtMs,
    account: {
      uid: account.uid,
      email: account.umail,
      displayName: account.displayName,
      handle: account.handle,
      avatarUrl: account.avatarUrl,
      realName: account.displayName,
      joinedAtMs: account.createdAtMs,
    },
  });
}

export async function handleUmailGetMailbox(req: Request, res: Response): Promise<void> {
  const caller = await resolveAuthenticatedCaller(req);
  if (!caller) {
    res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Umail qutusuna baxmaq üçün daxil olun.' });
    return;
  }
  const store = readStore();
  const account = ensureCallerUmailAccount(store, caller);

  const inbox = store.messages
    .filter((m) => m.toUmail === account.umail && !m.deletedByRecipient)
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, 100)
    .map(sanitizeMessageView);

  const sent = store.messages
    .filter((m) => m.fromUmail === account.umail && !m.deletedBySender)
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, 100)
    .map(sanitizeMessageView);

  const unreadCount = inbox.filter((m) => !m.readByRecipient).length;
  const directory = Object.values(store.accounts)
    .filter((a) => a.umail !== account.umail)
    .slice(0, 30)
    .map((a) => ({ umail: a.umail, displayName: a.displayName }));

  res.json({
    ok: true,
    umail: account.umail,
    displayName: account.displayName,
    source: account.source,
    unreadCount,
    inbox,
    sent,
    directory,
  });
}

export async function handleUmailClaimAddress(req: Request, res: Response): Promise<void> {
  const caller = await resolveAuthenticatedCaller(req);
  if (!caller) {
    res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Əvvəlcə daxil olun.' });
    return;
  }
  const raw = typeof req.body?.umail === 'string' ? req.body.umail : '';
  const local = normalizeUmailLocal(raw);
  if (!local || local.length < 2) {
    res.status(400).json({ ok: false, code: 'INVALID_UMAIL', message: 'Umail adı ən azı 2 simvol olmalıdır.' });
    return;
  }
  if (isSystemReservedLocal(local) || local === ADMIN_UMAIL_LOCAL) {
    res.status(403).json({ ok: false, code: 'RESERVED_UMAIL', message: 'Bu ad sistem üçün ayrılıb.' });
    return;
  }
  const target = `${local}@${UMAIL_DOMAIN}`;
  const store = readStore();
  const account = ensureCallerUmailAccount(store, caller);
  const conflict = findAccountByUmail(store, target);
  if (conflict && conflict.uid !== account.uid) {
    res.status(409).json({ ok: false, code: 'UMAIL_TAKEN', message: 'Bu Umail ünvanı artıq başqasına məxsusdur.' });
    return;
  }
  const oldUmail = account.umail;
  account.umail = target;
  account.handle = local;
  account.updatedAtMs = Date.now();
  // Keep existing messages linked to this user's new address
  for (const m of store.messages) {
    if (m.toUid === account.uid || m.toUmail === oldUmail) m.toUmail = target;
    if (m.fromUid === account.uid || m.fromUmail === oldUmail) m.fromUmail = target;
  }
  writeStore(store);
  res.json({ ok: true, umail: account.umail });
}

export async function handleUmailSend(req: Request, res: Response): Promise<void> {
  const caller = await resolveAuthenticatedCaller(req);
  if (!caller) {
    res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Məktub göndərmək üçün daxil olun.' });
    return;
  }
  const body = (req.body || {}) as {
    to?: unknown;
    subject?: unknown;
    body?: unknown;
  };
  const toUmail = typeof body.to === 'string' ? normalizeUmailAddress(body.to) : '';
  const subject = typeof body.subject === 'string' ? body.subject.trim().slice(0, 120) : '';
  const textBody = typeof body.body === 'string' ? body.body.trim().slice(0, 4000) : '';

  if (!toUmail) {
    res.status(400).json({ ok: false, code: 'INVALID_RECIPIENT', message: 'Düzgün @umail.com alıcı ünvanı yazın.' });
    return;
  }
  if (!textBody) {
    res.status(400).json({ ok: false, code: 'EMPTY_BODY', message: 'Məktub mətni boş ola bilməz.' });
    return;
  }

  const store = readStore();
  const sender = ensureCallerUmailAccount(store, caller);
  const recipient = findAccountByUmail(store, toUmail);

  const msg: UmailMessage = {
    id: `um_${crypto.randomBytes(10).toString('hex')}`,
    fromUid: sender.uid,
    fromUmail: sender.umail,
    fromName: sender.displayName,
    toUid: recipient ? recipient.uid : '',
    toUmail,
    subject: subject || '(Mövzusuz)',
    body: textBody,
    createdAtMs: Date.now(),
    readByRecipient: false,
    deletedBySender: false,
    deletedByRecipient: false,
  };

  store.messages.unshift(msg);
  if (store.messages.length > 2000) {
    store.messages = store.messages.slice(0, 2000);
  }
  writeStore(store);

  res.status(201).json({
    ok: true,
    deliveredToRegistered: Boolean(recipient),
    message: sanitizeMessageView(msg),
  });
}

export async function handleUmailMarkRead(req: Request, res: Response): Promise<void> {
  const caller = await resolveAuthenticatedCaller(req);
  if (!caller) {
    res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Əvvəlcə daxil olun.' });
    return;
  }
  const id = typeof req.params.id === 'string' ? req.params.id : '';
  const store = readStore();
  const account = ensureCallerUmailAccount(store, caller);
  const msg = store.messages.find((m) => m.id === id);
  if (!msg || msg.toUmail !== account.umail) {
    res.status(404).json({ ok: false, code: 'NOT_FOUND', message: 'Məktub tapılmadı.' });
    return;
  }
  if (!msg.readByRecipient) {
    msg.readByRecipient = true;
    writeStore(store);
  }
  res.json({ ok: true });
}

export async function handleUmailDelete(req: Request, res: Response): Promise<void> {
  const caller = await resolveAuthenticatedCaller(req);
  if (!caller) {
    res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Əvvəlcə daxil olun.' });
    return;
  }
  const id = typeof req.params.id === 'string' ? req.params.id : '';
  const store = readStore();
  const account = ensureCallerUmailAccount(store, caller);
  const msg = store.messages.find((m) => m.id === id);
  if (!msg || (msg.toUmail !== account.umail && msg.fromUmail !== account.umail)) {
    res.status(404).json({ ok: false, code: 'NOT_FOUND', message: 'Məktub tapılmadı.' });
    return;
  }
  if (msg.toUmail === account.umail) msg.deletedByRecipient = true;
  if (msg.fromUmail === account.umail) msg.deletedBySender = true;
  if (msg.deletedByRecipient && msg.deletedBySender) {
    store.messages = store.messages.filter((m) => m.id !== id);
  }
  writeStore(store);
  res.json({ ok: true });
}

function isAdminCaller(caller: VerifiedCaller | null): boolean {
  return Boolean(caller?.email && caller.email.trim().toLowerCase() === ADMIN_UMAIL_ADDRESS);
}

export async function handleUmailChangePassword(req: Request, res: Response): Promise<void> {
  const caller = await resolveAuthenticatedCaller(req);
  if (!caller) {
    res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Əvvəlcə hesabınıza daxil olun.' });
    return;
  }
  const body = (req.body || {}) as {
    currentPassword?: unknown;
    newPassword?: unknown;
  };
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

  if (newPassword.length < 4 || newPassword.length > 64) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_PASSWORD',
      message: 'Yeni şifrə 4–64 simvol arasında olmalıdır.',
    });
    return;
  }

  const store = readStore();
  let account = store.accounts[caller.uid] || findAccountByUmail(store, caller.email || '');

  if (!account && isAdminCaller(caller)) {
    account = ensureCallerUmailAccount(store, caller);
  }
  if (!account) {
    res.status(404).json({ ok: false, code: 'NOT_FOUND', message: 'Umail hesabı tapılmadı.' });
    return;
  }

  // Verify current password when a hash or env password is already configured
  const envAdminPw = account.umail === ADMIN_UMAIL_ADDRESS ? getConfiguredAdminUmailPassword() : '';
  if (account.passwordHash && account.passwordChangedAtMs) {
    if (!currentPassword || !verifyPasswordHash(currentPassword, account.passwordSalt, account.passwordHash)) {
      res.status(403).json({
        ok: false,
        code: 'WRONG_PASSWORD',
        message: 'Cari şifrə düzgün deyil.',
      });
      return;
    }
  } else if (envAdminPw) {
    if (!currentPassword || !verifySecretEquals(currentPassword, envAdminPw)) {
      res.status(403).json({
        ok: false,
        code: 'WRONG_PASSWORD',
        message: 'Cari şifrə düzgün deyil.',
      });
      return;
    }
  } else if (account.passwordHash) {
    if (!currentPassword || !verifyPasswordHash(currentPassword, account.passwordSalt, account.passwordHash)) {
      res.status(403).json({
        ok: false,
        code: 'WRONG_PASSWORD',
        message: 'Cari şifrə düzgün deyil.',
      });
      return;
    }
  }

  const now = Date.now();
  const nextSalt = crypto.randomBytes(16).toString('hex');
  account.passwordSalt = nextSalt;
  account.passwordHash = hashPassword(newPassword, nextSalt);
  account.passwordChangedAtMs = now;
  account.updatedAtMs = now;
  writeStore(store);

  res.json({
    ok: true,
    updatedAtMs: now,
    message: 'Şifrə uğurla yeniləndi.',
  });
}

export async function handleAdminOverview(req: Request, res: Response): Promise<void> {
  const caller = await resolveAuthenticatedCaller(req);
  if (!isAdminCaller(caller)) {
    res.status(403).json({ ok: false, code: 'FORBIDDEN', message: 'Bu bölmə yalnız admin üçündür.' });
    return;
  }
  const store = readStore();
  const accounts = Object.values(store.accounts)
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .map((a) => ({
      uid: a.uid,
      umail: a.umail,
      displayName: a.displayName,
      handle: a.handle,
      source: a.source,
      isAdmin: a.umail === ADMIN_UMAIL_ADDRESS,
      createdAtMs: a.createdAtMs,
    }));

  res.json({
    ok: true,
    adminUmail: ADMIN_UMAIL_ADDRESS,
    accountsCount: accounts.length,
    messagesCount: store.messages.length,
    accounts,
  });
}

export async function handleAdminDeleteAccount(req: Request, res: Response): Promise<void> {
  const caller = await resolveAuthenticatedCaller(req);
  if (!isAdminCaller(caller)) {
    res.status(403).json({ ok: false, code: 'FORBIDDEN', message: 'Bu əməliyyat yalnız admin üçündür.' });
    return;
  }
  const uid = typeof req.params.uid === 'string' ? req.params.uid.trim() : '';
  if (!uid) {
    res.status(400).json({ ok: false, code: 'INVALID_UID', message: 'Hesab ID düzgün deyil.' });
    return;
  }
  const store = readStore();
  const target = store.accounts[uid];
  if (!target) {
    res.status(404).json({ ok: false, code: 'NOT_FOUND', message: 'Hesab tapılmadı.' });
    return;
  }
  if (target.umail === ADMIN_UMAIL_ADDRESS) {
    res.status(400).json({ ok: false, code: 'CANNOT_DELETE_ADMIN', message: 'Baş admin hesabı silinə bilməz.' });
    return;
  }
  delete store.accounts[uid];
  store.messages = store.messages.filter((m) => m.fromUid !== uid && m.toUid !== uid);
  writeStore(store);
  res.json({ ok: true, deletedUid: uid, deletedUmail: target.umail });
}

export async function handleAdminSendWarning(req: Request, res: Response): Promise<void> {
  const caller = await resolveAuthenticatedCaller(req);
  if (!isAdminCaller(caller)) {
    res.status(403).json({ ok: false, code: 'FORBIDDEN', message: 'Bu əməliyyat yalnız admin üçündür.' });
    return;
  }
  const body = (req.body || {}) as {
    toUmail?: unknown;
    broadcast?: unknown;
    subject?: unknown;
    message?: unknown;
  };
  const text = typeof body.message === 'string' ? body.message.trim().slice(0, 2000) : '';
  const subject =
    typeof body.subject === 'string' && body.subject.trim()
      ? body.subject.trim().slice(0, 120)
      : 'Rəsmi Admin Xəbərdarlığı';
  const broadcast = body.broadcast === true;

  if (!text) {
    res.status(400).json({ ok: false, code: 'EMPTY_WARNING', message: 'Xəbərdarlıq mətnini yazın.' });
    return;
  }

  const store = readStore();
  const now = Date.now();
  let deliveredCount = 0;

  if (broadcast) {
    for (const acc of Object.values(store.accounts)) {
      if (acc.umail === ADMIN_UMAIL_ADDRESS) continue;
      store.messages.unshift({
        id: `um_${crypto.randomBytes(10).toString('hex')}`,
        fromUid: 'admin',
        fromUmail: `sistem@${UMAIL_DOMAIN}`,
        fromName: 'Admin · ismutfagat',
        toUid: acc.uid,
        toUmail: acc.umail,
        subject,
        body: text,
        createdAtMs: now,
        readByRecipient: false,
        deletedBySender: false,
        deletedByRecipient: false,
      });
      deliveredCount += 1;
    }
  } else {
    const rawTo = typeof body.toUmail === 'string' ? body.toUmail : '';
    const toUmail = normalizeUmailAddress(rawTo);
    if (!toUmail) {
      res.status(400).json({ ok: false, code: 'INVALID_RECIPIENT', message: 'Alıcı Umail ünvanı düzgün deyil.' });
      return;
    }
    const target = findAccountByUmail(store, toUmail);
    store.messages.unshift({
      id: `um_${crypto.randomBytes(10).toString('hex')}`,
      fromUid: 'admin',
      fromUmail: `sistem@${UMAIL_DOMAIN}`,
      fromName: 'Admin · ismutfagat',
      toUid: target ? target.uid : '',
      toUmail,
      subject,
      body: text,
      createdAtMs: now,
      readByRecipient: false,
      deletedBySender: false,
      deletedByRecipient: false,
    });
    deliveredCount = target ? 1 : 0;
  }

  if (store.messages.length > 2000) {
    store.messages = store.messages.slice(0, 2000);
  }
  writeStore(store);
  res.status(201).json({ ok: true, deliveredCount });
}

