import type * as maplibregl from 'maplibre-gl';
import type { StyleSpecification } from 'maplibre-gl';
import {
  buildMetroLinesGeoJSON,
  buildMetroStationsGeoJSON,
} from './bakuMetroData';

export type UMapTheme = 'drone' | 'obsidian' | 'alabaster' | 'relief' | 'satellite';

export interface UMapThemeMeta {
  id: UMapTheme;
  label: string;
  desc: string;
  styleUrl: string;
  swatch: string;
}

export const U_MAP_THEMES: Record<UMapTheme, UMapThemeMeta> = {
  drone: {
    id: 'drone',
    label: 'Bakı Dron 3D',
    desc: 'Real peyk + 3D binalar və Bakı abidələri',
    styleUrl: 'internal:drone',
    swatch: 'linear-gradient(135deg,#0c2135 0%,#1f4b6e 48%,#c4b59d 100%)',
  },
  obsidian: {
    id: 'obsidian',
    label: 'Gecə 3D',
    desc: 'Qara, ağ və gümüşü memarlıq görünüşü',
    styleUrl: 'https://tiles.openfreemap.org/styles/dark',
    swatch: 'linear-gradient(135deg,#07080a 0%,#1f242d 55%,#7a8494 100%)',
  },
  alabaster: {
    id: 'alabaster',
    label: 'Gündüz 3D',
    desc: 'Açıq ağ və platin gündüz rejimi',
    styleUrl: 'https://tiles.openfreemap.org/styles/positron',
    swatch: 'linear-gradient(135deg,#f8fafc 0%,#d7dde5 55%,#7b8794 100%)',
  },
  relief: {
    id: 'relief',
    label: 'Relyef 3D',
    desc: 'Dağ zirvələri və topoqrafik yüksəklik',
    styleUrl: 'https://tiles.openfreemap.org/styles/dark',
    swatch: 'linear-gradient(135deg,#111419 0%,#4b5563 52%,#e5e7eb 100%)',
  },
  satellite: {
    id: 'satellite',
    label: 'Peyk 3D',
    desc: 'Real peyk fotosu və 3D relyef',
    styleUrl: 'internal:satellite',
    swatch: 'linear-gradient(135deg,#0c2233 0%,#1d4b4a 48%,#6b7c59 100%)',
  },
};

export const TERRARIUM_DEM_URL =
  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

export interface AzGeoAtlas {
  country?: GeoJSON.FeatureCollection;
  districts?: GeoJSON.FeatureCollection;
  caspian?: GeoJSON.FeatureCollection | GeoJSON.Feature;
}

const cachedStyleMap = new Map<string, StyleSpecification>();

function buildSatelliteStyle(): StyleSpecification {
  return {
    version: 8,
    name: 'U xəritə Peyk 3D',
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      'esri-world-imagery': {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: 'Esri, Maxar, Earthstar Geographics',
      },
      'esri-world-labels': {
        type: 'raster',
        tiles: [
          'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 19,
      },
    },
    layers: [
      {
        id: 'u-satellite-bg',
        type: 'background',
        paint: { 'background-color': '#070a0f' },
      },
      {
        id: 'u-satellite-imagery',
        type: 'raster',
        source: 'esri-world-imagery',
        paint: {
          'raster-opacity': 1,
          'raster-fade-duration': 180,
        },
      },
      {
        id: 'u-satellite-labels',
        type: 'raster',
        source: 'esri-world-labels',
        paint: {
          'raster-opacity': 0.85,
          'raster-fade-duration': 180,
        },
      },
    ],
  };
}

function buildDroneStyle(): StyleSpecification {
  return {
    version: 8,
    name: 'U xəritə Bakı Dron 3D',
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      'esri-world-imagery': {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: 'Esri, Maxar, Earthstar Geographics, OpenFreeMap',
      },
      openmaptiles: {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet',
      },
      'esri-world-labels': {
        type: 'raster',
        tiles: [
          'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 19,
      },
    },
    layers: [
      {
        id: 'u-drone-bg',
        type: 'background',
        paint: { 'background-color': '#08131f' },
      },
      {
        id: 'u-drone-imagery',
        type: 'raster',
        source: 'esri-world-imagery',
        paint: {
          'raster-opacity': 1,
          'raster-contrast': 0.08,
          'raster-saturation': 0.06,
          'raster-fade-duration': 180,
        },
      },
      {
        id: 'u-drone-labels',
        type: 'raster',
        source: 'esri-world-labels',
        maxzoom: 14,
        paint: {
          'raster-opacity': 0.72,
          'raster-fade-duration': 180,
        },
      },
    ],
  };
}

export async function fetchBaseStyle(theme: UMapTheme): Promise<StyleSpecification> {
  if (theme === 'drone') {
    return buildDroneStyle();
  }
  if (theme === 'satellite') {
    return buildSatelliteStyle();
  }
  const url = U_MAP_THEMES[theme].styleUrl;
  const cached = cachedStyleMap.get(url);
  if (cached) return structuredClone(cached);
  const res = await fetch(url);
  if (!res.ok) throw new Error('Map style failed to load');
  const style = (await res.json()) as StyleSpecification;
  cachedStyleMap.set(url, style);
  return structuredClone(style);
}

/**
 * Applies U xəritə's original black/white/silver visual treatment,
 * 3D extruded buildings, and subtle 3D terrain elevation to a MapLibre style.
 */
export function applyUMapIdentity(
  map: maplibregl.Map,
  theme: UMapTheme,
  terrainEnabled: boolean
) {
  if (!map.getStyle()) return;
  const isLight = theme === 'alabaster';
  const isRelief = theme === 'relief';

  // 1. Add real 3D DEM terrain elevation source (AWS Terrarium public elevation tiles)
  if (!map.getSource('u-terrain-dem')) {
    map.addSource('u-terrain-dem', {
      type: 'raster-dem',
      tiles: [TERRARIUM_DEM_URL],
      tileSize: 256,
      maxzoom: 14,
      encoding: 'terrarium',
    });
  }

  // Smooth monochrome hillshade layer for mountain depth (skip heavy shadow tint on real satellite)
  const isDrone = theme === 'drone';
  const isSatellite = theme === 'satellite' || isDrone;
  if (!isSatellite) {
    if (!map.getLayer('u-hillshade')) {
      const firstSymbol = findFirstSymbolLayerId(map);
      map.addLayer(
        {
          id: 'u-hillshade',
          type: 'hillshade',
          source: 'u-terrain-dem',
          paint: {
            'hillshade-exaggeration': isRelief ? 0.68 : isLight ? 0.24 : 0.28,
            'hillshade-shadow-color': isLight ? '#64748b' : '#020305',
            'hillshade-highlight-color': isLight ? '#ffffff' : isRelief ? '#cbd5e1' : '#525c6b',
            'hillshade-accent-color': isLight ? '#94a3b8' : '#1e242e',
            'hillshade-illumination-direction': 315,
          },
        },
        firstSymbol
      );
    } else {
      map.setPaintProperty(
        'u-hillshade',
        'hillshade-exaggeration',
        isRelief ? 0.68 : isLight ? 0.24 : 0.28
      );
    }
  }

  if (terrainEnabled) {
    try {
      map.setTerrain({
        source: 'u-terrain-dem',
        exaggeration: isRelief ? 1.65 : isSatellite ? 1.4 : 1.15,
      });
    } catch {
      // Some software WebGL contexts restrict terrain mesh compilation
    }
  } else {
    map.setTerrain(null);
  }

  // 2. Crisp atmospheric sky/horizon for drone & 3D depth
  try {
    map.setSky({
      'sky-color': isDrone ? '#173859' : isLight ? '#d8e0e9' : '#050608',
      'sky-horizon-blend': isDrone ? 0.58 : 0.5,
      'horizon-color': isDrone ? '#b9c9d8' : isLight ? '#e8edf2' : '#141922',
      'horizon-fog-blend': isDrone ? 0.48 : 0.5,
      'fog-color': isDrone ? '#9db4c7' : isLight ? '#e8edf2' : '#090b0f',
      'fog-ground-blend': isDrone ? 0.35 : 0.5,
    });
  } catch {
    // older GPU ignore
  }

  // 3. Upgrade 2D building footprints into true architectural 3D extrusions
  const hasOpenMapTiles = Boolean(map.getSource('openmaptiles'));
  if (hasOpenMapTiles && !map.getLayer('u-3d-buildings')) {
    // Hide flat building layer for clean depth if present
    if (map.getLayer('building')) {
      try {
        map.setPaintProperty('building', 'fill-opacity', 0.12);
      } catch {
        // ignore
      }
    }

    const labelAnchor = findFirstSymbolLayerId(map);
    map.addLayer(
      {
        id: 'u-3d-buildings',
        source: 'openmaptiles',
        'source-layer': 'building',
        filter: ['all', ['!=', ['get', 'hide_3d'], true]],
        type: 'fill-extrusion',
        minzoom: isDrone ? 11.8 : 12.2,
        paint: {
          'fill-extrusion-color': isDrone
            ? [
                'interpolate',
                ['linear'],
                ['coalesce', ['get', 'render_height'], 10],
                0,
                '#d7cbb8',
                16,
                '#cbbda6',
                34,
                '#b5c0c9',
                70,
                '#7e95ad',
                130,
                '#4e6f91',
                200,
                '#345170',
              ]
            : isLight
            ? [
                'interpolate',
                ['linear'],
                ['coalesce', ['get', 'render_height'], 8],
                0,
                '#e2e6ec',
                20,
                '#c8cfd8',
                60,
                '#9ea7b4',
                140,
                '#6d7785',
              ]
            : [
                'interpolate',
                ['linear'],
                ['coalesce', ['get', 'render_height'], 8],
                0,
                '#171a20',
                20,
                '#252a33',
                60,
                '#3c4452',
                140,
                '#647082',
                220,
                '#94a0b2',
              ],
          'fill-extrusion-height': [
            'interpolate',
            ['linear'],
            ['zoom'],
            isDrone ? 11.8 : 12.2,
            0,
            isDrone ? 13.0 : 13.2,
            ['coalesce', ['get', 'render_height'], 10],
          ],
          'fill-extrusion-base': [
            'interpolate',
            ['linear'],
            ['zoom'],
            isDrone ? 11.8 : 12.2,
            0,
            isDrone ? 13.0 : 13.2,
            ['coalesce', ['get', 'render_min_height'], 0],
          ],
          'fill-extrusion-opacity': isDrone ? 0.9 : 0.88,
          'fill-extrusion-vertical-gradient': true,
        },
      },
      labelAnchor
    );
  }

  // 4. Add iconic Baku architectural 3D landmark towers for drone realism
  attachBakuDroneLandmarks(map);
}

function makeCirclePolygon(lng: number, lat: number, radiusM: number, sides = 16): [number, number][] {
  const pts: [number, number][] = [];
  const dLat = radiusM / 111320;
  const dLng = radiusM / (111320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    pts.push([lng + Math.cos(a) * dLng, lat + Math.sin(a) * dLat]);
  }
  return pts;
}

function makeRectPolygon(
  lng: number,
  lat: number,
  halfW: number,
  halfH: number,
  angleDeg = 0
): [number, number][] {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const latScale = 111320;
  const lngScale = 111320 * Math.cos((lat * Math.PI) / 180);
  const corners = [
    [-halfW, -halfH],
    [halfW, -halfH],
    [halfW, halfH],
    [-halfW, halfH],
    [-halfW, -halfH],
  ];
  return corners.map(([x, y]) => {
    const rx = x * cos - y * sin;
    const ry = x * sin + y * cos;
    return [lng + rx / lngScale, lat + ry / latScale];
  });
}

function attachBakuDroneLandmarks(map: maplibregl.Map) {
  if (!map.getStyle()) return;
  if (map.getSource('u-baku-landmarks')) return;

  const landmarks: Array<{
    name: string;
    height: number;
    color: string;
    center: [number, number];
    ring: [number, number][];
  }> = [
    // Alov Qüllələri (Flame Towers) — 3 iconic towers on Baku skyline ridge
    {
      name: 'Alov Qülləsi I',
      height: 182,
      color: '#1e426e',
      center: [49.82665, 40.35965],
      ring: makeCirclePolygon(49.82665, 40.35965, 22, 12),
    },
    {
      name: 'Alov Qülləsi II',
      height: 165,
      color: '#255285',
      center: [49.82735, 40.36005],
      ring: makeCirclePolygon(49.82735, 40.36005, 19, 12),
    },
    {
      name: 'Alov Qülləsi III',
      height: 161,
      color: '#1b3b61',
      center: [49.82715, 40.3591],
      ring: makeCirclePolygon(49.82715, 40.3591, 18, 12),
    },
    // Qız Qalası (Maiden Tower)
    {
      name: 'Qız Qalası',
      height: 30,
      color: '#d6bc92',
      center: [49.8372, 40.3661],
      ring: makeCirclePolygon(49.8372, 40.3661, 14, 18),
    },
    // Bakı Kristal Zalı (Crystal Hall)
    {
      name: 'Kristal Zal',
      height: 34,
      color: '#9db1c4',
      center: [49.8492, 40.3441],
      ring: makeCirclePolygon(49.8492, 40.3441, 76, 8),
    },
    // Heydər Əliyev Mərkəzi
    {
      name: 'Heydər Əliyev Mərkəzi',
      height: 57,
      color: '#f1f3f5',
      center: [49.8678, 40.3958],
      ring: makeRectPolygon(49.8678, 40.3958, 62, 34, -22),
    },
    // SOCAR Tower
    {
      name: 'SOCAR Tower',
      height: 209,
      color: '#2c5b8c',
      center: [49.8742, 40.3976],
      ring: makeRectPolygon(49.8742, 40.3976, 26, 18, 15),
    },
    // Port Baku Towers
    {
      name: 'Port Baku Tower I',
      height: 145,
      color: '#889bb0',
      center: [49.8603, 40.3765],
      ring: makeRectPolygon(49.8603, 40.3765, 22, 16, -32),
    },
    {
      name: 'Port Baku Tower II',
      height: 120,
      color: '#94a7ba',
      center: [49.8594, 40.3769],
      ring: makeRectPolygon(49.8594, 40.3769, 20, 15, -32),
    },
    // Crescent Tower
    {
      name: 'Crescent Tower',
      height: 166,
      color: '#5c84ad',
      center: [49.8576, 40.3736],
      ring: makeRectPolygon(49.8576, 40.3736, 28, 15, -38),
    },
    // Bakı TV Qülləsi
    {
      name: 'Bakı TV Qülləsi',
      height: 310,
      color: '#c8d2dc',
      center: [49.8235, 40.3511],
      ring: makeCirclePolygon(49.8235, 40.3511, 13, 14),
    },
  ];

  map.addSource('u-baku-landmarks', {
    type: 'geojson',
    data: {
      type: 'FeatureCollection',
      features: landmarks.map((l) => ({
        type: 'Feature',
        properties: { name: l.name, height: l.height, color: l.color },
        geometry: { type: 'Polygon', coordinates: [l.ring] },
      })),
    },
  });

  map.addSource('u-baku-landmark-labels', {
    type: 'geojson',
    data: {
      type: 'FeatureCollection',
      features: landmarks.map((l) => ({
        type: 'Feature',
        properties: { name: l.name },
        geometry: { type: 'Point', coordinates: l.center },
      })),
    },
  });

  map.addLayer({
    id: 'u-baku-landmarks-3d',
    type: 'fill-extrusion',
    source: 'u-baku-landmarks',
    minzoom: 11,
    paint: {
      'fill-extrusion-color': ['get', 'color'],
      'fill-extrusion-height': [
        'interpolate',
        ['linear'],
        ['zoom'],
        11,
        0,
        12.4,
        ['get', 'height'],
      ],
      'fill-extrusion-base': 0,
      'fill-extrusion-opacity': 0.96,
      'fill-extrusion-vertical-gradient': true,
    },
  });

  map.addLayer({
    id: 'u-baku-landmarks-label',
    type: 'symbol',
    source: 'u-baku-landmark-labels',
    minzoom: 12.2,
    layout: {
      'text-field': ['get', 'name'],
      'text-font': ['Noto Sans Regular'],
      'text-size': 11,
      'text-offset': [0, -0.8],
      'text-anchor': 'bottom',
      'text-optional': true,
    },
    paint: {
      'text-color': '#ffffff',
      'text-halo-color': 'rgba(7,12,20,0.9)',
      'text-halo-width': 1.8,
    },
  });
}

/**
 * Adds official Azerbaijan borders and faint rayon/district outlines from our bundled GeoJSON.
 */
export function attachAzerbaijanGeoOverlays(
  map: maplibregl.Map,
  atlas: AzGeoAtlas,
  theme: UMapTheme
) {
  const isLight = theme === 'alabaster';
  const labelAnchor = findFirstSymbolLayerId(map);

  if (atlas.districts && !map.getSource('u-az-districts')) {
    map.addSource('u-az-districts', {
      type: 'geojson',
      data: atlas.districts,
    });
    map.addLayer(
      {
        id: 'u-az-districts-line',
        type: 'line',
        source: 'u-az-districts',
        maxzoom: 11.5,
        paint: {
          'line-color': isLight ? 'rgba(15,23,42,0.22)' : 'rgba(226,232,240,0.22)',
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.5, 9, 1.1],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.65, 10, 0.45, 11.5, 0],
        },
      },
      labelAnchor
    );
  }

  if (atlas.country && !map.getSource('u-az-country')) {
    map.addSource('u-az-country', {
      type: 'geojson',
      data: atlas.country,
    });
    map.addLayer(
      {
        id: 'u-az-country-fill',
        type: 'fill',
        source: 'u-az-country',
        maxzoom: 10.5,
        paint: {
          'fill-color': isLight ? '#0f172a' : '#f8fafc',
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 4, 0.05, 7, 0.06, 10.5, 0],
        },
      },
      labelAnchor
    );
    map.addLayer(
      {
        id: 'u-az-country-glow',
        type: 'line',
        source: 'u-az-country',
        paint: {
          'line-color': isLight ? 'rgba(15,23,42,0.22)' : 'rgba(248,250,252,0.34)',
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 4, 8, 6.5, 13, 3],
          'line-blur': 4,
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 4, 0.7, 11, 0.35, 14, 0.15],
        },
      },
      labelAnchor
    );
    map.addLayer(
      {
        id: 'u-az-country-border',
        type: 'line',
        source: 'u-az-country',
        paint: {
          'line-color': isLight ? '#0f172a' : '#f8fafc',
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1.4, 8, 2.1, 13, 1.2],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 4, 0.9, 11, 0.65, 14, 0.25],
        },
      },
      labelAnchor
    );
  }

  // Crisp Azerbaijani city labels visible across country & regional zoom
  if (!map.getSource('u-az-cities')) {
    map.addSource('u-az-cities', {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: [
          { name: 'Bakı', lng: 49.8671, lat: 40.4093, rank: 1 },
          { name: 'Gəncə', lng: 46.3606, lat: 40.6828, rank: 2 },
          { name: 'Sumqayıt', lng: 49.6317, lat: 40.5855, rank: 2 },
          { name: 'Naxçıvan', lng: 45.4122, lat: 39.2089, rank: 2 },
          { name: 'Şəki', lng: 47.1706, lat: 41.1919, rank: 3 },
          { name: 'Lənkəran', lng: 48.8506, lat: 38.7543, rank: 3 },
          { name: 'Mingəçevir', lng: 47.0595, lat: 40.7639, rank: 3 },
          { name: 'Qəbələ', lng: 47.8458, lat: 40.9814, rank: 3 },
          { name: 'Quba', lng: 48.5134, lat: 41.3611, rank: 3 },
          { name: 'Şamaxı', lng: 48.6414, lat: 40.6319, rank: 3 },
          { name: 'Şuşa', lng: 46.75, lat: 39.76, rank: 3 },
          { name: 'Xankəndi', lng: 46.7519, lat: 39.8153, rank: 3 },
          { name: 'Laçın', lng: 46.5461, lat: 39.6383, rank: 3 },
          { name: 'Ağdam', lng: 46.9275, lat: 39.9911, rank: 3 },
          { name: 'Füzuli', lng: 47.1431, lat: 39.6003, rank: 3 },
          { name: 'Yevlax', lng: 47.15, lat: 40.6197, rank: 3 },
        ].map((c) => ({
          type: 'Feature' as const,
          properties: { name: c.name, rank: c.rank },
          geometry: { type: 'Point' as const, coordinates: [c.lng, c.lat] as [number, number] },
        })),
      },
    });
    map.addLayer({
      id: 'u-az-cities-dot',
      type: 'circle',
      source: 'u-az-cities',
      maxzoom: 11.2,
      paint: {
        'circle-radius': ['case', ['==', ['get', 'rank'], 1], 5, ['==', ['get', 'rank'], 2], 3.8, 3],
        'circle-color': isLight ? '#0b0d10' : '#f8fafc',
        'circle-stroke-color': isLight ? '#ffffff' : '#0b0d10',
        'circle-stroke-width': 1.5,
      },
    });
    map.addLayer({
      id: 'u-az-cities-label',
      type: 'symbol',
      source: 'u-az-cities',
      maxzoom: 11.4,
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['Noto Sans Regular'],
        'text-size': ['case', ['==', ['get', 'rank'], 1], 14, ['==', ['get', 'rank'], 2], 12, 10.5],
        'text-offset': [0, 0.85],
        'text-anchor': 'top',
        'text-optional': true,
      },
      paint: {
        'text-color': isLight ? '#0b0d10' : '#f8fafc',
        'text-halo-color': isLight ? '#ffffff' : '#07080a',
        'text-halo-width': 1.8,
      },
    });
  }
}

/**
 * Adds all 27 verified Baku Metro stations and 3 color-coded lines + transfer connectors.
 */
export function attachBakuMetroLayers(
  map: maplibregl.Map,
  visible: boolean,
  theme: UMapTheme
) {
  if (!map.getStyle()) return;
  const isLight = theme === 'alabaster';
  const { lines, transfers } = buildMetroLinesGeoJSON();
  const stations = buildMetroStationsGeoJSON();
  const visibility = visible ? 'visible' : 'none';

  if (!map.getSource('u-metro-lines')) {
    map.addSource('u-metro-lines', { type: 'geojson', data: lines });
  }
  if (!map.getSource('u-metro-transfers')) {
    map.addSource('u-metro-transfers', { type: 'geojson', data: transfers });
  }
  if (!map.getSource('u-metro-stations')) {
    map.addSource('u-metro-stations', { type: 'geojson', data: stations });
  }

  if (!map.getLayer('u-metro-lines-casing')) {
    map.addLayer({
      id: 'u-metro-lines-casing',
      type: 'line',
      source: 'u-metro-lines',
      layout: { 'line-join': 'round', 'line-cap': 'round', visibility },
      paint: {
        'line-color': isLight ? 'rgba(255,255,255,0.92)' : 'rgba(7,8,10,0.92)',
        'line-width': ['interpolate', ['linear'], ['zoom'], 8, 4.5, 12, 7.5, 15, 10],
      },
    });
  } else {
    map.setLayoutProperty('u-metro-lines-casing', 'visibility', visibility);
  }

  if (!map.getLayer('u-metro-lines-core')) {
    map.addLayer({
      id: 'u-metro-lines-core',
      type: 'line',
      source: 'u-metro-lines',
      layout: { 'line-join': 'round', 'line-cap': 'round', visibility },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['interpolate', ['linear'], ['zoom'], 8, 2.5, 12, 4.6, 15, 6.2],
        'line-opacity': 0.96,
      },
    });
  } else {
    map.setLayoutProperty('u-metro-lines-core', 'visibility', visibility);
  }

  if (!map.getLayer('u-metro-transfers-line')) {
    map.addLayer({
      id: 'u-metro-transfers-line',
      type: 'line',
      source: 'u-metro-transfers',
      layout: { visibility },
      paint: {
        'line-color': isLight ? '#111827' : '#ffffff',
        'line-width': 2.5,
        'line-dasharray': [2, 2],
      },
    });
  } else {
    map.setLayoutProperty('u-metro-transfers-line', 'visibility', visibility);
  }

  if (!map.getLayer('u-metro-stations-ring')) {
    map.addLayer({
      id: 'u-metro-stations-ring',
      type: 'circle',
      source: 'u-metro-stations',
      layout: { visibility },
      paint: {
        'circle-radius': [
          'case',
          ['==', ['get', 'isTransfer'], 1],
          ['interpolate', ['linear'], ['zoom'], 9, 6, 13, 9.5, 16, 11.5],
          ['interpolate', ['linear'], ['zoom'], 9, 4, 13, 6.5, 16, 8],
        ],
        'circle-color': isLight ? '#ffffff' : '#0b0d10',
        'circle-stroke-color': ['get', 'color'],
        'circle-stroke-width': ['case', ['==', ['get', 'isTransfer'], 1], 3, 2.4],
      },
    });
  } else {
    map.setLayoutProperty('u-metro-stations-ring', 'visibility', visibility);
  }

  if (!map.getLayer('u-metro-stations-label')) {
    map.addLayer({
      id: 'u-metro-stations-label',
      type: 'symbol',
      source: 'u-metro-stations',
      minzoom: 11.0,
      layout: {
        visibility,
        'text-field': ['get', 'nameAz'],
        'text-font': ['Noto Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10, 14, 12.5],
        'text-offset': [0, 1.15],
        'text-anchor': 'top',
        'text-allow-overlap': false,
        'text-optional': true,
      },
      paint: {
        'text-color': isLight ? '#0f172a' : '#f8fafc',
        'text-halo-color': isLight ? '#ffffff' : '#07080a',
        'text-halo-width': 1.8,
      },
    });
  } else {
    map.setLayoutProperty('u-metro-stations-label', 'visibility', visibility);
  }
}

export function attachRouteGeoLayers(
  map: maplibregl.Map,
  geojson: GeoJSON.FeatureCollection
) {
  if (!map.getSource('u-route-source')) {
    map.addSource('u-route-source', {
      type: 'geojson',
      data: geojson,
    });
    map.addLayer({
      id: 'u-route-casing',
      type: 'line',
      source: 'u-route-source',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': 'rgba(7,8,10,0.85)',
        'line-width': 9,
      },
    });
    map.addLayer({
      id: 'u-route-line',
      type: 'line',
      source: 'u-route-source',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': ['coalesce', ['get', 'color'], '#f8fafc'],
        'line-width': 5,
        'line-opacity': 0.96,
      },
    });
  } else {
    const src = map.getSource('u-route-source') as maplibregl.GeoJSONSource;
    src.setData(geojson);
  }
}

export function attachWeatherRadarLayer(
  map: maplibregl.Map,
  tileUrl: string | null,
  visible: boolean
) {
  if (!map.getStyle()) return;
  if (!tileUrl || !visible) {
    if (map.getLayer('u-weather-radar-layer')) {
      map.setLayoutProperty('u-weather-radar-layer', 'visibility', 'none');
    }
    return;
  }

  const prev = map.getSource('u-weather-radar') as maplibregl.RasterTileSource | undefined;
  if (prev) {
    try {
      if (map.getLayer('u-weather-radar-layer')) map.removeLayer('u-weather-radar-layer');
      map.removeSource('u-weather-radar');
    } catch {
      // ignore
    }
  }

  map.addSource('u-weather-radar', {
    type: 'raster',
    tiles: [tileUrl],
    tileSize: 256,
    maxzoom: 12,
  });
  map.addLayer({
    id: 'u-weather-radar-layer',
    type: 'raster',
    source: 'u-weather-radar',
    paint: {
      'raster-opacity': 0.62,
      'raster-fade-duration': 200,
    },
  });
}

function findFirstSymbolLayerId(map: maplibregl.Map): string | undefined {
  const layers = map.getStyle()?.layers;
  if (!layers) return undefined;
  for (const l of layers) {
    if (l.type === 'symbol') return l.id;
  }
  return undefined;
}
