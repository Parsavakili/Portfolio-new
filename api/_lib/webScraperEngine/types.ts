import type {
  ScrapedWebImage,
  ScrapedWebLink,
  ScrapedWebSource,
  ScrapedWebVideo,
} from '../webScraper';
import type { ExtractedPage, ScrapeDiagnostics } from '../ai/scrape';

export const JINA_FETCH_TIMEOUT_MS = 8000;
export const MAX_URL_EXTRACTED_CHARS = 15_000;
export const MAX_GROUNDING_CITATIONS = 6;
export const MAX_USER_SCRAPE_URLS = 3;

export interface SafeUrlValidation {
  ok: boolean;
  normalizedUrl?: string;
  hostname?: string;
  reason?: string;
}

export interface JinaMarkdownResult {
  ok: boolean;
  url: string;
  hostname: string;
  title: string;
  markdown: string;
  restrictedReason?: string;
  diagnostics?: ScrapeDiagnostics;
}

export interface UrlScrapeEngineResult {
  pages: Array<{
    url: string;
    hostname: string;
    title: string;
    markdown: string;
    diagnostics?: ScrapeDiagnostics;
    extractedPage?: ExtractedPage;
  }>;
  sources: ScrapedWebSource[];
  images: ScrapedWebImage[];
  videos: ScrapedWebVideo[];
  links: ScrapedWebLink[];
  restrictedHostnames: string[];
  blockedUrls: Array<{ url: string; reason: string }>;
}

export interface LiveWebSearchFallbackResult {
  contextBlock: string;
  sources: ScrapedWebSource[];
}

export interface FeaturedCandidateMetadata {
  url: string;
  alt: string;
  sourceUrl: string;
  sourceTitle: string;
  provider: 'wp_en' | 'wp_fa' | 'commons';
  title: string;
  description?: string;
  extract?: string;
  categories?: string;
}

export interface FeaturedRelevanceContext {
  imageQueries: string[];
  searchQueries: string[];
  userPrompt: string;
  compiledPrompt: string;
  domain: string;
}

export interface FeaturedImageLookupOptions {
  imageQueries?: string[];
  searchQueries?: string[];
  userPrompt?: string;
  compiledPrompt?: string;
  domain?: string;
  preferredLang?: 'fa' | 'en';
  timeoutMs?: number;
}
