/**
 * Edge-Case-Proof Web Scraper & Grounding Citation Engine
 * (modularized under api/_lib/webScraperEngine/; inlined into api/index.ts via scripts/build-api.mjs).
 */

export {
  JINA_FETCH_TIMEOUT_MS,
  MAX_GROUNDING_CITATIONS,
  MAX_URL_EXTRACTED_CHARS,
  MAX_USER_SCRAPE_URLS,
  type FeaturedCandidateMetadata,
  type FeaturedImageLookupOptions,
  type FeaturedRelevanceContext,
  type JinaMarkdownResult,
  type LiveWebSearchFallbackResult,
  type SafeUrlValidation,
  type UrlScrapeEngineResult,
} from './webScraperEngine/types';

export {
  cleanJinaMarkdownContent,
  detectExplicitUrlMediaRequests,
  isNoiseOrBoilerplateLink,
  isSafePublicScrapeUrl,
  isStrictNoiseImage,
} from './webScraperEngine/contentCleaning';

export {
  fetchCleanMarkdownViaJina,
  scrapeUserUrlsViaEngine,
} from './webScraperEngine/urlFetchEngine';

export {
  buildUrlEngineContextForPrompt,
  deduplicateAndFormatGroundingSources,
  fetchLiveWebSearchFallback,
  isGoogleGroundingRedirectHost,
} from './webScraperEngine/groundingAndSearch';

export {
  cleanSearchQueryForImageLookup,
  extractDistinctiveImageAnchorQuery,
  isDisallowedFeaturedImageCandidate,
  scoreFeaturedImageCandidate,
} from './webScraperEngine/imageRelevance';

export { fetchFeaturedSearchImages } from './webScraperEngine/featuredImages';
