import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  LuBot,
  LuLanguages,
  LuLoaderCircle,
  LuRotateCcw,
  LuSend,
  LuSparkles,
  LuUserCheck,
  LuX,
} from 'react-icons/lu';
import useAppStore from '../../stores/appStore';
import { fetchAssistantStatus, sendAssistantMessage } from '../../lib/api';
import LiquidGlass from '../ui/LiquidGlass';

const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी (Hindi)' },
  { code: 'ml', label: 'മലയാളം (Malayalam)' },
  { code: 'ta', label: 'தமிழ் (Tamil)' },
  { code: 'bn', label: 'বাংলা (Bengali)' },
  { code: 'es', label: 'Español (Spanish)' },
];

const PROFILES = [
  { id: 'general', label: 'General resident' },
  { id: 'commuter', label: 'Daily commuter' },
  { id: 'outdoor', label: 'Outdoor worker' },
  { id: 'heat_sensitive', label: 'Elderly / heat-sensitive' },
  { id: 'coastal_resident', label: 'Coastal / low-lying' },
];

const VIEW_PROMPTS = {
  dashboard: [
    'Will today’s weather affect outdoor travel?',
    'Summarize temp, wind & rain chance right now.',
    'Any personalized precautions for my schedule?',
  ],
  intelligence: [
    'Why is the current risk level what it is?',
    'Explain the 6-hour ML rainfall probability.',
    'Compare official advisories vs model estimates.',
  ],
  explore: [
    'Summarize nearby reported hazards on this map.',
    'How do the 4 climate pilot zones compare?',
    'Are any monitored stations elevated right now?',
  ],
  saved: [
    'Which saved location needs the most attention?',
    'Compare rain and heat risk across pinned cities.',
    'Give quick safety prep for my active city.',
  ],
  simulator: [
    'Explain why the 4 climate regions react differently.',
    'How does concentrated vs. uniform rainfall change impact?',
    'What safety steps matter most in this simulation?',
  ],
  settings: [
    'How does SkyGuard score hazards vs official alerts?',
    'Explain how India-v2 ML & fallbacks work.',
    'What quick precautions fit my active location?',
  ],
};

const VIEW_NAMES = {
  dashboard: 'Forecast',
  intelligence: 'Intelligence',
  explore: 'Map',
  saved: 'Saved',
  simulator: 'Simulator',
  settings: 'Settings',
};

function renderFormattedText(text) {
  return String(text || '')
    .split('\n')
    .map((line, lineIdx) => {
      const cleanLine = line.replace(/^#{1,4}\s+/, '');
      const parts = cleanLine.split(/(\*\*[^*]+\*\*)/g);
      return (
        <div key={lineIdx} className={cleanLine.trim() === '' ? 'h-1.5' : 'leading-relaxed'}>
          {parts.map((part, pIdx) =>
            part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
              <strong key={pIdx} style={{ color: 'var(--text-primary)' }}>
                {part.slice(2, -2)}
              </strong>
            ) : (
              part
            )
          )}
        </div>
      );
    });
}

/**
 * DisasterAssistant — Phase 9 Compact, Medium-Sized Context-Aware Floating Assistant.
 * Anchored in the low-right corner cleanly above mobile navigation, grounded on live
 * view data or active Phase 7 simulations without obscuring the screen on mobile.
 */
export default function DisasterAssistant({ weather, hazardData }) {
  const isOpen = useAppStore((s) => s.isAssistantOpen);
  const closeAssistant = useAppStore((s) => s.closeAssistant);
  const activeView = useAppStore((s) => s.activeView);
  const assistantMode = useAppStore((s) => s.assistantMode);
  const assistantSimulation = useAppStore((s) => s.assistantSimulation);
  const liveSimulationSnapshot = useAppStore((s) => s.liveSimulationSnapshot);
  const savedLocations = useAppStore((s) => s.savedLocations);
  const language = useAppStore((s) => s.assistantLanguage);
  const setLanguage = useAppStore((s) => s.setAssistantLanguage);
  const userProfile = useAppStore((s) => s.assistantProfile);
  const setUserProfile = useAppStore((s) => s.setAssistantProfile);
  const location = useAppStore((s) => s.location);

  const activeSim =
    activeView === 'simulator'
      ? liveSimulationSnapshot || assistantSimulation
      : assistantSimulation;

  const [modeOverride, setModeOverride] = useState(null);
  const effectiveMode =
    modeOverride || (assistantMode === 'simulation' && activeSim ? 'simulation' : 'live');

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const listEndRef = useRef(null);
  const abortRef = useRef(null);

  const { data: statusData } = useQuery({
    queryKey: ['assistant-status'],
    queryFn: ({ signal }) => fetchAssistantStatus(signal),
    staleTime: 10 * 60 * 1000,
    enabled: isOpen,
    retry: 0,
  });

  useEffect(() => {
    setModeOverride(null);
  }, [assistantMode, activeView]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') closeAssistant();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, closeAssistant]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const quickPrompts = useMemo(() => {
    if (effectiveMode === 'simulation') return VIEW_PROMPTS.simulator;
    return VIEW_PROMPTS[activeView] || VIEW_PROMPTS.dashboard;
  }, [activeView, effectiveMode]);

  if (!isOpen) return null;

  const rainPct =
    hazardData?.hybrid?.sixHourRainfall?.probability != null
      ? `${Math.round(hazardData.hybrid.sixHourRainfall.probability * 100)}%`
      : null;

  const contextLabel =
    effectiveMode === 'simulation'
      ? `Sim · ${activeSim?.inputs?.rainfall24h ?? 0} mm (${activeSim?.inputs?.distribution || 'uniform'})`
      : `${VIEW_NAMES[activeView] || 'Forecast'} · ${location?.name || 'Active'}`;

  const handleAsk = async (rawQuestion) => {
    const q = String(rawQuestion ?? input).trim();
    if (!q || isSending) return;

    setErrorMsg(null);
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', content: q, id: Date.now() }]);
    setIsSending(true);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await sendAssistantMessage(
        {
          message: q,
          language,
          userProfile,
          mode: effectiveMode,
          viewContext: activeView,
          savedLocations: savedLocations.slice(0, 6).map((s) => s.name),
          lat: location?.latitude,
          lon: location?.longitude,
          country_code: location?.country_code || '',
          locationName: location?.name || '',
          simulation: effectiveMode === 'simulation' ? activeSim : undefined,
          history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        },
        controller.signal
      );

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: response.reply,
          provider: response.provider,
          model: response.model,
          llmUsed: response.llmUsed,
          language: response.language,
          mode: response.mode,
          id: Date.now() + 1,
        },
      ]);
    } catch (err) {
      if (err.name === 'AbortError') return;
      setErrorMsg(err.message || 'Unable to reach assistant service');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <>
      {/* Transparent outside-tap dismiss overlay so background app remains clearly visible */}
      <div
        className="fixed inset-0 z-[104]"
        onClick={closeAssistant}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="false"
        aria-label="SkyGuard AI disaster assistant"
        className="ai-popover-anchor z-[105]"
      >
        <LiquidGlass
          radius={22}
          bezel={20}
          strength={40}
          blur={0.7}
          className="w-full h-full overflow-hidden"
          style={{ height: '100%' }}
        >
          <aside
            className="w-full h-full flex flex-col overflow-hidden readable-overlay"
            style={{
              borderRadius: 'inherit',
              background: 'color-mix(in srgb, var(--sg-menu) 96%, transparent)',
            }}
          >
            {/* Compact Header */}
            <div
              className="px-3.5 py-2.5 shrink-0 flex items-center justify-between gap-2 border-b"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <LuSparkles size={15} style={{ color: 'var(--accent)' }} aria-hidden="true" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="font-display text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      SkyGuard AI
                    </h2>
                    <span
                      className="px-1.5 py-0.5 rounded-full text-[10px] font-medium border truncate max-w-[140px]"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: 'var(--accent-border)',
                        color: 'var(--accent)',
                      }}
                    >
                      {contextLabel}
                    </span>
                  </div>
                  <p className="text-[10px] truncate" style={{ color: 'var(--text-tertiary)' }}>
                    {statusData?.llmConfigured
                      ? `Groq (${statusData.defaultModel})${rainPct ? ` · ML ${rainPct}` : ''}`
                      : `Grounded fallback${weather?.current?.temperature_2m != null ? ` · ${Math.round(weather.current.temperature_2m)}°C` : ''}`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMessages([]);
                      setErrorMsg(null);
                    }}
                    aria-label="Clear chat history"
                    className="topnav-icon-btn !w-7 !h-7"
                    title="Clear chat"
                  >
                    <LuRotateCcw size={13} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeAssistant}
                  aria-label="Close AI assistant"
                  className="topnav-icon-btn !w-7 !h-7"
                >
                  <LuX size={14} />
                </button>
              </div>
            </div>

            {/* Compact Context Switcher & Language/Profile */}
            <div
              className="px-3.5 py-2 shrink-0 border-b flex flex-col gap-2 text-[11px]"
              style={{ borderColor: 'var(--separator-light)' }}
            >
              {activeSim && (
                <div className="segmented-group w-full !p-0.5" role="group" aria-label="Assistant grounding mode">
                  <button
                    type="button"
                    onClick={() => setModeOverride('live')}
                    className={`segmented-item flex-1 !py-1 !text-[11px] ${effectiveMode === 'live' ? 'is-active' : ''}`}
                  >
                    Live ({location?.name || 'City'})
                  </button>
                  <button
                    type="button"
                    onClick={() => setModeOverride('simulation')}
                    className={`segmented-item flex-1 !py-1 !text-[11px] ${effectiveMode === 'simulation' ? 'is-active' : ''}`}
                  >
                    Simulation
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                <label
                  className="flex items-center gap-1.5 px-2 h-7 rounded-lg border"
                  style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                >
                  <LuLanguages size={12} style={{ color: 'var(--accent)' }} aria-hidden="true" />
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    aria-label="Response language"
                    className="w-full bg-transparent border-0 outline-none text-[11px]"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code} style={{ color: '#0f172a' }}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label
                  className="flex items-center gap-1.5 px-2 h-7 rounded-lg border"
                  style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                >
                  <LuUserCheck size={12} style={{ color: 'var(--accent)' }} aria-hidden="true" />
                  <select
                    value={userProfile}
                    onChange={(e) => setUserProfile(e.target.value)}
                    aria-label="Preparedness profile"
                    className="w-full bg-transparent border-0 outline-none text-[11px]"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {PROFILES.map((p) => (
                      <option key={p.id} value={p.id} style={{ color: '#0f172a' }}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {/* Scrollable Messages */}
            <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2.5 flex flex-col gap-2">
              {messages.length === 0 ? (
                <div className="flex flex-col gap-2">
                  <div className="desk-subpanel p-2.5 text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                    <div className="flex items-center gap-1.5 font-semibold mb-0.5" style={{ color: 'var(--text-primary)' }}>
                      <LuBot size={13} style={{ color: 'var(--accent)' }} aria-hidden="true" />
                      <span>
                        {effectiveMode === 'simulation'
                          ? 'Grounded in your synthetic storm controls'
                          : `Context: ${VIEW_NAMES[activeView] || 'Forecast'} (${location?.name || 'Local'})`}
                      </span>
                    </div>
                    Cites verified SkyGuard metrics, India-v2 ML probabilities, and official advisories.
                  </div>

                  <div className="flex flex-col gap-1.5">
                    {quickPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => handleAsk(prompt)}
                        className="desk-subpanel px-2.5 py-2 text-left text-[11px] cursor-pointer transition-colors hover:bg-[var(--pill-bg-hover)]"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl px-3 py-2 text-xs leading-relaxed border ${
                      m.role === 'user' ? 'ml-6' : 'mr-2'
                    }`}
                    style={{
                      backgroundColor: m.role === 'user' ? 'var(--accent-soft)' : 'var(--bg-surface-2)',
                      borderColor: m.role === 'user' ? 'var(--accent-border)' : 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <div className="space-y-1">{renderFormattedText(m.content)}</div>
                    {m.role === 'assistant' && (
                      <div
                        className="mt-1.5 pt-1 border-t text-[10px] flex items-center justify-between gap-2"
                        style={{ borderColor: 'var(--separator-light)', color: 'var(--text-tertiary)' }}
                      >
                        <span>{m.llmUsed ? `Groq · ${m.model}` : 'Grounded rule fallback'}</span>
                        <span className="uppercase">{m.language || 'en'} · {m.mode}</span>
                      </div>
                    )}
                  </div>
                ))
              )}

              {isSending && (
                <div
                  className="mr-6 rounded-xl px-3 py-2 text-[11px] border inline-flex items-center gap-2"
                  style={{
                    backgroundColor: 'var(--bg-surface-2)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <LuLoaderCircle size={12} className="animate-spin" style={{ color: 'var(--accent)' }} />
                  <span>Analyzing {VIEW_NAMES[activeView]?.toLowerCase() || 'weather'} context…</span>
                </div>
              )}

              {errorMsg && (
                <div
                  className="rounded-xl px-2.5 py-1.5 text-[11px] border"
                  style={{ borderColor: 'var(--accent-red)', color: 'var(--accent-red)' }}
                >
                  {errorMsg}
                </div>
              )}
              <div ref={listEndRef} />
            </div>

            {/* Compact Input Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAsk();
              }}
              className="px-3 py-2 shrink-0 border-t flex items-center gap-1.5"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  effectiveMode === 'simulation'
                    ? 'Ask about simulated impact…'
                    : `Ask about ${VIEW_NAMES[activeView]?.toLowerCase() || 'weather'}…`
                }
                aria-label="Ask SkyGuard AI assistant"
                maxLength={1200}
                className="flex-1 h-8 px-2.5 rounded-lg border bg-transparent text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface-2)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="submit"
                disabled={!input.trim() || isSending}
                aria-label="Send question"
                className="topnav-btn shrink-0 !h-8 !px-2.5 !text-xs"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--accent-border)',
                  color: 'var(--accent)',
                }}
              >
                <LuSend size={12} aria-hidden="true" />
                <span>Ask</span>
              </button>
            </form>
          </aside>
        </LiquidGlass>
      </div>
    </>
  );
}
