import React from 'react';
import {
  Bike,
  Bookmark,
  Car,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Compass,
  Copy,
  Crosshair,
  Droplets,
  Footprints,
  Globe2,
  Grid,
  Layers,
  Loader2,
  MapPin,
  Minus,
  Mountain,
  Navigation,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Route,
  Ruler,
  Satellite,
  Search,
  Share2,
  Sun,
  Trash2,
  Wind,
  X,
} from 'lucide-react';
import {
  AZERBAIJAN_LANDMARKS,
  bearingDegrees,
  bearingToAzLabel,
  CATEGORY_COLOR_MAP,
  CATEGORY_CONFIG,
  formatCoordsDMS,
  formatDistance,
  formatDuration,
  formatTimeShort,
  type HubTab,
  type LiveRadar,
  type LiveWeather,
  type MapLayerFilters,
  type MapPlace,
  type MapStyle,
  type NearbyCategory,
  QUICK_CITIES,
  type RouteSummary,
  type SatelliteLandmark,
  type SavedPin,
  TILE_LAYERS,
  type TravelMode,
} from './mapData';
import { ECONOMIC_REGIONS } from './azerbaijanAtlas';

interface MapControlHubProps {
  open: boolean;
  onClose: () => void;
  hubTab: HubTab;
  onTabChange: (tab: HubTab) => void;
  mapStyle: MapStyle;
  onSelectStyle: (style: MapStyle) => void;
  viewMeta: { lat: number; lng: number; zoom: number };
  weather: LiveWeather | null;
  radar: LiveRadar | null;
  radarEnabled: boolean;
  onToggleRadar: () => void;
  loadingLive: boolean;
  onRefreshLive: () => void;
  trackingGps: boolean;
  onToggleTracking: () => void;
  locating: boolean;
  onLocateMe: () => void;
  measureMode: boolean;
  onToggleMeasure: () => void;
  gridEnabled: boolean;
  onToggleGrid: () => void;
  tourActive: boolean;
  onToggleTour: () => void;
  activeLandmarkId: string | null;
  onFlyToLandmark: (lm: SatelliteLandmark) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetBaku: () => void;
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
  searchResults: MapPlace[];
  searching: boolean;
  searchError: string;
  onSearchSubmit: (e: React.FormEvent) => void;
  onFocusPlace: (place: MapPlace, zoom?: number, reloadNearby?: boolean, closeHub?: boolean) => void;
  activeCategory: NearbyCategory;
  onSelectCategory: (cat: NearbyCategory) => void;
  nearbyPlaces: MapPlace[];
  loadingNearby: boolean;
  onRefreshNearby: () => void;
  travelMode: TravelMode;
  routing: boolean;
  routeInfo: RouteSummary | null;
  onChangeTravelMode: (mode: TravelMode) => void;
  onComputeRoute: (target: { name: string; lat: number; lng: number }, mode: TravelMode) => void;
  onClearRoute: () => void;
  savedPins: SavedPin[];
  onDeletePin: (pinId: string) => void;
  onCopyText: (text: string, msg: string) => void;
  onShareLocation: (title: string, lat: number, lng: number, address?: string) => void;
  layerFilters: MapLayerFilters;
  onToggleLayerFilter: (key: keyof MapLayerFilters) => void;
}

function WeatherGlyph({ kind }: { kind: LiveWeather['kind'] }) {
  switch (kind) {
    case 'clear':
      return <Sun className="w-5 h-5 text-amber-300" />;
    case 'fog':
      return <CloudFog className="w-5 h-5 text-slate-300" />;
    case 'rain':
      return <CloudRain className="w-5 h-5 text-sky-300" />;
    case 'snow':
      return <CloudSnow className="w-5 h-5 text-cyan-200" />;
    case 'storm':
      return <CloudLightning className="w-5 h-5 text-yellow-300" />;
    default:
      return <Cloud className="w-5 h-5 text-slate-200" />;
  }
}

export const MapControlHub: React.FC<MapControlHubProps> = (props) => {
  const {
    open,
    hubTab,
    onTabChange,
    mapStyle,
    onSelectStyle,
    viewMeta,
    weather,
    radar,
    radarEnabled,
    onToggleRadar,
    loadingLive,
    onRefreshLive,
    trackingGps,
    onToggleTracking,
    locating,
    onLocateMe,
    measureMode,
    onToggleMeasure,
    gridEnabled,
    onToggleGrid,
    tourActive,
    onToggleTour,
    activeLandmarkId,
    onFlyToLandmark,
    onZoomIn,
    onZoomOut,
    onResetBaku,
    searchQuery,
    onSearchQueryChange,
    searchResults,
    searching,
    searchError,
    onSearchSubmit,
    onFocusPlace,
    activeCategory,
    onSelectCategory,
    nearbyPlaces,
    loadingNearby,
    onRefreshNearby,
    travelMode,
    routing,
    routeInfo,
    onChangeTravelMode,
    onComputeRoute,
    onClearRoute,
    savedPins,
    onDeletePin,
    onCopyText,
    onShareLocation,
    layerFilters,
    onToggleLayerFilter,
    onClose,
  } = props;

  const activeLayer = TILE_LAYERS[mapStyle];
  const creatorPostsCount = savedPins.filter((p) => p.kind === 'creator_post').length;
  const markerPinsCount = savedPins.filter((p) => p.kind !== 'creator_post').length + nearbyPlaces.length;

  return (
    <div
      aria-hidden={!open}
      className={`fixed inset-0 z-[460] bg-black/50 backdrop-blur-[2px] flex items-end sm:justify-end sm:p-4 transition-opacity duration-300 ease-out ${
        open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full sm:w-[424px] max-h-[86vh] bg-[#0d1321]/98 backdrop-blur-2xl border-t sm:border border-white/14 rounded-t-[30px] sm:rounded-[30px] flex flex-col shadow-[0_24px_70px_rgba(0,0,0,0.65)] overflow-hidden pb-safe origin-bottom sm:origin-bottom-right transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          open
            ? 'translate-y-0 scale-100 opacity-100'
            : 'translate-y-8 sm:translate-y-5 scale-95 opacity-0'
        }`}
      >
        {/* Header */}
        <div className="px-4 pt-3 pb-2.5 border-b border-white/[0.08] space-y-2.5 shrink-0">
          <div className="w-10 h-1 rounded-full bg-white/25 mx-auto sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#2563eb]/35 to-[#06b6d4]/25 border border-[#38bdf8]/40 flex items-center justify-center text-[#7dd3fc] shrink-0">
                <Globe2 className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm font-extrabold text-white leading-tight truncate tracking-tight">
                  U xəritə
                </h2>
                <p className="text-[10px] text-[#94a3b8] truncate tabular-nums">
                  {activeLayer.label}
                  {radarEnabled ? ' · Radar' : ''}
                  {trackingGps ? ' · Canlı GPS' : ''} · Z{viewMeta.zoom}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Bağla"
              className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.14] flex items-center justify-center text-[#cbd5e1] cursor-pointer shrink-0 transition-transform duration-200 active:scale-90"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Map Layer Category Filters (Markers, Creator Posts, Trending Spots) */}
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                {
                  key: 'markers',
                  label: 'İşarələr',
                  count: markerPinsCount,
                  dot: '#38bdf8',
                  activeCls: 'bg-sky-500/20 border-sky-400/70 text-sky-100',
                },
                {
                  key: 'creatorPosts',
                  label: 'Paylaşımlar',
                  count: creatorPostsCount,
                  dot: '#a855f7',
                  activeCls: 'bg-purple-500/20 border-purple-400/70 text-purple-100',
                },
                {
                  key: 'trendingSpots',
                  label: 'Trendlər',
                  count: AZERBAIJAN_LANDMARKS.length,
                  dot: '#f59e0b',
                  activeCls: 'bg-amber-500/20 border-amber-400/70 text-amber-100',
                },
              ] as const
            ).map((f) => {
              const active = layerFilters[f.key];
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => onToggleLayerFilter(f.key)}
                  aria-pressed={active}
                  className={`h-8 px-2 rounded-xl border text-[10.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all duration-200 active:scale-95 ${
                    active
                      ? f.activeCls
                      : 'bg-[#080d17] border-white/[0.07] text-[#6f7b91] hover:text-[#cbd5e1]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 transition-opacity duration-200 ${
                      active ? 'opacity-100' : 'opacity-30'
                    }`}
                    style={{ backgroundColor: f.dot }}
                  />
                  <span className="truncate">{f.label}</span>
                  <span className="text-[9.5px] opacity-75 tabular-nums">{f.count}</span>
                </button>
              );
            })}
          </div>

          {/* 5-Tab Clean Hub Navigation */}
          <div className="grid grid-cols-5 gap-1 bg-[#080d17] p-1 rounded-xl border border-white/[0.07]">
            {(
              [
                { id: 'main', label: 'Əsas' },
                { id: 'explore', label: 'Kəşf' },
                { id: 'places', label: 'Məkan' },
                { id: 'route', label: 'Yol' },
                { id: 'saved', label: `Yad(${savedPins.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`h-8 rounded-lg text-[10.5px] font-bold transition-all duration-200 cursor-pointer whitespace-nowrap active:scale-95 ${
                  hubTab === tab.id
                    ? 'bg-[#2563eb] text-white shadow-[0_2px_10px_rgba(37,99,235,0.45)]'
                    : 'text-[#8b95a7] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {hubTab === 'main' && (
            <>
              {/* Live Satellite Telemetry & Weather */}
              <div className="rounded-2xl bg-[#141c2e] border border-white/[0.09] p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#080d17] border border-white/[0.07] flex items-center justify-center shrink-0">
                    {weather ? (
                      <WeatherGlyph kind={weather.kind} />
                    ) : loadingLive ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#38bdf8]" />
                    ) : (
                      <Cloud className="w-5 h-5 text-[#6f7b91]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-base font-extrabold text-white tabular-nums">
                        {weather ? `${weather.tempC}°C` : '—'}
                      </span>
                      <span className="text-xs text-[#cbd5e1] truncate font-medium">
                        {weather ? weather.condition : 'Canlı hava yüklənir...'}
                      </span>
                    </div>
                    <div className="flex items-center flex-wrap gap-2.5 text-[10px] text-[#94a3b8] mt-0.5 tabular-nums">
                      {weather?.windKmh !== null && weather?.windKmh !== undefined && (
                        <span className="inline-flex items-center gap-0.5">
                          <Wind className="w-3 h-3 text-[#38bdf8]" />
                          {weather.windKmh} km/s
                        </span>
                      )}
                      {weather?.humidity !== null && weather?.humidity !== undefined && (
                        <span className="inline-flex items-center gap-0.5">
                          <Droplets className="w-3 h-3 text-sky-400" />
                          {weather.humidity}%
                        </span>
                      )}
                      {weather?.elevationM !== null && weather?.elevationM !== undefined && (
                        <span className="inline-flex items-center gap-0.5">
                          <Mountain className="w-3 h-3 text-emerald-400" />
                          {weather.elevationM} m
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onRefreshLive}
                  aria-label="Canlı məlumatı yenilə"
                  className="w-8 h-8 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] flex items-center justify-center text-[#cbd5e1] cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingLive ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {/* Search */}
              <form onSubmit={onSearchSubmit} className="space-y-2">
                <div className="flex gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-4 h-4 text-[#6f7b91] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => onSearchQueryChange(e.target.value)}
                      placeholder="Şəhər, küçə və ya obyekt axtar..."
                      className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#080d17] border border-white/10 text-sm text-white placeholder:text-[#6f7b91] focus:outline-none focus:border-[#38bdf8]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={searching}
                    className="h-10 px-4 rounded-xl qz-blue-btn text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-60 flex items-center"
                  >
                    {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Axtar'}
                  </button>
                </div>
                {searchError && (
                  <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
                    {searchError}
                  </p>
                )}
                {searchResults.length > 0 && (
                  <div className="rounded-xl bg-[#080d17] border border-white/10 divide-y divide-white/[0.06] max-h-48 overflow-y-auto">
                    {searchResults.map((place) => (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => onFocusPlace(place, 16, true, true)}
                        className="w-full px-3 py-2.5 text-left hover:bg-white/[0.05] flex items-start gap-2 cursor-pointer"
                      >
                        <MapPin className="w-4 h-4 text-[#38bdf8] mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{place.name}</div>
                          <div className="text-[10px] text-[#8b95a7] line-clamp-2">
                            {place.displayName}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </form>

              {/* Quick Actions */}
              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={onLocateMe}
                  className="h-14 rounded-2xl bg-[#2563eb] hover:bg-[#1d4ed8] text-white flex flex-col items-center justify-center gap-1 text-[10px] font-bold cursor-pointer"
                >
                  {locating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Crosshair className="w-4 h-4" />
                  )}
                  <span>Yerim</span>
                </button>
                <button
                  type="button"
                  onClick={onZoomIn}
                  className="h-14 rounded-2xl bg-[#141c2e] hover:bg-[#1c2740] border border-white/[0.08] text-white flex flex-col items-center justify-center gap-1 text-[10px] font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[#38bdf8]" />
                  <span>Yaxın</span>
                </button>
                <button
                  type="button"
                  onClick={onZoomOut}
                  className="h-14 rounded-2xl bg-[#141c2e] hover:bg-[#1c2740] border border-white/[0.08] text-white flex flex-col items-center justify-center gap-1 text-[10px] font-semibold cursor-pointer"
                >
                  <Minus className="w-4 h-4 text-[#38bdf8]" />
                  <span>Uzaq</span>
                </button>
                <button
                  type="button"
                  onClick={onResetBaku}
                  className="h-14 rounded-2xl bg-[#141c2e] hover:bg-[#1c2740] border border-white/[0.08] text-white flex flex-col items-center justify-center gap-1 text-[10px] font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-amber-400" />
                  <span>Azərbaycan</span>
                </button>
              </div>

              {/* Aerospace Tools Grid */}
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={onToggleRadar}
                  className={`py-2.5 px-1 rounded-2xl border flex flex-col items-center justify-center gap-1 text-[10px] font-bold cursor-pointer transition-colors ${
                    radarEnabled
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-[#141c2e] border-white/[0.08] text-[#cbd5e1] hover:bg-[#1c2740]'
                  }`}
                >
                  <CloudRain className="w-4 h-4 text-sky-300" />
                  <span>Hava Radar</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleTracking}
                  className={`py-2.5 px-1 rounded-2xl border flex flex-col items-center justify-center gap-1 text-[10px] font-bold cursor-pointer transition-colors ${
                    trackingGps
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-[#141c2e] border-white/[0.08] text-[#cbd5e1] hover:bg-[#1c2740]'
                  }`}
                >
                  <Radio
                    className={`w-4 h-4 ${trackingGps ? 'text-emerald-300 animate-pulse' : 'text-[#94a3b8]'}`}
                  />
                  <span>Canlı GPS</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleMeasure}
                  className={`py-2.5 px-1 rounded-2xl border flex flex-col items-center justify-center gap-1 text-[10px] font-bold cursor-pointer transition-colors ${
                    measureMode
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-[#141c2e] border-white/[0.08] text-[#cbd5e1] hover:bg-[#1c2740]'
                  }`}
                >
                  <Ruler className="w-4 h-4 text-cyan-300" />
                  <span>Ölçü</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleGrid}
                  aria-pressed={gridEnabled}
                  className={`py-2.5 px-1 rounded-2xl border flex flex-col items-center justify-center gap-1 text-[10px] font-bold cursor-pointer transition-all duration-300 ease-out active:scale-95 ${
                    gridEnabled
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200 shadow-[0_0_16px_rgba(245,158,11,0.28)] scale-[1.02]'
                      : 'bg-[#141c2e] border-white/[0.08] text-[#cbd5e1] hover:bg-[#1c2740]'
                  }`}
                >
                  <Grid
                    className={`w-4 h-4 text-amber-300 transition-transform duration-300 ease-out ${
                      gridEnabled ? 'rotate-90 scale-110' : 'rotate-0 scale-100'
                    }`}
                  />
                  <span>Şəbəkə</span>
                </button>
              </div>
              {radarEnabled && (
                <p className="text-[10px] text-sky-300/90 -mt-2 px-1">
                  30 günlük hava radarı · Yalnız yağış, qar və şimşək
                  {radar?.updatedAt ? ` · ${formatTimeShort(radar.updatedAt)}` : ''}
                </p>
              )}

              {/* Visual Satellite & Map Style Cards */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#94a3b8]">
                  <Layers className="w-3.5 h-3.5 text-[#38bdf8]" />
                  <span>Peyk və Xəritə Qatları</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(TILE_LAYERS) as MapStyle[]).map((styleKey) => {
                    const cfg = TILE_LAYERS[styleKey];
                    const active = mapStyle === styleKey;
                    return (
                      <button
                        key={styleKey}
                        type="button"
                        onClick={() => onSelectStyle(styleKey)}
                        className={`p-2 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                          active
                            ? 'bg-[#2563eb]/20 border-[#38bdf8] text-white shadow-[0_0_0_1px_rgba(56,189,248,0.25)]'
                            : 'bg-[#141c2e] border-white/[0.08] text-[#cbd5e1] hover:bg-[#1c2740]'
                        }`}
                      >
                        <div
                          className="w-10 h-10 rounded-xl border border-white/15 shrink-0 flex items-center justify-center"
                          style={{ background: cfg.swatch }}
                        >
                          {cfg.isSatellite ? (
                            <Satellite className="w-4 h-4 text-white drop-shadow" />
                          ) : styleKey === 'azRelief' ? (
                            <Mountain className="w-4 h-4 text-white drop-shadow" />
                          ) : cfg.isCustomAtlas ? (
                            <Globe2 className="w-4 h-4 text-white drop-shadow" />
                          ) : (
                            <MapPin className="w-4 h-4 text-white drop-shadow" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11.5px] font-bold truncate leading-tight">
                            {cfg.label}
                          </div>
                          <div className="text-[9.5px] text-[#94a3b8] truncate mt-0.5">
                            {cfg.sublabel}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Azerbaijan Cities */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold text-[#94a3b8]">Azərbaycan şəhərləri</div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_CITIES.map((city) => (
                    <button
                      key={city.name}
                      type="button"
                      onClick={() =>
                        onFocusPlace(
                          {
                            id: `city_${city.name}`,
                            name: city.name,
                            displayName: `${city.name}, Azərbaycan`,
                            lat: city.lat,
                            lng: city.lng,
                            categoryLabel: 'Şəhər',
                          },
                          city.zoom,
                          true,
                          true
                        )
                      }
                      className="px-3 py-1.5 rounded-full bg-[#141c2e] hover:bg-[#1d2a46] border border-white/[0.08] text-xs font-semibold text-[#e2e8f0] cursor-pointer"
                    >
                      {city.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Aerospace Coordinates Readout */}
              <div className="rounded-2xl bg-[#080d17] border border-white/[0.08] p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-mono text-[#7dd3fc] truncate tabular-nums">
                    {formatCoordsDMS(viewMeta.lat, viewMeta.lng)}
                  </div>
                  <div className="text-[11px] font-mono text-[#94a3b8] tabular-nums truncate mt-0.5">
                    {viewMeta.lat.toFixed(6)}, {viewMeta.lng.toFixed(6)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onShareLocation('U xəritə nöqtəsi', viewMeta.lat, viewMeta.lng)
                    }
                    aria-label="Paylaş"
                    className="w-8 h-8 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] text-white flex items-center justify-center cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onCopyText(
                        `${viewMeta.lat.toFixed(6)}, ${viewMeta.lng.toFixed(6)}`,
                        'Koordinat kopyalandı'
                      )
                    }
                    className="h-8 px-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] text-[11px] font-semibold text-white flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Kopyala</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {hubTab === 'explore' && (
            <div className="space-y-3">
              {/* Guided Satellite Tour Button */}
              <div className="rounded-2xl bg-gradient-to-r from-[#1d4ed8]/30 via-[#0284c7]/25 to-[#06b6d4]/20 border border-[#38bdf8]/35 p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-white">Azərbaycan Turu</div>
                  <p className="text-[10.5px] text-[#cbd5e1] mt-0.5 leading-snug">
                    {AZERBAIJAN_LANDMARKS.length} məşhur yeri ardıcıl gəz
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onToggleTour}
                  className={`h-9 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 ${
                    tourActive
                      ? 'bg-rose-500 text-white'
                      : 'qz-blue-btn text-white'
                  }`}
                >
                  {tourActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{tourActive ? 'Dayandır' : 'Başlat'}</span>
                </button>
              </div>

              {/* 14 Economic Regions Quick Explorer */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold text-[#94a3b8]">14 İqtisadi Rayon</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ECONOMIC_REGIONS.map((reg) => (
                    <button
                      key={reg.id}
                      type="button"
                      onClick={() =>
                        onFocusPlace(
                          {
                            id: `reg_${reg.id}`,
                            name: reg.name,
                            displayName: `${reg.highlight} · Mərkəz: ${reg.capital} (${reg.areaKm2.toLocaleString('az-AZ')} km²)`,
                            lat: reg.center[0],
                            lng: reg.center[1],
                            categoryLabel: 'İqtisadi rayon',
                          },
                          9,
                          false,
                          true
                        )
                      }
                      className="text-left px-2.5 py-2 rounded-xl bg-[#141c2e] hover:bg-[#1c2740] border border-white/[0.08] cursor-pointer transition-colors min-w-0"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/25"
                          style={{ backgroundColor: reg.borders.atlas }}
                        />
                        <span className="text-[11px] font-bold text-white truncate">
                          {reg.name}
                        </span>
                      </div>
                      <div className="text-[9.5px] text-[#8b95a7] truncate mt-0.5 pl-4">
                        {reg.capital} · {reg.areaKm2.toLocaleString('az-AZ')} km²
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Landmark Cards */}
              <div className="grid grid-cols-1 gap-2">
                {AZERBAIJAN_LANDMARKS.map((lm) => {
                  const isActive = activeLandmarkId === lm.id;
                  return (
                    <button
                      key={lm.id}
                      type="button"
                      onClick={() => onFlyToLandmark(lm)}
                      className={`w-full text-left rounded-2xl border p-3 transition-all cursor-pointer flex items-start gap-3 ${
                        isActive
                          ? 'bg-[#2563eb]/20 border-[#38bdf8]'
                          : 'bg-[#141c2e] border-white/[0.08] hover:bg-[#1c2740]'
                      }`}
                    >
                      <span
                        className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center border border-white/15 mt-0.5"
                        style={{ backgroundColor: `${lm.accent}25`, color: lm.accent }}
                      >
                        <Compass className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white truncate">{lm.name}</span>
                          <span className="text-[10px] font-semibold text-[#7dd3fc] shrink-0">
                            {lm.region}
                          </span>
                        </div>
                        <p className="text-[10.5px] text-[#94a3b8] mt-0.5 line-clamp-2 leading-relaxed">
                          {lm.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {hubTab === 'places' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white">Ətrafdakı real məkanlar</span>
                <button
                  type="button"
                  disabled={loadingNearby}
                  onClick={onRefreshNearby}
                  className="h-8 px-2.5 rounded-xl bg-[#2563eb]/20 border border-[#38bdf8]/35 text-[11px] font-semibold text-[#7dd3fc] flex items-center gap-1 cursor-pointer"
                >
                  {loadingNearby ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3 h-3" />
                  )}
                  <span>Yenilə</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {CATEGORY_CONFIG.map(({ id, label, color, Icon }) => {
                  const active = activeCategory === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectCategory(id)}
                      className={`px-2.5 py-1.5 rounded-full border text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                        active
                          ? 'bg-[#2563eb] border-[#38bdf8]/60 text-white'
                          : 'bg-[#141c2e] border-white/[0.08] text-[#cbd5e1]'
                      }`}
                    >
                      <Icon className="w-3 h-3 shrink-0" />
                      <span style={!active ? { color } : undefined}>•</span>
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              {loadingNearby ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#8b95a7]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#38bdf8]" />
                  <span>Məkanlar axtarılır...</span>
                </div>
              ) : nearbyPlaces.length === 0 ? (
                <p className="text-xs text-[#8b95a7] py-6 text-center">
                  Bu ərazidə məkan tapılmadı. Xəritəni sürüşdürüb &quot;Yenilə&quot; basın.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {nearbyPlaces.map((place) => {
                    const color = CATEGORY_COLOR_MAP[place.category || 'all'] || '#38bdf8';
                    const dir = bearingToAzLabel(
                      bearingDegrees([viewMeta.lat, viewMeta.lng], [place.lat, place.lng])
                    );
                    return (
                      <div
                        key={place.id}
                        className="flex items-center gap-2 rounded-xl bg-[#080d17] border border-white/[0.07] px-3 py-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => onFocusPlace(place, 17, false, true)}
                          className="flex-1 min-w-0 text-left flex items-center gap-2.5 cursor-pointer"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: color }}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              {place.name}
                            </div>
                            <div className="text-[10px] text-[#8b95a7] truncate tabular-nums">
                              {place.categoryLabel || 'Məkan'}
                              {typeof place.distanceMeters === 'number'
                                ? ` · ${formatDistance(place.distanceMeters)} · ${dir}`
                                : ''}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onComputeRoute(
                              { name: place.name, lat: place.lat, lng: place.lng },
                              travelMode
                            )
                          }
                          aria-label="Yol göstər"
                          className="w-8 h-8 rounded-lg bg-[#2563eb]/20 text-[#38bdf8] flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {hubTab === 'route' && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'driving', label: 'Maşın', Icon: Car },
                    { id: 'foot', label: 'Piyada', Icon: Footprints },
                    { id: 'bike', label: 'Velo', Icon: Bike },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    disabled={routing}
                    onClick={() => onChangeTravelMode(id)}
                    className={`h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      travelMode === id
                        ? 'bg-[#2563eb] text-white'
                        : 'bg-[#141c2e] border border-white/[0.08] text-[#cbd5e1]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              {routeInfo ? (
                <div className="rounded-2xl bg-[#080d17] border border-[#38bdf8]/35 p-3.5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm font-bold text-[#38bdf8]">
                        <Route className="w-4 h-4" />
                        <span>
                          {formatDistance(routeInfo.distanceMeters)} ·{' '}
                          {formatDuration(routeInfo.durationSeconds)}
                        </span>
                      </div>
                      <div className="text-xs text-[#cbd5e1] truncate mt-0.5">
                        Hədəf: {routeInfo.toName}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onClearRoute}
                      className="text-xs font-semibold text-rose-300 hover:text-rose-200 cursor-pointer"
                    >
                      Sil
                    </button>
                  </div>

                  {routeInfo.steps.length > 0 && (
                    <ol className="space-y-1.5 pt-2 border-t border-white/[0.07]">
                      {routeInfo.steps.map((st, idx) => (
                        <li
                          key={st.id}
                          className="flex items-start justify-between gap-2 text-xs"
                        >
                          <span className="text-[#e2e8f0] leading-relaxed">
                            <span className="text-[#38bdf8] font-bold mr-1.5">{idx + 1}.</span>
                            {st.instruction}
                          </span>
                          {st.distanceMeters > 0 && (
                            <span className="text-[11px] text-[#6f7b91] tabular-nums shrink-0">
                              {formatDistance(st.distanceMeters)}
                            </span>
                          )}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl bg-[#080d17] border border-white/[0.07] p-5 text-center space-y-2">
                  <Navigation className="w-6 h-6 text-[#38bdf8] mx-auto" />
                  <p className="text-xs text-[#cbd5e1] font-semibold">Marşrut seçilməyib</p>
                  <p className="text-[11px] text-[#8b95a7] leading-relaxed">
                    Xəritədə istənilən nöqtəyə toxunub &quot;Yol göstər&quot; basın və ya{' '}
                    <span className="text-white font-medium">Məkan</span> bölməsindən yer seçin.
                  </p>
                </div>
              )}
            </div>
          )}

          {hubTab === 'saved' && (
            <div className="space-y-2">
              {savedPins.length === 0 ? (
                <div className="rounded-2xl bg-[#080d17] border border-white/[0.07] p-5 text-center space-y-2">
                  <Bookmark className="w-6 h-6 text-amber-400 mx-auto" />
                  <p className="text-xs text-[#cbd5e1] font-semibold">
                    Hələ yadda saxlanan yer yoxdur
                  </p>
                  <p className="text-[11px] text-[#8b95a7]">
                    Peyk xəritəsində istənilən nöqtəyə toxunub işarə ilə yadda saxlayın.
                  </p>
                </div>
              ) : (
                savedPins.map((pin) => (
                  <div
                    key={pin.id}
                    className="flex items-center gap-2 rounded-xl bg-[#080d17] border border-white/[0.07] px-3 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onFocusPlace(
                          {
                            id: pin.id,
                            name: pin.label,
                            displayName: pin.address,
                            lat: pin.lat,
                            lng: pin.lng,
                            categoryLabel: 'Yadda saxlanıb',
                          },
                          16,
                          false,
                          true
                        )
                      }
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{
                            backgroundColor: pin.kind === 'creator_post' ? '#a855f7' : '#f59e0b',
                          }}
                        />
                        <div className="text-xs font-bold text-white truncate">{pin.label}</div>
                        {pin.kind === 'creator_post' && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-purple-500/20 border border-purple-400/35 text-purple-200 shrink-0">
                            Paylaşım
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[#8b95a7] truncate pl-3.5">{pin.address}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onComputeRoute({ name: pin.label, lat: pin.lat, lng: pin.lng }, travelMode)
                      }
                      aria-label="Yol göstər"
                      className="w-8 h-8 rounded-lg bg-[#2563eb]/20 text-[#38bdf8] flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onShareLocation(pin.label, pin.lat, pin.lng, pin.address)}
                      aria-label="Paylaş"
                      className="w-8 h-8 rounded-lg bg-white/[0.07] text-[#cbd5e1] flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePin(pin.id)}
                      aria-label="Sil"
                      className="w-8 h-8 rounded-lg bg-rose-500/15 text-rose-300 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
