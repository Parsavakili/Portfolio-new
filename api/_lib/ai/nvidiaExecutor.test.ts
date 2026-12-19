import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { executeNvidiaNimRequest } from './nvidiaExecutor';

describe('nvidiaExecutor first-token timeout', () => {
  it('aborts a stalled stream before first token with HTTP_504 and skips extra slots when maxPoolSlotsOnTimeout=1', async () => {
    const origFetch = globalThis.fetch;
    let fetchCalls = 0;
    globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      fetchCalls += 1;
      const signal = init?.signal;
      return await new Promise<Response>((_resolve, reject) => {
        const keepAlive = setTimeout(() => reject(new Error('safety timeout')), 500);
        signal?.addEventListener(
          'abort',
          () => {
            clearTimeout(keepAlive);
            const err = new Error('aborted');
            err.name = 'AbortError';
            reject(err);
          },
          { once: true }
        );
      });
    }) as typeof fetch;

    const started = Date.now();
    try {
      await assert.rejects(
        () =>
          executeNvidiaNimRequest({
            apiKey: 'nvapi-test-1',
            fallbackKeyPool: [
              { label: 'primary', key: 'nvapi-test-1' },
              { label: 'chatbothelper', key: 'nvapi-test-2' },
            ],
            model: 'nvidia/nemotron-3.5-bolt-e4b',
            rawPrompt: 'hi',
            systemInstruction: '',
            contents: [{ role: 'user', parts: [{ text: 'hi' }] }],
            stream: true,
            enableThinking: false,
            firstTokenTimeoutMs: 60,
            maxPoolSlotsOnTimeout: 1,
          }),
        (err: unknown) => {
          assert.match(String(err), /HTTP_504/);
          assert.equal((err as { status?: number }).status, 504);
          assert.equal((err as { isFirstTokenTimeout?: boolean }).isFirstTokenTimeout, true);
          return true;
        }
      );
      const elapsed = Date.now() - started;
      assert.ok(elapsed < 250, `Expected fast timeout (<250ms), got ${elapsed}ms`);
      assert.equal(fetchCalls, 1, 'Expected maxPoolSlotsOnTimeout=1 to skip second slot');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('does not abort once the first content token arrives before firstTokenTimeoutMs', async () => {
    const origFetch = globalThis.fetch;
    const encoder = new TextEncoder();
    globalThis.fetch = (async () => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          setTimeout(() => {
            controller.enqueue(
              encoder.encode('data: {"choices":[{"delta":{"content":"Hello "}}]}\n\n')
            );
          }, 20);
          setTimeout(() => {
            controller.enqueue(
              encoder.encode('data: {"choices":[{"delta":{"content":"world"}}]}\n\ndata: [DONE]\n\n')
            );
            controller.close();
          }, 110);
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    }) as typeof fetch;

    const deltas: string[] = [];
    try {
      const res = await executeNvidiaNimRequest({
        apiKey: 'nvapi-test-1',
        fallbackKeyPool: [{ label: 'primary', key: 'nvapi-test-1' }],
        model: 'nvidia/nemotron-3.5-bolt-e4b',
        rawPrompt: 'hi',
        systemInstruction: '',
        contents: [{ role: 'user', parts: [{ text: 'hi' }] }],
        stream: true,
        enableThinking: false,
        firstTokenTimeoutMs: 60,
        maxPoolSlotsOnTimeout: 1,
        onDelta: (chunk) => deltas.push(chunk),
      });
      assert.equal(res.text, 'Hello world');
      assert.deepEqual(deltas, ['Hello ', 'world']);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
