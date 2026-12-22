import { useLayoutEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { API_BASE_URL } from '../../config';
import ErrorBoundary from '../common/ErrorBoundary';
import RegionalOutlook from '../desk/RegionalOutlook';
import EmbeddedRadarPanel from '../desk/EmbeddedRadarPanel';
import HazardsFeedCard, { RegionalAdvisories } from '../desk/HazardsFeedCard';

const controls = [
  ['rainfall', '24-hour rainfall', 'mm', 0, 500],
  ['temperature', 'Temperature', '°C', -10, 55],
  ['humidity', 'Humidity', '%', 0, 100],
  ['wind', 'Wind speed', 'km/h', 0, 200],
];

async function simulate(inputs) {
  const response = await fetch(`${API_BASE_URL}/hazards/simulate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(inputs),
  });
  if (!response.ok) throw new Error('Simulation failed');
  return response.json();
}

function Simulator() {
  const [inputs, setInputs] = useState({ rainfall: 80, temperature: 30, humidity: 75, wind: 25 });
  const { mutate, reset, data, isPending, isError } = useMutation({ mutationFn: simulate });

  return (
    <section className="desk-panel p-5 flex flex-col gap-5">
      <p className="text-sm">Explore how hypothetical weather changes three experimental scores. This simulation is separate from live alerts and saved observations.</p>
      <div className="grid gap-6 sm:grid-cols-2">
        {controls.map(([key, label, unit, min, max]) => (
          <label key={key} className="flex flex-col gap-2 text-sm">
            <span className="flex justify-between">{label}<strong>{inputs[key]} {unit}</strong></span>
            <input type="range" min={min} max={max} value={inputs[key]} disabled={isPending}
              onChange={event => {
                reset();
                setInputs({ ...inputs, [key]: event.target.valueAsNumber });
              }} />
          </label>
        ))}
      </div>
      <button className="sg-tab self-start border" style={{ background: 'var(--accent-soft)' }}
        onClick={() => mutate(inputs)} disabled={isPending}>
        {isPending ? 'Calculating…' : 'Run simulation'}
      </button>
      <div role="status">
        {isError && 'Simulation unavailable. Check your connection and try again.'}
        {data && (
          <>
            <h2 className="font-semibold">Simulated scores out of 100</h2>
            <dl className="grid gap-3 sm:grid-cols-3 mt-3">
              {Object.entries({ flood: 'Rainfall and flooding', heatwave: 'Heat', wildfire: 'Fire weather' }).map(([key, label]) => (
                <div key={key} className="desk-subpanel p-4">
                  <dt className="text-sm">{label}</dt>
                  <dd className="text-2xl font-semibold">{data.scores[key]}</dd>
                </div>
              ))}
            </dl>
            <p className="text-xs mt-3">Scores reflect weather rules only. They exclude local terrain and reported events and do not represent probabilities.</p>
          </>
        )}
      </div>
    </section>
  );
}

export default function HazardView({ simulator, setActiveView, location, hazardData, accuWeather, onOpenExplore, ...feedProps }) {
  useLayoutEffect(() => {
    window.scrollTo({ top: 0 });
  }, [simulator]);

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 pt-5 pb-12 flex flex-col gap-4" style={{ color: 'var(--text-primary)' }}>
      <header className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="font-display text-xl font-semibold">
          {simulator ? 'Weather simulator' : `Hazard intelligence · ${location.name}`}
        </h1>
        <button className="sg-tab" onClick={() => setActiveView(simulator ? 'intelligence' : 'simulator')}>
          {simulator ? 'Back to hazards' : 'Open simulator'}
        </button>
      </header>
      {simulator ? <Simulator /> : (
        <>
          <RegionalAdvisories hazardData={hazardData} accuWeather={accuWeather} />
          {hazardData?.regional && (
            <ErrorBoundary name="Regional outlook" key={hazardData.meta?.cachedAt}>
              <RegionalOutlook data={hazardData.regional} />
            </ErrorBoundary>
          )}
          <HazardsFeedCard hazardData={hazardData} {...feedProps} />
          <EmbeddedRadarPanel hazardData={hazardData} location={location} onOpenExplore={onOpenExplore} />
        </>
      )}
    </div>
  );
}
