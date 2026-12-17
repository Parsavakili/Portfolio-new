import crypto from 'node:crypto';
import { enforceBoundedMap, registerMemoryPruner } from './resourceGuard';

/**
 * Centralized task-based Gemini model routing, automatic retry chains, and
 * transparent error diagnostics (inlined into api/index.ts via scripts/build-api.mjs).
 *
 * Intentionally omits `thinkingConfig` parameters from `generateContent` /
 * `generateContentStream` configs on `-lite` models and automatically strips
 * `thinkingConfig` on 400 INVALID_ARGUMENT responses across Gemini SDK/endpoint versions.
 */

export const MAIN_MODEL_CHAIN = [
  'gemini-3.5-flash',
  'gemini-3.5-flash-preview',
  'gemini-3-flash-preview',
  'gemini-2.5-flash',
] as const;

export const REFINER_TEXT_MODEL = 'gemini-2.5-flash-lite' as const;
export const REFINER_AUDIO_MODEL = 'gemini-2.5-flash' as const;

export const GEMINI_MODELS = {
  /** Stage 2 primary answer engine */
  MAIN_ANSWER_ENGINE: MAIN_MODEL_CHAIN[0],
  /** Stage 2 automatic runtime fallback when primary returns 400 / 404 / 503 */
  MAIN_ANSWER_FALLBACK: MAIN_MODEL_CHAIN[1],
  /** Fast, high-quota model for text-only Stage 1 prompt & search query compilation */
  PROMPT_REFINER_TEXT: REFINER_TEXT_MODEL,
  /** Multimodal model for Stage 1 bilingual Persian+English audio transcription + compilation */
  PROMPT_REFINER_AUDIO: REFINER_AUDIO_MODEL,
} as const;

export type TaskGeminiModelId = (typeof GEMINI_MODELS)[keyof typeof GEMINI_MODELS];

export const DEFAULT_FAST_CHAT_MODEL_ID = 'nvidia/nemotron-3.5-bolt-e4b' as const;

export const SMART_ORCHESTRATOR_MODEL_ID = 'smart-orchestrator' as const;
export const SYMPHONY_ORCHESTRATOR_MODEL_ID = 'symphony-orchestrator' as const;
export const AUTONOMOUS_AGENT_MODEL_ID = 'autonomous-agent' as const;
export const ACADEMIC_WRITER_MODEL_ID = 'academic-writer' as const;

export const ORCHESTRATION_MODE_IDS = [
  SMART_ORCHESTRATOR_MODEL_ID,
  SYMPHONY_ORCHESTRATOR_MODEL_ID,
  AUTONOMOUS_AGENT_MODEL_ID,
  ACADEMIC_WRITER_MODEL_ID,
] as const;

export type OrchestrationModeId = (typeof ORCHESTRATION_MODE_IDS)[number];

export const NVIDIA_MODEL_IDS = [
  'nvidia/nemotron-3.5-super-vl-120b-a12b',
  'nvidia/nemotron-3-ultra-550b-a55b',
  'nvidia/nemotron-3.5-lightning-30b-a3b',
  'nvidia/nemotron-3.5-bolt-e4b',
  'moonshotai/kimi-k3.1-pro',
  'minimaxai/minimax-m3.1-flash',
  'z-ai/glm-5.3-flash',
  'perplexity-ai/pplx-decider-v1.3',
  'nvidia/nemotron-3.5-decision-8b',
  'kumo-tabular',
  'kumo-relational',
] as const;

export type NvidiaModelId = (typeof NVIDIA_MODEL_IDS)[number];

export const ORCAROUTER_MODEL_IDS = [
  'orcarouter/free',
  'deepseek/deepseek-v4.1-flash-1214-free',
  'z-ai/glm-5.3-flash-free',
] as const;

export type OrcaRouterModelId = (typeof ORCAROUTER_MODEL_IDS)[number];

export interface DirectModelBinding {
  internalModelId: string;
  provider: 'orcarouter' | 'gemini' | 'nvidia';
  endpoint: string;
  upstreamModelId: string;
  apiKeyEnvVar: string;
  apiKeySlot: string;
}

/** Server-only routing metadata; API secrets never leave this process. */
export const DIRECT_MODEL_BINDINGS: readonly DirectModelBinding[] = [
  { internalModelId: 'orcarouter/free', provider: 'orcarouter', endpoint: 'https://api.orcarouter.ai/v1/chat/completions', upstreamModelId: 'orcarouter/free', apiKeyEnvVar: 'ORCAROUTER_API_KEY', apiKeySlot: 'orcarouter:server' },
  { internalModelId: 'deepseek/deepseek-v4.1-flash-1214-free', provider: 'orcarouter', endpoint: 'https://api.orcarouter.ai/v1/chat/completions', upstreamModelId: 'deepseek/deepseek-v4.1-flash-1214-free', apiKeyEnvVar: 'ORCAROUTER_API_KEY', apiKeySlot: 'orcarouter:server' },
  { internalModelId: 'z-ai/glm-5.3-flash-free', provider: 'orcarouter', endpoint: 'https://api.orcarouter.ai/v1/chat/completions', upstreamModelId: 'z-ai/glm-5.3-flash-free', apiKeyEnvVar: 'ORCAROUTER_API_KEY', apiKeySlot: 'orcarouter:server' },
  { internalModelId: 'gemini-3.5-flash', provider: 'gemini', endpoint: '/api/ai/chat', upstreamModelId: 'gemini-3.5-flash', apiKeyEnvVar: 'GEMINI_API_KEY', apiKeySlot: 'gemini:server' },
  { internalModelId: 'gemini-2.5-flash', provider: 'gemini', endpoint: '/api/ai/chat', upstreamModelId: 'gemini-2.5-flash', apiKeyEnvVar: 'GEMINI_API_KEY', apiKeySlot: 'gemini:server' },
  { internalModelId: 'nvidia/nemotron-3-ultra-550b-a55b', provider: 'nvidia', endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions', upstreamModelId: 'nvidia/nemotron-3-ultra-550b-a55b', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
  { internalModelId: 'nvidia/nemotron-3.5-super-vl-120b-a12b', provider: 'nvidia', endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions', upstreamModelId: 'nvidia/nemotron-3.5-super-vl-120b-a12b', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
  { internalModelId: 'nvidia/nemotron-3.5-lightning-30b-a3b', provider: 'nvidia', endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions', upstreamModelId: 'nvidia/nemotron-3.5-lightning-30b-a3b', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
  { internalModelId: 'nvidia/nemotron-3.5-bolt-e4b', provider: 'nvidia', endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions', upstreamModelId: 'nvidia/nemotron-3.5-bolt-e4b', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
  { internalModelId: 'moonshotai/kimi-k3.1-pro', provider: 'nvidia', endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions', upstreamModelId: 'moonshotai/kimi-k3.1-pro', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
  { internalModelId: 'minimaxai/minimax-m3.1-flash', provider: 'nvidia', endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions', upstreamModelId: 'minimaxai/minimax-m3.1-flash', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
  { internalModelId: 'z-ai/glm-5.3-flash', provider: 'nvidia', endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions', upstreamModelId: 'z-ai/glm-5.3-flash', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
  { internalModelId: 'perplexity-ai/pplx-decider-v1.3', provider: 'nvidia', endpoint: 'https://integrate.api.nvidia.com/v1/decisions', upstreamModelId: 'perplexity-ai/pplx-decider-v1.3', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
  { internalModelId: 'nvidia/nemotron-3.5-decision-8b', provider: 'nvidia', endpoint: 'https://integrate.api.nvidia.com/v1/systemone', upstreamModelId: 'nvidia/nemotron-3.5-decision-8b', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
  { internalModelId: 'kumo-tabular', provider: 'nvidia', endpoint: 'https://ai.api.nvidia.com/v1/structured-data/nvidia/kumo-tabular/predictions', upstreamModelId: 'kumo-tabular', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
  { internalModelId: 'kumo-relational', provider: 'nvidia', endpoint: 'https://ai.api.nvidia.com/v1/structured-data/nvidia/kumo-relational/predictions', upstreamModelId: 'kumo-relational', apiKeyEnvVar: 'NVIDIA_API_KEY|CHATBOTHELPER_API_KEY', apiKeySlot: 'nvidia:key-pool' },
] as const;

export function getDirectModelBinding(internalModelId: string): DirectModelBinding | null {
  return DIRECT_MODEL_BINDINGS.find((binding) => binding.internalModelId === internalModelId) ?? null;
}

export function isOrcaRouterModel(model?: string | null): model is OrcaRouterModelId {
  return Boolean(
    model && (ORCAROUTER_MODEL_IDS as readonly string[]).includes(model.trim())
  );
}

export function isSmartOrchestratorModel(model?: string | null): boolean {
  return (model || '').trim() === SMART_ORCHESTRATOR_MODEL_ID;
}

export function isSymphonyOrchestratorModel(model?: string | null): boolean {
  return (model || '').trim() === SYMPHONY_ORCHESTRATOR_MODEL_ID;
}

export function isAutonomousAgentModel(model?: string | null): boolean {
  return (model || '').trim() === AUTONOMOUS_AGENT_MODEL_ID;
}

export function isAcademicWriterModel(model?: string | null): boolean {
  return (model || '').trim() === ACADEMIC_WRITER_MODEL_ID;
}

export function isAnyOrchestrationMode(model?: string | null): model is OrchestrationModeId {
  const trimmed = (model || '').trim();
  return (ORCHESTRATION_MODE_IDS as readonly string[]).includes(trimmed);
}

export function isNvidiaModel(model?: string | null): model is NvidiaModelId {
  return Boolean(
    model && (NVIDIA_MODEL_IDS as readonly string[]).includes(model.trim())
  );
}

/** Stage 1 Token Budget: fast complete JSON in <500ms without thinkingConfig */
export const STAGE1_TOKEN_CONFIG = {
  maxOutputTokens: 650,
} as const;

/** Stage 2 Token Budget: eliminates 20-40s default thinking stalls on capable Flash models */
export const STAGE2_TOKEN_CONFIG = {
  maxOutputTokens: 8192,
  thinkingBudget: 0,
} as const;

/** Independent Stage 1 fast timeout (8s) so Stage 1 never blocks Stage 2 */
export const STAGE1_TIMEOUT_MS = 8_000;

/** Client watchdog: allow up to 45s for the first token (including googleSearch grounding) */
export const STAGE2_FIRST_CHUNK_TIMEOUT_MS = 45_000;

/** Server Stage 2 total budget before first chunk (safely inside client's 45s watchdog) */
export const STAGE2_TOTAL_FIRST_CHUNK_BUDGET_MS = 36_000;

/** Server Stage 2 per-attempt first-chunk timeout when additional fallback models remain */
export const STAGE2_PER_ATTEMPT_FIRST_CHUNK_TIMEOUT_MS = 14_000;

/** Stage 2 watchdog: 20s inactivity timeout reset on every received chunk */
export const STAGE2_CHUNK_IDLE_TIMEOUT_MS = 20_000;

/** Initial stream wait constant */
export const STREAM_TIMEOUT_MS = STAGE2_FIRST_CHUNK_TIMEOUT_MS;

/** Persian footer appended when candidate.finishReason === 'MAX_TOKENS' */
export const MAX_TOKENS_FOOTER_FA =
  '\n\n*(ادامه پاسخ به دلیل محدودیت طول پیام متوقف شد؛ برای دریافت ادامه بنویسید «ادامه بده»)*';

export interface GeminiErrorDiagnostics {
  httpStatus?: number;
  apiCode: string;
  reason: string;
}

/**
 * Extracts structured HTTP status, API error code, and concise sanitized reason
 * from any `@google/genai` SDK or HTTP error object without leaking credentials.
 */
export function extractGeminiErrorDiagnostics(err: unknown): GeminiErrorDiagnostics {
  const rec = err && typeof err === 'object' ? (err as Record<string, unknown>) : null;
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof rec?.message === 'string'
        ? rec.message
        : String(err ?? 'Unknown Gemini API error');

  const explicitStatus =
    typeof rec?.status === 'number' && Number.isFinite(rec.status)
      ? rec.status
      : typeof rec?.statusCode === 'number' && Number.isFinite(rec.statusCode)
        ? rec.statusCode
        : undefined;

  const statusMatch = rawMessage.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
  const httpStatus = explicitStatus ?? (statusMatch ? Number.parseInt(statusMatch[1], 10) : undefined);

  const codeMatch = rawMessage.match(
    /\b(INVALID_ARGUMENT|NOT_FOUND|PERMISSION_DENIED|UNAUTHENTICATED|API_KEY_INVALID|RESOURCE_EXHAUSTED|UNAVAILABLE|INTERNAL|DEADLINE_EXCEEDED|OVERLOADED|FAILED_PRECONDITION)\b/i
  );
  const apiCode =
    codeMatch?.[1]?.toUpperCase() ||
    (httpStatus ? `HTTP_${httpStatus}` : 'GEMINI_API_ERROR');

  // If SDK wraps JSON error payload inside message, try extracting inner message cleanly
  let cleanReason = rawMessage;
  try {
    const jsonStart = rawMessage.indexOf('{');
    if (jsonStart !== -1) {
      const parsed = JSON.parse(rawMessage.slice(jsonStart)) as {
        error?: { message?: string; status?: string; code?: number };
      };
      if (parsed?.error?.message) {
        cleanReason = parsed.error.message;
      }
    }
  } catch {
    // Keep rawMessage
  }

  cleanReason = cleanReason
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[redacted-key]')
    .replace(/nvapi-[0-9A-Za-z_-]{8,}/gi, '[redacted-nvidia-key]')
    .replace(/(?:key|token|authorization)=[^\s&]+/gi, 'key=[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);

  return {
    ...(httpStatus ? { httpStatus } : {}),
    apiCode,
    reason: cleanReason || 'Unknown upstream error',
  };
}

/**
 * Detects 404 / NOT_FOUND / unsupported-model errors returned by the Gemini API.
 */
export function isModelNotFoundOrUnsupportedError(err: unknown): boolean {
  const { httpStatus, apiCode, reason } = extractGeminiErrorDiagnostics(err);
  return (
    httpStatus === 404 ||
    apiCode === 'NOT_FOUND' ||
    /not found for API version/i.test(reason) ||
    /model.*(?:not found|not supported|unsupported|unavailable for|no longer available)/i.test(reason)
  );
}

/**
 * Detects 400 INVALID_ARGUMENT errors specifically mentioning `thinkingConfig` /
 * `thinkingBudget`, so Stage 2 can immediately retry the same model without it.
 */
export function isThinkingConfigArgumentError(err: unknown): boolean {
  const { httpStatus, apiCode, reason } = extractGeminiErrorDiagnostics(err);
  const isBadArg = httpStatus === 400 || apiCode === 'INVALID_ARGUMENT';
  return isBadArg && /thinking(?:_?config|_?budget|_?level)?/i.test(reason);
}

/**
 * Several `-lite` Gemini endpoints (e.g. `gemini-3.5-flash-lite`, `gemini-flash-lite-latest`)
 * reject `thinkingConfig` with a generic `400 INVALID_ARGUMENT: Request contains an invalid argument.`
 * without naming `thinking` in the error body.
 */
export function shouldStripThinkingConfigOn400(err: unknown): boolean {
  if (isThinkingConfigArgumentError(err)) return true;
  const { httpStatus, apiCode, reason } = extractGeminiErrorDiagnostics(err);
  const isBadArg = httpStatus === 400 || apiCode === 'INVALID_ARGUMENT';
  return isBadArg && /(?:^|:\s*)request contains an invalid argument\.?$/i.test(reason.trim());
}

/**
 * Returns false for `-lite` models so we avoid wasted 400 roundtrips on endpoints
 * that do not accept `thinkingConfig`.
 */
export function modelSupportsThinkingConfig(modelName?: string): boolean {
  if (!modelName) return true;
  return !/(?:^|-)lite(?:$|-)/i.test(modelName.trim());
}

/**
 * Returns true if the Gemini error warrants automatic retry on the next model in
 * `MAIN_MODEL_CHAIN` / Stage 1 fallback chain (covers ANY 400, 404, 503, 502, 500, 504,
 * 429, and transient socket/network errors).
 */
export function isRetryableGeminiModelError(err: unknown): boolean {
  const { httpStatus, apiCode, reason } = extractGeminiErrorDiagnostics(err);
  if (httpStatus === 401 || httpStatus === 403 || apiCode === 'API_KEY_INVALID' || apiCode === 'PERMISSION_DENIED') {
    return false;
  }
  if (
    httpStatus === 400 ||
    httpStatus === 404 ||
    httpStatus === 503 ||
    httpStatus === 502 ||
    httpStatus === 500 ||
    httpStatus === 504 ||
    httpStatus === 429
  ) {
    return true;
  }
  if (
    apiCode === 'INVALID_ARGUMENT' ||
    apiCode === 'NOT_FOUND' ||
    apiCode === 'UNAVAILABLE' ||
    apiCode === 'OVERLOADED' ||
    apiCode === 'DEADLINE_EXCEEDED' ||
    apiCode === 'INTERNAL' ||
    apiCode === 'RESOURCE_EXHAUSTED' ||
    apiCode === 'FAILED_PRECONDITION'
  ) {
    return true;
  }
  return /not found|no longer available|unsupported|invalid argument|high demand|temporarily unavailable|try again later|quota|ECONNRESET|ETIMEDOUT|EPIPE|UND_ERR|fetch failed|socket|terminated|network|aborted/i.test(
    reason
  );
}

/**
 * Resolves the Stage 1 prompt-refiner model strictly by modality:
 * - Audio attached -> REFINER_AUDIO_MODEL ('gemini-2.5-flash')
 * - Text only      -> REFINER_TEXT_MODEL  ('gemini-2.5-flash-lite')
 */
export function resolveStage1Model(hasAudio: boolean): string {
  return hasAudio ? REFINER_AUDIO_MODEL : REFINER_TEXT_MODEL;
}

/**
 * Ordered Stage 1 fallback chain:
 * - Text:  ['gemini-2.5-flash-lite', 'gemini-2.5-flash']
 * - Audio: ['gemini-2.5-flash', 'gemini-2.5-flash-lite']
 */
export function resolveStage1FallbackChain(hasAudio: boolean): string[] {
  return hasAudio
    ? [REFINER_AUDIO_MODEL, REFINER_TEXT_MODEL]
    : [REFINER_TEXT_MODEL, REFINER_AUDIO_MODEL];
}

/**
 * Ordered Stage 2 fallback chain starting with stable GA models:
 * `['gemini-2.5-flash', 'gemini-2.5-flash-lite']`.
 * If `primaryModel` is explicitly one of `MAIN_MODEL_CHAIN`, puts it first;
 * otherwise prioritizes `MAIN_MODEL_CHAIN` so stale/deprecated DB settings never cause 404s.
 */
export function resolveMainFallbackChain(primaryModel?: string): string[] {
  const trimmed = (primaryModel || '').trim();
  const allowAsPrimary =
    trimmed.length > 0 &&
    !trimmed.includes('2.5') &&
    !trimmed.includes('-lite') &&
    (MAIN_MODEL_CHAIN as readonly string[]).includes(trimmed);

  const candidates = allowAsPrimary
    ? [trimmed, ...MAIN_MODEL_CHAIN]
    : [...MAIN_MODEL_CHAIN];
  return Array.from(new Set(candidates));
}

export interface GeminiListedModelLike {
  name?: string | null;
  supportedActions?: string[] | null;
}

const DISALLOWED_DISCOVERY_TOKENS = [
  'embedding',
  'imagen',
  'veo',
  'tts',
  'image',
  'live',
  'omni',
  'transcribe',
  'computer-use',
  'robotics',
  'native-audio',
  'nano-banana',
  'decision',
  'customtools',
  'audio',
] as const;

function getDiscoveredModelVersionTier(lower: string): number {
  if (lower.includes('3.5')) return 1;
  if (lower.includes('3-') || lower.includes('3.')) return 2;
  if (lower.includes('2.5')) return 3;
  if (lower === 'gemini-flash-latest' || lower === 'gemini-flash-lite-latest') return 9;
  return 4;
}

const STAGE2_DISCOVERY_PRIORITY = [
  'gemini-3.5-flash',
  'gemini-3.5-flash-preview',
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash-lite-preview',
  'gemini-3-flash-preview',
  'gemini-3.1-flash',
  'gemini-3.1-flash-lite',
  'gemini-3.1-flash-lite-preview',
  'gemini-3.6-flash',
  'gemini-3.7-flash',
  'gemini-3.8-flash',
  'gemini-2.5-flash',
  'gemini-2.5-flash-001',
  'gemini-2.5-flash-lite',
] as const;

const STAGE1_DISCOVERY_PRIORITY = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash-lite-preview',
  'gemini-3.5-flash',
  'gemini-3.5-flash-preview',
  'gemini-3.1-flash-lite',
  'gemini-3.1-flash-lite-preview',
  'gemini-3-flash-preview',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
] as const;

/**
 * Picks ALL eligible Gemini Flash models suitable for text/chat generation,
 * sorted by version priority: any model containing '3.5' first, then '3-' / '3.', then '2.5'.
 * Excludes image, audio, live, omni, TTS, embedding, video, and
 * robotics models as well as already-attempted models.
 */
export function selectDiscoveredGeminiFlashModels(
  models: Iterable<GeminiListedModelLike>,
  excludedNames: Iterable<string> = [],
  options: { preferLite?: boolean } = {}
): string[] {
  const excluded = new Set(
    Array.from(excludedNames, (n) => n.replace(/^models\//i, '').trim().toLowerCase()).filter(Boolean)
  );

  const eligible: Array<{ normalized: string; lower: string; orderIdx: number }> = [];
  const seen = new Set<string>();
  let orderIdx = 0;

  for (const item of models) {
    const rawName = typeof item?.name === 'string' ? item.name.trim() : '';
    if (!rawName) continue;
    const normalized = rawName.replace(/^models\//i, '').trim();
    const lower = normalized.toLowerCase();
    if (!lower.includes('gemini') || !lower.includes('flash')) continue;
    if (DISALLOWED_DISCOVERY_TOKENS.some((tok) => lower.includes(tok))) {
      continue;
    }
    if (
      Array.isArray(item.supportedActions) &&
      item.supportedActions.length > 0 &&
      !item.supportedActions.some((action) => /generateContent/i.test(action))
    ) {
      continue;
    }
    if (excluded.has(lower) || seen.has(lower)) continue;
    seen.add(lower);
    eligible.push({ normalized, lower, orderIdx });
    orderIdx += 1;
  }

  const priorityList: readonly string[] = options.preferLite
    ? STAGE1_DISCOVERY_PRIORITY
    : STAGE2_DISCOVERY_PRIORITY;

  const rankOf = (lower: string): number => {
    const idx = priorityList.indexOf(lower);
    if (idx !== -1) return idx;
    if (lower === 'gemini-flash-latest') return 900;
    return 500;
  };

  eligible.sort((a, b) => {
    const tierA = getDiscoveredModelVersionTier(a.lower);
    const tierB = getDiscoveredModelVersionTier(b.lower);
    if (tierA !== tierB) return tierA - tierB;

    // Within the same version tier: prefer full flash for Stage 2, or lite for Stage 1
    if (!options.preferLite) {
      const isLiteA = a.lower.includes('-lite');
      const isLiteB = b.lower.includes('-lite');
      if (isLiteA !== isLiteB) return isLiteA ? 1 : -1;
    } else {
      const isLiteA = a.lower.includes('-lite');
      const isLiteB = b.lower.includes('-lite');
      if (isLiteA !== isLiteB) return isLiteA ? -1 : 1;
    }

    const ra = rankOf(a.lower);
    const rb = rankOf(b.lower);
    if (ra !== rb) return ra - rb;
    return a.orderIdx - b.orderIdx;
  });

  return eligible.map((item) => item.normalized);
}

/**
 * Picks the highest-priority available Gemini Flash model suitable for text/chat generation.
 */
export function selectDiscoveredGeminiFlashModel(
  models: Iterable<GeminiListedModelLike>,
  excludedNames: Iterable<string> = [],
  options: { preferLite?: boolean } = {}
): string | null {
  return selectDiscoveredGeminiFlashModels(models, excludedNames, options)[0] ?? null;
}

/**
 * Dynamically queries `ai.models.list()` when static models return 404 / NOT_FOUND
 * and returns ranked eligible Gemini Flash models (up to `limit`).
 */
export async function discoverAvailableGeminiFlashModels(
  ai: {
    models: {
      list: () => Promise<AsyncIterable<GeminiListedModelLike> | { page?: GeminiListedModelLike[] }>;
    };
  },
  excludedNames: Iterable<string> = [],
  options: { preferLite?: boolean; limit?: number } = {}
): Promise<string[]> {
  const cap = Math.max(1, options.limit ?? 6);
  try {
    const pager = await ai.models.list();
    const collected: GeminiListedModelLike[] = [];
    if (pager && Symbol.asyncIterator in pager) {
      let inspected = 0;
      for await (const item of pager as AsyncIterable<GeminiListedModelLike>) {
        inspected += 1;
        collected.push(item);
        if (inspected >= 120) break;
      }
      return selectDiscoveredGeminiFlashModels(collected, excludedNames, options).slice(0, cap);
    }
    const pageItems = (pager as { page?: GeminiListedModelLike[] } | null)?.page;
    if (Array.isArray(pageItems)) {
      return selectDiscoveredGeminiFlashModels(pageItems, excludedNames, options).slice(0, cap);
    }
    return [];
  } catch {
    return [];
  }
}

/**
 * Single-model discovery helper retained for backward compatibility.
 */
export async function discoverAvailableGeminiFlashModel(
  ai: {
    models: {
      list: () => Promise<AsyncIterable<GeminiListedModelLike> | { page?: GeminiListedModelLike[] }>;
    };
  },
  excludedNames: Iterable<string> = [],
  options: { preferLite?: boolean } = {}
): Promise<string | null> {
  const list = await discoverAvailableGeminiFlashModels(ai, excludedNames, {
    ...options,
    limit: 1,
  });
  return list[0] ?? null;
}

type ModelCacheLane = 'stage1' | 'stage1_audio' | 'stage2';
const WORKING_MODEL_CACHE_TTL_MS = 10 * 60 * 1000;
const WORKING_MODEL_CACHE_MAX = 64;
const workingModelCache = new Map<string, { model: string; expiresAt: number }>();

registerMemoryPruner('workingModelCache', () => {
  const now = Date.now();
  return enforceBoundedMap(
    workingModelCache,
    WORKING_MODEL_CACHE_MAX,
    (entry) => entry.expiresAt <= now
  );
});

function hashKeyForModelCache(apiKey: string, lane: ModelCacheLane, scope = 'gemini:default'): string {
  const digest = crypto.createHash('sha256').update(`${scope}:${apiKey}`).digest('hex').slice(0, 16);
  return `${lane}:${scope}:${digest}`;
}

export function getCachedWorkingModel(
  apiKey: string,
  lane: ModelCacheLane,
  nowMs = Date.now(),
  scope = 'gemini:default'
): string | null {
  if (!apiKey) return null;
  const key = hashKeyForModelCache(apiKey, lane, scope);
  const entry = workingModelCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= nowMs) {
    workingModelCache.delete(key);
    return null;
  }
  return entry.model;
}

export function recordWorkingModel(
  apiKey: string,
  lane: ModelCacheLane,
  model: string,
  nowMs = Date.now(),
  scope = 'gemini:default'
): void {
  const trimmed = (model || '').trim();
  if (!apiKey || !trimmed) return;
  workingModelCache.set(hashKeyForModelCache(apiKey, lane, scope), {
    model: trimmed,
    expiresAt: nowMs + WORKING_MODEL_CACHE_TTL_MS,
  });
  enforceBoundedMap(
    workingModelCache,
    WORKING_MODEL_CACHE_MAX,
    (entry) => entry.expiresAt <= nowMs
  );
}

export function evictWorkingModel(
  apiKey: string,
  lane: ModelCacheLane,
  failedModel?: string,
  scope = 'gemini:default'
): void {
  if (!apiKey) return;
  const key = hashKeyForModelCache(apiKey, lane, scope);
  const existing = workingModelCache.get(key);
  if (!existing) return;
  if (!failedModel || existing.model === failedModel.trim()) {
    workingModelCache.delete(key);
  }
}

export function resetWorkingModelCacheForTests(): void {
  workingModelCache.clear();
}

