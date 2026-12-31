import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import { resolveAuthenticatedCaller } from './server-recovery.js';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const PHONES_PATH = path.resolve(DATA_DIR, 'contact_phones.json');

const MAX_CONNECTIONS_PER_USER = 5;
const RING_TIMEOUT_MS = 45_000;
const HEARTBEAT_MS = 20_000;
const PHONE_FORMAT_RE = /^\+?[0-9\s\-()]{7,20}$/;

export type CallKind = 'audio' | 'video';
export type PhoneVisibility = 'everyone' | 'hidden';

interface PhoneRecord {
  phone: string;
  telUri: string;
  visibility: PhoneVisibility;
  updatedAtMs: number;
}

interface PhoneStore {
  phones: Record<string, PhoneRecord>;
}

interface CallSession {
  callId: string;
  callerUid: string;
  callerName: string;
  callerAvatar: string;
  calleeUid: string;
  calleeName: string;
  kind: CallKind;
  status: 'ringing' | 'connected';
  createdAtMs: number;
  timer: ReturnType<typeof setTimeout>;
}

const sseClients = new Map<string, Set<Response>>();
const activeCalls = new Map<string, CallSession>();

function ensurePhonesPathSafe(): boolean {
  return PHONES_PATH.startsWith(DATA_DIR + path.sep);
}

function readPhoneStore(): PhoneStore {
  if (!ensurePhonesPathSafe()) return { phones: {} };
  try {
    if (!fs.existsSync(PHONES_PATH)) return { phones: {} };
    const parsed = JSON.parse(fs.readFileSync(PHONES_PATH, 'utf8')) as Partial<PhoneStore>;
    if (parsed && typeof parsed.phones === 'object' && parsed.phones) {
      return { phones: parsed.phones as Record<string, PhoneRecord> };
    }
  } catch {
    // ignore corrupt or missing file
  }
  return { phones: {} };
}

function writePhoneStore(store: PhoneStore): void {
  if (!ensurePhonesPathSafe()) throw new Error('Unsafe storage path');
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
  const tmpPath = path.resolve(DATA_DIR, `contact_phones.${process.pid}.${Date.now()}.tmp`);
  if (!tmpPath.startsWith(DATA_DIR + path.sep)) throw new Error('Unsafe temp path');
  fs.writeFileSync(tmpPath, JSON.stringify(store), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, PHONES_PATH);
}

function sanitizeTelUri(raw: string): string {
  const cleaned = raw.trim().replace(/[^\d+]/g, '');
  if (cleaned.startsWith('+')) {
    return '+' + cleaned.slice(1).replace(/\+/g, '');
  }
  return cleaned.replace(/\+/g, '');
}

function validatePhoneInput(raw: string): { ok: true; phone: string; telUri: string } | { ok: false; message: string } {
  const trimmed = raw.replace(/\s+/g, ' ').trim();
  if (!trimmed) {
    return { ok: false, message: 'Telefon nömrəsi boş ola bilməz.' };
  }
  if (!PHONE_FORMAT_RE.test(trimmed)) {
    return { ok: false, message: 'Düzgün nömrə yazın (məs: +994 50 123 45 67).' };
  }
  const telUri = sanitizeTelUri(trimmed);
  const digits = telUri.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    return { ok: false, message: 'Nömrə 7-15 rəqəm arası olmalıdır.' };
  }
  return { ok: true, phone: trimmed.slice(0, 24), telUri };
}

function pushSseEvent(uid: string, event: string, data: Record<string, unknown>): number {
  const set = sseClients.get(uid);
  if (!set || set.size === 0) return 0;
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  let delivered = 0;
  for (const res of set) {
    try {
      res.write(payload);
      delivered += 1;
    } catch {
      set.delete(res);
    }
  }
  if (set.size === 0) sseClients.delete(uid);
  return delivered;
}

function isUserOnline(uid: string): boolean {
  const set = sseClients.get(uid);
  return Boolean(set && set.size > 0);
}

function clearCallSession(callId: string): CallSession | undefined {
  const sess = activeCalls.get(callId);
  if (sess) {
    clearTimeout(sess.timer);
    activeCalls.delete(callId);
  }
  return sess;
}

// SSE stream for real-time WebRTC call signaling & presence
export async function handleCallEvents(req: Request, res: Response): Promise<void> {
  const queryToken = typeof req.query.token === 'string' ? req.query.token : undefined;
  const caller = await resolveAuthenticatedCaller(req, queryToken);
  if (!caller) {
    res.status(401).json({
      ok: false,
      code: 'UNAUTHORIZED',
      message: 'Zənglərə qoşulmaq üçün hesabınıza daxil olun.',
    });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let set = sseClients.get(caller.uid);
  if (!set) {
    set = new Set<Response>();
    sseClients.set(caller.uid, set);
  }
  if (set.size >= MAX_CONNECTIONS_PER_USER) {
    const oldest = set.values().next().value;
    if (oldest) {
      set.delete(oldest);
      try {
        oldest.end();
      } catch {
        // ignore
      }
    }
  }
  set.add(res);

  res.write(`event: ready\ndata: ${JSON.stringify({ uid: caller.uid, ts: Date.now() })}\n\n`);

  const hb = setInterval(() => {
    try {
      res.write(`: hb ${Date.now()}\n\n`);
    } catch {
      clearInterval(hb);
      set?.delete(res);
      if (set && set.size === 0) sseClients.delete(caller.uid);
    }
  }, HEARTBEAT_MS);

  req.on('close', () => {
    clearInterval(hb);
    const current = sseClients.get(caller.uid);
    if (current) {
      current.delete(res);
      if (current.size === 0) {
        sseClients.delete(caller.uid);
      }
    }
  });
}

// Start an outgoing audio/video call invite
export async function handleCallInvite(req: Request, res: Response): Promise<void> {
  const caller = await resolveAuthenticatedCaller(req);
  if (!caller) {
    res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Əvvəlcə daxil olun.' });
    return;
  }

  const targetUid = typeof req.body?.targetUid === 'string' ? req.body.targetUid.trim().slice(0, 128) : '';
  const targetName = typeof req.body?.targetName === 'string' ? req.body.targetName.trim().slice(0, 60) : 'İstifadəçi';
  const callerNameHint = typeof req.body?.callerName === 'string' ? req.body.callerName.trim().slice(0, 60) : '';
  const callerAvatarHint = typeof req.body?.callerAvatar === 'string' ? req.body.callerAvatar.trim().slice(0, 350_000) : '';
  const rawKind = req.body?.kind;
  const kind: CallKind = rawKind === 'video' ? 'video' : 'audio';

  if (!targetUid || targetUid === caller.uid) {
    res.status(400).json({ ok: false, code: 'INVALID_TARGET', message: 'Zəng üçün düzgün istifadəçi seçilməyib.' });
    return;
  }

  const store = readPhoneStore();
  const targetPhoneRec = store.phones[targetUid];
  const targetPhone =
    targetPhoneRec && targetPhoneRec.visibility === 'everyone'
      ? { phone: targetPhoneRec.phone, telUri: targetPhoneRec.telUri }
      : null;

  if (!isUserOnline(targetUid)) {
    res.json({
      ok: true,
      recipientOnline: false,
      targetPhone,
      message: 'İstifadəçi hazırda onlayn deyil.',
    });
    return;
  }

  const callId = `call_${crypto.randomBytes(12).toString('hex')}`;
  const callerName = callerNameHint || caller.displayName || 'ismutfagat Üzvü';
  const callerAvatar =
    callerAvatarHint && (callerAvatarHint.startsWith('https://') || callerAvatarHint.startsWith('data:image/'))
      ? callerAvatarHint
      : caller.avatarUrl;

  const timer = setTimeout(() => {
    const expired = clearCallSession(callId);
    if (expired && expired.status === 'ringing') {
      pushSseEvent(expired.callerUid, 'call-ended', { callId, reason: 'timeout' });
      pushSseEvent(expired.calleeUid, 'call-ended', { callId, reason: 'timeout' });
    }
  }, RING_TIMEOUT_MS);

  const session: CallSession = {
    callId,
    callerUid: caller.uid,
    callerName,
    callerAvatar,
    calleeUid: targetUid,
    calleeName: targetName,
    kind,
    status: 'ringing',
    createdAtMs: Date.now(),
    timer,
  };
  activeCalls.set(callId, session);

  const delivered = pushSseEvent(targetUid, 'call-invite', {
    callId,
    kind,
    fromUid: caller.uid,
    fromName: callerName,
    fromAvatar: callerAvatar,
    createdAtMs: session.createdAtMs,
  });

  if (delivered === 0) {
    clearCallSession(callId);
    res.json({
      ok: true,
      recipientOnline: false,
      targetPhone,
      message: 'İstifadəçi hazırda onlayn deyil.',
    });
    return;
  }

  res.json({
    ok: true,
    recipientOnline: true,
    callId,
    kind,
    targetPhone,
  });
}

// Relay WebRTC SDP offer/answer/ICE candidates & accept/decline strictly between call participants
export async function handleCallSignal(req: Request, res: Response): Promise<void> {
  const caller = await resolveAuthenticatedCaller(req);
  if (!caller) {
    res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Əvvəlcə daxil olun.' });
    return;
  }

  const callId = typeof req.body?.callId === 'string' ? req.body.callId.trim() : '';
  const signalType = typeof req.body?.type === 'string' ? req.body.type.trim() : '';
  const allowedTypes = new Set(['accept', 'decline', 'offer', 'answer', 'ice']);
  if (!callId || !allowedTypes.has(signalType)) {
    res.status(400).json({ ok: false, code: 'INVALID_SIGNAL', message: 'Yanlış zəng siqnalı.' });
    return;
  }

  const sess = activeCalls.get(callId);
  if (!sess) {
    res.status(404).json({ ok: false, code: 'CALL_NOT_FOUND', message: 'Zəng artıq bitib.' });
    return;
  }

  const isCaller = sess.callerUid === caller.uid;
  const isCallee = sess.calleeUid === caller.uid;
  if (!isCaller && !isCallee) {
    res.status(403).json({ ok: false, code: 'FORBIDDEN', message: 'Bu zəngə giriş icazəniz yoxdur.' });
    return;
  }

  const peerUid = isCaller ? sess.calleeUid : sess.callerUid;

  if (signalType === 'decline') {
    clearCallSession(callId);
    pushSseEvent(peerUid, 'call-ended', { callId, reason: 'declined' });
    res.json({ ok: true });
    return;
  }

  if (signalType === 'accept') {
    if (!isCallee) {
      res.status(403).json({ ok: false, code: 'FORBIDDEN', message: 'Yalnız qəbul edən cavab verə bilər.' });
      return;
    }
    clearTimeout(sess.timer);
    sess.status = 'connected';
    pushSseEvent(peerUid, 'call-accepted', { callId, fromUid: caller.uid });
    res.json({ ok: true });
    return;
  }

  // offer / answer / ice
  const payload = req.body?.payload;
  const serialized = JSON.stringify(payload ?? null);
  if (!payload || typeof payload !== 'object' || serialized.length > 64_000) {
    res.status(400).json({ ok: false, code: 'INVALID_PAYLOAD', message: 'Yanlış siqnal məlumatı.' });
    return;
  }

  pushSseEvent(peerUid, 'call-signal', {
    callId,
    type: signalType,
    fromUid: caller.uid,
    payload,
  });
  res.json({ ok: true });
}

// End active call
export async function handleCallHangup(req: Request, res: Response): Promise<void> {
  const caller = await resolveAuthenticatedCaller(req);
  if (!caller) {
    res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Əvvəlcə daxil olun.' });
    return;
  }

  const callId = typeof req.body?.callId === 'string' ? req.body.callId.trim() : '';
  if (!callId) {
    res.status(400).json({ ok: false, code: 'INVALID_CALL', message: 'Zəng ID göstərilməyib.' });
    return;
  }

  const sess = activeCalls.get(callId);
  if (!sess) {
    res.json({ ok: true });
    return;
  }
  if (sess.callerUid !== caller.uid && sess.calleeUid !== caller.uid) {
    res.status(403).json({ ok: false, code: 'FORBIDDEN', message: 'Bu zəngi bitirmək icazəniz yoxdur.' });
    return;
  }

  const peerUid = sess.callerUid === caller.uid ? sess.calleeUid : sess.callerUid;
  clearCallSession(callId);
  pushSseEvent(peerUid, 'call-ended', { callId, reason: 'hangup' });
  res.json({ ok: true });
}

// Get current user's optional saved phone number
export async function handleGetMyPhone(req: Request, res: Response): Promise<void> {
  const caller = await resolveAuthenticatedCaller(req);
  if (!caller) {
    res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Əvvəlcə daxil olun.' });
    return;
  }
  const store = readPhoneStore();
  const rec = store.phones[caller.uid] || null;
  res.json({
    ok: true,
    record: rec
      ? {
          phone: rec.phone,
          telUri: rec.telUri,
          visibility: rec.visibility,
          updatedAtMs: rec.updatedAtMs,
        }
      : null,
  });
}

// Save, update visibility, or remove current user's optional phone number
export async function handleSetMyPhone(req: Request, res: Response): Promise<void> {
  const caller = await resolveAuthenticatedCaller(req);
  if (!caller) {
    res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Əvvəlcə daxil olun.' });
    return;
  }

  const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
  const rawVis = req.body?.visibility === 'hidden' ? 'hidden' : 'everyone';
  const store = readPhoneStore();

  // Empty phone removes the saved number completely
  if (!rawPhone) {
    delete store.phones[caller.uid];
    writePhoneStore(store);
    res.json({ ok: true, record: null });
    return;
  }

  const checked = validatePhoneInput(rawPhone);
  if (!checked.ok) {
    res.status(400).json({ ok: false, code: 'INVALID_PHONE', message: checked.message });
    return;
  }

  const rec: PhoneRecord = {
    phone: checked.phone,
    telUri: checked.telUri,
    visibility: rawVis,
    updatedAtMs: Date.now(),
  };
  store.phones[caller.uid] = rec;
  writePhoneStore(store);

  res.json({
    ok: true,
    record: rec,
  });
}

// Check if another user voluntarily shared a phone number
export async function handleGetUserPhone(req: Request, res: Response): Promise<void> {
  const caller = await resolveAuthenticatedCaller(req);
  if (!caller) {
    res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Əvvəlcə daxil olun.' });
    return;
  }

  const targetUid = typeof req.params.uid === 'string' ? req.params.uid.trim().slice(0, 128) : '';
  if (!targetUid) {
    res.status(400).json({ ok: false, code: 'INVALID_UID', message: 'İstifadəçi tapılmadı.' });
    return;
  }

  const store = readPhoneStore();
  const rec = store.phones[targetUid];
  const isOwner = targetUid === caller.uid;

  if (!rec || (!isOwner && rec.visibility !== 'everyone')) {
    res.json({ ok: true, phone: null, telUri: null, online: isUserOnline(targetUid) });
    return;
  }

  res.json({
    ok: true,
    phone: rec.phone,
    telUri: rec.telUri,
    online: isUserOnline(targetUid),
  });
}
