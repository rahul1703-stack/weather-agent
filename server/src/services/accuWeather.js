import { config } from '../config.js';
import { logger } from '../utils/logger.js';

const BASE_URL = 'https://dataservice.accuweather.com';
const MAX_ACCU_CACHE = 200;
const VALID_IMAGERY_SIZES = new Set(['480x480', '640x480', '1024x1024']);
const KEY_INDEX_IDS = new Set([
  -15, // UV Index
  -10, // Air Quality Index
  -3,  // Flight Delays
  1,   // Running Forecast
  12,  // Stargazing Forecast
  17,  // Mosquito Activity Forecast
  18,  // Dust & Dander Forecast
  23,  // Asthma Forecast
  27,  // Migraine Headache Forecast
  29,  // Outdoor Activity Forecast
  40,  // Driving Travel Index
  43,  // Dog Walking Comfort Forecast
]);

// In-memory cache to strictly preserve AccuWeather API rate limits & quotas
const cache = new Map();

function getCached(key) {
  const item = cache.get(key);
  if (!item) return null;
  if (Date.now() > item.expiresAt) {
    cache.delete(key);
    return null;
  }
  return item.data;
}

function setCached(key, data, ttlMs = 1800000) {
  if (cache.has(key)) {
    cache.delete(key);
  } else if (cache.size >= MAX_ACCU_CACHE) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

setInterval(() => {
  const now = Date.now();
  for (const [key, item] of cache.entries()) {
    if (now > item.expiresAt) cache.delete(key);
  }
}, 10 * 60 * 1000).unref();

/**
 * Shared AccuWeather JSON fetch helper with timeout and structured error logging.
 */
async function fetchAccuJson(path, params = {}, timeoutMs = 8000, label = path) {
  const apiKey = config.apiKeys.accuWeather;
  if (!apiKey) return null;

  const url = new URL(`${BASE_URL}${path}`);
  url.searchParams.set('apikey', apiKey);
  for (const [k, v] of Object.entries(params)) {
    if (v != null) url.searchParams.set(k, String(v));
  }

  try {
    const res = await fetch(url.toString(), {
      headers: {
        'User-Agent': 'SkyGuard/1.0',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      logger.warn(`AccuWeather ${label} failed (${res.status}): ${errText.slice(0, 200)}`);
      return null;
    }

    return await res.json();
  } catch (err) {
    logger.warn(`AccuWeather ${label} exception:`, err.message);
    return null;
  }
}

/**
 * Cache-aside wrapper supporting force-refresh bypass.
 */
async function cachedFetch({ cacheKey, ttlMs, bypassCache = false, path, params, timeoutMs, label, transform }) {
  if (!config.apiKeys.accuWeather) return null;

  if (!bypassCache) {
    const cached = getCached(cacheKey);
    if (cached !== null) return cached;
  }

  const raw = await fetchAccuJson(path, params, timeoutMs, label);
  if (raw == null) return null;

  const transformed = transform ? transform(raw) : raw;
  if (transformed == null) return null;

  setCached(cacheKey, transformed, ttlMs);
  return transformed;
}

function findAirPollen(list, name) {
  if (!Array.isArray(list)) return null;
  const item = list.find((p) => p.Name === name);
  if (!item) return null;
  return {
    value: item.Value ?? null,
    category: item.Category || null,
    categoryValue: item.CategoryValue ?? null,
    type: item.Type || null,
  };
}

function mapObservation(item, metric = true) {
  if (!item) return null;
  const unitKey = metric ? 'Metric' : 'Imperial';
  const temp = item.Temperature?.[unitKey]?.Value ?? null;
  const realFeel = item.RealFeelTemperature?.[unitKey]?.Value ?? null;
  const realFeelShade = item.RealFeelTemperatureShade?.[unitKey]?.Value ?? null;
  const dewPoint = item.DewPoint?.[unitKey]?.Value ?? null;
  const wetBulbTemp = item.WetBulbTemperature?.[unitKey]?.Value ?? null;
  const windSpeed = item.Wind?.Speed?.[unitKey]?.Value ?? null;
  const windGust = item.WindGust?.Speed?.[unitKey]?.Value ?? null;
  const pressure = item.Pressure?.[unitKey]?.Value ?? null;
  const visibility = item.Visibility?.[unitKey]?.Value ?? null;
  const ceiling = item.Ceiling?.[unitKey]?.Value ?? null;
  const precip1h = item.PrecipitationSummary?.PastHour?.[unitKey]?.Value ?? null;
  const precip24h = item.PrecipitationSummary?.Past24Hours?.[unitKey]?.Value ?? null;

  return {
    weatherText: item.WeatherText || null,
    weatherIcon: item.WeatherIcon ?? null,
    hasPrecip: Boolean(item.HasPrecipitation),
    precipType: item.PrecipitationType || null,
    isDayTime: item.IsDayTime ?? null,
    unit: metric ? 'metric' : 'imperial',
    temp,
    realFeel,
    realFeelShade,
    dewPoint,
    wetBulbTemp,
    humidity: item.RelativeHumidity ?? null,
    uvIndex: item.UVIndex ?? null,
    uvText: item.UVIndexText || null,
    pressure,
    pressureTendency: item.PressureTendency?.LocalizedText || null,
    windSpeed,
    windGust,
    windDirection: item.Wind?.Direction?.Degrees ?? null,
    windCompass: item.Wind?.Direction?.English || null,
    visibility,
    ceiling,
    cloudCover: item.CloudCover ?? null,
    precip1h,
    precip24h,
    temp24hMax: item.TemperatureSummary?.Past24HourRange?.Maximum?.[unitKey]?.Value ?? null,
    temp24hMin: item.TemperatureSummary?.Past24HourRange?.Minimum?.[unitKey]?.Value ?? null,
    // Keep legacy metric aliases for backwards compatibility
    tempC: item.Temperature?.Metric?.Value ?? null,
    realFeelC: item.RealFeelTemperature?.Metric?.Value ?? null,
    pressureMb: item.Pressure?.Metric?.Value ?? null,
    windSpeedKmh: item.Wind?.Speed?.Metric?.Value ?? null,
    visibilityKm: item.Visibility?.Metric?.Value ?? null,
    updatedAt: item.LocalObservationDateTime || null,
  };
}

/**
 * Resolve Lat/Lon coordinates into an AccuWeather Location Key (cached 24h)
 */
export async function getLocationKey(lat, lon, options = {}) {
  const cacheKey = `accu_loc_${lat.toFixed(2)}_${lon.toFixed(2)}`;
  return cachedFetch({
    cacheKey,
    ttlMs: 24 * 60 * 60 * 1000,
    bypassCache: options.bypassCache,
    path: '/locations/v1/cities/geoposition/search',
    params: { q: `${lat},${lon}` },
    timeoutMs: 6000,
    label: 'geoposition lookup',
    transform: (data) => {
      if (!data?.Key) return null;
      return {
        key: data.Key,
        timezone: data.TimeZone?.Name ?? null,
        localizedName: data.LocalizedName,
        englishName: data.EnglishName,
        country: data.Country?.LocalizedName,
        countryId: data.Country?.ID,
        administrativeArea: data.AdministrativeArea?.LocalizedName,
      };
    },
  });
}

/**
 * Get 0-120 minute hyper-local precipitation nowcasting (MinuteCast)
 */
export async function getMinuteCast(lat, lon, options = {}) {
  const cacheKey = `accu_minutecast_${lat.toFixed(2)}_${lon.toFixed(2)}`;
  return cachedFetch({
    cacheKey,
    ttlMs: 10 * 60 * 1000,
    bypassCache: options.bypassCache,
    path: '/forecasts/v1/minute',
    params: { q: `${lat},${lon}` },
    timeoutMs: 6000,
    label: 'MinuteCast',
    transform: (data) => ({
      summary: data.Summary?.Phrase || 'No precipitation expected',
      typeId: data.Summary?.TypeId ?? 0,
      intervals: data.Summaries || [],
      updatedAt: new Date().toISOString(),
    }),
  });
}

/**
 * Get Current detailed conditions & RealFeel
 */
export async function getCurrentConditions(locationKey, metric = true, options = {}) {
  if (!locationKey) return null;
  const cacheKey = `accu_curr_${locationKey}_${metric}`;
  return cachedFetch({
    cacheKey,
    ttlMs: 20 * 60 * 1000,
    bypassCache: options.bypassCache,
    path: `/currentconditions/v1/${encodeURIComponent(locationKey)}`,
    params: { details: 'true' },
    timeoutMs: 6000,
    label: 'current conditions',
    transform: (data) => mapObservation(data?.[0], metric),
  });
}

/**
 * Get 15-day daily forecast with RealFeel, Shade, UV, Sun/Moon, and Pollen
 */
export async function get15DayForecast(locationKey, metric = true, options = {}) {
  if (!locationKey) return null;
  const cacheKey = `accu_15day_${locationKey}_${metric}`;
  return cachedFetch({
    cacheKey,
    ttlMs: 60 * 60 * 1000,
    bypassCache: options.bypassCache,
    path: `/forecasts/v1/daily/15day/${encodeURIComponent(locationKey)}`,
    params: { details: 'true', metric: metric ? 'true' : 'false' },
    timeoutMs: 8000,
    label: '15-day forecast',
    transform: (data) => ({
      headline: data.Headline?.Text || '',
      daily: (data.DailyForecasts || []).map((day) => {
        const uv = findAirPollen(day.AirAndPollen, 'UVIndex');
        const airQuality = findAirPollen(day.AirAndPollen, 'AirQuality');
        return {
          date: day.Date,
          weatherIcon: day.Day?.Icon ?? null,
          tempMax: day.Temperature?.Maximum?.Value ?? null,
          tempMin: day.Temperature?.Minimum?.Value ?? null,
          realFeelMax: day.RealFeelTemperature?.Maximum?.Value ?? null,
          realFeelMin: day.RealFeelTemperature?.Minimum?.Value ?? null,
          realFeelShadeMax: day.RealFeelTemperatureShade?.Maximum?.Value ?? null,
          realFeelShadeMin: day.RealFeelTemperatureShade?.Minimum?.Value ?? null,
          dayCondition: day.Day?.IconPhrase || null,
          nightCondition: day.Night?.IconPhrase || null,
          rainProb: day.Day?.RainProbability ?? 0,
          thunderProb: day.Day?.ThunderstormProbability ?? 0,
          snowProb: day.Day?.SnowProbability ?? 0,
          hoursOfRain: day.Day?.HoursOfRain ?? 0,
          hoursOfSun: day.HoursOfSun ?? null,
          solarIrradiance: day.Day?.SolarIrradiance?.Value ?? null,
          uvIndex: uv?.value ?? null,
          airQualityCategory: airQuality?.category || null,
          pollen: {
            tree: findAirPollen(day.AirAndPollen, 'Tree'),
            grass: findAirPollen(day.AirAndPollen, 'Grass'),
            ragweed: findAirPollen(day.AirAndPollen, 'Ragweed'),
            mold: findAirPollen(day.AirAndPollen, 'Mold'),
          },
          sun: day.Sun ? { rise: day.Sun.Rise, set: day.Sun.Set } : null,
          moon: day.Moon ? { rise: day.Moon.Rise, set: day.Moon.Set, phase: day.Moon.Phase, age: day.Moon.Age } : null,
        };
      }),
      updatedAt: new Date().toISOString(),
    }),
  });
}

/**
 * Get 72-hour or 120-hour hourly forecast
 */
export async function get72HourForecast(locationKey, metric = true, options = {}) {
  if (!locationKey) return null;
  const hours = options.hours === 120 ? 120 : 72;
  const cacheKey = `accu_${hours}hr_${locationKey}_${metric}`;
  return cachedFetch({
    cacheKey,
    ttlMs: 45 * 60 * 1000,
    bypassCache: options.bypassCache,
    path: `/forecasts/v1/hourly/${hours}hour/${encodeURIComponent(locationKey)}`,
    params: { details: 'true', metric: metric ? 'true' : 'false' },
    timeoutMs: 8000,
    label: `${hours}hr forecast`,
    transform: (data) =>
      (Array.isArray(data) ? data : []).map((hour) => ({
        dateTime: hour.DateTime,
        weatherIcon: hour.WeatherIcon ?? null,
        temp: hour.Temperature?.Value ?? null,
        // Use measured depths only. Precipitation probability is a separate quantity.
        precipitation: hour.TotalLiquid?.Unit === 'mm' ? hour.TotalLiquid.Value : null,
        rain: hour.Rain?.Unit === 'mm' ? hour.Rain.Value : null,
        snow: hour.Snow?.Unit === 'cm' ? hour.Snow.Value : null,
        realFeel: hour.RealFeelTemperature?.Value ?? null,
        realFeelShade: hour.RealFeelTemperatureShade?.Value ?? null,
        phrase: hour.IconPhrase || null,
        precipProb: hour.PrecipitationProbability ?? 0,
        rainProb: hour.RainProbability ?? 0,
        thunderProb: hour.ThunderstormProbability ?? 0,
        uvIndex: hour.UVIndex ?? null,
        windSpeed: hour.Wind?.Speed?.Value ?? null,
        windGust: hour.WindGust?.Speed?.Value ?? null,
        windDirection: hour.Wind?.Direction?.Degrees ?? null,
        relativeHumidity: hour.RelativeHumidity ?? null,
        cloudCover: hour.CloudCover ?? null,
      })),
  });
}

/**
 * Get official government severe weather alerts for a location
 */
export async function getAlerts(locationKey, options = {}) {
  if (!locationKey) return null;
  const cacheKey = `accu_alerts_${locationKey}`;
  return cachedFetch({
    cacheKey,
    ttlMs: 15 * 60 * 1000,
    bypassCache: options.bypassCache,
    path: `/alerts/v1/${encodeURIComponent(locationKey)}`,
    params: { details: 'true' },
    timeoutMs: 6000,
    label: 'alerts',
    transform: (data) =>
      (Array.isArray(data) ? data : []).map((a) => ({
        id: a.AlertID,
        description: a.Description?.Localized || a.Description?.English || '',
        category: a.Category || 'Weather Alert',
        priority: a.Priority ?? null,
        type: a.Type || null,
        level: a.Level || null,
        source: a.Source || 'AccuWeather Alerts',
        areas: (a.Area || []).map((area) => ({
          name: area.Name,
          summary: area.Summary || '',
          startTime: area.StartTime || null,
          endTime: area.EndTime || null,
        })),
        link: a.Link || a.MobileLink || null,
      })),
  });
}

/**
 * Get 1-day lifestyle & health indices (UV, Respiratory, Outdoor, Driving, etc.)
 */
export async function getDailyIndices(locationKey, options = {}) {
  if (!locationKey) return null;
  const cacheKey = `accu_indices_${locationKey}`;
  return cachedFetch({
    cacheKey,
    ttlMs: 60 * 60 * 1000,
    bypassCache: options.bypassCache,
    path: `/indices/v1/daily/1day/${encodeURIComponent(locationKey)}`,
    params: { details: 'true' },
    timeoutMs: 8000,
    label: 'daily indices',
    transform: (data) => {
      const all = (Array.isArray(data) ? data : []).map((idx) => ({
        id: idx.ID,
        name: idx.Name,
        value: idx.Value ?? null,
        category: idx.Category || null,
        categoryValue: idx.CategoryValue ?? null,
        text: idx.Text || null,
        ascending: idx.Ascending ?? null,
      }));
      return {
        highlights: all.filter((idx) => KEY_INDEX_IDS.has(idx.id)),
        all,
        updatedAt: new Date().toISOString(),
      };
    },
  });
}

/**
 * Get past 24 hours of observed weather conditions
 */
export async function getHistorical24Hr(locationKey, metric = true, options = {}) {
  if (!locationKey) return null;
  const cacheKey = `accu_hist24_${locationKey}_${metric}`;
  return cachedFetch({
    cacheKey,
    ttlMs: 60 * 60 * 1000,
    bypassCache: options.bypassCache,
    path: `/currentconditions/v1/${encodeURIComponent(locationKey)}/historical/24`,
    params: { details: 'true' },
    timeoutMs: 8000,
    label: '24h historical conditions',
    transform: (data) => (Array.isArray(data) ? data.map((item) => mapObservation(item, metric)) : []),
  });
}

/**
 * Get active global tropical cyclones / storms (shared global cache)
 */
export async function getActiveTropicalStorms(options = {}) {
  return cachedFetch({
    cacheKey: 'accu_tropical_active',
    ttlMs: 30 * 60 * 1000,
    bypassCache: options.bypassCache,
    path: '/tropical/v1/gov/storms/active',
    timeoutMs: 8000,
    label: 'active tropical storms',
    transform: (data) =>
      (Array.isArray(data) ? data : []).map((s) => ({
        id: s.ID || s.Key,
        name: s.Name,
        basin: s.BasinID,
        year: s.Year,
        isActive: s.IsActive ?? true,
        isSubtropical: s.IsSubtropical ?? false,
        category: s.Category || null,
      })),
  });
}

/**
 * Get radar & satellite image frames for animated loops
 */
export async function getRadarSatImagery(locationKey, size = '640x480', options = {}) {
  if (!locationKey) return null;
  const safeSize = VALID_IMAGERY_SIZES.has(size) ? size : '640x480';
  const cacheKey = `accu_imagery_${locationKey}_${safeSize}`;
  return cachedFetch({
    cacheKey,
    ttlMs: 15 * 60 * 1000,
    bypassCache: options.bypassCache,
    path: `/imagery/v1/maps/radsat/${safeSize}/${encodeURIComponent(locationKey)}`,
    timeoutMs: 8000,
    label: 'radar/satellite imagery',
    transform: (data) => ({
      link: data.Link || data.MobileLink || null,
      radar: data.Radar
        ? { size: data.Radar.Size, images: data.Radar.Images || [] }
        : null,
      satellite: data.Satellite
        ? { size: data.Satellite.Size, images: data.Satellite.Images || [] }
        : null,
      updatedAt: new Date().toISOString(),
    }),
  });
}

/**
 * Aggregate AccuWeather Telemetry for client/ML pipelines.
 * Core fetches: MinuteCast, Current Conditions, 15-Day Forecast, 72h/120h Forecast, Alerts, Daily Indices.
 * Optional via `include` Set/array: 'historical', 'tropical', 'imagery'.
 */
export async function getAccuWeatherTelemetry(lat, lon, units = 'metric', options = {}) {
  if (!config.apiKeys.accuWeather) {
    return { available: false, reason: 'AccuWeather API key not configured' };
  }

  try {
    const loc = await getLocationKey(lat, lon, options);
    if (!loc) {
      return { available: false, reason: 'Unable to resolve AccuWeather location key' };
    }

    const isMetric = units !== 'imperial';
    const includeSet = new Set(Array.isArray(options.include) ? options.include : []);
    const includeAll = includeSet.has('all');

    const [
      minuteCast,
      currentConditions,
      forecast15Day,
      forecast72Hr,
      alerts,
      indices,
      historical24Hr,
      tropicalStorms,
      imagery,
    ] = await Promise.all([
      getMinuteCast(lat, lon, options),
      getCurrentConditions(loc.key, isMetric, options),
      get15DayForecast(loc.key, isMetric, options),
      get72HourForecast(loc.key, isMetric, options),
      getAlerts(loc.key, options),
      getDailyIndices(loc.key, options),
      includeAll || includeSet.has('historical') ? getHistorical24Hr(loc.key, isMetric, options) : Promise.resolve(undefined),
      includeAll || includeSet.has('tropical') ? getActiveTropicalStorms(options) : Promise.resolve(undefined),
      includeAll || includeSet.has('imagery') ? getRadarSatImagery(loc.key, options.imagerySize, options) : Promise.resolve(undefined),
    ]);

    const coreResults = [minuteCast, currentConditions, forecast15Day, forecast72Hr];
    const hasCoreData = coreResults.some((item) => item !== null);

    if (!hasCoreData) {
      return {
        available: false,
        location: loc,
        reason: 'All AccuWeather telemetry requests failed or quota exceeded',
      };
    }

    const partial = coreResults.some((item) => item === null) || alerts === null || indices === null;

    return {
      available: true,
      partial,
      location: loc,
      minuteCast,
      current: currentConditions,
      forecast15Day,
      forecast72Hr,
      alerts,
      indices,
      ...(historical24Hr !== undefined ? { historical24Hr } : {}),
      ...(tropicalStorms !== undefined ? { tropicalStorms } : {}),
      ...(imagery !== undefined ? { imagery } : {}),
      source: 'AccuWeather Core + Alerts + Indices',
    };
  } catch (err) {
    logger.error('Error fetching aggregated AccuWeather telemetry:', err.message);
    return { available: false, error: err.message };
  }
}
