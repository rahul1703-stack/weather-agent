import { getLocationKey, getCurrentConditions, get15DayForecast, get72HourForecast } from './accuWeather.js';

const codes = { 1: 0, 2: 1, 3: 2, 4: 2, 5: 2, 6: 3, 7: 3, 8: 3, 11: 45, 12: 80, 13: 80, 14: 80, 15: 95, 16: 95, 17: 95, 18: 63, 19: 71, 20: 71, 21: 71, 22: 73, 23: 73, 24: 66, 25: 66, 26: 67, 29: 73, 30: 0, 31: 0, 32: 2, 33: 0, 34: 1, 35: 2, 36: 2, 37: 2, 38: 3, 39: 80, 40: 80, 41: 95, 42: 95, 43: 71, 44: 73 };


function columns(rows, fields) {
  return Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, rows.map(row => row[field] ?? null)]));
}

export async function getFallbackForecast(lat, lon, units) {
  const location = await getLocationKey(lat, lon);
  if (!location) throw new Error('AccuWeather location unavailable');
  const metric = units !== 'imperial';
  const [current, daily, hourly] = await Promise.all([
    getCurrentConditions(location.key, metric),
    get15DayForecast(location.key, metric),
    get72HourForecast(location.key, metric),
  ]);
  if (current?.temp == null) throw new Error('AccuWeather current conditions unavailable');
  const hours = hourly || [];
  const days = daily?.daily || [];
  return {
    source: 'accuweather',
    timezone: location.timezone,
    current: {
      temperature_2m: current.temp, apparent_temperature: current.realFeel,
      relative_humidity_2m: current.humidity, dew_point_2m: current.dewPoint,
      pressure_msl: current.pressure, wind_speed_10m: current.windSpeed,
      wind_direction_10m: current.windDirection, wind_gusts_10m: current.windGust,
      cloud_cover: current.cloudCover, precipitation: current.precip1h,
      weather_code: codes[current.weatherIcon] ?? null, is_day: current.isDayTime,
      time: current.updatedAt,
    },
    hourly: {
      ...columns(hours, { time: 'dateTime', temperature_2m: 'temp', relative_humidity_2m: 'relativeHumidity', precipitation_probability: 'precipProb', wind_speed_10m: 'windSpeed', wind_direction_10m: 'windDirection', uv_index: 'uvIndex', cloud_cover: 'cloudCover' }),
      ...columns(hours, { apparent_temperature: 'realFeel', wind_gusts_10m: 'windGust' }),
      ...(metric ? columns(hours, { precipitation: 'precipitation', rain: 'rain', snowfall: 'snow' }) : {}),
      weather_code: hours.map(h => codes[h.weatherIcon] ?? null),
    },
    daily: {
      ...columns(days, { time: 'date', temperature_2m_max: 'tempMax', temperature_2m_min: 'tempMin', apparent_temperature_max: 'realFeelMax', apparent_temperature_min: 'realFeelMin', precipitation_probability_max: 'rainProb', uv_index_max: 'uvIndex' }),
      weather_code: days.map(d => codes[d.weatherIcon] ?? null),
      sunrise: days.map(d => d.sun?.rise ?? null), sunset: days.map(d => d.sun?.set ?? null),
    },
  };
}
