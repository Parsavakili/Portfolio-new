import type {
  AiThinkingLevelSetting,
  GeminiContentMessage,
} from '../aiPromptOptimizer';
import { type NvidiaModelId } from '../modelConfig';
import {
  NVIDIA_API_BASE_URL,
  NVIDIA_STRUCTURED_DATA_BASE_URL,
} from './nvidiaKeyPool';

export type NvidiaOpenAiMessageContent =
  | string
  | Array<
      | { type: 'text'; text: string }
      | { type: 'image_url'; image_url: { url: string } }
    >;

export interface NvidiaOpenAiChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: NvidiaOpenAiMessageContent;
}

export interface NvidiaDecisionQuestion {
  type: 'noul';
  instructions: string;
  criteria: {
    true: string;
    false: string;
  };
}

export type NvidiaDecisionModelId =
  | 'perplexity-ai/pplx-decider-v1.3'
  | 'nvidia/nemotron-3.5-decision-8b';

export type NvidiaStructuredDataModelId = 'kumo-tabular' | 'kumo-relational';

export type NvidiaChatModelId = Exclude<
  NvidiaModelId,
  NvidiaDecisionModelId | NvidiaStructuredDataModelId
>;

const NVIDIA_VISION_MODELS = new Set<string>([
  'nvidia/nemotron-3.5-super-vl-120b-a12b',
  'moonshotai/kimi-k3.1-pro',
  'minimaxai/minimax-m3.1-flash',
]);

export function nvidiaModelSupportsVision(model?: string | null): boolean {
  return Boolean(model && NVIDIA_VISION_MODELS.has(model.trim()));
}

export function isNvidiaDecisionModel(
  model?: string | null
): model is NvidiaDecisionModelId {
  const m = (model || '').trim();
  return (
    m === 'perplexity-ai/pplx-decider-v1.3' ||
    m === 'nvidia/nemotron-3.5-decision-8b'
  );
}

export function isNvidiaStructuredDataModel(
  model?: string | null
): model is NvidiaStructuredDataModelId {
  const m = (model || '').trim();
  return m === 'kumo-tabular' || m === 'kumo-relational';
}

export function getNvidiaEndpointForModel(model: NvidiaModelId): string {
  if (model === 'perplexity-ai/pplx-decider-v1.3') {
    return `${NVIDIA_API_BASE_URL}/decisions`;
  }
  if (model === 'nvidia/nemotron-3.5-decision-8b') {
    return `${NVIDIA_API_BASE_URL}/systemone`;
  }
  if (model === 'kumo-tabular') {
    return `${NVIDIA_STRUCTURED_DATA_BASE_URL}/kumo-tabular/predictions`;
  }
  if (model === 'kumo-relational') {
    return `${NVIDIA_STRUCTURED_DATA_BASE_URL}/kumo-relational/predictions`;
  }
  return `${NVIDIA_API_BASE_URL}/chat/completions`;
}

export function mapThinkingLevelToReasoningEffort(
  level?: AiThinkingLevelSetting
): 'low' | 'medium' | 'high' {
  if (level === 'high') return 'high';
  if (level === 'medium') return 'medium';
  return 'low';
}

export function convertGeminiContentsToOpenAiMessages(params: {
  systemInstruction: string;
  contents: GeminiContentMessage[];
  supportsVision: boolean;
}): NvidiaOpenAiChatMessage[] {
  const messages: NvidiaOpenAiChatMessage[] = [];
  const sys = (params.systemInstruction || '').trim();
  if (sys) {
    messages.push({ role: 'system', content: sys });
  }

  for (const turn of params.contents) {
    const role: 'user' | 'assistant' = turn.role === 'model' ? 'assistant' : 'user';
    const textChunks: string[] = [];
    const imageUrls: string[] = [];

    for (const part of turn.parts) {
      if ('text' in part && typeof part.text === 'string' && part.text.trim()) {
        textChunks.push(part.text);
      } else if (
        params.supportsVision &&
        'inlineData' in part &&
        part.inlineData &&
        typeof part.inlineData.data === 'string' &&
        part.inlineData.data.trim()
      ) {
        const mime = (part.inlineData.mimeType || 'image/png').trim();
        if (mime.startsWith('image/')) {
          imageUrls.push(`data:${mime};base64,${part.inlineData.data.trim()}`);
        }
      }
    }

    const combinedText = textChunks.join('\n\n').trim();
    if (imageUrls.length > 0 && role === 'user') {
      const contentParts: Array<
        | { type: 'text'; text: string }
        | { type: 'image_url'; image_url: { url: string } }
      > = [
        {
          type: 'text',
          text: combinedText || 'Please inspect and describe the attached image.',
        },
        ...imageUrls.map((url) => ({
          type: 'image_url' as const,
          image_url: { url },
        })),
      ];
      messages.push({ role, content: contentParts });
    } else if (combinedText) {
      messages.push({ role, content: combinedText });
    }
  }

  return messages;
}

export function buildNvidiaChatRequestPayload(params: {
  model: NvidiaChatModelId;
  systemInstruction: string;
  contents: GeminiContentMessage[];
  stream: boolean;
  thinkingLevel?: AiThinkingLevelSetting;
  enableThinking?: boolean;
  maxTokensOverride?: number;
  temperatureOverride?: number;
}): Record<string, unknown> {
  const messages = convertGeminiContentsToOpenAiMessages({
    systemInstruction: params.systemInstruction,
    contents: params.contents,
    supportsVision: nvidiaModelSupportsVision(params.model),
  });

  switch (params.model) {
    case 'nvidia/nemotron-3.5-super-vl-120b-a12b':
      return {
        model: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
        messages,
        temperature: params.temperatureOverride ?? 1,
        top_p: 0.95,
        max_tokens: params.maxTokensOverride ?? 16384,
        parallel_tool_calls: true,
        seed: 42,
        chat_template_kwargs: {
          enable_thinking: params.enableThinking ?? true,
        },
        stream: Boolean(params.stream),
      };

    case 'nvidia/nemotron-3-ultra-550b-a55b':
      return {
        model: 'nvidia/nemotron-3-ultra-550b-a55b',
        messages,
        temperature: params.temperatureOverride ?? 1,
        top_p: 0.95,
        max_tokens: params.maxTokensOverride ?? 16384,
        chat_template_kwargs: {
          enable_thinking: params.enableThinking ?? true,
        },
        stream: Boolean(params.stream),
      };

    case 'nvidia/nemotron-3.5-lightning-30b-a3b':
      return {
        model: 'nvidia/nemotron-3.5-lightning-30b-a3b',
        messages,
        temperature: params.temperatureOverride ?? 1,
        top_p: 0.95,
        max_tokens: params.maxTokensOverride ?? 16384,
        chat_template_kwargs: {
          enable_thinking: params.enableThinking ?? true,
        },
        reasoning_budget: params.maxTokensOverride ?? 16384,
        stream: Boolean(params.stream),
      };

    case 'nvidia/nemotron-3.5-bolt-e4b':
      return {
        model: 'nvidia/nemotron-3.5-bolt-e4b',
        messages,
        temperature: params.temperatureOverride ?? 1,
        top_p: 0.95,
        max_tokens: params.maxTokensOverride ?? 1024,
        seed: 42,
        parallel_tool_calls: true,
        chat_template_kwargs: {
          enable_thinking: params.enableThinking ?? true,
        },
        stream: Boolean(params.stream),
      };

    case 'minimaxai/minimax-m3.1-flash':
      return {
        model: 'minimaxai/minimax-m3.1-flash',
        messages,
        max_tokens: params.maxTokensOverride ?? 16384,
        seed: 0,
        temperature: params.temperatureOverride ?? 1,
        top_p: 0.95,
        stream: Boolean(params.stream),
      };

    case 'z-ai/glm-5.3-flash':
      return {
        model: 'z-ai/glm-5.3-flash',
        messages,
        max_tokens: params.maxTokensOverride ?? 1024,
        temperature: params.temperatureOverride ?? 0.5,
        top_p: 1,
        frequency_penalty: 0,
        presence_penalty: 0,
        seed: 0,
        stream: Boolean(params.stream),
      };

    case 'moonshotai/kimi-k3.1-pro':
    default:
      return {
        model: 'moonshotai/kimi-k3.1-pro',
        messages,
        max_tokens: params.maxTokensOverride ?? 16384,
        ...(typeof params.temperatureOverride === 'number'
          ? { temperature: params.temperatureOverride }
          : {}),
        seed: 0,
        stream: Boolean(params.stream),
        reasoning_effort: mapThinkingLevelToReasoningEffort(params.thinkingLevel),
      };
  }
}

export function sanitizeNvidiaErrorReason(raw: string): string {
  return (raw || '')
    .replace(/nvapi-[A-Za-z0-9_-]{8,}/gi, '[redacted-nvidia-key]')
    .replace(/(?:bearer|authorization|api[_-]?key)[:=\s]+[^\s,;]+/gi, '[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 260);
}

export function parseNvidiaSseLine(line: string): {
  done: boolean;
  deltaText: string;
  reasoningDelta: string;
  finishReason?: string;
} | null {
  const trimmed = line.trim();
  if (!trimmed || !trimmed.startsWith('data:')) return null;
  const dataStr = trimmed.slice(5).trim();
  if (!dataStr) return null;
  if (dataStr === '[DONE]') {
    return { done: true, deltaText: '', reasoningDelta: '' };
  }

  try {
    const parsed = JSON.parse(dataStr) as {
      choices?: Array<{
        finish_reason?: string | null;
        delta?: {
          content?: string | null;
          reasoning_content?: string | null;
        };
      }>;
    };
    const choice = parsed.choices?.[0];
    const deltaText =
      typeof choice?.delta?.content === 'string' ? choice.delta.content : '';
    const reasoningDelta =
      typeof choice?.delta?.reasoning_content === 'string'
        ? choice.delta.reasoning_content
        : '';
    const finishReason =
      typeof choice?.finish_reason === 'string' && choice.finish_reason.trim()
        ? choice.finish_reason.trim()
        : undefined;

    return {
      done: false,
      deltaText,
      reasoningDelta,
      ...(finishReason ? { finishReason } : {}),
    };
  } catch {
    return null;
  }
}
