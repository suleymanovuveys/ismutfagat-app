const APP_LOCK_KEY = 'qaimzeki_app_lock_v1';
const APP_LOCK_PROMPT_KEY = 'qaimzeki_app_lock_prompt_v1';

export interface AppLockState {
  enabled: boolean;
  salt: string;
  hash: string;
  updatedAtMs: number;
}

const DEFAULT_LOCK_STATE: AppLockState = {
  enabled: false,
  salt: '',
  hash: '',
  updatedAtMs: 0,
};

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(value: string): Promise<string> {
  const enc = new TextEncoder().encode(value);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', enc);
    return bytesToHex(new Uint8Array(digest));
  }
  // Minimal deterministic fallback for non-HTTPS local contexts only
  let h1 = 0xdeadbeef ^ enc.length;
  let h2 = 0x41c6ce57 ^ enc.length;
  for (let i = 0; i < enc.length; i++) {
    const ch = enc[i];
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

function generateSalt(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint8Array(12);
    crypto.getRandomValues(arr);
    return bytesToHex(arr);
  }
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function loadAppLockState(): AppLockState {
  try {
    const raw = localStorage.getItem(APP_LOCK_KEY);
    if (!raw) return DEFAULT_LOCK_STATE;
    const parsed = JSON.parse(raw) as Partial<AppLockState>;
    if (!parsed || !parsed.enabled || !parsed.salt || !parsed.hash) {
      return DEFAULT_LOCK_STATE;
    }
    return {
      enabled: true,
      salt: String(parsed.salt),
      hash: String(parsed.hash),
      updatedAtMs: Number(parsed.updatedAtMs || 0),
    };
  } catch {
    return DEFAULT_LOCK_STATE;
  }
}

export function isAppLockEnabled(): boolean {
  return loadAppLockState().enabled;
}

export function hasSeenAppLockPrompt(): boolean {
  try {
    return localStorage.getItem(APP_LOCK_PROMPT_KEY) === '1';
  } catch {
    return true;
  }
}

export function markAppLockPromptSeen(): void {
  try {
    localStorage.setItem(APP_LOCK_PROMPT_KEY, '1');
  } catch {
    // ignore
  }
}

export async function setAppLockPasscode(passcode: string): Promise<{ ok: boolean; message?: string }> {
  const clean = passcode.trim();
  if (clean.length < 4 || clean.length > 16) {
    return { ok: false, message: 'Şifrə ən azı 4, maksimum 16 simvol olmalıdır.' };
  }
  const salt = generateSalt();
  const hash = await sha256Hex(`${salt}:${clean}`);
  const next: AppLockState = {
    enabled: true,
    salt,
    hash,
    updatedAtMs: Date.now(),
  };
  try {
    localStorage.setItem(APP_LOCK_KEY, JSON.stringify(next));
    localStorage.setItem(APP_LOCK_PROMPT_KEY, '1');
    return { ok: true };
  } catch {
    return { ok: false, message: 'Şifrə cihazda saxlanıla bilmədi.' };
  }
}

export async function verifyAppLockPasscode(passcode: string): Promise<boolean> {
  const state = loadAppLockState();
  if (!state.enabled) return true;
  const candidate = await sha256Hex(`${state.salt}:${passcode.trim()}`);
  return candidate === state.hash;
}

export function disableAppLock(): void {
  try {
    localStorage.removeItem(APP_LOCK_KEY);
  } catch {
    // ignore
  }
}
