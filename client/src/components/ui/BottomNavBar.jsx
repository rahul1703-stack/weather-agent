import { memo, useCallback } from 'react';
import useAppStore from '../../stores/appStore';
import SkyguardNavbar from './SkyguardNavbar';

/**
 * BottomNavBar — Mobile responsive navigation footer (`<= 780px`), powered by
 * Nimbus UI Waterline liquid glass navbar and synced automatically to skyTone.
 */
const BottomNavBar = memo(function BottomNavBar({
  activeView,
  setActiveView,
  onOpenDrawer,
  onCloseDrawer,
  isLocationsOpen,
}) {
  const skyTone = useAppStore((s) => s.skyTone);

  const activeTab = isLocationsOpen
    ? 'Saved'
    : activeView === 'explore'
      ? 'Map'
      : activeView === 'settings'
        ? 'Settings'
        : 'Forecast';

  const handleNavigate = useCallback(
    (name) => {
      if (name === 'Saved') {
        onOpenDrawer?.();
        return;
      }
      onCloseDrawer?.();
      if (name === 'Map') setActiveView('explore');
      else if (name === 'Settings') setActiveView('settings');
      else setActiveView('dashboard');
    },
    [onOpenDrawer, onCloseDrawer, setActiveView]
  );

  return (
    <div className="sg-mobile-footer-nav">
      <SkyguardNavbar active={activeTab} tone={skyTone} onNavigate={handleNavigate} />
    </div>
  );
});

export default BottomNavBar;
