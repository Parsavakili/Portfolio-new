import type { Request, Response } from 'express';
import { setBoundedMap } from '../boundedMap';
import { htMaskSecretsDeep } from './masking';
import { htProbeRenderBranch } from './renderProbes';
import {
  htProbeCommsBranch,
  htProbeDatabaseBranch,
  htProbeVercelServerBranch,
  htWorstStatus,
} from './vercelProbes';
import type {
  HealthTreeApiResponse,
  HealthTreeMode,
  HealthTreeNode,
  HealthTreeRuntimeContext,
  HealthTreeScope,
  HealthTreeSummaryCounts,
} from './types';

function htParseScope(raw: unknown): HealthTreeScope {
  if (raw === 'vercel' || raw === 'render' || raw === 'auto') return raw;
  return 'auto';
}

function htParseMode(raw: unknown): HealthTreeMode {
  return raw === 'deep' ? 'deep' : 'quick';
}

function htCollectLeafSummary(nodes: readonly HealthTreeNode[]): HealthTreeSummaryCounts {
  const counts: HealthTreeSummaryCounts = {
    healthy: 0,
    degraded: 0,
    warning: 0,
    error: 0,
    unconfigured: 0,
    total: 0,
  };

  const walk = (node: HealthTreeNode) => {
    if (!node.children || node.children.length === 0) {
      counts.total += 1;
      counts[node.status] += 1;
      return;
    }
    for (const child of node.children) {
      walk(child);
    }
  };

  for (const n of nodes) walk(n);
  return counts;
}

export function htComputeOverallScore(summary: HealthTreeSummaryCounts): number {
  if (summary.total === 0) return 100;
  const weighted =
    summary.healthy * 100 +
    summary.degraded * 72 +
    summary.warning * 65 +
    summary.unconfigured * 75 +
    summary.error * 10;
  return Math.max(0, Math.min(100, Math.round(weighted / summary.total)));
}

const QUICK_SCAN_CACHE_TTL_MS = 10_000;
const quickScanCache = new Map<
  string,
  { payload: HealthTreeApiResponse; cachedAt: number }
>();

export function resetHealthTreeQuickCacheForTests(): void {
  quickScanCache.clear();
}

function htParseRefreshFlag(raw: unknown): boolean {
  return raw === '1' || raw === 'true' || raw === true || raw === 1;
}

async function htWithBranchTimeout<T>(
  label: string,
  timeoutMs: number,
  run: () => Promise<T>
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      run(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label} probe timed out after ${timeoutMs}ms`)),
          timeoutMs
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function htFallbackBranchNode(
  id: string,
  branch: HealthTreeNode['branch'],
  labelEn: string,
  labelFa: string,
  err: unknown
): HealthTreeNode {
  const msg = err instanceof Error ? err.message : String(err);
  return {
    id,
    labelEn,
    labelFa,
    branch,
    status: 'warning',
    probeType: 'quick',
    latencyMs: null,
    summaryEn: `Probe isolated after failure/timeout: ${msg}`,
    summaryFa: `به‌دلیل خطا یا پایان زمان ایزوله شد: ${msg}`,
    causeEn: msg,
    causeFa: msg,
  };
}

export async function handleHealthTreeRequest(
  req: Request,
  res: Response,
  ctx: HealthTreeRuntimeContext
): Promise<void> {
  const startedAt = Date.now();
  const q = (req.query ?? {}) as Record<string, unknown>;
  const b = ((req.body ?? {}) as Record<string, unknown>) || {};
  const scope = htParseScope(q.scope ?? b.scope);
  const mode = htParseMode(q.mode ?? b.mode);
  const forceRefresh = htParseRefreshFlag(q.refresh ?? b.refresh);
  const rawNodeId = q.nodeId ?? b.nodeId;
  const nodeId = typeof rawNodeId === 'string' && rawNodeId.trim() ? rawNodeId.trim() : undefined;

  const runtimeLabel: HealthTreeApiResponse['runtime'] = ctx.aiOnly
    ? 'render'
    : process.env.VERCEL
      ? 'vercel'
      : 'local';

  const cacheKey = `${runtimeLabel}|${scope}|${nodeId ?? ''}`;
  if (mode === 'quick' && !forceRefresh) {
    const hit = quickScanCache.get(cacheKey);
    if (hit && Date.now() - hit.cachedAt < QUICK_SCAN_CACHE_TTL_MS) {
      res.json(
        htMaskSecretsDeep({
          ...hit.payload,
          cached: true,
          scanDurationMs: Math.max(0, Date.now() - startedAt),
        })
      );
      return;
    }
  }

  const includeVercelAndDb =
    scope === 'vercel' || (scope === 'auto' && !ctx.aiOnly);
  const hasRenderUrl = Boolean(
    (process.env.VITE_LONG_AI_API_URL || process.env.LONG_AI_API_URL || '').trim()
  );
  const includeRender =
    scope === 'render' ||
    (scope === 'auto' && (ctx.aiOnly || !process.env.VERCEL || hasRenderUrl));

  const branchTimeoutMs = mode === 'deep' ? 14000 : 2500;
  const tasks: Array<{
    key: 'vercel' | 'db' | 'comms' | 'render';
    promise: Promise<HealthTreeNode | { branchNode: HealthTreeNode; telemetry: HealthTreeApiResponse['renderTelemetry'] }>;
  }> = [];

  if (includeVercelAndDb) {
    tasks.push(
      {
        key: 'vercel',
        promise: htWithBranchTimeout('Vercel Server', branchTimeoutMs, () =>
          htProbeVercelServerBranch(mode, ctx, nodeId)
        ),
      },
      {
        key: 'db',
        promise: htWithBranchTimeout('Database', branchTimeoutMs, () =>
          htProbeDatabaseBranch(mode, ctx, nodeId)
        ),
      },
      {
        key: 'comms',
        promise: htWithBranchTimeout('Comms', branchTimeoutMs, () =>
          htProbeCommsBranch(mode, ctx, nodeId)
        ),
      }
    );
  }

  if (includeRender) {
    tasks.push({
      key: 'render',
      promise: htWithBranchTimeout('Render AI & Spider', branchTimeoutMs, () =>
        htProbeRenderBranch(mode, nodeId, ctx.aiOnly)
      ),
    });
  }

  const settled = await Promise.allSettled(tasks.map((t) => t.promise));
  const nodes: HealthTreeNode[] = [];
  let renderTelemetry: HealthTreeApiResponse['renderTelemetry'];

  for (let i = 0; i < tasks.length; i += 1) {
    const task = tasks[i]!;
    const result = settled[i]!;
    if (result.status === 'fulfilled') {
      if (task.key === 'render') {
        const renderRes = result.value as {
          branchNode: HealthTreeNode;
          telemetry: HealthTreeApiResponse['renderTelemetry'];
        };
        nodes.push(renderRes.branchNode);
        renderTelemetry = renderRes.telemetry;
      } else {
        nodes.push(result.value as HealthTreeNode);
      }
      continue;
    }

    if (task.key === 'vercel') {
      nodes.push(
        htFallbackBranchNode(
          'vercel-branch',
          'vercel',
          'Vercel Frontend & Direct APIs',
          'فرانت‌اند و APIهای مستقیم Vercel',
          result.reason
        )
      );
    } else if (task.key === 'db') {
      nodes.push(
        htFallbackBranchNode(
          'database-branch',
          'database',
          'Database & Firebase Firestore',
          'دیتابیس و Firebase Firestore',
          result.reason
        )
      );
    } else if (task.key === 'comms') {
      nodes.push(
        htFallbackBranchNode(
          'comms-branch',
          'comms',
          'Notifications, SMTP & Webhooks',
          'اعلان‌ها، ایمیل SMTP و وب‌هوک',
          result.reason
        )
      );
    } else {
      nodes.push(
        htFallbackBranchNode(
          'render-branch',
          'render',
          'Render AI & Spider Backend',
          'سرور AI و خزنده Render',
          result.reason
        )
      );
    }
  }

  const summary = htCollectLeafSummary(nodes);
  const overallStatus = htWorstStatus(nodes.map((n) => n.status));
  const score = htComputeOverallScore(summary);
  const scanDurationMs = Math.max(0, Date.now() - startedAt);

  const payload: HealthTreeApiResponse = {
    ok: overallStatus !== 'error',
    generatedAt: new Date().toISOString(),
    runtime: runtimeLabel,
    scope,
    mode,
    overallStatus,
    score,
    scanDurationMs,
    cached: false,
    summary,
    ...(renderTelemetry ? { renderTelemetry } : {}),
    nodes,
  };

  const maskedPayload = htMaskSecretsDeep(payload);
  if (mode === 'quick') {
    const now = Date.now();
    setBoundedMap(
      quickScanCache,
      cacheKey,
      { payload: maskedPayload, cachedAt: now },
      {
        maxEntries: 24,
        isExpired: (entry) => now - entry.cachedAt >= QUICK_SCAN_CACHE_TTL_MS,
      }
    );
  }

  res.json(maskedPayload);
}
