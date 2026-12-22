import { formatTemp, getHourlyStartIndex } from './formatters.js';
import { getWeatherInfo } from './weatherCodes.js';

const TIER_RANK = {
  Green: 0,
  Yellow: 1,
  Orange: 2,
  Red: 3,
};

function toKmh(windSpeed, units) {
  if (windSpeed == null || Number.isNaN(windSpeed)) return 0;
  return units === 'imperial' ? windSpeed * 1.60934 : windSpeed;
}

function formatShortTime(dateLike) {
  const d = dateLike instanceof Date ? dateLike : new Date(dateLike);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/**
 * Derive the atmospheric pull-to-refresh motion & accent cue from live conditions.
 * Keeps UI components free of meteorological thresholds.
 */
export function getAtmosphereCue({ ambientKey = 'clear', isDay = true, windSpeed = 0, units = 'metric' } = {}) {
  const windKmh = toKmh(windSpeed, units);

  if (ambientKey === 'rain' || ambientKey === 'storm') {
    return {
      mode: 'rain',
      accentVar: 'var(--accent-cyan)',
      secondaryVar: 'var(--accent-blue)',
      windIntensity: Math.min(1, windKmh / 45),
      samplingLabel: ambientKey === 'storm' ? 'Sampling storm pressure' : 'Sampling wet pressure',
    };
  }

  if (windKmh >= 22) {
    return {
      mode: 'wind',
      accentVar: 'var(--accent-cyan)',
      secondaryVar: 'var(--text-secondary)',
      windIntensity: Math.min(1, Math.max(0.25, (windKmh - 15) / 35)),
      samplingLabel: 'Sampling wind drift',
    };
  }

  if (ambientKey === 'clear') {
    return {
      mode: 'clear',
      accentVar: isDay ? 'var(--accent-blue)' : 'var(--accent-cyan)',
      secondaryVar: isDay ? 'var(--accent-yellow)' : 'var(--accent-blue)',
      windIntensity: 0,
      samplingLabel: 'Sampling barometric pressure',
    };
  }

  return {
    mode: 'overcast',
    accentVar: 'var(--text-secondary)',
    secondaryVar: 'var(--text-tertiary)',
    windIntensity: Math.min(0.4, windKmh / 60),
    samplingLabel: 'Sampling barometric pressure',
  };
}

/**
 * Compare two weather + hazard snapshots for the same location and return
 * meaningful, concise "weather change brief" notifications.
 *
 * Returns an empty array when nothing meaningful changed.
 */
export function evaluateWeatherChangeBriefs({
  prevSnapshot,
  nextSnapshot,
  units = 'metric',
  now = new Date(),
  isManualRefresh = false,
}) {
  if (!nextSnapshot?.weather?.current) return [];

  const briefs = [];
  const nextWeather = nextSnapshot.weather;
  const nextHazards = nextSnapshot.hazardData;
  const current = nextWeather.current;
  const hourly = nextWeather.hourly;
  const timestampLabel = formatShortTime(nextWeather?.meta?.cachedAt || now);

  const sameLocation = Boolean(
    prevSnapshot?.locationKey &&
      nextSnapshot?.locationKey &&
      prevSnapshot.locationKey === nextSnapshot.locationKey
  );
  const prev = sameLocation ? prevSnapshot : null;

  // 1. Alert severity changes (escalation, de-escalation, or active elevated advisory)
  if (nextHazards?.overallTier?.name) {
    const nextTier = nextHazards.overallTier.name;
    const nextRank = TIER_RANK[nextTier];
    const nextWarnings = nextHazards.officialWarnings?.length ?? 0;
    const nextTotal = nextHazards.counts?.total ?? 0;

    if (prev?.hazardData?.overallTier?.name) {
      const prevTier = prev.hazardData.overallTier.name;
      const prevRank = TIER_RANK[prevTier];
      const prevWarnings = prev.hazardData.officialWarnings?.length ?? 0;

      if (nextRank > prevRank || nextWarnings > prevWarnings || (prevRank == null && nextRank >= 2)) {
        const isCritical = nextRank >= 3;
        briefs.push({
          id: `alert-up:${nextSnapshot.locationKey}:${nextTier}:${nextWarnings}`,
          kind: 'alert-change',
          category: 'Alert severity',
          tone: isCritical ? 'critical' : 'warning',
          headline: nextWarnings > prevWarnings ? 'New regional warning' : `Estimated risk is ${nextTier}`,
          detail:
            nextWarnings > 0
              ? `${nextWarnings} active regional ${nextWarnings === 1 ? 'warning' : 'warnings'} near you`
              : `${nextTotal} monitored hazards within range`,
          timestampLabel,
          actionLabel: 'View safety',
          actionType: 'focus-section',
          actionPayload: 'safety-section',
        });
      } else if (nextRank < prevRank && !nextHazards.meta?.incomplete && !nextWarnings) {
        briefs.push({
          id: `alert-down:${nextSnapshot.locationKey}:${nextTier}`,
          kind: 'alert-change',
          category: 'Alert severity',
          tone: 'positive',
          headline: `Estimated risk fell to ${nextTier}`,
          detail: 'The calculated score declined since the previous check',
          timestampLabel,
          actionLabel: 'View safety',
          actionPayload: 'safety-section',
          actionType: 'focus-section',
        });
      }
    } else if (nextRank >= 2 || nextWarnings > 0) {
      const firstWarning = nextHazards.officialWarnings?.[0]?.title || nextHazards.officialWarnings?.[0]?.event || nextHazards.officialWarnings?.[0]?.headline;
      briefs.push({
        id: `alert-active:${nextSnapshot.locationKey}:${nextTier}:${nextWarnings}`,
        kind: 'alert-change',
        category: 'Active advisory',
        tone: nextRank >= 3 ? 'critical' : 'warning',
        headline: nextWarnings ? 'Regional warning in effect' : `Estimated risk is ${nextTier}`,
        detail: firstWarning || `${nextWarnings || nextTotal} regional events monitored`,
        timestampLabel,
        actionLabel: 'View safety',
        actionType: 'focus-section',
        actionPayload: 'safety-section',
      });
    }
  }

  // 2. Rain beginning soon (imminent within next ~3 hours while currently dry)
  if (hourly?.time?.length) {
    const startIdx = getHourlyStartIndex(hourly);
    const currentCode = current.weather_code ?? 0;
    const isCurrentlyWet = currentCode >= 51;

    if (!isCurrentlyWet) {
      const lookAhead = Math.min(4, hourly.time.length - startIdx);
      for (let offset = 1; offset < lookAhead; offset++) {
        const idx = startIdx + offset;
        const prob = hourly.precipitation_probability?.[idx] ?? 0;
        const precipMm = hourly.precipitation?.[idx] ?? 0;
        const hCode = hourly.weather_code?.[idx] ?? 0;

        if (prob >= 50 || precipMm >= 0.2 || hCode >= 51) {
          const onsetDate = new Date(hourly.time[idx]);
          const minsAway = Math.round((onsetDate.getTime() - now.getTime()) / 60000);
          const timingPhrase =
            minsAway > 10 && minsAway <= 90
              ? `Rain likely in ${minsAway} min`
              : `Rain likely around ${formatShortTime(onsetDate)}`;

          // Find when rain eases in the following hours
          let endIdx = -1;
          for (let j = idx + 1; j < Math.min(idx + 8, hourly.time.length); j++) {
            const pAfter = hourly.precipitation_probability?.[j] ?? 0;
            const mmAfter = hourly.precipitation?.[j] ?? 0;
            const codeAfter = hourly.weather_code?.[j] ?? 0;
            if (pAfter < 35 && mmAfter < 0.1 && codeAfter < 51) {
              endIdx = j;
              break;
            }
          }

          const codeLabel = getWeatherInfo(hCode, true).label;
          const desc = hCode >= 80 ? 'Showers' : hCode >= 61 ? codeLabel : 'Light showers';
          const detail = endIdx !== -1
            ? `${desc} expected until ${formatShortTime(hourly.time[endIdx])}`
            : `${Math.round(prob)}% precipitation probability`;

          briefs.push({
            id: `rain-onset:${nextSnapshot.locationKey}:${hourly.time[idx]}`,
            kind: 'rain-onset',
            category: 'Rain ahead',
            tone: 'rain',
            headline: timingPhrase,
            detail,
            timestampLabel,
            actionLabel: 'Inspect hourly',
            actionType: 'scrub-hour',
            actionPayload: offset,
          });
          break;
        }
      }
    }
  }

  // 3. Large temperature shifts (delta since previous check OR rapid 3h shift ahead)
  const tempThresholdDelta = units === 'imperial' ? 4 : 2;
  const tempThresholdAhead = units === 'imperial' ? 7 : 4;

  if (prev?.weather?.current?.temperature_2m != null && current.temperature_2m != null) {
    const diff = Math.round(current.temperature_2m) - Math.round(prev.weather.current.temperature_2m);
    if (Math.abs(diff) >= tempThresholdDelta) {
      const sign = diff > 0 ? '+' : '-';
      briefs.push({
        id: `temp-delta:${nextSnapshot.locationKey}:${Math.round(current.temperature_2m)}:${prev.weather.meta?.cachedAt || ''}`,
        kind: 'temp-shift',
        category: 'Temperature shift',
        tone: diff > 0 ? 'warm' : 'cool',
        headline: `${diff > 0 ? 'Warmed' : 'Cooled'} ${sign}${Math.abs(diff)}° since last check`,
        detail: `Current reading ${formatTemp(current.temperature_2m, units)}`,
        timestampLabel,
        actionLabel: 'View trend',
        actionType: 'scrub-hour',
        actionPayload: 1,
      });
    }
  } else if (hourly?.time?.length && current.temperature_2m != null) {
    const startIdx = getHourlyStartIndex(hourly);
    const maxLook = Math.min(4, hourly.time.length - startIdx);
    const nowRounded = Math.round(current.temperature_2m);
    for (let offset = 1; offset < maxLook; offset++) {
      const idx = startIdx + offset;
      const future = hourly.temperature_2m?.[idx];
      if (future == null) continue;
      const diff = Math.round(future) - nowRounded;
      if (Math.abs(diff) >= tempThresholdAhead) {
        const tLabel = formatShortTime(hourly.time[idx]);
        briefs.push({
          id: `temp-swing:${nextSnapshot.locationKey}:${hourly.time[idx]}:${Math.round(future)}`,
          kind: 'temp-shift',
          category: 'Temperature shift',
          tone: diff > 0 ? 'warm' : 'cool',
          headline: `${diff > 0 ? 'Rising' : 'Dropping'} ${Math.abs(diff)}° by ${tLabel}`,
          detail: `Reaching ${formatTemp(future, units)} in ${offset}h`,
          timestampLabel,
          actionLabel: 'Inspect hourly',
          actionType: 'scrub-hour',
          actionPayload: offset,
        });
        break;
      }
    }
  }

  // 4. Improved forecast confidence (recovered hazard stream OR newer upstream observation run on refresh)
  if (prev) {
    const hazardsRecovered = prev.hadHazardError && !nextSnapshot.hadHazardError && nextHazards && !nextHazards.meta?.incomplete;
    const prevCachedAt = prev.weather?.meta?.cachedAt;
    const nextCachedAt = nextWeather?.meta?.cachedAt;
    const refreshedRun = Boolean(isManualRefresh && prevCachedAt && nextCachedAt);

    if (hazardsRecovered) {
      briefs.push({
        id: `confidence-recovered:${nextSnapshot.locationKey}:${nextCachedAt || timestampLabel}`,
        kind: 'confidence-improved',
        category: 'Forecast confidence',
        tone: 'positive',
        headline: 'Regional hazard feeds resynced',
        detail: 'Regional reports are available again',
        timestampLabel,
        actionLabel: 'View safety',
        actionType: 'focus-section',
        actionPayload: 'safety-section',
      });
    } else if (refreshedRun && briefs.length === 0) {
      briefs.push({
        id: `confidence-run:${nextSnapshot.locationKey}:${nextCachedAt}`,
        kind: 'confidence-improved',
        category: 'Forecast confidence',
        tone: 'positive',
        headline: 'New observation run synced',
        detail: `Local conditions checked at ${formatShortTime(nextCachedAt)}`,
        timestampLabel,
      });
    }
  }

  // Keep notification stack focused and quiet (max 3 concise briefs)
  return briefs.slice(0, 3);
}
