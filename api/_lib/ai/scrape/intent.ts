/**
 * Parses user scraping intent (scope, output format, entities, bilingual keywords)
 * deterministically with zero LLM tokens.
 */

import type { RequestedFormat, ScrapeIntent, ScrapeScope } from './types';

export interface ExplicitCrawlCommandOpts {
  strategy?: string;
  maxDepth?: number;
  maxPages?: number;
  extractionInstruction?: string;
}

const URL_RE = /https?:\/\/[^\s<>)"'\]]+/gi;

const EN_STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'this', 'that', 'these', 'those',
  'into', 'about', 'what', 'which', 'when', 'where', 'who', 'how', 'why',
  'can', 'could', 'would', 'should', 'will', 'please', 'give', 'show',
  'find', 'get', 'extract', 'scrape', 'fetch', 'read', 'page', 'link',
  'url', 'site', 'website', 'only', 'just', 'all', 'list', 'table', 'json',
  'csv', 'format', 'output', 'return', 'using', 'based', 'also', 'have',
  'has', 'are', 'was', 'were', 'been', 'being', 'not', 'but', 'you', 'your',
  'our', 'its', 'their', 'there', 'here', 'some', 'any', 'more', 'most',
]);

const FA_STOP_WORDS = new Set([
  'از', 'به', 'در', 'با', 'برای', 'این', 'آن', 'که', 'را', 'و', 'یا', 'اما',
  'اگر', 'هم', 'فقط', 'همین', 'صفحه', 'لینک', 'سایت', 'وبسایت', 'آدرس',
  'لطفا', 'لطفاً', 'بده', 'بگو', 'بنویس', 'بکش', 'استخراج', 'کن', 'کنید',
  'برام', 'من', 'تو', 'شما', 'ما', 'ایشان', 'آنها', 'همه', 'هر', 'یک', 'دو',
  'چه', 'چطور', 'کجا', 'کی', 'چرا', 'آیا', 'است', 'هست', 'بود', 'شد', 'می',
  'شود', 'دارد', 'روی', 'توی', 'پیش', 'پس', 'بین', 'تا', 'مثل', 'مانند',
  'جدول', 'لیست', 'فرمت', 'خروجی', 'متن', 'داده', 'اطلاعات', 'موجود',
]);

function normalizeCandidateUrl(raw: string): string | null {
  const cleaned = raw.replace(/[),.;:!?،؛»"'\]}]+$/g, '').trim();
  if (!cleaned) return null;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return null;
  }
}

export function extractNormalizedUrls(text: string, maxUrls = 3): string[] {
  const matches = String(text ?? '').match(URL_RE) ?? [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const m of matches) {
    const norm = normalizeCandidateUrl(m);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(norm);
    if (out.length >= maxUrls) break;
  }
  return out;
}

function detectRequestedFormat(text: string): RequestedFormat {
  const lower = text.toLowerCase();
  if (/\bjson\b|جی‌سون|جیسون/i.test(lower)) return 'json';
  if (/\bcsv\b|سی‌اس‌وی/i.test(lower)) return 'csv';
  if (/\b(?:verbatim|exact text|word for word|raw text)\b|متن\s*(?:دقیق|کامل|اصلی|عین|بدون\s*تغییر)|عین\s*متن/i.test(lower)) {
    return 'verbatim';
  }
  if (/\b(?:markdown table|as a table|in a table|table format|comparison table)\b|به\s*صورت\s*جدول|در\s*قالب\s*جدول|جدول\s*(?:کن|بده|بساز|بنویس)/i.test(lower)) {
    return 'table';
  }
  if (/\b(?:all links|extract links|list links|only links|urls on|hrefs)\b|تمام\s*لینک|همه\s*لینک|لینک‌های|لینک\s*های/i.test(lower)) {
    return 'links';
  }
  if (/\b(?:bullet list|as a list|list all|numbered list|extract list)\b|به\s*صورت\s*لیست|لیست\s*(?:کن|بده|همه|تمام)/i.test(lower)) {
    return 'list';
  }
  return 'default';
}

function detectScope(
  text: string,
  explicit?: ExplicitCrawlCommandOpts,
): ScrapeScope {
  if (explicit) {
    if (explicit.strategy === 'single') return 'single_page';
    if (explicit.maxDepth === 0 || explicit.maxPages === 1) return 'single_page';
    if (
      explicit.strategy === 'bfs' ||
      explicit.strategy === 'dfs' ||
      explicit.strategy === 'relevance' ||
      (typeof explicit.maxDepth === 'number' && explicit.maxDepth > 0) ||
      (typeof explicit.maxPages === 'number' && explicit.maxPages > 1)
    ) {
      return 'crawl';
    }
  }

  if (/فقط\s*(?:همین|این)\s*(?:صفحه|لینک)|\b(?:only|just)\s+this\s+(?:page|link|url)\b|\bsingle\s+page\b/i.test(text)) {
    return 'single_page';
  }
  if (/\/crawl\b|\b(?:crawl the site|all pages|entire site|multi-?page|follow links|subpages)\b|کل\s*سایت|تمام\s*صفحات|همه\s*صفحات|خزش\s*کامل/i.test(text)) {
    return 'crawl';
  }
  return 'single_page';
}

function extractTargetEntities(prose: string): string[] {
  const entities = new Set<string>();
  const quoted = prose.match(/["'«“]([^"'»”]{2,48})["'»”]/g) ?? [];
  for (const q of quoted) {
    const clean = q.slice(1, -1).trim();
    if (clean.length >= 2) entities.add(clean);
  }
  const modelTokens = prose.match(/\b[A-Z]{2,}[A-Z0-9._-]{1,20}\b/g) ?? [];
  for (const tok of modelTokens) {
    if (!/^(HTTP|HTTPS|HTML|JSON|CSV|PDF|URL|API|SPA|DOM|CSS|RSS|XML|SEO)$/.test(tok)) {
      entities.add(tok);
    }
  }
  return Array.from(entities).slice(0, 8);
}

function extractKeywords(prose: string): string[] {
  const tokens = prose
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_-]+/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  const seen = new Set<string>();
  const out: string[] = [];
  for (const tok of tokens) {
    if (EN_STOP_WORDS.has(tok) || FA_STOP_WORDS.has(tok)) continue;
    if (/^\d+$/.test(tok)) continue;
    if (seen.has(tok)) continue;
    seen.add(tok);
    out.push(tok);
    if (out.length >= 16) break;
  }
  return out;
}

export function parseScrapeIntent(
  userText: string,
  explicitCommandOpts?: ExplicitCrawlCommandOpts,
): ScrapeIntent {
  const raw = String(userText ?? '').trim();
  const urls = extractNormalizedUrls(raw, 3);
  const prose = raw.replace(URL_RE, ' ').replace(/\s+/g, ' ').trim();
  const instructionText = [explicitCommandOpts?.extractionInstruction ?? '', prose]
    .filter(Boolean)
    .join(' ')
    .trim();

  const requestedFormat = detectRequestedFormat(instructionText);
  const scope = detectScope(raw, explicitCommandOpts);
  const wantsImages = /\b(?:image|images|photo|photos|picture|pictures|diagram|schematic|logo)\b|تصویر|تصاویر|عکس|عکس‌ها|شماتیک/i.test(instructionText);
  const wantsLinks =
    requestedFormat === 'links' ||
    /\b(?:link|links|urls|references|hrefs)\b|[a-z]Links?\b|لینک|لینک‌ها|آدرس‌ها|منابع/i.test(instructionText);

  return {
    urls,
    scope,
    requestedFormat,
    targetEntities: extractTargetEntities(instructionText),
    keywords: extractKeywords(instructionText),
    wantsImages,
    wantsLinks,
    extractionInstruction: explicitCommandOpts?.extractionInstruction?.trim() || prose,
  };
}
