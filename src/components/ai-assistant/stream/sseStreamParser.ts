import type {
  PromptEngineDebugMeta,
  OrchestrationLiveState,
} from '../../../services/promptEngine';
import type { ChatWebMedia } from '../../../utils/chatHistoryStorage';
import type {
  AiRoutePath,
  AiBackendReasonCode,
} from '../../../utils/aiBackendRouting';
import {
  type AiSseErrorPayload,
  buildModelNetworkDiagnostic,
  buildStreamErrorDebugMeta,
} from '../aiApiClient';
import type { ChatLoadingStep, ChatMessage } from '../types';

export interface SseStreamAccumulator {
  accumulatedText: string;
  hasReceivedFirstDelta: boolean;
  streamedIntent?: string;
  streamedRefinedPrompt?: string;
  streamedDebugMeta?: PromptEngineDebugMeta;
  streamedWebMedia?: ChatWebMedia;
  streamedOrchestrationData?: OrchestrationLiveState;
}

export interface SseEventHandlerCallbacks {
  setLoadingStep: (step: ChatLoadingStep) => void;
  setOrchestratingSpecialists: (specialists: string[]) => void;
  setScrapingDomains: (domains: string[]) => void;
  applyTranscribedVoiceText: (transcript: string) => void;
  upsertStreamingAssistantMessage: (patch: Partial<ChatMessage>) => void;
  streamMessageCreated: boolean;
  resolvedChatModel: string;
}

export function handleSseEvent(
  eventName: string,
  rawData: string,
  acc: SseStreamAccumulator,
  cb: SseEventHandlerCallbacks
): {
  isDone: boolean;
  donePayload?: Record<string, unknown>;
  errorPayload?: AiSseErrorPayload;
} {
  let payload: Record<string, unknown> = {};
  try {
    payload = JSON.parse(rawData) as Record<string, unknown>;
  } catch {
    return { isDone: false };
  }

  if (eventName === 'stage') {
    const phase = payload.phase;
    if (
      phase === 'refining' ||
      phase === 'orchestrating' ||
      phase === 'synthesizing' ||
      phase === 'searching' ||
      phase === 'scraping' ||
      phase === 'answering'
    ) {
      cb.setLoadingStep(phase);
      if (phase === 'refining' || phase === 'answering') {
        cb.setOrchestratingSpecialists([]);
      }
    }
    if (Array.isArray(payload.specialists)) {
      cb.setOrchestratingSpecialists(
        payload.specialists
          .filter((s): s is string => typeof s === 'string')
          .map((s) => s.split('/').pop() || s)
      );
    }
    if (Array.isArray(payload.domains)) {
      cb.setScrapingDomains(
        payload.domains.filter((d): d is string => typeof d === 'string')
      );
    }
    return { isDone: false };
  }

  if (eventName === 'refined') {
    if (typeof payload.intent === 'string') acc.streamedIntent = payload.intent;
    if (typeof payload.refinedPrompt === 'string') {
      acc.streamedRefinedPrompt = payload.refinedPrompt;
    }
    if (payload.debugMeta && typeof payload.debugMeta === 'object') {
      acc.streamedDebugMeta = payload.debugMeta as PromptEngineDebugMeta;
    }
    if (typeof payload.transcribedText === 'string') {
      cb.applyTranscribedVoiceText(payload.transcribedText);
    }
    if (cb.streamMessageCreated) {
      cb.upsertStreamingAssistantMessage({
        intent: acc.streamedIntent,
        refinedPrompt: acc.streamedRefinedPrompt,
        ...(acc.streamedDebugMeta ? { debugMeta: acc.streamedDebugMeta } : {}),
      });
    }
    return { isDone: false };
  }

  if (eventName === 'orchestration') {
    acc.streamedOrchestrationData = payload as unknown as OrchestrationLiveState;
    cb.upsertStreamingAssistantMessage({
      orchestrationData: acc.streamedOrchestrationData,
    });
    return { isDone: false };
  }

  if (eventName === 'media') {
    acc.streamedWebMedia = payload as unknown as ChatWebMedia;
    cb.upsertStreamingAssistantMessage({
      webMedia: acc.streamedWebMedia,
    });
    return { isDone: false };
  }

  if (eventName === 'delta') {
    const deltaText = typeof payload.text === 'string' ? payload.text : '';
    if (deltaText) {
      acc.hasReceivedFirstDelta = true;
      cb.setLoadingStep('answering');
      acc.accumulatedText += deltaText;
      cb.upsertStreamingAssistantMessage({
        text: acc.accumulatedText,
        isStreaming: true,
      });
    }
    return { isDone: false };
  }

  if (eventName === 'done') {
    if (typeof payload.transcribedText === 'string') {
      cb.applyTranscribedVoiceText(payload.transcribedText);
    }
    return { isDone: true, donePayload: payload };
  }

  if (eventName === 'error') {
    const existingDiag =
      payload.diagnostic && typeof payload.diagnostic === 'object'
        ? (payload.diagnostic as Record<string, unknown>)
        : undefined;
    const errorPayload: AiSseErrorPayload = {
      error: typeof payload.error === 'string' ? payload.error : undefined,
      code: typeof payload.code === 'string' ? payload.code : undefined,
      retryAfterSec:
        typeof payload.retryAfterSec === 'number' ? payload.retryAfterSec : undefined,
      model: typeof payload.model === 'string' ? payload.model : undefined,
      detail: typeof payload.detail === 'string' ? payload.detail : undefined,
      debugMeta:
        payload.debugMeta && typeof payload.debugMeta === 'object'
          ? (payload.debugMeta as PromptEngineDebugMeta)
          : undefined,
      diagnostic: buildModelNetworkDiagnostic({
        resolvedChatModel: cb.resolvedChatModel,
        internalModelId:
          existingDiag && 'internalModelId' in existingDiag
            ? String(existingDiag.internalModelId ?? cb.resolvedChatModel)
            : cb.resolvedChatModel,
        stage: 'chat',
        failingLayer: 'upstream',
        error: (payload.detail as string) || (payload.error as string),
        existing: existingDiag,
      }),
    };
    return { isDone: false, errorPayload };
  }

  return { isDone: false };
}

export function buildFinalAssistantMessage(params: {
  streamingMsgId: string;
  payload: Record<string, unknown>;
  accumulatedText: string;
  streamedIntent?: string;
  streamedRefinedPrompt?: string;
  streamedDebugMeta?: PromptEngineDebugMeta;
  streamedWebMedia?: ChatWebMedia;
  streamedOrchestrationData?: OrchestrationLiveState;
  activeRoutePath: AiRoutePath;
  activeRouteReasonCode: AiBackendReasonCode;
  activeRouteReasonLabel: string;
  routeFailoverNotice?: string;
  useWebScrape: boolean;
  isRtl: boolean;
}): ChatMessage {
  const finalReply =
    typeof params.payload.reply === 'string' && params.payload.reply.trim()
      ? params.payload.reply
      : params.accumulatedText ||
        (params.isRtl ? 'پاسخی دریافت نشد.' : 'No response received.');
  const finalWebMedia =
    (params.payload.webMedia as ChatWebMedia | undefined) ?? params.streamedWebMedia;
  const baseFinalDebugMeta =
    (params.payload.debugMeta as PromptEngineDebugMeta | undefined) ??
    params.streamedDebugMeta;
  const finalDebugMeta: PromptEngineDebugMeta | undefined = baseFinalDebugMeta
    ? {
        ...baseFinalDebugMeta,
        routePath: baseFinalDebugMeta.routePath ?? params.activeRoutePath,
        routeReasonCode:
          baseFinalDebugMeta.routeReasonCode ?? params.activeRouteReasonCode,
        routeReasonLabel:
          baseFinalDebugMeta.routeReasonLabel ?? params.activeRouteReasonLabel,
        ...(params.routeFailoverNotice && !baseFinalDebugMeta.failoverNotice
          ? { failoverNotice: params.routeFailoverNotice }
          : {}),
      }
    : undefined;
  const finalOrchestrationData =
    (params.payload.orchestrationData as OrchestrationLiveState | undefined) ??
    finalDebugMeta?.orchestrationData ??
    params.streamedOrchestrationData;

  return {
    id: params.streamingMsgId,
    role: 'assistant',
    text: finalReply,
    isStreaming: false,
    intent:
      typeof params.payload.intent === 'string'
        ? params.payload.intent
        : params.streamedIntent,
    refinedPrompt:
      typeof params.payload.refinedPrompt === 'string'
        ? params.payload.refinedPrompt
        : params.streamedRefinedPrompt,
    ...(finalDebugMeta ? { debugMeta: finalDebugMeta } : {}),
    routePath: finalDebugMeta?.routePath ?? params.activeRoutePath,
    routeReasonCode:
      finalDebugMeta?.routeReasonCode ?? params.activeRouteReasonCode,
    routeReasonLabel:
      finalDebugMeta?.routeReasonLabel ?? params.activeRouteReasonLabel,
    ...(params.routeFailoverNotice
      ? { failoverNotice: params.routeFailoverNotice }
      : {}),
    webScrapeUsed: Boolean(params.payload.webScrapeUsed ?? params.useWebScrape),
    ...(finalWebMedia ? { webMedia: finalWebMedia } : {}),
    ...(finalOrchestrationData
      ? { orchestrationData: finalOrchestrationData }
      : {}),
  };
}

export function buildStreamErrorChatMessage(params: {
  streamError: AiSseErrorPayload;
  streamedDebugMeta?: PromptEngineDebugMeta;
  streamedIntent?: string;
  streamedRefinedPrompt?: string;
  streamedWebMedia?: ChatWebMedia;
  rawPrompt: string;
  isRtl: boolean;
  useWebScrape: boolean;
}): ChatMessage {
  const errText =
    params.streamError.error ||
    (params.isRtl
      ? 'در حال حاضر دریافت پاسخ ممکن نیست. لطفاً دوباره امتحان کنید.'
      : 'Unable to reach the assistant right now. Please try again.');
  const errorDebugMeta = buildStreamErrorDebugMeta({
    errPayload: params.streamError,
    streamedDebugMeta: params.streamedDebugMeta,
    streamedIntent: params.streamedIntent,
    streamedRefinedPrompt: params.streamedRefinedPrompt,
    rawPrompt: params.rawPrompt,
    isRtl: params.isRtl,
    useWebScrape: params.useWebScrape,
  });

  return {
    id: `err-${Date.now()}`,
    role: 'assistant',
    text: errText,
    isError: true,
    ...(params.streamedIntent ? { intent: params.streamedIntent } : {}),
    ...(params.streamError.detail || params.streamedRefinedPrompt
      ? { refinedPrompt: params.streamError.detail || params.streamedRefinedPrompt }
      : {}),
    ...(errorDebugMeta ? { debugMeta: errorDebugMeta } : {}),
    ...(params.streamError.diagnostic
      ? { diagnostic: params.streamError.diagnostic }
      : {}),
    ...(params.streamedWebMedia ? { webMedia: params.streamedWebMedia } : {}),
  };
}
