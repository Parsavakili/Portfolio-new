import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchOpenRouterModels } from './providers/openrouter';
import {
  CLOUDFLARE_CURATED_DEFAULTS,
  fetchCloudflareDiscoveryModels,
} from './providers/cloudflare';
import { fetchAllDiscoveryProviders } from './providers/index';
import { resolveDiscoveryProviderEndpoint } from './failoverRunner';
import { evaluateLlamaPolicy, LLAMA_EXCLUDE_RE } from './constants';

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('OpenRouter adapter keeps free non-Llama chat models, tags large-Llama emergency when allowed, and tracks droppedCounts', async () => {
  const fetchFn: typeof fetch = async () =>
    mockJsonResponse({
      data: [
        {
          id: 'qwen/qwen3-coder:free',
          name: 'Qwen3 Coder (free)',
          context_length: 131072,
          pricing: { prompt: '0', completion: '0' },
          supported_parameters: ['tools'],
        },
        {
          id: 'anthropic/claude-opus-4',
          name: 'Claude Opus 4',
          context_length: 200000,
          pricing: { prompt: '0.000015', completion: '0.000075' },
        },
        {
          id: 'meta-llama/llama-4-scout:free',
          name: 'Meta Llama 4 Scout (free)',
          context_length: 131072,
          pricing: { prompt: '0', completion: '0' },
        },
        {
          id: 'meta-llama/llama-3.1-8b-instruct:free',
          name: 'Meta Llama 3.1 8B (free)',
          context_length: 131072,
          pricing: { prompt: '0', completion: '0' },
        },
        {
          id: 'openai/text-embedding-3-small:free',
          name: 'Embed 3 Small',
          context_length: 8192,
          pricing: { prompt: '0', completion: '0' },
        },
        {
          id: 'qwen/qwen3-coder:free',
          name: 'Duplicate entry',
          context_length: 131072,
          pricing: { prompt: '0', completion: '0' },
        },
      ],
    });

  const enabled = await fetchOpenRouterModels({
    env: { OPENROUTER_API_KEY: 'test-or-key' },
    fetchImpl: fetchFn,
    allowLlamaEmergencyFallback: true,
  });

  assert.equal(enabled.trace.ok, true);
  assert.equal(enabled.trace.status, 'ok');
  assert.equal(enabled.trace.rawCount, 6);
  assert.equal(enabled.trace.droppedCounts.paid, 1);
  assert.equal(enabled.trace.droppedCounts.llama, 1); // small 8b still dropped
  assert.equal(enabled.trace.droppedCounts.nonChat, 1);
  assert.equal(enabled.trace.droppedCounts.duplicate, 1);
  assert.equal(enabled.trace.emergencyLlamaCount, 1);

  const scout = enabled.models.find((m) => m.id === 'meta-llama/llama-4-scout:free');
  assert.equal(scout?.isEmergencyFallback, true);
  assert.equal(enabled.models.some((m) => m.id === 'meta-llama/llama-3.1-8b-instruct:free'), false);

  const disabled = await fetchOpenRouterModels({
    env: { OPENROUTER_API_KEY: 'test-or-key' },
    fetchImpl: fetchFn,
    allowLlamaEmergencyFallback: false,
  });
  assert.equal(disabled.trace.droppedCounts.llama, 2);
  assert.equal(disabled.trace.emergencyLlamaCount, 0);
  const disabledIds = disabled.models.map((m) => m.id);
  assert.ok(disabledIds.includes('qwen/qwen3-coder:free'));
  assert.ok(disabledIds.includes('openrouter/free'));
  assert.equal(
    disabledIds.some((id) => LLAMA_EXCLUDE_RE.test(id)),
    false
  );
  assert.equal(disabledIds.includes('anthropic/claude-opus-4'), false);
});

test('Unconfigured providers report status=unconfigured without issuing network requests', async () => {
  let called = 0;
  const fetchFn: typeof fetch = async () => {
    called += 1;
    return mockJsonResponse({ data: [] });
  };

  const res = await fetchAllDiscoveryProviders({ env: {}, fetchImpl: fetchFn });
  assert.equal(called, 0);
  assert.equal(res.traces.length, 6);
  for (const trace of res.traces) {
    assert.equal(trace.configured, false);
    assert.equal(trace.status, 'unconfigured');
    assert.equal(trace.ok, true);
  }
});

test('Partial provider failure does not block healthy providers and excludes non-chat/Llama', async () => {
  const fetchFn: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('openrouter.ai')) {
      return mockJsonResponse({ error: 'upstream 500' }, 500);
    }
    if (url.includes('mistral.ai')) {
      return mockJsonResponse({
        data: [
          {
            id: 'codestral-latest',
            capabilities: { completion_chat: true },
            max_context_length: 256000,
          },
          {
            id: 'mistral-embed',
            capabilities: { completion_chat: false },
          },
          {
            id: 'meta-llama-3-70b',
            capabilities: { completion_chat: true },
          },
          {
            id: 'nvidia/kumo-relational',
            capabilities: { completion_chat: true },
          },
        ],
      });
    }
    return mockJsonResponse({ data: [] });
  };

  const res = await fetchAllDiscoveryProviders({
    env: {
      OPENROUTER_API_KEY: 'test-or',
      MISTRAL_API_KEY: 'test-mistral',
    },
    fetchImpl: fetchFn,
  });

  const orTrace = res.traces.find((t) => t.provider === 'openrouter');
  const misTrace = res.traces.find((t) => t.provider === 'mistral');
  assert.equal(orTrace?.status, 'error');
  assert.equal(orTrace?.httpStatus, 500);
  assert.equal(misTrace?.status, 'ok');
  assert.equal(misTrace?.keptCount, 1);
  assert.equal(res.models.length, 1);
  assert.equal(res.models[0]?.id, 'codestral-latest');
  assert.equal(
    res.models.some((m) => LLAMA_EXCLUDE_RE.test(m.id)),
    false
  );
});

test('Cloudflare adapter reports unconfigured when token or account ID is missing', async () => {
  let called = 0;
  const fetchFn: typeof fetch = async () => {
    called += 1;
    return mockJsonResponse({ success: true, result: [] });
  };

  const missingToken = await fetchCloudflareDiscoveryModels({
    env: { CLOUDFLARE_ACCOUNT_ID: 'cf_acct_1234567890' },
    fetchImpl: fetchFn,
  });
  const missingAcct = await fetchCloudflareDiscoveryModels({
    env: { CLOUDFLARE_API_TOKEN: 'cf_secret_tok_987654' },
    fetchImpl: fetchFn,
  });

  assert.equal(called, 0);
  assert.equal(missingToken.trace.status, 'unconfigured');
  assert.equal(missingToken.trace.ok, true);
  assert.equal(missingAcct.trace.status, 'unconfigured');
  assert.equal(missingAcct.trace.ok, true);
});

test('Cloudflare adapter parses /ai/models/search, filters Llama/non-chat, and merges curated defaults', async () => {
  let requestedUrl = '';
  let authHeader = '';
  const fetchFn: typeof fetch = async (input, init) => {
    requestedUrl = String(input);
    authHeader = String((init?.headers as Record<string, string> | undefined)?.Authorization || '');
    return mockJsonResponse({
      success: true,
      result: [
        {
          name: '@cf/qwen/qwen2.5-coder-32b-instruct',
          task: { name: 'Text Generation' },
          properties: [{ property_id: 'context_window', value: '32768' }],
        },
        {
          name: '@cf/zai-org/glm-4.7-flash',
          task: { name: 'Text Generation' },
        },
        {
          name: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
          task: { name: 'Text Generation' },
        },
        {
          name: '@cf/baai/bge-large-en-v1.5',
          task: { name: 'Text Embeddings' },
        },
      ],
    });
  };

  const enabledRes = await fetchCloudflareDiscoveryModels({
    env: {
      CLOUDFLARE_ACCOUNT_ID: 'acct_cf_test_12345',
      CLOUDFLARE_API_TOKEN: 'cf_tok_primary_abc, cf_tok_backup_def',
      CLOUDFLARE_AI_FAST_MODEL: '@cf/qwen/qwen3-8b-fast',
    },
    fetchImpl: fetchFn,
    allowLlamaEmergencyFallback: true,
  });

  assert.ok(requestedUrl.includes('/accounts/acct_cf_test_12345/ai/models/search?task=Text%20Generation'));
  assert.equal(authHeader, 'Bearer cf_tok_primary_abc');
  assert.equal(enabledRes.trace.status, 'ok');
  assert.equal(enabledRes.trace.rawCount, 4);
  assert.equal(enabledRes.trace.droppedCounts.llama, 0);
  assert.equal(enabledRes.trace.emergencyLlamaCount, 1);
  assert.equal(enabledRes.trace.droppedCounts.nonChat, 1);

  const enabledLlama = enabledRes.models.find((m) => m.id === '@cf/meta/llama-3.3-70b-instruct-fp8-fast');
  assert.equal(enabledLlama?.isEmergencyFallback, true);

  const disabledRes = await fetchCloudflareDiscoveryModels({
    env: {
      CLOUDFLARE_ACCOUNT_ID: 'acct_cf_test_12345',
      CLOUDFLARE_API_TOKEN: 'cf_tok_primary_abc, cf_tok_backup_def',
      CLOUDFLARE_AI_FAST_MODEL: '@cf/qwen/qwen3-8b-fast',
    },
    fetchImpl: fetchFn,
    allowLlamaEmergencyFallback: false,
  });

  assert.equal(disabledRes.trace.droppedCounts.llama, 1);
  assert.equal(disabledRes.trace.emergencyLlamaCount, 0);

  const ids = disabledRes.models.map((m) => m.id);
  assert.ok(ids.includes('@cf/qwen/qwen2.5-coder-32b-instruct'));
  assert.ok(ids.includes('@cf/zai-org/glm-4.7-flash'));
  assert.ok(ids.includes('@cf/qwen/qwen3-8b-fast'));
  for (const curated of CLOUDFLARE_CURATED_DEFAULTS) {
    assert.ok(ids.includes(curated.id));
  }
  assert.equal(
    ids.some((id) => LLAMA_EXCLUDE_RE.test(id)),
    false
  );
});

test('Cloudflare falls back to curated non-Llama defaults on error, redacts secrets, and resolves OpenAI endpoint', async () => {
  const acct = 'acct_secret_987654321';
  const tok = 'cf_secret_token_xyz999';
  const fetchFn: typeof fetch = async () => {
    throw new Error(`Failed GET https://api.cloudflare.com/client/v4/accounts/${acct}/ai/models/search Bearer ${tok}`);
  };

  const res = await fetchCloudflareDiscoveryModels({
    env: { CLOUDFLARE_ACCOUNT_ID: acct, CLOUDFLARE_API_TOKEN: `${tok},backup_tok` },
    fetchImpl: fetchFn,
  });

  assert.equal(res.trace.status, 'error');
  assert.equal(res.models.length, CLOUDFLARE_CURATED_DEFAULTS.length);
  assert.equal(res.trace.errorMessage?.includes(acct), false);
  assert.equal(res.trace.errorMessage?.includes(tok), false);

  const endpoint = resolveDiscoveryProviderEndpoint('cloudflare', {
    CLOUDFLARE_ACCOUNT_ID: acct,
    CLOUDFLARE_API_TOKEN: `${tok},backup_tok`,
  });
  assert.equal(
    endpoint?.url,
    `https://api.cloudflare.com/client/v4/accounts/${acct}/ai/v1/chat/completions`
  );
  assert.equal(endpoint?.apiKey, tok);
  assert.equal(endpoint?.breakerSlot, 'cloudflare');
});

test('evaluateLlamaPolicy separates non-Llama, small/guard Llama, and large-Llama emergency tiers', () => {
  assert.equal(evaluateLlamaPolicy('qwen/qwen3-8b', 'Qwen3 8B', true), 'allow-primary');
  assert.equal(evaluateLlamaPolicy('meta-llama/llama-3.2-1b-instruct', 'Llama 3.2 1B', true), 'drop-llama');
  assert.equal(evaluateLlamaPolicy('meta-llama/llama-3.2-3b-instruct', 'Llama 3.2 3B', true), 'drop-llama');
  assert.equal(evaluateLlamaPolicy('meta-llama/llama-3.1-8b-instruct', 'Llama 3.1 8B', true), 'drop-llama');
  assert.equal(evaluateLlamaPolicy('meta-llama/llama-3.2-11b-vision', 'Llama 3.2 11B', true), 'drop-llama');
  assert.equal(evaluateLlamaPolicy('meta-llama/llama-guard-3-8b', 'Llama Guard 3', true), 'drop-llama');
  assert.equal(evaluateLlamaPolicy('meta-llama/llama-prompt-guard-2-86m', 'Prompt Guard', true), 'drop-llama');
  assert.equal(evaluateLlamaPolicy('meta-llama/llama-mystery-instruct', 'Llama Mystery', true), 'drop-llama');

  assert.equal(evaluateLlamaPolicy('@cf/meta/llama-3.3-70b-instruct-fp8-fast', 'Llama 3.3 70B', true), 'allow-emergency');
  assert.equal(evaluateLlamaPolicy('meta-llama/llama-3.1-405b-instruct:free', 'Llama 3.1 405B', true), 'allow-emergency');
  assert.equal(evaluateLlamaPolicy('meta-llama/llama-4-scout-17b-16e-instruct', 'Llama 4 Scout', true), 'allow-emergency');
  assert.equal(evaluateLlamaPolicy('meta-llama/llama-4-maverick-17b-128e-instruct', 'Llama 4 Maverick', true), 'allow-emergency');
  assert.equal(evaluateLlamaPolicy('meta-llama/llama-3.3-70b-instruct', 'Llama 3.3 70B', false), 'drop-llama');
});
