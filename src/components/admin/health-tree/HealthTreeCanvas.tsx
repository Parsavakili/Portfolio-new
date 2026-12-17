import React from 'react';
import { HealthTreeNodeCard } from './HealthTreeNodeCard';
import type { HealthTreeFilter, HealthTreeNode, HealthTreeStatus } from './types';

function nodeMatchesFilter(node: HealthTreeNode, filter: HealthTreeFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'errors') {
    if (node.status === 'error') return true;
  } else if (
    node.status === 'error' ||
    node.status === 'warning' ||
    node.status === 'degraded'
  ) {
    return true;
  }
  return Boolean(node.children?.some((child) => nodeMatchesFilter(child, filter)));
}

function filterNodeTree(
  node: HealthTreeNode,
  filter: HealthTreeFilter
): HealthTreeNode | null {
  if (filter === 'all') return node;
  if (!nodeMatchesFilter(node, filter)) return null;
  if (!node.children) return node;
  const keptChildren = node.children
    .map((child) => filterNodeTree(child, filter))
    .filter((child): child is HealthTreeNode => child !== null);
  return { ...node, children: keptChildren };
}

function edgeStrokeColor(status: HealthTreeStatus): string {
  if (status === 'error') return '#fb7185';
  if (status === 'warning' || status === 'degraded') return '#fbbf24';
  if (status === 'unconfigured') return '#64748b';
  return '#34d399';
}

interface SubtreeListProps {
  nodes: HealthTreeNode[];
  isFa: boolean;
  filter: HealthTreeFilter;
  expandedIds: Set<string>;
  selectedNodeId: string | null;
  onSelect: (id: string) => void;
  onToggleExpand: (id: string) => void;
  depth?: number;
}

const SubtreeList: React.FC<SubtreeListProps> = ({
  nodes,
  isFa,
  filter,
  expandedIds,
  selectedNodeId,
  onSelect,
  onToggleExpand,
  depth = 0,
}) => {
  return (
    <div className={`space-y-2 ${depth > 0 ? 'border-s border-white/15 ps-3' : ''}`}>
      {nodes.map((node) => {
        const children = node.children ?? [];
        const hasChildren = children.length > 0;
        const expanded = expandedIds.has(node.id) || filter !== 'all';
        return (
          <div key={node.id} className="space-y-2">
            <HealthTreeNodeCard
              node={node}
              isFa={isFa}
              compact={depth > 0}
              selected={selectedNodeId === node.id}
              hasChildren={hasChildren}
              expanded={expanded}
              onSelect={onSelect}
              onToggleExpand={onToggleExpand}
            />
            {hasChildren && expanded && (
              <SubtreeList
                nodes={children}
                isFa={isFa}
                filter={filter}
                expandedIds={expandedIds}
                selectedNodeId={selectedNodeId}
                onSelect={onSelect}
                onToggleExpand={onToggleExpand}
                depth={depth + 1}
              />
            )}
          </div>
        );
      })}
    </div>
  );
};

export interface HealthTreeCanvasProps {
  rootNode: HealthTreeNode | null;
  isFa: boolean;
  filter: HealthTreeFilter;
  expandedIds: Set<string>;
  selectedNodeId: string | null;
  onSelect: (id: string) => void;
  onToggleExpand: (id: string) => void;
}

export const HealthTreeCanvas: React.FC<HealthTreeCanvasProps> = ({
  rootNode,
  isFa,
  filter,
  expandedIds,
  selectedNodeId,
  onSelect,
  onToggleExpand,
}) => {
  if (!rootNode) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#040915]/80 p-8 text-center text-xs text-slate-400">
        {isFa ? 'در حال ترسیم درخت سلامت کل سایت...' : 'Building live full-site health tree...'}
      </div>
    );
  }

  const branches = (rootNode.children ?? [])
    .map((b) => filterNodeTree(b, filter))
    .filter((b): b is HealthTreeNode => b !== null);

  const rootExpanded = expandedIds.has(rootNode.id);

  return (
    <div
      data-testid="health-tree-canvas"
      className="rounded-2xl border border-white/12 bg-[#030712]/90 p-3 sm:p-4"
    >
      {/* Mobile (<md) collapsible tree view */}
      <div className="space-y-2 md:hidden">
        <HealthTreeNodeCard
          node={rootNode}
          isFa={isFa}
          selected={selectedNodeId === rootNode.id}
          hasChildren={branches.length > 0}
          expanded={rootExpanded}
          onSelect={onSelect}
          onToggleExpand={onToggleExpand}
        />
        {rootExpanded && (
          <SubtreeList
            nodes={branches}
            isFa={isFa}
            filter={filter}
            expandedIds={expandedIds}
            selectedNodeId={selectedNodeId}
            onSelect={onSelect}
            onToggleExpand={onToggleExpand}
            depth={1}
          />
        )}
      </div>

      {/* Desktop (md+) hierarchical SVG-connected diagram */}
      <div className="hidden md:block">
        <div className="mx-auto max-w-md">
          <HealthTreeNodeCard
            node={rootNode}
            isFa={isFa}
            selected={selectedNodeId === rootNode.id}
            hasChildren={branches.length > 0}
            expanded={rootExpanded}
            onSelect={onSelect}
            onToggleExpand={onToggleExpand}
          />
        </div>

        {rootExpanded && branches.length > 0 && (
          <>
            <div className="mx-auto w-full px-8" aria-hidden="true">
              <svg
                viewBox="0 0 1000 56"
                preserveAspectRatio="none"
                className="h-12 w-full overflow-visible"
              >
                <line
                  x1="500"
                  y1="0"
                  x2="500"
                  y2="24"
                  stroke="#38bdf8"
                  strokeOpacity="0.45"
                  strokeWidth="2"
                />
                {branches.length > 1 && (
                  <line
                    x1={1000 / (branches.length * 2)}
                    y1="24"
                    x2={1000 - 1000 / (branches.length * 2)}
                    y2="24"
                    stroke="#64748b"
                    strokeOpacity="0.45"
                    strokeWidth="2"
                  />
                )}
                {branches.map((branch, index) => {
                  const x = ((index + 0.5) * 1000) / branches.length;
                  const stroke = edgeStrokeColor(branch.status);
                  return (
                    <g key={branch.id}>
                      <path
                        d={`M 500 24 L ${x} 24 L ${x} 56`}
                        fill="none"
                        stroke={stroke}
                        strokeOpacity={branch.status === 'healthy' ? 0.5 : 0.9}
                        strokeWidth={branch.status === 'error' ? 2.5 : 2}
                      />
                      <circle cx={x} cy="54" r="3.5" fill={stroke} />
                    </g>
                  );
                })}
              </svg>
            </div>

            <div
              className="grid gap-3"
              style={{
                gridTemplateColumns: `repeat(${Math.min(branches.length, 5)}, minmax(0, 1fr))`,
              }}
            >
              {branches.map((branch) => {
                const branchChildren = branch.children ?? [];
                const branchExpanded =
                  expandedIds.has(branch.id) || filter !== 'all';
                return (
                  <div key={branch.id} className="min-w-0 space-y-2">
                    <HealthTreeNodeCard
                      node={branch}
                      isFa={isFa}
                      compact
                      selected={selectedNodeId === branch.id}
                      hasChildren={branchChildren.length > 0}
                      expanded={branchExpanded}
                      onSelect={onSelect}
                      onToggleExpand={onToggleExpand}
                    />
                    {branchExpanded && branchChildren.length > 0 && (
                      <SubtreeList
                        nodes={branchChildren}
                        isFa={isFa}
                        filter={filter}
                        expandedIds={expandedIds}
                        selectedNodeId={selectedNodeId}
                        onSelect={onSelect}
                        onToggleExpand={onToggleExpand}
                        depth={1}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {branches.length === 0 && (
          <p className="mt-4 text-center text-xs text-slate-400">
            {isFa
              ? 'هیچ نودی با این فیلتر یافت نشد — یعنی سیستم در این دسته بدون خطاست!'
              : 'No nodes match the active filter — no issues detected in this category!'}
          </p>
        )}
      </div>
    </div>
  );
};
