import { Lightbulb, Thermometer, Blinds, Lock, Plug, Radio } from 'lucide-react';
import type { HaEntity, HaRoomId } from '../types/homeAssistant';
import { HA_ROOMS } from '../data/homeAssistantSeed';

interface RoomsViewProps {
  entities: HaEntity[];
  onToggleEntity: (entityId: string) => void;
  onToggleRoomLights: (roomId: HaRoomId, turnOn: boolean) => void;
}

export function RoomsView({
  entities,
  onToggleEntity,
  onToggleRoomLights,
}: RoomsViewProps) {
  const rooms = HA_ROOMS.filter(
    (r): r is { id: HaRoomId; label: string } => r.id !== 'all'
  );

  const renderIcon = (domain: HaEntity['domain']) => {
    switch (domain) {
      case 'light':
        return <Lightbulb className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />;
      case 'climate':
        return <Thermometer className="w-4 h-4 text-orange-500 shrink-0" aria-hidden="true" />;
      case 'cover':
        return <Blinds className="w-4 h-4 text-sky-500 shrink-0" aria-hidden="true" />;
      case 'lock':
        return <Lock className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />;
      case 'switch':
        return <Plug className="w-4 h-4 text-blue-500 shrink-0" aria-hidden="true" />;
      default:
        return <Radio className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />;
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      {rooms.map((room) => {
        const roomEntities = entities.filter((e) => e.room === room.id);
        const roomLights = roomEntities.filter((e) => e.domain === 'light');
        const activeLights = roomLights.filter((l) => l.stateOn).length;
        const roomClimate = roomEntities.find((e) => e.domain === 'climate');
        const roomWatts = roomEntities.reduce(
          (sum, e) => sum + (e.stateOn ? e.powerWatts ?? 0 : 0),
          0
        );

        return (
          <section
            key={room.id}
            aria-label={`Raum ${room.label}`}
            className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-6 flex flex-col gap-3"
          >
            <div className="flex items-start justify-between gap-4 pb-3.5 border-b border-slate-200/80 dark:border-white/8">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {room.label}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {roomEntities.length} Geräte
                  {roomClimate?.currentTemp !== undefined
                    ? ` · ${roomClimate.currentTemp.toFixed(1)} °C`
                    : ''}
                  {` · ${roomWatts} W`}
                </p>
              </div>

              {roomLights.length > 0 && (
                <button
                  type="button"
                  onClick={() => onToggleRoomLights(room.id, activeLights === 0)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    activeLights > 0
                      ? 'bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-white/15'
                      : 'bg-sky-600 text-white hover:bg-sky-500'
                  }`}
                >
                  {activeLights > 0 ? 'Alle Lichter aus' : 'Lichter ein'}
                </button>
              )}
            </div>

            {roomEntities.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                Noch keine Geräte in diesem Raum zugewiesen.
              </p>
            ) : (
              <div className="divide-y divide-slate-200/60 dark:divide-white/8">
                {roomEntities.map((entity) => (
                  <div
                    key={entity.id}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {renderIcon(entity.domain)}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {entity.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {entity.domain === 'climate'
                            ? `Ziel ${entity.targetTemp?.toFixed(1)} °C`
                            : entity.domain === 'cover'
                              ? `Position ${entity.coverPosition ?? 0}%`
                              : entity.domain === 'lock'
                                ? entity.stateOn
                                  ? 'Verriegelt'
                                  : 'Entriegelt'
                                : entity.domain === 'sensor'
                                  ? entity.sensorValue ?? 'Bereit'
                                  : entity.stateOn
                                    ? `${entity.brightness !== undefined ? `${entity.brightness}% · ` : ''}${entity.powerWatts ?? 0} W`
                                    : 'Aus'}
                        </p>
                      </div>
                    </div>

                    {entity.domain !== 'sensor' && entity.domain !== 'climate' && (
                      <button
                        type="button"
                        onClick={() => onToggleEntity(entity.id)}
                        aria-label={`${entity.name} umschalten`}
                        className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          entity.stateOn
                            ? 'bg-sky-600 text-white hover:bg-sky-500'
                            : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/15'
                        }`}
                      >
                        {entity.domain === 'lock'
                          ? entity.stateOn
                            ? 'Verriegelt'
                            : 'Offen'
                          : entity.stateOn
                            ? 'Ein'
                            : 'Aus'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
