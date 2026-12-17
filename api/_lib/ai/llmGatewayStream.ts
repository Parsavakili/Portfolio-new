import { GoogleGenAI } from '@google/genai';
import { GATEWAY_GEMINI_FALLBACK_MODEL } from './llmGatewayTypes';

export async function streamOpenAiCompatibleUpstream(input: {
  url: string;
  apiKey: string;
  model: string;
  messages: Array<{ role: string; content: string }>;
  temperature: number;
  top_p: number;
  max_tokens: number;
  presence_penalty: number;
  frequency_penalty: number;
  stream: boolean;
  signal: AbortSignal;
  onDelta: (delta: { text?: string; reasoning?: string }) => void;
}): Promise<{ text: string; reasoning: string }> {
  const response = await fetch(input.url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${input.apiKey}`,
      Accept: input.stream ? 'text/event-stream' : 'application/json',
    },
    body: JSON.stringify({
      model: input.model,
      messages: input.messages,
      temperature: input.temperature,
      top_p: input.top_p,
      max_tokens: input.max_tokens,
      presence_penalty: input.presence_penalty,
      frequency_penalty: input.frequency_penalty,
      stream: input.stream,
    }),
    signal: input.signal,
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    const err = new Error(
      `Upstream provider HTTP ${response.status}: ${errText.slice(0, 280)}`
    ) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }

  if (!input.stream || !response.body) {
    const json = (await response.json()) as {
      choices?: Array<{
        message?: { content?: string; reasoning_content?: string };
      }>;
    };
    const text = json.choices?.[0]?.message?.content ?? '';
    const reasoning = json.choices?.[0]?.message?.reasoning_content ?? '';
    if (text || reasoning) {
      input.onDelta({
        ...(text ? { text } : {}),
        ...(reasoning ? { reasoning } : {}),
      });
    }
    return { text, reasoning };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';
  let fullReasoning = '';

  const consumeLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line.startsWith('data:')) return;
    const dataStr = line.slice(5).trim();
    if (!dataStr || dataStr === '[DONE]') return;
    try {
      const parsed = JSON.parse(dataStr) as {
        choices?: Array<{
          delta?: { content?: string; reasoning_content?: string };
        }>;
      };
      const deltaText = parsed.choices?.[0]?.delta?.content ?? '';
      const deltaReasoning = parsed.choices?.[0]?.delta?.reasoning_content ?? '';
      if (deltaText || deltaReasoning) {
        fullText += deltaText;
        fullReasoning += deltaReasoning;
        input.onDelta({
          ...(deltaText ? { text: deltaText } : {}),
          ...(deltaReasoning ? { reasoning: deltaReasoning } : {}),
        });
      }
    } catch {
      // Ignore non-JSON SSE keep-alive lines
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let idx = buffer.indexOf('\n');
      while (idx !== -1) {
        consumeLine(buffer.slice(0, idx));
        buffer = buffer.slice(idx + 1);
        idx = buffer.indexOf('\n');
      }
    }
    if (buffer.trim()) consumeLine(buffer);
  } finally {
    reader.releaseLock();
  }

  return { text: fullText, reasoning: fullReasoning };
}

export async function streamGeminiGateway(input: {
  messages: Array<{ role: string; content: string }>;
  stream: boolean;
  onDelta: (delta: { text?: string }) => void;
}): Promise<{ text: string }> {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const systemParts = input.messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content.trim())
    .filter(Boolean);
  const systemInstruction = systemParts.join('\n\n') || undefined;

  const conversationLines = input.messages
    .filter((m) => m.role !== 'system')
    .map((m) =>
      m.role === 'assistant' ? `Assistant: ${m.content}` : `User: ${m.content}`
    )
    .join('\n\n');

  if (input.stream) {
    const stream = await ai.interactions.create({
      model: GATEWAY_GEMINI_FALLBACK_MODEL,
      input: conversationLines || 'Hello',
      ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
      stream: true,
      store: false,
    });
    let fullText = '';
    for await (const event of stream) {
      if (
        event.event_type === 'step.delta' &&
        event.delta &&
        event.delta.type === 'text' &&
        event.delta.text
      ) {
        fullText += event.delta.text;
        input.onDelta({ text: event.delta.text });
      }
    }
    return { text: fullText };
  }

  const interaction = await ai.interactions.create({
    model: GATEWAY_GEMINI_FALLBACK_MODEL,
    input: conversationLines || 'Hello',
    ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
    store: false,
  });
  const text = interaction.output_text ?? '';
  if (text) input.onDelta({ text });
  return { text };
}
