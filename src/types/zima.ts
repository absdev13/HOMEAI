import type { HomeAssistantState } from './homeAssistant';

export type NavSection =
  | 'homeassistant'
  | 'dashboard'
  | 'files'
  | 'appstore'
  | 'storage'
  | 'network'
  | 'settings';

export type ThemeMode = 'dark' | 'light';

export type WallpaperId = 'alpine' | 'basalt' | 'studio' | 'matte';

export interface WallpaperOption {
  id: WallpaperId;
  name: string;
  description: string;
  imageUrl: string | null;
  recommendedTheme: ThemeMode;
}

export type AppCategory =
  | 'Media'
  | 'Cloud & Files'
  | 'Smart Home'
  | 'Network'
  | 'Utilities';

export type ContainerStatus = 'running' | 'stopped' | 'installing';

export type AppIconKind =
  | 'jellyfin'
  | 'immich'
  | 'nextcloud'
  | 'homeassistant'
  | 'qbittorrent'
  | 'adguard'
  | 'vaultwarden'
  | 'tailscale'
  | 'syncthing'
  | 'paperless'
  | 'plex'
  | 'grafana'
  | 'custom';

export interface ZimaApp {
  id: string;
  name: string;
  tagline: string;
  description: string;
  category: AppCategory;
  image: string;
  version: string;
  port: number;
  status: ContainerStatus;
  installed: boolean;
  icon: AppIconKind;
  accentColor: string;
  memoryMb: number;
  cpuPercent: number;
  volumes: string[];
  developer: string;
  updatedAt: string;
  logs: string[];
}

export type FileNodeType = 'folder' | 'text' | 'image' | 'video' | 'archive' | 'document';

export interface FileNode {
  id: string;
  parentId: string | null;
  name: string;
  type: FileNodeType;
  sizeBytes: number;
  modifiedAt: string;
  starred?: boolean;
  shared?: boolean;
  content?: string;
  previewUrl?: string;
}

export type RaidLevel = 'RAID 0' | 'RAID 1' | 'RAID 5' | 'JBOD';

export type DriveInterface = 'SATA III' | 'NVMe PCIe 4.0';

export type DriveHealth = 'Healthy' | 'Warning' | 'Unallocated';

export interface PhysicalDrive {
  id: string;
  bay: string;
  model: string;
  serial: string;
  interfaceType: DriveInterface;
  capacityBytes: number;
  temperatureC: number;
  health: DriveHealth;
  powerOnHours: number;
  poolId: string | null;
}

export interface StoragePool {
  id: string;
  name: string;
  raidLevel: RaidLevel;
  filesystem: 'ZFS' | 'ext4' | 'Btrfs';
  driveIds: string[];
  usedBytes: number;
  health: 'Healthy' | 'Scrubbing' | 'Degraded';
  lastScrub: string;
  mountPath: string;
}

export interface NetworkShare {
  id: string;
  name: string;
  path: string;
  protocol: 'SMB' | 'NFS' | 'SMB + NFS';
  access: 'Read / Write' | 'Read Only';
  enabled: boolean;
  activeClients: number;
  description: string;
}

export interface NetworkInterface {
  id: string;
  name: string;
  speedLabel: string;
  ipAddress: string;
  macAddress: string;
  status: 'Connected' | 'Standby';
  rxMbps: number;
  txMbps: number;
}

export interface ZimaSettings {
  deviceName: string;
  hostname: string;
  timezone: string;
  theme: ThemeMode;
  wallpaper: WallpaperId;
  autoUpdateApps: boolean;
  smartEmailAlerts: boolean;
  sshEnabled: boolean;
}

export interface TelemetryPoint {
  cpu: number;
  memory: number;
  netRxMbps: number;
  netTxMbps: number;
  tempC: number;
}

export interface ZimaState {
  apps: ZimaApp[];
  files: FileNode[];
  drives: PhysicalDrive[];
  pools: StoragePool[];
  shares: NetworkShare[];
  interfaces: NetworkInterface[];
  settings: ZimaSettings;
  homeAssistant: HomeAssistantState;
}
