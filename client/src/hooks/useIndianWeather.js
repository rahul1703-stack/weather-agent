import { useQuery } from '@tanstack/react-query';
import { fetchIndianWeather } from '../lib/api';
import useAppStore from '../stores/appStore';

const STALE_TIME = 10 * 60 * 1000; // 10 minutes

/**
 * TanStack Query hook for IndianAPI weather forecasting.
 * Only triggers if selected location is in India (country_code === 'IN' or country === 'India').
 */
export function useIndianWeather() {
  const location = useAppStore((s) => s.location);

  const isIndia =
    location?.country_code === 'IN' ||
    location?.country?.toLowerCase() === 'india' ||
    !location?.country;

  const cityName = location?.name || 'Delhi';

  return useQuery({
    queryKey: ['indian-weather', cityName],
    queryFn: () => fetchIndianWeather(cityName),
    staleTime: STALE_TIME,
    refetchInterval: STALE_TIME,
    enabled: isIndia && !!cityName,
    retry: 1,
    retryDelay: 3000,
  });
}
