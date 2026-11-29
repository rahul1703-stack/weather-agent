import { useCallback, useEffect, useRef, useState } from 'react';
import { evaluateWeatherChangeBriefs } from '../utils/weatherChangeRules';

const AUTO_DISMISS_MS = 14000;

function getLocationKey(location) {
  if (!location || location.latitude == null || location.longitude == null) return 'default';
  return `${Number(location.latitude).toFixed(2)},${Number(location.longitude).toFixed(2)}`;
}

/**
 * useWeatherChangeBriefs — Detects meaningful changes across weather and hazard reads
 * (rain onset, alert severity changes, significant temp shifts, or forecast confidence recovery)
 * and manages a bounded, dismissible queue of concise briefs.
 */
export function useWeatherChangeBriefs({
  location,
  weather,
  hazardData,
  isWeatherLoading,
  isHazardsError,
  units,
  refreshGeneration = 0,
}) {
  const [briefs, setBriefs] = useState([]);
  const [isPaused, setIsPaused] = useState(false);

  const prevSnapshotRef = useRef(null);
  const lastSignatureRef = useRef('');
  const lastRefreshGenRef = useRef(refreshGeneration);
  const dismissedIdsRef = useRef(new Set());

  const locationKey = getLocationKey(location);

  // Clear visible briefs cleanly when switching cities so stale briefs don't carry over
  useEffect(() => {
    setBriefs([]);
  }, [locationKey]);

  useEffect(() => {
    if (isWeatherLoading || !weather?.current) return;

    const weatherStamp = weather?.meta?.cachedAt || weather.current.time || '';
    const tierName = hazardData?.overallTier?.name || '';
    const hazardTotal = hazardData?.counts?.total ?? 0;
    const warningsCount = hazardData?.officialWarnings?.length ?? 0;
    const manualTriggered = refreshGeneration !== lastRefreshGenRef.current;

    const signature = [
      locationKey,
      weatherStamp,
      Math.round(weather.current.temperature_2m ?? 0),
      tierName,
      hazardTotal,
      warningsCount,
      isHazardsError ? 'err' : 'ok',
      refreshGeneration,
      units,
    ].join('|');

    if (signature === lastSignatureRef.current) return;
    lastSignatureRef.current = signature;
    lastRefreshGenRef.current = refreshGeneration;

    const nextSnapshot = {
      locationKey,
      weather,
      hazardData,
      hadHazardError: Boolean(isHazardsError),
    };

    const detected = evaluateWeatherChangeBriefs({
      prevSnapshot: prevSnapshotRef.current,
      nextSnapshot,
      units,
      now: new Date(),
      isManualRefresh: manualTriggered,
    });

    prevSnapshotRef.current = nextSnapshot;

    if (detected.length === 0) return;

    setBriefs((current) => {
      const existingIds = new Set(current.map((b) => b.id));
      const fresh = detected.filter(
        (b) => !dismissedIdsRef.current.has(b.id) && !existingIds.has(b.id)
      );
      if (fresh.length === 0) return current;
      // Keep stack bounded to at most 3 briefs so key weather data stays uncovered
      return [...fresh, ...current].slice(0, 3);
    });
  }, [
    locationKey,
    weather,
    hazardData,
    isWeatherLoading,
    isHazardsError,
    units,
    refreshGeneration,
  ]);

  const dismissBrief = useCallback((id) => {
    dismissedIdsRef.current.add(id);
    setBriefs((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const dismissTopBrief = useCallback(() => {
    setBriefs((prev) => {
      if (prev.length === 0) return prev;
      dismissedIdsRef.current.add(prev[0].id);
      return prev.slice(1);
    });
  }, []);

  // Gentle auto-dismiss for non-critical briefs when pointer/focus is not inspecting the stack
  useEffect(() => {
    if (isPaused || briefs.length === 0) return undefined;
    const oldestNonCritical = [...briefs].reverse().find((b) => b.tone !== 'critical');
    if (!oldestNonCritical) return undefined;

    const timer = window.setTimeout(() => {
      dismissBrief(oldestNonCritical.id);
    }, AUTO_DISMISS_MS);

    return () => window.clearTimeout(timer);
  }, [briefs, isPaused, dismissBrief]);

  return {
    briefs,
    dismissBrief,
    dismissTopBrief,
    setPaused: setIsPaused,
  };
}

