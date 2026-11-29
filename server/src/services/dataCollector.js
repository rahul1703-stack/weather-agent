import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { getWeather, getAirQuality } from './openMeteo.js';
import { fetchMarineTelemetry } from './marineService.js';
import { logger } from '../utils/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../data');
const DB_PATH = path.join(DATA_DIR, 'weather_ml.db');

const FORECAST_LEAD_HOURS = [1, 2, 3, 4, 5, 6, 12, 24];
const DEFAULT_INTERVAL_MS = Number(process.env.ML_COLLECT_INTERVAL_MS) || 30 * 60 * 1000; // 30m

const SEED_LOCATIONS = [
  { name: 'Coimbatore', latitude: 11.0168, longitude: 76.9558, country_code: 'IN' },
  { name: 'Chennai', latitude: 13.0827, longitude: 80.2707, country_code: 'IN' },
  { name: 'Bengaluru', latitude: 12.9716, longitude: 77.5946, country_code: 'IN' },
  { name: 'Mumbai', latitude: 19.0760, longitude: 72.8777, country_code: 'IN' },
  { name: 'New Delhi', latitude: 28.6139, longitude: 77.2090, country_code: 'IN' },
  { name: 'Kolkata', latitude: 22.5726, longitude: 88.3639, country_code: 'IN' },
  { name: 'Hyderabad', latitude: 17.3850, longitude: 78.4867, country_code: 'IN' },
  { name: 'London', latitude: 51.5074, longitude: -0.1278, country_code: 'GB' },
  { name: 'New York', latitude: 40.7128, longitude: -74.0060, country_code: 'US' },
  { name: 'Tokyo', latitude: 35.6762, longitude: 139.6503, country_code: 'JP' },
  { name: 'Singapore', latitude: 1.3521, longitude: 103.8198, country_code: 'SG' },
];

let dbInstance = null;
let collectTimer = null;
let activeCollectPromise = null;
let lastRunSummary = null;

export function closeCollectorDatabase() {
  if (!dbInstance) return;
  dbInstance.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  dbInstance.close();
  dbInstance = null;
}

function getDb() {
  if (dbInstance) return dbInstance;

  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(DB_PATH);

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS locations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      country_code TEXT DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(latitude, longitude)
    );

    CREATE TABLE IF NOT EXISTS observations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
      observed_at TEXT NOT NULL,
      observed_epoch INTEGER NOT NULL,
      temp_c REAL,
      apparent_temp_c REAL,
      humidity_pct REAL,
      dew_point_c REAL,
      precip_mm REAL,
      rain_mm REAL,
      weather_code INTEGER,
      cloud_cover_pct REAL,
      wind_speed_kmh REAL,
      wind_dir_deg REAL,
      wind_gusts_kmh REAL,
      pressure_msl_hpa REAL,
      surface_pressure_hpa REAL,
      pressure_tendency_3h REAL,
      is_day INTEGER,
      us_aqi REAL,
      pm2_5 REAL,
      pm10 REAL,
      wave_height_m REAL,
      wave_period_s REAL,
      wave_dir_deg REAL,
      sea_surface_temp_c REAL,
      swell_height_m REAL,
      rainviewer_frame_path TEXT,
      rainviewer_frame_time INTEGER,
      UNIQUE(location_id, observed_epoch)
    );

    CREATE INDEX IF NOT EXISTS idx_obs_loc_epoch
      ON observations(location_id, observed_epoch);

    CREATE TABLE IF NOT EXISTS forecast_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
      issued_at TEXT NOT NULL,
      issued_epoch INTEGER NOT NULL,
      target_at TEXT NOT NULL,
      target_epoch INTEGER NOT NULL,
      lead_hours INTEGER NOT NULL,
      issue_temp_c REAL,
      issue_humidity_pct REAL,
      issue_dew_point_c REAL,
      issue_pressure_hpa REAL,
      issue_dp_3h REAL,
      issue_wind_speed_kmh REAL,
      issue_wind_dir_deg REAL,
      issue_cloud_pct REAL,
      issue_precip_mm REAL,
      issue_aqi REAL,
      issue_pm2_5 REAL,
      fc_temp_c REAL,
      fc_humidity_pct REAL,
      fc_dew_point_c REAL,
      fc_precip_mm REAL,
      fc_precip_prob_pct REAL,
      fc_weather_code INTEGER,
      fc_wind_speed_kmh REAL,
      fc_wind_dir_deg REAL,
      fc_surface_pressure_hpa REAL,
      fc_uv_index REAL,
      fc_visibility_m REAL,
      fc_cloud_cover_pct REAL,
      UNIQUE(location_id, issued_epoch, lead_hours)
    );

    CREATE INDEX IF NOT EXISTS idx_fc_target
      ON forecast_snapshots(location_id, target_epoch, lead_hours);
  `);

  const insertLoc = db.prepare(`
    INSERT OR IGNORE INTO locations (name, latitude, longitude, country_code)
    VALUES (?, ?, ?, ?)
  `);
  for (const loc of SEED_LOCATIONS) {
    insertLoc.run(loc.name, loc.latitude, loc.longitude, loc.country_code);
  }

  dbInstance = db;
  return db;
}

function localTimeToUtcEpoch(localIso, utcOffsetSeconds = 0) {
  if (!localIso) return null;
  const normalized = localIso.length === 16 ? `${localIso}:00Z` : `${localIso}Z`;
  const parsed = Date.parse(normalized);
  if (Number.isNaN(parsed)) return null;
  return Math.round((parsed - utcOffsetSeconds * 1000) / 1000);
}

async function fetchLatestRainViewerFrame() {
  try {
    const resp = await fetch('https://api.rainviewer.com/public/weather-maps.json', {
      headers: { 'User-Agent': 'SkyGuard/1.0' },
      signal: AbortSignal.timeout(6000),
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    const past = data?.radar?.past;
    if (!Array.isArray(past) || past.length === 0) return null;
    return past[past.length - 1];
  } catch {
    return null;
  }
}

function computePressureTendency3h(db, locationId, currentPressure, nowEpoch) {
  if (currentPressure == null) return null;
  const row = db
    .prepare(
      `SELECT pressure_msl_hpa FROM observations
       WHERE location_id = ?
         AND observed_epoch BETWEEN ? AND ?
         AND pressure_msl_hpa IS NOT NULL
       ORDER BY ABS(observed_epoch - ?) ASC
       LIMIT 1`
    )
    .get(locationId, nowEpoch - 4.5 * 3600, nowEpoch - 1.5 * 3600, nowEpoch - 3 * 3600);

  if (!row || row.pressure_msl_hpa == null) return null;
  return Number((currentPressure - row.pressure_msl_hpa).toFixed(2));
}

async function collectSingleLocation(db, loc, latestRadar) {
  const [weather, airQuality, marine] = await Promise.all([
    getWeather(loc.latitude, loc.longitude, 'metric'),
    getAirQuality(loc.latitude, loc.longitude).catch(() => null),
    fetchMarineTelemetry(loc.latitude, loc.longitude).catch(() => null),
  ]);

  const cur = weather?.current;
  if (!cur) return { obsInserted: 0, fcInserted: 0 };

  const utcOffset = weather.utc_offset_seconds || 0;
  // Bucket issued/observed timestamp cleanly to nearest 5 minutes in UTC
  const rawEpoch = Math.floor(Date.now() / 1000);
  const nowEpoch = Math.round(rawEpoch / 300) * 300;
  const nowIso = new Date(nowEpoch * 1000).toISOString();

  const aqiCur = airQuality?.current;
  const tide = marine?.tide;
  const currentPressure = cur.pressure_msl ?? cur.surface_pressure ?? null;
  const dp3h = computePressureTendency3h(db, loc.id, currentPressure, nowEpoch);

  const obsRes = db
    .prepare(
      `INSERT OR IGNORE INTO observations (
        location_id, observed_at, observed_epoch,
        temp_c, apparent_temp_c, humidity_pct, dew_point_c,
        precip_mm, rain_mm, weather_code, cloud_cover_pct,
        wind_speed_kmh, wind_dir_deg, wind_gusts_kmh,
        pressure_msl_hpa, surface_pressure_hpa, pressure_tendency_3h, is_day,
        us_aqi, pm2_5, pm10,
        wave_height_m, wave_period_s, wave_dir_deg, sea_surface_temp_c, swell_height_m,
        rainviewer_frame_path, rainviewer_frame_time
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      loc.id,
      nowIso,
      nowEpoch,
      cur.temperature_2m ?? null,
      cur.apparent_temperature ?? null,
      cur.relative_humidity_2m ?? null,
      cur.dew_point_2m ?? null,
      cur.precipitation ?? null,
      cur.rain ?? null,
      cur.weather_code ?? null,
      cur.cloud_cover ?? null,
      cur.wind_speed_10m ?? null,
      cur.wind_direction_10m ?? null,
      cur.wind_gusts_kmh ?? cur.wind_gusts_10m ?? null,
      cur.pressure_msl ?? null,
      cur.surface_pressure ?? null,
      dp3h,
      cur.is_day ?? null,
      aqiCur?.us_aqi ?? null,
      aqiCur?.pm2_5 ?? null,
      aqiCur?.pm10 ?? null,
      tide?.waveHeightM ?? null,
      tide?.wavePeriodS ?? null,
      tide?.waveDirection ?? null,
      tide?.seaSurfaceTempC ?? null,
      tide?.swellHeightM ?? null,
      latestRadar?.path ?? null,
      latestRadar?.time ?? null
    );

  // Align hourly forecasts into lead_hours horizons [1, 2, 3, 4, 5, 6, 12, 24]
  const hourly = weather.hourly;
  const times = hourly?.time || [];
  const fcInsert = db.prepare(
    `INSERT OR IGNORE INTO forecast_snapshots (
      location_id, issued_at, issued_epoch, target_at, target_epoch, lead_hours,
      issue_temp_c, issue_humidity_pct, issue_dew_point_c, issue_pressure_hpa, issue_dp_3h,
      issue_wind_speed_kmh, issue_wind_dir_deg, issue_cloud_pct, issue_precip_mm, issue_aqi, issue_pm2_5,
      fc_temp_c, fc_humidity_pct, fc_dew_point_c, fc_precip_mm, fc_precip_prob_pct,
      fc_weather_code, fc_wind_speed_kmh, fc_wind_dir_deg, fc_surface_pressure_hpa,
      fc_uv_index, fc_visibility_m, fc_cloud_cover_pct
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  let fcInserted = 0;
  const hourlyEpochs = times.map((t) => localTimeToUtcEpoch(t, utcOffset));

  for (const leadH of FORECAST_LEAD_HOURS) {
    const desiredEpoch = nowEpoch + leadH * 3600;
    let bestIdx = -1;
    let bestDiff = Infinity;

    for (let i = 0; i < hourlyEpochs.length; i += 1) {
      const ep = hourlyEpochs[i];
      if (ep == null) continue;
      const diff = Math.abs(ep - desiredEpoch);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }

    if (bestIdx === -1 || bestDiff > 2400) continue;
    const targetEpoch = hourlyEpochs[bestIdx];
    const targetIso = new Date(targetEpoch * 1000).toISOString();

    const r = fcInsert.run(
      loc.id,
      nowIso,
      nowEpoch,
      targetIso,
      targetEpoch,
      leadH,
      cur.temperature_2m ?? null,
      cur.relative_humidity_2m ?? null,
      cur.dew_point_2m ?? null,
      currentPressure,
      dp3h,
      cur.wind_speed_10m ?? null,
      cur.wind_direction_10m ?? null,
      cur.cloud_cover ?? null,
      cur.precipitation ?? null,
      aqiCur?.us_aqi ?? null,
      aqiCur?.pm2_5 ?? null,
      hourly.temperature_2m?.[bestIdx] ?? null,
      hourly.relative_humidity_2m?.[bestIdx] ?? null,
      hourly.dew_point_2m?.[bestIdx] ?? null,
      hourly.precipitation?.[bestIdx] ?? null,
      hourly.precipitation_probability?.[bestIdx] ?? null,
      hourly.weather_code?.[bestIdx] ?? null,
      hourly.wind_speed_10m?.[bestIdx] ?? null,
      hourly.wind_direction_10m?.[bestIdx] ?? null,
      hourly.surface_pressure?.[bestIdx] ?? null,
      hourly.uv_index?.[bestIdx] ?? null,
      hourly.visibility?.[bestIdx] ?? null,
      hourly.cloud_cover?.[bestIdx] ?? null
    );
    fcInserted += r.changes || 0;
  }

  return { obsInserted: obsRes.changes || 0, fcInserted };
}

/**
 * Run a single full collection sweep across all active locations.
 */
export async function runCollectionPass() {
  if (activeCollectPromise) return activeCollectPromise;

  activeCollectPromise = (async () => {
    const startMs = Date.now();
    const db = getDb();
    const locations = db.prepare('SELECT id, name, latitude, longitude, country_code FROM locations WHERE active = 1').all();
    const latestRadar = await fetchLatestRainViewerFrame();

    let totalObs = 0;
    let totalFc = 0;
    let failures = 0;

    for (const loc of locations) {
      try {
        const { obsInserted, fcInserted } = await collectSingleLocation(db, loc, latestRadar);
        totalObs += obsInserted;
        totalFc += fcInserted;
      } catch (err) {
        failures += 1;
        logger.warn(`ML collector error (${loc.name}):`, err.message);
      }
      // Gentle stagger so upstream APIs stay fast and rate-safe
      await new Promise((r) => setTimeout(r, 200));
    }

    lastRunSummary = {
      ranAt: new Date().toISOString(),
      durationMs: Date.now() - startMs,
      locationsCount: locations.length,
      observationsInserted: totalObs,
      forecastsInserted: totalFc,
      failures,
    };

    logger.info(
      `ML collector pass complete: ${locations.length} cities, +${totalObs} obs, +${totalFc} forecast horizons (${lastRunSummary.durationMs}ms)`
    );

    return lastRunSummary;
  })().finally(() => {
    activeCollectPromise = null;
  });

  return activeCollectPromise;
}

/**
 * Add a custom city to the continuous ML collection roster.
 */
export function addCollectorLocation({ name, latitude, longitude, countryCode = '' }) {
  const db = getDb();
  const cleanLat = Number(Number(latitude).toFixed(4));
  const cleanLon = Number(Number(longitude).toFixed(4));

  db.prepare(
    `INSERT INTO locations (name, latitude, longitude, country_code, active)
     VALUES (?, ?, ?, ?, 1)
     ON CONFLICT(latitude, longitude) DO UPDATE SET name = excluded.name, active = 1`
  ).run(name.trim(), cleanLat, cleanLon, countryCode.trim().toUpperCase());

  return db
    .prepare('SELECT id, name, latitude, longitude, country_code, active, created_at FROM locations WHERE latitude = ? AND longitude = ?')
    .get(cleanLat, cleanLon);
}

/**
 * Return collection statistics, database footprint, and labeled training pair counts.
 */
export function getCollectorStatus() {
  const db = getDb();
  const locations = db.prepare('SELECT id, name, latitude, longitude, country_code FROM locations WHERE active = 1 ORDER BY id ASC').all();
  const obsCount = db.prepare('SELECT COUNT(*) AS cnt, MIN(observed_at) AS firstAt, MAX(observed_at) AS lastAt FROM observations').get();
  const fcCount = db.prepare('SELECT COUNT(*) AS cnt FROM forecast_snapshots').get();
  const labeledCount = db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM forecast_snapshots fs
       WHERE EXISTS (
         SELECT 1 FROM observations o
         WHERE o.location_id = fs.location_id
           AND ABS(o.observed_epoch - fs.target_epoch) <= 2100
       )`
    )
    .get();

  let dbSizeBytes = 0;
  try {
    dbSizeBytes = fs.statSync(DB_PATH).size;
  } catch {
    dbSizeBytes = 0;
  }

  return {
    collecting: Boolean(activeCollectPromise),
    intervalMinutes: Math.round(DEFAULT_INTERVAL_MS / 60000),
    dbPath: 'server/data/weather_ml.db',
    dbSizeKB: Math.round(dbSizeBytes / 1024),
    locationsCount: locations.length,
    locations,
    observationsCount: obsCount.cnt,
    forecastsCount: fcCount.cnt,
    labeledTrainingPairs: labeledCount.cnt,
    firstObservedAt: obsCount.firstAt,
    lastObservedAt: obsCount.lastAt,
    lastRun: lastRunSummary,
  };
}

/**
 * Query paired (forecast snapshot + observed ground-truth) rows for ML training.
 */
export function getTrainingRows({ leadHours = null, limit = 5000 } = {}) {
  const db = getDb();
  const safeLimit = Math.max(1, Math.min(50000, Number(limit) || 5000));
  const leadFilter = leadHours != null ? 'AND fs.lead_hours = ?' : '';

  const sql = `
    SELECT
      l.name AS city,
      l.latitude,
      l.longitude,
      l.country_code,
      fs.issued_at,
      fs.target_at,
      fs.lead_hours,
      fs.issue_temp_c,
      fs.issue_humidity_pct,
      fs.issue_dew_point_c,
      fs.issue_pressure_hpa,
      fs.issue_dp_3h,
      fs.issue_wind_speed_kmh,
      fs.issue_wind_dir_deg,
      fs.issue_cloud_pct,
      fs.issue_precip_mm,
      fs.issue_aqi,
      fs.issue_pm2_5,
      fs.fc_temp_c,
      fs.fc_humidity_pct,
      fs.fc_dew_point_c,
      fs.fc_precip_mm,
      fs.fc_precip_prob_pct,
      fs.fc_weather_code,
      fs.fc_wind_speed_kmh,
      fs.fc_wind_dir_deg,
      fs.fc_surface_pressure_hpa,
      fs.fc_uv_index,
      fs.fc_visibility_m,
      fs.fc_cloud_cover_pct,
      o.observed_at AS actual_observed_at,
      o.temp_c AS actual_temp_c,
      o.humidity_pct AS actual_humidity_pct,
      o.dew_point_c AS actual_dew_point_c,
      o.precip_mm AS actual_precip_mm,
      o.rain_mm AS actual_rain_mm,
      o.wind_speed_kmh AS actual_wind_speed_kmh,
      o.wind_gusts_kmh AS actual_wind_gusts_kmh,
      o.pressure_msl_hpa AS actual_pressure_hpa,
      o.cloud_cover_pct AS actual_cloud_cover_pct,
      o.us_aqi AS actual_aqi,
      o.pm2_5 AS actual_pm2_5,
      ROUND(o.temp_c - fs.fc_temp_c, 3) AS temp_error_c,
      CASE WHEN COALESCE(o.precip_mm, 0) > 0.1 THEN 1 ELSE 0 END AS actual_rain_binary
    FROM forecast_snapshots fs
    JOIN locations l ON l.id = fs.location_id
    JOIN observations o ON o.id = (
      SELECT o2.id FROM observations o2
      WHERE o2.location_id = fs.location_id
        AND ABS(o2.observed_epoch - fs.target_epoch) <= 2100
      ORDER BY ABS(o2.observed_epoch - fs.target_epoch) ASC
      LIMIT 1
    )
    WHERE 1=1 ${leadFilter}
    ORDER BY fs.target_epoch DESC, fs.lead_hours ASC
    LIMIT ?
  `;

  const stmt = db.prepare(sql);
  return leadHours != null ? stmt.all(Number(leadHours), safeLimit) : stmt.all(safeLimit);
}

/**
 * Query raw observations table for continuous time-series / optical-flow training.
 */
export function getRawObservations({ limit = 5000 } = {}) {
  const db = getDb();
  const safeLimit = Math.max(1, Math.min(50000, Number(limit) || 5000));
  return db
    .prepare(
      `SELECT l.name AS city, l.latitude, l.longitude, l.country_code, o.*
       FROM observations o
       JOIN locations l ON l.id = o.location_id
       ORDER BY o.observed_epoch DESC
       LIMIT ?`
    )
    .all(safeLimit);
}

/**
 * Backfill past hourly observations (Open-Meteo Historical Archive + AQI) so time-series
 * and tendency features have immediate historical depth instead of waiting weeks.
 */
export async function backfillHistoricalObservations(days = 30) {
  const safeDays = Math.max(1, Math.min(90, Number(days) || 30));
  const db = getDb();
  const locations = db.prepare('SELECT id, name, latitude, longitude FROM locations WHERE active = 1').all();

  const end = new Date();
  end.setUTCDate(end.getUTCDate() - 1);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - safeDays + 1);
  const startStr = start.toISOString().slice(0, 10);
  const endStr = end.toISOString().slice(0, 10);

  const insertObs = db.prepare(
    `INSERT OR IGNORE INTO observations (
      location_id, observed_at, observed_epoch,
      temp_c, apparent_temp_c, humidity_pct, dew_point_c,
      precip_mm, rain_mm, weather_code, cloud_cover_pct,
      wind_speed_kmh, wind_dir_deg, wind_gusts_kmh,
      pressure_msl_hpa, surface_pressure_hpa, pressure_tendency_3h, is_day,
      us_aqi, pm2_5, pm10
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  let totalInserted = 0;

  for (const loc of locations) {
    try {
      const archUrl = new URL('https://archive-api.open-meteo.com/v1/archive');
      archUrl.searchParams.set('latitude', String(loc.latitude));
      archUrl.searchParams.set('longitude', String(loc.longitude));
      archUrl.searchParams.set('start_date', startStr);
      archUrl.searchParams.set('end_date', endStr);
      archUrl.searchParams.set(
        'hourly',
        'temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,precipitation,rain,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl,surface_pressure,is_day'
      );
      archUrl.searchParams.set('timezone', 'GMT');

      const aqiUrl = new URL('https://air-quality-api.open-meteo.com/v1/air-quality');
      aqiUrl.searchParams.set('latitude', String(loc.latitude));
      aqiUrl.searchParams.set('longitude', String(loc.longitude));
      aqiUrl.searchParams.set('past_days', String(Math.min(92, safeDays + 1)));
      aqiUrl.searchParams.set('forecast_days', '1');
      aqiUrl.searchParams.set('hourly', 'us_aqi,pm2_5,pm10');
      aqiUrl.searchParams.set('timezone', 'GMT');

      const [archResp, aqiResp] = await Promise.all([
        fetch(archUrl, { headers: { 'User-Agent': 'SkyGuard/1.0' }, signal: AbortSignal.timeout(15000) }),
        fetch(aqiUrl, { headers: { 'User-Agent': 'SkyGuard/1.0' }, signal: AbortSignal.timeout(12000) }).catch(() => null),
      ]);

      if (!archResp.ok) {
        logger.warn(`Backfill archive returned ${archResp.status} for ${loc.name}`);
        continue;
      }

      const arch = await archResp.json();
      const aqiData = aqiResp?.ok ? await aqiResp.json() : null;

      const aqiMap = new Map();
      const aqiTimes = aqiData?.hourly?.time || [];
      for (let j = 0; j < aqiTimes.length; j += 1) {
        aqiMap.set(aqiTimes[j], {
          aqi: aqiData.hourly.us_aqi?.[j] ?? null,
          pm25: aqiData.hourly.pm2_5?.[j] ?? null,
          pm10: aqiData.hourly.pm10?.[j] ?? null,
        });
      }

      const h = arch.hourly || {};
      const times = h.time || [];
      db.exec('BEGIN');
      try {
        for (let i = 0; i < times.length; i += 1) {
          const tStr = times[i];
          const ms = Date.parse(`${tStr}:00Z`);
          if (Number.isNaN(ms)) continue;
          const epoch = Math.round(ms / 1000);
          const iso = new Date(ms).toISOString();

          const pNow = h.pressure_msl?.[i] ?? h.surface_pressure?.[i] ?? null;
          const p3h = i >= 3 ? (h.pressure_msl?.[i - 3] ?? h.surface_pressure?.[i - 3] ?? null) : null;
          const dp3h = pNow != null && p3h != null ? Number((pNow - p3h).toFixed(2)) : null;
          const aq = aqiMap.get(tStr);

          const r = insertObs.run(
            loc.id,
            iso,
            epoch,
            h.temperature_2m?.[i] ?? null,
            h.apparent_temperature?.[i] ?? null,
            h.relative_humidity_2m?.[i] ?? null,
            h.dew_point_2m?.[i] ?? null,
            h.precipitation?.[i] ?? null,
            h.rain?.[i] ?? null,
            h.weather_code?.[i] ?? null,
            h.cloud_cover?.[i] ?? null,
            h.wind_speed_10m?.[i] ?? null,
            h.wind_direction_10m?.[i] ?? null,
            h.wind_gusts_10m?.[i] ?? null,
            h.pressure_msl?.[i] ?? null,
            h.surface_pressure?.[i] ?? null,
            dp3h,
            h.is_day?.[i] ?? null,
            aq?.aqi ?? null,
            aq?.pm25 ?? null,
            aq?.pm10 ?? null
          );
          totalInserted += r.changes || 0;
        }
        db.exec('COMMIT');
      } catch (innerErr) {
        db.exec('ROLLBACK');
        throw innerErr;
      }
    } catch (err) {
      logger.warn(`Backfill error (${loc.name}):`, err.message);
    }
    await new Promise((r) => setTimeout(r, 200));
  }

  return { days: safeDays, startDate: startStr, endDate: endStr, locationsCount: locations.length, insertedObservations: totalInserted };
}

/**
 * Start background periodic weather & forecast snapshot collection.
 */
export function startDataCollector() {
  if (collectTimer) return;
  getDb();

  // Delayed initial collection (5s after boot) so server startup remains instantaneous
  const bootDelay = setTimeout(() => {
    runCollectionPass().catch((err) => logger.warn('Initial ML collection failed:', err.message));
  }, 5000);
  bootDelay.unref();

  collectTimer = setInterval(() => {
    runCollectionPass().catch((err) => logger.warn('Scheduled ML collection failed:', err.message));
  }, DEFAULT_INTERVAL_MS);
  collectTimer.unref();

  logger.info(`ML data collector scheduled every ${Math.round(DEFAULT_INTERVAL_MS / 60000)}m (DB: server/data/weather_ml.db)`);
}
