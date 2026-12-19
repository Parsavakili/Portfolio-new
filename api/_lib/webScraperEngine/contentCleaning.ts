import {
  MAX_URL_EXTRACTED_CHARS,
  type SafeUrlValidation,
} from './types';

const BLOCKED_LOCAL_HOST_REGEX =
  /^(?:localhost|.*\.localhost|0\.0\.0\.0|127\.\d{1,3}\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|169\.254\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}|\[?::1\]?|\[?fc[0-9a-f]{2}:.*|\[?fd[0-9a-f]{2}:.*|\[?fe80:.*)$/i;

const EXPLICIT_IMAGE_REQUEST_REGEX =
  /(?:تصویر|تصاویر|عکس|عکس‌ها|عکسها|نمودار|شماتیک|شکل‌ها|\b(?:images?|photos?|pictures?|diagrams?|schematics?|thumbnails?|extract\s+images?)\b)/i;

const EXPLICIT_LINK_REQUEST_REGEX =
  /(?:لینک|لینک‌ها|لینکها|پیوند|پیوندها|آدرس‌های صفحه|\b(?:links?|urls?|hrefs?|references?|extract\s+links?)\b|[a-z]Links?\b|\bLinks?[A-Z]|\b(?:has|contains?|is)[A-Za-z]*(?:link|href|url)s?\b)/i;

const BOILERPLATE_LINE_PATTERNS = [
  /^(?:we use cookies|this (?:website|site) uses cookies|accept all cookies|reject all cookies|manage cookies|cookie settings|cookie policy|cookie preferences|privacy preferences)/i,
  /^(?:skip to (?:main )?content|jump to (?:content|navigation|search)|main menu|toggle navigation|breadcrumb)/i,
  /^(?:sign in|log in|create account|register|subscribe now|sign up for our newsletter|all rights reserved\.?)$/i,
  /^(?:privacy policy|terms of (?:use|service)|disclaimers?|about wikipedia|contact wikipedia|mobile view|developers|statistics|cookie statement|donate)$/i,
  /^ما از کوکی‌ها استفاده می‌کنیم|پذیرش کوکی|تنظیمات کوکی|حریم خصوصی|قوانین و مقررات$/i,
];

const WIKIPEDIA_NOISE_PATH_REGEX =
  /\/(?:Special|Help|Category|Portal|Talk|User|User_talk|File|Template|Template_talk|Wikipedia|Module|MediaWiki|Draft|Book|TimedText):|\/w\/index\.php\b/i;

const LANGUAGE_SWITCHER_LABELS = new Set([
  'english',
  'deutsch',
  'čeština',
  'cebuano',
  'français',
  'español',
  'italiano',
  '日本語',
  '中文',
  'العربية',
  'فارسی',
  'русский',
  'português',
  'polski',
  'nederlands',
  'svenska',
  'türkçe',
  'tiếng việt',
  '한국어',
  'bahasa indonesia',
  'українська',
  'suomi',
  'norsk',
  'dansk',
  'català',
  'română',
  'magyar',
  'ελληνικά',
  'עברית',
  'हिन्दी',
  'ไทย',
  'български',
  'српски',
  'hrvatski',
  'slovenčina',
  'eesti',
  'latviešu',
  'lietuvių',
  'shqip',
  'euskara',
  'galego',
  'slovenščina',
  'edit',
  'view source',
  'view history',
  'log in',
  'create account',
  'donate',
  'privacy policy',
  'cookie statement',
  'terms of use',
  'disclaimers',
  'mobile view',
  'jump to content',
  'read',
  'tools',
]);

/**
 * Synchronous SSRF & scheme validator blocking `file://`, `localhost`, `127.0.0.1`,
 * `192.168.*`, `10.*`, `172.16-31.*`, `169.254.*`, and private IPv6 targets.
 */
export function isSafePublicScrapeUrl(rawUrl: string): SafeUrlValidation {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || trimmed.length > 1500) {
    return { ok: false, reason: 'Empty or overly long URL.' };
  }
  if (/^(?:file|javascript|data|vbscript|blob|ftp):/i.test(trimmed)) {
    return { ok: false, reason: 'Blocked non-HTTP(S) URL scheme.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'Malformed URL.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Only http:// and https:// URLs are allowed.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'Credentials in URL are not allowed.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || !host.includes('.') || BLOCKED_LOCAL_HOST_REGEX.test(host)) {
    return { ok: false, reason: `Blocked local or private host: ${host || 'unknown'}` };
  }
  if (host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.lan')) {
    return { ok: false, reason: `Blocked internal network domain: ${host}` };
  }
  return {
    ok: true,
    normalizedUrl: parsed.toString(),
    hostname: host.replace(/^www\./, ''),
  };
}

/**
 * Detects whether the user explicitly requested images or page links from provided URLs.
 */
export function detectExplicitUrlMediaRequests(rawPrompt: string): {
  wantsImages: boolean;
  wantsLinks: boolean;
} {
  const text = rawPrompt || '';
  return {
    wantsImages: EXPLICIT_IMAGE_REQUEST_REGEX.test(text),
    wantsLinks: EXPLICIT_LINK_REQUEST_REGEX.test(text),
  };
}

/**
 * Strict image filter for URL extraction:
 * Rejects logos, favicons, avatars, ads, SVGs, tracking pixels, sprites, and images < 200px.
 */
export function isStrictNoiseImage(
  url: string,
  alt = '',
  attrs: Record<string, string> = {}
): boolean {
  const lowerUrl = (url || '').toLowerCase();
  const lowerAlt = (alt || '').toLowerCase();
  if (!lowerUrl.startsWith('https://')) return true;

  if (
    /\.svg(?:$|\?)/i.test(lowerUrl) ||
    /\.ico(?:$|\?)/i.test(lowerUrl) ||
    /(?:favicon|logo|brandmark|wordmark|avatar|gravatar|profile-pic|badge|sprite|emoji|icon|pixel|tracker|beacon|spacer|1x1|blank\.gif|doubleclick|googlesyndication|adservice|adserver|ads\/|banner-ad|facebook\.com\/tr|wikimedia\.org\/static\/images)/i.test(
      lowerUrl
    )
  ) {
    return true;
  }

  if (/\b(?:logo|favicon|avatar|advertisement|sponsored|icon)\b/i.test(lowerAlt)) {
    return true;
  }

  const width = Number.parseInt(attrs.width || '', 10);
  const height = Number.parseInt(attrs.height || '', 10);
  if (
    (Number.isFinite(width) && width > 0 && width < 200) ||
    (Number.isFinite(height) && height > 0 && height < 200)
  ) {
    return true;
  }

  // Also check thumbnail dimensions embedded in Wikimedia/CMS URLs like `/64px-` or `/120px-`
  const thumbPxMatch = lowerUrl.match(/\/(\d{1,3})px-/);
  if (thumbPxMatch) {
    const px = Number.parseInt(thumbPxMatch[1], 10);
    if (Number.isFinite(px) && px < 200) return true;
  }

  return false;
}

/**
 * Strict link filter for URL extraction:
 * Rejects Wikipedia maintenance/category/help/special links, cross-language `*.wikipedia.org`
 * subdomains, and language-switcher / navigation boilerplate labels.
 */
export function isNoiseOrBoilerplateLink(
  url: string,
  title: string,
  sourcePageUrl?: string
): boolean {
  const cleanTitle = (title || '').replace(/\s+/g, ' ').trim();
  if (!cleanTitle || cleanTitle.length < 3) return true;
  if (LANGUAGE_SWITCHER_LABELS.has(cleanTitle.toLowerCase())) return true;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return true;
  }

  const host = parsed.hostname.toLowerCase();
  const pathWithQuery = `${parsed.pathname}${parsed.search}`;

  if (WIKIPEDIA_NOISE_PATH_REGEX.test(pathWithQuery)) {
    return true;
  }

  // Filter cross-language Wikipedia edition links (e.g. de.wikipedia.org, cs.wikipedia.org, ceb.wikipedia.org)
  if (host.endsWith('.wikipedia.org')) {
    if (sourcePageUrl) {
      try {
        const srcHost = new URL(sourcePageUrl).hostname.toLowerCase();
        if (srcHost.endsWith('.wikipedia.org') && srcHost !== host) {
          return true;
        }
      } catch {
        // Ignore
      }
    }
    // Even without sourcePageUrl, block non-en/fa Wikipedia language switcher links with short titles
    if (host !== 'en.wikipedia.org' && host !== 'fa.wikipedia.org' && cleanTitle.length <= 24) {
      return true;
    }
  }

  if (
    /\/(?:login|signin|signup|register|privacy|terms|cookies|disclaimer|contact-us|about-us|advertise|subscribe)\b/i.test(
      parsed.pathname
    )
  ) {
    return true;
  }

  return false;
}

/**
 * Cleans Jina Reader Markdown by removing cookie notices, navigation boilerplate,
 * and Wikipedia language switcher lists while preserving headings, Markdown tables,
 * code blocks, and technical specs — capped strictly at `maxChars` (default 15,000).
 */
export function cleanJinaMarkdownContent(
  rawMarkdown: string,
  maxChars = MAX_URL_EXTRACTED_CHARS
): string {
  if (!rawMarkdown) return '';

  const lines = rawMarkdown.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let inCodeFence = false;
  let consecutiveBlank = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('```')) {
      inCodeFence = !inCodeFence;
      out.push(rawLine);
      consecutiveBlank = 0;
      continue;
    }

    if (inCodeFence) {
      out.push(rawLine);
      continue;
    }

    if (!trimmed) {
      consecutiveBlank += 1;
      if (consecutiveBlank <= 1 && out.length > 0) {
        out.push('');
      }
      continue;
    }

    // Preserve headings and Markdown tables unconditionally
    const isHeading = /^#{1,6}\s+/.test(trimmed);
    const isTableRow = trimmed.startsWith('|') && trimmed.endsWith('|');
    if (isHeading || isTableRow) {
      consecutiveBlank = 0;
      out.push(rawLine.trimEnd());
      continue;
    }

    // Skip Jina transport header noise lines we already parse separately
    if (/^(?:URL Source|Published Time|Markdown Content):/i.test(trimmed)) {
      continue;
    }

    // Skip cookie notices and navigation boilerplate
    if (BOILERPLATE_LINE_PATTERNS.some((re) => re.test(trimmed))) {
      continue;
    }

    // Skip Wikipedia cross-language link bullets like `* [Deutsch](https://de.wikipedia.org/...)`
    const bulletLinkMatch = trimmed.match(/^[-*]\s+\[([^\]]+)\]\((https?:\/\/[^)]+)\)\s*$/);
    if (
      bulletLinkMatch &&
      isNoiseOrBoilerplateLink(bulletLinkMatch[2], bulletLinkMatch[1])
    ) {
      continue;
    }

    // Skip pure inline navigation link clusters like `[Home](...) | [Login](...) | [Privacy](...)`
    const navSeparatorCount = (trimmed.match(/\]\([^)]+\)\s*[|·•]\s*\[/g) || []).length;
    if (navSeparatorCount >= 3 && trimmed.length < 280) {
      continue;
    }

    consecutiveBlank = 0;
    out.push(rawLine.trimEnd());
  }

  return out.join('\n').trim().slice(0, maxChars).trim();
}

export function stripXmlOrHtmlTags(input: string): string {
  return (input || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
