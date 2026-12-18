import { useEffect, useState } from 'react';
import { RefreshCw, Server, Wind } from 'lucide-react';
import type {
  HaEnvironmentSensor,
  WeatherLocation,
  WeatherPayload,
} from '../types/weather';
import type { HaServerStatus } from './HaSidebar';
import { describeEuropeanAqi, formatHourLabel } from '../utils/weatherHelpers';

interface AirQualityViewProps {
  location: WeatherLocation;
  weather: WeatherPayload | null;
  serverStatus: HaServerStatus;
  onRefresh: () => void;
}

export function AirQualityView({
  location,
  weather,
  serverStatus,
  onRefresh,
}: AirQualityViewProps) {
  const [haSensors, setHaSensors] = useState<HaEnvironmentSensor[]>([]);
  const [loadingHa, setLoadingHa] = useState(false);

  useEffect(() => {
    if (!serverStatus.connected) {
      setHaSensors([]);
      return;
    }
    setLoadingHa(true);
    fetch('/api/ha/environment')
      .then((r) => (r.ok ? r.json() : { sensors: [] }))
      .then((data: { sensors?: HaEnvironmentSensor[] }) => {
        setHaSensors(data.sensors ?? []);
      })
      .catch(() => setHaSensors([]))
      .finally(() => setLoadingHa(false));
  }, [serverStatus.connected]);

  const aq = weather?.airQuality;
  const aqiInfo = describeEuropeanAqi(aq?.current.europeanAqi ?? null);

  const toneText: Record<typeof aqiInfo.tone, string> = {
    emerald: 'text-emerald-600 dark:text-emerald-400',
    sky: 'text-sky-600 dark:text-sky-400',
    amber: 'text-amber-600 dark:text-amber-400',
    rose: 'text-rose-600 dark:text-rose-400',
    slate: 'text-slate-500 dark:text-slate-400',
  };

  const metrics = [
    {
      label: 'Feinstaub PM2.5',
      value: aq?.current.pm25,
      unit: 'µg/m³',
      hint: 'WHO-Tagesrichtwert: ≤ 15 µg/m³',
    },
    {
      label: 'Feinstaub PM10',
      value: aq?.current.pm10,
      unit: 'µg/m³',
      hint: 'WHO-Tagesrichtwert: ≤ 45 µg/m³',
    },
    {
      label: 'Ozon (O₃)',
      value: aq?.current.ozone,
      unit: 'µg/m³',
      hint: 'Bodennahes Ozon in der Außenluft',
    },
    {
      label: 'Stickstoffdioxid (NO₂)',
      value: aq?.current.nitrogenDioxide,
      unit: 'µg/m³',
      hint: 'Verkehrs- und Verbrennungswert',
    },
    {
      label: 'Kohlenmonoxid (CO)',
      value: aq?.current.carbonMonoxide,
      unit: 'µg/m³',
      hint: 'Aktuelle Konzentration',
    },
  ];

  const hourlyAq = aq?.hourly ?? [];
  const maxPm = Math.max(15, ...hourlyAq.map((h) => h.pm25 ?? 0));

  return (
    <div className="space-y-6">
      {/* Main EU AQI Hero */}
      <section
        aria-label="Luftqualität"
        className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-white/8">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <Wind className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                EU-Luftqualitätsindex · {location.name}
              </p>
              <div className="flex flex-wrap items-baseline gap-2.5 mt-0.5">
                <span className="text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                  {aq?.current.europeanAqi !== null &&
                  aq?.current.europeanAqi !== undefined
                    ? Math.round(aq.current.europeanAqi)
                    : '–'}
                </span>
                <span className={`text-base font-semibold ${toneText[aqiInfo.tone]}`}>
                  {aqiInfo.label}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {aqiInfo.advice}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-white/15 transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Aktualisieren
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {metrics.map((m) => (
            <div
              key={m.label}
              className="rounded-xl bg-slate-50/80 dark:bg-white/5 border border-slate-200/70 dark:border-white/8 p-4 space-y-1"
            >
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {m.label}
              </p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                {m.value !== null && m.value !== undefined
                  ? m.value.toFixed(1)
                  : '–'}{' '}
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                  {m.unit}
                </span>
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {m.hint}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 24h PM2.5 Trend */}
      {hourlyAq.length > 0 && (
        <section
          aria-label="Feinstaub Verlauf"
          className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-6 space-y-4"
        >
          <div className="pb-3 border-b border-slate-200/80 dark:border-white/8">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Feinstaub PM2.5 – 24-Stunden-Verlauf
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              Angaben in µg/m³ · Quelle: Open-Meteo Air Quality API
            </p>
          </div>

          <div className="overflow-x-auto pb-2">
            <div className="flex items-end gap-2 min-w-[720px] h-40 pt-3">
              {hourlyAq.map((point, idx) => {
                const val = point.pm25 ?? 0;
                const heightPct = Math.max(8, Math.round((val / maxPm) * 85));
                const barColor =
                  val <= 15
                    ? 'bg-emerald-500/80'
                    : val <= 30
                      ? 'bg-amber-400/85'
                      : 'bg-rose-500/85';
                return (
                  <div
                    key={point.time}
                    className="flex-1 min-w-[40px] h-full flex flex-col items-center justify-end gap-1.5"
                  >
                    <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {val.toFixed(0)}
                    </span>
                    <div className="w-full flex-1 flex items-end justify-center">
                      <div
                        className={`w-4 rounded-t-md ${barColor}`}
                        style={{ height: `${heightPct}%` }}
                        title={`${formatHourLabel(point.time)} · PM2.5 ${val.toFixed(1)} µg/m³`}
                      />
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {idx === 0 ? 'Jetzt' : formatHourLabel(point.time).slice(0, 2) + 'h'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Optional Home Assistant Environment Sensors */}
      <section
        aria-label="Optionale Home Assistant Umwelt-Sensoren"
        className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-6 space-y-4"
      >
        <div className="flex items-center gap-3 pb-3 border-b border-slate-200/80 dark:border-white/8">
          <Server className="w-4 h-4 text-sky-500 shrink-0" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Eigene Umwelt-Sensoren (Home Assistant)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {serverStatus.connected
                ? `Verbunden mit ${serverStatus.hostLabel} (nur Temperatur, Luftfeuchte, Druck, Luftqualität)`
                : 'Optional: Wenn HA_URL und HA_TOKEN im ZimaOS-Container gesetzt sind, erscheinen hier deine eigenen Innen- & Außensensoren.'}
            </p>
          </div>
        </div>

        {loadingHa ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Lade Sensoren aus Home Assistant...
          </p>
        ) : haSensors.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {haSensors.map((sensor) => (
              <div
                key={sensor.entityId}
                className="rounded-xl bg-slate-50/80 dark:bg-white/5 border border-slate-200/70 dark:border-white/8 p-3.5"
              >
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {sensor.name}
                </p>
                <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                  {sensor.state} {sensor.unit}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {serverStatus.connected
              ? 'Keine passenden Umwelt-Sensoren in Home Assistant gefunden.'
              : 'Aktuell laufen alle Wetter- und Luftwerte direkt live über Open-Meteo (ohne Konfiguration nötig).'}
          </p>
        )}
      </section>
    </div>
  );
}
