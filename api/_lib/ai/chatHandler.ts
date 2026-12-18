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
  aiStreamSemaphore,
  isRenderAiOnlyRuntime,
  sendRenderFallback503,
  type SemaphorePermit,
} from '../resourceGuard';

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
    };

    const fastDirectRequested = body.fastDirect === true;
    const requestedModelRaw = typeof body.model === 'string' ? body.model.trim() : '';
    const requestedModelOverride =
      requestedModelRaw &&
      requestedModelRaw !== 'auto' &&
      ALLOWED_GEMINI_MODELS.has(requestedModelRaw as AiModelId)
        ? (requestedModelRaw as AiModelId)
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
    const hasAttachments = attachments.length > 0;
    let rawPrompt = rawPromptInput.trim()
      ? rawPromptInput
      : hasAttachments
        ? body.language === 'en'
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

    if (usingAnyOrchestration && !apiKey && !nvidiaApiKey) {
      aiRuntimeTelemetry.totalErrors += 1;
      aiRuntimeTelemetry.lastError = 'AI_KEYS_MISSING';
      res.status(503).json({
        error:
          body.language === 'en'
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
          body.language === 'en'
            ? 'NVIDIA API key is not configured. Please add NVIDIA_API_KEY or CHATBOTHELPER_API_KEY in Settings > Secrets.'
            : 'کلید NVIDIA_API_KEY یا CHATBOTHELPER_API_KEY در تنظیمات سرور (Settings > Secrets) ثبت نشده است.',
        code: 'NVIDIA_KEY_MISSING',
      });
      return;
    }

    if (!usingNvidia && !usingAnyOrchestration && !apiKey && !nvidiaApiKey) {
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
    let guestSlotReserved = false;
    let guestSlotCommitted = false;
    const rawGuestFp =
      (typeof (body as { guestFingerprint?: unknown }).guestFingerprint === 'string' &&
        (body as { guestFingerprint: string }).guestFingerprint.trim()) ||
      (typeof req.headers['x-guest-fingerprint'] === 'string' &&
        req.headers['x-guest-fingerprint'].trim()) ||
      '';
    if (!isCallerAuthenticated) {
      const reservation = reserveGuestQuestionSlot(req, { fingerprint: rawGuestFp });
      if (!reservation.allowed) {
        try {
          res.setHeader('Set-Cookie', 'pv_guest_ai_used=1; Path=/; Max-Age=31536000; SameSite=Lax');
        } catch {}
        const preferredLang: 'fa' | 'en' = body.language === 'en' ? 'en' : 'fa';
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

    let aiPermit: SemaphorePermit | null = null;
    if (isRenderAiOnlyRuntime()) {
      aiPermit = aiStreamSemaphore.tryAcquire();
      if (!aiPermit) {
        if (guestSlotReserved && !guestSlotCommitted) {
          releaseGuestQuestionSlot(req, rawGuestFp);
        }
        sendRenderFallback503(
          res,
          'RENDER_CAPACITY_LIMIT',
          'Render AI stream capacity reached; falling back to Vercel.',
          {
            activeAiStreams: aiStreamSemaphore.activeCount(),
            maxAiStreams: aiStreamSemaphore.maxCount(),
          }
        );
        return;
      }
    }

    const sse = createChatSseSession(req, res, streamEnabled);
    const { sendSse, stopSseKeepAlive, abortController: requestAbortController } = sse;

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

      const isPersianInput = /[\u0600-\u06FF]/.test(rawPrompt);
      const fallbackLang: 'fa' | 'en' = isPersianInput
        ? 'fa'
        : body.language === 'en'
          ? 'en'
          : 'fa';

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
          const preferredUiLang: 'fa' | 'en' = body.language === 'en' ? 'en' : 'fa';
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
            stopSseKeepAlive();
            res.end();
          } else {
            stopSseKeepAlive();
            res.json(unclearPayload);
          }
          return;
        }

        if (refinedResult.transcribedText) {
          rawPrompt = refinedResult.transcribedText;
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

      const requestedLanguage =
        refinedResult.language === 'fa' || refinedResult.language === 'en'
          ? refinedResult.language
          : body.language === 'fa' || body.language === 'en'
            ? body.language
            : undefined;

      const optimized = buildOptimizedPromptPackage({
        rawPrompt,
        history: historyParsed,
        requestedLanguage,
        pageContext: parsePageContext(body.pageContext),
        contextSnapshot: snapshot,
        skipOptimizer: fastDirectRequested && !audioInput,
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
      });

      if (!optimized.cleanedInput && !hasAttachments) {
        if (sse.isSseStarted()) {
          sendSse('error', {
            error: 'Please enter a clear question to continue.',
            code: 'PROMPT_EMPTY_AFTER_CLEAN',
          });
          res.end();
        } else {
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
          res.end();
        } else {
          res.json(blockedPayload);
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

      const urlContextBlock = urlEngineResult
        ? buildUrlEngineContextForPrompt(urlEngineResult)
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
        stopSseKeepAlive();
        res.end();
      } else {
        stopSseKeepAlive();
        res.json(finalPayload);
      }
    } catch (innerErr: unknown) {
      stopSseKeepAlive();
      const preferredLang: 'fa' | 'en' = body.language === 'en' ? 'en' : 'fa';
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
      if (sse.isSseStarted()) {
        sendSse('error', {
          error: mapped.error,
          code: mapped.code,
          model: mapped.modelUsed,
          debugMeta: errorDebugMeta,
          ...(mapped.retryAfterSec ? { retryAfterSec: mapped.retryAfterSec } : {}),
          detail: mapped.detail,
        });
        res.end();
      } else {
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
      aiPermit?.release();
      if (guestSlotReserved && !guestSlotCommitted) {
        releaseGuestQuestionSlot(req, rawGuestFp);
      }
      stopSseKeepAlive();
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
