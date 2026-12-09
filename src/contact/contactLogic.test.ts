import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanContactText,
  countUnreadMessages,
  filterContactMessages,
  isValidContactEmail,
  normalizeInquiryType,
  validateContactDraft,
} from './contactLogic';
import type { ContactMessage } from './contactTypes';

function makeMessage(overrides: Partial<ContactMessage> = {}): ContactMessage {
  return {
    id: 'msg-1',
    referenceCode: 'MSG-AB12CD',
    inquiryType: 'project',
    name: 'Ali Rezaei',
    email: 'ali@example.com',
    phoneOrTelegram: '@alirezaei',
    subject: 'Custom STM32 PCB Design',
    message: 'We need a 4-layer motor controller board with CAN bus support.',
    budget: '20M - 40M Toman',
    timeline: '4 weeks',
    language: 'fa',
    source: '2d',
    status: 'unread',
    adminEmailSent: true,
    autoReplyEmailSent: true,
    replies: [],
    createdAt: '2026-12-09T10:00:00.000Z',
    updatedAt: '2026-12-09T10:00:00.000Z',
    ...overrides,
  };
}

test('cleanContactText strips control and invisible bidi characters', () => {
  const dirty = '  Hello\u202E\u0007   World\r\n\r\n\r\nTest  ';
  assert.equal(cleanContactText(dirty, 100), 'Hello World\n\nTest');
});

test('isValidContactEmail validates format and rejects header injection', () => {
  assert.equal(isValidContactEmail('parsa.vakili@example.com'), true);
  assert.equal(isValidContactEmail('not-an-email'), false);
  assert.equal(isValidContactEmail('a@b\r\nBcc:evil@x.com'), false);
});

test('normalizeInquiryType falls back to general for unknown values', () => {
  assert.equal(normalizeInquiryType('project'), 'project');
  assert.equal(normalizeInquiryType('consultation'), 'consultation');
  assert.equal(normalizeInquiryType('invalid-type'), 'general');
});

test('validateContactDraft rejects missing required fields with localized errors', () => {
  const resFa = validateContactDraft(
    { name: 'A', email: 'bad', subject: 'Hi', message: 'short' },
    true
  );
  assert.equal(resFa.ok, false);
  assert.ok(resFa.errors.name);
  assert.ok(resFa.errors.email);
  assert.ok(resFa.errors.subject);
  assert.ok(resFa.errors.message);

  const resEn = validateContactDraft(
    {
      inquiryType: 'project',
      name: 'Sara Mohammadi',
      email: 'SARA@Example.com',
      phoneOrTelegram: '09121234567',
      subject: 'IoT Gateway Prototype',
      message: 'Looking to build an ESP32-S3 LoRaWAN gateway prototype.',
      budget: '$1500',
      timeline: '1 month',
    },
    false
  );
  assert.equal(resEn.ok, true);
  assert.equal(resEn.sanitized.email, 'sara@example.com');
  assert.equal(resEn.sanitized.inquiryType, 'project');
});

test('countUnreadMessages and filterContactMessages work across statuses and search', () => {
  const list: ContactMessage[] = [
    makeMessage({ id: '1', referenceCode: 'MSG-111111', status: 'unread', name: 'Reza' }),
    makeMessage({ id: '2', referenceCode: 'MSG-222222', status: 'replied', name: 'Neda', subject: 'Workshop' }),
    makeMessage({ id: '3', referenceCode: 'MSG-333333', status: 'archived', name: 'Kian', subject: 'Old note' }),
  ];

  assert.equal(countUnreadMessages(list), 1);
  // Default 'all' hides archived items unless searching
  assert.equal(filterContactMessages(list, 'all', '').length, 2);
  assert.equal(filterContactMessages(list, 'archived', '').length, 1);
  assert.equal(filterContactMessages(list, 'all', 'MSG-333333').length, 1);
  assert.equal(filterContactMessages(list, 'replied', 'workshop').length, 1);
  assert.equal(filterContactMessages(list, 'unread', 'neda').length, 0);
});
