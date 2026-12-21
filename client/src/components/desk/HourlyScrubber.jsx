import { memo, useMemo, useState } from 'react';
import { LuDroplets, LuHistory, LuRotateCcw } from 'react-icons/lu';
import { Area, AreaChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { useQuery } from '@tanstack/react-query';
import useAppStore from '../../stores/appStore';
import { fetchAccuWeatherHistorical } from '../../lib/api';
import { formatTemp, formatTime, formatWind, getHourlyStartIndex } from '../../utils/formatters';
import { minutes } from '../../utils/skyMotion';
import WeatherIcon from '../ui/WeatherIcon';
import LiquidGlass from '../ui/LiquidGlass';

function CustomChartTooltip({ active, payload, units, windUnit }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <LiquidGlass radius={14} bezel={18} strength={38} blur={0.8} className="px-3 py-2 text-xs">
      <div style={{ color: 'var(--text-primary)' }}>
        <div className="font-medium" style={{ color: 'var(--text-secondary)' }}>{p.time}</div>
        <div className="font-semibold text-sm tabular-nums mt-0.5">{formatTemp(p.rawTemp, units)}</div>
        {p.precip > 0 && (
          <div className="flex items-center gap-1 mt-0.5 tabular-nums" style={{ color: 'var(--accent-cyan)' }}>
            <LuDroplets size={11} />
            <span>{Math.round(p.precip)}%</span>
          </div>
        )}
        {p.wind != null && (
          <div className="tabular-nums mt-0.5" style={{ color: 'var(--text-tertiary)' }}>
            Wind {formatWind(p.wind, units, windUnit)}
          </div>
        )}
      </div>
    </LiquidGlass>
  );
}

/**
 * HourlyScrubber — 24h interactive hourly timeline & Recharts trend curve,
 * with optional AccuWeather 72h outlook and lazy-fetched 24h observed history.
 */
function HourlyScrubber({ hourly, units, accuWeather, timezone }) {
  const location = useAppStore((s) => s.location);
  const windUnit = useAppStore((s) => s.windUnit);
  const selectedHourOffset = useAppStore((s) => s.selectedHourOffset);
  const setSelectedHourOffset = useAppStore((s) => s.setSelectedHourOffset);
  const setSkyTimeMinutes = useAppStore((s) => s.setSkyTimeMinutes);
  const [mode, setMode] = useState('next24'); // 'next24' | 'accu72' | 'history24'

  const { data: historicalData, isLoading: isHistLoading } = useQuery({
    queryKey: ['accuweather-history', location?.latitude, location?.longitude, units],
    queryFn: () => fetchAccuWeatherHistorical(location.latitude, location.longitude, units),
    enabled: mode === 'history24' && Boolean(accuWeather?.available) && location?.latitude != null,
    staleTime: 30 * 60 * 1000,
    retry: 1,
  });

  const startIdx = useMemo(() => getHourlyStartIndex(hourly), [hourly]);

  const next24 = useMemo(() => {
    if (!hourly?.time?.length) return [];
    return hourly.time.slice(startIdx, startIdx + 24).map((t, i) => {
      const idx = startIdx + i;
      const hr = new Date(t).getHours();
      return {
        offset: i,
        time: i === 0 ? 'Now' : formatTime(t, true),
        rawIso: t,
        isDay: hr >= 6 && hr < 19,
        temp: hourly.temperature_2m?.[idx] != null ? Math.round(hourly.temperature_2m[idx]) : 0,
        rawTemp: hourly.temperature_2m?.[idx],
        precip: hourly.precipitation_probability?.[idx] || 0,
        wind: hourly.wind_speed_10m?.[idx],
        weatherCode: hourly.weather_code?.[idx] ?? 0,
      };
    });
  }, [hourly, startIdx]);

  const accu72 = useMemo(() => {
    const list = accuWeather?.forecast72Hr;
    if (!Array.isArray(list)) return [];
    return list.slice(0, 48).map((h, i) => ({
      offset: i,
      time: formatTime(h.dateTime, true),
      temp: h.temp != null ? Math.round(h.temp) : 0,
      rawTemp: h.temp,
      precip: h.precipProb || 0,
      wind: h.windSpeed,
      phrase: h.phrase,
    }));
  }, [accuWeather]);

  const history24 = useMemo(() => {
    const obs = historicalData?.observations;
    if (!Array.isArray(obs)) return [];
    return [...obs].reverse().map((o, i) => ({
      offset: i,
      time: formatTime(o.updatedAt, true),
      temp: o.temp != null ? Math.round(o.temp) : 0,
      rawTemp: o.temp,
      precip: o.precip1h > 0 ? 100 : 0,
      wind: o.windSpeed,
      phrase: o.weatherText,
    }));
  }, [historicalData]);

  const activeData = mode === 'accu72' ? accu72 : mode === 'history24' ? history24 : next24;
  const activeOffset = mode === 'next24' && selectedHourOffset != null && selectedHourOffset < next24.length ? selectedHourOffset : 0;
  const activeItem = activeData[activeOffset] || activeData[0];

  const syncOffsetAndSky = (nextOffset) => {
    if (nextOffset == null || nextOffset <= 0) {
      setSelectedHourOffset(null);
      setSkyTimeMinutes(null);
      return;
    }
    setSelectedHourOffset(nextOffset);
    const iso = hourly?.time?.[startIdx + nextOffset];
    if (iso) {
      try {
        setSkyTimeMinutes(minutes(iso, timezone));
      } catch {
        // Ignore unparseable timestamp
      }
    }
  };

  const handleSelect = (offset) => {
    if (mode !== 'next24') return;
    syncOffsetAndSky(offset <= 0 || offset === selectedHourOffset ? null : offset);
  };

  if (next24.length === 0) {
    return (
      <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8}>
        <section className="desk-panel p-5">
          <span className="text-xs" style={{ color: 'var(--text-tertiary)' }}>Hourly forecast unavailable</span>
        </section>
      </LiquidGlass>
    );
  }

  return (
    <LiquidGlass radius={28} bezel={32} strength={60} blur={0.8}>
      <section
        className="desk-panel p-5 flex flex-col gap-4"
        aria-label="Hourly forecast and timeline scrubber"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="font-display text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Hourly timeline
            </h2>
            {mode === 'next24' && selectedHourOffset != null && selectedHourOffset > 0 && activeItem && (
              <button
                type="button"
                onClick={() => syncOffsetAndSky(null)}
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border cursor-pointer tabular-nums"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--accent-border)',
                  color: 'var(--accent)',
                }}
              >
                <span>Inspecting {activeItem.time} ({formatTemp(activeItem.rawTemp, units)})</span>
                <LuRotateCcw size={11} />
              </button>
            )}
          </div>

          {accuWeather?.available && (
            <div className="segmented-group" role="tablist" aria-label="Timeline mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'next24'}
                onClick={() => setMode('next24')}
                className={`segmented-item ${mode === 'next24' ? 'is-active' : ''}`}
              >
                24h Interactive
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'accu72'}
                onClick={() => {
                  setSelectedHourOffset(null);
                  setMode('accu72');
                }}
                className={`segmented-item ${mode === 'accu72' ? 'is-active' : ''}`}
              >
                48h Outlook
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'history24'}
                onClick={() => {
                  setSelectedHourOffset(null);
                  setMode('history24');
                }}
                className={`segmented-item inline-flex items-center gap-1 ${mode === 'history24' ? 'is-active' : ''}`}
              >
                <LuHistory size={12} aria-hidden="true" />
                <span>Past 24h</span>
              </button>
            </div>
          )}
        </div>

        {/* Horizontal Hourly Pills */}
        {mode === 'history24' && isHistLoading ? (
          <div className="h-24 flex items-center justify-center text-xs" style={{ color: 'var(--text-tertiary)' }}>
            Loading past 24h observed conditions…
          </div>
        ) : (
          <>
            <div className="flex items-stretch gap-2 overflow-x-auto no-scrollbar pb-1">
              {activeData.map((item, idx) => {
                const isSelected = mode === 'next24' ? idx === activeOffset : false;
                return (
                  <button
                    key={`${item.time}-${idx}`}
                    type="button"
                    onClick={() => handleSelect(item.offset)}
                    className="shrink-0 min-w-[68px] px-2.5 py-2 rounded-xl border flex flex-col items-center justify-between gap-1.5 transition-colors cursor-pointer"
                    style={{
                      backgroundColor: isSelected ? 'var(--accent-soft)' : 'var(--bg-surface-2)',
                      borderColor: isSelected ? 'var(--accent-border)' : 'var(--border-hairline)',
                    }}
                  >
                    <span className="text-[11px] font-medium tabular-nums" style={{ color: isSelected ? 'var(--accent)' : 'var(--text-secondary)' }}>
                      {item.time}
                    </span>
                    {item.weatherCode != null ? (
                      <WeatherIcon code={item.weatherCode} isDay={item.isDay} size={24} />
                    ) : (
                      <span className="text-[10px] truncate max-w-[60px]" style={{ color: 'var(--text-tertiary)' }}>
                        {item.phrase || '--'}
                      </span>
                    )}
                    <span className="text-sm font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                      {formatTemp(item.rawTemp, units)}
                    </span>
                    {item.precip > 10 ? (
                      <span className="text-[11px] font-medium tabular-nums" style={{ color: 'var(--accent-cyan)' }}>
                        {Math.round(item.precip)}%
                      </span>
                    ) : (
                      <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
                        {item.wind != null ? Math.round(item.wind) : '--'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Temperature Curve */}
            <div className="w-full h-[92px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={activeData}
                  margin={{ top: 8, right: 12, left: 12, bottom: 0 }}
                  onClick={(state) => {
                    if (mode === 'next24' && state && typeof state.activeTooltipIndex === 'number') {
                      syncOffsetAndSky(state.activeTooltipIndex === 0 ? null : state.activeTooltipIndex);
                    }
                  }}
                >
                  <defs>
                    <linearGradient id="deskTempGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="var(--accent)" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="time"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }}
                    interval="preserveStartEnd"
                    minTickGap={32}
                  />
                  {mode === 'next24' && activeItem && (
                    <ReferenceLine
                      x={activeItem.time}
                      stroke="var(--accent)"
                      strokeDasharray="3 3"
                      strokeOpacity={selectedHourOffset ? 0.85 : 0.35}
                    />
                  )}
                  <Tooltip content={<CustomChartTooltip units={units} windUnit={windUnit} />} />
                  <Area
                    type="monotone"
                    dataKey="temp"
                    stroke="var(--accent)"
                    strokeWidth={2}
                    fill="url(#deskTempGrad)"
                    dot={false}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </section>
    </LiquidGlass>
  );
}

export default memo(HourlyScrubber);
