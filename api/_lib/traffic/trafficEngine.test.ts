import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { afterEach, beforeEach, describe, it } from 'node:test';
import type { Request, Response } from 'express';
import {
  getActiveTrafficPolicy,
  resetActiveTrafficPolicyForTests,
  setActiveTrafficPolicy,
} from './trafficPolicy';
import {
  aiPriorityQueue,
  PRIORITY_QUEUE_AGING_BOOST_MS,
  PriorityBoundedQueue,
  TrafficQueueError,
} from './priorityQueue';
import {
  evaluateTrafficAdmission,
  getTrackedClientCount,
  resetTrafficRateLimiterForTests,
  resolveTrafficClientIdentity,
  TRAFFIC_RATE_LIMITER_MAX_KEYS,
} from './rateLimiter';
import {
  canAttemptProviderSlot,
  getProviderBreakerSnapshots,
  PROVIDER_BREAKER_COOLDOWN_MS,
  recordProviderSlotFailure,
  recordProviderSlotSuccess,
  resetProviderBreakersForTests,
} from './providerBreaker';
import {
  clearPublicCache,
  getPublicCacheStats,
  invalidatePublicCacheByTag,
  PUBLIC_CACHE_MAX_ENTRIES,
  publicCacheGet,
  publicCacheSet,
  resetPublicCacheForTests,
} from './publicCache';
import {
  handleAdminTrafficAction,
  handleAdminTrafficOverview,
  handleAdminTrafficPolicyUpdate,
} from './trafficAdminHandler';
import { evaluateAdaptiveLoadShedding } from '../resourceGuard';

const TEST_SESSION_SECRET = 'test-traffic-session-secret-0123456789';

function createSignedAdminToken(secret = TEST_SESSION_SECRET, expired = false): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    sub: 'admin-owner',
    role: 'admin',
    iat: nowSec - 60,
    exp: expired ? nowSec - 10 : nowSec + 3600,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function createMockReq(opts?: {
  ip?: string;
  headers?: Record<string, string>;
  body?: Record<string, unknown>;
  query?: Record<string, string>;
  method?: string;
  path?: string;
}): Request {
  return {
    ip: opts?.ip ?? '203.0.113.10',
    headers: opts?.headers ?? {},
    body: opts?.body ?? {},
    query: opts?.query ?? {},
    method: opts?.method ?? 'GET',
    path: opts?.path ?? '/api/admin/traffic/overview',
    socket: { remoteAddress: opts?.ip ?? '203.0.113.10' },
  } as unknown as Request;
}

function createMockRes(): {
  res: Response;
  statusCode: number;
  headers: Record<string, string>;
  body: Record<string, unknown> | null;
} {
  const state: {
    statusCode: number;
    headers: Record<string, string>;
    body: Record<string, unknown> | null;
  } = {
    statusCode: 200,
    headers: {},
    body: null,
  };
  const res = {
    headersSent: false,
    setHeader(name: string, val: string) {
      state.headers[name.toLowerCase()] = String(val);
      return res;
    },
    status(code: number) {
      state.statusCode = code;
      return res;
    },
    json(payload: Record<string, unknown>) {
      state.body = payload;
      (res as unknown as { headersSent: boolean }).headersSent = true;
      return res;
    },
  } as unknown as Response;

  return {
    res,
    get statusCode() {
      return state.statusCode;
    },
    get headers() {
      return state.headers;
    },
    get body() {
      return state.body;
    },
  };
}

describe('Traffic, Concurrency & Capacity Management Engine', () => {
  const prevSecret = process.env.SESSION_SECRET;
  const prevRenderUrl = process.env.RENDER_AI_BACKEND_URL;
  const prevRenderOnly = process.env.RENDER_AI_ONLY;

  beforeEach(() => {
    process.env.SESSION_SECRET = TEST_SESSION_SECRET;
    delete process.env.RENDER_AI_BACKEND_URL;
    process.env.RENDER_AI_ONLY = 'true';
    resetActiveTrafficPolicyForTests();
    resetTrafficRateLimiterForTests();
    resetProviderBreakersForTests();
    resetPublicCacheForTests();
    aiPriorityQueue.resetForTests();
  });

  afterEach(() => {
    if (prevSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = prevSecret;
    if (prevRenderUrl === undefined) delete process.env.RENDER_AI_BACKEND_URL;
    else process.env.RENDER_AI_BACKEND_URL = prevRenderUrl;
    if (prevRenderOnly === undefined) delete process.env.RENDER_AI_ONLY;
    else process.env.RENDER_AI_ONLY = prevRenderOnly;
    resetActiveTrafficPolicyForTests();
    resetTrafficRateLimiterForTests();
    resetProviderBreakersForTests();
    resetPublicCacheForTests();
    aiPriorityQueue.resetForTests();
  });

  describe('1. Priority Bounded Queue', () => {
    it('dispatches waiting jobs strictly by tier priority P0 > P1 > P2', async () => {
      const queue = new PriorityBoundedQueue('ai', () => ({
        maxConcurrent: 1,
        maxQueue: 10,
        queueTimeoutSec: 30,
      }));

      const first = await queue.enqueue({
        jobId: 'active-1',
        tier: 'P2',
        maskedClient: 'guest-0',
        modelOrMode: 'auto',
      });

      const order: string[] = [];
      const p2Wait = queue
        .enqueue({
          jobId: 'wait-p2',
          tier: 'P2',
          maskedClient: 'guest-2',
          modelOrMode: 'auto',
        })
        .then((permit) => {
          order.push('P2');
          permit.release();
        });

      const p1Wait = queue
        .enqueue({
          jobId: 'wait-p1',
          tier: 'P1',
          maskedClient: 'user-1',
          modelOrMode: 'auto',
        })
        .then((permit) => {
          order.push('P1');
          permit.release();
        });

      const p0Wait = queue
        .enqueue({
          jobId: 'wait-p0',
          tier: 'P0',
          maskedClient: 'admin',
          modelOrMode: 'auto',
        })
        .then((permit) => {
          order.push('P0');
          permit.release();
        });

      first.release();
      await Promise.all([p2Wait, p1Wait, p0Wait]);
      assert.deepEqual(order, ['P0', 'P1', 'P2']);
    });

    it('applies anti-starvation aging boost to P2 after 15s wait', async () => {
      const origNow = Date.now;
      let fakeNow = 5_000_000;
      Date.now = () => fakeNow;

      try {
        const queue = new PriorityBoundedQueue('ai', () => ({
          maxConcurrent: 1,
          maxQueue: 10,
          queueTimeoutSec: 60,
        }));

        const first = await queue.enqueue({
          jobId: 'active-1',
          tier: 'P1',
          maskedClient: 'user-a',
          modelOrMode: 'auto',
        });

        const order: string[] = [];
        const oldP2 = queue
          .enqueue({
            jobId: 'old-p2',
            tier: 'P2',
            maskedClient: 'guest-old',
            modelOrMode: 'auto',
          })
          .then((permit) => {
            order.push('old-P2');
            permit.release();
          });

        fakeNow += PRIORITY_QUEUE_AGING_BOOST_MS + 1_000;

        const freshP1 = queue
          .enqueue({
            jobId: 'fresh-p1',
            tier: 'P1',
            maskedClient: 'user-new',
            modelOrMode: 'auto',
          })
          .then((permit) => {
            order.push('fresh-P1');
            permit.release();
          });

        first.release();
        await Promise.all([oldP2, freshP1]);
        assert.deepEqual(order, ['old-P2', 'fresh-P1']);
      } finally {
        Date.now = origNow;
      }
    });

    it('removes disconnected/aborted queued clients without leaking slots', async () => {
      const queue = new PriorityBoundedQueue('ai', () => ({
        maxConcurrent: 1,
        maxQueue: 5,
        queueTimeoutSec: 30,
      }));

      const first = await queue.enqueue({
        jobId: 'slot-1',
        tier: 'P1',
        maskedClient: 'user-1',
        modelOrMode: 'auto',
      });

      const controller = new AbortController();
      const waitingPromise = queue.enqueue({
        jobId: 'aborted-waiter',
        tier: 'P2',
        maskedClient: 'guest-abort',
        modelOrMode: 'auto',
        preAcquireAbortSignal: controller.signal,
      });

      assert.equal(queue.queuedCount(), 1);
      controller.abort();

      await assert.rejects(waitingPromise, (err: unknown) => err instanceof TrafficQueueError);
      assert.equal(queue.queuedCount(), 0);
      assert.equal(queue.activeCount(), 1);

      first.release();
      assert.equal(queue.activeCount(), 0);

      const next = await queue.enqueue({
        jobId: 'slot-2',
        tier: 'P2',
        maskedClient: 'guest-next',
        modelOrMode: 'auto',
      });
      assert.equal(queue.activeCount(), 1);
      next.release();
      assert.equal(queue.activeCount(), 0);
    });

    it('rejects queue overflow and queue timeout with 503 SERVER_BUSY / QUEUE_TIMEOUT', async () => {
      const queue = new PriorityBoundedQueue('ai', () => ({
        maxConcurrent: 1,
        maxQueue: 1,
        queueTimeoutSec: 1,
      }));

      const active = await queue.enqueue({
        jobId: 'active-full',
        tier: 'P1',
        maskedClient: 'user-1',
        modelOrMode: 'auto',
      });

      const keepAlive = setTimeout(() => {}, 2500);
      try {
        const waiter1 = queue.enqueue({
          jobId: 'waiter-1',
          tier: 'P2',
          maskedClient: 'guest-1',
          modelOrMode: 'auto',
        });

        await assert.rejects(
          queue.enqueue({
            jobId: 'waiter-overflow',
            tier: 'P2',
            maskedClient: 'guest-2',
            modelOrMode: 'auto',
          }),
          (err: unknown) =>
            err instanceof TrafficQueueError &&
            err.status === 503 &&
            err.code === 'SERVER_BUSY' &&
            err.retryAfterSec >= 1
        );

        await assert.rejects(
          waiter1,
          (err: unknown) =>
            err instanceof TrafficQueueError &&
            err.status === 503 &&
            (err.code === 'SERVER_BUSY' || err.code === 'QUEUE_TIMEOUT') &&
            err.retryAfterSec >= 1
        );
      } finally {
        clearTimeout(keepAlive);
        active.release();
      }
      assert.equal(queue.activeCount(), 0);
    });
  });

  describe('2. Adaptive RAM & Event-Loop Lag Shedding', () => {
    it('sheds P2 heavy/Spider workloads over RAM or lag threshold and exempts P0 Admin', () => {
      setActiveTrafficPolicy({ ramShedPercent: 80, eventLoopLagShedMs: 250 });

      const guestHeavy = evaluateAdaptiveLoadShedding({
        tier: 'P2',
        isHeavyOrCrawl: true,
        rssMb: 430,
        eventLoopLagMs: 10,
      });
      assert.equal(guestHeavy.shed, true);
      assert.equal(guestHeavy.reason, 'ram');
      assert.ok(guestHeavy.retryAfterSec > 0);

      const guestLag = evaluateAdaptiveLoadShedding({
        tier: 'P2',
        isHeavyOrCrawl: true,
        rssMb: 200,
        eventLoopLagMs: 320,
      });
      assert.equal(guestLag.shed, true);
      assert.equal(guestLag.reason, 'event_loop_lag');

      const adminDecision = evaluateAdaptiveLoadShedding({
        tier: 'P0',
        isHeavyOrCrawl: true,
        rssMb: 495,
        eventLoopLagMs: 800,
      });
      assert.equal(adminDecision.shed, false);
    });
  });

  describe('3. Multi-Tier Rate Limiter, VIP, Temporary Ban & Memory Cap', () => {
    it('enforces concurrent cap, RPM, daily heavy limit, temp ban, VIP promotion, and P0 bypass', () => {
      setActiveTrafficPolicy({
        guestMaxConcurrentStreams: 1,
        guestLightRpm: 2,
        guestHeavyRpm: 2,
        guestDailyHeavyLimit: 2,
        userLightRpm: 5,
      });

      const base = Date.now();
      const guestReq = createMockReq({ ip: '198.51.100.12' });
      const guestId = resolveTrafficClientIdentity(guestReq);
      assert.equal(guestId.tier, 'P2');

      const d1 = evaluateTrafficAdmission(guestId, 'light', base);
      assert.equal(d1.allowed, true);
      const dConcurrent = evaluateTrafficAdmission(guestId, 'light', base + 100);
      assert.equal(dConcurrent.allowed, false);
      if (!dConcurrent.allowed) assert.equal(dConcurrent.status, 429);
      if (d1.allowed) d1.releaseStream();

      const d2 = evaluateTrafficAdmission(guestId, 'light', base + 200);
      assert.equal(d2.allowed, true);
      if (d2.allowed) d2.releaseStream();
      const d3 = evaluateTrafficAdmission(guestId, 'light', base + 300);
      assert.equal(d3.allowed, false);
      if (!d3.allowed) assert.equal(d3.status, 429);

      const heavyGuest = resolveTrafficClientIdentity(createMockReq({ ip: '198.51.100.25' }));
      const h1 = evaluateTrafficAdmission(heavyGuest, 'heavy', base + 10_000);
      assert.equal(h1.allowed, true);
      if (h1.allowed) h1.releaseStream();
      const h2 = evaluateTrafficAdmission(heavyGuest, 'heavy', base + 80_000);
      assert.equal(h2.allowed, true);
      if (h2.allowed) h2.releaseStream();
      const h3 = evaluateTrafficAdmission(heavyGuest, 'heavy', base + 190_000);
      assert.equal(h3.allowed, false);
      if (!h3.allowed) assert.equal(h3.status, 429);

      setActiveTrafficPolicy({
        blockedIdentifiers: [
          {
            id: guestId.clientKey,
            createdAt: base,
            expiresAt: base + 15 * 60_000,
            reason: 'Abuse test',
          },
        ],
      });
      const bannedRes = evaluateTrafficAdmission(guestId, 'light', base + 5_000);
      assert.equal(bannedRes.allowed, false);
      if (!bannedRes.allowed) {
        assert.equal(bannedRes.status, 403);
        assert.equal(bannedRes.code, 'CLIENT_BLOCKED');
      }

      setActiveTrafficPolicy({
        blockedIdentifiers: [],
        vipIdentifiers: ['198.51.100.77'],
      });
      const vipId = resolveTrafficClientIdentity(createMockReq({ ip: '198.51.100.77' }));
      assert.equal(vipId.isVip, true);
      assert.equal(vipId.tier, 'P1');

      setActiveTrafficPolicy({ mode: 'ai-maintenance' });
      const maintGuest = evaluateTrafficAdmission(vipId, 'light', base + 15_000);
      assert.equal(maintGuest.allowed, false);
      if (!maintGuest.allowed) {
        assert.equal(maintGuest.status, 503);
        assert.equal(maintGuest.code, 'AI_MAINTENANCE');
      }

      const adminReq = createMockReq({
        ip: '10.0.0.1',
        headers: { authorization: `Bearer ${createSignedAdminToken()}` },
      });
      const adminId = resolveTrafficClientIdentity(adminReq);
      assert.equal(adminId.tier, 'P0');
      const maintAdmin = evaluateTrafficAdmission(adminId, 'heavy', base + 15_000);
      assert.equal(maintAdmin.allowed, true);
      if (maintAdmin.allowed) maintAdmin.releaseStream();
    });

    it('strictly bounds tracked client keys to TRAFFIC_RATE_LIMITER_MAX_KEYS (2000)', () => {
      const baseNow = 100_000;
      for (let i = 0; i < TRAFFIC_RATE_LIMITER_MAX_KEYS + 50; i++) {
        const oct3 = Math.floor(i / 250);
        const oct4 = i % 250;
        const id = resolveTrafficClientIdentity(createMockReq({ ip: `10.99.${oct3}.${oct4}` }));
        const adm = evaluateTrafficAdmission(id, 'light', baseNow + i);
        if (adm.allowed) adm.releaseStream();
      }
      assert.ok(getTrackedClientCount() <= TRAFFIC_RATE_LIMITER_MAX_KEYS);
    });
  });

  describe('4. Provider Circuit Breaker', () => {
    it('trips open after 3 failures within 60s, probes half-open after 30s, closes on success or reopens on failure', () => {
      const nowMs = 1_000_000;
      assert.equal(canAttemptProviderSlot('nvidia:primary', nowMs), true);

      recordProviderSlotFailure('nvidia:primary', 'HTTP 429 rate limit', nowMs);
      recordProviderSlotFailure('nvidia:primary', 'HTTP 503 overloaded', nowMs + 5_000);
      assert.equal(canAttemptProviderSlot('nvidia:primary', nowMs + 6_000), true);

      const thirdState = recordProviderSlotFailure(
        'nvidia:primary',
        'timeout 504',
        nowMs + 10_000
      );
      assert.equal(thirdState, 'open');
      assert.equal(canAttemptProviderSlot('nvidia:primary', nowMs + 15_000), false);

      const probeTime = nowMs + 10_000 + PROVIDER_BREAKER_COOLDOWN_MS + 100;
      assert.equal(canAttemptProviderSlot('nvidia:primary', probeTime), true);
      const halfOpenSnap = getProviderBreakerSnapshots(probeTime).find(
        (b) => b.slotId === 'nvidia:primary'
      );
      assert.equal(halfOpenSnap?.state, 'half-open');

      const reopened = recordProviderSlotFailure('nvidia:primary', 'HTTP 503', probeTime + 50);
      assert.equal(reopened, 'open');
      assert.equal(canAttemptProviderSlot('nvidia:primary', probeTime + 1_000), false);

      const recoveryTime = probeTime + 50 + PROVIDER_BREAKER_COOLDOWN_MS + 100;
      assert.equal(canAttemptProviderSlot('nvidia:primary', recoveryTime), true);
      recordProviderSlotSuccess('nvidia:primary', recoveryTime + 50);
      const closedSnap = getProviderBreakerSnapshots(recoveryTime + 100).find(
        (b) => b.slotId === 'nvidia:primary'
      );
      assert.equal(closedSnap?.state, 'closed');
      assert.equal(closedSnap?.consecutiveFailures, 0);
    });
  });

  describe('5. Public SWR Read Cache', () => {
    it('tracks hits/misses, enforces 50-entry cap, and invalidates immediately by tag', () => {
      const now = 500_000;
      assert.equal(publicCacheGet('/api/settings', now).hit, false);

      publicCacheSet('/api/settings', 'settings', { title: 'Parsa' }, { nowMs: now });
      const hitRes = publicCacheGet<{ title: string }>('/api/settings', now + 1000);
      assert.equal(hitRes.hit, true);
      if (hitRes.hit) assert.equal(hitRes.value.title, 'Parsa');

      for (let i = 0; i < PUBLIC_CACHE_MAX_ENTRIES + 12; i++) {
        publicCacheSet(`/api/blog?p=${i}`, 'blog', { i }, { nowMs: now + 2000 + i });
      }
      const statsBefore = getPublicCacheStats(now + 3000);
      assert.ok(statsBefore.entries <= PUBLIC_CACHE_MAX_ENTRIES);
      assert.ok(statsBefore.evictions > 0);

      const invalidated = invalidatePublicCacheByTag('blog');
      assert.ok(invalidated > 0);
      assert.equal(publicCacheGet('/api/blog?p=60', now + 3100).hit, false);

      clearPublicCache();
      assert.equal(getPublicCacheStats(now + 3200).entries, 0);
    });
  });

  describe('6. Admin Traffic Control Endpoints', () => {
    it('rejects unauthenticated, invalid, and expired tokens with 401', async () => {
      const unauthRes = createMockRes();
      await handleAdminTrafficOverview(createMockReq(), unauthRes.res);
      assert.equal(unauthRes.statusCode, 401);

      const expiredRes = createMockRes();
      await handleAdminTrafficPolicyUpdate(
        createMockReq({
          method: 'PUT',
          headers: { authorization: `Bearer ${createSignedAdminToken(TEST_SESSION_SECRET, true)}` },
          body: { maxAiStreams: 5 },
        }),
        expiredRes.res
      );
      assert.equal(expiredRes.statusCode, 401);

      const badSigRes = createMockRes();
      await handleAdminTrafficAction(
        createMockReq({
          method: 'POST',
          headers: { authorization: `Bearer ${createSignedAdminToken('wrong-secret')}` },
          body: { action: 'clear_public_cache' },
        }),
        badSigRes.res
      );
      assert.equal(badSigRes.statusCode, 401);
    });

    it('serves GET /overview, validates & updates PUT /policy, and executes all POST /actions', async () => {
      const adminHeaders = { authorization: `Bearer ${createSignedAdminToken()}` };

      const ovRes = createMockRes();
      await handleAdminTrafficOverview(createMockReq({ headers: adminHeaders }), ovRes.res);
      assert.equal(ovRes.statusCode, 200);
      assert.equal(ovRes.body?.ok, true);
      assert.ok(ovRes.body?.policy);

      const invalidPolicyRes = createMockRes();
      await handleAdminTrafficPolicyUpdate(
        createMockReq({
          method: 'PUT',
          headers: adminHeaders,
          body: { maxAiStreams: 999 },
        }),
        invalidPolicyRes.res
      );
      assert.equal(invalidPolicyRes.statusCode, 400);

      const validPolicyRes = createMockRes();
      await handleAdminTrafficPolicyUpdate(
        createMockReq({
          method: 'PUT',
          headers: adminHeaders,
          body: { mode: 'high-traffic', maxAiStreams: 3, publicCacheTtlSec: 60 },
        }),
        validPolicyRes.res
      );
      assert.equal(validPolicyRes.statusCode, 200);
      assert.equal(getActiveTrafficPolicy().mode, 'high-traffic');
      assert.equal(getActiveTrafficPolicy().maxAiStreams, 3);

      const blockRes = createMockRes();
      await handleAdminTrafficAction(
        createMockReq({
          method: 'POST',
          headers: adminHeaders,
          body: { action: 'block_client', clientKey: 'ip:abc123', durationMin: 15, reason: 'spam' },
        }),
        blockRes.res
      );
      assert.equal(blockRes.statusCode, 200);
      assert.equal(
        getActiveTrafficPolicy().blockedIdentifiers.some((b) => b.id === 'ip:abc123'),
        true
      );

      const unblockRes = createMockRes();
      await handleAdminTrafficAction(
        createMockReq({
          method: 'POST',
          headers: adminHeaders,
          body: { action: 'unblock_client', clientKey: 'ip:abc123' },
        }),
        unblockRes.res
      );
      assert.equal(unblockRes.statusCode, 200);
      assert.equal(getActiveTrafficPolicy().blockedIdentifiers.length, 0);

      const vipRes = createMockRes();
      await handleAdminTrafficAction(
        createMockReq({
          method: 'POST',
          headers: adminHeaders,
          body: { action: 'toggle_vip', clientKey: 'user:vip-1' },
        }),
        vipRes.res
      );
      assert.equal(vipRes.statusCode, 200);
      assert.ok(getActiveTrafficPolicy().vipIdentifiers.includes('user:vip-1'));

      publicCacheSet('/api/settings', 'settings', { ok: true });
      const clearCacheRes = createMockRes();
      await handleAdminTrafficAction(
        createMockReq({
          method: 'POST',
          headers: adminHeaders,
          body: { action: 'clear_public_cache' },
        }),
        clearCacheRes.res
      );
      assert.equal(clearCacheRes.statusCode, 200);
      assert.equal(getPublicCacheStats().entries, 0);

      const resetLimitsRes = createMockRes();
      await handleAdminTrafficAction(
        createMockReq({
          method: 'POST',
          headers: adminHeaders,
          body: { action: 'reset_limits' },
        }),
        resetLimitsRes.res
      );
      assert.equal(resetLimitsRes.statusCode, 200);

      setActiveTrafficPolicy({ maxAiStreams: 1, maxAiQueue: 5 });
      const activePermit = await aiPriorityQueue.enqueue({
        jobId: 'job-active-1',
        tier: 'P1',
        maskedClient: 'user-a',
        modelOrMode: 'auto',
      });
      const queuedPromise = aiPriorityQueue
        .enqueue({
          jobId: 'job-queued-1',
          tier: 'P2',
          maskedClient: 'guest-a',
          modelOrMode: 'auto',
        })
        .catch((err) => err);

      const drainRes = createMockRes();
      await handleAdminTrafficAction(
        createMockReq({
          method: 'POST',
          headers: adminHeaders,
          body: { action: 'drain_queue' },
        }),
        drainRes.res
      );
      assert.equal(drainRes.statusCode, 200);
      const drainedErr = await queuedPromise;
      assert.ok(drainedErr instanceof TrafficQueueError);

      const cancelRes = createMockRes();
      await handleAdminTrafficAction(
        createMockReq({
          method: 'POST',
          headers: adminHeaders,
          body: { action: 'cancel_job', jobId: 'job-active-1' },
        }),
        cancelRes.res
      );
      assert.equal(cancelRes.statusCode, 200);
      activePermit.release();
    });
  });
});
