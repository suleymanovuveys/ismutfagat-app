export interface WorldCountry {
  code: string; // ISO-2 lowercase
  nameAz: string;
  nameEn: string;
  flag: string;
  center: [number, number]; // [lng, lat]
  zoom: number;
  pitch: number;
  bounds?: [[number, number], [number, number]]; // [[west, south], [east, north]]
  featured?: boolean;
  aliases: string[];
}

export const WORLD_COUNTRIES: WorldCountry[] = [
  {
    code: 'az',
    nameAz: 'Azərbaycan',
    nameEn: 'Azerbaijan',
    flag: '🇦🇿',
    center: [47.57, 40.25],
    zoom: 6.4,
    pitch: 28,
    bounds: [[44.65, 38.30], [50.65, 42.00]],
    featured: true,
    aliases: ['azərbaycan', 'azerbaycan', 'azerbaijan', 'азербайджан', 'bakı', 'baki', 'baku', 'gəncə', 'ganja', 'sumqayıt', 'naxçıvan', 'nakhchivan', 'az'],
  },
  {
    code: 'tr',
    nameAz: 'Türkiyə',
    nameEn: 'Turkey',
    flag: '🇹🇷',
    center: [35.24, 38.96],
    zoom: 5.5,
    pitch: 28,
    bounds: [[25.6, 35.8], [44.8, 42.1]],
    featured: true,
    aliases: ['türkiyə', 'turkiye', 'türkiye', 'turkey', 'турция', 'istanbul', 'ankara', 'tr'],
  },
  {
    code: 'de',
    nameAz: 'Almaniya',
    nameEn: 'Germany',
    flag: '🇩🇪',
    center: [10.45, 51.16],
    zoom: 5.4,
    pitch: 28,
    bounds: [[5.86, 47.27], [15.04, 55.06]],
    featured: true,
    aliases: ['almaniya', 'germany', 'deutschland', 'германия', 'berlin', 'münchen', 'de'],
  },
  {
    code: 'cn',
    nameAz: 'Çin',
    nameEn: 'China',
    flag: '🇨🇳',
    center: [104.19, 35.86],
    zoom: 3.9,
    pitch: 24,
    bounds: [[73.5, 18.1], [135.1, 53.6]],
    featured: true,
    aliases: ['çin', 'cin', 'china', 'китай', 'beijing', 'shanghai', 'pekin', 'cn'],
  },
  {
    code: 'kr',
    nameAz: 'Cənubi Koreya',
    nameEn: 'South Korea',
    flag: '🇰🇷',
    center: [127.76, 35.91],
    zoom: 6.4,
    pitch: 32,
    bounds: [[125.9, 33.1], [129.6, 38.6]],
    featured: true,
    aliases: ['cənubi koreya', 'cenubi koreya', 'koreya', 'south korea', 'korea', 'южная корея', 'seoul', 'seul', 'kr'],
  },
  {
    code: 'jp',
    nameAz: 'Yaponiya',
    nameEn: 'Japan',
    flag: '🇯🇵',
    center: [138.25, 36.20],
    zoom: 5.1,
    pitch: 30,
    bounds: [[128.0, 30.2], [145.9, 45.6]],
    featured: true,
    aliases: ['yaponiya', 'japan', 'япония', 'tokyo', 'osaka', 'kyoto', 'jp'],
  },
  {
    code: 'ge',
    nameAz: 'Gürcüstan',
    nameEn: 'Georgia',
    flag: '🇬🇪',
    center: [43.35, 42.32],
    zoom: 6.7,
    pitch: 30,
    bounds: [[40.0, 41.0], [46.7, 43.6]],
    aliases: ['gürcüstan', 'gurcustan', 'georgia', 'грузия', 'tbilisi', 'batumi', 'ge'],
  },
  {
    code: 'ru',
    nameAz: 'Rusiya',
    nameEn: 'Russia',
    flag: '🇷🇺',
    center: [37.62, 55.75],
    zoom: 3.4,
    pitch: 20,
    aliases: ['rusiya', 'russia', 'россия', 'moskva', 'moscow', 'ru'],
  },
  {
    code: 'us',
    nameAz: 'ABŞ',
    nameEn: 'United States',
    flag: '🇺🇸',
    center: [-98.58, 39.83],
    zoom: 3.7,
    pitch: 24,
    aliases: ['abş', 'abs', 'usa', 'united states', 'america', 'amerika', 'сша', 'us'],
  },
  {
    code: 'gb',
    nameAz: 'Böyük Britaniya',
    nameEn: 'United Kingdom',
    flag: '🇬🇧',
    center: [-2.0, 54.0],
    zoom: 5.2,
    pitch: 28,
    aliases: ['böyük britaniya', 'ingiltərə', 'uk', 'united kingdom', 'britain', 'london', 'gb'],
  },
  {
    code: 'fr',
    nameAz: 'Fransa',
    nameEn: 'France',
    flag: '🇫🇷',
    center: [2.21, 46.23],
    zoom: 5.3,
    pitch: 28,
    aliases: ['fransa', 'france', 'франция', 'paris', 'fr'],
  },
  {
    code: 'it',
    nameAz: 'İtaliya',
    nameEn: 'Italy',
    flag: '🇮🇹',
    center: [12.57, 41.87],
    zoom: 5.4,
    pitch: 28,
    aliases: ['italiya', 'italy', 'италия', 'roma', 'rome', 'milan', 'it'],
  },
  {
    code: 'es',
    nameAz: 'İspaniya',
    nameEn: 'Spain',
    flag: '🇪🇸',
    center: [-3.75, 40.46],
    zoom: 5.4,
    pitch: 26,
    aliases: ['ispaniya', 'spain', 'испания', 'madrid', 'barcelona', 'es'],
  },
  {
    code: 'nl',
    nameAz: 'Niderland',
    nameEn: 'Netherlands',
    flag: '🇳🇱',
    center: [5.29, 52.13],
    zoom: 6.7,
    pitch: 28,
    aliases: ['niderland', 'hollandiya', 'netherlands', 'holland', 'amsterdam', 'nl'],
  },
  {
    code: 'ch',
    nameAz: 'İsveçrə',
    nameEn: 'Switzerland',
    flag: '🇨🇭',
    center: [8.23, 46.82],
    zoom: 7.0,
    pitch: 42,
    aliases: ['isveçrə', 'isvecre', 'switzerland', 'zurich', 'geneva', 'ch'],
  },
  {
    code: 'at',
    nameAz: 'Avstriya',
    nameEn: 'Austria',
    flag: '🇦🇹',
    center: [14.55, 47.52],
    zoom: 6.4,
    pitch: 36,
    aliases: ['avstriya', 'austria', 'vienna', 'vyana', 'at'],
  },
  {
    code: 'be',
    nameAz: 'Belçika',
    nameEn: 'Belgium',
    flag: '🇧🇪',
    center: [4.47, 50.50],
    zoom: 7.1,
    pitch: 28,
    aliases: ['belçika', 'belcika', 'belgium', 'brussels', 'be'],
  },
  {
    code: 'se',
    nameAz: 'İsveç',
    nameEn: 'Sweden',
    flag: '🇸🇪',
    center: [18.64, 60.13],
    zoom: 4.5,
    pitch: 24,
    aliases: ['isveç', 'isvec', 'sweden', 'stockholm', 'se'],
  },
  {
    code: 'no',
    nameAz: 'Norveç',
    nameEn: 'Norway',
    flag: '🇳🇴',
    center: [8.47, 60.47],
    zoom: 4.8,
    pitch: 34,
    aliases: ['norveç', 'norvec', 'norway', 'oslo', 'no'],
  },
  {
    code: 'fi',
    nameAz: 'Finlandiya',
    nameEn: 'Finland',
    flag: '🇫🇮',
    center: [25.75, 61.92],
    zoom: 4.8,
    pitch: 22,
    aliases: ['finlandiya', 'finland', 'helsinki', 'fi'],
  },
  {
    code: 'pl',
    nameAz: 'Polşa',
    nameEn: 'Poland',
    flag: '🇵🇱',
    center: [19.15, 51.92],
    zoom: 5.5,
    pitch: 24,
    aliases: ['polşa', 'polsa', 'poland', 'warsaw', 'varşava', 'pl'],
  },
  {
    code: 'pt',
    nameAz: 'Portuqaliya',
    nameEn: 'Portugal',
    flag: '🇵🇹',
    center: [-8.22, 39.40],
    zoom: 6.0,
    pitch: 28,
    aliases: ['portuqaliya', 'portugal', 'lisbon', 'pt'],
  },
  {
    code: 'gr',
    nameAz: 'Yunanıstan',
    nameEn: 'Greece',
    flag: '🇬🇷',
    center: [21.82, 39.07],
    zoom: 6.0,
    pitch: 30,
    aliases: ['yunanıstan', 'yunanistan', 'greece', 'athens', 'afina', 'gr'],
  },
  {
    code: 'kz',
    nameAz: 'Qazaxıstan',
    nameEn: 'Kazakhstan',
    flag: '🇰🇿',
    center: [66.92, 48.02],
    zoom: 4.3,
    pitch: 20,
    aliases: ['qazaxıstan', 'qazaxistan', 'kazakhstan', 'astana', 'almaty', 'kz'],
  },
  {
    code: 'uz',
    nameAz: 'Özbəkistan',
    nameEn: 'Uzbekistan',
    flag: '🇺🇿',
    center: [64.59, 41.38],
    zoom: 5.3,
    pitch: 24,
    aliases: ['özbəkistan', 'ozbekistan', 'uzbekistan', 'tashkent', 'daşkent', 'uz'],
  },
  {
    code: 'kg',
    nameAz: 'Qırğızıstan',
    nameEn: 'Kyrgyzstan',
    flag: '🇰🇬',
    center: [74.77, 41.20],
    zoom: 6.1,
    pitch: 36,
    aliases: ['qırğızıstan', 'qirgizistan', 'kyrgyzstan', 'bishkek', 'kg'],
  },
  {
    code: 'tm',
    nameAz: 'Türkmənistan',
    nameEn: 'Turkmenistan',
    flag: '🇹🇲',
    center: [59.56, 38.97],
    zoom: 5.5,
    pitch: 22,
    aliases: ['türkmənistan', 'turkmenistan', 'ashgabat', 'aşqabad', 'tm'],
  },
  {
    code: 'ir',
    nameAz: 'İran',
    nameEn: 'Iran',
    flag: '🇮🇷',
    center: [53.69, 32.43],
    zoom: 4.9,
    pitch: 26,
    aliases: ['iran', 'təbriz', 'tebriz', 'tehran', 'ir'],
  },
  {
    code: 'ae',
    nameAz: 'BƏƏ',
    nameEn: 'United Arab Emirates',
    flag: '🇦🇪',
    center: [53.85, 23.42],
    zoom: 6.6,
    pitch: 36,
    aliases: ['bəə', 'bee', 'uae', 'dubai', 'dubay', 'abu dhabi', 'ae'],
  },
  {
    code: 'sa',
    nameAz: 'Səudiyyə Ərəbistanı',
    nameEn: 'Saudi Arabia',
    flag: '🇸🇦',
    center: [45.08, 23.89],
    zoom: 4.8,
    pitch: 22,
    aliases: ['səudiyyə ərəbistanı', 'saudi arabia', 'riyadh', 'makkah', 'məkkə', 'sa'],
  },
  {
    code: 'eg',
    nameAz: 'Misir',
    nameEn: 'Egypt',
    flag: '🇪🇬',
    center: [30.80, 26.82],
    zoom: 5.3,
    pitch: 24,
    aliases: ['misir', 'egypt', 'cairo', 'qahirə', 'eg'],
  },
  {
    code: 'ca',
    nameAz: 'Kanada',
    nameEn: 'Canada',
    flag: '🇨🇦',
    center: [-106.35, 56.13],
    zoom: 3.4,
    pitch: 20,
    aliases: ['kanada', 'canada', 'toronto', 'vancouver', 'ca'],
  },
  {
    code: 'br',
    nameAz: 'Braziliya',
    nameEn: 'Brazil',
    flag: '🇧🇷',
    center: [-51.93, -14.24],
    zoom: 3.8,
    pitch: 22,
    aliases: ['braziliya', 'brazil', 'rio', 'sao paulo', 'br'],
  },
  {
    code: 'ar',
    nameAz: 'Argentina',
    nameEn: 'Argentina',
    flag: '🇦🇷',
    center: [-63.62, -38.42],
    zoom: 4.1,
    pitch: 24,
    aliases: ['argentina', 'buenos aires', 'ar'],
  },
  {
    code: 'au',
    nameAz: 'Avstraliya',
    nameEn: 'Australia',
    flag: '🇦🇺',
    center: [133.78, -25.27],
    zoom: 3.9,
    pitch: 20,
    aliases: ['avstraliya', 'australia', 'sydney', 'melbourne', 'au'],
  },
  {
    code: 'in',
    nameAz: 'Hindistan',
    nameEn: 'India',
    flag: '🇮🇳',
    center: [78.96, 20.59],
    zoom: 4.4,
    pitch: 22,
    aliases: ['hindistan', 'india', 'delhi', 'mumbai', 'in'],
  },
  {
    code: 'pk',
    nameAz: 'Pakistan',
    nameEn: 'Pakistan',
    flag: '🇵🇰',
    center: [69.35, 30.38],
    zoom: 4.9,
    pitch: 26,
    aliases: ['pakistan', 'islamabad', 'lahore', 'karachi', 'pk'],
  },
  {
    code: 'id',
    nameAz: 'İndoneziya',
    nameEn: 'Indonesia',
    flag: '🇮🇩',
    center: [113.92, -0.79],
    zoom: 4.3,
    pitch: 22,
    aliases: ['indoneziya', 'indonesia', 'jakarta', 'bali', 'id'],
  },
  {
    code: 'my',
    nameAz: 'Malayziya',
    nameEn: 'Malaysia',
    flag: '🇲🇾',
    center: [101.98, 4.21],
    zoom: 5.8,
    pitch: 28,
    aliases: ['malayziya', 'malaysia', 'kuala lumpur', 'my'],
  },
  {
    code: 'sg',
    nameAz: 'Sinqapur',
    nameEn: 'Singapore',
    flag: '🇸🇬',
    center: [103.82, 1.35],
    zoom: 10.8,
    pitch: 46,
    aliases: ['sinqapur', 'singapore', 'sg'],
  },
  {
    code: 'th',
    nameAz: 'Tayland',
    nameEn: 'Thailand',
    flag: '🇹🇭',
    center: [100.99, 15.87],
    zoom: 5.2,
    pitch: 24,
    aliases: ['tayland', 'thailand', 'bangkok', 'th'],
  },
  {
    code: 'vn',
    nameAz: 'Vyetnam',
    nameEn: 'Vietnam',
    flag: '🇻🇳',
    center: [108.28, 14.06],
    zoom: 5.1,
    pitch: 24,
    aliases: ['vyetnam', 'vietnam', 'hanoi', 'vn'],
  },
  {
    code: 'mx',
    nameAz: 'Meksika',
    nameEn: 'Mexico',
    flag: '🇲🇽',
    center: [-102.55, 23.63],
    zoom: 4.6,
    pitch: 24,
    aliases: ['meksika', 'mexico', 'mx'],
  },
  {
    code: 'za',
    nameAz: 'Cənubi Afrika',
    nameEn: 'South Africa',
    flag: '🇿🇦',
    center: [22.94, -30.56],
    zoom: 4.9,
    pitch: 26,
    aliases: ['cənubi afrika', 'south africa', 'cape town', 'za'],
  },
  {
    code: 'ma',
    nameAz: 'Mərakeş',
    nameEn: 'Morocco',
    flag: '🇲🇦',
    center: [-7.09, 31.79],
    zoom: 5.4,
    pitch: 26,
    aliases: ['mərakeş', 'merakes', 'morocco', 'casablanca', 'ma'],
  },
  {
    code: 'qa',
    nameAz: 'Qətər',
    nameEn: 'Qatar',
    flag: '🇶🇦',
    center: [51.18, 25.35],
    zoom: 8.1,
    pitch: 36,
    aliases: ['qətər', 'qeter', 'qatar', 'doha', 'qa'],
  },
  {
    code: 'kw',
    nameAz: 'Küveyt',
    nameEn: 'Kuwait',
    flag: '🇰🇼',
    center: [47.48, 29.31],
    zoom: 8.0,
    pitch: 30,
    aliases: ['küveyt', 'kuveyt', 'kuwait', 'kw'],
  },
  {
    code: 'cz',
    nameAz: 'Çexiya',
    nameEn: 'Czechia',
    flag: '🇨🇿',
    center: [15.47, 49.82],
    zoom: 6.4,
    pitch: 28,
    aliases: ['çexiya', 'cexiya', 'czechia', 'czech', 'prague', 'praqa', 'cz'],
  },
  {
    code: 'hu',
    nameAz: 'Macarıstan',
    nameEn: 'Hungary',
    flag: '🇭🇺',
    center: [19.50, 47.16],
    zoom: 6.4,
    pitch: 28,
    aliases: ['macarıstan', 'macaristan', 'hungary', 'budapest', 'hu'],
  },
  {
    code: 'ro',
    nameAz: 'Rumıniya',
    nameEn: 'Romania',
    flag: '🇷🇴',
    center: [24.97, 45.94],
    zoom: 5.8,
    pitch: 26,
    aliases: ['rumıniya', 'ruminia', 'romania', 'bucharest', 'ro'],
  },
  {
    code: 'bg',
    nameAz: 'Bolqarıstan',
    nameEn: 'Bulgaria',
    flag: '🇧🇬',
    center: [25.49, 42.73],
    zoom: 6.2,
    pitch: 28,
    aliases: ['bolqarıstan', 'bulgaria', 'sofia', 'bg'],
  },
  {
    code: 'nz',
    nameAz: 'Yeni Zelandiya',
    nameEn: 'New Zealand',
    flag: '🇳🇿',
    center: [174.89, -40.90],
    zoom: 5.2,
    pitch: 34,
    aliases: ['yeni zelandiya', 'new zealand', 'auckland', 'nz'],
  },
];

function normalizeKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/ə/g, 'e')
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ş/g, 's')
    .replace(/ç/g, 'c')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findWorldCountry(raw?: string | null): WorldCountry | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const norm = normalizeKey(trimmed);
  if (!norm) return null;

  for (const c of WORLD_COUNTRIES) {
    if (c.code === norm) return c;
    if (normalizeKey(c.nameAz) === norm || normalizeKey(c.nameEn) === norm) return c;
    if (c.aliases.some((a) => normalizeKey(a) === norm)) return c;
  }

  for (const c of WORLD_COUNTRIES) {
    if (
      norm.includes(normalizeKey(c.nameAz)) ||
      norm.includes(normalizeKey(c.nameEn)) ||
      c.aliases.some((a) => a.length >= 3 && norm.includes(normalizeKey(a)))
    ) {
      return c;
    }
  }
  return null;
}

export function getCountryFlag(raw?: string | null): string {
  const match = findWorldCountry(raw);
  return match ? match.flag : '';
}

export function getCountryDisplayName(raw?: string | null): string {
  const match = findWorldCountry(raw);
  if (match) return match.nameAz;
  return (raw || '').trim();
}

const TIMEZONE_TO_COUNTRY_CODE: Record<string, string> = {
  'Asia/Baku': 'az',
  'Europe/Istanbul': 'tr',
  'Asia/Istanbul': 'tr',
  'Europe/Berlin': 'de',
  'Europe/Busingen': 'de',
  'Asia/Shanghai': 'cn',
  'Asia/Urumqi': 'cn',
  'Asia/Chongqing': 'cn',
  'Asia/Harbin': 'cn',
  'Asia/Seoul': 'kr',
  'Asia/Tokyo': 'jp',
  'Asia/Tbilisi': 'ge',
  'Europe/Moscow': 'ru',
  'Europe/Samara': 'ru',
  'Asia/Yekaterinburg': 'ru',
  'Asia/Novosibirsk': 'ru',
  'Asia/Krasnoyarsk': 'ru',
  'Asia/Irkutsk': 'ru',
  'Asia/Vladivostok': 'ru',
  'Europe/London': 'gb',
  'Europe/Paris': 'fr',
  'Europe/Rome': 'it',
  'Europe/Madrid': 'es',
  'Europe/Amsterdam': 'nl',
  'Europe/Zurich': 'ch',
  'Europe/Vienna': 'at',
  'Europe/Brussels': 'be',
  'Europe/Stockholm': 'se',
  'Europe/Oslo': 'no',
  'Europe/Helsinki': 'fi',
  'Europe/Warsaw': 'pl',
  'Europe/Lisbon': 'pt',
  'Europe/Athens': 'gr',
  'Europe/Prague': 'cz',
  'Europe/Budapest': 'hu',
  'Europe/Bucharest': 'ro',
  'Europe/Sofia': 'bg',
  'Asia/Almaty': 'kz',
  'Asia/Aqtobe': 'kz',
  'Asia/Aqtau': 'kz',
  'Asia/Atyrau': 'kz',
  'Asia/Tashkent': 'uz',
  'Asia/Samarkand': 'uz',
  'Asia/Bishkek': 'kg',
  'Asia/Ashgabat': 'tm',
  'Asia/Tehran': 'ir',
  'Asia/Dubai': 'ae',
  'Asia/Riyadh': 'sa',
  'Africa/Cairo': 'eg',
  'America/New_York': 'us',
  'America/Chicago': 'us',
  'America/Denver': 'us',
  'America/Los_Angeles': 'us',
  'America/Anchorage': 'us',
  'Pacific/Honolulu': 'us',
  'America/Toronto': 'ca',
  'America/Vancouver': 'ca',
  'America/Montreal': 'ca',
  'America/Sao_Paulo': 'br',
  'America/Argentina/Buenos_Aires': 'ar',
  'Australia/Sydney': 'au',
  'Australia/Melbourne': 'au',
  'Australia/Perth': 'au',
  'Pacific/Auckland': 'nz',
  'Asia/Kolkata': 'in',
  'Asia/Calcutta': 'in',
  'Asia/Karachi': 'pk',
  'Asia/Jakarta': 'id',
  'Asia/Kuala_Lumpur': 'my',
  'Asia/Singapore': 'sg',
  'Asia/Bangkok': 'th',
  'Asia/Ho_Chi_Minh': 'vn',
  'America/Mexico_City': 'mx',
  'Africa/Johannesburg': 'za',
  'Africa/Casablanca': 'ma',
  'Asia/Qatar': 'qa',
  'Asia/Kuwait': 'kw',
};

const LANG_PREFIX_TO_COUNTRY_CODE: Record<string, string> = {
  az: 'az',
  tr: 'tr',
  de: 'de',
  zh: 'cn',
  ko: 'kr',
  ja: 'jp',
  ka: 'ge',
  ru: 'ru',
  fr: 'fr',
  it: 'it',
  es: 'es',
  nl: 'nl',
  sv: 'se',
  nb: 'no',
  nn: 'no',
  no: 'no',
  fi: 'fi',
  pl: 'pl',
  pt: 'pt',
  el: 'gr',
  cs: 'cz',
  hu: 'hu',
  ro: 'ro',
  bg: 'bg',
  kk: 'kz',
  uz: 'uz',
  ky: 'kg',
  tk: 'tm',
  fa: 'ir',
  id: 'id',
  ms: 'my',
  th: 'th',
  vi: 'vn',
};

/**
 * Automatically detects the user's likely country from browser timezone & locale.
 * Never returns an unsupported or blank value.
 */
export function detectLocalCountry(): WorldCountry {
  if (typeof window !== 'undefined') {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const tzCode = tz ? TIMEZONE_TO_COUNTRY_CODE[tz] : undefined;
      if (tzCode) {
        const hit = WORLD_COUNTRIES.find((c) => c.code === tzCode);
        if (hit) return hit;
      }
    } catch {
      // ignore Intl errors
    }

    try {
      const langs = Array.isArray(navigator.languages) && navigator.languages.length > 0
        ? navigator.languages
        : [navigator.language];
      for (const raw of langs) {
        if (!raw) continue;
        const parts = raw.toLowerCase().split(/[-_]/);
        if (parts.length >= 2) {
          const regionHit = WORLD_COUNTRIES.find((c) => c.code === parts[1]);
          if (regionHit) return regionHit;
        }
        const prefixCode = LANG_PREFIX_TO_COUNTRY_CODE[parts[0]];
        if (prefixCode) {
          const hit = WORLD_COUNTRIES.find((c) => c.code === prefixCode);
          if (hit) return hit;
        }
      }
    } catch {
      // ignore navigator errors
    }
  }
  return WORLD_COUNTRIES[0];
}
