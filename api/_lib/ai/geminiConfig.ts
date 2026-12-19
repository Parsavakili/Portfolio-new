import {
  buildOptimizedPromptPackage,
  type AiChatHistoryTurn,
  type AiModelId,
  type AiPageContext,
} from '../aiPromptOptimizer';
import { DEFAULT_FAST_CHAT_MODEL_ID, GEMINI_MODELS } from '../modelConfig';
import type { ScrapeMode } from '../promptEngine';
import {
  extractDomainFromUrl,
  extractUrlsFromText,
  normalizeVideoCandidate,
  type ScrapedWebImage,
  type ScrapedWebLink,
  type ScrapedWebSource,
  type ScrapedWebVideo,
} from '../webScraper';
import {
  MAX_GROUNDING_CITATIONS,
  type UrlScrapeEngineResult,
} from '../webScraperEngine';
import { setBoundedMap } from '../boundedMap';
import { enforceBoundedMap, registerMemoryPruner } from '../resourceGuard';

export const GEMINI_FREE_CHAT_MODEL: AiModelId = GEMINI_MODELS.MAIN_ANSWER_ENGINE;

export const ALLOWED_GEMINI_MODELS = new Set<AiModelId>([
  'smart-orchestrator',
  'symphony-orchestrator',
  'autonomous-agent',
  'academic-writer',
  'gemini-3.5-flash',
  'gemini-3.5-flash-preview',
  'gemini-3-flash-preview',
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'nvidia/nemotron-3-ultra-550b-a55b',
  'nvidia/nemotron-3.5-super-vl-120b-a12b',
  'nvidia/nemotron-3.5-lightning-30b-a3b',
  'nvidia/nemotron-3.5-bolt-e4b',
  'moonshotai/kimi-k3.1-pro',
  'minimaxai/minimax-m3.1-flash',
  'z-ai/glm-5.3-flash',
  'perplexity-ai/pplx-decider-v1.3',
  'nvidia/nemotron-3.5-decision-8b',
  'kumo-tabular',
  'kumo-relational',
  'orcarouter/free',
  'deepseek/deepseek-v4.1-flash-1214-free',
  'z-ai/glm-5.3-flash-free',
]);

const AI_RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const AI_RATE_LIMIT_MAX_BUCKETS = 400;
const aiRateLimitBuckets = new Map<string, number[]>();

registerMemoryPruner('aiRateLimitBuckets', () => {
  const now = Date.now();
  return enforceBoundedMap(aiRateLimitBuckets, AI_RATE_LIMIT_MAX_BUCKETS, (stamps) =>
    stamps.every((ts) => now - ts >= AI_RATE_LIMIT_WINDOW_MS)
  );
});

export const aiRuntimeTelemetry = {
  totalRequests: 0,
  totalSuccess: 0,
  totalErrors: 0,
  rateLimitedCount: 0,
  blockedCount: 0,
  lastModelUsed: DEFAULT_FAST_CHAT_MODEL_ID as string,
  lastLatencyMs: null as number | null,
  lastError: null as string | null,
  lastResponseAt: null as string | null,
};

export function resolveConfiguredModel(raw: unknown): AiModelId {
  return typeof raw === 'string' && ALLOWED_GEMINI_MODELS.has(raw as AiModelId)
    ? (raw as AiModelId)
    : DEFAULT_FAST_CHAT_MODEL_ID;
}

export function isRateLimited(
  ip: string,
  maxRequests: number,
  nowMs = Date.now()
): boolean {
  const cap = Math.min(60, Math.max(3, Math.round(maxRequests || 24)));
  const recent = (aiRateLimitBuckets.get(ip) ?? []).filter(
    (ts) => nowMs - ts < AI_RATE_LIMIT_WINDOW_MS
  );
  if (recent.length >= cap) {
    aiRateLimitBuckets.set(ip, recent);
    return true;
  }
  recent.push(nowMs);
  setBoundedMap(aiRateLimitBuckets, ip, recent, {
    maxEntries: AI_RATE_LIMIT_MAX_BUCKETS,
    isExpired: (stamps) => stamps.every((ts) => nowMs - ts >= AI_RATE_LIMIT_WINDOW_MS),
  });
  return false;
}

export function parseChatHistory(raw: unknown, maxTurns: number): AiChatHistoryTurn[] {
  if (!Array.isArray(raw) || maxTurns <= 0) return [];
  const cap = Math.min(10, Math.max(0, Math.round(maxTurns)));
  const out: AiChatHistoryTurn[] = [];
  for (const item of raw.slice(-cap)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const role = rec.role === 'assistant' ? 'assistant' : rec.role === 'user' ? 'user' : null;
    const text = typeof rec.text === 'string' ? rec.text : '';
    if (role && text.trim()) {
      out.push({ role, text: text.slice(0, 1500) });
    }
  }
  return out;
}

export function parsePageContext(raw: unknown): AiPageContext | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const rec = raw as Record<string, unknown>;
  const ctx: AiPageContext = {};
  if (typeof rec.view === 'string') ctx.view = rec.view.slice(0, 40);
  if (typeof rec.sector === 'number' && Number.isFinite(rec.sector)) {
    ctx.sector = rec.sector;
  }
  if (typeof rec.activePostTitle === 'string') {
    ctx.activePostTitle = rec.activePostTitle.slice(0, 200);
  }
  if (typeof rec.activePostSummary === 'string') {
    ctx.activePostSummary = rec.activePostSummary.slice(0, 400);
  }
  if (typeof rec.activePostBody === 'string') {
    ctx.activePostBody = rec.activePostBody.slice(0, 1800);
  }
  if (typeof rec.activeProjectTitle === 'string') {
    ctx.activeProjectTitle = rec.activeProjectTitle.slice(0, 200);
  }
  if (typeof rec.activeProjectSummary === 'string') {
    ctx.activeProjectSummary = rec.activeProjectSummary.slice(0, 500);
  }
  return Object.keys(ctx).length > 0 ? ctx : undefined;
}

export function stripLoneSurrogates(input: string): string {
  if (!input) return '';
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < input.length ? input.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += input[i] + input[i + 1];
        i += 1;
      }
      continue;
    }
    if (code >= 0xdc00 && code <= 0xdfff) {
      continue;
    }
    out += input[i];
  }
  return out;
}

export function sanitizeContentsForGemini(
  contents: ReturnType<typeof buildOptimizedPromptPackage>['contents']
): ReturnType<typeof buildOptimizedPromptPackage>['contents'] {
  return contents.map((turn) => ({
    role: turn.role,
    parts: turn.parts.map((part) =>
      'text' in part ? { text: stripLoneSurrogates(part.text) } : part
    ),
  }));
}

export function isTransientGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('503') ||
    msg.includes('502') ||
    msg.includes('500') ||
    msg.includes('504') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('INTERNAL') ||
    msg.includes('DEADLINE_EXCEEDED') ||
    msg.includes('OVERLOADED') ||
    /high demand|temporarily unavailable|try again later/i.test(msg) ||
    msg.includes('ECONNRESET') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('EPIPE') ||
    msg.includes('UND_ERR') ||
    msg.includes('fetch failed') ||
    /socket|terminated|network|aborted/i.test(msg)
  );
}

export async function sleepMs(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export interface WebMediaPayload {
  sources: ScrapedWebSource[];
  images: ScrapedWebImage[];
  videos: ScrapedWebVideo[];
  links: ScrapedWebLink[];
}

export function extractFinishReasonFromCandidate(response: unknown): string | undefined {
  const rec = response as {
    candidates?: Array<{
      finishReason?: string;
    }>;
  } | null;
  const reason = rec?.candidates?.[0]?.finishReason;
  return typeof reason === 'string' && reason.trim() ? reason.trim() : undefined;
}

function seenTitlesOrDup(seenTitles: Set<string>, titleKey: string): boolean {
  return seenTitles.has(titleKey);
}

export function mergeWebMediaForMode(params: {
  scrapeMode: ScrapeMode;
  urlResult: UrlScrapeEngineResult | null;
  groundingSources: ScrapedWebSource[];
  featuredImages?: ScrapedWebImage[];
  replyText?: string;
}): WebMediaPayload {
  const sources: ScrapedWebSource[] = [];
  const seenSourceUris = new Set<string>();
  const seenSourceTitles = new Set<string>();

  const pushSource = (src: ScrapedWebSource) => {
    if (sources.length >= MAX_GROUNDING_CITATIONS || !src.url) return;
    const uriKey = src.url.replace(/\/+$/, '').toLowerCase();
    const titleKey = (src.title || '').trim().toLowerCase();
    if (seenSourceUris.has(uriKey) || (titleKey && seenTitlesOrDup(seenSourceTitles, titleKey))) {
      return;
    }
    seenSourceUris.add(uriKey);
    if (titleKey) seenSourceTitles.add(titleKey);
    sources.push(src);
  };

  if (params.urlResult) {
    for (const src of params.urlResult.sources) {
      pushSource(src);
    }
  }
  for (const gSrc of params.groundingSources) {
    pushSource(gSrc);
  }

  const combinedImages: ScrapedWebImage[] = [];
  const seenImageUrls = new Set<string>();
  for (const img of [...(params.urlResult?.images ?? []), ...(params.featuredImages ?? [])]) {
    if (combinedImages.length >= 6 || !img?.url) continue;
    const key = img.url.trim().toLowerCase();
    if (seenImageUrls.has(key)) continue;
    seenImageUrls.add(key);
    combinedImages.push(img);
  }

  // Case A (`google_search_only`): Include curated featured images & verified sources ONLY
  // (strictly no random HTML-scraped logos or sidebar links).
  if (params.scrapeMode === 'google_search_only') {
    return {
      sources: sources.slice(0, MAX_GROUNDING_CITATIONS),
      images: combinedImages.slice(0, 4),
      videos: [],
      links: [],
    };
  }

  const images: ScrapedWebImage[] = combinedImages;
  const videos: ScrapedWebVideo[] = [...(params.urlResult?.videos ?? [])];
  const seenVideos = new Set(videos.map((v) => v.embedUrl || v.srcUrl || v.watchUrl));

  if (params.replyText) {
    for (const url of extractUrlsFromText(params.replyText, 4)) {
      if (videos.length >= 3) break;
      const normalized = normalizeVideoCandidate(url, extractDomainFromUrl(url) || 'Video', url);
      if (!normalized) continue;
      const key = normalized.embedUrl || normalized.srcUrl || normalized.watchUrl;
      if (!seenVideos.has(key)) {
        seenVideos.add(key);
        videos.push(normalized);
      }
    }
  }

  const links: ScrapedWebLink[] = (params.urlResult?.links ?? [])
    .filter((l) => !seenSourceUris.has(l.url.replace(/\/+$/, '').toLowerCase()))
    .slice(0, 6);

  return {
    sources: sources.slice(0, MAX_GROUNDING_CITATIONS),
    images,
    videos,
    links,
  };
}

export function appendFallbackContextBlockToContents(
  contents: ReturnType<typeof buildOptimizedPromptPackage>['contents'],
  contextBlock: string
): ReturnType<typeof buildOptimizedPromptPackage>['contents'] {
  if (!contextBlock.trim() || contents.length === 0) return contents;
  const last = contents[contents.length - 1];
  if (last.role !== 'user') return contents;
  const updatedParts = last.parts.map((part, idx) =>
    idx === last.parts.length - 1 && 'text' in part
      ? { text: `${contextBlock}\n\n${part.text}` }
      : part
  );
  return [...contents.slice(0, -1), { ...last, parts: updatedParts }];
}

export function mergeDistinctSources(
  base: ScrapedWebSource[],
  extra: ScrapedWebSource[]
): ScrapedWebSource[] {
  const out: ScrapedWebSource[] = [];
  const seenUris = new Set<string>();
  const seenTitles = new Set<string>();
  for (const s of [...base, ...extra]) {
    if (out.length >= MAX_GROUNDING_CITATIONS || !s?.url) continue;
    const uKey = s.url.replace(/\/+$/, '').toLowerCase();
    const tKey = (s.title || '').trim().toLowerCase();
    if (seenUris.has(uKey) || (tKey && seenTitles.has(tKey))) continue;
    seenUris.add(uKey);
    if (tKey) seenTitles.add(tKey);
    out.push(s);
  }
  return out;
}
