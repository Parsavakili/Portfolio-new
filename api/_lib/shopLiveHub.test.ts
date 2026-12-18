import assert from 'node:assert/strict';
import test from 'node:test';
import type { Response } from 'express';
import {
  createShopLiveHub,
  signShopLiveTicket,
  verifyShopLiveTicket,
} from './shopLiveHub';

function createMockResponse() {
  const chunks: string[] = [];
  const res = {
    writableEnded: false,
    destroyed: false,
    write(chunk: string) {
      chunks.push(chunk);
      return true;
    },
    end() {
      res.writableEnded = true;
    },
  };
  return { res: res as unknown as Response, chunks };
}

test('signShopLiveTicket and verifyShopLiveTicket enforce HMAC integrity, scope, and expiration', () => {
  const secret = 'test-secret-key-123456';
  const adminTicket = signShopLiveTicket({ scope: 'admin', sub: 'parsa' }, secret, 60_000);
  const verifiedAdmin = verifyShopLiveTicket(adminTicket, secret);
  assert.equal(verifiedAdmin?.scope, 'admin');
  assert.equal(verifiedAdmin?.sub, 'parsa');

  // Wrong secret or tampered payload must be rejected
  assert.equal(verifyShopLiveTicket(adminTicket, 'wrong-secret'), null);
  assert.equal(verifyShopLiveTicket(`${adminTicket}tamper`, secret), null);

  // Expired ticket must be rejected
  assert.equal(
    verifyShopLiveTicket(adminTicket, secret, Date.now() + 120_000),
    null
  );

  // Order ticket uppercases orderCode
  const orderTicket = signShopLiveTicket(
    { scope: 'order', orderCode: 'pv-abc123' },
    secret,
    60_000
  );
  const verifiedOrder = verifyShopLiveTicket(orderTicket, secret);
  assert.equal(verifiedOrder?.scope, 'order');
  assert.equal(verifiedOrder?.orderCode, 'PV-ABC123');
});

test('createShopLiveHub isolates admin PII, hides private products from public clients, and scopes order updates', () => {
  const hub = createShopLiveHub(0);
  const publicClient = createMockResponse();
  const orderAClient = createMockResponse();
  const orderBClient = createMockResponse();
  const adminClient = createMockResponse();

  const unsubPublic = hub.subscribe(publicClient.res, { isAdmin: false });
  const unsubOrderA = hub.subscribe(orderAClient.res, {
    isAdmin: false,
    orderCodes: ['PV-AAA111'],
  });
  const unsubOrderB = hub.subscribe(orderBClient.res, {
    isAdmin: false,
    orderCodes: ['PV-BBB222'],
  });
  const unsubAdmin = hub.subscribe(adminClient.res, { isAdmin: true });

  assert.equal(hub.getClientCount(), 4);
  assert.ok(publicClient.chunks.join('').includes('event: shop:connected'));

  // Clear handshake chunks
  publicClient.chunks.length = 0;
  orderAClient.chunks.length = 0;
  orderBClient.chunks.length = 0;
  adminClient.chunks.length = 0;

  // 1. Private product update must NOT leak product payload to public clients
  hub.broadcastProductUpserted({ id: 'secret-draft', isPublic: false });
  assert.ok(adminClient.chunks.join('').includes('event: shop:product:upserted'));
  assert.ok(adminClient.chunks.join('').includes('secret-draft'));
  assert.ok(publicClient.chunks.join('').includes('event: shop:product:deleted'));
  assert.ok(publicClient.chunks.join('').includes('"hiddenFromPublic":true'));

  publicClient.chunks.length = 0;
  orderAClient.chunks.length = 0;
  orderBClient.chunks.length = 0;
  adminClient.chunks.length = 0;

  // 2. Order created goes ONLY to admin (zero PII to public or other customers)
  const orderA = {
    id: 'ord-a',
    orderCode: 'PV-AAA111',
    phone: '09120001111',
    address: 'Secret Street 42',
    status: 'confirmed',
  };
  hub.broadcastOrderCreated(orderA);
  assert.ok(adminClient.chunks.join('').includes('event: shop:order:created'));
  assert.equal(publicClient.chunks.length, 0);
  assert.equal(orderAClient.chunks.length, 0);
  assert.equal(orderBClient.chunks.length, 0);

  adminClient.chunks.length = 0;

  // 3. Order updated sends full order to admin, sanitized summary ONLY to orderA subscriber, nothing to public/orderB
  hub.broadcastOrderUpdated(orderA, (ord) => ({
    orderCode: ord.orderCode,
    status: ord.status,
  }));
  assert.ok(adminClient.chunks.join('').includes('Secret Street 42'));
  assert.ok(orderAClient.chunks.join('').includes('PV-AAA111'));
  assert.equal(orderAClient.chunks.join('').includes('Secret Street 42'), false);
  assert.equal(publicClient.chunks.length, 0);
  assert.equal(orderBClient.chunks.length, 0);

  unsubPublic();
  unsubOrderA();
  unsubOrderB();
  unsubAdmin();
  assert.equal(hub.getClientCount(), 0);
  hub.closeAll();
});

test('shopLiveHub writes retry 5000 and schedules graceful clean close under VERCEL=1', async () => {
  const origVercel = process.env.VERCEL;
  const origRender = process.env.RENDER_AI_ONLY;
  process.env.VERCEL = '1';
  delete process.env.RENDER_AI_ONLY;

  try {
    const hub = createShopLiveHub(0);
    const mock = createMockResponse();

    // Subscribe with a short lifetime for testing (50ms)
    hub.subscribe(mock.res, { isAdmin: false, maxLifetimeMs: 50 });

    // Verify retry: 5000\n\n was sent on stream open
    assert.ok(
      mock.chunks.some((c) => c.includes('retry: 5000\n\n')),
      'Expected retry: 5000\\n\\n to be written on Vercel stream open'
    );
    assert.equal(mock.res.writableEnded, false);

    // Wait 80ms for graceful lifetime close
    await new Promise((resolve) => setTimeout(resolve, 80));

    // Verify client connection was gracefully closed with res.end()
    assert.equal(mock.res.writableEnded, true);
    assert.equal(hub.getClientCount(), 0);
  } finally {
    if (origVercel !== undefined) process.env.VERCEL = origVercel;
    else delete process.env.VERCEL;
    if (origRender !== undefined) process.env.RENDER_AI_ONLY = origRender;
    else delete process.env.RENDER_AI_ONLY;
  }
});

