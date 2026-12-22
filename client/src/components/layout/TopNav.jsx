import { memo, useEffect, useRef, useState } from 'react';
import {
  LuBookmark,
  LuCloudSun,
  LuCrosshair,
  LuLayoutGrid,
  LuMap,
  LuMapPin,
  LuRefreshCw,
  LuSearch,
  LuSettings,
  LuShieldAlert,
  LuSlidersHorizontal,
  LuSparkles,
  LuX,
} from 'react-icons/lu';
import useAppStore from '../../stores/appStore';
import { useLocationSearch } from '../../hooks/useLocationSearch';

function TopNav({ onRefresh, onLocateGPS, isRefreshing = false }) {
  const activeView = useAppStore((s) => s.activeView);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const units = useAppStore((s) => s.units);
  const toggleUnits = useAppStore((s) => s.toggleUnits);
  const setLocation = useAppStore((s) => s.setLocation);
  const savedCount = useAppStore((s) => s.savedLocations.length);
  const openAssistant = useAppStore((s) => s.openAssistant);

  const recent = useAppStore(s => s.recent);
  const { query, setQuery, results: matches, loading, error, clear } = useLocationSearch();
  const results = query ? matches : recent;
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(-1);
  const [isMac] = useState(() =>
    typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
  );
  const inputRef = useRef(null);
  const searchBoxRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        const box = searchBoxRef.current;
        if (!box || box.getClientRects().length === 0) return;
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        setDropdownOpen(true);
      } else if (e.key === 'Escape') {
        setDropdownOpen(false);
        setHighlightedIdx(-1);
        inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const handleOutside = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setDropdownOpen(false);
        setHighlightedIdx(-1);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, []);

  useEffect(() => {
    setDropdownOpen(false);
    setQuery('');
    setHighlightedIdx(-1);
    inputRef.current?.blur();
  }, [activeView, setQuery]);

  const handleSelect = (place) => {
    if (!place) return;
    setLocation(place);
    useAppStore.getState().rememberSearch(place);
    if (activeView === 'settings' || activeView === 'simulator') setActiveView('dashboard');
    window.scrollTo({ top: 0, behavior: 'instant' });
    clear();
    setDropdownOpen(false);
    setHighlightedIdx(-1);
    inputRef.current?.blur();
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!results.length) return;
      e.preventDefault();
      setDropdownOpen(true);
      setHighlightedIdx((prev) => {
        if (prev === -1 && e.key === 'ArrowUp') return results.length - 1;
        return (prev + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
      });
    } else if (e.key === 'Enter' && dropdownOpen && results.length > 0) {
      e.preventDefault();
      handleSelect(results[highlightedIdx >= 0 ? highlightedIdx : 0]);
    }
  };

  return (
    <div className="sg-top-header" data-view={activeView} data-search-open={dropdownOpen}>
      <header className="sg-header" aria-label="Primary navigation">
        <button
          type="button"
          onClick={() => setActiveView('dashboard')}
          className="sg-brand"
          aria-label="SkyGuard home"
        >
          <span className="sg-logo">
            <LuCloudSun size={24} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="sg-brand-text">
            <strong>SkyGuard</strong>
            <small>Forecast Desk</small>
          </span>
        </button>

        <nav className="sg-nav" aria-label="Primary navigation">
          <button
            type="button"
            onClick={() => setActiveView('intelligence')}
            className="sg-tab"
            aria-current={activeView === 'intelligence' ? 'page' : undefined}
          >
            <LuShieldAlert size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>Intelligence</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('dashboard')}
            className="sg-tab"
            aria-current={activeView === 'dashboard' ? 'page' : undefined}
          >
            <LuLayoutGrid size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>Forecast</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('explore')}
            className="sg-tab"
            aria-current={activeView === 'explore' ? 'page' : undefined}
          >
            <LuMap size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>Map</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('simulator')}
            className="sg-tab"
            aria-current={activeView === 'simulator' ? 'page' : undefined}
          >
            <LuSlidersHorizontal size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>Simulator</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('settings')}
            className="sg-tab"
            aria-current={activeView === 'settings' ? 'page' : undefined}
          >
            <LuSettings size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>Settings</span>
          </button>
        </nav>

        {activeView === 'dashboard' && (
        <div ref={searchBoxRef} className="sg-search">
          <form
            role="search"
            className="sg-search-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (results.length > 0) handleSelect(results[highlightedIdx >= 0 ? highlightedIdx : 0]);
            }}
          >
            <LuSearch size={18} strokeWidth={1.8} aria-hidden="true" />
            <input
              ref={inputRef}
              type="search"
              enterKeyHint="search"
              role="combobox"
              value={query}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setDropdownOpen(true);
                setHighlightedIdx(-1);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search cities"
              aria-label="Search cities"
              aria-autocomplete="list"
              aria-expanded={dropdownOpen && (results.length > 0 || loading)}
              aria-controls="sg-search-results"
              aria-activedescendant={highlightedIdx >= 0 ? `sg-option-${highlightedIdx}` : undefined}
              aria-keyshortcuts="Control+k Meta+k"
              autoComplete="off"
            />
            {query ? (
              <button
                type="button"
                className="sg-clear-btn"
                onClick={() => {
                  clear();
                  inputRef.current?.focus();
                }}
                aria-label="Clear search"
              >
                <LuX size={16} />
              </button>
            ) : (
              <kbd className="sg-kbd">{isMac ? '⌘ K' : 'Ctrl K'}</kbd>
            )}
          </form>

          {dropdownOpen && query.trim().length >= 2 && !loading && !results.length && (
            <div role="status" className="sg-results">
              <div className="sg-notice">{error ? 'Search unavailable. Try again.' : 'No matching cities found.'}</div>
            </div>
          )}
          {dropdownOpen && (results.length > 0 || loading) && (
            <div id="sg-search-results" className="sg-results" role="listbox" aria-label="Locations">
              {loading && results.length === 0 ? (
                <div className="sg-notice">Searching places…</div>
              ) : (
                results.map((place, idx) => (
                  <button
                    key={`${place.latitude}-${place.longitude}-${idx}`}
                    id={`sg-option-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={highlightedIdx === idx}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelect(place)}
                    className="sg-option"
                  >
                    <LuMapPin size={17} strokeWidth={1.8} aria-hidden="true" />
                    <span className="truncate font-medium">{place.name}</span>
                    <span className="sg-option-sub truncate">
                      {[place.admin1, place.country].filter(Boolean).join(', ')}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        )}
        <div className="sg-actions" role="group" aria-label="Forecast tools">
          <button
            type="button"
            onClick={toggleUnits}
            title={units === 'metric' ? 'Switch to Fahrenheit' : 'Switch to Celsius'}
            aria-label={units === 'metric' ? 'Switch to Fahrenheit' : 'Switch to Celsius'}
            className="sg-action-btn tabular-nums"
          >
            {units === 'metric' ? '°C' : '°F'}
          </button>
          <button
            type="button"
            onClick={() => {
              clear();
              setDropdownOpen(false);
              if (activeView === 'settings' || activeView === 'simulator') setActiveView('dashboard');
              window.scrollTo({ top: 0, behavior: 'instant' });
              onLocateGPS();
            }}
            title="Use current location"
            aria-label="Use current location"
            className="sg-action-btn sg-locate"
          >
            <LuCrosshair size={18} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            title="Refresh forecast"
            aria-label="Refresh forecast"
            aria-busy={isRefreshing}
            className="sg-action-btn"
          >
            <LuRefreshCw
              size={18}
              strokeWidth={1.8}
              className={isRefreshing ? 'animate-spin' : ''}
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            onClick={() => openAssistant('live')}
            title="Ask AI assistant"
            aria-label="Ask AI assistant"
            className="sg-action-btn"
          >
            <LuSparkles size={18} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setActiveView('saved')}
            aria-current={activeView === 'saved' ? 'page' : undefined}
            title="Saved locations"
            aria-label="Saved locations"
            className="sg-action-btn relative"
          >
            <LuBookmark size={18} strokeWidth={1.8} aria-hidden="true" />
            {savedCount > 0 && <span className="sg-badge">{savedCount}</span>}
          </button>
        </div>
      </header>
    </div>
  );
}

export default memo(TopNav);
