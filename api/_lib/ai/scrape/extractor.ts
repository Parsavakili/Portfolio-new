/**
 * Pure structured HTML extractor with honest block/SPA detection.
 * Strips noise/hidden elements and preserves headings, tables, links, metadata, and JSON-LD.
 */

import {
  convertTableToMarkdown,
  decodeEntities,
  extractHtmlMeta,
  extractJsonLdSummaries,
  resolveAbsoluteUrl,
  stripTags,
} from './extractorHelpers';
import type {
  ExtractedLink,
  ExtractedPage,
  PageSection,
  ScrapeBlockReason,
} from './types';

export interface ExtractStructuredPageInput {
  html: string;
  url: string;
  finalUrl?: string;
  httpStatus?: number;
  contentType?: string;
  maxBytes?: number;
  timeoutError?: boolean;
  ssrfBlocked?: boolean;
}

const DEFAULT_MAX_BYTES = 1_500_000;

const BOT_CHALLENGE_RE =
  /attention required!\s*\|\s*cloudflare|just a moment\.\.\.|checking your browser before accessing|cf-browser-verification|captcha-delivery|hcaptcha|g-recaptcha|verify you are human|please complete the security check|access denied\s*[\n\r|]/i;

const SPA_SHELL_RE =
  /(?:<div[^>]+id=["'](?:root|app|__next|__nuxt)["'][^>]*>\s*<\/div>)|(?:you need to enable javascript to run this app)|(?:please enable javascript to view this site)/i;

function detectBlockReason(
  httpStatus: number,
  rawHtml: string,
  plainTextLen: number,
  timeoutError?: boolean,
  ssrfBlocked?: boolean,
): ScrapeBlockReason {
  if (ssrfBlocked) return 'ssrf_blocked';
  if (timeoutError) return 'network_timeout';
  if (httpStatus === 401) return 'http_auth';
  if (httpStatus === 403) {
    return BOT_CHALLENGE_RE.test(rawHtml.slice(0, 6000)) ? 'bot_challenge' : 'http_forbidden';
  }
  if (httpStatus === 429) return 'rate_limited';
  if (httpStatus >= 500) return 'server_error';
  if (BOT_CHALLENGE_RE.test(rawHtml.slice(0, 6000)) && plainTextLen < 800) {
    return 'bot_challenge';
  }
  if (plainTextLen < 120) {
    if (SPA_SHELL_RE.test(rawHtml)) {
      return 'js_spa_shell';
    }
    if (/<script\b/i.test(rawHtml)) {
      return plainTextLen === 0 ? 'empty_body' : 'js_spa_shell';
    }
    return 'empty_body';
  }
  if (SPA_SHELL_RE.test(rawHtml) && plainTextLen < 260) {
    return 'js_spa_shell';
  }
  return 'none';
}

function extractCleanedBodyAndSections(rawHtml: string, finalUrl: string): {
  sections: PageSection[];
  links: ExtractedLink[];
  markdown: string;
} {
  let cleaned = rawHtml
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|iframe|template|canvas|audio|video)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<([a-z0-9]+)\b[^>]*(?:\bhidden\b|aria-hidden\s*=\s*["']true["']|display\s*:\s*none|visibility\s*:\s*hidden)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<([a-z0-9]+)\b[^>]*(?:class|id)\s*=\s*["'][^"']*(?:cookie|consent|gdpr|onetrust|newsletter-popup|modal-backdrop)[^"']*["'][^>]*>[\s\S]*?<\/\1>/gi, ' ');

  const links: ExtractedLink[] = [];
  const seenLinks = new Set<string>();
  cleaned = cleaned.replace(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, inner) => {
    const abs = resolveAbsoluteUrl(href, finalUrl);
    const label = stripTags(inner).slice(0, 100);
    if (!abs) return label;
    if (label && !seenLinks.has(abs) && links.length < 60) {
      seenLinks.add(abs);
      links.push({ text: label, href: abs });
    }
    return label ? `[${label}](${abs})` : abs;
  });

  const tables: string[] = [];
  cleaned = cleaned.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (tbl) => {
    const md = convertTableToMarkdown(tbl);
    if (!md) return ' ';
    const idx = tables.push(md) - 1;
    return `\n\n__PV_TABLE_${idx}__\n\n`;
  });

  cleaned = decodeEntities(
    cleaned
      .replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, lvl, inner) => `\n\n${'#'.repeat(Number(lvl))} ${stripTags(inner)}\n\n`)
      .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_, inner) => `\n- ${stripTags(inner)}`)
      .replace(/<\/(?:p|div|section|article|blockquote|header|footer|tr|ul|ol)>/gi, '\n\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const sections: PageSection[] = [];
  let currentHeading = 'Introduction';
  let currentLevel = 0;
  let currentKind: PageSection['kind'] = 'intro';
  let order = 0;
  let buf: string[] = [];

  const flush = () => {
    const text = buf.join('\n\n').trim();
    buf = [];
    if (!text) return;
    sections.push({
      id: order,
      heading: currentHeading,
      level: currentLevel,
      kind: currentKind,
      content: text,
      hasNumbersOrPrices: /[\d$€£¥%₹]|تومان|ریال/.test(text),
      order: order++,
    });
  };

  for (const rawBlock of cleaned.split(/\n{2,}/)) {
    const block = rawBlock.trim();
    if (!block) continue;
    const hMatch = block.match(/^(#{1,6})\s+(.+)$/);
    if (hMatch) {
      flush();
      currentLevel = hMatch[1].length;
      currentHeading = hMatch[2].slice(0, 140);
      currentKind = 'prose';
      buf.push(block);
      continue;
    }
    const tblMatch = block.match(/^__PV_TABLE_(\d+)__$/);
    if (tblMatch) {
      flush();
      const md = tables[Number(tblMatch[1])] ?? '';
      if (md) {
        sections.push({
          id: order,
          heading: currentHeading,
          level: currentLevel || 2,
          kind: 'table',
          content: md,
          hasNumbersOrPrices: /[\d$€£¥%₹]|تومان|ریال/.test(md),
          order: order++,
        });
      }
      continue;
    }
    buf.push(block);
  }
  flush();

  return { sections, links, markdown: sections.map((s) => s.content).join('\n\n').trim() };
}

export function extractStructuredPage(input: ExtractStructuredPageInput): ExtractedPage {
  const boundedHtml = String(input.html ?? '').slice(0, input.maxBytes ?? DEFAULT_MAX_BYTES);
  const finalUrl = input.finalUrl || input.url;
  const httpStatus = input.httpStatus ?? 200;
  const contentType = input.contentType ?? 'text/html';
  let hostname = '';
  try {
    hostname = new URL(finalUrl).hostname.replace(/^www\./i, '');
  } catch {
    hostname = '';
  }

  const { title, description, ogMetadata } = extractHtmlMeta(boundedHtml);
  const jsonLdSummaries = extractJsonLdSummaries(boundedHtml);
  const { sections, links, markdown } = extractCleanedBodyAndSections(boundedHtml, finalUrl);

  if (jsonLdSummaries.length > 0) {
    sections.unshift({
      id: -1,
      heading: 'Structured Metadata (JSON-LD)',
      level: 2,
      kind: 'jsonld',
      content: jsonLdSummaries.map((s) => `- ${s}`).join('\n'),
      hasNumbersOrPrices: /price|offer|sku|[\d$€£¥]/.test(jsonLdSummaries.join(' ')),
      order: -1,
    });
  }

  const blockReason = detectBlockReason(
    httpStatus,
    boundedHtml,
    markdown.length,
    input.timeoutError,
    input.ssrfBlocked,
  );
  const originalChars = markdown.length;

  return {
    url: input.url,
    finalUrl,
    hostname,
    title: title || hostname || 'Web Page',
    description,
    ogMetadata,
    jsonLdSummaries,
    sections,
    links,
    markdown,
    diagnostics: {
      url: input.url,
      finalUrl,
      httpStatus,
      contentType,
      originalChars,
      includedChars: originalChars,
      truncated: false,
      blockReason,
    },
  };
}
