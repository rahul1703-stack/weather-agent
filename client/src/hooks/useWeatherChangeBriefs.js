import useAppStore from '../stores/appStore';
import { useSavedLocationHazards } from './useSavedLocationHazards';
import { resolveEstimatedTier } from '../utils/mapIntelligence';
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
  const prefs = useAppStore(s => s.preferences);
  const saved = useAppStore(s => s.savedLocations);
  const currentRank = resolveEstimatedTier(hazardData).rank;
  const monitor = prefs.alerts && prefs.severe && prefs.savedAlerts;
  const { savedSnapshots } = useSavedLocationHazards(monitor ? saved : [], { activeLocation: location });
  const lastRanks = useRef(new Map());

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
      currentRank,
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

    const last = prevSnapshotRef.current;
    const previousRank = last?.locationKey === locationKey ? resolveEstimatedTier(last.hazardData).rank : 0;
    if (currentRank >= Number(prefs.minimum) && currentRank > previousRank &&
        !detected.some(b => b.kind === 'alert-change')) {
      detected.unshift({
        id: 'risk-' + locationKey + '-' + currentRank + '-' + weatherStamp,
        kind: 'alert-change', category: 'Estimated risk',
        tone: currentRank === 4 ? 'critical' : 'warning',
        headline: location.name + ' - ' + resolveEstimatedTier(hazardData).label,
        actionLabel: 'View intelligence', actionType: 'focus-section',
      });
    }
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
    currentRank,
    location?.name,
    prefs.minimum,
    weather,
    hazardData,
    isWeatherLoading,
    isHazardsError,
    units,
    refreshGeneration,
  ]);

  useEffect(() => {
    const next = new Map();
    const additions = [];
    for (const item of savedSnapshots) {
      if (item.isActive || !item.fetched) continue;
      const previous = lastRanks.current.get(item.key) || 0;
      next.set(item.key, item.tierRank);
      if (item.tierRank < Number(prefs.minimum) || previous >= item.tierRank) continue;
      additions.push({
        id: 'saved-' + item.key + '-' + item.tierRank,
        kind: 'saved-risk', category: 'Saved location', rank: item.tierRank,
        headline: item.name + ' - ' + item.tierLabel, detail: item.dominantHazard,
        tone: item.tierRank === 4 ? 'critical' : 'warning',
        actionType: 'saved-risk', actionPayload: item.location, actionLabel: 'View intelligence',
      });
    }
    lastRanks.current = next;
    if (additions.length) setBriefs(current => [...additions, ...current.filter(b =>
      !additions.some(a => a.id === b.id))].slice(0, 3));
  }, [savedSnapshots, prefs.minimum]);

  const visible = briefs.filter(b => {
    if (!prefs.alerts) return false;
    if (b.kind === 'saved-risk') return monitor && savedSnapshots.some(item =>
      !item.isActive && item.location === b.actionPayload && item.tierRank === b.rank && b.rank >= Number(prefs.minimum));
    if (b.kind !== 'alert-change') return true;
    return prefs.severe && (hazardData?.officialWarnings?.length > 0 ||
      currentRank >= Number(prefs.minimum));
  });

  const dismissBrief = useCallback((id) => {
    dismissedIdsRef.current.add(id);
    setBriefs((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const topId = visible[0]?.id;
  const dismissTopBrief = useCallback(() => {
    if (topId) dismissBrief(topId);
  }, [topId, dismissBrief]);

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
    briefs: visible,
    dismissBrief,
    dismissTopBrief,
    setPaused: setIsPaused,
  };
}

