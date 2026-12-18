import type { HealthTreeFilter, HealthTreeNode } from './types';

export function findNodeById(
  node: HealthTreeNode | null,
  id: string | null
): HealthTreeNode | null {
  if (!node || !id) return null;
  if (node.id === id) return node;
  for (const child of node.children ?? []) {
    const found = findNodeById(child, id);
    if (found) return found;
  }
  return null;
}

export function nodeMatchesStatusFilter(
  node: HealthTreeNode,
  filter: HealthTreeFilter
): boolean {
  if (filter === 'all') return true;
  if (filter === 'errors') return node.status === 'error';
  if (filter === 'issues') {
    return node.status === 'error' || node.status === 'warning' || node.status === 'degraded';
  }
  if (filter === 'healthy') return node.status === 'healthy';
  if (filter === 'unconfigured') return node.status === 'unconfigured';
  return true;
}

export function nodeMatchesSearchQuery(
  node: HealthTreeNode,
  normalizedQuery: string
): boolean {
  if (!normalizedQuery) return true;
  const haystacks = [
    node.id,
    node.labelEn,
    node.labelFa,
    node.summaryEn,
    node.summaryFa,
    node.causeEn ?? '',
    node.causeFa ?? '',
  ];
  return haystacks.some((h) => h.toLowerCase().includes(normalizedQuery));
}

export function filterHealthTree(
  node: HealthTreeNode | null,
  filter: HealthTreeFilter,
  searchQuery = ''
): HealthTreeNode | null {
  if (!node) return null;
  const normalizedQuery = searchQuery.trim().toLowerCase();
  if (filter === 'all' && !normalizedQuery) return node;

  const filteredChildren = (node.children ?? [])
    .map((child) => filterHealthTree(child, filter, normalizedQuery))
    .filter((child): child is HealthTreeNode => child !== null);

  const selfMatches =
    nodeMatchesStatusFilter(node, filter) && nodeMatchesSearchQuery(node, normalizedQuery);

  if (selfMatches || filteredChildren.length > 0) {
    if (!node.children || node.children.length === 0) return node;
    return { ...node, children: filteredChildren };
  }
  return null;
}

export function collectDefaultExpandedIds(node: HealthTreeNode): Set<string> {
  const expanded = new Set<string>([node.id]);
  const walk = (current: HealthTreeNode): boolean => {
    const selfIssue =
      current.status === 'error' ||
      current.status === 'warning' ||
      current.status === 'degraded';
    const childHasIssue = (current.children ?? []).map(walk).some(Boolean);
    if (
      current.children &&
      current.children.length > 0 &&
      (current.id === 'platform-root' || selfIssue || childHasIssue)
    ) {
      expanded.add(current.id);
    }
    return selfIssue || childHasIssue;
  };
  walk(node);
  return expanded;
}

export function collectAllExpandableIds(node: HealthTreeNode | null): Set<string> {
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

export function pickFirstIssueNodeId(root: HealthTreeNode): string {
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
