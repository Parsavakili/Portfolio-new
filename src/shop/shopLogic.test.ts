import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_SHIPPING_PRICING,
  PAYMENT_STATUS_META,
  buildOrderEmailUrl,
  buildOrderShareMessage,
  buildOrderTelegramUrl,
  buildOrderWhatsappUrl,
  buildOrdersCsv,
  buildProductsCsv,
  calculateCartTotals,
  canTransitionOrderStatus,
  clampQuantityForStock,
  computeCouponDiscount,
  computeDiscountPercent,
  computeProductRatingSummary,
  computeShopAnalytics,
  escapeCsvCell,
  extractTelegramHandle,
  filterShopProducts,
  formatBankCardNumber,
  formatInvoiceDate,
  formatShopPrice,
  getUnitPrices,
  matchStorePolicyAnswer,
  normalizeCouponCode,
  normalizeDigitsForPhone,
  normalizeSearchText,
  resolveInvoiceNumber,
  resolveShippingPricing,
  sortShopProducts,
  validateCheckoutForm,
} from './shopLogic';
import { DEFAULT_SHOP_PRODUCTS } from '../data/shopDefaults';
import type { CheckoutFormInput, ShopCoupon, ShopOrder, ShopProduct } from './shopTypes';

const SAMPLE_PRODUCTS: ShopProduct[] = [
  {
    id: 'miniccs-usb-can',
    sku: 'PV-CAN-01',
    category: 'can-automotive',
    titleEn: 'MiniCCS Dual-CAN Adapter',
    titleFa: 'مبدل USB به CAN مدل MiniCCS',
    subtitleEn: 'Pocket STM32 + Dual PHY CAN Analyzer',
    subtitleFa: 'تحلیلگر جیبی شبکه CAN با حفاظت صنعتی',
    descriptionEn: 'Complete hardware CAN adapter.',
    descriptionFa: 'مبدل سخت‌افزاری کامل CAN.',
    specsEn: ['STM32F103', 'TVS ESD'],
    specsFa: ['STM32F103', 'حفاظت TVS'],
    tags: ['STM32', 'CAN', 'USB'],
    priceToman: 2_000_000,
    priceUsd: 35,
    stockCount: 5,
    leadTimeEn: 'Ready to ship',
    leadTimeFa: 'آماده ارسال',
    warrantyEn: '6-month hardware warranty',
    warrantyFa: '۶ ماه ضمانت سخت‌افزار',
    imageUrl: '/assets/aistudio/image.png__1__fe8edbf3.jpeg',
    galleryUrls: ['/assets/aistudio/image.png__1__fe8edbf3.jpeg'],
    blueprint: 'pcb',
    variants: [
      {
        id: 'std',
        labelEn: 'Standard PCB',
        labelFa: 'نسخه استاندارد',
        priceDeltaToman: 0,
        priceDeltaUsd: 0,
      },
      {
        id: 'pro',
        labelEn: 'With Enclosure & Cable',
        labelFa: 'همراه با باکس و کابل',
        priceDeltaToman: 450_000,
        priceDeltaUsd: 8,
      },
    ],
    isPublic: true,
    featured: true,
    sortOrder: 10,
  },
  {
    id: 'out-of-stock-kit',
    sku: 'PV-KIT-02',
    category: 'robotics-kits',
    titleEn: 'Out of Stock Robot',
    titleFa: 'ربات ناموجود',
    subtitleEn: 'PID Kit',
    subtitleFa: 'کیت PID',
    descriptionEn: 'Test item.',
    descriptionFa: 'محصول تست.',
    specsEn: [],
    specsFa: [],
    tags: ['PID'],
    priceToman: 1_000_000,
    priceUsd: 20,
    stockCount: 0,
    leadTimeEn: 'Out of stock',
    leadTimeFa: 'ناموجود',
    warrantyEn: 'None',
    warrantyFa: 'ندارد',
    imageUrl: '/assets/aistudio/robot-hardware-cropped.jpg',
    galleryUrls: [],
    blueprint: 'robot',
    variants: [],
    isPublic: true,
    featured: false,
    sortOrder: 20,
  },
  {
    id: 'hidden-draft',
    sku: 'PV-PRV-03',
    category: 'pcb-modules',
    titleEn: 'Private Draft Module',
    titleFa: 'ماژول پیش‌نویس',
    subtitleEn: 'Hidden',
    subtitleFa: 'مخفی',
    descriptionEn: 'Hidden.',
    descriptionFa: 'مخفی.',
    specsEn: [],
    specsFa: [],
    tags: [],
    priceToman: 500_000,
    priceUsd: 10,
    stockCount: 3,
    leadTimeEn: 'Draft',
    leadTimeFa: 'پیش‌نویس',
    warrantyEn: 'None',
    warrantyFa: 'ندارد',
    imageUrl: '',
    galleryUrls: [],
    blueprint: 'pcb',
    variants: [],
    isPublic: false,
    featured: false,
    sortOrder: 30,
  },
];

test('formatShopPrice formats Toman and USD cleanly in EN and FA', () => {
  assert.equal(formatShopPrice(2_000_000, 35, 'USD', 'en'), '$35');
  assert.equal(formatShopPrice(2_000_000, 35.5, 'USD', 'en'), '$35.50');
  assert.equal(formatShopPrice(2_000_000, 35, 'TOMAN', 'en'), '2,000,000 Toman');
  assert.ok(formatShopPrice(2_000_000, 35, 'TOMAN', 'fa').includes('تومان'));
});

test('getUnitPrices applies variant delta and clamps negative edge cases', () => {
  const base = getUnitPrices(SAMPLE_PRODUCTS[0], 'std');
  assert.equal(base.unitToman, 2_000_000);
  assert.equal(base.unitUsd, 35);

  const pro = getUnitPrices(SAMPLE_PRODUCTS[0], 'pro');
  assert.equal(pro.unitToman, 2_450_000);
  assert.equal(pro.unitUsd, 43);
});

test('calculateCartTotals handles empty cart, stock clamping, shipping fee & free threshold', () => {
  const empty = calculateCartTotals([], SAMPLE_PRODUCTS, 'post');
  assert.equal(empty.itemCount, 0);
  assert.equal(empty.totalToman, 0);
  assert.equal(empty.shippingToman, 0);

  // Single unit below free shipping threshold (2,000,000 < 3,500,000) -> adds post shipping
  const single = calculateCartTotals(
    [
      { productId: 'miniccs-usb-can', variantId: 'std', quantity: 1 },
      { productId: 'out-of-stock-kit', quantity: 2 },
      { productId: 'hidden-draft', quantity: 1 },
    ],
    SAMPLE_PRODUCTS,
    'post'
  );
  assert.equal(single.itemCount, 1);
  assert.equal(single.subtotalToman, 2_000_000);
  assert.equal(single.shippingToman, 95_000);
  assert.equal(single.totalToman, 2_095_000);
  assert.equal(single.freeShippingQualified, false);

  // Two units exceed free shipping threshold -> free post shipping
  const bulk = calculateCartTotals(
    [{ productId: 'miniccs-usb-can', variantId: 'std', quantity: 99 }],
    SAMPLE_PRODUCTS,
    'post'
  );
  // Clamped to stockCount = 5
  assert.equal(bulk.itemCount, 5);
  assert.equal(bulk.subtotalToman, 10_000_000);
  assert.equal(bulk.shippingToman, 0);
  assert.equal(bulk.freeShippingQualified, true);

  // Pickup is always zero shipping fee
  const pickup = calculateCartTotals(
    [{ productId: 'miniccs-usb-can', variantId: 'std', quantity: 1 }],
    SAMPLE_PRODUCTS,
    'pickup'
  );
  assert.equal(pickup.shippingToman, 0);
  assert.equal(pickup.totalToman, 2_000_000);
});

test('clampQuantityForStock respects integer bounds', () => {
  assert.equal(clampQuantityForStock(3, 5), 3);
  assert.equal(clampQuantityForStock(10, 5), 5);
  assert.equal(clampQuantityForStock(2, 0), 0);
  assert.equal(clampQuantityForStock(-1, 5), 0);
});

test('filterShopProducts filters visibility, category, stock, and bilingual search', () => {
  const publicAll = filterShopProducts(SAMPLE_PRODUCTS, {});
  assert.equal(publicAll.length, 2);

  const inStockOnly = filterShopProducts(SAMPLE_PRODUCTS, { inStockOnly: true });
  assert.equal(inStockOnly.length, 1);
  assert.equal(inStockOnly[0]?.id, 'miniccs-usb-can');

  const faQuery = filterShopProducts(SAMPLE_PRODUCTS, { query: 'جیبی' });
  assert.equal(faQuery.length, 1);
  assert.equal(faQuery[0]?.id, 'miniccs-usb-can');

  const adminAll = filterShopProducts(SAMPLE_PRODUCTS, { includePrivate: true });
  assert.equal(adminAll.length, 3);
});

test('validateCheckoutForm accepts valid Persian/English input and rejects invalid payloads', () => {
  assert.equal(normalizeDigitsForPhone('۰۹۱۴-۴۰۲-۰۶۷۶'), '09144020676');

  const validPost: CheckoutFormInput = {
    customerName: 'علی محمدی',
    phone: '۰۹۱۲۳۴۵۶۷۸۹',
    email: 'ali@example.com',
    city: 'تهران',
    postalCode: '۱۴۵۶۷۸۹۰۱۲',
    address: 'خیابان دانشگاه، پلاک ۱۲، واحد ۳',
    shippingMethod: 'post',
    paymentMethod: 'card_to_card',
    notes: '',
  };
  assert.equal(validateCheckoutForm(validPost, 'fa').valid, true);

  const validPickup: CheckoutFormInput = {
    customerName: 'Sara',
    phone: '+98 912 111 2233',
    email: 'sara@example.com',
    city: '',
    postalCode: '',
    address: '',
    shippingMethod: 'pickup',
    paymentMethod: 'cod',
    notes: 'Will pick up tomorrow',
  };
  assert.equal(validateCheckoutForm(validPickup, 'en').valid, true);

  const missingEmail = validateCheckoutForm({ ...validPickup, email: '' }, 'fa');
  assert.equal(missingEmail.valid, false);
  assert.ok(missingEmail.errors.email);

  const missingPostal = validateCheckoutForm({ ...validPost, postalCode: '' }, 'fa');
  assert.equal(missingPostal.valid, false);
  assert.ok(missingPostal.errors.postalCode);

  const shortPostal = validateCheckoutForm({ ...validPost, postalCode: '123' }, 'en');
  assert.equal(shortPostal.valid, false);
  assert.ok(shortPostal.errors.postalCode);

  const invalid = validateCheckoutForm(
    {
      ...validPost,
      customerName: 'A',
      phone: '123',
      email: 'not-an-email',
      address: 'short',
    },
    'en'
  );
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.customerName);
  assert.ok(invalid.errors.phone);
  assert.ok(invalid.errors.email);
  assert.ok(invalid.errors.address);
});

test('canTransitionOrderStatus guards invalid delivered-to-cancelled downgrade', () => {
  assert.equal(canTransitionOrderStatus('pending', 'confirmed'), true);
  assert.equal(canTransitionOrderStatus('shipped', 'delivered'), true);
  assert.equal(canTransitionOrderStatus('delivered', 'cancelled'), false);
});

test('DEFAULT_SHOP_PRODUCTS starts intentionally empty so only admin-added items appear', () => {
  assert.equal(DEFAULT_SHOP_PRODUCTS.length, 0);
});

test('formatBankCardNumber formats Persian/Latin 16-digit card numbers cleanly', () => {
  assert.equal(formatBankCardNumber('6037997599881122'), '6037-9975-9988-1122');
  assert.equal(formatBankCardNumber('۶۰۳۷-۹۹۷۵-۹۹۸۸-۱۱۲۲'), '6037-9975-9988-1122');
});

test('extractTelegramHandle and order contact URL builders encode order code and totals', () => {
  assert.equal(extractTelegramHandle('https://t.me/Parsavakili'), 'Parsavakili');
  assert.equal(extractTelegramHandle('@Parsavakili'), 'Parsavakili');

  const sampleOrder = {
    orderCode: 'PV-123456',
    customerName: 'Parsa Test',
    totalToman: 2_000_000,
    totalUsd: 35,
    currency: 'TOMAN' as const,
    paymentRef: 'TRX-9988',
    items: [
      {
        productId: 'p1',
        sku: 'SKU-1',
        titleEn: 'MiniCCS Dual-CAN',
        titleFa: 'مبدل CAN',
        unitPriceToman: 2_000_000,
        unitPriceUsd: 35,
        quantity: 1,
      },
    ],
  };

  const shareText = buildOrderShareMessage(sampleOrder, 'en');
  assert.ok(shareText.includes('PV-123456'));
  assert.ok(shareText.includes('TRX-9988'));

  const tgUrl = buildOrderTelegramUrl('https://t.me/Parsavakili', sampleOrder, 'en');
  assert.ok(tgUrl?.startsWith('https://t.me/Parsavakili?text='));
  assert.ok(tgUrl?.includes('PV-123456'));

  const waUrl = buildOrderWhatsappUrl('09144020676', sampleOrder, 'fa');
  assert.ok(waUrl?.startsWith('https://wa.me/989144020676?text='));
  assert.ok(waUrl?.includes('PV-123456'));

  const mailUrl = buildOrderEmailUrl('parsa.vakili84@gmail.com', sampleOrder, 'en');
  assert.ok(mailUrl?.startsWith('mailto:parsa.vakili84@gmail.com?subject='));
  assert.ok(PAYMENT_STATUS_META.verified.tone === 'emerald');
});

test('resolveInvoiceNumber and formatInvoiceDate format official invoice metadata cleanly', () => {
  assert.equal(
    resolveInvoiceNumber({ orderCode: 'PV-AB12CD', invoiceNumber: 'INV-AB12CD' }),
    'INV-AB12CD'
  );
  assert.equal(resolveInvoiceNumber({ orderCode: 'PV-998877' }), 'INV-998877');
  const enDate = formatInvoiceDate('2026-12-08T10:15:00.000Z', 'en');
  assert.ok(enDate.includes('2026'));
  const faDate = formatInvoiceDate('2026-12-08T10:15:00.000Z', 'fa');
  assert.ok(faDate.length > 5);
  assert.equal(formatInvoiceDate('invalid-date', 'en'), 'invalid-date');
});

test('calculateCartTotals honours admin-configured shipping fees and thresholds', () => {
  const pricing = {
    post: { toman: 150_000, usd: 7 },
    express: { toman: 400_000, usd: 18 },
    freeThresholdToman: 3_000_000,
    freeThresholdUsd: 80,
  };

  // Below the admin threshold -> admin post fee is used (not the hardcoded 95k).
  const small = calculateCartTotals(
    [{ productId: 'miniccs-usb-can', variantId: 'std', quantity: 1 }],
    SAMPLE_PRODUCTS,
    'post',
    pricing
  );
  assert.equal(small.shippingToman, 150_000);
  assert.equal(small.shippingUsd, 7);
  assert.equal(small.totalToman, 2_150_000);
  assert.equal(small.freeShippingQualified, false);

  // Above the admin threshold (5 x 2,000,000 > 3,000,000) -> free post shipping.
  const bulk = calculateCartTotals(
    [{ productId: 'miniccs-usb-can', variantId: 'std', quantity: 5 }],
    SAMPLE_PRODUCTS,
    'post',
    pricing
  );
  assert.equal(bulk.freeShippingQualified, true);
  assert.equal(bulk.shippingToman, 0);

  // Express keeps the configured express fee and is never auto-freed.
  const express = calculateCartTotals(
    [{ productId: 'miniccs-usb-can', variantId: 'std', quantity: 1 }],
    SAMPLE_PRODUCTS,
    'express',
    pricing
  );
  assert.equal(express.shippingToman, 400_000);
  assert.equal(express.totalToman, 2_400_000);

  // Pickup stays free regardless of the configured numbers.
  const pickup = calculateCartTotals(
    [{ productId: 'miniccs-usb-can', variantId: 'std', quantity: 1 }],
    SAMPLE_PRODUCTS,
    'pickup',
    pricing
  );
  assert.equal(pickup.shippingToman, 0);
});

test('resolveShippingPricing falls back for missing or invalid values', () => {
  const fallback = resolveShippingPricing({});
  assert.equal(fallback.post.toman, DEFAULT_SHIPPING_PRICING.post.toman);
  assert.equal(fallback.freeThresholdUsd, DEFAULT_SHIPPING_PRICING.freeThresholdUsd);

  const sanitized = resolveShippingPricing({
    shippingPostToman: Number.NaN,
    shippingExpressUsd: -5,
    freeShippingThresholdToman: 250_000,
  });
  assert.equal(sanitized.post.toman, DEFAULT_SHIPPING_PRICING.post.toman);
  assert.equal(sanitized.express.usd, DEFAULT_SHIPPING_PRICING.express.usd);
  assert.equal(sanitized.freeThresholdToman, 250_000);
});

test('filterShopProducts handles typos, Persian/Arabic variants, and bilingual synonyms', () => {
  assert.equal(normalizeSearchText('كیت پی‌سی‌بی ۱۲۳'), 'کیت پی سی بی 123');

  // 1-char typo ("minccs" -> MiniCCS, "stm23" -> STM32, "robto" -> Robot)
  const typoCan = filterShopProducts(SAMPLE_PRODUCTS, { query: 'minccs' });
  assert.equal(typoCan.length, 1);
  assert.equal(typoCan[0].id, 'miniccs-usb-can');

  const typoStm = filterShopProducts(SAMPLE_PRODUCTS, { query: 'stm23' });
  assert.equal(typoStm.length, 1);
  assert.equal(typoStm[0].id, 'miniccs-usb-can');

  const typoRobot = filterShopProducts(SAMPLE_PRODUCTS, { query: 'robto' });
  assert.equal(typoRobot.length, 1);
  assert.equal(typoRobot[0].id, 'out-of-stock-kit');

  // Bilingual synonym ("کن" matches CAN, "میکرو" matches STM32)
  const faSynonym = filterShopProducts(SAMPLE_PRODUCTS, { query: 'میکرو' });
  assert.equal(faSynonym.length, 1);
  assert.equal(faSynonym[0].id, 'miniccs-usb-can');
});

test('matchStorePolicyAnswer responds to non-product shipping, returns, payment, and tracking queries', () => {
  const shippingFa = matchStorePolicyAnswer('شرایط ارسال پستی', 'fa', 'TOMAN');
  assert.equal(shippingFa?.topic, 'shipping');
  assert.ok(shippingFa?.body.includes('ارسال رایگان'));

  const returnsEn = matchStorePolicyAnswer('return policy & warranty', 'en', 'USD');
  assert.equal(returnsEn?.topic, 'returns');

  const trackFa = matchStorePolicyAnswer('پیگیری سفارش', 'fa', 'TOMAN');
  assert.equal(trackFa?.topic, 'tracking');
  assert.equal(trackFa?.action, 'open-track');

  assert.equal(matchStorePolicyAnswer('STM32F103', 'en', 'USD'), null);
});

test('computeDiscountPercent, computeProductRatingSummary, and sortShopProducts work accurately', () => {
  assert.equal(computeDiscountPercent(2_000_000, 2_500_000), 20);
  assert.equal(computeDiscountPercent(2_000_000, 2_000_000), 0);
  assert.equal(computeDiscountPercent(2_000_000, undefined), 0);
  assert.equal(computeDiscountPercent(10, 500), 95);

  const summary = computeProductRatingSummary([
    { rating: 5, status: 'approved' },
    { rating: 4, status: 'approved' },
    { rating: 1, status: 'rejected' },
    { rating: 2, status: 'pending' },
  ]);
  assert.equal(summary.totalCount, 2);
  assert.equal(summary.averageRating, 4.5);
  assert.equal(summary.breakdown[5], 1);
  assert.equal(summary.breakdown[4], 1);

  const byRating = sortShopProducts(SAMPLE_PRODUCTS, 'rating', 'TOMAN', {
    'out-of-stock-kit': summary,
  });
  assert.equal(byRating[0].id, 'out-of-stock-kit');

  const byPriceAsc = sortShopProducts(SAMPLE_PRODUCTS, 'price-asc', 'TOMAN');
  assert.equal(byPriceAsc[0].id, 'hidden-draft');
});

test('normalizeCouponCode, computeCouponDiscount, and calculateCartTotals handle promo codes and bounds', () => {
  assert.equal(normalizeCouponCode('  summer-20! '), 'SUMMER-20');

  const percentCoupon: ShopCoupon = {
    id: 'cp-1',
    code: 'LAB15',
    descriptionEn: '15% Lab discount',
    descriptionFa: '۱۵ درصد تخفیف آزمایشگاه',
    discountType: 'percent',
    discountValue: 15,
    minSubtotalToman: 1_000_000,
    minSubtotalUsd: 0,
    maxUses: 10,
    usedCount: 2,
    expiresAt: '2099-01-01T00:00:00.000Z',
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const validPercent = computeCouponDiscount(
    percentCoupon,
    2_000_000,
    35,
    '2026-06-01T00:00:00.000Z'
  );
  assert.equal(validPercent.valid, true);
  assert.equal(validPercent.discountToman, 300_000);
  assert.equal(validPercent.discountUsd, 5.25);

  const totalsWithDiscount = calculateCartTotals(
    [{ productId: 'miniccs-usb-can', variantId: 'std', quantity: 1 }],
    SAMPLE_PRODUCTS,
    'post',
    DEFAULT_SHIPPING_PRICING,
    validPercent
  );
  assert.equal(totalsWithDiscount.subtotalToman, 2_000_000);
  assert.equal(totalsWithDiscount.discountToman, 300_000);
  assert.equal(totalsWithDiscount.shippingToman, 95_000);
  assert.equal(totalsWithDiscount.totalToman, 1_795_000);
  assert.equal(totalsWithDiscount.totalUsd, 33.75);

  // Reject inactive, expired, usage-limited, and min subtotal
  assert.equal(
    computeCouponDiscount({ ...percentCoupon, isActive: false }, 2_000_000, 35).reason,
    'inactive'
  );
  assert.equal(
    computeCouponDiscount(
      { ...percentCoupon, expiresAt: '2025-01-01T00:00:00.000Z' },
      2_000_000,
      35,
      '2026-06-01T00:00:00.000Z'
    ).reason,
    'expired'
  );
  assert.equal(
    computeCouponDiscount({ ...percentCoupon, maxUses: 5, usedCount: 5 }, 2_000_000, 35).reason,
    'usage_limit'
  );
  assert.equal(
    computeCouponDiscount(percentCoupon, 500_000, 10, '2026-06-01T00:00:00.000Z').reason,
    'min_subtotal'
  );

  // Fixed toman coupon converts proportionally to USD
  const fixedTomanCoupon: ShopCoupon = {
    ...percentCoupon,
    discountType: 'fixed_toman',
    discountValue: 500_000,
    minSubtotalToman: 0,
  };
  const fixedRes = computeCouponDiscount(fixedTomanCoupon, 2_000_000, 40, '2026-06-01T00:00:00.000Z');
  assert.equal(fixedRes.valid, true);
  assert.equal(fixedRes.discountToman, 500_000);
  assert.equal(fixedRes.discountUsd, 10);
});

test('computeShopAnalytics summarizes revenue, top products, stock alerts, customers, and reviews', () => {
  const sampleOrders: ShopOrder[] = [
    {
      id: 'ord-1',
      orderCode: 'PV-1001',
      status: 'delivered',
      paymentStatus: 'verified',
      currency: 'TOMAN',
      items: [
        {
          productId: 'miniccs-usb-can',
          sku: 'PV-CAN-01',
          titleEn: 'MiniCCS Dual-CAN Adapter',
          titleFa: 'مبدل CAN',
          quantity: 2,
          unitPriceToman: 2_000_000,
          unitPriceUsd: 35,
        },
      ],
      subtotalToman: 4_000_000,
      shippingToman: 0,
      totalToman: 4_000_000,
      subtotalUsd: 70,
      shippingUsd: 0,
      totalUsd: 70,
      customerName: 'Ali',
      phone: '09121112233',
      email: 'ali@test.com',
      city: 'Tehran',
      postalCode: '1234567890',
      address: 'Address 1',
      shippingMethod: 'post',
      paymentMethod: 'card_to_card',
      notes: '',
      adminNote: '',
      createdAt: '2026-06-01T00:00:00.000Z',
      updatedAt: '2026-06-01T00:00:00.000Z',
    },
    {
      id: 'ord-2',
      orderCode: 'PV-1002',
      status: 'cancelled',
      paymentStatus: 'unpaid',
      currency: 'TOMAN',
      items: [],
      subtotalToman: 1_000_000,
      shippingToman: 0,
      totalToman: 1_000_000,
      subtotalUsd: 20,
      shippingUsd: 0,
      totalUsd: 20,
      customerName: 'Cancelled',
      phone: '09121112234',
      email: 'can@test.com',
      city: 'Tehran',
      postalCode: '1234567890',
      address: 'Address 2',
      shippingMethod: 'post',
      paymentMethod: 'card_to_card',
      notes: '',
      adminNote: '',
      createdAt: '2026-06-01T00:00:00.000Z',
      updatedAt: '2026-06-01T00:00:00.000Z',
    },
  ];

  const analytics = computeShopAnalytics(
    SAMPLE_PRODUCTS,
    sampleOrders,
    [
      { id: 'c1', emailVerified: true },
      { id: 'c2', emailVerified: false },
    ],
    [{ status: 'approved' }, { status: 'pending' }]
  );

  assert.equal(analytics.totalOrders, 2);
  assert.equal(analytics.activeOrders, 1);
  assert.equal(analytics.cancelledOrders, 1);
  assert.equal(analytics.totalRevenueToman, 4_000_000);
  assert.equal(analytics.verifiedRevenueToman, 4_000_000);
  assert.equal(analytics.topProducts[0]?.unitsSold, 2);
  assert.equal(analytics.lowStockProducts.length, 1);
  assert.equal(analytics.outOfStockProducts.length, 1);
  assert.equal(analytics.totalCustomers, 2);
  assert.equal(analytics.verifiedCustomers, 1);
  assert.equal(analytics.approvedReviewsCount, 1);
  assert.equal(analytics.pendingReviewsCount, 1);
});

test('escapeCsvCell, buildOrdersCsv, and buildProductsCsv neutralize spreadsheet formula prefixes', () => {
  assert.equal(escapeCsvCell('=CMD("calc")'), '"\'=CMD(""calc"")"');
  assert.equal(escapeCsvCell('+1234'), '"\'+1234"');
  assert.equal(escapeCsvCell('  -1+1'), '"\'  -1+1"');
  assert.equal(escapeCsvCell('@SUM(A1)'), '"\'@SUM(A1)"');
  assert.equal(escapeCsvCell('Normal Text'), '"Normal Text"');

  const ordersCsv = buildOrdersCsv([
    {
      id: '1',
      orderCode: 'PV-1',
      status: 'pending',
      currency: 'TOMAN',
      items: [],
      subtotalToman: 100,
      shippingToman: 0,
      totalToman: 100,
      subtotalUsd: 2,
      shippingUsd: 0,
      totalUsd: 2,
      customerName: '=HYPERLINK("http://evil")',
      phone: '09120000000',
      email: 'a@b.com',
      city: 'Tehran',
      postalCode: '1111111111',
      address: 'Street 1',
      shippingMethod: 'post',
      paymentMethod: 'card_to_card',
      notes: '',
      adminNote: '',
      createdAt: '2026-06-01T00:00:00.000Z',
      updatedAt: '2026-06-01T00:00:00.000Z',
    },
  ]);
  assert.ok(ordersCsv.startsWith('\uFEFF'));
  assert.ok(ordersCsv.includes('"\'=HYPERLINK(""http://evil"")"'));

  const productsCsv = buildProductsCsv(SAMPLE_PRODUCTS);
  assert.ok(productsCsv.includes('PV-CAN-01'));
});
