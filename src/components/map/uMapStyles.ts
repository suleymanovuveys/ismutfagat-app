import type * as maplibregl from 'maplibre-gl';
import type { StyleSpecification } from 'maplibre-gl';
import {
  buildMetroLinesGeoJSON,
  buildMetroStationsGeoJSON,
} from './bakuMetroData';

export type UMapTheme = 'obsidian' | 'alabaster' | 'relief' | 'satellite';

export interface UMapThemeMeta {
  id: UMapTheme;
  label: string;
  desc: string;
  styleUrl: string;
  swatch: string;
}

export const U_MAP_THEMES: Record<UMapTheme, UMapThemeMeta> = {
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

export async function fetchBaseStyle(theme: UMapTheme): Promise<StyleSpecification> {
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
  const isSatellite = theme === 'satellite';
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
        exaggeration: isRelief ? 1.65 : isSatellite ? 1.45 : 1.15,
      });
    } catch {
      // Some software WebGL contexts restrict terrain mesh compilation
    }
  } else {
    map.setTerrain(null);
  }

  // 2. Crisp atmospheric sky/horizon for 3D depth
  try {
    map.setSky({
      'sky-color': isLight ? '#d8e0e9' : '#050608',
      'sky-horizon-blend': 0.5,
      'horizon-color': isLight ? '#e8edf2' : '#141922',
      'horizon-fog-blend': 0.5,
      'fog-color': isLight ? '#e8edf2' : '#090b0f',
      'fog-ground-blend': 0.5,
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
        minzoom: 12.2,
        paint: {
          'fill-extrusion-color': isLight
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
            12.2,
            0,
            13.2,
            ['coalesce', ['get', 'render_height'], 10],
          ],
          'fill-extrusion-base': [
            'interpolate',
            ['linear'],
            ['zoom'],
            12.2,
            0,
            13.2,
            ['coalesce', ['get', 'render_min_height'], 0],
          ],
          'fill-extrusion-opacity': 0.88,
          'fill-extrusion-vertical-gradient': true,
        },
      },
      labelAnchor
    );
  }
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
