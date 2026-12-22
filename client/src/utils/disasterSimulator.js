/**
 * Phase 7 — Advanced Disaster Simulator Engine (Deterministic & 100% Offline-Safe)
 *
 * Operates strictly on synthetic environmental parameters supplied by the user or
 * preset disaster scenarios. Never reads or mutates live API telemetry, saved
 * observations (`weather_ml.db`), or Python ML training archives.
 */

export const SEVERITY_ORDER = ['low', 'moderate', 'elevated', 'high'];

export const SIMULATOR_PRESETS = [
  {
    id: 'coastal-cloudburst',
    name: 'Coastal monsoon burst',
    subtitle: 'Intense concentrated rainfall & tidal drainage pressure',
    inputs: {
      rainfall24h: 260,
      distribution: 'concentrated',
      temperature: 29,
      humidity: 92,
      wind: 68,
      windGust: 92,
    },
  },
  {
    id: 'himalayan-deluge',
    name: 'Himalayan steep deluge',
    subtitle: 'Sustained 24h soaking rainfall saturating mountain slopes',
    inputs: {
      rainfall24h: 210,
      distribution: 'uniform',
      temperature: 14,
      humidity: 96,
      wind: 48,
      windGust: 72,
    },
  },
  {
    id: 'urban-heatwave',
    name: 'Urban extreme heatwave',
    subtitle: 'Dry extreme thermal load with urban night heat retention',
    inputs: {
      rainfall24h: 0,
      distribution: 'uniform',
      temperature: 46,
      humidity: 22,
      wind: 16,
      windGust: 24,
    },
  },
  {
    id: 'arid-dust-squall',
    name: 'Arid dust & wind squall',
    subtitle: 'Gale-force dry gusts lofting loose desert dust',
    inputs: {
      rainfall24h: 0,
      distribution: 'uniform',
      temperature: 43,
      humidity: 14,
      wind: 82,
      windGust: 108,
    },
  },
];

// Concentrated 24h bell-core storm profile normalized to sum to 1.0 (~78% in peak 4h core)
const CONCENTRATED_WEIGHTS = [
  0.005, 0.008, 0.012, 0.02, 0.035, 0.12, 0.28, 0.26, 0.12, 0.05, 0.03, 0.02,
  0.012, 0.008, 0.005, 0.004, 0.003, 0.002, 0.002, 0.001, 0.001, 0.001, 0.0005, 0.0005,
];

/**
 * Split total 24-hour rainfall into 24 hourly buckets according to uniform or
 * concentrated storm distribution.
 */
export function distributeRainfall24h(totalMm = 0, distribution = 'uniform') {
  const total = Math.max(0, Number.isFinite(totalMm) ? totalMm : 0);
  if (total === 0) {
    return {
      hourlyRain: Array(24).fill(0),
      peakHourRain: 0,
      peak6hRain: 0,
      total24hRain: 0,
    };
  }

  const hourlyRain =
    distribution === 'concentrated'
      ? CONCENTRATED_WEIGHTS.map((w) => Number((total * w).toFixed(2)))
      : Array.from({ length: 24 }, () => Number((total / 24).toFixed(2)));

  let peak6hRain = 0;
  for (let i = 0; i <= 18; i++) {
    let win = 0;
    for (let j = 0; j < 6; j++) win += hourlyRain[i + j];
    if (win > peak6hRain) peak6hRain = win;
  }

  return {
    hourlyRain,
    peakHourRain: Number(Math.max(...hourlyRain).toFixed(1)),
    peak6hRain: Number(peak6hRain.toFixed(1)),
    total24hRain: Number(total.toFixed(1)),
  };
}

export function computeHeatIndexC(tempC, humidity) {
  if (tempC < 27) return tempC;
  const tf = (tempC * 9) / 5 + 32;
  const hiF =
    -42.379 +
    2.04901523 * tf +
    10.14333127 * humidity -
    0.22475541 * tf * humidity -
    0.00683783 * tf * tf -
    0.05481717 * humidity * humidity +
    0.00122874 * tf * tf * humidity +
    0.00085282 * tf * humidity * humidity -
    0.00000199 * tf * tf * humidity * humidity;
  return (hiF - 32) * (5 / 9);
}

const REGION_PROFILES = [
  {
    id: 'kochi',
    name: 'Kochi',
    terrain: 'Coastal',
    exposureNote: 'Low-lying backwaters and flat coastal basins drain slowly under burst rain.',
    rules: {
      rain: { name: 'Rainfall intensity', thresholds: { rain: [5, 15, 30], rain6: [20, 45, 80], rain24: [35, 64.5, 115.6] } },
      waterlogging: { name: 'Coastal waterlogging', thresholds: { rain: [5, 12, 25], rain6: [15, 35, 65], rain24: [30, 60, 120] } },
      heat: { name: 'Humid heat stress', thresholds: { effectiveTemp: [34, 38, 43] } },
      wind: { name: 'Coastal squall wind', thresholds: { wind: [30, 50, 75], gust: [50, 70, 90] } },
    },
    cascades: {
      waterlogging: ['Intense rainfall', 'Tidal drainage lock', 'Backwater overflow', 'Arterial road submergence'],
      rain: ['Cloudburst inflow', 'Stormwater surcharge', 'Low-lying neighborhood inundation'],
      wind: ['Coastal squall', 'Power line swaying & tree fall', 'Feeder outage risk'],
      heat: ['High dew point + warmth', 'Reduced evaporative cooling', 'Heat exhaustion risk'],
    },
    recommendations: {
      waterlogging: 'Avoid low coastal stretches and canals; keep ground-floor power breakers ready to isolate.',
      rain: 'Postpone non-essential coastal highway travel during peak 6-hour burst periods.',
      wind: 'Secure loose harbour/rooftop gear and suspend small-craft coastal trips.',
      heat: 'Schedule outdoor shifts before 10:30 AM and hydrate with electrolytes despite overcast cloud.',
    },
  },
  {
    id: 'shimla',
    name: 'Shimla',
    terrain: 'Himalayan',
    exposureNote: 'Steep hill gradients saturate rapidly under persistent rainfall and face freeze-slip below 2 °C.',
    rules: {
      rain: { name: 'Mountain rainfall', thresholds: { rain: [5, 15, 30], rain6: [20, 45, 80], rain24: [35, 64.5, 115.6] } },
      slope: { name: 'Slope instability', thresholds: { rain6: [20, 40, 70], rain24: [40, 75, 125] } },
      snow: { name: 'Freezing precipitation', thresholds: { coldWet: [1, 2, 3] } },
      wind: { name: 'Ridge wind hazard', thresholds: { wind: [30, 50, 75], gust: [50, 70, 90] } },
    },
    cascades: {
      slope: ['Sustained rainfall', 'Soil pore saturation', 'Cut-slope slippage', 'Hill highway blockage'],
      rain: ['Steep runoff acceleration', 'Nullah flash surge', 'Culvert washout risk'],
      snow: ['Sub-2 °C moisture', 'Black ice & wet snow accumulation', 'Steep gradient traction loss'],
      wind: ['Ridge turbulence', 'Conifer limb drop', 'Overhead utility line disruption'],
    },
    recommendations: {
      slope: 'Avoid hillside parking, toe walls, and mountain ghats during sustained or concentrated totals >40 mm.',
      rain: 'Monitor steep drainage nullahs and delay hill transit until slope runoff stabilizes.',
      snow: 'Use snow chains/traction gear on mountain roads; prepare backup heating.',
      wind: 'Stay clear of tall deodar/pine stands along exposed ridgelines.',
    },
  },
  {
    id: 'new_delhi',
    name: 'New Delhi',
    terrain: 'Urban',
    exposureNote: 'Impervious pavement concentrates short rain bursts in underpasses and amplifies daytime heat (+1.5 °C UHI bias).',
    rules: {
      rain: { name: 'Urban downpour', thresholds: { rain: [5, 15, 30], rain6: [20, 45, 80], rain24: [35, 64.5, 115.6] } },
      waterlogging: { name: 'Underpass waterlogging', thresholds: { rain: [5, 10, 20], rain6: [15, 30, 60], rain24: [35, 60, 120] } },
      heat: { name: 'Urban heat island stress', thresholds: { effectiveTemp: [35, 40, 45] } },
      wind: { name: 'Urban wind gust', thresholds: { wind: [30, 50, 75], gust: [50, 70, 90] } },
    },
    cascades: {
      waterlogging: ['Impervious runoff surge', 'Storm drain capacity exceedance', 'Underpass submergence', 'Gridlock & transit delay'],
      rain: ['Flash pooling', 'Traffic corridor slowing', 'Delayed emergency response'],
      heat: ['Asphalt heat storage', 'High peak heat index', 'Grid cooling spike & heatstroke risk'],
      wind: ['High-rise channeling gusts', 'Signage & scaffolding loosening', 'Metro feeder disruption'],
    },
    recommendations: {
      waterlogging: 'Reroute away from sunken underpasses and flyover dip sections; never drive through stalled water.',
      rain: 'Expect slower arterial transit; keep emergency phone battery charged during storm spikes.',
      heat: 'Enforce midday heat shelter protocols between 12 PM and 4 PM; check vulnerable residents.',
      wind: 'Move vehicles away from temporary hoardings, glass facades, and shallow-rooted avenue trees.',
    },
  },
  {
    id: 'jaisalmer',
    name: 'Jaisalmer',
    terrain: 'Arid',
    exposureNote: 'Compacted desert crust sheds intense bursts rapidly while dry winds below 35% RH loft thick dust.',
    rules: {
      runoff: { name: 'Arid flash runoff', thresholds: { rain: [5, 15, 25], rain6: [15, 35, 60], rain24: [25, 45, 85] } },
      dust: { name: 'Dust storm potential', thresholds: { dustWind: [30, 50, 75] } },
      heat: { name: 'Desert heatwave', thresholds: { effectiveTemp: [36, 41, 45] } },
      wind: { name: 'Gale wind stress', thresholds: { wind: [30, 50, 75], gust: [50, 70, 90] } },
    },
    cascades: {
      dust: ['Dry soil + >30 km/h wind', 'Blowing desert dust wall', 'Severe visibility drop', 'Highway closure'],
      runoff: ['Hardpan crust rejection', 'Sheet wash across wadis', 'Low causeway inundation'],
      heat: ['Intense dry solar radiation', 'Rapid dehydration load', 'Outdoor work stoppage'],
      wind: ['Unobstructed desert fetch', 'Sand-drifted corridors & solar array stress', 'Power distribution trip'],
    },
    recommendations: {
      dust: 'Pull safely off desert highways with lights off if visibility drops; seal windows and use particulate masks.',
      runoff: 'Never cross dry riverbeds (nalas/causeways) immediately after concentrated desert downpours.',
      heat: 'Suspend unshaded daytime fieldwork above 41 °C; maintain 4L+/day water reserves.',
      wind: 'Anchor temporary encampments and solar installations before gust fronts arrive.',
    },
  },
];

function evaluateThresholdRank(factors, thresholds) {
  let rank = 0;
  let trigger = null;
  for (const [field, cuts] of Object.entries(thresholds)) {
    const val = factors[field];
    if (!Number.isFinite(val)) continue;
    const hit = cuts.filter((cut) => val >= cut).length;
    if (hit > rank) {
      rank = hit;
      trigger = { field, value: Number(val.toFixed(1)), threshold: cuts[rank - 1] };
    }
  }
  return { rank, trigger };
}

/**
 * Evaluate synthetic environmental inputs simultaneously across all 4 India regional
 * profiles without touching live feeds or stored ML data.
 */
export function simulateAllRegions(inputs) {
  const rainfall24h = Math.max(0, Math.min(500, Number(inputs.rainfall24h) || 0));
  const distribution = inputs.distribution === 'concentrated' ? 'concentrated' : 'uniform';
  const rawTemp = Number(inputs.temperature);
  const rawHumidity = Number(inputs.humidity);
  const temperature = Math.max(-10, Math.min(55, Number.isFinite(rawTemp) ? rawTemp : 25));
  const humidity = Math.max(0, Math.min(100, Number.isFinite(rawHumidity) ? rawHumidity : 60));
  const wind = Math.max(0, Math.min(200, Number(inputs.wind) || 0));
  const windGust = Math.max(wind, Math.min(250, Number(inputs.windGust) || Math.round(wind * 1.35)));

  const rainProfile = distributeRainfall24h(rainfall24h, distribution);
  const heatIndex = computeHeatIndexC(temperature, humidity);

  const regions = REGION_PROFILES.map((region) => {
    const uhiOffset = region.id === 'new_delhi' ? 1.5 : 0;
    const effectiveTemp = Math.max(temperature + uhiOffset, heatIndex + (region.id === 'new_delhi' ? 1.0 : 0));
    const isColdWet = temperature <= 2 && rainfall24h > 0 ? (rainfall24h >= 50 ? 3 : rainfall24h >= 15 ? 2 : 1) : 0;
    const dustActive = humidity <= 35 && rainfall24h < 2;

    const factors = {
      rain: rainProfile.peakHourRain,
      rain6: rainProfile.peak6hRain,
      rain24: rainProfile.total24hRain,
      wind,
      gust: windGust,
      effectiveTemp: Number(effectiveTemp.toFixed(1)),
      coldWet: isColdWet,
      dustWind: dustActive ? Math.max(wind, windGust * 0.85) : 0,
    };

    const hazards = [];
    let maxRank = 0;
    let totalScorePoints = 0;

    for (const [id, rule] of Object.entries(region.rules)) {
      const { rank, trigger } = evaluateThresholdRank(factors, rule.thresholds);
      const sev = SEVERITY_ORDER[rank];
      if (rank > maxRank) maxRank = rank;
      // Compute rule-level score contribution (0..100 scale per hazard)
      const ruleScore = rank === 0
        ? Math.round((rainfall24h > 0 && id.includes('rain') ? Math.min(20, rainfall24h * 0.4) : 0))
        : Math.min(100, rank * 28 + (trigger ? Math.min(16, Math.round(((trigger.value - trigger.threshold) / Math.max(1, trigger.threshold)) * 16)) : 0));
      totalScorePoints = Math.max(totalScorePoints, ruleScore);

      hazards.push({
        id,
        name: rule.name,
        severity: sev,
        rank,
        score: ruleScore,
        trigger,
        cascade: rank > 0 ? region.cascades[id] || [] : [],
        recommendation: rank > 0 ? region.recommendations[id] || null : null,
      });
    }

    const activeHazards = hazards.filter((h) => h.rank > 0).sort((a, b) => b.rank - a.rank || b.score - a.score);
    const multiHazardBoost = activeHazards.length > 1 ? Math.min(12, (activeHazards.length - 1) * 5) : 0;
    const compositeScore = Math.min(100, totalScorePoints + (maxRank > 0 ? multiHazardBoost : 0));

    return {
      id: region.id,
      name: region.name,
      terrain: region.terrain,
      exposureNote: region.exposureNote,
      compositeScore,
      overallSeverity: SEVERITY_ORDER[maxRank],
      effectiveTemp: factors.effectiveTemp,
      hazards,
      activeHazards,
      cascades: activeHazards.map((h) => ({ hazard: h.name, severity: h.severity, steps: h.cascade })),
      recommendations: activeHazards.map((h) => ({ hazard: h.name, severity: h.severity, action: h.recommendation })).filter((r) => r.action),
    };
  });

  return {
    mode: 'offline-isolated-simulation',
    rainProfile,
    heatIndex: Number(heatIndex.toFixed(1)),
    regions,
  };
}
