import { memo } from 'react';
import { LuActivity, LuDroplets, LuEye, LuFlower2, LuWind } from 'react-icons/lu';
import useAppStore from '../../stores/appStore';
import {
  formatHumidity,
  formatTemp,
  formatVisibility,
  getAQIInfo,
  getHumidityComfort,
  getVisibilityLabel,
} from '../../utils/formatters';
import LiquidGlass from '../ui/LiquidGlass';

function getIndexColor(category = '') {
  const c = category.toLowerCase();
  if (c.includes('extreme') || c.includes('very high') || c.includes('poor')) return 'var(--accent-red)';
  if (c.includes('high') || c.includes('moderate') || c.includes('fair')) return 'var(--accent-orange)';
  if (c.includes('good') || c.includes('excellent') || c.includes('beneficial') || c.includes('low')) {
    return 'var(--accent-green)';
  }
  return 'var(--text-secondary)';
}

/**
 * ComfortHealthCard — Compound instrument card for AQI, Humidity, Visibility,
 * AccuWeather Pollen, and Health/Activity Indices.
 */
function ComfortHealthCard({ current, hourly, airQuality, units, accuWeather }) {
  const aqiObj = airQuality?.current || airQuality;
  const aqi = aqiObj?.us_aqi;
  const aqiInfo = getAQIInfo(aqi);
  const pm25 = aqiObj?.pm2_5 != null ? Math.round(aqiObj.pm2_5) : null;
  const pm10 = aqiObj?.pm10 != null ? Math.round(aqiObj.pm10) : null;

  const humidity = current?.relative_humidity_2m;
  const dewPoint = current?.dew_point_2m;
  const humInfo = getHumidityComfort(humidity);

  const selectedHourOffset = useAppStore((s) => s.selectedHourOffset);
  const visibilityRaw = hourly?.visibility?.[selectedHourOffset ?? 0] ?? hourly?.visibility?.[0];
  const visLabel = getVisibilityLabel(visibilityRaw);

  const pollen = accuWeather?.available ? accuWeather.forecast15Day?.daily?.[0]?.pollen : null;
  const pollenItems = pollen
    ? [
        { name: 'Tree', data: pollen.tree },
        { name: 'Grass', data: pollen.grass },
        { name: 'Ragweed', data: pollen.ragweed },
        { name: 'Mold', data: pollen.mold },
      ].filter((p) => p.data)
    : [];

  const indices = accuWeather?.available ? (accuWeather.indices?.highlights || []).slice(0, 6) : [];

  return (
    <LiquidGlass radius={28} bezel={32} strength={60} blur={0.8}>
      <section className="desk-panel p-5 flex flex-col gap-5" aria-label="Air quality, comfort and health">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <LuActivity size={16} strokeWidth={1.6} style={{ color: 'var(--accent)' }} aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Air, comfort & health
          </h2>
        </div>
        {aqi != null && (
          <span className="text-xs font-medium tabular-nums" style={{ color: aqiInfo.color }}>
            US AQI {Math.round(aqi)} · {aqiInfo.label}
          </span>
        )}
      </div>

      {/* Primary Comfort Trio */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* AQI */}
        <div className="desk-subpanel p-3.5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-tertiary)' }}>
            <span>Air quality</span>
            <LuWind size={13} aria-hidden="true" />
          </div>
          <div>
            <div className="text-2xl font-semibold tabular-nums" style={{ color: aqi != null ? aqiInfo.color : 'var(--text-primary)' }}>
              {aqi != null ? Math.round(aqi) : '--'}
            </div>
            <div className="text-xs font-medium mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {aqiInfo.label}
            </div>
          </div>
          <div className="flex items-center gap-3 text-[11px] tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
            <span>PM2.5: {pm25 ?? '--'}</span>
            <span>PM10: {pm10 ?? '--'}</span>
          </div>
        </div>

        {/* Humidity */}
        <div className="desk-subpanel p-3.5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-tertiary)' }}>
            <span>Humidity</span>
            <LuDroplets size={13} aria-hidden="true" />
          </div>
          <div>
            <div className="text-2xl font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatHumidity(humidity)}
            </div>
            <div className="text-xs font-medium mt-0.5" style={{ color: humInfo.color }}>
              {humInfo.label}
            </div>
          </div>
          <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
            Dew point {formatTemp(dewPoint, units)}
          </div>
        </div>

        {/* Visibility */}
        <div className="desk-subpanel p-3.5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-tertiary)' }}>
            <span>Visibility</span>
            <LuEye size={13} aria-hidden="true" />
          </div>
          <div>
            <div className="text-2xl font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatVisibility(visibilityRaw, units)}
            </div>
            <div className="text-xs font-medium mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {visLabel}
            </div>
          </div>
          <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
            Horizontal sightline
          </div>
        </div>
      </div>

      {/* AccuWeather Pollen */}
      {pollenItems.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            <LuFlower2 size={13} style={{ color: 'var(--accent)' }} aria-hidden="true" />
            <span>Pollen & allergens</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {pollenItems.map((p) => (
              <div
                key={p.name}
                className="px-3 py-2 rounded-lg border flex items-center justify-between gap-2 text-xs"
                style={{
                  backgroundColor: 'var(--pill-bg)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <span style={{ color: 'var(--text-secondary)' }}>{p.name}</span>
                <span className="font-semibold tabular-nums" style={{ color: getIndexColor(p.data.category || '') }}>
                  {p.data.category || (p.data.value ?? '--')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* AccuWeather Health & Activity Indices */}
      {indices.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            Activity & health outlook
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {indices.map((idx) => (
              <div
                key={idx.id}
                className="px-3 py-2 rounded-lg border flex items-center justify-between gap-2 text-xs"
                style={{
                  backgroundColor: 'var(--pill-bg)',
                  borderColor: 'var(--border-hairline)',
                }}
                title={idx.text || ''}
              >
                <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                  {idx.name.replace(/ Forecast| Index/g, '')}
                </span>
                <span className="font-semibold shrink-0" style={{ color: getIndexColor(idx.category || '') }}>
                  {idx.category}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      </section>
    </LiquidGlass>
  );
}

export default memo(ComfortHealthCard);
