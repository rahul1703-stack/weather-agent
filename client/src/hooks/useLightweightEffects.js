import useAppStore from '../stores/appStore';
import { useSyncExternalStore } from 'react';

export const lightweightQuery = '(max-width: 780px), (pointer: coarse)';
const media = typeof window === 'undefined' ? null : window.matchMedia(lightweightQuery);
const snapshot = () => media?.matches ?? false;
const serverSnapshot = () => false;

function subscribe(listener) {
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}

export function useLightweightEffects() {
  const mobile = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const minimal = useAppStore(s => s.preferences.battery || s.preferences.glass === 'minimal');
  return mobile || minimal;
}
