import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchArchiveMonth, localReadings, rankLocalReadings } from '../src/utils/locationAnomalies.js';

test('percentile ranks handle ties, lower tails and incomplete years per variable', () => {
  const year = { rain: [0, 0, 0, 2], temperature_2m: [26, 29, 32] };
  const ranks = rankLocalReadings({ rain: 0, temperature_2m: 16, wind_speed_10m: 12 },
    [year, year, year, { wind_speed_10m: [2] }]);
  assert.equal(ranks.length, 2);
  assert.equal(ranks[0].percentile, 37.5);
  assert.equal(ranks[0].level, 'typical');
  assert.equal(ranks[1].level, 'exceptional');
  assert.equal(ranks[1].low, true);
  assert.deepEqual(rankLocalReadings({ rain: 0 }, [year, year]), []);
});

test('hourly readings match local time and convert imperial values to archive units', () => {
  const weather = {
    current: { time: '2026-12-23T10:45', rain: 0 },
    hourly_units: { rain: 'inch', wind_speed_10m: 'mp/h' },
    hourly: { time: ['2026-12-23T09:00', '2026-12-23T10:00'],
      rain: [0, 0.1], temperature_2m: [68, 86], wind_speed_10m: [0, 10] },
  };
  assert.deepEqual(localReadings(weather, 'imperial'), {
    month: '12', values: { rain: 2.54, temperature_2m: 30, wind_speed_10m: 16.09 },
  });
  weather.hourly = {};
  assert.deepEqual(localReadings(weather, 'metric').values, {});
});

test('archive uses requested coordinates and leap month, skipping sparse fields', async t => {
  t.mock.method(globalThis, 'fetch', async url => {
    const params = new URL(url).searchParams;
    assert.equal(params.get('latitude'), '11.0168');
    assert.equal(params.get('longitude'), '76.9558');
    assert.equal(params.get('end_date'), '2020-02-29');
    return Response.json({ hourly: { rain: Array(696).fill(0), pressure_msl: [null, 1013] } });
  });
  const data = await fetchArchiveMonth(11.0168, 76.9558, 'Asia/Kolkata', 2020, '02', new AbortController().signal);
  assert.equal(data.rain.length, 696);
  assert.equal(data.pressure_msl, undefined);
});
