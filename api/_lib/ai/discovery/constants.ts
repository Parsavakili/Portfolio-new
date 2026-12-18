import type {
  CatalogOverrides,
  ModelCategory,
  RawDiscoveredModel,
} from './types';

export const LLAMA_EXCLUDE_RE = /llama|meta-llama/i;

export type LlamaPolicyDecision = 'allow-primary' | 'allow-emergency' | 'drop-llama';

const LLAMA_FAMILY_MATCH_RE = /\bllama\d*(?:\.\d+)*\b|meta-llama/i;
const LLAMA_UTILITY_DROP_RE = /guard|shield|safety|prompt-guard|embed|rerank|whisper|tts|audio|ocr/i;
const LLAMA_SMALL_SIZE_RE = /(?:^|[-_/\s])(1|3|4|7|8|11)b(?:$|[-_/\s:])/i;
const LLAMA_MOE_LARGE_RE = /17b-16e|17b-128e/i;
const LLAMA_LARGE_CHAT_RE =
  /(?:^|[-_/\s])(70|90|120|405)b(?:$|[-_/\s:])|maverick|scout|17b-16e|17b-128e/i;

export function resolveDefaultAllowLlamaEmergencyFallback(
  env: Record<string, string | undefined> = process.env
): boolean {
  const raw = String(env.ALLOW_LLAMA_EMERGENCY_FALLBACK ?? '').trim().toLowerCase();
  if (raw === 'false' || raw === '0' || raw === 'off' || raw === 'no') return false;
  return true;
}

export function evaluateLlamaPolicy(
  id: string,
  displayName: string,
  allowEmergency: boolean
): LlamaPolicyDecision {
  const text = `${id} ${displayName}`.trim();
  if (!LLAMA_FAMILY_MATCH_RE.test(text)) {
    return 'allow-primary';
  }
  if (!allowEmergency) {
    return 'drop-llama';
  }
  if (LLAMA_UTILITY_DROP_RE.test(text)) {
    return 'drop-llama';
  }
  if (LLAMA_SMALL_SIZE_RE.test(text) && !LLAMA_MOE_LARGE_RE.test(text)) {
    return 'drop-llama';
  }
  if (LLAMA_LARGE_CHAT_RE.test(text)) {
    return 'allow-emergency';
  }
  return 'drop-llama';
}

export const NON_CHAT_EXCLUDE_RE =
  /embed|rerank|parse|guard|shield|safety|whisper|tts|orpheus|ocr|diffusion|flux|riva|bionemo|kumo-|decision-8b|imagen|veo|lyria|aqa|bison|gecko|moderation|audio-preview|realtime|transcribe|speech|canary|parakeet|cosmos|paligemma|vila|deplot|neva|clip|sdxl|stable-diffusion/i;

export const CODING_MODEL_RE =
  /coder|codestral|devstral|step-5|step-|kimi|deepseek-v|gpt-4\.1|sonnet|swe|code/i;

export const REASONING_MODEL_RE =
  /deepseek-r|r1|qwq|thinking|reasoning|ultra|inkling-2-small|o3|o4|pro/i;

export const VISION_MODEL_RE = /-vl-|vision|pixtral|multimodal/i;

export const FAST_MODEL_RE =
  /flash-lite|flash|lite|mini|bolt|lightning|nano|small|20b|instant|haiku/i;

export const DISCOVERY_CATEGORIES: readonly ModelCategory[] = [
  'fast',
  'coding',
  'reasoning',
  'vision',
  'general',
] as const;

export const DISCOVERY_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
export const DISCOVERY_MAX_MODELS = 100;
export const DISCOVERY_MAX_EMERGENCY_LLAMA_MODELS = 10;
export const DISCOVERY_MAX_PER_CATEGORY = 20;
export const DISCOVERY_PROVIDER_TIMEOUT_MS = 8000;
export const DISCOVERY_NEW_CREATED_WINDOW_MS = 60 * 24 * 60 * 60 * 1000; // 60 days
export const DISCOVERY_NEW_SEEN_WINDOW_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
export const DISCOVERY_MAX_OVERRIDE_IDS = 120;

export const DEFAULT_CATALOG_OVERRIDES: CatalogOverrides = {
  pinnedIds: [],
  hiddenIds: [],
  categoryOverrides: {},
  autoRefreshHours: 6,
  allowLlamaEmergencyFallback: resolveDefaultAllowLlamaEmergencyFallback(),
};

export const DISCOVERY_CATEGORY_WEIGHTS: Record<
  ModelCategory,
  { recency: number; capability: number; speed: number; health: number }
> = {
  fast: { recency: 0.2, capability: 0.2, speed: 0.4, health: 0.2 },
  coding: { recency: 0.25, capability: 0.45, speed: 0.1, health: 0.2 },
  reasoning: { recency: 0.25, capability: 0.5, speed: 0.05, health: 0.2 },
  vision: { recency: 0.25, capability: 0.4, speed: 0.15, health: 0.2 },
  general: { recency: 0.3, capability: 0.35, speed: 0.15, health: 0.2 },
};

export const NVIDIA_CURATED_METADATA: Record<
  string,
  Partial<RawDiscoveredModel>
> = {
  'nvidia/nemotron-3.5-bolt-e4b': {
    displayName: 'Nemotron 3.5 Bolt E4B',
    contextLength: 131_072,
    supportsVision: false,
    supportsReasoning: false,
    supportsTools: true,
    curatedPriority: 14,
    avgLatencyMs: 420,
  },
  'nvidia/nemotron-3.5-lightning-30b-a3b': {
    displayName: 'Nemotron 3.5 Lightning 30B',
    contextLength: 262_144,
    supportsVision: false,
    supportsReasoning: true,
    supportsTools: true,
    curatedPriority: 15,
    avgLatencyMs: 650,
  },
  'nvidia/nemotron-3.5-super-vl-120b-a12b': {
    displayName: 'Nemotron 3.5 Super VL 120B',
    contextLength: 262_144,
    supportsVision: true,
    supportsReasoning: true,
    supportsTools: true,
    curatedPriority: 16,
    avgLatencyMs: 1450,
  },
  'nvidia/nemotron-3.5-ultra-400b-a32b': {
    displayName: 'Nemotron 3.5 Ultra 400B',
    contextLength: 262_144,
    supportsVision: false,
    supportsReasoning: true,
    supportsTools: true,
    curatedPriority: 15,
    avgLatencyMs: 2200,
  },
  'stepfun-ai/step-5-preview': {
    displayName: 'Step-5 Preview',
    contextLength: 262_144,
    supportsVision: false,
    supportsReasoning: true,
    supportsTools: true,
    curatedPriority: 16,
    avgLatencyMs: 1100,
  },
  'thinkingmachines/inkling-2-small': {
    displayName: 'Inkling 2 Small',
    contextLength: 262_144,
    supportsVision: false,
    supportsReasoning: true,
    supportsTools: true,
    curatedPriority: 15,
    avgLatencyMs: 950,
  },
  'thinkingmachines/inkling-2-mini': {
    displayName: 'Inkling 2 Mini',
    contextLength: 131_072,
    supportsVision: false,
    supportsReasoning: true,
    supportsTools: true,
    curatedPriority: 14,
    avgLatencyMs: 550,
  },
};

export const COLD_BOOT_FALLBACK_MODELS: readonly RawDiscoveredModel[] = [
  {
    id: 'gemini-3.5-flash-lite',
    displayName: 'Gemini 3.5 Flash Lite',
    provider: 'gemini',
    contextLength: 1_048_576,
    maxOutputTokens: 65_536,
    supportsVision: true,
    supportsReasoning: false,
    supportsTools: true,
    isFree: true,
    curatedPriority: 18,
    avgLatencyMs: 380,
  },
  {
    id: 'nvidia/nemotron-3.5-bolt-e4b',
    displayName: 'Nemotron 3.5 Bolt E4B',
    provider: 'nvidia',
    contextLength: 131_072,
    supportsVision: false,
    supportsReasoning: false,
    supportsTools: true,
    isFree: true,
    curatedPriority: 14,
    avgLatencyMs: 420,
  },
  {
    id: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    displayName: 'Nemotron 3.5 Lightning 30B',
    provider: 'nvidia',
    contextLength: 262_144,
    supportsVision: false,
    supportsReasoning: true,
    supportsTools: true,
    isFree: true,
    curatedPriority: 15,
    avgLatencyMs: 650,
  },
  {
    id: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
    displayName: 'Nemotron 3.5 Super VL 120B',
    provider: 'nvidia',
    contextLength: 262_144,
    supportsVision: true,
    supportsReasoning: true,
    supportsTools: true,
    isFree: true,
    curatedPriority: 16,
    avgLatencyMs: 1450,
  },
  {
    id: 'stepfun-ai/step-5-preview',
    displayName: 'Step-5 Preview',
    provider: 'nvidia',
    contextLength: 262_144,
    supportsVision: false,
    supportsReasoning: true,
    supportsTools: true,
    isFree: true,
    curatedPriority: 16,
    avgLatencyMs: 1100,
  },
  {
    id: 'thinkingmachines/inkling-2-small',
    displayName: 'Inkling 2 Small',
    provider: 'nvidia',
    contextLength: 262_144,
    supportsVision: false,
    supportsReasoning: true,
    supportsTools: true,
    isFree: true,
    curatedPriority: 15,
    avgLatencyMs: 950,
  },
  {
    id: 'thinkingmachines/inkling-2-mini',
    displayName: 'Inkling 2 Mini',
    provider: 'nvidia',
    contextLength: 131_072,
    supportsVision: false,
    supportsReasoning: true,
    supportsTools: true,
    isFree: true,
    curatedPriority: 14,
    avgLatencyMs: 550,
  },
  {
    id: 'openrouter/free',
    displayName: 'OpenRouter Free Auto',
    provider: 'openrouter',
    contextLength: 131_072,
    supportsVision: false,
    supportsReasoning: true,
    supportsTools: true,
    isFree: true,
    curatedPriority: 10,
    avgLatencyMs: 900,
  },
];
