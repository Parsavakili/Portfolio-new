import { resolveAndValidatePublicMediaUrl } from '../securityHelpers';
import {
  extractDomainFromUrl,
  scrapeWebPage,
  type ScrapedWebImage,
  type ScrapedWebLink,
  type ScrapedWebSource,
  type ScrapedWebVideo,
} from '../webScraper';
import {
  cleanJinaMarkdownContent,
  isNoiseOrBoilerplateLink,
  isSafePublicScrapeUrl,
  isStrictNoiseImage,
} from './contentCleaning';
import {
  JINA_FETCH_TIMEOUT_MS,
  MAX_URL_EXTRACTED_CHARS,
  MAX_USER_SCRAPE_URLS,
  type JinaMarkdownResult,
  type UrlScrapeEngineResult,
} from './types';
import type { ExtractedPage, PageSection, ScrapeBlockReason, ScrapeDiagnostics } from '../ai/scrape';

const CLOUDFLARE_OR_BLOCK_PATTERNS = [
  /attention required!\s*\|\s*cloudflare/i,
  /just a moment\.\.\./i,
  /checking your browser before accessing/i,
  /enable javascript and cookies to continue/i,
  /access denied\s*[\n\r|]/i,
  /verify you are human/i,
  /please complete the security check/i,
  /cf-browser-verification/i,
  /error 1020|error 1015/i,
];

/**
 * Fetches clean Markdown for a single validated public URL via `https://r.jina.ai/<encodedUrl>`
 * with an 8000ms AbortController timeout, Cloudflare/bot-block detection, and 15,000-char budgeting.
 */
export async function fetchCleanMarkdownViaJina(
  rawUrl: string,
  timeoutMs = JINA_FETCH_TIMEOUT_MS
): Promise<JinaMarkdownResult> {
  const syncCheck = isSafePublicScrapeUrl(rawUrl);
  if (!syncCheck.ok || !syncCheck.normalizedUrl || !syncCheck.hostname) {
    return {
      ok: false,
      url: rawUrl,
      hostname: extractDomainFromUrl(rawUrl) || '',
      title: extractDomainFromUrl(rawUrl) || 'Web Page',
      markdown: '',
      restrictedReason: syncCheck.reason || 'Blocked unsafe URL.',
      diagnostics: {
        url: rawUrl,
        finalUrl: rawUrl,
        httpStatus: 0,
        contentType: '',
        originalChars: 0,
        includedChars: 0,
        truncated: false,
        blockReason: 'ssrf_blocked',
      },
    };
  }

  // Full DNS-rebinding & public-IP check before contacting external reader
  const dnsCheck = await resolveAndValidatePublicMediaUrl(syncCheck.normalizedUrl);
  if (!dnsCheck.ok) {
    return {
      ok: false,
      url: syncCheck.normalizedUrl,
      hostname: syncCheck.hostname,
      title: syncCheck.hostname,
      markdown: '',
      restrictedReason: dnsCheck.reason,
      diagnostics: {
        url: syncCheck.normalizedUrl,
        finalUrl: syncCheck.normalizedUrl,
        httpStatus: 0,
        contentType: '',
        originalChars: 0,
        includedChars: 0,
        truncated: false,
        blockReason: 'ssrf_blocked',
      },
    };
  }

  const targetUrl = dnsCheck.url.toString();
  const hostname = syncCheck.hostname;
  const jinaUrl = `https://r.jina.ai/${encodeURIComponent(targetUrl)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(jinaUrl, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'text/markdown, text/plain;q=0.9, */*;q=0.5',
        'X-Return-Format': 'markdown',
        'User-Agent': 'aistudio-build-reader/1.0',
      },
    });

    if (!res.ok) {
      const statusBlock: ScrapeBlockReason =
        res.status === 401
          ? 'http_auth'
          : res.status === 403
            ? 'http_forbidden'
            : res.status === 429
              ? 'rate_limited'
              : res.status >= 500
                ? 'server_error'
                : 'empty_body';
      return {
        ok: false,
        url: targetUrl,
        hostname,
        title: hostname,
        markdown: '',
        restrictedReason: `Reader returned HTTP ${res.status}`,
        diagnostics: {
          url: targetUrl,
          finalUrl: res.url || targetUrl,
          httpStatus: res.status,
          contentType: res.headers.get('content-type') || '',
          originalChars: 0,
          includedChars: 0,
          truncated: false,
          blockReason: statusBlock,
        },
      };
    }

    const rawText = (await res.text()).slice(0, 120_000);
    if (!rawText || rawText.trim().length < 60) {
      return {
        ok: false,
        url: targetUrl,
        hostname,
        title: hostname,
        markdown: '',
        restrictedReason: 'Empty or unreadable page response.',
        diagnostics: {
          url: targetUrl,
          finalUrl: res.url || targetUrl,
          httpStatus: res.status,
          contentType: res.headers.get('content-type') || 'text/markdown',
          originalChars: rawText.length,
          includedChars: 0,
          truncated: false,
          blockReason: 'empty_body',
        },
      };
    }

    const sampleHead = rawText.slice(0, 2500);
    if (CLOUDFLARE_OR_BLOCK_PATTERNS.some((re) => re.test(sampleHead))) {
      return {
        ok: false,
        url: targetUrl,
        hostname,
        title: hostname,
        markdown: '',
        restrictedReason: 'Direct page access blocked by anti-bot / Cloudflare challenge.',
        diagnostics: {
          url: targetUrl,
          finalUrl: res.url || targetUrl,
          httpStatus: res.status,
          contentType: res.headers.get('content-type') || 'text/markdown',
          originalChars: rawText.length,
          includedChars: 0,
          truncated: false,
          blockReason: 'bot_challenge',
        },
      };
    }

    const titleMatch = rawText.match(/^Title:\s*(.+)$/m);
    const title = titleMatch?.[1]?.trim().slice(0, 160) || hostname;
    // Keep up to 48k chars before request-aware section ranking so late prices/tables are never blindly cut off.
    const fullCleaned = cleanJinaMarkdownContent(rawText, 48_000);

    if (fullCleaned.length < 50) {
      return {
        ok: false,
        url: targetUrl,
        hostname,
        title,
        markdown: '',
        restrictedReason: 'Page contained no extractable body content.',
        diagnostics: {
          url: targetUrl,
          finalUrl: res.url || targetUrl,
          httpStatus: res.status,
          contentType: res.headers.get('content-type') || 'text/markdown',
          originalChars: rawText.length,
          includedChars: 0,
          truncated: false,
          blockReason: 'empty_body',
        },
      };
    }

    const diagnostics: ScrapeDiagnostics = {
      url: targetUrl,
      finalUrl: targetUrl,
      httpStatus: res.status,
      contentType: res.headers.get('content-type') || 'text/markdown',
      originalChars: fullCleaned.length,
      includedChars: Math.min(fullCleaned.length, MAX_URL_EXTRACTED_CHARS),
      truncated: fullCleaned.length > MAX_URL_EXTRACTED_CHARS,
      blockReason: 'none',
    };

    return {
      ok: true,
      url: targetUrl,
      hostname,
      title,
      markdown: fullCleaned,
      diagnostics,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Fetch error';
    const isTimeout = /abort|timeout/i.test(msg);
    return {
      ok: false,
      url: targetUrl,
      hostname,
      title: hostname,
      markdown: '',
      restrictedReason: msg.slice(0, 120),
      diagnostics: {
        url: targetUrl,
        finalUrl: targetUrl,
        httpStatus: 0,
        contentType: '',
        originalChars: 0,
        includedChars: 0,
        truncated: false,
        blockReason: isTimeout ? 'network_timeout' : 'server_error',
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Case B User-Provided URL Engine (`url_extract_only` / `url_plus_search`):
 * - Validates up to 3 URLs (blocking unsafe/local targets)
 * - Fetches clean Markdown via `r.jina.ai` (8000ms timeout, 15,000-char cap)
 * - Falls back smoothly to direct HTML extraction when Jina fails, and records
 *   `restrictedHostnames` whenever direct access is restricted so Stage 2 uses
 *   `googleSearch` scoped with `site:${hostname}`
 * - Strictly hides images & page links UNLESS explicitly requested (`wantsImages` / `wantsLinks`)
 */
export async function scrapeUserUrlsViaEngine(
  urls: string[],
  options: { wantsImages: boolean; wantsLinks: boolean }
): Promise<UrlScrapeEngineResult> {
  const uniqueUrls = Array.from(new Set(urls.filter(Boolean))).slice(0, MAX_USER_SCRAPE_URLS);
  const pages: UrlScrapeEngineResult['pages'] = [];
  const sources: ScrapedWebSource[] = [];
  const images: ScrapedWebImage[] = [];
  const videos: ScrapedWebVideo[] = [];
  const links: ScrapedWebLink[] = [];
  const restrictedHostnames: string[] = [];
  const blockedUrls: Array<{ url: string; reason: string }> = [];

  if (uniqueUrls.length === 0) {
    return { pages, sources, images, videos, links, restrictedHostnames, blockedUrls };
  }

  const seenSources = new Set<string>();
  const seenImages = new Set<string>();
  const seenLinks = new Set<string>();
  const seenVideos = new Set<string>();
  const seenRestricted = new Set<string>();

  const settled = await Promise.allSettled(
    uniqueUrls.map(async (rawUrl) => {
      const safety = isSafePublicScrapeUrl(rawUrl);
      if (!safety.ok || !safety.normalizedUrl || !safety.hostname) {
        return { kind: 'blocked' as const, url: rawUrl, reason: safety.reason || 'Unsafe URL' };
      }

      const jina = await fetchCleanMarkdownViaJina(safety.normalizedUrl, JINA_FETCH_TIMEOUT_MS);

      // Only fetch raw HTML when user explicitly asked for images/links OR when Jina failed and we want one quick direct try
      let htmlPage: Awaited<ReturnType<typeof scrapeWebPage>> | null = null;
      if (options.wantsImages || options.wantsLinks || !jina.ok) {
        htmlPage = await scrapeWebPage(safety.normalizedUrl);
      }

      return {
        kind: 'processed' as const,
        url: safety.normalizedUrl,
        hostname: safety.hostname,
        jina,
        htmlPage,
      };
    })
  );

  for (const outcome of settled) {
    if (outcome.status !== 'fulfilled') continue;
    const item = outcome.value;

    if (item.kind === 'blocked') {
      blockedUrls.push({ url: item.url, reason: item.reason });
      continue;
    }

    const { url, hostname, jina, htmlPage } = item;
    const hasJina = jina.ok && Boolean(jina.markdown);
    const hasHtml = Boolean(htmlPage && !htmlPage.error && htmlPage.contentMarkdown.length >= 60);

    if (hasJina || hasHtml) {
      const title = hasJina ? jina.title : htmlPage?.title || hostname;
      const markdown = hasJina
        ? jina.markdown
        : cleanJinaMarkdownContent(htmlPage?.contentMarkdown || '', 48_000);
      const diagnostics: ScrapeDiagnostics = hasJina && jina.diagnostics
        ? jina.diagnostics
        : {
            url,
            finalUrl: url,
            httpStatus: 200,
            contentType: 'text/html',
            originalChars: markdown.length,
            includedChars: Math.min(markdown.length, MAX_URL_EXTRACTED_CHARS),
            truncated: markdown.length > MAX_URL_EXTRACTED_CHARS,
            blockReason: 'none',
            usedFallback: !hasJina,
          };

      const sections: PageSection[] = markdown
        .split(/\n{2,}/)
        .map((blk) => blk.trim())
        .filter(Boolean)
        .map((content, order) => {
          const hMatch = content.match(/^(#{1,6})\s+(.+)$/m);
          const isTable = /^\|.+\|\n\|[-|\s:]+\|/m.test(content);
          return {
            id: order,
            heading: hMatch ? hMatch[2].slice(0, 140) : order === 0 ? 'Introduction' : `Section ${order + 1}`,
            level: hMatch ? hMatch[1].length : order === 0 ? 0 : 2,
            kind: isTable ? 'table' : order === 0 ? 'intro' : 'prose',
            content,
            hasNumbersOrPrices: /[\d$€£¥%₹]|تومان|ریال/.test(content),
            order,
          };
        });

      const extractedPage: ExtractedPage = {
        url,
        finalUrl: diagnostics.finalUrl,
        hostname,
        title,
        description: htmlPage?.description || '',
        ogMetadata: {},
        jsonLdSummaries: [],
        sections,
        links: (htmlPage?.links ?? []).slice(0, 40).map((l) => ({ text: l.title, href: l.url })),
        markdown,
        diagnostics,
      };

      pages.push({ url, hostname, title, markdown, diagnostics, extractedPage });

      if (!seenSources.has(url)) {
        seenSources.add(url);
        sources.push({
          url,
          title,
          domain: hostname,
          favicon: htmlPage?.favicon,
          description: htmlPage?.description,
        });
      }

      if (htmlPage) {
        if (options.wantsImages) {
          for (const img of htmlPage.images) {
            if (images.length >= 6 || seenImages.has(img.url)) continue;
            if (isStrictNoiseImage(img.url, img.alt)) continue;
            seenImages.add(img.url);
            images.push(img);
          }
        }

        if (options.wantsLinks) {
          for (const lnk of htmlPage.links) {
            if (links.length >= 6 || seenLinks.has(lnk.url) || seenSources.has(lnk.url)) continue;
            if (isNoiseOrBoilerplateLink(lnk.url, lnk.title, url)) continue;
            seenLinks.add(lnk.url);
            links.push(lnk);
          }
        }

        for (const vid of htmlPage.videos) {
          const vKey = vid.embedUrl || vid.srcUrl || vid.watchUrl;
          if (videos.length >= 3 || seenVideos.has(vKey)) continue;
          seenVideos.add(vKey);
          videos.push(vid);
        }
      }
    } else {
      // Both Jina and direct HTML were blocked/failed -> queue `site:${hostname}` Google Search fallback
      if (hostname && !seenRestricted.has(hostname)) {
        seenRestricted.add(hostname);
        restrictedHostnames.push(hostname);
      }
    }
  }

  return { pages, sources, images, videos, links, restrictedHostnames, blockedUrls };
}
