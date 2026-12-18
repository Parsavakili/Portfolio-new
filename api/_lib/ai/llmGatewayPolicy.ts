import type { Request, Response } from 'express';
import {
  type GatewayActorIdentity,
  type GatewayTier,
  type GatewayTierConfig,
} from './llmGatewayTypes';
import {
  GATEWAY_MODEL_CATALOG,
  gatewayTierPolicies,
} from './llmGatewayCatalog';
import { setBoundedMap } from '../boundedMap';
import { enforceBoundedMap, registerMemoryPruner } from '../resourceGuard';

export interface GatewaySubjectLedger {
  dayKey: string;
  monthKey: string;
  dailyMessages: number;
  monthlyMessages: number;
  dailyInputTokens: number;
  dailyOutputTokens: number;
  timestamps: number[];
}

const GATEWAY_USAGE_MAX_SUBJECTS = 1500;
const gatewayUsageStore = new Map<string, GatewaySubjectLedger>();

registerMemoryPruner('gatewayUsageStore', () => {
  const cutoff24h = Date.now() - 86_400_000;
  const prunedSubjects = enforceBoundedMap(
    gatewayUsageStore,
    GATEWAY_USAGE_MAX_SUBJECTS,
    (ledger) => ledger.timestamps.every((t) => t < cutoff24h) && ledger.dailyMessages === 0
  );
  return prunedSubjects;
});

export function getGatewaySubjectUsage(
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
    setBoundedMap(gatewayUsageStore, subjectId, fresh, {
      maxEntries: GATEWAY_USAGE_MAX_SUBJECTS,
      isExpired: (ledger) => ledger.timestamps.every((t) => t < cutoff24h) && ledger.dailyMessages === 0,
    });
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

export function gatewayEstimateTokens(text: string): number {
  if (!text) return 0;
  const persianChars = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const rest = Math.max(0, text.length - persianChars);
  return Math.max(1, Math.ceil(persianChars / 1.9 + rest / 3.8));
}

export function gatewaySseFrame(eventName: string, data: unknown): string {
  const payload = typeof data === 'string' ? data : JSON.stringify(data);
  return `event: ${eventName}\ndata: ${payload}\n\n`;
}

export function isHardTerminalProviderFailure(error: unknown): boolean {
  const status =
    error && typeof error === 'object' && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : Number(String(error ?? '').match(/\bHTTP[_ ](\d{3})\b/i)?.[1] ?? 0);
  const message = error instanceof Error ? error.message : String(error ?? '');
  return status === 429 || status === 402 || (status >= 500 && status <= 599) ||
    /quota exhausted|resource_exhausted|insufficient credits|credit limit/i.test(message);
}

export function resolveOrcaRouterApiKey(req: Request): string {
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

export function isOrcaRouterTarget(modelId: string, providerHint?: string): boolean {
  if (providerHint === 'orcarouter') return true;
  return (
    modelId === 'orcarouter/free' ||
    modelId === 'deepseek/deepseek-v4.1-flash-1214-free' ||
    modelId === 'z-ai/glm-5.3-flash-free' ||
    modelId.startsWith('orcarouter/') ||
    modelId.endsWith('-free')
  );
}

export function isNvidiaTarget(modelId: string, providerHint?: string): boolean {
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

export function checkGatewayTierAccess(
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
