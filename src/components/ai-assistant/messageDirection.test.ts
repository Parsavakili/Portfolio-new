import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { detectMessageDirection } from './messageDirection';
import {
  buildLanguageDirective as buildByokDirective,
  resolveResponseLanguage as resolveByokLanguage,
} from '../../features/byok/responseLanguage';

describe('detectMessageDirection', () => {
  it('keeps English prose with Persian inside code blocks or short quotes LTR', () => {
    const msg = [
      'Here is the fix for your greeting constant:',
      '',
      '```ts',
      'const greeting = "سلام دنیا از کد فارسی";',
      '```',
      '',
      'It prints the label `"تست"` correctly.',
    ].join('\n');
    assert.equal(detectMessageDirection(msg), 'ltr');
  });

  it('renders pure Persian prose and mixed Persian+English technical terms as RTL', () => {
    assert.equal(
      detectMessageDirection('این مدار با میکروکنترلر STM32 و رابط SPI پیاده‌سازی می‌شود.'),
      'rtl',
    );
    assert.equal(
      detectMessageDirection('برای استفاده از `fetch()` در React کافی است آدرس را ارسال کنید.'),
      'rtl',
    );
  });

  it('defaults URL-only or empty text to LTR', () => {
    assert.equal(detectMessageDirection(''), 'ltr');
    assert.equal(detectMessageDirection('https://parsavakili.ir/blog'), 'ltr');
  });
});

describe('byok responseLanguage parity', () => {
  it('locks English prompts under fa UI locale and handles mixed Persian+English tech prompts', () => {
    assert.equal(
      resolveByokLanguage({
        userText: 'Explain React hooks concisely.',
        uiLocale: 'fa',
        recentUserMessages: ['سلام خوبی؟'],
      }),
      'en',
    );
    assert.equal(
      resolveByokLanguage({
        userText: 'خطای CORS توی Vercel چیه؟',
        uiLocale: 'en',
      }),
      'fa',
    );
    assert.match(
      buildByokDirective('en'),
      /CRITICAL OUTPUT LANGUAGE RULE: Respond strictly in natural, fluent English ONLY/i,
    );
  });
});
