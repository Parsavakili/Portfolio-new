import type {
  OrchestrationLiveState,
  PromptEngineDebugMeta,
} from '../../services/promptEngine';
import type { ChatWebMedia } from '../../utils/chatHistoryStorage';
import type { ChatMessage } from './types';

export const PENDING_CHAT_JOB_TTL_MS = 10 * 60 * 1000; // 600,000 ms (10 minutes)
export const PENDING_CHAT_JOB_STORAGE_KEY = 'pv_pending_chat_jobs_v1';
export const PENDING_CHAT_JOB_POLL_INTERVAL_MS = 1_200;
const MAX_STORED_PENDING_JOBS = 10;

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
}

export interface PendingChatJobPromptPayload {
  rawPrompt: string;
  language: string;
  selectedModel: string;
  webScrape: boolean;
  artifactMode: boolean;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
}

export interface PendingChatJobRecord {
  jobId: string;
  resumeToken?: string;
  conversationId: string;
  userMessageId?: string;
  userMessageText?: string;
  assistantMessageId: string;
  backendBaseUrl: string;
  promptPayload?: PendingChatJobPromptPayload;
  startedAt: number;
  updatedAt: number;
  retriedOnce?: boolean;
}

export interface RemoteChatJobSnapshot {
  jobId: string;
  status: 'queued' | 'running' | 'done' | 'error' | 'cancelled';
  queuePosition?: number;
  estimatedWaitSec?: number;
  content: string;
  thinking: string;
  metadata: Record<string, unknown>;
  error: string | null;
  createdAt?: number;
  updatedAt: number;
}

export type PollRemoteChatJobResult =
  | {
      ok: true;
      status: number;
      snapshot: RemoteChatJobSnapshot;
    }
  | {
      ok: false;
      status: number;
      notFound: boolean;
      authError: boolean;
      networkError: boolean;
      error: string;
    };

function resolveDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Storage access blocked (private browsing / sandboxed iframe)
  }
  return null;
}

export function generateClientJobId(): string {
  const ts = Date.now().toString(36);
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(8);
      crypto.getRandomValues(bytes);
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      return `cj_${ts}_${hex}`;
    }
  } catch {
    // Fallback below
  }
  const rand = Math.random().toString(36).slice(2, 12);
  return `cj_${ts}_${rand}`;
}

export function isPendingChatJobExpired(
  job: Pick<PendingChatJobRecord, 'startedAt' | 'updatedAt'>,
  nowMs: number = Date.now()
): boolean {
  const anchor = Number.isFinite(job.startedAt) ? job.startedAt : job.updatedAt;
  if (!Number.isFinite(anchor)) return true;
  return nowMs - anchor > PENDING_CHAT_JOB_TTL_MS;
}

function isValidPendingJobRecord(raw: unknown): raw is PendingChatJobRecord {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const rec = raw as Record<string, unknown>;
  return (
    typeof rec.jobId === 'string' &&
    rec.jobId.trim().length > 0 &&
    typeof rec.conversationId === 'string' &&
    typeof rec.assistantMessageId === 'string' &&
    rec.assistantMessageId.trim().length > 0 &&
    typeof rec.backendBaseUrl === 'string' &&
    typeof rec.startedAt === 'number' &&
    Number.isFinite(rec.startedAt) &&
    typeof rec.updatedAt === 'number' &&
    Number.isFinite(rec.updatedAt)
  );
}

function writePendingJobsList(jobs: PendingChatJobRecord[], storage: StorageLike | null): void {
  if (!storage) return;
  try {
    if (jobs.length === 0) {
      if (typeof storage.removeItem === 'function') {
        storage.removeItem(PENDING_CHAT_JOB_STORAGE_KEY);
      } else {
        storage.setItem(PENDING_CHAT_JOB_STORAGE_KEY, '[]');
      }
      return;
    }
    storage.setItem(
      PENDING_CHAT_JOB_STORAGE_KEY,
      JSON.stringify(jobs.slice(0, MAX_STORED_PENDING_JOBS))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPendingChatJobs(
  storage: StorageLike | null = resolveDefaultStorage(),
  nowMs: number = Date.now()
): {
  active: PendingChatJobRecord[];
  expired: PendingChatJobRecord[];
} {
  if (!storage) return { active: [], expired: [] };
  let raw: string | null = null;
  try {
    raw = storage.getItem(PENDING_CHAT_JOB_STORAGE_KEY);
  } catch {
    return { active: [], expired: [] };
  }
  if (!raw) return { active: [], expired: [] };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    writePendingJobsList([], storage);
    return { active: [], expired: [] };
  }

  if (!Array.isArray(parsed)) {
    writePendingJobsList([], storage);
    return { active: [], expired: [] };
  }

  const active: PendingChatJobRecord[] = [];
  const expired: PendingChatJobRecord[] = [];
  let dirty = false;

  for (const item of parsed) {
    if (!isValidPendingJobRecord(item)) {
      dirty = true;
      continue;
    }
    if (isPendingChatJobExpired(item, nowMs)) {
      expired.push(item);
      dirty = true;
    } else {
      active.push(item);
    }
  }

  active.sort((a, b) => b.updatedAt - a.updatedAt);
  if (dirty || active.length > MAX_STORED_PENDING_JOBS) {
    writePendingJobsList(active.slice(0, MAX_STORED_PENDING_JOBS), storage);
  }

  return {
    active: active.slice(0, MAX_STORED_PENDING_JOBS),
    expired,
  };
}

export function savePendingChatJob(
  job: PendingChatJobRecord,
  storage: StorageLike | null = resolveDefaultStorage(),
  nowMs: number = Date.now()
): PendingChatJobRecord[] {
  const { active } = loadPendingChatJobs(storage, nowMs);
  const filtered = active.filter(
    (entry) =>
      entry.jobId !== job.jobId &&
      entry.assistantMessageId !== job.assistantMessageId
  );
  const next: PendingChatJobRecord[] = [
    {
      ...job,
      updatedAt: nowMs,
    },
    ...filtered,
  ].slice(0, MAX_STORED_PENDING_JOBS);
  writePendingJobsList(next, storage);
  return next;
}

export function updatePendingChatJob(
  jobId: string,
  patch: Partial<PendingChatJobRecord> & { nextJobId?: string },
  storage: StorageLike | null = resolveDefaultStorage(),
  nowMs: number = Date.now()
): PendingChatJobRecord | null {
  const { active } = loadPendingChatJobs(storage, nowMs);
  let updatedRecord: PendingChatJobRecord | null = null;
  const next = active.map((entry) => {
    if (entry.jobId !== jobId) return entry;
    const { nextJobId, ...restPatch } = patch;
    updatedRecord = {
      ...entry,
      ...restPatch,
      jobId: nextJobId && nextJobId.trim() ? nextJobId.trim() : entry.jobId,
      updatedAt: nowMs,
    };
    return updatedRecord;
  });
  if (updatedRecord) {
    writePendingJobsList(next, storage);
  }
  return updatedRecord;
}

export function removePendingChatJob(
  jobIdOrAssistantMessageId: string,
  storage: StorageLike | null = resolveDefaultStorage(),
  nowMs: number = Date.now()
): void {
  if (!jobIdOrAssistantMessageId) return;
  const { active } = loadPendingChatJobs(storage, nowMs);
  const next = active.filter(
    (entry) =>
      entry.jobId !== jobIdOrAssistantMessageId &&
      entry.assistantMessageId !== jobIdOrAssistantMessageId
  );
  writePendingJobsList(next, storage);
}

/**
 * Distinguishes transient browser/mobile backgrounding or network disconnects
 * from explicit user cancellation and real server-side errors.
 */
export function isLikelyBackgroundDisconnectError(
  err: unknown,
  userStopped: boolean,
  isDocumentHidden: boolean = false
): boolean {
  if (userStopped) return false;
  if (isDocumentHidden) return true;
  if (!err) return true;

  const name = err instanceof Error ? err.name : '';
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : String(err);

  if (name === 'AbortError' || name === 'TypeError') {
    return true;
  }

  return /failed to fetch|load failed|networkerror|network error|err_network|err_internet|err_connection|internet connection appears to be offline|body stream|unexpected end|stream closed|terminated|econnreset|socket|connection was interrupted|disconnected/i.test(
    message
  );
}

export function buildChatJobUrl(
  backendBaseUrl: string,
  jobId: string,
  suffix = ''
): string {
  const cleanBase = (backendBaseUrl || '').trim().replace(/\/+$/, '');
  const path = `/api/chat/jobs/${encodeURIComponent(jobId)}${suffix}`;
  return cleanBase ? `${cleanBase}${path}` : path;
}

export async function pollRemoteChatJob(opts: {
  backendBaseUrl: string;
  jobId: string;
  resumeToken: string;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}): Promise<PollRemoteChatJobResult> {
  const fetchFn = opts.fetchImpl ?? fetch;
  const url = buildChatJobUrl(opts.backendBaseUrl, opts.jobId);
  try {
    const res = await fetchFn(url, {
      method: 'GET',
      cache: 'no-store',
      signal: opts.signal,
      headers: {
        Accept: 'application/json',
        'X-Chat-Resume-Token': opts.resumeToken,
      },
    });
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (res.ok && body && typeof body.status === 'string') {
      return {
        ok: true,
        status: res.status,
        snapshot: {
          jobId: typeof body.jobId === 'string' ? body.jobId : opts.jobId,
          status: body.status as RemoteChatJobSnapshot['status'],
          queuePosition:
            typeof body.queuePosition === 'number' ? body.queuePosition : undefined,
          estimatedWaitSec:
            typeof body.estimatedWaitSec === 'number' ? body.estimatedWaitSec : undefined,
          content: typeof body.content === 'string' ? body.content : '',
          thinking: typeof body.thinking === 'string' ? body.thinking : '',
          metadata:
            body.metadata && typeof body.metadata === 'object' && !Array.isArray(body.metadata)
              ? (body.metadata as Record<string, unknown>)
              : {},
          error: typeof body.error === 'string' ? body.error : null,
          createdAt: typeof body.createdAt === 'number' ? body.createdAt : undefined,
          updatedAt: typeof body.updatedAt === 'number' ? body.updatedAt : Date.now(),
        },
      };
    }

    const errMsg =
      body && typeof body.error === 'string'
        ? body.error
        : `HTTP ${res.status}`;
    return {
      ok: false,
      status: res.status,
      notFound: res.status === 404,
      authError: res.status === 401 || res.status === 403,
      networkError: false,
      error: errMsg,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      notFound: false,
      authError: false,
      networkError: true,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function cancelRemoteChatJob(opts: {
  backendBaseUrl: string;
  jobId: string;
  resumeToken: string;
  fetchImpl?: typeof fetch;
}): Promise<boolean> {
  if (!opts.jobId || !opts.resumeToken) return false;
  const fetchFn = opts.fetchImpl ?? fetch;
  const url = buildChatJobUrl(opts.backendBaseUrl, opts.jobId, '/cancel');
  try {
    const res = await fetchFn(url, {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Chat-Resume-Token': opts.resumeToken,
      },
      body: JSON.stringify({ resumeToken: opts.resumeToken }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function buildMessagePatchFromJobSnapshot(
  snapshot: RemoteChatJobSnapshot,
  isRtl: boolean
): Partial<ChatMessage> {
  const meta = snapshot.metadata ?? {};
  const rawDebugMeta =
    meta.debugMeta && typeof meta.debugMeta === 'object'
      ? ({ ...(meta.debugMeta as PromptEngineDebugMeta) } as PromptEngineDebugMeta)
      : undefined;
  const debugMeta =
    snapshot.thinking && rawDebugMeta && !rawDebugMeta.reasoningContent
      ? { ...rawDebugMeta, reasoningContent: snapshot.thinking }
      : rawDebugMeta;

  const isRunning = snapshot.status === 'running' || snapshot.status === 'queued';
  const isError = snapshot.status === 'error';

  const text = isError
    ? snapshot.error ||
      (isRtl
        ? 'در حال حاضر دریافت پاسخ ممکن نیست. لطفاً دوباره امتحان کنید.'
        : 'Unable to reach the assistant right now. Please try again.')
    : snapshot.content ||
      (snapshot.status === 'done'
        ? isRtl
          ? 'پاسخی دریافت نشد.'
          : 'No response received.'
        : '');

  return {
    text,
    isStreaming: isRunning,
    isSyncing: isRunning,
    isError,
    chatJobId: snapshot.jobId,
    ...(typeof meta.intent === 'string' ? { intent: meta.intent } : {}),
    ...(typeof meta.refinedPrompt === 'string'
      ? { refinedPrompt: meta.refinedPrompt }
      : {}),
    ...(debugMeta ? { debugMeta } : {}),
    ...(meta.webMedia && typeof meta.webMedia === 'object'
      ? { webMedia: meta.webMedia as ChatWebMedia }
      : {}),
    ...(meta.orchestrationData && typeof meta.orchestrationData === 'object'
      ? { orchestrationData: meta.orchestrationData as OrchestrationLiveState }
      : {}),
    ...(typeof meta.webScrapeUsed === 'boolean'
      ? { webScrapeUsed: meta.webScrapeUsed }
      : {}),
  };
}
