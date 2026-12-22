import { pctText } from '../../utils/formatters';
import { memo } from 'react';
import {
  LuActivity,
  LuBrainCircuit,
  LuCloudRain,
  LuCpu,
  LuGauge,
  LuInfo,
  LuMapPin,
  LuSparkles,
} from 'react-icons/lu';
import LiquidGlass from '../ui/LiquidGlass';

const LEVEL_STYLES = {
  typical: { color: 'var(--accent-green)', bg: 'var(--bg-surface-2)' },
  unusual: { color: 'var(--accent-yellow)', bg: 'var(--bg-surface-2)' },
  'highly unusual': { color: 'var(--accent-orange)', bg: 'var(--bg-surface-2)' },
  exceptional: { color: 'var(--accent-red)', bg: 'var(--bg-surface-2)' },
};

const AGREEMENT_LABELS = {
  'rules-incomplete': { label: 'Rain rules incomplete', color: 'var(--text-secondary)' },
  'aligned-wet': { label: 'Aligned wet signal', color: 'var(--accent-orange)' },
  'aligned-dry': { label: 'Aligned dry signal', color: 'var(--accent-green)' },
  'ml-early-warning': { label: 'ML early wet signal', color: 'var(--accent-yellow)' },
  'rule-driven': { label: 'Rule-driven risk', color: 'var(--accent-orange)' },
  'fallback-only': { label: 'NWP & rule fallback', color: 'var(--accent-blue)' },
};

const ANOMALY_META = {
  temperature_2m: { label: 'Air temperature', unit: '°C' },
  wind_speed_10m: { label: 'Wind speed', unit: 'km/h' },
  rain: { label: 'Hourly rain', unit: 'mm' },
  pressure_msl: { label: 'Sea-level pressure', unit: 'hPa' },
};

/**
 * HybridAiCard — Displays Phase 5 6-hour ML rainfall probability, Logistic Regression
 * and Persistence comparison, combined rule/ML insights, fallback status, and
 * 2020–2023 empirical monthly percentile anomalies.
 */
const HybridAiCard = memo(function HybridAiCard({ hybrid, onRetry }) {
  if (!hybrid) return null;

  const rain = hybrid.sixHourRainfall || {};
  const rfProb = rain.randomForestProbability;
  const lrProb = rain.logisticRegressionProbability;
  const primaryProb = rain.probability;
  const probPct = primaryProb != null ? Math.round(primaryProb * 100) : null;
  const agree = AGREEMENT_LABELS[hybrid.agreement] || AGREEMENT_LABELS['fallback-only'];
  const anomalies = hybrid.anomalies ? Object.entries(hybrid.anomalies) : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left: 6-Hour AI Rainfall Prediction & Hybrid Insights */}
      <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8} className="lg:col-span-7">
        <section className="desk-panel p-5 h-full flex flex-col gap-4" aria-label="AI 6-hour rainfall forecast">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold flex items-center gap-2">
              <LuBrainCircuit size={17} style={{ color: 'var(--accent)' }} aria-hidden="true" />
              <span>{hybrid.available ? 'AI 6-hour rainfall prediction' : 'Six-hour rainfall outlook'}</span>
            </h2>
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border"
              style={{
                backgroundColor: 'var(--pill-bg)',
                borderColor: 'var(--border-hairline)',
                color: hybrid.available ? 'var(--accent)' : 'var(--accent-yellow)',
              }}
            >
              <LuCpu size={12} aria-hidden="true" />
              <span>{hybrid.available ? `Live ML (${hybrid.version || 'india-v2'})` : 'Rule & NWP fallback'}</span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="desk-subpanel p-3.5 sm:col-span-2 flex flex-col justify-between gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {hybrid.available ? 'Next 6h rain ≥ 1.0 mm likelihood' : 'Forecast accumulation'}
                </span>
                <span className="text-xs font-semibold" style={{ color: agree.color }}>
                  {agree.label}
                </span>
              </div>
              <div className="flex items-baseline gap-3">
                <span className="font-display text-3xl font-semibold tabular-nums">
                  {hybrid.available ? pctText(primaryProb) : rain.forecastMm != null ? rain.forecastMm + ' mm' : 'Unavailable'}
                </span>
                <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {!hybrid.available ? 'ML probability unavailable' : rain.signal ? 'Threshold crossed — wet period expected' : 'Below onset threshold'}
                </span>
              </div>
              <div className="range-track mt-1">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${probPct ?? 0}%`,
                    backgroundColor: rain.signal ? 'var(--accent-orange)' : 'var(--accent)',
                  }}
                />
              </div>
              {rain.threshold != null && (
                <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
                  Validation-tuned alert cut-off: {Math.round(rain.threshold * 100)}% · Source: {rain.source}
                </div>
              )}
            </div>

            <div className="desk-subpanel p-3.5 flex flex-col justify-between gap-2 text-xs">
              <div className="font-semibold flex items-center gap-1.5">
                <LuCloudRain size={14} style={{ color: 'var(--accent)' }} aria-hidden="true" />
                <span>Model comparison</span>
              </div>
              <dl className="flex flex-col gap-1.5 tabular-nums">
                <div className="flex justify-between gap-2">
                  <dt style={{ color: 'var(--text-secondary)' }}>Random Forest</dt>
                  <dd className="font-semibold">{pctText(rfProb)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt style={{ color: 'var(--text-secondary)' }}>Logistic Reg.</dt>
                  <dd className="font-semibold">{pctText(lrProb)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt style={{ color: 'var(--text-secondary)' }}>Persistence (6h)</dt>
                  <dd className="font-semibold">{rain.persistenceEvent == null ? '--' : rain.persistenceEvent ? 'Wet' : 'Dry'}</dd>
                </div>
              </dl>
            </div>
          </div>

          {!hybrid.available && hybrid.reason && (
            <div
              role="status"
              className="desk-subpanel px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span className="inline-flex items-start gap-2">
                <LuInfo size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--accent-yellow)' }} aria-hidden="true" />
                <span>Independent fallback active: {hybrid.reason}.</span>
              </span>
              {onRetry && (
                <button
                  type="button"
                  onClick={() => onRetry()}
                  className="underline font-medium bg-transparent border-0 cursor-pointer p-0"
                  style={{ color: 'var(--accent)' }}
                >
                  Retry ML
                </button>
              )}
            </div>
          )}

          {Array.isArray(hybrid.insights) && hybrid.insights.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5" style={{ color: 'var(--text-tertiary)' }}>
                <LuSparkles size={13} style={{ color: 'var(--accent)' }} aria-hidden="true" />
                <span>Combined ML &amp; rule insights</span>
              </h3>
              <ul className="flex flex-col gap-2 list-none p-0 m-0">
                {hybrid.insights.map((ins, i) => (
                  <li key={`${ins.kind}-${i}`} className="desk-subpanel px-3.5 py-2.5 flex flex-col gap-0.5">
                    <span className="text-xs font-semibold">{ins.title}</span>
                    <span className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {ins.detail}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </LiquidGlass>

      {/* Right: Historical Weather Percentile Anomaly Indicators */}
      <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8} className="lg:col-span-5">
        <section className="desk-panel p-5 h-full flex flex-col gap-4" aria-label="Historical weather anomaly percentiles">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold flex items-center gap-2">
              <LuGauge size={17} style={{ color: 'var(--accent)' }} aria-hidden="true" />
              <span>Historical percentile anomalies</span>
            </h2>
            {hybrid.nearestTrainingSite && (
              <span className="text-[11px] inline-flex items-center gap-1 tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
                <LuMapPin size={11} aria-hidden="true" />
                {hybrid.nearestTrainingSite.replace(/_/g, ' ')} ({hybrid.distanceKm} km)
              </span>
            )}
          </div>

          {anomalies.length > 0 ? (
            <div className="flex flex-col gap-2.5">
              {anomalies.map(([key, info]) => {
                const meta = ANOMALY_META[key] || { label: key };
                const lvl = LEVEL_STYLES[info.level] || LEVEL_STYLES.typical;
                return (
                  <div key={key} className="desk-subpanel p-3 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold">{meta.label}</span>
                      <span className="font-medium capitalize" style={{ color: lvl.color }}>
                        {info.level} ({info.tail} tail)
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="range-track flex-1">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${Math.min(100, Math.max(2, info.percentile))}%`, backgroundColor: lvl.color }}
                        />
                      </div>
                      <span className="text-xs font-semibold tabular-nums min-w-[46px] text-right">
                        {info.percentile.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="desk-subpanel p-4 flex-1 flex flex-col justify-center gap-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
              <div className="flex items-center gap-2 font-semibold" style={{ color: 'var(--text-primary)' }}>
                <LuActivity size={15} style={{ color: 'var(--accent)' }} aria-hidden="true" />
                <span>Empirical percentiles unavailable</span>
              </div>
              <p className="leading-relaxed">
                {hybrid.available && hybrid.distanceKm > 10
                  ? `Nearest ERA5 training baseline (${hybrid.nearestTrainingSite?.replace(/_/g, ' ')}) is ${hybrid.distanceKm} km away (>10 km reference envelope), so local quantile rankings are intentionally withheld.`
                  : 'Monthly rankings require a nearby reference site and complete hourly data.'}
              </p>
            </div>
          )}

          {hybrid.siteBenchmark && (
            <div className="desk-subpanel p-3 text-xs flex flex-wrap items-center justify-between gap-2 tabular-nums">
              <span style={{ color: 'var(--text-secondary)' }}>
                Held-out 2025 benchmark ({hybrid.siteBenchmark.label})
              </span>
              <span className="font-semibold">
                PR-AUC {hybrid.siteBenchmark.pr_auc.toFixed(3)} · Brier {hybrid.siteBenchmark.brier_score.toFixed(3)}
              </span>
            </div>
          )}
        </section>
      </LiquidGlass>
    </div>
  );
});

export default HybridAiCard;
