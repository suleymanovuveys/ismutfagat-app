import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request, Response } from 'express';
import { verifyAuthenticatedUid } from './server-recovery.js';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const MEDIA_DIR = path.resolve(DATA_DIR, 'media');
const CHUNK_DIR = path.resolve(DATA_DIR, 'media_chunks');

export const MAX_VIDEO_BYTES = 150 * 1024 * 1024; // 150 MB total per video
const MAX_SINGLE_CHUNK_BYTES = 8 * 1024 * 1024; // 8 MB safety ceiling per chunk (client sends 4 MB)
const MAX_CHUNKS = 64;
const MAX_UPLOADS_PER_HOUR = 25;
const UPLOAD_WINDOW_MS = 60 * 60_000;
const STALE_SESSION_MS = 2 * 60 * 60_000;

const SAFE_FILE_NAME_RE = /^vid_[a-zA-Z0-9_-]{8,48}\.(mp4|webm|mov|3gp)$/;
const SAFE_UPLOAD_ID_RE = /^upl_[a-zA-Z0-9_-]{10,40}$/;

type VideoExt = 'mp4' | 'webm' | 'mov' | '3gp';

const EXT_BY_MIME: Record<string, VideoExt> = {
  'video/mp4': 'mp4',
  'video/x-mp4': 'mp4',
  'video/x-m4v': 'mp4',
  'video/m4v': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/3gpp': '3gp',
  'video/3gpp2': '3gp',
};

const MIME_BY_EXT: Record<string, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  // Serve H.264 MOV as video/mp4 so Android & desktop Chrome decode it natively
  mov: 'video/mp4',
  '3gp': 'video/3gpp',
};

interface ChunkSession {
  uploadId: string;
  uid: string;
  totalSize: number;
  totalChunks: number;
  receivedBytes: number;
  receivedIndices: Set<number>;
  createdAtMs: number;
}

const chunkSessions = new Map<string, ChunkSession>();
const uploadBuckets = new Map<string, { count: number; resetAt: number }>();

function checkUploadRateLimit(key: string): boolean {
  const now = Date.now();
  const prev = uploadBuckets.get(key);
  if (!prev || now >= prev.resetAt) {
    uploadBuckets.set(key, { count: 1, resetAt: now + UPLOAD_WINDOW_MS });
    return true;
  }
  if (prev.count >= MAX_UPLOADS_PER_HOUR) return false;
  prev.count += 1;
  return true;
}

function ensureDir(dir: string): boolean {
  if (!dir.startsWith(DATA_DIR + path.sep)) return false;
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  return true;
}

function resolveSafeMediaPath(fileName: string): string | null {
  if (!SAFE_FILE_NAME_RE.test(fileName)) return null;
  const target = path.resolve(MEDIA_DIR, fileName);
  if (!target.startsWith(MEDIA_DIR + path.sep)) return null;
  return target;
}

function resolveSafeChunkSessionDir(uploadId: string): string | null {
  if (!SAFE_UPLOAD_ID_RE.test(uploadId)) return null;
  const target = path.resolve(CHUNK_DIR, uploadId);
  if (!target.startsWith(CHUNK_DIR + path.sep)) return null;
  return target;
}

function cleanupStaleChunkSessions(): void {
  const now = Date.now();
  for (const [id, sess] of chunkSessions.entries()) {
    if (now - sess.createdAtMs > STALE_SESSION_MS) {
      const dir = resolveSafeChunkSessionDir(id);
      if (dir) fs.rm(dir, { recursive: true, force: true }, () => {});
      chunkSessions.delete(id);
    }
  }
}

function detectVideoFormatFromHeader(head: Buffer): VideoExt | null {
  if (head.length < 12) return null;
  // WebM / Matroska EBML magic: 1A 45 DF A3
  if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) {
    return 'webm';
  }
  // ISO BMFF (MP4 / MOV / M4V / 3GP): bytes 4..8 == "ftyp" (or "moov"/"wide"/"mdat" for older QuickTime)
  const boxType = head.subarray(4, 8).toString('ascii');
  if (boxType === 'ftyp') {
    const brand = head.subarray(8, 12).toString('ascii').toLowerCase();
    if (brand === 'qt  ') return 'mov';
    if (brand.startsWith('3gp') || brand.startsWith('3g2')) return '3gp';
    return 'mp4';
  }
  if (boxType === 'moov' || boxType === 'wide' || boxType === 'free' || boxType === 'mdat') {
    return 'mp4';
  }
  return null;
}

function buildClientError(res: Response, status: number, code: string, message: string): void {
  if (!res.headersSent) {
    res.status(status).json({ ok: false, code, message });
  }
}

/**
 * Step 1 of chunked upload (bypasses Cloud Run's 32 MiB single-request body limit).
 * Supports phone gallery videos up to 150 MB with real live progress.
 */
export async function handleMediaUploadInit(req: Request, res: Response): Promise<void> {
  cleanupStaleChunkSessions();
  const uid = await verifyAuthenticatedUid(req);
  if (!uid) {
    buildClientError(res, 401, 'UNAUTHORIZED', 'Video yükləmək üçün əvvəlcə hesaba daxil olun.');
    return;
  }

  const ip = (req.ip || req.socket.remoteAddress || 'unknown').trim().slice(0, 80);
  if (!checkUploadRateLimit(`uid:${uid}`) || !checkUploadRateLimit(`ip:${ip}`)) {
    buildClientError(res, 429, 'RATE_LIMIT', 'Çox tez-tez video yükləyirsiniz. Bir az sonra yenidən cəhd edin.');
    return;
  }

  const totalSize = Number(req.body?.size);
  const totalChunks = Number(req.body?.totalChunks);
  const contentType = String(req.body?.mimeType || '').split(';')[0].trim().toLowerCase();

  if (!Number.isFinite(totalSize) || totalSize <= 16) {
    buildClientError(res, 400, 'EMPTY_FILE', 'Seçilən video faylı boşdur və ya oxuna bilmir.');
    return;
  }
  if (totalSize > MAX_VIDEO_BYTES) {
    buildClientError(res, 413, 'FILE_TOO_LARGE', 'Video faylı maksimum 150 MB olmalıdır.');
    return;
  }
  if (!Number.isInteger(totalChunks) || totalChunks < 1 || totalChunks > MAX_CHUNKS) {
    buildClientError(res, 400, 'INVALID_CHUNKS', 'Yükləmə hissələrinin sayı düzgün deyil.');
    return;
  }
  if (contentType && contentType !== 'application/octet-stream' && !EXT_BY_MIME[contentType]) {
    buildClientError(
      res,
      415,
      'UNSUPPORTED_FORMAT',
      'Bu format dəstəklənmir. MP4, WebM, MOV, M4V və ya 3GP video seçin.'
    );
    return;
  }

  const uploadId = `upl_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
  const sessionDir = resolveSafeChunkSessionDir(uploadId);
  if (!ensureDir(CHUNK_DIR) || !sessionDir || !ensureDir(sessionDir)) {
    buildClientError(res, 500, 'STORAGE_ERROR', 'Server yaddaşı hazır deyil.');
    return;
  }

  chunkSessions.set(uploadId, {
    uploadId,
    uid,
    totalSize,
    totalChunks,
    receivedBytes: 0,
    receivedIndices: new Set(),
    createdAtMs: Date.now(),
  });

  res.status(201).json({ ok: true, uploadId });
}

/**
 * Step 2 of chunked upload: receives a single binary chunk (owner-only).
 */
export async function handleMediaUploadChunk(req: Request, res: Response): Promise<void> {
  const uid = await verifyAuthenticatedUid(req);
  if (!uid) {
    buildClientError(res, 401, 'UNAUTHORIZED', 'Video yükləmək üçün əvvəlcə hesaba daxil olun.');
    return;
  }

  const uploadId = String(req.query.uploadId || '').trim();
  const index = Number(req.query.index);
  const sess = chunkSessions.get(uploadId);
  if (!sess || sess.uid !== uid) {
    buildClientError(res, 404, 'SESSION_NOT_FOUND', 'Yükləmə sessiyası tapılmadı və ya vaxtı bitib.');
    return;
  }
  if (!Number.isInteger(index) || index < 0 || index >= sess.totalChunks) {
    buildClientError(res, 400, 'INVALID_CHUNK_INDEX', 'Yükləmə hissəsinin nömrəsi səhvdir.');
    return;
  }

  const sessionDir = resolveSafeChunkSessionDir(uploadId);
  if (!sessionDir) {
    buildClientError(res, 500, 'STORAGE_ERROR', 'Təhlükəsiz yol xətası.');
    return;
  }
  const chunkPath = path.resolve(sessionDir, `part_${String(index).padStart(4, '0')}.bin`);
  if (!chunkPath.startsWith(sessionDir + path.sep)) {
    buildClientError(res, 500, 'STORAGE_ERROR', 'Təhlükəsiz yol xətası.');
    return;
  }

  const contentLen = Number(req.headers['content-length'] || 0);
  if (Number.isFinite(contentLen) && contentLen > MAX_SINGLE_CHUNK_BYTES) {
    buildClientError(res, 413, 'CHUNK_TOO_LARGE', 'Yükləmə hissəsi həddindən böyükdür.');
    return;
  }

  const writeStream = fs.createWriteStream(chunkPath, { mode: 0o600 });
  let chunkBytes = 0;
  let aborted = false;

  const abortChunk = () => {
    if (aborted) return;
    aborted = true;
    writeStream.destroy();
    fs.unlink(chunkPath, () => {});
  };

  req.on('aborted', abortChunk);
  req.on('error', abortChunk);

  req.on('data', (buf: Buffer) => {
    if (aborted) return;
    chunkBytes += buf.length;
    if (chunkBytes > MAX_SINGLE_CHUNK_BYTES || sess.receivedBytes + chunkBytes > MAX_VIDEO_BYTES + 1024) {
      abortChunk();
      buildClientError(res, 413, 'FILE_TOO_LARGE', 'Video faylı maksimum 150 MB olmalıdır.');
      return;
    }
    if (!writeStream.write(buf)) {
      req.pause();
      writeStream.once('drain', () => {
        if (!aborted) req.resume();
      });
    }
  });

  req.on('end', () => {
    if (aborted) return;
    writeStream.end(() => {
      if (aborted) return;
      if (chunkBytes <= 0) {
        abortChunk();
        buildClientError(res, 400, 'EMPTY_CHUNK', 'Video hissəsi boş gəldi.');
        return;
      }
      if (!sess.receivedIndices.has(index)) {
        sess.receivedIndices.add(index);
        sess.receivedBytes += chunkBytes;
      }
      res.json({ ok: true, index, chunkBytes });
    });
  });

  writeStream.on('error', () => {
    abortChunk();
    buildClientError(res, 500, 'STORAGE_ERROR', 'Video hissəsi serverə yazıla bilmədi.');
  });
}

/**
 * Step 3 of chunked upload: assembles chunks, verifies real video magic bytes,
 * saves atomically to .data/media/, and returns the global public playback URL.
 */
export async function handleMediaUploadComplete(req: Request, res: Response): Promise<void> {
  const uid = await verifyAuthenticatedUid(req);
  if (!uid) {
    buildClientError(res, 401, 'UNAUTHORIZED', 'Video yükləmək üçün əvvəlcə hesaba daxil olun.');
    return;
  }

  const uploadId = String(req.body?.uploadId || '').trim();
  const sess = chunkSessions.get(uploadId);
  if (!sess || sess.uid !== uid) {
    buildClientError(res, 404, 'SESSION_NOT_FOUND', 'Yükləmə sessiyası tapılmadı və ya vaxtı bitib.');
    return;
  }

  const sessionDir = resolveSafeChunkSessionDir(uploadId);
  if (!sessionDir || !ensureDir(MEDIA_DIR)) {
    buildClientError(res, 500, 'STORAGE_ERROR', 'Server yaddaşı hazır deyil.');
    return;
  }

  if (sess.receivedIndices.size !== sess.totalChunks) {
    buildClientError(res, 400, 'INCOMPLETE_UPLOAD', 'Videonun bütün hissələri yüklənmədi. Yenidən cəhd edin.');
    return;
  }

  const mediaId = `vid_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
  const assembledTmp = path.resolve(MEDIA_DIR, `${mediaId}.assembling`);
  if (!assembledTmp.startsWith(MEDIA_DIR + path.sep)) {
    buildClientError(res, 500, 'STORAGE_ERROR', 'Təhlükəsiz yol xətası.');
    return;
  }

  let totalBytes = 0;
  let headerBytes = Buffer.alloc(0);

  const cleanupAll = () => {
    fs.unlink(assembledTmp, () => {});
    fs.rm(sessionDir, { recursive: true, force: true }, () => {});
    chunkSessions.delete(uploadId);
  };

  try {
    const out = fs.createWriteStream(assembledTmp, { mode: 0o600 });
    await new Promise<void>((resolve, reject) => {
      out.on('error', reject);
      const appendNext = (idx: number) => {
        if (idx >= sess.totalChunks) {
          out.end(() => resolve());
          return;
        }
        const partPath = path.resolve(sessionDir, `part_${String(idx).padStart(4, '0')}.bin`);
        if (!partPath.startsWith(sessionDir + path.sep) || !fs.existsSync(partPath)) {
          reject(new Error('Missing chunk'));
          return;
        }
        const reader = fs.createReadStream(partPath);
        reader.on('error', reject);
        reader.on('data', (chunk: string | Buffer) => {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          totalBytes += buf.length;
          if (headerBytes.length < 16) {
            headerBytes = Buffer.concat([headerBytes, buf.subarray(0, 16 - headerBytes.length)]);
          }
          if (!out.write(buf)) {
            reader.pause();
            out.once('drain', () => reader.resume());
          }
        });
        reader.on('end', () => appendNext(idx + 1));
      };
      appendNext(0);
    });
  } catch {
    cleanupAll();
    buildClientError(res, 500, 'ASSEMBLY_ERROR', 'Video hissələri birləşdirilə bilmədi. Yenidən cəhd edin.');
    return;
  }

  const detectedExt = detectVideoFormatFromHeader(headerBytes);
  if (!detectedExt) {
    cleanupAll();
    buildClientError(
      res,
      415,
      'INVALID_VIDEO_HEADER',
      'Faylın real məzmunu uyğun video formatı deyil (MP4, WebM, MOV, M4V və ya 3GP olmalıdır).'
    );
    return;
  }

  const finalFileName = `${mediaId}.${detectedExt}`;
  const finalPath = resolveSafeMediaPath(finalFileName);
  if (!finalPath) {
    cleanupAll();
    buildClientError(res, 500, 'STORAGE_ERROR', 'Video yaddaşa yazıla bilmədi.');
    return;
  }

  try {
    await fs.promises.rename(assembledTmp, finalPath);
    fs.rm(sessionDir, { recursive: true, force: true }, () => {});
    chunkSessions.delete(uploadId);
    res.status(201).json({
      ok: true,
      mediaId,
      url: `/api/media/${finalFileName}`,
      size: totalBytes,
      format: detectedExt,
    });
  } catch {
    cleanupAll();
    buildClientError(res, 500, 'STORAGE_ERROR', 'Video serverdə saxlanıla bilmədi.');
  }
}

/**
 * Single-shot authenticated video upload (best for videos <= 4 MB).
 */
export async function handleMediaUpload(req: Request, res: Response): Promise<void> {
  const uid = await verifyAuthenticatedUid(req);
  if (!uid) {
    buildClientError(res, 401, 'UNAUTHORIZED', 'Video yükləmək üçün əvvəlcə hesaba daxil olun.');
    return;
  }

  const ip = (req.ip || req.socket.remoteAddress || 'unknown').trim().slice(0, 80);
  if (!checkUploadRateLimit(`uid:${uid}`) || !checkUploadRateLimit(`ip:${ip}`)) {
    buildClientError(res, 429, 'RATE_LIMIT', 'Çox tez-tez video yükləyirsiniz. Bir az sonra yenidən cəhd edin.');
    return;
  }

  const rawContentType = String(req.headers['content-type'] || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const contentLenHeader = Number(req.headers['content-length'] || 0);
  if (Number.isFinite(contentLenHeader) && contentLenHeader > MAX_VIDEO_BYTES) {
    buildClientError(res, 413, 'FILE_TOO_LARGE', 'Video faylı maksimum 150 MB olmalıdır.');
    return;
  }

  if (rawContentType && rawContentType !== 'application/octet-stream' && !EXT_BY_MIME[rawContentType]) {
    buildClientError(
      res,
      415,
      'UNSUPPORTED_FORMAT',
      'Yalnız MP4, WebM, MOV, M4V və 3GP video formatları qəbul edilir.'
    );
    return;
  }

  if (!ensureDir(MEDIA_DIR)) {
    buildClientError(res, 500, 'STORAGE_ERROR', 'Server yaddaşı hazır deyil.');
    return;
  }

  const mediaId = `vid_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
  const tmpPath = path.resolve(MEDIA_DIR, `${mediaId}.uploading`);
  if (!tmpPath.startsWith(MEDIA_DIR + path.sep)) {
    buildClientError(res, 500, 'STORAGE_ERROR', 'Təhlükəsiz yol xətası.');
    return;
  }

  const writeStream = fs.createWriteStream(tmpPath, { mode: 0o600 });
  let totalBytes = 0;
  let headerBytes: Buffer = Buffer.alloc(0);
  let aborted = false;

  const cleanup = () => {
    if (aborted) return;
    aborted = true;
    writeStream.destroy();
    fs.unlink(tmpPath, () => {});
  };

  req.on('aborted', cleanup);
  req.on('error', cleanup);

  req.on('data', (chunk: Buffer) => {
    if (aborted) return;
    totalBytes += chunk.length;
    if (totalBytes > MAX_VIDEO_BYTES) {
      cleanup();
      buildClientError(res, 413, 'FILE_TOO_LARGE', 'Video faylı maksimum 150 MB olmalıdır.');
      return;
    }
    if (headerBytes.length < 16) {
      headerBytes = Buffer.concat([headerBytes, chunk.subarray(0, 16 - headerBytes.length)]);
    }
    if (!writeStream.write(chunk)) {
      req.pause();
      writeStream.once('drain', () => {
        if (!aborted) req.resume();
      });
    }
  });

  req.on('end', () => {
    if (aborted) return;
    writeStream.end(() => {
      if (aborted) return;
      if (totalBytes < 16) {
        cleanup();
        buildClientError(res, 400, 'EMPTY_FILE', 'Video faylı boşdur və ya zədələnib.');
        return;
      }

      const detectedExt = detectVideoFormatFromHeader(headerBytes);
      if (!detectedExt) {
        cleanup();
        buildClientError(
          res,
          415,
          'INVALID_VIDEO_HEADER',
          'Faylın real məzmunu uyğun video formatı deyil (MP4, WebM, MOV, M4V və ya 3GP olmalıdır).'
        );
        return;
      }

      const finalFileName = `${mediaId}.${detectedExt}`;
      const finalPath = resolveSafeMediaPath(finalFileName);
      if (!finalPath) {
        cleanup();
        buildClientError(res, 500, 'STORAGE_ERROR', 'Fayl yaddaşa yazıla bilmədi.');
        return;
      }

      fs.rename(tmpPath, finalPath, (renameErr) => {
        if (renameErr) {
          cleanup();
          buildClientError(res, 500, 'STORAGE_ERROR', 'Video serverdə saxlanıla bilmədi.');
          return;
        }
        res.status(201).json({
          ok: true,
          mediaId,
          url: `/api/media/${finalFileName}`,
          size: totalBytes,
          format: detectedExt,
        });
      });
    });
  });

  writeStream.on('error', () => {
    cleanup();
    buildClientError(res, 500, 'STORAGE_ERROR', 'Yazma xətası baş verdi.');
  });
}

/**
 * Public video streaming endpoint with full HTTP Range (206 Partial Content)
 * so videos play and seek smoothly on iOS Safari, Android Chrome, and desktop browsers.
 */
export function handleMediaStream(req: Request, res: Response): void {
  const fileName = String(req.params.fileName || '');
  const filePath = resolveSafeMediaPath(fileName);
  if (!filePath || !fs.existsSync(filePath)) {
    res.status(404).json({ ok: false, code: 'NOT_FOUND', message: 'Video tapılmadı.' });
    return;
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(filePath);
    if (!stat.isFile()) {
      res.status(404).end();
      return;
    }
  } catch {
    res.status(404).end();
    return;
  }

  const ext = path.extname(fileName).slice(1).toLowerCase();
  const contentType = MIME_BY_EXT[ext] || 'video/mp4';
  const fileSize = stat.size;

  res.setHeader('Content-Type', contentType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

  const rangeHeader = req.headers.range;
  if (rangeHeader && /^bytes=\d*-\d*$/i.test(rangeHeader.trim())) {
    const [startStr, endStr] = rangeHeader.trim().replace(/^bytes=/i, '').split('-');
    let start = startStr ? Number(startStr) : NaN;
    let end = endStr ? Number(endStr) : NaN;

    if (Number.isNaN(start) && !Number.isNaN(end)) {
      start = Math.max(0, fileSize - end);
      end = fileSize - 1;
    } else {
      if (Number.isNaN(start)) start = 0;
      if (Number.isNaN(end) || end >= fileSize) end = fileSize - 1;
    }

    if (start < 0 || start > end || start >= fileSize) {
      res.status(416);
      res.setHeader('Content-Range', `bytes */${fileSize}`);
      res.end();
      return;
    }

    const chunkSize = end - start + 1;
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
    res.setHeader('Content-Length', String(chunkSize));

    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(filePath, { start, end });
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.destroy();
    });
    stream.pipe(res);
    return;
  }

  res.status(200);
  res.setHeader('Content-Length', String(fileSize));
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) res.status(500).end();
    else res.destroy();
  });
  stream.pipe(res);
}
