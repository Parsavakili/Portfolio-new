import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCategoryFailoverChain,
  getEmergencyLlamaFailoverChain,
  resetModelCatalogForTests,
  syncModelCatalog,
  updateCatalogOverrides,
} from './cache';
import { tryDiscoveryOpenAiCompatFailover } from './failoverRunner';
import { DISCOVERY_MAX_MODELS, DISCOVERY_MAX_PER_CATEGORY } from './constants';
import { listAiDiagnosticModels } from '../../aiDiagnostics';

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('tracks newlyDiscovered and removedIds snapshot diff across consecutive syncs', async () => {
  resetModelCatalogForTests();
  let round = 1;
  const fetchFn: typeof fetch = async (input) => {
    const url = String(input);
    if (!url.includes('mistral.ai')) return mockJsonResponse({ data: [] });
    if (round === 1) {
      return mockJsonResponse({
        data: [
          { id: 'mistral-small-latest', capabilities: { completion_chat: true } },
          { id: 'codestral-latest', capabilities: { completion_chat: true } },
        ],
      });
    }
    return mockJsonResponse({
      data: [
        { id: 'codestral-latest', capabilities: { completion_chat: true } },
        { id: 'mistral-medium-latest', capabilities: { completion_chat: true } },
      ],
    });
  };

  const snap1 = await syncModelCatalog(true, {
    env: { MISTRAL_API_KEY: 'test-key' },
    fetchImpl: fetchFn,
    nowMs: 1_700_000_000_000,
  });
  assert.equal(snap1.diff.newlyDiscovered.length, 0);
  assert.equal(snap1.diff.removedIds.length, 0);

  round = 2;
  const snap2 = await syncModelCatalog(true, {
    env: { MISTRAL_API_KEY: 'test-key' },
    fetchImpl: fetchFn,
    nowMs: 1_700_000_060_000,
  });
  assert.deepEqual(snap2.diff.newlyDiscovered, ['mistral-medium-latest']);
  assert.deepEqual(snap2.diff.removedIds, ['mistral-small-latest']);
  resetModelCatalogForTests();
});

test('enforces bounded caps (<=100 total, <=20 per category) and single-flight concurrency lock', async () => {
  resetModelCatalogForTests();
  let upstreamFetchCount = 0;

  const largeDataset = Array.from({ length: 140 }, (_, i) => ({
    id: `vendor/qwen-coder-model-${i}:free`,
    name: `Qwen Coder ${i}`,
    context_length: 131_072,
    pricing: { prompt: '0', completion: '0' },
  }));

  const fetchFn: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('openrouter.ai')) {
      upstreamFetchCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 25));
      return mockJsonResponse({ data: largeDataset });
    }
    return mockJsonResponse({ data: [] });
  };

  const opts = {
    env: { OPENROUTER_API_KEY: 'test-or' },
    fetchImpl: fetchFn,
    nowMs: 1_700_000_000_000,
  };

  const [a, b, c] = await Promise.all([
    syncModelCatalog(true, opts),
    syncModelCatalog(true, opts),
    syncModelCatalog(true, opts),
  ]);

  assert.equal(upstreamFetchCount, 1);
  assert.ok(a.models.length <= DISCOVERY_MAX_MODELS);
  assert.ok(a.byCategory.coding.length <= DISCOVERY_MAX_PER_CATEGORY);
  assert.equal(a.models.length, b.models.length);
  assert.equal(b.models.length, c.models.length);

  // Deep Live Scan non-regression: diagnostic catalog stays curated and does NOT balloon
  const diagModels = listAiDiagnosticModels();
  assert.ok(diagModels.length <= 25);
  assert.equal(
    diagModels.some((m) => m.internalModelId.includes('qwen-coder-model-')),
    false
  );

  resetModelCatalogForTests();
});

test('two-phase failover tries non-Llama first, falls back to Large-Llama only as last resort, and respects admin toggle', async () => {
  resetModelCatalogForTests();
  const discoveryFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('openrouter.ai/api/v1/models')) {
      return mockJsonResponse({
        data: [
          {
            id: 'qwen/qwen3-coder:free',
            name: 'Qwen3 Coder',
            context_length: 131_072,
            pricing: { prompt: '0', completion: '0' },
          },
          {
            id: 'meta-llama/llama-3.3-70b-instruct:free',
            name: 'Llama 3.3 70B',
            context_length: 131_072,
            pricing: { prompt: '0', completion: '0' },
          },
        ],
      });
    }
    return mockJsonResponse({ data: [] });
  };

  await syncModelCatalog(true, {
    env: { OPENROUTER_API_KEY: 'test-or-key' },
    fetchImpl: discoveryFetch,
    nowMs: 1_700_000_000_000,
    allowLlamaEmergencyFallback: true,
  });

  // Normal Phase 1 chain never contains Llama
  const phase1Chain = getCategoryFailoverChain('coding', { maxItems: 6 });
  assert.equal(
    phase1Chain.some((m) => m.id.includes('llama')),
    false
  );
  assert.equal(getEmergencyLlamaFailoverChain().length, 1);

  // Case A: Non-Llama primary failover succeeds -> emergencyFallbackUsed = false
  const nonLlamaCalls: string[] = [];
  const primaryOut = await tryDiscoveryOpenAiCompatFailover({
    category: 'coding',
    excludeIds: [],
    messages: [{ role: 'user', content: 'hi' }],
    stream: false,
    env: { OPENROUTER_API_KEY: 'test-or-key' },
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(String(init?.body || '{}')) as { model?: string };
      nonLlamaCalls.push(body.model || '');
      return mockJsonResponse({
        choices: [{ message: { content: 'Non-Llama OK' } }],
      });
    },
  });
  assert.equal(primaryOut?.emergencyFallbackUsed, false);
  assert.equal(primaryOut?.failoverUsed, true);
  assert.equal(nonLlamaCalls.some((id) => id.includes('llama')), false);

  // Case B: All non-Llama fail -> Phase 2 emergency Llama activates cleanly
  const phase2Calls: string[] = [];
  const emergencyOut = await tryDiscoveryOpenAiCompatFailover({
    category: 'coding',
    excludeIds: [],
    messages: [{ role: 'user', content: 'hi' }],
    stream: false,
    env: { OPENROUTER_API_KEY: 'test-or-key' },
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(String(init?.body || '{}')) as { model?: string };
      phase2Calls.push(body.model || '');
      if (!String(body.model).includes('llama')) {
        return mockJsonResponse({ error: 'rate limit' }, 429);
      }
      return mockJsonResponse({
        choices: [{ message: { content: 'Emergency Llama OK' } }],
      });
    },
  });
  assert.equal(emergencyOut?.emergencyFallbackUsed, true);
  assert.equal(emergencyOut?.failoverUsed, true);
  assert.equal(emergencyOut?.resolvedModel, 'meta-llama/llama-3.3-70b-instruct:free');
  assert.ok(phase2Calls.some((id) => !id.includes('llama')));
  assert.ok(phase2Calls.includes('meta-llama/llama-3.3-70b-instruct:free'));

  // Case C: Admin turns toggle off -> Phase 2 skipped and returns null
  const updated = await updateCatalogOverrides({ allowLlamaEmergencyFallback: false });
  assert.equal(updated.overrides.allowLlamaEmergencyFallback, false);
  assert.equal(updated.catalog.emergencyFallbackModels?.length ?? 0, 0);
  assert.equal(getEmergencyLlamaFailoverChain().length, 0);

  const blockedOut = await tryDiscoveryOpenAiCompatFailover({
    category: 'coding',
    excludeIds: [],
    messages: [{ role: 'user', content: 'hi' }],
    stream: false,
    env: { OPENROUTER_API_KEY: 'test-or-key' },
    fetchImpl: async () => mockJsonResponse({ error: 'rate limit' }, 429),
  });
  assert.equal(blockedOut, null);

  resetModelCatalogForTests();
});
