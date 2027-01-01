import type { UveysWebSource } from './moderationStore';

export interface UveysHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface UveysAppContext {
  userDisplayName?: string | null;
  isSignedIn?: boolean;
  videosCount?: number;
  shortsCount?: number;
  storiesCount?: number;
  channelsCount?: number;
  profilesCount?: number;
  issuesCount?: number;
  violationsCount?: number;
  lang?: string;
}

export interface UveysHealthStatus {
  ok: boolean;
  aiConfigured: boolean;
  chatAvailable?: boolean;
  retryAfterMs?: number;
  webSearchEnabled: boolean;
}

export interface UveysBrainResponse {
  ok: true;
  text: string;
  badge: string;
  respondedAtMs: number;
}

export interface UveysWebSearchResponse {
  ok: true;
  answer: string;
  sources: UveysWebSource[];
  blockedCount: number;
  query: string;
  searchedAtMs: number;
  badge: string;
}

export interface UveysServerError {
  ok: false;
  code:
    | 'OFFLINE'
    | 'TIMEOUT'
    | 'NOT_CONFIGURED'
    | 'HEBREW_BLOCKED'
    | 'RATE_LIMIT'
    | 'NO_RESULTS'
    | 'INVALID_INPUT'
    | 'SERVER_ERROR';
  message: string;
  retryAfterMs?: number;
}

const REQUEST_TIMEOUT_MS = 32_000;

async function postJson<T>(
  path: string,
  body: Record<string, unknown>
): Promise<T | UveysServerError> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      code: 'OFFLINE',
      message:
        'İnternet bağlantısı yoxdur. Şəbəkə bağlantısını yoxlayıb yenidən cəhd edin — uydurma nəticə göstərilmir.',
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => null)) as
      | (T & { ok?: boolean })
      | { ok?: false; code?: UveysServerError['code']; message?: string; retryAfterMs?: number }
      | null;

    if (!res.ok || !data || data.ok === false) {
      return {
        ok: false,
        code: (data && 'code' in data && data.code) || 'SERVER_ERROR',
        message:
          (data && 'message' in data && data.message) ||
          'Server sorğunu tamamlaya bilmədi. Zəhmət olmasa bir az sonra yenidən yoxlayın.',
        retryAfterMs:
          data && 'retryAfterMs' in data && typeof data.retryAfterMs === 'number'
            ? data.retryAfterMs
            : undefined,
      };
    }

    return data as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        ok: false,
        code: 'TIMEOUT',
        message: 'Sorğu çox uzun çəkdi (vaxt bitdi). Sualı bir az qısa yazıb yenidən yoxlayın.',
      };
    }
    return {
      ok: false,
      code: 'OFFLINE',
      message:
        'Serverə qoşulmaq mümkün olmadı. İnternet bağlantısını yoxlayın — uydurma məlumat göstərilmir.',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchUveysHealth(): Promise<UveysHealthStatus | null> {
  try {
    const res = await fetch('/api/uveys/health', { method: 'GET' });
    if (!res.ok) return null;
    return (await res.json()) as UveysHealthStatus;
  } catch {
    return null;
  }
}

export type UveysAiMode = 'general' | 'code' | 'script' | 'translate' | 'study' | 'deep';

export interface UveysImageAttachment {
  mimeType: string;
  dataBase64: string;
}

export async function askUveysBrain(payload: {
  message: string;
  history: UveysHistoryTurn[];
  preferredLang?: string;
  mode?: UveysAiMode;
  image?: UveysImageAttachment;
  appContext?: UveysAppContext;
}): Promise<UveysBrainResponse | UveysServerError> {
  return postJson<UveysBrainResponse>('/api/uveys/chat', payload);
}

export async function streamUveysBrain(
  payload: {
    message: string;
    history: UveysHistoryTurn[];
    preferredLang?: string;
    mode?: UveysAiMode;
    image?: UveysImageAttachment;
    appContext?: UveysAppContext;
  },
  callbacks: {
    onDelta: (chunk: string, fullText: string) => void;
    signal?: AbortSignal;
  }
): Promise<
  | { ok: true; text: string; truncated: boolean; badge: string; aborted?: boolean }
  | UveysServerError
> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      code: 'OFFLINE',
      message:
        'İnternet bağlantısı yoxdur. Şəbəkə bağlantısını yoxlayıb yenidən cəhd edin.',
    };
  }

  let res: Response;
  try {
    res = await fetch('/api/uveys/chat-stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: callbacks.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: true, text: '', truncated: false, badge: 'UveysAI', aborted: true };
    }
    return {
      ok: false,
      code: 'OFFLINE',
      message: 'Serverə qoşulmaq mümkün olmadı.',
    };
  }

  if (!res.ok) {
    const errData = (await res.json().catch(() => null)) as {
      code?: UveysServerError['code'];
      message?: string;
      retryAfterMs?: number;
    } | null;
    return {
      ok: false,
      code: errData?.code || 'SERVER_ERROR',
      message: errData?.message || 'Axın cavabı başlatmaq alınmadı.',
      retryAfterMs: errData?.retryAfterMs,
    };
  }

  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('text/event-stream') || !res.body) {
    return {
      ok: false,
      code: 'SERVER_ERROR',
      message: 'Axın rejimi dəstəklənmir.',
    };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  let truncated = false;
  let badge = 'UveysAI';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split('\n\n');
      buffer = parts.pop() ?? '';

      for (const block of parts) {
        const line = block
          .split('\n')
          .find((l) => l.startsWith('data:'));
        if (!line) continue;
        const rawJson = line.slice(5).trim();
        if (!rawJson) continue;
        let evt: {
          type?: string;
          text?: string;
          truncated?: boolean;
          badge?: string;
          code?: UveysServerError['code'];
          message?: string;
          retryAfterMs?: number;
        };
        try {
          evt = JSON.parse(rawJson);
        } catch {
          continue;
        }
        if (evt.type === 'delta' && evt.text) {
          fullText += evt.text;
          callbacks.onDelta(evt.text, fullText);
        } else if (evt.type === 'done') {
          truncated = Boolean(evt.truncated);
          if (evt.badge) badge = evt.badge;
        } else if (evt.type === 'error') {
          if (fullText) {
            return { ok: true, text: fullText, truncated: true, badge };
          }
          return {
            ok: false,
            code: evt.code || 'SERVER_ERROR',
            message: evt.message || 'Cavab zamanı xəta baş verdi.',
            retryAfterMs: evt.retryAfterMs,
          };
        }
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: true, text: fullText, truncated: false, badge, aborted: true };
    }
    if (fullText) {
      return { ok: true, text: fullText, truncated: true, badge };
    }
    return {
      ok: false,
      code: 'SERVER_ERROR',
      message: 'Axın zamanı bağlantı kəsildi.',
    };
  }

  if (!fullText.trim()) {
    return { ok: false, code: 'SERVER_ERROR', message: 'Boş cavab alındı.' };
  }
  return { ok: true, text: fullText, truncated, badge };
}

export async function searchUveysWeb(payload: {
  query: string;
  history: UveysHistoryTurn[];
  preferredLang?: string;
}): Promise<UveysWebSearchResponse | UveysServerError> {
  return postJson<UveysWebSearchResponse>('/api/uveys/search', payload);
}

/**
 * Detects whether a user prompt is asking for live/fresh/web information
 * that should trigger real Google Search grounding automatically.
 */
export function shouldAutoSearchWeb(rawText: string): boolean {
  const text = rawText.trim().toLowerCase();
  if (!text) return false;
  if (
    /^(axtar|axtarış|axtaris|internetdə axtar|internetde axtar|google|web search|search)\s*[:\-–]/i.test(
      text
    )
  ) {
    return true;
  }
  // Never route pure arithmetic (even with 2025/2026) to live web search
  if (
    /^[\d\s+\-*/%^():.,=√?]+$/.test(text) ||
    /^[\d\s+\-*/%^():.,=√]+\s*(?:ne[çc][əe]\s*(?:edir|dir)|el[əe]yir|edir|equal|equals|kaç|сколько)[!?.:\s]*$/i.test(
      text
    )
  ) {
    return false;
  }
  return /(internetd[əe]\s*axtar|real\s*vaxt|son\s*x[əe]b[əe]r|[əe]n\s*yeni\s*x[əe]b[əe]r|yeni\s*x[əe]b[əe]r|g[üu]nc[əe]l\s*x[əe]b[əe]r|x[əe]b[əe]rl[əe]r|son\s*d[əe]qiq[əe]|bu\s*g[üu]n|bu\s*il|d[üu]n[əe]n|haz[ıi]rda\s+kim|haz[ıi]rk[ıi]\s+(?:prezident|kansler|ba[şs]\s*nazir)|indi\s*hava|hava\s*proqnozu|hava\s*ne[çc][əe]|hava\s*durumu|valyuta\s*m[əe]z[əe]nn[əe]|m[əe]z[əe]nn[əe]|dollar[ıi]n\s*kursu|evro\s*kursu|kurs[ıi]?\s*ne[çc][əe]|qiym[əe]ti?\s*ne[çc][əe]|aktual\s*m[əe]lumat|mat[çc]\s*hesab|oyun\s*hesab|kim\s*qazand[ıi]|son\s*n[əe]tic[əe]|son\s*v[əe]ziyy[əe]t|2025|2026|2027|gta\s*(?:6|vi)|iphone\s*18|s26\s*ultra|cop\s*31|d[çc][\s\-]*2026|latest\s*news|breaking\s*news|today'?s?\s*news|news\s*today|what\s*happened\s*today|son\s*dakika|haberler|g[üu]ncel\s*haber|weather\s*in|exchange\s*rate|current\s*price|live\s*score|погода\s+в|последние\s+новости|свежие\s+новости|сегодняшние\s+новости|курс\s+доллара|أخبار\s+اليوم|آخر\s+الأخبار|noticias\s+de\s+hoy|aktuelle\s+nachrichten)/i.test(
    text
  );
}

/**
 * Detects explicit user requests to search the web (e.g. "axtar: ...").
 */
export function isExplicitWebSearch(rawText: string): boolean {
  const text = rawText.trim().toLowerCase();
  if (!text) return false;
  return /^(axtar|axtarış|axtaris|internetdə axtar|internetde axtar|google|web search|search)\s*[:\-–]/i.test(
    text
  );
}

/**
 * Returns true for greetings, multi-word casual chat, creative writing, coding,
 * translation, identity questions, or pure math so always-on internet search
 * doesn't pollute normal conversation with unrelated web links.
 */
export function isNonSearchChatMessage(rawText: string): boolean {
  const t = rawText.trim().toLowerCase();
  if (!t) return true;
  if (isExplicitWebSearch(t) || shouldAutoSearchWeb(t)) return false;
  // Pure arithmetic, powers, roots, percentages, colon division & AZ math phrasing
  if (/^[\d\s+\-*/%^():.,=√?]+$/.test(t)) return true;
  if (
    /^[\d\s+\-*/%^():.,=√]+\s*(?:ne[çc][əe]\s*(?:edir|dir)|el[əe]yir|edir|equal|equals|kaç|сколько)[!?.:\s]*$/i.test(
      t
    )
  ) {
    return true;
  }
  if (
    /(?:\d+\s*(?:[-–]?(?:[üu]n|in|nin|nun))?\s*\d+(?:[.,]\d+)?\s*%|\d+(?:[.,]\d+)?\s*%\s*(?:of|\d+)|kvadrat\s*k[öo]k|k[öo]kalt[ıi]|sqrt\s*\d|\d+\s*(?:[-–]?(?:in|un|nin|nun))?\s*(?:kvadrat[ıi]|kubu)|(?:^|\s)\d+\s*(?:vur|b[öo]l|[üu]st[əe]g[əe]l|[çc][ıi]x)\s*\d+)/i.test(
      t
    )
  ) {
    return true;
  }
  // Non-currency unit conversions (live currency/FX queries keep using web search)
  if (
    /\b\d+(?:[.,]\d+)?\s*(?:km|kilometr|m|metr|cm|sm|santimetr|kg|kq|kilo|kiloqram|q|g|qram|mil|saat|d[əe]q|d[əe]qiq[əe]|san|saniy[əe]|gb|qb|mb|selsi|farenheyt)\s+(?:ne[çc][əe]|to|in|->|=)?\s*(?:km|kilometr|m|metr|cm|sm|santimetr|kg|kq|kilo|kiloqram|q|g|qram|mil|saat|d[əe]q|d[əe]qiq[əe]|san|saniy[əe]|gb|qb|mb|selsi|farenheyt)(?:dir|d[ıi]r|dur|d[üu]r|[ıiuüəa])?/i.test(
      t
    ) &&
    !/(dollar|usd|evro|avro|eur|manat|azn|m[əe]z[əe]nn[əe]|kurs)/i.test(t)
  ) {
    return true;
  }
  // Single-word or multi-word greetings / casual chat / thanks / farewells
  if (
    /^(?:salam|salamlar|sabah[ıi]n\s*xeyir|ax[şs]am[ıi]n\s*xeyir|g[üu]nortan\s*xeyir|h[əe]r\s*vaxt[ıi]n\s*xeyir|nec[əe]s[əe]n|nec[əe]siz|n[əe]\s*var\s*n[əe]\s*yox|yax[şs][ıi]yam|pis\s*deyil[əe]m|sa[ğg]\s*ol|t[əe][şs][əe]kk[üu]r|minn[əe]tdaram|h[əe]l[əe]lik|g[öo]r[üu][şs][əe]rik|hi|hello|hey|how\s+are\s+you|good\s+morning|good\s+evening|thanks|thank\s+you|bye|merhaba|selam|nas[ıi]ls[ıi]n|te[şs]ekk[üu]r|привет|здравствуй|как\s+дела|спасибо|пока|dost|dostum|uveysai|uveys|ai|əla|ela|ok|tamam|bəli|beli|xeyr|yox)[,!?.:\s]*$/i.test(
      t
    )
  ) {
    return true;
  }
  if (
    /^(?:salam|merhaba|hi|hello|hey|привет)[\s,!?.]+(?:nec[əe]s[əe]n|nec[əe]siz|nas[ıi]ls[ıi]n|how\s+are\s+you|как\s+дела|n[əe]\s*var\s*n[əe]\s*yox|işlər\s*necə|dostum|uveysai|uveys|k[öo]m[əe]k\s*et|m[əe]n[əe]\s*k[öo]m[əe]k\s*et|ad[ıi]n\s*n[əe]dir|s[əe]n\s*kims[əe]n)[!?.:\s]*$/i.test(
      t
    )
  ) {
    return true;
  }
  // Questions purely about UveysAI itself (including creation date 01.01.2027) or the user's memory
  if (
    /(ad[ıi]n\s*n[əe]dir|s[əe]n\s*kims[əe]n|n[əe]\s*vaxt\s*(?:qurul|yaran|yarad[ıi]l)|qurulma\s*tarix|yaranma\s*tarix|when\s+were\s+you\s+(?:created|built)|ne\s+zaman\s+kuruldun|kim\s*d[üu]z[əe]ldib|n[əe]\s*ed[əe]\s*bil[əe]rs[əe]n|what\s+is\s+your\s+name|who\s+are\s+you|как\s+тебя\s+зовут|когда\s+ты\s+(?:был\s+)?создан|[əe]vv[əe]lki\s*mesaj|bayaq\s*n[əe]\s*dedim|yuxar[ıi]da\s*n[əe]\s*yazd[ıi]m|m[əe]nim\s*ad[ıi]m\s*n[əe]dir)/i.test(
      t
    )
  ) {
    return true;
  }
  // Dictionary meanings, AZ/EN translations, classic logic puzzles, alphabet, science/tech definitions
  if (
    /(?:ingilisc[əe]|az[əe]rbaycanca|rusca|t[üu]rkc[əe]|frans[ıi]zca|almanca|m[əe]nas[ıi]\s*n[əe]dir|n[əe]\s*dem[əe]kdir|pamb[ıi]q.*d[əe]mir|d[əe]mir.*pamb[ıi]q|a[ğg]acda\s*\d+\s*qu[şs]|\d+\s*qarda[şs][ıi]n.*bac[ıi]|ne[çc][əe]\s*ayda\s*28\s*g[üu]n|[əe]lifbas[ıi]nda|ne[çc][əe]\s*h[əe]rf\s*var|kimy[əe]vi\s*formulu|suyun\s*formulu|s[üu]ni\s*intellekt\s*n[əe]dir|\bram\s*n[əe]dir|\bcpu\s*n[əe]dir|fotosintez\s*n[əe]dir)/i.test(
      t
    )
  ) {
    return true;
  }
  // Creative writing, coding, translations, letters, ideas, passwords, help
  if (
    /(?:[şs]eir|[şs]er|hekay[əe]|na[ğg][ıi]l|m[əe]ktub|mesaj\s*yaz|in[şs]a|kod\s*yaz|proqram\s*yaz|script\s*yaz|\b(?:html|css|javascript|typescript|python|java|c\+\+|sql|react|node\.?js)\b|t[əe]rc[üu]m[əe]|translate|çevir|cevir|şifr[əe]\s*yarat|sifre\s*yarat|parol\s*yarat|ideya\s*ver|plan\s*qur|x[üu]las[əe]\s*et|d[üu]z[əe]lt\s*bu\s*m[əe]tni|m[əe]n[əe]\s*k[öo]m[əe]k|zarafat|anekdot|tapmaca|davam\s*et|daha\s*[əe]trafl[ıi])/i.test(
      t
    )
  ) {
    return true;
  }
  return false;
}
