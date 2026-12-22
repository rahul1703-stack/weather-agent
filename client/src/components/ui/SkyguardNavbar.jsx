import { memo } from 'react';
import LiquidGlassNavbar from './LiquidGlassNavbar';

function glyph(children) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="17"
      height="17"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const skyguardItems = [
  {
    label: 'Intelligence',
    fx: 'pop',
    icon: glyph(<path d="M12 2 3 6v6q0 6 9 10 9-4 9-10V6ZM12 7v5m0 4v.1" />),
  },
  {
    label: 'Forecast',
    fx: 'drop',
    icon: glyph(
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),
  },
  {
    label: 'Map',
    fx: 'spin',
    icon: glyph(<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15M15 6v15" />),
  },
  {
    label: 'Saved',
    fx: 'pop',
    icon: glyph(<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />),
  },
  {
    label: 'Settings',
    fx: 'wave',
    icon: glyph(
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.09a2 2 0 0 1 1 1.73v.5a2 2 0 0 1-1 1.73l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.73l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      </>
    ),
  },
];

const SkyguardNavbar = memo(function SkyguardNavbar({
  active = 'Forecast',
  tone = 'dark',
  onNavigate,
  sound = false,
}) {
  const index = skyguardItems.findIndex((item) => item.label === active);
  return (
    <div className="sg-nimbus">
      <LiquidGlassNavbar
        items={skyguardItems}
        active={active === undefined ? undefined : Math.max(0, index)}
        onChange={(_, item) => onNavigate?.(item.label)}
        compact={false}
        tone={tone}
        sound={sound}
      />
    </div>
  );
});

export default SkyguardNavbar;
