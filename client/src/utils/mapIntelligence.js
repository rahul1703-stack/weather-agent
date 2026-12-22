/**
 * Phase 8 — Map & Saved Location Intelligence Utilities
 *
 * Pure helpers separating weather-derived / ML-estimated hazard zones from
 * reported disaster feeds, defining India regional pilot profiles & coverage
 * layers, and normalizing multi-location hazard comparison rows.
 */

export const INDIA_ML_ENVELOPE = {
  bounds: [
    [6, 68],
    [38, 98],
  ],
  label: 'SkyGuard ML (india-v2) coverage bounds (6..38°N, 68..98°E)',
};

export const REGIONAL_PROFILES_META = [
  {
    id: 'kochi',
    name: 'Kochi',
    type: 'coastal',
    country: 'India',
    country_code: 'IN',
    admin1: 'Kerala',
    latitude: 9.9312,
    longitude: 76.2673,
    radiusKm: 10,
    color: '#0ea5e9',
    exposure: 'Low-lying coastal areas can drain slowly during heavy rain.',
  },
  {
    id: 'shimla',
    name: 'Shimla',
    type: 'mountain',
    country: 'India',
    country_code: 'IN',
    admin1: 'Himachal Pradesh',
    latitude: 31.1048,
    longitude: 77.1734,
    radiusKm: 10,
    color: '#14b8a6',
    exposure: 'Steep slopes and mountain roads can be sensitive to sustained rain and snow.',
  },
  {
    id: 'new_delhi',
    name: 'New Delhi',
    type: 'urban',
    country: 'India',
    country_code: 'IN',
    admin1: 'Delhi',
    latitude: 28.6139,
    longitude: 77.209,
    radiusKm: 10,
    color: '#f59e0b',
    exposure: 'Dense development and paved surfaces can concentrate runoff and retain heat.',
  },
  {
    id: 'jaisalmer',
    name: 'Jaisalmer',
    type: 'arid',
    country: 'India',
    country_code: 'IN',
    admin1: 'Rajasthan',
    latitude: 26.9157,
    longitude: 70.9083,
    radiusKm: 10,
    color: '#eab308',
    exposure: 'Dry exposed ground can contribute to blowing dust when winds rise.',
  },
];

export const ESTIMATED_TIER_STYLES = {
  low: {
    key: 'low',
    label: 'Low',
    color: '#22c55e',
    fillOpacity: 0.14,
    radiusMeters: 28000,
    rank: 1,
  },
  moderate: {
    key: 'moderate',
    label: 'Moderate',
    color: '#eab308',
    fillOpacity: 0.2,
    radiusMeters: 40000,
    rank: 2,
  },
  elevated: {
    key: 'elevated',
    label: 'Elevated',
    color: '#f97316',
    fillOpacity: 0.26,
    radiusMeters: 54000,
    rank: 3,
  },
  high: {
    key: 'high',
    label: 'High',
    color: '#ef4444',
    fillOpacity: 0.32,
    radiusMeters: 70000,
    rank: 4,
  },
  unknown: {
    key: 'unknown',
    label: 'Unknown',
    color: '#64748b',
    fillOpacity: 0.12,
    radiusMeters: 24000,
    rank: 0,
  },
};

export const ESTIMATED_LEGEND_ITEMS = [
  { key: 'low', label: 'Low', color: '#22c55e' },
  { key: 'moderate', label: 'Moderate', color: '#eab308' },
  { key: 'elevated', label: 'Elevated', color: '#f97316' },
  { key: 'high', label: 'High', color: '#ef4444' },
];

const TIER_NAME_MAP = {
  green: 'low',
  low: 'low',
  yellow: 'moderate',
  moderate: 'moderate',
  orange: 'elevated',
  elevated: 'elevated',
  red: 'high',
  high: 'high',
};

const SCORE_HAZARD_LABELS = {
  heatwave: 'Heatwave',
  wildfire: 'Wildfire',
  flood: 'Flood / Rain',
  storm: 'Storm / Wind',
  cyclone: 'Cyclone',
  seismic: 'Seismic',
};

const REGIONAL_SEVERITY_RANK = {
  unknown: 0,
  low: 1,
  moderate: 2,
  elevated: 3,
  high: 4,
};

/**
 * Resolve a unified estimated severity key (`low` | `moderate` | `elevated` | `high` | `unknown`)
 * across global risk tiers, regional profile rules, and hybrid ML output.
 */
export function resolveEstimatedTier(hazardData) {
  if (!hazardData) return ESTIMATED_TIER_STYLES.unknown;

  const baseKey =
    TIER_NAME_MAP[String(hazardData.overallTier?.name || '').toLowerCase()] || 'unknown';
  const regKey =
    TIER_NAME_MAP[String(hazardData.regional?.severity || '').toLowerCase()] || 'unknown';
  const hybridKey =
    TIER_NAME_MAP[String(hazardData.hybrid?.combinedSeverity || '').toLowerCase()] || 'unknown';

  const bestKey = [baseKey, regKey, hybridKey].reduce((best, candidate) => {
    const cRank = ESTIMATED_TIER_STYLES[candidate]?.rank ?? 0;
    const bRank = ESTIMATED_TIER_STYLES[best]?.rank ?? 0;
    return cRank > bRank ? candidate : best;
  }, 'unknown');

  return ESTIMATED_TIER_STYLES[bestKey] || ESTIMATED_TIER_STYLES.unknown;
}

/**
 * Identify the highest-signal computed weather/regional hazard for a location snapshot.
 */
export function getDominantHazard(hazardData) {
  if (!hazardData) return { name: 'Unavailable', score: null, source: null };

  const scores = hazardData.riskScores || {};
  let topScoreKey = null;
  let topScore = -1;

  for (const [key, value] of Object.entries(scores)) {
    if (Number.isFinite(value) && value > topScore) {
      topScore = value;
      topScoreKey = key;
    }
  }

  if (topScoreKey && topScore > 0) {
    return {
      name: SCORE_HAZARD_LABELS[topScoreKey] || topScoreKey,
      score: Math.round(topScore),
      source: 'score',
    };
  }

  const regionalHazards = Object.values(hazardData.regional?.hazards || {});
  let topRegional = null;
  let topRank = 0;

  for (const rule of regionalHazards) {
    const rank = REGIONAL_SEVERITY_RANK[String(rule?.severity || 'unknown').toLowerCase()] ?? 0;
    if (rank > topRank) {
      topRank = rank;
      topRegional = rule;
    }
  }

  if (topRegional && topRank >= 2) {
    return {
      name: topRegional.name || 'Regional exposure',
      score: topScore >= 0 ? Math.round(topScore) : null,
      source: 'regional',
      severity: topRegional.severity,
    };
  }

  return {
    name: topScore >= 0 ? 'Minimal weather threat' : 'Unavailable',
    score: topScore >= 0 ? Math.round(topScore) : null,
    source: 'baseline',
  };
}

export function locationCoordKey(loc) {
  if (!loc || !Number.isFinite(Number(loc.latitude)) || !Number.isFinite(Number(loc.longitude))) {
    return '';
  }
  return `${Number(loc.latitude).toFixed(3)},${Number(loc.longitude).toFixed(3)}`;
}

/**
 * Normalize an active or saved location and its `/api/hazards` query result into
 * a deterministic comparison snapshot for MapView and SavedView.
 */
export function buildLocationSnapshot(location, hazardData, state = {}) {
  const tier = resolveEstimatedTier(hazardData);
  const dominant = getDominantHazard(hazardData);
  const rain6hProb = hazardData?.hybrid?.sixHourRainfall?.probability;
  const reportedCount = Array.isArray(hazardData?.hazards) ? hazardData.hazards.length : 0;
  const warningsCount = Array.isArray(hazardData?.officialWarnings)
    ? hazardData.officialWarnings.length
    : 0;

  return {
    key: locationCoordKey(location),
    location,
    name: location?.name || hazardData?.regional?.profile?.name || 'Pinned location',
    subtitle: [location?.admin1, location?.country].filter(Boolean).join(', '),
    latitude: Number(location?.latitude),
    longitude: Number(location?.longitude),
    countryCode: location?.country_code || '',
    overallScore: Number.isFinite(hazardData?.overallScore)
      ? Math.round(hazardData.overallScore)
      : null,
    tierKey: tier.key,
    tierLabel: tier.label,
    tierColor: tier.color,
    fillOpacity: tier.fillOpacity,
    radiusMeters: tier.radiusMeters,
    assessedAt: hazardData?.meta?.cachedAt,
    tierRank: tier.rank,
    dominantHazard: dominant.name,
    dominantScore: dominant.score,
    rain6hProb: Number.isFinite(rain6hProb) ? rain6hProb : null,
    mlAvailable: Boolean(hazardData?.hybrid?.available),
    regionalName: hazardData?.regional?.profile?.name || null,
    regionalType: hazardData?.regional?.profile?.type || 'general',
    regionalSeverity: hazardData?.regional?.severity || 'unknown',
    reportedCount,
    warningsCount,
    isActive: Boolean(state.isActive),
    isLoading: Boolean(state.isLoading),
    isError: Boolean(state.isError),
    fetched: Boolean(hazardData),
  };
}

/**
 * Sort monitored locations from highest hazard severity/score down to lowest.
 */
export function rankComparisonRows(rows = []) {
  return [...rows].sort((a, b) => {
    if ((b.tierRank ?? 0) !== (a.tierRank ?? 0)) return (b.tierRank ?? 0) - (a.tierRank ?? 0);
    if ((b.overallScore ?? -1) !== (a.overallScore ?? -1)) {
      return (b.overallScore ?? -1) - (a.overallScore ?? -1);
    }
    if ((b.rain6hProb ?? -1) !== (a.rain6hProb ?? -1)) {
      return (b.rain6hProb ?? -1) - (a.rain6hProb ?? -1);
    }
    if ((b.reportedCount ?? 0) !== (a.reportedCount ?? 0)) {
      return (b.reportedCount ?? 0) - (a.reportedCount ?? 0);
    }
    return a.isActive ? -1 : b.isActive ? 1 : 0;
  });
}
