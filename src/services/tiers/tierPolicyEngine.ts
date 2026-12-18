/**
 * User Tiers, RBAC & Quota Enforcement Engine
 *
 * Live-configurable policy store with clean Adapter Pattern (`localStorage`
 * out-of-the-box in browsers, in-memory in Node/SSR/tests, swappable to
 * PostgreSQL/Supabase/Firebase).
 *
 * Supports 4 tiers (`guest`, `regular`, `vip`, `admin`) and 4 Staff RBAC roles
 * (`super_admin`, `admin`, `editor`, `moderator`).
 */

export type UserTier = 'guest' | 'regular' | 'vip' | 'admin';

export type StaffRole = 'super_admin' | 'admin' | 'editor' | 'moderator';

export interface StaffRolePermissions {
  managePolicies: boolean;
  manageModels: boolean;
  manageUsers: boolean;
  moderateContent: boolean;
  editContent: boolean;
  viewTelemetry: boolean;
  bypassQuotas: boolean;
}

export const STAFF_RBAC_MATRIX: Readonly<Record<StaffRole, StaffRolePermissions>> =
  {
    super_admin: {
      managePolicies: true,
      manageModels: true,
      manageUsers: true,
      moderateContent: true,
      editContent: true,
      viewTelemetry: true,
      bypassQuotas: true,
    },
    admin: {
      managePolicies: true,
      manageModels: true,
      manageUsers: true,
      moderateContent: true,
      editContent: true,
      viewTelemetry: true,
      bypassQuotas: true,
    },
    editor: {
      managePolicies: false,
      manageModels: false,
      manageUsers: false,
      moderateContent: false,
      editContent: true,
      viewTelemetry: true,
      bypassQuotas: false,
    },
    moderator: {
      managePolicies: false,
      manageModels: false,
      manageUsers: false,
      moderateContent: true,
      editContent: false,
      viewTelemetry: true,
      bypassQuotas: false,
    },
  };

export type StaffPermissionKey = keyof StaffRolePermissions;

export function hasStaffPermission(
  role: StaffRole | null | undefined,
  permission: StaffPermissionKey
): boolean {
  if (!role) return false;
  return Boolean(STAFF_RBAC_MATRIX[role]?.[permission]);
}

export interface TierRateLimits {
  /** Requests per minute (`null` = unlimited) */
  rpm: number | null;
  /** Requests per hour (`null` = unlimited) */
  rph: number | null;
  /** Requests per day (`null` = unlimited) */
  rpd: number | null;
}

export interface TierQuotaCaps {
  /** Max messages per browser session (`null` = unlimited) */
  sessionMessages: number | null;
  /** Max messages per day (`null` = unlimited) */
  dailyMessages: number | null;
  /** Max messages per calendar month (`null` = unlimited) */
  monthlyMessages: number | null;
  /** Max input tokens per day (`null` = unlimited) */
  dailyInputTokens: number | null;
  /** Max output tokens per day (`null` = unlimited) */
  dailyOutputTokens: number | null;
  /** Max input tokens per month (`null` = unlimited) */
  monthlyInputTokens: number | null;
  /** Max output tokens per month (`null` = unlimited) */
  monthlyOutputTokens: number | null;
}

export interface TierCrawlerPolicy {
  allowed: boolean;
  singlePageOnly: boolean;
  maxDepth: number;
  maxPages: number;
  dailyCrawls: number | null;
  maxContextTokensFromCrawl: number;
  jsRendering: boolean;
  relevanceSpider: boolean;
}

export interface TierFileUploadPolicy {
  enabled: boolean;
  allowedMimeTypes: string[];
  maxFileSizeMb: number;
  maxFilesPerMessage: number;
}

export interface TierFeatureFlags {
  permanentHistory: boolean;
  integrations: boolean;
  coreSkills: boolean;
  fullSkills: boolean;
  longTermMemory: boolean;
  advancedExports: boolean;
  priorityStreaming: boolean;
  symphonyMode: boolean;
  autonomousAgentMode: boolean;
  academicWriterMode: boolean;
  smartOrchestratorMode: boolean;
  cuoptSkills: boolean;
  customSystemPrompt: boolean;
}

export interface TierPolicy {
  tier: UserTier;
  labelEn: string;
  labelFa: string;
  rateLimits: TierRateLimits;
  quotas: TierQuotaCaps;
  /** Allowed model IDs or `['*']` for all active models */
  allowedModels: string[];
  defaultModel: string;
  maxContextTurns: number;
  crawler: TierCrawlerPolicy;
  fileUploads: TierFileUploadPolicy;
  features: TierFeatureFlags;
}

export type TierPolicyBundle = Record<UserTier, TierPolicy>;

export const FREE_TIER_MODEL_IDS: readonly string[] = [
  'orcarouter/free',
  'deepseek/deepseek-v4.1-flash-1214-free',
  'z-ai/glm-5.3-flash-free',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'nvidia/nemotron-3.5-bolt-e4b',
  'z-ai/glm-5.3-flash',
];

export const REGULAR_TIER_MODEL_IDS: readonly string[] = [
  ...FREE_TIER_MODEL_IDS,
  'smart-orchestrator',
  'nvidia/nemotron-3.5-lightning-30b-a3b',
  'minimaxai/minimax-m3.1-flash',
  'nvidia/nemotron-3.5-decision-8b',
  'perplexity-ai/pplx-decider-v1.3',
];

export const DEFAULT_TIER_POLICIES: TierPolicyBundle = {
  guest: {
    tier: 'guest',
    labelEn: 'Guest (Unauthenticated)',
    labelFa: 'مهمان (بدون ورود)',
    rateLimits: { rpm: 6, rph: 20, rpd: 25 },
    quotas: {
      sessionMessages: 10,
      dailyMessages: 15,
      monthlyMessages: 60,
      dailyInputTokens: 25_000,
      dailyOutputTokens: 25_000,
      monthlyInputTokens: 120_000,
      monthlyOutputTokens: 120_000,
    },
    allowedModels: [...FREE_TIER_MODEL_IDS],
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
      coreSkills: false,
      fullSkills: false,
      longTermMemory: false,
      advancedExports: false,
      priorityStreaming: false,
      symphonyMode: false,
      autonomousAgentMode: false,
      academicWriterMode: false,
      smartOrchestratorMode: false,
      cuoptSkills: false,
      customSystemPrompt: false,
    },
  },
  regular: {
    tier: 'regular',
    labelEn: 'Regular (Authenticated Free)',
    labelFa: 'کاربر عادی (رایگان)',
    rateLimits: { rpm: 15, rph: 90, rpd: 200 },
    quotas: {
      sessionMessages: null,
      dailyMessages: 80,
      monthlyMessages: 1_500,
      dailyInputTokens: 200_000,
      dailyOutputTokens: 150_000,
      monthlyInputTokens: 3_500_000,
      monthlyOutputTokens: 2_500_000,
    },
    allowedModels: [...REGULAR_TIER_MODEL_IDS],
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
      coreSkills: true,
      fullSkills: false,
      longTermMemory: false,
      advancedExports: false,
      priorityStreaming: false,
      symphonyMode: false,
      autonomousAgentMode: false,
      academicWriterMode: false,
      smartOrchestratorMode: true,
      cuoptSkills: true,
      customSystemPrompt: false,
    },
  },
  vip: {
    tier: 'vip',
    labelEn: 'VIP (Premium)',
    labelFa: 'کاربر ویژه (VIP)',
    rateLimits: { rpm: 60, rph: 600, rpd: 5_000 },
    quotas: {
      sessionMessages: null,
      dailyMessages: null,
      monthlyMessages: null,
      dailyInputTokens: 3_000_000,
      dailyOutputTokens: 2_000_000,
      monthlyInputTokens: 50_000_000,
      monthlyOutputTokens: 35_000_000,
    },
    allowedModels: ['*'],
    defaultModel: 'gemini-3.5-flash',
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
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'audio/mpeg',
        'audio/wav',
        'audio/webm',
      ],
      maxFileSizeMb: 50,
      maxFilesPerMessage: 10,
    },
    features: {
      permanentHistory: true,
      integrations: true,
      coreSkills: true,
      fullSkills: true,
      longTermMemory: true,
      advancedExports: true,
      priorityStreaming: true,
      symphonyMode: true,
      autonomousAgentMode: true,
      academicWriterMode: true,
      smartOrchestratorMode: true,
      cuoptSkills: true,
      customSystemPrompt: true,
    },
  },
  admin: {
    tier: 'admin',
    labelEn: 'Admin / Staff',
    labelFa: 'مدیر سیستم',
    rateLimits: { rpm: null, rph: null, rpd: null },
    quotas: {
      sessionMessages: null,
      dailyMessages: null,
      monthlyMessages: null,
      dailyInputTokens: null,
      dailyOutputTokens: null,
      monthlyInputTokens: null,
      monthlyOutputTokens: null,
    },
    allowedModels: ['*'],
    defaultModel: 'gemini-3.5-flash',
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
      coreSkills: true,
      fullSkills: true,
      longTermMemory: true,
      advancedExports: true,
      priorityStreaming: true,
      symphonyMode: true,
      autonomousAgentMode: true,
      academicWriterMode: true,
      smartOrchestratorMode: true,
      cuoptSkills: true,
      customSystemPrompt: true,
    },
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Usage Tracking & Structured Limit Violation Payloads
// ─────────────────────────────────────────────────────────────────────────────

export interface UsageLedgerRecord {
  subjectId: string;
  dayKey: string;
  monthKey: string;
  sessionMessages: number;
  dailyMessages: number;
  monthlyMessages: number;
  dailyInputTokens: number;
  dailyOutputTokens: number;
  monthlyInputTokens: number;
  monthlyOutputTokens: number;
  dailyCrawls: number;
  requestTimestampsMs: number[];
}

export type QuotaViolationCode =
  | 'RATE_LIMIT_RPM'
  | 'RATE_LIMIT_RPH'
  | 'RATE_LIMIT_RPD'
  | 'SESSION_MESSAGE_CAP'
  | 'DAILY_MESSAGE_CAP'
  | 'MONTHLY_MESSAGE_CAP'
  | 'DAILY_INPUT_TOKEN_CAP'
  | 'DAILY_OUTPUT_TOKEN_CAP'
  | 'MONTHLY_INPUT_TOKEN_CAP'
  | 'MONTHLY_OUTPUT_TOKEN_CAP'
  | 'MODEL_NOT_ALLOWED'
  | 'MODE_NOT_ALLOWED'
  | 'CRAWL_NOT_ALLOWED'
  | 'CRAWL_DEPTH_EXCEEDED'
  | 'CRAWL_PAGES_EXCEEDED'
  | 'CRAWL_DAILY_CAP'
  | 'CRAWL_JS_NOT_ALLOWED'
  | 'FILE_UPLOAD_DISABLED'
  | 'FILE_MIME_NOT_ALLOWED'
  | 'FILE_SIZE_EXCEEDED'
  | 'FILE_COUNT_EXCEEDED';

export interface StructuredLimitPayload {
  allowed: false;
  code: QuotaViolationCode;
  tier: UserTier;
  reason: string;
  reasonFa: string;
  resetAt: string | null;
  actionCta: 'signin' | 'upgrade';
  limit?: number;
  current?: number;
}

export interface PolicyCheckAllowed {
  allowed: true;
  tier: UserTier;
}

export type PolicyCheckResult = PolicyCheckAllowed | StructuredLimitPayload;

export interface TierPolicyStorageAdapter {
  readonly name: string;
  readPolicies(): TierPolicyBundle | null;
  writePolicies(policies: TierPolicyBundle): void;
  readUsage(subjectId: string): UsageLedgerRecord | null;
  writeUsage(record: UsageLedgerRecord): void;
  clearUsage(subjectId?: string): void;
}

const POLICIES_LS_KEY = 'parsa_ai_tier_policies_v1';
const USAGE_LS_PREFIX = 'parsa_ai_tier_usage_v1:';

export class MemoryTierStorageAdapter implements TierPolicyStorageAdapter {
  public readonly name = 'memory';
  private policies: TierPolicyBundle | null = null;
  private readonly usage = new Map<string, UsageLedgerRecord>();

  readPolicies(): TierPolicyBundle | null {
    return this.policies ? structuredClone(this.policies) : null;
  }

  writePolicies(policies: TierPolicyBundle): void {
    this.policies = structuredClone(policies);
  }

  readUsage(subjectId: string): UsageLedgerRecord | null {
    const rec = this.usage.get(subjectId);
    return rec ? structuredClone(rec) : null;
  }

  writeUsage(record: UsageLedgerRecord): void {
    this.usage.set(record.subjectId, structuredClone(record));
  }

  clearUsage(subjectId?: string): void {
    if (subjectId) this.usage.delete(subjectId);
    else this.usage.clear();
  }
}

export class LocalStorageTierStorageAdapter implements TierPolicyStorageAdapter {
  public readonly name = 'localStorage';

  private getStorage(): Storage | null {
    try {
      return typeof globalThis !== 'undefined' && 'localStorage' in globalThis
        ? globalThis.localStorage
        : null;
    } catch {
      return null;
    }
  }

  readPolicies(): TierPolicyBundle | null {
    const storage = this.getStorage();
    if (!storage) return null;
    try {
      const raw = storage.getItem(POLICIES_LS_KEY);
      return raw ? (JSON.parse(raw) as TierPolicyBundle) : null;
    } catch {
      return null;
    }
  }

  writePolicies(policies: TierPolicyBundle): void {
    const storage = this.getStorage();
    if (!storage) return;
    try {
      storage.setItem(POLICIES_LS_KEY, JSON.stringify(policies));
    } catch {
      // Ignore quota errors
    }
  }

  readUsage(subjectId: string): UsageLedgerRecord | null {
    const storage = this.getStorage();
    if (!storage) return null;
    try {
      const raw = storage.getItem(USAGE_LS_PREFIX + subjectId);
      return raw ? (JSON.parse(raw) as UsageLedgerRecord) : null;
    } catch {
      return null;
    }
  }

  writeUsage(record: UsageLedgerRecord): void {
    const storage = this.getStorage();
    if (!storage) return;
    try {
      storage.setItem(USAGE_LS_PREFIX + record.subjectId, JSON.stringify(record));
    } catch {
      // Ignore quota errors
    }
  }

  clearUsage(subjectId?: string): void {
    const storage = this.getStorage();
    if (!storage) return;
    try {
      if (subjectId) {
        storage.removeItem(USAGE_LS_PREFIX + subjectId);
        return;
      }
      const keys: string[] = [];
      for (let i = 0; i < storage.length; i += 1) {
        const k = storage.key(i);
        if (k && k.startsWith(USAGE_LS_PREFIX)) keys.push(k);
      }
      for (const k of keys) storage.removeItem(k);
    } catch {
      // Ignore storage errors
    }
  }
}

function createDefaultTierAdapter(): TierPolicyStorageAdapter {
  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
    return new LocalStorageTierStorageAdapter();
  }
  return new MemoryTierStorageAdapter();
}

function utcDayKey(now: Date): string {
  return now.toISOString().slice(0, 10);
}

function utcMonthKey(now: Date): string {
  return now.toISOString().slice(0, 7);
}

function nextUtcMidnightIso(now: Date): string {
  const next = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0)
  );
  return next.toISOString();
}

function nextUtcMonthIso(now: Date): string {
  const next = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0)
  );
  return next.toISOString();
}

function ctaForTier(tier: UserTier): 'signin' | 'upgrade' {
  return tier === 'guest' ? 'signin' : 'upgrade';
}

export interface TierActorContext {
  subjectId: string;
  tier: UserTier;
  staffRole?: StaffRole | null;
}

export class TierPolicyEngine {
  private adapter: TierPolicyStorageAdapter;
  private policies: TierPolicyBundle;

  constructor(
    adapter: TierPolicyStorageAdapter = createDefaultTierAdapter(),
    initialPolicies?: Partial<TierPolicyBundle>
  ) {
    this.adapter = adapter;
    const saved = adapter.readPolicies();
    this.policies = this.mergeWithDefaults(saved ?? initialPolicies);
  }

  private mergeWithDefaults(
    partial?: Partial<TierPolicyBundle> | null
  ): TierPolicyBundle {
    const base = structuredClone(DEFAULT_TIER_POLICIES);
    if (!partial) return base;
    for (const tier of ['guest', 'regular', 'vip', 'admin'] as UserTier[]) {
      const override = partial[tier];
      if (!override) continue;
      base[tier] = {
        ...base[tier],
        ...override,
        tier,
        rateLimits: { ...base[tier].rateLimits, ...(override.rateLimits ?? {}) },
        quotas: { ...base[tier].quotas, ...(override.quotas ?? {}) },
        crawler: { ...base[tier].crawler, ...(override.crawler ?? {}) },
        fileUploads: { ...base[tier].fileUploads, ...(override.fileUploads ?? {}) },
        features: { ...base[tier].features, ...(override.features ?? {}) },
      };
    }
    return base;
  }

  setAdapter(adapter: TierPolicyStorageAdapter): void {
    this.adapter = adapter;
    this.policies = this.mergeWithDefaults(adapter.readPolicies());
  }

  getAllPolicies(): TierPolicyBundle {
    return structuredClone(this.policies);
  }

  getPolicy(tier: UserTier): TierPolicy {
    return structuredClone(this.policies[tier] ?? DEFAULT_TIER_POLICIES.guest);
  }

  updateTierPolicy(
    tier: UserTier,
    patch: Partial<Omit<TierPolicy, 'tier'>>,
    actorRole?: StaffRole | null
  ): TierPolicy {
    if (actorRole !== undefined && !hasStaffPermission(actorRole, 'managePolicies')) {
      throw new Error(
        `Role "${actorRole ?? 'none'}" does not have permission to modify tier policies.`
      );
    }
    const current = this.policies[tier];
    const updated: TierPolicy = {
      ...current,
      ...patch,
      tier,
      rateLimits: { ...current.rateLimits, ...(patch.rateLimits ?? {}) },
      quotas: { ...current.quotas, ...(patch.quotas ?? {}) },
      crawler: { ...current.crawler, ...(patch.crawler ?? {}) },
      fileUploads: { ...current.fileUploads, ...(patch.fileUploads ?? {}) },
      features: { ...current.features, ...(patch.features ?? {}) },
    };
    this.policies[tier] = updated;
    this.adapter.writePolicies(this.policies);
    return structuredClone(updated);
  }

  resetPoliciesToDefault(): TierPolicyBundle {
    this.policies = structuredClone(DEFAULT_TIER_POLICIES);
    this.adapter.writePolicies(this.policies);
    return this.getAllPolicies();
  }

  getUsage(subjectId: string, now = new Date()): UsageLedgerRecord {
    const dayKey = utcDayKey(now);
    const monthKey = utcMonthKey(now);
    const existing = this.adapter.readUsage(subjectId);
    const cutoff24h = now.getTime() - 86_400_000;

    if (!existing) {
      return {
        subjectId,
        dayKey,
        monthKey,
        sessionMessages: 0,
        dailyMessages: 0,
        monthlyMessages: 0,
        dailyInputTokens: 0,
        dailyOutputTokens: 0,
        monthlyInputTokens: 0,
        monthlyOutputTokens: 0,
        dailyCrawls: 0,
        requestTimestampsMs: [],
      };
    }

    const sameDay = existing.dayKey === dayKey;
    const sameMonth = existing.monthKey === monthKey;
    return {
      ...existing,
      dayKey,
      monthKey,
      dailyMessages: sameDay ? existing.dailyMessages : 0,
      dailyInputTokens: sameDay ? existing.dailyInputTokens : 0,
      dailyOutputTokens: sameDay ? existing.dailyOutputTokens : 0,
      dailyCrawls: sameDay ? existing.dailyCrawls : 0,
      monthlyMessages: sameMonth ? existing.monthlyMessages : 0,
      monthlyInputTokens: sameMonth ? existing.monthlyInputTokens : 0,
      monthlyOutputTokens: sameMonth ? existing.monthlyOutputTokens : 0,
      requestTimestampsMs: existing.requestTimestampsMs.filter(
        (ts) => ts >= cutoff24h
      ),
    };
  }

  checkModelAccess(
    actor: TierActorContext,
    modelId: string
  ): PolicyCheckResult {
    if (actor.tier === 'admin' || hasStaffPermission(actor.staffRole, 'bypassQuotas')) {
      return { allowed: true, tier: actor.tier };
    }
    const policy = this.policies[actor.tier];
    const normalized = modelId.trim();

    // Check specialized orchestration mode feature flags
    if (normalized === 'symphony-orchestrator' && !policy.features.symphonyMode) {
      return {
        allowed: false,
        code: 'MODE_NOT_ALLOWED',
        tier: actor.tier,
        reason: 'Symphony Mode (Council of Scientists) requires a VIP subscription.',
        reasonFa: 'حالت سمفونی دانشمندان ویژه کاربران VIP است.',
        resetAt: null,
        actionCta: ctaForTier(actor.tier),
      };
    }
    if (normalized === 'autonomous-agent' && !policy.features.autonomousAgentMode) {
      return {
        allowed: false,
        code: 'MODE_NOT_ALLOWED',
        tier: actor.tier,
        reason: 'Autonomous Agent Mode requires a VIP subscription.',
        reasonFa: 'حالت ایجنت خودکار ویژه کاربران VIP است.',
        resetAt: null,
        actionCta: ctaForTier(actor.tier),
      };
    }
    if (normalized === 'academic-writer' && !policy.features.academicWriterMode) {
      return {
        allowed: false,
        code: 'MODE_NOT_ALLOWED',
        tier: actor.tier,
        reason: 'Academic Paper Writer Mode requires a VIP subscription.',
        reasonFa: 'حالت مقاله‌نویس آکادمیک ویژه کاربران VIP است.',
        resetAt: null,
        actionCta: ctaForTier(actor.tier),
      };
    }

    const allowed =
      policy.allowedModels.includes('*') ||
      policy.allowedModels.includes(normalized);
    if (!allowed) {
      return {
        allowed: false,
        code: 'MODEL_NOT_ALLOWED',
        tier: actor.tier,
        reason:
          actor.tier === 'guest'
            ? `Model "${normalized}" requires signing in or upgrading. Guests can use free-tier models.`
            : `Model "${normalized}" is available on VIP plans.`,
        reasonFa:
          actor.tier === 'guest'
            ? `دسترسی به مدل «${normalized}» نیازمند ورود به حساب کاربری است.`
            : `مدل «${normalized}» ویژه کاربران VIP است.`,
        resetAt: null,
        actionCta: ctaForTier(actor.tier),
      };
    }

    return { allowed: true, tier: actor.tier };
  }

  checkMessageQuota(
    actor: TierActorContext,
    estimatedInputTokens = 0,
    now = new Date()
  ): PolicyCheckResult {
    if (actor.tier === 'admin' || hasStaffPermission(actor.staffRole, 'bypassQuotas')) {
      return { allowed: true, tier: actor.tier };
    }

    const policy = this.policies[actor.tier];
    const usage = this.getUsage(actor.subjectId, now);
    const nowMs = now.getTime();
    const cta = ctaForTier(actor.tier);

    // Rate limits (RPM / RPH / RPD)
    if (policy.rateLimits.rpm !== null) {
      const recentMin = usage.requestTimestampsMs.filter(
        (t) => t >= nowMs - 60_000
      );
      if (recentMin.length >= policy.rateLimits.rpm) {
        const oldest = recentMin[0] ?? nowMs;
        return {
          allowed: false,
          code: 'RATE_LIMIT_RPM',
          tier: actor.tier,
          reason: `Rate limit reached (${policy.rateLimits.rpm} requests/min). Please wait a moment or ${cta === 'signin' ? 'sign in' : 'upgrade'}.`,
          reasonFa: `محدودیت نرخ ارسال (${policy.rateLimits.rpm} درخواست در دقیقه) پر شده است.`,
          resetAt: new Date(oldest + 60_000).toISOString(),
          actionCta: cta,
          limit: policy.rateLimits.rpm,
          current: recentMin.length,
        };
      }
    }

    if (policy.rateLimits.rph !== null) {
      const recentHour = usage.requestTimestampsMs.filter(
        (t) => t >= nowMs - 3_600_000
      );
      if (recentHour.length >= policy.rateLimits.rph) {
        const oldest = recentHour[0] ?? nowMs;
        return {
          allowed: false,
          code: 'RATE_LIMIT_RPH',
          tier: actor.tier,
          reason: `Hourly request limit reached (${policy.rateLimits.rph} requests/hour).`,
          reasonFa: `سقف درخواست ساعتی (${policy.rateLimits.rph} پیام در ساعت) تکمیل شده است.`,
          resetAt: new Date(oldest + 3_600_000).toISOString(),
          actionCta: cta,
          limit: policy.rateLimits.rph,
          current: recentHour.length,
        };
      }
    }

    if (policy.rateLimits.rpd !== null) {
      if (usage.requestTimestampsMs.length >= policy.rateLimits.rpd) {
        return {
          allowed: false,
          code: 'RATE_LIMIT_RPD',
          tier: actor.tier,
          reason: `Daily request limit reached (${policy.rateLimits.rpd} requests/day).`,
          reasonFa: `سقف درخواست روزانه (${policy.rateLimits.rpd} درخواست) تکمیل شده است.`,
          resetAt: nextUtcMidnightIso(now),
          actionCta: cta,
          limit: policy.rateLimits.rpd,
          current: usage.requestTimestampsMs.length,
        };
      }
    }

    // Message quotas
    if (
      policy.quotas.sessionMessages !== null &&
      usage.sessionMessages >= policy.quotas.sessionMessages
    ) {
      return {
        allowed: false,
        code: 'SESSION_MESSAGE_CAP',
        tier: actor.tier,
        reason: `Guest session limit reached (${policy.quotas.sessionMessages} messages). Sign in for higher quotas and saved history.`,
        reasonFa: `سقف پیام‌های مهمان در این نشست (${policy.quotas.sessionMessages} پیام) تمام شده است. برای ادامه وارد حساب کاربری شوید.`,
        resetAt: null,
        actionCta: cta,
        limit: policy.quotas.sessionMessages,
        current: usage.sessionMessages,
      };
    }

    if (
      policy.quotas.dailyMessages !== null &&
      usage.dailyMessages >= policy.quotas.dailyMessages
    ) {
      return {
        allowed: false,
        code: 'DAILY_MESSAGE_CAP',
        tier: actor.tier,
        reason: `Daily message quota reached (${policy.quotas.dailyMessages}/day).`,
        reasonFa: `سهمیه پیام روزانه شما (${policy.quotas.dailyMessages} پیام) به پایان رسیده است.`,
        resetAt: nextUtcMidnightIso(now),
        actionCta: cta,
        limit: policy.quotas.dailyMessages,
        current: usage.dailyMessages,
      };
    }

    if (
      policy.quotas.monthlyMessages !== null &&
      usage.monthlyMessages >= policy.quotas.monthlyMessages
    ) {
      return {
        allowed: false,
        code: 'MONTHLY_MESSAGE_CAP',
        tier: actor.tier,
        reason: `Monthly message quota reached (${policy.quotas.monthlyMessages}/month).`,
        reasonFa: `سهمیه پیام ماهانه شما (${policy.quotas.monthlyMessages} پیام) به پایان رسیده است.`,
        resetAt: nextUtcMonthIso(now),
        actionCta: cta,
        limit: policy.quotas.monthlyMessages,
        current: usage.monthlyMessages,
      };
    }

    // Token caps
    if (
      policy.quotas.dailyInputTokens !== null &&
      usage.dailyInputTokens + estimatedInputTokens > policy.quotas.dailyInputTokens
    ) {
      return {
        allowed: false,
        code: 'DAILY_INPUT_TOKEN_CAP',
        tier: actor.tier,
        reason: `Daily input token cap (${policy.quotas.dailyInputTokens.toLocaleString()}) reached.`,
        reasonFa: `سقف توکن ورودی روزانه (${policy.quotas.dailyInputTokens.toLocaleString()}) تکمیل شده است.`,
        resetAt: nextUtcMidnightIso(now),
        actionCta: cta,
        limit: policy.quotas.dailyInputTokens,
        current: usage.dailyInputTokens,
      };
    }

    if (
      policy.quotas.dailyOutputTokens !== null &&
      usage.dailyOutputTokens >= policy.quotas.dailyOutputTokens
    ) {
      return {
        allowed: false,
        code: 'DAILY_OUTPUT_TOKEN_CAP',
        tier: actor.tier,
        reason: `Daily output token cap (${policy.quotas.dailyOutputTokens.toLocaleString()}) reached.`,
        reasonFa: `سقف توکن خروجی روزانه (${policy.quotas.dailyOutputTokens.toLocaleString()}) تکمیل شده است.`,
        resetAt: nextUtcMidnightIso(now),
        actionCta: cta,
        limit: policy.quotas.dailyOutputTokens,
        current: usage.dailyOutputTokens,
      };
    }

    if (
      policy.quotas.monthlyInputTokens !== null &&
      usage.monthlyInputTokens + estimatedInputTokens >
        policy.quotas.monthlyInputTokens
    ) {
      return {
        allowed: false,
        code: 'MONTHLY_INPUT_TOKEN_CAP',
        tier: actor.tier,
        reason: `Monthly input token cap (${policy.quotas.monthlyInputTokens.toLocaleString()}) reached.`,
        reasonFa: `سقف توکن ورودی ماهانه تکمیل شده است.`,
        resetAt: nextUtcMonthIso(now),
        actionCta: cta,
        limit: policy.quotas.monthlyInputTokens,
        current: usage.monthlyInputTokens,
      };
    }

    if (
      policy.quotas.monthlyOutputTokens !== null &&
      usage.monthlyOutputTokens >= policy.quotas.monthlyOutputTokens
    ) {
      return {
        allowed: false,
        code: 'MONTHLY_OUTPUT_TOKEN_CAP',
        tier: actor.tier,
        reason: `Monthly output token cap (${policy.quotas.monthlyOutputTokens.toLocaleString()}) reached.`,
        reasonFa: `سقف توکن خروجی ماهانه تکمیل شده است.`,
        resetAt: nextUtcMonthIso(now),
        actionCta: cta,
        limit: policy.quotas.monthlyOutputTokens,
        current: usage.monthlyOutputTokens,
      };
    }

    return { allowed: true, tier: actor.tier };
  }

  checkCrawlAllowance(
    actor: TierActorContext,
    request: { depth: number; maxPages: number; jsRendering?: boolean },
    now = new Date()
  ): PolicyCheckResult {
    if (actor.tier === 'admin' || hasStaffPermission(actor.staffRole, 'bypassQuotas')) {
      return { allowed: true, tier: actor.tier };
    }
    const policy = this.policies[actor.tier].crawler;
    const usage = this.getUsage(actor.subjectId, now);
    const cta = ctaForTier(actor.tier);

    if (!policy.allowed) {
      return {
        allowed: false,
        code: 'CRAWL_NOT_ALLOWED',
        tier: actor.tier,
        reason: 'Web crawling is not enabled on your current tier.',
        reasonFa: 'خزشگر وب در سطح کاربری فعلی فعال نیست.',
        resetAt: null,
        actionCta: cta,
      };
    }

    if (policy.singlePageOnly && (request.depth > 0 || request.maxPages > 1)) {
      return {
        allowed: false,
        code: 'CRAWL_DEPTH_EXCEEDED',
        tier: actor.tier,
        reason:
          'Guests are limited to single-page scrapes (depth 0, 1 page). Sign in for multi-page spider crawls.',
        reasonFa:
          'کاربران مهمان فقط مجاز به استخراج تک‌صفحه هستند. برای خزش چندصفحه‌ای وارد حساب شوید.',
        resetAt: null,
        actionCta: cta,
        limit: 1,
        current: request.maxPages,
      };
    }

    if (request.depth > policy.maxDepth) {
      return {
        allowed: false,
        code: 'CRAWL_DEPTH_EXCEEDED',
        tier: actor.tier,
        reason: `Requested crawl depth (${request.depth}) exceeds your tier limit (${policy.maxDepth}).`,
        reasonFa: `عمق خزش درخواستی (${request.depth}) بیشتر از سقف مجاز سطح شما (${policy.maxDepth}) است.`,
        resetAt: null,
        actionCta: cta,
        limit: policy.maxDepth,
        current: request.depth,
      };
    }

    if (request.maxPages > policy.maxPages) {
      return {
        allowed: false,
        code: 'CRAWL_PAGES_EXCEEDED',
        tier: actor.tier,
        reason: `Requested crawl page count (${request.maxPages}) exceeds your tier limit (${policy.maxPages}).`,
        reasonFa: `تعداد صفحات خزش (${request.maxPages}) بیشتر از سقف مجاز سطح شما (${policy.maxPages}) است.`,
        resetAt: null,
        actionCta: cta,
        limit: policy.maxPages,
        current: request.maxPages,
      };
    }

    if (request.jsRendering && !policy.jsRendering) {
      return {
        allowed: false,
        code: 'CRAWL_JS_NOT_ALLOWED',
        tier: actor.tier,
        reason: 'JavaScript-rendered spider crawling requires a VIP plan.',
        reasonFa: 'خزش صفحات با رندر جاوااسکریپت ویژه کاربران VIP است.',
        resetAt: null,
        actionCta: cta,
      };
    }

    if (policy.dailyCrawls !== null && usage.dailyCrawls >= policy.dailyCrawls) {
      return {
        allowed: false,
        code: 'CRAWL_DAILY_CAP',
        tier: actor.tier,
        reason: `Daily crawl quota reached (${policy.dailyCrawls}/day).`,
        reasonFa: `سهمیه خزش روزانه (${policy.dailyCrawls} بار) تکمیل شده است.`,
        resetAt: nextUtcMidnightIso(now),
        actionCta: cta,
        limit: policy.dailyCrawls,
        current: usage.dailyCrawls,
      };
    }

    return { allowed: true, tier: actor.tier };
  }

  checkFileUploadAllowance(
    actor: TierActorContext,
    files: ReadonlyArray<{ mimeType: string; sizeBytes: number }>
  ): PolicyCheckResult {
    if (actor.tier === 'admin' || hasStaffPermission(actor.staffRole, 'bypassQuotas')) {
      return { allowed: true, tier: actor.tier };
    }
    const rules = this.policies[actor.tier].fileUploads;
    const cta = ctaForTier(actor.tier);

    if (!rules.enabled) {
      return {
        allowed: false,
        code: 'FILE_UPLOAD_DISABLED',
        tier: actor.tier,
        reason: 'File uploads require signing in to an account.',
        reasonFa: 'بارگذاری فایل نیازمند ورود به حساب کاربری است.',
        resetAt: null,
        actionCta: cta,
      };
    }

    if (files.length > rules.maxFilesPerMessage) {
      return {
        allowed: false,
        code: 'FILE_COUNT_EXCEEDED',
        tier: actor.tier,
        reason: `Maximum ${rules.maxFilesPerMessage} files allowed per message on your tier.`,
        reasonFa: `حداکثر ${rules.maxFilesPerMessage} فایل در هر پیام برای سطح شما مجاز است.`,
        resetAt: null,
        actionCta: cta,
        limit: rules.maxFilesPerMessage,
        current: files.length,
      };
    }

    const maxBytes = rules.maxFileSizeMb * 1024 * 1024;
    for (const file of files) {
      if (file.sizeBytes > maxBytes) {
        return {
          allowed: false,
          code: 'FILE_SIZE_EXCEEDED',
          tier: actor.tier,
          reason: `File size exceeds your tier's ${rules.maxFileSizeMb} MB limit.`,
          reasonFa: `حجم فایل از سقف مجاز ${rules.maxFileSizeMb} مگابایت بیشتر است.`,
          resetAt: null,
          actionCta: cta,
          limit: rules.maxFileSizeMb,
          current: Number((file.sizeBytes / (1024 * 1024)).toFixed(2)),
        };
      }
      const mimeOk =
        rules.allowedMimeTypes.includes('*/*') ||
        rules.allowedMimeTypes.includes(file.mimeType) ||
        rules.allowedMimeTypes.some(
          (pattern) =>
            pattern.endsWith('/*') &&
            file.mimeType.startsWith(pattern.slice(0, -1))
        );
      if (!mimeOk) {
        return {
          allowed: false,
          code: 'FILE_MIME_NOT_ALLOWED',
          tier: actor.tier,
          reason: `File type "${file.mimeType}" is not permitted on your tier.`,
          reasonFa: `فرمت فایل «${file.mimeType}» در سطح کاربری فعلی مجاز نیست.`,
          resetAt: null,
          actionCta: cta,
        };
      }
    }

    return { allowed: true, tier: actor.tier };
  }

  recordUsage(
    subjectId: string,
    delta: {
      messages?: number;
      inputTokens?: number;
      outputTokens?: number;
      crawls?: number;
    },
    now = new Date()
  ): UsageLedgerRecord {
    const usage = this.getUsage(subjectId, now);
    const msgDelta = Math.max(0, delta.messages ?? 0);
    const inDelta = Math.max(0, Math.round(delta.inputTokens ?? 0));
    const outDelta = Math.max(0, Math.round(delta.outputTokens ?? 0));
    const crawlDelta = Math.max(0, delta.crawls ?? 0);

    const updated: UsageLedgerRecord = {
      ...usage,
      sessionMessages: usage.sessionMessages + msgDelta,
      dailyMessages: usage.dailyMessages + msgDelta,
      monthlyMessages: usage.monthlyMessages + msgDelta,
      dailyInputTokens: usage.dailyInputTokens + inDelta,
      dailyOutputTokens: usage.dailyOutputTokens + outDelta,
      monthlyInputTokens: usage.monthlyInputTokens + inDelta,
      monthlyOutputTokens: usage.monthlyOutputTokens + outDelta,
      dailyCrawls: usage.dailyCrawls + crawlDelta,
      requestTimestampsMs:
        msgDelta > 0
          ? [...usage.requestTimestampsMs, now.getTime()]
          : usage.requestTimestampsMs,
    };
    this.adapter.writeUsage(updated);
    return updated;
  }

  clearUsage(subjectId?: string): void {
    this.adapter.clearUsage(subjectId);
  }
}

export const tierPolicyEngine = new TierPolicyEngine();
