import React from 'react';
import { Activity, Server, ShieldAlert } from 'lucide-react';
import { HealthNodeInspector } from './HealthNodeInspector';
import { HealthTreeExplorer } from './HealthTreeExplorer';
import { HealthTreeToolbar } from './HealthTreeToolbar';
import { HealthTreeVisualMap } from './HealthTreeVisualMap';
import { useSiteHealthTree } from './useSiteHealthTree';

export interface SiteHealthTreePanelProps {
  isFa: boolean;
}

export const SiteHealthTreePanel: React.FC<SiteHealthTreePanelProps> = ({ isFa }) => {
  const {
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
  } = useSiteHealthTree();

  const overallStatus = rootNode?.status ?? 'healthy';
  const ramDanger =
    renderTelemetry?.state === 'critical' || renderTelemetry?.state === 'shedding';

  return (
    <div data-testid="site-health-tree-panel" className="min-w-0 space-y-4">
      <HealthTreeToolbar
        isFa={isFa}
        mode={mode}
        loading={loading}
        hasRoot={Boolean(rootNode)}
        overallStatus={overallStatus}
        score={score}
        summary={summary}
        scanDurationMs={scanDurationMs}
        cachedResponse={cachedResponse}
        lastUpdatedAt={lastUpdatedAt}
        autoRefresh={autoRefresh}
        onToggleAutoRefresh={setAutoRefresh}
        filter={filter}
        onFilterChange={setFilter}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        onQuickRefresh={() => void runScan('quick', { refresh: true })}
        onDeepScan={() => void runScan('deep', { refresh: true })}
        onExpandAll={expandAll}
        onCollapseAll={collapseAll}
        onExportJson={exportFullTreeJson}
      />

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span className="break-words">{error}</span>
        </div>
      )}

      {/* Compact Render 512 MiB Meter */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/12 bg-[#040915]/95 px-3.5 py-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <Server className="h-3.5 w-3.5 text-cyan-300" />
          <span>
            {isFa
              ? 'منابع Render (512 MiB)'
              : 'Render Resource Guard (512 MiB)'}
          </span>
          <span dir="ltr" className="rounded border border-cyan-400/30 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-xs text-cyan-200">
            {routingMode}
          </span>
        </div>

        {renderTelemetry ? (
          <div className="flex min-w-[220px] flex-1 flex-wrap items-center justify-end gap-3">
            <span dir="ltr" className="font-mono text-xs text-slate-300">
              RSS {renderTelemetry.rssMb}/{renderTelemetry.rssLimitMb} MiB ({renderTelemetry.rssPercent}%) · Lag {renderTelemetry.eventLoopLagMs}ms · AI {renderTelemetry.activeAiStreams}/{renderTelemetry.maxAiStreams} · Crawl {renderTelemetry.activeCrawls}/{renderTelemetry.maxCrawls}
            </span>
            <div className="h-2 w-28 overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full transition-all ${
                  ramDanger
                    ? 'bg-rose-400'
                    : renderTelemetry.state === 'warning'
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
                }`}
                style={{ width: `${Math.min(100, Math.max(4, renderTelemetry.rssPercent))}%` }}
              />
            </div>
          </div>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
            <Activity className="h-3.5 w-3.5" />
            <span>
              {renderBaseConfigured
                ? isFa
                  ? 'در انتظار متریک Render...'
                  : 'Waiting for Render telemetry...'
                : isFa
                  ? 'Render متصل نیست (مسیر هم‌دامنه فعال).'
                  : 'Same-origin Vercel runtime active.'}
            </span>
          </span>
        )}
      </div>

      {/* Default Master-Detail Tree Explorer OR Full-Width Visual Map */}
      {viewMode === 'explorer' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.9fr)] lg:items-start">
          <HealthTreeExplorer
            rootNode={rootNode}
            isFa={isFa}
            filter={filter}
            searchQuery={searchQuery}
            expandedIds={expandedIds}
            selectedNodeId={selectedNodeId}
            onSelect={setSelectedNodeId}
            onToggleExpand={toggleExpand}
          />
          <HealthNodeInspector
            node={selectedNode}
            isFa={isFa}
            retesting={Boolean(selectedNode && retestingNodeId === selectedNode.id)}
            onRetestNode={(id) => void retestNode(id)}
          />
        </div>
      ) : (
        <div className="min-w-0 max-w-full space-y-4">
          <HealthTreeVisualMap
            rootNode={rootNode}
            isFa={isFa}
            filter={filter}
            expandedIds={expandedIds}
            selectedNodeId={selectedNodeId}
            onSelect={setSelectedNodeId}
            onToggleExpand={toggleExpand}
          />
          <HealthNodeInspector
            node={selectedNode}
            isFa={isFa}
            retesting={Boolean(selectedNode && retestingNodeId === selectedNode.id)}
            onRetestNode={(id) => void retestNode(id)}
          />
        </div>
      )}
    </div>
  );
};
