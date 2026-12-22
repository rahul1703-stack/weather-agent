/**
 * Formatting utilities for weather data display
 */

/**
 * Format temperature with unit symbol
 * @param {number} temp - Temperature value
 * @param {string} units - 'metric' or 'imperial'
 * @returns {string} Formatted temperature like "28°"
 */
export function formatTemp(temp, _units = 'metric') {
  if (temp == null || isNaN(temp)) return '--°';
  return `${Math.round(temp)}°`;
}

/**
 * Format temperature with full unit
 * @param {number} temp
 * @param {string} units
 * @returns {string} Like "28°C"
 */
export function formatTempFull(temp, units = 'metric') {
  if (temp == null || isNaN(temp)) return '--°';
  const unit = units === 'imperial' ? 'F' : 'C';
  return `${Math.round(temp)}°${unit}`;
}

/**
 * Format wind speed with unit
 * @param {number} speed - Wind speed
 * @param {string} units - 'metric' or 'imperial'
 * @returns {string} Like "12 km/h"
 */
export function formatWind(speed, units = 'metric', windUnit) {
  if (speed == null || isNaN(speed)) return '--';
  const baseKmh = units === 'imperial' ? speed * 1.60934 : speed;
  const target = windUnit || (units === 'imperial' ? 'mph' : 'kmh');
  if (target === 'mph') return `${Math.round(baseKmh / 1.60934)} mph`;
  if (target === 'ms') return `${(baseKmh / 3.6).toFixed(1)} m/s`;
  if (target === 'knots') return `${Math.round(baseKmh / 1.852)} kt`;
  return `${Math.round(baseKmh)} km/h`;
}

/**
 * Format wind direction degrees to compass direction
 * @param {number} degrees - Wind direction in degrees (0-360)
 * @returns {string} Compass direction like "NE"
 */
export function formatWindDirection(degrees) {
  if (degrees == null || isNaN(degrees)) return '--';
  const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const index = Math.round(degrees / 22.5) % 16;
  return directions[index];
}

/**
 * Format pressure
 * @param {number} pressure - Pressure in hPa
 * @returns {string} Like "1013 hPa"
 */
export function formatPressure(pressure, pressureUnit = 'hPa') {
  if (pressure == null || isNaN(pressure)) return `-- ${pressureUnit}`;
  if (pressureUnit === 'inHg') return `${(pressure * 0.02953).toFixed(2)} inHg`;
  if (pressureUnit === 'mbar') return `${Math.round(pressure)} mbar`;
  return `${Math.round(pressure)} hPa`;
}

/**
 * Format precipitation depth
 */
export function formatPrecip(mm, units = 'metric', precipUnit) {
  if (mm == null || isNaN(mm)) return '--';
  const baseMm = units === 'imperial' ? mm * 25.4 : mm;
  const target = precipUnit || (units === 'imperial' ? 'in' : 'mm');
  if (target === 'in') return `${(baseMm / 25.4).toFixed(2)} in`;
  return `${baseMm.toFixed(1)} mm`;
}

/**
 * Format visibility
 * @param {number} visibility - Visibility in meters
 * @param {string} units
 * @returns {string} Like "10.0 km"
 */
export function formatVisibility(visibility, units = 'metric') {
  if (visibility == null || isNaN(visibility)) return '--';
  if (units === 'imperial') {
    const miles = visibility / 1609.34;
    return miles >= 1 ? `${miles.toFixed(1)} mi` : `${Math.round(visibility * 3.281)} ft`;
  }
  return visibility >= 1000 ? `${(visibility / 1000).toFixed(1)} km` : `${Math.round(visibility)} m`;
}

/**
 * Format humidity
 * @param {number} humidity - Relative humidity percentage
 * @returns {string} Like "65%"
 */
export function formatHumidity(humidity) {
  if (humidity == null || isNaN(humidity)) return '--%';
  return `${Math.round(humidity)}%`;
}

/**
 * Get humidity comfort label
 * @param {number} humidity
 * @returns {{ label: string, color: string }}
 */
export function getHumidityComfort(humidity) {
  if (humidity == null) return { label: '--', color: 'var(--text-secondary)' };
  if (humidity < 30) return { label: 'Dry', color: 'hsl(35, 90%, 55%)' };
  if (humidity < 60) return { label: 'Comfortable', color: 'hsl(145, 65%, 45%)' };
  if (humidity < 80) return { label: 'Humid', color: 'hsl(45, 90%, 55%)' };
  return { label: 'Very Humid', color: 'hsl(15, 85%, 55%)' };
}

/**
 * Get UV index label and color
 * @param {number} uv
 * @returns {{ label: string, color: string }}
 */
export function getUVInfo(uv) {
  if (uv == null || isNaN(uv)) return { label: '--', color: 'var(--text-secondary)' };
  if (uv <= 2) return { label: 'Low', color: 'hsl(145, 65%, 45%)' };
  if (uv <= 5) return { label: 'Moderate', color: 'hsl(45, 90%, 55%)' };
  if (uv <= 7) return { label: 'High', color: 'hsl(25, 95%, 55%)' };
  if (uv <= 10) return { label: 'Very High', color: 'hsl(0, 80%, 55%)' };
  return { label: 'Extreme', color: 'hsl(280, 70%, 50%)' };
}

/**
 * Get AQI label and color (US EPA standard)
 * @param {number} aqi
 * @returns {{ label: string, color: string, description: string }}
 */
export function getAQIInfo(aqi) {
  if (aqi == null || isNaN(aqi)) return { label: '--', color: 'var(--text-secondary)', description: 'No data' };
  if (aqi <= 50) return { label: 'Good', color: 'hsl(145, 65%, 45%)', description: 'Air quality is satisfactory' };
  if (aqi <= 100) return { label: 'Moderate', color: 'hsl(45, 90%, 55%)', description: 'Acceptable for most' };
  if (aqi <= 150) return { label: 'Unhealthy for Sensitive', color: 'hsl(25, 95%, 55%)', description: 'Sensitive groups at risk' };
  if (aqi <= 200) return { label: 'Unhealthy', color: 'hsl(0, 80%, 55%)', description: 'Everyone may feel effects' };
  if (aqi <= 300) return { label: 'Very Unhealthy', color: 'hsl(280, 70%, 50%)', description: 'Health alert' };
  return { label: 'Hazardous', color: 'hsl(340, 80%, 40%)', description: 'Emergency conditions' };
}

/**
 * Format time from ISO string
 * @param {string} isoString - ISO date string
 * @param {boolean} short - Use short format (e.g., "3 PM" vs "3:00 PM")
 * @returns {string}
 */
export function formatTime(isoString, short = false) {
  if (!isoString) return '--';
  const date = new Date(isoString);
  if (short) {
    return date.toLocaleTimeString('en-US', { hour: 'numeric', hour12: true });
  }
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

/**
 * Format day name from ISO string
 * @param {string} isoString
 * @param {boolean} short
 * @returns {string}
 */
export function formatDay(isoString, short = true) {
  if (!isoString) return '--';
  const date = new Date(isoString);
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === tomorrow.toDateString()) return 'Tomorrow';

  return date.toLocaleDateString('en-US', { weekday: short ? 'short' : 'long' });
}

/**
 * Format date
 * @param {string} isoString
 * @returns {string} Like "Jul 18"
 */
export function formatDate(isoString) {
  if (!isoString) return '--';
  const date = new Date(isoString);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * Get pressure trend label
 * @param {number} pressure - Current pressure in hPa
 * @returns {{ label: string, trend: string }}
 */
export function getPressureInfo(pressure) {
  if (pressure == null) return { label: '--', trend: 'stable' };
  if (pressure >= 1020) return { label: 'High', trend: 'high' };
  if (pressure >= 1013) return { label: 'Normal', trend: 'stable' };
  if (pressure >= 1000) return { label: 'Low', trend: 'low' };
  return { label: 'Very Low', trend: 'very-low' };
}

/**
 * Get visibility label
 * @param {number} visibility - in meters
 * @returns {string}
 */
export function getVisibilityLabel(visibility) {
  if (visibility == null) return '--';
  if (visibility >= 10000) return 'Excellent';
  if (visibility >= 5000) return 'Good';
  if (visibility >= 2000) return 'Moderate';
  if (visibility >= 1000) return 'Poor';
  return 'Very Poor';
}

/**
 * Find starting index in hourly forecast matching the current local date & hour.
 * @param {{ time?: string[] }} hourly
 * @returns {number}
 */
export function getHourlyStartIndex(hourly) {
  if (!hourly?.time?.length) return 0;
  const now = new Date();
  const currentHour = now.getHours();
  const idx = hourly.time.findIndex((t) => {
    const d = new Date(t);
    return d.getDate() === now.getDate() && d.getHours() >= currentHour;
  });
  return idx === -1 ? 0 : idx;
}

/**
 * Validate that an external URL uses an explicit http/https protocol (blocks javascript:/data:).
 * @param {string} url
 * @returns {string|null}
 */
export function safeHttpUrl(url) {
  if (!url || typeof url !== 'string') return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function pctText(prob) {
  if (prob == null || !Number.isFinite(prob)) return '--';
  if (prob > 0 && prob < 0.01) return '<1%';
  if (prob > 0.99 && prob < 1) return '>99%';
  return `${Math.round(prob * 100)}%`;
}
