import type {
  AiModelId,
  AiThinkingLevelSetting,
  GeminiContentMessage,
} from '../aiPromptOptimizer';
import {
  GEMINI_MODELS,
  extractGeminiErrorDiagnostics,
  isAcademicWriterModel,
  isAutonomousAgentModel,
  isNvidiaModel,
  isOrcaRouterModel,
  isSmartOrchestratorModel,
  isSymphonyOrchestratorModel,
  type NvidiaModelId,
} from '../modelConfig';
import {
  isNvidiaRateLimitOrQuotaError,
  type NvidiaApiKeySlot,
} from './nvidiaKeyPool';
import { executeNvidiaNimRequest } from './nvidiaExecutor';
import { streamOpenAiCompatibleUpstream } from './llmGatewayStream';
import { runSmartMultiModelOrchestrator } from '../smartOrchestrator';
import {
  runAcademicPaperOrchestrator,
  runAutonomousAgentOrchestrator,
  runSymphonyOrchestrator,
} from '../orchestrator';
import type {
  AcademicPaperConfig,
  AgenticDocumentFormat,
  OrchestrationLiveState,
  OrchestrationStepTrace,
  PromptComplexity,
} from '../promptEngine';
import type { ScrapedWebSource } from '../webScraper';
import type { LiveWebSearchFallbackResult } from '../webScraperEngine';
import {
  GeminiStageExecutionError,
  generateWithRetry,
} from './geminiClient';
import { generateStreamWithRetry } from './geminiStreamClient';
import type { RefinedPromptResult } from './promptRefiner';
import {
  canAttemptProviderSlot,
  isProviderCircuitBreakerFailure,
  mapNvidiaLabelToBreakerSlot,
  recordProviderSlotFailure,
  recordProviderSlotSuccess,
} from '../traffic/providerBreaker';
import { recordTrafficFailoverSwitch } from '../traffic/rateLimiter';
import { findDiscoveredModelById } from './discovery/cache';
import {
  resolveDiscoveryProviderEndpoint,
  runOpenAiCompatDiscoveryChat,
  tryDiscoveryOpenAiCompatFailover,
} from './discovery/failoverRunner';
import type { ModelCategory } from './discovery/types';
import { normalizeCuoptSkillSelection } from '../nvidiaCuoptSkills';

export interface Stage2ExecutionResult {
  text: string;
  reasoningContent?: string;
  latencyMs: number;
  groundingSources: ScrapedWebSource[];
  modelUsed: string;
  attemptedModels: string[];
  orchestrationSteps?: OrchestrationStepTrace[];
  orchestrationData?: OrchestrationLiveState;
  finishReason?: string;
}

export interface ExecuteStage2RouteParams {
  activeModel: AiModelId;
  requestedModelOverride?: AiModelId;
  fastDirect?: boolean;
  apiKey: string;
  nvidiaApiKey: string;
  nvidiaKeyPool: NvidiaApiKeySlot[];
  rawPrompt: string;
  cleanedInput: string;
  refinedResult: RefinedPromptResult;
  systemInstructionWithDate: string;
  stage2Contents: GeminiContentMessage[];
  nvidiaContents: GeminiContentMessage[];
  nvidiaPreSearchSources: ScrapedWebSource[];
  shouldAttachGeminiGoogleSearch: boolean;
  hasImageAttachments: boolean;
  thinkingLevel: AiThinkingLevelSetting;
  targetLanguage: 'fa' | 'en';
  activeCuoptSkills: string[];
  artifactEnabled: boolean;
  documentFormat: AgenticDocumentFormat | null;
  academicConfig: AcademicPaperConfig;
  decisionContextText: string;
  streamEnabled: boolean;
  abortSignal: AbortSignal;
  sendSse: (event: string, payload: unknown) => void;
  handleSearchToolFallback?: () => Promise<LiveWebSearchFallbackResult | null>;
}

export async function executeStage2ModelRoute(
  params: ExecuteStage2RouteParams
): Promise<Stage2ExecutionResult> {
  const {
    activeModel,
    requestedModelOverride,
    fastDirect = false,
    apiKey,
    nvidiaApiKey,
    nvidiaKeyPool,
    rawPrompt,
    cleanedInput,
    refinedResult,
    systemInstructionWithDate,
    stage2Contents,
    nvidiaContents,
    nvidiaPreSearchSources,
    shouldAttachGeminiGoogleSearch,
    hasImageAttachments,
    thinkingLevel,
    targetLanguage,
    activeCuoptSkills,
    artifactEnabled,
    documentFormat,
    academicConfig,
    decisionContextText,
    streamEnabled,
    abortSignal,
    sendSse,
    handleSearchToolFallback,
  } = params;
  const typedCuoptSkills = normalizeCuoptSkillSelection(activeCuoptSkills);

  const usingSmartOrchestrator = isSmartOrchestratorModel(activeModel);
  const usingSymphony = isSymphonyOrchestratorModel(activeModel);
  const usingAutonomousAgent = isAutonomousAgentModel(activeModel);
  const usingAcademicWriter = isAcademicWriterModel(activeModel);
  const usingNvidia = isNvidiaModel(activeModel);

  const buildCompatMessages = () => {
    const msgs: Array<{ role: string; content: string }> = [
      { role: 'system', content: systemInstructionWithDate },
    ];
    for (const msg of stage2Contents) {
      const textParts = (msg.parts ?? [])
        .map((p) => ('text' in p && typeof p.text === 'string' ? p.text : ''))
        .filter(Boolean)
        .join('\n')
        .trim();
      if (!textParts) continue;
      msgs.push({ role: msg.role === 'model' ? 'assistant' : 'user', content: textParts });
    }
    return msgs;
  };

  const inferFailoverCategory = (): ModelCategory => {
    const match = findDiscoveredModelById(activeModel);
    if (match) return match.primaryCategory;
    if (hasImageAttachments) return 'vision';
    if (fastDirect) return 'fast';
    if (refinedResult.intent === 'coding') return 'coding';
    return 'general';
  };

  const buildSharedGeminiRunner = () =>
    apiKey
      ? async (runnerParams: {
          systemInstruction: string;
          contents: GeminiContentMessage[];
          temperatureOverride?: number;
          maxTokensOverride?: number;
          enableGoogleSearch?: boolean;
          abortSignal?: AbortSignal;
          onDelta?: (chunkText: string) => void;
        }) => {
          const shouldSearch =
            typeof runnerParams.enableGoogleSearch === 'boolean'
              ? runnerParams.enableGoogleSearch
              : shouldAttachGeminiGoogleSearch;
          return runnerParams.onDelta && streamEnabled
            ? generateStreamWithRetry({
                apiKey,
                model: GEMINI_MODELS.MAIN_ANSWER_ENGINE,
                explicitUserModel: false,
                systemInstruction: runnerParams.systemInstruction,
                contents: runnerParams.contents,
                enableGoogleSearch: shouldSearch,
                temperatureOverride: runnerParams.temperatureOverride,
                maxTokensOverride: runnerParams.maxTokensOverride,
                abortSignal: runnerParams.abortSignal ?? abortSignal,
                onDelta: runnerParams.onDelta,
                onSearchToolFallback: shouldSearch ? handleSearchToolFallback : undefined,
              })
            : generateWithRetry({
                apiKey,
                model: GEMINI_MODELS.MAIN_ANSWER_ENGINE,
                explicitUserModel: false,
                systemInstruction: runnerParams.systemInstruction,
                contents: runnerParams.contents,
                enableGoogleSearch: shouldSearch,
                temperatureOverride: runnerParams.temperatureOverride,
                maxTokensOverride: runnerParams.maxTokensOverride,
                abortSignal: runnerParams.abortSignal ?? abortSignal,
                onSearchToolFallback: shouldSearch ? handleSearchToolFallback : undefined,
              });
        }
      : undefined;

  if (usingSymphony) {
    try {
      const orchResult = await runSymphonyOrchestrator({
        nvidiaApiKey,
        nvidiaKeyPool,
        geminiApiKey: apiKey,
        rawPrompt: cleanedInput || rawPrompt,
        compiledPrompt: refinedResult.compiledPrompt,
        systemInstruction: systemInstructionWithDate,
        contents: nvidiaContents,
        hasImages: hasImageAttachments,
        needsWebSearch: shouldAttachGeminiGoogleSearch,
        thinkingLevel,
        targetLanguage,
        activeCuoptSkills: typedCuoptSkills,
        contextTextForDecision: decisionContextText,
        stream: streamEnabled,
        abortSignal,
        onOrchestration: (orchState) => {
          sendSse('orchestration', orchState);
        },
        onDelta: streamEnabled
          ? (chunkText) => {
              sendSse('delta', { text: chunkText });
            }
          : undefined,
        runGeminiRunner: buildSharedGeminiRunner(),
      });
      return {
        text: orchResult.text,
        reasoningContent: orchResult.reasoningContent,
        latencyMs: orchResult.latencyMs,
        groundingSources:
          orchResult.groundingSources.length > 0
            ? orchResult.groundingSources
            : nvidiaPreSearchSources,
        modelUsed: orchResult.modelUsed,
        attemptedModels: orchResult.attemptedModels,
        orchestrationSteps: orchResult.orchestrationSteps,
        orchestrationData: orchResult.orchestrationData,
        finishReason: orchResult.finishReason,
      };
    } catch (orchErr) {
      throw new GeminiStageExecutionError(activeModel, [activeModel], orchErr);
    }
  }

  if (usingAutonomousAgent) {
    try {
      const orchResult = await runAutonomousAgentOrchestrator({
        nvidiaApiKey,
        nvidiaKeyPool,
        geminiApiKey: apiKey,
        rawPrompt: cleanedInput || rawPrompt,
        compiledPrompt: refinedResult.compiledPrompt,
        systemInstruction: systemInstructionWithDate,
        contents: nvidiaContents,
        needsWebSearch: shouldAttachGeminiGoogleSearch,
        thinkingLevel,
        targetLanguage,
        activeCuoptSkills: typedCuoptSkills,
        artifactEnabled,
        documentFormat,
        stream: streamEnabled,
        abortSignal,
        onOrchestration: (orchState) => {
          sendSse('orchestration', orchState);
        },
        onDelta: streamEnabled
          ? (chunkText) => {
              sendSse('delta', { text: chunkText });
            }
          : undefined,
        runGeminiRunner: buildSharedGeminiRunner(),
      });
      return {
        text: orchResult.text,
        reasoningContent: orchResult.reasoningContent,
        latencyMs: orchResult.latencyMs,
        groundingSources:
          orchResult.groundingSources.length > 0
            ? orchResult.groundingSources
            : nvidiaPreSearchSources,
        modelUsed: orchResult.modelUsed,
        attemptedModels: orchResult.attemptedModels,
        orchestrationSteps: orchResult.orchestrationSteps,
        orchestrationData: orchResult.orchestrationData,
        finishReason: orchResult.finishReason,
      };
    } catch (orchErr) {
      throw new GeminiStageExecutionError(activeModel, [activeModel], orchErr);
    }
  }

  if (usingAcademicWriter) {
    try {
      const orchResult = await runAcademicPaperOrchestrator({
        nvidiaApiKey,
        nvidiaKeyPool,
        geminiApiKey: apiKey,
        rawPrompt: cleanedInput || rawPrompt,
        academicConfig,
        systemInstruction: systemInstructionWithDate,
        contents: nvidiaContents,
        needsWebSearch: shouldAttachGeminiGoogleSearch,
        thinkingLevel,
        stream: streamEnabled,
        abortSignal,
        onOrchestration: (orchState) => {
          sendSse('orchestration', orchState);
        },
        onDelta: streamEnabled
          ? (chunkText) => {
              sendSse('delta', { text: chunkText });
            }
          : undefined,
        runGeminiRunner: buildSharedGeminiRunner(),
      });
      return {
        text: orchResult.text,
        reasoningContent: orchResult.reasoningContent,
        latencyMs: orchResult.latencyMs,
        groundingSources:
          orchResult.groundingSources.length > 0
            ? orchResult.groundingSources
            : nvidiaPreSearchSources,
        modelUsed: orchResult.modelUsed,
        attemptedModels: orchResult.attemptedModels,
        orchestrationSteps: orchResult.orchestrationSteps,
        orchestrationData: orchResult.orchestrationData,
        finishReason: orchResult.finishReason,
      };
    } catch (orchErr) {
      throw new GeminiStageExecutionError(activeModel, [activeModel], orchErr);
    }
  }

  if (usingSmartOrchestrator) {
    try {
      const orchResult = await runSmartMultiModelOrchestrator({
        nvidiaApiKey,
        nvidiaKeyPool,
        geminiApiKey: apiKey,
        rawPrompt: cleanedInput || rawPrompt,
        compiledPrompt: refinedResult.compiledPrompt,
        systemInstruction: systemInstructionWithDate,
        contents: nvidiaContents,
        hasImages: hasImageAttachments,
        intent: refinedResult.intent,
        complexity: refinedResult.complexity as PromptComplexity,
        thinkingLevel,
        targetLanguage,
        activeCuoptSkills: typedCuoptSkills,
        documentFormat,
        contextTextForDecision: decisionContextText,
        stream: streamEnabled,
        onStage: (payload) => {
          sendSse('stage', payload);
        },
        onDelta: streamEnabled
          ? (chunkText) => {
              sendSse('delta', { text: chunkText });
            }
          : undefined,
        runGeminiAggregator: apiKey
          ? async (aggParams) =>
              streamEnabled
                ? generateStreamWithRetry({
                    apiKey,
                    model: GEMINI_MODELS.MAIN_ANSWER_ENGINE,
                    explicitUserModel: false,
                    systemInstruction: aggParams.systemInstruction,
                    contents: aggParams.contents,
                    enableGoogleSearch: shouldAttachGeminiGoogleSearch,
                    onDelta: aggParams.onDelta ?? (() => {}),
                    onSearchToolFallback: handleSearchToolFallback,
                  })
                : generateWithRetry({
                    apiKey,
                    model: GEMINI_MODELS.MAIN_ANSWER_ENGINE,
                    explicitUserModel: false,
                    systemInstruction: aggParams.systemInstruction,
                    contents: aggParams.contents,
                    enableGoogleSearch: shouldAttachGeminiGoogleSearch,
                    onSearchToolFallback: handleSearchToolFallback,
                  })
          : undefined,
      });
      return {
        text: orchResult.text,
        reasoningContent: orchResult.reasoningContent,
        latencyMs: orchResult.latencyMs,
        groundingSources:
          orchResult.groundingSources.length > 0
            ? orchResult.groundingSources
            : nvidiaPreSearchSources,
        modelUsed: orchResult.modelUsed,
        attemptedModels: orchResult.attemptedModels,
        orchestrationSteps: orchResult.orchestrationSteps,
        finishReason: orchResult.finishReason,
      };
    } catch (orchErr) {
      throw new GeminiStageExecutionError(activeModel, [activeModel], orchErr);
    }
  }

  if (isOrcaRouterModel(activeModel)) {
    const orcaKey = (process.env.ORCAROUTER_API_KEY ?? '').trim();
    const compatMessages = buildCompatMessages();
    const attempted: string[] = [activeModel];
    let emittedOrcaDelta = false;
    if (orcaKey && canAttemptProviderSlot('orcarouter')) {
      const orcaController = new AbortController();
      let externalAborted = false;
      let timedOut = false;
      let receivedFirst = false;
      const onExtAbort = () => {
        externalAborted = true;
        clearTimeout(orcaTimer);
        orcaController.abort();
      };
      const orcaTimer = setTimeout(() => {
        if (!receivedFirst && !externalAborted) {
          timedOut = true;
          orcaController.abort();
        }
      }, 7_500);
      if (typeof orcaTimer.unref === 'function') orcaTimer.unref();
      abortSignal.addEventListener('abort', onExtAbort, { once: true });
      try {
        const startedAt = Date.now();
        const out = await streamOpenAiCompatibleUpstream({
          url: 'https://api.orcarouter.ai/v1/chat/completions',
          apiKey: orcaKey,
          model: activeModel,
          messages: compatMessages,
          temperature: 0.7,
          top_p: 0.95,
          max_tokens: 4096,
          presence_penalty: 0,
          frequency_penalty: 0,
          stream: streamEnabled,
          signal: orcaController.signal,
          onDelta: (d) => {
            if (d.text || d.reasoning) {
              receivedFirst = true;
              clearTimeout(orcaTimer);
            }
            if (d.text) {
              emittedOrcaDelta = true;
              sendSse('delta', { text: d.text });
            }
          },
        });
        recordProviderSlotSuccess('orcarouter');
        return {
          text: out.text,
          reasoningContent: out.reasoning || undefined,
          latencyMs: Math.max(1, Date.now() - startedAt),
          groundingSources: nvidiaPreSearchSources,
          modelUsed: activeModel,
          attemptedModels: attempted,
        };
      } catch (orcaErr) {
        const effectiveErr =
          timedOut && !externalAborted
            ? Object.assign(new Error(`HTTP_504 orcarouter (${activeModel}) first-token timeout`), {
                status: 504,
                isFirstTokenTimeout: true,
              })
            : orcaErr;
        if (isProviderCircuitBreakerFailure(effectiveErr)) {
          recordProviderSlotFailure('orcarouter', effectiveErr);
        }
        if (emittedOrcaDelta || abortSignal.aborted) {
          throw new GeminiStageExecutionError(activeModel, attempted, effectiveErr);
        }
      } finally {
        clearTimeout(orcaTimer);
        abortSignal.removeEventListener('abort', onExtAbort);
      }
    }
    const orcaCategory: ModelCategory = activeModel.includes('deepseek') ? 'coding' : 'fast';
    const orcaFallback = await tryDiscoveryOpenAiCompatFailover({
      category: orcaCategory,
      excludeIds: attempted,
      messages: compatMessages,
      stream: streamEnabled,
      signal: abortSignal,
      onDelta: (d) => {
        if (d.text) sendSse('delta', { text: d.text });
      },
    });
    if (orcaFallback) {
      return {
        text: orcaFallback.text,
        reasoningContent: orcaFallback.reasoning || undefined,
        latencyMs: orcaFallback.latencyMs,
        groundingSources: nvidiaPreSearchSources,
        modelUsed: orcaFallback.model.id,
        attemptedModels: Array.from(new Set([...attempted, ...orcaFallback.attempted])),
      };
    }
    // Fall through cleanly to Gemini/NVIDIA pool if configured
  }

  const discoveredTarget = findDiscoveredModelById(activeModel);
  if (
    !usingNvidia &&
    discoveredTarget &&
    discoveredTarget.provider !== 'gemini' &&
    discoveredTarget.provider !== 'nvidia'
  ) {
    const compatMessages = buildCompatMessages();
    let emittedCompatDelta = false;
    const attempted: string[] = [activeModel];
    if (resolveDiscoveryProviderEndpoint(discoveredTarget.provider)) {
      try {
        const out = await runOpenAiCompatDiscoveryChat({
          provider: discoveredTarget.provider,
          model: discoveredTarget.id,
          messages: compatMessages,
          stream: streamEnabled,
          firstTokenTimeoutMs: fastDirect ? 7_500 : undefined,
          signal: abortSignal,
          onDelta: (d) => {
            if (d.text) {
              emittedCompatDelta = true;
              sendSse('delta', { text: d.text });
            }
          },
        });
        return {
          text: out.text,
          reasoningContent: out.reasoning || undefined,
          latencyMs: out.latencyMs,
          groundingSources: nvidiaPreSearchSources,
          modelUsed: discoveredTarget.id,
          attemptedModels: attempted,
        };
      } catch (compatErr) {
        if (emittedCompatDelta || abortSignal.aborted) {
          throw new GeminiStageExecutionError(activeModel, attempted, compatErr);
        }
      }
    }
    const fallbackCompat = await tryDiscoveryOpenAiCompatFailover({
      category: discoveredTarget.primaryCategory,
      excludeIds: attempted,
      messages: compatMessages,
      stream: streamEnabled,
      signal: abortSignal,
      onDelta: (d) => {
        if (d.text) sendSse('delta', { text: d.text });
      },
    });
    if (fallbackCompat) {
      return {
        text: fallbackCompat.text,
        reasoningContent: fallbackCompat.reasoning || undefined,
        latencyMs: fallbackCompat.latencyMs,
        groundingSources: nvidiaPreSearchSources,
        modelUsed: fallbackCompat.model.id,
        attemptedModels: Array.from(new Set([...attempted, ...fallbackCompat.attempted])),
      };
    }
    // Fall through cleanly to Gemini/NVIDIA pool if configured
  }

  if (usingNvidia) {
    let emittedNimDelta = false;
    const primarySlotId = mapNvidiaLabelToBreakerSlot(
      nvidiaKeyPool[0]?.label ?? 'primary'
    );
    const anyNvidiaSlotAvailable =
      nvidiaKeyPool.length === 0 ||
      nvidiaKeyPool.some((slot) =>
        canAttemptProviderSlot(mapNvidiaLabelToBreakerSlot(slot.label))
      );

    // If all NVIDIA key slots have open circuit breakers and Gemini is healthy, fail over immediately
    if (
      !anyNvidiaSlotAvailable &&
      apiKey &&
      canAttemptProviderSlot('gemini') &&
      !abortSignal.aborted
    ) {
      recordTrafficFailoverSwitch();
      const fastFallbackModel: AiModelId = 'gemini-3.5-flash-lite';
      try {
        const gemFallback = streamEnabled
          ? await generateStreamWithRetry({
              apiKey,
              model: fastFallbackModel,
              explicitUserModel: true,
              systemInstruction: systemInstructionWithDate,
              contents: stage2Contents,
              enableGoogleSearch: shouldAttachGeminiGoogleSearch,
              abortSignal,
              onDelta: (chunkText) => {
                sendSse('delta', { text: chunkText });
              },
              onSearchToolFallback: handleSearchToolFallback,
            })
          : await generateWithRetry({
              apiKey,
              model: fastFallbackModel,
              explicitUserModel: true,
              systemInstruction: systemInstructionWithDate,
              contents: stage2Contents,
              enableGoogleSearch: shouldAttachGeminiGoogleSearch,
              abortSignal,
              onSearchToolFallback: handleSearchToolFallback,
            });
        recordProviderSlotSuccess('gemini');
        return {
          ...gemFallback,
          attemptedModels: Array.from(
            new Set([activeModel, ...gemFallback.attemptedModels])
          ),
        };
      } catch (gemErr) {
        if (isProviderCircuitBreakerFailure(gemErr)) {
          recordProviderSlotFailure('gemini', gemErr);
        }
      }
    }

    try {
      const disableBoltThinking = fastDirect && activeModel === 'nvidia/nemotron-3.5-bolt-e4b';
      const nimResult = await executeNvidiaNimRequest({
        apiKey: nvidiaApiKey,
        fallbackKeyPool: nvidiaKeyPool,
        model: activeModel as NvidiaModelId,
        rawPrompt: cleanedInput || rawPrompt,
        systemInstruction: systemInstructionWithDate,
        contents: nvidiaContents,
        stream: streamEnabled,
        thinkingLevel,
        ...(disableBoltThinking ? { enableThinking: false } : {}),
        ...(fastDirect ? { firstTokenTimeoutMs: 7_500, maxPoolSlotsOnTimeout: 1 } : {}),
        targetLanguage,
        contextTextForDecision: decisionContextText,
        abortSignal,
        onDelta: streamEnabled
          ? (chunkText) => {
              emittedNimDelta = true;
              sendSse('delta', { text: chunkText });
            }
          : undefined,
      });
      recordProviderSlotSuccess(primarySlotId);
      return {
        text: nimResult.text,
        reasoningContent: nimResult.reasoningContent,
        latencyMs: nimResult.latencyMs,
        groundingSources: nvidiaPreSearchSources,
        modelUsed: nimResult.modelUsed,
        attemptedModels: nimResult.attemptedModels,
        finishReason: nimResult.finishReason,
      };
    } catch (nimErr) {
      if (isProviderCircuitBreakerFailure(nimErr)) {
        recordProviderSlotFailure(primarySlotId, nimErr);
      }
      if (
        !emittedNimDelta &&
        (fastDirect || isProviderCircuitBreakerFailure(nimErr)) &&
        apiKey &&
        canAttemptProviderSlot('gemini') &&
        !abortSignal.aborted &&
        !/ABORTED_BY_USER/i.test(String(nimErr))
      ) {
        recordTrafficFailoverSwitch();
        const fastFallbackModel: AiModelId = 'gemini-3.5-flash-lite';
        try {
          const gemFallback = streamEnabled
            ? await generateStreamWithRetry({
                apiKey,
                model: fastFallbackModel,
                explicitUserModel: true,
                systemInstruction: systemInstructionWithDate,
                contents: stage2Contents,
                enableGoogleSearch: shouldAttachGeminiGoogleSearch,
                abortSignal,
                onDelta: (chunkText) => {
                  sendSse('delta', { text: chunkText });
                },
                onSearchToolFallback: handleSearchToolFallback,
              })
            : await generateWithRetry({
                apiKey,
                model: fastFallbackModel,
                explicitUserModel: true,
                systemInstruction: systemInstructionWithDate,
                contents: stage2Contents,
                enableGoogleSearch: shouldAttachGeminiGoogleSearch,
                abortSignal,
                onSearchToolFallback: handleSearchToolFallback,
              });
          recordProviderSlotSuccess('gemini');
          return {
            ...gemFallback,
            attemptedModels: Array.from(
              new Set([activeModel, ...gemFallback.attemptedModels])
            ),
          };
        } catch (gemErr) {
          if (isProviderCircuitBreakerFailure(gemErr)) {
            recordProviderSlotFailure('gemini', gemErr);
          }
          // Fall through to surface the primary NVIDIA diagnostic if Gemini failover also fails.
        }
      }
      if (!emittedNimDelta && !abortSignal.aborted && !/ABORTED_BY_USER/i.test(String(nimErr))) {
        const discFallback = await tryDiscoveryOpenAiCompatFailover({
          category: inferFailoverCategory(),
          excludeIds: [activeModel],
          messages: buildCompatMessages(),
          stream: streamEnabled,
          signal: abortSignal,
          onDelta: (d) => {
            if (d.text) sendSse('delta', { text: d.text });
          },
        });
        if (discFallback) {
          return {
            text: discFallback.text,
            reasoningContent: discFallback.reasoning || undefined,
            latencyMs: discFallback.latencyMs,
            groundingSources: nvidiaPreSearchSources,
            modelUsed: discFallback.model.id,
            attemptedModels: Array.from(new Set([activeModel, ...discFallback.attempted])),
          };
        }
      }
      throw new GeminiStageExecutionError(activeModel, [activeModel], nimErr);
    }
  }

  const buildFailoverPool = (): NvidiaApiKeySlot[] => {
    const helperSlots = nvidiaKeyPool.filter((s) => s.label === 'chatbothelper');
    const primarySlots = nvidiaKeyPool.filter((s) => s.label !== 'chatbothelper');
    return [...helperSlots, ...primarySlots];
  };

  // Skip Gemini immediately when its circuit breaker is open and NVIDIA pool is available
  if (
    (!apiKey || !canAttemptProviderSlot('gemini')) &&
    nvidiaKeyPool.length > 0
  ) {
    if (apiKey) recordTrafficFailoverSwitch();
    const failoverPool = buildFailoverPool();
    const failoverModel: NvidiaModelId = hasImageAttachments
      ? 'nvidia/nemotron-3.5-super-vl-120b-a12b'
      : 'nvidia/nemotron-3.5-lightning-30b-a3b';
    const nimFailover = await executeNvidiaNimRequest({
      apiKey: failoverPool[0].key,
      fallbackKeyPool: failoverPool,
      model: failoverModel,
      rawPrompt: cleanedInput || rawPrompt,
      systemInstruction: systemInstructionWithDate,
      contents: nvidiaContents,
      stream: streamEnabled,
      thinkingLevel,
      targetLanguage,
      abortSignal,
      onDelta: streamEnabled
        ? (chunkText) => {
            sendSse('delta', { text: chunkText });
          }
        : undefined,
    });
    recordProviderSlotSuccess(mapNvidiaLabelToBreakerSlot(failoverPool[0].label));
    return {
      text: nimFailover.text,
      reasoningContent: nimFailover.reasoningContent,
      latencyMs: nimFailover.latencyMs,
      groundingSources: nvidiaPreSearchSources,
      modelUsed: nimFailover.modelUsed,
      attemptedModels: nimFailover.attemptedModels,
      finishReason: nimFailover.finishReason,
    };
  }

  let emittedGeminiDelta = false;
  try {
    const gemOut = streamEnabled
      ? await generateStreamWithRetry({
          apiKey,
          model: activeModel,
          explicitUserModel: Boolean(requestedModelOverride),
          systemInstruction: systemInstructionWithDate,
          contents: stage2Contents,
          enableGoogleSearch: shouldAttachGeminiGoogleSearch,
          abortSignal,
          onDelta: (chunkText) => {
            emittedGeminiDelta = true;
            sendSse('delta', { text: chunkText });
          },
          onSearchToolFallback: handleSearchToolFallback,
        })
      : await generateWithRetry({
          apiKey,
          model: activeModel,
          explicitUserModel: Boolean(requestedModelOverride),
          systemInstruction: systemInstructionWithDate,
          contents: stage2Contents,
          enableGoogleSearch: shouldAttachGeminiGoogleSearch,
          abortSignal,
          onSearchToolFallback: handleSearchToolFallback,
        });
    recordProviderSlotSuccess('gemini');
    return gemOut;
  } catch (geminiErr: unknown) {
    if (abortSignal.aborted) {
      throw geminiErr;
    }
    const geminiDiag = extractGeminiErrorDiagnostics(geminiErr);
    const isQuotaOrLimit =
      geminiDiag.httpStatus === 429 ||
      geminiDiag.httpStatus === 503 ||
      geminiDiag.apiCode === 'RESOURCE_EXHAUSTED' ||
      isNvidiaRateLimitOrQuotaError(geminiErr) ||
      isProviderCircuitBreakerFailure(geminiErr);

    if (isQuotaOrLimit) {
      recordProviderSlotFailure('gemini', geminiErr);
    }

    if (!emittedGeminiDelta && isQuotaOrLimit && nvidiaKeyPool.length > 0) {
      recordTrafficFailoverSwitch();
      const failoverPool = buildFailoverPool();
      const failoverModel: NvidiaModelId = hasImageAttachments
        ? 'nvidia/nemotron-3.5-super-vl-120b-a12b'
        : 'nvidia/nemotron-3.5-lightning-30b-a3b';
      const priorAttempts =
        geminiErr instanceof GeminiStageExecutionError
          ? [...geminiErr.attemptedModels]
          : [activeModel];
      const nimFailover = await executeNvidiaNimRequest({
        apiKey: failoverPool[0].key,
        fallbackKeyPool: failoverPool,
        model: failoverModel,
        rawPrompt: cleanedInput || rawPrompt,
        systemInstruction: systemInstructionWithDate,
        contents: nvidiaContents,
        stream: streamEnabled,
        thinkingLevel,
        targetLanguage,
        abortSignal,
        onDelta: streamEnabled
          ? (chunkText) => {
              sendSse('delta', { text: chunkText });
            }
          : undefined,
      });
      recordProviderSlotSuccess(mapNvidiaLabelToBreakerSlot(failoverPool[0].label));
      return {
        text: nimFailover.text,
        reasoningContent: nimFailover.reasoningContent,
        latencyMs: nimFailover.latencyMs,
        groundingSources: nvidiaPreSearchSources,
        modelUsed: nimFailover.modelUsed,
        attemptedModels: Array.from(
          new Set([...priorAttempts, ...nimFailover.attemptedModels])
        ),
        finishReason: nimFailover.finishReason,
      };
    }
    if (!emittedGeminiDelta && !abortSignal.aborted) {
      const discFallback = await tryDiscoveryOpenAiCompatFailover({
        category: inferFailoverCategory(),
        excludeIds: [activeModel],
        messages: buildCompatMessages(),
        stream: streamEnabled,
        signal: abortSignal,
        onDelta: (d) => {
          if (d.text) sendSse('delta', { text: d.text });
        },
      });
      if (discFallback) {
        return {
          text: discFallback.text,
          reasoningContent: discFallback.reasoning || undefined,
          latencyMs: discFallback.latencyMs,
          groundingSources: nvidiaPreSearchSources,
          modelUsed: discFallback.model.id,
          attemptedModels: Array.from(new Set([activeModel, ...discFallback.attempted])),
        };
      }
    }
    throw geminiErr;
  }
}
