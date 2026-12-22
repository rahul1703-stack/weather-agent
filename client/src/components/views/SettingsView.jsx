import {
  LuBookmark,
  LuCloudRain,
  LuGauge,
  LuInfo,
  LuMapPin,
  LuRuler,
  LuThermometer,
  LuTrash2,
  LuWind,
} from 'react-icons/lu';
import { APP_NAME, APP_TAGLINE } from '../../config';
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

function Segmented({ options, value, onChange, label }) {
  return (
    <div className="segmented-group" role="group" aria-label={label}>
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          aria-pressed={value === opt.id}
          className={`segmented-item ${value === opt.id ? 'is-active' : ''}`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

/**
 * SettingsView — SkyGuard preferences desk for units and saved locations.
 */
export default function SettingsView() {
  const units = useAppStore((s) => s.units);
  const setUnits = useAppStore((s) => s.setUnits);
  const windUnit = useAppStore((s) => s.windUnit);
  const setWindUnit = useAppStore((s) => s.setWindUnit);
  const pressureUnit = useAppStore((s) => s.pressureUnit);
  const setPressureUnit = useAppStore((s) => s.setPressureUnit);
  const precipUnit = useAppStore((s) => s.precipUnit);
  const setPrecipUnit = useAppStore((s) => s.setPrecipUnit);
  const savedLocations = useAppStore((s) => s.savedLocations);
  const removeSavedLocation = useAppStore((s) => s.removeSavedLocation);
  const setLocation = useAppStore((s) => s.setLocation);
  const setActiveView = useAppStore((s) => s.setActiveView);

  return (
    <div className="max-w-4xl mx-auto px-4 lg:px-6 pt-5 pb-12 flex flex-col gap-5">
      <div>
        <h1 className="font-display text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>
          Settings & preferences
        </h1>
        <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
          Choose measurement units and manage saved locations. Contrast adapts automatically to live sky conditions.
        </p>
      </div>

      {/* Units */}
      <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8}>
        <section className="desk-panel p-5 flex flex-col gap-4" aria-label="Units">
        <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
          <LuRuler size={16} style={{ color: 'var(--accent)' }} />
          <span>Measurement units</span>
        </div>

        <div className="flex flex-col divide-y" style={{ borderColor: 'var(--separator-light)' }}>
          <div className="py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm" style={{ color: 'var(--text-secondary)' }}>
              <LuThermometer size={15} />
              <span>Temperature scale</span>
            </div>
            <Segmented
              label="Temperature unit"
              value={units}
              onChange={(val) => {
                setUnits(val);
                setWindUnit(val === 'imperial' ? 'mph' : 'kmh');
                setPrecipUnit(val === 'imperial' ? 'in' : 'mm');
              }}
              options={[
                { id: 'metric', label: '°C Metric' },
                { id: 'imperial', label: '°F Imperial' },
              ]}
            />
          </div>

          <div className="py-3 flex flex-wrap items-center justify-between gap-3" style={{ borderColor: 'var(--separator-light)' }}>
            <div className="flex items-center gap-2 text-sm" style={{ color: 'var(--text-secondary)' }}>
              <LuWind size={15} />
              <span>Wind speed</span>
            </div>
            <Segmented label="Wind unit" value={windUnit} onChange={setWindUnit} options={WIND_OPTIONS} />
          </div>

          <div className="py-3 flex flex-wrap items-center justify-between gap-3" style={{ borderColor: 'var(--separator-light)' }}>
            <div className="flex items-center gap-2 text-sm" style={{ color: 'var(--text-secondary)' }}>
              <LuGauge size={15} />
              <span>Barometric pressure</span>
            </div>
            <Segmented label="Pressure unit" value={pressureUnit} onChange={setPressureUnit} options={PRESSURE_OPTIONS} />
          </div>

          <div className="py-3 flex flex-wrap items-center justify-between gap-3" style={{ borderColor: 'var(--separator-light)' }}>
            <div className="flex items-center gap-2 text-sm" style={{ color: 'var(--text-secondary)' }}>
              <LuCloudRain size={15} />
              <span>Precipitation</span>
            </div>
            <Segmented label="Precipitation unit" value={precipUnit} onChange={setPrecipUnit} options={PRECIP_OPTIONS} />
          </div>
        </div>
        </section>
      </LiquidGlass>

      {/* Saved Stations */}
      <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8}>
        <section className="desk-panel p-5 flex flex-col gap-3" aria-label="Saved locations">
        <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
          <LuBookmark size={16} style={{ color: 'var(--accent)' }} />
          <span>Saved locations ({savedLocations.length})</span>
        </div>

        {savedLocations.length === 0 ? (
          <p className="text-xs" style={{ color: 'var(--text-tertiary)' }}>
            No saved locations yet. Use the bookmark icon in the top bar to pin cities.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {savedLocations.map((loc, idx) => (
              <div key={`${loc.name}-${idx}`} className="desk-subpanel px-3 py-2.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLocation(loc);
                    setActiveView('dashboard');
                  }}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left bg-transparent border-0 cursor-pointer p-0"
                >
                  <LuMapPin size={14} style={{ color: 'var(--accent)' }} className="shrink-0" />
                  <span className="text-xs font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                    {loc.name}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => removeSavedLocation(idx)}
                  aria-label={`Delete ${loc.name}`}
                  className="p-1 bg-transparent border-0 cursor-pointer"
                  style={{ color: 'var(--text-tertiary)' }}
                >
                  <LuTrash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
        </section>
      </LiquidGlass>

      {/* About */}
      <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8}>
        <section className="desk-panel p-5 flex items-start gap-3" aria-label="About">
        <LuInfo size={16} style={{ color: 'var(--accent)' }} className="mt-0.5 shrink-0" />
        <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>{APP_NAME} · {APP_TAGLINE}</div>
          <p className="mt-1 leading-relaxed">
            Real-time weather forecasts, air quality, marine conditions, live radar maps, and proximity hazard monitoring.
          </p>
        </div>
        </section>
      </LiquidGlass>
    </div>
  );
}
