export type ModelCategory = 'coding' | 'reasoning' | 'vision' | 'fast' | 'general';
export type ModelCategoryFilter = 'all' | ModelCategory;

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

export interface DiscoveredModel {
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
  avgLatencyMs?: number;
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
  traces?: ProviderDebugTrace[];
  diff: {
    newlyDiscovered: string[];
    removedIds: string[];
  };
  overrides: CatalogOverrides;
}

export const MODEL_CATEGORY_META: Record<
  ModelCategoryFilter,
  { fa: string; en: string }
> = {
  all: { fa: 'همه', en: 'All' },
  fast: { fa: 'سریع', en: 'Fast' },
  coding: { fa: 'کدنویسی', en: 'Coding' },
  reasoning: { fa: 'استدلال', en: 'Reasoning' },
  vision: { fa: 'تصویر', en: 'Vision' },
  general: { fa: 'همه‌کاره', en: 'General' },
};

export const PROVIDER_LABELS: Record<DiscoveryProviderId, string> = {
  openrouter: 'OpenRouter',
  nvidia: 'NVIDIA NIM',
  gemini: 'Gemini',
  cloudflare: 'Cloudflare AI',
  github: 'GitHub',
  mistral: 'Mistral',
  cerebras: 'Cerebras',
  sambanova: 'SambaNova',
};

export const FRONTEND_LLAMA_EXCLUDE_RE = /llama|meta-llama/i;

export function formatContextTokens(tokens: number): string {
  if (!Number.isFinite(tokens) || tokens <= 0) return '32K';
  if (tokens >= 1_000_000) return `${Math.round((tokens / 1_000_000) * 10) / 10}M`;
  return `${Math.round(tokens / 1024)}K`;
}
