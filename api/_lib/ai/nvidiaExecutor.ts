import type {
  AiThinkingLevelSetting,
  GeminiContentMessage,
} from '../aiPromptOptimizer';
import { type NvidiaModelId } from '../modelConfig';
import { setBoundedMap } from '../boundedMap';
import {
  type NvidiaApiKeySlot,
  type NvidiaApiKeySlotLabel,
  NVIDIA_MODEL_USAGE_MAX_ENTRIES,
  NVIDIA_MODEL_USAGE_TTL_MS,
  estimateNvidiaTokens,
  markNvidiaKeyRateLimited,
  nvidiaModelUsage,
  orderNvidiaKeyPoolByHealth,
  resolveNvidiaApiKeyPool,
} from './nvidiaKeyPool';
import {
  buildNvidiaChatRequestPayload,
  getNvidiaEndpointForModel,
  isNvidiaDecisionModel,
  isNvidiaStructuredDataModel,
  parseNvidiaSseLine,
  sanitizeNvidiaErrorReason,
} from './nvidiaChatPayloads';
import {
  buildNvidiaDecisionRequestPayload,
  buildNvidiaStructuredDataPayload,
  formatNvidiaDecisionMarkdown,
  formatNvidiaStructuredDataMarkdown,
} from './nvidiaStructuredAdapters';

export interface NvidiaNimExecutionResult {
  text: string;
  reasoningContent?: string;
  latencyMs: number;
  modelUsed: NvidiaModelId;
  attemptedModels: string[];
  keyProviderUsed?: NvidiaApiKeySlotLabel;
  failoverTriggered?: boolean;
  finishReason?: string;
}

async function executeNvidiaNimRequestSingleKey(params: {
  apiKey: string;
  keyLabel: NvidiaApiKeySlotLabel;
  model: NvidiaModelId;
  rawPrompt: string;
  systemInstruction: string;
  contents: GeminiContentMessage[];
  stream: boolean;
  thinkingLevel?: AiThinkingLevelSetting;
  targetLanguage?: 'fa' | 'en';
  contextTextForDecision?: string;
  /** Compatibility only; no wall-clock deadline is applied once streaming starts. */
  timeoutMs?: number;
  /** Optional first-token timeout (ms) before failing over to another provider. */
  firstTokenTimeoutMs?: number;
  maxPoolSlotsOnTimeout?: number;
  maxTokensOverride?: number;
  temperatureOverride?: number;
  enableThinking?: boolean;
  abortSignal?: AbortSignal;
  onDelta?: (chunkText: string) => void;
}): Promise<NvidiaNimExecutionResult & { emittedAnyDelta: boolean }> {
  if (params.abortSignal?.aborted) {
    throw new Error('ABORTED_BY_USER: Request aborted by user');
  }
  const startedAt = Date.now();
  const endpoint = getNvidiaEndpointForModel(params.model);
  const controller = new AbortController();
  let abortedByExternalSignal = false;
  let timedOutBeforeFirstToken = false;
  let receivedFirstOutput = false;
  let ttftTimer: ReturnType<typeof setTimeout> | null = null;
  const clearTtftTimer = () => {
    receivedFirstOutput = true;
    if (ttftTimer) {
      clearTimeout(ttftTimer);
      ttftTimer = null;
    }
  };
  if (params.firstTokenTimeoutMs && params.firstTokenTimeoutMs > 0) {
    ttftTimer = setTimeout(() => {
      if (!receivedFirstOutput && !abortedByExternalSignal) {
        timedOutBeforeFirstToken = true;
        controller.abort();
      }
    }, params.firstTokenTimeoutMs);
    if (typeof ttftTimer.unref === 'function') {
      ttftTimer.unref();
    }
  }
  const onExternalAbort = () => {
    abortedByExternalSignal = true;
    clearTtftTimer();
    controller.abort();
  };
  if (params.abortSignal) {
    params.abortSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const useDecisionApi = isNvidiaDecisionModel(params.model);
  const useStructuredApi = isNvidiaStructuredDataModel(params.model);
  let emittedAnyDelta = false;

  let payload: Record<string, unknown>;
  if (isNvidiaDecisionModel(params.model)) {
    payload = buildNvidiaDecisionRequestPayload({
      model: params.model,
      rawPrompt: params.rawPrompt,
      contextText: params.contextTextForDecision,
    });
  } else if (isNvidiaStructuredDataModel(params.model)) {
    const structuredPayload = buildNvidiaStructuredDataPayload({
      model: params.model,
      rawPrompt: params.rawPrompt,
    });
    if (!structuredPayload) {
      const guide =
        params.targetLanguage === 'en'
          ? `**${params.model}** requires structured tabular/relational data (context rows + predict row + schema). Paste your JSON payload with \`task\`, \`schema\`, \`context\`, and \`predict\`, or provide a clear table of examples and the target row to predict.`
          : `مدل **${params.model}** برای پیش‌بینی روی داده‌های ساختاریافته (جدولی/رابطه‌ای) است. لطفاً JSON شامل کلیدهای \`task\`، \`schema\`، \`context\` و \`predict\` را ارسال کنید یا جدول داده‌های نمونه و ردیف هدف برای پیش‌بینی را مشخص بنویسید.`;
      if (params.stream && params.onDelta) {
        emittedAnyDelta = true;
        params.onDelta(guide);
      }
      return {
        text: guide,
        latencyMs: Math.max(1, Date.now() - startedAt),
        modelUsed: params.model,
        attemptedModels: [params.model],
        keyProviderUsed: params.keyLabel,
        finishReason: 'stop',
        emittedAnyDelta,
      };
    }
    payload = structuredPayload;
  } else {
    payload = buildNvidiaChatRequestPayload({
      model: params.model,
      systemInstruction: params.systemInstruction,
      contents: params.contents,
      stream: params.stream,
      thinkingLevel: params.thinkingLevel,
      enableThinking: params.enableThinking ?? true,
      maxTokensOverride: params.maxTokensOverride,
      temperatureOverride: params.temperatureOverride,
    });
  }

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.apiKey.trim()}`,
        'Content-Type': 'application/json',
        Accept:
          !useDecisionApi && !useStructuredApi && params.stream
            ? 'text/event-stream'
            : 'application/json',
        'User-Agent': 'aistudio-build',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!response.ok) {
      clearTtftTimer();
      const errBody = await response.text().catch(() => '');
      const cleanReason = sanitizeNvidiaErrorReason(
        errBody || response.statusText || 'NVIDIA NIM request failed'
      );
      throw new Error(
        `HTTP_${response.status} (${params.model}): ${cleanReason}`
      );
    }

    if (isNvidiaDecisionModel(params.model) || isNvidiaStructuredDataModel(params.model)) {
      const json = (await response.json()) as unknown;
      clearTtftTimer();
      const formatted = isNvidiaStructuredDataModel(params.model)
        ? formatNvidiaStructuredDataMarkdown(
            params.model,
            json,
            params.targetLanguage ?? 'fa'
          )
        : formatNvidiaDecisionMarkdown(
            params.model,
            json,
            params.targetLanguage ?? 'fa'
          );
      if (params.stream && params.onDelta) {
        emittedAnyDelta = true;
        params.onDelta(formatted);
      }
      return {
        text: formatted,
        latencyMs: Math.max(1, Date.now() - startedAt),
        modelUsed: params.model,
        attemptedModels: [params.model],
        finishReason: 'stop',
        emittedAnyDelta,
      };
    }

    if (params.stream && response.body) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let fullText = '';
      let reasoningText = '';
      let finishReason: string | undefined;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const parsed = parseNvidiaSseLine(line);
          if (!parsed) continue;
          if (parsed.finishReason) {
            finishReason = parsed.finishReason;
          }
          if (parsed.reasoningDelta) {
            if (params.enableThinking !== false) {
              clearTtftTimer();
            }
            reasoningText += parsed.reasoningDelta;
          }
          if (parsed.deltaText) {
            clearTtftTimer();
            fullText += parsed.deltaText;
            emittedAnyDelta = true;
            params.onDelta?.(parsed.deltaText);
          }
          if (parsed.done) break;
        }
      }

      if (buffer.trim()) {
        const tail = parseNvidiaSseLine(buffer);
        if (tail) {
          if (tail.finishReason) finishReason = tail.finishReason;
          if (tail.reasoningDelta) {
            if (params.enableThinking !== false) {
              clearTtftTimer();
            }
            reasoningText += tail.reasoningDelta;
          }
          if (tail.deltaText) {
            clearTtftTimer();
            fullText += tail.deltaText;
            emittedAnyDelta = true;
            params.onDelta?.(tail.deltaText);
          }
        }
      }

      const trimmedText = fullText.trim();
      const trimmedReasoning = reasoningText.trim();
      if (!trimmedText && trimmedReasoning) {
        emittedAnyDelta = true;
        params.onDelta?.(trimmedReasoning);
        return {
          text: trimmedReasoning,
          reasoningContent: trimmedReasoning,
          latencyMs: Math.max(1, Date.now() - startedAt),
          modelUsed: params.model,
          attemptedModels: [params.model],
          keyProviderUsed: params.keyLabel,
          finishReason,
          emittedAnyDelta,
        };
      }

      if (!trimmedText) {
        throw new Error(
          `HTTP_502 (${params.model}): Empty streaming response from NVIDIA NIM`
        );
      }

      return {
        text: trimmedText,
        ...(trimmedReasoning ? { reasoningContent: trimmedReasoning } : {}),
        latencyMs: Math.max(1, Date.now() - startedAt),
        modelUsed: params.model,
        attemptedModels: [params.model],
        keyProviderUsed: params.keyLabel,
        finishReason,
        emittedAnyDelta,
      };
    }

    const json = (await response.json()) as {
      choices?: Array<{
        finish_reason?: string | null;
        message?: {
          content?: string | null;
          reasoning_content?: string | null;
        };
      }>;
    };
    const choice = json.choices?.[0];
    const messageText = (choice?.message?.content ?? '').trim();
    const reasoningText = (choice?.message?.reasoning_content ?? '').trim();
    const finalText = messageText || reasoningText;
    if (!finalText) {
      throw new Error(
        `HTTP_502 (${params.model}): Empty response from NVIDIA NIM`
      );
    }
    if (params.stream && params.onDelta) {
      emittedAnyDelta = true;
      params.onDelta(finalText);
    }
    return {
      text: finalText,
      ...(reasoningText ? { reasoningContent: reasoningText } : {}),
      latencyMs: Math.max(1, Date.now() - startedAt),
      modelUsed: params.model,
      attemptedModels: [params.model],
      keyProviderUsed: params.keyLabel,
      ...(choice?.finish_reason ? { finishReason: choice.finish_reason } : {}),
      emittedAnyDelta,
    };
  } catch (err: unknown) {
    if (abortedByExternalSignal || params.abortSignal?.aborted) {
      const abortErr = new Error(
        `ABORTED_BY_USER (${params.model}): Request aborted by user`
      ) as Error & { emittedAnyDelta?: boolean };
      abortErr.emittedAnyDelta = emittedAnyDelta;
      throw abortErr;
    }
    if (timedOutBeforeFirstToken && !emittedAnyDelta) {
      const timeoutErr = Object.assign(
        new Error(
          `HTTP_504 (${params.model}): NVIDIA NIM first-token timeout after ${params.firstTokenTimeoutMs}ms`
        ),
        { status: 504, emittedAnyDelta: false, isFirstTokenTimeout: true }
      );
      throw timeoutErr;
    }
    if (err instanceof Error && err.name === 'AbortError') {
      const connectionErr = new Error(
        `CONNECTION_CLOSED (${params.model}): NVIDIA NIM connection closed`
      ) as Error & { emittedAnyDelta?: boolean };
      connectionErr.emittedAnyDelta = emittedAnyDelta;
      throw connectionErr;
    }
    if (err instanceof Error) {
      (err as Error & { emittedAnyDelta?: boolean }).emittedAnyDelta =
        emittedAnyDelta;
    }
    throw err;
  } finally {
    clearTtftTimer();
    if (params.abortSignal) {
      params.abortSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function executeNvidiaNimRequest(params: {
  apiKey: string;
  fallbackKeyPool?: NvidiaApiKeySlot[];
  model: NvidiaModelId;
  rawPrompt: string;
  systemInstruction: string;
  contents: GeminiContentMessage[];
  stream: boolean;
  thinkingLevel?: AiThinkingLevelSetting;
  targetLanguage?: 'fa' | 'en';
  contextTextForDecision?: string;
  timeoutMs?: number;
  firstTokenTimeoutMs?: number;
  maxPoolSlotsOnTimeout?: number;
  maxTokensOverride?: number;
  temperatureOverride?: number;
  enableThinking?: boolean;
  abortSignal?: AbortSignal;
  onDelta?: (chunkText: string) => void;
}): Promise<NvidiaNimExecutionResult> {
  if (params.abortSignal?.aborted) {
    throw new Error('ABORTED_BY_USER: Request aborted by user');
  }
  const basePool =
    params.fallbackKeyPool && params.fallbackKeyPool.length > 0
      ? params.fallbackKeyPool
      : resolveNvidiaApiKeyPool(process.env, params.apiKey);

  const startedAt = Date.now();
  const orderedPool = orderNvidiaKeyPoolByHealth(basePool, Date.now(), params.model);
  if (orderedPool.length === 0) {
    throw new Error('NVIDIA_KEY_MISSING: No NVIDIA or Chatbothelper API key configured.');
  }

  let lastErr: unknown = null;
  let failoverTriggered = false;
  let lastSlotLabel: NvidiaApiKeySlotLabel = orderedPool[0].label;

  for (let i = 0; i < orderedPool.length; i++) {
    if (params.abortSignal?.aborted) {
      throw new Error('ABORTED_BY_USER: Request aborted by user');
    }
    const slot = orderedPool[i];
    lastSlotLabel = slot.label;
    const isFailoverAttempt = i > 0 || (slot.label === 'chatbothelper' && basePool.length > 1);

    let keyAttempt = 0;
    while (true) {
      try {
        const res = await executeNvidiaNimRequestSingleKey({
          ...params,
          apiKey: slot.key,
          keyLabel: slot.label,
        });
        const attempted = [...res.attemptedModels];
        if (slot.label === 'chatbothelper') attempted.push('chatbothelper-api');
        const apiKeySlot = `nvidia:${slot.label}` as const;
        const usageKey = `${params.model}:${apiKeySlot}`;
        const usage = nvidiaModelUsage.get(usageKey) ?? {
          internalModelId: params.model,
          provider: 'nvidia' as const,
          apiKeySlot,
          requests: 0,
          inputTokensEstimated: 0,
          outputTokensEstimated: 0,
          updatedAt: 0,
        };
        usage.requests += 1;
        usage.inputTokensEstimated += estimateNvidiaTokens(params.rawPrompt);
        usage.outputTokensEstimated += estimateNvidiaTokens(res.text);
        usage.updatedAt = Date.now();
        setBoundedMap(nvidiaModelUsage, usageKey, usage, {
          maxEntries: NVIDIA_MODEL_USAGE_MAX_ENTRIES,
          isExpired: (entry) => entry.updatedAt < usage.updatedAt - NVIDIA_MODEL_USAGE_TTL_MS,
        });
        return {
          text: res.text,
          ...(res.reasoningContent ? { reasoningContent: res.reasoningContent } : {}),
          latencyMs: res.latencyMs,
          modelUsed: res.modelUsed,
          attemptedModels: attempted,
          keyProviderUsed: slot.label,
          failoverTriggered: failoverTriggered || isFailoverAttempt,
          ...(res.finishReason ? { finishReason: res.finishReason } : {}),
        };
      } catch (err: unknown) {
        lastErr = err;
        if (params.abortSignal?.aborted || /ABORTED_BY_USER/i.test(String(err))) throw err;
        if (
          (err as { isFirstTokenTimeout?: boolean } | null)?.isFirstTokenTimeout &&
          params.maxPoolSlotsOnTimeout === 1
        ) {
          throw err;
        }
        const emitted = Boolean((err as { emittedAnyDelta?: boolean } | null)?.emittedAnyDelta);
        const status = (err as { status?: number } | null)?.status ??
          Number(String(err).match(/\bHTTP[_ ](\d{3})\b/i)?.[1] ?? 0);
        const message = err instanceof Error ? err.message : String(err ?? '');
        const quotaExhausted = /quota|resource_exhausted|credit exhausted/i.test(message);
        const rateLimited = status === 429;
        const hardServerFailure = status >= 500 && status <= 599;
        const hardTerminal = rateLimited || hardServerFailure || quotaExhausted;
        if (rateLimited || quotaExhausted) {
          markNvidiaKeyRateLimited(slot.label, Date.now(), params.model);
        }
        // Patient retry for 429s; no retry or failover is triggered by lack of tokens.
        if (rateLimited && !emitted && keyAttempt < 2) {
          keyAttempt += 1;
          await new Promise((resolve) => setTimeout(resolve, 300 * keyAttempt));
          if (params.abortSignal?.aborted) throw new Error('ABORTED_BY_USER: Request aborted by user');
          continue;
        }
        const hasNextSlot = i + 1 < orderedPool.length;
        if (hasNextSlot && !emitted && hardTerminal) {
          failoverTriggered = true;
          break;
        }
        throw err;
      }
    }
  }

  const errorMessage = lastErr instanceof Error ? lastErr.message : String(lastErr ?? 'NVIDIA NIM execution failed');
  const status = Number(errorMessage.match(/\\bHTTP[_ ](\\d{3})\\b/i)?.[1] ?? 0);
  console.error('[nvidia-nim] provider failure', JSON.stringify({
    internalModelId: params.model,
    provider: 'nvidia',
    apiKeySlot: `nvidia:${lastSlotLabel}`,
    endpoint: getNvidiaEndpointForModel(params.model),
    stage: 'provider-request',
    failingLayer: 'upstream',
    httpStatus: status || null,
    elapsedSeconds: Math.max(0, (Date.now() - startedAt) / 1000),
    upstreamError: sanitizeNvidiaErrorReason(errorMessage),
    fallbackUsed: failoverTriggered,
  }));
  throw lastErr ?? new Error('NVIDIA NIM execution failed');
}
