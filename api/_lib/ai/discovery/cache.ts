import { getProviderBreakerSnapshots } from '../../traffic/providerBreaker';
import {
  COLD_BOOT_FALLBACK_MODELS,
  DEFAULT_CATALOG_OVERRIDES,
  DISCOVERY_CATEGORIES,
  DISCOVERY_MAX_OVERRIDE_IDS,
  DISCOVERY_TTL_MS,
  evaluateLlamaPolicy,
  LLAMA_EXCLUDE_RE,
  resolveDefaultAllowLlamaEmergencyFallback,
} from './constants';
import { fetchAllDiscoveryProviders } from './providers/index';
import { rankDiscoveredModels } from './ranker';
import type {
  CatalogOverrides,
  CatalogSnapshot,
  DiscoveredModel,
  DiscoveryFetchOptions,
  DiscoveryProviderId,
  ModelCategory,
  ProviderDebugTrace,
  RawDiscoveredModel,
} from './types';

interface PersistedCatalogMeta {
  overrides: CatalogOverrides;
  knownIds: string[];
  firstSeenMap: Record<string, number>;
}

interface CatalogPersistenceBridge {
  saveMeta: (meta: PersistedCatalogMeta) => Promise<{ ok: boolean; error?: string }>;
}

const MD_MAX_FIRST_SEEN = 400;
const MD_VALID_CATS = new Set<string>(DISCOVERY_CATEGORIES);

let mdCachedSnapshot: CatalogSnapshot | null = null;
let mdLastSyncedAtMs = 0;
let mdSyncInFlight: Promise<CatalogSnapshot> | null = null;
let mdLastGoodByProvider: Partial<Record<DiscoveryProviderId, RawDiscoveredModel[]>> = {};
let mdKnownIds = new Set<string>();
let mdFirstSeenMap: Record<string, number> = {};
let mdOverrides: CatalogOverrides = { ...DEFAULT_CATALOG_OVERRIDES };
let mdPersistence: CatalogPersistenceBridge | null = null;
let mdRefreshTimer: ReturnType<typeof setInterval> | null = null;

function mdSanitizeIdList(input: unknown, excludeLlama = true): string[] {
  if (!Array.isArray(input)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of input) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, 140);
    if (!trimmed || (excludeLlama && LLAMA_EXCLUDE_RE.test(trimmed)) || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= DISCOVERY_MAX_OVERRIDE_IDS) break;
  }
  return out;
}

export function normalizeCatalogOverrides(
  input: unknown,
  base: CatalogOverrides = mdOverrides
): CatalogOverrides {
  const rec = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const pinnedIds =
    rec.pinnedIds !== undefined ? mdSanitizeIdList(rec.pinnedIds, true) : [...base.pinnedIds];
  const hiddenIds =
    rec.hiddenIds !== undefined ? mdSanitizeIdList(rec.hiddenIds, false) : [...base.hiddenIds];
  const categoryOverrides: Record<string, ModelCategory> =
    rec.categoryOverrides !== undefined ? {} : { ...base.categoryOverrides };
  if (rec.categoryOverrides && typeof rec.categoryOverrides === 'object') {
    let count = 0;
    for (const [k, v] of Object.entries(rec.categoryOverrides as Record<string, unknown>)) {
      if (count >= DISCOVERY_MAX_OVERRIDE_IDS) break;
      const id = k.trim().slice(0, 140);
      if (!id || LLAMA_EXCLUDE_RE.test(id)) continue;
      if (typeof v === 'string' && MD_VALID_CATS.has(v)) {
        categoryOverrides[id] = v as ModelCategory;
        count += 1;
      }
    }
  }
  const hoursRaw = Number(rec.autoRefreshHours);
  const autoRefreshHours =
    Number.isFinite(hoursRaw) && hoursRaw >= 1 && hoursRaw <= 48
      ? Math.round(hoursRaw)
      : base.autoRefreshHours || 6;
  const allowLlamaEmergencyFallback =
    typeof rec.allowLlamaEmergencyFallback === 'boolean'
      ? rec.allowLlamaEmergencyFallback
      : base.allowLlamaEmergencyFallback ?? resolveDefaultAllowLlamaEmergencyFallback();
  return {
    pinnedIds,
    hiddenIds,
    categoryOverrides,
    autoRefreshHours,
    allowLlamaEmergencyFallback,
    updatedAt: new Date().toISOString(),
  };
}

function mdPruneFirstSeen(): number {
  const keys = Object.keys(mdFirstSeenMap);
  if (keys.length <= MD_MAX_FIRST_SEEN) return 0;
  const sorted = keys.sort((a, b) => (mdFirstSeenMap[b] || 0) - (mdFirstSeenMap[a] || 0));
  const drop = sorted.slice(MD_MAX_FIRST_SEEN);
  for (const k of drop) delete mdFirstSeenMap[k];
  return drop.length;
}

function mdBuildSnapshot(
  rawModels: readonly RawDiscoveredModel[],
  traces: ProviderDebugTrace[],
  source: CatalogSnapshot['source'],
  nowMs: number,
  diff: { newlyDiscovered: string[]; removedIds: string[] }
): CatalogSnapshot {
  const ttlMs = Math.max(1, mdOverrides.autoRefreshHours || 6) * 60 * 60 * 1000 || DISCOVERY_TTL_MS;
  const allowEmergency =
    mdOverrides.allowLlamaEmergencyFallback ?? resolveDefaultAllowLlamaEmergencyFallback();
  const ranked = rankDiscoveredModels(rawModels, {
    nowMs,
    overrides: mdOverrides,
    breakers: getProviderBreakerSnapshots(),
    firstSeenMap: mdFirstSeenMap,
    includeHidden: true,
    allowLlamaEmergencyFallback: allowEmergency,
  });
  return {
    version: 1,
    syncedAt: new Date(nowMs).toISOString(),
    nextRefreshAt: new Date(nowMs + ttlMs).toISOString(),
    ttlMs,
    source,
    models: ranked.models,
    emergencyFallbackModels: ranked.emergencyFallbackModels,
    byCategory: ranked.byCategory,
    recommendedByCategory: ranked.recommendedByCategory,
    traces,
    diff,
    overrides: { ...mdOverrides, categoryOverrides: { ...mdOverrides.categoryOverrides } },
  };
}

function mdEnsureFallbackSnapshot(nowMs = Date.now()): CatalogSnapshot {
  if (mdCachedSnapshot) return mdCachedSnapshot;
  return mdBuildSnapshot(COLD_BOOT_FALLBACK_MODELS, [], 'fallback', nowMs, {
    newlyDiscovered: [],
    removedIds: [],
  });
}

export function registerModelCatalogPersistence(bridge: CatalogPersistenceBridge): void {
  mdPersistence = bridge;
}

export function hydrateModelCatalogFromRawJson(raw: unknown): void {
  if (typeof raw !== 'string' || !raw.trim()) return;
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedCatalogMeta>;
    if (parsed.overrides) {
      mdOverrides = normalizeCatalogOverrides(parsed.overrides, DEFAULT_CATALOG_OVERRIDES);
    }
    if (Array.isArray(parsed.knownIds)) {
      mdKnownIds = new Set(mdSanitizeIdList(parsed.knownIds, false));
    }
    if (parsed.firstSeenMap && typeof parsed.firstSeenMap === 'object') {
      const next: Record<string, number> = {};
      for (const [k, v] of Object.entries(parsed.firstSeenMap)) {
        if (
          typeof v === 'number' &&
          Number.isFinite(v) &&
          evaluateLlamaPolicy(k, k, true) !== 'drop-llama'
        ) {
          next[k] = v;
        }
      }
      mdFirstSeenMap = next;
      mdPruneFirstSeen();
    }
    if (mdCachedSnapshot) {
      mdCachedSnapshot = mdBuildSnapshot(
        [...mdCachedSnapshot.models, ...(mdCachedSnapshot.emergencyFallbackModels ?? [])],
        mdCachedSnapshot.traces,
        'cache',
        Date.now(),
        mdCachedSnapshot.diff
      );
    }
  } catch {
    // ignore corrupted persisted JSON
  }
}

async function mdPersistMeta(): Promise<{ persisted: boolean; error?: string }> {
  if (!mdPersistence) return { persisted: false };
  mdPruneFirstSeen();
  const res = await mdPersistence.saveMeta({
    overrides: mdOverrides,
    knownIds: Array.from(mdKnownIds).slice(0, 300),
    firstSeenMap: mdFirstSeenMap,
  });
  return { persisted: res.ok, ...(res.error ? { error: res.error } : {}) };
}

export async function syncModelCatalog(
  force = false,
  opts: DiscoveryFetchOptions = {}
): Promise<CatalogSnapshot> {
  const nowMs = opts.nowMs ?? Date.now();
  const ttlMs = Math.max(1, mdOverrides.autoRefreshHours || 6) * 60 * 60 * 1000;
  if (!force && mdCachedSnapshot && nowMs - mdLastSyncedAtMs < ttlMs) {
    return { ...mdCachedSnapshot, source: 'cache' };
  }
  if (mdSyncInFlight) return mdSyncInFlight;

  mdSyncInFlight = (async () => {
    try {
      const allowEmergency =
        opts.allowLlamaEmergencyFallback ??
        mdOverrides.allowLlamaEmergencyFallback ??
        resolveDefaultAllowLlamaEmergencyFallback(opts.env);
      const { traces, byProvider } = await fetchAllDiscoveryProviders({
        ...opts,
        nowMs,
        allowLlamaEmergencyFallback: allowEmergency,
      });
      for (const [prov, list] of Object.entries(byProvider)) {
        if (Array.isArray(list) && list.length > 0) {
          mdLastGoodByProvider[prov as DiscoveryProviderId] = list;
        }
      }

      const combined: RawDiscoveredModel[] = [];
      const seen = new Set<string>();
      for (const list of Object.values(mdLastGoodByProvider)) {
        for (const m of list ?? []) {
          if (evaluateLlamaPolicy(m.id, m.displayName, allowEmergency) === 'drop-llama') {
            continue;
          }
          const k = m.id.toLowerCase();
          if (seen.has(k)) continue;
          seen.add(k);
          combined.push(m);
        }
      }

      const envMap = opts.env ?? process.env;
      const renderBase = (envMap.VITE_LONG_AI_API_URL || envMap.LONG_AI_API_URL || '').trim().replace(/\/+$/, '');
      if (envMap.RENDER_AI_ONLY !== 'true' && !opts.fetchImpl && /^https?:\/\//i.test(renderBase)) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        if (typeof timer.unref === 'function') timer.unref();
        try {
          const remoteRes = await fetch(`${renderBase}/api/models/catalog`, {
            method: 'GET',
            headers: { Accept: 'application/json' },
            signal: controller.signal,
          });
          if (remoteRes.ok) {
            let remoteCloudflareCount = 0;
            const remoteJson = (await remoteRes.json()) as {
              catalog?: { models?: RawDiscoveredModel[] };
            };
            for (const m of remoteJson?.catalog?.models ?? []) {
              if (!m || typeof m.id !== 'string' || m.isEmergencyFallback) continue;
              if (evaluateLlamaPolicy(m.id, m.displayName || m.id, false) === 'drop-llama') continue;
              if (m.provider === 'cloudflare') remoteCloudflareCount += 1;
              const k = m.id.toLowerCase();
              if (seen.has(k)) continue;
              seen.add(k);
              combined.push(m);
            }
            const cfIdx = traces.findIndex((t) => t.provider === 'cloudflare' && !t.configured);
            if (cfIdx >= 0 && remoteCloudflareCount > 0) {
              // Cloudflare credentials live on Render only; surface its models as a healthy remote provider.
              traces[cfIdx] = {
                ...traces[cfIdx],
                configured: true,
                status: 'ok',
                ok: true,
                httpStatus: 200,
                rawCount: remoteCloudflareCount,
                keptCount: remoteCloudflareCount,
                errorCode: null,
                errorMessage: null,
              };
            }
          }
        } catch {
          // Graceful fallback to local Vercel catalog when Render is unavailable
        } finally {
          clearTimeout(timer);
        }
      }

      const rawPool = combined.length > 0 ? combined : [...COLD_BOOT_FALLBACK_MODELS];
      const nextIds = new Set(rawPool.map((m) => m.id));
      const hadPrevious = mdKnownIds.size > 0;
      const newlyDiscovered: string[] = [];
      for (const id of nextIds) {
        if (!mdFirstSeenMap[id]) mdFirstSeenMap[id] = nowMs;
        if (hadPrevious && !mdKnownIds.has(id)) newlyDiscovered.push(id);
      }
      const removedIds = hadPrevious ? Array.from(mdKnownIds).filter((id) => !nextIds.has(id)) : [];
      mdKnownIds = nextIds;
      mdPruneFirstSeen();

      const snap = mdBuildSnapshot(
        rawPool,
        traces,
        combined.length > 0 ? 'live' : 'fallback',
        nowMs,
        { newlyDiscovered: newlyDiscovered.slice(0, 40), removedIds: removedIds.slice(0, 40) }
      );
      mdCachedSnapshot = snap;
      mdLastSyncedAtMs = nowMs;
      if (newlyDiscovered.length > 0 || !hadPrevious) {
        void mdPersistMeta().catch(() => {});
      }
      return snap;
    } finally {
      mdSyncInFlight = null;
    }
  })();

  return mdSyncInFlight;
}

export function peekModelCatalogSnapshot(): {
  snapshot: CatalogSnapshot | null;
  lastSyncedAtMs: number;
  overrides: CatalogOverrides;
} {
  return {
    snapshot: mdCachedSnapshot,
    lastSyncedAtMs: mdLastSyncedAtMs,
    overrides: mdOverrides,
  };
}

export async function getCatalogSnapshot(
  opts: DiscoveryFetchOptions & { allowStale?: boolean } = {}
): Promise<CatalogSnapshot> {
  const nowMs = opts.nowMs ?? Date.now();
  const ttlMs = Math.max(1, mdOverrides.autoRefreshHours || 6) * 60 * 60 * 1000;
  if (mdCachedSnapshot && (opts.allowStale || nowMs - mdLastSyncedAtMs < ttlMs)) {
    return { ...mdCachedSnapshot, source: 'cache' };
  }
  return syncModelCatalog(false, opts);
}

export async function updateCatalogOverrides(
  patch: unknown
): Promise<{ overrides: CatalogOverrides; catalog: CatalogSnapshot; persisted: boolean; error?: string }> {
  mdOverrides = normalizeCatalogOverrides(patch, mdOverrides);
  const base = mdEnsureFallbackSnapshot();
  const combinedRaw = [...base.models, ...(base.emergencyFallbackModels ?? [])];
  mdCachedSnapshot = mdBuildSnapshot(combinedRaw, base.traces, 'cache', Date.now(), base.diff);
  const persistRes = await mdPersistMeta();
  return {
    overrides: mdOverrides,
    catalog: mdCachedSnapshot,
    persisted: persistRes.persisted,
    ...(persistRes.error ? { error: persistRes.error } : {}),
  };
}

export function getCategoryFailoverChain(
  category: ModelCategory,
  opts: { excludeIds?: readonly string[]; maxItems?: number } = {}
): DiscoveredModel[] {
  const snap = mdEnsureFallbackSnapshot();
  const excluded = new Set((opts.excludeIds ?? []).map((s) => s.toLowerCase()));
  const limit = Math.max(1, Math.min(12, opts.maxItems ?? 6));
  const out: DiscoveredModel[] = [];
  const seen = new Set<string>();

  const appendFrom = (list: readonly DiscoveredModel[]) => {
    for (const m of list) {
      if (out.length >= limit) return;
      const key = m.id.toLowerCase();
      if (m.hidden || m.healthState === 'open' || m.isEmergencyFallback || LLAMA_EXCLUDE_RE.test(m.id)) {
        continue;
      }
      if (excluded.has(key) || seen.has(key)) continue;
      seen.add(key);
      out.push(m);
    }
  };

  appendFrom(snap.byCategory[category] ?? []);
  if (category !== 'fast') appendFrom(snap.byCategory.fast ?? []);
  appendFrom(snap.models);

  if (out.length < limit && !excluded.has('openrouter/free') && !seen.has('openrouter/free')) {
    const fallbackOr = rankDiscoveredModels(
      COLD_BOOT_FALLBACK_MODELS.filter((m) => m.id === 'openrouter/free')
    ).models[0];
    if (fallbackOr) out.push(fallbackOr);
  }
  return out;
}

export function getEmergencyLlamaFailoverChain(
  opts: { excludeIds?: readonly string[]; maxItems?: number } = {}
): DiscoveredModel[] {
  const snap = mdEnsureFallbackSnapshot();
  const allowEmergency =
    snap.overrides.allowLlamaEmergencyFallback ?? resolveDefaultAllowLlamaEmergencyFallback();
  if (!allowEmergency) return [];

  const excluded = new Set((opts.excludeIds ?? []).map((s) => s.toLowerCase()));
  const limit = Math.max(1, Math.min(10, opts.maxItems ?? 5));
  const out: DiscoveredModel[] = [];
  const seen = new Set<string>();

  for (const m of snap.emergencyFallbackModels ?? []) {
    if (out.length >= limit) break;
    const key = m.id.toLowerCase();
    if (m.hidden || m.healthState === 'open' || excluded.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(m);
  }
  return out;
}

export function findDiscoveredModelById(id: string): DiscoveredModel | null {
  const norm = id.trim().toLowerCase();
  if (!norm || LLAMA_EXCLUDE_RE.test(norm)) return null;
  const snap = mdEnsureFallbackSnapshot();
  return snap.models.find((m) => m.id.toLowerCase() === norm) ?? null;
}

export function resolveAutoCategoryModel(rawId: string): DiscoveredModel | null {
  const m = /^auto:(fast|coding|reasoning|vision|general)$/i.exec(rawId.trim());
  if (!m) return null;
  const cat = m[1].toLowerCase() as ModelCategory;
  return getCategoryFailoverChain(cat, { maxItems: 1 })[0] ?? null;
}

export function startModelDiscoveryRefreshTimer(): void {
  if (mdRefreshTimer) return;
  mdRefreshTimer = setInterval(() => {
    const ttlMs = Math.max(1, mdOverrides.autoRefreshHours || 6) * 60 * 60 * 1000;
    if (Date.now() - mdLastSyncedAtMs >= ttlMs) {
      void syncModelCatalog(false).catch(() => {});
    }
  }, 15 * 60 * 1000);
  if (typeof mdRefreshTimer.unref === 'function') mdRefreshTimer.unref();
}

export function pruneModelCatalogCache(): number {
  return mdPruneFirstSeen();
}

export function resetModelCatalogForTests(): void {
  mdCachedSnapshot = null;
  mdLastSyncedAtMs = 0;
  mdSyncInFlight = null;
  mdLastGoodByProvider = {};
  mdKnownIds = new Set<string>();
  mdFirstSeenMap = {};
  mdOverrides = { ...DEFAULT_CATALOG_OVERRIDES };
  mdPersistence = null;
  if (mdRefreshTimer) {
    clearInterval(mdRefreshTimer);
    mdRefreshTimer = null;
  }
}
