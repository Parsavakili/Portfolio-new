export type TrafficMode = 'normal' | 'high-traffic' | 'ai-maintenance';
export type TrafficTier = 'P0' | 'P1' | 'P2';

export interface BlockedIdentifierEntry {
  id: string;
  expiresAt: number;
  createdAt: number;
  reason?: string;
}

export interface TrafficPolicy {
  mode: TrafficMode;
  maintenanceMessageFa: string;
  maintenanceMessageEn: string;
  maxAiStreams: number;
  maxAiQueue: number;
  aiQueueTimeoutSec: number;
  maxCrawls: number;
  maxCrawlQueue: number;
  crawlQueueTimeoutSec: number;
  guestMaxConcurrentStreams: number;
  guestLightRpm: number;
  guestHeavyRpm: number;
  guestDailyHeavyLimit: number;
  guestCrawlRpm: number;
  userMaxConcurrentStreams: number;
  userLightRpm: number;
  userHeavyRpm: number;
  userDailyHeavyLimit: number;
  userCrawlRpm: number;
  ramShedPercent: number;
  eventLoopLagShedMs: number;
  publicCacheTtlSec: number;
  vipIdentifiers: string[];
  blockedIdentifiers: BlockedIdentifierEntry[];
  updatedAt: string;
  updatedBy: string;
}

export interface TrafficPolicyValidationResult {
  ok: boolean;
  policy: TrafficPolicy;
  errors: string[];
}

export const TRAFFIC_POLICY_MAX_LIST_ENTRIES = 200;

export const TRAFFIC_POLICY_BOUNDS = {
  maxAiStreams: { min: 1, max: 8 },
  maxAiQueue: { min: 0, max: 50 },
  aiQueueTimeoutSec: { min: 5, max: 90 },
  maxCrawls: { min: 1, max: 3 },
  maxCrawlQueue: { min: 0, max: 15 },
  crawlQueueTimeoutSec: { min: 5, max: 60 },
  guestMaxConcurrentStreams: { min: 1, max: 4 },
  guestLightRpm: { min: 1, max: 120 },
  guestHeavyRpm: { min: 1, max: 60 },
  guestDailyHeavyLimit: { min: 1, max: 500 },
  guestCrawlRpm: { min: 1, max: 30 },
  userMaxConcurrentStreams: { min: 1, max: 6 },
  userLightRpm: { min: 1, max: 240 },
  userHeavyRpm: { min: 1, max: 120 },
  userDailyHeavyLimit: { min: 1, max: 2000 },
  userCrawlRpm: { min: 1, max: 60 },
  ramShedPercent: { min: 55, max: 95 },
  eventLoopLagShedMs: { min: 50, max: 2000 },
  publicCacheTtlSec: { min: 0, max: 600 },
} as const;

export const DEFAULT_TRAFFIC_MAINTENANCE_FA =
  'دستیار هوش مصنوعی و خزنده وب موقتاً برای به‌روزرسانی و نگهداری متوقف شده‌اند. سایر بخش‌های سایت (نمونه‌کارها، وبلاگ و فروشگاه) همچنان در دسترس هستند.';

export const DEFAULT_TRAFFIC_MAINTENANCE_EN =
  'The AI assistant and web crawler are temporarily paused for maintenance. All other sections (portfolio, blog, and shop) remain online.';

function tpClampInt(
  raw: unknown,
  fallback: number,
  min: number,
  max: number
): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function tpSanitizeIdentifier(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\r\n\t\s]+/g, '')
    .slice(0, 128);
}

export function buildDefaultTrafficPolicy(
  env: Record<string, string | undefined> = process.env
): TrafficPolicy {
  const envMaxStreams = tpClampInt(
    env.MAX_CONCURRENT_AI_STREAMS,
    4,
    TRAFFIC_POLICY_BOUNDS.maxAiStreams.min,
    TRAFFIC_POLICY_BOUNDS.maxAiStreams.max
  );
  const envMaxCrawls = tpClampInt(
    env.MAX_CONCURRENT_CRAWLS,
    1,
    TRAFFIC_POLICY_BOUNDS.maxCrawls.min,
    TRAFFIC_POLICY_BOUNDS.maxCrawls.max
  );
  const envMaxAiQueue = tpClampInt(
    env.MAX_AI_QUEUE,
    20,
    TRAFFIC_POLICY_BOUNDS.maxAiQueue.min,
    TRAFFIC_POLICY_BOUNDS.maxAiQueue.max
  );
  const envModeRaw = (env.TRAFFIC_MODE || '').trim().toLowerCase();
  const mode: TrafficMode =
    envModeRaw === 'high-traffic' || envModeRaw === 'ai-maintenance'
      ? envModeRaw
      : 'normal';

  return {
    mode,
    maintenanceMessageFa: DEFAULT_TRAFFIC_MAINTENANCE_FA,
    maintenanceMessageEn: DEFAULT_TRAFFIC_MAINTENANCE_EN,
    maxAiStreams: envMaxStreams,
    maxAiQueue: envMaxAiQueue,
    aiQueueTimeoutSec: 30,
    maxCrawls: envMaxCrawls,
    maxCrawlQueue: 5,
    crawlQueueTimeoutSec: 25,
    guestMaxConcurrentStreams: 1,
    guestLightRpm: 12,
    guestHeavyRpm: 4,
    guestDailyHeavyLimit: 30,
    guestCrawlRpm: 2,
    userMaxConcurrentStreams: 2,
    userLightRpm: 25,
    userHeavyRpm: 10,
    userDailyHeavyLimit: 100,
    userCrawlRpm: 5,
    ramShedPercent: 82,
    eventLoopLagShedMs: 150,
    publicCacheTtlSec: 60,
    vipIdentifiers: [],
    blockedIdentifiers: [],
    updatedAt: new Date().toISOString(),
    updatedBy: 'system',
  };
}

export function getTrafficModePresetPatch(mode: TrafficMode): Partial<TrafficPolicy> {
  if (mode === 'high-traffic') {
    return {
      mode: 'high-traffic',
      maxAiStreams: 3,
      maxAiQueue: 30,
      aiQueueTimeoutSec: 35,
      maxCrawls: 1,
      maxCrawlQueue: 3,
      crawlQueueTimeoutSec: 20,
      guestMaxConcurrentStreams: 1,
      guestLightRpm: 8,
      guestHeavyRpm: 2,
      guestDailyHeavyLimit: 15,
      guestCrawlRpm: 1,
      userMaxConcurrentStreams: 2,
      userLightRpm: 20,
      userHeavyRpm: 8,
      userDailyHeavyLimit: 80,
      userCrawlRpm: 3,
      ramShedPercent: 78,
      eventLoopLagShedMs: 130,
      publicCacheTtlSec: 120,
    };
  }
  if (mode === 'ai-maintenance') {
    return {
      mode: 'ai-maintenance',
    };
  }
  const defaults = buildDefaultTrafficPolicy({});
  return {
    mode: 'normal',
    maxAiStreams: defaults.maxAiStreams,
    maxAiQueue: defaults.maxAiQueue,
    aiQueueTimeoutSec: defaults.aiQueueTimeoutSec,
    maxCrawls: defaults.maxCrawls,
    maxCrawlQueue: defaults.maxCrawlQueue,
    crawlQueueTimeoutSec: defaults.crawlQueueTimeoutSec,
    guestMaxConcurrentStreams: defaults.guestMaxConcurrentStreams,
    guestLightRpm: defaults.guestLightRpm,
    guestHeavyRpm: defaults.guestHeavyRpm,
    guestDailyHeavyLimit: defaults.guestDailyHeavyLimit,
    guestCrawlRpm: defaults.guestCrawlRpm,
    userMaxConcurrentStreams: defaults.userMaxConcurrentStreams,
    userLightRpm: defaults.userLightRpm,
    userHeavyRpm: defaults.userHeavyRpm,
    userDailyHeavyLimit: defaults.userDailyHeavyLimit,
    userCrawlRpm: defaults.userCrawlRpm,
    ramShedPercent: defaults.ramShedPercent,
    eventLoopLagShedMs: defaults.eventLoopLagShedMs,
    publicCacheTtlSec: defaults.publicCacheTtlSec,
  };
}

export function pruneExpiredBlockedIdentifiers(
  entries: readonly BlockedIdentifierEntry[],
  nowMs: number = Date.now()
): BlockedIdentifierEntry[] {
  const dedup = new Map<string, BlockedIdentifierEntry>();
  for (const item of entries) {
    if (!item || typeof item !== 'object') continue;
    const id = tpSanitizeIdentifier(item.id);
    if (!id) continue;
    const expiresAt = Number(item.expiresAt);
    if (!Number.isFinite(expiresAt) || expiresAt <= nowMs) continue;
    const createdAt =
      typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
        ? item.createdAt
        : nowMs;
    const reason =
      typeof item.reason === 'string' && item.reason.trim()
        ? item.reason.trim().slice(0, 160)
        : undefined;
    dedup.set(id, {
      id,
      expiresAt,
      createdAt,
      ...(reason ? { reason } : {}),
    });
  }
  return Array.from(dedup.values()).slice(0, TRAFFIC_POLICY_MAX_LIST_ENTRIES);
}

export function validateAndNormalizeTrafficPolicy(
  input: unknown,
  base: TrafficPolicy = getActiveTrafficPolicy(),
  opts?: { updatedBy?: string; nowMs?: number; strict?: boolean }
): TrafficPolicyValidationResult {
  const nowMs = opts?.nowMs ?? Date.now();
  const errors: string[] = [];

  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {
      ok: false,
      policy: base,
      errors: ['Traffic policy payload must be a JSON object.'],
    };
  }

  const raw = input as Record<string, unknown>;
  let mode: TrafficMode = base.mode;
  if ('mode' in raw && raw.mode !== undefined) {
    if (
      raw.mode === 'normal' ||
      raw.mode === 'high-traffic' ||
      raw.mode === 'ai-maintenance'
    ) {
      mode = raw.mode;
    } else {
      errors.push('mode must be one of: normal, high-traffic, ai-maintenance.');
    }
  }

  const validateNumericField = <K extends keyof typeof TRAFFIC_POLICY_BOUNDS>(
    key: K
  ): number => {
    const bounds = TRAFFIC_POLICY_BOUNDS[key];
    if (!(key in raw) || raw[key] === undefined) {
      return base[key];
    }
    const num = Number(raw[key]);
    if (!Number.isFinite(num)) {
      errors.push(`${key} must be a valid number.`);
      return base[key];
    }
    const rounded = Math.round(num);
    if (opts?.strict && (rounded < bounds.min || rounded > bounds.max)) {
      errors.push(`${key} must be between ${bounds.min} and ${bounds.max}.`);
    }
    return Math.min(bounds.max, Math.max(bounds.min, rounded));
  };

  const maintenanceMessageFa =
    typeof raw.maintenanceMessageFa === 'string' && raw.maintenanceMessageFa.trim()
      ? raw.maintenanceMessageFa.trim().slice(0, 320)
      : base.maintenanceMessageFa || DEFAULT_TRAFFIC_MAINTENANCE_FA;

  const maintenanceMessageEn =
    typeof raw.maintenanceMessageEn === 'string' && raw.maintenanceMessageEn.trim()
      ? raw.maintenanceMessageEn.trim().slice(0, 320)
      : base.maintenanceMessageEn || DEFAULT_TRAFFIC_MAINTENANCE_EN;

  let vipIdentifiers = base.vipIdentifiers;
  if ('vipIdentifiers' in raw && raw.vipIdentifiers !== undefined) {
    if (!Array.isArray(raw.vipIdentifiers)) {
      errors.push('vipIdentifiers must be an array of strings.');
    } else {
      const seen = new Set<string>();
      for (const entry of raw.vipIdentifiers) {
        const clean = tpSanitizeIdentifier(entry);
        if (clean) seen.add(clean);
        if (seen.size >= TRAFFIC_POLICY_MAX_LIST_ENTRIES) break;
      }
      vipIdentifiers = Array.from(seen);
    }
  }

  let blockedIdentifiers = pruneExpiredBlockedIdentifiers(base.blockedIdentifiers, nowMs);
  if ('blockedIdentifiers' in raw && raw.blockedIdentifiers !== undefined) {
    if (!Array.isArray(raw.blockedIdentifiers)) {
      errors.push('blockedIdentifiers must be an array.');
    } else {
      blockedIdentifiers = pruneExpiredBlockedIdentifiers(
        raw.blockedIdentifiers as BlockedIdentifierEntry[],
        nowMs
      );
    }
  }

  const normalized: TrafficPolicy = {
    mode,
    maintenanceMessageFa,
    maintenanceMessageEn,
    maxAiStreams: validateNumericField('maxAiStreams'),
    maxAiQueue: validateNumericField('maxAiQueue'),
    aiQueueTimeoutSec: validateNumericField('aiQueueTimeoutSec'),
    maxCrawls: validateNumericField('maxCrawls'),
    maxCrawlQueue: validateNumericField('maxCrawlQueue'),
    crawlQueueTimeoutSec: validateNumericField('crawlQueueTimeoutSec'),
    guestMaxConcurrentStreams: validateNumericField('guestMaxConcurrentStreams'),
    guestLightRpm: validateNumericField('guestLightRpm'),
    guestHeavyRpm: validateNumericField('guestHeavyRpm'),
    guestDailyHeavyLimit: validateNumericField('guestDailyHeavyLimit'),
    guestCrawlRpm: validateNumericField('guestCrawlRpm'),
    userMaxConcurrentStreams: validateNumericField('userMaxConcurrentStreams'),
    userLightRpm: validateNumericField('userLightRpm'),
    userHeavyRpm: validateNumericField('userHeavyRpm'),
    userDailyHeavyLimit: validateNumericField('userDailyHeavyLimit'),
    userCrawlRpm: validateNumericField('userCrawlRpm'),
    ramShedPercent: validateNumericField('ramShedPercent'),
    eventLoopLagShedMs: validateNumericField('eventLoopLagShedMs'),
    publicCacheTtlSec: validateNumericField('publicCacheTtlSec'),
    vipIdentifiers,
    blockedIdentifiers,
    updatedAt: new Date(nowMs).toISOString(),
    updatedBy:
      opts?.updatedBy ??
      (typeof raw.updatedBy === 'string' && raw.updatedBy.trim()
        ? raw.updatedBy.trim().slice(0, 64)
        : base.updatedBy || 'admin'),
  };

  return {
    ok: errors.length === 0,
    policy: normalized,
    errors,
  };
}

let tpActivePolicy: TrafficPolicy = buildDefaultTrafficPolicy();

export function getActiveTrafficPolicy(nowMs: number = Date.now()): TrafficPolicy {
  if (tpActivePolicy.blockedIdentifiers.some((b) => b.expiresAt <= nowMs)) {
    tpActivePolicy = {
      ...tpActivePolicy,
      blockedIdentifiers: pruneExpiredBlockedIdentifiers(
        tpActivePolicy.blockedIdentifiers,
        nowMs
      ),
    };
  }
  return tpActivePolicy;
}

export function setActiveTrafficPolicy(
  next: Partial<TrafficPolicy>,
  opts?: { updatedBy?: string; nowMs?: number }
): TrafficPolicy {
  const result = validateAndNormalizeTrafficPolicy(next, tpActivePolicy, {
    updatedBy: opts?.updatedBy,
    nowMs: opts?.nowMs,
    strict: false,
  });
  tpActivePolicy = result.policy;
  return tpActivePolicy;
}

export function resetActiveTrafficPolicyForTests(
  env: Record<string, string | undefined> = process.env
): TrafficPolicy {
  tpActivePolicy = buildDefaultTrafficPolicy(env);
  return tpActivePolicy;
}

// ---- Durable Persistence & Session Secret Bridges (Firestore) --------------

export interface TrafficPolicyPersistenceBridge {
  savePolicy: (policy: TrafficPolicy) => Promise<{ ok: boolean; error?: string }>;
  loadPolicy?: () => TrafficPolicy | null;
}

let tpPersistenceBridge: TrafficPolicyPersistenceBridge | null = null;
let tpSessionSecretProvider: (() => string | null) | null = null;

export function registerTrafficPolicyPersistence(
  bridge: TrafficPolicyPersistenceBridge | null
): void {
  tpPersistenceBridge = bridge;
}

export async function persistActiveTrafficPolicy(
  policy: TrafficPolicy = getActiveTrafficPolicy()
): Promise<{ persisted: boolean; storage: 'firestore' | 'memory'; error?: string }> {
  if (!tpPersistenceBridge) {
    return { persisted: false, storage: 'memory' };
  }
  try {
    const res = await tpPersistenceBridge.savePolicy(policy);
    return {
      persisted: res.ok,
      storage: res.ok ? 'firestore' : 'memory',
      ...(res.error ? { error: res.error } : {}),
    };
  } catch (err) {
    return {
      persisted: false,
      storage: 'memory',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function hydrateTrafficPolicyFromRawJson(rawJson: unknown): boolean {
  if (typeof rawJson !== 'string' || !rawJson.trim()) return false;
  try {
    const parsed = JSON.parse(rawJson) as unknown;
    const validated = validateAndNormalizeTrafficPolicy(
      parsed,
      buildDefaultTrafficPolicy(),
      { strict: false }
    );
    tpActivePolicy = validated.policy;
    return true;
  } catch {
    return false;
  }
}

export function registerTrafficSessionSecretProvider(
  provider: (() => string | null) | null
): void {
  tpSessionSecretProvider = provider;
}

export function resolveTrafficSessionSecrets(): string[] {
  const secrets: string[] = [];
  const envSecret = (process.env.SESSION_SECRET || '').trim();
  if (envSecret) secrets.push(envSecret);
  if (tpSessionSecretProvider) {
    try {
      const storeSecret = (tpSessionSecretProvider() || '').trim();
      if (storeSecret && !secrets.includes(storeSecret)) {
        secrets.push(storeSecret);
      }
    } catch {
      // Ignore provider read errors
    }
  }
  return secrets;
}
