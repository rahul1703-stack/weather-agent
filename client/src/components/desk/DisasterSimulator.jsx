import { memo, useMemo, useState } from 'react';
import {
  LuArrowRight,
  LuCloudRain,
  LuCompass,
  LuDroplets,
  LuGitBranch,
  LuRotateCcw,
  LuShieldAlert,
  LuShieldCheck,
  LuSparkles,
  LuThermometer,
  LuWifiOff,
  LuWind,
} from 'react-icons/lu';
import useAppStore from '../../stores/appStore';
import LiquidGlass from '../ui/LiquidGlass';
import { SIMULATOR_PRESETS, simulateAllRegions } from '../../utils/disasterSimulator';

const DEFAULT_INPUTS = { ...SIMULATOR_PRESETS[0].inputs };

const SEV_COLOR = {
  low: 'var(--accent-green)',
  moderate: 'var(--accent-yellow)',
  elevated: 'var(--accent-orange)',
  high: 'var(--accent-red)',
};

const FIELD_LABEL = {
  rain: 'Peak 1h rain',
  rain6: 'Peak 6h rain',
  rain24: '24h total',
  wind: 'Sustained wind',
  gust: 'Peak gust',
  effectiveTemp: 'Effective temp',
  coldWet: 'Freeze-wet index',
  dustWind: 'Dry wind fetch',
};

/**
 * DisasterSimulator — Phase 7 Advanced Offline Multi-Region Simulator.
 * Compares 4 India climate profiles simultaneously across uniform vs. concentrated
 * rainfall bursts, predefined disaster scenarios, cascading effects, and safety actions.
 */
const DisasterSimulator = memo(function DisasterSimulator() {
  const openAssistant = useAppStore((s) => s.openAssistant);
  const [inputs, setInputs] = useState(DEFAULT_INPUTS);
  const [activePreset, setActivePreset] = useState(SIMULATOR_PRESETS[0].id);

  const sim = useMemo(() => simulateAllRegions(inputs), [inputs]);
  const maxHourlyBar = Math.max(1, ...sim.rainProfile.hourlyRain);

  const updateField = (patch) => {
    setActivePreset('custom');
    setInputs((prev) => ({ ...prev, ...patch }));
  };

  const applyPreset = (preset) => {
    setActivePreset(preset.id);
    setInputs({ ...preset.inputs });
  };

  return (
    <div className="flex flex-col gap-4" aria-label="Advanced disaster simulator">
      {/* Isolation & Offline Safety Banner */}
      <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8}>
        <section className="desk-panel p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold flex items-center gap-2">
                <LuCompass size={17} style={{ color: 'var(--accent)' }} aria-hidden="true" />
                <span>Environmental scenario controls</span>
              </h2>
              <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                Compare four pilot regions locally in your browser. Completely isolated from live weather feeds, SQLite observations, and ML training data.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border"
                style={{
                  backgroundColor: 'var(--pill-bg)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--accent)',
                }}
              >
                <LuWifiOff size={12} aria-hidden="true" />
                <span>Offline ready · Zero backend required</span>
              </span>
              <button
                type="button"
                onClick={() =>
                  openAssistant('simulation', {
                    inputs,
                    rainProfile: {
                      peakHourRain: sim.rainProfile.peakHourRain,
                      peak6hRain: sim.rainProfile.peak6hRain,
                      total24hRain: sim.rainProfile.total24hRain,
                    },
                    heatIndexC: sim.heatIndex,
                    regions: sim.regions.map((r) => ({
                      name: r.name,
                      type: r.terrain,
                      overallScore: r.compositeScore,
                      overallSeverity: r.overallSeverity,
                      hazards: r.activeHazards,
                      cascades: r.cascades,
                      recommendations: r.recommendations,
                    })),
                  })
                }
                className="topnav-btn text-xs"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--accent-border)',
                  color: 'var(--accent)',
                }}
              >
                <LuSparkles size={13} aria-hidden="true" />
                <span>Explain with AI</span>
              </button>
              <button
                type="button"
                onClick={() => applyPreset(SIMULATOR_PRESETS[0])}
                className="topnav-btn text-xs"
              >
                <LuRotateCcw size={13} aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* 4 Predefined Disaster Scenarios */}
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-tertiary)' }}>
              Predefined disaster scenarios
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {SIMULATOR_PRESETS.map((preset) => {
                const selected = activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    aria-pressed={selected}
                    className="desk-subpanel p-3 text-left flex flex-col gap-1 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: selected ? 'var(--accent-soft)' : undefined,
                      borderColor: selected ? 'var(--accent-border)' : undefined,
                    }}
                  >
                    <span className="text-xs font-semibold" style={{ color: selected ? 'var(--accent)' : 'var(--text-primary)' }}>
                      {preset.name}
                    </span>
                    <span className="text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                      {preset.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive Controls + Distribution Hydrograph */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1">
            <div className="lg:col-span-7 grid gap-4 sm:grid-cols-2 desk-subpanel p-4">
              <label className="flex flex-col gap-1.5 text-xs">
                <span className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-medium"><LuCloudRain size={14} style={{ color: 'var(--accent)' }} /> 24h rainfall total</span>
                  <strong className="tabular-nums">{inputs.rainfall24h} mm</strong>
                </span>
                <input
                  type="range"
                  min={0}
                  max={500}
                  step={5}
                  value={inputs.rainfall24h}
                  onChange={(e) => updateField({ rainfall24h: e.target.valueAsNumber })}
                />
              </label>

              <div className="flex flex-col gap-1.5 text-xs">
                <span className="font-medium">Rainfall distribution pattern</span>
                <div className="segmented-group w-full" role="group" aria-label="Rainfall distribution">
                  {[
                    { id: 'uniform', label: 'Uniform (24h steady)' },
                    { id: 'concentrated', label: 'Concentrated (burst)' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateField({ distribution: opt.id })}
                      className={`segmented-item flex-1 ${inputs.distribution === opt.id ? 'is-active' : ''}`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-1.5 text-xs">
                <span className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-medium"><LuThermometer size={14} style={{ color: 'var(--accent)' }} /> Air temperature</span>
                  <strong className="tabular-nums">{inputs.temperature} °C</strong>
                </span>
                <input
                  type="range"
                  min={-10}
                  max={55}
                  step={1}
                  value={inputs.temperature}
                  onChange={(e) => updateField({ temperature: e.target.valueAsNumber })}
                />
              </label>

              <label className="flex flex-col gap-1.5 text-xs">
                <span className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-medium"><LuDroplets size={14} style={{ color: 'var(--accent)' }} /> Relative humidity</span>
                  <strong className="tabular-nums">{inputs.humidity}%</strong>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={inputs.humidity}
                  onChange={(e) => updateField({ humidity: e.target.valueAsNumber })}
                />
              </label>

              <label className="flex flex-col gap-1.5 text-xs">
                <span className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-medium"><LuWind size={14} style={{ color: 'var(--accent)' }} /> Sustained wind</span>
                  <strong className="tabular-nums">{inputs.wind} km/h</strong>
                </span>
                <input
                  type="range"
                  min={0}
                  max={200}
                  step={2}
                  value={inputs.wind}
                  onChange={(e) => {
                    const nextWind = e.target.valueAsNumber;
                    updateField({ wind: nextWind, windGust: Math.max(nextWind, inputs.windGust) });
                  }}
                />
              </label>

              <label className="flex flex-col gap-1.5 text-xs">
                <span className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-medium"><LuWind size={14} style={{ color: 'var(--accent)' }} /> Peak wind gust</span>
                  <strong className="tabular-nums">{inputs.windGust} km/h</strong>
                </span>
                <input
                  type="range"
                  min={inputs.wind}
                  max={250}
                  step={2}
                  value={inputs.windGust}
                  onChange={(e) => updateField({ windGust: e.target.valueAsNumber })}
                />
              </label>
            </div>

            {/* Simulated 24h Hyetograph Preview */}
            <div className="lg:col-span-5 desk-subpanel p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold">Simulated 24h rainfall curve</span>
                <span className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  Peak 1h: <strong>{sim.rainProfile.peakHourRain} mm</strong> · 6h: <strong>{sim.rainProfile.peak6hRain} mm</strong>
                </span>
              </div>
              <div className="h-28 flex items-end gap-1 pt-2" aria-hidden="true">
                {sim.rainProfile.hourlyRain.map((val, idx) => (
                  <div
                    key={idx}
                    className="flex-1 rounded-t transition-all"
                    title={`Hour ${idx + 1}: ${val} mm`}
                    style={{
                      height: `${val > 0 ? Math.max(6, (val / maxHourlyBar) * 100) : 2}%`,
                      backgroundColor: inputs.distribution === 'concentrated' && val >= maxHourlyBar * 0.4 ? 'var(--accent-orange)' : 'var(--accent)',
                      opacity: val > 0 ? 0.9 : 0.2,
                    }}
                  />
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
                <span>Hour 1</span>
                <span>Heat index: {sim.heatIndex} °C</span>
                <span>Hour 24</span>
              </div>
            </div>
          </div>
        </section>
      </LiquidGlass>

      {/* Four-Region Simultaneous Comparison */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-label="Four-region simultaneous comparison">
        {sim.regions.map((region) => (
          <LiquidGlass key={region.id} radius={28} bezel={26} strength={48} blur={0.8}>
            <article className="desk-panel p-5 h-full flex flex-col gap-3.5" aria-label={`${region.name} simulation result`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-base font-semibold">{region.name}</h3>
                    <span
                      className="px-2 py-0.5 rounded-full text-[11px] font-medium border"
                      style={{ backgroundColor: 'var(--pill-bg)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                    >
                      {region.terrain}
                    </span>
                  </div>
                  <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {region.exposureNote}
                  </p>
                </div>

                <div className="text-right shrink-0 tabular-nums">
                  <div className="font-display text-2xl font-semibold" style={{ color: SEV_COLOR[region.overallSeverity] }}>
                    {region.compositeScore}/100
                  </div>
                  <div className="text-[11px] font-semibold capitalize" style={{ color: SEV_COLOR[region.overallSeverity] }}>
                    {region.overallSeverity} risk
                  </div>
                </div>
              </div>

              {/* Per-region dynamic hazard breakdown */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                {region.hazards.map((h) => (
                  <div key={h.id} className="desk-subpanel px-3 py-2 flex flex-col gap-0.5">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-medium truncate">{h.name}</span>
                      <span className="font-semibold capitalize" style={{ color: SEV_COLOR[h.severity] }}>
                        {h.severity}
                      </span>
                    </div>
                    <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
                      {h.trigger
                        ? `${FIELD_LABEL[h.trigger.field] || h.trigger.field} ${h.trigger.value} (>=${h.trigger.threshold})`
                        : `Score ${h.score}/100`}
                    </span>
                  </div>
                ))}
              </div>

              {/* Simulated Cascading Consequences */}
              {region.cascades.length > 0 && (
                <div className="desk-subpanel p-3 flex flex-col gap-2 text-xs">
                  <div className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-tertiary)' }}>
                    <LuGitBranch size={13} style={{ color: 'var(--accent)' }} aria-hidden="true" />
                    <span>Simulated cascading consequences</span>
                  </div>
                  {region.cascades.slice(0, 2).map((c, idx) => (
                    <div key={idx} className="flex flex-wrap items-center gap-1">
                      {c.steps.map((step, sIdx) => (
                        <span key={sIdx} className="inline-flex items-center gap-1">
                          {sIdx > 0 && <LuArrowRight size={11} style={{ color: 'var(--text-tertiary)' }} aria-hidden="true" />}
                          <span
                            className="px-2 py-0.5 rounded border text-[11px]"
                            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                          >
                            {step}
                          </span>
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              {/* Region-Specific Safety Recommendations */}
              <div className="mt-auto pt-1 flex flex-col gap-1.5 text-xs">
                <div className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-tertiary)' }}>
                  {region.recommendations.length > 0 ? (
                    <LuShieldAlert size={13} style={{ color: SEV_COLOR[region.overallSeverity] }} aria-hidden="true" />
                  ) : (
                    <LuShieldCheck size={13} style={{ color: 'var(--accent-green)' }} aria-hidden="true" />
                  )}
                  <span>Region-specific safety guidance</span>
                </div>
                {region.recommendations.length > 0 ? (
                  <ul className="m-0 pl-4 list-disc flex flex-col gap-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {region.recommendations.map((rec, rIdx) => (
                      <li key={rIdx}>
                        <strong style={{ color: 'var(--text-primary)' }}>{rec.hazard}:</strong> {rec.action}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    All regional thresholds remain in the Low tier under these synthetic parameters.
                  </p>
                )}
              </div>
            </article>
          </LiquidGlass>
        ))}
      </div>
    </div>
  );
});

export default DisasterSimulator;
