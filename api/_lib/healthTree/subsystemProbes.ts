import { peekModelCatalogSnapshot } from '../ai/discovery/cache';
import { resolveNvidiaApiKeyPool } from '../ai/nvidiaKeyPool';
import {
  CHAT_JOB_MAX_ENTRIES,
  CHAT_JOB_TTL_MS,
  getChatJobStoreStats,
} from '../chatJobStore';
import {
  getMaxConcurrentAiStreams,
  getMaxConcurrentCrawls,
  type ResourceTelemetrySnapshot,
} from '../resourceGuard';
import { aiPriorityQueue, crawlPriorityQueue } from '../traffic/priorityQueue';
import { getProviderBreakerSnapshots } from '../traffic/providerBreaker';
import { getPublicCacheStats } from '../traffic/publicCache';
import { isSafePublicScrapeUrl } from '../webScraperEngine/contentCleaning';
import type { HealthTreeNode, HealthTreeStatus } from './types';

function hasEnv(key: string): boolean {
  return Boolean((process.env[key] || '').trim());
}

export function htBuildModelDiscoveryNode(): HealthTreeNode {
  const peeked = peekModelCatalogSnapshot();
  const snap = peeked.snapshot;
  const hasGemini = hasEnv('GEMINI_API_KEY');
  const hasNvidia = resolveNvidiaApiKeyPool(process.env).length > 0;
  const hasOpenRouter = hasEnv('OPENROUTER_API_KEY');
  const hasCloudflare = hasEnv('CLOUDFLARE_API_TOKEN') && hasEnv('CLOUDFLARE_ACCOUNT_ID');
  const configuredProviders = [hasGemini, hasNvidia, hasOpenRouter, hasCloudflare].filter(Boolean).length;
  const totalModels = snap?.models.length ?? 0;
  const emergencyCount = snap?.emergencyFallbackModels?.length ?? 0;
  const allowEmergency = Boolean(peeked.overrides.allowLlamaEmergencyFallback);
  const lastSyncIso = peeked.lastSyncedAtMs > 0 ? new Date(peeked.lastSyncedAtMs).toISOString() : null;

  const status: HealthTreeStatus =
    configuredProviders === 0 ? 'error' : totalModels === 0 && !snap ? 'healthy' : 'healthy';

  return {
    id: 'render-model-discovery',
    labelEn: 'Auto-Discovery & Free Catalog',
    labelFa: 'کشف خودکار و کاتالوگ مدل‌های رایگان',
    branch: 'render',
    status,
    probeType: 'quick',
    latencyMs: 0,
    summaryEn: snap
      ? `${totalModels} free models cached (${snap.source}), ${configuredProviders}/4 core providers ready, emergency Llama: ${allowEmergency ? `on (${emergencyCount})` : 'off'}.`
      : `0-token ready: ${configuredProviders}/4 core providers configured; waiting for first catalog sync. Emergency Llama: ${allowEmergency ? 'on' : 'off'}.`,
    summaryFa: snap
      ? `${totalModels} مدل رایگان در کش (${snap.source})، ${configuredProviders} از ۴ ارائه‌دهنده اصلی فعال، پشتیبان اضطراری Llama: ${allowEmergency ? `روشن (${emergencyCount})` : 'خاموش'}.`
      : `آماده بدون مصرف توکن: ${configuredProviders} از ۴ ارائه‌دهنده فعال؛ هنوز همگام‌سازی اولیه انجام نشده است.`,
    metrics: {
      totalCachedModels: totalModels,
      lastSyncedAt: lastSyncIso,
      catalogSource: snap?.source ?? 'uninitialized',
      geminiConfigured: hasGemini,
      nvidiaConfigured: hasNvidia,
      openRouterConfigured: hasOpenRouter,
      cloudflareConfigured: hasCloudflare,
      allowLlamaEmergencyFallback: allowEmergency,
      emergencyPoolCount: emergencyCount,
    },
  };
}

export function htBuildTrafficEngineNode(telemetry: ResourceTelemetrySnapshot): HealthTreeNode {
  const aiQueued = aiPriorityQueue.queuedCount();
  const crawlQueued = crawlPriorityQueue.queuedCount();
  const breakers = getProviderBreakerSnapshots();
  const openBreakers = breakers.filter((b) => b.state === 'open').length;
  const halfOpenBreakers = breakers.filter((b) => b.state === 'half-open').length;
  const closedBreakers = breakers.filter((b) => b.state === 'closed').length;
  const approachingShed =
    telemetry.rssMb >= telemetry.warningThresholdMb || telemetry.rssMb >= telemetry.shedThresholdMb * 0.9;

  const status: HealthTreeStatus =
    telemetry.state === 'shedding'
      ? 'error'
      : approachingShed || openBreakers > 0 || telemetry.eventLoopLagMs >= 250
        ? 'degraded'
        : 'healthy';

  return {
    id: 'render-traffic-engine',
    labelEn: 'Traffic, Queue & Circuit Breakers',
    labelFa: 'موتور ترافیک، صف و مدارشکن‌ها',
    branch: 'render',
    status,
    probeType: 'quick',
    latencyMs: telemetry.eventLoopLagMs,
    summaryEn: `AI ${telemetry.activeAiStreams}/${getMaxConcurrentAiStreams()} (q:${aiQueued}), RSS ${telemetry.rssMb}/${telemetry.rssLimitMb} MiB (${telemetry.rssPercent}%), breakers: ${closedBreakers} closed / ${halfOpenBreakers} half / ${openBreakers} open.`,
    summaryFa: `جریان AI: ${telemetry.activeAiStreams}/${getMaxConcurrentAiStreams()} (صف:${aiQueued})، رم ${telemetry.rssMb}/${telemetry.rssLimitMb} MiB (${telemetry.rssPercent}٪)، مدارشکن باز: ${openBreakers}.`,
    metrics: {
      activeAiStreams: telemetry.activeAiStreams,
      maxAiStreams: getMaxConcurrentAiStreams(),
      aiQueueDepth: aiQueued,
      crawlQueueDepth: crawlQueued,
      rssMb: telemetry.rssMb,
      rssPercent: telemetry.rssPercent,
      shedThresholdMb: telemetry.shedThresholdMb,
      eventLoopLagMs: telemetry.eventLoopLagMs,
      breakersClosed: closedBreakers,
      breakersHalfOpen: halfOpenBreakers,
      breakersOpen: openBreakers,
    },
    ...(status !== 'healthy'
      ? {
          causeEn:
            openBreakers > 0
              ? `${openBreakers} provider circuit breaker(s) currently open.`
              : `RAM ${telemetry.rssMb} MiB is approaching or exceeding shedding limit ${telemetry.shedThresholdMb} MiB.`,
          causeFa:
            openBreakers > 0
              ? `${openBreakers} مدارشکن ارائه‌دهنده در وضعیت باز است.`
              : `مصرف رم (${telemetry.rssMb} MiB) نزدیک یا بالاتر از آستانه کنترل بار (${telemetry.shedThresholdMb} MiB) است.`,
        }
      : {}),
  };
}

export function htBuildChatJobsNode(
  statsOverride?: ReturnType<typeof getChatJobStoreStats>
): HealthTreeNode {
  const stats = statsOverride ?? getChatJobStoreStats();
  const maxEntries = stats.maxEntries > 0 ? stats.maxEntries : CHAT_JOB_MAX_ENTRIES;
  const ttlMs = stats.ttlMs > 0 ? stats.ttlMs : CHAT_JOB_TTL_MS;
  const ttlMinutes = Math.round(ttlMs / 60000);
  const ttlHealthy = ttlMs === 10 * 60 * 1000;
  const utilization = maxEntries > 0 ? stats.total / maxEntries : 0;
  const status: HealthTreeStatus = !ttlHealthy
    ? 'error'
    : utilization >= 0.9
      ? 'degraded'
      : 'healthy';

  return {
    id: 'render-chat-jobs',
    labelEn: '10-Min Background Chat Resume',
    labelFa: 'بازیابی ۱۰ دقیقه‌ای چت پس‌زمینه',
    branch: 'render',
    status,
    probeType: 'quick',
    latencyMs: 0,
    summaryEn: `${stats.total}/${maxEntries} jobs (${stats.running} running, ${stats.queued} queued), TTL ${ttlMinutes}m.`,
    summaryFa: `${stats.total} از ${maxEntries} وظیفه (${stats.running} در حال اجرا، ${stats.queued} در صف)، مهلت نگهداری ${ttlMinutes} دقیقه.`,
    metrics: {
      storedJobs: stats.total,
      runningJobs: stats.running,
      queuedJobs: stats.queued,
      utilization: Number(utilization.toFixed(3)),
      maxEntries,
      ttlMs,
      ttlMinutes,
    },
    ...(status === 'degraded'
      ? {
          causeEn: `Chat job store is at ${Math.round(utilization * 100)}% capacity (${stats.total}/${maxEntries}).`,
          causeFa: `ظرفیت مخزن وظایف چت به ${Math.round(utilization * 100)}٪ (${stats.total}/${maxEntries}) رسیده است.`,
        }
      : !ttlHealthy
        ? {
            causeEn: `Chat job TTL is ${ttlMs}ms (expected 600000ms).`,
            causeFa: `مهلت نگهداری وظایف چت ${ttlMs}ms است (مقدار مورد انتظار ۶۰۰۰۰۰ms).`,
          }
        : {}),
  };
}

export function htBuildScrapeEngineNode(telemetry: ResourceTelemetrySnapshot): HealthTreeNode {
  const loopbackBlocked = !isSafePublicScrapeUrl('http://127.0.0.1/admin').ok;
  const metadataBlocked = !isSafePublicScrapeUrl('http://169.254.169.254/latest/meta-data/').ok;
  const ssrfActive = loopbackBlocked && metadataBlocked;
  const status: HealthTreeStatus = !ssrfActive
    ? 'error'
    : telemetry.activeCrawls >= getMaxConcurrentCrawls()
      ? 'warning'
      : 'healthy';

  return {
    id: 'render-scrape-engine',
    labelEn: 'Modular Scrape & SSRF Guard',
    labelFa: 'موتور خزنده ماژولار و گارد SSRF',
    branch: 'render',
    status,
    probeType: 'quick',
    latencyMs: 0,
    summaryEn: `Crawls ${telemetry.activeCrawls}/${getMaxConcurrentCrawls()} active; SSRF guard ${ssrfActive ? 'verified (loopback & metadata blocked)' : 'FAILED'}.`,
    summaryFa: `خزش فعال ${telemetry.activeCrawls} از ${getMaxConcurrentCrawls()}؛ محافظ SSRF ${ssrfActive ? 'فعال و تایید‌شده' : 'ناموفق'}.`,
    metrics: {
      activeCrawls: telemetry.activeCrawls,
      maxCrawls: getMaxConcurrentCrawls(),
      ssrfLoopbackBlocked: loopbackBlocked,
      ssrfMetadataBlocked: metadataBlocked,
      ssrfGuardActive: ssrfActive,
    },
  };
}

export function htBuildBridgeAdminSyncNode(opts?: {
  remoteReachable?: boolean | null;
  remoteLatencyMs?: number | null;
}): HealthTreeNode {
  const hasSessionSecret = hasEnv('SESSION_SECRET');
  const cacheStats = getPublicCacheStats();
  const remoteReachable = opts?.remoteReachable ?? null;
  const remoteLatencyMs = opts?.remoteLatencyMs ?? null;
  const status: HealthTreeStatus =
    remoteReachable === false
      ? 'error'
      : !hasSessionSecret
        ? 'warning'
        : remoteLatencyMs !== null && remoteLatencyMs > 3500
          ? 'degraded'
          : 'healthy';

  return {
    id: 'bridge-admin-sync',
    labelEn: 'Vercel-Render Bridge & 30d Admin Auth',
    labelFa: 'پل ارتباطی و نشست ۳۰ روزه مدیر',
    branch: 'render',
    status,
    probeType: 'quick',
    latencyMs: remoteLatencyMs,
    summaryEn: `SESSION_SECRET: ${hasSessionSecret ? 'configured' : 'ephemeral'} (30d persistent auth), public SWR cache: ${cacheStats.entries}/${cacheStats.maxEntries}${remoteReachable !== null ? `, bridge: ${remoteReachable ? `${remoteLatencyMs}ms` : 'unreachable'}` : ''}.`,
    summaryFa: `کلید SESSION_SECRET: ${hasSessionSecret ? 'تنظیم‌شده' : 'موقت'}، کش SWR عمومی: ${cacheStats.entries}/${cacheStats.maxEntries}${remoteReachable !== null ? `، پل ریموت: ${remoteReachable ? `${remoteLatencyMs}ms` : 'قطع'}` : ''}.`,
    metrics: {
      sessionSecretConfigured: hasSessionSecret,
      persistentAdminDays: 30,
      publicCacheEntries: cacheStats.entries,
      publicCacheMaxEntries: cacheStats.maxEntries,
      publicCacheHitRate: cacheStats.hitRate,
      remoteReachable,
      remoteLatencyMs,
    },
  };
}
