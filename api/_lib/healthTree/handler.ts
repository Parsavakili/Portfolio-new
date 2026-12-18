import type { Request, Response } from 'express';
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

export async function handleHealthTreeRequest(
  req: Request,
  res: Response,
  ctx: HealthTreeRuntimeContext
): Promise<void> {
  const q = (req.query ?? {}) as Record<string, unknown>;
  const b = ((req.body ?? {}) as Record<string, unknown>) || {};
  const scope = htParseScope(q.scope ?? b.scope);
  const mode = htParseMode(q.mode ?? b.mode);
  const rawNodeId = q.nodeId ?? b.nodeId;
  const nodeId = typeof rawNodeId === 'string' && rawNodeId.trim() ? rawNodeId.trim() : undefined;

  const runtimeLabel: HealthTreeApiResponse['runtime'] = ctx.aiOnly
    ? 'render'
    : process.env.VERCEL
      ? 'vercel'
      : 'local';

  const includeVercelAndDb =
    scope === 'vercel' || (scope === 'auto' && !ctx.aiOnly);
  const hasRenderUrl = Boolean(
    (process.env.VITE_LONG_AI_API_URL || process.env.LONG_AI_API_URL || '').trim()
  );
  const includeRender =
    scope === 'render' ||
    (scope === 'auto' && (ctx.aiOnly || !process.env.VERCEL || hasRenderUrl));

  const nodes: HealthTreeNode[] = [];
  let renderTelemetry: HealthTreeApiResponse['renderTelemetry'];

  if (includeVercelAndDb) {
    const [vercelBranch, dbBranch, commsBranch] = await Promise.all([
      htProbeVercelServerBranch(mode, ctx, nodeId),
      htProbeDatabaseBranch(mode, ctx, nodeId),
      htProbeCommsBranch(mode, ctx, nodeId),
    ]);
    nodes.push(vercelBranch, dbBranch, commsBranch);
  }

  if (includeRender) {
    const renderRes = await htProbeRenderBranch(mode, nodeId);
    nodes.push(renderRes.branchNode);
    renderTelemetry = renderRes.telemetry;
  }

  const summary = htCollectLeafSummary(nodes);
  const overallStatus = htWorstStatus(nodes.map((n) => n.status));
  const score = htComputeOverallScore(summary);

  const payload: HealthTreeApiResponse = {
    ok: overallStatus !== 'error',
    generatedAt: new Date().toISOString(),
    runtime: runtimeLabel,
    scope,
    mode,
    overallStatus,
    score,
    summary,
    ...(renderTelemetry ? { renderTelemetry } : {}),
    nodes,
  };

  res.json(htMaskSecretsDeep(payload));
}
