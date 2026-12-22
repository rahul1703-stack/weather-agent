import { useState } from 'react';
import { LuCalendarDays, LuCloudRain, LuThermometer } from 'react-icons/lu';
import LiquidGlass from '../ui/LiquidGlass';
import useAppStore from '../../stores/appStore';
import { formatPrecip, formatTempFull } from '../../utils/formatters';
import history from '../../data/indiaHistory.json';

const months = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];
const sites = [...history.sites].sort((a, b) => a.region.localeCompare(b.region, 'en'));
const muted = { color: 'var(--text-secondary)' };

function distanceKm(location, site) {
  const rad = Math.PI / 180;
  const dLat = (location.latitude - site.lat) * rad;
  const dLon = (location.longitude - site.lon) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(location.latitude * rad)
    * Math.cos(site.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
}

function defaultSite(location) {
  const region = location.admin1?.trim().toLowerCase().replaceAll('&', 'and');
  return sites.find(site => site.region.toLowerCase() === region)
    ?? sites.reduce((a, b) => distanceKm(location, a) <= distanceKm(location, b) ? a : b);
}

export default function IndiaHistory({ location }) {
  const [site, setSite] = useState(() => defaultSite(location));
  const [month, setMonth] = useState(() => Number(new Intl.DateTimeFormat('en-IN', {
    month: 'numeric', timeZone: 'Asia/Kolkata',
  }).format(new Date())) - 1);
  const units = useAppStore(s => s.units);
  const precipUnit = useAppStore(s => s.precipUnit);
  const point = site.monthly[month];
  const distance = Math.round(distanceKm(location, site));
  const max = Math.max(1, ...site.monthly.map(row => row.rainMm));
  const rainfall = value => formatPrecip(value, 'metric', precipUnit);
  const temp = units === 'imperial' ? point.tempC * 1.8 + 32 : point.tempC;

  return (
    <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8}>
      <section className="desk-panel p-5 flex flex-col gap-4" aria-label="India weather history">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-semibold">
              <LuCalendarDays aria-hidden="true" /> India weather history
            </h2>
            <p className="mt-1 text-xs" style={muted}>{history.period} · {sites.length} reference locations</p>
          </div>
          <label className="flex flex-col gap-1 max-w-full min-w-0 text-xs">
            State or union territory
            <select className="max-w-full w-72 p-2 rounded-lg text-sm"
              style={{ background: 'var(--sg-menu)', color: 'var(--sg-fg)' }}
              value={site.region} onChange={event => setSite(sites.find(s => s.region === event.target.value))}>
              {sites.map(s => <option key={s.region} value={s.region}>{s.region}</option>)}
            </select>
          </label>
        </div>
        <div className="grid gap-4 lg:grid-cols-[minmax(210px,1fr)_2fr]">
          <div className="desk-subpanel p-4" aria-live="polite">
            <h3 className="font-semibold">{site.city} · {months[month]}</h3>
            <p className="mt-1 mb-4 text-xs" style={muted}>
              {distance < 1 ? 'Within 1 km of' : distance + ' km from'} {location.name}
            </p>
            <dl className="grid gap-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <dt className="flex items-center gap-1.5"><LuCloudRain aria-hidden="true" /> Monthly rain</dt>
                <dd className="font-semibold tabular-nums">{rainfall(point.rainMm)}</dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <dt className="flex items-center gap-1.5"><LuThermometer aria-hidden="true" /> Mean temp.</dt>
                <dd className="font-semibold tabular-nums">{formatTempFull(temp, units)}</dd>
              </div>
            </dl>
            {point.rainYears < 4 && <p className="mt-2 text-xs">Rain average uses {point.rainYears} complete years.</p>}
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-medium">Average rainfall by month</h3>
            <div className="grid grid-cols-6 sm:grid-cols-12 gap-1 mt-2" role="group" aria-label="Select a month">
              {site.monthly.map((row, i) => (
                <button type="button" key={months[i]} aria-pressed={month === i}
                  aria-label={months[i] + ', ' + rainfall(row.rainMm)}
                  title={months[i] + ' · ' + rainfall(row.rainMm)}
                  className="rounded-lg cursor-pointer flex flex-col items-center justify-end gap-2 py-2 text-xs hover:bg-[var(--sg-hover)]"
                  style={{ backgroundColor: month === i ? 'var(--sg-chosen)' : undefined }}
                  onClick={() => setMonth(i)}>
                  <span className="h-14 sm:h-24 w-1/2 max-w-6 flex items-end">
                    <span className="block w-full rounded-t" style={{
                      height: (100 * row.rainMm / max) + '%',
                      backgroundColor: 'var(--accent)', opacity: month === i ? 1 : 0.52,
                    }} />
                  </span>
                  <span className={month === i ? 'font-bold underline underline-offset-4' : ''}>{months[i].slice(0, 3)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
        <p className="text-xs leading-relaxed" style={muted}>
          Historical estimates for {site.city} only. Changing the reference leaves your live forecast unchanged.
          {' '}Source: <a href="https://open-meteo.com/en/docs/historical-weather-api" target="_blank"
            rel="noopener noreferrer" className="underline">{history.source}</a>.
        </p>
      </section>
    </LiquidGlass>
  );
}
