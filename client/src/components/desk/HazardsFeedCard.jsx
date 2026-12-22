import { memo, useMemo, useState } from 'react';
import {
  LuActivity,
  LuArrowUpRight,
  LuCloudLightning,
  LuFlame,
  LuGlobe,
  LuMapPin,
  LuShieldAlert,
  LuThermometer,
  LuTriangleAlert,
  LuWaves,
  LuWind,
} from 'react-icons/lu';
import { safeHttpUrl } from '../../utils/formatters';
import LiquidGlass from '../ui/LiquidGlass';

const CATEGORIES = [
  { key: 'heatwave', label: 'Heatwave', Icon: LuThermometer },
  { key: 'wildfire', label: 'Wildfire', Icon: LuFlame },
  { key: 'flood', label: 'Flood', Icon: LuWaves },
  { key: 'storm', label: 'Storm', Icon: LuCloudLightning },
  { key: 'cyclone', label: 'Cyclone', Icon: LuWind },
  { key: 'seismic', label: 'Seismic', Icon: LuActivity },
];

const FILTER_TABS = [
  { id: 'all', label: 'All', Icon: LuGlobe },
  { id: 'wildfire', label: 'Wildfire', Icon: LuFlame },
  { id: 'seismic', label: 'Seismic', Icon: LuActivity },
  { id: 'flood', label: 'Flood', Icon: LuWaves },
  { id: 'storm', label: 'Storm', Icon: LuCloudLightning },
  { id: 'cyclone', label: 'Cyclone', Icon: LuWind },
  { id: 'other', label: 'Other', Icon: LuTriangleAlert },
];

const TIER_COLORS = {
  Green: '#22c55e',
  Yellow: '#eab308',
  Orange: '#f97316',
  Red: '#ef4444',
};

function normalizeCategory(event) {
  const cat = (event.category || '').toLowerCase();
  if (cat.includes('quake') || cat.includes('seismic')) return 'seismic';
  if (cat.includes('fire')) return 'wildfire';
  if (cat.includes('flood') || cat.includes('tsunami')) return 'flood';
  if (cat.includes('cyclone') || cat.includes('hurricane') || cat.includes('typhoon')) return 'cyclone';
  if (cat.includes('storm') || cat.includes('thunder')) return 'storm';
  return 'other';
}

export function RegionalAdvisories({ hazardData, accuWeather }) {
  const sachetWarnings = hazardData?.officialWarnings ?? [];
  const accuAlerts = accuWeather?.available ? (accuWeather.alerts ?? []) : [];
  if (!sachetWarnings.length && !accuAlerts.length) return null;

  return (
    <div
      className="desk-panel p-5 border flex flex-col gap-3 break-words"
      style={{
        borderLeft: '4px solid var(--accent-orange)',
      }}
    >
      <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--accent-orange)' }}>
        <LuTriangleAlert size={14} aria-hidden="true" />
        <h2>Regional advisories ({sachetWarnings.length + accuAlerts.length})</h2>
      </div>
      {sachetWarnings.map((w, i) => (
        <div key={`sachet-${i}`} className="text-xs" style={{ color: 'var(--text-primary)' }}>
          <span className="font-semibold">{[w.source, w.title, w.severity, w.distanceKm != null && w.distanceKm + ' km away'].filter(Boolean).join(' / ')}</span>
          {w.description && <p style={{ color: 'var(--text-secondary)' }}>{w.description}</p>}
          {w.instruction && w.instruction !== w.description && <p>{w.instruction}</p>}
          {w.expires && <p className="mt-1">Expires {w.expires}</p>}
        </div>
      ))}
      {accuAlerts.map((a, i) => (
        <div key={`accu-${a.id || i}`} className="text-xs" style={{ color: 'var(--text-primary)' }}>
          <span className="font-semibold">AccuWeather / {a.category} / {a.description}</span>
          {a.areas?.[0]?.summary ? <span style={{ color: 'var(--text-secondary)' }}> — {a.areas[0].summary}</span> : null}
        </div>
      ))}
    </div>
  );
}

/**
 * HazardsFeedCard — Calculated scores,
 * filterable nearby hazard feed, and per-provider health status.
 */
function HazardsFeedCard({ hazardData, isError, refetch }) {
  const [activeTab, setActiveTab] = useState('all');

  const hazards = useMemo(() => hazardData?.hazards ?? [], [hazardData?.hazards]);
  const categoryTiers = hazardData?.categoryTiers ?? {};
  const filtered = useMemo(() => {
    if (activeTab === 'all') return hazards;
    return hazards.filter((h) => normalizeCategory(h) === activeTab);
  }, [hazards, activeTab]);

  if (!isError && !hazardData) {
    return <p className="desk-panel p-5 text-sm" role="status">Loading hazard reports...</p>;
  }

  if (isError) {
    return (
      <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8}>
        <section id="hazards-section" className="desk-panel p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <LuTriangleAlert size={20} style={{ color: 'var(--accent-red)' }} />
            <div>
              <h2 className="font-display text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Hazard feeds temporarily unavailable
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                Unable to score regional hazard feeds right now. Exercise standard caution.
              </p>
            </div>
          </div>
          {refetch && (
            <button
              type="button"
              onClick={() => refetch()}
              className="topnav-btn text-xs"
              style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent-border)', color: 'var(--accent)' }}
            >
              Retry feeds
            </button>
          )}
        </section>
      </LiquidGlass>
    );
  }

  const tierName = hazardData.overallTier?.name || 'Unknown';
  const incomplete = hazardData.meta?.incomplete;
  const tierColor = incomplete && tierName === 'Green' ? 'var(--text-secondary)' : TIER_COLORS[tierName] || 'var(--text-secondary)';
  const provider = hazardData.providerHealth?.weather;
  const unavailable = Object.values(hazardData.providerHealth ?? {}).filter(p => p.status === 'degraded').map(p => p.name);
  const missing = CATEGORIES.filter(({ key }) => categoryTiers[key]?.score == null).map(c => c.label);

  return (
    <LiquidGlass radius={28} bezel={32} strength={60} blur={0.8}>
      <section id="hazards-section" className="desk-panel p-5 flex flex-col gap-5" aria-label="Hazards and safety intelligence">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <LuShieldAlert size={17} strokeWidth={1.6} style={{ color: tierColor }} aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Calculated risk
            </h2>
          </div>

          <div className="flex items-center gap-3 flex-wrap text-xs tabular-nums">
            <span className="font-semibold" style={{ color: tierColor }}>
              {hazardData.overallScore == null ? 'Risk unknown' : (
                <>{incomplete ? 'Partial estimate' : tierName} ({hazardData.overallScore}/100)</>
              )}
            </span>
            <span style={{ color: 'var(--text-tertiary)' }}>
              {hazards.length} nearby event{hazards.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        <div className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          <p>The estimate uses the highest available category score. Regional advisories are shown separately.</p>
          {provider?.status === 'healthy' && <p>Weather source: {provider.name}{provider.name === 'AccuWeather' && ' (backup)'}</p>}
          {incomplete && (
            <div role="status" className="mt-2">
              <strong>{missing.length ? 'Some scores lack measurements.' : 'Some event feeds did not respond.'}</strong>
              {unavailable.length > 0 && <p>Could not retrieve {unavailable.join(', ')}.</p>}
              {missing.length > 0 && <p>Missing data for {missing.join(', ')}.</p>}
              {refetch && <button type="button" onClick={() => refetch()} className="underline cursor-pointer">Retry feeds</button>}
            </div>
          )}
        </div>

        {/* Split: Risk Matrix (left) + Nearby Feed (right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 min-w-0 flex flex-col gap-2.5">
            <h3 className="text-sm font-semibold">Category scores</h3>
            {CATEGORIES.map(({ key, label, Icon }) => {
              const cat = categoryTiers[key] || { score: null, name: 'Unknown' };
              const color = TIER_COLORS[cat.name] || 'var(--text-secondary)';
              return (
                <div key={key} className="desk-subpanel px-3 py-2.5 flex items-center gap-3">
                  <Icon size={15} style={{ color: 'var(--text-secondary)' }} className="shrink-0" aria-hidden="true" />
                  <span className="w-20 text-xs font-medium shrink-0" style={{ color: 'var(--text-primary)' }}>
                    {label}
                  </span>
                  <div className="range-track flex-1">
                    <div className="h-full rounded-full" style={{ width: `${cat.score ?? 0}%`, backgroundColor: color }} />
                  </div>
                  <span className="min-w-10 text-right text-xs font-semibold tabular-nums shrink-0" style={{ color }}>
                    {cat.score ?? 'Unknown'}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-7 min-w-0 flex flex-col gap-3">
            <h3 className="text-sm font-semibold">Nearby reports</h3>
            {/* Category Filter Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5" role="tablist" aria-label="Filter hazard events">
              {FILTER_TABS.map(({ id, label, Icon }) => {
                const count = id === 'all' ? hazards.length : hazards.filter((h) => normalizeCategory(h) === id).length;
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border shrink-0 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--pill-bg)',
                      borderColor: active ? 'var(--accent-border)' : 'var(--border-hairline)',
                      color: active ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                  >
                    <Icon size={12} aria-hidden="true" />
                    <span>{label}</span>
                    <span className="tabular-nums opacity-75">{count}</span>
                  </button>
                );
              })}
            </div>

            {/* Events List */}
            <div className="flex flex-col gap-2 max-h-[252px] overflow-y-auto pr-1">
              {filtered.length === 0 ? (
                <div className="desk-subpanel p-6 text-center text-xs" style={{ color: 'var(--text-tertiary)' }}>
                  No matching events in the available feeds.
                </div>
              ) : (
                filtered.map((ev, idx) => (
                  <div
                    key={`${ev.id}-${idx}`}
                    className="desk-subpanel px-3.5 py-2.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold truncate max-w-[340px]" style={{ color: 'var(--text-primary)' }}>
                          {ev.title}
                        </span>
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-medium border"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-hairline)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {ev.category}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-[11px] tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
                        <span className="inline-flex items-center gap-1">
                          <LuMapPin size={11} aria-hidden="true" />
                          {ev.distanceKm != null ? `${ev.distanceKm} km away` : 'Regional'}
                        </span>
                        {ev.alertLevel && <span>Level: {ev.alertLevel}</span>}
                        {ev.magnitude != null && <span>M{ev.magnitude}</span>}
                      </div>
                    </div>
                    {safeHttpUrl(ev.link) && (
                      <a
                        href={safeHttpUrl(ev.link)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg shrink-0 hover:bg-[var(--pill-bg-hover)]"
                        style={{ color: 'var(--accent)' }}
                        aria-label={`Open ${ev.title} details`}
                      >
                        <LuArrowUpRight size={14} />
                      </a>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>
    </LiquidGlass>
  );
}

export default memo(HazardsFeedCard);
