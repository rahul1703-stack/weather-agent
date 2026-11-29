# SkyGuard — AccuWeather Integration Reference & UI Backlog

> **Status:** Backend service, Express routes, and client fetch helpers are implemented and verified. UI hooks and components are **not wired yet** — kept aside here for future UI integration.

---

## 1. Existing Implementation Inventory

| Layer | File | Status | Notes |
|---|---|---|---|
| **Service** | `server/src/services/accuWeather.js` | Ready | Shared `fetchAccuJson` + `cachedFetch` helpers, bounded `Map` cache (`MAX_ACCU_CACHE = 200`, 10m expired-entry cleanup), unit-aware `mapObservation`, `details=true` extraction, `?refresh=1` bypass. |
| **Routes** | `server/src/routes/accuWeather.js` | Ready | Mounted at `/api/accuweather`. Validates `lat` (`-90..90`) & `lon` (`-180..180`), propagates `?refresh=1`, skips HTTP response caching on unavailable/partial results. |
| **Client API** | `client/src/lib/api.js` | Ready (unused) | Exports `fetchAccuWeather`, `fetchAccuWeatherAlerts`, `fetchAccuWeatherIndices`, `fetchAccuWeatherHistorical`, `fetchAccuWeatherTropical`, `fetchAccuWeatherImagery`. |
| **Env Config** | `server/.env` & `server/src/config.js` | Configured | Uses `ACCUWEATHER_API_KEY` (`config.apiKeys.accuWeather`), `cacheTTL.accuWeather = 1800000` (30 min). |

---

## 2. Backend Endpoints & Cache TTLs

### Master Aggregated Endpoint
- **`GET /api/accuweather?lat={lat}&lon={lon}&units={metric|imperial}`**
  - Optional query params:
    - `hours=72` (default) or `hours=120`
    - `include=historical,tropical,imagery` or `include=all`
    - `size=480x480|640x480|1024x1024` (when `imagery` is included)
    - `refresh=1` (bypasses both route cache and service cache)
  - Default core calls: `location` (24h cache) → `minuteCast` (10m) + `current` (20m) + `forecast15Day` (60m) + `forecast72Hr` (45m) + `alerts` (15m) + `indices` (60m).
  - Returns `{ available, partial, location, minuteCast, current, forecast15Day, forecast72Hr, alerts, indices, ...optional, source }`.

### Dedicated Endpoints
| Route | Service Function | Cache TTL | Purpose |
|---|---|---|---|
| `GET /api/accuweather/minutecast?lat=&lon=` | `getMinuteCast` | 10 min | 0–120 minute precipitation nowcasting |
| `GET /api/accuweather/alerts?lat=&lon=` | `getAlerts` | 15 min | Official government severe weather alerts |
| `GET /api/accuweather/indices?lat=&lon=` | `getDailyIndices` | 60 min | 58 daily indices + 12 curated highlights (by ID) |
| `GET /api/accuweather/historical?lat=&lon=&units=` | `getHistorical24Hr` | 60 min | Past 24 hours of observed weather conditions |
| `GET /api/accuweather/tropical` | `getActiveTropicalStorms` | 30 min (global) | Active tropical cyclones across global basins |
| `GET /api/accuweather/imagery?lat=&lon=&size=640x480` | `getRadarSatImagery` | 15 min | Radar & satellite image frames for loops |

---

## 3. Data Available per Module

- **`current` (`mapObservation`):** `weatherText`, `weatherIcon`, `hasPrecip`, `precipType`, `isDayTime`, `unit`, `temp`, `realFeel`, `realFeelShade`, `dewPoint`, `wetBulbTemp`, `humidity`, `uvIndex`, `uvText`, `pressure`, `pressureTendency`, `windSpeed`, `windGust`, `windDirection`, `windCompass`, `visibility`, `ceiling`, `cloudCover`, `precip1h`, `precip24h`, `temp24hMax`, `temp24hMin` (+ metric aliases `tempC`, `realFeelC`, `pressureMb`, `windSpeedKmh`, `visibilityKm`).
- **`forecast15Day`:** `headline` + 15 daily entries with `tempMax`/`Min`, `realFeelMax`/`Min`, `realFeelShadeMax`/`Min`, `dayCondition`, `nightCondition`, `rainProb`, `thunderProb`, `snowProb`, `hoursOfRain`, `hoursOfSun`, `solarIrradiance`, `uvIndex`, `airQualityCategory`, `pollen` (`tree`, `grass`, `ragweed`, `mold`), `sun` (`rise`, `set`), `moon` (`rise`, `set`, `phase`, `age`).
- **`forecast72Hr` (or 120h):** `dateTime`, `temp`, `realFeel`, `realFeelShade`, `phrase`, `precipProb`, `rainProb`, `thunderProb`, `uvIndex`, `windSpeed`, `windGust`, `windDirection`, `relativeHumidity`, `cloudCover`.
- **`indices`:**
  - `all`: all 58 AccuWeather daily indices (`id`, `name`, `value`, `category`, `categoryValue`, `text`, `ascending`).
  - `highlights`: filtered by `KEY_INDEX_IDS` (`-15` UV Index, `-10` Air Quality Index, `-3` Flight Delays, `1` Running, `12` Stargazing, `17` Mosquito Activity, `18` Dust & Dander, `23` Asthma, `27` Migraine Headache, `29` Outdoor Activity, `40` Driving Travel, `43` Dog Walking).

---

## 4. Planned UI Integration Map (Deferred)

When ready to surface AccuWeather data in the frontend:

1. **Create `client/src/hooks/useAccuWeather.js`:**
   - Use TanStack Query with `staleTime: 20 * 60 * 1000` (20–30 min) and `retry: 1` to protect daily API quota.
   - Gracefully hide or fall back to Open-Meteo when `data?.available === false` (matching `IndianWeatherTile.jsx`).
2. **Hero & Nowcasting (`client/src/components/tiles/HeroTile.jsx`):**
   - Show MinuteCast summary (`0–120 min` precipitation outlook) and `RealFeel Shade` alongside the Open-Meteo primary temperature.
3. **Comfort Section (`client/src/components/views/DashboardView.jsx`):**
   - Add a **Health & Pollen** / **Activity Indices** tile displaying `indices.highlights` (Asthma, Dust & Dander, Running, Driving, Mosquito) and `forecast15Day.daily[0].pollen` (`tree`, `grass`, `ragweed`, `mold`).
4. **Safety Section (`HazardRiskTile.jsx`, `HazardCategoryListTile.jsx`):**
   - Optionally display AccuWeather `alerts` and `tropicalStorms` as an additional official source when available.
5. **Weather Map (`client/src/components/views/ExploreMapView.jsx`):**
   - Optionally plug `imagery.radar.images` / `imagery.satellite.images` into the radar/satellite layer playback.
6. **Extended Forecasts (`ForecastTile.jsx`, `HourlyTrendTile.jsx`):**
   - Optional toggle for 15-day daily outlook, 120-hour hourly view, or past-24h observed trend (`historical24Hr`).

---

## 5. Notes & Quotas

- **Quota protection:** Keep `historical`, `tropical`, and `imagery` opt-in (`?include=...` or dedicated routes) unless actively viewed by the user.
- **Air Quality v2 (`airquality/v2`):** Not enabled on `dataservice.accuweather.com` for this key (Enterprise-only on `api.accuweather.com`); continue using Open-Meteo Air Quality (`us_aqi`, `pm2_5`, `pm10`).
