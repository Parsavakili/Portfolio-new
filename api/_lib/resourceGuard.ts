import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { applyAdminSessionCookieMiddleware } from './adminSessionCookie';
import { handleChatJobRouteMiddleware, pruneChatJobs } from './chatJobStore';
import { getActiveTrafficPolicy, type TrafficTier } from './traffic/trafficPolicy';
import { aiPriorityQueue, crawlPriorityQueue } from './traffic/priorityQueue';
import {
  pruneTrafficRateLimiter,
  recordTrafficBusyShed503,
  resolveTrafficClientIdentity,
} from './traffic/rateLimiter';
import { applyPublicSwrCacheMiddleware, prunePublicCache } from './traffic/publicCache';
import {
  handleTrafficAdminRouteMiddleware,
  registerTrafficRuntimeSnapshotProvider,
} from './traffic/trafficAdminHandler';
import { pruneModelCatalogCache } from './ai/discovery/cache';
import { handleModelDiscoveryRouteMiddleware } from './ai/discovery/routes';

export const RENDER_FREE_RAM_LIMIT_MB = 512;
export const RENDER_MEMORY_WARNING_MB = 360;
export const RENDER_MEMORY_SHED_MB = 420;
export const RENDER_MAX_CRAWL_PAGES = 5;
export const RENDER_MAX_HTML_BYTES = 1_500_000;

export type ResourceHealthState = 'healthy' | 'warning' | 'shedding';

export interface SemaphorePermit {
  release: () => void;
}

export interface AsyncSemaphore {
  activeCount: () => number;
  maxCount: () => number;
  tryAcquire: () => SemaphorePermit | null;
  resetForTests: () => void;
}

export interface ResourceTelemetrySnapshot {
  renderAiOnly: boolean;
  rssMb: number;
  rssLimitMb: number;
  rssPercent: number;
  heapUsedMb: number;
  heapTotalMb: number;
  externalMb: number;
  eventLoopLagMs: number;
  state: ResourceHealthState;
  warningThresholdMb: number;
  shedThresholdMb: number;
  activeAiStreams: number;
  maxAiStreams: number;
  activeCrawls: number;
  maxCrawls: number;
  uptimeSec: number;
  lastPrunedAt: string | null;
}

export function isRenderAiOnlyRuntime(): boolean {
  return process.env.RENDER_AI_ONLY === 'true';
}

export function getMaxConcurrentAiStreams(): number {
  const envRaw = process.env.MAX_CONCURRENT_AI_STREAMS;
  const policyVal = getActiveTrafficPolicy().maxAiStreams;
  if (typeof policyVal === 'number' && Number.isFinite(policyVal) && policyVal >= 1) {
    return Math.floor(policyVal);
  }
  const parsed = Number(envRaw);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 4;
}

export function getMaxConcurrentCrawls(): number {
  const envRaw = process.env.MAX_CONCURRENT_CRAWLS;
  const policyVal = getActiveTrafficPolicy().maxCrawls;
  if (typeof policyVal === 'number' && Number.isFinite(policyVal) && policyVal >= 1) {
    return Math.floor(policyVal);
  }
  const parsed = Number(envRaw);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 1;
}

export function createAsyncSemaphore(getLimit: () => number): AsyncSemaphore {
  let active = 0;
  return {
    activeCount: () => active,
    maxCount: () => Math.max(1, getLimit()),
    tryAcquire: () => {
      const limit = Math.max(1, getLimit());
      if (active >= limit) return null;
      active += 1;
      let released = false;
      return {
        release: () => {
          if (released) return;
          released = true;
          active = Math.max(0, active - 1);
        },
      };
    },
    resetForTests: () => {
      active = 0;
    },
  };
}

export const aiStreamSemaphore = createAsyncSemaphore(getMaxConcurrentAiStreams);
export const crawlJobSemaphore = createAsyncSemaphore(getMaxConcurrentCrawls);

export function sendRenderFallback503(
  res: Response,
  code: 'RENDER_CAPACITY_LIMIT' | 'RENDER_MEMORY_GUARD',
  detail: string,
  extra: Record<string, unknown> = {}
): void {
  if (res.headersSent) return;
  res.setHeader('X-Fallback-Hint', 'vercel');
  res.setHeader('Retry-After', '5');
  res.status(503).json({
    ok: false,
    error: detail,
    code,
    fallback: 'vercel',
    ...extra,
  });
}

export function enforceBoundedMap<K, V>(
  map: Map<K, V>,
  maxEntries: number,
  isExpired?: (value: V, key: K) => boolean
): number {
  let removed = 0;
  if (isExpired) {
    for (const [key, value] of map.entries()) {
      if (isExpired(value, key)) {
        map.delete(key);
        removed += 1;
      }
    }
  }
  const cap = Math.max(1, Math.floor(maxEntries));
  if (map.size > cap) {
    for (const key of map.keys()) {
      if (map.size <= cap) break;
      map.delete(key);
      removed += 1;
    }
  }
  return removed;
}

let rgMemoryPruners: Map<string, () => number> | undefined;
let rgLastPrunedAt: string | null = null;
let rgLastAutoPruneMs = 0;

function getRgMemoryPruners(): Map<string, () => number> {
  if (!rgMemoryPruners) {
    rgMemoryPruners = new Map<string, () => number>();
  }
  return rgMemoryPruners;
}

export function registerMemoryPruner(name: string, pruneFn: () => number): void {
  if (!name) return;
  getRgMemoryPruners().set(name, pruneFn);
}

registerMemoryPruner('chat-job-store', () => pruneChatJobs());
registerMemoryPruner('traffic-rate-limiter', () => pruneTrafficRateLimiter());
registerMemoryPruner('public-swr-cache', () => prunePublicCache());
registerMemoryPruner('model-discovery-cache', () => pruneModelCatalogCache());

export function runMemoryPruners(): {
  totalPruned: number;
  results: Array<{ name: string; pruned: number }>;
} {
  let totalPruned = 0;
  const results: Array<{ name: string; pruned: number }> = [];
  for (const [name, fn] of getRgMemoryPruners().entries()) {
    try {
      const pruned = Math.max(0, Number(fn()) || 0);
      totalPruned += pruned;
      results.push({ name, pruned });
    } catch {
      results.push({ name, pruned: 0 });
    }
  }
  rgLastPrunedAt = new Date().toISOString();
  rgLastAutoPruneMs = Date.now();
  return { totalPruned, results };
}

let rgMonitorTimer: ReturnType<typeof setInterval> | null = null;
let rgLastLagMs = 0;
let rgLastState: ResourceHealthState = 'healthy';

function rgRoundMb(bytes: number): number {
  return Math.round((bytes / (1024 * 1024)) * 10) / 10;
}

export function sampleResourceTelemetry(
  overrideRssMb?: number,
  overrideLagMs?: number
): ResourceTelemetrySnapshot {
  const mem = process.memoryUsage();
  const policy = getActiveTrafficPolicy();
  const dynamicShedMb = Math.round((RENDER_FREE_RAM_LIMIT_MB * policy.ramShedPercent) / 100);
  const dynamicWarnMb = Math.min(RENDER_MEMORY_WARNING_MB, Math.max(240, dynamicShedMb - 50));
  const rssMb =
    typeof overrideRssMb === 'number' && Number.isFinite(overrideRssMb)
      ? Math.round(overrideRssMb * 10) / 10
      : rgRoundMb(mem.rss);
  const lagMs =
    typeof overrideLagMs === 'number' && Number.isFinite(overrideLagMs)
      ? Math.round(overrideLagMs * 10) / 10
      : Math.round(rgLastLagMs * 10) / 10;
  const state: ResourceHealthState =
    rssMb >= dynamicShedMb || lagMs >= policy.eventLoopLagShedMs
      ? 'shedding'
      : rssMb >= dynamicWarnMb
        ? 'warning'
        : 'healthy';

  return {
    renderAiOnly: isRenderAiOnlyRuntime(),
    rssMb,
    rssLimitMb: RENDER_FREE_RAM_LIMIT_MB,
    rssPercent: Math.min(200, Math.round((rssMb / RENDER_FREE_RAM_LIMIT_MB) * 1000) / 10),
    heapUsedMb: rgRoundMb(mem.heapUsed),
    heapTotalMb: rgRoundMb(mem.heapTotal),
    externalMb: rgRoundMb(mem.external),
    eventLoopLagMs: lagMs,
    state,
    warningThresholdMb: dynamicWarnMb,
    shedThresholdMb: dynamicShedMb,
    activeAiStreams: Math.max(aiStreamSemaphore.activeCount(), aiPriorityQueue.activeCount()),
    maxAiStreams: getMaxConcurrentAiStreams(),
    activeCrawls: Math.max(crawlJobSemaphore.activeCount(), crawlPriorityQueue.activeCount()),
    maxCrawls: getMaxConcurrentCrawls(),
    uptimeSec: Math.floor(process.uptime()),
    lastPrunedAt: rgLastPrunedAt,
  };
}

export interface AdaptiveLoadSheddingDecision {
  shed: boolean;
  reason?: 'ram' | 'event_loop_lag';
  retryAfterSec: number;
  rssMb: number;
  rssPercent: number;
  eventLoopLagMs: number;
  messageFa?: string;
  messageEn?: string;
}

/**
 * Adaptive RAM & Event-Loop Lag guard for Render's 512 MiB ceiling.
 * - Exempts P0 Admin so operators can always diagnose and recover the system.
 * - Sheds new P2 heavy/Symphony/Spider workloads cleanly with HTTP 503 MEMORY_PRESSURE.
 */
export function evaluateAdaptiveLoadShedding(opts: {
  tier: TrafficTier;
  isHeavyOrCrawl: boolean;
  rssMb?: number;
  eventLoopLagMs?: number;
}): AdaptiveLoadSheddingDecision {
  const policy = getActiveTrafficPolicy();
  const snap = sampleResourceTelemetry(opts.rssMb, opts.eventLoopLagMs);
  const rssOver = snap.rssPercent >= policy.ramShedPercent;
  const lagOver = snap.eventLoopLagMs >= policy.eventLoopLagShedMs;

  if (opts.tier === 'P0') {
    return {
      shed: false,
      retryAfterSec: 0,
      rssMb: snap.rssMb,
      rssPercent: snap.rssPercent,
      eventLoopLagMs: snap.eventLoopLagMs,
    };
  }

  // Shed P2 heavy/Spider when crossing policy thresholds; also shed P1 only under extreme >94% RSS
  const shouldShed =
    (opts.tier === 'P2' && opts.isHeavyOrCrawl && (rssOver || lagOver)) ||
    (opts.tier === 'P1' && opts.isHeavyOrCrawl && snap.rssPercent >= Math.min(95, policy.ramShedPercent + 10));

  if (!shouldShed) {
    return {
      shed: false,
      retryAfterSec: 0,
      rssMb: snap.rssMb,
      rssPercent: snap.rssPercent,
      eventLoopLagMs: snap.eventLoopLagMs,
    };
  }

  runMemoryPruners();
  const retryAfterSec = rssOver ? 12 : 8;
  recordTrafficBusyShed503();

  return {
    shed: true,
    reason: rssOver ? 'ram' : 'event_loop_lag',
    retryAfterSec,
    rssMb: snap.rssMb,
    rssPercent: snap.rssPercent,
    eventLoopLagMs: snap.eventLoopLagMs,
    messageFa: `سرور پردازش سنگین موقتاً زیر فشار منابع قرار دارد (${snap.rssPercent}% حافظه). لطفاً ${retryAfterSec} ثانیه دیگر دوباره تلاش کنید یا از مدل سریع استفاده کنید.`,
    messageEn: `Heavy AI servers are temporarily under high memory/CPU load (${snap.rssPercent}% RAM). Please retry in ${retryAfterSec}s or use a fast model.`,
  };
}

registerTrafficRuntimeSnapshotProvider({
  isRenderOnly: isRenderAiOnlyRuntime,
  sampleResources: () => {
    const t = sampleResourceTelemetry();
    return {
      rssMb: t.rssMb,
      rssLimitMb: t.rssLimitMb,
      rssPercent: t.rssPercent,
      heapUsedMb: t.heapUsedMb,
      eventLoopLagMs: t.eventLoopLagMs,
      state: t.state,
      uptimeSec: t.uptimeSec,
    };
  },
});

export function startResourceMonitor(intervalMs = 5000): void {
  if (rgMonitorTimer) return;
  const safeInterval = Math.max(500, Math.floor(intervalMs));
  let expectedNext = Date.now() + safeInterval;

  rgMonitorTimer = setInterval(() => {
    const now = Date.now();
    const drift = Math.max(0, now - expectedNext);
    expectedNext = now + safeInterval;
    rgLastLagMs = rgLastLagMs * 0.4 + drift * 0.6;

    const snap = sampleResourceTelemetry();
    if (snap.state !== 'healthy' && now - rgLastAutoPruneMs >= 15_000) {
      runMemoryPruners();
    }
    if (snap.state !== rgLastState) {
      rgLastState = snap.state;
      if (snap.state === 'warning' || snap.state === 'shedding') {
        console.warn(
          `[resource-guard] state=${snap.state} rss=${snap.rssMb}MiB/${snap.rssLimitMb}MiB lag=${snap.eventLoopLagMs}ms activeAi=${snap.activeAiStreams}/${snap.maxAiStreams} activeCrawl=${snap.activeCrawls}/${snap.maxCrawls}`
        );
      }
    }
  }, safeInterval);

  if (typeof rgMonitorTimer.unref === 'function') {
    rgMonitorTimer.unref();
  }
}

export function stopResourceMonitor(): void {
  if (rgMonitorTimer) {
    clearInterval(rgMonitorTimer);
    rgMonitorTimer = null;
  }
  rgLastLagMs = 0;
  rgLastState = 'healthy';
}

const RG_HEAVY_PREFIXES = [
  '/api/ai/chat',
  '/api/chat',
  '/api/llm/chat',
  '/api/chat/completions',
  '/api/scraper/crawl',
  '/api/ai/admin/test-chat',
];

function rgIsHeavyComputeRoute(reqPath: string): boolean {
  const normalized = reqPath.split('?')[0] || '';
  if (normalized === '/api/chat/jobs' || normalized.startsWith('/api/chat/jobs/')) {
    return false;
  }
  return RG_HEAVY_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`)
  );
}

const RG_DEFAULT_ALLOWED_ORIGINS = 'https://parsavakili.ir,https://www.parsavakili.ir';
const RG_CORS_METHODS = 'GET, POST, PUT, PATCH, DELETE, OPTIONS';
const RG_CORS_HEADERS =
  'Authorization, Content-Type, Accept, Cache-Control, X-Guest-Fingerprint, X-OrcaRouter-Key, X-Requested-With, X-Chat-Job-Id, X-Chat-Resume-Token';
const RG_CORS_EXPOSE =
  'Content-Type, Cache-Control, X-Accel-Buffering, X-Fallback-Hint, Retry-After, X-RateLimit-Remaining, X-Public-Cache, X-Chat-Job-Id, X-Chat-Resume-Token';

function rgResolveAllowedOrigin(rawOrigin: unknown): string | null {
  const val = Array.isArray(rawOrigin) ? rawOrigin[0] : rawOrigin;
  if (typeof val !== 'string' || !val.trim() || val.trim() === 'null') return null;
  let norm: string;
  try {
    const parsed = new URL(val.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    norm = parsed.origin.toLowerCase();
  } catch {
    return null;
  }
  const source = process.env.ALLOWED_ORIGINS || RG_DEFAULT_ALLOWED_ORIGINS;
  for (const entry of source.split(',')) {
    const trimmed = entry.trim();
    if (!trimmed || trimmed === '*') continue;
    try {
      const allowed = new URL(trimmed).origin.toLowerCase();
      if (allowed === norm) return norm;
    } catch {
      // Ignore malformed origin entry
    }
  }
  return null;
}

function rgApplyCorsFallback(req: Request, res: Response): boolean {
  const alreadyDecorated =
    typeof res.getHeader === 'function' && Boolean(res.getHeader('Access-Control-Expose-Headers'));
  if (alreadyDecorated && req.method !== 'OPTIONS') return false;

  const rawOrigin = req.headers?.origin;
  const allowedOrigin = rgResolveAllowedOrigin(rawOrigin);
  if (rawOrigin && typeof res.setHeader === 'function') {
    res.setHeader('Vary', 'Origin');
  }
  if (allowedOrigin && typeof res.setHeader === 'function') {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', RG_CORS_METHODS);
    res.setHeader('Access-Control-Allow-Headers', RG_CORS_HEADERS);
    res.setHeader('Access-Control-Expose-Headers', RG_CORS_EXPOSE);
    res.setHeader('Access-Control-Max-Age', '86400');
  }
  if (req.method === 'OPTIONS') {
    if (!rawOrigin || allowedOrigin) {
      if (!rawOrigin && typeof res.setHeader === 'function') {
        res.setHeader('Access-Control-Allow-Methods', RG_CORS_METHODS);
        res.setHeader('Access-Control-Allow-Headers', RG_CORS_HEADERS);
        res.setHeader('Access-Control-Expose-Headers', RG_CORS_EXPOSE);
      }
      res.status(204).end();
      return true;
    }
    res.status(403).json({
      ok: false,
      error: 'Origin not allowed by CORS policy.',
    });
    return true;
  }
  return false;
}

export function createRenderMemoryGuardMiddleware(options?: {
  getRssMb?: () => number;
  getEventLoopLagMs?: () => number;
  isRenderOnly?: () => boolean;
}): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (rgApplyCorsFallback(req, res)) {
      return;
    }
    if (applyAdminSessionCookieMiddleware(req, res)) {
      return;
    }
    if (handleTrafficAdminRouteMiddleware(req, res)) {
      return;
    }
    if (handleModelDiscoveryRouteMiddleware(req, res)) {
      return;
    }
    if (handleChatJobRouteMiddleware(req, res)) {
      return;
    }
    if (applyPublicSwrCacheMiddleware(req, res, next)) {
      return;
    }

    const renderOnly = options?.isRenderOnly ? options.isRenderOnly() : isRenderAiOnlyRuntime();
    if (!renderOnly || req.method !== 'POST' || !rgIsHeavyComputeRoute(req.path || req.originalUrl || '')) {
      next();
      return;
    }

    const identity = resolveTrafficClientIdentity(req);
    if (identity.tier === 'P0') {
      next();
      return;
    }

    const readRss = () =>
      options?.getRssMb ? options.getRssMb() : sampleResourceTelemetry().rssMb;
    const readLag = () =>
      options?.getEventLoopLagMs ? options.getEventLoopLagMs() : sampleResourceTelemetry().eventLoopLagMs;

    const policy = getActiveTrafficPolicy();
    const dynamicShedMb = (RENDER_FREE_RAM_LIMIT_MB * policy.ramShedPercent) / 100;

    let rssMb = readRss();
    const lagMs = readLag();
    if (rssMb >= dynamicShedMb) {
      runMemoryPruners();
      rssMb = readRss();
    }

    const isLagHigh = lagMs >= policy.eventLoopLagShedMs;
    if (rssMb >= dynamicShedMb || (identity.tier === 'P2' && isLagHigh)) {
      const retryAfterSec = rssMb >= dynamicShedMb ? 10 : 6;
      const rssPercent = Math.round((rssMb / RENDER_FREE_RAM_LIMIT_MB) * 1000) / 10;
      recordTrafficBusyShed503();
      if (!res.headersSent) {
        res.setHeader('X-Fallback-Hint', 'vercel');
        res.setHeader('Retry-After', String(retryAfterSec));
        res.status(503).json({
          ok: false,
          error: `Render worker memory/load pressure high (${rssMb} MiB / ${RENDER_FREE_RAM_LIMIT_MB} MiB, lag ${lagMs}ms).`,
          code: 'MEMORY_PRESSURE',
          fallback: 'vercel',
          retryAfterSec,
          rssMb,
          rssPercent,
          rssLimitMb: RENDER_FREE_RAM_LIMIT_MB,
          eventLoopLagMs: lagMs,
          messageFa: `فشار منابع سرور هوش مصنوعی بالاست (${rssPercent}% حافظه). لطفاً ${retryAfterSec} ثانیه دیگر دوباره امتحان کنید.`,
          messageEn: `AI worker is under high memory/CPU load (${rssPercent}% RAM). Please retry in ${retryAfterSec}s.`,
        });
      }
      return;
    }

    next();
  };
}

export async function readStreamedTextBounded(
  response: globalThis.Response,
  maxBytes: number = RENDER_MAX_HTML_BYTES,
  signal?: AbortSignal
): Promise<{ text: string; bytesRead: number; truncated: boolean }> {
  const safeCap = Math.max(1024, Math.floor(maxBytes));
  if (!response.body || typeof response.body.getReader !== 'function') {
    const raw = await response.text();
    const truncated = raw.length > safeCap;
    const text = truncated ? raw.slice(0, safeCap) : raw;
    return { text, bytesRead: text.length, truncated };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const chunks: string[] = [];
  let bytesRead = 0;
  let truncated = false;

  try {
    while (true) {
      if (signal?.aborted) {
        await reader.cancel().catch(() => {});
        throw new Error('Request aborted while reading response stream.');
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      const remaining = safeCap - bytesRead;
      if (remaining <= 0) {
        truncated = true;
        await reader.cancel().catch(() => {});
        break;
      }

      if (value.byteLength > remaining) {
        const slice = value.subarray(0, remaining);
        chunks.push(decoder.decode(slice, { stream: false }));
        bytesRead += slice.byteLength;
        truncated = true;
        await reader.cancel().catch(() => {});
        break;
      }

      chunks.push(decoder.decode(value, { stream: true }));
      bytesRead += value.byteLength;
    }

    if (!truncated) {
      const tail = decoder.decode();
      if (tail) chunks.push(tail);
    }

    return {
      text: chunks.join(''),
      bytesRead,
      truncated,
    };
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Ignore lock release errors
    }
  }
}

export function handleHealthCheck(req: Request, res: Response): void {
  const isRender =
    isRenderAiOnlyRuntime() ||
    Boolean((req.app as { get?: (key: string) => unknown })?.get?.('aiOnly'));
  const telemetry = sampleResourceTelemetry();
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    ok: true,
    mode: isRender ? 'render-ai-only' : 'vercel-serverless',
    uptimeSec: Math.floor(process.uptime()),
    telemetry: {
      rssMb: telemetry.rssMb,
      rssLimitMb: telemetry.rssLimitMb,
      rssPercent: telemetry.rssPercent,
      heapUsedMb: telemetry.heapUsedMb,
      eventLoopLagMs: telemetry.eventLoopLagMs,
      state: telemetry.state,
      activeAiStreams: telemetry.activeAiStreams,
      maxAiStreams: telemetry.maxAiStreams,
      activeCrawls: telemetry.activeCrawls,
      maxCrawls: telemetry.maxCrawls,
    },
  });
}

