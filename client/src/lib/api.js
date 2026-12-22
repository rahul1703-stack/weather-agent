import { API_BASE_URL } from '../config';

/**
 * Backend API client
 * Public hourly weather can also be retrieved directly for ML recovery.
 */

let bypassCacheUntil = 0;

/**
 * Mark subsequent API requests within a short window as fresh refreshes
 * so the backend bypasses cached responses and pulls live current-time data.
 */
export function requestFreshFetch(windowMs = 3000) {
  bypassCacheUntil = Date.now() + windowMs;
}

async function fetchAPI(endpoint, params = {}, signal) {
  const url = new URL(`${API_BASE_URL}${endpoint}`, window.location.origin);
  Object.entries(params).forEach(([key, value]) => {
    if (value != null) url.searchParams.append(key, value);
  });

  const shouldBypassCache = Date.now() <= bypassCacheUntil;
  if (shouldBypassCache) {
    url.searchParams.set('refresh', '1');
  }

  const response = await fetch(url.toString(), { signal, cache: shouldBypassCache ? 'no-store' : 'default' });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Network error' }));
    throw new Error(error.error || `API error: ${response.status}`);
  }

  return response.json();
}

/**
 * Fetch weather data for a location
 * @param {number} lat
 * @param {number} lon
 * @param {string} units - 'metric' or 'imperial'
 */
export async function fetchWeather(lat, lon, units = 'metric', signal) {
  return fetchAPI('/weather', { lat, lon, units }, signal);
}

/**
 * Search for cities by name
 * @param {string} query - City name to search
 */
export async function searchCities(query) {
  return fetchAPI('/geocoding', { q: query });
}

/**
 * Reverse geocode latitude and longitude to location details
 * @param {number} lat
 * @param {number} lon
 */
export async function reverseGeocode(lat, lon, signal) {
  return fetchAPI('/geocoding/reverse', { lat, lon }, signal);
}

/**
 * Health check
 */
export async function healthCheck() {
  return fetchAPI('/health');
}

/**
 * Fetch hazard data and risk scores for a location
 * @param {number} lat
 * @param {number} lon
 * @param {string} countryCode - ISO country code (e.g. 'IN')
 */
export async function fetchHazards(lat, lon, countryCode = '', signal) {
  return fetchAPI('/hazards', { lat, lon, country_code: countryCode }, signal);
}

/**
 * Fetch Indian city weather forecasting data from IndianAPI
 * @param {string} city - Name of the Indian city (e.g. 'Delhi', 'Mumbai')
 */
export async function fetchIndianWeather(city) {
  return fetchAPI('/indian-weather', { city });
}

/**
 * Fetch list of supported Indian cities & stations from IndianAPI
 */
export async function fetchIndianCities() {
  return fetchAPI('/indian-weather/cities');
}

/**
 * Fetch Marine & Moon Phase telemetry
 */
export async function fetchMarineTelemetry(lat, lon) {
  return fetchAPI('/marine', { lat, lon });
}

/**
 * Fetch AccuWeather Core + Alerts + Indices Telemetry
 * @param {number} lat
 * @param {number} lon
 * @param {string} units - 'metric' or 'imperial'
 * @param {Object} [options] - Optional { include, hours, size }
 */
export async function fetchAccuWeather(lat, lon, units = 'metric', options = {}) {
  const include = Array.isArray(options.include) ? options.include.join(',') : options.include;
  return fetchAPI('/accuweather', {
    lat,
    lon,
    units,
    ...(options.hours ? { hours: options.hours } : {}),
    ...(include ? { include } : {}),
    ...(options.size ? { size: options.size } : {}),
  });
}

export async function fetchAccuWeatherAlerts(lat, lon) {
  return fetchAPI('/accuweather/alerts', { lat, lon });
}

export async function fetchAccuWeatherIndices(lat, lon) {
  return fetchAPI('/accuweather/indices', { lat, lon });
}

export async function fetchAccuWeatherHistorical(lat, lon, units = 'metric') {
  return fetchAPI('/accuweather/historical', { lat, lon, units });
}

export async function fetchAccuWeatherTropical() {
  return fetchAPI('/accuweather/tropical');
}

export async function fetchAccuWeatherImagery(lat, lon, size = '640x480') {
  return fetchAPI('/accuweather/imagery', { lat, lon, size });
}

export async function fetchRainViewerFrames() {
  return fetchAPI('/map/rainviewer');
}

export async function warmMapTiles(lat, lon) {
  return fetchAPI('/map/warm', { lat, lon });
}

export async function fetchCollectorStatus() {
  return fetchAPI('/collector/status');
}

export async function fetchModelMetadata(signal) {
  return fetchAPI('/intelligence/model', {}, signal);
}

export async function fetchIntelligence(lat, lon, countryCode = '', signal) {
  const result = await fetchAPI('/intelligence', { lat, lon, country_code: countryCode }, signal);
  if (result.hybrid?.available || countryCode.toUpperCase() !== 'IN' ||
      !result.hybrid?.reason?.includes('history unavailable')) return result;
  try {
    const params = new URLSearchParams({
      latitude: lat, longitude: lon, timezone: 'Asia/Kolkata', current: 'temperature_2m',
      past_hours: 24, forecast_hours: 26,
      hourly: 'temperature_2m,relative_humidity_2m,pressure_msl,wind_speed_10m,rain,showers,snowfall,apparent_temperature,weather_code,wind_gusts_10m',
    });
    const timeout = AbortSignal.timeout(12000);
    const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const response = await fetch('https://api.open-meteo.com/v1/forecast?' + params, { signal: requestSignal });
    if (!response.ok) return result;
    const weather = await response.json();
    // Open-Meteo can anchor the hourly block one row earlier during the
    // first half of an IST hour. Align by the local timestamp before submission.
    const anchor = weather.hourly.time.indexOf(weather.current.time.slice(0, 13) + ':00');
    if (anchor < 24 || anchor + 24 >= weather.hourly.time.length) return result;
    for (const key of Object.keys(weather.hourly)) {
      weather.hourly[key] = weather.hourly[key].slice(anchor - 24, anchor + 25);
    }
    const recovery = await fetch(API_BASE_URL + '/intelligence/window', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: requestSignal,
      body: JSON.stringify({ lat, lon, country_code: 'IN', weather }),
    });
    if (recovery.ok) {
      const data = await recovery.json();
      if (data.hybrid?.available) return data;
    }
  } catch (err) {
    if (signal?.aborted) throw err;
  }
  return result;
}

export async function fetchCollectorPreview(limit = 12) {
  return fetchAPI('/collector/preview', { limit });
}

export async function triggerCollectorPost(path, body = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`Request failed (${response.status})`);
  }
  return response.json();
}

export async function fetchAssistantStatus(signal) {
  return fetchAPI('/assistant/status', {}, signal);
}

export async function sendAssistantMessage(payload, signal) {
  const response = await fetch(`${API_BASE_URL}/assistant/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: `Request failed (${response.status})` }));
    throw new Error(error.error || `Request failed (${response.status})`);
  }
  return response.json();
}



