import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  TierPolicyEngine,
  MemoryTierStorageAdapter,
  hasStaffPermission,
} from './index';

describe('Phase 1 Tier, RBAC & Quota Enforcement Engine', () => {
  it('enforces Guest limits (free models only, single-page scrape, no file uploads, session cap)', () => {
    const engine = new TierPolicyEngine(new MemoryTierStorageAdapter());
    const guest = { subjectId: 'guest:1.2.3.4', tier: 'guest' as const };

    assert.equal(engine.checkModelAccess(guest, 'orcarouter/free').allowed, true);
    const proBlocked = engine.checkModelAccess(
      guest,
      'nvidia/nemotron-3-ultra-550b-a55b'
    );
    assert.equal(proBlocked.allowed, false);
    if (!proBlocked.allowed) {
      assert.equal(proBlocked.actionCta, 'signin');
      assert.equal(proBlocked.code, 'MODEL_NOT_ALLOWED');
    }

    const deepCrawl = engine.checkCrawlAllowance(guest, {
      depth: 1,
      maxPages: 5,
    });
    assert.equal(deepCrawl.allowed, false);
    if (!deepCrawl.allowed) {
      assert.equal(deepCrawl.actionCta, 'signin');
    }

    const singlePage = engine.checkCrawlAllowance(guest, {
      depth: 0,
      maxPages: 1,
    });
    assert.equal(singlePage.allowed, true);

    const upload = engine.checkFileUploadAllowance(guest, [
      { mimeType: 'application/pdf', sizeBytes: 1024 },
    ]);
    assert.equal(upload.allowed, false);

    // Exhaust guest session cap (10 messages)
    for (let i = 0; i < 10; i += 1) {
      engine.recordUsage(guest.subjectId, { messages: 1, inputTokens: 100 });
    }
    const overCap = engine.checkMessageQuota(guest, 100);
    assert.equal(overCap.allowed, false);
    if (!overCap.allowed) {
      assert.equal(overCap.actionCta, 'signin');
    }
  });

  it('enforces Regular vs VIP crawler depth, orchestration modes, and upgrade CTAs', () => {
    const engine = new TierPolicyEngine(new MemoryTierStorageAdapter());
    const regular = { subjectId: 'user:42', tier: 'regular' as const };
    const vip = { subjectId: 'user:99', tier: 'vip' as const };

    // Regular can crawl depth 1 / 10 pages, but not depth 4 / 100 pages or Symphony Mode
    assert.equal(
      engine.checkCrawlAllowance(regular, { depth: 1, maxPages: 10 }).allowed,
      true
    );
    const regularDeep = engine.checkCrawlAllowance(regular, {
      depth: 4,
      maxPages: 50,
    });
    assert.equal(regularDeep.allowed, false);
    if (!regularDeep.allowed) {
      assert.equal(regularDeep.actionCta, 'upgrade');
    }

    const regularSymphony = engine.checkModelAccess(
      regular,
      'symphony-orchestrator'
    );
    assert.equal(regularSymphony.allowed, false);
    if (!regularSymphony.allowed) {
      assert.equal(regularSymphony.actionCta, 'upgrade');
    }

    // VIP gets deep spider crawls (depth 4, 100 pages, JS rendering) + Symphony/Agent/Academic
    assert.equal(
      engine.checkCrawlAllowance(vip, {
        depth: 4,
        maxPages: 100,
        jsRendering: true,
      }).allowed,
      true
    );
    assert.equal(
      engine.checkModelAccess(vip, 'symphony-orchestrator').allowed,
      true
    );
    assert.equal(
      engine.checkModelAccess(vip, 'autonomous-agent').allowed,
      true
    );
    assert.equal(
      engine.checkModelAccess(vip, 'academic-writer').allowed,
      true
    );
  });

  it('enforces Staff RBAC permissions for live policy updates', () => {
    const engine = new TierPolicyEngine(new MemoryTierStorageAdapter());
    assert.equal(hasStaffPermission('super_admin', 'managePolicies'), true);
    assert.equal(hasStaffPermission('moderator', 'moderateContent'), true);
    assert.equal(hasStaffPermission('moderator', 'managePolicies'), false);
    assert.equal(hasStaffPermission('editor', 'editContent'), true);

    assert.throws(() => {
      engine.updateTierPolicy(
        'guest',
        { maxContextTurns: 2 },
        'moderator'
      );
    });

    const updated = engine.updateTierPolicy(
      'guest',
      { maxContextTurns: 8 },
      'super_admin'
    );
    assert.equal(updated.maxContextTurns, 8);
  });
});
