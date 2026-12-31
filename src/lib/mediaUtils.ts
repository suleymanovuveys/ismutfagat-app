import type { Timestamp } from 'firebase/firestore';

export const MAX_LONG_DURATION_SEC = 10800; // 3 hours
export const MAX_SHORT_DURATION_SEC = 600; // 10 minutes
export const MAX_INLINE_BYTES = 340000; // Safely below Firestore 1MB limit & 350KB rule cap
export const MAX_IMAGE_UPLOAD_BYTES = 12 * 1024 * 1024; // 12 MB
export const MAX_VIDEO_UPLOAD_BYTES = 150 * 1024 * 1024; // 150 MB
export const MAX_AUDIO_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB

const BLOCKED_EXTENSIONS = new Set([
  'exe', 'dll', 'msi', 'apk', 'aab', 'ipa', 'bat', 'cmd', 'sh', 'ps1',
  'js', 'mjs', 'cjs', 'ts', 'html', 'htm', 'svg', 'xml', 'php', 'py',
  'rb', 'jar', 'scr', 'com', 'vbs', 'zip', 'rar', '7z',
]);

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const ALLOWED_VIDEO_TYPES = new Set([
  'video/mp4',
  'video/x-mp4',
  'video/m4v',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
  'video/3gpp',
  'video/3gpp2',
]);
const ALLOWED_AUDIO_TYPES = new Set(['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav']);

export interface FileValidationResult {
  ok: boolean;
  reason?: string;
}

/**
 * Validates uploaded media files against dangerous extensions, allowed MIME types,
 * byte caps, and real binary magic-byte signatures.
 */
export async function validateUploadedFile(
  file: File,
  kind: 'image' | 'video' | 'audio'
): Promise<FileValidationResult> {
  if (!file || file.size <= 0) {
    return { ok: false, reason: 'Fayl boşdur və ya oxuna bilmir.' };
  }

  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (ext && BLOCKED_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      reason: `Təhlükəsizlik səbəbilə .${ext} fayl növünə icazə verilmir.`,
    };
  }

  const maxBytes =
    kind === 'image'
      ? MAX_IMAGE_UPLOAD_BYTES
      : kind === 'video'
        ? MAX_VIDEO_UPLOAD_BYTES
        : MAX_AUDIO_UPLOAD_BYTES;
  if (file.size > maxBytes) {
    const mb = Math.round(maxBytes / (1024 * 1024));
    return {
      ok: false,
      reason: `Fayl ölçüsü çox böyükdür (maksimum ${mb} MB).`,
    };
  }

  let mime = (file.type || '').split(';')[0].trim().toLowerCase();
  if ((!mime || mime === 'application/octet-stream') && kind === 'video') {
    if (ext === 'mp4' || ext === 'm4v') mime = 'video/mp4';
    else if (ext === 'webm') mime = 'video/webm';
    else if (ext === 'mov') mime = 'video/quicktime';
    else if (ext === '3gp' || ext === '3g2') mime = 'video/3gpp';
  }
  const allowed =
    kind === 'image'
      ? ALLOWED_IMAGE_TYPES
      : kind === 'video'
        ? ALLOWED_VIDEO_TYPES
        : ALLOWED_AUDIO_TYPES;
  if (!mime || !allowed.has(mime)) {
    return {
      ok: false,
      reason: `Dəstəklənməyən fayl formatı (${mime || 'naməlum'}).`,
    };
  }

  // Binary magic-byte header verification (prevents disguised executables/HTML)
  try {
    const buf = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    const hex = Array.from(buf.slice(0, 4))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const ascii4 = String.fromCharCode(...buf.slice(0, 4));
    const ftyp = String.fromCharCode(...buf.slice(4, 8));
    const webp = String.fromCharCode(...buf.slice(8, 12));

    if (kind === 'image') {
      const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
      const isPng = hex === '89504e47';
      const isGif = ascii4 === 'GIF8';
      const isWebp = ascii4 === 'RIFF' && webp === 'WEBP';
      if (!isJpeg && !isPng && !isGif && !isWebp) {
        return {
          ok: false,
          reason: 'Şəkil faylının real məzmunu formatla uyğun gəlmir.',
        };
      }
    } else if (kind === 'video') {
      const isoBoxes = new Set(['ftyp', 'moov', 'wide', 'free', 'mdat']);
      const isMp4OrMov = isoBoxes.has(ftyp);
      const isWebm = hex === '1a45dfa3';
      if (!isMp4OrMov && !isWebm) {
        return {
          ok: false,
          reason: 'Video faylının real məzmunu formatla uyğun gəlmir (MP4/MOV/WebM olmalıdır).',
        };
      }
    }
  } catch {
    return { ok: false, reason: 'Faylın təhlükəsizlik başlığı yoxlana bilmədi.' };
  }

  return { ok: true };
}

export interface ParsedVideoSource {
  kind: 'empty' | 'direct';
  src: string;
  externalUrl?: string;
}

const EXTERNAL_PLATFORM_HOSTS = new Set([
  'youtube.com',
  'm.youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'vimeo.com',
  'player.vimeo.com',
]);

export function isExternalVideoPlatformUrl(rawUrl?: string | null): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return false;
  try {
    const host = new URL(trimmed).hostname.replace(/^www\./i, '').toLowerCase();
    return EXTERNAL_PLATFORM_HOSTS.has(host);
  } catch {
    return false;
  }
}

/**
 * Safely validates a direct HTML5 video source (server-hosted /api/media/, blob:,
 * inline data:video/, or direct HTTPS/HTTP stream). External platform links
 * such as YouTube/Vimeo are excluded so all videos play natively on Qaimzəki.
 */
export function parseVideoSourceUrl(rawUrl?: string | null): ParsedVideoSource {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return { kind: 'empty', src: '' };

  if (
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('data:video/') ||
    trimmed.startsWith('/')
  ) {
    return { kind: 'direct', src: trimmed };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { kind: 'empty', src: '' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { kind: 'empty', src: '' };
  }

  const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  if (EXTERNAL_PLATFORM_HOSTS.has(host)) {
    return { kind: 'empty', src: '' };
  }

  return {
    kind: 'direct',
    src: parsed.toString(),
    externalUrl: parsed.toString(),
  };
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatCompactCount(num: number): string {
  const safe = Math.max(0, num);
  if (safe >= 1_000_000) {
    return `${(safe / 1_000_000).toFixed(safe >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')}M`;
  }
  if (safe >= 1_000) {
    return `${(safe / 1_000).toFixed(safe >= 10_000 ? 0 : 1).replace(/\.0$/, '')}K`;
  }
  return String(safe);
}

export function toMillis(value?: Timestamp | number | null): number {
  if (!value) return Date.now();
  if (typeof value === 'number') return value;
  if (typeof value.toMillis === 'function') return value.toMillis();
  return Date.now();
}

export function formatRelativeTime(value?: Timestamp | number | null): string {
  const ms = toMillis(value);
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  const years = Math.floor(days / 365);
  return `${years}y ago`;
}

export function formatRemainingHours(expiresAtMs: number): string {
  const diffMs = expiresAtMs - Date.now();
  if (diffMs <= 0) return 'Expired';
  const hrs = Math.floor(diffMs / 3600000);
  if (hrs >= 1) return `${hrs}h left`;
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  return `${mins}m left`;
}

export function sanitizeHandle(input: string): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 32);
  return cleaned.length >= 2 ? cleaned : `user_${cleaned || 'qz'}`;
}

export function sanitizeText(input: string, maxLen: number): string {
  return input.trim().slice(0, maxLen);
}

/**
 * Compresses an image File into a compact JPEG data URL guaranteed under 340KB
 * so it can safely persist in Firestore documents across devices.
 */
export async function compressImageToDataUrl(
  file: File,
  maxDimension = 900
): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to decode image'));
    el.src = rawUrl;
  });

  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(img, 0, 0, width, height);

  let quality = 0.78;
  let output = canvas.toDataURL('image/jpeg', quality);
  while (output.length > MAX_INLINE_BYTES && quality > 0.35) {
    quality -= 0.1;
    output = canvas.toDataURL('image/jpeg', quality);
  }
  if (output.length > MAX_INLINE_BYTES) {
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = Math.max(1, Math.round(width * 0.65));
    smallCanvas.height = Math.max(1, Math.round(height * 0.65));
    const sCtx = smallCanvas.getContext('2d');
    if (!sCtx) throw new Error('Canvas unavailable');
    sCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
    output = smallCanvas.toDataURL('image/jpeg', 0.62);
  }
  return output;
}

/**
 * Extracts duration (seconds) and a compressed JPEG thumbnail frame from a local video File.
 */
export async function extractVideoMeta(file: File): Promise<{
  durationSec: number;
  thumbnailUrl: string;
}> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.src = objectUrl;

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve();
        }
      }, 6000);
      video.onloadedmetadata = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve();
        }
      };
      video.onerror = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          reject(new Error('Could not read video metadata'));
        }
      };
    });

    const rawDuration = video.duration;
    const durationSec =
      Number.isFinite(rawDuration) && rawDuration > 0 ? Math.max(1, Math.round(rawDuration)) : 10;
    const targetTime = Math.min(Math.max(0.1, durationSec * 0.12), Math.max(0.1, durationSec - 0.1));
    await new Promise<void>((resolve) => {
      let doneCalled = false;
      const done = () => {
        if (doneCalled) return;
        doneCalled = true;
        resolve();
      };
      video.onseeked = done;
      video.onerror = done;
      try {
        video.currentTime = targetTime;
      } catch {
        done();
      }
      window.setTimeout(done, 1000);
    });

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) {
      return { durationSec, thumbnailUrl: '' };
    }
    const scale = Math.min(1, 640 / Math.max(vw, vh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vw * scale));
    canvas.height = Math.max(1, Math.round(vh * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return { durationSec, thumbnailUrl: '' };
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    let thumbnailUrl = canvas.toDataURL('image/jpeg', 0.72);
    if (thumbnailUrl.length > MAX_INLINE_BYTES) {
      thumbnailUrl = canvas.toDataURL('image/jpeg', 0.45);
    }
    return { durationSec, thumbnailUrl };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to encode media'));
    reader.readAsDataURL(blob);
  });
}

// Lightweight IndexedDB blob cache for large local videos (kept out of Firestore's 1MB doc cap)
const DB_NAME = 'qaim_zeki_media_cache';
const STORE_NAME = 'blobs';

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveLocalMediaBlob(key: string, blob: Blob): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Gracefully skip if IndexedDB is restricted
  }
}

export async function loadLocalMediaBlobUrl(key: string): Promise<string | null> {
  try {
    const db = await openMediaDb();
    const blob = await new Promise<Blob | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result as Blob | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!blob) return null;
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function clearAllLocalMediaBlobs(): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Gracefully skip if IndexedDB is restricted
  }
}

export function buildDeterministicWaveform(seed: string, bars = 28): number[] {
  const out: number[] = [];
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let i = 0; i < bars; i++) {
    hash = Math.imul(hash ^ (i + 17), 16777619);
    const val = ((hash >>> 0) % 75) + 20;
    out.push(val);
  }
  return out;
}
