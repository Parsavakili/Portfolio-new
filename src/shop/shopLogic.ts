import type {
  AdminCustomerSummary,
  CartItem,
  CheckoutFormInput,
  CouponValidationResult,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ProductCategoryId,
  ProductRatingSummary,
  ShippingMethod,
  ShopAdminAnalytics,
  ShopCategory,
  ShopCoupon,
  ShopCurrency,
  ShopCustomerProfile,
  ShopOrder,
  ShopProduct,
  ShopProductReview,
  ShopProductVariant,
  TrackedOrderSummary,
} from './shopTypes';

export const FREE_SHIPPING_THRESHOLD_TOMAN = 3_500_000;
export const FREE_SHIPPING_THRESHOLD_USD = 60;

export const SHIPPING_RATES: Record<
  ShippingMethod,
  {
    toman: number;
    usd: number;
    labelEn: string;
    labelFa: string;
    etaEn: string;
    etaFa: string;
  }
> = {
  post: {
    toman: 95_000,
    usd: 4,
    labelEn: 'Standard Insured Post',
    labelFa: 'پست پیشتاز بیمه‌شده',
    etaEn: '2–5 business days',
    etaFa: '۲ تا ۵ روز کاری',
  },
  express: {
    toman: 185_000,
    usd: 9,
    labelEn: 'Express Courier (Tehran / Air)',
    labelFa: 'پیک سریع تهران / تیپاکس فوری',
    etaEn: '24–48 hours',
    etaFa: '۲۴ تا ۴۸ ساعت',
  },
  pickup: {
    toman: 0,
    usd: 0,
    labelEn: 'In-Person Pickup (Tehran / IUST)',
    labelFa: 'تحویل حضوری (تهران / علم و صنعت)',
    etaEn: 'Coordinated via phone/Telegram',
    etaFa: 'هماهنگی مستقیم تلفنی یا تلگرام',
  },
};

export const PAYMENT_METHOD_LABELS: Record<
  PaymentMethod,
  { labelEn: string; labelFa: string; hintEn: string; hintFa: string }
> = {
  card_to_card: {
    labelEn: 'Direct Card / Bank Transfer',
    labelFa: 'کارت به کارت / انتقال بانکی',
    hintEn: 'Receive card/IBAN details with your order code immediately after checkout.',
    hintFa: 'شماره کارت و شبا بلافاصله پس از ثبت سفارش همراه با کد رهگیری نمایش داده می‌شود.',
  },
  cod: {
    labelEn: 'Pay on Delivery (Tehran Courier)',
    labelFa: 'پرداخت در محل (ویژه تهران)',
    hintEn: 'Settle via POS or cash upon delivery inspection.',
    hintFa: 'تسویه هنگام تحویل و تست اولیه دستگاه در محل.',
  },
  invoice: {
    labelEn: 'Formal Proforma / Lab Invoice',
    labelFa: 'صدور پیش‌فاکتور رسمی / سازمانی',
    hintEn: 'For university labs, R&D teams, and corporate hardware procurement.',
    hintFa: 'مناسب آزمایشگاه‌های دانشگاهی، تیم‌های R&D و خرید سازمانی.',
  },
};

export const SHOP_CATEGORY_LABELS: Record<'en' | 'fa', Record<ShopCategory, string>> = {
  en: {
    All: 'All Hardware',
    'can-automotive': 'CAN & Automotive',
    'pcb-modules': 'PCB & Modules',
    'robotics-kits': 'Robotics & Kits',
    'software-licenses': 'Software & Tools',
  },
  fa: {
    All: 'همه محصولات',
    'can-automotive': 'CAN و خودرو',
    'pcb-modules': 'برد و ماژول PCB',
    'robotics-kits': 'رباتیک و کیت',
    'software-licenses': 'نرم‌افزار و لایسنس',
  },
};

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { labelEn: string; labelFa: string; tone: 'amber' | 'cyan' | 'emerald' | 'rose' | 'slate' }
> = {
  pending: {
    labelEn: 'Pending Confirmation',
    labelFa: 'در انتظار تأیید',
    tone: 'amber',
  },
  confirmed: {
    labelEn: 'Confirmed',
    labelFa: 'تأیید شده',
    tone: 'cyan',
  },
  processing: {
    labelEn: 'Assembling & Testing',
    labelFa: 'در حال آماده‌سازی و تست',
    tone: 'cyan',
  },
  shipped: {
    labelEn: 'Shipped',
    labelFa: 'ارسال شده',
    tone: 'emerald',
  },
  delivered: {
    labelEn: 'Delivered',
    labelFa: 'تحویل داده شده',
    tone: 'emerald',
  },
  cancelled: {
    labelEn: 'Cancelled',
    labelFa: 'لغو شده',
    tone: 'rose',
  },
};

export const PAYMENT_STATUS_META: Record<
  PaymentStatus,
  { labelEn: string; labelFa: string; tone: 'amber' | 'cyan' | 'emerald' | 'slate' }
> = {
  unpaid: {
    labelEn: 'Awaiting Payment',
    labelFa: 'در انتظار پرداخت',
    tone: 'amber',
  },
  submitted: {
    labelEn: 'Receipt Submitted (Pending Check)',
    labelFa: 'فیش/کد پیگیری ثبت شد (در انتظار بررسی)',
    tone: 'cyan',
  },
  verified: {
    labelEn: 'Payment Verified',
    labelFa: 'پرداخت تأیید شد',
    tone: 'emerald',
  },
  cod: {
    labelEn: 'Pay on Delivery',
    labelFa: 'تسویه در محل هنگام تحویل',
    tone: 'slate',
  },
};

const VALID_PRODUCT_CATEGORIES: readonly ProductCategoryId[] = [
  'can-automotive',
  'pcb-modules',
  'robotics-kits',
  'software-licenses',
];

export function isValidProductCategory(val: string): val is ProductCategoryId {
  return (VALID_PRODUCT_CATEGORIES as readonly string[]).includes(val);
}

export function formatShopPrice(
  amountToman: number,
  amountUsd: number,
  currency: ShopCurrency,
  lang: 'en' | 'fa'
): string {
  const safeToman = Math.max(0, Math.round(Number.isFinite(amountToman) ? amountToman : 0));
  const safeUsd = Math.max(0, Math.round((Number.isFinite(amountUsd) ? amountUsd : 0) * 100) / 100);

  if (currency === 'USD') {
    const formatted = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: safeUsd % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(safeUsd);
    return `$${formatted}`;
  }

  if (lang === 'fa') {
    const formattedFa = new Intl.NumberFormat('fa-IR').format(safeToman);
    return `${formattedFa} تومان`;
  }

  const formattedEn = new Intl.NumberFormat('en-US').format(safeToman);
  return `${formattedEn} Toman`;
}

export function resolveVariant(
  product: ShopProduct,
  variantId?: string
): ShopProductVariant | undefined {
  if (!product.variants || product.variants.length === 0) return undefined;
  if (variantId) {
    const exact = product.variants.find((v) => v.id === variantId);
    if (exact) return exact;
  }
  return product.variants[0];
}

export function getUnitPrices(
  product: ShopProduct,
  variantId?: string
): { unitToman: number; unitUsd: number; variant?: ShopProductVariant } {
  const variant = resolveVariant(product, variantId);
  const unitToman = Math.max(
    0,
    Math.round(product.priceToman + (variant?.priceDeltaToman ?? 0))
  );
  const unitUsd = Math.max(
    0,
    Math.round((product.priceUsd + (variant?.priceDeltaUsd ?? 0)) * 100) / 100
  );
  return { unitToman, unitUsd, variant };
}

export interface ResolvedCartLine {
  cartKey: string;
  product: ShopProduct;
  variant?: ShopProductVariant;
  quantity: number;
  unitToman: number;
  unitUsd: number;
  lineToman: number;
  lineUsd: number;
}

export interface CartTotalsResult {
  itemCount: number;
  resolvedItems: ResolvedCartLine[];
  subtotalToman: number;
  discountToman: number;
  shippingToman: number;
  totalToman: number;
  subtotalUsd: number;
  discountUsd: number;
  shippingUsd: number;
  totalUsd: number;
  freeShippingQualified: boolean;
  amountToFreeShippingToman: number;
  amountToFreeShippingUsd: number;
}

export function makeCartKey(productId: string, variantId?: string): string {
  return `${productId}::${variantId || 'default'}`;
}

export function clampQuantityForStock(qty: number, stockCount: number): number {
  if (!Number.isFinite(qty) || qty <= 0) return 0;
  if (!Number.isFinite(stockCount) || stockCount <= 0) return 0;
  return Math.min(Math.floor(qty), Math.floor(stockCount));
}

/**
 * Admin-configurable shipping economics. The defaults match the historical
 * hardcoded values so existing deployments behave identically until an admin
 * saves different numbers. The server uses the exact same rule set, so the
 * checkout total always matches the order total.
 */
export interface ShippingPricing {
  post: { toman: number; usd: number };
  express: { toman: number; usd: number };
  freeThresholdToman: number;
  freeThresholdUsd: number;
}

export const DEFAULT_SHIPPING_PRICING: ShippingPricing = {
  post: { toman: SHIPPING_RATES.post.toman, usd: SHIPPING_RATES.post.usd },
  express: {
    toman: SHIPPING_RATES.express.toman,
    usd: SHIPPING_RATES.express.usd,
  },
  freeThresholdToman: FREE_SHIPPING_THRESHOLD_TOMAN,
  freeThresholdUsd: FREE_SHIPPING_THRESHOLD_USD,
};

/** Derives the active pricing from the saved site settings (admin panel). */
export function resolveShippingPricing(
  settings: Partial<{
    shippingPostToman: number;
    shippingExpressToman: number;
    shippingPostUsd: number;
    shippingExpressUsd: number;
    freeShippingThresholdToman: number;
    freeShippingThresholdUsd: number;
  }>
): ShippingPricing {
  const num = (val: unknown, fallback: number) =>
    typeof val === 'number' && Number.isFinite(val) && val >= 0 ? val : fallback;
  return {
    post: {
      toman: num(settings.shippingPostToman, DEFAULT_SHIPPING_PRICING.post.toman),
      usd: num(settings.shippingPostUsd, DEFAULT_SHIPPING_PRICING.post.usd),
    },
    express: {
      toman: num(
        settings.shippingExpressToman,
        DEFAULT_SHIPPING_PRICING.express.toman
      ),
      usd: num(settings.shippingExpressUsd, DEFAULT_SHIPPING_PRICING.express.usd),
    },
    freeThresholdToman: num(
      settings.freeShippingThresholdToman,
      DEFAULT_SHIPPING_PRICING.freeThresholdToman
    ),
    freeThresholdUsd: num(
      settings.freeShippingThresholdUsd,
      DEFAULT_SHIPPING_PRICING.freeThresholdUsd
    ),
  };
}

export function calculateCartTotals(
  cart: CartItem[],
  products: ShopProduct[],
  shippingMethod: ShippingMethod,
  pricing: ShippingPricing = DEFAULT_SHIPPING_PRICING,
  discount?: { discountToman?: number; discountUsd?: number }
): CartTotalsResult {
  const productMap = new Map(products.map((p) => [p.id, p]));
  const resolvedItems: ResolvedCartLine[] = [];
  let itemCount = 0;
  let subtotalToman = 0;
  let subtotalUsd = 0;

  for (const item of cart) {
    const product = productMap.get(item.productId);
    if (!product || !product.isPublic || product.stockCount <= 0) continue;
    const qty = clampQuantityForStock(item.quantity, product.stockCount);
    if (qty <= 0) continue;

    const { unitToman, unitUsd, variant } = getUnitPrices(product, item.variantId);
    const lineToman = unitToman * qty;
    const lineUsd = Math.round(unitUsd * qty * 100) / 100;

    itemCount += qty;
    subtotalToman += lineToman;
    subtotalUsd = Math.round((subtotalUsd + lineUsd) * 100) / 100;

    resolvedItems.push({
      cartKey: makeCartKey(product.id, variant?.id),
      product,
      variant,
      quantity: qty,
      unitToman,
      unitUsd,
      lineToman,
      lineUsd,
    });
  }

  if (resolvedItems.length === 0) {
    return {
      itemCount: 0,
      resolvedItems: [],
      subtotalToman: 0,
      discountToman: 0,
      shippingToman: 0,
      totalToman: 0,
      subtotalUsd: 0,
      discountUsd: 0,
      shippingUsd: 0,
      totalUsd: 0,
      freeShippingQualified: false,
      amountToFreeShippingToman: pricing.freeThresholdToman,
      amountToFreeShippingUsd: pricing.freeThresholdUsd,
    };
  }

  const freeShippingQualified =
    shippingMethod === 'pickup' ||
    subtotalToman >= pricing.freeThresholdToman ||
    subtotalUsd >= pricing.freeThresholdUsd;

  const rate =
    shippingMethod === 'express'
      ? pricing.express
      : shippingMethod === 'pickup'
        ? { toman: 0, usd: 0 }
        : pricing.post;
  const shippingToman =
    shippingMethod === 'post' && freeShippingQualified ? 0 : rate.toman;
  const shippingUsd =
    shippingMethod === 'post' && freeShippingQualified ? 0 : rate.usd;

  const rawDiscountToman =
    typeof discount?.discountToman === 'number' && Number.isFinite(discount.discountToman)
      ? Math.max(0, Math.round(discount.discountToman))
      : 0;
  const rawDiscountUsd =
    typeof discount?.discountUsd === 'number' && Number.isFinite(discount.discountUsd)
      ? Math.max(0, Math.round(discount.discountUsd * 100) / 100)
      : 0;

  const discountToman = Math.min(subtotalToman, rawDiscountToman);
  const discountUsd = Math.min(subtotalUsd, rawDiscountUsd);

  return {
    itemCount,
    resolvedItems,
    subtotalToman,
    discountToman,
    shippingToman,
    totalToman: Math.max(0, subtotalToman - discountToman) + shippingToman,
    subtotalUsd,
    discountUsd,
    shippingUsd,
    totalUsd: Math.max(0, Math.round((subtotalUsd - discountUsd + shippingUsd) * 100) / 100),
    freeShippingQualified,
    amountToFreeShippingToman: Math.max(0, pricing.freeThresholdToman - subtotalToman),
    amountToFreeShippingUsd: Math.max(
      0,
      Math.round((pricing.freeThresholdUsd - subtotalUsd) * 100) / 100
    ),
  };
}

const SEARCH_SYNONYMS: Readonly<Record<string, readonly string[]>> = {
  can: ['کن', 'خودرو', 'خودرویی', 'automotive', 'obd', 'bus'],
  کن: ['can', 'خودرو', 'automotive', 'miniccs'],
  خودرو: ['can', 'automotive', 'cluster', 'کلاستر'],
  pcb: ['برد', 'مدار', 'چاپی', 'altium', 'آلتیوم', 'module', 'ماژول'],
  برد: ['pcb', 'board', 'module', 'ماژول', 'stm32'],
  stm32: ['میکرو', 'میکروکنترلر', 'arm', 'آرم', 'mcu', 'فریمور'],
  میکرو: ['stm32', 'mcu', 'arm', 'برد'],
  robot: ['ربات', 'رباتیک', 'pid', 'کیت', 'kit'],
  ربات: ['robot', 'robotics', 'pid', 'کیت'],
  cluster: ['کلاستر', 'کیلومتر', 'داشبورد', 'خودرو'],
  کلاستر: ['cluster', 'instrument', 'can', 'خودرو'],
  audio: ['صدا', 'صوتی', 'میکروفون', 'mic'],
  میکروفون: ['mic', 'microphone', 'audio', 'stereo'],
  software: ['نرم افزار', 'لایسنس', 'ابزار', 'tool', 'license'],
};

/**
 * Normalizes Persian/Arabic letter variants (ي/ى -> ی, ك -> ک, ة -> ه),
 * Persian/Arabic digits to ASCII 0-9, ZWNJ to space, and trims punctuation.
 */
export function normalizeSearchText(raw: string): string {
  const persianZero = '۰'.charCodeAt(0);
  const arabicZero = '٠'.charCodeAt(0);
  let out = '';
  for (const ch of raw.toLowerCase()) {
    const code = ch.charCodeAt(0);
    if (code >= persianZero && code <= persianZero + 9) {
      out += String(code - persianZero);
    } else if (code >= arabicZero && code <= arabicZero + 9) {
      out += String(code - arabicZero);
    } else if (ch === 'ي' || ch === 'ى') {
      out += 'ی';
    } else if (ch === 'ك') {
      out += 'ک';
    } else if (ch === 'ة') {
      out += 'ه';
    } else if (ch === 'أ' || ch === 'إ' || ch === 'آ') {
      out += 'ا';
    } else if (ch === '\u200c' || ch === '\u200f' || ch === '\u200e') {
      out += ' ';
    } else if (code >= 0x064b && code <= 0x065f) {
      // Strip Arabic/Persian diacritics
      continue;
    } else {
      out += ch;
    }
  }
  return out
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function damerauLevenshteinWithin(a: string, b: string, maxDist: number): boolean {
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDist) return false;
  if (a === b) return true;

  const dp: number[][] = Array.from({ length: lenA + 1 }, () =>
    new Array<number>(lenB + 1).fill(0)
  );
  for (let i = 0; i <= lenA; i++) dp[i][0] = i;
  for (let j = 0; j <= lenB; j++) dp[0][j] = j;

  for (let i = 1; i <= lenA; i++) {
    let rowMin = maxDist + 1;
    for (let j = 1; j <= lenB; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return false;
  }
  return dp[lenA][lenB] <= maxDist;
}

function tokenMatchesHaystack(
  token: string,
  haystack: string,
  haystackWords: string[]
): boolean {
  if (!token) return true;
  if (haystack.includes(token)) return true;

  // Check bilingual synonyms
  const syns = SEARCH_SYNONYMS[token];
  if (syns) {
    for (const syn of syns) {
      if (haystack.includes(normalizeSearchText(syn))) return true;
    }
  }

  // Bounded typo tolerance for tokens >= 4 chars (1 edit for 4-6 chars, 2 edits for 7+ chars)
  if (token.length >= 4) {
    const maxDist = token.length >= 7 ? 2 : 1;
    for (const word of haystackWords) {
      if (word.length < 3) continue;
      if (damerauLevenshteinWithin(token, word, maxDist)) return true;
    }
  }
  return false;
}

export interface StorePolicyAnswer {
  topic: 'shipping' | 'returns' | 'payment' | 'tracking';
  title: string;
  body: string;
  action?: 'open-track';
}

/**
 * Answers common non-product store queries (shipping, returns/warranty, payment,
 * order tracking) so search never hits a dead end on policy questions.
 */
export function matchStorePolicyAnswer(
  rawQuery: string,
  lang: 'en' | 'fa',
  currency: ShopCurrency,
  pricing: ShippingPricing = DEFAULT_SHIPPING_PRICING
): StorePolicyAnswer | null {
  const q = normalizeSearchText(rawQuery);
  if (q.length < 2) return null;
  const isFa = lang === 'fa';

  if (/(ارسال|پست|تیپاکس|پیک|تحویل|هزینه ارسال|shipping|delivery|post|courier)/u.test(q)) {
    const freeLimit = formatShopPrice(
      pricing.freeThresholdToman,
      pricing.freeThresholdUsd,
      currency,
      lang
    );
    const postFee = formatShopPrice(
      pricing.post.toman,
      pricing.post.usd,
      currency,
      lang
    );
    return {
      topic: 'shipping',
      title: isFa ? 'شرایط و تعرفه ارسال سفارش‌ها' : 'Shipping & Delivery Policy',
      body: isFa
        ? `ارسال با پست پیشتاز بیمه‌شده (${postFee}، ۲ تا ۵ روز کاری)، پیک/تیپاکس فوری یا تحویل حضوری رایگان در تهران (علم و صنعت) انجام می‌شود. سفارش‌های بالای ${freeLimit} ارسال رایگان دارند.`
        : `Insured standard post (${postFee}, 2–5 business days), express courier, or free in-person pickup in Tehran. Orders above ${freeLimit} qualify for free shipping.`,
    };
  }

  if (/(مرجوع|برگشت|گارانتی|ضمانت|تست|خراب|return|refund|warranty|guarantee)/u.test(q)) {
    return {
      topic: 'returns',
      title: isFa ? 'ضمانت تست، گارانتی و شرایط مرجوعی' : 'Warranty & Return Policy',
      body: isFa
        ? 'تمامی سخت‌افزارها پیش از ارسال در آزمایشگاه کالیبره و تست می‌شوند و دارای ۷ روز ضمانت سلامت فیزیکی و گارانتی تخصصی درج‌شده روی صفحه هر محصول هستند.'
        : 'All hardware is bench-tested before dispatch and includes a 7-day hardware arrival guarantee plus the product-specific technical warranty listed on each item.',
    };
  }

  if (/(پرداخت|کارت|شبا|فاکتور|پیش فاکتور|تومان|دلار|payment|invoice|card|cod|pay)/u.test(q)) {
    return {
      topic: 'payment',
      title: isFa ? 'روش‌های پرداخت و صدور فاکتور' : 'Payment & Invoicing Options',
      body: isFa
        ? 'امکان خرید مهمان بدون نیاز به ثبت‌نام اجباری با پرداخت کارت‌به‌کارت، پرداخت در محل (تهران) یا صدور پیش‌فاکتور رسمی برای آزمایشگاه‌ها و شرکت‌ها فراهم است.'
        : 'Guest checkout is supported with no mandatory account—choose direct bank/card transfer, pay-on-delivery in Tehran, or formal proforma invoicing for labs & R&D teams.',
    };
  }

  if (/(پیگیری|رهگیری|وضعیت سفارش|کد سفارش|track|order status|tracking)/u.test(q)) {
    return {
      topic: 'tracking',
      title: isFa ? 'پیگیری آنلاین وضعیت سفارش' : 'Live Order Tracking',
      body: isFa
        ? 'با وارد کردن کد سفارش و شماره تماس در پنجره «پیگیری سفارش»، وضعیت لحظه‌ای آماده‌سازی، فاکتور رسمی و پیام‌های پشتیبانی را ببینید.'
        : 'Open Order Tracking with your order code and phone number to inspect live fulfillment status, official invoice, and support replies.',
      action: 'open-track',
    };
  }

  return null;
}

export function filterShopProducts(
  products: ShopProduct[],
  opts: {
    category?: ShopCategory;
    query?: string;
    inStockOnly?: boolean;
    includePrivate?: boolean;
  }
): ShopProduct[] {
  const normalizedQuery = normalizeSearchText(opts.query ?? '');
  const tokens = normalizedQuery ? normalizedQuery.split(' ').filter(Boolean) : [];
  const cat = opts.category ?? 'All';

  return products
    .filter((p) => (opts.includePrivate ? true : p.isPublic))
    .filter((p) => (cat === 'All' ? true : p.category === cat))
    .filter((p) => (opts.inStockOnly ? p.stockCount > 0 : true))
    .filter((p) => {
      if (tokens.length === 0) return true;
      const haystack = normalizeSearchText(
        [
          p.sku,
          p.titleEn,
          p.titleFa,
          p.subtitleEn,
          p.subtitleFa,
          p.descriptionEn,
          p.descriptionFa,
          ...p.specsEn,
          ...p.specsFa,
          ...p.tags,
        ].join(' ')
      );
      const words = haystack.split(' ').filter(Boolean);
      return tokens.every((tok) => tokenMatchesHaystack(tok, haystack, words));
    })
    .sort((a, b) => a.sortOrder - b.sortOrder || a.titleEn.localeCompare(b.titleEn));
}

export function normalizeDigitsForPhone(raw: string): string {
  const persianZero = '۰'.charCodeAt(0);
  const arabicZero = '٠'.charCodeAt(0);
  let out = '';
  for (const ch of raw) {
    const code = ch.charCodeAt(0);
    if (code >= persianZero && code <= persianZero + 9) {
      out += String(code - persianZero);
    } else if (code >= arabicZero && code <= arabicZero + 9) {
      out += String(code - arabicZero);
    } else if (ch >= '0' && ch <= '9') {
      out += ch;
    }
  }
  return out;
}

export function validateCheckoutForm(
  input: CheckoutFormInput,
  lang: 'en' | 'fa'
): {
  valid: boolean;
  errors: Partial<Record<keyof CheckoutFormInput, string>>;
} {
  const isFa = lang === 'fa';
  const errors: Partial<Record<keyof CheckoutFormInput, string>> = {};

  if (input.customerName.trim().length < 2) {
    errors.customerName = isFa
      ? 'نام و نام خانوادگی را کامل وارد کنید.'
      : 'Please enter your full name.';
  }

  const phoneDigits = normalizeDigitsForPhone(input.phone);
  if (phoneDigits.length < 8 || phoneDigits.length > 15) {
    errors.phone = isFa
      ? 'شماره تماس معتبر (حداقل ۸ رقم) وارد کنید.'
      : 'Please enter a valid phone number (8–15 digits).';
  }

  const emailTrimmed = input.email.trim();
  if (!emailTrimmed) {
    errors.email = isFa
      ? 'وارد کردن ایمیل برای ارسال تأیید سفارش، فاکتور و پیگیری الزامی است.'
      : 'Email is required for order confirmation, invoices, and updates.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
    errors.email = isFa
      ? 'فرمت ایمیل معتبر نیست.'
      : 'Please enter a valid email address.';
  }

  if (input.shippingMethod !== 'pickup') {
    if (input.city.trim().length < 2) {
      errors.city = isFa ? 'نام شهر را وارد کنید.' : 'City is required for shipping.';
    }
    if (input.address.trim().length < 8) {
      errors.address = isFa
        ? 'نشانی پستی کامل برای ارسال را وارد کنید.'
        : 'Please provide a complete delivery address.';
    }
    const postalDigits = normalizeDigitsForPhone(input.postalCode);
    if (!input.postalCode.trim()) {
      errors.postalCode = isFa
        ? 'وارد کردن کد پستی الزامی است.'
        : 'Postal code is required for shipping.';
    } else if (postalDigits.length < 5 || postalDigits.length > 12) {
      errors.postalCode = isFa
        ? 'کد پستی باید بین ۵ تا ۱۲ رقم (معمولاً ۱۰ رقم) باشد.'
        : 'Postal code must be 5–12 digits.';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function canTransitionOrderStatus(
  from: OrderStatus,
  to: OrderStatus
): boolean {
  if (from === to) return true;
  if (from === 'delivered' && to === 'cancelled') return false;
  return true;
}

export function formatBankCardNumber(raw: string): string {
  const digits = normalizeDigitsForPhone(raw).slice(0, 16);
  if (!digits) return raw.trim();
  return digits.replace(/(\d{4})(?=\d)/g, '$1-');
}

export function extractTelegramHandle(urlOrHandle: string): string {
  const clean = urlOrHandle.trim();
  if (!clean) return '';
  if (clean.startsWith('@')) return clean.slice(1).split(/[/?#]/)[0] ?? '';
  const match = clean.match(/(?:t\.me|telegram\.me)\/([a-zA-Z0-9_]+)/i);
  if (match?.[1]) return match[1];
  return clean.replace(/[^a-zA-Z0-9_]/g, '');
}

export function buildOrderShareMessage(
  order: Pick<
    ShopOrder | TrackedOrderSummary,
    'orderCode' | 'items' | 'totalToman' | 'totalUsd' | 'currency' | 'customerName' | 'paymentRef'
  >,
  lang: 'en' | 'fa'
): string {
  const total = formatShopPrice(order.totalToman, order.totalUsd, order.currency, lang);
  const itemsText = order.items
    .map((it) => `${lang === 'fa' ? it.titleFa : it.titleEn} x${it.quantity}`)
    .join('، ');
  if (lang === 'fa') {
    return [
      `سلام وقت بخیر، سفارش جدید ثبت کردم:`,
      `کد پیگیری: ${order.orderCode}`,
      `مشتری: ${order.customerName}`,
      `اقلام: ${itemsText}`,
      `مبلغ کل: ${total}`,
      order.paymentRef ? `شماره پیگیری پرداخت: ${order.paymentRef}` : null,
    ]
      .filter(Boolean)
      .join('\n');
  }
  return [
    `Hello, I placed a new store order:`,
    `Order Code: ${order.orderCode}`,
    `Customer: ${order.customerName}`,
    `Items: ${itemsText}`,
    `Total: ${total}`,
    order.paymentRef ? `Payment Ref: ${order.paymentRef}` : null,
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildOrderTelegramUrl(
  telegramUrlOrHandle: string,
  order: Pick<
    ShopOrder | TrackedOrderSummary,
    'orderCode' | 'items' | 'totalToman' | 'totalUsd' | 'currency' | 'customerName' | 'paymentRef'
  >,
  lang: 'en' | 'fa'
): string | null {
  const handle = extractTelegramHandle(telegramUrlOrHandle);
  if (!handle) return null;
  const text = encodeURIComponent(buildOrderShareMessage(order, lang));
  return `https://t.me/${handle}?text=${text}`;
}

export function buildOrderWhatsappUrl(
  phoneOrUrl: string,
  order: Pick<
    ShopOrder | TrackedOrderSummary,
    'orderCode' | 'items' | 'totalToman' | 'totalUsd' | 'currency' | 'customerName' | 'paymentRef'
  >,
  lang: 'en' | 'fa'
): string | null {
  const digits = normalizeDigitsForPhone(phoneOrUrl);
  if (digits.length < 8) return null;
  const normalized = digits.startsWith('0') ? `98${digits.slice(1)}` : digits;
  const text = encodeURIComponent(buildOrderShareMessage(order, lang));
  return `https://wa.me/${normalized}?text=${text}`;
}

export function buildOrderEmailUrl(
  email: string,
  order: Pick<
    ShopOrder | TrackedOrderSummary,
    'orderCode' | 'items' | 'totalToman' | 'totalUsd' | 'currency' | 'customerName' | 'paymentRef'
  >,
  lang: 'en' | 'fa'
): string | null {
  const clean = email.trim();
  if (!clean) return null;
  const subject = encodeURIComponent(
    lang === 'fa'
      ? `سفارش فروشگاه — ${order.orderCode}`
      : `Store Order ${order.orderCode}`
  );
  const body = encodeURIComponent(buildOrderShareMessage(order, lang));
  return `mailto:${clean}?subject=${subject}&body=${body}`;
}

export function resolveInvoiceNumber(
  order: Pick<ShopOrder | TrackedOrderSummary, 'orderCode' | 'invoiceNumber'>
): string {
  if (order.invoiceNumber?.trim()) {
    return order.invoiceNumber.trim();
  }
  return order.orderCode.replace(/^PV-/i, 'INV-');
}

export function formatInvoiceDate(isoString: string, lang: 'en' | 'fa'): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  if (lang === 'fa') {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export type ShopSortMode =
  | 'featured'
  | 'price-asc'
  | 'price-desc'
  | 'stock'
  | 'rating';

export function computeDiscountPercent(
  price: number,
  compareAt?: number
): number {
  if (
    typeof price !== 'number' ||
    typeof compareAt !== 'number' ||
    !Number.isFinite(price) ||
    !Number.isFinite(compareAt) ||
    price <= 0 ||
    compareAt <= price
  ) {
    return 0;
  }
  const pct = Math.round(((compareAt - price) / compareAt) * 100);
  return Math.min(95, Math.max(1, pct));
}

export function computeProductRatingSummary(
  reviews: ReadonlyArray<Pick<ShopProductReview, 'rating' | 'status'>>
): ProductRatingSummary {
  const breakdown: ProductRatingSummary['breakdown'] = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };
  let totalCount = 0;
  let sum = 0;
  for (const rev of reviews) {
    if (rev.status && rev.status !== 'approved') continue;
    const raw = Number(rev.rating);
    if (!Number.isFinite(raw)) continue;
    const star = Math.min(5, Math.max(1, Math.round(raw))) as 1 | 2 | 3 | 4 | 5;
    breakdown[star] += 1;
    totalCount += 1;
    sum += star;
  }
  return {
    averageRating: totalCount > 0 ? Math.round((sum / totalCount) * 10) / 10 : 0,
    totalCount,
    breakdown,
  };
}

export function sortShopProducts(
  products: ReadonlyArray<ShopProduct>,
  sortBy: ShopSortMode,
  currency: ShopCurrency,
  summaries: Readonly<Record<string, ProductRatingSummary>> = {}
): ShopProduct[] {
  const list = products.slice();
  list.sort((a, b) => {
    if (sortBy === 'price-asc') {
      const pa = currency === 'USD' ? a.priceUsd : a.priceToman;
      const pb = currency === 'USD' ? b.priceUsd : b.priceToman;
      return pa - pb;
    }
    if (sortBy === 'price-desc') {
      const pa = currency === 'USD' ? a.priceUsd : a.priceToman;
      const pb = currency === 'USD' ? b.priceUsd : b.priceToman;
      return pb - pa;
    }
    if (sortBy === 'stock') {
      return b.stockCount - a.stockCount || a.sortOrder - b.sortOrder;
    }
    if (sortBy === 'rating') {
      const sa = summaries[a.id];
      const sb = summaries[b.id];
      const avgDiff = (sb?.averageRating ?? 0) - (sa?.averageRating ?? 0);
      if (avgDiff !== 0) return avgDiff;
      const cntDiff = (sb?.totalCount ?? 0) - (sa?.totalCount ?? 0);
      if (cntDiff !== 0) return cntDiff;
      return (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || a.sortOrder - b.sortOrder;
    }
    return (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || a.sortOrder - b.sortOrder;
  });
  return list;
}

export function normalizeCouponCode(raw: string): string {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
}

export function computeCouponDiscount(
  coupon: ShopCoupon | null | undefined,
  subtotalToman: number,
  subtotalUsd: number,
  nowIso: string = new Date().toISOString()
): CouponValidationResult {
  const safeSubToman = Math.max(0, Math.round(Number.isFinite(subtotalToman) ? subtotalToman : 0));
  const safeSubUsd = Math.max(0, Math.round((Number.isFinite(subtotalUsd) ? subtotalUsd : 0) * 100) / 100);

  if (safeSubToman <= 0 && safeSubUsd <= 0) {
    return {
      valid: false,
      code: coupon?.code ?? '',
      discountToman: 0,
      discountUsd: 0,
      reason: 'empty_cart',
      messageEn: 'Your cart is empty.',
      messageFa: 'سبد خرید خالی است.',
    };
  }

  if (!coupon) {
    return {
      valid: false,
      code: '',
      discountToman: 0,
      discountUsd: 0,
      reason: 'not_found',
      messageEn: 'Promo code was not found.',
      messageFa: 'کد تخفیف یافت نشد.',
    };
  }

  const normalizedCode = normalizeCouponCode(coupon.code);

  if (!coupon.isActive) {
    return {
      valid: false,
      code: normalizedCode,
      discountToman: 0,
      discountUsd: 0,
      coupon,
      reason: 'inactive',
      messageEn: 'This promo code is currently inactive.',
      messageFa: 'این کد تخفیف در حال حاضر غیرفعال است.',
    };
  }

  if (coupon.expiresAt) {
    const expTime = new Date(coupon.expiresAt).getTime();
    const nowTime = new Date(nowIso).getTime();
    if (Number.isFinite(expTime) && Number.isFinite(nowTime) && expTime < nowTime) {
      return {
        valid: false,
        code: normalizedCode,
        discountToman: 0,
        discountUsd: 0,
        coupon,
        reason: 'expired',
        messageEn: 'This promo code has expired.',
        messageFa: 'مهلت استفاده از این کد تخفیف به پایان رسیده است.',
      };
    }
  }

  if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) {
    return {
      valid: false,
      code: normalizedCode,
      discountToman: 0,
      discountUsd: 0,
      coupon,
      reason: 'usage_limit',
      messageEn: 'This promo code has reached its usage limit.',
      messageFa: 'ظرفیت استفاده از این کد تخفیف تکمیل شده است.',
    };
  }

  if (coupon.minSubtotalToman > 0 && safeSubToman < coupon.minSubtotalToman) {
    return {
      valid: false,
      code: normalizedCode,
      discountToman: 0,
      discountUsd: 0,
      coupon,
      reason: 'min_subtotal',
      messageEn: `Minimum order of ${new Intl.NumberFormat('en-US').format(coupon.minSubtotalToman)} Toman required.`,
      messageFa: `حداقل مبلغ سبد خرید برای این کد ${new Intl.NumberFormat('fa-IR').format(coupon.minSubtotalToman)} تومان است.`,
    };
  }

  if (coupon.minSubtotalUsd > 0 && safeSubUsd < coupon.minSubtotalUsd) {
    return {
      valid: false,
      code: normalizedCode,
      discountToman: 0,
      discountUsd: 0,
      coupon,
      reason: 'min_subtotal',
      messageEn: `Minimum order of $${coupon.minSubtotalUsd} required.`,
      messageFa: `حداقل مبلغ سبد خرید برای این کد ${coupon.minSubtotalUsd} دلار است.`,
    };
  }

  let discountToman = 0;
  let discountUsd = 0;

  if (coupon.discountType === 'percent') {
    const pct = Math.min(100, Math.max(0, Number(coupon.discountValue) || 0));
    discountToman = Math.min(safeSubToman, Math.round((safeSubToman * pct) / 100));
    discountUsd = Math.min(safeSubUsd, Math.round(safeSubUsd * (pct / 100) * 100) / 100);
  } else if (coupon.discountType === 'fixed_toman') {
    const val = Math.max(0, Math.round(Number(coupon.discountValue) || 0));
    discountToman = Math.min(safeSubToman, val);
    discountUsd =
      safeSubToman > 0
        ? Math.min(
            safeSubUsd,
            Math.round((discountToman / safeSubToman) * safeSubUsd * 100) / 100
          )
        : 0;
  } else if (coupon.discountType === 'fixed_usd') {
    const val = Math.max(0, Math.round((Number(coupon.discountValue) || 0) * 100) / 100);
    discountUsd = Math.min(safeSubUsd, val);
    discountToman =
      safeSubUsd > 0
        ? Math.min(safeSubToman, Math.round((discountUsd / safeSubUsd) * safeSubToman))
        : 0;
  }

  return {
    valid: true,
    code: normalizedCode,
    discountToman,
    discountUsd,
    coupon,
  };
}

export function computeShopAnalytics(
  products: ReadonlyArray<ShopProduct>,
  orders: ReadonlyArray<ShopOrder>,
  customers: ReadonlyArray<Pick<ShopCustomerProfile | AdminCustomerSummary, 'id' | 'emailVerified'>>,
  reviews: ReadonlyArray<Pick<ShopProductReview, 'status'>>
): ShopAdminAnalytics {
  const statusBreakdown: Record<OrderStatus, number> = {
    pending: 0,
    confirmed: 0,
    processing: 0,
    shipped: 0,
    delivered: 0,
    cancelled: 0,
  };

  let totalRevenueToman = 0;
  let totalRevenueUsd = 0;
  let verifiedRevenueToman = 0;
  let verifiedRevenueUsd = 0;
  let pendingPaymentOrders = 0;
  let activeOrders = 0;

  const productStats = new Map<
    string,
    {
      productId: string;
      sku: string;
      titleEn: string;
      titleFa: string;
      unitsSold: number;
      revenueToman: number;
      revenueUsd: number;
    }
  >();

  for (const order of orders) {
    statusBreakdown[order.status] = (statusBreakdown[order.status] ?? 0) + 1;
    if (order.status === 'cancelled') continue;

    activeOrders += 1;
    totalRevenueToman += order.totalToman;
    totalRevenueUsd = Math.round((totalRevenueUsd + order.totalUsd) * 100) / 100;

    if (order.paymentStatus === 'verified') {
      verifiedRevenueToman += order.totalToman;
      verifiedRevenueUsd = Math.round((verifiedRevenueUsd + order.totalUsd) * 100) / 100;
    } else if (order.paymentStatus === 'unpaid' || order.paymentStatus === 'submitted') {
      pendingPaymentOrders += 1;
    }

    for (const item of order.items) {
      const existing = productStats.get(item.productId) ?? {
        productId: item.productId,
        sku: item.sku,
        titleEn: item.titleEn,
        titleFa: item.titleFa,
        unitsSold: 0,
        revenueToman: 0,
        revenueUsd: 0,
      };
      existing.unitsSold += item.quantity;
      existing.revenueToman += item.unitPriceToman * item.quantity;
      existing.revenueUsd =
        Math.round((existing.revenueUsd + item.unitPriceUsd * item.quantity) * 100) / 100;
      productStats.set(item.productId, existing);
    }
  }

  const topProducts = Array.from(productStats.values())
    .sort((a, b) => b.unitsSold - a.unitsSold || b.revenueToman - a.revenueToman)
    .slice(0, 6);

  const lowStockProducts = products.filter(
    (p) => p.isPublic && p.stockCount > 0 && p.stockCount <= 5
  );
  const outOfStockProducts = products.filter((p) => p.stockCount <= 0);

  let verifiedCustomers = 0;
  for (const cust of customers) {
    if (cust.emailVerified) verifiedCustomers += 1;
  }

  let approvedReviewsCount = 0;
  let pendingReviewsCount = 0;
  for (const rev of reviews) {
    if (rev.status === 'pending') pendingReviewsCount += 1;
    else if (!rev.status || rev.status === 'approved') approvedReviewsCount += 1;
  }

  return {
    totalRevenueToman,
    totalRevenueUsd,
    verifiedRevenueToman,
    verifiedRevenueUsd,
    totalOrders: orders.length,
    activeOrders,
    pendingPaymentOrders,
    shippedOrders: statusBreakdown.shipped,
    deliveredOrders: statusBreakdown.delivered,
    cancelledOrders: statusBreakdown.cancelled,
    statusBreakdown,
    topProducts,
    lowStockProducts,
    outOfStockProducts,
    totalCustomers: customers.length,
    verifiedCustomers,
    approvedReviewsCount,
    pendingReviewsCount,
  };
}

export function escapeCsvCell(raw: unknown): string {
  const str = raw == null ? '' : String(raw).replace(/\r\n|\r|\n/g, ' ');
  const needsFormulaGuard = /^[=+\-@\t\r]/.test(str.trimStart()) || /^[=+\-@\t\r]/.test(str);
  const safe = needsFormulaGuard ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildOrdersCsv(orders: ReadonlyArray<ShopOrder>): string {
  const headers = [
    'Order Code',
    'Status',
    'Payment Status',
    'Payment Method',
    'Shipping Method',
    'Tracking Code',
    'Customer Name',
    'Email',
    'Phone',
    'City',
    'Postal Code',
    'Address',
    'Coupon Code',
    'Discount Toman',
    'Discount USD',
    'Subtotal Toman',
    'Shipping Toman',
    'Total Toman',
    'Total USD',
    'Currency',
    'Items',
    'Created At',
  ];
  const rows = orders.map((order) => [
    order.orderCode,
    order.status,
    order.paymentStatus ?? 'unpaid',
    order.paymentMethod,
    order.shippingMethod,
    order.trackingCode ?? '',
    order.customerName,
    order.email,
    order.phone,
    order.city,
    order.postalCode,
    order.address,
    order.couponCode ?? '',
    order.discountToman ?? 0,
    order.discountUsd ?? 0,
    order.subtotalToman,
    order.shippingToman,
    order.totalToman,
    order.totalUsd,
    order.currency,
    order.items.map((it) => `${it.titleEn} x${it.quantity}`).join(' | '),
    order.createdAt,
  ]);
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return `\uFEFF${lines.join('\n')}`;
}

export function buildProductsCsv(products: ReadonlyArray<ShopProduct>): string {
  const headers = [
    'ID',
    'SKU',
    'Category',
    'Title EN',
    'Title FA',
    'Price Toman',
    'Price USD',
    'Compare At Toman',
    'Compare At USD',
    'Stock Count',
    'Public',
    'Featured',
    'Sort Order',
  ];
  const rows = products.map((p) => [
    p.id,
    p.sku,
    p.category,
    p.titleEn,
    p.titleFa,
    p.priceToman,
    p.priceUsd,
    p.compareAtToman ?? 0,
    p.compareAtUsd ?? 0,
    p.stockCount,
    p.isPublic ? 'yes' : 'no',
    p.featured ? 'yes' : 'no',
    p.sortOrder,
  ]);
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return `\uFEFF${lines.join('\n')}`;
}


