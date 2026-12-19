import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  Square,
  Trash2,
  AlertCircle,
  Palette,
  Brain,
  Bell,
  Cpu,
  Sparkles,
  Check,
} from 'lucide-react';
import type { WeatherLocation, WeatherPayload } from '../types/weather';
import type { HaNavSection, HaServerStatus } from './HaSidebar';
import type { JarvisContext, JarvisMessage } from '../utils/jarvisPrompt';
import {
  describeEuropeanAqi,
  describeWeatherCode,
} from '../utils/weatherHelpers';
import {
  DEFAULT_MARK58_LOOK,
  MARK58_ACCENTS,
  type JarvisAction,
  type Mark58UiLook,
  type MemoryFact,
  type ReminderItem,
  type SystemMetricsPayload,
} from '../types/mark58';
import { Mark58Backdrop } from './mark58/Mark58Backdrop';
import { ArcCoreCenter, type ArcOrbState } from './mark58/ArcCoreCenter';
import { RingGauge } from './mark58/RingGauge';
import {
  Mark58Drawers,
  type Mark58DrawerId,
  type Mark58TtsSettings,
} from './mark58/Mark58Drawers';
import { DEFAULT_EDGE_TTS_VOICE } from '../utils/edgeTts';

interface JarvisViewProps {
  activeLocation: WeatherLocation;
  activeWeather: WeatherPayload | null;
  locations: WeatherLocation[];
  weatherById: Record<string, WeatherPayload>;
  serverStatus: HaServerStatus;
  look?: Mark58UiLook;
  onChangeLook?: (patch: Partial<Mark58UiLook>) => void;
  ttsSettings?: Mark58TtsSettings;
  onChangeTtsSettings?: (patch: Partial<Mark58TtsSettings>) => void;
  workspaceFiles?: Array<{ id: string; content: string }>;
  onExecuteExternalActions?: (actions: JarvisAction[]) => void;
  onSelectLocation: (locationId: string) => void;
  onNavigateSection: (section: HaNavSection) => void;
}

interface StoredJarvisMessage extends JarvisMessage {
  id: string;
  createdAt: string;
  toolLog?: string[];
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const HISTORY_KEY = 'homeai_jarvis_history_v1';
const TTS_SETTINGS_KEY = 'mark58_tts_settings_v1';
const LOOK_KEY = 'mark58_ui_look_v1';
const MEMORY_KEY = 'mark58_memory_facts_v1';
const REMINDERS_KEY = 'mark58_reminders_v1';

const QUICK_PROMPTS = [
  { label: 'Briefing', prompt: 'Gib mir ein kurzes Mark-LVIII Tages-Briefing zu Wetter, Luftqualität und Serverstatus.' },
  { label: 'Jacke?', prompt: 'Brauche ich gerade eine warme Jacke oder einen Regenschirm?' },
  { label: 'Luft?', prompt: 'Wie ist die Luftqualität aktuell?' },
  { label: 'Server', prompt: 'Wie ist die aktuelle Auslastung meines Servers?' },
];

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function HudPanel({
  number,
  title,
  accentColor,
  borderColor,
  children,
  onClick,
}: {
  number: string;
  title: string;
  accentColor: string;
  borderColor: string;
  children: React.ReactNode;
  onClick?: () => void;
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`relative text-left w-full rounded-xl bg-white/75 dark:bg-slate-950/65 backdrop-blur-md border p-3.5 transition-colors ${
        onClick ? 'hover:bg-white/90 dark:hover:bg-slate-900/80 cursor-pointer' : ''
      }`}
      style={{ borderColor }}
    >
      <div
        className="flex items-center gap-2 pb-2 mb-2 border-b text-[10px] font-mono uppercase tracking-[0.18em]"
        style={{ borderColor: 'rgba(148,163,184,0.22)' }}
      >
        <span
          className="px-1.5 py-0.5 rounded font-semibold text-slate-950"
          style={{ backgroundColor: accentColor }}
        >
          {number}
        </span>
        <span className="text-slate-700 dark:text-slate-200 font-semibold truncate">
          {title}
        </span>
      </div>
      {children}
    </Tag>
  );
}

export function JarvisView({
  activeLocation,
  activeWeather,
  locations,
  weatherById,
  serverStatus,
  look: controlledLook,
  onChangeLook: controlledOnChangeLook,
  ttsSettings: controlledTtsSettings,
  onChangeTtsSettings: controlledOnChangeTtsSettings,
  workspaceFiles,
  onExecuteExternalActions,
  onSelectLocation,
  onNavigateSection,
}: JarvisViewProps) {
  const [internalLook, setInternalLook] = useState<Mark58UiLook>(() => ({
    ...DEFAULT_MARK58_LOOK,
    ...loadJson<Partial<Mark58UiLook>>(LOOK_KEY, {}),
  }));
  const look = controlledLook ?? internalLook;
  const updateLook = useCallback(
    (patch: Partial<Mark58UiLook>) => {
      if (controlledOnChangeLook) {
        controlledOnChangeLook(patch);
      } else {
        setInternalLook((prev) => ({ ...prev, ...patch }));
      }
    },
    [controlledOnChangeLook]
  );

  const [memories, setMemories] = useState<MemoryFact[]>(() => {
    const data = loadJson<unknown>(MEMORY_KEY, []);
    return Array.isArray(data) ? (data as MemoryFact[]) : [];
  });
  const [reminders, setReminders] = useState<ReminderItem[]>(() => {
    const data = loadJson<unknown>(REMINDERS_KEY, []);
    return Array.isArray(data) ? (data as ReminderItem[]) : [];
  });
  const [messages, setMessages] = useState<StoredJarvisMessage[]>(() => {
    const data = loadJson<unknown>(HISTORY_KEY, []);
    return Array.isArray(data) ? (data as StoredJarvisMessage[]).slice(-24) : [];
  });
  const [openDrawer, setOpenDrawer] = useState<Mark58DrawerId>(null);
  const [systemMetrics, setSystemMetrics] = useState<SystemMetricsPayload | null>(null);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [internalTtsSettings, setInternalTtsSettings] = useState<Mark58TtsSettings>(() => ({
    enabled: true,
    voice: DEFAULT_EDGE_TTS_VOICE,
    ratePercent: 0,
    ...loadJson<Partial<Mark58TtsSettings>>(TTS_SETTINGS_KEY, {}),
  }));
  const ttsSettings = controlledTtsSettings ?? internalTtsSettings;
  const updateTtsSettings = useCallback(
    (patch: Partial<Mark58TtsSettings>) => {
      if (controlledOnChangeTtsSettings) {
        controlledOnChangeTtsSettings(patch);
      } else {
        setInternalTtsSettings((prev) => ({ ...prev, ...patch }));
      }
    },
    [controlledOnChangeTtsSettings]
  );
  const [isTestingVoice, setIsTestingVoice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [speechSupported] = useState(() => Boolean(getSpeechRecognitionCtor()));

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const palette = MARK58_ACCENTS[look.accent];

  const orbState: ArcOrbState = isListening
    ? 'listening'
    : isLoading
    ? 'thinking'
    : isSpeaking
    ? 'speaking'
    : 'idle';

  // Fetch live server telemetry for Mark-LVIII SYSTEMS ring gauges
  const fetchSystemMetrics = useCallback(async () => {
    try {
      const res = await fetch('/api/system/metrics');
      if (res.ok) {
        const data = (await res.json()) as SystemMetricsPayload;
        setSystemMetrics(data);
      }
    } catch {
      // Leave previous sample visible
    }
  }, []);

  useEffect(() => {
    void fetchSystemMetrics();
    const id = window.setInterval(() => void fetchSystemMetrics(), 5000);
    return () => window.clearInterval(id);
  }, [fetchSystemMetrics]);

  // Persistence (skip controlled props already persisted by App.tsx)
  useEffect(() => {
    if (controlledLook) return;
    try {
      window.localStorage.setItem(LOOK_KEY, JSON.stringify(internalLook));
    } catch {
      // ignore
    }
  }, [controlledLook, internalLook]);

  useEffect(() => {
    try {
      window.localStorage.setItem(MEMORY_KEY, JSON.stringify(memories));
    } catch {
      // ignore
    }
  }, [memories]);

  useEffect(() => {
    try {
      window.localStorage.setItem(REMINDERS_KEY, JSON.stringify(reminders));
    } catch {
      // ignore
    }
  }, [reminders]);

  useEffect(() => {
    try {
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(messages));
    } catch {
      // ignore
    }
  }, [messages]);

  useEffect(() => {
    if (controlledTtsSettings) return;
    try {
      window.localStorage.setItem(TTS_SETTINGS_KEY, JSON.stringify(internalTtsSettings));
    } catch {
      // ignore
    }
  }, [controlledTtsSettings, internalTtsSettings]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      ttsAbortRef.current?.abort();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const addMemory = useCallback((text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setMemories((prev) => {
      if (prev.some((m) => m.text.toLowerCase() === clean.toLowerCase())) {
        return prev;
      }
      return [
        {
          id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          text: clean,
          createdAt: new Date().toLocaleDateString('de-DE'),
        },
        ...prev,
      ].slice(0, 20);
    });
  }, []);

  const addReminder = useCallback((title: string, time: string) => {
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    setReminders((prev) =>
      [
        {
          id: `rem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: cleanTitle,
          time: time.trim(),
          completed: false,
          createdAt: new Date().toLocaleTimeString('de-DE', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
        ...prev,
      ].slice(0, 20)
    );
  }, []);

  const executeActions = useCallback(
    (actions: JarvisAction[]) => {
      const external: JarvisAction[] = [];
      for (const action of actions) {
        if (action.type === 'remember_fact') {
          addMemory(action.fact);
        } else if (action.type === 'create_reminder') {
          addReminder(action.title, action.time);
        } else if (
          onExecuteExternalActions &&
          (action.type === 'switch_city' ||
            action.type === 'open_section' ||
            action.type === 'set_appearance' ||
            action.type === 'edit_workspace_file' ||
            action.type === 'move_cursor_to_target')
        ) {
          external.push(action);
        } else if (action.type === 'switch_city') {
          const target = locations.find(
            (l) => l.name.toLowerCase() === action.cityName.toLowerCase()
          );
          if (target) onSelectLocation(target.id);
        } else if (action.type === 'open_section') {
          onNavigateSection(action.section);
        }
      }
      if (external.length > 0 && onExecuteExternalActions) {
        onExecuteExternalActions(external);
      }
    },
    [
      addMemory,
      addReminder,
      locations,
      onSelectLocation,
      onNavigateSection,
      onExecuteExternalActions,
    ]
  );

  const jarvisContext = useMemo<JarvisContext>(() => {
    const today = activeWeather?.daily?.[0];
    const current = activeWeather?.current;
    const air = activeWeather?.airQuality?.current;
    const rainNext6 = activeWeather?.hourly?.slice(0, 6) ?? [];
    const maxRain6 =
      rainNext6.length > 0
        ? Math.max(...rainNext6.map((h) => h.precipitationProbability))
        : null;

    return {
      locationName: activeLocation.name,
      temperature: current?.temperature ?? null,
      apparentTemperature: current?.apparentTemperature ?? null,
      condition: current
        ? describeWeatherCode(current.weatherCode).label
        : undefined,
      humidity: current?.humidity ?? null,
      windSpeed: current?.windSpeed ?? null,
      windGusts: current?.windGusts ?? null,
      pressure: current?.pressure ?? null,
      precipitation: current?.precipitation ?? null,
      uvIndexMax: today?.uvIndexMax ?? null,
      tempMin: today?.tempMin ?? null,
      tempMax: today?.tempMax ?? null,
      sunrise: today?.sunrise ? today.sunrise.slice(11, 16) : undefined,
      sunset: today?.sunset ? today.sunset.slice(11, 16) : undefined,
      rainProbabilityNext6h: maxRain6,
      europeanAqi: air?.europeanAqi ?? null,
      aqiLabel:
        air?.europeanAqi !== null && air?.europeanAqi !== undefined
          ? describeEuropeanAqi(air.europeanAqi).label
          : undefined,
      pm25: air?.pm25 ?? null,
      pm10: air?.pm10 ?? null,
      ozone: air?.ozone ?? null,
      haConnected: serverStatus.connected,
      savedCities: locations.map((loc) => {
        const w = weatherById[loc.id];
        return {
          name: loc.name,
          temperature: w?.current.temperature ?? null,
          condition: w
            ? describeWeatherCode(w.current.weatherCode).label
            : 'Lädt',
        };
      }),
      memoryFacts: memories.map((m) => m.text),
      reminders: reminders.map((r) => ({
        title: r.title,
        time: r.time,
        completed: r.completed,
      })),
      systemCpuPercent: systemMetrics?.cpuPercent ?? null,
      systemMemoryPercent: systemMetrics?.memoryPercent ?? null,
      systemDiskPercent: systemMetrics?.diskPercent ?? null,
      systemUptimeSeconds: systemMetrics?.uptimeSeconds ?? null,
      workspaceFiles: workspaceFiles ?? [],
    };
  }, [
    activeLocation,
    activeWeather,
    locations,
    weatherById,
    serverStatus.connected,
    memories,
    reminders,
    systemMetrics,
    workspaceFiles,
  ]);

  const stopSpeaking = useCallback(() => {
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setIsTestingVoice(false);
  }, []);

  const speakWithEdgeTts = useCallback(
    async (text: string, voiceOverride?: string, isTest = false) => {
      stopSpeaking();
      const cleaned = text.replace(/[*_`#>~]+/g, '').trim();
      if (!cleaned) return;

      const controller = new AbortController();
      ttsAbortRef.current = controller;
      if (isTest) setIsTestingVoice(true);
      setIsSpeaking(true);

      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: cleaned,
            voice: voiceOverride ?? ttsSettings.voice,
            ratePercent: ttsSettings.ratePercent,
            pitchHz: -2,
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          throw new Error('Edge TTS nicht erreichbar');
        }

        const blob = await res.blob();
        if (controller.signal.aborted) return;

        const objectUrl = URL.createObjectURL(blob);
        audioUrlRef.current = objectUrl;
        const audio = new Audio(objectUrl);
        audioRef.current = audio;

        audio.onended = () => {
          setIsSpeaking(false);
          setIsTestingVoice(false);
          if (audioUrlRef.current === objectUrl) {
            URL.revokeObjectURL(objectUrl);
            audioUrlRef.current = null;
          }
          audioRef.current = null;
        };
        audio.onerror = () => {
          setIsSpeaking(false);
          setIsTestingVoice(false);
          if (audioUrlRef.current === objectUrl) {
            URL.revokeObjectURL(objectUrl);
            audioUrlRef.current = null;
          }
          audioRef.current = null;
        };

        await audio.play();
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setIsTestingVoice(false);
        // Gentle fallback to browser speech only if Edge TTS fails transiently
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          const utterance = new SpeechSynthesisUtterance(cleaned);
          utterance.lang = 'de-DE';
          utterance.onend = () => setIsSpeaking(false);
          utterance.onerror = () => setIsSpeaking(false);
          window.speechSynthesis.speak(utterance);
        } else {
          setIsSpeaking(false);
        }
      }
    },
    [stopSpeaking, ttsSettings.voice, ttsSettings.ratePercent]
  );

  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || isLoading) return;

      stopSpeaking();
      setError(null);
      setInput('');
      setInterimTranscript('');

      const userMsg: StoredJarvisMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text,
        createdAt: new Date().toLocaleTimeString('de-DE', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };

      const nextHistory = [...messages, userMsg];
      setMessages(nextHistory);
      setIsLoading(true);

      try {
        const res = await fetch('/api/jarvis/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: nextHistory.slice(-12).map((m) => ({
              role: m.role,
              text: m.text,
            })),
            context: jarvisContext,
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          reply?: string;
          error?: string;
          actions?: JarvisAction[];
          toolLog?: string[];
        };

        if (!res.ok || !data.reply) {
          throw new Error(
            data.error ??
              'JARVIS konnte die Anfrage nicht verarbeiten. Bitte versuche es erneut.'
          );
        }

        if (Array.isArray(data.actions) && data.actions.length > 0) {
          executeActions(data.actions);
        }

        const assistantMsg: StoredJarvisMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.reply,
          createdAt: new Date().toLocaleTimeString('de-DE', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          toolLog: Array.isArray(data.toolLog) ? data.toolLog : undefined,
        };

        setMessages((prev) => [...prev, assistantMsg]);
        if (ttsSettings.enabled) {
          void speakWithEdgeTts(data.reply);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'JARVIS ist gerade nicht erreichbar.'
        );
      } finally {
        setIsLoading(false);
      }
    },
    [
      isLoading,
      messages,
      jarvisContext,
      ttsSettings.enabled,
      speakWithEdgeTts,
      stopSpeaking,
      executeActions,
    ]
  );

  const toggleListening = useCallback(() => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError(
        'Spracheingabe wird von diesem Browser nicht unterstützt. Du kannst JARVIS ganz normal per Text schreiben.'
      );
      return;
    }

    stopSpeaking();
    setError(null);
    setInterimTranscript('');

    const recognition = new Ctor();
    recognition.lang = 'de-DE';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    let finalTranscript = '';

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = 0; i < event.results.length; i += 1) {
        const res = event.results[i];
        if (res.isFinal) finalTranscript += res[0].transcript;
        else interim += res[0].transcript;
      }
      setInterimTranscript(interim || finalTranscript);
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      setInterimTranscript('');
      if (event.error === 'not-allowed') {
        setError('Mikrofon-Zugriff wurde verweigert. Bitte im Browser erlauben.');
      } else if (
        event.error &&
        event.error !== 'no-speech' &&
        event.error !== 'aborted'
      ) {
        setError('Spracheingabe konnte nicht gestartet werden.');
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      const spoken = finalTranscript.trim();
      setInterimTranscript('');
      if (spoken) void sendMessage(spoken);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      setError('Mikrofon konnte nicht aktiviert werden.');
    }
  }, [isListening, sendMessage, stopSpeaking]);

  const currentTemp = activeWeather
    ? Math.round(activeWeather.current.temperature)
    : null;
  const currentCond = activeWeather
    ? describeWeatherCode(activeWeather.current.weatherCode).label
    : 'Lade...';
  const aqiVal = activeWeather?.airQuality?.current?.europeanAqi ?? null;
  const aqiMeta = aqiVal !== null ? describeEuropeanAqi(aqiVal) : null;
  const openRemindersCount = reminders.filter((r) => !r.completed).length;

  const toggleDrawer = (id: Exclude<Mark58DrawerId, null>) => {
    setOpenDrawer((prev) => (prev === id ? null : id));
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Main Mark-LVIII Living HUD Stage */}
      <section
        className="relative rounded-2xl bg-white/70 dark:bg-slate-950/65 backdrop-blur-xl border overflow-hidden p-4 sm:p-6"
        style={{ borderColor: palette.border }}
      >
        <Mark58Backdrop look={look} />

        {/* HUD Header Line */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b border-slate-200/70 dark:border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{
                backgroundColor:
                  orbState === 'listening'
                    ? '#34d399'
                    : orbState === 'speaking'
                    ? '#fbbf24'
                    : palette.primary,
              }}
            />
            <span className="font-mono text-xs font-semibold tracking-[0.2em] uppercase text-slate-900 dark:text-white truncate">
              JARVIS · MARK LVIII HUD
            </span>
          </div>

          <div className="flex items-center gap-2 text-[11px] font-mono text-slate-600 dark:text-slate-300">
            <span>{activeLocation.name}</span>
            <span>·</span>
            <span>{currentTemp !== null ? `${currentTemp}°C` : '—'}</span>
            {isSpeaking && (
              <button
                type="button"
                onClick={stopSpeaking}
                className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 text-amber-600 dark:text-amber-300 border border-amber-500/40"
              >
                <Square className="w-3 h-3" aria-hidden="true" />
                Stopp
              </button>
            )}
          </div>
        </div>

        {/* 3-column Living HUD grid: Left Panels | Arc Core | Right Panels */}
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-[240px_1fr_240px] gap-4 items-center">
          {/* Left numbered HUD panels */}
          <div className="order-2 lg:order-1 grid grid-cols-2 lg:grid-cols-1 gap-3">
            <HudPanel
              number="01"
              title="Wetter"
              accentColor={palette.primary}
              borderColor={palette.border}
              onClick={() => onNavigateSection('weather')}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {currentTemp !== null ? `${currentTemp}°` : '—'}
                </span>
                <span className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                  {currentCond}
                </span>
              </div>
              <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-1">
                Wind {activeWeather ? Math.round(activeWeather.current.windSpeed) : '—'} km/h ·{' '}
                Feuchte {activeWeather ? Math.round(activeWeather.current.humidity) : '—'}%
              </p>
            </HudPanel>

            <HudPanel
              number="02"
              title="Luft"
              accentColor={palette.primary}
              borderColor={palette.border}
              onClick={() => onNavigateSection('air')}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {aqiVal !== null ? Math.round(aqiVal) : '—'}
                </span>
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                  {aqiMeta ? aqiMeta.label : 'EU-AQI'}
                </span>
              </div>
              <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-1">
                PM2.5 {activeWeather?.airQuality?.current?.pm25 ?? '—'} µg/m³
              </p>
            </HudPanel>
          </div>

          {/* Center Arc Core */}
          <div className="order-1 lg:order-2 flex flex-col items-center justify-center py-2">
            <ArcCoreCenter
              state={orbState}
              look={look}
              cpuPercent={systemMetrics?.cpuPercent ?? null}
              memoryPercent={systemMetrics?.memoryPercent ?? null}
              onPrimaryAction={toggleListening}
            />
          </div>

          {/* Right numbered HUD panels */}
          <div className="order-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
            <HudPanel
              number="03"
              title="Systeme"
              accentColor={palette.primary}
              borderColor={palette.border}
              onClick={() => toggleDrawer('system')}
            >
              <div className="flex items-center justify-around gap-3 pt-0.5">
                <RingGauge
                  label="CPU"
                  percent={systemMetrics?.cpuPercent ?? null}
                  accentColor={palette.primary}
                  size={56}
                />
                <RingGauge
                  label="RAM"
                  percent={systemMetrics?.memoryPercent ?? null}
                  accentColor="#818cf8"
                  size={56}
                />
                <RingGauge
                  label="DISK"
                  percent={systemMetrics?.diskPercent ?? null}
                  accentColor="#34d399"
                  size={56}
                />
              </div>
            </HudPanel>

            <HudPanel
              number="04"
              title="Orte"
              accentColor={palette.primary}
              borderColor={palette.border}
            >
              <div className="space-y-1">
                {locations.slice(0, 3).map((loc) => {
                  const w = weatherById[loc.id];
                  const isAct = loc.id === activeLocation.id;
                  return (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => onSelectLocation(loc.id)}
                      className={`w-full flex items-center justify-between text-xs px-2 py-1 rounded-lg transition-colors ${
                        isAct
                          ? 'bg-slate-900/10 dark:bg-white/12 font-semibold text-slate-900 dark:text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/8'
                      }`}
                    >
                      <span className="truncate">{loc.name}</span>
                      <span className="font-mono tabular-nums shrink-0 ml-2">
                        {w ? `${Math.round(w.current.temperature)}°` : '—'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </HudPanel>
          </div>
        </div>

        {/* Single active Mark-LVIII Pop-up Drawer */}
        {openDrawer && (
          <div className="relative z-20 mt-5">
            <Mark58Drawers
              openDrawer={openDrawer}
              onClose={() => setOpenDrawer(null)}
              look={look}
              onChangeLook={updateLook}
              memories={memories}
              onAddMemory={addMemory}
              onRemoveMemory={(id) =>
                setMemories((prev) => prev.filter((m) => m.id !== id))
              }
              reminders={reminders}
              onAddReminder={addReminder}
              onToggleReminder={(id) =>
                setReminders((prev) =>
                  prev.map((r) =>
                    r.id === id ? { ...r, completed: !r.completed } : r
                  )
                )
              }
              onRemoveReminder={(id) =>
                setReminders((prev) => prev.filter((r) => r.id !== id))
              }
              systemMetrics={systemMetrics}
              ttsSettings={ttsSettings}
              onChangeTtsSettings={updateTtsSettings}
              onTestVoice={(voiceId) =>
                void speakWithEdgeTts(
                  'Hallo, ich bin JARVIS. Alle Systeme laufen normal.',
                  voiceId,
                  true
                )
              }
              isTestingVoice={isTestingVoice}
            />
          </div>
        )}

        {/* Mark-LVIII Bottom Round-Button Dock */}
        <div className="relative z-10 mt-5 pt-4 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
          {[
            {
              id: 'briefing',
              label: 'BRIEFING',
              icon: Sparkles,
              active: false,
              onClick: () => void sendMessage(QUICK_PROMPTS[0].prompt),
            },
            {
              id: 'memory',
              label: `MEMORY${memories.length > 0 ? ` (${memories.length})` : ''}`,
              icon: Brain,
              active: openDrawer === 'memory',
              onClick: () => toggleDrawer('memory'),
            },
            {
              id: 'reminders',
              label: `REMINDERS${openRemindersCount > 0 ? ` (${openRemindersCount})` : ''}`,
              icon: Bell,
              active: openDrawer === 'reminders',
              onClick: () => toggleDrawer('reminders'),
            },
            {
              id: 'system',
              label: 'SYSTEM',
              icon: Cpu,
              active: openDrawer === 'system',
              onClick: () => toggleDrawer('system'),
            },
            {
              id: 'look',
              label: 'LOOK',
              icon: Palette,
              active: openDrawer === 'look',
              onClick: () => toggleDrawer('look'),
            },
            {
              id: 'voice',
              label: 'VOICE',
              icon: Volume2,
              active: openDrawer === 'voice',
              onClick: () => toggleDrawer('voice'),
            },
          ].map((btn) => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={btn.onClick}
                disabled={btn.id === 'briefing' && isLoading}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-[11px] font-mono tracking-wider border transition-colors ${
                  btn.active
                    ? 'text-slate-950 border-transparent font-semibold'
                    : 'bg-white/75 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/15 hover:border-sky-400'
                }`}
                style={btn.active ? { backgroundColor: palette.primary } : undefined}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{btn.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              if (ttsSettings.enabled) stopSpeaking();
              updateTtsSettings({ enabled: !ttsSettings.enabled });
            }}
            aria-label={ttsSettings.enabled ? 'Stimme deaktivieren' : 'Stimme aktivieren'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/75 dark:bg-slate-900/80 border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:border-sky-400 transition-colors"
            title={ttsSettings.enabled ? 'Edge TTS an' : 'Edge TTS aus'}
          >
            {ttsSettings.enabled ? (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </section>

      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 flex items-start gap-2.5 text-sm text-rose-700 dark:text-rose-200"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Compact Command Console / Conversation Thread */}
      <section className="rounded-2xl bg-white/80 dark:bg-slate-950/70 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200/70 dark:border-white/10">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((item) => (
              <button
                key={item.label}
                type="button"
                disabled={isLoading}
                onClick={() => void sendMessage(item.prompt)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 dark:bg-white/8 text-slate-700 dark:text-slate-200 hover:bg-sky-600 hover:text-white disabled:opacity-50 transition-colors"
              >
                {item.label}
              </button>
            ))}
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                setMessages([]);
                setError(null);
              }}
              className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-rose-400 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Leeren
            </button>
          )}
        </div>

        <div className="min-h-[160px] max-h-[300px] overflow-y-auto p-4 space-y-3">
          {messages.length === 0 && !isLoading && (
            <p className="text-xs text-center text-slate-500 dark:text-slate-400 py-8">
              Sag z. B. „Erinnere mich um 18:00 ans Lüften“, „Merk dir, dass ich Fahrrad fahre“ oder „Wechsle zu München“.
            </p>
          )}

          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    isUser
                      ? 'text-slate-950 font-medium rounded-br-md'
                      : 'bg-slate-100/95 dark:bg-white/8 text-slate-900 dark:text-slate-100 border border-slate-200/70 dark:border-white/10 rounded-bl-md'
                  }`}
                  style={isUser ? { backgroundColor: palette.primary } : undefined}
                >
                  <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                  {msg.toolLog && msg.toolLog.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {msg.toolLog.map((entry, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                        >
                          <Check className="w-3 h-3" aria-hidden="true" />
                          {entry}
                        </span>
                      ))}
                    </div>
                  )}
                  <div
                    className={`mt-1.5 flex items-center gap-3 text-[10px] font-mono ${
                      isUser
                        ? 'text-slate-900/70 justify-end'
                        : 'text-slate-500 dark:text-slate-400 justify-between'
                    }`}
                  >
                    <span>
                      {isUser ? 'DU' : 'JARVIS'} · {msg.createdAt}
                    </span>
                    {!isUser && (
                      <button
                        type="button"
                        onClick={() => void speakWithEdgeTts(msg.text)}
                        className="inline-flex items-center gap-1 hover:text-sky-400 transition-colors"
                      >
                        <Volume2 className="w-3 h-3" aria-hidden="true" />
                        Vorlesen
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {isLoading && (
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400 px-2">
              JARVIS verarbeitet Anfrage & Tools ...
            </div>
          )}

          {isListening && (
            <div className="flex justify-end">
              <div className="rounded-xl px-3 py-2 bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-200">
                {interimTranscript || 'Sprich jetzt ...'}
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="border-t border-slate-200/80 dark:border-white/10 p-3 flex items-center gap-2 bg-slate-50/70 dark:bg-slate-950/50"
        >
          <button
            type="button"
            onClick={toggleListening}
            aria-label={isListening ? 'Aufnahme stoppen' : 'Spracheingabe starten'}
            title={
              speechSupported
                ? 'Spracheingabe (Deutsch)'
                : 'Spracheingabe im Browser nicht verfügbar'
            }
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors border ${
              isListening
                ? 'bg-emerald-500 text-white border-emerald-400'
                : 'bg-white dark:bg-white/8 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/10'
            }`}
          >
            {isListening ? (
              <MicOff className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Mic className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Befehl oder Frage an JARVIS ..."
            disabled={isLoading}
            className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-white dark:bg-white/8 border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/50"
          />

          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            aria-label="Nachricht senden"
            className="h-10 px-4 rounded-xl text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 shrink-0"
            style={{ backgroundColor: palette.primary }}
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Senden</span>
          </button>
        </form>
      </section>
    </div>
  );
}
