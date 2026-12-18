import {
  fetchAiWithVercelFallback,
  type AiRoutePath,
  type AiRouteResolution,
  type AiRouteTarget,
  type AiRoutingMode,
} from '../../utils/aiBackendRouting';
import { getOrComputeDeviceFingerprint } from '../../utils/deviceFingerprint';
import {
  createAiNetworkDiagnostic,
  type AiNetworkDiagnostic,
} from '../../utils/networkErrors';
import { CHAT_MODEL_CATALOG, GEMINI_MODELS } from '../../services/modelConfig';
import type {
  AcademicPaperConfig,
  OrchestrationLiveState,
  PromptEngineDebugMeta,
} from '../../services/promptEngine';
import type { ChatWebMedia } from '../../utils/chatHistoryStorage';
import type { AgenticDocumentFormat } from '../../utils/agenticDocumentExport';
import type { NvidiaCuoptSkillId } from '../../services/nvidiaCuoptSkills';
import type { ChatAudioInput, ChatPageContext } from './types';

export interface AiChatApiAttachment {
  kind: 'image' | 'text';
  name: string;
  mimeType: string;
  data?: string;
  textContent?: string;
}

export interface AiChatRequestPayload {
  prompt: string;
  systemPrompt?: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  language: string;
  model?: string;
  fastDirect?: boolean;
  pageContext: ChatPageContext;
  webScrape: boolean;
  artifactMode: boolean;
  cuoptSkills?: NvidiaCuoptSkillId[];
  documentFormat?: AgenticDocumentFormat;
  academicConfig?: AcademicPaperConfig;
  stream: boolean;
  guestFingerprint: string;
  attachments?: AiChatApiAttachment[];
  audioInput?: ChatAudioInput;
  clientJobId?: string;
}

export interface AiChatJsonResponse {
  reply?: string;
  error?: string;
  messageFa?: string;
  messageEn?: string;
  code?: string;
  model?: string;
  detail?: string;
  retryAfterSec?: number;
  guestRemaining?: number;
  intent?: string;
  refinedPrompt?: string;
  debugMeta?: PromptEngineDebugMeta;
  diagnostic?: AiNetworkDiagnostic;
  orchestrationData?: OrchestrationLiveState;
  transcribedText?: string;
  webScrapeUsed?: boolean;
  webMedia?: ChatWebMedia;
  jobId?: string;
  resumeToken?: string;
}

export interface AiSseErrorPayload {
  error?: string;
  messageFa?: string;
  messageEn?: string;
  code?: string;
  retryAfterSec?: number;
  model?: string;
  detail?: string;
  debugMeta?: PromptEngineDebugMeta;
  diagnostic?: AiNetworkDiagnostic;
}

export function buildAiChatHeaders(
  authToken: string | null | undefined,
  accept: string
): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: accept,
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  } else {
    headers['X-Guest-Fingerprint'] = getOrComputeDeviceFingerprint();
  }
  return headers;
}

export async function postAiChatRequest(opts: {
  payload: AiChatRequestPayload;
  authToken: string | null | undefined;
  accept: string;
  signal: AbortSignal;
  routingMode?: AiRoutingMode;
  resolvedModelId?: string;
  isPipeline?: boolean;
  thinkingLevel?: string;
  maxTokens?: number;
  longOutput?: boolean;
  deepAnalysis?: boolean;
  historyCount?: number;
  attachmentCount?: number;
  promptChars?: number;
  onFallback?: (reason: string) => void;
  onRouteResolved?: (
    routePath: AiRoutePath,
    target: AiRouteTarget,
    decision?: AiRouteResolution
  ) => void;
}): Promise<Response> {
  const headers = buildAiChatHeaders(opts.authToken, opts.accept);
  if (opts.payload.clientJobId) {
    headers['X-Chat-Job-Id'] = opts.payload.clientJobId;
  }
  return fetchAiWithVercelFallback(
    '/api/ai/chat',
    {
      method: 'POST',
      headers,
      signal: opts.signal,
      body: JSON.stringify(opts.payload),
    },
    {
      routingMode: opts.routingMode ?? 'smart-split',
      modelId: opts.payload.model,
      resolvedModelId: opts.resolvedModelId,
      isPipeline: opts.isPipeline,
      thinkingLevel: opts.thinkingLevel,
      maxTokens: opts.maxTokens,
      longOutput: opts.longOutput,
      deepAnalysis: opts.deepAnalysis,
      webScrape: opts.payload.webScrape,
      cuoptSkills: opts.payload.cuoptSkills,
      hasAudio: Boolean(opts.payload.audioInput),
      historyCount: opts.historyCount ?? opts.payload.history.length,
      attachmentCount: opts.attachmentCount ?? opts.payload.attachments?.length ?? 0,
      promptChars:
        opts.promptChars ??
        opts.payload.prompt.length + (opts.payload.systemPrompt?.length ?? 0),
      onFallback: opts.onFallback,
      onRouteResolved: opts.onRouteResolved,
    }
  );
}

export async function consumeAiSseStream(
  body: ReadableStream<Uint8Array>,
  onEvent: (eventName: string, rawData: string) => void
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split(/\r?\n\r?\n/);
    buffer = frames.pop() ?? '';
    for (const frame of frames) {
      if (!frame.trim()) continue;
      let eventName = 'message';
      const dataLines: string[] = [];
      for (const line of frame.split(/\r?\n/)) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }
      if (dataLines.length > 0) {
        onEvent(eventName, dataLines.join('\n'));
      }
    }
  }
}

export function buildStreamErrorDebugMeta(opts: {
  errPayload?: {
    code?: string;
    model?: string;
    detail?: string;
    debugMeta?: PromptEngineDebugMeta;
  } | null;
  streamedDebugMeta?: PromptEngineDebugMeta;
  streamedIntent?: string;
  streamedRefinedPrompt?: string;
  rawPrompt: string;
  isRtl: boolean;
  useWebScrape: boolean;
}): PromptEngineDebugMeta | undefined {
  const {
    errPayload,
    streamedDebugMeta,
    streamedIntent,
    streamedRefinedPrompt,
    rawPrompt,
    isRtl,
    useWebScrape,
  } = opts;

  if (errPayload?.debugMeta) {
    return {
      ...(streamedDebugMeta ?? {}),
      ...errPayload.debugMeta,
      status: 'fallback',
      ...(streamedDebugMeta?.compiledPrompt &&
      (!errPayload.debugMeta.compiledPrompt ||
        errPayload.debugMeta.compiledPrompt === rawPrompt)
        ? { compiledPrompt: streamedDebugMeta.compiledPrompt }
        : {}),
      ...(streamedDebugMeta?.searchQueries?.length
        ? { searchQueries: streamedDebugMeta.searchQueries }
        : {}),
    };
  }

  if (errPayload?.code || errPayload?.detail || errPayload?.model) {
    return {
      status: 'fallback',
      intent: streamedIntent || 'error',
      complexity: streamedDebugMeta?.complexity ?? 'low',
      language: isRtl ? 'fa' : 'en',
      domain: streamedDebugMeta?.domain ?? 'diagnostics',
      assignedPersona: streamedDebugMeta?.assignedPersona ?? 'System Diagnostics',
      needsRefinement: streamedDebugMeta?.needsRefinement ?? false,
      needsWebSearch: streamedDebugMeta?.needsWebSearch ?? useWebScrape,
      scrapeMode:
        streamedDebugMeta?.scrapeMode ?? (useWebScrape ? 'google_search_only' : 'none'),
      searchQueries: streamedDebugMeta?.searchQueries ?? [],
      expectedFormat: streamedDebugMeta?.expectedFormat ?? 'Error diagnostics',
      compiledPrompt:
        streamedDebugMeta?.compiledPrompt ?? streamedRefinedPrompt ?? rawPrompt,
      stage1Model: streamedDebugMeta?.stage1Model ?? GEMINI_MODELS.PROMPT_REFINER_TEXT,
      stage2Model:
        errPayload.model ||
        streamedDebugMeta?.stage2Model ||
        GEMINI_MODELS.MAIN_ANSWER_ENGINE,
      ...(errPayload.model ? { attemptedModels: [errPayload.model] } : {}),
      ...(errPayload.code ? { errorCode: errPayload.code } : {}),
      ...(errPayload.detail ? { errorDetail: errPayload.detail } : {}),
      latencyMs: streamedDebugMeta?.latencyMs ?? 0,
    };
  }

  return streamedDebugMeta;
}

export function buildModelNetworkDiagnostic(opts: {
  resolvedChatModel: string;
  internalModelId?: string;
  stage: string;
  failingLayer: AiNetworkDiagnostic['failingLayer'];
  httpStatus?: number;
  error?: unknown;
  existing?: Partial<AiNetworkDiagnostic>;
}): AiNetworkDiagnostic {
  const modelMeta = CHAT_MODEL_CATALOG.find(
    (model) => model.id === opts.resolvedChatModel
  );
  return createAiNetworkDiagnostic({
    ...(opts.existing ?? {}),
    internalModelId: opts.internalModelId || opts.resolvedChatModel,
    provider: modelMeta?.provider,
    apiKeySlot: modelMeta?.apiKeySlot,
    endpoint: modelMeta?.endpoint,
    stage: opts.stage,
    failingLayer: opts.failingLayer,
    ...(opts.httpStatus !== undefined ? { httpStatus: opts.httpStatus } : {}),
    error: opts.error,
  });
}

export async function fetchGuestQuotaStatus(
  authToken: string | null
): Promise<{ unlimited?: boolean; guestRemaining?: number | null } | null> {
  const headers: Record<string, string> = {
    'X-Guest-Fingerprint': getOrComputeDeviceFingerprint(),
  };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  const res = await fetchAiWithVercelFallback(
    '/api/ai/guest-quota',
    {
      headers,
      cache: 'no-store',
    },
    {
      routingMode: 'vercel-only',
    }
  );
  return res.ok ? ((await res.json()) as { unlimited?: boolean; guestRemaining?: number | null }) : null;
}
