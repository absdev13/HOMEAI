import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FolderOpen,
  GitBranch,
  Moon,
  Sun,
  RefreshCw,
  RotateCcw,
  Server,
} from 'lucide-react';
import type { ThemeMode, WallpaperId } from '../types/zima';
import type { HaServerStatus } from './HaSidebar';
import { WALLPAPERS } from '../data/seedData';
import {
  buildZimaComposeYaml,
  normalizeAppDataPath,
  normalizeHostPort,
  normalizeRegistryImage,
  type ZimaInstallMethod,
} from '../utils/zimaComposeBuilder';

interface ZimaHostingViewProps {
  serverStatus: HaServerStatus;
  checkingStatus: boolean;
  onRefreshStatus: () => void;
  theme: ThemeMode;
  wallpaper: WallpaperId;
  onChangeTheme: (theme: ThemeMode) => void;
  onChangeWallpaper: (wallpaper: WallpaperId) => void;
  onResetDemo: () => void;
}

export function ZimaHostingView({
  serverStatus,
  checkingStatus,
  onRefreshStatus,
  theme,
  wallpaper,
  onChangeTheme,
  onChangeWallpaper,
  onResetDemo,
}: ZimaHostingViewProps) {
  const [installMethod, setInstallMethod] = useState<ZimaInstallMethod>('registry');
  const [hostPortInput, setHostPortInput] = useState('8124');
  const [appDataPathInput, setAppDataPathInput] = useState(
    '/DATA/AppData/ha-dashboard'
  );
  const [registryImageInput, setRegistryImageInput] = useState(
    'ghcr.io/absdev13/homeai:latest'
  );
  const [copiedCompose, setCopiedCompose] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const effectiveHostPort = normalizeHostPort(hostPortInput);
  const effectiveAppDataPath = normalizeAppDataPath(appDataPathInput);
  const effectiveRegistryImage = normalizeRegistryImage(registryImageInput);

  const composeSnippet = buildZimaComposeYaml({
    method: installMethod,
    hostPort: effectiveHostPort,
    appDataPath: effectiveAppDataPath,
    registryImage: effectiveRegistryImage,
  });

  const handleCopyCompose = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(composeSnippet).catch(() => {});
    }
    setCopiedCompose(true);
    window.setTimeout(() => setCopiedCompose(false), 2000);
  };

  const handleDownloadCompose = () => {
    const blob = new Blob([`${composeSnippet}\n`], {
      type: 'application/x-yaml;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'docker-compose.yml';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Live ZimaOS Container & Home Assistant Proxy Status */}
      <section
        aria-label="ZimaOS Container Status"
        className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-white/8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <Server className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                ZimaOS Hosting & Home Assistant Verbindung
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Server-seitiger Proxy über Umgebungsvariablen (HA_URL & HA_TOKEN) – keine Schlüssel im Browser
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={checkingStatus}
            onClick={onRefreshStatus}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-white/16 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${checkingStatus ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Verbindung prüfen
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Aktiver Modus</p>
            <p
              className={`font-semibold mt-1 ${
                serverStatus.connected
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-sky-600 dark:text-sky-400'
              }`}
            >
              {serverStatus.connected ? 'Live Home Assistant' : 'Lokaler Demo-Modus'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Ziel-Server</p>
            <p className="font-mono text-xs text-slate-900 dark:text-slate-100 mt-1.5 truncate">
              {serverStatus.hostLabel}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">ZimaOS Port-Mapping</p>
            <p className="font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100 mt-1.5">
              Host :{effectiveHostPort} → Container :3000
            </p>
          </div>
        </div>
      </section>

      {/* ZimaOS Custom Install Guide & Compose Generator */}
      <section
        aria-label="In ZimaOS installieren"
        className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-white/8">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Benutzerdefinierte App in ZimaOS installieren
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Nutzt das offizielle Debian-Image{' '}
              <code className="font-mono">node:22-slim</code> (volle Kompatibilität für Vite & Tailwind, kein „pull access denied“)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadCompose}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-white/15 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              .yml laden
            </button>
            <button
              type="button"
              onClick={handleCopyCompose}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-sky-600 text-white hover:bg-sky-500 transition-colors whitespace-nowrap"
            >
              {copiedCompose ? (
                <>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  YAML kopiert
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  YAML kopieren
                </>
              )}
            </button>
          </div>
        </div>

        {/* Method switcher */}
        <div
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
          role="group"
          aria-label="ZimaOS Installationsmethode"
        >
          <button
            type="button"
            onClick={() => setInstallMethod('files')}
            aria-pressed={installMethod === 'files'}
            className={`text-left p-3.5 rounded-xl border transition-colors ${
              installMethod === 'files'
                ? 'border-sky-500 bg-sky-500/10'
                : 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/4 hover:border-slate-300 dark:hover:border-white/20'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <FolderOpen className="w-4 h-4 text-sky-500 shrink-0" aria-hidden="true" />
              ZimaOS Files (Empfohlen)
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Kein Docker Hub & kein Terminal nötig. Nutzt{' '}
              <code className="font-mono">node:22-slim</code> +{' '}
              <code className="font-mono">/DATA/AppData</code> (erkennt auch ZIP-Unterordner).
            </p>
          </button>

          <button
            type="button"
            onClick={() => setInstallMethod('registry')}
            aria-pressed={installMethod === 'registry'}
            className={`text-left p-3.5 rounded-xl border transition-colors ${
              installMethod === 'registry'
                ? 'border-sky-500 bg-sky-500/10'
                : 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/4 hover:border-slate-300 dark:hover:border-white/20'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <GitBranch className="w-4 h-4 text-sky-500 shrink-0" aria-hidden="true" />
              GitHub Registry (ghcr.io)
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Fertiges Multi-Arch-Image via GitHub Actions Workflow (
              <code className="font-mono">.github/workflows/zimaos-docker.yml</code>).
            </p>
          </button>
        </div>

        {/* Parameter Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Freier Host-Port auf ZimaOS
            </span>
            <input
              type="number"
              min={1024}
              max={65535}
              value={hostPortInput}
              onChange={(e) => setHostPortInput(e.target.value)}
              aria-label="ZimaOS Host-Port"
              className="mt-1.5 w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/15 font-mono text-xs tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </label>

          {installMethod === 'files' ? (
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                ZimaOS AppData-Ordner (für Projektdateien)
              </span>
              <input
                type="text"
                value={appDataPathInput}
                onChange={(e) => setAppDataPathInput(e.target.value)}
                aria-label="ZimaOS AppData-Ordner"
                className="mt-1.5 w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/15 font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </label>
          ) : (
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Öffentliches Registry-Image (Docker Hub / GHCR)
              </span>
              <input
                type="text"
                value={registryImageInput}
                onChange={(e) => setRegistryImageInput(e.target.value)}
                aria-label="Registry Image"
                className="mt-1.5 w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/15 font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </label>
          )}
        </div>

        {/* Exact ZimaOS Step-by-Step Instructions */}
        {installMethod === 'files' ? (
          <ol className="space-y-2 text-sm text-slate-700 dark:text-slate-300 list-decimal list-inside">
            <li>
              In ZimaOS die <strong>Files-App</strong> öffnen, den Ordner{' '}
              <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white">
                {effectiveAppDataPath}
              </code>{' '}
              anlegen und die heruntergeladenen Projektdateien (inkl.{' '}
              <code className="font-mono text-xs">package.json</code>,{' '}
              <code className="font-mono text-xs">server.ts</code>,{' '}
              <code className="font-mono text-xs">src/</code>) dort entpacken.
            </li>
            <li>
              In ZimaOS öffnen:{' '}
              <strong>App Store → Benutzerdefinierte App installieren → Import → YAML</strong>, die
              Vorlage unten einfügen (oder über <strong>.yml laden</strong> hochladen) und auf{' '}
              <strong>Installieren</strong> klicken.
            </li>
            <li>
              Beim ersten Start zeigt der Container direkt auf Port{' '}
              <code className="font-mono text-xs">{effectiveHostPort}</code> den Live-Fortschritt
              für Paketinstallation und Build (~30–60 Sek.) und lädt danach automatisch das
              Dashboard. Für deine echte Home-Assistant-Instanz noch{' '}
              <code className="font-mono text-xs">HA_URL</code> und{' '}
              <code className="font-mono text-xs">HA_TOKEN</code> in den App-Einstellungen eintragen.
            </li>
          </ol>
        ) : (
          <ol className="space-y-2 text-sm text-slate-700 dark:text-slate-300 list-decimal list-inside">
            <li>
              Projekt zu GitHub pushen – der enthaltene Workflow baut automatisch ein
              Multi-Arch-Image (<code className="font-mono text-xs">amd64</code> +{' '}
              <code className="font-mono text-xs">arm64</code>) auf{' '}
              <code className="font-mono text-xs">ghcr.io</code>.
            </li>
            <li>
              Auf GitHub unter <strong>Packages → Package Settings</strong> die Sichtbarkeit auf{' '}
              <strong>Public</strong> stellen (sonst meldet ZimaOS „pull access denied“).
            </li>
            <li>
              Oben dein Image eintragen, YAML in ZimaOS unter{' '}
              <strong>Benutzerdefinierte App installieren → Import → YAML</strong> einfügen und
              installieren.
            </li>
          </ol>
        )}

        <pre className="rounded-xl bg-slate-950 text-slate-200 font-mono text-xs p-4 overflow-x-auto border border-white/10 leading-relaxed">
          {composeSnippet}
        </pre>
      </section>

      {/* Appearance & Theme */}
      <section
        aria-label="Erscheinungsbild"
        className="rounded-2xl bg-white/82 dark:bg-slate-900/72 backdrop-blur-xl border border-slate-200/90 dark:border-white/10 p-6 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-white/8">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Design & Hintergrund
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Oberfläche für Wand-Tablet, Desktop oder Smartphone anpassen
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-white/6"
            role="group"
            aria-label="Farbschema"
          >
            <button
              type="button"
              onClick={() => onChangeTheme('dark')}
              aria-pressed={theme === 'dark'}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                theme === 'dark'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              Dunkel
            </button>
            <button
              type="button"
              onClick={() => onChangeTheme('light')}
              aria-pressed={theme === 'light'}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                theme === 'light'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
              Hell
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {WALLPAPERS.map((wp) => {
            const selected = wallpaper === wp.id;
            return (
              <button
                key={wp.id}
                type="button"
                onClick={() => onChangeWallpaper(wp.id)}
                aria-pressed={selected}
                className={`rounded-xl overflow-hidden border text-left transition-all ${
                  selected
                    ? 'border-sky-500 ring-2 ring-sky-500/30'
                    : 'border-slate-200 dark:border-white/10 hover:border-slate-400 dark:hover:border-white/30'
                }`}
              >
                <div className="aspect-[16/10] w-full bg-slate-900 relative overflow-hidden">
                  {wp.imageUrl ? (
                    <img
                      src={wp.imageUrl}
                      alt={wp.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950" />
                  )}
                  {selected && (
                    <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-sky-600 text-white flex items-center justify-center shadow-sm">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  )}
                </div>
                <div className="p-2.5 bg-white dark:bg-slate-950/80">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {wp.name}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-200/80 dark:border-white/8">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Lokale Demo-Geräte und Szenen auf Ausgangszustand zurücksetzen
          </p>
          {confirmReset ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetDemo();
                  setConfirmReset(false);
                }}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-rose-600 text-white hover:bg-rose-500 transition-colors"
              >
                Zurücksetzen bestätigen
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
              >
                Abbrechen
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Demo-Daten zurücksetzen
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
