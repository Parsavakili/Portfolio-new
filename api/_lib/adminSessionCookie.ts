import crypto from 'node:crypto';
import type { Request, Response } from 'express';

export const ADMIN_SESSION_COOKIE_NAME = 'pv_admin_session';
export const DEFAULT_ADMIN_SESSION_TTL_SEC = 30 * 24 * 60 * 60; // 2592000s (30 days)
export const SHORT_ADMIN_SESSION_TTL_SEC = 12 * 60 * 60; // 43200s (12 hours)
const MIN_ADMIN_SESSION_TTL_SEC = 60;
const MAX_ADMIN_SESSION_TTL_SEC = 365 * 24 * 60 * 60;

export interface AdminSessionTokenPayload {
  sub?: string;
  method?: string;
  tv?: number;
  iat?: number;
  exp?: number;
  rm?: boolean;
  [key: string]: unknown;
}

const ADMIN_COOKIE_HOOK_SYMBOL = Symbol.for('pv.adminSessionCookie.applied');

export function resolveAdminSessionTtlSeconds(
  env: Record<string, string | undefined> = process.env
): number {
  const raw = (env.ADMIN_SESSION_TTL_SEC || '').trim();
  if (!raw) return DEFAULT_ADMIN_SESSION_TTL_SEC;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < MIN_ADMIN_SESSION_TTL_SEC) {
    return DEFAULT_ADMIN_SESSION_TTL_SEC;
  }
  return Math.min(MAX_ADMIN_SESSION_TTL_SEC, parsed);
}

export function parseCookieHeader(
  rawCookie?: string | string[] | null
): Record<string, string> {
  const result: Record<string, string> = {};
  const joined = Array.isArray(rawCookie) ? rawCookie.join('; ') : rawCookie;
  if (!joined || typeof joined !== 'string') return result;

  for (const part of joined.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function extractAdminSessionCookie(req: {
  headers?: Record<string, string | string[] | undefined>;
}): string | null {
  const cookies = parseCookieHeader(req.headers?.cookie);
  const raw = (cookies[ADMIN_SESSION_COOKIE_NAME] || '').trim();
  return raw || null;
}

export function isSecureCookieRequest(
  req: {
    secure?: boolean;
    headers?: Record<string, string | string[] | undefined>;
  },
  env: Record<string, string | undefined> = process.env
): boolean {
  if (env.VERCEL || env.NODE_ENV === 'production') {
    return true;
  }
  if (req.secure) return true;
  const xfProto = req.headers?.['x-forwarded-proto'];
  const proto = Array.isArray(xfProto) ? xfProto[0] : xfProto;
  if (
    typeof proto === 'string' &&
    proto.split(',')[0].trim().toLowerCase() === 'https'
  ) {
    return true;
  }
  return false;
}

export function buildAdminSessionSetCookieHeader(
  token: string,
  opts: {
    persistent: boolean;
    ttlSec?: number;
    secure: boolean;
    nowMs?: number;
  }
): string {
  const ttlSec = Math.max(
    MIN_ADMIN_SESSION_TTL_SEC,
    Math.floor(opts.ttlSec ?? DEFAULT_ADMIN_SESSION_TTL_SEC)
  );
  const parts = [
    `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
  ];
  if (opts.secure) {
    parts.push('Secure');
  }
  if (opts.persistent) {
    const expiresAt = new Date((opts.nowMs ?? Date.now()) + ttlSec * 1000).toUTCString();
    parts.push(`Max-Age=${ttlSec}`);
    parts.push(`Expires=${expiresAt}`);
  }
  return parts.join('; ');
}

export function buildAdminSessionClearCookieHeader(opts: {
  secure: boolean;
}): string {
  const parts = [
    `${ADMIN_SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
  ];
  if (opts.secure) {
    parts.push('Secure');
  }
  parts.push('Max-Age=0');
  parts.push('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  return parts.join('; ');
}

export function parseSignedAdminToken(token: string): {
  payloadB64: string;
  signature: string;
  payload: AdminSessionTokenPayload;
} | null {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx !== token.lastIndexOf('.')) return null;
  const payloadB64 = token.slice(0, dotIdx);
  const signature = token.slice(dotIdx + 1);
  if (!payloadB64 || !signature) return null;
  try {
    const decoded = Buffer.from(payloadB64, 'base64url').toString('utf8');
    const parsed = JSON.parse(decoded) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return {
      payloadB64,
      signature,
      payload: parsed as AdminSessionTokenPayload,
    };
  } catch {
    return null;
  }
}

export function verifyAdminTokenWithSecret(
  token: string,
  secret: string
): AdminSessionTokenPayload | null {
  if (!secret) return null;
  const parsed = parseSignedAdminToken(token);
  if (!parsed) return null;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(parsed.payloadB64)
    .digest('base64url');
  const a = Buffer.from(parsed.signature, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  return parsed.payload;
}

export function signAdminTokenWithSecret(
  payload: AdminSessionTokenPayload,
  secret: string
): string {
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

export function reissueAdminTokenWithTtl(
  token: string,
  opts: {
    ttlSec: number;
    rememberMe: boolean;
    secret?: string;
    nowSec?: number;
  }
): string {
  const secret = (opts.secret ?? process.env.SESSION_SECRET ?? '').trim();
  if (!secret) return token;
  const verified = verifyAdminTokenWithSecret(token, secret);
  if (!verified) return token;
  const nowSec = Math.floor(opts.nowSec ?? Date.now() / 1000);
  const ttlSec = Math.max(MIN_ADMIN_SESSION_TTL_SEC, Math.floor(opts.ttlSec));
  return signAdminTokenWithSecret(
    {
      ...verified,
      iat: nowSec,
      exp: nowSec + ttlSec,
      rm: opts.rememberMe,
    },
    secret
  );
}

export function shouldSlideRefreshAdminToken(
  payload: AdminSessionTokenPayload | null | undefined,
  ttlSec: number,
  nowSec: number = Math.floor(Date.now() / 1000)
): boolean {
  if (!payload || payload.rm === false) return false;
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    return false;
  }
  const remainingSec = payload.exp - nowSec;
  if (remainingSec <= 0) return false;
  return remainingSec < ttlSec / 2;
}

function appendSetCookieHeader(res: Response, cookieValue: string): void {
  if (typeof res.getHeader === 'function' && typeof res.setHeader === 'function') {
    const existing = res.getHeader('Set-Cookie');
    if (!existing) {
      res.setHeader('Set-Cookie', cookieValue);
    } else if (Array.isArray(existing)) {
      res.setHeader('Set-Cookie', [...existing.map(String), cookieValue]);
    } else {
      res.setHeader('Set-Cookie', [String(existing), cookieValue]);
    }
  }
}

export function isCookieMutationOriginAllowed(req: Request): boolean {
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }
  const headers = req.headers || {};
  const rawOrigin = Array.isArray(headers.origin) ? headers.origin[0] : headers.origin;
  const rawReferer = Array.isArray(headers.referer) ? headers.referer[0] : headers.referer;
  const candidate = rawOrigin || rawReferer;
  if (!candidate) {
    const rawFetchSite = Array.isArray(headers['sec-fetch-site'])
      ? headers['sec-fetch-site'][0]
      : headers['sec-fetch-site'];
    return typeof rawFetchSite === 'string' && rawFetchSite.trim().toLowerCase() === 'same-origin';
  }

  let candidateHost = '';
  let candidateOrigin = '';
  try {
    const parsed = new URL(candidate);
    candidateHost = parsed.host.toLowerCase();
    candidateOrigin = parsed.origin.toLowerCase();
  } catch {
    return false;
  }

  const rawXfHost = Array.isArray(headers['x-forwarded-host'])
    ? headers['x-forwarded-host'][0]
    : headers['x-forwarded-host'];
  const rawHost = Array.isArray(headers.host) ? headers.host[0] : headers.host;
  const expectedHost = (rawXfHost || rawHost || '').split(',')[0].trim().toLowerCase();
  if (expectedHost && candidateHost === expectedHost) {
    return true;
  }

  const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((entry) => {
      try {
        return new URL(entry.trim()).origin.toLowerCase();
      } catch {
        return '';
      }
    })
    .filter(Boolean);
  if (allowedOrigins.includes(candidateOrigin)) {
    return true;
  }

  return false;
}

const AUTH_LOGIN_ROUTES = new Set([
  '/api/auth/login',
  '/api/auth/setup',
  '/api/auth/google',
  '/api/auth/credentials',
]);

function normalizeReqPath(req: Request): string {
  const raw = req.path || req.originalUrl || '';
  return raw.split('?')[0].replace(/\/+$/, '') || '/';
}

/**
 * Transparently hydrates cookie-based persistent admin sessions into Bearer auth
 * for all backend routes, issues 30-day signed HttpOnly cookies on auth sign-in,
 * performs sliding refresh when <50% TTL remains, and clears the cookie on logout.
 */
export function applyAdminSessionCookieMiddleware(req: Request, res: Response): boolean {
  if (!req || !res) return false;
  const flaggedRes = res as unknown as Record<symbol, boolean>;
  if (flaggedRes[ADMIN_COOKIE_HOOK_SYMBOL]) return false;
  flaggedRes[ADMIN_COOKIE_HOOK_SYMBOL] = true;

  const headers = req.headers;
  const cookieToken = headers ? extractAdminSessionCookie(req) : null;
  const existingAuth = headers
    ? Array.isArray(headers.authorization)
      ? headers.authorization[0]
      : headers.authorization
    : undefined;
  const hasExplicitBearer = Boolean(
    typeof existingAuth === 'string' && existingAuth.trim().toLowerCase().startsWith('bearer ')
  );

  const method = (req.method || 'GET').toUpperCase();
  const isMutation = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';

  // Enforce CSRF same-origin verification on cookie-authenticated mutations (no explicit Bearer)
  if (!hasExplicitBearer && cookieToken && headers) {
    if (isMutation && !isCookieMutationOriginAllowed(req)) {
      if (typeof res.setHeader === 'function') {
        res.setHeader('Cache-Control', 'no-store');
      }
      if (typeof res.status === 'function' && typeof res.json === 'function') {
        res.status(403).json({
          ok: false,
          error: 'Cross-origin or unverified cookie mutation blocked by CSRF guard.',
          code: 'CSRF_ORIGIN_REQUIRED',
        });
      }
      return true;
    }
    headers.authorization = `Bearer ${cookieToken}`;
  }

  if (typeof res.json !== 'function') return false;

  const path = normalizeReqPath(req);
  const isAuthPath = path.startsWith('/api/auth/');
  if (!isAuthPath) return false;

  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    try {
      if (typeof res.setHeader === 'function') {
        res.setHeader('Cache-Control', 'no-store');
      }

      const secure = isSecureCookieRequest(req);
      const ttlSec = resolveAdminSessionTtlSeconds();
      const rec =
        body && typeof body === 'object' && !Array.isArray(body)
          ? (body as Record<string, unknown>)
          : null;

      if (path === '/api/auth/logout') {
        if (hasExplicitBearer || isCookieMutationOriginAllowed(req)) {
          appendSetCookieHeader(res, buildAdminSessionClearCookieHeader({ secure }));
        }
        return originalJson(body);
      }

      if (AUTH_LOGIN_ROUTES.has(path) && res.statusCode < 400 && rec && typeof rec.token === 'string' && rec.token) {
        const reqBody =
          req.body && typeof req.body === 'object' && !Array.isArray(req.body)
            ? (req.body as Record<string, unknown>)
            : null;
        const rememberMe = reqBody && 'rememberMe' in reqBody ? reqBody.rememberMe !== false : true;
        const effectiveTtlSec = rememberMe ? ttlSec : SHORT_ADMIN_SESSION_TTL_SEC;
        const signedToken = reissueAdminTokenWithTtl(rec.token, {
          ttlSec: effectiveTtlSec,
          rememberMe,
        });
        rec.token = signedToken;
        appendSetCookieHeader(
          res,
          buildAdminSessionSetCookieHeader(signedToken, {
            persistent: rememberMe,
            ttlSec: effectiveTtlSec,
            secure,
          })
        );
        return originalJson(rec);
      }

      if (path === '/api/auth/status' && res.statusCode === 200 && rec) {
        if (rec.authenticated === true) {
          const bearerFromHeader =
            typeof existingAuth === 'string' && existingAuth.trim().toLowerCase().startsWith('bearer ')
              ? existingAuth.trim().slice(7).trim()
              : null;
          let activeToken = cookieToken || bearerFromHeader || null;
          const secret = (process.env.SESSION_SECRET || '').trim();

          if (activeToken && secret) {
            const verified = verifyAdminTokenWithSecret(activeToken, secret);
            if (verified && shouldSlideRefreshAdminToken(verified, ttlSec)) {
              activeToken = reissueAdminTokenWithTtl(activeToken, {
                ttlSec,
                rememberMe: true,
                secret,
              });
              appendSetCookieHeader(
                res,
                buildAdminSessionSetCookieHeader(activeToken, {
                  persistent: true,
                  ttlSec,
                  secure,
                })
              );
            }
          }

          if (activeToken) {
            rec.token = activeToken;
          }
          return originalJson(rec);
        }

        // Clear stale or revoked cookie when status reports unauthenticated
        if (cookieToken) {
          appendSetCookieHeader(res, buildAdminSessionClearCookieHeader({ secure }));
        }
      }
    } catch {
      // Never break auth JSON responses if cookie decoration encounters unexpected input
    }
    return originalJson(body);
  }) as typeof res.json;
  return false;
}
