import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { Request, Response } from 'express';
import {
  AI_DEFAULT_ADMIN_CONFIG,
  buildOptimizedPromptPackage,
  findMatchedBlockedTopic,
  type AiChatHistoryTurn,
  type AiContextSnapshot,
  type AiModelId,
  type AiPageContext,
  type AiThinkingLevelSetting,
} from './aiPromptOptimizer';
import { resolveTrustedClientIp } from './securityHelpers';

export const GEMINI_FREE_CHAT_MODEL = 'gemini-3.5-flash-lite';

const ALLOWED_GEMINI_MODELS = new Set<AiModelId>([
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-4-neon',
]);

const AI_RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const aiRateLimitBuckets = new Map<string, number[]>();

const aiRuntimeTelemetry = {
  totalRequests: 0,
  totalSuccess: 0,
  totalErrors: 0,
  rateLimitedCount: 0,
  blockedCount: 0,
  lastModelUsed: GEMINI_FREE_CHAT_MODEL as string,
  lastLatencyMs: null as number | null,
  lastError: null as string | null,
  lastResponseAt: null as string | null,
};

function resolveConfiguredModel(raw: unknown): AiModelId {
  return typeof raw === 'string' && ALLOWED_GEMINI_MODELS.has(raw as AiModelId)
    ? (raw as AiModelId)
    : GEMINI_FREE_CHAT_MODEL;
}

function resolveThinkingLevel(
  model: AiModelId,
  rawLevel: unknown
): ThinkingLevel {
  const requested = (typeof rawLevel === 'string'
    ? rawLevel
    : 'minimal') as AiThinkingLevelSetting;
  if (requested === 'high') return ThinkingLevel.HIGH;
  if (requested === 'medium') return ThinkingLevel.MEDIUM;
  if (requested === 'low') return ThinkingLevel.LOW;
  // gemini-4-* does NOT accept ThinkingLevel.MINIMAL; map cleanly to LOW
  return model === 'gemini-3.5-flash-lite'
    ? ThinkingLevel.MINIMAL
    : ThinkingLevel.LOW;
}

function isRateLimited(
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
  aiRateLimitBuckets.set(ip, recent);
  if (aiRateLimitBuckets.size > 400) {
    for (const [key, stamps] of aiRateLimitBuckets.entries()) {
      if (stamps.every((ts) => nowMs - ts >= AI_RATE_LIMIT_WINDOW_MS)) {
        aiRateLimitBuckets.delete(key);
      }
    }
  }
  return false;
}

function parseChatHistory(raw: unknown, maxTurns: number): AiChatHistoryTurn[] {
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

function parsePageContext(raw: unknown): AiPageContext | undefined {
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

function isTransientGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('503') ||
    msg.includes('502') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('ECONNRESET') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('fetch failed')
  );
}

async function sleepMs(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithRetry(params: {
  apiKey: string;
  model: AiModelId;
  thinkingLevel: ThinkingLevel;
  systemInstruction: string;
  contents: ReturnType<typeof buildOptimizedPromptPackage>['contents'];
}): Promise<{ text: string; latencyMs: number }> {
  const ai = new GoogleGenAI({
    apiKey: params.apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const startedAt = Date.now();
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: params.model,
        contents: params.contents,
        config: {
          systemInstruction: params.systemInstruction,
          thinkingConfig: {
            thinkingLevel: params.thinkingLevel,
          },
        },
      });
      return {
        text: (response.text ?? '').trim(),
        latencyMs: Math.max(1, Date.now() - startedAt),
      };
    } catch (err: unknown) {
      lastErr = err;
      if (attempt < 2 && isTransientGeminiError(err)) {
        await sleepMs(350 * Math.pow(2, attempt));
        continue;
      }
      throw err;
    }
  }

  throw lastErr ?? new Error('Unknown AI generation failure');
}

function mapGeminiFailureResponse(err: unknown): {
  status: number;
  error: string;
  code: string;
  detail?: string;
} {
  const errorMsg = err instanceof Error ? err.message : 'Unknown AI error';
  if (
    errorMsg.includes('API_KEY_INVALID') ||
    errorMsg.includes('PERMISSION_DENIED') ||
    errorMsg.includes('403')
  ) {
    return {
      status: 401,
      error: 'Invalid or unauthorized Gemini API key. Please check Settings > Secrets.',
      code: 'GEMINI_KEY_INVALID',
    };
  }
  if (errorMsg.includes('RESOURCE_EXHAUSTED') || errorMsg.includes('429')) {
    return {
      status: 429,
      error: 'Gemini rate limit or quota exceeded. Please try again shortly.',
      code: 'GEMINI_QUOTA_EXCEEDED',
    };
  }
  if (errorMsg.includes('NOT_FOUND') || errorMsg.includes('404')) {
    return {
      status: 502,
      error: 'The configured Gemini model is temporarily unavailable.',
      code: 'GEMINI_MODEL_NOT_FOUND',
    };
  }
  return {
    status: 502,
    error: 'Could not generate AI response right now.',
    code: 'GEMINI_UPSTREAM_ERROR',
    detail: errorMsg.slice(0, 160),
  };
}

export interface RefinedPromptResult {
  intent: 'chitchat' | 'technical' | 'coding' | 'comparison' | 'site_guide' | 'general';
  language: 'fa' | 'en';
  needsRefinement: boolean;
  refinedPrompt: string;
}

export async function refineUserPrompt(
  apiKey: string,
  model: AiModelId,
  userMessage: string,
  history: AiChatHistoryTurn[]
): Promise<RefinedPromptResult> {
  const isPersianInput = /[\u0600-\u06FF]/.test(userMessage);
  const fallbackResult: RefinedPromptResult = {
    intent: 'general',
    language: isPersianInput ? 'fa' : 'en',
    needsRefinement: false,
    refinedPrompt: userMessage,
  };

  if (!apiKey || !userMessage.trim()) {
    return fallbackResult;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const systemInstruction = `You are an expert AI Prompt Engineering and Intent Routing engine. Your task is to analyze the latest user message in the context of recent chat history and output a JSON object adhering strictly to the requested schema.
Rules:
1. NEVER answer the user's question. ONLY analyze and rewrite/route the prompt into JSON.
2. Smart Bypass: If the user message is simple chitchat, a greeting, thanks, or trivial acknowledgment (e.g. "سلام", "درود", "ممنون", "hi", "thanks", "ok"), set needsRefinement: false and set refinedPrompt to the original userMessage.
3. Prompt Engineering: For technical, scientific, conceptual, coding, comparison, or vague questions, set needsRefinement: true and rewrite the query into a clear, precise, well-structured prompt that:
   - Resolves pronouns and implicit references using recent history.
   - Preserves all technical/English keywords accurately.
   - Specifies clear analytical depth and ideal output structure (e.g., intuitive analogy -> technical explanation -> GFM table for comparisons; clean runnable code + explanation for coding).
4. Language Detection: If userMessage contains ANY Persian characters, set language: "fa" and instruct in refinedPrompt to respond in natural, fluent Persian (unless user explicitly requested English). Otherwise language: "en".
5. Intent classification: Choose intent from ["chitchat", "technical", "coding", "comparison", "site_guide", "general"].`;

    const recentHistoryText = history.length > 0
      ? history.slice(-6).map(h => `${h.role}: ${h.text}`).join('\n')
      : '(No prior history)';

    const promptText = `Recent Chat History:\n${recentHistoryText}\n\nLatest User Message:\n${userMessage}`;

    const response = await ai.models.generateContent({
      model: model || GEMINI_FREE_CHAT_MODEL,
      contents: [{ role: 'user', parts: [{ text: promptText }] }],
      config: {
        systemInstruction,
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            intent: {
              type: 'STRING',
              description: 'chitchat, technical, coding, comparison, site_guide, or general',
            },
            language: {
              type: 'STRING',
              description: 'fa or en',
            },
            needsRefinement: {
              type: 'BOOLEAN',
              description: 'true if prompt engineering applied, false for chitchat/greetings',
            },
            refinedPrompt: {
              type: 'STRING',
              description: 'The optimized, self-contained prompt or original message if bypassed',
            },
          },
          required: ['intent', 'language', 'needsRefinement', 'refinedPrompt'],
        },
      },
    });

    const text = (response.text ?? '').trim();
    if (!text) return fallbackResult;

    const parsed = JSON.parse(text) as RefinedPromptResult;
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.refinedPrompt === 'string' &&
      typeof parsed.needsRefinement === 'boolean'
    ) {
      return {
        intent: ['chitchat', 'technical', 'coding', 'comparison', 'site_guide', 'general'].includes(parsed.intent)
          ? parsed.intent
          : 'general',
        language: parsed.language === 'fa' || parsed.language === 'en' ? parsed.language : (isPersianInput ? 'fa' : 'en'),
        needsRefinement: Boolean(parsed.needsRefinement),
        refinedPrompt: parsed.refinedPrompt.trim() || userMessage,
      };
    }

    return fallbackResult;
  } catch {
    return fallbackResult;
  }
}

/**
 * Server-side Gemini AI assistant handler using @google/genai and
 * admin-controlled model, reasoning level, rate limit, prompt cap,
 * blocked-topic guardrails, and backend prompt optimization.
 */
export async function handleGeminiAiChat(
  req: Request,
  res: Response,
  getContextSnapshot?: () => AiContextSnapshot
): Promise<void> {
  aiRuntimeTelemetry.totalRequests += 1;
  try {
    const snapshot = getContextSnapshot ? getContextSnapshot() : undefined;
    const cfg = {
      ...AI_DEFAULT_ADMIN_CONFIG,
      ...(snapshot?.settings ?? {}),
    };

    if (cfg.aiEnabled === false) {
      res.status(503).json({
        error: 'AI assistant is currently disabled by the site administrator.',
        code: 'AI_DISABLED',
      });
      return;
    }

    const clientIp = resolveTrustedClientIp(req);
    if (isRateLimited(clientIp, cfg.aiRateLimitPer5Min)) {
      aiRuntimeTelemetry.rateLimitedCount += 1;
      res.status(429).json({
        error: 'Too many AI requests right now. Please wait a moment and try again.',
        code: 'AI_RATE_LIMITED',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      prompt?: unknown;
      history?: unknown;
      language?: unknown;
      pageContext?: unknown;
    };
    const rawPrompt = typeof body.prompt === 'string' ? body.prompt : '';
    if (!rawPrompt.trim()) {
      res.status(400).json({ error: 'Prompt is required.', code: 'PROMPT_REQUIRED' });
      return;
    }

    const maxPromptLen = Math.min(3000, Math.max(200, Math.round(cfg.aiMaxPromptLength || 1500)));
    if (rawPrompt.length > maxPromptLen) {
      res.status(400).json({
        error: `Prompt exceeds administrator limit of ${maxPromptLen} characters.`,
        code: 'PROMPT_TOO_LONG',
        maxLength: maxPromptLen,
      });
      return;
    }

    const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
    if (!apiKey) {
      aiRuntimeTelemetry.totalErrors += 1;
      aiRuntimeTelemetry.lastError = 'GEMINI_KEY_MISSING';
      res.status(503).json({
        error: 'Gemini API key is not configured. Please check Settings > Secrets.',
        code: 'GEMINI_KEY_MISSING',
      });
      return;
    }

    const activeModel = resolveConfiguredModel(cfg.aiModel);
    const historyParsed = parseChatHistory(body.history, cfg.aiMaxHistoryTurns);

    // Stage 1: Prompt Engineering & Routing Engine
    const refinedResult = await refineUserPrompt(apiKey, activeModel, rawPrompt, historyParsed);
    const promptForStage2 = refinedResult.needsRefinement ? refinedResult.refinedPrompt : rawPrompt;

    const requestedLanguage =
      body.language === 'fa' || body.language === 'en'
        ? body.language
        : refinedResult.language;

    const optimized = buildOptimizedPromptPackage({
      rawPrompt: promptForStage2,
      history: historyParsed,
      requestedLanguage,
      pageContext: parsePageContext(body.pageContext),
      contextSnapshot: snapshot,
    });

    if (!optimized.cleanedInput) {
      res.status(400).json({
        error: 'Please enter a clear question to continue.',
        code: 'PROMPT_EMPTY_AFTER_CLEAN',
      });
      return;
    }

    const matchedBlocked = findMatchedBlockedTopic(
      optimized.cleanedInput,
      cfg.aiBlockedTopics
    );
    if (matchedBlocked) {
      aiRuntimeTelemetry.blockedCount += 1;
      const declineReply =
        optimized.targetLanguage === 'fa'
          ? 'این موضوع توسط مدیر سایت محدود شده است. خوشحال می‌شم درباره مفاهیم علمی، مقالات وبلاگ یا پروژه‌های مهندسی پارسا وکیلی راهنماییت کنم.'
          : 'This topic is restricted by the site administrator. Feel free to ask about science & engineering concepts, blog articles, or Parsa Vakili’s work instead.';
      res.json({
        ok: true,
        blocked: true,
        reply: declineReply,
        model: activeModel,
        intent: 'general',
        targetLanguage: optimized.targetLanguage,
        optimizerApplied: optimized.optimizerApplied,
      });
      return;
    }

    const thinkingLevel = resolveThinkingLevel(activeModel, cfg.aiThinkingLevel);
    const result = await generateWithRetry({
      apiKey,
      model: activeModel,
      thinkingLevel,
      systemInstruction: optimized.systemInstruction,
      contents: optimized.contents,
    });

    aiRuntimeTelemetry.totalSuccess += 1;
    aiRuntimeTelemetry.lastModelUsed = activeModel;
    aiRuntimeTelemetry.lastLatencyMs = result.latencyMs;
    aiRuntimeTelemetry.lastError = null;
    aiRuntimeTelemetry.lastResponseAt = new Date().toISOString();

    res.json({
      ok: true,
      reply:
        result.text ||
        (optimized.targetLanguage === 'fa'
          ? 'پاسخی دریافت نشد. لطفاً سوالت رو کمی واضح‌تر بپرس.'
          : 'No response was generated. Please try rephrasing your question.'),
      model: activeModel,
      intent: refinedResult.intent,
      targetLanguage: optimized.targetLanguage,
      optimizerApplied: optimized.optimizerApplied,
      needsRefinement: refinedResult.needsRefinement,
      refinedPrompt: refinedResult.needsRefinement ? refinedResult.refinedPrompt : undefined,
    });
  } catch (err: unknown) {
    const mapped = mapGeminiFailureResponse(err);
    aiRuntimeTelemetry.totalErrors += 1;
    aiRuntimeTelemetry.lastError = mapped.code;
    res.status(mapped.status).json({
      error: mapped.error,
      code: mapped.code,
      ...(mapped.detail ? { detail: mapped.detail } : {}),
    });
  }
}

/**
 * Authenticated admin endpoint returning AI server health, key status,
 * active configuration summary, and runtime telemetry.
 */
export function handleGeminiAdminStatus(
  _req: Request,
  res: Response,
  getContextSnapshot?: () => AiContextSnapshot
): void {
  const snapshot = getContextSnapshot ? getContextSnapshot() : undefined;
  const cfg = {
    ...AI_DEFAULT_ADMIN_CONFIG,
    ...(snapshot?.settings ?? {}),
  };
  const keyConfigured = Boolean((process.env.GEMINI_API_KEY ?? '').trim());
  const activeModel = resolveConfiguredModel(cfg.aiModel);

  res.json({
    ok: true,
    keyConfigured,
    aiEnabled: cfg.aiEnabled,
    model: activeModel,
    thinkingLevel: cfg.aiThinkingLevel,
    optimizerEnabled: cfg.aiPromptOptimizerEnabled,
    rateLimitPer5Min: cfg.aiRateLimitPer5Min,
    maxPromptLength: cfg.aiMaxPromptLength,
    maxHistoryTurns: cfg.aiMaxHistoryTurns,
    telemetry: {
      totalRequests: aiRuntimeTelemetry.totalRequests,
      totalSuccess: aiRuntimeTelemetry.totalSuccess,
      totalErrors: aiRuntimeTelemetry.totalErrors,
      rateLimitedCount: aiRuntimeTelemetry.rateLimitedCount,
      blockedCount: aiRuntimeTelemetry.blockedCount,
      lastModelUsed: aiRuntimeTelemetry.lastModelUsed,
      lastLatencyMs: aiRuntimeTelemetry.lastLatencyMs,
      lastError: aiRuntimeTelemetry.lastError,
      lastResponseAt: aiRuntimeTelemetry.lastResponseAt,
    },
  });
}

/**
 * Authenticated admin endpoint handler for previewing how raw visitor prompts
 * are cleaned, classified, and enriched before reaching Gemini.
 */
export function handleGeminiPromptPreview(
  req: Request,
  res: Response,
  getContextSnapshot?: () => AiContextSnapshot
): void {
  const body = (req.body ?? {}) as {
    prompt?: unknown;
    language?: unknown;
    pageContext?: unknown;
    settingsOverride?: unknown;
  };
  const rawPrompt = typeof body.prompt === 'string' ? body.prompt : '';
  if (!rawPrompt.trim()) {
    res.status(400).json({ error: 'Sample prompt is required.' });
    return;
  }

  const baseSnapshot = getContextSnapshot ? getContextSnapshot() : {};
  const override =
    body.settingsOverride && typeof body.settingsOverride === 'object'
      ? (body.settingsOverride as Partial<AiContextSnapshot['settings']>)
      : undefined;
  const mergedSettings = {
    ...AI_DEFAULT_ADMIN_CONFIG,
    ...(baseSnapshot.settings ?? {}),
    ...(override ?? {}),
  };

  const pkg = buildOptimizedPromptPackage({
    rawPrompt: rawPrompt.slice(0, 4000),
    requestedLanguage:
      body.language === 'fa' || body.language === 'en' ? body.language : undefined,
    pageContext: parsePageContext(body.pageContext),
    contextSnapshot: {
      ...baseSnapshot,
      settings: mergedSettings,
    },
  });

  const matchedBlockedTopic = findMatchedBlockedTopic(
    pkg.cleanedInput,
    mergedSettings.aiBlockedTopics
  );

  res.json({
    ok: true,
    intent: pkg.intent,
    detectedLanguage: pkg.detectedLanguage,
    targetLanguage: pkg.targetLanguage,
    hadInjectionAttempt: pkg.hadInjectionAttempt,
    matchedBlockedTopic,
    optimizerApplied: pkg.optimizerApplied,
    cleanedInput: pkg.cleanedInput,
    optimizedUserPrompt: pkg.optimizedUserPrompt,
    systemInstructionPreview: pkg.systemInstruction.slice(0, 1500),
  });
}

/**
 * Authenticated admin endpoint allowing live end-to-end testing of unsaved
 * draft AI settings directly against Gemini without affecting public traffic.
 */
export async function handleGeminiAdminTestChat(
  req: Request,
  res: Response,
  getContextSnapshot?: () => AiContextSnapshot
): Promise<void> {
  try {
    const body = (req.body ?? {}) as {
      prompt?: unknown;
      language?: unknown;
      settingsOverride?: unknown;
    };
    const rawPrompt = typeof body.prompt === 'string' ? body.prompt : '';
    if (!rawPrompt.trim()) {
      res.status(400).json({ error: 'Test prompt is required.' });
      return;
    }

    const baseSnapshot = getContextSnapshot ? getContextSnapshot() : {};
    const override =
      body.settingsOverride && typeof body.settingsOverride === 'object'
        ? (body.settingsOverride as Partial<AiContextSnapshot['settings']>)
        : undefined;
    const mergedSettings = {
      ...AI_DEFAULT_ADMIN_CONFIG,
      ...(baseSnapshot.settings ?? {}),
      ...(override ?? {}),
    };

    const pkg = buildOptimizedPromptPackage({
      rawPrompt: rawPrompt.slice(0, 4000),
      requestedLanguage:
        body.language === 'fa' || body.language === 'en' ? body.language : undefined,
      contextSnapshot: {
        ...baseSnapshot,
        settings: mergedSettings,
      },
    });

    const matchedBlockedTopic = findMatchedBlockedTopic(
      pkg.cleanedInput,
      mergedSettings.aiBlockedTopics
    );
    if (matchedBlockedTopic) {
      res.json({
        ok: true,
        blocked: true,
        matchedBlockedTopic,
        intent: 'general',
        targetLanguage: pkg.targetLanguage,
        model: resolveConfiguredModel(mergedSettings.aiModel),
        latencyMs: 0,
        optimizedUserPrompt: pkg.optimizedUserPrompt,
        reply:
          pkg.targetLanguage === 'fa'
            ? `موضوع «${matchedBlockedTopic}» در لیست موضوعات مسدودشده ادمین قرار دارد.`
            : `Blocked by admin restricted topic rule: "${matchedBlockedTopic}".`,
      });
      return;
    }

    const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please check Settings > Secrets.',
        code: 'GEMINI_KEY_MISSING',
        optimizedUserPrompt: pkg.optimizedUserPrompt,
      });
      return;
    }

    const activeModel = resolveConfiguredModel(mergedSettings.aiModel);
    const thinkingLevel = resolveThinkingLevel(activeModel, mergedSettings.aiThinkingLevel);
    const result = await generateWithRetry({
      apiKey,
      model: activeModel,
      thinkingLevel,
      systemInstruction: pkg.systemInstruction,
      contents: pkg.contents,
    });

    aiRuntimeTelemetry.lastModelUsed = activeModel;
    aiRuntimeTelemetry.lastLatencyMs = result.latencyMs;
    aiRuntimeTelemetry.lastError = null;
    aiRuntimeTelemetry.lastResponseAt = new Date().toISOString();

    res.json({
      ok: true,
      reply: result.text || '—',
      model: activeModel,
      thinkingLevel: mergedSettings.aiThinkingLevel,
      latencyMs: result.latencyMs,
      intent: pkg.intent,
      targetLanguage: pkg.targetLanguage,
      optimizedUserPrompt: pkg.optimizedUserPrompt,
    });
  } catch (err: unknown) {
    const mapped = mapGeminiFailureResponse(err);
    res.status(mapped.status).json({
      error: mapped.error,
      code: mapped.code,
      ...(mapped.detail ? { detail: mapped.detail } : {}),
    });
  }
}
