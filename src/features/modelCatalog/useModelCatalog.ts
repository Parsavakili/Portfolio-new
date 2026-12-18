import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchPublicModelCatalog } from './api';
import {
  FRONTEND_LLAMA_EXCLUDE_RE,
  type CatalogSnapshot,
  type DiscoveredModel,
  type ModelCategory,
  type ModelCategoryFilter,
} from './types';

let sharedCatalogCache: CatalogSnapshot | null = null;
let sharedCatalogFetchedAt = 0;
const FRONTEND_CACHE_TTL_MS = 5 * 60 * 1000;

export function useModelCatalog(enabled = true) {
  const [catalog, setCatalog] = useState<CatalogSnapshot | null>(sharedCatalogCache);
  const [loading, setLoading] = useState(!sharedCatalogCache && enabled);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<ModelCategoryFilter>('all');
  const [search, setSearch] = useState('');
  const [onlyNew, setOnlyNew] = useState(false);

  const reload = useCallback(async (force = false) => {
    if (!force && sharedCatalogCache && Date.now() - sharedCatalogFetchedAt < FRONTEND_CACHE_TTL_MS) {
      setCatalog(sharedCatalogCache);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const snap = await fetchPublicModelCatalog();
      sharedCatalogCache = snap;
      sharedCatalogFetchedAt = Date.now();
      setCatalog(snap);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load catalog.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void reload(false);
  }, [enabled, reload]);

  const filteredModels = useMemo<DiscoveredModel[]>(() => {
    if (!catalog) return [];
    const base =
      category === 'all'
        ? catalog.models
        : catalog.byCategory[category] ??
          catalog.models.filter(
            (m) => m.primaryCategory === category || m.secondaryCategories.includes(category)
          );
    const q = search.trim().toLowerCase();
    return base.filter((m) => {
      if (m.hidden || m.isEmergencyFallback || FRONTEND_LLAMA_EXCLUDE_RE.test(m.id)) return false;
      if (onlyNew && !m.isNew) return false;
      if (!q) return true;
      return (
        m.id.toLowerCase().includes(q) ||
        m.displayName.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q) ||
        m.useCaseEn.toLowerCase().includes(q) ||
        m.useCaseFa.includes(q)
      );
    });
  }, [catalog, category, onlyNew, search]);

  const categoryCounts = useMemo<Record<ModelCategoryFilter, number>>(() => {
    const counts: Record<ModelCategoryFilter, number> = {
      all: 0,
      fast: 0,
      coding: 0,
      reasoning: 0,
      vision: 0,
      general: 0,
    };
    if (!catalog) return counts;
    counts.all = catalog.models.filter(
      (m) => !m.hidden && !m.isEmergencyFallback && !FRONTEND_LLAMA_EXCLUDE_RE.test(m.id)
    ).length;
    (['fast', 'coding', 'reasoning', 'vision', 'general'] as ModelCategory[]).forEach((cat) => {
      counts[cat] = (catalog.byCategory[cat] ?? []).filter(
        (m) => !m.hidden && !m.isEmergencyFallback && !FRONTEND_LLAMA_EXCLUDE_RE.test(m.id)
      ).length;
    });
    return counts;
  }, [catalog]);

  const getAutoBestForCategory = useCallback(
    (cat: ModelCategory): string | null => {
      if (!catalog) return null;
      const rec = catalog.recommendedByCategory[cat];
      if (rec && !FRONTEND_LLAMA_EXCLUDE_RE.test(rec)) return rec;
      const firstSafe = (catalog.byCategory[cat] ?? []).find(
        (m) => !m.hidden && !m.isEmergencyFallback && !FRONTEND_LLAMA_EXCLUDE_RE.test(m.id)
      );
      return firstSafe?.id ?? null;
    },
    [catalog]
  );

  return {
    catalog,
    loading,
    error,
    category,
    setCategory,
    search,
    setSearch,
    onlyNew,
    setOnlyNew,
    filteredModels,
    categoryCounts,
    getAutoBestForCategory,
    reload,
  };
}
