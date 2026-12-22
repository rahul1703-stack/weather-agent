import { useState } from 'react';
import { LuChartNoAxesColumn } from 'react-icons/lu';
import { formatPrecip, formatTempFull, formatWind, safeHttpUrl } from '../../utils/formatters';
import useAppStore from '../../stores/appStore';
import LiquidGlass from '../ui/LiquidGlass';

const labels = {
  rain: 'Hourly rain', rain6: '6h rain', rain24: '24h rain', snow: 'Snow depth added',
  temperature: 'Air', apparent: 'Feels like', hotHours: 'Consecutive hot hours',
  humidity: 'Humidity', wind: 'Wind', gust: 'Gust', code: 'WMO code',
};
const severity = { low: 'Low', moderate: 'Moderate', elevated: 'Elevated', high: 'High', unknown: 'Unknown' };

function windowLabel(hour) {
  return hour.from.slice(5, 10) + ' · ' + hour.from.slice(11) + '–' + hour.until.slice(11);
}

function useMeasurement() {
  const units = useAppStore(s => s.units);
  const wind = useAppStore(s => s.windUnit);
  const precip = useAppStore(s => s.precipUnit);

  return (key, value) => {
    if (value == null) return 'unavailable';
    if (key === 'temperature' || key === 'apparent') {
      return formatTempFull(units === 'imperial' ? value * 1.8 + 32 : value, units);
    }
    if (key === 'wind' || key === 'gust') return formatWind(value, 'metric', wind);
    if (key === 'snow' || key.startsWith('rain')) return formatPrecip(value, 'metric', precip);
    return key === 'humidity' ? value + '%' : value;
  };
}

function HourlyRules({ data, measurement }) {
  const [index, setIndex] = useState(data.hazards[data.primary]?.peakHour ?? 0);
  const hour = data.timeline[index];
  return (
    <details className="desk-subpanel px-4 py-3">
      <summary className="font-semibold cursor-pointer">Inspect the 24 hourly assessments</summary>
      <label className="flex flex-wrap gap-2 items-center my-3">
        Local time ({data.timezone || 'provider time'})
        <select value={index} onChange={event => setIndex(Number(event.target.value))}
          className="rounded-lg px-2 py-2" style={{ backgroundColor: 'var(--sg-menu)', color: 'var(--sg-fg)' }}>
          {data.timeline.map((entry, i) => (
            <option key={entry.from} value={i}>{windowLabel(entry)} · {severity[entry.severity]}</option>
          ))}
        </select>
      </label>
      <dl aria-live="polite" className="grid gap-x-6 gap-y-3 md:grid-cols-2">
        {Object.entries(hour.assessments).map(([id, result]) => {
          const rule = data.hazards[id];
          const keys = [...Object.keys(rule.thresholds), ...(rule.requires ?? [])];
          return (
            <div key={id}>
              <dt className="font-medium">{rule.name} · {severity[result.severity]}</dt>
              <dd className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {keys.map(key => labels[key] + ' ' + measurement(key, hour.factors[key])).join(' · ')}
              </dd>
            </div>
          );
        })}
      </dl>
    </details>
  );
}

export default function RegionalOutlook({ data }) {
  const measurement = useMeasurement();
  const { profile, hazards, status, severity: level } = data;
  const unavailable = status === 'unavailable';
  const gaps = [...new Set(Object.values(hazards ?? {}).flatMap(rule => rule.missing ?? []))];
  return (
    <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8}>
      <section className="desk-panel p-5 flex flex-col gap-3 text-sm" aria-label="Regional outlook">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display font-semibold flex items-center gap-2">
            <LuChartNoAxesColumn aria-hidden="true" /> 24-hour weather outlook
          </h2>
          <span className="text-xs font-medium">{unavailable ? 'No hourly estimate' : 'Peak estimate ' + severity[level]}</span>
        </div>
        <p>
          {profile.type === 'general' ? <strong>Weather-based assessment. </strong> : <strong>{profile.name} · {profile.type} pilot ({profile.radiusKm} km) — </strong>}
          {profile.exposure}
        </p>
        {unavailable ? <p role="status">The hourly forecast is missing. Check the source status below and retry the feeds.</p> : (
          <>
            {status === 'partial' && (
              <p role="status">Some hours lack {gaps.map(key => labels[key].toLowerCase()).join(', ')}. The outlook uses the available measurements.</p>
            )}
            {!data.primary && <p>No moderate or higher signals in the available hourly data.</p>}
            {data.briefing.map(item => {
              const rule = hazards[item.id];
              const { trigger } = data.timeline[rule.peakHour].assessments[item.id];
              return (
                <div className="border-l-2 pl-3 flex flex-col gap-1" key={item.id} style={{ borderColor: 'var(--accent)' }}>
                  <h3 className="font-semibold">{rule.name} · {severity[rule.severity]}</h3>
                  <p className="text-xs">First peak {windowLabel(item)} ({data.timezone || 'local time'})</p>
                  <p>
                    {labels[trigger.field]} {measurement(trigger.field, trigger.value)}
                    {trigger.threshold != null && ' (threshold ' + measurement(trigger.field, trigger.threshold) + ')'}
                  </p>
                  <p>Possible effects — {rule.path.slice(1).join(' → ')}</p>
                  <p>{item.precaution} <a className="underline" href={safeHttpUrl(item.guidance)} target="_blank" rel="noopener noreferrer">Guidance</a></p>
                </div>
              );
            })}
            <HourlyRules data={data} measurement={measurement} />
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              <a href={safeHttpUrl(data.sourceUrl)} target="_blank" rel="noopener noreferrer" className="underline">{data.source}</a>
              {' '}data as of {data.asOf.replace('T', ' ')} local time. SkyGuard uses experimental weather rules.
              Follow official advisories for instructions.
            </p>
          </>
        )}
      </section>
    </LiquidGlass>
  );
}
