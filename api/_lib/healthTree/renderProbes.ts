import {
  getMaxConcurrentAiStreams,
  getMaxConcurrentCrawls,
  isRenderAiOnlyRuntime,
  sampleResourceTelemetry,
} from '../resourceGuard';
import {
  getAiRequestLog,
  listAiDiagnosticModels,
  pingAiModel,
  runOrchestrationDiagnosticsSmoke,
} from '../aiDiagnostics';
import { peekModelCatalogSnapshot } from '../ai/discovery/cache';
import { resolveNvidiaApiKeyPool } from '../ai/nvidiaKeyPool';
import { htMaskSecretsString } from './masking';
import {
  htBuildBridgeAdminSyncNode,
  htBuildChatJobsNode,
  htBuildModelDiscoveryNode,
  htBuildScrapeEngineNode,
  htBuildTrafficEngineNode,
} from './subsystemProbes';
import { htModelStatusForPing, htWorstStatus } from './vercelProbes';
import type { HealthTreeMode, HealthTreeNode, HealthTreeStatus } from './types';

function htCheckSlotHasKey(apiKeySlot: string, provider: string): boolean {
  if (provider === 'gemini') {
    return Boolean((process.env.GEMINI_API_KEY || '').trim());
  }
  if (provider === 'orcarouter') {
    return Boolean((process.env.ORCAROUTER_API_KEY || '').trim());
  }
  if (provider === 'nvidia') {
    const pool = resolveNvidiaApiKeyPool(process.env);
    if (apiKeySlot === 'nvidia:chatbothelper') {
      return pool.some((slot) => slot.label === 'chatbothelper');
    }
    if (apiKeySlot === 'nvidia:primary') {
      return pool.some((slot) => slot.label === 'primary');
    }
    return pool.length > 0;
  }
  if (provider === 'cloudflare') {
    return Boolean(
      (process.env.CLOUDFLARE_API_TOKEN || '').trim() &&
        (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim()
    );
  }
  if (provider === 'openrouter') {
    return Boolean((process.env.OPENROUTER_API_KEY || '').trim());
  }
  if (provider === 'mistral') {
    return Boolean((process.env.MISTRAL_API_KEY || '').trim());
  }
  if (provider === 'github') {
    return Boolean(
      (process.env.GITHUB_MODELS_TOKEN || process.env.GITHUB_TOKEN || '').trim()
    );
  }
  if (provider === 'cerebras') {
    return Boolean((process.env.CEREBRAS_API_KEY || '').trim());
  }
  if (provider === 'sambanova') {
    return Boolean((process.env.SAMBANOVA_API_KEY || '').trim());
  }
  if (provider === 'groq') {
    return Boolean((process.env.GROQ_API_KEY || '').trim());
  }
  return false;
}

export function resolveServerRenderApiBaseUrl(): string {
  const raw = (process.env.VITE_LONG_AI_API_URL || process.env.LONG_AI_API_URL || '').trim();
  if (!raw) return '';
  const trimmed = raw.replace(/\/+$/, '');
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return trimmed;
    }
    return '';
  } catch {
    return '';
  }
}

export async function htProbeRenderBranch(
  mode: HealthTreeMode,
  targetNodeId?: string,
  aiOnlyOverride?: boolean
): Promise<{
  branchNode: HealthTreeNode;
  telemetry: ReturnType<typeof sampleResourceTelemetry>;
}> {
  const telemetry = sampleResourceTelemetry();
  const aiOnly = aiOnlyOverride ?? isRenderAiOnlyRuntime();

  if (!aiOnly) {
    const renderBaseUrl = resolveServerRenderApiBaseUrl();
    if (!renderBaseUrl) {
      return {
        telemetry,
        branchNode: {
          id: 'render-branch',
          labelEn: 'Render AI & Spider Backend',
          labelFa: 'سرور AI و خزنده Render',
          branch: 'render',
          status: 'unconfigured',
          latencyMs: null,
          summaryEn: 'Split Render AI backend is not configured (VITE_LONG_AI_API_URL unset).',
          summaryFa: 'سرور مجزای Render AI تنظیم نشده است (VITE_LONG_AI_API_URL خالی است).',
          causeEn: 'VITE_LONG_AI_API_URL or LONG_AI_API_URL is not configured in server environment variables.',
          causeFa: 'متغیر VITE_LONG_AI_API_URL یا LONG_AI_API_URL در متغیرهای سرور تنظیم نشده است.',
          fixStepsEn: ['Set VITE_LONG_AI_API_URL in Vercel to attach the Render AI & Spider node.'],
          fixStepsFa: ['برای اتصال نود Render، متغیر VITE_LONG_AI_API_URL را در Vercel تنظیم کنید.'],
          children: [],
        },
      };
    }

    const started = Date.now();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(`${renderBaseUrl}/api/health`, {
        signal: controller.signal,
        headers: { 'User-Agent': 'ParsaVakiliHealthTree/1.0' },
      });
      clearTimeout(timer);
      const latencyMs = Math.max(0, Date.now() - started);
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const remoteTelemetry = (json?.telemetry as ReturnType<typeof sampleResourceTelemetry> | undefined) ?? telemetry;
      const remoteStatus: HealthTreeStatus = !res.ok
        ? 'error'
        : latencyMs > 3500
          ? 'degraded'
          : 'healthy';

      const remoteRuntimeNode: HealthTreeNode = {
        id: 'render-runtime',
        labelEn: 'Render Remote Service Reachability',
        labelFa: 'دسترسی‌پذیری سرویس ریموت Render',
        branch: 'render',
        status: remoteStatus,
        latencyMs,
        summaryEn: res.ok
          ? `HTTP ${res.status} OK in ${latencyMs}ms from ${renderBaseUrl} (${String(json?.mode || 'render-ai-only')}).`
          : `HTTP ${res.status} error from ${renderBaseUrl}.`,
        summaryFa: res.ok
          ? `پاسخ HTTP ${res.status} در ${latencyMs} میلی‌ثانیه از ${renderBaseUrl}.`
          : `خطای HTTP ${res.status} از ${renderBaseUrl}.`,
        metrics: {
          renderUrl: renderBaseUrl,
          latencyMs,
          httpStatus: res.status,
          remoteMode:
            typeof json?.mode === 'string' ||
            typeof json?.mode === 'number' ||
            typeof json?.mode === 'boolean'
              ? json.mode
              : null,
          rssMb: remoteTelemetry.rssMb,
        },
        ...(!res.ok
          ? {
              causeEn: `Render health probe returned HTTP ${res.status}.`,
              causeFa: `پروب سرور Render وضعیت HTTP ${res.status} را بازگرداند.`,
              fixStepsEn: ['Check Render service logs for startup or runtime errors.'],
              fixStepsFa: ['لاگ‌های سرویس Render را برای خطاهای اجرایی بررسی کنید.'],
            }
          : {}),
      };

      const bridgeNode = htBuildBridgeAdminSyncNode({
        remoteReachable: res.ok,
        remoteLatencyMs: latencyMs,
      });
      const remoteChildren = [remoteRuntimeNode, bridgeNode];
      const rolledUpRemote = htWorstStatus(remoteChildren.map((c) => c.status));

      return {
        telemetry: remoteTelemetry,
        branchNode: {
          id: 'render-branch',
          labelEn: 'Render AI & Spider Backend',
          labelFa: 'سرور AI و خزنده Render',
          branch: 'render',
          status: rolledUpRemote,
          latencyMs,
          summaryEn: `Remote Render node active at ${renderBaseUrl} (${latencyMs}ms).`,
          summaryFa: `سرویس ریموت Render در ${renderBaseUrl} فعال است (${latencyMs} میلی‌ثانیه).`,
          children: remoteChildren,
        },
      };
    } catch (err) {
      const latencyMs = Math.max(0, Date.now() - started);
      const rawMsg = err instanceof Error ? err.message : String(err);
      const maskedMsg = htMaskSecretsString(rawMsg);
      return {
        telemetry,
        branchNode: {
          id: 'render-branch',
          labelEn: 'Render AI & Spider Backend',
          labelFa: 'سرور AI و خزنده Render',
          branch: 'render',
          status: 'error',
          latencyMs,
          summaryEn: `Failed to reach remote Render backend at ${renderBaseUrl} (${maskedMsg}).`,
          summaryFa: `ارتباط با سرور ریموت Render در ${renderBaseUrl} ناموفق بود (${maskedMsg}).`,
          causeEn: maskedMsg,
          causeFa: 'سرور Render خاموش/در حال بیدار شدن است یا اتصال شبکه قطع شد.',
          fixStepsEn: [
            'Check Render dashboard to ensure service is awake and healthy.',
            'Verify VITE_LONG_AI_API_URL in Vercel matches your active Render service URL.',
          ],
          fixStepsFa: [
            'داشبورد Render را برای اطمینان از فعال بودن سرویس بررسی کنید.',
            'از صحت مقدار متغیر VITE_LONG_AI_API_URL در Vercel مطمئن شوید.',
          ],
          children: [
            {
              id: 'render-runtime',
              labelEn: 'Render Remote Service Reachability',
              labelFa: 'دسترسی‌پذیری سرویس ریموت Render',
              branch: 'render',
              status: 'error',
              latencyMs,
              summaryEn: maskedMsg,
              summaryFa: maskedMsg,
            },
          ],
        },
      };
    }
  }

  const allowedOrigins = String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const runtimeStatus: HealthTreeStatus =
    telemetry.state === 'shedding'
      ? 'error'
      : telemetry.state === 'warning'
        ? 'warning'
        : 'healthy';

  const runtimeNode: HealthTreeNode = {
    id: 'render-runtime',
    labelEn: 'Render Process, RAM & Event Loop',
    labelFa: 'پردازش Render، حافظه RAM و Event Loop',
    branch: 'render',
    status: runtimeStatus,
    latencyMs: telemetry.eventLoopLagMs,
    summaryEn: `RSS ${telemetry.rssMb}/${telemetry.rssLimitMb} MiB (${telemetry.rssPercent}%), lag ${telemetry.eventLoopLagMs}ms, streams ${telemetry.activeAiStreams}/${telemetry.maxAiStreams}.`,
    summaryFa: `مصرف حافظه ${telemetry.rssMb} از ${telemetry.rssLimitMb} مگابایت (${telemetry.rssPercent}٪)، تاخیر حلقه ${telemetry.eventLoopLagMs}ms.`,
    metrics: {
      aiOnlyMode: aiOnly,
      rssMb: telemetry.rssMb,
      rssLimitMb: telemetry.rssLimitMb,
      rssPercent: telemetry.rssPercent,
      heapUsedMb: telemetry.heapUsedMb,
      eventLoopLagMs: telemetry.eventLoopLagMs,
      uptimeSec: telemetry.uptimeSec,
      activeAiStreams: telemetry.activeAiStreams,
      maxAiStreams: telemetry.maxAiStreams,
      activeCrawls: telemetry.activeCrawls,
      maxCrawls: telemetry.maxCrawls,
      allowedOriginsCount: allowedOrigins.length,
    },
    ...(runtimeStatus !== 'healthy'
      ? {
          causeEn: `Memory pressure state is ${telemetry.state} (${telemetry.rssMb} MiB RSS).`,
          causeFa: `فشار حافظه در وضعیت ${telemetry.state} (${telemetry.rssMb} مگابایت) قرار دارد.`,
          fixStepsEn: [
            'Lower concurrent streams or offload lightweight Gemini traffic to Vercel Smart Split.',
          ],
          fixStepsFa: [
            'ترافیک سبک Gemini را روی Smart Split به Vercel هدایت کنید تا فشار رم Render کاهش یابد.',
          ],
        }
      : {}),
  };

  const recentLog = getAiRequestLog(50);
  const failedRecent = recentLog.filter((item) => item.status === 'failed').length;
  const nvidiaPool = resolveNvidiaApiKeyPool(process.env);
  const hasGemini = Boolean((process.env.GEMINI_API_KEY || '').trim());
  const hasOrca = Boolean((process.env.ORCAROUTER_API_KEY || '').trim());

  const routingNode: HealthTreeNode = {
    id: 'render-routing-failover',
    labelEn: 'Provider Keys & Dual Failover',
    labelFa: 'کلیدهای API و Failover دوتایی',
    branch: 'render',
    status: !hasGemini && nvidiaPool.length === 0 ? 'error' : failedRecent > 10 ? 'warning' : 'healthy',
    latencyMs: 0,
    summaryEn: `Gemini: ${hasGemini ? 'ok' : 'missing'} | NVIDIA slots: ${nvidiaPool.length} | OrcaRouter: ${hasOrca ? 'ok' : 'off'} | Recent errors: ${failedRecent}/${recentLog.length}.`,
    summaryFa: `Gemini: ${hasGemini ? 'فعال' : 'غایب'} | اسلات‌های NVIDIA: ${nvidiaPool.length} | OrcaRouter: ${hasOrca ? 'فعال' : 'خاموش'} | خطای اخیر: ${failedRecent}/${recentLog.length}.`,
    metrics: {
      geminiConfigured: hasGemini,
      nvidiaSlotCount: nvidiaPool.length,
      orcarouterConfigured: hasOrca,
      recentRequests: recentLog.length,
      recentFailures: failedRecent,
    },
    ...(!hasGemini
      ? {
          causeEn: 'GEMINI_API_KEY missing: terminal Gemini failover cannot execute here.',
          causeFa: 'کلید GEMINI_API_KEY موجود نیست؛ مسیر پشتیبان Gemini کار نخواهد کرد.',
          fixStepsEn: ['Set GEMINI_API_KEY in Render environment variables.'],
          fixStepsFa: ['متغیر GEMINI_API_KEY را در تنظیمات محیطی Render قرار دهید.'],
        }
      : {}),
  };

  const smoke = runOrchestrationDiagnosticsSmoke();
  const orchestrationNode: HealthTreeNode = {
    id: 'render-orchestration',
    labelEn: '4 Orchestration Modes & Conductor',
    labelFa: '۴ حالت ارکستراسیون و رهبر سمفونی',
    branch: 'render',
    status: smoke.ok ? 'healthy' : 'error',
    latencyMs: 0,
    summaryEn: smoke.ok
      ? `All ${smoke.modes.length} orchestration smoke checks passed (0 tokens).`
      : 'One or more orchestration smoke checks failed.',
    summaryFa: smoke.ok
      ? `هر ${smoke.modes.length} بررسی حالت‌های ارکستراسیون موفق بود (۰ توکن).`
      : 'یکی از بررسی‌های حالت‌های ارکستراسیون ناموفق بود.',
    metrics: {
      modesHealthy: smoke.modes.filter((m) => m.status === 'healthy').length,
      modesTotal: smoke.modes.length,
    },
  };

  const spiderNode: HealthTreeNode = {
    id: 'render-spider',
    labelEn: 'Spider Web Crawler Engine',
    labelFa: 'موتور خزنده وب (Spider)',
    branch: 'render',
    status: telemetry.activeCrawls >= telemetry.maxCrawls ? 'warning' : 'healthy',
    latencyMs: 0,
    summaryEn: `Semaphore ${telemetry.activeCrawls}/${getMaxConcurrentCrawls()} active; ${aiOnly ? '5 pages/batch & 1.5 MB page cap active' : 'standard batch limits'}.`,
    summaryFa: `سمافور خزنده ${telemetry.activeCrawls} از ${getMaxConcurrentCrawls()}؛ سقف صفحه ${aiOnly ? '۵ صفحه/بچ و ۱.۵ مگابایت' : 'عادی'}.`,
    metrics: {
      maxConcurrentCrawls: getMaxConcurrentCrawls(),
      maxConcurrentAiStreams: getMaxConcurrentAiStreams(),
      renderBatchCap: aiOnly ? 5 : 15,
      renderStreamByteCapMb: 1.5,
    },
  };

  const catalog = listAiDiagnosticModels();
  const pinnedIds = new Set(peekModelCatalogSnapshot().overrides.pinnedIds ?? []);
  const shouldDeepPingCore =
    mode === 'deep' &&
    (!targetNodeId || targetNodeId === 'render-model-catalog' || targetNodeId === 'render-branch');

  const isCoreOrPinnedModel = (internalModelId: string): boolean =>
    htShouldDeepPingModel(internalModelId, pinnedIds);

  const modelChildrenPromises = catalog.map(async (entry): Promise<HealthTreeNode> => {
    const nodeId = `model:${entry.internalModelId}`;
    const shouldPingThis =
      targetNodeId === nodeId || (shouldDeepPingCore && isCoreOrPinnedModel(entry.internalModelId));
    const keyReady = htCheckSlotHasKey(entry.apiKeySlot, entry.provider);

    if (shouldPingThis) {
      const modelTimeoutMs = 12000;
      let safetyTimer: ReturnType<typeof setTimeout> | undefined;
      try {
        const pingPromise = pingAiModel(entry.internalModelId, entry.apiKeySlot, modelTimeoutMs);
        const safetyPromise = new Promise<never>((_, reject) => {
          safetyTimer = setTimeout(
            () => reject(new Error(`Model ping timeout (${modelTimeoutMs}ms)`)),
            modelTimeoutMs + 500
          );
        });
        const ping = await Promise.race([pingPromise, safetyPromise]);
        const nodeStatus: HealthTreeStatus = htModelStatusForPing(ping.status, ping.rawError, ping.httpStatus, ping.timedOut);
        return {
          id: nodeId,
          labelEn: entry.internalModelId,
          labelFa: entry.internalModelId,
          branch: 'render' as const,
          status: nodeStatus,
          latencyMs: ping.totalMs,
          summaryEn:
            ping.status === 'missing_key'
              ? `Missing API key in slot ${entry.apiKeySlot}.`
              : `Live ping ${ping.status} in ${ping.totalMs}ms (HTTP ${ping.httpStatus ?? '—'}).`,
          summaryFa:
            ping.status === 'missing_key'
              ? `کلید API در اسلات ${entry.apiKeySlot} تنظیم نشده است.`
              : `تست زنده: ${ping.status} در ${ping.totalMs}ms (HTTP ${ping.httpStatus ?? '—'}).`,
          metrics: {
            provider: entry.provider,
            apiKeySlot: ping.apiKeySlot,
            supportsStreaming: ping.supportsStreaming,
            httpStatus: ping.httpStatus,
            ttftMs: ping.ttftMs,
          },
          ...(ping.rawError
            ? {
                causeEn: htMaskSecretsString(ping.rawError),
                causeFa: `خطای مدل: ${htMaskSecretsString(ping.rawError)}`,
              }
            : {}),
        };
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        const isTimeout = /timeout|timed out|abort/i.test(errMsg);
        const nodeStatus: HealthTreeStatus = 'warning';
        return {
          id: nodeId,
          labelEn: entry.internalModelId,
          labelFa: entry.internalModelId,
          branch: 'render' as const,
          status: nodeStatus,
          latencyMs: null,
          summaryEn: isTimeout ? `Model ping timed out: ${errMsg}` : `Model ping failed: ${errMsg}`,
          summaryFa: isTimeout ? `پایان زمان تست مدل: ${errMsg}` : `تست مدل با خطا مواجه شد: ${errMsg}`,
          metrics: {
            provider: entry.provider,
            apiKeySlot: entry.apiKeySlot,
          },
          causeEn: htMaskSecretsString(errMsg),
          causeFa: `خطای زمان‌اجرا: ${htMaskSecretsString(errMsg)}`,
        };
      } finally {
        if (safetyTimer) clearTimeout(safetyTimer);
      }
    } else {
      const lastEntry = recentLog.find((r) => r.modeOrModelId === entry.internalModelId);
      const quickStatus: HealthTreeStatus = !keyReady
        ? 'unconfigured'
        : lastEntry?.status === 'failed'
          ? 'warning'
          : 'healthy';
      return {
        id: nodeId,
        labelEn: entry.internalModelId,
        labelFa: entry.internalModelId,
        branch: 'render' as const,
        status: quickStatus,
        latencyMs: lastEntry ? lastEntry.elapsedMs : null,
        summaryEn: !keyReady
          ? `Missing API key (${entry.apiKeySlot}).`
          : lastEntry
            ? `Key ready (${entry.apiKeySlot}); last request ${lastEntry.status} (${lastEntry.elapsedMs}ms).`
            : `Key ready (${entry.apiKeySlot}); 0-token quick check passed.`,
        summaryFa: !keyReady
          ? `کلید API تنظیم نشده (${entry.apiKeySlot}).`
          : lastEntry
            ? `کلید آماده (${entry.apiKeySlot})؛ آخرین درخواست ${lastEntry.status} (${lastEntry.elapsedMs}ms).`
            : `کلید آماده (${entry.apiKeySlot})؛ بدون مصرف توکن تایید شد.`,
        metrics: {
          provider: entry.provider,
          apiKeySlot: entry.apiKeySlot,
          keyReady,
          lastStatus: lastEntry?.status ?? null,
        },
      };
    }
  });

  const settledModelNodes = await Promise.all(modelChildrenPromises);
  const modelChildren: HealthTreeNode[] = settledModelNodes;

  const healthyCount = modelChildren.filter((m) => m.status === 'healthy').length;
  const warningCount = modelChildren.filter((m) => m.status === 'warning' || m.status === 'degraded').length;
  const catalogStatus: HealthTreeStatus = htRollupRenderModelCatalogStatus(modelChildren);

  const modelsCatalogNode: HealthTreeNode = {
    id: 'render-model-catalog',
    labelEn: `AI Model Catalog (${modelChildren.length})`,
    labelFa: `کاتالوگ مدل‌های هوش مصنوعی (${modelChildren.length})`,
    branch: 'render',
    status: catalogStatus,
    latencyMs: null,
    summaryEn: `${healthyCount}/${modelChildren.length} models ready${warningCount > 0 ? `, ${warningCount} warnings (deep scan)` : ''}.`,
    summaryFa: `${healthyCount} از ${modelChildren.length} مدل آماده است${warningCount > 0 ? `، ${warningCount} هشدار (اسکن عمیق)` : ''}.`,
    children: modelChildren,
  };

  const children = [
    runtimeNode,
    routingNode,
    orchestrationNode,
    spiderNode,
    htBuildModelDiscoveryNode(),
    htBuildTrafficEngineNode(telemetry),
    htBuildChatJobsNode(),
    htBuildScrapeEngineNode(telemetry),
    htBuildBridgeAdminSyncNode(),
    modelsCatalogNode,
  ];

  const subStatuses = children.map((c) => c.status);
  const branchStatus: HealthTreeStatus = htWorstStatus(subStatuses);

  return {
    telemetry,
    branchNode: {
      id: 'render-branch',
      labelEn: 'Render AI & Spider Backend',
      labelFa: 'سرور AI و خزنده Render',
      branch: 'render',
      status: branchStatus,
      latencyMs: telemetry.eventLoopLagMs,
      summaryEn: `RAM ${telemetry.rssMb}/${telemetry.rssLimitMb} MiB | ${children.filter((c) => c.status === 'healthy').length}/${children.length} subsystems healthy.`,
      summaryFa: `حافظه ${telemetry.rssMb}/${telemetry.rssLimitMb} مگابایت | ${children.filter((c) => c.status === 'healthy').length} از ${children.length} زیرسیستم سالم.`,
      children,
    },
  };
}

export function htRollupRenderModelCatalogStatus(modelChildren: readonly HealthTreeNode[]): HealthTreeStatus {
  if (modelChildren.length === 0) return 'unconfigured';
  if (modelChildren.some((m) => m.status === 'error')) return 'error';
  const operationalCount = modelChildren.filter(
    (m) => m.status === 'healthy' || m.status === 'degraded'
  ).length;
  const primaryGeminiOk = modelChildren.some(
    (m) =>
      (m.id === 'model:gemini-3.5-flash-lite' || m.id === 'model:gemini-3.5-flash') &&
      (m.status === 'healthy' || m.status === 'degraded')
  );
  const coreNemotronOk = modelChildren.some(
    (m) =>
      m.id.startsWith('model:nvidia/nemotron-') &&
      (m.status === 'healthy' || m.status === 'degraded')
  );
  if (operationalCount > 0 && (primaryGeminiOk || coreNemotronOk)) {
    return 'healthy';
  }
  return htWorstStatus(modelChildren.map((m) => m.status));
}

export function htShouldDeepPingModel(
  internalModelId: string,
  pinnedIds: ReadonlySet<string> = new Set()
): boolean {
  if (pinnedIds.has(internalModelId)) return true;
  return (
    internalModelId === 'gemini-3.5-flash-lite' ||
    internalModelId === 'nvidia/nemotron-3-super-120b-a12b'
  );
}
