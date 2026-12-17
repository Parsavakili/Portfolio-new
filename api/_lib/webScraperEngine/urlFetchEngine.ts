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
      return {
        ok: false,
        url: targetUrl,
        hostname,
        title: hostname,
        markdown: '',
        restrictedReason: `Reader returned HTTP ${res.status}`,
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
      };
    }

    const titleMatch = rawText.match(/^Title:\s*(.+)$/m);
    const title = titleMatch?.[1]?.trim().slice(0, 160) || hostname;
    const cleaned = cleanJinaMarkdownContent(rawText, MAX_URL_EXTRACTED_CHARS);

    if (cleaned.length < 50) {
      return {
        ok: false,
        url: targetUrl,
        hostname,
        title,
        markdown: '',
        restrictedReason: 'Page contained no extractable body content.',
      };
    }

    return {
      ok: true,
      url: targetUrl,
      hostname,
      title,
      markdown: cleaned,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Fetch error';
    return {
      ok: false,
      url: targetUrl,
      hostname,
      title: hostname,
      markdown: '',
      restrictedReason: msg.slice(0, 120),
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
        : cleanJinaMarkdownContent(htmlPage?.contentMarkdown || '', MAX_URL_EXTRACTED_CHARS);

      pages.push({ url, hostname, title, markdown });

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
