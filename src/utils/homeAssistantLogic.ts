import type {
  HaClimateMode,
  HaColorTemp,
  HaEntity,
  HaEntityDomain,
  HaRoomId,
  HaSceneId,
  HomeAssistantState,
} from '../types/homeAssistant';

function currentTimeHHMM(): string {
  return new Date().toTimeString().slice(0, 5);
}

export function applySceneToState(
  state: HomeAssistantState,
  sceneId: HaSceneId
): HomeAssistantState {
  const sceneLabels: Record<HaSceneId, string> = {
    zuhause: 'Zuhause',
    filmabend: 'Filmabend',
    gute_nacht: 'Gute Nacht',
    abwesend: 'Abwesend',
  };

  const nextEntities = state.entities.map((entity): HaEntity => {
    if (sceneId === 'zuhause') {
      if (entity.domain === 'light') {
        const isBedroom = entity.room === 'schlafzimmer';
        return {
          ...entity,
          stateOn: !isBedroom,
          brightness: isBedroom ? entity.brightness : 80,
          powerWatts: isBedroom ? 0 : 14,
        };
      }
      if (entity.domain === 'climate') {
        return { ...entity, stateOn: true, climateMode: 'heat', targetTemp: 21.5 };
      }
      if (entity.domain === 'cover') {
        return { ...entity, stateOn: true, coverPosition: 100 };
      }
    }

    if (sceneId === 'filmabend') {
      if (entity.domain === 'light') {
        const isLiving = entity.room === 'wohnzimmer';
        return {
          ...entity,
          stateOn: isLiving,
          brightness: isLiving ? 20 : entity.brightness,
          colorTemp: isLiving ? 'warm' : entity.colorTemp,
          powerWatts: isLiving ? 4 : 0,
        };
      }
      if (entity.domain === 'cover' && entity.room === 'wohnzimmer') {
        return { ...entity, stateOn: false, coverPosition: 0 };
      }
    }

    if (sceneId === 'gute_nacht') {
      if (entity.domain === 'light') {
        return { ...entity, stateOn: false, powerWatts: 0 };
      }
      if (entity.domain === 'climate') {
        return { ...entity, stateOn: true, climateMode: 'eco', targetTemp: 18.0 };
      }
      if (entity.domain === 'cover') {
        return { ...entity, stateOn: false, coverPosition: 0 };
      }
      if (entity.domain === 'lock') {
        return { ...entity, stateOn: true };
      }
    }

    if (sceneId === 'abwesend') {
      if (entity.domain === 'light' || entity.domain === 'switch') {
        return { ...entity, stateOn: false, powerWatts: 0 };
      }
      if (entity.domain === 'climate') {
        return { ...entity, stateOn: true, climateMode: 'eco', targetTemp: 17.5 };
      }
      if (entity.domain === 'lock') {
        return { ...entity, stateOn: true };
      }
    }

    return entity;
  });

  return {
    ...state,
    activeScene: sceneId,
    entities: nextEntities,
    activityLog: [
      {
        id: `log-${Date.now()}`,
        timestamp: currentTimeHHMM(),
        entityName: `Szene ${sceneLabels[sceneId]}`,
        message: 'Alle verknüpften Geräte im Haus wurden aktualisiert',
        source: 'Szene',
      },
      ...state.activityLog.slice(0, 19),
    ],
  };
}

export function toggleEntityState(
  state: HomeAssistantState,
  entityId: string
): HomeAssistantState {
  const target = state.entities.find((e) => e.id === entityId);
  if (!target) return state;

  const nextOn = !target.stateOn;
  const nextEntities = state.entities.map((e) => {
    if (e.id !== entityId) return e;
    if (e.domain === 'light') {
      const bright = nextOn ? Math.max(e.brightness ?? 70, 20) : e.brightness ?? 0;
      return {
        ...e,
        stateOn: nextOn,
        brightness: bright,
        powerWatts: nextOn ? Math.max(3, Math.round((bright / 100) * 18)) : 0,
      };
    }
    if (e.domain === 'switch') {
      return {
        ...e,
        stateOn: nextOn,
        powerWatts: nextOn ? (e.id.includes('espresso') ? 950 : 64) : 0,
      };
    }
    if (e.domain === 'cover') {
      return { ...e, stateOn: nextOn, coverPosition: nextOn ? 100 : 0 };
    }
    return { ...e, stateOn: nextOn };
  });

  const actionMsg =
    target.domain === 'lock'
      ? nextOn
        ? 'Haustür verriegelt'
        : 'Haustür entriegelt'
      : target.domain === 'cover'
        ? nextOn
          ? 'Vollständig geöffnet (100%)'
          : 'Geschlossen (0%)'
        : nextOn
          ? 'Eingeschaltet'
          : 'Ausgeschaltet';

  return {
    ...state,
    activeScene: null,
    entities: nextEntities,
    activityLog: [
      {
        id: `log-${Date.now()}`,
        timestamp: currentTimeHHMM(),
        entityName: target.name,
        message: actionMsg,
        source: 'Benutzer',
      },
      ...state.activityLog.slice(0, 19),
    ],
  };
}

export function updateLightSettings(
  state: HomeAssistantState,
  entityId: string,
  updates: { brightness?: number; colorTemp?: HaColorTemp }
): HomeAssistantState {
  return {
    ...state,
    activeScene: null,
    entities: state.entities.map((e) => {
      if (e.id !== entityId || e.domain !== 'light') return e;
      const nextBrightness =
        updates.brightness !== undefined
          ? Math.max(0, Math.min(100, Math.round(updates.brightness)))
          : e.brightness ?? 70;
      const nextOn = nextBrightness > 0;
      return {
        ...e,
        stateOn: nextOn,
        brightness: nextBrightness,
        colorTemp: updates.colorTemp ?? e.colorTemp ?? 'warm',
        powerWatts: nextOn ? Math.max(2, Math.round((nextBrightness / 100) * 18)) : 0,
      };
    }),
  };
}

export function adjustClimateTarget(
  state: HomeAssistantState,
  entityId: string,
  deltaOrMode: { delta?: number; mode?: HaClimateMode }
): HomeAssistantState {
  const target = state.entities.find((e) => e.id === entityId);
  if (!target || target.domain !== 'climate') return state;

  const nextTarget =
    deltaOrMode.delta !== undefined
      ? Math.max(
          15.0,
          Math.min(28.0, Number(((target.targetTemp ?? 21.0) + deltaOrMode.delta).toFixed(1)))
        )
      : target.targetTemp ?? 21.0;

  const nextMode = deltaOrMode.mode ?? (target.climateMode === 'off' ? 'heat' : target.climateMode ?? 'heat');
  const nextOn = nextMode !== 'off';

  return {
    ...state,
    activeScene: null,
    entities: state.entities.map((e) =>
      e.id === entityId
        ? { ...e, targetTemp: nextTarget, climateMode: nextMode, stateOn: nextOn }
        : e
    ),
    activityLog: [
      {
        id: `log-${Date.now()}`,
        timestamp: currentTimeHHMM(),
        entityName: target.name,
        message:
          deltaOrMode.mode !== undefined
            ? `Modus auf ${nextMode === 'heat' ? 'Heizen' : nextMode === 'eco' ? 'Eco' : 'Aus'} geändert`
            : `Zieltemperatur auf ${nextTarget.toFixed(1)} °C eingestellt`,
        source: 'Benutzer',
      },
      ...state.activityLog.slice(0, 19),
    ],
  };
}

export function setCoverPosition(
  state: HomeAssistantState,
  entityId: string,
  position: number
): HomeAssistantState {
  const clamped = Math.max(0, Math.min(100, Math.round(position)));
  const target = state.entities.find((e) => e.id === entityId);
  if (!target || target.domain !== 'cover') return state;

  return {
    ...state,
    activeScene: null,
    entities: state.entities.map((e) =>
      e.id === entityId
        ? { ...e, coverPosition: clamped, stateOn: clamped > 0 }
        : e
    ),
    activityLog: [
      {
        id: `log-${Date.now()}`,
        timestamp: currentTimeHHMM(),
        entityName: target.name,
        message: `Position auf ${clamped}% gesetzt`,
        source: 'Benutzer',
      },
      ...state.activityLog.slice(0, 19),
    ],
  };
}

export function runAutomationNow(
  state: HomeAssistantState,
  automationId: string
): HomeAssistantState {
  const auto = state.automations.find((a) => a.id === automationId);
  if (!auto) return state;

  let next = state;
  if (auto.effectScene) {
    next = applySceneToState(next, auto.effectScene);
  } else if (auto.targetEntityId) {
    const target = next.entities.find((e) => e.id === auto.targetEntityId);
    if (target && target.stateOn !== (auto.targetStateOn ?? true)) {
      next = toggleEntityState(next, auto.targetEntityId);
    }
  }

  const stamp = `Heute, ${currentTimeHHMM()}`;
  return {
    ...next,
    automations: next.automations.map((a) =>
      a.id === automationId ? { ...a, lastTriggered: stamp } : a
    ),
    activityLog: [
      {
        id: `log-auto-${Date.now()}`,
        timestamp: currentTimeHHMM(),
        entityName: auto.name,
        message: `Automation manuell ausgelöst (${auto.actionLabel})`,
        source: 'Automation',
      },
      ...next.activityLog.slice(0, 19),
    ],
  };
}

export function validateNewAutomation(params: {
  name: string;
  triggerLabel: string;
  actionLabel: string;
}): string | null {
  if (!params.name.trim()) return 'Bitte einen Namen für die Automation angeben.';
  if (!params.triggerLabel.trim()) return 'Bitte einen Auslöser festlegen.';
  if (!params.actionLabel.trim()) return 'Bitte eine Aktion beschreiben.';
  return null;
}

export function validateNewEntity(params: {
  name: string;
  existing: HaEntity[];
}): string | null {
  const trimmed = params.name.trim();
  if (!trimmed) return 'Bitte einen Gerätenamen eingeben.';
  if (params.existing.some((e) => e.name.toLowerCase() === trimmed.toLowerCase())) {
    return `Ein Gerät mit dem Namen „${trimmed}“ existiert bereits.`;
  }
  return null;
}

export function createEntityObject(params: {
  name: string;
  room: HaRoomId;
  domain: HaEntityDomain;
  protocol: 'Matter' | 'Zigbee' | 'LAN';
}): HaEntity {
  const base: HaEntity = {
    id: `${params.domain}-${Date.now()}`,
    name: params.name.trim(),
    room: params.room,
    domain: params.domain,
    protocol: params.protocol,
    stateOn: params.domain !== 'sensor',
  };

  if (params.domain === 'light') {
    return { ...base, brightness: 80, colorTemp: 'warm', powerWatts: 12 };
  }
  if (params.domain === 'climate') {
    return {
      ...base,
      currentTemp: 20.5,
      targetTemp: 21.0,
      humidity: 46,
      climateMode: 'heat',
    };
  }
  if (params.domain === 'cover') {
    return { ...base, coverPosition: 100 };
  }
  if (params.domain === 'switch') {
    return { ...base, powerWatts: 25 };
  }
  if (params.domain === 'sensor') {
    return { ...base, stateOn: false, sensorValue: 'Bereit' };
  }
  return base;
}

export function computeLiveSmartHomePowerWatts(
  entities: HaEntity[],
  nasBaseWatts = 48
): number {
  const devicesWatts = entities.reduce(
    (sum, entity) => sum + (entity.stateOn ? entity.powerWatts ?? 0 : 0),
    0
  );
  return nasBaseWatts + devicesWatts;
}
