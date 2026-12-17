import type { ScrapedWebImage } from '../webScraper';
import { stripXmlOrHtmlTags } from './contentCleaning';
import {
  cleanSearchQueryForImageLookup,
  extractDistinctiveImageAnchorQuery,
  getWikimediaFileKey,
  isDisallowedFeaturedImageCandidate,
  scoreFeaturedImageCandidate,
} from './imageRelevance';
import type {
  FeaturedCandidateMetadata,
  FeaturedImageLookupOptions,
  FeaturedRelevanceContext,
} from './types';

/**
 * Fetches 1–3 curated, relevant featured images (Wikipedia PageImages + Wikimedia Commons)
 * for search-grounded answers within a strict 2500ms budget, verifying domain alignment
 * and subject relevance so unrelated results (e.g., rock bands for "dc dc buck") are rejected.
 */
export async function fetchFeaturedSearchImages(
  queriesOrOptions: string[] | FeaturedImageLookupOptions,
  preferredLangArg: 'fa' | 'en' = 'fa',
  timeoutMsArg = 2500
): Promise<ScrapedWebImage[]> {
  const opts: FeaturedImageLookupOptions = Array.isArray(queriesOrOptions)
    ? {
        searchQueries: queriesOrOptions,
        preferredLang: preferredLangArg,
        timeoutMs: timeoutMsArg,
      }
    : queriesOrOptions;

  const preferredLang = opts.preferredLang ?? 'fa';
  const timeoutMs = opts.timeoutMs ?? 2500;
  const rawImageQueries = (opts.imageQueries || []).map((q) => q.trim()).filter(Boolean).slice(0, 2);
  const rawSearchQueries = (opts.searchQueries || []).map((q) => q.trim()).filter(Boolean).slice(0, 3);
  const allInputQueries = [...rawImageQueries, ...rawSearchQueries];
  if (opts.userPrompt?.trim()) allInputQueries.push(opts.userPrompt.trim());

  const normalizedQueries = Array.from(
    new Set(
      allInputQueries
        .map((q) => cleanSearchQueryForImageLookup(q))
        .filter((q) => q.length >= 2)
    )
  ).slice(0, 4);

  if (normalizedQueries.length === 0) return [];

  const primaryImageEntity = rawImageQueries[0];
  const rawEnglish =
    primaryImageEntity ||
    normalizedQueries.find((q) => !/[\u0600-\u06FF]/.test(q)) ||
    '';
  const englishQuery = extractDistinctiveImageAnchorQuery(rawEnglish || normalizedQueries[0]);
  const persianQuery = normalizedQueries.find((q) => /[\u0600-\u06FF]/.test(q));

  if (!englishQuery && !persianQuery) return [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(800, timeoutMs));

  const candidates: FeaturedCandidateMetadata[] = [];

  const fetchWikiPageImages = async (
    lang: 'en' | 'fa',
    q: string
  ): Promise<FeaturedCandidateMetadata[]> => {
    if (!q) return [];
    try {
      const apiUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
        q
      )}&gsrlimit=5&prop=pageimages|info|description|extracts&piprop=thumbnail&pithumbsize=800&inprop=url&exintro=1&exchars=240&explaintext=1&format=json`;
      const res = await fetch(apiUrl, {
        method: 'GET',
        signal: controller.signal,
        headers: { 'User-Agent': 'aistudio-build-images/1.0' },
      });
      if (!res.ok) return [];
      const data = (await res.json().catch(() => null)) as {
        query?: {
          pages?: Record<
            string,
            {
              index?: number;
              title?: string;
              fullurl?: string;
              description?: string;
              extract?: string;
              thumbnail?: { source?: string; width?: number; height?: number };
            }
          >;
        };
      } | null;
      const pages = Object.values(data?.query?.pages ?? {}).sort(
        (a, b) => (a.index ?? 999) - (b.index ?? 999)
      );
      const out: FeaturedCandidateMetadata[] = [];
      for (const p of pages) {
        const imgUrl = p.thumbnail?.source?.trim() || '';
        const title = (p.title || '').trim();
        const pageUrl = p.fullurl?.trim() || '';
        if (
          !imgUrl ||
          !pageUrl ||
          isDisallowedFeaturedImageCandidate(imgUrl, title, p.thumbnail?.width, p.thumbnail?.height)
        ) {
          continue;
        }
        out.push({
          url: imgUrl,
          alt: title || q,
          sourceUrl: pageUrl,
          sourceTitle: `${title || q} - Wikipedia`,
          provider: lang === 'fa' ? 'wp_fa' : 'wp_en',
          title: title || q,
          description: (p.description || '').trim(),
          extract: (p.extract || '').trim(),
        });
      }
      return out;
    } catch {
      return [];
    }
  };

  const fetchCommonsImages = async (q: string): Promise<FeaturedCandidateMetadata[]> => {
    if (!q) return [];
    try {
      const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
        q
      )}&gsrnamespace=6&gsrlimit=5&prop=imageinfo&iiprop=url|mime|size|extmetadata&iiextmetadatafilter=ImageDescription|ObjectName|Categories&iiurlwidth=800&format=json`;
      const res = await fetch(apiUrl, {
        method: 'GET',
        signal: controller.signal,
        headers: { 'User-Agent': 'aistudio-build-images/1.0' },
      });
      if (!res.ok) return [];
      const data = (await res.json().catch(() => null)) as {
        query?: {
          pages?: Record<
            string,
            {
              index?: number;
              title?: string;
              imageinfo?: Array<{
                thumburl?: string;
                url?: string;
                descriptionurl?: string;
                mime?: string;
                thumbwidth?: number;
                thumbheight?: number;
                width?: number;
                height?: number;
                extmetadata?: {
                  ImageDescription?: { value?: string };
                  ObjectName?: { value?: string };
                  Categories?: { value?: string };
                };
              }>;
            }
          >;
        };
      } | null;
      const pages = Object.values(data?.query?.pages ?? {}).sort(
        (a, b) => (a.index ?? 999) - (b.index ?? 999)
      );
      const out: FeaturedCandidateMetadata[] = [];
      for (const p of pages) {
        const ii = p.imageinfo?.[0];
        if (!ii || !/^image\/(?:jpeg|png|webp)$/i.test(ii.mime || '')) continue;
        const imgUrl = (ii.thumburl || ii.url || '').trim();
        const descUrl = (ii.descriptionurl || imgUrl).trim();
        const cleanTitle = (p.title || '')
          .replace(/^File:/i, '')
          .replace(/\.[a-z0-9]{2,5}$/i, '')
          .replace(/_/g, ' ')
          .trim()
          .slice(0, 110);
        const w = ii.thumbwidth ?? ii.width;
        const h = ii.thumbheight ?? ii.height;
        if (!imgUrl || isDisallowedFeaturedImageCandidate(imgUrl, cleanTitle, w, h)) continue;

        const extDesc = stripXmlOrHtmlTags(ii.extmetadata?.ImageDescription?.value || '').slice(0, 220);
        const extObj = stripXmlOrHtmlTags(ii.extmetadata?.ObjectName?.value || '').slice(0, 120);
        const extCats = stripXmlOrHtmlTags(ii.extmetadata?.Categories?.value || '').slice(0, 200);

        out.push({
          url: imgUrl,
          alt: cleanTitle || q,
          sourceUrl: descUrl,
          sourceTitle: cleanTitle || 'Wikimedia Commons',
          provider: 'commons',
          title: [cleanTitle, extObj].filter(Boolean).join(' '),
          description: extDesc,
          categories: extCats,
        });
      }
      return out;
    } catch {
      return [];
    }
  };

  try {
    const tasks: Array<Promise<void>> = [];
    if (englishQuery) {
      tasks.push(
        fetchWikiPageImages('en', englishQuery).then((items) => {
          candidates.push(...items);
        }),
        fetchCommonsImages(englishQuery).then((items) => {
          candidates.push(...items);
        })
      );
    }
    if (persianQuery && preferredLang === 'fa') {
      tasks.push(
        fetchWikiPageImages('fa', persianQuery).then((items) => {
          candidates.push(...items);
        })
      );
    }
    await Promise.allSettled(tasks);
  } finally {
    clearTimeout(timer);
  }

  const relevanceContext: FeaturedRelevanceContext = {
    imageQueries: rawImageQueries,
    searchQueries: rawSearchQueries,
    userPrompt: opts.userPrompt || rawSearchQueries[0] || '',
    compiledPrompt: opts.compiledPrompt || '',
    domain: opts.domain || '',
  };

  const scored = candidates
    .map((cand, originalOrder) => ({
      cand,
      originalOrder,
      score: scoreFeaturedImageCandidate(cand, relevanceContext),
    }))
    .filter((entry) => entry.score >= 6)
    .sort((a, b) => b.score - a.score || a.originalOrder - b.originalOrder);

  const out: ScrapedWebImage[] = [];
  const seenKeys = new Set<string>();
  for (const { cand } of scored) {
    if (out.length >= 3) break;
    const fileKey = getWikimediaFileKey(cand.url);
    if (seenKeys.has(fileKey)) continue;
    seenKeys.add(fileKey);
    out.push({
      url: cand.url,
      alt: cand.alt,
      sourceUrl: cand.sourceUrl,
      sourceTitle: cand.sourceTitle,
    });
  }
  return out;
}
