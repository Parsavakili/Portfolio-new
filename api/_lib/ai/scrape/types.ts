/**
 * Core types for the modular, request-faithful web scraping & extraction engine.
 * Kept deliberately small and dependency-free for unit testing and low RAM overhead.
 */

export type ScrapeScope = 'single_page' | 'crawl';

export type RequestedFormat =
  | 'json'
  | 'csv'
  | 'table'
  | 'list'
  | 'links'
  | 'verbatim'
  | 'default';

export type ScrapeBlockReason =
  | 'none'
  | 'http_auth'
  | 'http_forbidden'
  | 'rate_limited'
  | 'server_error'
  | 'bot_challenge'
  | 'js_spa_shell'
  | 'empty_body'
  | 'network_timeout'
  | 'ssrf_blocked';

export interface ScrapeIntent {
  urls: string[];
  scope: ScrapeScope;
  requestedFormat: RequestedFormat;
  targetEntities: string[];
  keywords: string[];
  wantsImages: boolean;
  wantsLinks: boolean;
  extractionInstruction: string;
}

export interface PageSection {
  id: number;
  heading: string;
  level: number;
  kind: 'meta' | 'intro' | 'prose' | 'table' | 'jsonld' | 'links';
  content: string;
  hasNumbersOrPrices: boolean;
  order: number;
}

export interface ScrapeDiagnostics {
  url: string;
  finalUrl: string;
  httpStatus: number;
  contentType: string;
  originalChars: number;
  includedChars: number;
  truncated: boolean;
  blockReason: ScrapeBlockReason;
  usedFallback?: boolean;
}

export interface ExtractedLink {
  text: string;
  href: string;
}

export interface ExtractedPage {
  url: string;
  finalUrl: string;
  hostname: string;
  title: string;
  description: string;
  ogMetadata: Record<string, string>;
  jsonLdSummaries: string[];
  sections: PageSection[];
  links: ExtractedLink[];
  markdown: string;
  diagnostics: ScrapeDiagnostics;
}

export interface RankedPageContent {
  page: ExtractedPage;
  selectedMarkdown: string;
  selectedSectionCount: number;
  totalSectionCount: number;
  diagnostics: ScrapeDiagnostics;
}
