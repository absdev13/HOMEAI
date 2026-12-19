import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Sun,
  Moon,
  Volume2,
  Play,
  Square,
  Palette,
  MapPin,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import type { ThemeMode, WallpaperId } from '../types/zima';
import type { WeatherLocation } from '../types/weather';
import type { HaServerStatus } from './HaSidebar';
import { WALLPAPERS } from '../data/seedData';
import { EDGE_TTS_VOICES } from '../utils/edgeTts';
import {
  MARK58_ACCENTS,
  type Mark58AccentId,
  type Mark58BackgroundMode,
  type Mark58CenterMode,
  type Mark58MotionMode,
  type Mark58UiLook,
} from '../types/mark58';
import type { Mark58TtsSettings } from './mark58/Mark58Drawers';

interface SettingsViewProps {
  theme: ThemeMode;
  wallpaper: WallpaperId;
  onChangeTheme: (theme: ThemeMode) => void;
  onChangeWallpaper: (wallpaper: WallpaperId) => void;
  look: Mark58UiLook;
  onChangeLook: (patch: Partial<Mark58UiLook>) => void;
  ttsSettings: Mark58TtsSettings;
  onChangeTtsSettings: (patch: Partial<Mark58TtsSettings>) => void;
  locations: WeatherLocation[];
  activeLocationId: string;
  onSelectLocation: (id: string) => void;
  serverStatus: HaServerStatus;
  checkingStatus: boolean;
  onRefreshStatus: () => void;
  onClearJarvisHistory: () => void;
  onClearMemories: () => void;
  onClearReminders: () => void;
  onResetAll: () => void;
}

interface JarvisStatusPayload {
  available: boolean;
  model?: string;
  edition?: string;
  voiceMode?: string;
}

export function SettingsView({
  theme,
  wallpaper,
  onChangeTheme,
  onChangeWallpaper,
  look,
  onChangeLook,
  ttsSettings,
  onChangeTtsSettings,
  locations,
  activeLocationId,
  onSelectLocation,
  serverStatus,
  checkingStatus,
  onRefreshStatus,
  onClearJarvisHistory,
  onClearMemories,
  onClearReminders,
  onResetAll,
}: SettingsViewProps) {
  const [jarvisStatus, setJarvisStatus] = useState<JarvisStatusPayload | null>(
    null
  );
  const [testingVoiceId, setTestingVoiceId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const palette = MARK58_ACCENTS[look.accent];

  const loadJarvisStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/jarvis/status');
      if (res.ok) {
        const data = (await res.json()) as JarvisStatusPayload;
        setJarvisStatus(data);
      }
    } catch {
      setJarvisStatus(null);
    }
  }, []);

  useEffect(() => {
    void loadJarvisStatus();
  }, [loadJarvisStatus]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
    };
  }, []);

  const flash = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const stopTestAudio = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setTestingVoiceId(null);
  };

  const handleTestVoice = async (voiceId: string) => {
    if (testingVoiceId === voiceId) {
      stopTestAudio();
      return;
    }
    stopTestAudio();
    const controller = new AbortController();
    abortRef.current = controller;
    setTestingVoiceId(voiceId);

    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: 'Hallo, das ist deine ausgewählte Edge TTS Stimme in HOMEAI.',
          voice: voiceId,
          ratePercent: ttsSettings.ratePercent,
          pitchHz: -2,
        }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error('Audio konnte nicht geladen werden.');
      const blob = await res.blob();
      if (controller.signal.aborted) return;

      const url = URL.createObjectURL(blob);
      audioUrlRef.current = url;
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => stopTestAudio();
      audio.onerror = () => stopTestAudio();
      await audio.play();
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        stopTestAudio();
        flash('Edge TTS konnte gerade nicht abgespielt werden.');
      }
    }
  };

  const handleRefreshAllStatus = () => {
    onRefreshStatus();
    void loadJarvisStatus();
    flash('Verbindungsstatus aktualisiert.');
  };

  return (
    <div className="space-y-5 pb-8">
      {feedback && (
        <div
          role="status"
          className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-2.5 flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-200"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      {/* 1. Design & Hintergrund */}
      <section className="rounded-2xl bg-white/80 dark:bg-slate-900/65 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Design & Hintergrund
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Wähle Hell-/Dunkelmodus und das Hintergrundbild für das gesamte Dashboard.
            </p>
          </div>

          <div className="inline-flex rounded-xl p-1 bg-slate-100 dark:bg-white/8 border border-slate-200/80 dark:border-white/10">
            <button
              type="button"
              data-jarvis-target="theme-dark"
              onClick={() => onChangeTheme('dark')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                theme === 'dark'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              Dunkel
            </button>
            <button
              type="button"
              data-jarvis-target="theme-light"
              onClick={() => onChangeTheme('light')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                theme === 'light'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
              Hell
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {WALLPAPERS.map((wp) => {
            const active = wallpaper === wp.id;
            return (
              <button
                key={wp.id}
                type="button"
                onClick={() => onChangeWallpaper(wp.id)}
                className={`group relative rounded-xl overflow-hidden border text-left transition-all ${
                  active
                    ? 'border-sky-500 ring-2 ring-sky-500/40'
                    : 'border-slate-200 dark:border-white/10 hover:border-sky-400/60'
                }`}
              >
                <div className="h-20 w-full bg-slate-200 dark:bg-slate-800 relative">
                  {wp.imageUrl ? (
                    <img
                      src={wp.imageUrl}
                      alt={wp.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-slate-700 via-slate-800 to-slate-950" />
                  )}
                </div>
                <div className="p-2.5 bg-white/90 dark:bg-slate-950/85">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {wp.name}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {wp.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. JARVIS Stimme (Edge TTS) */}
      <section className="rounded-2xl bg-white/80 dark:bg-slate-900/65 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Volume2 className="w-5 h-5 text-sky-500 mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                JARVIS Stimme (Edge TTS)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Natürliche deutsche Neural-Stimmen ohne API-Key.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={ttsSettings.enabled}
                onChange={(e) =>
                  onChangeTtsSettings({ enabled: e.target.checked })
                }
                className="accent-sky-500"
              />
              <span>Automatisch vorlesen</span>
            </label>

            <div className="flex items-center gap-2 text-xs font-mono text-slate-600 dark:text-slate-300">
              <span>Tempo</span>
              <input
                type="range"
                min={-20}
                max={25}
                step={5}
                value={ttsSettings.ratePercent}
                onChange={(e) =>
                  onChangeTtsSettings({ ratePercent: Number(e.target.value) })
                }
                aria-label="Sprechtempo"
                className="w-24 accent-sky-500"
              />
              <span className="w-10 text-right tabular-nums">
                {ttsSettings.ratePercent >= 0
                  ? `+${ttsSettings.ratePercent}%`
                  : `${ttsSettings.ratePercent}%`}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {EDGE_TTS_VOICES.map((voice) => {
            const active = ttsSettings.voice === voice.id;
            const playing = testingVoiceId === voice.id;
            return (
              <div
                key={voice.id}
                className={`rounded-xl border p-3 flex items-center justify-between gap-2 transition-colors ${
                  active
                    ? 'bg-sky-500/10 border-sky-500'
                    : 'bg-slate-50/80 dark:bg-white/5 border-slate-200 dark:border-white/10'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onChangeTtsSettings({ voice: voice.id })}
                  className="text-left min-w-0 flex-1"
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>{voice.label}</span>
                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      {voice.gender}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate mt-0.5">
                    {voice.style}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeTtsSettings({ voice: voice.id });
                    void handleTestVoice(voice.id);
                  }}
                  aria-label={playing ? `${voice.label} stoppen` : `${voice.label} testen`}
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-sky-600 text-white hover:bg-sky-500 transition-colors"
                >
                  {playing ? (
                    <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Mark-LVIII HUD-Stil */}
      <section className="rounded-2xl bg-white/80 dark:bg-slate-900/65 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <Palette className="w-5 h-5 text-sky-500 mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Mark-LVIII HUD-Stil
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Passe Centerpiece, Akzentfarbe, Hintergrundmuster und Effekte der JARVIS-Ansicht an.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 text-xs">
          <div className="space-y-2">
            <p className="font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Centerpiece
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'arc_core', label: 'Arc Core' },
                  { id: 'reactor', label: 'Reactor' },
                  { id: 'orb', label: 'Orb' },
                ] as Array<{ id: Mark58CenterMode; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeLook({ center: item.id })}
                  className={`px-3 py-1.5 rounded-lg font-medium border transition-colors ${
                    look.center === item.id
                      ? 'text-slate-950 border-transparent'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10'
                  }`}
                  style={
                    look.center === item.id
                      ? { backgroundColor: palette.primary }
                      : undefined
                  }
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Farb-Preset
            </p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(MARK58_ACCENTS) as Mark58AccentId[]).map((id) => {
                const p = MARK58_ACCENTS[id];
                const active = look.accent === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-jarvis-target={`accent-${id}`}
                    onClick={() => onChangeLook({ accent: id })}
                    title={p.label}
                    aria-label={p.label}
                    className={`w-7 h-7 rounded-full border-2 transition-transform ${
                      active
                        ? 'scale-110 border-slate-900 dark:border-white'
                        : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: p.primary }}
                  />
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Hintergrund
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'grid', label: 'Grid' },
                  { id: 'hex', label: 'Hex' },
                  { id: 'stars', label: 'Stars' },
                  { id: 'plain', label: 'Plain' },
                ] as Array<{ id: Mark58BackgroundMode; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeLook({ background: item.id })}
                  className={`px-2.5 py-1.5 rounded-lg font-medium border transition-colors ${
                    look.background === item.id
                      ? 'text-slate-950 border-transparent'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10'
                  }`}
                  style={
                    look.background === item.id
                      ? { backgroundColor: palette.primary }
                      : undefined
                  }
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Motion & Effekte
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'full', label: 'Full' },
                  { id: 'calm', label: 'Calm' },
                  { id: 'still', label: 'Still' },
                ] as Array<{ id: Mark58MotionMode; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeLook({ motion: item.id })}
                  className={`px-2.5 py-1.5 rounded-lg font-medium border transition-colors ${
                    look.motion === item.id
                      ? 'text-slate-950 border-transparent'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10'
                  }`}
                  style={
                    look.motion === item.id
                      ? { backgroundColor: palette.primary }
                      : undefined
                  }
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-3 pt-1">
              {(
                [
                  { key: 'scanlines', label: 'Scanlines' },
                  { key: 'glow', label: 'Glow' },
                  { key: 'parallax', label: 'Parallax' },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.key}
                  className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300"
                >
                  <input
                    type="checkbox"
                    checked={look[opt.key]}
                    onChange={(e) =>
                      onChangeLook({ [opt.key]: e.target.checked })
                    }
                    className="accent-sky-500"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Standard-Ort & Status */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-2xl bg-white/80 dark:bg-slate-900/65 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <MapPin className="w-5 h-5 text-sky-500 mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Standard-Ort
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Welcher gespeicherte Ort beim Öffnen angezeigt wird.
              </p>
            </div>
          </div>

          <select
            value={activeLocationId}
            onChange={(e) => {
              onSelectLocation(e.target.value);
              flash('Standard-Ort aktualisiert.');
            }}
            aria-label="Standard-Ort auswählen"
            className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/50"
          >
            {locations.map((loc) => (
              <option
                key={loc.id}
                value={loc.id}
                className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              >
                {loc.name} ({loc.country})
              </option>
            ))}
          </select>
        </section>

        <section className="rounded-2xl bg-white/80 dark:bg-slate-900/65 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Dienststatus (Read-Only)
            </h2>
            <button
              type="button"
              onClick={handleRefreshAllStatus}
              disabled={checkingStatus}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/15 transition-colors disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${checkingStatus ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Prüfen
            </button>
          </div>

          <ul className="space-y-2 text-xs">
            <li className="flex items-center justify-between py-1.5 border-b border-slate-200/60 dark:border-white/8">
              <span className="text-slate-600 dark:text-slate-300">Open-Meteo Wetter</span>
              <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                Live (kein Key)
              </span>
            </li>
            <li className="flex items-center justify-between py-1.5 border-b border-slate-200/60 dark:border-white/8">
              <span className="text-slate-600 dark:text-slate-300">Edge TTS Stimmen</span>
              <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                Aktiv (kein Key)
              </span>
            </li>
            <li className="flex items-center justify-between py-1.5 border-b border-slate-200/60 dark:border-white/8">
              <span className="text-slate-600 dark:text-slate-300">JARVIS Chat</span>
              {jarvisStatus?.available ? (
                <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Verbunden
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                  <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  Nicht aktiv
                </span>
              )}
            </li>
            <li className="flex items-center justify-between py-1.5">
              <span className="text-slate-600 dark:text-slate-300">Home Assistant Sensoren</span>
              <span
                className={`font-medium ${
                  serverStatus.connected
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {serverStatus.connected ? 'Verbunden' : 'Optional'}
              </span>
            </li>
          </ul>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Zugangsdaten werden ausschließlich serverseitig verwaltet (in ZimaOS über Container-Umgebungsvariablen, hier in AI Studio unter Settings &gt; Secrets).
          </p>
        </section>
      </div>

      {/* 5. Lokale Daten & Reset */}
      <section className="rounded-2xl bg-white/80 dark:bg-slate-900/65 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Lokale Daten verwalten
        </h2>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => {
              onClearJarvisHistory();
              flash('JARVIS-Chatverlauf gelöscht.');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-slate-100 dark:bg-white/8 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 hover:border-rose-400 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Chatverlauf leeren
          </button>
          <button
            type="button"
            onClick={() => {
              onClearMemories();
              flash('MEMORY-Fakten gelöscht.');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-slate-100 dark:bg-white/8 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 hover:border-rose-400 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            MEMORY leeren
          </button>
          <button
            type="button"
            onClick={() => {
              onClearReminders();
              flash('Erinnerungen gelöscht.');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-slate-100 dark:bg-white/8 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 hover:border-rose-400 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Erinnerungen leeren
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/30 hover:bg-rose-500/20 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Alle Einstellungen zurücksetzen
            </button>
          ) : (
            <div className="inline-flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetAll();
                  setConfirmReset(false);
                  flash('Alle lokalen Einstellungen wurden zurückgesetzt.');
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-600 text-white hover:bg-rose-500 transition-colors"
              >
                Wirklich zurücksetzen
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2 rounded-xl text-xs font-medium bg-slate-100 dark:bg-white/8 text-slate-700 dark:text-slate-200"
              >
                Abbrechen
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
