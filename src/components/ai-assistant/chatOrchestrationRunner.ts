import {
  buildAiEndpointUrl,
  isManualAbortLike,
  type AiRoutingMode,
} from '../../utils/aiBackendRouting';
import { setClientProxySettings } from '../../services/llm';
import { orchestrator, type SpecializedModeId } from '../../services/orchestrator';
import type { TierActorContext } from '../../services/tiers';
import type {
  AcademicPaperConfig,
  OrchestrationLiveState,
} from '../../services/promptEngine';
import type { PendingChatAttachment } from '../../utils/chatAttachmentUtils';
import { runClientGeminiFailover } from './geminiFailover';
import { isLikelyBackgroundDisconnectError } from './pendingChatJob';
import type {
  ChatAuthSnapshot,
  ChatMessage,
  ChatPageContext,
  OrchestrationJobTarget,
} from './types';

export interface RunSpecializedOrchestrationArgs {
  mode: SpecializedModeId;
  rawPrompt: string;
  composedSystemPrompt: string;
  historySnapshot: Array<{ role: 'user' | 'assistant'; text: string }>;
  attachmentsToSend: PendingChatAttachment[];
  spiderActor: TierActorContext;
  originAuth: ChatAuthSnapshot;
  isRtl: boolean;
  language: string;
  routingMode: AiRoutingMode;
  pageContext: ChatPageContext;
  academicConfig: AcademicPaperConfig;
  resumeJobId?: string;
  requestAbortController: AbortController;
  activeRequestAbortRef: React.MutableRefObject<AbortController | null>;
  agentConfirmResolverRef: React.MutableRefObject<((approved: boolean) => void) | null>;
  orchestrationJobPromptsRef: React.MutableRefObject<
    Record<string, OrchestrationJobTarget>
  >;
  streamingMsgId: string;
  targetSessionId: string;
  messagesWithUser: ChatMessage[];
  initialOrchestrationData?: OrchestrationLiveState;
  canUpdateLiveView: () => boolean;
  upsertStreamingAssistantMessage: (patch: Partial<ChatMessage>) => void;
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  setLoading: React.Dispatch<React.SetStateAction<boolean>>;
  persistSessionMessages: (
    targetSessionId: string,
    nextMessages: ChatMessage[],
    touchTimestamp: boolean,
    expectedUserId?: string
  ) => void;
  maybeAutoOpenArtifactsFromMessage: (msgId: string, msgText: string) => void;
  openGuestAuthModal: () => void;
}

export async function runSpecializedOrchestrationMode(
  args: RunSpecializedOrchestrationArgs
): Promise<void> {
  const {
    mode,
    rawPrompt,
    composedSystemPrompt,
    historySnapshot,
    attachmentsToSend,
    spiderActor,
    originAuth,
    isRtl,
    language,
    routingMode,
    pageContext,
    academicConfig,
    resumeJobId,
    requestAbortController,
    activeRequestAbortRef,
    agentConfirmResolverRef,
    orchestrationJobPromptsRef,
    streamingMsgId,
    targetSessionId,
    messagesWithUser,
    canUpdateLiveView,
    upsertStreamingAssistantMessage,
    setMessages,
    setLoading,
    persistSessionMessages,
    maybeAutoOpenArtifactsFromMessage,
    openGuestAuthModal,
  } = args;

  let accumulatedText = '';
  let persistedOrchestrationSignature = '';
  let streamedOrchestrationData = args.initialOrchestrationData;

  setClientProxySettings({
    proxyEndpoint: buildAiEndpointUrl('/api/llm/chat'),
    authBearerToken: originAuth.authToken || undefined,
    routingMode,
    isPipeline: true,
  });

  try {
    const modeRes = await orchestrator.runMode({
      mode,
      prompt: rawPrompt,
      systemPrompt: composedSystemPrompt,
      history: historySnapshot.map((h) => ({
        role: h.role === 'assistant' ? ('assistant' as const) : ('user' as const),
        content: h.text,
      })),
      attachments: attachmentsToSend.map((att) => ({
        mimeType: att.mimeType,
        sizeBytes: att.size,
        name: att.name,
        dataBase64: att.base64Data,
      })),
      actor: spiderActor,
      authBearerToken: originAuth.authToken || undefined,
      language: isRtl ? 'fa' : 'en',
      academicConfig: mode === 'academic-writer' ? academicConfig : undefined,
      resumeJobId,
      signal: requestAbortController.signal,
      onStateChange: (nextState) => {
        streamedOrchestrationData = nextState;
        if (nextState.jobId) {
          orchestrationJobPromptsRef.current[nextState.jobId] = {
            mode,
            prompt: rawPrompt,
          };
        }
        upsertStreamingAssistantMessage({
          text: accumulatedText,
          isStreaming: !nextState.stoppedByUser,
          orchestrationData: nextState,
        });
        const checkpointSignature = JSON.stringify({
          jobId: nextState.jobId,
          mode: nextState.mode,
          symphonyTimeline: nextState.symphonyTimeline?.map(({ id, status, detail }) => ({
            id,
            status,
            detail,
          })),
          symphonyDebateLog: nextState.symphonyDebateLog?.map(
            ({ role, model, status, content }) => ({ role, model, status, content })
          ),
          symphonySpecialists: nextState.symphonySpecialists?.map(
            ({ id, status, model }) => ({ id, status, model })
          ),
          agentSteps: nextState.agentSteps?.map(({ id, status, attempts, summary }) => ({
            id,
            status,
            attempts,
            summary,
          })),
          academicSections: nextState.academicSections?.map(({ id, status, model }) => ({
            id,
            status,
            model,
          })),
        });
        if (
          checkpointSignature !== persistedOrchestrationSignature &&
          originAuth.isAuthenticated &&
          originAuth.userId
        ) {
          persistedOrchestrationSignature = checkpointSignature;
          const checkpointMessage: ChatMessage = {
            id: streamingMsgId,
            role: 'assistant',
            text: accumulatedText,
            isStreaming: !nextState.stoppedByUser,
            orchestrationData: nextState,
          };
          persistSessionMessages(
            targetSessionId,
            [
              ...messagesWithUser.filter((message) => message.id !== streamingMsgId),
              checkpointMessage,
            ],
            false,
            originAuth.userId
          );
        }
      },
      onDelta: (chunk) => {
        accumulatedText += chunk;
        upsertStreamingAssistantMessage({
          text: accumulatedText,
          isStreaming: true,
          orchestrationData: streamedOrchestrationData,
        });
      },
      onRequestConfirmation: () =>
        new Promise<boolean>((resolve) => {
          agentConfirmResolverRef.current = resolve;
        }),
    });

    if (modeRes.blockedByTier) {
      const blockedMsg: ChatMessage = {
        id: streamingMsgId,
        role: 'assistant',
        text:
          modeRes.blockedByTier.reason ||
          (isRtl
            ? 'این حالت تخصصی برای سطح حساب فعلی شما فعال نیست. لطفاً وارد شوید یا حساب خود را ارتقا دهید.'
            : 'This specialized orchestration mode requires a higher account tier. Please sign in or upgrade.'),
        isError: true,
        isStreaming: false,
      };
      if (canUpdateLiveView()) {
        setMessages((prev) =>
          prev.map((m) => (m.id === streamingMsgId ? blockedMsg : m))
        );
      }
      if (!originAuth.isAuthenticated) {
        openGuestAuthModal();
      }
      return;
    }

    const finalAnswer =
      modeRes.finalText ||
      accumulatedText ||
      (modeRes.stoppedByUser
        ? isRtl
          ? 'اجرا توسط کاربر متوقف شد. می‌توانید از آخرین نقطه ذخیره ادامه دهید.'
          : 'Execution stopped by user. You can resume from the last saved checkpoint.'
        : '');

    const finalAssistantMsg: ChatMessage = {
      id: streamingMsgId,
      role: 'assistant',
      text: finalAnswer,
      isStreaming: false,
      orchestrationData: modeRes.state ?? streamedOrchestrationData,
    };

    if (canUpdateLiveView()) {
      setMessages((prev) =>
        prev.map((m) => (m.id === streamingMsgId ? finalAssistantMsg : m))
      );
      if (finalAnswer) {
        maybeAutoOpenArtifactsFromMessage(streamingMsgId, finalAnswer);
      }
    }
    if (originAuth.isAuthenticated && originAuth.userId) {
      persistSessionMessages(
        targetSessionId,
        [...messagesWithUser, finalAssistantMsg],
        true,
        originAuth.userId
      );
    }
  } catch (orchErr) {
    if (
      !accumulatedText.trim() &&
      !isManualAbortLike(orchErr, requestAbortController.signal) &&
      activeRequestAbortRef.current === requestAbortController
    ) {
      try {
        const failover = await runClientGeminiFailover({
          rawPrompt,
          systemPrompt: composedSystemPrompt,
          history: historySnapshot,
          language,
          pageContext,
          webScrape: false,
          artifactMode: false,
          authToken: originAuth.authToken,
          signal: requestAbortController.signal,
          isRtl,
        });
        if (failover.ok && failover.reply) {
          const recoveredMsg: ChatMessage = {
            id: streamingMsgId,
            role: 'assistant',
            text: failover.reply,
            isStreaming: false,
            intent: failover.intent,
            refinedPrompt: failover.refinedPrompt,
            debugMeta: failover.debugMeta,
            routePath: 'gemini-failover',
            failoverNotice: failover.failoverNotice,
            orchestrationData: streamedOrchestrationData,
          };
          if (canUpdateLiveView()) {
            setMessages((prev) =>
              prev.map((m) => (m.id === streamingMsgId ? recoveredMsg : m))
            );
            maybeAutoOpenArtifactsFromMessage(streamingMsgId, failover.reply);
          }
          if (originAuth.isAuthenticated && originAuth.userId) {
            persistSessionMessages(
              targetSessionId,
              [...messagesWithUser, recoveredMsg],
              true,
              originAuth.userId
            );
          }
          return;
        }
      } catch {
        // Fall through to structured error message if failover itself fails or aborts
      }
    }

    const isHidden =
      typeof document !== 'undefined' && document.visibilityState === 'hidden';
    const userStopped = isManualAbortLike(orchErr, requestAbortController.signal);
    if (!userStopped && isLikelyBackgroundDisconnectError(orchErr, false, isHidden)) {
      const pausedState: OrchestrationLiveState | undefined = streamedOrchestrationData
        ? {
            ...streamedOrchestrationData,
            canResume: Boolean(streamedOrchestrationData.jobId),
            phaseLabelEn: 'Syncing response from background...',
            phaseLabelFa: 'در حال دریافت ادامه پاسخ از پس‌زمینه...',
          }
        : undefined;
      const syncingMsg: ChatMessage = {
        id: streamingMsgId,
        role: 'assistant',
        text: accumulatedText,
        isError: false,
        isStreaming: false,
        isSyncing: true,
        ...(pausedState ? { orchestrationData: pausedState } : {}),
      };
      if (canUpdateLiveView()) {
        setMessages((prev) =>
          prev.map((m) => (m.id === streamingMsgId ? syncingMsg : m))
        );
      }
      if (originAuth.isAuthenticated && originAuth.userId) {
        persistSessionMessages(
          targetSessionId,
          [...messagesWithUser, syncingMsg],
          false,
          originAuth.userId
        );
      }
      return;
    }

    const errText =
      orchErr instanceof Error
        ? orchErr.message
        : isRtl
          ? 'خطا در اجرای حالت تخصصی.'
          : 'Specialized orchestration mode failed.';
    const errMsg: ChatMessage = {
      id: streamingMsgId,
      role: 'assistant',
      text: errText,
      isError: true,
      isStreaming: false,
      isSyncing: false,
      orchestrationData: streamedOrchestrationData,
    };
    if (canUpdateLiveView()) {
      setMessages((prev) =>
        prev.map((m) => (m.id === streamingMsgId ? errMsg : m))
      );
    }
  } finally {
    if (activeRequestAbortRef.current === requestAbortController) {
      activeRequestAbortRef.current = null;
    }
    if (canUpdateLiveView()) {
      setLoading(false);
    }
  }
}
