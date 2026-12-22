import { normalizeRegionalWeather, regionalProfile } from './regionalWeather.js';
import { evaluateRule, factorsAt, levels, rulesFor } from './regionalRules.js';

function summarize(timeline, id) {
  const ranks = timeline.map(h => levels.indexOf(h.assessments[id].severity));
  const peak = Math.max(...ranks);
  const firstPeak = ranks.indexOf(peak);
  const missing = [...new Set(timeline.flatMap(h => h.assessments[id].missing ?? []))];
  return {
    severity: levels[peak] ?? 'unknown',
    peakHour: peak > 0 ? firstPeak : null,
    missing,
    availableHours: ranks.filter(rank => rank >= 0).length,
  };
}

// Adjacent steps form directed edges. Only activated rules enter the graph.
function impactGraph(active, rules) {
  const edges = [];
  for (const id of active) {
    const { path } = rules[id];
    for (let i = 1; i < path.length; i++) {
      edges.push({ from: path[i - 1], to: path[i], hazard: id });
    }
  }
  return { conditional: true, edges };
}

export function assessRegion(weather, lat, lon, countryCode = '') {
  const profile = regionalProfile(lat, lon, countryCode, weather?.elevation);
  const data = normalizeRegionalWeather(weather);
  const accu = weather?.source === 'accuweather';
  const base = {
    profile, version: 'regional-v1', experimental: true, source: accu ? 'AccuWeather' : 'Open-Meteo',
    sourceUrl: accu ? 'https://www.accuweather.com/' : 'https://open-meteo.com/en/docs',
  };
  if (!data) return { ...base, status: 'unavailable', timeline: [], severity: 'unknown' };

  const { hours, timezone, asOf } = data;
  const rules = rulesFor(profile.type);
  const ids = Object.keys(rules);
  // Accumulations are labelled by the end of their hour in Open-Meteo.
  const timeline = hours.slice(24).map((point, index) => {
    const factors = factorsAt(hours, index + 24);
    const assessments = {};
    let peak = -1;
    for (const id of ids) {
      assessments[id] = evaluateRule(id, rules[id], factors);
      peak = Math.max(peak, levels.indexOf(assessments[id].severity));
    }
    return {
      from: hours[index + 23].time, until: point.time,
      severity: levels[peak] ?? 'unknown', factors, assessments,
    };
  });
  const hazards = Object.fromEntries(ids.map(id => [id, { ...rules[id], ...summarize(timeline, id) }]));
  const active = ids.filter(id => hazards[id].peakHour != null).sort((a, b) =>
    levels.indexOf(hazards[b].severity) - levels.indexOf(hazards[a].severity) ||
    hazards[a].peakHour - hazards[b].peakHour);
  const coverage = ids.map(id => hazards[id].availableHours);
  const status = Math.max(...coverage) === 0 ? 'unavailable'
    : ids.some(id => hazards[id].missing.length) ? 'partial' : 'complete';
  const severity = active.length ? hazards[active[0]].severity : status === 'unavailable' ? 'unknown' : 'low';
  const briefing = active.map(id => {
    const hour = timeline[hazards[id].peakHour];
    return { id, from: hour.from, until: hour.until, precaution: rules[id].precaution, guidance: rules[id].guidance };
  });
  return {
    ...base, status, timezone, asOf, severity, hazards, timeline,
    primary: active[0] ?? null, briefing, impacts: impactGraph(active, rules),
  };
}
