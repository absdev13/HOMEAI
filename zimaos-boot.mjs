import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const PORT = Number(process.env.PORT) || 3000;
const CWD = process.cwd();
const DIST_INDEX = path.join(CWD, 'dist', 'index.html');
const SERVER_BUNDLE = path.join(CWD, 'dist-server', 'server.mjs');
const ESBUILD_BIN = path.join(CWD, 'node_modules', '.bin', 'esbuild');
const VITE_BIN = path.join(CWD, 'node_modules', '.bin', 'vite');

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function needsInstall() {
  return !fs.existsSync(VITE_BIN) || !fs.existsSync(ESBUILD_BIN);
}

function needsBuild() {
  return !fs.existsSync(DIST_INDEX) || !fs.existsSync(SERVER_BUNDLE);
}

function runStep(command, args, onLog) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: CWD,
      env: {
        ...process.env,
        NODE_ENV: 'development',
        NPM_CONFIG_CACHE: process.env.NPM_CONFIG_CACHE || path.join(CWD, '.npm-cache'),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const handleChunk = (chunk) => {
      const text = chunk.toString('utf8');
      process.stdout.write(text);
      onLog(text);
    };

    child.stdout.on('data', handleChunk);
    child.stderr.on('data', handleChunk);

    child.on('error', (err) => reject(err));
    child.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${command} ${args.join(' ')} beendet mit Code ${code}`));
      }
    });
  });
}

function startAppServer() {
  const child = spawn(process.execPath, [SERVER_BUNDLE], {
    cwd: CWD,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(PORT),
    },
    stdio: 'inherit',
  });

  const forwardSignal = (signal) => {
    if (!child.killed) {
      child.kill(signal);
    }
  };

  process.on('SIGTERM', () => forwardSignal('SIGTERM'));
  process.on('SIGINT', () => forwardSignal('SIGINT'));

  child.on('exit', (code) => {
    process.exit(code ?? 0);
  });
}

function startStatusServer(getState) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const { phase, error, logs } = getState();
      if (req.url === '/api/ha/status') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(
          JSON.stringify({
            mode: 'booting',
            phase,
            error: error || null,
          })
        );
        return;
      }

      const refreshMeta = error ? '' : '<meta http-equiv="refresh" content="3">';
      const html = `<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  ${refreshMeta}
  <title>HOMEAI — ZimaOS Einrichtung</title>
  <style>
    body{margin:0;padding:32px;font-family:system-ui,-apple-system,sans-serif;background:#0b1120;color:#e2e8f0;line-height:1.5}
    .card{max-width:780px;margin:0 auto;background:#111827;border:1px solid rgba(255,255,255,.1);border-radius:16px;padding:24px}
    h1{margin:0 0 8px;font-size:20px;color:#fff}
    p{margin:0 0 16px;color:#94a3b8;font-size:14px}
    .err{color:#fda4af;background:rgba(244,63,94,.12);border:1px solid rgba(244,63,94,.3);padding:12px 14px;border-radius:10px;margin-bottom:16px;font-size:13px}
    pre{margin:0;padding:14px;background:#020617;border-radius:10px;border:1px solid rgba(255,255,255,.08);overflow:auto;max-height:380px;font-size:12px;color:#cbd5e1;white-space:pre-wrap;word-break:break-word}
  </style>
</head>
<body>
  <div class="card">
    <h1>HOMEAI auf ZimaOS</h1>
    <p>${escapeHtml(phase)}</p>
    ${error ? `<div class="err"><strong>Fehler:</strong> ${escapeHtml(error)}</div>` : ''}
    <pre>${escapeHtml(logs.slice(-40).join('\n') || 'Initialisiere Container...')}</pre>
  </div>
</body>
</html>`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
    });

    server.listen(PORT, '0.0.0.0', () => resolve(server));
  });
}

async function main() {
  if (!needsBuild()) {
    startAppServer();
    return;
  }

  const state = {
    phase: 'Starte erstmalige Einrichtung auf ZimaOS (Seite lädt automatisch neu)...',
    error: '',
    logs: [],
  };

  const appendLog = (chunk) => {
    const lines = chunk
      .split(/\r?\n/)
      .map((l) => l.trimEnd())
      .filter(Boolean);
    state.logs.push(...lines);
    if (state.logs.length > 120) {
      state.logs = state.logs.slice(-120);
    }
  };

  const statusServer = await startStatusServer(() => state);

  try {
    if (needsInstall()) {
      state.phase = 'Schritt 1/2: Installiere Node-Pakete (dauert beim ersten Start ca. 30–60 Sekunden)...';
      await runStep('npm', ['install', '--include=dev', '--no-audit', '--no-fund', '--legacy-peer-deps'], appendLog);
    }

    if (needsBuild()) {
      state.phase = 'Schritt 2/2: Erstelle Produktions-Build (Frontend + Server)...';
      await runStep('npm', ['run', 'build'], appendLog);
    }

    state.phase = 'Build fertig – starte HOMEAI...';
    await new Promise((resolve) => statusServer.close(() => resolve()));
    startAppServer();
  } catch (err) {
    state.phase = 'Einrichtung fehlgeschlagen. Prüfe das Protokoll unten und starte den Container danach neu.';
    state.error = err instanceof Error ? err.message : String(err);
    console.error('[zimaos-boot] Fehler:', state.error);
  }
}

main();
