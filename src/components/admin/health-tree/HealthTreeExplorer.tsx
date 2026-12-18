import React, { useMemo } from 'react';
import { HealthTreeNodeRow } from './HealthTreeNodeRow';
import { filterHealthTree } from './treeHelpers';
import type { HealthTreeFilter, HealthTreeNode } from './types';

export interface HealthTreeExplorerProps {
  rootNode: HealthTreeNode | null;
  isFa: boolean;
  filter: HealthTreeFilter;
  searchQuery: string;
  expandedIds: Set<string>;
  selectedNodeId: string | null;
  onSelect: (id: string) => void;
  onToggleExpand: (id: string) => void;
}

interface BranchRowsProps {
  nodes: HealthTreeNode[];
  isFa: boolean;
  forceExpand: boolean;
  expandedIds: Set<string>;
  selectedNodeId: string | null;
  onSelect: (id: string) => void;
  onToggleExpand: (id: string) => void;
  depth: number;
}

const BranchRows: React.FC<BranchRowsProps> = ({
  nodes,
  isFa,
  forceExpand,
  expandedIds,
  selectedNodeId,
  onSelect,
  onToggleExpand,
  depth,
}) => (
  <div className={`space-y-2 ${depth > 0 ? 'ms-3 border-s border-white/15 ps-4' : ''}`}>
    {nodes.map((node) => {
      const children = node.children ?? [];
      const hasChildren = children.length > 0;
      const expanded = forceExpand || expandedIds.has(node.id);
      return (
        <div key={node.id} className="min-w-0 space-y-2">
          <HealthTreeNodeRow
            node={node}
            isFa={isFa}
            depth={depth}
            selected={selectedNodeId === node.id}
            expanded={expanded}
            hasChildren={hasChildren}
            onSelect={onSelect}
            onToggleExpand={onToggleExpand}
          />
          {hasChildren && expanded && (
            <BranchRows
              nodes={children}
              isFa={isFa}
              forceExpand={forceExpand}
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

export const HealthTreeExplorer: React.FC<HealthTreeExplorerProps> = ({
  rootNode,
  isFa,
  filter,
  searchQuery,
  expandedIds,
  selectedNodeId,
  onSelect,
  onToggleExpand,
}) => {
  const forceExpand = filter !== 'all' || searchQuery.trim().length > 0;
  const filteredRoot = useMemo(
    () => filterHealthTree(rootNode, filter, searchQuery),
    [rootNode, filter, searchQuery]
  );

  if (!rootNode) {
    return (
      <div className="rounded-2xl border border-white/12 bg-[#040915]/90 p-8 text-center text-sm text-slate-300">
        {isFa ? 'در حال بررسی سلامت کل سایت...' : 'Loading live full-site health tree...'}
      </div>
    );
  }

  if (!filteredRoot) {
    return (
      <div className="rounded-2xl border border-white/12 bg-[#040915]/90 p-8 text-center text-sm text-slate-300">
        {isFa
          ? 'هیچ نودی با فیلتر یا جستجوی فعلی مطابقت ندارد.'
          : 'No health nodes match the current filter or search query.'}
      </div>
    );
  }

  return (
    <div
      role="tree"
      data-testid="health-tree-explorer"
      className="min-w-0 space-y-2 rounded-2xl border border-white/12 bg-[#030712]/90 p-3 sm:p-4"
    >
      <BranchRows
        nodes={[filteredRoot]}
        isFa={isFa}
        forceExpand={forceExpand}
        expandedIds={expandedIds}
        selectedNodeId={selectedNodeId}
        onSelect={onSelect}
        onToggleExpand={onToggleExpand}
        depth={0}
      />
    </div>
  );
};
