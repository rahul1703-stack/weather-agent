import { LuBookmark, LuLayoutGrid, LuMap, LuSettings } from 'react-icons/lu';

/**
 * BottomNavBar — Mobile/tablet fixed navigation bar (< 1024px).
 */
export default function BottomNavBar({ activeView, setActiveView, onOpenDrawer, isLocationsOpen }) {
  const items = [
    { id: 'dashboard', label: 'Forecast', Icon: LuLayoutGrid },
    { id: 'explore', label: 'Map', Icon: LuMap },
    { id: 'locations', label: 'Saved', Icon: LuBookmark },
    { id: 'settings', label: 'Settings', Icon: LuSettings },
  ];

  return (
    <nav className="mobile-nav" aria-label="Mobile navigation">
      {items.map(({ id, label, Icon }) => {
        const isActive =
          (id === 'locations' && isLocationsOpen) ||
          (id !== 'locations' && !isLocationsOpen && activeView === id);
        return (
          <button
            key={id}
            type="button"
            onClick={() => {
              if (id === 'locations') {
                onOpenDrawer?.();
              } else {
                setActiveView(id);
              }
            }}
            className={`mobile-nav-btn ${isActive ? 'is-active' : ''}`}
            aria-current={isActive ? 'page' : undefined}
          >
            <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
