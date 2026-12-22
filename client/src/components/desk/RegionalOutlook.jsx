import { memo, useState } from 'react';
import {
  LuActivity,
  LuArrowRight,
  LuChartNoAxesColumn,
  LuClock,
  LuGitBranch,
  LuMapPin,
  LuShieldAlert,
  LuShieldCheck,
} from 'react-icons/lu';
import { formatPrecip, formatTempFull, formatWind, safeHttpUrl } from '../../utils/formatters';
import useAppStore from '../../stores/appStore';
import LiquidGlass from '../ui/LiquidGlass';

const labels = {
  rain: 'Hourly rain',
  rain6: '6h rain',
  rain24: '24h rain',
  snow: 'Snow depth added',
  temperature: 'Air',
  apparent: 'Feels like',
  hotHours: 'Consecutive hot hours',
  humidity: 'Humidity',
  wind: 'Wind',
  gust: 'Gust',
  code: 'WMO code',
};

const severityLabel = {
  low: 'Low',
  moderate: 'Moderate',
  elevated: 'Elevated',
  high: 'High',
  unknown: 'Unknown',
};

const SEV_COLOR = {
  low: 'var(--accent-green)',
  moderate: 'var(--accent-yellow)',
  elevated: 'var(--accent-orange)',
  high: 'var(--accent-red)',
  unknown: 'var(--text-tertiary)',
};

function windowLabel(hour) {
  return hour.from.slice(5, 10) + ' · ' + hour.from.slice(11) + '–' + hour.until.slice(11);
}

function useMeasurement() {
  const units = useAppStore((s) => s.units);
  const wind = useAppStore((s) => s.windUnit);
  const precip = useAppStore((s) => s.precipUnit);

  return (key, value) => {
    if (value == null) return 'unavailable';
    if (key === 'temperature' || key === 'apparent') {
      return formatTempFull(units === 'imperial' ? value * 1.8 + 32 : value, units);
    }
    if (key === 'wind' || key === 'gust') return formatWind(value, 'metric', wind);
    if (key === 'snow' || key.startsWith('rain')) return formatPrecip(value, 'metric', precip);
    return key === 'humidity' ? `${value}%` : value;
  };
}

/**
 * CascadingImpactGraph — Renders active directed impact edges computed by
 * `regionalEngine` (`impacts.edges`), or regional hazard potential chains.
 */
function CascadingImpactGraph({ impacts, hazards, activeIds }) {
  const displayHazards = activeIds.length > 0
    ? activeIds.map((id) => ({ id, rule: hazards[id], active: true }))
    : Object.entries(hazards).slice(0, 3).map(([id, rule]) => ({ id, rule, active: false }));

  if (!displayHazards.length) return null;

  return (
    <div className="desk-subpanel p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5" style={{ color: 'var(--text-tertiary)' }}>
          <LuGitBranch size={13} style={{ color: 'var(--accent)' }} aria-hidden="true" />
          <span>Cascading impact analysis</span>
        </h3>
        <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
          {impacts?.edges?.length
            ? `${impacts.edges.length} active conditional transition${impacts.edges.length === 1 ? '' : 's'}`
            : 'Standby regional dependency paths'}
        </span>
      </div>

      <div className="flex flex-col gap-2">
        {displayHazards.map(({ id, rule, active }) => (
          <div key={id} className="flex flex-wrap items-center gap-1.5 text-xs">
            <span
              className="px-2 py-0.5 rounded font-semibold text-[11px]"
              style={{
                backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                color: active ? SEV_COLOR[rule.severity] : 'var(--text-tertiary)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              {rule.name}
            </span>
            {(rule.path || []).map((step, sIdx) => (
              <span key={`${id}-${sIdx}`} className="inline-flex items-center gap-1.5">
                {sIdx > 0 && <LuArrowRight size={12} style={{ color: 'var(--text-tertiary)' }} aria-hidden="true" />}
                <span
                  className="px-2 py-0.5 rounded border text-[11px]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  }}
                >
                  {step}
                </span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Interactive 24-hour hazard timeline + per-hour factor inspector.
 */
function InteractiveTimeline({ data, measurement }) {
  const defaultIdx = data.hazards[data.primary]?.peakHour ?? 0;
  const [index, setIndex] = useState(defaultIdx);
  const safeIdx = Math.min(index, Math.max(0, data.timeline.length - 1));
  const hour = data.timeline[safeIdx];

  if (!hour) return null;

  return (
    <div className="desk-subpanel p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5" style={{ color: 'var(--text-tertiary)' }}>
          <LuClock size={13} style={{ color: 'var(--accent)' }} aria-hidden="true" />
          <span>Interactive 24-hour hazard timeline ({data.timezone || 'local time'})</span>
        </h3>
        <span className="text-xs font-semibold" style={{ color: SEV_COLOR[hour.severity] }}>
          {windowLabel(hour)} · {severityLabel[hour.severity]}
        </span>
      </div>

      {/* Clickable 24-hour slot strip */}
      <div
        className="grid grid-cols-6 sm:grid-cols-12 lg:grid-cols-24 gap-1"
        role="listbox"
        aria-label="Select forecast hour"
      >
        {data.timeline.slice(0, 24).map((entry, i) => {
          const selected = i === safeIdx;
          const color = SEV_COLOR[entry.severity] || 'var(--text-tertiary)';
          return (
            <button
              key={entry.from}
              type="button"
              role="option"
              aria-selected={selected}
              onClick={() => setIndex(i)}
              title={`${windowLabel(entry)} · ${severityLabel[entry.severity]}`}
              className="flex flex-col items-center justify-between gap-1 py-1.5 px-1 rounded-md border cursor-pointer transition-colors tabular-nums"
              style={{
                backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-surface)',
                borderColor: selected ? 'var(--accent-border)' : 'var(--border-hairline)',
              }}
            >
              <span className="text-[10px]" style={{ color: selected ? 'var(--text-primary)' : 'var(--text-tertiary)' }}>
                {entry.from.slice(11, 13)}
              </span>
              <span
                className="w-full h-1.5 rounded-full"
                style={{ backgroundColor: color, opacity: entry.severity === 'low' ? 0.55 : 0.95 }}
              />
            </button>
          );
        })}
      </div>

      <dl aria-live="polite" className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 pt-1">
        {Object.entries(hour.assessments).map(([id, result]) => {
          const rule = data.hazards[id];
          const keys = [...Object.keys(rule.thresholds), ...(rule.requires ?? [])];
          return (
            <div key={id} className="rounded-lg border px-3 py-2 flex flex-col gap-0.5" style={{ borderColor: 'var(--separator-light)' }}>
              <dt className="text-xs font-semibold flex items-center justify-between gap-2">
                <span>{rule.name}</span>
                <span style={{ color: SEV_COLOR[result.severity] }}>{severityLabel[result.severity]}</span>
              </dt>
              <dd className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {keys.map((key) => `${labels[key]} ${measurement(key, hour.factors[key])}`).join(' · ')}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

const RegionalOutlook = memo(function RegionalOutlook({ data }) {
  const measurement = useMeasurement();
  const { profile, hazards, status, severity: level, briefing = [], impacts } = data;
  const unavailable = status === 'unavailable';
  const gaps = [...new Set(Object.values(hazards ?? {}).flatMap((rule) => rule.missing ?? []))];
  const hazardList = Object.entries(hazards ?? {});
  const activeIds = hazardList.filter(([, h]) => h.peakHour != null).map(([id]) => id);

  return (
    <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8}>
      <section className="desk-panel p-5 flex flex-col gap-4 text-sm" aria-label="Regional intelligence and safety briefing">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold flex items-center gap-2">
            <LuChartNoAxesColumn size={17} style={{ color: 'var(--accent)' }} aria-hidden="true" />
            <span>Regional vulnerability &amp; 24-hour intelligence</span>
          </h2>
          <span
            className="px-2.5 py-0.5 rounded-full text-xs font-semibold border"
            style={{
              backgroundColor: 'var(--pill-bg)',
              borderColor: 'var(--border-hairline)',
              color: unavailable ? 'var(--text-secondary)' : SEV_COLOR[level],
            }}
          >
            {unavailable ? 'No hourly estimate' : `Peak risk: ${severityLabel[level]}`}
          </span>
        </div>

        {/* Regional Vulnerability Profile Banner */}
        <div className="desk-subpanel p-3.5 flex flex-col gap-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold inline-flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
              <LuMapPin size={13} style={{ color: 'var(--accent)' }} aria-hidden="true" />
              {profile.radiusKm
                ? `${profile.name} — ${profile.type} profile (${profile.radiusKm} km radius)`
                : `${profile.name} (${profile.type})`}
            </span>
            {profile.source && (
              <span style={{ color: 'var(--text-tertiary)' }}>{profile.source}</span>
            )}
          </div>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {profile.exposure}
          </p>
        </div>

        {unavailable ? (
          <p role="status" className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            The hourly forecast is missing. Check the provider availability indicators and retry the feeds.
          </p>
        ) : (
          <>
            {status === 'partial' && (
              <p role="status" className="text-xs" style={{ color: 'var(--accent-yellow)' }}>
                Some hours lack {gaps.map((key) => labels[key]?.toLowerCase() || key).join(', ')}. Assessments use available measurements.
              </p>
            )}

            {/* Dynamic Safety Briefing */}
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5" style={{ color: 'var(--text-tertiary)' }}>
                {briefing.length > 0 ? (
                  <LuShieldAlert size={13} style={{ color: 'var(--accent-orange)' }} aria-hidden="true" />
                ) : (
                  <LuShieldCheck size={13} style={{ color: 'var(--accent-green)' }} aria-hidden="true" />
                )}
                <span>Dynamic safety briefing</span>
              </h3>

              {briefing.length === 0 ? (
                <div className="desk-subpanel px-3.5 py-2.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  No moderate or higher rule triggers detected across the next 24 hours. Follow normal seasonal precautions.
                </div>
              ) : (
                <div className="grid gap-2.5 md:grid-cols-2">
                  {briefing.map((item) => {
                    const rule = hazards[item.id];
                    const { trigger } = data.timeline[rule.peakHour].assessments[item.id];
                    return (
                      <div
                        key={item.id}
                        className="desk-subpanel border-l-2 px-3.5 py-3 flex flex-col gap-1 text-xs"
                        style={{ borderLeftColor: SEV_COLOR[rule.severity] || 'var(--accent)' }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold">{rule.name} · {severityLabel[rule.severity]}</span>
                          <span style={{ color: 'var(--text-tertiary)' }}>{windowLabel(item)}</span>
                        </div>
                        <p style={{ color: 'var(--text-secondary)' }}>
                          {labels[trigger.field]} {measurement(trigger.field, trigger.value)}
                          {trigger.threshold != null ? ` (threshold ${measurement(trigger.field, trigger.threshold)})` : ''}
                        </p>
                        <p className="leading-relaxed">
                          {item.precaution}{' '}
                          <a className="underline font-medium" style={{ color: 'var(--accent)' }} href={safeHttpUrl(item.guidance)} target="_blank" rel="noopener noreferrer">
                            Guidance
                          </a>
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Individual Regional Hazard Assessment Cards */}
            {hazardList.length > 0 && (
              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5" style={{ color: 'var(--text-tertiary)' }}>
                  <LuActivity size={13} style={{ color: 'var(--accent)' }} aria-hidden="true" />
                  <span>Individual hazard assessments</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {hazardList.map(([id, rule]) => {
                    const peakEntry = rule.peakHour != null ? data.timeline[rule.peakHour] : data.timeline[0];
                    const trigger = peakEntry?.assessments?.[id]?.trigger;
                    return (
                      <div key={id} className="desk-subpanel p-3 flex flex-col justify-between gap-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold">{rule.name}</span>
                          <span className="font-semibold" style={{ color: SEV_COLOR[rule.severity] }}>
                            {severityLabel[rule.severity]}
                          </span>
                        </div>
                        {trigger?.value != null ? (
                          <p className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                            {labels[trigger.field] || trigger.field}: {measurement(trigger.field, trigger.value)}
                          </p>
                        ) : (
                          <p style={{ color: 'var(--text-tertiary)' }}>{rule.availableHours}/24h observed</p>
                        )}
                        <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                          {rule.peakHour != null ? `Peak ${peakEntry.from.slice(11)}` : 'Below alert trigger'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Interactive 24-hour Hazard Timeline */}
            <InteractiveTimeline data={data} measurement={measurement} />

            {/* Cascading Impact Graph */}
            <CascadingImpactGraph impacts={impacts} hazards={hazards} activeIds={activeIds} />

            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              <a href={safeHttpUrl(data.sourceUrl)} target="_blank" rel="noopener noreferrer" className="underline">{data.source}</a>
              {' '}data as of {data.asOf.replace('T', ' ')} local time. Experimental weather &amp; terrain rules — always follow official NDMA/IMD advisories.
            </p>
          </>
        )}
      </section>
    </LiquidGlass>
  );
});

export default RegionalOutlook;
