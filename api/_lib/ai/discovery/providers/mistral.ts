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

const MISTRAL_MODELS_URL = 'https://api.mistral.ai/v1/models';

export async function fetchMistralDiscoveryModels(
  opts: DiscoveryFetchOptions = {}
): Promise<ProviderFetchResult> {
  const env = opts.env ?? process.env;
  const apiKey = (env.MISTRAL_API_KEY || '').trim();
  if (!apiKey) {
    return { models: [], trace: mdBuildUnconfiguredTrace('mistral') };
  }

  const dropped = mdEmptyDroppedCounts();
  const res = await mdFetchJsonWithTimeout(
    MISTRAL_MODELS_URL,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
    },
    opts
  );

  if (!res.ok) {
    return {
      models: [],
      trace: {
        provider: 'mistral',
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

  const payload = res.data as { data?: unknown };
  const rows = Array.isArray(payload?.data) ? payload.data : [];
  const seen = new Set<string>();
  const models: RawDiscoveredModel[] = [];

  for (const item of rows) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id.trim() : '';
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

    const caps = rec.capabilities as Record<string, unknown> | undefined;
    const deprecated = Boolean(rec.deprecation);
    const completionChat =
      caps && typeof caps.completion_chat === 'boolean' ? caps.completion_chat : true;

    if (deprecated || !completionChat || NON_CHAT_EXCLUDE_RE.test(id)) {
      dropped.nonChat += 1;
      continue;
    }

    seen.add(lower);
    const ctx = Number(rec.max_context_length ?? 32_768);
    models.push({
      id,
      displayName:
        typeof rec.name === 'string' && rec.name.trim()
          ? rec.name.trim()
          : mdMakeDisplayName(id),
      provider: 'mistral',
      contextLength: Number.isFinite(ctx) && ctx > 0 ? ctx : 32_768,
      supportsVision: Boolean(caps?.vision) || VISION_MODEL_RE.test(id),
      supportsReasoning: REASONING_MODEL_RE.test(id) || /magistral/i.test(id),
      supportsTools: Boolean(caps?.function_calling),
      isFree: true,
      createdAt: mdParseCreatedMs(rec.created),
      description:
        typeof rec.description === 'string' ? rec.description.slice(0, 180) : undefined,
    });
  }

  return {
    models,
    trace: {
      provider: 'mistral',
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
