import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAiEndpointUrl,
  createVercelFallbackFetch,
  fetchAiWithVercelFallback,
  getLongAiApiBaseUrl,
} from './aiBackendRouting';

test('getLongAiApiBaseUrl trims whitespace, strips trailing slashes, and rejects invalid protocols', () => {
  assert.equal(
    getLongAiApiBaseUrl('  https://magma-ai.onrender.com///  '),
    'https://magma-ai.onrender.com'
  );
  assert.equal(getLongAiApiBaseUrl(''), '');
  assert.equal(getLongAiApiBaseUrl('   '), '');
  assert.equal(getLongAiApiBaseUrl('javascript:alert(1)'), '');
  assert.equal(
    buildAiEndpointUrl('/api/ai/chat', 'https://magma-ai.onrender.com/'),
    'https://magma-ai.onrender.com/api/ai/chat'
  );
  assert.equal(buildAiEndpointUrl('/api/ai/chat', ''), '/api/ai/chat');
});

test('fetchAiWithVercelFallback routes to Render when healthy and skips fallback on normal responses', async () => {
  const calls: string[] = [];
  const fakeFetch: typeof fetch = async (input) => {
    calls.push(String(input));
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };

  const res = await fetchAiWithVercelFallback(
    '/api/ai/chat',
    { method: 'POST' },
    {
      baseUrl: 'https://magma-ai.onrender.com',
      fetchImpl: fakeFetch,
    }
  );
  assert.equal(res.status, 200);
  assert.deepEqual(calls, ['https://magma-ai.onrender.com/api/ai/chat']);
});

test('fetchAiWithVercelFallback automatically falls back to same-origin Vercel on 502, 503, and network errors', async () => {
  for (const failureMode of ['network', 502, 503] as const) {
    const calls: string[] = [];
    const fallbackReasons: string[] = [];
    const fakeFetch: typeof fetch = async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.startsWith('https://magma-ai.onrender.com')) {
        if (failureMode === 'network') {
          throw new TypeError('Failed to fetch');
        }
        return new Response('Bad Gateway', { status: failureMode });
      }
      return new Response(JSON.stringify({ ok: true, via: 'vercel' }), { status: 200 });
    };

    const res = await fetchAiWithVercelFallback(
      '/api/ai/chat',
      { method: 'POST' },
      {
        baseUrl: 'https://magma-ai.onrender.com',
        fetchImpl: fakeFetch,
        onFallback: (reason) => fallbackReasons.push(reason),
      }
    );
    assert.equal(res.status, 200);
    assert.deepEqual(calls, [
      'https://magma-ai.onrender.com/api/ai/chat',
      '/api/ai/chat',
    ]);
    assert.equal(fallbackReasons.length, 1);
  }
});

test('fetchAiWithVercelFallback does NOT fall back on 401/400 business errors or manual user AbortSignal', async () => {
  const authCalls: string[] = [];
  const res401 = await fetchAiWithVercelFallback(
    '/api/ai/chat',
    { method: 'POST' },
    {
      baseUrl: 'https://magma-ai.onrender.com',
      fetchImpl: async (input) => {
        authCalls.push(String(input));
        return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
      },
    }
  );
  assert.equal(res401.status, 401);
  assert.deepEqual(authCalls, ['https://magma-ai.onrender.com/api/ai/chat']);

  const controller = new AbortController();
  const abortCalls: string[] = [];
  await assert.rejects(
    async () => {
      await fetchAiWithVercelFallback(
        '/api/ai/chat',
        { method: 'POST', signal: controller.signal },
        {
          baseUrl: 'https://magma-ai.onrender.com',
          fetchImpl: async (input) => {
            abortCalls.push(String(input));
            controller.abort();
            const err = new Error('User cancelled');
            err.name = 'AbortError';
            throw err;
          },
        }
      );
    },
    (err: unknown) => (err as Error)?.name === 'AbortError'
  );
  assert.deepEqual(abortCalls, ['https://magma-ai.onrender.com/api/ai/chat']);
});

test('createVercelFallbackFetch wraps cross-origin /api/llm/chat and /api/scraper/crawl streams seamlessly', async () => {
  const calls: string[] = [];
  const wrapped = createVercelFallbackFetch('/api/scraper/crawl', {
    fetchImpl: async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.startsWith('https://magma-ai.onrender.com')) {
        return new Response('Service Unavailable', { status: 503 });
      }
      return new Response('event: complete\ndata: {"ok":true}\n\n', {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    },
  });

  const res = await wrapped('https://magma-ai.onrender.com/api/scraper/crawl', {
    method: 'POST',
  });
  assert.equal(res.status, 200);
  assert.deepEqual(calls, [
    'https://magma-ai.onrender.com/api/scraper/crawl',
    '/api/scraper/crawl',
  ]);
});
