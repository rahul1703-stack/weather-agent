/**
 * Fetches current, hourly, and daily weather data from Open-Meteo
 * @param {number} lat - Latitude
 * @param {number} lon - Longitude  
 * @param {string} [units='metric'] - 'metric' or 'imperial'
 * @returns {Promise<Object>} Weather data
 */
export async function getWeather(lat, lon, units = 'metric') {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  
  url.searchParams.append('latitude', lat.toString());
  url.searchParams.append('longitude', lon.toString());
  url.searchParams.append('current', 'temperature_2m,relative_humidity_2m,dew_point_2m,apparent_temperature,precipitation,rain,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,surface_pressure,pressure_msl,cloud_cover,is_day');
  url.searchParams.append('hourly', 'temperature_2m,relative_humidity_2m,dew_point_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_direction_10m,surface_pressure,uv_index,visibility,cloud_cover');
  url.searchParams.append('daily', 'weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,sunrise,sunset,precipitation_sum,precipitation_probability_max,uv_index_max,wind_speed_10m_max,wind_direction_10m_dominant');
  url.searchParams.append('timezone', 'auto');
  url.searchParams.append('forecast_days', '7');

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
