import crypto from 'node:crypto';
import type { Request, Response } from 'express';

export const CHAT_JOB_TTL_MS = 10 * 60 * 1000; // 600,000 ms (10 minutes)
export const CHAT_JOB_MAX_ENTRIES = 40;
export const CHAT_JOB_MAX_TEXT_BYTES = 250 * 1024; // 250 KB per job
const CHAT_JOB_CLEANUP_INTERVAL_MS = 60_000;

const CHAT_JOB_ID_REGEX = /^[A-Za-z0-9_-]{4,80}$/;
const CHAT_JOB_ROUTE_REGEX = /^\/api\/chat\/jobs\/([A-Za-z0-9_-]{4,80})(\/cancel)?\/?$/;

export type ChatJobStatus = 'queued' | 'running' | 'done' | 'error' | 'cancelled';

export interface ChatJobMetadata {
  model?: string;
  intent?: string;
  refinedPrompt?: string;
  debugMeta?: unknown;
  webMedia?: unknown;
  orchestrationData?: unknown;
  transcribedText?: string;
  guestRemaining?: number;
  guestLimit?: number;
  unlimited?: boolean;
  webScrapeUsed?: boolean;
  audioUnintelligible?: boolean;
  blocked?: boolean;
  targetLanguage?: string;
  errorCode?: string;
  retryAfterSec?: number;
  stage?: string;
  [key: string]: unknown;
}

export interface ChatJobRecord {
  jobId: string;
  resumeToken: string;
  status: ChatJobStatus;
  content: string;
  thinking: string;
  metadata: ChatJobMetadata;
  error: string | null;
  queuePosition?: number;
  estimatedWaitSec?: number;
  createdAt: number;
  updatedAt: number;
  abortController: AbortController;
  contentTruncated?: boolean;
  thinkingTruncated?: boolean;
}

export interface PublicChatJobSnapshot {
  jobId: string;
  status: ChatJobStatus;
  content: string;
  thinking: string;
  metadata: ChatJobMetadata;
  error: string | null;
  queuePosition?: number;
  estimatedWaitSec?: number;
  createdAt: number;
  updatedAt: number;
}

export type ChatJobResumeLookupResult =
  | {
      ok: true;
      job: ChatJobRecord;
      snapshot: PublicChatJobSnapshot;
    }
  | {
      ok: false;
      status: 401 | 403 | 404;
      code: 'CHAT_JOB_TOKEN_REQUIRED' | 'CHAT_JOB_TOKEN_INVALID' | 'CHAT_JOB_NOT_FOUND';
      error: string;
    };

const chatJobStoreMap = new Map<string, ChatJobRecord>();
let chatJobCleanupTimer: ReturnType<typeof setInterval> | null = null;

export function sanitizeClientJobId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!CHAT_JOB_ID_REGEX.test(trimmed)) return null;
  return trimmed;
}

function generateChatJobId(): string {
  return `cj_${crypto.randomBytes(12).toString('hex')}`;
}

function generateChatResumeToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

function timingSafeTokenEquals(expected: string, candidate: string): boolean {
  const expectedDigest = crypto.createHash('sha256').update(expected, 'utf8').digest();
  const candidateDigest = crypto.createHash('sha256').update(candidate, 'utf8').digest();
  return crypto.timingSafeEqual(expectedDigest, candidateDigest);
}

function clampUtf8Text(
  text: string,
  maxBytes: number = CHAT_JOB_MAX_TEXT_BYTES
): { text: string; truncated: boolean } {
  if (!text) return { text: '', truncated: false };
  const byteLen = Buffer.byteLength(text, 'utf8');
  if (byteLen <= maxBytes) {
    return { text, truncated: false };
  }
  const buf = Buffer.from(text, 'utf8').subarray(0, maxBytes);
  let sliced = buf.toString('utf8');
  // Trim trailing replacement character if a multi-byte sequence was split at the cap.
  while (sliced.endsWith('\uFFFD')) {
    sliced = sliced.slice(0, -1);
  }
  return { text: sliced, truncated: true };
}

function appendBoundedUtf8(
  current: string,
  addition: string,
  maxBytes: number = CHAT_JOB_MAX_TEXT_BYTES
): { text: string; truncated: boolean } {
  if (!addition) return { text: current, truncated: false };
  const currentBytes = Buffer.byteLength(current, 'utf8');
  if (currentBytes >= maxBytes) {
    return { text: current, truncated: true };
  }
  const remaining = maxBytes - currentBytes;
  const addBytes = Buffer.byteLength(addition, 'utf8');
  if (addBytes <= remaining) {
    return { text: current + addition, truncated: false };
  }
  const clampedAdd = clampUtf8Text(addition, remaining);
  return { text: current + clampedAdd.text, truncated: true };
}

function ensureChatJobCleanupTimer(): void {
  if (chatJobCleanupTimer) return;
  chatJobCleanupTimer = setInterval(() => {
    pruneChatJobs();
  }, CHAT_JOB_CLEANUP_INTERVAL_MS);
  if (typeof chatJobCleanupTimer.unref === 'function') {
    chatJobCleanupTimer.unref();
  }
}

export function stopChatJobCleanupTimer(): void {
  if (chatJobCleanupTimer) {
    clearInterval(chatJobCleanupTimer);
    chatJobCleanupTimer = null;
  }
}

export function pruneChatJobs(nowMs: number = Date.now()): number {
  let removed = 0;

  for (const [id, job] of chatJobStoreMap.entries()) {
    if (nowMs - job.updatedAt > CHAT_JOB_TTL_MS) {
      chatJobStoreMap.delete(id);
      removed += 1;
    }
  }

  if (chatJobStoreMap.size > CHAT_JOB_MAX_ENTRIES) {
    const ordered = Array.from(chatJobStoreMap.values()).sort((a, b) => {
      const aActive = a.status === 'running' || a.status === 'queued' ? 1 : 0;
      const bActive = b.status === 'running' || b.status === 'queued' ? 1 : 0;
      if (aActive !== bActive) return aActive - bActive;
      return a.updatedAt - b.updatedAt;
    });
    for (const job of ordered) {
      if (chatJobStoreMap.size <= CHAT_JOB_MAX_ENTRIES) break;
      chatJobStoreMap.delete(job.jobId);
      removed += 1;
    }
  }

  return removed;
}

export function createChatJob(
  clientJobId?: unknown,
  nowMs: number = Date.now()
): ChatJobRecord {
  pruneChatJobs(nowMs);
  ensureChatJobCleanupTimer();

  const sanitized = sanitizeClientJobId(clientJobId);
  const jobId =
    sanitized && !chatJobStoreMap.has(sanitized) ? sanitized : generateChatJobId();

  const record: ChatJobRecord = {
    jobId,
    resumeToken: generateChatResumeToken(),
    status: 'running',
    content: '',
    thinking: '',
    metadata: {},
    error: null,
    createdAt: nowMs,
    updatedAt: nowMs,
    abortController: new AbortController(),
  };

  chatJobStoreMap.set(jobId, record);
  pruneChatJobs(nowMs);
  return record;
}

export function getChatJobInternal(jobId: string): ChatJobRecord | undefined {
  return chatJobStoreMap.get(jobId);
}

export function appendChatJobDelta(
  jobId: string,
  deltaText: string,
  nowMs: number = Date.now()
): void {
  if (!deltaText) return;
  const job = chatJobStoreMap.get(jobId);
  if (!job || job.status === 'cancelled') return;
  const next = appendBoundedUtf8(job.content, deltaText, CHAT_JOB_MAX_TEXT_BYTES);
  job.content = next.text;
  if (next.truncated) job.contentTruncated = true;
  job.updatedAt = nowMs;
}

export function appendChatJobThinking(
  jobId: string,
  thinkingDelta: string,
  nowMs: number = Date.now()
): void {
  if (!thinkingDelta) return;
  const job = chatJobStoreMap.get(jobId);
  if (!job || job.status === 'cancelled') return;
  const next = appendBoundedUtf8(job.thinking, thinkingDelta, CHAT_JOB_MAX_TEXT_BYTES);
  job.thinking = next.text;
  if (next.truncated) job.thinkingTruncated = true;
  job.updatedAt = nowMs;
}

export function setChatJobQueued(
  jobId: string,
  queuePosition: number,
  estimatedWaitSec: number,
  nowMs: number = Date.now()
): void {
  const job = chatJobStoreMap.get(jobId);
  if (!job || job.status === 'cancelled' || job.status === 'done') return;
  job.status = 'queued';
  job.queuePosition = Math.max(1, Math.round(queuePosition));
  job.estimatedWaitSec = Math.max(1, Math.round(estimatedWaitSec));
  job.metadata.stage = 'queued';
  job.updatedAt = nowMs;
}

export function markChatJobRunning(
  jobId: string,
  nowMs: number = Date.now()
): void {
  const job = chatJobStoreMap.get(jobId);
  if (!job || job.status === 'cancelled' || job.status === 'done') return;
  job.status = 'running';
  job.queuePosition = undefined;
  job.estimatedWaitSec = undefined;
  job.updatedAt = nowMs;
}

export function mergeChatJobMetadata(
  jobId: string,
  patch: Partial<ChatJobMetadata>,
  nowMs: number = Date.now()
): void {
  const job = chatJobStoreMap.get(jobId);
  if (!job) return;
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) {
      job.metadata[key] = value;
    }
  }
  job.updatedAt = nowMs;
}

export function completeChatJob(
  jobId: string,
  finalContent?: string,
  metadataPatch?: Partial<ChatJobMetadata>,
  nowMs: number = Date.now()
): void {
  const job = chatJobStoreMap.get(jobId);
  if (!job || job.status === 'cancelled') return;
  if (typeof finalContent === 'string' && finalContent.length > 0) {
    const clamped = clampUtf8Text(finalContent, CHAT_JOB_MAX_TEXT_BYTES);
    job.content = clamped.text;
    if (clamped.truncated) job.contentTruncated = true;
  }
  if (metadataPatch) {
    for (const [key, value] of Object.entries(metadataPatch)) {
      if (value !== undefined) {
        job.metadata[key] = value;
      }
    }
  }
  job.status = 'done';
  job.error = null;
  job.updatedAt = nowMs;
}

export function failChatJob(
  jobId: string,
  errorMessage: string,
  metadataPatch?: Partial<ChatJobMetadata>,
  nowMs: number = Date.now()
): void {
  const job = chatJobStoreMap.get(jobId);
  if (!job || job.status === 'cancelled') return;
  if (metadataPatch) {
    for (const [key, value] of Object.entries(metadataPatch)) {
      if (value !== undefined) {
        job.metadata[key] = value;
      }
    }
  }
  job.status = 'error';
  job.error = String(errorMessage || 'Generation failed.').slice(0, 1200);
  job.updatedAt = nowMs;
}

export function cancelChatJob(
  jobId: string,
  nowMs: number = Date.now()
): ChatJobRecord | null {
  const job = chatJobStoreMap.get(jobId);
  if (!job) return null;
  job.status = 'cancelled';
  job.updatedAt = nowMs;
  if (!job.abortController.signal.aborted) {
    const abortErr = new Error('ABORTED_BY_USER');
    abortErr.name = 'AbortError';
    job.abortController.abort(abortErr);
  }
  return job;
}

export function toPublicChatJobSnapshot(job: ChatJobRecord): PublicChatJobSnapshot {
  return {
    jobId: job.jobId,
    status: job.status,
    content: job.content,
    thinking: job.thinking,
    metadata: { ...job.metadata },
    error: job.error,
    ...(typeof job.queuePosition === 'number' ? { queuePosition: job.queuePosition } : {}),
    ...(typeof job.estimatedWaitSec === 'number'
      ? { estimatedWaitSec: job.estimatedWaitSec }
      : {}),
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
  };
}

export function getChatJobForResume(
  jobId: string,
  resumeToken: string | null | undefined,
  nowMs: number = Date.now()
): ChatJobResumeLookupResult {
  const candidate = typeof resumeToken === 'string' ? resumeToken.trim() : '';
  if (!candidate) {
    return {
      ok: false,
      status: 401,
      code: 'CHAT_JOB_TOKEN_REQUIRED',
      error: 'Missing chat job resume token.',
    };
  }

  const sanitizedId = sanitizeClientJobId(jobId);
  if (!sanitizedId) {
    return {
      ok: false,
      status: 404,
      code: 'CHAT_JOB_NOT_FOUND',
      error: 'Chat job not found or expired.',
    };
  }

  const job = chatJobStoreMap.get(sanitizedId);
  if (!job || nowMs - job.updatedAt > CHAT_JOB_TTL_MS) {
    if (job) {
      chatJobStoreMap.delete(sanitizedId);
    }
    return {
      ok: false,
      status: 404,
      code: 'CHAT_JOB_NOT_FOUND',
      error: 'Chat job not found or expired.',
    };
  }

  if (!timingSafeTokenEquals(job.resumeToken, candidate)) {
    return {
      ok: false,
      status: 403,
      code: 'CHAT_JOB_TOKEN_INVALID',
      error: 'Invalid chat job resume token.',
    };
  }

  return {
    ok: true,
    job,
    snapshot: toPublicChatJobSnapshot(job),
  };
}

function extractChatResumeToken(req: Request, allowBody: boolean): string {
  const rawHeader = req.headers?.['x-chat-resume-token'];
  const headerVal = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  if (typeof headerVal === 'string' && headerVal.trim()) {
    return headerVal.trim();
  }

  const queryObj = req.query as Record<string, unknown> | undefined;
  const queryToken = queryObj?.token;
  if (typeof queryToken === 'string' && queryToken.trim()) {
    return queryToken.trim();
  }
  if (Array.isArray(queryToken) && typeof queryToken[0] === 'string' && queryToken[0].trim()) {
    return queryToken[0].trim();
  }

  if (allowBody && req.body && typeof req.body === 'object') {
    const bodyToken = (req.body as { resumeToken?: unknown }).resumeToken;
    if (typeof bodyToken === 'string' && bodyToken.trim()) {
      return bodyToken.trim();
    }
  }

  return '';
}

/**
 * Handles `GET /api/chat/jobs/:jobId` and `POST /api/chat/jobs/:jobId/cancel`
 * directly inside the shared Express middleware chain so both Render and Vercel
 * runtimes expose resumable chat jobs without modifying `api/index.ts`.
 */
export function handleChatJobRouteMiddleware(req: Request, res: Response): boolean {
  const rawPath = (req.path || req.originalUrl || '').split('?')[0] || '';
  const match = CHAT_JOB_ROUTE_REGEX.exec(rawPath);
  if (!match) return false;

  const jobId = match[1];
  const isCancel = Boolean(match[2]);
  const method = (req.method || 'GET').toUpperCase();

  if (typeof res.setHeader === 'function') {
    res.setHeader('Cache-Control', 'no-store');
  }

  if (!isCancel && method === 'GET') {
    const token = extractChatResumeToken(req, false);
    const lookup = getChatJobForResume(jobId, token);
    if (!lookup.ok) {
      res.status(lookup.status).json({
        ok: false,
        error: lookup.error,
        code: lookup.code,
      });
      return true;
    }
    res.status(200).json(lookup.snapshot);
    return true;
  }

  if (isCancel && method === 'POST') {
    const token = extractChatResumeToken(req, true);
    const lookup = getChatJobForResume(jobId, token);
    if (!lookup.ok) {
      const cleanId = sanitizeClientJobId(jobId);
      if (lookup.status === 404 && cleanId && token.length >= 16) {
        res.status(200).json({
          ok: true,
          jobId: cleanId,
          status: 'cancelled',
        });
        return true;
      }
      res.status(lookup.status).json({
        ok: false,
        error: lookup.error,
        code: lookup.code,
      });
      return true;
    }
    cancelChatJob(jobId);
    res.status(200).json({
      ok: true,
      jobId,
      status: 'cancelled',
    });
    return true;
  }

  res.status(405).json({
    ok: false,
    error: 'Method not allowed for chat job endpoint.',
    code: 'METHOD_NOT_ALLOWED',
  });
  return true;
}

export function getChatJobStoreStats(): {
  total: number;
  running: number;
  queued: number;
  maxEntries: number;
  ttlMs: number;
} {
  let running = 0;
  let queued = 0;
  for (const job of chatJobStoreMap.values()) {
    if (job.status === 'running') running += 1;
    else if (job.status === 'queued') queued += 1;
  }
  return {
    total: chatJobStoreMap.size,
    running,
    queued,
    maxEntries: CHAT_JOB_MAX_ENTRIES,
    ttlMs: CHAT_JOB_TTL_MS,
  };
}

export function resetChatJobStoreForTests(): void {
  for (const job of chatJobStoreMap.values()) {
    if (!job.abortController.signal.aborted) {
      job.abortController.abort();
    }
  }
  chatJobStoreMap.clear();
  stopChatJobCleanupTimer();
}
