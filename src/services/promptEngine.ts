/**
 * Shared client-side prompt engine types & mirror helpers for the Debug Inspector
 * and prompt-pipeline tests. Live Stage 1 & Stage 2 execution runs on the server
 * (`/api/ai/chat`) via `api/_lib/promptEngine.ts` + `api/_lib/geminiAssistant.ts`.
 */

import { GEMINI_MODELS } from './modelConfig';

export type PromptEngineStatus =
  | 'bypassed_local'
  | 'compiled'
  | 'bypassed_model'
  | 'fallback';

export type PromptComplexity = 'low' | 'medium' | 'high';

export type ScrapeMode =
  | 'none'
  | 'google_search_only'
  | 'url_extract_only'
  | 'url_plus_search';

export interface PromptEngineDebugMeta {
  status: PromptEngineStatus;
  intent: string;
  complexity: PromptComplexity;
  language: 'fa' | 'en';
  domain: string;
  assignedPersona: string;
  needsRefinement: boolean;
  needsWebSearch: boolean;
  scrapeMode: ScrapeMode;
  searchQueries: string[];
  expectedFormat: string;
  compiledPrompt: string;
  transcribedText?: string;
  stage1Model: string;
  stage2Model?: string;
  attemptedModels?: string[];
  errorCode?: string;
  errorDetail?: string;
  latencyMs: number;
}

export { GEMINI_MODELS };
