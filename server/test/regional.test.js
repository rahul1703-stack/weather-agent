import test from 'node:test';
import assert from 'node:assert/strict';
import { assessRegion } from '../src/services/regionalEngine.js';
import { regionalProfile } from '../src/services/regionalWeather.js';

const cities = {
  urban: [28.6139, 77.209], mountain: [31.1048, 77.1734],
  arid: [26.9157, 70.9083], coastal: [9.9312, 76.2673], general: [19.076, 72.8777],
};
const assess = (weather, type = 'urban') => assessRegion(weather, ...cities[type]);

function weather(fields = {}) {
  const time = Array.from({ length: 48 }, (_, i) =>
    new Date(Date.UTC(2026, 0, 1, i)).toISOString().slice(0, 16));
  const hourly = { time };
  for (const [key, value] of Object.entries({
    rain: 0, showers: 0, snowfall: 0, wind_speed_10m: 5, wind_gusts_10m: 8, weather_code: 0,
    temperature_2m: 23, apparent_temperature: 22, relative_humidity_2m: 50, ...fields,
  })) hourly[key] = Array(48).fill(value);
  return { current: { time: '2026-01-01T23:45' }, timezone: 'Asia/Kolkata', hourly };
}

test('pilot radii are local and preserve general rules globally', () => {
  for (const [type, coords] of Object.entries(cities)) {
    assert.equal(regionalProfile(...coords).type, type);
  }
  assert.equal(regionalProfile(28.74, 77.209).type, 'general');
  const result = assessRegion(weather({ rain: 18 }), -33, 151);
  assert.equal(result.profile.type, 'general');
  assert.deepEqual(Object.keys(result.hazards), ['rain', 'heat', 'wind', 'storm']);
  assert.equal(result.primary, 'rain');
});

test('India coverage follows coordinates and country without borrowing a pilot city', () => {
  const input = weather({ rain: 18 });
  const mumbai = assessRegion(input, 19.076, 72.8777, 'IN');
  assert.equal(mumbai.profile.type, 'india');
  assert.ok(mumbai.hazards.waterlogging);
  assert.ok(mumbai.hazards.snow);
  assert.ok(mumbai.hazards.dust);
  assert.equal(mumbai.hazards.slope, undefined);
  const hills = assessRegion({ ...input, elevation: 2200 }, 11.41, 76.695, 'in');
  assert.equal(hills.profile.type, 'india-highland');
  assert.ok(hills.hazards.slope);
  assert.equal(assessRegion(input, 28.6139, 77.209, 'IN').profile.type, 'urban');
  assert.equal(assessRegion(input, 27.71, 85.32, 'NP').profile.type, 'general');
});

test('identical rain produces different exposure paths with conditional guidance', () => {
  const input = weather({ rain: 8 });
  const original = structuredClone(input);
  const outcomes = {
    urban: ['waterlogging', 'Traffic disruption'], mountain: ['slope', 'Slope instability'],
    coastal: ['waterlogging', 'Slow drainage in low-lying areas'], arid: ['runoff', 'Rapid surface runoff'],
  };
  for (const [type, [id, effect]] of Object.entries(outcomes)) {
    const result = assess(input, type);
    assert.equal(result.status, 'complete');
    assert.equal(result.impacts.conditional, true);
    assert.ok(result.impacts.edges.some(edge => edge.hazard === id && edge.to === effect));
    assert.ok(result.briefing.some(item => item.id === id && item.guidance.startsWith('https://')));
  }
  assert.deepEqual(input, original);
});

test('24 local hourly windows cross midnight, adding showers and excluding future rain', () => {
  const input = weather({ rain: 1 });
  input.hourly.showers[24] = 2;
  input.hourly.rain[25] = 50;
  const { timeline } = assess(input);
  assert.equal(timeline.length, 24);
  assert.equal(timeline[0].from, '2026-01-01T23:00');
  assert.equal(timeline[0].until, '2026-01-02T00:00');
  assert.equal(timeline.at(-1).until, '2026-01-02T23:00');
  assert.equal(timeline[0].factors.rain, 3);
  assert.equal(timeline[0].factors.rain6, 8);
  assert.equal(timeline[0].factors.rain24, 26);
  assert.equal(timeline[1].assessments.rain.severity, 'high');
});

test('daily rainfall boundaries use the full trailing window', () => {
  for (const [total, severity] of [[64.4, 'moderate'], [64.5, 'elevated'], [115.6, 'high']]) {
    const input = weather();
    input.hourly.rain.fill(total / 18, 1, 19);
    const { rain } = assess(input).timeline[0].assessments;
    assert.equal(rain.severity, severity);
    assert.equal(rain.trigger.field, 'rain24');
  }
});

test('one missing input stays unknown without blanking unrelated hazards', () => {
  const input = weather({ wind_gusts_10m: 90 });
  input.hourly.rain[22] = null;
  const result = assess(input);
  assert.equal(result.status, 'partial');
  assert.equal(result.timeline[0].assessments.rain.severity, 'unknown');
  assert.equal(result.timeline[0].assessments.wind.severity, 'high');
  assert.equal(result.timeline.at(-1).assessments.rain.severity, 'low');
  assert.equal(result.hazards.rain.availableHours, 2);
  assert.equal(result.primary, 'wind');
});

test('missing rows cannot borrow the following hour and weather outages remain unavailable', () => {
  const input = weather();
  input.hourly.time[24] = null;
  assert.equal(assess(input).timeline[0].severity, 'unknown');
  assert.equal(assess(input).timeline[1].assessments.wind.severity, 'low');
  assert.equal(assess(null).status, 'unavailable');
  assert.equal(assess(null).profile.type, 'urban');
  assert.equal(assess({ current: input.current, hourly: { time: [] } }).severity, 'unknown');
});

test('conversions preserve snow depth, rain, temperature and wind units', () => {
  const input = weather({ snowfall: 1, rain: 1, temperature_2m: 32, wind_speed_10m: 40 });
  input.hourly_units = { snowfall: 'inch', rain: 'inch', temperature_2m: '°F', wind_speed_10m: 'mph' };
  const { factors, assessments } = assess(input, 'mountain').timeline[0];
  assert.equal(factors.snow, 25.4);
  assert.equal(factors.rain, 25.4);
  assert.equal(factors.temperature, 0);
  assert.equal(factors.wind.toFixed(2), '64.37');
  assert.equal(assessments.snow.severity, 'high');
  assert.equal(assess(weather({ snowfall: 1 }), 'mountain').timeline[0].factors.snow, 10);
  assert.equal(assess(weather({ snowfall: 1 }), 'mountain').hazards.snow.severity, 'low');
});

test('wind needs a thunderstorm code for storms and dry conditions for dust', () => {
  const input = weather({ wind_gusts_10m: 90, relative_humidity_2m: 25 });
  const clear = assess(input, 'arid');
  assert.equal(clear.hazards.storm.severity, 'low');
  assert.equal(clear.hazards.dust.severity, 'high');
  input.hourly.weather_code.fill(95);
  input.hourly.rain.fill(1);
  const wet = assess(input, 'arid');
  assert.equal(wet.hazards.storm.severity, 'high');
  assert.equal(wet.hazards.dust.severity, 'low');
});

test('heat duration resets and calm conditions do not invent impact chains', () => {
  const input = weather();
  const calm = assess(input);
  assert.equal(calm.severity, 'low');
  assert.deepEqual(calm.briefing, []);
  assert.deepEqual(calm.impacts.edges, []);
  input.hourly.apparent_temperature.fill(36, 24, 30);
  const result = assess(input);
  assert.equal(result.hazards.heat.peakHour, 5);
  assert.deepEqual(result.timeline[5].assessments.heat.trigger, { field: 'hotHours', value: 6, threshold: 6 });
  assert.equal(result.timeline[5].assessments.heat.severity, 'high');
  assert.equal(result.timeline[6].assessments.heat.severity, 'low');
});
