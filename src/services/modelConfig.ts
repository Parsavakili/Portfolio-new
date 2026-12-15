/**
 * Centralized task-based Gemini model routing & token-budget constants for shared/client reference.
 * All live Gemini API calls execute strictly on the server (`/api/ai/chat`) using
 * these exact task-based model IDs and retry chains (mirrored in `api/_lib/modelConfig.ts`).
 */

export const MAIN_MODEL_CHAIN = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
] as const;

export const REFINER_TEXT_MODEL = 'gemini-2.5-flash-lite' as const;
export const REFINER_AUDIO_MODEL = 'gemini-2.5-flash' as const;

export const GEMINI_MODELS = {
  MAIN_ANSWER_ENGINE: MAIN_MODEL_CHAIN[0],
  MAIN_ANSWER_FALLBACK: MAIN_MODEL_CHAIN[1],
  PROMPT_REFINER_TEXT: REFINER_TEXT_MODEL,
  PROMPT_REFINER_AUDIO: REFINER_AUDIO_MODEL,
} as const;

export type TaskGeminiModelId = (typeof GEMINI_MODELS)[keyof typeof GEMINI_MODELS];

export const STAGE1_TOKEN_CONFIG = {
  maxOutputTokens: 650,
} as const;

export const STAGE2_TOKEN_CONFIG = {
  maxOutputTokens: 8192,
  thinkingBudget: 0,
} as const;

export const STAGE1_TIMEOUT_MS = 8_000;
export const STAGE2_FIRST_CHUNK_TIMEOUT_MS = 45_000;
export const STAGE2_CHUNK_IDLE_TIMEOUT_MS = 20_000;
export const STREAM_TIMEOUT_MS = STAGE2_FIRST_CHUNK_TIMEOUT_MS;

export const MAX_TOKENS_FOOTER_FA =
  '\n\n*(ادامه پاسخ به دلیل محدودیت طول پیام متوقف شد؛ برای دریافت ادامه بنویسید «ادامه بده»)*';

export function resolveStage1Model(hasAudio: boolean): string {
  return hasAudio ? REFINER_AUDIO_MODEL : REFINER_TEXT_MODEL;
}

export function resolveMainFallbackChain(primaryModel?: string): string[] {
  const trimmed = (primaryModel || '').trim();
  const inMainChain = (MAIN_MODEL_CHAIN as readonly string[]).includes(trimmed);
  const candidates = inMainChain
    ? [trimmed, ...MAIN_MODEL_CHAIN]
    : [...MAIN_MODEL_CHAIN];
  return Array.from(new Set(candidates));
}
