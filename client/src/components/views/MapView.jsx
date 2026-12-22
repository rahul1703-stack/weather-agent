import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useQuery } from '@tanstack/react-query';
import {
  LuArrowUpRight,
  LuBookmark,
  LuCloud,
  LuCloudRain,
  LuCompass,
  LuGauge,
  LuLayers,
  LuLoaderCircle,
  LuMapPin,
  LuPause,
  LuPlay,
  LuRadar,
  LuSatellite,
  LuShieldAlert,
  LuThermometer,
  LuTriangleAlert,
  LuWind,
  LuX,
} from 'react-icons/lu';
import { API_BASE_URL } from '../../config';
import useAppStore from '../../stores/appStore';
import { useSavedLocationHazards } from '../../hooks/useSavedLocationHazards';
import LiquidGlass from '../ui/LiquidGlass';
import MultiLocationComparison from '../map/MultiLocationComparison';
import { fetchAccuWeatherImagery, fetchRainViewerFrames, warmMapTiles } from '../../lib/api';
import {
  ESTIMATED_LEGEND_ITEMS,
  INDIA_ML_ENVELOPE,
  REGIONAL_PROFILES_META,
  locationCoordKey,
} from '../../utils/mapIntelligence';
import {
  formatHumidity,
  formatPressure,
  formatTemp,
  formatTime,
  formatWind,
  formatWindDirection,
  getPressureInfo,
  safeHttpUrl,
} from '../../utils/formatters';

function createTooltipNode(text) {
  const span = document.createElement('span');
  span.textContent = text;
  return span;
}
import { getWeatherInfo } from '../../utils/weatherCodes';

const LAYERS = [
  {
    id: 'radar',
    label: 'Live Radar',
    Icon: LuRadar,
    source: 'RainViewer',
    description: 'Real-time precipitation radar reflectivity',
    gradient: 'linear-gradient(90deg, #38bdf8 0%, #2563eb 28%, #facc15 55%, #f97316 76%, #ef4444 90%, #d946ef 100%)',
    ticksMetric: ['Light', 'Moderate', 'Heavy', 'Intense', 'Hail'],
    ticksImperial: ['Light', 'Moderate', 'Heavy', 'Intense', 'Hail'],
    unitLabel: 'dBZ',
  },
  {
    id: 'pressure_new',
    label: 'Pressure',
    Icon: LuGauge,
    source: 'OpenWeather',
    description: 'Mean sea-level atmospheric pressure',
    gradient: 'linear-gradient(90deg, #4f46e5 0%, #06b6d4 28%, #22c55e 52%, #f59e0b 78%, #ef4444 100%)',
    ticksMetric: ['950', '985', '1013', '1030', '1050'],
    ticksImperial: ['28.1', '29.1', '29.9', '30.4', '31.0'],
    unitLabel: 'pressure',
  },
  {
    id: 'clouds_new',
    label: 'Clouds',
    Icon: LuCloud,
    source: 'OpenWeather',
    description: 'Satellite cloud cover density',
    gradient: 'linear-gradient(90deg, rgba(148,163,184,0.18) 0%, rgba(203,213,225,0.55) 45%, #e2e8f0 75%, #ffffff 100%)',
    ticksMetric: ['0%', '25%', '50%', '75%', '100%'],
    ticksImperial: ['0%', '25%', '50%', '75%', '100%'],
    unitLabel: 'cover',
  },
  {
    id: 'wind_new',
    label: 'Wind',
    Icon: LuWind,
    source: 'OpenWeather',
    description: 'Surface wind speed field (10m)',
    gradient: 'linear-gradient(90deg, #38bdf8 0%, #22c55e 30%, #eab308 58%, #f97316 80%, #a855f7 100%)',
    ticksMetric: ['0', '20', '45', '75', '110+'],
    ticksImperial: ['0', '12', '28', '47', '70+'],
    unitLabel: 'wind',
  },
  {
    id: 'precipitation_new',
    label: 'Precip',
    Icon: LuCloudRain,
    source: 'OpenWeather',
    description: 'Forecast rainfall intensity',
    gradient: 'linear-gradient(90deg, #7dd3fc 0%, #3b82f6 35%, #6366f1 65%, #f59e0b 85%, #ef4444 100%)',
    ticksMetric: ['0.1', '1', '5', '15', '50+'],
    ticksImperial: ['0.01', '0.04', '0.2', '0.6', '2.0+'],
    unitLabel: 'precip',
  },
  {
    id: 'temp_new',
    label: 'Temp',
    Icon: LuThermometer,
    source: 'OpenWeather',
    description: 'Surface air temperature (2m)',
    gradient: 'linear-gradient(90deg, #6366f1 0%, #0ea5e9 25%, #22c55e 50%, #eab308 75%, #ef4444 100%)',
    ticksMetric: ['-20°C', '0°C', '15°C', '28°C', '42°C'],
    ticksImperial: ['-4°F', '32°F', '59°F', '82°F', '108°F'],
    unitLabel: 'temp',
  },
];

const BASEMAP_STYLES = [
  { id: 'satellite', label: 'Earth' },
  { id: 'minimal', label: 'Minimal' },
];

const HAZARD_COLORS = {
  Wildfire: '#ef4444',
  Wildfires: '#ef4444',
  Earthquake: '#f97316',
  Volcanoes: '#fb7185',
  'Severe Storms': '#38bdf8',
  'Tropical Cyclone': '#a855f7',
  Flood: '#3b82f6',
  Floods: '#3b82f6',
  Drought: '#d97706',
  Tsunami: '#06b6d4',
  Heatwave: '#eab308',
};

const HAZARD_KEY = [
  { label: 'Fire', color: '#ef4444' },
  { label: 'Quake', color: '#f97316' },
  { label: 'Flood', color: '#3b82f6' },
  { label: 'Storm', color: '#38bdf8' },
  { label: 'Cyclone', color: '#a855f7' },
  { label: 'Drought', color: '#d97706' },
];

/**
 * MapView — Fast, interactive Leaflet weather & hazard map with Esri basemaps,
 * cached OWM pressure/clouds/wind/precip/temp layers, RainViewer animated radar,
 * native distance scale, color-coded data scale cards, and hazard markers.
 */
export default function MapView({ weather, hazardData, units }) {
  const location = useAppStore((s) => s.location);
  const setLocation = useAppStore((s) => s.setLocation);
  const savedLocations = useAppStore((s) => s.savedLocations);
  const addSavedLocation = useAppStore((s) => s.addSavedLocation);
  const addSavedLocations = useAppStore((s) => s.addSavedLocations);
  const skyTone = useAppStore((s) => s.skyTone);
  const windUnit = useAppStore((s) => s.windUnit);
  const pressureUnit = useAppStore((s) => s.pressureUnit);

  const [activeLayer, setActiveLayer] = useState('radar');
  const [basemapStyle, setBasemapStyle] = useState('minimal');
  const [overlayOpacity, setOverlayOpacity] = useState(0.78);
  const [showEstimated, setShowEstimated] = useState(true);
  const [showHazards, setShowHazards] = useState(true);
  const [showRegional, setShowRegional] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [radarIndex, setRadarIndex] = useState(0);
  const [isTilesLoading, setIsTilesLoading] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [selectedRegion, setSelectedRegion] = useState(null);
  const [selectedStation, setSelectedStation] = useState(null);
  const [showImagery, setShowImagery] = useState(false);

  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const baseLayerRef = useRef(null);
  const refLayerRef = useRef(null);
  const scaleControlRef = useRef(null);
  const estimatedLayerRef = useRef(null);
  const regionalLayerRef = useRef(null);
  const savedLayerRef = useRef(null);
  const markersLayerRef = useRef(null);
  const owmPoolRef = useRef(new Map());
  const radarPoolRef = useRef(new Map());

  const lat = location?.latitude != null ? Number(location.latitude) : 28.6139;
  const lon = location?.longitude != null ? Number(location.longitude) : 77.209;

  const { savedSnapshots, comparisonRows, isFetchingAny } = useSavedLocationHazards(
    savedLocations,
    { activeLocation: location, activeHazardData: hazardData }
  );

  const activeKey = locationCoordKey(location);
  const isActiveSaved = Boolean(
    activeKey && savedLocations.some((item) => locationCoordKey(item) === activeKey)
  );

  // Warm server-side OWM tile cache for active location so tab switches feel instant
  useEffect(() => {
    warmMapTiles(lat, lon).catch(() => { });
  }, [lat, lon]);

  const { data: rainViewerData } = useQuery({
    queryKey: ['rainviewer-frames'],
    queryFn: fetchRainViewerFrames,
    staleTime: 5 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
    retry: 1,
  });

  const { data: imageryRes, isLoading: isImageryLoading } = useQuery({
    queryKey: ['accuweather-imagery', lat, lon],
    queryFn: () => fetchAccuWeatherImagery(lat, lon, '640x480'),
    enabled: showImagery && lat != null && lon != null,
    staleTime: 15 * 60 * 1000,
    retry: 1,
  });

  const radarFrames = useMemo(() => {
    const past = rainViewerData?.radar?.past || [];
    const nowcast = rainViewerData?.radar?.nowcast || [];
    return [...past, ...nowcast];
  }, [rainViewerData]);

  useEffect(() => {
    if (radarFrames.length > 0) {
      const pastLen = rainViewerData?.radar?.past?.length || radarFrames.length;
      setRadarIndex(Math.max(0, pastLen - 1));
    }
  }, [radarFrames.length, rainViewerData?.radar?.past?.length]);

  useEffect(() => {
    if (!isPlaying || activeLayer !== 'radar' || radarFrames.length < 2) return undefined;
    let timer;
    let visible = true;
    const syncPlayback = () => {
      window.clearInterval(timer);
      if (visible && !document.hidden) {
        timer = window.setInterval(() => {
          setRadarIndex((idx) => (idx + 1) % radarFrames.length);
        }, 850);
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncPlayback();
    });
    if (mapContainerRef.current) observer.observe(mapContainerRef.current);
    document.addEventListener('visibilitychange', syncPlayback);
    syncPlayback();
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', syncPlayback);
      window.clearInterval(timer);
    };
  }, [isPlaying, activeLayer, radarFrames.length]);

  // Initialize Leaflet map once
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || mapRef.current) return undefined;

    const map = L.map(el, {
      center: [lat, lon],
      zoom: 5,
      minZoom: 2,
      maxZoom: 14,
      zoomControl: true,
      attributionControl: false,
    });

    const weatherPane = map.createPane('weather');
    weatherPane.style.zIndex = '250';

    const labelPane = map.createPane('labels');
    labelPane.style.zIndex = '350';
    labelPane.style.pointerEvents = 'none';

    estimatedLayerRef.current = L.layerGroup().addTo(map);
    regionalLayerRef.current = L.layerGroup().addTo(map);
    savedLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const owmPool = owmPoolRef.current;
    const radarPool = radarPoolRef.current;

    return () => {
      owmPool.clear();
      radarPool.clear();
      map.remove();
      mapRef.current = null;
      baseLayerRef.current = null;
      refLayerRef.current = null;
      scaleControlRef.current = null;
      estimatedLayerRef.current = null;
      regionalLayerRef.current = null;
      savedLayerRef.current = null;
      markersLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync distance scale control with units
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (scaleControlRef.current) {
      map.removeControl(scaleControlRef.current);
    }
    scaleControlRef.current = L.control
      .scale({
        position: 'bottomright',
        metric: units !== 'imperial',
        imperial: units === 'imperial',
        maxWidth: 140,
      })
      .addTo(map);
  }, [units]);

  // Recenter smoothly when active location changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setView([lat, lon], Math.max(5, map.getZoom()), { animate: true });
    setSelectedEvent(null);
  }, [lat, lon]);

  // Reflow Leaflet canvas when sidebar visibility changes map width
  useEffect(() => {
    const id = window.setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 60);
    return () => window.clearTimeout(id);
  }, [showHazards]);

  // Sync Esri Basemap + Reference labels with theme & selected style
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (baseLayerRef.current) map.removeLayer(baseLayerRef.current);
    if (refLayerRef.current) {
      map.removeLayer(refLayerRef.current);
      refLayerRef.current = null;
    }

    const canvasVariant = skyTone === 'dark' ? 'World_Dark_Gray' : 'World_Light_Gray';

    if (basemapStyle === 'satellite') {
      baseLayerRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 16 }
      ).addTo(map);
      refLayerRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 16, pane: 'labels' }
      ).addTo(map);
    } else {
      baseLayerRef.current = L.tileLayer(
        `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/${canvasVariant}_Base/MapServer/tile/{z}/{y}/{x}`,
        { maxZoom: 16 }
      ).addTo(map);
      refLayerRef.current = L.tileLayer(
        `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/${canvasVariant}_Reference/MapServer/tile/{z}/{y}/{x}`,
        { maxZoom: 16, pane: 'labels' }
      ).addTo(map);
    }

    baseLayerRef.current.bringToBack();
  }, [skyTone, basemapStyle]);

  // Pooled weather tile layers (eliminates re-downloading on layer switch or radar animation!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const owmPool = owmPoolRef.current;
    const radarPool = radarPoolRef.current;

    // Hide all pooled OWM layers first
    owmPool.forEach((layer, key) => {
      layer.setOpacity(key === activeLayer ? overlayOpacity : 0);
    });

    // Hide all pooled Radar layers first
    const activeRadarFrame = activeLayer === 'radar' ? radarFrames[radarIndex] : null;
    radarPool.forEach((layer, path) => {
      layer.setOpacity(activeRadarFrame?.path === path ? overlayOpacity : 0);
    });

    const attachLoadingEvents = (layer) => {
      setIsTilesLoading(layer.isLoading ? layer.isLoading() : true);
      const onLoading = () => setIsTilesLoading(true);
      const onLoad = () => setIsTilesLoading(false);
      layer.off('loading', onLoading);
      layer.off('load', onLoad);
      layer.on('loading', onLoading);
      layer.on('load', onLoad);
    };

    if (activeLayer === 'radar') {
      if (!activeRadarFrame?.path) {
        setIsTilesLoading(false);
        return;
      }
      const host = rainViewerData?.host || 'https://tilecache.rainviewer.com';
      let layer = radarPool.get(activeRadarFrame.path);
      if (!layer) {
        layer = L.tileLayer(`${host}${activeRadarFrame.path}/256/{z}/{x}/{y}/2/1_1.png`, {
          pane: 'weather',
          opacity: overlayOpacity,
          maxZoom: 14,
          maxNativeZoom: 7,
          keepBuffer: 4,
          updateWhenIdle: false,
        }).addTo(map);
        radarPool.set(activeRadarFrame.path, layer);
        attachLoadingEvents(layer);
      } else {
        layer.setOpacity(overlayOpacity);
        setIsTilesLoading(false);
      }

      // Preload next radar frame silently at opacity 0 for smooth animation
      if (radarFrames.length > 1) {
        const nextFrame = radarFrames[(radarIndex + 1) % radarFrames.length];
        if (nextFrame?.path && !radarPool.has(nextFrame.path)) {
          const preloadLayer = L.tileLayer(`${host}${nextFrame.path}/256/{z}/{x}/{y}/2/1_1.png`, {
            pane: 'weather',
            opacity: 0,
            maxZoom: 14,
            maxNativeZoom: 7,
            keepBuffer: 2,
          }).addTo(map);
          radarPool.set(nextFrame.path, preloadLayer);
        }
      }
    } else {
      let layer = owmPool.get(activeLayer);
      if (!layer) {
        layer = L.tileLayer(`${API_BASE_URL}/map/tiles/${activeLayer}/{z}/{x}/{y}.png`, {
          pane: 'weather',
          opacity: overlayOpacity,
          maxZoom: 14,
          maxNativeZoom: 5, // Synoptic weather fields load 4x faster at z=5 and scale cleanly
          keepBuffer: 4,
          updateWhenIdle: false,
        }).addTo(map);
        owmPool.set(activeLayer, layer);
        attachLoadingEvents(layer);
      } else {
        layer.setOpacity(overlayOpacity);
        setIsTilesLoading(false);
      }
    }
  }, [activeLayer, overlayOpacity, radarFrames, radarIndex, rainViewerData?.host]);

  // 1. Weather-derived / ML-estimated hazard zones (dashed rings)
  useEffect(() => {
    const group = estimatedLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!showEstimated) return;

    comparisonRows.forEach((row) => {
      if (!row.fetched || !Number.isFinite(row.latitude) || !Number.isFinite(row.longitude)) return;
      const circle = L.circle([row.latitude, row.longitude], {
        radius: row.radiusMeters,
        color: row.tierColor,
        weight: row.isActive ? 2 : 1.5,
        dashArray: '6 5',
        fillColor: row.tierColor,
        fillOpacity: row.fillOpacity,
      });
      circle.on('click', () => {
        setSelectedEvent(null);
        setSelectedRegion(null);
        setSelectedStation(row);
      });
      circle.bindTooltip(
        createTooltipNode(
          `${row.name}: Estimated ${row.tierLabel}${row.overallScore != null ? ` (${row.overallScore}/100)` : ''} · ${row.dominantHazard} (Model estimate)`
        ),
        { direction: 'top' }
      );
      circle.addTo(group);
    });
  }, [comparisonRows, showEstimated]);

  // 2. Regional profile layer (4 India climate pilots + India ML v2 coverage envelope)
  useEffect(() => {
    const group = regionalLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!showRegional) return;

    L.rectangle(INDIA_ML_ENVELOPE.bounds, {
      color: '#6366f1',
      weight: 1.25,
      dashArray: '8 6',
      fill: false,
      interactive: false,
    }).addTo(group);

    REGIONAL_PROFILES_META.forEach((pilot) => {
      L.circle([pilot.latitude, pilot.longitude], {
        radius: pilot.radiusKm * 1000,
        color: pilot.color,
        weight: 1.75,
        dashArray: '4 4',
        fillColor: pilot.color,
        fillOpacity: 0.14,
      }).addTo(group);

      const pin = L.circleMarker([pilot.latitude, pilot.longitude], {
        radius: selectedRegion?.id === pilot.id ? 8 : 5.5,
        color: '#ffffff',
        weight: 1.5,
        fillColor: pilot.color,
        fillOpacity: 0.95,
      });
      pin.on('click', () => {
        setSelectedEvent(null);
        setSelectedStation(null);
        setSelectedRegion(pilot);
      });
      pin.bindTooltip(
        createTooltipNode(`${pilot.name} (${pilot.type} · ${pilot.radiusKm} km pilot)`),
        { direction: 'top' }
      );
      pin.addTo(group);
    });
  }, [selectedRegion?.id, showRegional]);

  // 3. Monitored saved station pins & active user pin
  useEffect(() => {
    const group = savedLayerRef.current;
    if (!group) return;
    group.clearLayers();

    savedSnapshots.forEach((row) => {
      if (row.isActive || !Number.isFinite(row.latitude) || !Number.isFinite(row.longitude)) return;
      const pin = L.circleMarker([row.latitude, row.longitude], {
        radius: selectedStation?.key === row.key ? 8 : 6.5,
        color: row.tierColor,
        weight: 2.2,
        fillColor: '#0f172a',
        fillOpacity: 0.95,
      });
      pin.on('click', () => {
        setSelectedEvent(null);
        setSelectedRegion(null);
        setSelectedStation(row);
      });
      pin.bindTooltip(
        createTooltipNode(
          `Saved: ${row.name} · ${row.overallScore != null ? `${row.overallScore}/100 (${row.tierLabel})` : row.tierLabel}`
        ),
        { direction: 'top' }
      );
      pin.addTo(group);
    });

    const activeRow = comparisonRows.find((r) => r.isActive);
    const activePin = L.circleMarker([lat, lon], {
      radius: 7.5,
      color: '#ffffff',
      weight: 2.5,
      fillColor: skyTone === 'dark' ? '#38bdf8' : '#0284c7',
      fillOpacity: 1,
    });
    if (activeRow) {
      activePin.on('click', () => {
        setSelectedEvent(null);
        setSelectedRegion(null);
        setSelectedStation(activeRow);
      });
    }
    activePin
      .bindTooltip(createTooltipNode(`${location?.name || 'Active location'} (Active station)`), { direction: 'top' })
      .addTo(group);
  }, [comparisonRows, lat, lon, location?.name, savedSnapshots, selectedStation?.key, skyTone]);

  // 4. Reported disaster markers (external feeds: EONET / USGS / GDACS / NDMA)
  const hazards = useMemo(() => hazardData?.hazards ?? [], [hazardData?.hazards]);

  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (!showHazards) return;

    hazards.forEach((h) => {
      if (h.latitude == null || h.longitude == null) return;
      const color = HAZARD_COLORS[h.category] || '#f59e0b';
      const isSelected = selectedEvent?.id === h.id;

      const marker = L.circleMarker([h.latitude, h.longitude], {
        radius: isSelected ? 9 : 6,
        color: '#ffffff',
        weight: isSelected ? 2 : 1.2,
        fillColor: color,
        fillOpacity: 0.92,
      });

      marker.on('click', () => {
        setSelectedRegion(null);
        setSelectedStation(null);
        setSelectedEvent(h);
      });
      marker.bindTooltip(
        createTooltipNode(`Reported (${h.source || 'Feed'}): ${h.title} (${h.distanceKm ?? '--'} km)`),
        { direction: 'top' }
      );
      marker.addTo(group);
    });
  }, [hazards, selectedEvent?.id, showHazards]);

  const handleFocusEvent = (h) => {
    setSelectedRegion(null);
    setSelectedStation(null);
    setSelectedEvent(h);
    if (mapRef.current && h.latitude != null && h.longitude != null) {
      mapRef.current.flyTo([h.latitude, h.longitude], Math.max(6, mapRef.current.getZoom()), { duration: 0.5 });
    }
  };

  const handleFocusStation = (row) => {
    setSelectedEvent(null);
    setSelectedRegion(null);
    setSelectedStation(row);
    if (mapRef.current && Number.isFinite(row.latitude) && Number.isFinite(row.longitude)) {
      mapRef.current.flyTo([row.latitude, row.longitude], Math.max(6, mapRef.current.getZoom()), { duration: 0.5 });
    }
  };

  const handleRecenter = () => {
    setSelectedEvent(null);
    setSelectedRegion(null);
    setSelectedStation(null);
    mapRef.current?.flyTo([lat, lon], 5, { duration: 0.5 });
  };

  const activeLayerMeta = LAYERS.find((l) => l.id === activeLayer) || LAYERS[0];
  const current = weather?.current;
  const info = getWeatherInfo(current?.weather_code, current?.is_day ?? true);

  // Live center telemetry readout contextualized to the selected layer
  const centerReading = useMemo(() => {
    if (!current) return null;
    if (activeLayer === 'pressure_new') {
      const p = current.pressure_msl ?? current.surface_pressure;
      const pInfo = getPressureInfo(p);
      return `${formatPressure(p, pressureUnit)} · ${pInfo.label}`;
    }
    if (activeLayer === 'wind_new') {
      return `${formatWind(current.wind_speed_10m, units, windUnit)} ${formatWindDirection(current.wind_direction_10m)}`;
    }
    if (activeLayer === 'clouds_new') {
      return current.cloud_cover != null ? `${Math.round(current.cloud_cover)}% cloud cover` : info.label;
    }
    if (activeLayer === 'temp_new') {
      return `${formatTemp(current.temperature_2m, units)} (Feels ${formatTemp(current.apparent_temperature, units)})`;
    }
    if (activeLayer === 'precipitation_new' || activeLayer === 'radar') {
      const prob = weather?.hourly?.precipitation_probability?.[0];
      return prob != null ? `${Math.round(prob)}% precip chance · ${formatHumidity(current.relative_humidity_2m)} RH` : info.label;
    }
    return info.label;
  }, [activeLayer, current, info.label, pressureUnit, units, weather?.hourly?.precipitation_probability, windUnit]);

  const scaleTicks = units === 'imperial' ? activeLayerMeta.ticksImperial : activeLayerMeta.ticksMetric;

  const activeFrame = radarFrames[radarIndex];
  const frameTimeLabel = activeFrame?.time
    ? new Date(activeFrame.time * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : 'Live';

  const satFrames = imageryRes?.satellite?.images || [];
  const accuRadarFrames = imageryRes?.radar?.images || [];
  const irFrames = accuRadarFrames.length > 0 ? accuRadarFrames : satFrames;

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 pt-5 pb-12 flex flex-col gap-4">
      {/* Top Map Controls */}
      <LiquidGlass radius={24} bezel={24} strength={46} blur={0.8}>
        <div className="desk-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
              Live weather & hazard map
            </h1>
            {isTilesLoading && (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--accent-border)',
                  color: 'var(--accent)',
                }}
              >
                <LuLoaderCircle size={11} className="animate-spin" />
                <span>Loading tiles</span>
              </span>
            )}
          </div>
          <p className="text-xs mt-0.5 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            {location?.name || 'Active location'} · {formatTemp(current?.temperature_2m, units)} · {info.label} · Wind {formatWind(current?.wind_speed_10m, units, windUnit)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="segmented-group flex-wrap" role="tablist" aria-label="Weather overlay layer">
            {LAYERS.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeLayer === id}
                onClick={() => {
                  if (id !== 'radar') setIsPlaying(false);
                  setActiveLayer(id);
                }}
                className={`segmented-item inline-flex items-center gap-1.5 ${activeLayer === id ? 'is-active' : ''}`}
              >
                <Icon size={13} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="segmented-group" role="group" aria-label="Basemap style">
            {BASEMAP_STYLES.map((style) => (
              <button
                key={style.id}
                type="button"
                onClick={() => setBasemapStyle(style.id)}
                className={`segmented-item ${basemapStyle === style.id ? 'is-active' : ''}`}
              >
                {style.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowEstimated((v) => !v)}
            aria-pressed={showEstimated}
            className={`topnav-btn text-xs ${showEstimated ? 'is-active' : ''}`}
            style={{
              borderColor: showEstimated ? 'var(--accent-border)' : 'var(--border-hairline)',
              backgroundColor: showEstimated ? 'var(--accent-soft)' : undefined,
              color: showEstimated ? 'var(--accent)' : undefined,
            }}
          >
            <LuShieldAlert size={14} aria-hidden="true" />
            <span>Est. risk zones</span>
          </button>

          <button
            type="button"
            onClick={() => setShowRegional((v) => !v)}
            aria-pressed={showRegional}
            className={`topnav-btn text-xs ${showRegional ? 'is-active' : ''}`}
            style={{
              borderColor: showRegional ? 'var(--accent-border)' : 'var(--border-hairline)',
              backgroundColor: showRegional ? 'var(--accent-soft)' : undefined,
              color: showRegional ? 'var(--accent)' : undefined,
            }}
          >
            <LuMapPin size={14} aria-hidden="true" />
            <span>Pilot profiles (4)</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHazards((v) => !v)}
            aria-pressed={showHazards}
            className={`topnav-btn text-xs ${showHazards ? 'is-active' : ''}`}
            style={{
              borderColor: showHazards ? 'var(--accent-border)' : 'var(--border-hairline)',
              backgroundColor: showHazards ? 'var(--accent-soft)' : undefined,
              color: showHazards ? 'var(--accent)' : undefined,
            }}
          >
            <LuTriangleAlert size={14} aria-hidden="true" />
            <span>Reported ({hazards.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setShowImagery((v) => !v)}
            className={`topnav-btn text-xs ${showImagery ? 'is-active' : ''}`}
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <LuSatellite size={14} aria-hidden="true" />
            <span>IR loop</span>
          </button>
        </div>
        </div>
      </LiquidGlass>

      {/* Interactive Leaflet Map + Dynamic Hazard Feed Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 items-start gap-4">
        <div className={`${showHazards ? 'lg:col-span-9' : 'lg:col-span-12'} relative isolate flex flex-col gap-3`}>
          <LiquidGlass
            radius={24}
            bezel={24}
            strength={42}
            blur={0.8}
            className="overflow-hidden h-[360px] sm:h-[460px] lg:h-[540px] w-full"
          >
            <div className="desk-panel relative isolate overflow-hidden h-[360px] sm:h-[460px] lg:h-[540px] w-full">
              <div ref={mapContainerRef} className="w-full h-full z-0" />

            {/* Top-right Re-center + Opacity pill */}
            <LiquidGlass
              radius={14}
              bezel={18}
              strength={38}
              blur={0.8}
              className="px-3 py-1.5 text-xs"
              style={{ position: 'absolute', top: 12, right: 12, zIndex: 400 }}
            >
              <div className="flex items-center gap-2.5">
              <span className="hidden sm:inline" style={{ color: 'var(--text-secondary)' }}>
                Overlay {Math.round(overlayOpacity * 100)}%
              </span>
              <input
                type="range"
                min={0.25}
                max={1}
                step={0.05}
                value={overlayOpacity}
                onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                aria-label="Overlay opacity"
                className="w-16 accent-[var(--accent)] cursor-pointer"
              />
              <button
                type="button"
                onClick={handleRecenter}
                className="inline-flex items-center gap-1 font-medium bg-transparent border-0 cursor-pointer p-0"
                style={{ color: 'var(--accent)' }}
                title="Re-center on active location"
              >
                <LuCompass size={13} />
                <span>Center</span>
              </button>
              </div>
            </LiquidGlass>

            {/* Selected Reported Hazard / Regional Profile / Station Inspector */}
            {selectedEvent && (
              <LiquidGlass
                radius={16}
                bezel={20}
                strength={42}
                blur={0.8}
                className="w-72 sm:w-80 p-3.5"
                style={{ position: 'absolute', top: 12, left: 56, zIndex: 400 }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: 'var(--accent)' }}>
                      Reported disaster · {selectedEvent.source || 'Official feed'}
                    </span>
                    <div className="text-xs font-semibold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                      {selectedEvent.title}
                    </div>
                    <div className="text-[11px] mt-1 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      {selectedEvent.category} · {selectedEvent.distanceKm ?? '--'} km away
                    </div>
                    {selectedEvent.severityText && (
                      <div className="text-[11px] mt-1" style={{ color: 'var(--text-tertiary)' }}>
                        {selectedEvent.severityText}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedEvent(null)}
                    className="p-1 bg-transparent border-0 cursor-pointer"
                    style={{ color: 'var(--text-tertiary)' }}
                    aria-label="Close event details"
                  >
                    <LuX size={14} />
                  </button>
                </div>
                {safeHttpUrl(selectedEvent.link) && (
                  <a
                    href={safeHttpUrl(selectedEvent.link)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium mt-2"
                    style={{ color: 'var(--accent)' }}
                  >
                    <span>View details</span>
                    <LuArrowUpRight size={12} />
                  </a>
                )}
              </LiquidGlass>
            )}

            {selectedRegion && (
              <LiquidGlass
                radius={16}
                bezel={20}
                strength={42}
                blur={0.8}
                className="w-72 sm:w-80 p-3.5"
                style={{ position: 'absolute', top: 12, left: 56, zIndex: 400 }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: selectedRegion.color }}>
                      Regional profile · {selectedRegion.type} ({selectedRegion.radiusKm} km radius)
                    </span>
                    <div className="text-xs font-semibold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                      {selectedRegion.name}, {selectedRegion.admin1}
                    </div>
                    <p className="text-[11px] mt-1 leading-snug" style={{ color: 'var(--text-secondary)' }}>
                      {selectedRegion.exposure}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setLocation({
                          name: selectedRegion.name,
                          admin1: selectedRegion.admin1,
                          country: selectedRegion.country,
                          country_code: selectedRegion.country_code,
                          latitude: selectedRegion.latitude,
                          longitude: selectedRegion.longitude,
                        });
                        setSelectedRegion(null);
                      }}
                      className="topnav-btn text-[11px] mt-2"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: 'var(--accent-border)',
                        color: 'var(--accent)',
                      }}
                    >
                      <span>Switch forecast to {selectedRegion.name}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedRegion(null)}
                    className="p-1 bg-transparent border-0 cursor-pointer"
                    style={{ color: 'var(--text-tertiary)' }}
                    aria-label="Close regional profile details"
                  >
                    <LuX size={14} />
                  </button>
                </div>
              </LiquidGlass>
            )}

            {selectedStation && (
              <LiquidGlass
                radius={16}
                bezel={20}
                strength={42}
                blur={0.8}
                className="w-72 sm:w-80 p-3.5"
                style={{ position: 'absolute', top: 12, left: 56, zIndex: 400 }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: selectedStation.tierColor }}>
                      Estimated hazard monitor (non-official)
                    </span>
                    <div className="text-xs font-semibold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                      {selectedStation.name}
                    </div>
                    <div className="text-[11px] mt-1 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      Score {selectedStation.overallScore != null ? `${selectedStation.overallScore}/100` : '--'} · {selectedStation.tierLabel} · {selectedStation.dominantHazard}
                    </div>
                    {selectedStation.mlAvailable && selectedStation.rain6hProb != null && (
                      <div className="text-[11px] mt-0.5 tabular-nums" style={{ color: 'var(--accent)' }}>
                        6h ML rain: {Math.round(selectedStation.rain6hProb * 100)}% (india-v2)
                      </div>
                    )}
                    {!selectedStation.isActive && (
                      <button
                        type="button"
                        onClick={() => {
                          setLocation(selectedStation.location);
                          setSelectedStation(null);
                        }}
                        className="topnav-btn text-[11px] mt-2"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          borderColor: 'var(--accent-border)',
                          color: 'var(--accent)',
                        }}
                      >
                        <span>Switch active location</span>
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedStation(null)}
                    className="p-1 bg-transparent border-0 cursor-pointer"
                    style={{ color: 'var(--text-tertiary)' }}
                    aria-label="Close station details"
                  >
                    <LuX size={14} />
                  </button>
                </div>
              </LiquidGlass>
            )}
            </div>
          </LiquidGlass>

          {/* Distinct Legends Card: Weather Scale vs Estimated Zones vs Reported Feeds vs Regional Layers */}
          <LiquidGlass
            radius={16}
            bezel={20}
            strength={42}
            blur={0.8}
            className="w-full"
            style={{ zIndex: 400 }}
          >
            <div className="desk-panel p-3.5 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs" aria-label="Map legends">
              {/* Column 1: Active Weather Tile Scale */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {activeLayerMeta.label} overlay
                  </span>
                  {centerReading && (
                    <span className="text-[11px] font-medium tabular-nums truncate" style={{ color: 'var(--accent)' }}>
                      {location?.name || 'Local'}: {centerReading}
                    </span>
                  )}
                </div>
                <div
                  className="h-2.5 w-full rounded-full border"
                  style={{
                    background: activeLayerMeta.gradient,
                    borderColor: 'var(--border-hairline)',
                  }}
                />
                <div className="flex items-center justify-between text-[10px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  {scaleTicks.map((tick) => (
                    <span key={tick}>{tick}</span>
                  ))}
                </div>
              </div>

              {/* Column 2: Estimated / Weather-Derived Hazard Zones (Dashed) */}
              <div
                className="flex flex-col gap-1.5 md:border-l md:pl-3"
                style={{ borderColor: 'var(--separator-light)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Estimated hazards (dashed zones)
                  </span>
                  <span className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                    Model estimate
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                  {ESTIMATED_LEGEND_ITEMS.map((item) => (
                    <span key={item.key} className="inline-flex items-center gap-1.5">
                      <span
                        className="w-3 h-3 rounded-full border-2 border-dashed"
                        style={{ borderColor: item.color, backgroundColor: `${item.color}24` }}
                      />
                      <span>{item.label}</span>
                    </span>
                  ))}
                </div>
                <span className="text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                  Computed from Open-Meteo, regional rules &amp; india-v2; not an official warning.
                </span>
              </div>

              {/* Column 3: Reported Disasters & Regional Profile Pins */}
              <div
                className="flex flex-col gap-1.5 md:border-l md:pl-3"
                style={{ borderColor: 'var(--separator-light)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Reported feeds &amp; profiles (solid pins)
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                    <LuBookmark size={10} aria-hidden="true" />
                    <span>{savedSnapshots.length} saved</span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                  {HAZARD_KEY.map((item) => (
                    <span key={item.label} className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
                      <span>{item.label}</span>
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full border border-dashed" style={{ borderColor: '#6366f1' }} />
                    <span>ML v2 envelope</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: '#0ea5e9' }} />
                    <span>10 km pilot zone</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full border-2" style={{ borderColor: '#38bdf8', backgroundColor: '#0f172a' }} />
                    <span>Saved station</span>
                  </span>
                </div>
              </div>
            </div>
          </LiquidGlass>
        </div>

        {/* Right Side Events List */}
        {showHazards && (
          <LiquidGlass radius={24} bezel={24} strength={46} blur={0.8} className="lg:col-span-3">
            <aside className="desk-panel p-4 flex flex-col gap-3 h-auto max-h-[320px] lg:max-h-[540px]">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                <LuLayers size={14} style={{ color: 'var(--accent)' }} />
                <span>Plotted hazards ({hazards.length})</span>
              </div>
            </div>

            <div className="overflow-y-auto max-h-[250px] lg:max-h-[468px] flex flex-col gap-2">
              {hazards.length === 0 ? (
                <div className="desk-subpanel px-3 py-2.5 text-xs text-center" style={{ color: 'var(--text-tertiary)' }}>
                  {hazardData ? 'No nearby events in available feeds.' : 'Hazard data unavailable.'}
                </div>
              ) : (
                hazards.map((h, i) => (
                  <button
                    key={`${h.id}-${i}`}
                    type="button"
                    onClick={() => handleFocusEvent(h)}
                    className="desk-subpanel p-2.5 text-left border cursor-pointer transition-colors shrink-0"
                    style={{
                      borderColor: selectedEvent?.id === h.id ? 'var(--accent-border)' : 'var(--border-hairline)',
                      backgroundColor: selectedEvent?.id === h.id ? 'var(--accent-soft)' : 'var(--bg-surface-2)',
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: HAZARD_COLORS[h.category] || '#f59e0b' }}
                      />
                      <span className="text-xs font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                        {h.title}
                      </span>
                    </div>
                    <div className="text-[11px] mt-0.5 pl-4 tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
                      {h.category} · {h.distanceKm ?? '--'} km
                    </div>
                  </button>
                ))
              )}
            </div>
            </aside>
          </LiquidGlass>
        )}
      </div>

      {/* RainViewer Animated Radar Bar */}
      {activeLayer === 'radar' && radarFrames.length > 0 && (
        <LiquidGlass radius={24} bezel={24} strength={46} blur={0.8}>
          <div className="desk-panel p-4 flex flex-col sm:flex-row items-center gap-4">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="topnav-btn shrink-0"
            style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent-border)', color: 'var(--accent)' }}
          >
            {isPlaying ? <LuPause size={14} /> : <LuPlay size={14} />}
            <span>{isPlaying ? 'Pause radar' : 'Animate radar'}</span>
          </button>

          <input
            type="range"
            min={0}
            max={radarFrames.length - 1}
            value={radarIndex}
            onChange={(e) => {
              setIsPlaying(false);
              setRadarIndex(Number(e.target.value));
            }}
            aria-label="Radar animation frame"
            className="w-full accent-[var(--accent)] cursor-pointer"
          />

          <span className="text-xs font-medium tabular-nums shrink-0 w-24 text-right" style={{ color: 'var(--text-primary)' }}>
            {frameTimeLabel}
          </span>
          </div>
        </LiquidGlass>
      )}

      {/* Multi-Location Hazard Monitoring & Comparison Matrix */}
      <MultiLocationComparison
        rows={comparisonRows}
        savedCount={savedLocations.length}
        isFetching={isFetchingAny}
        activeLocation={location}
        isActiveSaved={isActiveSaved}
        onSelectLocation={setLocation}
        onFocusStation={handleFocusStation}
        onPinActive={() => location && addSavedLocation(location)}
        onPinPilots={() =>
          addSavedLocations(
            REGIONAL_PROFILES_META.map((p) => ({
              name: p.name,
              admin1: p.admin1,
              country: p.country,
              country_code: p.country_code,
              latitude: p.latitude,
              longitude: p.longitude,
            }))
          )
        }
      />

      {/* Optional IR Satellite Strip */}
      {showImagery && (
        <LiquidGlass radius={24} bezel={24} strength={46} blur={0.8}>
          <section className="desk-panel p-4 flex flex-col gap-3" aria-label="Regional IR satellite snapshots">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
              Regional IR satellite snapshots
            </span>
            {safeHttpUrl(imageryRes?.link) && (
              <a href={safeHttpUrl(imageryRes.link)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1" style={{ color: 'var(--accent)' }}>
                <span>Full satellite map</span>
                <LuArrowUpRight size={12} />
              </a>
            )}
          </div>

          {isImageryLoading ? (
            <div className="text-xs py-4" style={{ color: 'var(--text-tertiary)' }}>Loading satellite frames…</div>
          ) : irFrames.length === 0 ? (
            <div className="text-xs py-2" style={{ color: 'var(--text-tertiary)' }}>No IR frames available for this location.</div>
          ) : (
            <div className="flex items-center gap-3 overflow-x-auto pb-1">
              {irFrames.map((frame, i) => (
                <div key={frame.Date || i} className="shrink-0 w-48 desk-subpanel p-2 flex flex-col gap-1.5">
                  <img
                    src={frame.Url}
                    alt={`Satellite IR frame ${i + 1}`}
                    className="w-full h-28 object-cover rounded-lg"
                    loading="lazy"
                  />
                  <span className="text-[11px] tabular-nums text-center" style={{ color: 'var(--text-secondary)' }}>
                    {formatTime(frame.Date)}
                  </span>
                </div>
              ))}
            </div>
          )}
          </section>
        </LiquidGlass>
      )}
    </div>
  );
}
