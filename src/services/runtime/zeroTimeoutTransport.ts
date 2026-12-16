/**
 * Universal Zero-Timeout & Patient-Wait Runtime Transport
 *
 * Global Law: NEVER kill, abort, or time out any LLM call, reasoning model,
 * orchestrator stage, crawler, tool, or playground run due to long thinking or
 * queuing time. AbortController is bound EXCLUSIVELY to manual user Cancel/Stop
 * actions.
 */

export const ZERO_TIMEOUT: null = null;
export const DEFAULT_HEARTBEAT_INTERVAL_MS = 12_000;
export const MIN_HEARTBEAT_INTERVAL_MS = 10_000;
export const MAX_HEARTBEAT_INTERVAL_MS = 15_000;

export interface SseHeartbeatPayload {
  jobId: string;
  mode: string;
  stage: string;
  activeModelOrTool: string;
  elapsedMs: number;
  timestamp: string;
}

export interface ParsedSseEvent {
  event: string;
  data: string;
  id?: string;
}

export interface ZeroTimeoutStreamOptions {
  url: string;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  headers?: Record<string, string>;
  body?: unknown;
  /**
   * Bound ONLY to explicit user "Stop / Cancel" actions.
   * Never attach AbortSignal.timeout(...) or timer-based aborts here.
   */
  signal?: AbortSignal;
  /** Always null (infinite wait) by design. */
  timeout?: null;
  onOpen?: (response: Response) => void;
  onEvent?: (event: ParsedSseEvent) => void;
  onHeartbeat?: (payload: SseHeartbeatPayload) => void;
  onJson?: (payload: unknown) => void;
  fetchImpl?: typeof fetch;
}

export interface ZeroTimeoutStreamResult {
  status: number;
  contentType: string;
  eventsReceived: number;
  heartbeatsReceived: number;
  elapsedMs: number;
  jsonBody?: unknown;
  textBody?: string;
}

export interface HttpServerLike {
  requestTimeout?: number;
  timeout?: number;
  headersTimeout?: number;
  keepAliveTimeout?: number;
}

export interface HttpResponseLike {
  setHeader(name: string, value: string | number | readonly string[]): unknown;
  flushHeaders?: () => void;
  write(chunk: string): boolean;
  writableEnded?: boolean;
  destroyed?: boolean;
}

/**
 * Configures a Node.js HTTP/HTTPS server instance so long-running streaming
 * responses (reasoning models, multi-agent pipelines, deep crawls) are NEVER
 * terminated by Node's default 5-minute requestTimeout or 60s headersTimeout.
 */
export function configureZeroTimeoutHttpServer<T extends HttpServerLike>(
  server: T
): T {
  server.requestTimeout = 0;
  server.timeout = 0;
  server.headersTimeout = 0;
  server.keepAliveTimeout = 0;
  return server;
}

/**
 * Standard proxy-safe SSE headers preventing buffering and 504 gateway
 * timeouts across Nginx, Cloudflare, Vercel, and Render.
 */
export const ZERO_TIMEOUT_SSE_HEADERS: Readonly<Record<string, string>> = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  'X-Accel-Buffering': 'no',
  'Cache-Control': 'no-cache, no-transform',
  Connection: 'keep-alive',
};

export function applyZeroTimeoutSseHeaders(res: HttpResponseLike): void {
  for (const [key, value] of Object.entries(ZERO_TIMEOUT_SSE_HEADERS)) {
    res.setHeader(key, value);
  }
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }
}

export function formatSseEventFrame(
  eventName: string,
  payload: unknown,
  id?: string
): string {
  const serialized =
    typeof payload === 'string' ? payload : JSON.stringify(payload);
  const lines: string[] = [];
  if (id) {
    lines.push(`id: ${id}`);
  }
  if (eventName && eventName !== 'message') {
    lines.push(`event: ${eventName}`);
  }
  for (const dataLine of serialized.split(/\r?\n/)) {
    lines.push(`data: ${dataLine}`);
  }
  lines.push('', '');
  return lines.join('\n');
}

export interface HeartbeatEmitterHandle {
  updateStage(stage: string, activeModelOrTool?: string): void;
  stop(): void;
  getElapsedMs(): number;
}

/**
 * Emits `event: heartbeat` SSE frames every 10–15s so intermediate proxies
 * (Vercel, Render, Nginx, Cloudflare) never drop an actively thinking request.
 */
export function startSseHeartbeat(
  res: HttpResponseLike,
  initial: {
    jobId: string;
    mode: string;
    stage: string;
    activeModelOrTool: string;
    intervalMs?: number;
  }
): HeartbeatEmitterHandle {
  const startedAt = Date.now();
  let currentStage = initial.stage;
  let currentActor = initial.activeModelOrTool;
  const clampedInterval = Math.min(
    MAX_HEARTBEAT_INTERVAL_MS,
    Math.max(
      MIN_HEARTBEAT_INTERVAL_MS,
      initial.intervalMs ?? DEFAULT_HEARTBEAT_INTERVAL_MS
    )
  );

  let stopped = false;

  const emit = () => {
    if (stopped || res.writableEnded || res.destroyed) {
      stop();
      return;
    }
    const payload: SseHeartbeatPayload = {
      jobId: initial.jobId,
      mode: initial.mode,
      stage: currentStage,
      activeModelOrTool: currentActor,
      elapsedMs: Date.now() - startedAt,
      timestamp: new Date().toISOString(),
    };
    try {
      res.write(formatSseEventFrame('heartbeat', payload));
    } catch {
      stop();
    }
  };

  const timer = setInterval(emit, clampedInterval);
  if (typeof timer === 'object' && timer !== null && 'unref' in timer) {
    (timer as { unref?: () => void }).unref?.();
  }

  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
  };

  return {
    updateStage(stage: string, activeModelOrTool?: string) {
      currentStage = stage;
      if (activeModelOrTool !== undefined) {
        currentActor = activeModelOrTool;
      }
    },
    stop,
    getElapsedMs: () => Date.now() - startedAt,
  };
}

/**
 * Incremental SSE frame parser handling arbitrary chunk boundaries, CRLF/LF,
 * multi-line `data:` blocks, comments (`:`), and custom `event:` names.
 */
export function createSseStreamParser(
  onEvent: (event: ParsedSseEvent) => void
): { push(chunk: string): void; flush(): void } {
  let buffer = '';
  let eventName = 'message';
  let eventId: string | undefined;
  let dataLines: string[] = [];

  const dispatch = () => {
    if (dataLines.length === 0) {
      eventName = 'message';
      eventId = undefined;
      return;
    }
    const payload: ParsedSseEvent = {
      event: eventName || 'message',
      data: dataLines.join('\n'),
      ...(eventId !== undefined ? { id: eventId } : {}),
    };
    eventName = 'message';
    eventId = undefined;
    dataLines = [];
    onEvent(payload);
  };

  const processLine = (rawLine: string) => {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    if (line === '') {
      dispatch();
      return;
    }
    if (line.startsWith(':')) {
      return;
    }
    const colonIdx = line.indexOf(':');
    const field = colonIdx === -1 ? line : line.slice(0, colonIdx);
    let value = colonIdx === -1 ? '' : line.slice(colonIdx + 1);
    if (value.startsWith(' ')) {
      value = value.slice(1);
    }
    if (field === 'event') {
      eventName = value || 'message';
    } else if (field === 'data') {
      dataLines.push(value);
    } else if (field === 'id') {
      eventId = value;
    }
  };

  return {
    push(chunk: string) {
      buffer += chunk;
      let nl = buffer.indexOf('\n');
      while (nl !== -1) {
        const line = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 1);
        processLine(line);
        nl = buffer.indexOf('\n');
      }
    },
    flush() {
      if (buffer.length > 0) {
        processLine(buffer);
        buffer = '';
      }
      dispatch();
    },
  };
}

/**
 * Checks whether an error was caused by explicit user cancellation via
 * AbortController.
 */
export function isManualAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: unknown }).name;
  return name === 'AbortError';
}

export class ZeroTimeoutHttpError extends Error {
  public readonly status: number;
  public readonly body: string;
  public readonly parsedBody?: unknown;
  public readonly retryAfterMs?: number;

  constructor(
    status: number,
    body: string,
    parsedBody?: unknown,
    retryAfterMs?: number
  ) {
    const msg =
      parsedBody &&
      typeof parsedBody === 'object' &&
      'error' in parsedBody &&
      typeof (parsedBody as { error?: unknown }).error === 'string'
        ? (parsedBody as { error: string }).error
        : `HTTP ${status}: ${body.slice(0, 240) || 'Request failed'}`;
    super(msg);
    this.name = 'ZeroTimeoutHttpError';
    this.status = status;
    this.body = body;
    this.parsedBody = parsedBody;
    this.retryAfterMs = retryAfterMs;
  }
}

function parseRetryAfterMs(headerVal: string | null): number | undefined {
  if (!headerVal) return undefined;
  const numeric = Number(headerVal);
  if (Number.isFinite(numeric) && numeric >= 0) {
    return Math.round(numeric * 1000);
  }
  const dateMs = Date.parse(headerVal);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return undefined;
}

/**
 * Unified zero-timeout streaming fetch/SSE client.
 * Waits patiently with NO timeout whatsoever until the server completes or
 * the user manually cancels via `options.signal`.
 */
export async function zeroTimeoutStreamFetch(
  options: ZeroTimeoutStreamOptions
): Promise<ZeroTimeoutStreamResult> {
  const startedAt = Date.now();
  const fetchFn = options.fetchImpl ?? fetch;
  const headers: Record<string, string> = {
    Accept: 'text/event-stream, application/json',
    ...options.headers,
  };

  let serializedBody: BodyInit | undefined;
  if (options.body !== undefined) {
    if (
      typeof options.body === 'string' ||
      options.body instanceof FormData ||
      options.body instanceof Blob ||
      options.body instanceof ArrayBuffer
    ) {
      serializedBody = options.body as BodyInit;
    } else {
      serializedBody = JSON.stringify(options.body);
      if (!headers['Content-Type'] && !headers['content-type']) {
        headers['Content-Type'] = 'application/json';
      }
    }
  }

  const response = await fetchFn(options.url, {
    method: options.method ?? (options.body !== undefined ? 'POST' : 'GET'),
    headers,
    body: serializedBody,
    signal: options.signal,
  });

  if (!response.ok) {
    const rawText = await response.text().catch(() => '');
    let parsed: unknown;
    try {
      parsed = rawText ? JSON.parse(rawText) : undefined;
    } catch {
      parsed = undefined;
    }
    throw new ZeroTimeoutHttpError(
      response.status,
      rawText,
      parsed,
      parseRetryAfterMs(response.headers.get('retry-after'))
    );
  }

  options.onOpen?.(response);

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  let eventsReceived = 0;
  let heartbeatsReceived = 0;

  if (contentType.includes('text/event-stream') && response.body) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    const parser = createSseStreamParser((evt) => {
      eventsReceived += 1;
      if (evt.event === 'heartbeat') {
        heartbeatsReceived += 1;
        if (options.onHeartbeat) {
          try {
            const parsed = JSON.parse(evt.data) as SseHeartbeatPayload;
            options.onHeartbeat(parsed);
          } catch {
            // Ignore malformed heartbeat payload
          }
        }
      }
      options.onEvent?.(evt);
    });

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          parser.push(decoder.decode(value, { stream: true }));
        }
      }
      const tail = decoder.decode();
      if (tail) parser.push(tail);
      parser.flush();
    } finally {
      reader.releaseLock();
    }

    return {
      status: response.status,
      contentType,
      eventsReceived,
      heartbeatsReceived,
      elapsedMs: Date.now() - startedAt,
    };
  }

  const textBody = await response.text();
  let jsonBody: unknown;
  if (contentType.includes('application/json')) {
    try {
      jsonBody = textBody ? JSON.parse(textBody) : undefined;
      options.onJson?.(jsonBody);
    } catch {
      jsonBody = undefined;
    }
  }

  return {
    status: response.status,
    contentType,
    eventsReceived,
    heartbeatsReceived,
    elapsedMs: Date.now() - startedAt,
    jsonBody,
    textBody,
  };
}

export interface PatientRetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  signal?: AbortSignal;
  isTransientError?: (error: unknown) => boolean;
  onRetry?: (info: {
    attempt: number;
    maxAttempts: number;
    delayMs: number;
    error: unknown;
  }) => void;
}

/**
 * Classifies genuinely transient transport/rate-limit errors (429, 502, 503,
 * socket resets). Deliberately returns `false` for manual user aborts and
 * never treats slow responses as retryable timeouts.
 */
export function isTransientNetworkOrRateError(error: unknown): boolean {
  if (isManualAbortError(error)) return false;
  if (error instanceof ZeroTimeoutHttpError) {
    return (
      error.status === 429 ||
      error.status === 502 ||
      error.status === 503 ||
      error.status === 520 ||
      error.status === 522 ||
      error.status === 524
    );
  }
  if (error && typeof error === 'object') {
    const status = (error as { status?: unknown }).status;
    if (status === 429 || status === 502 || status === 503) return true;
    const code = String((error as { code?: unknown }).code ?? '').toUpperCase();
    if (
      [
        'ECONNRESET',
        'ECONNREFUSED',
        'EPIPE',
        'ENOTFOUND',
        'UND_ERR_SOCKET',
        'UND_ERR_CONNECT_TIMEOUT',
      ].includes(code)
    ) {
      return true;
    }
  }
  const message =
    error instanceof Error ? error.message : String(error ?? '');
  return /\b(429|rate[_\s-]?limit|too many requests|socket hang up|econnreset|network error|failed to fetch|temporarily unavailable)\b/i.test(
    message
  );
}

export function abortableSleep(
  ms: number,
  signal?: AbortSignal
): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const err = new Error('Operation cancelled by user');
      err.name = 'AbortError';
      reject(err);
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      const err = new Error('Operation cancelled by user');
      err.name = 'AbortError';
      reject(err);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Patient retry wrapper with generous exponential backoff + jitter for
 * transient 429 / socket errors. Never falls back or aborts due to slowness.
 */
export async function withPatientRetry<T>(
  task: (attempt: number) => Promise<T>,
  options: PatientRetryOptions = {}
): Promise<T> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 4);
  const baseDelayMs = Math.max(250, options.baseDelayMs ?? 1_500);
  const maxDelayMs = Math.max(baseDelayMs, options.maxDelayMs ?? 30_000);
  const checkTransient =
    options.isTransientError ?? isTransientNetworkOrRateError;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (options.signal?.aborted) {
      const err = new Error('Operation cancelled by user');
      err.name = 'AbortError';
      throw err;
    }
    try {
      return await task(attempt);
    } catch (err) {
      lastError = err;
      if (attempt >= maxAttempts || !checkTransient(err)) {
        throw err;
      }
      const retryAfter =
        err instanceof ZeroTimeoutHttpError && err.retryAfterMs
          ? err.retryAfterMs
          : undefined;
      const exponential = Math.min(
        maxDelayMs,
        baseDelayMs * Math.pow(2, attempt - 1)
      );
      const jitter = Math.round(exponential * (0.1 + Math.random() * 0.25));
      const delayMs = Math.min(
        maxDelayMs,
        retryAfter !== undefined ? Math.max(retryAfter, baseDelayMs) : exponential + jitter
      );
      options.onRetry?.({ attempt, maxAttempts, delayMs, error: err });
      await abortableSleep(delayMs, options.signal);
    }
  }
  throw lastError;
}

export interface SettledTaskSummary<T> {
  key: string;
  status: 'fulfilled' | 'rejected';
  value?: T;
  reason?: unknown;
  elapsedMs: number;
}

/**
 * Patient parallel fan-out built on `Promise.allSettled`. Waits for EVERY
 * specialist/tool task to finish naturally (no race timeouts) so slow deep
 * reasoning models are never dropped while still isolating individual failures.
 */
export async function runAllSettledPatiently<T>(
  tasks: ReadonlyArray<{ key: string; run: () => Promise<T> }>
): Promise<SettledTaskSummary<T>[]> {
  const wrapped = tasks.map(async (item): Promise<SettledTaskSummary<T>> => {
    const startedAt = Date.now();
    try {
      const value = await item.run();
      return {
        key: item.key,
        status: 'fulfilled',
        value,
        elapsedMs: Date.now() - startedAt,
      };
    } catch (reason) {
      return {
        key: item.key,
        status: 'rejected',
        reason,
        elapsedMs: Date.now() - startedAt,
      };
    }
  });
  const settled = await Promise.allSettled(wrapped);
  return settled.map((entry, idx) =>
    entry.status === 'fulfilled'
      ? entry.value
      : {
          key: tasks[idx]?.key ?? `task_${idx}`,
          status: 'rejected',
          reason: entry.reason,
          elapsedMs: 0,
        }
  );
}
