import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  LuBot,
  LuLanguages,
  LuLoaderCircle,
  LuRotateCcw,
  LuSend,
  LuShieldCheck,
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

const LIVE_PROMPTS = [
  'Why is the current risk level what it is?',
  'What personalized precautions should I take today?',
  'Explain the 6-hour ML rainfall probability and anomalies.',
  'Are there official advisories vs. model estimates here?',
];

const SIM_PROMPTS = [
  'Explain why the 4 climate regions react differently in this simulation.',
  'How does concentrated vs. uniform rainfall change flood impact here?',
  'What safety steps matter most under these simulated conditions?',
];

function renderFormattedText(text) {
  return String(text || '')
    .split('\n')
    .map((line, lineIdx) => {
      const cleanLine = line.replace(/^#{1,4}\s+/, '');
      const parts = cleanLine.split(/(\*\*[^*]+\*\*)/g);
      return (
        <div key={lineIdx} className={cleanLine.trim() === '' ? 'h-2' : 'leading-relaxed'}>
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
 * DisasterAssistant — Phase 9 Grounded Multilingual Disaster Intelligence Assistant.
 * Supports natural-language explanations, personalized safety actions, multi-language
 * output, and Phase 7 simulation walkthroughs strictly grounded in assessed telemetry.
 */
export default function DisasterAssistant({ weather, hazardData }) {
  const isOpen = useAppStore((s) => s.isAssistantOpen);
  const closeAssistant = useAppStore((s) => s.closeAssistant);
  const assistantMode = useAppStore((s) => s.assistantMode);
  const assistantSimulation = useAppStore((s) => s.assistantSimulation);
  const language = useAppStore((s) => s.assistantLanguage);
  const setLanguage = useAppStore((s) => s.setAssistantLanguage);
  const userProfile = useAppStore((s) => s.assistantProfile);
  const setUserProfile = useAppStore((s) => s.setAssistantProfile);
  const location = useAppStore((s) => s.location);

  const [modeOverride, setModeOverride] = useState(null);
  const effectiveMode =
    modeOverride || (assistantMode === 'simulation' && assistantSimulation ? 'simulation' : 'live');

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
  }, [assistantMode, assistantSimulation]);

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

  const quickPrompts = useMemo(
    () => (effectiveMode === 'simulation' ? SIM_PROMPTS : LIVE_PROMPTS),
    [effectiveMode]
  );

  if (!isOpen) return null;

  const rainPct =
    hazardData?.hybrid?.sixHourRainfall?.probability != null
      ? `${Math.round(hazardData.hybrid.sixHourRainfall.probability * 100)}%`
      : null;

  const handleAsk = async (rawQuestion) => {
    const q = String(rawQuestion ?? input).trim();
    if (!q || isSending) return;

    setErrorMsg(null);
    setInput('');
    const nextHistory = [...messages, { role: 'user', content: q, id: Date.now() }];
    setMessages(nextHistory);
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
          lat: location?.latitude,
          lon: location?.longitude,
          country_code: location?.country_code || '',
          locationName: location?.name || '',
          simulation: effectiveMode === 'simulation' ? assistantSimulation : undefined,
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
    <div
      role="dialog"
      aria-modal="true"
      aria-label="SkyGuard AI disaster assistant"
      className="fixed inset-0 z-50 flex justify-end"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={closeAssistant}
        aria-hidden="true"
      />

      <LiquidGlass
        radius={24}
        bezel={26}
        strength={48}
        blur={0.8}
        className="relative z-10 w-full max-w-md h-full overflow-hidden"
        style={{ height: '100%' }}
      >
        <aside className="w-full h-[100dvh] max-h-[100dvh] flex flex-col overflow-hidden">
          {/* Header */}
          <div
            className="px-5 py-4 shrink-0 flex items-center justify-between gap-2 border-b"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <LuSparkles size={17} style={{ color: 'var(--accent)' }} aria-hidden="true" />
              <div className="min-w-0">
                <h2 className="font-display text-base font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                  SkyGuard AI Assistant
                </h2>
                <p className="text-[11px] truncate" style={{ color: 'var(--text-tertiary)' }}>
                  {statusData?.llmConfigured
                    ? `Groq (${statusData.defaultModel}) · Grounded data`
                    : 'Grounded deterministic assistant'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setErrorMsg(null);
                  }}
                  aria-label="Clear chat history"
                  className="topnav-icon-btn"
                  title="Clear chat"
                >
                  <LuRotateCcw size={15} />
                </button>
              )}
              <button
                type="button"
                onClick={closeAssistant}
                aria-label="Close AI assistant"
                className="topnav-icon-btn"
              >
                <LuX size={16} />
              </button>
            </div>
          </div>

          {/* Grounding Context Bar + Controls */}
          <div
            className="px-5 py-3 shrink-0 border-b flex flex-col gap-2.5 text-xs"
            style={{ borderColor: 'var(--separator-light)' }}
          >
            {assistantSimulation && (
              <div className="segmented-group w-full" role="group" aria-label="Assistant grounding mode">
                <button
                  type="button"
                  onClick={() => setModeOverride('live')}
                  className={`segmented-item flex-1 ${effectiveMode === 'live' ? 'is-active' : ''}`}
                >
                  Live assessment
                </button>
                <button
                  type="button"
                  onClick={() => setModeOverride('simulation')}
                  className={`segmented-item flex-1 ${effectiveMode === 'simulation' ? 'is-active' : ''}`}
                >
                  Simulation breakdown
                </button>
              </div>
            )}

            {/* Verified Grounding Summary Pills */}
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] tabular-nums">
              {effectiveMode === 'simulation' ? (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent-border)',
                    color: 'var(--accent)',
                  }}
                >
                  Hypothetical sim · {assistantSimulation?.inputs?.rainfall24h ?? 0} mm (
                  {assistantSimulation?.inputs?.distribution || 'uniform'})
                </span>
              ) : (
                <>
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      borderColor: 'var(--accent-border)',
                      color: 'var(--accent)',
                    }}
                  >
                    <LuShieldCheck size={11} aria-hidden="true" />
                    <span>
                      {location?.name || 'Active'} ·{' '}
                      {hazardData?.overallScore != null ? `${hazardData.overallScore}/100` : '--'}
                    </span>
                  </span>
                  {weather?.current?.temperature_2m != null && (
                    <span
                      className="px-2 py-0.5 rounded-full border"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                    >
                      {Math.round(weather.current.temperature_2m)}°C
                    </span>
                  )}
                  {rainPct && (
                    <span
                      className="px-2 py-0.5 rounded-full border"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                    >
                      6h ML {rainPct}
                    </span>
                  )}
                </>
              )}
            </div>

            {/* Language & Personalization */}
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                <LuLanguages size={13} style={{ color: 'var(--accent)' }} aria-hidden="true" />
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

              <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                <LuUserCheck size={13} style={{ color: 'var(--accent)' }} aria-hidden="true" />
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

          {/* Messages / Suggested Prompts */}
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-3">
            {messages.length === 0 ? (
              <div className="flex flex-col gap-3">
                <div className="desk-subpanel p-3.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  <div className="flex items-center gap-1.5 font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    <LuBot size={14} style={{ color: 'var(--accent)' }} aria-hidden="true" />
                    <span>
                      {effectiveMode === 'simulation'
                        ? 'Ask about this disaster simulation'
                        : 'Ask about local hazards & preparedness'}
                    </span>
                  </div>
                  Answers cite verified SkyGuard measurements, regional profiles, India-v2 ML probabilities, and official advisories—never invented alerts.
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
                    Suggested questions
                  </span>
                  {quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handleAsk(prompt)}
                      className="desk-subpanel p-2.5 text-left text-xs cursor-pointer transition-colors hover:bg-[var(--pill-bg-hover)]"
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
                  className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed border whitespace-pre-wrap ${
                    m.role === 'user' ? 'ml-8' : 'mr-4'
                  }`}
                  style={{
                    backgroundColor: m.role === 'user' ? 'var(--accent-soft)' : 'var(--bg-surface-2)',
                    borderColor: m.role === 'user' ? 'var(--accent-border)' : 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <div>{renderFormattedText(m.content)}</div>
                  {m.role === 'assistant' && (
                    <div
                      className="mt-2 pt-1.5 border-t text-[10px] flex items-center justify-between gap-2"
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
                className="mr-8 rounded-2xl px-3.5 py-2.5 text-xs border inline-flex items-center gap-2"
                style={{
                  backgroundColor: 'var(--bg-surface-2)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-secondary)',
                }}
              >
                <LuLoaderCircle size={13} className="animate-spin" style={{ color: 'var(--accent)' }} />
                <span>Analyzing grounded assessment data…</span>
              </div>
            )}

            {errorMsg && (
              <div
                className="rounded-xl px-3 py-2 text-xs border"
                style={{
                  borderColor: 'var(--accent-red)',
                  color: 'var(--accent-red)',
                }}
              >
                {errorMsg}
              </div>
            )}
            <div ref={listEndRef} />
          </div>

          {/* Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAsk();
            }}
            className="px-4 py-3 shrink-0 border-t flex items-center gap-2"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                effectiveMode === 'simulation'
                  ? 'Ask about simulated hazards or cascades…'
                  : 'Ask about rain risk, safety steps, warnings…'
              }
              aria-label="Ask SkyGuard AI assistant"
              maxLength={1200}
              className="flex-1 h-9 px-3 rounded-xl border bg-transparent text-xs outline-none"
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
              className="topnav-btn shrink-0 h-9 px-3 text-xs"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent-border)',
                color: 'var(--accent)',
              }}
            >
              <LuSend size={13} aria-hidden="true" />
              <span>Ask</span>
            </button>
          </form>
        </aside>
      </LiquidGlass>
    </div>
  );
}
