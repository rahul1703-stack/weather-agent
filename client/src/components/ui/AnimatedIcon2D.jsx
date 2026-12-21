import { memo, useId, useMemo } from 'react';
import clearDay from '@meteocons/svg/flat/clear-day.svg?raw';
import clearNight from '@meteocons/svg/flat/clear-night.svg?raw';
import cloudy from '@meteocons/svg/flat/cloudy.svg?raw';
import partlyCloudyDay from '@meteocons/svg/flat/partly-cloudy-day.svg?raw';
import partlyCloudyNight from '@meteocons/svg/flat/partly-cloudy-night.svg?raw';
import fog from '@meteocons/svg/flat/fog.svg?raw';
import rain from '@meteocons/svg/flat/rain.svg?raw';
import drizzle from '@meteocons/svg/flat/drizzle.svg?raw';
import snow from '@meteocons/svg/flat/snow.svg?raw';
import thunderstorms from '@meteocons/svg/flat/thunderstorms.svg?raw';
import humidity from '@meteocons/svg/flat/humidity.svg?raw';
import horizon from '@meteocons/svg/flat/horizon.svg?raw';
import barometer from '@meteocons/svg/flat/barometer.svg?raw';
import uvIndex from '@meteocons/svg/flat/uv-index.svg?raw';
import sunrise from '@meteocons/svg/flat/sunrise.svg?raw';
import sunset from '@meteocons/svg/flat/sunset.svg?raw';
import moonNew from '@meteocons/svg/flat/moon-waxing-crescent.svg?raw';
import tideHigh from '@meteocons/svg/flat/water-tide-high.svg?raw';
import wind from '@meteocons/svg/flat/wind.svg?raw';
import haze from '@meteocons/svg/flat/haze.svg?raw';
import weatherAlarm from '@meteocons/svg/flat/weather-alarm.svg?raw';

const rawIcons = {
  'clear-day': clearDay,
  'clear-night': clearNight,
  cloudy,
  'partly-cloudy-day': partlyCloudyDay,
  'partly-cloudy-night': partlyCloudyNight,
  fog,
  rain,
  drizzle,
  snow,
  thunderstorms,
  humidity,
  horizon,
  barometer,
  'uv-index': uvIndex,
  sunrise,
  sunset,
  moon: moonNew,
  tide: tideHigh,
  wind,
  haze,
  alert: weatherAlarm,
};

/**
 * Strip the outer <svg> wrapper and remap fixed dark-mode palette hexes to
 * theme-aware CSS variables so 2D clouds, mist, moons, and snow never blend
 * into light surfaces.
 */
function normalizeSvgInner(rawSvg) {
  const inner = rawSvg
    .replace(/^[\s\S]*?<svg[^>]*>/i, '')
    .replace(/<\/svg>\s*$/i, '');

  return inner
    .replace(
      /(id="Cloud_2"[^>]*fill=")#F3F7FE(")/gi,
      '$1var(--icon-cloud-fill)$2 stroke="var(--icon-cloud-stroke)" stroke-width="2.2" stroke-linejoin="round"'
    )
    .replace(/#F3F7FE/gi, 'var(--icon-cloud-fill)')
    .replace(/#E2E8F0/gi, 'var(--icon-mist-stroke)')
    .replace(/#86C3DB/gi, 'var(--icon-snow-fill)')
    .replace(/#72B9D5/gi, 'var(--icon-moon-fill)')
    .replace(/#F8AF18/gi, 'var(--icon-sun-fill)')
    .replace(/#F6A823/gi, 'var(--icon-sun-fill)')
    .replace(/#0A5AD4/gi, 'var(--icon-rain-stroke)')
    .replace(/#202939/gi, 'var(--icon-ink-stroke)');
}

function prepareIcon(rawSvg) {
  const inner = normalizeSvgInner(rawSvg);
  const ids = new Set();
  inner.replace(/\b(?:clipPath|mask)[^>]*\bid="([^"]+)"/g, (_, id) => {
    ids.add(id);
    return _;
  });
  inner.replace(/\bid="((?:clip|mask)[^"]+)"/g, (_, id) => {
    ids.add(id);
    return _;
  });
  return { inner, ids: Array.from(ids) };
}

const normalizedIcons = Object.fromEntries(
  Object.entries(rawIcons).map(([key, svg]) => [key, prepareIcon(svg)])
);

function scopeSvgIds({ inner, ids }, scope) {
  if (ids.length === 0) return inner;
  let scoped = inner;
  for (const id of ids) {
    const nextId = `${id}_${scope}`;
    scoped = scoped
      .replaceAll(`id="${id}"`, `id="${nextId}"`)
      .replaceAll(`url(#${id})`, `url(#${nextId})`);
  }
  return scoped;
}

const AnimatedIcon2D = memo(function AnimatedIcon2D({
  name,
  label,
  size = 56,
  className = '',
}) {
  const uid = useId().replace(/:/g, '');
  const iconEntry = normalizedIcons[name] || normalizedIcons.cloudy;
  const scopedInner = useMemo(() => scopeSvgIds(iconEntry, uid), [iconEntry, uid]);

  return (
    <svg
      viewBox="0 0 128 128"
      width={size}
      height={size}
      fill="none"
      className={`animated-weather-icon shrink-0 ${className}`}
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      dangerouslySetInnerHTML={{ __html: scopedInner }}
    />
  );
});

export default AnimatedIcon2D;
