import { lazy, Suspense, useLayoutEffect } from 'react';
import { LuRadio, LuShieldAlert, LuSparkles } from 'react-icons/lu';
import useAppStore from '../../stores/appStore';
import { useIntelligence } from '../../hooks/useIntelligence';
import { useModelMetadata } from '../../hooks/useModelMetadata';
import ErrorBoundary from '../common/ErrorBoundary';
import LiquidGlass from '../ui/LiquidGlass';
import { pctText } from '../../utils/formatters';
import HybridAiCard from '../desk/HybridAiCard';
import RegionalOutlook from '../desk/RegionalOutlook';
import IndiaHistory from '../desk/IndiaHistory';
import HazardsFeedCard, { RegionalAdvisories } from '../desk/HazardsFeedCard';
import EmbeddedRadarPanel from '../desk/EmbeddedRadarPanel';
import ModelPerformanceCard from '../desk/ModelPerformanceCard';

const DisasterSimulator = lazy(() => import('../desk/DisasterSimulator'));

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

/**
 * IntelligenceOverview — Overall hazard risk summary + data source availability indicators.
 */
function IntelligenceOverview({ location, hazardData, hybrid, regional, modelMeta }) {
  const tierName = hazardData?.overallTier?.name || 'Unknown';
  const score = hazardData?.overallScore;
  const rainProb = hybrid?.sixHourRainfall?.probability;
  const providers = {
    ...(hazardData?.providerHealth || {}),
    ...(hybrid ? { ml: { name: 'SkyGuard ML (India v2)', status: hybrid.available ? 'healthy' : 'fallback' } } : {}),
  };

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
            <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>{rainProb == null ? '6h forecast rain' : '6h rainfall likelihood'}</span>
            <span className="font-display text-xl font-semibold tabular-nums">
              {rainProb != null ? pctText(rainProb) : hybrid?.sixHourRainfall?.forecastMm != null ? hybrid.sixHourRainfall.forecastMm + ' mm' : '--'}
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
          {Object.entries(providers).map(([key, info]) => (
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
              <strong className="font-semibold">{modelMeta.source === 'node' ? 'Node ML' : modelMeta.available ? 'FastAPI' : 'Artifact'}</strong>
            </span>
          )}
        </div>
      </section>
    </LiquidGlass>
  );
}

export default function HazardView({ simulator, setActiveView, location, hazardData, accuWeather, onOpenExplore, ...feedProps }) {
  const openAssistant = useAppStore((s) => s.openAssistant);
  useLayoutEffect(() => {
    window.scrollTo({ top: 0 });
  }, [simulator]);

  const focusEvaluation = useAppStore(s => s.focusEvaluation);
  const needsRecovery = !simulator && (!hazardData?.hybrid || hazardData.hybrid.available === false);
  const { data: intelData, refetch: refetchIntel } = useIntelligence(needsRecovery, needsRecovery);
  const { data: modelMeta, isLoading: isModelMetaLoading } = useModelMetadata(!simulator);

  useLayoutEffect(() => {
    if (!focusEvaluation || isModelMetaLoading) return;
    const id = requestAnimationFrame(() => {
      document.getElementById('evaluation')?.scrollIntoView({ block: 'start' });
      useAppStore.setState({ focusEvaluation: false });
    });
    return () => cancelAnimationFrame(id);
  }, [focusEvaluation, isModelMetaLoading]);

  const activeHybrid = needsRecovery && intelData?.hybrid?.available
    ? intelData.hybrid
    : (hazardData?.hybrid || intelData?.hybrid);
  const activeRegional = activeHybrid === intelData?.hybrid && intelData?.regional
    ? intelData.regional : hazardData?.regional;

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 pt-5 pb-12 flex flex-col gap-4" style={{ color: 'var(--text-primary)' }}>
      <header className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="font-display text-xl font-semibold flex items-center gap-2">
          <LuShieldAlert size={20} style={{ color: 'var(--accent)' }} aria-hidden="true" />
          <span>{simulator ? 'Disaster simulator' : `Intelligence dashboard · ${location.name}`}</span>
        </h1>
        <div className="flex items-center gap-2">
          {!simulator && (
            <button
              type="button"
              className="topnav-btn text-xs"
              onClick={() => openAssistant('live')}
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent-border)',
                color: 'var(--accent)',
              }}
            >
              <LuSparkles size={13} aria-hidden="true" />
              <span>Ask AI</span>
            </button>
          )}
          <button type="button" className="sg-tab" onClick={() => setActiveView(simulator ? 'intelligence' : 'simulator')}>
            {simulator ? 'Back to intelligence' : 'Open simulator'}
          </button>
        </div>
      </header>

      {simulator ? (
        <ErrorBoundary name="Disaster simulator">
          <Suspense fallback={<div className="desk-panel p-5 text-xs">Loading disaster simulator…</div>}>
            <DisasterSimulator />
          </Suspense>
        </ErrorBoundary>
      ) : (
        <>
          <IntelligenceOverview
            location={location}
            hazardData={hazardData}
            hybrid={activeHybrid}
            regional={activeRegional}
            modelMeta={modelMeta}
          />
          <RegionalAdvisories hazardData={hazardData} accuWeather={accuWeather} />
          {activeHybrid && (
            <ErrorBoundary name="Hybrid AI prediction">
              <HybridAiCard hybrid={activeHybrid} onRetry={refetchIntel} />
            </ErrorBoundary>
          )}
          {activeRegional && (
            <ErrorBoundary name="Regional outlook" key={hazardData?.meta?.cachedAt || activeRegional.asOf}>
              <RegionalOutlook data={activeRegional} />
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
            {location.country_code?.toUpperCase() === 'IN' && (
              <IndiaHistory key={`${location.latitude}-${location.longitude}`} location={location} />
            )}
          </ErrorBoundary>
          <ErrorBoundary name="Model evaluation metrics">
            <div id="evaluation" className="scroll-mt-24"><ModelPerformanceCard metadata={modelMeta} isLoading={isModelMetaLoading} /></div>
          </ErrorBoundary>
        </>
      )}
    </div>
  );
}
