import { GEMINI_MODELS, DEFAULT_FAST_CHAT_MODEL_ID } from '../../../services/modelConfig';
import type { PromptEngineDebugMeta, OrchestrationLiveState } from '../../../services/promptEngine';
import type { ChatWebMedia } from '../../../utils/chatHistoryStorage';
import type { AiRoutePath, AiBackendReasonCode } from '../../../utils/aiBackendRouting';
import {
  type AiChatJsonResponse,
  type AiChatRequestPayload,
  buildStreamErrorDebugMeta,
  postAiChatRequest,
} from '../aiApiClient';
import { runClientGeminiFailover } from '../geminiFailover';
import type { ChatMessage, ChatPageContext } from '../types';

export interface GeminiFailoverParams {
  rawPrompt: string;
  composedSystemPrompt: string;
  historySnapshot: Array<{ role: 'user' | 'assistant'; text: string }>;
  language: string;
  pageContext: ChatPageContext;
  useWebScrape: boolean;
  useArtifactMode: boolean;
  authToken?: string;
  signal: AbortSignal;
  isRtl: boolean;
  streamingMsgId: string;
  streamedIntent?: string;
  streamedRefinedPrompt?: string;
  baseMessagesWithUser: ChatMessage[];
  canUpdateLiveView: () => boolean;
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  maybeAutoOpenArtifactsFromMessage: (id: string, text: string) => void;
  updateGuestQuotaAfterReply: (remaining: unknown) => void;
  persistSessionMessages?: () => void;
}

export async function executeClientGeminiFailover(
  params: GeminiFailoverParams
): Promise<boolean> {
  const failover = await runClientGeminiFailover({
    rawPrompt: params.rawPrompt,
    systemPrompt: params.composedSystemPrompt,
    history: params.historySnapshot,
    language: params.language,
    pageContext: params.pageContext,
    webScrape: params.useWebScrape,
    artifactMode: params.useArtifactMode,
    authToken: params.authToken,
    signal: params.signal,
    isRtl: params.isRtl,
  });
  if (!failover.ok || !failover.reply) {
    return false;
  }
  const recoveredMsg: ChatMessage = {
    id: params.streamingMsgId,
    role: 'assistant',
    text: failover.reply,
    isStreaming: false,
    intent: failover.intent ?? params.streamedIntent,
    refinedPrompt: failover.refinedPrompt ?? params.streamedRefinedPrompt,
    ...(failover.debugMeta ? { debugMeta: failover.debugMeta } : {}),
    routePath: 'gemini-failover',
    failoverNotice: failover.failoverNotice,
    webScrapeUsed: params.useWebScrape,
  };
  const messagesWithReply = [...params.baseMessagesWithUser, recoveredMsg];
  if (params.canUpdateLiveView()) {
    params.setMessages(messagesWithReply);
    params.maybeAutoOpenArtifactsFromMessage(recoveredMsg.id, recoveredMsg.text);
  }
  params.updateGuestQuotaAfterReply(failover.guestRemaining);
  if (params.persistSessionMessages) {
    params.persistSessionMessages();
  }
  return true;
}

export async function executeJsonFallbackRequest(params: {
  baseRequestPayload: Record<string, unknown>;
  originAuth: { authToken?: string; isAuthenticated: boolean; userId?: string };
  signal: AbortSignal;
  aiRoutingMode: any;
  resolvedChatModel: string;
  isPipelineRequest: boolean;
  aiThinkingLevel?: string;
  historySnapshot: Array<{ role: 'user' | 'assistant'; text: string }>;
  apiAttachments: unknown[];
  rawPrompt: string;
  composedSystemPrompt: string;
  isRtl: boolean;
  streamingMsgId: string;
  streamedIntent?: string;
  streamedRefinedPrompt?: string;
  streamedDebugMeta?: PromptEngineDebugMeta;
  streamedWebMedia?: ChatWebMedia;
  streamedOrchestrationData?: OrchestrationLiveState;
  useWebScrape: boolean;
  baseMessagesWithUser: ChatMessage[];
  baseMessages: ChatMessage[];
  canUpdateLiveView: () => boolean;
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  maybeAutoOpenArtifactsFromMessage: (id: string, text: string) => void;
  updateGuestQuotaAfterReply: (remaining: unknown) => void;
  applyTranscribedVoiceText: (t: string) => void;
  markGuestQuotaUsedInBrowser: () => void;
  setGuestRemaining: (n: number) => void;
  openGuestAuthModal: () => void;
  persistSessionMessages?: (msgs: ChatMessage[]) => void;
  onRouteResolved: (
    routePath: AiRoutePath,
    reasonCode: AiBackendReasonCode,
    reasonLabel: string
  ) => void;
}): Promise<void> {
  const fallbackRes = await postAiChatRequest({
    payload: {
      ...params.baseRequestPayload,
      stream: false,
    } as unknown as AiChatRequestPayload,
    authToken: params.originAuth.authToken,
    accept: 'application/json',
    signal: params.signal,
    routingMode: params.aiRoutingMode,
    resolvedModelId: params.resolvedChatModel,
    isPipeline: params.isPipelineRequest,
    thinkingLevel: params.aiThinkingLevel,
    historyCount: params.historySnapshot.length,
    attachmentCount: params.apiAttachments.length,
    promptChars: params.rawPrompt.length + params.composedSystemPrompt.length,
    onRouteResolved: (nextRoutePath, _target, decision) => {
      if (decision) {
        params.onRouteResolved(
          nextRoutePath,
          decision.reasonCode,
          params.isRtl ? decision.labelFa : decision.labelEn
        );
      }
    },
  });
  const fallbackJson = (await fallbackRes
    .json()
    .catch(() => null)) as AiChatJsonResponse | null;

  if (fallbackRes.ok && fallbackJson?.reply) {
    if (typeof fallbackJson.transcribedText === 'string') {
      params.applyTranscribedVoiceText(fallbackJson.transcribedText);
    }
    const recoveredOrch =
      fallbackJson.orchestrationData ??
      fallbackJson.debugMeta?.orchestrationData ??
      params.streamedOrchestrationData;
    const recoveredMsg: ChatMessage = {
      id: params.streamingMsgId,
      role: 'assistant',
      text: fallbackJson.reply,
      isStreaming: false,
      intent: fallbackJson.intent ?? params.streamedIntent,
      refinedPrompt: fallbackJson.refinedPrompt ?? params.streamedRefinedPrompt,
      ...(fallbackJson.debugMeta || params.streamedDebugMeta
        ? { debugMeta: fallbackJson.debugMeta ?? params.streamedDebugMeta }
        : {}),
      webScrapeUsed: Boolean(fallbackJson.webScrapeUsed ?? params.useWebScrape),
      ...(fallbackJson.webMedia || params.streamedWebMedia
        ? { webMedia: fallbackJson.webMedia ?? params.streamedWebMedia }
        : {}),
      ...(recoveredOrch ? { orchestrationData: recoveredOrch } : {}),
    };
    const messagesWithReply = [...params.baseMessagesWithUser, recoveredMsg];
    if (params.canUpdateLiveView()) {
      params.setMessages(messagesWithReply);
      params.maybeAutoOpenArtifactsFromMessage(recoveredMsg.id, recoveredMsg.text);
    }
    params.updateGuestQuotaAfterReply(fallbackJson.guestRemaining);
    if (params.persistSessionMessages) {
      params.persistSessionMessages(messagesWithReply);
    }
  } else if (fallbackJson?.code === 'GUEST_LIMIT_REACHED') {
    params.markGuestQuotaUsedInBrowser();
    params.setGuestRemaining(0);
    if (params.canUpdateLiveView()) {
      params.setMessages(params.baseMessages);
    }
    params.openGuestAuthModal();
  } else if (params.canUpdateLiveView()) {
    const fallbackErrorDebugMeta = buildStreamErrorDebugMeta({
      errPayload: fallbackJson,
      streamedDebugMeta: params.streamedDebugMeta,
      streamedIntent: params.streamedIntent,
      streamedRefinedPrompt: params.streamedRefinedPrompt,
      rawPrompt: params.rawPrompt,
      isRtl: params.isRtl,
      useWebScrape: params.useWebScrape,
    });
    params.setMessages([
      ...params.baseMessagesWithUser,
      {
        id: `err-${Date.now()}`,
        role: 'assistant',
        text:
          fallbackJson?.error ||
          (params.isRtl
            ? 'ارتباط استریم پاسخ قطع شد. لطفاً دوباره امتحان کنید.'
            : 'The live response stream was interrupted. Please try again.'),
        isError: true,
        ...(fallbackJson?.detail || params.streamedRefinedPrompt
          ? { refinedPrompt: fallbackJson?.detail || params.streamedRefinedPrompt }
          : {}),
        ...(fallbackErrorDebugMeta ? { debugMeta: fallbackErrorDebugMeta } : {}),
        ...(params.streamedWebMedia ? { webMedia: params.streamedWebMedia } : {}),
      },
    ]);
  }
}

export function buildNonStreamingErrorDebugMeta(params: {
  dataJson: AiChatJsonResponse | null;
  resolvedChatModel: string;
  rawPrompt: string;
  isRtl: boolean;
  useWebScrape: boolean;
}): PromptEngineDebugMeta | undefined {
  if (params.dataJson?.debugMeta) return params.dataJson.debugMeta;
  if (params.dataJson?.code || params.dataJson?.detail || params.dataJson?.model) {
    return {
      status: 'fallback',
      intent: 'error',
      complexity: 'low',
      language: params.isRtl ? 'fa' : 'en',
      domain: 'diagnostics',
      assignedPersona: 'System Diagnostics',
      needsRefinement: false,
      needsWebSearch: params.useWebScrape,
      scrapeMode: params.useWebScrape ? 'google_search_only' : 'none',
      searchQueries: [],
      expectedFormat: 'Error diagnostics',
      compiledPrompt: params.rawPrompt,
      stage1Model: GEMINI_MODELS.PROMPT_REFINER_TEXT,
      stage2Model:
        params.dataJson.model ||
        params.resolvedChatModel ||
        DEFAULT_FAST_CHAT_MODEL_ID,
      ...(params.dataJson.model ? { attemptedModels: [params.dataJson.model] } : {}),
      ...(params.dataJson.code ? { errorCode: params.dataJson.code } : {}),
      ...(params.dataJson.detail ? { errorDetail: params.dataJson.detail } : {}),
      latencyMs: 0,
    };
  }
  return undefined;
}
