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
  GATEWAY_MODEL_USAGE_MAX_ENTRIES,
  GATEWAY_MODEL_USAGE_TTL_MS,
  GATEWAY_ORCAROUTER_BASE_URL,
  type GatewayActorIdentity,
  gatewayModelUsage,
} from './llmGatewayTypes';
import { setBoundedMap } from '../boundedMap';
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
  evaluateAdaptiveLoadShedding,
  isRenderAiOnlyRuntime,
} from '../resourceGuard';
import {
  appendChatJobDelta,
  appendChatJobThinking,
  cancelChatJob,
  completeChatJob,
  createChatJob,
  failChatJob,
  markChatJobRunning,
  mergeChatJobMetadata,
  setChatJobQueued,
} from '../chatJobStore';
import {
  aiPriorityQueue,
  TrafficQueueError,
  type PriorityQueuePermit,
} from '../traffic/priorityQueue';
import {
  evaluateTrafficAdmission,
  recordTrafficBusyShed503,
  recordTrafficFailoverSwitch,
  resolveTrafficClientIdentity,
} from '../traffic/rateLimiter';
import {
  canAttemptProviderSlot,
  isProviderCircuitBreakerFailure,
  mapNvidiaLabelToBreakerSlot,
  recordProviderSlotFailure,
  recordProviderSlotSuccess,
} from '../traffic/providerBreaker';
import { findDiscoveredModelById } from './discovery/cache';
import { tryDiscoveryOpenAiCompatFailover } from './discovery/failoverRunner';
import {
  buildFinalLanguageReminder,
  buildLanguageDirective,
  resolveResponseLanguage,
} from './responseLanguage';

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
    clientJobId?: unknown;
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

  const userMsgs = sanitizedMessages.filter((m) => m.role === 'user').map((m) => m.content);
  const latestUserMsg = userMsgs[userMsgs.length - 1] ?? '';
  const uiLocaleParam =
    typeof (body as { language?: unknown }).language === 'string'
      ? (body as { language: string }).language
      : undefined;
  const gatewayTargetLang = resolveResponseLanguage({
    userText: latestUserMsg,
    uiLocale: uiLocaleParam,
    recentUserMessages: userMsgs.slice(0, -1),
  });
  const langDirective = buildLanguageDirective(gatewayTargetLang);
  const firstSysIdx = sanitizedMessages.findIndex((m) => m.role === 'system');
  if (firstSysIdx >= 0) {
    sanitizedMessages[firstSysIdx] = {
      role: 'system',
      content: `${langDirective}\n\n${sanitizedMessages[firstSysIdx].content}`,
    };
  } else {
    sanitizedMessages.unshift({ role: 'system', content: langDirective });
  }
  const totalContentChars = sanitizedMessages.reduce((s, m) => s + m.content.length, 0);
  if (totalContentChars > 3200 && latestUserMsg) {
    sanitizedMessages.push({
      role: 'system',
      content: buildFinalLanguageReminder(gatewayTargetLang),
    });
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

  const trafficIdentity = resolveTrafficClientIdentity(req, {
    isAdmin: actor.tier === 'admin',
    isAuthenticated: actor.tier !== 'guest',
    userId: actor.tier !== 'guest' && actor.tier !== 'admin' ? actor.subjectId : undefined,
  });
  const admission = evaluateTrafficAdmission(trafficIdentity, 'heavy');
  if (typeof admission.remaining === 'number' && !res.headersSent) {
    res.setHeader('X-RateLimit-Remaining', String(admission.remaining));
  }
  if (!admission.allowed) {
    if (admission.retryAfterSec && !res.headersSent) {
      res.setHeader('Retry-After', String(admission.retryAfterSec));
    }
    res.status(admission.status ?? 429).json({
      ok: false,
      error: admission.messageEn || 'Request temporarily limited.',
      code: admission.code ?? 'RATE_LIMITED',
      tier: admission.tier,
      ...(admission.retryAfterSec ? { retryAfterSec: admission.retryAfterSec } : {}),
      ...(admission.expiresAt ? { expiresAt: admission.expiresAt } : {}),
      messageFa: admission.messageFa,
      messageEn: admission.messageEn,
    });
    return;
  }

  const releaseTrafficStream = () => {
    admission.releaseStream?.();
  };

  if (isRenderAiOnlyRuntime()) {
    const shed = evaluateAdaptiveLoadShedding({
      tier: trafficIdentity.tier,
      isHeavyOrCrawl: true,
    });
    if (shed.shed) {
      releaseTrafficStream();
      if (!res.headersSent) {
        res.setHeader('X-Fallback-Hint', 'vercel');
        res.setHeader('Retry-After', String(shed.retryAfterSec));
      }
      res.status(503).json({
        ok: false,
        error: shed.messageEn || 'Render worker under memory pressure.',
        code: 'MEMORY_PRESSURE',
        fallback: 'vercel',
        retryAfterSec: shed.retryAfterSec,
        rssMb: shed.rssMb,
        rssPercent: shed.rssPercent,
        messageFa: shed.messageFa,
        messageEn: shed.messageEn,
      });
      return;
    }
  }

  const rawClientJobId =
    body.clientJobId ??
    (Array.isArray(req.headers['x-chat-job-id'])
      ? req.headers['x-chat-job-id'][0]
      : req.headers['x-chat-job-id']);
  const chatJob = createChatJob(rawClientJobId);
  const jobId = chatJob.jobId;
  const modeLabel =
    typeof body.mode === 'string' && body.mode.trim() ? body.mode.trim() : 'chat';
  const startedAt = Date.now();

  if (!res.headersSent) {
    res.setHeader('X-Chat-Job-Id', chatJob.jobId);
    res.setHeader('X-Chat-Resume-Token', chatJob.resumeToken);
  }

  let queuePermit: PriorityQueuePermit | null = null;
  const preAcquireAbort = new AbortController();
  const onPreAcquireClose = () => {
    if (!preAcquireAbort.signal.aborted) preAcquireAbort.abort();
  };
  req.on('close', onPreAcquireClose);
  res.on('close', onPreAcquireClose);
  chatJob.abortController.signal.addEventListener('abort', onPreAcquireClose, { once: true });

  let headersFlushedForQueue = false;
  try {
    queuePermit = await aiPriorityQueue.enqueue({
      jobId: chatJob.jobId,
      tier: trafficIdentity.tier,
      maskedClient: trafficIdentity.maskedClient,
      modelOrMode: requestedModel,
      preAcquireAbortSignal: preAcquireAbort.signal,
      onActiveCancel: () => {
        cancelChatJob(chatJob.jobId);
      },
      onPositionChange: (queuePosition, estimatedWaitSec) => {
        setChatJobQueued(chatJob.jobId, queuePosition, estimatedWaitSec);
        if (wantStream && !res.writableEnded && !res.destroyed) {
          if (!headersFlushedForQueue && !res.headersSent) {
            headersFlushedForQueue = true;
            res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
            res.setHeader('X-Accel-Buffering', 'no');
            res.setHeader('Cache-Control', 'no-cache, no-transform');
            res.setHeader('Connection', 'keep-alive');
            if (typeof res.flushHeaders === 'function') res.flushHeaders();
          }
          try {
            res.write(
              gatewaySseFrame('queue', {
                status: 'queued',
                jobId: chatJob.jobId,
                queuePosition,
                estimatedWaitSec,
              })
            );
          } catch {
            // ignore closed socket
          }
        }
      },
    });
  } catch (queueErr) {
    req.off('close', onPreAcquireClose);
    res.off('close', onPreAcquireClose);
    chatJob.abortController.signal.removeEventListener('abort', onPreAcquireClose);
    releaseTrafficStream();
    if (queueErr instanceof TrafficQueueError) {
      if (queueErr.code === 'QUEUE_ABORTED') {
        cancelChatJob(chatJob.jobId);
        if (!res.writableEnded) res.end();
        return;
      }
      recordTrafficBusyShed503();
      failChatJob(chatJob.jobId, queueErr.messageEn, {
        errorCode: 'SERVER_BUSY',
        retryAfterSec: queueErr.retryAfterSec,
      });
      if (headersFlushedForQueue && !res.writableEnded) {
        res.write(
          gatewaySseFrame('error', {
            error: queueErr.messageEn,
            code: 'SERVER_BUSY',
            retryAfterSec: queueErr.retryAfterSec,
            queueLength: queueErr.queueLength,
            messageFa: queueErr.messageFa,
            messageEn: queueErr.messageEn,
          })
        );
        res.end();
      } else if (!res.headersSent) {
        res.setHeader('Retry-After', String(queueErr.retryAfterSec));
        res.status(503).json({
          ok: false,
          error: queueErr.messageEn,
          code: 'SERVER_BUSY',
          retryAfterSec: queueErr.retryAfterSec,
          queueLength: queueErr.queueLength,
          messageFa: queueErr.messageFa,
          messageEn: queueErr.messageEn,
        });
      }
      return;
    }
    throw queueErr;
  } finally {
    req.off('close', onPreAcquireClose);
    res.off('close', onPreAcquireClose);
    chatJob.abortController.signal.removeEventListener('abort', onPreAcquireClose);
  }

  markChatJobRunning(chatJob.jobId);

  // Only explicit POST /api/chat/jobs/:jobId/cancel aborts upstream generation.
  // Passive client socket disconnects detach the HTTP writer while keeping the job running.
  const abortController = chatJob.abortController;
  let clientDisconnected = false;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  const onClientClose = () => {
    clientDisconnected = true;
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  };
  req.on('close', onClientClose);
  res.on('close', onClientClose);

  const safeWriteSse = (frame: string) => {
    if (clientDisconnected || res.writableEnded || res.destroyed) return;
    try {
      res.write(frame);
    } catch {
      clientDisconnected = true;
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
    }
  };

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

  mergeChatJobMetadata(chatJob.jobId, {
    model: activeModel,
    provider: activeProvider,
    mode: modeLabel,
  });

  if (wantStream) {
    if (!headersFlushedForQueue && !res.headersSent) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('X-Accel-Buffering', 'no');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      if (typeof res.flushHeaders === 'function') {
        res.flushHeaders();
      }
    }
    // Emit immediately so a silent upstream thinking phase is never mistaken for a dead connection.
    safeWriteSse(gatewaySseFrame('heartbeat', {
      jobId,
      resumeToken: chatJob.resumeToken,
      mode: modeLabel,
      stage: activeStage,
      activeModelOrTool: activeModel,
      elapsedMs: 0,
      timestamp: new Date().toISOString(),
    }));
    safeWriteSse(gatewaySseFrame('job', {
      jobId,
      resumeToken: chatJob.resumeToken,
    }));
    heartbeatTimer = setInterval(() => {
      if (clientDisconnected || res.writableEnded || res.destroyed) {
        if (heartbeatTimer) clearInterval(heartbeatTimer);
        heartbeatTimer = null;
        return;
      }
      safeWriteSse(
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
    if (typeof heartbeatTimer.unref === 'function') {
      heartbeatTimer.unref();
    }
  }

  let streamedAnyOutput = false;
  const emitDelta = (delta: { text?: string; reasoning?: string }) => {
    if (delta.text || delta.reasoning) streamedAnyOutput = true;
    activeStage = 'streaming';
    if (delta.text) {
      appendChatJobDelta(chatJob.jobId, delta.text);
    }
    if (delta.reasoning) {
      appendChatJobThinking(chatJob.jobId, delta.reasoning);
    }
    if (wantStream) {
      safeWriteSse(gatewaySseFrame('message', delta));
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
      if (!canAttemptProviderSlot('orcarouter')) {
        throw Object.assign(new Error('HTTP_503 OrcaRouter circuit breaker open.'), { status: 503 });
      }
      const orcaKey = resolveOrcaRouterApiKey(req);
      if (!orcaKey) {
        throw new Error('ORCAROUTER_API_KEY is not configured on the server.');
      }
      try {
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
        recordProviderSlotSuccess('orcarouter');
        finalText = out.text;
        finalReasoning = out.reasoning;
      } catch (orcaErr) {
        if (isProviderCircuitBreakerFailure(orcaErr)) {
          recordProviderSlotFailure('orcarouter', orcaErr);
        }
        throw orcaErr;
      }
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
        const breakerSlot = mapNvidiaLabelToBreakerSlot(slot.label);
        if (!canAttemptProviderSlot(breakerSlot) && pool.length > 1) {
          continue slotLoop;
        }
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
            recordProviderSlotSuccess(breakerSlot);
            finalText = out.text;
            finalReasoning = out.reasoning;
            succeeded = true;
            break slotLoop;
          } catch (slotErr) {
            lastErr = slotErr;
            const status = (slotErr as { status?: number })?.status ?? 0;
            if (isProviderCircuitBreakerFailure(slotErr)) {
              recordProviderSlotFailure(breakerSlot, slotErr);
            }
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
      try {
        const out = await streamGeminiGateway({
          messages: sanitizedMessages,
          stream: wantStream,
          onDelta: emitDelta,
        });
        recordProviderSlotSuccess('gemini');
        finalText = out.text;
      } catch (gemErr) {
        if (isProviderCircuitBreakerFailure(gemErr)) {
          recordProviderSlotFailure('gemini', gemErr);
        }
        throw gemErr;
      }
    }
  } catch (primaryErr) {
    // Never fall back when the user explicitly cancelled via /cancel
    if (
      abortController.signal.aborted ||
      chatJob.status === 'cancelled' ||
      (primaryErr instanceof Error && primaryErr.name === 'AbortError')
    ) {
      cancelChatJob(chatJob.jobId);
      queuePermit?.release();
      releaseTrafficStream();
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      req.off('close', onClientClose);
      res.off('close', onClientClose);
      if (!clientDisconnected && !res.writableEnded && !res.destroyed) res.end();
      return;
    }

    // Terminal-error-only fallback to Gemini (never triggered by slow thinking)
    const canFallbackToGemini =
      !finalText &&
      !streamedAnyOutput &&
      isHardTerminalProviderFailure(primaryErr) &&
      Boolean((process.env.GEMINI_API_KEY ?? '').trim()) &&
      canAttemptProviderSlot('gemini') &&
      providerHint !== 'gemini';

    if (canFallbackToGemini) {
      recordTrafficFailoverSwitch();
      fallbackUsed = true;
      activeModel = GATEWAY_GEMINI_FALLBACK_MODEL;
      activeProvider = 'gemini';
      activeApiKeySlot = 'gemini:server';
      activeEndpoint = '/api/llm/chat#gemini-interactions';
      activeStage = 'fallback-gemini';
      const reason =
        primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
      if (wantStream) {
        safeWriteSse(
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
        recordProviderSlotSuccess('gemini');
        finalText = out.text;
      } catch (fallbackErr) {
        if (isProviderCircuitBreakerFailure(fallbackErr)) {
          recordProviderSlotFailure('gemini', fallbackErr);
        }
        const diagnostic = buildDiagnostic(fallbackErr, 'gemini-fallback');
        const msg = diagnostic.upstreamError || 'All configured LLM providers failed.';
        failChatJob(chatJob.jobId, msg, { model: activeModel, provider: activeProvider, diagnostic });
        console.error('[llm-gateway] provider failure', JSON.stringify(diagnostic));
        if (wantStream && !clientDisconnected && !res.writableEnded && !res.destroyed) {
          safeWriteSse(gatewaySseFrame('error', { error: msg, diagnostic }));
          res.end();
        } else if (!clientDisconnected && !res.headersSent) {
          res.status(502).json({ error: msg, diagnostic });
        }
        queuePermit?.release();
        releaseTrafficStream();
        if (heartbeatTimer) clearInterval(heartbeatTimer);
        req.off('close', onClientClose);
        res.off('close', onClientClose);
        return;
      }
    } else {
      let recoveredViaDiscovery = false;
      if (!finalText && !streamedAnyOutput && !abortController.signal.aborted) {
        const matched = findDiscoveredModelById(requestedModel);
        const category = matched?.primaryCategory ?? 'fast';
        const discOut = await tryDiscoveryOpenAiCompatFailover({
          category,
          excludeIds: [requestedModel],
          messages: sanitizedMessages,
          stream: wantStream,
          signal: abortController.signal,
          onDelta: emitDelta,
          onSwitch: (cand) => {
            fallbackUsed = true;
            activeModel = cand.id;
            activeProvider = cand.provider;
            activeApiKeySlot = `${cand.provider}:discovered`;
            activeStage = `fallback-${cand.provider}`;
            if (wantStream) {
              safeWriteSse(
                gatewaySseFrame('message', {
                  fallback: {
                    fromModel: requestedModel,
                    toModel: cand.id,
                    reason:
                      primaryErr instanceof Error ? primaryErr.message : String(primaryErr),
                  },
                })
              );
            }
          },
        });
        if (discOut) {
          finalText = discOut.text;
          finalReasoning = discOut.reasoning;
          recoveredViaDiscovery = true;
        }
      }
      if (!recoveredViaDiscovery) {
        const diagnostic = buildDiagnostic(primaryErr);
        const msg = diagnostic.upstreamError || 'LLM provider request failed.';
        failChatJob(chatJob.jobId, msg, { model: activeModel, provider: activeProvider, diagnostic });
        console.error('[llm-gateway] provider failure', JSON.stringify(diagnostic));
        if (wantStream && !clientDisconnected && !res.writableEnded && !res.destroyed) {
          safeWriteSse(gatewaySseFrame('error', { error: msg, diagnostic }));
          res.end();
        } else if (!clientDisconnected && !res.headersSent) {
          res.status(502).json({ error: msg, diagnostic });
        }
        queuePermit?.release();
        releaseTrafficStream();
        if (heartbeatTimer) clearInterval(heartbeatTimer);
        req.off('close', onClientClose);
        res.off('close', onClientClose);
        return;
      }
    }
  } finally {
    queuePermit?.release();
    releaseTrafficStream();
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    req.off('close', onClientClose);
    res.off('close', onClientClose);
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
  setBoundedMap(gatewayModelUsage, modelUsageKey, modelUsage, {
    maxEntries: GATEWAY_MODEL_USAGE_MAX_ENTRIES,
    isExpired: (entry) => entry.updatedAt < modelUsage.updatedAt - GATEWAY_MODEL_USAGE_TTL_MS,
  });

  if (finalReasoning && !chatJob.thinking) {
    appendChatJobThinking(chatJob.jobId, finalReasoning);
  }
  completeChatJob(chatJob.jobId, finalText, {
    model: activeModel,
    provider: activeProvider,
    fallbackUsed,
  });

  if (wantStream) {
    if (!clientDisconnected && !res.writableEnded && !res.destroyed) {
      safeWriteSse('data: [DONE]\n\n');
      res.end();
    }
    return;
  }

  if (!clientDisconnected && !res.writableEnded && !res.headersSent) {
    res.status(200).json({
      ok: true,
      jobId,
      resumeToken: chatJob.resumeToken,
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
}
