# HOMEAI — Home Assistant Dashboard für ZimaOS

Ein modernes, eigenständiges **Home-Assistant Smart-Home-Dashboard**, entwickelt für das direkte Self-Hosting als Docker-Container auf **ZimaOS** (optimiert für x86_64 / Intel-Server).

[![Build & Publish ZimaOS Docker Image](https://github.com/absdev13/HOMEAI/actions/workflows/zimaos-docker.yml/badge.svg)](https://github.com/absdev13/HOMEAI/actions/workflows/zimaos-docker.yml)

---

## Features

- **Übersicht & Szenen:** Schnellszenen (*Zuhause*, *Filmabend*, *Gute Nacht*, *Abwesend*), Klima & Heizung, dimmbare Beleuchtung inkl. Farbtemperatur, Rollläden, Smart Lock & Steckdosen.
- **Raum-Ansicht:** Alle Geräte übersichtlich pro Raum (*Wohnzimmer*, *Küche*, *Schlafzimmer*, *Büro*, *Flur & Eingang*) mit Raum-Hauptschalter für die Beleuchtung.
- **Automationen & Energie:** Regeln erstellen, testen und schalten sowie Live-Leistungsmessung und Tagesverbrauch.
- **Sicherer Home-Assistant-Proxy:** Eingebauter Express-Backend-Proxy (`/api/ha/*`) – dein `HA_TOKEN` bleibt ausschließlich in serverseitigen Container-Umgebungsvariablen und wird niemals im Browser gespeichert.
- **Lokaler Demo-Modus:** Läuft ohne konfigurierte `HA_URL`/`HA_TOKEN` sofort interaktiv im Demo-Modus (gespeichert im Browser).
- **Design:** Dunkles Obsidian-Glass-Design & Light-Frost-Modus, wählbare Hintergründe, responsiv für Desktop, Wand-Tablet und Smartphone.

---

## Installation auf ZimaOS (Empfohlen über GHCR)

### 1. Package einmalig öffentlich machen
Nach dem ersten erfolgreichen GitHub-Actions-Build findest du auf GitHub unter **Packages → `homeai` → Package settings** die Option **Change visibility → Public**. Danach kann ZimaOS das Image ohne Login laden.

### 2. In ZimaOS importieren
Öffne in ZimaOS: **App Store → Benutzerdefinierte App installieren → Import → YAML** und füge folgende Konfiguration ein:

```yaml
name: home-assistant-dashboard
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
      - HA_URL=http://192.168.1.50:8123
      - HA_TOKEN=DEIN_LANGLEBIGES_HA_TOKEN
      - TZ=Europe/Berlin
    network_mode: bridge
x-casaos:
  architectures:
    - amd64
  main: ha-dashboard
  author: absdev13
  category: Home Automation
  icon: https://brands.home-assistant.io/homeassistant/icon.png
  scheme: http
  index: /
  port_map: "8124"
  title:
    de_de: Home Assistant Dashboard
    en_us: Home Assistant Dashboard
  tagline:
    de_de: Eigenes Home-Assistant-Dashboard gehostet auf ZimaOS
    en_us: Self-hosted Home Assistant Dashboard on ZimaOS
```

> **Tipp bei Port-Konflikt:** Falls Port `8124` auf deinem ZimaOS bereits belegt ist, ändere sowohl die Zahl links vom Doppelpunkt (`"8125:3000"`) als auch `port_map: "8125"`.

---

## Mit Home Assistant verbinden

1. In Home Assistant links unten auf dein **Profil → Sicherheit → Langlebige Zugriffstoken → Token erstellen** klicken.
2. In ZimaOS bei der App **Home Assistant Dashboard → Einstellungen → Umgebungsvariablen** folgende Werte setzen:

| Variable | Beispiel | Beschreibung |
| --- | --- | --- |
| `HA_URL` | `http://192.168.178.50:8123` | Lokale IP-Adresse deiner Home-Assistant-Instanz (im Bridge-Modus zuverlässiger als `.local`) |
| `HA_TOKEN` | `eyJhbGciOi...` | Dein Langlebiges Zugriffstoken aus Home Assistant |
| `PORT` | `3000` | Interner Container-Port (Standard `3000`, extern über `ports` gemappt) |
| `TZ` | `Europe/Berlin` | Zeitzone für Verlaufs- und Automationszeiten |

---

## Sicherheitsarchitektur

- **Keine Geheimnisse im Frontend:** `HA_URL` und `HA_TOKEN` existieren ausschließlich serverseitig in `process.env`.
- **Allowlist für Dienste:** `/api/ha/services/:domain/:service` erlaubt nur freigegebene Smart-Home-Domänen (`light`, `climate`, `cover`, `lock`, `switch`, `scene`, `automation`) und prüft jede `entity_id` sowie numerische Grenzen serverseitig.
- **Keine benutzerdefinierten Ziel-URLs:** Der Server spricht ausschließlich mit der per `HA_URL` konfigurierten Instanz.

---

## Lokale Entwicklung

```bash
npm install
npm run dev
```

Die App läuft lokal unter `http://localhost:3000`.

### Tests & Build

```bash
npm run lint
npm run build
npx tsx --test src/utils/*.test.ts
```

---

## Lizenz

Veröffentlicht unter der [MIT-Lizenz](./LICENSE).
