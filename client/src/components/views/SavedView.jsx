import {
  LuBookmark,
  LuBookmarkPlus,
  LuCheck,
  LuMap,
  LuMapPin,
  LuSparkles,
  LuTrash2,
} from 'react-icons/lu';
import useAppStore from '../../stores/appStore';
import { useSavedLocationHazards } from '../../hooks/useSavedLocationHazards';
import { REGIONAL_PROFILES_META, locationCoordKey } from '../../utils/mapIntelligence';

import { pctText } from '../../utils/formatters';
import LiquidGlass from '../ui/LiquidGlass';

export default function SavedView() {
  const location = useAppStore((s) => s.location);
  const setLocation = useAppStore((s) => s.setLocation);
  const savedLocations = useAppStore((s) => s.savedLocations);
  const addSavedLocation = useAppStore((s) => s.addSavedLocation);
  const addSavedLocations = useAppStore((s) => s.addSavedLocations);
  const removeSavedLocation = useAppStore((s) => s.removeSavedLocation);
  const setActiveView = useAppStore((s) => s.setActiveView);

  const { savedSnapshots } = useSavedLocationHazards(savedLocations, {
    activeLocation: location,
  });

  const snapshotByKey = new Map(savedSnapshots.map((snap) => [snap.key, snap]));
  const pilotCountPresent = REGIONAL_PROFILES_META.filter((pilot) =>
    savedLocations.some(
      (item) =>
        Math.abs(item.latitude - pilot.latitude) < 0.02 &&
        Math.abs(item.longitude - pilot.longitude) < 0.02
    )
  ).length;

  const handleAddPilots = () => {
    addSavedLocations(
      REGIONAL_PROFILES_META.map((p) => ({
        name: p.name,
        admin1: p.admin1,
        country: p.country,
        country_code: p.country_code,
        latitude: p.latitude,
        longitude: p.longitude,
      }))
    );
  };

  const isCurrentSaved = savedLocations.some(
    (item) =>
      Math.abs(item.latitude - location?.latitude) < 0.01 &&
      Math.abs(item.longitude - location?.longitude) < 0.01
  );

  const handleSaveCurrent = () => {
    if (location && location.latitude != null && location.longitude != null) {
      addSavedLocation(location);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 pt-5 pb-12 flex flex-col gap-5" style={{ color: 'var(--text-primary)' }}>
      <div>
        <h1 className="font-display text-2xl font-semibold flex items-center gap-2"><LuBookmark size={21} /> Saved locations</h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>Find a city in Forecast, then save it here.</p>
      </div>
      <LiquidGlass radius={24}>
        <section className="flex flex-col gap-5 p-4 sm:p-5">
          {/* Active location card */}
          <div className="desk-subpanel p-3.5 flex items-center justify-between gap-3">
            <button type="button" className="min-w-0 text-left cursor-pointer" onClick={() => setActiveView('dashboard')}>
              <span className="block text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
                Active forecast
              </span>
              <span className="block text-sm font-semibold truncate mt-0.5" style={{ color: 'var(--text-primary)' }}>
                {location?.name || 'Current location'}
              </span>
              <span className="block text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                {[location?.admin1, location?.country].filter(Boolean).join(', ')}
              </span>
            </button>
            <button
              type="button"
              aria-label="Save current location" onClick={handleSaveCurrent}
              disabled={isCurrentSaved}
              className="topnav-btn shrink-0 text-xs"
              style={{
                backgroundColor: isCurrentSaved ? 'var(--pill-bg)' : 'var(--accent-soft)',
                borderColor: isCurrentSaved ? 'var(--border-hairline)' : 'var(--accent-border)',
                color: isCurrentSaved ? 'var(--text-tertiary)' : 'var(--accent)',
              }}
            >
              {isCurrentSaved ? <LuCheck size={14} /> : <LuBookmarkPlus size={14} />}
              <span>{isCurrentSaved ? 'Saved' : 'Save'}</span>
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Saved cities ({savedLocations.length})
              </span>
              {pilotCountPresent < REGIONAL_PROFILES_META.length && (
                <button
                  type="button"
                  onClick={handleAddPilots}
                  className="inline-flex items-center gap-1 text-[11px] font-medium bg-transparent border-0 cursor-pointer p-0"
                  style={{ color: 'var(--accent)' }}
                >
                  <LuSparkles size={12} aria-hidden="true" />
                  <span>Pin 4 pilots</span>
                </button>
              )}
            </div>

            {savedLocations.length === 0 ? (
              <div
                className="p-4 rounded-xl border text-center text-xs"
                style={{
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-tertiary)',
                }}
              >
                Save your active forecast or pin the four pilot cities to compare risks.
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {savedLocations.map((item, idx) => {
                  const isActive =
                    Math.abs(item.latitude - location?.latitude) < 0.01 &&
                    Math.abs(item.longitude - location?.longitude) < 0.01;
                  const snap = snapshotByKey.get(locationCoordKey(item));
                  return (
                    <div
                      key={`${item.name}-${idx}`}
                      className="flex flex-col gap-2 p-2.5 rounded-xl border transition-colors"
                      style={{
                        backgroundColor: isActive ? 'var(--accent-soft)' : 'var(--bg-surface-2)',
                        borderColor: isActive ? 'var(--accent-border)' : 'var(--border-hairline)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          aria-label={`Open forecast for ${item.name}`}
                          onClick={() => {
                            setLocation(item);
                            setActiveView('dashboard');
                          }}
                          className="flex items-center min-h-11 gap-2.5 min-w-0 flex-1 text-left bg-transparent border-0 cursor-pointer p-0"
                        >
                          <LuMapPin
                            size={15}
                            style={{ color: isActive ? 'var(--accent)' : snap?.tierColor || 'var(--text-tertiary)' }}
                            className="shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                              {item.name}
                            </div>
                            <div className="text-[11px] truncate" style={{ color: 'var(--text-tertiary)' }}>
                              {[item.admin1, item.country].filter(Boolean).join(', ') || `${item.latitude.toFixed(2)}, ${item.longitude.toFixed(2)}`}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeSavedLocation(idx)}
                          aria-label={`Remove ${item.name}`}
                          className="p-1.5 rounded-lg bg-transparent border-0 cursor-pointer hover:bg-[var(--pill-bg-hover)]"
                          style={{ color: 'var(--text-tertiary)' }}
                        >
                          <LuTrash2 size={14} />
                        </button>
                      </div>

                      {snap && (
                        <div className="flex flex-wrap items-center gap-1.5 pl-6 text-[10px] tabular-nums">
                          <span
                            className="px-2 py-0.5 rounded-full border font-semibold"
                            style={{
                              borderColor: snap.tierColor,
                              color: snap.tierColor,
                            }}
                          >
                            {snap.isLoading
                              ? 'Checking risk…'
                              : snap.overallScore != null
                                ? `${snap.overallScore}/100 · ${snap.tierLabel}`
                                : snap.tierLabel}
                          </span>
                          {snap.fetched && <button type="button" className="underline min-h-9 text-xs"
                            onClick={() => { setLocation(item); setActiveView('intelligence'); }}>
                            View intelligence - {snap.dominantHazard} {snap.assessedAt && new Date(snap.assessedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </button>}
                          {snap.mlAvailable && snap.rain6hProb != null && (
                            <span
                              className="px-2 py-0.5 rounded-full border"
                              style={{
                                borderColor: 'var(--border-hairline)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              6h ML {pctText(snap.rain6hProb)}
                            </span>
                          )}
                          <span
                            className="px-2 py-0.5 rounded-full border capitalize"
                            style={{
                              borderColor: 'var(--border-hairline)',
                              color: 'var(--text-tertiary)',
                            }}
                          >
                            {snap.regionalType} · {snap.reportedCount} reported
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="topnav-btn text-sm" onClick={() => setActiveView('dashboard')}>Find a city</button>
            <button type="button" className="topnav-btn text-sm" onClick={() => setActiveView('explore')}><LuMap size={15} /> Compare on map</button>
          </div>
        </section>
      </LiquidGlass>
    </div>
  );
}
