import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  HelpCircle,
} from 'lucide-react';
import { countNodeIssues, STATUS_LABELS, type HealthTreeNode, type HealthTreeStatus } from './types';

function StatusIcon({ status }: { status: HealthTreeStatus }) {
  if (status === 'healthy') {
    return <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />;
  }
  if (status === 'degraded') {
    return <Clock className="h-3.5 w-3.5 shrink-0 text-cyan-300" />;
  }
  if (status === 'warning') {
    return <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />;
  }
  if (status === 'error') {
    return <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />;
  }
  return <HelpCircle className="h-3.5 w-3.5 shrink-0 text-slate-400" />;
}

export interface HealthTreeNodeCardProps {
  node: HealthTreeNode;
  isFa: boolean;
  selected: boolean;
  hasChildren: boolean;
  expanded: boolean;
  compact?: boolean;
  onSelect: (id: string) => void;
  onToggleExpand: (id: string) => void;
}

export const HealthTreeNodeCard: React.FC<HealthTreeNodeCardProps> = ({
  node,
  isFa,
  selected,
  hasChildren,
  expanded,
  compact = false,
  onSelect,
  onToggleExpand,
}) => {
  const statusMeta = STATUS_LABELS[node.status];
  const issueCount = hasChildren ? countNodeIssues(node) : 0;

  return (
    <div
      data-testid={`health-node-${node.id}`}
      className={`group rounded-xl border bg-[#060c1b]/95 transition-colors ${
        selected
          ? 'border-cyan-400/80 ring-1 ring-cyan-400/50'
          : `${statusMeta.borderClass} hover:border-white/30`
      } ${compact ? 'p-2.5' : 'p-3'}`}
    >
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={() => onSelect(node.id)}
          className="flex min-w-0 flex-1 items-start gap-2 text-start"
        >
          <span className="mt-0.5 shrink-0">
            <StatusIcon status={node.status} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="typo-card block truncate text-xs font-semibold text-white">
              {isFa ? node.labelFa : node.labelEn}
            </span>
            <span className="mt-0.5 line-clamp-2 block text-[11px] leading-snug text-slate-400">
              {isFa ? node.summaryFa : node.summaryEn}
            </span>
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          {node.latencyMs !== null && (
            <span className="typo-hud rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-slate-300">
              {node.latencyMs}ms
            </span>
          )}

          {issueCount > 0 && !expanded && (
            <span className="typo-hud inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-rose-500/25 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-200">
              {issueCount}
            </span>
          )}

          {hasChildren && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand(node.id);
              }}
              aria-label={expanded ? (isFa ? 'بستن شاخه' : 'Collapse') : (isFa ? 'باز کردن شاخه' : 'Expand')}
              className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-300 hover:border-cyan-400/50 hover:text-white"
            >
              {expanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className={`h-3.5 w-3.5 ${isFa ? 'rotate-180' : ''}`} />
              )}
            </button>
          )}
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span
          className={`typo-hud inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${statusMeta.badgeClass}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
          {isFa ? statusMeta.fa : statusMeta.en}
        </span>
        {node.metrics && typeof node.metrics.rssMb === 'number' && (
          <span className="typo-hud rounded-md border border-cyan-500/25 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200">
            {node.metrics.rssMb} MiB
          </span>
        )}
      </div>
    </div>
  );
};
