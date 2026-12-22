import { memo, useMemo } from 'react';
import { LuSparkles } from 'react-icons/lu';
import useAppStore from '../../stores/appStore';
import LiquidGlass from '../ui/LiquidGlass';

const VIEW_LABELS = {
  dashboard: 'Forecast',
  intelligence: 'ML Risk',
  explore: 'Map',
  simulator: 'Simulator',
  saved: 'Saved',
  settings: 'Guide',
};

/**
 * FloatingAiButton — Low-right LiquidGlass AI Agent launcher that adapts its
 * context pill and launches the compact AI assistant grounded on the active view.
 */
const FloatingAiButton = memo(function FloatingAiButton({ weather, hazardData }) {
  const isAssistantOpen = useAppStore((s) => s.isAssistantOpen);
  const activeView = useAppStore((s) => s.activeView);
  const savedCount = useAppStore((s) => s.savedLocations.length);
  const simSnapshot = useAppStore((s) => s.liveSimulationSnapshot);
  const openAssistantForCurrentView = useAppStore((s) => s.openAssistantForCurrentView);

  const contextTag = useMemo(() => {
    if (activeView === 'simulator' && simSnapshot?.inputs) {
      return `Sim ${simSnapshot.inputs.rainfall24h ?? 0}mm`;
    }
    if (activeView === 'intelligence') {
      const mlProb = hazardData?.hybrid?.sixHourRainfall?.probability;
      if (Number.isFinite(mlProb)) return `ML ${Math.round(mlProb * 100)}%`;
      if (Number.isFinite(hazardData?.overallScore)) return `Risk ${hazardData.overallScore}`;
    }
    if (activeView === 'saved') {
      return `${savedCount} saved`;
    }
    if (activeView === 'explore') {
      const count = hazardData?.counts?.total;
      return Number.isFinite(count) ? `${count} alerts` : 'Map';
    }
    if (activeView === 'dashboard' && Number.isFinite(weather?.current?.temperature_2m)) {
      return `${Math.round(weather.current.temperature_2m)}°`;
    }
    return VIEW_LABELS[activeView] || 'Forecast';
  }, [activeView, hazardData, savedCount, simSnapshot, weather]);

  if (isAssistantOpen) return null;

  return (
    <div className="ai-fab-anchor">
      <LiquidGlass radius={999} bezel={14} strength={34} blur={0.65}>
        <button
          type="button"
          onClick={openAssistantForCurrentView}
          aria-label={`Open context-aware AI agent (${VIEW_LABELS[activeView] || 'Forecast'})`}
          className="ai-fab-btn"
        >
          <span className="ai-fab-icon" aria-hidden="true">
            <LuSparkles size={15} strokeWidth={2} />
          </span>
          <span className="ai-fab-title">AI Agent</span>
          <span className="ai-fab-context">{contextTag}</span>
        </button>
      </LiquidGlass>
    </div>
  );
});

export default FloatingAiButton;
