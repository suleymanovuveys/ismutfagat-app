import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  ArrowLeft,
  Bookmark,
  Car,
  ChevronRight,
  CloudRain,
  Compass,
  Footprints,
  Globe2,
  Layers,
  Loader2,
  LocateFixed,
  MapPin,
  Minus,
  Mountain,
  Navigation,
  Pause,
  Play,
  Plus,
  Route,
  Satellite,
  Search,
  Sparkles,
  Trash2,
  TrainFront,
  X,
} from 'lucide-react';
import {
  WORLD_COUNTRIES,
  type WorldCountry,
} from '../lib/countryFlags';
import {
  BAKU_METRO_LINES,
  BAKU_METRO_STATIONS,
  type BakuMetroStation,
  type MetroRoutePlan,
  getMetroStationById,
  planBakuMetroRoute,
} from './map/bakuMetroData';
import {
  type AzGeoAtlas,
  U_MAP_THEMES,
  type UMapTheme,
  applyUMapIdentity,
  attachAzerbaijanGeoOverlays,
  attachBakuMetroLayers,
  attachRouteGeoLayers,
  attachWeatherRadarLayer,
  fetchBaseStyle,
} from './map/uMapStyles';
import { UMapLogo } from './map/uMapBrand';

interface QaimzekiMapViewProps {
  isDark: boolean;
  onBack: () => void;
  onNotify?: (msg: string) => void;
}

type DockPanel = 'none' | 'search' | 'countries' | 'metro' | 'nearby' | 'route' | 'markers' | 'layers';
type RouteMode = 'driving' | 'walking' | 'transit';
type NearbyCat = 'all' | 'food' | 'mosque' | 'pharmacy' | 'hospital' | 'market' | 'fuel' | 'atm' | 'transit' | 'park' | 'hotel';

interface SearchResult {
  id: string;
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  kind: 'place' | 'metro' | 'country' | 'city';
  metroStation?: BakuMetroStation;
  countryCode?: string;
}

interface SavedMarker {
  id: string;
  name: string;
  note: string;
  lat: number;
  lng: number;
  createdAt: number;
}

interface NearbyPlace {
  id: string;
  name: string;
  category: string;
  categoryLabel: string;
  displayName: string;
  phone?: string;
  openingHours?: string;
  lat: number;
  lng: number;
  distanceMeters: number;
}

interface RoadRouteResult {
  mode: 'driving' | 'foot';
  distanceMeters: number;
  durationSeconds: number;
  coordinates: Array<[number, number]>; // [lng, lat]
  steps: Array<{ id: string; instruction: string; distanceMeters: number }>;
}

interface SelectedPlace {
  name: string;
  subtitle: string;
  lat: number;
  lng: number;
  source: 'tap' | 'search' | 'nearby' | 'marker' | 'city';
}

interface LiveWeatherState {
  tempC: number;
  humidity: number | null;
  windKmh: number | null;
  elevationM: number | null;
  condition: string;
}

const MARKERS_KEY = 'u_xerite_markers_v1';
const THEME_KEY = 'u_xerite_theme_v1';

const AZ_CITIES_QUICK: Array<{ name: string; region: string; lat: number; lng: number; zoom: number }> = [
  { name: 'Bakı', region: 'Paytaxt · 3D binalar və Metro', lat: 40.3798, lng: 49.8486, zoom: 13.6 },
  { name: 'Gəncə', region: 'Qərb regionu', lat: 40.6828, lng: 46.3606, zoom: 12.8 },
  { name: 'Sumqayıt', region: 'Abşeron-Xızı', lat: 40.5855, lng: 49.6317, zoom: 12.8 },
  { name: 'Naxçıvan', region: 'Naxçıvan MR', lat: 39.2089, lng: 45.4122, zoom: 12.6 },
  { name: 'Şəki', region: 'Şəki-Zaqatala', lat: 41.1919, lng: 47.1706, zoom: 12.9 },
  { name: 'Lənkəran', region: 'Lənkəran-Astara', lat: 38.7543, lng: 48.8506, zoom: 12.9 },
  { name: 'Mingəçevir', region: 'Mərkəzi Aran', lat: 40.7639, lng: 47.0595, zoom: 12.8 },
  { name: 'Qəbələ', region: 'Dağ kurortu', lat: 40.9814, lng: 47.8458, zoom: 12.5 },
  { name: 'Quba', region: 'Quba-Xaçmaz', lat: 41.3611, lng: 48.5134, zoom: 12.8 },
  { name: 'Şamaxı', region: 'Dağlıq Şirvan', lat: 40.6319, lng: 48.6414, zoom: 12.8 },
  { name: 'Şuşa', region: 'Qarabağ', lat: 39.76, lng: 46.75, zoom: 13.2 },
  { name: 'Xankəndi', region: 'Qarabağ', lat: 39.8153, lng: 46.7519, zoom: 12.9 },
  { name: 'Laçın', region: 'Şərqi Zəngəzur', lat: 39.6383, lng: 46.5461, zoom: 12.8 },
  { name: 'Ağdam', region: 'Qarabağ', lat: 39.9911, lng: 46.9275, zoom: 12.8 },
  { name: 'Füzuli', region: 'Qarabağ', lat: 39.6003, lng: 47.1431, zoom: 12.8 },
  { name: 'Yevlax', region: 'Mərkəzi Aran', lat: 40.6197, lng: 47.15, zoom: 12.6 },
  { name: 'Şahdağ Zirvəsi', region: 'Böyük Qafqaz · 4243 m', lat: 41.271, lng: 48.011, zoom: 12.2 },
  { name: 'Bazardüzü', region: 'Ən uca zirvə · 4466 m', lat: 41.2206, lng: 47.8583, zoom: 11.8 },
];

const NEARBY_CATEGORIES: Array<{ id: NearbyCat; label: string }> = [
  { id: 'all', label: 'Hamısı' },
  { id: 'food', label: 'Kafe/Restoran' },
  { id: 'transit', label: 'Nəqliyyat' },
  { id: 'market', label: 'Market' },
  { id: 'pharmacy', label: 'Aptek' },
  { id: 'hospital', label: 'Klinika' },
  { id: 'mosque', label: 'Məscid' },
  { id: 'fuel', label: 'YDM' },
  { id: 'atm', label: 'Bank/ATM' },
  { id: 'park', label: 'Park' },
  { id: 'hotel', label: 'Otel' },
];

const AZ_COUNTRY = WORLD_COUNTRIES[0]; // Azerbaijan first & default

function loadSavedMarkers(): SavedMarker[] {
  try {
    const raw = localStorage.getItem(MARKERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 60) : [];
  } catch {
    return [];
  }
}

function saveMarkersList(list: SavedMarker[]) {
  try {
    localStorage.setItem(MARKERS_KEY, JSON.stringify(list.slice(0, 60)));
  } catch {
    // ignore storage quota errors
  }
}

function formatDist(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(meters >= 10000 ? 0 : 1)} km`;
}

function formatDurationAz(seconds: number): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} dəq`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h} saat ${m} dəq` : `${h} saat`;
}

export const QaimzekiMapView: React.FC<QaimzekiMapViewProps> = ({
  isDark,
  onBack,
  onNotify,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const atlasRef = useRef<AzGeoAtlas | null>(null);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const tapMarkerRef = useRef<maplibregl.Marker | null>(null);
  const customMarkerRefs = useRef<maplibregl.Marker[]>([]);
  const nearbyMarkerRefs = useRef<maplibregl.Marker[]>([]);
  const routeEndpointRefs = useRef<maplibregl.Marker[]>([]);
  const watchIdRef = useRef<number | null>(null);
  const styleLoadingRef = useRef(false);
  const compassRef = useRef<HTMLSpanElement | null>(null);
  const is3DRef = useRef(true);

  const droneRafRef = useRef<number | null>(null);
  const droneTourRef = useRef(false);
  const [droneTourActive, setDroneTourActive] = useState(false);

  const [theme, setTheme] = useState<UMapTheme>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY) as UMapTheme | null;
      if (
        saved === 'drone' ||
        saved === 'obsidian' ||
        saved === 'alabaster' ||
        saved === 'relief' ||
        saved === 'satellite'
      ) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'drone';
  });

  const [mapReady, setMapReady] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [terrainEnabled, setTerrainEnabled] = useState(false);
  const [metroVisible, setMetroVisible] = useState(true);
  const [radarVisible, setRadarVisible] = useState(false);
  const [radarTileUrl, setRadarTileUrl] = useState<string | null>(null);
  const [liveWeather, setLiveWeather] = useState<LiveWeatherState | null>(null);

  const [is3D, setIs3D] = useState(true);
  const [zoomDisplay, setZoomDisplay] = useState(6.4);

  const [activeCountry, setActiveCountry] = useState<WorldCountry>(AZ_COUNTRY);
  const [countryQuery, setCountryQuery] = useState('');
  const [panel, setPanel] = useState<DockPanel>('none');

  // Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState('');

  // Selection & Metro
  const [selectedStation, setSelectedStation] = useState<BakuMetroStation | null>(null);
  const [selectedPlace, setSelectedPlace] = useState<SelectedPlace | null>(null);

  // User GPS
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);

  // Custom saved markers
  const [savedMarkers, setSavedMarkers] = useState<SavedMarker[]>(loadSavedMarkers);
  const [newMarkerName, setNewMarkerName] = useState('');
  const [newMarkerNote, setNewMarkerNote] = useState('');

  // Nearby
  const [nearbyCat, setNearbyCat] = useState<NearbyCat>('all');
  const [nearbyPlaces, setNearbyPlaces] = useState<NearbyPlace[]>([]);
  const [nearbyBusy, setNearbyBusy] = useState(false);
  const [nearbyError, setNearbyError] = useState('');

  // Route planning
  const [routeMode, setRouteMode] = useState<RouteMode>('driving');
  const [routeFrom, setRouteFrom] = useState<{ label: string; lat: number; lng: number } | null>(null);
  const [routeTo, setRouteTo] = useState<{ label: string; lat: number; lng: number } | null>(null);
  const [routeBusy, setRouteBusy] = useState(false);
  const [routeError, setRouteError] = useState('');
  const [roadRoute, setRoadRoute] = useState<RoadRouteResult | null>(null);
  const [metroPlan, setMetroPlan] = useState<MetroRoutePlan | null>(null);

  const isLightUI = theme === 'alabaster';
  const metroVisibleRef = useRef(metroVisible);
  const terrainEnabledRef = useRef(terrainEnabled);
  const themeRef = useRef(theme);
  metroVisibleRef.current = metroVisible;
  terrainEnabledRef.current = terrainEnabled;
  themeRef.current = theme;

  const notify = useCallback(
    (msg: string) => {
      onNotify?.(msg);
    },
    [onNotify]
  );

  // Fetch real Azerbaijan border GeoJSON once
  useEffect(() => {
    let active = true;
    fetch('/geo/azerbaijan_atlas.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        atlasRef.current = data as AzGeoAtlas;
        const map = mapRef.current;
        if (map && map.isStyleLoaded()) {
          attachAzerbaijanGeoOverlays(map, atlasRef.current, themeRef.current);
        }
      })
      .catch(() => {
        // non-blocking
      });
    return () => {
      active = false;
    };
  }, []);

  // Keep layers & camera attached after style changes
  const syncOverlayLayers = useCallback((map: maplibregl.Map, t: UMapTheme) => {
    applyUMapIdentity(map, t, terrainEnabledRef.current);
    if (atlasRef.current) {
      attachAzerbaijanGeoOverlays(map, atlasRef.current, t);
    }
    attachBakuMetroLayers(map, metroVisibleRef.current, t);
  }, []);

  // Initialize MapLibre GL 3D engine
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let cancelled = false;
    let map: maplibregl.Map | null = null;

    const init = async () => {
      try {
        const style = await fetchBaseStyle(themeRef.current);
        if (cancelled || !containerRef.current) return;

        // Explicitly point MapLibre GL v6 to our self-hosted ESM worker in /public
        // using an absolute URL so Vite pre-bundling, proxies, and Android WebView load it cleanly.
        maplibregl.setWorkerUrl(new URL('/maplibre-gl-worker.mjs', window.location.origin).href);

        map = new maplibregl.Map({
          container: containerRef.current,
          style,
          center: [49.845, 40.366],
          zoom: 14.9,
          pitch: 62,
          bearing: -28,
          maxPitch: 78,
          minZoom: 2,
          maxZoom: 19,
          maxTileCacheSize: 64,
          fadeDuration: 150,
          collectResourceTiming: false,
          canvasContextAttributes: { antialias: window.innerWidth >= 768 },
          attributionControl: { compact: true },
        });

        mapRef.current = map;

        const stopTourOnInteract = () => {
          if (droneTourRef.current) {
            droneTourRef.current = false;
            if (droneRafRef.current !== null) {
              cancelAnimationFrame(droneRafRef.current);
              droneRafRef.current = null;
            }
            setDroneTourActive(false);
          }
        };
        map.on('dragstart', stopTourOnInteract);
        map.on('wheel', stopTourOnInteract);
        map.on('touchstart', stopTourOnInteract);

        map.on('load', () => {
          if (!map || cancelled) return;
          syncOverlayLayers(map, themeRef.current);
          setMapReady(true);

          // Launch directly into breathtaking Baku 3D Drone view (Flame Towers & Boulevard)
          // Full Azerbaijan view stays 1 tap away via the 🇦🇿 button!
          if (themeRef.current === 'drone') {
            map.jumpTo({
              center: [49.845, 40.366],
              zoom: 14.9,
              pitch: 62,
              bearing: -28,
            });
          } else if (AZ_COUNTRY.bounds) {
            map.fitBounds(AZ_COUNTRY.bounds, {
              padding: { top: 82, bottom: 96, left: 26, right: 56 },
              pitch: 24,
              duration: 0,
            });
          }
        });

        map.on('rotate', () => {
          if (!map || !compassRef.current) return;
          compassRef.current.style.transform = `rotate(${-map.getBearing()}deg)`;
        });

        map.on('pitch', () => {
          if (!map) return;
          const next = map.getPitch() >= 18;
          if (next !== is3DRef.current) {
            is3DRef.current = next;
            setIs3D(next);
          }
        });

        map.on('zoomend', () => {
          if (!map) return;
          setZoomDisplay(Number(map.getZoom().toFixed(1)));
        });

        map.on('click', (e: maplibregl.MapMouseEvent) => {
          if (!map) return;
          // Check if user tapped a Baku Metro station
          const metroLayerExists = Boolean(map.getLayer('u-metro-stations-ring'));
          if (metroLayerExists) {
            const hits = map.queryRenderedFeatures(e.point, {
              layers: ['u-metro-stations-ring'],
            });
            const hitId = hits?.[0]?.properties?.id;
            if (typeof hitId === 'string') {
              const st = getMetroStationById(hitId);
              if (st) {
                setSelectedPlace(null);
                setSelectedStation(st);
                setPanel('none');
                map.flyTo({
                  center: [st.lng, st.lat],
                  zoom: Math.max(map.getZoom(), 14.2),
                  pitch: Math.max(map.getPitch(), 46),
                  duration: 650,
                });
                return;
              }
            }
          }

          // Otherwise drop selection pin & reverse-geocode real address
          const { lat, lng } = e.lngLat;
          setSelectedStation(null);
          setPanel('none');
          setNewMarkerName('');
          setNewMarkerNote('');
          setSelectedPlace({
            name: 'Yüklənir...',
            subtitle: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
            lat,
            lng,
            source: 'tap',
          });

          fetch(`/api/map/reverse?lat=${lat}&lng=${lng}`)
            .then((r) => r.json())
            .then((j) => {
              if (j?.ok && j.place) {
                setSelectedPlace({
                  name: j.place.name || 'Seçilmiş nöqtə',
                  subtitle: j.place.displayName || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
                  lat,
                  lng,
                  source: 'tap',
                });
                setNewMarkerName(String(j.place.name || '').slice(0, 48));
              } else {
                setSelectedPlace({
                  name: 'Seçilmiş nöqtə',
                  subtitle: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
                  lat,
                  lng,
                  source: 'tap',
                });
              }
            })
            .catch(() => {
              setSelectedPlace({
                name: 'Seçilmiş nöqtə',
                subtitle: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
                lat,
                lng,
                source: 'tap',
              });
            });
        });

        map.on('mouseenter', 'u-metro-stations-ring', () => {
          if (map) map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mouseleave', 'u-metro-stations-ring', () => {
          if (map) map.getCanvas().style.cursor = '';
        });

        map.on('error', (ev: unknown) => {
          const msg = String((ev as { error?: { message?: string } })?.error?.message || '');
          if (/webgl|context/i.test(msg)) {
            setWebglError('Bu cihazda 3D WebGL dəstəklənmir. Başqa brauzerdə yoxlayın.');
          }
        });
      } catch (err) {
        if (!cancelled) {
          setWebglError(
            err instanceof Error ? err.message : 'Xəritə mühərriki yüklənə bilmədi.'
          );
        }
      }
    };

    void init();

    return () => {
      cancelled = true;
      droneTourRef.current = false;
      if (droneRafRef.current !== null) {
        cancelAnimationFrame(droneRafRef.current);
        droneRafRef.current = null;
      }
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      tapMarkerRef.current?.remove();
      tapMarkerRef.current = null;
      customMarkerRefs.current.forEach((m) => m.remove());
      customMarkerRefs.current = [];
      nearbyMarkerRefs.current.forEach((m) => m.remove());
      nearbyMarkerRefs.current = [];
      routeEndpointRefs.current.forEach((m) => m.remove());
      routeEndpointRefs.current = [];
      map?.remove();
      mapRef.current = null;
    };
  }, [syncOverlayLayers]);

  // Switch theme smoothly preserving camera center/zoom/pitch/bearing and active routes
  const handleSwitchTheme = useCallback(
    async (next: UMapTheme) => {
      if (next === theme) return;
      setTheme(next);
      if (next === 'relief') {
        setTerrainEnabled(true);
        terrainEnabledRef.current = true;
      }
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        // ignore
      }
      const map = mapRef.current;
      if (!map) return;
      styleLoadingRef.current = true;
      try {
        const style = await fetchBaseStyle(next);
        map.once('style.load', () => {
          styleLoadingRef.current = false;
          syncOverlayLayers(map, next);
          if (radarTileUrl && radarVisible) {
            attachWeatherRadarLayer(map, radarTileUrl, true);
          }
          if (metroPlan) {
            const features: GeoJSON.Feature[] = metroPlan.legs.map((leg) => ({
              type: 'Feature',
              properties: { color: leg.kind === 'ride' ? leg.lineColor || '#f8fafc' : '#ffffff' },
              geometry: {
                type: 'LineString',
                coordinates:
                  leg.kind === 'ride'
                    ? leg.stops.map((s) => [s.lng, s.lat])
                    : [
                        [leg.from.lng, leg.from.lat],
                        [leg.to.lng, leg.to.lat],
                      ],
              },
            }));
            attachRouteGeoLayers(map, { type: 'FeatureCollection', features });
          } else if (roadRoute) {
            attachRouteGeoLayers(map, {
              type: 'FeatureCollection',
              features: [
                {
                  type: 'Feature',
                  properties: { color: next === 'alabaster' ? '#111827' : '#f8fafc' },
                  geometry: { type: 'LineString', coordinates: roadRoute.coordinates },
                },
              ],
            });
          }
        });
        map.setStyle(style);
      } catch {
        styleLoadingRef.current = false;
        notify('Görünüş dəyişdirilə bilmədi.');
      }
    },
    [theme, syncOverlayLayers, radarTileUrl, radarVisible, roadRoute, metroPlan, notify]
  );

  // Sync terrain toggle (skip while a style transition is running)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || styleLoadingRef.current || !map.isStyleLoaded()) return;
    applyUMapIdentity(map, theme, terrainEnabled);
  }, [terrainEnabled, mapReady, theme]);

  // Sync Baku Metro visibility toggle (skip while a style transition is running)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || styleLoadingRef.current || !map.isStyleLoaded()) return;
    attachBakuMetroLayers(map, metroVisible, theme);
  }, [metroVisible, mapReady, theme]);

  // Fetch live weather & optional radar tile URL for current map center
  const fetchLiveWeatherAndRadar = useCallback(async (lat: number, lng: number) => {
    try {
      const r = await fetch(`/api/map/live?lat=${lat.toFixed(3)}&lng=${lng.toFixed(3)}`);
      const j = await r.json();
      if (j?.ok) {
        if (j.weather) {
          setLiveWeather({
            tempC: j.weather.tempC,
            humidity: j.weather.humidity ?? null,
            windKmh: j.weather.windKmh ?? null,
            elevationM: j.weather.elevationM ?? null,
            condition: j.weather.condition || '',
          });
        }
        if (j.radar?.tileUrl) {
          setRadarTileUrl(j.radar.tileUrl);
        }
      }
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    if (!mapReady) return;
    const map = mapRef.current;
    if (!map) return;
    const c = map.getCenter();
    void fetchLiveWeatherAndRadar(c.lat, c.lng);
  }, [mapReady, fetchLiveWeatherAndRadar]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    attachWeatherRadarLayer(map, radarTileUrl, radarVisible);
  }, [radarVisible, radarTileUrl, mapReady]);

  // Sync selected tap marker
  useEffect(() => {
    const map = mapRef.current;
    tapMarkerRef.current?.remove();
    tapMarkerRef.current = null;
    if (!map || !selectedPlace) return;

    const el = document.createElement('div');
    el.style.width = '18px';
    el.style.height = '18px';
    el.style.borderRadius = '9999px';
    el.style.background = isLightUI ? '#0a0b0e' : '#ffffff';
    el.style.border = `3px solid ${isLightUI ? '#ffffff' : '#0a0b0e'}`;
    el.style.boxShadow = '0 4px 18px rgba(0,0,0,0.5)';

    tapMarkerRef.current = new maplibregl.Marker({ element: el })
      .setLngLat([selectedPlace.lng, selectedPlace.lat])
      .addTo(map);
  }, [selectedPlace, isLightUI]);

  // Sync saved custom markers on map
  useEffect(() => {
    const map = mapRef.current;
    customMarkerRefs.current.forEach((m) => m.remove());
    customMarkerRefs.current = [];
    if (!map || !mapReady) return;

    savedMarkers.forEach((mk) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.title = mk.name;
      el.style.width = '22px';
      el.style.height = '22px';
      el.style.borderRadius = '6px';
      el.style.background = '#111318';
      el.style.border = '2px solid #e5e7eb';
      el.style.boxShadow = '0 4px 14px rgba(0,0,0,0.55)';
      el.style.cursor = 'pointer';
      el.style.display = 'flex';
      el.style.alignItems = 'center';
      el.style.justifyContent = 'center';
      el.innerHTML = '<span style="width:6px;height:6px;border-radius:9999px;background:#f8fafc;"></span>';
      el.onclick = (ev) => {
        ev.stopPropagation();
        setSelectedStation(null);
        setSelectedPlace({
          name: mk.name,
          subtitle: mk.note || `${mk.lat.toFixed(5)}, ${mk.lng.toFixed(5)}`,
          lat: mk.lat,
          lng: mk.lng,
          source: 'marker',
        });
        map.flyTo({ center: [mk.lng, mk.lat], zoom: Math.max(map.getZoom(), 14.5), duration: 600 });
      };
      const marker = new maplibregl.Marker({ element: el }).setLngLat([mk.lng, mk.lat]).addTo(map);
      customMarkerRefs.current.push(marker);
    });
  }, [savedMarkers, mapReady]);

  // Sync nearby place markers
  useEffect(() => {
    const map = mapRef.current;
    nearbyMarkerRefs.current.forEach((m) => m.remove());
    nearbyMarkerRefs.current = [];
    if (!map || !mapReady || panel !== 'nearby') return;

    nearbyPlaces.slice(0, 24).forEach((p) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.title = p.name;
      el.style.width = '14px';
      el.style.height = '14px';
      el.style.borderRadius = '9999px';
      el.style.background = '#d4d8df';
      el.style.border = '2px solid #0b0d10';
      el.style.boxShadow = '0 2px 10px rgba(0,0,0,0.55)';
      el.style.cursor = 'pointer';
      el.onclick = (ev) => {
        ev.stopPropagation();
        setSelectedPlace({
          name: p.name,
          subtitle: `${p.categoryLabel} · ${formatDist(p.distanceMeters)}`,
          lat: p.lat,
          lng: p.lng,
          source: 'nearby',
        });
        map.flyTo({ center: [p.lng, p.lat], zoom: Math.max(map.getZoom(), 15), duration: 550 });
      };
      nearbyMarkerRefs.current.push(
        new maplibregl.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(map)
      );
    });
  }, [nearbyPlaces, panel, mapReady]);

  // Sync user GPS beacon marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userCoords) return;
    if (!userMarkerRef.current) {
      const wrap = document.createElement('div');
      wrap.style.position = 'relative';
      wrap.style.width = '20px';
      wrap.style.height = '20px';
      wrap.innerHTML =
        '<span class="u-map-gps-pulse" style="position:absolute;inset:-4px;border-radius:9999px;background:rgba(248,250,252,0.55);"></span>' +
        '<span style="position:relative;display:block;width:20px;height:20px;border-radius:9999px;background:#ffffff;border:4px solid #0b0d10;box-shadow:0 4px 14px rgba(0,0,0,0.6);"></span>';
      userMarkerRef.current = new maplibregl.Marker({ element: wrap })
        .setLngLat([userCoords.lng, userCoords.lat])
        .addTo(map);
    } else {
      userMarkerRef.current.setLngLat([userCoords.lng, userCoords.lat]);
    }
  }, [userCoords]);

  // Instant + remote Nominatim search (biased to active country)
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearchError('');
      return;
    }

    const qLower = q.toLowerCase();
    const localHits: SearchResult[] = [];

    // Instant Baku Metro station search
    BAKU_METRO_STATIONS.forEach((st) => {
      if (
        st.nameAz.toLowerCase().includes(qLower) ||
        st.nameEn.toLowerCase().includes(qLower) ||
        st.district.toLowerCase().includes(qLower)
      ) {
        localHits.push({
          id: `metro_${st.id}`,
          name: st.nameAz,
          displayName: `Bakı Metrosu · ${st.lines.map((l) => BAKU_METRO_LINES[l].code).join('/')} · ${st.district}`,
          lat: st.lat,
          lng: st.lng,
          kind: 'metro',
          metroStation: st,
        });
      }
    });

    // Instant Azerbaijan cities search
    AZ_CITIES_QUICK.forEach((c) => {
      if (c.name.toLowerCase().includes(qLower) || c.region.toLowerCase().includes(qLower)) {
        localHits.push({
          id: `city_${c.name}`,
          name: c.name,
          displayName: `Azərbaycan · ${c.region}`,
          lat: c.lat,
          lng: c.lng,
          kind: 'city',
        });
      }
    });

    // Instant worldwide country search
    WORLD_COUNTRIES.forEach((wc) => {
      if (
        wc.nameAz.toLowerCase().includes(qLower) ||
        wc.nameEn.toLowerCase().includes(qLower) ||
        wc.aliases.some((a) => a.includes(qLower))
      ) {
        localHits.push({
          id: `country_${wc.code}`,
          name: `${wc.flag} ${wc.nameAz}`,
          displayName: `Ölkə · ${wc.nameEn}`,
          lat: wc.center[1],
          lng: wc.center[0],
          kind: 'country',
          countryCode: wc.code,
        });
      }
    });

    setSearchResults(localHits.slice(0, 6));

    const timer = window.setTimeout(async () => {
      setSearchBusy(true);
      setSearchError('');
      try {
        const res = await fetch(
          `/api/map/search?q=${encodeURIComponent(q)}&country=${encodeURIComponent(activeCountry.code)}`
        );
        const j = await res.json();
        if (j?.ok && Array.isArray(j.results)) {
          const remoteHits: SearchResult[] = j.results.map(
            (r: { id: string; name: string; displayName: string; lat: number; lng: number }) => ({
              id: `osm_${r.id}`,
              name: r.name,
              displayName: r.displayName,
              lat: r.lat,
              lng: r.lng,
              kind: 'place' as const,
            })
          );
          setSearchResults([...localHits.slice(0, 5), ...remoteHits].slice(0, 12));
        }
      } catch {
        setSearchError('Şəbəkə axtarışı cavab vermədi.');
      } finally {
        setSearchBusy(false);
      }
    }, 380);

    return () => window.clearTimeout(timer);
  }, [searchQuery, activeCountry.code]);

  // Camera actions
  const flyToCountry = useCallback((country: WorldCountry) => {
    setActiveCountry(country);
    setPanel('none');
    const map = mapRef.current;
    if (!map) return;
    if (country.bounds) {
      map.fitBounds(country.bounds, {
        padding: { top: 82, bottom: 96, left: 26, right: 56 },
        pitch: country.pitch,
        duration: 1100,
      });
    } else {
      map.flyTo({
        center: country.center,
        zoom: country.zoom,
        pitch: country.pitch,
        bearing: 0,
        duration: 1100,
      });
    }
    void fetchLiveWeatherAndRadar(country.center[1], country.center[0]);
  }, [fetchLiveWeatherAndRadar]);

  const handleLocateMe = useCallback(() => {
    if (!navigator.geolocation) {
      notify('Cihazınız GPS məkanını dəstəkləmir.');
      return;
    }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserCoords(coords);
        setGpsBusy(false);
        mapRef.current?.flyTo({
          center: [coords.lng, coords.lat],
          zoom: 15,
          pitch: 48,
          duration: 950,
        });
        void fetchLiveWeatherAndRadar(coords.lat, coords.lng);
        notify('Məkanınız tapıldı');
      },
      () => {
        setGpsBusy(false);
        notify('Məkan icazəsi verilmədi.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, [fetchLiveWeatherAndRadar, notify]);

  const handleToggle3D = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const next3D = !is3D;
    is3DRef.current = next3D;
    setIs3D(next3D);
    map.easeTo({
      pitch: next3D ? 56 : 0,
      duration: 500,
    });
  }, [is3D]);

  const handleResetNorth = useCallback(() => {
    mapRef.current?.easeTo({ bearing: 0, duration: 420 });
  }, []);

  const handleZoom = useCallback((delta: number) => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({ zoom: map.getZoom() + delta, duration: 280 });
  }, []);

  // Open Baku Metro overview
  const handleFocusBakuMetro = useCallback(() => {
    setMetroVisible(true);
    setPanel('metro');
    const map = mapRef.current;
    if (!map) return;
    map.flyTo({
      center: [49.855, 40.402],
      zoom: 12.1,
      pitch: 40,
      bearing: 0,
      duration: 950,
    });
  }, []);

  // Save custom marker
  const handleAddCustomMarker = useCallback(() => {
    if (!selectedPlace) return;
    const name = newMarkerName.trim() || selectedPlace.name || 'Yadda saxlanmış nöqtə';
    const next: SavedMarker = {
      id: `mk_${Date.now().toString(36)}`,
      name: name.slice(0, 50),
      note: newMarkerNote.trim().slice(0, 120),
      lat: selectedPlace.lat,
      lng: selectedPlace.lng,
      createdAt: Date.now(),
    };
    const updated = [next, ...savedMarkers];
    setSavedMarkers(updated);
    saveMarkersList(updated);
    setNewMarkerName('');
    setNewMarkerNote('');
    notify(`Marker əlavə edildi: ${next.name}`);
  }, [selectedPlace, newMarkerName, newMarkerNote, savedMarkers, notify]);

  const handleDeleteMarker = useCallback((id: string) => {
    setSavedMarkers((prev) => {
      const next = prev.filter((m) => m.id !== id);
      saveMarkersList(next);
      return next;
    });
  }, []);

  // Nearby search around map center or selected point
  const runNearbySearch = useCallback(
    async (cat: NearbyCat, target?: { lat: number; lng: number }) => {
      const map = mapRef.current;
      const lat = target?.lat ?? selectedPlace?.lat ?? map?.getCenter().lat ?? 40.3798;
      const lng = target?.lng ?? selectedPlace?.lng ?? map?.getCenter().lng ?? 49.8486;
      setNearbyCat(cat);
      setNearbyBusy(true);
      setNearbyError('');
      try {
        const res = await fetch(`/api/map/nearby?lat=${lat}&lng=${lng}&category=${cat}&radius=2500`);
        const j = await res.json();
        if (j?.ok && Array.isArray(j.places)) {
          setNearbyPlaces(j.places);
        } else {
          setNearbyPlaces([]);
          setNearbyError(j?.message || 'Yaxınlıqdakı məkanlar tapılmadı.');
        }
      } catch {
        setNearbyError('Şəbəkə xətası: yaxınlıq axtarışı alınmadı.');
      } finally {
        setNearbyBusy(false);
      }
    },
    [selectedPlace]
  );

  // Clear route visualization
  const clearRoute = useCallback(() => {
    setRoadRoute(null);
    setMetroPlan(null);
    setRouteError('');
    routeEndpointRefs.current.forEach((m) => m.remove());
    routeEndpointRefs.current = [];
    const map = mapRef.current;
    if (map && map.getSource('u-route-source')) {
      (map.getSource('u-route-source') as maplibregl.GeoJSONSource).setData({
        type: 'FeatureCollection',
        features: [],
      });
    }
  }, []);

  // Execute route calculation (OSRM Driving/Walking OR real Baku Metro BFS!)
  const computeRoute = useCallback(
    async (
      from: { label: string; lat: number; lng: number },
      to: { label: string; lat: number; lng: number },
      mode: RouteMode
    ) => {
      setRouteFrom(from);
      setRouteTo(to);
      setRouteMode(mode);
      setRouteBusy(true);
      setRouteError('');
      setRoadRoute(null);
      setMetroPlan(null);

      const map = mapRef.current;
      routeEndpointRefs.current.forEach((m) => m.remove());
      routeEndpointRefs.current = [];

      if (map) {
        [from, to].forEach((pt, idx) => {
          const el = document.createElement('div');
          el.style.width = '18px';
          el.style.height = '18px';
          el.style.borderRadius = '9999px';
          el.style.background = idx === 0 ? '#9ca3af' : '#ffffff';
          el.style.border = '3px solid #0a0b0e';
          el.style.boxShadow = '0 4px 12px rgba(0,0,0,0.6)';
          routeEndpointRefs.current.push(
            new maplibregl.Marker({ element: el }).setLngLat([pt.lng, pt.lat]).addTo(map)
          );
        });
      }

      if (mode === 'transit') {
        const plan = planBakuMetroRoute(from.lat, from.lng, to.lat, to.lng);
        if (plan) {
          setMetroPlan(plan);
          setMetroVisible(true);
          if (map) {
            const features: GeoJSON.Feature[] = [];
            plan.legs.forEach((leg) => {
              if (leg.kind === 'ride') {
                features.push({
                  type: 'Feature',
                  properties: { color: leg.lineColor || '#f8fafc' },
                  geometry: {
                    type: 'LineString',
                    coordinates: leg.stops.map((s) => [s.lng, s.lat]),
                  },
                });
              } else {
                features.push({
                  type: 'Feature',
                  properties: { color: '#ffffff' },
                  geometry: {
                    type: 'LineString',
                    coordinates: [
                      [leg.from.lng, leg.from.lat],
                      [leg.to.lng, leg.to.lat],
                    ],
                  },
                });
              }
            });
            attachRouteGeoLayers(map, { type: 'FeatureCollection', features });
            const bounds = new maplibregl.LngLatBounds();
            plan.coordinates.forEach((c) => bounds.extend(c));
            map.fitBounds(bounds, { padding: 80, pitch: 38, duration: 900 });
          }
          setRouteBusy(false);
          return;
        }
        // Outside Baku Metro range: inform honestly and fall back to walking route
        setRouteError(
          'Bu nöqtələr Bakı Metrosu əhatəsindən kənardadır. Aşağıda piyada/yol marşrutu göstərilir.'
        );
      }

      const apiMode = mode === 'driving' ? 'driving' : 'walking';
      try {
        const res = await fetch(
          `/api/map/route?fromLat=${from.lat}&fromLng=${from.lng}&toLat=${to.lat}&toLng=${to.lng}&mode=${apiMode}`
        );
        const j = await res.json();
        if (!j?.ok || !Array.isArray(j.points) || j.points.length < 2) {
          setRouteError(j?.message || 'Marşrut hesablana bilmədi.');
          return;
        }
        const coordinates: Array<[number, number]> = j.points.map(([lat, lng]: [number, number]) => [
          lng,
          lat,
        ]);
        const result: RoadRouteResult = {
          mode: apiMode === 'driving' ? 'driving' : 'foot',
          distanceMeters: j.distanceMeters,
          durationSeconds: j.durationSeconds,
          coordinates,
          steps: Array.isArray(j.steps) ? j.steps : [],
        };
        setRoadRoute(result);
        if (map) {
          attachRouteGeoLayers(map, {
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                properties: { color: theme === 'alabaster' ? '#111827' : '#f8fafc' },
                geometry: { type: 'LineString', coordinates },
              },
            ],
          });
          const bounds = new maplibregl.LngLatBounds();
          coordinates.forEach((c) => bounds.extend(c));
          map.fitBounds(bounds, { padding: 80, pitch: 34, duration: 900 });
        }
      } catch {
        setRouteError('Marşrut xidməti hazırda əlçatan deyil.');
      } finally {
        setRouteBusy(false);
      }
    },
    [theme]
  );

  const startDirectionsTo = useCallback(
    (target: { label: string; lat: number; lng: number }) => {
      const origin = userCoords
        ? { label: 'Mənim məkanım', lat: userCoords.lat, lng: userCoords.lng }
        : { label: 'Bakı Mərkəz (28 May)', lat: 40.37986, lng: 49.84864 };
      setSelectedPlace(null);
      setSelectedStation(null);
      setPanel('route');
      void computeRoute(origin, target, routeMode);
    },
    [userCoords, routeMode, computeRoute]
  );

  const filteredCountries = useMemo(() => {
    const q = countryQuery.trim().toLowerCase();
    if (!q) return WORLD_COUNTRIES;
    return WORLD_COUNTRIES.filter(
      (c) =>
        c.nameAz.toLowerCase().includes(q) ||
        c.nameEn.toLowerCase().includes(q) ||
        c.aliases.some((a) => a.includes(q))
    );
  }, [countryQuery]);

  // Monochrome design tokens matching U xəritə's original black/white/silver identity
  // Crisp high-opacity surfaces avoid expensive live backdrop-blur compositing over WebGL on mobile
  const glassSurface = isLightUI
    ? 'bg-white/95 text-[#0b0d10] border border-black/10 shadow-[0_12px_32px_rgba(15,23,42,0.14)]'
    : 'bg-[#0b0d10]/94 text-[#f8fafc] border border-white/12 shadow-[0_14px_36px_rgba(0,0,0,0.6)]';
  const subText = isLightUI ? 'text-[#525866]' : 'text-[#9ca3af]';
  const hairline = isLightUI ? 'border-black/10' : 'border-white/10';
  const btnGhost = isLightUI
    ? 'bg-black/[0.05] hover:bg-black/[0.1] text-[#0b0d10]'
    : 'bg-white/[0.07] hover:bg-white/[0.14] text-[#f8fafc]';
  const btnPrimary = isLightUI
    ? 'bg-[#0b0d10] hover:bg-[#1e222b] text-white'
    : 'bg-[#f8fafc] hover:bg-[#e5e7eb] text-[#07080a]';

  return (
    <div className={`u-map-container fixed inset-0 z-50 overflow-hidden select-none ${isLightUI ? 'bg-[#e8edf2]' : 'bg-[#07080a]'}`}>
      {/* Full-viewport 3D WebGL canvas */}
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />

      {webglError && (
        <div className="absolute inset-0 z-40 flex items-center justify-center p-6 bg-[#07080a]/95 text-center">
          <div className="max-w-sm space-y-3 rounded-2xl border border-white/12 bg-[#0f1217] p-6">
            <UMapLogo size={36} className="mx-auto" />
            <h2 className="text-base font-bold text-white">U xəritə 3D</h2>
            <p className="text-xs text-[#9ca3af] leading-relaxed">{webglError}</p>
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] px-5 rounded-xl bg-white text-[#07080a] text-xs font-bold cursor-pointer"
            >
              Geri qayıt
            </button>
          </div>
        </div>
      )}

      {/* Top Navigation Rail: Back · U xəritə Brand · Search · Country */}
      <div className="absolute top-3 left-3 right-3 z-30 flex items-center gap-2 pointer-events-none">
        <button
          type="button"
          onClick={onBack}
          aria-label="Geri"
          className={`pointer-events-auto w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95 ${glassSurface}`}
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        {/* Original U xəritə brand badge + quick search trigger */}
        <div className={`pointer-events-auto flex-1 min-w-0 h-11 rounded-2xl px-3 flex items-center gap-2.5 ${glassSurface}`}>
          <UMapLogo size={24} className="shrink-0" />
          <input
            value={searchQuery}
            onFocus={() => setPanel('search')}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (panel !== 'search') setPanel('search');
            }}
            placeholder={`U xəritə · ${activeCountry.nameAz} axtar...`}
            className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm font-medium focus:outline-none placeholder:text-[#7c8494]"
          />
          {searchQuery ? (
            <button
              type="button"
              aria-label="Təmizlə"
              onClick={() => setSearchQuery('')}
              className="p-1 cursor-pointer opacity-70 hover:opacity-100"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <Search className={`w-4 h-4 shrink-0 ${subText}`} />
          )}
        </div>

        {/* Country selector button */}
        <button
          type="button"
          onClick={() => setPanel(panel === 'countries' ? 'none' : 'countries')}
          className={`pointer-events-auto h-11 px-3 rounded-2xl flex items-center gap-1.5 shrink-0 cursor-pointer transition-transform active:scale-95 ${glassSurface}`}
          aria-label="Ölkə seç"
        >
          <span className="text-base leading-none">{activeCountry.flag}</span>
          <span className="hidden sm:inline text-xs font-semibold whitespace-nowrap">
            {activeCountry.nameAz}
          </span>
        </button>
      </div>

      {/* Live subtle weather readout (clickable to open Layers/Weather) */}
      {liveWeather && panel === 'none' && !selectedPlace && !selectedStation && (
        <button
          type="button"
          onClick={() => setPanel('layers')}
          className={`absolute top-[64px] left-3 z-20 h-8 px-3 rounded-xl flex items-center gap-2 text-[11px] font-semibold tabular-nums cursor-pointer ${glassSurface}`}
        >
          <span>{liveWeather.tempC > 0 ? `+${Math.round(liveWeather.tempC)}°` : `${Math.round(liveWeather.tempC)}°`}</span>
          <span className={subText}>·</span>
          <span className={`${subText} truncate max-w-[110px]`}>{liveWeather.condition}</span>
          {liveWeather.elevationM !== null && (
            <>
              <span className={subText}>·</span>
              <span className={subText}>{liveWeather.elevationM} m</span>
            </>
          )}
        </button>
      )}

      {/* Right Edge Vertical 3D Spatial Controls (compact grouped pills) */}
      <div className="absolute right-3 top-[68px] z-20 flex flex-col gap-2">
        {/* Orientation pill: 3D/2D + Compass */}
        <div className={`rounded-2xl overflow-hidden flex flex-col divide-y ${hairline} ${glassSurface}`}>
          <button
            type="button"
            onClick={handleToggle3D}
            aria-label="3D / 2D keçid"
            title={is3D ? '2D görünüşə keç' : '3D görünüşə keç'}
            className={`w-10 h-10 flex items-center justify-center text-[11px] font-extrabold tracking-tight cursor-pointer transition-colors ${
              is3D ? btnPrimary : 'hover:opacity-80'
            }`}
          >
            {is3D ? '3D' : '2D'}
          </button>
          <button
            type="button"
            onClick={handleResetNorth}
            aria-label="Şimala döndər"
            title="Kompas · Şimala döndər"
            className="w-10 h-10 flex items-center justify-center cursor-pointer active:opacity-60"
          >
            <span ref={compassRef} className="inline-flex items-center justify-center will-change-transform">
              <Compass className="w-[18px] h-[18px]" />
            </span>
          </button>
        </div>

        {/* Location pill: GPS + Full Azerbaijan */}
        <div className={`rounded-2xl overflow-hidden flex flex-col divide-y ${hairline} ${glassSurface}`}>
          <button
            type="button"
            onClick={handleLocateMe}
            aria-label="Mənim məkanım"
            title="GPS məkanım"
            className="w-10 h-10 flex items-center justify-center cursor-pointer active:opacity-60"
          >
            {gpsBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <LocateFixed className="w-[18px] h-[18px]" />}
          </button>
          <button
            type="button"
            onClick={() => flyToCountry(AZ_COUNTRY)}
            aria-label="Azərbaycan görünüşü"
            title="Bütün Azərbaycana qayıt"
            className="w-10 h-10 flex items-center justify-center text-[15px] leading-none cursor-pointer active:opacity-60"
          >
            {AZ_COUNTRY.flag}
          </button>
        </div>

        {/* Single Layers & Themes trigger */}
        <button
          type="button"
          onClick={() => setPanel(panel === 'layers' ? 'none' : 'layers')}
          aria-label="Qatlar və görünüş"
          title="Dron 3D, Peyk, Metro və qatlar"
          className={`w-10 h-10 rounded-2xl flex items-center justify-center cursor-pointer transition-colors active:scale-95 ${
            panel === 'layers' ? btnPrimary : glassSurface
          }`}
        >
          <Layers className="w-[18px] h-[18px]" />
        </button>

        {/* Compact Zoom pill */}
        <div className={`rounded-2xl overflow-hidden flex flex-col divide-y ${hairline} ${glassSurface}`}>
          <button
            type="button"
            onClick={() => handleZoom(1)}
            aria-label="Yaxınlaşdır"
            className="w-10 h-9 flex items-center justify-center cursor-pointer active:opacity-60"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(-1)}
            aria-label="Uzaqlaşdır"
            className="w-10 h-9 flex items-center justify-center cursor-pointer active:opacity-60"
          >
            <Minus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Bottom Compact Action Dock (5 balanced thumb-zone controls) */}
      <div className="absolute bottom-4 left-3 right-3 z-20 flex justify-center pointer-events-none">
        <div className={`pointer-events-auto flex items-center gap-1 p-1.5 rounded-2xl shadow-xl ${glassSurface}`}>
          <button
            type="button"
            onClick={() => {
              if (panel === 'metro') {
                setPanel('none');
              } else {
                handleFocusBakuMetro();
                setSelectedPlace(null);
                setSelectedStation(null);
              }
            }}
            className={`min-h-[42px] px-2.5 sm:px-3.5 rounded-xl flex items-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              panel === 'metro' ? btnPrimary : 'hover:opacity-85'
            }`}
          >
            <TrainFront className="w-4 h-4 shrink-0" />
            <span>Metro</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const map = mapRef.current;
              if (!map) return;
              if (droneTourRef.current) {
                droneTourRef.current = false;
                if (droneRafRef.current !== null) {
                  cancelAnimationFrame(droneRafRef.current);
                  droneRafRef.current = null;
                }
                setDroneTourActive(false);
                return;
              }
              setPanel('none');
              setSelectedPlace(null);
              setSelectedStation(null);
              if (theme !== 'drone') {
                void handleSwitchTheme('drone');
              }
              map.flyTo({
                center: [49.845, 40.366],
                zoom: 15.0,
                pitch: 64,
                duration: 850,
              });
              droneTourRef.current = true;
              setDroneTourActive(true);
              let lastTs = performance.now();
              const step = (ts: number) => {
                if (!droneTourRef.current || !mapRef.current) return;
                const dt = Math.min(80, ts - lastTs);
                lastTs = ts;
                const nextBearing = (mapRef.current.getBearing() + dt * 0.014) % 360;
                mapRef.current.setBearing(nextBearing);
                droneRafRef.current = requestAnimationFrame(step);
              };
              droneRafRef.current = requestAnimationFrame(step);
            }}
            className={`min-h-[42px] px-2.5 sm:px-3.5 rounded-xl flex items-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              droneTourActive ? btnPrimary : 'hover:opacity-85'
            }`}
          >
            {droneTourActive ? <Pause className="w-4 h-4 shrink-0" /> : <Play className="w-4 h-4 shrink-0" />}
            <span>Dron</span>
          </button>

          {(
            [
              { id: 'route', label: 'Marşrut', icon: Route },
              { id: 'nearby', label: 'Yaxınlıq', icon: Sparkles },
              { id: 'markers', label: 'Marker', icon: Bookmark },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = panel === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (id === 'nearby' && !active && nearbyPlaces.length === 0) {
                    void runNearbySearch(nearbyCat);
                  }
                  setSelectedPlace(null);
                  setSelectedStation(null);
                  setPanel(active ? 'none' : id);
                }}
                className={`min-h-[42px] px-2.5 sm:px-3.5 rounded-xl flex items-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  active ? btnPrimary : 'hover:opacity-85'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ================= CONTEXT PANELS / DRAWERS ================= */}

      {/* 1. Search Results Panel */}
      {panel === 'search' && (
        <div className={`u-map-scroll fixed sm:absolute top-[64px] left-3 right-3 sm:right-auto sm:w-[360px] max-h-[60vh] overflow-y-auto z-30 rounded-3xl p-3 space-y-2.5 ${glassSurface}`}>
          <div className="flex items-center justify-between px-1">
            <span className={`text-[11px] font-semibold ${subText}`}>
              {searchQuery.trim().length >= 2
                ? `Nəticələr (${searchResults.length})`
                : 'Azərbaycan şəhərləri və sürətli keçid'}
            </span>
            <button type="button" onClick={() => setPanel('none')} className="p-1 cursor-pointer opacity-70 hover:opacity-100">
              <X className="w-4 h-4" />
            </button>
          </div>

          {searchBusy && (
            <div className={`flex items-center gap-2 px-2 py-2 text-xs ${subText}`}>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Axtarılır...</span>
            </div>
          )}

          {searchError && <p className="text-xs text-rose-400 px-2">{searchError}</p>}

          {searchQuery.trim().length >= 2 ? (
            <div className={`divide-y ${hairline}`}>
              {searchResults.length === 0 && !searchBusy ? (
                <p className={`py-6 text-center text-xs ${subText}`}>Uyğun məkan tapılmadı.</p>
              ) : (
                searchResults.map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => {
                      const map = mapRef.current;
                      if (res.kind === 'country' && res.countryCode) {
                        const found = WORLD_COUNTRIES.find((c) => c.code === res.countryCode);
                        if (found) flyToCountry(found);
                        return;
                      }
                      if (res.kind === 'metro' && res.metroStation) {
                        setMetroVisible(true);
                        setSelectedStation(res.metroStation);
                        setSelectedPlace(null);
                        setPanel('none');
                        map?.flyTo({
                          center: [res.lng, res.lat],
                          zoom: 14.5,
                          pitch: 46,
                          duration: 800,
                        });
                        return;
                      }
                      setSelectedStation(null);
                      setSelectedPlace({
                        name: res.name,
                        subtitle: res.displayName,
                        lat: res.lat,
                        lng: res.lng,
                        source: res.kind === 'city' ? 'city' : 'search',
                      });
                      setNewMarkerName(res.name || '');
                      setPanel('none');
                      map?.flyTo({
                        center: [res.lng, res.lat],
                        zoom: res.kind === 'city' ? 12.8 : 14.8,
                        pitch: 44,
                        duration: 900,
                      });
                    }}
                    className="w-full py-2.5 px-2 text-left flex items-center gap-3 hover:opacity-80 cursor-pointer"
                  >
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${btnGhost}`}>
                      {res.kind === 'metro' ? (
                        <TrainFront className="w-4 h-4" />
                      ) : res.kind === 'country' ? (
                        <Globe2 className="w-4 h-4" />
                      ) : (
                        <MapPin className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-semibold truncate">{res.name}</p>
                      <p className={`text-[11px] truncate ${subText}`}>{res.displayName}</p>
                    </div>
                  </button>
                ))
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <button
                type="button"
                onClick={handleFocusBakuMetro}
                className={`w-full p-2.5 rounded-2xl flex items-center justify-between gap-2 cursor-pointer ${btnGhost}`}
              >
                <span className="flex items-center gap-2.5 text-xs font-semibold">
                  <TrainFront className="w-4 h-4" />
                  <span>Bakı Metrosu (27 stansiya · M1 / M2 / M3)</span>
                </span>
                <ChevronRight className="w-4 h-4 opacity-60" />
              </button>
              <div className="grid grid-cols-2 gap-1.5">
                {AZ_CITIES_QUICK.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => {
                      setActiveCountry(AZ_COUNTRY);
                      setPanel('none');
                      mapRef.current?.flyTo({
                        center: [c.lng, c.lat],
                        zoom: c.zoom,
                        pitch: c.name === 'Bakı' ? 54 : 38,
                        duration: 950,
                      });
                    }}
                    className={`p-2 rounded-xl text-left cursor-pointer ${btnGhost}`}
                  >
                    <p className="text-xs font-semibold truncate">{c.name}</p>
                    <p className={`text-[10px] truncate ${subText}`}>{c.region}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. Worldwide Country Selector */}
      {panel === 'countries' && (
        <div className={`u-map-scroll fixed sm:absolute bottom-20 sm:bottom-auto sm:top-[64px] left-3 right-3 sm:left-auto sm:right-16 sm:w-[340px] max-h-[64vh] overflow-y-auto z-30 rounded-3xl p-4 space-y-3 ${glassSurface}`}>
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold">Dünya ölkələri</h3>
              <p className={`text-[11px] ${subText}`}>Azərbaycan standartdır · bütün dünya açıqdır</p>
            </div>
            <button type="button" onClick={() => setPanel('none')} className="p-1.5 cursor-pointer opacity-70 hover:opacity-100">
              <X className="w-4 h-4" />
            </button>
          </div>
          <input
            value={countryQuery}
            onChange={(e) => setCountryQuery(e.target.value)}
            placeholder="Ölkə axtar (məs: Türkiyə, Yaponiya)..."
            className={`w-full min-h-[40px] px-3 rounded-xl text-xs focus:outline-none border ${hairline} ${
              isLightUI ? 'bg-black/[0.04]' : 'bg-white/[0.06]'
            }`}
          />
          <div className="grid grid-cols-2 gap-1.5">
            {filteredCountries.map((c) => {
              const isAct = c.code === activeCountry.code;
              return (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => flyToCountry(c)}
                  className={`p-2.5 rounded-xl flex items-center gap-2 text-left cursor-pointer transition-colors ${
                    isAct ? btnPrimary : btnGhost
                  }`}
                >
                  <span className="text-base leading-none shrink-0">{c.flag}</span>
                  <span className="text-xs font-semibold truncate">{c.nameAz}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Baku Metro Network Explorer */}
      {panel === 'metro' && (
        <div className={`u-map-scroll fixed sm:absolute bottom-20 left-3 right-3 sm:right-auto sm:w-[360px] max-h-[58vh] overflow-y-auto z-30 rounded-3xl p-4 space-y-3 ${glassSurface}`}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-2">
                <TrainFront className="w-4 h-4" />
                <span>Bakı Metrosu</span>
              </h3>
              <p className={`text-[11px] ${subText}`}>27 real stansiya · 3 xətt · keçid qovşaqları</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMetroVisible((v) => !v)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${metroVisible ? btnPrimary : btnGhost}`}
              >
                {metroVisible ? 'Aktiv' : 'Gizli'}
              </button>
              <button type="button" onClick={() => setPanel('none')} className="p-1 cursor-pointer opacity-70">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {(['red', 'green', 'purple'] as const).map((lineId) => {
            const line = BAKU_METRO_LINES[lineId];
            const stations = BAKU_METRO_STATIONS.filter((s) => s.lines.includes(lineId));
            return (
              <div key={lineId} className="space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: line.color }}
                  />
                  <span>
                    {line.code} · {line.nameAz}
                  </span>
                  <span className={`text-[11px] font-normal ${subText}`}>({stations.length})</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {stations.map((st) => (
                    <button
                      key={`${lineId}_${st.id}`}
                      type="button"
                      onClick={() => {
                        setMetroVisible(true);
                        setSelectedStation(st);
                        setPanel('none');
                        mapRef.current?.flyTo({
                          center: [st.lng, st.lat],
                          zoom: 14.5,
                          pitch: 48,
                          duration: 750,
                        });
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer flex items-center gap-1.5 ${btnGhost}`}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: line.color }}
                      />
                      <span>{st.nameAz}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. Nearby Places Drawer */}
      {panel === 'nearby' && (
        <div className={`u-map-scroll fixed sm:absolute bottom-20 left-3 right-3 sm:right-auto sm:w-[370px] max-h-[58vh] overflow-y-auto z-30 rounded-3xl p-4 space-y-3 ${glassSurface}`}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Yaxınlıqdakı məkanlar</h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void runNearbySearch(nearbyCat)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${btnGhost}`}
              >
                Yenilə
              </button>
              <button type="button" onClick={() => setPanel('none')} className="p-1 cursor-pointer opacity-70">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="u-map-scroll flex gap-1.5 overflow-x-auto pb-1">
            {NEARBY_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => void runNearbySearch(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  nearbyCat === cat.id ? btnPrimary : btnGhost
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {nearbyBusy ? (
            <div className={`py-8 flex items-center justify-center gap-2 text-xs ${subText}`}>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Yüklənir...</span>
            </div>
          ) : nearbyError ? (
            <p className="text-xs text-rose-400 py-4 text-center">{nearbyError}</p>
          ) : nearbyPlaces.length === 0 ? (
            <p className={`text-xs py-6 text-center ${subText}`}>
              Xəritəni istədiyiniz əraziyə sürüşdürüb &quot;Yenilə&quot; basın.
            </p>
          ) : (
            <div className={`divide-y ${hairline}`}>
              {nearbyPlaces.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPlace({
                        name: p.name,
                        subtitle: `${p.categoryLabel} · ${p.displayName}`,
                        lat: p.lat,
                        lng: p.lng,
                        source: 'nearby',
                      });
                      mapRef.current?.flyTo({ center: [p.lng, p.lat], zoom: 15.2, duration: 600 });
                    }}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className="text-xs font-semibold truncate">{p.name}</p>
                    <p className={`text-[11px] truncate tabular-nums ${subText}`}>
                      {p.categoryLabel} · {formatDist(p.distanceMeters)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => startDirectionsTo({ label: p.name, lat: p.lat, lng: p.lng })}
                    className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer ${btnGhost}`}
                  >
                    Yol
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. Route Planning Drawer (Driving / Walking / Public Transport + real Baku Metro BFS!) */}
      {panel === 'route' && (
        <div className={`u-map-scroll fixed sm:absolute bottom-20 left-3 right-3 sm:right-auto sm:w-[370px] max-h-[60vh] overflow-y-auto z-30 rounded-3xl p-4 space-y-3 ${glassSurface}`}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Navigation className="w-4 h-4" />
              <span>Marşrut və istiqamət</span>
            </h3>
            <div className="flex items-center gap-2">
              {(roadRoute || metroPlan) && (
                <button
                  type="button"
                  onClick={clearRoute}
                  className="text-[11px] text-rose-400 font-semibold cursor-pointer"
                >
                  Təmizlə
                </button>
              )}
              <button type="button" onClick={() => setPanel('none')} className="p-1 cursor-pointer opacity-70">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'driving', label: 'Avtomobil', icon: Car },
                { id: 'walking', label: 'Piyada', icon: Footprints },
                { id: 'transit', label: 'Metro', icon: TrainFront },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setRouteMode(id);
                  if (routeFrom && routeTo) {
                    void computeRoute(routeFrom, routeTo, id);
                  }
                }}
                className={`min-h-[38px] rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  routeMode === id ? btnPrimary : btnGhost
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {!routeTo ? (
            <div className={`py-4 space-y-2 text-xs ${subText}`}>
              <p>Xəritədə istənilən yerə və ya metro stansiyasına toxunub &quot;Yol göstər&quot; seçin.</p>
              <button
                type="button"
                onClick={() =>
                  void computeRoute(
                    { label: 'İçərişəhər m/st', lat: 40.36596, lng: 49.83165 },
                    { label: 'Koroğlu m/st', lat: 40.42086, lng: 49.91809 },
                    'transit'
                  )
                }
                className={`w-full min-h-[40px] rounded-xl text-xs font-semibold cursor-pointer ${btnGhost}`}
              >
                Nümunə Bakı Metro marşrutu: İçərişəhər → Koroğlu
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className={`text-xs space-y-1 p-2.5 rounded-xl border ${hairline}`}>
                <p className="truncate">
                  <span className={subText}>Haradan: </span>
                  <span className="font-semibold">{routeFrom?.label}</span>
                </p>
                <p className="truncate">
                  <span className={subText}>Hara: </span>
                  <span className="font-semibold">{routeTo.label}</span>
                </p>
              </div>

              {routeBusy && (
                <div className={`flex items-center gap-2 text-xs py-2 ${subText}`}>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Marşrut hesablanır...</span>
                </div>
              )}
              {routeError && <p className="text-[11px] text-amber-400 leading-relaxed">{routeError}</p>}

              {metroPlan && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                    <span>≈ {metroPlan.estimatedMinutes} dəq</span>
                    <span className={subText}>
                      {metroPlan.stopsCount} dayanacaq
                      {metroPlan.transfersCount > 0 ? ` · ${metroPlan.transfersCount} keçid` : ''}
                    </span>
                  </div>
                  <div className="space-y-1.5 text-[11px]">
                    <p className={subText}>
                      Piyada: {formatDist(metroPlan.fromWalkMeters)} → <strong>{metroPlan.originStation.nameAz}</strong>
                    </p>
                    {metroPlan.legs.map((leg, i) => (
                      <div key={i} className={`p-2 rounded-xl border ${hairline} flex items-center gap-2`}>
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: leg.kind === 'ride' ? leg.lineColor : '#ffffff' }}
                        />
                        <span>
                          {leg.kind === 'transfer'
                            ? `Keçid: ${leg.from.nameAz} → ${leg.to.nameAz}`
                            : `${leg.lineCode} (${leg.lineNameAz}): ${leg.from.nameAz} → ${leg.to.nameAz} (${leg.stops.length - 1} stansiya)`}
                        </span>
                      </div>
                    ))}
                    <p className={subText}>
                      <strong>{metroPlan.destStation.nameAz}</strong> → piyada {formatDist(metroPlan.toWalkMeters)}
                    </p>
                  </div>
                </div>
              )}

              {roadRoute && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                    <span>{formatDurationAz(roadRoute.durationSeconds)}</span>
                    <span className={subText}>{formatDist(roadRoute.distanceMeters)}</span>
                  </div>
                  <div className={`max-h-40 overflow-y-auto divide-y ${hairline} text-[11px]`}>
                    {roadRoute.steps.slice(0, 12).map((st) => (
                      <div key={st.id} className="py-1.5 flex items-center justify-between gap-2">
                        <span className="truncate">{st.instruction}</span>
                        <span className={`shrink-0 tabular-nums ${subText}`}>
                          {formatDist(st.distanceMeters)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 6. Custom Saved Markers Drawer */}
      {panel === 'markers' && (
        <div className={`u-map-scroll fixed sm:absolute bottom-20 left-3 right-3 sm:right-auto sm:w-[350px] max-h-[56vh] overflow-y-auto z-30 rounded-3xl p-4 space-y-3 ${glassSurface}`}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Mənim markerlərim ({savedMarkers.length})</h3>
            <button type="button" onClick={() => setPanel('none')} className="p-1 cursor-pointer opacity-70">
              <X className="w-4 h-4" />
            </button>
          </div>
          {savedMarkers.length === 0 ? (
            <p className={`text-xs py-6 text-center leading-relaxed ${subText}`}>
              Xəritədə istənilən nöqtəyə toxunub &quot;Marker əlavə et&quot; basın.
            </p>
          ) : (
            <div className={`divide-y ${hairline}`}>
              {savedMarkers.map((mk) => (
                <div key={mk.id} className="py-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPanel('none');
                      mapRef.current?.flyTo({
                        center: [mk.lng, mk.lat],
                        zoom: 15,
                        pitch: 46,
                        duration: 750,
                      });
                    }}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className="text-xs font-semibold truncate">{mk.name}</p>
                    <p className={`text-[11px] truncate ${subText}`}>
                      {mk.note || `${mk.lat.toFixed(4)}, ${mk.lng.toFixed(4)}`}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteMarker(mk.id)}
                    aria-label="Markeri sil"
                    className="p-1.5 text-rose-400 cursor-pointer hover:opacity-80"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 7. 3D Theme / Terrain / Weather Radar Layers Drawer */}
      {panel === 'layers' && (
        <div className={`fixed sm:absolute bottom-20 sm:bottom-auto sm:top-[64px] left-3 right-3 sm:left-auto sm:right-16 sm:w-[320px] z-30 rounded-3xl p-4 space-y-3.5 ${glassSurface}`}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">U xəritə qatları</h3>
            <button type="button" onClick={() => setPanel('none')} className="p-1 cursor-pointer opacity-70">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(U_MAP_THEMES) as UMapTheme[]).map((key) => {
              const tMeta = U_MAP_THEMES[key];
              const act = theme === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => void handleSwitchTheme(key)}
                  className={`rounded-2xl p-1.5 border cursor-pointer transition-all ${
                    act ? (isLightUI ? 'border-black scale-[1.02]' : 'border-white scale-[1.02]') : hairline
                  }`}
                >
                  <div className="h-10 rounded-xl mb-1" style={{ background: tMeta.swatch }} />
                  <p className="text-[11px] font-semibold truncate">{tMeta.label}</p>
                </button>
              );
            })}
          </div>

          <div className="space-y-2 text-xs">
            <button
              type="button"
              onClick={() => void handleSwitchTheme(theme === 'satellite' ? 'drone' : 'satellite')}
              className={`w-full min-h-[42px] px-3 rounded-xl flex items-center justify-between cursor-pointer ${btnGhost}`}
            >
              <span className="flex items-center gap-2 font-semibold">
                <Satellite className="w-4 h-4" />
                <span>Peyk 3D görünüş</span>
              </span>
              <span className={theme === 'satellite' ? 'font-bold' : subText}>
                {theme === 'satellite' ? 'Aktiv' : 'Keç'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTerrainEnabled((v) => !v)}
              className={`w-full min-h-[42px] px-3 rounded-xl flex items-center justify-between cursor-pointer ${btnGhost}`}
            >
              <span className="flex items-center gap-2 font-semibold">
                <Mountain className="w-4 h-4" />
                <span>3D Dağ Relyefi</span>
              </span>
              <span className={terrainEnabled ? 'font-bold' : subText}>
                {terrainEnabled ? 'Aktiv' : 'Bağlı'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMetroVisible((v) => !v)}
              className={`w-full min-h-[42px] px-3 rounded-xl flex items-center justify-between cursor-pointer ${btnGhost}`}
            >
              <span className="flex items-center gap-2 font-semibold">
                <TrainFront className="w-4 h-4" />
                <span>Bakı Metrosu (27 stansiya)</span>
              </span>
              <span className={metroVisible ? 'font-bold' : subText}>
                {metroVisible ? 'Aktiv' : 'Bağlı'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setRadarVisible((v) => !v)}
              className={`w-full min-h-[42px] px-3 rounded-xl flex items-center justify-between cursor-pointer ${btnGhost}`}
            >
              <span className="flex items-center gap-2 font-semibold">
                <CloudRain className="w-4 h-4" />
                <span>Canlı yağıntı radarı</span>
              </span>
              <span className={radarVisible ? 'font-bold' : subText}>
                {radarVisible ? 'Aktiv' : 'Bağlı'}
              </span>
            </button>
          </div>

          {liveWeather && (
            <div className={`text-[11px] flex items-center justify-between pt-2 border-t ${hairline} ${subText} tabular-nums`}>
              <span>
                {liveWeather.tempC}°C · {liveWeather.condition}
              </span>
              <span>
                {liveWeather.windKmh !== null ? `${liveWeather.windKmh} km/s` : ''}
                {liveWeather.elevationM !== null ? ` · ${liveWeather.elevationM} m` : ''}
              </span>
            </div>
          )}

          <p className={`text-[10px] text-center ${subText} tabular-nums`}>
            Miqyas: {zoomDisplay} · Meyl: {is3D ? '3D' : '2D'} · Məlumat: OpenStreetMap &amp; OpenFreeMap
          </p>
        </div>
      )}

      {/* Selected Baku Metro Station Detail Sheet */}
      {selectedStation && (
        <div className={`fixed bottom-20 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-[400px] z-30 rounded-3xl p-4 space-y-3 ${glassSurface}`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap mb-1">
                {selectedStation.lines.map((lId) => {
                  const line = BAKU_METRO_LINES[lId];
                  return (
                    <span
                      key={lId}
                      className="text-[10px] font-bold px-2 py-0.5 rounded-md text-white"
                      style={{ backgroundColor: line.color }}
                    >
                      {line.code} · {line.nameAz}
                    </span>
                  );
                })}
              </div>
              <h3 className="text-base font-bold truncate">{selectedStation.nameAz}</h3>
              <p className={`text-[11px] ${subText}`}>
                {selectedStation.district} · Açılışı: {selectedStation.opened}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedStation(null)}
              className="p-1.5 cursor-pointer opacity-70 hover:opacity-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {selectedStation.note && (
            <p className={`text-xs leading-relaxed ${subText}`}>{selectedStation.note}</p>
          )}

          {selectedStation.transfers && selectedStation.transfers.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {selectedStation.transfers.map((tid) => {
                const target = getMetroStationById(tid);
                if (!target) return null;
                return (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => {
                      setSelectedStation(target);
                      mapRef.current?.flyTo({
                        center: [target.lng, target.lat],
                        zoom: 15,
                        duration: 500,
                      });
                    }}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer ${btnGhost}`}
                  >
                    Keçid → {target.nameAz}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                startDirectionsTo({
                  label: `${selectedStation.nameAz} m/st`,
                  lat: selectedStation.lat,
                  lng: selectedStation.lng,
                })
              }
              className={`flex-1 min-h-[42px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${btnPrimary}`}
            >
              <Navigation className="w-4 h-4" />
              <span>Yol göstər</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const { lat, lng } = selectedStation;
                setSelectedStation(null);
                setPanel('nearby');
                void runNearbySearch('all', { lat, lng });
              }}
              className={`flex-1 min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${btnGhost}`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Yaxınlıqda</span>
            </button>
          </div>
        </div>
      )}

      {/* Selected Tapped Place Sheet (Add Marker / Route / Nearby) */}
      {selectedPlace && !selectedStation && (
        <div className={`fixed bottom-20 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-[400px] z-30 rounded-3xl p-4 space-y-3 ${glassSurface}`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-bold truncate">{selectedPlace.name}</h3>
              <p className={`text-[11px] line-clamp-2 ${subText}`}>{selectedPlace.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPlace(null)}
              className="p-1.5 cursor-pointer opacity-70 hover:opacity-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              value={newMarkerName}
              onChange={(e) => setNewMarkerName(e.target.value)}
              placeholder="Marker adı..."
              maxLength={48}
              className={`min-h-[38px] px-3 rounded-xl text-xs border focus:outline-none ${hairline} ${
                isLightUI ? 'bg-black/[0.04]' : 'bg-white/[0.06]'
              }`}
            />
            <button
              type="button"
              onClick={handleAddCustomMarker}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${btnGhost}`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>Marker əlavə et</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                startDirectionsTo({
                  label: selectedPlace.name,
                  lat: selectedPlace.lat,
                  lng: selectedPlace.lng,
                })
              }
              className={`flex-1 min-h-[42px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${btnPrimary}`}
            >
              <Navigation className="w-4 h-4" />
              <span>Yol göstər</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const { lat, lng } = selectedPlace;
                setSelectedPlace(null);
                setPanel('nearby');
                void runNearbySearch('all', { lat, lng });
              }}
              className={`flex-1 min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${btnGhost}`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Yaxınlıqda</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
