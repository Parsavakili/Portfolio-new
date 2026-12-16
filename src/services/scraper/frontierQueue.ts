/**
 * Zero-Token Spider Crawler — Frontier Queue & Link Discovery
 *
 * Handles canonical URL normalization, duplicate/fragment elimination,
 * content-hash deduplication, same-domain filtering, include/exclude regex
 * matching, `<a href>` & `rel="next"` extraction, and `sitemap.xml` parsing.
 */

import { fnv1aHex, validateOutboundUrl, type UrlPolicyOptions } from '../deterministic/deterministicPipeline';

export type CrawlStrategy = 'single' | 'bfs' | 'dfs' | 'relevance';

export interface FrontierItem {
  url: string;
  canonicalUrl: string;
  depth: number;
  parentUrl?: string;
  anchorText?: string;
  isPagination?: boolean;
  priorityScore: number;
  discoveredAt: number;
}

export interface DiscoveredLink {
  url: string;
  anchorText: string;
  isPagination: boolean;
}

export interface FrontierFilterConfig {
  seedUrl: string;
  sameDomain: boolean;
  maxDepth: number;
  includePatterns?: string[];
  excludePatterns?: string[];
  urlPolicy?: UrlPolicyOptions;
}

const TRACKING_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'ref',
  'ref_src',
]);

const SKIPPED_BINARY_EXTENSIONS =
  /\.(?:png|jpe?g|gif|webp|avif|svg|ico|bmp|tiff|mp3|wav|ogg|flac|mp4|webm|mov|avi|mkv|zip|tar|gz|bz2|rar|7z|dmg|exe|bin|woff2?|ttf|eot|otf|pdf|docx?|xlsx?|pptx?)$/i;

/**
 * Normalizes a URL to a canonical deduplication form:
 * - Lowercases scheme & host
 * - Removes default ports (`:80` / `:443`)
 * - Strips `#fragment`
 * - Removes common tracking query params (`utm_*`, `fbclid`, `gclid`, etc.)
 * - Sorts remaining query params deterministically
 * - Collapses redundant trailing slash (except root `/`)
 */
export function canonicalizeUrl(rawUrl: string, baseUrl?: string): string | null {
  try {
    const parsed = baseUrl ? new URL(rawUrl.trim(), baseUrl) : new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }

    parsed.hash = '';
    parsed.hostname = parsed.hostname.toLowerCase();
    if (
      (parsed.protocol === 'http:' && parsed.port === '80') ||
      (parsed.protocol === 'https:' && parsed.port === '443')
    ) {
      parsed.port = '';
    }

    const filteredParams: Array<[string, string]> = [];
    parsed.searchParams.forEach((value, key) => {
      const lowerKey = key.toLowerCase();
      if (!TRACKING_QUERY_PARAMS.has(lowerKey) && !lowerKey.startsWith('utm_')) {
        filteredParams.push([key, value]);
      }
    });
    filteredParams.sort(([aKey, aVal], [bKey, bVal]) =>
      aKey === bKey ? aVal.localeCompare(bVal) : aKey.localeCompare(bKey)
    );
    parsed.search = '';
    for (const [k, v] of filteredParams) {
      parsed.searchParams.append(k, v);
    }

    if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
      parsed.pathname = parsed.pathname.replace(/\/+$/, '');
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isSameDomainUrl(candidateUrl: string, seedUrl: string): boolean {
  try {
    const a = new URL(candidateUrl).hostname.toLowerCase().replace(/^www\./, '');
    const b = new URL(seedUrl).hostname.toLowerCase().replace(/^www\./, '');
    return a === b || a.endsWith(`.${b}`);
  } catch {
    return false;
  }
}

export function computeContentHash(normalizedText: string): string {
  const canonical = normalizedText
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  // Combine length + dual FNV-1a hashes to virtually eliminate collisions at zero cost
  const h1 = fnv1aHex(canonical);
  const h2 = fnv1aHex(canonical.split('').reverse().join(''));
  return `${canonical.length.toString(16)}_${h1}_${h2}`;
}

function stripTagsQuick(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts `<a href>` links and pagination `<link rel="next">` / `<a rel="next">`
 * links from raw HTML deterministically without any DOM parser dependency.
 */
export function extractLinksFromHtml(
  html: string,
  pageUrl: string
): DiscoveredLink[] {
  const discovered: DiscoveredLink[] = [];
  const seenLocal = new Set<string>();

  const pushCandidate = (
    rawHref: string,
    anchorText: string,
    isPagination: boolean
  ) => {
    const trimmed = rawHref.trim();
    if (
      !trimmed ||
      trimmed.startsWith('#') ||
      /^(?:javascript|mailto|tel|data|blob):/i.test(trimmed)
    ) {
      return;
    }
    const canonical = canonicalizeUrl(trimmed, pageUrl);
    if (!canonical || seenLocal.has(canonical)) return;
    try {
      const u = new URL(canonical);
      if (SKIPPED_BINARY_EXTENSIONS.test(u.pathname)) return;
    } catch {
      return;
    }
    seenLocal.add(canonical);
    discovered.push({
      url: canonical,
      anchorText: anchorText.slice(0, 180),
      isPagination,
    });
  };

  // 1. <link rel="next" href="...">
  const linkNextRegex = /<link\b([^>]*?)>/gi;
  let linkMatch: RegExpExecArray | null;
  while ((linkMatch = linkNextRegex.exec(html)) !== null) {
    const attrs = linkMatch[1];
    if (!/\brel\s*=\s*["']?[^"'>]*\bnext\b/i.test(attrs)) continue;
    const hrefMatch = attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const href = hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? '';
    if (href) pushCandidate(href, 'next page', true);
  }

  // 2. <a ... href="...">anchor text</a>
  const anchorRegex = /<a\b([^>]*?)>([\s\S]*?)<\/a>/gi;
  let aMatch: RegExpExecArray | null;
  while ((aMatch = anchorRegex.exec(html)) !== null) {
    const attrs = aMatch[1];
    const inner = stripTagsQuick(aMatch[2]);
    const hrefMatch = attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const href = hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? '';
    if (!href) continue;
    const isNext =
      /\brel\s*=\s*["']?[^"'>]*\bnext\b/i.test(attrs) ||
      /^(?:next|next\s+page|›|»|بعدی|صفحه\s+بعد)$/i.test(inner);
    pushCandidate(href, inner, isNext);
  }

  return discovered;
}

/**
 * Parses `sitemap.xml` (both `<urlset>` and `<sitemapindex>`) deterministically.
 */
export function parseSitemapXml(
  xml: string,
  baseUrl: string
): { urls: string[]; nestedSitemaps: string[] } {
  const urls: string[] = [];
  const nestedSitemaps: string[] = [];
  const isIndex = /<sitemapindex\b/i.test(xml);

  const locRegex = /<loc>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/loc>/gi;
  let m: RegExpExecArray | null;
  while ((m = locRegex.exec(xml)) !== null) {
    const raw = m[1].trim();
    const canonical = canonicalizeUrl(raw, baseUrl);
    if (!canonical) continue;
    if (isIndex || /\.xml(?:\.gz)?$/i.test(new URL(canonical).pathname)) {
      nestedSitemaps.push(canonical);
    } else {
      urls.push(canonical);
    }
  }

  return {
    urls: Array.from(new Set(urls)),
    nestedSitemaps: Array.from(new Set(nestedSitemaps)),
  };
}

function compileSafeRegexList(patterns?: string[]): RegExp[] {
  if (!patterns || patterns.length === 0) return [];
  const compiled: RegExp[] = [];
  for (const raw of patterns) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 200) continue;
    try {
      compiled.push(new RegExp(trimmed, 'i'));
    } catch {
      // Ignore malformed user regex cleanly
    }
  }
  return compiled;
}

export class SpiderFrontierQueue {
  private readonly strategy: CrawlStrategy;
  private readonly config: FrontierFilterConfig;
  private readonly includeRegexes: RegExp[];
  private readonly excludeRegexes: RegExp[];
  private readonly queue: FrontierItem[] = [];
  private readonly visitedUrls = new Set<string>();
  private readonly contentHashes = new Set<string>();

  constructor(strategy: CrawlStrategy, config: FrontierFilterConfig) {
    this.strategy = strategy;
    this.config = config;
    this.includeRegexes = compileSafeRegexList(config.includePatterns);
    this.excludeRegexes = compileSafeRegexList(config.excludePatterns);
  }

  hasVisited(url: string): boolean {
    const canonical = canonicalizeUrl(url);
    return canonical ? this.visitedUrls.has(canonical) : true;
  }

  registerContentHash(text: string): { isDuplicate: boolean; hash: string } {
    const hash = computeContentHash(text);
    if (this.contentHashes.has(hash)) {
      return { isDuplicate: true, hash };
    }
    this.contentHashes.add(hash);
    return { isDuplicate: false, hash };
  }

  enqueue(candidate: {
    url: string;
    depth: number;
    parentUrl?: string;
    anchorText?: string;
    isPagination?: boolean;
    priorityScore?: number;
  }): { accepted: boolean; reason?: string; canonicalUrl?: string } {
    if (candidate.depth > this.config.maxDepth) {
      return { accepted: false, reason: 'max_depth_exceeded' };
    }

    const canonical = canonicalizeUrl(candidate.url, candidate.parentUrl);
    if (!canonical) {
      return { accepted: false, reason: 'invalid_url' };
    }

    if (this.visitedUrls.has(canonical)) {
      return { accepted: false, reason: 'duplicate_url' };
    }

    const ssrfCheck = validateOutboundUrl(canonical, this.config.urlPolicy);
    if (!ssrfCheck.allowed) {
      return { accepted: false, reason: ssrfCheck.reason ?? 'ssrf_blocked' };
    }

    if (
      this.config.sameDomain &&
      !isSameDomainUrl(canonical, this.config.seedUrl)
    ) {
      return { accepted: false, reason: 'external_domain' };
    }

    // Seed URL (depth 0) bypasses include/exclude path filters so crawling can always start
    if (candidate.depth > 0) {
      if (this.excludeRegexes.some((rx) => rx.test(canonical))) {
        return { accepted: false, reason: 'excluded_by_regex' };
      }
      if (
        this.includeRegexes.length > 0 &&
        !this.includeRegexes.some((rx) => rx.test(canonical))
      ) {
        return { accepted: false, reason: 'not_matching_include_regex' };
      }
    }

    this.visitedUrls.add(canonical);
    const item: FrontierItem = {
      url: candidate.url,
      canonicalUrl: canonical,
      depth: candidate.depth,
      parentUrl: candidate.parentUrl,
      anchorText: candidate.anchorText,
      isPagination: candidate.isPagination,
      priorityScore: candidate.priorityScore ?? 0,
      discoveredAt: Date.now(),
    };

    if (this.strategy === 'relevance') {
      // Maintain descending priority order (best-first)
      let insertAt = this.queue.length;
      for (let i = 0; i < this.queue.length; i += 1) {
        if (item.priorityScore > this.queue[i].priorityScore) {
          insertAt = i;
          break;
        }
      }
      this.queue.splice(insertAt, 0, item);
    } else {
      this.queue.push(item);
    }

    return { accepted: true, canonicalUrl: canonical };
  }

  dequeue(): FrontierItem | null {
    if (this.queue.length === 0) return null;
    if (this.strategy === 'dfs') {
      return this.queue.pop() ?? null;
    }
    // Both 'bfs', 'single', and 'relevance' (sorted descending) dequeue from front
    return this.queue.shift() ?? null;
  }

  get pendingCount(): number {
    return this.queue.length;
  }

  get discoveredCount(): number {
    return this.visitedUrls.size;
  }

  snapshot(): {
    pending: FrontierItem[];
    visited: string[];
    contentHashes: string[];
  } {
    return {
      pending: this.queue.map((i) => ({ ...i })),
      visited: Array.from(this.visitedUrls),
      contentHashes: Array.from(this.contentHashes),
    };
  }

  restore(snap: {
    pending: FrontierItem[];
    visited: string[];
    contentHashes: string[];
  }): void {
    this.queue.length = 0;
    this.queue.push(...snap.pending.map((i) => ({ ...i })));
    this.visitedUrls.clear();
    for (const u of snap.visited) this.visitedUrls.add(u);
    this.contentHashes.clear();
    for (const h of snap.contentHashes) this.contentHashes.add(h);
  }
}
