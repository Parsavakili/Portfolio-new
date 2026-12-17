/**
 * Split-Deployment AI & Spider Backend Router with Automatic Same-Origin Vercel Fallback.
 *
 * - Reads `import.meta.env.VITE_LONG_AI_API_URL` (trimmed, no trailing slash).
 * - Routes long-running AI Chat, Orchestration (`/api/llm/*`), and Spider Crawler
 *   (`/api/scraper/*`) calls to the Render AI-only backend when configured.
 * - All normal site APIs (shop, blog, contact, guestbook, settings, auth) stay on
 *   same-origin Vercel `/api/...` and never call this helper.
 * - Automatically falls back to same-origin Vercel `/api/...` whenever Render is
 *   unreachable (network/CORS failure) or returns a cold-start / gateway status
 *   (502, 503, 504), while strictly respecting manual user AbortSignal cancels.
 */

export const RENDER_FALLBACK_HTTP_STATUSES = new Set<number>([
  502, 503, 504, 520, 521, 522, 523, 524, 525, 526, 530,
]);

function readEnvLongAiUrl(): string | undefined {
  try {
    const meta = import.meta as unknown as { env?: Record<string, unknown> };
    const value = meta?.env?.VITE_LONG_AI_API_URL;
    return typeof value === 'string' ? value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Returns a normalized base URL (`https://example.onrender.com`, no trailing slash)
 * or `''` if `VITE_LONG_AI_API_URL` is unset or invalid.
 */
export function getLongAiApiBaseUrl(rawOverride?: string): string {
  const raw = rawOverride !== undefined ? rawOverride : readEnvLongAiUrl();
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return trimmed;
  } catch {
    return '';
  }
}

/**
 * Resolves an `/api/...` path against `VITE_LONG_AI_API_URL` when configured,
 * otherwise returns the same-origin path unchanged.
 */
export function buildAiEndpointUrl(apiPath: string, baseUrlOverride?: string): string {
  const normalizedPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const base =
    baseUrlOverride !== undefined
      ? getLongAiApiBaseUrl(baseUrlOverride)
      : getLongAiApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export function isRenderFallbackStatus(status: number): boolean {
  return RENDER_FALLBACK_HTTP_STATUSES.has(status);
}

export function isManualAbortLike(error: unknown, signal?: AbortSignal | null): boolean {
  if (signal?.aborted) return true;
  if (!error || typeof error !== 'object') return false;
  const errObj = error as { name?: unknown; code?: unknown };
  return (
    errObj.name === 'AbortError' ||
    errObj.name === 'ManualAbortError' ||
    errObj.code === 'ABORT_ERR'
  );
}

export function isCrossOriginAbsoluteUrl(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return false;
  if (typeof window === 'undefined' || !window.location?.origin) return true;
  try {
    return new URL(url).origin !== window.location.origin;
  } catch {
    return false;
  }
}

export interface AiFallbackFetchOptions {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  onFallback?: (reason: string) => void;
}

/**
 * Fetches an AI/Scraper endpoint from Render (`VITE_LONG_AI_API_URL`) first when
 * configured, automatically falling back to same-origin Vercel (`apiPath`) on
 * network/CORS errors or HTTP 502/503/504 cold-start failures.
 */
export async function fetchAiWithVercelFallback(
  apiPath: string,
  init: RequestInit = {},
  options: AiFallbackFetchOptions = {}
): Promise<Response> {
  const normalizedPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const fetchFn = options.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const base =
    options.baseUrl !== undefined
      ? getLongAiApiBaseUrl(options.baseUrl)
      : getLongAiApiBaseUrl();

  if (!base) {
    return fetchFn(normalizedPath, init);
  }

  const remoteUrl = `${base}${normalizedPath}`;
  try {
    const response = await fetchFn(remoteUrl, init);
    if (!isRenderFallbackStatus(response.status)) {
      return response;
    }
    try {
      await response.body?.cancel();
    } catch {
      // Ignore stream cancel error before fallback retry
    }
    options.onFallback?.(`HTTP ${response.status} from ${base}`);
  } catch (err) {
    if (isManualAbortLike(err, init.signal)) {
      throw err;
    }
    const reason = err instanceof Error ? err.message : String(err);
    options.onFallback?.(`Network error from ${base}: ${reason}`);
  }

  return fetchFn(normalizedPath, init);
}

/**
 * Wraps `fetchImpl` so streaming transports (`zeroTimeoutStreamFetch`) targeting a
 * cross-origin Render URL transparently fall back to same-origin `fallbackApiPath`
 * on network failure or HTTP 502/503/504 cold-start responses.
 */
export function createVercelFallbackFetch(
  fallbackApiPath: string,
  options: Pick<AiFallbackFetchOptions, 'fetchImpl' | 'onFallback'> = {}
): typeof fetch {
  const normalizedFallback = fallbackApiPath.startsWith('/')
    ? fallbackApiPath
    : `/${fallbackApiPath}`;
  const baseFetch = options.fetchImpl ?? globalThis.fetch.bind(globalThis);

  return (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const urlStr =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    if (!isCrossOriginAbsoluteUrl(urlStr)) {
      return baseFetch(input, init);
    }

    try {
      const response = await baseFetch(input, init);
      if (!isRenderFallbackStatus(response.status)) {
        return response;
      }
      try {
        await response.body?.cancel();
      } catch {
        // Ignore stream cancel error
      }
      options.onFallback?.(`HTTP ${response.status} from ${urlStr}`);
    } catch (err) {
      if (isManualAbortLike(err, init?.signal)) {
        throw err;
      }
      const reason = err instanceof Error ? err.message : String(err);
      options.onFallback?.(`Network error from ${urlStr}: ${reason}`);
    }

    return baseFetch(normalizedFallback, init);
  }) as typeof fetch;
}
