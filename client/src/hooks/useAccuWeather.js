import { useQuery } from '@tanstack/react-query';
import { fetchAccuWeather } from '../lib/api';
import useAppStore from '../stores/appStore';

const ACCU_STALE_TIME = 20 * 60 * 1000; // 20 minutes — protects AccuWeather API quota

/**
 * TanStack Query hook for AccuWeather telemetry (MinuteCast, Alerts, Indices, 15-day, optional Historical/Imagery).
 * Gracefully degrades if AccuWeather key quota is exhausted or unavailable.
 */
export function useAccuWeather(options = {}) {
  const location = useAppStore((s) => s.location);
  const units = useAppStore((s) => s.units);
  const includeKey = Array.isArray(options.include) ? options.include.join(',') : (options.include || '');

  return useQuery({
    queryKey: ['accuweather', location?.latitude, location?.longitude, units, options.hours || 72, includeKey],
    queryFn: () => fetchAccuWeather(location.latitude, location.longitude, units, options),
    staleTime: ACCU_STALE_TIME,
    refetchInterval: ACCU_STALE_TIME,
    enabled: location?.latitude != null && location?.longitude != null && options.enabled !== false,
    retry: 1,
    retryDelay: 3000,
  });
}
