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
  isSmartOrchestratorModel,
  isSymphonyOrchestratorModel,
  type NvidiaModelId,
} from '../modelConfig';
import {
  isNvidiaRateLimitOrQuotaError,
  type NvidiaApiKeySlot,
} from './nvidiaKeyPool';
import { executeNvidiaNimRequest } from './nvidiaExecutor';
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

  const usingSmartOrchestrator = isSmartOrchestratorModel(activeModel);
  const usingSymphony = isSymphonyOrchestratorModel(activeModel);
  const usingAutonomousAgent = isAutonomousAgentModel(activeModel);
  const usingAcademicWriter = isAcademicWriterModel(activeModel);
  const usingNvidia = isNvidiaModel(activeModel);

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
        activeCuoptSkills,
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
        activeCuoptSkills,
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
        activeCuoptSkills,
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

  if (usingNvidia) {
    let emittedNimDelta = false;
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
      if (
        !emittedNimDelta &&
        fastDirect &&
        apiKey &&
        !abortSignal.aborted &&
        !/ABORTED_BY_USER/i.test(String(nimErr))
      ) {
        const fastFallbackModel: AiModelId = hasImageAttachments
          ? 'gemini-2.5-flash'
          : 'gemini-2.5-flash-lite';
        try {
          const gemFallback = streamEnabled
            ? await generateStreamWithRetry({
                apiKey,
                model: fastFallbackModel,
                explicitUserModel: false,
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
                explicitUserModel: false,
                systemInstruction: systemInstructionWithDate,
                contents: stage2Contents,
                enableGoogleSearch: shouldAttachGeminiGoogleSearch,
                abortSignal,
                onSearchToolFallback: handleSearchToolFallback,
              });
          return {
            ...gemFallback,
            attemptedModels: Array.from(
              new Set([activeModel, ...gemFallback.attemptedModels])
            ),
          };
        } catch {
          // Fall through to surface the primary NVIDIA diagnostic if Gemini failover also fails.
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

  if (!apiKey && nvidiaKeyPool.length > 0) {
    const failoverModel: NvidiaModelId = hasImageAttachments
      ? 'nvidia/nemotron-3.5-super-vl-120b-a12b'
      : 'nvidia/nemotron-3.5-lightning-30b-a3b';
    const nimFailover = await executeNvidiaNimRequest({
      apiKey: buildFailoverPool()[0].key,
      fallbackKeyPool: buildFailoverPool(),
      model: failoverModel,
      rawPrompt: cleanedInput || rawPrompt,
      systemInstruction: systemInstructionWithDate,
      contents: nvidiaContents,
      stream: streamEnabled,
      thinkingLevel,
      targetLanguage,
      onDelta: streamEnabled
        ? (chunkText) => {
            sendSse('delta', { text: chunkText });
          }
        : undefined,
    });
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
    return streamEnabled
      ? await generateStreamWithRetry({
          apiKey,
          model: activeModel,
          explicitUserModel: Boolean(requestedModelOverride),
          systemInstruction: systemInstructionWithDate,
          contents: stage2Contents,
          enableGoogleSearch: shouldAttachGeminiGoogleSearch,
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
          onSearchToolFallback: handleSearchToolFallback,
        });
  } catch (geminiErr: unknown) {
    const geminiDiag = extractGeminiErrorDiagnostics(geminiErr);
    const isQuotaOrLimit =
      geminiDiag.httpStatus === 429 ||
      geminiDiag.httpStatus === 503 ||
      geminiDiag.apiCode === 'RESOURCE_EXHAUSTED' ||
      isNvidiaRateLimitOrQuotaError(geminiErr);

    if (!emittedGeminiDelta && isQuotaOrLimit && nvidiaKeyPool.length > 0) {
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
        onDelta: streamEnabled
          ? (chunkText) => {
              sendSse('delta', { text: chunkText });
            }
          : undefined,
      });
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
    throw geminiErr;
  }
}
