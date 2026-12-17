import type {
  AiChatHistoryTurn,
  AiModelId,
  GeminiContentPart,
} from '../aiPromptOptimizer';
import { awaitWithManualAbort } from '../patientAbort';
import {
  STAGE1_TOKEN_CONFIG,
  discoverAvailableGeminiFlashModels,
  evictWorkingModel,
  getCachedWorkingModel,
  isModelNotFoundOrUnsupportedError,
  isRetryableGeminiModelError,
  recordWorkingModel,
  resolveStage1FallbackChain,
} from '../modelConfig';
import {
  buildStage1XmlPayload,
  determineScrapeMode,
  extractSafeJsonObject,
  normalizeImageQueries,
  normalizeSearchQueries,
  type PromptComplexity,
  type PromptEngineStatus,
  type ScrapeMode,
} from '../promptEngine';
import { extractUrlsFromText } from '../webScraper';
import { createGeminiClient } from './geminiClient';
import {
  STAGE1_REFINER_RESPONSE_SCHEMA,
  STAGE1_REFINER_SYSTEM_INSTRUCTION,
} from './promptRefinerSchema';

export interface RefinedPromptSpec {
  role: string;
  objective: string;
  context: string;
  response_language: 'fa' | 'en';
  depth: 'brief' | 'standard' | 'deep';
  output_format: string;
  requirements: string[];
  exclusions: string[];
}

export interface RefinedPromptResult {
  status: PromptEngineStatus;
  intent: 'chitchat' | 'technical' | 'coding' | 'comparison' | 'site_guide' | 'general';
  complexity: PromptComplexity;
  language: 'fa' | 'en';
  domain: string;
  assignedPersona: string;
  needsRefinement: boolean;
  needsWebSearch: boolean;
  scrapeMode: ScrapeMode;
  searchQueries: string[];
  imageQueries: string[];
  expectedFormat: string;
  promptSpec?: RefinedPromptSpec;
  refinedPrompt: string;
  compiledPrompt: string;
  transcribedText?: string;
  audioUnintelligible?: boolean;
  stage1Model: string;
  latencyMs: number;
}

const VALID_REFINER_INTENTS = new Set<RefinedPromptResult['intent']>([
  'chitchat',
  'technical',
  'coding',
  'comparison',
  'site_guide',
  'general',
]);

function normalizeStringList(raw: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.replace(/\s+/g, ' ').trim().slice(0, maxLen);
    if (trimmed) out.push(trimmed);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function normalizeRefinedPromptSpec(
  raw: unknown,
  fallbackLanguage: 'fa' | 'en'
): RefinedPromptSpec | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const objective =
    typeof rec.objective === 'string'
      ? rec.objective.replace(/\s+/g, ' ').trim().slice(0, 360)
      : '';
  if (!objective) return null;

  const role =
    typeof rec.role === 'string' && rec.role.trim()
      ? rec.role.replace(/\s+/g, ' ').trim().slice(0, 120)
      : 'Domain Specialist & Clear Technical Advisor';
  const context =
    typeof rec.context === 'string'
      ? rec.context.replace(/\s+/g, ' ').trim().slice(0, 260)
      : '';
  const responseLanguage: 'fa' | 'en' =
    rec.response_language === 'fa' || rec.response_language === 'en'
      ? rec.response_language
      : fallbackLanguage;
  const depth: 'brief' | 'standard' | 'deep' =
    rec.depth === 'brief' || rec.depth === 'standard' || rec.depth === 'deep'
      ? rec.depth
      : 'standard';
  const outputFormat =
    typeof rec.output_format === 'string' && rec.output_format.trim()
      ? rec.output_format.replace(/\s+/g, ' ').trim().slice(0, 220)
      : 'Direct structured Markdown with clear headings and concise bullet points';

  const requirements = normalizeStringList(rec.requirements, 5, 160);
  const exclusions = normalizeStringList(rec.exclusions, 4, 150);

  return {
    role,
    objective,
    context,
    response_language: responseLanguage,
    depth,
    output_format: outputFormat,
    requirements:
      requirements.length > 0
        ? requirements
        : ['Directly answer the user objective with verified technical accuracy'],
    exclusions:
      exclusions.length > 0
        ? exclusions
        : [
            'No filler greetings, meta-commentary, or unrequested tangents',
            'Do not pad the response with obvious or redundant explanations',
          ],
  };
}

export async function refineUserPrompt(
  apiKey: string,
  _requestedModel: AiModelId,
  userMessage: string,
  history: AiChatHistoryTurn[],
  attachmentSummary = '',
  audioInput?: { base64Data: string; mimeType: string; durationSec?: number },
  isScrapingEnabled = false,
  abortSignal?: AbortSignal
): Promise<RefinedPromptResult> {
  const startedAt = Date.now();
  const hasAudio = Boolean(audioInput?.base64Data);
  const stage1Chain = resolveStage1FallbackChain(hasAudio);
  const primaryStage1Model = stage1Chain[0];
  const isPersianInput = /[\u0600-\u06FF]/.test(userMessage);
  const fallbackLanguage: 'fa' | 'en' = isPersianInput ? 'fa' : 'en';
  const detectedUrls = extractUrlsFromText(userMessage, 3);

  const makeFallback = (latencyMs: number, modelUsed: string): RefinedPromptResult => {
    const fallbackScrapeMode = determineScrapeMode({
      rawPrompt: userMessage,
      directUrlsCount: detectedUrls.length,
      webScrapeEnabled: isScrapingEnabled,
    });
    const fallbackSearchQueries =
      fallbackScrapeMode === 'google_search_only' && userMessage.trim()
        ? [userMessage.replace(/https?:\/\/\S+/gi, '').replace(/\s+/g, ' ').trim().slice(0, 140)]
        : [];
    return {
      status: 'fallback',
      intent: 'general',
      complexity: 'low',
      language: fallbackLanguage,
      domain: 'general',
      assignedPersona: 'Domain Specialist & Technical Advisor',
      needsRefinement: false,
      needsWebSearch: fallbackScrapeMode === 'google_search_only' || fallbackScrapeMode === 'url_plus_search',
      scrapeMode: fallbackScrapeMode,
      searchQueries: fallbackSearchQueries,
      imageQueries: [],
      expectedFormat: 'Clear structured Markdown',
      refinedPrompt: userMessage,
      compiledPrompt: userMessage,
      stage1Model: modelUsed,
      latencyMs,
      ...(audioInput ? { transcribedText: '', audioUnintelligible: true } : {}),
    };
  };

  if (!apiKey || (!userMessage.trim() && !hasAudio)) {
    return makeFallback(0, primaryStage1Model);
  }

  try {
    const ai = createGeminiClient(apiKey);

    const promptText = buildStage1XmlPayload({
      rawPrompt: userMessage,
      history,
      isScrapingEnabled,
      detectedUrls,
      attachmentSummary,
      audioInput,
    });

    const contentsParts: GeminiContentPart[] = [];
    if (audioInput) {
      contentsParts.push({
        inlineData: {
          mimeType: (audioInput.mimeType || 'audio/webm').split(';')[0].trim().toLowerCase(),
          data: audioInput.base64Data,
        },
      });
    }
    contentsParts.push({ text: promptText });

    let text = '';
    const stage1Lane = hasAudio ? 'stage1_audio' : 'stage1';
    const cachedStage1 = getCachedWorkingModel(apiKey, stage1Lane, Date.now(), `gemini:${_requestedModel}`);
    const stage1Candidates = Array.from(
      new Set([...(cachedStage1 ? [cachedStage1] : []), ...stage1Chain])
    );
    let usedModel = stage1Candidates[0] ?? primaryStage1Model;
    let stage1DiscoveredTried = false;
    const deadStage1Models = new Set<string>();

    await awaitWithManualAbort(
      (async (stage1AbortSignal: AbortSignal) => {
        for (let i = 0; i < stage1Candidates.length; i++) {
          if (stage1AbortSignal.aborted) break;
          usedModel = stage1Candidates[i];
          if (deadStage1Models.has(usedModel)) continue;
          // Strictly omit `tools` (googleSearch) and `thinkingConfig` in Stage 1 because combining
          // `responseMimeType: "application/json"` with `googleSearch` or `thinkingConfig` triggers 400 errors.
          const refinerConfig: Record<string, unknown> = {
            systemInstruction: STAGE1_REFINER_SYSTEM_INSTRUCTION,
            responseMimeType: 'application/json',
            responseSchema: STAGE1_REFINER_RESPONSE_SCHEMA,
            temperature: 0.2,
            maxOutputTokens: STAGE1_TOKEN_CONFIG.maxOutputTokens,
            abortSignal: stage1AbortSignal,
          };
          try {
            const response = await awaitWithManualAbort(
              ai.models.generateContent({
                model: usedModel,
                contents: [{ role: 'user', parts: contentsParts }],
                config: refinerConfig,
              }),
              stage1AbortSignal
            );
            text = (response.text ?? '').trim();
            if (text) {
              recordWorkingModel(apiKey, stage1Lane, usedModel, Date.now(), `gemini:${_requestedModel}`);
              break;
            }
          } catch (stage1Err: unknown) {
            if (stage1AbortSignal.aborted) {
              throw stage1Err;
            }
            evictWorkingModel(apiKey, stage1Lane, usedModel, `gemini:${_requestedModel}`);
            if (isModelNotFoundOrUnsupportedError(stage1Err)) {
              deadStage1Models.add(usedModel);
              if (!stage1DiscoveredTried) {
                stage1DiscoveredTried = true;
                const discoveredList = await discoverAvailableGeminiFlashModels(
                  ai,
                  [...stage1Candidates, ...deadStage1Models],
                  { preferLite: !hasAudio, limit: 5 }
                );
                for (const d of discoveredList) {
                  if (!stage1Candidates.includes(d)) stage1Candidates.push(d);
                }
              }
              continue;
            }
            if (i + 1 < stage1Candidates.length && isRetryableGeminiModelError(stage1Err)) {
              continue;
            }
            throw stage1Err;
          }
        }
      })(abortSignal ?? new AbortController().signal),
      abortSignal
    );

    const latencyMs = Math.max(1, Date.now() - startedAt);
    if (!text) return makeFallback(latencyMs, usedModel);

    const parsed = extractSafeJsonObject(text) as {
      transcribedText?: string;
      audioUnintelligible?: boolean;
      intent?: string;
      complexity?: string;
      language?: string;
      domain?: string;
      assignedPersona?: string;
      needsRefinement?: boolean;
      needsWebSearch?: boolean;
      scrapeMode?: string;
      searchQueries?: unknown;
      imageQueries?: unknown;
      expectedFormat?: string;
      compiledPrompt?: string;
      prompt_spec?: unknown;
    } | null;

    if (parsed && typeof parsed.needsRefinement === 'boolean') {
      const transcribedText =
        typeof parsed.transcribedText === 'string' ? parsed.transcribedText.trim() : '';

      if (hasAudio && (parsed.audioUnintelligible === true || !transcribedText)) {
        return {
          status: 'bypassed_model',
          intent: 'general',
          complexity: 'low',
          language: fallbackLanguage,
          domain: 'voice',
          assignedPersona: 'Bilingual Voice Assistant',
          needsRefinement: false,
          needsWebSearch: false,
          scrapeMode: 'none',
          searchQueries: [],
          imageQueries: [],
          expectedFormat: 'Short polite clarification',
          refinedPrompt: '',
          compiledPrompt: '',
          transcribedText: '',
          audioUnintelligible: true,
          stage1Model: usedModel,
          latencyMs,
        };
      }

      const effectiveText = transcribedText || userMessage;
      const effectiveUrls = extractUrlsFromText(effectiveText, 3);
      const intent: RefinedPromptResult['intent'] =
        typeof parsed.intent === 'string' &&
        VALID_REFINER_INTENTS.has(parsed.intent as RefinedPromptResult['intent'])
          ? (parsed.intent as RefinedPromptResult['intent'])
          : 'general';
      const complexity: PromptComplexity =
        parsed.complexity === 'low' || parsed.complexity === 'medium' || parsed.complexity === 'high'
          ? parsed.complexity
          : 'medium';

      const containsPersian = /[\u0600-\u06FF]/.test(effectiveText);
      const explicitlyRequestsEnglish =
        /\b(?:in english|reply in english|answer in english)\b|به انگلیسی|انگلیسی جواب/i.test(
          effectiveText
        );
      const language: 'fa' | 'en' =
        containsPersian && !explicitlyRequestsEnglish
          ? 'fa'
          : parsed.language === 'fa' || parsed.language === 'en'
            ? parsed.language
            : fallbackLanguage;

      const domain =
        typeof parsed.domain === 'string' && parsed.domain.trim()
          ? parsed.domain.trim().slice(0, 60)
          : intent;
      const assignedPersona =
        typeof parsed.assignedPersona === 'string' && parsed.assignedPersona.trim()
          ? parsed.assignedPersona.trim().slice(0, 120)
          : 'Domain Specialist & Technical Advisor';
      const expectedFormat =
        typeof parsed.expectedFormat === 'string' && parsed.expectedFormat.trim()
          ? parsed.expectedFormat.trim().slice(0, 200)
          : 'Direct structured Markdown';

      const rawSearchQueries = normalizeSearchQueries(parsed.searchQueries, 3);
      const rawImageQueries = normalizeImageQueries(parsed.imageQueries, 2);
      const scrapeMode = determineScrapeMode({
        rawPrompt: effectiveText,
        directUrlsCount: effectiveUrls.length,
        webScrapeEnabled: isScrapingEnabled,
        stage1NeedsWebSearch: Boolean(parsed.needsWebSearch),
        stage1ScrapeMode: parsed.scrapeMode,
        searchQueries: rawSearchQueries,
      });

      const needsWebSearch =
        scrapeMode === 'google_search_only' || scrapeMode === 'url_plus_search';

      const searchQueries = needsWebSearch
        ? rawSearchQueries.length > 0
          ? rawSearchQueries
          : [effectiveText.replace(/https?:\/\/\S+/gi, '').replace(/\s+/g, ' ').trim().slice(0, 140)].filter(
              (q) => q.length >= 2
            )
        : [];
      const imageQueries = needsWebSearch && intent !== 'chitchat' ? rawImageQueries : [];

      const compiledPromptRaw =
        typeof parsed.compiledPrompt === 'string' && parsed.compiledPrompt.trim()
          ? parsed.compiledPrompt.trim().slice(0, 1600)
          : effectiveText;

      if (!parsed.needsRefinement && scrapeMode === 'none') {
        return {
          status: 'bypassed_model',
          intent,
          complexity,
          language,
          domain,
          assignedPersona,
          needsRefinement: false,
          needsWebSearch: false,
          scrapeMode: 'none',
          searchQueries: [],
          imageQueries: [],
          expectedFormat,
          refinedPrompt: effectiveText,
          compiledPrompt: effectiveText,
          transcribedText: effectiveText,
          audioUnintelligible: false,
          stage1Model: usedModel,
          latencyMs,
        };
      }

      const spec = normalizeRefinedPromptSpec(parsed.prompt_spec, language);
      if (spec) {
        spec.response_language = language;
        const compiled = compiledPromptRaw || spec.objective;
        return {
          status: 'compiled',
          intent,
          complexity,
          language,
          domain,
          assignedPersona: spec.role || assignedPersona,
          needsRefinement: true,
          needsWebSearch,
          scrapeMode,
          searchQueries,
          imageQueries,
          expectedFormat: spec.output_format || expectedFormat,
          promptSpec: spec,
          refinedPrompt: JSON.stringify(spec, null, 2),
          compiledPrompt: compiled,
          transcribedText: effectiveText,
          audioUnintelligible: false,
          stage1Model: usedModel,
          latencyMs,
        };
      }

      return {
        status: 'compiled',
        intent,
        complexity,
        language,
        domain,
        assignedPersona,
        needsRefinement: true,
        needsWebSearch,
        scrapeMode,
        searchQueries,
        imageQueries,
        expectedFormat,
        refinedPrompt: compiledPromptRaw,
        compiledPrompt: compiledPromptRaw,
        transcribedText: effectiveText,
        audioUnintelligible: false,
        stage1Model: usedModel,
        latencyMs,
      };
    }

    return makeFallback(latencyMs, usedModel);
  } catch {
    return makeFallback(Math.max(1, Date.now() - startedAt), primaryStage1Model);
  }
}
