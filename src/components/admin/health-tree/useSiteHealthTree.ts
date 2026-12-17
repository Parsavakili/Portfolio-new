import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSiteSettingsStore } from '../../../store/useSiteSettingsStore';
import {
  computeOverallHealthScore,
  countLeafHealthNodes,
  maskSecretsClientDeep,
  maskSecretsClientString,
  worstHealthStatus,
  type FullHealthTreeSnapshot,
  type HealthTreeFilter,
  type HealthTreeMode,
  type HealthTreeNode,
  type HealthTreeRenderTelemetry,
} from './types';
import { fetchHealthTreeFromOrigin, runBrowserAndEdgeProbes } from './browserProbes';

function findNodeById(node: HealthTreeNode | null, id: string | null): HealthTreeNode | null {
  if (!node || !id) return null;
  if (node.id === id) return node;
  for (const child of node.children ?? []) {
    const found = findNodeById(child, id);
    if (found) return found;
  }
  return null;
}

function collectDefaultExpandedIds(node: HealthTreeNode): Set<string> {
  const expanded = new Set<string>([node.id]);
  const walk = (current: HealthTreeNode) => {
    if (!current.children || current.children.length === 0) return;
    const hasIssue =
      current.status === 'error' ||
      current.status === 'warning' ||
      current.status === 'degraded' ||
      current.children.some(
        (c) => c.status === 'error' || c.status === 'warning' || c.status === 'degraded'
      );
    if (current.id === 'platform-root' || hasIssue) {
      expanded.add(current.id);
    }
    for (const child of current.children) walk(child);
  };
  walk(node);
  return expanded;
}

function collectAllExpandableIds(node: HealthTreeNode | null): Set<string> {
  const out = new Set<string>();
  if (!node) return out;
  const walk = (current: HealthTreeNode) => {
    if (current.children && current.children.length > 0) {
      out.add(current.id);
      for (const child of current.children) walk(child);
    }
  };
  walk(node);
  return out;
}

function pickFirstIssueNodeId(root: HealthTreeNode): string {
  const leaves: HealthTreeNode[] = [];
  const walk = (n: HealthTreeNode) => {
    if (!n.children || n.children.length === 0) {
      leaves.push(n);
      return;
    }
    for (const c of n.children) walk(c);
  };
  walk(root);
  const firstErr = leaves.find((l) => l.status === 'error');
  if (firstErr) return firstErr.id;
  const firstWarn = leaves.find((l) => l.status === 'warning' || l.status === 'degraded');
  if (firstWarn) return firstWarn.id;
  return root.id;
}

function buildRenderFallbackBranch(renderBase: string, reason: string): HealthTreeNode {
  return {
    id: 'render-branch',
    labelEn: 'Render AI & Spider Backend',
    labelFa: 'سرور AI و خزنده Render',
    branch: 'render',
    status: 'error',
    latencyMs: null,
    summaryEn: `Failed to fetch diagnostics from ${renderBase} (${maskSecretsClientString(reason)}).`,
    summaryFa: `دریافت وضعیت از ${renderBase} ناموفق بود (${maskSecretsClientString(reason)}).`,
    causeEn: maskSecretsClientString(reason),
    causeFa: 'سرور Render خاموش/در حال بیدار شدن است یا ALLOWED_ORIGINS اجازه دسترسی CORS نداد.',
    fixStepsEn: [
      'Ensure Render service is awake and ALLOWED_ORIGINS includes this frontend origin.',
      'Check SESSION_SECRET matches between Vercel and Render if admin token is rejected (401).',
    ],
    fixStepsFa: [
      'از روشن بودن سرویس Render و ثبت آدرس سایت در ALLOWED_ORIGINS مطمئن شوید.',
      'در صورت دریافت خطای 401، یکسان بودن SESSION_SECRET بین Vercel و Render را بررسی کنید.',
    ],
    children: [
      {
        id: 'render-runtime',
        labelEn: 'Render AI Service Reachability',
        labelFa: 'دسترسی‌پذیری سرویس Render AI',
        branch: 'render',
        status: 'error',
        latencyMs: null,
        summaryEn: maskSecretsClientString(reason),
        summaryFa: maskSecretsClientString(reason),
      },
    ],
  };
}

function buildRenderUnconfiguredBranch(): HealthTreeNode {
  return {
    id: 'render-branch',
    labelEn: 'Render AI & Spider Backend',
    labelFa: 'سرور AI و خزنده Render',
    branch: 'render',
    status: 'unconfigured',
    latencyMs: null,
    summaryEn: 'Split Render AI backend is not configured (VITE_LONG_AI_API_URL unset).',
    summaryFa: 'سرور مجزای Render AI تنظیم نشده است (VITE_LONG_AI_API_URL خالی است).',
    causeEn: 'All AI and Spider traffic is currently routed directly to same-origin APIs.',
    causeFa: 'تمام درخواست‌های AI و خزنده فعلاً مستقیم به API هم‌دامنه ارسال می‌شوند.',
    fixStepsEn: ['Set VITE_LONG_AI_API_URL in Vercel to attach the Render AI & Spider node.'],
    fixStepsFa: ['برای اتصال نود Render، متغیر VITE_LONG_AI_API_URL را در Vercel تنظیم کنید.'],
  };
}

export function useSiteHealthTree() {
  const sessionToken = useSiteSettingsStore((s) => s.sessionToken);
  const routingMode = useSiteSettingsStore((s) => s.settings.aiRoutingMode);

  const [mode, setMode] = useState<HealthTreeMode>('quick');
  const [filter, setFilter] = useState<HealthTreeFilter>('all');
  const [loading, setLoading] = useState(false);
  const [retestingNodeId, setRetestingNodeId] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rootNode, setRootNode] = useState<HealthTreeNode | null>(null);
  const [renderTelemetry, setRenderTelemetry] = useState<HealthTreeRenderTelemetry | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set(['platform-root']));
  const [renderBaseConfigured, setRenderBaseConfigured] = useState(false);

  const activeAbortRef = useRef<AbortController | null>(null);

  const assembleRoot = useCallback((branches: HealthTreeNode[], scanMode: HealthTreeMode): HealthTreeNode => {
    const overallStatus = worstHealthStatus(branches.map((b) => b.status));
    const healthyCount = branches.filter((b) => b.status === 'healthy').length;
    return {
      id: 'platform-root',
      labelEn: "Parsa's Platform (parsavakili.ir)",
      labelFa: 'پلتفرم جامع پارسا (parsavakili.ir)',
      branch: 'root',
      status: overallStatus,
      latencyMs: null,
      summaryEn: `${healthyCount}/${branches.length} top-level systems healthy (${scanMode === 'deep' ? 'Deep live scan' : 'Quick 0-token scan'}).`,
      summaryFa: `${healthyCount} از ${branches.length} شاخه اصلی سالم است (${scanMode === 'deep' ? 'اسکن عمیق زنده' : 'اسکن سریع بدون توکن'}).`,
      metrics: {
        routingMode,
        branchesHealthy: healthyCount,
        branchesTotal: branches.length,
      },
      children: branches,
    };
  }, [routingMode]);

  const runScan = useCallback(
    async (scanMode: HealthTreeMode) => {
      activeAbortRef.current?.abort();
      const controller = new AbortController();
      activeAbortRef.current = controller;

      setMode(scanMode);
      setLoading(true);
      setError(null);

      try {
        const [browserResult, primaryRes] = await Promise.all([
          runBrowserAndEdgeProbes(controller.signal),
          fetchHealthTreeFromOrigin({
            scope: 'auto',
            mode: scanMode,
            sessionToken,
            signal: controller.signal,
          }),
        ]);

        if (controller.signal.aborted) return;

        setRenderBaseConfigured(Boolean(browserResult.renderBase));

        const vercelAndDbBranches: HealthTreeNode[] = [];
        let localRenderBranch: HealthTreeNode | null = null;
        let telemetryCandidate: HealthTreeRenderTelemetry | null =
          browserResult.renderEdgeTelemetry ?? null;

        if (primaryRes.ok && primaryRes.data) {
          for (const node of primaryRes.data.nodes) {
            if (node.branch === 'render') {
              localRenderBranch = node;
            } else {
              vercelAndDbBranches.push(node);
            }
          }
          if (primaryRes.data.renderTelemetry) {
            telemetryCandidate = primaryRes.data.renderTelemetry;
          }
        } else {
          vercelAndDbBranches.push({
            id: 'vercel-branch',
            labelEn: 'Vercel Frontend & Direct APIs',
            labelFa: 'فرانت‌اند و APIهای مستقیم Vercel',
            branch: 'vercel',
            status: 'error',
            latencyMs: null,
            summaryEn: `Admin health probe failed (${primaryRes.error || 'unknown'}).`,
            summaryFa: `پروب سرور اصلی با خطا مواجه شد (${primaryRes.error || 'unknown'}).`,
            causeEn: primaryRes.error || 'Unable to query /api/admin/health-tree.',
            causeFa: 'ارتباط با /api/admin/health-tree برقرار نشد.',
          });
        }

        let renderBranch: HealthTreeNode;
        if (browserResult.renderBase) {
          const remoteRender = await fetchHealthTreeFromOrigin({
            baseUrl: browserResult.renderBase,
            scope: 'render',
            mode: scanMode,
            sessionToken,
            signal: controller.signal,
          });
          if (controller.signal.aborted) return;

          if (remoteRender.ok && remoteRender.data) {
            renderBranch =
              remoteRender.data.nodes.find((n) => n.branch === 'render') ??
              remoteRender.data.nodes[0] ??
              buildRenderFallbackBranch(browserResult.renderBase, 'Empty Render tree response');
            if (remoteRender.data.renderTelemetry) {
              telemetryCandidate = remoteRender.data.renderTelemetry;
            }
          } else {
            renderBranch = buildRenderFallbackBranch(
              browserResult.renderBase,
              remoteRender.error || `HTTP ${remoteRender.status}`
            );
          }
        } else if (localRenderBranch) {
          renderBranch = localRenderBranch;
        } else {
          renderBranch = buildRenderUnconfiguredBranch();
        }

        const mergedRoot = assembleRoot(
          [browserResult.branchNode, ...vercelAndDbBranches, renderBranch],
          scanMode
        );
        setRootNode(mergedRoot);
        setRenderTelemetry(telemetryCandidate);
        setLastUpdatedAt(new Date().toISOString());
        setExpandedIds((prev) => {
          const auto = collectDefaultExpandedIds(mergedRoot);
          if (prev.size <= 1) return auto;
          const next = new Set(prev);
          for (const id of auto) next.add(id);
          return next;
        });
        setSelectedNodeId((prev) => {
          if (prev && findNodeById(mergedRoot, prev)) return prev;
          return pickFirstIssueNodeId(mergedRoot);
        });
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [assembleRoot, sessionToken]
  );

  const retestNode = useCallback(
    async (nodeId: string) => {
      if (!rootNode) return;
      setRetestingNodeId(nodeId);
      setError(null);
      try {
        if (nodeId.startsWith('browser') || nodeId === 'platform-root') {
          await runScan(nodeId === 'platform-root' ? 'deep' : mode);
          return;
        }

        const browserRes = await runBrowserAndEdgeProbes();
        const isRenderTarget =
          nodeId.startsWith('render') || nodeId.startsWith('model:');
        const targetBase = isRenderTarget && browserRes.renderBase ? browserRes.renderBase : undefined;

        const res = await fetchHealthTreeFromOrigin({
          baseUrl: targetBase,
          scope: isRenderTarget ? 'render' : 'vercel',
          mode: 'deep',
          nodeId,
          method: 'POST',
          sessionToken,
        });

        if (!res.ok || !res.data) {
          setError(res.error || `Re-test failed (${res.status})`);
          return;
        }

        const replacementBranches = new Map<string, HealthTreeNode>();
        for (const branch of res.data.nodes) {
          replacementBranches.set(branch.id, branch);
        }
        if (res.data.renderTelemetry) {
          setRenderTelemetry(res.data.renderTelemetry);
        }

        setRootNode((prev) => {
          if (!prev) return prev;
          const nextChildren = (prev.children ?? []).map(
            (branch) => replacementBranches.get(branch.id) ?? branch
          );
          return assembleRoot(nextChildren, mode);
        });
        setLastUpdatedAt(new Date().toISOString());
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setRetestingNodeId(null);
      }
    },
    [assembleRoot, mode, rootNode, runScan, sessionToken]
  );

  useEffect(() => {
    void runScan('quick');
    return () => {
      activeAbortRef.current?.abort();
    };
  }, [runScan]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      void runScan(mode);
    }, 30_000);
    return () => {
      window.clearInterval(timer);
    };
  }, [autoRefresh, mode, runScan]);

  const summary = useMemo(
    () =>
      countLeafHealthNodes(rootNode?.children ?? []),
    [rootNode]
  );

  const score = useMemo(() => computeOverallHealthScore(summary), [summary]);

  const selectedNode = useMemo(
    () => findNodeById(rootNode, selectedNodeId) ?? rootNode,
    [rootNode, selectedNodeId]
  );

  const toggleExpand = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const expandAll = useCallback(() => {
    setExpandedIds(collectAllExpandableIds(rootNode));
  }, [rootNode]);

  const collapseAll = useCallback(() => {
    setExpandedIds(new Set(['platform-root']));
  }, []);

  const exportFullTreeJson = useCallback(() => {
    if (!rootNode) return;
    const snapshot: FullHealthTreeSnapshot = {
      generatedAt: lastUpdatedAt ?? new Date().toISOString(),
      mode,
      routingMode,
      renderBaseConfigured,
      overallStatus: rootNode.status,
      score,
      summary,
      renderTelemetry,
      rootNode,
    };
    const sanitized = maskSecretsClientDeep(snapshot);
    const blob = new Blob([JSON.stringify(sanitized, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `site-health-tree-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [lastUpdatedAt, mode, renderBaseConfigured, renderTelemetry, rootNode, routingMode, score, summary]);

  return {
    mode,
    filter,
    setFilter,
    loading,
    retestingNodeId,
    autoRefresh,
    setAutoRefresh,
    error,
    rootNode,
    renderTelemetry,
    renderBaseConfigured,
    routingMode,
    lastUpdatedAt,
    summary,
    score,
    selectedNode,
    selectedNodeId,
    setSelectedNodeId,
    expandedIds,
    toggleExpand,
    expandAll,
    collapseAll,
    runScan,
    retestNode,
    exportFullTreeJson,
  };
}
