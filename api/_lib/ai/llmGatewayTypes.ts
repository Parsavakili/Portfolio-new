import { enforceBoundedMap, registerMemoryPruner } from '../resourceGuard';

export const GATEWAY_ORCAROUTER_BASE_URL = 'https://api.orcarouter.ai/v1';
export const GATEWAY_HEARTBEAT_INTERVAL_MS = 10_000;
export const GATEWAY_GEMINI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';

export interface GatewayModelUsage {
  internalModelId: string;
  provider: string;
  apiKeySlot: string;
  requests: number;
  inputTokens: number;
  outputTokens: number;
  updatedAt: number;
}

export const GATEWAY_MODEL_USAGE_MAX_ENTRIES = 128;
export const GATEWAY_MODEL_USAGE_TTL_MS = 24 * 60 * 60 * 1000;
export const gatewayModelUsage = new Map<string, GatewayModelUsage>();

registerMemoryPruner('gatewayModelUsage', () => {
  const cutoff = Date.now() - GATEWAY_MODEL_USAGE_TTL_MS;
  return enforceBoundedMap(
    gatewayModelUsage,
    GATEWAY_MODEL_USAGE_MAX_ENTRIES,
    (entry) => entry.updatedAt < cutoff
  );
});

export function getGatewayModelUsageSnapshot(): GatewayModelUsage[] {
  const cutoff = Date.now() - GATEWAY_MODEL_USAGE_TTL_MS;
  enforceBoundedMap(
    gatewayModelUsage,
    GATEWAY_MODEL_USAGE_MAX_ENTRIES,
    (entry) => entry.updatedAt < cutoff
  );
  return [...gatewayModelUsage.values()].map((entry) => ({ ...entry }));
}

export type GatewayTier = 'guest' | 'regular' | 'vip' | 'admin';

export interface GatewayActorIdentity {
  subjectId: string;
  tier: GatewayTier;
  staffRole?: 'super_admin' | 'admin' | 'editor' | 'moderator' | null;
}

export interface GatewayTierConfig {
  tier: GatewayTier;
  rateLimits: { rpm: number | null; rph: number | null; rpd: number | null };
  quotas: {
    sessionMessages: number | null;
    dailyMessages: number | null;
    monthlyMessages: number | null;
    dailyInputTokens: number | null;
    dailyOutputTokens: number | null;
  };
  allowedModels: string[];
  defaultModel: string;
  maxContextTurns: number;
  crawler: {
    allowed: boolean;
    singlePageOnly: boolean;
    maxDepth: number;
    maxPages: number;
    dailyCrawls: number | null;
    maxContextTokensFromCrawl: number;
    jsRendering: boolean;
    relevanceSpider: boolean;
  };
  fileUploads: {
    enabled: boolean;
    allowedMimeTypes: string[];
    maxFileSizeMb: number;
    maxFilesPerMessage: number;
  };
  features: {
    permanentHistory: boolean;
    integrations: boolean;
    symphonyMode: boolean;
    autonomousAgentMode: boolean;
    academicWriterMode: boolean;
    priorityStreaming: boolean;
  };
}

export interface GatewayModelEntry {
  id: string;
  displayName: string;
  provider: 'orcarouter' | 'gemini' | 'nvidia' | 'orchestrator';
  version: string;
  lastUpdated: string;
  status: 'active' | 'beta' | 'deprecated' | 'disabled';
  allowedTiers: GatewayTier[];
  capabilities: {
    streaming: boolean;
    vision: boolean;
    fileUpload: boolean;
    voice: boolean;
    toolCalling: boolean;
    structuredJson: boolean;
    longReasoning: boolean;
  };
  defaults: {
    temperature: number;
    top_p: number;
    max_tokens: number;
    presence_penalty: number;
    frequency_penalty: number;
    executionTimeoutMs: null;
    systemPromptOverride: string | null;
  };
  costProfile: {
    inputPer1MTokensUsd: number;
    outputPer1MTokensUsd: number;
    isFree: boolean;
    currency: 'USD';
  };
}

export const GATEWAY_FREE_MODELS = [
  'orcarouter/free',
  'deepseek/deepseek-v4.1-flash-1214-free',
  'z-ai/glm-5.3-flash-free',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'nvidia/nemotron-3.5-bolt-e4b',
  'z-ai/glm-5.3-flash',
];

export const GATEWAY_REGULAR_MODELS = [
  ...GATEWAY_FREE_MODELS,
  'smart-orchestrator',
  'nvidia/nemotron-3.5-lightning-30b-a3b',
  'minimaxai/minimax-m3.1-flash',
  'nvidia/nemotron-3.5-decision-8b',
  'perplexity-ai/pplx-decider-v1.3',
];
