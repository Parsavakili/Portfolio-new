import type { TokenTelemetryStore } from '../tokenTelemetry';

// ─────────────────────────────────────────────────────────────────────────────
// Cache & Token Types
// ─────────────────────────────────────────────────────────────────────────────

export interface CachedResponseEntry {
  key: string;
  response: string;
  modelId: string;
  createdAt: number;
  expiresAt: number;
  estimatedTokens: number;
}

export interface ResponseCacheAdapter {
  readonly name: string;
  get(key: string): CachedResponseEntry | null;
  set(entry: CachedResponseEntry): void;
  delete(key: string): void;
  clear(): void;
}

// ─────────────────────────────────────────────────────────────────────────────
// Formatter & Slash-Command Types
// ─────────────────────────────────────────────────────────────────────────────

export interface FormatValidationResult {
  format: 'json' | 'csv' | 'yaml';
  valid: boolean;
  formatted: string;
  summary: string;
  error?: string;
}

export type KnownSlashCommand =
  | 'crawl'
  | 'skills'
  | 'triage'
  | 'export'
  | 'mode'
  | 'model'
  | 'quota'
  | 'help'
  | 'clear'
  | 'reset'
  | 'format'
  | 'base64'
  | 'url'
  | 'hash'
  | 'calc';

export interface ParsedSlashCommand {
  command: KnownSlashCommand | string;
  rawArgs: string;
  positional: string[];
  flags: Record<string, string | boolean>;
  isKnown: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Pre-Route & Security Types
// ─────────────────────────────────────────────────────────────────────────────

export interface PreRouteAnalysis {
  language: 'fa' | 'en';
  direction: 'rtl' | 'ltr';
  persianRatio: number;
  urls: string[];
  hasUrls: boolean;
  hasCodeSignals: boolean;
  hasMathSignals: boolean;
  hasAcademicSignals: boolean;
  hasOptimizationSignals: boolean;
  complexityScore: number; // 0..100
  routeTier: 'lightweight' | 'standard' | 'heavy';
  skipHeavyRouter: boolean;
  estimatedInputTokens: number;
}

export interface UrlPolicyOptions {
  allowlistDomains?: string[];
  blocklistDomains?: string[];
}

export interface UrlValidationResult {
  allowed: boolean;
  normalizedUrl?: string;
  hostname?: string;
  reason?: string;
}

export interface PiiRedactionResult {
  redactedText: string;
  redactionCount: number;
  detectedTypes: string[];
}

export interface ModerationCheckResult {
  allowed: boolean;
  matchedTerm?: string;
  reason?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Schema & Auto-Repair Types
// ─────────────────────────────────────────────────────────────────────────────

export type SimpleSchemaFieldType =
  | 'string'
  | 'number'
  | 'boolean'
  | 'array'
  | 'object';

export interface SimpleJsonSchemaField {
  type: SimpleSchemaFieldType;
  required?: boolean;
  defaultValue?: unknown;
}

export type SimpleObjectSchema = Record<string, SimpleJsonSchemaField>;

export interface JsonRepairResult<T = unknown> {
  ok: boolean;
  repaired: boolean;
  data?: T;
  errors: string[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Token-Budget Conversation History Types
// ─────────────────────────────────────────────────────────────────────────────

export interface ConversationMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
}

export interface PruneHistoryResult {
  messages: ConversationMessage[];
  droppedCount: number;
  estimatedTokens: number;
  savedTokens: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Deterministic Export Types
// ─────────────────────────────────────────────────────────────────────────────

export interface DeterministicExportPayload {
  filename: string;
  mimeType: string;
  content: string;
}

export interface BibtexEntryInput {
  key: string;
  type?: 'article' | 'inproceedings' | 'book' | 'misc';
  title: string;
  author: string;
  year: string | number;
  venue?: string;
  url?: string;
  doi?: string;
}

export interface StructuredDocumentTemplatePayload {
  title: string;
  subtitle?: string;
  author: string;
  createdAt: string;
  formatHint: 'pdf' | 'docx';
  sections: Array<{ heading: string; paragraphs: string[] }>;
}

// ─────────────────────────────────────────────────────────────────────────────
// Pipeline Options & Results
// ─────────────────────────────────────────────────────────────────────────────

export interface DeterministicPipelineOptions {
  cacheScope?: string;
  cacheTtlMs?: number;
  bypassCache?: boolean;
  enableGreetingOffload?: boolean;
  redactPii?: boolean;
  urlPolicy?: UrlPolicyOptions;
  blockedKeywords?: string[];
  hasAttachments?: boolean;
  historyTurns?: number;
  cacheAdapter?: ResponseCacheAdapter;
  telemetryStore?: TokenTelemetryStore;
  quotaPreCheck?: (estimatedInputTokens: number) => {
    allowed: boolean;
    reason?: string;
    actionCta?: 'signin' | 'upgrade';
    resetAt?: string;
  };
}

export type DeterministicHandlerKind =
  | 'cache'
  | 'math'
  | 'unit_conversion'
  | 'date_time'
  | 'formatter'
  | 'encoding_hash'
  | 'slash_command'
  | 'greeting_help';

export interface DeterministicPipelineResult {
  handled: boolean;
  blocked: boolean;
  blockReason?: string;
  blockActionCta?: 'signin' | 'upgrade';
  blockResetAt?: string;
  handlerKind?: DeterministicHandlerKind;
  directResponse?: string;
  slashCommand?: ParsedSlashCommand;
  sanitizedPrompt: string;
  piiRedaction: PiiRedactionResult;
  preRoute: PreRouteAnalysis;
  validatedUrls: Array<{ url: string; result: UrlValidationResult }>;
  tokensSaved: number;
}
