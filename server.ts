import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { EdgeTTS } from '@andresaya/edge-tts';
import { parseConfiguredHaUrl } from './src/utils/haProxyValidation';
import { parseCoordinates } from './src/utils/weatherHelpers';
import {
  DEFAULT_EDGE_TTS_VOICE,
  EDGE_TTS_VOICES,
  sanitizeEdgeTtsInput,
} from './src/utils/edgeTts';
import {
  buildJarvisSystemInstruction,
  formatJarvisTranscriptInput,
  sanitizeJarvisContext,
  sanitizeJarvisMessages,
} from './src/utils/jarvisPrompt';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Lightweight 5-minute in-memory cache for Open-Meteo responses
const weatherCache = new Map<string, { expiresAt: number; payload: unknown }>();
const WEATHER_CACHE_TTL_MS = 5 * 60 * 1000;

// Lightweight in-memory MP3 cache for Edge TTS (avoids repeat network requests on replay)
const ttsCache = new Map<string, { expiresAt: number; buffer: Buffer }>();
const TTS_CACHE_TTL_MS = 10 * 60 * 1000;
const TTS_CACHE_MAX_ENTRIES = 24;

// CPU usage delta tracker for live Mark-LVIII system ring gauges
let prevCpuSample: { idle: number; total: number } | null = null;
function sampleCpuPercent(): number {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    idle += cpu.times.idle;
    total +=
      cpu.times.user +
      cpu.times.nice +
      cpu.times.sys +
      cpu.times.idle +
      cpu.times.irq;
  }
  if (!prevCpuSample) {
    prevCpuSample = { idle, total };
    const load1m = os.loadavg()[0] ?? 0;
    const cores = Math.max(1, cpus.length);
    return Math.min(100, Math.max(1, Math.round((load1m / cores) * 100)));
  }
  const deltaIdle = idle - prevCpuSample.idle;
  const deltaTotal = total - prevCpuSample.total;
  prevCpuSample = { idle, total };
  if (deltaTotal <= 0) {
    return 0;
  }
  return Math.min(100, Math.max(0, Math.round((1 - deltaIdle / deltaTotal) * 100)));
}

function readDiskStats(): {
  diskPercent: number | null;
  diskUsedGb: number | null;
  diskTotalGb: number | null;
} {
  try {
    const stats = fs.statfsSync('/');
    const total = stats.blocks * stats.bsize;
    const available = stats.bavail * stats.bsize;
    const used = Math.max(0, total - available);
    const gb = 1024 ** 3;
    return {
      diskPercent: total > 0 ? Math.min(100, Math.round((used / total) * 100)) : null,
      diskUsedGb: total > 0 ? Number((used / gb).toFixed(1)) : null,
      diskTotalGb: total > 0 ? Number((total / gb).toFixed(1)) : null,
    };
  } catch {
    return { diskPercent: null, diskUsedGb: null, diskTotalGb: null };
  }
}

const MARK58_TOOLS = [
  {
    type: 'function' as const,
    name: 'remember_fact',
    description:
      'Speichert einen echten, dauerhaften Fakt oder eine Vorliebe über den Nutzer im MEMORY-Speicher. Niemals für Begrüßungen, Fragen oder Smalltalk aufrufen.',
    parameters: {
      type: 'object',
      properties: {
        fact: {
          type: 'string',
          description: 'Kurzer, klarer Fakt auf Deutsch, z. B. "Fährt täglich mit dem Fahrrad".',
        },
      },
      required: ['fact'],
    },
  },
  {
    type: 'function' as const,
    name: 'create_reminder',
    description: 'Erstellt eine Erinnerung oder Aufgabe im REMINDERS-Panel von HOMEAI.',
    parameters: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          description: 'Kurzer Titel der Erinnerung auf Deutsch.',
        },
        time: {
          type: 'string',
          description: 'Optionale Uhrzeit oder Zeitpunkt, z. B. "18:30" oder "Morgen 08:00".',
        },
      },
      required: ['title'],
    },
  },
  {
    type: 'function' as const,
    name: 'switch_city',
    description: 'Wechselt den aktiven Wetter-Ort im Dashboard zu einem gespeicherten Ort.',
    parameters: {
      type: 'object',
      properties: {
        cityName: {
          type: 'string',
          description: 'Name der gespeicherten Stadt, z. B. "München" oder "Hamburg".',
        },
      },
      required: ['cityName'],
    },
  },
  {
    type: 'function' as const,
    name: 'open_section',
    description:
      'Öffnet eine Ansicht im HOMEAI-Dashboard. Der sichtbare JARVIS-Mauszeiger fährt auf den Button und klickt ihn an.',
    parameters: {
      type: 'object',
      properties: {
        section: {
          type: 'string',
          enum: [
            'weather',
            'air',
            'locations',
            'jarvis',
            'hosting',
            'settings',
            'workspace',
          ],
          description: 'Ziel-Ansicht im Dashboard.',
        },
      },
      required: ['section'],
    },
  },
  {
    type: 'function' as const,
    name: 'set_appearance',
    description:
      'Ändert live das Design (dark/light) oder die Akzentfarbe des Mark-LVIII HUD mit sichtbarem Mauszeiger.',
    parameters: {
      type: 'object',
      properties: {
        theme: {
          type: 'string',
          enum: ['dark', 'light'],
          description: 'Optionaler Hell-/Dunkelmodus.',
        },
        accent: {
          type: 'string',
          enum: ['cyan', 'amber', 'emerald', 'crimson', 'violet'],
          description: 'Optionale Akzentfarbe für das HUD.',
        },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'edit_workspace_file',
    description:
      'Fährt mit dem sichtbaren Mauszeiger in den Desktop-Agent-Workspace und bearbeitet oder erweitert dort eine Datei live.',
    parameters: {
      type: 'object',
      properties: {
        filename: {
          type: 'string',
          enum: ['notiz.md', 'docker-compose.yml', 'script.py'],
          description: 'Dateiname im Workspace.',
        },
        content: {
          type: 'string',
          description: 'Der neue Inhalt oder der anzuhängende Abschnitt.',
        },
        mode: {
          type: 'string',
          enum: ['replace', 'append'],
          description: 'replace ersetzt die ganze Datei, append hängt unten an.',
        },
      },
      required: ['filename', 'content', 'mode'],
    },
  },
  {
    type: 'function' as const,
    name: 'move_cursor_to_target',
    description:
      'Bewegt den sichtbaren JARVIS-Mauszeiger auf ein UI-Element im Dashboard und klickt optional darauf.',
    parameters: {
      type: 'object',
      properties: {
        targetId: {
          type: 'string',
          enum: [
            'nav-weather',
            'nav-air',
            'nav-locations',
            'nav-jarvis',
            'nav-workspace',
            'nav-hosting',
            'nav-settings',
            'city-selector',
            'workspace-editor',
            'theme-dark',
            'theme-light',
          ],
          description: 'Ziel-Element auf der Oberfläche.',
        },
        label: {
          type: 'string',
          description: 'Kurzes deutsches Label neben dem Mauszeiger.',
        },
        click: {
          type: 'boolean',
          description: 'true für Klick-Animation und Klick-Aktion, false nur zum Zeigen.',
        },
      },
      required: ['targetId', 'label', 'click'],
    },
  },
];

function resolveDistDir(): string {
  const candidates = [
    path.resolve(process.cwd(), 'dist'),
    path.resolve(__dirname, 'dist'),
    path.resolve(__dirname, '..', 'dist'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return candidates[0];
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  const getJarvisApiKey = (): string => {
    const key = process.env.GEMINI_API_KEY?.trim() || '';
    if (!key || key === 'MY_GEMINI_API_KEY') return '';
    return key;
  };

  let geminiClient: GoogleGenAI | null = null;
  let cachedGeminiKey = '';
  const getGeminiClient = (): GoogleGenAI | null => {
    const apiKey = getJarvisApiKey();
    if (!apiKey) return null;
    if (!geminiClient || cachedGeminiKey !== apiKey) {
      geminiClient = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      cachedGeminiKey = apiKey;
    }
    return geminiClient;
  };

  const getHaConfig = () => {
    const baseUrl = parseConfiguredHaUrl(process.env.HA_URL);
    const token = process.env.HA_TOKEN?.trim() || '';
    const isPlaceholder =
      !token ||
      token === 'YOUR_HOME_ASSISTANT_LONG_LIVED_TOKEN' ||
      token === 'DEIN_LANGLEBIGES_HA_TOKEN';
    return {
      configured: Boolean(baseUrl && !isPlaceholder),
      baseUrl,
      token,
    };
  };

  // Live weather + air quality proxy (Open-Meteo — free, no API key required)
  app.get('/api/weather', async (req, res) => {
    const coords = parseCoordinates(req.query.lat, req.query.lon);
    if (!coords) {
      res.status(400).json({ error: 'Ungültige Koordinaten.' });
      return;
    }

    const cacheKey = `${coords.lat},${coords.lon}`;
    const cached = weatherCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    try {
      const forecastUrl = new URL('https://api.open-meteo.com/v1/forecast');
      forecastUrl.searchParams.set('latitude', String(coords.lat));
      forecastUrl.searchParams.set('longitude', String(coords.lon));
      forecastUrl.searchParams.set(
        'current',
        'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m'
      );
      forecastUrl.searchParams.set(
        'hourly',
        'temperature_2m,precipitation_probability,weather_code'
      );
      forecastUrl.searchParams.set(
        'daily',
        'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,uv_index_max,sunrise,sunset'
      );
      forecastUrl.searchParams.set('forecast_days', '7');
      forecastUrl.searchParams.set('timezone', 'auto');

      const airUrl = new URL('https://air-quality-api.open-meteo.com/v1/air-quality');
      airUrl.searchParams.set('latitude', String(coords.lat));
      airUrl.searchParams.set('longitude', String(coords.lon));
      airUrl.searchParams.set(
        'current',
        'european_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,ozone'
      );
      airUrl.searchParams.set('hourly', 'european_aqi,pm2_5');
      airUrl.searchParams.set('forecast_days', '2');
      airUrl.searchParams.set('timezone', 'auto');

      const [forecastRes, airRes] = await Promise.all([
        fetch(forecastUrl, { signal: AbortSignal.timeout(8000) }),
        fetch(airUrl, { signal: AbortSignal.timeout(8000) }).catch(() => null),
      ]);

      if (!forecastRes.ok) {
        res.status(502).json({ error: 'Wetterdienst antwortet derzeit nicht.' });
        return;
      }

      const forecast = (await forecastRes.json()) as {
        latitude: number;
        longitude: number;
        timezone: string;
        current: {
          time: string;
          temperature_2m: number;
          apparent_temperature: number;
          relative_humidity_2m: number;
          precipitation: number;
          weather_code: number;
          cloud_cover: number;
          pressure_msl: number;
          wind_speed_10m: number;
          wind_direction_10m: number;
          wind_gusts_10m: number;
          is_day: number;
        };
        hourly: {
          time: string[];
          temperature_2m: number[];
          precipitation_probability: number[];
          weather_code: number[];
        };
        daily: {
          time: string[];
          weather_code: number[];
          temperature_2m_max: number[];
          temperature_2m_min: number[];
          precipitation_probability_max: number[];
          precipitation_sum: number[];
          wind_speed_10m_max: number[];
          uv_index_max: number[];
          sunrise: string[];
          sunset: string[];
        };
      };

      const currentHourKey = forecast.current.time.slice(0, 13);
      let startIdx = forecast.hourly.time.findIndex((t) =>
        t.startsWith(currentHourKey)
      );
      if (startIdx < 0) startIdx = 0;

      const hourly = forecast.hourly.time
        .slice(startIdx, startIdx + 24)
        .map((time, offset) => {
          const i = startIdx + offset;
          return {
            time,
            temperature: forecast.hourly.temperature_2m[i] ?? 0,
            precipitationProbability:
              forecast.hourly.precipitation_probability[i] ?? 0,
            weatherCode: forecast.hourly.weather_code[i] ?? 0,
          };
        });

      const daily = forecast.daily.time.map((date, i) => ({
        date,
        weatherCode: forecast.daily.weather_code[i] ?? 0,
        tempMax: forecast.daily.temperature_2m_max[i] ?? 0,
        tempMin: forecast.daily.temperature_2m_min[i] ?? 0,
        precipitationProbabilityMax:
          forecast.daily.precipitation_probability_max[i] ?? 0,
        precipitationSum: forecast.daily.precipitation_sum[i] ?? 0,
        windSpeedMax: forecast.daily.wind_speed_10m_max[i] ?? 0,
        uvIndexMax: forecast.daily.uv_index_max[i] ?? 0,
        sunrise: forecast.daily.sunrise[i] ?? '',
        sunset: forecast.daily.sunset[i] ?? '',
      }));

      let airQuality: {
        current: {
          europeanAqi: number | null;
          pm25: number | null;
          pm10: number | null;
          ozone: number | null;
          nitrogenDioxide: number | null;
          carbonMonoxide: number | null;
        };
        hourly: Array<{ time: string; europeanAqi: number | null; pm25: number | null }>;
      } | null = null;

      if (airRes && airRes.ok) {
        const airData = (await airRes.json()) as {
          current?: {
            time?: string;
            european_aqi?: number | null;
            pm2_5?: number | null;
            pm10?: number | null;
            ozone?: number | null;
            nitrogen_dioxide?: number | null;
            carbon_monoxide?: number | null;
          };
          hourly?: {
            time?: string[];
            european_aqi?: Array<number | null>;
            pm2_5?: Array<number | null>;
          };
        };

        const times = airData.hourly?.time ?? [];
        const airHourKey = airData.current?.time?.slice(0, 13) ?? currentHourKey;
        let airStart = times.findIndex((t) => t.startsWith(airHourKey));
        if (airStart < 0) airStart = 0;

        airQuality = {
          current: {
            europeanAqi: airData.current?.european_aqi ?? null,
            pm25: airData.current?.pm2_5 ?? null,
            pm10: airData.current?.pm10 ?? null,
            ozone: airData.current?.ozone ?? null,
            nitrogenDioxide: airData.current?.nitrogen_dioxide ?? null,
            carbonMonoxide: airData.current?.carbon_monoxide ?? null,
          },
          hourly: times.slice(airStart, airStart + 24).map((time, offset) => {
            const i = airStart + offset;
            return {
              time,
              europeanAqi: airData.hourly?.european_aqi?.[i] ?? null,
              pm25: airData.hourly?.pm2_5?.[i] ?? null,
            };
          }),
        };
      }

      const payload = {
        location: {
          latitude: forecast.latitude,
          longitude: forecast.longitude,
          timezone: forecast.timezone,
        },
        fetchedAt: new Date().toISOString(),
        current: {
          time: forecast.current.time,
          temperature: forecast.current.temperature_2m,
          apparentTemperature: forecast.current.apparent_temperature,
          humidity: forecast.current.relative_humidity_2m,
          precipitation: forecast.current.precipitation,
          weatherCode: forecast.current.weather_code,
          cloudCover: forecast.current.cloud_cover,
          pressure: forecast.current.pressure_msl,
          windSpeed: forecast.current.wind_speed_10m,
          windDirection: forecast.current.wind_direction_10m,
          windGusts: forecast.current.wind_gusts_10m,
          isDay: forecast.current.is_day === 1,
        },
        hourly,
        daily,
        airQuality,
      };

      weatherCache.set(cacheKey, {
        expiresAt: Date.now() + WEATHER_CACHE_TTL_MS,
        payload,
      });

      res.json(payload);
    } catch {
      res.status(502).json({ error: 'Wetterdaten konnten nicht geladen werden.' });
    }
  });

  // City geocoding search via Open-Meteo
  app.get('/api/weather/search', async (req, res) => {
    const raw = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (raw.length < 2 || raw.length > 80) {
      res.json({ results: [] });
      return;
    }

    try {
      const geoUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
      geoUrl.searchParams.set('name', raw);
      geoUrl.searchParams.set('count', '6');
      geoUrl.searchParams.set('language', 'de');
      geoUrl.searchParams.set('format', 'json');

      const geoRes = await fetch(geoUrl, { signal: AbortSignal.timeout(6000) });
      if (!geoRes.ok) {
        res.status(502).json({ error: 'Orts-Suche nicht erreichbar.' });
        return;
      }

      const data = (await geoRes.json()) as {
        results?: Array<{
          id: number;
          name: string;
          admin1?: string;
          country?: string;
          latitude: number;
          longitude: number;
          timezone?: string;
        }>;
      };

      const results = (data.results ?? []).map((item) => ({
        id: `${item.id}`,
        name: item.name,
        region: item.admin1,
        country: item.country ?? '',
        latitude: item.latitude,
        longitude: item.longitude,
        timezone: item.timezone,
      }));

      res.json({ results });
    } catch {
      res.status(502).json({ error: 'Fehler bei der Ortssuche.' });
    }
  });

  // Optional Home Assistant connection status (never exposes credentials)
  app.get('/api/ha/status', async (_req, res) => {
    const { configured, baseUrl, token } = getHaConfig();
    if (!configured || !baseUrl) {
      res.json({
        mode: 'standalone',
        configured: false,
        connected: false,
        hostLabel: 'Open-Meteo Live',
        runtime: 'ZimaOS Docker Ready',
      });
      return;
    }

    try {
      const response = await fetch(new URL('/api/', baseUrl), {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(4000),
      });

      res.json({
        mode: response.ok ? 'live' : 'standalone',
        configured: true,
        connected: response.ok,
        hostLabel: baseUrl.host,
        runtime: 'ZimaOS Docker',
      });
    } catch {
      res.json({
        mode: 'standalone',
        configured: true,
        connected: false,
        hostLabel: baseUrl.host,
        runtime: 'ZimaOS Docker',
      });
    }
  });

  // Optional read-only environment sensors (temperature/humidity/pressure/weather) from Home Assistant
  app.get('/api/ha/environment', async (_req, res) => {
    const { configured, baseUrl, token } = getHaConfig();
    if (!configured || !baseUrl) {
      res.status(503).json({
        error: 'Keine Home-Assistant-Instanz über HA_URL und HA_TOKEN konfiguriert.',
      });
      return;
    }

    try {
      const response = await fetch(new URL('/api/states', baseUrl), {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(5000),
      });

      if (!response.ok) {
        res.status(502).json({ error: 'Home Assistant hat einen Fehler gemeldet.' });
        return;
      }

      const rawStates = (await response.json()) as Array<{
        entity_id: string;
        state: string;
        attributes?: {
          friendly_name?: string;
          unit_of_measurement?: string;
          device_class?: string;
        };
      }>;

      const ALLOWED_CLASSES = new Set([
        'temperature',
        'humidity',
        'pressure',
        'atmospheric_pressure',
        'aqi',
        'pm25',
        'pm10',
        'carbon_dioxide',
        'wind_speed',
        'precipitation',
      ]);

      const sensors = rawStates
        .filter((s) => {
          if (s.entity_id.startsWith('weather.')) return true;
          if (s.entity_id.startsWith('sensor.')) {
            const dc = s.attributes?.device_class ?? '';
            return ALLOWED_CLASSES.has(dc);
          }
          return false;
        })
        .slice(0, 24)
        .map((s) => ({
          entityId: s.entity_id,
          name: s.attributes?.friendly_name ?? s.entity_id,
          state: s.state,
          unit: s.attributes?.unit_of_measurement ?? '',
          deviceClass: s.entity_id.startsWith('weather.')
            ? 'weather'
            : s.attributes?.device_class ?? 'sensor',
        }));

      res.json({ sensors });
    } catch {
      res.status(502).json({ error: 'Home Assistant konnte nicht erreicht werden.' });
    }
  });

  // Live host/container system metrics for Mark-LVIII SYSTEMS ring gauges
  app.get('/api/system/metrics', (_req, res) => {
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = Math.max(0, totalMem - freeMem);
    const gb = 1024 ** 3;
    const disk = readDiskStats();
    res.json({
      hostname: os.hostname(),
      platform: os.platform(),
      arch: os.arch(),
      nodeVersion: process.version,
      cpuCores: os.cpus().length,
      cpuPercent: sampleCpuPercent(),
      memoryPercent: totalMem > 0 ? Math.min(100, Math.round((usedMem / totalMem) * 100)) : 0,
      memoryUsedGb: Number((usedMem / gb).toFixed(1)),
      memoryTotalGb: Number((totalMem / gb).toFixed(1)),
      diskPercent: disk.diskPercent,
      diskUsedGb: disk.diskUsedGb,
      diskTotalGb: disk.diskTotalGb,
      loadAvg1m: Number((os.loadavg()[0] ?? 0).toFixed(2)),
      uptimeSeconds: Math.floor(os.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  // Edge TTS neural voices list (no API key required)
  app.get('/api/tts/voices', (_req, res) => {
    res.json({
      engine: 'edge-tts',
      defaultVoice: DEFAULT_EDGE_TTS_VOICE,
      voices: EDGE_TTS_VOICES,
    });
  });

  // Edge TTS synthesis endpoint returning natural German MP3 audio
  app.post('/api/tts', async (req, res) => {
    const parsed = sanitizeEdgeTtsInput(req.body);
    if (!parsed) {
      res.status(400).json({ error: 'Ungültiger Text für die Sprachausgabe.' });
      return;
    }

    const cacheKey = `${parsed.voice}|${parsed.rate}|${parsed.pitch}|${parsed.text}`;
    const cached = ttsCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(cached.buffer);
      return;
    }

    try {
      const tts = new EdgeTTS();
      await tts.synthesize(parsed.text, parsed.voice, {
        rate: parsed.rate,
        pitch: parsed.pitch,
      });
      const audioBuffer = tts.toBuffer();
      if (!audioBuffer || audioBuffer.length === 0) {
        res.status(502).json({ error: 'Sprachausgabe hat keine Audiodaten geliefert.' });
        return;
      }

      if (ttsCache.size >= TTS_CACHE_MAX_ENTRIES) {
        const oldestKey = ttsCache.keys().next().value;
        if (oldestKey) ttsCache.delete(oldestKey);
      }
      ttsCache.set(cacheKey, {
        expiresAt: Date.now() + TTS_CACHE_TTL_MS,
        buffer: audioBuffer,
      });

      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(audioBuffer);
    } catch (err) {
      console.error('Edge TTS error:', err);
      res.status(502).json({
        error: 'Edge TTS ist gerade nicht erreichbar. Bitte versuche es gleich erneut.',
      });
    }
  });

  // Safe allowlisted downloads for the Windows desktop client (.py + .exe builder)
  const WINDOWS_CLIENT_FILES: Record<string, { file: string; mime: string }> = {
    'homeai_windows_client.py': {
      file: 'homeai_windows_client.py',
      mime: 'text/x-python; charset=utf-8',
    },
    'build_exe.bat': {
      file: 'build_exe.bat',
      mime: 'application/x-bat; charset=utf-8',
    },
    'requirements.txt': {
      file: 'requirements.txt',
      mime: 'text/plain; charset=utf-8',
    },
  };

  app.get('/api/clients/windows/:filename', (req, res) => {
    const entry = WINDOWS_CLIENT_FILES[req.params.filename];
    if (!entry) {
      res.status(404).json({ error: 'Datei nicht gefunden.' });
      return;
    }
    const candidates = [
      path.resolve(process.cwd(), 'clients', 'windows', entry.file),
      path.resolve(__dirname, 'clients', 'windows', entry.file),
      path.resolve(__dirname, '..', 'clients', 'windows', entry.file),
    ];
    const targetPath = candidates.find((p) => fs.existsSync(p));
    if (!targetPath) {
      res.status(404).json({ error: 'Client-Datei ist auf dem Server nicht vorhanden.' });
      return;
    }
    res.setHeader('Content-Type', entry.mime);
    res.setHeader('Content-Disposition', `attachment; filename="${entry.file}"`);
    res.sendFile(targetPath);
  });

  // JARVIS AI assistant status (never exposes the API key)
  app.get('/api/jarvis/status', (_req, res) => {
    const available = Boolean(getJarvisApiKey());
    res.json({
      available,
      model: 'gemini-helium',
      edition: 'Mark-LVIII Web HUD',
      voiceMode: 'edge-tts',
    });
  });

  // JARVIS AI assistant chat route via Gemini Interactions API + Mark-LVIII function calling
  app.post('/api/jarvis/chat', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'JARVIS ist derzeit nicht aktiv. Auf deinem ZimaOS-Server wird dafür die Umgebungsvariable GEMINI_API_KEY benötigt.',
      });
      return;
    }

    const body = (req.body ?? {}) as { messages?: unknown; context?: unknown };
    const messages = sanitizeJarvisMessages(body.messages);
    if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
      res.status(400).json({ error: 'Bitte gib eine Nachricht für JARVIS ein.' });
      return;
    }

    const context = sanitizeJarvisContext(body.context);
    const systemInstruction = buildJarvisSystemInstruction(context);
    const transcriptInput = formatJarvisTranscriptInput(messages);

    try {
      const interaction1 = await ai.interactions.create({
        model: 'gemini-helium',
        input: transcriptInput,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        tools: MARK58_TOOLS,
        store: false,
      });

      const functionCalls = (interaction1.steps ?? []).filter(
        (step): step is Extract<typeof step, { type: 'function_call' }> =>
          step.type === 'function_call'
      );

      const actions: Array<
        | { type: 'remember_fact'; fact: string }
        | { type: 'create_reminder'; title: string; time: string }
        | { type: 'switch_city'; cityName: string }
        | {
            type: 'open_section';
            section:
              | 'weather'
              | 'air'
              | 'locations'
              | 'jarvis'
              | 'hosting'
              | 'settings'
              | 'workspace';
          }
        | {
            type: 'set_appearance';
            theme?: 'dark' | 'light';
            accent?: 'cyan' | 'amber' | 'emerald' | 'crimson' | 'violet';
          }
        | {
            type: 'edit_workspace_file';
            filename: 'notiz.md' | 'docker-compose.yml' | 'script.py';
            content: string;
            mode: 'replace' | 'append';
          }
        | {
            type: 'move_cursor_to_target';
            targetId: string;
            label: string;
            click: boolean;
          }
      > = [];
      const toolLog: string[] = [];

      let finalText = interaction1.output_text?.trim() ?? '';

      const VALID_SECTIONS = new Set([
        'weather',
        'air',
        'locations',
        'jarvis',
        'hosting',
        'settings',
        'workspace',
      ]);
      const VALID_ACCENTS = new Set([
        'cyan',
        'amber',
        'emerald',
        'crimson',
        'violet',
      ]);
      const VALID_FILES = new Set([
        'notiz.md',
        'docker-compose.yml',
        'script.py',
      ]);
      const VALID_TARGETS = new Set([
        'nav-weather',
        'nav-air',
        'nav-locations',
        'nav-jarvis',
        'nav-workspace',
        'nav-hosting',
        'nav-settings',
        'city-selector',
        'workspace-editor',
        'theme-dark',
        'theme-light',
      ]);

      if (functionCalls.length > 0) {
        const resultSteps = functionCalls.map((call) => {
          const args = (call.arguments ?? {}) as Record<string, unknown>;
          let resultPayload: Record<string, unknown> = { status: 'ignored' };

          if (call.name === 'remember_fact') {
            const fact = typeof args.fact === 'string' ? args.fact.trim().slice(0, 180) : '';
            if (fact) {
              actions.push({ type: 'remember_fact', fact });
              toolLog.push(`MEMORY: ${fact}`);
              resultPayload = { status: 'saved', fact };
            }
          } else if (call.name === 'create_reminder') {
            const title = typeof args.title === 'string' ? args.title.trim().slice(0, 100) : '';
            const time = typeof args.time === 'string' ? args.time.trim().slice(0, 30) : '';
            if (title) {
              actions.push({ type: 'create_reminder', title, time });
              toolLog.push(`REMINDER: ${title}${time ? ` (${time})` : ''}`);
              resultPayload = { status: 'created', title, time };
            }
          } else if (call.name === 'switch_city') {
            const cityName =
              typeof args.cityName === 'string' ? args.cityName.trim().slice(0, 60) : '';
            if (cityName) {
              actions.push({ type: 'switch_city', cityName });
              toolLog.push(`ORT: ${cityName}`);
              resultPayload = { status: 'switched', cityName };
            }
          } else if (call.name === 'open_section') {
            const section = typeof args.section === 'string' ? args.section : '';
            if (VALID_SECTIONS.has(section)) {
              const typed = section as
                | 'weather'
                | 'air'
                | 'locations'
                | 'jarvis'
                | 'hosting'
                | 'settings'
                | 'workspace';
              actions.push({ type: 'open_section', section: typed });
              toolLog.push(`ANSICHT: ${typed}`);
              resultPayload = { status: 'opened', section: typed };
            }
          } else if (call.name === 'set_appearance') {
            const theme =
              args.theme === 'dark' || args.theme === 'light'
                ? args.theme
                : undefined;
            const accent =
              typeof args.accent === 'string' && VALID_ACCENTS.has(args.accent)
                ? (args.accent as 'cyan' | 'amber' | 'emerald' | 'crimson' | 'violet')
                : undefined;
            if (theme || accent) {
              actions.push({ type: 'set_appearance', theme, accent });
              toolLog.push(
                `DESIGN: ${[theme, accent].filter(Boolean).join(' / ')}`
              );
              resultPayload = { status: 'updated', theme, accent };
            }
          } else if (call.name === 'edit_workspace_file') {
            const filename = typeof args.filename === 'string' ? args.filename : '';
            const content =
              typeof args.content === 'string' ? args.content.slice(0, 4000) : '';
            const mode = args.mode === 'append' ? 'append' : 'replace';
            if (VALID_FILES.has(filename) && content.trim()) {
              const typedFile = filename as
                | 'notiz.md'
                | 'docker-compose.yml'
                | 'script.py';
              actions.push({
                type: 'edit_workspace_file',
                filename: typedFile,
                content,
                mode,
              });
              toolLog.push(`EDITOR (${mode}): ${typedFile}`);
              resultPayload = { status: 'edited', filename: typedFile, mode };
            }
          } else if (call.name === 'move_cursor_to_target') {
            const targetId = typeof args.targetId === 'string' ? args.targetId : '';
            const label =
              typeof args.label === 'string'
                ? args.label.trim().slice(0, 48)
                : targetId;
            const click = Boolean(args.click);
            if (VALID_TARGETS.has(targetId)) {
              actions.push({
                type: 'move_cursor_to_target',
                targetId,
                label,
                click,
              });
              toolLog.push(`MAUS: ${label || targetId}${click ? ' (Klick)' : ''}`);
              resultPayload = { status: 'moved', targetId, click };
            }
          }

          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(resultPayload),
          };
        });

        const interaction2 = await ai.interactions.create({
          model: 'gemini-helium',
          input: [
            { type: 'user_input' as const, content: [{ type: 'text' as const, text: transcriptInput }] },
            ...(interaction1.steps ?? []),
            ...resultSteps,
          ],
          system_instruction: systemInstruction,
          generation_config: { thinking_level: 'low' },
          tools: MARK58_TOOLS,
          store: false,
        });

        finalText = interaction2.output_text?.trim() ?? finalText;
      }

      if (!finalText) {
        if (toolLog.length > 0) {
          finalText = `Erledigt: ${toolLog.join(', ')}.`;
        } else {
          res.status(502).json({
            error: 'JARVIS hat keine Antwort zurückgegeben. Bitte versuche es erneut.',
          });
          return;
        }
      }

      res.json({
        reply: finalText,
        model: 'gemini-helium',
        actions,
        toolLog,
      });
    } catch (err) {
      const errObj = err as { status?: number; message?: string };
      const status = typeof errObj?.status === 'number' ? errObj.status : 0;
      const msg = typeof errObj?.message === 'string' ? errObj.message : '';

      if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error:
            'Das Anfrage-Limit für JARVIS wurde kurzzeitig erreicht. Bitte warte einen Moment und versuche es erneut.',
        });
        return;
      }
      if (
        status === 401 ||
        status === 403 ||
        msg.includes('API_KEY_INVALID') ||
        msg.includes('PERMISSION_DENIED')
      ) {
        res.status(403).json({
          error:
            'JARVIS konnte sich nicht authentifizieren. Bitte prüfe die hinterlegte API-Konfiguration in den Einstellungen.',
        });
        return;
      }

      console.error('JARVIS API error:', err);
      res.status(502).json({
        error: 'JARVIS ist gerade nicht erreichbar. Bitte versuche es gleich erneut.',
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = resolveDistDir();
    console.log(`Serving static assets from: ${distDir}`);
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HOMEAI Wetter & Info listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
