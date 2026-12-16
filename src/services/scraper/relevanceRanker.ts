/**
 * Zero-Token Deterministic Relevance Ranker & Heading-Aware Context Compressor
 *
 * - 100% deterministic BM25 / TF-IDF & URL-slug/anchor-text scorer (0 LLM tokens)
 * - Automatically skips low-value routes (/login, /privacy, /terms, /cart, tag archives)
 * - Heading-aware Markdown chunker + BM25 top-K selection capped by a strict
 *   token budget, reporting exact `tokensSavedByCrawlCompression` to telemetry.
 */

import { estimateTokenCount } from '../deterministic/deterministicPipeline';
import { tokenTelemetry, type TokenTelemetryStore } from '../deterministic/tokenTelemetry';

const LOW_VALUE_ROUTE_PATTERNS: readonly RegExp[] = [
  /\/(?:login|log-in|signin|sign-in|signup|sign-up|register|logout|signout|auth|oauth|forgot-password|reset-password)(?:\/|$|\?)/i,
  /\/(?:privacy|privacy-policy|terms|terms-of-service|tos|cookie-policy|cookies|legal|gdpr|disclaimer|dmca)(?:\/|$|\?)/i,
  /\/(?:cart|checkout|basket|wishlist|my-account|account|billing|orders|subscribe|unsubscribe)(?:\/|$|\?)/i,
  /\/(?:tag|tags|category\/uncategorized|author|archives?|wp-admin|wp-login|wp-json|feed|rss|print|share)(?:\/|$|\?)/i,
  /[?&](?:replytocom|share|sort|filter_price|sessionid)=/i,
];

const STOP_WORDS = new Set([
  // English stop words
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'be', 'been', 'being',
  'it', 'its', 'this', 'that', 'these', 'those', 'they', 'them', 'their', 'we',
  'our', 'you', 'your', 'i', 'me', 'my', 'he', 'she', 'him', 'her', 'not', 'no',
  'do', 'does', 'did', 'have', 'has', 'had', 'will', 'would', 'can', 'could',
  'should', 'may', 'might', 'about', 'into', 'over', 'after', 'before', 'what',
  'which', 'who', 'how', 'when', 'where', 'why', 'all', 'any', 'both', 'each',
  // Persian stop words
  'و', 'در', 'به', 'از', 'که', 'این', 'است', 'را', 'با', 'های', 'برای', 'آن',
  'یک', 'خود', 'تا', 'کند', 'بر', 'هم', 'نیز', 'یا', 'ما', 'شما', 'من', 'او',
  'بود', 'شد', 'شود', 'می', 'های', 'ها', 'ترین', 'تر', 'چند', 'چه', 'چگونه',
]);

export function isLowValueRoute(url: string): boolean {
  try {
    const parsed = new URL(url);
    const pathAndQuery = `${parsed.pathname}${parsed.search}`;
    return LOW_VALUE_ROUTE_PATTERNS.some((rx) => rx.test(pathAndQuery));
  } catch {
    return true;
  }
}

export function tokenizeForBm25(text: string): string[] {
  if (!text) return [];
  const normalized = text
    .toLowerCase()
    .replace(/[\u064A\u0649]/g, '\u06CC') // Arabic Yeh -> Persian Yeh
    .replace(/\u0643/g, '\u06A9') // Arabic Kaf -> Persian Kaf
    .replace(/[\u200C\u200D]/g, ' ')
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, ' ')
    .trim();
  if (!normalized) return [];
  return normalized
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok));
}

export interface LinkRelevanceInput {
  url: string;
  anchorText?: string;
  goalQuery?: string;
  depth: number;
  isPagination?: boolean;
}

export interface LinkRelevanceScore {
  score: number;
  skip: boolean;
  skipReason?: string;
}

/**
 * Deterministic URL-slug + anchor-text + BM25-style goal relevance scorer.
 * Zero LLM tokens.
 */
export function scoreCandidateLink(input: LinkRelevanceInput): LinkRelevanceScore {
  if (isLowValueRoute(input.url)) {
    return { score: -100, skip: true, skipReason: 'low_value_route' };
  }

  let slugText = '';
  try {
    const parsed = new URL(input.url);
    slugText = decodeURIComponent(parsed.pathname).replace(/[-_/+.]+/g, ' ');
  } catch {
    return { score: -100, skip: true, skipReason: 'invalid_url' };
  }

  const goalTokens = tokenizeForBm25(input.goalQuery ?? '');
  const slugTokens = tokenizeForBm25(slugText);
  const anchorTokens = tokenizeForBm25(input.anchorText ?? '');

  // Base structural score favors concise documentation/article paths and shallow depth
  let score = Math.max(0, 10 - input.depth * 2.2);

  if (input.isPagination) {
    score += 4.5;
  }

  if (
    /\/(?:docs?|guide|tutorial|blog|article|research|paper|api|spec|product|project|pricing|features?)\b/i.test(
      input.url
    )
  ) {
    score += 3.5;
  }

  if (goalTokens.length > 0) {
    const goalSet = new Set(goalTokens);
    let slugMatches = 0;
    let anchorMatches = 0;
    for (const tok of slugTokens) {
      if (goalSet.has(tok)) slugMatches += 1;
      else if (goalTokens.some((g) => g.length >= 4 && (tok.includes(g) || g.includes(tok)))) {
        slugMatches += 0.5;
      }
    }
    for (const tok of anchorTokens) {
      if (goalSet.has(tok)) anchorMatches += 1;
      else if (goalTokens.some((g) => g.length >= 4 && (tok.includes(g) || g.includes(tok)))) {
        anchorMatches += 0.5;
      }
    }

    const k1 = 1.5;
    const slugBm25 = (slugMatches * (k1 + 1)) / (slugMatches + k1 * (0.25 + 0.75 * Math.max(1, slugTokens.length) / 6));
    const anchorBm25 =
      (anchorMatches * (k1 + 1)) /
      (anchorMatches + k1 * (0.25 + 0.75 * Math.max(1, anchorTokens.length) / 5));

    score += slugBm25 * 14 + anchorBm25 * 18;
  }

  return {
    score: Number(score.toFixed(3)),
    skip: false,
  };
}

export interface HeadingChunk {
  id: string;
  sourceUrl: string;
  pageTitle: string;
  heading: string;
  content: string;
  tokens: number;
  bm25Score: number;
}

/**
 * Splits a Markdown document into heading-aware chunks so sections, tables,
 * and code blocks stay intact during BM25 retrieval compression.
 */
export function chunkMarkdownByHeadings(input: {
  url: string;
  title: string;
  markdown: string;
  maxChunkTokens?: number;
}): HeadingChunk[] {
  const maxChunkTokens = Math.max(160, input.maxChunkTokens ?? 480);
  const lines = input.markdown.replace(/\r\n/g, '\n').split('\n');
  const sections: Array<{ heading: string; lines: string[] }> = [];

  let currentHeading = input.title || 'Overview';
  let currentLines: string[] = [];

  for (const line of lines) {
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      if (currentLines.some((l) => l.trim().length > 0)) {
        sections.push({ heading: currentHeading, lines: currentLines });
      }
      currentHeading = headingMatch[2].trim();
      currentLines = [line];
    } else {
      currentLines.push(line);
    }
  }
  if (currentLines.some((l) => l.trim().length > 0)) {
    sections.push({ heading: currentHeading, lines: currentLines });
  }

  const chunks: HeadingChunk[] = [];
  let idx = 0;

  for (const sec of sections) {
    const fullText = sec.lines.join('\n').trim();
    if (!fullText) continue;
    const totalTokens = estimateTokenCount(fullText);
    if (totalTokens <= maxChunkTokens) {
      chunks.push({
        id: `${input.url}#chunk_${idx++}`,
        sourceUrl: input.url,
        pageTitle: input.title,
        heading: sec.heading,
        content: fullText,
        tokens: totalTokens,
        bm25Score: 0,
      });
      continue;
    }

    // Split oversized section along paragraph boundaries
    const paragraphs = fullText.split(/\n{2,}/);
    let buffer = '';
    for (const para of paragraphs) {
      const candidate = buffer ? `${buffer}\n\n${para}` : para;
      if (buffer && estimateTokenCount(candidate) > maxChunkTokens) {
        chunks.push({
          id: `${input.url}#chunk_${idx++}`,
          sourceUrl: input.url,
          pageTitle: input.title,
          heading: sec.heading,
          content: buffer.trim(),
          tokens: estimateTokenCount(buffer),
          bm25Score: 0,
        });
        buffer = para;
      } else {
        buffer = candidate;
      }
    }
    if (buffer.trim()) {
      chunks.push({
        id: `${input.url}#chunk_${idx++}`,
        sourceUrl: input.url,
        pageTitle: input.title,
        heading: sec.heading,
        content: buffer.trim(),
        tokens: estimateTokenCount(buffer),
        bm25Score: 0,
      });
    }
  }

  return chunks;
}

export interface CompressedCrawlContext {
  selectedChunks: HeadingChunk[];
  totalChunks: number;
  rawTokens: number;
  compressedTokens: number;
  tokensSavedByCrawlCompression: number;
  compressionRatio: number;
  markdownContext: string;
}

/**
 * Ranks all heading-aware chunks across crawled pages with deterministic BM25,
 * selects the top-K chunks fitting strictly inside `tokenBudget`, and records
 * exact `tokensSavedByCrawlCompression` to `tokenTelemetry`.
 */
export function compressCrawledPagesWithBm25(input: {
  pages: ReadonlyArray<{ url: string; title: string; markdown: string }>;
  goalQuery?: string;
  tokenBudget?: number;
  telemetryStore?: TokenTelemetryStore;
  recordTelemetry?: boolean;
}): CompressedCrawlContext {
  const tokenBudget = Math.max(500, input.tokenBudget ?? 6_000);
  const allChunks: HeadingChunk[] = [];
  let rawTokens = 0;

  for (const page of input.pages) {
    rawTokens += estimateTokenCount(page.markdown);
    allChunks.push(
      ...chunkMarkdownByHeadings({
        url: page.url,
        title: page.title,
        markdown: page.markdown,
      })
    );
  }

  if (allChunks.length === 0) {
    return {
      selectedChunks: [],
      totalChunks: 0,
      rawTokens: 0,
      compressedTokens: 0,
      tokensSavedByCrawlCompression: 0,
      compressionRatio: 1,
      markdownContext: '',
    };
  }

  const queryTerms = tokenizeForBm25(input.goalQuery ?? '');
  const tokenizedDocs = allChunks.map((c) =>
    tokenizeForBm25(`${c.pageTitle} ${c.heading} ${c.heading} ${c.content}`)
  );
  const avgDocLen =
    tokenizedDocs.reduce((sum, d) => sum + d.length, 0) /
    Math.max(1, tokenizedDocs.length);

  // Document frequency for IDF
  const docFreq = new Map<string, number>();
  for (const doc of tokenizedDocs) {
    const uniq = new Set(doc);
    for (const term of uniq) {
      docFreq.set(term, (docFreq.get(term) ?? 0) + 1);
    }
  }

  const N = allChunks.length;
  const k1 = 1.5;
  const b = 0.75;

  const scored = allChunks.map((chunk, idx) => {
    const doc = tokenizedDocs[idx];
    const dl = Math.max(1, doc.length);
    let score = 0;

    if (queryTerms.length > 0) {
      const tfMap = new Map<string, number>();
      for (const t of doc) tfMap.set(t, (tfMap.get(t) ?? 0) + 1);

      for (const term of queryTerms) {
        const tf = tfMap.get(term) ?? 0;
        if (tf === 0) continue;
        const df = docFreq.get(term) ?? 0;
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        score +=
          idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * dl) / Math.max(1, avgDocLen))));
      }
    } else {
      // No specific goal query -> favor earlier high-information chunks across pages
      score = 1 / (1 + idx * 0.08) + Math.min(2, chunk.tokens / 300);
    }

    return { ...chunk, bm25Score: Number(score.toFixed(4)) };
  });

  scored.sort((a, bChunk) => bChunk.bm25Score - a.bm25Score);

  const selected: HeadingChunk[] = [];
  let usedTokens = 0;
  for (const chunk of scored) {
    if (selected.length > 0 && usedTokens + chunk.tokens > tokenBudget) {
      continue;
    }
    if (usedTokens + chunk.tokens <= tokenBudget) {
      selected.push(chunk);
      usedTokens += chunk.tokens;
    } else if (selected.length === 0) {
      // Strictly enforce tokenBudget even if the single highest-scoring chunk is oversized
      const maxChars = Math.max(200, Math.floor(tokenBudget * 3.2));
      const trimmedContent = `${chunk.content.slice(0, maxChars).trimEnd()}…`;
      const trimmedTokens = Math.min(tokenBudget, estimateTokenCount(trimmedContent));
      selected.push({
        ...chunk,
        content: trimmedContent,
        tokens: trimmedTokens,
      });
      usedTokens += trimmedTokens;
    }
    if (usedTokens >= tokenBudget * 0.96) break;
  }

  const saved = Math.max(0, rawTokens - usedTokens);
  if (input.recordTelemetry !== false && saved > 0) {
    (input.telemetryStore ?? tokenTelemetry).recordCrawlCompressionSaving(
      rawTokens,
      usedTokens
    );
  }

  const markdownContext = selected
    .map(
      (c) =>
        `### [${c.pageTitle || c.sourceUrl} — ${c.heading}](${c.sourceUrl})\n${c.content}`
    )
    .join('\n\n---\n\n');

  return {
    selectedChunks: selected,
    totalChunks: allChunks.length,
    rawTokens,
    compressedTokens: usedTokens,
    tokensSavedByCrawlCompression: saved,
    compressionRatio: rawTokens > 0 ? Number((usedTokens / rawTokens).toFixed(3)) : 1,
    markdownContext,
  };
}
