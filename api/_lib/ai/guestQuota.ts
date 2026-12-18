import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import { resolveTrustedClientIp } from '../securityHelpers';
import { setBoundedMap } from '../boundedMap';
import { enforceBoundedMap, registerMemoryPruner } from '../resourceGuard';

export const GUEST_AI_QUESTION_LIMIT = 1;
const GUEST_AI_QUOTA_WINDOW_MS = 24 * 60 * 60 * 1000;
const GUEST_AI_QUOTA_MAX_ENTRIES = 2000;
const PERSISTENT_GUEST_QUOTA_FILE = path.resolve(process.cwd(), 'data', 'guest_ai_usage.json');

interface GuestAiQuotaEntry {
  count: number;
  inFlight: number;
  firstUsedAt: number;
}

const guestAiQuotaBuckets = new Map<string, GuestAiQuotaEntry>();

function loadPersistentGuestQuota(): void {
  try {
    if (fs.existsSync(PERSISTENT_GUEST_QUOTA_FILE)) {
      const raw = fs.readFileSync(PERSISTENT_GUEST_QUOTA_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item.key === 'string' && typeof item.firstUsedAt === 'number') {
            setBoundedMap(
              guestAiQuotaBuckets,
              item.key,
              {
                count: typeof item.count === 'number' ? item.count : 1,
                inFlight: 0,
                firstUsedAt: item.firstUsedAt,
              },
              {
                maxEntries: GUEST_AI_QUOTA_MAX_ENTRIES,
                isExpired: (entry) => entry.inFlight <= 0 && Date.now() - entry.firstUsedAt >= GUEST_AI_QUOTA_WINDOW_MS,
              }
            );
          }
        }
      }
    }
  } catch {
    // Ignore persistent read errors
  }
}

function savePersistentGuestQuota(): void {
  try {
    const dir = path.dirname(PERSISTENT_GUEST_QUOTA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const toSave: Array<{ key: string; count: number; firstUsedAt: number }> = [];
    for (const [key, entry] of guestAiQuotaBuckets.entries()) {
      if (entry.count > 0) {
        toSave.push({ key, count: entry.count, firstUsedAt: entry.firstUsedAt });
      }
    }
    fs.writeFileSync(PERSISTENT_GUEST_QUOTA_FILE, JSON.stringify(toSave), 'utf-8');
  } catch {
    // Ignore persistent write errors
  }
}

// Bootstrap cached entries on startup
loadPersistentGuestQuota();

function pruneGuestQuotaBuckets(nowMs: number): number {
  return enforceBoundedMap(
    guestAiQuotaBuckets,
    GUEST_AI_QUOTA_MAX_ENTRIES,
    (entry) => entry.inFlight <= 0 && nowMs - entry.firstUsedAt >= GUEST_AI_QUOTA_WINDOW_MS
  );
}

registerMemoryPruner('guestAiQuotaBuckets', () => pruneGuestQuotaBuckets(Date.now()));

function getActiveGuestEntry(key: string, nowMs = Date.now()): GuestAiQuotaEntry | null {
  const entry = guestAiQuotaBuckets.get(key);
  if (!entry) return null;
  if (entry.inFlight <= 0 && nowMs - entry.firstUsedAt >= GUEST_AI_QUOTA_WINDOW_MS) {
    guestAiQuotaBuckets.delete(key);
    return null;
  }
  return entry;
}

export function extractGuestClientIdentifiers(
  clientIpOrReq:
    | string
    | {
        ip?: string | null;
        socket?: { remoteAddress?: string | null } | null;
        headers?: Record<string, string | string[] | undefined>;
        query?: Record<string, unknown>;
      },
  explicitFingerprint?: string
): {
  clientIp: string;
  fingerprint: string;
  cookieUsed: boolean;
  keys: string[];
} {
  if (typeof clientIpOrReq === 'string') {
    const cleanIp = clientIpOrReq.trim();
    const fp = (explicitFingerprint || '').trim().slice(0, 128);
    const keys: string[] = [];
    if (cleanIp) {
      keys.push(cleanIp);
      keys.push(`ip:${cleanIp}`);
    }
    if (fp) {
      keys.push(`fp:${fp}`);
    }
    return { clientIp: cleanIp, fingerprint: fp, cookieUsed: false, keys };
  }

  const clientIp = resolveTrustedClientIp(clientIpOrReq);
  const headers = clientIpOrReq.headers ?? {};

  const rawFpHeader = headers['x-guest-fingerprint'];
  const fpHeader = Array.isArray(rawFpHeader) ? rawFpHeader[0] : rawFpHeader;
  const rawQueryFp = typeof clientIpOrReq.query?.fp === 'string' ? clientIpOrReq.query.fp : '';
  const rawFp = (explicitFingerprint || fpHeader || rawQueryFp || '').trim();
  const fingerprint = rawFp.slice(0, 128);

  const cookieHeader = String(headers['cookie'] || '');
  const cookieUsed = cookieHeader.includes('pv_guest_ai_used=1');
  const devIdMatch = cookieHeader.match(/pv_guest_device_id=([^;]+)/);
  const cookieDeviceId = devIdMatch ? devIdMatch[1].trim().slice(0, 128) : '';

  const keys: string[] = [];
  if (clientIp && clientIp !== 'unknown') {
    keys.push(clientIp);
    keys.push(`ip:${clientIp}`);
  }
  if (fingerprint) {
    keys.push(`fp:${fingerprint}`);
  }
  if (cookieDeviceId) {
    keys.push(`dev:${cookieDeviceId}`);
  }

  return { clientIp, fingerprint, cookieUsed, keys };
}

export function getGuestQuestionQuotaStatus(
  clientIpOrReq:
    | string
    | {
        ip?: string | null;
        socket?: { remoteAddress?: string | null } | null;
        headers?: Record<string, string | string[] | undefined>;
        query?: Record<string, unknown>;
      },
  isAuthenticated: boolean,
  nowMs = Date.now(),
  explicitFingerprint?: string
): {
  isAuthenticated: boolean;
  unlimited: boolean;
  guestLimit: number;
  guestUsed: number;
  guestRemaining: number | null;
} {
  if (isAuthenticated) {
    return {
      isAuthenticated: true,
      unlimited: true,
      guestLimit: GUEST_AI_QUESTION_LIMIT,
      guestUsed: 0,
      guestRemaining: null,
    };
  }

  const { keys, cookieUsed } = extractGuestClientIdentifiers(clientIpOrReq, explicitFingerprint);

  if (cookieUsed) {
    return {
      isAuthenticated: false,
      unlimited: false,
      guestLimit: GUEST_AI_QUESTION_LIMIT,
      guestUsed: 1,
      guestRemaining: 0,
    };
  }

  let maxUsed = 0;
  for (const k of keys) {
    const entry = getActiveGuestEntry(k, nowMs);
    if (entry && entry.count > maxUsed) {
      maxUsed = entry.count;
    }
  }

  const used = Math.min(GUEST_AI_QUESTION_LIMIT, maxUsed);
  return {
    isAuthenticated: false,
    unlimited: false,
    guestLimit: GUEST_AI_QUESTION_LIMIT,
    guestUsed: used,
    guestRemaining: Math.max(0, GUEST_AI_QUESTION_LIMIT - used),
  };
}

export function reserveGuestQuestionSlot(
  clientIpOrReq:
    | string
    | {
        ip?: string | null;
        socket?: { remoteAddress?: string | null } | null;
        headers?: Record<string, string | string[] | undefined>;
        query?: Record<string, unknown>;
      },
  nowMsOrOptions?: number | { nowMs?: number; fingerprint?: string; cookieUsed?: boolean },
  explicitNowMs = Date.now()
): { allowed: boolean; used: number; remaining: number } {
  const nowMs =
    typeof nowMsOrOptions === 'number'
      ? nowMsOrOptions
      : (nowMsOrOptions?.nowMs ?? explicitNowMs);
  const explicitFingerprint =
    typeof nowMsOrOptions === 'object' ? nowMsOrOptions.fingerprint : undefined;

  pruneGuestQuotaBuckets(nowMs);

  const { keys, cookieUsed } = extractGuestClientIdentifiers(clientIpOrReq, explicitFingerprint);

  if (cookieUsed || (typeof nowMsOrOptions === 'object' && nowMsOrOptions?.cookieUsed)) {
    return { allowed: false, used: 1, remaining: 0 };
  }

  for (const k of keys) {
    const existing = getActiveGuestEntry(k, nowMs);
    const used = existing?.count ?? 0;
    const inFlight = existing?.inFlight ?? 0;
    if (used + inFlight >= GUEST_AI_QUESTION_LIMIT) {
      return { allowed: false, used: Math.max(1, used), remaining: 0 };
    }
  }

  for (const k of keys) {
    const existing = getActiveGuestEntry(k, nowMs);
    const next: GuestAiQuotaEntry = existing
      ? { ...existing, inFlight: existing.inFlight + 1 }
      : { count: 0, inFlight: 1, firstUsedAt: nowMs };
    setBoundedMap(guestAiQuotaBuckets, k, next, {
      maxEntries: GUEST_AI_QUOTA_MAX_ENTRIES,
      isExpired: (entry) => entry.inFlight <= 0 && nowMs - entry.firstUsedAt >= GUEST_AI_QUOTA_WINDOW_MS,
    });
  }

  return {
    allowed: true,
    used: 0,
    remaining: 0,
  };
}

export function commitGuestQuestionSlot(
  clientIpOrReq:
    | string
    | {
        ip?: string | null;
        socket?: { remoteAddress?: string | null } | null;
        headers?: Record<string, string | string[] | undefined>;
        query?: Record<string, unknown>;
      },
  nowMsOrOptions?: number | { nowMs?: number; fingerprint?: string },
  explicitNowMs = Date.now()
): void {
  const nowMs =
    typeof nowMsOrOptions === 'number'
      ? nowMsOrOptions
      : (nowMsOrOptions?.nowMs ?? explicitNowMs);
  const explicitFingerprint =
    typeof nowMsOrOptions === 'object' ? nowMsOrOptions.fingerprint : undefined;

  const { keys } = extractGuestClientIdentifiers(clientIpOrReq, explicitFingerprint);

  for (const k of keys) {
    const existing = guestAiQuotaBuckets.get(k);
    if (!existing) {
      setBoundedMap(
        guestAiQuotaBuckets,
        k,
        { count: 1, inFlight: 0, firstUsedAt: nowMs },
        {
          maxEntries: GUEST_AI_QUOTA_MAX_ENTRIES,
          isExpired: (entry) => entry.inFlight <= 0 && nowMs - entry.firstUsedAt >= GUEST_AI_QUOTA_WINDOW_MS,
        }
      );
    } else {
      const nextCount = existing.count + 1;
      const nextInFlight = Math.max(0, existing.inFlight - 1);
      setBoundedMap(
        guestAiQuotaBuckets,
        k,
        {
          count: nextCount,
          inFlight: nextInFlight,
          firstUsedAt: existing.count === 0 ? nowMs : existing.firstUsedAt,
        },
        {
          maxEntries: GUEST_AI_QUOTA_MAX_ENTRIES,
          isExpired: (entry) => entry.inFlight <= 0 && nowMs - entry.firstUsedAt >= GUEST_AI_QUOTA_WINDOW_MS,
        }
      );
    }
  }

  savePersistentGuestQuota();
}

export function releaseGuestQuestionSlot(
  clientIpOrReq:
    | string
    | {
        ip?: string | null;
        socket?: { remoteAddress?: string | null } | null;
        headers?: Record<string, string | string[] | undefined>;
        query?: Record<string, unknown>;
      },
  explicitFingerprint?: string
): void {
  const { keys } = extractGuestClientIdentifiers(clientIpOrReq, explicitFingerprint);

  for (const k of keys) {
    const existing = guestAiQuotaBuckets.get(k);
    if (!existing) continue;
    const nextInFlight = Math.max(0, existing.inFlight - 1);
    if (existing.count === 0 && nextInFlight === 0) {
      guestAiQuotaBuckets.delete(k);
    } else {
      guestAiQuotaBuckets.set(k, { ...existing, inFlight: nextInFlight });
    }
  }
}

export function resetGuestQuestionQuotaForTests(): void {
  guestAiQuotaBuckets.clear();
  try {
    if (fs.existsSync(PERSISTENT_GUEST_QUOTA_FILE)) {
      fs.unlinkSync(PERSISTENT_GUEST_QUOTA_FILE);
    }
  } catch {}
}

export function handleGeminiGuestQuota(
  req: Request,
  res: Response,
  isAuthenticatedCheck?: (req: Request) => boolean
): void {
  const isAuthenticated = Boolean(isAuthenticatedCheck?.(req));
  const rawFpHeader = req.headers['x-guest-fingerprint'];
  const fp = Array.isArray(rawFpHeader) ? rawFpHeader[0] : rawFpHeader;
  const status = getGuestQuestionQuotaStatus(req, isAuthenticated, Date.now(), fp);
  if (status.guestRemaining === 0) {
    res.setHeader('Set-Cookie', 'pv_guest_ai_used=1; Path=/; Max-Age=31536000; SameSite=Lax');
  }
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.json({
    ok: true,
    ...status,
  });
}
