import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  LuBookmark,
  LuCloudRain,
  LuDatabase,
  LuDownload,
  LuGauge,
  LuHistory,
  LuInfo,
  LuMapPin,
  LuMoon,
  LuPalette,
  LuRefreshCw,
  LuRuler,
  LuSun,
  LuThermometer,
  LuTrash2,
  LuWind,
} from 'react-icons/lu';
import { API_BASE_URL, APP_NAME, APP_TAGLINE } from '../../config';
import { fetchCollectorPreview, fetchCollectorStatus, triggerCollectorPost } from '../../lib/api';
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
 * SettingsView — Deep Ink preferences desk for units, theme, saved locations, and sources.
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
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const savedLocations = useAppStore((s) => s.savedLocations);
  const removeSavedLocation = useAppStore((s) => s.removeSavedLocation);
  const setLocation = useAppStore((s) => s.setLocation);
  const setActiveView = useAppStore((s) => s.setActiveView);

  const [collectorBusy, setCollectorBusy] = useState(null);
  const [collectorNote, setCollectorNote] = useState('');

  const { data: collectorStatus, refetch: refetchStatus } = useQuery({
    queryKey: ['collector-status'],
    queryFn: fetchCollectorStatus,
    staleTime: 30000,
    retry: 0,
  });

  const { data: collectorPreview, refetch: refetchPreview } = useQuery({
    queryKey: ['collector-preview'],
    queryFn: () => fetchCollectorPreview(10),
    staleTime: 30000,
    retry: 0,
  });

  const handleCollectorAction = async (mode) => {
    setCollectorBusy(mode);
    setCollectorNote('');
    try {
      if (mode === 'run') {
        const res = await triggerCollectorPost('/collector/run');
        setCollectorNote(`Snapshot saved (+${res.summary?.observationsInserted ?? 0} obs, +${res.summary?.forecastsInserted ?? 0} forecasts)`);
      } else {
        const res = await triggerCollectorPost('/collector/backfill', { days: 30 });
        setCollectorNote(`Backfilled 30 days (+${res.summary?.insertedObservations ?? 0} hourly rows)`);
      }
      await Promise.all([refetchStatus(), refetchPreview()]);
    } catch (err) {
      setCollectorNote(err.message);
    } finally {
      setCollectorBusy(null);
    }
  };

  const previewRows = collectorPreview?.rows || [];

  return (
    <div className="max-w-4xl mx-auto px-4 lg:px-6 pt-5 pb-12 flex flex-col gap-5">
      <div>
        <h1 className="font-display text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>
          Settings & preferences
        </h1>
        <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
          Configure measurement units, theme, and pinned forecast stations.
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

      {/* Appearance */}
      <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8}>
        <section className="desk-panel p-5 flex flex-wrap items-center justify-between gap-4" aria-label="Appearance">
        <div className="flex items-center gap-2.5">
          <LuPalette size={16} style={{ color: 'var(--accent)' }} />
          <div>
            <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Appearance</div>
            <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>Choose Deep Ink dark mode or Light Horizon daylight mode</div>
          </div>
        </div>

        <div className="segmented-group" role="group" aria-label="Theme">
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`segmented-item inline-flex items-center gap-1.5 ${theme === 'dark' ? 'is-active' : ''}`}
          >
            <LuMoon size={13} />
            <span>Dark</span>
          </button>
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`segmented-item inline-flex items-center gap-1.5 ${theme === 'light' ? 'is-active' : ''}`}
          >
            <LuSun size={13} />
            <span>Light</span>
          </button>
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

      {/* ML Dataset & Collector */}
      <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8}>
        <section className="desk-panel p-5 flex flex-col gap-4" aria-label="Collected dataset">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <LuDatabase size={16} style={{ color: 'var(--accent)' }} aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Weather dataset
            </h2>
          </div>
          <span className="text-xs tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
            {collectorStatus ? `${collectorStatus.dbSizeKB} KB local SQLite` : 'Connecting…'}
          </span>
        </div>

        {/* Summary Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { label: 'Tracked cities', value: collectorStatus?.locationsCount ?? '--' },
            { label: 'Observations', value: collectorStatus?.observationsCount ?? '--' },
            { label: 'Forecast horizons', value: collectorStatus?.forecastsCount ?? '--' },
            { label: 'Labeled pairs', value: collectorStatus?.labeledTrainingPairs ?? '--' },
          ].map((stat) => (
            <div key={stat.label} className="desk-subpanel p-3 flex flex-col gap-0.5">
              <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>{stat.label}</span>
              <span className="text-base font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {stat.value}
              </span>
            </div>
          ))}
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={collectorBusy !== null}
            onClick={() => handleCollectorAction('run')}
            className="topnav-btn text-xs"
            style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent-border)', color: 'var(--accent)' }}
          >
            <LuRefreshCw size={13} className={collectorBusy === 'run' ? 'animate-spin' : ''} aria-hidden="true" />
            <span>{collectorBusy === 'run' ? 'Collecting…' : 'Collect snapshot'}</span>
          </button>

          <button
            type="button"
            disabled={collectorBusy !== null}
            onClick={() => handleCollectorAction('backfill')}
            className="topnav-btn text-xs"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <LuHistory size={13} aria-hidden="true" />
            <span>{collectorBusy === 'backfill' ? 'Backfilling 30d…' : 'Backfill 30d history'}</span>
          </button>

          <a
            href={`${API_BASE_URL}/collector/export?dataset=observations&format=csv`}
            className="topnav-btn text-xs no-underline"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <LuDownload size={13} aria-hidden="true" />
            <span>Observations CSV</span>
          </a>

          <a
            href={`${API_BASE_URL}/collector/export?dataset=training&format=csv`}
            className="topnav-btn text-xs no-underline"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <LuDownload size={13} aria-hidden="true" />
            <span>Training Pairs CSV</span>
          </a>
        </div>

        {collectorNote && (
          <div className="text-xs" style={{ color: 'var(--accent)' }}>
            {collectorNote}
          </div>
        )}

        {/* Recent Observations Preview */}
        {previewRows.length > 0 && (
          <div className="overflow-x-auto border rounded-xl" style={{ borderColor: 'var(--border-hairline)' }}>
            <table className="w-full text-left border-collapse text-xs tabular-nums">
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-surface-2)', color: 'var(--text-tertiary)' }}>
                  <th className="py-2 px-3 font-medium">City</th>
                  <th className="py-2 px-3 font-medium">Temp</th>
                  <th className="py-2 px-3 font-medium">RH</th>
                  <th className="py-2 px-3 font-medium">Pressure</th>
                  <th className="py-2 px-3 font-medium">Wind</th>
                  <th className="py-2 px-3 font-medium">AQI</th>
                  <th className="py-2 px-3 font-medium">Observed (UTC)</th>
                </tr>
              </thead>
              <tbody>
                {previewRows.map((row) => (
                  <tr
                    key={`${row.location_id}-${row.observed_epoch}`}
                    className="border-t"
                    style={{ borderColor: 'var(--separator-light)', color: 'var(--text-secondary)' }}
                  >
                    <td className="py-2 px-3 font-medium" style={{ color: 'var(--text-primary)' }}>{row.city}</td>
                    <td className="py-2 px-3">{row.temp_c != null ? `${row.temp_c}°C` : '--'}</td>
                    <td className="py-2 px-3">{row.humidity_pct != null ? `${Math.round(row.humidity_pct)}%` : '--'}</td>
                    <td className="py-2 px-3">{row.pressure_msl_hpa != null ? `${row.pressure_msl_hpa} hPa` : '--'}</td>
                    <td className="py-2 px-3">{row.wind_speed_kmh != null ? `${row.wind_speed_kmh} km/h` : '--'}</td>
                    <td className="py-2 px-3">{row.us_aqi != null ? Math.round(row.us_aqi) : '--'}</td>
                    <td className="py-2 px-3">{String(row.observed_at || '').slice(0, 16).replace('T', ' ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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
