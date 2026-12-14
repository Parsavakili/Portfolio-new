import { GoogleGenAI } from '@google/genai';
import type { Request, Response } from 'express';
import {
  buildOptimizedPromptPackage,
  type AiChatHistoryTurn,
  type AiContextSnapshot,
  type AiPageContext,
} from './aiPromptOptimizer';
import { resolveTrustedClientIp } from './securityHelpers';

export const GEMINI_FREE_CHAT_MODEL = 'gemini-3.5-flash-lite';

const AI_RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const AI_RATE_LIMIT_MAX_REQUESTS = 24;
const aiRateLimitBuckets = new Map<string, number[]>();

function isRateLimited(ip: string, nowMs = Date.now()): boolean {
  const recent = (aiRateLimitBuckets.get(ip) ?? []).filter(
    (ts) => nowMs - ts < AI_RATE_LIMIT_WINDOW_MS
  );
  if (recent.length >= AI_RATE_LIMIT_MAX_REQUESTS) {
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

function parseChatHistory(raw: unknown): AiChatHistoryTurn[] {
  if (!Array.isArray(raw)) return [];
  const out: AiChatHistoryTurn[] = [];
  for (const item of raw.slice(-8)) {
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

/**
 * Server-side Gemini AI assistant handler using @google/genai and
 * the free-tier "gemini-3.5-flash-lite" model with backend prompt
 * cleaning, context enrichment, and admin-configured instructions.
 */
export async function handleGeminiAiChat(
  req: Request,
  res: Response,
  getContextSnapshot?: () => AiContextSnapshot
): Promise<void> {
  try {
    const clientIp = resolveTrustedClientIp(req);
    if (isRateLimited(clientIp)) {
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
    if (rawPrompt.length > 4000) {
      res.status(400).json({
        error: 'Prompt exceeds maximum length of 4000 characters.',
        code: 'PROMPT_TOO_LONG',
      });
      return;
    }

    const snapshot = getContextSnapshot ? getContextSnapshot() : undefined;
    if (snapshot?.settings?.aiEnabled === false) {
      res.status(503).json({
        error: 'AI assistant is currently disabled by the site administrator.',
        code: 'AI_DISABLED',
      });
      return;
    }

    const requestedLanguage =
      body.language === 'fa' || body.language === 'en' ? body.language : undefined;
    const optimized = buildOptimizedPromptPackage({
      rawPrompt,
      history: parseChatHistory(body.history),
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

    const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please check Settings > Secrets.',
        code: 'GEMINI_KEY_MISSING',
        intent: optimized.intent,
        optimizerApplied: optimized.optimizerApplied,
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model: GEMINI_FREE_CHAT_MODEL,
          contents: optimized.contents,
          config: {
            systemInstruction: optimized.systemInstruction,
          },
        });
        const reply = (response.text ?? '').trim();
        res.json({
          ok: true,
          reply:
            reply ||
            (optimized.targetLanguage === 'fa'
              ? 'پاسخی دریافت نشد. لطفاً سوالت رو کمی واضح‌تر بپرس.'
              : 'No response was generated. Please try rephrasing your question.'),
          model: GEMINI_FREE_CHAT_MODEL,
          intent: optimized.intent,
          targetLanguage: optimized.targetLanguage,
          optimizerApplied: optimized.optimizerApplied,
        });
        return;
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
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'Unknown AI error';
    if (
      errorMsg.includes('API_KEY_INVALID') ||
      errorMsg.includes('PERMISSION_DENIED') ||
      errorMsg.includes('403')
    ) {
      res.status(401).json({
        error: 'Invalid or unauthorized Gemini API key. Please check Settings > Secrets.',
        code: 'GEMINI_KEY_INVALID',
      });
      return;
    }
    if (errorMsg.includes('RESOURCE_EXHAUSTED') || errorMsg.includes('429')) {
      res.status(429).json({
        error: 'Gemini rate limit or quota exceeded. Please try again shortly.',
        code: 'GEMINI_QUOTA_EXCEEDED',
      });
      return;
    }
    if (errorMsg.includes('NOT_FOUND') || errorMsg.includes('404')) {
      res.status(502).json({
        error: 'The configured Gemini model is temporarily unavailable.',
        code: 'GEMINI_MODEL_NOT_FOUND',
      });
      return;
    }
    res.status(502).json({
      error: 'Could not generate AI response right now.',
      code: 'GEMINI_UPSTREAM_ERROR',
      detail: errorMsg.slice(0, 160),
    });
  }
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

  const pkg = buildOptimizedPromptPackage({
    rawPrompt: rawPrompt.slice(0, 4000),
    requestedLanguage:
      body.language === 'fa' || body.language === 'en' ? body.language : undefined,
    pageContext: parsePageContext(body.pageContext),
    contextSnapshot: {
      ...baseSnapshot,
      settings: {
        ...(baseSnapshot.settings ?? {}),
        ...(override ?? {}),
      },
    },
  });

  res.json({
    ok: true,
    intent: pkg.intent,
    detectedLanguage: pkg.detectedLanguage,
    targetLanguage: pkg.targetLanguage,
    hadInjectionAttempt: pkg.hadInjectionAttempt,
    optimizerApplied: pkg.optimizerApplied,
    cleanedInput: pkg.cleanedInput,
    optimizedUserPrompt: pkg.optimizedUserPrompt,
    systemInstructionPreview: pkg.systemInstruction.slice(0, 1200),
  });
}
