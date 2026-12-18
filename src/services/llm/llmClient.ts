/**
 * Unified Multi-Provider LLM Client (Streaming-First, Zero-Timeout, Deterministic-First)
 *
 * - Runs Zero-Token Deterministic Pre-Processor before any LLM call
 * - Enforces Tier/RBAC quotas & model permissions with structured limit payloads
 * - Supports Deterministic-First Smart Auto-Routing (skips heavy LLM routers for
 *   lightweight prompts; routes Persian/multilingual, reasoning, vision, and
 *   heavy tasks intelligently)
 * - Uses `/api/llm/chat` backend proxy (zero secrets in client bundle; safe
 *   in-memory BYOK/proxy settings hook for client-only previews)
 * - Strictly ZERO timeouts (`timeout: null`), manual `AbortSignal` cancel only
 * - Terminal-error-only fallback to Gemini 3.5 (NEVER triggered by slowness)
 */

import {
  zeroTimeoutStreamFetch,
  withPatientRetry,
  isManualAbortError,
  ZeroTimeoutHttpError,
  type SseHeartbeatPayload,
} from '../runtime/zeroTimeoutTransport';
import {
  createVercelFallbackFetch,
  type AiRoutingMode,
} from '../../utils/aiBackendRouting';
import {
  runDeterministicPreProcessor,
  cacheDeterministicResponse,
  pruneConversationHistory,
  estimateTokenCount,
  defaultResponseCache,
  type ConversationMessage,
  type DeterministicPipelineResult,
  type ResponseCacheAdapter,
  type UrlPolicyOptions,
} from '../deterministic/deterministicPipeline';
import { tokenTelemetry, type TokenTelemetryStore } from '../deterministic/tokenTelemetry';
import {
  tierPolicyEngine,
  type TierActorContext,
  type TierPolicyEngine,
  type StructuredLimitPayload,
} from '../tiers/tierPolicyEngine';
import {
  modelRegistry,
  GEMINI_FALLBACK_MODEL_ID,
  type CentralModelRegistry,
  type RegisteredModel,
} from './modelRegistry';

export interface ClientProxySettings {
  /** Custom backend proxy endpoint (default `/api/llm/chat`). */
  proxyEndpoint: string;
  /** Optional auth header for backend session verification. */
  authBearerToken?: string;
  /**
   * Optional BYOK OrcaRouter key held strictly in JS memory (never written to
   * localStorage, never hardcoded) for client-only preview deployments.
   */
  byokOrcaRouterKey?: string;
  /** Optional split-deployment routing mode (`smart-split` | `vercel-only` | `render-first`). */
  routingMode?: AiRoutingMode;
  /** Whether calls through this proxy represent multi-stage orchestration pipelines. */
  isPipeline?: boolean;
}

let inMemoryProxySettings: ClientProxySettings = {
  proxyEndpoint: '/api/llm/chat',
};

export function setClientProxySettings(
  patch: Partial<ClientProxySettings>
): ClientProxySettings {
  inMemoryProxySettings = {
    ...inMemoryProxySettings,
    ...patch,
  };
  return {
    proxyEndpoint: inMemoryProxySettings.proxyEndpoint,
    authBearerToken: inMemoryProxySettings.authBearerToken ? '[SET]' : undefined,
    byokOrcaRouterKey: inMemoryProxySettings.byokOrcaRouterKey ? '[SET]' : undefined,
  };
}

export function getClientProxyEndpoint(): string {
  return inMemoryProxySettings.proxyEndpoint || '/api/llm/chat';
}

export function resetClientProxySettingsForTests(): void {
  inMemoryProxySettings = { proxyEndpoint: '/api/llm/chat' };
}

export interface LlmAttachmentInput {
  mimeType: string;
  sizeBytes: number;
  name?: string;
  dataBase64?: string;
  url?: string;
}

export interface LlmChatRequest {
  prompt: string;
  messages?: ConversationMessage[];
  modelId?: string;
  /** Enables deterministic-first smart auto-routing when modelId is omitted or `'auto'`. */
  autoRoute?: boolean;
  /** Marks whether this request is part of a multi-stage orchestration pipeline. */
  isPipeline?: boolean;
  systemPrompt?: string;
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  stream?: boolean;
  attachments?: LlmAttachmentInput[];
  actor?: TierActorContext;
  enableGreetingOffload?: boolean;
  redactPii?: boolean;
  bypassCache?: boolean;
  cacheTtlMs?: number;
  urlPolicy?: UrlPolicyOptions;
  blockedKeywords?: string[];
  /** Bound ONLY to explicit user Cancel/Stop button. Never a timer. */
  signal?: AbortSignal;
  onDelta?: (delta: { text?: string; reasoning?: string }) => void;
  onHeartbeat?: (hb: SseHeartbeatPayload) => void;
  onFallback?: (info: {
    fromModel: string;
    toModel: string;
    reason: string;
  }) => void;
  onRouteResolved?: (info: {
    modelId: string;
    provider: string;
    reason: string;
  }) => void;
}

export interface LlmChatResponse {
  ok: boolean;
  text: string;
  reasoning?: string;
  modelId: string;
  provider: string;
  handledDeterministically: boolean;
  deterministicResult?: DeterministicPipelineResult;
  fallbackUsed: boolean;
  fallbackFromModel?: string;
  limitViolation?: StructuredLimitPayload;
  blockedReason?: string;
  tokensEstimated: {
    input: number;
    output: number;
    saved: number;
  };
  elapsedMs: number;
  heartbeatsReceived: number;
}

export interface DeterministicRouteDecision {
  model: RegisteredModel;
  reason: string;
}

/**
 * Deterministic-First Smart Auto-Router:
 * Selects the optimal active model allowed for the user's tier WITHOUT calling
 * an LLM router for lightweight/standard queries.
 */
export function selectModelDeterministically(
  input: {
    preRoute: DeterministicPipelineResult['preRoute'];
    actor: TierActorContext;
    hasVisionAttachment: boolean;
    requestedModelId?: string;
  },
  registry: CentralModelRegistry = modelRegistry,
  policyEngine: TierPolicyEngine = tierPolicyEngine
): DeterministicRouteDecision {
  const tierModels = registry.listForTier(input.actor.tier).filter((m) =>
    policyEngine.checkModelAccess(input.actor, m.id).allowed
  );

  const pickFirstAvailable = (
    candidates: string[],
    reason: string
  ): DeterministicRouteDecision | null => {
    for (const id of candidates) {
      const found = tierModels.find((m) => m.id === id);
      if (found) return { model: found, reason };
    }
    return null;
  };

  if (
    input.requestedModelId &&
    input.requestedModelId !== 'auto' &&
    input.requestedModelId.trim().length > 0
  ) {
    const exact = registry.getById(input.requestedModelId);
    if (exact && exact.status !== 'disabled') {
      return { model: exact, reason: 'explicit-selection' };
    }
  }

  if (input.hasVisionAttachment) {
    const visionPick = pickFirstAvailable(
      [
        'nvidia/nemotron-3.5-super-vl-120b-a12b',
        'gemini-3.5-flash',
        'minimaxai/minimax-m3.1-flash',
        'gemini-3.5-flash-lite',
      ],
      'deterministic-vision-route'
    );
    if (visionPick) return visionPick;
  }

  // Lightweight queries skip heavy routers completely -> fast free OrcaRouter models
  if (input.preRoute.skipHeavyRouter) {
    const fastCandidates =
      input.preRoute.language === 'fa'
        ? [
            'z-ai/glm-5.3-flash-free',
            'orcarouter/free',
            'gemini-3.5-flash',
          ]
        : [
            'orcarouter/free',
            'deepseek/deepseek-v4.1-flash-1214-free',
            'z-ai/glm-5.3-flash-free',
            'gemini-3.5-flash',
          ];
    const lightPick = pickFirstAvailable(
      fastCandidates,
      'deterministic-lightweight-free-route'
    );
    if (lightPick) return lightPick;
  }

  // Heavy reasoning / math / code / academic
  if (input.preRoute.routeTier === 'heavy') {
    const heavyCandidates = input.preRoute.hasAcademicSignals
      ? [
          'academic-writer',
          'nvidia/nemotron-3-ultra-550b-a55b',
          'deepseek/deepseek-v4.1-flash-1214-free',
          'gemini-3.5-flash',
        ]
      : input.preRoute.hasCodeSignals || input.preRoute.hasMathSignals
        ? [
            'nvidia/nemotron-3-ultra-550b-a55b',
            'moonshotai/kimi-k3.1-pro',
            'deepseek/deepseek-v4.1-flash-1214-free',
            'gemini-3.5-flash',
          ]
        : [
            'smart-orchestrator',
            'deepseek/deepseek-v4.1-flash-1214-free',
            'gemini-3.5-flash',
          ];
    const heavyPick = pickFirstAvailable(
      heavyCandidates,
      'deterministic-heavy-specialist-route'
    );
    if (heavyPick) return heavyPick;
  }

  // Standard tier balanced route
  const standardCandidates =
    input.preRoute.language === 'fa'
      ? [
          'z-ai/glm-5.3-flash-free',
          'deepseek/deepseek-v4.1-flash-1214-free',
          'orcarouter/free',
          'gemini-3.5-flash',
        ]
      : [
          'deepseek/deepseek-v4.1-flash-1214-free',
          'orcarouter/free',
          'gemini-3.5-flash',
        ];
  const standardPick = pickFirstAvailable(
    standardCandidates,
    'deterministic-standard-route'
  );
  if (standardPick) return standardPick;

  const fallback =
    registry.getById(GEMINI_FALLBACK_MODEL_ID) ?? registry.listAll()[0];
  return { model: fallback, reason: 'default-fallback-route' };
}

/**
 * Classifies terminal provider errors eligible for Gemini 3.5 fallback.
 * Never returns true on manual cancel (`AbortError`).
 */
export function isTerminalProviderError(err: unknown): boolean {
  if (isManualAbortError(err)) return false;
  if (err instanceof ZeroTimeoutHttpError) {
    // 4xx policy/quota errors for the user's own tier (403 TIER_LIMIT) should not silently bypass policy
    const parsed = err.parsedBody as { code?: unknown } | undefined;
    if (
      err.status === 403 &&
      typeof parsed?.code === 'string' &&
      parsed.code.includes('CAP')
    ) {
      return false;
    }
    return err.status >= 400;
  }
  return err instanceof Error;
}

export class UnifiedLlmClient {
  private readonly registry: CentralModelRegistry;
  private readonly policyEngine: TierPolicyEngine;
  private readonly cache: ResponseCacheAdapter;
  private readonly telemetry: TokenTelemetryStore;
  private readonly fetchImpl?: typeof fetch;

  constructor(deps?: {
    registry?: CentralModelRegistry;
    policyEngine?: TierPolicyEngine;
    cache?: ResponseCacheAdapter;
    telemetry?: TokenTelemetryStore;
    fetchImpl?: typeof fetch;
  }) {
    this.registry = deps?.registry ?? modelRegistry;
    this.policyEngine = deps?.policyEngine ?? tierPolicyEngine;
    this.cache = deps?.cache ?? defaultResponseCache;
    this.telemetry = deps?.telemetry ?? tokenTelemetry;
    this.fetchImpl = deps?.fetchImpl;
  }

  async chat(request: LlmChatRequest): Promise<LlmChatResponse> {
    const startedAt = Date.now();
    const actor: TierActorContext = request.actor ?? {
      subjectId: 'guest:anonymous',
      tier: 'guest',
    };
    const attachments = request.attachments ?? [];
    const hasVisionAttachment = attachments.some((a) =>
      a.mimeType.startsWith('image/')
    );

    // 1. File upload tier enforcement
    if (attachments.length > 0) {
      const uploadCheck = this.policyEngine.checkFileUploadAllowance(
        actor,
        attachments.map((a) => ({ mimeType: a.mimeType, sizeBytes: a.sizeBytes }))
      );
      if (!uploadCheck.allowed) {
        return {
          ok: false,
          text: '',
          modelId: request.modelId ?? 'none',
          provider: 'policy',
          handledDeterministically: true,
          fallbackUsed: false,
          limitViolation: uploadCheck,
          blockedReason: uploadCheck.reason,
          tokensEstimated: { input: 0, output: 0, saved: 0 },
          elapsedMs: Date.now() - startedAt,
          heartbeatsReceived: 0,
        };
      }
    }

    // 2. Zero-Token Deterministic Pre-Processor
    const detResult = await runDeterministicPreProcessor(request.prompt, {
      cacheScope: `${actor.tier}:${request.modelId ?? 'auto'}`,
      cacheTtlMs: request.cacheTtlMs,
      bypassCache: request.bypassCache,
      enableGreetingOffload: request.enableGreetingOffload,
      redactPii: request.redactPii,
      urlPolicy: request.urlPolicy,
      blockedKeywords: request.blockedKeywords,
      hasAttachments: attachments.length > 0,
      historyTurns: Math.floor((request.messages?.length ?? 0) / 2),
      cacheAdapter: this.cache,
      telemetryStore: this.telemetry,
    });

    if (detResult.blocked) {
      return {
        ok: false,
        text: '',
        modelId: 'deterministic-guard',
        provider: 'deterministic',
        handledDeterministically: true,
        deterministicResult: detResult,
        fallbackUsed: false,
        blockedReason: detResult.blockReason,
        tokensEstimated: {
          input: detResult.preRoute.estimatedInputTokens,
          output: 0,
          saved: detResult.tokensSaved,
        },
        elapsedMs: Date.now() - startedAt,
        heartbeatsReceived: 0,
      };
    }

    if (detResult.handled && detResult.directResponse !== undefined) {
      request.onDelta?.({ text: detResult.directResponse });
      return {
        ok: true,
        text: detResult.directResponse,
        modelId: `deterministic:${detResult.handlerKind ?? 'direct'}`,
        provider: 'deterministic',
        handledDeterministically: true,
        deterministicResult: detResult,
        fallbackUsed: false,
        tokensEstimated: {
          input: 0,
          output: 0,
          saved: detResult.tokensSaved,
        },
        elapsedMs: Date.now() - startedAt,
        heartbeatsReceived: 0,
      };
    }

    // 3. Deterministic-First Model Resolution & Tier Access Check
    const route = selectModelDeterministically(
      {
        preRoute: detResult.preRoute,
        actor,
        hasVisionAttachment,
        requestedModelId: request.autoRoute ? 'auto' : request.modelId,
      },
      this.registry,
      this.policyEngine
    );

    const modelAccess = this.policyEngine.checkModelAccess(
      actor,
      route.model.id
    );
    if (!modelAccess.allowed) {
      return {
        ok: false,
        text: '',
        modelId: route.model.id,
        provider: route.model.provider,
        handledDeterministically: true,
        deterministicResult: detResult,
        fallbackUsed: false,
        limitViolation: modelAccess,
        blockedReason: modelAccess.reason,
        tokensEstimated: { input: 0, output: 0, saved: 0 },
        elapsedMs: Date.now() - startedAt,
        heartbeatsReceived: 0,
      };
    }

    // 4. Prune conversation history to tier context turn & token limits
    const tierPolicy = this.policyEngine.getPolicy(actor.tier);
    const rawHistory: ConversationMessage[] = [
      ...(request.systemPrompt || route.model.defaults.systemPromptOverride
        ? [
            {
              role: 'system' as const,
              content:
                request.systemPrompt ??
                route.model.defaults.systemPromptOverride ??
                '',
            },
          ]
        : []),
      ...(request.messages ?? []),
      { role: 'user' as const, content: detResult.sanitizedPrompt },
    ];
    const pruned = pruneConversationHistory(rawHistory, {
      maxTokenBudget: Math.min(route.model.defaults.max_tokens * 2, 32_000),
      maxTurns: tierPolicy.maxContextTurns,
    });
    if (pruned.savedTokens > 0) {
      this.telemetry.recordDeterministicOffloadSaving(pruned.savedTokens);
    }

    // 5. Tier Quota Enforcement (RPM/RPH/RPD + message & token caps)
    const quotaCheck = this.policyEngine.checkMessageQuota(
      actor,
      pruned.estimatedTokens
    );
    if (!quotaCheck.allowed) {
      return {
        ok: false,
        text: '',
        modelId: route.model.id,
        provider: route.model.provider,
        handledDeterministically: true,
        deterministicResult: detResult,
        fallbackUsed: false,
        limitViolation: quotaCheck,
        blockedReason: quotaCheck.reason,
        tokensEstimated: { input: pruned.estimatedTokens, output: 0, saved: 0 },
        elapsedMs: Date.now() - startedAt,
        heartbeatsReceived: 0,
      };
    }

    request.onRouteResolved?.({
      modelId: route.model.id,
      provider: route.model.provider,
      reason: route.reason,
    });

    // 6. Execute zero-timeout streaming request with patient retry and terminal-only Gemini 3.5 fallback
    let activeModel = route.model;
    let fallbackUsed = false;
    let fallbackFromModel: string | undefined;

    const invokeModel = async (targetModel: RegisteredModel) => {
      let accText = '';
      let accReasoning = '';
      let heartbeats = 0;

      const headers: Record<string, string> = {};
      if (inMemoryProxySettings.authBearerToken) {
        headers.Authorization = `Bearer ${inMemoryProxySettings.authBearerToken}`;
      }
      if (
        targetModel.provider === 'orcarouter' &&
        inMemoryProxySettings.byokOrcaRouterKey
      ) {
        headers['X-OrcaRouter-Key'] = inMemoryProxySettings.byokOrcaRouterKey;
      }

      const proxyUrl = getClientProxyEndpoint();
      const transportFetch = createVercelFallbackFetch('/api/llm/chat', {
        fetchImpl: this.fetchImpl,
        routingMode: inMemoryProxySettings.routingMode,
        modelId: targetModel.id,
        isPipeline: request.isPipeline ?? inMemoryProxySettings.isPipeline ?? false,
        maxTokens: request.max_tokens,
        historyCount: pruned.messages.length,
        attachmentCount: attachments.length,
        promptChars:
          request.prompt.length + (request.systemPrompt?.length ?? 0),
      });

      const result = await withPatientRetry(
        () =>
          zeroTimeoutStreamFetch({
            url: proxyUrl,
            method: 'POST',
            headers,
            signal: request.signal,
            timeout: null,
            fetchImpl: transportFetch,
            body: {
              model: targetModel.id,
              provider: targetModel.provider,
              messages: pruned.messages,
              stream: request.stream ?? true,
              temperature:
                request.temperature ?? targetModel.defaults.temperature,
              top_p: request.top_p ?? targetModel.defaults.top_p,
              max_tokens: request.max_tokens ?? targetModel.defaults.max_tokens,
              presence_penalty: targetModel.defaults.presence_penalty,
              frequency_penalty: targetModel.defaults.frequency_penalty,
              attachments: attachments.map((a) => ({
                mimeType: a.mimeType,
                name: a.name,
                dataBase64: a.dataBase64,
                url: a.url,
              })),
            },
            onHeartbeat: (hb) => {
              heartbeats += 1;
              request.onHeartbeat?.(hb);
            },
            onEvent: (evt) => {
              if (evt.event === 'heartbeat') return;
              if (evt.data === '[DONE]') return;
              try {
                const parsed = JSON.parse(evt.data) as {
                  type?: string;
                  text?: string;
                  reasoning?: string;
                  delta?: { content?: string; reasoning_content?: string };
                  choices?: Array<{
                    delta?: { content?: string; reasoning_content?: string };
                  }>;
                  fallback?: { fromModel: string; toModel: string; reason: string };
                  error?: string;
                };
                if (parsed.fallback) {
                  fallbackUsed = true;
                  fallbackFromModel = parsed.fallback.fromModel;
                  request.onFallback?.(parsed.fallback);
                  return;
                }
                if (parsed.error) {
                  throw new Error(parsed.error);
                }
                const deltaText =
                  parsed.text ??
                  parsed.delta?.content ??
                  parsed.choices?.[0]?.delta?.content ??
                  '';
                const deltaReasoning =
                  parsed.reasoning ??
                  parsed.delta?.reasoning_content ??
                  parsed.choices?.[0]?.delta?.reasoning_content ??
                  '';
                if (deltaText || deltaReasoning) {
                  accText += deltaText;
                  accReasoning += deltaReasoning;
                  request.onDelta?.({
                    ...(deltaText ? { text: deltaText } : {}),
                    ...(deltaReasoning ? { reasoning: deltaReasoning } : {}),
                  });
                }
              } catch (parseErr) {
                if (parseErr instanceof Error && evt.event === 'error') {
                  throw parseErr;
                }
              }
            },
            onJson: (json) => {
              if (!json || typeof json !== 'object') return;
              const obj = json as {
                text?: string;
                reasoning?: string;
                choices?: Array<{
                  message?: { content?: string; reasoning_content?: string };
                }>;
              };
              const fullText =
                obj.text ?? obj.choices?.[0]?.message?.content ?? '';
              const fullReason =
                obj.reasoning ?? obj.choices?.[0]?.message?.reasoning_content ?? '';
              if (fullText) {
                accText = fullText;
                request.onDelta?.({ text: fullText });
              }
              if (fullReason) {
                accReasoning = fullReason;
                request.onDelta?.({ reasoning: fullReason });
              }
            },
          }),
        {
          maxAttempts: 3,
          baseDelayMs: 1_200,
          maxDelayMs: 15_000,
          signal: request.signal,
        }
      );

      return {
        text: accText,
        reasoning: accReasoning || undefined,
        heartbeats: Math.max(heartbeats, result.heartbeatsReceived),
      };
    };

    let output: { text: string; reasoning?: string; heartbeats: number };
    try {
      output = await invokeModel(activeModel);
    } catch (primaryErr) {
      if (
        !isTerminalProviderError(primaryErr) ||
        activeModel.id === GEMINI_FALLBACK_MODEL_ID
      ) {
        throw primaryErr;
      }

      const geminiModel = this.registry.getById(GEMINI_FALLBACK_MODEL_ID);
      if (!geminiModel) {
        throw primaryErr;
      }

      fallbackUsed = true;
      fallbackFromModel = activeModel.id;
      const reason =
        primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
      request.onFallback?.({
        fromModel: activeModel.id,
        toModel: geminiModel.id,
        reason,
      });
      activeModel = geminiModel;
      output = await invokeModel(geminiModel);
    }

    const outputTokens = estimateTokenCount(output.text);
    this.policyEngine.recordUsage(actor.subjectId, {
      messages: 1,
      inputTokens: pruned.estimatedTokens,
      outputTokens,
    });

    if (
      !request.bypassCache &&
      attachments.length === 0 &&
      output.text.trim().length > 0
    ) {
      cacheDeterministicResponse({
        prompt: detResult.sanitizedPrompt,
        response: output.text,
        modelId: activeModel.id,
        scope: `${actor.tier}:${request.modelId ?? 'auto'}`,
        ttlMs: request.cacheTtlMs,
        cacheAdapter: this.cache,
      });
    }

    return {
      ok: true,
      text: output.text,
      reasoning: output.reasoning,
      modelId: activeModel.id,
      provider: activeModel.provider,
      handledDeterministically: false,
      deterministicResult: detResult,
      fallbackUsed,
      fallbackFromModel,
      tokensEstimated: {
        input: pruned.estimatedTokens,
        output: outputTokens,
        saved: pruned.savedTokens,
      },
      elapsedMs: Date.now() - startedAt,
      heartbeatsReceived: output.heartbeats,
    };
  }
}

export const llmClient = new UnifiedLlmClient();
