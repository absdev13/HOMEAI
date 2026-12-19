import { useEffect, useState } from 'react';
import { CloudSun, Sparkles, X } from 'lucide-react';
import type { WeatherLocation, WeatherPayload } from '../types/weather';
import type { WallpaperId } from '../types/zima';
import { WALLPAPERS } from '../data/seedData';
import {
  describeEuropeanAqi,
  describeWeatherCode,
} from '../utils/weatherHelpers';
import {
  MARK58_ACCENTS,
  type Mark58UiLook,
  type SystemMetricsPayload,
} from '../types/mark58';
import { Mark58Backdrop } from './mark58/Mark58Backdrop';
import { ArcCoreCenter } from './mark58/ArcCoreCenter';
import { RingGauge } from './mark58/RingGauge';

export type WallpaperVariant = 'jarvis' | 'weather';

interface WallpaperModeViewProps {
  variant: WallpaperVariant;
  onChangeVariant: (variant: WallpaperVariant) => void;
  onExit: () => void;
  location: WeatherLocation;
  weather: WeatherPayload | null;
  wallpaper: WallpaperId;
  look: Mark58UiLook;
  isEmbeddedHost: boolean;
}

export function WallpaperModeView({
  variant,
  onChangeVariant,
  onExit,
  location,
  weather,
  wallpaper,
  look,
  isEmbeddedHost,
}: WallpaperModeViewProps) {
  const [now, setNow] = useState(() => new Date());
  const [metrics, setMetrics] = useState<SystemMetricsPayload | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch('/api/system/metrics');
        if (res.ok && active) {
          const data = (await res.json()) as SystemMetricsPayload;
          setMetrics(data);
        }
      } catch {
        // Keep previous sample
      }
    };
    void load();
    const id = window.setInterval(() => void load(), 5000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    if (isEmbeddedHost) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isEmbeddedHost, onExit]);

  const palette = MARK58_ACCENTS[look.accent];
  const activeWp = WALLPAPERS.find((w) => w.id === wallpaper) ?? WALLPAPERS[0];
  const timeStr = now.toLocaleTimeString('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const secStr = now.toLocaleTimeString('de-DE', { second: '2-digit' });
  const dateStr = now.toLocaleDateString('de-DE', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  });

  const temp = weather ? Math.round(weather.current.temperature) : null;
  const condition = weather
    ? describeWeatherCode(weather.current.weatherCode).label
    : 'Lädt…';
  const aqiVal = weather?.airQuality?.current?.europeanAqi ?? null;
  const aqiMeta = aqiVal !== null ? describeEuropeanAqi(aqiVal) : null;

  return (
    <div
      className="relative min-h-screen w-full overflow-hidden bg-slate-950 text-white select-none"
      data-testid="wallpaper-mode-root"
    >
      {/* Background layer */}
      {activeWp.imageUrl ? (
        <img
          src={activeWp.imageUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="fixed inset-0 w-full h-full object-cover"
        />
      ) : (
        <div className="fixed inset-0 bg-gradient-to-br from-slate-900 via-slate-950 to-slate-950" />
      )}
      <div
        className={`fixed inset-0 ${
          variant === 'jarvis'
            ? 'bg-slate-950/76'
            : 'bg-gradient-to-b from-slate-950/45 via-slate-950/40 to-slate-950/75'
        }`}
      />

      {variant === 'jarvis' && (
        <div className="fixed inset-0 pointer-events-none">
          <Mark58Backdrop look={look} />
        </div>
      )}

      {/* Main Wallpaper Composition */}
      <div className="relative z-10 min-h-screen flex flex-col justify-between p-8 sm:p-12">
        {/* Top Row: Clock & Date (right-aligned so classic Windows left-side desktop icons stay clear) */}
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="opacity-85">
            <p className="font-mono text-[11px] uppercase tracking-[0.26em] text-slate-300">
              HOMEAI · LIVE WALLPAPER
            </p>
            <p className="text-xs font-mono text-slate-400 mt-1">
              {location.name} · {condition}
            </p>
          </div>

          <div className="text-right">
            <div className="flex items-baseline justify-end gap-1.5 font-mono tabular-nums">
              <span className="text-5xl sm:text-7xl font-semibold tracking-tight text-white drop-shadow-lg">
                {timeStr}
              </span>
              <span
                className="text-xl sm:text-2xl font-medium opacity-80"
                style={{ color: palette.primary }}
              >
                {secStr}
              </span>
            </div>
            <p className="text-sm sm:text-base text-slate-300 capitalize mt-1">
              {dateStr}
            </p>
          </div>
        </div>

        {/* Centerpiece */}
        {variant === 'jarvis' ? (
          <div className="flex-1 flex flex-col items-center justify-center my-4">
            <ArcCoreCenter
              state="idle"
              look={look}
              cpuPercent={metrics?.cpuPercent ?? null}
              memoryPercent={metrics?.memoryPercent ?? null}
              onPrimaryAction={() => undefined}
            />
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-end justify-center my-6 text-right">
            <p className="text-7xl sm:text-9xl font-light font-mono tabular-nums tracking-tight drop-shadow-xl">
              {temp !== null ? `${temp}°` : '—°'}
            </p>
            <p className="text-xl sm:text-2xl font-medium text-slate-200 mt-2">
              {location.name} · {condition}
            </p>
            <p className="text-xs sm:text-sm font-mono text-slate-300 mt-2">
              Wind {weather ? Math.round(weather.current.windSpeed) : '—'} km/h · Feuchte{' '}
              {weather ? Math.round(weather.current.humidity) : '—'}% · EU-AQI{' '}
              {aqiVal !== null ? `${Math.round(aqiVal)} (${aqiMeta?.label ?? ''})` : '—'}
            </p>
          </div>
        )}

        {/* Bottom Telemetry Strip */}
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div
            className="rounded-2xl bg-slate-950/55 backdrop-blur-md border px-5 py-3.5 flex items-center gap-6"
            style={{ borderColor: palette.border }}
          >
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-slate-400">
                Wetter · {location.name}
              </p>
              <p className="text-2xl font-mono font-semibold tabular-nums mt-0.5">
                {temp !== null ? `${temp} °C` : '—'}
              </p>
            </div>
            <div className="h-9 w-px bg-white/10" aria-hidden="true" />
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-slate-400">
                Luftqualität
              </p>
              <p className="text-sm font-mono text-slate-200 mt-1">
                {aqiVal !== null ? `AQI ${Math.round(aqiVal)} · ${aqiMeta?.label ?? ''}` : '—'}
              </p>
            </div>
          </div>

          <div
            className="rounded-2xl bg-slate-950/55 backdrop-blur-md border px-5 py-3 flex items-center gap-5"
            style={{ borderColor: palette.border }}
          >
            <RingGauge
              label="CPU"
              percent={metrics?.cpuPercent ?? null}
              accentColor={palette.primary}
              size={52}
            />
            <RingGauge
              label="RAM"
              percent={metrics?.memoryPercent ?? null}
              accentColor="#818cf8"
              size={52}
            />
            <RingGauge
              label="DISK"
              percent={metrics?.diskPercent ?? null}
              accentColor="#34d399"
              size={52}
            />
          </div>
        </div>
      </div>

      {/* Subtle Preview Control Bar (hidden when embedded as real Windows wallpaper) */}
      {!isEmbeddedHost && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 rounded-full bg-slate-950/80 backdrop-blur-xl border border-white/15 px-2.5 py-1.5 shadow-2xl">
          <button
            type="button"
            onClick={() => onChangeVariant('jarvis')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-colors ${
              variant === 'jarvis'
                ? 'bg-sky-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            JARVIS HUD
          </button>
          <button
            type="button"
            onClick={() => onChangeVariant('weather')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-colors ${
              variant === 'weather'
                ? 'bg-sky-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <CloudSun className="w-3.5 h-3.5" aria-hidden="true" />
            Wetter
          </button>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium bg-white/10 text-slate-200 hover:bg-rose-600 hover:text-white transition-colors ml-1"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            Beenden
          </button>
        </div>
      )}
    </div>
  );
}
