import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GUESTBOOK_LIMITS,
  cleanText,
  normalizeGuestbookContact,
  scoreGuestbookSubmission,
  validateGuestbookSubmission,
} from './guestbookTypes';

test('cleanText strips control and invisible characters and trims length', () => {
  const dirty = '  Hello\u0000\u200B world  ';
  assert.equal(cleanText(dirty, 100), 'Hello world');

  // Bidi overrides are a spoofing vector and must not survive.
  assert.equal(cleanText('safe\u202Etxet', 100), 'safetxet');

  // Hard cap, applied after trimming.
  assert.equal(cleanText('x'.repeat(50), 10).length, 10);

  // Non-strings never throw or coerce into "undefined".
  assert.equal(cleanText(undefined, 10), '');
  assert.equal(cleanText(42, 10), '');
  assert.equal(cleanText({ a: 1 }, 10), '');
});

test('normalizeGuestbookContact only accepts real http(s) links', () => {
  assert.equal(normalizeGuestbookContact('https://example.com/x'), 'https://example.com/x');
  assert.equal(normalizeGuestbookContact('example.com'), 'https://example.com');

  // Script-bearing values must be rejected, not passed through.
  assert.equal(normalizeGuestbookContact('javascript:alert(1)'), '');
  assert.equal(normalizeGuestbookContact('data:text/html,<script>'), '');
  assert.equal(normalizeGuestbookContact('vbscript:msgbox'), '');

  // Hostname must look like a domain.
  assert.equal(normalizeGuestbookContact('http://localhost:3000'), '');
  assert.equal(normalizeGuestbookContact('not a link'), '');

  // Empty stays empty rather than producing a fake URL.
  assert.equal(normalizeGuestbookContact('   '), '');
});

test('validateGuestbookSubmission enforces name and message bounds', () => {
  const tooShortName = validateGuestbookSubmission({ name: 'a', message: 'x'.repeat(20) });
  assert.equal(tooShortName.ok, false);

  const tooShortMessage = validateGuestbookSubmission({ name: 'Parsa', message: 'hi' });
  assert.equal(tooShortMessage.ok, false);

  const good = validateGuestbookSubmission({
    name: '  Parsa  ',
    message: '  This portfolio looks great, keep going!  ',
    contact: 'parsa.dev',
  });
  assert.equal(good.ok, true);
  if (good.ok) {
    assert.equal(good.value.name, 'Parsa');
    assert.equal(good.value.message, 'This portfolio looks great, keep going!');
    assert.equal(good.value.contact, 'https://parsa.dev');
  }

  // Oversized input is truncated, never rejected outright.
  const huge = validateGuestbookSubmission({
    name: 'x'.repeat(500),
    message: 'y'.repeat(5000),
  });
  assert.equal(huge.ok, true);
  if (huge.ok) {
    assert.equal(huge.value.name.length, GUESTBOOK_LIMITS.nameMax);
    assert.equal(huge.value.message.length, GUESTBOOK_LIMITS.messageMax);
  }
});

test('validateGuestbookSubmission ignores privileged fields sent by a client', () => {
  const privileged = validateGuestbookSubmission({
    name: 'Parsa',
    message: 'A perfectly reasonable message here.',
    status: 'approved',
    adminReply: 'I am the admin now',
    id: 'gb_aaaaaaaaaaaaaaaaaa',
  });
  assert.equal(privileged.ok, true);
  if (privileged.ok) {
    // Only whitelisted fields survive; nothing about status/reply/id leaks in.
    assert.deepEqual(Object.keys(privileged.value).sort(), ['contact', 'message', 'name']);
  }
});

test('scoreGuestbookSubmission flags link spam and shouting but not normal text', () => {
  const normal = scoreGuestbookSubmission({
    name: 'Parsa',
    message: 'I really liked the PCB section. How did you route the differential pairs?',
    contact: '',
  });
  assert.equal(normal.score, 0);

  const spammy = scoreGuestbookSubmission({
    name: 'winner',
    message:
      'FREE MONEY crypto airdrop https://a.com https://b.com https://c.com https://d.com',
    contact: '',
  });
  assert.ok(spammy.score >= 5, `expected a high spam score, got ${spammy.score}`);
  assert.ok(spammy.reasons.includes('many-links'));

  const shouting = scoreGuestbookSubmission({
    name: 'X',
    message: 'THIS IS EXTREMELY LOUD AND ANNOYING TEXT THAT KEEPS GOING FOR A WHILE',
    contact: '',
  });
  assert.ok(shouting.reasons.includes('all-caps'));
});

test('guestbook limits are sane and bounded', () => {
  assert.ok(GUESTBOOK_LIMITS.messageMax <= 5000);
  assert.ok(GUESTBOOK_LIMITS.nameMax <= 200);
  assert.ok(GUESTBOOK_LIMITS.submitLimit > 0);
  assert.ok(GUESTBOOK_LIMITS.submitWindowMs >= 60_000);
});
