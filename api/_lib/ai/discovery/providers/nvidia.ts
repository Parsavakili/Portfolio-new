import {
  evaluateLlamaPolicy,
  NON_CHAT_EXCLUDE_RE,
  NVIDIA_CURATED_METADATA,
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

const NVIDIA_MODELS_URL = 'https://integrate.api.nvidia.com/v1/models';
const NVIDIA_SPECIALIZED_EXCLUDE_RE = /(?:^|\/)kumo-|decision-8b|cuopt|trellis|nemoretriever/i;

function mdResolveNvidiaDiscoveryKey(env: Record<string, string | undefined>): string {
  const candidates = [
    env.NVIDIA_API_KEY,
    env.CHATBOTHELPER_API_KEY,
    env.CHATBOTHELPER_API,
    env.Chatbothelper,
    env.CHATBOTHELPER,
    env.NVIDIA_CHATBOTHELPER_API_KEY,
  ];
  for (const val of candidates) {
    const trimmed = (val ?? '').trim();
    if (trimmed) return trimmed;
  }
  return '';
}

export async function fetchNvidiaDiscoveryModels(
  opts: DiscoveryFetchOptions = {}
): Promise<ProviderFetchResult> {
  const env = opts.env ?? process.env;
  const apiKey = mdResolveNvidiaDiscoveryKey(env);
  if (!apiKey) {
    return { models: [], trace: mdBuildUnconfiguredTrace('nvidia') };
  }

  const allowEmergency =
    opts.allowLlamaEmergencyFallback ?? resolveDefaultAllowLlamaEmergencyFallback(env);
  const dropped = mdEmptyDroppedCounts();
  let emergencyLlamaCount = 0;
  const res = await mdFetchJsonWithTimeout(
    NVIDIA_MODELS_URL,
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
        provider: 'nvidia',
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
    const curated = NVIDIA_CURATED_METADATA[lower] ?? NVIDIA_CURATED_METADATA[id];
    const displayName = curated?.displayName ?? mdMakeDisplayName(id);
    const llamaDecision = evaluateLlamaPolicy(id, displayName, allowEmergency);
    if (llamaDecision === 'drop-llama') {
      dropped.llama += 1;
      continue;
    }
    if (NON_CHAT_EXCLUDE_RE.test(id) || NVIDIA_SPECIALIZED_EXCLUDE_RE.test(id)) {
      dropped.nonChat += 1;
      continue;
    }

    const isEmergencyFallback = llamaDecision === 'allow-emergency';
    if (isEmergencyFallback) {
      emergencyLlamaCount += 1;
    }

    seen.add(lower);
    const rawCtx = Number(rec.context_length ?? rec.max_context_length ?? 0);
    models.push({
      id,
      displayName,
      provider: 'nvidia',
      contextLength:
        curated?.contextLength ?? (Number.isFinite(rawCtx) && rawCtx > 0 ? rawCtx : 131_072),
      supportsVision: curated?.supportsVision ?? VISION_MODEL_RE.test(id),
      supportsReasoning: curated?.supportsReasoning ?? REASONING_MODEL_RE.test(id),
      supportsTools: curated?.supportsTools ?? true,
      isFree: true,
      ...(isEmergencyFallback ? { isEmergencyFallback: true } : {}),
      createdAt: mdParseCreatedMs(rec.created),
      curatedPriority: curated?.curatedPriority ?? (lower.startsWith('nvidia/nemotron') ? 10 : 4),
      avgLatencyMs: curated?.avgLatencyMs,
    });
  }

  // Ensure curated healthy NVIDIA chat models are always represented if API returns a partial page
  for (const [id, meta] of Object.entries(NVIDIA_CURATED_METADATA)) {
    const displayName = meta.displayName ?? mdMakeDisplayName(id);
    if (seen.has(id.toLowerCase()) || evaluateLlamaPolicy(id, displayName, allowEmergency) !== 'allow-primary') {
      continue;
    }
    seen.add(id.toLowerCase());
    models.push({
      id,
      displayName,
      provider: 'nvidia',
      contextLength: meta.contextLength ?? 131_072,
      supportsVision: Boolean(meta.supportsVision),
      supportsReasoning: Boolean(meta.supportsReasoning),
      supportsTools: meta.supportsTools ?? true,
      isFree: true,
      curatedPriority: meta.curatedPriority ?? 12,
      avgLatencyMs: meta.avgLatencyMs,
    });
  }

  return {
    models,
    trace: {
      provider: 'nvidia',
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
