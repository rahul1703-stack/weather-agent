import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LuActivity,
  LuArrowUpRight,
  LuCloudRain,
  LuThermometer,
  LuTriangleAlert,
  LuX,
} from 'react-icons/lu';
import LiquidGlass from './LiquidGlass';

const TONE_MAP = {
  rain: {
    accent: 'var(--accent-cyan)',
    Icon: LuCloudRain,
  },
  cool: {
    accent: 'var(--accent-cyan)',
    Icon: LuThermometer,
  },
  warm: {
    accent: 'var(--accent-orange)',
    Icon: LuThermometer,
  },
  warning: {
    accent: 'var(--accent-orange)',
    Icon: LuTriangleAlert,
  },
  critical: {
    accent: 'var(--accent-red)',
    Icon: LuTriangleAlert,
  },
  positive: {
    accent: 'var(--accent-green)',
    Icon: LuActivity,
  },
};

/**
 * WeatherChangeBriefStack — Reusable bottom-aligned brief notification stack.
 * Renders quiet Ink cards with a condition-aware accent bar, timestamp, dismissal,
 * and at most one contextual action.
 */
export default function WeatherChangeBriefStack({
  briefs = [],
  onDismiss,
  onDismissTop,
  onAction,
  onPauseChange,
}) {
  useEffect(() => {
    if (briefs.length === 0) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onDismissTop?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [briefs.length, onDismissTop]);

  if (briefs.length === 0) return null;

  return (
    <section
      className="brief-stack"
      aria-label="Weather change briefs"
      aria-live="polite"
      onMouseEnter={() => onPauseChange?.(true)}
      onMouseLeave={() => onPauseChange?.(false)}
      onFocus={() => onPauseChange?.(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          onPauseChange?.(false);
        }
      }}
    >
      <AnimatePresence initial={false}>
        {briefs.map((brief) => {
          const toneCfg = TONE_MAP[brief.tone] || {
            accent: 'var(--accent-blue)',
            Icon: LuActivity,
          };
          const BriefIcon = toneCfg.Icon;

          return (
            <motion.article
              key={brief.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              role={brief.tone === 'critical' ? 'alert' : 'status'}
            >
              <LiquidGlass
                radius={18}
                bezel={24}
                strength={54}
                blur={2.4}
                className="brief-card"
                style={{ background: 'var(--sg-menu)', borderLeft: `3px solid ${toneCfg.accent}` }}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className="mt-0.5 shrink-0 flex items-center justify-center w-4 h-4"
                    style={{ color: toneCfg.accent }}
                    aria-hidden="true"
                  >
                    <BriefIcon size={16} strokeWidth={1.5} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-xs font-medium truncate"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {brief.category}
                      </span>
                      {brief.timestampLabel && (
                        <time
                          className="text-xs tabular-nums shrink-0"
                          style={{ color: 'var(--text-tertiary)' }}
                        >
                          {brief.timestampLabel}
                        </time>
                      )}
                    </div>

                    <p
                      className="text-sm font-medium mt-1 leading-snug"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {brief.headline}
                      {brief.detail ? ` · ${brief.detail}` : ''}
                    </p>

                    {brief.actionLabel && onAction && (
                      <div className="mt-2">
                        <button
                          type="button"
                          onClick={() => onAction(brief)}
                          className="brief-action-btn inline-flex items-center gap-1 text-xs font-medium"
                          style={{ color: toneCfg.accent }}
                        >
                          <span>{brief.actionLabel}</span>
                          <LuArrowUpRight size={13} strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onDismiss?.(brief.id)}
                    className="brief-dismiss-btn shrink-0"
                    aria-label={`Dismiss ${brief.category.toLowerCase()} brief`}
                    title="Dismiss"
                  >
                    <LuX size={14} strokeWidth={1.5} aria-hidden="true" />
                  </button>
                </div>
              </LiquidGlass>
            </motion.article>
          );
        })}
      </AnimatePresence>
    </section>
  );
}

