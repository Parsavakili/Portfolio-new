import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type { Request, Response } from 'express';
import { resolveTrustedClientIp } from './securityHelpers';
import { getDirectModelBinding } from './modelConfig';
import {
  NVIDIA_API_BASE_URL,
  markNvidiaKeyRateLimited,
  orderNvidiaKeyPoolByHealth,
  resolveNvidiaApiKeyPool,
} from './nvidiaNemotron';

/**
 * Multi-Provider Zero-Timeout LLM Gateway & Live Tier/RBAC Policy Routes
 * (inlined into api/index.ts by scripts/build-api.mjs).
 *
 * - Supports OrcaRouter (`https://api.orcarouter.ai/v1`), NVIDIA NIM (with
 *   Chatbothelper automatic failover), and Google Gemini (`@google/genai`
 *   Interactions API) via `/api/llm/chat`.
 * - Strictly ZERO timeouts (`AbortSignal.timeout` is NEVER used). Upstream
 *   requests abort ONLY when the client disconnects / manually cancels.
 * - Emits `event: heartbeat` SSE frames every 12s to prevent 504 gateway
 *   timeouts across Vercel, Render, Nginx, and Cloudflare.
 * - Terminal-error-only fallback to Gemini (never on slow thinking).
 * - Server-side tier/RBAC enforcement (never trusts client-supplied tier).
 */

export const GATEWAY_ORCAROUTER_BASE_URL = 'https://api.orcarouter.ai/v1';
export const GATEWAY_HEARTBEAT_INTERVAL_MS = 10_000;
export const GATEWAY_GEMINI_FALLBACK_MODEL = 'gemini-2.5-flash';

export interface GatewayModelUsage {
  internalModelId: string;
  provider: string;
  apiKeySlot: string;
  requests: number;
  inputTokens: number;
  outputTokens: number;
  updatedAt: number;
}

const gatewayModelUsage = new Map<string, GatewayModelUsage>();

export function getGatewayModelUsageSnapshot(): GatewayModelUsage[] {
  return [...gatewayModelUsage.values()].map((entry) => ({ ...entry }));
}

export type GatewayTier = 'guest' | 'regular' | 'vip' | 'admin';

export interface GatewayActorIdentity {
  subjectId: string;
  tier: GatewayTier;
  staffRole?: 'super_admin' | 'admin' | 'editor' | 'moderator' | null;
}

export interface GatewayTierConfig {
  tier: GatewayTier;
  rateLimits: { rpm: number | null; rph: number | null; rpd: number | null };
  quotas: {
    sessionMessages: number | null;
    dailyMessages: number | null;
    monthlyMessages: number | null;
    dailyInputTokens: number | null;
    dailyOutputTokens: number | null;
  };
  allowedModels: string[];
  defaultModel: string;
  maxContextTurns: number;
  crawler: {
    allowed: boolean;
    singlePageOnly: boolean;
    maxDepth: number;
    maxPages: number;
    dailyCrawls: number | null;
    maxContextTokensFromCrawl: number;
    jsRendering: boolean;
    relevanceSpider: boolean;
  };
  fileUploads: {
    enabled: boolean;
    allowedMimeTypes: string[];
    maxFileSizeMb: number;
    maxFilesPerMessage: number;
  };
  features: {
    permanentHistory: boolean;
    integrations: boolean;
    symphonyMode: boolean;
    autonomousAgentMode: boolean;
    academicWriterMode: boolean;
    priorityStreaming: boolean;
  };
}

export interface GatewayModelEntry {
  id: string;
  displayName: string;
  provider: 'orcarouter' | 'gemini' | 'nvidia' | 'orchestrator';
  version: string;
  lastUpdated: string;
  status: 'active' | 'beta' | 'deprecated' | 'disabled';
  allowedTiers: GatewayTier[];
  capabilities: {
    streaming: boolean;
    vision: boolean;
    fileUpload: boolean;
    voice: boolean;
    toolCalling: boolean;
    structuredJson: boolean;
    longReasoning: boolean;
  };
  defaults: {
    temperature: number;
    top_p: number;
    max_tokens: number;
    presence_penalty: number;
    frequency_penalty: number;
    executionTimeoutMs: null;
    systemPromptOverride: string | null;
  };
  costProfile: {
    inputPer1MTokensUsd: number;
    outputPer1MTokensUsd: number;
    isFree: boolean;
    currency: 'USD';
  };
}

const GATEWAY_FREE_MODELS = [
  'orcarouter/free',
  'deepseek/deepseek-v4.1-flash-1214-free',
  'z-ai/glm-5.3-flash-free',
  'gemini-3.5-flash',
  'gemini-2.5-flash',
  'nvidia/nemotron-3.5-bolt-e4b',
  'z-ai/glm-5.3-flash',
];

const GATEWAY_REGULAR_MODELS = [
  ...GATEWAY_FREE_MODELS,
  'smart-orchestrator',
  'nvidia/nemotron-3.5-lightning-30b-a3b',
  'minimaxai/minimax-m3.1-flash',
  'nvidia/nemotron-3.5-decision-8b',
  'perplexity-ai/pplx-decider-v1.3',
];

const gatewayTierPolicies: Record<GatewayTier, GatewayTierConfig> = {
  guest: {
    tier: 'guest',
    rateLimits: { rpm: 6, rph: 20, rpd: 25 },
    quotas: {
      sessionMessages: 10,
      dailyMessages: 15,
      monthlyMessages: 60,
      dailyInputTokens: 25_000,
      dailyOutputTokens: 25_000,
    },
    allowedModels: [...GATEWAY_FREE_MODELS],
    defaultModel: 'orcarouter/free',
    maxContextTurns: 6,
    crawler: {
      allowed: true,
      singlePageOnly: true,
      maxDepth: 0,
      maxPages: 1,
      dailyCrawls: 3,
      maxContextTokensFromCrawl: 3_000,
      jsRendering: false,
      relevanceSpider: false,
    },
    fileUploads: {
      enabled: false,
      allowedMimeTypes: [],
      maxFileSizeMb: 0,
      maxFilesPerMessage: 0,
    },
    features: {
      permanentHistory: false,
      integrations: false,
      symphonyMode: false,
      autonomousAgentMode: false,
      academicWriterMode: false,
      priorityStreaming: false,
    },
  },
  regular: {
    tier: 'regular',
    rateLimits: { rpm: 15, rph: 90, rpd: 200 },
    quotas: {
      sessionMessages: null,
      dailyMessages: 80,
      monthlyMessages: 1_500,
      dailyInputTokens: 200_000,
      dailyOutputTokens: 150_000,
    },
    allowedModels: [...GATEWAY_REGULAR_MODELS],
    defaultModel: 'orcarouter/free',
    maxContextTurns: 20,
    crawler: {
      allowed: true,
      singlePageOnly: false,
      maxDepth: 1,
      maxPages: 10,
      dailyCrawls: 10,
      maxContextTokensFromCrawl: 12_000,
      jsRendering: false,
      relevanceSpider: false,
    },
    fileUploads: {
      enabled: true,
      allowedMimeTypes: [
        'image/png',
        'image/jpeg',
        'image/webp',
        'application/pdf',
        'text/plain',
        'text/csv',
        'application/json',
      ],
      maxFileSizeMb: 10,
      maxFilesPerMessage: 3,
    },
    features: {
      permanentHistory: true,
      integrations: false,
      symphonyMode: false,
      autonomousAgentMode: false,
      academicWriterMode: false,
      priorityStreaming: false,
    },
  },
  vip: {
    tier: 'vip',
    rateLimits: { rpm: 60, rph: 600, rpd: 5_000 },
    quotas: {
      sessionMessages: null,
      dailyMessages: null,
      monthlyMessages: null,
      dailyInputTokens: 3_000_000,
      dailyOutputTokens: 2_000_000,
    },
    allowedModels: ['*'],
    defaultModel: 'smart-orchestrator',
    maxContextTurns: 100,
    crawler: {
      allowed: true,
      singlePageOnly: false,
      maxDepth: 4,
      maxPages: 100,
      dailyCrawls: 100,
      maxContextTokensFromCrawl: 64_000,
      jsRendering: true,
      relevanceSpider: true,
    },
    fileUploads: {
      enabled: true,
      allowedMimeTypes: [
        'image/png',
        'image/jpeg',
        'image/webp',
        'image/gif',
        'application/pdf',
        'text/plain',
        'text/markdown',
        'text/csv',
        'application/json',
      ],
      maxFileSizeMb: 50,
      maxFilesPerMessage: 10,
    },
    features: {
      permanentHistory: true,
      integrations: true,
      symphonyMode: true,
      autonomousAgentMode: true,
      academicWriterMode: true,
      priorityStreaming: true,
    },
  },
  admin: {
    tier: 'admin',
    rateLimits: { rpm: null, rph: null, rpd: null },
    quotas: {
      sessionMessages: null,
      dailyMessages: null,
      monthlyMessages: null,
      dailyInputTokens: null,
      dailyOutputTokens: null,
    },
    allowedModels: ['*'],
    defaultModel: 'smart-orchestrator',
    maxContextTurns: 200,
    crawler: {
      allowed: true,
      singlePageOnly: false,
      maxDepth: 6,
      maxPages: 250,
      dailyCrawls: null,
      maxContextTokensFromCrawl: 128_000,
      jsRendering: true,
      relevanceSpider: true,
    },
    fileUploads: {
      enabled: true,
      allowedMimeTypes: ['*/*'],
      maxFileSizeMb: 100,
      maxFilesPerMessage: 20,
    },
    features: {
      permanentHistory: true,
      integrations: true,
      symphonyMode: true,
      autonomousAgentMode: true,
      academicWriterMode: true,
      priorityStreaming: true,
    },
  },
};

const GATEWAY_MODEL_CATALOG: GatewayModelEntry[] = [
  {
    id: 'orcarouter/free',
    displayName: 'OrcaRouter Auto (Free)',
    provider: 'orcarouter',
    version: '1.0',
    lastUpdated: '2026-12-16',
    status: 'active',
    allowedTiers: ['guest', 'regular', 'vip', 'admin'],
    capabilities: {
      streaming: true,
      vision: false,
      fileUpload: true,
      voice: false,
      toolCalling: true,
      structuredJson: true,
      longReasoning: true,
    },
    defaults: {
      temperature: 0.7,
      top_p: 0.95,
      max_tokens: 8192,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    costProfile: {
      inputPer1MTokensUsd: 0,
      outputPer1MTokensUsd: 0,
      isFree: true,
      currency: 'USD',
    },
  },
  {
    id: 'deepseek/deepseek-v4.1-flash-1214-free',
    displayName: 'DeepSeek V4.1 Flash (Free)',
    provider: 'orcarouter',
    version: '4.1-1214',
    lastUpdated: '2026-12-16',
    status: 'active',
    allowedTiers: ['guest', 'regular', 'vip', 'admin'],
    capabilities: {
      streaming: true,
      vision: false,
      fileUpload: true,
      voice: false,
      toolCalling: true,
      structuredJson: true,
      longReasoning: true,
    },
    defaults: {
      temperature: 0.6,
      top_p: 0.95,
      max_tokens: 16384,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    costProfile: {
      inputPer1MTokensUsd: 0,
      outputPer1MTokensUsd: 0,
      isFree: true,
      currency: 'USD',
    },
  },
  {
    id: 'z-ai/glm-5.3-flash-free',
    displayName: 'Z.AI GLM 5.3 Flash (Free)',
    provider: 'orcarouter',
    version: '5.3-flash',
    lastUpdated: '2026-12-16',
    status: 'active',
    allowedTiers: ['guest', 'regular', 'vip', 'admin'],
    capabilities: {
      streaming: true,
      vision: false,
      fileUpload: true,
      voice: false,
      toolCalling: true,
      structuredJson: true,
      longReasoning: false,
    },
    defaults: {
      temperature: 0.7,
      top_p: 0.95,
      max_tokens: 8192,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    costProfile: {
      inputPer1MTokensUsd: 0,
      outputPer1MTokensUsd: 0,
      isFree: true,
      currency: 'USD',
    },
  },
  {
    id: 'gemini-3.5-flash',
    displayName: 'Gemini 3.5 Flash',
    provider: 'gemini',
    version: '3.5',
    lastUpdated: '2026-12-16',
    status: 'active',
    allowedTiers: ['guest', 'regular', 'vip', 'admin'],
    capabilities: {
      streaming: true,
      vision: true,
      fileUpload: true,
      voice: true,
      toolCalling: true,
      structuredJson: true,
      longReasoning: true,
    },
    defaults: {
      temperature: 0.7,
      top_p: 0.95,
      max_tokens: 8192,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    costProfile: {
      inputPer1MTokensUsd: 0.15,
      outputPer1MTokensUsd: 0.6,
      isFree: true,
      currency: 'USD',
    },
  },
  {
    id: 'gemini-2.5-flash',
    displayName: 'Gemini 2.5 Flash',
    provider: 'gemini',
    version: '2.5',
    lastUpdated: '2026-12-16',
    status: 'active',
    allowedTiers: ['guest', 'regular', 'vip', 'admin'],
    capabilities: {
      streaming: true,
      vision: true,
      fileUpload: true,
      voice: true,
      toolCalling: true,
      structuredJson: true,
      longReasoning: false,
    },
    defaults: {
      temperature: 0.7,
      top_p: 0.95,
      max_tokens: 8192,
      presence_penalty: 0,
      frequency_penalty: 0,
      executionTimeoutMs: null,
      systemPromptOverride: null,
    },
    costProfile: {
      inputPer1MTokensUsd: 0.1,
      outputPer1MTokensUsd: 0.4,
      isFree: true,
      currency: 'USD',
    },
  },
];

interface GatewaySubjectLedger {
  dayKey: string;
  monthKey: string;
  dailyMessages: number;
  monthlyMessages: number;
  dailyInputTokens: number;
  dailyOutputTokens: number;
  timestamps: number[];
}

const gatewayUsageStore = new Map<string, GatewaySubjectLedger>();

function getGatewaySubjectUsage(
  subjectId: string,
  now = new Date()
): GatewaySubjectLedger {
  const dayKey = now.toISOString().slice(0, 10);
  const monthKey = now.toISOString().slice(0, 7);
  const cutoff24h = now.getTime() - 86_400_000;
  const existing = gatewayUsageStore.get(subjectId);
  if (!existing) {
    const fresh: GatewaySubjectLedger = {
      dayKey,
      monthKey,
      dailyMessages: 0,
      monthlyMessages: 0,
      dailyInputTokens: 0,
      dailyOutputTokens: 0,
      timestamps: [],
    };
    gatewayUsageStore.set(subjectId, fresh);
    return fresh;
  }
  const sameDay = existing.dayKey === dayKey;
  const sameMonth = existing.monthKey === monthKey;
  existing.dayKey = dayKey;
  existing.monthKey = monthKey;
  if (!sameDay) {
    existing.dailyMessages = 0;
    existing.dailyInputTokens = 0;
    existing.dailyOutputTokens = 0;
  }
  if (!sameMonth) {
    existing.monthlyMessages = 0;
  }
  existing.timestamps = existing.timestamps.filter((t) => t >= cutoff24h);
  return existing;
}

function gatewayEstimateTokens(text: string): number {
  if (!text) return 0;
  const persianChars = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const rest = Math.max(0, text.length - persianChars);
  return Math.max(1, Math.ceil(persianChars / 1.9 + rest / 3.8));
}

function gatewaySseFrame(eventName: string, data: unknown): string {
  const payload = typeof data === 'string' ? data : JSON.stringify(data);
  return `event: ${eventName}\ndata: ${payload}\n\n`;
}

function isHardTerminalProviderFailure(error: unknown): boolean {
  const status =
    error && typeof error === 'object' && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : Number(String(error ?? '').match(/\bHTTP[_ ](\d{3})\b/i)?.[1] ?? 0);
  const message = error instanceof Error ? error.message : String(error ?? '');
  return status === 429 || status === 402 || (status >= 500 && status <= 599) ||
    /quota exhausted|resource_exhausted|insufficient credits|credit limit/i.test(message);
}

function resolveOrcaRouterApiKey(req: Request): string {
  const serverKey = (process.env.ORCAROUTER_API_KEY ?? '').trim();
  if (serverKey) return serverKey;
  // Safe optional BYOK header ONLY when server env key is unset (client-only preview)
  const rawByok = req.headers['x-orcarouter-key'];
  if (typeof rawByok === 'string') {
    const cleaned = rawByok.trim();
    if (cleaned.length >= 12 && cleaned.length <= 256 && !/\s/.test(cleaned)) {
      return cleaned;
    }
  }
  return '';
}

function isOrcaRouterTarget(modelId: string, providerHint?: string): boolean {
  if (providerHint === 'orcarouter') return true;
  return (
    modelId === 'orcarouter/free' ||
    modelId === 'deepseek/deepseek-v4.1-flash-1214-free' ||
    modelId === 'z-ai/glm-5.3-flash-free' ||
    modelId.startsWith('orcarouter/') ||
    modelId.endsWith('-free')
  );
}

function isNvidiaTarget(modelId: string, providerHint?: string): boolean {
  if (providerHint === 'nvidia') return true;
  return (
    modelId.startsWith('nvidia/') ||
    modelId.startsWith('moonshotai/') ||
    modelId.startsWith('minimaxai/') ||
    modelId.startsWith('perplexity-ai/') ||
    modelId === 'z-ai/glm-5.3-flash' ||
    modelId.startsWith('kumo-')
  );
}

function checkGatewayTierAccess(
  actor: GatewayActorIdentity,
  modelId: string,
  estimatedInputTokens: number
):
  | { allowed: true }
  | {
      allowed: false;
      httpStatus: number;
      payload: {
        error: string;
        code: string;
        reason: string;
        resetAt: string | null;
        actionCta: 'signin' | 'upgrade';
        tier: GatewayTier;
      };
    } {
  if (actor.tier === 'admin') return { allowed: true };
  const policy = gatewayTierPolicies[actor.tier];
  const cta: 'signin' | 'upgrade' = actor.tier === 'guest' ? 'signin' : 'upgrade';

  const modelAllowed =
    policy.allowedModels.includes('*') || policy.allowedModels.includes(modelId);
  if (!modelAllowed) {
    const reason =
      actor.tier === 'guest'
        ? `Model "${modelId}" requires signing in or upgrading.`
        : `Model "${modelId}" requires a VIP plan.`;
    return {
      allowed: false,
      httpStatus: 403,
      payload: {
        error: reason,
        code: 'MODEL_NOT_ALLOWED',
        reason,
        resetAt: null,
        actionCta: cta,
        tier: actor.tier,
      },
    };
  }

  const now = new Date();
  const nowMs = now.getTime();
  const usage = getGatewaySubjectUsage(actor.subjectId, now);

  if (policy.rateLimits.rpm !== null) {
    const recentMin = usage.timestamps.filter((t) => t >= nowMs - 60_000);
    if (recentMin.length >= policy.rateLimits.rpm) {
      const reason = `Rate limit reached (${policy.rateLimits.rpm} requests/min).`;
      return {
        allowed: false,
        httpStatus: 429,
        payload: {
          error: reason,
          code: 'RATE_LIMIT_RPM',
          reason,
          resetAt: new Date((recentMin[0] ?? nowMs) + 60_000).toISOString(),
          actionCta: cta,
          tier: actor.tier,
        },
      };
    }
  }

  if (
    policy.quotas.dailyMessages !== null &&
    usage.dailyMessages >= policy.quotas.dailyMessages
  ) {
    const nextMidnight = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)
    ).toISOString();
    const reason = `Daily message quota reached (${policy.quotas.dailyMessages}/day).`;
    return {
      allowed: false,
      httpStatus: 429,
      payload: {
        error: reason,
        code: 'DAILY_MESSAGE_CAP',
        reason,
        resetAt: nextMidnight,
        actionCta: cta,
        tier: actor.tier,
      },
    };
  }

  if (
    policy.quotas.dailyInputTokens !== null &&
    usage.dailyInputTokens + estimatedInputTokens > policy.quotas.dailyInputTokens
  ) {
    const nextMidnight = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)
    ).toISOString();
    const reason = `Daily input token cap (${policy.quotas.dailyInputTokens}) reached.`;
    return {
      allowed: false,
      httpStatus: 429,
      payload: {
        error: reason,
        code: 'DAILY_INPUT_TOKEN_CAP',
        reason,
        resetAt: nextMidnight,
        actionCta: cta,
        tier: actor.tier,
      },
    };
  }

  return { allowed: true };
}

async function streamOpenAiCompatibleUpstream(input: {
  url: string;
  apiKey: string;
  model: string;
  messages: Array<{ role: string; content: string }>;
  temperature: number;
  top_p: number;
  max_tokens: number;
  presence_penalty: number;
  frequency_penalty: number;
  stream: boolean;
  signal: AbortSignal;
  onDelta: (delta: { text?: string; reasoning?: string }) => void;
}): Promise<{ text: string; reasoning: string }> {
  const response = await fetch(input.url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${input.apiKey}`,
      Accept: input.stream ? 'text/event-stream' : 'application/json',
    },
    body: JSON.stringify({
      model: input.model,
      messages: input.messages,
      temperature: input.temperature,
      top_p: input.top_p,
      max_tokens: input.max_tokens,
      presence_penalty: input.presence_penalty,
      frequency_penalty: input.frequency_penalty,
      stream: input.stream,
    }),
    signal: input.signal,
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    const err = new Error(
      `Upstream provider HTTP ${response.status}: ${errText.slice(0, 280)}`
    ) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }

  if (!input.stream || !response.body) {
    const json = (await response.json()) as {
      choices?: Array<{
        message?: { content?: string; reasoning_content?: string };
      }>;
    };
    const text = json.choices?.[0]?.message?.content ?? '';
    const reasoning = json.choices?.[0]?.message?.reasoning_content ?? '';
    if (text || reasoning) {
      input.onDelta({
        ...(text ? { text } : {}),
        ...(reasoning ? { reasoning } : {}),
      });
    }
    return { text, reasoning };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';
  let fullReasoning = '';

  const consumeLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line.startsWith('data:')) return;
    const dataStr = line.slice(5).trim();
    if (!dataStr || dataStr === '[DONE]') return;
    try {
      const parsed = JSON.parse(dataStr) as {
        choices?: Array<{
          delta?: { content?: string; reasoning_content?: string };
        }>;
      };
      const deltaText = parsed.choices?.[0]?.delta?.content ?? '';
      const deltaReasoning = parsed.choices?.[0]?.delta?.reasoning_content ?? '';
      if (deltaText || deltaReasoning) {
        fullText += deltaText;
        fullReasoning += deltaReasoning;
        input.onDelta({
          ...(deltaText ? { text: deltaText } : {}),
          ...(deltaReasoning ? { reasoning: deltaReasoning } : {}),
        });
      }
    } catch {
      // Ignore non-JSON SSE keep-alive lines
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let idx = buffer.indexOf('\n');
      while (idx !== -1) {
        consumeLine(buffer.slice(0, idx));
        buffer = buffer.slice(idx + 1);
        idx = buffer.indexOf('\n');
      }
    }
    if (buffer.trim()) consumeLine(buffer);
  } finally {
    reader.releaseLock();
  }

  return { text: fullText, reasoning: fullReasoning };
}

async function streamGeminiGateway(input: {
  messages: Array<{ role: string; content: string }>;
  stream: boolean;
  onDelta: (delta: { text?: string }) => void;
}): Promise<{ text: string }> {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const systemParts = input.messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content.trim())
    .filter(Boolean);
  const systemInstruction = systemParts.join('\n\n') || undefined;

  const conversationLines = input.messages
    .filter((m) => m.role !== 'system')
    .map((m) =>
      m.role === 'assistant' ? `Assistant: ${m.content}` : `User: ${m.content}`
    )
    .join('\n\n');

  if (input.stream) {
    const stream = await ai.interactions.create({
      model: GATEWAY_GEMINI_FALLBACK_MODEL,
      input: conversationLines || 'Hello',
      ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
      stream: true,
      store: false,
    });
    let fullText = '';
    for await (const event of stream) {
      if (
        event.event_type === 'step.delta' &&
        event.delta &&
        event.delta.type === 'text' &&
        event.delta.text
      ) {
        fullText += event.delta.text;
        input.onDelta({ text: event.delta.text });
      }
    }
    return { text: fullText };
  }

  const interaction = await ai.interactions.create({
    model: GATEWAY_GEMINI_FALLBACK_MODEL,
    input: conversationLines || 'Hello',
    ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
    store: false,
  });
  const text = interaction.output_text ?? '';
  if (text) input.onDelta({ text });
  return { text };
}

export function handleLlmGatewayModels(
  req: Request,
  res: Response,
  resolveActor: (req: Request) => GatewayActorIdentity
): void {
  const actor = resolveActor(req);
  const policy = gatewayTierPolicies[actor.tier];
  const models = GATEWAY_MODEL_CATALOG.filter(
    (m) =>
      m.status !== 'disabled' &&
      (actor.tier === 'admin' ||
        policy.allowedModels.includes('*') ||
        policy.allowedModels.includes(m.id))
  );
  res.status(200).json({
    ok: true,
    tier: actor.tier,
    defaultModel: policy.defaultModel,
    orcarouterConfigured: Boolean((process.env.ORCAROUTER_API_KEY ?? '').trim()),
    geminiConfigured: Boolean((process.env.GEMINI_API_KEY ?? '').trim()),
    models,
  });
}

export function handleTierPolicyGet(
  req: Request,
  res: Response,
  resolveActor: (req: Request) => GatewayActorIdentity
): void {
  const actor = resolveActor(req);
  if (actor.tier === 'admin') {
    res.status(200).json({ ok: true, tier: actor.tier, policies: gatewayTierPolicies });
    return;
  }
  res.status(200).json({
    ok: true,
    tier: actor.tier,
    policy: gatewayTierPolicies[actor.tier],
  });
}

export function handleTierPolicyUpdate(req: Request, res: Response): void {
  const body = (req.body ?? {}) as {
    tier?: unknown;
    patch?: Partial<Omit<GatewayTierConfig, 'tier'>>;
  };
  const tier = body.tier;
  if (
    tier !== 'guest' &&
    tier !== 'regular' &&
    tier !== 'vip' &&
    tier !== 'admin'
  ) {
    res.status(400).json({ error: 'Invalid tier. Must be guest, regular, vip, or admin.' });
    return;
  }
  const patch = body.patch;
  if (!patch || typeof patch !== 'object') {
    res.status(400).json({ error: 'Missing policy patch object.' });
    return;
  }
  const current = gatewayTierPolicies[tier];
  gatewayTierPolicies[tier] = {
    ...current,
    ...patch,
    tier,
    rateLimits: { ...current.rateLimits, ...(patch.rateLimits ?? {}) },
    quotas: { ...current.quotas, ...(patch.quotas ?? {}) },
    crawler: { ...current.crawler, ...(patch.crawler ?? {}) },
    fileUploads: { ...current.fileUploads, ...(patch.fileUploads ?? {}) },
    features: { ...current.features, ...(patch.features ?? {}) },
  };
  res.status(200).json({ ok: true, policy: gatewayTierPolicies[tier] });
}

export function handleTierQuotaGet(
  req: Request,
  res: Response,
  resolveActor: (req: Request) => GatewayActorIdentity
): void {
  const actor = resolveActor(req);
  const usage = getGatewaySubjectUsage(actor.subjectId);
  const policy = gatewayTierPolicies[actor.tier];
  res.status(200).json({
    ok: true,
    tier: actor.tier,
    subjectId: actor.subjectId,
    policy,
    usage: {
      dailyMessages: usage.dailyMessages,
      monthlyMessages: usage.monthlyMessages,
      dailyInputTokens: usage.dailyInputTokens,
      dailyOutputTokens: usage.dailyOutputTokens,
    },
  });
}

export async function handleLlmGatewayChat(
  req: Request,
  res: Response,
  resolveActor: (req: Request) => GatewayActorIdentity
): Promise<void> {
  const actor = resolveActor(req);
  const body = (req.body ?? {}) as {
    model?: unknown;
    provider?: unknown;
    messages?: unknown;
    stream?: unknown;
    temperature?: unknown;
    top_p?: unknown;
    max_tokens?: unknown;
    presence_penalty?: unknown;
    frequency_penalty?: unknown;
    mode?: unknown;
  };

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    res.status(400).json({ error: 'Request requires a non-empty messages array.' });
    return;
  }
  if (body.messages.length > 200) {
    res.status(400).json({ error: 'Too many messages in request.' });
    return;
  }

  const sanitizedMessages: Array<{ role: string; content: string }> = [];
  for (const item of body.messages) {
    if (!item || typeof item !== 'object') continue;
    const roleRaw = String((item as { role?: unknown }).role ?? 'user');
    const role =
      roleRaw === 'system' || roleRaw === 'assistant' || roleRaw === 'user'
        ? roleRaw
        : 'user';
    const contentRaw = (item as { content?: unknown }).content;
    const content =
      typeof contentRaw === 'string'
        ? contentRaw.slice(0, 120_000)
        : JSON.stringify(contentRaw ?? '').slice(0, 120_000);
    if (content.trim()) {
      sanitizedMessages.push({ role, content });
    }
  }
  if (sanitizedMessages.length === 0) {
    res.status(400).json({ error: 'No valid message content provided.' });
    return;
  }

  const policy = gatewayTierPolicies[actor.tier];
  const requestedModel =
    typeof body.model === 'string' && body.model.trim()
      ? body.model.trim()
      : policy.defaultModel;
  const providerHint =
    typeof body.provider === 'string' ? body.provider.trim().toLowerCase() : undefined;
  const wantStream = body.stream !== false;
  const temperature =
    typeof body.temperature === 'number' && Number.isFinite(body.temperature)
      ? Math.min(2, Math.max(0, body.temperature))
      : 0.7;
  const topP =
    typeof body.top_p === 'number' && Number.isFinite(body.top_p)
      ? Math.min(1, Math.max(0.05, body.top_p))
      : 0.95;
  const maxTokens =
    typeof body.max_tokens === 'number' && Number.isFinite(body.max_tokens)
      ? Math.min(32_768, Math.max(64, Math.round(body.max_tokens)))
      : 8192;
  const presencePenalty =
    typeof body.presence_penalty === 'number' && Number.isFinite(body.presence_penalty)
      ? Math.min(2, Math.max(-2, body.presence_penalty))
      : 0;
  const frequencyPenalty =
    typeof body.frequency_penalty === 'number' && Number.isFinite(body.frequency_penalty)
      ? Math.min(2, Math.max(-2, body.frequency_penalty))
      : 0;

  const estimatedInputTokens = sanitizedMessages.reduce(
    (sum, m) => sum + gatewayEstimateTokens(m.content),
    0
  );

  const check = checkGatewayTierAccess(actor, requestedModel, estimatedInputTokens);
  if (!check.allowed) {
    res.status(check.httpStatus).json(check.payload);
    return;
  }

  const jobId = `job_${crypto.randomBytes(6).toString('hex')}`;
  const modeLabel =
    typeof body.mode === 'string' && body.mode.trim() ? body.mode.trim() : 'chat';
  const startedAt = Date.now();

  // Bind AbortController ONLY to client disconnect (never a timer!)
  const abortController = new AbortController();
  const onClientClose = () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  };
  req.on('close', onClientClose);

  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let activeStage = 'connecting';
  let activeModel = requestedModel;
  let activeProvider = isOrcaRouterTarget(requestedModel, providerHint)
    ? 'orcarouter'
    : isNvidiaTarget(requestedModel, providerHint)
      ? 'nvidia'
      : 'gemini';
  let activeApiKeySlot = activeProvider === 'orcarouter'
    ? 'orcarouter:server'
    : activeProvider === 'nvidia'
      ? 'nvidia:key-pool'
      : 'gemini:server';
  let activeEndpoint = activeProvider === 'orcarouter'
    ? `${GATEWAY_ORCAROUTER_BASE_URL}/chat/completions`
    : activeProvider === 'nvidia'
      ? `${NVIDIA_API_BASE_URL}/chat/completions`
      : '/api/llm/chat#gemini-interactions';

  if (wantStream) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('X-Accel-Buffering', 'no');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }
    // Emit immediately so a silent upstream thinking phase is never mistaken for a dead connection.
    res.write(gatewaySseFrame('heartbeat', {
      jobId,
      mode: modeLabel,
      stage: activeStage,
      activeModelOrTool: activeModel,
      elapsedMs: 0,
      timestamp: new Date().toISOString(),
    }));
    heartbeatTimer = setInterval(() => {
      if (res.writableEnded || res.destroyed) {
        if (heartbeatTimer) clearInterval(heartbeatTimer);
        return;
      }
      res.write(
        gatewaySseFrame('heartbeat', {
          jobId,
          mode: modeLabel,
          stage: activeStage,
          activeModelOrTool: activeModel,
          elapsedMs: Date.now() - startedAt,
          timestamp: new Date().toISOString(),
        })
      );
    }, GATEWAY_HEARTBEAT_INTERVAL_MS);
  }

  let streamedAnyOutput = false;
  const emitDelta = (delta: { text?: string; reasoning?: string }) => {
    if (delta.text || delta.reasoning) streamedAnyOutput = true;
    activeStage = 'streaming';
    if (wantStream && !res.writableEnded) {
      res.write(gatewaySseFrame('message', delta));
    }
  };

  let finalText = '';
  let finalReasoning = '';
  let fallbackUsed = false;
  const buildDiagnostic = (error: unknown, failingLayer = 'provider') => {
    const message = error instanceof Error ? error.message : String(error ?? 'Unknown provider failure');
    const status =
      error && typeof error === 'object' && 'status' in error
        ? Number((error as { status?: unknown }).status)
        : Number(message.match(/\bHTTP[_ ](\d{3})\b/i)?.[1] ?? 0);
    const masked = message
      .replace(/Bearer\s+[^\s]+/gi, 'Bearer [redacted]')
      .replace(/nvapi-[A-Za-z0-9_-]{8,}/gi, '[redacted-nvidia-key]')
      .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[redacted-google-key]');
    return {
      internalModelId: requestedModel,
      provider: activeProvider,
      apiKeySlot: activeApiKeySlot,
      endpoint: activeEndpoint,
      stage: activeStage,
      failingLayer,
      httpStatus: status > 0 ? status : null,
      elapsedSeconds: Math.max(0, (Date.now() - startedAt) / 1000),
      upstreamError: masked.slice(0, 800),
      fallbackUsed,
    };
  };

  try {
    activeStage = 'generating';
    if (isOrcaRouterTarget(requestedModel, providerHint)) {
      activeProvider = 'orcarouter';
      activeApiKeySlot = 'orcarouter:server';
      activeEndpoint = `${GATEWAY_ORCAROUTER_BASE_URL}/chat/completions`;
      const orcaKey = resolveOrcaRouterApiKey(req);
      if (!orcaKey) {
        throw new Error('ORCAROUTER_API_KEY is not configured on the server.');
      }
      const out = await streamOpenAiCompatibleUpstream({
        url: `${GATEWAY_ORCAROUTER_BASE_URL}/chat/completions`,
        apiKey: orcaKey,
        model: requestedModel,
        messages: sanitizedMessages,
        temperature,
        top_p: topP,
        max_tokens: maxTokens,
        presence_penalty: presencePenalty,
        frequency_penalty: frequencyPenalty,
        stream: wantStream,
        signal: abortController.signal,
        onDelta: emitDelta,
      });
      finalText = out.text;
      finalReasoning = out.reasoning;
    } else if (isNvidiaTarget(requestedModel, providerHint)) {
      activeProvider = 'nvidia';
      activeEndpoint = getDirectModelBinding(requestedModel)?.endpoint ?? `${NVIDIA_API_BASE_URL}/chat/completions`;
      const pool = orderNvidiaKeyPoolByHealth(resolveNvidiaApiKeyPool(), Date.now(), requestedModel);
      if (pool.length === 0) {
        throw new Error('NVIDIA_API_KEY is not configured on the server.');
      }
      let lastErr: unknown;
      let succeeded = false;
      slotLoop: for (const slot of pool) {
        activeApiKeySlot = `nvidia:${slot.label}`;
        let rateLimitAttempt = 0;
        while (true) {
          try {
            const out = await streamOpenAiCompatibleUpstream({
              url: `${NVIDIA_API_BASE_URL}/chat/completions`,
              apiKey: slot.key,
              model: requestedModel,
              messages: sanitizedMessages,
              temperature,
              top_p: topP,
              max_tokens: maxTokens,
              presence_penalty: presencePenalty,
              frequency_penalty: frequencyPenalty,
              stream: wantStream,
              signal: abortController.signal,
              onDelta: emitDelta,
            });
            finalText = out.text;
            finalReasoning = out.reasoning;
            succeeded = true;
            break slotLoop;
          } catch (slotErr) {
            lastErr = slotErr;
            const status = (slotErr as { status?: number })?.status ?? 0;
            if (status === 429) {
              markNvidiaKeyRateLimited(slot.label, Date.now(), requestedModel);
              if (!streamedAnyOutput && rateLimitAttempt < 2) {
                rateLimitAttempt += 1;
                await new Promise((resolve) => setTimeout(resolve, 300 * rateLimitAttempt));
                if (abortController.signal.aborted) throw slotErr;
                continue;
              }
            }
            if (!streamedAnyOutput && isHardTerminalProviderFailure(slotErr)) {
              continue slotLoop;
            }
            throw slotErr;
          }
        }
      }
      if (!succeeded) {
        throw lastErr ?? new Error('NVIDIA provider request failed.');
      }
    } else {
      activeProvider = 'gemini';
      activeApiKeySlot = 'gemini:server';
      activeEndpoint = '/api/llm/chat#gemini-interactions';
      const out = await streamGeminiGateway({
        messages: sanitizedMessages,
        stream: wantStream,
        onDelta: emitDelta,
      });
      finalText = out.text;
    }
  } catch (primaryErr) {
    // Never fall back when the user manually cancelled/disconnected
    if (
      abortController.signal.aborted ||
      (primaryErr instanceof Error && primaryErr.name === 'AbortError')
    ) {
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      req.off('close', onClientClose);
      if (!res.writableEnded) res.end();
      return;
    }

    // Terminal-error-only fallback to Gemini (never triggered by slow thinking)
    const canFallbackToGemini =
      !finalText &&
      !streamedAnyOutput &&
      isHardTerminalProviderFailure(primaryErr) &&
      Boolean((process.env.GEMINI_API_KEY ?? '').trim()) &&
      providerHint !== 'gemini';

    if (canFallbackToGemini) {
      fallbackUsed = true;
      activeModel = GATEWAY_GEMINI_FALLBACK_MODEL;
      activeProvider = 'gemini';
      activeApiKeySlot = 'gemini:server';
      activeEndpoint = '/api/llm/chat#gemini-interactions';
      activeStage = 'fallback-gemini';
      const reason =
        primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
      if (wantStream && !res.writableEnded) {
        res.write(
          gatewaySseFrame('message', {
            fallback: {
              fromModel: requestedModel,
              toModel: GATEWAY_GEMINI_FALLBACK_MODEL,
              reason,
            },
          })
        );
      }
      try {
        const out = await streamGeminiGateway({
          messages: sanitizedMessages,
          stream: wantStream,
          onDelta: emitDelta,
        });
        finalText = out.text;
      } catch (fallbackErr) {
        const diagnostic = buildDiagnostic(fallbackErr, 'gemini-fallback');
        const msg = diagnostic.upstreamError || 'All configured LLM providers failed.';
        console.error('[llm-gateway] provider failure', JSON.stringify(diagnostic));
        if (wantStream && !res.writableEnded) {
          res.write(gatewaySseFrame('error', { error: msg, diagnostic }));
          res.end();
        } else if (!res.headersSent) {
          res.status(502).json({ error: msg, diagnostic });
        }
        if (heartbeatTimer) clearInterval(heartbeatTimer);
        req.off('close', onClientClose);
        return;
      }
    } else {
      const diagnostic = buildDiagnostic(primaryErr);
      const msg = diagnostic.upstreamError || 'LLM provider request failed.';
      console.error('[llm-gateway] provider failure', JSON.stringify(diagnostic));
      if (wantStream && !res.writableEnded) {
        res.write(gatewaySseFrame('error', { error: msg, diagnostic }));
        res.end();
      } else if (!res.headersSent) {
        res.status(502).json({ error: msg, diagnostic });
      }
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      req.off('close', onClientClose);
      return;
    }
  } finally {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    req.off('close', onClientClose);
  }

  // Record server-side usage ledger
  const usage = getGatewaySubjectUsage(actor.subjectId);
  usage.dailyMessages += 1;
  usage.monthlyMessages += 1;
  usage.dailyInputTokens += estimatedInputTokens;
  const outputTokenEstimate = gatewayEstimateTokens(finalText);
  usage.dailyOutputTokens += outputTokenEstimate;
  usage.timestamps.push(Date.now());
  const telemetryModel = fallbackUsed ? activeModel : requestedModel;
  const modelUsageKey = JSON.stringify([activeProvider, activeApiKeySlot, telemetryModel]);
  const modelUsage = gatewayModelUsage.get(modelUsageKey) ?? {
    internalModelId: telemetryModel,
    provider: activeProvider,
    apiKeySlot: activeApiKeySlot,
    requests: 0,
    inputTokens: 0,
    outputTokens: 0,
    updatedAt: 0,
  };
  modelUsage.requests += 1;
  modelUsage.inputTokens += estimatedInputTokens;
  modelUsage.outputTokens += outputTokenEstimate;
  modelUsage.updatedAt = Date.now();
  gatewayModelUsage.set(modelUsageKey, modelUsage);

  if (wantStream) {
    if (!res.writableEnded) {
      res.write('data: [DONE]\n\n');
      res.end();
    }
    return;
  }

  res.status(200).json({
    ok: true,
    jobId,
    model: activeModel,
    fallbackUsed,
    text: finalText,
    ...(finalReasoning ? { reasoning: finalReasoning } : {}),
    elapsedMs: Date.now() - startedAt,
    clientIpHash: crypto
      .createHash('sha256')
      .update(resolveTrustedClientIp(req))
      .digest('hex')
      .slice(0, 12),
  });
}
