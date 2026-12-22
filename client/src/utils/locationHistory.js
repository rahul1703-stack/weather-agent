// Average complete calendar months, giving each year equal weight.
export function monthlyHistory({ time, temperature_2m_mean: temperatures, rain_sum: rain }) {
  const days = new Map(time.map((date, i) => [date, i]));
  if (days.size !== time.length) throw new Error('Duplicate archive dates');

  return Array.from({ length: 12 }, (_, month) => {
    let tempC = 0;
    let rainMm = 0;
    let years = 0;
    for (let year = 2020; year <= 2023; year++) {
      const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
      let sum = 0;
      let total = 0;
      let day = 1;
      for (; day <= count; day++) {
        const date = new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
        const i = days.get(date);
        if (!Number.isFinite(temperatures[i]) || !Number.isFinite(rain[i]) || rain[i] < 0) break;
        sum += temperatures[i];
        total += rain[i];
      }
      if (day <= count) continue;
      tempC += sum / count;
      rainMm += total;
      years++;
    }
    if (years < 3) throw new Error('Insufficient complete months');
    return { tempC: tempC / years, rainMm: rainMm / years, rainYears: years };
  });
}

export async function fetchLocationHistory(latitude, longitude, signal) {
  const params = new URLSearchParams({
    latitude, longitude, models: 'era5', timezone: 'Asia/Kolkata',
    start_date: '2020-01-01', end_date: '2023-12-31',
    daily: 'temperature_2m_mean,rain_sum',
  });
  const response = await fetch('https://archive-api.open-meteo.com/v1/archive?' + params, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
  });
  if (!response.ok) throw new Error('Weather archive unavailable');
  return monthlyHistory((await response.json()).daily);
}
