import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { detectTransformTask, buildTransformUserPrompt } from './transformTask';
import { buildOptimizedPromptPackage } from '../aiPromptOptimizer';

const PROMPT = 'Translate this paragraph to English: سلام، این یک تست سریع است.';

describe('ai/transformTask', () => {
  it('detects translate prompts and isolates the payload', () => {
    const t = detectTransformTask(PROMPT);
    assert.ok(t);
    assert.equal(t.payload, 'سلام، این یک تست سریع است.');
    assert.match(buildTransformUserPrompt(t), /<text>\nسلام، این یک تست سریع است\.\n<\/text>/);
  });

  it('ignores normal questions and greetings', () => {
    assert.equal(detectTransformTask('سلام'), null);
    assert.equal(detectTransformTask('What is CORS?'), null);
  });

  it('never injects the portfolio identity persona for the exact failing prompt', () => {
    for (const leanFastPath of [true, false]) {
      const pkg = buildOptimizedPromptPackage({
        rawPrompt: PROMPT,
        history: [],
        requestedLanguage: 'fa',
        skipOptimizer: leanFastPath,
        leanFastPath,
      });
      assert.equal(pkg.targetLanguage, 'en');
      assert.ok(!/Identity:|portfolio/i.test(pkg.systemInstruction));
      assert.match(pkg.systemInstruction, /English ONLY/);
      const userText = pkg.contents[pkg.contents.length - 1].parts[0].text ?? '';
      assert.match(userText, /<text>/);
      assert.match(userText, /Output ONLY the result/);
    }
  });
});
