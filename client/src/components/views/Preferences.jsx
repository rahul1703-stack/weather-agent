import { useState } from 'react';
import { LuBell, LuBrainCircuit, LuInfo, LuPalette, LuShield } from 'react-icons/lu';
import { LANGUAGES, PROFILES } from '../../utils/assistantOptions';
import { useModelMetadata } from '../../hooks/useModelMetadata';
import useAppStore from '../../stores/appStore';
import LiquidGlass from '../ui/LiquidGlass';
import { version } from '../../../../package.json';

function Group({ title, icon: Icon, children }) {
  return (
    <LiquidGlass radius={24} className="mt-4">
      <section className="preferences px-4 sm:px-6 py-3" aria-label={title}>
        <h2 className="flex items-center gap-3 font-display font-semibold py-2">
          <span className="unit-icon"><Icon size={18} aria-hidden="true" /></span>{title}
        </h2>
        {children}
      </section>
    </LiquidGlass>
  );
}

function Choice({ label, value, choices, change, disabled }) {
  return <label className="preference">
    {label}
    <select value={value} disabled={disabled} onChange={e => change(e.target.value)}>
      {choices.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
    </select>
  </label>;
}

export default function Preferences({ hazards }) {
  const p = useAppStore(s => s.preferences);
  const update = useAppStore(s => s.setPreferences);
  const city = useAppStore(s => s.location);
  const recent = useAppStore(s => s.recent);
  const language = useAppStore(s => s.assistantLanguage);
  const profile = useAppStore(s => s.assistantProfile);
  const [confirm, setConfirm] = useState(false);
  const actions = useAppStore.getState();
  const { data: model, isLoading } = useModelMetadata();
  const toggle = (key, label, disabled = false) => (
    <label className="preference">{label}
      <input type="checkbox" role="switch" checked={p[key]} disabled={disabled}
        onChange={e => update({ [key]: e.target.checked })} />
    </label>
  );
  return <>
    <Group title="Notifications" icon={LuBell}>
      {toggle('alerts', 'In-app notifications')}
      {toggle('severe', 'Hazard alerts', !p.alerts)}
      <Choice label="Minimum estimated risk" value={p.minimum} disabled={!p.alerts || !p.severe}
        choices={[['2','Moderate'],['3','Elevated'],['4','High']]} change={minimum => update({ minimum })} />
      {toggle('savedAlerts', 'Monitor saved locations', !p.alerts || !p.severe)}
      <p>Alerts appear while the app is open. Monitoring checks up to eight saved locations. Official bulletins remain in Intelligence.</p>
    </Group>
    <Group title="Appearance" icon={LuPalette}>
      <Choice label="Theme" value={p.theme} change={theme => update({ theme })}
        choices={[['auto','Follow sky'],['light','Light'],['dark','Dark']]} />
      <Choice label="Liquid Glass" value={p.battery ? 'minimal' : p.glass} disabled={p.battery}
        choices={[['balanced','Balanced'],['minimal','Subtle']]} change={glass => update({ glass })} />
      {toggle('reduced', 'Reduce page motion')}
      {toggle('battery', 'Battery saver')}
      <p>Battery saver reduces glass effects and interface motion. The sky stays animated.</p>
    </Group>
    <Group title="AI and intelligence" icon={LuBrainCircuit}>
      <Choice label="Assistant language" value={language} choices={LANGUAGES.map(l => [l.code,l.label])} change={actions.setAssistantLanguage} />
      <Choice label="Guidance for" value={profile} choices={PROFILES.map(l => [l.id,l.label])} change={actions.setAssistantProfile} />
      <div className="preference">Regional profile <span>{hazards?.regional?.profile?.name || 'Unavailable'}</span></div>
      <div className="preference">Rain model <span>{isLoading ? 'Checking…' : model?.version || 'Unavailable'}</span></div>
      <div className="preference">Inference service <span>{model?.available ? model.source === 'node' ? 'Node ready' : 'FastAPI ready' : 'Unconfirmed'}</span></div>
      <button disabled={!model?.evaluation} onClick={() => actions.openEvaluation()}>View model evaluation →</button>
      <button onClick={() => actions.setActiveView('simulator')}>Open demonstration simulator →</button>
    </Group>
    <Group title="Location and privacy" icon={LuShield}>
      {toggle('gps', 'Use GPS at startup')}
      <div className="preference">{p.gps ? 'GPS fallback' : 'Startup location'} <span>{p.home?.name || 'Last location'}</span></div>
      <button onClick={() => update({ home: city, gps: false })}>Start in {city.name} instead of using GPS</button>
      {p.home && <button onClick={() => update({ home: null })}>Use last location instead</button>}
      {toggle('history', 'Remember recent searches')}
      <button disabled={!recent.length} onClick={actions.clearSearches}>Clear recent searches ({recent.length})</button>
      <p>Up to five selected cities are stored here when enabled. Turning history off clears them. The current city and saved places are stored separately.</p>
      {confirm ? <div>
        <p>Restore default units, GPS, alerts, appearance and assistant preferences? Recent searches will be cleared. Saved places will stay.</p>
        <button onClick={() => { actions.resetPreferences(); setConfirm(false); }}>Confirm reset</button>
        <button onClick={() => setConfirm(false)}>Cancel</button>
      </div> : <button onClick={() => setConfirm(true)}>Reset all preferences</button>}
    </Group>
    <Group title="About SkyGuard" icon={LuInfo}>
      <div className="preference">Version <span>{version}</span></div>
      <details>
        <summary>Data providers and availability</summary>
        <p>Weather from Open-Meteo and AccuWeather. Historical estimates from ECMWF ERA5. Maps from OpenStreetMap, RainViewer and OpenWeatherMap.</p>
        {Object.entries(hazards?.providerHealth || {}).map(([key,source]) =>
          <div className="preference" key={key}>{source.name}<span>{source.status}</span></div>)}
      </details>
      <details>
        <summary>Privacy and model limitations</summary>
        <p>Weather queries use your coordinates. AI questions may send your message, selected profile and local conditions to an external AI provider. Avoid including sensitive details.</p>
        <p>The experimental India model estimates six-hour rainfall. Local accuracy varies. Follow official warnings for safety decisions.</p>
      </details>
    </Group>
  </>;
}
