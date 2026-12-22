import { useQuery } from '@tanstack/react-query';
import { fetchWeather } from '../lib/api';
import { CACHE_STALE_TIME } from '../config';
import useAppStore from '../stores/appStore';

/**
 * TanStack Query hook for weather data
 * Automatically refetches when location or units change.
 */
export function useWeather() {
  const location = useAppStore((s) => s.location);
  const units = useAppStore((s) => s.units);

  return useQuery({
    queryKey: ['weather', location?.latitude, location?.longitude, units],
    queryFn: ({ signal }) => fetchWeather(location.latitude, location.longitude, units, signal),
    staleTime: CACHE_STALE_TIME,
    refetchInterval: CACHE_STALE_TIME,
    enabled: location?.latitude != null && location?.longitude != null,
    retry: 2,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 10000),
  });
}
