import {
  evaluateLlamaPolicy,
  NON_CHAT_EXCLUDE_RE,
  REASONING_MODEL_RE,
  resolveDefaultAllowLlamaEmergencyFallback,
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

const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models';

function mdIsOpenRouterModelFree(rec: Record<string, unknown>, id: string): boolean {
  if (id.toLowerCase().endsWith(':free') || id.toLowerCase() === 'openrouter/free') {
    return true;
  }
  const pricing = rec.pricing as Record<string, unknown> | undefined;
  if (!pricing || typeof pricing !== 'object') return false;
  const prompt = pricing.prompt;
  const completion = pricing.completion;
  if (prompt === undefined || completion === undefined) return false;
  return Number(prompt) === 0 && Number(completion) === 0;
}

function mdHasOpenRouterVision(rec: Record<string, unknown>, id: string): boolean {
  if (VISION_MODEL_RE.test(id)) return true;
  const arch = rec.architecture as Record<string, unknown> | undefined;
  const modality = typeof arch?.modality === 'string' ? arch.modality.toLowerCase() : '';
  if (modality.includes('image')) return true;
  const inputs = Array.isArray(arch?.input_modalities) ? arch.input_modalities : [];
  return inputs.some((m) => String(m).toLowerCase() === 'image');
}

function mdHasOpenRouterReasoning(rec: Record<string, unknown>, id: string): boolean {
  if (REASONING_MODEL_RE.test(id)) return true;
  const supported = Array.isArray(rec.supported_parameters)
    ? rec.supported_parameters.map((p) => String(p).toLowerCase())
    : [];
  return supported.includes('reasoning') || supported.includes('include_reasoning');
}

export async function fetchOpenRouterModels(
  opts: DiscoveryFetchOptions = {}
): Promise<ProviderFetchResult> {
  const env = opts.env ?? process.env;
  const apiKey = (env.OPENROUTER_API_KEY || env.ORCAROUTER_API_KEY || '').trim();
  if (!apiKey) {
    return { models: [], trace: mdBuildUnconfiguredTrace('openrouter') };
  }

  const allowEmergency =
    opts.allowLlamaEmergencyFallback ?? resolveDefaultAllowLlamaEmergencyFallback(env);
  const dropped = mdEmptyDroppedCounts();
  let emergencyLlamaCount = 0;
  const res = await mdFetchJsonWithTimeout(
    OPENROUTER_MODELS_URL,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'HTTP-Referer': 'https://parsavakili.ir',
        'X-Title': "Parsa's Platform",
      },
    },
    opts
  );

  if (!res.ok) {
    return {
      models: [],
      trace: {
        provider: 'openrouter',
        configured: true,
        status: 'error',
        ok: false,
        durationMs: res.durationMs,
        httpStatus: res.status,
        rawCount: 0,
        keptCount: 0,
        emergencyLlamaCount: 0,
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
    if (!mdIsOpenRouterModelFree(rec, id)) {
      dropped.paid += 1;
      continue;
    }
    const displayName =
      typeof rec.name === 'string' && rec.name.trim()
        ? rec.name.trim().replace(/\s*\(free\)\s*$/i, '')
        : mdMakeDisplayName(id);
    const llamaDecision = evaluateLlamaPolicy(id, displayName, allowEmergency);
    if (llamaDecision === 'drop-llama') {
      dropped.llama += 1;
      continue;
    }
    if (NON_CHAT_EXCLUDE_RE.test(id)) {
      dropped.nonChat += 1;
      continue;
    }

    const isEmergencyFallback = llamaDecision === 'allow-emergency';
    if (isEmergencyFallback) {
      emergencyLlamaCount += 1;
    }

    seen.add(lower);
    const contextLength = Number(rec.context_length ?? 32_768);
    const topProv = rec.top_provider as Record<string, unknown> | undefined;
    const maxOutputTokens = Number(topProv?.max_completion_tokens ?? 0) || undefined;
    const supportedParams = Array.isArray(rec.supported_parameters)
      ? rec.supported_parameters.map((p) => String(p).toLowerCase())
      : [];

    models.push({
      id,
      displayName,
      provider: 'openrouter',
      contextLength: Number.isFinite(contextLength) && contextLength > 0 ? contextLength : 32_768,
      maxOutputTokens,
      supportsVision: mdHasOpenRouterVision(rec, id),
      supportsReasoning: mdHasOpenRouterReasoning(rec, id),
      supportsTools: supportedParams.includes('tools'),
      isFree: true,
      ...(isEmergencyFallback ? { isEmergencyFallback: true } : {}),
      createdAt: mdParseCreatedMs(rec.created),
      description: typeof rec.description === 'string' ? rec.description.slice(0, 180) : undefined,
    });
  }

  if (!seen.has('openrouter/free')) {
    models.push({
      id: 'openrouter/free',
      displayName: 'OpenRouter Free Auto',
      provider: 'openrouter',
      contextLength: 131_072,
      supportsVision: false,
      supportsReasoning: true,
      supportsTools: true,
      isFree: true,
      curatedPriority: 8,
      avgLatencyMs: 900,
    });
  }

  return {
    models,
    trace: {
      provider: 'openrouter',
      configured: true,
      status: 'ok',
      ok: true,
      durationMs: res.durationMs,
      httpStatus: res.status,
      rawCount: rows.length,
      keptCount: models.length,
      emergencyLlamaCount,
      droppedCounts: dropped,
      errorCode: null,
      errorMessage: null,
    },
  };
}
