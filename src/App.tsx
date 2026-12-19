import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Menu, MapPin, Sparkles } from 'lucide-react';
import type { ThemeMode, WallpaperId } from './types/zima';
import type { WeatherLocation, WeatherPayload } from './types/weather';
import { WALLPAPERS } from './data/seedData';
import {
  DEFAULT_LOCATIONS,
  describeEuropeanAqi,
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
import { JarvisView } from './components/JarvisView';
import { DesktopAgentView } from './components/DesktopAgentView';
import { ZimaHostingView } from './components/ZimaHostingView';
import { SettingsView } from './components/SettingsView';
import { JarvisAgentCursor } from './components/JarvisAgentCursor';
import {
  WallpaperModeView,
  type WallpaperVariant,
} from './components/WallpaperModeView';
import {
  OfflineIndicator,
  PWAInstallButton,
} from './components/PWAInstallButton';
import {
  DEFAULT_MARK58_LOOK,
  MARK58_ACCENTS,
  type JarvisAction,
  type Mark58UiLook,
} from './types/mark58';
import {
  DEFAULT_AGENT_CURSOR_SETTINGS,
  DEFAULT_WORKSPACE_FILES,
  SPEED_DURATION_MS,
  type AgentActivityEntry,
  type AgentCursorSettings,
  type AgentCursorState,
  type WorkspaceFile,
  type WorkspaceFileId,
} from './types/agentCursor';
import type { Mark58TtsSettings } from './components/mark58/Mark58Drawers';
import { DEFAULT_EDGE_TTS_VOICE } from './utils/edgeTts';
import type { JarvisContext } from './utils/jarvisPrompt';

const STORAGE_KEY = 'homeai_weather_zimaos_v2';
const LOOK_KEY = 'mark58_ui_look_v1';
const TTS_SETTINGS_KEY = 'mark58_tts_settings_v1';
const HISTORY_KEY = 'homeai_jarvis_history_v1';
const MEMORY_KEY = 'mark58_memory_facts_v1';
const REMINDERS_KEY = 'mark58_reminders_v1';
const WORKSPACE_KEY = 'homeai_workspace_files_v1';
const AGENT_SETTINGS_KEY = 'homeai_agent_cursor_settings_v1';

const DEFAULT_TTS_SETTINGS: Mark58TtsSettings = {
  enabled: true,
  voice: DEFAULT_EDGE_TTS_VOICE,
  ratePercent: 0,
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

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
  jarvis: 'JARVIS',
  workspace: 'Desktop-Agent',
  hosting: 'ZimaOS Hosting',
  settings: 'Einstellungen',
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
  const [look, setLook] = useState<Mark58UiLook>(() => ({
    ...DEFAULT_MARK58_LOOK,
    ...loadJson<Partial<Mark58UiLook>>(LOOK_KEY, {}),
  }));
  const [ttsSettings, setTtsSettings] = useState<Mark58TtsSettings>(() => ({
    ...DEFAULT_TTS_SETTINGS,
    ...loadJson<Partial<Mark58TtsSettings>>(TTS_SETTINGS_KEY, {}),
  }));
  const [agentSettings, setAgentSettings] = useState<AgentCursorSettings>(() => ({
    ...DEFAULT_AGENT_CURSOR_SETTINGS,
    ...loadJson<Partial<AgentCursorSettings>>(AGENT_SETTINGS_KEY, {}),
  }));
  const [workspaceFiles, setWorkspaceFiles] = useState<WorkspaceFile[]>(() => {
    const saved = loadJson<unknown>(WORKSPACE_KEY, null);
    if (Array.isArray(saved) && saved.length > 0) {
      return saved as WorkspaceFile[];
    }
    return DEFAULT_WORKSPACE_FILES;
  });
  const [activeFileId, setActiveFileId] = useState<WorkspaceFileId>('notiz.md');
  const [undoSnapshot, setUndoSnapshot] = useState<WorkspaceFile[] | null>(null);
  const [activityLog, setActivityLog] = useState<AgentActivityEntry[]>([]);
  const [isAgentBusy, setIsAgentBusy] = useState(false);
  const [isTypingIntoEditor, setIsTypingIntoEditor] = useState(false);
  const [cursorState, setCursorState] = useState<AgentCursorState>({
    visible: false,
    x: 420,
    y: 260,
    label: '',
    clicking: false,
    typing: false,
    durationMs: SPEED_DURATION_MS.normal,
  });
  const agentRunIdRef = useRef(0);
  const hideCursorTimerRef = useRef<number | null>(null);
  const workspaceFilesRef = useRef(workspaceFiles);
  workspaceFilesRef.current = workspaceFiles;

  const [activeSection, setActiveSection] = useState<HaNavSection>('weather');
  const [wallpaperMode, setWallpaperMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('wallpaper') === '1';
  });
  const [wallpaperVariant, setWallpaperVariant] = useState<WallpaperVariant>(
    () => {
      if (typeof window === 'undefined') return 'jarvis';
      const params = new URLSearchParams(window.location.search);
      return params.get('view') === 'weather' ? 'weather' : 'jarvis';
    }
  );
  const [isEmbeddedWallpaper] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('embedded') === '1';
  });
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

  useEffect(() => {
    try {
      window.localStorage.setItem(LOOK_KEY, JSON.stringify(look));
    } catch {
      // Ignore storage quota errors
    }
  }, [look]);

  useEffect(() => {
    try {
      window.localStorage.setItem(TTS_SETTINGS_KEY, JSON.stringify(ttsSettings));
    } catch {
      // Ignore storage quota errors
    }
  }, [ttsSettings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(WORKSPACE_KEY, JSON.stringify(workspaceFiles));
    } catch {
      // Ignore storage quota errors
    }
  }, [workspaceFiles]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        AGENT_SETTINGS_KEY,
        JSON.stringify(agentSettings)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [agentSettings]);

  useEffect(() => {
    return () => {
      agentRunIdRef.current += 1;
      if (hideCursorTimerRef.current !== null) {
        window.clearTimeout(hideCursorTimerRef.current);
      }
    };
  }, []);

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

  const handleUpdateLook = useCallback((patch: Partial<Mark58UiLook>) => {
    setLook((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUpdateTtsSettings = useCallback(
    (patch: Partial<Mark58TtsSettings>) => {
      setTtsSettings((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const removeStorageKey = useCallback((key: string) => {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const handleClearJarvisHistory = useCallback(() => {
    removeStorageKey(HISTORY_KEY);
  }, [removeStorageKey]);

  const handleClearMemories = useCallback(() => {
    removeStorageKey(MEMORY_KEY);
  }, [removeStorageKey]);

  const handleClearReminders = useCallback(() => {
    removeStorageKey(REMINDERS_KEY);
  }, [removeStorageKey]);

  const handleResetAll = useCallback(() => {
    agentRunIdRef.current += 1;
    setIsAgentBusy(false);
    setIsTypingIntoEditor(false);
    setCursorState((prev) => ({ ...prev, visible: false, clicking: false, typing: false }));
    setState({
      locations: DEFAULT_LOCATIONS,
      activeLocationId: DEFAULT_LOCATIONS[0].id,
      theme: 'dark',
      wallpaper: 'alpine',
    });
    setLook(DEFAULT_MARK58_LOOK);
    setTtsSettings(DEFAULT_TTS_SETTINGS);
    setAgentSettings(DEFAULT_AGENT_CURSOR_SETTINGS);
    setWorkspaceFiles(DEFAULT_WORKSPACE_FILES);
    setUndoSnapshot(null);
    setActivityLog([]);
    removeStorageKey(HISTORY_KEY);
    removeStorageKey(MEMORY_KEY);
    removeStorageKey(REMINDERS_KEY);
    removeStorageKey(WORKSPACE_KEY);
    removeStorageKey(AGENT_SETTINGS_KEY);
  }, [removeStorageKey]);

  const logActivity = useCallback(
    (text: string, source: 'browser' | 'bridge' = 'browser') => {
      const time = new Date().toLocaleTimeString('de-DE', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setActivityLog((prev) =>
        [{ id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, time, text, source }, ...prev].slice(0, 20)
      );
    },
    []
  );

  const handleUpdateWorkspaceFile = useCallback(
    (id: WorkspaceFileId, content: string) => {
      const now = new Date().toLocaleTimeString('de-DE', {
        hour: '2-digit',
        minute: '2-digit',
      });
      setWorkspaceFiles((prev) =>
        prev.map((f) => (f.id === id ? { ...f, content, updatedAt: now } : f))
      );
    },
    []
  );

  const handleUndoWorkspace = useCallback(() => {
    if (!undoSnapshot) return;
    setWorkspaceFiles(undoSnapshot);
    setUndoSnapshot(null);
    logActivity('Letzte Änderung im Workspace rückgängig gemacht');
  }, [undoSnapshot, logActivity]);

  const stopAgent = useCallback(() => {
    agentRunIdRef.current += 1;
    if (hideCursorTimerRef.current !== null) {
      window.clearTimeout(hideCursorTimerRef.current);
      hideCursorTimerRef.current = null;
    }
    setIsAgentBusy(false);
    setIsTypingIntoEditor(false);
    setCursorState((prev) => ({
      ...prev,
      clicking: false,
      typing: false,
      label: 'Gestoppt',
      visible: false,
    }));
    logActivity('Agent-Bewegung gestoppt');
  }, [logActivity]);

  const executeAgentSequence = useCallback(
    async (actions: JarvisAction[]) => {
      if (actions.length === 0) return;
      const runId = agentRunIdRef.current + 1;
      agentRunIdRef.current = runId;
      if (hideCursorTimerRef.current !== null) {
        window.clearTimeout(hideCursorTimerRef.current);
        hideCursorTimerRef.current = null;
      }

      const cancelled = () => agentRunIdRef.current !== runId;
      const wait = (ms: number) =>
        new Promise<void>((resolve) => window.setTimeout(resolve, ms));
      const durationMs = SPEED_DURATION_MS[agentSettings.speed];

      const getTargetCenter = (targetId: string): { x: number; y: number } => {
        const el = document.querySelector(`[data-jarvis-target="${targetId}"]`);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            return {
              x: Math.min(window.innerWidth - 60, Math.max(16, rect.left + rect.width * 0.45)),
              y: Math.min(window.innerHeight - 50, Math.max(16, rect.top + rect.height * 0.5)),
            };
          }
        }
        return {
          x: Math.round(window.innerWidth * 0.52),
          y: Math.round(window.innerHeight * 0.36),
        };
      };

      const moveToTarget = async (
        targetId: string,
        label: string,
        click: boolean
      ) => {
        if (cancelled()) return;
        const { x, y } = getTargetCenter(targetId);
        if (agentSettings.enabled) {
          setCursorState({
            visible: true,
            x,
            y,
            label,
            clicking: false,
            typing: false,
            durationMs,
          });
          await wait(durationMs + 120);
          if (cancelled()) return;
          if (click) {
            setCursorState((prev) => ({ ...prev, clicking: true }));
            await wait(240);
            if (cancelled()) return;
            setCursorState((prev) => ({ ...prev, clicking: false }));
          }
        } else {
          await wait(120);
        }
      };

      setIsAgentBusy(true);

      try {
        for (const action of actions) {
          if (cancelled()) break;

          if (action.type === 'open_section') {
            await moveToTarget(
              `nav-${action.section}`,
              `Klickt: ${SECTION_TITLES[action.section]}`,
              true
            );
            if (cancelled()) break;
            setActiveSection(action.section);
            logActivity(`Ansicht geöffnet: ${SECTION_TITLES[action.section]}`);
            await wait(220);
          } else if (action.type === 'switch_city') {
            const target = state.locations.find(
              (l) => l.name.toLowerCase() === action.cityName.toLowerCase()
            );
            await moveToTarget(
              'city-selector',
              `Ort wechseln: ${action.cityName}`,
              true
            );
            if (cancelled()) break;
            if (target) {
              setState((prev) => ({ ...prev, activeLocationId: target.id }));
              logActivity(`Aktiver Ort geändert: ${target.name}`);
            }
          } else if (action.type === 'set_appearance') {
            await moveToTarget('nav-settings', 'Öffnet: Einstellungen', true);
            if (cancelled()) break;
            setActiveSection('settings');
            await wait(250);
            if (action.theme) {
              await moveToTarget(
                action.theme === 'dark' ? 'theme-dark' : 'theme-light',
                action.theme === 'dark' ? 'Design: Dunkel' : 'Design: Hell',
                true
              );
              if (cancelled()) break;
              setState((prev) => ({ ...prev, theme: action.theme! }));
              logActivity(`Design auf ${action.theme === 'dark' ? 'Dunkel' : 'Hell'} umgestellt`);
            }
            if (action.accent) {
              await moveToTarget(
                `accent-${action.accent}`,
                `Akzent: ${MARK58_ACCENTS[action.accent].label}`,
                true
              );
              if (cancelled()) break;
              setLook((prev) => ({ ...prev, accent: action.accent! }));
              logActivity(`HUD-Akzent: ${MARK58_ACCENTS[action.accent].label}`);
            }
          } else if (action.type === 'edit_workspace_file') {
            await moveToTarget('nav-workspace', 'Öffnet: Desktop-Agent', true);
            if (cancelled()) break;
            setActiveSection('workspace');
            await wait(260);
            await moveToTarget(
              `file-${action.filename}`,
              `Datei: ${action.filename}`,
              true
            );
            if (cancelled()) break;
            setActiveFileId(action.filename);
            await wait(160);
            await moveToTarget(
              'workspace-editor',
              `Bearbeitet ${action.filename}…`,
              true
            );
            if (cancelled()) break;

            const currentFiles = workspaceFilesRef.current;
            setUndoSnapshot(currentFiles.map((f) => ({ ...f })));
            const currentFile = currentFiles.find((f) => f.id === action.filename);
            const existing = currentFile?.content ?? '';
            const nextFull =
              action.mode === 'append'
                ? `${existing.trimEnd()}\n${action.content.trim()}\n`
                : action.content;

            setIsTypingIntoEditor(true);
            setCursorState((prev) => ({
              ...prev,
              typing: true,
              label: `Tippt in ${action.filename}…`,
            }));

            // Progressive typing effect (smooth even for longer code blocks)
            const chunkSize = Math.max(2, Math.ceil(action.content.length / 45));
            const baseText =
              action.mode === 'append' ? `${existing.trimEnd()}\n` : '';
            const textToType =
              action.mode === 'append' ? `${action.content.trim()}\n` : nextFull;
            for (let idx = chunkSize; idx <= textToType.length + chunkSize; idx += chunkSize) {
              if (cancelled()) break;
              const slice = textToType.slice(0, Math.min(textToType.length, idx));
              handleUpdateWorkspaceFile(action.filename, `${baseText}${slice}`);
              await wait(agentSettings.speed === 'fast' ? 18 : 34);
            }
            if (!cancelled()) {
              handleUpdateWorkspaceFile(action.filename, nextFull);
              logActivity(
                `${action.filename} (${action.mode === 'append' ? 'ergänzt' : 'aktualisiert'})`
              );
            }
            setIsTypingIntoEditor(false);
            setCursorState((prev) => ({ ...prev, typing: false }));
          } else if (action.type === 'move_cursor_to_target') {
            await moveToTarget(action.targetId, action.label, action.click);
            logActivity(`Maus: ${action.label}`);
          }
        }
      } finally {
        if (!cancelled()) {
          setIsAgentBusy(false);
          setIsTypingIntoEditor(false);
          hideCursorTimerRef.current = window.setTimeout(() => {
            setCursorState((prev) => ({
              ...prev,
              visible: false,
              clicking: false,
              typing: false,
            }));
          }, 1600);
        }
      }
    },
    [
      agentSettings.enabled,
      agentSettings.speed,
      state.locations,
      handleUpdateWorkspaceFile,
      logActivity,
    ]
  );

  const handleRunAgentDemo = useCallback(() => {
    const temp = activeWeather ? `${Math.round(activeWeather.current.temperature)} °C` : 'unbekannt';
    const cond = activeWeather ? describeWeatherCode(activeWeather.current.weatherCode).label : 'Live';
    const nowTime = new Date().toLocaleTimeString('de-DE', {
      hour: '2-digit',
      minute: '2-digit',
    });
    void executeAgentSequence([
      {
        type: 'move_cursor_to_target',
        targetId: 'nav-weather',
        label: 'Prüft Wetter-Tab',
        click: false,
      },
      {
        type: 'edit_workspace_file',
        filename: 'notiz.md',
        mode: 'append',
        content: `- [${nowTime}] Live-Check ${activeLocation.name}: ${temp}, ${cond}`,
      },
      {
        type: 'move_cursor_to_target',
        targetId: 'nav-jarvis',
        label: 'Bereit im HUD',
        click: false,
      },
    ]);
  }, [activeWeather, activeLocation.name, executeAgentSequence]);

  const sharedJarvisContext = useMemo<JarvisContext>(() => {
    const current = activeWeather?.current;
    const air = activeWeather?.airQuality?.current;
    return {
      locationName: activeLocation.name,
      temperature: current?.temperature ?? null,
      condition: current ? describeWeatherCode(current.weatherCode).label : undefined,
      humidity: current?.humidity ?? null,
      windSpeed: current?.windSpeed ?? null,
      europeanAqi: air?.europeanAqi ?? null,
      aqiLabel:
        air?.europeanAqi !== null && air?.europeanAqi !== undefined
          ? describeEuropeanAqi(air.europeanAqi).label
          : undefined,
      haConnected: serverStatus.connected,
      savedCities: state.locations.map((loc) => {
        const w = weatherById[loc.id];
        return {
          name: loc.name,
          temperature: w?.current.temperature ?? null,
          condition: w ? describeWeatherCode(w.current.weatherCode).label : 'Lädt',
        };
      }),
    };
  }, [activeLocation.name, activeWeather, serverStatus.connected, state.locations, weatherById]);

  const currentCondition = activeWeather
    ? describeWeatherCode(activeWeather.current.weatherCode).label
    : 'Lade Wetter...';

  if (wallpaperMode) {
    return (
      <WallpaperModeView
        variant={wallpaperVariant}
        onChangeVariant={setWallpaperVariant}
        onExit={() => setWallpaperMode(false)}
        location={activeLocation}
        weather={activeWeather}
        wallpaper={state.wallpaper}
        look={look}
        isEmbeddedHost={isEmbeddedWallpaper}
      />
    );
  }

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

            <div className="flex items-center gap-2 shrink-0">
              <PWAInstallButton compact />
              {activeSection !== 'jarvis' && (
                <button
                  type="button"
                  onClick={() => setActiveSection('jarvis')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-sky-600 hover:bg-sky-500 transition-colors whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  JARVIS
                </button>
              )}
              <button
                type="button"
                data-jarvis-target="city-selector"
                onClick={() => setActiveSection('locations')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/90 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 transition-colors whitespace-nowrap shrink-0"
              >
                <MapPin className="w-3.5 h-3.5 text-sky-500" aria-hidden="true" />
                {activeLocation.name}
              </button>
            </div>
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
            {activeSection === 'jarvis' && (
              <JarvisView
                activeLocation={activeLocation}
                activeWeather={activeWeather}
                locations={state.locations}
                weatherById={weatherById}
                serverStatus={serverStatus}
                look={look}
                onChangeLook={handleUpdateLook}
                ttsSettings={ttsSettings}
                onChangeTtsSettings={handleUpdateTtsSettings}
                workspaceFiles={workspaceFiles.map((f) => ({
                  id: f.id,
                  content: f.content,
                }))}
                onExecuteExternalActions={(actions) =>
                  void executeAgentSequence(actions)
                }
                onSelectLocation={(id) =>
                  setState((prev) => ({ ...prev, activeLocationId: id }))
                }
                onNavigateSection={setActiveSection}
              />
            )}
            {activeSection === 'workspace' && (
              <DesktopAgentView
                files={workspaceFiles}
                activeFileId={activeFileId}
                onSelectFile={setActiveFileId}
                onChangeFileContent={handleUpdateWorkspaceFile}
                canUndo={Boolean(undoSnapshot)}
                onUndo={handleUndoWorkspace}
                isAgentBusy={isAgentBusy}
                isTypingIntoEditor={isTypingIntoEditor}
                agentSettings={agentSettings}
                onChangeAgentSettings={(patch) =>
                  setAgentSettings((prev) => ({ ...prev, ...patch }))
                }
                look={look}
                activityLog={activityLog}
                jarvisContext={sharedJarvisContext}
                onRunDemo={handleRunAgentDemo}
                onStopAgent={stopAgent}
                onExecuteActions={(actions) =>
                  void executeAgentSequence(actions)
                }
                onLogActivity={logActivity}
                onOpenWallpaperPreview={(variant) => {
                  setWallpaperVariant(variant);
                  setWallpaperMode(true);
                }}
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
            {activeSection === 'settings' && (
              <SettingsView
                theme={state.theme}
                wallpaper={state.wallpaper}
                onChangeTheme={(theme) => setState((prev) => ({ ...prev, theme }))}
                onChangeWallpaper={(wallpaper) =>
                  setState((prev) => ({ ...prev, wallpaper }))
                }
                look={look}
                onChangeLook={handleUpdateLook}
                ttsSettings={ttsSettings}
                onChangeTtsSettings={handleUpdateTtsSettings}
                locations={state.locations}
                activeLocationId={activeLocation.id}
                onSelectLocation={(id) =>
                  setState((prev) => ({ ...prev, activeLocationId: id }))
                }
                serverStatus={serverStatus}
                checkingStatus={checkingStatus}
                onRefreshStatus={fetchServerStatus}
                onClearJarvisHistory={handleClearJarvisHistory}
                onClearMemories={handleClearMemories}
                onClearReminders={handleClearReminders}
                onResetAll={handleResetAll}
              />
            )}
          </main>
        </div>
      </div>

      {/* Global visible JARVIS Agent Mouse Cursor Overlay */}
      <JarvisAgentCursor
        cursor={cursorState}
        accentColor={MARK58_ACCENTS[look.accent].primary}
        showTrail={agentSettings.showTrail}
      />
      <OfflineIndicator />
    </div>
  );
}
