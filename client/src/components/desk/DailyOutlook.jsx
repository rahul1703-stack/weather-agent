import { memo, useMemo, useState } from 'react';
import { LuDroplets } from 'react-icons/lu';
import { formatDay, formatTemp } from '../../utils/formatters';
import WeatherIcon from '../ui/WeatherIcon';
import LiquidGlass from '../ui/LiquidGlass';

/**
 * DailyOutlook — 7-day Open-Meteo range forecast with optional AccuWeather 15-day toggle.
 */
function DailyOutlook({ daily, units, accuWeather }) {
  const [rangeMode, setRangeMode] = useState('7day'); // '7day' | '15day'

  const openMeteoDays = useMemo(() => {
    if (!daily?.time?.length) return [];
    const maxT = Math.max(...daily.temperature_2m_max.slice(0, 7));
    const minT = Math.min(...daily.temperature_2m_min.slice(0, 7));
    const span = maxT - minT || 1;

    return daily.time.slice(0, 7).map((t, i) => {
      const hi = daily.temperature_2m_max[i];
      const lo = daily.temperature_2m_min[i];
      const precip = daily.precipitation_probability_max?.[i] ?? 0;
      const leftPct = Math.max(0, ((lo - minT) / span) * 100);
      const widthPct = Math.min(100 - leftPct, Math.max(10, ((hi - lo) / span) * 100));

      return {
        label: i === 0 ? 'Today' : formatDay(t, true),
        high: hi,
        low: lo,
        precip: Math.round(precip),
        weatherCode: daily.weather_code[i],
        isToday: i === 0,
        leftPct,
        widthPct,
      };
    });
  }, [daily]);

  const accu15Days = useMemo(() => {
    const list = accuWeather?.forecast15Day?.daily;
    if (!Array.isArray(list) || list.length === 0) return [];
    const maxT = Math.max(...list.map((d) => d.tempMax ?? -99));
    const minT = Math.min(...list.map((d) => d.tempMin ?? 999));
    const span = maxT - minT || 1;

    return list.map((d, i) => {
      const hi = d.tempMax ?? 0;
      const lo = d.tempMin ?? 0;
      const leftPct = Math.max(0, ((lo - minT) / span) * 100);
      const widthPct = Math.min(100 - leftPct, Math.max(10, ((hi - lo) / span) * 100));
      return {
        label: i === 0 ? 'Today' : formatDay(d.date, true),
        dateShort: new Date(d.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        high: hi,
        low: lo,
        precip: d.rainProb ?? 0,
        condition: d.dayCondition,
        isToday: i === 0,
        leftPct,
        widthPct,
      };
    });
  }, [accuWeather]);

  const has15Day = accuWeather?.available && accu15Days.length > 0;
  const rows = rangeMode === '15day' && has15Day ? accu15Days : openMeteoDays;

  if (openMeteoDays.length === 0) {
    return null;
  }

  return (
    <LiquidGlass radius={28} bezel={32} strength={60} blur={0.8}>
      <section className="desk-panel p-5 flex flex-col gap-4" aria-label="Multi-day forecast">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              {rangeMode === '15day' && has15Day ? '15-day extended outlook' : '7-day outlook'}
            </h2>
            {rangeMode === '15day' && accuWeather?.forecast15Day?.headline && (
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                {accuWeather.forecast15Day.headline}
              </p>
            )}
          </div>

          {has15Day && (
            <div className="segmented-group" role="tablist" aria-label="Forecast range">
              <button
                type="button"
                role="tab"
                aria-selected={rangeMode === '7day'}
                onClick={() => setRangeMode('7day')}
                className={`segmented-item ${rangeMode === '7day' ? 'is-active' : ''}`}
              >
                7-Day
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rangeMode === '15day'}
                onClick={() => setRangeMode('15day')}
                className={`segmented-item ${rangeMode === '15day' ? 'is-active' : ''}`}
              >
                15-Day
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2">
          {rows.map((day, i) => (
            <div
              key={`${day.label}-${i}`}
              className="flex items-center gap-3 py-1.5 border-b last:border-b-0 text-sm"
              style={{ borderColor: 'var(--separator-light)' }}
            >
              <div className="w-16 shrink-0">
                <div className="font-medium" style={{ color: day.isToday ? 'var(--accent)' : 'var(--text-primary)' }}>
                  {day.label}
                </div>
                {day.dateShort && (
                  <div className="text-[10px] tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
                    {day.dateShort}
                  </div>
                )}
              </div>

              <div className="w-12 shrink-0 flex items-center justify-end text-xs tabular-nums" style={{ color: 'var(--accent-cyan)' }}>
                {day.precip > 5 ? (
                  <span className="inline-flex items-center gap-0.5">
                    <LuDroplets size={11} aria-hidden="true" />
                    <span>{day.precip}%</span>
                  </span>
                ) : null}
              </div>

              <div className="w-9 shrink-0 flex items-center justify-center">
                {day.weatherCode != null ? (
                  <WeatherIcon code={day.weatherCode} isDay size={26} />
                ) : (
                  <span className="text-[11px] truncate" title={day.condition} style={{ color: 'var(--text-secondary)' }}>
                    •
                  </span>
                )}
              </div>

              <span className="w-9 text-right text-xs font-medium tabular-nums shrink-0" style={{ color: 'var(--text-tertiary)' }}>
                {formatTemp(day.low, units)}
              </span>

              <div className="range-track flex-1 min-w-[60px]">
                <div
                  className={`range-fill ${day.isToday ? 'is-today' : ''}`}
                  style={{ left: `${day.leftPct}%`, width: `${day.widthPct}%` }}
                />
              </div>

              <span className="w-9 text-right text-xs font-semibold tabular-nums shrink-0" style={{ color: 'var(--text-primary)' }}>
                {formatTemp(day.high, units)}
              </span>
            </div>
          ))}
        </div>
      </section>
    </LiquidGlass>
  );
}

export default memo(DailyOutlook);
