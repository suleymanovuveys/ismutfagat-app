import L from 'leaflet';
import {
  AZ_CITIES,
  AZ_HIGHWAYS,
  AZ_LAKES_EXTRA,
  AZ_PEAKS,
  AZ_RIDGES,
  AZ_RIVERS,
  type AzCity,
  type AzDistrictFeature,
  type AzerbaijanAtlasGeo,
  type AtlasTheme,
  ECONOMIC_REGION_MAP,
  type EconomicRegionInfo,
} from './azerbaijanAtlas';

export interface AtlasLayerCallbacks {
  onSelectCity: (city: AzCity, region?: EconomicRegionInfo) => void;
  onSelectDistrict: (district: AzDistrictFeature['properties'], region?: EconomicRegionInfo) => void;
  onSelectLandmarkName?: (name: string, description: string, lat: number, lng: number, categoryLabel: string) => void;
}

export interface AtlasLayerHandle {
  group: L.LayerGroup;
  labelsGroup: L.LayerGroup;
  updateLabelsForZoom: (zoom: number) => void;
  clearSelectedDistrict: () => void;
  destroy: () => void;
}

function createEllipsePolygon(
  lat: number,
  lng: number,
  rxMeters: number,
  ryMeters: number,
  rotDeg = 0,
  steps = 28
): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const rad = (rotDeg * Math.PI) / 180;
  const cosR = Math.cos(rad);
  const sinR = Math.sin(rad);
  const metersPerLat = 111_320;
  const metersPerLng = 111_320 * Math.cos((lat * Math.PI) / 180);

  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const x = Math.cos(a) * rxMeters;
    const y = Math.sin(a) * ryMeters;
    const rx = x * cosR - y * sinR;
    const ry = x * sinR + y * cosR;
    pts.push([lat + ry / metersPerLat, lng + rx / metersPerLng]);
  }
  return pts;
}

function ensureAtlasPanes(map: L.Map) {
  const specs: Array<[string, number]> = [
    ['azBackdropPane', 190],
    ['azCaspianPane', 195],
    ['azCountryPane', 210],
    ['azTerrainPane', 220],
    ['azRoadPane', 230],
    ['azGlowPane', 235],
    ['azLabelPane', 248],
  ];
  for (const [name, z] of specs) {
    if (!map.getPane(name)) {
      const pane = map.createPane(name);
      pane.style.zIndex = String(z);
      if (name === 'azGlowPane' || name === 'azBackdropPane' || name === 'azCaspianPane') {
        pane.style.pointerEvents = 'none';
      }
    }
  }
}

export function buildAzerbaijanBorderOverlay(
  map: L.Map,
  atlas: AzerbaijanAtlasGeo
): L.LayerGroup {
  ensureAtlasPanes(map);
  const group = L.layerGroup();

  // Subtle luminous crisp border right over satellite / street tiles
  L.geoJSON(atlas.country as GeoJSON.GeoJsonObject, {
    pane: 'azRoadPane',
    interactive: false,
    style: {
      color: 'rgba(56, 189, 248, 0.36)',
      weight: 6,
      opacity: 1,
      fill: false,
      lineJoin: 'round',
      lineCap: 'round',
    },
  }).addTo(group);

  L.geoJSON(atlas.country as GeoJSON.GeoJsonObject, {
    pane: 'azRoadPane',
    interactive: false,
    style: {
      color: '#e0f2fe',
      weight: 1.75,
      opacity: 0.85,
      fill: false,
      dashArray: undefined,
      lineJoin: 'round',
      lineCap: 'round',
    },
  }).addTo(group);

  group.addTo(map);
  return group;
}

export function buildAzerbaijanAtlasLayers(
  map: L.Map,
  atlas: AzerbaijanAtlasGeo,
  theme: AtlasTheme,
  callbacks: AtlasLayerCallbacks
): AtlasLayerHandle {
  ensureAtlasPanes(map);

  const group = L.layerGroup().addTo(map);
  const labelsGroup = L.layerGroup().addTo(map);

  const palette =
    theme === 'relief'
      ? {
          neighborFill: '#d2c9b3',
          neighborBorder: '#afa489',
          neighborText: 'rgba(92,82,61,0.52)',
          caspianOuter: '#7baec0',
          caspianMid: '#689eb3',
          caspianShallow: '#9ec9d6',
          caspianCoast: '#4e8196',
          waterLabel: 'rgba(30,72,92,0.58)',
          countryGlow: 'rgba(72,110,84,0.22)',
          countryBorder: '#475569',
          districtLineAlpha: 0.34,
          riverCasing: 'rgba(255,255,255,0.45)',
          riverFill: '#3b82a6',
          lakeFill: '#5d9db8',
          lakeStroke: '#386f87',
          ridgeShadow: 'rgba(102,88,62,0.2)',
          ridgeLine: 'rgba(130,112,78,0.4)',
          roadCase: 'rgba(255,252,240,0.65)',
          motorway: '#b45309',
          corridor: '#9a6b35',
          victory: '#c2410c',
          countryTitle: 'rgba(30,41,59,0.22)',
          textClass: 'az-city-text-light',
          peakColor: '#5c4a32',
          capDot: '#b45309',
          cityDot: '#1e293b',
          borderGlowClass: '',
        }
      : theme === 'night'
      ? {
          neighborFill: '#0c101c',
          neighborBorder: '#1f263b',
          neighborText: 'rgba(148,163,184,0.28)',
          caspianOuter: '#060e1f',
          caspianMid: '#09152b',
          caspianShallow: '#0e2240',
          caspianCoast: '#274369',
          waterLabel: 'rgba(125,180,224,0.34)',
          countryGlow: 'rgba(245,185,81,0.38)',
          countryBorder: '#f6c465',
          districtLineAlpha: 0.24,
          riverCasing: 'rgba(14,165,233,0.12)',
          riverFill: '#296b99',
          lakeFill: '#12365e',
          lakeStroke: '#2d689e',
          ridgeShadow: 'rgba(0,0,0,0.38)',
          ridgeLine: 'rgba(255,235,190,0.08)',
          roadCase: 'rgba(245,185,81,0.18)',
          motorway: '#e5b04f',
          corridor: '#c9933c',
          victory: '#fde047',
          countryTitle: 'rgba(254,243,199,0.14)',
          textClass: 'az-city-text-night',
          peakColor: '#cbd5e1',
          capDot: '#fde047',
          cityDot: '#fbbf24',
          borderGlowClass: 'az-border-glow-night',
        }
      : {
          // Default: 'atlas' — Obsidian & Emerald-Sapphire National-Geographic-grade cartography
          neighborFill: '#0b1422',
          neighborBorder: '#24344c',
          neighborText: 'rgba(148,163,184,0.32)',
          caspianOuter: '#082038',
          caspianMid: '#0d3152',
          caspianShallow: '#154b73',
          caspianCoast: '#3ea4cf',
          waterLabel: 'rgba(125,211,252,0.44)',
          countryGlow: 'rgba(56,189,248,0.34)',
          countryBorder: '#8be0f7',
          districtLineAlpha: 0.28,
          riverCasing: 'rgba(56,189,248,0.22)',
          riverFill: '#5ec7eb',
          lakeFill: '#1c6d9c',
          lakeStroke: '#6bd1f2',
          ridgeShadow: 'rgba(2,10,18,0.42)',
          ridgeLine: 'rgba(226,244,250,0.16)',
          roadCase: 'rgba(5,12,22,0.5)',
          motorway: '#e2c27a',
          corridor: '#b6d9cc',
          victory: '#fbbf24',
          countryTitle: 'rgba(224,242,254,0.16)',
          textClass: 'az-city-text-dark',
          peakColor: '#d9eff7',
          capDot: '#fbbf24',
          cityDot: '#e2f5fc',
          borderGlowClass: 'az-border-glow',
        };

  // 0) Delicate cartographic graticule (parallels & meridians)
  const gratColor =
    theme === 'relief'
      ? 'rgba(92,82,61,0.16)'
      : theme === 'night'
      ? 'rgba(245,185,81,0.11)'
      : 'rgba(125,211,252,0.12)';
  const gratTextColor =
    theme === 'relief'
      ? 'rgba(92,82,61,0.48)'
      : theme === 'night'
      ? 'rgba(254,243,199,0.34)'
      : 'rgba(186,230,253,0.38)';
  for (const lat of [38, 39, 40, 41, 42]) {
    L.polyline([[lat, 43.2], [lat, 53.0]], {
      pane: 'azBackdropPane',
      interactive: false,
      color: gratColor,
      weight: 0.75,
      dashArray: '3 5',
    }).addTo(group);
  }
  for (const lng of [44, 45, 46, 47, 48, 49, 50, 51, 52]) {
    L.polyline([[37.4], [43.0]].map(([la]) => [la, lng] as [number, number]), {
      pane: 'azBackdropPane',
      interactive: false,
      color: gratColor,
      weight: 0.75,
      dashArray: '3 5',
    }).addTo(group);
  }

  // 1) Neighbor countries quiet silhouette (contextual Caucasus framing)
  if (atlas.neighbors?.features?.length) {
    L.geoJSON(atlas.neighbors as GeoJSON.GeoJsonObject, {
      pane: 'azBackdropPane',
      interactive: false,
      style: {
        fillColor: palette.neighborFill,
        fillOpacity: 1,
        color: palette.neighborBorder,
        weight: 1,
        opacity: 0.75,
        lineJoin: 'round',
      },
    }).addTo(group);
  }

  // 2) Caspian Sea polygon with multi-ring bathymetry shelf
  if (atlas.caspian) {
    L.geoJSON(atlas.caspian as GeoJSON.GeoJsonObject, {
      pane: 'azCaspianPane',
      interactive: false,
      style: {
        fillColor: palette.caspianOuter,
        fillOpacity: 1,
        color: palette.caspianShallow,
        weight: 14,
        opacity: 0.36,
        lineJoin: 'round',
      },
    }).addTo(group);

    L.geoJSON(atlas.caspian as GeoJSON.GeoJsonObject, {
      pane: 'azCaspianPane',
      interactive: false,
      style: {
        fillColor: palette.caspianMid,
        fillOpacity: 0.72,
        color: palette.caspianCoast,
        weight: 1.6,
        opacity: 0.68,
        lineJoin: 'round',
      },
    }).addTo(group);
  }

  // 3) Outer ambient glow halo behind Azerbaijan (Mainland + Nakhchivan)
  L.geoJSON(atlas.country as GeoJSON.GeoJsonObject, {
    pane: 'azCountryPane',
    interactive: false,
    style: {
      fill: false,
      color: palette.countryGlow,
      weight: 10,
      opacity: 0.9,
      lineJoin: 'round',
      lineCap: 'round',
      className: palette.borderGlowClass,
    },
  }).addTo(group);

  // 4) Interactive 79 official districts colored by their 14 Economic Regions
  let selectedDistrictId: string | null = null;
  let currentFillOpacity = 0.94;

  const districtStyleFor = (feature: GeoJSON.Feature | undefined): L.PathOptions => {
    const props = (feature?.properties || {}) as AzDistrictFeature['properties'];
    const reg = ECONOMIC_REGION_MAP[props.regionId];
    const isSelected = selectedDistrictId === props.id;
    return {
      fillColor: reg ? reg.fills[theme] : '#1c3f4d',
      fillOpacity: isSelected ? Math.min(1, currentFillOpacity + 0.16) : currentFillOpacity,
      color: isSelected
        ? theme === 'relief'
          ? '#b45309'
          : '#fef08a'
        : reg
        ? reg.borders[theme]
        : '#4fa3be',
      weight: isSelected ? 2.4 : 0.85,
      opacity: isSelected ? 0.98 : palette.districtLineAlpha,
      lineJoin: 'round',
    };
  };

  const districtGeo = L.geoJSON(atlas.districts as GeoJSON.GeoJsonObject, {
    pane: 'azCountryPane',
    style: districtStyleFor,
    onEachFeature: (feature, layer) => {
      const props = feature.properties as AzDistrictFeature['properties'];
      const reg = ECONOMIC_REGION_MAP[props.regionId];
      const tipText = reg ? `${props.name} · ${reg.name}` : props.name;
      layer.bindTooltip(tipText, {
        sticky: true,
        direction: 'top',
        offset: [0, -6],
        opacity: 0.94,
      });

      const pathLayer = layer as L.Path;
      layer.on('mouseover', () => {
        pathLayer.setStyle({
          fillOpacity: Math.min(1, currentFillOpacity + 0.14),
          weight: 1.85,
          opacity: 0.94,
        });
        pathLayer.bringToFront();
      });
      layer.on('mouseout', () => {
        districtGeo.resetStyle(layer);
      });
      layer.on('click', (e: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e);
        selectedDistrictId = props.id;
        districtGeo.eachLayer((l) => districtGeo.resetStyle(l));
        pathLayer.bringToFront();
        callbacks.onSelectDistrict(props, reg);
      });
    },
  }).addTo(group);

  const clearSelectedDistrict = () => {
    if (!selectedDistrictId) return;
    selectedDistrictId = null;
    districtGeo.eachLayer((l) => districtGeo.resetStyle(l));
  };

  // 5) Crisp national border outline (Mainland + Nakhchivan)
  L.geoJSON(atlas.country as GeoJSON.GeoJsonObject, {
    pane: 'azCountryPane',
    interactive: false,
    style: {
      fill: false,
      color: palette.countryBorder,
      weight: 2.1,
      opacity: 0.92,
      lineJoin: 'round',
      lineCap: 'round',
    },
  }).addTo(group);

  // 6) Mountain ridge relief strokes (subtle cartographic texture)
  for (const ridge of AZ_RIDGES) {
    L.polyline(ridge, {
      pane: 'azTerrainPane',
      interactive: false,
      color: palette.ridgeShadow,
      weight: 13,
      opacity: 0.75,
      lineCap: 'round',
      lineJoin: 'round',
      smoothFactor: 1.8,
    }).addTo(group);
    L.polyline(ridge, {
      pane: 'azTerrainPane',
      interactive: false,
      color: palette.ridgeLine,
      weight: 1.4,
      dashArray: '4 6',
      opacity: 0.9,
      lineCap: 'round',
      smoothFactor: 1.8,
    }).addTo(group);
  }

  // 7) Real Rivers (double-stroke luminous hydrology)
  for (const r of AZ_RIVERS) {
    L.polyline(r.points, {
      pane: 'azTerrainPane',
      interactive: false,
      color: palette.riverCasing,
      weight: r.width + 3.2,
      opacity: 0.6,
      lineCap: 'round',
      lineJoin: 'round',
      smoothFactor: 1.5,
    }).addTo(group);
    const riverLine = L.polyline(r.points, {
      pane: 'azTerrainPane',
      color: palette.riverFill,
      weight: r.width,
      opacity: 0.92,
      lineCap: 'round',
      lineJoin: 'round',
      smoothFactor: 1.5,
    });
    riverLine.bindTooltip(r.name, { sticky: true, direction: 'top' });
    riverLine.addTo(group);

    // Subtle flowing current shimmer on major rivers (Kür, Araz, Qanıx, Tərtər)
    if (r.width >= 1.4) {
      L.polyline(r.points, {
        pane: 'azTerrainPane',
        interactive: false,
        color: theme === 'relief' ? '#e0f2fe' : '#bae6fd',
        weight: Math.max(0.8, r.width * 0.42),
        opacity: theme === 'relief' ? 0.65 : 0.48,
        dashArray: '6 18',
        lineCap: 'round',
        smoothFactor: 1.5,
        className: 'az-river-flow',
      }).addTo(group);
    }
  }

  // 8) Real Reservoir / Lake Polygons (Mingəçevir, Sərsəng)
  if (atlas.lakes?.features?.length) {
    L.geoJSON(atlas.lakes as GeoJSON.GeoJsonObject, {
      pane: 'azTerrainPane',
      style: {
        fillColor: palette.lakeFill,
        fillOpacity: 0.95,
        color: palette.lakeStroke,
        weight: 1.1,
        opacity: 0.9,
      },
      onEachFeature: (feature, layer) => {
        const name = (feature.properties as { name?: string })?.name;
        if (name) layer.bindTooltip(name, { sticky: true, direction: 'top' });
      },
    }).addTo(group);
  }

  // Extra iconic lakes & reservoirs
  for (const lake of AZ_LAKES_EXTRA) {
    const poly = L.polygon(
      createEllipsePolygon(lake.lat, lake.lng, lake.rxMeters, lake.ryMeters, lake.rotation || 0),
      {
        pane: 'azTerrainPane',
        fillColor: palette.lakeFill,
        fillOpacity: 0.88,
        color: palette.lakeStroke,
        weight: 1,
        opacity: 0.8,
      }
    );
    poly.bindTooltip(lake.name, { sticky: true, direction: 'top' });
    poly.addTo(group);
  }

  // 9) Major Highways & Zəfər Yolu
  for (const hw of AZ_HIGHWAYS) {
    const isVictory = hw.kind === 'victory';
    const isMotorway = hw.kind === 'motorway';
    L.polyline(hw.points, {
      pane: 'azRoadPane',
      interactive: false,
      color: palette.roadCase,
      weight: isVictory ? 4.8 : isMotorway ? 3.2 : 2.6,
      opacity: 0.72,
      lineCap: 'round',
      lineJoin: 'round',
      smoothFactor: 1.4,
    }).addTo(group);

    const line = L.polyline(hw.points, {
      pane: 'azRoadPane',
      color: isVictory ? palette.victory : isMotorway ? palette.motorway : palette.corridor,
      weight: isVictory ? 2.4 : isMotorway ? 1.5 : 1.35,
      dashArray: hw.kind === 'corridor' ? '5 5' : undefined,
      opacity: isVictory ? 0.96 : isMotorway ? 0.84 : 0.78,
      lineCap: 'round',
      lineJoin: 'round',
      smoothFactor: 1.4,
    });
    line.bindTooltip(`${hw.code} · ${hw.name}`, { sticky: true, direction: 'top' });
    line.addTo(group);

    if (isVictory) {
      L.polyline(hw.points, {
        pane: 'azRoadPane',
        interactive: false,
        color: '#fef9c3',
        weight: 1.4,
        dashArray: '5 14',
        opacity: 0.92,
        lineCap: 'round',
        className: 'az-victory-flow',
      }).addTo(group);
    }
  }

  // 10) Golden Night Lights radiance (only in 'night' theme!)
  if (theme === 'night') {
    for (const city of AZ_CITIES) {
      const rKm = city.isCapital ? 34 : city.tier === 1 ? 18 : city.tier === 2 ? 10 : 6;
      const haloOpacity = city.isCapital ? 0.34 : city.tier === 1 ? 0.22 : 0.14;
      L.circle([city.lat, city.lng], {
        pane: 'azGlowPane',
        radius: rKm * 1000,
        stroke: false,
        fillColor: city.isCapital ? '#fbbf24' : '#f59e0b',
        fillOpacity: haloOpacity,
        interactive: false,
      }).addTo(group);
      if (city.isCapital || city.tier === 1) {
        L.circle([city.lat, city.lng], {
          pane: 'azGlowPane',
          radius: rKm * 360,
          stroke: false,
          fillColor: '#fef3c7',
          fillOpacity: city.isCapital ? 0.55 : 0.36,
          interactive: false,
        }).addTo(group);
      }
    }
  }

  // 11) Zoom-smart labels, mountain peaks, graticule ticks, sea & neighboring labels
  const updateLabelsForZoom = (zoom: number) => {
    labelsGroup.clearLayers();

    // Seamlessly dissolve custom solid district fills as user zooms into live satellite street view
    const nextFill = zoom >= 12 ? 0.05 : zoom === 11 ? 0.24 : zoom === 10 ? 0.58 : 0.94;
    if (Math.abs(nextFill - currentFillOpacity) > 0.01) {
      currentFillOpacity = nextFill;
      districtGeo.eachLayer((l) => districtGeo.resetStyle(l));
    }

    // Small graticule coordinate ticks at country scale
    if (zoom <= 8) {
      for (const lat of [39, 40, 41]) {
        L.marker([lat, 44.5], {
          pane: 'azLabelPane',
          interactive: false,
          icon: L.divIcon({
            className: 'az-city-icon-wrap',
            html: `<div class="az-graticule-label" style="color:${gratTextColor};transform:translate(-50%,-110%);">${lat}°Şm</div>`,
            iconSize: [0, 0],
          }),
        }).addTo(labelsGroup);
      }
      for (const lng of [46, 48, 50]) {
        L.marker([38.32, lng], {
          pane: 'azLabelPane',
          interactive: false,
          icon: L.divIcon({
            className: 'az-city-icon-wrap',
            html: `<div class="az-graticule-label" style="color:${gratTextColor};transform:translate(-50%,10%);">${lng}°Şq</div>`,
            iconSize: [0, 0],
          }),
        }).addTo(labelsGroup);
      }
    }

    // Sea & regional context typography
    if (zoom <= 9) {
      L.marker([40.05, 50.85], {
        pane: 'azLabelPane',
        interactive: false,
        icon: L.divIcon({
          className: 'az-city-icon-wrap',
          html: `<div class="az-water-label" style="color:${palette.waterLabel};font-size:${zoom <= 6 ? 12 : zoom <= 7 ? 15 : 18}px;transform:translate(-50%,-50%) rotate(-7deg);">Xəzər dənizi</div>`,
          iconSize: [0, 0],
        }),
      }).addTo(labelsGroup);

      // Neighbor labels
      const neighbors: Array<[string, number, number]> = [
        ['Gürcüstan', 41.72, 45.42],
        ['Rusiya', 42.02, 47.45],
        ['Ermənistan', 40.15, 44.85],
        ['İran', 38.42, 47.05],
      ];
      for (const [label, lat, lng] of neighbors) {
        L.marker([lat, lng], {
          pane: 'azLabelPane',
          interactive: false,
          icon: L.divIcon({
            className: 'az-city-icon-wrap',
            html: `<div class="az-neighbor-label" style="color:${palette.neighborText};font-size:10px;transform:translate(-50%,-50%);">${label}</div>`,
            iconSize: [0, 0],
          }),
        }).addTo(labelsGroup);
      }
    }

    // Subtle poetic Azerbaijan title in the center at country zoom only
    if (zoom <= 7) {
      L.marker([40.38, 47.82], {
        pane: 'azLabelPane',
        interactive: false,
        icon: L.divIcon({
          className: 'az-city-icon-wrap',
          html: `<div class="az-country-title" style="color:${palette.countryTitle};font-size:${zoom <= 6 ? 18 : 26}px;transform:translate(-50%,-50%);">AZƏRBAYCAN</div>`,
          iconSize: [0, 0],
        }),
      }).addTo(labelsGroup);
    }

    // Mountain peak markers (show top peaks at zoom >= 7, all peaks at zoom >= 8)
    for (const pk of AZ_PEAKS) {
      if (zoom < 7 && pk.elevationM < 4200) continue;
      if (zoom === 7 && pk.elevationM < 3700) continue;
      const m = L.marker([pk.lat, pk.lng], {
        pane: 'azLabelPane',
        icon: L.divIcon({
          className: 'az-peak-wrap',
          html: `<div class="az-peak-chip" style="color:${palette.peakColor};text-shadow:${theme === 'relief' ? '0 0 4px rgba(255,252,240,0.95)' : '0 1px 4px rgba(0,0,0,0.95)'};"><span style="font-size:8px;opacity:0.85;">▲</span><span>${pk.name}</span><span style="opacity:0.7;">${pk.elevationM}m</span></div>`,
          iconSize: [0, 0],
        }),
      });
      m.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        callbacks.onSelectLandmarkName?.(
          `${pk.name} zirvəsi`,
          `${pk.range} · Dəniz səviyyəsindən ${pk.elevationM.toLocaleString('az-AZ')} metr yüksəklikdə yerləşən əzəmətli zirvə.`,
          pk.lat,
          pk.lng,
          'Zirvə'
        );
      });
      m.addTo(labelsGroup);
    }

    // Cities with zoom-smart tiering (no overlap clutter at country view!)
    for (const city of AZ_CITIES) {
      if (city.tier === 2 && zoom < 8) continue;
      if (city.tier === 3 && zoom < 9) continue;
      const dotSize = city.isCapital ? 10 : city.tier === 1 ? 6.5 : 4.5;
      const fontSize = city.isCapital ? 13 : city.tier === 1 ? 11 : 9.8;
      const weight = city.isCapital ? 800 : city.tier === 1 ? 700 : 600;
      const dotHtml = city.isCapital
        ? `<span style="position:relative;display:inline-flex;align-items:center;justify-content:center;width:${dotSize + 6}px;height:${dotSize + 6}px;"><span style="position:absolute;inset:0;border-radius:9999px;border:1.5px solid ${palette.capDot};opacity:0.7;"></span><span style="width:${dotSize - 2}px;height:${dotSize - 2}px;border-radius:9999px;background:${palette.capDot};box-shadow:0 0 10px ${palette.capDot};"></span></span>`
        : `<span style="width:${dotSize}px;height:${dotSize}px;border-radius:9999px;background:${palette.cityDot};border:1.25px solid ${theme === 'relief' ? '#ffffff' : 'rgba(5,12,22,0.85)'};box-shadow:0 1px 4px rgba(0,0,0,0.45);flex-shrink:0;"></span>`;

      const marker = L.marker([city.lat, city.lng], {
        pane: 'azLabelPane',
        icon: L.divIcon({
          className: 'az-city-icon-wrap',
          html: `<div class="az-city-label">${dotHtml}<span class="${palette.textClass}" style="font-size:${fontSize}px;font-weight:${weight};">${city.name}</span></div>`,
          iconSize: [0, 0],
        }),
      });
      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        callbacks.onSelectCity(city, ECONOMIC_REGION_MAP[city.regionId]);
      });
      marker.addTo(labelsGroup);
    }
  };

  updateLabelsForZoom(map.getZoom());

  return {
    group,
    labelsGroup,
    updateLabelsForZoom,
    clearSelectedDistrict,
    destroy: () => {
      map.removeLayer(labelsGroup);
      map.removeLayer(group);
    },
  };
}
