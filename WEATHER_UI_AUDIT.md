# SkyGuard Weather UI Audit

## Scope and evidence

This audit compares the current SkyGuard UI with public weather experiences and the requested Apple/Vivo-inspired direction. It is an inspiration and usability audit, not a reproduction of proprietary code or assets.

### REA observations

- **SkyGuard local app:** `ev_fd5bd0cb464b3b71be3d1d8df55e9853528a699f3e4cde4f1573ff594be41552`
- **The Weather Channel public web experience:** `ev_56704024ea4b0509bae58fc9aba045aff2160467de7fa2f9923b75ca8272`
- **Windy public web experience:** `ev_5fda109ea7c27c6d17f2110bfe294a766d0def974fbe44864639d0fb7eeec411`
- **Google Weather attempt:** `ev_09724c572605c1d81f67475b867216ae97dc8ec7711641183a800d1f76bb36cc`

Google returned an automated-traffic challenge, so no Google Weather UI behavior is asserted from that capture. Apple Weather is a proprietary native app and was not directly inspected; Apple-style recommendations below are design recommendations, not claims about private implementation details.

## Executive assessment

SkyGuard already has a distinctive foundation: a dynamic atmospheric background, Three.js weather particles, a prominent current-condition tile, hourly and daily views, hazard intelligence, and a strong set of secondary weather metrics.

The main issue is not a lack of visual features. It is **hierarchy**. The current screen exposes too many equal-weight cards at once, while the strongest differentiator—the live atmospheric experience and hazard intelligence—is not given a clear narrative structure.

The best direction is:

> **A calm, cinematic weather surface with an Apple-like information hierarchy, Vivo-like atmospheric motion, and Windy-like control over maps and layers.**

Do not add more tiles until the primary flow is simplified.

## What the current app does well

### 1. Strong visual foundation

`AmbientBackground.jsx` and `Weather3DCanvas.jsx` already provide the foundation for a weather-responsive scene. The system changes palette, particles and light behavior based on weather and day/night state.

### 2. Useful information coverage

The app exposes current conditions, hourly and daily forecasts, air quality, wind, humidity, UV, sunrise/sunset, pressure, visibility, moon phase, tides and hazards. This is significantly richer than a basic weather dashboard.

### 3. Responsive structural intent

`BentoGrid.jsx` and `GlassCard.jsx` provide a reusable layout system with desktop, tablet and mobile breakpoints. This is a good base for reorganizing content without rewriting every tile.

### 4. Grounded AI placement

The AI summary is located near the current condition rather than being presented as an unrelated chat feature. That is the right product placement, but the copy should become more useful and less novelty-oriented.

## Main UX findings

### P0: Reduce the first-screen cognitive load

The captured local UI presents the hero, seven-day forecast, hourly forecast, ten metric cards, hazard analysis, hazard map, hazard feed and Indian weather telemetry in one long dashboard.

This creates three problems:

- The user cannot immediately tell what action or fact matters most.
- Secondary cards compete with the current temperature and precipitation outlook.
- The distinctive hazard intelligence becomes just another section below many generic metrics.

**Recommendation:** split the experience into three levels:

1. **At a glance:** current condition, feels-like temperature, precipitation timing, high/low and alert state.
2. **Forecast:** hourly timeline and daily forecast.
3. **Explore:** metrics, radar/map, air quality, hazards, marine and advanced telemetry.

On desktop, this can remain a rich dashboard. On mobile, use an ordered vertical story and collapsible detail groups.

### P0: Make precipitation the primary next-action signal

Weather users commonly need to know whether rain or a severe event is imminent. The current screen emphasizes temperature first and leaves precipitation probability inside forecast rows and chart tooltips.

**Recommendation:** add a compact “next change” strip directly below the hero:

```text
No rain expected for 3 hours
Next change: clouds increase at 4:30 PM
```

When nowcasting data is available:

```text
Rain begins in 18 minutes
Light rain, likely to last 35 minutes
```

The strip should be data-driven, timestamped and explicit about confidence.

### P1: Unify the visual language

The current code mixes:

- iOS-like neutral card colors.
- Glassmorphism and heavy backdrop blur.
- CARROT-style humorous copy.
- Emoji controls and weather icons.
- A high-tech 3D particle background.

Each direction can work independently, but together they make the product feel assembled from multiple themes.

**Recommendation:** adopt one visual system:

- Atmospheric background: cinematic but restrained.
- Cards: mostly translucent surfaces over the scene, with a small number of solid surfaces for readability.
- Typography: one display face for temperatures and one neutral interface face.
- Icons: one consistent icon family; use emoji only for optional personality copy.
- Copy: concise, calm and useful by default. Put playful AI commentary behind an optional setting.

### P1: Make the header task-oriented

The current header contains branding, search, theme toggle and unit controls. The captured accessibility tree also shows separate Celsius and Fahrenheit controls, which can read as two competing buttons.

**Recommendation:**

- Keep the location/search control central.
- Put units and theme inside a compact settings menu.
- Add a visible “updated” timestamp near the location or forecast title.
- Use a single icon set for GPS, theme, share and overflow.
- On mobile, make search and current-location access the dominant controls.

### P1: Treat the hero as a scene, not only a card

The hero currently contains a weather icon, large temperature, condition, AI summary and high/low chips. It is structurally correct, but its presentation is still a card inside a dashboard.

**Recommendation:** make the hero the visual anchor:

- Let the background scene extend behind the hero.
- Use a translucent bottom sheet or gradient scrim for text contrast.
- Position the location and timestamp above the main reading.
- Use the weather condition as the main label and temperature as the dominant value.
- Move the AI explanation into a concise “Weather insight” row.
- Reserve a small area for alert severity or precipitation timing.

Suggested hierarchy:

```text
New Delhi
Updated 11:02 PM

22°
Clear sky · Feels like 23°

No rain expected overnight
H 29°   L 19°
```

### P1: Turn the hourly chart into a primary interaction

The current hourly tile combines a horizontal pill row with a small temperature area chart. This is useful, but the chart is too small to be a decisive interaction and precipitation is only visible in the tooltip.

**Recommendation:**

- Make the hourly strip horizontally scrollable with a clear selected state.
- Show precipitation probability as a second visual encoding, such as a small bar or droplet row.
- Show “Now” as a persistent anchor.
- Use a larger chart on desktop and a compact scrubber on mobile.
- Use one shared selected hour state for the icon, temperature, precipitation and detail text.

### P1: Promote maps and hazards into a dedicated mode

Windy’s captured UI is effective because the map is the product surface and the controls are explicit: layer selection, animation toggle, model selection, timeline and map controls. SkyGuard currently treats hazard maps as another pair of cards in the feed.

**Recommendation:** create an “Explore” or “Map” mode:

- Full-width map surface.
- Bottom or side layer selector.
- Time scrubber.
- Clear legend.
- Toggle between radar, precipitation, wind, temperature, air quality and hazards.
- Keep hazard severity visible as an overlay and in the legend.

Do not force a full map into the primary glance view.

### P2: Improve secondary metric grouping

The current metric tiles are individually readable but collectively repetitive. Group them into purposeful sections:

```text
Comfort
  Humidity · Visibility · Feels like · Air quality

Sun & sky
  UV · Sunrise/sunset · Moon phase

Atmosphere
  Pressure · Wind · Gusts

Safety
  Hazard risk · Nearby events · Official warnings
```

Use a section header and allow each group to collapse on mobile.

## Inspiration translated into product patterns

### Apple-style hierarchy

Use the following patterns as design goals:

- Calm, high-contrast typography.
- Strong current-condition focus.
- Progressive disclosure instead of showing every metric at once.
- Consistent spacing and clear semantic grouping.
- Weather data that reads naturally instead of looking like telemetry.

Avoid copying proprietary icons, illustrations, layouts or exact visual treatments.

### Vivo-style dynamic atmosphere

Use a live background as an emotional layer:

- Clear day: slow sun halo, gentle parallax, low particle density.
- Cloudy: broad soft cloud gradients with slow drift.
- Rain: diagonal streaks with depth and subtle glass refraction.
- Storm: darker contrast, low-frequency pulses and restrained lightning flashes.
- Snow: depth-layered flakes with slower foreground motion.
- Night: moon glow, stars and cool gradient.

The background must never compete with the text or forecast chart.

### Windy-style exploration

Use Windy’s interaction principles for advanced views:

- Explicit layers.
- Clear legends.
- A timeline that controls the map.
- Map-first presentation for spatial data.
- Visible model/source selection when multiple forecast sources exist.

## Recommended redesigned information architecture

```text
App shell
  Header
    Location search
    Forecast freshness
    Settings

  At-a-glance scene
    Location and timestamp
    Current condition and temperature
    Next meaningful change
    High/low and alert state

  Forecast rail
    Hourly precipitation/temperature timeline
    Daily forecast

  Insight sections
    Weather insight from AI
    Air quality and comfort
    Sun and moon
    Wind and atmosphere

  Explore mode
    Radar and nowcast
    Wind/temperature/precipitation layers
    Hazard map and event feed

  Footer
    Sources, model timestamp, data freshness
```

## Dynamic background design blueprint

### Scene layers

Use four independent layers so each effect can be tuned or disabled:

1. **Base gradient:** weather and day/night palette.
2. **Large atmospheric forms:** sun, moon, clouds or haze.
3. **Weather particles:** rain, snow, dust or lightning.
4. **Depth and motion:** parallax, blur and very slow camera movement.

Do not render all effects at equal intensity. The base gradient and atmospheric forms should carry most of the visual identity.

### Performance rules

- Respect `prefers-reduced-motion`.
- Pause or lower particle animation when the page is hidden.
- Use a lower particle count on mobile.
- Avoid recreating the entire Three.js scene for small UI state changes.
- Dispose geometries, materials and textures on cleanup.
- Keep the canvas behind interactive content and exclude it from pointer events.
- Prefer CSS gradients for low-cost effects and reserve WebGL for effects that visibly benefit from it.

The current `Weather3DCanvas.jsx` recreates the scene whenever `weatherCode`, `isDay` or `ambientKey` changes. This is acceptable for infrequent forecast changes, but a later implementation should consider updating material and particle state in place.

## Accessibility findings

The REA accessibility capture shows many visual icons as unnamed images and multiple emoji-based controls. Improve:

- Give every icon-only button an accessible name and visible focus state.
- Use semantic headings for forecast groups.
- Ensure chart information has a text alternative.
- Do not rely on color alone for hazard severity or temperature ranges.
- Add a reduced-motion mode for all atmospheric animation.
- Keep text contrast high over dynamic backgrounds.
- Ensure horizontally scrolling hourly controls are keyboard accessible.
- Avoid using an emoji as the only indicator of alert severity.

## Copy recommendations

The current UI should use concise, source-grounded weather language. The active
client and server paths do not require a new AI surface for this pass, so the
audit does not recommend adding one.

Copy should answer, using available data only:

1. What is happening now?
2. What changes next?
3. Is there an official warning or meaningful risk?
4. How fresh is the information?

Example:

```text
Clear now at 22°. Temperatures rise to 29° this afternoon.
Rain probability remains below 10% through the evening.
```

## Finalized Unslop direction

- **Product:** A weather and hazard dashboard that helps people understand current conditions, what changes next, and nearby risks.
- **Character:** Calm, exact, watchful.
- **World:** An ink-tinted midnight forecast desk with meteorological instruments and an open-sky atmosphere.
- **Moments:** The current-condition hero over a restrained weather scene, and forecast or hazard charts where color carries meaning.
- **Signature:** One live sky-state/freshness marker connecting the atmospheric scene, forecast timestamp, and hazard tier.

This is a light-to-moderate unslop pass, not a rebuild. The current content model and feature set are valuable. The work should remove competing decoration, strengthen hierarchy, and make the weather data feel like the product's material.

## Finalized phased audit

Each phase should be completed, built, linted, and visually checked before the next phase begins. Phases change presentation and interaction only; provider contracts and weather calculations remain unchanged.

### Phase 1 — Primary reading flow

**Priority:** P0  
**Goal:** Make the first screen answer where the user is, what is happening now, and what changes next.

**Files:**

- `client/src/components/views/DashboardView.jsx`
- `client/src/components/tiles/HeroTile.jsx`
- `client/src/components/tiles/HourlyTrendTile.jsx`
- `client/src/components/tiles/ForecastTile.jsx`
- `client/src/components/layout/SectionGroup.jsx`

**Findings to resolve:**

- The hero, forecast, and secondary telemetry compete for attention.
- Freshness and next-change information must be visually reliable.
- Precipitation timing should not depend on chart tooltips.
- Empty, stale, loading, and unavailable states need distinct copy.

**Acceptance criteria:**

- Reading order is `location → current conditions → next change → hourly → daily`.
- Hero freshness uses a clear local timestamp and does not imply live data when cached.
- Hourly precipitation is visible on the forecast rail.
- No exact timing, confidence, or warning claim is shown without supporting data.
- Safety remains reachable from the primary view without dominating it.

### Phase 2 — Spacing and layout rhythm

**Priority:** P0  
**Goal:** Replace assembled card density with a deliberate 4px rhythm.

**Files:**

- `client/src/index.css`
- `client/src/components/layout/BentoGrid.jsx`
- `client/src/components/layout/GlassCard.jsx`
- `client/src/components/layout/SectionGroup.jsx`
- `client/src/components/layout/SkyGlassSidebar.jsx`
- `client/src/components/layout/SkyGlassHeader.jsx`

**Findings to resolve:**

- One-off spacing values and uneven card padding weaken grouping.
- Navigation and content density are not clearly differentiated.
- Equal-weight cards make the dashboard feel repetitive.

**Acceptance criteria:**

- Spacing, gaps, fixed heights, and radii use the 4px scale.
- Related rows share height and gap values.
- Internal group spacing is smaller than section spacing.
- The sidebar remains compact while the primary content has more breathing room.
- Hero, hourly, daily, and safety areas have intentional proportions.

### Phase 3 — Quiet color and surface system

**Priority:** P0  
**Goal:** Keep the chrome quiet and put richness into weather moments and meaningful data.

**Files:**

- `client/src/index.css`
- `client/src/components/layout/GlassCard.jsx`
- `client/src/components/layout/AmbientBackground.jsx`
- `client/src/components/tiles/hazardStyles.css`

**Findings to resolve:**

- Glass effects, inner highlights, gradients, and atmospheric washes compete with content.
- Surfaces need one ink-tinted neutral ramp with three text roles.
- Semantic weather and hazard colors should remain meaningful rather than decorative.

**Acceptance criteria:**

- Dark and light themes use stepped ink-neutral surfaces.
- Borders are quiet hairlines at approximately 6–10% opacity.
- No gradient text, colored shadows, neon borders, or decorative blobs remain.
- One restrained accent is used for selection and primary actions.
- Weather, chart, and hazard colors remain available only where they communicate meaning.
- Text contrast is checked in both themes.

### Phase 4 — Icons, copy, and typography

**Priority:** P1  
**Goal:** Make every label and control sound and look like one precise weather product.

**Files:**

- `client/src/components/ui/Icon.jsx`
- `client/src/components/ui/WeatherIcon.jsx`
- `client/src/components/search/LocationSearch.jsx`
- `client/src/components/tiles/*Tile.jsx`
- `client/src/components/common/ErrorBoundary.jsx`
- `client/src/index.css`

**Findings to resolve:**

- Interface emojis and mixed icon styles weaken product identity.
- Uppercase tracked labels and heavy weights create unnecessary visual noise.
- Some copy uses telemetry jargon or novelty language.
- Numeric values need consistent tabular formatting.

**Acceptance criteria:**

- Interface icons use one line-icon family at 16–18px with consistent stroke and alignment.
- Weather-specific illustrations remain reserved for actual weather conditions.
- Labels use sentence case and no unnecessary tracking.
- Weights stay within 400–600 except where an existing brand treatment requires otherwise.
- Temperatures, times, percentages, AQI, wind, and hazard counts use tabular figures.
- Short labels and buttons have no trailing periods or exclamation marks.
- Copy says what the data shows without hype, greetings, or unsupported claims.

### Phase 5 — Atmosphere and purposeful motion

**Priority:** P1  
**Goal:** Preserve SkyGuard's atmospheric identity without making the background or cards feel animated for their own sake.

**Files:**

- `client/src/components/layout/AmbientBackground.jsx`
- `client/src/components/layout/Weather3DCanvas.jsx`
- `client/src/components/ui/WeatherChangeBriefStack.jsx`
- `client/src/components/search/LocationSearch.jsx`
- `client/src/components/tiles/*Tile.jsx`

**Findings to resolve:**

- Particle and background effects can compete with the forecast.
- Motion must be tied to weather state, user action, or a meaningful update.
- WebGL must remain optional and resource-safe.

**Acceptance criteria:**

- Reduced-motion users receive a static or equivalent low-motion experience.
- Hidden tabs pause animation and cleanup disposes WebGL resources.
- Particle density is lower on mobile and controlled by the existing atmosphere setting.
- Weather state changes do not recreate the scene unnecessarily.
- No decorative pulse, ping, breathing glow, bouncy spring, hover scale, or `transition-all` remains.
- Motion uses one easing curve and explicit properties only.

### Phase 6 — Explore, safety, and accessibility

**Priority:** P1  
**Goal:** Make advanced weather and hazard information transparent, navigable, and non-misleading.

**Files:**

- `client/src/components/views/ExploreMapView.jsx`
- `client/src/components/tiles/HazardMapTile.jsx`
- `client/src/components/tiles/HazardRiskTile.jsx`
- `client/src/components/tiles/HazardCategoryListTile.jsx`
- `client/src/components/views/SettingsView.jsx`

**Findings to resolve:**

- Map and hazard surfaces need clear provider, timestamp, and limitation context.
- Color must not be the only hazard signal.
- Charts, canvases, disclosure groups, and horizontal forecast rails need text and keyboard alternatives.

**Acceptance criteria:**

- No visualization is described as live radar unless the provider actually supplies radar data.
- Hazard severity includes text, labels, or symbols in addition to color.
- Icon-only controls have accessible names and visible focus states.
- Forecast rails and disclosure controls are keyboard usable.
- Charts and map surfaces expose concise text summaries.
- Explore remains an advanced mode rather than displacing the primary dashboard story.

### Phase 7 — Verification and regression coverage

**Priority:** P1/P2  
**Goal:** Confirm the visual changes preserve behavior across the supported states.

**Checks:**

- `npm run build`
- `npm run lint` from `client`
- Existing visual checks from `client/package.json`

**Required review states:**

- Desktop and mobile
- Light and dark themes
- Loading, stale, and provider-error states
- Reduced motion
- Location search and geolocation
- Refresh, saved locations, Explore, Settings, and safety anchors

**Acceptance criteria:**

- Build and lint pass.
- No navigation, disclosure, unit, or theme regressions are introduced.
- Primary hierarchy is clear at desktop and mobile widths.
- Visual review finds no remaining Unslop signs listed above.

## Explicit exclusions

- No new weather or hazard providers.
- No unsupported radar, nowcasting, health, safety, or confidence claims.
- No new AI product or predictive model work.
- No proprietary Apple, Vivo, Windy, or Weather Channel reproduction.
- No broad redesign before the current hierarchy and visual system are verified.

## Current-state corrections

Some earlier audit and planning sections are stale relative to the current source:

- The live app already has grouped sections, Explore, Settings, freshness handling, and inline hourly precipitation work.
- The current server entry point does not register the older AI/ML routes described in the original audit.
- `AmbientBackground.jsx` is already a quiet solid backdrop; the remaining atmosphere work belongs to the optional Three.js layer and its integration.
- Saved locations and atmosphere intensity already exist in the store and should be verified before being planned as new features.

## Audit conclusion

SkyGuard should not become a clone of another weather product. Its strongest identity is a calm forecast desk: a restrained live sky state behind a precise current-condition anchor, followed by readable forecast and hazard evidence.

The correct order is to simplify first, then enrich: establish the reading flow, fix spacing, quiet the surfaces, unify icons and language, restrain motion, and only then deepen Explore and visual verification.
