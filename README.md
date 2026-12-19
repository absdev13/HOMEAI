# HOMEAI — Wetter & Info Dashboard für ZimaOS

Ein modernes, eigenständiges **Wetter-, Luftqualitäts- und Info-Dashboard**, entwickelt für das direkte Self-Hosting als Docker-Container auf **ZimaOS** (optimiert für x86_64 / Intel-Server).

[![Build & Publish ZimaOS Docker Image](https://github.com/absdev13/HOMEAI/actions/workflows/zimaos-docker.yml/badge.svg)](https://github.com/absdev13/HOMEAI/actions/workflows/zimaos-docker.yml)

---

## Features

- **Live-Wetter (Open-Meteo, ohne API-Key):** Aktuelle Temperatur, gefühlte Temperatur, Min/Max, Sonnenauf- und Sonnenuntergang, Luftfeuchtigkeit, Wind & Böen, Luftdruck, Regen & UV-Index sowie 24-Stunden-Verlauf und 7-Tage-Vorhersage.
- **Luft & Umwelt:** EU-Luftqualitätsindex (AQI), PM2.5, PM10, Ozon (O₃), Stickstoffdioxid (NO₂), Kohlenmonoxid (CO) und 24h-Feinstaubverlauf.
- **Orte verwalten:** Weltweite Städtesuche über Open-Meteo Geocoding mit sofortigen Live-Temperaturen für gespeicherte Favoriten.
- **JARVIS (Mark-LVIII Web HUD):** Living-HUD inspiriert von *FatihMakes/Mark-LVIII* mit **Arc Core** (CPU/RAM-Bögen, Radar-Sweep & Sprachwellen), **Edge TTS** (6 natürliche deutsche Neural-Stimmen ohne API-Key im `VOICE`-Panel), wählbarem `LOOK`-Design, `MEMORY`, `REMINDERS`, Live-`SYSTEM`-Ring-Gauges (`/api/system/metrics`) und Gemini Function Calling. Benötigt `GEMINI_API_KEY` für den Chat.
- **Optionale Home-Assistant-Umweltsensoren:** Optionaler Read-Only-Proxy (`/api/ha/environment`) für lokale `weather.*`- und Umwelt-`sensor.*`-Entitäten.
- **Stabiles ZimaOS-Hosting:** Vorkompiliertes Node-Bundle (`node dist-server/server.mjs`) ohne `tsx`, `esbuild` oder `vite` zur Laufzeit. GitHub Actions startet und prüft den fertigen Container per Smoke-Test vor jedem Push nach GHCR.
- **Design:** Obsidian-Glass-Darkmode & Light-Frost-Modus, wählbare Hintergründe, responsiv für Desktop, Tablet und Smartphone.

---

## Installation auf ZimaOS (Empfohlen über GHCR)

### 1. Package einmalig öffentlich machen
Nach dem ersten erfolgreichen GitHub-Actions-Build findest du auf GitHub unter **Packages → `homeai` → Package settings** die Option **Change visibility → Public**. Danach kann ZimaOS das Image ohne Login laden.

### 2. In ZimaOS importieren
Öffne in ZimaOS: **App Store → Benutzerdefinierte App installieren → Import → YAML** und füge folgende Konfiguration ein:

```yaml
name: homeai-wetter
services:
  ha-dashboard:
    container_name: ha-dashboard
    image: ghcr.io/absdev13/homeai:latest
    restart: unless-stopped
    ports:
      - "8124:3000"
    environment:
      - NODE_ENV=production
      - PORT=3000
      - TZ=Europe/Berlin
x-casaos:
  architectures:
    - amd64
  main: ha-dashboard
  author: absdev13
  category: Utilities
  scheme: http
  index: /
  port_map: "8124"
  title:
    de_de: HOMEAI Wetter & Info
    en_us: HOMEAI Weather & Info
  tagline:
    de_de: Wetter-, Luftqualitäts- und Info-Dashboard auf ZimaOS
    en_us: Self-hosted Weather, Air Quality & Info Dashboard on ZimaOS
```

> **Hinweis zu Port-Konflikten:** Falls Port `8124` auf deinem ZimaOS bereits belegt ist, ändere sowohl die Zahl links vom Doppelpunkt (`"8125:3000"`) als auch `port_map: "8125"`.

---

## Optional: Home-Assistant-Umweltsensoren verbinden

Ohne Konfiguration läuft HOMEAI sofort eigenständig mit Live-Daten von Open-Meteo. Optional kannst du unter **Einstellungen → Umgebungsvariablen** in ZimaOS lokale Home-Assistant-Sensoren einbinden:

| Variable | Beispiel | Beschreibung |
| --- | --- | --- |
| `HA_URL` | `http://192.168.178.50:8123` | Lokale IP-Adresse deiner Home-Assistant-Instanz |
| `HA_TOKEN` | `eyJhbGciOi...` | Langlebiges Zugriffstoken aus Home Assistant |
| `PORT` | `3000` | Interner Container-Port (Standard `3000`) |
| `TZ` | `Europe/Berlin` | Zeitzone für Wetter- und Zeitangaben |

---

## Architektur & Stabilität

- **Reiner JS-Produktionsserver:** `npm run build` baut sowohl das Frontend (`dist/`) als auch das eigenständige Backend-Bundle (`dist-server/server.mjs`). Der Runtime-Container startet direkt mit `node dist-server/server.mjs`.
- **Automatischer Container-Smoke-Test:** Der Workflow `.github/workflows/zimaos-docker.yml` baut das `linux/amd64`-Image, startet den Container testweise, prüft `/api/ha/status` sowie `/` und veröffentlicht erst bei bestandenem Test nach `ghcr.io/absdev13/homeai:latest`.
- **Sicherheit:** `HA_URL` und `HA_TOKEN` verbleiben ausschließlich serverseitig in `process.env`. `/api/ha/environment` liest ausschließlich freigegebene Wetter- und Umwelt-Sensoren (Read-Only).

---

## Lokale Entwicklung

```bash
npm install
npm run dev
```

Die App läuft lokal unter `http://localhost:3000`.

### Tests & Produktions-Build

```bash
npm run lint
npm run build
npm start
npx tsx --test src/utils/*.test.ts
```

---

## Lizenz

Veröffentlicht unter der [MIT-Lizenz](./LICENSE).
