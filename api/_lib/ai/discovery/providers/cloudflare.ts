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
  mdSanitizeDiscoveryError,
} from './openaiCompat';

const CLOUDFLARE_SEARCH_TIMEOUT_MS = 8_000;
const CLOUDFLARE_ACCOUNT_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
const CLOUDFLARE_ALLOWED_FAMILY_RE = /qwen|glm|deepseek|gpt-oss/i;
const CLOUDFLARE_UTILITY_EXCLUDE_RE =
  /sqlcoder|guard|classifier|sentiment|translation|summarization|speech|whisper|bge|m2m100|distilbert/i;

export const CLOUDFLARE_CURATED_DEFAULTS: readonly RawDiscoveredModel[] = [
  {
    id: '@cf/openai/gpt-oss-120b',
    displayName: 'GPT-OSS 120B (Cloudflare)',
    provider: 'cloudflare',
    contextLength: 131_072,
    supportsVision: false,
    supportsReasoning: true,
    supportsTools: true,
    isFree: true,
    curatedPriority: 11,
    avgLatencyMs: 950,
  },
  {
    id: '@cf/deepseek-ai/deepseek-r1-distill-qwen-32b',
    displayName: 'DeepSeek R1 Distill Qwen 32B',
    provider: 'cloudflare',
    contextLength: 81_920,
    supportsVision: false,
    supportsReasoning: true,
    supportsTools: false,
    isFree: true,
    curatedPriority: 10,
    avgLatencyMs: 900,
  },
];

export interface CloudflareCredentials {
  accountId: string;
  token: string;
  tokens: string[];
  baseUrl: string;
}

export function resolveCloudflareCredentials(
  env: Record<string, string | undefined> = process.env
): CloudflareCredentials | null {
  const accountId = (env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const rawToken = (env.CLOUDFLARE_API_TOKEN || '').trim();
  if (!accountId || !rawToken || !CLOUDFLARE_ACCOUNT_ID_RE.test(accountId)) {
    return null;
  }
  const tokens = rawToken
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  if (tokens.length === 0) return null;
  return {
    accountId,
    token: tokens[0],
    tokens,
    baseUrl: `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/v1`,
  };
}

export function mdSanitizeCloudflareError(
  raw: unknown,
  creds?: Pick<CloudflareCredentials, 'accountId' | 'tokens'> | null
): string {
  let msg = mdSanitizeDiscoveryError(raw);
  if (creds?.accountId) {
    msg = msg.split(creds.accountId).join('[redacted-account]');
  }
  for (const tok of creds?.tokens ?? []) {
    if (tok.length >= 6) {
      msg = msg.split(tok).join('[redacted-token]');
    }
  }
  return msg.replace(/accounts\/[a-zA-Z0-9_-]{8,64}\//gi, 'accounts/[redacted-account]/');
}

function mdBuildCloudflareFallbackModels(
  env: Record<string, string | undefined>,
  allowEmergency: boolean
): RawDiscoveredModel[] {
  const out: RawDiscoveredModel[] = [];
  const seen = new Set<string>();

  const appendOverride = (rawId: string | undefined, fast: boolean) => {
    const id = (rawId || '').trim();
    if (!id || NON_CHAT_EXCLUDE_RE.test(id)) return;
    const displayName = mdMakeDisplayName(id);
    const llamaDecision = evaluateLlamaPolicy(id, displayName, allowEmergency);
    if (llamaDecision === 'drop-llama') return;
    const key = id.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push({
      id,
      displayName,
      provider: 'cloudflare',
      contextLength: 131_072,
      supportsVision: VISION_MODEL_RE.test(id),
      supportsReasoning: !fast && REASONING_MODEL_RE.test(id),
      supportsTools: true,
      isFree: true,
      ...(llamaDecision === 'allow-emergency' ? { isEmergencyFallback: true } : {}),
      curatedPriority: fast ? 12 : 13,
      ...(fast ? { avgLatencyMs: 550 } : {}),
    });
  };

  appendOverride(env.CLOUDFLARE_AI_MODEL, false);
  appendOverride(env.CLOUDFLARE_AI_FAST_MODEL, true);

  for (const curated of CLOUDFLARE_CURATED_DEFAULTS) {
    const key = curated.id.toLowerCase();
    if (seen.has(key)) continue;
    if (evaluateLlamaPolicy(curated.id, curated.displayName, allowEmergency) !== 'allow-primary') {
      continue;
    }
    seen.add(key);
    out.push({ ...curated });
  }
  return out;
}

function mdExtractCloudflareContext(rec: Record<string, unknown>): number {
  const props = Array.isArray(rec.properties) ? rec.properties : [];
  for (const prop of props) {
    if (!prop || typeof prop !== 'object') continue;
    const p = prop as Record<string, unknown>;
    const pid = String(p.property_id ?? '').toLowerCase();
    if (pid === 'context_window' || pid === 'max_context_length' || pid === 'max_input_tokens') {
      const val = Number(p.value);
      if (Number.isFinite(val) && val > 0) return val;
    }
  }
  const direct = Number(rec.context_length ?? rec.max_context_length ?? 0);
  return Number.isFinite(direct) && direct > 0 ? direct : 131_072;
}

export async function fetchCloudflareDiscoveryModels(
  opts: DiscoveryFetchOptions = {}
): Promise<ProviderFetchResult> {
  const env = opts.env ?? process.env;
  const creds = resolveCloudflareCredentials(env);
  if (!creds) {
    return { models: [], trace: mdBuildUnconfiguredTrace('cloudflare') };
  }

  const allowEmergency =
    opts.allowLlamaEmergencyFallback ?? resolveDefaultAllowLlamaEmergencyFallback(env);
  const dropped = mdEmptyDroppedCounts();
  let emergencyLlamaCount = 0;
  const searchUrl = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
    creds.accountId
  )}/ai/models/search?task=Text%20Generation`;

  const res = await mdFetchJsonWithTimeout(
    searchUrl,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${creds.token}`,
      },
    },
    {
      ...opts,
      timeoutMs: opts.timeoutMs ?? CLOUDFLARE_SEARCH_TIMEOUT_MS,
    }
  );

  const fallbackModels = mdBuildCloudflareFallbackModels(env, allowEmergency);

  if (!res.ok) {
    return {
      models: fallbackModels,
      trace: {
        provider: 'cloudflare',
        configured: true,
        status: 'error',
        ok: false,
        durationMs: res.durationMs,
        httpStatus: res.status,
        rawCount: 0,
        keptCount: fallbackModels.length,
        emergencyLlamaCount: fallbackModels.filter((m) => m.isEmergencyFallback).length,
        droppedCounts: dropped,
        errorCode: res.errorCode,
        errorMessage: mdSanitizeCloudflareError(res.errorMessage, creds),
      },
    };
  }

  const payload = res.data as { success?: boolean; result?: unknown; data?: unknown } | null;
  const rows = Array.isArray(payload?.result)
    ? payload.result
    : Array.isArray(payload?.data)
      ? payload.data
      : null;

  if (!rows) {
    return {
      models: fallbackModels,
      trace: {
        provider: 'cloudflare',
        configured: true,
        status: 'ok',
        ok: true,
        durationMs: res.durationMs,
        httpStatus: res.status,
        rawCount: 0,
        keptCount: fallbackModels.length,
        emergencyLlamaCount: fallbackModels.filter((m) => m.isEmergencyFallback).length,
        droppedCounts: dropped,
        errorCode: null,
        errorMessage: null,
      },
    };
  }

  const seen = new Set<string>();
  const models: RawDiscoveredModel[] = [];

  for (const item of rows) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id =
      typeof rec.name === 'string' && rec.name.trim()
        ? rec.name.trim()
        : typeof rec.id === 'string'
          ? rec.id.trim()
          : '';
    if (!id) continue;
    const lower = id.toLowerCase();
    if (seen.has(lower)) {
      dropped.duplicate += 1;
      continue;
    }
    const curated = CLOUDFLARE_CURATED_DEFAULTS.find((c) => c.id.toLowerCase() === lower);
    const displayName = curated?.displayName ?? mdMakeDisplayName(id);
    const llamaDecision = evaluateLlamaPolicy(id, displayName, allowEmergency);
    if (llamaDecision === 'drop-llama') {
      dropped.llama += 1;
      continue;
    }
    const isEmergencyFallback = llamaDecision === 'allow-emergency';
    const taskName =
      typeof (rec.task as Record<string, unknown> | undefined)?.name === 'string'
        ? String((rec.task as Record<string, unknown>).name).toLowerCase()
        : '';
    const isWrongTask = Boolean(taskName) && !taskName.includes('text generation');
    if (
      isWrongTask ||
      NON_CHAT_EXCLUDE_RE.test(id) ||
      CLOUDFLARE_UTILITY_EXCLUDE_RE.test(id) ||
      (!isEmergencyFallback && !CLOUDFLARE_ALLOWED_FAMILY_RE.test(id))
    ) {
      dropped.nonChat += 1;
      continue;
    }

    if (isEmergencyFallback) {
      emergencyLlamaCount += 1;
    }

    seen.add(lower);
    models.push({
      id,
      displayName,
      provider: 'cloudflare',
      contextLength: curated?.contextLength ?? mdExtractCloudflareContext(rec),
      supportsVision: curated?.supportsVision ?? VISION_MODEL_RE.test(id),
      supportsReasoning: curated?.supportsReasoning ?? REASONING_MODEL_RE.test(id),
      supportsTools: curated?.supportsTools ?? /qwen|glm|gpt-oss/i.test(id),
      isFree: true,
      ...(isEmergencyFallback ? { isEmergencyFallback: true } : {}),
      createdAt: mdParseCreatedMs(rec.created_at ?? rec.created),
      description:
        typeof rec.description === 'string' ? rec.description.slice(0, 180) : undefined,
      curatedPriority: curated?.curatedPriority ?? 8,
      avgLatencyMs: curated?.avgLatencyMs,
    });
  }

  for (const fallback of fallbackModels) {
    const key = fallback.id.toLowerCase();
    if (seen.has(key)) continue;
    if (evaluateLlamaPolicy(fallback.id, fallback.displayName, allowEmergency) === 'drop-llama') {
      continue;
    }
    if (fallback.isEmergencyFallback) emergencyLlamaCount += 1;
    seen.add(key);
    models.push(fallback);
  }

  return {
    models,
    trace: {
      provider: 'cloudflare',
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
