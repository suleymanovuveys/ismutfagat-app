// Verified real Baku Metro operational network (27 stations across 3 lines).
// Coordinates pulled directly from live OpenStreetMap station nodes.

export type MetroLineId = 'red' | 'green' | 'purple';

export interface BakuMetroLine {
  id: MetroLineId;
  code: string;
  nameAz: string;
  color: string;
  colorDim: string;
  segments: string[][]; // arrays of station IDs in running order
}

export interface BakuMetroStation {
  id: string;
  nameAz: string;
  nameEn: string;
  lat: number;
  lng: number;
  lines: MetroLineId[];
  district: string;
  opened: string;
  transfers?: string[]; // station IDs reachable by foot transfer
  note?: string;
}

export const BAKU_METRO_LINES: Record<MetroLineId, BakuMetroLine> = {
  red: {
    id: 'red',
    code: 'M1',
    nameAz: 'Qırmızı xətt',
    color: '#ef4444',
    colorDim: 'rgba(239, 68, 68, 0.25)',
    segments: [
      [
        'icheri-sheher',
        'sahil',
        '28-may',
        'ganjlik',
        'nariman-narimanov',
        'ulduz',
        'koroglu',
        'qara-qarayev',
        'neftchilar',
        'xalqlar-dostlugu',
        'ahmadli',
        'hazi-aslanov',
      ],
      ['nariman-narimanov', 'bakmil'],
    ],
  },
  green: {
    id: 'green',
    code: 'M2',
    nameAz: 'Yaşıl xətt',
    color: '#22c55e',
    colorDim: 'rgba(34, 197, 94, 0.25)',
    segments: [
      [
        'darnagul',
        'azadliq-prospekti',
        'nasimi',
        'memar-ajami',
        '20-yanvar',
        'inshaatchilar',
        'elmler-akademiyasi',
        'nizami',
        '28-may',
      ],
      ['jafar-jabbarli', 'shah-ismayil-xetai'],
    ],
  },
  purple: {
    id: 'purple',
    code: 'M3',
    nameAz: 'Bənövşəyi xətt',
    color: '#a855f7',
    colorDim: 'rgba(168, 85, 247, 0.25)',
    segments: [['xocasan', 'avtovagzal', 'memar-ajami-2', '8-noyabr']],
  },
};

export const BAKU_METRO_STATIONS: BakuMetroStation[] = [
  // M1 Red Line (13 stations)
  {
    id: 'icheri-sheher',
    nameAz: 'İçərişəhər',
    nameEn: 'Icherisheher',
    lat: 40.36596,
    lng: 49.83165,
    lines: ['red'],
    district: 'Səbail rayonu',
    opened: '1967',
    note: 'Tarixi İçərişəhər və Qız Qalasına yaxın son stansiya.',
  },
  {
    id: 'sahil',
    nameAz: 'Sahil',
    nameEn: 'Sahil',
    lat: 40.37173,
    lng: 49.84457,
    lines: ['red'],
    district: 'Səbail rayonu',
    opened: '1967',
    note: 'Dənizkənarı Bulvar və Fəvvarələr meydanına çıxış.',
  },
  {
    id: '28-may',
    nameAz: '28 May',
    nameEn: '28 May',
    lat: 40.37986,
    lng: 49.84864,
    lines: ['red', 'green'],
    district: 'Nəsimi rayonu',
    opened: '1967',
    transfers: ['jafar-jabbarli'],
    note: 'Əsas keçid qovşağı: Qırmızı və Yaşıl xətlər, Bakı Dəmiryol Vağzalı.',
  },
  {
    id: 'ganjlik',
    nameAz: 'Gənclik',
    nameEn: 'Ganjlik',
    lat: 40.39988,
    lng: 49.85096,
    lines: ['red'],
    district: 'Nərimanov rayonu',
    opened: '1967',
    note: 'Tofiq Bəhramov stadionu və Atatürk parkına yaxın.',
  },
  {
    id: 'nariman-narimanov',
    nameAz: 'Nəriman Nərimanov',
    nameEn: 'Nariman Narimanov',
    lat: 40.40282,
    lng: 49.87064,
    lines: ['red'],
    district: 'Nərimanov rayonu',
    opened: '1967',
    note: 'Bakmil şaxəsinə ayrılma stansiyası.',
  },
  {
    id: 'bakmil',
    nameAz: 'Bakmil',
    nameEn: 'Bakmil',
    lat: 40.41414,
    lng: 49.8788,
    lines: ['red'],
    district: 'Nərimanov rayonu',
    opened: '1979',
    note: 'Yerüstü depo stansiyası (Nəriman Nərimanov xətt qolu).',
  },
  {
    id: 'ulduz',
    nameAz: 'Ulduz',
    nameEn: 'Ulduz',
    lat: 40.41496,
    lng: 49.89143,
    lines: ['red'],
    district: 'Nərimanov rayonu',
    opened: '1970',
    note: 'Şərq sənaye və yaşayış zonası.',
  },
  {
    id: 'koroglu',
    nameAz: 'Koroğlu',
    nameEn: 'Koroglu',
    lat: 40.42086,
    lng: 49.91809,
    lines: ['red'],
    district: 'Nizami rayonu',
    opened: '1972',
    note: 'Hava limanı yolu və əsas şəhərlərarası nəqliyyat qovşağı.',
  },
  {
    id: 'qara-qarayev',
    nameAz: 'Qara Qarayev',
    nameEn: 'Gara Garayev',
    lat: 40.41761,
    lng: 49.93396,
    lines: ['red'],
    district: 'Nizami rayonu',
    opened: '1972',
    note: 'Nizami rayonunun mərkəzi yaşayış və ticarət nöqtəsi.',
  },
  {
    id: 'neftchilar',
    nameAz: 'Neftçilər',
    nameEn: 'Neftchilar',
    lat: 40.41116,
    lng: 49.94257,
    lines: ['red'],
    district: 'Nizami rayonu',
    opened: '1972',
    note: 'Qara Qarayev prospekti və 8-ci kilometr ərazisi.',
  },
  {
    id: 'xalqlar-dostlugu',
    nameAz: 'Xalqlar Dostluğu',
    nameEn: 'Halglar Dostlugu',
    lat: 40.39689,
    lng: 49.95299,
    lines: ['red'],
    district: 'Xətai / Nizami',
    opened: '1989',
    note: 'Böyük yaşayış massivi və park ətrafı stansiya.',
  },
  {
    id: 'ahmadli',
    nameAz: 'Əhmədli',
    nameEn: 'Ahmadli',
    lat: 40.38556,
    lng: 49.95395,
    lines: ['red'],
    district: 'Xətai rayonu',
    opened: '1989',
    note: 'Əhmədli qəsəbəsi və Məhəmməd Hadi küçəsi.',
  },
  {
    id: 'hazi-aslanov',
    nameAz: 'Həzi Aslanov',
    nameEn: 'Hazi Aslanov',
    lat: 40.37304,
    lng: 49.95357,
    lines: ['red'],
    district: 'Xətai rayonu',
    opened: '2002',
    note: 'Qırmızı xəttin cənub-şərq son stansiyası.',
  },

  // M2 Green Line (10 stations)
  {
    id: 'darnagul',
    nameAz: 'Dərnəgül',
    nameEn: 'Darnagul',
    lat: 40.42544,
    lng: 49.86179,
    lines: ['green'],
    district: 'Binəqədi rayonu',
    opened: '2011',
    note: 'Yaşıl xəttin şimal son stansiyası.',
  },
  {
    id: 'azadliq-prospekti',
    nameAz: 'Azadlıq prospekti',
    nameEn: 'Azadlig Prospekti',
    lat: 40.42598,
    lng: 49.84293,
    lines: ['green'],
    district: 'Binəqədi rayonu',
    opened: '2009',
    note: '8-ci mikrorayon və Azadlıq prospekti.',
  },
  {
    id: 'nasimi',
    nameAz: 'Nəsimi',
    nameEn: 'Nasimi',
    lat: 40.42452,
    lng: 49.82515,
    lines: ['green'],
    district: 'Binəqədi rayonu',
    opened: '2008',
    note: '6-cı və 9-cu mikrorayonlara rahat çıxış.',
  },
  {
    id: 'memar-ajami',
    nameAz: 'Memar Əcəmi',
    nameEn: 'Memar Ajami',
    lat: 40.41068,
    lng: 49.81391,
    lines: ['green'],
    district: 'Nəsimi rayonu',
    opened: '1985',
    transfers: ['memar-ajami-2'],
    note: 'Bənövşəyi xətt (M3) ilə birbaşa keçid qovşağı.',
  },
  {
    id: '20-yanvar',
    nameAz: '20 Yanvar',
    nameEn: '20 Yanvar',
    lat: 40.40418,
    lng: 49.80768,
    lines: ['green'],
    district: 'Yasamal rayonu',
    opened: '1985',
    note: 'Sumqayıt və qərb istiqamətinə əsas yol qovşağı.',
  },
  {
    id: 'inshaatchilar',
    nameAz: 'İnşaatçılar',
    nameEn: 'Inshaatchilar',
    lat: 40.38908,
    lng: 49.80231,
    lines: ['green'],
    district: 'Yasamal rayonu',
    opened: '1985',
    note: 'Yasamal yaşayış massivi və Şərifzadə küçəsi.',
  },
  {
    id: 'elmler-akademiyasi',
    nameAz: 'Elmlər Akademiyası',
    nameEn: 'Elmler Akademiyasi',
    lat: 40.37511,
    lng: 49.8155,
    lines: ['green'],
    district: 'Yasamal rayonu',
    opened: '1985',
    note: 'BDU, AMEA və Hüseyn Cavid parkı yaxınlığında.',
  },
  {
    id: 'nizami',
    nameAz: 'Nizami',
    nameEn: 'Nizami Ganjavi',
    lat: 40.37927,
    lng: 49.83003,
    lines: ['green'],
    district: 'Yasamal rayonu',
    opened: '1976',
    note: 'Nizami Gəncəvi mozaikaları ilə məşhur mərkəzi stansiya.',
  },
  {
    id: 'jafar-jabbarli',
    nameAz: 'Cəfər Cabbarlı',
    nameEn: 'Jafar Jabbarly',
    lat: 40.37965,
    lng: 49.84895,
    lines: ['green'],
    district: 'Nəsimi rayonu',
    opened: '1993',
    transfers: ['28-may'],
    note: '28 May stansiyası ilə keçid · Şah İsmayıl Xətai şatlı.',
  },
  {
    id: 'shah-ismayil-xetai',
    nameAz: 'Şah İsmayıl Xətai',
    nameEn: 'Shah Ismail Khatai',
    lat: 40.38326,
    lng: 49.87214,
    lines: ['green'],
    district: 'Xətai rayonu',
    opened: '1968',
    note: 'Xətai rayonu və Ağ Şəhər istiqamətinə yaxın.',
  },

  // M3 Purple Line (4 stations)
  {
    id: 'xocasan',
    nameAz: 'Xocəsən',
    nameEn: 'Khojasan',
    lat: 40.42119,
    lng: 49.77897,
    lines: ['purple'],
    district: 'Binəqədi rayonu',
    opened: '2022',
    note: 'Bənövşəyi xəttin yerüstü depo stansiyası.',
  },
  {
    id: 'avtovagzal',
    nameAz: 'Avtovağzal',
    nameEn: 'Avtovagzal',
    lat: 40.42151,
    lng: 49.79522,
    lines: ['purple'],
    district: 'Binəqədi rayonu',
    opened: '2016',
    note: 'Bakı Beynəlxalq Avtovağzal Kompleksi.',
  },
  {
    id: 'memar-ajami-2',
    nameAz: 'Memar Əcəmi (M3)',
    nameEn: 'Memar Ajami (Line 3)',
    lat: 40.41048,
    lng: 49.81245,
    lines: ['purple'],
    district: 'Nəsimi rayonu',
    opened: '2016',
    transfers: ['memar-ajami'],
    note: 'Yaşıl xətt (M2) ilə birbaşa keçid qovşağı.',
  },
  {
    id: '8-noyabr',
    nameAz: '8 Noyabr',
    nameEn: '8 Noyabr',
    lat: 40.40187,
    lng: 49.82051,
    lines: ['purple'],
    district: 'Nəsimi rayonu',
    opened: '2021',
    note: 'Müasir Bənövşəyi xətt stansiyası (Ceyhun Səlimov küçəsi).',
  },
];

export function getMetroStationById(id: string): BakuMetroStation | undefined {
  return BAKU_METRO_STATIONS.find((s) => s.id === id);
}

export function buildMetroLinesGeoJSON() {
  const features: Array<{
    type: 'Feature';
    properties: { lineId: MetroLineId; code: string; nameAz: string; color: string };
    geometry: { type: 'LineString'; coordinates: Array<[number, number]> };
  }> = [];

  (Object.values(BAKU_METRO_LINES) as BakuMetroLine[]).forEach((line) => {
    line.segments.forEach((seg) => {
      const coords: Array<[number, number]> = [];
      seg.forEach((stId) => {
        const st = getMetroStationById(stId);
        if (st) coords.push([st.lng, st.lat]);
      });
      if (coords.length >= 2) {
        features.push({
          type: 'Feature',
          properties: {
            lineId: line.id,
            code: line.code,
            nameAz: line.nameAz,
            color: line.color,
          },
          geometry: { type: 'LineString', coordinates: coords },
        });
      }
    });
  });

  // Add subtle dashed transfer connectors between interchange pairs
  const transferPairs: Array<[string, string]> = [
    ['28-may', 'jafar-jabbarli'],
    ['memar-ajami', 'memar-ajami-2'],
  ];
  const transferFeatures = transferPairs
    .map(([a, b]) => {
      const sa = getMetroStationById(a);
      const sb = getMetroStationById(b);
      if (!sa || !sb) return null;
      return {
        type: 'Feature' as const,
        properties: { transfer: true },
        geometry: {
          type: 'LineString' as const,
          coordinates: [
            [sa.lng, sa.lat],
            [sb.lng, sb.lat],
          ],
        },
      };
    })
    .filter((f): f is NonNullable<typeof f> => Boolean(f));

  return {
    lines: { type: 'FeatureCollection' as const, features },
    transfers: { type: 'FeatureCollection' as const, features: transferFeatures },
  };
}

export function buildMetroStationsGeoJSON() {
  return {
    type: 'FeatureCollection' as const,
    features: BAKU_METRO_STATIONS.map((st) => {
      const primaryLine = BAKU_METRO_LINES[st.lines[0]];
      const isTransfer = Boolean(st.transfers && st.transfers.length > 0);
      return {
        type: 'Feature' as const,
        properties: {
          id: st.id,
          nameAz: st.nameAz,
          nameEn: st.nameEn,
          lineId: st.lines[0],
          lineCode: st.lines.map((l) => BAKU_METRO_LINES[l].code).join(' / '),
          color: primaryLine.color,
          isTransfer: isTransfer ? 1 : 0,
        },
        geometry: {
          type: 'Point' as const,
          coordinates: [st.lng, st.lat] as [number, number],
        },
      };
    }),
  };
}

function haversineMetersLocal(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function findNearestMetroStation(
  lat: number,
  lng: number,
  maxDistanceMeters = 18_000
): { station: BakuMetroStation; distanceMeters: number } | null {
  let best: BakuMetroStation | null = null;
  let bestDist = Infinity;
  for (const st of BAKU_METRO_STATIONS) {
    const d = haversineMetersLocal(lat, lng, st.lat, st.lng);
    if (d < bestDist) {
      bestDist = d;
      best = st;
    }
  }
  if (!best || bestDist > maxDistanceMeters) return null;
  return { station: best, distanceMeters: bestDist };
}

export interface MetroRouteLeg {
  kind: 'ride' | 'transfer';
  lineId?: MetroLineId;
  lineCode?: string;
  lineColor?: string;
  lineNameAz?: string;
  from: BakuMetroStation;
  to: BakuMetroStation;
  stops: BakuMetroStation[];
}

export interface MetroRoutePlan {
  fromWalkMeters: number;
  toWalkMeters: number;
  originStation: BakuMetroStation;
  destStation: BakuMetroStation;
  stopsCount: number;
  transfersCount: number;
  estimatedMinutes: number;
  legs: MetroRouteLeg[];
  coordinates: Array<[number, number]>; // [lng, lat]
}

interface GraphEdge {
  to: string;
  kind: 'ride' | 'transfer';
  lineId?: MetroLineId;
  weight: number;
}

function buildMetroGraph(): Map<string, GraphEdge[]> {
  const adj = new Map<string, GraphEdge[]>();
  const addEdge = (a: string, b: string, kind: 'ride' | 'transfer', lineId?: MetroLineId, weight = 1) => {
    if (!adj.has(a)) adj.set(a, []);
    adj.get(a)!.push({ to: b, kind, lineId, weight });
  };

  (Object.values(BAKU_METRO_LINES) as BakuMetroLine[]).forEach((line) => {
    line.segments.forEach((seg) => {
      for (let i = 0; i < seg.length - 1; i++) {
        addEdge(seg[i], seg[i + 1], 'ride', line.id, 1);
        addEdge(seg[i + 1], seg[i], 'ride', line.id, 1);
      }
    });
  });

  BAKU_METRO_STATIONS.forEach((st) => {
    (st.transfers || []).forEach((targetId) => {
      addEdge(st.id, targetId, 'transfer', undefined, 2.2);
    });
  });

  return adj;
}

export function planBakuMetroRoute(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number
): MetroRoutePlan | null {
  const nearFrom = findNearestMetroStation(fromLat, fromLng, 15_000);
  const nearTo = findNearestMetroStation(toLat, toLng, 15_000);
  if (!nearFrom || !nearTo) return null;
  if (nearFrom.station.id === nearTo.station.id) return null;

  const adj = buildMetroGraph();
  const dist = new Map<string, number>();
  const prev = new Map<string, { node: string; edge: GraphEdge }>();
  const visited = new Set<string>();
  const queue: Array<{ id: string; cost: number }> = [{ id: nearFrom.station.id, cost: 0 }];
  dist.set(nearFrom.station.id, 0);

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift()!;
    if (visited.has(cur.id)) continue;
    visited.add(cur.id);
    if (cur.id === nearTo.station.id) break;

    for (const edge of adj.get(cur.id) || []) {
      const nextCost = cur.cost + edge.weight;
      if (nextCost < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, nextCost);
        prev.set(edge.to, { node: cur.id, edge });
        queue.push({ id: edge.to, cost: nextCost });
      }
    }
  }

  if (!prev.has(nearTo.station.id)) return null;

  const steps: Array<{ from: BakuMetroStation; to: BakuMetroStation; edge: GraphEdge }> = [];
  let cursor = nearTo.station.id;
  while (cursor !== nearFrom.station.id) {
    const p = prev.get(cursor);
    if (!p) break;
    const fromSt = getMetroStationById(p.node)!;
    const toSt = getMetroStationById(cursor)!;
    steps.unshift({ from: fromSt, to: toSt, edge: p.edge });
    cursor = p.node;
  }

  // Group consecutive steps of same line into clean legs
  const legs: MetroRouteLeg[] = [];
  for (const st of steps) {
    const last = legs[legs.length - 1];
    if (st.edge.kind === 'transfer') {
      legs.push({ kind: 'transfer', from: st.from, to: st.to, stops: [st.from, st.to] });
    } else if (last && last.kind === 'ride' && last.lineId === st.edge.lineId) {
      last.to = st.to;
      last.stops.push(st.to);
    } else {
      const line = st.edge.lineId ? BAKU_METRO_LINES[st.edge.lineId] : undefined;
      legs.push({
        kind: 'ride',
        lineId: st.edge.lineId,
        lineCode: line?.code,
        lineColor: line?.color,
        lineNameAz: line?.nameAz,
        from: st.from,
        to: st.to,
        stops: [st.from, st.to],
      });
    }
  }

  const stopsCount = steps.filter((s) => s.edge.kind === 'ride').length;
  const transfersCount = legs.filter((l) => l.kind === 'transfer').length;
  const walkMinutes = Math.round((nearFrom.distanceMeters + nearTo.distanceMeters) / 78);
  const rideMinutes = Math.round(stopsCount * 2.3 + transfersCount * 4);

  const coordinates: Array<[number, number]> = [
    [fromLng, fromLat],
    [nearFrom.station.lng, nearFrom.station.lat],
    ...steps.map((s) => [s.to.lng, s.to.lat] as [number, number]),
    [toLng, toLat],
  ];

  return {
    fromWalkMeters: nearFrom.distanceMeters,
    toWalkMeters: nearTo.distanceMeters,
    originStation: nearFrom.station,
    destStation: nearTo.station,
    stopsCount,
    transfersCount,
    estimatedMinutes: Math.max(3, walkMinutes + rideMinutes),
    legs,
    coordinates,
  };
}
