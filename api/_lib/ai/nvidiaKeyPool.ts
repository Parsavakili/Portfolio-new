import { type NvidiaModelId } from '../modelConfig';
import { setBoundedMap } from '../boundedMap';
import { enforceBoundedMap, registerMemoryPruner } from '../resourceGuard';
import {
  canAttemptProviderSlot,
  mapNvidiaLabelToBreakerSlot,
  recordProviderSlotFailure,
} from '../traffic/providerBreaker';

export const NVIDIA_API_BASE_URL = 'https://integrate.api.nvidia.com/v1';
export const NVIDIA_STRUCTURED_DATA_BASE_URL =
  'https://ai.api.nvidia.com/v1/structured-data/nvidia';

export type NvidiaApiKeySlotLabel = 'primary' | 'chatbothelper';

export interface NvidiaApiKeySlot {
  label: NvidiaApiKeySlotLabel;
  key: string;
}

const NVIDIA_KEY_COOLDOWN_MS = 90_000;
const nvidiaKeyCooldownUntil = new Map<string, number>();

export interface NvidiaModelUsage {
  internalModelId: NvidiaModelId;
  provider: 'nvidia';
  apiKeySlot: `nvidia:${NvidiaApiKeySlotLabel}`;
  requests: number;
  inputTokensEstimated: number;
  outputTokensEstimated: number;
  updatedAt: number;
}

export const NVIDIA_MODEL_USAGE_MAX_ENTRIES = 128;
export const NVIDIA_MODEL_USAGE_TTL_MS = 24 * 60 * 60 * 1000;
export const nvidiaModelUsage = new Map<string, NvidiaModelUsage>();

registerMemoryPruner('nvidiaKeyPool', () => {
  const now = Date.now();
  const usageCutoff = now - NVIDIA_MODEL_USAGE_TTL_MS;
  return (
    enforceBoundedMap(nvidiaKeyCooldownUntil, 64, (until) => until <= now) +
    enforceBoundedMap(
      nvidiaModelUsage,
      NVIDIA_MODEL_USAGE_MAX_ENTRIES,
      (entry) => entry.updatedAt < usageCutoff
    )
  );
});

export function getNvidiaModelUsageSnapshot(): NvidiaModelUsage[] {
  return [...nvidiaModelUsage.values()].map((entry) => ({ ...entry }));
}

export function resetNvidiaModelUsageForTests(): void {
  nvidiaModelUsage.clear();
}

export function estimateNvidiaTokens(text: string): number {
  const persianChars = (text.match(/[\\u0600-\\u06FF]/g) || []).length;
  return Math.max(1, Math.ceil(persianChars / 2 + (text.length - persianChars) / 4));
}

function nvidiaCooldownKey(label: NvidiaApiKeySlotLabel, modelId = '*'): string {
  return `${modelId}:${label}`;
}

export function resolveChatbothelperApiKey(
  env: Record<string, string | undefined> = process.env
): string {
  const candidates = [
    env.CHATBOTHELPER_API_KEY,
    env.CHATBOTHELPER_API,
    env.Chatbothelper,
    env.CHATBOTHELPER,
    env.NVIDIA_CHATBOTHELPER_API_KEY,
  ];
  for (const val of candidates) {
    const trimmed = (val ?? '').trim();
    if (trimmed) return trimmed;
  }
  return '';
}

export function isChatbothelperKeyConfigured(
  env: Record<string, string | undefined> = process.env
): boolean {
  return Boolean(resolveChatbothelperApiKey(env));
}

export function resolveNvidiaApiKeyPool(
  env: Record<string, string | undefined> = process.env,
  explicitPrimaryKey?: string
): NvidiaApiKeySlot[] {
  const primaryKey = (explicitPrimaryKey ?? env.NVIDIA_API_KEY ?? '').trim();
  const helperKey = resolveChatbothelperApiKey(env);
  const pool: NvidiaApiKeySlot[] = [];
  if (primaryKey) {
    pool.push({ label: 'primary', key: primaryKey });
  }
  if (helperKey && helperKey !== primaryKey) {
    pool.push({ label: 'chatbothelper', key: helperKey });
  }
  return pool;
}

export function markNvidiaKeyRateLimited(
  label: NvidiaApiKeySlotLabel,
  nowMs = Date.now(),
  modelId = '*'
): void {
  setBoundedMap(
    nvidiaKeyCooldownUntil,
    nvidiaCooldownKey(label, modelId),
    nowMs + NVIDIA_KEY_COOLDOWN_MS,
    { maxEntries: 64, isExpired: (until) => until <= nowMs }
  );
  recordProviderSlotFailure(mapNvidiaLabelToBreakerSlot(label), `rate_limited:${modelId}`, nowMs);
}

export function resetNvidiaKeyCooldownsForTests(): void {
  nvidiaKeyCooldownUntil.clear();
}

export function orderNvidiaKeyPoolByHealth(
  pool: NvidiaApiKeySlot[],
  nowMs = Date.now(),
  modelId = '*'
): NvidiaApiKeySlot[] {
  if (pool.length <= 1) return [...pool];
  const healthy: NvidiaApiKeySlot[] = [];
  const cooling: NvidiaApiKeySlot[] = [];
  for (const slot of pool) {
    const until = Math.max(
      nvidiaKeyCooldownUntil.get(nvidiaCooldownKey(slot.label, modelId)) ?? 0,
      nvidiaKeyCooldownUntil.get(nvidiaCooldownKey(slot.label)) ?? 0
    );
    const breakerOpen = !canAttemptProviderSlot(mapNvidiaLabelToBreakerSlot(slot.label), nowMs);
    if (until > nowMs || breakerOpen) {
      cooling.push(slot);
    } else {
      healthy.push(slot);
    }
  }
  return [...healthy, ...cooling];
}

export function isNvidiaRateLimitOrQuotaError(errOrStatus: unknown): boolean {
  if (typeof errOrStatus === 'number') {
    return (
      errOrStatus === 429 ||
      errOrStatus === 402 ||
      errOrStatus === 503 ||
      errOrStatus === 403
    );
  }
  const msg =
    errOrStatus instanceof Error
      ? errOrStatus.message
      : String(errOrStatus ?? '');
  return (
    /\bHTTP_(?:429|402|503)\b/i.test(msg) ||
    /\b(?:429|402)\b/.test(msg) ||
    /rate[- ]?limit|too many requests|quota|credit|limit exceeded|resource_exhausted|overloaded|temporarily unavailable/i.test(
      msg
    )
  );
}
