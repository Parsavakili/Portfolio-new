import { GoogleGenAI } from '@google/genai';
import {
  buildOptimizedPromptPackage,
  type AiModelId,
} from '../aiPromptOptimizer';
import { awaitWithManualAbort } from '../patientAbort';
import {
  GEMINI_MODELS,
  MAIN_MODEL_CHAIN,
  MAX_TOKENS_FOOTER_FA,
  STAGE2_TOKEN_CONFIG,
  discoverAvailableGeminiFlashModels,
  evictWorkingModel,
  extractGeminiErrorDiagnostics,
  getCachedWorkingModel,
  isModelNotFoundOrUnsupportedError,
  isNvidiaModel,
  isRetryableGeminiModelError,
  modelSupportsThinkingConfig,
  recordWorkingModel,
  resolveMainFallbackChain,
  shouldStripThinkingConfigOn400,
} from '../modelConfig';
import { sanitizeNvidiaErrorReason } from './nvidiaChatPayloads';
import type { ScrapedWebSource } from '../webScraper';
import {
  MAX_GROUNDING_CITATIONS,
  deduplicateAndFormatGroundingSources,
  type LiveWebSearchFallbackResult,
} from '../webScraperEngine';
import {
  appendFallbackContextBlockToContents,
  extractFinishReasonFromCandidate,
  isTransientGeminiError,
  mergeDistinctSources,
  sanitizeContentsForGemini,
  sleepMs,
  stripLoneSurrogates,
} from './geminiConfig';

export class GeminiStageExecutionError extends Error {
  modelUsed: string;
  attemptedModels: string[];
  originalError: unknown;

  constructor(modelUsed: string, attemptedModels: string[], originalError: unknown) {
    const baseMsg =
      originalError instanceof Error
        ? originalError.message
        : String(originalError ?? 'Unknown AI generation failure');
    super(baseMsg);
    this.name = 'GeminiStageExecutionError';
    this.modelUsed = modelUsed;
    this.attemptedModels = attemptedModels;
    this.originalError = originalError;
  }
}

export function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    // `@google/genai` 3.x defaults to `v1`, which rejects `googleSearch` grounding and v1beta models.
    // Explicitly select `v1beta` across all server endpoints.
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function buildStage2ModelConfig(params: {
  systemInstruction: string;
  useSearchTool: boolean;
  includeThinkingBudget?: boolean;
  model?: string;
  abortSignal?: AbortSignal;
  temperatureOverride?: number;
  maxTokensOverride?: number;
}): Record<string, unknown> {
  const config: Record<string, unknown> = {
    systemInstruction: params.systemInstruction,
    maxOutputTokens: params.maxTokensOverride ?? STAGE2_TOKEN_CONFIG.maxOutputTokens,
  };
  if (typeof params.temperatureOverride === 'number') {
    config.temperature = params.temperatureOverride;
  }
  // Eliminate 20-40s default thinking stalls on capable Flash models while
  // skipping thinkingConfig on -lite models that reject it with 400 INVALID_ARGUMENT.
  if (params.includeThinkingBudget !== false && modelSupportsThinkingConfig(params.model)) {
    config.thinkingConfig = {
      thinkingBudget: STAGE2_TOKEN_CONFIG.thinkingBudget,
    };
  }
  if (params.useSearchTool) {
    config.tools = [{ googleSearch: {} }];
  }
  if (params.abortSignal) {
    config.abortSignal = params.abortSignal;
  }
  return config;
}

export async function generateWithRetry(params: {
  apiKey: string;
  model: AiModelId;
  explicitUserModel?: boolean;
  systemInstruction: string;
  contents: ReturnType<typeof buildOptimizedPromptPackage>['contents'];
  enableGoogleSearch?: boolean;
  initialAttemptedModels?: string[];
  temperatureOverride?: number;
  maxTokensOverride?: number;
  abortSignal?: AbortSignal;
  onSearchToolFallback?: () => Promise<LiveWebSearchFallbackResult | null>;
}): Promise<{
  text: string;
  reasoningContent?: string;
  latencyMs: number;
  groundingSources: ScrapedWebSource[];
  modelUsed: string;
  attemptedModels: string[];
  finishReason?: string;
}> {
  if (params.abortSignal?.aborted) {
    throw new Error('ABORTED_BY_USER: Request aborted by user');
  }
  const ai = createGeminiClient(params.apiKey);

  const startedAt = Date.now();
  const safeSystemInstruction = stripLoneSurrogates(params.systemInstruction);
  let safeContents = sanitizeContentsForGemini(params.contents);
  const cachedStage2 = getCachedWorkingModel(params.apiKey, 'stage2', Date.now(), `gemini:${params.model}`);
  const baseChain = resolveMainFallbackChain(params.model);
  const fallbackChain: string[] = Array.from(
    new Set([
      ...(params.explicitUserModel && !isNvidiaModel(params.model) ? [params.model] : []),
      ...baseChain,
      ...(cachedStage2 ? [cachedStage2] : []),
    ])
  );
  const attemptedModels = [...(params.initialAttemptedModels ?? [])];
  const dead404Models = new Set<string>();
  const unusableModels = new Set<string>();
  let fallbackSources: ScrapedWebSource[] = [];
  let searchFallbackExecuted = false;
  let searchQuotaFailCount = 0;

  let lastErr: unknown = null;
  let lastModelUsed: string = fallbackChain[0] ?? MAIN_MODEL_CHAIN[0];
  let useSearchTool = Boolean(params.enableGoogleSearch);
  let includeThinkingBudget = true;
  let modelIdx = 0;
  let transientPauseUsed = false;
  let discoveredModelTried = false;

  const findNextHealthyIdx = (startIdx: number): number => {
    for (let i = Math.max(0, startIdx); i < fallbackChain.length; i++) {
      const m = fallbackChain[i];
      if (!dead404Models.has(m) && !unusableModels.has(m)) {
        return i;
      }
    }
    return -1;
  };

  for (let attempt = 0; attempt < 14; attempt++) {
    if (params.abortSignal?.aborted) {
      throw new Error('ABORTED_BY_USER: Request aborted by user');
    }
    const healthyIdx = findNextHealthyIdx(modelIdx);
    if (healthyIdx === -1) break;
    modelIdx = healthyIdx;

    const currentModel: string = fallbackChain[modelIdx] ?? MAIN_MODEL_CHAIN[0];
    lastModelUsed = currentModel;
    if (!attemptedModels.includes(currentModel)) {
      attemptedModels.push(currentModel);
    }

    const attemptAbort = new AbortController();
    let abortedByExternal = false;
    const onExternalAbort = () => {
      abortedByExternal = true;
      attemptAbort.abort();
    };
    if (params.abortSignal) {
      params.abortSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
    try {
      const config = buildStage2ModelConfig({
        systemInstruction: safeSystemInstruction,
        useSearchTool,
        includeThinkingBudget,
        model: currentModel,
        abortSignal: attemptAbort.signal,
        temperatureOverride: params.temperatureOverride,
        maxTokensOverride: params.maxTokensOverride,
      });

      const response = await awaitWithManualAbort(
        ai.models.generateContent({
          model: currentModel,
          contents: safeContents,
          config,
        }),
        attemptAbort.signal
      );

      const finishReason = extractFinishReasonFromCandidate(response);
      let text = (response.text ?? '').trim();
      if (!text) {
        unusableModels.add(currentModel);
        evictWorkingModel(params.apiKey, 'stage2', currentModel, `gemini:${params.model}`);
        lastErr = new Error('Empty response from Gemini');
        const nextIdx = findNextHealthyIdx(modelIdx + 1);
        if (nextIdx !== -1) {
          modelIdx = nextIdx;
          continue;
        }
        break;
      }

      if (finishReason === 'MAX_TOKENS') {
        text += MAX_TOKENS_FOOTER_FA;
      }

      recordWorkingModel(params.apiKey, 'stage2', currentModel, Date.now(), `gemini:${params.model}`);
      const modelSources = deduplicateAndFormatGroundingSources(response, MAX_GROUNDING_CITATIONS);
      return {
        text,
        latencyMs: Math.max(1, Date.now() - startedAt),
        groundingSources: mergeDistinctSources(fallbackSources, modelSources),
        modelUsed: currentModel,
        attemptedModels,
        finishReason,
      };
    } catch (err: unknown) {
      if (abortedByExternal || params.abortSignal?.aborted) {
        throw new Error('ABORTED_BY_USER: Request aborted by user');
      }
      const effectiveErr = err;
      lastErr = effectiveErr;
      const diag = extractGeminiErrorDiagnostics(effectiveErr);

      // 0. If endpoint returns 400 INVALID_ARGUMENT for thinkingConfig, retry same model without it.
      if (
        includeThinkingBudget &&
        modelSupportsThinkingConfig(currentModel) &&
        shouldStripThinkingConfigOn400(effectiveErr)
      ) {
        includeThinkingBudget = false;
        continue;
      }

      // 1. Track 404/NOT_FOUND so dead models are never retried, and discover all eligible Flash models.
      if (isModelNotFoundOrUnsupportedError(effectiveErr)) {
        dead404Models.add(currentModel);
        evictWorkingModel(params.apiKey, 'stage2', currentModel, `gemini:${params.model}`);
        if (!discoveredModelTried) {
          discoveredModelTried = true;
          const discoveredList = await discoverAvailableGeminiFlashModels(
            ai,
            [...attemptedModels, ...dead404Models],
            { preferLite: false, limit: 6 }
          );
          const insertAt = fallbackChain.findIndex((m, idx) => idx > modelIdx && m.includes('2.5'));
          let offset = 0;
          for (const d of discoveredList) {
            if (!fallbackChain.includes(d)) {
              if (insertAt !== -1 && !d.includes('2.5')) {
                fallbackChain.splice(insertAt + offset, 0, d);
                offset += 1;
              } else {
                fallbackChain.push(d);
              }
            }
          }
        }
        const nextIdx = findNextHealthyIdx(modelIdx + 1);
        if (nextIdx !== -1) {
          modelIdx = nextIdx;
          continue;
        }
      }

      // 2. If search grounding fails with 400/429 (e.g. search quota exhausted on key),
      //    test up to 2 healthy models with googleSearch, then smoothly switch to web fallback.
      const isSearchQuotaOrArg =
        useSearchTool &&
        (diag.httpStatus === 400 ||
          diag.httpStatus === 429 ||
          diag.apiCode === 'INVALID_ARGUMENT' ||
          diag.apiCode === 'RESOURCE_EXHAUSTED');

      if (isSearchQuotaOrArg) {
        searchQuotaFailCount += 1;
        const nextIdx = findNextHealthyIdx(modelIdx + 1);
        if (searchQuotaFailCount < 2 && nextIdx !== -1) {
          modelIdx = nextIdx;
          continue;
        }
        useSearchTool = false;
        if (!searchFallbackExecuted && params.onSearchToolFallback) {
          searchFallbackExecuted = true;
          const fb = await params.onSearchToolFallback().catch(() => null);
          if (fb) {
            if (fb.contextBlock) {
              safeContents = appendFallbackContextBlockToContents(safeContents, fb.contextBlock);
            }
            if (fb.sources.length > 0) {
              fallbackSources = fb.sources;
            }
          }
        }
        const restartIdx = findNextHealthyIdx(0);
        if (restartIdx !== -1) {
          modelIdx = restartIdx;
          continue;
        }
      }

      if (
        diag.httpStatus === 503 ||
        diag.apiCode === 'DEADLINE_EXCEEDED' ||
        diag.apiCode === 'UNAVAILABLE' ||
        diag.apiCode === 'OVERLOADED'
      ) {
        unusableModels.add(currentModel);
        evictWorkingModel(params.apiKey, 'stage2', currentModel, `gemini:${params.model}`);
      }

      // 3. Automatically retry across remaining healthy fallback models
      const nextIdx = findNextHealthyIdx(modelIdx + 1);
      if (nextIdx !== -1 && isRetryableGeminiModelError(effectiveErr)) {
        modelIdx = nextIdx;
        if (diag.httpStatus === 503 || diag.httpStatus === 429) {
          await sleepMs(200);
        }
        continue;
      }

      // 4. One brief backoff retry on transient 503 / network blips
      if (
        !transientPauseUsed &&
        !unusableModels.has(currentModel) &&
        isTransientGeminiError(effectiveErr)
      ) {
        transientPauseUsed = true;
        await sleepMs(400);
        continue;
      }

      throw new GeminiStageExecutionError(currentModel, attemptedModels, effectiveErr);
    } finally {
      if (params.abortSignal) {
        params.abortSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  throw new GeminiStageExecutionError(
    lastModelUsed,
    attemptedModels,
    lastErr ?? new Error('Unknown AI generation failure')
  );
}

export function mapGeminiFailureResponse(
  err: unknown,
  preferredLang: 'fa' | 'en' = 'fa',
  fallbackModel: string = GEMINI_MODELS.MAIN_ANSWER_ENGINE
): {
  status: number;
  error: string;
  code: string;
  retryAfterSec?: number;
  detail: string;
  modelUsed: string;
  attemptedModels: string[];
} {
  const stageErr = err instanceof GeminiStageExecutionError ? err : null;
  const rootErr = stageErr ? stageErr.originalError : err;
  const diag = extractGeminiErrorDiagnostics(rootErr);
  const modelUsed = stageErr?.modelUsed || fallbackModel;
  const attemptedModels =
    stageErr && stageErr.attemptedModels.length > 0 ? stageErr.attemptedModels : [modelUsed];

  const codeLabel = diag.httpStatus ? String(diag.httpStatus) : diag.apiCode;
  const reason = sanitizeNvidiaErrorReason(diag.reason || 'Upstream request failed');
  const isNvidiaErr = isNvidiaModel(modelUsed) || /nvidia nim/i.test(reason);
  const detail = `code=${codeLabel} (${diag.apiCode}), model=${modelUsed}, attempted=[${attemptedModels.join(' -> ')}]: ${reason}`;

  if (
    diag.httpStatus === 401 ||
    diag.httpStatus === 403 ||
    diag.apiCode === 'API_KEY_INVALID' ||
    diag.apiCode === 'PERMISSION_DENIED'
  ) {
    return {
      status: 401,
      error: isNvidiaErr
        ? preferredLang === 'fa'
          ? `کلید NVIDIA_API_KEY معتبر نیست یا دسترسی ندارد (کد ${codeLabel}، مدل ${modelUsed}): ${reason}`
          : `NVIDIA NIM API error (code: ${codeLabel}, model: ${modelUsed}): ${reason}. Please verify NVIDIA_API_KEY in Settings > Secrets.`
        : preferredLang === 'fa'
          ? `کلید API معتبر نیست یا دسترسی ندارد (کد ${codeLabel}، مدل ${modelUsed}): ${reason}`
          : `Gemini API error (code: ${codeLabel}, model: ${modelUsed}): ${reason}. Please verify GEMINI_API_KEY in Settings > Secrets.`,
      code: isNvidiaErr ? 'NVIDIA_KEY_INVALID' : 'GEMINI_KEY_INVALID',
      detail,
      modelUsed,
      attemptedModels,
    };
  }

  if (diag.httpStatus === 429 || diag.apiCode === 'RESOURCE_EXHAUSTED') {
    return {
      status: 429,
      retryAfterSec: 15,
      error:
        preferredLang === 'fa'
          ? `سهمیه موقت API پر شده است (کد ${codeLabel}، مدل ${modelUsed}): ${reason}`
          : `Gemini API error (code: ${codeLabel}, model: ${modelUsed}): ${reason}. Please retry in a few seconds.`,
      code: 'GEMINI_QUOTA_EXCEEDED',
      detail,
      modelUsed,
      attemptedModels,
    };
  }

  if (
    diag.httpStatus === 503 ||
    diag.apiCode === 'UNAVAILABLE' ||
    diag.apiCode === 'OVERLOADED' ||
    diag.apiCode === 'DEADLINE_EXCEEDED'
  ) {
    return {
      status: 503,
      retryAfterSec: 5,
      error:
        preferredLang === 'fa'
          ? `خطای موقت سرویس Gemini (کد ${codeLabel}، مدل ${modelUsed}): ${reason}`
          : `Gemini API error (code: ${codeLabel}, model: ${modelUsed}): ${reason}`,
      code: 'GEMINI_TEMP_UNAVAILABLE',
      detail,
      modelUsed,
      attemptedModels,
    };
  }

  if (diag.httpStatus === 404 || diag.apiCode === 'NOT_FOUND') {
    return {
      status: 502,
      error:
        preferredLang === 'fa'
          ? `خطای مدل Gemini (کد ${codeLabel}، مدل ${modelUsed}): ${reason}`
          : `Gemini API error (code: ${codeLabel}, model: ${modelUsed}): ${reason}`,
      code: 'GEMINI_MODEL_NOT_FOUND',
      detail,
      modelUsed,
      attemptedModels,
    };
  }

  if (diag.httpStatus === 400 || diag.apiCode === 'INVALID_ARGUMENT') {
    return {
      status: 502,
      error:
        preferredLang === 'fa'
          ? `خطای پارامتر درخواست Gemini (کد ${codeLabel}، مدل ${modelUsed}): ${reason}`
          : `Gemini API error (code: ${codeLabel}, model: ${modelUsed}): ${reason}`,
      code: 'GEMINI_INVALID_ARGUMENT',
      detail,
      modelUsed,
      attemptedModels,
    };
  }

  return {
    status: 502,
    error:
      preferredLang === 'fa'
        ? `خطای سرویس Gemini (کد ${codeLabel}، مدل ${modelUsed}): ${reason}`
        : `Gemini API error (code: ${codeLabel}, model: ${modelUsed}): ${reason}`,
    code: 'GEMINI_UPSTREAM_ERROR',
    detail,
    modelUsed,
    attemptedModels,
  };
}
