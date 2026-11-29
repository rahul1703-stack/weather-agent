import { useQuery } from '@tanstack/react-query';
import { fetchMarineTelemetry } from '../lib/api';
import useAppStore from '../stores/appStore';

const MARINE_STALE_TIME = 10 * 60 * 1000; // 10 min

/**
 * Hook to fetch Marine & Moon Phase telemetry
 */
export function useMarine() {
  const location = useAppStore((s) => s.location);

  return useQuery({
    queryKey: ['marine', location?.latitude, location?.longitude],
    queryFn: () => fetchMarineTelemetry(location.latitude, location.longitude),
    staleTime: MARINE_STALE_TIME,
    enabled: location?.latitude != null && location?.longitude != null,
    retry: 1,
  });
}
