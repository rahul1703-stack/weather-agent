import ErrorBoundary from '../common/ErrorBoundary';
import HeroHorizon from '../desk/HeroHorizon';
import EmbeddedRadarPanel from '../desk/EmbeddedRadarPanel';
import HourlyScrubber from '../desk/HourlyScrubber';
import DailyOutlook from '../desk/DailyOutlook';
import ComfortHealthCard from '../desk/ComfortHealthCard';
import AtmosphereSkyCard from '../desk/AtmosphereSkyCard';
import HazardsFeedCard from '../desk/HazardsFeedCard';
import RegionalMarineCard from '../desk/RegionalMarineCard';
import { useMarine } from '../../hooks/useMarine';

/**
 * ForecastDesk — Asymmetric Forecast Desk workspace.
 * Combines Hero + Embedded Radar, Hourly Scrubber, 7/15-Day Outlook, and 4 compound instrument cards.
 */
export default function ForecastDesk({
  weather,
  hazardData,
  isHazardsError,
  refetchHazards,
  accuWeather,
  marineData: marineProp,
  skyState,
  nowMs,
  location,
  units,
  onOpenExplore,
}) {
  const { data: marineQuery, isLoading: isMarineLoading } = useMarine();
  const marineData = marineProp ?? marineQuery;

  const current = weather?.current;
  const hourly = weather?.hourly;
  const daily = weather?.daily;

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 pt-5 pb-12 flex flex-col gap-4">
      {/* Row 1: Hero + Embedded Live Radar/Hazard Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7">
          <ErrorBoundary name="Current conditions">
            <HeroHorizon
              current={current}
              daily={daily}
              hourly={hourly}
              location={location}
              units={units}
              hazardData={hazardData}
              accuWeather={accuWeather}
              skyState={skyState}
              timezone={weather?.timezone}
              updatedAt={weather?.meta?.cachedAt || current?.time}
            />
          </ErrorBoundary>
        </div>
        <div className="lg:col-span-5">
          <ErrorBoundary name="Proximity radar">
            <EmbeddedRadarPanel
              hazardData={hazardData}
              location={location}
              onOpenExplore={onOpenExplore}
            />
          </ErrorBoundary>
        </div>
      </div>

      {/* Row 2: Hourly Timeline Scrubber */}
      <ErrorBoundary name="Hourly timeline">
        <HourlyScrubber hourly={hourly} units={units} accuWeather={accuWeather} timezone={weather?.timezone} />
      </ErrorBoundary>

      {/* Row 3: 7-Day / 15-Day Outlook */}
      <ErrorBoundary name="Multi-day outlook">
        <DailyOutlook daily={daily} units={units} accuWeather={accuWeather} />
      </ErrorBoundary>

      {/* Row 4: Compound Instrument Cards (Air/Comfort/Health + Atmosphere/Sky) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ErrorBoundary name="Air quality and health">
          <ComfortHealthCard
            current={current}
            hourly={hourly}
            airQuality={weather?.airQuality}
            units={units}
            accuWeather={accuWeather}
          />
        </ErrorBoundary>
        <ErrorBoundary name="Atmosphere and sky">
          <AtmosphereSkyCard
            current={current}
            daily={daily}
            units={units}
            marineData={marineData}
            timezone={weather?.timezone}
            skyState={skyState}
            nowMs={nowMs}
          />
        </ErrorBoundary>
      </div>

      {/* Row 5: Safety & Hazard Intelligence */}
      <ErrorBoundary name="Safety and hazards">
        <HazardsFeedCard
          hazardData={hazardData}
          accuWeather={accuWeather}
          isError={isHazardsError}
          refetch={refetchHazards}
        />
      </ErrorBoundary>

      {/* Row 6: Regional Weather Station & Ocean/Tide */}
      <ErrorBoundary name="Regional and marine">
        <RegionalMarineCard marineData={marineData} isMarineLoading={isMarineLoading} units={units} />
      </ErrorBoundary>
    </div>
  );
}
