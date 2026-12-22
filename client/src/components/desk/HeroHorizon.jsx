import { memo } from 'react';
import { LuArrowRight, LuClock, LuDroplets, LuMapPin, LuRotateCcw, LuShieldAlert, LuSunMedium } from 'react-icons/lu';
import useAppStore from '../../stores/appStore';
import { formatTemp, formatTempFull, formatTime, getHourlyStartIndex } from '../../utils/formatters';
import { minutes } from '../../utils/skyMotion';
import { getWeatherInfo } from '../../utils/weatherCodes';
import WeatherIcon from '../ui/WeatherIcon';
import LiquidGlass from '../ui/LiquidGlass';

function deriveNextChange(hourly, currentTemp, units) {
  if (!hourly?.time?.length || !hourly?.temperature_2m?.length) return null;

  const startIdx = getHourlyStartIndex(hourly);
  const lookAhead = Math.min(12, hourly.time.length - startIdx);
  if (lookAhead < 2) return null;

  for (let i = 1; i < lookAhead; i++) {
    const idx = startIdx + i;
    const prob = hourly.precipitation_probability?.[idx];
    if (prob != null && prob >= 50) {
      return `Rain likely around ${formatTime(hourly.time[idx])}`;
    }
  }

  const threshold = units === 'imperial' ? 7 : 4;
  const baseTemp = Math.round(currentTemp ?? hourly.temperature_2m[startIdx]);
  for (let i = 2; i < lookAhead; i++) {
    const idx = startIdx + i;
    const futureTemp = hourly.temperature_2m[idx];
    if (futureTemp == null) continue;
    const diff = Math.round(futureTemp) - baseTemp;
    if (Math.abs(diff) >= threshold) {
      const dir = diff < 0 ? 'Cooling' : 'Warming';
      return `${dir} to ${formatTemp(futureTemp, units)} by ${formatTime(hourly.time[idx], true)}`;
    }
  }

  const currentCode = hourly.weather_code?.[startIdx] ?? 0;
  if (currentCode >= 50) {
    for (let i = 1; i < lookAhead; i++) {
      const idx = startIdx + i;
      const code = hourly.weather_code?.[idx];
      if (code != null && code < 50) {
        return `Clearing expected around ${formatTime(hourly.time[idx], true)}`;
      }
    }
  }

  return 'Steady conditions expected over the next 12 hours';
}

/**
 * HeroHorizon — Primary weather anchor with scrubbed-hour preview,
 * AccuWeather MinuteCast 120m nowcast, RealFeel Shade, and active hazard pill.
 */
function HeroHorizon({ current, daily, hourly, location, units, hazardData, isHazardsError, accuWeather, skyState, timezone, updatedAt }) {
  const setActiveView = useAppStore((s) => s.setActiveView);
  const selectedHourOffset = useAppStore((s) => s.selectedHourOffset);
  const setSelectedHourOffset = useAppStore((s) => s.setSelectedHourOffset);
  const skyTimeMinutes = useAppStore((s) => s.skyTimeMinutes);
  const setSkyTimeMinutes = useAppStore((s) => s.setSkyTimeMinutes);

  if (!current) {
    return (
      <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8} className="min-h-[280px]">
        <section className="hero-horizon-panel p-6 flex items-center justify-center min-h-[280px]">
          <span className="text-sm" style={{ color: 'var(--text-tertiary)' }}>
            Weather conditions unavailable
          </span>
        </section>
      </LiquidGlass>
    );
  }

  const startIdx = getHourlyStartIndex(hourly);
  const isHourScrub = selectedHourOffset != null && selectedHourOffset > 0 && hourly?.time?.[startIdx + selectedHourOffset];
  const isSkyScrub = skyTimeMinutes != null;

  let scrubIdx = isHourScrub ? startIdx + selectedHourOffset : null;
  if (scrubIdx == null && isSkyScrub && hourly?.time?.length) {
    let bestIdx = null;
    let bestDiff = 9999;
    const end = Math.min(hourly.time.length, startIdx + 24);
    for (let idx = startIdx; idx < end; idx += 1) {
      try {
        const hrMin = minutes(hourly.time[idx], timezone);
        const rawDiff = Math.abs(hrMin - skyTimeMinutes);
        const circDiff = Math.min(rawDiff, 1440 - rawDiff);
        if (circDiff < bestDiff) {
          bestDiff = circDiff;
          bestIdx = idx;
        }
      } catch {
        // Ignore unparseable hour entry
      }
    }
    if (bestIdx != null && bestDiff <= 90) {
      scrubIdx = bestIdx;
    }
  }

  const isScrubbing = isHourScrub || isSkyScrub;
  const displayTemp = scrubIdx != null ? hourly.temperature_2m?.[scrubIdx] : current.temperature_2m;
  const displayCode = scrubIdx != null ? (hourly.weather_code?.[scrubIdx] ?? current.weather_code) : current.weather_code;
  const displayTime = scrubIdx != null ? hourly.time?.[scrubIdx] : null;
  const displayHourNum = displayTime ? new Date(displayTime).getHours() : null;
  const isDay = isSkyScrub && skyState
    ? skyState.sun.up
    : scrubIdx != null
      ? (displayHourNum >= 6 && displayHourNum < 19)
      : (current.is_day ?? true);

  const info = getWeatherInfo(displayCode, isDay);
  const highTemp = daily?.temperature_2m_max?.[0];
  const lowTemp = daily?.temperature_2m_min?.[0];
  const feelsLike = !isScrubbing ? current.apparent_temperature : null;
  const realFeelShade = !isScrubbing && accuWeather?.available ? accuWeather.current?.realFeelShade : null;
  const minuteCastSummary = accuWeather?.available ? accuWeather.minuteCast?.summary : null;
  const nextChange = deriveNextChange(hourly, current.temperature_2m, units);

  const tierName = hazardData?.overallTier?.name;
  const accuAlertsCount = accuWeather?.available ? (accuWeather.alerts?.length ?? 0) : 0;
  const officialCount = (hazardData?.officialWarnings?.length ?? 0) + accuAlertsCount;
  const hasAlert = ['Yellow', 'Orange', 'Red'].includes(tierName) || officialCount > 0;
  const score = hazardData?.overallScore;
  const riskSummary = !hazardData
    ? (isHazardsError ? 'Hazard data unavailable' : 'Checking hazards...')
    : score == null ? 'Risk unknown - check sources'
    : hazardData.meta?.incomplete ? `Partial estimate ${score}/100`
    : `Estimated risk ${tierName} (${score}/100)`;

  const updatedLabel = updatedAt
    ? new Date(updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : null;

  const locationSub = [location?.admin1, location?.country].filter(Boolean).join(', ');

  return (
    <LiquidGlass radius={28} bezel={32} strength={60} blur={0.8} className="min-h-[288px]">
      <section
        className="hero-horizon-panel p-5 sm:p-6 flex flex-col justify-between gap-5 min-h-[288px]"
        aria-label="Current conditions"
      >
      {/* Top Location & Freshness Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <LuMapPin size={15} strokeWidth={1.6} style={{ color: 'var(--accent)' }} aria-hidden="true" />
            <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight truncate" style={{ color: 'var(--text-primary)' }}>
              {location?.name || 'Your location'}
            </h1>
            {locationSub && (
              <span className="text-xs sm:text-sm truncate" style={{ color: 'var(--text-secondary)' }}>
                {locationSub}
              </span>
            )}
          </div>
          {updatedLabel && (
            <div className="flex items-center gap-1.5 mt-1 text-xs tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
              <LuClock size={12} strokeWidth={1.6} aria-hidden="true" />
              <span>Updated {updatedLabel}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isScrubbing && (
            <button
              type="button"
              onClick={() => {
                setSelectedHourOffset(null);
                setSkyTimeMinutes(null);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer tabular-nums"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent-border)',
                color: 'var(--accent)',
              }}
            >
              <LuRotateCcw size={12} aria-hidden="true" />
              <span>
                {isSkyScrub && skyState
                  ? `${skyState.nowLabel} · Live`
                  : `${formatTime(displayTime)} · Live`}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveView('intelligence')}
            className="inline-flex flex-wrap items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border cursor-pointer"
            style={{
              backgroundColor: hasAlert ? 'rgba(249, 115, 22, 0.14)' : 'var(--pill-bg)',
              borderColor: hasAlert ? 'rgba(249, 115, 22, 0.45)' : 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          >
            <LuShieldAlert size={15} aria-hidden="true" />
            {officialCount > 0 && <strong>{officialCount} regional {officialCount === 1 ? 'advisory' : 'advisories'}</strong>}
            <span>{riskSummary}</span>
            <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--accent)' }}>
              View intelligence <LuArrowRight size={14} aria-hidden="true" />
            </span>
          </button>
        </div>
      </div>

      {/* Main Temperature & Condition Anchor */}
      <div className="flex flex-wrap items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <WeatherIcon code={displayCode} isDay={isDay} size={72} />
          <div>
            <div className="font-display text-6xl sm:text-[68px] leading-none font-medium tracking-tighter tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatTemp(displayTemp, units)}
            </div>
            <p className="text-base font-medium mt-1.5" style={{ color: 'var(--text-secondary)' }}>
              {info.label}
            </p>
          </div>
        </div>

        {/* Supporting Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2.5 text-sm tabular-nums">
          {highTemp != null && lowTemp != null && (
            <div>
              <div className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>High / Low</div>
              <div className="font-semibold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                {formatTemp(highTemp, units)} / {formatTemp(lowTemp, units)}
              </div>
            </div>
          )}

          {feelsLike != null && (
            <div>
              <div className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>Feels like</div>
              <div className="font-semibold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                {formatTempFull(feelsLike, units)}
              </div>
            </div>
          )}

          {realFeelShade != null && (
            <div>
              <div className="text-[11px] font-medium flex items-center gap-1" style={{ color: 'var(--text-tertiary)' }}>
                <LuSunMedium size={11} aria-hidden="true" />
                <span>In shade</span>
              </div>
              <div className="font-semibold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                {formatTemp(realFeelShade, units)}
              </div>
            </div>
          )}

          {scrubIdx != null && hourly.precipitation_probability?.[scrubIdx] != null && (
            <div>
              <div className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>Rain chance</div>
              <div className="font-semibold mt-0.5" style={{ color: 'var(--accent-cyan)' }}>
                {Math.round(hourly.precipitation_probability[scrubIdx])}%
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Nowcast & Next Change Bar */}
      <div
        className="pt-3.5 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
        style={{ borderColor: 'var(--separator-light)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <LuDroplets size={14} strokeWidth={1.6} style={{ color: 'var(--accent)' }} className="shrink-0" aria-hidden="true" />
          <span className="font-medium truncate" style={{ color: 'var(--text-primary)' }}>
            {minuteCastSummary || nextChange || 'Conditions steady'}
          </span>
        </div>
        {minuteCastSummary && nextChange && (
          <span className="truncate shrink-0" style={{ color: 'var(--text-tertiary)' }}>
            {nextChange}
          </span>
        )}
      </div>
      </section>
    </LiquidGlass>
  );
}

export default memo(HeroHorizon);
