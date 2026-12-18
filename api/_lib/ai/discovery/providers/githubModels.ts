import {
  LLAMA_EXCLUDE_RE,
  NON_CHAT_EXCLUDE_RE,
  REASONING_MODEL_RE,
  VISION_MODEL_RE,
} from '../constants';
import type {
  DiscoveryFetchOptions,
  ProviderFetchResult,
  RawDiscoveredModel,
} from '../types';
import {
  mdBuildUnconfiguredTrace,
  mdEmptyDroppedCounts,
  mdFetchJsonWithTimeout,
  mdMakeDisplayName,
  mdParseCreatedMs,
} from './openaiCompat';

const DEFAULT_GITHUB_MODELS_URL = 'https://models.inference.ai.azure.com/models';

function mdResolveGithubCatalogUrl(env: Record<string, string | undefined>): string {
  const raw = (env.GITHUB_MODELS_CATALOG_URL || '').trim();
  if (!raw) return DEFAULT_GITHUB_MODELS_URL;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return DEFAULT_GITHUB_MODELS_URL;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.')
    ) {
      return DEFAULT_GITHUB_MODELS_URL;
    }
    return parsed.toString();
  } catch {
    return DEFAULT_GITHUB_MODELS_URL;
  }
}

export async function fetchGithubDiscoveryModels(
  opts: DiscoveryFetchOptions = {}
): Promise<ProviderFetchResult> {
  const env = opts.env ?? process.env;
  const token = (env.GITHUB_MODELS_TOKEN || '').trim();
  if (!token) {
    return { models: [], trace: mdBuildUnconfiguredTrace('github') };
  }

  const dropped = mdEmptyDroppedCounts();
  const url = mdResolveGithubCatalogUrl(env);
  const res = await mdFetchJsonWithTimeout(
    url,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    },
    opts
  );

  if (!res.ok) {
    return {
      models: [],
      trace: {
        provider: 'github',
        configured: true,
        status: 'error',
        ok: false,
        durationMs: res.durationMs,
        httpStatus: res.status,
        rawCount: 0,
        keptCount: 0,
        droppedCounts: dropped,
        errorCode: res.errorCode,
        errorMessage: res.errorMessage,
      },
    };
  }

  const payload = res.data as { data?: unknown } | unknown[];
  const rows = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.data)
      ? payload.data
      : [];
  const seen = new Set<string>();
  const models: RawDiscoveredModel[] = [];

  for (const item of rows) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = String(rec.name ?? rec.id ?? '').trim();
    if (!id) continue;
    const lower = id.toLowerCase();
    if (seen.has(lower)) {
      dropped.duplicate += 1;
      continue;
    }
    if (LLAMA_EXCLUDE_RE.test(id)) {
      dropped.llama += 1;
      continue;
    }

    const task = typeof rec.task === 'string' ? rec.task.toLowerCase() : '';
    const isNonChatTask =
      Boolean(task) && !task.includes('chat') && !task.includes('completion');
    if (isNonChatTask || NON_CHAT_EXCLUDE_RE.test(id)) {
      dropped.nonChat += 1;
      continue;
    }

    seen.add(lower);
    const limits = rec.limits as Record<string, unknown> | undefined;
    const ctx = Number(limits?.max_input_tokens ?? rec.context_length ?? 128_000);
    const maxOut = Number(limits?.max_output_tokens ?? 0) || undefined;
    const tags = Array.isArray(rec.tags)
      ? rec.tags.map((t) => String(t).toLowerCase())
      : [];
    const inputModalities = Array.isArray(rec.supported_input_modalities)
      ? rec.supported_input_modalities.map((m) => String(m).toLowerCase())
      : [];

    models.push({
      id,
      displayName:
        typeof rec.friendly_name === 'string' && rec.friendly_name.trim()
          ? rec.friendly_name.trim()
          : mdMakeDisplayName(id),
      provider: 'github',
      contextLength: Number.isFinite(ctx) && ctx > 0 ? ctx : 128_000,
      maxOutputTokens: maxOut,
      supportsVision:
        VISION_MODEL_RE.test(id) ||
        inputModalities.includes('image') ||
        tags.includes('multimodal'),
      supportsReasoning: REASONING_MODEL_RE.test(id) || tags.includes('reasoning'),
      supportsTools: true,
      isFree: true,
      createdAt: mdParseCreatedMs(rec.created ?? rec.updated_at),
      description: typeof rec.summary === 'string' ? rec.summary.slice(0, 180) : undefined,
    });
  }

  return {
    models,
    trace: {
      provider: 'github',
      configured: true,
      status: 'ok',
      ok: true,
      durationMs: res.durationMs,
      httpStatus: res.status,
      rawCount: rows.length,
      keptCount: models.length,
      droppedCounts: dropped,
      errorCode: null,
      errorMessage: null,
    },
  };
}
