import { pctText } from '../../utils/formatters';
import { memo } from 'react';
import { useQueries } from '@tanstack/react-query';
import useAppStore from '../../stores/appStore';
import { fields, fetchArchiveMonth, localReadings, rankLocalReadings } from '../../utils/locationAnomalies';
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

function LocationAnomalies({ location, weather }) {
  const units = useAppStore(s => s.units);
  const { latitude, longitude } = location;
  const { month, values } = localReadings(weather, units);
  const timezone = weather?.timezone || 'auto';
  const enabled = Boolean(month && Object.keys(values).length && latitude != null && longitude != null);
  const queries = useQueries({
    queries: [2020, 2021, 2022, 2023].map(year => ({
      queryKey: ['local-era5', latitude, longitude, timezone, month, year],
      queryFn: ({ signal }) => fetchArchiveMonth(latitude, longitude, timezone, year, month, signal),
      enabled,
      staleTime: Infinity,
      gcTime: 3600000,
      retry: false,
    })),
  });
  const loading = !weather || (enabled && queries.some(q => q.isPending));
  const ranks = rankLocalReadings(values, queries.map(q => q.data));
  const monthName = month && new Date(2020, Number(month) - 1, 1).toLocaleString('en', { month: 'long' });
  const retry = queries.filter(q => q.isError);
  return (
    <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8} className="lg:col-span-5">
      <section className="desk-panel p-5 h-full flex flex-col gap-4" aria-label="Historical weather anomaly percentiles">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold flex items-center gap-2">
            <LuGauge size={17} style={{ color: 'var(--accent)' }} aria-hidden="true" />
            Historical percentile anomalies
          </h2>
          <span className="text-xs inline-flex items-center gap-1">
            <LuMapPin size={12} aria-hidden="true" />{location.name}
          </span>
        </div>
        {ranks.length ? (
          <>
            <p className="text-xs leading-relaxed">
              Current conditions compared with hourly {monthName} estimates for this location.
              A rank of 90 means the reading is near the top 10%.
            </p>
            {ranks.map(({ key, percentile, level, low, years }) => {
              const { color } = LEVEL_STYLES[level];
              return (
                <div key={key} className="desk-subpanel p-3 flex flex-col gap-1.5">
                  <div className="flex flex-wrap justify-between gap-2 text-xs">
                    <span className="font-semibold">{fields[key]}</span>
                    <span className="font-medium capitalize" style={{ color }}>
                      {level}{level !== 'typical' && (low ? ' low' : ' high')}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="range-track flex-1" aria-hidden="true">
                      <div className="h-full rounded-full" style={{ width: percentile + '%', backgroundColor: color }} />
                    </div>
                    <span className="text-xs tabular-nums">
                      {years < 4 && '3 years · '}Rank {percentile.toFixed(1)}/100
                    </span>
                  </div>
                </div>
              );
            })}
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Open-Meteo / ECMWF ERA5 · 2020–2023 · Local grid estimates.
              {ranks.length < 5 && ' Only measurements with sufficient data appear.'}
            </p>
          </>
        ) : (
          <p role="status" className="desk-subpanel p-4 text-xs leading-relaxed">
            <LuActivity className="inline mr-1" aria-hidden="true" />
            {loading ? 'Loading local weather history…' : !enabled
              ? 'Waiting for current hourly measurements.'
              : 'Too few historical readings for a reliable local ranking.'}
          </p>
        )}
        {retry.length > 0 && !loading && (
          <button className="text-xs underline self-start" type="button"
            onClick={() => retry.forEach(q => q.refetch())}>Retry missing archive data</button>
        )}
      </section>
    </LiquidGlass>
  );
}

/**
 * HybridAiCard — Displays Phase 5 6-hour ML rainfall probability, Logistic Regression
 * and Persistence comparison, combined rule/ML insights, fallback status, and
 * 2020–2023 empirical monthly percentile anomalies.
 */
const HybridAiCard = memo(function HybridAiCard({ hybrid, onRetry, location, weather }) {
  if (!hybrid) return <LocationAnomalies location={location} weather={weather} />;

  const rain = hybrid.sixHourRainfall || {};
  const rfProb = rain.randomForestProbability;
  const lrProb = rain.logisticRegressionProbability;
  const primaryProb = rain.probability;
  const probPct = primaryProb != null ? Math.round(primaryProb * 100) : null;
  const agree = AGREEMENT_LABELS[hybrid.agreement] || AGREEMENT_LABELS['fallback-only'];
  const insights = (hybrid.insights ?? []).filter(ins => ins.kind !== 'historical-anomaly');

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

          {insights.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5" style={{ color: 'var(--text-tertiary)' }}>
                <LuSparkles size={13} style={{ color: 'var(--accent)' }} aria-hidden="true" />
                <span>Combined ML &amp; rule insights</span>
              </h3>
              <ul className="flex flex-col gap-2 list-none p-0 m-0">
                {insights.map((ins, i) => (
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

      <LocationAnomalies location={location} weather={weather} />
    </div>
  );
});

export default HybridAiCard;
