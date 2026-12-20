import { useEffect } from 'react';
import {
  LuBookmark,
  LuBookmarkPlus,
  LuCheck,
  LuMapPin,
  LuSearch,
  LuSlidersHorizontal,
  LuTrash2,
  LuX,
} from 'react-icons/lu';
import useAppStore from '../../stores/appStore';
import { useLocationSearch } from '../../hooks/useLocationSearch';

/**
 * LocationsDrawer — Slide-over saved cities manager with live geocoding search.
 */
export default function LocationsDrawer({ isOpen, onClose }) {
  const location = useAppStore((s) => s.location);
  const setLocation = useAppStore((s) => s.setLocation);
  const savedLocations = useAppStore((s) => s.savedLocations);
  const addSavedLocation = useAppStore((s) => s.addSavedLocation);
  const removeSavedLocation = useAppStore((s) => s.removeSavedLocation);
  const setActiveView = useAppStore((s) => s.setActiveView);

  const { query, setQuery, results, clear } = useLocationSearch();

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

      <aside
        className="relative z-10 w-full max-w-sm h-full flex flex-col border-l overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-overlay)',
          backdropFilter: 'var(--glass-blur)',
          WebkitBackdropFilter: 'var(--glass-blur)',
          borderColor: 'var(--border-hairline)',
          boxShadow: 'var(--shadow-overlay)',
        }}
      >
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

          {/* Saved list */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Pinned places ({savedLocations.length})
              </span>
            </div>

            {savedLocations.length === 0 ? (
              <div
                className="p-4 rounded-xl border text-center text-xs"
                style={{
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-tertiary)',
                }}
              >
                No saved locations yet. Save the active city or search above to pin stations.
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {savedLocations.map((item, idx) => {
                  const isActive =
                    Math.abs(item.latitude - location?.latitude) < 0.01 &&
                    Math.abs(item.longitude - location?.longitude) < 0.01;
                  return (
                    <div
                      key={`${item.name}-${idx}`}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-colors"
                      style={{
                        backgroundColor: isActive ? 'var(--accent-soft)' : 'var(--bg-surface-2)',
                        borderColor: isActive ? 'var(--accent-border)' : 'var(--border-hairline)',
                      }}
                    >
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
                          style={{ color: isActive ? 'var(--accent)' : 'var(--text-tertiary)' }}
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
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div
          className="px-5 py-3.5 border-t flex items-center justify-between"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <button
            type="button"
            onClick={() => {
              setActiveView('settings');
              onClose();
            }}
            className="topnav-btn text-xs"
          >
            <LuSlidersHorizontal size={14} />
            <span>Units & preferences</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
