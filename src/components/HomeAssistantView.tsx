import { useEffect, useMemo, useState } from 'react';
import {
  Moon,
  Film,
  Home,
  Lightbulb,
  Thermometer,
  Blinds,
  Lock,
  Unlock,
  Plug,
  Radio,
  Play,
  Plus,
  Zap,
  Server,
  Clock,
  RefreshCw,
  X,
  ChevronRight,
  Minus,
} from 'lucide-react';
import type {
  HaClimateMode,
  HaColorTemp,
  HaEntityDomain,
  HaRoomId,
  HaSceneId,
  HomeAssistantState,
} from '../types/homeAssistant';
import type { HaNavSection, HaServerStatus } from './HaSidebar';
import {
  HA_ROOMS,
  HA_SCENES,
  HOURLY_ENERGY_PROFILE,
} from '../data/homeAssistantSeed';
import {
  computeLiveSmartHomePowerWatts,
  validateNewAutomation,
  validateNewEntity,
} from '../utils/homeAssistantLogic';

interface HomeAssistantViewProps {
  section: 'overview' | 'automations' | 'energy' | 'devices';
  haState: HomeAssistantState;
  serverStatus: HaServerStatus;
  onActivateScene: (sceneId: HaSceneId) => void;
  onToggleEntity: (entityId: string) => void;
  onUpdateLight: (
    entityId: string,
    updates: { brightness?: number; colorTemp?: HaColorTemp }
  ) => void;
  onAdjustClimate: (
    entityId: string,
    updates: { delta?: number; mode?: HaClimateMode }
  ) => void;
  onSetCoverPosition: (entityId: string, position: number) => void;
  onToggleAutomation: (automationId: string) => void;
  onRunAutomation: (automationId: string) => void;
  onAddAutomation: (params: {
    name: string;
    description: string;
    triggerLabel: string;
    actionLabel: string;
    effectScene?: HaSceneId;
  }) => void;
  onAddEntity: (params: {
    name: string;
    room: HaRoomId;
    domain: HaEntityDomain;
    protocol: 'Matter' | 'Zigbee' | 'LAN';
  }) => void;
  onSyncIntegration: (integrationId: string) => void;
  onNavigate: (section: HaNavSection) => void;
  triggerAddDeviceToken?: number;
}

const ROOM_NAMES: Record<HaRoomId, string> = {
  wohnzimmer: 'Wohnzimmer',
  kueche: 'Küche',
  schlafzimmer: 'Schlafzimmer',
  buero: 'Büro',
  flur: 'Flur & Eingang',
};

export function HomeAssistantView({
  section,
  haState,
  serverStatus,
  onActivateScene,
  onToggleEntity,
  onUpdateLight,
  onAdjustClimate,
  onSetCoverPosition,
  onToggleAutomation,
  onRunAutomation,
  onAddAutomation,
  onAddEntity,
  onSyncIntegration,
  onNavigate,
  triggerAddDeviceToken = 0,
}: HomeAssistantViewProps) {
  const [selectedRoom, setSelectedRoom] = useState<'all' | HaRoomId>('all');

  const [showAddDeviceModal, setShowAddDeviceModal] = useState(false);
  const [deviceNameInput, setDeviceNameInput] = useState('');
  const [deviceRoom, setDeviceRoom] = useState<HaRoomId>('wohnzimmer');
  const [deviceDomain, setDeviceDomain] = useState<HaEntityDomain>('light');
  const [deviceProtocol, setDeviceProtocol] = useState<'Matter' | 'Zigbee' | 'LAN'>('Matter');
  const [deviceError, setDeviceError] = useState<string | null>(null);

  const [showAddAutoModal, setShowAddAutoModal] = useState(false);
  const [autoName, setAutoName] = useState('');
  const [autoTrigger, setAutoTrigger] = useState('');
  const [autoAction, setAutoAction] = useState('');
  const [autoScene, setAutoScene] = useState<HaSceneId | ''>('zuhause');
  const [autoError, setAutoError] = useState<string | null>(null);

  useEffect(() => {
    if (triggerAddDeviceToken > 0) {
      setDeviceNameInput('');
      setDeviceError(null);
      setShowAddDeviceModal(true);
    }
  }, [triggerAddDeviceToken]);

  const filteredEntities = useMemo(
    () =>
      selectedRoom === 'all'
        ? haState.entities
        : haState.entities.filter((e) => e.room === selectedRoom),
    [haState.entities, selectedRoom]
  );

  const lights = filteredEntities.filter((e) => e.domain === 'light');
  const climates = filteredEntities.filter((e) => e.domain === 'climate');
  const covers = filteredEntities.filter((e) => e.domain === 'cover');
  const controlsAndSensors = filteredEntities.filter(
    (e) => e.domain === 'lock' || e.domain === 'switch' || e.domain === 'sensor'
  );

  const lightsOnCount = haState.entities.filter(
    (e) => e.domain === 'light' && e.stateOn
  ).length;
  const totalLightsCount = haState.entities.filter(
    (e) => e.domain === 'light'
  ).length;

  const avgTemp = useMemo(() => {
    const temps = haState.entities
      .filter((e) => e.domain === 'climate' && e.currentTemp !== undefined)
      .map((e) => e.currentTemp!);
    if (temps.length === 0) return 21.0;
    return temps.reduce((a, b) => a + b, 0) / temps.length;
  }, [haState.entities]);

  const liveWatts = useMemo(
    () => computeLiveSmartHomePowerWatts(haState.entities, 48),
    [haState.entities]
  );

  const doorLock = haState.entities.find((e) => e.domain === 'lock');

  const handleSubmitDevice = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateNewEntity({
      name: deviceNameInput,
      existing: haState.entities,
    });
    if (err) {
      setDeviceError(err);
      return;
    }
    onAddEntity({
      name: deviceNameInput.trim(),
      room: deviceRoom,
      domain: deviceDomain,
      protocol: deviceProtocol,
    });
    setShowAddDeviceModal(false);
    setDeviceNameInput('');
    setDeviceError(null);
  };

  const handleSubmitAutomation = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateNewAutomation({
      name: autoName,
      triggerLabel: autoTrigger,
      actionLabel: autoAction,
    });
    if (err) {
      setAutoError(err);
      return;
    }
    onAddAutomation({
      name: autoName.trim(),
      description: `${autoTrigger.trim()} → ${autoAction.trim()}`,
      triggerLabel: autoTrigger.trim(),
      actionLabel: autoAction.trim(),
      effectScene: autoScene || undefined,
    });
    setShowAddAutoModal(false);
    setAutoName('');
    setAutoTrigger('');
    setAutoAction('');
    setAutoError(null);
  };

  const renderSceneIcon = (sceneId: HaSceneId) => {
    switch (sceneId) {
      case 'zuhause':
        return <Home className="w-4 h-4 shrink-0" aria-hidden="true" />;
      case 'filmabend':
        return <Film className="w-4 h-4 shrink-0" aria-hidden="true" />;
      case 'gute_nacht':
        return <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />;
      case 'abwesend':
        return <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* OVERVIEW */}
      {section === 'overview' && (
        <div className="space-y-6">
          {/* Quick Scenes + ZimaOS Container Card */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            <section
              aria-label="Szenen Schnellzugriff"
              className="xl:col-span-8 rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-6 flex flex-col justify-between gap-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Szenen
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Licht, Rollläden, Heizung und Türschloss mit einem Klick steuern
                  </p>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                  <strong className="font-semibold text-slate-900 dark:text-white">
                    {lightsOnCount}/{totalLightsCount}
                  </strong>{' '}
                  Lichter ·{' '}
                  <strong className="font-mono font-semibold text-slate-900 dark:text-white">
                    {avgTemp.toFixed(1)} °C
                  </strong>{' '}
                  ·{' '}
                  <strong className="font-mono font-semibold text-slate-900 dark:text-white">
                    {liveWatts} W
                  </strong>
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {HA_SCENES.map((scene) => {
                  const isActive = haState.activeScene === scene.id;
                  return (
                    <button
                      key={scene.id}
                      type="button"
                      onClick={() => onActivateScene(scene.id)}
                      aria-pressed={isActive}
                      className={`p-3.5 rounded-xl border text-left transition-colors space-y-2 ${
                        isActive
                          ? 'bg-sky-600 text-white border-sky-500 shadow-xs'
                          : 'bg-slate-50/80 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        {renderSceneIcon(scene.id)}
                        {isActive && (
                          <span className="text-[11px] font-medium opacity-90">Aktiv</span>
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-semibold">{scene.name}</p>
                        <p
                          className={`text-xs mt-0.5 truncate ${
                            isActive
                              ? 'text-sky-100'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {scene.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* ZimaOS Self-Hosted Container Status */}
            <section
              aria-label="ZimaOS Container Status"
              className="xl:col-span-4 rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-6 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Server className="w-4 h-4 text-sky-500 shrink-0" aria-hidden="true" />
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                      ZimaOS Container
                    </h2>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {serverStatus.hostLabel}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('hosting')}
                  className="inline-flex items-center gap-0.5 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
                >
                  Hosting
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-3 pt-2 border-t border-slate-200/80 dark:border-white/8 text-xs">
                <div>
                  <p className="text-slate-500 dark:text-slate-400">HA-Verbindung</p>
                  <p
                    className={`font-semibold mt-0.5 ${
                      serverStatus.connected
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-sky-600 dark:text-sky-400'
                    }`}
                  >
                    {serverStatus.connected ? 'Live API' : 'Demo-Modus'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Haustür</p>
                  <p
                    className={`font-semibold mt-0.5 ${
                      doorLock?.stateOn
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {doorLock?.stateOn ? 'Verriegelt' : 'Entriegelt'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Aktive Regeln</p>
                  <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                    {haState.automations.filter((a) => a.enabled).length} aktiv
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Docker Port</p>
                  <p className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                    :3000 · Bereit
                  </p>
                </div>
              </div>
            </section>
          </div>

          {/* Room Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white/75 dark:bg-slate-900/65 backdrop-blur-xl border border-slate-200/80 dark:border-white/10"
              role="tablist"
              aria-label="Nach Raum filtern"
            >
              {HA_ROOMS.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  role="tab"
                  aria-selected={selectedRoom === room.id}
                  onClick={() => setSelectedRoom(room.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    selectedRoom === room.id
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/8'
                  }`}
                >
                  {room.label}
                </button>
              ))}
            </div>
          </div>

          {/* Climate & Heating */}
          {climates.length > 0 && (
            <section aria-label="Klima und Heizung" className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white px-1">
                Klima & Heizung
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {climates.map((climate) => (
                  <div
                    key={climate.id}
                    className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                          <Thermometer className="w-5 h-5" aria-hidden="true" />
                        </div>
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                            {climate.name}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {ROOM_NAMES[climate.room]} · Aktuell{' '}
                            <span className="font-mono tabular-nums">
                              {climate.currentTemp?.toFixed(1)} °C
                            </span>{' '}
                            · {climate.humidity}% Luftfeuchte
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onAdjustClimate(climate.id, { delta: -0.5 })}
                          aria-label={`Zieltemperatur ${climate.name} verringern`}
                          className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/16 text-slate-800 dark:text-white flex items-center justify-center transition-colors"
                        >
                          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <span className="min-w-[66px] text-center font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                          {climate.targetTemp?.toFixed(1)} °C
                        </span>
                        <button
                          type="button"
                          onClick={() => onAdjustClimate(climate.id, { delta: 0.5 })}
                          aria-label={`Zieltemperatur ${climate.name} erhöhen`}
                          className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/16 text-slate-800 dark:text-white flex items-center justify-center transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-200/70 dark:border-white/8">
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Modus ({climate.protocol})
                      </span>
                      <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-white/6">
                        {(
                          [
                            { id: 'heat', label: 'Heizen' },
                            { id: 'eco', label: 'Eco' },
                            { id: 'off', label: 'Aus' },
                          ] as const
                        ).map((mode) => (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() =>
                              onAdjustClimate(climate.id, { mode: mode.id })
                            }
                            aria-pressed={climate.climateMode === mode.id}
                            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                              climate.climateMode === mode.id
                                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {mode.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Lights Grid */}
          {lights.length > 0 && (
            <section aria-label="Beleuchtung" className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white px-1">
                Beleuchtung
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {lights.map((light) => (
                  <div
                    key={light.id}
                    className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                            light.stateOn
                              ? 'bg-amber-400/20 text-amber-500 dark:text-amber-300'
                              : 'bg-slate-100 dark:bg-white/6 text-slate-400'
                          }`}
                        >
                          <Lightbulb className="w-5 h-5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {light.name}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 tabular-nums">
                            {ROOM_NAMES[light.room]} ·{' '}
                            {light.stateOn ? `${light.brightness ?? 0}%` : 'Aus'} ·{' '}
                            {light.powerWatts ?? 0} W
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleEntity(light.id)}
                        aria-pressed={light.stateOn}
                        aria-label={
                          light.stateOn
                            ? `${light.name} ausschalten`
                            : `${light.name} einschalten`
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          light.stateOn
                            ? 'bg-sky-600 text-white hover:bg-sky-500'
                            : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/15'
                        }`}
                      >
                        {light.stateOn ? 'Ein' : 'Aus'}
                      </button>
                    </div>

                    <div className="space-y-2.5 pt-2 border-t border-slate-200/70 dark:border-white/8">
                      <div className="flex items-center gap-3">
                        <label
                          htmlFor={`bright-${light.id}`}
                          className="text-xs text-slate-500 dark:text-slate-400 shrink-0"
                        >
                          Helligkeit
                        </label>
                        <input
                          id={`bright-${light.id}`}
                          type="range"
                          min={0}
                          max={100}
                          value={light.stateOn ? light.brightness ?? 0 : 0}
                          onChange={(e) =>
                            onUpdateLight(light.id, {
                              brightness: Number(e.target.value),
                            })
                          }
                          className="w-full accent-sky-600"
                        />
                        <span className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300 w-9 text-right shrink-0">
                          {light.stateOn ? `${light.brightness ?? 0}%` : '0%'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          Farbtemperatur
                        </span>
                        <div className="inline-flex items-center gap-1">
                          {(
                            [
                              { id: 'warm', label: 'Warm' },
                              { id: 'neutral', label: 'Neutral' },
                              { id: 'daylight', label: 'Tageslicht' },
                            ] as const
                          ).map((temp) => (
                            <button
                              key={temp.id}
                              type="button"
                              onClick={() =>
                                onUpdateLight(light.id, { colorTemp: temp.id })
                              }
                              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                                light.colorTemp === temp.id
                                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10'
                              }`}
                            >
                              {temp.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Covers, Locks, Switches & Sensors */}
          {(covers.length > 0 || controlsAndSensors.length > 0) && (
            <section
              aria-label="Rollläden, Sicherheit und Steckdosen"
              className="space-y-3"
            >
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white px-1">
                Rollläden, Sicherheit & Steckdosen
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {covers.map((cover) => (
                  <div
                    key={cover.id}
                    className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-5 space-y-3.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                        <Blinds className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {cover.name}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {ROOM_NAMES[cover.room]} · Position {cover.coverPosition ?? 0}%
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/70 dark:border-white/8">
                      {[
                        { pos: 0, label: 'Zu (0%)' },
                        { pos: 50, label: 'Halb (50%)' },
                        { pos: 100, label: 'Offen (100%)' },
                      ].map((opt) => (
                        <button
                          key={opt.pos}
                          type="button"
                          onClick={() => onSetCoverPosition(cover.id, opt.pos)}
                          aria-pressed={cover.coverPosition === opt.pos}
                          className={`py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                            cover.coverPosition === opt.pos
                              ? 'bg-sky-600 text-white'
                              : 'bg-slate-100 dark:bg-white/8 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/14'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}

                {controlsAndSensors.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          item.domain === 'lock'
                            ? item.stateOn
                              ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                              : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            : item.domain === 'switch' && item.stateOn
                              ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                              : 'bg-slate-100 dark:bg-white/6 text-slate-400'
                        }`}
                      >
                        {item.domain === 'lock' ? (
                          item.stateOn ? (
                            <Lock className="w-5 h-5" aria-hidden="true" />
                          ) : (
                            <Unlock className="w-5 h-5" aria-hidden="true" />
                          )
                        ) : item.domain === 'switch' ? (
                          <Plug className="w-5 h-5" aria-hidden="true" />
                        ) : (
                          <Radio className="w-5 h-5" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {item.name}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 tabular-nums">
                          {ROOM_NAMES[item.room]} ·{' '}
                          {item.domain === 'lock'
                            ? item.stateOn
                              ? 'Verriegelt'
                              : 'Entriegelt'
                            : item.domain === 'switch'
                              ? item.stateOn
                                ? `Aktiv · ${item.powerWatts ?? 0} W`
                                : 'Aus · 0 W'
                              : item.sensorValue ?? 'Aktiv'}
                        </p>
                      </div>
                    </div>

                    {item.domain !== 'sensor' && (
                      <button
                        type="button"
                        onClick={() => onToggleEntity(item.id)}
                        aria-pressed={item.stateOn}
                        aria-label={
                          item.domain === 'lock'
                            ? item.stateOn
                              ? `${item.name} entriegeln`
                              : `${item.name} verriegeln`
                            : item.stateOn
                              ? `${item.name} ausschalten`
                              : `${item.name} einschalten`
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          item.stateOn
                            ? item.domain === 'lock'
                              ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                              : 'bg-sky-600 text-white hover:bg-sky-500'
                            : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/15'
                        }`}
                      >
                        {item.domain === 'lock'
                          ? item.stateOn
                            ? 'Entriegeln'
                            : 'Verriegeln'
                          : item.stateOn
                            ? 'Ein'
                            : 'Aus'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* AUTOMATIONS */}
      {section === 'automations' && (
        <section
          aria-label="Home Assistant Automationen"
          className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-white/8">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Automationen
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {haState.automations.filter((a) => a.enabled).length} von{' '}
                {haState.automations.length} Regeln aktiv · Lokal gehostet auf ZimaOS
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setAutoError(null);
                setShowAddAutoModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-sky-600 text-white hover:bg-sky-500 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Neue Automation
            </button>
          </div>

          <div className="divide-y divide-slate-200/70 dark:divide-white/8">
            {haState.automations.map((auto) => (
              <div
                key={auto.id}
                className="py-4 first:pt-1 last:pb-1 flex flex-wrap items-start justify-between gap-4"
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {auto.name}
                    </h3>
                    <span
                      className={`text-xs font-medium ${
                        auto.enabled
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {auto.enabled ? 'Aktiv' : 'Pausiert'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {auto.description}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                    Auslöser: {auto.triggerLabel} <span aria-hidden="true">·</span>{' '}
                    Zuletzt: {auto.lastTriggered}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRunAutomation(auto.id)}
                    aria-label={`${auto.name} jetzt auslösen`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-white/16 transition-colors whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    Auslösen
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleAutomation(auto.id)}
                    aria-pressed={auto.enabled}
                    aria-label={
                      auto.enabled
                        ? `${auto.name} pausieren`
                        : `${auto.name} aktivieren`
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      auto.enabled
                        ? 'bg-sky-600 text-white hover:bg-sky-500'
                        : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/16'
                    }`}
                  >
                    {auto.enabled ? 'Deaktivieren' : 'Aktivieren'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ENERGY */}
      {section === 'energy' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-5 space-y-1.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">PV-Erzeugung heute</p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                18,4 kWh
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Spitze 5,4 kW um 12:00
              </p>
            </div>
            <div className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-5 space-y-1.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Aktuelle Hauslast</p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                {liveWatts} W
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Inkl. ZimaOS Server (48 W)
              </p>
            </div>
            <div className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-5 space-y-1.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Heimspeicher</p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                78%
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                7,8 kWh von 10,0 kWh verfügbar
              </p>
            </div>
            <div className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-5 space-y-1.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Eigenverbrauch</p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-sky-600 dark:text-sky-400">
                84%
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Geschätzte Ersparnis 5,12 €
              </p>
            </div>
          </div>

          <section
            aria-label="Stündliches Energieprofil"
            className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-white/8">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Solar-Erzeugung vs. Hausverbrauch (Heute)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Tagesverlauf in kW · Bernsteinfarben = PV-Dach, Blau = Verbrauch
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <Zap className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                <span>Autarkie-Bilanz positiv</span>
              </div>
            </div>

            <div className="grid grid-cols-8 gap-3 items-end h-52 pt-4">
              {HOURLY_ENERGY_PROFILE.map((slot) => (
                <div
                  key={slot.hour}
                  className="flex flex-col items-center gap-2 h-full justify-end"
                >
                  <div className="w-full flex items-end justify-center gap-1.5 h-40">
                    <div
                      className="w-3 sm:w-4 rounded-t-md bg-amber-500/85 transition-all"
                      style={{
                        height: `${Math.max(4, Math.round((slot.solarKw / 6) * 100))}%`,
                      }}
                      title={`${slot.hour}: ${slot.solarKw} kW PV`}
                    />
                    <div
                      className="w-3 sm:w-4 rounded-t-md bg-sky-500/85 transition-all"
                      style={{
                        height: `${Math.max(8, Math.round((slot.loadKw / 6) * 100))}%`,
                      }}
                      title={`${slot.hour}: ${slot.loadKw} kW Verbrauch`}
                    />
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {slot.hour}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* DEVICES & LOG */}
      {section === 'devices' && (
        <div className="space-y-6">
          <section
            aria-label="Geräte und Protokoll-Integrationen"
            className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-white/8">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Protokoll-Integrationen
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {haState.integrations.length} lokale Bridges verbunden ·{' '}
                  {haState.entities.length} steuerbare Entitäten
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDeviceNameInput('');
                  setDeviceError(null);
                  setShowAddDeviceModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-sky-600 text-white hover:bg-sky-500 transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Gerät hinzufügen
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {haState.integrations.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-xl bg-slate-50/80 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 flex items-start justify-between gap-4"
                >
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {item.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {item.protocol}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 pt-1 tabular-nums">
                      <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                        {item.status}
                      </span>{' '}
                      · {item.devicesCount} Geräte · {item.entitiesCount} Entitäten · Sync{' '}
                      {item.lastSync}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSyncIntegration(item.id)}
                    aria-label={`${item.name} neu synchronisieren`}
                    className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors shrink-0"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section
            aria-label="Aktivitätsverlauf"
            className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-6 space-y-4"
          >
            <div className="pb-3 border-b border-slate-200/80 dark:border-white/8">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Aktivitätsverlauf
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Letzte Schaltvorgänge, Szenen und Automationen
              </p>
            </div>

            <div className="divide-y divide-slate-200/70 dark:divide-white/8">
              {haState.activityLog.map((entry) => (
                <div
                  key={entry.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {entry.timestamp}
                    </span>
                    <span className="font-medium text-slate-900 dark:text-white truncate">
                      {entry.entityName}
                    </span>
                    <span className="text-xs text-slate-600 dark:text-slate-300 truncate">
                      {entry.message}
                    </span>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                    {entry.source}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Add Smart Device Modal */}
      {showAddDeviceModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-device-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddDeviceModal(false);
          }}
        >
          <form
            onSubmit={handleSubmitDevice}
            noValidate
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/12 shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2
                id="add-device-title"
                className="text-base font-semibold text-slate-900 dark:text-white"
              >
                Neues Smart-Home-Gerät koppeln
              </h2>
              <button
                type="button"
                onClick={() => setShowAddDeviceModal(false)}
                aria-label="Dialog schließen"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ha-device-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Gerätename
              </label>
              <input
                id="ha-device-name"
                type="text"
                autoFocus
                value={deviceNameInput}
                onChange={(e) => {
                  setDeviceNameInput(e.target.value);
                  if (deviceError) setDeviceError(null);
                }}
                placeholder="z. B. Balkonlicht LED"
                className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/12 text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="ha-device-room"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Raum
                </label>
                <select
                  id="ha-device-room"
                  value={deviceRoom}
                  onChange={(e) => setDeviceRoom(e.target.value as HaRoomId)}
                  className="w-full px-3 py-2 rounded-lg text-sm bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/12 text-slate-900 dark:text-white"
                >
                  <option value="wohnzimmer">Wohnzimmer</option>
                  <option value="kueche">Küche</option>
                  <option value="schlafzimmer">Schlafzimmer</option>
                  <option value="buero">Büro</option>
                  <option value="flur">Flur & Eingang</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="ha-device-domain"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Gerätetyp
                </label>
                <select
                  id="ha-device-domain"
                  value={deviceDomain}
                  onChange={(e) =>
                    setDeviceDomain(e.target.value as HaEntityDomain)
                  }
                  className="w-full px-3 py-2 rounded-lg text-sm bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/12 text-slate-900 dark:text-white"
                >
                  <option value="light">Licht</option>
                  <option value="switch">Steckdose / Schalter</option>
                  <option value="cover">Rollladen</option>
                  <option value="climate">Thermostat</option>
                  <option value="sensor">Sensor</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ha-device-protocol"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Funk- / Netzwerkprotokoll
              </label>
              <select
                id="ha-device-protocol"
                value={deviceProtocol}
                onChange={(e) =>
                  setDeviceProtocol(e.target.value as 'Matter' | 'Zigbee' | 'LAN')
                }
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/12 text-slate-900 dark:text-white"
              >
                <option value="Matter">Matter over Thread</option>
                <option value="Zigbee">Zigbee2MQTT</option>
                <option value="LAN">Shelly / LAN</option>
              </select>
            </div>

            {deviceError && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                {deviceError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddDeviceModal(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-medium bg-sky-600 text-white hover:bg-sky-500 transition-colors"
              >
                Gerät speichern
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Automation Modal */}
      {showAddAutoModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-auto-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddAutoModal(false);
          }}
        >
          <form
            onSubmit={handleSubmitAutomation}
            noValidate
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/12 shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2
                id="add-auto-title"
                className="text-base font-semibold text-slate-900 dark:text-white"
              >
                Neue Automation erstellen
              </h2>
              <button
                type="button"
                onClick={() => setShowAddAutoModal(false)}
                aria-label="Dialog schließen"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ha-auto-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Name
              </label>
              <input
                id="ha-auto-name"
                type="text"
                autoFocus
                value={autoName}
                onChange={(e) => {
                  setAutoName(e.target.value);
                  if (autoError) setAutoError(null);
                }}
                placeholder="z. B. Abendmodus Wochenende"
                className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/12 text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ha-auto-trigger"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Auslöser (Wenn)
              </label>
              <input
                id="ha-auto-trigger"
                type="text"
                value={autoTrigger}
                onChange={(e) => {
                  setAutoTrigger(e.target.value);
                  if (autoError) setAutoError(null);
                }}
                placeholder="z. B. Täglich um 20:00 Uhr"
                className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/12 text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ha-auto-action"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Aktion (Dann)
              </label>
              <input
                id="ha-auto-action"
                type="text"
                value={autoAction}
                onChange={(e) => {
                  setAutoAction(e.target.value);
                  if (autoError) setAutoError(null);
                }}
                placeholder="z. B. Wohnzimmer dimmen & Rollläden schließen"
                className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/12 text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ha-auto-scene"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Verknüpfte Szene beim Auslösen
              </label>
              <select
                id="ha-auto-scene"
                value={autoScene}
                onChange={(e) => setAutoScene(e.target.value as HaSceneId | '')}
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/12 text-slate-900 dark:text-white"
              >
                <option value="zuhause">Szene: Zuhause</option>
                <option value="filmabend">Szene: Filmabend</option>
                <option value="gute_nacht">Szene: Gute Nacht</option>
                <option value="abwesend">Szene: Abwesend</option>
              </select>
            </div>

            {autoError && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                {autoError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddAutoModal(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-medium bg-sky-600 text-white hover:bg-sky-500 transition-colors"
              >
                Automation speichern
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
