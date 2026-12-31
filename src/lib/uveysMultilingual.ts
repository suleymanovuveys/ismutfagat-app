// ============================================================
// UveysAI Multilingual Engine (Zero Google / Zero LLM APIs)
// Supports world languages dynamically via native phrase packs,
// script detection, keyless open translation (MyMemory), and
// multilingual Wikipedia — strictly excluding Hebrew (he / iw).
// ============================================================

export interface LangMeta {
  code: string;
  azName: string;
  nativeName: string;
  aliases: string[];
  locale: string;
}

export const BLOCKED_LANG_CODES = new Set(['he', 'iw', 'heb', 'he-il']);

export const WORLD_LANGUAGES: LangMeta[] = [
  {
    code: 'az',
    azName: 'Azərbaycan dili',
    nativeName: 'Azərbaycanca',
    locale: 'az-AZ',
    aliases: ['azerbaycanca', 'azerbaycan dilinde', 'azerbaycan dili', 'azerice', 'azeri', 'azerbaijani', 'азербайджанский', 'азербайджанском'],
  },
  {
    code: 'tr',
    azName: 'Türk dili',
    nativeName: 'Türkçe',
    locale: 'tr-TR',
    aliases: ['turkce', 'turk dilinde', 'turk dili', 'turkish', 'türkçe', 'турецкий', 'турецком', 'التركية'],
  },
  {
    code: 'en',
    azName: 'İngilis dili',
    nativeName: 'English',
    locale: 'en-US',
    aliases: ['ingilisce', 'ingilis dilinde', 'ingilis dili', 'english', 'ingilizce', 'английский', 'английском', 'الإنجليزية', 'انجليزي'],
  },
  {
    code: 'ru',
    azName: 'Rus dili',
    nativeName: 'Русский',
    locale: 'ru-RU',
    aliases: ['rusca', 'rus dilinde', 'rus dili', 'russian', 'rusça', 'русский', 'русском', 'по-русски', 'الروسية'],
  },
  {
    code: 'uk',
    azName: 'Ukrayna dili',
    nativeName: 'Українська',
    locale: 'uk-UA',
    aliases: ['ukraynaca', 'ukrayna dilinde', 'ukrainian', 'ukraynaca', 'украинский', 'українською'],
  },
  {
    code: 'ar',
    azName: 'Ərəb dili',
    nativeName: 'العربية',
    locale: 'ar-SA',
    aliases: ['erebce', 'ereb dilinde', 'ereb dili', 'arabic', 'arapça', 'arapca', 'арабский', 'العربية', 'عربي', 'بالعربية'],
  },
  {
    code: 'fa',
    azName: 'Fars dili',
    nativeName: 'فارسی',
    locale: 'fa-IR',
    aliases: ['farsca', 'fars dilinde', 'fars dili', 'persian', 'farsi', 'farsça', 'персидский', 'فارسی'],
  },
  {
    code: 'de',
    azName: 'Alman dili',
    nativeName: 'Deutsch',
    locale: 'de-DE',
    aliases: ['almanca', 'alman dilinde', 'alman dili', 'german', 'deutsch', 'almanca', 'немецкий', 'الألمانية'],
  },
  {
    code: 'fr',
    azName: 'Fransız dili',
    nativeName: 'Français',
    locale: 'fr-FR',
    aliases: ['fransizca', 'fransiz dilinde', 'fransiz dili', 'french', 'francais', 'français', 'fransızca', 'французский', 'الفرنسية'],
  },
  {
    code: 'es',
    azName: 'İspan dili',
    nativeName: 'Español',
    locale: 'es-ES',
    aliases: ['ispanca', 'ispan dilinde', 'ispan dili', 'ispanyolca', 'spanish', 'espanol', 'español', 'испанский', 'الإسبانية'],
  },
  {
    code: 'it',
    azName: 'İtalyan dili',
    nativeName: 'Italiano',
    locale: 'it-IT',
    aliases: ['italyanca', 'italyan dilinde', 'italyan dili', 'italian', 'italiano', 'итальянский', 'الإيطالية'],
  },
  {
    code: 'pt',
    azName: 'Portuqal dili',
    nativeName: 'Português',
    locale: 'pt-PT',
    aliases: ['portuqalca', 'portuqal dilinde', 'portuguese', 'portugues', 'português', 'portekizce', 'португальский'],
  },
  {
    code: 'zh',
    azName: 'Çin dili',
    nativeName: '中文',
    locale: 'zh-CN',
    aliases: ['cince', 'cin dilinde', 'cin dili', 'chinese', 'mandarin', 'çince', 'китайский', '中文', '汉语', 'الصينية'],
  },
  {
    code: 'ja',
    azName: 'Yapon dili',
    nativeName: '日本語',
    locale: 'ja-JP',
    aliases: ['yaponca', 'yapon dilinde', 'yapon dili', 'japanese', 'japonca', 'японский', '日本語', 'اليابانية'],
  },
  {
    code: 'ko',
    azName: 'Koreya dili',
    nativeName: '한국어',
    locale: 'ko-KR',
    aliases: ['koreyaca', 'koreya dilinde', 'koreya dili', 'korean', 'korece', 'корейский', '한국어', 'الكورية'],
  },
  {
    code: 'hi',
    azName: 'Hind dili',
    nativeName: 'हिन्दी',
    locale: 'hi-IN',
    aliases: ['hindce', 'hind dilinde', 'hind dili', 'hindi', 'hintçe', 'хинди', 'हिन्दी'],
  },
  {
    code: 'ur',
    azName: 'Urdu dili',
    nativeName: 'اردو',
    locale: 'ur-PK',
    aliases: ['urduca', 'urdu dilinde', 'urdu', 'урду', 'اردو'],
  },
  {
    code: 'ka',
    azName: 'Gürcü dili',
    nativeName: 'ქართული',
    locale: 'ka-GE',
    aliases: ['gurcuce', 'gurcu dilinde', 'gurcu dili', 'georgian', 'gürcüce', 'грузинский', 'ქართული'],
  },
  {
    code: 'uz',
    azName: 'Özbək dili',
    nativeName: 'Oʻzbekcha',
    locale: 'uz-UZ',
    aliases: ['ozbekce', 'ozbek dilinde', 'uzbek', 'özbekçe', 'узбекский'],
  },
  {
    code: 'kk',
    azName: 'Qazax dili',
    nativeName: 'Қазақша',
    locale: 'kk-KZ',
    aliases: ['qazaxca', 'qazax dilinde', 'kazakh', 'kazakça', 'казахский'],
  },
  {
    code: 'ky',
    azName: 'Qırğız dili',
    nativeName: 'Кыргызча',
    locale: 'ky-KG',
    aliases: ['qirgizca', 'qirgiz dilinde', 'kyrgyz', 'kırgızca', 'киргизский'],
  },
  {
    code: 'tk',
    azName: 'Türkmən dili',
    nativeName: 'Türkmençe',
    locale: 'tk-TM',
    aliases: ['turkmence', 'turkmen dilinde', 'turkmen', 'türkmence', 'туркменский'],
  },
  {
    code: 'nl',
    azName: 'Holland dili',
    nativeName: 'Nederlands',
    locale: 'nl-NL',
    aliases: ['hollandca', 'holland dilinde', 'niderlandca', 'dutch', 'nederlands', 'нидерландский', 'голландский'],
  },
  {
    code: 'pl',
    azName: 'Polyak dili',
    nativeName: 'Polski',
    locale: 'pl-PL',
    aliases: ['polyakca', 'polsaca', 'polsa dilinde', 'polish', 'polski', 'lehçe', 'польский'],
  },
  {
    code: 'ro',
    azName: 'Rumın dili',
    nativeName: 'Română',
    locale: 'ro-RO',
    aliases: ['ruminca', 'rumin dilinde', 'romanian', 'română', 'румынский'],
  },
  {
    code: 'cs',
    azName: 'Çex dili',
    nativeName: 'Čeština',
    locale: 'cs-CZ',
    aliases: ['cexce', 'cex dilinde', 'czech', 'čeština', 'чешский'],
  },
  {
    code: 'sv',
    azName: 'İsveç dili',
    nativeName: 'Svenska',
    locale: 'sv-SE',
    aliases: ['isvecce', 'isvec dilinde', 'swedish', 'svenska', 'шведский'],
  },
  {
    code: 'no',
    azName: 'Norveç dili',
    nativeName: 'Norsk',
    locale: 'nb-NO',
    aliases: ['norvecce', 'norvec dilinde', 'norwegian', 'norsk', 'норвежский'],
  },
  {
    code: 'da',
    azName: 'Danimarka dili',
    nativeName: 'Dansk',
    locale: 'da-DK',
    aliases: ['danimarkaca', 'danish', 'dansk', 'датский'],
  },
  {
    code: 'fi',
    azName: 'Fin dili',
    nativeName: 'Suomi',
    locale: 'fi-FI',
    aliases: ['fince', 'fin dilinde', 'finnish', 'suomi', 'финский'],
  },
  {
    code: 'el',
    azName: 'Yunan dili',
    nativeName: 'Ελληνικά',
    locale: 'el-GR',
    aliases: ['yunanca', 'yunan dilinde', 'greek', 'греческий'],
  },
  {
    code: 'bg',
    azName: 'Bolqar dili',
    nativeName: 'Български',
    locale: 'bg-BG',
    aliases: ['bolqarca', 'bolqar dilinde', 'bulgarian', 'болгарский'],
  },
  {
    code: 'hu',
    azName: 'Macar dili',
    nativeName: 'Magyar',
    locale: 'hu-HU',
    aliases: ['macarca', 'macar dilinde', 'hungarian', 'magyar', 'венгерский'],
  },
  {
    code: 'id',
    azName: 'İndoneziya dili',
    nativeName: 'Bahasa Indonesia',
    locale: 'id-ID',
    aliases: ['indoneziyaca', 'indonesian', 'индонезийский'],
  },
  {
    code: 'ms',
    azName: 'Malay dili',
    nativeName: 'Bahasa Melayu',
    locale: 'ms-MY',
    aliases: ['malayca', 'malay', 'малайский'],
  },
  {
    code: 'vi',
    azName: 'Vyetnam dili',
    nativeName: 'Tiếng Việt',
    locale: 'vi-VN',
    aliases: ['vyetnamca', 'vietnamese', 'вьетнамский'],
  },
  {
    code: 'th',
    azName: 'Tay dili',
    nativeName: 'ไทย',
    locale: 'th-TH',
    aliases: ['tayca', 'thai', 'тайский'],
  },
  {
    code: 'bn',
    azName: 'Benqal dili',
    nativeName: 'বাংলা',
    locale: 'bn-BD',
    aliases: ['benqalca', 'bengali', 'бенгальский'],
  },
  {
    code: 'sw',
    azName: 'Suahili dili',
    nativeName: 'Kiswahili',
    locale: 'sw-KE',
    aliases: ['suahili', 'swahili', 'суахили'],
  },
];

export const LANG_BY_CODE = new Map(WORLD_LANGUAGES.map((l) => [l.code, l]));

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

// ============================================================
// STRICT HEBREW / ISRAELI LANGUAGE BLOCK
// ============================================================
const HEBREW_SCRIPT_RE = /[\u0590-\u05FF\uFB1D-\uFB4F]/;

const HEBREW_NAME_RE = new RegExp(
  [
    '\\bivrit\\w*',
    '\\bibrit\\w*',
    '\\bibrani(?:ce|cə|ye|ler| dili| dilinde)?\\b',
    '\\bhebrew\\b',
    '\\bhebraisch\\b',
    '\\bhebräisch\\b',
    '\\bhebreu\\b',
    '\\bhébreu\\b',
    '\\bhebreo\\b',
    '\\bebraico\\b',
    '\\bhebraico\\b',
    '\\bhebreeuw\\w*',
    '\\bhebrajski\\b',
    '\\bisrail\\s+dil\\w*',
    '\\bisrailce\\b',
    '\\bisrailcə\\b',
    '\\bisraeli\\s+lang\\w*',
    '\\byahudi\\s+dil\\w*',
    '\\byahudice\\b',
    'иврит\\w*',
    'еврейск\\w*\\s+язык\\w*',
    'израильск\\w*\\s+язык\\w*',
    'العبرية',
    'عبرية',
    'عبري',
    'عبراني',
    'لغة\\s+إسرائيل',
    'لغة\\s+اسرائيل',
    'لغة\\s+الاحتلال',
    'עברית',
    'lang\\s*[:=]\\s*(?:he|iw)\\b',
  ].join('|'),
  'i'
);

export function isBlockedLangCode(code?: string | null): boolean {
  if (!code) return false;
  const clean = code.toLowerCase().trim();
  return BLOCKED_LANG_CODES.has(clean) || clean.startsWith('he-') || clean.startsWith('iw-');
}

export function isHebrewBlocked(rawText: string): boolean {
  if (!rawText) return false;
  if (HEBREW_SCRIPT_RE.test(rawText)) return true;
  const folded = foldBasic(rawText);
  if (HEBREW_NAME_RE.test(rawText) || HEBREW_NAME_RE.test(folded)) return true;
  // Also catch "israil dilində yaz / danış", "israilcə çevir", etc.
  if (/\bisrail\b/.test(folded) && /\b(dil|danis|konus|yaz|tercume|cevir|speak|talk|translate|язык)\b/.test(folded)) {
    return true;
  }
  return false;
}

export function getHebrewRefusal(lang = 'az'): { badge: string; text: string } {
  const safe = isBlockedLangCode(lang) ? 'az' : lang;
  const map: Record<string, { badge: string; text: string }> = {
    az: {
      badge: 'Dil məhdudiyyəti',
      text: 'UveysAI İsrail dilində (ivrit) danışmır və bu dil dəstəklənmir. İstənilən başqa dildə yaza bilərsiniz (Azərbaycanca, Türkcə, İngiliscə, Rusca, Ərəbcə, Almanca, Fransızca, İspanca və s.).',
    },
    tr: {
      badge: 'Dil kısıtlaması',
      text: 'UveysAI İbranice (İsrail dili) konuşmaz ve bu dil desteklenmez. Başka herhangi bir dilde yazabilirsiniz (Azerbaycanca, Türkçe, İngilizce, Rusça, Arapça, Almanca, Fransızca, İspanyolca vb.).',
    },
    en: {
      badge: 'Language restriction',
      text: 'UveysAI does not speak Hebrew and this language is not supported. You can chat in any other language (Azerbaijani, Turkish, English, Russian, Arabic, German, French, Spanish, and more).',
    },
    ru: {
      badge: 'Ограничение языка',
      text: 'UveysAI не говорит на иврите — этот язык не поддерживается. Вы можете писать на любом другом языке (азербайджанском, турецком, английском, русском, арабском, немецком, французском, испанском и др.).',
    },
    ar: {
      badge: 'تقييد اللغة',
      text: 'UveysAI لا يتحدث اللغة العبرية وهذه اللغة غير مدعومة. يمكنك الكتابة بأي لغة أخرى (الأذربيجانية، التركية، الإنجليزية، الروسية، العربية، الألمانية، الفرنسية، الإسبانية وغيرها).',
    },
    de: {
      badge: 'Spracheinschränkung',
      text: 'UveysAI spricht kein Hebräisch und diese Sprache wird nicht unterstützt. Du kannst in jeder anderen Sprache schreiben.',
    },
    fr: {
      badge: 'Restriction linguistique',
      text: 'UveysAI ne parle pas hébreu et cette langue n’est pas prise en charge. Vous pouvez écrire dans n’importe quelle autre langue.',
    },
    es: {
      badge: 'Restricción de idioma',
      text: 'UveysAI no habla hebreo y este idioma no es compatible. Puedes escribir en cualquier otro idioma.',
    },
  };
  return map[safe] || map.az;
}

// ============================================================
// EXPLICIT LANGUAGE SWITCH DETECTION
// ============================================================
export function detectLanguageSwitchRequest(rawText: string): string | null {
  if (!rawText || isHebrewBlocked(rawText)) return null;
  const folded = foldBasic(rawText);
  const rawLower = rawText.toLowerCase();

  const hasSwitchVerb =
    /\b(danis|danisaq|danisarsan|cavab ver|yaz|konus|konusalim|speak|talk|reply|respond|switch to|use|speak in|reply in|write in|talk in|answer in|говори|отвечай|пиши|переключи|habla|responde|escribe|sprich|antworte|parle|reponds|parla|rispondi|fale|responda|تكلم|تحدث|أجب|اكتب|صحبت|بگو|حرف بزن)\b/.test(
      folded
    ) ||
    /(?:話して|말해|回答|谈|تكلم|تحدث|أجب|بگو|говори|отвечай|пиши)/.test(rawLower);

  if (!hasSwitchVerb) return null;

  // Match longer aliases first so "azerbaycan dilinde" beats "azerbaycan"
  const candidates: Array<{ code: string; alias: string }> = [];
  for (const l of WORLD_LANGUAGES) {
    if (isBlockedLangCode(l.code)) continue;
    for (const a of l.aliases) {
      candidates.push({ code: l.code, alias: foldBasic(a) });
    }
  }
  candidates.sort((a, b) => b.alias.length - a.alias.length);

  for (const c of candidates) {
    const isNonLatin = /[^\x00-\x7F]/.test(c.alias);
    const matched = isNonLatin
      ? rawLower.includes(c.alias)
      : new RegExp(`(?:^|[^a-z0-9])${c.alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[^a-z0-9])`, 'i').test(folded);
    if (matched) return c.code;
  }
  return null;
}

// ============================================================
// AUTOMATIC SCRIPT & LANGUAGE DETECTION
// ============================================================
export function detectUserLanguage(rawText: string, fallback = 'az'): string {
  const safeFallback = isBlockedLangCode(fallback) ? 'az' : fallback || 'az';
  if (!rawText || !rawText.trim()) return safeFallback;

  // Non-Latin scripts
  if (/[\u3040-\u30FF]/.test(rawText)) return 'ja';
  if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(rawText)) return 'ko';
  if (/[\u4E00-\u9FFF]/.test(rawText)) return 'zh';
  if (/[\u10A0-\u10FF]/.test(rawText)) return 'ka';
  if (/[\u0E00-\u0E7F]/.test(rawText)) return 'th';
  if (/[\u0900-\u097F]/.test(rawText)) return 'hi';
  if (/[\u0980-\u09FF]/.test(rawText)) return 'bn';
  if (/[\u0370-\u03FF]/.test(rawText)) return 'el';

  // Arabic script: FA / UR / AR
  if (/[\u0600-\u06FF]/.test(rawText)) {
    if (/[ٹڈڑںے]/.test(rawText)) return 'ur';
    if (/[پچژگ]/.test(rawText) || /(چطور|چیست|هستی|ممنون|خوبی|کجا|ایران)/.test(rawText)) return 'fa';
    return 'ar';
  }

  // Cyrillic script: UK / KK / KY / BG / RU
  if (/[\u0400-\u04FF]/.test(rawText)) {
    if (/[іїєґ]/i.test(rawText)) return 'uk';
    if (/[әіңғүұқөһ]/i.test(rawText)) return 'kk';
    if (/[ңүө]/i.test(rawText)) return 'ky';
    if (/(здравей|благодаря|как си|къде|какво)/i.test(rawText)) return 'bg';
    return 'ru';
  }

  const lower = rawText.toLowerCase();
  const tokens = new Set(foldBasic(rawText).split(/[^a-z0-9]+/).filter(Boolean));

  // Unmistakable Azerbaijani markers
  if (/[əƏ]/.test(rawText)) return 'az';
  const azWords = [
    'salam', 'necesen', 'necedir', 'nedir', 'kimdir', 'haradir', 'harda', 'nece', 'niye',
    'tesekkur', 'sagol', 'yaxsiyam', 'cox', 'meni', 'menim', 'senin', 'sən', 'mən',
    'haqqinda', 'bilirem', 'isteyirem', 'duzelt', 'sekil', 'baki', 'qaimzeki', 'yarat',
    'xeta', 'cavab', 'sual', 'dilinde', 'danis', 'gonder', 'ne', 'vaxt', 'indi',
  ];
  const trWords = [
    'merhaba', 'selam', 'nasilsin', 'tesekkur', 'tesekkurler', 'iyiyim', 'cok', 'guzel',
    'nasil', 'nerede', 'neden', 'kimsin', 'turkce', 'konus', 'yardim', 'evet', 'hayir',
    'bugun', 'yarin', 'hakkinda', 'istiyorum', 'turkiye', 'istanbul', 'ankara', 'bana',
    'lutfen', 'günaydın', 'teşekkür', 'nasılsın', 'çok', 'güzel', 'lütfen', 'değil',
  ];
  const enWords = [
    'hello', 'hi', 'hey', 'how', 'are', 'you', 'what', 'is', 'your', 'name', 'who', 'where',
    'when', 'why', 'please', 'thanks', 'thank', 'good', 'morning', 'night', 'help', 'me',
    'can', 'do', 'the', 'this', 'that', 'with', 'from', 'about', 'tell', 'speak', 'english',
    'translate', 'bye', 'goodbye', 'capital', 'weather', 'time', 'today', 'create', 'make',
  ];
  const deWords = [
    'hallo', 'guten', 'tag', 'morgen', 'wie', 'geht', 'es', 'dir', 'was', 'ist', 'wer', 'wo',
    'wann', 'warum', 'danke', 'bitte', 'ich', 'du', 'und', 'der', 'die', 'das', 'nicht',
    'kannst', 'deutsch', 'sprich', 'hilfe', 'tschuss', 'tschuess', 'hauptstadt', 'heute',
  ];
  const frWords = [
    'bonjour', 'salut', 'bonsoir', 'comment', 'ca', 'va', 'merci', 'sil', 'plait', 'qui',
    'que', 'quoi', 'est', 'ou', 'quand', 'pourquoi', 'je', 'tu', 'le', 'la', 'les', 'des',
    'une', 'avec', 'dans', 'francais', 'parle', 'aide', 'au', 'revoir', 'capitale', 'aujourd',
  ];
  const esWords = [
    'hola', 'buenos', 'dias', 'tardes', 'noches', 'como', 'estas', 'gracias', 'por', 'favor',
    'que', 'quien', 'donde', 'cuando', 'porque', 'es', 'un', 'una', 'el', 'la', 'los', 'las',
    'espanol', 'habla', 'ayuda', 'adios', 'capital', 'hoy', 'puedes', 'sobre', 'quiero',
  ];
  const itWords = [
    'ciao', 'buongiorno', 'buonasera', 'come', 'stai', 'grazie', 'prego', 'per', 'favore',
    'chi', 'che', 'cosa', 'dove', 'quando', 'perche', 'sono', 'sei', 'italiano', 'parla',
    'aiuto', 'arrivederci', 'capitale', 'oggi',
  ];
  const ptWords = [
    'ola', 'bom', 'dia', 'boa', 'tarde', 'noite', 'tudo', 'bem', 'obrigado', 'obrigada',
    'voce', 'qual', 'quem', 'onde', 'quando', 'porque', 'portugues', 'fale', 'ajuda', 'tchau',
  ];
  const nlWords = ['hallo', 'hoe', 'gaat', 'het', 'dank', 'bedankt', 'wat', 'wie', 'waar', 'nederlands', 'spreek'];
  const plWords = ['czesc', 'dzien', 'dobry', 'dziekuje', 'prosze', 'jak', 'sie', 'masz', 'co', 'kto', 'gdzie', 'polsku', 'polski'];
  const roWords = ['buna', 'salut', 'multumesc', 'ce', 'faci', 'cine', 'unde', 'cand', 'romana', 'vorbeste'];
  const svWords = ['hej', 'tack', 'hur', 'mar', 'du', 'vad', 'vem', 'var', 'svenska'];
  const uzWords = ['salom', 'qalaysiz', 'qanday', 'rahmat', 'nima', 'kim', 'qayerda', 'ozbekcha', 'toshkent'];
  const idWords = ['halo', 'selamat', 'apa', 'kabar', 'terima', 'kasih', 'siapa', 'dimana', 'bahasa', 'indonesia'];

  const scoreList = (list: string[]) =>
    list.reduce((acc, w) => acc + (tokens.has(w) || (w.length >= 4 && lower.includes(w)) ? 1 : 0), 0);

  const scores: Array<[string, number]> = [
    ['az', scoreList(azWords)],
    ['tr', scoreList(trWords) + (/[ğĞıİ]/.test(rawText) && !/[əƏ]/.test(rawText) ? 1.5 : 0)],
    ['en', scoreList(enWords)],
    ['de', scoreList(deWords) + (/[ß]/.test(rawText) ? 3 : /[äÄ]/.test(rawText) ? 1.5 : 0)],
    ['fr', scoreList(frWords) + (/[œŒêèéàùîô]/.test(rawText) ? 1.2 : 0)],
    ['es', scoreList(esWords) + (/[ñÑ¿¡]/.test(rawText) ? 3 : 0)],
    ['it', scoreList(itWords)],
    ['pt', scoreList(ptWords) + (/[ãõÃÕ]/.test(rawText) ? 3 : 0)],
    ['nl', scoreList(nlWords)],
    ['pl', scoreList(plWords) + (/[łŁśŚżŻźŹćĆńŃąĄęĘ]/.test(rawText) ? 3 : 0)],
    ['ro', scoreList(roWords) + (/[șțăîâȘȚĂÎÂ]/.test(rawText) ? 3 : 0)],
    ['sv', scoreList(svWords) + (/[åÅ]/.test(rawText) ? 2 : 0)],
    ['uz', scoreList(uzWords)],
    ['id', scoreList(idWords)],
  ];

  // Prefer Azerbaijani when tied with Turkish on ambiguous words like "salam"/"merhaba"
  scores.sort((a, b) => b[1] - a[1]);
  const [bestCode, bestScore] = scores[0];
  if (bestScore >= 1.5 || (bestScore >= 1 && tokens.size <= 3)) {
    return bestCode;
  }

  return safeFallback;
}

// ============================================================
// KEYLESS OPEN TRANSLATION (MyMemory — ZERO Google / LLM)
// ============================================================
const TRANSLATE_CACHE = new Map<string, string>();

export async function translateOpenText(
  text: string,
  sourceLang: string,
  targetLang: string
): Promise<string | null> {
  const clean = text.trim();
  if (!clean) return null;
  if (isBlockedLangCode(sourceLang) || isBlockedLangCode(targetLang)) return null;
  if (isHebrewBlocked(clean)) return null;

  const src = (sourceLang || 'auto').toLowerCase().split('-')[0];
  const dst = targetLang.toLowerCase().split('-')[0];
  if (!dst || src === dst) return clean;
  if (isBlockedLangCode(src) || isBlockedLangCode(dst)) return null;

  const safeSrc = src === 'auto' ? 'autodetect' : src;
  const cacheKey = `${safeSrc}|${dst}|${clean.slice(0, 480)}`;
  if (TRANSLATE_CACHE.has(cacheKey)) {
    return TRANSLATE_CACHE.get(cacheKey) || null;
  }

  // MyMemory handles <= 500 chars reliably per request; split longer text cleanly by lines
  const chunks: string[] = [];
  if (clean.length <= 450) {
    chunks.push(clean);
  } else {
    let current = '';
    for (const part of clean.split('\n')) {
      if ((current + '\n' + part).length > 430) {
        if (current.trim()) chunks.push(current.trim());
        current = part.slice(0, 430);
      } else {
        current = current ? `${current}\n${part}` : part;
      }
    }
    if (current.trim()) chunks.push(current.trim());
  }

  const out: string[] = [];
  for (const chunk of chunks.slice(0, 3)) {
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), 4500);
    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
        chunk
      )}&langpair=${encodeURIComponent(`${safeSrc}|${dst}`)}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        responseStatus?: number;
        responseData?: { translatedText?: string };
      };
      const translated = (data.responseData?.translatedText || '').trim();
      if (
        !translated ||
        isHebrewBlocked(translated) ||
        /MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(translated)
      ) {
        return null;
      }
      out.push(translated);
    } catch {
      return null;
    } finally {
      globalThis.clearTimeout(timer);
    }
  }

  const finalText = out.join('\n').trim();
  if (!finalText) return null;
  TRANSLATE_CACHE.set(cacheKey, finalText);
  return finalText;
}

// ============================================================
// NATURAL MULTILINGUAL TRANSLATION REQUEST PARSER
// ============================================================
export interface ParsedTranslateRequest {
  text: string;
  targetLang: string;
  sourceLang?: string;
}

export function parseTranslateRequest(rawText: string, activeLang = 'az'): ParsedTranslateRequest | null {
  if (!rawText || isHebrewBlocked(rawText)) return null;
  const trimmed = rawText.trim();
  const folded = foldBasic(trimmed);

  const hasTranslateCue =
    /(tercume|translate|cevir|nece deyilir|nece yazilir|ne demekdir|ne demek|menasi ne|how do you say|in [a-z]+$|переведи|перевод|на [а-яё]+|traduce|traduci|traduire|ubersetz|übersetz|ترجم|ترجمه)/i.test(
      folded
    ) ||
    /(?:tercume|translate|переведи|ترجم|ترجمة|翻訳|번역|翻译)/i.test(trimmed);

  if (!hasTranslateCue) return null;

  // Find target language mentioned in query
  let targetLang: string | null = null;
  let matchedAlias = '';
  const candidates: Array<{ code: string; alias: string }> = [];
  for (const l of WORLD_LANGUAGES) {
    if (isBlockedLangCode(l.code)) continue;
    for (const a of l.aliases) {
      candidates.push({ code: l.code, alias: a.toLowerCase() });
    }
  }
  candidates.sort((a, b) => b.alias.length - a.alias.length);

  for (const c of candidates) {
    const foldedAlias = foldBasic(c.alias);
    const isNonLatin = /[^\x00-\x7F]/.test(c.alias);
    const hit = isNonLatin
      ? trimmed.toLowerCase().includes(c.alias)
      : new RegExp(`(?:^|[^a-z0-9])${foldedAlias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[^a-z0-9])`, 'i').test(folded);
    if (hit) {
      targetLang = c.code;
      matchedAlias = c.alias;
      break;
    }
  }

  if (!targetLang) return null;

  // Extract quoted phrase first if user wrote quotes
  const quoted = trimmed.match(/["'«»“”]([^"'«»“”]{1,280})["'«»“”]/);
  let phrase = quoted ? quoted[1].trim() : trimmed;

  if (!quoted) {
    // Strip matched language name and translation command boilerplate
    const stripAlias = new RegExp(matchedAlias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    phrase = phrase
      .replace(stripAlias, ' ')
      .replace(
        /(?:^|\s)(tərcümə\s*et|tercume\s*et|tərcümə|tercume|çevir|cevir|necə\s*deyilir|nece\s*deyilir|necə\s*yazılır|nece\s*yazilir|nə\s*deməkdir|ne\s*demekdir|nə\s*demək|ne\s*demek|mənas[ıi]\s*nədir|menasi\s*nedir|mənas[ıi]\s*nə|menasi\s*ne|sözünü|sozunu|sözünün|sozunun|sözü|sozu|dilində|dilinde|dilinə|diline|translate|how\s+do\s+you\s+say|in|to|into|traduire\s+en|traduce\s+a|traduci\s+in|übersetze\s+ins|переведи|перевод|на|ترجم|إلى|ترجمه|به|zəhmət\s*olmasa|zehmet\s*olmasa|please|пожалуйста)(?=\s|$|[?!.,])/gi,
        ' '
      )
      .replace(/^[:\-–—\s?!.,]+|[:\-–—\s?!.,]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  if (!phrase || phrase.length < 1) return null;
  const detectedSrc = detectUserLanguage(phrase, activeLang);
  return {
    text: phrase,
    targetLang,
    sourceLang: detectedSrc === targetLang ? 'auto' : detectedSrc,
  };
}

// ============================================================
// NATIVE PHRASE PACK (Instant replies in major world languages)
// ============================================================
export type PhraseKey =
  | 'greeting'
  | 'howAreYou'
  | 'identity'
  | 'whatCanIDo'
  | 'thanks'
  | 'goodbye'
  | 'langSwitched'
  | 'notFound'
  | 'datePrefix'
  | 'translateBadge';

interface PhraseSet {
  badge: string;
  greeting: (name: string) => string;
  howAreYou: (name: string) => string;
  identity: () => string;
  whatCanIDo: () => string;
  thanks: (name: string) => string;
  goodbye: (name: string) => string;
  langSwitched: (langLabel: string) => string;
  notFound: (topic: string) => string;
  datePrefix: (formatted: string) => string;
  translateBadge: (targetCode: string) => string;
}

const NATIVE_PHRASES: Record<string, PhraseSet> = {
  tr: {
    badge: 'UveysAI',
    greeting: (n) => `Merhaba${n ? ` ${n}` : ''}! Hoş geldin. Nasılsın? Bugün ne konuda yardımcı olabilirim?`,
    howAreYou: (n) => `Harikayım, teşekkürler${n ? ` ${n}` : ''}! Sen nasılsın?`,
    identity: () =>
      `Ben **UveysAI** — **ismutfagat** için sıfırdan geliştirilmiş özel yapay zeka asistanıyım. Her dilde konuşabilirim (İbranice hariç), sorularını yanıtlayabilir, çeviri ve görsel düzenleme yapabilirim.`,
    whatCanIDo: () =>
      `• İstediğin **dilde sohbet ve çeviri** (İbranice hariç)\n• **Tarih, bilim, coğrafya, spor** ve günlük sorular\n• **Hesaplama, yüzde, birim ve döviz çevirme**\n• **Görsel oluşturma ve fotoğraf düzenleme**\n• **Ücretsiz 18+/porno koruması** ve hata düzeltme`,
    thanks: (n) => `Rica ederim${n ? ` ${n}` : ''}! Başka ne lazımsa yazabilirsin.`,
    goodbye: (n) => `Görüşürüz${n ? ` ${n}` : ''}! İstediğin zaman tekrar yaz.`,
    langSwitched: (l) => `Tamam! Artık **${l}** dilinde konuşacağım. Sana nasıl yardımcı olabilirim?`,
    notFound: (t) => `**"${t}"** hakkında şu an kesin bilgi bulamadım. Sorunu biraz daha kısa veya farklı yazabilirsen tekrar kontrol edeyim.`,
    datePrefix: (f) => `Şu an: **${f}**`,
    translateBadge: (c) => `Çeviri → ${c.toUpperCase()}`,
  },
  en: {
    badge: 'UveysAI',
    greeting: (n) => `Hello${n ? ` ${n}` : ''}! How are you doing? How can I help you today?`,
    howAreYou: (n) => `I'm doing great, thank you${n ? ` ${n}` : ''}! How about you?`,
    identity: () =>
      `I'm **UveysAI** — a custom AI built from scratch for **ismutfagat**. I can chat in any language (except Hebrew), answer questions, translate text, create/edit images, and keep the platform safe.`,
    whatCanIDo: () =>
      `• **Chat & translate** in any language (except Hebrew)\n• **History, science, geography, sports** & everyday answers\n• **Math, percentages, unit & currency conversions**\n• **Create images & edit photos**\n• **Free 18+/adult protection** and system diagnostics`,
    thanks: (n) => `You're welcome${n ? ` ${n}` : ''}! Always here whenever you need help.`,
    goodbye: (n) => `Goodbye${n ? ` ${n}` : ''}! Feel free to message anytime.`,
    langSwitched: (l) => `Got it! I will speak in **${l}** from now on. How can I help?`,
    notFound: (t) => `I don't have reliable information about **"${t}"** right now. Try rephrasing it briefly and I'll check again.`,
    datePrefix: (f) => `Current date & time: **${f}**`,
    translateBadge: (c) => `Translation → ${c.toUpperCase()}`,
  },
  ru: {
    badge: 'UveysAI',
    greeting: (n) => `Привет${n ? `, ${n}` : ''}! Как дела? Чем я могу тебе помочь сегодня?`,
    howAreYou: (n) => `У меня всё отлично, спасибо${n ? `, ${n}` : ''}! А у тебя?`,
    identity: () =>
      `Я **UveysAI** — собственный искусственный интеллект, созданный с нуля для **ismutfagat**. Я могу общаться на любом языке (кроме иврита), отвечать на вопросы, переводить тексты и работать с изображениями.`,
    whatCanIDo: () =>
      `• **Общение и перевод** на любом языке (кроме иврита)\n• Ответы по **истории, науке, географии, спорту**\n• **Математика, проценты, конвертер единиц и валют**\n• **Создание и редактирование фото**\n• **Бесплатная защита 18+** и диагностика`,
    thanks: (n) => `Пожалуйста${n ? `, ${n}` : ''}! Всегда рад помочь.`,
    goodbye: (n) => `До встречи${n ? `, ${n}` : ''}! Пиши, когда понадобится помощь.`,
    langSwitched: (l) => `Хорошо! Теперь я буду общаться на языке **${l}**. Чем помочь?`,
    notFound: (t) => `Сейчас у меня нет точных данных о **"${t}"**. Попробуй написать короче или иначе — проверю снова.`,
    datePrefix: (f) => `Сейчас: **${f}**`,
    translateBadge: (c) => `Перевод → ${c.toUpperCase()}`,
  },
  uk: {
    badge: 'UveysAI',
    greeting: (n) => `Привіт${n ? `, ${n}` : ''}! Як справи? Чим можу допомогти?`,
    howAreYou: (n) => `У мене все чудово, дякую${n ? `, ${n}` : ''}! А як ти?`,
    identity: () => `Я **UveysAI** — власний ШІ платформи **ismutfagat**. Спілкуюся будь-якою мовою (крім івриту).`,
    whatCanIDo: () =>
      `• **Спілкування та переклад** будь-якою мовою (крім івриту)\n• **Історія, наука, географія, спорт**\n• **Розрахунки, конвертація, створення фото**`,
    thanks: (n) => `Будь ласка${n ? `, ${n}` : ''}! Завжди радий допомогти.`,
    goodbye: (n) => `Бувай${n ? `, ${n}` : ''}! Пиши, коли буде потрібно.`,
    langSwitched: (l) => `Добре! Тепер відповідатиму мовою **${l}**.`,
    notFound: (t) => `Наразі не знайшов точної інформації про **"${t}"**. Спробуй сформулювати коротше.`,
    datePrefix: (f) => `Зараз: **${f}**`,
    translateBadge: (c) => `Переклад → ${c.toUpperCase()}`,
  },
  ar: {
    badge: 'UveysAI',
    greeting: (n) => `مرحباً${n ? ` ${n}` : ''}! كيف حالك؟ كيف يمكنني مساعدتك اليوم؟`,
    howAreYou: (n) => `أنا بخير، شكراً لك${n ? ` ${n}` : ''}! وأنت كيف حالك؟`,
    identity: () =>
      `أنا **UveysAI** — ذكاء اصطناعي خاص تم بناؤه لمنصة **ismutfagat**. أستطيع التحدث بأي لغة (باستثناء العبرية)، والإجابة عن الأسئلة والترجمة وإنشاء الصور.`,
    whatCanIDo: () =>
      `• **المحادثة والترجمة** بأي لغة (باستثناء العبرية)\n• **التاريخ والعلوم والجغرافيا والرياضة**\n• **الحسابات وتحويل الوحدات والعملات**\n• **إنشاء وتعديل الصور** وحماية مجانية من المحتوى غير اللائق`,
    thanks: (n) => `على الرحب والسعة${n ? ` ${n}` : ''}! أنا دائماً هنا لمساعدتك.`,
    goodbye: (n) => `إلى اللقاء${n ? ` ${n}` : ''}! يمكنك مراسلتي في أي وقت.`,
    langSwitched: (l) => `حسناً! سأتحدث معك بلغة **${l}** من الآن فصاعداً.`,
    notFound: (t) => `لا تتوفر لدي معلومات دقيقة حول **"${t}"** حالياً. حاول صياغة السؤال بشكل أقصر.`,
    datePrefix: (f) => `التاريخ والوقت الحالي: **${f}**`,
    translateBadge: (c) => `ترجمة → ${c.toUpperCase()}`,
  },
  fa: {
    badge: 'UveysAI',
    greeting: (n) => `سلام${n ? ` ${n}` : ''}! حالت چطوره؟ چطور می‌تونم کمکت کنم؟`,
    howAreYou: (n) => `عالی‌ام، ممنون${n ? ` ${n}` : ''}! تو چطوری؟`,
    identity: () => `من **UveysAI** هستم — هوش مصنوعی اختصاصی **ismutfagat**. به هر زبانی (به جز عبری) صحبت می‌کنم.`,
    whatCanIDo: () => `• **گفتگو و ترجمه** به هر زبانی (به جز عبری)\n• **تاریخ، علم، جغرافیا و ورزش**\n• **محاسبات و ساخت/ویرایش تصویر**`,
    thanks: (n) => `خواهش می‌کنم${n ? ` ${n}` : ''}! همیشه در خدمتم.`,
    goodbye: (n) => `خداحافظ${n ? ` ${n}` : ''}! هر وقت خواستی پیام بده.`,
    langSwitched: (l) => `باشه! از این به بعد به زبان **${l}** صحبت می‌کنم.`,
    notFound: (t) => `در حال حاضر اطلاعات دقیقی درباره **"${t}"** ندارم. کوتاه‌تر یا متفاوت بپرس تا دوباره بررسی کنم.`,
    datePrefix: (f) => `زمان فعلی: **${f}**`,
    translateBadge: (c) => `ترجمه → ${c.toUpperCase()}`,
  },
  de: {
    badge: 'UveysAI',
    greeting: (n) => `Hallo${n ? ` ${n}` : ''}! Wie geht es dir? Wie kann ich dir heute helfen?`,
    howAreYou: (n) => `Mir geht es super, danke${n ? ` ${n}` : ''}! Und dir?`,
    identity: () => `Ich bin **UveysAI** — die eigene KI von **ismutfagat**. Ich spreche jede Sprache (außer Hebräisch).`,
    whatCanIDo: () => `• **Chat & Übersetzung** in jeder Sprache (außer Hebräisch)\n• **Wissen, Mathe, Umrechnungen & Bilder**`,
    thanks: (n) => `Gern geschehen${n ? ` ${n}` : ''}!`,
    goodbye: (n) => `Bis bald${n ? ` ${n}` : ''}!`,
    langSwitched: (l) => `Alles klar! Ich antworte ab jetzt auf **${l}**.`,
    notFound: (t) => `Zu **"${t}"** habe ich gerade keine sicheren Informationen. Formuliere es bitte etwas kürzer.`,
    datePrefix: (f) => `Aktuell: **${f}**`,
    translateBadge: (c) => `Übersetzung → ${c.toUpperCase()}`,
  },
  fr: {
    badge: 'UveysAI',
    greeting: (n) => `Bonjour${n ? ` ${n}` : ''} ! Comment vas-tu ? Comment puis-je t'aider ?`,
    howAreYou: (n) => `Je vais très bien, merci${n ? ` ${n}` : ''} ! Et toi ?`,
    identity: () => `Je suis **UveysAI**, l'IA intégrée de **ismutfagat**. Je parle toutes les langues (sauf l'hébreu).`,
    whatCanIDo: () => `• **Discussion et traduction** dans toutes les langues (sauf l'hébreu)\n• **Histoire, sciences, calculs et images**`,
    thanks: (n) => `Avec plaisir${n ? ` ${n}` : ''} !`,
    goodbye: (n) => `À bientôt${n ? ` ${n}` : ''} !`,
    langSwitched: (l) => `C'est noté ! Je parlerai désormais en **${l}**.`,
    notFound: (t) => `Je n'ai pas d'information précise sur **"${t}"** pour le moment. Essaie de reformuler plus simplement.`,
    datePrefix: (f) => `Date et heure actuelles : **${f}**`,
    translateBadge: (c) => `Traduction → ${c.toUpperCase()}`,
  },
  es: {
    badge: 'UveysAI',
    greeting: (n) => `¡Hola${n ? ` ${n}` : ''}! ¿Cómo estás? ¿En qué puedo ayudarte hoy?`,
    howAreYou: (n) => `Estoy muy bien, gracias${n ? ` ${n}` : ''}! ¿Y tú?`,
    identity: () => `Soy **UveysAI**, la IA propia de **ismutfagat**. Puedo hablar en cualquier idioma (excepto hebreo).`,
    whatCanIDo: () => `• **Chat y traducción** en cualquier idioma (excepto hebreo)\n• **Historia, ciencia, cálculos e imágenes**`,
    thanks: (n) => `¡De nada${n ? ` ${n}` : ''}! Aquí estoy cuando me necesites.`,
    goodbye: (n) => `¡Hasta luego${n ? ` ${n}` : ''}!`,
    langSwitched: (l) => `¡Perfecto! A partir de ahora hablaré en **${l}**.`,
    notFound: (t) => `No tengo información precisa sobre **"${t}"** ahora mismo. Intenta escribirlo de forma más corta.`,
    datePrefix: (f) => `Fecha y hora actual: **${f}**`,
    translateBadge: (c) => `Traducción → ${c.toUpperCase()}`,
  },
  it: {
    badge: 'UveysAI',
    greeting: (n) => `Ciao${n ? ` ${n}` : ''}! Come stai? Come posso aiutarti oggi?`,
    howAreYou: (n) => `Tutto benissimo, grazie${n ? ` ${n}` : ''}! E tu?`,
    identity: () => `Sono **UveysAI**, l'IA personalizzata di **ismutfagat**. Parlo qualsiasi lingua (tranne l'ebraico).`,
    whatCanIDo: () => `• **Chat e traduzioni** in qualsiasi lingua (tranne l'ebraico)\n• **Storia, scienza, calcoli e immagini**`,
    thanks: (n) => `Prego${n ? ` ${n}` : ''}!`,
    goodbye: (n) => `A presto${n ? ` ${n}` : ''}!`,
    langSwitched: (l) => `Perfetto! D'ora in poi parlerò in **${l}**.`,
    notFound: (t) => `Al momento non ho informazioni precise su **"${t}"**. Prova a riformulare.`,
    datePrefix: (f) => `Adesso: **${f}**`,
    translateBadge: (c) => `Traduzione → ${c.toUpperCase()}`,
  },
  pt: {
    badge: 'UveysAI',
    greeting: (n) => `Olá${n ? ` ${n}` : ''}! Tudo bem? Como posso ajudar?`,
    howAreYou: (n) => `Estou ótimo, obrigado${n ? ` ${n}` : ''}! E você?`,
    identity: () => `Sou **UveysAI**, a IA personalizada do **ismutfagat**. Falo qualquer idioma (exceto hebraico).`,
    whatCanIDo: () => `• **Conversa e tradução** em qualquer idioma (exceto hebraico)\n• **Conhecimento, cálculos e imagens**`,
    thanks: (n) => `De nada${n ? ` ${n}` : ''}!`,
    goodbye: (n) => `Até logo${n ? ` ${n}` : ''}!`,
    langSwitched: (l) => `Certo! Agora vou falar em **${l}**.`,
    notFound: (t) => `Não encontrei informações precisas sobre **"${t}"** agora.`,
    datePrefix: (f) => `Agora: **${f}**`,
    translateBadge: (c) => `Tradução → ${c.toUpperCase()}`,
  },
  zh: {
    badge: 'UveysAI',
    greeting: (n) => `你好${n ? `，${n}` : ''}！有什么我可以帮你的吗？`,
    howAreYou: (n) => `我很好，谢谢${n ? ` ${n}` : ''}！你呢？`,
    identity: () => `我是 **UveysAI**，为 **ismutfagat** 打造的专属人工智能。我可以用任何语言交流（希伯来语除外）。`,
    whatCanIDo: () => `• **多语言对话和翻译**（希伯来语除外）\n• **历史、科学、计算和图片创作**`,
    thanks: (n) => `不客气${n ? ` ${n}` : ''}！`,
    goodbye: (n) => `再见${n ? ` ${n}` : ''}！`,
    langSwitched: (l) => `好的！接下来我将使用 **${l}** 与你交流。`,
    notFound: (t) => `暂时没有关于 **"${t}"** 的准确信息，请尝试简短换一种说法。`,
    datePrefix: (f) => `当前时间：**${f}**`,
    translateBadge: (c) => `翻译 → ${c.toUpperCase()}`,
  },
  ja: {
    badge: 'UveysAI',
    greeting: (n) => `こんにちは${n ? `、${n}さん` : ''}！何かお手伝いできますか？`,
    howAreYou: (n) => `元気です、ありがとう${n ? ` ${n}さん` : ''}！あなたは？`,
    identity: () => `私は **UveysAI**、**ismutfagat** の専用AIです。ヘブライ語を除くあらゆる言語で話せます。`,
    whatCanIDo: () => `• **多言語チャット・翻訳**（ヘブライ語を除く）\n• **歴史・科学・計算・画像作成**`,
    thanks: () => `どういたしまして！`,
    goodbye: () => `またね！いつでも話しかけてください。`,
    langSwitched: (l) => `わかりました！これから **${l}** でお話しします。`,
    notFound: (t) => `**"${t}"** について正確な情報が見つかりませんでした。短く言い換えてみてください。`,
    datePrefix: (f) => `現在の日時：**${f}**`,
    translateBadge: (c) => `翻訳 → ${c.toUpperCase()}`,
  },
  ko: {
    badge: 'UveysAI',
    greeting: (n) => `안녕하세요${n ? ` ${n}님` : ''}! 무엇을 도와드릴까요?`,
    howAreYou: () => `잘 지내요, 감사합니다! 당신은요?`,
    identity: () => `저는 **ismutfagat**의 자체 AI **UveysAI**입니다. 히브리어를 제외한 모든 언어로 대화할 수 있습니다.`,
    whatCanIDo: () => `• **다국어 대화 및 번역** (히브리어 제외)\n• **지식, 계산, 이미지 생성**`,
    thanks: () => `천만에요!`,
    goodbye: () => `안녕히 가세요! 언제든 다시 말 걸어주세요.`,
    langSwitched: (l) => `좋습니다! 이제부터 **${l}**(으)로 대화할게요.`,
    notFound: (t) => `**"${t}"**에 대한 정확한 정보를 찾지 못했습니다. 조금 더 짧게 질문해 주세요.`,
    datePrefix: (f) => `현재 시간: **${f}**`,
    translateBadge: (c) => `번역 → ${c.toUpperCase()}`,
  },
  hi: {
    badge: 'UveysAI',
    greeting: (n) => `नमस्ते${n ? ` ${n}` : ''}! मैं आपकी कैसे मदद कर सकता हूँ?`,
    howAreYou: () => `मैं बिल्कुल ठीक हूँ, धन्यवाद! आप कैसे हैं?`,
    identity: () => `मैं **UveysAI** हूँ — **ismutfagat** का निजी AI। मैं हिब्रू को छोड़कर किसी भी भाषा में बात कर सकता हूँ।`,
    whatCanIDo: () => `• **किसी भी भाषा में चैट और अनुवाद** (हिब्रू को छोड़कर)\n• **ज्ञान, गणित और इमेज टूल**`,
    thanks: () => `आपका स्वागत है!`,
    goodbye: () => `अलविदा! जब चाहें फिर लिखें।`,
    langSwitched: (l) => `ठीक है! अब मैं **${l}** में बात करूँगा।`,
    notFound: (t) => `**" ${t} "** के बारे में अभी सटीक जानकारी नहीं मिली।`,
    datePrefix: (f) => `वर्तमान समय: **${f}**`,
    translateBadge: (c) => `अनुवाद → ${c.toUpperCase()}`,
  },
  ka: {
    badge: 'UveysAI',
    greeting: (n) => `გამარჯობა${n ? `, ${n}` : ''}! რით შემიძლია დაგეხმარო?`,
    howAreYou: () => `კარგად ვარ, მადლობა! შენ როგორ ხარ?`,
    identity: () => `მე ვარ **UveysAI** — **ismutfagat**-ს საკუთარი AI. ვსაუბრობ ნებისმიერ ენაზე (ებრაულის გარდა).`,
    whatCanIDo: () => `• **ჩატი და თარგმნა** ნებისმიერ ენაზე (ებრაულის გარდა)\n• **ცოდნა, გამოთვლები და ფოტოები**`,
    thanks: () => `არაფრის!`,
    goodbye: () => `ნახვამდის!`,
    langSwitched: (l) => `კარგი! ამიერიდან **${l}** ენაზე გიპასუხებ.`,
    notFound: (t) => `**"${t}"**-ზე ზუსტი ინფორმაცია ვერ ვიპოვე.`,
    datePrefix: (f) => `ახლა: **${f}**`,
    translateBadge: (c) => `თარგმანი → ${c.toUpperCase()}`,
  },
  uz: {
    badge: 'UveysAI',
    greeting: (n) => `Salom${n ? `, ${n}` : ''}! Qanday yordam bera olaman?`,
    howAreYou: () => `Yaxshiman, rahmat! Sizchi?`,
    identity: () => `Men **UveysAI** — **ismutfagat** uchun yaratilgan AI. Ibroniy tilidan tashqari barcha tillarda gaplashaman.`,
    whatCanIDo: () => `• **Istalgan tilda suhbat va tarjima** (ibroniy tilidan tashqari)\n• **Bilim, hisob-kitob va rasmlar**`,
    thanks: () => `Arzimaydi!`,
    goodbye: () => `Xayr! Istalgan vaqt yozing.`,
    langSwitched: (l) => `Yaxshi! Endi **${l}** tilida javob beraman.`,
    notFound: (t) => `**"${t}"** haqida hozir aniq ma'lumot topilmadi.`,
    datePrefix: (f) => `Hozir: **${f}**`,
    translateBadge: (c) => `Tarjima → ${c.toUpperCase()}`,
  },
  kk: {
    badge: 'UveysAI',
    greeting: (n) => `Сәлем${n ? `, ${n}` : ''}! Қалай көмектесе аламын?`,
    howAreYou: () => `Жақсымын, рахмет! Өзің қалайсың?`,
    identity: () => `Мен **UveysAI** — **ismutfagat** платформасының жасанды интеллектісімін.`,
    whatCanIDo: () => `• **Кез келген тілде сөйлесу және аударма** (ивриттен басқа)`,
    thanks: () => `Оқасы жоқ!`,
    goodbye: () => `Сау бол!`,
    langSwitched: (l) => `Жақсы! Енді **${l}** тілінде сөйлесемін.`,
    notFound: (t) => `**"${t}"** туралы нақты ақпарат табылмады.`,
    datePrefix: (f) => `Қазір: **${f}**`,
    translateBadge: (c) => `Аударма → ${c.toUpperCase()}`,
  },
};

export function getNativePhraseSet(lang: string): PhraseSet | null {
  if (isBlockedLangCode(lang)) return null;
  return NATIVE_PHRASES[lang] || null;
}

export function getLanguageDisplayName(code: string): string {
  const meta = LANG_BY_CODE.get(code);
  return meta ? `${meta.nativeName}` : code.toUpperCase();
}

export function getLanguageLocale(code: string): string {
  const meta = LANG_BY_CODE.get(code);
  return meta ? meta.locale : 'en-US';
}

// ============================================================
// MULTILINGUAL QUICK-INTENT MATCHER (greetings, thanks, bye, etc.)
// ============================================================
export function matchMultilingualQuickIntent(
  rawText: string,
  lang: string
): 'greeting' | 'howAreYou' | 'identity' | 'whatCanIDo' | 'thanks' | 'goodbye' | 'date' | null {
  if (!rawText || lang === 'az' || isBlockedLangCode(lang)) return null;
  const f = foldBasic(rawText);
  const raw = rawText.toLowerCase().trim();

  if (
    /^(?:merhaba|selam|hello|hi|hey|good morning|good evening|привет|здравствуй|здравствуйте|привіт|добрий день|مرحبا|مرحباً|السلام عليكم|سلام|hallo|guten tag|guten morgen|bonjour|salut|bonsoir|hola|buenos dias|ciao|buongiorno|ola|bom dia|czesc|buna|hej|salom|сәлем|你好|您好|こんにちは|おはよう|안녕하세요|नमस्ते|გამარჯობა|halo)[\s!?.،。！]*$/i.test(
      raw
    ) ||
    /^(?:merhaba|selam|hello|hi|hey|good morning|good evening|hola|bonjour|hallo|ciao|ola|salom)[\s!?.]*$/i.test(f)
  ) {
    return 'greeting';
  }

  if (
    /(?:how are you|how's it going|what's up|nasilsin|nasıl gidiyor|как дела|как ты|як справи|كيف حالك|حالت چطور|چطوری|wie geht es|comment vas|comment ca va|como estas|come stai|tudo bem|你怎么样|你好吗|お元気|잘 지내|कैसे हो|როგორ ხარ|qalaysiz|қалайсың)/i.test(
      raw
    ) ||
    /(?:nasilsin|how are you|como estas|comment ca va|wie geht)/i.test(f)
  ) {
    return 'howAreYou';
  }

  if (
    /(?:who are you|what is your name|what's your name|your name|kimsin|adın ne|кто ты|как тебя зовут|хто ти|من أنت|ما اسمك|اسم تو چیه|کی هستی|wer bist du|wie heißt du|qui es-tu|tu t'appelles|quién eres|cómo te llamas|chi sei|come ti chiami|quem é você|你是谁|你叫什么|あなたは誰|名前は|누구세요|이름이|तुम कौन हो|ვინ ხარ|kimsiz|kimsen)/i.test(
      raw
    )
  ) {
    return 'identity';
  }

  if (
    /(?:what can you do|help me|ne yapabilirsin|yardım|что ты умеешь|помоги|ماذا تستطيع|ساعدني|چه کاری می توانی|was kannst du|hilfe|que peux-tu faire|aide-moi|qué puedes hacer|ayuda|你能做什么|何ができますか|무엇을 할 수 있)/i.test(
      raw
    )
  ) {
    return 'whatCanIDo';
  }

  if (
    /^(?:thank you|thanks|thx|teşekkür|teşekkürler|tesekkurler|sağ ol|eyvallah|спасибо|благодарю|дякую|شكراً|شكرا|ممنون|مرسی|danke|vielen dank|merci|gracias|grazie|obrigado|obrigada|dziękuję|mulțumesc|tack|rahmat|рахмет|谢谢|ありがとう|감사합니다|고마워|धन्यवाद|მადლობა)[\s!?.।。！]*$/i.test(
      raw
    )
  ) {
    return 'thanks';
  }

  if (
    /^(?:bye|goodbye|see you|good night|hoşçakal|görüşürüz|пока|до свидания|бувай|مع السلامة|وداعاً|خداحافظ|tschüss|auf wiedersehen|au revoir|à bientôt|adiós|hasta luego|arrivederci|tchau|再见|さようなら|안녕히 가세요|अलविदा|ნახვამდის|xayr|сау бол)[\s!?.。！]*$/i.test(
      raw
    )
  ) {
    return 'goodbye';
  }

  if (
    /(?:what time|current date|what day is it|saat kaç|bugün günlerden|который час|какое сегодня число|كم الساعة|ما التاريخ|ساعت چنده|wie spät|quelle heure|qué hora|che ora|几点|何時|몇 시)/i.test(
      raw
    )
  ) {
    return 'date';
  }

  return null;
}
