/**
 * Zero-Token Spider Crawler — Fetch Adapters, Robots.txt, SPA Detection & Backend Proxy
 *
 * - Primary fast static HTML fetch adapter with SSRF validation, robots.txt
 *   obedience, polite per-host delay, identifiable User-Agent, and patient
 *   exponential backoff on 429/5xx (ZERO timeouts; AbortSignal is manual-only).
 * - Deterministic Empty-SPA Shell Detector + pluggable JS-rendering adapter
 *   interface (Firecrawl / Jina Reader / Playwright worker) triggered ONLY
 *   when static HTML is an empty client-side SPA shell.
 * - Backend SSE proxy client (`/api/scraper/crawl`) built on Phase 1
 *   `zeroTimeoutStreamFetch` so browser crawls bypass CORS with 10–15s
 *   keep-alive heartbeats.
 */

import {
  zeroTimeoutStreamFetch,
  withPatientRetry,
  abortableSleep,
  ZeroTimeoutHttpError,
  type SseHeartbeatPayload,
} from '../runtime/zeroTimeoutTransport';
import {
  validateOutboundUrl,
  type UrlPolicyOptions,
} from '../deterministic/deterministicPipeline';
import {
  createVercelFallbackFetch,
  resolveSmartAiTarget,
} from '../../utils/aiBackendRouting';

export const SPIDER_USER_AGENT =
  'ParsaAISpider/2.0 (+https://parsa-vakili.dev/bot)';

export interface RobotsRules {
  disallow: string[];
  allow: string[];
  crawlDelayMs: number;
  sitemaps: string[];
}

/**
 * Deterministic RFC 9309-style `robots.txt` parser honoring User-Agent matching
 * (`ParsaAISpider` or `*`), Allow/Disallow longest-prefix precedence,
 * `Crawl-delay`, and `Sitemap:` directives.
 */
export function parseRobotsTxt(
  rawText: string,
  userAgentToken = 'parsaaispider'
): RobotsRules {
  const tokenLower = userAgentToken.toLowerCase();
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');

  const specific: RobotsRules = {
    disallow: [],
    allow: [],
    crawlDelayMs: 0,
    sitemaps: [],
  };
  const wildcard: RobotsRules = {
    disallow: [],
    allow: [],
    crawlDelayMs: 0,
    sitemaps: [],
  };
  const globalSitemaps: string[] = [];

  let currentAgents: string[] = [];
  let sawRuleInBlock = false;

  for (const rawLine of lines) {
    const noComment = rawLine.replace(/#.*$/, '').trim();
    if (!noComment) continue;
    const colon = noComment.indexOf(':');
    if (colon === -1) continue;
    const key = noComment.slice(0, colon).trim().toLowerCase();
    const val = noComment.slice(colon + 1).trim();

    if (key === 'sitemap') {
      if (/^https?:\/\//i.test(val)) globalSitemaps.push(val);
      continue;
    }

    if (key === 'user-agent') {
      if (sawRuleInBlock) {
        currentAgents = [];
        sawRuleInBlock = false;
      }
      currentAgents.push(val.toLowerCase());
      continue;
    }

    sawRuleInBlock = true;
    const targets: RobotsRules[] = [];
    if (
      currentAgents.some(
        (ua) => ua !== '*' && (tokenLower.includes(ua) || ua.includes(tokenLower))
      )
    ) {
      targets.push(specific);
    }
    if (currentAgents.includes('*')) {
      targets.push(wildcard);
    }

    for (const target of targets) {
      if (key === 'disallow' && val) {
        target.disallow.push(val);
      } else if (key === 'allow' && val) {
        target.allow.push(val);
      } else if (key === 'crawl-delay') {
        const secs = Number(val);
        if (Number.isFinite(secs) && secs > 0) {
          target.crawlDelayMs = Math.min(10_000, Math.round(secs * 1000));
        }
      }
    }
  }

  const hasSpecific =
    specific.disallow.length > 0 ||
    specific.allow.length > 0 ||
    specific.crawlDelayMs > 0;
  const chosen = hasSpecific ? specific : wildcard;

  return {
    disallow: Array.from(new Set(chosen.disallow)),
    allow: Array.from(new Set(chosen.allow)),
    crawlDelayMs: chosen.crawlDelayMs,
    sitemaps: Array.from(new Set(globalSitemaps)),
  };
}

function robotsRuleMatchesPath(pathname: string, rule: string): boolean {
  if (rule === '/') return true;
  const escaped = rule
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*');
  const anchored = escaped.endsWith('$')
    ? `^${escaped}`
    : `^${escaped}`;
  try {
    return new RegExp(anchored).test(pathname);
  } catch {
    return pathname.startsWith(rule);
  }
}

export function isPathAllowedByRobots(
  pathname: string,
  rules: RobotsRules
): boolean {
  let longestAllow = -1;
  let longestDisallow = -1;
  for (const allowRule of rules.allow) {
    if (robotsRuleMatchesPath(pathname, allowRule)) {
      longestAllow = Math.max(longestAllow, allowRule.length);
    }
  }
  for (const disallowRule of rules.disallow) {
    if (robotsRuleMatchesPath(pathname, disallowRule)) {
      longestDisallow = Math.max(longestDisallow, disallowRule.length);
    }
  }
  if (longestDisallow === -1) return true;
  return longestAllow >= longestDisallow;
}

/**
 * Deterministic SPA Shell Detector:
 * Returns true ONLY when fetched static HTML is an empty client-side SPA
 * container (e.g. `<div id="root"></div>`, `<div id="__next"></div>`) with
 * virtually no visible body text, so JS rendering is never wasted on normal pages.
 */
export function detectEmptySpaShell(html: string): boolean {
  const withoutScripts = html
    .replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  const visibleText = withoutScripts
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (visibleText.length >= 260) {
    return false;
  }

  const hasSpaMount =
    /<div\b[^>]*\bid\s*=\s*["'](?:root|app|__next|__nuxt|svelte|mount)["'][^>]*>\s*<\/div>/i.test(
      html
    ) ||
    /<app-root\b[^>]*>\s*<\/app-root>/i.test(html) ||
    /you\s+need\s+to\s+enable\s+javascript|please\s+enable\s+javascript/i.test(html);

  const scriptCount = (html.match(/<script\b/gi) || []).length;
  return hasSpaMount || (visibleText.length < 80 && scriptCount >= 2);
}

export interface FetchPageRequest {
  url: string;
  signal?: AbortSignal;
  obeyRobotsTxt?: boolean;
  allowJsRendering?: boolean;
  urlPolicy?: UrlPolicyOptions;
}

export interface FetchPageResponse {
  url: string;
  finalUrl: string;
  status: number;
  contentType: string;
  html: string;
  renderedViaJs: boolean;
  adapterUsed: string;
  elapsedMs: number;
  robotsSitemaps?: string[];
}

export interface JsRenderAdapter {
  readonly name: string;
  render(url: string, signal?: AbortSignal): Promise<{ html: string; finalUrl: string }>;
}

/**
 * Pluggable Jina Reader / Firecrawl / Playwright Worker JS-Render Adapters.
 * Never invoked unless `detectEmptySpaShell(html)` is true AND allowed by tier.
 */
export class JinaReaderJsRenderAdapter implements JsRenderAdapter {
  public readonly name = 'jina-reader';
  private readonly apiKey?: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: { apiKey?: string; fetchImpl?: typeof fetch } = {}) {
    this.apiKey = options.apiKey;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async render(
    url: string,
    signal?: AbortSignal
  ): Promise<{ html: string; finalUrl: string }> {
    const headers: Record<string, string> = {
      'User-Agent': SPIDER_USER_AGENT,
      Accept: 'text/html, text/plain',
    };
    if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;
    const res = await this.fetchImpl(`https://r.jina.ai/${url}`, {
      method: 'GET',
      headers,
      signal,
    });
    if (!res.ok) {
      throw new ZeroTimeoutHttpError(res.status, await res.text().catch(() => ''));
    }
    const text = await res.text();
    const html = `<article><pre>${text.replace(/</g, '&lt;')}</pre></article>`;
    return { html, finalUrl: url };
  }
}

export class FirecrawlJsRenderAdapter implements JsRenderAdapter {
  public readonly name = 'firecrawl';
  private readonly apiKey: string;
  private readonly endpoint: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: {
    apiKey: string;
    endpoint?: string;
    fetchImpl?: typeof fetch;
  }) {
    this.apiKey = options.apiKey;
    this.endpoint = options.endpoint ?? 'https://api.firecrawl.dev/v1/scrape';
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async render(
    url: string,
    signal?: AbortSignal
  ): Promise<{ html: string; finalUrl: string }> {
    const res = await this.fetchImpl(this.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({ url, formats: ['html'] }),
      signal,
    });
    if (!res.ok) {
      throw new ZeroTimeoutHttpError(res.status, await res.text().catch(() => ''));
    }
    const json = (await res.json()) as { data?: { html?: string } };
    return { html: json.data?.html ?? '', finalUrl: url };
  }
}

export class PlaywrightWorkerJsRenderAdapter implements JsRenderAdapter {
  public readonly name = 'playwright-worker';
  private readonly workerEndpoint: string;
  private readonly bearerToken?: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: {
    workerEndpoint: string;
    bearerToken?: string;
    fetchImpl?: typeof fetch;
  }) {
    this.workerEndpoint = options.workerEndpoint;
    this.bearerToken = options.bearerToken;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async render(
    url: string,
    signal?: AbortSignal
  ): Promise<{ html: string; finalUrl: string }> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.bearerToken) headers.Authorization = `Bearer ${this.bearerToken}`;
    const res = await this.fetchImpl(this.workerEndpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ url }),
      signal,
    });
    if (!res.ok) {
      throw new ZeroTimeoutHttpError(res.status, await res.text().catch(() => ''));
    }
    const json = (await res.json()) as { html?: string; finalUrl?: string };
    return { html: json.html ?? '', finalUrl: json.finalUrl ?? url };
  }
}

export interface SpiderFetchAdapter {
  readonly name: string;
  fetchPage(request: FetchPageRequest): Promise<FetchPageResponse>;
  fetchSitemap?(originUrl: string, signal?: AbortSignal): Promise<string | null>;
}

/**
 * Primary fast static HTML fetch adapter with SSRF blocking, `robots.txt`
 * obedience, polite per-host pacing, patient exponential backoff on 429/5xx,
 * and automatic JS-render fallback ONLY on empty SPA shells.
 */
export class StaticHtmlFetchAdapter implements SpiderFetchAdapter {
  public readonly name = 'static-html';
  private readonly fetchImpl: typeof fetch;
  private readonly jsRenderAdapter?: JsRenderAdapter;
  private readonly defaultHostDelayMs: number;
  private readonly robotsCache = new Map<string, RobotsRules>();
  private readonly hostLastFetchMs = new Map<string, number>();

  constructor(options: {
    fetchImpl?: typeof fetch;
    jsRenderAdapter?: JsRenderAdapter;
    defaultHostDelayMs?: number;
  } = {}) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.jsRenderAdapter = options.jsRenderAdapter;
    this.defaultHostDelayMs = Math.max(0, options.defaultHostDelayMs ?? 200);
  }

  private async getRobotsForOrigin(
    origin: string,
    signal?: AbortSignal
  ): Promise<RobotsRules> {
    const cached = this.robotsCache.get(origin);
    if (cached) return cached;
    try {
      const robotsUrl = `${origin}/robots.txt`;
      const check = validateOutboundUrl(robotsUrl);
      if (!check.allowed) {
        const empty: RobotsRules = { disallow: [], allow: [], crawlDelayMs: 0, sitemaps: [] };
        this.robotsCache.set(origin, empty);
        return empty;
      }
      const res = await this.fetchImpl(robotsUrl, {
        method: 'GET',
        headers: { 'User-Agent': SPIDER_USER_AGENT },
        signal,
      });
      if (!res.ok) {
        const empty: RobotsRules = { disallow: [], allow: [], crawlDelayMs: 0, sitemaps: [] };
        this.robotsCache.set(origin, empty);
        return empty;
      }
      const text = await res.text();
      const parsed = parseRobotsTxt(text);
      this.robotsCache.set(origin, parsed);
      return parsed;
    } catch {
      const empty: RobotsRules = { disallow: [], allow: [], crawlDelayMs: 0, sitemaps: [] };
      this.robotsCache.set(origin, empty);
      return empty;
    }
  }

  private async respectHostDelay(
    host: string,
    minDelayMs: number,
    signal?: AbortSignal
  ): Promise<void> {
    const wait = Math.max(this.defaultHostDelayMs, minDelayMs);
    if (wait <= 0) return;
    const last = this.hostLastFetchMs.get(host) ?? 0;
    const remaining = last + wait - Date.now();
    if (remaining > 0) {
      await abortableSleep(remaining, signal);
    }
    this.hostLastFetchMs.set(host, Date.now());
  }

  async fetchSitemap(
    originUrl: string,
    signal?: AbortSignal
  ): Promise<string | null> {
    const check = validateOutboundUrl(originUrl);
    if (!check.allowed) return null;
    try {
      const res = await this.fetchImpl(originUrl, {
        method: 'GET',
        headers: { 'User-Agent': SPIDER_USER_AGENT, Accept: 'application/xml, text/xml' },
        signal,
      });
      if (!res.ok) return null;
      return await res.text();
    } catch {
      return null;
    }
  }

  async fetchPage(request: FetchPageRequest): Promise<FetchPageResponse> {
    const startedAt = Date.now();
    const validation = validateOutboundUrl(request.url, request.urlPolicy);
    if (!validation.allowed || !validation.normalizedUrl) {
      throw new Error(validation.reason ?? 'URL blocked by SSRF guard.');
    }

    const parsedUrl = new URL(validation.normalizedUrl);
    let robotsRules: RobotsRules | null = null;
    if (request.obeyRobotsTxt !== false) {
      robotsRules = await this.getRobotsForOrigin(parsedUrl.origin, request.signal);
      if (!isPathAllowedByRobots(parsedUrl.pathname, robotsRules)) {
        throw new Error(`Blocked by robots.txt policy (${parsedUrl.pathname}).`);
      }
    }

    await this.respectHostDelay(
      parsedUrl.hostname,
      robotsRules?.crawlDelayMs ?? 0,
      request.signal
    );

    const response = await withPatientRetry(
      async () => {
        const res = await this.fetchImpl(validation.normalizedUrl!, {
          method: 'GET',
          headers: {
            'User-Agent': SPIDER_USER_AGENT,
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9,fa;q=0.8',
          },
          signal: request.signal,
        });
        if (res.status === 429 || res.status >= 500) {
          throw new ZeroTimeoutHttpError(
            res.status,
            await res.text().catch(() => '')
          );
        }
        return res;
      },
      {
        maxAttempts: 3,
        baseDelayMs: 600,
        maxDelayMs: 12_000,
        signal: request.signal,
      }
    );

    const contentType = response.headers.get('content-type') || 'text/html';
    let html = await response.text();
    let finalUrl = response.url || validation.normalizedUrl;
    let renderedViaJs = false;
    let adapterUsed = this.name;

    if (
      request.allowJsRendering &&
      this.jsRenderAdapter &&
      detectEmptySpaShell(html)
    ) {
      const rendered = await this.jsRenderAdapter.render(finalUrl, request.signal);
      if (rendered.html.trim().length > html.trim().length) {
        html = rendered.html;
        finalUrl = rendered.finalUrl;
        renderedViaJs = true;
        adapterUsed = this.jsRenderAdapter.name;
      }
    }

    return {
      url: validation.normalizedUrl,
      finalUrl,
      status: response.status,
      contentType,
      html,
      renderedViaJs,
      adapterUsed,
      elapsedMs: Date.now() - startedAt,
      robotsSitemaps: robotsRules?.sitemaps,
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Backend SSE Proxy Client (`/api/scraper/crawl`)
// ─────────────────────────────────────────────────────────────────────────────

export interface BackendCrawlStreamEvent {
  type: 'start' | 'page' | 'skip' | 'progress' | 'heartbeat' | 'complete' | 'error';
  payload: Record<string, unknown>;
}

export interface BackendProxyCrawlRequest {
  seedUrl: string;
  strategy: 'single' | 'bfs' | 'dfs' | 'relevance';
  maxDepth: number;
  maxPages: number;
  sameDomain: boolean;
  includePatterns?: string[];
  excludePatterns?: string[];
  goalQuery?: string;
  obeyRobotsTxt?: boolean;
  jsRendering?: boolean;
  concurrency?: number;
  tokenBudget?: number;
  cssSelectors?: string[];
  authBearerToken?: string;
  endpoint?: string;
  /** Bound ONLY to manual user Cancel/Stop action (zero timeout). */
  signal?: AbortSignal;
  onEvent: (event: BackendCrawlStreamEvent) => void;
  onHeartbeat?: (hb: SseHeartbeatPayload) => void;
  fetchImpl?: typeof fetch;
}

export async function streamSpiderCrawlFromBackend(
  request: BackendProxyCrawlRequest
): Promise<void> {
  const headers: Record<string, string> = {};
  if (request.authBearerToken) {
    headers.Authorization = `Bearer ${request.authBearerToken}`;
  }

  const crawlUrl =
    request.endpoint ??
    resolveSmartAiTarget({
      apiPath: '/api/scraper/crawl',
      routingMode: 'render-first',
      isPipeline: true,
    }).primaryUrl;
  const transportFetch = createVercelFallbackFetch('/api/scraper/crawl', {
    fetchImpl: request.fetchImpl,
    routingMode: 'render-first',
    isPipeline: true,
  });

  await zeroTimeoutStreamFetch({
    url: crawlUrl,
    method: 'POST',
    headers,
    signal: request.signal,
    timeout: null,
    fetchImpl: transportFetch,
    body: {
      seedUrl: request.seedUrl,
      strategy: request.strategy,
      maxDepth: request.maxDepth,
      maxPages: request.maxPages,
      sameDomain: request.sameDomain,
      includePatterns: request.includePatterns,
      excludePatterns: request.excludePatterns,
      goalQuery: request.goalQuery,
      obeyRobotsTxt: request.obeyRobotsTxt ?? true,
      jsRendering: request.jsRendering ?? false,
      concurrency: request.concurrency ?? 3,
      tokenBudget: request.tokenBudget ?? 6_000,
      cssSelectors: request.cssSelectors,
    },
    onHeartbeat: (hb) => {
      request.onHeartbeat?.(hb);
      request.onEvent({
        type: 'heartbeat',
        payload: hb as unknown as Record<string, unknown>,
      });
    },
    onEvent: (evt) => {
      if (evt.event === 'heartbeat' || evt.data === '[DONE]') return;
      try {
        const parsed = JSON.parse(evt.data) as Record<string, unknown>;
        const evType = (
          ['start', 'page', 'skip', 'progress', 'complete', 'error'].includes(
            evt.event
          )
            ? evt.event
            : 'progress'
        ) as BackendCrawlStreamEvent['type'];
        request.onEvent({ type: evType, payload: parsed });
      } catch {
        // Ignore malformed non-JSON frame
      }
    },
  });
}
