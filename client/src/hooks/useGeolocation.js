import { useCallback, useEffect, useRef } from 'react';
import useAppStore from '../stores/appStore';
import { reverseGeocode } from '../lib/api';

export function useGeolocation() {
  const setLocation = useAppStore((s) => s.setLocation);
  const gpsRequest = useRef(null);
  const handleLocateGPS = useCallback(() => {
    if (!navigator.geolocation) return;
    gpsRequest.current?.abort();
    const controller = new AbortController();
    gpsRequest.current = controller;
    const { signal } = controller;
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      if (signal.aborted) return;
      try {
        const result = await reverseGeocode(coords.latitude, coords.longitude, signal);
        if (!signal.aborted && result?.name && result.name !== 'Current Location') {
          setLocation(result);
        }
      } catch (error) {
        if (!signal.aborted) console.error('Failed to resolve GPS location:', error);
      }
    }, undefined, { timeout: 10000, maximumAge: 300000 });
  }, [setLocation]);

  useEffect(() => {
    // A manual search or saved place takes precedence over a pending GPS fix.
    const unsubscribe = useAppStore.subscribe((state, previous) => {
      if (state.location !== previous.location || (previous.preferences.gps && !state.preferences.gps)) gpsRequest.current?.abort();
    });
    if (useAppStore.getState().preferences.gps) handleLocateGPS();
    return () => {
      unsubscribe();
      gpsRequest.current?.abort();
    };
  }, [handleLocateGPS]);

  return handleLocateGPS;
}
