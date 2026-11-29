import { useMemo } from 'react';

/**
 * PullToRefreshIndicator — "Atmospheric Pressure" horizon indicator.
 * Pure presentation layer driven by reusable pull-gesture state (`status`, `progress`,
 * `pullDistance`) and a weather-derived `cue` (`mode`, `accentVar`, `windIntensity`, `samplingLabel`).
 */
export default function PullToRefreshIndicator({ pullDistance, status, progress, cue }) {
  const isActive = status !== 'idle' || pullDistance > 2;

  const mode = cue?.mode || 'clear';
  const accentVar = cue?.accentVar || 'var(--accent-blue)';
  const secondaryVar = cue?.secondaryVar || 'var(--text-tertiary)';
  const windIntensity = cue?.windIntensity ?? 0;

  const isLocked = status === 'locked';
  const isRefreshing = status === 'refreshing';
  const isDissolving = status === 'dissolving';

  // Compress gently horizontally while pulling (1.0 -> 0.86), then snap taut to 1.0 on lock/refresh
  const spanScale = useMemo(() => {
    if (isLocked || isRefreshing || isDissolving) return 1;
    return Number((1 - progress * 0.14).toFixed(3));
  }, [isLocked, isRefreshing, isDissolving, progress]);

  // Vertical descent & barometric bow
  const descentY = isDissolving ? 4 : isRefreshing ? 20 : Math.min(28, 4 + progress * 24);
  const bowOffset = isLocked || isRefreshing || isDissolving ? 0 : Math.round(progress * 11);

  // Condition-specific path geometry inside viewBox 0..1200 x 0..48
  const horizonPath = useMemo(() => {
    const y = descentY;
    if (bowOffset === 0) {
      return `M 24 ${y} L 1176 ${y}`;
    }
    if (mode === 'wind') {
      const driftShift = Math.round(bowOffset * (0.45 + windIntensity * 0.6));
      return `M 24 ${y} C 380 ${y - Math.round(driftShift * 0.35)}, 780 ${y + driftShift}, 1176 ${y}`;
    }
    return `M 24 ${y} Q 600 ${y + bowOffset} 1176 ${y}`;
  }, [descentY, bowOffset, mode, windIntensity]);

  if (!isActive) return null;

  // Accessible discrete live announcements (avoid spamming during continuous pull)
  let caption = '';

  if (isLocked) {
    caption = 'Release to refresh';
  } else if (isRefreshing) {
    caption = 'Refreshing local conditions';
  } else if (isDissolving) {
    caption = 'Local conditions updated';
  } else if (progress > 0.25) {
    caption = cue?.samplingLabel || 'Sampling barometric pressure';
  }

  const isDiscreteAnnouncement = isLocked || isRefreshing || isDissolving;

  return (
    <div
      className={`pressure-pull-layer ${isDissolving ? 'is-dissolving' : ''}`}
      data-status={status}
      data-mode={mode}
      aria-hidden={caption ? undefined : 'true'}
    >
      <div className="max-w-[1400px] mx-auto px-4 relative">
        <svg
          className="pressure-pull-svg w-full block overflow-visible"
          viewBox="0 0 1200 44"
          preserveAspectRatio="none"
          aria-hidden="true"
          style={{
            height: '40px',
            transform: `scaleX(${spanScale})`,
            transformOrigin: 'center top',
            opacity: isDissolving ? undefined : Math.min(1, isRefreshing || isLocked ? 1 : 0.35 + progress * 0.65),
          }}
        >
          <defs>
            <linearGradient id="skyguard-clear-pulse" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="var(--separator)" stopOpacity="0.4" />
              <stop offset="35%" stopColor={accentVar} stopOpacity="0.95" />
              <stop offset="50%" stopColor={secondaryVar} stopOpacity="0.95" />
              <stop offset="65%" stopColor={accentVar} stopOpacity="0.95" />
              <stop offset="100%" stopColor="var(--separator)" stopOpacity="0.4" />
            </linearGradient>
          </defs>

          {/* Subtle baseline track anchoring back to the header */}
          <line
            x1="24"
            y1="0"
            x2="1176"
            y2="0"
            stroke="var(--separator-light)"
            strokeWidth="1"
          />

          {/* Condition-driven secondary atmospheric cues while sampling */}
          {mode === 'rain' && !isDissolving && (progress > 0.2 || isRefreshing || isLocked) && (
            <g className="pressure-rain-ripples" fill="none" stroke={accentVar}>
              <path
                d={`M 576 ${descentY + bowOffset * 0.55 + 5} Q 600 ${descentY + bowOffset * 0.55 + 9} 624 ${descentY + bowOffset * 0.55 + 5}`}
                strokeWidth="1.2"
                strokeOpacity={isLocked ? 0.65 : 0.4}
              />
              <path
                d={`M 558 ${descentY + bowOffset * 0.55 + 10} Q 600 ${descentY + bowOffset * 0.55 + 15} 642 ${descentY + bowOffset * 0.55 + 10}`}
                strokeWidth="1"
                strokeOpacity={isLocked ? 0.45 : 0.25}
              />
            </g>
          )}

          {mode === 'wind' && !isDissolving && (progress > 0.2 || isRefreshing || isLocked) && (
            <g className="pressure-wind-drift" fill="none" stroke={secondaryVar}>
              <line
                x1={420 + Math.round(progress * 60)}
                y1={descentY + 7}
                x2={540 + Math.round(progress * 60)}
                y2={descentY + 7}
                strokeWidth="1"
                strokeOpacity="0.45"
                strokeLinecap="round"
              />
              <line
                x1={670 - Math.round(progress * 40)}
                y1={descentY + 11}
                x2={790 - Math.round(progress * 40)}
                y2={descentY + 11}
                strokeWidth="1"
                strokeOpacity="0.32"
                strokeLinecap="round"
              />
            </g>
          )}

          {/* Primary descending & compressing pressure horizon line */}
          <path
            d={horizonPath}
            fill="none"
            stroke={mode === 'clear' && !isLocked && !isRefreshing ? 'url(#skyguard-clear-pulse)' : accentVar}
            strokeWidth={isLocked || isRefreshing ? '1.8' : '1.4'}
            strokeLinecap="round"
          />

          {/* Active horizon sweep during refresh (replaces circular spinner) */}
          {isRefreshing && (
            <line
              x1="0"
              y1={descentY}
              x2="180"
              y2={descentY}
              stroke="var(--text-primary)"
              strokeOpacity="0.7"
              strokeWidth="2"
              strokeLinecap="round"
              className="pressure-refresh-sweep"
            />
          )}

          {/* Tactile barometric end-ticks at threshold lock-in and refresh */}
          {(isLocked || isRefreshing) && (
            <g stroke={accentVar} strokeWidth="1.5" strokeLinecap="round">
              <line x1="24" y1={descentY - 4} x2="24" y2={descentY + 4} />
              <line x1="1176" y1={descentY - 4} x2="1176" y2={descentY + 4} />
            </g>
          )}
        </svg>

        {/* Restrained typographic caption */}
        <div
          className="pressure-pull-caption flex items-center justify-center gap-2 text-xs font-medium tracking-normal"
          role={isDiscreteAnnouncement ? 'status' : undefined}
          aria-live={isDiscreteAnnouncement ? 'polite' : undefined}
          style={{
            color: isLocked || isRefreshing ? 'var(--text-primary)' : 'var(--text-tertiary)',
            opacity: caption ? (isDissolving ? undefined : 1) : 0,
          }}
        >
          {caption && (
            <>
              <span
                className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
                style={{
                  backgroundColor: isLocked || isRefreshing ? accentVar : 'var(--text-tertiary)',
                }}
                aria-hidden="true"
              />
              <span>{caption}</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
