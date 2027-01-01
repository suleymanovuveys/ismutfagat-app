import type {
  ChannelItem,
  PublicProfile,
  StoryItem,
  VideoComment,
  VideoItem,
} from '../types';
import type { UveysChatAction } from './moderationStore';
import {
  AZ_EN_DICT,
  COUNTRIES,
  EXTENDED_KNOWLEDGE,
  QUIZ_QUESTIONS,
  type QuizQuestion,
  cleanEncyclopediaTopic,
  lookupOpenEncyclopedia,
  tryWriteGreetingOrMessage,
} from './uveysKnowledge';
import {
  CULTURE_SPORTS_LIFE_PRE2025,
  EVERYDAY_AZ_PRE2025,
  HISTORY_PRE2025,
  SCIENCE_TECH_PRE2025,
  type KnowledgeEntry as Pre2025KnowledgeEntry,
} from './knowledge';
import {
  detectLanguageSwitchRequest,
  detectUserLanguage,
  getHebrewRefusal,
  getLanguageDisplayName,
  getLanguageLocale,
  getNativePhraseSet,
  isBlockedLangCode,
  isHebrewBlocked,
  matchMultilingualQuickIntent,
  parseTranslateRequest,
  translateOpenText,
} from './uveysMultilingual';

// ============================================================
// UveysAI — 100% Custom Local Engine (Zero External / Google AI)
// ============================================================

export interface ModerationResult {
  allowed: boolean;
  severity: 'clean' | 'severe';
  matchedTerms: string[];
  category: 'clean' | 'pornography' | 'explicit_media' | 'adult_domain';
  reason: string;
}

export interface ModerationFinding {
  id: string;
  targetType: 'video' | 'short' | 'story' | 'comment' | 'profile';
  targetId: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  preview: string;
  matchedTerms: string[];
  reason: string;
  category: ModerationResult['category'];
}

export interface DiagnosticIssue {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  fixable: boolean;
  fixType:
    | 'expired_story'
    | 'stale_saved_ids'
    | 'invalid_video_title'
    | 'invalid_video_duration'
    | 'broken_video_url'
    | 'profile_handle'
    | 'corrupt_cache'
    | 'policy_violation';
  targetId?: string;
}

export interface UveysContextSnapshot {
  userDisplayName: string | null;
  userHandle: string | null;
  isSignedIn: boolean;
  videosCount: number;
  longVideosCount: number;
  shortsCount: number;
  storiesCount: number;
  channelsCount: number;
  profilesCount: number;
  bannedCount: number;
  issuesCount: number;
  violationsCount: number;
  lang: string;
  isDark: boolean;
}

export interface UveysPlatformData {
  profiles?: PublicProfile[];
  channels?: ChannelItem[];
  videos?: VideoItem[];
}

export interface UveysReply {
  text: string;
  badge?: string;
  actions?: UveysChatAction[];
  needsWebLookup?: boolean;
  isDeterministic?: boolean;
}

// Cyrillic -> Latin lookalike map for evasion detection
const CYRILLIC_LOOKALIKES: Record<string, string> = {
  а: 'a',
  е: 'e',
  ё: 'e',
  о: 'o',
  р: 'p',
  с: 'c',
  у: 'y',
  х: 'x',
  і: 'i',
  к: 'k',
  м: 'm',
  н: 'h',
  т: 't',
  в: 'b',
};

// Leetspeak map for obfuscation detection
const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '!': 'i',
  '3': 'e',
  '4': 'a',
  '@': 'a',
  '5': 's',
  '$': 's',
  '7': 't',
  '8': 'b',
};

// Safe Azerbaijani/Turkish/English words that must never cause false positives
const SAFE_WORDS = new Set([
  'kanal',
  'kanali',
  'kanalar',
  'kanallar',
  'analiz',
  'analizi',
  'analitik',
  'analitika',
  'sanal',
  'penal',
  'final',
  'signal',
  'saxla',
  'sahifa',
  'sehife',
  'seksiya',
  'eksik',
  'eski',
  'class',
  'classic',
  'compass',
  'assistant',
  'grass',
  'pass',
  'essex',
  'sussex',
  'unisex',
  'baksis',
  'sekil',
  'sekiller',
]);

// Known explicit adult domains (zero tolerance)
const ADULT_DOMAINS = [
  'pornhub',
  'xvideos',
  'xnxx',
  'xhamster',
  'redtube',
  'youporn',
  'tube8',
  'spankbang',
  'brazzers',
  'onlyfans',
  'chaturbate',
  'stripchat',
  'camsoda',
  'bongacams',
  'livejasmin',
  'rule34',
  'nhentai',
  'e621',
  'hqporner',
  'eporner',
  'txxx',
  'tnaflix',
  'fapello',
  'coomer',
];

// Unmistakable explicit / pornographic terms (word-boundary matched)
const EXPLICIT_SINGLE_TERMS = [
  // Azerbaijani / Turkish
  'porno',
  'pornografi',
  'pornografik',
  'pornografiya',
  'pornoqrafiya',
  'pornoqrafik',
  'pornoqraf',
  'pornoçu',
  'pornocu',
  'pornosu',
  'erotik',
  'erotika',
  'fahise',
  'fahiselik',
  'fahişə',
  'fahişəlik',
  'sikis',
  'sikiş',
  'sikmek',
  'sikmək',
  'amciq',
  'amcıq',
  'götverən',
  'otuzbir',
  'striptiz',
  'eskort',
  'escort',
  // English
  'porn',
  'porno',
  'pornography',
  'pornographic',
  'pornsite',
  'hentai',
  'nsfw',
  'xxx',
  'nudes',
  'sextape',
  'blowjob',
  'handjob',
  'footjob',
  'deepthroat',
  'gangbang',
  'creampie',
  'bukkake',
  'milf',
  'dildo',
  'vibrator',
  'masturbate',
  'masturbation',
  'masturbasiya',
  'bdsm',
  'fetish',
  'incest',
  'camgirl',
  'striptease',
  'orgasm',
  'orqazm',
  'boobs',
  'pussy',
  'dickpic',
  'cock',
  'cunt',
  'fap',
  // Russian (transliterated + native)
  'порно',
  'порнуха',
  'порнография',
  'порнографический',
  'хентай',
  'минет',
  'дрочить',
  'эскорт',
  'онлифанс',
  'эротика',
  'шлюха',
  'проститутка',
  'интимки',
];

// Explicit multi-word phrases (normalized without diacritics)
const EXPLICIT_PHRASES = [
  'seks video',
  'sex video',
  'seks filmi',
  'sex film',
  'seksual video',
  'seksual sekil',
  'seksual foto',
  'seksual link',
  'seksual mezmun',
  'cilpaq video',
  'cilpaq sekil',
  'cilpaq foto',
  'ciplak video',
  'ciplak foto',
  'cinsi elaqe',
  'cinsi video',
  'intim video',
  'intim sekil',
  'intim foto',
  'acik sacik video',
  'aciq saciq video',
  'aciq saciq sekil',
  '18+ video',
  '18+ sekil',
  '18+ link',
  '18+ kanal',
  'nude video',
  'nude photo',
  'nude pic',
  'naked video',
  'naked girl',
  'adult video',
  'adult content',
  'sex tape',
  'hot sex',
  'hardcore sex',
  'webcam sex',
  'porno izle',
  'porno yukle',
  'porno bax',
  'секс видео',
  'голые фото',
  'голые видео',
  'интим видео',
  'интим фото',
  'видео 18+',
  'фото 18+',
  'смотреть порно',
  'порно сайт',
  'порно канал',
];

// Strip Azerbaijani/Turkish diacritics (including combining dot \u0307 produced by 'İ'.toLowerCase())
function foldLatinDiacritics(input: string): string {
  return input
    .replace(/İ/g, 'i')
    .replace(/\u0307/g, '')
    .replace(/ə/g, 'e')
    .replace(/Ə/g, 'e')
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/Ş/g, 's')
    .replace(/ç/g, 'c')
    .replace(/Ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/Ğ/g, 'g')
    .replace(/ö/g, 'o')
    .replace(/Ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/Ü/g, 'u');
}

function normalizeTextBase(raw: string): string {
  const lower = foldLatinDiacritics(String(raw || '').toLowerCase());
  let mapped = '';
  for (const ch of lower) {
    if (LEET_MAP[ch]) mapped += LEET_MAP[ch];
    else mapped += ch;
  }
  return mapped.replace(/\s+/g, ' ').trim();
}

function normalizeLatinEvasion(raw: string): string {
  const lower = foldLatinDiacritics(String(raw || '').toLowerCase());
  let mapped = '';
  for (const ch of lower) {
    if (CYRILLIC_LOOKALIKES[ch]) mapped += CYRILLIC_LOOKALIKES[ch];
    else if (LEET_MAP[ch]) mapped += LEET_MAP[ch];
    else mapped += ch;
  }
  // Collapse 3+ repeated letters: poooorno -> porno
  return mapped.replace(/([a-z])\1{2,}/g, '$1$1').replace(/\s+/g, ' ').trim();
}

function collapseSingleChars(token: string): string {
  // Collapse 2+ identical letters for extreme stretching like ppooorrnnoo
  return token.replace(/([a-zа-яё])\1+/g, '$1');
}

// Reconstruct spaced-out single-letter obfuscation like "p o r n o" or "p.o.r.n.o"
function joinSpacedLetters(text: string): string {
  return text.replace(/\b([a-zа-яё])(?:[\s._\-*]+([a-zа-яё])){2,}\b/g, (match) =>
    match.replace(/[\s._\-*]+/g, '')
  );
}

const FOLDED_EXPLICIT_SINGLES = Array.from(
  new Set(EXPLICIT_SINGLE_TERMS.map((w) => foldLatinDiacritics(w.toLowerCase())))
);
const COLLAPSED_EXPLICIT_SET = new Set(
  FOLDED_EXPLICIT_SINGLES.map((w) => collapseSingleChars(w))
);
const FOLDED_PHRASES = EXPLICIT_PHRASES.map((p) => foldLatinDiacritics(p.toLowerCase()));

export function moderateContent(inputs: Array<string | undefined | null>): ModerationResult {
  const combinedRaw = inputs.filter(Boolean).join(' ').trim();
  if (!combinedRaw) {
    return {
      allowed: true,
      severity: 'clean',
      matchedTerms: [],
      category: 'clean',
      reason: '',
    };
  }

  const foldedRaw = foldLatinDiacritics(combinedRaw.toLowerCase()).replace(/\s+/g, ' ').trim();
  const base = normalizeTextBase(combinedRaw);
  const latinEvasion = normalizeLatinEvasion(combinedRaw);
  const compactForDomains = latinEvasion.replace(/[\s._\-*]+/g, '');
  const despaced = joinSpacedLetters(latinEvasion);

  const matched: string[] = [];
  let category: ModerationResult['category'] = 'clean';

  // 1) Explicit adult domains / URLs
  for (const domain of ADULT_DOMAINS) {
    if (compactForDomains.includes(domain)) {
      matched.push(domain);
      category = 'adult_domain';
    }
  }

  // 2) Explicit multi-word phrases (include foldedRaw so "18+" isn't turned into "ib+")
  for (const phrase of FOLDED_PHRASES) {
    if (
      foldedRaw.includes(phrase) ||
      base.includes(phrase) ||
      latinEvasion.includes(phrase) ||
      despaced.includes(phrase)
    ) {
      matched.push(phrase);
      if (category === 'clean') category = 'explicit_media';
    }
  }

  // 3) Token-level single explicit terms (word-boundary safe!)
  const rawTokens = new Set<string>([
    ...base.split(/[^a-zа-яё0-9+]+/i),
    ...latinEvasion.split(/[^a-zа-яё0-9+]+/i),
    ...despaced.split(/[^a-zа-яё0-9+]+/i),
  ]);

  for (const tok of rawTokens) {
    if (!tok || tok.length < 3) continue;
    if (SAFE_WORDS.has(tok)) continue;

    // Exact match
    if (FOLDED_EXPLICIT_SINGLES.includes(tok)) {
      matched.push(tok);
      if (category === 'clean') category = 'pornography';
      continue;
    }

    // Collapsed repeat-letter match (e.g. "ppooorrnnoo" -> "porno")
    const collapsed = collapseSingleChars(tok);
    if (collapsed.length >= 4 && COLLAPSED_EXPLICIT_SET.has(collapsed)) {
      matched.push(tok);
      if (category === 'clean') category = 'pornography';
      continue;
    }

    // Prefix match for long unmistakable stems like "pornograf..." or "masturb..."
    if (
      tok.startsWith('porno') ||
      tok.startsWith('порно') ||
      tok.startsWith('masturb') ||
      tok.startsWith('hentai') ||
      tok.startsWith('хентай')
    ) {
      matched.push(tok);
      if (category === 'clean') category = 'pornography';
    }
  }

  // 4) Special "xxx" boundary / filename check & obfuscated evasion (e.g. "video_xxx_18.mp4", "p@rn0", "s.e.k.s")
  if (/(?:^|[^a-zа-яё])xxx(?:[^a-zа-яё]|$)/i.test(latinEvasion)) {
    matched.push('xxx');
    if (category === 'clean') category = 'explicit_media';
  }
  if (/(?:^|[^a-zа-яё])p[@*0o]rn[o0]?(?:[^a-zа-яё]|$)/i.test(foldedRaw) && /[@*0]/.test(foldedRaw)) {
    matched.push('porno');
    if (category === 'clean') category = 'pornography';
  }
  if (/(?:^|[^a-zа-яё])(?:s[._\-*\s]+e[._\-*\s]+k[._\-*\s]+s|s[._\-*\s]+e[._\-*\s]+x)(?:[^a-zа-яё]|$)/i.test(foldedRaw)) {
    matched.push('seks');
    if (category === 'clean') category = 'explicit_media';
  }

  const uniqueMatched = Array.from(new Set(matched)).slice(0, 5);
  if (uniqueMatched.length === 0) {
    return {
      allowed: true,
      severity: 'clean',
      matchedTerms: [],
      category: 'clean',
      reason: '',
    };
  }

  const reason =
    category === 'adult_domain'
      ? 'Qadağan olunmuş porno / 18+ sayt linki aşkarlandı.'
      : category === 'explicit_media'
        ? 'Porno və ya pornoya oxşar açıq-saçıq məzmun aşkarlandı.'
        : 'Porno və qayda pozan ifadə / məzmun aşkarlandı.';

  return {
    allowed: false,
    severity: 'severe',
    matchedTerms: uniqueMatched,
    category,
    reason,
  };
}

// ============================================================
// Platform Content Moderation Scanner
// ============================================================
export function scanPlatformContent(args: {
  videos: VideoItem[];
  stories: StoryItem[];
  commentsByVideo: Record<string, VideoComment[]>;
  profiles: PublicProfile[];
}): ModerationFinding[] {
  const findings: ModerationFinding[] = [];
  const profileMap = new Map(args.profiles.map((p) => [p.uid, p]));

  for (const v of args.videos) {
    const res = moderateContent([v.title, v.description, v.category, v.mediaUrl]);
    if (!res.allowed) {
      const p = profileMap.get(v.authorId);
      findings.push({
        id: `mod_${v.kind}_${v.id}`,
        targetType: v.kind === 'short' ? 'short' : 'video',
        targetId: v.id,
        authorId: v.authorId,
        authorName: v.authorName || p?.displayName || 'İstifadəçi',
        authorHandle: p?.handle || 'istifadeci',
        preview: v.title.slice(0, 80),
        matchedTerms: res.matchedTerms,
        reason: res.reason,
        category: res.category,
      });
    }
  }

  for (const st of args.stories) {
    const res = moderateContent([st.text, st.mediaUrl]);
    if (!res.allowed) {
      const p = profileMap.get(st.authorId);
      findings.push({
        id: `mod_story_${st.id}`,
        targetType: 'story',
        targetId: st.id,
        authorId: st.authorId,
        authorName: st.authorName || p?.displayName || 'İstifadəçi',
        authorHandle: p?.handle || 'istifadeci',
        preview: (st.text || 'Status').slice(0, 80),
        matchedTerms: res.matchedTerms,
        reason: res.reason,
        category: res.category,
      });
    }
  }

  for (const [videoId, comments] of Object.entries(args.commentsByVideo)) {
    for (const c of comments) {
      const res = moderateContent([c.text]);
      if (!res.allowed) {
        const p = profileMap.get(c.authorId);
        findings.push({
          id: `mod_comment_${videoId}_${c.id}`,
          targetType: 'comment',
          targetId: c.id,
          authorId: c.authorId,
          authorName: c.authorName || p?.displayName || 'İstifadəçi',
          authorHandle: p?.handle || 'istifadeci',
          preview: c.text.slice(0, 80),
          matchedTerms: res.matchedTerms,
          reason: res.reason,
          category: res.category,
        });
      }
    }
  }

  for (const p of args.profiles) {
    const res = moderateContent([p.displayName, p.handle, p.bio]);
    if (!res.allowed) {
      findings.push({
        id: `mod_profile_${p.uid}`,
        targetType: 'profile',
        targetId: p.uid,
        authorId: p.uid,
        authorName: p.displayName,
        authorHandle: p.handle,
        preview: `${p.displayName} (@${p.handle}) — ${(p.bio || '').slice(0, 50)}`,
        matchedTerms: res.matchedTerms,
        reason: res.reason,
        category: res.category,
      });
    }
  }

  return findings;
}

// ============================================================
// Real System Diagnostics Engine
// ============================================================
export function runSystemDiagnostics(args: {
  videos: VideoItem[];
  rawStories: StoryItem[];
  savedVideoIds: string[];
  currentProfile: PublicProfile | null;
  channels: ChannelItem[];
  violations: ModerationFinding[];
}): DiagnosticIssue[] {
  const issues: DiagnosticIssue[] = [];
  const now = Date.now();
  const validVideoIds = new Set(args.videos.map((v) => v.id));

  // 1) Policy violations (highest priority)
  for (const v of args.violations) {
    issues.push({
      id: `diag_${v.id}`,
      severity: 'critical',
      title: `Qayda pozuntusu: ${v.authorName}`,
      detail: `${v.reason} (${v.matchedTerms.join(', ')})`,
      fixable: true,
      fixType: 'policy_violation',
      targetId: v.id,
    });
  }

  // 2) Expired 24-hour stories still lingering
  const expiredStories = args.rawStories.filter((st) => st.expiresAtMs <= now && !st.isShowcase);
  if (expiredStories.length > 0) {
    issues.push({
      id: 'diag_expired_stories',
      severity: 'warning',
      title: `${expiredStories.length} müddəti bitmiş status tapıldı`,
      detail: '24 saatı tamam olmuş statuslar yaddaşı yükləyir və təmizlənməlidir.',
      fixable: true,
      fixType: 'expired_story',
    });
  }

  // 3) Stale saved video IDs pointing to deleted videos
  const staleSaved = args.savedVideoIds.filter((id) => !validVideoIds.has(id));
  if (staleSaved.length > 0) {
    issues.push({
      id: 'diag_stale_saved',
      severity: 'warning',
      title: `${staleSaved.length} silinmiş saxlanılmış video linki`,
      detail: 'Artıq mövcud olmayan videoların ID-ləri saxlananlar siyahısında qalıb.',
      fixable: true,
      fixType: 'stale_saved_ids',
    });
  }

  // 4) Malformed video titles or durations
  for (const v of args.videos) {
    if (v.isShowcase) continue;
    if (!v.title || v.title.trim().length < 2) {
      issues.push({
        id: `diag_title_${v.id}`,
        severity: 'warning',
        title: 'Başlıqsız və ya çox qısa video',
        detail: `"${v.id}" videosunun düzgün başlığı yoxdur.`,
        fixable: Boolean(args.currentProfile && v.authorId === args.currentProfile.uid),
        fixType: 'invalid_video_title',
        targetId: v.id,
      });
    }
    const maxSec = v.kind === 'long' ? 10800 : 600;
    if (!v.durationSec || v.durationSec <= 0 || v.durationSec > maxSec) {
      issues.push({
        id: `diag_dur_${v.id}`,
        severity: 'warning',
        title: `Səhv video müddəti: ${v.title.slice(0, 32)}`,
        detail: `Müddət icazə verilən aralığından (${v.kind === 'long' ? '3 saat' : '10 dəq'}) kənardadır.`,
        fixable: false,
        fixType: 'invalid_video_duration',
        targetId: v.id,
      });
    }
    if (v.storageMode === 'url' && v.mediaUrl && !/^(?:https?:\/\/|\/api\/media\/)/i.test(v.mediaUrl)) {
      issues.push({
        id: `diag_url_${v.id}`,
        severity: 'warning',
        title: `Xətalı video linki: ${v.title.slice(0, 32)}`,
        detail: 'Video ünvanı https:// ilə başlamır və açılmaya bilər.',
        fixable: false,
        fixType: 'broken_video_url',
        targetId: v.id,
      });
    }
  }

  // 5) Profile handle formatting
  if (args.currentProfile) {
    const rawHandle = String(args.currentProfile.handle || '');
    const clean = rawHandle.replace(/[^a-z0-9_]/gi, '').toLowerCase();
    if (!rawHandle || clean !== rawHandle || rawHandle.length < 3) {
      issues.push({
        id: 'diag_profile_handle',
        severity: 'info',
        title: 'Profil istifadəçi adı (@handle) düzəldilməlidir',
        detail: `@${rawHandle || 'bos'} formatı standartlara uyğun deyil.`,
        fixable: true,
        fixType: 'profile_handle',
      });
    }
  }

  // 6) Local storage integrity check
  try {
    for (const key of ['qaimzeki_recent_searches', 'qaim_zeki_seen_stories', 'qaimzeki_settings_prefs']) {
      const raw = localStorage.getItem(key);
      if (raw) {
        JSON.parse(raw);
      }
    }
  } catch {
    issues.push({
      id: 'diag_corrupt_cache',
      severity: 'warning',
      title: 'Zədələnmiş brauzer yaddaşı (cache)',
      detail: 'Ayarlar və ya axtarış tarixçəsində oxunmayan məlumat var.',
      fixable: true,
      fixType: 'corrupt_cache',
    });
  }

  return issues;
}

// ============================================================
// Safe Pure-JS Arithmetic Evaluator (NO eval / Function)
// ============================================================
function tryEvaluateMath(raw: string): string | null {
  const pre = raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/(\d)\s*:\s*(\d)/g, '$1/$2')
    .replace(/\*\*/g, '^')
    .replace(/,/g, '.')
    .replace(/√\s*\(([^()]+)\)/g, 'sqrt($1)')
    .replace(/√\s*(\d+(?:\.\d+)?)/g, 'sqrt($1)');
  const cleaned = pre
    .replace(/(?:sqrt)/gi, 's')
    .replace(/[^\d+\-*/^().s\s]/g, '')
    .trim();
  if (!cleaned || !/[\d]/.test(cleaned) || !/[+\-*/^s]/.test(cleaned)) return null;
  if (cleaned.length > 80) return null;

  let pos = 0;
  const src = cleaned.replace(/\s+/g, '');

  const parseExpr = (): number => {
    let left = parseTerm();
    while (pos < src.length && (src[pos] === '+' || src[pos] === '-')) {
      const op = src[pos++];
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    while (pos < src.length && (src[pos] === '*' || src[pos] === '/')) {
      const op = src[pos++];
      const right = parsePower();
      if (op === '/' && right === 0) throw new Error('zero');
      left = op === '*' ? left * right : left / right;
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseFactor();
    if (pos < src.length && src[pos] === '^') {
      pos++;
      const exp = parsePower(); // right-associative
      if (Math.abs(exp) > 1000 || (Math.abs(base) > 1e9 && Math.abs(exp) > 2)) {
        throw new Error('overflow');
      }
      const res = Math.pow(base, exp);
      if (!Number.isFinite(res)) throw new Error('overflow');
      return res;
    }
    return base;
  };

  const parseFactor = (): number => {
    if (src[pos] === '+') {
      pos++;
      return parseFactor();
    }
    if (src[pos] === '-') {
      pos++;
      return -parseFactor();
    }
    if (src[pos] === 's') {
      pos++;
      const val = parseFactor();
      if (val < 0) throw new Error('neg_sqrt');
      return Math.sqrt(val);
    }
    if (src[pos] === '(') {
      pos++;
      const val = parseExpr();
      if (src[pos] !== ')') throw new Error('paren');
      pos++;
      return val;
    }
    const start = pos;
    while (pos < src.length && /[\d.]/.test(src[pos])) pos++;
    if (start === pos) throw new Error('num');
    const n = Number(src.slice(start, pos));
    if (!Number.isFinite(n)) throw new Error('nan');
    return n;
  };

  try {
    const result = parseExpr();
    if (pos !== src.length || !Number.isFinite(result)) return null;
    const displaySrc = src.replace(/s/g, '√');
    const formatted = Number.isInteger(result) ? String(result) : result.toFixed(6).replace(/\.?0+$/, '');
    return `${displaySrc} = **${formatted}**`;
  } catch (err) {
    if (err instanceof Error && err.message === 'zero') {
      return 'Sıfıra bölmək mümkün deyil.';
    }
    if (err instanceof Error && err.message === 'neg_sqrt') {
      return 'Mənfi ədədin həqiqi kvadrat kökü yoxdur.';
    }
    if (err instanceof Error && err.message === 'overflow') {
      return 'Bu hesablama çox böyük ədəd verir — daha kiçik dərəcə ilə yoxla.';
    }
    return null;
  }
}

function trySquareRootAz(qRaw: string, q: string): string | null {
  // e.g. "√144", "sqrt 144", "sqrt(144)", "144 kvadrat kökü", "144-ün kökü", "kökaltı 144"
  const symMatch = qRaw.match(/(?:√|sqrt)\s*\(?\s*(-?\d+(?:[.,]\d+)?)\s*\)?/i);
  const azMatch =
    q.match(/(\d+(?:[.,]\d+)?)\s*(?:[-–]?(?:un|in|nin|nun|yn|i|ı|u|ü)?\s*)?(?:kvadrat\s+kok(?:u|unu)?|kokaltisi|koku)\b/i) ||
    q.match(/(?:kvadrat\s+kok(?:u)?|kokalti)\s*(?:of)?\s*(\d+(?:[.,]\d+)?)\b/i);
  const rawNum = symMatch?.[1] ?? azMatch?.[1];
  if (rawNum !== undefined) {
    const n = Number(rawNum.replace(',', '.'));
    if (!Number.isFinite(n)) return null;
    if (n < 0) return 'Mənfi ədədin həqiqi kvadrat kökü yoxdur.';
    const root = Math.sqrt(n);
    const formatted = Number.isInteger(root) ? String(root) : root.toFixed(6).replace(/\.?0+$/, '');
    return `√${n} = **${formatted}**`;
  }
  // Powers in Azerbaijani: "5-in kvadratı", "5-in kubu", "2 üstü 10"
  const sqMatch = q.match(/(-?\d+(?:[.,]\d+)?)\s*(?:[-–]?(?:in|un|nin|nun|yn)\s+)?kvadrat(?:i|ı)\b/i);
  if (sqMatch) {
    const n = Number(sqMatch[1].replace(',', '.'));
    const res = n * n;
    if (!Number.isFinite(res)) return null;
    const formatted = Number.isInteger(res) ? String(res) : res.toFixed(6).replace(/\.?0+$/, '');
    return `${n}² = **${formatted}**`;
  }
  const cubeMatch = q.match(/(-?\d+(?:[.,]\d+)?)\s*(?:[-–]?(?:in|un|nin|nun|yn)\s+)?kub(?:u)?\b/i);
  if (cubeMatch) {
    const n = Number(cubeMatch[1].replace(',', '.'));
    const res = n * n * n;
    if (!Number.isFinite(res)) return null;
    const formatted = Number.isInteger(res) ? String(res) : res.toFixed(6).replace(/\.?0+$/, '');
    return `${n}³ = **${formatted}**`;
  }
  const powMatch = q.match(/(-?\d+(?:[.,]\d+)?)\s*(?:ustu|ustü|quvveti)\s*(-?\d+(?:[.,]\d+)?)/i);
  if (powMatch) {
    const b = Number(powMatch[1].replace(',', '.'));
    const e = Number(powMatch[2].replace(',', '.'));
    if (Math.abs(e) > 1000) return 'Bu hesablama çox böyük ədəd verir — daha kiçik dərəcə ilə yoxla.';
    const res = Math.pow(b, e);
    if (!Number.isFinite(res)) return null;
    const formatted = Number.isInteger(res) ? String(res) : res.toFixed(6).replace(/\.?0+$/, '');
    return `${b}^${e} = **${formatted}**`;
  }
  return null;
}

// ============================================================
// UveysAI v2.0 — Rich Local Knowledge, Tools & Memory Brain
// ============================================================

export interface UveysChatMemory {
  rememberedName?: string;
  lastTopic?: string;
  lastUserText?: string;
  pendingQuiz?: QuizQuestion | null;
  preferredLang?: string;
}

const VIDEO_IDEAS = [
  '"1 günüm necə keçir" — səmimi və dinamik gündəlik vloq (Shorts üçün çox uyğundur).',
  '"Telefonla peşəkar video çəkməyin 5 sadə sirri" — izləyicilərin çox saxladığı mövzu.',
  '"Ən çox verilən 5 suala səmimi cavab" — abunəçilərlə bağ yaradır.',
  '"Səhərdən axşama sürətli timelapse" — musiqi ilə yüksək saxlama (retention) verir.',
  '"Yeni başlayanlar üçün əsas məsləhətlər" — axtarışdan daimi baxış gətirir.',
  '"Ən faydalı 3 tətbiq və alət" — qısa, aydın və paylaşılmağa əlverişlidir.',
  '"10 dəqiqəyə hazırlanan asan resept / təcrübə" — yüksək şərh gətirir.',
  '"Əvvəl və sonra (Before/After)" — ilk 3 saniyədə diqqəti saxlayır.',
  '"Bakının ən sakit və gözəl 3 məkanı" — yerli izləyicilər üçün maraqlıdır.',
];

const JOKES = [
  'Müəllim şagirdə deyir: "Ev tapşırığın hanı?" Şagird cavab verir: "Müəllim, telefonumun yaddaşı doldu, fikrim də silindi."',
  'Proqramçı mağazaya gedir, həyat yoldaşı deyir: "1 çörək al, yumurta olsa 10 dənə al." Proqramçı 10 çörək gətirir.',
  'Dostum dedi: "Bu gündən idmana başlayıram." Səhəri gün soruşdum: "Necə getdi?" Dedi: "Bu gündən dedim, sabahdan yox, bir də gələn bazar ertəsi!"',
  'İki telefon söhbət edir. Biri deyir: "Çox yorulmuşam, enerjim 2%-dir." O biri deyir: "Məni demə, mənə şarj cihazı da çatmır!"',
];

const RIDDLES = [
  'Tapmaca: Əli var, ayağı yox; qapı açar, dili yox. Nədir? — **Açar**',
  'Tapmaca: Ağzı var, danışmaz; səhifəsi var, oxumaz. Nədir? — **Kitab**',
  'Tapmaca: Gündüz yatır, gecə oyanır, göydə parıldayır. Nədir? — **Ay və ulduzlar**',
  'Tapmaca: Hər gün baxırsan, səni sənə göstərir. Nədir? — **Güzgü**',
];

const PROVERBS = [
  '"İşləyən dəmir paslanmaz." — Hər gün az da olsa çalışmaq böyük nəticə verir.',
  '"Yüz ölç, bir biç." — Qərar verməzdən əvvəl sakit düşünüb addım atmaq daha doğrudur.',
  '"Damla-damla göl olar." — Kiçik səylər vaxtla böyük uğura çevrilir.',
  '"Tək əldən səs çıxmaz." — Yaxşı komanda və dəstək işləri asanlaşdırır.',
];

const MOTIVATIONS = [
  'Böyük işlər bir günə bitmir — amma hər gün atılan kiçik addım səni hədəfinə yaxınlaşdırır. Bu gün 1 kiçik addım at, qalanı gələcək.',
  'Mükəmməl başlanğıcı gözləmə. İndi əlində olanla başla və yol üstündə daha yaxşı et.',
  'Səhv etmək normaldır — əsas olan dayanmaq yox, düzəldib davam etməkdir.',
  'Öz yolunu başqasının sürəti ilə ölçmə. Sənin sabitliyin sənin ən böyük gücündür.',
];

type KnowledgeEntry = Pre2025KnowledgeEntry;

const KNOWLEDGE_BASE: KnowledgeEntry[] = [
  {
    id: 'azerbaijan',
    keywords: ['azerbaycan haqqinda', 'azerbaycan nedir', 'azerbaycanin bayragi', 'azerbaycan bayragi', 'manat nedir', 'novruz bayrami'],
    badge: 'Azərbaycan',
    answer:
      '**Azərbaycan** — paytaxtı **Bakı**, rəsmi dili Azərbaycan dili, pul vahidi **Manat (AZN)** olan ölkədir.\n• Bayrağımızdakı 3 rəng: **mavi** (türkçülük), **qırmızı** (müasirlik), **yaşıl** (islam mədəniyyəti).\n• Ən məşhur milli bayramlardan biri baharın gəlişini simvolizə edən **Novruz bayramıdır**.',
    more: 'Azərbaycan həmçinin neft-qaz ehtiyatları, Xəzər dənizi sahili, İçərişəhər (YUNESKO irsi), Şəki xan sarayı və zəngin muğam mədəniyyəti ilə dünyada tanınır.',
  },
  {
    id: 'az_alphabet',
    keywords: ['azerbaycan elifbasi', 'elifbada nece herf', 'elifbada', 'nece herf var', 'sait samit', 'saitler', 'samitler'],
    badge: 'Azərbaycan dili',
    answer:
      '**Müasir Azərbaycan əlifbasında 32 hərf var:**\n• **9 sait:** a, e, ə, i, ı, o, ö, u, ü\n• **23 samit:** b, c, ç, d, f, g, ğ, h, x, j, k, q, l, m, n, p, r, s, ş, t, v, y, z',
  },
  {
    id: 'chemistry_water',
    keywords: ['suyun kimyevi formulu', 'suyun formulu', 'su formulu', 'h2o', 'kimyevi formula'],
    badge: 'Kimya',
    answer:
      'Suyun kimyəvi formulu **H₂O**-dur — hər su molekulu **2 hidrogen (H)** və **1 oksigen (O)** atomundan ibarətdir.',
  },
  {
    id: 'science_basics',
    keywords: ['isigin sureti', 'isiq sureti', 'havanin terkibi', 'fotosintez nedir', 'fotosintez'],
    badge: 'Elm',
    answer:
      'Əsas elm faktları:\n• **İşığın vakuumdakı sürəti:** təxminən **299 792 km/san**.\n• **Havanın tərkibi:** ~**78% azot**, ~**21% oksigen**, ~1% digər qazlar.\n• **Fotosintez:** Bitkilərin günəş işığı ilə karbon qazı və sudan qida və oksigen hazırlaması prosesidir.',
  },
  {
    id: 'logic_cotton_iron',
    keywords: ['1 kq pambiq', 'pambiq yoxsa demir', 'pambiq demir', 'bir kilo pambiq', 'pambiq agir'],
    badge: 'Məntiq',
    answer:
      '**Bərabərdir!** İkisinin də çəkisi eynidir — **1 kq** (pambıq sadəcə daha böyük həcm tutur).',
  },
  {
    id: 'logic_birds',
    keywords: ['agacda 10 qus', '10 qusdan', 'qusdan 2', 'qus vuruldu', 'nece qus qaldi'],
    badge: 'Məntiq',
    answer:
      '**0 quş qaldı.** Vurulan quşlar yerə düşür, qalan quşlar isə silah səsindən qorxub uçub gedir.',
  },
  {
    id: 'logic_siblings',
    keywords: ['3 qardasin', 'uc qardasin', 'her birinin 1 bacisi', 'nece usaq var', 'qardas bacisi'],
    badge: 'Məntiq',
    answer:
      'Ailədə cəmi **4 uşaq var**: **3 oğlan** və onların hamısının ortaq **1 bacısı**.',
  },
  {
    id: 'logic_28_days',
    keywords: ['nece ayda 28 gun', '28 gun var', 'hansi ayda 28 gun'],
    badge: 'Məntiq',
    answer:
      '**Hamısında (12 ayın hamısında).** Hər ayda ən azı 28 gün var; fevralda isə adi ildə 28, uzun ildə 29 gün olur.',
  },
  {
    id: 'suni_intellekt',
    keywords: ['suni intellekt nedir', 'suni intellekt', 'artificial intelligence'],
    badge: 'Süni İntellekt',
    answer:
      '**Süni intellekt (AI)** — kompüter sistemlərinin insan zəkasına bənzər tapşırıqları (mətn anlama, öyrənmə, qərarvermə, görüntü tanıma və tərcümə) yerinə yetirməsidir.\n\nGündəlik nümunələr: səsli köməkçilər, tərcüməçilər, tövsiyə sistemləri və söhbət botları.',
  },
  {
    id: 'html_def',
    keywords: ['html nedir', 'html'],
    badge: 'HTML',
    answer:
      '**HTML** (*HyperText Markup Language*) — veb səhifələrin quruluşunu və məzmununu (başlıq, mətn, şəkil, link) yaratmaq üçün işlədilən işarələmə dilidir.\n\n```html\n<!DOCTYPE html>\n<html>\n  <body><h1>Salam, dünya!</h1></body>\n</html>\n```',
  },
  {
    id: 'css_def',
    keywords: ['css nedir', 'css'],
    badge: 'CSS',
    answer:
      '**CSS** (*Cascading Style Sheets*) — HTML səhifələrinin dizaynını, rənglərini, şriftlərini və ölçülərini tənzimləyən üslub dilidir.\n\n```css\nh1 {\n  color: #2563eb;\n  font-size: 24px;\n}\n```',
  },
  {
    id: 'js_def',
    keywords: ['javascript nedir', 'javascript', 'js kodu', 'js nedir'],
    badge: 'JavaScript',
    answer:
      '**JavaScript** — veb səhifələrə interaktivlik (düymə klikləri, animasiyalar, server sorğuları) əlavə edən proqramlaşdırma dilidir.\n\n```javascript\nconsole.log("Salam, dünya!");\n```',
  },
  {
    id: 'python_def',
    keywords: ['python nedir', 'python', 'salam dunya kodu', 'hello world python'],
    badge: 'Python',
    answer:
      '**Python** — oxunaqlı və öyrənməsi asan, süni intellekt, data analizi və avtomatlaşdırma üçün geniş istifadə olunan proqramlaşdırma dilidir.\n\n```python\nprint("Salam, dünya!")\n```',
  },
  {
    id: 'prog_roadmap',
    keywords: ['proqramlasdirma oyren', 'proqramlasdirma', 'kod yazmaq', 'haradan baslayim', 'kod oyrenmek'],
    badge: 'Proqramlaşdırma',
    answer:
      'Proqramlaşdırmaya başlamaq üçün ən yaxşı ardıcıllıq:\n• **Veb sayt üçün:** HTML → CSS → JavaScript → React\n• **Süni intellekt və avtomatlaşdırma üçün:** Python\n• **Mobil tətbiq üçün:** React Native / Kotlin / Swift\n\nHər gün 30–45 dəqiqə real kiçik layihə yazmaq əzbərləməkdən qat-qat effektivdir.',
    more: 'İlk layihə olaraq sadə kalkulyator, qeyd dəftəri (To-Do) və ya kiçik şəxsi sayt hazırlamaq öyrənmə sürətini ikiqat artırır.',
  },
  {
    id: 'english',
    keywords: ['ingilis dili oyren', 'ingilis dilini oyren', 'dil oyrenmek', 'soz oyrenmek', 'luget oyren'],
    badge: 'Dil Öyrənmək',
    answer:
      'İngilis dilini sürətli öyrənmək üçün 4 sadə qayda:\n1. Gündə yalnız **5–10 yeni söz** öyrən və cümlədə işlət.\n2. Qısa videoları əvvəl altyazılı, sonra altyazısız izlə.\n3. Hər gün 5 dəqiqə səsli şəkildə öz-özünə danış.\n4. Səhv etməkdən çəkinmə — ünsiyyət mükəmməllikdən önəmlidir.',
  },
  {
    id: 'focus_study',
    keywords: ['ders oxumaq', 'fokuslanmaq', 'diqqet toplamaq', 'imtahan hazirliq', 'pomodoro', 'vaxt idaresi', 'plan qurmaq', 'ugur qazanmaq'],
    badge: 'Məhsuldarlıq',
    answer:
      'Daha yaxşı fokuslanmaq üçün **Pomodoro üsulu**nu sına:\n• **25 dəqiqə** tam diqqətlə işlə / oxu (telefonu kənara qoy).\n• **5 dəqiqə** istirahət et, su iç və qısa gəz.\n• 4 dövrədən sonra **15–20 dəqiqə** uzun fasilə ver.',
    more: 'Əlavə olaraq, axşam yatmazdan əvvəl sabahkı 3 əsas tapşırığı kağıza yazmaq səhər beynin yorulmasının qarşısını alır.',
  },
  {
    id: 'health',
    keywords: ['saglamliq mesleheti', 'yuxu rejimi', 'nece saat yat', 'su icmek', 'bas agrisi', 'saglam qida', 'saglam heyat'],
    badge: 'Sağlam Həyat',
    answer:
      'Günlük enerjini qorumaq üçün əsas 4 vərdiş:\n• Gündə **7–8 saat** keyfiyyətli yuxu (yatmazdan 30 dəq əvvəl ekranı azalt).\n• Kifayət qədər **təmiz su** iç.\n• Hər gün ən azı **20–30 dəqiqə** gəziş və ya yüngül hərəkət.\n• Uzun müddət telefona/kompüterə baxırsansa, hər 20 dəqiqədən bir gözlərini uzağa baxaraq 20 saniyə dincəlt.',
  },
  {
    id: 'space',
    keywords: ['kosmos', 'gunes sistemi', 'nece planet', 'planetler', 'yer kuresi', 'qalaktika', 'ay peyki', 'yupiter', 'saturn'],
    badge: 'Elm və Kosmos',
    answer:
      '**Günəş sistemində 8 planet var:** Merkuri, Venera, Yer, Mars, Yupiter, Saturn, Uran və Neptun.\n• Ən böyük planet **Yupiter**dir.\n• İşığın Günəşdən Yerə çatması təxminən **8 dəqiqə 20 saniyə** çəkir.',
  },
  {
    id: 'phone_tips',
    keywords: ['batareya tez bitir', 'telefon yaddasi', 'telefon donur', 'telefon sarj', 'internet yavas'],
    badge: 'Telefon Məsləhəti',
    answer:
      'Telefon donursa və ya batareya tez bitirsə:\n• İstifadə etmədiyin köhnə tətbiqləri və lazımsız böyük videoları təmizlə.\n• Ekran parlaqlığını avtomatik rejimə sal.\n• Fon rejimində işləyən lazımsız bildirişləri bağla.\n• Həftədə 1 dəfə telefonu yenidən başlat (restart) et.',
  },
  {
    id: 'youtube_growth',
    keywords: ['abune artirmaq', 'baxis artirmaq', 'kesfete dusmek', 'kanal boyutmek'],
    badge: 'Kanal Böyütmə',
    answer:
      'ismutfagat-da baxış və abunəçi artırmaq üçün:\n1. **İlk 3 saniyə:** Videoya birbaşa maraqlı cümlə və ya nəticə ilə başla.\n2. **Aydın başlıq:** Qısa, maraqlı və nə verdiyini göstərən başlıq yaz.\n3. **Davamlılıq:** Həftədə 2–3 dəfə sabit vaxtda paylaşım et.\n4. **Səs və işıq:** Təmiz səs və təbii işıq kameranın qiymətindən daha vacibdir.\n5. **Şərh sualı:** Videonun sonunda izləyiciyə sadə sual ver.',
  },
];

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function generateStrongPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const nums = '23456789';
  const syms = '!@#$%&*?';
  const all = upper + lower + nums + syms;
  const secureInt = (max: number): number => {
    if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
      const buf = new Uint32Array(1);
      globalThis.crypto.getRandomValues(buf);
      return buf[0] % max;
    }
    return Math.floor(Math.random() * max);
  };
  const pick = (chars: string) => chars[secureInt(chars.length)];
  const base = [pick(upper), pick(lower), pick(nums), pick(syms)];
  for (let i = 0; i < 10; i++) base.push(pick(all));
  for (let i = base.length - 1; i > 0; i--) {
    const j = secureInt(i + 1);
    const tmp = base[i];
    base[i] = base[j];
    base[j] = tmp;
  }
  return base.join('');
}

function normalizeUnitName(raw: string): string {
  const u = raw.toLowerCase();
  const map: Record<string, string> = {
    km: 'km',
    kilometr: 'km',
    mil: 'mil',
    m: 'm',
    metr: 'm',
    cm: 'cm',
    sm: 'cm',
    santimetr: 'cm',
    kg: 'kg',
    kq: 'kg',
    kilo: 'kg',
    kiloqram: 'kg',
    q: 'g',
    g: 'g',
    qram: 'g',
    saat: 'saat',
    saata: 'saat',
    deq: 'deq',
    deqiqe: 'deq',
    san: 'san',
    saniye: 'san',
    gb: 'gb',
    qb: 'gb',
    mb: 'mb',
    c: 'c',
    selsi: 'c',
    f: 'f',
    farenheyt: 'f',
    azn: 'azn',
    manat: 'azn',
    usd: 'usd',
    dollar: 'usd',
    eur: 'eur',
    avro: 'eur',
    yevro: 'eur',
  };
  const stripped = u.replace(/(?:dir|dır|dur|dür|i|ı|u|ü|ə|a)$/, '');
  return map[u] || map[stripped] || u;
}

function tryConvertUnit(q: string): string | null {
  const unitPat =
    '(?:kilometr|santimetr|kiloqram|farenheyt|deqiqe|saniye|dollar|manat|selsi|qram|kilo|metr|saat|avro|yevro|azn|usd|eur|mil|km|cm|sm|kg|kq|gb|qb|mb|deq|san|m|q|g|c|f)(?:dir|dır|dur|dür|i|ı|u|ü|ə|a)?';
  const re = new RegExp(
    `(?:^|\\s)(\\d+(?:[.,]\\d+)?)\\s*(${unitPat})\\s+(?:to|in|->|nece|=|qeder|neçə|qədər)?\\s*(${unitPat})(?:\\s|$|\\?)`,
    'i'
  );
  const match = q.match(re);
  if (!match) return null;
  const val = Number(match[1].replace(',', '.'));
  const from = normalizeUnitName(match[2]);
  const to = normalizeUnitName(match[3]);
  if (!Number.isFinite(val) || from === to) return null;

  const conversions: Record<string, (v: number) => number> = {
    km_m: (v) => v * 1000,
    m_km: (v) => v / 1000,
    m_cm: (v) => v * 100,
    cm_m: (v) => v / 100,
    km_mil: (v) => v * 0.621371,
    mil_km: (v) => v / 0.621371,
    kg_g: (v) => v * 1000,
    g_kg: (v) => v / 1000,
    saat_deq: (v) => v * 60,
    deq_saat: (v) => v / 60,
    deq_san: (v) => v * 60,
    san_deq: (v) => v / 60,
    saat_san: (v) => v * 3600,
    san_saat: (v) => v / 3600,
    gb_mb: (v) => v * 1024,
    mb_gb: (v) => v / 1024,
    c_f: (v) => (v * 9) / 5 + 32,
    f_c: (v) => ((v - 32) * 5) / 9,
    usd_azn: (v) => v * 1.7,
    azn_usd: (v) => v / 1.7,
    eur_azn: (v) => v * 1.85,
    azn_eur: (v) => v / 1.85,
    usd_eur: (v) => (v * 1.7) / 1.85,
    eur_usd: (v) => (v * 1.85) / 1.7,
  };
  const key = `${from}_${to}`;
  const fn = conversions[key];
  if (!fn) return null;
  const res = fn(val);
  const isCurrency = ['azn', 'usd', 'eur'].includes(from) && ['azn', 'usd', 'eur'].includes(to);
  const formatted = Number.isInteger(res) ? String(res) : res.toFixed(2).replace(/\.?0+$/, '');
  const labels: Record<string, string> = {
    azn: 'AZN',
    usd: 'USD',
    eur: 'EUR',
    c: '°C',
    f: '°F',
    deq: 'dəq',
    saat: 'saat',
    san: 'san',
    kg: 'kq',
    g: 'q',
    gb: 'GB',
    mb: 'MB',
  };
  const fromLabel = labels[from] || from;
  const toLabel = labels[to] || to;
  return isCurrency
    ? `**${val} ${fromLabel}** ≈ **${formatted} ${toLabel}** *(təxmini istinad məzənnəsi: 1 USD ≈ 1.70 AZN; canlı kurs üçün "dolların bugünkü kursu" yazın)*`
    : `**${val} ${fromLabel}** = **${formatted} ${toLabel}**`;
}

function tryPercentageMath(q: string): string | null {
  const m1 = q.match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s*%\s*(?:of|[-–]?(?:i|u|n|in|un)|\s+)\s*(\d+(?:[.,]\d+)?)(?:\s|$|\?)/i);
  if (m1) {
    const pct = Number(m1[1].replace(',', '.'));
    const total = Number(m1[2].replace(',', '.'));
    if (Number.isFinite(pct) && Number.isFinite(total)) {
      const res = (pct / 100) * total;
      return `**${total}** ədədinin **${pct}%**-i = **${Number.isInteger(res) ? res : res.toFixed(2)}**`;
    }
  }
  const m2 = q.match(
    /\b(\d+(?:[.,]\d+)?)\s*(?:[-–]?(?:un|in|nin|nun|yn|dan|den)\b\s*|\s+(?:manatin|aznin|dollarin|avronun|ededinin|ededin|of)\s+)(\d+(?:[.,]\d+)?)\s*%/i
  );
  if (m2) {
    const total = Number(m2[1].replace(',', '.'));
    const pct = Number(m2[2].replace(',', '.'));
    if (Number.isFinite(pct) && Number.isFinite(total)) {
      const res = (pct / 100) * total;
      return `**${total}** ədədinin **${pct}%**-i = **${Number.isInteger(res) ? res : res.toFixed(2)}**`;
    }
  }
  // Allow bare "200 15%" ONLY when first number doesn't look like a calendar year (1900-2099)
  const m3 = q.match(/^\s*(\d+(?:[.,]\d+)?)\s+(\d+(?:[.,]\d+)?)\s*%\s*\??\s*$/i);
  if (m3) {
    const total = Number(m3[1].replace(',', '.'));
    const pct = Number(m3[2].replace(',', '.'));
    if (Number.isFinite(pct) && Number.isFinite(total) && !(total >= 1900 && total <= 2099 && Number.isInteger(total))) {
      const res = (pct / 100) * total;
      return `**${total}** ədədinin **${pct}%**-i = **${Number.isInteger(res) ? res : res.toFixed(2)}**`;
    }
  }
  return null;
}

function matchesKeywordBoundary(q: string, tokens: Set<string>, kw: string): boolean {
  if (kw.includes(' ')) {
    const qSpaced = q.replace(/[-–]+/g, ' ');
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i').test(qSpaced);
  }
  if (tokens.has(kw)) return true;
  // Allow natural Azerbaijani suffix forms only for longer stems (4+ chars)
  if (kw.length >= 4) {
    for (const tok of tokens) {
      if (tok.startsWith(kw) && tok.length <= kw.length + 5) return true;
    }
  }
  return false;
}

function tryCalculateAge(q: string): string | null {
  const currentYear = new Date().getFullYear();
  const hasBirthCue =
    /(?:tevellud|dogul|dogum|ilinde|iliyem|il\s+dog)/.test(q) ||
    (/(?:nece\s+yas|yasim\s+var|yasim\s+nece|yasi\s+nece)/.test(q) && /\b(19\d{2}|20[0-2]\d)\b/.test(q));
  if (!hasBirthCue) return null;

  const yearMatch = q.match(/\b(19\d{2}|20[0-2]\d)\b/);
  if (!yearMatch) return null;
  const year = Number(yearMatch[1]);
  if (!Number.isFinite(year) || year < 1910 || year > currentYear) return null;
  const age = currentYear - year;
  return `**${year}** təvəllüdlü insanın ${currentYear}-ci ildə yaşı təxminən **${age}** (doğum günündən asılı olaraq **${Math.max(0, age - 1)}–${age}**)-dir.`;
}

function matchStemWithAzSuffix(tokens: Set<string>, stem: string): boolean {
  if (tokens.has(stem)) return true;
  const azSuffix = /(?:nin|nın|nun|nün|in|ın|un|ün|dan|dən|da|də|ya|yə|a|ə|i|ı|u|ü|dər|dir|dır|dur|dür)$/;
  for (const tok of tokens) {
    if (!tok.startsWith(stem)) continue;
    if (stem.length <= 3) {
      // Strict short-stem suffixes so "cin" doesn't match "cins", "abs" allows "absin"
      if (tok === stem || ['in', 'a', 'da', 'dan', 'nin', 'dir'].includes(tok.slice(stem.length))) {
        return true;
      }
      continue;
    }
    const rest = tok.slice(stem.length);
    if (!rest || (rest.length <= 5 && azSuffix.test(tok))) return true;
  }
  return false;
}

function matchesAliasPhrase(q: string, tokens: Set<string>, alias: string): boolean {
  if (alias.includes(' ')) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:[a-z]{0,4})?(?:$|[^a-z0-9])`, 'i').test(q);
  }
  return matchStemWithAzSuffix(tokens, alias);
}

function tryLookupCountryOrCapital(q: string, tokens: Set<string>): UveysReply | null {
  const asksCapital = /(paytaxt|merkez\s+seher|capital)/.test(q);
  const asksCountryOfCapital = asksCapital && /(hansi\s+olke|neyin\s+paytaxt|hara|kimin)/.test(q);
  const asksContinent = /(qite|materik|continent)/.test(q);
  const asksWhere = /(harada|haradir|hardadir|harda\s+yerlesir)/.test(q);

  if (asksCountryOfCapital) {
    for (const c of COUNTRIES) {
      if (c.capitalAliases.some((a) => matchesAliasPhrase(q, tokens, a))) {
        return {
          badge: 'Coğrafiya',
          text: `**${c.capital}** — **${c.name}** ölkəsinin paytaxtıdır (${c.continent}).`,
        };
      }
    }
  }

  // Country -> Capital / Continent / Where
  for (const c of COUNTRIES) {
    if (c.aliases.some((a) => matchesAliasPhrase(q, tokens, a))) {
      if (asksCapital) {
        return {
          badge: 'Coğrafiya',
          text: `**${c.name}** ölkəsinin paytaxtı **${c.capital}** şəhəridir (${c.continent}).`,
        };
      }
      if (asksContinent || asksWhere) {
        return {
          badge: 'Coğrafiya',
          text: `**${c.name}** **${c.continent}** yerləşir, paytaxtı isə **${c.capital}** şəhəridir.`,
        };
      }
      // Only reply with brief country card if the entire prompt is JUST the country name (e.g. "Fransa" or "Fransa?")
      if (tokens.size === 1) {
        return {
          badge: 'Ölkə Məlumatı',
          text: `**${c.name}** — paytaxtı **${c.capital}**, yerləşdiyi bölgə: **${c.continent}**.`,
        };
      }
    }
  }

  // Capital mentioned with "harada / hansı ölkə"
  if (asksWhere || /(hansi\s+olke)/.test(q)) {
    for (const c of COUNTRIES) {
      if (c.capitalAliases.some((a) => matchesAliasPhrase(q, tokens, a))) {
        return {
          badge: 'Coğrafiya',
          text: `**${c.capital}** — **${c.name}** ölkəsinin paytaxtıdır (${c.continent}).`,
        };
      }
    }
  }

  return null;
}

function tryTranslateAzEn(qRawLower: string, qFolded: string): UveysReply | null {
  const wantsToEn = /(ingilisc[ae]|ingilis\s+dilinde|english\s+translation|to\s+english|in\s+english)/.test(qFolded);
  const wantsToAz = /(azerbaycanc[ae]|azerice|az\s+dilinde|to\s+azerbaijani)/.test(qFolded);
  const wantsMeaning = /(tercume|ne\s+demek|menasi\s+ne|nece\s+deyilir|nece\s+yazilir)/.test(qFolded);
  const isLearningQuestion = /(oyren|oyret|ders|kurs|muellim|kitab|tarix|imtahan|qrammatika)/.test(qFolded);
  if (isLearningQuestion && !wantsMeaning) return null;
  if (!wantsToEn && !wantsToAz && !wantsMeaning) {
    const hasBareLangWord = /\b(?:ingilis|english|eng)\b/.test(qFolded);
    const wordCount = qFolded.split(/\s+/).filter(Boolean).length;
    if (!hasBareLangWord || wordCount > 4) return null;
  }

  // Preserve original Azerbaijani diacritics to disambiguate "şəhər" (City) vs "səhər" (Morning)
  if (wantsToEn || (wantsMeaning && !wantsToAz)) {
    if (/(?:^|[^a-zəöüçşğıi])şəhər(?:$|[^a-zəöüçşğıi])/i.test(qRawLower)) {
      return { badge: 'Tərcümə (AZ → EN)', text: `**Şəhər** → **City**` };
    }
    if (/(?:^|[^a-zəöüçşğıi])səhər(?:$|[^a-zəöüçşğıi])/i.test(qRawLower)) {
      return { badge: 'Tərcümə (AZ → EN)', text: `**Səhər** → **Morning**` };
    }
  }

  const stripPromptNoise = (text: string) =>
    text
      .replace(
        /(ingilisce|ingilis\s+dilinde|ingilis|english|azerbaycanca|azerbaycan\s+dilinde|tercume\s*et|tercume|ne\s+demekdir|ne\s+demek|menasi\s+nedir|menasi\s+ne|nece\s+deyilir|nece\s+yazilir|sozunun|sozu|dilinde|\?|!|\.|,)/gi,
        ' '
      )
      .replace(/\s+/g, ' ')
      .trim();

  const cleaned = stripPromptNoise(qFolded);
  if (!cleaned) return null;
  const cleanedTokens = new Set(cleaned.split(/[^a-z0-9]+/).filter(Boolean));

  // Try longest phrase matches first so "sabahin xeyir" wins over "salam"
  const sortedEntries = [...AZ_EN_DICT].sort((a, b) => {
    const maxA = Math.max(...a.azKeys.map((k) => k.length), ...a.enKeys.map((k) => k.length));
    const maxB = Math.max(...b.azKeys.map((k) => k.length), ...b.enKeys.map((k) => k.length));
    return maxB - maxA;
  });

  if (wantsToEn || !wantsToAz) {
    for (const entry of sortedEntries) {
      for (const k of entry.azKeys) {
        if (k.includes(' ') ? cleaned.includes(k) : cleanedTokens.has(k)) {
          return {
            badge: 'Tərcümə (AZ → EN)',
            text: `**${entry.az}** → **${entry.en}**`,
          };
        }
      }
    }
  }

  if (wantsToAz || wantsMeaning) {
    for (const entry of sortedEntries) {
      for (const k of entry.enKeys) {
        if (k.includes(' ') ? cleaned.includes(k) : cleanedTokens.has(k)) {
          return {
            badge: 'Tərcümə (EN → AZ)',
            text: `**${entry.en}** → **${entry.az}**`,
          };
        }
      }
    }
  }

  return null;
}

const ALL_KNOWLEDGE: KnowledgeEntry[] = [
  ...EVERYDAY_AZ_PRE2025,
  ...HISTORY_PRE2025,
  ...SCIENCE_TECH_PRE2025,
  ...CULTURE_SPORTS_LIFE_PRE2025,
  ...EXTENDED_KNOWLEDGE,
  ...KNOWLEDGE_BASE,
];

function normalizeColloquialAz(text: string): string {
  return text
    .replace(/\badn\b/g, 'adin')
    .replace(/\bnedi\b/g, 'nedir')
    .replace(/\bkimdi\b/g, 'kimdir')
    .replace(/\bnecedi\b/g, 'necedir')
    .replace(/\bhansidi\b/g, 'hansidir')
    .replace(/\byoxdu\b/g, 'yoxdur')
    .replace(/\bduzdu\b/g, 'duzdur')
    .replace(/\bhardadi\b/g, 'haradadir')
    .replace(/\bharadi\b/g, 'haradir')
    .replace(/\bneydi\b/g, 'nedir')
    .replace(/\bseg\b/g, 'sehv')
    .replace(/\s+/g, ' ')
    .trim();
}

function tryWordMath(q: string): string | null {
  const m = q.match(
    /(-?\d+(?:[.,]\d+)?)\s*(ustegel|plus|topla|cix|minus|vur|vuraq|vurulsun|bol|bolunsun)\s*(-?\d+(?:[.,]\d+)?)/
  );
  if (!m) return null;
  const a = Number(m[1].replace(',', '.'));
  const op = m[2];
  const b = Number(m[3].replace(',', '.'));
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  let res: number;
  let sym: string;
  if (op === 'ustegel' || op === 'plus' || op === 'topla') {
    res = a + b;
    sym = '+';
  } else if (op === 'cix' || op === 'minus') {
    res = a - b;
    sym = '-';
  } else if (op === 'vur' || op === 'vuraq' || op === 'vurulsun') {
    res = a * b;
    sym = '×';
  } else {
    if (b === 0) return 'Sıfıra bölmək mümkün deyil.';
    res = a / b;
    sym = '÷';
  }
  const formatted = Number.isInteger(res) ? String(res) : res.toFixed(4).replace(/\.?0+$/, '');
  return `${a} ${sym} ${b} = **${formatted}**`;
}

function extractTopicBefore(qRaw: string, keywords: string[]): string {
  let clean = qRaw.trim();
  for (const kw of keywords) {
    const re = new RegExp(`\\b${kw}\\b.*$`, 'i');
    clean = clean.replace(re, '');
  }
  clean = clean
    .replace(/(haqqinda|ucun|üçün|haqqında|mənə|mene|bir|yaxsi|yaxşı|yaz|ver|düzəlt|duzelt|olsun|:)/gi, '')
    .trim();
  return clean.slice(0, 42);
}

function activeLangFromBase(langCode: string): string {
  const c = (langCode || 'az').toLowerCase().slice(0, 2);
  return c === 'en' || c === 'tr' || c === 'ru' ? c : 'az';
}

function tryDateCountdown(q: string): string | null {
  if (!/(nece\s+gun|kac\s+gun|how\s+many\s+days|сколько\s+дней)/.test(q)) return null;
  if (!/(qal|qaldi|qalib|left|until|осталось)/.test(q)) return null;
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());

  const dateMatch = q.match(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b/);
  if (dateMatch) {
    const day = Number(dateMatch[1]);
    const month = Number(dateMatch[2]);
    const year = Number(dateMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 2000 && year <= 2100) {
      const targetUtc = Date.UTC(year, month - 1, day);
      const diffDays = Math.round((targetUtc - todayUtc) / 86_400_000);
      const fmt = `${String(day).padStart(2, '0')}.${String(month).padStart(2, '0')}.${year}`;
      if (diffDays === 0) return `**${fmt}** elə **bu gündür**!`;
      if (diffDays > 0) return `**${fmt}** tarixinə **${diffDays} gün** qalıb.`;
      return `**${fmt}** tarixindən **${Math.abs(diffDays)} gün** keçib.`;
    }
  }

  if (/(yeni\s+il|new\s+year|новый\s+год)/.test(q)) {
    const nextYear = now.getFullYear() + 1;
    const targetUtc = Date.UTC(nextYear, 0, 1);
    const diffDays = Math.round((targetUtc - todayUtc) / 86_400_000);
    return `**01.01.${nextYear}** Yeni ilə **${diffDays} gün** qalıb!`;
  }
  return null;
}

// ============================================================
// UveysAI v2.0 Conversational Answer Engine
// ============================================================
function tryLookupPlatformEntity(
  q: string,
  qTokens: Set<string>,
  platformData?: UveysPlatformData
): (UveysReply & { nextMemory?: Partial<UveysChatMemory> }) | null {
  if (/^(?:menim\s+adim|adim)\s+/i.test(q) && !/(?:nedir|kimdir|kimdi|haqqinda)/.test(q)) {
    return null;
  }
  const cleanedQ = foldLatinDiacritics(cleanEncyclopediaTopic(q).toLowerCase()).trim();
  const isUveysCreatorQuery =
    /(?:^|\s)(?:uveys\s+suleymanov|suleymanov\s+uveys|suleymanov)(?:\s|$)/.test(q) ||
    /^(?:uveys|@uveys)\??$/.test(q);
  const isQaimzekiCreatorQuery =
    /(?:(?:ismutfagat|qaimzeki).*(?:kim|yarad|sahib|qur)|(?:kim|yarad|sahib|qur).*(?:ismutfagat|qaimzeki))/.test(q);

  if (isQaimzekiCreatorQuery) {
    return {
      badge: 'ismutfagat',
      text: '**ismutfagat** platformasını və onun özəl süni intellekti olan **UveysAI**-nı **Uveys Suleymanov** (`@uveys`) yaradıb.\n\n• Platformada uzun videolar, Shorts, 24 saatlıq statuslar, mesajlar və hamı üçün pulsuz 18+/porno qoruyucusu mövcuddur.',
      nextMemory: { lastTopic: 'identity', pendingQuiz: null },
    };
  }

  if (isUveysCreatorQuery) {
    const uveysProfile = platformData?.profiles?.find(
      (p) =>
        p.handle?.toLowerCase() === 'uveys' ||
        foldLatinDiacritics((p.displayName || '').toLowerCase()).includes('uveys suleymanov')
    );
    const uveysChannel = platformData?.channels?.find(
      (c) => c.handle?.toLowerCase() === 'uveys' || c.ownerId === uveysProfile?.uid
    );
    const followers = uveysProfile?.followersCount ?? uveysChannel?.subscribersCount;
    const bio = uveysProfile?.bio || uveysChannel?.description || '';
    const extra = [
      bio ? `• **Haqqında:** ${bio}` : '',
      typeof followers === 'number' ? `• **İzləyici / Abunəçi:** ${followers.toLocaleString('az-AZ')}` : '',
      uveysChannel ? `• **Kanal:** ${uveysChannel.name} (\`@${uveysChannel.handle}\`) · ${uveysChannel.videosCount} video` : '',
    ]
      .filter(Boolean)
      .join('\n');
    return {
      badge: 'ismutfagat Yaradıcısı',
      text: `**Uveys Suleymanov** (\`@${uveysProfile?.handle || 'uveys'}\`) — **ismutfagat** platformasının və **UveysAI**-nın yaradıcısı, həmçinin aktiv kontent müəllifidir.${extra ? `\n\n${extra}` : ''}`,
      nextMemory: { lastTopic: 'identity', pendingQuiz: null },
    };
  }

  if (/^(?:ismutfagat|qaimzeki)\??$/.test(cleanedQ) || /(?:(?:ismutfagat|qaimzeki)\s+nedir|(?:ismutfagat|qaimzeki)\s+haqqinda)/.test(q)) {
    return {
      badge: 'ismutfagat',
      text: '**ismutfagat** — **Uveys Suleymanov** tərəfindən yaradılmış Azərbaycan dilli sosial video, Shorts, status və mesajlaşma platformasıdır. Burada həmçinin sıfırdan qurulmuş **UveysAI** və hamı üçün pulsuz porno/18+ qoruma sistemi işləyir.',
      nextMemory: { lastTopic: 'identity', pendingQuiz: null },
    };
  }

  if (!platformData || !cleanedQ || cleanedQ.length < 2) return null;

  // Match any platform profile by handle or display name (never match generic short words)
  const strippedHandle = cleanedQ.replace(/^@/, '');
  const asksAboutPersonOrChannel =
    /(?:kimdir|kimdi|nedir|nedi|haqqinda|barede|melumat|profil|kanal)/.test(q) ||
    q.trim().startsWith('@') ||
    cleanedQ.split(' ').length <= 2;

  if (asksAboutPersonOrChannel && platformData.profiles?.length) {
    const matchedProfile = platformData.profiles.find((p) => {
      const pName = foldLatinDiacritics((p.displayName || '').toLowerCase()).trim();
      const pHandle = foldLatinDiacritics((p.handle || '').toLowerCase()).trim();
      if (pHandle && pHandle.length >= 3 && (strippedHandle === pHandle || qTokens.has(pHandle))) {
        return true;
      }
      if (pName && pName.length >= 3) {
        if (cleanedQ === pName) return true;
        if (pName.includes(' ') && cleanedQ.length >= 5) {
          const escaped = cleanedQ.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          if (new RegExp(`(?:^|\\s)${escaped}(?:\\s|$)`, 'i').test(pName)) return true;
        }
      }
      return false;
    });

    if (matchedProfile) {
      const ch = platformData.channels?.find(
        (c) => c.ownerId === matchedProfile.uid || c.handle === matchedProfile.handle
      );
      const userVideosCount =
        platformData.videos?.filter((v) => v.authorId === matchedProfile.uid).length ??
        ch?.videosCount ??
        matchedProfile.postsCount;
      const lines = [
        matchedProfile.bio ? `• **Haqqında:** ${matchedProfile.bio}` : '',
        `• **İzləyici:** ${(matchedProfile.followersCount || 0).toLocaleString('az-AZ')}`,
        `• **Video / Paylaşım:** ${userVideosCount}`,
        ch ? `• **Kanal:** ${ch.name} (\`@${ch.handle}\`)` : '',
      ]
        .filter(Boolean)
        .join('\n');

      return {
        badge: 'ismutfagat Profili',
        text: `**${matchedProfile.displayName}** (\`@${matchedProfile.handle}\`) — **ismutfagat** platformasının istifadəçisi və yaradıcısıdır.\n\n${lines}`,
        nextMemory: { lastTopic: 'profile', pendingQuiz: null },
      };
    }
  }

  // Match any platform channel by name or handle
  if (asksAboutPersonOrChannel && platformData.channels?.length) {
    const matchedChannel = platformData.channels.find((c) => {
      const cName = foldLatinDiacritics((c.name || '').toLowerCase()).trim();
      const cHandle = foldLatinDiacritics((c.handle || '').toLowerCase()).trim();
      return (
        (cHandle && cHandle.length >= 3 && strippedHandle === cHandle) ||
        (cName && cName.length >= 4 && cleanedQ === cName)
      );
    });
    if (matchedChannel) {
      return {
        badge: 'ismutfagat Kanalı',
        text: `**${matchedChannel.name}** (\`@${matchedChannel.handle}\`) — **ismutfagat** kanalıdır.\n\n• **Sahibi:** ${matchedChannel.ownerName}\n• **Abunəçi:** ${(matchedChannel.subscribersCount || 0).toLocaleString('az-AZ')}\n• **Video sayı:** ${matchedChannel.videosCount}${matchedChannel.description ? `\n• **Təsvir:** ${matchedChannel.description}` : ''}`,
        nextMemory: { lastTopic: 'channel', pendingQuiz: null },
      };
    }
  }

  return null;
}

export function answerUveysQuestion(
  question: string,
  ctx: UveysContextSnapshot,
  diagnostics: DiagnosticIssue[],
  violations: ModerationFinding[],
  memory: UveysChatMemory = {},
  platformData?: UveysPlatformData
): UveysReply & { nextMemory?: Partial<UveysChatMemory> } {
  const qRaw = question.trim();
  const baseLang =
    memory.preferredLang && !isBlockedLangCode(memory.preferredLang)
      ? memory.preferredLang
      : !isBlockedLangCode(ctx.lang)
        ? ctx.lang || 'az'
        : 'az';

  if (!qRaw) {
    return {
      text:
        getNativePhraseSet(baseLang)?.greeting(memory.rememberedName || ctx.userDisplayName || '') ||
        'Salam! İstənilən sualını yaz — söhbət edək, xəta düzəldək və ya hesabla/yazı köməyi edim.',
    };
  }

  // Strict block: Hebrew / Israeli language is not supported
  if (isHebrewBlocked(qRaw)) {
    const refusal = getHebrewRefusal(baseLang);
    return {
      badge: refusal.badge,
      text: refusal.text,
      nextMemory: { pendingQuiz: null },
    };
  }

  const q = normalizeColloquialAz(foldLatinDiacritics(qRaw.toLowerCase()));
  const qTokens = new Set(q.split(/[^a-z0-9]+/i).filter(Boolean));
  const displayName = memory.rememberedName || ctx.userDisplayName || '';

  // 1) Safety / Moderation guard
  const modCheck = moderateContent([qRaw]);
  const isModerationTestQuestion =
    qTokens.has('yoxla') ||
    qTokens.has('test') ||
    qTokens.has('qayda') ||
    qTokens.has('qaydalar') ||
    q.includes('silinirmi') ||
    q.includes('qadagandir');

  if (!modCheck.allowed) {
    if (isModerationTestQuestion) {
      return {
        badge: 'Qayda Pozuntusu Aşkarlandı',
        text: `UveysAI bu mətni **BLOKLAYIR**.\n\n• Səbəb: ${modCheck.reason}\n• Aşkarlanan: \`${modCheck.matchedTerms.join(', ')}\`\n\nPaylaşım zamanı bu cür məzmun göndərən hesab ismutfagat qaydalarına əsasən dərhal silinir və bloklanır.`,
        actions: [{ id: 'open_mod', label: 'Qayda və test', kind: 'open_moderation' }],
        nextMemory: { lastTopic: 'moderation' },
      };
    }
    return {
      badge: 'Təhlükəsizlik Xəbərdarlığı',
      text: `Bu ifadə UveysAI qaydalarına ziddir (${modCheck.reason}). ismutfagat-da porno və pornoya oxşar məzmun qəti qadağandır — belə məzmun paylaşan hesablar silinir. Zəhmət olmasa təmiz dildə yaz.`,
      actions: [{ id: 'scan_mod', label: 'Skan et', kind: 'scan_moderation' }],
      nextMemory: { lastTopic: 'moderation' },
    };
  }

  // 1b) Live ismutfagat creator, user profile & channel lookup (knows Uveys Suleymanov and every user/channel on the app)
  const platformReply = tryLookupPlatformEntity(q, qTokens, platformData);
  if (platformReply) {
    return { ...platformReply, isDeterministic: true };
  }

  // 2) User's name: recall vs save (NEVER save question words like "nə" as user's name!)
  if (/(?:menim\s+adim|adim|adimi)\s+(?:nedir|ne|kimdir|bilirsen|xatirlayirsan)/.test(q)) {
    if (displayName) {
      return {
        badge: 'Yaddaş',
        text: `Sənin adın **${displayName}**-dir!`,
        nextMemory: { lastTopic: 'greeting', pendingQuiz: null },
      };
    }
    return {
      badge: 'Yaddaş',
      text: 'Hələ adını mənə deməmisən. **"Mənim adım ..."** yazsan yadda saxlayaram!',
      nextMemory: { lastTopic: 'greeting', pendingQuiz: null },
    };
  }
  const nameMatch = qRaw.match(
    /(?:mənim\s+adım|menim\s+adim|adım|adim|my\s+name\s+is)\s+([A-Za-zƏəİıÖöÜüÇçŞşĞğ]{2,20})/i
  );
  if (nameMatch) {
    const rawCandidate = nameMatch[1].trim();
    const foldedCandidate = foldLatinDiacritics(rawCandidate.toLowerCase());
    const INVALID_NAMES = new Set([
      'ne', 'nedir', 'kim', 'kimdir', 'hansi', 'nece', 'niye', 'yox', 'bilirsen', 'bilmirem',
      'var', 'yoxdur', 'what', 'who', 'is', 'the', 'qoy', 'olsun', 'yaz', 'de',
      'sehv', 'duz', 'duzgun', 'pis', 'yaxsi', 'uzun', 'qisa', 'burda', 'deyis', 'deyisdi',
      'yazilib', 'gedir', 'unuduldu', 'qalib', 'cixdi', 'geldi', 'cox', 'az', 'hec',
    ]);
    const cleanName = rawCandidate.replace(/(dir|dır|dur|dür)$/i, '').trim();
    if (!INVALID_NAMES.has(foldedCandidate) && !INVALID_NAMES.has(foldLatinDiacritics(cleanName.toLowerCase())) && cleanName.length >= 2) {
      return {
        badge: 'Yaddaş',
        text: `Şad oldum, **${cleanName}**! Adını yadda saxladım. Sənə necə kömək edə bilərəm?`,
        nextMemory: { rememberedName: cleanName, lastTopic: 'greeting', pendingQuiz: null },
      };
    }
  }

  // 2a) Natural Azerbaijani personal questions & small talk about UveysAI (NEVER send to Wikipedia!)
  if (
    /(?:^|\s)(?:adin|adiniz|ismin)\s*(?:nedir|ne|nə|kim|kimdir)\b|what\s+is\s+your\s+name|your\s+name|sene\s+nece\s+(?:muraciet|cagir)|adiniz\s+ne/.test(
      q
    )
  ) {
    return {
      badge: 'UveysAI',
      text: `Mənim adım **UveysAI**-dır! **ismutfagat** platformasının süni intellekt köməkçisiyəm.${displayName ? ` Sənə necə kömək edə bilərəm, ${displayName}?` : ' Sənin adın nədir?'}`,
      nextMemory: { lastTopic: 'identity', pendingQuiz: null },
    };
  }
  if (/(?:nece\s+yasin\s+var|yasin\s+necedir|yasin\s+nece|nece\s+yasindasan|when\s+were\s+you\s+born)/.test(q)) {
    return {
      badge: 'UveysAI',
      text: 'Mən süni intellektəm, yaşım yoxdur — amma həmişə təzə, sürətli və aktivəm!',
      nextMemory: { lastTopic: 'identity', pendingQuiz: null },
    };
  }
  if (/(?:haralisan|harada\s+yasayirsan|harda\s+yasayirsan|harda\s+qalirsan|harada\s+qalirsan|olken\s+hansi|yerin\s+haradir)/.test(q)) {
    return {
      badge: 'UveysAI',
      text: 'Mən birbaşa **ismutfagat** tətbiqinin içində fəaliyyət göstərən **UveysAI** köməkçisiyəm!',
      nextMemory: { lastTopic: 'identity', pendingQuiz: null },
    };
  }
  if (/(?:ne\s+edirsen|neynirsen|ne\s+is\s+gorursen|neye\s+baxirsan|mesguliyetin)/.test(q)) {
    return {
      badge: 'UveysAI',
      text: 'Buradayam, ismutfagat-ı qoruyuram və sənin suallarını cavablayıram. Nə haqqında danışaq?',
      nextMemory: { lastTopic: 'greeting', pendingQuiz: null },
    };
  }
  if (/(?:dostumsan|menim\s+dostum|dost\s+olaq|qardasimsan|menimle\s+dost)/.test(q)) {
    return {
      badge: 'UveysAI',
      text: `Əlbəttə, dostuq${displayName ? ` ${displayName}` : ''}! Nə vaxt istəsən yaza bilərsən, həmişə buradayam.`,
      nextMemory: { lastTopic: 'greeting', pendingQuiz: null },
    };
  }
  if (/(?:oglansan|qizsan|cinsin\s+nedir|qadin|kisi\s+yoxsa)/.test(q) && /(?:yoxsa|sen|cinsin)/.test(q)) {
    return {
      badge: 'UveysAI',
      text: 'Mən süni intellektəm — nə oğlanam, nə də qız, sadəcə sənin köməkçin **UveysAI**-yam.',
      nextMemory: { lastTopic: 'identity', pendingQuiz: null },
    };
  }
  if (/(?:telefonun\s+var|yemek\s+yeyirsen|yatirsan|yorulursan|insansan|robotsan|canlisan)/.test(q)) {
    return {
      badge: 'UveysAI',
      text: 'Xeyr, mən insan deyiləm — 24 saat yorulmadan, yatmadan işləyən **UveysAI** süni intellektəm!',
      nextMemory: { lastTopic: 'identity', pendingQuiz: null },
    };
  }
  if (/(?:anlayirsan\s+meni|meni\s+basa\s+dusursen|basa\s+dusursen|meni\s+esidirsen|sesimi\s+esidirsen)/.test(q)) {
    return {
      badge: 'UveysAI',
      text: 'Bəli, səni aydın başa düşürəm! Sualını yaz, bacardığım qədər dəqiq cavab verim.',
      nextMemory: { lastTopic: 'greeting', pendingQuiz: null },
    };
  }
  if (/(?:meni\s+sevirsen|seni\s+sevirem|sevirsenmi)/.test(q)) {
    return {
      badge: 'UveysAI',
      text: `Çox sağ ol${displayName ? ` ${displayName}` : ''}! Mən süni intellekt olduğum üçün insan kimi hiss etmirəm, amma sənə kömək etməyi çox xoşlayıram.`,
      nextMemory: { lastTopic: 'greeting', pendingQuiz: null },
    };
  }
  if (/^(?:yaxsiyam|men\s+de\s+yaxsiyam|ela\s+yam|elayam|cox\s+yaxsiyam|pis\s+deyilem|normal|idare\s+eder)[\s!?.]*$/.test(q)) {
    return {
      text: `Lap yaxşı${displayName ? ` ${displayName}` : ''}! Bu gün nə haqqında söhbət edək və ya nədə kömək edim?`,
      nextMemory: { lastTopic: 'greeting', pendingQuiz: null },
    };
  }
  if (/^(?:beli|he|he\s+de|aha|ok|oldu|tamam|yaxsi|basa\s+dusdum|anladim|yox|xeyr|bilmirem|hmm|hm|ha)[\s!?.]*$/.test(q)) {
    return {
      text: 'Tamam! Başqa sualın varsa rahat yaz, buradayam.',
      nextMemory: { pendingQuiz: null },
    };
  }
  if (/^(?:kimsen|sen\s+kimsen|siz\s+kimsiniz)[\s!?.]*$/.test(q)) {
    return {
      badge: 'UveysAI',
      text: 'Mən **UveysAI**-yam — **ismutfagat** platformasının ağıllı süni intellekt köməkçisi. İstənilən sualını yaza bilərsən!',
      nextMemory: { lastTopic: 'identity', pendingQuiz: null },
    };
  }

  // 2b) Interactive quiz answer grading — NEVER lock out real questions!
  if (memory.pendingQuiz) {
    const quiz = memory.pendingQuiz;
    const normalizedGuess = q.replace(/^cavab\s*:\s*/i, '').replace(/\s+/g, ' ').trim();
    const matched = quiz.answers.some((ans) => {
      const foldedAns = foldLatinDiacritics(ans.toLowerCase());
      return (
        normalizedGuess === foldedAns ||
        (foldedAns.length >= 3 && normalizedGuess.split(' ').includes(foldedAns)) ||
        (normalizedGuess.length >= 4 && foldedAns === normalizedGuess)
      );
    });
    if (matched) {
      return {
        badge: 'Doğrudur!',
        text: `Afərin${displayName ? ` ${displayName}` : ''}! Düzgün cavab: **${quiz.correctLabel}**.\n\n*Başqa sual istəyirsənsə **"sual ver"** yaz.*`,
        nextMemory: { pendingQuiz: null, lastTopic: 'quiz' },
      };
    }
    const looksLikeNewQuestion =
      qRaw.includes('?') ||
      qTokens.size > 3 ||
      /(nedir|kimdir|haradir|ne\s+vaxt|necenci|nece|hansi|niye|paytaxt|tarix|muharibe|sual\s+ver|viktorina|salam|necesen|letife|tapmaca|tebrik|dollar|iphone|google|chatgpt|youtube)/.test(
        q
      );
    // Only grade as a wrong quiz guess if explicitly prefixed with "cavab:" or a bare 1-word/number attempt
    if (!looksLikeNewQuestion && (/^cavab\s*:/i.test(q) || (/^\d+$/.test(normalizedGuess) && qTokens.size === 1))) {
      return {
        badge: 'Cavab',
        text: `Düzgün cavab: **${quiz.correctLabel}**.\n\n*Növbəti sual üçün **"sual ver"** yaz.*`,
        nextMemory: { pendingQuiz: null, lastTopic: 'quiz' },
      };
    }
    // Otherwise let the user's new question proceed normally (and clear pendingQuiz below)
  }

  // 2c) Start interactive quiz
  if (/(?:^|\s)(sual ver|mene sual ver|viktorina|test ele|bilik testi)(?:\s|$|\?|!)/.test(q)) {
    const nextQuiz = pickRandom(QUIZ_QUESTIONS);
    return {
      badge: 'Viktorina',
      text: `**Sual:** ${nextQuiz.q}\n\n*Cavabını birbaşa yaz!*`,
      nextMemory: { pendingQuiz: nextQuiz, lastTopic: 'quiz' },
    };
  }

  // 3) Follow-ups ("daha ətraflı", "başqa ideya", "davam et")
  if (/^(daha etrafli|etrafli|davam|davam et|basqa|basqasi|yenisini|yenisi|yene)$/.test(q)) {
    if (memory.lastTopic === 'ideas') {
      const picks = [...VIDEO_IDEAS].sort(() => Math.random() - 0.5).slice(0, 3);
      return {
        badge: 'Yeni İdeyalar',
        text: `Buyur, başqa 3 ideya:\n\n${picks.map((p, i) => `${i + 1}. ${p}`).join('\n')}`,
        nextMemory: { lastTopic: 'ideas' },
      };
    }
    if (memory.lastTopic === 'joke') {
      return { badge: 'Lətifə', text: pickRandom(JOKES), nextMemory: { lastTopic: 'joke' } };
    }
    if (memory.lastTopic === 'motivation') {
      return { badge: 'Motivasiya', text: pickRandom(MOTIVATIONS), nextMemory: { lastTopic: 'motivation' } };
    }
    if (memory.lastTopic === 'quiz') {
      const nextQuiz = pickRandom(QUIZ_QUESTIONS);
      return {
        badge: 'Viktorina',
        text: `**Sual:** ${nextQuiz.q}\n\n*Cavabını birbaşa yaz!*`,
        nextMemory: { pendingQuiz: nextQuiz, lastTopic: 'quiz' },
      };
    }
    if (memory.lastTopic) {
      const entry = ALL_KNOWLEDGE.find((k) => k.id === memory.lastTopic);
      if (entry?.more) {
        return { badge: entry.badge, text: entry.more, nextMemory: { lastTopic: entry.id } };
      }
    }
  }

  // 4) Utility: Random range BEFORE math so "1-10 arası rəqəm" doesn't evaluate as 1-10=-9
  const randRange =
    q.match(
      /(?:tesadufi|random|sec|reqem|sayi)?\s*(\d+)\s*[-–]\s*(\d+)\s*(?:arasi|araligi|reqem|sayi|arasinda)/
    ) ||
    q.match(
      /(\d+)\s*[-–]?(?:dan|den)\s+(\d+)\s*[-–]?(?:ya|ye|a|e)\s*(?:qeder|kimi)?.*(?:tesadufi|random|reqem|sayi)/
    );
  if (randRange) {
    const a = Number(randRange[1]);
    const b = Number(randRange[2]);
    if (Number.isFinite(a) && Number.isFinite(b) && b > a && b - a <= 1000000) {
      const r = Math.floor(Math.random() * (b - a + 1)) + a;
      return { badge: 'Təsadüfi Rəqəm', text: `${a}–${b} arası seçilən rəqəm: **${r}**`, isDeterministic: true };
    }
  }

  // 4b) Utility: Word-based math ("5 vur 5", "10 ustegel 20", "100 bol 4")
  const wordMath = tryWordMath(q);
  if (wordMath) {
    return { badge: 'Hesablama', text: wordMath, isDeterministic: true, nextMemory: { lastTopic: 'math', pendingQuiz: null } };
  }

  // 4b2) Utility: Square root, squares, cubes & Azerbaijani powers ("144 kvadrat kökü", "5-in kubu", "√144")
  const rootOrPow = trySquareRootAz(qRaw, q);
  if (rootOrPow) {
    return { badge: 'Hesablama', text: rootOrPow, isDeterministic: true, nextMemory: { lastTopic: 'math', pendingQuiz: null } };
  }

  // 4c) Utility: Percentage & Math (never treat year spans like "1939-1945 müharibəsi" as subtraction!)
  const pct = tryPercentageMath(q);
  if (pct) {
    return { badge: 'Hesablama', text: pct, isDeterministic: true, nextMemory: { lastTopic: 'math' } };
  }
  const isYearRange = /\b(1[0-9]{3}|20[0-2]\d)\s*[-–]\s*(1[0-9]{3}|20[0-2]\d)\b/.test(q);
  const isBareClockTime = /^\s*(?:[01]?\d|2[0-3]):[0-5]\d\s*\??\s*$/.test(qRaw);
  const hasMathIntent =
    !isYearRange &&
    !isBareClockTime &&
    !/[a-z]{3,}/i.test(
      q.replace(/(necedir|neceye|nece|eleyir|edir|hesabla|cavab|topla|cix|vur|bol|misal|equals|kvadrat|koku|kok|kubu|kub|ustu|ust|sqrt)/gi, '')
    );
  if (hasMathIntent && (/(?:[\d)]\s*[+\-*/×÷^:]\s*[\d(])|(?:√\s*\d)/.test(qRaw)) && !qRaw.includes('http')) {
    const mathAnswer = tryEvaluateMath(qRaw);
    if (mathAnswer) {
      return { badge: 'Hesablama', text: mathAnswer, isDeterministic: true, nextMemory: { lastTopic: 'math' } };
    }
  }

  // 5) Utility: Unit conversion (only non-currency conversions are marked deterministic; live FX can hit web search)
  const conv = tryConvertUnit(q);
  if (conv) {
    const isFx = conv.includes('istinad məzənnəsi');
    return { badge: 'Çevirmə', text: conv, isDeterministic: !isFx, nextMemory: { lastTopic: 'math' } };
  }

  // 5b) Utility: Age calculator
  const ageReply = tryCalculateAge(q);
  if (ageReply) {
    return { badge: 'Yaş Hesabı', text: ageReply, isDeterministic: true, nextMemory: { lastTopic: 'math' } };
  }

  // 5c) Utility: AZ <-> EN translation
  const translationReply = tryTranslateAzEn(qRaw.toLowerCase(), q);
  if (translationReply) {
    return { ...translationReply, isDeterministic: true, nextMemory: { lastTopic: 'english' } };
  }

  // 5d) Knowledge: Countries & Capitals
  const geoReply = tryLookupCountryOrCapital(q, qTokens);
  if (geoReply) {
    return { ...geoReply, nextMemory: { lastTopic: 'geography' } };
  }

  // 6) Utility: Password generator
  if (/(sifre yarat|parol yarat|guclu sifre|password|sifre duzelt)/.test(q)) {
    const pw = generateStrongPassword();
    return {
      badge: 'Güclü Şifrə',
      text: `Sənin üçün təhlükəsiz şifrə hazırladım:\n\n\`${pw}\`\n\nBu şifrə böyük/kiçik hərf, rəqəm və simvol ehtiva edir. Heç kimlə paylaşma.`,
      isDeterministic: true,
      nextMemory: { lastTopic: 'security' },
    };
  }

  // 7) Utility: Random / Coin / Dice
  if (/(qepik at|yazi tura|coin)/.test(q)) {
    return { badge: 'Oyun', text: `Nəticə: **${Math.random() < 0.5 ? 'Yazı' : 'Tura'}**!`, isDeterministic: true };
  }
  if (/(zer at|dice)/.test(q)) {
    return { badge: 'Oyun', text: `Zər düşdü: **${Math.floor(Math.random() * 6) + 1}**!`, isDeterministic: true };
  }

  // 8) Utility: Text tools
  if (/^tersine yaz\s*:/i.test(q)) {
    const target = qRaw.split(':').slice(1).join(':').trim();
    if (target) {
      return { badge: 'Mətn Aləti', text: `Tərsinə:\n${target.split('').reverse().join('')}`, isDeterministic: true };
    }
  }
  if (/^(soz sayi|nece soz|herf sayi)\s*:/i.test(q)) {
    const target = qRaw.split(':').slice(1).join(':').trim();
    if (target) {
      const words = target.split(/\s+/).filter(Boolean).length;
      return {
        badge: 'Mətn Analizi',
        text: `• Söz sayı: **${words}**\n• Hərf/simvol sayı: **${target.length}**\n• Boşluqsuz: **${target.replace(/\s+/g, '').length}**`,
        isDeterministic: true,
      };
    }
  }

  // 9) Creator Studio: Title / Hashtag / Description / Shorts Script generator
  if (/(hesteg|hashtag|tag ver|taglar)/.test(q)) {
    const topic = extractTopicBefore(qRaw, ['heşteq', 'hesteg', 'hashtag', 'tag']) || 'ismutfagat';
    const slug = foldLatinDiacritics(topic.toLowerCase()).replace(/[^a-z0-9]+/g, '');
    return {
      badge: 'Heşteqlər',
      text: `**${topic}** üçün hazır heşteqlər:\n\n\`#${slug || 'video'} #ismutfagat #shorts #azerbaycan #trend #kesfet #yeni\``,
      nextMemory: { lastTopic: 'creator' },
    };
  }
  if (/(basliq yaz|basliq ver|video basligi)/.test(q)) {
    const topic = extractTopicBefore(qRaw, ['başlıq', 'basliq', 'video']) || 'Yeni Video';
    return {
      badge: 'Video Başlıqları',
      text: `**${topic}** üçün 4 cəlbedici başlıq:\n\n1. ${topic}: Bilməli olduğun 5 vacib şey!\n2. ${topic} — Hər kəsin axtardığı sadə izah\n3. Sıfırdan ${topic} (Addım-addım)\n4. ${topic} ilə bağlı ən böyük səhvlər`,
      nextMemory: { lastTopic: 'creator' },
    };
  }
  if (/(tesvir yaz|aciqlama yaz|ssenari|shorts ssenari)/.test(q)) {
    const topic =
      extractTopicBefore(qRaw, ['təsvir', 'tesvir', 'açıqlama', 'aciqlama', 'ssenari', 'shorts']) ||
      'bu mövzu';
    const slug = foldLatinDiacritics(topic.toLowerCase()).replace(/[^a-z0-9]+/g, '') || 'ismutfagat';
    return {
      badge: 'Shorts Ssenarisi',
      text: `**${topic}** üçün qısa Shorts ssenarisi:\n\n• **0–3 san (Diqqət):** "Bunu bilirsən? ${topic} əslində çox asandır!"\n• **3–20 san (Əsas hissə):** Ən vacib 2–3 məqamı sadə və sürətli göstər.\n• **20–30 san (Çağırış):** "Bəyəndinsə saxla və növbəti videolar üçün abunə ol!"\n\nTəklif heşteq: \`#${slug} #ismutfagat #shorts\``,
      nextMemory: { lastTopic: 'creator' },
    };
  }

  // 9a) Greeting / Holiday / Apology / Love message templates
  const greetingMsg = tryWriteGreetingOrMessage(q);
  if (greetingMsg) {
    return { ...greetingMsg, nextMemory: { lastTopic: 'messages' } };
  }

  // 9b) Image studio / image editing redirect (skip "how-to" questions like "telefonla necə şəkil çəkim?")
  if (
    /(sekil duzelt|sekil duzet|sekil yarat|sekil cek|foto duzelt|foto redakte|sekil redakte|resim\s*(?:yarat|duzelt|cek))/.test(q) &&
    !/(?:^|\s)(?:nece|how\s+to|oyret|izah|kamera|telefonla|meslehet|sirr|qayda)/.test(q)
  ) {
    return {
      badge: 'Şəkil Studiyası',
      text: 'Elə bu söhbətdə **"Bakı gecə şəkil yarat"** kimi yazaraq yeni şəkil yarada, ya da aşağıdakı foto ikonuna toxunub öz şəklinə filtr, işıq, fırlatma və yazı əlavə edə bilərsən.',
      nextMemory: { lastTopic: 'image' },
    };
  }

  // 9c) Scheduled AI messaging / UveysAI Pro (never hijack currency questions like "dollar neçədir?")
  if (
    /(uveysai\s*pro|uveys\s*pro|perumit|perumi|perumim|premium|avto\s*mesaj|planli\s*mesaj|pro\s*qiymet|pro\s*neceye|abune\s*(?:pro|qiymet|plan)|5\s*(?:azn|m\b|₼)|vaxt.*mesaj.*gonder|sec.*mesaj.*gonder)/.test(
      q
    ) ||
    /^(?:pro|pro qiymet|qiymet|qiymeti|qiymetleri)\??$/.test(q)
  ) {
    return {
      badge: 'UveysAI Pro',
      text: '**UveysAI Pro** ilə istədiyiniz şəxsi və dəqiq vaxtı seçib mesaj göndərilməsini planlaşdıra bilərsiniz.\n\n• Qiymət: **5 ₼ / ay** (AZN) · **$2.94 / ay** (USD) · **€2.70 / ay** (EUR)\n• Qeyd: **Porno və 18+ qoruyucusu pulsuzdur** və Pro almayanlar daxil bütün istifadəçilərə aiddir.\n• Açmaq üçün yuxarıdakı **Pro** düyməsinə toxunun.',
      nextMemory: { lastTopic: 'pro', pendingQuiz: null },
    };
  }

  // 10a) Exact creation date (01.01.2027) — deterministic across all languages & voice calls
  const asksCreationDate =
    /(?:(?:sen|uveysai|uveys\s+ai)\s+.*(?:ne\s*vaxt|hansi\s*tarix|necenci\s*il|ne\s*zaman|when|когда)\s+.*(?:qurul|yaran|yaradil|duzeldil|hazirlan|basla|dogul|created|built|launched|founded|made|kurul|olus|создан|появил|сделан)|(?:ne\s*vaxt|ne\s*zaman)\s+(?:qurul|yaran|yaradil|duzeldil|hazirlan|dogul)(?:dun|musan|di|ub|mısan|dın|du|ulub|ulmusan)|(?:qurulma|yaranma|yaradilma|dogum)\s*tarix|when\s+were\s+you\s+(?:created|built|made|born|launched|founded)|when\s+was\s+uveys\s*ai\s+(?:created|built|made|launched|founded)|когда\s+(?:ты\s+)?(?:был\s+)?(?:создан|появился|сделан|запущен)|ne\s+zaman\s+(?:kuruldun|yaratildin|yapildin))/i.test(
      q
    );
  if (asksCreationDate && !/(?:google|facebook|instagram|tiktok|youtube|chatgpt|apple|azerbaycan|baki|dunya|internet|tarixde)/.test(q)) {
    return {
      badge: 'UveysAI',
      text:
        activeLangFromBase(baseLang) === 'en'
          ? 'I was created on **01.01.2027**.'
          : activeLangFromBase(baseLang) === 'tr'
          ? 'Ben **01.01.2027** tarihinde kuruldum.'
          : activeLangFromBase(baseLang) === 'ru'
          ? 'Я был создан **01.01.2027**.'
          : 'Mən **01.01.2027** tarixində qurulmuşam.',
      isDeterministic: true,
      nextMemory: { lastTopic: 'identity', pendingQuiz: null },
    };
  }

  // 10b) Live date countdown ("01.01.2027-ə neçə gün qalıb?", "yeni ilə neçə gün qaldı?")
  const countdownReply = tryDateCountdown(q);
  if (countdownReply) {
    return {
      badge: 'Tarix Hesabı',
      text: countdownReply,
      isDeterministic: true,
      nextMemory: { lastTopic: 'math', pendingQuiz: null },
    };
  }

  // 10) Identity (strictly when asking directly about UveysAI itself — never hijack real questions mentioning UveysAI)
  if (
    /^(?:sen\s+kimsen|uveysai\s+kimdir|uveys\s+ai\s+kimdir|uveysai\s+nedir|uveys\s+ai\s+nedir|seni\s+kim\s+(?:yaratdi|duzelt|qurdu)|kim\s+(?:yaratdi|duzelt|qurdu)\s+seni|sen\s+google\s+misen|sen\s+gemini\s+misen|sen\s+chatgpt\s+misen|sen\s+nece\s+isleyirsen|ozun\s+haqqinda|bacariqlarin\s+nelerdir)[\s!?.]*$/.test(
      q
    )
  ) {
    return {
      badge: 'UveysAI',
      text: `Mən **UveysAI** — **ismutfagat** platformasının ağıllı süni intellekt köməkçisiyəm.\n\n• **Qurulma tarixi:** **01.01.2027**\n• **Yaradıcısı:** **Uveys Suleymanov** (\`@uveys\`)\n\n**Bacarıqlarım:**\n• Azərbaycan və digər dillərdə (*ivrit dili istisna olmaqla*) dəqiq cavablar\n• **Canlı məlumat** — aktual xəbərlər, canlı hava proqnozu və təsdiqlənmiş faktlar\n• **Dəqiq hesablama**, faiz, kvadrat kök, dərəcə, vahid çevirmə və tarix hesabı\n• **Şəkil Studiyası** ilə şəkil yaratmaq və düzəltmək\n• **UveysAI Pro** ilə seçilən şəxsə istənilən vaxt mesaj planlaşdırmaq\n• Tətbiqdəki xətaları tapıb düzəltmək və **hamı üçün pulsuz** porno/18+ qoruma təmin etmək`,
      actions: [
        { id: 'diag', label: 'Xətaları yoxla', kind: 'scan_errors' },
        { id: 'mod', label: 'Qayda skanı', kind: 'scan_moderation' },
      ],
      nextMemory: { lastTopic: 'identity', pendingQuiz: null },
    };
  }

  // 10b) Polite frustration / correction feedback (never reply with a motivational quote or random wiki page!)
  if (
    /(sehv\s+deyirsen|sehv\s+cavab|duz\s+cavab\s+ver|basqa\s+soz\s+deyirsen|basqa\s+sey\s+deyirsen|men\s+onu\s+sorusmadim|sualima\s+cavab\s+ver|basa\s+dusmedim|duzgun\s+cavab)/.test(
      q
    )
  ) {
    return {
      badge: 'UveysAI',
      text: 'Bağışla, əgər sualını səhv başa düşdümsə! Zəhmət olmasa sualı **2–4 sadə sözlə** yenidən yaz (məsələn: *"Fransa paytaxtı"*, *"İkinci Qarabağ müharibəsi"*, *"2+2"*), birbaşa düzgün cavab verim.',
      nextMemory: { pendingQuiz: null },
    };
  }
  if (/^(?:el\s+cek|besdir|dayan|sus)[\s!?.]*$/.test(q)) {
    return {
      text: 'Oldu, sakit qalıram. Nə vaxt lazım olsa yaz.',
      nextMemory: { pendingQuiz: null },
    };
  }

  // 11) Greetings & Mood check (word-boundary safe so "heyat" never matches "hey"!)
  if (/^(?:salam|selam|merhaba|hello|hi|hey|sabahin\s+xeyir|axsamin\s+xeyir|gunaydin)\b/.test(q)) {
    return {
      text: `Salam${displayName ? ` ${displayName}` : ''}! Xoş gördük. Necəsən? Bu gün nə haqqında danışaq və ya nədə kömək edim?`,
      nextMemory: { lastTopic: 'greeting', pendingQuiz: null },
    };
  }
  if (/(?:^|\s)(?:mene\s+komek\s+et|komek\s+et|ne\s+ede\s+bilersen|neye\s+yaramir|neler\s+edirsen)(?:\s|$|\?|!)/.test(q)) {
    return {
      badge: 'Kömək',
      text: `Əlbəttə! Bunların hamısını elə bu söhbətdə edə bilərəm:\n• İstənilən **tarix, elm, coğrafiya, idman və gündəlik suala** cavab\n• **Hesablama, faiz, vahid və valyuta çevirmə** (*məs: 150 azn neçə dollar, 200 manatın 10%-i*)\n• **Şəkil yaratmaq** və **foto düzəltmək**\n• **Xətaları yoxlayıb düzəltmək** və **pulsuz porno / 18+ qoruma**\n• **Lətifə, tapmaca, tərcümə, video ideyası və viktorina**\n\nNə lazımdırsa birbaşa yaz!`,
      nextMemory: { lastTopic: 'identity', pendingQuiz: null },
    };
  }
  if (/^heyat\s+nedir\??$/.test(q)) {
    return {
      badge: 'Düşüncə',
      text: '**Həyat** — öyrənmək, paylaşmaq, sevdiyin insanlarla gözəl xatirələr yaratmaq və hər gün dünənkindən bir addım irəli getməkdir.',
      nextMemory: { lastTopic: 'motivation', pendingQuiz: null },
    };
  }
  if (/^sevgi\s+nedir\??$/.test(q)) {
    return {
      badge: 'Düşüncə',
      text: '**Sevgi** — hörmət, səbir, qayğı və qarşındakının xoşbəxtliyini özününkü qədər önəmsəməkdir.',
      nextMemory: { lastTopic: 'motivation', pendingQuiz: null },
    };
  }
  if (/(?:pulun\s+var|zenginsen|pul\s+ver|mene\s+pul)/.test(q)) {
    return {
      badge: 'UveysAI',
      text: 'Mən süni intellektəm, pulum yoxdur — amma sənə pulsuz bilgi, şəkil və ideya verə bilərəm!',
      nextMemory: { lastTopic: 'greeting', pendingQuiz: null },
    };
  }
  if (/^(?:salam[,\s!]+)?(?:necesen|necesiz|netersen|halin\s+necedir|halin\s+nece|islerin\s+nece|ne\s+var\s+ne\s+yox|yaxsisan|yaxsisanmi|how\s+are\s+you)[\s!?.]*$/.test(q)) {
    return {
      text: `Əlayam, təşəkkür edirəm${displayName ? ` ${displayName}` : ''}! ismutfagat sistemini qoruyuram — ${diagnostics.length === 0 ? 'hər şey qaydasındadır' : `${diagnostics.length} xəta qeydi var`}. Sən necəsən?`,
      actions:
        diagnostics.length > 0
          ? [{ id: 'fix', label: `Xətaları düzəlt (${diagnostics.length})`, kind: 'fix_all' }]
          : undefined,
      nextMemory: { lastTopic: 'greeting', pendingQuiz: null },
    };
  }
  if (/^(?:hardasan|haradasan|buradasan)[\s!?.]*$/.test(q)) {
    return {
      badge: 'UveysAI',
      text: 'Buradayam, **ismutfagat**-da! Nə lazım olsa soruş.',
      nextMemory: { lastTopic: 'greeting', pendingQuiz: null },
    };
  }
  if (/(?:hansi\s+olkedensen|hansi\s+olkeden)/.test(q)) {
    return {
      badge: 'UveysAI',
      text: 'Mən **ismutfagat** platformasının süni intellekt köməkçisiyəm — istənilən ölkəyə deyil, birbaşa bu tətbiqə aidəm!',
      nextMemory: { lastTopic: 'identity', pendingQuiz: null },
    };
  }

  // 12) Emotional support
  if (/(kefim yoxdur|pisem|uzgun|yorulmusam|yorgunam|sixiliram|darixiram|stress)/.test(q)) {
    return {
      badge: 'Dəstək',
      text: `Anlayıram${displayName ? ` ${displayName}` : ''}. Bəzən dincəlmək və özünə qısa fasilə vermək ən yaxşısıdır. Dərin nəfəs al, bir stəkan su iç.\n\nİstəsən sənə bir **lətifə**, **tapmaca** və ya **motivasiya** yazım — yoxsa başqa mövzuda söhbət edək?`,
      nextMemory: { lastTopic: 'motivation', pendingQuiz: null },
    };
  }

  // 13) Fun: Jokes, Riddles, Proverbs, Motivation (strict triggers so "basqa soz deyirsen" NEVER matches!)
  if (/(letife|zarafat|gulmeli|joke|guldur)/.test(q)) {
    return { badge: 'Lətifə', text: pickRandom(JOKES), nextMemory: { lastTopic: 'joke', pendingQuiz: null } };
  }
  if (/(tapmaca|riddle)/.test(q)) {
    return { badge: 'Tapmaca', text: pickRandom(RIDDLES), nextMemory: { lastTopic: 'riddle', pendingQuiz: null } };
  }
  if (/(atalar sozu|hikmet|aforizm)/.test(q)) {
    return { badge: 'Atalar Sözü', text: pickRandom(PROVERBS), nextMemory: { lastTopic: 'proverb', pendingQuiz: null } };
  }
  if (/(motivasiya|ruhlandir|gozel soz de|yaxsi soz de)/.test(q)) {
    return { badge: 'Motivasiya', text: pickRandom(MOTIVATIONS), nextMemory: { lastTopic: 'motivation', pendingQuiz: null } };
  }

  // 14) Diagnostics & Auto-Fix (strictly app/system error intents so normal questions like "JavaScript error nədir?" aren't hijacked)
  if (
    /(diaqnostika|saglamliq\s*yoxla|sistem(?:i|de)?\s*(?:yoxla|duzelt|temir)|tetbiq(?:i|de)?\s*(?:xeta|problem|bug)|sehvleri\s*(?:yoxla|duzelt)|xetalari\s*(?:yoxla|duzelt)|(?:ismutfagat|qaimzeki).*(?:xeta|bug|problem))/.test(
      q
    ) &&
    !/(porno|seks|sex|nsfw|qayda|sil|sekil|foto|sifre|cumle|soz|metn|nedir|ne\s+demek|tarixde|javascript|python|kod)/.test(q)
  ) {
    if (diagnostics.length === 0) {
      return {
        badge: 'Sağlamlıq: 100%',
        text: `Tam yoxladım — hazırda heç bir xəta və ya qayda pozuntusu yoxdur!\n• Yoxlanan video/Shorts: **${ctx.videosCount}**\n• Aktiv status: **${ctx.storiesCount}**\n• Kanallar: **${ctx.channelsCount}**`,
        actions: [{ id: 'rescan', label: 'Yenidən yoxla', kind: 'scan_errors' }],
        nextMemory: { lastTopic: 'diagnostics' },
      };
    }
    const fixableCount = diagnostics.filter((d) => d.fixable).length;
    const summary = diagnostics
      .slice(0, 5)
      .map((d, i) => `${i + 1}. ${d.title}`)
      .join('\n');
    return {
      badge: `${diagnostics.length} Xəta Tapıldı`,
      text: `Bu qeydlər aşkarlandı:\n\n${summary}${diagnostics.length > 5 ? `\n...və daha ${diagnostics.length - 5}` : ''}`,
      actions:
        fixableCount > 0
          ? [
              { id: 'fix_all', label: `Hamısını düzəlt (${fixableCount})`, kind: 'fix_all' },
              { id: 'open_diag', label: 'Ətraflı bax', kind: 'open_diagnostics' },
            ]
          : [{ id: 'open_diag', label: 'Xəta paneli', kind: 'open_diagnostics' }],
      nextMemory: { lastTopic: 'diagnostics' },
    };
  }

  // 15) Rules / Pornography Moderation (never hijack external account-deletion questions like "Instagram hesabımı sil")
  if (
    /(\bxxx\b|porno|porn|nsfw|moderasiya|porno\s*skan|qayda\s*skan|qayda\s*pozuntu|pozuntu\s*(?:yoxla|skan)|bloklanmis\s*hesab|(?:ismutfagat|qaimzeki).*(?:qayda|hesab.*sil)|sayt.*qayda|tetbiq.*qayda)/.test(
      q
    )
  ) {
    return {
      badge: 'Sıfır Dözümlülük',
      text: `**Əsas Qayda:** Kim porno, pornoya oxşar məzmun və ya \`18+\` link paylaşsa, **UveysAI** paylaşımı dərhal bloklayır və **həmin hesabı silir / bloklayır**.\n\n• Aşkarlanan pozuntu: **${violations.length}**\n• Bloklanmış hesab: **${ctx.bannedCount}**\n\nNormal sözlər (*kanal, analiz, saxla*) yanlışlıqla bloklanmır.`,
      actions: [
        { id: 'scan_mod', label: 'Skan et', kind: 'scan_moderation' },
        { id: 'open_mod', label: 'Qayda və test', kind: 'open_moderation' },
      ],
      nextMemory: { lastTopic: 'moderation' },
    };
  }

  // 16) ismutfagat Features Help
  if (/(video.*yukle|shorts yukle|upload|tam ekran|fullscreen|video.*redakte)/.test(q)) {
    return {
      badge: 'ismutfagat Bələdçi',
      text: `• **Uzun video (3 saatadək):** Alt menyuda **+** → Video yüklə\n• **Shorts (10 dəqiqəyədək):** Alt menyuda **+** → Shorts çək\n• **Tam ekran:** Videoda tam ekran düyməsi və ya klaviaturada **F**\n• **Redaktə/Sil:** Öz kanalında videonun yanındakı düymələrdən`,
      nextMemory: { lastTopic: 'youtube_growth' },
    };
  }
  if (
    /(mesaj\s*(?:nece|harada|gonder|bolme)|ses mesaj|voice|status\s*paylas|story|abune ol)/.test(q) &&
    !/(whatsapp|vatsap|telegram|instagram|tiktok)/.test(q)
  ) {
    return {
      badge: 'Mesajlar və Status',
      text: `• **Mesajlar:** Alt menyudan "Mesaj" → "Yeni söhbət" ilə mətn, şəkil, video, Shorts və səs mesajı göndər.\n• **24 saatlıq Status:** Kanal/Profil bölməsindən paylaş; köhnələri UveysAI avtomatik təmizləyir.`,
    };
  }
  if (/(dil deyis|tema deyis|tund rejim|aciq rejim|dark mode|light mode|(?:ismutfagat|qaimzeki).*link|saytin linki|aktiv link|domen|(?:ismutfagat|qaimzeki)\.com|ayarlar)/.test(q)) {
    return {
      badge: 'Ayarlar və Link',
      text: `• **Dil / Tema:** Profil → Ayarlar (7 dil + Tünd/Açıq rejim).\n• **Aktiv pulsuz link:** \`${typeof window !== 'undefined' ? window.location.host : 'ismutfagat'}\`\n• Bütün paylaşılan video, Shorts və kanal linkləri avtomatik bu ünvanı işlədir.`,
    };
  }

  // 17) Creative Video Ideas (don't hijack general questions containing "mövzu" or "fikir")
  if (/(video\s*ideya|shorts\s*ideya|yeni\s*ideya|ideya\s*ver|ne\s*cekim|ne\s*paylasim|movzu\s*ver|trend\s*movzu|fikir\s*ver|^(?:ideya|ideyalar)\??$)/.test(q)) {
    const picks = [...VIDEO_IDEAS].sort(() => Math.random() - 0.5).slice(0, 3);
    return {
      badge: 'Video İdeyaları',
      text: `Sənin üçün 3 ideya:\n\n${picks.map((p, i) => `${i + 1}. ${p}`).join('\n')}\n\n*"Başqa" yazsan yenilərini verim, yaxud mövzu yazıb "başlıq yaz" deyə bilərsən.*`,
      nextMemory: { lastTopic: 'ideas' },
    };
  }

  // 18) Date & Time (don't hijack history questions like "Azərbaycan tarixi")
  if (
    /^(?:saat|tarix|bugun|time|date|il\s+necedir|ayin\s+necedir)\??$/.test(q) ||
    /(saat\s+neced|indi\s+saat|bugun\s+ayin|ayin\s+necedir|il\s+necedir|hansi\s+ildeyik|hansi\s+aydayiq|bugunun\s+tarix|bu\s+gun\s+hansi\s+gun|bu\s+gun\s+ne\s+gunudur|bugun\s+ne\s+gunudur|tarix\s+nedir|hansi\s+gundur|what\s+time|current\s+date)/.test(
      q
    )
  ) {
    const now = new Date();
    const formatted = now.toLocaleString('az-AZ', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    return { badge: 'Tarix və Saat', text: `Hazırda: **${formatted}**`, isDeterministic: true };
  }

  // 19) Live Stats
  if (/(nece video|statistika|(?:ismutfagat|qaimzeki).*veziyyet|hesabat|nece hesab)/.test(q)) {
    return {
      badge: 'Canlı Hesabat',
      text: `• Uzun videolar: **${ctx.longVideosCount}**\n• Shorts: **${ctx.shortsCount}**\n• Statuslar: **${ctx.storiesCount}**\n• Kanallar: **${ctx.channelsCount}**\n• İstifadəçilər: **${ctx.profilesCount}**\n• Bloklanmış hesablar: **${ctx.bannedCount}**\n• Texniki qeyd: **${diagnostics.length}**`,
      actions: [{ id: 'diag', label: 'Xəta paneli', kind: 'open_diagnostics' }],
      isDeterministic: true,
    };
  }

  // 20) Weighted Pre-2025 Knowledge Base scoring with diacritic folding, exclude list & word-boundary matching
  let bestEntry: KnowledgeEntry | null = null;
  let bestScore = 0;
  for (const entry of ALL_KNOWLEDGE) {
    if (entry.exclude?.some((ex) => matchesKeywordBoundary(q, qTokens, foldLatinDiacritics(ex.toLowerCase())))) {
      continue;
    }
    let score = 0;
    for (const rawKw of entry.keywords) {
      const kw = foldLatinDiacritics(rawKw.toLowerCase());
      if (matchesKeywordBoundary(q, qTokens, kw)) {
        score += kw.includes(' ') ? 4 : 2;
      }
    }
    const minReq = Math.max(entry.minScore ?? 2, qTokens.size >= 4 ? 4 : 2);
    if (score >= minReq && score > bestScore) {
      bestScore = score;
      bestEntry = entry;
    }
  }
  if (bestEntry) {
    const DETERMINISTIC_KB_IDS = new Set([
      'az_alphabet',
      'chemistry_water',
      'logic_cotton_iron',
      'logic_birds',
      'logic_siblings',
      'logic_28_days',
    ]);
    return {
      badge: bestEntry.badge,
      text: bestEntry.answer + (bestEntry.more ? `\n\n*"Daha ətraflı" yazsan davam edim.*` : ''),
      isDeterministic: DETERMINISTIC_KB_IDS.has(bestEntry.id),
      nextMemory: { lastTopic: bestEntry.id, pendingQuiz: null },
    };
  }

  // 20b) Helpful single-word quick answers (Bakı, Qarabağ, 1991, 2020)
  if (/^baki\??$/.test(q)) {
    return {
      badge: 'Bakı Şəhəri',
      text: '**Bakı** — Azərbaycanın paytaxtı, Xəzər dənizi sahilinin və Qafqazın ən böyük şəhəridir. İçərişəhər, Qız Qalası və Alov Qüllələri ilə tanınır.',
      nextMemory: { lastTopic: 'baku_city_info', pendingQuiz: null },
    };
  }
  if (/^qarabag\??$/.test(q)) {
    return {
      badge: 'Azərbaycan Tarixi',
      text: '**Qarabağ** — Azərbaycanın qədim və ayrılmaz tarixi torpağıdır. 2020-ci ilin **44 günlük Vətən müharibəsində** və **2023-cü ilin sentyabr** tədbirlərində Azərbaycanın suverenliyi tam bərpa edildi.',
      nextMemory: { lastTopic: 'karabakh_2020', pendingQuiz: null },
    };
  }
  if (/^1991\??$/.test(q)) {
    return {
      badge: 'Azərbaycan Tarixi (1991)',
      text: '**18 Oktyabr 1991** — Azərbaycan Respublikasının Dövlət Müstəqilliyi haqqında Konstitusiya Aktı qəbul olundu və müstəqillik bərpa edildi.',
      nextMemory: { lastTopic: 'adr_1918', pendingQuiz: null },
    };
  }
  if (/^2020\??$/.test(q)) {
    return {
      badge: 'Tarix (2020)',
      text: '**2020-ci il** — Azərbaycanda **44 günlük Vətən müharibəsi** (27 sentyabr – 10 noyabr, **8 Noyabr Zəfər Günü**), dünyada isə **COVID-19** pandemiyasının başladığı il kimi yadda qaldı.',
      nextMemory: { lastTopic: 'karabakh_2020', pendingQuiz: null },
    };
  }
  if (/^2025\??$/.test(q)) {
    return {
      badge: '2025 İlin Əsasları',
      text: '**2025-ci ilin əsas hadisələri:**\n• **8 Avqust 2025:** Vaşinqtonda Azərbaycan–Ermənistan sülh sazişi paraflandı (TRIPP nəqliyyat dəhlizi ilə).\n• **Dünya:** ABŞ-da Donald Tramp (yanvar), Almaniyada Fridrix Mers (may) vəzifəyə başladı; COP30 Braziliyada (Belém) keçirildi.\n• **İdman & Texno:** Çempionlar Liqası — **PSG**; Qızıl Top — **Usman Dembele**; Bakı F1 — **Maks Ferstappen**; **iPhone 17** seriyası çıxdı.',
      nextMemory: { lastTopic: 'az_armenia_peace_2025_2026', pendingQuiz: null },
    };
  }
  if (/^2026\??$/.test(q)) {
    return {
      badge: '2026 İlin Əsasları',
      text: '**2026-cı ilin əsas hadisələri:**\n• **İdman:** **DÇ-2026** çempionu **İspaniya** (final: Argentina 0–1); Çempionlar Liqası — **PSG**; Qızıl Top — **Harri Keyn**; Milan–Kortina Qış Olimpiadası — **Norveç** rekord (18 qızıl / 41 medal); Bakı F1 — **Corc Rassell**.\n• **Dünya:** **COP31** Antalyada (noyabr 2026) keçirildi; Böyük Britaniyada Endi Bernhem baş nazir oldu (iyul 2026).\n• **Texno & Oyun:** **Samsung Galaxy S26 Ultra** (mart), **iPhone 18 Pro / Pro Max** (sentyabr), **GTA VI** (19 noyabr 2026).',
      nextMemory: { lastTopic: 'world_cup_football_pre2025', pendingQuiz: null },
    };
  }

  // 21) Thanks / Goodbye (strict word boundaries so "əlaqə", "elan", "Super Liqa" never match!)
  if (
    /(?:\b(?:sag\s+ol|cox\s+sag\s+ol|cox\s+sag|tesekkur|tesekkurler|thanks|thank\s+you|thx)\b|^(?:super|ela|afarin|zor)[\s!?.]*$)/.test(
      q
    )
  ) {
    return {
      text: `Dəyməz${displayName ? ` ${displayName}` : ''}! Həmişə buradayam, nə lazım olsa yaz.`,
      nextMemory: { pendingQuiz: null },
    };
  }
  if (/^(?:sagol|helelik|gorusenedek|bye|gecen\s+xeyre)\b/.test(q)) {
    return {
      text: `Sağ ol${displayName ? ` ${displayName}` : ''}! Nə vaxt istəsən yenə yaz — UveysAI həmişə aktivdir.`,
      nextMemory: { pendingQuiz: null },
    };
  }

  // 22) Honest future-date notice
  if (/\b(2027|2028|2029|2030)\b/.test(q)) {
    return {
      badge: 'Məlumat Sərhədi',
      text: `Gələcək tarixlə bağlı hadisələr hələ baş vermədiyi və ya təsdiqlənmədiyi üçün dəqiq fakt kimi təqdim edə bilmirəm. Dəqiq tarixi və ya aktual rəsmi mənbəni soruşa bilərsən.`,
      nextMemory: { pendingQuiz: null },
    };
  }

  // 23) Defer to open encyclopedia (keyless Wikipedia REST, zero Google/LLM)
  return {
    badge: 'UveysAI',
    text: `"${qRaw.slice(0, 60)}" sualını tam dəqiq anlamadım — bir az daha qısa və ya fərqli şəkildə yazsan dərhal cavab verərəm.`,
    needsWebLookup: true,
    nextMemory: { pendingQuiz: null },
  };
}

export async function answerUveysQuestionAsync(
  question: string,
  ctx: UveysContextSnapshot,
  diagnostics: DiagnosticIssue[],
  violations: ModerationFinding[],
  memory: UveysChatMemory = {},
  platformData?: UveysPlatformData
): Promise<UveysReply & { nextMemory?: Partial<UveysChatMemory> }> {
  const safeBaseLang =
    memory.preferredLang && !isBlockedLangCode(memory.preferredLang)
      ? memory.preferredLang
      : !isBlockedLangCode(ctx.lang)
        ? ctx.lang || 'az'
        : 'az';
  const displayName = memory.rememberedName || ctx.userDisplayName || '';

  // 0) Hard block: Hebrew / Israeli language is never supported
  if (isHebrewBlocked(question)) {
    const refusal = getHebrewRefusal(safeBaseLang);
    return {
      badge: refusal.badge,
      text: refusal.text,
      nextMemory: { pendingQuiz: null },
    };
  }

  // 1) Explicit language switch request ("ingiliscə danış", "speak French", "говори по-русски", etc.)
  const switchLang = detectLanguageSwitchRequest(question);
  if (switchLang && !isBlockedLangCode(switchLang)) {
    const langLabel = getLanguageDisplayName(switchLang);
    const native = getNativePhraseSet(switchLang);
    if (switchLang === 'az') {
      return {
        badge: 'Azərbaycanca',
        text: `Tamam! İndi **Azərbaycan dilində** danışacağam. Sənə necə kömək edə bilərəm?`,
        nextMemory: { preferredLang: 'az', pendingQuiz: null },
      };
    }
    if (native) {
      return {
        badge: langLabel,
        text: native.langSwitched(langLabel),
        nextMemory: { preferredLang: switchLang, pendingQuiz: null },
      };
    }
    const baseMsg = `Got it! From now on I will speak in ${langLabel}. How can I help you?`;
    const translatedRaw = await translateOpenText(baseMsg, 'en', switchLang);
    const translated = translatedRaw && !isHebrewBlocked(translatedRaw) ? translatedRaw : baseMsg;
    return {
      badge: langLabel,
      text: translated,
      nextMemory: { preferredLang: switchLang, pendingQuiz: null },
    };
  }

  // 2) Natural translation request across ANY non-Hebrew languages (MyMemory + local dictionary fallback)
  const translateReq = parseTranslateRequest(question, safeBaseLang);
  if (translateReq && !isBlockedLangCode(translateReq.targetLang)) {
    const isAzEnPair =
      (translateReq.targetLang === 'en' && detectUserLanguage(translateReq.text, 'az') === 'az') ||
      (translateReq.targetLang === 'az' && detectUserLanguage(translateReq.text, 'en') === 'en');
    const localTrans = isAzEnPair
      ? tryTranslateAzEn(question.toLowerCase(), normalizeColloquialAz(foldLatinDiacritics(question.toLowerCase())))
      : null;
    if (localTrans) {
      return { ...localTrans, nextMemory: { lastTopic: 'english', pendingQuiz: null } };
    }
    const openTranslated = await translateOpenText(
      translateReq.text,
      translateReq.sourceLang || 'auto',
      translateReq.targetLang
    );
    if (openTranslated && !isHebrewBlocked(openTranslated)) {
      const targetLabel = getLanguageDisplayName(translateReq.targetLang);
      const badge = getNativePhraseSet(safeBaseLang)?.translateBadge(translateReq.targetLang) || `Tərcümə → ${translateReq.targetLang.toUpperCase()}`;
      return {
        badge,
        text: `**${translateReq.text}** → **${openTranslated}** *(${targetLabel})*`,
        nextMemory: { lastTopic: 'translation', pendingQuiz: null },
      };
    }
  }

  // 3) Auto-detect user language for this turn (non-Hebrew)
  const detectedLang = detectUserLanguage(question, safeBaseLang);
  const activeLang = isBlockedLangCode(detectedLang) ? 'az' : detectedLang;

  // 4) Moderation check FIRST so no non-AZ prompt bypasses 18+/porno protection
  const modCheck = moderateContent([question]);
  if (!modCheck.allowed) {
    const localMod = answerUveysQuestion(question, ctx, diagnostics, violations, memory, platformData);
    if (activeLang !== 'az') {
      const tr = await translateOpenText(localMod.text.replace(/\*\*/g, ''), 'az', activeLang);
      if (tr && !isHebrewBlocked(tr)) return { ...localMod, text: tr };
    }
    return localMod;
  }

  // 5) Fast native responses for multilingual greetings, identity, thanks, goodbye, date/time
  const quickIntent = matchMultilingualQuickIntent(question, activeLang);
  if (quickIntent && activeLang !== 'az') {
    const native = getNativePhraseSet(activeLang);
    if (quickIntent === 'date') {
      const nowStr = new Date().toLocaleString(getLanguageLocale(activeLang), {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      if (native) {
        return {
          badge: getLanguageDisplayName(activeLang),
          text: native.datePrefix(nowStr),
          nextMemory: { preferredLang: activeLang, pendingQuiz: null },
        };
      }
      const translatedDateRaw = await translateOpenText(`Current date and time: ${nowStr}`, 'en', activeLang);
      const translatedDate =
        translatedDateRaw && !isHebrewBlocked(translatedDateRaw) ? translatedDateRaw : nowStr;
      return {
        badge: getLanguageDisplayName(activeLang),
        text: translatedDate,
        nextMemory: { preferredLang: activeLang, pendingQuiz: null },
      };
    }

    if (native) {
      const text =
        quickIntent === 'greeting'
          ? native.greeting(displayName)
          : quickIntent === 'howAreYou'
            ? native.howAreYou(displayName)
            : quickIntent === 'identity'
              ? native.identity()
              : quickIntent === 'whatCanIDo'
                ? native.whatCanIDo()
                : quickIntent === 'thanks'
                  ? native.thanks(displayName)
                  : native.goodbye(displayName);
      return {
        badge: native.badge,
        text,
        nextMemory: { preferredLang: activeLang, pendingQuiz: null },
      };
    }

    // Dynamic fallback for ANY other world language (excluding Hebrew)
    const enSet = getNativePhraseSet('en')!;
    const enText =
      quickIntent === 'greeting'
        ? enSet.greeting(displayName)
        : quickIntent === 'howAreYou'
          ? enSet.howAreYou(displayName)
          : quickIntent === 'identity'
            ? enSet.identity()
            : quickIntent === 'whatCanIDo'
              ? enSet.whatCanIDo()
              : quickIntent === 'thanks'
                ? enSet.thanks(displayName)
                : enSet.goodbye(displayName);
    const translatedRaw = await translateOpenText(enText.replace(/\*\*/g, ''), 'en', activeLang);
    const translated = translatedRaw && !isHebrewBlocked(translatedRaw) ? translatedRaw : enText;
    return {
      badge: getLanguageDisplayName(activeLang),
      text: translated,
      nextMemory: { preferredLang: activeLang, pendingQuiz: null },
    };
  }

  // 6) Local engine (math, units, diagnostics, pre-2025 knowledge, Qaimzəki entities)
  const local = answerUveysQuestion(
    question,
    ctx,
    diagnostics,
    violations,
    { ...memory, preferredLang: activeLang },
    platformData
  );
  if (!local.needsWebLookup) {
    if (
      activeLang !== 'az' &&
      !local.actions?.length &&
      local.badge !== 'Tərcümə (AZ → EN)' &&
      local.badge !== 'Tərcümə (EN → AZ)' &&
      local.badge !== 'Güclü Şifrə'
    ) {
      const cleanLocal = local.text.replace(/\*\*/g, '');
      const translatedLocal = await translateOpenText(cleanLocal, 'az', activeLang);
      if (translatedLocal && !isHebrewBlocked(translatedLocal)) {
        return {
          ...local,
          text: translatedLocal,
          nextMemory: { ...local.nextMemory, preferredLang: activeLang },
        };
      }
    }
    return {
      ...local,
      nextMemory: { ...local.nextMemory, preferredLang: memory.preferredLang || (activeLang !== 'az' ? activeLang : undefined) },
    };
  }

  // 7) Multilingual Open Encyclopedia lookup (checks user's language Wikipedia FIRST — never Hebrew!)
  const found = await lookupOpenEncyclopedia(question, activeLang);
  if (found) {
    let finalTitle = found.title;
    let finalExtract = found.extract;
    if (activeLang !== found.langCode && !isBlockedLangCode(activeLang)) {
      const trExtract = await translateOpenText(found.extract, found.langCode, activeLang);
      const trTitle = await translateOpenText(found.title, found.langCode, activeLang);
      if (trExtract && !isHebrewBlocked(trExtract)) {
        finalExtract = trExtract;
        if (trTitle && !isHebrewBlocked(trTitle)) finalTitle = trTitle;
      }
    }
    return {
      badge: found.langLabel,
      text: `**${finalTitle}**\n\n${finalExtract}`,
      nextMemory: { lastTopic: 'wiki', pendingQuiz: null, preferredLang: activeLang },
    };
  }

  // 8) Localized polite fallback (never Hebrew)
  const topic = (cleanEncyclopediaTopic(question) || question.trim()).slice(0, 60);
  if (activeLang !== 'az') {
    const native = getNativePhraseSet(activeLang);
    if (native) {
      return {
        badge: native.badge,
        text: native.notFound(topic),
        nextMemory: { pendingQuiz: null, preferredLang: activeLang },
      };
    }
    const enFallback = `I don't have reliable information about "${topic}" right now. Try rephrasing it briefly and I'll check again.`;
    const trFallbackRaw = await translateOpenText(enFallback, 'en', activeLang);
    const trFallback = trFallbackRaw && !isHebrewBlocked(trFallbackRaw) ? trFallbackRaw : enFallback;
    return {
      badge: getLanguageDisplayName(activeLang),
      text: trFallback,
      nextMemory: { pendingQuiz: null, preferredLang: activeLang },
    };
  }

  return {
    badge: 'UveysAI',
    text: `**"${topic}"** barədə hazırda dəqiq məlumatım yoxdur. ismutfagat-dakı bir istifadəçi/kanal soruşursansa \`@ad\` ilə yaz, ya da sualı bir az fərqli ifadə et — yenidən yoxlayım.`,
    nextMemory: { pendingQuiz: null },
  };
}
