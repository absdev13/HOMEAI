import type { WeatherLocation } from '../types/weather';

export const DEFAULT_LOCATIONS: WeatherLocation[] = [
  {
    id: 'berlin-de',
    name: 'Berlin',
    region: 'Berlin',
    country: 'Deutschland',
    latitude: 52.52,
    longitude: 13.405,
    timezone: 'Europe/Berlin',
  },
  {
    id: 'munich-de',
    name: 'München',
    region: 'Bayern',
    country: 'Deutschland',
    latitude: 48.137,
    longitude: 11.576,
    timezone: 'Europe/Berlin',
  },
  {
    id: 'hamburg-de',
    name: 'Hamburg',
    region: 'Hamburg',
    country: 'Deutschland',
    latitude: 53.551,
    longitude: 9.994,
    timezone: 'Europe/Berlin',
  },
];

export type WeatherCategory =
  | 'clear'
  | 'partly-cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'storm';

export function describeWeatherCode(code: number): {
  label: string;
  category: WeatherCategory;
} {
  if (code === 0) return { label: 'Klarer Himmel', category: 'clear' };
  if (code === 1) return { label: 'Überwiegend klar', category: 'partly-cloudy' };
  if (code === 2) return { label: 'Leicht bewölkt', category: 'partly-cloudy' };
  if (code === 3) return { label: 'Bedeckt', category: 'cloudy' };
  if (code === 45 || code === 48) return { label: 'Nebel', category: 'fog' };
  if (code === 51 || code === 53 || code === 55) return { label: 'Nieselregen', category: 'drizzle' };
  if (code === 56 || code === 57) return { label: 'Gefrierender Nieselregen', category: 'drizzle' };
  if (code === 61 || code === 63) return { label: 'Regen', category: 'rain' };
  if (code === 65) return { label: 'Starker Regen', category: 'rain' };
  if (code === 66 || code === 67) return { label: 'Gefrierender Regen', category: 'rain' };
  if (code === 71 || code === 73 || code === 75 || code === 77) return { label: 'Schneefall', category: 'snow' };
  if (code === 80 || code === 81 || code === 82) return { label: 'Regenschauer', category: 'rain' };
  if (code === 85 || code === 86) return { label: 'Schneeschauer', category: 'snow' };
  if (code === 95 || code === 96 || code === 99) return { label: 'Gewitter', category: 'storm' };
  return { label: 'Wechselhaft', category: 'partly-cloudy' };
}

export function windDirectionLabel(degrees: number): string {
  const directions = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
  const normalized = ((degrees % 360) + 360) % 360;
  return directions[Math.round(normalized / 45) % 8];
}

export function describeEuropeanAqi(aqi: number | null): {
  label: string;
  advice: string;
  tone: 'emerald' | 'sky' | 'amber' | 'rose' | 'slate';
} {
  if (aqi === null || !Number.isFinite(aqi)) {
    return {
      label: 'Keine Daten',
      advice: 'Luftqualitätsdaten sind für diesen Ort aktuell nicht verfügbar.',
      tone: 'slate',
    };
  }
  if (aqi <= 20) {
    return {
      label: 'Sehr gut',
      advice: 'Optimale Luftqualität – ideal zum Lüften und für Sport im Freien.',
      tone: 'emerald',
    };
  }
  if (aqi <= 40) {
    return {
      label: 'Gut',
      advice: 'Angenehme Außenluft ohne relevante Belastung.',
      tone: 'sky',
    };
  }
  if (aqi <= 60) {
    return {
      label: 'Mäßig',
      advice: 'Empfindliche Personen sollten längere Anstrengungen draußen dosieren.',
      tone: 'amber',
    };
  }
  if (aqi <= 80) {
    return {
      label: 'Schlecht',
      advice: 'Stoßlüften kurz halten und starke Belastung im Freien reduzieren.',
      tone: 'rose',
    };
  }
  return {
    label: 'Sehr schlecht',
    advice: 'Fenster möglichst geschlossen halten und Aufenthalt im Freien meiden.',
    tone: 'rose',
  };
}

export function describeUvIndex(uv: number): {
  label: string;
  tone: 'emerald' | 'amber' | 'rose';
} {
  if (uv < 3) return { label: 'Niedrig', tone: 'emerald' };
  if (uv < 6) return { label: 'Mäßig', tone: 'amber' };
  if (uv < 8) return { label: 'Hoch', tone: 'amber' };
  return { label: 'Sehr hoch', tone: 'rose' };
}

export function parseCoordinates(
  latRaw: unknown,
  lonRaw: unknown
): { lat: number; lon: number } | null {
  const lat = typeof latRaw === 'number' ? latRaw : Number(latRaw);
  const lon = typeof lonRaw === 'number' ? lonRaw : Number(lonRaw);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return null;
  }
  return { lat: Math.round(lat * 10000) / 10000, lon: Math.round(lon * 10000) / 10000 };
}

export function formatHourLabel(isoString: string): string {
  const match = isoString.match(/T(\d{2}:\d{2})/);
  return match ? match[1] : isoString;
}

export function formatGermanWeekday(dateString: string, index: number): string {
  if (index === 0) return 'Heute';
  if (index === 1) return 'Morgen';
  const d = new Date(`${dateString}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateString;
  return d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
}
