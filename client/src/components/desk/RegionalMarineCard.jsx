import { memo } from 'react';
import { LuCompass, LuRadio, LuThermometer, LuWaves } from 'react-icons/lu';
import { useIndianWeather } from '../../hooks/useIndianWeather';
import LiquidGlass from '../ui/LiquidGlass';

function formatTideTime(iso) {
  if (!iso) return '--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatHourShort(isoStr) {
  const hr = Number(String(isoStr).slice(11, 13));
  if (Number.isNaN(hr)) return '';
  if (hr === 0) return '12a';
  if (hr === 12) return '12p';
  return hr > 12 ? `${hr - 12}p` : `${hr}a`;
}

/**
 * RegionalMarineCard — Regional station telemetry (when in India) and live Ocean, Wave & Tide conditions.
 */
function RegionalMarineCard({ marineData, isMarineLoading, units = 'metric' }) {
  const { data: indianRes, isLoading: isIndianLoading } = useIndianWeather();

  const hasIndian = Boolean(indianRes?.success && indianRes?.data);
  const payload = indianRes?.data || {};
  const current = payload.weather?.current;
  const astro = payload.weather?.astronomical;
  const todayForecast = Array.isArray(payload.weather?.forecast) ? payload.weather.forecast[0] : null;

  const imdMetrics = [];
  if (current?.temperature?.max?.value != null) imdMetrics.push({ label: 'Station high', value: `${current.temperature.max.value}°C` });
  if (current?.temperature?.min?.value != null) imdMetrics.push({ label: 'Station low', value: `${current.temperature.min.value}°C` });
  if (current?.humidity?.morning != null || current?.humidity?.evening != null) {
    const am = current.humidity.morning != null ? `${current.humidity.morning}% AM` : null;
    const pm = current.humidity.evening != null ? `${current.humidity.evening}% PM` : null;
    imdMetrics.push({ label: 'Humidity', value: [am, pm].filter(Boolean).join(' · ') });
  }
  if (todayForecast?.description) imdMetrics.push({ label: 'Station outlook', value: todayForecast.description });
  if (astro?.sunrise && astro?.sunset) imdMetrics.push({ label: 'Sun', value: `${astro.sunrise} – ${astro.sunset}` });
  if (payload.station_id) imdMetrics.push({ label: 'Station ID', value: String(payload.station_id) });

  const tide = marineData?.tide || {
    status: 'Checking',
    waveHeight: '--',
    wavePeriod: '--',
    tideState: 'Unavailable',
  };

  const isImperial = units === 'imperial';
  const waveHeightDisplay =
    tide.waveHeightM != null
      ? isImperial
        ? `${(tide.waveHeightM * 3.28084).toFixed(1)} ft`
        : `${tide.waveHeightM.toFixed(1)} m`
      : tide.waveHeight || '--';

  const swellDisplay =
    tide.swellHeightM != null
      ? isImperial
        ? `${(tide.swellHeightM * 3.28084).toFixed(1)} ft`
        : `${tide.swellHeightM.toFixed(1)} m`
      : null;

  const seaTempDisplay =
    tide.seaSurfaceTempC != null
      ? isImperial
        ? `${Math.round((tide.seaSurfaceTempC * 9) / 5 + 32)}°F`
        : `${tide.seaSurfaceTempC.toFixed(1)}°C`
      : null;

  const hourlyWaves = Array.isArray(tide.hourlyWaves) ? tide.hourlyWaves.slice(0, 12) : [];
  const maxHourlyWave = hourlyWaves.reduce((m, w) => Math.max(m, w.waveHeightM || 0), 0.1);

  return (
    <div className={`grid grid-cols-1 ${hasIndian || isIndianLoading ? 'lg:grid-cols-12' : ''} gap-4`}>
      {(hasIndian || isIndianLoading) && (
        <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8} className="lg:col-span-7">
          <section className="desk-panel p-5 flex flex-col gap-4" aria-label="Regional weather station">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <LuRadio size={16} strokeWidth={1.6} style={{ color: 'var(--accent)' }} aria-hidden="true" />
              <h2 className="font-display text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Regional weather station
              </h2>
            </div>
            <span
              className="text-xs px-2.5 py-0.5 rounded-full border capitalize"
              style={{
                backgroundColor: 'rgba(34, 197, 94, 0.10)',
                borderColor: 'rgba(34, 197, 94, 0.28)',
                color: 'var(--accent-green)',
              }}
            >
              {payload.city || indianRes?.city || 'Local'}
            </span>
          </div>

          {isIndianLoading ? (
            <div className="text-xs py-4" style={{ color: 'var(--text-tertiary)' }}>
              Loading regional station data…
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {imdMetrics.map((m) => (
                <div key={m.label} className="desk-subpanel p-3 flex flex-col gap-1">
                  <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>{m.label}</span>
                  <span className="text-sm font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>{m.value}</span>
                </div>
              ))}
            </div>
          )}
          </section>
        </LiquidGlass>
      )}

      <LiquidGlass
        radius={28}
        bezel={26}
        strength={48}
        blur={0.8}
        className={hasIndian || isIndianLoading ? 'lg:col-span-5' : ''}
      >
        <section className="desk-panel p-5 flex flex-col justify-between gap-3.5" aria-label="Ocean and tide conditions">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <LuWaves size={16} strokeWidth={1.6} style={{ color: 'var(--accent-cyan)' }} aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Ocean & tide
            </h2>
          </div>
          <span
            className="text-[11px] px-2.5 py-0.5 rounded-full border tabular-nums"
            style={{
              backgroundColor: 'var(--pill-bg)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-secondary)',
            }}
          >
            {tide.status}
          </span>
        </div>

        {isMarineLoading ? (
          <div className="text-xs py-6" style={{ color: 'var(--text-tertiary)' }}>
            Checking ocean and tide conditions…
          </div>
        ) : (
          <>
            {/* Wave & Sea Surface Primary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div className="desk-subpanel p-3 flex flex-col justify-between">
                <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>Wave height</span>
                <div className="text-xl font-semibold tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {waveHeightDisplay}
                </div>
                <span className="text-[11px] font-medium mt-0.5" style={{ color: 'var(--accent-cyan)' }}>
                  {tide.tideState}
                </span>
              </div>

              <div className="desk-subpanel p-3 flex flex-col justify-between">
                <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>Period & swell</span>
                <div className="text-base font-semibold tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {tide.wavePeriod || '--'}
                </div>
                <span className="text-[11px] inline-flex items-center gap-1 mt-0.5 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  <LuCompass size={11} aria-hidden="true" />
                  {tide.compassDirection ? `${tide.compassDirection} (${tide.waveDirection}°)` : swellDisplay ? `Swell ${swellDisplay}` : 'Calm'}
                </span>
              </div>

              <div className="col-span-2 sm:col-span-1 desk-subpanel p-3 flex flex-col justify-between">
                <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>Sea temp</span>
                <div className="text-base font-semibold tabular-nums mt-0.5 inline-flex items-center gap-1" style={{ color: 'var(--text-primary)' }}>
                  <LuThermometer size={13} style={{ color: 'var(--accent-cyan)' }} aria-hidden="true" />
                  <span>{seaTempDisplay || '--'}</span>
                </div>
                <span className="text-[11px] mt-0.5 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  {swellDisplay ? `Swell ${swellDisplay}` : (tide.springNeap || 'Lunar cycle')}
                </span>
              </div>
            </div>

            {/* Tidal Cycle Window (Astronomical Estimate) */}
            {tide.tidePhase && (
              <div
                className="px-3 py-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums"
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
              >
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--accent-cyan)' }} />
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>{tide.tidePhase}</span>
                  {tide.springNeap && (
                    <span style={{ color: 'var(--text-tertiary)' }}>· {tide.springNeap}</span>
                  )}
                </div>
                <div className="flex items-center gap-3" style={{ color: 'var(--text-secondary)' }}>
                  <span>High ~{formatTideTime(tide.nextHighTideIso)}</span>
                  <span>Low ~{formatTideTime(tide.nextLowTideIso)}</span>
                </div>
              </div>
            )}

            {/* 12-Hour Wave Height Trend */}
            {hourlyWaves.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                  <span>12h wave height trend</span>
                  <span className="tabular-nums">
                    Peak {isImperial ? `${(maxHourlyWave * 3.28084).toFixed(1)} ft` : `${maxHourlyWave.toFixed(1)} m`}
                  </span>
                </div>
                <div className="grid grid-cols-12 items-end gap-1 h-11 pt-1">
                  {hourlyWaves.map((pt, idx) => {
                    const pct = Math.max(18, Math.round(((pt.waveHeightM || 0) / maxHourlyWave) * 100));
                    return (
                      <div key={pt.time || idx} className="flex flex-col items-center gap-1 h-full justify-end">
                        <div
                          className="w-full rounded-t"
                          style={{
                            height: `${pct}%`,
                            backgroundColor: 'var(--accent-cyan)',
                            opacity: idx === 0 ? 1 : 0.72,
                          }}
                          title={`${formatHourShort(pt.time)}: ${pt.waveHeightM} m`}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between text-[10px] tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
                  <span>Now</span>
                  <span>{formatHourShort(hourlyWaves[Math.floor(hourlyWaves.length / 2)]?.time)}</span>
                  <span>{formatHourShort(hourlyWaves[hourlyWaves.length - 1]?.time)}</span>
                </div>
              </div>
            )}
          </>
        )}
        </section>
      </LiquidGlass>
    </div>
  );
}

export default memo(RegionalMarineCard);
