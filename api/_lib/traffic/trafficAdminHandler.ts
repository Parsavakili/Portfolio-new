import type { Request, Response } from 'express';
import { cancelChatJob, getChatJobStoreStats } from '../chatJobStore';
import {
  getActiveTrafficPolicy,
  getTrafficModePresetPatch,
  persistActiveTrafficPolicy,
  setActiveTrafficPolicy,
  TRAFFIC_POLICY_MAX_LIST_ENTRIES,
  validateAndNormalizeTrafficPolicy,
  type TrafficMode,
  type TrafficPolicy,
} from './trafficPolicy';
import {
  aiPriorityQueue,
  crawlPriorityQueue,
  type PriorityQueueSnapshot,
} from './priorityQueue';
import {
  getTopTrackedClientsSafe,
  taResolveRenderUrl,
} from './trafficAdminHelpers';
import {
  getTrafficCountersSnapshot,
  getTrackedClientCount,
  resetTrafficClientLimits,
  verifyTrafficAdminRequest,
  type TrackedClientSummary,
  type TrafficCounterTotals,
} from './rateLimiter';
import {
  getProviderBreakerSnapshots,
  type ProviderBreakerSnapshot,
} from './providerBreaker';
import {
  clearPublicCache,
  getPublicCacheStats,
  type PublicCacheStats,
} from './publicCache';

export interface TrafficOverviewPayload {
  ok: true;
  generatedAt: string;
  runtime: 'render-ai-only' | 'vercel-serverless';
  policy: TrafficPolicy;
  resources: {
    rssMb: number;
    rssLimitMb: number;
    rssPercent: number;
    heapUsedMb: number;
    eventLoopLagMs: number;
    state: string;
    uptimeSec: number;
  };
  queues: {
    ai: PriorityQueueSnapshot;
    crawl: PriorityQueueSnapshot;
  };
  chatJobs: ReturnType<typeof getChatJobStoreStats>;
  breakers: ProviderBreakerSnapshot[];
  publicCache: PublicCacheStats;
  counters: {
    sinceBoot: TrafficCounterTotals;
    last15Min: TrafficCounterTotals;
  };
  trackedClientCount: number;
  clients: TrackedClientSummary[];
  sync: {
    renderConfigured: boolean;
    renderReachable: boolean;
    renderOrigin: string | null;
    renderLatencyMs: number | null;
    renderError?: string;
  };
}

export interface TrafficRuntimeSnapshotProvider {
  isRenderOnly: () => boolean;
  sampleResources: () => {
    rssMb: number;
    rssLimitMb: number;
    rssPercent: number;
    heapUsedMb: number;
    eventLoopLagMs: number;
    state: string;
    uptimeSec: number;
  };
}

let taRuntimeProvider: TrafficRuntimeSnapshotProvider = {
  isRenderOnly: () => process.env.RENDER_AI_ONLY === 'true',
  sampleResources: () => {
    const mem = process.memoryUsage();
    const rssMb = Math.round((mem.rss / (1024 * 1024)) * 10) / 10;
    const rssPercent = Math.min(200, Math.round((rssMb / 512) * 1000) / 10);
    return {
      rssMb,
      rssLimitMb: 512,
      rssPercent,
      heapUsedMb: Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10,
      eventLoopLagMs: 0,
      state: rssPercent >= 82 ? 'shedding' : rssPercent >= 70 ? 'warning' : 'healthy',
      uptimeSec: Math.floor(process.uptime()),
    };
  },
};

export function registerTrafficRuntimeSnapshotProvider(
  provider: TrafficRuntimeSnapshotProvider
): void {
  taRuntimeProvider = provider;
}

function taSanitizeRemoteError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  return msg
    .replace(/Bearer\s+[^\s]+/gi, 'Bearer [redacted]')
    .replace(/nvapi-[A-Za-z0-9_-]{6,}/gi, '[redacted]')
    .replace(/AIza[0-9A-Za-z_-]{16,}/g, '[redacted]')
    .slice(0, 200);
}

async function taProxyToRender(opts: {
  path: string;
  method: 'GET' | 'PUT' | 'POST';
  adminToken?: string;
  body?: unknown;
  timeoutMs?: number;
}): Promise<{
  configured: boolean;
  ok: boolean;
  status?: number;
  latencyMs: number | null;
  origin: string | null;
  data?: Record<string, unknown>;
  error?: string;
}> {
  const renderBase = taResolveRenderUrl();
  if (!renderBase || taRuntimeProvider.isRenderOnly()) {
    return { configured: false, ok: false, latencyMs: null, origin: null };
  }

  let origin = renderBase;
  try {
    origin = new URL(renderBase).origin;
  } catch {
    // keep trimmed string
  }

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 5000);
  if (typeof timer.unref === 'function') timer.unref();

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'ParsaVakiliTrafficControl/1.0',
    };
    if (opts.adminToken) {
      headers.Authorization = `Bearer ${opts.adminToken}`;
    }
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(`${renderBase}${opts.path}`, {
      method: opts.method,
      headers,
      ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
      signal: controller.signal,
    });
    const latencyMs = Math.max(0, Date.now() - started);
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        configured: true,
        ok: false,
        status: res.status,
        latencyMs,
        origin,
        data,
        error: taSanitizeRemoteError(data.error || `HTTP ${res.status}`),
      };
    }
    return {
      configured: true,
      ok: true,
      status: res.status,
      latencyMs,
      origin,
      data,
    };
  } catch (err) {
    return {
      configured: true,
      ok: false,
      latencyMs: Math.max(0, Date.now() - started),
      origin,
      error: taSanitizeRemoteError(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

function taBuildLocalOverview(): TrafficOverviewPayload {
  const isRender = taRuntimeProvider.isRenderOnly();
  const policy = getActiveTrafficPolicy();
  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    runtime: isRender ? 'render-ai-only' : 'vercel-serverless',
    policy,
    resources: taRuntimeProvider.sampleResources(),
    queues: {
      ai: aiPriorityQueue.getSnapshot(),
      crawl: crawlPriorityQueue.getSnapshot(),
    },
    chatJobs: getChatJobStoreStats(),
    breakers: getProviderBreakerSnapshots(),
    publicCache: getPublicCacheStats(),
    counters: getTrafficCountersSnapshot(),
    trackedClientCount: getTrackedClientCount(),
    clients: getTopTrackedClientsSafe(40),
    sync: {
      renderConfigured: Boolean(!isRender && taResolveRenderUrl()),
      renderReachable: isRender,
      renderOrigin: taResolveRenderUrl() || null,
      renderLatencyMs: isRender ? 0 : null,
    },
  };
}

function taMergeCounters(
  a: TrafficCounterTotals,
  b?: Partial<TrafficCounterTotals>
): TrafficCounterTotals {
  if (!b) return { ...a };
  return {
    totalRequests: a.totalRequests + (Number(b.totalRequests) || 0),
    rateLimited429: a.rateLimited429 + (Number(b.rateLimited429) || 0),
    busyShed503: a.busyShed503 + (Number(b.busyShed503) || 0),
    blocked403: a.blocked403 + (Number(b.blocked403) || 0),
    failoverSwitches: a.failoverSwitches + (Number(b.failoverSwitches) || 0),
  };
}

export async function handleAdminTrafficOverview(
  req: Request,
  res: Response
): Promise<void> {
  const auth = verifyTrafficAdminRequest(req);
  if (!auth.authenticated) {
    res.status(401).json({
      ok: false,
      error: 'Admin authentication required.',
      code: 'ADMIN_AUTH_REQUIRED',
    });
    return;
  }

  const local = taBuildLocalOverview();
  const skipRemote = String(req.query?.localOnly || '') === '1';

  if (!taRuntimeProvider.isRenderOnly() && !skipRemote) {
    const remote = await taProxyToRender({
      path: '/api/admin/traffic/overview?localOnly=1',
      method: 'GET',
      adminToken: auth.token,
      timeoutMs: 4500,
    });

    local.sync = {
      renderConfigured: remote.configured,
      renderReachable: remote.ok,
      renderOrigin: remote.origin,
      renderLatencyMs: remote.latencyMs,
      ...(remote.error ? { renderError: remote.error } : {}),
    };

    if (remote.ok && remote.data) {
      const remoteData = remote.data as Partial<TrafficOverviewPayload>;
      if (remoteData.resources) local.resources = remoteData.resources;
      if (remoteData.queues) local.queues = remoteData.queues;
      if (remoteData.chatJobs) local.chatJobs = remoteData.chatJobs;
      if (Array.isArray(remoteData.breakers) && remoteData.breakers.length > 0) {
        local.breakers = remoteData.breakers;
      }
      if (remoteData.counters) {
        local.counters = {
          sinceBoot: taMergeCounters(local.counters.sinceBoot, remoteData.counters.sinceBoot),
          last15Min: taMergeCounters(local.counters.last15Min, remoteData.counters.last15Min),
        };
      }
      if (Array.isArray(remoteData.clients) && remoteData.clients.length > 0) {
        const mergedMap = new Map<string, TrackedClientSummary>();
        for (const c of local.clients) mergedMap.set(c.clientKey, c);
        for (const rc of remoteData.clients) {
          const existing = mergedMap.get(rc.clientKey);
          if (!existing) {
            mergedMap.set(rc.clientKey, rc);
          } else {
            mergedMap.set(rc.clientKey, {
              ...existing,
              activeStreams: existing.activeStreams + rc.activeStreams,
              rpmLightUsed: existing.rpmLightUsed + rc.rpmLightUsed,
              rpmHeavyUsed: existing.rpmHeavyUsed + rc.rpmHeavyUsed,
              rpmCrawlUsed: existing.rpmCrawlUsed + rc.rpmCrawlUsed,
              dailyHeavyUsed: Math.max(existing.dailyHeavyUsed, rc.dailyHeavyUsed),
              totalRequests: existing.totalRequests + rc.totalRequests,
              rateLimitedCount: existing.rateLimitedCount + rc.rateLimitedCount,
              lastSeenAt:
                rc.lastSeenAt > existing.lastSeenAt ? rc.lastSeenAt : existing.lastSeenAt,
            });
          }
        }
        local.clients = Array.from(mergedMap.values()).slice(0, 50);
        local.trackedClientCount = Math.max(
          local.trackedClientCount,
          Number(remoteData.trackedClientCount) || 0,
          local.clients.length
        );
      }
    }
  }

  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json(local);
}

export async function handleAdminTrafficPolicyUpdate(
  req: Request,
  res: Response
): Promise<void> {
  const auth = verifyTrafficAdminRequest(req);
  if (!auth.authenticated) {
    res.status(401).json({
      ok: false,
      error: 'Admin authentication required.',
      code: 'ADMIN_AUTH_REQUIRED',
    });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  let candidate: Record<string, unknown> = body;
  if (typeof body.applyPreset === 'string') {
    const presetMode = body.applyPreset as TrafficMode;
    if (
      presetMode === 'normal' ||
      presetMode === 'high-traffic' ||
      presetMode === 'ai-maintenance'
    ) {
      candidate = {
        ...getTrafficModePresetPatch(presetMode),
        ...body,
        mode: presetMode,
      };
    }
  }

  const actorLabel =
    typeof auth.payload?.sub === 'string' && auth.payload.sub.trim()
      ? auth.payload.sub.trim().slice(0, 64)
      : 'admin';

  const validated = validateAndNormalizeTrafficPolicy(
    candidate,
    getActiveTrafficPolicy(),
    { updatedBy: actorLabel, strict: true }
  );

  if (!validated.ok) {
    res.status(400).json({
      ok: false,
      error: validated.errors.join(' '),
      errors: validated.errors,
      code: 'INVALID_TRAFFIC_POLICY',
    });
    return;
  }

  const applied = setActiveTrafficPolicy(validated.policy, {
    updatedBy: actorLabel,
  });

  const persistResult = await persistActiveTrafficPolicy(applied);

  let renderSync: {
    configured: boolean;
    synced: boolean;
    latencyMs: number | null;
    error?: string;
  } = {
    configured: false,
    synced: taRuntimeProvider.isRenderOnly(),
    latencyMs: taRuntimeProvider.isRenderOnly() ? 0 : null,
  };

  if (!taRuntimeProvider.isRenderOnly() && String(req.query?.noRelay || '') !== '1') {
    const remote = await taProxyToRender({
      path: '/api/admin/traffic/policy?noRelay=1',
      method: 'PUT',
      adminToken: auth.token,
      body: applied,
      timeoutMs: 5000,
    });
    renderSync = {
      configured: remote.configured,
      synced: remote.ok,
      latencyMs: remote.latencyMs,
      ...(remote.error ? { error: remote.error } : {}),
    };
  }

  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    ok: true,
    policy: applied,
    sync: {
      vercel: {
        ok: true,
        persisted: persistResult.persisted,
        storage: persistResult.storage,
        ...(persistResult.error ? { error: persistResult.error } : {}),
      },
      render: renderSync,
    },
  });
}

const TA_ALLOWED_ACTIONS = new Set([
  'cancel_job',
  'block_client',
  'unblock_client',
  'toggle_vip',
  'reset_limits',
  'clear_public_cache',
  'drain_queue',
]);

export async function handleAdminTrafficAction(
  req: Request,
  res: Response
): Promise<void> {
  const auth = verifyTrafficAdminRequest(req);
  if (!auth.authenticated) {
    res.status(401).json({
      ok: false,
      error: 'Admin authentication required.',
      code: 'ADMIN_AUTH_REQUIRED',
    });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const action = typeof body.action === 'string' ? body.action.trim() : '';
  if (!TA_ALLOWED_ACTIONS.has(action)) {
    res.status(400).json({
      ok: false,
      error: 'Unsupported traffic control action.',
      code: 'INVALID_TRAFFIC_ACTION',
    });
    return;
  }

  const actorLabel =
    typeof auth.payload?.sub === 'string' && auth.payload.sub.trim()
      ? auth.payload.sub.trim().slice(0, 64)
      : 'admin';

  let result: Record<string, unknown> = {};
  let shouldPersistPolicy = false;
  let shouldRelayToRender = false;

  if (action === 'cancel_job') {
    const jobId = typeof body.jobId === 'string' ? body.jobId.trim() : '';
    if (!jobId || jobId.length > 96) {
      res.status(400).json({ ok: false, error: 'Valid jobId is required.' });
      return;
    }
    const aiCancelled = aiPriorityQueue.cancelJob(jobId);
    const crawlCancelled = crawlPriorityQueue.cancelJob(jobId);
    const chatCancelled = Boolean(cancelChatJob(jobId));
    result = {
      jobId,
      cancelled: aiCancelled.found || crawlCancelled.found || chatCancelled,
      source: aiCancelled.found
        ? `ai:${aiCancelled.state}`
        : crawlCancelled.found
          ? `crawl:${crawlCancelled.state}`
          : chatCancelled
            ? 'chat-job-store'
            : 'not-found-locally',
    };
    shouldRelayToRender = true;
  } else if (action === 'block_client') {
    const clientKey =
      typeof body.clientKey === 'string' ? body.clientKey.trim().toLowerCase().slice(0, 128) : '';
    if (!clientKey) {
      res.status(400).json({ ok: false, error: 'clientKey is required.' });
      return;
    }
    if (clientKey === 'admin:root') {
      res.status(400).json({ ok: false, error: 'Cannot block admin identity.' });
      return;
    }
    const durationMin = Math.min(
      7 * 24 * 60,
      Math.max(1, Math.round(Number(body.durationMin) || 15))
    );
    const reason =
      typeof body.reason === 'string' && body.reason.trim()
        ? body.reason.trim().slice(0, 160)
        : undefined;
    const nowMs = Date.now();
    const policy = getActiveTrafficPolicy(nowMs);
    const nextBlocked = policy.blockedIdentifiers.filter(
      (b) => b.id.toLowerCase() !== clientKey
    );
    nextBlocked.unshift({
      id: clientKey,
      createdAt: nowMs,
      expiresAt: nowMs + durationMin * 60_000,
      ...(reason ? { reason } : {}),
    });
    const updated = setActiveTrafficPolicy(
      {
        blockedIdentifiers: nextBlocked.slice(0, TRAFFIC_POLICY_MAX_LIST_ENTRIES),
      },
      { updatedBy: actorLabel, nowMs }
    );
    shouldPersistPolicy = true;
    shouldRelayToRender = true;
    result = { clientKey, durationMin, policy: updated };
  } else if (action === 'unblock_client') {
    const clientKey =
      typeof body.clientKey === 'string' ? body.clientKey.trim().toLowerCase().slice(0, 128) : '';
    if (!clientKey) {
      res.status(400).json({ ok: false, error: 'clientKey is required.' });
      return;
    }
    const policy = getActiveTrafficPolicy();
    const nextBlocked = policy.blockedIdentifiers.filter(
      (b) => b.id.toLowerCase() !== clientKey
    );
    const updated = setActiveTrafficPolicy(
      { blockedIdentifiers: nextBlocked },
      { updatedBy: actorLabel }
    );
    shouldPersistPolicy = true;
    shouldRelayToRender = true;
    result = { clientKey, policy: updated };
  } else if (action === 'toggle_vip') {
    const clientKey =
      typeof body.clientKey === 'string' ? body.clientKey.trim().toLowerCase().slice(0, 128) : '';
    if (!clientKey) {
      res.status(400).json({ ok: false, error: 'clientKey is required.' });
      return;
    }
    const policy = getActiveTrafficPolicy();
    const exists = policy.vipIdentifiers.some((v) => v.toLowerCase() === clientKey);
    const nextVips = exists
      ? policy.vipIdentifiers.filter((v) => v.toLowerCase() !== clientKey)
      : [clientKey, ...policy.vipIdentifiers].slice(0, TRAFFIC_POLICY_MAX_LIST_ENTRIES);
    const updated = setActiveTrafficPolicy(
      { vipIdentifiers: nextVips },
      { updatedBy: actorLabel }
    );
    shouldPersistPolicy = true;
    shouldRelayToRender = true;
    result = { clientKey, isVip: !exists, policy: updated };
  } else if (action === 'reset_limits') {
    const clientKey =
      typeof body.clientKey === 'string' && body.clientKey.trim()
        ? body.clientKey.trim()
        : undefined;
    const count = resetTrafficClientLimits(clientKey);
    shouldRelayToRender = true;
    result = { resetCount: count, ...(clientKey ? { clientKey } : {}) };
  } else if (action === 'clear_public_cache') {
    const cleared = clearPublicCache();
    result = { clearedEntries: cleared };
  } else if (action === 'drain_queue') {
    const target = typeof body.queue === 'string' ? body.queue.trim().toLowerCase() : 'all';
    const drainedAi = target === 'crawl' ? 0 : aiPriorityQueue.drainWaitingQueue();
    const drainedCrawl = target === 'ai' ? 0 : crawlPriorityQueue.drainWaitingQueue();
    shouldRelayToRender = true;
    result = { drainedAi, drainedCrawl, totalDrained: drainedAi + drainedCrawl };
  }

  let persisted = false;
  if (shouldPersistPolicy) {
    const pRes = await persistActiveTrafficPolicy(getActiveTrafficPolicy());
    persisted = pRes.persisted;
  }

  let renderSynced = taRuntimeProvider.isRenderOnly();
  let renderError: string | undefined;
  if (
    shouldRelayToRender &&
    !taRuntimeProvider.isRenderOnly() &&
    String(req.query?.noRelay || '') !== '1'
  ) {
    const remote = await taProxyToRender({
      path: '/api/admin/traffic/actions?noRelay=1',
      method: 'POST',
      adminToken: auth.token,
      body,
      timeoutMs: 5000,
    });
    renderSynced = remote.ok;
    if (!remote.ok && remote.configured) {
      renderError = remote.error;
    }
    if (action === 'cancel_job' && remote.ok && remote.data?.result) {
      const remoteResult = remote.data.result as { cancelled?: boolean };
      if (remoteResult.cancelled) {
        result.cancelled = true;
        result.remoteCancelled = true;
      }
    }
    if (action === 'drain_queue' && remote.ok && remote.data?.result) {
      const remoteResult = remote.data.result as {
        drainedAi?: number;
        drainedCrawl?: number;
      };
      result.drainedAi = (Number(result.drainedAi) || 0) + (Number(remoteResult.drainedAi) || 0);
      result.drainedCrawl =
        (Number(result.drainedCrawl) || 0) + (Number(remoteResult.drainedCrawl) || 0);
      result.totalDrained =
        (Number(result.drainedAi) || 0) + (Number(result.drainedCrawl) || 0);
    }
  }

  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    ok: true,
    action,
    result,
    policy: getActiveTrafficPolicy(),
    sync: {
      persisted,
      renderSynced,
      ...(renderError ? { renderError } : {}),
    },
  });
}

/**
 * Shared Express middleware dispatcher for `/api/admin/traffic/*` routes
 * so both Vercel and Render mount the endpoints without hand-editing `api/index.ts`.
 */
export function handleTrafficAdminRouteMiddleware(
  req: Request,
  res: Response
): boolean {
  const path = (req.path || req.originalUrl || '').split('?')[0].replace(/\/+$/, '');
  if (!path.startsWith('/api/admin/traffic')) {
    return false;
  }

  const method = (req.method || 'GET').toUpperCase();

  const runAsync = (handler: () => Promise<void>) => {
    void handler().catch((err) => {
      if (!res.headersSent) {
        res.status(500).json({
          ok: false,
          error: taSanitizeRemoteError(err),
          code: 'TRAFFIC_ADMIN_ERROR',
        });
      }
    });
  };

  if (typeof res.setHeader === 'function') {
    res.setHeader('Cache-Control', 'no-store');
  }

  const auth = verifyTrafficAdminRequest(req);
  if (!auth.authenticated) {
    res.status(401).json({
      ok: false,
      error: 'Admin authentication required.',
      code: 'ADMIN_AUTH_REQUIRED',
    });
    return true;
  }

  if (path === '/api/admin/traffic/overview' && method === 'GET') {
    runAsync(() => handleAdminTrafficOverview(req, res));
    return true;
  }

  if (path === '/api/admin/traffic/policy' && method === 'GET') {
    res.status(200).json({ ok: true, policy: getActiveTrafficPolicy() });
    return true;
  }

  if (path === '/api/admin/traffic/policy' && method === 'PUT') {
    runAsync(() => handleAdminTrafficPolicyUpdate(req, res));
    return true;
  }

  if (path === '/api/admin/traffic/actions' && method === 'POST') {
    runAsync(() => handleAdminTrafficAction(req, res));
    return true;
  }

  res.status(405).json({
    ok: false,
    error: 'Method not allowed for traffic control endpoint.',
    code: 'METHOD_NOT_ALLOWED',
  });
  return true;
}
