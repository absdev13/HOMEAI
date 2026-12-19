import { useCallback, useRef, useState } from 'react';
import {
  MousePointerClick,
  Play,
  Square,
  Send,
  Undo2,
  Copy,
  Check,
  Terminal,
  FileCode2,
  AlertCircle,
  Unplug,
  Plug,
  Eye,
  EyeOff,
  Monitor,
  Smartphone,
  Download,
  CheckCircle2,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type {
  AgentActivityEntry,
  AgentCursorSettings,
  AgentCursorSpeed,
  WorkspaceFile,
  WorkspaceFileId,
} from '../types/agentCursor';
import {
  MARK58_ACCENTS,
  type JarvisAction,
  type Mark58UiLook,
} from '../types/mark58';
import type { JarvisContext } from '../utils/jarvisPrompt';

interface DesktopAgentViewProps {
  files: WorkspaceFile[];
  activeFileId: WorkspaceFileId;
  onSelectFile: (id: WorkspaceFileId) => void;
  onChangeFileContent: (id: WorkspaceFileId, content: string) => void;
  canUndo: boolean;
  onUndo: () => void;
  isAgentBusy: boolean;
  isTypingIntoEditor: boolean;
  agentSettings: AgentCursorSettings;
  onChangeAgentSettings: (patch: Partial<AgentCursorSettings>) => void;
  look: Mark58UiLook;
  activityLog: AgentActivityEntry[];
  jarvisContext: JarvisContext;
  onRunDemo: () => void;
  onStopAgent: () => void;
  onExecuteActions: (actions: JarvisAction[]) => void;
  onLogActivity: (text: string, source?: 'browser' | 'bridge') => void;
  onOpenWallpaperPreview?: (variant: 'jarvis' | 'weather') => void;
}

const QUICK_COMMANDS = [
  {
    label: 'Notiz ergänzen',
    prompt:
      'Ergänze in notiz.md eine kurze Zeile mit dem aktuellen Wetter und der Luftqualität.',
  },
  {
    label: 'Docker erweitern',
    prompt:
      'Ergänze in docker-compose.yml einen einfachen healthcheck für Port 3000.',
  },
  {
    label: 'Python-Funktion',
    prompt:
      'Erweitere script.py um eine kurze Funktion regen_warnung(prozent: int) -> str.',
  },
  {
    label: 'Zu Amber',
    prompt: 'Stelle die Akzentfarbe auf Amber um und zeige dabei den Mauszeiger.',
  },
];

const COMPANION_SCRIPT = `# homeai_desktop_bridge.py — Optionale lokale Desktop-Bridge (nur localhost)
# Installation: pip install websockets pyautogui
# Start:        python homeai_desktop_bridge.py
import asyncio, json, pyautogui, websockets

pyautogui.FAILSAFE = True  # Maus in obere linke Ecke = sofortiger Stopp

async def handle(ws):
    async for raw in ws:
        cmd = json.loads(raw)
        action = cmd.get("action")
        print(f"Anfrage: {action} -> {cmd}")
        if input("Ausfuehren? (j/N): ").strip().lower() != "j":
            await ws.send(json.dumps({"ok": False, "reason": "abgelehnt"}))
            continue
        if action == "move":
            pyautogui.moveTo(int(cmd["x"]), int(cmd["y"]), duration=0.4)
        elif action == "click":
            pyautogui.click(int(cmd["x"]), int(cmd["y"]))
        elif action == "type":
            pyautogui.write(str(cmd["text"]), interval=0.02)
        await ws.send(json.dumps({"ok": True}))

async def main():
    async with websockets.serve(handle, "127.0.0.1", 8787):
        print("HOMEAI Desktop-Bridge bereit auf ws://127.0.0.1:8787")
        await asyncio.Future()

asyncio.run(main())`;

export function DesktopAgentView({
  files,
  activeFileId,
  onSelectFile,
  onChangeFileContent,
  canUndo,
  onUndo,
  isAgentBusy,
  isTypingIntoEditor,
  agentSettings,
  onChangeAgentSettings,
  look,
  activityLog,
  jarvisContext,
  onRunDemo,
  onStopAgent,
  onExecuteActions,
  onLogActivity,
  onOpenWallpaperPreview,
}: DesktopAgentViewProps) {
  const [command, setCommand] = useState('');
  const [sending, setSending] = useState(false);
  const [reply, setReply] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [showScript, setShowScript] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  // Optional local Desktop-Bridge WebSocket state (strictly localhost 127.0.0.1)
  const [bridgeStatus, setBridgeStatus] = useState<
    'disconnected' | 'connecting' | 'connected' | 'error'
  >('disconnected');
  const [bridgeMessage, setBridgeMessage] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const palette = MARK58_ACCENTS[look.accent];
  const activeFile = files.find((f) => f.id === activeFileId) ?? files[0];

  const handleSendCommand = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || sending) return;
      setSending(true);
      setError(null);
      setReply(null);
      setCommand('');

      try {
        const res = await fetch('/api/jarvis/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: [{ role: 'user', text }],
            context: {
              ...jarvisContext,
              workspaceFiles: files.map((f) => ({
                id: f.id,
                content: f.content,
              })),
            },
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          reply?: string;
          error?: string;
          actions?: JarvisAction[];
        };

        if (!res.ok || !data.reply) {
          throw new Error(
            data.error ?? 'Der Desktop-Agent konnte den Befehl nicht ausführen.'
          );
        }

        setReply(data.reply);
        if (Array.isArray(data.actions) && data.actions.length > 0) {
          onExecuteActions(data.actions);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Verbindung zu JARVIS fehlgeschlagen.'
        );
      } finally {
        setSending(false);
      }
    },
    [sending, jarvisContext, files, onExecuteActions]
  );

  const handleToggleBridge = () => {
    if (bridgeStatus === 'connected' || bridgeStatus === 'connecting') {
      wsRef.current?.close();
      wsRef.current = null;
      setBridgeStatus('disconnected');
      setBridgeMessage('Lokale Desktop-Bridge getrennt.');
      onLogActivity('Desktop-Bridge getrennt', 'bridge');
      return;
    }

    setBridgeStatus('connecting');
    setBridgeMessage('Verbinde mit ws://127.0.0.1:8787 …');
    try {
      const socket = new WebSocket('ws://127.0.0.1:8787');
      wsRef.current = socket;

      const timer = window.setTimeout(() => {
        if (socket.readyState !== WebSocket.OPEN) {
          socket.close();
          setBridgeStatus('error');
          setBridgeMessage(
            'Keine laufende Bridge gefunden. Starte lokal homeai_desktop_bridge.py oder nutze die direkte Browser-Steuerung oben.'
          );
        }
      }, 2500);

      socket.onopen = () => {
        window.clearTimeout(timer);
        setBridgeStatus('connected');
        setBridgeMessage('Lokale Desktop-Bridge auf 127.0.0.1:8787 verbunden.');
        onLogActivity('Desktop-Bridge verbunden (127.0.0.1:8787)', 'bridge');
      };

      socket.onerror = () => {
        window.clearTimeout(timer);
        setBridgeStatus('error');
        setBridgeMessage(
          'Keine lokale Bridge auf Port 8787 aktiv. Die sichtbare Maus-Steuerung im Browser funktioniert trotzdem sofort.'
        );
      };

      socket.onclose = () => {
        window.clearTimeout(timer);
        wsRef.current = null;
        setBridgeStatus((prev) => (prev === 'error' ? 'error' : 'disconnected'));
      };
    } catch {
      setBridgeStatus('error');
      setBridgeMessage(
        'Browser blockierte die lokale WebSocket-Verbindung zu 127.0.0.1:8787.'
      );
    }
  };

  const copyText = async (text: string, kind: 'code' | 'script') => {
    try {
      await navigator.clipboard.writeText(text);
      if (kind === 'code') {
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 1800);
      } else {
        setCopiedScript(true);
        window.setTimeout(() => setCopiedScript(false), 1800);
      }
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  return (
    <div className="space-y-5 pb-8">
      {/* Header & Agent Cursor Controls */}
      <section className="rounded-2xl bg-white/80 dark:bg-slate-900/65 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-slate-950"
              style={{ backgroundColor: palette.primary }}
            >
              <MousePointerClick className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Desktop-Agent & Live-Mauszeiger
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                JARVIS fährt mit einer sichtbaren Maus über das Dashboard, klickt Buttons und bearbeitet Dateien im Workspace live wie ein Coding-Agent.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onChangeAgentSettings({ enabled: !agentSettings.enabled })
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                agentSettings.enabled
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                  : 'bg-slate-100 dark:bg-white/8 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10'
              }`}
            >
              {agentSettings.enabled ? (
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {agentSettings.enabled ? 'Maus eingeblendet' : 'Maus ausgeblendet'}
            </button>

            <div className="inline-flex rounded-lg p-0.5 bg-slate-100 dark:bg-white/8 border border-slate-200/80 dark:border-white/10 text-[11px]">
              {(
                [
                  { id: 'slow', label: 'Kino' },
                  { id: 'normal', label: 'Normal' },
                  { id: 'fast', label: 'Schnell' },
                ] as Array<{ id: AgentCursorSpeed; label: string }>
              ).map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => onChangeAgentSettings({ speed: sp.id })}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    agentSettings.speed === sp.id
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {sp.label}
                </button>
              ))}
            </div>

            {!isAgentBusy ? (
              <button
                type="button"
                onClick={onRunDemo}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-950 transition-opacity hover:opacity-90"
                style={{ backgroundColor: palette.primary }}
              >
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                Live-Demo starten
              </button>
            ) : (
              <button
                type="button"
                onClick={onStopAgent}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-500 transition-colors"
              >
                <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                Stopp
              </button>
            )}
          </div>
        </div>

        {/* Agent Command Input */}
        <div className="space-y-2.5 pt-2 border-t border-slate-200/70 dark:border-white/10">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_COMMANDS.map((q) => (
              <button
                key={q.label}
                type="button"
                disabled={sending || isAgentBusy}
                onClick={() => void handleSendCommand(q.prompt)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 dark:bg-white/8 text-slate-700 dark:text-slate-200 hover:bg-sky-600 hover:text-white disabled:opacity-50 transition-colors"
              >
                {q.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendCommand(command);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              disabled={sending}
              placeholder="z. B. „Ergänze in docker-compose.yml einen Healthcheck“ oder „Stell das Design auf Hell“ …"
              className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-white/12 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/50"
            />
            <button
              type="submit"
              disabled={!command.trim() || sending}
              className="h-10 px-4 rounded-xl text-xs font-semibold text-slate-950 inline-flex items-center gap-1.5 disabled:opacity-45 shrink-0"
              style={{ backgroundColor: palette.primary }}
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">
                {sending ? 'Arbeitet…' : 'Ausführen'}
              </span>
            </button>
          </form>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-200"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {reply && (
            <div className="rounded-xl bg-sky-500/10 border border-sky-500/25 px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-100 leading-relaxed">
              <span className="font-mono font-semibold text-sky-600 dark:text-sky-400 mr-2">
                JARVIS:
              </span>
              {reply}
            </div>
          )}
        </div>
      </section>

      {/* Main Grid: Live Workspace Editor + Activity Log */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-5">
        <section
          className={`rounded-2xl bg-slate-950/90 text-slate-100 border overflow-hidden transition-shadow ${
            isTypingIntoEditor ? 'shadow-[0_0_0_2px_rgba(56,189,248,0.65)]' : ''
          }`}
          style={{
            borderColor: isTypingIntoEditor
              ? palette.primary
              : 'rgba(148,163,184,0.22)',
          }}
        >
          {/* File Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-900/90 border-b border-white/10">
            <div className="flex items-center gap-1 overflow-x-auto">
              {files.map((file) => {
                const active = file.id === activeFile.id;
                return (
                  <button
                    key={file.id}
                    type="button"
                    data-jarvis-target={`file-${file.id}`}
                    onClick={() => onSelectFile(file.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-800 text-white border border-white/15'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                    }`}
                  >
                    <FileCode2
                      className="w-3.5 h-3.5 shrink-0"
                      style={active ? { color: palette.primary } : undefined}
                      aria-hidden="true"
                    />
                    {file.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              {isTypingIntoEditor && (
                <span
                  className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 animate-pulse"
                  style={{ color: palette.primary }}
                >
                  JARVIS tippt…
                </span>
              )}
              <button
                type="button"
                disabled={!canUndo}
                onClick={onUndo}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium text-slate-300 hover:bg-white/10 disabled:opacity-35 transition-colors"
                title="Letzte Änderung rückgängig machen"
              >
                <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                Zurück
              </button>
              <button
                type="button"
                onClick={() => void copyText(activeFile.content, 'code')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium text-slate-300 hover:bg-white/10 transition-colors"
              >
                {copiedCode ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {copiedCode ? 'Kopiert' : 'Kopieren'}
              </button>
            </div>
          </div>

          <textarea
            data-jarvis-target="workspace-editor"
            aria-label={`Editor für ${activeFile.label}`}
            value={activeFile.content}
            onChange={(e) => onChangeFileContent(activeFile.id, e.target.value)}
            spellCheck={false}
            rows={13}
            className="w-full p-4 bg-transparent text-slate-100 font-mono text-xs sm:text-[13px] leading-relaxed resize-y focus:outline-none"
          />

          <div className="flex items-center justify-between px-4 py-2 bg-slate-900/70 border-t border-white/10 text-[10px] font-mono text-slate-400">
            <span>{activeFile.label} · {activeFile.language.toUpperCase()}</span>
            <span>
              {activeFile.updatedAt
                ? `Bearbeitet ${activeFile.updatedAt}`
                : `${activeFile.content.length} Zeichen`}
            </span>
          </div>
        </section>

        {/* Activity Log */}
        <section className="rounded-2xl bg-white/80 dark:bg-slate-900/65 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 p-4 flex flex-col">
          <h3 className="text-xs font-mono uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400 pb-2.5 border-b border-slate-200/70 dark:border-white/10">
            Aktionen & Verlauf
          </h3>

          <div className="flex-1 overflow-y-auto max-h-[300px] mt-3 space-y-2">
            {activityLog.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                Starte die Live-Demo oder gib oben einen Befehl ein, damit JARVIS seine Maus bewegt und Aktionen protokolliert.
              </p>
            ) : (
              activityLog.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl bg-slate-100/80 dark:bg-white/5 border border-slate-200/70 dark:border-white/8 px-3 py-2 text-[11px]"
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    <span>{entry.time}</span>
                    <span className="uppercase">
                      {entry.source === 'bridge' ? 'OS-Bridge' : 'Browser'}
                    </span>
                  </div>
                  <p className="text-slate-800 dark:text-slate-100 mt-0.5 leading-snug">
                    {entry.text}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Optional Local OS Desktop Bridge */}
      <section className="rounded-2xl bg-white/80 dark:bg-slate-900/65 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 p-5 space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <Terminal
              className="w-5 h-5 text-sky-500 mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Echte Desktop-Verbindung (optional, außerhalb des Browsers)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Aus Sicherheitsgründen dürfen Browser keine Maus außerhalb des Tabs bewegen. Wenn JARVIS auch Programme auf deinem Windows-, macOS- oder Linux-Desktop bewegen soll, kannst du lokal eine kleine Companion-Bridge auf{' '}
                <code className="font-mono text-[11px]">ws://127.0.0.1:8787</code>{' '}
                starten.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                bridgeStatus === 'connected'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                  : 'bg-slate-100 dark:bg-white/8 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10'
              }`}
            >
              {bridgeStatus === 'connected' ? 'Verbunden' : 'Nicht verbunden'}
            </span>
            <button
              type="button"
              onClick={handleToggleBridge}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-600 text-white hover:bg-sky-500 transition-colors"
            >
              {bridgeStatus === 'connected' || bridgeStatus === 'connecting' ? (
                <>
                  <Unplug className="w-3.5 h-3.5" aria-hidden="true" />
                  Trennen
                </>
              ) : (
                <>
                  <Plug className="w-3.5 h-3.5" aria-hidden="true" />
                  Lokal verbinden
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowScript((v) => !v)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/15 transition-colors"
            >
              {showScript ? 'Skript ausblenden' : 'Python-Bridge anzeigen'}
            </button>
          </div>
        </div>

        {bridgeMessage && (
          <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 rounded-xl px-3 py-2">
            {bridgeMessage}
          </p>
        )}

        {showScript && (
          <div className="rounded-xl bg-slate-950 text-slate-100 border border-white/10 overflow-hidden">
            <div className="flex items-center justify-between px-3 py-2 bg-slate-900 border-b border-white/10 text-[11px] font-mono">
              <span>homeai_desktop_bridge.py (mit Bestätigung pro Aktion)</span>
              <button
                type="button"
                onClick={() => void copyText(COMPANION_SCRIPT, 'script')}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/15 text-slate-200"
              >
                {copiedScript ? (
                  <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="w-3 h-3" aria-hidden="true" />
                )}
                {copiedScript ? 'Kopiert' : 'Kopieren'}
              </button>
            </div>
            <pre className="p-3.5 text-[11px] font-mono overflow-x-auto leading-relaxed text-slate-200">
              {COMPANION_SCRIPT}
            </pre>
          </div>
        )}
      </section>

      {/* Windows (.exe) & Android (PWA / APK) Clients */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-2xl bg-white/80 dark:bg-slate-900/65 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 p-5 space-y-3.5">
          <div className="flex items-start gap-3">
            <Monitor className="w-5 h-5 text-sky-500 mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Windows Client &amp; Live-Wallpaper (HOMEAI-Client.exe)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Bettet HOMEAI wie Wallpaper Engine direkt hinter deine Windows-Desktop-Symbole ein (Win10/11 WorkerW), inkl. Monitor-Wahl, Deckkraft, Autostart &amp; lokaler Maus-Bridge.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href="/api/clients/windows/homeai_windows_client.py"
              download="homeai_windows_client.py"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-600 text-white hover:bg-sky-500 transition-colors"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Windows Client (.py)
            </a>
            <a
              href="/api/clients/windows/build_exe.bat"
              download="build_exe.bat"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/15 transition-colors"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              .exe Builder (.bat)
            </a>
            <a
              href="/api/clients/windows/requirements.txt"
              download="requirements.txt"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/15 transition-colors"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              requirements.txt
            </a>
            {onOpenWallpaperPreview && (
              <button
                type="button"
                onClick={() => onOpenWallpaperPreview('jarvis')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-500 transition-colors"
              >
                <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
                Wallpaper-Vorschau
              </button>
            )}
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            <strong>Fertige .exe erstellen:</strong> Alle 3 Dateien in einen Ordner legen und <code className="font-mono">build_exe.bat</code> doppelklicken (baut <code className="font-mono">dist\HOMEAI-Client.exe</code>) – oder auf GitHub unter <strong>Actions &gt; Build Windows (.exe) &amp; Android (.apk) Clients</strong> fertig herunterladen.
          </p>
        </section>

        <section className="rounded-2xl bg-white/80 dark:bg-slate-900/65 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 p-5 space-y-3.5">
          <div className="flex items-start gap-3">
            <Smartphone className="w-5 h-5 text-emerald-500 mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Android App (PWA + APK)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                HOMEAI ist jetzt eine vollwertige installierbare Android-App (Vollbild, eigenes Icon, Offline-Shell) plus APK-Projekt für GitHub Actions.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isInstalled ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                Bereits als App installiert
              </span>
            ) : isInstallable ? (
              <button
                type="button"
                onClick={() => void install()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-500 transition-colors"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Jetzt als App installieren
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200">
                {isIOS
                  ? 'Safari > Teilen > Zum Home-Bildschirm'
                  : 'Auf Android in Chrome: Menü (⋮) > App installieren'}
              </span>
            )}
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            <strong>Native .apk gewünscht?</strong> Im Repo unter <code className="font-mono">clients/android</code> liegt das Kotlin-WebView-Projekt – der GitHub-Actions-Workflow baut automatisch die installierbare <code className="font-mono">HOMEAI-Android.apk</code>.
          </p>
        </section>
      </div>
    </div>
  );
}
