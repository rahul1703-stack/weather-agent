import { useEffect, useState } from 'react';
import { LuCompass, LuGauge, LuSun, LuWind } from 'react-icons/lu';
import useAppStore from '../../stores/appStore';
import SkyMotionCard from './SkyMotionCard';
import LiquidGlass from '../ui/LiquidGlass';
import {
  formatPressure,
  formatWind,
  formatWindDirection,
  getPressureInfo,
  getUVInfo,
} from '../../utils/formatters';

/**
 * AtmosphereSkyCard — Compound instrument card for Wind + Compass, Pressure,
 * UV Index, and animated Sunrise/Sunset + Moon Trajectory stage with Lunar Telemetry.
 */
export default function AtmosphereSkyCard({ current, daily, units, marineData, timezone, skyState, nowMs: nowProp }) {
  const windUnit = useAppStore((s) => s.windUnit);
  const pressureUnit = useAppStore((s) => s.pressureUnit);
  const [localNowMs, setLocalNowMs] = useState(() => Date.now());
  const nowMs = nowProp ?? localNowMs;

  // Keep local fallback wall clock synced if parent prop is omitted
  useEffect(() => {
    if (nowProp != null) return undefined;
    const id = window.setInterval(() => setLocalNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, [nowProp]);

  const windSpeed = current?.wind_speed_10m;
  const windGusts = current?.wind_gusts_10m;
  const windDir = current?.wind_direction_10m ?? 0;
  const windLabel = formatWindDirection(windDir);

  const pressure = current?.pressure_msl ?? current?.surface_pressure;
  const pressureInfo = getPressureInfo(pressure);

  const uv = daily?.uv_index_max?.[0];
  const uvInfo = getUVInfo(uv);

  const sunrise = daily?.sunrise?.[0];
  const sunset = daily?.sunset?.[0];

  let daylightLabel = '--';
  if (sunrise && sunset) {
    const sr = new Date(sunrise).getTime();
    const ss = new Date(sunset).getTime();
    const diffMins = Math.max(0, Math.round((ss - sr) / 60000));
    const hrs = Math.floor(diffMins / 60);
    const mins = diffMins % 60;
    daylightLabel = `${hrs}h ${mins}m daylight`;
  }

  const moon = marineData?.moon;

  return (
    <LiquidGlass radius={28} bezel={32} strength={60} blur={0.8}>
      <section className="desk-panel p-5 flex flex-col gap-5" aria-label="Atmosphere and sky instruments">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <LuCompass size={16} strokeWidth={1.6} style={{ color: 'var(--accent)' }} aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Atmosphere & sky
            </h2>
          </div>
          <span className="text-xs tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
            {daylightLabel}
          </span>
        </div>

        {/* Wind + Pressure + UV */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Wind + Compass */}
          <div className="desk-subpanel p-3.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-xs" style={{ color: 'var(--text-tertiary)' }}>
                <LuWind size={12} aria-hidden="true" />
                <span>Wind</span>
              </div>
              <div className="text-xl font-semibold tabular-nums mt-1" style={{ color: 'var(--text-primary)' }}>
                {formatWind(windSpeed, units, windUnit)}
              </div>
              <div className="text-[11px] tabular-nums mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                {windLabel} · Gusts {formatWind(windGusts, units, windUnit)}
              </div>
            </div>

            <svg
              width="48"
              height="48"
              viewBox="0 0 48 48"
              className="shrink-0"
              aria-label={`Wind direction ${windLabel}, ${Math.round(windDir)} degrees`}
            >
              <circle cx="24" cy="24" r="20" fill="none" stroke="var(--border-strong)" strokeWidth="1.2" />
              <text x="24" y="9" textAnchor="middle" fontSize="7" fill="var(--text-tertiary)">N</text>
              <g transform={`rotate(${windDir} 24 24)`}>
                <line x1="24" y1="34" x2="24" y2="12" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" />
                <polygon points="24,10 20,17 28,17" fill="var(--accent)" />
              </g>
            </svg>
          </div>

          {/* Pressure */}
          <div className="desk-subpanel p-3.5 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-tertiary)' }}>
              <span>Pressure</span>
              <LuGauge size={13} aria-hidden="true" />
            </div>
            <div>
              <div className="text-xl font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {formatPressure(pressure, pressureUnit)}
              </div>
              <div className="text-xs font-medium mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                {pressureInfo.label}
              </div>
            </div>
            <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
              Mean sea level
            </div>
          </div>

          {/* UV Index */}
          <div className="desk-subpanel p-3.5 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-tertiary)' }}>
              <span>Peak UV</span>
              <LuSun size={13} aria-hidden="true" />
            </div>
            <div>
              <div className="text-xl font-semibold tabular-nums" style={{ color: uvInfo.color }}>
                {uv != null ? Math.round(uv) : '--'}
              </div>
              <div className="text-xs font-medium mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                {uvInfo.label}
              </div>
            </div>
            <div className="range-track w-full">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min(100, ((uv ?? 0) / 11) * 100)}%`,
                  backgroundColor: uvInfo.color,
                }}
              />
            </div>
          </div>
        </div>

        {/* Animated Sun & Moon Horizon Stage + Extended Lunar Telemetry */}
        <SkyMotionCard
          sunrise={sunrise}
          sunset={sunset}
          moon={moon}
          timezone={timezone}
          skyState={skyState}
          nowMs={nowMs}
        />
      </section>
    </LiquidGlass>
  );
}
