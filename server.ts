import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import {
  handleGetAccountAbout,
  handleRecoveryCodeLogin,
  handleRevealRecoveryCode,
  handleUpdateAccountAbout,
} from './server-recovery.js';
import {
  handleMediaStream,
  handleMediaUpload,
  handleMediaUploadChunk,
  handleMediaUploadComplete,
  handleMediaUploadInit,
} from './server-media.js';
import {
  handleMapLive,
  handleMapNearby,
  handleMapRadar30d,
  handleMapReverse,
  handleMapRoute,
  handleMapSearch,
} from './server-map.js';
import {
  handleCallEvents,
  handleCallHangup,
  handleCallInvite,
  handleCallSignal,
  handleGetMyPhone,
  handleGetUserPhone,
  handleSetMyPhone,
} from './server-calls.js';
import {
  handleGenerateUveysVideo,
  handleGetUveysVideoQuota,
  handleStreamUveysVideo,
} from './server-uveys-video.js';
import {
  handleAdminDeleteAccount,
  handleAdminOverview,
  handleAdminSendWarning,
  handleUmailChangePassword,
  handleUmailClaimAddress,
  handleUmailDelete,
  handleUmailGetMailbox,
  handleUmailLogin,
  handleUmailMarkRead,
  handleUmailRegister,
  handleUmailSend,
  resolveUmailCallerFromToken,
} from './server-umail.js';
import { registerExtraTokenResolver } from './server-recovery.js';

registerExtraTokenResolver(resolveUmailCallerFromToken);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

// Resilient free-tier Interactions API model chain (no paid key required).
// Paid models (gemini-4-neon, gemini-4-carbon, gemini-4-argon) are NOT enabled
// without explicit user approval.
interface ModelCandidate {
  id: string;
  thinkingLevel: 'minimal' | 'low' | 'medium' | 'high';
}

const FREE_MODEL_CHAIN: ModelCandidate[] = [
  { id: 'gemini-helium', thinkingLevel: 'low' },
  { id: 'gemini-4-hydrogen', thinkingLevel: 'low' },
  { id: 'gemini-3.5-flash-lite', thinkingLevel: 'low' },
];

function getAvailableModelsForMode(mode: UveysAiMode): ModelCandidate[] {
  const avail = getAvailableModels();
  if (mode === 'deep') {
    const rank: Record<string, number> = {
      'gemini-4-hydrogen': 0,
      'gemini-helium': 1,
      'gemini-3.5-flash-lite': 2,
    };
    return [...avail].sort((a, b) => (rank[a.id] ?? 9) - (rank[b.id] ?? 9));
  }
  return avail;
}

type UveysAiMode = 'general' | 'code' | 'script' | 'translate' | 'study' | 'deep';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

interface ValidatedImagePart {
  mimeType: string;
  dataBase64: string;
}

function parseUveysMode(raw: unknown): UveysAiMode {
  if (
    raw === 'code' ||
    raw === 'script' ||
    raw === 'translate' ||
    raw === 'study' ||
    raw === 'deep'
  ) {
    return raw;
  }
  return 'general';
}

function parseImageAttachment(raw: unknown): ValidatedImagePart | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as { mimeType?: unknown; dataBase64?: unknown };
  const mimeType = typeof obj.mimeType === 'string' ? obj.mimeType.trim().toLowerCase() : '';
  const dataBase64 = typeof obj.dataBase64 === 'string' ? obj.dataBase64.trim() : '';
  if (!ALLOWED_IMAGE_MIMES.has(mimeType) || !dataBase64) return null;
  // Cap base64 size (~4.5 MB raw image max)
  if (dataBase64.length > 6_000_000) return null;
  if (!/^[A-Za-z0-9+/=]+$/.test(dataBase64.slice(0, 200))) return null;
  return { mimeType, dataBase64 };
}

function buildModeConfig(mode: UveysAiMode): {
  thinkingLevel: 'low' | 'medium';
  maxOutputTokens: number;
  modeDirective: string;
} {
  switch (mode) {
    case 'deep':
      return {
        thinkingLevel: 'medium',
        maxOutputTokens: 6144,
        modeDirective:
          'REJİM — DƏRİN ANALİZ: Məsələni bütün tərəfləri ilə dərindən düşün, fərqli baxış bucaqlarını müqayisə et, səbəb-nəticə əlaqələrini aydın göstər, strukturlu başlıqlar, cədvəl (lazım olanda) və praktik yekun tövsiyə ver.',
      };
    case 'code':
      return {
        thinkingLevel: 'medium',
        maxOutputTokens: 6144,
        modeDirective:
          'REJİM — BAŞ PROQRAMÇI: Təmiz, müasir, təhlükəsiz və dərhal işləyən kod yaz. Kodu səliqəli kod bloklarında ver, xəta/səbəbləri dəqiq izah et və edge-case-ləri nəzərə al.',
      };
    case 'script':
      return {
        thinkingLevel: 'low',
        maxOutputTokens: 4096,
        modeDirective:
          'REJİM — VİDEO SSENARİ & KREATİV: Güclü ilk 3 saniyəlik "hook", axıcı kadr-kadr ssenari, səsləndirmə mətni, viral başlıqlar və aktual hashtaglar hazırla.',
      };
    case 'translate':
      return {
        thinkingLevel: 'low',
        maxOutputTokens: 4096,
        modeDirective:
          'REJİM — PEŞƏKAR TƏRCÜMƏÇİ: Mətnin mənasını, tonunu və mədəni nüanslarını tam qoruyaraq təbii, qrammatik qüsursuz tərcümə et. Lazım olanda alternativ ifadə təklif et.',
      };
    case 'study':
      return {
        thinkingLevel: 'low',
        maxOutputTokens: 4096,
        modeDirective:
          'REJİM — ŞƏXSİ MÜƏLLİM: Mövzunu sıfırdan, sadə dildə, gündəlik həyat nümunələri və addım-addım mərhələlərlə izah et. Sonda öyrənəni yoxlamaq üçün qısa 1–2 sual ver.',
      };
    default:
      return {
        thinkingLevel: 'low',
        maxOutputTokens: 4096,
        modeDirective:
          'REJİM — ÜMUMİ AĞILLI KÖMƏKÇİ: Səmimi, çox bilikli, dəqiq və yaradıcı ol; sualın mürəkkəbliyinə uyğun optimal uzunluqda cavab ver.',
      };
  }
}

function buildInteractionInput(
  textPrompt: string,
  image?: ValidatedImagePart | null
): string | Array<{ type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }> {
  if (!image) return textPrompt;
  return [
    { type: 'image', mime_type: image.mimeType, data: image.dataBase64 },
    { type: 'text', text: textPrompt },
  ];
}

// Independent per-model cooldowns so one model's 429/503 never blocks the others
const modelCooldowns = new Map<string, number>();
let groundingQuotaCooldownUntilMs = 0;
const GROUNDING_COOLDOWN_MS = 15 * 60 * 1000;
const DEFAULT_RATE_LIMIT_COOLDOWN_MS = 5 * 60 * 1000;
const HIGH_DEMAND_COOLDOWN_MS = 3 * 60 * 1000;
const DAILY_QUOTA_FALLBACK_COOLDOWN_MS = 6 * 60 * 60 * 1000;

function parseRetryCooldownMs(rawMsg: string): number {
  const retryMatch = rawMsg.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
  if (retryMatch && (retryMatch[1] || retryMatch[2] || retryMatch[3])) {
    const hours = Number(retryMatch[1] || 0);
    const mins = Number(retryMatch[2] || 0);
    const secs = Number(retryMatch[3] || 0);
    const totalMs = (hours * 3600 + mins * 60 + secs) * 1000;
    if (Number.isFinite(totalMs) && totalMs > 0) {
      return Math.min(Math.max(totalMs, 60_000), 18 * 60 * 60 * 1000);
    }
  }
  if (/per day|daily/i.test(rawMsg)) return DAILY_QUOTA_FALLBACK_COOLDOWN_MS;
  if (/high demand|overloaded|503/i.test(rawMsg)) return HIGH_DEMAND_COOLDOWN_MS;
  return DEFAULT_RATE_LIMIT_COOLDOWN_MS;
}

function setModelCooldown(modelId: string, rawMsg: string): number {
  const cooldownMs = parseRetryCooldownMs(rawMsg);
  const existing = modelCooldowns.get(modelId) ?? 0;
  const until = Math.max(existing, Date.now() + cooldownMs);
  modelCooldowns.set(modelId, until);
  if (Date.now() >= existing) {
    console.warn(
      `[UveysAI cooldown] ${modelId} paused for ${Math.round(cooldownMs / 60_000)} min (automatic fallback active).`
    );
  }
  return Math.max(0, until - Date.now());
}

function getAvailableModels(): ModelCandidate[] {
  const now = Date.now();
  return FREE_MODEL_CHAIN.filter((m) => now >= (modelCooldowns.get(m.id) ?? 0));
}

function getEarliestRetryAfterMs(): number {
  const now = Date.now();
  const avail = getAvailableModels();
  if (avail.length > 0) return 0;
  let minRemaining = DEFAULT_RATE_LIMIT_COOLDOWN_MS;
  for (const m of FREE_MODEL_CHAIN) {
    const rem = Math.max(0, (modelCooldowns.get(m.id) ?? now) - now);
    if (rem > 0 && rem < minRemaining) minRemaining = rem;
  }
  return minRemaining;
}

function fixStrayCyrillicHomoglyphs(text: string): string {
  // Replace rare stray Cyrillic vowels embedded inside Latin/Azerbaijani words (e.g. "gündəmdө" -> "gündəmdö")
  const latin = '[A-Za-zəğıöüçşƏĞİÖÜÇŞ]';
  return text
    .replace(new RegExp(`(${latin})ө(${latin})`, 'g'), '$1ö$2')
    .replace(new RegExp(`(${latin})Ө(${latin})`, 'g'), '$1Ö$2')
    .replace(new RegExp(`(${latin})ә(${latin})`, 'g'), '$1ə$2')
    .replace(new RegExp(`(${latin})Ә(${latin})`, 'g'), '$1Ə$2')
    .replace(new RegExp(`(${latin})і(${latin})`, 'g'), '$1i$2');
}

// Convert noisy raw LaTeX notation like $H_2O$ or $2^3$ to clean Unicode for chat display
function sanitizeModelOutput(raw: string): string {
  const subs: Record<string, string> = {
    '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
    '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  };
  const sups: Record<string, string> = {
    '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
    '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  };
  const cleaned = raw
    .replace(/\r\n/g, '\n')
    .replace(/\$([A-Za-z0-9_^{}+\-=/×÷\s.,]+)\$/g, (_m, expr: string) => {
      return expr
        .replace(/_\{?(\d+)\}?/g, (_s, digits: string) =>
          digits.split('').map((d) => subs[d] || d).join('')
        )
        .replace(/\^\{?(\d+)\}?/g, (_s, digits: string) =>
          digits.split('').map((d) => sups[d] || d).join('')
        )
        .replace(/\\times/g, '×')
        .replace(/\\div/g, '÷')
        .replace(/\\approx/g, '≈')
        .trim();
    })
    .replace(/\s*\[\d+(?:\s*,\s*\d+)*\]/g, '')
    .trim();
  return fixStrayCyrillicHomoglyphs(cleaned);
}

const WMO_AZ: Record<number, string> = {
  0: 'Açıq və günəşli',
  1: 'Əsasən açıq',
  2: 'Dəyişkən buludlu',
  3: 'Buludlu',
  45: 'Dumanlı',
  48: 'Şaxtalı duman',
  51: 'Zəif çiskin',
  53: 'Orta çiskin',
  55: 'Güclü çiskin',
  61: 'Zəif yağış',
  63: 'Yağışlı',
  65: 'Güclü yağış',
  71: 'Zəif qar',
  73: 'Qarlı',
  75: 'Güclü qar',
  80: 'Qısamüddətli yağış',
  81: 'Leysan yağış',
  82: 'Güclü leysan',
  85: 'Qar leysanı',
  86: 'Güclü qar leysanı',
  95: 'İldırımlı yağış',
  96: 'Dolu ilə ildırım',
  99: 'Güclü dolu və ildırım',
};

const KNOWN_CITY_ALIASES: Array<{ stem: RegExp; search: string; label: string }> = [
  { stem: /(?:^|[\s,.;:!?])bak[ıiu](?:da|də|ya|yə|nın|nin)?(?=$|[\s,.;:!?])/i, search: 'Baku', label: 'Bakı' },
  { stem: /(?:^|[\s,.;:!?])g[əe]nc[əe](?:d[əe]|y[əe]|nin)?(?=$|[\s,.;:!?])/i, search: 'Ganja', label: 'Gəncə' },
  { stem: /(?:^|[\s,.;:!?])sumqay[ıi]t(?:da|a|ın)?(?=$|[\s,.;:!?])/i, search: 'Sumqayit', label: 'Sumqayıt' },
  { stem: /(?:^|[\s,.;:!?])[şs][əe]ki(?:d[əe]|y[əe]|nin)?(?=$|[\s,.;:!?])/i, search: 'Shaki', label: 'Şəki' },
  { stem: /(?:^|[\s,.;:!?])quba(?:da|ya|nın)?(?=$|[\s,.;:!?])/i, search: 'Quba', label: 'Quba' },
  { stem: /(?:^|[\s,.;:!?])q[əe]b[əe]l[əe](?:d[əe]|y[əe]|nin)?(?=$|[\s,.;:!?])/i, search: 'Qabala', label: 'Qəbələ' },
  { stem: /(?:^|[\s,.;:!?])l[əe]nk[əe]ran(?:da|a|ın)?(?=$|[\s,.;:!?])/i, search: 'Lankaran', label: 'Lənkəran' },
  { stem: /(?:^|[\s,.;:!?])nax[çc][ıi]van(?:da|a|ın)?(?=$|[\s,.;:!?])/i, search: 'Nakhchivan', label: 'Naxçıvan' },
  { stem: /(?:^|[\s,.;:!?])[şs][əe]mkir(?:d[əe]|ə|in)?(?=$|[\s,.;:!?])/i, search: 'Shamkir', label: 'Şəmkir' },
  { stem: /(?:^|[\s,.;:!?])ming[əe][çc]evir(?:d[əe]|ə|in)?(?=$|[\s,.;:!?])/i, search: 'Mingachevir', label: 'Mingəçevir' },
  { stem: /(?:^|[\s,.;:!?])[şs]u[şs]a(?:da|ya|nın)?(?=$|[\s,.;:!?])/i, search: 'Shusha', label: 'Şuşa' },
  { stem: /(?:^|[\s,.;:!?])xank[əe]ndi(?:d[əe]|n[əe]|nin)?(?=$|[\s,.;:!?])/i, search: 'Khankendi', label: 'Xankəndi' },
  { stem: /(?:^|[\s,.;:!?])[iı]stanbul(?:da|a|un)?(?=$|[\s,.;:!?])/i, search: 'Istanbul', label: 'İstanbul' },
  { stem: /(?:^|[\s,.;:!?])ankara(?:da|ya|nın)?(?=$|[\s,.;:!?])/i, search: 'Ankara', label: 'Ankara' },
  { stem: /(?:^|[\s,.;:!?])[iı]zmir(?:d[əe]|e|in)?(?=$|[\s,.;:!?])/i, search: 'Izmir', label: 'İzmir' },
  { stem: /(?:^|[\s,.;:!?])(?:moskva(?:da|ya|nın)?|москв[еауы])(?=$|[\s,.;:!?])/i, search: 'Moscow', label: 'Moskva' },
  { stem: /(?:^|[\s,.;:!?])london(?:da|a|un)?(?=$|[\s,.;:!?])/i, search: 'London', label: 'London' },
  { stem: /(?:^|[\s,.;:!?])paris(?:d[əe]|ə|in)?(?=$|[\s,.;:!?])/i, search: 'Paris', label: 'Paris' },
  { stem: /(?:^|[\s,.;:!?])berlin(?:d[əe]|ə|in)?(?=$|[\s,.;:!?])/i, search: 'Berlin', label: 'Berlin' },
  { stem: /(?:^|[\s,.;:!?])(?:dubay(?:da|a|ın)?|dubai)(?=$|[\s,.;:!?])/i, search: 'Dubai', label: 'Dubay' },
  { stem: /(?:^|[\s,.;:!?])(?:tiflis(?:d[əe]|ə|in)?|tbilisi)(?=$|[\s,.;:!?])/i, search: 'Tbilisi', label: 'Tbilisi' },
];

function isWeatherQuery(query: string): boolean {
  const q = query.trim().toLowerCase();
  if (/(hava\s*liman|hava\s*q[üu]vv|hava\s*[şs]ar|hava\s*yast|hava\s*yol|hava\s*h[üu]cum|hava\s*kirlil|t[əe]miz\s*hava|[şs]eir|hekay[əe])/i.test(q)) {
    return false;
  }
  if (/(hava\s*(?:nec[əe]|proqnoz|durum|haqq[ıi]nda|ş[əe]rait)|bu\s*g[üu]n\s*hava|sabah\s*hava|indi\s*hava|\bweather\b|forecast|\bпогод[аыу]\b|ne[çc][əe]\s*d[əe]r[əe]c[əe])/i.test(q)) {
    return true;
  }
  const words = q.split(/[\s,.;:!?]+/).filter(Boolean);
  return words.length <= 4 && words.some((w) => /^(?:hava|havas[ıi]|havad[ıi]r)$/i.test(w));
}

async function fetchLiveWeatherAnswer(query: string): Promise<string | null> {
  if (!isWeatherQuery(query)) return null;
  let searchName = 'Baku';
  let displayLabel = 'Bakı';

  const alias = KNOWN_CITY_ALIASES.find((c) => c.stem.test(query));
  if (alias) {
    searchName = alias.search;
    displayLabel = alias.label;
  } else {
    const stripped = query
      .replace(
        /(bu\s*g[üu]n|sabah|indi|hava|proqnozu?|durumu|nec[əe]dir|nec[əe]|haqq[ıi]nda|ş[əe]raiti|olacaq|ne[çc][əe]|d[əe]r[əe]c[əe]|weather|in|today|forecast|погода|в|сегодня|завтра|[?!.,:])/gi,
        ' '
      )
      .replace(/\s+/g, ' ')
      .trim();
    if (stripped.length >= 3 && stripped.length <= 32) {
      searchName = stripped.replace(/(?:də|da|yə|ya|dən|dan)$/i, '');
      displayLabel = searchName;
    }
  }

  try {
    const geoCtrl = new AbortController();
    const geoTimer = setTimeout(() => geoCtrl.abort(), 4500);
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(searchName)}&count=1&language=en&format=json`,
      { signal: geoCtrl.signal }
    );
    clearTimeout(geoTimer);
    if (!geoRes.ok) return null;
    const geoData = (await geoRes.json()) as {
      results?: Array<{ name?: string; country?: string; latitude?: number; longitude?: number }>;
    };
    const hit = geoData.results?.[0];
    if (!hit || typeof hit.latitude !== 'number' || typeof hit.longitude !== 'number') {
      return null;
    }
    const cityTitle = alias ? displayLabel : hit.name || displayLabel;
    const countryPart = hit.country && !alias ? `, ${hit.country}` : '';

    const wxCtrl = new AbortController();
    const wxTimer = setTimeout(() => wxCtrl.abort(), 5000);
    const wxRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${hit.latitude}&longitude=${hit.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=2`,
      { signal: wxCtrl.signal }
    );
    clearTimeout(wxTimer);
    if (!wxRes.ok) return null;
    const wx = (await wxRes.json()) as {
      current?: {
        temperature_2m?: number;
        apparent_temperature?: number;
        relative_humidity_2m?: number;
        precipitation?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
      daily?: {
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: number[];
      };
    };
    const cur = wx.current;
    if (!cur || typeof cur.temperature_2m !== 'number') return null;

    const desc = WMO_AZ[cur.weather_code ?? -1] || 'Dəyişkən hava';
    const temp = Math.round(cur.temperature_2m);
    const feels = typeof cur.apparent_temperature === 'number' ? Math.round(cur.apparent_temperature) : temp;
    const hum = typeof cur.relative_humidity_2m === 'number' ? Math.round(cur.relative_humidity_2m) : null;
    const windKmh = typeof cur.wind_speed_10m === 'number' ? Math.round(cur.wind_speed_10m) : null;
    const hiToday = wx.daily?.temperature_2m_max?.[0];
    const loToday = wx.daily?.temperature_2m_min?.[0];
    const rainProb = wx.daily?.precipitation_probability_max?.[0];
    const hiTom = wx.daily?.temperature_2m_max?.[1];
    const loTom = wx.daily?.temperature_2m_min?.[1];

    const lines = [
      `**${cityTitle}${countryPart} — canlı hava proqnozu**`,
      '',
      `* **Hazırda:** ${temp}°C (hiss edilən ${feels}°C) — ${desc}`,
    ];
    if (typeof loToday === 'number' && typeof hiToday === 'number') {
      lines.push(`* **Bu gün:** ${Math.round(loToday)}°C / ${Math.round(hiToday)}°C`);
    }
    if (hum !== null) lines.push(`* **Rütubət:** ${hum}%`);
    if (windKmh !== null) lines.push(`* **Külək:** ${windKmh} km/saat`);
    if (typeof rainProb === 'number') lines.push(`* **Yağıntı ehtimalı:** ${rainProb}%`);
    if (typeof loTom === 'number' && typeof hiTom === 'number') {
      lines.push(`* **Sabah gözlənilən:** ${Math.round(loTom)}°C / ${Math.round(hiTom)}°C`);
    }
    return lines.join('\n');
  } catch {
    return null;
  }
}

async function generateWithFreeModelChain(
  ai: GoogleGenAI,
  params: {
    systemInstruction: string;
    input: ReturnType<typeof buildInteractionInput>;
    thinkingLevel?: 'low' | 'medium';
    maxOutputTokens?: number;
    timeoutMs?: number;
  }
): Promise<{ text: string; truncated: boolean; modelId: string } | { error: unknown; allCoolingDown: boolean }> {
  const candidates = getAvailableModels();
  if (candidates.length === 0) {
    return { error: new Error('All free-tier models are currently in quota cooldown'), allCoolingDown: true };
  }

  let lastErr: unknown = null;
  for (const candidate of candidates) {
    try {
      const level = params.thinkingLevel || candidate.thinkingLevel;
      const interaction = await ai.interactions.create(
        {
          model: candidate.id,
          system_instruction: params.systemInstruction,
          input: params.input as never,
          generation_config: {
            thinking_level: level,
            max_output_tokens: params.maxOutputTokens ?? 4096,
          },
          store: false,
        },
        { maxRetries: 0, timeout: params.timeoutMs ?? 25_000 }
      );
      const rawText = (interaction.output_text || '').trim();
      if (!rawText) {
        lastErr = new Error(`Empty response from ${candidate.id}`);
        continue;
      }
      const truncated = (interaction as { status?: string }).status === 'incomplete';
      return { text: sanitizeModelOutput(rawText), truncated, modelId: candidate.id };
    } catch (err) {
      lastErr = err;
      const st =
        (err as { status?: number; statusCode?: number })?.status ??
        (err as { statusCode?: number })?.statusCode;
      const rawMsg = String((err as { message?: string })?.message || err);
      if (st === 429 || st === 503 || /quota|rate limit|high demand|overloaded/i.test(rawMsg)) {
        setModelCooldown(candidate.id, rawMsg);
        continue;
      }
      if (st === 401 || st === 403) {
        return { error: err, allCoolingDown: false };
      }
      // Try next free-tier model on transient timeout / 5xx / 400
      continue;
    }
  }
  return { error: lastErr, allCoolingDown: getAvailableModels().length === 0 };
}

function buildUveysSystemInstruction(
  mode: UveysAiMode,
  appCtx: Record<string, unknown>,
  hasImage: boolean
): string {
  const todayStr = new Date().toISOString().slice(0, 10);
  const ctxLine = [
    typeof appCtx.userDisplayName === 'string' && appCtx.userDisplayName
      ? `İstifadəçinin adı: ${appCtx.userDisplayName}`
      : null,
    typeof appCtx.videosCount === 'number' ? `Video sayı: ${appCtx.videosCount}` : null,
    typeof appCtx.shortsCount === 'number' ? `Short sayı: ${appCtx.shortsCount}` : null,
    typeof appCtx.storiesCount === 'number' ? `Hekayə sayı: ${appCtx.storiesCount}` : null,
    typeof appCtx.issuesCount === 'number' ? `Texniki xəta sayı: ${appCtx.issuesCount}` : null,
  ]
    .filter(Boolean)
    .join(' | ');

  const { modeDirective } = buildModeConfig(mode);

  return [
    'Sən UveysAI-san — ismutfagat platformasının son dərəcə ağıllı, dəqiq, yaradıcı və səmimi süni intellekt köməkçisi.',
    `Bugünkü tarix: ${todayStr}.`,
    modeDirective,
    hasImage
      ? 'İstifadəçi sənə ŞƏKİL göndərib: Şəkildəki bütün yazıları, xəta mesajlarını, rəqəmləri, sxemləri və ya obyektləri diqqətlə oxu və konkret, praktik analiz/həll ver.'
      : '',
    'Şəxsi məlumatın (mütləq dəqiq əməl et):',
    '- Qurulma / yaranma tarixin: **01.01.2027**. İstifadəçi "Sən nə vaxt quruldun?", "nə vaxt yaranmısan?", "when were you created?", "ne zaman kuruldun?", "когда ты был создан?" və ya oxşar sual verərsə, həmişə aydın və qısa şəkildə **01.01.2027** cavabını ver.',
    '- Yaradıcın: **Uveys Suleymanov** (`@uveys`).',
    'Güncəl 2025–2026 təsdiqlənmiş bilik xülasəsi (2025 və 2026 artıq keçmiş/cari tarixlərdir — heç vaxt "bilik bazam 2024/2025-də bitir" demə!):',
    '- Dünya liderləri: Azərbaycan — İlham Əliyev; Türkiyə — Rəcəb Tayyib Ərdoğan; ABŞ — Donald Tramp; Almaniya — Fridrix Mers; Böyük Britaniya — Endi Bernhem; İran — Məsud Pezeşkian; Fransa — Emmanuel Makron; Rusiya — Vladimir Putin; Ukrayna — Volodimir Zelenski; Çin — Si Cinpin.',
    '- Azərbaycan–Ermənistan sülh prosesi: 8 avqust 2025-də Vaşinqtonda ABŞ vasitəçiliyi ilə 17 maddəlik sülh sazişi paraflandı və TRIPP nəqliyyat dəhlizi razılaşdırıldı.',
    '- İqlim sammitləri: COP29 (2024, Bakı) · COP30 (2025, Belém) · COP31 (noyabr 2026, Antalya).',
    '- İdman: DÇ-2026 çempionu İspaniya (final: İspaniya 1–0 Argentina, Ferran Torres 106\'). UEFA ÇL: 2024/25 PSG, 2025/26 PSG. Qızıl Top: 2025 Usman Dembele, 2026 Harri Keyn. Bakı F1: 2025 Maks Ferstappen, 2026 Corc Rassell.',
    '- Texnologiya: iPhone 17 (2025), Samsung Galaxy S26 Ultra (2026), iPhone 18 Pro (2026), GTA VI (noyabr 2026).',
    '- Azərbaycan: rəsmi USD/AZN məzənnəsi 1 USD = 1.7000 AZN.',
    'Üslub və keyfiyyət qaydaları:',
    '1. DİL QAYDASI (BÜTÜN DİLLƏR DƏSTƏKLƏNİR): İstifadəçi hansı dildə yazsa (Azərbaycan, Türk, İngilis, Rus, Ərəb, Fars, İspan, Fransız, Alman, İtalyan, Portuqal, Çin, Yapon, Koreya, Hind, Urdu, Gürcü, Qazax, Özbək, Ukrayna, Polyak və istənilən digər dünya dili), HƏMİN DİLDƏ təbii, canlı, axıcı və qrammatik qüsursuz cavab ver. İstifadəçi başqa dilə tərcümə və ya həmin dildə danışmağı istəyərsə dərhal keç.',
    '2. ƏN VACİB QAYDA: Həmişə istifadəçinin ƏN SON sualına BİRBAŞA, dəqiq və tam cavab ver. Heç vaxt özündən başqa sual uydurma, mövzudan yayınma və istifadəçinin sualını cavabsız qoyub əks-sual vermə!',
    '3. QƏTİ QADAĞA: İsrail dilində (ivrit / hebrew / עברית) HEÇ VAXT yazma, cavab vermə və tərcümə etmə. İstənilsə nəzakətlə bu dilin dəstəklənmədiyini bildir.',
    '4. Özün haqqında yalnız "UveysAI" olaraq danış. Heç vaxt daxili platforma, model və ya provayder adlarını çəkmə.',
    '5. Əvvəlcə birbaşa və aydın cavabı ver; sonra başlıqlar, qısa bəndlər, nömrəli addımlar, Markdown cədvəlləri (müqayisələrdə) və ya təmiz kod blokları ilə dərinləşdir.',
    '6. Səhvsiz riyaziyyat, kod və məntiq: Hesablamaları addım-addım yoxla; kodlarda işlək nümunə və qısa izah ver.',
    '7. Dürüstlük: Əmin olmadığın faktı UYDURMA — dəqiq bilmirsənsə açıq bildir.',
    '8. Kontekst: Mövzu dəyişəndə köhnə mövzunu və ya köhnə sualı QƏTİYYƏN təkrarlama — yalnız yeni suala fokuslan.',
    '9. Heç vaxt [1], [2] kimi sitat nömrələri və ya xam linklər yazma. Kimyəvi formullarda LaTeX ($...$) yox, adi Unicode (H₂O, CO₂) işlət.',
    '10. Praktik suallarda (plan, yazı, biznes ideya, xəta düzəlişi, öyrənmə) dərhal tətbiq oluna bilən konkret addımlar ver.',
    ctxLine ? `Hazırkı tətbiq vəziyyəti (yalnız lazım olanda istifadə et): ${ctxLine}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

// ============================================================
// Hebrew / Israeli strict language block (mirrors client guard)
// ============================================================
const HEBREW_SCRIPT_RE = /[\u0590-\u05FF\uFB1D-\uFB4F]/;
const HEBREW_NAME_RE =
  /\b(ivrit\w*|ibrit\w*|ibrani(?:ce|cə|ye|ler)?|hebrew|hebraisch|hebräisch|hebreu|hébreu|hebreo|ebraico|hebraico|hebreeuw\w*|hebrajski|israil\s+dil\w*|israilce|israilcə|israeli\s+lang\w*|yahudi\s+dil\w*|yahudice)\b|иврит\w*|еврейск\w*\s+язык\w*|израильск\w*\s+язык\w*|العبرية|عبرية|عبري|عبراني|لغة\s+إسرائيل|لغة\s+اسرائيل|עברית/i;

function foldBasic(raw: string): string {
  return raw
    .replace(/İ/g, 'i')
    .replace(/\u0307/g, '')
    .toLowerCase()
    .replace(/ə/g, 'e')
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/\s+/g, ' ')
    .trim();
}

function isHebrewBlocked(text: string): boolean {
  if (!text) return false;
  if (HEBREW_SCRIPT_RE.test(text)) return true;
  const folded = foldBasic(text);
  if (HEBREW_NAME_RE.test(text) || HEBREW_NAME_RE.test(folded)) return true;
  if (
    /\bisrail\b/.test(folded) &&
    /\b(dil|danis|konus|yaz|tercume|cevir|speak|talk|translate|язык)\b/.test(folded)
  ) {
    return true;
  }
  return false;
}

const HEBREW_REFUSAL_MSG =
  'UveysAI İsrail dilində (ivrit) danışmır və bu dil dəstəklənmir. İstənilən başqa dildə yaza bilərsiniz (Azərbaycanca, Türkcə, İngiliscə, Rusca, Ərəbcə, Almanca, Fransızca, İspanca və s.).';

// ============================================================
// PII Scrubber (never leak personal identifiers to web search)
// ============================================================
function scrubPiiForSearch(raw: string): string {
  return raw
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, ' ')
    .replace(/\+?\d[\d\s\-()]{7,}\d/g, ' ')
    .replace(/\b[A-Za-z0-9]{24,}\b/g, ' ')
    .replace(/\b(?:FIN|PİN|PIN|şifrə|sifre|password|token)\s*[:=]\s*\S+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ============================================================
// URL Safety & Trust Classifier for Google Search citations
// ============================================================
const TRUSTED_DOMAIN_SUFFIXES = [
  '.gov',
  '.gov.az',
  '.edu',
  '.edu.az',
  'wikipedia.org',
  'azertag.az',
  'president.az',
  'cbar.az',
  'apa.az',
  'report.az',
  'trend.az',
  'bbc.com',
  'bbc.co.uk',
  'reuters.com',
  'apnews.com',
  'theguardian.com',
  'nytimes.com',
  'who.int',
  'un.org',
  'worldbank.org',
  'imf.org',
  'nature.com',
  'science.org',
  'arxiv.org',
  'nasa.gov',
  'esa.int',
  'developer.mozilla.org',
  'docs.github.com',
  'github.com',
  'stackoverflow.com',
  'euronews.com',
  'aljazeera.com',
  'dw.com',
  'aa.com.tr',
  'trthaber.com',
  'uefa.com',
  'fifa.com',
];

const SHORTENER_OR_CAUTION_DOMAINS = new Set([
  'bit.ly',
  'tinyurl.com',
  't.co',
  'goo.gl',
  'ow.ly',
  'is.gd',
  'cutt.ly',
  'rb.gy',
  'shorturl.at',
  'clk.sh',
  'adf.ly',
]);

const UNSAFE_ADULT_RE =
  /\b(pornhub|xvideos|xnxx|xhamster|redtube|youporn|onlyfans|brazzers|chaturbate|stripchat|cam4|bongacams|spankbang|eporner|rule34|hentai|nsfw|xxx|porn|sexvideo|erotic)\b/i;

type TrustLevel = 'trusted' | 'normal' | 'caution';

interface ValidatedWebSource {
  url: string;
  title: string;
  siteName: string;
  snippet?: string;
  date?: string;
  trust: TrustLevel;
  trustNote?: string;
}

function classifyUrl(
  rawUrl: string
): { safe: false } | { safe: true; cleanUrl: string; siteName: string; trust: TrustLevel; trustNote?: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { safe: false };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { safe: false };
  }
  const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (!hostname || !hostname.includes('.')) {
    return { safe: false };
  }
  if (UNSAFE_ADULT_RE.test(hostname) || UNSAFE_ADULT_RE.test(parsed.pathname)) {
    return { safe: false };
  }

  // Flag suspicious characteristics honestly
  const isIpHost = /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname);
  const isPunycode = hostname.includes('xn--');
  const isShortener = SHORTENER_OR_CAUTION_DOMAINS.has(hostname);
  const isHttp = parsed.protocol === 'http:';

  let trust: TrustLevel = 'normal';
  let trustNote: string | undefined;

  if (isIpHost || isPunycode || isShortener || isHttp) {
    trust = 'caution';
    if (isHttp) trustNote = 'Şifrələnməmiş (HTTP) link — diqqətli olun';
    else if (isShortener) trustNote = 'Qısaldılmış link — mənbəyə ehtiyatla yanaşın';
    else if (isPunycode) trustNote = 'Oxşar adlı şübhəli domen ola bilər';
    else trustNote = 'Birbaşa IP ünvanlı mənbə — etibarlılığı yoxlayın';
  } else if (
    TRUSTED_DOMAIN_SUFFIXES.some((s) =>
      s.startsWith('.') ? hostname.endsWith(s) : hostname === s || hostname.endsWith(`.${s}`)
    )
  ) {
    trust = 'trusted';
    trustNote = 'Tanınmış etibarlı mənbə';
  }

  // Readable site name
  const siteParts = hostname.split('.');
  const siteName =
    siteParts.length >= 2
      ? hostname
      : parsed.hostname;

  return { safe: true, cleanUrl: parsed.toString(), siteName, trust, trustNote };
}

function extractDateFromText(snippet: string): string | undefined {
  if (!snippet) return undefined;
  const iso = snippet.match(/\b(20[12]\d-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]))\b/);
  if (iso) return iso[1];

  const dmy = snippet.match(/\b((?:0?[1-9]|[12]\d|3[01])\.(?:0?[1-9]|1[0-2])\.20[12]\d)\b/);
  if (dmy) return dmy[1];

  const azMonth = snippet.match(
    /\b((?:0?[1-9]|[12]\d|3[01])\s+(?:yanvar|fevral|mart|aprel|may|iyun|iyul|avqust|sentyabr|oktyabr|noyabr|dekabr)\s+20[12]\d)\b/i
  );
  if (azMonth) return azMonth[1];

  const enMonth = snippet.match(
    /\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+20[12]\d)\b/i
  );
  if (enMonth) return enMonth[1];

  return undefined;
}

function cleanSnippet(text: string): string | undefined {
  const cleaned = text.replace(/\s+/g, ' ').replace(/\[\d+\]/g, '').trim();
  if (cleaned.length < 18) return undefined;
  return cleaned.length > 220 ? `${cleaned.slice(0, 217).trim()}...` : cleaned;
}

// ============================================================
// Per-IP Rate Limiter
// ============================================================
const rateBuckets = new Map<string, { count: number; resetAtMs: number }>();

function checkRateLimit(req: Request, limit = 30, windowMs = 60_000): boolean {
  const now = Date.now();
  const forwarded = req.headers['x-forwarded-for'];
  const ip =
    (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') ||
    req.socket.remoteAddress ||
    'unknown';

  const existing = rateBuckets.get(ip);
  if (!existing || now > existing.resetAtMs) {
    rateBuckets.set(ip, { count: 1, resetAtMs: now + windowMs });
    if (rateBuckets.size > 500) {
      for (const [k, v] of rateBuckets) {
        if (now > v.resetAtMs) rateBuckets.delete(k);
      }
    }
    return true;
  }
  if (existing.count >= limit) return false;
  existing.count += 1;
  return true;
}

// ============================================================
// Shared GoogleGenAI Client (server-side only)
// ============================================================
function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

interface HistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

function sanitizeHistory(raw: unknown): HistoryTurn[] {
  if (!Array.isArray(raw)) return [];
  const out: HistoryTurn[] = [];
  for (const item of raw.slice(-8)) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as { role?: unknown }).role;
    const text = (item as { text?: unknown }).text;
    if ((role !== 'user' && role !== 'assistant') || typeof text !== 'string') continue;
    const trimmed = text.trim();
    if (!trimmed || isHebrewBlocked(trimmed)) continue;
    out.push({
      role,
      text: trimmed.length > 900 ? `${trimmed.slice(0, 900)}...` : trimmed,
    });
  }
  return out;
}

function formatConversationPrompt(history: HistoryTurn[], currentMessage: string): string {
  if (history.length === 0) return currentMessage;
  const lines = history.map((t) =>
    t.role === 'user' ? `İstifadəçi: ${t.text}` : `UveysAI: ${t.text}`
  );
  return [
    '--- Əvvəlki qısa söhbət (yalnız mövzu davam edirsə istifadə et) ---',
    lines.join('\n'),
    '--- Son ---',
    '',
    `İSTİFADƏÇİNİN İNDİKİ SUALI (MÜTLƏQ BİRBAŞA BUNA CAVAB VER, BAŞQA SUAL VERMƏ):`,
    currentMessage,
  ].join('\n');
}

function mapApiError(err: unknown): { status: number; code: string; message: string } {
  const statusRaw =
    (err as { status?: number; statusCode?: number; code?: number })?.status ??
    (err as { statusCode?: number })?.statusCode;
  const msg = String((err as { message?: string })?.message || '').toLowerCase();

  if (statusRaw === 429 || msg.includes('rate limit') || msg.includes('quota')) {
    return {
      status: 429,
      code: 'RATE_LIMIT',
      message: 'Sorğu limiti müvəqqəti doldu. Zəhmət olmasa bir dəqiqə gözləyib yenidən cəhd edin.',
    };
  }
  if (
    statusRaw === 401 ||
    statusRaw === 403 ||
    msg.includes('api key') ||
    msg.includes('api_key') ||
    msg.includes('permission')
  ) {
    return {
      status: 503,
      code: 'NOT_CONFIGURED',
      message:
        'Server AI açarı aktiv deyil və ya icazə xətası var. Tətbiq mühitində server açarının düzgün qurulduğunu yoxlayın.',
    };
  }
  if (msg.includes('fetch failed') || msg.includes('enotfound') || msg.includes('econnrefused')) {
    return {
      status: 502,
      code: 'SERVER_ERROR',
      message: 'Xarici AI xidmətinə qoşulmaq alınmadı. İnternet bağlantısını yoxlayın.',
    };
  }
  return {
    status: 502,
    code: 'SERVER_ERROR',
    message: 'AI cavabı alınarkən texniki xəta baş verdi. Zəhmət olmasa bir az sonra yenidən yoxlayın.',
  };
}

function extractCitationSources(interaction: unknown): {
  sources: ValidatedWebSource[];
  blockedCount: number;
} {
  const seen = new Set<string>();
  const sources: ValidatedWebSource[] = [];
  let blockedCount = 0;

  const steps = (interaction as { steps?: unknown[] })?.steps;
  if (!Array.isArray(steps)) {
    return { sources, blockedCount };
  }

  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    if ((step as { type?: string }).type !== 'model_output') continue;
    const content = (step as { content?: unknown[] }).content;
    if (!Array.isArray(content)) continue;

    for (const block of content) {
      if (!block || typeof block !== 'object') continue;
      if ((block as { type?: string }).type !== 'text') continue;
      const text = typeof (block as { text?: string }).text === 'string'
        ? (block as { text: string }).text
        : '';
      const annotations = (block as { annotations?: unknown[] }).annotations;
      if (!Array.isArray(annotations)) continue;

      const textBuffer = Buffer.from(text, 'utf8');

      for (const ann of annotations) {
        if (!ann || typeof ann !== 'object') continue;
        if ((ann as { type?: string }).type !== 'url_citation') continue;
        const url = (ann as { url?: unknown }).url;
        if (typeof url !== 'string' || !url.trim()) continue;

        const check = classifyUrl(url.trim());
        if (!check.safe) {
          blockedCount += 1;
          continue;
        }
        if (seen.has(check.cleanUrl)) continue;
        seen.add(check.cleanUrl);

        const rawTitle = typeof (ann as { title?: string }).title === 'string'
          ? (ann as { title: string }).title.trim()
          : '';
        const startIdx = (ann as { start_index?: number }).start_index;
        const endIdx = (ann as { end_index?: number }).end_index;

        let rawSnippet = '';
        if (
          typeof startIdx === 'number' &&
          typeof endIdx === 'number' &&
          endIdx > startIdx &&
          startIdx >= 0 &&
          endIdx <= textBuffer.length + 32
        ) {
          const safeStart = Math.max(0, startIdx - 40);
          const safeEnd = Math.min(textBuffer.length, endIdx + 120);
          rawSnippet = textBuffer.subarray(safeStart, safeEnd).toString('utf8');
        }

        const snippet = cleanSnippet(rawSnippet);
        const date = extractDateFromText(`${rawTitle} ${rawSnippet}`);

        sources.push({
          url: check.cleanUrl,
          title: rawTitle || check.siteName,
          siteName: check.siteName,
          snippet,
          date,
          trust: check.trust,
          trustNote: check.trustNote,
        });
      }
    }
  }

  return { sources: sources.slice(0, 8), blockedCount };
}

// ============================================================
// Live Open-Web Search (Google News RSS + Wikipedia API)
// Used when Google Search grounding hits 429 quota / unavailable.
// Every result is real, dated, safety-filtered, and directly linked.
// ============================================================
function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, n) => {
      const code = Number(n);
      return Number.isFinite(code) && code > 0 && code < 1114111 ? String.fromCodePoint(code) : '';
    })
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatRssDate(rawDate: string): { label: string; ts: number } | null {
  const parsed = Date.parse(rawDate);
  if (!Number.isFinite(parsed)) return null;
  const iso = new Date(parsed).toISOString().slice(0, 10);
  return { label: iso, ts: parsed };
}

interface RankedWebSource extends ValidatedWebSource {
  sortTs: number;
}

async function fetchGoogleNewsRss(
  query: string,
  hl: string,
  gl: string,
  ceid: string,
  maxItems = 4
): Promise<{ sources: RankedWebSource[]; blockedCount: number }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  const sources: RankedWebSource[] = [];
  let blockedCount = 0;

  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=${hl}&gl=${gl}&ceid=${encodeURIComponent(ceid)}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'UveysAI-Search/1.0 (+ismutfagat)' },
    });
    if (!res.ok) return { sources, blockedCount };
    const xml = await res.text();
    const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];

    for (const itemXml of itemMatches.slice(0, maxItems + 3)) {
      if (sources.length >= maxItems) break;
      const rawTitle = (itemXml.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '').trim();
      const rawLink = (itemXml.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || '').trim();
      const rawPubDate = (itemXml.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] || '').trim();
      const sourceMatch = itemXml.match(/<source(?:\s+url="([^"]+)")?>([\s\S]*?)<\/source>/i);
      const sourceUrlAttr = sourceMatch?.[1] || '';
      const rawSourceName = decodeHtmlEntities(sourceMatch?.[2] || '');

      const link = decodeHtmlEntities(rawLink);
      const check = classifyUrl(link);
      if (!check.safe) {
        blockedCount += 1;
        continue;
      }

      // Check publisher domain trust when available
      let trust: TrustLevel = check.trust;
      let trustNote = check.trustNote;
      let siteName = rawSourceName || check.siteName;
      if (sourceUrlAttr) {
        const pubCheck = classifyUrl(sourceUrlAttr);
        if (!pubCheck.safe) {
          blockedCount += 1;
          continue;
        }
        trust = pubCheck.trust;
        trustNote = pubCheck.trustNote;
        if (!rawSourceName) siteName = pubCheck.siteName;
      }

      let title = decodeHtmlEntities(rawTitle);
      if (rawSourceName && title.endsWith(` - ${rawSourceName}`)) {
        title = title.slice(0, -(rawSourceName.length + 3)).trim();
      }
      if (!title || isHebrewBlocked(title) || isHebrewBlocked(siteName)) continue;

      const dateInfo = formatRssDate(decodeHtmlEntities(rawPubDate));
      sources.push({
        url: check.cleanUrl,
        title,
        siteName,
        snippet: dateInfo
          ? `${siteName} — aktual xəbər (${dateInfo.label})`
          : `${siteName} — xəbər mənbəyi`,
        date: dateInfo?.label,
        trust,
        trustNote,
        sortTs: dateInfo?.ts || 0,
      });
    }
  } catch {
    // network error handled honestly by caller
  } finally {
    clearTimeout(timer);
  }
  return { sources, blockedCount };
}

async function fetchWikipediaSearch(
  query: string,
  wikiLang: 'az' | 'en' | 'tr' | 'ru',
  maxItems = 2
): Promise<RankedWebSource[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  const sources: RankedWebSource[] = [];

  try {
    const url = `https://${wikiLang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query
    )}&srlimit=${maxItems}&format=json&utf8=1`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'UveysAI-Search/1.0 (+ismutfagat)' },
    });
    if (!res.ok) return sources;
    const data = (await res.json()) as {
      query?: {
        search?: Array<{
          title?: string;
          snippet?: string;
          timestamp?: string;
        }>;
      };
    };

    for (const item of data.query?.search || []) {
      const title = (item.title || '').trim();
      if (!title || isHebrewBlocked(title)) continue;
      const cleanUrl = `https://${wikiLang}.wikipedia.org/wiki/${encodeURIComponent(
        title.replace(/ /g, '_')
      )}`;
      const snippet = cleanSnippet(decodeHtmlEntities(item.snippet || ''));
      if (snippet && isHebrewBlocked(snippet)) continue;
      const dateInfo = item.timestamp ? formatRssDate(item.timestamp) : null;

      sources.push({
        url: cleanUrl,
        title,
        siteName: `${wikiLang}.wikipedia.org`,
        snippet,
        date: dateInfo?.label,
        trust: 'trusted',
        trustNote: 'Ensiklopediya mənbəyi',
        sortTs: dateInfo?.ts ? Math.min(dateInfo.ts, Date.now() - 86_400_000 * 30) : 0,
      });
    }
  } catch {
    // ignore individual wiki failure
  } finally {
    clearTimeout(timer);
  }
  return sources;
}

async function fetchOpenWebSources(
  query: string,
  preferredLang: string
): Promise<{ sources: ValidatedWebSource[]; blockedCount: number }> {
  const isRu = /[\u0400-\u04FF]/.test(query) || preferredLang === 'ru';
  const isEn = /^[a-zA-Z0-9\s.,?!'"\-:/()]+$/.test(query) && !/[əğıöüçş]/i.test(query);

  const newsTasks = isRu
    ? [
        fetchGoogleNewsRss(query, 'ru', 'RU', 'RU:ru', 4),
        fetchGoogleNewsRss(query, 'en-US', 'US', 'US:en', 2),
      ]
    : isEn
      ? [
          fetchGoogleNewsRss(query, 'en-US', 'US', 'US:en', 5),
        ]
      : [
          fetchGoogleNewsRss(query, 'tr', 'TR', 'TR:tr', 3),
          fetchGoogleNewsRss(query, 'en-US', 'US', 'US:en', 3),
        ];

  const wikiTasks = isRu
    ? [fetchWikipediaSearch(query, 'ru', 2)]
    : isEn
      ? [fetchWikipediaSearch(query, 'en', 2)]
      : [fetchWikipediaSearch(query, 'az', 2), fetchWikipediaSearch(query, 'en', 1)];

  const [newsResults, wikiResults] = await Promise.all([
    Promise.all(newsTasks),
    Promise.all(wikiTasks),
  ]);

  let blockedCount = 0;
  const combined: RankedWebSource[] = [];
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();

  for (const nr of newsResults) {
    blockedCount += nr.blockedCount;
    for (const s of nr.sources) {
      const titleKey = foldBasic(s.title).slice(0, 60);
      if (seenUrls.has(s.url) || seenTitles.has(titleKey)) continue;
      seenUrls.add(s.url);
      seenTitles.add(titleKey);
      combined.push(s);
    }
  }
  for (const wr of wikiResults) {
    for (const s of wr) {
      const titleKey = foldBasic(s.title).slice(0, 60);
      if (seenUrls.has(s.url) || seenTitles.has(titleKey)) continue;
      seenUrls.add(s.url);
      seenTitles.add(titleKey);
      combined.push(s);
    }
  }

  const isNewsQuery = /(x[əe]b[əe]r|news|son\s+x[əe]b[əe]r|aktual|новости|bug[üu]n|d[üu]n[əe]n|g[üu]nd[əe]m)/i.test(
    query
  );
  const newsCount = combined.filter((s) => !s.siteName.endsWith('wikipedia.org')).length;

  // For breaking-news queries, never mix encyclopedia pages whose last-edited timestamp looks like news
  const filtered =
    isNewsQuery && newsCount >= 2
      ? combined.filter((s) => !s.siteName.endsWith('wikipedia.org'))
      : combined;

  // Fresh news articles first, then background reference articles
  filtered.sort((a, b) => b.sortTs - a.sortTs);

  const finalSources: ValidatedWebSource[] = filtered.slice(0, 7).map(({ sortTs: _t, ...rest }) => rest);
  return { sources: finalSources, blockedCount };
}

function buildDirectSourceSummary(query: string, sources: ValidatedWebSource[]): string {
  const cleanPoints: string[] = [];
  const seen = new Set<string>();

  for (const s of sources.slice(0, 6)) {
    const rawText = (s.snippet || s.title || '').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
    const cleaned = rawText
      .replace(/\s*[-–|]\s*[^-–|]{2,35}$/, (tail) => (tail.length < 28 ? '' : tail))
      .replace(/^\d+\.\s*/, '')
      .trim();
    if (!cleaned || cleaned.length < 18) continue;
    const key = foldBasic(cleaned).slice(0, 50);
    if (seen.has(key)) continue;
    seen.add(key);
    cleanPoints.push(cleaned.endsWith('.') || cleaned.endsWith('!') || cleaned.endsWith('?') ? cleaned : `${cleaned}.`);
  }

  if (cleanPoints.length === 0) {
    return `"${query}" mövzusu üzrə hazırda kifayət qədər aydın məlumat əldə edə bilmədim. Sualını bir az daha konkret yazsan, daha dəqiq cavab verə bilərəm.`;
  }

  if (cleanPoints.length === 1) {
    return cleanPoints[0];
  }

  const intro = cleanPoints[0];
  const rest = cleanPoints.slice(1, 4).map((p) => `- ${p}`);
  return [intro, '', ...rest].join('\n');
}

// ============================================================
// Express App Setup
// ============================================================
async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Global video upload (single-shot + chunked raw binary stream) & public HTTP Range (206) streaming
  // Mounted before express.json so binary video streams bypass the 200KB JSON limit
  app.post('/api/media/upload/init', express.json({ limit: '16kb' }), (req: Request, res: Response) => {
    void handleMediaUploadInit(req, res);
  });
  app.put('/api/media/upload/chunk', (req: Request, res: Response) => {
    void handleMediaUploadChunk(req, res);
  });
  app.post('/api/media/upload/complete', express.json({ limit: '16kb' }), (req: Request, res: Response) => {
    void handleMediaUploadComplete(req, res);
  });
  app.post('/api/media/upload', (req: Request, res: Response) => {
    void handleMediaUpload(req, res);
  });
  app.get('/api/media/:fileName', (req: Request, res: Response) => {
    handleMediaStream(req, res);
  });
  app.head('/api/media/:fileName', (req: Request, res: Response) => {
    handleMediaStream(req, res);
  });

  // Larger JSON body limit strictly for UveysAI chat routes so multimodal photo uploads work
  app.use('/api/uveys/chat', express.json({ limit: '6mb' }));
  app.use('/api/uveys/chat-stream', express.json({ limit: '6mb' }));

  app.use(express.json({ limit: '200kb' }));

  // Standard public uptime health check for Cloud Run / Render / Railway (exposes ZERO secrets)
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, status: 'up', timestamp: Date.now() });
  });

  // Truthful capability health check (exposes ZERO secrets)
  app.get('/api/uveys/health', (_req: Request, res: Response) => {
    const aiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
    const availableModels = aiConfigured ? getAvailableModels() : [];
    const retryAfterMs = aiConfigured ? getEarliestRetryAfterMs() : 0;
    res.json({
      ok: true,
      aiConfigured,
      chatAvailable: aiConfigured && availableModels.length > 0,
      availableModelsCount: availableModels.length,
      groundingAvailable: aiConfigured && Date.now() >= groundingQuotaCooldownUntilMs,
      retryAfterMs,
      webSearchEnabled: true,
    });
  });

  // ==========================================================
  // Stage 1: UveysAI Brain (context-aware, multimodal, mode-routed)
  // ==========================================================
  app.post('/api/uveys/chat', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, 30, 60_000)) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMIT',
        message: 'Çox tez-tez sorğu göndərirsiniz. Zəhmət olmasa bir neçə saniyə gözləyin.',
      });
      return;
    }

    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const preferredLang =
      typeof req.body?.preferredLang === 'string' ? req.body.preferredLang.trim() : 'az';
    const mode = parseUveysMode(req.body?.mode);
    const image = parseImageAttachment(req.body?.image);

    if ((!message && !image) || message.length > 6000) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Mesaj boş olmamalı və 6000 simvoldan uzun olmamalıdır.',
      });
      return;
    }

    if (isHebrewBlocked(message) || /^(he|iw|heb)/i.test(preferredLang)) {
      res.status(400).json({
        ok: false,
        code: 'HEBREW_BLOCKED',
        message: HEBREW_REFUSAL_MSG,
      });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        code: 'NOT_CONFIGURED',
        message:
          'Server AI xidməti hazırda konfiqurasiya edilməyib (server açarı tapılmadı). Uydurma cavab verilmir.',
      });
      return;
    }

    if (getAvailableModels().length === 0) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMIT',
        retryAfterMs: getEarliestRetryAfterMs(),
        message: 'Günlük AI limiti müvəqqəti dolub — yerli UveysAI cavab verir.',
      });
      return;
    }

    const history = sanitizeHistory(req.body?.history);
    const appCtx =
      req.body?.appContext && typeof req.body.appContext === 'object'
        ? (req.body.appContext as Record<string, unknown>)
        : {};

    const effectivePrompt = message || 'Bu şəkildə nə var? Ətraflı təhlil et və kömək ol.';
    const systemInstruction = buildUveysSystemInstruction(mode, appCtx, Boolean(image));
    const { thinkingLevel, maxOutputTokens } = buildModeConfig(mode);
    const formattedPrompt = formatConversationPrompt(history, effectivePrompt);

    const result = await generateWithFreeModelChain(ai, {
      systemInstruction,
      input: buildInteractionInput(formattedPrompt, image),
      thinkingLevel,
      maxOutputTokens,
      timeoutMs: mode === 'deep' || mode === 'code' ? 28_000 : 18_000,
    });

    if ('error' in result) {
      if (result.allCoolingDown) {
        res.status(429).json({
          ok: false,
          code: 'RATE_LIMIT',
          retryAfterMs: getEarliestRetryAfterMs(),
          message: 'Günlük AI limiti müvəqqəti dolub — yerli UveysAI cavab verir.',
        });
        return;
      }
      const mapped = mapApiError(result.error);
      console.warn('[UveysAI /chat fallback]:', String((result.error as { message?: string })?.message || result.error).slice(0, 160));
      res.status(mapped.status).json({
        ok: false,
        code: mapped.code,
        message: mapped.message,
      });
      return;
    }

    if (isHebrewBlocked(result.text)) {
      res.status(400).json({
        ok: false,
        code: 'HEBREW_BLOCKED',
        message: HEBREW_REFUSAL_MSG,
      });
      return;
    }

    const finalText = result.truncated
      ? `${result.text}\n\n*Qeyd: Cavab uzun olduğu üçün qısaldıldı — **"davam et"** yazsanız qalan hissəni tamamlayım.*`
      : result.text;

    res.json({
      ok: true,
      text: finalText,
      badge: 'UveysAI',
      respondedAtMs: Date.now(),
    });
  });

  // ==========================================================
  // Stage 1b: UveysAI Real-Time Streaming (SSE) + Multimodal
  // ==========================================================
  app.post('/api/uveys/chat-stream', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, 30, 60_000)) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMIT',
        message: 'Çox tez-tez sorğu göndərirsiniz. Zəhmət olmasa bir neçə saniyə gözləyin.',
      });
      return;
    }

    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const preferredLang =
      typeof req.body?.preferredLang === 'string' ? req.body.preferredLang.trim() : 'az';
    const mode = parseUveysMode(req.body?.mode);
    const image = parseImageAttachment(req.body?.image);

    if ((!message && !image) || message.length > 6000) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Mesaj boş olmamalı və 6000 simvoldan uzun olmamalıdır.',
      });
      return;
    }

    if (isHebrewBlocked(message) || /^(he|iw|heb)/i.test(preferredLang)) {
      res.status(400).json({
        ok: false,
        code: 'HEBREW_BLOCKED',
        message: HEBREW_REFUSAL_MSG,
      });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        code: 'NOT_CONFIGURED',
        message: 'Server AI xidməti hazırda konfiqurasiya edilməyib.',
      });
      return;
    }

    const candidates = getAvailableModelsForMode(mode);
    if (candidates.length === 0) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMIT',
        retryAfterMs: getEarliestRetryAfterMs(),
        message: 'Günlük AI limiti müvəqqəti dolub — yerli UveysAI cavab verir.',
      });
      return;
    }

    const history = sanitizeHistory(req.body?.history);
    const appCtx =
      req.body?.appContext && typeof req.body.appContext === 'object'
        ? (req.body.appContext as Record<string, unknown>)
        : {};
    const effectivePrompt = message || 'Bu şəkildə nə var? Ətraflı təhlil et və kömək ol.';
    const systemInstruction = buildUveysSystemInstruction(mode, appCtx, Boolean(image));
    const { thinkingLevel, maxOutputTokens } = buildModeConfig(mode);
    const inputPayload = buildInteractionInput(
      formatConversationPrompt(history, effectivePrompt),
      image
    );

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(': connected\n\n');

    const writeEvent = (obj: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(obj)}\n\n`);
      }
    };

    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) clientClosed = true;
    });

    let streamedAny = false;
    let accumulated = '';
    let lastErr: unknown = null;

    for (const candidate of candidates) {
      if (clientClosed) break;
      try {
        const stream = await ai.interactions.create(
          {
            model: candidate.id,
            system_instruction: systemInstruction,
            input: inputPayload as never,
            generation_config: {
              thinking_level: thinkingLevel,
              max_output_tokens: maxOutputTokens,
            },
            stream: true,
            store: false,
          },
          { maxRetries: 0, timeout: mode === 'deep' ? 55_000 : 25_000 }
        );

        let truncated = false;
        for await (const event of stream as AsyncIterable<{
          event_type?: string;
          delta?: { type?: string; text?: string };
          interaction?: { status?: string };
        }>) {
          if (clientClosed) break;
          if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
            const chunk = fixStrayCyrillicHomoglyphs(event.delta.text);
            accumulated += chunk;
            if (isHebrewBlocked(accumulated.slice(-300))) {
              writeEvent({ type: 'error', code: 'HEBREW_BLOCKED', message: HEBREW_REFUSAL_MSG });
              res.end();
              return;
            }
            streamedAny = true;
            writeEvent({ type: 'delta', text: chunk });
          } else if (event.event_type === 'interaction.complete') {
            if (event.interaction?.status === 'incomplete') truncated = true;
          }
        }

        if (streamedAny) {
          writeEvent({
            type: 'done',
            truncated,
            badge: 'UveysAI',
            respondedAtMs: Date.now(),
          });
          res.end();
          return;
        }
      } catch (err) {
        lastErr = err;
        const st =
          (err as { status?: number; statusCode?: number })?.status ??
          (err as { statusCode?: number })?.statusCode;
        const rawMsg = String((err as { message?: string })?.message || err);
        if (st === 429 || st === 503 || /quota|rate limit|high demand|overloaded/i.test(rawMsg)) {
          setModelCooldown(candidate.id, rawMsg);
          if (!streamedAny) continue;
        }
        if (streamedAny) {
          writeEvent({ type: 'done', truncated: true, badge: 'UveysAI', respondedAtMs: Date.now() });
          res.end();
          return;
        }
        if (st === 401 || st === 403) break;
      }
    }

    if (!clientClosed) {
      if (getAvailableModels().length === 0) {
        writeEvent({
          type: 'error',
          code: 'RATE_LIMIT',
          retryAfterMs: getEarliestRetryAfterMs(),
          message: 'Günlük AI limiti müvəqqəti dolub.',
        });
      } else {
        const mapped = mapApiError(lastErr || new Error('Empty stream'));
        writeEvent({ type: 'error', code: mapped.code, message: mapped.message });
      }
      res.end();
    }
  });

  // ==========================================================
  // Real Internet Search (Google Search Grounding + Live Open-Web Fallback)
  // ==========================================================
  app.post('/api/uveys/search', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, 20, 60_000)) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMIT',
        message: 'Axtarış limiti müvəqqəti doldu. Zəhmət olmasa bir dəqiqə gözləyin.',
      });
      return;
    }

    const rawQuery = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const preferredLang =
      typeof req.body?.preferredLang === 'string' ? req.body.preferredLang.trim() : 'az';

    if (!rawQuery || rawQuery.length > 1200) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Axtarış sorğusu boş olmamalı və 1200 simvoldan uzun olmamalıdır.',
      });
      return;
    }

    if (isHebrewBlocked(rawQuery) || /^(he|iw|heb)/i.test(preferredLang)) {
      res.status(400).json({
        ok: false,
        code: 'HEBREW_BLOCKED',
        message: HEBREW_REFUSAL_MSG,
      });
      return;
    }

    // Strip PII before sending anything to external search
    const cleanQuery = scrubPiiForSearch(
      rawQuery.replace(
        /^(axtar|axtarış|axtaris|internetdə axtar|internetde axtar|web search|search)\s*[:\-–]\s*/i,
        ''
      )
    );
    if (!cleanQuery || cleanQuery.length < 2) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_INPUT',
        message:
          'Axtarış sorğusu şəxsi məlumatlar çıxarıldıqdan sonra boş qaldı. Mövzunu şəxsi məlumat olmadan yazın.',
      });
      return;
    }

    const history = sanitizeHistory(req.body?.history).slice(-4);
    const todayStr = new Date().toISOString().slice(0, 10);
    const ai = getAiClient();

    // 0) Direct live Open-Meteo weather lookup for weather queries (instant & exact)
    if (isWeatherQuery(cleanQuery)) {
      const liveWeather = await fetchLiveWeatherAnswer(cleanQuery);
      if (liveWeather && !isHebrewBlocked(liveWeather)) {
        res.json({
          ok: true,
          answer: liveWeather,
          sources: [],
          blockedCount: 0,
          query: cleanQuery,
          searchedAtMs: Date.now(),
          badge: 'UveysAI',
        });
        return;
      }
    }

    // 1) Primary: Google Search Grounding (uses first available model, skipped during quota cooldown)
    const availableForGrounding = getAvailableModels();
    if (ai && availableForGrounding.length > 0 && Date.now() >= groundingQuotaCooldownUntilMs) {
      const systemInstruction = [
        'Sən UveysAI-san — çox ağıllı, dəqiq və təbii danışan süni intellekt köməkçisi.',
        `Bugünkü tarix: ${todayStr}.`,
        'Qaydalar:',
        '1. İstifadəçinin sualını canlı axtarış aləti ilə araşdır, məlumatları müqayisə et və yalnız təsdiqlənmiş, aktual faktları götür.',
        '2. ÇOX VACİB: Cavabını birbaşa ÖZ SÖZLƏRİNLƏ, təbii, aydın və axıcı şəkildə yaz. Heç vaxt URL, veb-link, [1] / [2] kimi sitat nömrələri, sayt adları siyahısı və ya "tapılan mənbələr" bölməsi YAZMA.',
        '3. "Axtarış nəticələrinə görə..." və ya "saytlarda yazılır ki..." kimi ifadələr işlətmə — bilən müəllim və ya ekspert kimi birbaşa cavab ver.',
        '4. Köhnə məlumatlarla yeni aktual məlumatları aydın fərqləndir, lazımi tarixləri təbii şəkildə cümlənin içində qeyd et.',
        '5. Məlum olmayan və ya təsdiqlənməmiş heç bir fakt, rəqəm və ya hadisə UYDURMA.',
        '6. QƏTİ QADAĞA: İsrail dilində (ivrit / hebrew / עברית) yazma və ya cavab vermə.',
        '7. Bütün dillər dəstəklənir (ivritdən başqa): İstifadəçi hansı dildə sual veribsə, HƏMİN DİLDƏ qrammatik düzgün, oxunaqlı Markdown (**qalın**, qısa bəndlər) ilə cavab ver.',
        '8. Özünü yalnız UveysAI olaraq təqdim et; daxili platforma və ya model adlarını çəkmə.',
      ].join('\n');

      try {
        const interaction = await ai.interactions.create(
          {
            model: availableForGrounding[0].id,
            system_instruction: systemInstruction,
            input: formatConversationPrompt(history, cleanQuery),
            tools: [{ type: 'google_search' }],
            generation_config: { thinking_level: 'low', max_output_tokens: 1536 },
            store: false,
          },
          { maxRetries: 0, timeout: 10_000 }
        );

        const rawAnswer = sanitizeModelOutput((interaction.output_text || '').trim());
        const answer = rawAnswer
          .replace(/\s*\[\d+(?:\s*,\s*\d+)*\]/g, '')
          .replace(/https?:\/\/\S+/g, '')
          .replace(/\n{3,}/g, '\n\n')
          .trim();
        const { blockedCount } = extractCitationSources(interaction);

        if (answer && !isHebrewBlocked(answer)) {
          res.json({
            ok: true,
            answer,
            sources: [],
            blockedCount,
            query: cleanQuery,
            searchedAtMs: Date.now(),
            badge: 'UveysAI',
          });
          return;
        }
      } catch (err) {
        const code = (err as { status?: number })?.status;
        if (code === 429 || /quota/i.test(String((err as { message?: string })?.message || ''))) {
          groundingQuotaCooldownUntilMs = Date.now() + GROUNDING_COOLDOWN_MS;
        }
        console.warn(
          `[UveysAI /search grounding fallback] status=${code ?? 'err'}: switched to live open-web sources.`
        );
      }
    }

    // 2) Live Open-Web Fallback: real Google News RSS + Wikipedia search API
    const { sources, blockedCount } = await fetchOpenWebSources(cleanQuery, preferredLang);
    if (sources.length === 0) {
      res.status(404).json({
        ok: false,
        code: 'NO_RESULTS',
        message:
          blockedCount > 0
            ? 'Tapılan linklər təhlükəsizlik filtri tərəfindən bloklandığı üçün nəticə göstərilmədi.'
            : 'Bu sorğu üçün internetdən təsdiqlənmiş mənbə tapılmadı. Uydurma nəticə göstərilmir — açar sözləri qısaldıb yenidən yoxlayın.',
      });
      return;
    }

    // Synthesize strictly from fetched real sources using the free-tier model chain
    let answer = buildDirectSourceSummary(cleanQuery, sources);
    if (ai && getAvailableModels().length > 0) {
      const sourceContext = sources
        .map(
          (s, i) =>
            `[${i + 1}] Sayt: ${s.siteName} | Başlıq: ${s.title}${s.date ? ` | Tarix: ${s.date}` : ''}${s.snippet ? ` | Xülasə: ${s.snippet}` : ''}`
        )
        .join('\n');

      const synth = await generateWithFreeModelChain(ai, {
        systemInstruction: [
          'Sən UveysAI-san. Aşağıdakı aktual məlumatlardan istifadə edərək istifadəçinin sualına birbaşa, təbii, aydın və oxunaqlı şəkildə cavab ver.',
          `Bugünkü tarix: ${todayStr}.`,
          'Qaydalar:',
          '- ÇOX VACİB: Heç vaxt [1], [2] kimi sitat nömrələri, veb-linklər, URL-lər, sayt adları siyahısı və ya "tapılan mənbələr" / "mənbə kartları" ifadələri YAZMA.',
          '- "İnternetdən tapdığım nəticələrə görə..." demə — məlumatı mənimsəyib öz təbii sözlərinlə, bir ekspert kimi aydın şəkildə izah et.',
          '- YALNIZ aşağıda verilən aktual faktlara əsaslan, yeni fakt və ya rəqəm UYDURMA.',
          '- Adları, soyadları və vəzifələri DƏQİQ saxla, fərqli şəxsləri qarışdırma.',
          '- Köhnə və yeni tarixli məlumatları cümlənin içində aydın fərqləndir.',
          '- Məlumatlar arasında ziddiyyət varsa bunu sadə dildə qeyd et.',
          '- İsrail dilində (ivrit / hebrew) HEÇ VAXT yazma.',
          '- Daxili platforma/model adı çəkmə.',
          '- Kimyəvi formullarda LaTeX ($...$) yox, adi Unicode (H₂O) işlət.',
          '- Bütün dillər dəstəklənir (ivritdən başqa): İstifadəçi hansı dildə yazıbsa, HƏMİN DİLDƏ qrammatik qüsursuz, səliqəli Markdown (**qalın**, qısa bəndlər) ilə yaz.',
        ].join('\n'),
        input: `Sual: ${cleanQuery}\n\nYoxlanmış aktual faktlar (bunları siyahı kimi göstərmə, öz sözlərinlə cavaba çevir):\n${sourceContext}`,
        maxOutputTokens: 1200,
        timeoutMs: 12_000,
      });

      if (!('error' in synth) && synth.text && !isHebrewBlocked(synth.text)) {
        answer = synth.text
          .replace(/\s*\[\d+(?:\s*,\s*\d+)*\]/g, '')
          .replace(/https?:\/\/\S+/g, '')
          .replace(/\n{3,}/g, '\n\n')
          .trim();
      }
    }

    res.json({
      ok: true,
      answer,
      sources: [],
      blockedCount,
      query: cleanQuery,
      searchedAtMs: Date.now(),
      badge: 'UveysAI',
    });
  });

  // ==========================================================
  // ismutfagat Universal AI Translation (strict Hebrew block)
  // ==========================================================
  const TARGET_LANG_LABELS: Record<string, string> = {
    az: 'Azərbaycan dili',
    tr: 'Türk dili',
    en: 'İngilis dili',
    ru: 'Rus dili',
    de: 'Alman dili',
    ar: 'Ərəb dili',
    es: 'İspan dili',
    zh: 'Çin dili (Sadələşdirilmiş)',
    ja: 'Yapon dili',
    ko: 'Koreya dili',
  };

  app.post('/api/qaim/translate', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, 40, 60_000)) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMIT',
        message: 'Tərcümə limiti müvəqqəti doldu. Bir az gözləyib yenidən cəhd edin.',
      });
      return;
    }

    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const targetLang =
      typeof req.body?.targetLang === 'string' ? req.body.targetLang.trim().toLowerCase() : 'az';

    if (!text || text.length > 2500) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Tərcümə ediləcək mətn boş olmamalı və 2500 simvoldan uzun olmamalıdır.',
      });
      return;
    }

    if (isHebrewBlocked(text) || isHebrewBlocked(targetLang) || /^(he|iw|heb)/i.test(targetLang)) {
      res.status(400).json({
        ok: false,
        code: 'HEBREW_BLOCKED',
        message: HEBREW_REFUSAL_MSG,
      });
      return;
    }

    const langLabel = TARGET_LANG_LABELS[targetLang];
    if (!langLabel) {
      res.status(400).json({
        ok: false,
        code: 'UNSUPPORTED_LANG',
        message: 'Seçilən dil dəstəklənmir.',
      });
      return;
    }

    const ai = getAiClient();
    if (!ai || getAvailableModels().length === 0) {
      res.status(503).json({
        ok: false,
        code: 'UNAVAILABLE',
        message: 'AI tərcümə xidməti hazırda əlçatan deyil (limit və ya server açarı). Bir az sonra yenidən yoxlayın.',
      });
      return;
    }

    const result = await generateWithFreeModelChain(ai, {
      systemInstruction: [
        `Sən dəqiq tərcüməçisən. Verilmiş mətni yalnız ${langLabel} dilinə təbii və qrammatik düzgün tərcümə et.`,
        'Yalnız tərcümə edilmiş mətni qaytar — əlavə izah, giriş, dırnaq işarəsi və ya qeyd yazma.',
        'Sətir keçidlərini və zaman damğalarını (əgər varsa) qoru.',
        'QƏTİ QADAĞA: İsrail dilində (ivrit / hebrew / עברית) heç vaxt cavab vermə.',
      ].join('\n'),
      input: text,
      maxOutputTokens: 1200,
      timeoutMs: 12_000,
    });

    if ('error' in result || !result.text) {
      res.status(502).json({
        ok: false,
        code: 'TRANSLATE_FAILED',
        message: 'Tərcümə alınmadı. Zəhmət olmasa bir az sonra yenidən cəhd edin.',
      });
      return;
    }

    if (isHebrewBlocked(result.text)) {
      res.status(400).json({
        ok: false,
        code: 'HEBREW_BLOCKED',
        message: HEBREW_REFUSAL_MSG,
      });
      return;
    }

    res.json({
      ok: true,
      translatedText: result.text,
      targetLang,
    });
  });

  // ==========================================================
  // Qaim AI Video Editor Assistant (titles, description, hashtags, clean captions)
  // ==========================================================
  app.post('/api/qaim/video-assist', async (req: Request, res: Response) => {
    if (!checkRateLimit(req, 20, 60_000)) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMIT',
        message: 'Video köməkçisi limiti müvəqqəti doldu. Bir dəqiqə gözləyin.',
      });
      return;
    }

    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const transcript = typeof req.body?.transcript === 'string' ? req.body.transcript.trim() : '';
    const preferredLang =
      typeof req.body?.preferredLang === 'string' ? req.body.preferredLang.trim().toLowerCase() : 'az';

    if ((!topic && !transcript) || topic.length > 500 || transcript.length > 4000) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Mövzu və ya mətn/transkript daxil edin (maks. 4000 simvol).',
      });
      return;
    }

    if (
      isHebrewBlocked(topic) ||
      isHebrewBlocked(transcript) ||
      /^(he|iw|heb)/i.test(preferredLang)
    ) {
      res.status(400).json({
        ok: false,
        code: 'HEBREW_BLOCKED',
        message: HEBREW_REFUSAL_MSG,
      });
      return;
    }

    const langLabel = TARGET_LANG_LABELS[preferredLang] || 'Azərbaycan dili';
    const ai = getAiClient();
    if (!ai || getAvailableModels().length === 0) {
      res.status(503).json({
        ok: false,
        code: 'UNAVAILABLE',
        message: 'Qaim AI video köməkçisi hazırda əlçatan deyil (limit və ya server açarı). Başlıq və altyazıları əl ilə daxil edə bilərsiniz.',
      });
      return;
    }

    const result = await generateWithFreeModelChain(ai, {
      systemInstruction: [
        `Sən Qaim AI video köməkçisisən. Cavabı ${langLabel} dilində yalnız TƏMİZ JSON olaraq qaytar (markdown \`\`\`json olmadan).`,
        'JSON formatı:',
        '{"titles":["başlıq 1","başlıq 2","başlıq 3"],"description":"qısa təsvir","hashtags":["#teq1","#teq2","#teq3","#teq4","#teq5"],"cleanTranscript":"düzəldilmiş səliqəli altyazı mətni","ideas":["növbəti video ideyası 1","ideya 2"]}',
        'Qaydalar:',
        '- Başlıqlar maraqlı, qısa (maks. 80 simvol) və clickbait olmayan real başlıqlar olsun.',
        '- Həştəqlər # işarəsi ilə başlasın və boşluqsuz olsun.',
        '- Transkript verilməyibsə cleanTranscript boş string ("") olsun — uydurma nitq yazma.',
        '- QƏTİ QADAĞA: İsrail dilində (ivrit) heç vaxt yazma.',
      ].join('\n'),
      input: [
        topic ? `Video mövzusu: ${topic}` : '',
        transcript ? `Xam nitq / altyazı mətni:\n${transcript}` : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
      maxOutputTokens: 1200,
      timeoutMs: 14_000,
    });

    if ('error' in result || !result.text) {
      res.status(502).json({
        ok: false,
        code: 'ASSIST_FAILED',
        message: 'Video təklifləri hazırlana bilmədi. Bir az sonra yenidən cəhd edin.',
      });
      return;
    }

    const strippedJson = result.text.replace(/```(?:json)?/gi, '').trim();
    const firstBrace = strippedJson.indexOf('{');
    const lastBrace = strippedJson.lastIndexOf('}');
    const cleaned =
      firstBrace >= 0 && lastBrace > firstBrace
        ? strippedJson.slice(firstBrace, lastBrace + 1)
        : strippedJson;
    try {
      const parsed = JSON.parse(cleaned) as {
        titles?: unknown;
        description?: unknown;
        hashtags?: unknown;
        cleanTranscript?: unknown;
        ideas?: unknown;
      };
      const titles = Array.isArray(parsed.titles)
        ? parsed.titles.filter((x): x is string => typeof x === 'string' && x.trim().length > 0 && !isHebrewBlocked(x)).slice(0, 3)
        : [];
      const description =
        typeof parsed.description === 'string' && !isHebrewBlocked(parsed.description)
          ? parsed.description.trim().slice(0, 900)
          : '';
      const hashtags = Array.isArray(parsed.hashtags)
        ? parsed.hashtags
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 1 && !isHebrewBlocked(x))
            .map((h) => {
              const bare = h.trim().replace(/^#+/, '').replace(/[^\wəğıöüçşƏĞİÖÜÇŞ]/g, '').slice(0, 28);
              return bare ? `#${bare}` : '';
            })
            .filter(Boolean)
            .slice(0, 8)
        : [];
      const cleanTranscript =
        transcript && typeof parsed.cleanTranscript === 'string' && !isHebrewBlocked(parsed.cleanTranscript)
          ? parsed.cleanTranscript.trim().slice(0, 4000)
          : transcript;
      const ideas = Array.isArray(parsed.ideas)
        ? parsed.ideas.filter((x): x is string => typeof x === 'string' && x.trim().length > 0 && !isHebrewBlocked(x)).slice(0, 3)
        : [];

      res.json({
        ok: true,
        titles,
        description,
        hashtags,
        cleanTranscript,
        ideas,
      });
    } catch {
      res.status(502).json({
        ok: false,
        code: 'PARSE_ERROR',
        message: 'AI cavabı düzgün formatlanmadı. Yenidən cəhd edin.',
      });
    }
  });

  // ==========================================================
  // Account About & Immutable Encrypted Recovery Code Auth
  // ==========================================================
  app.get('/api/auth/account-about', (req: Request, res: Response) => {
    void handleGetAccountAbout(req, res);
  });

  app.patch('/api/auth/account-about', (req: Request, res: Response) => {
    void handleUpdateAccountAbout(req, res);
  });

  app.post('/api/auth/recovery-reveal', (req: Request, res: Response) => {
    void handleRevealRecoveryCode(req, res);
  });

  app.post('/api/auth/recovery-login', (req: Request, res: Response) => {
    void handleRecoveryCodeLogin(req, res);
  });

  // ==========================================================
  // U xəritə (OpenStreetMap Nominatim + OSRM Proxy)
  // ==========================================================
  app.get('/api/map/search', (req: Request, res: Response) => {
    void handleMapSearch(req, res);
  });

  app.get('/api/map/reverse', (req: Request, res: Response) => {
    void handleMapReverse(req, res);
  });

  app.get('/api/map/nearby', (req: Request, res: Response) => {
    void handleMapNearby(req, res);
  });

  app.get('/api/map/route', (req: Request, res: Response) => {
    void handleMapRoute(req, res);
  });

  app.get('/api/map/live', (req: Request, res: Response) => {
    void handleMapLive(req, res);
  });

  app.get('/api/map/radar-30d', (req: Request, res: Response) => {
    void handleMapRadar30d(req, res);
  });

  // ==========================================================
  // ismutfagat Audio/Video Zəng Siqnallaşması və İstəyə Görə Nömrə
  // ==========================================================
  app.get('/api/calls/events', (req: Request, res: Response) => {
    void handleCallEvents(req, res);
  });

  app.post('/api/calls/invite', (req: Request, res: Response) => {
    void handleCallInvite(req, res);
  });

  app.post('/api/calls/signal', (req: Request, res: Response) => {
    void handleCallSignal(req, res);
  });

  app.post('/api/calls/hangup', (req: Request, res: Response) => {
    void handleCallHangup(req, res);
  });

  app.get('/api/calls/phone/me', (req: Request, res: Response) => {
    void handleGetMyPhone(req, res);
  });

  app.post('/api/calls/phone', (req: Request, res: Response) => {
    void handleSetMyPhone(req, res);
  });

  app.get('/api/calls/phone/:uid', (req: Request, res: Response) => {
    void handleGetUserPhone(req, res);
  });

  // UveysAI Video Studio (10 pulsuz 1 dəq MP4, sonrası 5 AZN Premium)
  app.get('/api/uveys/video/quota', (req: Request, res: Response) => {
    void handleGetUveysVideoQuota(req, res);
  });

  app.post('/api/uveys/video/generate', (req: Request, res: Response) => {
    void handleGenerateUveysVideo(req, res);
  });

  app.get('/api/uveys/video/stream/:id', (req: Request, res: Response) => {
    void handleStreamUveysVideo(req, res);
  });

  // ==========================================================
  // Umail (@umail.com) sadə giriş, qeydiyyat və poçt qutusu
  // ==========================================================
  app.post('/api/umail/register', (req: Request, res: Response) => {
    void handleUmailRegister(req, res);
  });

  app.post('/api/umail/login', (req: Request, res: Response) => {
    void handleUmailLogin(req, res);
  });

  app.get('/api/umail/me', (req: Request, res: Response) => {
    void handleUmailGetMailbox(req, res);
  });

  app.post('/api/umail/claim', (req: Request, res: Response) => {
    void handleUmailClaimAddress(req, res);
  });

  app.post('/api/umail/send', (req: Request, res: Response) => {
    void handleUmailSend(req, res);
  });

  app.patch('/api/umail/messages/:id/read', (req: Request, res: Response) => {
    void handleUmailMarkRead(req, res);
  });

  app.delete('/api/umail/messages/:id', (req: Request, res: Response) => {
    void handleUmailDelete(req, res);
  });

  app.post('/api/umail/change-password', (req: Request, res: Response) => {
    void handleUmailChangePassword(req, res);
  });

  // ==========================================================
  // Admin idarəetmə (yalnız suleymanovuveys@umail.com)
  // ==========================================================
  app.get('/api/admin/overview', (req: Request, res: Response) => {
    void handleAdminOverview(req, res);
  });

  app.delete('/api/admin/accounts/:uid', (req: Request, res: Response) => {
    void handleAdminDeleteAccount(req, res);
  });

  app.post('/api/admin/warn', (req: Request, res: Response) => {
    void handleAdminSendWarning(req, res);
  });

  // Unknown API routes return clean JSON 404 (never HTML fallback)
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ ok: false, code: 'NOT_FOUND', message: 'API ünvanı tapılmadı.' });
  });

  // Mount Vite middleware in dev, static dist in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        allowedHosts: ['.run.app', '.aistudio.google.com', '.googleusercontent.com', 'localhost', '127.0.0.1'],
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const fallbackDist = fs.existsSync(distDir) ? distDir : __dirname;
    app.use(
      express.static(fallbackDist, {
        index: false,
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html') || filePath.endsWith('manifest.webmanifest')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(fallbackDist, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`ismutfagat server running on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
