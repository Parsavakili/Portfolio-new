import React from 'react';
import {
  ChevronsDownUp,
  ChevronsUpDown,
  Download,
  ListTree,
  Network,
  RefreshCw,
  Search,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import {
  STATUS_LABELS,
  type HealthTreeFilter,
  type HealthTreeMode,
  type HealthTreeStatus,
  type HealthTreeSummaryCounts,
  type HealthTreeViewMode,
} from './types';

export interface HealthTreeToolbarProps {
  isFa: boolean;
  mode: HealthTreeMode;
  loading: boolean;
  hasRoot: boolean;
  overallStatus: HealthTreeStatus;
  score: number;
  summary: HealthTreeSummaryCounts;
  scanDurationMs: number | null;
  cachedResponse: boolean;
  lastUpdatedAt: string | null;
  autoRefresh: boolean;
  onToggleAutoRefresh: (checked: boolean) => void;
  filter: HealthTreeFilter;
  onFilterChange: (filter: HealthTreeFilter) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  viewMode: HealthTreeViewMode;
  onViewModeChange: (v: HealthTreeViewMode) => void;
  onQuickRefresh: () => void;
  onDeepScan: () => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  onExportJson: () => void;
}

export const HealthTreeToolbar: React.FC<HealthTreeToolbarProps> = ({
  isFa,
  mode,
  loading,
  hasRoot,
  overallStatus,
  score,
  summary,
  scanDurationMs,
  cachedResponse,
  lastUpdatedAt,
  autoRefresh,
  onToggleAutoRefresh,
  filter,
  onFilterChange,
  searchQuery,
  onSearchChange,
  viewMode,
  onViewModeChange,
  onQuickRefresh,
  onDeepScan,
  onExpandAll,
  onCollapseAll,
  onExportJson,
}) => {
  const overallMeta = STATUS_LABELS[overallStatus];

  return (
    <div className="space-y-3 rounded-2xl border border-white/12 bg-[#040915]/95 p-3">
      {/* Row 1: Rollup summary + Scan Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${overallMeta.badgeClass}`}
          >
            <span className={`h-2 w-2 rounded-full ${overallMeta.dotClass}`} />
            <span>{isFa ? overallMeta.fa : overallMeta.en}</span>
            <span dir="ltr" className="font-mono">
              {score}/100
            </span>
          </span>

          <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono" dir="ltr">
            <span className="rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-emerald-200">
              {summary.healthy} pass
            </span>
            <span className="rounded-md border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 text-amber-200">
              {summary.warning + summary.degraded} warn
            </span>
            <span className="rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-rose-200">
              {summary.error} err
            </span>
            <span className="rounded-md border border-slate-500/40 bg-slate-600/20 px-2 py-0.5 text-slate-300">
              {summary.unconfigured} unset
            </span>
          </div>

          {scanDurationMs !== null && (
            <span dir="ltr" className="font-mono text-xs text-slate-400">
              {scanDurationMs}ms{cachedResponse ? ' (cached)' : ''}
            </span>
          )}
          {lastUpdatedAt && (
            <span className="text-xs text-slate-500">
              {new Date(lastUpdatedAt).toLocaleTimeString()}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="health-scan-quick"
            disabled={loading}
            onClick={onQuickRefresh}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'quick'
                ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100'
                : 'border-white/15 bg-white/[0.04] text-slate-200 hover:border-cyan-400/40'
            } disabled:opacity-50`}
          >
            <Zap className={`h-3.5 w-3.5 ${loading && mode === 'quick' ? 'animate-pulse' : ''}`} />
            <span>{isFa ? 'بروزرسانی سریع' : 'Quick Refresh'}</span>
          </button>

          <button
            type="button"
            data-testid="health-scan-deep"
            disabled={loading}
            onClick={onDeepScan}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'deep'
                ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                : 'border-white/15 bg-white/[0.04] text-slate-200 hover:border-emerald-400/40'
            } disabled:opacity-50`}
          >
            <Sparkles className={`h-3.5 w-3.5 ${loading && mode === 'deep' ? 'animate-spin' : ''}`} />
            <span>{isFa ? 'اسکن عمیق زنده' : 'Deep Live Scan'}</span>
          </button>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.03] px-2.5 py-1.5 text-xs text-slate-200">
            <input
              type="checkbox"
              data-testid="health-auto-refresh-toggle"
              checked={autoRefresh}
              onChange={(e) => onToggleAutoRefresh(e.target.checked)}
              className="accent-cyan-400"
            />
            <RefreshCw className={`h-3.5 w-3.5 ${autoRefresh ? 'text-cyan-300' : 'text-slate-400'}`} />
            <span>{isFa ? 'خودکار ۳۰ث' : 'Auto 30s'}</span>
          </label>

          <button
            type="button"
            data-testid="health-export-json"
            disabled={!hasRoot}
            onClick={onExportJson}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-white/30 hover:text-white disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isFa ? 'JSON' : 'Export'}</span>
          </button>
        </div>
      </div>

      {/* Row 2: Filter Pills, Search, View Switcher, Expand/Collapse */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', en: 'All', fa: 'همه' },
              { id: 'issues', en: 'Issues Only', fa: 'فقط مشکلات' },
              { id: 'healthy', en: 'Healthy', fa: 'سالم' },
              { id: 'unconfigured', en: 'Unconfigured', fa: 'تنظیم‌نشده' },
            ] as Array<{ id: HealthTreeFilter; en: string; fa: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`health-filter-${item.id}`}
              onClick={() => onFilterChange(item.id)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                filter === item.id
                  ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100'
                  : 'border-white/12 bg-white/[0.03] text-slate-300 hover:border-white/25'
              }`}
            >
              {isFa ? item.fa : item.en}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[180px] flex-1 sm:w-56 sm:flex-initial">
            <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              data-testid="health-tree-search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={isFa ? 'جستجوی نود یا خطا...' : 'Search nodes or errors...'}
              className="w-full rounded-lg border border-white/15 bg-white/[0.04] py-1 pe-7 ps-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label={isFa ? 'پاک کردن' : 'Clear search'}
                className="absolute end-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="inline-flex overflow-hidden rounded-lg border border-white/15 bg-white/[0.03]">
            <button
              type="button"
              data-testid="health-view-explorer"
              onClick={() => onViewModeChange('explorer')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold transition-colors ${
                viewMode === 'explorer'
                  ? 'bg-cyan-500/20 text-cyan-100'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <ListTree className="h-3.5 w-3.5" />
              <span>{isFa ? 'لیست درختی' : 'Tree Explorer'}</span>
            </button>
            <button
              type="button"
              data-testid="health-view-map"
              onClick={() => onViewModeChange('map')}
              className={`inline-flex items-center gap-1 border-s border-white/12 px-2.5 py-1 text-xs font-semibold transition-colors ${
                viewMode === 'map'
                  ? 'bg-cyan-500/20 text-cyan-100'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Network className="h-3.5 w-3.5" />
              <span>{isFa ? 'نقشه' : 'Visual Map'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onExpandAll}
            title={isFa ? 'باز کردن همه' : 'Expand All'}
            className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.03] px-2 py-1 text-xs text-slate-300 hover:border-white/25 hover:text-white"
          >
            <ChevronsUpDown className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">{isFa ? 'باز' : 'Expand'}</span>
          </button>
          <button
            type="button"
            onClick={onCollapseAll}
            title={isFa ? 'بستن شاخه‌ها' : 'Collapse All'}
            className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.03] px-2 py-1 text-xs text-slate-300 hover:border-white/25 hover:text-white"
          >
            <ChevronsDownUp className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">{isFa ? 'بستن' : 'Collapse'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
