export type Mark58CenterMode = 'arc_core' | 'reactor' | 'orb';
export type Mark58AccentId = 'cyan' | 'amber' | 'emerald' | 'crimson' | 'violet';
export type Mark58BackgroundMode = 'grid' | 'hex' | 'stars' | 'plain';
export type Mark58MotionMode = 'full' | 'calm' | 'still';

export interface Mark58UiLook {
  center: Mark58CenterMode;
  accent: Mark58AccentId;
  background: Mark58BackgroundMode;
  motion: Mark58MotionMode;
  scanlines: boolean;
  glow: boolean;
  parallax: boolean;
}

export const DEFAULT_MARK58_LOOK: Mark58UiLook = {
  center: 'arc_core',
  accent: 'cyan',
  background: 'grid',
  motion: 'full',
  scanlines: true,
  glow: true,
  parallax: true,
};

export interface Mark58AccentPalette {
  id: Mark58AccentId;
  label: string;
  primary: string;
  soft: string;
  border: string;
  glow: string;
  textClass: string;
  bgClass: string;
}

export const MARK58_ACCENTS: Record<Mark58AccentId, Mark58AccentPalette> = {
  cyan: {
    id: 'cyan',
    label: 'Arc Cyan',
    primary: '#38bdf8',
    soft: 'rgba(56,189,248,0.16)',
    border: 'rgba(56,189,248,0.45)',
    glow: 'rgba(14,165,233,0.42)',
    textClass: 'text-sky-400',
    bgClass: 'bg-sky-500',
  },
  amber: {
    id: 'amber',
    label: 'Mk Amber',
    primary: '#fbbf24',
    soft: 'rgba(251,191,36,0.16)',
    border: 'rgba(251,191,36,0.45)',
    glow: 'rgba(245,158,11,0.42)',
    textClass: 'text-amber-400',
    bgClass: 'bg-amber-500',
  },
  emerald: {
    id: 'emerald',
    label: 'Tactical Green',
    primary: '#34d399',
    soft: 'rgba(52,211,153,0.16)',
    border: 'rgba(52,211,153,0.45)',
    glow: 'rgba(16,185,129,0.42)',
    textClass: 'text-emerald-400',
    bgClass: 'bg-emerald-500',
  },
  crimson: {
    id: 'crimson',
    label: 'Iron Red',
    primary: '#fb7185',
    soft: 'rgba(251,113,133,0.16)',
    border: 'rgba(251,113,133,0.45)',
    glow: 'rgba(244,63,94,0.42)',
    textClass: 'text-rose-400',
    bgClass: 'bg-rose-500',
  },
  violet: {
    id: 'violet',
    label: 'Quantum Violet',
    primary: '#a78bfa',
    soft: 'rgba(167,139,250,0.16)',
    border: 'rgba(167,139,250,0.45)',
    glow: 'rgba(139,92,246,0.42)',
    textClass: 'text-violet-400',
    bgClass: 'bg-violet-500',
  },
};

export interface MemoryFact {
  id: string;
  text: string;
  createdAt: string;
}

export interface ReminderItem {
  id: string;
  title: string;
  time: string;
  completed: boolean;
  createdAt: string;
}

export interface SystemMetricsPayload {
  hostname: string;
  platform: string;
  arch: string;
  nodeVersion: string;
  cpuCores: number;
  cpuPercent: number;
  memoryPercent: number;
  memoryUsedGb: number;
  memoryTotalGb: number;
  diskPercent: number | null;
  diskUsedGb: number | null;
  diskTotalGb: number | null;
  loadAvg1m: number;
  uptimeSeconds: number;
  timestamp: string;
}

export type JarvisAction =
  | { type: 'remember_fact'; fact: string }
  | { type: 'create_reminder'; title: string; time: string }
  | { type: 'switch_city'; cityName: string }
  | {
      type: 'open_section';
      section:
        | 'weather'
        | 'air'
        | 'locations'
        | 'jarvis'
        | 'hosting'
        | 'settings'
        | 'workspace';
    }
  | {
      type: 'set_appearance';
      theme?: 'dark' | 'light';
      accent?: Mark58AccentId;
    }
  | {
      type: 'edit_workspace_file';
      filename: 'notiz.md' | 'docker-compose.yml' | 'script.py';
      content: string;
      mode: 'replace' | 'append';
    }
  | {
      type: 'move_cursor_to_target';
      targetId: string;
      label: string;
      click: boolean;
    };
