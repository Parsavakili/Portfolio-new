import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFinalLanguageReminder,
  buildLanguageDirective,
  resolveResponseLanguage,
  stripNonProseTokens,
} from './responseLanguage';
import { buildOptimizedPromptPackage } from '../aiPromptOptimizer';
import { buildStage2DirectivesAndSystem } from './chatStage2Prep';
import { resolveResponseLanguage as resolveByokResponseLanguage } from '../../../src/features/byok/responseLanguage';

describe('responseLanguage strict lock', () => {
  it('locks English prompts to en even when uiLocale is fa and history was Persian', () => {
    const lang = resolveResponseLanguage({
      userText: 'Explain how a buck converter works and give an example.',
      uiLocale: 'fa',
      recentUserMessages: ['سلام خوبی؟', 'میشه درباره ESP32 توضیح بدی؟'],
    });
    assert.equal(lang, 'en');
  });

  it('ignores Persian snippets inside fenced code, inline code, URLs, and HTML tag attributes', () => {
    const cleaned = stripNonProseTokens(
      'Explain this code:\n```ts\nconst msg = "سلام دنیا";\n```\nAlso check `تست` and https://example.com/فارسی and <span data-label="متن">ok</span>.'
    );
    assert.ok(!/[\u0600-\u06FF]/.test(cleaned));

    const lang = resolveResponseLanguage({
      userText:
        'Explain why this function returns undefined:\n```js\n// توضیح فارسی\nreturn "سلام";\n```',
      uiLocale: 'fa',
      recentUserMessages: ['سلام چطوری؟'],
    });
    assert.equal(lang, 'en');
  });

  it('resolves mixed Persian + English technical terms and Persian wrapping large English code blocks to fa', () => {
    assert.equal(
      resolveResponseLanguage({
        userText: 'خطای CORS توی Vercel چیه؟',
        uiLocale: 'en',
      }),
      'fa',
    );
    assert.equal(
      resolveResponseLanguage({
        userText: 'خطای TypeError Cannot read properties of undefined چیه؟',
        uiLocale: 'en',
      }),
      'fa',
    );
    assert.equal(
      resolveResponseLanguage({
        userText: [
          'اینو ترجمه کن:',
          '```ts',
          'export function computeBuckDutyCycle(vin: number, vout: number): number {',
          '  if (vin <= 0) throw new Error("Invalid input voltage");',
          '  return Math.max(0, Math.min(1, vout / vin));',
          '}',
          '```',
          'https://example.com/documentation/power-electronics/buck-converter',
        ].join('\n'),
        uiLocale: 'en',
      }),
      'fa',
    );
  });

  it('honors explicit English or Persian overrides over script and uiLocale', () => {
    assert.equal(
      resolveResponseLanguage({
        userText: 'translate to English: سلام',
        uiLocale: 'fa',
      }),
      'en',
    );
    assert.equal(
      resolveResponseLanguage({
        userText: 'به فارسی توضیح بده: Hello',
        uiLocale: 'en',
      }),
      'fa',
    );
    assert.equal(
      resolveResponseLanguage({
        userText: 'این متن فارسی را به انگلیسی ترجمه کن و به انگلیسی جواب بده',
        uiLocale: 'fa',
      }),
      'en',
    );
    assert.equal(
      resolveResponseLanguage({
        userText: 'Explain quantum tunneling. Please reply in Persian.',
        uiLocale: 'en',
      }),
      'fa',
    );
    assert.equal(
      resolveResponseLanguage({
        userText: 'English only: خلاصه کن',
        uiLocale: 'fa',
      }),
      'en',
    );

    const multiWordCases: Array<{ userText: string; uiLocale: 'en' | 'fa'; expected: 'en' | 'fa' }> = [
      { userText: 'Translate this paragraph to English: سلام', uiLocale: 'fa', expected: 'en' },
      { userText: 'Translate this paragraph to English: سلام، این یک تست سریع است.', uiLocale: 'fa', expected: 'en' },
      { userText: 'در یک خط کوتاه بگو خطای CORS توی Vercel چیه و یک مثال کد هدر 1 خطی بده.', uiLocale: 'en', expected: 'fa' },
      { userText: 'Translate the following text into English: این یک متن آزمایشی است', uiLocale: 'fa', expected: 'en' },
      { userText: 'Explain this code in English: // سلام', uiLocale: 'fa', expected: 'en' },
      { userText: 'Summarize this article in English: متن فارسی', uiLocale: 'fa', expected: 'en' },
      { userText: 'Translate this paragraph to Persian: Hello world', uiLocale: 'en', expected: 'fa' },
      { userText: 'Translate this paragraph to Farsi: Hello world', uiLocale: 'en', expected: 'fa' },
      {
        userText: '```txt\nTranslate this paragraph to English\n```\nاین متن را بررسی کن',
        uiLocale: 'en',
        expected: 'fa',
      },
    ];
    for (const tc of multiWordCases) {
      assert.equal(
        resolveResponseLanguage({ userText: tc.userText, uiLocale: tc.uiLocale, recentUserMessages: [] }),
        tc.expected,
        `backend failed for: ${tc.userText}`,
      );
      assert.equal(
        resolveByokResponseLanguage({ userText: tc.userText, uiLocale: tc.uiLocale, recentUserMessages: [] }),
        tc.expected,
        `BYOK failed for: ${tc.userText}`,
      );
    }
  });

  it('falls back to most recent unambiguous user turn when current prompt has only URLs/code/numbers, then uiLocale', () => {
    assert.equal(
      resolveResponseLanguage({
        userText: 'https://example.com/page 123',
        uiLocale: 'fa',
        recentUserMessages: ['سلام', 'Summarize the link below in detail'],
      }),
      'en',
    );
    assert.equal(
      resolveResponseLanguage({
        userText: '```py\nprint(1)\n```',
        uiLocale: 'en',
        recentUserMessages: ['این صفحه را بررسی کن'],
      }),
      'fa',
    );
    assert.equal(
      resolveResponseLanguage({
        userText: 'ok',
        uiLocale: 'fa',
        recentUserMessages: ['123'],
      }),
      'en',
    );
    assert.equal(
      resolveResponseLanguage({
        userText: '12345',
        uiLocale: 'fa',
        recentUserMessages: [],
      }),
      'fa',
    );
  });

  it('emits the exact English language lock (and zero Persian-forcing rules) in backend system prompt builders under uiLocale fa', () => {
    const enDir = buildLanguageDirective('en');
    assert.match(enDir, /CRITICAL OUTPUT LANGUAGE RULE: Respond strictly in natural, fluent English ONLY/i);
    assert.match(buildFinalLanguageReminder('en'), /Respond strictly in English/i);

    const faDir = buildLanguageDirective('fa');
    assert.match(faDir, /CRITICAL OUTPUT LANGUAGE RULE: Respond in natural, fluent Persian/i);
    assert.match(buildFinalLanguageReminder('fa'), /فارسی/);

    const pkg = buildOptimizedPromptPackage({
      rawPrompt: 'Explain React useEffect cleanup in detail.',
      requestedLanguage: 'fa',
      history: [{ role: 'user', text: 'سلام خوبی؟' }],
      leanFastPath: true,
    });
    assert.equal(pkg.targetLanguage, 'en');
    assert.match(pkg.systemInstruction, /Respond strictly in natural, fluent English ONLY/i);
    assert.ok(!/همیشه به فارسی/i.test(pkg.systemInstruction));
    assert.ok(!/Always reply directly and naturally in Persian/i.test(pkg.systemInstruction));

    const stage2 = buildStage2DirectivesAndSystem({
      rawPrompt: 'Explain React useEffect cleanup in detail.',
      refinedResult: {
        status: 'bypassed_local',
        intent: 'technical',
        complexity: 'low',
        language: 'en',
        domain: 'web',
        assignedPersona: 'Frontend Engineer',
        needsRefinement: false,
        needsWebSearch: false,
        scrapeMode: 'none',
        searchQueries: [],
        imageQueries: [],
        expectedFormat: 'Markdown',
        refinedPrompt: 'Explain React useEffect cleanup in detail.',
        compiledPrompt: 'Explain React useEffect cleanup in detail.',
        stage1Model: 'local',
        latencyMs: 0,
      },
      activeScrapeMode: 'none',
      targetLanguage: pkg.targetLanguage,
      optimizedSystemInstruction: pkg.systemInstruction,
      artifactModeEnabled: false,
      explicitDocumentFormat: null,
      cuoptSkillsInput: [],
      leanFastPath: true,
    });
    assert.match(
      stage2.systemInstructionWithDate,
      /CRITICAL OUTPUT LANGUAGE RULE: Respond strictly in natural, fluent English ONLY/i,
    );
    assert.ok(!/همیشه به فارسی/i.test(stage2.systemInstructionWithDate));
  });
});
