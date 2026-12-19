export type WorkspaceFileId = 'notiz.md' | 'docker-compose.yml' | 'script.py';

export interface WorkspaceFile {
  id: WorkspaceFileId;
  label: string;
  language: 'markdown' | 'yaml' | 'python';
  content: string;
  updatedAt: string;
}

export type AgentCursorSpeed = 'slow' | 'normal' | 'fast';

export interface AgentCursorSettings {
  enabled: boolean;
  speed: AgentCursorSpeed;
  showTrail: boolean;
}

export const DEFAULT_AGENT_CURSOR_SETTINGS: AgentCursorSettings = {
  enabled: true,
  speed: 'normal',
  showTrail: true,
};

export interface AgentCursorState {
  visible: boolean;
  x: number;
  y: number;
  label: string;
  clicking: boolean;
  typing: boolean;
  durationMs: number;
}

export interface AgentActivityEntry {
  id: string;
  time: string;
  text: string;
  source: 'browser' | 'bridge';
}

export const DEFAULT_WORKSPACE_FILES: WorkspaceFile[] = [
  {
    id: 'notiz.md',
    label: 'notiz.md',
    language: 'markdown',
    content: `# HOMEAI Notizen\n\n- ZimaOS Server läuft im Docker-Container\n- Wetterdaten kommen live von Open-Meteo\n- Sprachausgabe über Edge TTS\n`,
    updatedAt: '',
  },
  {
    id: 'docker-compose.yml',
    label: 'docker-compose.yml',
    language: 'yaml',
    content: `services:\n  homeai:\n    image: ghcr.io/absdev13/homeai:latest\n    container_name: homeai\n    restart: unless-stopped\n    ports:\n      - "3000:3000"\n`,
    updatedAt: '',
  },
  {
    id: 'script.py',
    label: 'script.py',
    language: 'python',
    content: `# Kleines Automations-Skript\nfrom datetime import datetime\n\ndef status_meldung(ort: str, temp_c: float) -> str:\n    zeit = datetime.now().strftime("%H:%M")\n    return f"[{zeit}] {ort}: {temp_c:.1f} °C"\n`,
    updatedAt: '',
  },
];

export const SPEED_DURATION_MS: Record<AgentCursorSpeed, number> = {
  slow: 950,
  normal: 620,
  fast: 320,
};
