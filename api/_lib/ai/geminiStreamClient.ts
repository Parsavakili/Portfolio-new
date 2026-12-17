import {
  buildOptimizedPromptPackage,
  type AiModelId,
} from '../aiPromptOptimizer';
import { awaitWithManualAbort } from '../patientAbort';
import {
  MAIN_MODEL_CHAIN,
  MAX_TOKENS_FOOTER_FA,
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
import {
  GeminiStageExecutionError,
  buildStage2ModelConfig,
  createGeminiClient,
  generateWithRetry,
} from './geminiClient';

export async function generateStreamWithRetry(params: {
  apiKey: string;
  model: AiModelId;
  explicitUserModel?: boolean;
  systemInstruction: string;
  contents: ReturnType<typeof buildOptimizedPromptPackage>['contents'];
  enableGoogleSearch?: boolean;
  temperatureOverride?: number;
  maxTokensOverride?: number;
  abortSignal?: AbortSignal;
  onDelta: (textChunk: string) => void;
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
  const attemptedModels: string[] = [];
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

    let fullText = '';
    const collectedSources: ScrapedWebSource[] = [];
    const seenUris = new Set<string>();
    const seenTitles = new Set<string>();
    let emittedAnyChunk = false;
    let lastFinishReason: string | undefined;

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

      const stream = await awaitWithManualAbort(
        ai.models.generateContentStream({
          model: currentModel,
          contents: safeContents,
          config,
        }),
        attemptAbort.signal
      );

      const iterator = stream[Symbol.asyncIterator]();
      while (true) {
        const nextStep = await awaitWithManualAbort(
          iterator.next(),
          attemptAbort.signal
        );

        if (nextStep.done) break;
        const chunk = nextStep.value;

        const chunkFinish = extractFinishReasonFromCandidate(chunk);
        if (chunkFinish) {
          lastFinishReason = chunkFinish;
        }

        const chunkSources = deduplicateAndFormatGroundingSources(chunk, MAX_GROUNDING_CITATIONS);
        for (const s of chunkSources) {
          if (collectedSources.length >= MAX_GROUNDING_CITATIONS) break;
          const uKey = s.url.replace(/\/+$/, '').toLowerCase();
          const tKey = (s.title || '').trim().toLowerCase();
          if (!seenUris.has(uKey) && (!tKey || !seenTitles.has(tKey))) {
            seenUris.add(uKey);
            if (tKey) seenTitles.add(tKey);
            collectedSources.push(s);
          }
        }

        // Safely skip empty chunks without breaking accumulation
        const chunkText = typeof chunk.text === 'string' ? chunk.text : '';
        if (!chunkText) continue;

        emittedAnyChunk = true;
        fullText += chunkText;
        params.onDelta(chunkText);
      }

      if (fullText.trim()) {
        if (lastFinishReason === 'MAX_TOKENS') {
          fullText += MAX_TOKENS_FOOTER_FA;
          params.onDelta(MAX_TOKENS_FOOTER_FA);
        }
        recordWorkingModel(params.apiKey, 'stage2', currentModel, Date.now(), `gemini:${params.model}`);
        return {
          text: fullText.trim(),
          latencyMs: Math.max(1, Date.now() - startedAt),
          groundingSources: mergeDistinctSources(fallbackSources, collectedSources),
          modelUsed: currentModel,
          attemptedModels,
          finishReason: lastFinishReason,
        };
      }

      unusableModels.add(currentModel);
      evictWorkingModel(params.apiKey, 'stage2', currentModel, `gemini:${params.model}`);
      lastErr = new Error('Empty streaming response from Gemini');
      const nextIdx = findNextHealthyIdx(modelIdx + 1);
      if (nextIdx !== -1) {
        modelIdx = nextIdx;
        continue;
      }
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
        const discoveredIdx = findNextHealthyIdx(modelIdx + 1);
        if (discoveredIdx !== -1) {
          modelIdx = discoveredIdx;
          continue;
        }
      }
      break;
    } catch (err: unknown) {
      if (params.abortSignal) {
        params.abortSignal.removeEventListener('abort', onExternalAbort);
      }
      if (abortedByExternal || params.abortSignal?.aborted) {
        throw new Error('ABORTED_BY_USER: Request aborted by user');
      }
      const effectiveErr = err;
      lastErr = effectiveErr;
      if (emittedAnyChunk && fullText.trim().length > 0) {
        if (lastFinishReason === 'MAX_TOKENS') {
          fullText += MAX_TOKENS_FOOTER_FA;
          params.onDelta(MAX_TOKENS_FOOTER_FA);
        }
        return {
          text: fullText.trim(),
          latencyMs: Math.max(1, Date.now() - startedAt),
          groundingSources: mergeDistinctSources(fallbackSources, collectedSources),
          modelUsed: currentModel,
          attemptedModels,
          finishReason: lastFinishReason,
        };
      }

      const diag = extractGeminiErrorDiagnostics(effectiveErr);

      // 0. If endpoint returns 400 INVALID_ARGUMENT for thinkingConfig, immediately
      //    retry the exact same model without thinkingConfig.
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
      //    test up to 2 healthy models with googleSearch, then switch to live web fallback + retry.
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

      // 3. Switch to next healthy model in chain on ANY retryable error
      const nextIdx = findNextHealthyIdx(modelIdx + 1);
      if (nextIdx !== -1 && isRetryableGeminiModelError(effectiveErr)) {
        modelIdx = nextIdx;
        if (diag.httpStatus === 503 || diag.httpStatus === 429) {
          await sleepMs(200);
        }
        continue;
      }

      // 4. One brief pause on transient errors
      if (
        !transientPauseUsed &&
        !unusableModels.has(currentModel) &&
        isTransientGeminiError(effectiveErr)
      ) {
        transientPauseUsed = true;
        await sleepMs(400);
        continue;
      }
      break;
    } finally {
      params.abortSignal?.removeEventListener('abort', onExternalAbort);
    }
  }

  const lastDiag = extractGeminiErrorDiagnostics(lastErr);
  const isFatalOrAlreadyExhausted =
    lastDiag.httpStatus === 401 ||
    lastDiag.httpStatus === 403 ||
    lastDiag.httpStatus === 404 ||
    lastDiag.apiCode === 'API_KEY_INVALID' ||
    lastDiag.apiCode === 'PERMISSION_DENIED' ||
    lastDiag.apiCode === 'NOT_FOUND' ||
    lastDiag.apiCode === 'RESOURCE_EXHAUSTED' ||
    lastDiag.httpStatus === 429 ||
    lastDiag.apiCode === 'DEADLINE_EXCEEDED';

  // Patient non-streaming rescue on recoverable errors; no elapsed-time cutoff.
  if (!isFatalOrAlreadyExhausted) {
    try {
      const firstHealthy = fallbackChain.find((m) => !dead404Models.has(m) && !unusableModels.has(m));
      const fallback = await generateWithRetry({
        apiKey: params.apiKey,
        model: (firstHealthy ?? fallbackChain[0] ?? MAIN_MODEL_CHAIN[0]) as AiModelId,
        systemInstruction: safeSystemInstruction,
        contents: safeContents,
        enableGoogleSearch: useSearchTool,
        initialAttemptedModels: attemptedModels,
        abortSignal: params.abortSignal,
      });
      if (fallback.text) {
        params.onDelta(fallback.text);
      }
      return {
        ...fallback,
        groundingSources: mergeDistinctSources(fallbackSources, fallback.groundingSources),
      };
    } catch (fallbackErr: unknown) {
      if (fallbackErr instanceof GeminiStageExecutionError) {
        throw fallbackErr;
      }
      lastErr = fallbackErr;
    }
  }

  throw new GeminiStageExecutionError(
    lastModelUsed,
    attemptedModels,
    lastErr ?? new Error('Unknown AI streaming failure')
  );
}
