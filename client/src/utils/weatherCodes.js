/**
 * WMO Weather Interpretation Codes (WW)
 * Maps numeric codes from Open-Meteo to human-readable labels, icons, and ambient colors.
 * Reference: https://open-meteo.com/en/docs#weathervariables
 */

const weatherCodeMap = {
  0:   { label: 'Clear Sky',            icon: 'clear-day', group: 'clear',        ambientKey: 'clear' },
  1:   { label: 'Mainly Clear',         icon: 'clear-day', group: 'clear',        ambientKey: 'clear' },
  2:   { label: 'Partly Cloudy',        icon: 'partly-cloudy', group: 'cloudy',    ambientKey: 'cloudy' },
  3:   { label: 'Overcast',             icon: 'cloudy', group: 'cloudy',            ambientKey: 'overcast' },
  45:  { label: 'Fog',                  icon: 'fog', group: 'fog',                  ambientKey: 'overcast' },
  48:  { label: 'Depositing Rime Fog',  icon: 'fog', group: 'fog',                  ambientKey: 'overcast' },
  51:  { label: 'Light Drizzle',        icon: 'showers', group: 'drizzle',          ambientKey: 'rain' },
  53:  { label: 'Moderate Drizzle',     icon: 'showers', group: 'drizzle',          ambientKey: 'rain' },
  55:  { label: 'Dense Drizzle',        icon: 'rain', group: 'drizzle',             ambientKey: 'rain' },
  56:  { label: 'Light Freezing Drizzle', icon: 'rain', group: 'drizzle',           ambientKey: 'rain' },
  57:  { label: 'Dense Freezing Drizzle', icon: 'rain', group: 'drizzle',           ambientKey: 'rain' },
  61:  { label: 'Slight Rain',          icon: 'rain', group: 'rain',                 ambientKey: 'rain' },
  63:  { label: 'Moderate Rain',        icon: 'rain', group: 'rain',                 ambientKey: 'rain' },
  65:  { label: 'Heavy Rain',           icon: 'rain', group: 'rain',                 ambientKey: 'rain' },
  66:  { label: 'Light Freezing Rain',  icon: 'rain', group: 'rain',                 ambientKey: 'rain' },
  67:  { label: 'Heavy Freezing Rain',  icon: 'rain', group: 'rain',                 ambientKey: 'rain' },
  71:  { label: 'Slight Snowfall',      icon: 'snow', group: 'snow',                 ambientKey: 'snow' },
  73:  { label: 'Moderate Snowfall',    icon: 'snow', group: 'snow',                 ambientKey: 'snow' },
  75:  { label: 'Heavy Snowfall',       icon: 'snow', group: 'snow',                 ambientKey: 'snow' },
  77:  { label: 'Snow Grains',          icon: 'snow', group: 'snow',                 ambientKey: 'snow' },
  80:  { label: 'Slight Rain Showers',  icon: 'showers', group: 'rain',              ambientKey: 'rain' },
  81:  { label: 'Moderate Rain Showers',icon: 'rain', group: 'rain',                 ambientKey: 'rain' },
  82:  { label: 'Violent Rain Showers', icon: 'thunderstorm', group: 'rain',         ambientKey: 'storm' },
  85:  { label: 'Slight Snow Showers',  icon: 'snow', group: 'snow',                 ambientKey: 'snow' },
  86:  { label: 'Heavy Snow Showers',   icon: 'snow', group: 'snow',                 ambientKey: 'snow' },
  95:  { label: 'Thunderstorm',         icon: 'thunderstorm', group: 'thunderstorm', ambientKey: 'storm' },
  96:  { label: 'Thunderstorm with Slight Hail', icon: 'thunderstorm', group: 'thunderstorm', ambientKey: 'storm' },
  99:  { label: 'Thunderstorm with Heavy Hail',  icon: 'thunderstorm', group: 'thunderstorm', ambientKey: 'storm' },
};

/**
 * Get weather info from a WMO weather code
 * @param {number} code - WMO weather code
 * @param {boolean} isDay - Whether it's daytime
 * @returns {{ label: string, icon: string, group: string, ambientKey: string }}
 */
export function getWeatherInfo(code, isDay = true) {
  const info = weatherCodeMap[code] || { label: 'Unknown', icon: 'cloud', group: 'unknown', ambientKey: 'clear' };
  
  // Swap clear-sky icons for night variants
  if (!isDay && info.group === 'clear') {
    return { ...info, icon: 'clear-night' };
  }
  
  return { ...info };
}

/**
 * Get all weather codes
 */
export function getAllWeatherCodes() {
  return { ...weatherCodeMap };
}

/**
 * Map live Open-Meteo WMO code + telemetry + AQI into one of the 20
 * `Weather-background` conditions (`clear`, `cloudy`, `overcast`, `rain`,
 * `drizzle`, `showers`, `freezing-rain`, `sleet`, `snow`, `flurries`,
 * `blizzard`, `storm`, `fog`, `mist`, `haze`, `smog`, `smoke`, `dust`,
 * `wind`, `hail`).
 */
export function mapToSkyCondition({
  weatherCode = 0,
  cloudCover = null,
  precip = 0,
  windSpeed = 0,
  visibilityM = null,
  usAqi = null,
  units = 'metric',
} = {}) {
  const windKmh = units === 'imperial' ? (windSpeed || 0) * 1.60934 : (windSpeed || 0);
  const precipMm = units === 'imperial' ? (precip || 0) * 25.4 : (precip || 0);

  if (weatherCode === 96 || weatherCode === 99) return 'hail';
  if (weatherCode === 95) return 'storm';
  if (weatherCode === 85 || weatherCode === 86) return windKmh >= 38 ? 'blizzard' : 'snow';
  if (weatherCode === 82) return 'storm';
  if (weatherCode === 80 || weatherCode === 81) return 'showers';
  if (weatherCode === 77) return 'flurries';
  if (weatherCode === 75) return windKmh >= 38 ? 'blizzard' : 'snow';
  if (weatherCode === 71 || weatherCode === 73) {
    return weatherCode === 71 && precipMm > 0 && precipMm < 0.35 ? 'flurries' : 'snow';
  }
  if (weatherCode === 66 || weatherCode === 67) return 'freezing-rain';
  if (weatherCode === 61 || weatherCode === 63 || weatherCode === 65) {
    return weatherCode === 61 && precipMm > 0 && precipMm < 0.5 ? 'drizzle' : 'rain';
  }
  if (weatherCode === 56 || weatherCode === 57) return 'sleet';
  if (weatherCode === 51 || weatherCode === 53 || weatherCode === 55) return 'drizzle';
  if (weatherCode === 45 || weatherCode === 48) {
    return visibilityM != null && visibilityM > 1200 ? 'mist' : 'fog';
  }
  if (weatherCode === 3) return 'overcast';
  if (weatherCode === 2) return 'cloudy';
  if (weatherCode === 1 && cloudCover != null && cloudCover >= 50) return 'cloudy';

  // Clear WMO sky modulated by real local AQI, visibility, and wind telemetry
  if (usAqi != null && usAqi >= 150 && (visibilityM == null || visibilityM < 7000)) return 'smog';
  if (usAqi != null && usAqi >= 110 && (visibilityM == null || visibilityM < 8500)) return 'haze';
  if (windKmh >= 38) return 'wind';
  if (cloudCover != null && cloudCover >= 65) return 'cloudy';
  return 'clear';
}

export default weatherCodeMap;
