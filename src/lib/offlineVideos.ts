import type { VideoItem, VideoKind } from '../types';
import { loadLocalMediaBlobUrl } from './mediaUtils';

export const MAX_OFFLINE_LONG_VIDEOS = 5000;
export const MAX_OFFLINE_SHORT_VIDEOS = 10000;

const DB_NAME = 'qaim_zeki_offline_videos';
const DB_VERSION = 1;
const META_STORE = 'meta';
const BLOB_STORE = 'blobs';

export interface OfflineVideoMeta {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string;
  channelId: string;
  channelName: string;
  kind: VideoKind;
  title: string;
  description: string;
  category: string;
  durationSec: number;
  thumbnailUrl: string;
  viewsCount: number;
  likesCount: number;
  commentsCount: number;
  sizeBytes: number;
  mimeType: string;
  downloadedAtMs: number;
}

export interface OfflineCounts {
  long: number;
  short: number;
  totalBytes: number;
}

type OfflineDownloadResult =
  | { ok: true; meta: OfflineVideoMeta }
  | { ok: false; message: string };

const cachedIdSet = new Set<string>();
let idSetInitialized = false;

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(BLOB_STORE)) {
        db.createObjectStore(BLOB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export async function listOfflineVideos(): Promise<OfflineVideoMeta[]> {
  try {
    const db = await openOfflineDb();
    const list = await new Promise<OfflineVideoMeta[]>((resolve, reject) => {
      const tx = db.transaction(META_STORE, 'readonly');
      const req = tx.objectStore(META_STORE).getAll();
      req.onsuccess = () => resolve((req.result as OfflineVideoMeta[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    cachedIdSet.clear();
    list.forEach((item) => cachedIdSet.add(item.id));
    idSetInitialized = true;
    return list.sort((a, b) => b.downloadedAtMs - a.downloadedAtMs);
  } catch {
    return [];
  }
}

export async function getOfflineCounts(): Promise<OfflineCounts> {
  const list = await listOfflineVideos();
  let long = 0;
  let short = 0;
  let totalBytes = 0;
  for (const item of list) {
    if (item.kind === 'long') long += 1;
    else short += 1;
    totalBytes += item.sizeBytes || 0;
  }
  return { long, short, totalBytes };
}

export async function isVideoOffline(videoId: string): Promise<boolean> {
  if (idSetInitialized) return cachedIdSet.has(videoId);
  const list = await listOfflineVideos();
  return list.some((i) => i.id === videoId);
}

export async function getOfflineVideoBlobUrl(videoId: string): Promise<string | null> {
  try {
    const db = await openOfflineDb();
    const blob = await new Promise<Blob | undefined>((resolve, reject) => {
      const tx = db.transaction(BLOB_STORE, 'readonly');
      const req = tx.objectStore(BLOB_STORE).get(videoId);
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

export async function removeOfflineVideo(videoId: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([META_STORE, BLOB_STORE], 'readwrite');
      tx.objectStore(META_STORE).delete(videoId);
      tx.objectStore(BLOB_STORE).delete(videoId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    cachedIdSet.delete(videoId);
  } catch {
    // ignore
  }
}

export async function clearAllOfflineVideos(): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([META_STORE, BLOB_STORE], 'readwrite');
      tx.objectStore(META_STORE).clear();
      tx.objectStore(BLOB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    cachedIdSet.clear();
  } catch {
    // ignore
  }
}

export function offlineMetaToVideoItem(meta: OfflineVideoMeta): VideoItem {
  return {
    id: meta.id,
    authorId: meta.authorId,
    authorName: meta.authorName,
    authorAvatarUrl: meta.authorAvatarUrl,
    channelId: meta.channelId,
    channelName: meta.channelName,
    kind: meta.kind,
    title: meta.title,
    description: meta.description,
    category: meta.category,
    durationSec: meta.durationSec,
    thumbnailUrl: meta.thumbnailUrl,
    mediaUrl: '',
    storageMode: 'local',
    viewsCount: meta.viewsCount,
    likesCount: meta.likesCount,
    commentsCount: meta.commentsCount,
    createdAt: meta.downloadedAtMs,
    updatedAt: meta.downloadedAtMs,
  };
}

export async function downloadVideoOffline(
  video: VideoItem,
  onProgress?: (percent: number) => void
): Promise<OfflineDownloadResult> {
  try {
    const existing = await listOfflineVideos();
    const already = existing.find((item) => item.id === video.id);
    if (already) {
      onProgress?.(100);
      return { ok: true, meta: already };
    }

    const longCount = existing.filter((i) => i.kind === 'long').length;
    const shortCount = existing.filter((i) => i.kind === 'short').length;
    if (video.kind === 'long' && longCount >= MAX_OFFLINE_LONG_VIDEOS) {
      return {
        ok: false,
        message: `Uzun video oflayn limiti dolub (maks. ${MAX_OFFLINE_LONG_VIDEOS.toLocaleString('az-AZ')} ədəd). Köhnə yüklənmiş videoları silib yenidən cəhd edin.`,
      };
    }
    if (video.kind === 'short' && shortCount >= MAX_OFFLINE_SHORT_VIDEOS) {
      return {
        ok: false,
        message: `Qısa video (Shorts) oflayn limiti dolub (maks. ${MAX_OFFLINE_SHORT_VIDEOS.toLocaleString('az-AZ')} ədəd). Köhnə videoları silib yenidən cəhd edin.`,
      };
    }

    onProgress?.(2);
    let blob: Blob | null = null;

    if (
      video.mediaUrl &&
      (video.mediaUrl.startsWith('/api/media/') ||
        video.mediaUrl.startsWith('https://') ||
        video.mediaUrl.startsWith('data:video/'))
    ) {
      try {
        const resp = await fetch(video.mediaUrl);
        if (resp.ok) {
          const total = Number(resp.headers.get('content-length') || 0);
          if (resp.body && total > 0) {
            const reader = resp.body.getReader();
            const chunks: BlobPart[] = [];
            let received = 0;
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value) {
                chunks.push(value);
                received += value.byteLength;
                onProgress?.(Math.min(96, Math.round((received / total) * 96)));
              }
            }
            blob = new Blob(chunks, { type: resp.headers.get('content-type') || 'video/mp4' });
          } else {
            blob = await resp.blob();
            onProgress?.(92);
          }
        }
      } catch {
        // Fall through to local IndexedDB copy below
      }
    }

    if (!blob || blob.size <= 0) {
      const localUrl = await loadLocalMediaBlobUrl(video.id);
      if (localUrl) {
        try {
          const resp = await fetch(localUrl);
          if (resp.ok) blob = await resp.blob();
        } finally {
          URL.revokeObjectURL(localUrl);
        }
      }
    }

    if (!blob || blob.size <= 0) {
      return {
        ok: false,
        message: 'Video serverdən və ya cihaz yaddaşından yüklənə bilmədi. İnternet bağlantısını yoxlayın.',
      };
    }

    const meta: OfflineVideoMeta = {
      id: video.id,
      authorId: video.authorId,
      authorName: video.authorName,
      authorAvatarUrl: video.authorAvatarUrl,
      channelId: video.channelId,
      channelName: video.channelName,
      kind: video.kind,
      title: video.title,
      description: video.description,
      category: video.category,
      durationSec: video.durationSec,
      thumbnailUrl: video.thumbnailUrl,
      viewsCount: video.viewsCount,
      likesCount: video.likesCount,
      commentsCount: video.commentsCount,
      sizeBytes: blob.size,
      mimeType: blob.type || 'video/mp4',
      downloadedAtMs: Date.now(),
    };

    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([META_STORE, BLOB_STORE], 'readwrite');
      tx.objectStore(META_STORE).put(meta);
      tx.objectStore(BLOB_STORE).put(blob, video.id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();

    cachedIdSet.add(video.id);
    idSetInitialized = true;
    onProgress?.(100);
    return { ok: true, meta };
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.code === 22);
    if (isQuota) {
      return {
        ok: false,
        message: 'Cihazın yaddaşı dolub. Bəzi oflayn videoları silib yer boşaldın.',
      };
    }
    return {
      ok: false,
      message:
        typeof navigator !== 'undefined' && navigator.onLine === false
          ? 'İnternet bağlantısı yoxdur. Videonu indirmək üçün şəbəkəyə qoşulun.'
          : 'Video oflayn yaddaşa yüklənə bilmədi. Yenidən cəhd edin.',
    };
  }
}
