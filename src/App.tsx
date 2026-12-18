import { useCallback, useEffect, useMemo, useState } from 'react';
import { Menu, MapPin } from 'lucide-react';
import type { ThemeMode, WallpaperId } from './types/zima';
import type { WeatherLocation, WeatherPayload } from './types/weather';
import { WALLPAPERS } from './data/seedData';
import {
  DEFAULT_LOCATIONS,
  describeWeatherCode,
} from './utils/weatherHelpers';
import {
  HaSidebar,
  type HaNavSection,
  type HaServerStatus,
} from './components/HaSidebar';
import { WeatherOverviewView } from './components/WeatherOverviewView';
import { AirQualityView } from './components/AirQualityView';
import { LocationsView } from './components/LocationsView';
import { ZimaHostingView } from './components/ZimaHostingView';

const STORAGE_KEY = 'homeai_weather_zimaos_v2';

interface AppPersistedState {
  locations: WeatherLocation[];
  activeLocationId: string;
  theme: ThemeMode;
  wallpaper: WallpaperId;
}

function loadState(): AppPersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        locations: DEFAULT_LOCATIONS,
        activeLocationId: DEFAULT_LOCATIONS[0].id,
        theme: 'dark',
        wallpaper: 'alpine',
      };
    }
    const parsed = JSON.parse(raw) as Partial<AppPersistedState>;
    const locations =
      Array.isArray(parsed.locations) && parsed.locations.length > 0
        ? parsed.locations
        : DEFAULT_LOCATIONS;
    const activeLocationId = locations.some(
      (l) => l.id === parsed.activeLocationId
    )
      ? (parsed.activeLocationId as string)
      : locations[0].id;
    return {
      locations,
      activeLocationId,
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      wallpaper: parsed.wallpaper ?? 'alpine',
    };
  } catch {
    return {
      locations: DEFAULT_LOCATIONS,
      activeLocationId: DEFAULT_LOCATIONS[0].id,
      theme: 'dark',
      wallpaper: 'alpine',
    };
  }
}

const SECTION_TITLES: Record<HaNavSection, string> = {
  weather: 'Wetter',
  air: 'Luft & Umwelt',
  locations: 'Orte',
  hosting: 'ZimaOS Hosting',
};

const DEFAULT_SERVER_STATUS: HaServerStatus = {
  mode: 'standalone',
  configured: false,
  connected: false,
  hostLabel: 'Open-Meteo Live',
  runtime: 'ZimaOS Docker Ready',
};

export default function App() {
  const [state, setState] = useState<AppPersistedState>(() => loadState());
  const [activeSection, setActiveSection] = useState<HaNavSection>('weather');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [serverStatus, setServerStatus] = useState<HaServerStatus>(
    DEFAULT_SERVER_STATUS
  );
  const [checkingStatus, setCheckingStatus] = useState(false);

  const [weatherById, setWeatherById] = useState<Record<string, WeatherPayload>>(
    {}
  );
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const activeLocation = useMemo(
    () =>
      state.locations.find((l) => l.id === state.activeLocationId) ??
      state.locations[0],
    [state.locations, state.activeLocationId]
  );

  const activeWeather = weatherById[activeLocation.id] ?? null;

  const fetchServerStatus = useCallback(async () => {
    setCheckingStatus(true);
    try {
      const res = await fetch('/api/ha/status');
      if (res.ok) {
        const data = (await res.json()) as HaServerStatus;
        setServerStatus(data);
      }
    } catch {
      setServerStatus(DEFAULT_SERVER_STATUS);
    } finally {
      setCheckingStatus(false);
    }
  }, []);

  const fetchWeatherForLocation = useCallback(
    async (loc: WeatherLocation, isActive: boolean) => {
      if (isActive) {
        setLoadingWeather(true);
        setWeatherError(null);
      }
      try {
        const res = await fetch(
          `/api/weather?lat=${encodeURIComponent(loc.latitude)}&lon=${encodeURIComponent(loc.longitude)}`
        );
        if (!res.ok) {
          throw new Error('Wetterdienst aktuell nicht erreichbar.');
        }
        const data = (await res.json()) as WeatherPayload;
        setWeatherById((prev) => ({ ...prev, [loc.id]: data }));
      } catch (err) {
        if (isActive) {
          setWeatherError(
            err instanceof Error
              ? err.message
              : 'Wetterdaten konnten nicht abgerufen werden.'
          );
        }
      } finally {
        if (isActive) {
          setLoadingWeather(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    fetchServerStatus();
  }, [fetchServerStatus]);

  useEffect(() => {
    state.locations.forEach((loc) => {
      fetchWeatherForLocation(loc, loc.id === activeLocation.id);
    });
  }, [state.locations, activeLocation.id, fetchWeatherForLocation]);

  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  const activeWallpaper = useMemo(
    () => WALLPAPERS.find((w) => w.id === state.wallpaper) ?? WALLPAPERS[0],
    [state.wallpaper]
  );

  const handleAddLocation = (loc: WeatherLocation) => {
    setState((prev) => {
      if (prev.locations.some((l) => l.id === loc.id)) return prev;
      return { ...prev, locations: [...prev.locations, loc] };
    });
  };

  const handleRemoveLocation = (locationId: string) => {
    setState((prev) => {
      if (prev.locations.length <= 1) return prev;
      const next = prev.locations.filter((l) => l.id !== locationId);
      const nextActive =
        prev.activeLocationId === locationId
          ? next[0].id
          : prev.activeLocationId;
      return { ...prev, locations: next, activeLocationId: nextActive };
    });
  };

  const handleResetLocations = () => {
    setState((prev) => ({
      ...prev,
      locations: DEFAULT_LOCATIONS,
      activeLocationId: DEFAULT_LOCATIONS[0].id,
      theme: 'dark',
      wallpaper: 'alpine',
    }));
    setActiveSection('weather');
  };

  const currentCondition = activeWeather
    ? describeWeatherCode(activeWeather.current.weatherCode).label
    : 'Lade Wetter...';

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Wallpaper Canvas */}
      <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
        {activeWallpaper.imageUrl ? (
          <img
            src={activeWallpaper.imageUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-slate-200 via-slate-100 to-slate-200 dark:from-slate-900 dark:via-slate-950 dark:to-slate-950" />
        )}
        <div
          className={`absolute inset-0 transition-colors duration-300 ${
            state.theme === 'dark'
              ? 'bg-gradient-to-b from-slate-950/64 via-slate-950/60 to-slate-950/78'
              : 'bg-gradient-to-b from-white/55 via-slate-50/55 to-slate-100/75'
          }`}
        />
      </div>

      {/* Main Layout */}
      <div className="relative z-10 flex min-h-screen">
        <HaSidebar
          activeSection={activeSection}
          onSelect={setActiveSection}
          serverStatus={serverStatus}
          activeCityName={activeLocation.name}
          currentTemp={activeWeather?.current.temperature ?? null}
          currentCondition={currentCondition}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
        />

        <div className="flex-1 min-w-0 flex flex-col">
          <header className="sticky top-0 z-30 h-16 px-4 sm:px-7 flex items-center justify-between gap-4 bg-white/75 dark:bg-slate-950/65 backdrop-blur-xl border-b border-slate-200/80 dark:border-white/10">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Navigationsmenü öffnen"
                className="lg:hidden p-2 -ml-1 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2 min-w-0 text-sm">
                <span className="hidden sm:inline text-slate-500 dark:text-slate-400 truncate">
                  HOMEAI
                </span>
                <span
                  className="hidden sm:inline text-slate-400 dark:text-slate-600"
                  aria-hidden="true"
                >
                  /
                </span>
                <h1 className="text-base font-semibold text-slate-900 dark:text-white whitespace-nowrap truncate">
                  {SECTION_TITLES[activeSection]}
                </h1>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveSection('locations')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 transition-colors whitespace-nowrap shrink-0"
            >
              <MapPin className="w-3.5 h-3.5 text-sky-500" aria-hidden="true" />
              {activeLocation.name}
            </button>
          </header>

          <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-7 py-6">
            {activeSection === 'weather' && (
              <WeatherOverviewView
                location={activeLocation}
                weather={activeWeather}
                loading={loadingWeather}
                error={weatherError}
                onRefresh={() => fetchWeatherForLocation(activeLocation, true)}
                onOpenLocations={() => setActiveSection('locations')}
                onOpenAir={() => setActiveSection('air')}
              />
            )}
            {activeSection === 'air' && (
              <AirQualityView
                location={activeLocation}
                weather={activeWeather}
                serverStatus={serverStatus}
                onRefresh={() => fetchWeatherForLocation(activeLocation, true)}
              />
            )}
            {activeSection === 'locations' && (
              <LocationsView
                locations={state.locations}
                activeLocationId={activeLocation.id}
                weatherById={weatherById}
                onSelectLocation={(id) => {
                  setState((prev) => ({ ...prev, activeLocationId: id }));
                  setActiveSection('weather');
                }}
                onAddLocation={handleAddLocation}
                onRemoveLocation={handleRemoveLocation}
              />
            )}
            {activeSection === 'hosting' && (
              <ZimaHostingView
                serverStatus={serverStatus}
                checkingStatus={checkingStatus}
                onRefreshStatus={fetchServerStatus}
                theme={state.theme}
                wallpaper={state.wallpaper}
                onChangeTheme={(theme) => setState((prev) => ({ ...prev, theme }))}
                onChangeWallpaper={(wallpaper) =>
                  setState((prev) => ({ ...prev, wallpaper }))
                }
                onResetLocations={handleResetLocations}
              />
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
