import { useEffect, useState } from 'react';
import { LuCompass, LuGauge, LuMoon, LuSun, LuSunrise, LuSunset, LuWind } from 'react-icons/lu';
import useAppStore from '../../stores/appStore';
import MoonPhaseDisc from './MoonPhaseDisc';
import {
  formatPressure,
  formatTime,
  formatWind,
  formatWindDirection,
  getPressureInfo,
  getUVInfo,
} from '../../utils/formatters';

function formatCountdown(targetIso, nowMs) {
  if (!targetIso) return null;
  const diffMin = Math.round((new Date(targetIso).getTime() - nowMs) / 60000);
  if (diffMin <= 0 || Number.isNaN(diffMin)) return null;
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/**
 * AtmosphereSkyCard — Compound instrument card for Wind + Compass, Pressure,
 * UV Index, Daylight Sun Arc, and Live Lunar Cycle (Moonrise/Moonset + 2D Disc).
 */
export default function AtmosphereSkyCard({ current, daily, units, marineData }) {
  const windUnit = useAppStore((s) => s.windUnit);
  const pressureUnit = useAppStore((s) => s.pressureUnit);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Keep Sun Arc and Moonrise/Moonset live status synced to the wall clock
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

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
  let sunProgress = 0.5;
  if (sunrise && sunset) {
    const sr = new Date(sunrise).getTime();
    const ss = new Date(sunset).getTime();
    const diffMins = Math.max(0, Math.round((ss - sr) / 60000));
    const hrs = Math.floor(diffMins / 60);
    const mins = diffMins % 60;
    daylightLabel = `${hrs}h ${mins}m daylight`;
    sunProgress = Math.max(0, Math.min(1, (nowMs - sr) / Math.max(1, ss - sr)));
  }

  const moon = marineData?.moon;
  const riseMs = moon?.moonrise ? new Date(moon.moonrise).getTime() : null;
  const setMs = moon?.moonset ? new Date(moon.moonset).getTime() : null;
  const isMoonUp =
    riseMs != null && setMs != null && riseMs < setMs
      ? nowMs >= riseMs && nowMs < setMs
      : Boolean(moon?.isUp);

  let moonProgress = 0;
  if (isMoonUp && riseMs != null && setMs != null && setMs > riseMs) {
    moonProgress = Math.max(0, Math.min(1, (nowMs - riseMs) / (setMs - riseMs)));
  }

  const moonCountdown = isMoonUp
    ? formatCountdown(moon?.moonset, nowMs)
    : formatCountdown(moon?.moonrise, nowMs);

  return (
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

      {/* Sun Arc & Moon Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Sun Arc */}
        <div className="desk-subpanel p-3.5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-tertiary)' }}>
            <span className="inline-flex items-center gap-1">
              <LuSunrise size={13} aria-hidden="true" />
              Sunrise {formatTime(sunrise)}
            </span>
            <span className="inline-flex items-center gap-1">
              Sunset {formatTime(sunset)}
              <LuSunset size={13} aria-hidden="true" />
            </span>
          </div>

          <svg viewBox="0 0 220 56" className="w-full h-12 overflow-visible" aria-hidden="true">
            <line x1="12" y1="44" x2="208" y2="44" stroke="var(--separator)" strokeWidth="1" strokeDasharray="3 3" />
            <path
              d="M 12 44 Q 110 -12 208 44"
              fill="none"
              stroke="var(--accent)"
              strokeOpacity="0.45"
              strokeWidth="2"
            />
            {(() => {
              const t = sunProgress;
              const x = (1 - t) * (1 - t) * 12 + 2 * (1 - t) * t * 110 + t * t * 208;
              const y = (1 - t) * (1 - t) * 44 + 2 * (1 - t) * t * -12 + t * t * 44;
              return <circle cx={x} cy={y} r="5" fill="var(--accent-yellow)" stroke="var(--bg-surface)" strokeWidth="1.5" />;
            })()}
          </svg>
        </div>

        {/* Live Moon Phase, Moonrise & Moonset */}
        <div className="desk-subpanel p-3.5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5" style={{ color: 'var(--text-tertiary)' }}>
              <LuMoon size={13} aria-hidden="true" />
              <span>Lunar cycle</span>
            </div>
            {moon && (
              <span
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border tabular-nums"
                style={{
                  backgroundColor: isMoonUp ? 'rgba(56, 189, 248, 0.12)' : 'var(--pill-bg)',
                  borderColor: isMoonUp ? 'rgba(56, 189, 248, 0.30)' : 'var(--border-hairline)',
                  color: isMoonUp ? 'var(--accent-cyan)' : 'var(--text-secondary)',
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: isMoonUp ? 'var(--accent-cyan)' : 'var(--text-tertiary)' }}
                />
                {isMoonUp
                  ? `Above horizon${moon.altitudeDeg != null ? ` · ${Math.round(moon.altitudeDeg)}°` : ''}`
                  : moonCountdown
                    ? `Rises in ${moonCountdown}`
                    : 'Below horizon'}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-lg font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {moon ? `${moon.illumination}% illuminated` : '--'}
              </div>
              <div className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>
                {moon ? `${moon.phaseName}${moon.ageDays != null ? ` · ${moon.ageDays}d` : ''}` : 'Calculating phase'}
              </div>
              {moon?.nextFullMoon && (
                <div className="text-[11px] mt-0.5 tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
                  Full moon {moon.nextFullMoon}
                </div>
              )}
            </div>

            {moon && (
              <MoonPhaseDisc
                phase={moon.phase}
                illumination={moon.illumination}
                phaseName={moon.phaseName}
                latitude={moon.latitude ?? 0}
                size={60}
              />
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="range-track w-full">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${isMoonUp ? Math.max(4, Math.round(moonProgress * 100)) : 0}%`,
                  backgroundColor: 'var(--accent-cyan)',
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
              <span>Moonrise {moon?.moonrise ? formatTime(moon.moonrise) : '--'}</span>
              <span>
                {isMoonUp && moonCountdown ? `Sets in ${moonCountdown} · ` : ''}
                Moonset {moon?.moonset ? formatTime(moon.moonset) : '--'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
