import { useLayoutEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { LuRadio, LuShieldAlert } from 'react-icons/lu';
import { API_BASE_URL } from '../../config';
import { useModelMetadata } from '../../hooks/useModelMetadata';
import ErrorBoundary from '../common/ErrorBoundary';
import LiquidGlass from '../ui/LiquidGlass';
import HybridAiCard from '../desk/HybridAiCard';
import RegionalOutlook from '../desk/RegionalOutlook';
import IndiaHistory from '../desk/IndiaHistory';
import HazardsFeedCard, { RegionalAdvisories } from '../desk/HazardsFeedCard';
import EmbeddedRadarPanel from '../desk/EmbeddedRadarPanel';
import ModelPerformanceCard from '../desk/ModelPerformanceCard';

const controls = [
  ['rainfall', '24-hour rainfall', 'mm', 0, 500],
  ['temperature', 'Temperature', '°C', -10, 55],
  ['humidity', 'Humidity', '%', 0, 100],
  ['wind', 'Wind speed', 'km/h', 0, 200],
];

const STATUS_DOT = {
  healthy: 'var(--accent-green)',
  fallback: 'var(--accent-yellow)',
  degraded: 'var(--accent-red)',
  inactive: 'var(--text-tertiary)',
};

const TIER_COLORS = {
  Green: 'var(--accent-green)',
  Yellow: 'var(--accent-yellow)',
  Orange: 'var(--accent-orange)',
  Red: 'var(--accent-red)',
};

async function simulate(inputs) {
  const response = await fetch(`${API_BASE_URL}/hazards/simulate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(inputs),
  });
  if (!response.ok) throw new Error('Simulation failed');
  return response.json();
}

function Simulator() {
  const [inputs, setInputs] = useState({ rainfall: 80, temperature: 30, humidity: 75, wind: 25 });
  const { mutate, reset, data, isPending, isError } = useMutation({ mutationFn: simulate });

  return (
    <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8}>
      <section className="desk-panel p-5 flex flex-col gap-5">
        <p className="text-sm">Explore how hypothetical weather changes three experimental scores. This simulation is separate from live alerts and saved observations.</p>
        <div className="grid gap-6 sm:grid-cols-2">
          {controls.map(([key, label, unit, min, max]) => (
            <label key={key} className="flex flex-col gap-2 text-sm">
              <span className="flex justify-between">{label}<strong>{inputs[key]} {unit}</strong></span>
              <input
                type="range"
                min={min}
                max={max}
                value={inputs[key]}
                disabled={isPending}
                onChange={(event) => {
                  reset();
                  setInputs({ ...inputs, [key]: event.target.valueAsNumber });
                }}
              />
            </label>
          ))}
        </div>
        <button
          type="button"
          className="sg-tab self-start border"
          style={{ background: 'var(--accent-soft)' }}
          onClick={() => mutate(inputs)}
          disabled={isPending}
        >
          {isPending ? 'Calculating…' : 'Run simulation'}
        </button>
        <div role="status">
          {isError && 'Simulation unavailable. Check your connection and try again.'}
          {data && (
            <>
              <h2 className="font-semibold">Simulated scores out of 100</h2>
              <dl className="grid gap-3 sm:grid-cols-3 mt-3">
                {Object.entries({ flood: 'Rainfall and flooding', heatwave: 'Heat', wildfire: 'Fire weather' }).map(([key, label]) => (
                  <div key={key} className="desk-subpanel p-4">
                    <dt className="text-sm">{label}</dt>
                    <dd className="text-2xl font-semibold tabular-nums">{data.scores[key]}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-xs mt-3" style={{ color: 'var(--text-secondary)' }}>
                Scores reflect weather rules only. They exclude local terrain and reported events and do not represent probabilities.
              </p>
            </>
          )}
        </div>
      </section>
    </LiquidGlass>
  );
}

/**
 * IntelligenceOverview — Overall hazard risk summary + data source availability indicators.
 */
function IntelligenceOverview({ location, hazardData, modelMeta }) {
  const tierName = hazardData?.overallTier?.name || 'Unknown';
  const score = hazardData?.overallScore;
  const hybrid = hazardData?.hybrid;
  const rainProb = hybrid?.sixHourRainfall?.probability;
  const regional = hazardData?.regional;
  const providers = Object.entries(hazardData?.providerHealth || {});

  return (
    <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8}>
      <section className="desk-panel p-5 flex flex-col gap-4" aria-label="Overall hazard risk and data source status">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="desk-subpanel p-3.5 flex flex-col gap-1">
            <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>Overall hazard score</span>
            <span className="font-display text-xl font-semibold tabular-nums" style={{ color: TIER_COLORS[tierName] || 'var(--text-primary)' }}>
              {score != null ? `${score}/100` : '--'}
            </span>
            <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>{hazardData?.overallTier?.label || tierName}</span>
          </div>

          <div className="desk-subpanel p-3.5 flex flex-col gap-1">
            <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>6h rainfall likelihood</span>
            <span className="font-display text-xl font-semibold tabular-nums">
              {rainProb != null ? `${Math.round(rainProb * 100)}%` : '--'}
            </span>
            <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              {hybrid?.available ? 'Hybrid ML + Rules' : 'NWP & Rule Fallback'}
            </span>
          </div>

          <div className="desk-subpanel p-3.5 flex flex-col gap-1">
            <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>Regional exposure</span>
            <span className="font-display text-base font-semibold truncate">
              {regional?.profile?.name || location.name}
            </span>
            <span className="text-xs capitalize" style={{ color: 'var(--text-secondary)' }}>
              {regional?.profile?.type || 'general'} · peak {regional?.severity || 'unknown'}
            </span>
          </div>

          <div className="desk-subpanel p-3.5 flex flex-col gap-1">
            <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>Nearby events &amp; warnings</span>
            <span className="font-display text-xl font-semibold tabular-nums">
              {hazardData?.counts?.total ?? 0}
            </span>
            <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              {(hazardData?.officialWarnings?.length ?? 0)} official bulletin{(hazardData?.officialWarnings?.length ?? 0) === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        {/* Live Data Source Availability Strip */}
        <div className="flex flex-wrap items-center gap-2 text-[11px]" aria-label="Data source availability">
          <span className="inline-flex items-center gap-1.5 font-semibold mr-1" style={{ color: 'var(--text-tertiary)' }}>
            <LuRadio size={12} style={{ color: 'var(--accent)' }} aria-hidden="true" />
            Sources:
          </span>
          {providers.map(([key, info]) => (
            <span
              key={key}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border"
              style={{
                backgroundColor: 'var(--pill-bg)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-secondary)',
              }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: STATUS_DOT[info.status] || 'var(--text-tertiary)' }}
              />
              <span>{info.name}:</span>
              <strong className="font-semibold capitalize">{info.status}</strong>
            </span>
          ))}
          {modelMeta && (
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border"
              style={{
                backgroundColor: 'var(--pill-bg)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-secondary)',
              }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: modelMeta.available ? 'var(--accent-green)' : 'var(--accent-yellow)' }}
              />
              <span>Eval metadata:</span>
              <strong className="font-semibold">{modelMeta.available ? 'FastAPI' : 'Artifact'}</strong>
            </span>
          )}
        </div>
      </section>
    </LiquidGlass>
  );
}

export default function HazardView({ simulator, setActiveView, location, hazardData, accuWeather, onOpenExplore, ...feedProps }) {
  useLayoutEffect(() => {
    window.scrollTo({ top: 0 });
  }, [simulator]);

  const { data: modelMeta, isLoading: isModelMetaLoading } = useModelMetadata(!simulator);

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 pt-5 pb-12 flex flex-col gap-4" style={{ color: 'var(--text-primary)' }}>
      <header className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="font-display text-xl font-semibold flex items-center gap-2">
          <LuShieldAlert size={20} style={{ color: 'var(--accent)' }} aria-hidden="true" />
          <span>{simulator ? 'Weather simulator' : `Intelligence dashboard · ${location.name}`}</span>
        </h1>
        <button type="button" className="sg-tab" onClick={() => setActiveView(simulator ? 'intelligence' : 'simulator')}>
          {simulator ? 'Back to intelligence' : 'Open simulator'}
        </button>
      </header>

      {simulator ? (
        <Simulator />
      ) : (
        <>
          <IntelligenceOverview location={location} hazardData={hazardData} modelMeta={modelMeta} />
          <RegionalAdvisories hazardData={hazardData} accuWeather={accuWeather} />
          {hazardData?.hybrid && (
            <ErrorBoundary name="Hybrid AI prediction">
              <HybridAiCard hybrid={hazardData.hybrid} />
            </ErrorBoundary>
          )}
          {hazardData?.regional && (
            <ErrorBoundary name="Regional outlook" key={hazardData.meta?.cachedAt}>
              <RegionalOutlook data={hazardData.regional} />
            </ErrorBoundary>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6">
              <EmbeddedRadarPanel hazardData={hazardData} location={location} onOpenExplore={onOpenExplore} />
            </div>
            <div className="lg:col-span-6">
              <HazardsFeedCard hazardData={hazardData} {...feedProps} />
            </div>
          </div>
          <ErrorBoundary name="India historical reference">
            <IndiaHistory key={`${location.latitude}-${location.longitude}`} location={location} />
          </ErrorBoundary>
          <ErrorBoundary name="Model evaluation metrics">
            <ModelPerformanceCard metadata={modelMeta} isLoading={isModelMetaLoading} />
          </ErrorBoundary>
        </>
      )}
    </div>
  );
}
