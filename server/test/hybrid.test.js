import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHybridInsights, buildRuleFallback, isInsideIndiaEnvelope } from '../src/services/hybridAi.js';
import { loadRuntime } from '../src/services/portableRain.js';

function combine(hazard, severity, wet) {
  const assessments = { rain: { severity: 'low' }, [hazard]: { severity } };
  const regional = { severity, timeline: Array(6).fill({ severity, assessments }) };
  const mlResult = { ml_rain_signal: wet, rain_probability: { random_forest: wet ? .8 : .01 } };
  return buildHybridInsights({ regional, mlResult });
}

test('elevated rain remains elevated with a dry ML forecast', () => {
  const result = combine('rain','elevated',false);
  assert.equal(result.combinedSeverity,'elevated');
  assert.equal(result.agreement,'rule-driven');
});

test('heat does not confirm rain, waterlogging does', () => {
  assert.equal(combine('heat','high',true).agreement,'ml-early-warning');
  assert.equal(combine('waterlogging','moderate',true).agreement,'aligned-wet');
});

test('require both an Indian country code and eligible coordinates', () => {
  assert.ok(isInsideIndiaEnvelope(13,80,'in'));
  assert.ok(!isInsideIndiaEnvelope(23.81,90.41,'BD'));
  assert.ok(!isInsideIndiaEnvelope(27.71,85.32,'NP'));
  assert.ok(!isInsideIndiaEnvelope(13,80));
  assert.ok(!isInsideIndiaEnvelope(50,80,'IN'));
});

test('hourly probability is never presented as a six-hour ML forecast', () => {
  const time = Array.from({length:7},(_,i)=>'2026-01-01T0'+i+':00');
  const weather = { current: { time: time[0] }, hourly: { time, rain: Array(7).fill(1), precipitation_probability: Array(7).fill(80) } };
  const fallback = () => buildRuleFallback(weather, {}, 13,80,'offline').sixHourRainfall;
  assert.equal(fallback().probability,null);
  assert.equal(fallback().forecastMm,6);
  weather.hourly.rain[2] = null;
  assert.equal(fallback().forecastMm,null);
});

test('portable model matches deployed report', () => {
  const { meta, report } = loadRuntime();
  assert.equal(meta.threshold, report.validation_tuned_thresholds.random_forest);
  assert.equal(Object.keys(meta.references).length,36);
});
