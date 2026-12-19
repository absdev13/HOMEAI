export interface JarvisMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface JarvisCitySummary {
  name: string;
  temperature: number | null;
  condition: string;
}

export interface JarvisContext {
  locationName?: string;
  temperature?: number | null;
  apparentTemperature?: number | null;
  condition?: string;
  humidity?: number | null;
  windSpeed?: number | null;
  windGusts?: number | null;
  pressure?: number | null;
  precipitation?: number | null;
  uvIndexMax?: number | null;
  tempMin?: number | null;
  tempMax?: number | null;
  sunrise?: string;
  sunset?: string;
  rainProbabilityNext6h?: number | null;
  europeanAqi?: number | null;
  aqiLabel?: string;
  pm25?: number | null;
  pm10?: number | null;
  ozone?: number | null;
  haConnected?: boolean;
  savedCities?: JarvisCitySummary[];
  memoryFacts?: string[];
  reminders?: Array<{ title: string; time: string; completed: boolean }>;
  systemCpuPercent?: number | null;
  systemMemoryPercent?: number | null;
  systemDiskPercent?: number | null;
  systemUptimeSeconds?: number | null;
  workspaceFiles?: Array<{ id: string; content: string }>;
}

const MAX_MESSAGES = 12;
const MAX_TEXT_LENGTH = 1200;

export function sanitizeJarvisMessages(raw: unknown): JarvisMessage[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: JarvisMessage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as { role?: unknown; text?: unknown };
    if (candidate.role !== 'user' && candidate.role !== 'assistant') continue;
    if (typeof candidate.text !== 'string') continue;
    const text = candidate.text.trim().slice(0, MAX_TEXT_LENGTH);
    if (!text) continue;
    cleaned.push({ role: candidate.role, text });
  }
  return cleaned.slice(-MAX_MESSAGES);
}

function asFiniteNumber(val: unknown): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  return val;
}

function asShortString(val: unknown, maxLen = 80): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim().slice(0, maxLen);
  return trimmed || undefined;
}

export function sanitizeJarvisContext(raw: unknown): JarvisContext {
  if (!raw || typeof raw !== 'object') return {};
  const src = raw as Record<string, unknown>;
  const savedCities: JarvisCitySummary[] = [];
  if (Array.isArray(src.savedCities)) {
    for (const c of src.savedCities.slice(0, 10)) {
      if (!c || typeof c !== 'object') continue;
      const city = c as Record<string, unknown>;
      const name = asShortString(city.name, 60);
      if (!name) continue;
      savedCities.push({
        name,
        temperature: asFiniteNumber(city.temperature),
        condition: asShortString(city.condition, 60) ?? 'Unbekannt',
      });
    }
  }

  const memoryFacts: string[] = [];
  if (Array.isArray(src.memoryFacts)) {
    for (const f of src.memoryFacts.slice(0, 20)) {
      const cleaned = asShortString(f, 180);
      if (cleaned) memoryFacts.push(cleaned);
    }
  }

  const reminders: Array<{ title: string; time: string; completed: boolean }> = [];
  if (Array.isArray(src.reminders)) {
    for (const r of src.reminders.slice(0, 15)) {
      if (!r || typeof r !== 'object') continue;
      const item = r as Record<string, unknown>;
      const title = asShortString(item.title, 100);
      if (!title) continue;
      reminders.push({
        title,
        time: asShortString(item.time, 20) ?? '',
        completed: Boolean(item.completed),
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
    systemUptimeSeconds: asFiniteNumber(src.systemUptimeSeconds),
    workspaceFiles: Array.isArray(src.workspaceFiles)
      ? src.workspaceFiles
          .slice(0, 5)
          .map((item) => {
            if (!item || typeof item !== 'object') return null;
            const rec = item as Record<string, unknown>;
            const id = asShortString(rec.id, 40);
            if (!id) return null;
            const content =
              typeof rec.content === 'string' ? rec.content.slice(0, 2500) : '';
            return { id, content };
          })
          .filter((v): v is { id: string; content: string } => v !== null)
      : [],
  };
}

export function buildJarvisSystemInstruction(
  ctx: JarvisContext,
  nowIso: string = new Date().toISOString()
): string {
  const lines: string[] = [
    'Du bist JARVIS (Mark LVIII Web Edition), der ruhige, präzise und leicht charismatische KI-Assistent im HOMEAI-Dashboard auf einem ZimaOS-Server.',
    'Antworte immer auf Deutsch, in natürlichen, gut vorlesbaren Sätzen (standardmäßig 2 bis 4 Sätze, ohne unnötiges Markdown wie Tabellen oder Sternchen).',
    'Nutze die aktuellen Live-Wetter-, Luft- und Serverdaten unten. Erfinde keine Messwerte, die nicht vorliegen.',
    'Mark-LVIII Tool-Regeln:',
    '- Speichere mit `remember_fact` NUR echte Fakten oder Vorlieben, die der Nutzer über sich selbst nennt (NIEMALS Begrüßungen, Fragen oder Smalltalk).',
    '- Nutze `create_reminder`, wenn der Nutzer eine Erinnerung oder Aufgabe anlegen möchte.',
    '- Nutze `switch_city`, wenn der Nutzer zu einem seiner gespeicherten Orte wechseln möchte.',
    '- Nutze `open_section`, um zu einer Ansicht zu navigieren (weather, air, locations, jarvis, hosting, settings, workspace). Der sichtbare JARVIS-Mauszeiger fährt dabei automatisch auf den Button und klickt ihn an.',
    '- Nutze `set_appearance`, um das Design (dark/light) oder die HUD-Akzentfarbe (cyan, amber, emerald, crimson, violet) live mit sichtbarem Mauszeiger umzustellen.',
    '- Nutze `edit_workspace_file`, wenn der Nutzer im Desktop-Agent-Workspace etwas schreiben, ändern, ergänzen oder Code erstellen möchte (Dateien: notiz.md, docker-compose.yml, script.py). Der Mauszeiger fährt automatisch in den Editor und tippt den Text live ein.',
    '- Nutze `move_cursor_to_target`, um mit dem sichtbaren Mauszeiger auf ein UI-Element zu zeigen oder es anzuklicken.',
    '- Sei ehrlich zu den Grenzen: Im HOMEAI-Browser kannst du deinen sichtbaren Mauszeiger frei bewegen, klicken und den Workspace bearbeiten. Echte Betriebssystem-Programme außerhalb des Browsers kannst du nur steuern, wenn der Nutzer lokal die optionale Desktop-Bridge verbindet.',
    `Aktuelle Serverzeit (UTC): ${nowIso}`,
  ];

  if (ctx.locationName) {
    lines.push(`Aktiver Ort: ${ctx.locationName}`);
  }
  const weatherBits: string[] = [];
  if (ctx.temperature !== null && ctx.temperature !== undefined) {
    weatherBits.push(`Temperatur ${Math.round(ctx.temperature)} °C`);
  }
  if (ctx.apparentTemperature !== null && ctx.apparentTemperature !== undefined) {
    weatherBits.push(`gefühlt ${Math.round(ctx.apparentTemperature)} °C`);
  }
  if (ctx.condition) weatherBits.push(`Zustand: ${ctx.condition}`);
  if (
    ctx.tempMin !== null &&
    ctx.tempMin !== undefined &&
    ctx.tempMax !== null &&
    ctx.tempMax !== undefined
  ) {
    weatherBits.push(`Min/Max ${Math.round(ctx.tempMin)}/${Math.round(ctx.tempMax)} °C`);
  }
  if (ctx.humidity !== null && ctx.humidity !== undefined) {
    weatherBits.push(`Luftfeuchtigkeit ${Math.round(ctx.humidity)}%`);
  }
  if (ctx.windSpeed !== null && ctx.windSpeed !== undefined) {
    weatherBits.push(`Wind ${Math.round(ctx.windSpeed)} km/h`);
  }
  if (ctx.windGusts !== null && ctx.windGusts !== undefined) {
    weatherBits.push(`Böen ${Math.round(ctx.windGusts)} km/h`);
  }
  if (ctx.pressure !== null && ctx.pressure !== undefined) {
    weatherBits.push(`Luftdruck ${Math.round(ctx.pressure)} hPa`);
  }
  if (ctx.precipitation !== null && ctx.precipitation !== undefined) {
    weatherBits.push(`Niederschlag ${ctx.precipitation} mm`);
  }
  if (ctx.rainProbabilityNext6h !== null && ctx.rainProbabilityNext6h !== undefined) {
    weatherBits.push(`max. Regenrisiko nächste 6h: ${Math.round(ctx.rainProbabilityNext6h)}%`);
  }
  if (ctx.uvIndexMax !== null && ctx.uvIndexMax !== undefined) {
    weatherBits.push(`UV-Max ${ctx.uvIndexMax.toFixed(1)}`);
  }
  if (ctx.sunrise) weatherBits.push(`Sonnenaufgang ${ctx.sunrise}`);
  if (ctx.sunset) weatherBits.push(`Sonnenuntergang ${ctx.sunset}`);
  if (weatherBits.length > 0) {
    lines.push(`Wetterdaten: ${weatherBits.join(', ')}`);
  }

  const airBits: string[] = [];
  if (ctx.europeanAqi !== null && ctx.europeanAqi !== undefined) {
    airBits.push(
      `EU-AQI ${Math.round(ctx.europeanAqi)}${ctx.aqiLabel ? ` (${ctx.aqiLabel})` : ''}`
    );
  }
  if (ctx.pm25 !== null && ctx.pm25 !== undefined) airBits.push(`PM2.5 ${ctx.pm25} µg/m³`);
  if (ctx.pm10 !== null && ctx.pm10 !== undefined) airBits.push(`PM10 ${ctx.pm10} µg/m³`);
  if (ctx.ozone !== null && ctx.ozone !== undefined) airBits.push(`Ozon ${ctx.ozone} µg/m³`);
  if (airBits.length > 0) {
    lines.push(`Luftqualität: ${airBits.join(', ')}`);
  }

  const sysBits: string[] = [];
  if (ctx.systemCpuPercent !== null && ctx.systemCpuPercent !== undefined) {
    sysBits.push(`CPU ${Math.round(ctx.systemCpuPercent)}%`);
  }
  if (ctx.systemMemoryPercent !== null && ctx.systemMemoryPercent !== undefined) {
    sysBits.push(`RAM ${Math.round(ctx.systemMemoryPercent)}%`);
  }
  if (ctx.systemDiskPercent !== null && ctx.systemDiskPercent !== undefined) {
    sysBits.push(`Disk ${Math.round(ctx.systemDiskPercent)}%`);
  }
  if (sysBits.length > 0) {
    lines.push(`Server-Systemstatus: ${sysBits.join(', ')}`);
  }

  if (ctx.savedCities && ctx.savedCities.length > 0) {
    const cityList = ctx.savedCities
      .map(
        (c) =>
          `${c.name}: ${c.temperature !== null ? `${Math.round(c.temperature)} °C` : 'unbekannt'} (${c.condition})`
      )
      .join('; ');
    lines.push(`Gespeicherte Orte: ${cityList}`);
  }

  if (ctx.memoryFacts && ctx.memoryFacts.length > 0) {
    lines.push(`Gespeicherte Fakten über den Nutzer (MEMORY): ${ctx.memoryFacts.join(' | ')}`);
  }

  if (ctx.reminders && ctx.reminders.length > 0) {
    const open = ctx.reminders.filter((r) => !r.completed);
    if (open.length > 0) {
      lines.push(
        `Offene Erinnerungen: ${open.map((r) => (r.time ? `${r.title} (${r.time})` : r.title)).join('; ')}`
      );
    }
  }

  if (ctx.workspaceFiles && ctx.workspaceFiles.length > 0) {
    lines.push('Aktuelle Dateien im Desktop-Agent-Workspace:');
    for (const file of ctx.workspaceFiles) {
      lines.push(`--- ${file.id} ---\n${file.content}`);
    }
  }

  lines.push(
    ctx.haConnected
      ? 'Home Assistant Umweltsensoren: verbunden.'
      : 'Datenquelle: Open-Meteo Live (kein Home Assistant verbunden).'
  );

  return lines.join('\n');
}

export function formatJarvisTranscriptInput(messages: JarvisMessage[]): string {
  if (messages.length === 1) {
    return messages[0].text;
  }
  const history = messages.slice(0, -1);
  const latest = messages[messages.length - 1];
  const historyText = history
    .map((m) => `${m.role === 'user' ? 'Nutzer' : 'JARVIS'}: ${m.text}`)
    .join('\n');
  return `Bisheriger Gesprächsverlauf:\n${historyText}\n\nAktuelle Anfrage des Nutzers:\n${latest.text}`;
}
