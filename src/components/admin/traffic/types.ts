export type TrafficMode = 'normal' | 'high-traffic' | 'ai-maintenance';
export type TrafficTier = 'P0' | 'P1' | 'P2';

export interface BlockedIdentifierEntry {
  id: string;
  reason?: string;
  createdAt: number;
  expiresAt: number;
}

export interface TrafficPolicy {
  version: number;
  mode: TrafficMode;
  maxAiStreams: number;
  maxAiQueue: number;
  aiQueueTimeoutSec: number;
  maxCrawls: number;
  maxCrawlQueue: number;
  crawlQueueTimeoutSec: number;
  guestMaxConcurrentStreams: number;
  guestLightRpm: number;
  guestHeavyRpm: number;
  guestCrawlRpm: number;
  guestDailyHeavyLimit: number;
  userMaxConcurrentStreams: number;
  userLightRpm: number;
  userHeavyRpm: number;
  userCrawlRpm: number;
  userDailyHeavyLimit: number;
  ramShedPercent: number;
  eventLoopLagShedMs: number;
  publicCacheTtlSec: number;
  maintenanceMessageFa: string;
  maintenanceMessageEn: string;
  vipIdentifiers: string[];
  blockedIdentifiers: BlockedIdentifierEntry[];
  updatedAt: string;
  updatedBy?: string;
}

export interface QueueJobTelemetryItem {
  jobId: string;
  kind: 'ai' | 'crawl';
  tier: TrafficTier;
  maskedClient: string;
  modelOrMode: string;
  status: 'active' | 'queued';
  queuePosition?: number;
  estimatedWaitSec?: number;
  elapsedSec: number;
  waitSec: number;
}

export interface PriorityQueueSnapshot {
  kind: 'ai' | 'crawl';
  activeCount: number;
  maxConcurrent: number;
  queuedCount: number;
  maxQueue: number;
  queueTimeoutSec: number;
  ewmaDurationMs: number;
  activeByTier: Record<TrafficTier, number>;
  queuedByTier: Record<TrafficTier, number>;
  totalCompleted: number;
  totalRejectedBusy: number;
  totalTimedOut: number;
  totalCancelled: number;
  jobs: QueueJobTelemetryItem[];
}

export interface ProviderBreakerSnapshot {
  slotId: 'gemini' | 'nvidia:primary' | 'nvidia:secondary' | 'orcarouter' | 'cloudflare';
  label: string;
  state: 'closed' | 'open' | 'half-open';
  consecutiveFailures: number;
  failuresInWindow: number;
  cooldownRemainingSec: number;
  totalTrips: number;
  lastFailureReason?: string | null;
  lastFailureAt?: string | null;
  lastSuccessAt?: string | null;
}

export interface PublicCacheStats {
  entries: number;
  maxEntries: number;
  ttlSec: number;
  hits: number;
  misses: number;
  evictions: number;
  invalidations: number;
  hitRate: number;
}

export interface TrafficCounterTotals {
  totalRequests: number;
  rateLimited429: number;
  busyShed503: number;
  blocked403: number;
  failoverSwitches: number;
}

export interface TrackedClientSummary {
  clientKey: string;
  maskedClient: string;
  tier: TrafficTier;
  isVip: boolean;
  isBlocked: boolean;
  blockedUntil?: number;
  blockedReason?: string;
  activeStreams: number;
  rpmLightUsed: number;
  rpmHeavyUsed: number;
  rpmCrawlUsed: number;
  dailyHeavyUsed: number;
  totalRequests: number;
  rateLimitedCount: number;
  lastSeenAt: string;
}

export interface TrafficOverviewPayload {
  ok: true;
  generatedAt: string;
  runtime: 'render-ai-only' | 'vercel-serverless';
  policy: TrafficPolicy;
  resources: {
    rssMb: number;
    rssLimitMb: number;
    rssPercent: number;
    heapUsedMb: number;
    eventLoopLagMs: number;
    state: string;
    uptimeSec: number;
  };
  queues: {
    ai: PriorityQueueSnapshot;
    crawl: PriorityQueueSnapshot;
  };
  chatJobs: {
    total: number;
    queued: number;
    running: number;
    done: number;
    error: number;
    cancelled: number;
    maxJobs: number;
    ttlMs: number;
  };
  breakers: ProviderBreakerSnapshot[];
  publicCache: PublicCacheStats;
  counters: {
    sinceBoot: TrafficCounterTotals;
    last15Min: TrafficCounterTotals;
  };
  trackedClientCount: number;
  clients: TrackedClientSummary[];
  sync: {
    renderConfigured: boolean;
    renderReachable: boolean;
    renderOrigin: string | null;
    renderLatencyMs: number | null;
    renderError?: string;
  };
}

export interface PolicySyncFeedback {
  savedAt: string;
  vercelPersisted: boolean;
  vercelStorage: string;
  renderConfigured: boolean;
  renderSynced: boolean;
  renderLatencyMs: number | null;
  renderError?: string;
}

export const POLICY_NUMERIC_BOUNDS = {
  maxAiStreams: { min: 1, max: 8 },
  maxAiQueue: { min: 0, max: 50 },
  aiQueueTimeoutSec: { min: 5, max: 90 },
  maxCrawls: { min: 1, max: 3 },
  maxCrawlQueue: { min: 0, max: 15 },
  crawlQueueTimeoutSec: { min: 5, max: 60 },
  guestMaxConcurrentStreams: { min: 1, max: 4 },
  guestLightRpm: { min: 1, max: 120 },
  guestHeavyRpm: { min: 1, max: 60 },
  guestCrawlRpm: { min: 1, max: 30 },
  guestDailyHeavyLimit: { min: 1, max: 500 },
  userMaxConcurrentStreams: { min: 1, max: 6 },
  userLightRpm: { min: 1, max: 240 },
  userHeavyRpm: { min: 1, max: 120 },
  userCrawlRpm: { min: 1, max: 60 },
  userDailyHeavyLimit: { min: 1, max: 2000 },
  ramShedPercent: { min: 55, max: 95 },
  eventLoopLagShedMs: { min: 50, max: 2000 },
  publicCacheTtlSec: { min: 0, max: 600 },
} as const;

export type PolicyNumericField = keyof typeof POLICY_NUMERIC_BOUNDS;

export const MODE_PRESET_PATCHES: Record<TrafficMode, Partial<TrafficPolicy>> = {
  normal: {
    mode: 'normal',
    maxAiStreams: 4,
    maxAiQueue: 12,
    maxCrawls: 2,
    maxCrawlQueue: 6,
    guestLightRpm: 10,
    guestHeavyRpm: 2,
    guestCrawlRpm: 2,
    guestDailyHeavyLimit: 8,
    userLightRpm: 25,
    userHeavyRpm: 6,
    userCrawlRpm: 5,
    userDailyHeavyLimit: 40,
    ramShedPercent: 82,
    eventLoopLagShedMs: 250,
    publicCacheTtlSec: 30,
  },
  'high-traffic': {
    mode: 'high-traffic',
    maxAiStreams: 3,
    maxAiQueue: 16,
    maxCrawls: 1,
    maxCrawlQueue: 4,
    guestLightRpm: 6,
    guestHeavyRpm: 1,
    guestCrawlRpm: 1,
    guestDailyHeavyLimit: 4,
    userLightRpm: 18,
    userHeavyRpm: 4,
    userCrawlRpm: 3,
    userDailyHeavyLimit: 25,
    ramShedPercent: 78,
    eventLoopLagShedMs: 200,
    publicCacheTtlSec: 60,
  },
  'ai-maintenance': {
    mode: 'ai-maintenance',
  },
};
