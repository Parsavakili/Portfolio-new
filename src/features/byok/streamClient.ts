import {
  BYOK_LLAMA_EXCLUDE_RE,
  BYOK_PROVIDER_META,
  type ByokConfig,
  type ByokModelOption,
  type ByokProviderId,
  type ByokTestResult,
} from './types';
import {
  buildLanguageDirective,
  resolveResponseLanguage,
} from './responseLanguage';

export interface ByokChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export class ByokStreamError extends Error {
  readonly status: number | null;
  readonly provider: ByokProviderId;
  readonly isKeyOrQuotaError: boolean;

  constructor(provider: ByokProviderId, status: number | null, message: string) {
    super(message);
    this.name = 'ByokStreamError';
    this.provider = provider;
    this.status = status;
    this.isKeyOrQuotaError = status === 401 || status === 403 || status === 429;
  }
}

const NON_CHAT_RE = /embed|rerank|whisper|tts|moderation|imagen|veo|audio|ocr|diffusion|flux/i;

function sanitizeClientError(raw: string): string {
  return raw
    .replace(/Bearer\s+[^\s]+/gi, 'Bearer [redacted]')
    .replace(/AIza[0-9A-Za-z_-]{16,}/g, '[redacted]')
    .replace(/sk-or-[A-Za-z0-9_-]{8,}/gi, '[redacted]')
    .slice(0, 260);
}

async function readSseLines(
  body: ReadableStream<Uint8Array>,
  onDataPayload: (payload: string) => void
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        onDataPayload(payload);
      }
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore
    }
  }
}

export async function streamByokChat(params: {
  config: ByokConfig;
  messages: ByokChatMessage[];
  systemPrompt?: string;
  uiLocale?: string;
  signal?: AbortSignal;
  onDelta: (chunk: string) => void;
}): Promise<{ text: string; model: string }> {
  const { config, messages, systemPrompt, uiLocale, signal, onDelta } = params;
  const apiKey = config.apiKey.trim();
  const model = config.modelId.trim() || BYOK_PROVIDER_META[config.provider].defaultModel;
  if (!apiKey) {
    throw new ByokStreamError(config.provider, 401, 'Missing API key.');
  }
  if (BYOK_LLAMA_EXCLUDE_RE.test(model)) {
    throw new ByokStreamError(config.provider, 400, 'Llama models are excluded by policy.');
  }

  const userMessages = messages.filter((m) => m.role === 'user').map((m) => m.content);
  const latestUserText = userMessages[userMessages.length - 1] ?? '';
  const targetLang = resolveResponseLanguage({
    userText: latestUserText,
    uiLocale,
    recentUserMessages: userMessages.slice(0, -1),
  });
  const effectiveSystemPrompt = [buildLanguageDirective(targetLang), systemPrompt?.trim()]
    .filter(Boolean)
    .join('\n\n');

  let fullText = '';

  if (config.provider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
    const contents = messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(effectiveSystemPrompt
          ? { system_instruction: { parts: [{ text: effectiveSystemPrompt }] } }
          : {}),
        contents,
      }),
      signal,
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new ByokStreamError(
        'gemini',
        res.status,
        sanitizeClientError(errText || `HTTP ${res.status}`)
      );
    }
    if (res.body) {
      await readSseLines(res.body, (payload) => {
        try {
          const parsed = JSON.parse(payload) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const parts = parsed.candidates?.[0]?.content?.parts ?? [];
          for (const part of parts) {
            if (typeof part.text === 'string' && part.text) {
              fullText += part.text;
              onDelta(part.text);
            }
          }
        } catch {
          // ignore partial JSON
        }
      });
    }
    return { text: fullText, model };
  }

  const endpoint =
    config.provider === 'openrouter'
      ? 'https://openrouter.ai/api/v1/chat/completions'
      : 'https://api.mistral.ai/v1/chat/completions';

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  };
  if (config.provider === 'openrouter') {
    headers['HTTP-Referer'] = typeof window !== 'undefined' ? window.location.origin : 'https://parsavakili.ir';
    headers['X-Title'] = 'Parsa Vakili AI Assistant (BYOK)';
  }

  const wireMessages = [
    ...(effectiveSystemPrompt ? [{ role: 'system', content: effectiveSystemPrompt }] : []),
    ...messages,
  ];
  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({ model, messages: wireMessages, stream: true }),
    signal,
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new ByokStreamError(
      config.provider,
      res.status,
      sanitizeClientError(errText || `HTTP ${res.status}`)
    );
  }
  if (res.body) {
    await readSseLines(res.body, (payload) => {
      try {
        const parsed = JSON.parse(payload) as {
          choices?: Array<{ delta?: { content?: string } }>;
        };
        const chunk = parsed.choices?.[0]?.delta?.content;
        if (typeof chunk === 'string' && chunk) {
          fullText += chunk;
          onDelta(chunk);
        }
      } catch {
        // ignore partial frame
      }
    });
  }
  return { text: fullText, model };
}

export async function testByokKey(config: ByokConfig): Promise<ByokTestResult> {
  const started = Date.now();
  const apiKey = config.apiKey.trim();
  const model = config.modelId.trim() || BYOK_PROVIDER_META[config.provider].defaultModel;
  if (!apiKey) return { ok: false, latencyMs: 0, status: 401, error: 'API key is required.' };

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 10_000);
  try {
    if (config.provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'hi' }] }],
          generationConfig: { maxOutputTokens: 4 },
        }),
        signal: controller.signal,
      });
      const latencyMs = Date.now() - started;
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        return { ok: false, latencyMs, status: res.status, error: sanitizeClientError(txt || `HTTP ${res.status}`) };
      }
      return { ok: true, latencyMs, status: res.status };
    }

    const endpoint =
      config.provider === 'openrouter'
        ? 'https://openrouter.ai/api/v1/chat/completions'
        : 'https://api.mistral.ai/v1/chat/completions';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'hi' }],
        max_tokens: 4,
      }),
      signal: controller.signal,
    });
    const latencyMs = Date.now() - started;
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { ok: false, latencyMs, status: res.status, error: sanitizeClientError(txt || `HTTP ${res.status}`) };
    }
    return { ok: true, latencyMs, status: res.status };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      status: null,
      error: sanitizeClientError(err instanceof Error ? err.message : String(err)),
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchByokModels(
  provider: ByokProviderId,
  apiKey: string
): Promise<ByokModelOption[]> {
  const presets = [...BYOK_PROVIDER_META[provider].presets];
  const key = apiKey.trim();
  const seen = new Set(presets.map((p) => p.id.toLowerCase()));
  const out: ByokModelOption[] = [...presets];

  try {
    if (provider === 'openrouter') {
      const res = await fetch('https://openrouter.ai/api/v1/models', {
        headers: key ? { Authorization: `Bearer ${key}` } : {},
      });
      if (!res.ok) return out;
      const body = (await res.json()) as {
        data?: Array<{ id?: string; name?: string; pricing?: { prompt?: string; completion?: string } }>;
      };
      for (const item of body.data ?? []) {
        const id = (item.id || '').trim();
        if (!id || BYOK_LLAMA_EXCLUDE_RE.test(id) || NON_CHAT_RE.test(id)) continue;
        const p = Number(item.pricing?.prompt ?? NaN);
        const c = Number(item.pricing?.completion ?? NaN);
        if (!(id.endsWith(':free') || (p === 0 && c === 0))) continue;
        if (seen.has(id.toLowerCase())) continue;
        seen.add(id.toLowerCase());
        out.push({ id, label: (item.name || id).replace(/\s*\(free\)\s*$/i, '') });
        if (out.length >= 25) break;
      }
      return out;
    }

    if (provider === 'mistral' && key) {
      const res = await fetch('https://api.mistral.ai/v1/models', {
        headers: { Authorization: `Bearer ${key}` },
      });
      if (!res.ok) return out;
      const body = (await res.json()) as {
        data?: Array<{ id?: string; capabilities?: { completion_chat?: boolean }; deprecation?: string | null }>;
      };
      for (const item of body.data ?? []) {
        const id = (item.id || '').trim();
        if (!id || item.deprecation || BYOK_LLAMA_EXCLUDE_RE.test(id) || NON_CHAT_RE.test(id)) continue;
        if (item.capabilities && item.capabilities.completion_chat === false) continue;
        if (seen.has(id.toLowerCase())) continue;
        seen.add(id.toLowerCase());
        out.push({ id, label: id });
        if (out.length >= 20) break;
      }
      return out;
    }

    if (provider === 'gemini' && key) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`
      );
      if (!res.ok) return out;
      const body = (await res.json()) as {
        models?: Array<{ name?: string; displayName?: string; supportedGenerationMethods?: string[] }>;
      };
      for (const item of body.models ?? []) {
        const id = (item.name || '').replace(/^models\//, '').trim();
        if (!id || !id.startsWith('gemini-') || BYOK_LLAMA_EXCLUDE_RE.test(id) || NON_CHAT_RE.test(id)) continue;
        if (item.supportedGenerationMethods && !item.supportedGenerationMethods.includes('generateContent')) continue;
        if (seen.has(id.toLowerCase())) continue;
        seen.add(id.toLowerCase());
        out.push({ id, label: item.displayName || id });
        if (out.length >= 16) break;
      }
    }
  } catch {
    // keep presets on network failure
  }
  return out;
}
