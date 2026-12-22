import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import { fetchHazards } from '../lib/api';
import {
  buildLocationSnapshot,
  locationCoordKey,
  rankComparisonRows,
} from '../utils/mapIntelligence';

const HAZARD_STALE_TIME = 5 * 60 * 1000;
const MAX_MONITORED_LOCATIONS = 8;

/**
 * Monitor hazards for saved locations using shared `/api/hazards` query keys so
 * active city caches are reused automatically without duplicate upstream fetches.
 */
export function useSavedLocationHazards(
  savedLocations = [],
  { activeLocation = null, activeHazardData = null, enabled = true } = {}
) {
  const uniqueSaved = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const loc of savedLocations) {
      const key = locationCoordKey(loc);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      list.push(loc);
      if (list.length >= MAX_MONITORED_LOCATIONS) break;
    }
    return list;
  }, [savedLocations]);

  const queries = useQueries({
    queries: uniqueSaved.map((loc) => ({
      queryKey: ['hazards', loc.latitude, loc.longitude, loc.country_code || ''],
      queryFn: ({ signal }) =>
        fetchHazards(loc.latitude, loc.longitude, loc.country_code || '', signal),
      staleTime: HAZARD_STALE_TIME,
      refetchInterval: HAZARD_STALE_TIME,
      retry: 1,
      retryDelay: 3000,
      enabled: enabled && loc.latitude != null && loc.longitude != null,
    })),
  });

  const activeKey = locationCoordKey(activeLocation);

  const savedSnapshots = useMemo(
    () =>
      uniqueSaved.map((loc, idx) => {
        const q = queries[idx];
        const key = locationCoordKey(loc);
        const isActive = Boolean(activeKey && key === activeKey);
        const data = q?.data ?? (isActive ? activeHazardData : undefined);
        return buildLocationSnapshot(loc, data, {
          isActive,
          isLoading: Boolean(q?.isLoading && !data),
          isError: Boolean(q?.isError && !data),
        });
      }),
    [uniqueSaved, queries, activeKey, activeHazardData]
  );

  const comparisonRows = useMemo(() => {
    const activeIncluded = activeKey && savedSnapshots.some((s) => s.key === activeKey);
    const list = [...savedSnapshots];
    if (activeKey && activeLocation && !activeIncluded) {
      list.push(
        buildLocationSnapshot(activeLocation, activeHazardData, {
          isActive: true,
          isLoading: !activeHazardData,
        })
      );
    }
    return rankComparisonRows(list);
  }, [savedSnapshots, activeKey, activeLocation, activeHazardData]);

  const isFetchingAny = queries.some((q) => q.isFetching);

  return {
    savedSnapshots,
    comparisonRows,
    isFetchingAny,
  };
}
