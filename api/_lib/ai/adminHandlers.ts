import type { Request, Response } from 'express';
import {
  AI_DEFAULT_ADMIN_CONFIG,
  buildOptimizedPromptPackage,
  findMatchedBlockedTopic,
  type AiContextSnapshot,
  type GeminiContentMessage,
} from '../aiPromptOptimizer';
import {
  GEMINI_MODELS,
  isAcademicWriterModel,
  isAnyOrchestrationMode,
  isAutonomousAgentModel,
  isNvidiaModel,
  isSmartOrchestratorModel,
  isSymphonyOrchestratorModel,
  type NvidiaModelId,
} from '../modelConfig';
import {
  isChatbothelperKeyConfigured,
  orderNvidiaKeyPoolByHealth,
  resolveNvidiaApiKeyPool,
} from './nvidiaKeyPool';
import { executeNvidiaNimRequest } from './nvidiaExecutor';
import { runSmartMultiModelOrchestrator } from '../smartOrchestrator';
import {
  runAcademicPaperOrchestrator,
  runAutonomousAgentOrchestrator,
  runSymphonyOrchestrator,
} from '../orchestrator';
import type {
  OrchestrationLiveState,
  OrchestrationStepTrace,
} from '../promptEngine';
import {
  aiRuntimeTelemetry,
  parsePageContext,
  resolveConfiguredModel,
} from './geminiConfig';
import {
  generateWithRetry,
  mapGeminiFailureResponse,
} from './geminiClient';

/**
 * Authenticated admin endpoint returning AI server health, key status,
 * active configuration summary, and runtime telemetry.
 */
export function handleGeminiAdminStatus(
  _req: Request,
  res: Response,
  getContextSnapshot?: () => AiContextSnapshot
): void {
  const snapshot = getContextSnapshot ? getContextSnapshot() : undefined;
  const cfg = {
    ...AI_DEFAULT_ADMIN_CONFIG,
    ...(snapshot?.settings ?? {}),
  };
  const keyConfigured = Boolean((process.env.GEMINI_API_KEY ?? '').trim());
  const nvidiaKeyConfigured = Boolean((process.env.NVIDIA_API_KEY ?? '').trim());
  const chatbothelperKeyConfigured = isChatbothelperKeyConfigured();
  const activeModel = resolveConfiguredModel(cfg.aiModel);

  res.json({
    ok: true,
    keyConfigured,
    nvidiaKeyConfigured,
    chatbothelperKeyConfigured,
    aiEnabled: cfg.aiEnabled,
    model: activeModel,
    thinkingLevel: cfg.aiThinkingLevel,
    optimizerEnabled: cfg.aiPromptOptimizerEnabled,
    rateLimitPer5Min: cfg.aiRateLimitPer5Min,
    maxPromptLength: cfg.aiMaxPromptLength,
    maxHistoryTurns: cfg.aiMaxHistoryTurns,
    telemetry: {
      totalRequests: aiRuntimeTelemetry.totalRequests,
      totalSuccess: aiRuntimeTelemetry.totalSuccess,
      totalErrors: aiRuntimeTelemetry.totalErrors,
      rateLimitedCount: aiRuntimeTelemetry.rateLimitedCount,
      blockedCount: aiRuntimeTelemetry.blockedCount,
      lastModelUsed: aiRuntimeTelemetry.lastModelUsed,
      lastLatencyMs: aiRuntimeTelemetry.lastLatencyMs,
      lastError: aiRuntimeTelemetry.lastError,
      lastResponseAt: aiRuntimeTelemetry.lastResponseAt,
    },
  });
}

/**
 * Authenticated admin endpoint handler for previewing how raw visitor prompts
 * are cleaned, classified, and enriched before reaching Gemini.
 */
export function handleGeminiPromptPreview(
  req: Request,
  res: Response,
  getContextSnapshot?: () => AiContextSnapshot
): void {
  const body = (req.body ?? {}) as {
    prompt?: unknown;
    language?: unknown;
    pageContext?: unknown;
    settingsOverride?: unknown;
  };
  const rawPrompt = typeof body.prompt === 'string' ? body.prompt : '';
  if (!rawPrompt.trim()) {
    res.status(400).json({ error: 'Sample prompt is required.' });
    return;
  }

  const baseSnapshot = getContextSnapshot ? getContextSnapshot() : {};
  const override =
    body.settingsOverride && typeof body.settingsOverride === 'object'
      ? (body.settingsOverride as Partial<AiContextSnapshot['settings']>)
      : undefined;
  const mergedSettings = {
    ...AI_DEFAULT_ADMIN_CONFIG,
    ...(baseSnapshot.settings ?? {}),
    ...(override ?? {}),
  };

  const pkg = buildOptimizedPromptPackage({
    rawPrompt: rawPrompt.slice(0, 4000),
    requestedLanguage:
      body.language === 'fa' || body.language === 'en' ? body.language : undefined,
    pageContext: parsePageContext(body.pageContext),
    contextSnapshot: {
      ...baseSnapshot,
      settings: mergedSettings,
    },
  });

  const matchedBlockedTopic = findMatchedBlockedTopic(
    pkg.cleanedInput,
    mergedSettings.aiBlockedTopics
  );

  res.json({
    ok: true,
    intent: pkg.intent,
    detectedLanguage: pkg.detectedLanguage,
    targetLanguage: pkg.targetLanguage,
    hadInjectionAttempt: pkg.hadInjectionAttempt,
    matchedBlockedTopic,
    optimizerApplied: pkg.optimizerApplied,
    cleanedInput: pkg.cleanedInput,
    optimizedUserPrompt: pkg.optimizedUserPrompt,
    systemInstructionPreview: pkg.systemInstruction.slice(0, 1500),
  });
}

/**
 * Authenticated admin endpoint allowing live end-to-end testing of unsaved
 * draft AI settings directly against Gemini without affecting public traffic.
 */
export async function handleGeminiAdminTestChat(
  req: Request,
  res: Response,
  getContextSnapshot?: () => AiContextSnapshot
): Promise<void> {
  try {
    const body = (req.body ?? {}) as {
      prompt?: unknown;
      language?: unknown;
      settingsOverride?: unknown;
    };
    const rawPrompt = typeof body.prompt === 'string' ? body.prompt : '';
    if (!rawPrompt.trim()) {
      res.status(400).json({ error: 'Test prompt is required.' });
      return;
    }

    const baseSnapshot = getContextSnapshot ? getContextSnapshot() : {};
    const override =
      body.settingsOverride && typeof body.settingsOverride === 'object'
        ? (body.settingsOverride as Partial<AiContextSnapshot['settings']>)
        : undefined;
    const mergedSettings = {
      ...AI_DEFAULT_ADMIN_CONFIG,
      ...(baseSnapshot.settings ?? {}),
      ...(override ?? {}),
    };

    const pkg = buildOptimizedPromptPackage({
      rawPrompt: rawPrompt.slice(0, 4000),
      requestedLanguage:
        body.language === 'fa' || body.language === 'en' ? body.language : undefined,
      contextSnapshot: {
        ...baseSnapshot,
        settings: mergedSettings,
      },
    });

    const matchedBlockedTopic = findMatchedBlockedTopic(
      pkg.cleanedInput,
      mergedSettings.aiBlockedTopics
    );
    if (matchedBlockedTopic) {
      res.json({
        ok: true,
        blocked: true,
        matchedBlockedTopic,
        intent: 'general',
        targetLanguage: pkg.targetLanguage,
        model: resolveConfiguredModel(mergedSettings.aiModel),
        latencyMs: 0,
        optimizedUserPrompt: pkg.optimizedUserPrompt,
        reply:
          pkg.targetLanguage === 'fa'
            ? `موضوع «${matchedBlockedTopic}» در لیست موضوعات مسدودشده ادمین قرار دارد.`
            : `Blocked by admin restricted topic rule: "${matchedBlockedTopic}".`,
      });
      return;
    }

    const activeModel = resolveConfiguredModel(mergedSettings.aiModel);
    const usingSmartOrchestrator = isSmartOrchestratorModel(activeModel);
    const usingSymphony = isSymphonyOrchestratorModel(activeModel);
    const usingAutonomousAgent = isAutonomousAgentModel(activeModel);
    const usingAcademicWriter = isAcademicWriterModel(activeModel);
    const usingAnyOrchestration = isAnyOrchestrationMode(activeModel);
    const usingNvidia = isNvidiaModel(activeModel);
    const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
    const nvidiaKeyPool = resolveNvidiaApiKeyPool();
    const nvidiaApiKey = orderNvidiaKeyPoolByHealth(nvidiaKeyPool)[0]?.key ?? '';

    if (usingAnyOrchestration && !apiKey && !nvidiaApiKey) {
      res.status(503).json({
        error:
          'Multi-model orchestration requires GEMINI_API_KEY, NVIDIA_API_KEY, or CHATBOTHELPER_API_KEY in Settings > Secrets.',
        code: 'GEMINI_KEY_MISSING',
        optimizedUserPrompt: pkg.optimizedUserPrompt,
      });
      return;
    }

    if (usingNvidia && !nvidiaApiKey) {
      res.status(503).json({
        error:
          'NVIDIA API key is not configured. Please check Settings > Secrets (NVIDIA_API_KEY or CHATBOTHELPER_API_KEY).',
        code: 'NVIDIA_KEY_MISSING',
        optimizedUserPrompt: pkg.optimizedUserPrompt,
      });
      return;
    }

    if (!usingNvidia && !usingAnyOrchestration && !apiKey) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please check Settings > Secrets.',
        code: 'GEMINI_KEY_MISSING',
        optimizedUserPrompt: pkg.optimizedUserPrompt,
      });
      return;
    }

    const adminGeminiRunner = apiKey
      ? async (runnerParams: {
          systemInstruction: string;
          contents: GeminiContentMessage[];
          temperatureOverride?: number;
          maxTokensOverride?: number;
          enableGoogleSearch?: boolean;
          abortSignal?: AbortSignal;
        }) =>
          generateWithRetry({
            apiKey,
            model: GEMINI_MODELS.MAIN_ANSWER_ENGINE,
            explicitUserModel: false,
            systemInstruction: runnerParams.systemInstruction,
            contents: runnerParams.contents,
            temperatureOverride: runnerParams.temperatureOverride,
            maxTokensOverride: runnerParams.maxTokensOverride,
            enableGoogleSearch: runnerParams.enableGoogleSearch,
            abortSignal: runnerParams.abortSignal,
          })
      : undefined;

    const result: {
      text: string;
      reasoningContent?: string;
      modelUsed: string;
      attemptedModels: string[];
      orchestrationSteps?: OrchestrationStepTrace[];
      orchestrationData?: OrchestrationLiveState;
      latencyMs: number;
    } = usingSymphony
      ? await runSymphonyOrchestrator({
          nvidiaApiKey,
          nvidiaKeyPool,
          geminiApiKey: apiKey,
          rawPrompt: pkg.cleanedInput || rawPrompt,
          systemInstruction: pkg.systemInstruction,
          contents: pkg.contents,
          hasImages: false,
          thinkingLevel: mergedSettings.aiThinkingLevel,
          targetLanguage: pkg.targetLanguage,
          stream: false,
          runGeminiRunner: adminGeminiRunner,
        })
      : usingAutonomousAgent
        ? await runAutonomousAgentOrchestrator({
            nvidiaApiKey,
            nvidiaKeyPool,
            geminiApiKey: apiKey,
            rawPrompt: pkg.cleanedInput || rawPrompt,
            systemInstruction: pkg.systemInstruction,
            contents: pkg.contents,
            needsWebSearch: false,
            thinkingLevel: mergedSettings.aiThinkingLevel,
            targetLanguage: pkg.targetLanguage,
            activeCuoptSkills: [],
            artifactEnabled: false,
            documentFormat: null,
            stream: false,
            runGeminiRunner: adminGeminiRunner,
          })
        : usingAcademicWriter
          ? await runAcademicPaperOrchestrator({
              nvidiaApiKey,
              nvidiaKeyPool,
              geminiApiKey: apiKey,
              rawPrompt: pkg.cleanedInput || rawPrompt,
              academicConfig: {
                format: 'ieee',
                language: pkg.targetLanguage,
              },
              systemInstruction: pkg.systemInstruction,
              contents: pkg.contents,
              needsWebSearch: false,
              thinkingLevel: mergedSettings.aiThinkingLevel,
              stream: false,
              runGeminiRunner: adminGeminiRunner,
            })
          : usingSmartOrchestrator
            ? await runSmartMultiModelOrchestrator({
                nvidiaApiKey,
                nvidiaKeyPool,
                geminiApiKey: apiKey,
                rawPrompt: pkg.cleanedInput || rawPrompt,
                systemInstruction: pkg.systemInstruction,
                contents: pkg.contents,
                hasImages: false,
                intent: pkg.intent,
                thinkingLevel: mergedSettings.aiThinkingLevel,
                targetLanguage: pkg.targetLanguage,
                stream: false,
                runGeminiAggregator: apiKey
                  ? async (aggParams) =>
                      generateWithRetry({
                        apiKey,
                        model: GEMINI_MODELS.MAIN_ANSWER_ENGINE,
                        explicitUserModel: false,
                        systemInstruction: aggParams.systemInstruction,
                        contents: aggParams.contents,
                      })
                  : undefined,
              })
            : usingNvidia
              ? await (async () => {
                  const nimResult = await executeNvidiaNimRequest({
                    apiKey: nvidiaApiKey,
                    fallbackKeyPool: nvidiaKeyPool,
                    model: activeModel as NvidiaModelId,
                    rawPrompt: pkg.cleanedInput || rawPrompt,
                    systemInstruction: pkg.systemInstruction,
                    contents: pkg.contents,
                    stream: false,
                    thinkingLevel: mergedSettings.aiThinkingLevel,
                    targetLanguage: pkg.targetLanguage,
                  });
                  return {
                    text: nimResult.text,
                    reasoningContent: nimResult.reasoningContent,
                    modelUsed: nimResult.modelUsed,
                    attemptedModels: nimResult.attemptedModels,
                    latencyMs: nimResult.latencyMs,
                  };
                })()
              : await generateWithRetry({
                  apiKey,
                  model: activeModel,
                  explicitUserModel: true,
                  systemInstruction: pkg.systemInstruction,
                  contents: pkg.contents,
                });

    aiRuntimeTelemetry.lastModelUsed = result.modelUsed || activeModel;
    aiRuntimeTelemetry.lastLatencyMs = result.latencyMs;
    aiRuntimeTelemetry.lastError = null;
    aiRuntimeTelemetry.lastResponseAt = new Date().toISOString();

    res.json({
      ok: true,
      reply: result.text || '—',
      model: result.modelUsed || activeModel,
      attemptedModels: result.attemptedModels,
      thinkingLevel: mergedSettings.aiThinkingLevel,
      latencyMs: result.latencyMs,
      intent: pkg.intent,
      targetLanguage: pkg.targetLanguage,
      optimizedUserPrompt: pkg.optimizedUserPrompt,
      ...(result.reasoningContent ? { reasoningContent: result.reasoningContent } : {}),
      ...(result.orchestrationSteps && result.orchestrationSteps.length > 0
        ? { orchestrationSteps: result.orchestrationSteps }
        : {}),
      ...(result.orchestrationData ? { orchestrationData: result.orchestrationData } : {}),
    });
  } catch (err: unknown) {
    const mapped = mapGeminiFailureResponse(err);
    res.status(mapped.status).json({
      error: mapped.error,
      code: mapped.code,
      ...(mapped.detail ? { detail: mapped.detail } : {}),
    });
  }
}
