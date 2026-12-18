import { useSiteSettingsStore } from '../../../store/useSiteSettingsStore';
import {
  getLongAiApiBaseUrl,
  resolveAiBackendTarget,
} from '../../../utils/aiBackendRouting';
import {
  maskSecretsClientString,
  worstHealthStatus,
  type HealthTreeApiResponse,
  type HealthTreeMode,
  type HealthTreeNode,
  type HealthTreeRenderTelemetry,
  type HealthTreeStatus,
} from './types';

function checkStorageWritable(storageName: 'localStorage' | 'sessionStorage'): boolean {
  try {
    if (typeof window === 'undefined') return false;
    const store = window[storageName];
    const probeKey = '__health_tree_probe__';
    store.setItem(probeKey, '1');
    store.removeItem(probeKey);
    return true;
  } catch {
    return false;
  }
}

function checkWebGlSupported(): boolean {
  try {
    if (typeof document === 'undefined') return false;
    const canvas = document.createElement('canvas');
    return Boolean(
      canvas.getContext('webgl2') ||
        canvas.getContext('webgl') ||
        canvas.getContext('experimental-webgl')
    );
  } catch {
    return false;
  }
}

async function timedJsonFetch(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<{
  ok: boolean;
  status: number;
  latencyMs: number;
  json?: Record<string, unknown>;
  error?: string;
}> {
  const started = performance.now();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  const forwardAbort = () => controller.abort();
  if (init.signal) {
    if (init.signal.aborted) {
      window.clearTimeout(timer);
      return { ok: false, status: 0, latencyMs: 0, error: 'Aborted' };
    }
    init.signal.addEventListener('abort', forwardAbort, { once: true });
  }

  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const latencyMs = Math.round(performance.now() - started);
    let json: Record<string, unknown> | undefined;
    try {
      json = (await res.json()) as Record<string, unknown>;
    } catch {
      json = undefined;
    }
    return {
      ok: res.ok,
      status: res.status,
      latencyMs,
      json,
      ...(!res.ok
        ? {
            error:
              typeof json?.error === 'string'
                ? json.error
                : `HTTP ${res.status} ${res.statusText || ''}`.trim(),
          }
        : {}),
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - started);
    return {
      ok: false,
      status: 0,
      latencyMs,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    window.clearTimeout(timer);
    if (init.signal) {
      init.signal.removeEventListener('abort', forwardAbort);
    }
  }
}

export async function runBrowserAndEdgeProbes(
  signal?: AbortSignal
): Promise<{
  branchNode: HealthTreeNode;
  renderBase: string;
  renderEdgeTelemetry?: HealthTreeRenderTelemetry;
}> {
  const renderBase = getLongAiApiBaseUrl();
  const storeState = useSiteSettingsStore.getState();

  const localOk = checkStorageWritable('localStorage');
  const sessionOk = checkStorageWritable('sessionStorage');
  const idbOk = typeof indexedDB !== 'undefined';

  const defaultRouteDecision = resolveAiBackendTarget({
    modelId: storeState.settings.aiModel,
    routingMode: storeState.settings.aiRoutingMode,
    thinkingLevel: storeState.settings.aiThinkingLevel,
  });

  const hydrationStatus: HealthTreeStatus = localOk && sessionOk ? 'healthy' : 'warning';
  const hydrationNode: HealthTreeNode = {
    id: 'browser-hydration',
    labelEn: 'Browser Storage & Store Hydration',
    labelFa: 'ذخیره‌ساز مرورگر و وضعیت Store',
    branch: 'browser',
    status: hydrationStatus,
    latencyMs: 0,
    summaryEn: `localStorage: ${localOk ? 'ok' : 'blocked'} | IndexedDB: ${idbOk ? 'ok' : 'missing'} | Mode: ${storeState.settings.aiRoutingMode} (${defaultRouteDecision.primary}: ${defaultRouteDecision.reasonCode}).`,
    summaryFa: `localStorage: ${localOk ? 'سالم' : 'مسدود'} | IndexedDB: ${idbOk ? 'سالم' : 'ناموجود'} | مسیریابی: ${storeState.settings.aiRoutingMode} (${defaultRouteDecision.primary}: ${defaultRouteDecision.reasonCode}).`,
    metrics: {
      localStorageWritable: localOk,
      sessionStorageWritable: sessionOk,
      indexedDbAvailable: idbOk,
      aiRoutingMode: storeState.settings.aiRoutingMode,
      defaultRouteTarget: defaultRouteDecision.primary,
      defaultRouteReasonCode: defaultRouteDecision.reasonCode,
      remoteSettingsSynced: storeState.hasRemoteOverrides,
    },
    ...(!localOk
      ? {
          causeEn: 'Browser blocked localStorage writes (private/incognito or strict storage policy).',
          causeFa: 'مرورگر دسترسی نوشتن در localStorage را محدود کرده است.',
          fixStepsEn: ['Allow site cookies/storage in browser settings for persistent cart and prefs.'],
          fixStepsFa: ['دسترسی ذخیره‌ساز سایت را در تنظیمات مرورگر فعال کنید.'],
        }
      : {}),
  };

  let swCount = 0;
  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      swCount = regs.length;
    }
  } catch {
    swCount = 0;
  }
  const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
  const webglReady = checkWebGlSupported();
  const pwaStatus: HealthTreeStatus = !online ? 'error' : !webglReady ? 'warning' : 'healthy';

  const pwaNode: HealthTreeNode = {
    id: 'browser-pwa-sw',
    labelEn: 'PWA Service Worker & 3D WebGL',
    labelFa: 'سرویس‌ورکر PWA و موتور سه‌بعدی WebGL',
    branch: 'browser',
    status: pwaStatus,
    latencyMs: 0,
    summaryEn: `Online: ${online ? 'yes' : 'no'} | Service Workers: ${swCount} | WebGL: ${webglReady ? 'ready' : 'unavailable'}.`,
    summaryFa: `اتصال: ${online ? 'آنلاین' : 'آفلاین'} | سرویس‌ورکر: ${swCount} | گرافیک سه‌بعدی WebGL: ${webglReady ? 'فعال' : 'غیرفعال'}.`,
    metrics: {
      navigatorOnline: online,
      serviceWorkersRegistered: swCount,
      webglReady,
    },
    ...(!webglReady
      ? {
          causeEn: 'WebGL context could not be initialized on this device/browser.',
          causeFa: 'کانتکست گرافیکی WebGL در این دستگاه یا مرورگر فعال نیست.',
          fixStepsEn: ['Enable hardware acceleration in browser settings or switch visitor view to 2D Classic.'],
          fixStepsFa: ['شتاب‌دهنده سخت‌افزاری مرورگر را فعال کنید یا از نمای دوبعدی استفاده کنید.'],
        }
      : {}),
  };

  const vercelEdge = await timedJsonFetch('/api/health', { method: 'GET', signal }, 5000);
  const vercelStatus: HealthTreeStatus = !vercelEdge.ok
    ? 'error'
    : vercelEdge.latencyMs > 1800
      ? 'degraded'
      : 'healthy';

  const vercelEdgeNode: HealthTreeNode = {
    id: 'browser-to-vercel',
    labelEn: 'Edge: Browser -> Vercel /api/health',
    labelFa: 'مسیر: مرورگر به Vercel (/api/health)',
    branch: 'browser',
    status: vercelStatus,
    latencyMs: vercelEdge.latencyMs,
    summaryEn: vercelEdge.ok
      ? `HTTP ${vercelEdge.status} in ${vercelEdge.latencyMs}ms.`
      : `Failed (${vercelEdge.error || `HTTP ${vercelEdge.status}`}).`,
    summaryFa: vercelEdge.ok
      ? `پاسخ HTTP ${vercelEdge.status} در ${vercelEdge.latencyMs}ms.`
      : `ناموفق (${vercelEdge.error || `HTTP ${vercelEdge.status}`}).`,
    metrics: {
      httpStatus: vercelEdge.status,
      sameOrigin: true,
    },
    ...(!vercelEdge.ok
      ? {
          causeEn: maskSecretsClientString(vercelEdge.error || 'Same-origin /api/health unreachable.'),
          causeFa: 'مسیر اصلی /api/health در دسترس نیست یا خطا برگرداند.',
          fixStepsEn: ['Inspect Vercel deployment logs and verify Express API serverless function build.'],
          fixStepsFa: ['لاگ استقرار Vercel و خروجی بیلد api/index.ts را بررسی کنید.'],
        }
      : {}),
  };

  let renderEdgeNode: HealthTreeNode;
  let renderEdgeTelemetry: HealthTreeRenderTelemetry | undefined;

  if (!renderBase) {
    renderEdgeNode = {
      id: 'browser-to-render',
      labelEn: 'Edge: Browser -> Render CORS & Health',
      labelFa: 'مسیر: مرورگر به Render (CORS و سلامت)',
      branch: 'browser',
      status: 'unconfigured',
      latencyMs: null,
      summaryEn: 'VITE_LONG_AI_API_URL is not configured; using same-origin API only.',
      summaryFa: 'متغیر VITE_LONG_AI_API_URL تنظیم نشده است؛ فقط سرور هم‌دامنه فعال است.',
      metrics: {
        configured: false,
      },
      causeEn: 'VITE_LONG_AI_API_URL is blank in frontend build environment.',
      causeFa: 'آدرس سرور Render در متغیر VITE_LONG_AI_API_URL مقداردهی نشده است.',
      fixStepsEn: [
        'Set VITE_LONG_AI_API_URL in Vercel Environment Variables to enable split heavy AI & Spider.',
      ],
      fixStepsFa: [
        'متغیر VITE_LONG_AI_API_URL را در تنظیمات محیطی Vercel برای فعال‌سازی سرور Render وارد کنید.',
      ],
    };
  } else {
    const renderProbe = await timedJsonFetch(
      `${renderBase}/api/health`,
      { method: 'GET', mode: 'cors', credentials: 'omit', signal },
      7000
    );
    const t = renderProbe.json?.telemetry as HealthTreeRenderTelemetry | undefined;
    if (t && typeof t.rssMb === 'number') {
      renderEdgeTelemetry = t;
    }
    const renderStatus: HealthTreeStatus = !renderProbe.ok
      ? 'error'
      : renderProbe.latencyMs > 3500
        ? 'degraded'
        : 'healthy';

    renderEdgeNode = {
      id: 'browser-to-render',
      labelEn: 'Edge: Browser -> Render CORS & Health',
      labelFa: 'مسیر: مرورگر به Render (CORS و سلامت)',
      branch: 'browser',
      status: renderStatus,
      latencyMs: renderProbe.latencyMs,
      summaryEn: renderProbe.ok
        ? `CORS & HTTP ${renderProbe.status} OK in ${renderProbe.latencyMs}ms (${String(renderProbe.json?.mode || 'ok')}).`
        : `Unreachable or CORS blocked (${renderProbe.error || `HTTP ${renderProbe.status}`}).`,
      summaryFa: renderProbe.ok
        ? `ارتباط و CORS تایید شد (HTTP ${renderProbe.status} در ${renderProbe.latencyMs}ms).`
        : `عدم دسترسی یا خطای CORS (${renderProbe.error || `HTTP ${renderProbe.status}`}).`,
      metrics: {
        renderOrigin: renderBase,
        httpStatus: renderProbe.status,
        corsOk: renderProbe.ok,
      },
      ...(!renderProbe.ok
        ? {
            causeEn: maskSecretsClientString(
              renderProbe.error || 'Render health probe failed or blocked by CORS policy.'
            ),
            causeFa:
              'سرور Render خاموش/در حال Cold Start است یا آدرس سایت در ALLOWED_ORIGINS تعریف نشده.',
            fixStepsEn: [
              'Verify Render service is up and ALLOWED_ORIGINS includes your Vercel origin (https://parsavakili.ir).',
              'Smart Split & Gemini Failover automatically route lightweight traffic to Vercel while Render is cold.',
            ],
            fixStepsFa: [
              'مطمئن شوید سرویس Render روشن است و ALLOWED_ORIGINS شامل دامنه سایت است.',
              'در حالت Smart Split، ترافیک سبک به طور خودکار به Vercel منتقل می‌شود.',
            ],
          }
        : {}),
    };
  }

  const children = [hydrationNode, pwaNode, vercelEdgeNode, renderEdgeNode];
  const branchNode: HealthTreeNode = {
    id: 'browser-branch',
    labelEn: 'Browser & Client Edges',
    labelFa: 'مرورگر و اتصالات کلاینت',
    branch: 'browser',
    status: worstHealthStatus(children.map((c) => c.status)),
    latencyMs: vercelEdge.latencyMs,
    summaryEn: `${children.filter((c) => c.status === 'healthy').length}/${children.length} client & edge checks healthy.`,
    summaryFa: `${children.filter((c) => c.status === 'healthy').length} از ${children.length} بررسی مرورگر سالم است.`,
    children,
  };

  return { branchNode, renderBase, renderEdgeTelemetry };
}

export async function fetchHealthTreeFromOrigin(opts: {
  baseUrl?: string;
  scope: 'auto' | 'vercel' | 'render';
  mode: HealthTreeMode;
  nodeId?: string;
  refresh?: boolean;
  method?: 'GET' | 'POST';
  sessionToken: string | null;
  signal?: AbortSignal;
}): Promise<{ ok: boolean; status: number; data?: HealthTreeApiResponse; error?: string }> {
  const base = opts.baseUrl ? opts.baseUrl.replace(/\/+$/, '') : '';
  const query = new URLSearchParams({
    scope: opts.scope,
    mode: opts.mode,
    ...(opts.nodeId ? { nodeId: opts.nodeId } : {}),
    ...(opts.refresh ? { refresh: '1' } : {}),
  });
  const url = `${base}/api/admin/health-tree?${query.toString()}`;
  const headers: Record<string, string> = {};
  if (opts.sessionToken) {
    headers.Authorization = `Bearer ${opts.sessionToken}`;
  }

  const init: RequestInit = {
    method: opts.method ?? 'GET',
    headers,
    signal: opts.signal,
    ...(opts.baseUrl ? { mode: 'cors', credentials: 'omit' } : {}),
  };

  if (opts.method === 'POST') {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify({
      scope: opts.scope,
      mode: opts.mode,
      ...(opts.nodeId ? { nodeId: opts.nodeId } : {}),
      ...(opts.refresh ? { refresh: true } : {}),
    });
  }

  const res = await timedJsonFetch(url, init, opts.mode === 'deep' ? 50000 : 9000);
  if (!res.ok || !res.json) {
    return {
      ok: false,
      status: res.status,
      error: res.error || `HTTP ${res.status}`,
    };
  }
  return {
    ok: true,
    status: res.status,
    data: res.json as unknown as HealthTreeApiResponse,
  };
}
