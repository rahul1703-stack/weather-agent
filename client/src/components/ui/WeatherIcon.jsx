import AnimatedIcon2D from './AnimatedIcon2D';
import { getWeatherInfo } from '../../utils/weatherCodes';

const iconByGroup = {
  clear: 'clear-day',
  cloudy: 'cloudy',
  fog: 'fog',
  drizzle: 'drizzle',
  rain: 'rain',
  snow: 'snow',
  thunderstorm: 'thunderstorms',
  unknown: 'cloudy',
};

export default function WeatherIcon({ code, isDay = true, className = '', size = 36 }) {
  const info = getWeatherInfo(code, isDay);
  const icon = info.icon === 'clear-night'
    ? 'clear-night'
    : info.icon === 'partly-cloudy'
      ? (isDay ? 'partly-cloudy-day' : 'partly-cloudy-night')
      : iconByGroup[info.group] || 'cloudy';

  return (
    <AnimatedIcon2D
      name={icon}
      size={size}
      label={info.label}
      className={className}
    />
  );
}
