import { memo } from 'react';
import {
  LuBookmarkPlus,
  LuCheck,
  LuCompass,
  LuLoaderCircle,
  LuMapPin,
  LuShieldAlert,
  LuSparkles,
} from 'react-icons/lu';
import LiquidGlass from '../ui/LiquidGlass';
import { REGIONAL_PROFILES_META } from '../../utils/mapIntelligence';

/**
 * MultiLocationComparison — Phase 8 Saved-Location Risk Monitoring & Comparison Matrix.
 * Displays synchronized hazard scores, dominant weather risks, 6h ML rainfall likelihood,
 * regional profiles, and reported disaster counts across the active city and pinned stations.
 */
const MultiLocationComparison = memo(function MultiLocationComparison({
  rows = [],
  savedCount = 0,
  isFetching = false,
  activeLocation,
  onSelectLocation,
  onFocusStation,
  onPinActive,
  onPinPilots,
  isActiveSaved = false,
}) {
  const pilotCountPresent = REGIONAL_PROFILES_META.filter((p) =>
    rows.some(
      (r) =>
        Math.abs(r.latitude - p.latitude) < 0.02 &&
        Math.abs(r.longitude - p.longitude) < 0.02
    )
  ).length;

  return (
    <LiquidGlass radius={24} bezel={24} strength={46} blur={0.8}>
      <section
        className="desk-panel p-5 flex flex-col gap-4"
        aria-label="Multi-location hazard comparison"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <LuShieldAlert size={16} style={{ color: 'var(--accent)' }} aria-hidden="true" />
              <h2 className="font-display text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                Saved-location risk monitoring &amp; comparison
              </h2>
              {isFetching && (
                <LuLoaderCircle
                  size={13}
                  className="animate-spin"
                  style={{ color: 'var(--accent)' }}
                  aria-label="Updating saved location risk feeds"
                />
              )}
            </div>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              Comparing {rows.length} monitored location{rows.length === 1 ? '' : 's'} ({savedCount} saved). Sorted highest estimated severity first.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeLocation && (
              <button
                type="button"
                onClick={onPinActive}
                disabled={isActiveSaved}
                className="topnav-btn text-xs"
                style={{
                  backgroundColor: isActiveSaved ? 'var(--pill-bg)' : 'var(--accent-soft)',
                  borderColor: isActiveSaved ? 'var(--border-hairline)' : 'var(--accent-border)',
                  color: isActiveSaved ? 'var(--text-tertiary)' : 'var(--accent)',
                }}
              >
                {isActiveSaved ? <LuCheck size={13} aria-hidden="true" /> : <LuBookmarkPlus size={13} aria-hidden="true" />}
                <span>{isActiveSaved ? 'Active pinned' : 'Pin active city'}</span>
              </button>
            )}

            {pilotCountPresent < REGIONAL_PROFILES_META.length && (
              <button
                type="button"
                onClick={onPinPilots}
                className="topnav-btn text-xs"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <LuSparkles size={13} style={{ color: 'var(--accent)' }} aria-hidden="true" />
                <span>Monitor 4 climate pilots</span>
              </button>
            )}
          </div>
        </div>

        {rows.length === 0 ? (
          <div
            className="desk-subpanel p-4 text-xs text-center"
            style={{ color: 'var(--text-tertiary)' }}
          >
            Pin cities via the Saved drawer or use &ldquo;Monitor 4 climate pilots&rdquo; to compare regional hazards simultaneously.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {rows.map((row) => {
              const rainPct =
                row.rain6hProb != null ? `${Math.round(row.rain6hProb * 100)}%` : '--';
              return (
                <article
                  key={row.key || row.name}
                  className="desk-subpanel p-3.5 flex flex-col justify-between gap-2.5 border transition-colors"
                  style={{
                    borderColor: row.isActive ? 'var(--accent-border)' : 'var(--border-hairline)',
                    backgroundColor: row.isActive ? 'var(--accent-soft)' : undefined,
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <LuMapPin
                          size={13}
                          style={{ color: row.isActive ? 'var(--accent)' : row.tierColor }}
                          aria-hidden="true"
                        />
                        <h3 className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                          {row.name}
                        </h3>
                        {row.isActive && (
                          <span
                            className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full border"
                            style={{
                              borderColor: 'var(--accent-border)',
                              color: 'var(--accent)',
                            }}
                          >
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-tertiary)' }}>
                        {row.subtitle || `${row.latitude.toFixed(2)}, ${row.longitude.toFixed(2)}`}
                      </p>
                    </div>

                    <span
                      className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border tabular-nums"
                      style={{
                        borderColor: row.tierColor,
                        color: row.tierColor,
                      }}
                    >
                      {row.isLoading
                        ? 'Syncing…'
                        : row.overallScore != null
                          ? `${row.overallScore}/100 · ${row.tierLabel}`
                          : row.tierLabel}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-lg px-2 py-1.5 border" style={{ borderColor: 'var(--separator-light)' }}>
                      <span className="block text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                        Dominant hazard
                      </span>
                      <span className="font-medium truncate block" style={{ color: 'var(--text-primary)' }}>
                        {row.isLoading ? 'Loading…' : row.dominantHazard}
                      </span>
                    </div>

                    <div className="rounded-lg px-2 py-1.5 border" style={{ borderColor: 'var(--separator-light)' }}>
                      <span className="block text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                        6h ML rain
                      </span>
                      <span className="font-medium tabular-nums block" style={{ color: 'var(--text-primary)' }}>
                        {row.mlAvailable ? `${rainPct} (india-v2)` : 'ML unavailable'}
                      </span>
                    </div>

                    <div className="rounded-lg px-2 py-1.5 border" style={{ borderColor: 'var(--separator-light)' }}>
                      <span className="block text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                        Regional profile
                      </span>
                      <span className="font-medium capitalize truncate block" style={{ color: 'var(--text-primary)' }}>
                        {row.regionalType}
                      </span>
                    </div>

                    <div className="rounded-lg px-2 py-1.5 border" style={{ borderColor: 'var(--separator-light)' }}>
                      <span className="block text-[10px]" style={{ color: 'var(--text-tertiary)' }}>
                        Reported / Official
                      </span>
                      <span className="font-medium tabular-nums block" style={{ color: 'var(--text-primary)' }}>
                        {row.reportedCount} / {row.warningsCount}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onFocusStation?.(row)}
                      className="topnav-btn text-[11px] flex-1 justify-center"
                    >
                      <LuCompass size={12} aria-hidden="true" />
                      <span>Locate</span>
                    </button>
                    {!row.isActive && (
                      <button
                        type="button"
                        onClick={() => onSelectLocation?.(row.location)}
                        className="topnav-btn text-[11px] flex-1 justify-center"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          borderColor: 'var(--accent-border)',
                          color: 'var(--accent)',
                        }}
                      >
                        <span>Switch active</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </LiquidGlass>
  );
});

export default MultiLocationComparison;
