// Coordinates and exposure assumptions come from the SkyGuard pilot plan.
// A pilot is a city-scale demonstration, not a surveyed hazard boundary.
const pilots = [
  ['Kochi', 'coastal', 9.9312, 76.2673, 'Low-lying coastal areas can drain slowly during heavy rain.'],
  ['Shimla', 'mountain', 31.1048, 77.1734, 'Steep slopes and mountain roads can be sensitive to sustained rain and snow.'],
  ['New Delhi', 'urban', 28.6139, 77.209, 'Dense development and paved surfaces can concentrate runoff and retain heat.'],
  ['Jaisalmer', 'arid', 26.9157, 70.9083, 'Dry exposed ground can contribute to blowing dust when winds rise.'],
];

export function regionalProfile(lat, lon, countryCode = '', elevation = null) {
  const rad = Math.PI / 180;
  for (const [name, type, y, x, exposure] of pilots) {
    const a = Math.sin((lat - y) * rad / 2) ** 2 +
      Math.cos(lat * rad) * Math.cos(y * rad) * Math.sin((lon - x) * rad / 2) ** 2;
    if (12742 * Math.asin(Math.sqrt(a)) <= 10) {
      return { name, type, exposure, radiusKm: 10, source: 'SkyGuard pilot profile' };
    }
  }
  if (countryCode.toUpperCase() === 'IN') {
    // Grid elevation is only a highland screening hint, never a slope measurement.
    const highland = Number.isFinite(elevation) && elevation >= 1000;
    return {
      type: highland ? 'india-highland' : 'india',
      name: highland ? 'India highland outlook' : 'India local outlook',
      source: 'Local forecast and conditional exposure rules',
      exposure: highland
        ? 'Forecast elevation is about ' + Math.round(elevation) + ' m. The slope check applies only near steep ground.'
        : 'These checks use weather at the selected coordinates. Waterlogging and dust depend on local ground conditions.',
    };
  }
  return {
    type: 'general', name: 'General forecast',
    exposure: 'General outlook for rainfall, heat, wind and thunderstorms. Local terrain and drainage are outside this assessment.',
  };
}

// Operate on the provider's local clock, independent of the server's time zone.
// Look up timestamps explicitly so missing rows never shift the forecast.
export function normalizeRegionalWeather(weather) {
  const hourly = weather?.hourly;
  const accu = weather?.source === 'accuweather';
  // Keep the provider's local wall time, including for ISO timestamps with offsets.
  const stamp = weather?.current?.time?.slice(0, 16);
  if (!Array.isArray(hourly?.time) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(stamp)) return null;
  const anchor = Date.parse(stamp.slice(0, 13) + ':00Z');
  if (!Number.isFinite(anchor)) return null;
  const indices = new Map(hourly.time.map((t, i) => [t?.slice(0, 16), i]));
  const units = weather.hourly_units ?? {};
  function read(field, index, expected) {
    if (index == null) return null;
    const value = hourly[field]?.[index];
    if (!Number.isFinite(value)) return null;
    const unit = units[field];
    if (!unit || unit === expected) return value;
    if (unit === '°F' && expected === '°C') return (value - 32) * 5 / 9;
    if (unit === 'inch' && expected === 'mm') return value * 25.4;
    if (unit === 'inch' && expected === 'cm') return value * 2.54;
    if (unit === 'mph' && expected === 'km/h') return value * 1.609344;
    return null;
  }
  const hours = Array.from({ length: 48 }, (_, i) => {
    const time = new Date(anchor + (i - 23) * 3600000).toISOString().slice(0, 16);
    const index = indices.get(time);
    const rain = read('rain', index, 'mm');
    const showers = read('showers', index, 'mm');
    const snow = read('snowfall', index, 'cm');
    return {
      time,
      // AccuWeather reports combined liquid rain. Open-Meteo separates showers.
      rain: accu ? rain : (rain != null && showers != null ? rain + showers : null),
      snow: snow == null ? null : snow * 10,
      temperature: read('temperature_2m', index, '°C'),
      apparent: read('apparent_temperature', index, '°C'),
      humidity: read('relative_humidity_2m', index, '%'),
      wind: read('wind_speed_10m', index, 'km/h'),
      gust: read('wind_gusts_10m', index, 'km/h'),
      code: read('weather_code', index, 'wmo code'),
    };
  });
  return { hours, timezone: weather.timezone ?? null, asOf: stamp };
}
