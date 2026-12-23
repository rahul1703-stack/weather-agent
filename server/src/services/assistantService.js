/**
 * Phase 9 — Grounded Generative AI Disaster Intelligence Assistant
 *
 * Uses Groq OpenAI-compatible chat completions (`GROQ_API_KEY`) strictly grounded
 * in verified weather observations, Phase 2–6 hazard/ML assessments, official
 * advisories, or Phase 7 synthetic simulation snapshots, with an automatic
 * deterministic multilingual fallback when the LLM API is unavailable.
 */

import { config } from '../config.js';
import { logger } from '../utils/logger.js';

const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
export const GROQ_CHAT_MODELS = [
  'openai/gpt-oss-120b',
  'qwen/qwen3.8-27b',
  'openai/gpt-oss-20b',
];

export const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English', nativeName: 'English' },
  { code: 'hi', label: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'ml', label: 'Malayalam', nativeName: 'മലയാളം' },
  { code: 'ta', label: 'Tamil', nativeName: 'தமிழ்' },
  { code: 'bn', label: 'Bengali', nativeName: 'বাংলা' },
  { code: 'es', label: 'Spanish', nativeName: 'Español' },
];

export const USER_PROFILES = [
  { id: 'general', label: 'General resident' },
  { id: 'commuter', label: 'Daily commuter' },
  { id: 'outdoor', label: 'Outdoor worker / traveler' },
  { id: 'heat_sensitive', label: 'Elderly / heat-sensitive' },
  { id: 'coastal_resident', label: 'Coastal / low-lying home' },
];

const FALLBACK_COPY = {
  en: {
    simBanner: 'Hypothetical disaster simulation explanation (isolated from live feeds & training archives):',
    liveBanner: 'Grounded live weather & hazard assessment:',
    officialLabel: 'Official advisories',
    noneOfficial: 'No active official government bulletins reported in this feed snapshot.',
    prepLabel: 'Preparedness actions',
    disclaimer: 'Weather/ML estimates support planning and do not replace official IMD/NDMA emergency directives.',
  },
  hi: {
    simBanner: 'काल्पनिक आपदा सिमुलेशन व्याख्या (लाइव डेटा से अलग):',
    liveBanner: 'वर्तमान मौसम और जोखिम आकलन पर आधारित जानकारी:',
    officialLabel: 'आधिकारिक चेतावनियाँ',
    noneOfficial: 'इस स्नैपशॉट में कोई सक्रिय आधिकारिक चेतावनी दर्ज नहीं है।',
    prepLabel: 'तैयारी और सुरक्षा सुझाव',
    disclaimer: 'मॉडल अनुमान केवल योजना के लिए हैं; आधिकारिक IMD/NDMA निर्देशों का पालन करें।',
  },
  ml: {
    simBanner: 'കൽപ്പിത ദുരന്ത സിമുലേഷൻ വിശദീകരണം (തത്സമയ ഡാറ്റയിൽ നിന്ന് വേറിട്ടത്):',
    liveBanner: 'നിലവിലെ കാലാവസ്ഥയും അപകട സാധ്യത വിലയിരുത്തലും:',
    officialLabel: 'ഔദ്യോഗിക മുന്നറിയിപ്പുകൾ',
    noneOfficial: 'നിലവിലെ ഫീഡിൽ സജീവമായ ഔദ്യോഗിക മുന്നറിയിപ്പുകൾ ഒന്നും രേഖപ്പെടുത്തിയിട്ടില്ല.',
    prepLabel: 'സുരക്ഷാ നിർദ്ദേശങ്ങൾ',
    disclaimer: 'മോഡൽ വിലയിരുത്തലുകൾ തയ്യാറെടുപ്പിനുള്ളതാണ്; ഔദ്യോഗിക IMD/NDMA നിർദ്ദേശങ്ങൾ പാലിക്കുക.',
  },
  ta: {
    simBanner: 'கற்பனை பேரிடர் சிமுலேஷன் விளக்கம் (நேரடி தரவிலிருந்து தனிமைப்படுத்தப்பட்டது):',
    liveBanner: 'தற்போதைய வானிலை மற்றும் ஆபத்து மதிப்பீடு:',
    officialLabel: 'அதிகாரப்பூர்வ எச்சரிக்கைகள்',
    noneOfficial: 'தற்போதைய தரவில் செயலில் உள்ள அதிகாரப்பூர்வ எச்சரிக்கைகள் இல்லை.',
    prepLabel: 'முன்னெச்சரிக்கை நடவடிக்கைகள்',
    disclaimer: 'மாதிரி கணிப்புகள் திட்டமிடலுக்கு மட்டுமே; அதிகாரப்பூர்வ IMD/NDMA வழிகாட்டுதல்களைப் பின்பற்றவும்.',
  },
  bn: {
    simBanner: 'কাল্পনিক দুর্যোগ সিমুলেশন ব্যাখ্যা (লাইভ ডেটা থেকে সম্পূর্ণ পৃথক):',
    liveBanner: 'বর্তমান আবহাওয়া ও ঝুঁকি মূল্যায়ন:',
    officialLabel: 'সরকারি সতর্কবার্তা',
    noneOfficial: 'এই স্ন্যাপশটে কোনো সক্রিয় সরকারি সতর্কবার্তা নেই।',
    prepLabel: 'প্রস্তুতি ও নিরাপত্তা পরামর্শ',
    disclaimer: 'মডেল পূর্বাভাস পরিকল্পনার জন্য; সর্বদা IMD/NDMA নির্দেশিকা অনুসরণ করুন।',
  },
  es: {
    simBanner: 'Explicación de simulación hipotética (aislada de datos en vivo y entrenamiento):',
    liveBanner: 'Evaluación meteorológica y de peligros basada en datos reales:',
    officialLabel: 'Avisos oficiales',
    noneOfficial: 'No hay boletines oficiales activos registrados en esta lectura.',
    prepLabel: 'Recomendaciones de preparación',
    disclaimer: 'Las estimaciones del modelo apoyan la planificación y no sustituyen alertas oficiales.',
  },
};

function sanitizeLanguage(code = 'en') {
  const normalized = String(code || 'en').toLowerCase().slice(0, 2);
  return SUPPORTED_LANGUAGES.find((l) => l.code === normalized) || SUPPORTED_LANGUAGES[0];
}

function sanitizeProfile(profile = 'general') {
  const key = String(profile || 'general').toLowerCase();
  return USER_PROFILES.find((p) => p.id === key) || USER_PROFILES[0];
}

/**
 * Inspect whether configured LLM provider keys exist without exposing secrets.
 */
export function getAssistantStatus(apiKeys = config.apiKeys) {
  const hasGroq = Boolean(apiKeys?.groq?.trim());
  const hasNvidia = Boolean(apiKeys?.nvidia?.trim());

  return {
    available: true,
    llmConfigured: hasGroq,
    primaryProvider: hasGroq ? 'groq' : 'grounded-fallback',
    defaultModel: hasGroq ? GROQ_CHAT_MODELS[0] : null,
    providers: {
      groq: {
        configured: hasGroq,
        models: hasGroq ? GROQ_CHAT_MODELS : [],
        status: hasGroq ? 'ready' : 'missing-key',
      },
      nvidia: {
        configured: hasNvidia,
        status: hasNvidia ? 'configured-standby' : 'missing-key',
      },
      fallback: {
        configured: true,
        status: 'ready',
      },
    },
    supportedLanguages: SUPPORTED_LANGUAGES,
    userProfiles: USER_PROFILES,
  };
}

/**
 * Build a compact, strictly verified grounding payload for the prompt & fallback engine.
 */
export function buildGroundingContext({
  location = {},
  weather = null,
  assessment = null,
  simulation = null,
  userProfile = 'general',
  mode = 'live',
  viewContext = 'dashboard',
  savedLocations = [],
} = {}) {
  const current = weather?.current || {};
  const hybrid = assessment?.hybrid || {};
  const regional = assessment?.regional || {};
  const rain6h = hybrid.sixHourRainfall || {};
  // The dashboard probability is an alias for the forest prediction.
  const primary = rain6h.randomForestProbability ?? rain6h.probability;
  const regHazards = Object.values(regional.hazards || {})
    .filter((h) => h && h.severity && h.severity !== 'unknown')
    .map((h) => ({
      name: h.name,
      severity: h.severity,
      precaution: h.precaution || null,
    }));

  const context = {
    mode: mode === 'simulation' && simulation ? 'simulation' : 'live',
    activeScreen: String(viewContext || 'dashboard'),
    userProfile: sanitizeProfile(userProfile),
    savedStations: Array.isArray(savedLocations)
      ? savedLocations.slice(0, 6).map((s) => (typeof s === 'string' ? s : s?.name)).filter(Boolean)
      : [],
    location: {
      name: location.name || regional.profile?.name || 'Selected coordinates',
      countryCode: location.country_code || location.countryCode || '',
      latitude: Number.isFinite(Number(location.latitude)) ? Number(Number(location.latitude).toFixed(3)) : null,
      longitude: Number.isFinite(Number(location.longitude)) ? Number(Number(location.longitude).toFixed(3)) : null,
    },
  };

  if (mode === 'simulation' && simulation) {
    context.simulation = {
      isHypothetical: true,
      inputs: simulation.inputs || {},
      rainCurve: simulation.rainProfile
        ? {
            peakHourRainMm: simulation.rainProfile.peakHourRain,
            peak6hRainMm: simulation.rainProfile.peak6hRain,
            total24hRainMm: simulation.rainProfile.total24hRain,
            heatIndexC: simulation.heatIndexC ?? simulation.heatIndex ?? null,
          }
        : null,
      regions: Array.isArray(simulation.regions)
        ? simulation.regions.map((r) => ({
            name: r.name,
            climateType: r.climateType || r.type || r.terrain || 'region',
            overallScore: r.overallScore ?? r.compositeScore ?? null,
            overallSeverity: r.overallSeverity || 'unknown',
            topHazards: (r.hazards || [])
              .filter((h) => h.severity && h.severity !== 'low')
              .slice(0, 3)
              .map((h) => `${h.name} (${h.severity}, score ${h.score})`),
            cascades: (r.cascades || []).slice(0, 2).map((c) => (c.steps || []).join(' -> ')),
            recommendations: (r.recommendations || []).slice(0, 2).map((rec) => `${rec.hazard}: ${rec.action}`),
          }))
        : [],
    };
    return context;
  }

  context.observedWeather = {
    source: weather?.source || 'unavailable',
    asOf: current.time || null,
    temperatureC: Number.isFinite(current.temperature_2m) ? current.temperature_2m : null,
    apparentTempC: Number.isFinite(current.apparent_temperature) ? current.apparent_temperature : null,
    humidityPct: Number.isFinite(current.relative_humidity_2m) ? current.relative_humidity_2m : null,
    windSpeedKmh: Number.isFinite(current.wind_speed_10m) ? current.wind_speed_10m : null,
    windGustKmh: Number.isFinite(current.wind_gusts_10m) ? current.wind_gusts_10m : null,
    pressureHpa: Number.isFinite(current.pressure_msl) ? current.pressure_msl : null,
  };

  context.estimatedHazards = assessment
    ? {
        overallScore: assessment.overallScore ?? null,
        overallTier: assessment.overallTier?.name || null,
        overallLabel: assessment.overallTier?.label || null,
        riskScores: assessment.riskScores || {},
        regionalProfile: regional.profile
          ? { name: regional.profile.name, type: regional.profile.type, exposure: regional.profile.exposure }
          : null,
        regionalSeverity: regional.severity || 'unknown',
        regionalBriefing: Array.isArray(regional.briefing) ? regional.briefing.slice(0, 4) : [],
        regionalRules: regHazards,
        mlSixHourRain: hybrid.available && Number.isFinite(primary)
          ? {
              version: hybrid.version || 'india-v2',
              target: 'At least 1 mm of rain in the next 6 hours',
              asOf: hybrid.asOf ?? null,
              targetEnd: hybrid.targetEnd ?? null,
              primaryModel: 'Random Forest',
              probability: primary,
              comparisonModel: 'Logistic Regression',
              comparisonProbability: rain6h.logisticRegressionProbability ?? null,
              threshold: rain6h.threshold,
              signal: rain6h.signal,
              forestVsRegionalRules: hybrid.agreement,
              insights: Array.isArray(hybrid.insights) ? hybrid.insights.filter((i) => i.kind !== 'ml-rainfall').map((i) => i.title) : [],
            }
          : { available: false, reason: hybrid.mode || 'outside India envelope or fallback' },
        anomalies: hybrid.anomalies || null,
      }
    : null;

  context.officialAndReported = assessment
    ? {
        officialWarnings: (assessment.officialWarnings || []).slice(0, 5).map((w) => w.title || w.headline || String(w)),
        reportedEvents: (assessment.hazards || []).slice(0, 5).map((h) => ({
          title: h.title,
          category: h.category,
          source: h.source,
          distanceKm: h.distanceKm,
        })),
      }
    : { officialWarnings: [], reportedEvents: [] };

  return context;
}

function getPersonalizedTip(profileId, hazardContext) {
  const rain = hazardContext?.mlSixHourRain;
  const hasRain = rain?.signal ?? (rain?.probability != null && rain.probability >= (rain.threshold ?? 0.3957));

  switch (profileId) {
    case 'commuter':
      return hasRain
        ? 'Plan extra transit margin, avoid flooded underpasses, and check live road drainage before peak commute hours.'
        : 'Check current road conditions and official alerts before travelling.';
    case 'outdoor':
      return 'Schedule strenuous outdoor work for cooler morning hours, hydrate frequently, and pause exposed work immediately if gusts or lightning rise.';
    case 'heat_sensitive':
      return 'Stay in shaded or ventilated spaces during afternoon peaks, maintain regular hydration, and monitor indoor night cooling.';
    case 'coastal_resident':
      return 'Verify household roof drains and low-lying perimeter outlets remain clear ahead of convective rain bursts or high tide overlap.';
    default:
      return 'Follow local updates, keep phone and essential lighting charged during convective storms, and rely on official bulletins for evacuation orders.';
  }
}

/**
 * Generate a strictly grounded deterministic fallback reply when LLM API calls
 * are offline, disabled, or fail.
 */
export function buildGroundedFallbackReply({
  question = '',
  language = 'en',
  groundingContext,
}) {
  const lang = sanitizeLanguage(language);
  const copy = FALLBACK_COPY[lang.code] || FALLBACK_COPY.en;

  if (groundingContext?.mode === 'simulation' && groundingContext.simulation) {
    const sim = groundingContext.simulation;
    const inputs = sim.inputs || {};
    const rainCurve = sim.rainCurve || {};
    const regionsText = (sim.regions || [])
      .map(
        (r) =>
          `- ${r.name} (${r.climateType}): ${r.overallScore}/100 (${String(r.overallSeverity).toUpperCase()})${r.topHazards?.length ? ` — top signals: ${r.topHazards.join('; ')}` : ''}`
      )
      .join('\n');
    const recLines = (sim.regions || [])
      .flatMap((r) => (r.recommendations || []).slice(0, 1).map((rec) => `- ${r.name}: ${rec}`))
      .join('\n');

    return [
      copy.simBanner,
      `Scenario: 24h rainfall ${inputs.rainfall24h ?? 0} mm (${inputs.distribution || 'uniform'}), temp ${inputs.temperature ?? '--'}°C, humidity ${inputs.humidity ?? '--'}%, wind ${inputs.wind ?? '--'} km/h (gust ${inputs.windGust ?? '--'} km/h). Peak 1h rate: ${rainCurve.peakHourRainMm ?? '--'} mm.`,
      regionsText ? `Regional response across all 4 profiles:\n${regionsText}` : null,
      recLines ? `${copy.prepLabel} (${groundingContext.userProfile?.label}):\n${recLines}` : null,
      copy.disclaimer,
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  const w = groundingContext?.observedWeather || {};
  const est = groundingContext?.estimatedHazards || {};
  const off = groundingContext?.officialAndReported || {};
  const ml = est.mlSixHourRain || {};
  const reg = est.regionalProfile;
  const warningsText =
    off.officialWarnings?.length > 0
      ? off.officialWarnings.join('; ')
      : copy.noneOfficial;
  const reportedText =
    off.reportedEvents?.length > 0
      ? off.reportedEvents.map((e) => `${e.title} (${e.source}, ${e.distanceKm ?? '--'} km)`).join('; ')
      : 'None within monitoring radius.';

  const prepTip = getPersonalizedTip(groundingContext?.userProfile?.id, est);
  const percent = value => Number((value * 100).toFixed(2)) + '%';
  const comparison = ml.comparisonProbability == null ? '' : ' Logistic Regression comparison: ' + percent(ml.comparisonProbability) + '.';
  const outlook = ml.probability == null ? 'Six-hour ML rainfall estimate unavailable.'
    : 'Random Forest estimates a ' + percent(ml.probability) + ' chance of at least 1 mm of rain in the next six hours.' + comparison;
  const queryEcho = question ? `Query focus: "${question.slice(0, 100)}"\n` : '';

  return [
    `${copy.liveBanner} ${groundingContext?.location?.name || 'Location'}`,
    `${queryEcho}Weather (${w.source}): ${w.temperatureC ?? '--'}°C (feels ${w.apparentTempC ?? '--'}°C), RH ${w.humidityPct ?? '--'}%, wind ${w.windSpeedKmh ?? '--'} km/h (gust ${w.windGustKmh ?? '--'} km/h), pressure ${w.pressureHpa ?? '--'} hPa.`,
    `Estimated risk: ${est.overallScore ?? '--'}/100 (${est.overallLabel || est.overallTier || 'Unknown'}).${reg ? ` Regional profile: ${reg.name} (${reg.type}, peak ${est.regionalSeverity}).` : ''}`,
    outlook,
    `${copy.officialLabel}: ${warningsText} | Nearby reported feeds: ${reportedText}`,
    `${copy.prepLabel} (${groundingContext?.userProfile?.label}): ${prepTip}`,
    copy.disclaimer,
  ].join('\n\n');
}

function buildSystemPrompt(lang, mode) {
  return [
    'You are SkyGuard Disaster Intelligence Assistant.',
    `Always respond in ${lang.label} (${lang.nativeName}).`,
    'STRICT GROUNDING RULES:',
    '1. Base every number, probability, severity tier, advisory, and weather metric strictly on the provided GROUNDED_DATA JSON. Do not invent measurements, alerts, or forecasts.',
    '2. Explicitly distinguish model/weather estimates (e.g. risk scores, India-v2 6h rainfall ML probabilities, regional rules) from official government warnings (officialWarnings). Never call a model estimate an official warning.',
    mode === 'simulation'
      ? '3. The user is inspecting a HYPOTHETICAL Phase 7 simulation. State clearly that numbers describe the simulated storm scenario rather than live conditions, explain why each regional profile reacts differently (Coastal drainage, Himalayan slopes, Urban heat/runoff, Arid wind/dust), and explain uniform vs. concentrated rainfall impact.'
      : '3. Explain weather conditions plainly, highlight any anomalous percentile or cascading exposure noted in GROUNDED_DATA, and tailor preparedness steps to the requested userProfile.',
    '4. Aim for 40-80 words. Give the answer directly. Omit calculations, internal field names, raw flags, tables and technical details unless requested.',
    '5. India-v2 has exactly two trained rainfall classifiers. Random Forest supplies the displayed probability and signal. Logistic Regression is a comparison only. Persistence is a baseline. Regional rules are separate. forestVsRegionalRules compares the forest with rules, never the two classifiers.',
    '6. For live rain questions, use mlSixHourRain.probability times 100 as a percentage, retaining up to two decimals. Give the 1 mm target and six-hour window. If absent, say the ML estimate is unavailable. Never infer dry conditions, travel safety or model consensus from a low probability. Include model details only when asked. Current data overrides chat history.',
    '7. The estimate covers the full window from asOf to targetEnd, not a specific journey. Do not assume a departure time. No road status data is supplied. Never claim that routes are clear, that no precautions are needed, or that travel can proceed as usual.',
  ].join('\n');
}

/**
 * Call Groq OpenAI-compatible chat completions with model cascade and fallback.
 */
export async function generateAssistantReply({
  message,
  language = 'en',
  history = [],
  userProfile = 'general',
  mode = 'live',
  viewContext = 'dashboard',
  savedLocations = [],
  location = {},
  weather = null,
  assessment = null,
  simulation = null,
  apiKeys = config.apiKeys,
  fetchFn = globalThis.fetch,
}) {
  const lang = sanitizeLanguage(language);
  const profile = sanitizeProfile(userProfile);
  const groundingContext = buildGroundingContext({
    location,
    weather,
    assessment,
    simulation,
    userProfile: profile.id,
    mode,
    viewContext,
    savedLocations,
  });

  const groqKey = apiKeys?.groq?.trim();
  const safeHistory = Array.isArray(history)
    ? history
        .filter((h) => h && (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string')
        .slice(-6)
        .map((h) => ({ role: h.role, content: h.content.slice(0, 800) }))
    : [];

  if (groqKey && typeof fetchFn === 'function') {
    const messages = [
      { role: 'system', content: buildSystemPrompt(lang, groundingContext.mode) },
      {
        role: 'system',
        content: `GROUNDED_DATA (JSON):\n${JSON.stringify(groundingContext)}`,
      },
      ...safeHistory,
      { role: 'user', content: String(message || '').slice(0, 1200) },
    ];

    for (const model of GROQ_CHAT_MODELS) {
      try {
        const body = {
          model,
          messages,
          max_tokens: 700,
          temperature: 0.25,
          ...(model.startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' } : {}),
        };
        const res = await fetchFn(GROQ_CHAT_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${groqKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) {
          logger.warn(`Groq assistant model ${model} returned HTTP ${res.status}`);
          continue;
        }
        const json = await res.json();
        const content = json?.choices?.[0]?.message?.content?.trim();
        // Reject the known duplicate-model hallucination and try the next provider model.
        const plainText = content?.replace(/[*_`\u2010-\u2015-]/g, ' ');
        if (groundingContext.mode === 'live' && /\b(?:three|3)\s+(?:(?:trained|rainfall|rain|ml|prediction|forecast|model)\s+)*(?:models?|classifiers?|branches)\b/i.test(plainText)) {
          continue;
        }
        if (content) {
          return {
            reply: content,
            provider: 'groq',
            model,
            llmUsed: true,
            language: lang.code,
            userProfile: profile.id,
            mode: groundingContext.mode,
            groundingSummary: {
              location: groundingContext.location?.name,
              overallScore: groundingContext.estimatedHazards?.overallScore ?? null,
              overallTier: groundingContext.estimatedHazards?.overallTier ?? null,
              mlProbability: groundingContext.estimatedHazards?.mlSixHourRain?.probability ?? null,
              officialWarningsCount: groundingContext.officialAndReported?.officialWarnings?.length ?? 0,
              isSimulation: groundingContext.mode === 'simulation',
            },
            generatedAt: new Date().toISOString(),
          };
        }
      } catch (err) {
        logger.warn(`Groq assistant request failed (${model}): ${err.message}`);
      }
    }
  }

  return {
    reply: buildGroundedFallbackReply({
      question: message,
      language: lang.code,
      groundingContext,
    }),
    provider: 'grounded-fallback',
    model: null,
    llmUsed: false,
    language: lang.code,
    userProfile: profile.id,
    mode: groundingContext.mode,
    groundingSummary: {
      location: groundingContext.location?.name,
      overallScore: groundingContext.estimatedHazards?.overallScore ?? null,
      overallTier: groundingContext.estimatedHazards?.overallTier ?? null,
      mlProbability: groundingContext.estimatedHazards?.mlSixHourRain?.probability ?? null,
      officialWarningsCount: groundingContext.officialAndReported?.officialWarnings?.length ?? 0,
      isSimulation: groundingContext.mode === 'simulation',
    },
    generatedAt: new Date().toISOString(),
  };
}
