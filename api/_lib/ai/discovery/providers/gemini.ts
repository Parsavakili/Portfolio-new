import {
  LLAMA_EXCLUDE_RE,
  NON_CHAT_EXCLUDE_RE,
  REASONING_MODEL_RE,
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
} from './openaiCompat';

const GEMINI_MODELS_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

export async function fetchGeminiDiscoveryModels(
  opts: DiscoveryFetchOptions = {}
): Promise<ProviderFetchResult> {
  const env = opts.env ?? process.env;
  const apiKey = (env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return { models: [], trace: mdBuildUnconfiguredTrace('gemini') };
  }

  const dropped = mdEmptyDroppedCounts();
  const url = `${GEMINI_MODELS_BASE_URL}?key=${encodeURIComponent(apiKey)}`;
  const res = await mdFetchJsonWithTimeout(
    url,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
    },
    opts
  );

  if (!res.ok) {
    return {
      models: [],
      trace: {
        provider: 'gemini',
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

  const payload = res.data as { models?: unknown };
  const rows = Array.isArray(payload?.models) ? payload.models : [];
  const seen = new Set<string>();
  const models: RawDiscoveredModel[] = [];

  for (const item of rows) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const rawName = typeof rec.name === 'string' ? rec.name.trim() : '';
    const id = rawName.replace(/^models\//i, '').trim();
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

    const methods = Array.isArray(rec.supportedGenerationMethods)
      ? rec.supportedGenerationMethods.map((m) => String(m))
      : [];
    const supportsChat = methods.includes('generateContent');
    if (!supportsChat || NON_CHAT_EXCLUDE_RE.test(id) || !/^gemini/i.test(id)) {
      dropped.nonChat += 1;
      continue;
    }

    seen.add(lower);
    const inputLimit = Number(rec.inputTokenLimit ?? 1_048_576);
    const outputLimit = Number(rec.outputTokenLimit ?? 8_192);
    const isFlashLite = /flash-lite/i.test(id);
    const isFlash = /flash/i.test(id);

    models.push({
      id,
      displayName:
        typeof rec.displayName === 'string' && rec.displayName.trim()
          ? rec.displayName.trim()
          : mdMakeDisplayName(id),
      provider: 'gemini',
      contextLength: Number.isFinite(inputLimit) && inputLimit > 0 ? inputLimit : 1_048_576,
      maxOutputTokens: Number.isFinite(outputLimit) && outputLimit > 0 ? outputLimit : 8_192,
      supportsVision: true,
      supportsReasoning: REASONING_MODEL_RE.test(id) || /2\.5|3\.|thinking/i.test(id),
      supportsTools: true,
      isFree: true,
      curatedPriority: isFlashLite ? 18 : isFlash ? 16 : 12,
      avgLatencyMs: isFlashLite ? 380 : isFlash ? 620 : 1300,
    });
  }

  return {
    models,
    trace: {
      provider: 'gemini',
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
