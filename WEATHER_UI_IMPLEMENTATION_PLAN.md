# SkyGuard Weather UI Implementation Plan

## Product direction

- **Product:** A weather and hazard dashboard for people who need a quick read on conditions and what may change.
- **Character:** Calm, observant, precise.
- **World:** Open sky and weather instruments, with ink-tinted neutral surfaces.
- **Moments:** The current weather scene and the forecast or hazard detail that signals what is changing.
- **Signature:** A restrained weather-state indicator that connects the atmospheric scene to current conditions.

## Objective

Make the dashboard easier to read at a glance while preserving SkyGuard’s weather, forecast, and hazard capabilities. Establish a clear first-screen narrative, group secondary information, then unify visual styling and interaction details. Keep existing features and data; this plan changes their presentation and hierarchy.

## Phase 1 — Establish the at-a-glance hierarchy

**Goal:** make the first screen answer where the user is, what conditions are like now, and what is expected to change next.

### Work

- Reorder the dashboard so the hero and the hourly and daily forecasts form the primary reading flow.
- Keep location, current condition, temperature, feels-like value, high/low, and relevant alert state in the hero.
- Add a compact next-change message only when the available forecast data supports a meaningful statement. Show its time reference; use a clear fallback when timing cannot be inferred.
- Place the AI summary as a supporting insight, not as a competing hero card.
- Keep hazard alerts easy to find without giving every hazard panel first-screen prominence.

### Likely files

- `client/src/App.jsx`
- `client/src/components/tiles/HeroTile.jsx`
- `client/src/components/tiles/HourlyTrendTile.jsx`
- `client/src/components/tiles/ForecastTile.jsx`
- `client/src/components/tiles/AiPredictionTile.jsx`
- `client/src/index.css`

### Acceptance criteria

- The first screen makes location, current conditions, and the next useful forecast information easy to identify.
- Existing forecast and alert information remains available.
- The reading order works at desktop and mobile widths.
- The next-change copy never claims timing that the current data cannot support.

## Phase 2 — Group secondary metrics

**Goal:** retain the dashboard’s breadth without presenting all tiles as equally important.

### Work

- Group existing metrics under clear headings such as Comfort, Sun & sky, Atmosphere, and Safety.
- Keep hazard risk, nearby events, and relevant warnings together in Safety.
- Group marine and India-specific telemetry under a clearly named section when those tiles apply.
- Use responsive disclosure on smaller screens if the groups make the page too long; keep controls keyboard operable and labelled.
- Do not add new data sources or map layers as part of this phase.

### Likely files

- `client/src/App.jsx`
- `client/src/components/layout/BentoGrid.jsx`
- `client/src/components/tiles/*Tile.jsx`
- `client/src/index.css`

### Acceptance criteria

- Every existing metric remains discoverable in a named group.
- Current conditions and forecasts retain the strongest visual priority.
- Mobile users can reach all groups without an unusable wall of cards.

## Phase 3 — Unify visual styling and controls

**Goal:** make the background, cards, typography, colors, and controls feel like one weather product.

### Work

- Define a restrained ink-tinted neutral ramp for page, card, raised, border, and text roles; preserve semantic colors where they communicate forecast or hazard meaning.
- Reduce decorative gradients and glass effects on general surfaces. Keep richer color for the weather scene and a small number of data visualizations where color has meaning.
- Standardize card padding, radius, section spacing, and responsive grid gaps on a consistent spacing scale.
- Use a consistent type scale and reduce heavy uppercase labels and unnecessary tracking.
- Replace emoji used as interface controls or branding marks with a consistent icon treatment. Weather condition illustrations may remain weather-specific.
- Keep theme and unit controls understandable and aligned in the header.

### Likely files

- `client/src/index.css`
- `client/src/App.jsx`
- `client/src/components/ui/ThemeToggle.jsx`
- `client/src/components/ui/UnitToggle.jsx`
- `client/src/components/search/LocationSearch.jsx`
- `client/src/components/ui/WeatherIcon.jsx`
- `client/src/components/tiles/*Tile.jsx`

### Acceptance criteria

- Header, cards, and controls use shared spacing, type, radius, and surface rules.
- General chrome has one restrained accent; semantic weather and hazard colors remain legible and meaningful.
- Interface controls do not depend on emoji to convey their action.
- Light and dark themes preserve text and control contrast.

## Phase 4 — Refine AI copy, motion, and responsive details

**Goal:** make supporting content useful and interactions calm and predictable.

### Work

- Replace novelty-style default AI fallback language with concise guidance about current conditions, likely changes, and practical considerations. Do not add unsupported advice or claims.
- Remove pulsing or ping effects that imply live status when nothing is actively updating.
- Replace broad `transition-all` and decorative hover scaling with short transitions for color, border, opacity, or small purposeful transforms.
- Align repeated rows and controls; resolve spacing values that break the shared scale.
- Verify focus, hover, and touch states across interactive controls.
- Preserve weather-responsive motion where it supports the atmospheric experience; respect reduced-motion preferences.

### Likely files

- `client/src/components/tiles/AiPredictionTile.jsx`
- `client/src/components/tiles/HeroTile.jsx`
- `client/src/components/layout/AmbientBackground.jsx`
- `client/src/components/layout/Weather3DCanvas.jsx`
- `client/src/index.css`

### Acceptance criteria

- Default AI text is specific, calm, and grounded in available data.
- Motion communicates a state change or user action and does not loop decoratively.
- Reduced-motion preferences are respected by both CSS and the animated background.
- Keyboard focus and touch targets remain clear and usable.

## Delivery order

1. Phase 1 sets the information hierarchy.
2. Phase 2 gives secondary metrics a predictable place.
3. Phase 3 applies the visual system across the screen.
4. Phase 4 polishes copy, motion, and responsive behavior.

Complete and review one phase before starting the next. Keep each phase focused so the visual result can be evaluated against its acceptance criteria.

## Out of scope for this pass

- New weather or hazard providers.
- A separate full-screen Explore or Map mode.
- Saved locations or new forecast interactions.
- New AI claims, recommendations, or product capabilities.

These can be planned separately after the hierarchy and visual system are in place.
