import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INDIA_ML_ENVELOPE,
  REGIONAL_PROFILES_META,
  buildLocationSnapshot,
  getDominantHazard,
  locationCoordKey,
  rankComparisonRows,
  resolveEstimatedTier,
} from '../../client/src/utils/mapIntelligence.js';

test('Phase 8 defines India ML envelope and all 4 regional climate pilot profiles', () => {
  assert.deepEqual(INDIA_ML_ENVELOPE.bounds, [[6, 68], [38, 98]]);
  assert.equal(REGIONAL_PROFILES_META.length, 4);
  assert.deepEqual(
    REGIONAL_PROFILES_META.map((p) => p.name),
    ['Kochi', 'Shimla', 'New Delhi', 'Jaisalmer']
  );
  for (const pilot of REGIONAL_PROFILES_META) {
    assert.equal(pilot.radiusKm, 10);
    assert.ok(pilot.latitude > 6 && pilot.latitude < 38);
    assert.ok(pilot.longitude > 68 && pilot.longitude < 98);
  }
});

test('resolveEstimatedTier takes peak signal across global tier, regional severity, and hybrid ML', () => {
  const low = resolveEstimatedTier({
    overallTier: { name: 'Green' },
    regional: { severity: 'low' },
    hybrid: { combinedSeverity: 'low' },
  });
  assert.equal(low.key, 'low');

  const regionalSpike = resolveEstimatedTier({
    overallTier: { name: 'Green' },
    regional: { severity: 'elevated' },
    hybrid: { combinedSeverity: 'moderate' },
  });
  assert.equal(regionalSpike.key, 'elevated');
  assert.equal(regionalSpike.label, 'Elevated');

  const mlSpike = resolveEstimatedTier({
    overallTier: { name: 'Yellow' },
    regional: { severity: 'moderate' },
    hybrid: { combinedSeverity: 'high' },
  });
  assert.equal(mlSpike.key, 'high');
  assert.ok(mlSpike.radiusMeters > regionalSpike.radiusMeters);
});

test('getDominantHazard prioritizes scored hazards then regional rule severity', () => {
  const floodTop = getDominantHazard({
    overallScore: 64,
    riskScores: { heatwave: 20, flood: 64, storm: 35 },
  });
  assert.equal(floodTop.name, 'Flood / Rain');
  assert.equal(floodTop.score, 64);

  const regionalTop = getDominantHazard({
    overallScore: 0,
    riskScores: { heatwave: 0, flood: 0 },
    regional: {
      hazards: {
        waterlogging: { name: 'Urban waterlogging', severity: 'elevated' },
        rain: { name: 'Rainfall intensity', severity: 'low' },
      },
    },
  });
  assert.equal(regionalTop.name, 'Urban waterlogging');
  assert.equal(regionalTop.source, 'regional');
});

test('buildLocationSnapshot & rankComparisonRows compare multi-location severity accurately', () => {
  const kochiLoc = { name: 'Kochi', admin1: 'Kerala', country: 'India', country_code: 'IN', latitude: 9.9312, longitude: 76.2673 };
  const delhiLoc = { name: 'New Delhi', admin1: 'Delhi', country: 'India', country_code: 'IN', latitude: 28.6139, longitude: 77.209 };

  assert.equal(locationCoordKey(kochiLoc), '9.931,76.267');

  const kochiSnap = buildLocationSnapshot(
    kochiLoc,
    {
      overallScore: 55,
      overallTier: { name: 'Orange' },
      riskScores: { flood: 55, storm: 30 },
      regional: { profile: { name: 'Kochi', type: 'coastal' }, severity: 'elevated' },
      hybrid: { available: true, sixHourRainfall: { probability: 0.72 }, combinedSeverity: 'elevated' },
      hazards: [{ id: '1' }, { id: '2' }],
      officialWarnings: [{ title: 'Heavy rain' }],
    },
    { isActive: false }
  );

  const delhiSnap = buildLocationSnapshot(
    delhiLoc,
    {
      overallScore: 10,
      overallTier: { name: 'Green' },
      riskScores: { heatwave: 10 },
      regional: { profile: { name: 'New Delhi', type: 'urban' }, severity: 'low' },
      hybrid: { available: true, sixHourRainfall: { probability: 0.04 }, combinedSeverity: 'low' },
      hazards: [],
      officialWarnings: [],
    },
    { isActive: true }
  );

  const ranked = rankComparisonRows([delhiSnap, kochiSnap]);
  assert.equal(ranked[0].name, 'Kochi');
  assert.equal(ranked[0].tierKey, 'elevated');
  assert.equal(ranked[0].reportedCount, 2);
  assert.equal(ranked[0].warningsCount, 1);
  assert.equal(ranked[1].name, 'New Delhi');
});
