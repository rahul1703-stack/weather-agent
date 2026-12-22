import { lazy, memo, Suspense, useCallback, useEffect, useState } from 'react';
import useAppStore from '../../stores/appStore';

const SkyguardNavbar = lazy(() => import('./SkyguardNavbar'));
const MOBILE_NAV_QUERY = '(max-width: 780px)';

/**
 * BottomNavBar — Mobile responsive navigation footer (`<= 780px`), lazily loaded
 * only when the mobile media query matches so desktop viewports never initialize
 * the mobile WebGL shader or observers.
 */
const BottomNavBar = memo(function BottomNavBar({
  activeView,
  setActiveView,
  onOpenDrawer,
  onCloseDrawer,
  isLocationsOpen,
}) {
  const skyTone = useAppStore((s) => s.skyTone);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia(MOBILE_NAV_QUERY).matches
  );

  useEffect(() => {
    const mq = window.matchMedia(MOBILE_NAV_QUERY);
    const onChange = (e) => setIsMobile(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const activeTab = isLocationsOpen ? 'Saved' : {
    intelligence: 'Intelligence',
    simulator: 'Intelligence',
    explore: 'Map',
    settings: 'Settings',
  }[activeView] ?? 'Forecast';

  const handleNavigate = useCallback(
    (name) => {
      if (name === 'Saved') {
        onOpenDrawer?.();
        return;
      }
      onCloseDrawer?.();
      if (name === 'Intelligence') setActiveView('intelligence');
      else if (name === 'Map') setActiveView('explore');
      else if (name === 'Settings') setActiveView('settings');
      else setActiveView('dashboard');
    },
    [onOpenDrawer, onCloseDrawer, setActiveView]
  );

  if (!isMobile) return null;

  return (
    <div className="sg-mobile-footer-nav">
      <Suspense fallback={null}>
        <SkyguardNavbar active={activeTab} tone={skyTone} onNavigate={handleNavigate} />
      </Suspense>
    </div>
  );
});

export default BottomNavBar;
