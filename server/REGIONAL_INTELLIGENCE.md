# Regional hazard intelligence · Phase 2

The Intelligence view shows an experimental 24-hour weather outlook above the existing category scores. The outlook answers when forecast conditions might cause disruption. The existing six scores also use nearby reports and a different time window. Keep official advisories visible independently of both.

## Integration

GET /api/hazards accepts lat, lon and country_code as before. The additional regional object includes the profile, source, local forecast time, coverage, 24 hourly intervals, per-rule summaries, contributing inputs, conditional impact edges and preparedness guidance. The primary hazard is the highest severity with the earliest peak. Ties retain rule order. A low outlook produces no impact chains. An unavailable outlook has no primary hazard. Missing input names are retained per assessment.

The hazards route requests metric data with 24 hours of model history and 48 forecast hours. If the history query fails, the service tries the regular forecast and then the same metric AccuWeather backup used by Forecast. The outlook identifies the active source. AccuWeather supplies combined rain and may lack the history needed for early rolling totals. Both use a five-minute upstream cache. Forecast, saved observations, training labels and the simulator use their original paths.

The [Open-Meteo variable definitions](https://open-meteo.com/en/docs) distinguish liquid rain and showers from snowfall. The adapter sums rain and showers in mm and converts snow depth from cm to mm. It never treats snow depth as liquid rain. Gusts and precipitation refer to the hour ending at the sample time. Temperature and sustained wind are samples at that time. Hour one begins at the selected location's current clock hour, including its elapsed minutes. Trailing windows combine model history and forecast values, not station observations. Local clock timestamps have no UTC offset. The pilot zone has no daylight saving transitions. Elsewhere a missing clock hour produces missing inputs and a repeated clock hour uses its last occurrence.

## Regional assumptions

Pilot centres and exposures are project assumptions from the SkyGuard plan. A 10 km great-circle radius selects Kochi (coastal), Shimla (mountain), New Delhi (urban) or Jaisalmer (arid). The circles do not represent municipal limits, mapped slopes, flood zones or actual site exposure.

Elsewhere, locations with country_code IN use the selected coordinates for the four common rules and conditional waterlogging, snow and dust checks. Grid elevation of at least 1,000 m also enables a conditional slope check. These checks reuse the pilot thresholds as screening assumptions. Local drainage, soil, slopes and dust sources remain unverified. Other locations use the four common rules.

India weather history uses 2020–2023 ERA5 data for the selected coordinates. The browser requests daily rainfall totals and mean temperatures from Open-Meteo unless the coordinates match a bundled reference point. Calendar months need at least three complete years. The 36 reference cities remain available for comparison. Changing the history selector leaves the live assessment unchanged.

## Rule reference

Each row gives inclusive lower bounds for moderate, elevated and high, in that order. The rule takes the highest level reached across its inputs. Below all cutoffs the level is low. Missing required conditions make that rule unknown. When a known measurement already crosses a threshold, the outlook can show that level as a lower bound while flagging other missing measurements. A partial outlook uses only the known rules and hours. Look for the trigger and threshold next to each active hazard. These are prototype screening rules. No score is a probability or an official warning.

| Scope | Rule | Inputs and thresholds | Interpretation and limits |
|---|---|---|---|
| All | Rainfall | 1 h mm 5/15/30, 6 h mm 20/45/80, 24 h mm 35/64.5/115.6 | Surface runoff potential. No stream gauges |
| All | Heat | Air or apparent °C 35/40/45, consecutive hours at or above 35°C 3/5/6 | Heat exposure over the last six hours. No individual health assessment |
| All | Wind | Sustained km/h 30/50/75, gust km/h 50/70/90 | Debris and travel disruption potential. No damage model |
| All | Thunderstorms | WMO codes 95/96/99 establish a minimum level. Gusts km/h 50/70/90 can raise it | Weather codes only. No lightning detection |
| Coastal | Waterlogging | 1 h mm 5/12/25, 6 h mm 15/35/65, 24 h mm 30/60/120 | Low-lying drainage exposure. No tide or surge model |
| Urban | Waterlogging | 1 h mm 5/10/20, 6 h mm 15/30/60, 24 h mm 35/60/120 | Paved runoff exposure. No measured drainage capacity |
| Mountain | Slope conditions | 6 h mm 20/40/70, 24 h mm 40/75/125 | Rain as a contributing factor. No soil moisture, geology or landslide prediction |
| Mountain | Snow | Hourly depth mm 2/10/25 when air is at most 2°C | Possible road disruption. No road temperature or snowpack data |
| Arid | Dust | Wind thresholds above when humidity is at most 35% and hourly rain is zero | Possible dust entrainment. No dust or visibility measurement |
| Arid | Rapid runoff | 1 h mm 5/15/25, 6 h mm 15/35/60 | Low crossings may be exposed. No terrain or channel model |

The 64.5 and 115.6 mm daily cutoffs use the [IMD forecasting SOP, page 25](https://mausam.imd.gov.in/imd_latest/contents/pdf/forecasting_sop.pdf#page=25) as a reference. Using a moving 24-hour window and assigning severity levels are SkyGuard choices. Other numerical cutoffs and the mapping of WMO codes to levels are experimental and require local validation.

## Preparedness sources

Advice is selected from local templates. Links accompany active recommendations. Sources include the National Weather Service pages for [floods](https://www.weather.gov/safety/flood-during), [heat](https://www.weather.gov/safety/heat-during), [wind and dust](https://www.weather.gov/safety/wind-during), [lightning](https://www.weather.gov/safety/lightning-tips) and [winter storms](https://www.weather.gov/safety/winter-during), plus [USGS landslide preparedness](https://www.usgs.gov/programs/landslide-hazards/how-do-i-prepare-a-landslide). Local authorities provide official instructions.

## Verification

Run `node --test server/test/*.test.js`, `npm run lint --prefix client` and `npm run build` from the project root. The test suite uses synthetic inputs to check rule behavior. Passing it establishes implementation consistency, not predictive accuracy.
