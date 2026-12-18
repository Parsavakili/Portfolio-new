import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BYOK_STORAGE_KEY,
  clearByokKey,
  isByokActive,
  loadByokConfig,
  maskByokKey,
  saveByokConfig,
  type ByokStorageAdapters,
} from './storage';
import {
  BYOK_LLAMA_EXCLUDE_RE,
  BYOK_PROVIDER_META,
  type ByokConfig,
} from './types';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

test('switches cleanly between localStorage and sessionStorage with zero key residue', () => {
  const local = createMemoryStorage();
  const session = createMemoryStorage();
  const adapters: ByokStorageAdapters = { local, session };

  const persisted: ByokConfig = {
    enabled: true,
    provider: 'openrouter',
    apiKey: 'sk-or-v1-secret-token-9x2a',
    modelId: 'openrouter/free',
    sessionOnly: false,
  };
  saveByokConfig(persisted, adapters);
  assert.ok(local.getItem(BYOK_STORAGE_KEY));
  assert.equal(session.getItem(BYOK_STORAGE_KEY), null);
  assert.equal(loadByokConfig(adapters).sessionOnly, false);

  saveByokConfig({ ...persisted, sessionOnly: true }, adapters);
  assert.equal(local.getItem(BYOK_STORAGE_KEY), null);
  assert.ok(session.getItem(BYOK_STORAGE_KEY));
  const reloaded = loadByokConfig(adapters);
  assert.equal(reloaded.sessionOnly, true);
  assert.equal(reloaded.apiKey, persisted.apiKey);

  const cleared = clearByokKey(adapters);
  assert.equal(local.getItem(BYOK_STORAGE_KEY), null);
  assert.equal(session.getItem(BYOK_STORAGE_KEY), null);
  assert.equal(cleared.enabled, false);
  assert.equal(cleared.apiKey, '');
  assert.equal(isByokActive(cleared), false);
});

test('masks API keys safely without revealing middle characters', () => {
  assert.equal(maskByokKey(''), '');
  assert.equal(maskByokKey('short'), '••••••');
  assert.equal(maskByokKey('sk-or-v1-abcdefghij9x2a'), 'sk-or-•••••9x2a');
  assert.equal(maskByokKey('AIzaSyD-1234567890wxyz'), 'AIza•••••wxyz');
});

test('enforces zero-Llama across all BYOK defaults, presets, and saved configs', () => {
  for (const meta of Object.values(BYOK_PROVIDER_META)) {
    assert.equal(BYOK_LLAMA_EXCLUDE_RE.test(meta.defaultModel), false);
    for (const preset of meta.presets) {
      assert.equal(BYOK_LLAMA_EXCLUDE_RE.test(preset.id), false);
    }
  }

  const adapters: ByokStorageAdapters = {
    local: createMemoryStorage(),
    session: createMemoryStorage(),
  };
  const saved = saveByokConfig(
    {
      enabled: true,
      provider: 'openrouter',
      apiKey: 'sk-or-v1-valid-key-1234',
      modelId: 'meta-llama/llama-4-scout:free',
      sessionOnly: false,
    },
    adapters
  );
  assert.equal(saved.modelId, 'openrouter/free');
  assert.equal(
    isByokActive({
      enabled: true,
      provider: 'openrouter',
      apiKey: 'sk-or-v1-valid-key-1234',
      modelId: 'meta-llama/llama-3.3-70b',
      sessionOnly: false,
    }),
    false
  );
});
