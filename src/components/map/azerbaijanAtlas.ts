export type AtlasTheme = 'atlas' | 'night' | 'relief';

export interface EconomicRegionInfo {
  id: string;
  name: string;
  capital: string;
  areaKm2: number;
  highlight: string;
  center: [number, number];
  // Distinct, restrained cartographic fills per theme (zero neon slop)
  fills: Record<AtlasTheme, string>;
  borders: Record<AtlasTheme, string>;
}

export interface AzRiver {
  id: string;
  name: string;
  width: number;
  points: Array<[number, number]>;
}

export interface AzHighway {
  id: string;
  code: string;
  name: string;
  kind: 'motorway' | 'victory' | 'corridor';
  points: Array<[number, number]>;
}

export interface AzPeak {
  id: string;
  name: string;
  elevationM: number;
  range: string;
  lat: number;
  lng: number;
}

export interface AzCity {
  id: string;
  name: string;
  regionId: string;
  lat: number;
  lng: number;
  tier: 1 | 2 | 3;
  isCapital?: boolean;
  population?: string;
  summary: string;
}

export interface AzLakeExtra {
  id: string;
  name: string;
  lat: number;
  lng: number;
  rxMeters: number;
  ryMeters: number;
  rotation?: number;
}

export interface AzDistrictFeature {
  type: 'Feature';
  properties: {
    id: string;
    name: string;
    rawName: string;
    regionId: string;
    isCity: boolean;
    center: [number, number];
  };
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
}

export interface AzerbaijanAtlasGeo {
  version: number;
  generatedAt: string;
  country: {
    type: 'FeatureCollection';
    features: Array<{
      type: 'Feature';
      properties: { name: string; kind: 'mainland' | 'nakhchivan' };
      geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
    }>;
  };
  districts: {
    type: 'FeatureCollection';
    features: AzDistrictFeature[];
  };
  caspian: {
    type: 'Feature';
    properties: { name: string };
    geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
  } | null;
  lakes?: {
    type: 'FeatureCollection';
    features: Array<{
      type: 'Feature';
      properties: { name: string };
      geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
    }>;
  };
  neighbors?: {
    type: 'FeatureCollection';
    features: Array<{
      type: 'Feature';
      properties: { iso: string; name: string };
      geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
    }>;
  };
}

// Azerbaijan bounding box for majestic default framing (mainland + Nakhchivan + western Caspian)
export const AZERBAIJAN_BOUNDS: [[number, number], [number, number]] = [
  [38.28, 44.62],
  [42.06, 51.25],
];

export const AZERBAIJAN_CENTER: [number, number] = [40.22, 47.62];

export const ECONOMIC_REGIONS: EconomicRegionInfo[] = [
  {
    id: 'baki',
    name: 'Bakı',
    capital: 'Bakı',
    areaKm2: 2140,
    highlight: 'Paytaxt, Xəzər sahili, İçərişəhər və Alov Qüllələri',
    center: [40.409, 49.867],
    fills: { atlas: '#1e4a5f', night: '#26293d', relief: '#d8c5a0' },
    borders: { atlas: '#64c2de', night: '#f5b951', relief: '#8c6d3f' },
  },
  {
    id: 'abseron_xizi',
    name: 'Abşeron-Xızı',
    capital: 'Xırdalan',
    areaKm2: 3730,
    highlight: 'Sumqayıt, Beşbarmaq dağı, Xızı dağları və Yanardağ',
    center: [40.66, 49.31],
    fills: { atlas: '#1b3f52', night: '#1f2336', relief: '#ddd0b2' },
    borders: { atlas: '#4da3c2', night: '#d8a64d', relief: '#947a52' },
  },
  {
    id: 'quba_xacmaz',
    name: 'Quba-Xaçmaz',
    capital: 'Quba',
    areaKm2: 6960,
    highlight: 'Şahdağ, Xınalıq kəndi, alma bağları və Xəzər çimərlikləri',
    center: [41.36, 48.54],
    fills: { atlas: '#1b473a', night: '#16242b', relief: '#a7c4a0' },
    borders: { atlas: '#4eb394', night: '#64b8c9', relief: '#547851' },
  },
  {
    id: 'seki_zaqatala',
    name: 'Şəki-Zaqatala',
    capital: 'Şəki',
    areaKm2: 8840,
    highlight: 'Böyük Qafqaz meşələri, Şəki Xan Sarayı, Qəbələ və Zaqatala',
    center: [41.25, 47.06],
    fills: { atlas: '#18493c', night: '#15252c', relief: '#9dbd96' },
    borders: { atlas: '#53b899', night: '#6cc0cf', relief: '#4a6e47' },
  },
  {
    id: 'dagliq_sirvan',
    name: 'Dağlıq Şirvan',
    capital: 'Şamaxı',
    areaKm2: 6130,
    highlight: 'Şamaxı rəsədxanası, İsmayıllı Lahıc və Qobustan qayaları',
    center: [40.66, 48.61],
    fills: { atlas: '#21453e', night: '#1b2630', relief: '#c7c5a1' },
    borders: { atlas: '#5da696', night: '#8cb8cc', relief: '#70714f' },
  },
  {
    id: 'gence_daskesen',
    name: 'Gəncə-Daşkəsən',
    capital: 'Gəncə',
    areaKm2: 5270,
    highlight: 'Gəncə, Göygöl Milli Parkı, Kəpəz dağı və Naftalan',
    center: [40.58, 46.32],
    fills: { atlas: '#1e4249', night: '#172330', relief: '#b3c4a4' },
    borders: { atlas: '#5aaec0', night: '#e2ae5c', relief: '#5c7554' },
  },
  {
    id: 'qazax_tovuz',
    name: 'Qazax-Tovuz',
    capital: 'Qazax',
    areaKm2: 7030,
    highlight: 'Göyəzən dağı, Şəmkir, Tovuz üzümlükləri və Gədəbəy yaylaqları',
    center: [40.82, 45.76],
    fills: { atlas: '#1d4440', night: '#16232d', relief: '#bcc8a3' },
    borders: { atlas: '#54ad9b', night: '#8cbcc9', relief: '#62734e' },
  },
  {
    id: 'merkezi_aran',
    name: 'Mərkəzi Aran',
    capital: 'Yevlax',
    areaKm2: 6690,
    highlight: 'Mingəçevir Su Anbarı, Kür çayı və Göyçay nar bağları',
    center: [40.48, 47.58],
    fills: { atlas: '#1b3a44', night: '#19212e', relief: '#e2d7b8' },
    borders: { atlas: '#4c99b0', night: '#bfa36e', relief: '#9e8f6b' },
  },
  {
    id: 'mil_mugan',
    name: 'Mil-Muğan',
    capital: 'Sabirabad',
    areaKm2: 5670,
    highlight: 'Kür və Araz çaylarının qovuşduğu məşhur Sabirabad düzənliyi',
    center: [39.96, 48.29],
    fills: { atlas: '#1c3b3e', night: '#18212c', relief: '#e4d9bc' },
    borders: { atlas: '#4b9ba1', night: '#a69672', relief: '#9f9170' },
  },
  {
    id: 'sirvan_salyan',
    name: 'Şirvan-Salyan',
    capital: 'Şirvan',
    areaKm2: 6080,
    highlight: 'Şirvan Milli Parkı, ceyran sürüləri və Kür deltasının Xəzərə axışı',
    center: [39.68, 48.92],
    fills: { atlas: '#193d4a', night: '#182230', relief: '#dfd4b5' },
    borders: { atlas: '#4ba3be', night: '#c4a66a', relief: '#968761' },
  },
  {
    id: 'lenkeran_astara',
    name: 'Lənkəran-Astara',
    capital: 'Lənkəran',
    areaKm2: 6070,
    highlight: 'Subtropik çay plantasiyaları, Hirkan meşələri və Talış dağları',
    center: [38.94, 48.66],
    fills: { atlas: '#15463b', night: '#13242b', relief: '#8fb896' },
    borders: { atlas: '#45b89a', night: '#64c2b2', relief: '#3f6e49' },
  },
  {
    id: 'qarabag',
    name: 'Qarabağ',
    capital: 'Xankəndi',
    areaKm2: 8990,
    highlight: 'Şuşa Qalası, Cıdır Düzü, Ağdam, Xankəndi, Füzuli və Bərdə',
    center: [39.91, 47.06],
    fills: { atlas: '#224c48', night: '#222638', relief: '#b9c9a2' },
    borders: { atlas: '#6ad1be', night: '#f2c166', relief: '#5d7a50' },
  },
  {
    id: 'serqi_zengezur',
    name: 'Şərqi Zəngəzur',
    capital: 'Cəbrayıl',
    areaKm2: 7470,
    highlight: 'Kəlbəcər, Laçın, Xudafərin körpüləri, Zəngilan və Qubadlı',
    center: [39.62, 46.42],
    fills: { atlas: '#1f4b44', night: '#1f2636', relief: '#a7bc9b' },
    borders: { atlas: '#62ccb1', night: '#e8b964', relief: '#4e6f4a' },
  },
  {
    id: 'naxcivan',
    name: 'Naxçıvan',
    capital: 'Naxçıvan',
    areaKm2: 5500,
    highlight: 'Əlincə Qalası, Möminə Xatun Türbəsi, Batabat və Ordubad dağları',
    center: [39.32, 45.42],
    fills: { atlas: '#244653', night: '#242538', relief: '#cebba0' },
    borders: { atlas: '#73c6de', night: '#f2bf5e', relief: '#876d49' },
  },
];

export const ECONOMIC_REGION_MAP: Record<string, EconomicRegionInfo> = Object.fromEntries(
  ECONOMIC_REGIONS.map((r) => [r.id, r])
);

// Real major rivers of Azerbaijan ([lat, lng])
export const AZ_RIVERS: AzRiver[] = [
  {
    id: 'kur',
    name: 'Kür çayı',
    width: 2.5,
    points: [
      [41.15, 45.16], [41.16, 45.42], [41.12, 45.73], [40.98, 46.02], [40.92, 46.28],
      [40.82, 46.55], [40.78, 46.84], [40.76, 47.06], [40.66, 47.16], [40.55, 47.34],
      [40.39, 47.55], [40.28, 47.82], [40.22, 48.09], [40.14, 48.35], [40.02, 48.51],
      [39.96, 48.66], [39.91, 48.88], [39.77, 48.95], [39.61, 48.98], [39.46, 49.04],
      [39.36, 49.24], [39.32, 49.41],
    ],
  },
  {
    id: 'araz',
    name: 'Araz çayı',
    width: 2.1,
    points: [
      [39.64, 44.78], [39.49, 45.01], [39.29, 45.19], [39.12, 45.37], [38.99, 45.55],
      [38.92, 45.82], [38.88, 46.05], [38.94, 46.32], [38.87, 46.54], [39.04, 46.78],
      [39.16, 46.94], [39.26, 47.19], [39.42, 47.41], [39.58, 47.62], [39.71, 47.82],
      [39.84, 48.06], [39.91, 48.31], [40.02, 48.51],
    ],
  },
  {
    id: 'qanix',
    name: 'Qanıx (Alazani)',
    width: 1.5,
    points: [
      [41.48, 46.42], [41.35, 46.55], [41.18, 46.66], [41.05, 46.78], [40.91, 46.91],
      [40.82, 47.02],
    ],
  },
  {
    id: 'samur',
    name: 'Samur çayı',
    width: 1.4,
    points: [
      [41.48, 47.82], [41.62, 48.05], [41.73, 48.29], [41.81, 48.46], [41.86, 48.59],
    ],
  },
  {
    id: 'terter',
    name: 'Tərtər çayı',
    width: 1.4,
    points: [
      [40.15, 46.04], [40.12, 46.22], [40.19, 46.42], [40.21, 46.65], [40.28, 46.81],
      [40.35, 46.93], [40.39, 47.18], [40.35, 47.37],
    ],
  },
  {
    id: 'hekeri',
    name: 'Həkəri çayı',
    width: 1.3,
    points: [
      [39.86, 46.32], [39.65, 46.48], [39.48, 46.61], [39.29, 46.68], [39.13, 46.76],
    ],
  },
  {
    id: 'qusar',
    name: 'Qusarçay',
    width: 1.2,
    points: [
      [41.31, 48.14], [41.42, 48.35], [41.49, 48.58], [41.58, 48.81],
    ],
  },
  {
    id: 'viles',
    name: 'Viləşçay',
    width: 1.1,
    points: [
      [38.89, 48.38], [38.98, 48.59], [39.04, 48.78], [39.05, 48.94],
    ],
  },
];

// Additional shimmering lakes & reservoirs to complement polygon GeoJSON
export const AZ_LAKES_EXTRA: AzLakeExtra[] = [
  { id: 'shamkir_res', name: 'Şəmkir Su Anbarı', lat: 40.91, lng: 46.16, rxMeters: 16500, ryMeters: 4200, rotation: -18 },
  { id: 'araz_res', name: 'Araz Su Anbarı', lat: 39.09, lng: 45.39, rxMeters: 13500, ryMeters: 5200, rotation: 34 },
  { id: 'goygol_l', name: 'Göygöl', lat: 40.4046, lng: 46.3266, rxMeters: 2200, ryMeters: 900, rotation: 40 },
  { id: 'sarisu_l', name: 'Sarısu gölü', lat: 40.02, lng: 48.12, rxMeters: 9500, ryMeters: 3100, rotation: -12 },
  { id: 'haciqabul_l', name: 'Hacıqabul gölü', lat: 40.04, lng: 48.88, rxMeters: 4800, ryMeters: 2400, rotation: 22 },
  { id: 'boyuksor_l', name: 'Böyükşor gölü', lat: 40.445, lng: 49.885, rxMeters: 3600, ryMeters: 1800, rotation: 8 },
];

// Major Highways & Historic Victory Corridors
export const AZ_HIGHWAYS: AzHighway[] = [
  {
    id: 'm1',
    code: 'M1',
    name: 'Bakı–Quba–Rusiya magistralı',
    kind: 'motorway',
    points: [
      [40.41, 49.86], [40.59, 49.63], [40.82, 49.33], [41.07, 49.12], [41.21, 48.99],
      [41.36, 48.51], [41.46, 48.81], [41.67, 48.72], [41.81, 48.53],
    ],
  },
  {
    id: 'm2',
    code: 'M2',
    name: 'Bakı–Gəncə–Qazax İpək Yolu',
    kind: 'motorway',
    points: [
      [40.41, 49.86], [40.34, 49.45], [40.26, 49.14], [40.04, 48.94], [40.34, 48.16],
      [40.51, 47.65], [40.61, 47.15], [40.68, 46.36], [40.83, 46.02], [40.99, 45.63],
      [41.09, 45.36], [41.21, 45.16],
    ],
  },
  {
    id: 'm3',
    code: 'M3',
    name: 'Bakı–Salyan–Lənkəran–Astara',
    kind: 'motorway',
    points: [
      [40.41, 49.86], [40.14, 49.41], [39.92, 49.28], [39.61, 48.97], [39.46, 48.74],
      [39.21, 48.52], [39.03, 48.66], [38.75, 48.85], [38.45, 48.88],
    ],
  },
  {
    id: 'm4',
    code: 'M4',
    name: 'Bakı–Şamaxı–Qəbələ–Şəki–Balakən',
    kind: 'motorway',
    points: [
      [40.41, 49.86], [40.54, 49.42], [40.53, 48.94], [40.63, 48.64], [40.79, 48.15],
      [40.99, 47.85], [41.13, 47.46], [41.2, 47.17], [41.42, 46.92], [41.63, 46.64],
      [41.73, 46.41],
    ],
  },
  {
    id: 'zafar_yolu',
    code: 'Zəfər Yolu',
    name: 'Füzuli–Şuşa Zəfər Yolu',
    kind: 'victory',
    points: [
      [39.60, 47.14], [39.62, 47.01], [39.66, 46.92], [39.71, 46.84], [39.76, 46.75],
    ],
  },
  {
    id: 'karabakh_link',
    code: 'Bərdə–Ağdam–Şuşa',
    name: 'Bərdə–Ağdam–Xankəndi–Şuşa yolu',
    kind: 'corridor',
    points: [
      [40.37, 47.13], [40.0, 46.93], [39.82, 46.75], [39.76, 46.75],
    ],
  },
  {
    id: 'zengezur_road',
    code: 'Horadiz–Zəngilan',
    name: 'Horadiz–Cəbrayıl–Zəngilan–Qubadlı yolu',
    kind: 'corridor',
    points: [
      [39.45, 47.34], [39.4, 47.03], [39.29, 46.81], [39.07, 46.66], [39.34, 46.58],
    ],
  },
  {
    id: 'nax_corridor',
    code: 'Naxçıvan yolu',
    name: 'Sədərək–Şərur–Naxçıvan–Ordubad',
    kind: 'corridor',
    points: [
      [39.71, 44.89], [39.55, 44.98], [39.36, 45.18], [39.21, 45.41], [38.98, 45.61],
      [38.91, 46.02],
    ],
  },
];

// Iconic Mountain Peaks of Azerbaijan
export const AZ_PEAKS: AzPeak[] = [
  { id: 'bazarduzu', name: 'Bazardüzü', elevationM: 4466, range: 'Böyük Qafqaz', lat: 41.2206, lng: 47.8581 },
  { id: 'shahdag_pk', name: 'Şahdağ', elevationM: 4243, range: 'Böyük Qafqaz', lat: 41.2708, lng: 48.0119 },
  { id: 'tufandag_pk', name: 'Tufandağ', elevationM: 4191, range: 'Böyük Qafqaz', lat: 41.1619, lng: 47.9439 },
  { id: 'qapiciq', name: 'Qapıcıq', elevationM: 3904, range: 'Zəngəzur silsiləsi', lat: 39.1597, lng: 46.0044 },
  { id: 'camisdag', name: 'Camışdağ', elevationM: 3724, range: 'Murovdağ (Kiçik Qafqaz)', lat: 40.2817, lng: 46.3389 },
  { id: 'babadag', name: 'Babadağ', elevationM: 3629, range: 'Böyük Qafqaz', lat: 41.0508, lng: 48.2994 },
  { id: 'kepez', name: 'Kəpəz', elevationM: 3066, range: 'Kiçik Qafqaz', lat: 40.3519, lng: 46.3647 },
  { id: 'komurkoy', name: 'Kömürköy', elevationM: 2493, range: 'Talış dağları', lat: 38.7167, lng: 48.2833 },
];

// Major Mountain Ridge curves for subtle cartographic relief lines
export const AZ_RIDGES: Array<Array<[number, number]>> = [
  // Greater Caucasus spine
  [[41.92, 46.35], [41.76, 46.75], [41.58, 47.18], [41.36, 47.55], [41.23, 47.88], [41.12, 48.22], [40.96, 48.62], [40.82, 49.02]],
  // Lesser Caucasus / Murovdağ
  [[40.66, 45.45], [40.48, 45.82], [40.34, 46.15], [40.28, 46.39], [40.21, 46.66]],
  // Karabakh range
  [[40.06, 46.38], [39.88, 46.52], [39.68, 46.67], [39.48, 46.84]],
  // Zangazur ridge (Nakhchivan)
  [[39.62, 45.64], [39.42, 45.78], [39.18, 45.98], [38.94, 46.08]],
  // Talysh mountains
  [[39.12, 48.18], [38.88, 48.3], [38.68, 48.36], [38.46, 48.46]],
];

// 38 Major Cities & Towns across ALL of Azerbaijan with zoom-smart tiering
export const AZ_CITIES: AzCity[] = [
  // Tier 1: Always visible at country scale (hero silhouette)
  { id: 'baki', name: 'Bakı', regionId: 'baki', lat: 40.3777, lng: 49.853, tier: 1, isCapital: true, population: '2.3 mln', summary: 'Azərbaycanın paytaxtı, Xəzərin ən böyük limanı və memarlıq mərkəzi.' },
  { id: 'gence', name: 'Gəncə', regionId: 'gence_daskesen', lat: 40.6828, lng: 46.3606, tier: 1, population: '335 min', summary: 'Ölkənin ikinci böyük şəhəri, Nizami Gəncəvinin vətəni.' },
  { id: 'sumqayit', name: 'Sumqayıt', regionId: 'abseron_xizi', lat: 40.5855, lng: 49.6317, tier: 1, population: '345 min', summary: 'Xəzər sahilində müasir sənaye və gənclər şəhəri.' },
  { id: 'naxcivan', name: 'Naxçıvan', regionId: 'naxcivan', lat: 39.2089, lng: 45.4122, tier: 1, population: '95 min', summary: 'Naxçıvan Muxtar Respublikasının paytaxtı, Möminə Xatun türbəsinin evi.' },
  { id: 'susa', name: 'Şuşa', regionId: 'qarabag', lat: 39.759, lng: 46.7501, tier: 1, population: 'Tarixi paytaxt', summary: 'Qarabağın tacı, Azərbaycanın mədəniyyət paytaxtı və Cıdır Düzü.' },
  { id: 'xankendi', name: 'Xankəndi', regionId: 'qarabag', lat: 39.8177, lng: 46.7519, tier: 1, summary: 'Qarabağın dağətəyi mərkəzi şəhəri.' },
  { id: 'seki', name: 'Şəki', regionId: 'seki_zaqatala', lat: 41.1975, lng: 47.1706, tier: 1, population: '69 min', summary: 'Böyük Qafqaz ətəyində qədim sənətkarlıq və Xan Sarayı şəhəri.' },
  { id: 'lenkeran', name: 'Lənkəran', regionId: 'lenkeran_astara', lat: 38.7529, lng: 48.8475, tier: 1, population: '89 min', summary: 'Subtropik iqlimi, çayı, sitrus bağları və Xəzər sahili ilə məşhurdur.' },
  { id: 'mingecevir', name: 'Mingəçevir', regionId: 'merkezi_aran', lat: 40.7639, lng: 47.0595, tier: 1, population: '106 min', summary: 'İşıqlar şəhəri — Kür çayı və nəhəng su anbarının sahilində.' },
  { id: 'quba', name: 'Quba', regionId: 'quba_xacmaz', lat: 41.3611, lng: 48.5134, tier: 1, population: '47 min', summary: 'Qırmızı Qəsəbə, alma bağları və Xınalıq yolunun başlanğıcı.' },

  // Tier 2: Visible from zoom >= 8
  { id: 'samaxi', name: 'Şamaxı', regionId: 'dagliq_sirvan', lat: 40.6314, lng: 48.6414, tier: 2, summary: 'Qədim Şirvanşahlar paytaxtı və Astrofizika Rəsədxanası.' },
  { id: 'qebele', name: 'Qəbələ', regionId: 'seki_zaqatala', lat: 40.9982, lng: 47.87, tier: 2, summary: 'Qafqaz Albaniyasının qədim paytaxtı və Tufandağ kurortu.' },
  { id: 'zaqatala', name: 'Zaqatala', regionId: 'seki_zaqatala', lat: 41.6316, lng: 46.6448, tier: 2, summary: 'Fındıq bağları, qoruq meşələri və qədim qala divarları.' },
  { id: 'agdam', name: 'Ağdam', regionId: 'qarabag', lat: 39.991, lng: 46.9296, tier: 2, summary: 'Qarabağın yenidən qurulan müasir mərkəzi şəhəri.' },
  { id: 'fuzuli', name: 'Füzuli', regionId: 'qarabag', lat: 39.6009, lng: 47.1431, tier: 2, summary: 'Qarabağın hava qapısı və Zəfər Yolunun başlanğıcı.' },
  { id: 'lacin', name: 'Laçın', regionId: 'serqi_zengezur', lat: 39.6392, lng: 46.5472, tier: 2, summary: 'Həkəri çayı kənarında ecazkar dağ şəhəri.' },
  { id: 'kelbecer', name: 'Kəlbəcər', regionId: 'serqi_zengezur', lat: 40.1066, lng: 46.0385, tier: 2, summary: 'İstisu bulaqları və Murovdağın əzəmətli zirvələri.' },
  { id: 'zengilan', name: 'Zəngilan', regionId: 'serqi_zengezur', lat: 39.0695, lng: 46.6524, tier: 2, summary: 'Çinar meşələri və müasir Ağalı kəndi.' },
  { id: 'cebrayil', name: 'Cəbrayıl', regionId: 'serqi_zengezur', lat: 39.3992, lng: 47.0267, tier: 2, summary: 'Tarixi Xudafərin körpülərinin diyarı.' },
  { id: 'qubadli', name: 'Qubadlı', regionId: 'serqi_zengezur', lat: 39.3444, lng: 46.5818, tier: 2, summary: 'Bərgüşad və Həkəri çaylarının qovşağı.' },
  { id: 'yevlax', name: 'Yevlax', regionId: 'merkezi_aran', lat: 40.6197, lng: 47.15, tier: 2, summary: 'Kür çayı sahilində ölkənin mühüm nəqliyyat qovşağı.' },
  { id: 'berde', name: 'Bərdə', regionId: 'qarabag', lat: 40.3744, lng: 47.1267, tier: 2, summary: 'Qədim Bərdə türbəsi və tarixi ticarət mərkəzi.' },
  { id: 'sirvan', name: 'Şirvan', regionId: 'sirvan_salyan', lat: 39.9378, lng: 48.9206, tier: 2, summary: 'Kür çayı üzərində enerji və sənaye mərkəzi.' },
  { id: 'salyan', name: 'Salyan', regionId: 'sirvan_salyan', lat: 39.5962, lng: 48.9848, tier: 2, summary: 'Şirvan Milli Parkına və Xəzər sahilinə açılan qapı.' },
  { id: 'astara', name: 'Astara', regionId: 'lenkeran_astara', lat: 38.456, lng: 48.875, tier: 2, summary: 'Cənub sərhədində subtropik liman və Yanarbulaq diyarı.' },
  { id: 'qazax', name: 'Qazax', regionId: 'qazax_tovuz', lat: 41.0925, lng: 45.3656, tier: 2, summary: 'Göyəzən dağı və qədim poeziya ənənəsi.' },
  { id: 'tovuz', name: 'Tovuz', regionId: 'qazax_tovuz', lat: 40.9925, lng: 45.6283, tier: 2, summary: 'Qərb bölgəsinin üzümlü və yaşıl yaylaq diyarı.' },
  { id: 'xacmaz', name: 'Xaçmaz', regionId: 'quba_xacmaz', lat: 41.4633, lng: 48.8056, tier: 2, summary: 'Nabran meşələri və şimal Xəzər sahili.' },
  { id: 'qusar', name: 'Qusar', regionId: 'quba_xacmaz', lat: 41.4275, lng: 48.4302, tier: 2, summary: 'Şahdağ dağ-xizək kompleksinə aparan dağ şəhəri.' },
  { id: 'ordubad', name: 'Ordubad', regionId: 'naxcivan', lat: 38.9096, lng: 46.0227, tier: 2, summary: 'Araz sahilində qədim memarlıq və məşhur limon bağları.' },

  // Tier 3: Visible from zoom >= 9
  { id: 'ismayilli', name: 'İsmayıllı', regionId: 'dagliq_sirvan', lat: 40.7849, lng: 48.1514, tier: 3, summary: 'Lahıc misgərləri, Basqal kəlağayısı və İvanovka.' },
  { id: 'balaken', name: 'Balakən', regionId: 'seki_zaqatala', lat: 41.726, lng: 46.4048, tier: 3, summary: 'Böyük Qafqazın şimal-qərb qapısı və təbiət qoruğu.' },
  { id: 'qax', name: 'Qax', regionId: 'seki_zaqatala', lat: 41.4183, lng: 46.9204, tier: 3, summary: 'İlisu şəlaləsi və qədim dağ kəndləri.' },
  { id: 'oguz', name: 'Oğuz', regionId: 'seki_zaqatala', lat: 41.0728, lng: 47.4653, tier: 3, summary: 'Xalxal şəlaləsi və təmiz dağ havası.' },
  { id: 'goycay', name: 'Göyçay', regionId: 'merkezi_aran', lat: 40.6531, lng: 47.7406, tier: 3, summary: 'Dünyaca məşhur nar bağları və Nar Bayramı.' },
  { id: 'sabirabad', name: 'Sabirabad', regionId: 'mil_mugan', lat: 40.0087, lng: 48.477, tier: 3, summary: 'Kür və Araz çaylarının qovuşduğu nöqtə — Suqovuşan.' },
  { id: 'masalli', name: 'Masallı', regionId: 'lenkeran_astara', lat: 39.0353, lng: 48.6654, tier: 3, summary: 'İstisu mineral bulaqları və Talış ətəkləri.' },
  { id: 'lerik', name: 'Lerik', regionId: 'lenkeran_astara', lat: 38.7739, lng: 48.4149, tier: 3, summary: 'Uzunömürlülər diyarı, buludların üstündə dağlar.' },
  { id: 'semkir', name: 'Şəmkir', regionId: 'qazax_tovuz', lat: 40.8297, lng: 46.0178, tier: 3, summary: 'Qədim Şəmkir qalası və müasir parkları.' },
  { id: 'serur', name: 'Şərur', regionId: 'naxcivan', lat: 39.5536, lng: 44.9846, tier: 3, summary: 'Naxçıvanın münbit düzənliyi və qədim yallı rəqsi diyarı.' },
  { id: 'culfa', name: 'Culfa', regionId: 'naxcivan', lat: 38.9539, lng: 45.6292, tier: 3, summary: 'Əlincə Qalası və Araz sahili.' },
  { id: 'terter', name: 'Tərtər', regionId: 'qarabag', lat: 40.342, lng: 46.9316, tier: 3, summary: 'Tərtər çayı sahilində Suqovuşana açılan yol.' },
];

let atlasCache: AzerbaijanAtlasGeo | null = null;
let atlasPromise: Promise<AzerbaijanAtlasGeo | null> | null = null;

export async function loadAzerbaijanAtlas(): Promise<AzerbaijanAtlasGeo | null> {
  if (atlasCache) return atlasCache;
  if (atlasPromise) return atlasPromise;
  atlasPromise = fetch('/geo/azerbaijan_atlas.json', { cache: 'force-cache' })
    .then((res) => (res.ok ? (res.json() as Promise<AzerbaijanAtlasGeo>) : null))
    .then((data) => {
      if (data && data.country?.features?.length) {
        atlasCache = data;
      }
      return data;
    })
    .catch(() => null)
    .finally(() => {
      atlasPromise = null;
    });
  return atlasPromise;
}
