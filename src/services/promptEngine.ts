/**
 * Shared client-side prompt engine types & mirror helpers for the Debug Inspector
 * and prompt-pipeline tests. Live Stage 1 & Stage 2 execution runs on the server
 * (`/api/ai/chat`) via `api/_lib/promptEngine.ts` + `api/_lib/geminiAssistant.ts`.
 */

import { GEMINI_MODELS } from './modelConfig';
import type { AiBackendReasonCode } from '../utils/aiBackendRouting';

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

export type AcademicPaperFormat = 'ieee' | 'acm' | 'nature' | 'general';
export type AcademicOutputFormat = 'markdown_latex' | 'pdf' | 'word' | 'bibtex';

export interface AcademicPaperConfig {
  format: AcademicPaperFormat;
  language: 'en' | 'fa';
  output?: AcademicOutputFormat;
}

export interface SymphonyTimelineStage {
  id: 'conductor' | 'specialists' | 'critic' | 'synthesizer';
  labelEn: string;
  labelFa: string;
  status: 'pending' | 'running' | 'done' | 'fallback' | 'error';
  detail?: string;
  model?: string;
  startedAt?: number;
  elapsedMs?: number;
}

export interface SymphonySpecialistLiveStatus {
  id: string;
  role: string;
  model: string;
  status: 'pending' | 'running' | 'done' | 'fallback' | 'error';
  startedAt?: number;
  elapsedMs?: number;
  fallbackFromModel?: string;
}

export interface SymphonyDebateEntry {
  role: string;
  model: string;
  status: 'ok' | 'fallback' | 'error';
  latencyMs: number;
  content: string;
  fallbackFromModel?: string;
  tokensSaved?: number;
}

export interface AgentChecklistStep {
  id: string;
  index: number;
  title: string;
  tool: 'web_search' | 'cuopt' | 'artifact' | 'document' | 'reasoning';
  status: 'pending' | 'running' | 'retrying' | 'verified' | 'failed' | 'stopped';
  attempts?: number;
  model?: string;
  summary?: string;
  startedAt?: number;
  elapsedMs?: number;
  requiresConfirmation?: boolean;
  confirmationPrompt?: string;
  verificationNote?: string;
}

export interface AcademicSectionProgress {
  id: 'abstract' | 'intro' | 'methodology' | 'results' | 'references';
  labelEn: string;
  labelFa: string;
  status: 'pending' | 'running' | 'done';
  model?: string;
  startedAt?: number;
  elapsedMs?: number;
}

export interface CitationAuditResult {
  totalCitations: number;
  totalReferences: number;
  missingKeys: string[];
  unusedKeys: string[];
  valid: boolean;
}

export interface AgentPendingConfirmation {
  stepId: string;
  title: string;
  actionDescription: string;
}

export interface OrchestrationLiveState {
  mode: 'symphony-orchestrator' | 'autonomous-agent' | 'academic-writer';
  jobId?: string;
  startedAt?: number;
  elapsedMs?: number;
  heartbeatsReceived?: number;
  tokensSaved?: number;
  resumedFromCheckpoint?: boolean;
  canResume?: boolean;
  stoppedByUser?: boolean;
  phaseLabelEn?: string;
  phaseLabelFa?: string;
  fallbackNotice?: string;
  symphonyTimeline?: SymphonyTimelineStage[];
  symphonySpecialists?: SymphonySpecialistLiveStatus[];
  symphonyDebateLog?: SymphonyDebateEntry[];
  agentSteps?: AgentChecklistStep[];
  agentStoppedByUser?: boolean;
  pendingConfirmation?: AgentPendingConfirmation | null;
  academicConfig?: AcademicPaperConfig;
  academicSections?: AcademicSectionProgress[];
  citationAudit?: CitationAuditResult;
  bibtex?: string;
}

export interface OrchestrationStepTrace {
  stage: 'prompt_engineering' | 'specialist' | 'critic' | 'tool' | 'verifier' | 'aggregator';
  role: string;
  model: string;
  status: 'ok' | 'error' | 'skipped';
  latencyMs: number;
  summary?: string;
}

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
  imageQueries?: string[];
  expectedFormat: string;
  compiledPrompt: string;
  transcribedText?: string;
  stage1Model: string;
  stage2Model?: string;
  attemptedModels?: string[];
  reasoningContent?: string;
  orchestrationSteps?: OrchestrationStepTrace[];
  orchestrationData?: OrchestrationLiveState;
  errorCode?: string;
  errorDetail?: string;
  routePath?: 'vercel-direct' | 'render-ai' | 'vercel-failover' | 'gemini-failover';
  routeReasonCode?: AiBackendReasonCode;
  routeReasonLabel?: string;
  failoverNotice?: string;
  latencyMs: number;
}

export { GEMINI_MODELS };
