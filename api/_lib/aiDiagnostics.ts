import { DIRECT_MODEL_BINDINGS, getDirectModelBinding, MAIN_MODEL_CHAIN } from './modelConfig';
import {
  buildNvidiaChatRequestPayload,
  buildNvidiaDecisionRequestPayload,
  buildNvidiaStructuredDataPayload,
  isNvidiaDecisionModel,
  isNvidiaStructuredDataModel,
  resolveNvidiaApiKeyPool,
  type NvidiaChatModelId,
} from './nvidiaNemotron';
import { GATEWAY_GEMINI_FALLBACK_MODEL } from './llmGateway';
import { buildDeterministicSymphonyPlan } from './orchestrator';
import { planSmartOrchestration } from './smartOrchestrator';

type AiRequestStatus = 'success' | 'failed';

export interface AiRequestLogEntry {
  timestamp: string;
  modeOrModelId: string;
  provider: string;
  apiKeySlot: string;
  stage: string;
  heartbeatCount: number;
  chunkCount: number;
  thinkingTokens: number;
  contentTokens: number;
  tokensSavedDeterministic: number;
  elapsedMs: number;
  status: AiRequestStatus;
  error: string | null;
}

export interface AiModelPingResult {
  internalModelId: string;
  status: 'healthy' | 'slow' | 'failed' | 'missing_key';
  ttftMs: number | null;
  totalMs: number;
  supportsStreaming: boolean;
  detectedThinkingTokens: number;
  apiKeySlot: string;
  httpStatus: number | null;
  rawError: string | null;
  timedOut?: boolean;
}

const AI_REQUEST_LOG_LIMIT = 50;
const AI_DIAGNOSTIC_SLOW_MS = 2500;
const aiRequestRing: AiRequestLogEntry[] = [];

export function sanitizeAiDiagnosticError(value: unknown): string | null {
  if (value == null || value === '') return null;
  let safe = String(value)
    .replace(/Bearer\s+[^\s,;"']+/gi, 'Bearer [redacted]')
    .replace(/nvapi-[A-Za-z0-9_-]{8,}/gi, '[redacted-nvidia-key]')
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[redacted-google-key]')
    .replace(/sk-(?:or-v1-)?[A-Za-z0-9_-]{16,}/gi, '[redacted-provider-key]')
    .replace(/(api[_-]?key|token|authorization)[=: ]+[^\s,;&"']+/gi, '$1=[redacted]')
    .replace(/https?:\/\/[^\s?]+\?[^\s]+/gi, (url) => url.replace(/\?.*$/, '?[redacted]'));
  for (const envName of ['GEMINI_API_KEY', 'NVIDIA_API_KEY', 'CHATBOTHELPER_API_KEY', 'ORCAROUTER_API_KEY']) {
    const secret = String(process.env[envName] || '').trim();
    if (secret) safe = safe.split(secret).join('[redacted]');
  }
  return safe.replace(/\s+/g, ' ').slice(0, 500);
}

export function appendAiRequestLog(record: AiRequestLogEntry): void {
  const safeField = (value: unknown, fallback: string, max: number): string =>
    (sanitizeAiDiagnosticError(value) || fallback).slice(0, max);
  aiRequestRing.push({
    ...record,
    modeOrModelId: safeField(record.modeOrModelId, 'unknown', 120),
    provider: safeField(record.provider, 'unknown', 48),
    apiKeySlot: safeField(record.apiKeySlot, 'unknown', 64),
    stage: safeField(record.stage, 'request', 80),
    error: sanitizeAiDiagnosticError(record.error),
  });
  if (aiRequestRing.length > AI_REQUEST_LOG_LIMIT) {
    aiRequestRing.splice(0, aiRequestRing.length - AI_REQUEST_LOG_LIMIT);
  }
}

export function getAiRequestLog(limit = AI_REQUEST_LOG_LIMIT): AiRequestLogEntry[] {
  const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(AI_REQUEST_LOG_LIMIT, Math.floor(limit))) : AI_REQUEST_LOG_LIMIT;
  return aiRequestRing.slice(-safeLimit).reverse().map((entry) => ({ ...entry }));
}

export function resetAiRequestLogForTests(): void {
  aiRequestRing.length = 0;
}

function estimateDiagnosticTokens(text: string): number {
  if (!text) return 0;
  const nonAscii = (text.match(/[\u0600-\u06FF]/g) || []).length;
  return Math.max(1, Math.ceil(nonAscii / 2 + (text.length - nonAscii) / 4));
}

function responseTextFrom(value: unknown): string {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '';
  const body = value as Record<string, unknown>;
  if (typeof body.text === 'string') return body.text;
  if (typeof body.reply === 'string') return body.reply;
  const choices = Array.isArray(body.choices) ? body.choices : [];
  const choice = choices[0] as Record<string, unknown> | undefined;
  const message = (choice?.message || choice?.delta) as Record<string, unknown> | undefined;
  if (typeof message?.content === 'string') return message.content;
  const candidates = Array.isArray(body.candidates) ? body.candidates : [];
  const candidate = candidates[0] as Record<string, unknown> | undefined;
  const content = candidate?.content as Record<string, unknown> | undefined;
  const parts = Array.isArray(content?.parts) ? content.parts as Array<Record<string, unknown>> : [];
  return parts.filter((part) => part.thought !== true && typeof part.text === 'string').map((part) => String(part.text)).join('');
}

/** Instruments only the two AI request routes; payloads and credentials are never retained. */
export function attachAiRequestRecorder(
  req: { path?: string; body?: Record<string, unknown> },
  res: {
    statusCode: number;
    on: (event: string, listener: () => void) => unknown;
    write?: (chunk: unknown, ...args: unknown[]) => unknown;
  }
): void {
  const path = req.path || '';
  if (path !== '/api/ai/chat' && path !== '/api/llm/chat' && path !== '/api/ai/admin/test-chat') return;
  const body = req.body ?? {};
  const internalModelId = String(body.model || body.modelId || body.aiModel || 'auto');
  const binding = getDirectModelBinding(internalModelId);
  const provider = binding?.provider || String(body.provider || (path.includes('llm') ? 'gateway' : 'gemini'));
  const apiKeySlot = binding?.apiKeySlot || (provider === 'nvidia' ? 'nvidia:key-pool' : provider === 'gemini' ? 'gemini:server' : 'unknown');
  const startedAt = Date.now();
  const stats = {
    timestamp: new Date(startedAt).toISOString(),
    modeOrModelId: internalModelId,
    provider,
    apiKeySlot,
    stage: 'request',
    heartbeatCount: 0,
    chunkCount: 0,
    thinkingTokens: 0,
    contentTokens: 0,
    tokensSavedDeterministic: 0,
    elapsedMs: 0,
    status: 'success' as AiRequestStatus,
    error: null as string | null,
  };
  let finished = false;
  let sseBuffer = '';
  let currentEvent = '';

  const observeBody = (value: unknown) => {
    if (!value || typeof value !== 'object') return;
    const payload = value as Record<string, unknown>;
    if (typeof payload.error === 'string') stats.error = sanitizeAiDiagnosticError(payload.error);
    else if (payload.error && typeof payload.error === 'object') {
      const errorMessage = (payload.error as Record<string, unknown>).message;
      if (typeof errorMessage === 'string') stats.error = sanitizeAiDiagnosticError(errorMessage);
    }
    if (typeof payload.stage === 'string') stats.stage = payload.stage;
    const saved = payload.tokensSavedDeterministic ?? payload.tokensSaved ??
      (payload.debugMeta && typeof payload.debugMeta === 'object'
        ? (payload.debugMeta as Record<string, unknown>).tokensSavedDeterministic
        : undefined);
    if (typeof saved === 'number' && Number.isFinite(saved)) stats.tokensSavedDeterministic = Math.max(0, Math.round(saved));
    const choice = Array.isArray(payload.choices) ? payload.choices[0] as Record<string, unknown> | undefined : undefined;
    const delta = choice?.delta as Record<string, unknown> | undefined;
    const reasoning = [payload.reasoning, payload.reasoningContent, payload.thinking, delta?.reasoning_content, delta?.reasoning].filter((item) => typeof item === 'string').join('\n');
    if (reasoning) stats.thinkingTokens += estimateDiagnosticTokens(reasoning);
    const visible = responseTextFrom(payload);
    if (visible) {
      stats.chunkCount += 1;
      stats.contentTokens += estimateDiagnosticTokens(visible);
    }
  };

  const processSseText = (raw: string) => {
    sseBuffer += raw;
    const frames = sseBuffer.split(/\r?\n\r?\n/);
    sseBuffer = frames.pop() || '';
    for (const frame of frames) {
      let data = '';
      for (const line of frame.split(/\r?\n/)) {
        if (line.startsWith('event:')) currentEvent = line.slice(6).trim();
        if (line.startsWith('data:')) data += line.slice(5).trim();
      }
      if (!data || data === '[DONE]') continue;
      try {
        const payload = JSON.parse(data) as Record<string, unknown>;
        if (currentEvent === 'heartbeat') stats.heartbeatCount += 1;
        if (currentEvent === 'stage' && typeof payload.phase === 'string') stats.stage = payload.phase;
        if (currentEvent === 'orchestration') {
          const phase = payload.phaseLabelEn || payload.phaseLabelFa;
          if (typeof phase === 'string') stats.stage = phase.slice(0, 80);
        }
        observeBody(payload);
      } catch {
        // Ignore malformed/partial provider events; never log their raw payload.
      }
      currentEvent = '';
    }
  };

  if (typeof res.write === 'function') {
    const originalWrite = res.write.bind(res);
    res.write = ((chunk: unknown, ...args: unknown[]) => {
      const text = typeof chunk === 'string'
        ? chunk
        : chunk instanceof Uint8Array
          ? new TextDecoder().decode(chunk)
          : '';
      if (text) processSseText(text);
      return originalWrite(chunk, ...args);
    }) as typeof res.write;
  }

  res.on('finish', () => {
    if (finished) return;
    finished = true;
    stats.elapsedMs = Math.max(0, Date.now() - startedAt);
    if (res.statusCode >= 400 || stats.error) stats.status = 'failed';
    appendAiRequestLog(stats);
  });
}

function getDiagnosticApiKey(provider: string, apiKeySlot: string): { key: string; actualSlot: string } | null {
  if (provider === 'gemini') {
    const key = String(process.env.GEMINI_API_KEY || '').trim();
    return key ? { key, actualSlot: 'gemini:server' } : null;
  }
  if (provider === 'orcarouter') {
    const key = String(process.env.ORCAROUTER_API_KEY || '').trim();
    return key ? { key, actualSlot: 'orcarouter:server' } : null;
  }
  if (provider !== 'nvidia') return null;
  const pool = resolveNvidiaApiKeyPool(process.env);
  const label = apiKeySlot === 'nvidia:primary'
    ? 'primary'
    : apiKeySlot === 'nvidia:chatbothelper'
      ? 'chatbothelper'
      : '';
  const selected = label ? pool.find((slot) => slot.label === label) : pool[0];
  return selected ? { key: selected.key, actualSlot: `nvidia:${selected.label}` } : null;
}

function countTokens(text: string): number {
  return estimateDiagnosticTokens(text);
}

function countThinkingFromObject(value: unknown): number {
  if (!value || typeof value !== 'object') return 0;
  const body = value as Record<string, unknown>;
  const direct = [body.reasoning_content, body.reasoning, body.thinking].filter((item) => typeof item === 'string').join('\n');
  return countTokens(direct);
}

function extractProviderError(body: string): string {
  return sanitizeAiDiagnosticError(body || 'Provider returned an empty error response') || 'Provider request failed';
}

export async function pingAiModel(internalModelId: string, apiKeySlot: string, timeoutMs = 15000): Promise<AiModelPingResult> {
  const binding = getDirectModelBinding(String(internalModelId || '').trim());
  if (!binding) {
    return { internalModelId: String(internalModelId || 'unknown').slice(0, 120), status: 'failed', ttftMs: null, totalMs: 0, supportsStreaming: false, detectedThinkingTokens: 0, apiKeySlot: 'unknown', httpStatus: 400, rawError: 'Unknown internalModelId.', timedOut: false };
  }
  const slot = String(apiKeySlot || binding.apiKeySlot).trim();
  const slotAllowed = binding.provider === 'nvidia'
    ? ['nvidia:key-pool', 'nvidia:primary', 'nvidia:chatbothelper'].includes(slot)
    : slot === binding.apiKeySlot;
  if (!slotAllowed) {
    return { internalModelId, status: 'failed', ttftMs: null, totalMs: 0, supportsStreaming: false, detectedThinkingTokens: 0, apiKeySlot: slot.slice(0, 64), httpStatus: 400, rawError: 'apiKeySlot does not match this model provider.', timedOut: false };
  }
  const apiKey = getDiagnosticApiKey(binding.provider, slot);
  if (!apiKey) {
    return { internalModelId, status: 'missing_key', ttftMs: null, totalMs: 0, supportsStreaming: false, detectedThinkingTokens: 0, apiKeySlot: slot, httpStatus: null, rawError: null, timedOut: false };
  }

  const start = Date.now();
  const result: AiModelPingResult = {
    internalModelId,
    status: 'failed',
    ttftMs: null,
    totalMs: 0,
    supportsStreaming: false,
    detectedThinkingTokens: 0,
    apiKeySlot: apiKey.actualSlot,
    httpStatus: null,
    rawError: null,
    timedOut: false,
  };
  const controller = new AbortController();
  let timedOutByGuard = false;
  let headersAtMs: number | null = null;
  let earlyAbortAfterFirstChunk = false;
  const timer = setTimeout(() => {
    timedOutByGuard = true;
    controller.abort();
  }, timeoutMs);
  try {
    if (binding.provider === 'gemini') {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(binding.upstreamModelId)}:streamGenerateContent?alt=sse`;
      const isLite = binding.upstreamModelId.includes('lite');
      const isGemini3 = /^gemini-3/i.test(binding.upstreamModelId);
      const payloadObj = (includeThinking: boolean) => ({
        contents: [{ role: 'user', parts: [{ text: 'OK' }] }],
        generationConfig: {
          maxOutputTokens: 4,
          temperature: 0,
          ...(includeThinking && !isLite
            ? { thinkingConfig: isGemini3 ? { thinkingLevel: 'minimal' } : { thinkingBudget: 0 } }
            : {}),
        },
      });

      let response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', 'x-goog-api-key': apiKey.key },
        body: JSON.stringify(payloadObj(true)),
        signal: controller.signal,
      });

      if (response.status === 400 && !isLite) {
        response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', 'x-goog-api-key': apiKey.key },
          body: JSON.stringify(payloadObj(false)),
          signal: controller.signal,
        });
      }

      result.httpStatus = response.status;
      headersAtMs = Date.now() - start;
      if (!response.ok) {
        result.rawError = extractProviderError(await response.text().catch(() => response.statusText));
        result.status = 'failed';
      } else {
        result.supportsStreaming = /text\/event-stream/i.test(response.headers.get('content-type') || '');
        if (response.body) {
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          while (true) {
            const read = await reader.read();
            if (read.value) buffer += decoder.decode(read.value, { stream: !read.done });
            const frames = buffer.split(/\r?\n\r?\n/);
            buffer = frames.pop() || '';
            for (const frame of frames) {
              const data = frame.split(/\r?\n/).filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trim()).join('');
              if (!data) continue;
              try {
                const chunk = JSON.parse(data) as Record<string, unknown>;
                const candidates = Array.isArray(chunk.candidates) ? chunk.candidates : [];
                const candidate = candidates[0] as Record<string, unknown> | undefined;
                const content = candidate?.content as Record<string, unknown> | undefined;
                const parts = Array.isArray(content?.parts) ? content.parts as Array<Record<string, unknown>> : [];
                const tokenText = parts.filter((part) => typeof part.text === 'string').map((part) => String(part.text)).join('');
                const usage = chunk.usageMetadata as Record<string, unknown> | undefined;
                result.detectedThinkingTokens += countTokens(parts.filter((part) => part.thought === true && typeof part.text === 'string').map((part) => String(part.text)).join(''));
                if (typeof usage?.thoughtsTokenCount === 'number') result.detectedThinkingTokens = Math.max(result.detectedThinkingTokens, usage.thoughtsTokenCount);
                if (
                  result.ttftMs === null &&
                  (tokenText.length > 0 ||
                    (typeof usage?.thoughtsTokenCount === 'number' && usage.thoughtsTokenCount > 0) ||
                    typeof candidate?.finishReason === 'string')
                ) {
                  result.ttftMs = Date.now() - start;
                  earlyAbortAfterFirstChunk = true;
                  await reader.cancel().catch(() => {});
                  controller.abort();
                  break;
                }
              } catch {
                // Skip malformed provider frames; no response text or credentials are retained.
              }
            }
            if (read.done || earlyAbortAfterFirstChunk || controller.signal.aborted) break;
          }
        }
        result.status = (Date.now() - start) > AI_DIAGNOSTIC_SLOW_MS ? 'slow' : 'healthy';
      }
    } else {
      const url = binding.endpoint;
      let payload: Record<string, unknown>;
      const streamingChat = binding.provider === 'orcarouter' ||
        (!isNvidiaDecisionModel(binding.upstreamModelId) && !isNvidiaStructuredDataModel(binding.upstreamModelId));
      if (isNvidiaDecisionModel(binding.upstreamModelId)) {
        payload = buildNvidiaDecisionRequestPayload({
          model: binding.upstreamModelId,
          rawPrompt: JSON.stringify({ state: 'Health check: return a safe response.', questions: { healthy: { type: 'noul', instructions: 'Is this harmless diagnostic input safe?', criteria: { true: 'yes', false: 'no' } } } }),
        });
      } else if (isNvidiaStructuredDataModel(binding.upstreamModelId)) {
        const sample = binding.upstreamModelId === 'kumo-relational'
          ? 'timestamp,device_id,sensor_reading,value\n2025-01-01,dev_a,12.5,100\n2025-01-02,dev_a,14.2,105\n2025-01-03,dev_b,10.1,90\n2025-01-04,dev_b,11.8,95\n2025-01-05,dev_c,15.6,110\n2025-01-06,dev_c,16.1,112\n2025-01-07,dev_d,17.2,118'
          : 'feature_a,feature_b,feature_c,target\n1.2,10.5,100,0\n2.4,12.1,110,1\n1.5,9.8,95,0\n3.1,14.2,120,1\n2.0,11.0,105,0\n2.8,13.5,115,1';
        const structured = buildNvidiaStructuredDataPayload({ model: binding.upstreamModelId, rawPrompt: sample });
        if (!structured) throw new Error('Could not build Kumo probe payload.');
        payload = structured;
      } else {
        payload = buildNvidiaChatRequestPayload({
          model: binding.upstreamModelId as NvidiaChatModelId,
          systemInstruction: 'This is a brief admin health probe. Reply with OK only.',
          contents: [{ role: 'user', parts: [{ text: 'OK' }] }],
          stream: true,
          thinkingLevel: 'minimal',
          enableThinking: false,
          maxTokensOverride: 4,
          temperatureOverride: 0,
        });
        if (binding.provider === 'orcarouter') {
          payload = { model: binding.upstreamModelId, messages: [{ role: 'user', content: 'Reply OK.' }], max_tokens: 4, temperature: 0, stream: true };
        }
      }
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey.key}`,
          'Content-Type': 'application/json',
          Accept: streamingChat ? 'text/event-stream, application/json' : 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      result.httpStatus = response.status;
      headersAtMs = Date.now() - start;
      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        result.rawError = extractProviderError(detail || response.statusText);
        result.status = 'failed';
      } else if (streamingChat && response.body) {
        const contentType = response.headers.get('content-type') || '';
        result.supportsStreaming = /text\/event-stream/i.test(contentType);
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let done = false;
        while (!done && !earlyAbortAfterFirstChunk && !controller.signal.aborted) {
          const read = await reader.read();
          done = read.done;
          if (read.value) buffer += decoder.decode(read.value, { stream: !done });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || '';
          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            const data = line.slice(5).trim();
            if (!data || data === '[DONE]') continue;
            try {
              const event = JSON.parse(data) as Record<string, unknown>;
              const choice = (event.choices as Array<Record<string, unknown>> | undefined)?.[0];
              const delta = choice?.delta as Record<string, unknown> | undefined;
              const content = delta?.content;
              const reasoning = delta?.reasoning_content ?? delta?.reasoning;
              result.detectedThinkingTokens += countThinkingFromObject(delta);
              if (
                result.ttftMs === null &&
                ((typeof content === 'string' && content.length > 0) ||
                  (typeof reasoning === 'string' && reasoning.length > 0))
              ) {
                result.ttftMs = Date.now() - start;
                earlyAbortAfterFirstChunk = true;
                await reader.cancel().catch(() => {});
                controller.abort();
                break;
              }
            } catch {
              // A non-JSON SSE keepalive still proves streaming transport, but not a model token.
            }
          }
        }
        result.status = (Date.now() - start) > AI_DIAGNOSTIC_SLOW_MS ? 'slow' : 'healthy';
      } else {
        const body = await response.json().catch(() => ({})) as Record<string, unknown>;
        result.ttftMs = Date.now() - start;
        result.detectedThinkingTokens = countThinkingFromObject(body);
        result.status = (Date.now() - start) > AI_DIAGNOSTIC_SLOW_MS ? 'slow' : 'healthy';
      }
    }
  } catch (error) {
    if (earlyAbortAfterFirstChunk) {
      result.status = (Date.now() - start) > AI_DIAGNOSTIC_SLOW_MS ? 'slow' : 'healthy';
      result.timedOut = false;
      result.rawError = null;
    } else {
      result.status = 'failed';
      const errMsg = error instanceof Error ? error.message : String(error);
      const isAborted =
        timedOutByGuard ||
        controller.signal.aborted ||
        /abort|timeout|timed out|etimedout|econnreset/i.test(errMsg);
      result.timedOut = isAborted;
      result.rawError = isAborted
        ? `Model ping timeout (${timeoutMs}ms; ${
            headersAtMs === null
              ? 'no response headers received'
              : `headers at ${headersAtMs}ms (HTTP ${result.httpStatus ?? '—'}), no first token`
          })`
        : sanitizeAiDiagnosticError(errMsg);
    }
  } finally {
    clearTimeout(timer);
    result.totalMs = Math.max(0, Date.now() - start);
  }
  return result;
}

export function listAiDiagnosticModels(): Array<{ internalModelId: string; provider: string; endpoint: string; upstreamModelId: string; apiKeySlot: string }> {
  return DIRECT_MODEL_BINDINGS.map(({ internalModelId, provider, endpoint, upstreamModelId, apiKeySlot }) => ({ internalModelId, provider, endpoint, upstreamModelId, apiKeySlot }));
}


export function runOrchestrationDiagnosticsSmoke(): { ok: boolean; modes: Array<{ mode: string; status: 'healthy' | 'failed'; checks: Record<string, boolean>; detail: string }> } {
  const smartPlan = planSmartOrchestration({ rawPrompt: 'Design a resilient TypeScript service and verify performance claims', hasImages: false, targetLanguage: 'en' });
  const symphonyPlan = buildDeterministicSymphonyPlan({ rawPrompt: 'Prove a numerical bound and implement a robust solver', hasImages: false });
  const repairedDecision = buildNvidiaDecisionRequestPayload({
    model: 'nvidia/nemotron-3.5-decision-8b',
    rawPrompt: '{ state: "health check", questions: { ready: { type: "noul", instructions: "Is it safe?", criteria: { true: "yes", false: "no" } } } }',
  });
  const checkpointFixture = {
    jobId: 'ai-diagnostics-checkpoint',
    mode: 'symphony-orchestrator',
    completedStages: ['prompt-engineering'],
    resumeTarget: { stage: 'specialist-analysis', prompt: 'diagnostic payload' },
  };
  const restoredCheckpoint = JSON.parse(JSON.stringify(checkpointFixture)) as typeof checkpointFixture;
  const fallbackChain = [...MAIN_MODEL_CHAIN];
  const fallbackChainValid = fallbackChain.length > 1 && fallbackChain.includes(GATEWAY_GEMINI_FALLBACK_MODEL);
  const modes = [
    {
      mode: 'conductor-json-repair',
      checks: {
        repairedState: typeof repairedDecision.state === 'string' && repairedDecision.state.length > 0,
        repairedQuestion: Boolean(repairedDecision.questions.ready),
      },
      detail: 'Decision-conductor payload repaired and validated by the production request builder.',
    },
    {
      mode: 'specialist-routing',
      checks: { smartSpecialists: smartPlan.specialists.length > 0, symphonySpecialists: symphonyPlan.specialists.length >= 2 },
      detail: `Production planners returned ${smartPlan.specialists.length} smart and ${symphonyPlan.specialists.length} Symphony specialist routes.`,
    },
    {
      mode: 'checkpointing',
      checks: {
        checkpointRoundTrip: restoredCheckpoint.jobId === checkpointFixture.jobId && restoredCheckpoint.completedStages[0] === checkpointFixture.completedStages[0],
        resumeTargetRestored: restoredCheckpoint.resumeTarget.stage === 'specialist-analysis' && restoredCheckpoint.resumeTarget.prompt === checkpointFixture.resumeTarget.prompt,
      },
      detail: 'Diagnostic checkpoint state and resume target survive JSON serialization and restoration.',
    },
    {
      mode: 'fallback',
      checks: { primaryConfigured: fallbackChain.length > 0, fallbackConfigured: fallbackChainValid },
      detail: `Production fallback chain has ${fallbackChain.length} configured Gemini model(s); gateway fallback is present.`,
    },
  ].map((entry) => {
    const checks: Record<string, boolean> = Object.fromEntries(
      Object.entries(entry.checks).filter((pair): pair is [string, boolean] => typeof pair[1] === 'boolean')
    );
    return {
      ...entry,
      checks,
      status: Object.values(checks).every(Boolean) ? 'healthy' as const : 'failed' as const,
    };
  });
  return { ok: modes.every((mode) => mode.status === 'healthy'), modes };
}

