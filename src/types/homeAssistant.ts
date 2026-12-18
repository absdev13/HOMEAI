export type HaRoomId =
  | 'wohnzimmer'
  | 'kueche'
  | 'schlafzimmer'
  | 'buero'
  | 'flur';

export type HaEntityDomain = 'light' | 'climate' | 'cover' | 'lock' | 'switch' | 'sensor';

export type HaSceneId = 'zuhause' | 'filmabend' | 'gute_nacht' | 'abwesend';

export type HaColorTemp = 'warm' | 'neutral' | 'daylight';

export type HaClimateMode = 'heat' | 'eco' | 'off';

export interface HaEntity {
  id: string;
  name: string;
  room: HaRoomId;
  domain: HaEntityDomain;
  protocol: 'Matter' | 'Zigbee' | 'LAN' | 'ZimaOS';
  stateOn: boolean;
  brightness?: number; // 0-100 for lights
  colorTemp?: HaColorTemp;
  currentTemp?: number; // °C for climate / sensors
  targetTemp?: number; // °C for climate
  humidity?: number; // %
  climateMode?: HaClimateMode;
  coverPosition?: number; // 0 (closed) to 100 (open)
  powerWatts?: number;
  sensorValue?: string;
}

export interface HaAutomation {
  id: string;
  name: string;
  description: string;
  triggerLabel: string;
  actionLabel: string;
  enabled: boolean;
  lastTriggered: string;
  effectScene?: HaSceneId;
  targetEntityId?: string;
  targetStateOn?: boolean;
}

export interface HaActivityEntry {
  id: string;
  timestamp: string;
  entityName: string;
  message: string;
  source: 'Benutzer' | 'Automation' | 'Szene' | 'ZimaOS';
}

export interface HaIntegration {
  id: string;
  name: string;
  protocol: string;
  devicesCount: number;
  entitiesCount: number;
  status: 'Verbunden' | 'Bereit';
  lastSync: string;
}

export interface HomeAssistantState {
  activeScene: HaSceneId | null;
  entities: HaEntity[];
  automations: HaAutomation[];
  activityLog: HaActivityEntry[];
  integrations: HaIntegration[];
}
