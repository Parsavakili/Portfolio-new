export type ModelCategory = 'coding' | 'reasoning' | 'vision' | 'fast' | 'general';

export type DiscoveryProviderId =
  | 'openrouter'
  | 'nvidia'
  | 'gemini'
  | 'cloudflare'
  | 'github'
  | 'mistral'
  | 'cerebras'
  | 'sambanova';

export type ProviderHealthState = 'healthy' | 'degraded' | 'open' | 'unconfigured';

export interface ProviderDroppedCounts {
  paid: number;
  llama: number;
  nonChat: number;
  duplicate: number;
}

export interface ProviderDebugTrace {
  provider: DiscoveryProviderId;
  configured: boolean;
  status: 'ok' | 'error' | 'unconfigured';
  ok: boolean;
  durationMs: number;
  httpStatus: number | null;
  rawCount: number;
  keptCount: number;
  emergencyLlamaCount?: number;
  droppedCounts: ProviderDroppedCounts;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface RawDiscoveredModel {
  id: string;
  displayName: string;
  provider: DiscoveryProviderId;
  contextLength: number;
  maxOutputTokens?: number;
  supportsVision: boolean;
  supportsReasoning: boolean;
  supportsTools?: boolean;
  isFree: boolean;
  isEmergencyFallback?: boolean;
  createdAt?: number;
  description?: string;
  curatedPriority?: number;
  avgLatencyMs?: number;
}

export interface DiscoveredModel extends RawDiscoveredModel {
  primaryCategory: ModelCategory;
  secondaryCategories: ModelCategory[];
  useCaseFa: string;
  useCaseEn: string;
  scores: Record<ModelCategory, number>;
  overallScore: number;
  isNew: boolean;
  firstSeenAt?: number;
  pinned: boolean;
  hidden: boolean;
  healthState: ProviderHealthState;
}

export interface CatalogOverrides {
  pinnedIds: string[];
  hiddenIds: string[];
  categoryOverrides: Record<string, ModelCategory>;
  autoRefreshHours: number;
  allowLlamaEmergencyFallback?: boolean;
  updatedAt?: string;
}

export interface CatalogSnapshotDiff {
  newlyDiscovered: string[];
  removedIds: string[];
}

export interface CatalogSnapshot {
  version: number;
  syncedAt: string;
  nextRefreshAt: string;
  ttlMs: number;
  source: 'live' | 'cache' | 'fallback';
  models: DiscoveredModel[];
  emergencyFallbackModels?: DiscoveredModel[];
  byCategory: Record<ModelCategory, DiscoveredModel[]>;
  recommendedByCategory: Record<ModelCategory, string | null>;
  traces: ProviderDebugTrace[];
  diff: CatalogSnapshotDiff;
  overrides: CatalogOverrides;
}

export interface DiscoveryFetchOptions {
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  nowMs?: number;
  allowLlamaEmergencyFallback?: boolean;
}

export interface ProviderFetchResult {
  models: RawDiscoveredModel[];
  trace: ProviderDebugTrace;
}
