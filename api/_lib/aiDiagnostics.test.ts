import assert from 'node:assert/strict';
import test from 'node:test';
import {
  appendAiRequestLog,
  getAiRequestLog,
  listAiDiagnosticModels,
  resetAiRequestLogForTests,
  runOrchestrationDiagnosticsSmoke,
  sanitizeAiDiagnosticError,
} from './aiDiagnostics';

const request = (index: number) => ({
  timestamp: new Date(1_700_000_000_000 + index).toISOString(),
  modeOrModelId: `model-${index}`,
  provider: 'nvidia',
  apiKeySlot: 'nvidia:primary',
  stage: 'generate',
  heartbeatCount: index,
  chunkCount: index + 1,
  thinkingTokens: 2,
  contentTokens: 5,
  tokensSavedDeterministic: 1,
  elapsedMs: 10,
  status: 'success' as const,
  error: null,
});

test('AI diagnostics enumerate all 16 direct slots, preserving both GLM 5.3 Flash providers', () => {
  const models = listAiDiagnosticModels();
  assert.equal(models.length, 16);
  assert.ok(models.some((model) => model.provider === 'orcarouter' && model.internalModelId === 'z-ai/glm-5.3-flash-free'));
  assert.ok(models.some((model) => model.provider === 'nvidia' && model.internalModelId === 'z-ai/glm-5.3-flash'));
});

test('AI request diagnostics retain only the newest 50 entries in reverse chronological order', () => {
  resetAiRequestLogForTests();
  for (let index = 0; index < 55; index += 1) appendAiRequestLog(request(index));
  const rows = getAiRequestLog(50);
  assert.equal(rows.length, 50);
  assert.equal(rows[0].modeOrModelId, 'model-54');
  assert.equal(rows.at(-1)?.modeOrModelId, 'model-5');
  assert.equal(getAiRequestLog(1)[0].modeOrModelId, 'model-54');
  resetAiRequestLogForTests();
});

test('AI diagnostics aggressively mask bearer, named-key and configured secret values', () => {
  const previous = process.env.ORCAROUTER_API_KEY;
  process.env.ORCAROUTER_API_KEY = 'orca-super-secret-123';
  try {
    const safe = sanitizeAiDiagnosticError('Authorization: Bearer abc123; api_key=private-token orca-super-secret-123');
    assert.ok(safe);
    assert.doesNotMatch(safe, /abc123|private-token|orca-super-secret-123/);
    assert.match(safe, /redacted/i);
  } finally {
    if (previous === undefined) delete process.env.ORCAROUTER_API_KEY;
    else process.env.ORCAROUTER_API_KEY = previous;
  }
});

test('four-mode orchestration smoke test exercises JSON repair, specialists, checkpoint round-trip and fallback wiring', () => {
  const result = runOrchestrationDiagnosticsSmoke();
  assert.equal(result.modes.length, 4);
  assert.equal(result.ok, true, JSON.stringify(result.modes));
  assert.ok(result.modes.every((mode) => mode.status === 'healthy'));
});
