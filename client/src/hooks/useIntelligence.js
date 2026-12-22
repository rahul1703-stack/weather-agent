import { useQuery } from '@tanstack/react-query';
import { fetchIntelligence } from '../lib/api';
import useAppStore from '../stores/appStore';

const INTEL_STALE_MS = 5 * 60 * 1000;

/**
 * Queries `/api/intelligence` directly when `/api/hazards` arrived before ML
 * finished booting or returned fallback inside the India coverage zone.
 */
export function useIntelligence(enabled = false, needsLiveRecovery = false) {
  const location = useAppStore((s) => s.location);
  const lat = location?.latitude;
  const lon = location?.longitude;
  const inIndiaBox =
    location?.country_code?.toUpperCase() === "IN" && lat != null && lon != null && lat >= 6 && lat <= 38 && lon >= 68 && lon <= 98;

  return useQuery({
    queryKey: ['intelligence-hybrid', lat, lon, location?.country_code],
    queryFn: ({ signal }) => fetchIntelligence(lat, lon, location?.country_code || '', signal),
    enabled: Boolean(enabled && lat != null && lon != null),
    staleTime: INTEL_STALE_MS,
    refetchOnMount: 'always',
    refetchInterval: (query) => {
      if (!needsLiveRecovery || !inIndiaBox) return false;
      const available = query.state.data?.hybrid?.available;
      if (available) return false;
      return query.state.dataUpdateCount < 4 ? 2500 : false;
    },
    retry: 1,
  });
}
