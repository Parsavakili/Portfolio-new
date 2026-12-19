import type { ProviderBreakerSnapshot } from '../../traffic/providerBreaker';
import { classifyDiscoveredModel } from './classifier';
import {
  DEFAULT_CATALOG_OVERRIDES,
  DISCOVERY_CATEGORIES,
  DISCOVERY_CATEGORY_WEIGHTS,
  DISCOVERY_MAX_EMERGENCY_LLAMA_MODELS,
  DISCOVERY_MAX_MODELS,
  DISCOVERY_MAX_PER_CATEGORY,
  DISCOVERY_NEW_CREATED_WINDOW_MS,
  DISCOVERY_NEW_SEEN_WINDOW_MS,
  evaluateLlamaPolicy,
  FAST_MODEL_RE,
  resolveDefaultAllowLlamaEmergencyFallback,
} from './constants';
import type {
  CatalogOverrides,
  DiscoveredModel,
  DiscoveryProviderId,
  ModelCategory,
  ProviderHealthState,
  RawDiscoveredModel,
} from './types';

export interface RankCatalogContext {
  nowMs?: number;
  overrides?: CatalogOverrides;
  breakers?: ProviderBreakerSnapshot[];
  firstSeenMap?: Record<string, number>;
  includeHidden?: boolean;
  allowLlamaEmergencyFallback?: boolean;
}

function mdClampScore(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

export function resolveProviderHealthFromBreakers(
  provider: DiscoveryProviderId,
  breakers: readonly ProviderBreakerSnapshot[] = []
): ProviderHealthState {
  if (provider === 'nvidia') {
    const slots = breakers.filter((b) => b.slotId.startsWith('nvidia:'));
    if (slots.length === 0) return 'healthy';
    if (slots.every((s) => s.state === 'open')) return 'open';
    if (slots.some((s) => s.state === 'open' || s.state === 'half-open')) return 'degraded';
    return 'healthy';
  }
  const slotId =
    provider === 'gemini'
      ? 'gemini'
      : provider === 'openrouter'
        ? 'orcarouter'
        : provider === 'cloudflare'
          ? 'cloudflare'
          : null;
  if (!slotId) return 'healthy';
  const match = breakers.find((b) => b.slotId === slotId);
  if (!match) return 'healthy';
  if (match.state === 'open') return 'open';
  if (match.state === 'half-open' || match.consecutiveFailures > 0) return 'degraded';
  return 'healthy';
}

export function isDiscoveredModelNew(
  model: RawDiscoveredModel,
  firstSeenAt: number | undefined,
  nowMs: number
): boolean {
  if (
    typeof model.createdAt === 'number' &&
    model.createdAt > 0 &&
    nowMs - model.createdAt <= DISCOVERY_NEW_CREATED_WINDOW_MS
  ) {
    return true;
  }
  if (
    typeof firstSeenAt === 'number' &&
    firstSeenAt > 0 &&
    nowMs - firstSeenAt <= DISCOVERY_NEW_SEEN_WINDOW_MS
  ) {
    return true;
  }
  return false;
}

export function scoreModelForCategory(
  model: RawDiscoveredModel,
  category: ModelCategory,
  meta: {
    primaryCategory: ModelCategory;
    secondaryCategories: ModelCategory[];
    isNew: boolean;
    healthState: ProviderHealthState;
    nowMs: number;
  }
): number {
  const weights = DISCOVERY_CATEGORY_WEIGHTS[category];

  // 1. Recency / newness (0-100)
  let recency = 55;
  if (typeof model.createdAt === 'number' && model.createdAt > 0) {
    const ageDays = Math.max(0, (meta.nowMs - model.createdAt) / (24 * 60 * 60 * 1000));
    recency = ageDays <= 30 ? 96 : ageDays <= 60 ? 86 : ageDays <= 180 ? 70 : 50;
  } else if (meta.isNew) {
    recency = 88;
  }

  // 2. Capability & context length (0-100)
  const ctxScore =
    model.contextLength >= 500_000
      ? 95
      : model.contextLength >= 200_000
        ? 88
        : model.contextLength >= 100_000
          ? 78
          : model.contextLength >= 32_000
            ? 64
            : 48;
  let capability = ctxScore;
  if (meta.primaryCategory === category) capability += 10;
  else if (meta.secondaryCategories.includes(category)) capability += 4;
  else capability -= 18;
  if (category === 'reasoning' && model.supportsReasoning) capability += 10;
  if (category === 'vision' && model.supportsVision) capability += 12;
  if (model.supportsTools) capability += 3;
  capability += Math.min(12, model.curatedPriority ?? 0);

  // 3. Speed / lightweight bias (0-100)
  let speed = 58;
  if (typeof model.avgLatencyMs === 'number' && model.avgLatencyMs > 0) {
    speed =
      model.avgLatencyMs <= 450
        ? 98
        : model.avgLatencyMs <= 800
          ? 85
          : model.avgLatencyMs <= 1400
            ? 68
            : 45;
  } else if (FAST_MODEL_RE.test(`${model.id} ${model.displayName}`)) {
    speed = 88;
  } else if (/ultra|400b|120b|r1|o3|pro/i.test(model.id)) {
    speed = 42;
  }

  // 4. Live circuit-breaker health (0-100)
  const health =
    meta.healthState === 'healthy'
      ? 100
      : meta.healthState === 'degraded'
        ? 55
        : meta.healthState === 'open'
          ? 5
          : 40;

  let total =
    recency * weights.recency +
    Math.min(100, Math.max(0, capability)) * weights.capability +
    speed * weights.speed +
    health * weights.health;

  if (meta.healthState === 'open') {
    total = Math.min(total, 25);
  }
  return mdClampScore(total);
}

export function rankDiscoveredModels(
  rawModels: readonly RawDiscoveredModel[],
  ctx: RankCatalogContext = {}
): {
  models: DiscoveredModel[];
  emergencyFallbackModels: DiscoveredModel[];
  byCategory: Record<ModelCategory, DiscoveredModel[]>;
  recommendedByCategory: Record<ModelCategory, string | null>;
} {
  const nowMs = ctx.nowMs ?? Date.now();
  const overrides = ctx.overrides ?? DEFAULT_CATALOG_OVERRIDES;
  const allowEmergency =
    ctx.allowLlamaEmergencyFallback ??
    overrides.allowLlamaEmergencyFallback ??
    resolveDefaultAllowLlamaEmergencyFallback();
  const pinnedSet = new Set(overrides.pinnedIds);
  const hiddenSet = new Set(overrides.hiddenIds);
  const breakers = ctx.breakers ?? [];
  const firstSeenMap = ctx.firstSeenMap ?? {};

  const primaryModels: DiscoveredModel[] = [];
  const emergencyModels: DiscoveredModel[] = [];

  for (const raw of rawModels) {
    const llamaDecision = evaluateLlamaPolicy(raw.id, raw.displayName, allowEmergency);
    if (llamaDecision === 'drop-llama') continue;
    const isEmergencyFallback = llamaDecision === 'allow-emergency';
    const hidden = hiddenSet.has(raw.id);
    if (hidden && !ctx.includeHidden) continue;

    const pinned = isEmergencyFallback ? false : pinnedSet.has(raw.id);
    const classified = classifyDiscoveredModel(raw, overrides);
    const healthState = resolveProviderHealthFromBreakers(raw.provider, breakers);
    const firstSeenAt = firstSeenMap[raw.id];
    const isNew = isDiscoveredModelNew(raw, firstSeenAt, nowMs);

    const scores = {} as Record<ModelCategory, number>;
    for (const cat of DISCOVERY_CATEGORIES) {
      const baseScore = scoreModelForCategory(raw, cat, {
        primaryCategory: classified.primaryCategory,
        secondaryCategories: classified.secondaryCategories,
        isNew,
        healthState,
        nowMs,
      });
      if (isEmergencyFallback) {
        const capped = Math.min(10, Math.max(1, Math.round(baseScore / 10)));
        scores[cat] = healthState === 'open' ? Math.min(capped, 3) : capped;
      } else {
        scores[cat] = baseScore;
      }
    }

    const enrichedModel: DiscoveredModel = {
      ...raw,
      ...classified,
      ...(isEmergencyFallback ? { isEmergencyFallback: true } : {}),
      scores,
      overallScore: scores[classified.primaryCategory],
      isNew,
      firstSeenAt,
      pinned,
      hidden,
      healthState,
    };

    if (isEmergencyFallback) {
      emergencyModels.push(enrichedModel);
    } else {
      primaryModels.push(enrichedModel);
    }
  }

  const compareFor = (category: ModelCategory) => (a: DiscoveredModel, b: DiscoveredModel) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (a.healthState === 'open' && b.healthState !== 'open') return 1;
    if (b.healthState === 'open' && a.healthState !== 'open') return -1;
    const diff = b.scores[category] - a.scores[category];
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  };

  primaryModels.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (a.healthState === 'open' && b.healthState !== 'open') return 1;
    if (b.healthState === 'open' && a.healthState !== 'open') return -1;
    const diff = b.overallScore - a.overallScore;
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });

  emergencyModels.sort((a, b) => {
    if (a.healthState === 'open' && b.healthState !== 'open') return 1;
    if (b.healthState === 'open' && a.healthState !== 'open') return -1;
    const diff = b.overallScore - a.overallScore;
    if (diff !== 0) return diff;
    const ctxDiff = b.contextLength - a.contextLength;
    if (ctxDiff !== 0) return ctxDiff;
    return a.id.localeCompare(b.id);
  });

  const cappedModels = primaryModels.slice(0, DISCOVERY_MAX_MODELS);
  const remainingBudget = Math.max(0, DISCOVERY_MAX_MODELS - cappedModels.length);
  const cappedEmergency = emergencyModels.slice(
    0,
    Math.min(DISCOVERY_MAX_EMERGENCY_LLAMA_MODELS, remainingBudget)
  );

  const byCategory: Record<ModelCategory, DiscoveredModel[]> = {
    fast: [],
    coding: [],
    reasoning: [],
    vision: [],
    general: [],
  };
  const recommendedByCategory: Record<ModelCategory, string | null> = {
    fast: null,
    coding: null,
    reasoning: null,
    vision: null,
    general: null,
  };

  for (const cat of DISCOVERY_CATEGORIES) {
    let matches = cappedModels
      .filter((m) => m.primaryCategory === cat || m.secondaryCategories.includes(cat))
      .sort(compareFor(cat))
      .slice(0, DISCOVERY_MAX_PER_CATEGORY);
    if (matches.length === 0 && cappedModels.length > 0) {
      const pool = cappedModels.filter((m) => !m.hidden && !m.isEmergencyFallback);
      const preferred =
        cat === 'vision' && pool.some((m) => m.supportsVision)
          ? pool.filter((m) => m.supportsVision)
          : pool;
      matches = (preferred.length > 0 ? preferred : cappedModels)
        .slice()
        .sort(compareFor(cat))
        .slice(0, 5);
    }
    byCategory[cat] = matches;
    const bestPublic = matches.find((m) => !m.hidden && m.healthState !== 'open') ?? matches[0];
    recommendedByCategory[cat] = bestPublic ? bestPublic.id : null;
  }

  return {
    models: cappedModels,
    emergencyFallbackModels: cappedEmergency,
    byCategory,
    recommendedByCategory,
  };
}
