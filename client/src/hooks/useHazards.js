import { useQuery } from '@tanstack/react-query';
import { fetchHazards } from '../lib/api';
import useAppStore from '../stores/appStore';

const HAZARD_STALE_TIME = 5 * 60 * 1000; // 5 min — hazard data refreshes less often

/**
 * TanStack Query hook for hazard data + risk scores
 * Automatically refetches when location changes.
 */
export function useHazards() {
  const location = useAppStore((s) => s.location);

  return useQuery({
    queryKey: ['hazards', location?.latitude, location?.longitude, location?.country_code],
    queryFn: ({ signal }) =>
      fetchHazards(
        location.latitude,
        location.longitude,
        location.country_code || '',
        signal
      ),
    staleTime: HAZARD_STALE_TIME,
    refetchInterval: HAZARD_STALE_TIME,
    enabled: location?.latitude != null && location?.longitude != null,
    retry: 1,
    retryDelay: 3000,
  });
}
