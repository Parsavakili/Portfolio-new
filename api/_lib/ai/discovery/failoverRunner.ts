import {
  canAttemptProviderSlot,
  isProviderCircuitBreakerFailure,
  recordProviderSlotFailure,
  recordProviderSlotSuccess,
  type ProviderBreakerSlotId,
} from '../../traffic/providerBreaker';
import { recordTrafficFailoverSwitch } from '../../traffic/rateLimiter';
import { getCategoryFailoverChain, getEmergencyLlamaFailoverChain } from './cache';
import {
  mdSanitizeCloudflareError,
  resolveCloudflareCredentials,
} from './providers/cloudflare';
import type { DiscoveredModel, DiscoveryProviderId, ModelCategory } from './types';

export interface OpenAiCompatChatMessage {
  role: string;
  content: string;
}

export interface DiscoveryProviderEndpoint {
  url: string;
  apiKey: string;
  extraHeaders?: Record<string, string>;
  breakerSlot?: ProviderBreakerSlotId | null;
}

export function resolveDiscoveryProviderEndpoint(
  provider: DiscoveryProviderId,
  env: Record<string, string | undefined> = process.env
): DiscoveryProviderEndpoint | null {
  if (provider === 'openrouter') {
    const apiKey = (env.OPENROUTER_API_KEY || env.ORCAROUTER_API_KEY || '').trim();
    if (!apiKey) return null;
    return {
      url: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey,
      extraHeaders: {
        'HTTP-Referer': 'https://parsavakili.ir',
        'X-Title': 'Parsa Vakili AI Platform',
      },
      breakerSlot: 'orcarouter',
    };
  }
  if (provider === 'cloudflare') {
    const creds = resolveCloudflareCredentials(env);
    if (!creds) return null;
    return {
      url: `${creds.baseUrl}/chat/completions`,
      apiKey: creds.token,
      breakerSlot: 'cloudflare',
    };
  }
  if (provider === 'mistral') {
    const apiKey = (env.MISTRAL_API_KEY || '').trim();
    if (!apiKey) return null;
    return { url: 'https://api.mistral.ai/v1/chat/completions', apiKey, breakerSlot: null };
  }
  if (provider === 'github') {
    const apiKey = (env.GITHUB_MODELS_TOKEN || env.GITHUB_TOKEN || '').trim();
    if (!apiKey) return null;
    return {
      url: 'https://models.inference.ai.azure.com/chat/completions',
      apiKey,
      breakerSlot: null,
    };
  }
  if (provider === 'cerebras') {
    const apiKey = (env.CEREBRAS_API_KEY || '').trim();
    if (!apiKey) return null;
    return { url: 'https://api.cerebras.ai/v1/chat/completions', apiKey, breakerSlot: null };
  }
  if (provider === 'sambanova') {
    const apiKey = (env.SAMBANOVA_API_KEY || '').trim();
    if (!apiKey) return null;
    return { url: 'https://api.sambanova.ai/v1/chat/completions', apiKey, breakerSlot: null };
  }
  return null;
}

export async function runOpenAiCompatDiscoveryChat(params: {
  provider: DiscoveryProviderId;
  model: string;
  messages: OpenAiCompatChatMessage[];
  stream: boolean;
  temperature?: number;
  maxTokens?: number;
  firstTokenTimeoutMs?: number;
  signal?: AbortSignal;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  onDelta?: (delta: { text?: string; reasoning?: string }) => void;
}): Promise<{ text: string; reasoning: string; latencyMs: number }> {
  const endpoint = resolveDiscoveryProviderEndpoint(params.provider, params.env);
  if (!endpoint) {
    throw Object.assign(new Error(`Provider ${params.provider} is not configured.`), { status: 503 });
  }
  if (endpoint.breakerSlot && !canAttemptProviderSlot(endpoint.breakerSlot)) {
    throw Object.assign(new Error(`HTTP_503 ${params.provider} circuit breaker open.`), { status: 503 });
  }

  const fetchFn = params.fetchImpl ?? globalThis.fetch;
  const startedAt = Date.now();
  const controller = new AbortController();
  let externalAborted = false;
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
  const onExternalAbort = () => {
    externalAborted = true;
    clearTtftTimer();
    controller.abort();
  };
  if (params.signal) {
    if (params.signal.aborted) {
      throw params.signal.reason ?? new Error('ABORTED_BY_USER: Request aborted by user');
    }
    params.signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  if (params.firstTokenTimeoutMs && params.firstTokenTimeoutMs > 0) {
    ttftTimer = setTimeout(() => {
      if (!receivedFirstOutput && !externalAborted) {
        timedOutBeforeFirstToken = true;
        controller.abort();
      }
    }, params.firstTokenTimeoutMs);
    if (typeof ttftTimer.unref === 'function') {
      ttftTimer.unref();
    }
  }

  try {
    const res = await fetchFn(endpoint.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${endpoint.apiKey}`,
        'Content-Type': 'application/json',
        Accept: params.stream ? 'text/event-stream' : 'application/json',
        ...(endpoint.extraHeaders ?? {}),
      },
      body: JSON.stringify({
        model: params.model,
        messages: params.messages,
        stream: params.stream,
        temperature: params.temperature ?? 0.7,
        max_tokens: params.maxTokens ?? 4096,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      clearTtftTimer();
      const rawErr = (await res.text().catch(() => '')).slice(0, 300);
      const errText =
        params.provider === 'cloudflare'
          ? mdSanitizeCloudflareError(rawErr, resolveCloudflareCredentials(params.env))
          : mdSanitizeCloudflareError(rawErr);
      throw Object.assign(new Error(`HTTP_${res.status} ${errText || res.statusText}`), {
        status: res.status,
      });
    }

    let text = '';
    let reasoning = '';

    if (!params.stream || !res.body) {
      clearTtftTimer();
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string; reasoning_content?: string } }>;
      };
      text = data.choices?.[0]?.message?.content ?? '';
      reasoning = data.choices?.[0]?.message?.reasoning_content ?? '';
      if (text) params.onDelta?.({ text });
      if (endpoint.breakerSlot) recordProviderSlotSuccess(endpoint.breakerSlot);
      return { text, reasoning, latencyMs: Date.now() - startedAt };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload) as {
              choices?: Array<{ delta?: { content?: string; reasoning_content?: string } }>;
            };
            const delta = parsed.choices?.[0]?.delta;
            if (delta?.reasoning_content) {
              clearTtftTimer();
              reasoning += delta.reasoning_content;
              params.onDelta?.({ reasoning: delta.reasoning_content });
            }
            if (delta?.content) {
              clearTtftTimer();
              text += delta.content;
              params.onDelta?.({ text: delta.content });
            }
          } catch {
            // ignore partial SSE frames
          }
        }
      }
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // ignore
      }
    }

    if (endpoint.breakerSlot) recordProviderSlotSuccess(endpoint.breakerSlot);
    return { text, reasoning, latencyMs: Date.now() - startedAt };
  } catch (err) {
    const effectiveErr =
      timedOutBeforeFirstToken && !externalAborted
        ? Object.assign(
            new Error(
              `HTTP_504 ${params.provider} (${params.model}) first-token timeout after ${params.firstTokenTimeoutMs}ms`
            ),
            { status: 504, isFirstTokenTimeout: true }
          )
        : err;
    if (endpoint.breakerSlot && isProviderCircuitBreakerFailure(effectiveErr)) {
      recordProviderSlotFailure(endpoint.breakerSlot, effectiveErr);
    }
    throw effectiveErr;
  } finally {
    clearTtftTimer();
    if (params.signal) {
      params.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function tryDiscoveryOpenAiCompatFailover(params: {
  category: ModelCategory;
  excludeIds: readonly string[];
  messages: OpenAiCompatChatMessage[];
  stream: boolean;
  signal?: AbortSignal;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  onDelta?: (delta: { text?: string; reasoning?: string }) => void;
  onSwitch?: (candidate: DiscoveredModel) => void;
}): Promise<{
  model: DiscoveredModel;
  text: string;
  reasoning: string;
  latencyMs: number;
  attempted: string[];
  resolvedProvider: DiscoveryProviderId;
  resolvedModel: string;
  failoverUsed: boolean;
  emergencyFallbackUsed: boolean;
} | null> {
  const attempted: string[] = [];

  const tryCandidates = async (
    candidates: readonly DiscoveredModel[],
    isEmergencyPhase: boolean
  ) => {
    for (const cand of candidates) {
      if (params.signal?.aborted) return 'aborted' as const;
      if (!resolveDiscoveryProviderEndpoint(cand.provider, params.env)) continue;
      let emitted = false;
      attempted.push(cand.id);
      recordTrafficFailoverSwitch();
      params.onSwitch?.(cand);
      try {
        const out = await runOpenAiCompatDiscoveryChat({
          provider: cand.provider,
          model: cand.id,
          messages: params.messages,
          stream: params.stream,
          firstTokenTimeoutMs: 8_000,
          signal: params.signal,
          env: params.env,
          fetchImpl: params.fetchImpl,
          onDelta: (d) => {
            if (d.text || d.reasoning) emitted = true;
            params.onDelta?.(d);
          },
        });
        if (out.text.trim()) {
          return {
            model: cand,
            ...out,
            attempted,
            resolvedProvider: cand.provider,
            resolvedModel: cand.id,
            failoverUsed: true,
            emergencyFallbackUsed: isEmergencyPhase,
          };
        }
      } catch {
        if (emitted) return 'aborted' as const;
      }
    }
    return null;
  };

  // Phase 1: Healthy non-Llama candidates strictly first
  const primaryCandidates = getCategoryFailoverChain(params.category, {
    excludeIds: params.excludeIds,
    maxItems: 5,
  }).filter((m) => m.provider !== 'gemini' && m.provider !== 'nvidia' && !m.isEmergencyFallback);

  const primaryResult = await tryCandidates(primaryCandidates, false);
  if (primaryResult === 'aborted') return null;
  if (primaryResult) return primaryResult;

  // Phase 2: Large-Llama emergency candidates ONLY as absolute last resort when Phase 1 completely exhausts
  const emergencyCandidates = getEmergencyLlamaFailoverChain({
    excludeIds: [...params.excludeIds, ...attempted],
    maxItems: 5,
  }).filter((m) => m.provider !== 'gemini' && m.provider !== 'nvidia');

  const emergencyResult = await tryCandidates(emergencyCandidates, true);
  if (emergencyResult === 'aborted') return null;
  return emergencyResult;
}
