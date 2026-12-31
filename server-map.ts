import type { Request, Response } from 'express';

const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org';
const OSRM_BASE = 'https://router.project-osrm.org';
const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
const USER_AGENT = 'IsmutfagatMap/1.0 (+https://ismutfagat.app)';

const mapBuckets = new Map<string, { count: number; resetAt: number }>();
const searchCache = new Map<string, { data: unknown; expiresAt: number }>();
const reverseCache = new Map<string, { data: unknown; expiresAt: number }>();
const nearbyCache = new Map<string, { data: unknown; expiresAt: number }>();
const weatherCache = new Map<string, { data: unknown; expiresAt: number }>();
const radar30dCache = new Map<string, { data: unknown; expiresAt: number }>();
let radarCache: { data: { tileUrl: string; updatedAt: number } | null; expiresAt: number } | null = null;

const MAX_CACHE_ITEMS = 200;
const MAX_RADAR_CACHE_ITEMS = 60;
const CACHE_TTL_MS = 10 * 60_000;
const LIVE_CACHE_TTL_MS = 5 * 60_000;
const RADAR_30D_CACHE_TTL_MS = 15 * 60_000;

function checkMapRateLimit(req: Request, maxPerMin = 60): boolean {
  const ip = (req.ip || req.socket.remoteAddress || 'unknown').trim().slice(0, 80);
  const now = Date.now();
  const prev = mapBuckets.get(ip);
  if (!prev || now >= prev.resetAt) {
    mapBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (prev.count >= maxPerMin) return false;
  prev.count += 1;
  return true;
}

function setBoundedCache(cache: Map<string, { data: unknown; expiresAt: number }>, key: string, data: unknown) {
  if (cache.size >= MAX_CACHE_ITEMS) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
}

function parseCoord(raw: unknown, min: number, max: number): number | null {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 8000): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': USER_AGENT,
        'Accept-Language': 'az,tr,en',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export type NearbyCategory =
  | 'all'
  | 'food'
  | 'mosque'
  | 'pharmacy'
  | 'hospital'
  | 'market'
  | 'fuel'
  | 'atm'
  | 'transit'
  | 'park'
  | 'hotel';

const OVERPASS_CATEGORY_FILTERS: Record<NearbyCategory, string[]> = {
  all: [
    '["amenity"~"restaurant|cafe|pharmacy|hospital|place_of_worship|fuel|bank"]',
    '["shop"="supermarket"]',
    '["railway"="station"]',
    '["leisure"="park"]',
  ],
  food: ['["amenity"~"restaurant|cafe|fast_food"]'],
  mosque: ['["amenity"="place_of_worship"]["religion"="muslim"]'],
  pharmacy: ['["amenity"="pharmacy"]'],
  hospital: ['["amenity"~"hospital|clinic|doctors"]'],
  market: ['["shop"~"supermarket|convenience|mall"]'],
  fuel: ['["amenity"="fuel"]'],
  atm: ['["amenity"~"bank|atm"]'],
  transit: ['["railway"~"station|subway_entrance"]', '["highway"="bus_stop"]'],
  park: ['["leisure"="park"]'],
  hotel: ['["tourism"~"hotel|hostel|guest_house"]'],
};

function labelCategoryFromTags(tags: Record<string, string>): { category: string; categoryLabel: string } {
  if (tags.amenity === 'place_of_worship' && tags.religion === 'muslim') {
    return { category: 'mosque', categoryLabel: 'Məscid' };
  }
  if (tags.amenity === 'restaurant') return { category: 'food', categoryLabel: 'Restoran' };
  if (tags.amenity === 'cafe') return { category: 'food', categoryLabel: 'Kafe' };
  if (tags.amenity === 'fast_food') return { category: 'food', categoryLabel: 'Fast food' };
  if (tags.amenity === 'pharmacy') return { category: 'pharmacy', categoryLabel: 'Aptek' };
  if (tags.amenity === 'hospital' || tags.amenity === 'clinic' || tags.amenity === 'doctors') {
    return { category: 'hospital', categoryLabel: 'Xəstəxana' };
  }
  if (tags.shop === 'supermarket' || tags.shop === 'convenience' || tags.shop === 'mall') {
    return { category: 'market', categoryLabel: 'Market' };
  }
  if (tags.amenity === 'fuel') return { category: 'fuel', categoryLabel: 'YDM' };
  if (tags.amenity === 'bank' || tags.amenity === 'atm') return { category: 'atm', categoryLabel: 'Bank / ATM' };
  if (tags.railway === 'station' || tags.railway === 'subway_entrance') {
    return { category: 'transit', categoryLabel: 'Metro' };
  }
  if (tags.highway === 'bus_stop') return { category: 'transit', categoryLabel: 'Dayanacaq' };
  if (tags.leisure === 'park') return { category: 'park', categoryLabel: 'Park' };
  if (tags.tourism === 'hotel' || tags.tourism === 'hostel' || tags.tourism === 'guest_house') {
    return { category: 'hotel', categoryLabel: 'Otel' };
  }
  return { category: 'other', categoryLabel: 'Məkan' };
}

function translateManeuver(type?: string, modifier?: string, name?: string): string {
  const street = name ? ` — ${name}` : '';
  const dir = (() => {
    switch (modifier) {
      case 'left':
      case 'slight left':
        return 'sola';
      case 'sharp left':
        return 'kəskin sola';
      case 'right':
      case 'slight right':
        return 'sağa';
      case 'sharp right':
        return 'kəskin sağa';
      case 'uturn':
        return 'geri';
      default:
        return 'düz';
    }
  })();

  switch (type) {
    case 'depart':
      return `Hərəkətə başlayın${street}`;
    case 'arrive':
      return `Təyinat nöqtəsinə çatdınız`;
    case 'turn':
      return `${dir[0].toUpperCase()}${dir.slice(1)} dönün${street}`;
    case 'roundabout':
    case 'rotary':
      return `Dairədən keçib ${dir} istiqamətdə davam edin${street}`;
    case 'merge':
      return `Yola qoşulun${street}`;
    case 'fork':
      return `Ayrıcda ${dir} qalın${street}`;
    case 'end of road':
      return `Yolun sonunda ${dir} dönün${street}`;
    case 'continue':
    default:
      return `${dir === 'düz' ? 'Düz davam edin' : `${dir[0].toUpperCase()}${dir.slice(1)} davam edin`}${street}`;
  }
}

export async function handleMapSearch(req: Request, res: Response): Promise<void> {
  if (!checkMapRateLimit(req, 45)) {
    res.status(429).json({ ok: false, message: 'Axtarış limiti müvəqqəti doldu. Bir az gözləyin.' });
    return;
  }

  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q.length < 2 || q.length > 140) {
    res.status(400).json({ ok: false, message: 'Axtarış üçün ən azı 2 hərf yazın.' });
    return;
  }

  const rawCountry = typeof req.query.country === 'string' ? req.query.country.trim().toLowerCase() : '';
  const countryCode = /^[a-z]{2}$/.test(rawCountry) ? rawCountry : '';

  const cacheKey = `${countryCode}:${q.toLowerCase()}`;
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    res.json({ ok: true, results: cached.data });
    return;
  }

  try {
    const ccParam = countryCode ? `&countrycodes=${countryCode}` : '';
    const url = `${NOMINATIM_BASE}/search?format=jsonv2&addressdetails=1&limit=8&accept-language=az,tr,en${ccParam}&q=${encodeURIComponent(q)}`;
    const upstream = await fetchJsonWithTimeout(url);
    if (!upstream.ok) {
      res.status(502).json({ ok: false, message: 'Xəritə axtarış xidməti hazırda cavab vermir.' });
      return;
    }

    const rawList = (await upstream.json()) as Array<{
      place_id?: number;
      name?: string;
      display_name?: string;
      lat?: string;
      lon?: string;
      type?: string;
      class?: string;
    }>;

    const results = (Array.isArray(rawList) ? rawList : [])
      .map((item) => {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
        return {
          id: String(item.place_id ?? `${lat}_${lng}`),
          name: (item.name || item.display_name?.split(',')[0] || q).trim(),
          displayName: String(item.display_name || '').trim(),
          lat,
          lng,
          type: String(item.type || item.class || 'place'),
        };
      })
      .filter(Boolean);

    setBoundedCache(searchCache, cacheKey, results);
    res.json({ ok: true, results });
  } catch {
    res.status(502).json({ ok: false, message: 'Şəbəkə xətası: axtarış tamamlanmadı.' });
  }
}

export async function handleMapReverse(req: Request, res: Response): Promise<void> {
  if (!checkMapRateLimit(req, 55)) {
    res.status(429).json({ ok: false, message: 'Ünvan yoxlama limiti müvəqqəti doldu.' });
    return;
  }

  const lat = parseCoord(req.query.lat, -90, 90);
  const lng = parseCoord(req.query.lng, -180, 180);
  if (lat === null || lng === null) {
    res.status(400).json({ ok: false, message: 'Koordinatlar düzgün deyil.' });
    return;
  }

  const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  const cached = reverseCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    res.json({ ok: true, place: cached.data });
    return;
  }

  try {
    const url = `${NOMINATIM_BASE}/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=az,tr,en&lat=${lat}&lon=${lng}`;
    const upstream = await fetchJsonWithTimeout(url);
    if (!upstream.ok) {
      res.status(502).json({ ok: false, message: 'Ünvan məlumatı alına bilmədi.' });
      return;
    }

    const data = (await upstream.json()) as {
      name?: string;
      display_name?: string;
      address?: {
        road?: string;
        suburb?: string;
        city?: string;
        town?: string;
        village?: string;
        state?: string;
        country?: string;
      };
    };

    const addr = data.address || {};
    const shortTitle =
      data.name ||
      addr.road ||
      addr.suburb ||
      addr.city ||
      addr.town ||
      addr.village ||
      addr.state ||
      `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

    const place = {
      name: String(shortTitle).trim(),
      displayName: String(data.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`).trim(),
      lat,
      lng,
    };

    setBoundedCache(reverseCache, cacheKey, place);
    res.json({ ok: true, place });
  } catch {
    res.status(502).json({ ok: false, message: 'Ünvan xidməti əlçatan deyil.' });
  }
}

export async function handleMapNearby(req: Request, res: Response): Promise<void> {
  if (!checkMapRateLimit(req, 45)) {
    res.status(429).json({ ok: false, message: 'Yaxınlıq axtarışı limiti doldu. Bir az gözləyin.' });
    return;
  }

  const lat = parseCoord(req.query.lat, -90, 90);
  const lng = parseCoord(req.query.lng, -180, 180);
  if (lat === null || lng === null) {
    res.status(400).json({ ok: false, message: 'Koordinatlar düzgün deyil.' });
    return;
  }

  const rawCat = String(req.query.category || 'all').toLowerCase() as NearbyCategory;
  const category: NearbyCategory = Object.prototype.hasOwnProperty.call(
    OVERPASS_CATEGORY_FILTERS,
    rawCat
  )
    ? rawCat
    : 'all';

  const rawRadius = Number(req.query.radius || 2200);
  const radius = Number.isFinite(rawRadius) ? Math.min(Math.max(Math.round(rawRadius), 500), 6000) : 2200;

  const cacheKey = `${category}:${lat.toFixed(3)},${lng.toFixed(3)}:${Math.round(radius / 250)}`;
  const cached = nearbyCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    res.json({ ok: true, places: cached.data });
    return;
  }

  const clauses = OVERPASS_CATEGORY_FILTERS[category]
    .map((f) => `node${f}(around:${radius},${lat},${lng});way${f}(around:${radius},${lat},${lng});`)
    .join('\n');

  const query = `[out:json][timeout:12];\n(\n${clauses}\n);\nout center 45;`;

  type OverpassElement = {
    type?: string;
    id?: number;
    lat?: number;
    lon?: number;
    center?: { lat?: number; lon?: number };
    tags?: Record<string, string>;
  };

  let elements: OverpassElement[] = [];
  let loaded = false;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 11_000);
    try {
      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'User-Agent': USER_AGENT,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      if (!upstream.ok) continue;
      const json = (await upstream.json()) as { elements?: OverpassElement[] };
      if (Array.isArray(json.elements)) {
        elements = json.elements;
        loaded = true;
        break;
      }
    } catch {
      // try next mirror
    } finally {
      clearTimeout(timer);
    }
  }

  if (!loaded) {
    res.status(502).json({ ok: false, message: 'Yaxınlıqdakı məkanlar yüklənmədi. Yenidən yoxlayın.' });
    return;
  }

  const seenNames = new Set<string>();
  const places = elements
    .map((el) => {
      const tags = el.tags || {};
      const pLat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
      const pLng = typeof el.lon === 'number' ? el.lon : el.center?.lon;
      if (typeof pLat !== 'number' || typeof pLng !== 'number') return null;
      const meta = labelCategoryFromTags(tags);
      const rawName = (tags['name:az'] || tags.name || tags['name:en'] || tags.brand || '').trim();
      const name = rawName || meta.categoryLabel;
      const dedupeKey = `${name.toLowerCase()}_${pLat.toFixed(4)}_${pLng.toFixed(4)}`;
      if (seenNames.has(dedupeKey)) return null;
      seenNames.add(dedupeKey);

      const addressParts = [tags['addr:street'], tags['addr:housenumber'], tags['addr:city']].filter(
        Boolean
      );
      return {
        id: `${el.type || 'n'}_${el.id || `${pLat}_${pLng}`}`,
        name,
        category: meta.category,
        categoryLabel: meta.categoryLabel,
        displayName: addressParts.length > 0 ? addressParts.join(', ') : meta.categoryLabel,
        openingHours: tags.opening_hours || '',
        phone: tags.phone || tags['contact:phone'] || '',
        website: tags.website || tags['contact:website'] || '',
        lat: pLat,
        lng: pLng,
        distanceMeters: haversineMeters(lat, lng, pLat, pLng),
      };
    })
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, 35);

  setBoundedCache(nearbyCache, cacheKey, places);
  res.json({ ok: true, places });
}

export async function handleMapRoute(req: Request, res: Response): Promise<void> {
  if (!checkMapRateLimit(req, 40)) {
    res.status(429).json({ ok: false, message: 'Marşrut limiti müvəqqəti doldu. Bir az gözləyin.' });
    return;
  }

  const fromLat = parseCoord(req.query.fromLat, -90, 90);
  const fromLng = parseCoord(req.query.fromLng, -180, 180);
  const toLat = parseCoord(req.query.toLat, -90, 90);
  const toLng = parseCoord(req.query.toLng, -180, 180);
  if (fromLat === null || fromLng === null || toLat === null || toLng === null) {
    res.status(400).json({ ok: false, message: 'Başlanğıc və ya bitiş koordinatları düzgün deyil.' });
    return;
  }

  const rawMode = String(req.query.mode || 'driving').toLowerCase();
  const profile =
    rawMode === 'foot' || rawMode === 'walking'
      ? 'foot'
      : rawMode === 'bike' || rawMode === 'cycling'
        ? 'bike'
        : 'driving';

  try {
    const coords = `${fromLng},${fromLat};${toLng},${toLat}`;
    const url = `${OSRM_BASE}/route/v1/${profile}/${coords}?overview=full&geometries=geojson&steps=true`;
    const upstream = await fetchJsonWithTimeout(url, 10_000);
    if (!upstream.ok) {
      res.status(502).json({ ok: false, message: 'Marşrut hesablana bilmədi.' });
      return;
    }

    const data = (await upstream.json()) as {
      code?: string;
      routes?: Array<{
        distance?: number;
        duration?: number;
        geometry?: { type?: string; coordinates?: Array<[number, number]> };
        legs?: Array<{
          steps?: Array<{
            distance?: number;
            duration?: number;
            name?: string;
            maneuver?: { type?: string; modifier?: string };
          }>;
        }>;
      }>;
    };

    const route = data.routes?.[0];
    const rawCoords = route?.geometry?.coordinates;
    if (data.code !== 'Ok' || !route || !Array.isArray(rawCoords) || rawCoords.length < 2) {
      res.status(404).json({ ok: false, message: 'Bu nöqtələr arasında yol tapılmadı.' });
      return;
    }

    const rawSteps = route.legs?.[0]?.steps || [];
    const steps = rawSteps
      .slice(0, 25)
      .map((st, idx) => ({
        id: `${idx}`,
        instruction: translateManeuver(st.maneuver?.type, st.maneuver?.modifier, st.name),
        distanceMeters: Math.round(Number(st.distance || 0)),
      }))
      .filter((s, idx, arr) => s.distanceMeters > 0 || idx === arr.length - 1);

    // Convert GeoJSON [lng, lat] to Leaflet [lat, lng]
    const points = rawCoords.map(([lng, lat]) => [lat, lng] as [number, number]);
    res.json({
      ok: true,
      mode: profile,
      distanceMeters: Math.round(Number(route.distance || 0)),
      durationSeconds: Math.round(Number(route.duration || 0)),
      points,
      steps,
    });
  } catch {
    res.status(502).json({ ok: false, message: 'Marşrut xidməti hazırda əlçatan deyil.' });
  }
}

function weatherCodeToAz(code: number): { label: string; kind: 'clear' | 'cloud' | 'fog' | 'rain' | 'snow' | 'storm' } {
  if (code === 0) return { label: 'Açıq səma', kind: 'clear' };
  if (code === 1 || code === 2) return { label: 'Az buludlu', kind: 'cloud' };
  if (code === 3) return { label: 'Buludlu', kind: 'cloud' };
  if (code === 45 || code === 48) return { label: 'Dumanlı', kind: 'fog' };
  if (code >= 51 && code <= 57) return { label: 'Çiskin', kind: 'rain' };
  if (code >= 61 && code <= 67) return { label: 'Yağışlı', kind: 'rain' };
  if (code >= 71 && code <= 77) return { label: 'Qarlı', kind: 'snow' };
  if (code >= 80 && code <= 82) return { label: 'Leysan', kind: 'rain' };
  if (code >= 85 && code <= 86) return { label: 'Güclü qar', kind: 'snow' };
  if (code >= 95) return { label: 'İldırımlı', kind: 'storm' };
  return { label: 'Dəyişkən', kind: 'cloud' };
}

export async function handleMapLive(req: Request, res: Response): Promise<void> {
  if (!checkMapRateLimit(req, 60)) {
    res.status(429).json({ ok: false, message: 'Canlı məlumat limiti müvəqqəti doldu.' });
    return;
  }

  const lat = parseCoord(req.query.lat, -90, 90);
  const lng = parseCoord(req.query.lng, -180, 180);
  if (lat === null || lng === null) {
    res.status(400).json({ ok: false, message: 'Koordinatlar düzgün deyil.' });
    return;
  }

  const now = Date.now();
  const weatherKey = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cachedWeather = weatherCache.get(weatherKey);

  const weatherPromise = (async () => {
    if (cachedWeather && cachedWeather.expiresAt > now) {
      return cachedWeather.data;
    }
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&timezone=auto`;
      const upstream = await fetchJsonWithTimeout(url, 6000);
      if (!upstream.ok) return null;
      const json = (await upstream.json()) as {
        elevation?: number;
        current?: {
          time?: string;
          temperature_2m?: number;
          relative_humidity_2m?: number;
          wind_speed_10m?: number;
          weather_code?: number;
        };
      };
      const cur = json.current;
      if (!cur || typeof cur.temperature_2m !== 'number') return null;
      const wmo = weatherCodeToAz(Number(cur.weather_code ?? 0));
      const payload = {
        tempC: Math.round(cur.temperature_2m * 10) / 10,
        humidity: typeof cur.relative_humidity_2m === 'number' ? Math.round(cur.relative_humidity_2m) : null,
        windKmh: typeof cur.wind_speed_10m === 'number' ? Math.round(cur.wind_speed_10m * 10) / 10 : null,
        elevationM: typeof json.elevation === 'number' ? Math.round(json.elevation) : null,
        condition: wmo.label,
        kind: wmo.kind,
        observedAt: cur.time || '',
      };
      if (weatherCache.size >= MAX_CACHE_ITEMS) {
        const oldest = weatherCache.keys().next().value;
        if (oldest !== undefined) weatherCache.delete(oldest);
      }
      weatherCache.set(weatherKey, { data: payload, expiresAt: now + LIVE_CACHE_TTL_MS });
      return payload;
    } catch {
      return null;
    }
  })();

  const radarPromise = (async () => {
    if (radarCache && radarCache.expiresAt > now) {
      return radarCache.data;
    }
    try {
      const upstream = await fetchJsonWithTimeout('https://api.rainviewer.com/public/weather-maps.json', 6000);
      if (!upstream.ok) return null;
      const json = (await upstream.json()) as {
        host?: string;
        radar?: { past?: Array<{ time?: number; path?: string }> };
      };
      const past = Array.isArray(json.radar?.past) ? json.radar!.past! : [];
      const latest = past[past.length - 1];
      if (!json.host || !latest?.path) return null;
      const data = {
        tileUrl: `${json.host}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`,
        updatedAt: typeof latest.time === 'number' ? latest.time * 1000 : now,
      };
      radarCache = { data, expiresAt: now + LIVE_CACHE_TTL_MS };
      return data;
    } catch {
      return null;
    }
  })();

  const [weather, radar] = await Promise.all([weatherPromise, radarPromise]);
  res.json({
    ok: true,
    weather,
    radar,
  });
}

const AZ_MONTHS_SHORT = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'İyn', 'İyl', 'Avq', 'Sen', 'Okt', 'Noy', 'Dek'];

function formatAzDateLabel(isoDate: string): string {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoDate;
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  const monthName = AZ_MONTHS_SHORT[monthIdx] || m[2];
  return `${day} ${monthName}`;
}

type RadarEventKind = 'rain' | 'snow' | 'lightning';
type RadarIntensity = 'light' | 'moderate' | 'heavy';

interface RadarPointPayload {
  lat: number;
  lng: number;
  kind: RadarEventKind;
  rainMm: number;
  snowCm: number;
  probPct: number | null;
  wmo: number;
  intensity: RadarIntensity;
}

interface RadarDayPayload {
  date: string;
  label: string;
  isToday: boolean;
  isPast: boolean;
  points: RadarPointPayload[];
  counts: { rain: number; snow: number; lightning: number };
}

interface OpenMeteoDailySeries {
  latitude?: number;
  longitude?: number;
  utc_offset_seconds?: number;
  daily?: {
    time?: string[];
    weather_code?: Array<number | null>;
    rain_sum?: Array<number | null>;
    snowfall_sum?: Array<number | null>;
    precipitation_probability_max?: Array<number | null>;
  };
}

const SNOW_WMO_CODES = new Set([71, 73, 75, 77, 85, 86]);
const RAIN_WMO_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82]);

function classifyRadarEvent(
  wmo: number,
  rainMm: number,
  snowCm: number
): { kind: RadarEventKind; intensity: RadarIntensity } | null {
  if (wmo >= 95) {
    return {
      kind: 'lightning',
      intensity: wmo >= 96 || rainMm >= 12 ? 'heavy' : 'moderate',
    };
  }
  if (snowCm >= 0.05 || SNOW_WMO_CODES.has(wmo)) {
    const intensity: RadarIntensity =
      snowCm >= 5 || wmo === 75 || wmo === 86
        ? 'heavy'
        : snowCm >= 1 || wmo === 73
        ? 'moderate'
        : 'light';
    return { kind: 'snow', intensity };
  }
  if (rainMm >= 0.1 || RAIN_WMO_CODES.has(wmo)) {
    const intensity: RadarIntensity =
      rainMm >= 10 || wmo === 65 || wmo === 82
        ? 'heavy'
        : rainMm >= 2 || wmo === 63 || wmo === 81
        ? 'moderate'
        : 'light';
    return { kind: 'rain', intensity };
  }
  return null;
}

async function fetchLatestRainViewerFrame(now: number): Promise<{ tileUrl: string; updatedAt: number } | null> {
  if (radarCache && radarCache.expiresAt > now) {
    return radarCache.data;
  }
  try {
    const upstream = await fetchJsonWithTimeout('https://api.rainviewer.com/public/weather-maps.json', 6000);
    if (!upstream.ok) return null;
    const json = (await upstream.json()) as {
      host?: string;
      radar?: { past?: Array<{ time?: number; path?: string }> };
    };
    const past = Array.isArray(json.radar?.past) ? json.radar!.past! : [];
    const latest = past[past.length - 1];
    if (!json.host || !latest?.path) return null;
    const data = {
      tileUrl: `${json.host}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`,
      updatedAt: typeof latest.time === 'number' ? latest.time * 1000 : now,
    };
    radarCache = { data, expiresAt: now + LIVE_CACHE_TTL_MS };
    return data;
  } catch {
    return null;
  }
}

export async function handleMapRadar30d(req: Request, res: Response): Promise<void> {
  if (!checkMapRateLimit(req, 30)) {
    res.status(429).json({ ok: false, message: 'Hava radarı sorğu limiti müvəqqəti doldu.' });
    return;
  }

  const lat = parseCoord(req.query.lat, -82, 82);
  const lng = parseCoord(req.query.lng, -180, 180);
  if (lat === null || lng === null) {
    res.status(400).json({ ok: false, message: 'Koordinatlar düzgün deyil.' });
    return;
  }

  const rawSpan = Number(req.query.span);
  const span = Number.isFinite(rawSpan) ? Math.min(5.5, Math.max(0.6, rawSpan)) : 2.2;

  const now = Date.now();
  const cacheKey = `${(Math.round(lat * 4) / 4).toFixed(2)},${(Math.round(lng * 4) / 4).toFixed(2)},${span.toFixed(1)}`;
  const cached = radar30dCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    res.json(cached.data);
    return;
  }

  // Build real 5x5 regional coordinate grid centered on viewport
  const gridSteps = [-1, -0.5, 0, 0.5, 1];
  const cosLat = Math.max(0.25, Math.cos((lat * Math.PI) / 180));
  const lngSpan = Math.min(8.5, span / cosLat);

  const coords: Array<{ lat: number; lng: number }> = [];
  for (const dy of gridSteps) {
    for (const dx of gridSteps) {
      const pLat = Math.min(84, Math.max(-84, lat + dy * span));
      let pLng = lng + dx * lngSpan;
      if (pLng > 180) pLng -= 360;
      if (pLng < -180) pLng += 360;
      coords.push({ lat: Number(pLat.toFixed(3)), lng: Number(pLng.toFixed(3)) });
    }
  }

  const latsParam = coords.map((c) => c.lat).join(',');
  const lngsParam = coords.map((c) => c.lng).join(',');
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${latsParam}&longitude=${lngsParam}` +
    `&daily=weather_code,rain_sum,snowfall_sum,precipitation_probability_max` +
    `&past_days=14&forecast_days=16&timezone=auto`;

  try {
    const [upstream, liveRadar] = await Promise.all([
      fetchJsonWithTimeout(url, 10000),
      fetchLatestRainViewerFrame(now),
    ]);

    if (!upstream.ok) {
      res.status(502).json({ ok: false, message: '30 günlük hava radarı hazırda əlçatan deyil.' });
      return;
    }

    const rawJson = (await upstream.json()) as OpenMeteoDailySeries | OpenMeteoDailySeries[];
    const seriesList = Array.isArray(rawJson) ? rawJson : [rawJson];
    const refSeries = seriesList.find((s) => Array.isArray(s.daily?.time) && s.daily!.time!.length > 0);
    const dates = refSeries?.daily?.time;
    if (!dates || dates.length === 0) {
      res.status(502).json({ ok: false, message: 'Hava radarı məlumatları natamamdır.' });
      return;
    }

    // Compute "today" in the scanned region's local timezone offset from Open-Meteo
    const utcOffsetSec = typeof refSeries?.utc_offset_seconds === 'number' ? refSeries.utc_offset_seconds : 0;
    const regionNow = new Date(now + utcOffsetSec * 1000);
    const todayIso = regionNow.toISOString().slice(0, 10);

    const days: RadarDayPayload[] = dates.slice(0, 30).map((dateStr, dIdx) => {
      const points: RadarPointPayload[] = [];
      let rain = 0;
      let snow = 0;
      let lightning = 0;

      for (let i = 0; i < seriesList.length; i++) {
        const s = seriesList[i];
        const fallbackCoord = coords[i];
        const ptLat = typeof s.latitude === 'number' ? s.latitude : fallbackCoord?.lat;
        const ptLng = typeof s.longitude === 'number' ? s.longitude : fallbackCoord?.lng;
        if (typeof ptLat !== 'number' || typeof ptLng !== 'number') continue;

        const wmo = Number(s.daily?.weather_code?.[dIdx] ?? 0);
        const rainMmRaw = Number(s.daily?.rain_sum?.[dIdx] ?? 0);
        const snowCmRaw = Number(s.daily?.snowfall_sum?.[dIdx] ?? 0);
        const probRaw = s.daily?.precipitation_probability_max?.[dIdx];

        const rainMm = Number.isFinite(rainMmRaw) ? Math.max(0, Math.round(rainMmRaw * 10) / 10) : 0;
        const snowCm = Number.isFinite(snowCmRaw) ? Math.max(0, Math.round(snowCmRaw * 10) / 10) : 0;
        const probPct = typeof probRaw === 'number' && Number.isFinite(probRaw) ? Math.round(probRaw) : null;

        const classified = classifyRadarEvent(wmo, rainMm, snowCm);
        if (!classified) continue;

        if (classified.kind === 'lightning') lightning += 1;
        else if (classified.kind === 'snow') snow += 1;
        else rain += 1;

        points.push({
          lat: Number(ptLat.toFixed(3)),
          lng: Number(ptLng.toFixed(3)),
          kind: classified.kind,
          rainMm,
          snowCm,
          probPct,
          wmo,
          intensity: classified.intensity,
        });
      }

      return {
        date: dateStr,
        label: formatAzDateLabel(dateStr),
        isToday: dateStr === todayIso,
        isPast: dateStr < todayIso,
        points,
        counts: { rain, snow, lightning },
      };
    });

    // Guarantee one day is marked today if timezone edge cases drift
    if (!days.some((d) => d.isToday) && days.length > 0) {
      const idx = Math.min(14, days.length - 1);
      days[idx].isToday = true;
    }

    const gridRadiusKm = Math.round(span * 111);
    const payload = {
      ok: true,
      center: { lat: Number(lat.toFixed(3)), lng: Number(lng.toFixed(3)) },
      span: Number(span.toFixed(2)),
      gridRadiusKm,
      days,
      liveRadar,
      generatedAt: now,
    };

    if (radar30dCache.size >= MAX_RADAR_CACHE_ITEMS) {
      const oldest = radar30dCache.keys().next().value;
      if (oldest !== undefined) radar30dCache.delete(oldest);
    }
    radar30dCache.set(cacheKey, { data: payload, expiresAt: now + RADAR_30D_CACHE_TTL_MS });

    res.json(payload);
  } catch {
    res.status(502).json({ ok: false, message: '30 günlük hava radarı yüklənmədi.' });
  }
}
