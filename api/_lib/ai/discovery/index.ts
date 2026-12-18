export type {
  CatalogOverrides,
  CatalogSnapshot,
  CatalogSnapshotDiff,
  DiscoveredModel,
  DiscoveryFetchOptions,
  DiscoveryProviderId,
  ModelCategory,
  ProviderDebugTrace,
  ProviderDroppedCounts,
  ProviderFetchResult,
  ProviderHealthState,
  RawDiscoveredModel,
} from './types';

export {
  COLD_BOOT_FALLBACK_MODELS,
  DEFAULT_CATALOG_OVERRIDES,
  DISCOVERY_CATEGORIES,
  DISCOVERY_MAX_EMERGENCY_LLAMA_MODELS,
  DISCOVERY_MAX_MODELS,
  DISCOVERY_MAX_PER_CATEGORY,
  DISCOVERY_TTL_MS,
  LLAMA_EXCLUDE_RE,
  NON_CHAT_EXCLUDE_RE,
  evaluateLlamaPolicy,
  resolveDefaultAllowLlamaEmergencyFallback,
  type LlamaPolicyDecision,
} from './constants';

export { classifyDiscoveredModel } from './classifier';
export {
  isDiscoveredModelNew,
  rankDiscoveredModels,
  resolveProviderHealthFromBreakers,
  scoreModelForCategory,
} from './ranker';
export {
  findDiscoveredModelById,
  getCatalogSnapshot,
  getCategoryFailoverChain,
  getEmergencyLlamaFailoverChain,
  hydrateModelCatalogFromRawJson,
  normalizeCatalogOverrides,
  pruneModelCatalogCache,
  registerModelCatalogPersistence,
  resetModelCatalogForTests,
  resolveAutoCategoryModel,
  startModelDiscoveryRefreshTimer,
  syncModelCatalog,
  updateCatalogOverrides,
} from './cache';
export {
  resolveDiscoveryProviderEndpoint,
  runOpenAiCompatDiscoveryChat,
  tryDiscoveryOpenAiCompatFailover,
} from './failoverRunner';
export { handleModelDiscoveryRouteMiddleware } from './routes';
