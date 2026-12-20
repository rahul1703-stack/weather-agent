import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useQuery } from '@tanstack/react-query';
import {
  LuArrowUpRight,
  LuCloud,
  LuCloudRain,
  LuCompass,
  LuGauge,
  LuLayers,
  LuLoaderCircle,
  LuPause,
  LuPlay,
  LuRadar,
  LuSatellite,
  LuThermometer,
  LuTriangleAlert,
  LuWind,
  LuX,
} from 'react-icons/lu';
import { API_BASE_URL } from '../../config';
import useAppStore from '../../stores/appStore';
import LiquidGlass from '../ui/LiquidGlass';
import { fetchAccuWeatherImagery, fetchRainViewerFrames, warmMapTiles } from '../../lib/api';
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
  const theme = useAppStore((s) => s.theme);
  const windUnit = useAppStore((s) => s.windUnit);
  const pressureUnit = useAppStore((s) => s.pressureUnit);

  const [activeLayer, setActiveLayer] = useState('radar');
  const [basemapStyle, setBasemapStyle] = useState('minimal');
  const [overlayOpacity, setOverlayOpacity] = useState(0.78);
  const [showHazards, setShowHazards] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [radarIndex, setRadarIndex] = useState(0);
  const [isTilesLoading, setIsTilesLoading] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [showImagery, setShowImagery] = useState(false);

  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const baseLayerRef = useRef(null);
  const refLayerRef = useRef(null);
  const scaleControlRef = useRef(null);
  const markersLayerRef = useRef(null);
  const owmPoolRef = useRef(new Map());
  const radarPoolRef = useRef(new Map());

  const lat = location?.latitude != null ? Number(location.latitude) : 28.6139;
  const lon = location?.longitude != null ? Number(location.longitude) : 77.209;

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
    const id = window.setInterval(() => {
      setRadarIndex((idx) => (idx + 1) % radarFrames.length);
    }, 850);
    return () => window.clearInterval(id);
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

    const canvasVariant = theme === 'dark' ? 'World_Dark_Gray' : 'World_Light_Gray';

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
  }, [theme, basemapStyle]);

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

  // Plot user pin and hazard markers
  const hazards = useMemo(() => hazardData?.hazards ?? [], [hazardData?.hazards]);

  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;
    group.clearLayers();

    L.circleMarker([lat, lon], {
      radius: 7,
      color: '#ffffff',
      weight: 2,
      fillColor: theme === 'dark' ? '#38bdf8' : '#0284c7',
      fillOpacity: 1,
    })
      .bindTooltip(createTooltipNode(location?.name || 'Active location'), { direction: 'top' })
      .addTo(group);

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

      marker.on('click', () => setSelectedEvent(h));
      marker.bindTooltip(createTooltipNode(`${h.title} (${h.distanceKm ?? '--'} km)`), { direction: 'top' });
      marker.addTo(group);
    });
  }, [hazards, lat, lon, location?.name, selectedEvent?.id, showHazards, theme]);

  const handleFocusEvent = (h) => {
    setSelectedEvent(h);
    if (mapRef.current && h.latitude != null && h.longitude != null) {
      mapRef.current.flyTo([h.latitude, h.longitude], Math.max(6, mapRef.current.getZoom()), { duration: 0.5 });
    }
  };

  const handleRecenter = () => {
    setSelectedEvent(null);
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
      <LiquidGlass radius={16} blur={2} refraction={40} chromatic className="desk-panel p-4 flex flex-wrap items-center justify-between gap-3">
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
            onClick={() => setShowHazards((v) => !v)}
            className={`topnav-btn text-xs ${showHazards ? 'is-active' : ''}`}
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <LuTriangleAlert size={14} aria-hidden="true" />
            <span>Hazards ({hazards.length})</span>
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
      </LiquidGlass>

      {/* Interactive Leaflet Map + Dynamic Hazard Feed Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 items-start gap-4">
        <div className={`${showHazards ? 'lg:col-span-9' : 'lg:col-span-12'} relative isolate flex flex-col gap-3`}>
          <LiquidGlass
            radius={16}
            blur={1}
            refraction={32}
            chromatic={false}
            interactive={false}
            className="desk-panel relative isolate overflow-hidden h-[360px] sm:h-[460px] lg:h-[540px] w-full"
          >
            <div ref={mapContainerRef} className="w-full h-full z-0" />

            {/* Top-right Re-center + Opacity pill */}
            <LiquidGlass
              radius={12}
              blur={2.5}
              refraction={28}
              chromatic={false}
              tint="var(--bg-overlay)"
              enableFilter={false}
              className="absolute top-3 right-3 z-[400] flex items-center gap-2.5 px-3 py-1.5 text-xs"
            >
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
            </LiquidGlass>

            {/* Selected Hazard Inspector */}
            {selectedEvent && (
              <LiquidGlass
                radius={12}
                blur={2.5}
                refraction={30}
                chromatic={false}
                tint="var(--bg-overlay)"
                enableFilter={false}
                className="absolute top-3 left-14 right-3 sm:right-auto sm:w-80 z-[400] p-3.5"
                style={{ boxShadow: 'var(--shadow-overlay)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {selectedEvent.title}
                    </div>
                    <div className="text-[11px] mt-1 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      {selectedEvent.category} · {selectedEvent.distanceKm ?? '--'} km
                    </div>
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
          </LiquidGlass>

          {/* Color-Coded Data Scale & Telemetry Card: docked below map on narrow screens (<640px), bottom-left overlay on sm+ */}
          <LiquidGlass
            radius={12}
            blur={2.5}
            refraction={30}
            chromatic={false}
            tint="var(--bg-overlay)"
            interactive={false}
            enableFilter={false}
            className="desk-panel sm:rounded-xl p-3 pointer-events-none flex flex-col gap-2 sm:absolute sm:bottom-3 sm:left-3 sm:z-[400] sm:w-[305px]"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                {activeLayerMeta.label}
              </span>
              {centerReading && (
                <span className="text-[11px] font-medium tabular-nums truncate" style={{ color: 'var(--accent)' }}>
                  {location?.name || 'Local'}: {centerReading}
                </span>
              )}
            </div>

            {/* Color Scale Gradient Bar + Numeric Ticks */}
            <div className="flex flex-col gap-1">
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

            {showHazards && (
              <div
                className="pt-1.5 border-t flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px]"
                style={{ borderColor: 'var(--separator-light)', color: 'var(--text-secondary)' }}
              >
                {HAZARD_KEY.map((item) => (
                  <span key={item.label} className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
                    <span>{item.label}</span>
                  </span>
                ))}
              </div>
            )}
          </LiquidGlass>
        </div>

        {/* Right Side Events List — fits content tightly, expands with stack up to map height */}
        {showHazards && (
          <LiquidGlass as="aside" radius={16} blur={2} refraction={40} chromatic className="lg:col-span-3 desk-panel p-4 flex flex-col gap-3 h-auto max-h-[320px] lg:max-h-[540px]">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                <LuLayers size={14} style={{ color: 'var(--accent)' }} />
                <span>Plotted hazards ({hazards.length})</span>
              </div>
            </div>

            <div className="overflow-y-auto max-h-[250px] lg:max-h-[468px] flex flex-col gap-2">
              {hazards.length === 0 ? (
                <div className="desk-subpanel px-3 py-2.5 text-xs text-center" style={{ color: 'var(--text-tertiary)' }}>
                  No nearby hazard events reported.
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
          </LiquidGlass>
        )}
      </div>

      {/* RainViewer Animated Radar Bar */}
      {activeLayer === 'radar' && radarFrames.length > 0 && (
        <LiquidGlass radius={16} blur={2} refraction={38} chromatic className="desk-panel p-4 flex flex-col sm:flex-row items-center gap-4">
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
        </LiquidGlass>
      )}

      {/* Optional IR Satellite Strip */}
      {showImagery && (
        <LiquidGlass as="section" radius={16} blur={2} refraction={40} chromatic className="desk-panel p-4 flex flex-col gap-3" aria-label="Regional IR satellite snapshots">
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
        </LiquidGlass>
      )}
    </div>
  );
}
