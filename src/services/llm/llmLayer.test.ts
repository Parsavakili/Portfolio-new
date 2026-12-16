import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CentralModelRegistry,
  MemoryModelRegistryAdapter,
  UnifiedLlmClient,
  selectModelDeterministically,
  ORCAROUTER_MODEL_IDS,
  GEMINI_FALLBACK_MODEL_ID,
} from './index';
import {
  TierPolicyEngine,
  MemoryTierStorageAdapter,
} from '../tiers/tierPolicyEngine';
import {
  MemoryResponseCacheAdapter,
  analyzePromptPreRoute,
} from '../deterministic/deterministicPipeline';
import {
  TokenTelemetryStore,
  MemoryTelemetryAdapter,
} from '../deterministic/tokenTelemetry';
import { formatSseEventFrame } from '../runtime/zeroTimeoutTransport';

describe('Phase 1 Multi-Provider LLM Layer & OrcaRouter Integration', () => {
  it('registers all 3 required OrcaRouter models with full schema and executionTimeoutMs: null', () => {
    const registry = new CentralModelRegistry(new MemoryModelRegistryAdapter());
    for (const id of ORCAROUTER_MODEL_IDS) {
      const m = registry.getById(id);
      assert.ok(m, `Missing required OrcaRouter model: ${id}`);
      assert.equal(m.provider, 'orcarouter');
      assert.equal(m.status, 'active');
      assert.equal(m.defaults.executionTimeoutMs, null);
      assert.equal(m.costProfile.isFree, true);
      assert.ok(m.allowedTiers.includes('guest'));
    }
  });

  it('routes lightweight Persian queries deterministically to z-ai/glm-5.3-flash-free without LLM router', () => {
    const registry = new CentralModelRegistry(new MemoryModelRegistryAdapter());
    const policy = new TierPolicyEngine(new MemoryTierStorageAdapter());
    const preRoute = analyzePromptPreRoute('تفاوت خازن سرامیکی و الکترولیتی چیست؟');
    const decision = selectModelDeterministically(
      {
        preRoute,
        actor: { subjectId: 'guest:test', tier: 'guest' },
        hasVisionAttachment: false,
      },
      registry,
      policy
    );
    assert.equal(decision.model.id, 'z-ai/glm-5.3-flash-free');
    assert.equal(decision.reason, 'deterministic-lightweight-free-route');
  });

  it('streams responses via /api/llm/chat, falls back to Gemini 3.5 ONLY on terminal errors, and caches output', async () => {
    const registry = new CentralModelRegistry(new MemoryModelRegistryAdapter());
    const policy = new TierPolicyEngine(new MemoryTierStorageAdapter());
    const cache = new MemoryResponseCacheAdapter();
    const telemetry = new TokenTelemetryStore(new MemoryTelemetryAdapter());

    const calledModels: string[] = [];
    const mockFetch: typeof fetch = async (_url, init) => {
      const parsed = JSON.parse(String(init?.body ?? '{}')) as { model: string };
      calledModels.push(parsed.model);

      // Simulate terminal 401/500 failure on primary OrcaRouter -> trigger Gemini 3.5 fallback
      if (parsed.model !== GEMINI_FALLBACK_MODEL_ID) {
        return new Response(
          JSON.stringify({ error: 'Upstream provider unavailable' }),
          { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
      }

      const encoder = new TextEncoder();
      const bodyStream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            encoder.encode(
              formatSseEventFrame('message', { text: 'Gemini fallback answer.' }) +
                'data: [DONE]\n\n'
            )
          );
          controller.close();
        },
      });
      return new Response(bodyStream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
      });
    };

    const client = new UnifiedLlmClient({
      registry,
      policyEngine: policy,
      cache,
      telemetry,
      fetchImpl: mockFetch,
    });

    let fallbackNotified = false;
    const res1 = await client.chat({
      prompt: 'Explain CAN bus arbitration in two sentences.',
      modelId: 'orcarouter/free',
      actor: { subjectId: 'user:1', tier: 'regular' },
      onFallback: () => {
        fallbackNotified = true;
      },
    });

    assert.equal(res1.ok, true);
    assert.equal(res1.fallbackUsed, true);
    assert.equal(res1.fallbackFromModel, 'orcarouter/free');
    assert.equal(res1.modelId, GEMINI_FALLBACK_MODEL_ID);
    assert.equal(fallbackNotified, true);
    assert.equal(res1.text, 'Gemini fallback answer.');
    assert.deepEqual(calledModels, ['orcarouter/free', GEMINI_FALLBACK_MODEL_ID]);

    // Second identical call hits zero-token cache with zero fetch invocations
    const res2 = await client.chat({
      prompt: 'Explain CAN bus arbitration in two sentences.',
      modelId: 'orcarouter/free',
      actor: { subjectId: 'user:1', tier: 'regular' },
    });
    assert.equal(res2.handledDeterministically, true);
    assert.equal(res2.text, 'Gemini fallback answer.');
    assert.equal(calledModels.length, 2);
  });
});
