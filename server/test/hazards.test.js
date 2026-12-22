import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import hazards from '../src/routes/hazards.js';
import { config } from '../src/config.js';
import { cache } from '../src/middleware/cache.js';
import { filterByProximity } from '../src/services/hazards/sachet.js';
import { computeRiskScores } from '../src/services/riskEngine.js';
import { getWeather } from '../src/services/openMeteo.js';
import { evaluateWeatherChangeBriefs } from '../../client/src/utils/weatherChangeRules.js';

function forecast() {
  return {
    current: {
      time: '2026-01-01T00:15', temperature_2m: 20, relative_humidity_2m: 55,
      apparent_temperature: 20, wind_speed_10m: 0, wind_gusts_10m: 0,
      pressure_msl: 1013, weather_code: 0,
    },
    hourly: {
      time: Array.from({ length: 24 }, (_, i) => '2026-01-01T' + String(i).padStart(2, '0') + ':00'),
      precipitation: Array(24).fill(0),
    },
  };
}

const assess = (weather, feeds = {}) => computeRiskScores(weather, {
  eonet: [], gdacs: [], usgs: [], sachet: [], ...feeds,
}, 10, 76, 'IN');

test('unavailable weather cannot produce an all-clear', () => {
  const result = assess(null);
  assert.equal(result.overallScore, null);
  assert.equal(result.overallTier.name, 'Unknown');
  assert.equal(result.categoryTiers.storm.name, 'Unknown');
  assert.equal(result.meta.incomplete, true);
});

test('valid zeros are distinct from absent measurements', () => {
  const weather = forecast();
  assert.equal(assess(weather).overallTier.name, 'Green');
  weather.current.wind_gusts_10m = null;
  const result = assess(weather);
  assert.equal(result.scores.storm, null);
  assert.equal(result.scores.cyclone, null);
  assert.equal(result.scores.heatwave, 0);
  assert.equal(result.overallScore, 0);
  assert.equal(result.meta.incomplete, true);
});

test('incomplete rainfall windows stay unknown even with a daily total', () => {
  const weather = forecast();
  weather.daily = { precipitation_sum: [0] };
  weather.hourly.precipitation[1] = null;
  assert.equal(assess(weather).scores.flood, null);
  weather.hourly.precipitation = [0];
  assert.equal(assess(weather).scores.flood, null);
});

test('a failed feed preserves available scores and marks coverage incomplete', () => {
  const feeds = { usgs: null, degraded: true };
  const weather = forecast();
  assert.equal(assess(weather, feeds).overallScore, 0);
  assert.equal(assess(weather, feeds).meta.incomplete, true);
  weather.hourly.precipitation.fill(10);
  const result = assess(weather, feeds);
  assert.equal(result.overallTier.name, 'Red');
  assert.equal(result.scores.seismic, null);
  assert.equal(result.meta.incomplete, true);
});

test('official warnings stay separate from computed scores', () => {
  const warning = { title: 'Rain', category: 'rain', severity: 90, alertLevel: 'Red', instruction: 'Example' };
  const result = assess(forecast(), { sachet: [warning] });
  assert.equal(result.scores.flood, 0);
  assert.equal(result.officialWarnings[0].instruction, warning.instruction);
  assert.equal(result.overallScore, 0);
  assert.equal(result.overallTier.name, 'Green');
  assert.equal(result.meta.incomplete, false);
  assert.doesNotMatch(result.overallTier.label, /all clear/i);
  const missing = assess(null, { sachet: [warning] });
  assert.equal(missing.overallScore, null);
  assert.equal(missing.officialWarnings.length, 1);
});

test('expired advisories are excluded from nearby reports', () => {
  const place = { latitude: 10, longitude: 76 };
  const alerts = ['Wed Dec 23 15:12:00 IST 2020', '2020-12-20T01:00:00Z', null, '2099-01-01T00:00:00Z'];
  const nearby = filterByProximity(alerts.map(expires => ({ ...place, expires })), 10, 76);
  assert.deepEqual(nearby.map(a => a.expires), alerts.slice(2));
});

test('an unavailable optional source does not erase valid category scores', () => {
  const result = assess(forecast(), { degraded: true });
  assert.equal(result.overallScore, 0);
  assert.equal(result.meta.incomplete, true);
  assert.equal(assess(null, { usgs: null }).overallTier.name, 'Unknown');
});

test('losing data does not generate an advisory downgrade', () => {
  const snapshot = name => ({
    locationKey: 'example', weather: forecast(), hazardData: { overallTier: { name } },
  });
  const briefs = evaluateWeatherChangeBriefs({
    prevSnapshot: snapshot('Red'), nextSnapshot: snapshot('Unknown'),
  });
  assert.equal(briefs.some(b => b.kind === 'alert-change'), false);
});

test('a lower estimate never announces a downgrade while an advisory is present', () => {
  const snapshot = (name, warnings) => ({
    locationKey: 'example', weather: forecast(),
    hazardData: { overallTier: { name }, officialWarnings: warnings },
  });
  const warnings = [{ title: 'Example warning' }];
  const briefs = evaluateWeatherChangeBriefs({
    prevSnapshot: snapshot('Red', warnings), nextSnapshot: snapshot('Green', warnings),
  });
  assert.equal(briefs.some(b => b.kind === 'alert-change' && b.tone === 'positive'), false);
});

test('hourly requests include hazard fields while retaining unit preferences', async t => {
  t.mock.method(globalThis, 'fetch', async url => {
    const params = new URL(url).searchParams;
    const fields = params.get('hourly').split(',');
    for (const field of ['rain', 'snowfall', 'wind_gusts_10m', 'pressure_msl', 'apparent_temperature']) {
      assert.ok(fields.includes(field), field);
    }
    assert.equal(params.get('temperature_unit'), 'fahrenheit');
    return Response.json(forecast());
  });
  await getWeather(10, 76, 'imperial');
});

test('an Open-Meteo outage uses metric AccuWeather without inventing rainfall history', async t => {
  const originalKey = config.apiKeys.accuWeather;
  config.apiKeys.accuWeather = 'test-only';
  t.after(() => { config.apiKeys.accuWeather = originalKey; cache.clear(); });
  for (const feed of ['eonet', 'usgs', 'gdacs', 'sachet']) {
    cache.set('upstream:hazards:' + feed, [], 60000);
  }
  const app = express();
  app.use('/api/hazards', hazards);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const request = globalThis.fetch;
  const metric = Value => ({ Metric: { Value } });
  const local = hour => new Date(Date.UTC(2026, 0, 1, hour)).toISOString().slice(0, 19) + '+05:30';
  t.mock.method(globalThis, 'fetch', async url => {
    const { hostname, pathname } = new URL(url);
    if (hostname === 'api.open-meteo.com') return new Response(null, { status: 429 });
    assert.equal(hostname, 'dataservice.accuweather.com');
    if (pathname.startsWith('/locations/')) return Response.json({ Key: 'test-city', TimeZone: { Name: 'Asia/Kolkata' } });
    if (pathname.startsWith('/currentconditions/')) return Response.json([{
      LocalObservationDateTime: local(20), Temperature: metric(22), RealFeelTemperature: metric(23),
      Pressure: metric(1012), Wind: { Speed: metric(5) }, WindGust: { Speed: metric(9) },
      RelativeHumidity: 60, WeatherIcon: 1,
    }]);
    if (pathname.includes('/hourly/')) return Response.json(Array.from({ length: 24 }, (_, i) => ({
      DateTime: local(21 + i), Temperature: { Value: 22 }, RealFeelTemperature: { Value: 23 },
      Wind: { Speed: { Value: 5 } }, WindGust: { Speed: { Value: 9 } }, WeatherIcon: 1,
      TotalLiquid: { Value: i ? 0 : 20, Unit: 'mm' }, Rain: { Value: i ? 0 : 20, Unit: 'mm' },
    })));
    return Response.json({ DailyForecasts: [] });
  });
  const response = await request('http://127.0.0.1:' + server.address().port + '/api/hazards?lat=28.6139&lon=77.209&country_code=IN');
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.providerHealth.weather.name, 'AccuWeather');
  assert.equal(result.regional.source, 'AccuWeather');
  assert.equal(result.regional.status, 'partial');
  assert.equal(result.regional.timeline.length, 24);
  assert.equal(result.regional.timeline[0].assessments.rain.severity, 'elevated');
  assert.equal(result.regional.timeline[0].factors.rain24, null);
  assert.equal(result.regional.timeline[23].factors.rain24, 20);
  assert.equal(result.riskScores.flood, 15);
  assert.ok(Object.values(result.riskScores).every(Number.isFinite));
});

test('simulator validates ranges and returns only hypothetical scores', async t => {
  const app = express();
  app.use(express.json());
  app.use('/api/hazards', hazards);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const post = rainfall => fetch('http://127.0.0.1:' + server.address().port + '/api/hazards/simulate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ temperature: 20, humidity: 50, wind: 0, rainfall }),
  });
  assert.equal((await post(501)).status, 400);
  assert.equal((await post(null)).status, 400);
  assert.deepEqual(await (await post(200)).json(), {
    mode: 'simulation', scores: { heatwave: 0, wildfire: 0, flood: 100 },
  });
});
