# SkyGuard implementation handoff

## Working architecture

- The Vite and React client uses Zustand for view state and device preferences, TanStack Query for cached weather and risk requests, Leaflet for maps and a custom sky element for weather animation. App.jsx coordinates location, notifications, navigation and the assistant.
- Express in server/src/index.js serves weather, geocoding, hazard feeds, marine data, maps, intelligence and assistant APIs. The forecast uses Open-Meteo with AccuWeather fallback. Hazard assessment combines regional rules with EONET, USGS, GDACS and Indian SACHET feeds. Official bulletins remain separate from estimated risk.
- The india-v2 rainfall target is at least 1 mm over the next six hours. FastAPI loads trained scikit-learn models. Node can run the exported trees and logistic regression if Python is unavailable. A missing history window can be recovered by the Intelligence page from Open-Meteo using the isolated /api/intelligence/window endpoint. Without adequate inputs, forecasts fall back to rules. Model metadata alone does not prove live inference.
- ERA5 training uses 36 Indian reference sites, 2020–2023 for fitting, 2024 for validation and 2025 for testing. Local anomaly rankings have a 10 km radius. Coordinate-specific monthly history is a separate browser archive query.
- SQLite collection runs on the backend or via the scheduled GitHub workflow. Render configuration disables the in-process collector. Run npm run collector --prefix server -- status for local counts. No public collector API.
- Vercel serves the client with VITE_API_URL pointing to the Render API. Development uses npm run dev with Vite proxying /api to port 3001. Server starts Python if available. Keep provider keys server-side.

## Outstanding roadmap

1. Expand the four specialized pilot profiles with verified terrain, coast, drainage and land-use data. The country check uses a country code and coordinate envelope. Validate generalization using geographically held-out cities before claiming local accuracy.
2. Expand the simulator beyond the four pilot regions to selected coordinates and arbitrary multi-location comparisons. Complete a cold-start offline demonstration and document offline limits.
3. Verify deployed FastAPI startup, provider quota recovery, physical-device GPS, sustained frame pacing and battery use. A browser benchmark cannot establish phone thermals.
4. Complete the academic report, current architecture and data-flow diagrams, evaluation limitations, presentation slides, demo script and viva preparation. Older ML proposals are not the deployed model specification.

