import Preferences from './Preferences';
import { LuCloudRain, LuGauge, LuRotateCcw, LuThermometer, LuWind } from 'react-icons/lu';
import { DEFAULTS } from '../../config';
import useAppStore from '../../stores/appStore';
import LiquidGlass from '../ui/LiquidGlass';

const WIND_OPTIONS = [
  { id: 'kmh', label: 'km/h' },
  { id: 'mph', label: 'mph' },
  { id: 'ms', label: 'm/s' },
  { id: 'knots', label: 'knots' },
];

const PRESSURE_OPTIONS = [
  { id: 'hPa', label: 'hPa' },
  { id: 'mbar', label: 'mbar' },
  { id: 'inHg', label: 'inHg' },
];

const PRECIP_OPTIONS = [
  { id: 'mm', label: 'mm' },
  { id: 'in', label: 'in' },
];

function UnitRow({ icon: Icon, label, value, onChange, options }) {
  return (
    <div className="unit-row">
      <div className="flex items-center gap-3">
        <span className="unit-icon"><Icon size={18} aria-hidden="true" /></span>
        <span className="text-sm font-medium">{label}</span>
      </div>
      <div className="segmented-group" role="group" aria-label={label}>
        {options.map(option => (
          <button
            key={option.id}
            type="button"
            onClick={() => onChange(option.id)}
            aria-pressed={value === option.id}
            className={`segmented-item ${value === option.id ? 'is-active' : ''}`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function SettingsView({ hazards }) {
  const units = useAppStore((s) => s.units);
  const setUnits = useAppStore((s) => s.setUnits);
  const windUnit = useAppStore((s) => s.windUnit);
  const setWindUnit = useAppStore((s) => s.setWindUnit);
  const pressureUnit = useAppStore((s) => s.pressureUnit);
  const setPressureUnit = useAppStore((s) => s.setPressureUnit);
  const precipUnit = useAppStore((s) => s.precipUnit);
  const setPrecipUnit = useAppStore((s) => s.setPrecipUnit);
  const atDefaults = units === DEFAULTS.units && windUnit === 'kmh' &&
    pressureUnit === 'hPa' && precipUnit === 'mm';

  function resetUnits() {
    setUnits(DEFAULTS.units);
    setWindUnit('kmh');
    setPressureUnit('hPa');
    setPrecipUnit('mm');
  }

  return (
    <div className="max-w-3xl mx-auto px-4 pt-5 pb-12" style={{ color: 'var(--text-primary)' }}>
      <h1 className="font-display text-2xl font-semibold tracking-tight">Settings</h1>
      <p className="mt-1 mb-5 text-sm" style={{ color: 'var(--text-secondary)' }}>
        Your preferences are saved on this device.
      </p>
      <LiquidGlass radius={24}>
        <section className="unit-settings px-4 sm:px-6" aria-labelledby="unit-heading">
          <h2 id="unit-heading" className="pt-5 pb-1 font-display text-base font-semibold">Measurement units</h2>
          <UnitRow icon={LuThermometer} label="Temperature" value={units} onChange={setUnits}
            options={[
              { id: 'metric', label: 'Celsius (\u00b0C)' },
              { id: 'imperial', label: 'Fahrenheit (\u00b0F)' },
            ]} />
          <UnitRow icon={LuWind} label="Wind speed" value={windUnit} onChange={setWindUnit} options={WIND_OPTIONS} />
          <UnitRow icon={LuGauge} label="Air pressure" value={pressureUnit} onChange={setPressureUnit} options={PRESSURE_OPTIONS} />
          <UnitRow icon={LuCloudRain} label="Precipitation" value={precipUnit} onChange={setPrecipUnit} options={PRECIP_OPTIONS} />
          <div className="unit-reset">
            <button type="button" disabled={atDefaults} onClick={resetUnits}
              className="inline-flex gap-2 items-center text-sm font-medium min-h-11 cursor-pointer disabled:cursor-default">
              <LuRotateCcw size={15} aria-hidden="true" /> Reset units to defaults
            </button>
          </div>
        </section>
      </LiquidGlass>
      <Preferences hazards={hazards} />
    </div>
  );
}
