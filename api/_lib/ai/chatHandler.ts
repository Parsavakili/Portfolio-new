import type { Request, Response } from 'express';
import {
  AI_DEFAULT_ADMIN_CONFIG,
  buildOptimizedPromptPackage,
  findMatchedBlockedTopic,
  type AiContextSnapshot,
  type AiModelId,
} from '../aiPromptOptimizer';
import { resolveTrustedClientIp } from '../securityHelpers';
import {
  DEFAULT_FAST_CHAT_MODEL_ID,
  isAnyOrchestrationMode,
  isNvidiaModel,
  isOrcaRouterModel,
  resolveStage1FallbackChain,
} from '../modelConfig';
import {
  orderNvidiaKeyPoolByHealth,
  resolveNvidiaApiKeyPool,
} from './nvidiaKeyPool';
import {
  applySlidingHistoryWindow,
  determineScrapeMode,
  evaluateStage1PreFilter,
  isAgenticDocumentFormat,
  shouldEnableGoogleSearch,
  type PromptEngineDebugMeta,
} from '../promptEngine';
import {
  extractDomainFromUrl,
  extractUrlsFromText,
  type ScrapedWebImage,
  type ScrapedWebSource,
} from '../webScraper';
import {
  buildUrlEngineContextForPrompt,
  detectExplicitUrlMediaRequests,
  fetchFeaturedSearchImages,
  fetchLiveWebSearchFallback,
  scrapeUserUrlsViaEngine,
  type LiveWebSearchFallbackResult,
  type UrlScrapeEngineResult,
} from '../webScraperEngine';
import {
  GUEST_AI_QUESTION_LIMIT,
  commitGuestQuestionSlot,
  releaseGuestQuestionSlot,
  reserveGuestQuestionSlot,
} from './guestQuota';
import {
  ALLOWED_GEMINI_MODELS,
  aiRuntimeTelemetry,
  appendFallbackContextBlockToContents,
  isRateLimited,
  mergeWebMediaForMode,
  parseChatHistory,
  parsePageContext,
  resolveConfiguredModel,
} from './geminiConfig';
import {
  buildAttachmentContextSummary,
  parseChatAttachments,
  parseChatAudioInput,
  type ParsedTextAttachment,
} from './attachments';
import { mapGeminiFailureResponse } from './geminiClient';
import {
  refineUserPrompt,
  type RefinedPromptResult,
} from './promptRefiner';
import {
  buildStage2DirectivesAndSystem,
  buildStage2UserContents,
  createChatSseSession,
  parseAcademicPaperConfig,
} from './chatStage2Prep';
import { executeStage2ModelRoute } from './chatExecution';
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
import { getActiveTrafficPolicy } from '../traffic/trafficPolicy';
import {
  aiPriorityQueue,
  TrafficQueueError,
  type PriorityQueuePermit,
} from '../traffic/priorityQueue';
import {
  evaluateTrafficAdmission,
  recordTrafficBusyShed503,
  resolveTrafficClientIdentity,
} from '../traffic/rateLimiter';
import {
  findDiscoveredModelById,
  resolveAutoCategoryModel,
} from './discovery/cache';
import { LLAMA_EXCLUDE_RE } from './discovery/constants';
import { resolveDiscoveryProviderEndpoint } from './discovery/failoverRunner';
import { resolveResponseLanguage } from './responseLanguage';
import { parseScrapeIntent } from './scrape';

/**
 * Server-side Gemini AI assistant handler using @google/genai and
 * admin-controlled model, reasoning level, rate limit, prompt cap,
 * blocked-topic guardrails, and backend prompt optimization.
 */
export interface HandleGeminiAiChatOptions {
  isAuthenticated?: (req: Request) => boolean;
}

export async function handleGeminiAiChat(
  req: Request,
  res: Response,
  getContextSnapshot?: () => AiContextSnapshot,
  options?: HandleGeminiAiChatOptions
): Promise<void> {
  aiRuntimeTelemetry.totalRequests += 1;
  try {
    const snapshot = getContextSnapshot ? getContextSnapshot() : undefined;
    const cfg = {
      ...AI_DEFAULT_ADMIN_CONFIG,
      ...(snapshot?.settings ?? {}),
    };

    if (cfg.aiEnabled === false) {
      res.status(503).json({
        error: 'AI assistant is currently disabled by the site administrator.',
        code: 'AI_DISABLED',
      });
      return;
    }

    const clientIp = resolveTrustedClientIp(req);
    if (isRateLimited(clientIp, cfg.aiRateLimitPer5Min)) {
      aiRuntimeTelemetry.rateLimitedCount += 1;
      res.status(429).json({
        error: 'Too many AI requests right now. Please wait a moment and try again.',
        code: 'AI_RATE_LIMITED',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      prompt?: unknown;
      history?: unknown;
      language?: unknown;
      model?: unknown;
      pageContext?: unknown;
      attachments?: unknown;
      audioInput?: unknown;
      webScrape?: unknown;
      artifactMode?: unknown;
      cuoptSkills?: unknown;
      documentFormat?: unknown;
      academicConfig?: unknown;
      stream?: unknown;
      fastDirect?: unknown;
      clientJobId?: unknown;
    };

    const fastDirectRequested = body.fastDirect === true;
    const requestedModelRaw = typeof body.model === 'string' ? body.model.trim() : '';
    const autoCategoryResolved =
      requestedModelRaw && !LLAMA_EXCLUDE_RE.test(requestedModelRaw)
        ? resolveAutoCategoryModel(requestedModelRaw)
        : null;
    const discoveredModelMatch =
      !autoCategoryResolved &&
      requestedModelRaw &&
      requestedModelRaw !== 'auto' &&
      !LLAMA_EXCLUDE_RE.test(requestedModelRaw)
        ? findDiscoveredModelById(requestedModelRaw)
        : null;
    const resolvedDiscovered = autoCategoryResolved ?? discoveredModelMatch;
    const requestedModelOverride =
      requestedModelRaw &&
      requestedModelRaw !== 'auto' &&
      !LLAMA_EXCLUDE_RE.test(requestedModelRaw) &&
      (ALLOWED_GEMINI_MODELS.has(requestedModelRaw as AiModelId) || Boolean(resolvedDiscovered))
        ? ((resolvedDiscovered?.id ?? requestedModelRaw) as AiModelId)
        : undefined;
    const resolvedBaseModel = requestedModelOverride ?? resolveConfiguredModel(cfg.aiModel);
    let activeModel: AiModelId =
      fastDirectRequested && isAnyOrchestrationMode(resolvedBaseModel)
        ? DEFAULT_FAST_CHAT_MODEL_ID
        : resolvedBaseModel;
    const academicConfig = parseAcademicPaperConfig(body.academicConfig, body.language);

    const parsedAudio = parseChatAudioInput(body.audioInput);
    if (parsedAudio.error) {
      res.status(400).json({
        error: parsedAudio.error,
        code: parsedAudio.code || 'INVALID_AUDIO',
      });
      return;
    }
    const audioInput = parsedAudio.audioInput;

    const webScrapeEnabled = body.webScrape === true;
    const artifactModeEnabled = body.artifactMode === true;
    const explicitDocumentFormat = isAgenticDocumentFormat(body.documentFormat)
      ? body.documentFormat
      : null;
    const streamEnabled = body.stream === true;

    const parsedAttachments = parseChatAttachments(body.attachments);
    if (parsedAttachments.error) {
      res.status(400).json({
        error: parsedAttachments.error,
        code: parsedAttachments.code || 'INVALID_ATTACHMENT',
      });
      return;
    }
    const attachments = parsedAttachments.attachments;

    const rawPromptInput = typeof body.prompt === 'string' ? body.prompt : '';
    const uiLocaleParam = typeof body.language === 'string' ? body.language : undefined;
    const rawHistoryPreview = Array.isArray(body.history)
      ? body.history
          .filter((h): h is { role?: string; text?: string } => Boolean(h && typeof h === 'object'))
          .filter((h) => h.role === 'user' && typeof h.text === 'string')
          .map((h) => h.text as string)
          .slice(-6)
      : [];
    let resolvedTurnLang: 'fa' | 'en' = resolveResponseLanguage({
      userText: rawPromptInput,
      uiLocale: uiLocaleParam,
      recentUserMessages: rawHistoryPreview,
    });
    const hasAttachments = attachments.length > 0;
    let rawPrompt = rawPromptInput.trim()
      ? rawPromptInput
      : hasAttachments
        ? resolvedTurnLang === 'en'
          ? 'Please carefully analyze and explain the attached image or text file.'
          : 'لطفاً تصویر یا فایل متنی پیوست‌شده را با دقت بررسی، تحلیل و توضیح بده.'
        : '';

    if (!rawPrompt.trim() && !audioInput) {
      res.status(400).json({ error: 'Prompt, audio, or attachment is required.', code: 'PROMPT_REQUIRED' });
      return;
    }

    const maxPromptLen = Math.min(3000, Math.max(200, Math.round(cfg.aiMaxPromptLength || 1500)));
    if (rawPrompt.length > maxPromptLen && !audioInput) {
      res.status(400).json({
        error: `Prompt exceeds administrator limit of ${maxPromptLen} characters.`,
        code: 'PROMPT_TOO_LONG',
        maxLength: maxPromptLen,
      });
      return;
    }

    const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
    const nvidiaKeyPool = resolveNvidiaApiKeyPool();
    const orderedNvidiaPool = orderNvidiaKeyPoolByHealth(nvidiaKeyPool);
    const nvidiaApiKey = orderedNvidiaPool[0]?.key ?? '';

    const hasImageAttachments = attachments.some((att) => att.kind === 'image');
    if (fastDirectRequested && activeModel === DEFAULT_FAST_CHAT_MODEL_ID) {
      if (hasImageAttachments) {
        if (nvidiaApiKey) {
          activeModel = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
        } else if (apiKey) {
          activeModel = 'gemini-3.5-flash-lite';
        }
      } else if (!nvidiaApiKey && apiKey) {
        activeModel = 'gemini-3.5-flash-lite';
      }
    }
    const usingAnyOrchestration = isAnyOrchestrationMode(activeModel);
    const usingNvidia = isNvidiaModel(activeModel);
    const activeDiscoveredModel = findDiscoveredModelById(activeModel);
    const usingDiscoveryOpenAiProvider =
      Boolean(activeDiscoveredModel) &&
      activeDiscoveredModel!.provider !== 'gemini' &&
      activeDiscoveredModel!.provider !== 'nvidia';
    const hasDiscoveryProviderKey = Boolean(
      activeDiscoveredModel && resolveDiscoveryProviderEndpoint(activeDiscoveredModel.provider)
    );

    if (usingAnyOrchestration && !apiKey && !nvidiaApiKey) {
      aiRuntimeTelemetry.totalErrors += 1;
      aiRuntimeTelemetry.lastError = 'AI_KEYS_MISSING';
      res.status(503).json({
        error:
          resolvedTurnLang === 'en'
            ? 'Multi-model orchestration requires GEMINI_API_KEY, NVIDIA_API_KEY, or CHATBOTHELPER_API_KEY in Settings > Secrets.'
            : 'برای حالت‌های هوشمند چندمدله حداقل یکی از کلیدهای GEMINI_API_KEY، NVIDIA_API_KEY یا CHATBOTHELPER_API_KEY باید در تنظیمات سرور ثبت شده باشد.',
        code: 'GEMINI_KEY_MISSING',
      });
      return;
    }

    if (usingNvidia && !nvidiaApiKey) {
      aiRuntimeTelemetry.totalErrors += 1;
      aiRuntimeTelemetry.lastError = 'NVIDIA_KEY_MISSING';
      res.status(503).json({
        error:
          resolvedTurnLang === 'en'
            ? 'NVIDIA API key is not configured. Please add NVIDIA_API_KEY or CHATBOTHELPER_API_KEY in Settings > Secrets.'
            : 'کلید NVIDIA_API_KEY یا CHATBOTHELPER_API_KEY در تنظیمات سرور (Settings > Secrets) ثبت نشده است.',
        code: 'NVIDIA_KEY_MISSING',
      });
      return;
    }

    const usingOrcaRouter = isOrcaRouterModel(activeModel);
    const hasOrcaRouterKey = Boolean((process.env.ORCAROUTER_API_KEY ?? '').trim());
    if (
      !usingNvidia &&
      !usingAnyOrchestration &&
      !usingDiscoveryOpenAiProvider &&
      !(usingOrcaRouter && (hasOrcaRouterKey || apiKey || nvidiaApiKey || hasDiscoveryProviderKey)) &&
      !apiKey &&
      !nvidiaApiKey &&
      !hasDiscoveryProviderKey
    ) {
      aiRuntimeTelemetry.totalErrors += 1;
      aiRuntimeTelemetry.lastError = 'GEMINI_KEY_MISSING';
      res.status(503).json({
        error: 'Gemini API key is not configured. Please check Settings > Secrets.',
        code: 'GEMINI_KEY_MISSING',
      });
      return;
    }

    // Enforce strict 1-question guest limit on the server; logged-in users have unlimited access.
    const isCallerAuthenticated = Boolean(options?.isAuthenticated?.(req));
    const trafficIdentity = resolveTrafficClientIdentity(req, {
      isAuthenticated: isCallerAuthenticated,
    });
    const trafficPolicy = getActiveTrafficPolicy();

    // In High-Traffic Saver mode, gently prefer lightweight Gemini model for P2 guests on 'auto'
    if (
      trafficPolicy.mode === 'high-traffic' &&
      trafficIdentity.tier === 'P2' &&
      !requestedModelOverride &&
      apiKey &&
      !hasImageAttachments
    ) {
      activeModel = 'gemini-3.5-flash-lite';
    }

    const isHeavyWorkload =
      usingAnyOrchestration ||
      webScrapeEnabled ||
      Boolean(audioInput) ||
      hasAttachments ||
      activeModel === 'gemini-3.5-flash' ||
      (usingNvidia && !fastDirectRequested);

    const admission = evaluateTrafficAdmission(
      trafficIdentity,
      isHeavyWorkload ? 'heavy' : 'light'
    );
    if (typeof admission.remaining === 'number' && !res.headersSent) {
      res.setHeader('X-RateLimit-Remaining', String(admission.remaining));
    }
    if (!admission.allowed) {
      if (admission.retryAfterSec && !res.headersSent) {
        res.setHeader('Retry-After', String(admission.retryAfterSec));
      }
      const preferredLang: 'fa' | 'en' = resolvedTurnLang;
      if (admission.status === 429) {
        aiRuntimeTelemetry.rateLimitedCount += 1;
      }
      res.status(admission.status ?? 429).json({
        ok: false,
        error:
          preferredLang === 'en'
            ? admission.messageEn || 'Request temporarily limited.'
            : admission.messageFa || 'درخواست شما موقتاً محدود شده است.',
        code: admission.code ?? 'RATE_LIMITED',
        tier: admission.tier,
        ...(admission.retryAfterSec ? { retryAfterSec: admission.retryAfterSec } : {}),
        ...(admission.expiresAt ? { expiresAt: admission.expiresAt } : {}),
        ...(admission.reason ? { reason: admission.reason } : {}),
        messageFa: admission.messageFa,
        messageEn: admission.messageEn,
      });
      return;
    }

    const releaseTrafficStream = () => {
      admission.releaseStream?.();
    };

    // Adaptive RAM & event-loop lag guard on Render (exempts P0 Admin)
    if (isRenderAiOnlyRuntime()) {
      const shedCheck = evaluateAdaptiveLoadShedding({
        tier: trafficIdentity.tier,
        isHeavyOrCrawl: isHeavyWorkload,
      });
      if (shedCheck.shed) {
        releaseTrafficStream();
        const preferredLang: 'fa' | 'en' = resolvedTurnLang;
        if (!res.headersSent) {
          res.setHeader('X-Fallback-Hint', 'vercel');
          res.setHeader('Retry-After', String(shedCheck.retryAfterSec));
        }
        res.status(503).json({
          ok: false,
          error:
            preferredLang === 'en'
              ? shedCheck.messageEn || 'Server under memory pressure.'
              : shedCheck.messageFa || 'فشار حافظه سرور بالاست.',
          code: 'MEMORY_PRESSURE',
          fallback: 'vercel',
          retryAfterSec: shedCheck.retryAfterSec,
          rssMb: shedCheck.rssMb,
          rssPercent: shedCheck.rssPercent,
          eventLoopLagMs: shedCheck.eventLoopLagMs,
          messageFa: shedCheck.messageFa,
          messageEn: shedCheck.messageEn,
        });
        return;
      }
    }

    let guestSlotReserved = false;
    let guestSlotCommitted = false;
    const rawGuestFp =
      (typeof (body as { guestFingerprint?: unknown }).guestFingerprint === 'string' &&
        (body as { guestFingerprint: string }).guestFingerprint.trim()) ||
      (typeof req.headers['x-guest-fingerprint'] === 'string' &&
        req.headers['x-guest-fingerprint'].trim()) ||
      '';
    if (!isCallerAuthenticated && !trafficIdentity.isAdmin) {
      const reservation = reserveGuestQuestionSlot(req, { fingerprint: rawGuestFp });
      if (!reservation.allowed) {
        releaseTrafficStream();
        try {
          res.setHeader('Set-Cookie', 'pv_guest_ai_used=1; Path=/; Max-Age=31536000; SameSite=Lax');
        } catch {}
        const preferredLang: 'fa' | 'en' = resolvedTurnLang;
        res.status(403).json({
          error:
            preferredLang === 'en'
              ? 'You have used your 1 free guest question. Sign in or create a free account for unlimited AI chat and saved history.'
              : 'سقف ۱ سوال رایگان حالت مهمان تکمیل شد. برای پرسیدن سوالات نامحدود و ذخیره تاریخچه چت، وارد حساب کاربری خود شوید یا ثبت‌نام کنید.',
          code: 'GUEST_LIMIT_REACHED',
          guestLimit: GUEST_AI_QUESTION_LIMIT,
          guestUsed: reservation.used,
          guestRemaining: 0,
        });
        return;
      }
      guestSlotReserved = true;
    }

    const rawClientJobId =
      body.clientJobId ??
      (Array.isArray(req.headers['x-chat-job-id'])
        ? req.headers['x-chat-job-id'][0]
        : req.headers['x-chat-job-id']);
    const chatJob = createChatJob(rawClientJobId);
    if (!res.headersSent) {
      res.setHeader('X-Chat-Job-Id', chatJob.jobId);
      res.setHeader('X-Chat-Resume-Token', chatJob.resumeToken);
    }

    let queuePermit: PriorityQueuePermit | null = null;
    const sse = createChatSseSession(req, res, streamEnabled, {
      abortController: chatJob.abortController,
      detachedOnClientDisconnect: true,
      jobId: chatJob.jobId,
      resumeToken: chatJob.resumeToken,
      onEvent: (event, payload) => {
        if (!payload || typeof payload !== 'object') return;
        const data = payload as Record<string, unknown>;
        if (event === 'delta') {
          if (typeof data.text === 'string' && data.text) {
            appendChatJobDelta(chatJob.jobId, data.text);
          }
          if (typeof data.thinking === 'string' && data.thinking) {
            appendChatJobThinking(chatJob.jobId, data.thinking);
          } else if (typeof data.reasoning === 'string' && data.reasoning) {
            appendChatJobThinking(chatJob.jobId, data.reasoning);
          }
        } else if (event === 'queue') {
          if (
            typeof data.queuePosition === 'number' &&
            typeof data.estimatedWaitSec === 'number'
          ) {
            setChatJobQueued(chatJob.jobId, data.queuePosition, data.estimatedWaitSec);
          }
        } else if (event === 'stage') {
          if (typeof data.phase === 'string') {
            mergeChatJobMetadata(chatJob.jobId, { stage: data.phase });
          }
        } else if (event === 'refined') {
          mergeChatJobMetadata(chatJob.jobId, {
            intent: typeof data.intent === 'string' ? data.intent : undefined,
            refinedPrompt: typeof data.refinedPrompt === 'string' ? data.refinedPrompt : undefined,
            transcribedText: typeof data.transcribedText === 'string' ? data.transcribedText : undefined,
            debugMeta: data.debugMeta,
          });
        } else if (event === 'orchestration') {
          mergeChatJobMetadata(chatJob.jobId, { orchestrationData: data });
        } else if (event === 'media') {
          mergeChatJobMetadata(chatJob.jobId, { webMedia: data });
        } else if (event === 'done') {
          const debugMetaObj =
            data.debugMeta && typeof data.debugMeta === 'object'
              ? (data.debugMeta as { reasoningContent?: unknown })
              : null;
          if (
            debugMetaObj &&
            typeof debugMetaObj.reasoningContent === 'string' &&
            debugMetaObj.reasoningContent &&
            !chatJob.thinking
          ) {
            appendChatJobThinking(chatJob.jobId, debugMetaObj.reasoningContent);
          }
          completeChatJob(
            chatJob.jobId,
            typeof data.reply === 'string' ? data.reply : undefined,
            {
              model: typeof data.model === 'string' ? data.model : undefined,
              intent: typeof data.intent === 'string' ? data.intent : undefined,
              refinedPrompt: typeof data.refinedPrompt === 'string' ? data.refinedPrompt : undefined,
              debugMeta: data.debugMeta,
              webMedia: data.webMedia,
              orchestrationData: data.orchestrationData,
              transcribedText: typeof data.transcribedText === 'string' ? data.transcribedText : undefined,
              guestRemaining: typeof data.guestRemaining === 'number' ? data.guestRemaining : undefined,
              guestLimit: typeof data.guestLimit === 'number' ? data.guestLimit : undefined,
              unlimited: typeof data.unlimited === 'boolean' ? data.unlimited : undefined,
              webScrapeUsed: typeof data.webScrapeUsed === 'boolean' ? data.webScrapeUsed : undefined,
              audioUnintelligible:
                typeof data.audioUnintelligible === 'boolean' ? data.audioUnintelligible : undefined,
              blocked: typeof data.blocked === 'boolean' ? data.blocked : undefined,
              targetLanguage: typeof data.targetLanguage === 'string' ? data.targetLanguage : undefined,
            }
          );
        } else if (event === 'error') {
          failChatJob(
            chatJob.jobId,
            typeof data.error === 'string' ? data.error : 'Generation failed.',
            {
              errorCode: typeof data.code === 'string' ? data.code : undefined,
              model: typeof data.model === 'string' ? data.model : undefined,
              debugMeta: data.debugMeta,
              retryAfterSec: typeof data.retryAfterSec === 'number' ? data.retryAfterSec : undefined,
            }
          );
        }
      },
    });
    const { sendSse, stopSseKeepAlive, endSse, abortController: requestAbortController } = sse;

    // Acquire priority execution slot; disconnect BEFORE acquiring removes job from queue cleanly.
    // Once acquired, existing 10-minute detached background completion takes over!
    const preAcquireAbort = new AbortController();
    const onPreAcquireDisconnect = () => {
      if (!preAcquireAbort.signal.aborted) preAcquireAbort.abort();
    };
    const onJobExplicitCancel = () => {
      if (!preAcquireAbort.signal.aborted) preAcquireAbort.abort();
    };
    req.on('aborted', onPreAcquireDisconnect);
    res.on('close', onPreAcquireDisconnect);
    chatJob.abortController.signal.addEventListener('abort', onJobExplicitCancel, { once: true });

    try {
      queuePermit = await aiPriorityQueue.enqueue({
        jobId: chatJob.jobId,
        tier: trafficIdentity.tier,
        maskedClient: trafficIdentity.maskedClient,
        modelOrMode: activeModel,
        preAcquireAbortSignal: preAcquireAbort.signal,
        onActiveCancel: () => {
          cancelChatJob(chatJob.jobId);
        },
        onPositionChange: (queuePosition, estimatedWaitSec) => {
          setChatJobQueued(chatJob.jobId, queuePosition, estimatedWaitSec);
          sendSse('queue', {
            status: 'queued',
            jobId: chatJob.jobId,
            queuePosition,
            estimatedWaitSec,
          });
          sendSse('stage', {
            phase: 'queued',
            queuePosition,
            estimatedWaitSec,
          });
        },
      });
    } catch (queueErr) {
      req.off('aborted', onPreAcquireDisconnect);
      res.off('close', onPreAcquireDisconnect);
      chatJob.abortController.signal.removeEventListener('abort', onJobExplicitCancel);
      releaseTrafficStream();
      if (guestSlotReserved && !guestSlotCommitted) {
        releaseGuestQuestionSlot(req, rawGuestFp);
      }
      sse.cleanup();

      if (queueErr instanceof TrafficQueueError) {
        if (queueErr.code === 'QUEUE_ABORTED') {
          cancelChatJob(chatJob.jobId);
          endSse();
          return;
        }
        recordTrafficBusyShed503();
        const preferredLang: 'fa' | 'en' = resolvedTurnLang;
        const busyMsg = preferredLang === 'en' ? queueErr.messageEn : queueErr.messageFa;
        failChatJob(chatJob.jobId, busyMsg, {
          errorCode: 'SERVER_BUSY',
          retryAfterSec: queueErr.retryAfterSec,
        });
        if (sse.isSseStarted()) {
          sendSse('error', {
            error: busyMsg,
            code: 'SERVER_BUSY',
            retryAfterSec: queueErr.retryAfterSec,
            queueLength: queueErr.queueLength,
            messageFa: queueErr.messageFa,
            messageEn: queueErr.messageEn,
          });
          endSse();
        } else if (!res.headersSent) {
          res.setHeader('Retry-After', String(queueErr.retryAfterSec));
          if (isRenderAiOnlyRuntime()) {
            res.setHeader('X-Fallback-Hint', 'vercel');
          }
          res.status(503).json({
            ok: false,
            error: busyMsg,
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
      req.off('aborted', onPreAcquireDisconnect);
      res.off('close', onPreAcquireDisconnect);
      chatJob.abortController.signal.removeEventListener('abort', onJobExplicitCancel);
    }

    markChatJobRunning(chatJob.jobId);

    // SSE session initialized prior to priority queue acquisition above.

    try {
      const rawHistoryParsed = parseChatHistory(body.history, Math.max(8, cfg.aiMaxHistoryTurns || 8));
      // Strict sliding-window quota protection: cap Stage 2 history at last 8 messages
      const historyParsed = applySlidingHistoryWindow(rawHistoryParsed, {
        maxTurns: 8,
        maxCharsPerTurn: 900,
        maxTotalChars: 4400,
      });
      const attachmentSummary = buildAttachmentContextSummary(attachments);
      let directUrls = extractUrlsFromText(rawPrompt, 3);
      let searchDecision = shouldEnableGoogleSearch({
        rawPrompt,
        webScrapeEnabled,
      });

      const stage1Decision = evaluateStage1PreFilter({
        rawPrompt,
        history: historyParsed,
        hasAttachments,
        webScrapeEnabled,
        directUrlsCount: directUrls.length,
        audioInput,
      });

      const historyUserMessages = historyParsed
        .filter((h) => h.role === 'user')
        .map((h) => h.text);
      resolvedTurnLang = resolveResponseLanguage({
        userText: rawPrompt,
        uiLocale: uiLocaleParam,
        recentUserMessages: historyUserMessages,
      });
      const fallbackLang: 'fa' | 'en' = resolvedTurnLang;

      const initialScrapeMode = determineScrapeMode({
        rawPrompt,
        directUrlsCount: directUrls.length,
        webScrapeEnabled,
      });

      let refinedResult: RefinedPromptResult = {
        status: 'bypassed_local',
        intent: initialScrapeMode !== 'none' ? 'general' : 'chitchat',
        complexity: 'low',
        language: fallbackLang,
        domain: initialScrapeMode !== 'none' ? 'web_search' : 'general',
        assignedPersona: 'Helpful Bilingual Technical Assistant',
        needsRefinement: false,
        needsWebSearch:
          initialScrapeMode === 'google_search_only' || initialScrapeMode === 'url_plus_search',
        scrapeMode: initialScrapeMode,
        searchQueries: [],
        imageQueries: [],
        expectedFormat: 'Direct concise Markdown',
        refinedPrompt: rawPrompt,
        compiledPrompt: rawPrompt,
        stage1Model: 'local-pre-router',
        latencyMs: 0,
      };

      const bypassStage1ForFastDirect = fastDirectRequested && !audioInput;
      if (stage1Decision.shouldRunStage1 && Boolean(apiKey) && !bypassStage1ForFastDirect) {
        sendSse('stage', { phase: 'refining' });
        refinedResult = await refineUserPrompt(
          apiKey,
          activeModel,
          rawPrompt,
          historyParsed,
          attachmentSummary,
          audioInput,
          webScrapeEnabled,
          requestAbortController.signal
        );

        // If audio was silent or unintelligible, politely ask to repeat without wasting Stage 2 or guest quota
        if (audioInput && (refinedResult.audioUnintelligible || !refinedResult.transcribedText?.trim())) {
          const preferredUiLang: 'fa' | 'en' = resolvedTurnLang;
          const unclearReply =
            preferredUiLang === 'en'
              ? 'Your voice message sounded silent or unclear. Please try recording again clearly.'
              : 'پیام صوتی شما واضح نبود یا سکوت بود. لطفاً دوباره و کمی واضح‌تر پیام صوتی خود را ضبط کنید.';
          const unclearDebugMeta: PromptEngineDebugMeta = {
            status: refinedResult.status,
            intent: refinedResult.intent,
            complexity: refinedResult.complexity,
            language: preferredUiLang,
            domain: refinedResult.domain,
            assignedPersona: refinedResult.assignedPersona,
            needsRefinement: false,
            needsWebSearch: false,
            scrapeMode: 'none',
            searchQueries: [],
            imageQueries: [],
            expectedFormat: refinedResult.expectedFormat,
            compiledPrompt: '',
            transcribedText: '',
            stage1Model: refinedResult.stage1Model,
            stage2Model: 'skipped',
            latencyMs: refinedResult.latencyMs,
          };
          const unclearPayload = {
            ok: true,
            reply: unclearReply,
            model: activeModel,
            intent: 'general',
            targetLanguage: preferredUiLang,
            audioUnintelligible: true,
            transcribedText: '',
            debugMeta: unclearDebugMeta,
            unlimited: isCallerAuthenticated,
            ...(isCallerAuthenticated
              ? {}
              : {
                  guestLimit: GUEST_AI_QUESTION_LIMIT,
                  guestRemaining: GUEST_AI_QUESTION_LIMIT,
                }),
          };
          if (streamEnabled) {
            sendSse('delta', { text: unclearReply });
            sendSse('done', unclearPayload);
            endSse();
          } else {
            completeChatJob(chatJob.jobId, unclearReply, {
              model: activeModel,
              intent: 'general',
              targetLanguage: preferredUiLang,
              audioUnintelligible: true,
              transcribedText: '',
              debugMeta: unclearDebugMeta,
              unlimited: isCallerAuthenticated,
              ...(isCallerAuthenticated
                ? {}
                : {
                    guestLimit: GUEST_AI_QUESTION_LIMIT,
                    guestRemaining: GUEST_AI_QUESTION_LIMIT,
                  }),
            });
            stopSseKeepAlive();
            if (!sse.isClientDisconnected() && !res.writableEnded) {
              res.json({
                ...unclearPayload,
                jobId: chatJob.jobId,
                resumeToken: chatJob.resumeToken,
              });
            }
          }
          return;
        }

        if (refinedResult.transcribedText) {
          rawPrompt = refinedResult.transcribedText;
          resolvedTurnLang = resolveResponseLanguage({
            userText: rawPrompt,
            uiLocale: uiLocaleParam,
            recentUserMessages: historyUserMessages,
          });
          directUrls = extractUrlsFromText(rawPrompt, 3);
        }

        searchDecision = shouldEnableGoogleSearch({
          rawPrompt,
          webScrapeEnabled,
          stage1NeedsWebSearch: refinedResult.needsWebSearch,
        });

        sendSse('refined', {
          intent: refinedResult.intent,
          ...(refinedResult.needsRefinement && refinedResult.refinedPrompt
            ? { refinedPrompt: refinedResult.refinedPrompt }
            : {}),
          ...(refinedResult.transcribedText
            ? { transcribedText: refinedResult.transcribedText }
            : {}),
          debugMeta: {
            status: refinedResult.status,
            intent: refinedResult.intent,
            complexity: refinedResult.complexity,
            language: refinedResult.language,
            domain: refinedResult.domain,
            assignedPersona: refinedResult.assignedPersona,
            needsRefinement: refinedResult.needsRefinement,
            needsWebSearch: refinedResult.needsWebSearch || searchDecision.enabled,
            scrapeMode: refinedResult.scrapeMode,
            searchQueries: refinedResult.searchQueries,
            imageQueries: refinedResult.imageQueries,
            expectedFormat: refinedResult.expectedFormat,
            compiledPrompt: refinedResult.compiledPrompt,
            transcribedText: refinedResult.transcribedText,
            stage1Model: refinedResult.stage1Model,
            stage2Model: activeModel,
            latencyMs: refinedResult.latencyMs,
          } satisfies PromptEngineDebugMeta,
        });
      }

      const activeScrapeMode = determineScrapeMode({
        rawPrompt,
        directUrlsCount: directUrls.length,
        webScrapeEnabled,
        stage1NeedsWebSearch: refinedResult.needsWebSearch || searchDecision.enabled,
        stage1ScrapeMode: refinedResult.scrapeMode,
        searchQueries: refinedResult.searchQueries,
      });

      const requestedLanguage: 'fa' | 'en' = resolveResponseLanguage({
        userText: rawPrompt,
        uiLocale:
          refinedResult.language === 'fa' || refinedResult.language === 'en'
            ? refinedResult.language
            : uiLocaleParam,
        recentUserMessages: historyUserMessages,
      });

      const hasCuoptSkillsInput =
        Array.isArray(body.cuoptSkills) && body.cuoptSkills.length > 0;
      const isLeanFastPath =
        fastDirectRequested &&
        !webScrapeEnabled &&
        !artifactModeEnabled &&
        !explicitDocumentFormat &&
        !hasCuoptSkillsInput &&
        !hasAttachments &&
        !audioInput &&
        !usingAnyOrchestration &&
        activeScrapeMode === 'none';

      const optimized = buildOptimizedPromptPackage({
        rawPrompt,
        history: historyParsed,
        requestedLanguage,
        pageContext: parsePageContext(body.pageContext),
        contextSnapshot: snapshot,
        skipOptimizer: fastDirectRequested && !audioInput,
        leanFastPath: isLeanFastPath,
      });

      const {
        artifactDecision,
        activeCuoptSkills,
        documentIntent,
        systemInstructionWithDate,
      } = buildStage2DirectivesAndSystem({
        rawPrompt,
        refinedResult,
        activeScrapeMode,
        targetLanguage: optimized.targetLanguage,
        optimizedSystemInstruction: optimized.systemInstruction,
        artifactModeEnabled,
        explicitDocumentFormat,
        cuoptSkillsInput: body.cuoptSkills,
        leanFastPath: isLeanFastPath,
      });

      if (!optimized.cleanedInput && !hasAttachments) {
        failChatJob(chatJob.jobId, 'Please enter a clear question to continue.', {
          errorCode: 'PROMPT_EMPTY_AFTER_CLEAN',
        });
        if (sse.isSseStarted()) {
          sendSse('error', {
            error: 'Please enter a clear question to continue.',
            code: 'PROMPT_EMPTY_AFTER_CLEAN',
          });
          endSse();
        } else if (!sse.isClientDisconnected() && !res.writableEnded) {
          res.status(400).json({
            error: 'Please enter a clear question to continue.',
            code: 'PROMPT_EMPTY_AFTER_CLEAN',
          });
        }
        return;
      }

      const combinedTextForPolicy = [
        optimized.cleanedInput,
        refinedResult.promptSpec?.objective ?? '',
        ...attachments
          .filter((a): a is ParsedTextAttachment => a.kind === 'text')
          .map((a) => a.textContent.slice(0, 4000)),
      ].join('\n');

      const matchedBlocked = findMatchedBlockedTopic(
        combinedTextForPolicy,
        cfg.aiBlockedTopics
      );
      if (matchedBlocked) {
        aiRuntimeTelemetry.blockedCount += 1;
        if (guestSlotReserved && !guestSlotCommitted) {
          commitGuestQuestionSlot(req, { fingerprint: rawGuestFp });
          try {
            res.setHeader('Set-Cookie', 'pv_guest_ai_used=1; Path=/; Max-Age=31536000; SameSite=Lax');
          } catch {}
          guestSlotCommitted = true;
        }
        const declineReply =
          optimized.targetLanguage === 'fa'
            ? 'این موضوع توسط مدیر سایت محدود شده است. خوشحال می‌شم درباره مفاهیم علمی، مقالات وبلاگ یا پروژه‌های مهندسی پارسا وکیلی راهنماییت کنم.'
            : 'This topic is restricted by the site administrator. Feel free to ask about science & engineering concepts, blog articles, or Parsa Vakili’s work instead.';
        const blockedPayload = {
          ok: true,
          blocked: true,
          reply: declineReply,
          model: activeModel,
          intent: 'general',
          targetLanguage: optimized.targetLanguage,
          optimizerApplied: optimized.optimizerApplied,
          unlimited: isCallerAuthenticated,
          ...(isCallerAuthenticated
            ? {}
            : {
                guestLimit: GUEST_AI_QUESTION_LIMIT,
                guestRemaining: 0,
              }),
        };
        if (streamEnabled) {
          sendSse('delta', { text: declineReply });
          sendSse('done', blockedPayload);
          endSse();
        } else {
          completeChatJob(chatJob.jobId, declineReply, {
            blocked: true,
            model: activeModel,
            intent: 'general',
            targetLanguage: optimized.targetLanguage,
            unlimited: isCallerAuthenticated,
            ...(isCallerAuthenticated
              ? {}
              : {
                  guestLimit: GUEST_AI_QUESTION_LIMIT,
                  guestRemaining: 0,
                }),
          });
          if (!sse.isClientDisconnected() && !res.writableEnded) {
            res.json({
              ...blockedPayload,
              jobId: chatJob.jobId,
              resumeToken: chatJob.resumeToken,
            });
          }
        }
        return;
      }

      let urlEngineResult: UrlScrapeEngineResult | null = null;
      if (
        (activeScrapeMode === 'url_extract_only' || activeScrapeMode === 'url_plus_search') &&
        directUrls.length > 0
      ) {
        const previewDomains = Array.from(
          new Set(directUrls.map((u) => extractDomainFromUrl(u)).filter(Boolean))
        ).slice(0, 3);
        sendSse('stage', {
          phase: 'scraping',
          domains: previewDomains,
          count: directUrls.length,
        });

        const explicitMedia = detectExplicitUrlMediaRequests(rawPrompt);
        urlEngineResult = await scrapeUserUrlsViaEngine(directUrls, explicitMedia);

        const interimMedia = mergeWebMediaForMode({
          scrapeMode: activeScrapeMode,
          urlResult: urlEngineResult,
          groundingSources: [],
        });
        if (
          interimMedia.sources.length > 0 ||
          interimMedia.images.length > 0 ||
          interimMedia.videos.length > 0 ||
          interimMedia.links.length > 0
        ) {
          sendSse('media', interimMedia);
        }
      } else if (activeScrapeMode === 'google_search_only') {
        sendSse('stage', { phase: 'searching' });
      }

      const restrictedSiteQueries = (urlEngineResult?.restrictedHostnames ?? []).map(
        (host) => `site:${host}`
      );
      const effectiveSearchQueries = Array.from(
        new Set([...refinedResult.searchQueries, ...restrictedSiteQueries])
      ).slice(0, 4);

      const shouldAttachGeminiGoogleSearch =
        activeScrapeMode === 'google_search_only' ||
        activeScrapeMode === 'url_plus_search' ||
        restrictedSiteQueries.length > 0;

      const scrapeIntent =
        activeScrapeMode === 'url_extract_only' || activeScrapeMode === 'url_plus_search'
          ? parseScrapeIntent(rawPrompt)
          : null;

      const urlContextBlock = urlEngineResult
        ? buildUrlEngineContextForPrompt(urlEngineResult, {
            userText: rawPrompt,
            intent: scrapeIntent ?? parseScrapeIntent(rawPrompt),
            targetLang: optimized.targetLanguage,
          })
        : '';

      const stage2Contents = buildStage2UserContents({
        baseContents: optimized.contents,
        shouldAttachGeminiGoogleSearch,
        effectiveSearchQueries,
        urlContextBlock,
        refinedResult,
        rawPrompt,
        cleanedInput: optimized.cleanedInput,
        attachments,
        targetLanguage: optimized.targetLanguage,
      });

      sendSse('stage', { phase: 'answering' });

      const shouldFetchFeaturedImages =
        refinedResult.intent !== 'chitchat' &&
        (activeScrapeMode === 'google_search_only' ||
          (activeScrapeMode === 'url_plus_search' && (urlEngineResult?.images.length ?? 0) === 0));

      const featuredImagesPromise = shouldFetchFeaturedImages
        ? fetchFeaturedSearchImages({
            imageQueries: refinedResult.imageQueries,
            searchQueries:
              effectiveSearchQueries.length > 0
                ? effectiveSearchQueries
                : [optimized.cleanedInput || rawPrompt],
            userPrompt: rawPrompt,
            compiledPrompt: refinedResult.compiledPrompt,
            domain: refinedResult.domain,
            preferredLang: optimized.targetLanguage,
            timeoutMs: 2500,
          }).catch(() => [] as ScrapedWebImage[])
        : Promise.resolve([] as ScrapedWebImage[]);

      const handleSearchToolFallback = shouldAttachGeminiGoogleSearch
        ? async (): Promise<LiveWebSearchFallbackResult | null> => {
            sendSse('stage', { phase: 'searching' });
            const queriesForFallback =
              effectiveSearchQueries.length > 0
                ? effectiveSearchQueries
                : [optimized.cleanedInput || rawPrompt];
            const fb = await fetchLiveWebSearchFallback(
              queriesForFallback,
              optimized.targetLanguage,
              2500
            );
            if (fb.sources.length > 0) {
              const interimFallbackMedia = mergeWebMediaForMode({
                scrapeMode: activeScrapeMode,
                urlResult: urlEngineResult,
                groundingSources: fb.sources,
              });
              if (interimFallbackMedia.sources.length > 0) {
                sendSse('media', interimFallbackMedia);
              }
            }
            sendSse('stage', { phase: 'answering' });
            return fb;
          }
        : undefined;

      let nvidiaPreSearchSources: ScrapedWebSource[] = [];
      let nvidiaContents = stage2Contents;
      if (
        (usingNvidia || (usingAnyOrchestration && !apiKey)) &&
        shouldAttachGeminiGoogleSearch &&
        handleSearchToolFallback
      ) {
        const fb = await handleSearchToolFallback().catch(() => null);
        if (fb) {
          if (fb.contextBlock) {
            nvidiaContents = appendFallbackContextBlockToContents(nvidiaContents, fb.contextBlock);
          }
          if (fb.sources.length > 0) {
            nvidiaPreSearchSources = fb.sources;
          }
        }
      }

      const decisionContextText = [
        urlContextBlock,
        ...historyParsed.map((h) => `${h.role}: ${h.text}`),
      ]
        .filter(Boolean)
        .join('\n\n');

      const result = await executeStage2ModelRoute({
        activeModel,
        requestedModelOverride,
        fastDirect: fastDirectRequested,
        apiKey,
        nvidiaApiKey,
        nvidiaKeyPool,
        rawPrompt,
        cleanedInput: optimized.cleanedInput,
        refinedResult,
        systemInstructionWithDate,
        stage2Contents,
        nvidiaContents,
        nvidiaPreSearchSources,
        shouldAttachGeminiGoogleSearch,
        hasImageAttachments,
        thinkingLevel: cfg.aiThinkingLevel,
        targetLanguage: optimized.targetLanguage,
        activeCuoptSkills,
        artifactEnabled: artifactDecision.enabled,
        documentFormat: documentIntent.format,
        academicConfig,
        decisionContextText,
        streamEnabled,
        abortSignal: requestAbortController.signal,
        sendSse,
        handleSearchToolFallback,
      });

      const finalReply =
        result.text ||
        (optimized.targetLanguage === 'fa'
          ? 'پاسخی دریافت نشد. لطفاً سوالت رو کمی واضح‌تر بپرس.'
          : 'No response was generated. Please try rephrasing your question.');

      const featuredImages = await featuredImagesPromise;

      const finalWebMedia =
        activeScrapeMode !== 'none' || result.groundingSources.length > 0 || featuredImages.length > 0
          ? mergeWebMediaForMode({
              scrapeMode: activeScrapeMode,
              urlResult: urlEngineResult,
              groundingSources: result.groundingSources,
              featuredImages,
              replyText: finalReply,
            })
          : undefined;

      if (
        finalWebMedia &&
        (finalWebMedia.sources.length > 0 ||
          finalWebMedia.images.length > 0 ||
          finalWebMedia.videos.length > 0 ||
          finalWebMedia.links.length > 0)
      ) {
        sendSse('media', finalWebMedia);
      }

      if (guestSlotReserved && !guestSlotCommitted) {
        commitGuestQuestionSlot(req, { fingerprint: rawGuestFp });
        try {
          res.setHeader('Set-Cookie', 'pv_guest_ai_used=1; Path=/; Max-Age=31536000; SameSite=Lax');
        } catch {}
        guestSlotCommitted = true;
      }

      const finalStage2Model = result.modelUsed || activeModel;
      aiRuntimeTelemetry.totalSuccess += 1;
      aiRuntimeTelemetry.lastModelUsed = finalStage2Model;
      aiRuntimeTelemetry.lastLatencyMs = result.latencyMs;
      aiRuntimeTelemetry.lastError = null;
      aiRuntimeTelemetry.lastResponseAt = new Date().toISOString();

      const debugMeta: PromptEngineDebugMeta = {
        status: refinedResult.status,
        intent: refinedResult.intent,
        complexity: refinedResult.complexity,
        language: optimized.targetLanguage,
        domain: refinedResult.domain,
        assignedPersona: refinedResult.assignedPersona,
        needsRefinement: refinedResult.needsRefinement,
        needsWebSearch: shouldAttachGeminiGoogleSearch,
        scrapeMode: activeScrapeMode,
        searchQueries: effectiveSearchQueries,
        imageQueries: refinedResult.imageQueries,
        expectedFormat: refinedResult.expectedFormat,
        compiledPrompt: refinedResult.compiledPrompt || rawPrompt,
        ...(refinedResult.transcribedText ? { transcribedText: refinedResult.transcribedText } : {}),
        stage1Model: refinedResult.stage1Model,
        stage2Model: finalStage2Model,
        attemptedModels: result.attemptedModels,
        ...(result.reasoningContent ? { reasoningContent: result.reasoningContent } : {}),
        ...(result.orchestrationSteps && result.orchestrationSteps.length > 0
          ? { orchestrationSteps: result.orchestrationSteps }
          : {}),
        ...(result.orchestrationData ? { orchestrationData: result.orchestrationData } : {}),
        latencyMs: refinedResult.latencyMs,
      };

      const finalPayload = {
        ok: true,
        reply: finalReply,
        model: finalStage2Model,
        intent: refinedResult.intent,
        targetLanguage: optimized.targetLanguage,
        optimizerApplied: optimized.optimizerApplied,
        needsRefinement: refinedResult.needsRefinement,
        refinedPrompt: refinedResult.needsRefinement ? refinedResult.refinedPrompt : undefined,
        refinedPromptSpec: refinedResult.needsRefinement ? refinedResult.promptSpec : undefined,
        debugMeta,
        ...(result.orchestrationData ? { orchestrationData: result.orchestrationData } : {}),
        webScrapeUsed: activeScrapeMode !== 'none',
        transcribedText: refinedResult.transcribedText,
        unlimited: isCallerAuthenticated,
        ...(isCallerAuthenticated
          ? {}
          : {
              guestLimit: GUEST_AI_QUESTION_LIMIT,
              guestRemaining: 0,
            }),
        ...(finalWebMedia &&
        (finalWebMedia.sources.length > 0 ||
          finalWebMedia.images.length > 0 ||
          finalWebMedia.videos.length > 0 ||
          finalWebMedia.links.length > 0)
          ? { webMedia: finalWebMedia }
          : {}),
      };

      if (streamEnabled) {
        sendSse('done', finalPayload);
        endSse();
      } else {
        if (result.reasoningContent && !chatJob.thinking) {
          appendChatJobThinking(chatJob.jobId, result.reasoningContent);
        }
        completeChatJob(chatJob.jobId, finalReply, {
          model: finalStage2Model,
          intent: refinedResult.intent,
          targetLanguage: optimized.targetLanguage,
          refinedPrompt: refinedResult.needsRefinement ? refinedResult.refinedPrompt : undefined,
          debugMeta,
          orchestrationData: result.orchestrationData,
          webScrapeUsed: activeScrapeMode !== 'none',
          transcribedText: refinedResult.transcribedText,
          unlimited: isCallerAuthenticated,
          ...(isCallerAuthenticated
            ? {}
            : {
                guestLimit: GUEST_AI_QUESTION_LIMIT,
                guestRemaining: 0,
              }),
          ...(finalWebMedia &&
          (finalWebMedia.sources.length > 0 ||
            finalWebMedia.images.length > 0 ||
            finalWebMedia.videos.length > 0 ||
            finalWebMedia.links.length > 0)
            ? { webMedia: finalWebMedia }
            : {}),
        });
        stopSseKeepAlive();
        if (!sse.isClientDisconnected() && !res.writableEnded) {
          res.json({
            ...finalPayload,
            jobId: chatJob.jobId,
            resumeToken: chatJob.resumeToken,
          });
        }
      }
    } catch (innerErr: unknown) {
      stopSseKeepAlive();
      if (chatJob.abortController.signal.aborted || chatJob.status === 'cancelled') {
        cancelChatJob(chatJob.jobId);
        endSse();
        return;
      }
      const preferredLang: 'fa' | 'en' = resolvedTurnLang;
      const mapped = mapGeminiFailureResponse(innerErr, preferredLang, activeModel);
      console.error(
        `[ai/chat] upstream failure (${mapped.code}, model=${mapped.modelUsed}):`,
        mapped.detail
      );
      aiRuntimeTelemetry.totalErrors += 1;
      aiRuntimeTelemetry.lastError = mapped.code;
      aiRuntimeTelemetry.lastModelUsed = mapped.modelUsed;
      const errorDebugMeta: PromptEngineDebugMeta = {
        status: 'fallback',
        intent: 'error',
        complexity: 'low',
        language: preferredLang,
        domain: 'diagnostics',
        assignedPersona: 'System Diagnostics',
        needsRefinement: false,
        needsWebSearch: webScrapeEnabled,
        scrapeMode: webScrapeEnabled ? 'google_search_only' : 'none',
        searchQueries: [],
        expectedFormat: 'Error diagnostics',
        compiledPrompt: rawPrompt,
        stage1Model: resolveStage1FallbackChain(Boolean(audioInput))[0],
        stage2Model: mapped.modelUsed,
        attemptedModels: mapped.attemptedModels,
        errorCode: mapped.code,
        errorDetail: mapped.detail,
        latencyMs: 0,
      };
      failChatJob(chatJob.jobId, mapped.error, {
        errorCode: mapped.code,
        model: mapped.modelUsed,
        debugMeta: errorDebugMeta,
        ...(mapped.retryAfterSec ? { retryAfterSec: mapped.retryAfterSec } : {}),
      });
      if (sse.isSseStarted()) {
        sendSse('error', {
          error: mapped.error,
          code: mapped.code,
          model: mapped.modelUsed,
          debugMeta: errorDebugMeta,
          ...(mapped.retryAfterSec ? { retryAfterSec: mapped.retryAfterSec } : {}),
          detail: mapped.detail,
        });
        endSse();
      } else if (!sse.isClientDisconnected() && !res.writableEnded && !res.headersSent) {
        if (mapped.retryAfterSec) {
          res.setHeader('Retry-After', String(mapped.retryAfterSec));
        }
        res.status(mapped.status).json({
          error: mapped.error,
          code: mapped.code,
          model: mapped.modelUsed,
          debugMeta: errorDebugMeta,
          ...(mapped.retryAfterSec ? { retryAfterSec: mapped.retryAfterSec } : {}),
          detail: mapped.detail,
        });
      }
    } finally {
      queuePermit?.release();
      releaseTrafficStream();
      if (guestSlotReserved && !guestSlotCommitted) {
        releaseGuestQuestionSlot(req, rawGuestFp);
      }
      sse.cleanup();
    }
  } catch (err: unknown) {
    const mapped = mapGeminiFailureResponse(err);
    aiRuntimeTelemetry.totalErrors += 1;
    aiRuntimeTelemetry.lastError = mapped.code;
    if (!res.headersSent) {
      res.status(mapped.status).json({
        error: mapped.error,
        code: mapped.code,
        ...(mapped.detail ? { detail: mapped.detail } : {}),
      });
    } else if (!res.writableEnded) {
      res.end();
    }
  }
}
