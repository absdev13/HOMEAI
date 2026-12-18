export type ZimaInstallMethod = 'files' | 'registry';

export interface ZimaComposeOptions {
  method: ZimaInstallMethod;
  hostPort: number;
  appDataPath: string;
  registryImage: string;
}

const DEFAULT_APP_DATA_PATH = '/DATA/AppData/ha-dashboard';
const DEFAULT_REGISTRY_IMAGE = 'ghcr.io/absdev13/homeai:latest';

export function normalizeHostPort(raw: string | number): number {
  const num = typeof raw === 'number' ? raw : Number.parseInt(raw, 10);
  if (Number.isInteger(num) && num >= 1024 && num <= 65535) {
    return num;
  }
  return 8124;
}

export function normalizeAppDataPath(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed || !/^\/DATA\/AppData\/[a-zA-Z0-9._/-]+$/.test(trimmed) || trimmed.includes('..')) {
    return DEFAULT_APP_DATA_PATH;
  }
  return trimmed;
}

export function normalizeRegistryImage(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || !/^[a-z0-9._/-]+(:[a-z0-9._-]+)?$/.test(trimmed)) {
    return DEFAULT_REGISTRY_IMAGE;
  }
  return trimmed;
}

export function buildZimaComposeYaml(options: ZimaComposeOptions): string {
  const hostPort = normalizeHostPort(options.hostPort);
  const appDataPath = normalizeAppDataPath(options.appDataPath);
  const registryImage = normalizeRegistryImage(options.registryImage);

  if (options.method === 'files') {
    const bootCommand =
      `D=/app; if [ ! -f /app/package.json ]; then for p in /app/*/package.json; do if [ -f "$p" ]; then D=$(dirname "$p"); break; fi; done; fi; cd "$D"; ` +
      `if [ -f zimaos-boot.mjs ]; then exec node zimaos-boot.mjs; ` +
      `elif [ -f package.json ]; then [ -f ./dist-server/server.mjs ] && [ -f ./dist/index.html ] || (npm install --include=dev --no-audit --no-fund --legacy-peer-deps && npm run build); exec node ./dist-server/server.mjs; ` +
      `else node -e "require('http').createServer(function(_,r){r.writeHead(200,{'content-type':'text/plain;charset=utf-8'});r.end('ZimaOS Container laeuft! Kopiere die Projektdateien in der ZimaOS Files-App nach ${appDataPath} und starte diese App neu.')}).listen(3000,'0.0.0.0')"; fi`;

    return `name: home-assistant-dashboard
services:
  ha-dashboard:
    container_name: ha-dashboard
    image: node:22-slim
    restart: unless-stopped
    working_dir: /app
    command:
      - sh
      - -c
      - ${JSON.stringify(bootCommand)}
    ports:
      - "${hostPort}:3000"
    volumes:
      - ${appDataPath}:/app
    environment:
      - NODE_ENV=production
      - PORT=3000
      - NPM_CONFIG_CACHE=/app/.npm-cache
      - HA_URL=http://192.168.178.50:8123
      - HA_TOKEN=DEIN_LANGLEBIGES_HA_TOKEN
      - TZ=Europe/Berlin
x-casaos:
  architectures:
    - amd64
    - arm64
  main: ha-dashboard
  author: absdev13
  category: Utilities
  icon: https://brands.home-assistant.io/homeassistant/icon.png
  scheme: http
  index: /
  port_map: "${hostPort}"
  title:
    de_de: HOMEAI Wetter & Info
    en_us: HOMEAI Weather & Info
  tagline:
    de_de: Wetter, Luftqualität & Home-Info auf ZimaOS
    en_us: Weather, Air Quality & Home Info on ZimaOS`;
  }

  return `name: home-assistant-dashboard
services:
  ha-dashboard:
    container_name: ha-dashboard
    image: ${registryImage}
    restart: unless-stopped
    ports:
      - "${hostPort}:3000"
    environment:
      - NODE_ENV=production
      - PORT=3000
      - HA_URL=http://192.168.178.50:8123
      - HA_TOKEN=DEIN_LANGLEBIGES_HA_TOKEN
      - TZ=Europe/Berlin
x-casaos:
  architectures:
    - amd64
  main: ha-dashboard
  author: absdev13
  category: Utilities
  icon: https://brands.home-assistant.io/homeassistant/icon.png
  scheme: http
  index: /
  port_map: "${hostPort}"
  title:
    de_de: HOMEAI Wetter & Info
    en_us: HOMEAI Weather & Info
  tagline:
    de_de: Wetter, Luftqualität & Home-Info auf ZimaOS
    en_us: Weather, Air Quality & Home Info on ZimaOS`;
}
