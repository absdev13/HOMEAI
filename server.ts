import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  parseConfiguredHaUrl,
  validateHaServiceCall,
} from './src/utils/haProxyValidation';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  const getHaConfig = () => {
    const baseUrl = parseConfiguredHaUrl(process.env.HA_URL);
    const token = process.env.HA_TOKEN?.trim() || '';
    const isPlaceholder =
      !token ||
      token === 'YOUR_HOME_ASSISTANT_LONG_LIVED_TOKEN' ||
      token === 'DEIN_LANGLEBIGES_HA_TOKEN';
    return {
      configured: Boolean(baseUrl && !isPlaceholder),
      baseUrl,
      token,
    };
  };

  // Health & Home Assistant connection status (never exposes credentials)
  app.get('/api/ha/status', async (_req, res) => {
    const { configured, baseUrl, token } = getHaConfig();
    if (!configured || !baseUrl) {
      res.json({
        mode: 'demo',
        configured: false,
        connected: false,
        hostLabel: 'Lokal (Demo-Modus)',
        runtime: 'ZimaOS Docker Ready',
      });
      return;
    }

    try {
      const response = await fetch(new URL('/api/', baseUrl), {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(4000),
      });

      res.json({
        mode: response.ok ? 'live' : 'demo',
        configured: true,
        connected: response.ok,
        hostLabel: baseUrl.host,
        runtime: 'ZimaOS Docker',
      });
    } catch {
      res.json({
        mode: 'demo',
        configured: true,
        connected: false,
        hostLabel: baseUrl.host,
        runtime: 'ZimaOS Docker',
      });
    }
  });

  // Read live states from configured Home Assistant instance
  app.get('/api/ha/states', async (_req, res) => {
    const { configured, baseUrl, token } = getHaConfig();
    if (!configured || !baseUrl) {
      res.status(503).json({
        error: 'Home Assistant backend is not configured via HA_URL and HA_TOKEN.',
      });
      return;
    }

    try {
      const response = await fetch(new URL('/api/states', baseUrl), {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(5000),
      });

      if (!response.ok) {
        res.status(502).json({ error: 'Upstream Home Assistant returned an error.' });
        return;
      }

      const states = await response.json();
      res.json({ states });
    } catch {
      res.status(502).json({ error: 'Could not reach Home Assistant instance.' });
    }
  });

  // Allowlisted service dispatch proxy to configured Home Assistant instance
  app.post('/api/ha/services/:domain/:service', async (req, res) => {
    const { domain, service } = req.params;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validation = validateHaServiceCall({
      domain,
      service,
      entityId: body.entity_id,
    });

    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const { configured, baseUrl, token } = getHaConfig();
    if (!configured || !baseUrl) {
      res.status(503).json({
        error: 'Home Assistant backend is running in local demo mode.',
      });
      return;
    }

    const payload: Record<string, unknown> = {};
    if (typeof body.entity_id === 'string') payload.entity_id = body.entity_id;
    if (typeof body.brightness_pct === 'number' && Number.isFinite(body.brightness_pct)) {
      payload.brightness_pct = Math.max(0, Math.min(100, Math.round(body.brightness_pct)));
    }
    if (typeof body.temperature === 'number' && Number.isFinite(body.temperature)) {
      payload.temperature = Math.max(10, Math.min(35, body.temperature));
    }
    if (typeof body.position === 'number' && Number.isFinite(body.position)) {
      payload.position = Math.max(0, Math.min(100, Math.round(body.position)));
    }
    if (
      typeof body.hvac_mode === 'string' &&
      ['heat', 'cool', 'auto', 'off'].includes(body.hvac_mode)
    ) {
      payload.hvac_mode = body.hvac_mode;
    }

    try {
      const targetUrl = new URL(`/api/services/${domain}/${service}`, baseUrl);
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(5000),
      });

      if (!response.ok) {
        res.status(502).json({ error: 'Home Assistant rejected the service call.' });
        return;
      }

      const data = await response.json();
      res.json({ ok: true, data });
    } catch {
      res.status(502).json({ error: 'Failed to contact Home Assistant service.' });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Home Assistant ZimaOS App listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
