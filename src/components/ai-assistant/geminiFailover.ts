import { isManualAbortLike } from '../../utils/aiBackendRouting';
import { getOrComputeDeviceFingerprint } from '../../utils/deviceFingerprint';
import type { PromptEngineDebugMeta } from '../../services/promptEngine';
import {
  postAiChatRequest,
  type AiChatJsonResponse,
} from './aiApiClient';
import type { ChatPageContext } from './types';

export interface ClientGeminiFailoverArgs {
  rawPrompt: string;
  systemPrompt?: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  language: string;
  pageContext: ChatPageContext;
  webScrape: boolean;
  artifactMode: boolean;
  authToken: string | null | undefined;
  signal: AbortSignal;
  isRtl: boolean;
}

export interface ClientGeminiFailoverResult {
  ok: boolean;
  reply?: string;
  model?: string;
  intent?: string;
  refinedPrompt?: string;
  debugMeta?: PromptEngineDebugMeta;
  guestRemaining?: number;
  failoverNotice?: string;
}

const FAILOVER_GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash'] as const;

export async function runClientGeminiFailover(
  args: ClientGeminiFailoverArgs
): Promise<ClientGeminiFailoverResult> {
  if (args.signal.aborted) {
    return { ok: false };
  }

  for (const candidateModel of FAILOVER_GEMINI_MODELS) {
    if (args.signal.aborted) return { ok: false };
    try {
      const res = await postAiChatRequest({
        payload: {
          prompt: args.rawPrompt,
          systemPrompt: args.systemPrompt,
          history: args.history,
          language: args.language,
          model: candidateModel,
          fastDirect: true,
          pageContext: args.pageContext,
          webScrape: args.webScrape,
          artifactMode: args.artifactMode,
          stream: false,
          guestFingerprint: getOrComputeDeviceFingerprint(),
        },
        authToken: args.authToken,
        accept: 'application/json',
        signal: args.signal,
        routingMode: 'vercel-only',
      });

      const json = (await res.json().catch(() => null)) as AiChatJsonResponse | null;
      if (res.ok && json?.reply && json.reply.trim().length > 0) {
        const failoverNotice = args.isRtl
          ? `بازیابی خودکار از طریق مسیر پشتیبان ${candidateModel} روی Vercel`
          : `Recovered automatically via fast ${candidateModel} failover on Vercel`;
        const mergedDebugMeta: PromptEngineDebugMeta | undefined = json.debugMeta
          ? {
              ...json.debugMeta,
              routePath: 'gemini-failover',
              failoverNotice,
            }
          : undefined;
        return {
          ok: true,
          reply: json.reply,
          model: json.model || candidateModel,
          intent: json.intent,
          refinedPrompt: json.refinedPrompt,
          debugMeta: mergedDebugMeta,
          guestRemaining: json.guestRemaining,
          failoverNotice,
        };
      }
    } catch (err) {
      if (isManualAbortLike(err, args.signal)) {
        throw err;
      }
    }
  }

  return { ok: false };
}
