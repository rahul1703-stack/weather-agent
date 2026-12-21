import { memo } from 'react';
import LiquidGlassNavbar from './LiquidGlassNavbar';

function glyph(children) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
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

const styles = `
.sg-nimbus {container-type:inline-size; padding-bottom:env(safe-area-inset-bottom,0px)}
.sg-nimbus .nimbus-nav {box-sizing:border-box;display:flex;width:100%;gap:2px;
  font-family:var(--font-sans,Inter,system-ui,sans-serif);overflow:clip;overflow-clip-margin:3px;
  box-shadow:0 12px 32px -12px #00193977,0 3px 8px #0c31551a}
.sg-nimbus .nimbus-nav[data-tone=dark] {--n-tint:rgba(9,37,79,.67);--n-rim:#ffffff99;
  --n-fg:#fff;--n-fg-soft:#e0edff}
.sg-nimbus .nimbus-nav[data-tone=light] {--n-tint:#e3f2ffba;--n-fg:#032f59;--n-fg-soft:#213e61}
.sg-nimbus .nimbus-nav .nimbus-item {box-sizing:border-box;flex:1 1 0;min-width:0;
  height:62px;justify-content:center;flex-direction:column;gap:6px;padding:0;
  touch-action:manipulation;font-size:clamp(12px,3.35cqw,14px);font-weight:550}
.sg-nimbus .nimbus-nav .nimbus-item[aria-current=page]{font-weight:700}
.sg-nimbus [data-tone=dark] .nimbus-item[aria-current=page]{text-shadow:0 1px 4px #002951}
.sg-nimbus [data-tone=dark] .nimbus-item[aria-current=page] svg{color:#89efff;filter:drop-shadow(0 1px 3px #063c73)}
.sg-nimbus [data-tone=dark] .nimbus-drop {background:radial-gradient(110% 90% at 35% 0%,#c8fbff75,transparent 63%),#50c4ff42}
.sg-nimbus .nimbus-nav .nimbus-item:focus-visible{outline:2px solid var(--n-fg);outline-offset:1px}
@container(max-width:340px){.sg-nimbus .nimbus-nav .nimbus-item{font-size:11.5px;height:56px}}
@media(forced-colors:active){.sg-nimbus .nimbus-item[aria-current=page]{outline:2px solid Highlight}}
`;

const SkyguardNavbar = memo(function SkyguardNavbar({
  active = 'Forecast',
  tone = 'dark',
  onNavigate,
  sound = false,
}) {
  const index = skyguardItems.findIndex((item) => item.label === active);
  return (
    <div className="sg-nimbus">
      <style>{styles}</style>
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
