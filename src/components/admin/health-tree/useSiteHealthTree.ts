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
  type HealthTreeViewMode,
} from './types';
import { fetchHealthTreeFromOrigin, runBrowserAndEdgeProbes } from './browserProbes';
import {
  collectAllExpandableIds,
  collectDefaultExpandedIds,
  findNodeById,
  pickFirstIssueNodeId,
} from './treeHelpers';

const HEALTH_TREE_SWR_TTL_MS = 20_000;
let healthTreeSwrCache: {
  rootNode: HealthTreeNode;
  renderTelemetry: HealthTreeRenderTelemetry | null;
  renderBaseConfigured: boolean;
  lastUpdatedAt: string;
  scanDurationMs: number | null;
  mode: HealthTreeMode;
  cachedAt: number;
} | null = null;

function buildRenderFallbackBranch(renderBase: string, reason: string): HealthTreeNode {
  const masked = maskSecretsClientString(reason);
  return {
    id: 'render-branch',
    labelEn: 'Render AI & Spider Backend',
    labelFa: 'سرور AI و خزنده Render',
    branch: 'render',
    status: 'error',
    latencyMs: null,
    summaryEn: `Failed to fetch diagnostics from ${renderBase} (${masked}).`,
    summaryFa: `دریافت وضعیت از ${renderBase} ناموفق بود (${masked}).`,
    causeEn: masked,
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
        summaryEn: masked,
        summaryFa: masked,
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

  const freshCache =
    healthTreeSwrCache && Date.now() - healthTreeSwrCache.cachedAt < HEALTH_TREE_SWR_TTL_MS
      ? healthTreeSwrCache
      : null;

  const [mode, setMode] = useState<HealthTreeMode>(freshCache?.mode ?? 'quick');
  const [filter, setFilter] = useState<HealthTreeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<HealthTreeViewMode>('explorer');
  const [loading, setLoading] = useState(false);
  const [retestingNodeId, setRetestingNodeId] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rootNode, setRootNode] = useState<HealthTreeNode | null>(freshCache?.rootNode ?? null);
  const [renderTelemetry, setRenderTelemetry] = useState<HealthTreeRenderTelemetry | null>(
    freshCache?.renderTelemetry ?? null
  );
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(
    freshCache?.lastUpdatedAt ?? null
  );
  const [scanDurationMs, setScanDurationMs] = useState<number | null>(
    freshCache?.scanDurationMs ?? null
  );
  const [cachedResponse, setCachedResponse] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(() =>
    freshCache ? pickFirstIssueNodeId(freshCache.rootNode) : null
  );
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() =>
    freshCache ? collectDefaultExpandedIds(freshCache.rootNode) : new Set(['platform-root'])
  );
  const [renderBaseConfigured, setRenderBaseConfigured] = useState(
    freshCache?.renderBaseConfigured ?? false
  );

  const activeAbortRef = useRef<AbortController | null>(null);

  const assembleRoot = useCallback(
    (branches: HealthTreeNode[], scanMode: HealthTreeMode): HealthTreeNode => {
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
    },
    [routingMode]
  );

  const runScan = useCallback(
    async (scanMode: HealthTreeMode, opts?: { refresh?: boolean }) => {
      activeAbortRef.current?.abort();
      const controller = new AbortController();
      activeAbortRef.current = controller;
      const started = performance.now();

      setMode(scanMode);
      setLoading(true);
      setError(null);

      try {
        const [browserResult, primaryRes] = await Promise.all([
          runBrowserAndEdgeProbes(controller.signal),
          fetchHealthTreeFromOrigin({
            scope: 'auto',
            mode: scanMode,
            refresh: opts?.refresh,
            sessionToken,
            signal: controller.signal,
          }),
        ]);
        if (controller.signal.aborted) return;

        const hasRenderBase = Boolean(browserResult.renderBase);
        setRenderBaseConfigured(hasRenderBase);

        const vercelAndDbBranches: HealthTreeNode[] = [];
        let localRenderBranch: HealthTreeNode | null = null;
        let telemetryCandidate: HealthTreeRenderTelemetry | null =
          browserResult.renderEdgeTelemetry ?? null;
        let anyCached = false;

        if (primaryRes.ok && primaryRes.data) {
          anyCached = Boolean(primaryRes.data.cached);
          for (const node of primaryRes.data.nodes) {
            if (node.branch === 'render') localRenderBranch = node;
            else vercelAndDbBranches.push(node);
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
            refresh: opts?.refresh,
            sessionToken,
            signal: controller.signal,
          });
          if (controller.signal.aborted) return;
          if (remoteRender.ok && remoteRender.data) {
            anyCached = anyCached || Boolean(remoteRender.data.cached);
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
        const nowIso = new Date().toISOString();
        const elapsedMs = Math.max(1, Math.round(performance.now() - started));

        healthTreeSwrCache = {
          rootNode: mergedRoot,
          renderTelemetry: telemetryCandidate,
          renderBaseConfigured: hasRenderBase,
          lastUpdatedAt: nowIso,
          scanDurationMs: elapsedMs,
          mode: scanMode,
          cachedAt: Date.now(),
        };

        setRootNode(mergedRoot);
        setRenderTelemetry(telemetryCandidate);
        setLastUpdatedAt(nowIso);
        setScanDurationMs(elapsedMs);
        setCachedResponse(anyCached);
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
          await runScan(nodeId === 'platform-root' ? 'deep' : mode, { refresh: true });
          return;
        }
        const browserRes = await runBrowserAndEdgeProbes();
        const isRenderTarget =
          nodeId.startsWith('render') || nodeId.startsWith('model:') || nodeId === 'bridge-admin-sync';
        const targetBase = isRenderTarget && browserRes.renderBase ? browserRes.renderBase : undefined;
        const res = await fetchHealthTreeFromOrigin({
          baseUrl: targetBase,
          scope: isRenderTarget ? 'render' : 'vercel',
          mode: 'deep',
          nodeId,
          refresh: true,
          method: 'POST',
          sessionToken,
        });
        if (!res.ok || !res.data) {
          setError(res.error || `Re-test failed (${res.status})`);
          return;
        }
        const replacementBranches = new Map<string, HealthTreeNode>();
        for (const branch of res.data.nodes) replacementBranches.set(branch.id, branch);
        if (res.data.renderTelemetry) setRenderTelemetry(res.data.renderTelemetry);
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
    const isFresh =
      healthTreeSwrCache !== null &&
      Date.now() - healthTreeSwrCache.cachedAt < HEALTH_TREE_SWR_TTL_MS;
    if (!isFresh) {
      void runScan('quick');
    }
    return () => {
      activeAbortRef.current?.abort();
    };
  }, [runScan]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      void runScan(mode, { refresh: true });
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, mode, runScan]);

  const summary = useMemo(() => countLeafHealthNodes(rootNode?.children ?? []), [rootNode]);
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

  const expandAll = useCallback(() => setExpandedIds(collectAllExpandableIds(rootNode)), [rootNode]);
  const collapseAll = useCallback(() => setExpandedIds(new Set(['platform-root'])), []);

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
    const blob = new Blob([JSON.stringify(sanitized, null, 2)], { type: 'application/json' });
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
    searchQuery,
    setSearchQuery,
    viewMode,
    setViewMode,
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
    scanDurationMs,
    cachedResponse,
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
