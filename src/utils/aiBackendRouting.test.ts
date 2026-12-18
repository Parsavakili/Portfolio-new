import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAiEndpointUrl,
  checkVercelPayloadLimit,
  createVercelFallbackFetch,
  fetchAiWithVercelFallback,
  getLongAiApiBaseUrl,
  isFastDirectModel,
  isLightweightGeminiModel,
  resolveAiBackendTarget,
  resolveSmartAiTarget,
  shouldFallbackResponse,
  VERCEL_ESCALATION_PAYLOAD_BYTES,
  VERCEL_SAFE_PAYLOAD_BYTES,
} from './aiBackendRouting';

const RENDER_BASE = 'https://magma-ai.onrender.com';

test('getLongAiApiBaseUrl trims whitespace, strips trailing slashes, and rejects invalid protocols', () => {
  assert.equal(
    getLongAiApiBaseUrl('  https://magma-ai.onrender.com///  '),
    RENDER_BASE
  );
  assert.equal(getLongAiApiBaseUrl(''), '');
  assert.equal(getLongAiApiBaseUrl('   '), '');
  assert.equal(getLongAiApiBaseUrl('javascript:alert(1)'), '');
  assert.equal(
    buildAiEndpointUrl('/api/ai/chat', `${RENDER_BASE}/`),
    `${RENDER_BASE}/api/ai/chat`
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
      baseUrl: RENDER_BASE,
      fetchImpl: fakeFetch,
    }
  );
  assert.equal(res.status, 200);
  assert.deepEqual(calls, [`${RENDER_BASE}/api/ai/chat`]);
});

test('fetchAiWithVercelFallback automatically falls back to same-origin Vercel on 502, 503, and network errors', async () => {
  for (const failureMode of ['network', 502, 503] as const) {
    const calls: string[] = [];
    const fallbackReasons: string[] = [];
    const fakeFetch: typeof fetch = async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.startsWith(RENDER_BASE)) {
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
        baseUrl: RENDER_BASE,
        fetchImpl: fakeFetch,
        onFallback: (reason) => fallbackReasons.push(reason),
      }
    );
    assert.equal(res.status, 200);
    assert.deepEqual(calls, [
      `${RENDER_BASE}/api/ai/chat`,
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
      baseUrl: RENDER_BASE,
      fetchImpl: async (input) => {
        authCalls.push(String(input));
        return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
      },
    }
  );
  assert.equal(res401.status, 401);
  assert.deepEqual(authCalls, [`${RENDER_BASE}/api/ai/chat`]);

  const controller = new AbortController();
  const abortCalls: string[] = [];
  await assert.rejects(
    async () => {
      await fetchAiWithVercelFallback(
        '/api/ai/chat',
        { method: 'POST', signal: controller.signal },
        {
          baseUrl: RENDER_BASE,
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
  assert.deepEqual(abortCalls, [`${RENDER_BASE}/api/ai/chat`]);
});

test('createVercelFallbackFetch wraps cross-origin /api/llm/chat and /api/scraper/crawl streams seamlessly', async () => {
  const calls: string[] = [];
  const wrapped = createVercelFallbackFetch('/api/scraper/crawl', {
    fetchImpl: async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.startsWith(RENDER_BASE)) {
        return new Response('Service Unavailable', { status: 503 });
      }
      return new Response('event: complete\ndata: {"ok":true}\n\n', {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    },
  });

  const res = await wrapped(`${RENDER_BASE}/api/scraper/crawl`, {
    method: 'POST',
  });
  assert.equal(res.status, 200);
  assert.deepEqual(calls, [
    `${RENDER_BASE}/api/scraper/crawl`,
    '/api/scraper/crawl',
  ]);
});

test('resolveSmartAiTarget preserves lightweight Gemini check and routes fast vs heavy/pipeline/overrides cleanly', () => {
  assert.equal(isLightweightGeminiModel('gemini-3.5-flash-lite'), true);
  assert.equal(isLightweightGeminiModel('gemini-3.5-flash'), true);
  assert.equal(isLightweightGeminiModel('gemini-4-neon'), false);
  assert.equal(isLightweightGeminiModel('nvidia/llama-3.1-nemotron-70b-instruct'), false);

  const lightPlan = resolveSmartAiTarget({
    apiPath: '/api/ai/chat',
    modelId: 'gemini-3.5-flash',
    routingMode: 'smart-split',
    isPipeline: false,
    baseUrl: RENDER_BASE,
  });
  assert.equal(lightPlan.primaryOrigin, 'vercel');
  assert.equal(lightPlan.fallbackOrigin, 'render');
  assert.equal(lightPlan.routePath, 'vercel-direct');
  assert.equal(lightPlan.reasonCode, 'FAST_MODEL_VERCEL');

  const heavyPlan = resolveSmartAiTarget({
    apiPath: '/api/ai/chat',
    modelId: 'gemini-4-neon',
    routingMode: 'smart-split',
    isPipeline: false,
    baseUrl: RENDER_BASE,
  });
  assert.equal(heavyPlan.primaryOrigin, 'render');
  assert.equal(heavyPlan.fallbackOrigin, 'vercel');
  assert.equal(heavyPlan.routePath, 'render-ai');
  assert.equal(heavyPlan.reasonCode, 'HEAVY_MODEL_RENDER');

  const pipelinePlan = resolveSmartAiTarget({
    apiPath: '/api/llm/chat',
    modelId: 'gemini-3.5-flash',
    routingMode: 'smart-split',
    isPipeline: true,
    baseUrl: RENDER_BASE,
  });
  assert.equal(pipelinePlan.primaryOrigin, 'render');
  assert.equal(pipelinePlan.fallbackOrigin, 'vercel');
  assert.equal(pipelinePlan.reasonCode, 'ORCHESTRATION_RENDER');

  const vercelOnly = resolveSmartAiTarget({
    apiPath: '/api/ai/chat',
    modelId: 'gemini-4-neon',
    routingMode: 'vercel-only',
    baseUrl: RENDER_BASE,
  });
  assert.equal(vercelOnly.primaryOrigin, 'vercel');
  assert.equal(vercelOnly.fallbackUrl, null);
  assert.equal(vercelOnly.reasonCode, 'ADMIN_OVERRIDE_VERCEL');
});

test('resolveAiBackendTarget routes all ultra-fast direct models & specialized fast endpoints to Vercel by default', () => {
  const fastModels = [
    'nvidia/nemotron-3.5-bolt-e4b',
    'gemini-3.5-flash',
    'gemini-3.5-flash-lite',
    'orcarouter/free',
    'z-ai/glm-5.3-flash-free',
    'z-ai/glm-5.3-flash',
    'minimaxai/minimax-m3.1-flash',
    'perplexity-ai/pplx-decider-v1.3',
    'nvidia/nemotron-3.5-decision-8b',
    'kumo-tabular',
    'kumo-relational',
  ];

  for (const modelId of fastModels) {
    assert.equal(isFastDirectModel(modelId), true, `${modelId} must be fast direct`);
    const decision = resolveAiBackendTarget({
      modelId,
      routingMode: 'smart-split',
      baseUrl: RENDER_BASE,
      thinkingLevel: 'minimal',
      maxTokens: 4096,
      historyCount: 6,
      promptChars: 500,
    });
    assert.equal(decision.primary, 'vercel', `${modelId} should default to vercel`);
    assert.equal(decision.fallback, 'render');
    assert.equal(decision.reasonCode, 'FAST_MODEL_VERCEL');
    assert.ok(decision.labelEn.length > 0 && decision.labelFa.length > 0);
  }

  // `auto` resolving to site default Bolt -> Vercel Direct
  const autoFast = resolveAiBackendTarget({
    modelId: 'auto',
    resolvedModelId: 'nvidia/nemotron-3.5-bolt-e4b',
    routingMode: 'smart-split',
    baseUrl: RENDER_BASE,
  });
  assert.equal(autoFast.primary, 'vercel');
  assert.equal(autoFast.reasonCode, 'FAST_MODEL_VERCEL');

  // Direct fast single-model call via /api/llm/chat (isPipeline: false) -> Vercel Direct
  const directLlmFast = resolveAiBackendTarget({
    apiPath: '/api/llm/chat',
    modelId: 'orcarouter/free',
    isPipeline: false,
    routingMode: 'smart-split',
    baseUrl: RENDER_BASE,
  });
  assert.equal(directLlmFast.primary, 'vercel');
  assert.equal(directLlmFast.reasonCode, 'FAST_MODEL_VERCEL');
});

test('resolveAiBackendTarget routes all 4 orchestrations, heavy models, and Spider endpoints to Render', () => {
  for (const orchMode of [
    'smart-orchestrator',
    'symphony-orchestrator',
    'autonomous-agent',
    'academic-writer',
  ]) {
    const decision = resolveAiBackendTarget({
      modelId: orchMode,
      routingMode: 'smart-split',
      baseUrl: RENDER_BASE,
    });
    assert.equal(decision.primary, 'render', `${orchMode} must target render`);
    assert.equal(decision.fallback, 'vercel');
    assert.equal(decision.reasonCode, 'ORCHESTRATION_RENDER');
  }

  const spiderDecision = resolveAiBackendTarget({
    apiPath: '/api/scraper/crawl',
    routingMode: 'smart-split',
    baseUrl: RENDER_BASE,
  });
  assert.equal(spiderDecision.primary, 'render');
  assert.equal(spiderDecision.reasonCode, 'ORCHESTRATION_RENDER');

  for (const heavyModel of [
    'nvidia/nemotron-3-ultra-550b-a55b',
    'nvidia/nemotron-3.5-super-vl-120b-a12b',
    'nvidia/nemotron-3.5-lightning-30b-a3b',
    'moonshotai/kimi-k3.1-pro',
    'deepseek/deepseek-v4.1-flash-1214-free',
    'gemini-4-neon',
  ]) {
    const decision = resolveAiBackendTarget({
      modelId: heavyModel,
      routingMode: 'smart-split',
      baseUrl: RENDER_BASE,
    });
    assert.equal(decision.primary, 'render', `${heavyModel} must target render`);
    assert.equal(decision.fallback, 'vercel');
    assert.equal(decision.reasonCode, 'HEAVY_MODEL_RENDER');
  }

  // `auto` resolving to a heavy model -> Render
  const autoHeavy = resolveAiBackendTarget({
    modelId: 'auto',
    resolvedModelId: 'nvidia/nemotron-3-ultra-550b-a55b',
    routingMode: 'smart-split',
    baseUrl: RENDER_BASE,
  });
  assert.equal(autoHeavy.primary, 'render');
  assert.equal(autoHeavy.reasonCode, 'HEAVY_MODEL_RENDER');
});

test('resolveAiBackendTarget dynamically escalates fast models to Render on slow runtime settings', () => {
  // 1) High Thinking / Reasoning Depth
  assert.equal(
    resolveAiBackendTarget({
      modelId: 'nvidia/nemotron-3.5-bolt-e4b',
      thinkingLevel: 'high',
      baseUrl: RENDER_BASE,
    }).reasonCode,
    'ESCALATED_HIGH_THINKING'
  );
  assert.equal(
    resolveAiBackendTarget({
      modelId: 'gemini-3.5-flash',
      reasoningEffort: 'deep',
      baseUrl: RENDER_BASE,
    }).reasonCode,
    'ESCALATED_HIGH_THINKING'
  );
  assert.equal(
    resolveAiBackendTarget({
      modelId: 'gemini-3.5-flash-lite',
      thinkingBudget: 8192,
      baseUrl: RENDER_BASE,
    }).reasonCode,
    'ESCALATED_HIGH_THINKING'
  );

  // 2) Long Output / Deep Analysis
  assert.equal(
    resolveAiBackendTarget({
      modelId: 'nvidia/nemotron-3.5-bolt-e4b',
      maxTokens: 12000,
      baseUrl: RENDER_BASE,
    }).reasonCode,
    'ESCALATED_LONG_OUTPUT'
  );
  assert.equal(
    resolveAiBackendTarget({
      modelId: 'orcarouter/free',
      longOutput: true,
      baseUrl: RENDER_BASE,
    }).reasonCode,
    'ESCALATED_LONG_OUTPUT'
  );

  // 3) Heavy Tools (Spider/webScrape, deepResearch, cuOpt, multi-step tools, audio)
  assert.equal(
    resolveAiBackendTarget({
      modelId: 'nvidia/nemotron-3.5-bolt-e4b',
      webScrape: true,
      baseUrl: RENDER_BASE,
    }).reasonCode,
    'ESCALATED_HEAVY_TOOLS'
  );
  assert.equal(
    resolveAiBackendTarget({
      modelId: 'gemini-3.5-flash',
      cuoptSkills: ['vrp'],
      baseUrl: RENDER_BASE,
    }).reasonCode,
    'ESCALATED_HEAVY_TOOLS'
  );
  assert.equal(
    resolveAiBackendTarget({
      modelId: 'gemini-3.5-flash',
      hasAudio: true,
      baseUrl: RENDER_BASE,
    }).reasonCode,
    'ESCALATED_HEAVY_TOOLS'
  );

  // 4) Large Payload / High Attachment Count / Long History / Large Prompt
  assert.equal(
    resolveAiBackendTarget({
      modelId: 'nvidia/nemotron-3.5-bolt-e4b',
      payloadBytes: VERCEL_ESCALATION_PAYLOAD_BYTES + 1,
      baseUrl: RENDER_BASE,
    }).reasonCode,
    'ESCALATED_LARGE_PAYLOAD'
  );
  assert.equal(
    resolveAiBackendTarget({
      modelId: 'nvidia/nemotron-3.5-bolt-e4b',
      historyCount: 40,
      baseUrl: RENDER_BASE,
    }).reasonCode,
    'ESCALATED_LARGE_PAYLOAD'
  );
  assert.equal(
    resolveAiBackendTarget({
      modelId: 'nvidia/nemotron-3.5-bolt-e4b',
      promptChars: 60_000,
      baseUrl: RENDER_BASE,
    }).reasonCode,
    'ESCALATED_LARGE_PAYLOAD'
  );
  assert.equal(
    resolveAiBackendTarget({
      modelId: 'nvidia/nemotron-3.5-bolt-e4b',
      attachmentCount: 4,
      baseUrl: RENDER_BASE,
    }).reasonCode,
    'ESCALATED_LARGE_PAYLOAD'
  );

  // Admin overrides & unconfigured Render
  const renderFirst = resolveAiBackendTarget({
    modelId: 'nvidia/nemotron-3.5-bolt-e4b',
    routingMode: 'render-first',
    baseUrl: RENDER_BASE,
  });
  assert.equal(renderFirst.primary, 'render');
  assert.equal(renderFirst.fallback, 'vercel');
  assert.equal(renderFirst.reasonCode, 'ADMIN_OVERRIDE_RENDER');

  const unconfigured = resolveAiBackendTarget({
    modelId: 'nvidia/nemotron-3-ultra-550b-a55b',
    thinkingLevel: 'high',
    routingMode: 'smart-split',
    baseUrl: '',
  });
  assert.equal(unconfigured.primary, 'vercel');
  assert.equal(unconfigured.fallback, null);
  assert.equal(unconfigured.reasonCode, 'RENDER_UNCONFIGURED');
});

test('smart-split handles bidirectional failover for Bolt & escalated requests plus X-Fallback-Hint: vercel', async () => {
  const hintResponse = new Response('capacity', {
    status: 200,
    headers: { 'X-Fallback-Hint': 'vercel' },
  });
  assert.equal(shouldFallbackResponse(hintResponse), true);

  // 1) Default Bolt tries Vercel first, then fails over to Render on 504
  const boltCalls: string[] = [];
  const resBolt = await fetchAiWithVercelFallback(
    '/api/ai/chat',
    { method: 'POST', body: JSON.stringify({ prompt: 'hi' }) },
    {
      baseUrl: RENDER_BASE,
      routingMode: 'smart-split',
      modelId: 'nvidia/nemotron-3.5-bolt-e4b',
      isPipeline: false,
      fetchImpl: async (input) => {
        const url = String(input);
        boltCalls.push(url);
        if (url === '/api/ai/chat') {
          return new Response('Gateway Timeout', { status: 504 });
        }
        return new Response(JSON.stringify({ ok: true, via: 'render-standby' }), {
          status: 200,
        });
      },
    }
  );
  assert.equal(resBolt.status, 200);
  assert.deepEqual(boltCalls, ['/api/ai/chat', `${RENDER_BASE}/api/ai/chat`]);

  // 2) Bolt with thinkingLevel='high' escalates to Render first, then fails over to Vercel on 503
  const escalatedCalls: string[] = [];
  const routeEvents: string[] = [];
  const resEscalated = await fetchAiWithVercelFallback(
    '/api/ai/chat',
    { method: 'POST', body: JSON.stringify({ prompt: 'solve Maxwell equations' }) },
    {
      baseUrl: RENDER_BASE,
      routingMode: 'smart-split',
      modelId: 'nvidia/nemotron-3.5-bolt-e4b',
      thinkingLevel: 'high',
      onRouteResolved: (routePath, _target, decision) => {
        routeEvents.push(`${routePath}:${decision?.reasonCode ?? 'none'}`);
      },
      fetchImpl: async (input) => {
        const url = String(input);
        escalatedCalls.push(url);
        if (url.startsWith(RENDER_BASE)) {
          return new Response('Overloaded', { status: 503 });
        }
        return new Response(JSON.stringify({ ok: true, via: 'vercel-failover' }), {
          status: 200,
        });
      },
    }
  );
  assert.equal(resEscalated.status, 200);
  assert.deepEqual(escalatedCalls, [`${RENDER_BASE}/api/ai/chat`, '/api/ai/chat']);
  assert.deepEqual(routeEvents, [
    'render-ai:ESCALATED_HIGH_THINKING',
    'vercel-failover:ESCALATED_HIGH_THINKING',
  ]);
});

test('enforces >2.5 MB smart-split escalation to Render and 3.5 MB Vercel Hobby hard cap (413)', async () => {
  const mediumHeavy = 'y'.repeat(VERCEL_ESCALATION_PAYLOAD_BYTES + 10_000);
  const mediumCalls: string[] = [];
  const mediumDecision = await fetchAiWithVercelFallback(
    '/api/ai/chat',
    { method: 'POST', body: mediumHeavy },
    {
      baseUrl: RENDER_BASE,
      routingMode: 'smart-split',
      modelId: 'nvidia/nemotron-3.5-bolt-e4b',
      fetchImpl: async (input) => {
        mediumCalls.push(String(input));
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    }
  );
  assert.equal(mediumDecision.status, 200);
  assert.deepEqual(mediumCalls, [`${RENDER_BASE}/api/ai/chat`]);

  const oversized = 'x'.repeat(VERCEL_SAFE_PAYLOAD_BYTES + 1024);
  const check = checkVercelPayloadLimit(oversized);
  assert.equal(check.ok, false);

  // Under vercel-only, blocks locally with HTTP 413 without hitting network
  let networkCalled = false;
  const blocked = await fetchAiWithVercelFallback(
    '/api/ai/chat',
    { method: 'POST', body: oversized },
    {
      baseUrl: RENDER_BASE,
      routingMode: 'vercel-only',
      modelId: 'gemini-3.5-flash-lite',
      fetchImpl: async () => {
        networkCalled = true;
        return new Response('ok', { status: 200 });
      },
    }
  );
  assert.equal(networkCalled, false);
  assert.equal(blocked.status, 413);
  const blockedJson = (await blocked.json()) as { code?: string };
  assert.equal(blockedJson.code, 'PAYLOAD_TOO_LARGE_VERCEL');

  // Under smart-split with Render available, escalates oversized body to Render instead of failing
  const escalatedCalls: string[] = [];
  const escalated = await fetchAiWithVercelFallback(
    '/api/ai/chat',
    { method: 'POST', body: oversized },
    {
      baseUrl: RENDER_BASE,
      routingMode: 'smart-split',
      modelId: 'gemini-3.5-flash-lite',
      isPipeline: false,
      fetchImpl: async (input) => {
        escalatedCalls.push(String(input));
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    }
  );
  assert.equal(escalated.status, 200);
  assert.deepEqual(escalatedCalls, [`${RENDER_BASE}/api/ai/chat`]);
});
