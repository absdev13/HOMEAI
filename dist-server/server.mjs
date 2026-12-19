// server.ts
import "dotenv/config";
import express from "express";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import { EdgeTTS } from "@andresaya/edge-tts";

// src/utils/haProxyValidation.ts
function parseConfiguredHaUrl(rawUrl) {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// src/utils/weatherHelpers.ts
function parseCoordinates(latRaw, lonRaw) {
  const lat = typeof latRaw === "number" ? latRaw : Number(latRaw);
  const lon = typeof lonRaw === "number" ? lonRaw : Number(lonRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return null;
  }
  return { lat: Math.round(lat * 1e4) / 1e4, lon: Math.round(lon * 1e4) / 1e4 };
}

// src/utils/edgeTts.ts
var DEFAULT_EDGE_TTS_VOICE = "de-DE-ConradNeural";
var EDGE_TTS_VOICES = [
  {
    id: "de-DE-ConradNeural",
    label: "Conrad",
    gender: "M\xE4nnlich",
    style: "Ruhig & souver\xE4n (JARVIS-Stil)"
  },
  {
    id: "de-DE-KillianNeural",
    label: "Killian",
    gender: "M\xE4nnlich",
    style: "Klar & nat\xFCrlich"
  },
  {
    id: "de-DE-FlorianMultilingualNeural",
    label: "Florian",
    gender: "M\xE4nnlich",
    style: "Modern & mehrsprachig"
  },
  {
    id: "de-DE-KatjaNeural",
    label: "Katja",
    gender: "Weiblich",
    style: "Freundlich & pr\xE4zise"
  },
  {
    id: "de-DE-AmalaNeural",
    label: "Amala",
    gender: "Weiblich",
    style: "Warm & angenehm"
  },
  {
    id: "de-DE-SeraphinaMultilingualNeural",
    label: "Seraphina",
    gender: "Weiblich",
    style: "Modern & mehrsprachig"
  }
];
var ALLOWED_VOICES = new Set(EDGE_TTS_VOICES.map((v) => v.id));
function cleanTextForSpeech(raw) {
  return raw.replace(/[*_`#>~]+/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\s+/g, " ").trim().slice(0, 1500);
}
function sanitizeEdgeTtsInput(raw) {
  if (!raw || typeof raw !== "object") return null;
  const body = raw;
  if (typeof body.text !== "string") return null;
  const text = cleanTextForSpeech(body.text);
  if (!text) return null;
  const requestedVoice = typeof body.voice === "string" ? body.voice.trim() : "";
  const voice = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : DEFAULT_EDGE_TTS_VOICE;
  const rateNumRaw = typeof body.ratePercent === "number" && Number.isFinite(body.ratePercent) ? Math.round(body.ratePercent) : 0;
  const rateClamped = Math.max(-25, Math.min(35, rateNumRaw));
  const rate = `${rateClamped >= 0 ? "+" : ""}${rateClamped}%`;
  const pitchNumRaw = typeof body.pitchHz === "number" && Number.isFinite(body.pitchHz) ? Math.round(body.pitchHz) : -2;
  const pitchClamped = Math.max(-10, Math.min(10, pitchNumRaw));
  const pitch = `${pitchClamped >= 0 ? "+" : ""}${pitchClamped}Hz`;
  return { text, voice, rate, pitch };
}

// src/utils/jarvisPrompt.ts
var MAX_MESSAGES = 12;
var MAX_TEXT_LENGTH = 1200;
function sanitizeJarvisMessages(raw) {
  if (!Array.isArray(raw)) return [];
  const cleaned = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const candidate = item;
    if (candidate.role !== "user" && candidate.role !== "assistant") continue;
    if (typeof candidate.text !== "string") continue;
    const text = candidate.text.trim().slice(0, MAX_TEXT_LENGTH);
    if (!text) continue;
    cleaned.push({ role: candidate.role, text });
  }
  return cleaned.slice(-MAX_MESSAGES);
}
function asFiniteNumber(val) {
  if (typeof val !== "number" || !Number.isFinite(val)) return null;
  return val;
}
function asShortString(val, maxLen = 80) {
  if (typeof val !== "string") return void 0;
  const trimmed = val.trim().slice(0, maxLen);
  return trimmed || void 0;
}
function sanitizeJarvisContext(raw) {
  if (!raw || typeof raw !== "object") return {};
  const src = raw;
  const savedCities = [];
  if (Array.isArray(src.savedCities)) {
    for (const c of src.savedCities.slice(0, 10)) {
      if (!c || typeof c !== "object") continue;
      const city = c;
      const name = asShortString(city.name, 60);
      if (!name) continue;
      savedCities.push({
        name,
        temperature: asFiniteNumber(city.temperature),
        condition: asShortString(city.condition, 60) ?? "Unbekannt"
      });
    }
  }
  const memoryFacts = [];
  if (Array.isArray(src.memoryFacts)) {
    for (const f of src.memoryFacts.slice(0, 20)) {
      const cleaned = asShortString(f, 180);
      if (cleaned) memoryFacts.push(cleaned);
    }
  }
  const reminders = [];
  if (Array.isArray(src.reminders)) {
    for (const r of src.reminders.slice(0, 15)) {
      if (!r || typeof r !== "object") continue;
      const item = r;
      const title = asShortString(item.title, 100);
      if (!title) continue;
      reminders.push({
        title,
        time: asShortString(item.time, 20) ?? "",
        completed: Boolean(item.completed)
      });
    }
  }
  return {
    locationName: asShortString(src.locationName, 80),
    temperature: asFiniteNumber(src.temperature),
    apparentTemperature: asFiniteNumber(src.apparentTemperature),
    condition: asShortString(src.condition, 80),
    humidity: asFiniteNumber(src.humidity),
    windSpeed: asFiniteNumber(src.windSpeed),
    windGusts: asFiniteNumber(src.windGusts),
    pressure: asFiniteNumber(src.pressure),
    precipitation: asFiniteNumber(src.precipitation),
    uvIndexMax: asFiniteNumber(src.uvIndexMax),
    tempMin: asFiniteNumber(src.tempMin),
    tempMax: asFiniteNumber(src.tempMax),
    sunrise: asShortString(src.sunrise, 20),
    sunset: asShortString(src.sunset, 20),
    rainProbabilityNext6h: asFiniteNumber(src.rainProbabilityNext6h),
    europeanAqi: asFiniteNumber(src.europeanAqi),
    aqiLabel: asShortString(src.aqiLabel, 40),
    pm25: asFiniteNumber(src.pm25),
    pm10: asFiniteNumber(src.pm10),
    ozone: asFiniteNumber(src.ozone),
    haConnected: Boolean(src.haConnected),
    savedCities,
    memoryFacts,
    reminders,
    systemCpuPercent: asFiniteNumber(src.systemCpuPercent),
    systemMemoryPercent: asFiniteNumber(src.systemMemoryPercent),
    systemDiskPercent: asFiniteNumber(src.systemDiskPercent),
    systemUptimeSeconds: asFiniteNumber(src.systemUptimeSeconds)
  };
}
function buildJarvisSystemInstruction(ctx, nowIso = (/* @__PURE__ */ new Date()).toISOString()) {
  const lines = [
    "Du bist JARVIS (Mark LVIII Web Edition), der ruhige, pr\xE4zise und leicht charismatische KI-Assistent im HOMEAI-Dashboard auf einem ZimaOS-Server.",
    "Antworte immer auf Deutsch, in nat\xFCrlichen, gut vorlesbaren S\xE4tzen (standardm\xE4\xDFig 2 bis 4 S\xE4tze, ohne unn\xF6tiges Markdown wie Tabellen oder Sternchen).",
    "Nutze die aktuellen Live-Wetter-, Luft- und Serverdaten unten. Erfinde keine Messwerte, die nicht vorliegen.",
    "Mark-LVIII Tool-Regeln:",
    "- Speichere mit `remember_fact` NUR echte Fakten oder Vorlieben, die der Nutzer \xFCber sich selbst nennt (NIEMALS Begr\xFC\xDFungen, Fragen oder Smalltalk).",
    "- Nutze `create_reminder`, wenn der Nutzer eine Erinnerung oder Aufgabe anlegen m\xF6chte.",
    "- Nutze `switch_city`, wenn der Nutzer zu einem seiner gespeicherten Orte wechseln m\xF6chte.",
    "- Nutze `open_section`, wenn der Nutzer explizit eine andere Ansicht \xF6ffnen m\xF6chte (weather, air, locations, hosting).",
    "- Behaupte niemals, lokale Desktop-Apps oder Betriebssystem-Fenster zu steuern; dies ist die ZimaOS-Web-Edition.",
    `Aktuelle Serverzeit (UTC): ${nowIso}`
  ];
  if (ctx.locationName) {
    lines.push(`Aktiver Ort: ${ctx.locationName}`);
  }
  const weatherBits = [];
  if (ctx.temperature !== null && ctx.temperature !== void 0) {
    weatherBits.push(`Temperatur ${Math.round(ctx.temperature)} \xB0C`);
  }
  if (ctx.apparentTemperature !== null && ctx.apparentTemperature !== void 0) {
    weatherBits.push(`gef\xFChlt ${Math.round(ctx.apparentTemperature)} \xB0C`);
  }
  if (ctx.condition) weatherBits.push(`Zustand: ${ctx.condition}`);
  if (ctx.tempMin !== null && ctx.tempMin !== void 0 && ctx.tempMax !== null && ctx.tempMax !== void 0) {
    weatherBits.push(`Min/Max ${Math.round(ctx.tempMin)}/${Math.round(ctx.tempMax)} \xB0C`);
  }
  if (ctx.humidity !== null && ctx.humidity !== void 0) {
    weatherBits.push(`Luftfeuchtigkeit ${Math.round(ctx.humidity)}%`);
  }
  if (ctx.windSpeed !== null && ctx.windSpeed !== void 0) {
    weatherBits.push(`Wind ${Math.round(ctx.windSpeed)} km/h`);
  }
  if (ctx.windGusts !== null && ctx.windGusts !== void 0) {
    weatherBits.push(`B\xF6en ${Math.round(ctx.windGusts)} km/h`);
  }
  if (ctx.pressure !== null && ctx.pressure !== void 0) {
    weatherBits.push(`Luftdruck ${Math.round(ctx.pressure)} hPa`);
  }
  if (ctx.precipitation !== null && ctx.precipitation !== void 0) {
    weatherBits.push(`Niederschlag ${ctx.precipitation} mm`);
  }
  if (ctx.rainProbabilityNext6h !== null && ctx.rainProbabilityNext6h !== void 0) {
    weatherBits.push(`max. Regenrisiko n\xE4chste 6h: ${Math.round(ctx.rainProbabilityNext6h)}%`);
  }
  if (ctx.uvIndexMax !== null && ctx.uvIndexMax !== void 0) {
    weatherBits.push(`UV-Max ${ctx.uvIndexMax.toFixed(1)}`);
  }
  if (ctx.sunrise) weatherBits.push(`Sonnenaufgang ${ctx.sunrise}`);
  if (ctx.sunset) weatherBits.push(`Sonnenuntergang ${ctx.sunset}`);
  if (weatherBits.length > 0) {
    lines.push(`Wetterdaten: ${weatherBits.join(", ")}`);
  }
  const airBits = [];
  if (ctx.europeanAqi !== null && ctx.europeanAqi !== void 0) {
    airBits.push(
      `EU-AQI ${Math.round(ctx.europeanAqi)}${ctx.aqiLabel ? ` (${ctx.aqiLabel})` : ""}`
    );
  }
  if (ctx.pm25 !== null && ctx.pm25 !== void 0) airBits.push(`PM2.5 ${ctx.pm25} \xB5g/m\xB3`);
  if (ctx.pm10 !== null && ctx.pm10 !== void 0) airBits.push(`PM10 ${ctx.pm10} \xB5g/m\xB3`);
  if (ctx.ozone !== null && ctx.ozone !== void 0) airBits.push(`Ozon ${ctx.ozone} \xB5g/m\xB3`);
  if (airBits.length > 0) {
    lines.push(`Luftqualit\xE4t: ${airBits.join(", ")}`);
  }
  const sysBits = [];
  if (ctx.systemCpuPercent !== null && ctx.systemCpuPercent !== void 0) {
    sysBits.push(`CPU ${Math.round(ctx.systemCpuPercent)}%`);
  }
  if (ctx.systemMemoryPercent !== null && ctx.systemMemoryPercent !== void 0) {
    sysBits.push(`RAM ${Math.round(ctx.systemMemoryPercent)}%`);
  }
  if (ctx.systemDiskPercent !== null && ctx.systemDiskPercent !== void 0) {
    sysBits.push(`Disk ${Math.round(ctx.systemDiskPercent)}%`);
  }
  if (sysBits.length > 0) {
    lines.push(`Server-Systemstatus: ${sysBits.join(", ")}`);
  }
  if (ctx.savedCities && ctx.savedCities.length > 0) {
    const cityList = ctx.savedCities.map(
      (c) => `${c.name}: ${c.temperature !== null ? `${Math.round(c.temperature)} \xB0C` : "unbekannt"} (${c.condition})`
    ).join("; ");
    lines.push(`Gespeicherte Orte: ${cityList}`);
  }
  if (ctx.memoryFacts && ctx.memoryFacts.length > 0) {
    lines.push(`Gespeicherte Fakten \xFCber den Nutzer (MEMORY): ${ctx.memoryFacts.join(" | ")}`);
  }
  if (ctx.reminders && ctx.reminders.length > 0) {
    const open = ctx.reminders.filter((r) => !r.completed);
    if (open.length > 0) {
      lines.push(
        `Offene Erinnerungen: ${open.map((r) => r.time ? `${r.title} (${r.time})` : r.title).join("; ")}`
      );
    }
  }
  lines.push(
    ctx.haConnected ? "Home Assistant Umweltsensoren: verbunden." : "Datenquelle: Open-Meteo Live (kein Home Assistant verbunden)."
  );
  return lines.join("\n");
}
function formatJarvisTranscriptInput(messages) {
  if (messages.length === 1) {
    return messages[0].text;
  }
  const history = messages.slice(0, -1);
  const latest = messages[messages.length - 1];
  const historyText = history.map((m) => `${m.role === "user" ? "Nutzer" : "JARVIS"}: ${m.text}`).join("\n");
  return `Bisheriger Gespr\xE4chsverlauf:
${historyText}

Aktuelle Anfrage des Nutzers:
${latest.text}`;
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT) || 3e3;
var IS_PROD = process.env.NODE_ENV === "production";
var weatherCache = /* @__PURE__ */ new Map();
var WEATHER_CACHE_TTL_MS = 5 * 60 * 1e3;
var ttsCache = /* @__PURE__ */ new Map();
var TTS_CACHE_TTL_MS = 10 * 60 * 1e3;
var TTS_CACHE_MAX_ENTRIES = 24;
var prevCpuSample = null;
function sampleCpuPercent() {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    idle += cpu.times.idle;
    total += cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.idle + cpu.times.irq;
  }
  if (!prevCpuSample) {
    prevCpuSample = { idle, total };
    const load1m = os.loadavg()[0] ?? 0;
    const cores = Math.max(1, cpus.length);
    return Math.min(100, Math.max(1, Math.round(load1m / cores * 100)));
  }
  const deltaIdle = idle - prevCpuSample.idle;
  const deltaTotal = total - prevCpuSample.total;
  prevCpuSample = { idle, total };
  if (deltaTotal <= 0) {
    return 0;
  }
  return Math.min(100, Math.max(0, Math.round((1 - deltaIdle / deltaTotal) * 100)));
}
function readDiskStats() {
  try {
    const stats = fs.statfsSync("/");
    const total = stats.blocks * stats.bsize;
    const available = stats.bavail * stats.bsize;
    const used = Math.max(0, total - available);
    const gb = 1024 ** 3;
    return {
      diskPercent: total > 0 ? Math.min(100, Math.round(used / total * 100)) : null,
      diskUsedGb: total > 0 ? Number((used / gb).toFixed(1)) : null,
      diskTotalGb: total > 0 ? Number((total / gb).toFixed(1)) : null
    };
  } catch {
    return { diskPercent: null, diskUsedGb: null, diskTotalGb: null };
  }
}
var MARK58_TOOLS = [
  {
    type: "function",
    name: "remember_fact",
    description: "Speichert einen echten, dauerhaften Fakt oder eine Vorliebe \xFCber den Nutzer im MEMORY-Speicher. Niemals f\xFCr Begr\xFC\xDFungen, Fragen oder Smalltalk aufrufen.",
    parameters: {
      type: "object",
      properties: {
        fact: {
          type: "string",
          description: 'Kurzer, klarer Fakt auf Deutsch, z. B. "F\xE4hrt t\xE4glich mit dem Fahrrad".'
        }
      },
      required: ["fact"]
    }
  },
  {
    type: "function",
    name: "create_reminder",
    description: "Erstellt eine Erinnerung oder Aufgabe im REMINDERS-Panel von HOMEAI.",
    parameters: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "Kurzer Titel der Erinnerung auf Deutsch."
        },
        time: {
          type: "string",
          description: 'Optionale Uhrzeit oder Zeitpunkt, z. B. "18:30" oder "Morgen 08:00".'
        }
      },
      required: ["title"]
    }
  },
  {
    type: "function",
    name: "switch_city",
    description: "Wechselt den aktiven Wetter-Ort im Dashboard zu einem gespeicherten Ort.",
    parameters: {
      type: "object",
      properties: {
        cityName: {
          type: "string",
          description: 'Name der gespeicherten Stadt, z. B. "M\xFCnchen" oder "Hamburg".'
        }
      },
      required: ["cityName"]
    }
  },
  {
    type: "function",
    name: "open_section",
    description: "\xD6ffnet eine andere Ansicht im HOMEAI-Dashboard.",
    parameters: {
      type: "object",
      properties: {
        section: {
          type: "string",
          enum: ["weather", "air", "locations", "hosting"],
          description: "Ziel-Ansicht im Dashboard."
        }
      },
      required: ["section"]
    }
  }
];
function resolveDistDir() {
  const candidates = [
    path.resolve(process.cwd(), "dist"),
    path.resolve(__dirname, "dist"),
    path.resolve(__dirname, "..", "dist")
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "index.html"))) {
      return dir;
    }
  }
  return candidates[0];
}
async function createServer() {
  const app = express();
  app.use(express.json({ limit: "64kb" }));
  const getJarvisApiKey = () => {
    const key = process.env.GEMINI_API_KEY?.trim() || "";
    if (!key || key === "MY_GEMINI_API_KEY") return "";
    return key;
  };
  let geminiClient = null;
  let cachedGeminiKey = "";
  const getGeminiClient = () => {
    const apiKey = getJarvisApiKey();
    if (!apiKey) return null;
    if (!geminiClient || cachedGeminiKey !== apiKey) {
      geminiClient = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } }
      });
      cachedGeminiKey = apiKey;
    }
    return geminiClient;
  };
  const getHaConfig = () => {
    const baseUrl = parseConfiguredHaUrl(process.env.HA_URL);
    const token = process.env.HA_TOKEN?.trim() || "";
    const isPlaceholder = !token || token === "YOUR_HOME_ASSISTANT_LONG_LIVED_TOKEN" || token === "DEIN_LANGLEBIGES_HA_TOKEN";
    return {
      configured: Boolean(baseUrl && !isPlaceholder),
      baseUrl,
      token
    };
  };
  app.get("/api/weather", async (req, res) => {
    const coords = parseCoordinates(req.query.lat, req.query.lon);
    if (!coords) {
      res.status(400).json({ error: "Ung\xFCltige Koordinaten." });
      return;
    }
    const cacheKey = `${coords.lat},${coords.lon}`;
    const cached = weatherCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }
    try {
      const forecastUrl = new URL("https://api.open-meteo.com/v1/forecast");
      forecastUrl.searchParams.set("latitude", String(coords.lat));
      forecastUrl.searchParams.set("longitude", String(coords.lon));
      forecastUrl.searchParams.set(
        "current",
        "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m"
      );
      forecastUrl.searchParams.set(
        "hourly",
        "temperature_2m,precipitation_probability,weather_code"
      );
      forecastUrl.searchParams.set(
        "daily",
        "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,uv_index_max,sunrise,sunset"
      );
      forecastUrl.searchParams.set("forecast_days", "7");
      forecastUrl.searchParams.set("timezone", "auto");
      const airUrl = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
      airUrl.searchParams.set("latitude", String(coords.lat));
      airUrl.searchParams.set("longitude", String(coords.lon));
      airUrl.searchParams.set(
        "current",
        "european_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,ozone"
      );
      airUrl.searchParams.set("hourly", "european_aqi,pm2_5");
      airUrl.searchParams.set("forecast_days", "2");
      airUrl.searchParams.set("timezone", "auto");
      const [forecastRes, airRes] = await Promise.all([
        fetch(forecastUrl, { signal: AbortSignal.timeout(8e3) }),
        fetch(airUrl, { signal: AbortSignal.timeout(8e3) }).catch(() => null)
      ]);
      if (!forecastRes.ok) {
        res.status(502).json({ error: "Wetterdienst antwortet derzeit nicht." });
        return;
      }
      const forecast = await forecastRes.json();
      const currentHourKey = forecast.current.time.slice(0, 13);
      let startIdx = forecast.hourly.time.findIndex(
        (t) => t.startsWith(currentHourKey)
      );
      if (startIdx < 0) startIdx = 0;
      const hourly = forecast.hourly.time.slice(startIdx, startIdx + 24).map((time, offset) => {
        const i = startIdx + offset;
        return {
          time,
          temperature: forecast.hourly.temperature_2m[i] ?? 0,
          precipitationProbability: forecast.hourly.precipitation_probability[i] ?? 0,
          weatherCode: forecast.hourly.weather_code[i] ?? 0
        };
      });
      const daily = forecast.daily.time.map((date, i) => ({
        date,
        weatherCode: forecast.daily.weather_code[i] ?? 0,
        tempMax: forecast.daily.temperature_2m_max[i] ?? 0,
        tempMin: forecast.daily.temperature_2m_min[i] ?? 0,
        precipitationProbabilityMax: forecast.daily.precipitation_probability_max[i] ?? 0,
        precipitationSum: forecast.daily.precipitation_sum[i] ?? 0,
        windSpeedMax: forecast.daily.wind_speed_10m_max[i] ?? 0,
        uvIndexMax: forecast.daily.uv_index_max[i] ?? 0,
        sunrise: forecast.daily.sunrise[i] ?? "",
        sunset: forecast.daily.sunset[i] ?? ""
      }));
      let airQuality = null;
      if (airRes && airRes.ok) {
        const airData = await airRes.json();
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
            carbonMonoxide: airData.current?.carbon_monoxide ?? null
          },
          hourly: times.slice(airStart, airStart + 24).map((time, offset) => {
            const i = airStart + offset;
            return {
              time,
              europeanAqi: airData.hourly?.european_aqi?.[i] ?? null,
              pm25: airData.hourly?.pm2_5?.[i] ?? null
            };
          })
        };
      }
      const payload = {
        location: {
          latitude: forecast.latitude,
          longitude: forecast.longitude,
          timezone: forecast.timezone
        },
        fetchedAt: (/* @__PURE__ */ new Date()).toISOString(),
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
          isDay: forecast.current.is_day === 1
        },
        hourly,
        daily,
        airQuality
      };
      weatherCache.set(cacheKey, {
        expiresAt: Date.now() + WEATHER_CACHE_TTL_MS,
        payload
      });
      res.json(payload);
    } catch {
      res.status(502).json({ error: "Wetterdaten konnten nicht geladen werden." });
    }
  });
  app.get("/api/weather/search", async (req, res) => {
    const raw = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (raw.length < 2 || raw.length > 80) {
      res.json({ results: [] });
      return;
    }
    try {
      const geoUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
      geoUrl.searchParams.set("name", raw);
      geoUrl.searchParams.set("count", "6");
      geoUrl.searchParams.set("language", "de");
      geoUrl.searchParams.set("format", "json");
      const geoRes = await fetch(geoUrl, { signal: AbortSignal.timeout(6e3) });
      if (!geoRes.ok) {
        res.status(502).json({ error: "Orts-Suche nicht erreichbar." });
        return;
      }
      const data = await geoRes.json();
      const results = (data.results ?? []).map((item) => ({
        id: `${item.id}`,
        name: item.name,
        region: item.admin1,
        country: item.country ?? "",
        latitude: item.latitude,
        longitude: item.longitude,
        timezone: item.timezone
      }));
      res.json({ results });
    } catch {
      res.status(502).json({ error: "Fehler bei der Ortssuche." });
    }
  });
  app.get("/api/ha/status", async (_req, res) => {
    const { configured, baseUrl, token } = getHaConfig();
    if (!configured || !baseUrl) {
      res.json({
        mode: "standalone",
        configured: false,
        connected: false,
        hostLabel: "Open-Meteo Live",
        runtime: "ZimaOS Docker Ready"
      });
      return;
    }
    try {
      const response = await fetch(new URL("/api/", baseUrl), {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        signal: AbortSignal.timeout(4e3)
      });
      res.json({
        mode: response.ok ? "live" : "standalone",
        configured: true,
        connected: response.ok,
        hostLabel: baseUrl.host,
        runtime: "ZimaOS Docker"
      });
    } catch {
      res.json({
        mode: "standalone",
        configured: true,
        connected: false,
        hostLabel: baseUrl.host,
        runtime: "ZimaOS Docker"
      });
    }
  });
  app.get("/api/ha/environment", async (_req, res) => {
    const { configured, baseUrl, token } = getHaConfig();
    if (!configured || !baseUrl) {
      res.status(503).json({
        error: "Keine Home-Assistant-Instanz \xFCber HA_URL und HA_TOKEN konfiguriert."
      });
      return;
    }
    try {
      const response = await fetch(new URL("/api/states", baseUrl), {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        signal: AbortSignal.timeout(5e3)
      });
      if (!response.ok) {
        res.status(502).json({ error: "Home Assistant hat einen Fehler gemeldet." });
        return;
      }
      const rawStates = await response.json();
      const ALLOWED_CLASSES = /* @__PURE__ */ new Set([
        "temperature",
        "humidity",
        "pressure",
        "atmospheric_pressure",
        "aqi",
        "pm25",
        "pm10",
        "carbon_dioxide",
        "wind_speed",
        "precipitation"
      ]);
      const sensors = rawStates.filter((s) => {
        if (s.entity_id.startsWith("weather.")) return true;
        if (s.entity_id.startsWith("sensor.")) {
          const dc = s.attributes?.device_class ?? "";
          return ALLOWED_CLASSES.has(dc);
        }
        return false;
      }).slice(0, 24).map((s) => ({
        entityId: s.entity_id,
        name: s.attributes?.friendly_name ?? s.entity_id,
        state: s.state,
        unit: s.attributes?.unit_of_measurement ?? "",
        deviceClass: s.entity_id.startsWith("weather.") ? "weather" : s.attributes?.device_class ?? "sensor"
      }));
      res.json({ sensors });
    } catch {
      res.status(502).json({ error: "Home Assistant konnte nicht erreicht werden." });
    }
  });
  app.get("/api/system/metrics", (_req, res) => {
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
      memoryPercent: totalMem > 0 ? Math.min(100, Math.round(usedMem / totalMem * 100)) : 0,
      memoryUsedGb: Number((usedMem / gb).toFixed(1)),
      memoryTotalGb: Number((totalMem / gb).toFixed(1)),
      diskPercent: disk.diskPercent,
      diskUsedGb: disk.diskUsedGb,
      diskTotalGb: disk.diskTotalGb,
      loadAvg1m: Number((os.loadavg()[0] ?? 0).toFixed(2)),
      uptimeSeconds: Math.floor(os.uptime()),
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  app.get("/api/tts/voices", (_req, res) => {
    res.json({
      engine: "edge-tts",
      defaultVoice: DEFAULT_EDGE_TTS_VOICE,
      voices: EDGE_TTS_VOICES
    });
  });
  app.post("/api/tts", async (req, res) => {
    const parsed = sanitizeEdgeTtsInput(req.body);
    if (!parsed) {
      res.status(400).json({ error: "Ung\xFCltiger Text f\xFCr die Sprachausgabe." });
      return;
    }
    const cacheKey = `${parsed.voice}|${parsed.rate}|${parsed.pitch}|${parsed.text}`;
    const cached = ttsCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader("Content-Type", "audio/mpeg");
      res.setHeader("Cache-Control", "private, max-age=300");
      res.send(cached.buffer);
      return;
    }
    try {
      const tts = new EdgeTTS();
      await tts.synthesize(parsed.text, parsed.voice, {
        rate: parsed.rate,
        pitch: parsed.pitch
      });
      const audioBuffer = tts.toBuffer();
      if (!audioBuffer || audioBuffer.length === 0) {
        res.status(502).json({ error: "Sprachausgabe hat keine Audiodaten geliefert." });
        return;
      }
      if (ttsCache.size >= TTS_CACHE_MAX_ENTRIES) {
        const oldestKey = ttsCache.keys().next().value;
        if (oldestKey) ttsCache.delete(oldestKey);
      }
      ttsCache.set(cacheKey, {
        expiresAt: Date.now() + TTS_CACHE_TTL_MS,
        buffer: audioBuffer
      });
      res.setHeader("Content-Type", "audio/mpeg");
      res.setHeader("Cache-Control", "private, max-age=300");
      res.send(audioBuffer);
    } catch (err) {
      console.error("Edge TTS error:", err);
      res.status(502).json({
        error: "Edge TTS ist gerade nicht erreichbar. Bitte versuche es gleich erneut."
      });
    }
  });
  app.get("/api/jarvis/status", (_req, res) => {
    const available = Boolean(getJarvisApiKey());
    res.json({
      available,
      model: "gemini-helium",
      edition: "Mark-LVIII Web HUD",
      voiceMode: "edge-tts"
    });
  });
  app.post("/api/jarvis/chat", async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: "JARVIS ist derzeit nicht aktiv. Auf deinem ZimaOS-Server wird daf\xFCr die Umgebungsvariable GEMINI_API_KEY ben\xF6tigt."
      });
      return;
    }
    const body = req.body ?? {};
    const messages = sanitizeJarvisMessages(body.messages);
    if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
      res.status(400).json({ error: "Bitte gib eine Nachricht f\xFCr JARVIS ein." });
      return;
    }
    const context = sanitizeJarvisContext(body.context);
    const systemInstruction = buildJarvisSystemInstruction(context);
    const transcriptInput = formatJarvisTranscriptInput(messages);
    try {
      const interaction1 = await ai.interactions.create({
        model: "gemini-helium",
        input: transcriptInput,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: "low" },
        tools: MARK58_TOOLS,
        store: false
      });
      const functionCalls = (interaction1.steps ?? []).filter(
        (step) => step.type === "function_call"
      );
      const actions = [];
      const toolLog = [];
      let finalText = interaction1.output_text?.trim() ?? "";
      if (functionCalls.length > 0) {
        const resultSteps = functionCalls.map((call) => {
          const args = call.arguments ?? {};
          let resultPayload = { status: "ignored" };
          if (call.name === "remember_fact") {
            const fact = typeof args.fact === "string" ? args.fact.trim().slice(0, 180) : "";
            if (fact) {
              actions.push({ type: "remember_fact", fact });
              toolLog.push(`MEMORY: ${fact}`);
              resultPayload = { status: "saved", fact };
            }
          } else if (call.name === "create_reminder") {
            const title = typeof args.title === "string" ? args.title.trim().slice(0, 100) : "";
            const time = typeof args.time === "string" ? args.time.trim().slice(0, 30) : "";
            if (title) {
              actions.push({ type: "create_reminder", title, time });
              toolLog.push(`REMINDER: ${title}${time ? ` (${time})` : ""}`);
              resultPayload = { status: "created", title, time };
            }
          } else if (call.name === "switch_city") {
            const cityName = typeof args.cityName === "string" ? args.cityName.trim().slice(0, 60) : "";
            if (cityName) {
              actions.push({ type: "switch_city", cityName });
              toolLog.push(`ORT: ${cityName}`);
              resultPayload = { status: "switched", cityName };
            }
          } else if (call.name === "open_section") {
            const section = typeof args.section === "string" ? args.section : "";
            if (section === "weather" || section === "air" || section === "locations" || section === "hosting") {
              actions.push({ type: "open_section", section });
              toolLog.push(`ANSICHT: ${section}`);
              resultPayload = { status: "opened", section };
            }
          }
          return {
            type: "function_result",
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(resultPayload)
          };
        });
        const interaction2 = await ai.interactions.create({
          model: "gemini-helium",
          input: [
            { type: "user_input", content: [{ type: "text", text: transcriptInput }] },
            ...interaction1.steps ?? [],
            ...resultSteps
          ],
          system_instruction: systemInstruction,
          generation_config: { thinking_level: "low" },
          tools: MARK58_TOOLS,
          store: false
        });
        finalText = interaction2.output_text?.trim() ?? finalText;
      }
      if (!finalText) {
        if (toolLog.length > 0) {
          finalText = `Erledigt: ${toolLog.join(", ")}.`;
        } else {
          res.status(502).json({
            error: "JARVIS hat keine Antwort zur\xFCckgegeben. Bitte versuche es erneut."
          });
          return;
        }
      }
      res.json({
        reply: finalText,
        model: "gemini-helium",
        actions,
        toolLog
      });
    } catch (err) {
      const errObj = err;
      const status = typeof errObj?.status === "number" ? errObj.status : 0;
      const msg = typeof errObj?.message === "string" ? errObj.message : "";
      if (status === 429 || msg.includes("RESOURCE_EXHAUSTED")) {
        res.status(429).json({
          error: "Das Anfrage-Limit f\xFCr JARVIS wurde kurzzeitig erreicht. Bitte warte einen Moment und versuche es erneut."
        });
        return;
      }
      if (status === 401 || status === 403 || msg.includes("API_KEY_INVALID") || msg.includes("PERMISSION_DENIED")) {
        res.status(403).json({
          error: "JARVIS konnte sich nicht authentifizieren. Bitte pr\xFCfe die hinterlegte API-Konfiguration in den Einstellungen."
        });
        return;
      }
      console.error("JARVIS API error:", err);
      res.status(502).json({
        error: "JARVIS ist gerade nicht erreichbar. Bitte versuche es gleich erneut."
      });
    }
  });
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = resolveDistDir();
    console.log(`Serving static assets from: ${distDir}`);
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build output not found. Run npm run build first.");
      }
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`HOMEAI Wetter & Info listening on http://0.0.0.0:${PORT}`);
  });
}
createServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
