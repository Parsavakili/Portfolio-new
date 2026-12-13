import assert from 'node:assert/strict';
import test from 'node:test';
import type { ShopOrder, ShopProduct, TrackedOrderSummary } from './shopTypes';
import {
  applySummaryToShopOrder,
  mergeOrderIntoList,
  mergeUpsertedProduct,
  reconcileCartWithProducts,
  removeOrderById,
  removeProductById,
  resolveLiveInvoiceOrder,
} from './shopLiveSync';

function cloneProduct(overrides: Partial<ShopProduct> = {}): ShopProduct {
  const base: ShopProduct = {
    id: 'hw-test-1',
    sku: 'PV-TEST-01',
    category: 'pcb-modules',
    titleEn: 'Test Hardware Board',
    titleFa: 'برد سخت‌افزاری تست',
    subtitleEn: 'Bench-tested module',
    subtitleFa: 'ماژول تست‌شده',
    descriptionEn: 'Full description',
    descriptionFa: 'توضیحات کامل',
    specsEn: ['STM32 MCU'],
    specsFa: ['میکروکنترلر STM32'],
    tags: ['stm32'],
    priceToman: 2_500_000,
    priceUsd: 45,
    stockCount: 10,
    leadTimeEn: '2 days',
    leadTimeFa: '۲ روز',
    warrantyEn: '6 months',
    warrantyFa: '۶ ماه',
    imageUrl: '/assets/test.jpg',
    galleryUrls: ['/assets/test.jpg'],
    blueprint: 'pcb',
    variants: [],
    isPublic: true,
    featured: false,
    sortOrder: 1,
  };
  return {
    ...base,
    ...overrides,
    variants: overrides.variants
      ? overrides.variants.map((v) => ({ ...v }))
      : base.variants.map((v) => ({ ...v })),
  };
}

function makeOrder(overrides: Partial<ShopOrder> = {}): ShopOrder {
  return {
    id: 'ord-1',
    orderCode: 'PV-ABC123',
    status: 'pending',
    paymentStatus: 'unpaid',
    currency: 'TOMAN',
    items: [],
    subtotalToman: 1_000_000,
    shippingToman: 90_000,
    totalToman: 1_090_000,
    subtotalUsd: 20,
    shippingUsd: 5,
    totalUsd: 25,
    customerName: 'Ali Rezaei',
    phone: '09121234567',
    email: 'ali@example.com',
    city: 'Tehran',
    postalCode: '1234567890',
    address: 'Valiasr St 12',
    shippingMethod: 'post',
    paymentMethod: 'card_to_card',
    notes: '',
    adminNote: '',
    messages: [],
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

test('mergeUpsertedProduct is idempotent, sorts by sortOrder, and hides private items from public clients', () => {
  const p1 = cloneProduct({ id: 'p-1', sortOrder: 2, titleEn: 'Original' });
  const p2 = cloneProduct({ id: 'p-2', sortOrder: 1, titleEn: 'First' });

  let list = mergeUpsertedProduct([p1], p2, false);
  assert.deepEqual(
    list.map((p) => p.id),
    ['p-2', 'p-1']
  );

  // Applying same product twice never duplicates
  list = mergeUpsertedProduct(list, { ...p1, titleEn: 'Updated' }, false);
  list = mergeUpsertedProduct(list, { ...p1, titleEn: 'Updated' }, false);
  assert.equal(list.length, 2);
  assert.equal(list.find((p) => p.id === 'p-1')?.titleEn, 'Updated');

  // Unpublishing removes from public view, keeps in admin view
  const hiddenPublic = mergeUpsertedProduct(
    list,
    { ...p1, isPublic: false },
    false
  );
  assert.deepEqual(
    hiddenPublic.map((p) => p.id),
    ['p-2']
  );

  const hiddenAdmin = mergeUpsertedProduct(
    list,
    { ...p1, isPublic: false },
    true
  );
  assert.equal(hiddenAdmin.length, 2);
  assert.equal(hiddenAdmin.find((p) => p.id === 'p-1')?.isPublic, false);

  assert.equal(removeProductById(hiddenAdmin, 'non-existent'), hiddenAdmin);
  assert.equal(removeProductById(hiddenAdmin, 'p-1').length, 1);
});

test('reconcileCartWithProducts clamps live stock, drops sold-out/deleted items, and falls back removed variants', () => {
  const p1 = cloneProduct({
    id: 'p-1',
    stockCount: 2,
    variants: [
      { id: 'v-a', labelEn: 'A', labelFa: 'الف', priceDeltaToman: 0, priceDeltaUsd: 0 },
      { id: 'v-b', labelEn: 'B', labelFa: 'ب', priceDeltaToman: 100, priceDeltaUsd: 1 },
    ],
  });
  const pSoldOut = cloneProduct({ id: 'p-sold', stockCount: 0 });
  const pHidden = cloneProduct({ id: 'p-hidden', stockCount: 5, isPublic: false });

  const res = reconcileCartWithProducts(
    [
      { productId: 'p-1', variantId: 'v-removed', quantity: 5 },
      { productId: 'p-sold', quantity: 1 },
      { productId: 'p-hidden', quantity: 2 },
      { productId: 'p-deleted', quantity: 1 },
    ],
    [p1, pSoldOut, pHidden]
  );

  assert.equal(res.changed, true);
  assert.deepEqual(res.cart, [
    { productId: 'p-1', variantId: 'v-a', quantity: 2 },
  ]);

  // Second run is a no-op with changed=false
  const stable = reconcileCartWithProducts(res.cart, [p1, pSoldOut, pHidden]);
  assert.equal(stable.changed, false);
  assert.equal(stable.cart, res.cart);
});

test('mergeOrderIntoList deduplicates, sorts newest first, and applySummaryToShopOrder preserves customer address', () => {
  const older = makeOrder({ id: 'ord-1', orderCode: 'PV-OLD1', createdAt: '2026-12-01T08:00:00.000Z' });
  const newer = makeOrder({ id: 'ord-2', orderCode: 'PV-NEW2', createdAt: '2026-12-02T08:00:00.000Z' });

  let orders = mergeOrderIntoList([older], newer);
  orders = mergeOrderIntoList(orders, { ...newer, status: 'shipped' });
  assert.deepEqual(
    orders.map((o) => o.id),
    ['ord-2', 'ord-1']
  );
  assert.equal(orders[0].status, 'shipped');
  assert.equal(removeOrderById(orders, 'ord-1').length, 1);

  const summary: TrackedOrderSummary = {
    orderCode: 'PV-OLD1',
    status: 'confirmed',
    paymentStatus: 'verified',
    invoiceNumber: 'INV-2026-009',
    invoiceIssuedAt: '2026-12-03T12:00:00.000Z',
    currency: 'TOMAN',
    items: [],
    subtotalToman: 1_000_000,
    shippingToman: 90_000,
    totalToman: 1_090_000,
    subtotalUsd: 20,
    shippingUsd: 5,
    totalUsd: 25,
    customerName: 'Ali Rezaei',
    city: 'Tehran',
    shippingMethod: 'post',
    paymentMethod: 'card_to_card',
    adminNote: 'Ready to ship today',
    messages: [
      {
        id: 'm1',
        sender: 'admin',
        senderName: 'Admin',
        body: 'Dispatched via Tipax',
        createdAt: '2026-12-03T12:05:00.000Z',
      },
    ],
    createdAt: older.createdAt,
    updatedAt: '2026-12-03T12:05:00.000Z',
  };

  const merged = applySummaryToShopOrder(older, summary);
  assert.equal(merged?.status, 'confirmed');
  assert.equal(merged?.paymentStatus, 'verified');
  assert.equal(merged?.invoiceNumber, 'INV-2026-009');
  assert.equal(merged?.adminNote, 'Ready to ship today');
  assert.equal(merged?.address, 'Valiasr St 12');
  assert.equal(merged?.messages?.length, 1);
});

test('resolveLiveInvoiceOrder always selects the newest live order snapshot', () => {
  const staleSnapshot = makeOrder({
    orderCode: 'PV-XYZ999',
    paymentStatus: 'submitted',
    updatedAt: '2026-12-01T10:00:00.000Z',
  });
  const liveAdminCopy = makeOrder({
    orderCode: 'PV-XYZ999',
    status: 'confirmed',
    paymentStatus: 'verified',
    invoiceNumber: 'INV-999',
    updatedAt: '2026-12-01T10:05:00.000Z',
  });

  const resolved = resolveLiveInvoiceOrder(
    staleSnapshot,
    [liveAdminCopy],
    staleSnapshot,
    null,
    'receipt'
  );
  assert.equal(resolved?.paymentStatus, 'verified');
  assert.equal(resolved?.invoiceNumber, 'INV-999');
});
