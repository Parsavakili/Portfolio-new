import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  configureZeroTimeoutHttpServer,
  applyZeroTimeoutSseHeaders,
  createSseStreamParser,
  formatSseEventFrame,
  withPatientRetry,
  runAllSettledPatiently,
  zeroTimeoutStreamFetch,
  ZeroTimeoutHttpError,
  ZERO_TIMEOUT,
  PipelineStateStore,
  MemoryCheckpointAdapter,
  formatElapsedMmSs,
  formatElapsedBadge,
} from './index';

describe('Phase 1 Runtime (Zero-Timeout Transport, Checkpoints, Timer)', () => {
  it('sets all Node HTTP server timeouts to 0 and applies proxy-safe SSE headers', () => {
    const mockServer = {
      requestTimeout: 300_000,
      timeout: 120_000,
      headersTimeout: 60_000,
      keepAliveTimeout: 5_000,
    };
    configureZeroTimeoutHttpServer(mockServer);
    assert.equal(mockServer.requestTimeout, 0);
    assert.equal(mockServer.timeout, 0);
    assert.equal(mockServer.headersTimeout, 0);
    assert.equal(mockServer.keepAliveTimeout, 0);
    assert.equal(ZERO_TIMEOUT, null);

    const headers: Record<string, string> = {};
    let flushed = false;
    applyZeroTimeoutSseHeaders({
      setHeader(k, v) {
        headers[k] = String(v);
      },
      flushHeaders() {
        flushed = true;
      },
      write: () => true,
    });
    assert.equal(flushed, true);
    assert.match(headers['Content-Type'], /text\/event-stream/i);
    assert.equal(headers['X-Accel-Buffering'], 'no');
    assert.equal(headers['Cache-Control'], 'no-cache, no-transform');
    assert.equal(headers.Connection, 'keep-alive');
  });

  it('parses chunked SSE streams including custom heartbeat frames cleanly', async () => {
    const encoder = new TextEncoder();
    const frame1 = formatSseEventFrame('heartbeat', {
      jobId: 'job_1',
      mode: 'symphony',
      stage: 'specialists',
      activeModelOrTool: 'deepseek/deepseek-v4.1-flash-1214-free',
      elapsedMs: 12_000,
      timestamp: '2026-12-16T00:00:00.000Z',
    });
    const frame2 = formatSseEventFrame('message', { text: 'Hello ' });
    const frame3 = formatSseEventFrame('message', { text: 'World' });
    const combined = frame1 + frame2 + frame3;

    // Split mid-frame to prove incremental chunk reassembly
    const splitAt = Math.floor(combined.length / 2);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(combined.slice(0, splitAt)));
        controller.enqueue(encoder.encode(combined.slice(splitAt)));
        controller.close();
      },
    });

    const receivedTexts: string[] = [];
    const receivedHeartbeats: string[] = [];

    const result = await zeroTimeoutStreamFetch({
      url: '/api/llm/chat',
      method: 'POST',
      body: { prompt: 'hi' },
      timeout: null,
      fetchImpl: async () =>
        new Response(stream, {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
        }),
      onHeartbeat: (hb) => receivedHeartbeats.push(hb.stage),
      onEvent: (evt) => {
        if (evt.event === 'message') {
          receivedTexts.push((JSON.parse(evt.data) as { text: string }).text);
        }
      },
    });

    assert.equal(result.heartbeatsReceived, 1);
    assert.deepEqual(receivedHeartbeats, ['specialists']);
    assert.equal(receivedTexts.join(''), 'Hello World');
  });

  it('retries transient 429 errors patiently and respects manual AbortController cancellation', async () => {
    let attempts = 0;
    const ok = await withPatientRetry(
      async () => {
        attempts += 1;
        if (attempts < 2) {
          throw new ZeroTimeoutHttpError(429, 'Rate limit exceeded');
        }
        return 'recovered';
      },
      { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 30 }
    );
    assert.equal(ok, 'recovered');
    assert.equal(attempts, 2);

    const ac = new AbortController();
    ac.abort();
    await assert.rejects(
      () =>
        withPatientRetry(async () => 'never', {
          signal: ac.signal,
          maxAttempts: 3,
          baseDelayMs: 10,
        }),
      (err: unknown) => err instanceof Error && err.name === 'AbortError'
    );
  });

  it('waits patiently for all tasks with runAllSettledPatiently and isolates failures', async () => {
    const results = await runAllSettledPatiently([
      { key: 'fast', run: async () => 'ok-fast' },
      { key: 'failing', run: async () => { throw new Error('boom'); } },
      {
        key: 'patient',
        run: async () => {
          await new Promise((r) => setTimeout(r, 15));
          return 'ok-patient';
        },
      },
    ]);
    assert.equal(results.length, 3);
    assert.equal(results[0].status, 'fulfilled');
    assert.equal(results[1].status, 'rejected');
    assert.equal(results[2].status, 'fulfilled');
    assert.equal(results[2].value, 'ok-patient');
  });

  it('persists and resumes pipeline checkpoints cleanly across restarts', async () => {
    const adapter = new MemoryCheckpointAdapter();
    const store = new PipelineStateStore(adapter);

    await store.startPipeline({
      jobId: 'symphony_42',
      mode: 'symphony',
      prompt: 'Design an inverter',
      language: 'en',
    });
    await store.markStageRunning(
      'symphony_42',
      'stage_1_conductor',
      'Conductor Planning',
      'nvidia/nemotron-3.5-decision-8b'
    );
    await store.saveStageComplete('symphony_42', 'stage_1_conductor', {
      specialists: ['deepseek/deepseek-v4.1-flash-1214-free'],
    });
    await store.setStatus('symphony_42', 'interrupted');

    const resumable = await store.listResumablePipelines();
    assert.equal(resumable.length, 1);
    assert.equal(resumable[0].jobId, 'symphony_42');
    assert.deepEqual(resumable[0].completedStageIds, ['stage_1_conductor']);

    const stageOut = await store.getStageOutput<{ specialists: string[] }>(
      'symphony_42',
      'stage_1_conductor'
    );
    assert.deepEqual(stageOut?.specialists, [
      'deepseek/deepseek-v4.1-flash-1214-free',
    ]);
  });

  it('formats elapsed timers as MM:SS and HH:MM:SS cleanly', () => {
    assert.equal(formatElapsedMmSs(0), '00:00');
    assert.equal(formatElapsedMmSs(65_400), '01:05');
    assert.equal(formatElapsedMmSs(3_661_000), '01:01:01');
    assert.equal(formatElapsedBadge(125_000), '⏱️ 02:05');
  });

  it('handles multi-line SSE payloads via createSseStreamParser', () => {
    const events: Array<{ event: string; data: string }> = [];
    const parser = createSseStreamParser((evt) => events.push(evt));
    parser.push('event: custom\ndata: line1\ndata: line2\n\n');
    parser.flush();
    assert.equal(events.length, 1);
    assert.equal(events[0].event, 'custom');
    assert.equal(events[0].data, 'line1\nline2');
  });
});
