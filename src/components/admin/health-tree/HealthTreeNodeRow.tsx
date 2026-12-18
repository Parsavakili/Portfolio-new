import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { countNodeIssues, STATUS_LABELS, type HealthTreeNode } from './types';

export interface HealthTreeNodeRowProps {
  node: HealthTreeNode;
  isFa: boolean;
  depth: number;
  selected: boolean;
  expanded: boolean;
  hasChildren: boolean;
  onSelect: (id: string) => void;
  onToggleExpand: (id: string) => void;
}

export const HealthTreeNodeRow: React.FC<HealthTreeNodeRowProps> = ({
  node,
  isFa,
  depth,
  selected,
  expanded,
  hasChildren,
  onSelect,
  onToggleExpand,
}) => {
  const statusMeta = STATUS_LABELS[node.status];
  const issueCount = hasChildren ? countNodeIssues(node) : 0;
  const httpStatus =
    node.httpStatus ??
    (typeof node.metrics?.httpStatus === 'number' ? node.metrics.httpStatus : null);

  return (
    <div
      role="treeitem"
      aria-expanded={hasChildren ? expanded : undefined}
      aria-selected={selected}
      data-testid={`health-node-row-${node.id}`}
      onClick={() => onSelect(node.id)}
      className={`group flex min-w-0 cursor-pointer items-start gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
        selected
          ? 'border-cyan-400/70 bg-cyan-500/12 ring-1 ring-cyan-400/35'
          : `${statusMeta.borderClass} bg-[#060d1e]/90 hover:border-white/30 hover:bg-[#09132b]`
      }`}
    >
      <div className="mt-0.5 flex shrink-0 items-center gap-1.5">
        {hasChildren ? (
          <button
            type="button"
            aria-label={expanded ? (isFa ? 'بستن' : 'Collapse') : isFa ? 'باز کردن' : 'Expand'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleExpand(node.id);
            }}
            className="inline-flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-white/10 hover:text-white"
          >
            {expanded ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className={`h-3.5 w-3.5 ${isFa ? 'rotate-180' : ''}`} />
            )}
          </button>
        ) : (
          <span className="inline-block w-5 shrink-0" aria-hidden="true" />
        )}
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${statusMeta.dotClass}`} />
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h4
              className={`break-words font-semibold text-white ${
                depth === 0 ? 'text-sm' : 'text-[13px] leading-snug'
              }`}
            >
              {isFa ? node.labelFa : node.labelEn}
            </h4>
            <p
              dir="ltr"
              className="mt-0.5 break-all font-mono text-xs text-slate-400"
            >
              {node.id}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
            {httpStatus !== null && (
              <span
                dir="ltr"
                className="rounded-md border border-white/12 bg-white/[0.04] px-1.5 py-0.5 font-mono text-xs text-slate-200"
              >
                {httpStatus}
              </span>
            )}
            {node.latencyMs !== null && (
              <span
                dir="ltr"
                className="rounded-md border border-white/12 bg-white/[0.04] px-1.5 py-0.5 font-mono text-xs text-slate-200"
              >
                {node.latencyMs}ms
              </span>
            )}
            {issueCount > 0 && (
              <span
                dir="ltr"
                className="rounded-md border border-rose-400/45 bg-rose-500/15 px-1.5 py-0.5 font-mono text-xs font-semibold text-rose-200"
              >
                {issueCount}!
              </span>
            )}
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
            >
              {isFa ? statusMeta.fa : statusMeta.en}
            </span>
          </div>
        </div>

        <p className="break-words text-xs leading-relaxed text-slate-300">
          {isFa ? node.summaryFa : node.summaryEn}
        </p>
      </div>
    </div>
  );
};
