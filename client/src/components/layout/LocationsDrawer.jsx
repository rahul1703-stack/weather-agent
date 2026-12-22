import { useEffect } from 'react';
import {
  LuBookmark,
  LuBookmarkPlus,
  LuCheck,
  LuMap,
  LuMapPin,
  LuSearch,
  LuSlidersHorizontal,
  LuSparkles,
  LuTrash2,
  LuX,
} from 'react-icons/lu';
import useAppStore from '../../stores/appStore';
import { useLocationSearch } from '../../hooks/useLocationSearch';
import { useSavedLocationHazards } from '../../hooks/useSavedLocationHazards';
import { REGIONAL_PROFILES_META, locationCoordKey } from '../../utils/mapIntelligence';
import LiquidGlass from '../ui/LiquidGlass';

/**
 * LocationsDrawer — Slide-over saved cities manager with live geocoding search
 * and per-station Phase 8 hazard risk monitoring.
 */
export default function LocationsDrawer({ isOpen, onClose }) {
  const location = useAppStore((s) => s.location);
  const setLocation = useAppStore((s) => s.setLocation);
  const savedLocations = useAppStore((s) => s.savedLocations);
  const addSavedLocation = useAppStore((s) => s.addSavedLocation);
  const addSavedLocations = useAppStore((s) => s.addSavedLocations);
  const removeSavedLocation = useAppStore((s) => s.removeSavedLocation);
  const setActiveView = useAppStore((s) => s.setActiveView);

  const { query, setQuery, results, clear } = useLocationSearch();
  const { savedSnapshots } = useSavedLocationHazards(savedLocations, {
    activeLocation: location,
    enabled: isOpen,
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

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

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

  const handleAddFromSearch = (place) => {
    addSavedLocation(place);
    setLocation(place);
    clear();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Saved locations"
      className="fixed inset-0 z-50 flex justify-end"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <LiquidGlass
        radius={24}
        bezel={26}
        strength={48}
        blur={0.8}
        className="relative z-10 w-full max-w-sm h-full overflow-hidden"
        style={{ height: '100%' }}
      >
        <aside className="w-full h-[100dvh] max-h-[100dvh] flex flex-col overflow-hidden">
        <div
          className="px-5 py-4 flex items-center justify-between border-b"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2">
            <LuBookmark size={17} strokeWidth={1.6} style={{ color: 'var(--accent)' }} aria-hidden="true" />
            <h2 className="font-display text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
              Saved locations
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="topnav-icon-btn"
          >
            <LuX size={16} />
          </button>
        </div>

        <div className="p-5 flex-1 overflow-y-auto flex flex-col gap-5">
          {/* Active location card */}
          <div className="desk-subpanel p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
                Active forecast
              </p>
              <p className="text-sm font-semibold truncate mt-0.5" style={{ color: 'var(--text-primary)' }}>
                {location?.name || 'Current location'}
              </p>
              <p className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                {[location?.admin1, location?.country].filter(Boolean).join(', ')}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveCurrent}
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

          {/* Search to add city */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Add another city
            </label>
            <div
              className="flex items-center gap-2 h-9 px-3 rounded-lg border"
              style={{
                backgroundColor: 'var(--bg-surface-2)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <LuSearch size={14} style={{ color: 'var(--text-tertiary)' }} aria-hidden="true" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search city name…"
                className="w-full bg-transparent border-0 outline-none text-sm"
                style={{ color: 'var(--text-primary)' }}
              />
            </div>

            {results.length > 0 && (
              <div
                className="rounded-lg border overflow-hidden"
                style={{
                  backgroundColor: 'var(--bg-surface-2)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                {results.slice(0, 5).map((place, i) => (
                  <button
                    key={`${place.latitude}-${place.longitude}-${i}`}
                    type="button"
                    onClick={() => handleAddFromSearch(place)}
                    className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left bg-transparent border-0 border-b last:border-b-0 cursor-pointer hover:bg-[var(--pill-bg-hover)]"
                    style={{ borderColor: 'var(--separator-light)' }}
                  >
                    <span className="text-xs font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                      {place.name}
                    </span>
                    <span className="text-[11px] truncate shrink-0" style={{ color: 'var(--text-tertiary)' }}>
                      {[place.admin1, place.country].filter(Boolean).join(', ')}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Saved list with Phase 8 hazard telemetry */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Monitored stations ({savedLocations.length})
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
                No saved locations yet. Save the active city, search above, or pin the 4 climate pilots to monitor multi-city risk.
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
                          onClick={() => {
                            setLocation(item);
                            onClose();
                          }}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left bg-transparent border-0 cursor-pointer p-0"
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
                          {snap.mlAvailable && snap.rain6hProb != null && (
                            <span
                              className="px-2 py-0.5 rounded-full border"
                              style={{
                                borderColor: 'var(--border-hairline)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              6h ML {Math.round(snap.rain6hProb * 100)}%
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
        </div>

        <div
          className="px-5 py-3.5 border-t flex items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <button
            type="button"
            onClick={() => {
              setActiveView('explore');
              onClose();
            }}
            className="topnav-btn text-xs"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--accent-border)',
              color: 'var(--accent)',
            }}
          >
            <LuMap size={14} />
            <span>Compare on map</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveView('settings');
              onClose();
            }}
            className="topnav-btn text-xs"
          >
            <LuSlidersHorizontal size={14} />
            <span>Units</span>
          </button>
        </div>
        </aside>
      </LiquidGlass>
    </div>
  );
}
