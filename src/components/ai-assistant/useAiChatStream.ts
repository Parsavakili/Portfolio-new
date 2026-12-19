import { useCallback, useEffect, useRef, useState } from 'react';
import { resetActiveChatRun } from './chatRunReset';
import {
  DEFAULT_FAST_CHAT_MODEL_ID,
  isAcademicWriterModel,
  isAnyOrchestrationMode,
  isAutonomousAgentModel,
} from '../../services/modelConfig';
import type { SpecializedModeId } from '../../services/orchestrator';
import type { SpiderCrawlOptions } from '../../services/scraper';
import { projectContextStore } from '../../skills/projectContext';
import { offlineSyncEngine } from '../../services/offlineSync';
import { markGuestQuotaUsedInBrowser } from '../../utils/deviceFingerprint';
import {
  getLongAiApiBaseUrl,
  resolveAiBackendTarget,
  type AiBackendReasonCode,
  type AiRoutePath,
} from '../../utils/aiBackendRouting';
import {
  PENDING_CHAT_JOB_POLL_INTERVAL_MS,
  PENDING_CHAT_JOB_TTL_MS,
  buildMessagePatchFromJobSnapshot,
  cancelRemoteChatJob,
  generateClientJobId,
  isLikelyBackgroundDisconnectError,
  isPendingChatJobExpired,
  loadPendingChatJobs,
  pollRemoteChatJob,
  removePendingChatJob,
  savePendingChatJob,
  updatePendingChatJob,
  type PendingChatJobRecord,
} from './pendingChatJob';
import {
  type AiChatJsonResponse,
  type AiSseErrorPayload,
  buildModelNetworkDiagnostic,
  consumeAiSseStream,
  postAiChatRequest,
} from './aiApiClient';

import type {
  ChatLoadingStep,
  ChatMessage,
  ChatQueueState,
  ChatTrafficNotice,
  ChatVoicePayload,
  TrafficNoticeCode,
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
import { isByokActive } from '../../features/byok/storage';
import { BYOK_PROVIDER_META, type ByokNoticeState } from '../../features/byok/types';

export type { UseAiChatStreamArgs, ExecuteChatRequestOpts };

function classifyTrafficNotice(params: {
  httpStatus?: number;
  code?: string;
  messageFa?: string;
  messageEn?: string;
  error?: string;
  retryAfterSec?: number;
  retryPrompt?: string;
}): ChatTrafficNotice | null {
  const code = (params.code || '').trim().toUpperCase();
  const status = params.httpStatus;

  let normalizedCode: TrafficNoticeCode | null = null;
  if (code === 'AI_MAINTENANCE') {
    normalizedCode = 'AI_MAINTENANCE';
  } else if (code === 'CLIENT_BLOCKED' || (status === 403 && code === 'BLOCKED')) {
    normalizedCode = 'CLIENT_BLOCKED';
  } else if (code === 'MEMORY_PRESSURE' || code === 'RENDER_MEMORY_GUARD') {
    normalizedCode = 'MEMORY_PRESSURE';
  } else if (code === 'SERVER_BUSY' || status === 503) {
    normalizedCode = 'SERVER_BUSY';
  } else if (
    status === 429 ||
    code === 'RATE_LIMITED' ||
    code === 'AI_RATE_LIMITED' ||
    code === 'GEMINI_QUOTA_EXCEEDED'
  ) {
    normalizedCode = 'RATE_LIMITED';
  }

  if (!normalizedCode) return null;

  const fallbackByCode: Record<TrafficNoticeCode, { fa: string; en: string; sec: number }> = {
    AI_MAINTENANCE: {
      fa: 'سرویس هوش مصنوعی به‌صورت موقت در حالت نگهداری قرار دارد. لطفاً کمی بعد دوباره تلاش کنید.',
      en: 'AI service is temporarily in maintenance mode. Please try again shortly.',
      sec: 60,
    },
    CLIENT_BLOCKED: {
      fa: 'دسترسی موقت شما به دلیل محدودیت ترافیکی مسدود شده است.',
      en: 'Your access is temporarily restricted due to traffic policy.',
      sec: 60,
    },
    MEMORY_PRESSURE: {
      fa: 'سرور هوش مصنوعی موقتاً تحت فشار حافظه است. لطفاً چند ثانیه بعد دوباره تلاش کنید.',
      en: 'The AI server is briefly under high memory load. Please retry in a few seconds.',
      sec: 15,
    },
    SERVER_BUSY: {
      fa: 'صف پردازش هوش مصنوعی هم‌اکنون شلوغ است. لطفاً چند ثانیه بعد دوباره تلاش کنید.',
      en: 'AI processing queue is currently busy. Please retry in a few seconds.',
      sec: 10,
    },
    RATE_LIMITED: {
      fa: 'تعداد درخواست‌های شما به سقف مجاز رسید. لطفاً تا پایان شمارش معکوس صبر کنید.',
      en: 'You have reached the temporary request limit. Please wait for the cooldown to finish.',
      sec: 20,
    },
  };

  const defaults = fallbackByCode[normalizedCode];
  const rawRetry = Number(params.retryAfterSec);
  const retryAfterSec =
    Number.isFinite(rawRetry) && rawRetry > 0
      ? Math.min(3600, Math.ceil(rawRetry))
      : defaults.sec;

  const safeMsg = (val?: string) => {
    if (!val || typeof val !== 'string') return '';
    const trimmed = val.trim();
    if (!trimmed || trimmed.startsWith('{') || trimmed.startsWith('[')) return '';
    return trimmed;
  };

  return {
    code: normalizedCode,
    messageFa: safeMsg(params.messageFa) || defaults.fa,
    messageEn: safeMsg(params.messageEn) || safeMsg(params.error) || defaults.en,
    retryAfterSec,
    ...(params.retryPrompt && params.retryPrompt.trim()
      ? { retryPrompt: params.retryPrompt.trim() }
      : {}),
  };
}

export function useAiChatStream(args: UseAiChatStreamArgs) {
  const {
    language,
    isRtl,
    aiMaxHistoryTurns,
    aiRoutingMode = 'smart-split',
    aiThinkingLevel = 'minimal',
    byokConfig,
    siteAiModel,
    selectedModel,
    webScrapeEnabled,
    artifactModeEnabled,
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
  const [queueState, setQueueState] = useState<ChatQueueState | null>(null);
  const [trafficNotice, setTrafficNotice] = useState<ChatTrafficNotice | null>(null);
  const [byokNotice, setByokNotice] = useState<ByokNoticeState | null>(null);

  const isSubmittingRef = useRef<boolean>(false);
  const activeRequestAbortRef = useRef<AbortController | null>(null);
  const recoveryAbortRef = useRef<AbortController | null>(null);
  const isRecoveringRef = useRef<boolean>(false);
  const userAbortedAgentRef = useRef<boolean>(false);
  const agentConfirmResolverRef = useRef<((approved: boolean) => void) | null>(null);
  const activeJobRef = useRef<{
    jobId: string;
    resumeToken?: string;
    backendBaseUrl: string;
    assistantMessageId: string;
    liveStreamActive: boolean;
  } | null>(null);
  const recoverPendingChatJobsRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    if (quotaCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setQuotaCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [quotaCooldownSec]);

  useEffect(() => {
    if (!trafficNotice || trafficNotice.retryAfterSec <= 0) return;
    const timer = window.setInterval(() => {
      setTrafficNotice((prev) =>
        prev
          ? {
              ...prev,
              retryAfterSec: prev.retryAfterSec <= 1 ? 0 : prev.retryAfterSec - 1,
            }
          : null
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [trafficNotice?.code, trafficNotice?.retryAfterSec ? 1 : 0]);

  useEffect(() => {
    return () => {
      recoveryAbortRef.current?.abort();
    };
  }, []);

  const dismissTrafficNotice = useCallback(() => {
    setTrafficNotice(null);
  }, []);

  const dismissByokNotice = useCallback(() => {
    setByokNotice(null);
  }, []);

  const handleResolveAgentConfirmation = useCallback((approved: boolean) => {
    const resolver = agentConfirmResolverRef.current;
    agentConfirmResolverRef.current = null;
    if (resolver) resolver(approved);
  }, []);

  const runGenerationRef = useRef(0);

  const resetForNewChat = useCallback(() => {
    resetActiveChatRun({
      activeRequestAbortRef,
      recoveryAbortRef,
      activeJobRef,
      isSubmittingRef,
      runGenerationRef,
      removePendingJob: removePendingChatJob,
      cancelRemoteJob: (job) => {
        void cancelRemoteChatJob(job);
      },
      resetUi: () => {
        setQueueState(null);
        setLoading(false);
        setLoadingStep('answering');
        setScrapingDomains([]);
        setOrchestratingSpecialists([]);
        setTrafficNotice(null);
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStopActiveOrchestration = useCallback(() => {
    userAbortedAgentRef.current = true;
    if (agentConfirmResolverRef.current) {
      agentConfirmResolverRef.current(false);
      agentConfirmResolverRef.current = null;
    }
    activeRequestAbortRef.current?.abort();
    recoveryAbortRef.current?.abort();
    recoveryAbortRef.current = null;

    const currentJob = activeJobRef.current;
    activeJobRef.current = null;
    if (currentJob) {
      removePendingChatJob(currentJob.jobId);
      removePendingChatJob(currentJob.assistantMessageId);
      if (currentJob.resumeToken) {
        void cancelRemoteChatJob({
          backendBaseUrl: currentJob.backendBaseUrl,
          jobId: currentJob.jobId,
          resumeToken: currentJob.resumeToken,
        });
      }
    } else {
      const { active } = loadPendingChatJobs();
      for (const pending of active) {
        removePendingChatJob(pending.jobId);
        if (pending.resumeToken) {
          void cancelRemoteChatJob({
            backendBaseUrl: pending.backendBaseUrl,
            jobId: pending.jobId,
            resumeToken: pending.resumeToken,
          });
        }
      }
    }

    setMessages((prev) =>
      prev
        .map((m) => {
          if (!m.isStreaming && !m.isSyncing) return m;
          if (!m.orchestrationData) {
            return m.text.trim().length > 0
              ? { ...m, isStreaming: false, isSyncing: false, isError: false }
              : null;
          }
          return {
            ...m,
            isStreaming: false,
            isSyncing: false,
            orchestrationData: {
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
            },
          };
        })
        .filter((m): m is ChatMessage => m !== null)
    );
    isSubmittingRef.current = false;
    setQueueState(null);
    setLoading(false);
    setLoadingStep('answering');
  }, [setMessages]);

  const executeChatRequest = async (opts: ExecuteChatRequestOpts) => {
    if (isSubmittingRef.current && !opts.isSilentRecoveryRetry) {
      return;
    }
    isSubmittingRef.current = true;
    setTrafficNotice(null);
    setQueueState(null);
    const {
      rawPrompt,
      baseMessages,
      userMsg,
      attachmentsToSend,
      audioInput,
      resumeJobId,
      overrideMode,
      existingAssistantMsgId,
      isSilentRecoveryRetry,
    } = opts;
    const targetSessionId = activeSessionIdRef.current;
    const originAuth = { ...authStateRef.current };
    const useWebScrape = webScrapeEnabled;
    const useArtifactMode = artifactModeEnabled;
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
      isSilentRecoveryRetry
        ? 'syncing'
        : audioInput || (useWebScrape && !isFastDirectRequest)
          ? 'refining'
          : 'answering'
    );

    const apiAttachments = buildApiAttachments(attachmentsToSend);
    const streamingMsgId = existingAssistantMsgId || `ai-${Date.now()}`;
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
    upsertStreamingAssistantMessage({
      text: '',
      isStreaming: true,
      isSyncing: Boolean(isSilentRecoveryRetry),
      isError: false,
    });

    if (activeRequestAbortRef.current) {
      activeRequestAbortRef.current.abort();
    }
    if (recoveryAbortRef.current) {
      recoveryAbortRef.current.abort();
      recoveryAbortRef.current = null;
    }
    const requestAbortController = new AbortController();
    activeRequestAbortRef.current = requestAbortController;
    userAbortedAgentRef.current = false;

    // Phase 4 Slash Skill Parsing & 6-Layer System Prompt Composition
    const parsedSkill = rawPrompt.startsWith('/')
      ? (await import('../../skills/registry')).parseSlashSkill(rawPrompt)
      : null;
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
      isSubmittingRef.current = false;
      return;
    }

    const getFullComposedSystemPrompt = async () => {
      const projectCtx = projectContextStore.getContext(curSessionId);
      const { buildSystemPrompt } = await import('../../skills/systemPromptComposer');
      return buildSystemPrompt({
        userTier: spiderActor.tier,
        language: isRtl ? 'fa' : 'en',
        projectContext: projectCtx.enabled ? projectCtx : null,
        activeSkillId: activeSkill?.id || parsedSkill?.skill.id,
        autoEngineeringDisciplines: autoDisciplinesEnabled,
        promptText: rawPrompt,
      });
    };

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
      try {
        const [{ runSpecializedOrchestrationMode }, composedSystemPrompt] =
          await Promise.all([
            import('./chatOrchestrationRunner'),
            getFullComposedSystemPrompt(),
          ]);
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
      } finally {
        isSubmittingRef.current = false;
      }
      return;
    }

    const canUseByokDirect =
      isByokActive(byokConfig) &&
      !activeSpecializedMode &&
      !isAnyOrchestrationMode(resolvedChatModel) &&
      !useWebScrape &&
      !audioInput &&
      !attachmentsToSend.length &&
      !useDocumentFormat;

    if (canUseByokDirect && byokConfig) {
      setByokNotice(null);
      setTrafficNotice(null);
      const providerMeta = BYOK_PROVIDER_META[byokConfig.provider];
      const byokMessages = [
        ...historySnapshot.map((h) => ({
          role: (h.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
          content: h.text,
        })),
        { role: 'user' as const, content: rawPrompt },
      ];
      const projectCtx = projectContextStore.getContext(curSessionId);
      const hasCustomContextOrSkill =
        Boolean(activeSkill?.id || parsedSkill?.skill.id) ||
        autoDisciplinesEnabled ||
        (projectCtx.enabled &&
          (projectCtx.glossary.length > 0 || projectCtx.adrs.length > 0));
      const byokSystemPrompt =
        isFastDirectRequest && !hasCustomContextOrSkill
          ? isRtl
            ? 'تو دستیار هوشمند وب‌سایت پارسا وکیلی هستی. مستقیم، دقیق و به زبان پیام کاربر (فارسی یا انگلیسی) پاسخ بده.'
            : "You are the AI assistant for Parsa Vakili's website. Reply directly, accurately, and in the user's active language (English or Persian)."
          : await getFullComposedSystemPrompt();
      let byokAccumulated = '';
      try {
        const { streamByokChat } = await import('../../features/byok/streamClient');
        const result = await streamByokChat({
          config: byokConfig,
          messages: byokMessages,
          systemPrompt: byokSystemPrompt,
          uiLocale: language,
          signal: requestAbortController.signal,
          onDelta: (chunk) => {
            byokAccumulated += chunk;
            if (canUpdateLiveView()) {
              upsertStreamingAssistantMessage({
                text: byokAccumulated,
                isStreaming: true,
                isSyncing: false,
                isError: false,
              });
            }
          },
        });
        const finalText = (result.text || byokAccumulated).trim();
        const finalMsg: ChatMessage = {
          id: streamingMsgId,
          role: 'assistant',
          text:
            finalText ||
            (isRtl
              ? 'پاسخی از مدل دریافت نشد. لطفاً دوباره تلاش کنید.'
              : 'No response text received from the provider. Please try again.'),
          isStreaming: false,
          isSyncing: false,
          isError: !finalText,
        };
        const messagesWithReply = [...messagesWithUser, finalMsg];
        if (canUpdateLiveView()) {
          setMessages(messagesWithReply);
          if (finalText) {
            maybeAutoOpenArtifactsFromMessage(finalMsg.id, finalMsg.text);
          }
        }
        const stillSameUser =
          authStateRef.current.isAuthenticated === originAuth.isAuthenticated &&
          authStateRef.current.userId === originAuth.userId;
        if (stillSameUser && originAuth.isAuthenticated && originAuth.userId) {
          persistSessionMessages(
            targetSessionId,
            messagesWithReply,
            true,
            originAuth.userId
          );
        }
      } catch (err) {
        const wasAborted =
          userAbortedAgentRef.current ||
          requestAbortController.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError');
        if (wasAborted) {
          if (canUpdateLiveView()) {
            if (byokAccumulated.trim()) {
              upsertStreamingAssistantMessage({
                text: byokAccumulated.trim(),
                isStreaming: false,
                isSyncing: false,
              });
            } else {
              setMessages(messagesWithUser);
            }
          }
        } else if (
          err instanceof Error &&
          err.name === 'ByokStreamError' &&
          (err as Error & { isKeyOrQuotaError?: boolean }).isKeyOrQuotaError
        ) {
          const byokErr = err as Error & {
            status: number;
            provider: keyof typeof BYOK_PROVIDER_META;
          };
          const isAuthErr = byokErr.status === 401 || byokErr.status === 403;
          setByokNotice({
            status: byokErr.status,
            provider: byokErr.provider,
            messageFa: isAuthErr
              ? `کلید شخصی ${providerMeta.nameFa} نامعتبر است یا دسترسی ندارد (HTTP ${byokErr.status}). کلید را بررسی کنید یا به سرور سایت برگردید.`
              : `سهمیه یا محدودیت نرخ کلید شخصی ${providerMeta.nameFa} پر شده است (HTTP 429). کمی صبر کنید یا به سرور سایت برگردید.`,
            messageEn: isAuthErr
              ? `Your personal ${providerMeta.nameEn} API key was rejected (HTTP ${byokErr.status}). Verify the key or switch back to the site pool.`
              : `Your personal ${providerMeta.nameEn} API key hit its rate/quota limit (HTTP 429). Wait briefly or switch back to the site pool.`,
          });
          if (canUpdateLiveView()) {
            setMessages(messagesWithUser);
          }
        } else {
          const detail = err instanceof Error ? err.message : String(err);
          const errMsg: ChatMessage = {
            id: streamingMsgId,
            role: 'assistant',
            text: isRtl
              ? `خطا در اتصال مستقیم با کلید شخصی (${providerMeta.nameFa}): ${detail}`
              : `Direct BYOK connection error (${providerMeta.nameEn}): ${detail}`,
            isStreaming: false,
            isError: true,
          };
          if (canUpdateLiveView()) {
            setMessages([...messagesWithUser, errMsg]);
          }
        }
      } finally {
        if (activeRequestAbortRef.current === requestAbortController) {
          activeRequestAbortRef.current = null;
        }
        setLoading(false);
        setLoadingStep('answering');
        isSubmittingRef.current = false;
      }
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
    const composedSystemPrompt =
      isFastDirectRequest && !activeSkill && !parsedSkill
        ? ''
        : await getFullComposedSystemPrompt();
    const initialRouteDecision = resolveAiBackendTarget({
      apiPath: '/api/ai/chat',
      routingMode: aiRoutingMode,
      modelId: selectedModel,
      resolvedModelId: resolvedChatModel,
      isPipeline: isPipelineRequest,
      thinkingLevel: aiThinkingLevel,
      webScrape: useWebScrape,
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

    let activeJobId = generateClientJobId();
    let activeResumeToken: string | undefined;
    let activeBackendBaseUrl =
      initialRouteDecision.primary === 'render' ? getLongAiApiBaseUrl() : '';
    let enteredBackgroundSync = false;

    const persistPendingJobNow = () => {
      const nowMs = Date.now();
      savePendingChatJob({
        jobId: activeJobId,
        resumeToken: activeResumeToken,
        conversationId: targetSessionId,
        userMessageId: activeUserMsg.id,
        userMessageText: activeUserMsg.text,
        assistantMessageId: streamingMsgId,
        backendBaseUrl: activeBackendBaseUrl,
        promptPayload: !audioInput
          ? {
              rawPrompt,
              language,
              selectedModel,
              webScrape: useWebScrape,
              artifactMode: useArtifactMode,
              history: historySnapshot,
            }
          : undefined,
        startedAt: nowMs,
        updatedAt: nowMs,
        retriedOnce: Boolean(isSilentRecoveryRetry),
      });
    };

    const syncJobIdentity = (nextJobId?: string | null, nextResumeToken?: string | null) => {
      const cleanId = typeof nextJobId === 'string' && nextJobId.trim() ? nextJobId.trim() : '';
      const cleanToken =
        typeof nextResumeToken === 'string' && nextResumeToken.trim()
          ? nextResumeToken.trim()
          : '';
      if (!cleanId && !cleanToken) return;
      const prevJobId = activeJobId;
      if (cleanId) activeJobId = cleanId;
      if (cleanToken) activeResumeToken = cleanToken;
      if (activeJobRef.current && activeJobRef.current.assistantMessageId === streamingMsgId) {
        activeJobRef.current = {
          ...activeJobRef.current,
          jobId: activeJobId,
          resumeToken: activeResumeToken,
          backendBaseUrl: activeBackendBaseUrl,
        };
      }
      updatePendingChatJob(prevJobId, {
        ...(cleanId ? { nextJobId: cleanId } : {}),
        ...(cleanToken ? { resumeToken: cleanToken } : {}),
        backendBaseUrl: activeBackendBaseUrl,
      });
    };

    const clearActivePendingJob = () => {
      removePendingChatJob(activeJobId);
      removePendingChatJob(streamingMsgId);
      if (activeJobRef.current?.assistantMessageId === streamingMsgId) {
        activeJobRef.current = null;
      }
    };

    const transitionToBackgroundSync = () => {
      enteredBackgroundSync = true;
      if (activeJobRef.current && activeJobRef.current.assistantMessageId === streamingMsgId) {
        activeJobRef.current = {
          ...activeJobRef.current,
          liveStreamActive: false,
        };
      } else {
        activeJobRef.current = {
          jobId: activeJobId,
          resumeToken: activeResumeToken,
          backendBaseUrl: activeBackendBaseUrl,
          assistantMessageId: streamingMsgId,
          liveStreamActive: false,
        };
      }
      updatePendingChatJob(activeJobId, {
        resumeToken: activeResumeToken,
        backendBaseUrl: activeBackendBaseUrl,
      });
      if (canUpdateLiveView()) {
        setLoadingStep('syncing');
        upsertStreamingAssistantMessage({
          text: sseAcc.accumulatedText,
          isStreaming: true,
          isSyncing: true,
          isError: false,
          chatJobId: activeJobId,
        });
      }
      if (
        authStateRef.current.isAuthenticated === originAuth.isAuthenticated &&
        authStateRef.current.userId === originAuth.userId &&
        originAuth.isAuthenticated &&
        originAuth.userId
      ) {
        const syncingPlaceholder: ChatMessage = {
          id: streamingMsgId,
          role: 'assistant',
          text: sseAcc.accumulatedText,
          isStreaming: true,
          isSyncing: true,
          isError: false,
          chatJobId: activeJobId,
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
        };
        persistSessionMessages(
          targetSessionId,
          [...messagesWithUser, syncingPlaceholder],
          false,
          originAuth.userId
        );
      }
      if (
        typeof document !== 'undefined' &&
        document.visibilityState !== 'hidden' &&
        (typeof navigator === 'undefined' || navigator.onLine !== false)
      ) {
        window.setTimeout(() => {
          void recoverPendingChatJobsRef.current();
        }, 350);
      }
    };

    activeJobRef.current = {
      jobId: activeJobId,
      backendBaseUrl: activeBackendBaseUrl,
      assistantMessageId: streamingMsgId,
      liveStreamActive: true,
    };
    persistPendingJobNow();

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
        composedSystemPrompt: composedSystemPrompt || (await getFullComposedSystemPrompt()),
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
          clientJobId: activeJobId,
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
        onRouteResolved: (nextRoutePath, target, decision) => {
          activeRoutePath = nextRoutePath;
          activeBackendBaseUrl = target === 'render' ? getLongAiApiBaseUrl() : '';
          if (activeJobRef.current && activeJobRef.current.assistantMessageId === streamingMsgId) {
            activeJobRef.current.backendBaseUrl = activeBackendBaseUrl;
          }
          updatePendingChatJob(activeJobId, { backendBaseUrl: activeBackendBaseUrl });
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

      syncJobIdentity(
        res.headers.get('x-chat-job-id'),
        res.headers.get('x-chat-resume-token')
      );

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
            onJobMeta: ({ jobId, resumeToken }) => {
              syncJobIdentity(jobId, resumeToken);
            },
            onQueueUpdate: (nextQueue) => {
              if (canUpdateLiveView()) {
                setQueueState(nextQueue);
              }
            },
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
          clearActivePendingJob();
          setQueueState(null);
          const trafficErr = classifyTrafficNotice({
            code: streamError.code,
            messageFa: streamError.messageFa,
            messageEn: streamError.messageEn,
            error: streamError.error,
            retryAfterSec: streamError.retryAfterSec,
            retryPrompt: rawPrompt,
          });
          if (trafficErr) {
            setTrafficNotice(trafficErr);
            if (trafficErr.code !== 'CLIENT_BLOCKED') {
              setQuotaCooldownSec(trafficErr.retryAfterSec);
            }
            if (canUpdateLiveView()) {
              setMessages(messagesWithUser);
            }
            return;
          }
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
          clearActivePendingJob();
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
        } else if (
          !receivedDone &&
          !userAbortedAgentRef.current &&
          (Boolean(activeResumeToken) ||
            (typeof document !== 'undefined' && document.visibilityState === 'hidden'))
        ) {
          // Stream closed before `done` while server job is still running or finished in background.
          transitionToBackgroundSync();
        } else if (!receivedDone && sseAcc.accumulatedText.trim()) {
          clearActivePendingJob();
          // Graceful finalization if stream closed right after last delta without a resumable token
          const fallbackMsg: ChatMessage = {
            id: streamingMsgId,
            role: 'assistant',
            text: sseAcc.accumulatedText.trim(),
            isStreaming: false,
            isSyncing: false,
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
          clearActivePendingJob();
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
        clearActivePendingJob();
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
          const headerRetry = Number(res.headers.get('retry-after') || '');
          const trafficErr = classifyTrafficNotice({
            httpStatus: res.status,
            code: dataJson?.code,
            messageFa: dataJson?.messageFa,
            messageEn: dataJson?.messageEn,
            error: dataJson?.error,
            retryAfterSec:
              dataJson?.retryAfterSec ??
              (Number.isFinite(headerRetry) && headerRetry > 0 ? headerRetry : undefined),
            retryPrompt: rawPrompt,
          });
          if (trafficErr) {
            setTrafficNotice(trafficErr);
            if (trafficErr.code !== 'CLIENT_BLOCKED') {
              setQuotaCooldownSec(trafficErr.retryAfterSec);
            }
            if (stillSameUser && activeSessionIdRef.current === targetSessionId) {
              setMessages(messagesWithUser);
            }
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
            isStreaming: false,
            isSyncing: false,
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
    } catch (streamErr: unknown) {
      const stillSameUser =
        authStateRef.current.isAuthenticated === originAuth.isAuthenticated &&
        authStateRef.current.userId === originAuth.userId;
      const isSuperseded =
        activeRequestAbortRef.current !== requestAbortController &&
        !userAbortedAgentRef.current;
      if (isSuperseded) {
        return;
      }

      const isDocHidden =
        typeof document !== 'undefined' && document.visibilityState === 'hidden';
      const isBackgroundDisconnect = isLikelyBackgroundDisconnectError(
        streamErr,
        userAbortedAgentRef.current,
        isDocHidden
      );

      if (isBackgroundDisconnect) {
        // Suppress false network/abort errors when backgrounded, screen-locked, or switching apps.
        // Keep the pending job saved for up to 10 minutes and sync automatically on return.
        transitionToBackgroundSync();
        return;
      }

      clearActivePendingJob();
      if (!userAbortedAgentRef.current && (await tryApplyGeminiFailover().catch(() => false))) {
        return;
      }
      if (stillSameUser && activeSessionIdRef.current === targetSessionId) {
        if (userAbortedAgentRef.current) {
          setMessages((prev) =>
            prev
              .map((m) => {
                if (m.id !== streamingMsgId) return m;
                if (m.orchestrationData) {
                  return {
                    ...m,
                    isStreaming: false,
                    isSyncing: false,
                    orchestrationData: {
                      ...m.orchestrationData,
                      stoppedByUser: true,
                      agentStoppedByUser:
                        m.orchestrationData.mode === 'autonomous-agent'
                          ? true
                          : m.orchestrationData.agentStoppedByUser,
                      phaseLabelEn: 'Execution stopped by user',
                      phaseLabelFa: 'اجرا توسط کاربر متوقف شد',
                    },
                  };
                }
                const keptText = m.text.trim() ? m.text : sseAcc.accumulatedText;
                return keptText.trim().length > 0
                  ? {
                      ...m,
                      text: keptText,
                      isStreaming: false,
                      isSyncing: false,
                      isError: false,
                    }
                  : null;
              })
              .filter((m): m is ChatMessage => m !== null)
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
      isSubmittingRef.current = false;
      if (activeRequestAbortRef.current === requestAbortController) {
        activeRequestAbortRef.current = null;
        if (!enteredBackgroundSync) {
          setQueueState(null);
          setLoading(false);
          setLoadingStep('answering');
          setScrapingDomains([]);
        }
      }
    }
  };

  const recoverPendingChatJobs = useCallback(async () => {
    if (isRecoveringRef.current) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return;
    }

    const { active, expired } = loadPendingChatJobs();

    // Clear any stale syncing spinners for jobs older than 10 minutes (600,000 ms)
    if (expired.length > 0) {
      const expiredIds = new Set(expired.map((j) => j.assistantMessageId));
      setMessages((prev) =>
        prev
          .map((m) => {
            if (!expiredIds.has(m.id)) return m;
            if (!m.text.trim()) return null;
            return { ...m, isStreaming: false, isSyncing: false };
          })
          .filter((m): m is ChatMessage => m !== null)
      );
      if (active.length === 0 && !activeRequestAbortRef.current) {
        setLoading(false);
        setLoadingStep('answering');
      }
    }

    if (active.length === 0) return;

    const currentSessionId = activeSessionIdRef.current;
    const job: PendingChatJobRecord | undefined =
      active.find((entry) => entry.conversationId === currentSessionId) ??
      (currentSessionId === 'guest-session' ? active[0] : undefined);
    if (!job) return;

    // Skip polling if a live foreground stream for this exact job is still connected
    if (
      activeJobRef.current &&
      activeJobRef.current.jobId === job.jobId &&
      activeJobRef.current.liveStreamActive
    ) {
      return;
    }

    isRecoveringRef.current = true;
    userAbortedAgentRef.current = false;
    const pollAbortController = new AbortController();
    recoveryAbortRef.current = pollAbortController;

    activeJobRef.current = {
      jobId: job.jobId,
      resumeToken: job.resumeToken,
      backendBaseUrl: job.backendBaseUrl,
      assistantMessageId: job.assistantMessageId,
      liveStreamActive: false,
    };

    const ensureSyncingPlaceholderVisible = () => {
      setMessages((prev) => {
        const hasAssistant = prev.some((m) => m.id === job.assistantMessageId);
        const hasUser = job.userMessageId
          ? prev.some((m) => m.id === job.userMessageId)
          : true;
        let next = [...prev];
        if (!hasUser && job.userMessageId && job.userMessageText) {
          next.push({
            id: job.userMessageId,
            role: 'user',
            text: job.userMessageText,
          });
        }
        if (hasAssistant) {
          next = next.map((m) =>
            m.id === job.assistantMessageId
              ? { ...m, isStreaming: true, isSyncing: true, isError: false, chatJobId: job.jobId }
              : m
          );
        } else {
          next.push({
            id: job.assistantMessageId,
            role: 'assistant',
            text: '',
            isStreaming: true,
            isSyncing: true,
            isError: false,
            chatJobId: job.jobId,
          });
        }
        return next;
      });
    };

    const triggerSilentFallbackRetry = async (): Promise<boolean> => {
      if (job.retriedOnce || !job.promptPayload?.rawPrompt) {
        return false;
      }
      removePendingChatJob(job.jobId);
      removePendingChatJob(job.assistantMessageId);
      if (activeJobRef.current?.jobId === job.jobId) {
        activeJobRef.current = null;
      }

      const currentMsgs = messagesRef.current;
      const userIdx = job.userMessageId
        ? currentMsgs.findIndex((m) => m.id === job.userMessageId)
        : -1;
      const baseMsgs =
        userIdx >= 0
          ? currentMsgs.slice(0, userIdx)
          : currentMsgs.filter((m) => m.id !== job.assistantMessageId);
      const userMessage: ChatMessage =
        userIdx >= 0
          ? currentMsgs[userIdx]
          : {
              id: job.userMessageId || `user-${Date.now()}`,
              role: 'user',
              text: job.userMessageText || job.promptPayload.rawPrompt,
            };

      isRecoveringRef.current = false;
      recoveryAbortRef.current = null;

      await executeChatRequest({
        rawPrompt: job.promptPayload.rawPrompt,
        baseMessages: baseMsgs,
        userMsg: userMessage,
        attachmentsToSend: [],
        existingAssistantMsgId: job.assistantMessageId,
        isSilentRecoveryRetry: true,
      });
      return true;
    };

    try {
      ensureSyncingPlaceholderVisible();
      setLoading(true);
      setLoadingStep('syncing');

      if (!job.resumeToken) {
        const retried = await triggerSilentFallbackRetry();
        if (!retried) {
          removePendingChatJob(job.jobId);
          setMessages((prev) =>
            prev
              .map((m) =>
                m.id === job.assistantMessageId
                  ? m.text.trim()
                    ? { ...m, isStreaming: false, isSyncing: false }
                    : null
                  : m
              )
              .filter((m): m is ChatMessage => m !== null)
          );
          setLoading(false);
          setLoadingStep('answering');
        }
        return;
      }

      while (!pollAbortController.signal.aborted && !userAbortedAgentRef.current) {
        if (isPendingChatJobExpired(job, Date.now())) {
          removePendingChatJob(job.jobId);
          activeJobRef.current = null;
          setMessages((prev) =>
            prev
              .map((m) =>
                m.id === job.assistantMessageId
                  ? m.text.trim()
                    ? { ...m, isStreaming: false, isSyncing: false }
                    : null
                  : m
              )
              .filter((m): m is ChatMessage => m !== null)
          );
          setLoading(false);
          setLoadingStep('answering');
          return;
        }

        if (
          (typeof document !== 'undefined' && document.visibilityState === 'hidden') ||
          (typeof navigator !== 'undefined' && navigator.onLine === false)
        ) {
          // Pause silently while hidden/offline; next visibility/online event resumes polling.
          return;
        }

        const pollRes = await pollRemoteChatJob({
          backendBaseUrl: job.backendBaseUrl,
          jobId: job.jobId,
          resumeToken: job.resumeToken,
          signal: pollAbortController.signal,
        });

        if (pollAbortController.signal.aborted || userAbortedAgentRef.current) {
          return;
        }

        if (!pollRes.ok) {
          if (pollRes.networkError) {
            // Keep pending job & calm syncing state; next online/focus event retries.
            return;
          }
          if (pollRes.notFound) {
            const existingMsg = messagesRef.current.find(
              (m) => m.id === job.assistantMessageId
            );
            if (!existingMsg?.text?.trim()) {
              const retried = await triggerSilentFallbackRetry();
              if (retried) return;
            }
          }
          removePendingChatJob(job.jobId);
          activeJobRef.current = null;
          setMessages((prev) =>
            prev
              .map((m) =>
                m.id === job.assistantMessageId
                  ? m.text.trim()
                    ? { ...m, isStreaming: false, isSyncing: false }
                    : null
                  : m
              )
              .filter((m): m is ChatMessage => m !== null)
          );
          setLoading(false);
          setLoadingStep('answering');
          return;
        }

        const { snapshot } = pollRes;
        const patch = buildMessagePatchFromJobSnapshot(snapshot, isRtl);

        let updatedMessagesSnapshot: ChatMessage[] | null = null;
        setMessages((prev) => {
          const exists = prev.some((m) => m.id === job.assistantMessageId);
          const next = exists
            ? prev.map((m) =>
                m.id === job.assistantMessageId ? { ...m, ...patch } : m
              )
            : [
                ...prev,
                {
                  id: job.assistantMessageId,
                  role: 'assistant' as const,
                  text: patch.text ?? '',
                  ...patch,
                },
              ];
          updatedMessagesSnapshot = next;
          return next;
        });

        if (snapshot.status === 'queued' || snapshot.status === 'running') {
          if (snapshot.status === 'queued') {
            setLoadingStep('queued');
            setQueueState({
              jobId: snapshot.jobId,
              position: snapshot.queuePosition ?? 1,
              estimatedWaitSec: snapshot.estimatedWaitSec ?? 5,
            });
          } else {
            setQueueState(null);
            setLoadingStep('syncing');
          }
          updatePendingChatJob(job.jobId, { updatedAt: Date.now() });
          await new Promise<void>((resolve) => {
            const timer = window.setTimeout(resolve, PENDING_CHAT_JOB_POLL_INTERVAL_MS);
            pollAbortController.signal.addEventListener(
              'abort',
              () => {
                window.clearTimeout(timer);
                resolve();
              },
              { once: true }
            );
          });
          continue;
        }

        // Terminal status: done | error | cancelled
        setQueueState(null);
        removePendingChatJob(job.jobId);
        removePendingChatJob(job.assistantMessageId);
        activeJobRef.current = null;
        setLoading(false);
        setLoadingStep('answering');

        if (snapshot.status === 'done') {
          if (patch.text) {
            maybeAutoOpenArtifactsFromMessage(job.assistantMessageId, patch.text);
          }
          const guestRem = snapshot.metadata?.guestRemaining;
          if (!authStateRef.current.isAuthenticated && typeof guestRem === 'number') {
            setGuestRemaining(Math.max(0, guestRem));
            if (guestRem <= 0) {
              markGuestQuotaUsedInBrowser();
            }
          }
          if (
            authStateRef.current.isAuthenticated &&
            authStateRef.current.userId &&
            updatedMessagesSnapshot
          ) {
            persistSessionMessages(
              job.conversationId,
              updatedMessagesSnapshot,
              true,
              authStateRef.current.userId
            );
          }
        }
        return;
      }
    } finally {
      if (recoveryAbortRef.current === pollAbortController) {
        recoveryAbortRef.current = null;
      }
      isRecoveringRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRtl, persistSessionMessages, setGuestRemaining, setMessages]);

  recoverPendingChatJobsRef.current = recoverPendingChatJobs;

  // Trigger auto-recovery on mount, visibilitychange (visible), window focus, and network online
  useEffect(() => {
    void recoverPendingChatJobsRef.current();

    const handleResumeTrigger = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      void recoverPendingChatJobsRef.current();
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleResumeTrigger);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleResumeTrigger);
      window.addEventListener('online', handleResumeTrigger);
    }

    // Periodic expiration guard while open so stale spinners never persist past 10 minutes
    const expiryGuardTimer =
      typeof window !== 'undefined'
        ? window.setInterval(() => {
            const { expired } = loadPendingChatJobs();
            if (expired.length > 0) {
              void recoverPendingChatJobsRef.current();
            }
          }, Math.min(30_000, PENDING_CHAT_JOB_TTL_MS))
        : null;

    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleResumeTrigger);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleResumeTrigger);
        window.removeEventListener('online', handleResumeTrigger);
        if (expiryGuardTimer !== null) {
          window.clearInterval(expiryGuardTimer);
        }
      }
    };
  }, []);

  // Re-check pending jobs whenever session hydration restores messages on reload/PWA reopen
  useEffect(() => {
    const { active } = loadPendingChatJobs();
    if (active.length > 0 && !isRecoveringRef.current) {
      void recoverPendingChatJobsRef.current();
    }
  }, [messages.length]);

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
    if (guestLimitReached && !isByokActive(byokConfig)) {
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
      const { parseCrawlCommandArgs } = await import('../../services/scraper');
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

    if (guestLimitReached && !isByokActive(byokConfig)) {
      openGuestAuthModal();
      return;
    }
    const attachmentsToSend = textToSend ? [] : pendingAttachments;
    if ((!rawText && attachmentsToSend.length === 0) || loading || isSubmittingRef.current) {
      return;
    }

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
    if (guestLimitReached && !isByokActive(byokConfig)) {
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

  const retryAfterTrafficNotice = useCallback(() => {
    if (!trafficNotice || trafficNotice.retryAfterSec > 0 || loading || isSubmittingRef.current) {
      return;
    }
    const prompt = trafficNotice.retryPrompt;
    setTrafficNotice(null);
    setQuotaCooldownSec(0);
    if (prompt) {
      void sendMessage(prompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trafficNotice, loading]);

  return {
    loading,
    loadingStep,
    scrapingDomains,
    orchestratingSpecialists,
    quotaCooldownSec,
    setQuotaCooldownSec,
    queueState,
    trafficNotice,
    dismissTrafficNotice,
    retryAfterTrafficNotice,
    byokNotice,
    dismissByokNotice,
    handleResolveAgentConfirmation,
    handleStopActiveOrchestration,
    resetForNewChat,
    executeChatRequest,
    sendVoiceMessage,
    handleRetryErrorMessage,
    sendMessage,
    handleSaveEditedMessage,
    handleResumeOrchestrationJob,
  };
}
