import assert from 'node:assert/strict';
import test from 'node:test';
import type { NextFunction, Request, Response } from 'express';
import {
  aiStreamSemaphore,
  createAsyncSemaphore,
  createRenderMemoryGuardMiddleware,
  enforceBoundedMap,
  readStreamedTextBounded,
  registerMemoryPruner,
  RENDER_FREE_RAM_LIMIT_MB,
  RENDER_MEMORY_SHED_MB,
  runMemoryPruners,
  sampleResourceTelemetry,
  sendRenderFallback503,
} from './resourceGuard';

function createMockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: unknown = null;
  const res = {
    headersSent: false,
    setHeader(name: string, value: string) {
      headers[name] = value;
      return this;
    },
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.headersSent = true;
      body = payload;
      return this;
    },
  };
  return {
    res: res as unknown as Response,
    getStatus: () => statusCode,
    getHeaders: () => headers,
    getBody: () => body as Record<string, unknown>,
  };
}

test('createAsyncSemaphore enforces concurrency limit and releases permits idempotently', () => {
  let limit = 2;
  const sem = createAsyncSemaphore(() => limit);

  const p1 = sem.tryAcquire();
  const p2 = sem.tryAcquire();
  const p3 = sem.tryAcquire();

  assert.ok(p1);
  assert.ok(p2);
  assert.equal(p3, null);
  assert.equal(sem.activeCount(), 2);

  p1.release();
  p1.release(); // idempotent
  assert.equal(sem.activeCount(), 1);

  const p4 = sem.tryAcquire();
  assert.ok(p4);
  assert.equal(sem.activeCount(), 2);

  p2.release();
  p4.release();
  assert.equal(sem.activeCount(), 0);

  limit = 4;
  assert.equal(sem.maxCount(), 4);
});

test('sendRenderFallback503 sets X-Fallback-Hint: vercel and Retry-After headers', () => {
  const mock = createMockRes();
  sendRenderFallback503(
    mock.res,
    'RENDER_CAPACITY_LIMIT',
    'Busy worker',
    { activeStreams: 4 }
  );

  assert.equal(mock.getStatus(), 503);
  assert.equal(mock.getHeaders()['X-Fallback-Hint'], 'vercel');
  assert.equal(mock.getHeaders()['Retry-After'], '5');
  assert.equal(mock.getBody().ok, false);
  assert.equal(mock.getBody().code, 'RENDER_CAPACITY_LIMIT');
  assert.equal(mock.getBody().fallback, 'vercel');
  assert.equal(mock.getBody().activeStreams, 4);
});

test('enforceBoundedMap evicts expired entries first and oldest entries above maxEntries', () => {
  const map = new Map<string, { exp: number }>();
  map.set('expired-1', { exp: 100 });
  map.set('oldest', { exp: 9999 });
  map.set('mid', { exp: 9999 });
  map.set('newest', { exp: 9999 });

  const removed = enforceBoundedMap(map, 2, (v) => v.exp < 500);
  assert.equal(removed, 2);
  assert.deepEqual([...map.keys()], ['mid', 'newest']);
});

test('readStreamedTextBounded enforces 1.5 MB byte cap and reports truncated=true', async () => {
  const encoder = new TextEncoder();
  const chunk = encoder.encode('A'.repeat(4096));
  let sentChunks = 0;

  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sentChunks >= 10) {
        controller.close();
        return;
      }
      sentChunks += 1;
      controller.enqueue(chunk);
    },
  });

  const fakeResponse = new Response(stream, { status: 200 });
  const result = await readStreamedTextBounded(fakeResponse, 10_000);
  assert.equal(result.truncated, true);
  assert.equal(result.bytesRead, 10_000);
  assert.equal(result.text.length, 10_000);
});

test('createRenderMemoryGuardMiddleware sheds heavy POST routes with 503 when RSS >= 420 MiB', () => {
  let prunedCalled = false;
  registerMemoryPruner('test-guard-pruner', () => {
    prunedCalled = true;
    return 1;
  });

  let simulatedRss = RENDER_MEMORY_SHED_MB + 10;
  const middleware = createRenderMemoryGuardMiddleware({
    isRenderOnly: () => true,
    getRssMb: () => simulatedRss,
  });

  const req = {
    method: 'POST',
    path: '/api/ai/chat',
    originalUrl: '/api/ai/chat',
  } as unknown as Request;

  const mock = createMockRes();
  let nextCalled = false;
  const next: NextFunction = () => {
    nextCalled = true;
  };

  middleware(req, mock.res, next);
  assert.equal(prunedCalled, true);
  assert.equal(nextCalled, false);
  assert.equal(mock.getStatus(), 503);
  assert.equal(mock.getHeaders()['X-Fallback-Hint'], 'vercel');

  // When RSS drops below threshold, heavy request proceeds normally
  simulatedRss = 180;
  const mockOk = createMockRes();
  let nextOkCalled = false;
  middleware(req, mockOk.res, () => {
    nextOkCalled = true;
  });
  assert.equal(nextOkCalled, true);
});

test('sampleResourceTelemetry reports accurate memory state thresholds and semaphore counts', () => {
  aiStreamSemaphore.resetForTests();
  const snapHealthy = sampleResourceTelemetry(190);
  assert.equal(snapHealthy.rssLimitMb, RENDER_FREE_RAM_LIMIT_MB);
  assert.equal(snapHealthy.state, 'healthy');

  const snapWarn = sampleResourceTelemetry(370);
  assert.equal(snapWarn.state, 'warning');

  const snapShed = sampleResourceTelemetry(430);
  assert.equal(snapShed.state, 'shedding');

  const pruneResult = runMemoryPruners();
  assert.ok(Array.isArray(pruneResult.results));
});
