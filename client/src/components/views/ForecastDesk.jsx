import ErrorBoundary from '../common/ErrorBoundary';
import HeroHorizon from '../desk/HeroHorizon';
import HourlyScrubber from '../desk/HourlyScrubber';
import DailyOutlook from '../desk/DailyOutlook';
import ComfortHealthCard from '../desk/ComfortHealthCard';
import AtmosphereSkyCard from '../desk/AtmosphereSkyCard';
import RegionalMarineCard from '../desk/RegionalMarineCard';
import { useMarine } from '../../hooks/useMarine';

export default function ForecastDesk({
  weather,
  hazardData,
  isHazardsError,
  accuWeather,
  marineData: marineProp,
  skyState,
  nowMs,
  location,
  units,
}) {
  const { data: marineQuery, isLoading: isMarineLoading } = useMarine();
  const marineData = marineProp ?? marineQuery;

  const current = weather?.current;
  const hourly = weather?.hourly;
  const daily = weather?.daily;

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 pt-5 pb-12 flex flex-col gap-4">
      <ErrorBoundary name="Current conditions">
        <HeroHorizon
          current={current}
          daily={daily}
          hourly={hourly}
          location={location}
          units={units}
          hazardData={hazardData}
          isHazardsError={isHazardsError}
          accuWeather={accuWeather}
          skyState={skyState}
          timezone={weather?.timezone}
          updatedAt={weather?.meta?.cachedAt || current?.time}
        />
      </ErrorBoundary>

      <ErrorBoundary name="Hourly timeline">
        <HourlyScrubber hourly={hourly} units={units} accuWeather={accuWeather} timezone={weather?.timezone} />
      </ErrorBoundary>

      <ErrorBoundary name="Multi-day outlook">
        <DailyOutlook daily={daily} units={units} accuWeather={accuWeather} />
      </ErrorBoundary>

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

      <ErrorBoundary name="Regional and marine">
        <RegionalMarineCard marineData={marineData} isMarineLoading={isMarineLoading} units={units} />
      </ErrorBoundary>
    </div>
  );
}
