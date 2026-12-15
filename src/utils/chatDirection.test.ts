import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectTextDirection,
  detectMessageDirection,
  shouldAutoScrollContainer,
} from './chatDirection.ts';

test('detectTextDirection respects fallbackDir on empty or neutral strings and follows first strong letter', () => {
  assert.equal(detectTextDirection('', 'ltr'), 'ltr');
  assert.equal(detectTextDirection('   ', 'rtl'), 'rtl');
  assert.equal(detectTextDirection('12345 !?', 'rtl'), 'rtl');
  assert.equal(detectTextDirection('12345 !?', 'ltr'), 'ltr');
  assert.equal(detectTextDirection('(1) Hello world!', 'rtl'), 'ltr');
  assert.equal(detectTextDirection('سلام دنیا', 'ltr'), 'rtl');
  assert.equal(detectTextDirection('/help me', 'rtl'), 'ltr');
});

test('detectMessageDirection prevents English responses with trailing Persian words from reversing punctuation', () => {
  const mostlyEnglish = [
    '### Section 1',
    'This is English line 1 inside a long bilingual response.',
    '### Section 2',
    'This is English line 2 inside a long bilingual response.',
    'نکته پایانی به فارسی.',
  ].join('\n');

  assert.equal(detectMessageDirection(mostlyEnglish, 'rtl'), 'ltr');
});

test('detectMessageDirection handles Persian explanations that open with an English acronym', () => {
  const persianWithLeadingAcronym =
    'میکروکنترلر یا STM32 یک خانواده بسیار محبوب از تراشه‌های آرم است که در سیستم‌های خودرویی استفاده می‌شود.';
  assert.equal(detectMessageDirection(persianWithLeadingAcronym, 'rtl'), 'rtl');

  const acronymFirstPersian =
    'STM32 یک میکروکنترلر قدرتمند است که برای سیستم‌های بلادرنگ و باس CAN کاربرد فراوان دارد.';
  assert.equal(detectMessageDirection(acronymFirstPersian, 'rtl'), 'rtl');
});

test('detectMessageDirection ignores fenced code blocks when detecting natural language direction', () => {
  const persianWithCode = [
    'این تابع برای راه‌اندازی باس CAN استفاده می‌شود:',
    '```cpp',
    'void HAL_CAN_Init_LongFunctionName_ForTesting(int alpha, int beta) { return; }',
    '```',
  ].join('\n');

  assert.equal(detectMessageDirection(persianWithCode, 'rtl'), 'rtl');
});

test('shouldAutoScrollContainer stays true near bottom and pauses when user scrolls up', () => {
  assert.equal(
    shouldAutoScrollContainer({ scrollHeight: 1000, scrollTop: 700, clientHeight: 300 }),
    true
  );
  assert.equal(
    shouldAutoScrollContainer({ scrollHeight: 1000, scrollTop: 640, clientHeight: 300 }),
    true
  );
  assert.equal(
    shouldAutoScrollContainer({ scrollHeight: 1000, scrollTop: 400, clientHeight: 300 }),
    false
  );
});
