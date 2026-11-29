# SkyGuard Consolidated Weather UI Plan

> **Purpose:** Combines and cross-verifies `WEATHER_UI_AUDIT.md`, `WEATHER_UI_IMPLEMENTATION_PLAN.md`, the live codebase (`client/src/` & `server/src/`), and the `unslop` design methodology (Damir Sokolovsky, `@heydamir`, CC BY 4.0) into a strictly prioritized, phase-by-phase execution roadmap.

---

## 1. Product Direction (`unslop` Framework)

- **Product:** A weather and hazard dashboard for people who need an immediate read on current conditions, upcoming changes, and nearby risks.
- **Character:** Calm, observant, precise.
- **World:** Open sky and meteorological instruments, set on ink-tinted neutral surfaces.
- **Moments:**
  1. The live atmospheric scene (`AmbientBackground` + `Weather3DCanvas`) paired with the hero weather anchor.
  2. Data visualizations where color carries meaning (temperature range bars, hourly precipitation/temperature trend, AQI spectrum, hazard proximity radar).
- **Signature:** A restrained weather-state and freshness indicator connecting the atmospheric scene to observed conditions and hazard tier.

---

## 2. Cross-Verification Matrix (Audit vs. Plan vs. Codebase vs. `unslop`)

| Topic | Audit (`WEATHER_UI_AUDIT.md`) | Plan (`WEATHER_UI_IMPLEMENTATION_PLAN.md`) | Live Codebase Finding | Resolution |
|---|---|---|---|---|
| **AI Neural Engine** | Grounded AI insight near hero; remove novelty copy. | Demote AI summary to supporting insight; fix copy in Phase 4. | Partial Phase 1 stripped tabs from `AiPredictionTile.jsx` and `useAiSummary` from `HeroTile.jsx`, **but** `AiPredictionTile` still calls `/api/ml-prediction`, `useMlPrediction.js`, `useAiSummary.js`, `server/src/routes/mlPrediction.js`, and `server/src/services/mlPredictionEngine.js` still exist, and `config.js` reads `'Weather & AI Disaster Intelligence'`. | **Remove AI Neural Engine completely in Phase 1 (P0)** across client and server; keep the dashboard grounded in observed weather and hazard data. |
| **Hero & Next-Action Signal** | Location, updated timestamp, condition, temp, feels-like, next-change strip, H/L, alert state. | Hero answers where, now, and next change with clear fallback; hazard alert visible without dominating. | `HeroTile.jsx` already has `getNextChange()`, **but** omits `Updated HH:MM` timestamp, ignores its `hazardData` prop, and returns `null` when no abrupt change occurs. | **Finish in Phase 1 (P0):** add data freshness timestamp, compact active-alert chip (when tier ≠ Green or warnings > 0), and steady-state fallback message. |
| **Hourly Precipitation** | Show precipitation probability visibly on hourly strip, not only in chart tooltips. | Hourly trend in primary reading flow (Phase 1). | `HourlyTrendTile.jsx` shows time, icon, and temperature on pills; precipitation is hidden inside `<Tooltip>`. | **Add inline precipitation % on hourly pills in Phase 1 (P0)** whenever `precip > 10%`. |
| **Surfaces & Chrome** | Translucent hero over scene + 4-layer background. | Reduce glass/gradients on general surfaces; ink-tinted ramp (Phase 3). | `GlassCard.jsx` forces inline `backdropFilter: blur(24px)`, `.glass-card-edge` white highlight, and `whileHover={{ y: -2 }}`; `AmbientBackground.jsx` renders a `blur-[100px]` floating orb; `Weather3DCanvas.jsx` uses purple `0xc084fc` particles. | **Quiet chrome in Phase 3 & 5:** remove `backdropFilter`, white sheen, and floating orb; use `unslop`'s Ink ramp + `1px` 8% hairlines. |
| **Header & Icons** | Unified icon set, central search, accessible controls. | Keep theme/unit controls aligned; replace interface emojis (Phase 3). | `App.jsx` uses `🌤️`, `☀️`/`🌙`, `⚠️`; emojis appear across 9 component files; unused `ThemeToggle.jsx` Uiverse switch sits in `ui/`. | **Replace all interface emojis in Phase 4 (P1)** with `react-icons/lu` (Lucide, `16px`/`18px`, stroke `1.5`), and retire unused `ThemeToggle.jsx`. |
| **Explore/Map Mode & Saved Locations** | Recommended in P1/P2. | Explicitly out of scope for core pass. | `HazardMapTile.jsx` and `HazardCategoryListTile.jsx` currently live in the grid. | **Keep inside `Safety` group (Phase 2)**; defer standalone Explore/Map mode and Saved Locations to **Phase 6 (P2)**. |

---

## 3. Priority-Ordered Execution Phases

Each phase is scoped to be implemented, built (`npm run build`), linted (`npm run lint`), and visually reviewed before starting the next.

### Phase 1 — P0: Complete At-a-Glance Hierarchy & Remove AI Neural Engine
**Priority:** P0 (Core requirement + primary reading flow)  
**Goal:** Remove the AI neural engine completely, finish the first-screen hero/forecast hierarchy, and surface precipitation & freshness at a glance.

**Work:**
1. **Remove AI Neural Engine (Client & Server):**
   - Remove `AiPredictionTile` from `client/src/App.jsx` and delete `client/src/components/tiles/AiPredictionTile.jsx`, `client/src/hooks/useMlPrediction.js`, and `client/src/hooks/useAiSummary.js`.
   - Remove `fetchMlPrediction` and `fetchAiSummary` from `client/src/lib/api.js`.
   - Update `APP_TAGLINE` in `client/src/config.js` to `'Weather & Hazard Intelligence'`.
   - Remove `/api/ml-prediction` route registration from `server/src/index.js` and delete `server/src/routes/mlPrediction.js` and `server/src/services/mlPredictionEngine.js` (also check/remove `/api/ai` route & `aiService.js` if unused anywhere else).
2. **Finish `HeroTile.jsx`:**
   - Pass `cachedAt` / `current.time` freshness to render `Updated HH:MM` beside or beneath location.
   - Render a compact hazard status pill in the hero **only** when `hazardData?.overallTier?.name !== 'Green'` or `hazardData?.officialWarnings?.length > 0`, linking to the Safety section.
   - Add a clear steady-state fallback in `getNextChange()` when hourly data is present without imminent rain/temp swings (e.g., `'Steady conditions over the next 12 hours'`).
3. **Surface Hourly Precipitation (`HourlyTrendTile.jsx`):**
   - Display precipitation probability on hourly pills when `precip > 10%` so rain timing is scannable without hovering tooltips.

**Acceptance criteria:**
- Zero references to `AiPredictionTile`, `useMlPrediction`, `mlPredictionEngine`, or `/api/ml-prediction` remain.
- Primary screen reads cleanly: **Hero (location, freshness, condition, temp, feels-like, next change, H/L, active alert)** → **Hourly Forecast (with precip %)** → **7-Day Forecast**.
- Client builds and server starts cleanly with no broken imports or routes.

---

### Phase 2 — P0: Group Secondary Metrics & Progressive Disclosure
**Priority:** P0 (Reduce cognitive load & organize secondary telemetry)  
**Goal:** Give all secondary metrics and hazard panels predictable, named sections without altering data providers.

**Work:**
1. **Semantic Section Structure (`App.jsx`, `BentoGrid.jsx`):**
   - Keep **Primary** (Hero, Hourly Forecast, 7-Day Forecast) at the top without extra chrome.
   - Group remaining tiles under `<section>` blocks with sentence-case `<h2>` headings:
     - **Comfort:** `AirQualityTile`, `HumidityTile`, `VisibilityTile`.
     - **Sun & sky:** `UVIndexTile`, `SunriseSunsetTile`, `MoonPhaseTile`.
     - **Atmosphere:** `WindTile`, `PressureTile`.
     - **Regional & marine:** `IndianWeatherTile` (renders when India station data applies), `TideTile`.
     - **Safety:** `HazardRiskTile`, `HazardMapTile`, `HazardCategoryListTile`.
2. **Responsive Mobile Disclosure (`<= 640px`):**
   - Wrap secondary groups in a lightweight `SectionGroup` component with a keyboard-operable `<button aria-expanded aria-controls>` toggle on mobile (`<= 640px`) and always-open layout on desktop/tablet.
3. **Footer Provenance (`App.jsx`):**
   - Update footer to list actual data sources (`Open-Meteo · NASA EONET · USGS · GDACS · SACHET`) and last updated time.

**Acceptance criteria:**
- Every existing metric remains reachable inside a named group.
- Hero, hourly, and 7-day forecasts retain top visual priority.
- Mobile view is navigable without an undifferentiated wall of cards.

---

### Phase 3 — P0/P1: Design Tokens — 4px Spacing, Ink Color System & Quiet Surfaces
**Priority:** P0/P1 (`unslop` Passes 1 & 2: Spacing & Color)  
**Goal:** Replace mixed iOS/glassmorphism styling with one cohesive, ink-tinted neutral ramp and a strict 4px grid.

**Work:**
1. **Ink Neutral Ramp & Contrast (`client/src/index.css`, `hazardStyles.css`):**
   - Dark theme: `--bg-deep: #07080d`, `--bg-primary: #0b0d14`, `--bg-card: #11141c`, `--bg-elevated: #1a1e28`, `--text-primary: #eef0f5`, `--text-secondary: #a3a9b8`, `--text-tertiary: #7a8296`, `--separator: rgba(238, 240, 245, 0.08)`.
   - Light theme: `--bg-primary: #f5f7fa`, `--bg-card: #ffffff`, `--bg-elevated: #eceff4`, `--text-primary: #111827`, `--text-secondary: #4b5565`, `--text-tertiary: #6b7487`, `--separator: rgba(17, 24, 39, 0.08)`.
   - Single chrome accent (`#2563eb` light / `#38bdf8` dark) with ≥ 4.5:1 contrast; reserve multi-color encoding strictly for weather/hazard severity and charts.
2. **Strip Glassmorphism & Card Chrome (`GlassCard.jsx`, `index.css`):**
   - Remove inline `backdropFilter: 'blur(24px)'`, `rgba(255,255,255,0.08)` fallback, `.glass-card-edge` white gradient line, and `whileHover={{ y: -2 }}` on non-interactive cards.
   - Use stepped Ink surfaces + `1px` hairlines (`--separator`) in dark mode and soft neutral shadows in light mode.
   - Refine `.hero-card` so it stands as the single bright atmospheric moment without clashing with the Ink palette.
3. **Strict 4px Spacing & Nested Radii (`index.css`, `App.jsx`, `HourlyTrendTile.jsx`):**
   - Normalize tokens: `--card-padding: 20px`, `--grid-gap: 16px`, `--card-radius: 16px`, `--card-radius-sm: 12px`, control radius `8px` (`16 - 8 = 8`).
   - Fix off-scale values (`22px`, `14px`, `11px`, `9px`, `7px`, `5px`, `gap-2.5`, `h-[85px]`) to multiples of 4 (`4, 8, 12, 16, 20, 24, 32`).

**Acceptance criteria:**
- Zero `backdrop-filter` blur cards or white inner-edge gradients.
- All margins, paddings, gaps, and radii sit on the 4px scale with matching nested radii.
- Light and dark themes preserve ≥ 4.5:1 text contrast.

---

### Phase 4 — P1: Unified Icons, Plain Copy, Typography & Details
**Priority:** P1 (`unslop` Passes 3, 4, 5 & 7: Icons, Copy, Type & Details)  
**Goal:** Eliminate interface emojis, uppercase tracking, bold weight bloat, and AI/telemetry-style copy.

**Work:**
1. **One Line-Icon Set (`react-icons/lu` at `16px`/`18px`, stroke `1.5`):**
   - Replace emojis across `App.jsx` (`🌤️`, `☀️`/`🌙`, `⚠️`), `LocationSearch.jsx` (`📍`), `ForecastTile.jsx` & `HourlyTrendTile.jsx` (`💧`), `HazardRiskTile.jsx` (`🌡️`, `🔥`, `🌊`, `⛈️`, `🌀`, `🫨`, `⚠️`, `🔄`), `HazardCategoryListTile.jsx` (`🌐`, etc.), `IndianWeatherTile.jsx` (`🇮🇳`), `TideTile.jsx` (`🌊`), and `ErrorBoundary.jsx` (`⚠️`).
   - Retire unused `client/src/components/ui/ThemeToggle.jsx`; align header search, theme toggle, and unit toggle at `36px` height and `8px` radius with visible `:focus-visible` rings.
   - Keep custom weather SVG illustrations in `WeatherIcon.jsx` solely for meteorological conditions.
2. **Typography & Tabular Figures (`index.css`, `hazardStyles.css`, tiles):**
   - Cap weights at `400`, `500`, and `600` (remove `700` bold headings/metrics).
   - Convert all uppercase tracked labels (`.tile-label`, `.aqi-pollutant-name`, `.risk-tier-label`, `IndianWeatherTile`, `HazardRiskTile`, `SunriseSunsetTile`) to **sentence case** with normal tracking.
   - Apply `font-variant-numeric: tabular-nums` to all temperatures, timestamps, wind speeds, AQI values, percentages, and hazard counts.
   - Remove negative tracking on `.metric-large` and `.app-logo`; keep negative tracking strictly on `.temp-display`.
3. **Copy & Accessibility Cleanup:**
   - Replace wordy/jargon strings (`"Search any city..."` → `"Search city"`, `"Fetching atmospheric telemetry..."` → `"Loading weather"`, `"Scanning hazard telemetry feeds..."` → `"Loading hazard data"`, `"IndianAPI — IMD Regional Telemetry"` → `"Regional stations"`).
   - Remove trailing periods on short labels/buttons and exclamation marks.
   - Add accessible names and chart text summaries where missing.

**Acceptance criteria:**
- Zero emojis left in UI controls, card headers, badges, or error states.
- Sentence-case labels, `tabular-nums` alignment, and visible keyboard focus states across all interactive elements.

---

### Phase 5 — P1: Dynamic Background, Atmospheric Visuals & Motion Restraint
**Priority:** P1 (`unslop` Passes 8 & 9: Visuals & Motion + Performance & Bug Fixes)  
**Goal:** Fix `ambientKey` weather mismatches and heavy WebGL overhead in the dynamic background, give both light and dark modes calm atmospheric depth without purple/glowing orbs, and replace decorative/looping UI motion with purposeful transitions.

**Work:**
1. **Dynamic Background Palettes & Light/Dark Parity (`utils/colors.js`, `AmbientBackground.jsx`):**
   - Replace garish `clear` orange (`hsl(35, 85%, 55%)`) and purple `storm` (`hsl(260–280, ...)`) in `utils/colors.js` with calm slate-storm, cool night, overcast mist, and subtle warm-clear atmospheric washes tuned to Ink surfaces.
   - Replace hardcoded `bg-[#000000]` and `bg-[#f2f2f7]` in `AmbientBackground.jsx` with `var(--bg-primary)` (`#0b0d14` dark / `#f5f7fa` light).
   - Add a subtle top atmospheric radial wash (`6–12%` contrast-safe tint) in **light mode** too so weather changes register cleanly in both themes without hurting card contrast.
   - Remove the `w-[60vmax] blur-[100px]` floating blurred gradient orb (`repeat: Infinity`) and heavy JS gradient animation in `AmbientBackground.jsx`.
2. **Dynamic WebGL Particle Scene Fixes & Restraint (`Weather3DCanvas.jsx`):**
   - **Fix `ambientKey` mismatch:** `weatherCodes.js` emits `'clear'`, `'cloudy'`, `'overcast'`, `'rain'`, `'snow'`, `'storm'` (whereas `Weather3DCanvas.jsx` checked `'thunderstorm'` and `'fog'`, causing `'storm'` and `'overcast'` to fall back to `'sunrays'`). Map all 6 emitted keys explicitly (`'storm'` -> cool steel rain streaks, `'overcast'` & `'cloudy'` -> calm horizontal mist drift).
   - **Remove AI slop orb & purple particles:** Delete the `lightOrb` glowing `SphereGeometry` and its `Math.sin` pulse loop; replace `0xc084fc` purple thunderstorm particles with slate/steel blue (`0x94a3b8` / `0x64748b`).
   - **Frame-rate independent & natural physics:** Normalize particle motion using clamped delta time (`Math.min(delta, 0.05)`) so 120Hz displays do not run 2x fast; remove the unnatural `particles.rotation.y` vortex spin; render subtle elongated rain streak textures for `'rain'`/`'storm'` and tone down opacity so particles sit quietly behind cards.
   - **Hardware & accessibility efficiency:** Dependency-key WebGL setup on `[ambientKey, isDay]` rather than every `weatherCode` change; skip WebGL setup when `prefers-reduced-motion: reduce` is active; pause `requestAnimationFrame` on `document.hidden` (`visibilitychange`); halve particle counts on mobile (`<= 640px`); guard `WebGLRenderer` init with `try/catch`.
3. **Motion System (`index.css`, `App.jsx`, `GlassCard.jsx`, `WeatherIcon.jsx`, `Loader.jsx`, `LocationSearch.jsx`, `Hazard*Tile.jsx`):**
   - Wrap app in `<MotionConfig reducedMotion="user">`.
   - Standardize easing to `cubic-bezier(0.22, 1, 0.36, 1)` (`150ms` hover/press, `200ms` menus, `350ms` entrance).
   - Replace every `transition-all` / `transition: all` with explicit properties (`color`, `background-color`, `border-color`, `opacity`, `transform`).
   - Remove `hover:scale(1.05)` on `.theme-toggle-btn`, continuous `scale` breathing on `WeatherIcon.jsx` wrapper, and spring overshoot on `LocationSearch.jsx` dropdown.

**Acceptance criteria:**
- Dynamic background responds accurately to all `weatherCodes.js` `ambientKey` values (`clear`, `cloudy`, `overcast`, `rain`, `snow`, `storm`) in both light and dark modes, with zero purple storm hues and zero floating/pulsing blur orbs.
- Zero `transition-all`, zero decorative `animate-pulse` / `animate-ping`, and zero `WebGLRenderer` recreation on minor `weatherCode` changes within the same `ambientKey`.
- `prefers-reduced-motion` and background tabs cleanly pause/disable both CSS and WebGL/Framer Motion loops.

---

### Phase 6 — P2: Post-Pass Enhancements (Deferred)
**Priority:** P2 (Deferred until Phases 1–5 are verified)  
**Scope:**
1. **Dedicated Explore / Map Mode:** Full-width interactive map surface with layer toggles (radar, wind, precipitation, temperature, hazards), timeline scrubber, and legend.
2. **Interactive Hourly Scrubber:** Shared selected-hour state across the hourly strip, chart, and condition summary.
3. **Saved Locations & Atmosphere Intensity:** Multi-location drawer and user preference for background particle density.
4. **Visual Regression Tests:** Automated screenshots across light, dark, mobile, and reduced-motion modes.
