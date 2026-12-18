import { useCallback, useEffect, useMemo, useState } from 'react';
import { Menu, Plus } from 'lucide-react';
import type { ThemeMode, WallpaperId } from './types/zima';
import type {
  HaClimateMode,
  HaColorTemp,
  HaEntityDomain,
  HaRoomId,
  HaSceneId,
  HomeAssistantState,
} from './types/homeAssistant';
import { WALLPAPERS } from './data/seedData';
import { createInitialHomeAssistantState } from './data/homeAssistantSeed';
import {
  adjustClimateTarget,
  applySceneToState,
  computeLiveSmartHomePowerWatts,
  createEntityObject,
  runAutomationNow,
  setCoverPosition,
  toggleEntityState,
  updateLightSettings,
} from './utils/homeAssistantLogic';
import {
  HaSidebar,
  type HaNavSection,
  type HaServerStatus,
} from './components/HaSidebar';
import { HomeAssistantView } from './components/HomeAssistantView';
import { RoomsView } from './components/RoomsView';
import { ZimaHostingView } from './components/ZimaHostingView';

const STORAGE_KEY = 'ha_zimaos_hosted_v1';

interface AppPersistedState {
  homeAssistant: HomeAssistantState;
  theme: ThemeMode;
  wallpaper: WallpaperId;
}

function loadState(): AppPersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        homeAssistant: createInitialHomeAssistantState(),
        theme: 'dark',
        wallpaper: 'alpine',
      };
    }
    const parsed = JSON.parse(raw) as Partial<AppPersistedState>;
    return {
      homeAssistant: parsed.homeAssistant?.entities
        ? parsed.homeAssistant
        : createInitialHomeAssistantState(),
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      wallpaper: parsed.wallpaper ?? 'alpine',
    };
  } catch {
    return {
      homeAssistant: createInitialHomeAssistantState(),
      theme: 'dark',
      wallpaper: 'alpine',
    };
  }
}

const SECTION_TITLES: Record<HaNavSection, string> = {
  overview: 'Übersicht',
  rooms: 'Räume',
  automations: 'Automationen',
  energy: 'Energie',
  devices: 'Geräte & Verlauf',
  hosting: 'ZimaOS Hosting',
};

const DEFAULT_SERVER_STATUS: HaServerStatus = {
  mode: 'demo',
  configured: false,
  connected: false,
  hostLabel: 'Lokal (Demo-Modus)',
  runtime: 'ZimaOS Docker Ready',
};

export default function App() {
  const [state, setState] = useState<AppPersistedState>(() => loadState());
  const [activeSection, setActiveSection] = useState<HaNavSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [addDeviceToken, setAddDeviceToken] = useState(0);
  const [serverStatus, setServerStatus] = useState<HaServerStatus>(
    DEFAULT_SERVER_STATUS
  );
  const [checkingStatus, setCheckingStatus] = useState(false);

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

  useEffect(() => {
    fetchServerStatus();
  }, [fetchServerStatus]);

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

  const activeWallpaper = useMemo(
    () => WALLPAPERS.find((w) => w.id === state.wallpaper) ?? WALLPAPERS[0],
    [state.wallpaper]
  );

  const lightsOn = useMemo(
    () =>
      state.homeAssistant.entities.filter(
        (e) => e.domain === 'light' && e.stateOn
      ).length,
    [state.homeAssistant.entities]
  );

  const totalLights = useMemo(
    () =>
      state.homeAssistant.entities.filter((e) => e.domain === 'light').length,
    [state.homeAssistant.entities]
  );

  const liveWatts = useMemo(
    () => computeLiveSmartHomePowerWatts(state.homeAssistant.entities, 48),
    [state.homeAssistant.entities]
  );

  const dispatchHaServiceIfLive = (
    domain: string,
    service: string,
    payload: Record<string, unknown>
  ) => {
    if (!serverStatus.connected) return;
    fetch(`/api/ha/services/${domain}/${service}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {});
  };

  const handleActivateScene = (sceneId: HaSceneId) => {
    setState((prev) => ({
      ...prev,
      homeAssistant: applySceneToState(prev.homeAssistant, sceneId),
    }));
    dispatchHaServiceIfLive('scene', 'turn_on', {
      entity_id: `scene.${sceneId}`,
    });
  };

  const handleToggleEntity = (entityId: string) => {
    setState((prev) => ({
      ...prev,
      homeAssistant: toggleEntityState(prev.homeAssistant, entityId),
    }));
  };

  const handleToggleRoomLights = (roomId: HaRoomId, turnOn: boolean) => {
    const stamp = new Date().toTimeString().slice(0, 5);
    setState((prev) => ({
      ...prev,
      homeAssistant: {
        ...prev.homeAssistant,
        activeScene: null,
        entities: prev.homeAssistant.entities.map((e) => {
          if (e.room !== roomId || e.domain !== 'light') return e;
          const bright = turnOn ? Math.max(e.brightness ?? 75, 40) : e.brightness ?? 0;
          return {
            ...e,
            stateOn: turnOn,
            brightness: bright,
            powerWatts: turnOn ? Math.max(4, Math.round((bright / 100) * 18)) : 0,
          };
        }),
        activityLog: [
          {
            id: `log-room-${Date.now()}`,
            timestamp: stamp,
            entityName: `Raum ${roomId}`,
            message: turnOn
              ? 'Alle Lichter eingeschaltet'
              : 'Alle Lichter ausgeschaltet',
            source: 'Benutzer',
          },
          ...prev.homeAssistant.activityLog.slice(0, 19),
        ],
      },
    }));
  };

  const handleUpdateLight = (
    entityId: string,
    updates: { brightness?: number; colorTemp?: HaColorTemp }
  ) => {
    setState((prev) => ({
      ...prev,
      homeAssistant: updateLightSettings(prev.homeAssistant, entityId, updates),
    }));
  };

  const handleAdjustClimate = (
    entityId: string,
    updates: { delta?: number; mode?: HaClimateMode }
  ) => {
    setState((prev) => ({
      ...prev,
      homeAssistant: adjustClimateTarget(prev.homeAssistant, entityId, updates),
    }));
  };

  const handleSetCoverPosition = (entityId: string, position: number) => {
    setState((prev) => ({
      ...prev,
      homeAssistant: setCoverPosition(prev.homeAssistant, entityId, position),
    }));
  };

  const handleToggleAutomation = (automationId: string) => {
    setState((prev) => ({
      ...prev,
      homeAssistant: {
        ...prev.homeAssistant,
        automations: prev.homeAssistant.automations.map((a) =>
          a.id === automationId ? { ...a, enabled: !a.enabled } : a
        ),
      },
    }));
  };

  const handleRunAutomation = (automationId: string) => {
    setState((prev) => ({
      ...prev,
      homeAssistant: runAutomationNow(prev.homeAssistant, automationId),
    }));
  };

  const handleAddAutomation = (params: {
    name: string;
    description: string;
    triggerLabel: string;
    actionLabel: string;
    effectScene?: HaSceneId;
  }) => {
    setState((prev) => ({
      ...prev,
      homeAssistant: {
        ...prev.homeAssistant,
        automations: [
          {
            id: `auto-${Date.now()}`,
            name: params.name,
            description: params.description,
            triggerLabel: params.triggerLabel,
            actionLabel: params.actionLabel,
            enabled: true,
            lastTriggered: 'Noch nie',
            effectScene: params.effectScene,
          },
          ...prev.homeAssistant.automations,
        ],
      },
    }));
  };

  const handleAddEntity = (params: {
    name: string;
    room: HaRoomId;
    domain: HaEntityDomain;
    protocol: 'Matter' | 'Zigbee' | 'LAN';
  }) => {
    const newEntity = createEntityObject(params);
    const stamp = new Date().toTimeString().slice(0, 5);
    setState((prev) => ({
      ...prev,
      homeAssistant: {
        ...prev.homeAssistant,
        entities: [newEntity, ...prev.homeAssistant.entities],
        activityLog: [
          {
            id: `log-dev-${Date.now()}`,
            timestamp: stamp,
            entityName: newEntity.name,
            message: `Über ${params.protocol} gekoppelt und aktiviert`,
            source: 'Benutzer',
          },
          ...prev.homeAssistant.activityLog.slice(0, 19),
        ],
      },
    }));
  };

  const handleSyncIntegration = (integrationId: string) => {
    const stamp = new Date().toTimeString().slice(0, 5);
    setState((prev) => ({
      ...prev,
      homeAssistant: {
        ...prev.homeAssistant,
        integrations: prev.homeAssistant.integrations.map((i) =>
          i.id === integrationId ? { ...i, lastSync: `Gerade eben (${stamp})` } : i
        ),
      },
    }));
  };

  const handleResetDemo = () => {
    window.localStorage.removeItem(STORAGE_KEY);
    setState({
      homeAssistant: createInitialHomeAssistantState(),
      theme: 'dark',
      wallpaper: 'alpine',
    });
    setActiveSection('overview');
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Wallpaper Canvas with Measured Scrim */}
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
          lightsOn={lightsOn}
          totalLights={totalLights}
          liveWatts={liveWatts}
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
                  Home Assistant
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

            <div className="flex items-center gap-2.5 shrink-0">
              {activeSection !== 'hosting' && (
                <button
                  type="button"
                  onClick={() => {
                    if (activeSection === 'rooms') {
                      setActiveSection('overview');
                    }
                    setAddDeviceToken((t) => t + 1);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-sky-600 text-white hover:bg-sky-500 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Gerät hinzufügen
                </button>
              )}
            </div>
          </header>

          <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-7 py-6">
            {activeSection === 'rooms' ? (
              <RoomsView
                entities={state.homeAssistant.entities}
                onToggleEntity={handleToggleEntity}
                onToggleRoomLights={handleToggleRoomLights}
              />
            ) : activeSection === 'hosting' ? (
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
                onResetDemo={handleResetDemo}
              />
            ) : (
              <HomeAssistantView
                section={activeSection}
                haState={state.homeAssistant}
                serverStatus={serverStatus}
                onActivateScene={handleActivateScene}
                onToggleEntity={handleToggleEntity}
                onUpdateLight={handleUpdateLight}
                onAdjustClimate={handleAdjustClimate}
                onSetCoverPosition={handleSetCoverPosition}
                onToggleAutomation={handleToggleAutomation}
                onRunAutomation={handleRunAutomation}
                onAddAutomation={handleAddAutomation}
                onAddEntity={handleAddEntity}
                onSyncIntegration={handleSyncIntegration}
                onNavigate={setActiveSection}
                triggerAddDeviceToken={addDeviceToken}
              />
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
