import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { pingAiModel } from './aiDiagnostics';

describe('pingAiModel gemini-3 payload & timeout diagnostics', () => {
  it('uses thinkingLevel minimal and tiny maxOutputTokens for gemini-3.5-flash', async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    const prevFetch = globalThis.fetch;
    process.env.GEMINI_API_KEY = 'test-key-not-real';
    let sent: any = null;
    globalThis.fetch = (async (_u: unknown, init?: RequestInit) => {
      sent = JSON.parse(String(init?.body));
      const body = new ReadableStream({
        start(c) {
          c.enqueue(new TextEncoder().encode('data: {"candidates":[{"content":{"parts":[{"text":"OK"}]}}]}\n\n'));
          c.close();
        },
      });
      return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
    }) as typeof fetch;
    try {
      const r = await pingAiModel('gemini-3.5-flash', 'gemini:server', 3000);
      assert.equal(r.status, 'healthy');
      assert.equal(sent.generationConfig.maxOutputTokens, 4);
      assert.deepEqual(sent.generationConfig.thinkingConfig, { thinkingLevel: 'minimal' });
    } finally {
      globalThis.fetch = prevFetch;
      if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevKey;
    }
  });

  it('reports whether headers arrived when a ping times out', async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    const prevFetch = globalThis.fetch;
    process.env.GEMINI_API_KEY = 'test-key-not-real';
    globalThis.fetch = ((_u: unknown, init?: RequestInit) =>
      new Promise((_res, rej) => {
        init?.signal?.addEventListener('abort', () => rej(new Error('aborted')));
      })) as typeof fetch;
    try {
      const r = await pingAiModel('gemini-3.5-flash', 'gemini:server', 50);
      assert.equal(r.timedOut, true);
      assert.match(r.rawError ?? '', /no response headers received/);
    } finally {
      globalThis.fetch = prevFetch;
      if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevKey;
    }
  });
});
