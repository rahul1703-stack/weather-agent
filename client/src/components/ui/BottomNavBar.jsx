import { LuBookmark, LuLayoutGrid, LuMap, LuSettings } from 'react-icons/lu';
import LiquidGlass from './LiquidGlass';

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
    <LiquidGlass
      radius={22}
      bezel={22}
      strength={44}
      blur={0.8}
      className="mobile-nav"
      style={{ position: 'fixed', left: 12, right: 12, bottom: 12, zIndex: 40, height: 60 }}
    >
      <nav className="w-full h-[60px] flex items-center justify-around" aria-label="Mobile navigation">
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
    </LiquidGlass>
  );
}
