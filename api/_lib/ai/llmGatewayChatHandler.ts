import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { resolveTrustedClientIp } from '../securityHelpers';
import { getDirectModelBinding } from '../modelConfig';
import {
  NVIDIA_API_BASE_URL,
  markNvidiaKeyRateLimited,
  orderNvidiaKeyPoolByHealth,
  resolveNvidiaApiKeyPool,
} from './nvidiaKeyPool';
import {
  GATEWAY_GEMINI_FALLBACK_MODEL,
  GATEWAY_HEARTBEAT_INTERVAL_MS,
  GATEWAY_ORCAROUTER_BASE_URL,
  type GatewayActorIdentity,
  gatewayModelUsage,
} from './llmGatewayTypes';
import { gatewayTierPolicies } from './llmGatewayCatalog';
import {
  checkGatewayTierAccess,
  gatewayEstimateTokens,
  gatewaySseFrame,
  getGatewaySubjectUsage,
  isHardTerminalProviderFailure,
  isNvidiaTarget,
  isOrcaRouterTarget,
  resolveOrcaRouterApiKey,
} from './llmGatewayPolicy';
import {
  streamGeminiGateway,
  streamOpenAiCompatibleUpstream,
} from './llmGatewayStream';
import {
  aiStreamSemaphore,
  isRenderAiOnlyRuntime,
  sendRenderFallback503,
  type SemaphorePermit,
} from '../resourceGuard';

export async function handleLlmGatewayChat(
  req: Request,
  res: Response,
  resolveActor: (req: Request) => GatewayActorIdentity
): Promise<void> {
  const actor = resolveActor(req);
  const body = (req.body ?? {}) as {
    model?: unknown;
    provider?: unknown;
    messages?: unknown;
    stream?: unknown;
    temperature?: unknown;
    top_p?: unknown;
    max_tokens?: unknown;
    presence_penalty?: unknown;
    frequency_penalty?: unknown;
    mode?: unknown;
  };

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    res.status(400).json({ error: 'Request requires a non-empty messages array.' });
    return;
  }
  if (body.messages.length > 200) {
    res.status(400).json({ error: 'Too many messages in request.' });
    return;
  }

  const sanitizedMessages: Array<{ role: string; content: string }> = [];
  for (const item of body.messages) {
    if (!item || typeof item !== 'object') continue;
    const roleRaw = String((item as { role?: unknown }).role ?? 'user');
    const role =
      roleRaw === 'system' || roleRaw === 'assistant' || roleRaw === 'user'
        ? roleRaw
        : 'user';
    const contentRaw = (item as { content?: unknown }).content;
    const content =
      typeof contentRaw === 'string'
        ? contentRaw.slice(0, 120_000)
        : JSON.stringify(contentRaw ?? '').slice(0, 120_000);
    if (content.trim()) {
      sanitizedMessages.push({ role, content });
    }
  }
  if (sanitizedMessages.length === 0) {
    res.status(400).json({ error: 'No valid message content provided.' });
    return;
  }

  const policy = gatewayTierPolicies[actor.tier];
  const requestedModel =
    typeof body.model === 'string' && body.model.trim()
      ? body.model.trim()
      : policy.defaultModel;
  const providerHint =
    typeof body.provider === 'string' ? body.provider.trim().toLowerCase() : undefined;
  const wantStream = body.stream !== false;
  const temperature =
    typeof body.temperature === 'number' && Number.isFinite(body.temperature)
      ? Math.min(2, Math.max(0, body.temperature))
      : 0.7;
  const topP =
    typeof body.top_p === 'number' && Number.isFinite(body.top_p)
      ? Math.min(1, Math.max(0.05, body.top_p))
      : 0.95;
  const maxTokens =
    typeof body.max_tokens === 'number' && Number.isFinite(body.max_tokens)
      ? Math.min(32_768, Math.max(64, Math.round(body.max_tokens)))
      : 8192;
  const presencePenalty =
    typeof body.presence_penalty === 'number' && Number.isFinite(body.presence_penalty)
      ? Math.min(2, Math.max(-2, body.presence_penalty))
      : 0;
  const frequencyPenalty =
    typeof body.frequency_penalty === 'number' && Number.isFinite(body.frequency_penalty)
      ? Math.min(2, Math.max(-2, body.frequency_penalty))
      : 0;

  const estimatedInputTokens = sanitizedMessages.reduce(
    (sum, m) => sum + gatewayEstimateTokens(m.content),
    0
  );

  const check = checkGatewayTierAccess(actor, requestedModel, estimatedInputTokens);
  if (!check.allowed) {
    res.status(check.httpStatus).json(check.payload);
    return;
  }

  let aiPermit: SemaphorePermit | null = null;
  if (isRenderAiOnlyRuntime()) {
    aiPermit = aiStreamSemaphore.tryAcquire();
    if (!aiPermit) {
      sendRenderFallback503(
        res,
        'RENDER_CAPACITY_LIMIT',
        'Render LLM gateway stream capacity reached; falling back to Vercel.',
        {
          activeAiStreams: aiStreamSemaphore.activeCount(),
          maxAiStreams: aiStreamSemaphore.maxCount(),
        }
      );
      return;
    }
  }

  const jobId = `job_${crypto.randomBytes(6).toString('hex')}`;
  const modeLabel =
    typeof body.mode === 'string' && body.mode.trim() ? body.mode.trim() : 'chat';
  const startedAt = Date.now();

  // Bind AbortController ONLY to client disconnect (never a timer!)
  const abortController = new AbortController();
  const onClientClose = () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  };
  req.on('close', onClientClose);

  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let activeStage = 'connecting';
  let activeModel = requestedModel;
  let activeProvider = isOrcaRouterTarget(requestedModel, providerHint)
    ? 'orcarouter'
    : isNvidiaTarget(requestedModel, providerHint)
      ? 'nvidia'
      : 'gemini';
  let activeApiKeySlot = activeProvider === 'orcarouter'
    ? 'orcarouter:server'
    : activeProvider === 'nvidia'
      ? 'nvidia:key-pool'
      : 'gemini:server';
  let activeEndpoint = activeProvider === 'orcarouter'
    ? `${GATEWAY_ORCAROUTER_BASE_URL}/chat/completions`
    : activeProvider === 'nvidia'
      ? `${NVIDIA_API_BASE_URL}/chat/completions`
      : '/api/llm/chat#gemini-interactions';

  if (wantStream) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('X-Accel-Buffering', 'no');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }
    // Emit immediately so a silent upstream thinking phase is never mistaken for a dead connection.
    res.write(gatewaySseFrame('heartbeat', {
      jobId,
      mode: modeLabel,
      stage: activeStage,
      activeModelOrTool: activeModel,
      elapsedMs: 0,
      timestamp: new Date().toISOString(),
    }));
    heartbeatTimer = setInterval(() => {
      if (res.writableEnded || res.destroyed) {
        if (heartbeatTimer) clearInterval(heartbeatTimer);
        return;
      }
      res.write(
        gatewaySseFrame('heartbeat', {
          jobId,
          mode: modeLabel,
          stage: activeStage,
          activeModelOrTool: activeModel,
          elapsedMs: Date.now() - startedAt,
          timestamp: new Date().toISOString(),
        })
      );
    }, GATEWAY_HEARTBEAT_INTERVAL_MS);
  }

  let streamedAnyOutput = false;
  const emitDelta = (delta: { text?: string; reasoning?: string }) => {
    if (delta.text || delta.reasoning) streamedAnyOutput = true;
    activeStage = 'streaming';
    if (wantStream && !res.writableEnded) {
      res.write(gatewaySseFrame('message', delta));
    }
  };

  let finalText = '';
  let finalReasoning = '';
  let fallbackUsed = false;
  const buildDiagnostic = (error: unknown, failingLayer = 'provider') => {
    const message = error instanceof Error ? error.message : String(error ?? 'Unknown provider failure');
    const status =
      error && typeof error === 'object' && 'status' in error
        ? Number((error as { status?: unknown }).status)
        : Number(message.match(/\bHTTP[_ ](\d{3})\b/i)?.[1] ?? 0);
    const masked = message
      .replace(/Bearer\s+[^\s]+/gi, 'Bearer [redacted]')
      .replace(/nvapi-[A-Za-z0-9_-]{8,}/gi, '[redacted-nvidia-key]')
      .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[redacted-google-key]');
    return {
      internalModelId: requestedModel,
      provider: activeProvider,
      apiKeySlot: activeApiKeySlot,
      endpoint: activeEndpoint,
      stage: activeStage,
      failingLayer,
      httpStatus: status > 0 ? status : null,
      elapsedSeconds: Math.max(0, (Date.now() - startedAt) / 1000),
      upstreamError: masked.slice(0, 800),
      fallbackUsed,
    };
  };

  try {
    activeStage = 'generating';
    if (isOrcaRouterTarget(requestedModel, providerHint)) {
      activeProvider = 'orcarouter';
      activeApiKeySlot = 'orcarouter:server';
      activeEndpoint = `${GATEWAY_ORCAROUTER_BASE_URL}/chat/completions`;
      const orcaKey = resolveOrcaRouterApiKey(req);
      if (!orcaKey) {
        throw new Error('ORCAROUTER_API_KEY is not configured on the server.');
      }
      const out = await streamOpenAiCompatibleUpstream({
        url: `${GATEWAY_ORCAROUTER_BASE_URL}/chat/completions`,
        apiKey: orcaKey,
        model: requestedModel,
        messages: sanitizedMessages,
        temperature,
        top_p: topP,
        max_tokens: maxTokens,
        presence_penalty: presencePenalty,
        frequency_penalty: frequencyPenalty,
        stream: wantStream,
        signal: abortController.signal,
        onDelta: emitDelta,
      });
      finalText = out.text;
      finalReasoning = out.reasoning;
    } else if (isNvidiaTarget(requestedModel, providerHint)) {
      activeProvider = 'nvidia';
      activeEndpoint = getDirectModelBinding(requestedModel)?.endpoint ?? `${NVIDIA_API_BASE_URL}/chat/completions`;
      const pool = orderNvidiaKeyPoolByHealth(resolveNvidiaApiKeyPool(), Date.now(), requestedModel);
      if (pool.length === 0) {
        throw new Error('NVIDIA_API_KEY is not configured on the server.');
      }
      let lastErr: unknown;
      let succeeded = false;
      slotLoop: for (const slot of pool) {
        activeApiKeySlot = `nvidia:${slot.label}`;
        let rateLimitAttempt = 0;
        while (true) {
          try {
            const out = await streamOpenAiCompatibleUpstream({
              url: `${NVIDIA_API_BASE_URL}/chat/completions`,
              apiKey: slot.key,
              model: requestedModel,
              messages: sanitizedMessages,
              temperature,
              top_p: topP,
              max_tokens: maxTokens,
              presence_penalty: presencePenalty,
              frequency_penalty: frequencyPenalty,
              stream: wantStream,
              signal: abortController.signal,
              onDelta: emitDelta,
            });
            finalText = out.text;
            finalReasoning = out.reasoning;
            succeeded = true;
            break slotLoop;
          } catch (slotErr) {
            lastErr = slotErr;
            const status = (slotErr as { status?: number })?.status ?? 0;
            if (status === 429) {
              markNvidiaKeyRateLimited(slot.label, Date.now(), requestedModel);
              if (!streamedAnyOutput && rateLimitAttempt < 2) {
                rateLimitAttempt += 1;
                await new Promise((resolve) => setTimeout(resolve, 300 * rateLimitAttempt));
                if (abortController.signal.aborted) throw slotErr;
                continue;
              }
            }
            if (!streamedAnyOutput && isHardTerminalProviderFailure(slotErr)) {
              continue slotLoop;
            }
            throw slotErr;
          }
        }
      }
      if (!succeeded) {
        throw lastErr ?? new Error('NVIDIA provider request failed.');
      }
    } else {
      activeProvider = 'gemini';
      activeApiKeySlot = 'gemini:server';
      activeEndpoint = '/api/llm/chat#gemini-interactions';
      const out = await streamGeminiGateway({
        messages: sanitizedMessages,
        stream: wantStream,
        onDelta: emitDelta,
      });
      finalText = out.text;
    }
  } catch (primaryErr) {
    // Never fall back when the user manually cancelled/disconnected
    if (
      abortController.signal.aborted ||
      (primaryErr instanceof Error && primaryErr.name === 'AbortError')
    ) {
      aiPermit?.release();
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      req.off('close', onClientClose);
      if (!res.writableEnded) res.end();
      return;
    }

    // Terminal-error-only fallback to Gemini (never triggered by slow thinking)
    const canFallbackToGemini =
      !finalText &&
      !streamedAnyOutput &&
      isHardTerminalProviderFailure(primaryErr) &&
      Boolean((process.env.GEMINI_API_KEY ?? '').trim()) &&
      providerHint !== 'gemini';

    if (canFallbackToGemini) {
      fallbackUsed = true;
      activeModel = GATEWAY_GEMINI_FALLBACK_MODEL;
      activeProvider = 'gemini';
      activeApiKeySlot = 'gemini:server';
      activeEndpoint = '/api/llm/chat#gemini-interactions';
      activeStage = 'fallback-gemini';
      const reason =
        primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
      if (wantStream && !res.writableEnded) {
        res.write(
          gatewaySseFrame('message', {
            fallback: {
              fromModel: requestedModel,
              toModel: GATEWAY_GEMINI_FALLBACK_MODEL,
              reason,
            },
          })
        );
      }
      try {
        const out = await streamGeminiGateway({
          messages: sanitizedMessages,
          stream: wantStream,
          onDelta: emitDelta,
        });
        finalText = out.text;
      } catch (fallbackErr) {
        const diagnostic = buildDiagnostic(fallbackErr, 'gemini-fallback');
        const msg = diagnostic.upstreamError || 'All configured LLM providers failed.';
        console.error('[llm-gateway] provider failure', JSON.stringify(diagnostic));
        if (wantStream && !res.writableEnded) {
          res.write(gatewaySseFrame('error', { error: msg, diagnostic }));
          res.end();
        } else if (!res.headersSent) {
          res.status(502).json({ error: msg, diagnostic });
        }
        aiPermit?.release();
        if (heartbeatTimer) clearInterval(heartbeatTimer);
        req.off('close', onClientClose);
        return;
      }
    } else {
      const diagnostic = buildDiagnostic(primaryErr);
      const msg = diagnostic.upstreamError || 'LLM provider request failed.';
      console.error('[llm-gateway] provider failure', JSON.stringify(diagnostic));
      if (wantStream && !res.writableEnded) {
        res.write(gatewaySseFrame('error', { error: msg, diagnostic }));
        res.end();
      } else if (!res.headersSent) {
        res.status(502).json({ error: msg, diagnostic });
      }
      aiPermit?.release();
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      req.off('close', onClientClose);
      return;
    }
  } finally {
    aiPermit?.release();
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    req.off('close', onClientClose);
  }

  // Record server-side usage ledger
  const usage = getGatewaySubjectUsage(actor.subjectId);
  usage.dailyMessages += 1;
  usage.monthlyMessages += 1;
  usage.dailyInputTokens += estimatedInputTokens;
  const outputTokenEstimate = gatewayEstimateTokens(finalText);
  usage.dailyOutputTokens += outputTokenEstimate;
  usage.timestamps.push(Date.now());
  const telemetryModel = fallbackUsed ? activeModel : requestedModel;
  const modelUsageKey = JSON.stringify([activeProvider, activeApiKeySlot, telemetryModel]);
  const modelUsage = gatewayModelUsage.get(modelUsageKey) ?? {
    internalModelId: telemetryModel,
    provider: activeProvider,
    apiKeySlot: activeApiKeySlot,
    requests: 0,
    inputTokens: 0,
    outputTokens: 0,
    updatedAt: 0,
  };
  modelUsage.requests += 1;
  modelUsage.inputTokens += estimatedInputTokens;
  modelUsage.outputTokens += outputTokenEstimate;
  modelUsage.updatedAt = Date.now();
  gatewayModelUsage.set(modelUsageKey, modelUsage);

  if (wantStream) {
    if (!res.writableEnded) {
      res.write('data: [DONE]\n\n');
      res.end();
    }
    return;
  }

  res.status(200).json({
    ok: true,
    jobId,
    model: activeModel,
    fallbackUsed,
    text: finalText,
    ...(finalReasoning ? { reasoning: finalReasoning } : {}),
    elapsedMs: Date.now() - startedAt,
    clientIpHash: crypto
      .createHash('sha256')
      .update(resolveTrustedClientIp(req))
      .digest('hex')
      .slice(0, 12),
  });
}
