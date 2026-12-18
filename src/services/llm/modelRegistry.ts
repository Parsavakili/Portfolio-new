/**
 * Central Multi-Provider Model Registry
 *
 * Registers all existing Gemini, NVIDIA NIM, Kumo, and Multi-Agent
 * Orchestration models PLUS the 3 required OrcaRouter models with full
 * capability flags, zero-timeout defaults (`executionTimeoutMs: null`),
 * tier permissions, and cost profiles.
 */

import type { UserTier } from '../tiers/tierPolicyEngine';

export type LlmProviderId = 'orcarouter' | 'gemini' | 'nvidia' | 'orchestrator';

export type ModelStatus = 'active' | 'beta' | 'deprecated' | 'disabled';

export interface ModelCapabilities {
  streaming: boolean;
  vision: boolean;
  fileUpload: boolean;
  voice: boolean;
  toolCalling: boolean;
  structuredJson: boolean;
  longReasoning: boolean;
}

export interface ModelDefaultParams {
  temperature: number;
  top_p: number;
  max_tokens: number;
  presence_penalty: number;
  frequency_penalty: number;
  /** Always null (infinite wait) under the Universal Zero-Timeout Law. */
  executionTimeoutMs: null;
  systemPromptOverride: string | null;
}

export interface ModelCostProfile {
  inputPer1MTokensUsd: number;
  outputPer1MTokensUsd: number;
  isFree: boolean;
  currency: 'USD';
}

export interface RegisteredModel {
  id: string;
  displayName: string;
  provider: LlmProviderId;
  version: string;
  lastUpdated: string;
  status: ModelStatus;
  capabilities: ModelCapabilities;
  defaults: ModelDefaultParams;
  allowedTiers: UserTier[];
  costProfile: ModelCostProfile;
  descriptionEn?: string;
  descriptionFa?: string;
  tags?: string[];
}

export const ORCAROUTER_BASE_URL = 'https://api.orcarouter.ai/v1';

export const ORCAROUTER_MODEL_IDS = [
  'orcarouter/free',
  'deepseek/deepseek-v4.1-flash-1214-free',
  'z-ai/glm-5.3-flash-free',
] as const;

export type OrcaRouterModelId = (typeof ORCAROUTER_MODEL_IDS)[number];

export function isOrcaRouterModelId(
  modelId?: string | null
): modelId is OrcaRouterModelId {
  return Boolean(
    modelId && (ORCAROUTER_MODEL_IDS as readonly string[]).includes(modelId.trim())
  );
}

export const GEMINI_FALLBACK_MODEL_ID = 'gemini-3.5-flash' as const;

export const BUILTIN_MODEL_REGISTRY: readonly RegisteredModel[] = [
  // ── OrcaRouter Models (Required Phase 1 Free & Fast Models) ───────────────
  {
    id: 'orcarouter/free',
    displayName: 'OrcaRouter Auto (Free)',
    provider: 'orcarouter',
    version: '1.0',
    lastUpdated: '2026-12-16',
    status: 'active',
    capabilities: {
      streaming: true,
      vision: false,
      fileUpload: true,
      voice: false,
      toolCalling: true,
      structuredJson: true,
      longReasoning: true,
    },
    defaults: {
      temperature: 0.7,
      top_p: 0.95,
      max_tokens: 8192,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    allowedTiers: ['guest', 'regular', 'vip', 'admin'],
    costProfile: {
      inputPer1MTokensUsd: 0,
      outputPer1MTokensUsd: 0,
      isFree: true,
      currency: 'USD',
    },
    descriptionEn: 'General auto-routed free tier via OrcaRouter OpenAI-compatible API.',
    descriptionFa: 'مدل خودکار رایگان OrcaRouter برای پاسخ‌های عمومی و سریع.',
    tags: ['free', 'auto', 'general', 'orcarouter'],
  },
  {
    id: 'deepseek/deepseek-v4.1-flash-1214-free',
    displayName: 'DeepSeek V4.1 Flash (Free)',
    provider: 'orcarouter',
    version: '4.1-1214',
    lastUpdated: '2026-12-16',
    status: 'active',
    capabilities: {
      streaming: true,
      vision: false,
      fileUpload: true,
      voice: false,
      toolCalling: true,
      structuredJson: true,
      longReasoning: true,
    },
    defaults: {
      temperature: 0.6,
      top_p: 0.95,
      max_tokens: 16384,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    allowedTiers: ['guest', 'regular', 'vip', 'admin'],
    costProfile: {
      inputPer1MTokensUsd: 0,
      outputPer1MTokensUsd: 0,
      isFree: true,
      currency: 'USD',
    },
    descriptionEn: 'Fast reasoning & general-purpose free model on OrcaRouter.',
    descriptionFa: 'مدل سریع استدلالی و عمومی DeepSeek V4.1 Flash رایگان.',
    tags: ['free', 'reasoning', 'coding', 'orcarouter'],
  },
  {
    id: 'z-ai/glm-5.3-flash-free',
    displayName: 'Z.AI GLM 5.3 Flash (Free)',
    provider: 'orcarouter',
    version: '5.3-flash',
    lastUpdated: '2026-12-16',
    status: 'active',
    capabilities: {
      streaming: true,
      vision: false,
      fileUpload: true,
      voice: false,
      toolCalling: true,
      structuredJson: true,
      longReasoning: false,
    },
    defaults: {
      temperature: 0.7,
      top_p: 0.95,
      max_tokens: 8192,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    allowedTiers: ['guest', 'regular', 'vip', 'admin'],
    costProfile: {
      inputPer1MTokensUsd: 0,
      outputPer1MTokensUsd: 0,
      isFree: true,
      currency: 'USD',
    },
    descriptionEn: 'Fast multilingual (Persian/English) general-purpose model on OrcaRouter.',
    descriptionFa: 'مدل چندزبانه فوق‌سریع GLM 5.3 Flash رایگان (عالی برای فارسی و انگلیسی).',
    tags: ['free', 'multilingual', 'persian', 'fast', 'orcarouter'],
  },

  // ── Multi-Agent Orchestration Modes ────────────────────────────────────────
  {
    id: 'smart-orchestrator',
    displayName: 'Smart Multi-Model Mode',
    provider: 'orchestrator',
    version: '2.0',
    lastUpdated: '2026-12-16',
    status: 'active',
    capabilities: {
      streaming: true,
      vision: true,
      fileUpload: true,
      voice: true,
      toolCalling: true,
      structuredJson: true,
      longReasoning: true,
    },
    defaults: {
      temperature: 0.65,
      top_p: 0.95,
      max_tokens: 16384,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    allowedTiers: ['regular', 'vip', 'admin'],
    costProfile: {
      inputPer1MTokensUsd: 0.35,
      outputPer1MTokensUsd: 1.1,
      isFree: false,
      currency: 'USD',
    },
    tags: ['orchestrator', 'smart'],
  },
  {
    id: 'symphony-orchestrator',
    displayName: 'Symphony Mode (Council of Scientists)',
    provider: 'orchestrator',
    version: '1.0',
    lastUpdated: '2026-12-16',
    status: 'active',
    capabilities: {
      streaming: true,
      vision: true,
      fileUpload: true,
      voice: false,
      toolCalling: true,
      structuredJson: true,
      longReasoning: true,
    },
    defaults: {
      temperature: 0.4,
      top_p: 0.95,
      max_tokens: 16384,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    allowedTiers: ['vip', 'admin'],
    costProfile: {
      inputPer1MTokensUsd: 1.2,
      outputPer1MTokensUsd: 3.6,
      isFree: false,
      currency: 'USD',
    },
    tags: ['orchestrator', 'symphony', 'peer-review'],
  },
  {
    id: 'autonomous-agent',
    displayName: 'Autonomous Agent Mode (ReAct Loop)',
    provider: 'orchestrator',
    version: '1.0',
    lastUpdated: '2026-12-16',
    status: 'active',
    capabilities: {
      streaming: true,
      vision: true,
      fileUpload: true,
      voice: false,
      toolCalling: true,
      structuredJson: true,
      longReasoning: true,
    },
    defaults: {
      temperature: 0.35,
      top_p: 0.95,
      max_tokens: 16384,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    allowedTiers: ['vip', 'admin'],
    costProfile: {
      inputPer1MTokensUsd: 1.4,
      outputPer1MTokensUsd: 4.0,
      isFree: false,
      currency: 'USD',
    },
    tags: ['orchestrator', 'agent', 'react'],
  },
  {
    id: 'academic-writer',
    displayName: 'Academic Paper Writer (Publication)',
    provider: 'orchestrator',
    version: '1.0',
    lastUpdated: '2026-12-16',
    status: 'active',
    capabilities: {
      streaming: true,
      vision: true,
      fileUpload: true,
      voice: false,
      toolCalling: true,
      structuredJson: true,
      longReasoning: true,
    },
    defaults: {
      temperature: 0.3,
      top_p: 0.92,
      max_tokens: 32768,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    allowedTiers: ['vip', 'admin'],
    costProfile: {
      inputPer1MTokensUsd: 1.5,
      outputPer1MTokensUsd: 4.5,
      isFree: false,
      currency: 'USD',
    },
    tags: ['orchestrator', 'academic', 'latex'],
  },

  // ── Google Gemini Models ──────────────────────────────────────────────────
  {
    id: 'gemini-3.5-flash',
    displayName: 'Gemini 3.5 Flash',
    provider: 'gemini',
    version: '3.5',
    lastUpdated: '2026-12-16',
    status: 'active',
    capabilities: {
      streaming: true,
      vision: true,
      fileUpload: true,
      voice: true,
      toolCalling: true,
      structuredJson: true,
      longReasoning: true,
    },
    defaults: {
      temperature: 0.7,
      top_p: 0.95,
      max_tokens: 8192,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    allowedTiers: ['guest', 'regular', 'vip', 'admin'],
    costProfile: {
      inputPer1MTokensUsd: 0.15,
      outputPer1MTokensUsd: 0.6,
      isFree: true,
      currency: 'USD',
    },
    tags: ['gemini', 'vision', 'voice', 'fallback'],
  },
  {
    id: 'gemini-3.5-flash-lite',
    displayName: 'Gemini 3.5 Flash Lite',
    provider: 'gemini',
    version: '3.5',
    lastUpdated: '2026-12-17',
    status: 'active',
    capabilities: {
      streaming: true,
      vision: true,
      fileUpload: true,
      voice: true,
      toolCalling: true,
      structuredJson: true,
      longReasoning: false,
    },
    defaults: {
      temperature: 0.7,
      top_p: 0.95,
      max_tokens: 8192,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    allowedTiers: ['guest', 'regular', 'vip', 'admin'],
    costProfile: {
      inputPer1MTokensUsd: 0.1,
      outputPer1MTokensUsd: 0.4,
      isFree: true,
      currency: 'USD',
    },
    tags: ['gemini', 'stable', 'vision'],
  },

  // ── NVIDIA NIM & Kumo Specialist Models ───────────────────────────────────
  {
    id: 'nvidia/nemotron-3-ultra-550b-a55b',
    displayName: 'NVIDIA Nemotron 3 Ultra 550B',
    provider: 'nvidia',
    version: '3.0-ultra',
    lastUpdated: '2026-12-16',
    status: 'active',
    capabilities: {
      streaming: true,
      vision: false,
      fileUpload: true,
      voice: false,
      toolCalling: true,
      structuredJson: true,
      longReasoning: true,
    },
    defaults: {
      temperature: 0.6,
      top_p: 0.95,
      max_tokens: 16384,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    allowedTiers: ['vip', 'admin'],
    costProfile: {
      inputPer1MTokensUsd: 0.9,
      outputPer1MTokensUsd: 2.4,
      isFree: false,
      currency: 'USD',
    },
    tags: ['nvidia', 'deep-reasoning', 'math', 'physics'],
  },
  {
    id: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
    displayName: 'NVIDIA Nemotron 3.5 Super VL 120B',
    provider: 'nvidia',
    version: '3.5-vl',
    lastUpdated: '2026-12-16',
    status: 'active',
    capabilities: {
      streaming: true,
      vision: true,
      fileUpload: true,
      voice: false,
      toolCalling: true,
      structuredJson: true,
      longReasoning: true,
    },
    defaults: {
      temperature: 0.8,
      top_p: 0.95,
      max_tokens: 16384,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    allowedTiers: ['vip', 'admin'],
    costProfile: {
      inputPer1MTokensUsd: 0.6,
      outputPer1MTokensUsd: 1.8,
      isFree: false,
      currency: 'USD',
    },
    tags: ['nvidia', 'vision', 'reasoning'],
  },
  {
    id: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    displayName: 'NVIDIA Nemotron 3.5 Lightning 30B',
    provider: 'nvidia',
    version: '3.5-lightning',
    lastUpdated: '2026-12-16',
    status: 'active',
    capabilities: {
      streaming: true,
      vision: false,
      fileUpload: true,
      voice: false,
      toolCalling: true,
      structuredJson: true,
      longReasoning: true,
    },
    defaults: {
      temperature: 0.7,
      top_p: 0.95,
      max_tokens: 16384,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    allowedTiers: ['regular', 'vip', 'admin'],
    costProfile: {
      inputPer1MTokensUsd: 0.2,
      outputPer1MTokensUsd: 0.6,
      isFree: false,
      currency: 'USD',
    },
    tags: ['nvidia', 'fast-reasoning'],
  },
  {
    id: 'nvidia/nemotron-3.5-bolt-e4b',
    displayName: 'NVIDIA Nemotron 3.5 Bolt E4B',
    provider: 'nvidia',
    version: '3.5-bolt',
    lastUpdated: '2026-12-16',
    status: 'active',
    capabilities: {
      streaming: true,
      vision: false,
      fileUpload: false,
      voice: false,
      toolCalling: true,
      structuredJson: true,
      longReasoning: true,
    },
    defaults: {
      temperature: 0.9,
      top_p: 0.95,
      max_tokens: 4096,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    allowedTiers: ['guest', 'regular', 'vip', 'admin'],
    costProfile: {
      inputPer1MTokensUsd: 0.05,
      outputPer1MTokensUsd: 0.15,
      isFree: true,
      currency: 'USD',
    },
    tags: ['nvidia', 'fast'],
  },
  {
    id: 'moonshotai/kimi-k3.1-pro',
    displayName: 'Moonshot Kimi K3.1 Pro',
    provider: 'nvidia',
    version: '3.1-pro',
    lastUpdated: '2026-12-16',
    status: 'active',
    capabilities: {
      streaming: true,
      vision: true,
      fileUpload: true,
      voice: false,
      toolCalling: true,
      structuredJson: true,
      longReasoning: true,
    },
    defaults: {
      temperature: 0.5,
      top_p: 0.95,
      max_tokens: 16384,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    allowedTiers: ['vip', 'admin'],
    costProfile: {
      inputPer1MTokensUsd: 0.6,
      outputPer1MTokensUsd: 2.0,
      isFree: false,
      currency: 'USD',
    },
    tags: ['nvidia', 'coding', 'architecture', 'vision'],
  },
  {
    id: 'minimaxai/minimax-m3.1-flash',
    displayName: 'MiniMax M3.1 Flash',
    provider: 'nvidia',
    version: '3.1-flash',
    lastUpdated: '2026-12-16',
    status: 'active',
    capabilities: {
      streaming: true,
      vision: true,
      fileUpload: true,
      voice: false,
      toolCalling: true,
      structuredJson: true,
      longReasoning: false,
    },
    defaults: {
      temperature: 0.8,
      top_p: 0.95,
      max_tokens: 16384,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    allowedTiers: ['regular', 'vip', 'admin'],
    costProfile: {
      inputPer1MTokensUsd: 0.2,
      outputPer1MTokensUsd: 0.7,
      isFree: false,
      currency: 'USD',
    },
    tags: ['nvidia', 'vision', 'long-output'],
  },
  {
    id: 'z-ai/glm-5.3-flash',
    displayName: 'Z.AI GLM 5.3 Flash (NIM)',
    provider: 'nvidia',
    version: '5.3-nim',
    lastUpdated: '2026-12-16',
    status: 'active',
    capabilities: {
      streaming: true,
      vision: false,
      fileUpload: true,
      voice: false,
      toolCalling: true,
      structuredJson: true,
      longReasoning: false,
    },
    defaults: {
      temperature: 0.7,
      top_p: 0.95,
      max_tokens: 8192,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    allowedTiers: ['guest', 'regular', 'vip', 'admin'],
    costProfile: {
      inputPer1MTokensUsd: 0.08,
      outputPer1MTokensUsd: 0.25,
      isFree: true,
      currency: 'USD',
    },
    tags: ['nvidia', 'fast', 'analytical'],
  },
  {
    id: 'perplexity-ai/pplx-decider-v1.3',
    displayName: 'Perplexity Decider v1.3',
    provider: 'nvidia',
    version: '1.3',
    lastUpdated: '2026-12-16',
    status: 'active',
    capabilities: {
      streaming: false,
      vision: false,
      fileUpload: false,
      voice: false,
      toolCalling: false,
      structuredJson: true,
      longReasoning: false,
    },
    defaults: {
      temperature: 0.1,
      top_p: 0.9,
      max_tokens: 2048,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    allowedTiers: ['regular', 'vip', 'admin'],
    costProfile: {
      inputPer1MTokensUsd: 0.1,
      outputPer1MTokensUsd: 0.2,
      isFree: false,
      currency: 'USD',
    },
    tags: ['nvidia', 'decision'],
  },
  {
    id: 'nvidia/nemotron-3.5-decision-8b',
    displayName: 'NVIDIA Nemotron 3.5 Decision 8B',
    provider: 'nvidia',
    version: '3.5-decision',
    lastUpdated: '2026-12-16',
    status: 'active',
    capabilities: {
      streaming: false,
      vision: false,
      fileUpload: false,
      voice: false,
      toolCalling: false,
      structuredJson: true,
      longReasoning: false,
    },
    defaults: {
      temperature: 0.1,
      top_p: 0.9,
      max_tokens: 2048,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    allowedTiers: ['regular', 'vip', 'admin'],
    costProfile: {
      inputPer1MTokensUsd: 0.05,
      outputPer1MTokensUsd: 0.1,
      isFree: false,
      currency: 'USD',
    },
    tags: ['nvidia', 'decision', 'router'],
  },
  {
    id: 'kumo-tabular',
    displayName: 'NVIDIA Kumo Tabular',
    provider: 'nvidia',
    version: '1.0',
    lastUpdated: '2026-12-16',
    status: 'active',
    capabilities: {
      streaming: false,
      vision: false,
      fileUpload: true,
      voice: false,
      toolCalling: false,
      structuredJson: true,
      longReasoning: false,
    },
    defaults: {
      temperature: 0,
      top_p: 1,
      max_tokens: 4096,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    allowedTiers: ['vip', 'admin'],
    costProfile: {
      inputPer1MTokensUsd: 0.4,
      outputPer1MTokensUsd: 0.4,
      isFree: false,
      currency: 'USD',
    },
    tags: ['nvidia', 'tabular'],
  },
  {
    id: 'kumo-relational',
    displayName: 'NVIDIA Kumo Relational',
    provider: 'nvidia',
    version: '1.0',
    lastUpdated: '2026-12-16',
    status: 'active',
    capabilities: {
      streaming: false,
      vision: false,
      fileUpload: true,
      voice: false,
      toolCalling: false,
      structuredJson: true,
      longReasoning: false,
    },
    defaults: {
      temperature: 0,
      top_p: 1,
      max_tokens: 4096,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    allowedTiers: ['vip', 'admin'],
    costProfile: {
      inputPer1MTokensUsd: 0.5,
      outputPer1MTokensUsd: 0.5,
      isFree: false,
      currency: 'USD',
    },
    tags: ['nvidia', 'relational'],
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Adapter-Backed Live Model Registry Store
// ─────────────────────────────────────────────────────────────────────────────

export interface ModelRegistryStorageAdapter {
  readonly name: string;
  readOverrides(): Record<string, Partial<RegisteredModel>> | null;
  writeOverrides(overrides: Record<string, Partial<RegisteredModel>>): void;
  clear(): void;
}

const REGISTRY_LS_KEY = 'parsa_ai_model_registry_overrides_v1';

export class MemoryModelRegistryAdapter implements ModelRegistryStorageAdapter {
  public readonly name = 'memory';
  private data: Record<string, Partial<RegisteredModel>> | null = null;

  readOverrides(): Record<string, Partial<RegisteredModel>> | null {
    return this.data ? structuredClone(this.data) : null;
  }

  writeOverrides(overrides: Record<string, Partial<RegisteredModel>>): void {
    this.data = structuredClone(overrides);
  }

  clear(): void {
    this.data = null;
  }
}

export class LocalStorageModelRegistryAdapter
  implements ModelRegistryStorageAdapter
{
  public readonly name = 'localStorage';

  private getStorage(): Storage | null {
    try {
      return typeof globalThis !== 'undefined' && 'localStorage' in globalThis
        ? globalThis.localStorage
        : null;
    } catch {
      return null;
    }
  }

  readOverrides(): Record<string, Partial<RegisteredModel>> | null {
    const storage = this.getStorage();
    if (!storage) return null;
    try {
      const raw = storage.getItem(REGISTRY_LS_KEY);
      return raw
        ? (JSON.parse(raw) as Record<string, Partial<RegisteredModel>>)
        : null;
    } catch {
      return null;
    }
  }

  writeOverrides(overrides: Record<string, Partial<RegisteredModel>>): void {
    const storage = this.getStorage();
    if (!storage) return;
    try {
      storage.setItem(REGISTRY_LS_KEY, JSON.stringify(overrides));
    } catch {
      // Ignore quota errors
    }
  }

  clear(): void {
    const storage = this.getStorage();
    if (!storage) return;
    try {
      storage.removeItem(REGISTRY_LS_KEY);
    } catch {
      // Ignore errors
    }
  }
}

function createDefaultRegistryAdapter(): ModelRegistryStorageAdapter {
  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
    return new LocalStorageModelRegistryAdapter();
  }
  return new MemoryModelRegistryAdapter();
}

export class CentralModelRegistry {
  private adapter: ModelRegistryStorageAdapter;
  private customModels = new Map<string, RegisteredModel>();
  private overrides: Record<string, Partial<RegisteredModel>> = {};

  constructor(
    adapter: ModelRegistryStorageAdapter = createDefaultRegistryAdapter()
  ) {
    this.adapter = adapter;
    this.overrides = adapter.readOverrides() ?? {};
  }

  setAdapter(adapter: ModelRegistryStorageAdapter): void {
    this.adapter = adapter;
    this.overrides = adapter.readOverrides() ?? {};
  }

  listAll(options: { includeDisabled?: boolean } = {}): RegisteredModel[] {
    const map = new Map<string, RegisteredModel>();
    for (const base of BUILTIN_MODEL_REGISTRY) {
      map.set(base.id, this.applyOverride(base));
    }
    for (const custom of this.customModels.values()) {
      map.set(custom.id, this.applyOverride(custom));
    }
    const all = Array.from(map.values());
    if (options.includeDisabled) return all;
    return all.filter((m) => m.status !== 'disabled');
  }

  getById(id: string): RegisteredModel | null {
    const trimmed = id.trim();
    const base =
      this.customModels.get(trimmed) ??
      BUILTIN_MODEL_REGISTRY.find((m) => m.id === trimmed);
    if (!base) return null;
    return this.applyOverride(base);
  }

  listForTier(tier: UserTier): RegisteredModel[] {
    return this.listAll().filter(
      (m) => m.status !== 'disabled' && m.allowedTiers.includes(tier)
    );
  }

  listByProvider(provider: LlmProviderId): RegisteredModel[] {
    return this.listAll().filter((m) => m.provider === provider);
  }

  registerModel(model: RegisteredModel): RegisteredModel {
    const normalized: RegisteredModel = {
      ...structuredClone(model),
      defaults: {
        ...model.defaults,
        executionTimeoutMs: null,
      },
      lastUpdated: model.lastUpdated || new Date().toISOString().slice(0, 10),
    };
    this.customModels.set(normalized.id, normalized);
    return normalized;
  }

  updateModel(
    id: string,
    patch: Partial<Omit<RegisteredModel, 'id'>>
  ): RegisteredModel | null {
    const existing = this.getById(id);
    if (!existing) return null;
    const prev = this.overrides[id] ?? {};
    const mergedPatch: Partial<RegisteredModel> = {
      ...prev,
      ...patch,
      lastUpdated: new Date().toISOString().slice(0, 10),
      capabilities: patch.capabilities
        ? { ...(prev.capabilities ?? existing.capabilities), ...patch.capabilities }
        : prev.capabilities,
      defaults: patch.defaults
        ? {
            ...(prev.defaults ?? existing.defaults),
            ...patch.defaults,
            executionTimeoutMs: null,
          }
        : prev.defaults,
    };
    this.overrides[id] = mergedPatch;
    this.adapter.writeOverrides(this.overrides);
    return this.getById(id);
  }

  resetOverrides(): void {
    this.overrides = {};
    this.adapter.clear();
  }

  private applyOverride(base: RegisteredModel): RegisteredModel {
    const ov = this.overrides[base.id];
    if (!ov) return structuredClone(base);
    return {
      ...structuredClone(base),
      ...ov,
      id: base.id,
      capabilities: { ...base.capabilities, ...(ov.capabilities ?? {}) },
      defaults: {
        ...base.defaults,
        ...(ov.defaults ?? {}),
        executionTimeoutMs: null,
      },
      costProfile: { ...base.costProfile, ...(ov.costProfile ?? {}) },
      allowedTiers: ov.allowedTiers ? [...ov.allowedTiers] : [...base.allowedTiers],
    };
  }
}

export const modelRegistry = new CentralModelRegistry();
