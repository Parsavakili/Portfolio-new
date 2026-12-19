import test from 'node:test';
import assert from 'node:assert/strict';
import { rankDiscoveredModels } from './ranker';
import type { RawDiscoveredModel } from './types';
import type { ProviderBreakerSnapshot } from '../../traffic/providerBreaker';

const NOW_MS = Date.UTC(2026, 5, 1, 0, 0, 0);
const DAY_MS = 24 * 60 * 60 * 1000;

function makeModel(partial: Partial<RawDiscoveredModel> & { id: string }): RawDiscoveredModel {
  return {
    displayName: partial.id,
    provider: 'openrouter',
    contextLength: 131_072,
    supportsVision: false,
    supportsReasoning: false,
    supportsTools: true,
    isFree: true,
    ...partial,
  };
}

test('computes 0-100 per-category scores and demotes open circuit-breaker providers', () => {
  const breakers: ProviderBreakerSnapshot[] = [
    {
      slotId: 'orcarouter',
      state: 'open',
      consecutiveFailures: 5,
      openedAt: NOW_MS - 10_000,
      cooldownUntil: NOW_MS + 60_000,
      lastFailureAt: NOW_MS - 10_000,
      lastSuccessAt: null,
      lastError: 'HTTP 429',
    },
  ];

  const ranked = rankDiscoveredModels(
    [
      makeModel({
        id: 'qwen/qwen3-coder:free',
        provider: 'openrouter',
        contextLength: 262_144,
        createdAt: NOW_MS - 5 * DAY_MS,
      }),
      makeModel({
        id: 'codestral-latest',
        provider: 'mistral',
        contextLength: 256_000,
        createdAt: NOW_MS - 20 * DAY_MS,
      }),
    ],
    { nowMs: NOW_MS, breakers }
  );

  assert.equal(ranked.byCategory.coding[0]?.id, 'codestral-latest');
  assert.equal(ranked.recommendedByCategory.coding, 'codestral-latest');
  assert.equal(ranked.byCategory.coding[1]?.healthState, 'open');

  for (const m of ranked.models) {
    for (const val of Object.values(m.scores)) {
      assert.ok(val >= 0 && val <= 100);
    }
  }
});

test('detects isNew from recent createdAt (<=60d) or recent firstSeenAt (<=14d)', () => {
  const ranked = rankDiscoveredModels(
    [
      makeModel({ id: 'new-created-model', createdAt: NOW_MS - 15 * DAY_MS }),
      makeModel({ id: 'new-seen-model', createdAt: NOW_MS - 200 * DAY_MS }),
      makeModel({ id: 'old-model', createdAt: NOW_MS - 200 * DAY_MS }),
    ],
    {
      nowMs: NOW_MS,
      firstSeenMap: {
        'new-seen-model': NOW_MS - 3 * DAY_MS,
        'old-model': NOW_MS - 45 * DAY_MS,
      },
    }
  );

  const byId = new Map(ranked.models.map((m) => [m.id, m]));
  assert.equal(byId.get('new-created-model')?.isNew, true);
  assert.equal(byId.get('new-seen-model')?.isNew, true);
  assert.equal(byId.get('old-model')?.isNew, false);
});

test('respects Admin pinnedIds (always first), hiddenIds (excluded), and Large-Llama emergency isolation', () => {
  const ranked = rankDiscoveredModels(
    [
      makeModel({ id: 'model-a-high', contextLength: 1_000_000, curatedPriority: 12 }),
      makeModel({ id: 'model-b-pinned', contextLength: 32_000 }),
      makeModel({ id: 'model-c-hidden', contextLength: 500_000 }),
      makeModel({ id: 'meta-llama/llama-4-maverick:free', contextLength: 500_000 }),
      makeModel({ id: 'meta-llama/llama-3.1-8b-instruct:free', contextLength: 131_072 }),
    ],
    {
      nowMs: NOW_MS,
      overrides: {
        pinnedIds: ['model-b-pinned'],
        hiddenIds: ['model-c-hidden'],
        categoryOverrides: {},
        autoRefreshHours: 6,
        allowLlamaEmergencyFallback: true,
        updatedAt: new Date(NOW_MS).toISOString(),
      },
    }
  );

  const ids = ranked.models.map((m) => m.id);
  assert.equal(ids[0], 'model-b-pinned');
  assert.equal(ids.includes('model-c-hidden'), false);
  assert.equal(ids.includes('meta-llama/llama-4-maverick:free'), false);
  assert.equal(ids.includes('meta-llama/llama-3.1-8b-instruct:free'), false);

  assert.equal(ranked.emergencyFallbackModels.length, 1);
  const emergency = ranked.emergencyFallbackModels[0];
  assert.equal(emergency?.id, 'meta-llama/llama-4-maverick:free');
  assert.equal(emergency?.isEmergencyFallback, true);
  assert.ok((emergency?.overallScore ?? 99) <= 10);
  for (const val of Object.values(emergency?.scores ?? {})) {
    assert.ok(val <= 10);
  }
  for (const recId of Object.values(ranked.recommendedByCategory)) {
    assert.notEqual(recId, 'meta-llama/llama-4-maverick:free');
  }
});

test('caps emergencyFallbackModels at <=10 without crowding out non-Llama models and drops when toggled off', () => {
  const primaries = Array.from({ length: 12 }, (_, i) =>
    makeModel({ id: `qwen/model-${i}`, contextLength: 131_072 })
  );
  const llamas = Array.from({ length: 14 }, (_, i) =>
    makeModel({ id: `meta-llama/llama-3.3-70b-${i}`, contextLength: 131_072 })
  );

  const enabled = rankDiscoveredModels([...primaries, ...llamas], {
    nowMs: NOW_MS,
    allowLlamaEmergencyFallback: true,
  });
  assert.equal(enabled.models.length, 12);
  assert.equal(enabled.emergencyFallbackModels.length, 10);
  assert.ok(enabled.models.length + enabled.emergencyFallbackModels.length <= 100);

  const disabled = rankDiscoveredModels([...primaries, ...llamas], {
    nowMs: NOW_MS,
    allowLlamaEmergencyFallback: false,
  });
  assert.equal(disabled.models.length, 12);
  assert.equal(disabled.emergencyFallbackModels.length, 0);
});

test('guarantees all 5 categories are populated and Llama-free even with sparse primary pools', () => {
  const ranked = rankDiscoveredModels(
    [makeModel({ id: 'qwen/qwen3-coder:free', supportsVision: true })],
    { nowMs: NOW_MS, allowLlamaEmergencyFallback: false }
  );
  for (const cat of ['fast', 'coding', 'reasoning', 'vision', 'general'] as const) {
    assert.ok(ranked.byCategory[cat].length >= 1, `Expected category ${cat} to be populated`);
    assert.ok(ranked.recommendedByCategory[cat], `Expected recommended model for ${cat}`);
    assert.equal(
      ranked.byCategory[cat].some((m) => /llama/i.test(m.id) || m.isEmergencyFallback),
      false
    );
  }
});
