import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { parseConfiguredHaUrl } from './src/utils/haProxyValidation';
import { parseCoordinates } from './src/utils/weatherHelpers';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Lightweight 5-minute in-memory cache for Open-Meteo responses
const weatherCache = new Map<string, { expiresAt: number; payload: unknown }>();
const WEATHER_CACHE_TTL_MS = 5 * 60 * 1000;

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
