import { getBearerToken, isLocalSessionToken } from './accountRecoveryClient';

export const MAX_SERVER_VIDEO_BYTES = 150 * 1024 * 1024; // 150 MB
const CHUNK_SIZE = 4 * 1024 * 1024; // 4 MB per chunk (well below Cloud Run 32 MiB limit)
const REQUEST_TIMEOUT_MS = 120_000;

export interface UploadVideoResult {
  ok: true;
  url: string;
  mediaId: string;
  size: number;
}

export interface UploadVideoError {
  ok: false;
  unavailable?: boolean;
  message: string;
}

interface ServerUploadResponse {
  ok?: boolean;
  url?: string;
  mediaId?: string;
  uploadId?: string;
  size?: number;
  message?: string;
  code?: string;
}

async function getToken(forceRefresh = false): Promise<string | null> {
  return getBearerToken(forceRefresh);
}

function isUnavailableEndpoint(status: number, contentType: string, allow404 = true): boolean {
  if (status === 405 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  if (allow404 && status === 404) {
    return true;
  }
  if (status > 0 && !contentType.toLowerCase().includes('application/json')) {
    return true;
  }
  return false;
}

function statusFallbackMessage(status: number): string {
  switch (status) {
    case 401:
      return 'Giriş sessiyanız bitib. Zəhmət olmasa hesaba yenidən daxil olun.';
    case 403:
      return 'Bu əməliyyat üçün icazəniz yoxdur.';
    case 404:
      return 'Yükləmə sessiyası tapılmadı. Zəhmət olmasa yenidən cəhd edin.';
    case 413:
      return 'Video faylı çox böyükdür. Maksimum ölçü 150 MB olmalıdır.';
    case 415:
      return 'Bu video formatı dəstəklənmir. MP4, WebM, MOV, M4V və ya 3GP seçin.';
    case 429:
      return 'Çox tez-tez video yükləyirsiniz. Bir az gözləyib yenidən cəhd edin.';
    default:
      return status >= 500
        ? 'Serverdə müvəqqəti xəta baş verdi. Bir az sonra yenidən cəhd edin.'
        : 'Video serverə yüklənə bilmədi.';
  }
}

function parseJsonSafe(text: string): ServerUploadResponse | null {
  try {
    return JSON.parse(text) as ServerUploadResponse;
  } catch {
    return null;
  }
}

function sendBinaryWithProgress(opts: {
  method: 'POST' | 'PUT';
  url: string;
  token: string;
  contentType: string;
  body: Blob;
  onProgress?: (loaded: number, total: number) => void;
}): Promise<{
  status: number;
  responseContentType: string;
  data: ServerUploadResponse | null;
  networkError?: boolean;
  timedOut?: boolean;
}> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open(opts.method, opts.url, true);
    xhr.timeout = REQUEST_TIMEOUT_MS;
    xhr.setRequestHeader('Authorization', `Bearer ${opts.token}`);
    xhr.setRequestHeader('Content-Type', opts.contentType || 'application/octet-stream');

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && opts.onProgress) {
        opts.onProgress(ev.loaded, ev.total);
      }
    };

    xhr.onload = () => {
      resolve({
        status: xhr.status,
        responseContentType: xhr.getResponseHeader('content-type') || '',
        data: parseJsonSafe(xhr.responseText || ''),
      });
    };
    xhr.onerror = () => {
      resolve({ status: 0, responseContentType: '', data: null, networkError: true });
    };
    xhr.ontimeout = () => {
      resolve({ status: 0, responseContentType: '', data: null, timedOut: true });
    };

    xhr.send(opts.body);
  });
}

async function postJsonAuth(
  url: string,
  payload: Record<string, unknown>,
  tokenRef: { value: string }
): Promise<{
  status: number;
  responseContentType: string;
  data: ServerUploadResponse | null;
  unavailable?: boolean;
  errorMsg?: string;
}> {
  const send = (bearer: string) =>
    fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${bearer}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

  try {
    let resp = await send(tokenRef.value);
    if (resp.status === 401) {
      const fresh = await getToken(true);
      if (fresh && fresh !== tokenRef.value) {
        tokenRef.value = fresh;
        resp = await send(fresh);
      }
    }
    const responseContentType = resp.headers.get('content-type') || '';
    const data = responseContentType.toLowerCase().includes('application/json')
      ? ((await resp.json().catch(() => null)) as ServerUploadResponse | null)
      : null;
    return { status: resp.status, responseContentType, data };
  } catch {
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    return {
      status: 0,
      responseContentType: '',
      data: null,
      unavailable: !offline,
      errorMsg: offline
        ? 'İnternet bağlantısı yoxdur. Bağlantını yoxlayıb yenidən cəhd edin.'
        : 'Şəbəkə xətası baş verdi. Serverə qoşulmaq mümkün olmadı.',
    };
  }
}

/**
 * Uploads a validated video file to the server with real 0–100% progress.
 * Files <= 4 MB use single-shot upload; larger files (up to 150 MB) use
 * sequential 4 MB chunked uploads so they reliably bypass Cloud Run's 32 MiB request cap.
 * Returns `unavailable: true` when running on a static host or local-only session
 * so the caller can persist the video in IndexedDB without blocking the user.
 */
export async function uploadVideoToServer(
  file: Blob,
  mimeType?: string,
  onProgress?: (percent: number) => void
): Promise<UploadVideoResult | UploadVideoError> {
  if (file.size <= 0) {
    return { ok: false, message: 'Seçilən video faylı boşdur.' };
  }
  if (file.size > MAX_SERVER_VIDEO_BYTES) {
    return {
      ok: false,
      message: 'Video faylı 150 MB-dan böyükdür. Daha kiçik həcmli video seçin.',
    };
  }

  const initialToken = await getToken(false);
  if (!initialToken) {
    return { ok: false, message: 'Video yükləmək üçün əvvəlcə hesaba daxil olun.' };
  }
  if (isLocalSessionToken(initialToken)) {
    return { ok: false, unavailable: true, message: 'Lokal rejim aktivdir.' };
  }

  const tokenRef = { value: initialToken };
  const contentType = (mimeType || file.type || 'video/mp4').split(';')[0].trim().toLowerCase();
  const report = (pct: number) => {
    if (!onProgress) return;
    onProgress(Math.max(0, Math.min(100, Math.round(pct))));
  };

  report(1);

  // Small videos (<= 4 MB): single-shot XHR upload with real byte progress
  if (file.size <= CHUNK_SIZE) {
    let resp = await sendBinaryWithProgress({
      method: 'POST',
      url: '/api/media/upload',
      token: tokenRef.value,
      contentType: contentType || 'application/octet-stream',
      body: file,
      onProgress: (loaded, total) => {
        if (total > 0) report((loaded / total) * 98);
      },
    });
    if (resp.status === 401) {
      const fresh = await getToken(true);
      if (fresh && fresh !== tokenRef.value) {
        tokenRef.value = fresh;
        resp = await sendBinaryWithProgress({
          method: 'POST',
          url: '/api/media/upload',
          token: fresh,
          contentType: contentType || 'application/octet-stream',
          body: file,
          onProgress: (loaded, total) => {
            if (total > 0) report((loaded / total) * 98);
          },
        });
      }
    }
    if (resp.timedOut) {
      return { ok: false, message: 'Yükləmə vaxtı bitdi. İnternet sürətinizi yoxlayıb yenidən cəhd edin.' };
    }
    if (resp.networkError) {
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      return {
        ok: false,
        unavailable: !offline,
        message: offline
          ? 'İnternet bağlantısı kəsildi. Yenidən qoşulub cəhd edin.'
          : 'Şəbəkə xətası: video serverə yüklənə bilmədi.',
      };
    }
    if (isUnavailableEndpoint(resp.status, resp.responseContentType, true)) {
      return {
        ok: false,
        unavailable: true,
        message: 'Server yükləmə xidməti əlçatan deyil.',
      };
    }
    if (resp.status < 200 || resp.status >= 300 || !resp.data?.ok || !resp.data.url) {
      return {
        ok: false,
        message: resp.data?.message || statusFallbackMessage(resp.status),
      };
    }
    report(100);
    return {
      ok: true,
      url: resp.data.url,
      mediaId: resp.data.mediaId || '',
      size: resp.data.size || file.size,
    };
  }

  // Large videos (> 4 MB up to 150 MB): chunked upload
  const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
  const initRes = await postJsonAuth(
    '/api/media/upload/init',
    { size: file.size, totalChunks, mimeType: contentType || 'video/mp4' },
    tokenRef
  );
  if (initRes.errorMsg) {
    return { ok: false, unavailable: initRes.unavailable, message: initRes.errorMsg };
  }
  if (isUnavailableEndpoint(initRes.status, initRes.responseContentType, true)) {
    return {
      ok: false,
      unavailable: true,
      message: 'Server yükləmə xidməti əlçatan deyil.',
    };
  }
  if (initRes.status < 200 || initRes.status >= 300 || !initRes.data?.ok || !initRes.data.uploadId) {
    return {
      ok: false,
      message: initRes.data?.message || statusFallbackMessage(initRes.status),
    };
  }

  const uploadId = initRes.data.uploadId;
  let uploadedSoFar = 0;

  for (let i = 0; i < totalChunks; i++) {
    const start = i * CHUNK_SIZE;
    const end = Math.min(file.size, start + CHUNK_SIZE);
    const chunk = file.slice(start, end);
    const chunkUrl = `/api/media/upload/chunk?uploadId=${encodeURIComponent(uploadId)}&index=${i}`;

    let resp = await sendBinaryWithProgress({
      method: 'PUT',
      url: chunkUrl,
      token: tokenRef.value,
      contentType: 'application/octet-stream',
      body: chunk,
      onProgress: (loaded) => {
        const totalSent = uploadedSoFar + loaded;
        report((totalSent / file.size) * 95);
      },
    });

    // Retry once on transient network drop or expired token
    if (resp.status === 401 || resp.networkError) {
      if (resp.status === 401) {
        const fresh = await getToken(true);
        if (fresh) tokenRef.value = fresh;
      }
      resp = await sendBinaryWithProgress({
        method: 'PUT',
        url: chunkUrl,
        token: tokenRef.value,
        contentType: 'application/octet-stream',
        body: chunk,
        onProgress: (loaded) => {
          const totalSent = uploadedSoFar + loaded;
          report((totalSent / file.size) * 95);
        },
      });
    }

    if (resp.timedOut) {
      return {
        ok: false,
        message: 'Video hissəsinin yüklənmə vaxtı bitdi. İnterneti yoxlayıb yenidən cəhd edin.',
      };
    }
    if (resp.networkError) {
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      return {
        ok: false,
        unavailable: !offline,
        message: offline
          ? 'İnternet bağlantısı kəsildi. Bağlantını bərpa edib yenidən cəhd edin.'
          : 'Şəbəkə xətası: video yüklənməsi yarımçıq qaldı.',
      };
    }
    if (isUnavailableEndpoint(resp.status, resp.responseContentType, false)) {
      return {
        ok: false,
        unavailable: true,
        message: 'Server yükləmə xidməti əlçatan deyil.',
      };
    }
    if (resp.status < 200 || resp.status >= 300 || !resp.data?.ok) {
      return {
        ok: false,
        message: resp.data?.message || statusFallbackMessage(resp.status),
      };
    }

    uploadedSoFar += chunk.size;
    report((uploadedSoFar / file.size) * 95);
  }

  report(97);
  const completeRes = await postJsonAuth('/api/media/upload/complete', { uploadId }, tokenRef);
  if (completeRes.errorMsg) {
    return { ok: false, unavailable: completeRes.unavailable, message: completeRes.errorMsg };
  }
  if (isUnavailableEndpoint(completeRes.status, completeRes.responseContentType, false)) {
    return {
      ok: false,
      unavailable: true,
      message: 'Server yükləmə xidməti əlçatan deyil.',
    };
  }
  if (
    completeRes.status < 200 ||
    completeRes.status >= 300 ||
    !completeRes.data?.ok ||
    !completeRes.data.url
  ) {
    return {
      ok: false,
      message: completeRes.data?.message || statusFallbackMessage(completeRes.status),
    };
  }

  report(100);
  return {
    ok: true,
    url: completeRes.data.url,
    mediaId: completeRes.data.mediaId || '',
    size: completeRes.data.size || file.size,
  };
}
