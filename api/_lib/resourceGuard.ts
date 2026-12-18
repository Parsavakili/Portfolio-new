import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { applyAdminSessionCookieMiddleware } from './adminSessionCookie';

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
  const parsed = Number(process.env.MAX_CONCURRENT_AI_STREAMS);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 4;
}

export function getMaxConcurrentCrawls(): number {
  const parsed = Number(process.env.MAX_CONCURRENT_CRAWLS);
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

const rgMemoryPruners = new Map<string, () => number>();
let rgLastPrunedAt: string | null = null;
let rgLastAutoPruneMs = 0;

export function registerMemoryPruner(name: string, pruneFn: () => number): void {
  if (!name) return;
  rgMemoryPruners.set(name, pruneFn);
}

export function runMemoryPruners(): {
  totalPruned: number;
  results: Array<{ name: string; pruned: number }>;
} {
  let totalPruned = 0;
  const results: Array<{ name: string; pruned: number }> = [];
  for (const [name, fn] of rgMemoryPruners.entries()) {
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

export function sampleResourceTelemetry(overrideRssMb?: number): ResourceTelemetrySnapshot {
  const mem = process.memoryUsage();
  const rssMb =
    typeof overrideRssMb === 'number' && Number.isFinite(overrideRssMb)
      ? Math.round(overrideRssMb * 10) / 10
      : rgRoundMb(mem.rss);
  const state: ResourceHealthState =
    rssMb >= RENDER_MEMORY_SHED_MB
      ? 'shedding'
      : rssMb >= RENDER_MEMORY_WARNING_MB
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
    eventLoopLagMs: Math.round(rgLastLagMs * 10) / 10,
    state,
    warningThresholdMb: RENDER_MEMORY_WARNING_MB,
    shedThresholdMb: RENDER_MEMORY_SHED_MB,
    activeAiStreams: aiStreamSemaphore.activeCount(),
    maxAiStreams: aiStreamSemaphore.maxCount(),
    activeCrawls: crawlJobSemaphore.activeCount(),
    maxCrawls: crawlJobSemaphore.maxCount(),
    uptimeSec: Math.floor(process.uptime()),
    lastPrunedAt: rgLastPrunedAt,
  };
}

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
  return RG_HEAVY_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`)
  );
}

export function createRenderMemoryGuardMiddleware(options?: {
  getRssMb?: () => number;
  isRenderOnly?: () => boolean;
}): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    applyAdminSessionCookieMiddleware(req, res);
    const renderOnly = options?.isRenderOnly ? options.isRenderOnly() : isRenderAiOnlyRuntime();
    if (!renderOnly || req.method !== 'POST' || !rgIsHeavyComputeRoute(req.path || req.originalUrl || '')) {
      next();
      return;
    }

    const readRss = () =>
      options?.getRssMb ? options.getRssMb() : sampleResourceTelemetry().rssMb;

    let rssMb = readRss();
    if (rssMb >= RENDER_MEMORY_SHED_MB) {
      runMemoryPruners();
      rssMb = readRss();
    }

    if (rssMb >= RENDER_MEMORY_SHED_MB) {
      sendRenderFallback503(
        res,
        'RENDER_MEMORY_GUARD',
        `Render worker memory pressure high (${rssMb} MiB / ${RENDER_FREE_RAM_LIMIT_MB} MiB); shedding heavy request to Vercel fallback.`,
        {
          rssMb,
          rssLimitMb: RENDER_FREE_RAM_LIMIT_MB,
        }
      );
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

