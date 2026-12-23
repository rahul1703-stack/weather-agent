import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assessHybrid,
  buildHybridInsights,
  buildRuleFallback,
  extractMlHistoryWindow,
  isInsideIndiaEnvelope,
} from '../src/services/hybridAi.js';
import {
  distributeRainfall24h,
  SIMULATOR_PRESETS,
  simulateAllRegions,
} from '../../client/src/utils/disasterSimulator.js';

import { config } from '../src/config.js';

function makeOpenMeteoSample(hoursCount = 32, anchorIndex = 23) {
  const startLocalMs = Date.UTC(2025, 6, 15, 0, 0, 0);
  const offsetSec = 19800; // +05:30 IST
  const time = [];
  const temperature_2m = [];
  const relative_humidity_2m = [];
  const pressure_msl = [];
  const wind_speed_10m = [];
  const rain = [];
  const showers = [];
  const precipitation_probability = [];

  for (let i = 0; i < hoursCount; i++) {
    const localMs = startLocalMs + i * 3600000;
    time.push(new Date(localMs).toISOString().slice(0, 16));
    temperature_2m.push(28 + (i % 4));
    relative_humidity_2m.push(84);
    pressure_msl.push(1004 - i * 0.1);
    wind_speed_10m.push(14);
    rain.push(i >= anchorIndex + 1 ? 1.5 : 0.2);
    showers.push(0.1);
    precipitation_probability.push(i >= anchorIndex + 1 ? 80 : 30);
  }

  return {
    utc_offset_seconds: offsetSec,
    current: { time: time[anchorIndex], temperature_2m: temperature_2m[anchorIndex] },
    hourly_units: {
      temperature_2m: '°C',
      relative_humidity_2m: '%',
      pressure_msl: 'hPa',
      wind_speed_10m: 'km/h',
      rain: 'mm',
      showers: 'mm',
    },
    hourly: {
      time,
      temperature_2m,
      relative_humidity_2m,
      pressure_msl,
      wind_speed_10m,
      rain,
      showers,
      precipitation_probability,
    },
  };
}

test("isInsideIndiaEnvelope enforces country_code 'IN' and 6..38N, 68..98E bounds", () => {
  assert.equal(isInsideIndiaEnvelope(9.9312, 76.2673, 'IN'), true);
  assert.equal(isInsideIndiaEnvelope(28.6139, 77.209, ' in '), true);
  assert.equal(isInsideIndiaEnvelope(9.9312, 76.2673), false);
  assert.equal(isInsideIndiaEnvelope(23.8103, 90.4125, 'BD'), false);
  assert.equal(isInsideIndiaEnvelope(51.5074, -0.1278, 'IN'), false);
  assert.equal(isInsideIndiaEnvelope(51.5074, -0.1278), false);
});

test('extractMlHistoryWindow extracts 24 UTC hours ending at current hour', () => {
  const weather = makeOpenMeteoSample();
  const win = extractMlHistoryWindow(weather);
  assert.ok(win);
  assert.equal(win.time.length, 24);
  assert.ok(win.time[23].endsWith('Z'));
  assert.equal(win.rain[0], 0.3);

  // Missing hour breaks 24h continuity and returns null
  const broken = makeOpenMeteoSample();
  broken.hourly.time[10] = '2099-01-01T00:00';
  assert.equal(extractMlHistoryWindow(broken), null);
});

test('buildHybridInsights fuses ML probabilities, anomalies, and regional profile', () => {
  const regional = {
    severity: 'moderate',
    profile: { name: 'Kochi', type: 'coastal', exposure: 'Low-lying coastal areas drain slowly.' },
    timeline: Array.from({ length: 6 }, () => ({
      severity: 'moderate',
      assessments: { rain: { severity: 'moderate' } },
    })),
  };
  const mlResult = {
    version: 'india-v2',
    experimental: true,
    as_of: '2025-07-16T04:30:00+05:30',
    target_end: '2025-07-16T10:30:00+05:30',
    target: { next_hours: 6, rain_mm_at_least: 1.0 },
    rain_probability: { random_forest: 0.82, logistic_regression: 0.74 },
    persistence_event: true,
    ml_rain_signal: true,
    threshold: 0.396,
    nearest_training_site: 'kochi',
    distance_km: 0,
    anomalies: { pressure_msl: { percentile: 2.1, tail: 'low', level: 'highly unusual' } },
  };
  const fused = buildHybridInsights({ mlResult, regional, lat: 9.9312, lon: 76.2673 });
  assert.equal(fused.status, 'healthy');
  assert.equal(fused.available, true);
  assert.equal(fused.agreement, 'aligned-wet');
  assert.equal(fused.combinedSeverity, 'high');
  assert.equal(fused.insights.length, 3);

  // Incomplete 6h rain timeline leaves rule signal unknown instead of assuming dry
  const incomplete = {
    ...regional,
    timeline: Array.from({ length: 5 }, () => ({ severity: 'low', assessments: { rain: { severity: 'low' } } })),
  };
  assert.equal(buildHybridInsights({ mlResult, regional: incomplete, lat: 9.9312, lon: 76.2673 }).agreement, 'rules-incomplete');
});

test('assessHybrid falls back to portableRain exported estimator when FastAPI is unavailable', async () => {
  const origUrl = config.mlServiceUrl;
  const origTimeout = config.mlTimeoutMs;
  config.mlServiceUrl = 'http://127.0.0.1:59999';
  config.mlTimeoutMs = 500;
  try {
    const weather = makeOpenMeteoSample();
    const regional = {
      severity: 'moderate',
      profile: { name: 'Kochi', type: 'coastal', exposure: 'Low-lying coastal drainage.' },
      timeline: Array.from({ length: 6 }, () => ({ severity: 'moderate', assessments: { rain: { severity: 'moderate' } } })),
    };
    const res = await assessHybrid(weather, regional, 9.9312, 76.2673, 'IN', true);
    assert.equal(res.status, 'healthy');
    assert.equal(res.available, true);
    assert.equal(res.mode, 'hybrid-ml');
    assert.equal(res.sixHourRainfall.source, 'Node (india-v2)');
    assert.equal(res.nearestTrainingSite, 'kochi');
    assert.equal(res.distanceKm, 0);
    assert.ok(Number.isFinite(res.sixHourRainfall.probability) && res.sixHourRainfall.probability >= 0 && res.sixHourRainfall.probability <= 1);
    assert.equal(res.sixHourRainfall.probability, res.sixHourRainfall.randomForestProbability);
    assert.ok(
      Number.isFinite(res.sixHourRainfall.logisticRegressionProbability) &&
      res.sixHourRainfall.logisticRegressionProbability >= 0 &&
      res.sixHourRainfall.logisticRegressionProbability <= 1,
    );
    assert.equal(res.agreement, res.sixHourRainfall.signal ? 'aligned-wet' : 'rule-driven');
    assert.equal(res.regionalExposure.name, 'Kochi');

    // Missing 24h causal history still drops cleanly to rule-based fallback
    const broken = makeOpenMeteoSample();
    broken.hourly.time[10] = '2099-01-01T00:00';
    const ruleOnly = await assessHybrid(broken, regional, 9.9312, 76.2673, 'IN', true);
    assert.equal(ruleOnly.status, 'fallback');
    assert.equal(ruleOnly.available, false);
    assert.equal(ruleOnly.mode, 'rule-based-fallback');
    assert.equal(ruleOnly.agreement, 'fallback-only');
    assert.equal(ruleOnly.sixHourRainfall.probability, null);
  } finally {
    config.mlServiceUrl = origUrl;
    config.mlTimeoutMs = origTimeout;
  }
});

test('buildRuleFallback handles out-of-envelope locations cleanly', () => {
  const weather = makeOpenMeteoSample();
  const regional = { severity: 'low', profile: { name: 'General forecast', type: 'general', exposure: 'General outlook.' }, timeline: [] };
  const res = buildRuleFallback(weather, regional, 51.5, -0.1, 'Outside envelope');
  assert.equal(res.status, 'fallback');
  assert.equal(res.available, false);
  assert.equal(res.regionalExposure.type, 'general');
});

test('Phase 7 simulator differentiates uniform vs concentrated rainfall and 4 regions offline', () => {
  const uni = distributeRainfall24h(120, 'uniform');
  const conc = distributeRainfall24h(120, 'concentrated');
  assert.equal(uni.total24hRain, 120);
  assert.equal(conc.total24hRain, 120);
  assert.ok(conc.peakHourRain > uni.peakHourRain * 4);
  assert.ok(conc.peak6hRain > uni.peak6hRain * 2.5);

  assert.equal(SIMULATOR_PRESETS.length, 4);
  const res = simulateAllRegions(SIMULATOR_PRESETS[3].inputs); // Arid dust squall
  assert.equal(res.mode, 'offline-isolated-simulation');
  assert.equal(res.regions.length, 4);
  const jaisalmer = res.regions.find((r) => r.id === 'jaisalmer');
  const kochi = res.regions.find((r) => r.id === 'kochi');
  assert.ok(jaisalmer && kochi);
  assert.ok(jaisalmer.hazards.some((h) => h.id === 'dust' && h.severity === 'high'));
  assert.ok(jaisalmer.cascades.length > 0 && jaisalmer.recommendations.length > 0);
});
