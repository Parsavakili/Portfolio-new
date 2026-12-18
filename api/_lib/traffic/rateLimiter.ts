import crypto from 'node:crypto';
import type { Request } from 'express';
import {
  extractAdminSessionCookie,
  verifyAdminTokenWithSecret,
  type AdminSessionTokenPayload,
} from '../adminSessionCookie';
import { setBoundedMap } from '../boundedMap';
import { resolveTrustedClientIp } from '../securityHelpers';
import {
  getActiveTrafficPolicy,
  resolveTrafficSessionSecrets,
  type TrafficTier,
} from './trafficPolicy';

export const TRAFFIC_RATE_LIMITER_MAX_KEYS = 2000;
const RL_WINDOW_MS = 60_000;
const RL_CLEANUP_INTERVAL_MS = 60_000;
const RL_STALE_ENTRY_MS = 2 * 60 * 60 * 1000; // 2 hours

export type TrafficWorkloadClass = 'light' | 'heavy' | 'crawl';

export interface ResolvedTrafficIdentity {
  clientKey: string;
  maskedClient: string;
  rawIp: string;
  userId?: string;
  tier: TrafficTier;
  isAdmin: boolean;
  isVip: boolean;
  isAuthenticated: boolean;
}

export interface TrafficAdmissionResult {
  allowed: boolean;
  status?: 403 | 429 | 503;
  code?: 'CLIENT_BLOCKED' | 'AI_MAINTENANCE' | 'RATE_LIMITED';
  retryAfterSec?: number;
  remaining?: number;
  limit?: number;
  expiresAt?: number;
  reason?: string;
  tier: TrafficTier;
  messageFa?: string;
  messageEn?: string;
  releaseStream?: () => void;
}

interface ClientRateEntry {
  clientKey: string;
  maskedClient: string;
  rawIp: string;
  userId?: string;
  lastTier: TrafficTier;
  lightTimestamps: number[];
  heavyTimestamps: number[];
  crawlTimestamps: number[];
  dailyHeavyDayKey: string;
  dailyHeavyCount: number;
  activeStreams: number;
  totalRequests: number;
  rateLimitedCount: number;
  lastSeenAt: number;
}

export interface TrackedClientSummary {
  clientKey: string;
  maskedClient: string;
  tier: TrafficTier;
  isVip: boolean;
  isBlocked: boolean;
  blockedUntil?: number;
  blockedReason?: string;
  activeStreams: number;
  rpmLightUsed: number;
  rpmHeavyUsed: number;
  rpmCrawlUsed: number;
  dailyHeavyUsed: number;
  totalRequests: number;
  rateLimitedCount: number;
  lastSeenAt: string;
}

export interface TrafficCounterTotals {
  totalRequests: number;
  rateLimited429: number;
  busyShed503: number;
  blocked403: number;
  failoverSwitches: number;
}

interface MinuteBucket extends TrafficCounterTotals {
  minuteKey: number;
}

const rlClients = new Map<string, ClientRateEntry>();
let rlCleanupTimer: ReturnType<typeof setInterval> | null = null;

const rlCountersSinceBoot: TrafficCounterTotals = {
  totalRequests: 0,
  rateLimited429: 0,
  busyShed503: 0,
  blocked403: 0,
  failoverSwitches: 0,
};

const rlMinuteRing = new Map<number, MinuteBucket>();

function rlCurrentDayKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function rlRecordCounter(
  field: keyof TrafficCounterTotals,
  delta = 1,
  nowMs: number = Date.now()
): void {
  rlCountersSinceBoot[field] += delta;
  const minuteKey = Math.floor(nowMs / 60_000);
  let bucket = rlMinuteRing.get(minuteKey);
  if (!bucket) {
    bucket = {
      minuteKey,
      totalRequests: 0,
      rateLimited429: 0,
      busyShed503: 0,
      blocked403: 0,
      failoverSwitches: 0,
    };
    setBoundedMap(rlMinuteRing, minuteKey, bucket, {
      maxEntries: 32,
      isExpired: (_v, key) => key < minuteKey - 20,
    });
  }
  bucket[field] += delta;
}

export function recordTrafficBusyShed503(nowMs: number = Date.now()): void {
  rlRecordCounter('busyShed503', 1, nowMs);
}

export function recordTrafficFailoverSwitch(nowMs: number = Date.now()): void {
  rlRecordCounter('failoverSwitches', 1, nowMs);
}

export function getTrafficCountersSnapshot(nowMs: number = Date.now()): {
  sinceBoot: TrafficCounterTotals;
  last15Min: TrafficCounterTotals;
} {
  const cutoffMinute = Math.floor(nowMs / 60_000) - 14;
  const last15Min: TrafficCounterTotals = {
    totalRequests: 0,
    rateLimited429: 0,
    busyShed503: 0,
    blocked403: 0,
    failoverSwitches: 0,
  };
  for (const [minuteKey, bucket] of rlMinuteRing.entries()) {
    if (minuteKey < cutoffMinute) {
      rlMinuteRing.delete(minuteKey);
      continue;
    }
    last15Min.totalRequests += bucket.totalRequests;
    last15Min.rateLimited429 += bucket.rateLimited429;
    last15Min.busyShed503 += bucket.busyShed503;
    last15Min.blocked403 += bucket.blocked403;
    last15Min.failoverSwitches += bucket.failoverSwitches;
  }
  return {
    sinceBoot: { ...rlCountersSinceBoot },
    last15Min,
  };
}

export function extractBearerTokenFromRequest(req: Request): string | null {
  const rawAuth = req.headers?.authorization;
  const authStr = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
  if (typeof authStr === 'string') {
    const trimmed = authStr.trim();
    if (trimmed.toLowerCase().startsWith('bearer ')) {
      const token = trimmed.slice(7).trim();
      if (token) return token;
    }
  }
  const cookieToken = extractAdminSessionCookie(req);
  return cookieToken || null;
}

/**
 * Verifies that an incoming request carries a valid, unexpired HMAC-signed
 * admin token using either `process.env.SESSION_SECRET` or Firestore's
 * persisted `signing_secret`.
 */
export function verifyTrafficAdminRequest(
  req: Request,
  nowSec: number = Math.floor(Date.now() / 1000)
): { authenticated: boolean; payload?: AdminSessionTokenPayload; token?: string } {
  const token = extractBearerTokenFromRequest(req);
  if (!token) return { authenticated: false };

  const secrets = resolveTrafficSessionSecrets();
  for (const secret of secrets) {
    const payload = verifyAdminTokenWithSecret(token, secret);
    if (!payload) continue;
    if (typeof payload.exp === 'number' && payload.exp <= nowSec) {
      return { authenticated: false };
    }
    // Reject customer tokens if a customer token ever shares the signing key
    if (
      payload.role === 'customer' ||
      payload.kind === 'customer' ||
      (typeof payload.sub === 'string' && payload.sub.startsWith('customer:'))
    ) {
      continue;
    }
    return { authenticated: true, payload, token };
  }

  return { authenticated: false };
}

export function maskClientIdentifierForDisplay(
  rawIp: string,
  userId?: string,
  isAdmin?: boolean
): string {
  if (isAdmin) return 'admin';
  if (userId) {
    const clean = userId.trim();
    if (clean.length <= 6) return `user:${clean}`;
    return `user:${clean.slice(0, 3)}…${clean.slice(-3)}`;
  }
  const ip = (rawIp || 'unknown').trim();
  const ipv4Parts = ip.split('.');
  if (ipv4Parts.length === 4) {
    return `${ipv4Parts[0]}.${ipv4Parts[1]}.x.${ipv4Parts[3]}`;
  }
  if (ip.includes(':')) {
    const segs = ip.split(':').filter(Boolean);
    if (segs.length >= 2) {
      return `${segs[0]}:${segs[1]}::*`;
    }
  }
  const digest = crypto.createHash('sha256').update(ip).digest('hex').slice(0, 8);
  return `guest:${digest}`;
}

export function resolveTrafficClientIdentity(
  req: Request,
  opts?: {
    isAdmin?: boolean;
    isAuthenticated?: boolean;
    userId?: string;
  }
): ResolvedTrafficIdentity {
  const rawIp = resolveTrustedClientIp(req);
  const ipHash = crypto.createHash('sha256').update(rawIp).digest('hex').slice(0, 16);
  const adminCheck =
    typeof opts?.isAdmin === 'boolean'
      ? { authenticated: opts.isAdmin }
      : verifyTrafficAdminRequest(req);
  const isAdmin = adminCheck.authenticated;

  const cleanUserId =
    typeof opts?.userId === 'string' && opts.userId.trim()
      ? opts.userId.trim().toLowerCase()
      : undefined;
  const isAuthenticated = isAdmin || Boolean(opts?.isAuthenticated) || Boolean(cleanUserId);

  const clientKey = isAdmin
    ? 'admin:root'
    : cleanUserId
      ? `user:${cleanUserId}`
      : `ip:${ipHash}`;

  const policy = getActiveTrafficPolicy();
  const vipSet = new Set(policy.vipIdentifiers.map((v) => v.toLowerCase()));
  const isVip =
    !isAdmin &&
    (vipSet.has(clientKey.toLowerCase()) ||
      vipSet.has(rawIp.toLowerCase()) ||
      Boolean(cleanUserId && vipSet.has(cleanUserId)));

  const tier: TrafficTier = isAdmin ? 'P0' : isAuthenticated || isVip ? 'P1' : 'P2';
  const maskedClient = maskClientIdentifierForDisplay(rawIp, cleanUserId, isAdmin);

  return {
    clientKey,
    maskedClient,
    rawIp,
    userId: cleanUserId,
    tier,
    isAdmin,
    isVip,
    isAuthenticated,
  };
}

function rlEnsureCleanupTimer(): void {
  if (rlCleanupTimer) return;
  rlCleanupTimer = setInterval(() => {
    pruneTrafficRateLimiter();
  }, RL_CLEANUP_INTERVAL_MS);
  if (typeof rlCleanupTimer.unref === 'function') {
    rlCleanupTimer.unref();
  }
}

export function pruneTrafficRateLimiter(nowMs: number = Date.now()): number {
  let removed = 0;
  const windowCutoff = nowMs - RL_WINDOW_MS;

  for (const [key, entry] of rlClients.entries()) {
    entry.lightTimestamps = entry.lightTimestamps.filter((ts) => ts > windowCutoff);
    entry.heavyTimestamps = entry.heavyTimestamps.filter((ts) => ts > windowCutoff);
    entry.crawlTimestamps = entry.crawlTimestamps.filter((ts) => ts > windowCutoff);

    if (
      entry.activeStreams <= 0 &&
      nowMs - entry.lastSeenAt > RL_STALE_ENTRY_MS
    ) {
      rlClients.delete(key);
      removed += 1;
    }
  }

  if (rlClients.size > TRAFFIC_RATE_LIMITER_MAX_KEYS) {
    const ordered = Array.from(rlClients.values()).sort(
      (a, b) => a.lastSeenAt - b.lastSeenAt
    );
    for (const item of ordered) {
      if (rlClients.size <= TRAFFIC_RATE_LIMITER_MAX_KEYS) break;
      if (item.activeStreams > 0) continue;
      rlClients.delete(item.clientKey);
      removed += 1;
    }
    // Hard cap fallback even if active
    if (rlClients.size > TRAFFIC_RATE_LIMITER_MAX_KEYS) {
      for (const key of rlClients.keys()) {
        if (rlClients.size <= TRAFFIC_RATE_LIMITER_MAX_KEYS) break;
        rlClients.delete(key);
        removed += 1;
      }
    }
  }

  return removed;
}

function rlGetOrCreateEntry(
  identity: ResolvedTrafficIdentity,
  nowMs: number
): ClientRateEntry {
  rlEnsureCleanupTimer();
  let entry = rlClients.get(identity.clientKey);
  if (!entry) {
    if (rlClients.size >= TRAFFIC_RATE_LIMITER_MAX_KEYS) {
      pruneTrafficRateLimiter(nowMs);
      if (rlClients.size >= TRAFFIC_RATE_LIMITER_MAX_KEYS) {
        const oldestKey = rlClients.keys().next().value;
        if (oldestKey) rlClients.delete(oldestKey);
      }
    }
    entry = {
      clientKey: identity.clientKey,
      maskedClient: identity.maskedClient,
      rawIp: identity.rawIp,
      userId: identity.userId,
      lastTier: identity.tier,
      lightTimestamps: [],
      heavyTimestamps: [],
      crawlTimestamps: [],
      dailyHeavyDayKey: rlCurrentDayKey(nowMs),
      dailyHeavyCount: 0,
      activeStreams: 0,
      totalRequests: 0,
      rateLimitedCount: 0,
      lastSeenAt: nowMs,
    };
    rlClients.set(identity.clientKey, entry);
  } else {
    // Refresh LRU order
    rlClients.delete(identity.clientKey);
    rlClients.set(identity.clientKey, entry);
  }
  entry.lastTier = identity.tier;
  entry.lastSeenAt = nowMs;
  return entry;
}

function rlFindActiveBlock(
  identity: ResolvedTrafficIdentity,
  nowMs: number
) {
  const policy = getActiveTrafficPolicy(nowMs);
  const candidates = new Set<string>([
    identity.clientKey.toLowerCase(),
    identity.rawIp.toLowerCase(),
  ]);
  if (identity.userId) candidates.add(identity.userId.toLowerCase());
  for (const b of policy.blockedIdentifiers) {
    if (b.expiresAt > nowMs && candidates.has(b.id.toLowerCase())) {
      return b;
    }
  }
  return null;
}

export function evaluateTrafficAdmission(
  identity: ResolvedTrafficIdentity,
  workload: TrafficWorkloadClass,
  nowMs: number = Date.now()
): TrafficAdmissionResult {
  const policy = getActiveTrafficPolicy(nowMs);
  rlRecordCounter('totalRequests', 1, nowMs);

  // 1. Admin (P0) bypasses maintenance, bans, and guest/user rate quotas
  if (identity.isAdmin || identity.tier === 'P0') {
    const entry = rlGetOrCreateEntry(identity, nowMs);
    entry.totalRequests += 1;
    entry.activeStreams += 1;
    let released = false;
    return {
      allowed: true,
      tier: 'P0',
      remaining: 999,
      limit: 999,
      releaseStream: () => {
        if (released) return;
        released = true;
        entry.activeStreams = Math.max(0, entry.activeStreams - 1);
      },
    };
  }

  // 2. Temporary blocklist check
  const activeBlock = rlFindActiveBlock(identity, nowMs);
  if (activeBlock) {
    rlRecordCounter('blocked403', 1, nowMs);
    const remainingMin = Math.max(1, Math.ceil((activeBlock.expiresAt - nowMs) / 60_000));
    return {
      allowed: false,
      status: 403,
      code: 'CLIENT_BLOCKED',
      expiresAt: activeBlock.expiresAt,
      reason: activeBlock.reason,
      retryAfterSec: Math.max(1, Math.ceil((activeBlock.expiresAt - nowMs) / 1000)),
      tier: identity.tier,
      messageFa: `دسترسی شما به طور موقت محدود شده است (حدود ${remainingMin} دقیقه باقی‌مانده)${activeBlock.reason ? ` — ${activeBlock.reason}` : ''}.`,
      messageEn: `Your access is temporarily restricted (~${remainingMin} min remaining)${activeBlock.reason ? ` — ${activeBlock.reason}` : ''}.`,
    };
  }

  // 3. AI Maintenance mode pauses non-admin AI & Spider workloads
  if (policy.mode === 'ai-maintenance') {
    rlRecordCounter('busyShed503', 1, nowMs);
    return {
      allowed: false,
      status: 503,
      code: 'AI_MAINTENANCE',
      retryAfterSec: 60,
      tier: identity.tier,
      messageFa: policy.maintenanceMessageFa,
      messageEn: policy.maintenanceMessageEn,
    };
  }

  const entry = rlGetOrCreateEntry(identity, nowMs);
  entry.totalRequests += 1;

  const isUserTier = identity.tier === 'P1';
  const maxConcurrent = isUserTier
    ? policy.userMaxConcurrentStreams
    : policy.guestMaxConcurrentStreams;
  const rpmLimit =
    workload === 'crawl'
      ? isUserTier
        ? policy.userCrawlRpm
        : policy.guestCrawlRpm
      : workload === 'heavy'
        ? isUserTier
          ? policy.userHeavyRpm
          : policy.guestHeavyRpm
        : isUserTier
          ? policy.userLightRpm
          : policy.guestLightRpm;
  const dailyHeavyLimit = isUserTier
    ? policy.userDailyHeavyLimit
    : policy.guestDailyHeavyLimit;

  // 4. Active concurrent stream limit
  if (entry.activeStreams >= maxConcurrent) {
    entry.rateLimitedCount += 1;
    rlRecordCounter('rateLimited429', 1, nowMs);
    return {
      allowed: false,
      status: 429,
      code: 'RATE_LIMITED',
      retryAfterSec: 5,
      remaining: 0,
      limit: maxConcurrent,
      tier: identity.tier,
      messageFa: `شما هم‌اکنون ${entry.activeStreams} درخواست فعال دارید (سقف همزمان: ${maxConcurrent}). لطفاً تا پایان پاسخ فعلی کمی صبر کنید.`,
      messageEn: `You already have ${entry.activeStreams} active stream(s) (concurrent limit: ${maxConcurrent}). Please wait for the current response to finish.`,
    };
  }

  // 5. Sliding 60-second RPM check
  const windowCutoff = nowMs - RL_WINDOW_MS;
  const bucket =
    workload === 'crawl'
      ? (entry.crawlTimestamps = entry.crawlTimestamps.filter((ts) => ts > windowCutoff))
      : workload === 'heavy'
        ? (entry.heavyTimestamps = entry.heavyTimestamps.filter((ts) => ts > windowCutoff))
        : (entry.lightTimestamps = entry.lightTimestamps.filter((ts) => ts > windowCutoff));

  if (bucket.length >= rpmLimit) {
    entry.rateLimitedCount += 1;
    rlRecordCounter('rateLimited429', 1, nowMs);
    const oldest = bucket[0] ?? nowMs;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldest + RL_WINDOW_MS - nowMs) / 1000)
    );
    return {
      allowed: false,
      status: 429,
      code: 'RATE_LIMITED',
      retryAfterSec,
      remaining: 0,
      limit: rpmLimit,
      tier: identity.tier,
      messageFa: `سقف درخواست‌های مجاز در دقیقه تکمیل شد. لطفاً ${retryAfterSec} ثانیه دیگر دوباره امتحان کنید.`,
      messageEn: `Rate limit reached for this minute. Please retry in ${retryAfterSec}s.`,
    };
  }

  // 6. Daily heavy quota check
  const todayKey = rlCurrentDayKey(nowMs);
  if (entry.dailyHeavyDayKey !== todayKey) {
    entry.dailyHeavyDayKey = todayKey;
    entry.dailyHeavyCount = 0;
  }
  if (workload === 'heavy' && entry.dailyHeavyCount >= dailyHeavyLimit) {
    entry.rateLimitedCount += 1;
    rlRecordCounter('rateLimited429', 1, nowMs);
    return {
      allowed: false,
      status: 429,
      code: 'RATE_LIMITED',
      retryAfterSec: 60,
      remaining: 0,
      limit: dailyHeavyLimit,
      tier: identity.tier,
      messageFa: `سقف روزانه درخواست‌های سنگین (${dailyHeavyLimit}) تکمیل شده است. می‌توانید از مدل‌های سریع استفاده کنید یا بعداً دوباره تلاش کنید.`,
      messageEn: `Daily heavy request limit (${dailyHeavyLimit}) reached. Switch to a fast model or try again later.`,
    };
  }

  // Commit admission
  bucket.push(nowMs);
  if (workload === 'heavy') {
    entry.dailyHeavyCount += 1;
  }
  entry.activeStreams += 1;
  const remaining = Math.max(0, rpmLimit - bucket.length);

  let released = false;
  return {
    allowed: true,
    tier: identity.tier,
    remaining,
    limit: rpmLimit,
    releaseStream: () => {
      if (released) return;
      released = true;
      entry.activeStreams = Math.max(0, entry.activeStreams - 1);
    },
  };
}

export function getTrackedClientsSnapshot(
  limit = 40,
  nowMs: number = Date.now()
): TrackedClientSummary[] {
  const policy = getActiveTrafficPolicy(nowMs);
  const vipSet = new Set(policy.vipIdentifiers.map((v) => v.toLowerCase()));
  const blockMap = new Map(
    policy.blockedIdentifiers
      .filter((b) => b.expiresAt > nowMs)
      .map((b) => [b.id.toLowerCase(), b])
  );
  const windowCutoff = nowMs - RL_WINDOW_MS;
  const todayKey = rlCurrentDayKey(nowMs);

  const list: TrackedClientSummary[] = [];
  for (const entry of rlClients.values()) {
    const isVip =
      vipSet.has(entry.clientKey.toLowerCase()) ||
      vipSet.has(entry.rawIp.toLowerCase()) ||
      Boolean(entry.userId && vipSet.has(entry.userId.toLowerCase()));
    const blockEntry =
      blockMap.get(entry.clientKey.toLowerCase()) ??
      blockMap.get(entry.rawIp.toLowerCase()) ??
      (entry.userId ? blockMap.get(entry.userId.toLowerCase()) : undefined);

    list.push({
      clientKey: entry.clientKey,
      maskedClient: entry.maskedClient,
      tier: entry.lastTier,
      isVip,
      isBlocked: Boolean(blockEntry),
      ...(blockEntry ? { blockedUntil: blockEntry.expiresAt, blockedReason: blockEntry.reason } : {}),
      activeStreams: entry.activeStreams,
      rpmLightUsed: entry.lightTimestamps.filter((ts) => ts > windowCutoff).length,
      rpmHeavyUsed: entry.heavyTimestamps.filter((ts) => ts > windowCutoff).length,
      rpmCrawlUsed: entry.crawlTimestamps.filter((ts) => ts > windowCutoff).length,
      dailyHeavyUsed: entry.dailyHeavyDayKey === todayKey ? entry.dailyHeavyCount : 0,
      totalRequests: entry.totalRequests,
      rateLimitedCount: entry.rateLimitedCount,
      lastSeenAt: new Date(entry.lastSeenAt).toISOString(),
    });
  }

  list.sort((a, b) => {
    if (b.activeStreams !== a.activeStreams) return b.activeStreams - a.activeStreams;
    if (b.rateLimitedCount !== a.rateLimitedCount) return b.rateLimitedCount - a.rateLimitedCount;
    return b.lastSeenAt.localeCompare(a.lastSeenAt);
  });

  return list.slice(0, Math.max(1, Math.min(100, limit)));
}

export function getTrackedClientCount(): number {
  return rlClients.size;
}

export function resetTrafficClientLimits(clientKey?: string): number {
  if (clientKey && clientKey.trim()) {
    const clean = clientKey.trim();
    const entry = rlClients.get(clean);
    if (!entry) return 0;
    entry.lightTimestamps = [];
    entry.heavyTimestamps = [];
    entry.crawlTimestamps = [];
    entry.dailyHeavyCount = 0;
    entry.rateLimitedCount = 0;
    return 1;
  }
  let resetCount = 0;
  for (const entry of rlClients.values()) {
    entry.lightTimestamps = [];
    entry.heavyTimestamps = [];
    entry.crawlTimestamps = [];
    entry.dailyHeavyCount = 0;
    entry.rateLimitedCount = 0;
    resetCount += 1;
  }
  return resetCount;
}

export function stopTrafficRateLimiterTimer(): void {
  if (rlCleanupTimer) {
    clearInterval(rlCleanupTimer);
    rlCleanupTimer = null;
  }
}

export function resetTrafficRateLimiterForTests(): void {
  rlClients.clear();
  rlMinuteRing.clear();
  rlCountersSinceBoot.totalRequests = 0;
  rlCountersSinceBoot.rateLimited429 = 0;
  rlCountersSinceBoot.busyShed503 = 0;
  rlCountersSinceBoot.blocked403 = 0;
  rlCountersSinceBoot.failoverSwitches = 0;
  stopTrafficRateLimiterTimer();
}
