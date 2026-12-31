import React from 'react';
import {
  Building2,
  Compass,
  Fuel,
  HeartPulse,
  Hospital,
  Hotel,
  MoonStar,
  ShoppingCart,
  TrainFront,
  Trees,
  Utensils,
} from 'lucide-react';

export type MapStyle =
  | 'azAtlas'
  | 'azNight'
  | 'azRelief'
  | 'satelliteHybrid'
  | 'satelliteClean'
  | 'street';

export type TravelMode = 'driving' | 'foot' | 'bike';
export type HubTab = 'main' | 'explore' | 'places' | 'route' | 'saved';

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

export interface MapPlace {
  id: string;
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  category?: string;
  categoryLabel?: string;
  openingHours?: string;
  phone?: string;
  website?: string;
  distanceMeters?: number;
}

export type PinKind = 'marker' | 'creator_post';

export interface SavedPin {
  id: string;
  label: string;
  address: string;
  lat: number;
  lng: number;
  createdAtMs: number;
  kind?: PinKind;
}

export interface MapLayerFilters {
  markers: boolean;
  creatorPosts: boolean;
  trendingSpots: boolean;
}

export interface MapViewport {
  lat: number;
  lng: number;
  zoom: number;
}

export interface RouteStep {
  id: string;
  instruction: string;
  distanceMeters: number;
}

export interface RouteSummary {
  mode: TravelMode;
  distanceMeters: number;
  durationSeconds: number;
  toName: string;
  toLat: number;
  toLng: number;
  steps: RouteStep[];
}

export interface LiveWeather {
  tempC: number;
  humidity: number | null;
  windKmh: number | null;
  elevationM: number | null;
  condition: string;
  kind: 'clear' | 'cloud' | 'fog' | 'rain' | 'snow' | 'storm';
  observedAt: string;
}

export type RadarEventKind = 'rain' | 'snow' | 'lightning';
export type RadarIntensity = 'light' | 'moderate' | 'heavy';

export interface RadarPoint {
  lat: number;
  lng: number;
  kind: RadarEventKind;
  rainMm: number;
  snowCm: number;
  probPct: number | null;
  wmo: number;
  intensity: RadarIntensity;
}

export interface RadarDay {
  date: string;
  label: string;
  isToday: boolean;
  isPast: boolean;
  points: RadarPoint[];
  counts: { rain: number; snow: number; lightning: number };
}

export interface Radar30dResponse {
  ok: boolean;
  center: { lat: number; lng: number };
  span: number;
  gridRadiusKm: number;
  days: RadarDay[];
  liveRadar: LiveRadar | null;
  generatedAt: number;
}

export interface RadarLayerFilters {
  rain: boolean;
  snow: boolean;
  lightning: boolean;
}

export interface LiveRadar {
  tileUrl: string;
  updatedAt: number;
}

export interface SatelliteLandmark {
  id: string;
  name: string;
  region: string;
  category: 'Tarixi' | 'Təbiət' | 'Müasir' | 'Ziyarət';
  description: string;
  lat: number;
  lng: number;
  zoom: number;
  accent: string;
}

export const SAVED_PINS_KEY = 'qaimzeki_map_pins_v1';
export const MAP_STYLE_KEY = 'ismutfagat_map_style_v4';
export const MAP_VIEWPORT_KEY = 'ismutfagat_map_viewport_v2';
export const MAP_FILTERS_KEY = 'qaimzeki_map_filters_v1';
export const MAP_GRID_KEY = 'qaimzeki_map_grid_v1';
export const DEFAULT_CENTER: [number, number] = [40.22, 47.62]; // All of Azerbaijan
export const DEFAULT_ZOOM = 7;

export const DEFAULT_LAYER_FILTERS: MapLayerFilters = {
  markers: true,
  creatorPosts: true,
  trendingSpots: true,
};

export const TILE_LAYERS: Record<
  MapStyle,
  {
    label: string;
    sublabel: string;
    url: string;
    overlays?: string[];
    attribution: string;
    maxZoom: number;
    swatch: string;
    isSatellite?: boolean;
    isCustomAtlas?: boolean;
    atlasTheme?: 'atlas' | 'night' | 'relief';
  }
> = {
  azAtlas: {
    label: 'Azərbaycan Atlas',
    sublabel: 'Xüsusi vektor + relyef + Xəzər',
    url: '',
    attribution: 'U xəritə',
    maxZoom: 19,
    swatch: 'linear-gradient(135deg,#071626 0%,#143f4d 50%,#1d594c 100%)',
    isCustomAtlas: true,
    atlasTheme: 'atlas',
  },
  azNight: {
    label: 'Azərbaycan Gecə',
    sublabel: 'Qızılı şəhər işıqları',
    url: '',
    attribution: 'U xəritə',
    maxZoom: 19,
    swatch: 'linear-gradient(135deg,#090c17 0%,#1c2038 55%,#7a5a26 100%)',
    isCustomAtlas: true,
    atlasTheme: 'night',
  },
  azRelief: {
    label: 'Azərbaycan Relyef',
    sublabel: 'Gündüz fiziki atlas',
    url: '',
    attribution: 'U xəritə',
    maxZoom: 19,
    swatch: 'linear-gradient(135deg,#8ab0bd 0%,#d8cba8 52%,#7e9e75 100%)',
    isCustomAtlas: true,
    atlasTheme: 'relief',
  },
  satelliteHybrid: {
    label: 'Peyk Hibrid',
    sublabel: 'Real foto + yol + adlar',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    overlays: [
      'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
      'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
    ],
    attribution: 'Imagery &copy; Esri',
    maxZoom: 19,
    swatch: 'linear-gradient(135deg,#0f3d3e 0%,#1d4e68 45%,#35634f 100%)',
    isSatellite: true,
  },
  satelliteClean: {
    label: 'Peyk HD',
    sublabel: 'Təmiz peyk görüntüsü',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Imagery &copy; Esri',
    maxZoom: 19,
    swatch: 'linear-gradient(135deg,#123524 0%,#1c4e4f 52%,#0c2340 100%)',
    isSatellite: true,
  },
  street: {
    label: 'Müasir Küçə',
    sublabel: 'Dəqiq yollar və binalar',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri',
    maxZoom: 19,
    swatch: 'linear-gradient(135deg,#d8e4ec 0%,#f5f1e6 55%,#cbd5e1 100%)',
  },
};

export const QUICK_CITIES: Array<{ name: string; lat: number; lng: number; zoom: number }> = [
  { name: 'Bakı', lat: 40.3777, lng: 49.853, zoom: 12 },
  { name: 'Şuşa', lat: 39.759, lng: 46.7501, zoom: 13 },
  { name: 'Xankəndi', lat: 39.8177, lng: 46.7519, zoom: 12 },
  { name: 'Gəncə', lat: 40.6828, lng: 46.3606, zoom: 12 },
  { name: 'Naxçıvan', lat: 39.2089, lng: 45.4122, zoom: 12 },
  { name: 'Şəki', lat: 41.1975, lng: 47.1706, zoom: 13 },
  { name: 'Lənkəran', lat: 38.7529, lng: 48.8475, zoom: 12 },
  { name: 'Quba', lat: 41.3611, lng: 48.5134, zoom: 13 },
  { name: 'Sumqayıt', lat: 40.5855, lng: 49.6317, zoom: 12 },
  { name: 'Mingəçevir', lat: 40.7639, lng: 47.0595, zoom: 12 },
  { name: 'Qəbələ', lat: 40.9982, lng: 47.87, zoom: 12 },
  { name: 'Zaqatala', lat: 41.6316, lng: 46.6448, zoom: 13 },
  { name: 'Laçın', lat: 39.6392, lng: 46.5472, zoom: 12 },
  { name: 'Kəlbəcər', lat: 40.1066, lng: 46.0385, zoom: 12 },
  { name: 'Ağdam', lat: 39.991, lng: 46.9296, zoom: 12 },
  { name: 'Füzuli', lat: 39.6009, lng: 47.1431, zoom: 12 },
];

export const AZERBAIJAN_LANDMARKS: SatelliteLandmark[] = [
  {
    id: 'iceri_seher',
    name: 'İçərişəhər · Qız Qalası',
    region: 'Bakı',
    category: 'Tarixi',
    description: 'Bakının tarixi qalası, UNESCO irsi olan qədim küçələr və Xəzər sahili.',
    lat: 40.3661,
    lng: 49.8372,
    zoom: 17,
    accent: '#f59e0b',
  },
  {
    id: 'flame_towers',
    name: 'Alov Qüllələri',
    region: 'Bakı',
    category: 'Müasir',
    description: 'Şəhərin simvolu olan üç alov formalı göydələn və Dağüstü Park panoraması.',
    lat: 40.3596,
    lng: 49.8273,
    zoom: 17,
    accent: '#f97316',
  },
  {
    id: 'heydar_aliyev_center',
    name: 'Heydər Əliyev Mərkəzi',
    region: 'Bakı',
    category: 'Müasir',
    description: 'Peykdən bəyaz dalğa formasında görünən dünyaca məşhur memarlıq əsəri.',
    lat: 40.3959,
    lng: 49.8678,
    zoom: 17,
    accent: '#38bdf8',
  },
  {
    id: 'crystal_hall',
    name: 'Bayıl · Crystal Hall & Bayraq',
    region: 'Bakı',
    category: 'Müasir',
    description: 'Xəzər dənizinə uzanan yarımada, Dövlət Bayrağı Meydanı və bulvar.',
    lat: 40.3441,
    lng: 49.8501,
    zoom: 16,
    accent: '#06b6d4',
  },
  {
    id: 'shusha_cidir',
    name: 'Şuşa Qalası & Cıdır Düzü',
    region: 'Qarabağ',
    category: 'Tarixi',
    description: 'Qarabağın mədəniyyət paytaxtı, qayaüstü düzənlik və möhtəşəm dərə mənzərəsi.',
    lat: 39.7547,
    lng: 46.7582,
    zoom: 16,
    accent: '#10b981',
  },
  {
    id: 'goygol_lake',
    name: 'Göygöl Milli Parkı',
    region: 'Göygöl',
    category: 'Təbiət',
    description: 'Kəpəz dağının ətəyində zümrüd rəngli yüksək dağ gölü və meşələr.',
    lat: 40.4046,
    lng: 46.3266,
    zoom: 15,
    accent: '#22c55e',
  },
  {
    id: 'shahdag',
    name: 'Şahdağ Kompleksi',
    region: 'Qusar',
    category: 'Təbiət',
    description: 'Böyük Qafqazın qarlı zirvələri və dağ xizək trasları.',
    lat: 41.3204,
    lng: 48.1492,
    zoom: 15,
    accent: '#7dd3fc',
  },
  {
    id: 'sheki_palace',
    name: 'Şəki Xan Sarayı',
    region: 'Şəki',
    category: 'Tarixi',
    description: 'Dağ yamacında yerləşən tarixi şəhər və Yuxarı Baş qoruğu.',
    lat: 41.2046,
    lng: 47.1873,
    zoom: 17,
    accent: '#eab308',
  },
  {
    id: 'gobustan',
    name: 'Qobustan Qayaüstü Təsvirlər',
    region: 'Qobustan',
    category: 'Tarixi',
    description: 'Qədim petroqliflər, yarımsəhra yayla və palçıq vulkanları zonası.',
    lat: 40.1128,
    lng: 49.3788,
    zoom: 15,
    accent: '#d97706',
  },
  {
    id: 'khudafarin',
    name: 'Xudafərin Körpüləri',
    region: 'Cəbrayıl',
    category: 'Tarixi',
    description: 'Araz çayı üzərində salınmış qədim tağlı daş körpülər və su anbarı.',
    lat: 39.1569,
    lng: 46.9394,
    zoom: 16,
    accent: '#f43f5e',
  },
  {
    id: 'alinja_fortress',
    name: 'Əlincə Qalası',
    region: 'Naxçıvan',
    category: 'Tarixi',
    description: 'Sıldırım qaya üzərində ucalan tarixi müdafiə qalası.',
    lat: 39.1937,
    lng: 45.6989,
    zoom: 16,
    accent: '#fb7185',
  },
  {
    id: 'yanardag',
    name: 'Yanardağ Təbiət Qoruğu',
    region: 'Abşeron',
    category: 'Təbiət',
    description: 'Əsrlər boyu sönməyən təbii qaz alovu olan məşhur dağ yamacı.',
    lat: 40.5019,
    lng: 49.8911,
    zoom: 17,
    accent: '#ef4444',
  },
  {
    id: 'ateshgah',
    name: 'Atəşgah Məbədi',
    region: 'Suraxanı',
    category: 'Ziyarət',
    description: 'Peykdən beşbucaqlı qala formasında aydın görünən tarixi abidə.',
    lat: 40.4155,
    lng: 50.0086,
    zoom: 18,
    accent: '#fb923c',
  },
  {
    id: 'ganja_imamzadeh',
    name: 'Gəncə İmamzadə',
    region: 'Gəncə',
    category: 'Ziyarət',
    description: 'Mavi kaşılı günbəzi ilə peykdən seçilən tarixi ziyarətgah kompleksi.',
    lat: 40.7155,
    lng: 46.4258,
    zoom: 17,
    accent: '#60a5fa',
  },
  {
    id: 'mingachevir_dam',
    name: 'Mingəçevir Su Anbarı',
    region: 'Mingəçevir',
    category: 'Təbiət',
    description: 'Kür çayı üzərində nəhəng mavi su hövzəsi və bənd.',
    lat: 40.7859,
    lng: 47.0281,
    zoom: 14,
    accent: '#0ea5e9',
  },
  {
    id: 'lankaran_coast',
    name: 'Lənkəran Sahili və Mayak',
    region: 'Lənkəran',
    category: 'Təbiət',
    description: 'Subtropik yaşıllıq, Xəzər sahili və tarixi Lənkəran mayakı.',
    lat: 38.7549,
    lng: 48.8576,
    zoom: 16,
    accent: '#14b8a6',
  },
  {
    id: 'khinalug',
    name: 'Xınalıq Kəndi',
    region: 'Quba',
    category: 'Tarixi',
    description: '2,350 m hündürlükdə yerləşən 5000 illik qədim dağ kəndi.',
    lat: 41.1794,
    lng: 48.1264,
    zoom: 15,
    accent: '#38bdf8',
  },
  {
    id: 'tufandag',
    name: 'Tufandağ Yay-Qış Kompleksi',
    region: 'Qəbələ',
    category: 'Təbiət',
    description: 'Böyük Qafqazın buludlu zirvələri və kanat yolu mənzərəsi.',
    lat: 41.0289,
    lng: 47.8781,
    zoom: 14,
    accent: '#67e8f9',
  },
  {
    id: 'momine_khatun',
    name: 'Möminə Xatun Türbəsi',
    region: 'Naxçıvan',
    category: 'Tarixi',
    description: '1186-cı ildə Əcəmi Naxçıvaninin ucaltdığı memarlıq şah əsəri.',
    lat: 39.2089,
    lng: 45.4056,
    zoom: 17,
    accent: '#f59e0b',
  },
  {
    id: 'isa_bulagi',
    name: 'İsa Bulağı',
    region: 'Şuşa',
    category: 'Təbiət',
    description: 'Şuşa meşələrində sərçəşməsi və möhtəşəm dağ havası.',
    lat: 39.757,
    lng: 46.7279,
    zoom: 15,
    accent: '#34d399',
  },
  {
    id: 'hirkan_forest',
    name: 'Hirkan Milli Parkı',
    region: 'Astara / Lənkəran',
    category: 'Təbiət',
    description: 'Talış dağlarında relikt subtropik meşələr və dəmir ağacları.',
    lat: 38.6361,
    lng: 48.7782,
    zoom: 13,
    accent: '#10b981',
  },
  {
    id: 'beshbarmag',
    name: 'Beşbarmaq Dağı',
    region: 'Siyəzən',
    category: 'Ziyarət',
    description: 'Xəzər sahilində əzəmətli qaya massivi və tarixi qala izləri.',
    lat: 40.9589,
    lng: 49.2336,
    zoom: 14,
    accent: '#d97706',
  },
  {
    id: 'basqal',
    name: 'Basqal Qəsəbəsi',
    region: 'İsmayıllı',
    category: 'Tarixi',
    description: 'Ənənəvi kəlağayı sənətinin mərkəzi və qədim daş küçələr.',
    lat: 40.7554,
    lng: 48.3911,
    zoom: 15,
    accent: '#eab308',
  },
  {
    id: 'agali_village',
    name: 'Ağalı Ağıllı Kəndi',
    region: 'Zəngilan',
    category: 'Müasir',
    description: 'Şərqi Zəngəzurda bərpa edilmiş ilk müasir ağıllı kənd.',
    lat: 39.1708,
    lng: 46.7591,
    zoom: 15,
    accent: '#2dd4bf',
  },
];

export const CATEGORY_CONFIG: Array<{
  id: NearbyCategory;
  label: string;
  color: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'all', label: 'Hamısı', color: '#38bdf8', Icon: Compass },
  { id: 'food', label: 'Kafe/Restoran', color: '#f97316', Icon: Utensils },
  { id: 'mosque', label: 'Məscid', color: '#10b981', Icon: MoonStar },
  { id: 'pharmacy', label: 'Aptek', color: '#ef4444', Icon: HeartPulse },
  { id: 'hospital', label: 'Xəstəxana', color: '#e11d48', Icon: Hospital },
  { id: 'market', label: 'Market', color: '#8b5cf6', Icon: ShoppingCart },
  { id: 'fuel', label: 'YDM', color: '#eab308', Icon: Fuel },
  { id: 'atm', label: 'Bank/ATM', color: '#06b6d4', Icon: Building2 },
  { id: 'transit', label: 'Metro', color: '#2563eb', Icon: TrainFront },
  { id: 'park', label: 'Park', color: '#22c55e', Icon: Trees },
  { id: 'hotel', label: 'Otel', color: '#ec4899', Icon: Hotel },
];

export const CATEGORY_COLOR_MAP: Record<string, string> = Object.fromEntries(
  CATEGORY_CONFIG.map((c) => [c.id, c.color])
);

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.max(1, Math.round(meters))} m`;
  return `${(meters / 1000).toFixed(meters < 10_000 ? 2 : 1)} km`;
}

export function formatArea(sqMeters: number): string {
  if (sqMeters < 10_000) return `${Math.round(sqMeters).toLocaleString('az-AZ')} m²`;
  if (sqMeters < 1_000_000) return `${(sqMeters / 10_000).toFixed(2)} ha`;
  return `${(sqMeters / 1_000_000).toFixed(2)} km²`;
}

export function formatDuration(seconds: number): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} dəq`;
  const h = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${h} saat ${rem} dəq` : `${h} saat`;
}

export function formatTimeShort(tsMs: number): string {
  try {
    return new Date(tsMs).toLocaleTimeString('az-AZ', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function formatCoordsDMS(lat: number, lng: number): string {
  const fmt = (val: number, pos: string, neg: string) => {
    const hemi = val >= 0 ? pos : neg;
    const abs = Math.abs(val);
    const deg = Math.floor(abs);
    const minFloat = (abs - deg) * 60;
    const min = Math.floor(minFloat);
    const sec = ((minFloat - min) * 60).toFixed(0).padStart(2, '0');
    return `${deg}°${String(min).padStart(2, '0')}'${sec}"${hemi}`;
  };
  return `${fmt(lat, 'Şm', 'C')} ${fmt(lng, 'Şq', 'Q')}`;
}

export function haversineMeters(a: [number, number], b: [number, number]): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function polygonAreaSqMeters(points: Array<[number, number]>): number {
  if (points.length < 3) return 0;
  const R = 6_378_137;
  const toRad = (d: number) => (d * Math.PI) / 180;
  let total = 0;
  for (let i = 0; i < points.length; i++) {
    const [lat1, lng1] = points[i];
    const [lat2, lng2] = points[(i + 1) % points.length];
    total += toRad(lng2 - lng1) * (2 + Math.sin(toRad(lat1)) + Math.sin(toRad(lat2)));
  }
  return Math.abs((total * R * R) / 2);
}

export function bearingDegrees(from: [number, number], to: [number, number]): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const dLng = toRad(to[1] - from[1]);
  const lat1 = toRad(from[0]);
  const lat2 = toRad(to[0]);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function bearingToAzLabel(deg: number): string {
  const dirs = ['Şm', 'Şm-Şq', 'Şq', 'C-Şq', 'C', 'C-Q', 'Q', 'Şm-Q'];
  return dirs[Math.round(deg / 45) % 8];
}

export function loadSavedPins(): SavedPin[] {
  try {
    const raw = localStorage.getItem(SAVED_PINS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function loadInitialStyle(): MapStyle {
  try {
    const raw = localStorage.getItem(MAP_STYLE_KEY) as MapStyle | null;
    if (raw && Object.prototype.hasOwnProperty.call(TILE_LAYERS, raw)) {
      return raw;
    }
  } catch {
    // ignore storage access issues
  }
  return 'azAtlas';
}

export function loadInitialViewport(): MapViewport {
  try {
    const raw = localStorage.getItem(MAP_VIEWPORT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MapViewport>;
      if (
        typeof parsed.lat === 'number' &&
        Number.isFinite(parsed.lat) &&
        typeof parsed.lng === 'number' &&
        Number.isFinite(parsed.lng) &&
        typeof parsed.zoom === 'number' &&
        Number.isFinite(parsed.zoom)
      ) {
        return {
          lat: Math.min(85, Math.max(-85, parsed.lat)),
          lng: Math.min(180, Math.max(-180, parsed.lng)),
          zoom: Math.round(Math.min(19, Math.max(3, parsed.zoom))),
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { lat: DEFAULT_CENTER[0], lng: DEFAULT_CENTER[1], zoom: DEFAULT_ZOOM };
}

export function saveViewport(vp: MapViewport): void {
  try {
    const safe: MapViewport = {
      lat: Number(Math.min(85, Math.max(-85, vp.lat)).toFixed(6)),
      lng: Number(Math.min(180, Math.max(-180, vp.lng)).toFixed(6)),
      zoom: Math.round(Math.min(19, Math.max(3, vp.zoom))),
    };
    localStorage.setItem(MAP_VIEWPORT_KEY, JSON.stringify(safe));
  } catch {
    // ignore storage quota errors
  }
}

export function loadLayerFilters(): MapLayerFilters {
  try {
    const raw = localStorage.getItem(MAP_FILTERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MapLayerFilters>;
      return {
        markers: typeof parsed.markers === 'boolean' ? parsed.markers : true,
        creatorPosts: typeof parsed.creatorPosts === 'boolean' ? parsed.creatorPosts : true,
        trendingSpots: typeof parsed.trendingSpots === 'boolean' ? parsed.trendingSpots : true,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_LAYER_FILTERS };
}

export function saveLayerFilters(filters: MapLayerFilters): void {
  try {
    localStorage.setItem(MAP_FILTERS_KEY, JSON.stringify(filters));
  } catch {
    // ignore storage errors
  }
}

export function loadGridEnabled(): boolean {
  try {
    return localStorage.getItem(MAP_GRID_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveGridEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(MAP_GRID_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}
