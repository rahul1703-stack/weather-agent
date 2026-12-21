import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { useQueryClient } from '@tanstack/react-query';
import { LuTriangleAlert } from 'react-icons/lu';
import { APP_NAME, APP_TAGLINE } from './config';
import { useWeather } from './hooks/useWeather';
import { useHazards } from './hooks/useHazards';
import { useAccuWeather } from './hooks/useAccuWeather';
import { useMarine } from './hooks/useMarine';
import { useGeolocation } from './hooks/useGeolocation';
import { usePullToRefresh } from './hooks/usePullToRefresh';
import { useWeatherChangeBriefs } from './hooks/useWeatherChangeBriefs';
import { getHourlyStartIndex } from './utils/formatters';
import { getWeatherInfo, mapToSkyCondition } from './utils/weatherCodes';
import { getAtmosphereCue } from './utils/weatherChangeRules';
import { clockTime, computeSkyState, toWallClockHHmm } from './utils/skyMotion';
import { requestFreshFetch, reverseGeocode } from './lib/api';
import useAppStore from './stores/appStore';

import HorizonBackdrop from './components/layout/HorizonBackdrop';
import LiquidGlass from './components/ui/LiquidGlass';
import TopNav from './components/layout/TopNav';
const LocationsDrawer = lazy(() => import('./components/layout/LocationsDrawer'));
import ForecastDesk from './components/views/ForecastDesk';
import ErrorBoundary from './components/common/ErrorBoundary';
import { DashboardSkeleton } from './components/ui/SkeletonLoader';
import PullToRefreshIndicator from './components/ui/PullToRefreshIndicator';
import WeatherChangeBriefStack from './components/ui/WeatherChangeBriefStack';
import BottomNavBar from './components/ui/BottomNavBar';

const MapView = lazy(() => import('./components/views/MapView'));
const SettingsView = lazy(() => import('./components/views/SettingsView'));

function App() {
  const location = useAppStore((s) => s.location);
  const setLocation = useAppStore((s) => s.setLocation);
  const units = useAppStore((s) => s.units);
  const theme = useAppStore((s) => s.theme);
  const activeView = useAppStore((s) => s.activeView);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const isLocationsOpen = useAppStore((s) => s.isLocationsOpen);
  const setLocationsOpen = useAppStore((s) => s.setLocationsOpen);
  const setSelectedHourOffset = useAppStore((s) => s.setSelectedHourOffset);
  const selectedHourOffset = useAppStore((s) => s.selectedHourOffset);
  const skyTimeMinutes = useAppStore((s) => s.skyTimeMinutes);
  const setSkyTimeMinutes = useAppStore((s) => s.setSkyTimeMinutes);
  const queryClient = useQueryClient();

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const { position } = useGeolocation();
  const hasInitializedGeo = useRef(false);

  useEffect(() => {
    async function resolveInitial() {
      if (position && !hasInitializedGeo.current) {
        hasInitializedGeo.current = true;
        try {
          const res = await reverseGeocode(position.latitude, position.longitude);
          if (res?.name && res.name !== 'Current Location') {
            setLocation(res);
          }
        } catch (err) {
          console.error('Failed to resolve initial address:', err);
        }
      }
    }
    resolveInitial();
  }, [position, setLocation]);

  const { data: weather, isLoading, error: weatherError, refetch: refetchWeather } = useWeather();
  const { data: hazardData, isError: isHazardsError, refetch: refetchHazards } = useHazards();
  const { data: accuWeather } = useAccuWeather();
  const { data: marineData } = useMarine();

  const skyState = useMemo(() => {
    const isInteractive = skyTimeMinutes != null;
    const sunrise = weather?.daily?.sunrise?.[0];
    const sunset = weather?.daily?.sunset?.[0];
    const moonrise = marineData?.moon?.moonrise;
    const moonset = marineData?.moon?.moonset;
    return computeSkyState({
      sunrise: isInteractive ? toWallClockHHmm(sunrise, weather?.timezone) : sunrise,
      sunset: isInteractive ? toWallClockHHmm(sunset, weather?.timezone) : sunset,
      moonrise: isInteractive ? toWallClockHHmm(moonrise, weather?.timezone) : moonrise,
      moonset: isInteractive ? toWallClockHHmm(moonset, weather?.timezone) : moonset,
      now: isInteractive ? clockTime(skyTimeMinutes) : new Date(nowMs),
      timeZone: weather?.timezone,
    });
  }, [
    skyTimeMinutes,
    weather?.daily?.sunrise,
    weather?.daily?.sunset,
    weather?.timezone,
    marineData?.moon?.moonrise,
    marineData?.moon?.moonset,
    nowMs,
  ]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.style.colorScheme = theme;
    root.setAttribute('data-sky-phase', skyState.phase);
    root.style.setProperty('--sky-dawn', skyState.dawn.toFixed(3));
    root.style.setProperty('--sky-dusk', skyState.dusk.toFixed(3));
    root.style.setProperty('--sky-night', skyState.night.toFixed(3));
    root.style.setProperty('--sky-sun-progress', skyState.sun.progress.toFixed(3));
  }, [theme, skyState]);

  const [refreshGeneration, setRefreshGeneration] = useState(0);

  const handleRefreshCurrent = useCallback(async () => {
    setSelectedHourOffset(null);
    setSkyTimeMinutes(null);
    requestFreshFetch(3000);
    await Promise.all([
      refetchWeather(),
      refetchHazards(),
      queryClient.invalidateQueries({ queryKey: ['accuweather'] }),
      queryClient.invalidateQueries({ queryKey: ['indian-weather'] }),
      queryClient.invalidateQueries({ queryKey: ['marine'] }),
    ]);
    setRefreshGeneration((g) => g + 1);
  }, [setSelectedHourOffset, setSkyTimeMinutes, refetchWeather, refetchHazards, queryClient]);

  const handleOpenDrawer = useCallback(() => setLocationsOpen(true), [setLocationsOpen]);
  const handleCloseDrawer = useCallback(() => setLocationsOpen(false), [setLocationsOpen]);
  const handleOpenExplore = useCallback(() => setActiveView('explore'), [setActiveView]);

  const { pullDistance, status: refreshStatus, progress: refreshProgress, triggerRefresh } = usePullToRefresh(
    handleRefreshCurrent,
    { disabled: isLocationsOpen || isLoading }
  );

  const weatherInfo = useMemo(() => {
    const isDay = weather?.current?.is_day ?? true;
    if (!weather?.current) return { ambientKey: 'clear', isDay };
    return getWeatherInfo(weather.current.weather_code, isDay);
  }, [weather]);

  const skyCondition = useMemo(() => {
    const hourly = weather?.hourly;
    const aq = weather?.airQuality?.current || weather?.airQuality;
    const startIdx = getHourlyStartIndex(hourly);
    let activeCode = weather?.current?.weather_code ?? 0;
    let activeCloud = weather?.current?.cloud_cover ?? null;
    let activePrecip = weather?.current?.precipitation ?? 0;
    let activeWind = weather?.current?.wind_speed_10m ?? 0;
    let activeVis = hourly?.visibility?.[startIdx] ?? hourly?.visibility?.[0] ?? null;

    if (selectedHourOffset != null && selectedHourOffset > 0 && hourly?.time?.length) {
      const idx = Math.min(hourly.time.length - 1, startIdx + selectedHourOffset);
      activeCode = hourly.weather_code?.[idx] ?? activeCode;
      activeCloud = hourly.cloud_cover?.[idx] ?? activeCloud;
      activePrecip = hourly.precipitation?.[idx] ?? activePrecip;
      activeWind = hourly.wind_speed_10m?.[idx] ?? activeWind;
      activeVis = hourly.visibility?.[idx] ?? activeVis;
    }

    return mapToSkyCondition({
      weatherCode: activeCode,
      cloudCover: activeCloud,
      precip: activePrecip,
      windSpeed: activeWind,
      visibilityM: activeVis,
      usAqi: aq?.us_aqi ?? null,
      units,
    });
  }, [weather, selectedHourOffset, units]);

  const atmosphereCue = useMemo(
    () =>
      getAtmosphereCue({
        ambientKey: weatherInfo.ambientKey,
        isDay: weatherInfo.isDay,
        windSpeed: weather?.current?.wind_speed_10m,
        units,
      }),
    [weatherInfo.ambientKey, weatherInfo.isDay, weather?.current?.wind_speed_10m, units]
  );

  const { briefs, dismissBrief, dismissTopBrief, setPaused: setBriefsPaused } = useWeatherChangeBriefs({
    location,
    weather,
    hazardData,
    isWeatherLoading: isLoading,
    isHazardsError,
    units,
    refreshGeneration,
  });

  const handleBriefAction = useCallback(
    (brief) => {
      if (!brief) return;
      if (brief.actionType === 'scrub-hour') {
        setActiveView('dashboard');
        setSelectedHourOffset(brief.actionPayload ?? 1);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (brief.actionType === 'focus-section') {
        setActiveView('dashboard');
        window.requestAnimationFrame(() => {
          document.getElementById('hazards-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
      dismissBrief(brief.id);
    },
    [setActiveView, setSelectedHourOffset, dismissBrief]
  );

  const handleLocateGPS = useCallback(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try {
        const res = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
        if (res?.name) setLocation(res);
      } catch (err) {
        console.error(err);
      }
    });
  }, [setLocation]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col relative overflow-x-hidden">
        <HorizonBackdrop
          isDay={skyTimeMinutes != null ? skyState.sun.up : weatherInfo.isDay}
          ambientKey={weatherInfo.ambientKey}
          skyState={skyState}
          skyCondition={skyCondition}
          sunrise={weather?.daily?.sunrise?.[0]}
          sunset={weather?.daily?.sunset?.[0]}
          moonrise={marineData?.moon?.moonrise}
          moonset={marineData?.moon?.moonset}
          moonPhase={marineData?.moon?.phase ?? 0.25}
          timezone={weather?.timezone}
          skyTimeMinutes={skyTimeMinutes}
          nowMs={nowMs}
        />

        <TopNav
          onRefresh={triggerRefresh}
          onLocateGPS={handleLocateGPS}
          onOpenDrawer={handleOpenDrawer}
          isRefreshing={refreshStatus === 'refreshing'}
        />

          <div className="pt-16 relative z-10">
            <PullToRefreshIndicator
              pullDistance={pullDistance}
              status={refreshStatus}
              progress={refreshProgress}
              cue={atmosphereCue}
            />
          </div>

          <main
            className="flex-1 w-full pb-24 lg:pb-8 relative z-10"
            style={
              pullDistance > 0 || refreshStatus === 'dissolving'
                ? {
                  transform: `translateY(${Math.min(36, Math.round(pullDistance * 0.42))}px)`,
                  transition:
                    refreshStatus === 'refreshing' || refreshStatus === 'dissolving'
                      ? 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)'
                      : 'none',
                }
                : undefined
            }
          >
            {activeView === 'dashboard' && isLoading && !weather ? (
              <DashboardSkeleton />
            ) : activeView === 'dashboard' && weatherError && !weather ? (
              <div className="max-w-lg mx-auto mt-14 px-4">
                <LiquidGlass radius={28} bezel={26} strength={48} blur={0.8}>
                  <div className="desk-panel p-8 text-center flex flex-col items-center gap-3">
                    <LuTriangleAlert size={30} style={{ color: 'var(--accent-red)' }} aria-hidden="true" />
                    <h2 className="font-display text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Unable to load forecast
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {weatherError.message}
                    </p>
                    {accuWeather?.current?.temp != null && (
                      <p className="text-sm">
                        {location?.name} · {Math.round(accuWeather.current.temp)}°{accuWeather.current.unit === 'imperial' ? 'F' : 'C'}
                        {accuWeather.current.weatherText && ` · ${accuWeather.current.weatherText}`} · AccuWeather
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRefreshCurrent()}
                      className="topnav-btn mt-2"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: 'var(--accent-border)',
                        color: 'var(--accent)',
                      }}
                    >
                      Retry connection
                    </button>
                  </div>
                </LiquidGlass>
              </div>
            ) : activeView === 'settings' ? (
              <ErrorBoundary name="Settings">
                <Suspense fallback={<DashboardSkeleton />}>
                  <SettingsView />
                </Suspense>
              </ErrorBoundary>
            ) : activeView === 'explore' ? (
              <ErrorBoundary name="Weather map">
                <Suspense fallback={<DashboardSkeleton />}>
                  <MapView weather={weather} hazardData={hazardData} units={units} />
                </Suspense>
              </ErrorBoundary>
            ) : (
              <ErrorBoundary name="Forecast desk">
                <ForecastDesk
                  weather={weather}
                  hazardData={hazardData}
                  isHazardsError={isHazardsError}
                  refetchHazards={refetchHazards}
                  accuWeather={accuWeather}
                  marineData={marineData}
                  skyState={skyState}
                  nowMs={nowMs}
                  location={location}
                  units={units}
                  onOpenExplore={handleOpenExplore}
                />
              </ErrorBoundary>
            )}
          </main>

          <footer
            className="hidden lg:block border-t py-4 px-6 text-center text-xs tabular-nums relative z-10"
            style={{
              backgroundColor: 'var(--bg-header)',
              backdropFilter: 'var(--glass-blur-sm)',
              WebkitBackdropFilter: 'var(--glass-blur-sm)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-secondary)',
            }}
          >
            {APP_NAME} · {APP_TAGLINE}
            {weather?.meta?.cachedAt && (
              <span> · Synced {new Date(weather.meta.cachedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
            )}
          </footer>

          {isLocationsOpen && (
        <Suspense fallback={null}>
          <LocationsDrawer isOpen={isLocationsOpen} onClose={handleCloseDrawer} />
        </Suspense>
      )}

          <WeatherChangeBriefStack
            briefs={briefs}
            onDismiss={dismissBrief}
            onDismissTop={dismissTopBrief}
            onAction={handleBriefAction}
            onPauseChange={setBriefsPaused}
          />

          <div className="lg:hidden">
            <BottomNavBar
              activeView={activeView}
              setActiveView={setActiveView}
              onOpenDrawer={handleOpenDrawer}
              isLocationsOpen={isLocationsOpen}
            />
          </div>
        </div>
    </MotionConfig>
  );
}

export default App;
