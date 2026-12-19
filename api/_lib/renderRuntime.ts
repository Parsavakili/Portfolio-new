import type { NextFunction, Request, RequestHandler, Response } from 'express';

/**
 * Parses a comma-separated `ALLOWED_ORIGINS` env variable into a normalized
 * exact-origin allowlist (`https://example.com`, `http://localhost:3000`, etc.).
 *
 * Security: wildcard `*` entries are intentionally rejected because AI/admin
 * endpoints accept `Authorization: Bearer` headers and credentials.
 */
export function parseAllowedOrigins(raw?: string | null): Set<string> {
  const allowed = new Set<string>();
  if (!raw || typeof raw !== 'string') return allowed;

  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed || trimmed === '*') continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        continue;
      }
      allowed.add(parsed.origin.toLowerCase());
    } catch {
      // Ignore malformed origin entry
    }
  }

  return allowed;
}

/**
 * Normalizes an incoming HTTP `Origin` header into a canonical lowercase origin
 * (`scheme://host[:port]`) or returns `null` if invalid.
 */
export function normalizeOriginHeader(originHeader?: string | string[] | null): string | null {
  const raw = Array.isArray(originHeader) ? originHeader[0] : originHeader;
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'null') return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

export const DEFAULT_ALLOWED_ORIGINS =
  'https://parsavakili.ir,https://www.parsavakili.ir';

const DEFAULT_ALLOWED_METHODS = 'GET, POST, PUT, PATCH, DELETE, OPTIONS';
const DEFAULT_ALLOWED_HEADERS =
  'Authorization, Content-Type, Accept, Cache-Control, X-Guest-Fingerprint, X-OrcaRouter-Key, X-Requested-With, X-Chat-Job-Id, X-Chat-Resume-Token';
const DEFAULT_EXPOSED_HEADERS =
  'Content-Type, Cache-Control, X-Accel-Buffering, X-Fallback-Hint, Retry-After, X-RateLimit-Remaining, X-Public-Cache, X-Chat-Job-Id, X-Chat-Resume-Token';

/**
 * Creates a strict CORS middleware backed by `ALLOWED_ORIGINS`.
 * - Echoes exact matched origins only (never `*`) with `Vary: Origin`
 * - Supports credentials, `Authorization`, `Content-Type`, SSE `text/event-stream`
 * - Handles `OPTIONS` preflight cleanly (204 for allowed origins, 403 for disallowed)
 */
export function createRenderCorsMiddleware(rawAllowedOrigins?: string | null): RequestHandler {
  const allowedOrigins = parseAllowedOrigins(rawAllowedOrigins);

  return (req: Request, res: Response, next: NextFunction): void => {
    const rawOrigin = req.headers.origin;
    const normalizedOrigin = normalizeOriginHeader(rawOrigin);

    if (rawOrigin) {
      res.setHeader('Vary', 'Origin');
    }

    const isAllowed = Boolean(normalizedOrigin && allowedOrigins.has(normalizedOrigin));

    if (isAllowed && normalizedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', normalizedOrigin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', DEFAULT_ALLOWED_METHODS);
      res.setHeader('Access-Control-Allow-Headers', DEFAULT_ALLOWED_HEADERS);
      res.setHeader('Access-Control-Expose-Headers', DEFAULT_EXPOSED_HEADERS);
      res.setHeader('Access-Control-Max-Age', '86400');
    }

    if (req.method === 'OPTIONS') {
      if (!rawOrigin || isAllowed) {
        if (!rawOrigin) {
          res.setHeader('Access-Control-Allow-Methods', DEFAULT_ALLOWED_METHODS);
          res.setHeader('Access-Control-Allow-Headers', DEFAULT_ALLOWED_HEADERS);
          res.setHeader('Access-Control-Expose-Headers', DEFAULT_EXPOSED_HEADERS);
        }
        res.status(204).end();
        return;
      }
      res.status(403).json({
        ok: false,
        error: 'Origin not allowed by CORS policy.',
      });
      return;
    }

    next();
  };
}

/**
 * Disables Node.js built-in `undici` global dispatcher `headersTimeout` and
 * `bodyTimeout` so long-running upstream AI streams (>5 min reasoning on
 * NVIDIA NIM, OrcaRouter, or Gemini) never abort with `UND_ERR_HEADERS_TIMEOUT`
 * or `UND_ERR_BODY_TIMEOUT`.
 */
export function configureZeroTimeoutUndici(
  targetGlobal: Record<PropertyKey, unknown> = globalThis as Record<PropertyKey, unknown>
): {
  dispatcherFound: boolean;
  agentsPatched: number;
} {
  const dispatcherSym = Symbol.for('undici.globalDispatcher.1');
  const dispatcher = targetGlobal[dispatcherSym];
  if (!dispatcher || typeof dispatcher !== 'object') {
    return { dispatcherFound: false, agentsPatched: 0 };
  }

  const seen = new Set<object>();
  const patchObject = (obj: object): number => {
    if (seen.has(obj)) return 0;
    seen.add(obj);
    let patched = 0;

    for (const sym of Object.getOwnPropertySymbols(obj)) {
      const desc = sym.description || '';
      const val = (obj as Record<symbol, unknown>)[sym];
      if (!val || typeof val !== 'object') continue;

      if (desc === 'options') {
        const opts = val as Record<string, unknown>;
        opts.headersTimeout = 0;
        opts.bodyTimeout = 0;
        patched += 1;
      } else if (desc.includes('agent') || desc === 'client') {
        patched += patchObject(val);
      }
    }

    return patched;
  };

  const agentsPatched = patchObject(dispatcher);
  return { dispatcherFound: true, agentsPatched };
}
