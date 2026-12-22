import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { LuArrowUpRight, LuRadar } from 'react-icons/lu';
import useAppStore from '../../stores/appStore';
import LiquidGlass from '../ui/LiquidGlass';

const CATEGORY_COLORS = {
  Wildfire: '#ef4444',
  Wildfires: '#ef4444',
  Earthquake: '#f97316',
  Volcanoes: '#fb7185',
  Volcano: '#fb7185',
  'Severe Storms': '#38bdf8',
  Thunderstorm: '#38bdf8',
  'Tropical Cyclone': '#a855f7',
  Flood: '#3b82f6',
  Floods: '#3b82f6',
  Drought: '#d97706',
  Tsunami: '#06b6d4',
  Heatwave: '#eab308',
};

function EmbeddedRadarPanel({ hazardData, location, onOpenExplore }) {
  const skyTone = useAppStore((s) => s.skyTone);
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const pointsRef = useRef([]);
  const [selectedEvent, setSelectedEvent] = useState(null);

  const hazards = useMemo(() => hazardData?.hazards ?? [], [hazardData?.hazards]);
  const lat = location?.latitude != null ? Number(location.latitude) : 28.6139;
  const lon = location?.longitude != null ? Number(location.longitude) : 77.209;

  const maxRangeKm = useMemo(() => {
    if (hazards.length === 0) return 1000;
    const maxD = Math.max(...hazards.map((h) => h.distanceKm ?? 0));
    if (maxD <= 300) return 300;
    if (maxD <= 600) return 600;
    if (maxD <= 1000) return 1000;
    return 1500;
  }, [hazards]);

  useEffect(() => {
    setSelectedEvent(null);
  }, [lat, lon]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return undefined;

    const draw = () => {
      const width = Math.max(240, Math.floor(container.clientWidth));
      const height = Math.max(180, Math.floor(container.clientHeight));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = width * dpr;
      const targetH = height * dpr;

      if (canvas.width !== targetW) canvas.width = targetW;
      if (canvas.height !== targetH) canvas.height = targetH;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const isDark = skyTone === 'dark';
      const ringStroke = isDark ? 'rgba(226, 232, 240, 0.22)' : 'rgba(15, 23, 42, 0.20)';
      const axisStroke = isDark ? 'rgba(226, 232, 240, 0.14)' : 'rgba(15, 23, 42, 0.12)';
      const labelFill = isDark ? 'rgba(241, 245, 249, 0.86)' : 'rgba(15, 23, 42, 0.82)';
      const accent = isDark ? '#38bdf8' : '#0284c7';

      ctx.clearRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height / 2;
      const radius = Math.min(cx, cy) - 18;

      // Crosshairs
      ctx.strokeStyle = axisStroke;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - radius, cy);
      ctx.lineTo(cx + radius, cy);
      ctx.moveTo(cx, cy - radius);
      ctx.lineTo(cx, cy + radius);
      ctx.stroke();

      // Concentric range rings
      ctx.font = '10px Inter, sans-serif';
      ctx.fillStyle = labelFill;
      const fractions = [0.33, 0.66, 1];
      fractions.forEach((f) => {
        const r = radius * f;
        ctx.strokeStyle = ringStroke;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();

        const km = Math.round(maxRangeKm * f);
        ctx.fillText(`${km} km`, cx + 4, cy - r + 11);
      });

      // Plot hazards relative to center
      const plotted = [];
      hazards.forEach((h) => {
        if (h.latitude == null || h.longitude == null) return;
        const dist = h.distanceKm ?? 0;
        const dLat = h.latitude - lat;
        const dLon = (h.longitude - lon) * Math.cos((lat * Math.PI) / 180);
        const angle = Math.atan2(dLon, dLat);
        const normDist = Math.min(0.95, dist / maxRangeKm);
        const px = cx + Math.sin(angle) * normDist * radius;
        const py = cy - Math.cos(angle) * normDist * radius;
        const color = CATEGORY_COLORS[h.category] || '#f59e0b';

        // Halo
        ctx.fillStyle = `${color}28`;
        ctx.beginPath();
        ctx.arc(px, py, 9, 0, Math.PI * 2);
        ctx.fill();

        // Core dot
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px, py, selectedEvent?.id === h.id ? 5.5 : 4, 0, Math.PI * 2);
        ctx.fill();

        plotted.push({ x: px, y: py, event: h });
      });
      pointsRef.current = plotted;

      // Center user position marker
      ctx.fillStyle = `${accent}30`;
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(container);
    return () => observer.disconnect();
  }, [hazards, lat, lon, maxRangeKm, selectedEvent, skyTone]);

  const handleCanvasClick = (e) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hit = pointsRef.current.find((p) => Math.hypot(p.x - x, p.y - y) <= 14);
    setSelectedEvent(hit ? hit.event : null);
  };

  const displayEvent = hazards.find(event => selectedEvent && event.id === selectedEvent.id) || hazards[0] || null;

  return (
    <LiquidGlass radius={28} bezel={32} strength={60} blur={0.8} className="min-h-[288px]">
      <section
        className="desk-panel p-5 flex flex-col justify-between gap-3 min-h-[288px]"
        aria-label="Nearby hazard radar"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <LuRadar size={16} strokeWidth={1.6} style={{ color: 'var(--accent)' }} aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Proximity radar
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenExplore}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold border cursor-pointer transition-colors"
              style={{
                color: 'var(--accent)',
                backgroundColor: 'var(--pill-bg)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <span>Live map</span>
              <LuArrowUpRight size={13} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Interactive Radar Canvas */}
        <div
          ref={containerRef}
          className="relative w-full h-[200px] rounded-xl border overflow-hidden"
          style={{
            backgroundColor: 'var(--bg-surface-2)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <canvas
            ref={canvasRef}
            onClick={handleCanvasClick}
            className="absolute inset-0 block w-full h-full cursor-crosshair"
            role="img"
            aria-label={`Hazard proximity radar showing ${hazards.length} events within ${maxRangeKm} kilometers`}
          />
          {hazards.length === 0 && (
            <div className="absolute inset-0 flex items-end justify-center pb-3 pointer-events-none">
              <span className="text-[11px] px-2.5 py-1 rounded-full" style={{ color: 'var(--text-tertiary)', backgroundColor: 'var(--bg-surface)' }}>
                {hazardData ? 'No events in available feeds' : 'Event data unavailable'}
              </span>
            </div>
          )}
        </div>

        {/* Bottom Selected / Nearest Event Footer */}
        <div className="flex items-center justify-between gap-3 text-xs min-h-[20px]">
          {displayEvent ? (
            <>
              <span className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
                {displayEvent.title}
              </span>
              <span className="shrink-0 tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
                {displayEvent.category} · {displayEvent.distanceKm ?? '--'} km
              </span>
            </>
          ) : (
            <span style={{ color: 'var(--text-tertiary)' }}>
              {hazardData?.meta?.incomplete || !hazardData ? 'Coverage unavailable or incomplete' : 'No nearby reports'}
            </span>
          )}
        </div>
      </section>
    </LiquidGlass>
  );
}

export default memo(EmbeddedRadarPanel);
