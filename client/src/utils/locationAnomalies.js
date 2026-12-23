export const fields = {
  temperature_2m: 'Air temperature',
  relative_humidity_2m: 'Humidity',
  wind_speed_10m: 'Wind speed',
  rain: 'Hourly rain',
  pressure_msl: 'Sea-level pressure',
};

// Use the current local hourly slot. Current rain can cover a shorter interval.
export function localReadings(weather, units) {
  const { current, hourly, hourly_units: labels = {} } = weather ?? {};
  const hour = current?.time?.slice(0, 13);
  const index = hour ? hourly?.time?.findIndex(t => t.slice(0, 13) === hour) ?? -1 : -1;
  const values = {};
  for (const key of Object.keys(fields)) {
    let value = hourly?.[key]?.[index] ?? (key !== 'rain' ? current?.[key] : null);
    if (!Number.isFinite(value)) continue;
    if (key === 'temperature_2m' && (labels[key] === '°F' || (!labels[key] && units === 'imperial'))) {
      value = (value - 32) / 1.8;
    }
    if (key === 'rain' && labels[key] === 'inch') value *= 25.4;
    if (key === 'wind_speed_10m' && (labels[key] === 'mp/h' || labels[key] === 'mph' || (!labels[key] && units === 'imperial'))) value *= 1.609344;
    if (key === 'pressure_msl' && value < 100) continue;
    values[key] = Number(value.toFixed(2));
  }
  return { month: hour?.slice(5, 7), values };
}

export async function fetchArchiveMonth(latitude, longitude, timezone, year, month, signal) {
  const last = new Date(Date.UTC(year, Number(month), 0)).getUTCDate();
  const params = new URLSearchParams({
    latitude, longitude, timezone, models: 'era5',
    start_date: `${year}-${month}-01`, end_date: `${year}-${month}-${last}`,
    hourly: Object.keys(fields).join(','),
  });
  const response = await fetch('https://archive-api.open-meteo.com/v1/archive?' + params, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
  });
  if (!response.ok) throw new Error('Weather archive unavailable');
  const { hourly } = await response.json();
  const samples = {};
  for (const key of Object.keys(fields)) {
    const valid = hourly?.[key]?.filter(Number.isFinite) ?? [];
    // Require at least 90% hourly coverage per variable for this month.
    if (valid.length >= last * 24 * 0.9) samples[key] = valid;
  }
  if (!Object.keys(samples).length) throw new Error('Incomplete weather archive');
  return samples;
}

export function rankLocalReadings(values, archives) {
  const ranks = [];
  for (const [key, value] of Object.entries(values)) {
    const months = archives.map(a => a?.[key]).filter(a => a?.length);
    if (months.length < 3 || !Number.isFinite(value)) continue;
    // Midranks prevent a common value such as zero rain ranking as extreme.
    let below = 0, equal = 0, total = 0;
    for (const month of months) {
      for (const sample of month) {
        if (sample < value) below++;
        if (sample === value) equal++;
        total++;
      }
    }
    const percentile = 100 * (below + equal / 2) / total;
    const low = ['temperature_2m', 'relative_humidity_2m', 'pressure_msl'].includes(key) && percentile < 50;
    const score = low ? 100 - percentile : percentile;
    const level = score >= 99 ? 'exceptional' : score >= 95 ? 'highly unusual' : score >= 90 ? 'unusual' : 'typical';
    ranks.push({ key, percentile, level, low, years: months.length });
  }
  return ranks;
}
