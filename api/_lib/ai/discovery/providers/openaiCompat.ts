import {
  DISCOVERY_PROVIDER_TIMEOUT_MS,
  evaluateLlamaPolicy,
  NON_CHAT_EXCLUDE_RE,
  REASONING_MODEL_RE,
  resolveDefaultAllowLlamaEmergencyFallback,
  VISION_MODEL_RE,
} from '../constants';
import type {
  DiscoveryFetchOptions,
  DiscoveryProviderId,
  ProviderDebugTrace,
  ProviderDroppedCounts,
  ProviderFetchResult,
  RawDiscoveredModel,
} from '../types';

export function mdEmptyDroppedCounts(): ProviderDroppedCounts {
  return { paid: 0, llama: 0, nonChat: 0, duplicate: 0 };
}

export function mdSanitizeDiscoveryError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  return raw
    .replace(/([?&]key=)[^&\s]+/gi, '$1[redacted]')
    .replace(/Bearer\s+[^\s]+/gi, 'Bearer [redacted]')
    .replace(/nvapi-[A-Za-z0-9_-]{6,}/gi, '[redacted-key]')
    .replace(/sk-[A-Za-z0-9_-]{8,}/gi, '[redacted-key]')
    .replace(/AIza[0-9A-Za-z_-]{16,}/g, '[redacted-key]')
    .replace(/gh[pousr]_[A-Za-z0-9_]{8,}/g, '[redacted-key]')
    .slice(0, 220);
}

export function mdMakeDisplayName(modelId: string): string {
  const leaf = modelId.includes('/') ? modelId.split('/').pop() || modelId : modelId;
  return leaf
    .replace(/:free$/i, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
}

export function mdParseCreatedMs(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw < 10_000_000_000 ? raw * 1000 : raw;
  }
  if (typeof raw === 'string' && raw.trim()) {
    const ms = Date.parse(raw.trim());
    return Number.isFinite(ms) && ms > 0 ? ms : undefined;
  }
  return undefined;
}

export function mdBuildUnconfiguredTrace(
  provider: DiscoveryProviderId
): ProviderDebugTrace {
  return {
    provider,
    configured: false,
    status: 'unconfigured',
    ok: true,
    durationMs: 0,
    httpStatus: null,
    rawCount: 0,
    keptCount: 0,
    droppedCounts: mdEmptyDroppedCounts(),
    errorCode: null,
    errorMessage: null,
  };
}

export async function mdFetchJsonWithTimeout(
  url: string,
  init: RequestInit,
  opts: { fetchImpl?: typeof fetch; timeoutMs?: number } = {}
): Promise<{
  ok: boolean;
  status: number | null;
  data: unknown;
  durationMs: number;
  errorCode: string | null;
  errorMessage: string | null;
}> {
  const fetchFn = opts.fetchImpl ?? globalThis.fetch;
  const timeoutMs = Math.max(500, opts.timeoutMs ?? DISCOVERY_PROVIDER_TIMEOUT_MS);
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  if (typeof (timer as { unref?: () => void }).unref === 'function') {
    (timer as { unref: () => void }).unref();
  }

  try {
    const res = await fetchFn(url, { ...init, signal: controller.signal });
    const durationMs = Math.max(0, Date.now() - started);
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data: null,
        durationMs,
        errorCode: `HTTP_${res.status}`,
        errorMessage: `Provider returned HTTP ${res.status}`,
      };
    }
    const data = await res.json();
    return { ok: true, status: res.status, data, durationMs, errorCode: null, errorMessage: null };
  } catch (err) {
    const durationMs = Math.max(0, Date.now() - started);
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: null,
      data: null,
      durationMs,
      errorCode: isAbort ? 'TIMEOUT' : 'FETCH_ERROR',
      errorMessage: isAbort
        ? `Metadata fetch timed out after ${timeoutMs}ms`
        : mdSanitizeDiscoveryError(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchOpenAiCompatDiscoveryProvider(
  config: {
    provider: DiscoveryProviderId;
    url: string;
    apiKey: string;
    extraHeaders?: Record<string, string>;
    defaultContextLength?: number;
  },
  opts: DiscoveryFetchOptions = {}
): Promise<ProviderFetchResult> {
  if (!config.apiKey.trim()) {
    return { models: [], trace: mdBuildUnconfiguredTrace(config.provider) };
  }

  const allowEmergency =
    opts.allowLlamaEmergencyFallback ?? resolveDefaultAllowLlamaEmergencyFallback(opts.env);
  const dropped = mdEmptyDroppedCounts();
  let emergencyLlamaCount = 0;
  const res = await mdFetchJsonWithTimeout(
    config.url,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`,
        ...(config.extraHeaders ?? {}),
      },
    },
    opts
  );

  if (!res.ok) {
    return {
      models: [],
      trace: {
        provider: config.provider,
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
    const id = typeof rec.id === 'string' ? rec.id.trim() : '';
    if (!id) continue;
    const lower = id.toLowerCase();
    if (seen.has(lower)) {
      dropped.duplicate += 1;
      continue;
    }
    const displayName =
      typeof rec.name === 'string' && rec.name.trim()
        ? rec.name.trim()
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
    const contextLength = Number(
      rec.context_length ?? rec.max_context_length ?? config.defaultContextLength ?? 32_768
    );
    models.push({
      id,
      displayName,
      provider: config.provider,
      contextLength: Number.isFinite(contextLength) && contextLength > 0 ? contextLength : 32_768,
      supportsVision: VISION_MODEL_RE.test(id),
      supportsReasoning: REASONING_MODEL_RE.test(id),
      isFree: true,
      ...(isEmergencyFallback ? { isEmergencyFallback: true } : {}),
      createdAt: mdParseCreatedMs(rec.created),
    });
  }

  return {
    models,
    trace: {
      provider: config.provider,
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
