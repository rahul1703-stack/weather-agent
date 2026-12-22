/**
 * Fetches current, hourly, and daily weather data from Open-Meteo
 * @param {number} lat - Latitude
 * @param {number} lon - Longitude  
 * @param {string} [units='metric'] - 'metric' or 'imperial'
 * @returns {Promise<Object>} Weather data
 */
import { cache } from '../middleware/cache.js';

const UPSTREAM_WEATHER_TTL_MS = 5 * 60 * 1000;

export async function getWeather(lat, lon, units = 'metric') {
  const key = `upstream:om:weather:${Number(lat).toFixed(3)}:${Number(lon).toFixed(3)}:${units}`;
  return cache.getOrFetch(key, UPSTREAM_WEATHER_TTL_MS, () => fetchWeatherUpstream(lat, lon, units));
}

// Keep the extra history out of the Forecast and collector responses.
export function getHazardWeather(lat, lon) {
  const key = `upstream:om:hazard-weather:${lat.toFixed(3)}:${lon.toFixed(3)}`;
  return cache.getOrFetch(key, UPSTREAM_WEATHER_TTL_MS, () => fetchWeatherUpstream(lat, lon, 'metric', true));
}

async function fetchWeatherUpstream(lat, lon, units = 'metric', withHistory = false) {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  
  url.searchParams.append('latitude', lat.toString());
  url.searchParams.append('longitude', lon.toString());
  url.searchParams.append('current', 'temperature_2m,relative_humidity_2m,dew_point_2m,apparent_temperature,precipitation,rain,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,surface_pressure,pressure_msl,cloud_cover,is_day');
  url.searchParams.append('hourly', 'temperature_2m,relative_humidity_2m,dew_point_2m,precipitation_probability,precipitation,rain,snowfall,apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,surface_pressure,pressure_msl,uv_index,visibility,cloud_cover');
  url.searchParams.append('daily', 'weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,sunrise,sunset,precipitation_sum,precipitation_probability_max,uv_index_max,wind_speed_10m_max,wind_direction_10m_dominant');
  url.searchParams.append('timezone', 'auto');
  url.searchParams.append('forecast_days', '7');

  if (withHistory) {
    url.searchParams.set('hourly', url.searchParams.get('hourly') + ',showers');
    url.searchParams.set('past_hours', '24');
    url.searchParams.set('forecast_hours', '48');
  }

  if (units === 'imperial') {
    url.searchParams.append('temperature_unit', 'fahrenheit');
    url.searchParams.append('wind_speed_unit', 'mph');
    url.searchParams.append('precipitation_unit', 'inch');
  }

  const response = await fetch(url.toString(), {
    headers: { 'User-Agent': 'SkyGuard/1.0' },
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    throw new Error(`Open-Meteo API error: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

/**
 * Fetches air quality data from Open-Meteo
 * @param {number} lat - Latitude
 * @param {number} lon - Longitude
 * @returns {Promise<Object>} Air quality data
 */
export async function getAirQuality(lat, lon) {
  const key = `upstream:om:aqi:${Number(lat).toFixed(3)}:${Number(lon).toFixed(3)}`;
  return cache.getOrFetch(key, UPSTREAM_WEATHER_TTL_MS, () => fetchAirQualityUpstream(lat, lon));
}

async function fetchAirQualityUpstream(lat, lon) {
  const url = new URL('https://air-quality-api.open-meteo.com/v1/air-quality');
  url.searchParams.append('latitude', lat.toString());
  url.searchParams.append('longitude', lon.toString());
  url.searchParams.append('current', 'us_aqi,pm2_5,pm10');
  url.searchParams.append('hourly', 'us_aqi,pm2_5,pm10');
  url.searchParams.append('timezone', 'auto');

  const response = await fetch(url.toString(), {
    headers: { 'User-Agent': 'SkyGuard/1.0' },
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    throw new Error(`Open-Meteo Air Quality API error: ${response.status} ${response.statusText}`);
  }

  return response.json();
}
