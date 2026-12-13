import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  coerceIsoDate,
  normalizeAdminGuestbookEntry,
  normalizeGuestbookContact,
  normalizeGuestbookStatus,
  normalizePublicGuestbookEntry,
  validateGuestbookSubmission,
} from './guestbookTypes';

describe('guestbookTypes normalization and crash guards', () => {
  it('coerces ISO strings, epoch numbers, Date, and Firestore Timestamp objects safely', () => {
    assert.equal(coerceIsoDate('2026-05-01T12:00:00Z'), '2026-05-01T12:00:00.000Z');
    assert.equal(
      coerceIsoDate({ _seconds: 1714564800, _nanoseconds: 0 }),
      new Date(1714564800 * 1000).toISOString()
    );
    assert.equal(
      coerceIsoDate({ seconds: 1714564800, nanoseconds: 0 }),
      new Date(1714564800 * 1000).toISOString()
    );
    assert.equal(coerceIsoDate(undefined, 'fallback'), 'fallback');
    assert.equal(coerceIsoDate(null, 'fallback'), 'fallback');
  });

  it('normalizes legacy or partial public guestbook entries without crashing', () => {
    const partial = normalizePublicGuestbookEntry({
      id: 'gb_legacy_01',
      name: undefined,
      message: 'Great hardware portfolio!',
      contact: 'javascript:alert(1)',
      adminReply: undefined,
      repliedAt: null,
      createdAt: { _seconds: 1700000000, _nanoseconds: 0 },
    });

    assert.ok(partial);
    assert.equal(partial.id, 'gb_legacy_01');
    assert.equal(partial.name, 'Guest');
    assert.equal(partial.contact, '');
    assert.equal(partial.adminReply, '');
    assert.equal(partial.repliedAt, null);
    assert.ok(partial.createdAt.startsWith('2023-'));
  });

  it('drops completely invalid entries cleanly', () => {
    assert.equal(normalizePublicGuestbookEntry(null), null);
    assert.equal(normalizePublicGuestbookEntry({ id: '', message: 'abc' }), null);
    assert.equal(normalizePublicGuestbookEntry({ id: 'gb_1', message: '' }), null);
  });

  it('normalizes admin guestbook entries including unknown statuses', () => {
    const adminEntry = normalizeAdminGuestbookEntry({
      id: 'gb_admin_01',
      name: 'Ali',
      message: 'Awesome PCB layout and documentation.',
      status: 'weird_legacy_status',
      adminReply: null,
      moderationNote: undefined,
      createdAt: 1700000000000,
    });

    assert.ok(adminEntry);
    assert.equal(adminEntry.status, 'pending');
    assert.equal(adminEntry.adminReply, '');
    assert.equal(adminEntry.moderationNote, '');
    assert.equal(normalizeGuestbookStatus('approved'), 'approved');
    assert.equal(normalizeGuestbookStatus('unknown'), 'pending');
  });

  it('validates contact links and public submissions', () => {
    assert.equal(normalizeGuestbookContact('parsa.dev'), 'https://parsa.dev');
    assert.equal(normalizeGuestbookContact('http://localhost'), '');
    assert.equal(validateGuestbookSubmission({ name: 'A', message: 'short' }).ok, false);
    assert.equal(
      validateGuestbookSubmission({
        name: 'Parsa Friend',
        message: 'Very clean CAN bus tester hardware!',
        contact: 'example.com',
      }).ok,
      true
    );
  });
});
