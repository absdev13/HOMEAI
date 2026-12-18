import {
  Droplets,
  Gauge,
  RefreshCw,
  Sunrise,
  Sunset,
  Thermometer,
  Umbrella,
  Wind,
  AlertCircle,
} from 'lucide-react';
import type { WeatherLocation, WeatherPayload } from '../types/weather';
import {
  describeEuropeanAqi,
  describeUvIndex,
  describeWeatherCode,
  formatGermanWeekday,
  formatHourLabel,
  windDirectionLabel,
} from '../utils/weatherHelpers';
import { WeatherIcon } from './WeatherIcon';

interface WeatherOverviewViewProps {
  location: WeatherLocation;
  weather: WeatherPayload | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onOpenLocations: () => void;
  onOpenAir: () => void;
}

export function WeatherOverviewView({
  location,
  weather,
  loading,
  error,
  onRefresh,
  onOpenLocations,
  onOpenAir,
}: WeatherOverviewViewProps) {
  if (error && !weather) {
    return (
      <section className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-8 text-center space-y-4">
        <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" aria-hidden="true" />
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Wetterdaten konnten nicht geladen werden
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">{error}</p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-sky-600 text-white hover:bg-sky-500 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          Erneut versuchen
        </button>
      </section>
    );
  }

  if (!weather) {
    return (
      <div className="grid grid-cols-1 gap-5">
        <div className="h-52 rounded-2xl bg-white/60 dark:bg-slate-900/55 border border-slate-200/70 dark:border-white/10 animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((k) => (
            <div
              key={k}
              className="h-28 rounded-2xl bg-white/60 dark:bg-slate-900/55 border border-slate-200/70 dark:border-white/10 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  const { current, hourly, daily, airQuality } = weather;
  const condition = describeWeatherCode(current.weatherCode);
  const today = daily[0];
  const aqiInfo = describeEuropeanAqi(airQuality?.current.europeanAqi ?? null);
  const uvInfo = describeUvIndex(today?.uvIndexMax ?? 0);

  const hourlyTemps = hourly.map((h) => h.temperature);
  const minHourly = Math.min(...hourlyTemps);
  const maxHourly = Math.max(...hourlyTemps);
  const tempSpan = Math.max(2, maxHourly - minHourly);

  const weekMin = Math.min(...daily.map((d) => d.tempMin));
  const weekMax = Math.max(...daily.map((d) => d.tempMax));
  const weekSpan = Math.max(2, weekMax - weekMin);

  const updatedTime = new Date(weather.fetchedAt).toLocaleTimeString('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="space-y-6">
      {/* Hero Current Weather Card */}
      <section
        aria-label="Aktuelles Wetter"
        className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-6 sm:p-7"
      >
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="flex items-center gap-5 min-w-0">
            <div className="w-18 h-18 rounded-2xl bg-sky-500/10 dark:bg-white/6 border border-sky-500/15 dark:border-white/10 flex items-center justify-center shrink-0">
              <WeatherIcon
                code={current.weatherCode}
                isDay={current.isDay}
                className="w-11 h-11"
              />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-[family-name:var(--font-display)] text-5xl sm:text-6xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
                  {Math.round(current.temperature)}°
                </span>
                <span className="text-lg font-medium text-slate-700 dark:text-slate-200">
                  {condition.label}
                </span>
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
                {location.name}
                {location.region && location.region !== location.name
                  ? `, ${location.region}`
                  : ''}{' '}
                · Gefühlt {Math.round(current.apparentTemperature)}°C
                {today
                  ? ` · Max ${Math.round(today.tempMax)}° / Min ${Math.round(today.tempMin)}°`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenLocations}
              className="px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-white/15 transition-colors whitespace-nowrap"
            >
              Ort wechseln
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-sky-600 text-white hover:bg-sky-500 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Stand {updatedTime}
            </button>
          </div>
        </div>

        {/* Sunrise, Sunset & Air Quality Quick Line */}
        <div className="mt-6 pt-5 border-t border-slate-200/80 dark:border-white/8 flex flex-wrap items-center gap-x-8 gap-y-3 text-sm">
          {today?.sunrise && (
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300 tabular-nums">
              <Sunrise className="w-4 h-4 text-amber-400" aria-hidden="true" />
              <span>Sonnenaufgang</span>
              <strong className="font-mono font-semibold text-slate-900 dark:text-white">
                {formatHourLabel(today.sunrise)}
              </strong>
            </div>
          )}
          {today?.sunset && (
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300 tabular-nums">
              <Sunset className="w-4 h-4 text-orange-400" aria-hidden="true" />
              <span>Sonnenuntergang</span>
              <strong className="font-mono font-semibold text-slate-900 dark:text-white">
                {formatHourLabel(today.sunset)}
              </strong>
            </div>
          )}
          <button
            type="button"
            onClick={onOpenAir}
            className="flex items-center gap-2 text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 transition-colors tabular-nums"
          >
            <span>Luftqualität:</span>
            <strong className="font-semibold text-slate-900 dark:text-white">
              {aqiInfo.label}
              {airQuality?.current.europeanAqi !== null &&
              airQuality?.current.europeanAqi !== undefined
                ? ` (AQI ${Math.round(airQuality.current.europeanAqi)})`
                : ''}
            </strong>
          </button>
        </div>
      </section>

      {/* 4 Core Metric Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Droplets className="w-4 h-4 text-sky-500" aria-hidden="true" />
            Luftfeuchtigkeit
          </div>
          <p className="text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {Math.round(current.humidity)}%
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Bewölkung {Math.round(current.cloudCover)}%
          </p>
        </div>

        <div className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Wind className="w-4 h-4 text-teal-500" aria-hidden="true" />
            Wind & Böen
          </div>
          <p className="text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {Math.round(current.windSpeed)}{' '}
            <span className="text-sm font-normal text-slate-500 dark:text-slate-400">
              km/h
            </span>
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {windDirectionLabel(current.windDirection)} · Böen{' '}
            {Math.round(current.windGusts)} km/h
          </p>
        </div>

        <div className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Gauge className="w-4 h-4 text-indigo-400" aria-hidden="true" />
            Luftdruck
          </div>
          <p className="text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {Math.round(current.pressure)}{' '}
            <span className="text-sm font-normal text-slate-500 dark:text-slate-400">
              hPa
            </span>
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {current.pressure >= 1020
              ? 'Hochdruck · eher stabil'
              : current.pressure <= 1005
                ? 'Tiefdruck · wechselhaft'
                : 'Normaler Luftdruck'}
          </p>
        </div>

        <div className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Umbrella className="w-4 h-4 text-sky-400" aria-hidden="true" />
            Regen & UV
          </div>
          <p className="text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {today ? `${Math.round(today.precipitationProbabilityMax)}%` : '0%'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {current.precipitation.toFixed(1)} mm · UV {(today?.uvIndexMax ?? 0).toFixed(1)} ({uvInfo.label})
          </p>
        </div>
      </div>

      {/* 24h Hourly Forecast */}
      <section
        aria-label="24-Stunden-Vorhersage"
        className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-white/8">
          <div className="flex items-center gap-2">
            <Thermometer className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Nächste 24 Stunden
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Temperatur ({Math.round(minHourly)}° bis {Math.round(maxHourly)}°) & Regenrisiko
          </p>
        </div>

        <div className="overflow-x-auto pb-2">
          <div className="flex items-end gap-2 min-w-[780px] h-44 pt-4">
            {hourly.map((point, idx) => {
              const barPct = Math.round(((point.temperature - minHourly) / tempSpan) * 70) + 18;
              return (
                <div
                  key={point.time}
                  className="flex-1 min-w-[44px] h-full flex flex-col items-center justify-end gap-1.5"
                >
                  <span className="text-xs font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {Math.round(point.temperature)}°
                  </span>
                  <div className="w-full flex-1 flex items-end justify-center">
                    <div
                      className={`w-5 rounded-t-md transition-all ${
                        idx === 0
                          ? 'bg-amber-400'
                          : 'bg-sky-500/75 dark:bg-sky-400/75'
                      }`}
                      style={{ height: `${barPct}%` }}
                      title={`${formatHourLabel(point.time)} · ${point.temperature.toFixed(1)} °C · Regen ${point.precipitationProbability}%`}
                    />
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-sky-600 dark:text-sky-400">
                    {point.precipitationProbability > 0
                      ? `${point.precipitationProbability}%`
                      : '–'}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {idx === 0 ? 'Jetzt' : formatHourLabel(point.time).slice(0, 2) + 'h'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7-Day Forecast */}
      <section
        aria-label="7-Tage-Vorhersage"
        className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-6 space-y-3"
      >
        <div className="pb-3 border-b border-slate-200/80 dark:border-white/8">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            7-Tage-Vorhersage
          </h2>
        </div>

        <div className="divide-y divide-slate-200/60 dark:divide-white/8">
          {daily.map((day, idx) => {
            const leftPct = ((day.tempMin - weekMin) / weekSpan) * 100;
            const widthPct = Math.max(
              6,
              ((day.tempMax - day.tempMin) / weekSpan) * 100
            );
            const desc = describeWeatherCode(day.weatherCode);

            return (
              <div
                key={day.date}
                className="py-3 flex items-center justify-between gap-4"
              >
                <div className="w-28 shrink-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {formatGermanWeekday(day.date, idx)}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {desc.label}
                  </p>
                </div>

                <div className="flex items-center gap-2 w-20 shrink-0">
                  <WeatherIcon code={day.weatherCode} className="w-5 h-5 shrink-0" />
                  <span className="text-xs font-mono tabular-nums text-sky-600 dark:text-sky-400">
                    {Math.round(day.precipitationProbabilityMax)}%
                  </span>
                </div>

                <div className="hidden sm:flex items-center gap-3 flex-1 max-w-xs">
                  <span className="w-9 text-right text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {Math.round(day.tempMin)}°
                  </span>
                  <div className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-white/10 relative overflow-hidden">
                    <div
                      className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-sky-400 via-amber-400 to-orange-400"
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    />
                  </div>
                  <span className="w-9 text-xs font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {Math.round(day.tempMax)}°
                  </span>
                </div>

                <div className="sm:hidden text-xs font-mono tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                  {Math.round(day.tempMin)}° / <strong>{Math.round(day.tempMax)}°</strong>
                </div>

                <div className="hidden md:block w-24 text-right text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                  {Math.round(day.windSpeedMax)} km/h
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
