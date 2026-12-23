import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import assistantRouter from '../src/routes/assistant.js';
import {
  buildGroundingContext,
  generateAssistantReply,
  getAssistantStatus,
} from '../src/services/assistantService.js';

test('rain grounding separates the forest, comparison and rules and rejects a third branch', async () => {
  const assessment = { hybrid: {
    available: true, agreement: 'aligned-dry',
    sixHourRainfall: { probability: 0.0035, randomForestProbability: 0.0035, logisticRegressionProbability: 0.09 },
    insights: [{ kind: 'ml-rainfall', title: '6h ML rainfall probability: <1%' }],
  } };
  const rain = buildGroundingContext({ assessment }).estimatedHazards.mlSixHourRain;
  assert.equal(rain.primaryModel, 'Random Forest');
  assert.equal(rain.probability, 0.0035);
  assert.equal(rain.randomForestProbability, undefined);
  assert.equal(rain.comparisonModel, 'Logistic Regression');
  assert.equal(rain.comparisonProbability, 0.09);
  assert.equal(rain.forestVsRegionalRules, 'aligned-dry');
  assert.deepEqual(rain.insights, []);
  let calls = 0;
  const result = await generateAssistantReply({
    assessment, message: 'What does the six-hour estimate mean?', apiKeys: { groq: 'mock' },
    fetchFn: async () => {
      const content = ++calls === 1 ? 'All three model branches agree.' : 'The chance is 0.35%.';
      return Response.json({ choices: [{ message: { content } }] });
    },
  });
  assert.equal(calls, 2);
  assert.equal(result.reply, 'The chance is 0.35%.');
});

test('fallback preserves small probabilities and never invents a missing comparison', async () => {
  const ask = probability => generateAssistantReply({
    message: 'Rain?', apiKeys: {}, userProfile: 'commuter',
    assessment: { hybrid: { available: true, sixHourRainfall: { probability } } },
  });
  const result = await ask(0.0035);
  assert.match(result.reply, /0\.35% chance of at least 1 mm/);
  assert.doesNotMatch(result.reply, /Logistic Regression|Conditions are calm/);
  assert.match((await ask(null)).reply, /estimate unavailable/);
  assert.match((await ask(0)).reply, /a 0% chance/);
});

test('getAssistantStatus reports provider availability without leaking key material', () => {
  const withKey = getAssistantStatus({ groq: 'gsk_secret_value_123', nvidia: '' });
  assert.equal(withKey.llmConfigured, true);
  assert.equal(withKey.primaryProvider, 'groq');
  assert.equal(JSON.stringify(withKey).includes('gsk_secret'), false);

  const withoutKey = getAssistantStatus({ groq: '', nvidia: '' });
  assert.equal(withoutKey.llmConfigured, false);
  assert.equal(withoutKey.primaryProvider, 'grounded-fallback');
  assert.ok(withoutKey.supportedLanguages.some((l) => l.code === 'ml'));
});

test('buildGroundingContext isolates live assessments from hypothetical simulations', () => {
  const liveCtx = buildGroundingContext({
    location: { name: 'Kochi', country_code: 'IN', latitude: 9.9312, longitude: 76.2673 },
    weather: { source: 'open-meteo', current: { temperature_2m: 29.4, relative_humidity_2m: 78 } },
    assessment: {
      overallScore: 22,
      overallTier: { name: 'Green', label: 'Low estimated risk' },
      regional: { profile: { name: 'Kochi', type: 'coastal', exposure: 'Slow drainage' }, severity: 'moderate' },
      hybrid: { available: true, version: 'india-v2', sixHourRainfall: { probability: 0.12 } },
      officialWarnings: [{ title: 'Heavy rain watch' }],
      hazards: [],
    },
    userProfile: 'commuter',
    mode: 'live',
  });

  assert.equal(liveCtx.mode, 'live');
  assert.equal(liveCtx.observedWeather.temperatureC, 29.4);
  assert.equal(liveCtx.estimatedHazards.mlSixHourRain.probability, 0.12);
  assert.deepEqual(liveCtx.officialAndReported.officialWarnings, ['Heavy rain watch']);
  assert.equal(liveCtx.userProfile.id, 'commuter');

  const simCtx = buildGroundingContext({
    mode: 'simulation',
    simulation: {
      inputs: { rainfall24h: 260, distribution: 'concentrated', temperature: 29 },
      rainProfile: { peakHourRain: 72.8, peak6hRain: 224.9, total24hRain: 260 },
      heatIndexC: 37.6,
      regions: [{ id: 'kochi', name: 'Kochi', type: 'coastal', overallScore: 100, overallSeverity: 'high', hazards: [], cascades: [], recommendations: [] }],
    },
  });
  assert.equal(simCtx.mode, 'simulation');
  assert.equal(simCtx.simulation.isHypothetical, true);
  assert.equal(simCtx.simulation.rainCurve.peakHourRainMm, 72.8);
});

test('generateAssistantReply grounds Groq requests and cascades across models on error', async () => {
  const seenModels = [];
  let sentSystemPrompt = '';
  const mockFetch = async (_url, init) => {
    const body = JSON.parse(init.body);
    seenModels.push(body.model);
    if (seenModels.length === 1) {
      return new Response(JSON.stringify({ error: { message: 'busy' } }), { status: 503 });
    }
    sentSystemPrompt = body.messages.map((m) => m.content).join('\n');
    return Response.json({
      choices: [{ message: { content: 'കേരളത്തിലെ കൊച്ചിയിൽ മഴ സാധ്യത 15% ആണ്.' } }],
    });
  };

  const out = await generateAssistantReply({
    message: 'Explain rainfall risk today',
    language: 'ml',
    userProfile: 'coastal_resident',
    location: { name: 'Kochi', country_code: 'IN', latitude: 9.9312, longitude: 76.2673 },
    weather: { source: 'open-meteo', current: { temperature_2m: 30, relative_humidity_2m: 74 } },
    assessment: {
      overallScore: 15,
      overallTier: { name: 'Green', label: 'Low estimated risk' },
      regional: { profile: { name: 'Kochi', type: 'coastal' }, severity: 'low' },
      hybrid: { available: true, sixHourRainfall: { probability: 0.15 } },
      officialWarnings: [],
      hazards: [],
    },
    apiKeys: { groq: 'test-key-only' },
    fetchFn: mockFetch,
  });

  assert.equal(seenModels.length, 2);
  assert.equal(out.llmUsed, true);
  assert.equal(out.provider, 'groq');
  assert.equal(out.language, 'ml');
  assert.ok(sentSystemPrompt.includes('Malayalam'));
  assert.ok(sentSystemPrompt.includes('"overallScore":15'));
});

test('generateAssistantReply falls back cleanly in Hindi & simulation mode when Groq is unavailable', async () => {
  const simFallback = await generateAssistantReply({
    message: 'Explain why Kochi reaches High severity',
    language: 'hi',
    mode: 'simulation',
    simulation: {
      inputs: { rainfall24h: 260, distribution: 'concentrated', temperature: 29, humidity: 92, wind: 68, windGust: 92 },
      rainProfile: { peakHourRain: 72.8, peak6hRain: 224.9, total24hRain: 260 },
      heatIndexC: 37.6,
      regions: [
        {
          name: 'Kochi',
          type: 'coastal',
          overallScore: 100,
          overallSeverity: 'high',
          hazards: [{ name: 'Rainfall intensity', severity: 'high', score: 100 }],
          cascades: [{ steps: ['Cloudburst inflow', 'Waterlogging'] }],
          recommendations: [{ hazard: 'Waterlogging', action: 'Avoid flooded underpasses.' }],
        },
      ],
    },
    apiKeys: { groq: '' },
  });

  assert.equal(simFallback.llmUsed, false);
  assert.equal(simFallback.provider, 'grounded-fallback');
  assert.equal(simFallback.language, 'hi');
  assert.ok(simFallback.reply.includes('सिमुलेशन'));
  assert.ok(simFallback.reply.includes('Kochi'));
  assert.ok(simFallback.reply.includes('72.8'));
});

test('POST /api/assistant/chat validates payloads and serves simulation requests', async t => {
  const app = express();
  app.use(express.json());
  app.use('/api/assistant', assistantRouter);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');

  const base = `http://127.0.0.1:${server.address().port}/api/assistant`;
  const statusRes = await fetch(`${base}/status`);
  assert.equal(statusRes.status, 200);
  const statusJson = await statusRes.json();
  assert.equal(statusJson.available, true);

  const emptyRes = await fetch(`${base}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: '   ' }),
  });
  assert.equal(emptyRes.status, 400);

  const longRes = await fetch(`${base}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'x'.repeat(1205) }),
  });
  assert.equal(longRes.status, 400);
});
