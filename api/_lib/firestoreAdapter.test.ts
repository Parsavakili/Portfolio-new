import test from 'node:test';
import assert from 'node:assert/strict';
import { createFirestoreAdapter } from './firestoreAdapter.ts';
import {
  COLLECTIONS,
  emptyCollections,
  type RemoteDocStore,
  type StoreCollections,
} from './firestoreStore.ts';

/**
 * A tiny Firestore double that keeps documents in a plain object. Crucially the
 * documents OUTLIVE the adapter instances, which is exactly how this test proves
 * the cold-start bug is gone: build an adapter, write, throw it away, build a
 * brand new adapter over the same "server", and read the value back.
 */
function createFakeServer() {
  const docs = new Map<string, Map<string, Record<string, unknown>>>();
  const writes: string[] = [];

  function bucket(collection: string) {
    if (!docs.has(collection)) docs.set(collection, new Map());
    return docs.get(collection)!;
  }

  const docStore: RemoteDocStore = {
    kind: 'firestore',
    async hydrate(): Promise<StoreCollections> {
      const state = emptyCollections();
      const get = (c: string, id: string) => bucket(c).get(id);

      const cred = get(COLLECTIONS.adminCredential, 'main');
      if (cred) state.adminCredential = cred as never;
      const settings = get(COLLECTIONS.siteSettings, 'main');
      if (settings) state.siteSettings = settings as never;
      const notify = get(COLLECTIONS.adminNotifyConfig, 'main');
      if (notify) state.adminNotifyConfig = notify as never;

      for (const [id, v] of bucket(COLLECTIONS.sessionMeta)) {
        state.sessionMeta[decodeURIComponent(id)] = v.value as never;
      }
      for (const [id, v] of bucket(COLLECTIONS.loginAttempts)) {
        state.loginAttempts[id] = v as never;
      }
      for (const [id, v] of bucket(COLLECTIONS.cmsItems)) {
        state.cmsItems[id] = v as never;
      }
      for (const [id, v] of bucket(COLLECTIONS.shopProducts)) {
        state.shopProducts[id] = v as never;
      }
      for (const [id, v] of bucket(COLLECTIONS.shopOrders)) {
        state.shopOrders[id] = v as never;
      }
      for (const [id, v] of bucket(COLLECTIONS.guestbook)) {
        state.guestbook[id] = v as never;
      }
      for (const [id, v] of bucket(COLLECTIONS.shopCustomers)) {
        state.shopCustomers[id] = v as never;
      }
      for (const [id, v] of bucket(COLLECTIONS.shopCoupons)) {
        state.shopCoupons[id] = v as never;
      }
      for (const [id, v] of bucket(COLLECTIONS.blogPosts)) {
        state.blogPosts[id] = v as never;
      }
      for (const [id, v] of bucket(COLLECTIONS.blogComments)) {
        state.blogComments[id] = v as never;
      }
      return state;
    },
    async write(collection, id, value) {
      writes.push(`${collection}/${id}`);
      if (value === null) bucket(collection).delete(id);
      else bucket(collection).set(id, value);
    },
  };

  return { docStore, docs, writes };
}

const SEED_PRODUCTS = [
  { id: 'pcb-1', isPublic: true, sortOrder: 1, stockCount: 5 },
];

const rowToShopProduct = (row: {
  id: string;
  payload_json: string;
}) => JSON.parse(row.payload_json) as never;

/** Minimal order builder that verifies stock using the provided lookup callback. */
const buildAndVerifyServerOrder = ((
  input: { items: Array<{ productId: string; quantity: number }> },
  findProduct: (id: string) => { id: string; stockCount: number } | null
) => {
  for (const item of input.items) {
    const product = findProduct(item.productId);
    if (!product || product.stockCount < item.quantity) {
      return {
        ok: false as const,
        status: 409,
        error: 'Insufficient stock',
      };
    }
  }
  const now = new Date().toISOString();
  return {
    ok: true as const,
    order: {
      id: `order-${Math.random().toString(36).slice(2, 8)}`,
      orderCode: 'PV-AAAA',
      status: 'pending',
      items: input.items,
      createdAt: now,
      updatedAt: now,
    },
    stockDeductions: input.items.map((i) => ({
      productId: i.productId,
      qty: i.quantity,
    })),
  };
}) as never;

function makeAdapter(server: ReturnType<typeof createFakeServer>) {
  return createFirestoreAdapter({
    docStore: server.docStore,
    seedProducts: SEED_PRODUCTS,
    rowToShopProduct,
    buildAndVerifyServerOrder,
  });
}

test('settings survive a simulated cold start', async () => {
  const server = createFakeServer();

  // --- instance 1: the admin saves a glow value ---------------------------
  const first = makeAdapter(server);
  await first.hydrate();
  first.upsertSiteSettings('{"glowIntensity":1.5}', '2026-01-01T00:00:00Z', 'admin');
  const flushed = await first.flush();
  assert.equal(flushed.ok, true);

  // --- instance 2: a brand new process, same database ---------------------
  const second = makeAdapter(server);
  await second.hydrate();
  const row = second.getSiteSettings();
  assert.ok(row, 'settings must exist after a cold start');
  assert.match(row.payload_json, /1\.5/);
});

test('the admin account survives a simulated cold start', async () => {
  const server = createFakeServer();
  const first = makeAdapter(server);
  await first.hydrate();
  assert.equal(
    first.createAdminCredentialIfEmpty('admin', 'admin', 'hash', 'salt', 'now'),
    true
  );
  await first.flush();

  const second = makeAdapter(server);
  await second.hydrate();
  assert.equal(second.getAdminCredential()?.username, 'admin');
  // A second claim must be refused, proving the account is not re-created.
  assert.equal(
    second.createAdminCredentialIfEmpty('intruder', 'intruder', 'h', 's', 'now'),
    false
  );
});

test('gallery items survive a simulated cold start', async () => {
  const server = createFakeServer();
  const first = makeAdapter(server);
  await first.hydrate();
  first.upsertCmsItem({
    id: 'project-9',
    kind: 'project',
    is_public: 1,
    deleted: 0,
    sort_order: 2,
    payload_json: '{"titleEn":"Radar"}',
    updated_at: 'now',
    updated_by: 'admin',
  });
  await first.flush();

  const second = makeAdapter(server);
  await second.hydrate();
  const items = second.listCmsItems(true);
  assert.equal(items.length, 1);
  assert.equal(items[0].id, 'project-9');
  // Private filtering still works after a round trip.
  assert.equal(second.listCmsItems(false).length, 1);
});

test('guestbook entries survive and stay moderated after a cold start', async () => {
  const server = createFakeServer();
  const first = makeAdapter(server);
  await first.hydrate();
  first.createGuestbookEntry({
    id: 'g1',
    name: 'Sara',
    message: 'Great portfolio',
    status: 'pending',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  });
  await first.flush();

  const second = makeAdapter(server);
  await second.hydrate();
  assert.equal(second.listGuestbookEntries({}).length, 1);
  // Still pending, so the public list must stay empty until approved.
  assert.equal(second.listGuestbookEntries({ status: 'pending' }).length, 1);
  assert.equal(second.listGuestbookEntries({ status: 'approved' }).length, 0);
});

test('deleting a setting is durable too', async () => {
  const server = createFakeServer();
  const first = makeAdapter(server);
  await first.hydrate();
  first.upsertSiteSettings('{"a":1}', 'now', 'admin');
  await first.flush();
  first.deleteSiteSettings();
  await first.flush();

  const second = makeAdapter(server);
  await second.hydrate();
  assert.equal(second.getSiteSettings(), undefined);
});

test('shop seeding and orders survive a cold start', async () => {
  const server = createFakeServer();
  const first = makeAdapter(server);
  await first.hydrate();
  const products = first.listShopProducts(true);
  assert.equal(products.length, 1);

  const placed = first.placeShopOrder({
    items: [{ productId: 'pcb-1', quantity: 2 }],
    phoneDigits: '0912',
  } as never);
  assert.equal(placed.ok, true);
  await first.flush();

  const second = makeAdapter(server);
  await second.hydrate();
  assert.equal(second.listShopOrders().length, 1);
  assert.equal(second.listShopProducts(true)[0].stock_count, 3);
});

test('a state read never blocks on the network', async () => {
  const server = createFakeServer();
  const adapter = makeAdapter(server);
  await adapter.hydrate();
  adapter.upsertSiteSettings('{"a":1}', 'now', 'admin');
  // Immediately after the (not yet flushed) write, the value must be readable.
  assert.ok(adapter.getSiteSettings());
  assert.ok(adapter.pendingWrites() >= 1);
  await adapter.flush();
  assert.equal(adapter.pendingWrites(), 0);
});

test('refreshIfStale reloads external changes from Firestore', async () => {
  const server = createFakeServer();
  const first = makeAdapter(server);
  const second = makeAdapter(server);
  await first.hydrate();
  await second.hydrate();

  first.upsertSiteSettings('{"glowIntensity":1.2}', '2026-01-01T00:00:00Z', 'admin');
  await first.flush();

  // Before refresh, second still has the stale empty cache.
  assert.equal(second.getSiteSettings(), undefined);
  await second.refreshIfStale(0);
  assert.match(second.getSiteSettings()?.payload_json ?? '', /1\.2/);
});

test('placeShopOrderTransactional checks live Firestore stock and prevents overselling', async () => {
  const server = createFakeServer();
  // Wire a fake runTransaction backed by the shared docs Map
  server.docStore.runTransaction = async (fn) => {
    const pendingWrites: Array<{ col: string; id: string; val: Record<string, unknown> }> = [];
    const tx = {
      async getDoc(collection: string, id: string) {
        return server.docs.get(collection)?.get(id) ?? null;
      },
      setDoc(collection: string, id: string, value: Record<string, unknown>) {
        pendingWrites.push({ col: collection, id, val: value });
      },
    };
    const result = await fn(tx);
    for (const w of pendingWrites) {
      if (!server.docs.has(w.col)) server.docs.set(w.col, new Map());
      server.docs.get(w.col)!.set(w.id, w.val);
    }
    return result;
  };

  const first = makeAdapter(server);
  await first.hydrate();
  first.listShopProducts(true);
  await first.flush();

  const second = makeAdapter(server);
  await second.hydrate();

  // First instance buys 4 out of 5 items.
  const okRes = await first.placeShopOrderTransactional({
    items: [{ productId: 'pcb-1', quantity: 4 }],
    phoneDigits: '0912',
  } as never);
  assert.equal(okRes.ok, true);

  // Second instance has a stale cache thinking 5 are left, tries to buy 2.
  const oversell = await second.placeShopOrderTransactional({
    items: [{ productId: 'pcb-1', quantity: 2 }],
    phoneDigits: '0912',
  } as never);
  assert.equal(oversell.ok, false);
  if (!oversell.ok) {
    assert.equal(oversell.status, 409);
  }
});

test('submitOrderPaymentProof rejects oversized receipt BEFORE mutating order state', async () => {
  const server = createFakeServer();
  const adapter = makeAdapter(server);
  await adapter.hydrate();

  const placed = adapter.placeShopOrder({
    items: [{ productId: 'pcb-1', quantity: 1 }],
    phoneDigits: '0912',
  } as never);
  assert.equal(placed.ok, true);

  const hugeImage = `data:image/png;base64,${'A'.repeat(1_000_000)}`;
  const res = adapter.submitOrderPaymentProof(
    'PV-AAAA',
    '0912',
    'REF-123',
    hugeImage,
    'receipt.png',
    'note'
  );
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 413);
  }
  // Order must remain untouched in pending status without the oversized image.
  const stored = adapter.listShopOrders().find((o) => o.order_code === 'PV-AAAA');
  assert.equal(stored?.status, 'pending');
  assert.ok(!stored?.payload_json.includes('REF-123'));
});

test('recordOrderEmailDelivery persists delivery status and survives cold start', async () => {
  const server = createFakeServer();
  const first = makeAdapter(server);
  await first.hydrate();

  const placed = first.placeShopOrder({
    items: [{ productId: 'pcb-1', quantity: 1 }],
    phoneDigits: '0912',
  } as never);
  assert.equal(placed.ok, true);

  const updated = first.recordOrderEmailDelivery('PV-AAAA', {
    status: 'failed',
    kind: 'confirmation',
    channel: null,
    errorCode: 'relay_denied',
    errorDetail: '550 Relay not permitted',
    updatedAt: '2026-01-01T10:00:00Z',
  });
  assert.ok(updated);
  assert.equal((updated as { emailDelivery?: { errorCode?: string } }).emailDelivery?.errorCode, 'relay_denied');
  await first.flush();

  const second = makeAdapter(server);
  await second.hydrate();
  const row = second.listShopOrders().find((o) => o.order_code === 'PV-AAAA');
  assert.ok(row);
  const parsed = JSON.parse(row.payload_json) as {
    emailDelivery?: { status: string; errorCode: string; errorDetail: string };
  };
  assert.equal(parsed.emailDelivery?.status, 'failed');
  assert.equal(parsed.emailDelivery?.errorCode, 'relay_denied');
  assert.equal(parsed.emailDelivery?.errorDetail, '550 Relay not permitted');
});

test('shop customers and promo coupons survive a simulated cold start', async () => {
  const server = createFakeServer();
  const first = makeAdapter(server);
  await first.hydrate();

  first.createShopCustomer({
    id: 'cust-1',
    fullName: 'Reza Alavi',
    email: 'reza@example.com',
    normalizedEmail: 'reza@example.com',
    emailVerified: true,
    passwordHash: 'abc',
    passwordSalt: 'salt',
    tokenVersion: 1,
    phone: '09121112233',
    city: 'Tehran',
    postalCode: '1234567890',
    address: 'Enghelab Sq',
    isActive: true,
    createdAt: '2026-06-01T00:00:00Z',
    updatedAt: '2026-06-01T00:00:00Z',
  });

  first.upsertShopCoupon({
    id: 'cp-1',
    code: 'WELCOME10',
    descriptionEn: '10% off',
    descriptionFa: '۱۰ درصد تخفیف',
    discountType: 'percent',
    discountValue: 10,
    minSubtotalToman: 0,
    minSubtotalUsd: 0,
    maxUses: 100,
    usedCount: 0,
    expiresAt: null,
    isActive: true,
    createdAt: '2026-06-01T00:00:00Z',
    updatedAt: '2026-06-01T00:00:00Z',
  });

  await first.flush();

  const second = makeAdapter(server);
  await second.hydrate();
  const customer = second.getShopCustomerByEmail('REZA@example.com');
  assert.equal(customer?.id, 'cust-1');
  assert.equal(customer?.emailVerified, true);
  assert.equal(second.listShopCustomers().length, 1);

  const coupon = second.getShopCouponByCode('welcome10');
  assert.equal(coupon?.discountValue, 10);
  assert.equal(second.listShopCoupons().length, 1);
});

test('blog posts and threaded moderated comments survive a simulated cold start', async () => {
  const server = createFakeServer();
  const first = makeAdapter(server);
  await first.hydrate();

  first.upsertBlogPost({
    id: 'post-1',
    slug: 'can-bus-synthwave',
    category: 'music',
    titleEn: 'Late Night Lab Playlist',
    titleFa: 'پلی‌لیست شبانه آزمایشگاه',
    excerptEn: 'Cloud-hosted tracks from Google Drive.',
    excerptFa: 'آهنگ‌های سبک میزبانی‌شده روی گوگل درایو.',
    contentEn: 'Full editorial note.',
    contentFa: 'متن کامل یادداشت.',
    coverImageUrl: '',
    tags: ['music', 'drive'],
    mediaItems: [
      {
        id: 'm1',
        kind: 'audio',
        provider: 'google-drive',
        titleEn: 'Track 1',
        titleFa: 'قطعه ۱',
        url: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view',
      },
    ],
    allowComments: true,
    isPublic: true,
    pinned: true,
    publishedAt: '2026-06-05T10:00:00Z',
    createdAt: '2026-06-05T10:00:00Z',
    updatedAt: '2026-06-05T10:00:00Z',
  });

  first.createBlogComment({
    id: 'cmt-1',
    postId: 'post-1',
    parentId: null,
    authorId: 'cust-1',
    authorName: 'Sara',
    authorEmail: 'sara@example.com',
    authorRole: 'member',
    authorVerified: true,
    body: 'Love this track!',
    status: 'pending',
    createdAt: '2026-06-05T11:00:00Z',
    updatedAt: '2026-06-05T11:00:00Z',
  });
  first.updateBlogComment('cmt-1', {
    status: 'approved',
    updatedAt: '2026-06-05T11:05:00Z',
  });
  await first.flush();

  const second = makeAdapter(server);
  await second.hydrate();
  const post = second.getBlogPost('can-bus-synthwave');
  assert.equal(post?.id, 'post-1');
  assert.equal(post?.mediaItems.length, 1);
  const comments = second.listBlogComments({ postId: 'post-1', status: 'approved' });
  assert.equal(comments.length, 1);
  assert.equal(comments[0].authorName, 'Sara');
});


