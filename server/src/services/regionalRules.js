// Experimental thresholds in canonical units, ordered moderate / elevated / high.
// See REGIONAL_INTELLIGENCE.md for the measurement windows and limitations.
const nws = 'https://www.weather.gov/safety/';
const flood = nws + 'flood-during';
const avoidWater = 'Avoid flooded roads and paths. Choose another route if water covers the road.';
const rainfall = { rain: [5, 15, 30], rain6: [20, 45, 80], rain24: [35, 64.5, 115.6] };
const winds = { wind: [30, 50, 75], gust: [50, 70, 90] };

const common = {
  rain: {
    name: 'Rainfall intensity and accumulation', thresholds: rainfall,
    path: ['Rainfall', 'Surface runoff', 'Travel delays'],
    precaution: avoidWater, guidance: flood,
  },
  heat: {
    name: 'Heat stress', thresholds: { temperature: [35, 40, 45], apparent: [35, 40, 45], hotHours: [3, 5, 6] },
    path: ['Prolonged or intense heat', 'Increased heat exposure', 'Heat-related illness'],
    precaution: 'Move strenuous outdoor activities to cooler hours and take breaks in a cool place.',
    guidance: nws + 'heat-during',
  },
  wind: {
    name: 'Strong wind', thresholds: winds,
    path: ['Strong wind', 'Falling branches or debris', 'Travel disruption'],
    precaution: 'Seek shelter in a sturdy building during high winds. Stay away from fallen power lines.',
    guidance: nws + 'wind-during',
  },
  storm: {
    name: 'Thunderstorms', requires: ['code'], thresholds: { gust: [50, 70, 90] },
    path: ['Thunderstorm conditions', 'Lightning exposure', 'Outdoor activity disruption'],
    precaution: 'If you hear thunder, go inside a substantial building or an enclosed hard-topped vehicle.',
    guidance: nws + 'lightning-tips',
  },
};

const local = {
  coastal: {
    waterlogging: {
      name: 'Coastal waterlogging potential', thresholds: { rain: [5, 12, 25], rain6: [15, 35, 65], rain24: [30, 60, 120] },
      path: ['Rainfall', 'Slow drainage in low-lying areas', 'Waterlogging', 'Access disruption'],
      precaution: avoidWater, guidance: flood,
    },
  },
  urban: {
    waterlogging: {
      name: 'Urban waterlogging potential', thresholds: { rain: [5, 10, 20], rain6: [15, 30, 60], rain24: [35, 60, 120] },
      path: ['Rainfall', 'Drainage overload', 'Street waterlogging', 'Traffic disruption'],
      precaution: 'Avoid waterlogged underpasses. Never drive through standing floodwater.', guidance: flood,
    },
  },
  mountain: {
    slope: {
      name: 'Rain-related slope instability potential', thresholds: { rain6: [20, 40, 70], rain24: [40, 75, 125] },
      path: ['Sustained rainfall', 'Soil saturation', 'Slope instability', 'Road disruption'],
      precaution: 'Check local landslide advisories and road closures before travelling near steep slopes.',
      guidance: 'https://www.usgs.gov/programs/landslide-hazards/how-do-i-prepare-a-landslide',
    },
    snow: {
      name: 'Snow disruption', requires: ['temperature'], thresholds: { snow: [2, 10, 25] },
      path: ['Snowfall near freezing', 'Slippery mountain roads', 'Access disruption'],
      precaution: 'Check road conditions before travel and seek shelter during severe snow.',
      guidance: nws + 'winter-during',
    },
  },
  arid: {
    dust: {
      name: 'Dust exposure potential', requires: ['humidity', 'rain'], thresholds: winds,
      path: ['Dry, windy conditions', 'Blowing dust', 'Reduced visibility', 'Travel disruption'],
      precaution: 'If dust begins blowing, move indoors and close windows.',
      guidance: nws + 'wind-during',
    },
    runoff: {
      name: 'Rapid runoff potential', thresholds: { rain: [5, 15, 25], rain6: [15, 35, 60] },
      path: ['Intense rainfall', 'Rapid surface runoff', 'Water across low crossings'],
      precaution: avoidWater, guidance: flood,
    },
  },
};

export const levels = ['low', 'moderate', 'elevated', 'high'];

// Outside the four reviewed areas, make the exposure assumptions explicit.
// Grid elevation only enables the conditional slope check.
const india = {
  waterlogging: { ...local.urban.waterlogging, name: 'Waterlogging in built-up low spots' },
  dust: { ...local.arid.dust, name: 'Blowing dust on dry, exposed ground' },
  snow: { ...local.mountain.snow, path: ['Snowfall near freezing', 'Slippery roads', 'Travel delays'] },
};

export function rulesFor(type) {
  if (type === 'india-highland') {
    return { ...common, ...india, slope: { ...local.mountain.slope, name: 'Rain exposure on steep slopes' } };
  }
  if (type === 'india') return { ...common, ...india };
  return { ...common, ...local[type] };
}

function accumulatedRain(hours) {
  if (hours.some(h => h.rain == null)) return null;
  return Number(hours.reduce((total, h) => total + h.rain, 0).toFixed(3));
}

export function factorsAt(hours, i) {
  const h = hours[i];
  const recent = hours.slice(i - 5, i + 1);
  let hotHours = 0;
  for (const point of recent.slice().reverse()) {
    if (point.apparent == null || point.temperature == null) {
      hotHours = null;
      break;
    }
    if (Math.max(point.apparent, point.temperature) < 35) break;
    hotHours++;
  }
  return {
    ...h, hotHours,
    rain6: accumulatedRain(recent),
    rain24: accumulatedRain(hours.slice(i - 23, i + 1)),
  };
}

export function evaluateRule(id, rule, factors) {
  const inputs = [...Object.keys(rule.thresholds), ...(rule.requires ?? [])];
  const missing = inputs.filter(key => !Number.isFinite(factors[key]));
  const unknown = { severity: 'unknown', missing };
  // A gate is mandatory. A known threshold crossing can still establish a
  // lower bound when another measurement (e.g. earlier rain) is missing.
  if (rule.requires?.some(key => missing.includes(key))) return unknown;

  let rank = 0;
  let trigger = null;
  for (const [field, cuts] of Object.entries(rule.thresholds)) {
    if (missing.includes(field)) continue;
    const candidate = cuts.filter(limit => factors[field] >= limit).length;
    if (candidate > rank) {
      rank = candidate;
      trigger = { field, value: factors[field], threshold: cuts[rank - 1] };
    }
  }
  const low = missing.length ? unknown : { severity: 'low' };
  if (id === 'storm') {
    // WMO 95 means thunderstorms, 96 and 99 include hail.
    const storm = { 95: 1, 96: 2, 99: 3 }[factors.code];
    if (!storm) return low;
    if (storm >= rank) {
      trigger = { field: 'code', value: factors.code };
      rank = storm;
    }
  }
  if (id === 'snow' && factors.temperature > 2) return low;
  if (id === 'dust' && (factors.humidity > 35 || factors.rain > 0)) return low;
  if (!trigger) return low;
  return { severity: levels[rank], trigger, ...(missing.length && { missing }) };
}
