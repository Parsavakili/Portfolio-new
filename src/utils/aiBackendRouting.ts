/**
 * Split-Deployment AI & Spider Backend Router with Duration-Aware & Settings-Aware
 * Smart Split Routing, Payload Guardrails, and Automatic Bidirectional Failover.
 *
 * - Reads `import.meta.env.VITE_LONG_AI_API_URL` (trimmed, no trailing slash).
 * - Under `smart-split` (default):
 *   - Ultra-fast / lightweight direct models (NVIDIA Nemotron 3.5 Bolt E4B, Gemini 3.5/2.5 Flash,
 *     OrcaRouter Free, Z.AI GLM 5.3 Flash, MiniMax M3.1 Flash, Decider, SystemOne, Kumo) run
 *     directly on same-origin Vercel with Render standby fallback — UNLESS runtime settings
 *     escalate the request to Render (`ESCALATED_HIGH_THINKING`, `ESCALATED_LONG_OUTPUT`,
 *     `ESCALATED_HEAVY_TOOLS`, `ESCALATED_LARGE_PAYLOAD`).
 *   - Multi-stage orchestrations (`smart-orchestrator`, `symphony-orchestrator`,
 *     `autonomous-agent`, `academic-writer`), heavy reasoning models (Nemotron Ultra 550B,
 *     Super VL 120B, Lightning 30B, Kimi K3.1 Pro, DeepSeek V4.1 Free, Gemini 4 Neon), and
 *     Spider Crawler (`/api/scraper/*`) route to Render first with Vercel failover.
 * - Enforces a strict 3.5 MB request body cap before targeting same-origin Vercel Hobby,
 *   and auto-escalates payloads > 2.5 MB to Render when configured.
 * - Respects manual user AbortSignal cancels strictly (never treated as failures).
 */

export type AiRoutingMode = 'smart-split' | 'vercel-only' | 'render-first';
export type AiRouteTarget = 'vercel' | 'render';
export type AiRoutePath =
  | 'vercel-direct'
  | 'render-ai'
  | 'vercel-failover'
  | 'gemini-failover';

export type AiBackendReasonCode =
  | 'FAST_MODEL_VERCEL'
  | 'HEAVY_MODEL_RENDER'
  | 'ORCHESTRATION_RENDER'
  | 'ESCALATED_HIGH_THINKING'
  | 'ESCALATED_LONG_OUTPUT'
  | 'ESCALATED_HEAVY_TOOLS'
  | 'ESCALATED_LARGE_PAYLOAD'
  | 'ADMIN_OVERRIDE_VERCEL'
  | 'ADMIN_OVERRIDE_RENDER'
  | 'RENDER_UNCONFIGURED';

export const VERCEL_ESCALATION_PAYLOAD_BYTES = 2_500_000;
export const VERCEL_SAFE_PAYLOAD_BYTES = 3_500_000;
export const ESCALATION_MIN_THINKING_BUDGET = 8_192;
export const ESCALATION_MIN_MAX_TOKENS = 12_000;
export const ESCALATION_MIN_HISTORY_COUNT = 40;
export const ESCALATION_MIN_PROMPT_CHARS = 60_000;
export const ESCALATION_MIN_ATTACHMENT_COUNT = 4;

export const RENDER_FALLBACK_HTTP_STATUSES = new Set<number>([
  502, 503, 504, 520, 521, 522, 523, 524, 525, 526, 530,
]);

export const LIGHTWEIGHT_GEMINI_MODEL_IDS = new Set<string>([
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash-preview',
  'gemini-3-flash-preview',
  'gemini-4-hydrogen',
]);

export const FAST_DIRECT_MODEL_IDS = new Set<string>([
  ...LIGHTWEIGHT_GEMINI_MODEL_IDS,
  'nvidia/nemotron-3.5-bolt-e4b',
  'orcarouter/free',
  'z-ai/glm-5.3-flash-free',
  'z-ai/glm-5.3-flash',
  'minimaxai/minimax-m3.1-flash',
  'perplexity-ai/pplx-decider-v1.3',
  'nvidia/nemotron-3.5-decision-8b',
  'kumo-tabular',
  'kumo-relational',
]);

export const ORCHESTRATION_RENDER_MODEL_IDS = new Set<string>([
  'smart-orchestrator',
  'symphony-orchestrator',
  'autonomous-agent',
  'academic-writer',
]);

export const HEAVY_RENDER_MODEL_IDS = new Set<string>([
  'nvidia/nemotron-3-ultra-550b-a55b',
  'nvidia/nemotron-3.5-super-vl-120b-a12b',
  'nvidia/nemotron-3.5-lightning-30b-a3b',
  'moonshotai/kimi-k3.1-pro',
  'deepseek/deepseek-v4.1-flash-1214-free',
  'gemini-4-neon',
]);

const HIGH_THINKING_LEVELS = new Set<string>(['high', 'max', 'deep']);

function readEnvLongAiUrl(): string | undefined {
  try {
    const raw = typeof import.meta !== 'undefined' ? import.meta.env.VITE_LONG_AI_API_URL : undefined;
    if (typeof raw === 'string' && raw.trim()) {
      return raw.trim();
    }
  } catch {
    // In non-Vite / Node test runners where import.meta.env is undefined, fall through to process.env
  }
  try {
    const procEnv =
      typeof process !== 'undefined'
        ? process.env?.VITE_LONG_AI_API_URL || process.env?.LONG_AI_API_URL
        : undefined;
    if (typeof procEnv === 'string' && procEnv.trim()) {
      return procEnv.trim();
    }
  } catch {
    // Ignore
  }
  return undefined;
}

/**
 * Returns a normalized base URL (`https://example.onrender.com`, no trailing slash)
 * or `''` if `VITE_LONG_AI_API_URL` is unset or invalid.
 */
export function getLongAiApiBaseUrl(rawOverride?: string): string {
  const raw = rawOverride !== undefined ? rawOverride : readEnvLongAiUrl();
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return trimmed;
  } catch {
    return '';
  }
}

/**
 * Resolves an `/api/...` path against `VITE_LONG_AI_API_URL` when configured,
 * otherwise returns the same-origin path unchanged.
 */
export function buildAiEndpointUrl(apiPath: string, baseUrlOverride?: string): string {
  const normalizedPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const base =
    baseUrlOverride !== undefined
      ? getLongAiApiBaseUrl(baseUrlOverride)
      : getLongAiApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export function isLightweightGeminiModel(modelId?: string | null): boolean {
  const normalized = typeof modelId === 'string' ? modelId.trim().toLowerCase() : '';
  if (!normalized) return false;
  return LIGHTWEIGHT_GEMINI_MODEL_IDS.has(normalized);
}

export function isFastDirectModel(modelId?: string | null): boolean {
  const normalized = typeof modelId === 'string' ? modelId.trim().toLowerCase() : '';
  if (!normalized) return false;
  return FAST_DIRECT_MODEL_IDS.has(normalized);
}

export function isOrchestrationRouteModel(modelId?: string | null): boolean {
  const normalized = typeof modelId === 'string' ? modelId.trim().toLowerCase() : '';
  if (!normalized) return false;
  return ORCHESTRATION_RENDER_MODEL_IDS.has(normalized);
}

export function isHeavyRenderModel(modelId?: string | null): boolean {
  const normalized = typeof modelId === 'string' ? modelId.trim().toLowerCase() : '';
  if (!normalized || normalized === 'auto') return false;
  if (ORCHESTRATION_RENDER_MODEL_IDS.has(normalized)) return false;
  return HEAVY_RENDER_MODEL_IDS.has(normalized) || !FAST_DIRECT_MODEL_IDS.has(normalized);
}

export function isRenderFallbackStatus(status: number): boolean {
  return RENDER_FALLBACK_HTTP_STATUSES.has(status);
}

export function shouldFallbackResponse(response: Response): boolean {
  if (isRenderFallbackStatus(response.status)) return true;
  const hint = response.headers.get('X-Fallback-Hint');
  return typeof hint === 'string' && hint.trim().toLowerCase() === 'vercel';
}

export function isManualAbortLike(error: unknown, signal?: AbortSignal | null): boolean {
  if (signal?.aborted) return true;
  if (!error || typeof error !== 'object') return false;
  const errObj = error as { name?: unknown; code?: unknown };
  return (
    errObj.name === 'AbortError' ||
    errObj.name === 'ManualAbortError' ||
    errObj.code === 'ABORT_ERR'
  );
}

export function isCrossOriginAbsoluteUrl(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return false;
  if (typeof window === 'undefined' || !window.location?.origin) return true;
  try {
    return new URL(url).origin !== window.location.origin;
  } catch {
    return false;
  }
}

export function measurePayloadBytes(body: unknown): number {
  if (body === undefined || body === null) return 0;
  if (typeof body === 'string') {
    return new TextEncoder().encode(body).length;
  }
  if (body instanceof Uint8Array) {
    return body.byteLength;
  }
  if (body instanceof ArrayBuffer) {
    return body.byteLength;
  }
  if (typeof Blob !== 'undefined' && body instanceof Blob) {
    return body.size;
  }
  try {
    return new TextEncoder().encode(JSON.stringify(body)).length;
  } catch {
    return 0;
  }
}

export function checkVercelPayloadLimit(
  body: unknown,
  limitBytes = VERCEL_SAFE_PAYLOAD_BYTES
): { ok: boolean; bytes: number; limitBytes: number } {
  const bytes = measurePayloadBytes(body);
  return {
    ok: bytes <= limitBytes,
    bytes,
    limitBytes,
  };
}

export function buildVercelPayloadTooLargeResponse(
  bytes: number,
  limitBytes = VERCEL_SAFE_PAYLOAD_BYTES
): Response {
  const sizeMb = (bytes / 1_000_000).toFixed(2);
  const limitMb = (limitBytes / 1_000_000).toFixed(1);
  return new Response(
    JSON.stringify({
      error: `Request payload (${sizeMb} MB) exceeds the Vercel Hobby safe cap (${limitMb} MB). Reduce attachments or shorten history.`,
      errorFa: `حجم درخواست (${sizeMb} مگابایت) از سقف مجاز Vercel (${limitMb} مگابایت) بیشتر است. لطفاً حجم فایل پیوست یا طول تاریخچه را کاهش دهید.`,
      code: 'PAYLOAD_TOO_LARGE_VERCEL',
      bytes,
      limitBytes,
    }),
    {
      status: 413,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
      },
    }
  );
}

export interface AiBackendRequestContext {
  apiPath?: string;
  modelId?: string | null;
  resolvedModelId?: string | null;
  routingMode?: AiRoutingMode;
  baseUrl?: string;
  isPipeline?: boolean;
  thinkingLevel?: string | null;
  reasoningEffort?: string | null;
  thinkingBudget?: number | null;
  maxTokens?: number | null;
  longOutput?: boolean;
  deepAnalysis?: boolean;
  webScrape?: boolean;
  deepResearch?: boolean;
  cuoptSkills?: readonly string[] | null;
  multiStepTools?: boolean;
  hasAudio?: boolean;
  audioInput?: unknown;
  payloadBytes?: number | null;
  body?: unknown;
  historyCount?: number | null;
  messageCount?: number | null;
  messages?: readonly unknown[] | null;
  promptChars?: number | null;
  attachmentCount?: number | null;
  attachments?: readonly unknown[] | null;
}

export type SmartAiTargetInput = AiBackendRequestContext & { apiPath: string };

export interface AiBackendDecision {
  primary: AiRouteTarget;
  fallback: AiRouteTarget | null;
  reasonCode: AiBackendReasonCode;
  labelEn: string;
  labelFa: string;
}

export interface AiRouteResolution extends AiBackendDecision {
  primaryOrigin: AiRouteTarget;
  primaryUrl: string;
  fallbackOrigin: AiRouteTarget | null;
  fallbackUrl: string | null;
  routePath: AiRoutePath;
}

function buildDecisionResult(opts: {
  primary: AiRouteTarget;
  fallback: AiRouteTarget | null;
  normalizedPath: string;
  renderBase: string;
  reasonCode: AiBackendReasonCode;
  labelEn: string;
  labelFa: string;
}): AiRouteResolution {
  const renderUrl = opts.renderBase ? `${opts.renderBase}${opts.normalizedPath}` : opts.normalizedPath;
  const primaryUrl = opts.primary === 'render' ? renderUrl : opts.normalizedPath;
  const fallbackUrl =
    opts.fallback === 'render'
      ? renderUrl
      : opts.fallback === 'vercel'
        ? opts.normalizedPath
        : null;
  return {
    primary: opts.primary,
    fallback: opts.fallback,
    reasonCode: opts.reasonCode,
    labelEn: opts.labelEn,
    labelFa: opts.labelFa,
    primaryOrigin: opts.primary,
    primaryUrl,
    fallbackOrigin: opts.fallback,
    fallbackUrl,
    routePath: opts.primary === 'render' ? 'render-ai' : 'vercel-direct',
  };
}

function resolveEffectiveModelId(ctx: AiBackendRequestContext): string {
  const raw = typeof ctx.modelId === 'string' ? ctx.modelId.trim().toLowerCase() : '';
  if (raw && raw !== 'auto') return raw;
  const resolved =
    typeof ctx.resolvedModelId === 'string'
      ? ctx.resolvedModelId.trim().toLowerCase()
      : '';
  if (resolved && resolved !== 'auto') return resolved;
  return '';
}

function hasHighThinkingSetting(ctx: AiBackendRequestContext): boolean {
  const thinking = (ctx.thinkingLevel ?? ctx.reasoningEffort ?? '').trim().toLowerCase();
  if (HIGH_THINKING_LEVELS.has(thinking)) return true;
  return (
    typeof ctx.thinkingBudget === 'number' &&
    Number.isFinite(ctx.thinkingBudget) &&
    ctx.thinkingBudget >= ESCALATION_MIN_THINKING_BUDGET
  );
}

function hasLongOutputSetting(ctx: AiBackendRequestContext): boolean {
  if (ctx.longOutput || ctx.deepAnalysis) return true;
  return (
    typeof ctx.maxTokens === 'number' &&
    Number.isFinite(ctx.maxTokens) &&
    ctx.maxTokens >= ESCALATION_MIN_MAX_TOKENS
  );
}

function hasHeavyToolsSetting(ctx: AiBackendRequestContext): boolean {
  return Boolean(
    ctx.webScrape ||
      ctx.deepResearch ||
      ctx.multiStepTools ||
      ctx.isPipeline ||
      ctx.hasAudio ||
      ctx.audioInput ||
      (Array.isArray(ctx.cuoptSkills) && ctx.cuoptSkills.length > 0)
  );
}

function hasLargePayloadSetting(ctx: AiBackendRequestContext): boolean {
  const measuredBytes =
    typeof ctx.payloadBytes === 'number' && Number.isFinite(ctx.payloadBytes)
      ? ctx.payloadBytes
      : ctx.body !== undefined
        ? measurePayloadBytes(ctx.body)
        : 0;
  if (measuredBytes > VERCEL_ESCALATION_PAYLOAD_BYTES) return true;

  const historyLen =
    ctx.historyCount ??
    ctx.messageCount ??
    (Array.isArray(ctx.messages) ? ctx.messages.length : 0);
  if (typeof historyLen === 'number' && historyLen >= ESCALATION_MIN_HISTORY_COUNT) {
    return true;
  }

  if (
    typeof ctx.promptChars === 'number' &&
    Number.isFinite(ctx.promptChars) &&
    ctx.promptChars >= ESCALATION_MIN_PROMPT_CHARS
  ) {
    return true;
  }

  const attachmentsLen =
    ctx.attachmentCount ??
    (Array.isArray(ctx.attachments) ? ctx.attachments.length : 0);
  return (
    typeof attachmentsLen === 'number' &&
    attachmentsLen >= ESCALATION_MIN_ATTACHMENT_COUNT
  );
}

/**
 * Duration-aware & settings-aware Smart Split backend resolver.
 * Classifies fast direct models onto Vercel by default and automatically escalates
 * heavy models, multi-stage orchestrations, Spider crawls, and slow runtime settings to Render.
 */
export function resolveAiBackendTarget(
  requestContext: AiBackendRequestContext
): AiRouteResolution {
  const rawPath = requestContext.apiPath || '/api/ai/chat';
  const normalizedPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const renderBase =
    requestContext.baseUrl !== undefined
      ? getLongAiApiBaseUrl(requestContext.baseUrl)
      : getLongAiApiBaseUrl();
  const mode: AiRoutingMode = requestContext.routingMode ?? 'smart-split';

  if (mode === 'vercel-only') {
    return buildDecisionResult({
      primary: 'vercel',
      fallback: null,
      normalizedPath,
      renderBase,
      reasonCode: 'ADMIN_OVERRIDE_VERCEL',
      labelEn: 'Admin Routing Override: Vercel Direct Only',
      labelFa: 'تنظیم ادمین: فقط مسیر مستقیم Vercel',
    });
  }

  if (!renderBase) {
    return buildDecisionResult({
      primary: 'vercel',
      fallback: null,
      normalizedPath,
      renderBase,
      reasonCode: 'RENDER_UNCONFIGURED',
      labelEn: 'Render AI Backend unconfigured — routed via Vercel Direct',
      labelFa: 'بک‌اند Render تنظیم نشده — اجرا روی Vercel',
    });
  }

  if (mode === 'render-first') {
    return buildDecisionResult({
      primary: 'render',
      fallback: 'vercel',
      normalizedPath,
      renderBase,
      reasonCode: 'ADMIN_OVERRIDE_RENDER',
      labelEn: 'Admin Routing Override: Render First (Vercel standby)',
      labelFa: 'تنظیم ادمین: اولویت Render (پشتیبان Vercel)',
    });
  }

  const effectiveModel = resolveEffectiveModelId(requestContext);
  const isScraperPath =
    normalizedPath.startsWith('/api/scraper/') ||
    normalizedPath.startsWith('/api/crawler/');
  const isLlmPipelineGateway =
    normalizedPath.startsWith('/api/llm/') && requestContext.isPipeline !== false;

  if (
    isOrchestrationRouteModel(effectiveModel) ||
    isScraperPath ||
    isLlmPipelineGateway
  ) {
    return buildDecisionResult({
      primary: 'render',
      fallback: 'vercel',
      normalizedPath,
      renderBase,
      reasonCode: 'ORCHESTRATION_RENDER',
      labelEn: isScraperPath
        ? 'Spider Web Crawler — routed to Render'
        : 'Multi-Stage Orchestration — routed to Render',
      labelFa: isScraperPath
        ? 'خزنده وب اسپایدر — ارسال به Render'
        : 'حالت ارکستراسیون چندمرحله‌ای — ارسال به Render',
    });
  }

  if (effectiveModel && !isFastDirectModel(effectiveModel)) {
    return buildDecisionResult({
      primary: 'render',
      fallback: 'vercel',
      normalizedPath,
      renderBase,
      reasonCode: 'HEAVY_MODEL_RENDER',
      labelEn: 'Heavy / Deep-Reasoning Model — routed to Render',
      labelFa: 'مدل سنگین / استدلال عمیق — ارسال به Render',
    });
  }

  if (hasHighThinkingSetting(requestContext)) {
    return buildDecisionResult({
      primary: 'render',
      fallback: 'vercel',
      normalizedPath,
      renderBase,
      reasonCode: 'ESCALATED_HIGH_THINKING',
      labelEn: 'Escalated to Render: High Reasoning / Thinking Depth',
      labelFa: 'ارتقای خودکار به Render: عمق استدلال بالا',
    });
  }

  if (hasLongOutputSetting(requestContext)) {
    return buildDecisionResult({
      primary: 'render',
      fallback: 'vercel',
      normalizedPath,
      renderBase,
      reasonCode: 'ESCALATED_LONG_OUTPUT',
      labelEn: 'Escalated to Render: Extended Output / Deep Analysis',
      labelFa: 'ارتقای خودکار به Render: خروجی طولانی / تحلیل عمیق',
    });
  }

  if (hasHeavyToolsSetting(requestContext)) {
    return buildDecisionResult({
      primary: 'render',
      fallback: 'vercel',
      normalizedPath,
      renderBase,
      reasonCode: 'ESCALATED_HEAVY_TOOLS',
      labelEn: 'Escalated to Render: Web Research / Solver / Audio Pipeline',
      labelFa: 'ارتقای خودکار به Render: ابزارهای سنگین وب، حل‌گر یا صوت',
    });
  }

  if (hasLargePayloadSetting(requestContext)) {
    return buildDecisionResult({
      primary: 'render',
      fallback: 'vercel',
      normalizedPath,
      renderBase,
      reasonCode: 'ESCALATED_LARGE_PAYLOAD',
      labelEn: 'Escalated to Render: Large Payload or Long Conversation Context',
      labelFa: 'ارتقای خودکار به Render: حجم بالای پیام یا پیوست‌ها',
    });
  }

  return buildDecisionResult({
    primary: 'vercel',
    fallback: 'render',
    normalizedPath,
    renderBase,
    reasonCode: 'FAST_MODEL_VERCEL',
    labelEn: 'Fast Direct Model — Vercel Direct (Render standby)',
    labelFa: 'مدل سریع مستقیم — اجرای مستقیم Vercel (پشتیبان Render)',
  });
}

export function resolveSmartAiTarget(input: SmartAiTargetInput): AiRouteResolution {
  return resolveAiBackendTarget(input);
}

export interface AiFallbackFetchOptions
  extends Omit<AiBackendRequestContext, 'apiPath' | 'body'> {
  fetchImpl?: typeof fetch;
  onFallback?: (reason: string) => void;
  onRouteResolved?: (
    routePath: AiRoutePath,
    target: AiRouteTarget,
    decision?: AiRouteResolution
  ) => void;
}

function hasExplicitRoutingContext(options: AiFallbackFetchOptions): boolean {
  return (
    options.routingMode !== undefined ||
    options.modelId !== undefined ||
    options.resolvedModelId !== undefined ||
    options.isPipeline !== undefined ||
    options.thinkingLevel !== undefined ||
    options.reasoningEffort !== undefined ||
    options.thinkingBudget !== undefined ||
    options.maxTokens !== undefined ||
    options.longOutput !== undefined ||
    options.deepAnalysis !== undefined ||
    options.webScrape !== undefined ||
    options.deepResearch !== undefined ||
    options.cuoptSkills !== undefined ||
    options.multiStepTools !== undefined ||
    options.hasAudio !== undefined ||
    options.audioInput !== undefined ||
    options.payloadBytes !== undefined ||
    options.historyCount !== undefined ||
    options.messageCount !== undefined ||
    options.promptChars !== undefined ||
    options.attachmentCount !== undefined
  );
}

async function executePlannedFetch(
  plan: AiRouteResolution,
  fetchFn: typeof fetch,
  init: RequestInit | undefined,
  options: AiFallbackFetchOptions
): Promise<Response> {
  if (plan.primaryOrigin === 'vercel') {
    const payloadCheck = checkVercelPayloadLimit(init?.body);
    if (!payloadCheck.ok) {
      if (plan.fallbackOrigin === 'render' && plan.fallbackUrl) {
        options.onFallback?.('Payload exceeds 3.5 MB Vercel cap; escalating to Render');
        const escalatedPlan: AiRouteResolution = {
          ...plan,
          primary: 'render',
          fallback: 'vercel',
          primaryOrigin: 'render',
          routePath: 'render-ai',
          reasonCode: 'ESCALATED_LARGE_PAYLOAD',
        };
        options.onRouteResolved?.('render-ai', 'render', escalatedPlan);
        return fetchFn(plan.fallbackUrl, init);
      }
      return buildVercelPayloadTooLargeResponse(payloadCheck.bytes, payloadCheck.limitBytes);
    }
  }

  options.onRouteResolved?.(plan.routePath, plan.primaryOrigin, plan);

  if (plan.primaryOrigin === 'vercel' && !plan.fallbackUrl) {
    return fetchFn(plan.primaryUrl, init);
  }

  try {
    const response = await fetchFn(plan.primaryUrl, init);
    if (!plan.fallbackUrl || !shouldFallbackResponse(response)) {
      return response;
    }
    try {
      await response.body?.cancel();
    } catch {
      // Ignore stream cancel error before fallback retry
    }
    options.onFallback?.(`HTTP ${response.status} from ${plan.primaryUrl}`);
  } catch (err) {
    if (isManualAbortLike(err, init?.signal) || !plan.fallbackUrl) {
      throw err;
    }
    const reason = err instanceof Error ? err.message : String(err);
    options.onFallback?.(`Network error from ${plan.primaryUrl}: ${reason}`);
  }

  if (plan.fallbackOrigin === 'vercel') {
    const payloadCheck = checkVercelPayloadLimit(init?.body);
    if (!payloadCheck.ok) {
      return buildVercelPayloadTooLargeResponse(payloadCheck.bytes, payloadCheck.limitBytes);
    }
    options.onRouteResolved?.('vercel-failover', 'vercel', {
      ...plan,
      routePath: 'vercel-failover',
    });
  } else if (plan.fallbackOrigin === 'render') {
    options.onRouteResolved?.('render-ai', 'render', {
      ...plan,
      routePath: 'render-ai',
    });
  }

  return fetchFn(plan.fallbackUrl!, init);
}

/**
 * Fetches an AI/Scraper endpoint using duration-aware Smart Split routing or
 * Render-first fallback logic, enforcing Vercel payload guardrails and manual aborts.
 */
export async function fetchAiWithVercelFallback(
  apiPath: string,
  init: RequestInit = {},
  options: AiFallbackFetchOptions = {}
): Promise<Response> {
  const normalizedPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const fetchFn = options.fetchImpl ?? globalThis.fetch.bind(globalThis);

  const plan: AiRouteResolution = hasExplicitRoutingContext(options)
    ? resolveAiBackendTarget({
        ...options,
        apiPath: normalizedPath,
        routingMode: options.routingMode ?? 'smart-split',
        body: init.body,
      })
    : (() => {
        const renderBase =
          options.baseUrl !== undefined
            ? getLongAiApiBaseUrl(options.baseUrl)
            : getLongAiApiBaseUrl();
        return renderBase
          ? buildDecisionResult({
              primary: 'render',
              fallback: 'vercel',
              normalizedPath,
              renderBase,
              reasonCode: 'ADMIN_OVERRIDE_RENDER',
              labelEn: 'Render Primary (Vercel standby)',
              labelFa: 'اولویت Render (پشتیبان Vercel)',
            })
          : buildDecisionResult({
              primary: 'vercel',
              fallback: null,
              normalizedPath,
              renderBase,
              reasonCode: 'RENDER_UNCONFIGURED',
              labelEn: 'Render AI Backend unconfigured — routed via Vercel Direct',
              labelFa: 'بک‌اند Render تنظیم نشده — اجرا روی Vercel',
            });
      })();

  return executePlannedFetch(plan, fetchFn, init, options);
}

/**
 * Wraps `fetchImpl` so streaming transports (`zeroTimeoutStreamFetch`) targeting a
 * cross-origin Render URL transparently fall back to same-origin `fallbackApiPath`
 * on network failure or HTTP 502/503/504/`X-Fallback-Hint` cold-start responses,
 * while also enforcing `vercel-only`, duration-aware `smart-split`, and Vercel body caps.
 */
export function createVercelFallbackFetch(
  fallbackApiPath: string,
  options: AiFallbackFetchOptions = {}
): typeof fetch {
  const normalizedFallback = fallbackApiPath.startsWith('/')
    ? fallbackApiPath
    : `/${fallbackApiPath}`;
  const baseFetch = options.fetchImpl ?? globalThis.fetch.bind(globalThis);

  return (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const urlStr =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    const extractedBase =
      options.baseUrl ??
      (isCrossOriginAbsoluteUrl(urlStr) ? new URL(urlStr).origin : undefined);

    if (options.routingMode !== undefined || hasExplicitRoutingContext(options)) {
      const plan = resolveAiBackendTarget({
        ...options,
        apiPath: normalizedFallback,
        routingMode: options.routingMode ?? 'smart-split',
        isPipeline: options.isPipeline ?? true,
        baseUrl: extractedBase,
        body: init?.body,
      });
      return executePlannedFetch(plan, baseFetch, init, options);
    }

    if (!isCrossOriginAbsoluteUrl(urlStr)) {
      const payloadCheck = checkVercelPayloadLimit(init?.body);
      if (!payloadCheck.ok) {
        return buildVercelPayloadTooLargeResponse(
          payloadCheck.bytes,
          payloadCheck.limitBytes
        );
      }
      options.onRouteResolved?.('vercel-direct', 'vercel');
      return baseFetch(input, init);
    }

    options.onRouteResolved?.('render-ai', 'render');

    try {
      const response = await baseFetch(input, init);
      if (!shouldFallbackResponse(response)) {
        return response;
      }
      try {
        await response.body?.cancel();
      } catch {
        // Ignore stream cancel error
      }
      options.onFallback?.(`HTTP ${response.status} from ${urlStr}`);
    } catch (err) {
      if (isManualAbortLike(err, init?.signal)) {
        throw err;
      }
      const reason = err instanceof Error ? err.message : String(err);
      options.onFallback?.(`Network error from ${urlStr}: ${reason}`);
    }

    const payloadCheck = checkVercelPayloadLimit(init?.body);
    if (!payloadCheck.ok) {
      return buildVercelPayloadTooLargeResponse(
        payloadCheck.bytes,
        payloadCheck.limitBytes
      );
    }
    options.onRouteResolved?.('vercel-failover', 'vercel');
    return baseFetch(normalizedFallback, init);
  }) as typeof fetch;
}
