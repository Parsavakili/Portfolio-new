import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyDiscoveredModel } from './classifier';
import type { RawDiscoveredModel } from './types';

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

test('classifies all 5 primary categories accurately with bilingual use-case copy', () => {
  const coding = classifyDiscoveredModel(makeModel({ id: 'qwen/qwen3-coder:free' }));
  const reasoning = classifyDiscoveredModel(
    makeModel({ id: 'deepseek/deepseek-r1:free', supportsReasoning: true })
  );
  const vision = classifyDiscoveredModel(
    makeModel({ id: 'qwen/qwen2.5-vl-72b-instruct:free', supportsVision: true })
  );
  const fast = classifyDiscoveredModel(
    makeModel({ id: 'gemini-3.5-flash-lite', provider: 'gemini' })
  );
  const general = classifyDiscoveredModel(
    makeModel({ id: 'mistral-medium-latest', provider: 'mistral' })
  );

  assert.equal(coding.primaryCategory, 'coding');
  assert.equal(reasoning.primaryCategory, 'reasoning');
  assert.equal(vision.primaryCategory, 'vision');
  assert.equal(fast.primaryCategory, 'fast');
  assert.equal(general.primaryCategory, 'general');

  for (const item of [coding, reasoning, vision, fast, general]) {
    assert.ok(item.useCaseFa.trim().length > 5);
    assert.ok(item.useCaseEn.trim().length > 5);
  }
});

test('preserves multimodal vision as a secondary category tag on coding/reasoning models', () => {
  const multimodalCoder = classifyDiscoveredModel(
    makeModel({
      id: 'qwen/qwen3-coder-vl:free',
      supportsVision: true,
      supportsReasoning: true,
    })
  );

  assert.equal(multimodalCoder.primaryCategory, 'coding');
  assert.ok(multimodalCoder.secondaryCategories.includes('vision'));
  assert.ok(multimodalCoder.secondaryCategories.includes('reasoning'));
  assert.match(multimodalCoder.useCaseEn, /multimodal|screenshot|coding/i);
});

test('respects Admin categoryOverrides while keeping capability secondary tags', () => {
  const overridden = classifyDiscoveredModel(
    makeModel({
      id: 'qwen/qwen3-coder:free',
      supportsVision: true,
    }),
    { categoryOverrides: { 'qwen/qwen3-coder:free': 'reasoning' } }
  );

  assert.equal(overridden.primaryCategory, 'reasoning');
  assert.ok(overridden.secondaryCategories.includes('coding'));
  assert.ok(overridden.secondaryCategories.includes('vision'));
});
