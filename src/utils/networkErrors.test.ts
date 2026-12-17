import assert from 'node:assert/strict';
import test from 'node:test';
import { createAiNetworkDiagnostic, isTransientNetworkError } from './networkErrors';

test('structured AI diagnostics normalize provider context and redact secret material', () => {
  const diagnostic = createAiNetworkDiagnostic({
    internalModelId: 'z-ai/glm-5.3-flash',
    provider: 'nvidia',
    apiKeySlot: 'nvidia:primary',
    endpoint: 'https://example.invalid/v1/chat/completions',
    stage: 'answer',
    failingLayer: 'provider',
    elapsedSeconds: 2.5,
    fallbackUsed: true,
    error: new Error('HTTP_503 Bearer nvapi-secretvalue123 upstream unavailable'),
  });
  assert.equal(diagnostic.httpStatus, 503);
  assert.equal(diagnostic.elapsedSeconds, 2.5);
  assert.equal(diagnostic.fallbackUsed, true);
  assert.doesNotMatch(diagnostic.upstreamError, /nvapi-secretvalue123/);
});

test('transient-network classification remains compatible with storage and auth callers', () => {
  assert.equal(isTransientNetworkError(new Error('Failed to fetch')), true);
  assert.equal(isTransientNetworkError({ code: 'unavailable' }), true);
  assert.equal(isTransientNetworkError(new Error('invalid input')), false);
});
