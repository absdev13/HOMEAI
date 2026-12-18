export const ALLOWED_HA_DOMAINS = new Set([
  'light',
  'climate',
  'cover',
  'lock',
  'switch',
  'scene',
  'automation',
]);

const IDENTIFIER_RE = /^[a-z0-9_]{1,40}$/;
const ENTITY_ID_RE = /^[a-z0-9_]{1,40}\.[a-z0-9_]{1,80}$/;

export function parseConfiguredHaUrl(rawUrl: string | undefined): URL | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function validateHaServiceCall(params: {
  domain: string;
  service: string;
  entityId?: unknown;
}): { ok: true } | { ok: false; error: string } {
  if (!ALLOWED_HA_DOMAINS.has(params.domain)) {
    return { ok: false, error: 'Unsupported Home Assistant domain.' };
  }
  if (!IDENTIFIER_RE.test(params.service)) {
    return { ok: false, error: 'Invalid Home Assistant service name.' };
  }
  if (
    params.entityId !== undefined &&
    (typeof params.entityId !== 'string' || !ENTITY_ID_RE.test(params.entityId))
  ) {
    return { ok: false, error: 'Invalid Home Assistant entity_id format.' };
  }
  return { ok: true };
}
