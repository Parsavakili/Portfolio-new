import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import type { Request, Response } from 'express';
import {
  CHAT_JOB_MAX_ENTRIES,
  CHAT_JOB_MAX_TEXT_BYTES,
  CHAT_JOB_TTL_MS,
  appendChatJobDelta,
  appendChatJobThinking,
  completeChatJob,
  createChatJob,
  getChatJobForResume,
  getChatJobStoreStats,
  handleChatJobRouteMiddleware,
  pruneChatJobs,
  resetChatJobStoreForTests,
} from './chatJobStore';
import { createChatSseSession } from './ai/chatStage2Prep';
import { createRenderMemoryGuardMiddleware } from './resourceGuard';
import { createRenderCorsMiddleware } from './renderRuntime';

function createMockReqRes(opts: {
  method?: string;
  path?: string;
  headers?: Record<string, string>;
  query?: Record<string, string>;
  body?: Record<string, unknown>;
}) {
  const reqEmitter = new EventEmitter();
  const resEmitter = new EventEmitter();
  const req = Object.assign(reqEmitter, {
    method: opts.method ?? 'GET',
    path: opts.path ?? '/',
    originalUrl: opts.path ?? '/',
    headers: Object.fromEntries(
      Object.entries(opts.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v])
    ),
    query: opts.query ?? {},
    body: opts.body ?? {},
  }) as unknown as Request & EventEmitter;

  const responseHeaders = new Map<string, string | string[]>();
  const writtenChunks: string[] = [];
  let statusCode = 200;
  let jsonBody: unknown = undefined;
  let writableEnded = false;
  let destroyed = false;

  const res = Object.assign(resEmitter, {
    get statusCode() {
      return statusCode;
    },
    set statusCode(val: number) {
      statusCode = val;
    },
    get writableEnded() {
      return writableEnded;
    },
    get destroyed() {
      return destroyed;
    },
    headersSent: false,
    setHeader(name: string, value: string | string[]) {
      responseHeaders.set(name.toLowerCase(), value);
      return this;
    },
    getHeader(name: string) {
      return responseHeaders.get(name.toLowerCase());
    },
    status(code: number) {
      statusCode = code;
      return this;
    },
    flushHeaders() {
      (this as { headersSent: boolean }).headersSent = true;
    },
    write(chunk: string) {
      if (destroyed || writableEnded) {
        throw new Error('EPIPE: socket closed');
      }
      writtenChunks.push(String(chunk));
      return true;
    },
    json(payload: unknown) {
      jsonBody = payload;
      writableEnded = true;
      (this as { headersSent: boolean }).headersSent = true;
      return this;
    },
    end() {
      writableEnded = true;
      return this;
    },
    simulateDisconnect() {
      destroyed = true;
      resEmitter.emit('close');
      reqEmitter.emit('aborted');
    },
  }) as unknown as Response &
    EventEmitter & {
      simulateDisconnect: () => void;
    };

  return {
    req,
    res,
    getStatus: () => statusCode,
    getJson: () => jsonBody,
    getHeader: (name: string) => responseHeaders.get(name.toLowerCase()),
    getWritten: () => writtenChunks.join(''),
  };
}

describe('chatJobStore — detached 10-minute resumable chat jobs', () => {
  afterEach(() => {
    resetChatJobStoreForTests();
  });

  it('enforces 600,000 ms (10-minute) TTL, 40-entry eviction cap, 250 KB text cap, and strict token validation', () => {
    assert.equal(CHAT_JOB_TTL_MS, 600_000);
    assert.equal(CHAT_JOB_MAX_ENTRIES, 40);
    assert.equal(CHAT_JOB_MAX_TEXT_BYTES, 250 * 1024);

    const t0 = 1_700_000_000_000;
    const job = createChatJob('client_job_001', t0);
    assert.equal(job.jobId, 'client_job_001');
    assert.equal(job.status, 'running');
    assert.ok(job.resumeToken.length >= 32);

    // Missing token -> 401
    const missing = getChatJobForResume(job.jobId, '', t0 + 1_000);
    assert.equal(missing.ok, false);
    if (!missing.ok) assert.equal(missing.status, 401);

    // Wrong token -> 403
    const wrong = getChatJobForResume(job.jobId, 'deadbeef'.repeat(6), t0 + 1_000);
    assert.equal(wrong.ok, false);
    if (!wrong.ok) assert.equal(wrong.status, 403);

    // Valid token within 10 minutes -> 200 and never leaks resumeToken
    const valid = getChatJobForResume(job.jobId, job.resumeToken, t0 + CHAT_JOB_TTL_MS);
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.snapshot.jobId, job.jobId);
      assert.equal('resumeToken' in valid.snapshot, false);
    }

    // 250 KB per-job text cap
    const bigChunk = 'a'.repeat(150 * 1024);
    appendChatJobDelta(job.jobId, bigChunk, t0 + 2_000);
    appendChatJobDelta(job.jobId, bigChunk, t0 + 3_000);
    appendChatJobThinking(job.jobId, bigChunk, t0 + 3_000);
    appendChatJobThinking(job.jobId, bigChunk, t0 + 3_000);
    const capped = getChatJobForResume(job.jobId, job.resumeToken, t0 + 4_000);
    assert.equal(capped.ok, true);
    if (capped.ok) {
      assert.ok(Buffer.byteLength(capped.snapshot.content, 'utf8') <= CHAT_JOB_MAX_TEXT_BYTES);
      assert.ok(Buffer.byteLength(capped.snapshot.thinking, 'utf8') <= CHAT_JOB_MAX_TEXT_BYTES);
    }

    // Expired after 10 minutes + 1 ms -> 404
    const expired = getChatJobForResume(
      job.jobId,
      job.resumeToken,
      t0 + 3_000 + CHAT_JOB_TTL_MS + 1
    );
    assert.equal(expired.ok, false);
    if (!expired.ok) assert.equal(expired.status, 404);

    // Max 40-entry eviction cap
    for (let i = 0; i < 55; i++) {
      const created = createChatJob(`bulk_job_${i}`, t0 + 10_000 + i * 10);
      if (i < 45) {
        completeChatJob(created.jobId, `done-${i}`, undefined, t0 + 10_000 + i * 10 + 1);
      }
    }
    assert.equal(getChatJobStoreStats().total, CHAT_JOB_MAX_ENTRIES);
    assert.equal(pruneChatJobs(t0 + 10_000 + CHAT_JOB_TTL_MS + 10_000), CHAT_JOB_MAX_ENTRIES);
    assert.equal(getChatJobStoreStats().total, 0);
  });

  it('keeps background generation running after HTTP client disconnect and serves completed output via GET /api/chat/jobs/:jobId', () => {
    const job = createChatJob('detached_job_01');
    const mock = createMockReqRes({ method: 'POST', path: '/api/ai/chat' });

    const sse = createChatSseSession(mock.req, mock.res, true, {
      abortController: job.abortController,
      detachedOnClientDisconnect: true,
      jobId: job.jobId,
      resumeToken: job.resumeToken,
      onEvent: (event, payload) => {
        const rec = payload as Record<string, unknown>;
        if (event === 'delta' && typeof rec.text === 'string') {
          appendChatJobDelta(job.jobId, rec.text);
        } else if (event === 'done') {
          completeChatJob(
            job.jobId,
            typeof rec.reply === 'string' ? rec.reply : undefined,
            { model: String(rec.model ?? '') }
          );
        }
      },
    });

    // Stream starts and emits headers + first chunk
    sse.sendSse('delta', { text: 'Hello ' });
    assert.equal(mock.getHeader('x-chat-job-id'), job.jobId);
    assert.equal(mock.getHeader('x-chat-resume-token'), job.resumeToken);
    assert.match(mock.getWritten(), /event: job/);

    // Simulate mobile backgrounding / tab close disconnecting socket mid-generation
    mock.res.simulateDisconnect();
    assert.equal(sse.isClientDisconnected(), true);
    assert.equal(
      job.abortController.signal.aborted,
      false,
      'Passive client disconnect must NOT abort detached background generation'
    );

    // Background generation keeps writing deltas and finishes cleanly
    sse.sendSse('delta', { text: 'from background!' });
    sse.sendSse('done', {
      reply: 'Hello from background!',
      model: 'gemini-3.5-flash',
    });
    sse.cleanup();

    // Returning client polls GET /api/chat/jobs/:jobId with resumeToken
    const poll = createMockReqRes({
      method: 'GET',
      path: `/api/chat/jobs/${job.jobId}`,
      headers: { 'X-Chat-Resume-Token': job.resumeToken },
    });
    const handled = handleChatJobRouteMiddleware(poll.req, poll.res);
    assert.equal(handled, true);
    assert.equal(poll.getStatus(), 200);
    assert.equal(poll.getHeader('cache-control'), 'no-store');
    const body = poll.getJson() as {
      jobId: string;
      status: string;
      content: string;
      metadata: { model?: string };
    };
    assert.equal(body.jobId, job.jobId);
    assert.equal(body.status, 'done');
    assert.equal(body.content, 'Hello from background!');
    assert.equal(body.metadata.model, 'gemini-3.5-flash');
  });

  it('aborts active AbortController and marks job cancelled ONLY on authenticated POST /api/chat/jobs/:jobId/cancel (even under memory shedding)', () => {
    const job = createChatJob('cancel_job_01');
    const middleware = createRenderMemoryGuardMiddleware({
      isRenderOnly: () => true,
      getRssMb: () => 450, // Above RENDER_MEMORY_SHED_MB (420)
    });

    // Unauthenticated cancel attempt (missing token) -> 401, does NOT abort
    const noToken = createMockReqRes({
      method: 'POST',
      path: `/api/chat/jobs/${job.jobId}/cancel`,
    });
    let nextCalled = false;
    middleware(noToken.req, noToken.res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false);
    assert.equal(noToken.getStatus(), 401);
    assert.equal(job.abortController.signal.aborted, false);

    // Wrong token -> 403, does NOT abort
    const badToken = createMockReqRes({
      method: 'POST',
      path: `/api/chat/jobs/${job.jobId}/cancel`,
      headers: { 'X-Chat-Resume-Token': 'wrong-token-value' },
    });
    middleware(badToken.req, badToken.res, () => {
      nextCalled = true;
    });
    assert.equal(badToken.getStatus(), 403);
    assert.equal(job.abortController.signal.aborted, false);

    // Valid token -> 200, aborts AbortController, sets status = 'cancelled'
    const validCancel = createMockReqRes({
      method: 'POST',
      path: `/api/chat/jobs/${job.jobId}/cancel`,
      headers: { 'X-Chat-Resume-Token': job.resumeToken },
    });
    middleware(validCancel.req, validCancel.res, () => {
      nextCalled = true;
    });
    assert.equal(validCancel.getStatus(), 200);
    assert.equal(job.abortController.signal.aborted, true);
    assert.deepEqual(validCancel.getJson(), {
      ok: true,
      jobId: job.jobId,
      status: 'cancelled',
    });

    // Subsequent GET reflects cancelled status
    const check = getChatJobForResume(job.jobId, job.resumeToken);
    assert.equal(check.ok, true);
    if (check.ok) {
      assert.equal(check.snapshot.status, 'cancelled');
    }
  });

  it('exposes and allows X-Chat-Job-Id and X-Chat-Resume-Token in Render CORS headers', () => {
    const cors = createRenderCorsMiddleware('https://example.vercel.app');
    const mock = createMockReqRes({
      method: 'OPTIONS',
      path: '/api/chat/jobs/test_job_1',
      headers: { Origin: 'https://example.vercel.app' },
    });
    cors(mock.req, mock.res, () => {});
    assert.equal(mock.getStatus(), 204);
    const allowedHeaders = String(mock.getHeader('access-control-allow-headers') ?? '');
    const exposedHeaders = String(mock.getHeader('access-control-expose-headers') ?? '');
    assert.match(allowedHeaders, /X-Chat-Job-Id/);
    assert.match(allowedHeaders, /X-Chat-Resume-Token/);
    assert.match(exposedHeaders, /X-Chat-Job-Id/);
    assert.match(exposedHeaders, /X-Chat-Resume-Token/);
  });

  it('returns idempotent 200 on POST /cancel for absent/evicted jobs with a valid-format token while keeping GET 404 and missing-token 401', () => {
    const validFormatToken = 'a'.repeat(32);

    const missingTokenCancel = createMockReqRes({
      method: 'POST',
      path: '/api/chat/jobs/stateless_evicted_job/cancel',
    });
    assert.equal(handleChatJobRouteMiddleware(missingTokenCancel.req, missingTokenCancel.res), true);
    assert.equal(missingTokenCancel.getStatus(), 401);
    assert.equal(missingTokenCancel.getHeader('cache-control'), 'no-store');

    const idempotentCancel = createMockReqRes({
      method: 'POST',
      path: '/api/chat/jobs/stateless_evicted_job/cancel',
      headers: { 'X-Chat-Resume-Token': validFormatToken },
    });
    assert.equal(handleChatJobRouteMiddleware(idempotentCancel.req, idempotentCancel.res), true);
    assert.equal(idempotentCancel.getStatus(), 200);
    assert.equal(idempotentCancel.getHeader('cache-control'), 'no-store');
    assert.deepEqual(idempotentCancel.getJson(), {
      ok: true,
      jobId: 'stateless_evicted_job',
      status: 'cancelled',
    });

    const getMissing = createMockReqRes({
      method: 'GET',
      path: '/api/chat/jobs/stateless_evicted_job',
      headers: { 'X-Chat-Resume-Token': validFormatToken },
    });
    assert.equal(handleChatJobRouteMiddleware(getMissing.req, getMissing.res), true);
    assert.equal(getMissing.getStatus(), 404);
    assert.equal(getMissing.getHeader('cache-control'), 'no-store');
  });
});
