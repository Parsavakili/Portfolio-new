import React from 'react';
import {
  Activity,
  ChevronsDownUp,
  ChevronsUpDown,
  Download,
  RefreshCw,
  Server,
  ShieldAlert,
  Sparkles,
  Zap,
} from 'lucide-react';
import { HealthNodeInspector } from './HealthNodeInspector';
import { HealthTreeCanvas } from './HealthTreeCanvas';
import { STATUS_LABELS, type HealthTreeFilter } from './types';
import { useSiteHealthTree } from './useSiteHealthTree';

export interface SiteHealthTreePanelProps {
  isFa: boolean;
}

export const SiteHealthTreePanel: React.FC<SiteHealthTreePanelProps> = ({ isFa }) => {
  const {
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
  } = useSiteHealthTree();

  const overallStatus = rootNode?.status ?? 'healthy';
  const overallMeta = STATUS_LABELS[overallStatus];

  return (
    <div data-testid="site-health-tree-panel" className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/12 bg-[#040915]/95 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="health-scan-quick"
            disabled={loading}
            onClick={() => void runScan('quick')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'quick'
                ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100'
                : 'border-white/15 bg-white/[0.04] text-slate-200 hover:border-cyan-400/40'
            } disabled:opacity-50`}
          >
            <Zap className={`h-3.5 w-3.5 ${loading && mode === 'quick' ? 'animate-pulse' : ''}`} />
            <span>
              {isFa ? 'اسکن سریع کل سایت (۰ توکن)' : 'Quick Full-Site Scan (0 Tokens)'}
            </span>
          </button>

          <button
            type="button"
            data-testid="health-scan-deep"
            disabled={loading}
            onClick={() => void runScan('deep')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'deep'
                ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                : 'border-white/15 bg-white/[0.04] text-slate-200 hover:border-emerald-400/40'
            } disabled:opacity-50`}
          >
            <Sparkles className={`h-3.5 w-3.5 ${loading && mode === 'deep' ? 'animate-spin' : ''}`} />
            <span>
              {isFa
                ? 'اسکن عمیق (+ پینگ زنده AI و SMTP)'
                : 'Deep Scan (+ Live AI & SMTP Ping)'}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-slate-200">
            <input
              type="checkbox"
              data-testid="health-auto-refresh-toggle"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="accent-cyan-400"
            />
            <RefreshCw className={`h-3 w-3 ${autoRefresh ? 'text-cyan-300' : 'text-slate-400'}`} />
            <span>{isFa ? 'بروزرسانی خودکار (۳۰ ثانیه)' : 'Auto-Refresh (30s)'}</span>
          </label>

          <button
            type="button"
            data-testid="health-export-json"
            disabled={!rootNode}
            onClick={exportFullTreeJson}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-white/30 hover:text-white disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isFa ? 'خروجی JSON (بدون کلید)' : 'Export Full Tree JSON'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Score & Summary Banner */}
      <div className="grid gap-3 lg:grid-cols-[1.1fr_1.4fr]">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 bg-[#040915]/95 p-3.5">
          <div>
            <p className="typo-ui text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {isFa ? 'امتیاز سلامت کل پلتفرم' : 'Overall Platform Health Score'}
            </p>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="typo-hud font-mono text-2xl font-bold text-white">{score}/100</span>
              <span
                className={`typo-hud inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${overallMeta.badgeClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${overallMeta.dotClass}`} />
                {isFa ? overallMeta.fa : overallMeta.en}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              {isFa ? 'مسیریابی:' : 'Routing:'}{' '}
              <span className="typo-code font-mono text-cyan-300">{routingMode}</span>
              {lastUpdatedAt && (
                <>
                  {' · '}
                  {new Date(lastUpdatedAt).toLocaleTimeString()}
                </>
              )}
            </p>
          </div>

          <div className="typo-hud flex flex-wrap gap-1.5 text-[11px]">
            <span className="rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2 py-1 font-mono text-emerald-200">
              {summary.healthy} {isFa ? 'سالم' : 'pass'}
            </span>
            <span className="rounded-lg border border-amber-500/35 bg-amber-500/15 px-2 py-1 font-mono text-amber-200">
              {summary.warning + summary.degraded} {isFa ? 'هشدار' : 'warn'}
            </span>
            <span className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-2 py-1 font-mono text-rose-200">
              {summary.error} {isFa ? 'خطا' : 'error'}
            </span>
            <span className="rounded-lg border border-slate-500/40 bg-slate-600/20 px-2 py-1 font-mono text-slate-300">
              {summary.unconfigured} {isFa ? 'خالی' : 'unset'}
            </span>
          </div>
        </div>

        {/* Live Render Resource Guard Meter Strip */}
        <div className="flex flex-col justify-between gap-2 rounded-2xl border border-white/12 bg-[#040915]/95 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="typo-heading inline-flex items-center gap-1.5 text-xs font-semibold text-white">
              <Server className="h-3.5 w-3.5 text-cyan-300" />
              <span>
                {isFa ? 'سقف منابع سرور رایگان Render (512 MiB)' : 'Render Free Tier Resource Guard (512 MiB)'}
              </span>
            </span>
            <span className="typo-hud rounded-md border border-cyan-400/35 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-medium text-cyan-200">
              {isFa
                ? 'پشتیبان اضطراری Vercel Gemini آماده'
                : 'Vercel Gemini Failover Armed'}
            </span>
          </div>

          {renderTelemetry ? (
            <div className="space-y-1.5">
              <div className="typo-hud flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-300">
                <span>
                  RSS: {renderTelemetry.rssMb} / {renderTelemetry.rssLimitMb} MiB (
                  {renderTelemetry.rssPercent}%)
                </span>
                <span>
                  Lag: {renderTelemetry.eventLoopLagMs}ms · Streams:{' '}
                  {renderTelemetry.activeAiStreams}/{renderTelemetry.maxAiStreams} · Crawls:{' '}
                  {renderTelemetry.activeCrawls}/{renderTelemetry.maxCrawls}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full transition-all ${
                    renderTelemetry.state === 'critical'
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
            <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Activity className="h-3.5 w-3.5 text-slate-400" />
              <span>
                {renderBaseConfigured
                  ? isFa
                    ? 'در حال دریافت متریک لحظه‌ای از Render (اگر سرور در خواب باشد، اولین پینگ چند ثانیه زمان می‌برد).'
                    : 'Waiting for live Render telemetry (cold-started Free instances may take a few seconds).'
                  : isFa
                    ? 'سرور Render متصل نیست — تمام درخواست‌ها روی Vercel با سقف ۳.۵ مگابایت اجرا می‌شوند.'
                    : 'Render split endpoint is not configured — running via same-origin Vercel with 3.5 MB payload guard.'}
              </span>
            </p>
          )}
        </div>
      </div>

      {/* Filter & Tree Expand Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', en: 'All Nodes', fa: 'همه نودها' },
              { id: 'issues', en: 'Warnings + Errors', fa: 'هشدارها و خطاها' },
              { id: 'errors', en: 'Errors Only', fa: 'فقط خطاها' },
            ] as Array<{ id: HealthTreeFilter; en: string; fa: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`health-filter-${item.id}`}
              onClick={() => setFilter(item.id)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                filter === item.id
                  ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100'
                  : 'border-white/12 bg-white/[0.03] text-slate-300 hover:border-white/25'
              }`}
            >
              {isFa ? item.fa : item.en}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={expandAll}
            className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.03] px-2.5 py-1 text-[11px] text-slate-300 hover:border-white/25 hover:text-white"
          >
            <ChevronsUpDown className="h-3 w-3" />
            <span>{isFa ? 'باز کردن همه' : 'Expand All'}</span>
          </button>
          <button
            type="button"
            onClick={collapseAll}
            className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.03] px-2.5 py-1 text-[11px] text-slate-300 hover:border-white/25 hover:text-white"
          >
            <ChevronsDownUp className="h-3 w-3" />
            <span>{isFa ? 'بستن شاخه‌ها' : 'Collapse All'}</span>
          </button>
        </div>
      </div>

      {/* Interactive Tree + Inspector */}
      <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr] xl:items-start">
        <HealthTreeCanvas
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
    </div>
  );
};
