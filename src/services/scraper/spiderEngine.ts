/**
 * Zero-Token Spider Web Crawler Engine
 *
 * - Supports 4 strategies: Single-Page Deep Scrape, BFS, DFS, Relevance Spider
 * - Configurable maxDepth (0–4), maxPages (1–100, enforced against tierPolicyEngine),
 *   and worker concurrency pool (2–5)
 * - ZERO overall crawl session timeout (runs patiently until maxPages or Stop)
 * - Live Pause / Resume / Stop controls preserving all already-crawled pages
 * - Checkpoint persistence via Phase 1 `pipelineStateStore`
 * - Zero-token `/crawl` command parser & RAG Knowledge Base ingestion adapter
 */

import {
  pipelineStateStore,
  type PipelineStateStore,
} from '../runtime/pipelineStateStore';
import {
  isManualAbortError,
  type SseHeartbeatPayload,
} from '../runtime/zeroTimeoutTransport';
import {
  tierPolicyEngine,
  type StructuredLimitPayload,
  type TierActorContext,
  type TierPolicyEngine,
} from '../tiers/tierPolicyEngine';
import {
  tokenTelemetry,
  type TokenTelemetryStore,
} from '../deterministic/tokenTelemetry';
import {
  parseSlashCommand,
  type UrlPolicyOptions,
} from '../deterministic/deterministicPipeline';
import {
  SpiderFrontierQueue,
  canonicalizeUrl,
  extractLinksFromHtml,
  parseSitemapXml,
  type CrawlStrategy,
} from './frontierQueue';
import {
  compressCrawledPagesWithBm25,
  scoreCandidateLink,
  type CompressedCrawlContext,
} from './relevanceRanker';
import {
  extractCleanPageContent,
  type ExtractedHtmlTable,
  type ExtractedPageMetadata,
} from './contentExtractor';
import {
  StaticHtmlFetchAdapter,
  streamSpiderCrawlFromBackend,
  type SpiderFetchAdapter,
} from './fetchAdapters';

export type CrawlPageStatus = 'crawled' | 'skipped' | 'failed';

export interface CrawledPageRecord {
  url: string;
  canonicalUrl: string;
  parentUrl?: string;
  depth: number;
  status: CrawlPageStatus;
  httpStatus?: number;
  title: string;
  description: string;
  publishedDate: string | null;
  language: string | null;
  wordCount: number;
  markdown: string;
  safeLlmBlock: string;
  tables: ExtractedHtmlTable[];
  metadata?: ExtractedPageMetadata;
  selectorMatches?: Record<string, string[]>;
  promptInjectionTrapsRemoved: number;
  renderedViaJs: boolean;
  relevanceScore: number;
  linksDiscovered: number;
  elapsedMs: number;
  skipOrErrorReason?: string;
  crawledAt: string;
}

export type SpiderSessionStatus =
  | 'idle'
  | 'running'
  | 'paused'
  | 'stopped'
  | 'completed'
  | 'error'
  | 'blocked';

export interface SpiderCrawlProgress {
  jobId: string;
  seedUrl: string;
  strategy: CrawlStrategy;
  status: SpiderSessionStatus;
  discoveredCount: number;
  crawledCount: number;
  skippedCount: number;
  failedCount: number;
  currentDepth: number;
  maxDepth: number;
  maxPages: number;
  activeUrl?: string;
  tokensSavedByCompression: number;
  startedAt: number;
  elapsedMs: number;
  pages: CrawledPageRecord[];
  compressedContext?: CompressedCrawlContext;
  limitViolation?: StructuredLimitPayload;
  errorMessage?: string;
  extractionInstruction?: string;
}

export interface SpiderCrawlOptions {
  seedUrl: string;
  strategy?: CrawlStrategy;
  maxDepth?: number;
  maxPages?: number;
  sameDomain?: boolean;
  includePatterns?: string[];
  excludePatterns?: string[];
  goalQuery?: string;
  extractionInstruction?: string;
  concurrency?: number;
  obeyRobotsTxt?: boolean;
  jsRendering?: boolean;
  tokenBudget?: number;
  cssSelectors?: string[];
  urlPolicy?: UrlPolicyOptions;
  actor?: TierActorContext;
  /** When true, streams via `/api/scraper/crawl` backend proxy to bypass CORS. */
  useBackendProxy?: boolean;
  authBearerToken?: string;
  proxyEndpoint?: string;
  onProgress?: (progress: SpiderCrawlProgress) => void;
  onHeartbeat?: (hb: SseHeartbeatPayload) => void;
}

export interface SpiderCrawlController {
  readonly jobId: string;
  pause(): void;
  resume(): void;
  stop(): void;
  isPaused(): boolean;
  isStopped(): boolean;
  readonly promise: Promise<SpiderCrawlProgress>;
}

/**
 * Deterministic parser for `/crawl <url> --depth=2 --max=15 --strategy=relevance`.
 * Zero LLM tokens.
 */
export function parseCrawlCommandArgs(
  rawPrompt: string
): Partial<SpiderCrawlOptions> | null {
  const parsed = parseSlashCommand(rawPrompt);
  if (!parsed || parsed.command !== 'crawl') return null;

  const seedUrl = parsed.positional[0] || String(parsed.flags.url ?? '');
  if (!seedUrl) return null;

  const strategyRaw = String(parsed.flags.strategy ?? '').toLowerCase();
  const strategy: CrawlStrategy =
    strategyRaw === 'single' ||
    strategyRaw === 'bfs' ||
    strategyRaw === 'dfs' ||
    strategyRaw === 'relevance'
      ? strategyRaw
      : 'single';

  const depthNum = Number(parsed.flags.depth ?? parsed.flags.d);
  const maxNum = Number(parsed.flags.max ?? parsed.flags.pages ?? parsed.flags.m);
  const sameDomainFlag = parsed.flags['same-domain'] ?? parsed.flags.sameDomain;
  const jsFlag = parsed.flags.js ?? parsed.flags.jsRendering;
  const goalFromRest = parsed.positional.slice(1).join(' ').trim();
  const goalQuery =
    (typeof parsed.flags.goal === 'string' && parsed.flags.goal) ||
    (typeof parsed.flags.query === 'string' && parsed.flags.query) ||
    goalFromRest ||
    undefined;

  return {
    seedUrl,
    strategy,
    maxDepth: Number.isFinite(depthNum)
      ? Math.max(0, Math.min(4, Math.round(depthNum)))
      : strategy === 'single'
        ? 0
        : 1,
    maxPages: Number.isFinite(maxNum)
      ? Math.max(1, Math.min(100, Math.round(maxNum)))
      : strategy === 'single'
        ? 1
        : 5,
    sameDomain:
      sameDomainFlag === undefined
        ? true
        : String(sameDomainFlag).toLowerCase() !== 'false',
    jsRendering: jsFlag === true || String(jsFlag).toLowerCase() === 'true',
    goalQuery,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// RAG Knowledge Base Staging Adapter (ready for Phase 3 RAG)
// ─────────────────────────────────────────────────────────────────────────────

export interface RagKnowledgeDocument {
  id: string;
  sourceUrl: string;
  title: string;
  markdown: string;
  wordCount: number;
  addedAt: string;
  crawlJobId: string;
}

const RAG_KB_LS_KEY = 'parsa_ai_rag_kb_docs_v1';
const inMemoryRagDocs: RagKnowledgeDocument[] = [];

export function addCrawledPagesToRagKnowledgeBase(
  jobId: string,
  pages: readonly CrawledPageRecord[]
): { addedCount: number; totalCount: number } {
  const crawledOnly = pages.filter(
    (p) => p.status === 'crawled' && p.markdown.trim().length > 0
  );
  const existing = listRagKnowledgeBaseDocuments();
  const byUrl = new Map<string, RagKnowledgeDocument>();
  for (const doc of existing) {
    byUrl.set(doc.sourceUrl, doc);
  }

  let addedCount = 0;
  for (const page of crawledOnly) {
    if (!byUrl.has(page.canonicalUrl)) addedCount += 1;
    byUrl.set(page.canonicalUrl, {
      id: `rag_${jobId}_${byUrl.size}`,
      sourceUrl: page.canonicalUrl,
      title: page.title || page.canonicalUrl,
      markdown: page.markdown,
      wordCount: page.wordCount,
      addedAt: new Date().toISOString(),
      crawlJobId: jobId,
    });
  }

  const next = Array.from(byUrl.values()).slice(-200);
  inMemoryRagDocs.length = 0;
  inMemoryRagDocs.push(...next);

  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      globalThis.localStorage.setItem(RAG_KB_LS_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota errors
  }

  return { addedCount, totalCount: next.length };
}

export function listRagKnowledgeBaseDocuments(): RagKnowledgeDocument[] {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      const raw = globalThis.localStorage.getItem(RAG_KB_LS_KEY);
      if (raw) return JSON.parse(raw) as RagKnowledgeDocument[];
    }
  } catch {
    // Fallback to memory
  }
  return [...inMemoryRagDocs];
}

// ─────────────────────────────────────────────────────────────────────────────
// Spider Crawl Engine
// ─────────────────────────────────────────────────────────────────────────────

export class SpiderCrawlEngine {
  private readonly fetchAdapter: SpiderFetchAdapter;
  private readonly policyEngine: TierPolicyEngine;
  private readonly stateStore: PipelineStateStore;
  private readonly telemetry: TokenTelemetryStore;
  private readonly fetchImpl?: typeof fetch;

  constructor(deps?: {
    fetchAdapter?: SpiderFetchAdapter;
    policyEngine?: TierPolicyEngine;
    stateStore?: PipelineStateStore;
    telemetry?: TokenTelemetryStore;
    fetchImpl?: typeof fetch;
  }) {
    this.fetchAdapter = deps?.fetchAdapter ?? new StaticHtmlFetchAdapter();
    this.policyEngine = deps?.policyEngine ?? tierPolicyEngine;
    this.stateStore = deps?.stateStore ?? pipelineStateStore;
    this.telemetry = deps?.telemetry ?? tokenTelemetry;
    this.fetchImpl = deps?.fetchImpl;
  }

  start(options: SpiderCrawlOptions): SpiderCrawlController {
    const jobId = `spider_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const abortController = new AbortController();
    let paused = false;
    let stopped = false;
    let pauseResolvers: Array<() => void> = [];

    const waitIfPaused = async () => {
      while (paused && !stopped) {
        await new Promise<void>((resolve) => {
          pauseResolvers.push(resolve);
        });
      }
    };

    let onStateChange: (() => void) | null = null;
    const pausedSseQueue: Array<() => void> = [];

    const flushPausedSseQueue = () => {
      while (pausedSseQueue.length > 0 && !paused && !stopped) {
        const fn = pausedSseQueue.shift();
        if (fn) fn();
      }
    };

    const wakePaused = () => {
      const resolvers = pauseResolvers;
      pauseResolvers = [];
      for (const r of resolvers) r();
      flushPausedSseQueue();
    };

    const runPromise = this.executeCrawl(
      jobId,
      options,
      abortController,
      waitIfPaused,
      () => paused,
      () => stopped,
      (cb) => {
        onStateChange = cb;
      },
      (fn) => {
        if (paused && !stopped) {
          pausedSseQueue.push(fn);
        } else {
          fn();
        }
      }
    );

    return {
      jobId,
      pause() {
        if (stopped) return;
        paused = true;
        onStateChange?.();
      },
      resume() {
        if (stopped) return;
        paused = false;
        wakePaused();
        onStateChange?.();
      },
      stop() {
        stopped = true;
        paused = false;
        pausedSseQueue.length = 0;
        wakePaused();
        abortController.abort();
        onStateChange?.();
      },
      isPaused: () => paused,
      isStopped: () => stopped,
      promise: runPromise,
    };
  }

  private async executeCrawl(
    jobId: string,
    options: SpiderCrawlOptions,
    abortController: AbortController,
    waitIfPaused: () => Promise<void>,
    isPaused: () => boolean,
    isStopped: () => boolean,
    registerStateChange: (cb: () => void) => void,
    scheduleSseEvent: (fn: () => void) => void
  ): Promise<SpiderCrawlProgress> {
    const startedAt = Date.now();
    const strategy: CrawlStrategy = options.strategy ?? 'relevance';
    const actor: TierActorContext = options.actor ?? {
      subjectId: 'guest:anonymous',
      tier: 'guest',
    };
    const requestedDepth =
      strategy === 'single' ? 0 : Math.max(0, Math.min(4, options.maxDepth ?? 2));
    const requestedPages =
      strategy === 'single' ? 1 : Math.max(1, Math.min(100, options.maxPages ?? 15));

    const canonicalSeed = canonicalizeUrl(options.seedUrl);
    if (!canonicalSeed) {
      const invalidProgress: SpiderCrawlProgress = {
        jobId,
        seedUrl: options.seedUrl,
        strategy,
        status: 'error',
        discoveredCount: 0,
        crawledCount: 0,
        skippedCount: 0,
        failedCount: 0,
        currentDepth: 0,
        maxDepth: requestedDepth,
        maxPages: requestedPages,
        tokensSavedByCompression: 0,
        startedAt,
        elapsedMs: 0,
        pages: [],
        errorMessage: 'Please enter a valid http:// or https:// URL.',
      };
      options.onProgress?.(invalidProgress);
      return invalidProgress;
    }

    // Tier Policy Enforcement
    const allowance = this.policyEngine.checkCrawlAllowance(actor, {
      depth: requestedDepth,
      maxPages: requestedPages,
      jsRendering: options.jsRendering,
    });

    if (!allowance.allowed) {
      const blockedProgress: SpiderCrawlProgress = {
        jobId,
        seedUrl: canonicalSeed,
        strategy,
        status: 'blocked',
        discoveredCount: 0,
        crawledCount: 0,
        skippedCount: 0,
        failedCount: 0,
        currentDepth: 0,
        maxDepth: requestedDepth,
        maxPages: requestedPages,
        tokensSavedByCompression: 0,
        startedAt,
        elapsedMs: Date.now() - startedAt,
        pages: [],
        limitViolation: allowance,
        errorMessage: allowance.reason,
      };
      options.onProgress?.(blockedProgress);
      return blockedProgress;
    }

    const tierPolicy = this.policyEngine.getPolicy(actor.tier);
    const tokenBudget = Math.min(
      options.tokenBudget ?? 6_000,
      tierPolicy.crawler.maxContextTokensFromCrawl
    );

    const progress: SpiderCrawlProgress = {
      jobId,
      seedUrl: canonicalSeed,
      strategy,
      status: 'running',
      discoveredCount: 1,
      crawledCount: 0,
      skippedCount: 0,
      failedCount: 0,
      currentDepth: 0,
      maxDepth: requestedDepth,
      maxPages: requestedPages,
      activeUrl: canonicalSeed,
      tokensSavedByCompression: 0,
      startedAt,
      elapsedMs: 0,
      pages: [],
      ...(options.extractionInstruction?.trim()
        ? { extractionInstruction: options.extractionInstruction.trim() }
        : {}),
    };

    const emit = () => {
      progress.elapsedMs = Date.now() - startedAt;
      if (isStopped() && progress.status === 'running') {
        progress.status = 'stopped';
      } else if (isPaused() && progress.status === 'running') {
        progress.status = 'paused';
      } else if (!isPaused() && !isStopped() && progress.status === 'paused') {
        progress.status = 'running';
      }
      options.onProgress?.({
        ...progress,
        pages: [...progress.pages],
      });
    };

    registerStateChange(emit);

    await this.stateStore.startPipeline({
      jobId,
      mode: `spider:${strategy}`,
      prompt: canonicalSeed,
      metadata: {
        maxDepth: requestedDepth,
        maxPages: requestedPages,
        sameDomain: options.sameDomain ?? true,
        goalQuery: options.goalQuery,
      },
    });
    emit();

    // ── Path A: Stream via Backend SSE Proxy (`/api/scraper/crawl`) ──────────
    if (options.useBackendProxy) {
      try {
        await streamSpiderCrawlFromBackend({
          seedUrl: canonicalSeed,
          strategy,
          maxDepth: requestedDepth,
          maxPages: requestedPages,
          sameDomain: options.sameDomain ?? true,
          includePatterns: options.includePatterns,
          excludePatterns: options.excludePatterns,
          goalQuery: options.goalQuery,
          obeyRobotsTxt: options.obeyRobotsTxt ?? true,
          jsRendering: options.jsRendering ?? false,
          concurrency: Math.max(2, Math.min(5, options.concurrency ?? 3)),
          tokenBudget,
          cssSelectors: options.cssSelectors,
          authBearerToken: options.authBearerToken,
          endpoint: options.proxyEndpoint,
          signal: abortController.signal,
          fetchImpl: this.fetchImpl,
          onHeartbeat: options.onHeartbeat,
          onEvent: (evt) => {
            scheduleSseEvent(() => {
              if (evt.type === 'page') {
                const p = evt.payload as unknown as CrawledPageRecord;
                progress.pages.push(p);
                progress.crawledCount += 1;
                progress.currentDepth = Math.max(progress.currentDepth, p.depth);
                progress.activeUrl = p.url;
                if (typeof evt.payload.discoveredCount === 'number') {
                  progress.discoveredCount = evt.payload.discoveredCount;
                }
                void this.stateStore.saveStageComplete(jobId, `page_${progress.crawledCount}`, {
                  url: p.url,
                  title: p.title,
                  wordCount: p.wordCount,
                });
                emit();
              } else if (evt.type === 'skip') {
                const p = evt.payload as unknown as CrawledPageRecord;
                progress.pages.push(p);
                if (p.status === 'failed') progress.failedCount += 1;
                else progress.skippedCount += 1;
                if (typeof evt.payload.discoveredCount === 'number') {
                  progress.discoveredCount = evt.payload.discoveredCount;
                }
                emit();
              } else if (evt.type === 'progress') {
                if (typeof evt.payload.discoveredCount === 'number') {
                  progress.discoveredCount = evt.payload.discoveredCount;
                }
                if (typeof evt.payload.activeUrl === 'string') {
                  progress.activeUrl = evt.payload.activeUrl;
                }
                emit();
              } else if (evt.type === 'error') {
                progress.status = 'error';
                progress.errorMessage = String(evt.payload.error ?? 'Crawl failed.');
                emit();
              }
            });
          },
        });
      } catch (err) {
        if (!isManualAbortError(err) && !isStopped()) {
          progress.status = 'error';
          progress.errorMessage =
            err instanceof Error ? err.message : String(err);
        }
      }

      if (isPaused() && !isStopped()) {
        await waitIfPaused();
      }

      return this.finalizeCrawl(
        jobId,
        progress,
        actor,
        options.goalQuery,
        tokenBudget,
        isStopped(),
        emit
      );
    }

    // ── Path B: Direct Adapter Worker Pool (Node / Tests / Custom Adapter) ──
    const frontier = new SpiderFrontierQueue(strategy, {
      seedUrl: canonicalSeed,
      sameDomain: options.sameDomain ?? true,
      maxDepth: requestedDepth,
      includePatterns: options.includePatterns,
      excludePatterns: options.excludePatterns,
      urlPolicy: options.urlPolicy,
    });

    frontier.enqueue({
      url: canonicalSeed,
      depth: 0,
      priorityScore: 100,
    });

    let sitemapSeeded = false;
    const concurrency =
      strategy === 'single'
        ? 1
        : Math.max(2, Math.min(5, options.concurrency ?? 3));

    const processNextItem = async () => {
      while (!isStopped()) {
        await waitIfPaused();
        if (isStopped()) break;
        if (progress.status === 'paused') {
          progress.status = 'running';
          emit();
        }
        if (progress.crawledCount >= requestedPages) break;

        const next = frontier.dequeue();
        if (!next) break;

        progress.activeUrl = next.canonicalUrl;
        progress.currentDepth = Math.max(progress.currentDepth, next.depth);
        emit();

        try {
          const fetched = await this.fetchAdapter.fetchPage({
            url: next.canonicalUrl,
            signal: abortController.signal,
            obeyRobotsTxt: options.obeyRobotsTxt ?? true,
            allowJsRendering: options.jsRendering ?? false,
            urlPolicy: options.urlPolicy,
          });

          if (fetched.status >= 400) {
            progress.failedCount += 1;
            progress.pages.push({
              url: next.url,
              canonicalUrl: next.canonicalUrl,
              parentUrl: next.parentUrl,
              depth: next.depth,
              status: 'failed',
              httpStatus: fetched.status,
              title: next.canonicalUrl,
              description: '',
              publishedDate: null,
              language: null,
              wordCount: 0,
              markdown: '',
              safeLlmBlock: '',
              tables: [],
              promptInjectionTrapsRemoved: 0,
              renderedViaJs: fetched.renderedViaJs,
              relevanceScore: next.priorityScore,
              linksDiscovered: 0,
              elapsedMs: fetched.elapsedMs,
              skipOrErrorReason: `HTTP ${fetched.status}`,
              crawledAt: new Date().toISOString(),
            });
            emit();
            continue;
          }

          const extracted = extractCleanPageContent(
            fetched.html,
            fetched.finalUrl,
            { cssSelectors: options.cssSelectors }
          );

          // Content-hash deduplication
          const dupCheck = frontier.registerContentHash(extracted.plainText);
          if (dupCheck.isDuplicate) {
            progress.skippedCount += 1;
            progress.pages.push({
              url: next.url,
              canonicalUrl: next.canonicalUrl,
              parentUrl: next.parentUrl,
              depth: next.depth,
              status: 'skipped',
              httpStatus: fetched.status,
              title: extracted.metadata.title || next.canonicalUrl,
              description: extracted.metadata.description,
              publishedDate: extracted.metadata.publishedDate,
              language: extracted.metadata.language,
              wordCount: extracted.wordCount,
              markdown: '',
              safeLlmBlock: '',
              tables: [],
              promptInjectionTrapsRemoved: extracted.promptInjectionTrapsRemoved,
              renderedViaJs: fetched.renderedViaJs,
              relevanceScore: next.priorityScore,
              linksDiscovered: 0,
              elapsedMs: fetched.elapsedMs,
              skipOrErrorReason: 'duplicate_content_hash',
              crawledAt: new Date().toISOString(),
            });
            emit();
            continue;
          }

          // Discover & score outbound links when depth allows
          let acceptedLinks = 0;
          if (strategy !== 'single' && next.depth < requestedDepth) {
            const links = extractLinksFromHtml(fetched.html, fetched.finalUrl);
            for (const link of links) {
              const scored = scoreCandidateLink({
                url: link.url,
                anchorText: link.anchorText,
                goalQuery: options.goalQuery,
                depth: next.depth + 1,
                isPagination: link.isPagination,
              });
              if (scored.skip) continue;
              const enq = frontier.enqueue({
                url: link.url,
                depth: next.depth + 1,
                parentUrl: fetched.finalUrl,
                anchorText: link.anchorText,
                isPagination: link.isPagination,
                priorityScore: scored.score,
              });
              if (enq.accepted) acceptedLinks += 1;
            }

            // Optionally seed from sitemap.xml once on depth 0
            if (
              !sitemapSeeded &&
              next.depth === 0 &&
              this.fetchAdapter.fetchSitemap
            ) {
              sitemapSeeded = true;
              const origin = new URL(fetched.finalUrl).origin;
              const sitemapUrls =
                fetched.robotsSitemaps && fetched.robotsSitemaps.length > 0
                  ? fetched.robotsSitemaps.slice(0, 1)
                  : [`${origin}/sitemap.xml`];
              for (const smUrl of sitemapUrls) {
                const xml = await this.fetchAdapter.fetchSitemap(
                  smUrl,
                  abortController.signal
                );
                if (!xml) continue;
                const parsedSm = parseSitemapXml(xml, smUrl);
                for (const smPage of parsedSm.urls.slice(0, requestedPages * 2)) {
                  const scored = scoreCandidateLink({
                    url: smPage,
                    goalQuery: options.goalQuery,
                    depth: 1,
                  });
                  if (scored.skip) continue;
                  frontier.enqueue({
                    url: smPage,
                    depth: 1,
                    parentUrl: smUrl,
                    priorityScore: scored.score,
                  });
                }
              }
            }
          }

          const pageRecord: CrawledPageRecord = {
            url: next.url,
            canonicalUrl: next.canonicalUrl,
            parentUrl: next.parentUrl,
            depth: next.depth,
            status: 'crawled',
            httpStatus: fetched.status,
            title: extracted.metadata.title || next.canonicalUrl,
            description: extracted.metadata.description,
            publishedDate: extracted.metadata.publishedDate,
            language: extracted.metadata.language,
            wordCount: extracted.wordCount,
            markdown: extracted.markdown,
            safeLlmBlock: extracted.safeLlmBlock,
            tables: extracted.tables,
            metadata: extracted.metadata,
            selectorMatches:
              Object.keys(extracted.selectorMatches).length > 0
                ? extracted.selectorMatches
                : undefined,
            promptInjectionTrapsRemoved: extracted.promptInjectionTrapsRemoved,
            renderedViaJs: fetched.renderedViaJs,
            relevanceScore: next.priorityScore,
            linksDiscovered: acceptedLinks,
            elapsedMs: fetched.elapsedMs,
            crawledAt: new Date().toISOString(),
          };

          progress.pages.push(pageRecord);
          progress.crawledCount += 1;
          progress.discoveredCount = frontier.discoveredCount;

          await this.stateStore.saveStageComplete(
            jobId,
            `page_${progress.crawledCount}`,
            {
              url: pageRecord.canonicalUrl,
              title: pageRecord.title,
              wordCount: pageRecord.wordCount,
            }
          );
          emit();
        } catch (err) {
          if (isManualAbortError(err) || isStopped()) break;
          progress.failedCount += 1;
          progress.pages.push({
            url: next.url,
            canonicalUrl: next.canonicalUrl,
            parentUrl: next.parentUrl,
            depth: next.depth,
            status: 'failed',
            title: next.canonicalUrl,
            description: '',
            publishedDate: null,
            language: null,
            wordCount: 0,
            markdown: '',
            safeLlmBlock: '',
            tables: [],
            promptInjectionTrapsRemoved: 0,
            renderedViaJs: false,
            relevanceScore: next.priorityScore,
            linksDiscovered: 0,
            elapsedMs: 0,
            skipOrErrorReason:
              err instanceof Error ? err.message : String(err),
            crawledAt: new Date().toISOString(),
          });
          emit();
        }
      }
    };

    // Run worker concurrency pool patiently (no timeouts!)
    // Seed depth-0 first so frontier populates before spinning up extra workers
    const workers: Promise<void>[] = [];
    for (let i = 0; i < concurrency; i += 1) {
      if (i > 0) {
        // Brief stagger so depth-0 discovers initial children
        await new Promise((r) => setTimeout(r, 15));
      }
      workers.push(processNextItem());
    }
    await Promise.allSettled(workers);

    return this.finalizeCrawl(
      jobId,
      progress,
      actor,
      options.goalQuery,
      tokenBudget,
      isStopped(),
      emit
    );
  }

  private async finalizeCrawl(
    jobId: string,
    progress: SpiderCrawlProgress,
    actor: TierActorContext,
    goalQuery: string | undefined,
    tokenBudget: number,
    wasStopped: boolean,
    emit: () => void
  ): Promise<SpiderCrawlProgress> {
    const crawledPages = progress.pages.filter((p) => p.status === 'crawled');
    const compressed = compressCrawledPagesWithBm25({
      pages: crawledPages.map((p) => ({
        url: p.canonicalUrl,
        title: p.title,
        markdown: p.markdown,
      })),
      goalQuery,
      tokenBudget,
      telemetryStore: this.telemetry,
      recordTelemetry: true,
    });

    progress.compressedContext = compressed;
    progress.tokensSavedByCompression = compressed.tokensSavedByCrawlCompression;

    if (progress.status !== 'error' && progress.status !== 'blocked') {
      progress.status = wasStopped ? 'stopped' : 'completed';
    }
    progress.activeUrl = undefined;
    progress.elapsedMs = Date.now() - progress.startedAt;

    if (crawledPages.length > 0) {
      this.policyEngine.recordUsage(actor.subjectId, { crawls: 1 });
    }

    await this.stateStore.setStatus(
      jobId,
      wasStopped ? 'cancelled' : progress.status === 'error' ? 'failed' : 'completed',
      {
        crawledCount: progress.crawledCount,
        discoveredCount: progress.discoveredCount,
        tokensSavedByCompression: progress.tokensSavedByCompression,
      }
    );

    emit();
    return progress;
  }
}

export const spiderCrawlEngine = new SpiderCrawlEngine();
