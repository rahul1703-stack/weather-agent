/**
 * SkyGuard Configuration
 * App name is stored here as a single constant — swap it once when you pick a final name.
 */

export const APP_NAME = 'SkyGuard';
export const APP_VERSION = '1.0.0';
export const APP_TAGLINE = 'Weather and hazards';

// In development, Vite proxy handles /api/* routes to the backend.
// In production, set VITE_API_URL to the backend origin (with or without /api).
const rawApiUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
export const API_BASE_URL = rawApiUrl
  ? (rawApiUrl.endsWith('/api') ? rawApiUrl : `${rawApiUrl}/api`)
  : '/api';

export const DEFAULTS = {
  units: 'metric',
  location: {
    name: 'New Delhi',
    latitude: 28.6139,
    longitude: 77.209,
    country: 'India',
    country_code: 'IN',
  },
};

export const CACHE_STALE_TIME = 10 * 60 * 1000; // 10 minutes
export const GEOCODING_DEBOUNCE_MS = 350;
