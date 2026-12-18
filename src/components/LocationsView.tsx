import { useEffect, useState } from 'react';
import { Check, MapPin, Plus, Search, Trash2 } from 'lucide-react';
import type { WeatherLocation, WeatherPayload } from '../types/weather';
import { describeWeatherCode } from '../utils/weatherHelpers';
import { WeatherIcon } from './WeatherIcon';

interface LocationsViewProps {
  locations: WeatherLocation[];
  activeLocationId: string;
  weatherById: Record<string, WeatherPayload>;
  onSelectLocation: (locationId: string) => void;
  onAddLocation: (location: WeatherLocation) => void;
  onRemoveLocation: (locationId: string) => void;
}

export function LocationsView({
  locations,
  activeLocationId,
  weatherById,
  onSelectLocation,
  onAddLocation,
  onRemoveLocation,
}: LocationsViewProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<WeatherLocation[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearchError(null);
      return;
    }

    const timer = window.setTimeout(() => {
      setSearching(true);
      setSearchError(null);
      fetch(`/api/weather/search?q=${encodeURIComponent(trimmed)}`)
        .then((res) => {
          if (!res.ok) throw new Error('Suche nicht erreichbar');
          return res.json();
        })
        .then((data: { results?: WeatherLocation[] }) => {
          setResults(data.results ?? []);
        })
        .catch(() => setSearchError('Ortssuche aktuell nicht erreichbar.'))
        .finally(() => setSearching(false));
    }, 300);

    return () => window.clearTimeout(timer);
  }, [query]);

  const handlePickResult = (loc: WeatherLocation) => {
    onAddLocation(loc);
    onSelectLocation(loc.id);
    setQuery('');
    setResults([]);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Live City Search */}
      <section
        aria-label="Ort suchen"
        className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-6 space-y-4"
      >
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Neuen Ort hinzufügen
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Suche weltweit nach Städten oder Dörfern (Open-Meteo Geocoding)
          </p>
        </div>

        <div className="relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="z. B. Köln, Stuttgart, Wien, Zürich..."
            aria-label="Stadt suchen"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/15 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>

        {searching && (
          <p className="text-xs text-slate-500 dark:text-slate-400">Suche Orte...</p>
        )}
        {searchError && (
          <p className="text-xs text-rose-500">{searchError}</p>
        )}

        {results.length > 0 && (
          <div className="divide-y divide-slate-200/60 dark:divide-white/8 border border-slate-200/80 dark:border-white/10 rounded-xl overflow-hidden bg-white/70 dark:bg-slate-950/60">
            {results.map((item) => {
              const exists = locations.some((l) => l.id === item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handlePickResult(item)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-sky-500/10 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <MapPin className="w-4 h-4 text-sky-500 shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {item.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {[item.region, item.country].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 dark:text-sky-400 shrink-0">
                    {exists ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Öffnen
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        Hinzufügen
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Saved Locations Grid */}
      <section aria-label="Gespeicherte Orte" className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {locations.map((loc) => {
          const isActive = loc.id === activeLocationId;
          const payload = weatherById[loc.id];
          const cond = payload
            ? describeWeatherCode(payload.current.weatherCode).label
            : 'Lade...';

          return (
            <div
              key={loc.id}
              className={`rounded-2xl backdrop-blur-xl border p-5 flex items-center justify-between gap-4 transition-colors ${
                isActive
                  ? 'bg-sky-600/12 border-sky-500'
                  : 'bg-white/82 dark:bg-slate-900/72 border-slate-200/90 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/25'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectLocation(loc.id)}
                className="flex-1 min-w-0 text-left flex items-center gap-4"
              >
                <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-white/8 flex items-center justify-center shrink-0">
                  {payload ? (
                    <WeatherIcon
                      code={payload.current.weatherCode}
                      isDay={payload.current.isDay}
                      className="w-7 h-7"
                    />
                  ) : (
                    <MapPin className="w-5 h-5 text-slate-400" aria-hidden="true" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-base font-semibold text-slate-900 dark:text-white truncate">
                    {loc.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {[loc.country, cond].filter(Boolean).join(' · ')}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                    {payload ? `${Math.round(payload.current.temperature)}°` : '–'}
                  </p>
                  {isActive && (
                    <p className="text-[11px] font-medium text-sky-600 dark:text-sky-400">
                      Aktiv
                    </p>
                  )}
                </div>
              </button>

              {locations.length > 1 && (
                <button
                  type="button"
                  onClick={() => onRemoveLocation(loc.id)}
                  aria-label={`${loc.name} entfernen`}
                  className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors shrink-0"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}
