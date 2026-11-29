import clearDay from '@meteocons/svg/flat/clear-day.svg';
import clearNight from '@meteocons/svg/flat/clear-night.svg';
import cloudy from '@meteocons/svg/flat/cloudy.svg';
import partlyCloudyDay from '@meteocons/svg/flat/partly-cloudy-day.svg';
import partlyCloudyNight from '@meteocons/svg/flat/partly-cloudy-night.svg';
import fog from '@meteocons/svg/flat/fog.svg';
import rain from '@meteocons/svg/flat/rain.svg';
import drizzle from '@meteocons/svg/flat/drizzle.svg';
import snow from '@meteocons/svg/flat/snow.svg';
import thunderstorms from '@meteocons/svg/flat/thunderstorms.svg';
import humidity from '@meteocons/svg/flat/humidity.svg';
import horizon from '@meteocons/svg/flat/horizon.svg';
import barometer from '@meteocons/svg/flat/barometer.svg';
import uvIndex from '@meteocons/svg/flat/uv-index.svg';
import sunrise from '@meteocons/svg/flat/sunrise.svg';
import sunset from '@meteocons/svg/flat/sunset.svg';
import moonNew from '@meteocons/svg/flat/moon-waxing-crescent.svg';
import tideHigh from '@meteocons/svg/flat/water-tide-high.svg';
import wind from '@meteocons/svg/flat/wind.svg';
import haze from '@meteocons/svg/flat/haze.svg';
import weatherAlarm from '@meteocons/svg/flat/weather-alarm.svg';

const icons = {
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

export default function AnimatedIcon2D({
  name,
  label,
  size = 56,
  className = '',
}) {
  const src = icons[name] || cloudy;
  return (
    <img
      className={`animated-weather-icon ${className}`}
      src={src}
      width={size}
      height={size}
      alt={label || ''}
      aria-hidden={label ? undefined : true}
      draggable="false"
    />
  );
}
