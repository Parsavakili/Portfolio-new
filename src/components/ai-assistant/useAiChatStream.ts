import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_FAST_CHAT_MODEL_ID,
  isAcademicWriterModel,
  isAnyOrchestrationMode,
  isAutonomousAgentModel,
} from '../../services/modelConfig';
import type { SpecializedModeId } from '../../services/orchestrator';
import {
  parseCrawlCommandArgs,
  type SpiderCrawlOptions,
} from '../../services/scraper';
import {
  buildSystemPrompt,
  parseSlashSkill,
  projectContextStore,
} from '../../skills';
import { offlineSyncEngine } from '../../services/offlineSync';
import { markGuestQuotaUsedInBrowser } from '../../utils/deviceFingerprint';
import {
  resolveAiBackendTarget,
  type AiBackendReasonCode,
  type AiRoutePath,
} from '../../utils/aiBackendRouting';
import {
  type AiChatJsonResponse,
  type AiSseErrorPayload,
  buildModelNetworkDiagnostic,
  consumeAiSseStream,
  postAiChatRequest,
} from './aiApiClient';
import { runSpecializedOrchestrationMode } from './chatOrchestrationRunner';
import type {
  ChatLoadingStep,
  ChatMessage,
  ChatVoicePayload,
} from './types';
import {
  type UseAiChatStreamArgs,
  type ExecuteChatRequestOpts,
  buildApiAttachments,
  buildBaseRequestPayload,
  buildChatAttachmentMetas,
  buildHistorySnapshot,
  buildPromptDisplayFallback,
  buildResumePromptText,
  buildVoiceUserMessage,
  buildFinalAssistantMessage,
  buildStreamErrorChatMessage,
  handleSseEvent,
  type SseStreamAccumulator,
  executeClientGeminiFailover,
  executeJsonFallbackRequest,
  buildNonStreamingErrorDebugMeta,
} from './stream';

export type { UseAiChatStreamArgs, ExecuteChatRequestOpts };

export function useAiChatStream(args: UseAiChatStreamArgs) {
  const {
    language,
    isRtl,
    aiMaxHistoryTurns,
    aiRoutingMode = 'smart-split',
    aiThinkingLevel = 'minimal',
    siteAiModel,
    selectedModel,
    webScrapeEnabled,
    artifactModeEnabled,
    activeCuoptSkills,
    documentFormat,
    academicConfig,
    activeSkill,
    setActiveSkill,
    autoDisciplinesEnabled,
    spiderActor,
    guestLimitReached,
    input,
    setInput,
    pendingAttachments,
    setPendingAttachments,
    setUploadError,
    editingDraft,
    messages,
    setMessages,
    messagesRef,
    activeSessionIdRef,
    authStateRef,
    orchestrationJobPromptsRef,
    attachmentPayloadsRef,
    shouldAutoScrollRef,
    setGuestRemaining,
    setExpandedPromptIds,
    setToolsMenuOpen,
    setSpiderPopoverOpen,
    startSpiderCrawl,
    persistSessionMessages,
    maybeAutoOpenArtifactsFromMessage,
    openGuestAuthModal,
    cancelEditingMessage,
    buildPageContext,
  } = args;

  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState<ChatLoadingStep>('answering');
  const [scrapingDomains, setScrapingDomains] = useState<string[]>([]);
  const [orchestratingSpecialists, setOrchestratingSpecialists] = useState<string[]>([]);
  const [quotaCooldownSec, setQuotaCooldownSec] = useState(0);

  const activeRequestAbortRef = useRef<AbortController | null>(null);
  const userAbortedAgentRef = useRef<boolean>(false);
  const agentConfirmResolverRef = useRef<((approved: boolean) => void) | null>(null);

  useEffect(() => {
    if (quotaCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setQuotaCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [quotaCooldownSec]);

  const handleResolveAgentConfirmation = useCallback((approved: boolean) => {
    const resolver = agentConfirmResolverRef.current;
    agentConfirmResolverRef.current = null;
    if (resolver) resolver(approved);
  }, []);

  const handleStopActiveOrchestration = useCallback(() => {
    userAbortedAgentRef.current = true;
    if (agentConfirmResolverRef.current) {
      agentConfirmResolverRef.current(false);
      agentConfirmResolverRef.current = null;
    }
    activeRequestAbortRef.current?.abort();
    setMessages((prev) =>
      prev.map((m) =>
        m.isStreaming
          ? {
              ...m,
              isStreaming: false,
              orchestrationData: m.orchestrationData
                ? {
                    ...m.orchestrationData,
                    stoppedByUser: true,
                    canResume: Boolean(m.orchestrationData.jobId),
                    agentStoppedByUser:
                      m.orchestrationData.mode === 'autonomous-agent'
                        ? true
                        : m.orchestrationData.agentStoppedByUser,
                    pendingConfirmation: null,
                    phaseLabelEn: 'Execution stopped by user',
                    phaseLabelFa: 'اجرا توسط کاربر متوقف شد',
                    agentSteps: m.orchestrationData.agentSteps?.map((s) =>
                      s.status === 'running' ||
                      s.status === 'pending' ||
                      s.status === 'retrying'
                        ? { ...s, status: 'stopped' }
                        : s
                    ),
                  }
                : undefined,
            }
          : m
      )
    );
    setLoading(false);
  }, [setMessages]);

  const executeChatRequest = async (opts: ExecuteChatRequestOpts) => {
    const {
      rawPrompt,
      baseMessages,
      userMsg,
      attachmentsToSend,
      audioInput,
      resumeJobId,
      overrideMode,
    } = opts;
    const targetSessionId = activeSessionIdRef.current;
    const originAuth = { ...authStateRef.current };
    const useWebScrape = webScrapeEnabled;
    const useArtifactMode = artifactModeEnabled;
    const useCuoptSkills = [...activeCuoptSkills];
    const useDocumentFormat = documentFormat;

    const historySnapshot = buildHistorySnapshot(baseMessages, aiMaxHistoryTurns);

    let activeUserMsg: ChatMessage = userMsg;
    let messagesWithUser = [...baseMessages, activeUserMsg];
    shouldAutoScrollRef.current = true;
    setMessages(messagesWithUser);
    if (originAuth.isAuthenticated && originAuth.userId) {
      persistSessionMessages(targetSessionId, messagesWithUser, true, originAuth.userId);
    }

    const resolvedChatModel = selectedModel === 'auto' ? siteAiModel : selectedModel;
    const isFastDirectRequest =
      (selectedModel === DEFAULT_FAST_CHAT_MODEL_ID ||
        resolvedChatModel === DEFAULT_FAST_CHAT_MODEL_ID) &&
      !isAnyOrchestrationMode(resolvedChatModel);
    const isAcademicMode = isAcademicWriterModel(resolvedChatModel);
    const isAgentMode = isAutonomousAgentModel(resolvedChatModel);

    setLoading(true);
    setScrapingDomains([]);
    setLoadingStep(
      audioInput || (useWebScrape && !isFastDirectRequest) ? 'refining' : 'answering'
    );

    const apiAttachments = buildApiAttachments(attachmentsToSend);
    const streamingMsgId = `ai-${Date.now()}`;
    let streamMessageCreated = false;

    const sseAcc: SseStreamAccumulator = {
      accumulatedText: '',
      hasReceivedFirstDelta: false,
      streamedOrchestrationData: isAgentMode
        ? {
            mode: 'autonomous-agent',
            phaseLabelEn: 'Planning autonomous checklist...',
            phaseLabelFa: 'در حال برنامه‌ریزی مراحل اجرای خودکار...',
            agentSteps: [],
          }
        : undefined,
    };

    const canUpdateLiveView = () =>
      authStateRef.current.isAuthenticated === originAuth.isAuthenticated &&
      authStateRef.current.userId === originAuth.userId &&
      activeSessionIdRef.current === targetSessionId;

    const applyTranscribedVoiceText = (rawTranscript: unknown) => {
      if (!audioInput || typeof rawTranscript !== 'string') return;
      const cleanTranscript = rawTranscript.trim();
      if (!cleanTranscript || activeUserMsg.transcribedText === cleanTranscript) return;
      activeUserMsg = {
        ...activeUserMsg,
        text: cleanTranscript,
        transcribedText: cleanTranscript,
      };
      messagesWithUser = [...baseMessages, activeUserMsg];
      if (canUpdateLiveView()) {
        setMessages((prev) =>
          prev.map((m) => (m.id === activeUserMsg.id ? activeUserMsg : m))
        );
      }
      if (
        authStateRef.current.isAuthenticated === originAuth.isAuthenticated &&
        authStateRef.current.userId === originAuth.userId &&
        originAuth.isAuthenticated &&
        originAuth.userId
      ) {
        persistSessionMessages(targetSessionId, messagesWithUser, true, originAuth.userId);
      }
    };

    const upsertStreamingAssistantMessage = (patch: Partial<ChatMessage>) => {
      if (!canUpdateLiveView()) return;
      streamMessageCreated = true;
      setMessages((prev) => {
        const exists = prev.some((m) => m.id === streamingMsgId);
        if (exists) {
          return prev.map((m) => (m.id === streamingMsgId ? { ...m, ...patch } : m));
        }
        const initialMsg: ChatMessage = {
          id: streamingMsgId,
          role: 'assistant',
          text: sseAcc.accumulatedText,
          isStreaming: true,
          webScrapeUsed: useWebScrape,
          ...(sseAcc.streamedIntent ? { intent: sseAcc.streamedIntent } : {}),
          ...(sseAcc.streamedRefinedPrompt
            ? { refinedPrompt: sseAcc.streamedRefinedPrompt }
            : {}),
          ...(sseAcc.streamedDebugMeta ? { debugMeta: sseAcc.streamedDebugMeta } : {}),
          ...(sseAcc.streamedWebMedia ? { webMedia: sseAcc.streamedWebMedia } : {}),
          ...(sseAcc.streamedOrchestrationData
            ? { orchestrationData: sseAcc.streamedOrchestrationData }
            : {}),
          ...patch,
        };
        return [...prev, initialMsg];
      });
    };

    // Create the pending assistant bubble immediately so live stage status appears inline
    upsertStreamingAssistantMessage({ text: '', isStreaming: true });

    if (activeRequestAbortRef.current) {
      activeRequestAbortRef.current.abort();
    }
    const requestAbortController = new AbortController();
    activeRequestAbortRef.current = requestAbortController;
    userAbortedAgentRef.current = false;

    // Phase 4 Slash Skill Parsing & 6-Layer System Prompt Composition
    const parsedSkill = parseSlashSkill(rawPrompt);
    if (parsedSkill) {
      setActiveSkill(parsedSkill.skill);
    }

    const curSessionId = targetSessionId || activeSessionIdRef.current || 'default';
    offlineSyncEngine.clearDraft(curSessionId);

    if (!offlineSyncEngine.isOnline()) {
      offlineSyncEngine.enqueueMessage(curSessionId, rawPrompt);
      upsertStreamingAssistantMessage({
        text: isRtl
          ? '📶 شما در وضعیت آفلاین قرار دارید. پیام شما در صف محلی ذخیره شد و پس از بازگشت اینترنت، به صورت خودکار به مدل ارسال خواهد شد.'
          : '📶 You are currently offline. Your message has been safely queued locally and will be automatically sent when network connectivity is restored.',
        isStreaming: false,
      });
      setLoading(false);
      return;
    }

    const projectCtx = projectContextStore.getContext(curSessionId);
    const composedSystemPrompt = buildSystemPrompt({
      userTier: spiderActor.tier,
      language: isRtl ? 'fa' : 'en',
      projectContext: projectCtx.enabled ? projectCtx : null,
      activeSkillId: activeSkill?.id || parsedSkill?.skill.id,
      autoEngineeringDisciplines: autoDisciplinesEnabled,
      promptText: rawPrompt,
    });

    // Phase 3 Modular Zero-Timeout Orchestration Modes
    const activeSpecializedMode: SpecializedModeId | null =
      overrideMode ??
      (!audioInput &&
      (resolvedChatModel === 'symphony-orchestrator' ||
        resolvedChatModel === 'autonomous-agent' ||
        resolvedChatModel === 'academic-writer')
        ? resolvedChatModel
        : null);

    if (activeSpecializedMode) {
      await runSpecializedOrchestrationMode({
        mode: activeSpecializedMode,
        rawPrompt,
        composedSystemPrompt,
        historySnapshot,
        attachmentsToSend,
        spiderActor,
        originAuth,
        isRtl,
        language,
        routingMode: aiRoutingMode,
        pageContext: buildPageContext(),
        academicConfig,
        resumeJobId,
        requestAbortController,
        activeRequestAbortRef,
        agentConfirmResolverRef,
        orchestrationJobPromptsRef,
        streamingMsgId,
        targetSessionId,
        messagesWithUser,
        initialOrchestrationData: sseAcc.streamedOrchestrationData,
        canUpdateLiveView,
        upsertStreamingAssistantMessage,
        setMessages,
        setLoading,
        persistSessionMessages,
        maybeAutoOpenArtifactsFromMessage,
        openGuestAuthModal,
      });
      return;
    }

    const updateGuestQuotaAfterReply = (remaining: unknown) => {
      if (originAuth.isAuthenticated) return;
      const nextRem = typeof remaining === 'number' ? remaining : 0;
      setGuestRemaining(Math.max(0, nextRem));
      if (nextRem <= 0) {
        markGuestQuotaUsedInBrowser();
      }
    };

    const baseRequestPayload = buildBaseRequestPayload({
      rawPrompt,
      historySnapshot,
      language,
      selectedModel,
      isFastDirectRequest,
      pageContext: buildPageContext(),
      useWebScrape,
      useArtifactMode,
      useCuoptSkills,
      useDocumentFormat,
      isAcademicMode,
      academicConfig,
      apiAttachments,
      audioInput,
    });

    const isPipelineRequest =
      useWebScrape ||
      isAnyOrchestrationMode(resolvedChatModel) ||
      Boolean(audioInput);
    const initialRouteDecision = resolveAiBackendTarget({
      apiPath: '/api/ai/chat',
      routingMode: aiRoutingMode,
      modelId: selectedModel,
      resolvedModelId: resolvedChatModel,
      isPipeline: isPipelineRequest,
      thinkingLevel: aiThinkingLevel,
      webScrape: useWebScrape,
      cuoptSkills: useCuoptSkills,
      hasAudio: Boolean(audioInput),
      historyCount: historySnapshot.length,
      attachmentCount: apiAttachments.length,
      promptChars: rawPrompt.length + composedSystemPrompt.length,
    });
    let activeRoutePath: AiRoutePath = initialRouteDecision.routePath;
    let activeRouteReasonCode: AiBackendReasonCode = initialRouteDecision.reasonCode;
    let activeRouteReasonLabel: string = isRtl
      ? initialRouteDecision.labelFa
      : initialRouteDecision.labelEn;
    let routeFailoverNotice: string | undefined;

    const tryApplyGeminiFailover = async (): Promise<boolean> => {
      if (
        sseAcc.hasReceivedFirstDelta ||
        userAbortedAgentRef.current ||
        requestAbortController.signal.aborted ||
        activeRequestAbortRef.current !== requestAbortController ||
        audioInput
      ) {
        return false;
      }
      return executeClientGeminiFailover({
        rawPrompt,
        composedSystemPrompt,
        historySnapshot,
        language,
        pageContext: baseRequestPayload.pageContext,
        useWebScrape,
        useArtifactMode,
        authToken: originAuth.authToken ?? undefined,
        signal: requestAbortController.signal,
        isRtl,
        streamingMsgId,
        streamedIntent: sseAcc.streamedIntent,
        streamedRefinedPrompt: sseAcc.streamedRefinedPrompt,
        baseMessagesWithUser: messagesWithUser,
        canUpdateLiveView,
        setMessages,
        maybeAutoOpenArtifactsFromMessage,
        updateGuestQuotaAfterReply,
        persistSessionMessages: () => {
          if (
            authStateRef.current.isAuthenticated === originAuth.isAuthenticated &&
            authStateRef.current.userId === originAuth.userId &&
            originAuth.isAuthenticated &&
            originAuth.userId
          ) {
            persistSessionMessages(
              targetSessionId,
              messagesRef.current,
              true,
              originAuth.userId
            );
          }
        },
      });
    };

    try {
      const res = await postAiChatRequest({
        payload: {
          ...baseRequestPayload,
          systemPrompt: composedSystemPrompt,
          stream: true,
        },
        authToken: originAuth.authToken ?? undefined,
        accept: 'text/event-stream, application/json',
        signal: requestAbortController.signal,
        routingMode: aiRoutingMode,
        resolvedModelId: resolvedChatModel,
        isPipeline: isPipelineRequest,
        thinkingLevel: aiThinkingLevel,
        historyCount: historySnapshot.length,
        attachmentCount: apiAttachments.length,
        promptChars: rawPrompt.length + composedSystemPrompt.length,
        onRouteResolved: (nextRoutePath, _target, decision) => {
          activeRoutePath = nextRoutePath;
          if (decision) {
            activeRouteReasonCode = decision.reasonCode;
            activeRouteReasonLabel = isRtl ? decision.labelFa : decision.labelEn;
          }
          if (nextRoutePath === 'vercel-failover') {
            routeFailoverNotice = isRtl
              ? 'درخواست از مسیر پشتیبان Vercel ادامه یافت.'
              : 'Request automatically failed over to Vercel.';
          }
        },
      });

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      const stillSameUser =
        authStateRef.current.isAuthenticated === originAuth.isAuthenticated &&
        authStateRef.current.userId === originAuth.userId;

      if (res.ok && contentType.includes('text/event-stream') && res.body) {
        let receivedDone = false;
        let receivedDonePayload: Record<string, unknown> | undefined;
        let receivedError: AiSseErrorPayload | null = null;

        await consumeAiSseStream(res.body, (eventName, rawData) => {
          const outcome = handleSseEvent(eventName, rawData, sseAcc, {
            setLoadingStep,
            setOrchestratingSpecialists,
            setScrapingDomains,
            applyTranscribedVoiceText,
            upsertStreamingAssistantMessage,
            streamMessageCreated,
            resolvedChatModel,
          });
          if (outcome.isDone) {
            receivedDone = true;
            receivedDonePayload = outcome.donePayload;
          }
          if (outcome.errorPayload) {
            receivedError = outcome.errorPayload;
          }
        });

        const streamError = receivedError as AiSseErrorPayload | null;
        if (streamError) {
          if (
            streamError.code !== 'GUEST_LIMIT_REACHED' &&
            streamError.code !== 'PAYLOAD_TOO_LARGE_VERCEL' &&
            streamError.code !== 'AI_RATE_LIMITED' &&
            (await tryApplyGeminiFailover())
          ) {
            return;
          }
          if (
            streamError.code === 'GEMINI_QUOTA_EXCEEDED' ||
            streamError.code === 'AI_RATE_LIMITED'
          ) {
            setQuotaCooldownSec(streamError.retryAfterSec || 30);
          } else if (streamError.code === 'GEMINI_TEMP_UNAVAILABLE') {
            setQuotaCooldownSec(streamError.retryAfterSec || 5);
          }
          if (canUpdateLiveView()) {
            const errChatMessage = buildStreamErrorChatMessage({
              streamError,
              streamedDebugMeta: sseAcc.streamedDebugMeta,
              streamedIntent: sseAcc.streamedIntent,
              streamedRefinedPrompt: sseAcc.streamedRefinedPrompt,
              streamedWebMedia: sseAcc.streamedWebMedia,
              rawPrompt,
              isRtl,
              useWebScrape,
            });
            setMessages([...messagesWithUser, errChatMessage]);
          }
        } else if (receivedDone && receivedDonePayload) {
          const finalMsg = buildFinalAssistantMessage({
            streamingMsgId,
            payload: receivedDonePayload,
            accumulatedText: sseAcc.accumulatedText,
            streamedIntent: sseAcc.streamedIntent,
            streamedRefinedPrompt: sseAcc.streamedRefinedPrompt,
            streamedDebugMeta: sseAcc.streamedDebugMeta,
            streamedWebMedia: sseAcc.streamedWebMedia,
            streamedOrchestrationData: sseAcc.streamedOrchestrationData,
            activeRoutePath,
            activeRouteReasonCode,
            activeRouteReasonLabel,
            routeFailoverNotice,
            useWebScrape,
            isRtl,
          });
          const messagesWithReply = [...messagesWithUser, finalMsg];
          if (canUpdateLiveView()) {
            setMessages(messagesWithReply);
            maybeAutoOpenArtifactsFromMessage(finalMsg.id, finalMsg.text);
          }
          updateGuestQuotaAfterReply(receivedDonePayload.guestRemaining);
          if (stillSameUser && originAuth.isAuthenticated && originAuth.userId) {
            persistSessionMessages(
              targetSessionId,
              messagesWithReply,
              true,
              originAuth.userId
            );
          }
        } else if (!receivedDone && sseAcc.accumulatedText.trim()) {
          // Graceful finalization if stream closed right after last delta
          const fallbackMsg: ChatMessage = {
            id: streamingMsgId,
            role: 'assistant',
            text: sseAcc.accumulatedText.trim(),
            isStreaming: false,
            intent: sseAcc.streamedIntent,
            refinedPrompt: sseAcc.streamedRefinedPrompt,
            webScrapeUsed: useWebScrape,
            ...(sseAcc.streamedWebMedia ? { webMedia: sseAcc.streamedWebMedia } : {}),
          };
          const messagesWithReply = [...messagesWithUser, fallbackMsg];
          if (canUpdateLiveView()) {
            setMessages(messagesWithReply);
            maybeAutoOpenArtifactsFromMessage(fallbackMsg.id, fallbackMsg.text);
          }
          if (!originAuth.isAuthenticated) {
            setGuestRemaining(0);
          }
          if (stillSameUser && originAuth.isAuthenticated && originAuth.userId) {
            persistSessionMessages(
              targetSessionId,
              messagesWithReply,
              true,
              originAuth.userId
            );
          }
        } else if (
          !receivedDone &&
          !sseAcc.accumulatedText.trim() &&
          !userAbortedAgentRef.current
        ) {
          // SSE connection dropped before producing any text — retry once via standard JSON
          await executeJsonFallbackRequest({
            baseRequestPayload,
            originAuth: {
              ...originAuth,
              authToken: originAuth.authToken ?? undefined,
            },
            signal: requestAbortController.signal,
            aiRoutingMode,
            resolvedChatModel,
            isPipelineRequest,
            aiThinkingLevel,
            historySnapshot,
            apiAttachments,
            rawPrompt,
            composedSystemPrompt,
            isRtl,
            streamingMsgId,
            streamedIntent: sseAcc.streamedIntent,
            streamedRefinedPrompt: sseAcc.streamedRefinedPrompt,
            streamedDebugMeta: sseAcc.streamedDebugMeta,
            streamedWebMedia: sseAcc.streamedWebMedia,
            streamedOrchestrationData: sseAcc.streamedOrchestrationData,
            useWebScrape,
            baseMessagesWithUser: messagesWithUser,
            baseMessages,
            canUpdateLiveView,
            setMessages,
            maybeAutoOpenArtifactsFromMessage,
            updateGuestQuotaAfterReply,
            applyTranscribedVoiceText,
            markGuestQuotaUsedInBrowser,
            setGuestRemaining,
            openGuestAuthModal,
            persistSessionMessages: (msgs) => {
              if (stillSameUser && originAuth.isAuthenticated && originAuth.userId) {
                persistSessionMessages(
                  targetSessionId,
                  msgs,
                  true,
                  originAuth.userId
                );
              }
            },
            onRouteResolved: (path, code, label) => {
              activeRoutePath = path;
              activeRouteReasonCode = code;
              activeRouteReasonLabel = label;
            },
          });
        }
      } else {
        const dataJson = (await res
          .json()
          .catch(() => null)) as AiChatJsonResponse | null;

        if (!res.ok) {
          if (res.status === 403 && dataJson?.code === 'GUEST_LIMIT_REACHED') {
            markGuestQuotaUsedInBrowser();
            setGuestRemaining(0);
            if (stillSameUser && activeSessionIdRef.current === targetSessionId) {
              setMessages(baseMessages);
            }
            openGuestAuthModal();
            return;
          }
          if (
            res.status !== 413 &&
            res.status !== 429 &&
            dataJson?.code !== 'PAYLOAD_TOO_LARGE_VERCEL' &&
            dataJson?.code !== 'AI_RATE_LIMITED' &&
            (await tryApplyGeminiFailover())
          ) {
            return;
          }
          if (
            res.status === 429 ||
            dataJson?.code === 'GEMINI_QUOTA_EXCEEDED' ||
            dataJson?.code === 'AI_RATE_LIMITED'
          ) {
            setQuotaCooldownSec(dataJson?.retryAfterSec || 15);
          }
          const errText =
            dataJson?.error ||
            (res.status === 429
              ? isRtl
                ? 'سهمیه موقت API پر شده است؛ لطفاً چند ثانیه دیگر دوباره امتحان کنید.'
                : 'Temporary API quota reached; please try again in a few seconds.'
              : isRtl
                ? 'در حال حاضر دریافت پاسخ ممکن نیست. لطفاً دوباره امتحان کنید.'
                : 'Unable to reach the assistant right now. Please try again.');
          const jsonErrorDebugMeta = buildNonStreamingErrorDebugMeta({
            dataJson,
            resolvedChatModel,
            rawPrompt,
            isRtl,
            useWebScrape,
          });
          if (stillSameUser && activeSessionIdRef.current === targetSessionId) {
            setMessages((prev) => [
              ...prev,
              {
                id: `err-${Date.now()}`,
                role: 'assistant',
                text: errText,
                isError: true,
                ...(dataJson?.detail ? { refinedPrompt: dataJson.detail } : {}),
                ...(jsonErrorDebugMeta ? { debugMeta: jsonErrorDebugMeta } : {}),
                diagnostic:
                  dataJson?.diagnostic ??
                  buildModelNetworkDiagnostic({
                    resolvedChatModel,
                    internalModelId: dataJson?.model || resolvedChatModel,
                    stage: 'chat',
                    failingLayer: 'http',
                    httpStatus: res.status,
                    error: dataJson?.detail || dataJson?.error,
                  }),
              },
            ]);
          }
        } else {
          if (typeof dataJson?.transcribedText === 'string') {
            applyTranscribedVoiceText(dataJson.transcribedText);
          }
          const assistantOrch =
            dataJson?.orchestrationData ?? dataJson?.debugMeta?.orchestrationData;
          const assistantMsg: ChatMessage = {
            id: streamingMsgId,
            role: 'assistant',
            text:
              dataJson?.reply ||
              (isRtl ? 'پاسخی دریافت نشد.' : 'No response received.'),
            intent: dataJson?.intent,
            refinedPrompt: dataJson?.refinedPrompt,
            ...(dataJson?.debugMeta ? { debugMeta: dataJson.debugMeta } : {}),
            webScrapeUsed: Boolean(dataJson?.webScrapeUsed),
            ...(dataJson?.webMedia ? { webMedia: dataJson.webMedia } : {}),
            ...(assistantOrch ? { orchestrationData: assistantOrch } : {}),
          };
          const messagesWithReply = [...messagesWithUser, assistantMsg];
          if (stillSameUser && activeSessionIdRef.current === targetSessionId) {
            setMessages(messagesWithReply);
            maybeAutoOpenArtifactsFromMessage(assistantMsg.id, assistantMsg.text);
          }
          updateGuestQuotaAfterReply(dataJson?.guestRemaining);
          if (stillSameUser && originAuth.isAuthenticated && originAuth.userId) {
            persistSessionMessages(
              targetSessionId,
              messagesWithReply,
              true,
              originAuth.userId
            );
          }
        }
      }
    } catch {
      const stillSameUser =
        authStateRef.current.isAuthenticated === originAuth.isAuthenticated &&
        authStateRef.current.userId === originAuth.userId;
      const isSuperseded =
        activeRequestAbortRef.current !== requestAbortController &&
        !userAbortedAgentRef.current;
      if (isSuperseded) {
        return;
      }
      if (!userAbortedAgentRef.current && (await tryApplyGeminiFailover().catch(() => false))) {
        return;
      }
      if (stillSameUser && activeSessionIdRef.current === targetSessionId) {
        if (userAbortedAgentRef.current) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === streamingMsgId
                ? {
                    ...m,
                    isStreaming: false,
                    orchestrationData: {
                      ...(m.orchestrationData ?? { mode: 'autonomous-agent' }),
                      mode: 'autonomous-agent',
                      agentStoppedByUser: true,
                      phaseLabelEn: 'Execution stopped by user',
                      phaseLabelFa: 'اجرا توسط کاربر متوقف شد',
                    },
                  }
                : m
            )
          );
        } else {
          setMessages((prev) => {
            const filtered = prev.filter((m) => m.id !== streamingMsgId);
            return [
              ...filtered,
              {
                id: `err-${Date.now()}`,
                role: 'assistant',
                text: isRtl
                  ? `ارتباط استریم با سرور قطع شد${sseAcc.hasReceivedFirstDelta ? ' پس از دریافت بخشی از پاسخ' : ''}. درخواست فقط با توقف دستی لغو می‌شود؛ اتصال را بررسی و دوباره تلاش کنید.`
                  : `The response connection was interrupted${sseAcc.hasReceivedFirstDelta ? ' after partial output' : ''}. Requests are cancelled only by manual stop; check the connection and retry.`,
                isError: true,
                diagnostic: buildModelNetworkDiagnostic({
                  resolvedChatModel,
                  stage: 'stream',
                  failingLayer: 'connection',
                  error: 'Client response stream disconnected before completion',
                }),
              },
            ];
          });
        }
      }
    } finally {
      if (activeRequestAbortRef.current === requestAbortController) {
        activeRequestAbortRef.current = null;
        setLoading(false);
        setLoadingStep('answering');
        setScrapingDomains([]);
      }
    }
  };

  const sendVoiceMessage = async (voicePayload: ChatVoicePayload) => {
    if (guestLimitReached) {
      openGuestAuthModal();
      return;
    }
    cancelEditingMessage();

    const { userMsg, audioInput } = buildVoiceUserMessage(voicePayload, isRtl);

    await executeChatRequest({
      rawPrompt: '',
      baseMessages: messagesRef.current,
      userMsg,
      attachmentsToSend: [],
      audioInput,
    });
  };

  const handleRetryErrorMessage = async (errorIndex: number) => {
    if (loading || quotaCooldownSec > 0) return;
    if (guestLimitReached) {
      openGuestAuthModal();
      return;
    }
    let userIdx = -1;
    for (let i = errorIndex - 1; i >= 0; i--) {
      if (messages[i]?.role === 'user') {
        userIdx = i;
        break;
      }
    }
    if (userIdx === -1) return;
    const targetUserMsg = messages[userIdx];
    const baseMessages = messages.slice(0, userIdx);
    const storedAttachments = attachmentPayloadsRef.current.get(targetUserMsg.id) ?? [];
    await executeChatRequest({
      rawPrompt: targetUserMsg.text,
      baseMessages,
      userMsg: targetUserMsg,
      attachmentsToSend: storedAttachments,
    });
  };

  const sendMessage = async (textToSend?: string) => {
    const rawText = (textToSend ?? input).trim();

    // Deterministic zero-token `/crawl <url> --depth=2 --max=15 --strategy=relevance`
    if (/^\/crawl(?:\s|$)/i.test(rawText)) {
      const parsedCrawl = parseCrawlCommandArgs(rawText);
      setToolsMenuOpen(false);
      setSpiderPopoverOpen(false);
      if (parsedCrawl?.seedUrl) {
        if (!textToSend) setInput('');
        startSpiderCrawl(parsedCrawl as SpiderCrawlOptions);
      } else {
        setSpiderPopoverOpen(true);
      }
      return;
    }

    if (guestLimitReached) {
      openGuestAuthModal();
      return;
    }
    const attachmentsToSend = textToSend ? [] : pendingAttachments;
    if ((!rawText && attachmentsToSend.length === 0) || loading) return;

    setToolsMenuOpen(false);
    setSpiderPopoverOpen(false);
    cancelEditingMessage();

    const displayPrompt = buildPromptDisplayFallback(rawText, attachmentsToSend, isRtl);
    const messageAttachments = buildChatAttachmentMetas(attachmentsToSend);

    const userMsgId = `user-${Date.now()}`;
    if (attachmentsToSend.length > 0) {
      attachmentPayloadsRef.current.set(userMsgId, attachmentsToSend);
    }

    const userMsg: ChatMessage = {
      id: userMsgId,
      role: 'user',
      text: displayPrompt,
      ...(messageAttachments.length > 0 ? { attachments: messageAttachments } : {}),
    };

    if (!textToSend) {
      setInput('');
      setPendingAttachments([]);
      setUploadError(null);
    }

    await executeChatRequest({
      rawPrompt: rawText,
      baseMessages: messagesRef.current,
      userMsg,
      attachmentsToSend,
    });
  };

  const handleSaveEditedMessage = async (messageId: string) => {
    if (loading) return;
    if (guestLimitReached) {
      cancelEditingMessage();
      openGuestAuthModal();
      return;
    }
    const currentMessages = messagesRef.current;
    const targetIndex = currentMessages.findIndex(
      (m) => m.id === messageId && m.role === 'user'
    );
    if (targetIndex === -1) {
      cancelEditingMessage();
      return;
    }

    const targetMsg = currentMessages[targetIndex];
    const trimmedDraft = editingDraft.trim();
    const storedPayloads = attachmentPayloadsRef.current.get(messageId) ?? [];

    if (!trimmedDraft && storedPayloads.length === 0) return;

    const existingMeta = targetMsg.attachments ?? [];
    const displayPrompt =
      trimmedDraft ||
      (existingMeta.some((a) => a.kind === 'image')
        ? isRtl
          ? 'لطفاً تصویر پیوست‌شده را تحلیل و توضیح بده.'
          : 'Please analyze and explain the attached image.'
        : isRtl
          ? 'لطفاً فایل متنی پیوست‌شده را تحلیل و بررسی کن.'
          : 'Please analyze and review the attached text file.');

    const removedMessages = currentMessages.slice(targetIndex + 1);
    for (const removed of removedMessages) {
      attachmentPayloadsRef.current.delete(removed.id);
    }
    if (removedMessages.length > 0) {
      const removedIds = new Set(removedMessages.map((m) => m.id));
      setExpandedPromptIds((prev) => {
        const next: Record<string, boolean> = {};
        for (const [key, value] of Object.entries(prev)) {
          if (!removedIds.has(key)) next[key] = value;
        }
        return next;
      });
    }

    cancelEditingMessage();

    const editedUserMsg: ChatMessage = {
      ...targetMsg,
      text: displayPrompt,
      isEdited: true,
    };

    await executeChatRequest({
      rawPrompt: trimmedDraft,
      baseMessages: currentMessages.slice(0, targetIndex),
      userMsg: editedUserMsg,
      attachmentsToSend: storedPayloads,
    });
  };

  const handleResumeOrchestrationJob = useCallback(
    (jobId: string, mode: SpecializedModeId) => {
      const meta = orchestrationJobPromptsRef.current[jobId];
      if (!meta || loading) return;
      const resumeText = buildResumePromptText(mode, jobId, isRtl);
      void executeChatRequest({
        rawPrompt: meta.prompt,
        baseMessages: messagesRef.current,
        userMsg: {
          id: `resume-${Date.now()}`,
          role: 'user',
          text: resumeText,
        },
        attachmentsToSend: [],
        resumeJobId: jobId,
        overrideMode: mode,
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isRtl, loading]
  );

  return {
    loading,
    loadingStep,
    scrapingDomains,
    orchestratingSpecialists,
    quotaCooldownSec,
    setQuotaCooldownSec,
    handleResolveAgentConfirmation,
    handleStopActiveOrchestration,
    executeChatRequest,
    sendVoiceMessage,
    handleRetryErrorMessage,
    sendMessage,
    handleSaveEditedMessage,
    handleResumeOrchestrationJob,
  };
}
