import { useEffect, useRef, useState } from 'react';
import {
  LuBookmark,
  LuCloudSun,
  LuCrosshair,
  LuLayoutGrid,
  LuMap,
  LuMoon,
  LuRefreshCw,
  LuSearch,
  LuSettings,
  LuSun,
  LuX,
} from 'react-icons/lu';
import useAppStore from '../../stores/appStore';
import { useLocationSearch } from '../../hooks/useLocationSearch';
import LiquidGlass from '../ui/LiquidGlass';

/**
 * TopNav — Fixed Forecast Desk navigation bar with Ctrl+K place search,
 * view switcher, unit toggle, theme toggle, GPS, refresh, and saved locations.
 */
export default function TopNav({ onRefresh, onLocateGPS, onOpenDrawer, isRefreshing = false }) {
  const activeView = useAppStore((s) => s.activeView);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const units = useAppStore((s) => s.units);
  const toggleUnits = useAppStore((s) => s.toggleUnits);
  const setLocation = useAppStore((s) => s.setLocation);
  const savedCount = useAppStore((s) => s.savedLocations.length);

  const { query, setQuery, results, loading, clear } = useLocationSearch();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const inputRef = useRef(null);
  const searchBoxRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setDropdownOpen(true);
      } else if (e.key === 'Escape') {
        setDropdownOpen(false);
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
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSelect = (place) => {
    setLocation(place);
    clear();
    setDropdownOpen(false);
  };

  return (
    <LiquidGlass
      as="header"
      radius={0}
      blur={2.5}
      refraction={24}
      chromatic={false}
      tint="var(--bg-header)"
      interactive={false}
      className="topnav-shell"
      aria-label="Primary navigation"
    >
      <div className="max-w-[1440px] h-full mx-auto px-4 lg:px-6 flex items-center justify-between gap-3">
        {/* Brand + Desktop View Tabs */}
        <div className="flex items-center gap-5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveView('dashboard')}
            className="flex items-center gap-2.5 bg-transparent border-0 p-0 cursor-pointer text-left"
          >
            <span
              className="w-8 h-8 rounded-lg flex items-center justify-center border"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent-border)',
                color: 'var(--accent)',
              }}
            >
              <LuCloudSun size={18} strokeWidth={1.6} aria-hidden="true" />
            </span>
            <span className="hidden sm:flex flex-col leading-none">
              <span className="font-display text-sm font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                SkyGuard
              </span>
              <span className="text-[11px] mt-0.5" style={{ color: 'var(--text-tertiary)' }}>
                Forecast Desk
              </span>
            </span>
          </button>

          <nav className="hidden lg:flex items-center gap-1" aria-label="Views">
            <button
              type="button"
              onClick={() => setActiveView('dashboard')}
              className={`topnav-btn ${activeView === 'dashboard' ? 'is-active' : ''}`}
              aria-current={activeView === 'dashboard' ? 'page' : undefined}
            >
              <LuLayoutGrid size={15} strokeWidth={1.6} aria-hidden="true" />
              <span>Forecast</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('explore')}
              className={`topnav-btn ${activeView === 'explore' ? 'is-active' : ''}`}
              aria-current={activeView === 'explore' ? 'page' : undefined}
            >
              <LuMap size={15} strokeWidth={1.6} aria-hidden="true" />
              <span>Map</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('settings')}
              className={`topnav-btn ${activeView === 'settings' ? 'is-active' : ''}`}
              aria-current={activeView === 'settings' ? 'page' : undefined}
            >
              <LuSettings size={15} strokeWidth={1.6} aria-hidden="true" />
              <span>Settings</span>
            </button>
          </nav>
        </div>

        {/* Central Place Search */}
        <div ref={searchBoxRef} className="relative flex-1 max-w-md">
          <div
            className="flex items-center gap-2 h-9 px-3 rounded-lg border transition-colors"
            style={{
              backgroundColor: 'var(--bg-surface-2)',
              borderColor: dropdownOpen ? 'var(--accent-border)' : 'var(--border-hairline)',
            }}
          >
            <LuSearch size={15} strokeWidth={1.6} style={{ color: 'var(--text-tertiary)' }} aria-hidden="true" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setDropdownOpen(true);
              }}
              placeholder="Search city or coordinates"
              aria-label="Search city"
              className="w-full bg-transparent border-0 outline-none text-sm placeholder:text-[var(--text-tertiary)]"
              style={{ color: 'var(--text-primary)' }}
            />
            {query ? (
              <button
                type="button"
                onClick={clear}
                aria-label="Clear search"
                className="p-0.5 rounded cursor-pointer bg-transparent border-0"
                style={{ color: 'var(--text-tertiary)' }}
              >
                <LuX size={14} />
              </button>
            ) : (
              <kbd
                className="hidden md:inline-block text-[11px] px-1.5 py-0.5 rounded border font-sans shrink-0"
                style={{
                  color: 'var(--text-tertiary)',
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                Ctrl K
              </kbd>
            )}
          </div>

          {dropdownOpen && (results.length > 0 || loading) && (
            <LiquidGlass
              radius={12}
              blur={2.5}
              refraction={26}
              chromatic={false}
              tint="var(--bg-overlay)"
              interactive={false}
              enableFilter={false}
              className="absolute left-0 right-0 mt-1.5 overflow-hidden z-50"
              style={{ boxShadow: 'var(--shadow-overlay)' }}
              role="listbox"
              aria-label="City search results"
            >
              {loading && results.length === 0 ? (
                <div className="px-3.5 py-3 text-xs" style={{ color: 'var(--text-tertiary)' }}>
                  Searching places…
                </div>
              ) : (
                results.map((place, idx) => (
                  <button
                    key={`${place.latitude}-${place.longitude}-${idx}`}
                    type="button"
                    role="option"
                    onClick={() => handleSelect(place)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left bg-transparent border-0 border-b last:border-b-0 cursor-pointer hover:bg-[var(--pill-bg-hover)] transition-colors"
                    style={{ borderColor: 'var(--separator-light)' }}
                  >
                    <span className="text-sm font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                      {place.name}
                    </span>
                    <span className="text-xs truncate shrink-0" style={{ color: 'var(--text-tertiary)' }}>
                      {[place.admin1, place.country].filter(Boolean).join(', ')}
                    </span>
                  </button>
                ))
              )}
            </LiquidGlass>
          )}
        </div>

        {/* Right Action Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleUnits}
            title="Switch °C / °F"
            aria-label={`Switch temperature unit, currently ${units === 'metric' ? 'Celsius' : 'Fahrenheit'}`}
            className="topnav-icon-btn text-xs font-semibold tabular-nums"
          >
            {units === 'metric' ? '°C' : '°F'}
          </button>
          <button
            type="button"
            onClick={onLocateGPS}
            title="Use GPS location"
            aria-label="Use my location"
            className="topnav-icon-btn"
          >
            <LuCrosshair size={16} strokeWidth={1.6} />
          </button>
          <button
            type="button"
            onClick={onRefresh}
            title="Refresh forecast"
            aria-label="Refresh forecast"
            className="topnav-icon-btn"
          >
            <LuRefreshCw
              size={16}
              strokeWidth={1.6}
              className={isRefreshing ? 'animate-spin' : ''}
            />
          </button>
          <button
            type="button"
            onClick={onOpenDrawer}
            title="Saved locations"
            aria-label="Open saved locations"
            className="topnav-icon-btn relative"
          >
            <LuBookmark size={16} strokeWidth={1.6} />
            {savedCount > 0 && (
              <span
                className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-semibold flex items-center justify-center tabular-nums"
                style={{ backgroundColor: 'var(--accent)', color: '#04121d' }}
              >
                {savedCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label="Toggle color theme"
            className="topnav-icon-btn"
          >
            {theme === 'dark' ? <LuSun size={16} strokeWidth={1.6} /> : <LuMoon size={16} strokeWidth={1.6} />}
          </button>
        </div>
      </div>
    </LiquidGlass>
  );
}
