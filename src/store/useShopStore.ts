import { create } from 'zustand';
import { DEFAULT_SHOP_PRODUCTS } from '../data/shopDefaults';
import { clampQuantityForStock, makeCartKey } from '../shop/shopLogic';
import {
  applySummaryToShopOrder,
  mergeOrderIntoList,
  mergeUpsertedProduct,
  reconcileCartWithProducts,
  removeOrderById,
  removeProductById,
  shopOrderToTrackedSummary,
} from '../shop/shopLiveSync';
import { ShopRealtimeClient } from '../shop/shopRealtimeClient';
import type {
  AdminCustomerSummary,
  CartItem,
  CheckoutFormInput,
  CouponValidationResult,
  OrderStatus,
  PaymentStatus,
  ProductRatingSummary,
  ShippingMethod,
  ShopCoupon,
  ShopCouponDiscountType,
  ShopCurrency,
  ShopOrder,
  ShopPaymentInstructions,
  ShopProduct,
  ShopProductReview,
  ShopReviewStatus,
  TrackedOrderSummary,
} from '../shop/shopTypes';
import { useCustomerStore } from './useCustomerStore';
import {
  getBootstrapPromise,
  registerBootstrapShopConsumer,
  useSiteSettingsStore,
} from './useSiteSettingsStore';

const CART_STORAGE_KEY = 'pv-shop-cart-v1';
const CURRENCY_STORAGE_KEY = 'pv-shop-currency-v1';
const PRODUCTS_CACHE_KEY = 'pv-shop-products-cache-v1';
const WISHLIST_STORAGE_KEY = 'pv-shop-wishlist-v1';
const RECENTLY_VIEWED_STORAGE_KEY = 'pv-shop-recent-v1';

function readStoredIdList(key: string, maxLen = 24): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(
        parsed
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .slice(0, maxLen)
      )
    );
  } catch {
    return [];
  }
}

function writeStoredIdList(key: string, ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // Ignore storage quota restrictions
  }
}

function readCachedProducts(): ShopProduct[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PRODUCTS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) && parsed.length > 0
      ? (parsed as ShopProduct[])
      : null;
  } catch {
    return null;
  }
}

function writeCachedProducts(products: ShopProduct[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PRODUCTS_CACHE_KEY, JSON.stringify(products));
  } catch {
    // Ignore storage quota restrictions
  }
}

export type ShopDrawerMode = 'cart' | 'checkout' | 'receipt' | 'track';

function readStoredCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x): x is CartItem =>
          Boolean(
            x &&
              typeof x === 'object' &&
              typeof (x as CartItem).productId === 'string' &&
              typeof (x as CartItem).quantity === 'number'
          )
      )
      .map((x) => ({
        productId: x.productId,
        variantId: typeof x.variantId === 'string' ? x.variantId : undefined,
        quantity: Math.max(1, Math.min(50, Math.floor(x.quantity))),
      }))
      .slice(0, 30);
  } catch {
    return [];
  }
}

function writeStoredCart(cart: CartItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  } catch {
    // Ignore storage restriction
  }
}

function readStoredCurrency(): ShopCurrency {
  if (typeof window === 'undefined') return 'TOMAN';
  try {
    const saved = window.localStorage.getItem(CURRENCY_STORAGE_KEY);
    if (saved === 'USD' || saved === 'TOMAN') return saved;
    const lang = window.localStorage.getItem('pv-lang');
    return lang === 'fa' ? 'TOMAN' : 'USD';
  } catch {
    return 'TOMAN';
  }
}

function writeStoredCurrency(currency: ShopCurrency): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, currency);
  } catch {
    // Ignore storage restriction
  }
}

async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function authHeaders(token: string | null): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

interface ShopState {
  products: ShopProduct[];
  productsLoaded: boolean;
  productsBusy: boolean;

  currency: ShopCurrency;
  cart: CartItem[];
  shippingMethod: ShippingMethod;

  drawerOpen: boolean;
  drawerMode: ShopDrawerMode;
  paymentPortalOpen: boolean;
  invoiceModalOpen: boolean;
  invoiceOrder: ShopOrder | TrackedOrderSummary | null;
  selectedProductId: string | null;

  lastOrder: ShopOrder | null;
  lastOrderPhone: string;
  checkoutBusy: boolean;
  checkoutError: string | null;

  trackedOrder: TrackedOrderSummary | null;
  trackedPhoneInput: string;
  trackBusy: boolean;
  trackError: string | null;

  paymentProofBusy: boolean;
  paymentProofError: string | null;
  orderMessageBusy: boolean;
  orderMessageError: string | null;

  orders: ShopOrder[];
  ordersLoaded: boolean;
  ordersBusy: boolean;
  adminError: string | null;
  lastInvoiceEmailSent: boolean;
  lastCustomerEmailSent: boolean;
  lastOrderEmailSent: boolean | null;
  lastCustomerEmailError: string | null;
  lastCustomerEmailDetail: string | null;
  paymentInstructions: ShopPaymentInstructions | null;

  wishlistIds: string[];
  recentlyViewedIds: string[];
  reviewsByProduct: Record<string, ShopProductReview[]>;
  ratingSummaries: Record<string, ProductRatingSummary>;
  reviewsLoaded: boolean;
  reviewsBusy: boolean;
  adminReviews: ShopProductReview[];
  adminReviewsBusy: boolean;
  coupons: ShopCoupon[];
  couponsBusy: boolean;
  customers: AdminCustomerSummary[];
  customersBusy: boolean;

  setCurrency: (currency: ShopCurrency) => void;
  setShippingMethod: (method: ShippingMethod) => void;
  openDrawer: (mode?: ShopDrawerMode) => void;
  closeDrawer: () => void;
  setDrawerMode: (mode: ShopDrawerMode) => void;
  openPaymentPortal: () => void;
  closePaymentPortal: () => void;
  openInvoiceModal: (order?: ShopOrder | TrackedOrderSummary) => void;
  closeInvoiceModal: () => void;
  openProductModal: (productId: string) => void;
  closeProductModal: () => void;

  addToCart: (productId: string, variantId?: string, qty?: number) => void;
  updateCartQty: (productId: string, variantId: string | undefined, qty: number) => void;
  removeFromCart: (productId: string, variantId: string | undefined) => void;
  clearCart: () => void;

  loadProducts: (asAdmin?: boolean) => Promise<void>;
  saveProduct: (product: ShopProduct) => Promise<boolean>;
  deleteProduct: (id: string) => Promise<boolean>;
  resetDefaultProducts: () => Promise<boolean>;
  batchUpdateProducts: (
    ids: string[],
    action: 'publish' | 'hide' | 'stock_add' | 'delete',
    delta?: number
  ) => Promise<boolean>;

  sendCheckoutEmailOtp: (
    email: string,
    isFa?: boolean
  ) => Promise<{
    ok: boolean;
    challengeToken?: string;
    cooldownSeconds?: number;
    error?: string;
  }>;
  verifyCheckoutEmailOtp: (
    email: string,
    code: string,
    challengeToken: string,
    isFa?: boolean
  ) => Promise<{
    ok: boolean;
    verificationToken?: string;
    error?: string;
  }>;
  submitOrder: (form: CheckoutFormInput, isFa?: boolean) => Promise<ShopOrder | null>;
  trackOrder: (orderCode: string, phone: string, isFa?: boolean) => Promise<boolean>;
  submitPaymentProof: (
    orderCode: string,
    phone: string,
    paymentRef: string,
    isFa?: boolean,
    receiptImageDataUrl?: string
  ) => Promise<boolean>;
  sendCustomerOrderMessage: (
    orderCode: string,
    phone: string,
    message: string,
    isFa?: boolean
  ) => Promise<boolean>;

  loadOrders: () => Promise<void>;
  updateOrderStatus: (
    id: string,
    status: OrderStatus,
    adminNote: string,
    restoreStockOnCancel?: boolean,
    paymentStatus?: PaymentStatus,
    trackingCode?: string
  ) => Promise<boolean>;
  sendAdminOrderMessage: (orderId: string, message: string) => Promise<boolean>;
  resendOrderEmail: (
    id: string,
    kind?: 'auto' | 'confirmation' | 'invoice'
  ) => Promise<{
    ok: boolean;
    sent: boolean;
    kind?: string;
    channel?: string | null;
    error?: string;
    detail?: string | null;
  }>;
  deleteOrder: (id: string) => Promise<boolean>;

  applyLiveProductUpsert: (product: ShopProduct) => void;
  applyLiveProductDelete: (productId: string) => void;
  applyLiveProductsSync: (products: ShopProduct[]) => void;
  applyLivePaymentInstructions: (instructions: ShopPaymentInstructions | null) => void;
  applyLiveOrderCreated: (order: ShopOrder) => void;
  applyLiveOrderUpdated: (order: ShopOrder) => void;
  applyLiveTrackedOrderSummary: (summary: TrackedOrderSummary) => void;
  applyLiveOrderDeleted: (orderId: string, orderCode?: string) => void;
  applyCrossTabCart: (cart: CartItem[]) => void;
  applyCrossTabCurrency: (currency: ShopCurrency) => void;
  refreshTrackedOrdersSilently: () => Promise<void>;

  toggleWishlist: (productId: string) => void;
  recordRecentlyViewed: (productId: string) => void;
  loadReviews: (productId?: string) => Promise<void>;
  submitReview: (
    input: {
      productId: string;
      rating: number;
      authorName: string;
      title?: string;
      comment: string;
      orderCode?: string;
      phone?: string;
    },
    isFa?: boolean
  ) => Promise<{
    ok: boolean;
    status?: string;
    verifiedPurchase?: boolean;
    error?: string;
  }>;
  loadAdminReviews: (productId?: string) => Promise<void>;
  createAdminReview: (input: {
    productId: string;
    rating: number;
    authorName: string;
    title?: string;
    comment: string;
    verifiedPurchase?: boolean;
    status?: ShopReviewStatus;
    adminReply?: string;
  }) => Promise<boolean>;
  moderateReview: (
    id: string,
    patch: Partial<
      Pick<
        ShopProductReview,
        'status' | 'adminReply' | 'rating' | 'title' | 'comment' | 'verifiedPurchase'
      >
    >
  ) => Promise<boolean>;
  deleteReview: (id: string) => Promise<boolean>;
  applyLiveReviewUpdated: (
    productId: string,
    summary?: ProductRatingSummary
  ) => void;

  validateCoupon: (
    code: string,
    subtotalToman: number,
    subtotalUsd: number,
    isFa?: boolean
  ) => Promise<CouponValidationResult>;
  loadAdminCoupons: () => Promise<void>;
  saveCoupon: (input: {
    id?: string;
    code: string;
    descriptionEn?: string;
    descriptionFa?: string;
    discountType: ShopCouponDiscountType;
    discountValue: number;
    minSubtotalToman?: number;
    minSubtotalUsd?: number;
    maxUses?: number;
    expiresAt?: string | null;
    isActive?: boolean;
  }) => Promise<boolean>;
  deleteCoupon: (id: string) => Promise<boolean>;

  loadAdminCustomers: () => Promise<void>;
  toggleCustomerActive: (id: string, isActive: boolean) => Promise<boolean>;
}

let shopInitialized = false;
let realtimeClient: ShopRealtimeClient | null = null;
const initialCachedProducts = readCachedProducts();

export const useShopStore = create<ShopState>((set, get) => ({
  products: initialCachedProducts ?? DEFAULT_SHOP_PRODUCTS,
  productsLoaded: false,
  productsBusy: false,

  currency: readStoredCurrency(),
  cart: readStoredCart(),
  shippingMethod: 'post',

  drawerOpen: false,
  drawerMode: 'cart',
  paymentPortalOpen: false,
  invoiceModalOpen: false,
  invoiceOrder: null,
  selectedProductId: null,

  lastOrder: null,
  lastOrderPhone: '',
  checkoutBusy: false,
  checkoutError: null,

  trackedOrder: null,
  trackedPhoneInput: '',
  trackBusy: false,
  trackError: null,

  paymentProofBusy: false,
  paymentProofError: null,
  orderMessageBusy: false,
  orderMessageError: null,

  orders: [],
  ordersLoaded: false,
  ordersBusy: false,
  adminError: null,
  lastInvoiceEmailSent: false,
  lastCustomerEmailSent: false,
  lastOrderEmailSent: null,
  lastCustomerEmailError: null,
  lastCustomerEmailDetail: null,
  paymentInstructions: null,

  wishlistIds: readStoredIdList(WISHLIST_STORAGE_KEY, 40),
  recentlyViewedIds: readStoredIdList(RECENTLY_VIEWED_STORAGE_KEY, 8),
  reviewsByProduct: {},
  ratingSummaries: {},
  reviewsLoaded: false,
  reviewsBusy: false,
  adminReviews: [],
  adminReviewsBusy: false,
  coupons: [],
  couponsBusy: false,
  customers: [],
  customersBusy: false,

  setCurrency: (currency) => {
    writeStoredCurrency(currency);
    set({ currency });
    realtimeClient?.broadcastCurrency(currency);
  },
  setShippingMethod: (shippingMethod) => set({ shippingMethod }),
  openDrawer: (mode = 'cart') =>
    set({ drawerOpen: true, drawerMode: mode, checkoutError: null, trackError: null }),
  closeDrawer: () => set({ drawerOpen: false, checkoutError: null, trackError: null }),
  setDrawerMode: (drawerMode) =>
    set({ drawerMode, checkoutError: null, trackError: null }),
  openPaymentPortal: () =>
    set({ paymentPortalOpen: true, drawerOpen: false, paymentProofError: null }),
  closePaymentPortal: () => set({ paymentPortalOpen: false }),
  openInvoiceModal: (order) =>
    set({ invoiceModalOpen: true, invoiceOrder: order ?? null }),
  closeInvoiceModal: () => set({ invoiceModalOpen: false, invoiceOrder: null }),
  openProductModal: (productId) => {
    get().recordRecentlyViewed(productId);
    set({ selectedProductId: productId });
  },
  closeProductModal: () => set({ selectedProductId: null }),

  addToCart: (productId, variantId, qty = 1) => {
    const product = get().products.find((p) => p.id === productId);
    if (!product || !product.isPublic || product.stockCount <= 0) return;

    const resolvedVariantId =
      variantId ?? (product.variants.length > 0 ? product.variants[0].id : undefined);
    const key = makeCartKey(productId, resolvedVariantId);

    const current = [...get().cart];
    const existingIdx = current.findIndex(
      (c) => makeCartKey(c.productId, c.variantId) === key
    );

    const alreadyInCartSameProduct = current
      .filter((c) => c.productId === productId)
      .reduce((sum, c) => sum + c.quantity, 0);
    const remainingStock = Math.max(0, product.stockCount - alreadyInCartSameProduct);
    const addQty = clampQuantityForStock(qty, remainingStock);
    if (addQty <= 0) return;

    if (existingIdx >= 0) {
      current[existingIdx] = {
        ...current[existingIdx],
        quantity: current[existingIdx].quantity + addQty,
      };
    } else {
      current.push({
        productId,
        variantId: resolvedVariantId,
        quantity: addQty,
      });
    }

    writeStoredCart(current);
    set({ cart: current });
    realtimeClient?.broadcastCart(current);
  },

  updateCartQty: (productId, variantId, qty) => {
    const product = get().products.find((p) => p.id === productId);
    const key = makeCartKey(productId, variantId);
    const current = [...get().cart];
    const idx = current.findIndex((c) => makeCartKey(c.productId, c.variantId) === key);
    if (idx < 0) return;

    if (qty <= 0 || !product || product.stockCount <= 0) {
      current.splice(idx, 1);
    } else {
      const otherVariantQty = current
        .filter((c, i) => i !== idx && c.productId === productId)
        .reduce((sum, c) => sum + c.quantity, 0);
      const maxAllowed = Math.max(0, product.stockCount - otherVariantQty);
      const clamped = clampQuantityForStock(qty, maxAllowed);
      if (clamped <= 0) {
        current.splice(idx, 1);
      } else {
        current[idx] = { ...current[idx], quantity: clamped };
      }
    }

    writeStoredCart(current);
    set({ cart: current });
    realtimeClient?.broadcastCart(current);
  },

  removeFromCart: (productId, variantId) => {
    const key = makeCartKey(productId, variantId);
    const next = get().cart.filter(
      (c) => makeCartKey(c.productId, c.variantId) !== key
    );
    writeStoredCart(next);
    set({ cart: next });
    realtimeClient?.broadcastCart(next);
  },

  clearCart: () => {
    writeStoredCart([]);
    set({ cart: [] });
    realtimeClient?.broadcastCart([]);
  },

  loadProducts: async (asAdmin = false) => {
    try {
      const token = asAdmin ? useSiteSettingsStore.getState().sessionToken : null;
      const res = await fetch('/api/shop/products', {
        cache: 'no-store',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await parseJsonSafe<{ products?: ShopProduct[] }>(res);
      if (res.ok && Array.isArray(data?.products)) {
        const publicSlice = data.products.filter((p) => p.isPublic);
        writeCachedProducts(publicSlice);
        const reconciled = reconcileCartWithProducts(get().cart, data.products);
        if (reconciled.changed) {
          writeStoredCart(reconciled.cart);
        }
        set({
          products: data.products,
          productsLoaded: true,
          ...(reconciled.changed ? { cart: reconciled.cart } : {}),
        });
      } else {
        set({ productsLoaded: true });
      }
    } catch {
      set({ productsLoaded: true });
    }
  },

  saveProduct: async (product) => {
    const token = useSiteSettingsStore.getState().sessionToken;
    if (!token) {
      set({ adminError: 'Admin sign-in required.' });
      return false;
    }
    set({ productsBusy: true, adminError: null });
    try {
      const res = await fetch(`/api/shop/products/${encodeURIComponent(product.id)}`, {
        method: 'PUT',
        headers: authHeaders(token),
        body: JSON.stringify(product),
      });
      const data = await parseJsonSafe<{ product?: ShopProduct; error?: string }>(res);
      if (!res.ok || !data?.product) {
        set({
          productsBusy: false,
          adminError: data?.error ?? 'Could not save product.',
        });
        return false;
      }
      set((state) => {
        const exists = state.products.some((p) => p.id === data.product!.id);
        const nextProducts = exists
          ? state.products.map((p) => (p.id === data.product!.id ? data.product! : p))
          : [...state.products, data.product!];
        nextProducts.sort((a, b) => a.sortOrder - b.sortOrder);
        return { products: nextProducts, productsBusy: false };
      });
      return true;
    } catch {
      set({ productsBusy: false, adminError: 'Network error while saving product.' });
      return false;
    }
  },

  deleteProduct: async (id) => {
    const token = useSiteSettingsStore.getState().sessionToken;
    if (!token) {
      set({ adminError: 'Admin sign-in required.' });
      return false;
    }
    set({ productsBusy: true, adminError: null });
    try {
      const res = await fetch(`/api/shop/products/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders(token),
      });
      if (!res.ok) {
        const data = await parseJsonSafe<{ error?: string }>(res);
        set({
          productsBusy: false,
          adminError: data?.error ?? 'Could not delete product.',
        });
        return false;
      }
      set((state) => ({
        products: state.products.filter((p) => p.id !== id),
        productsBusy: false,
      }));
      return true;
    } catch {
      set({ productsBusy: false, adminError: 'Network error while deleting product.' });
      return false;
    }
  },

  resetDefaultProducts: async () => {
    const token = useSiteSettingsStore.getState().sessionToken;
    if (!token) return false;
    set({ productsBusy: true, adminError: null });
    try {
      const res = await fetch('/api/shop/products/reset', {
        method: 'POST',
        headers: authHeaders(token),
      });
      const data = await parseJsonSafe<{ products?: ShopProduct[]; error?: string }>(res);
      if (!res.ok || !Array.isArray(data?.products)) {
        set({
          productsBusy: false,
          adminError: data?.error ?? 'Could not reset store catalog.',
        });
        return false;
      }
      set({ products: data.products, productsBusy: false });
      return true;
    } catch {
      set({ productsBusy: false, adminError: 'Network error while resetting catalog.' });
      return false;
    }
  },

  sendCheckoutEmailOtp: async (email, isFa = false) => {
    try {
      const res = await fetch('/api/shop/email-otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await parseJsonSafe<{
        ok?: boolean;
        challengeToken?: string;
        cooldownSeconds?: number;
        retryAfterSeconds?: number;
        errorCode?: string;
        error?: string;
      }>(res);
      if (!res.ok || !data?.ok || !data.challengeToken) {
        let errorMsg = data?.error;
        if (data?.errorCode === 'cooldown_active') {
          const secs = data.retryAfterSeconds ?? 45;
          errorMsg = isFa
            ? `لطفاً ${secs} ثانیه صبر کنید و سپس دوباره درخواست کد دهید.`
            : `Please wait ${secs} seconds before requesting another code.`;
        } else if (data?.errorCode === 'rate_limited') {
          errorMsg = isFa
            ? 'تعداد درخواست‌های کد تأیید بیش از حد مجاز است. لطفاً چند دقیقه بعد تلاش کنید.'
            : 'Too many code requests. Please try again in a few minutes.';
        } else if (data?.errorCode === 'invalid_email') {
          errorMsg = isFa
            ? 'فرمت ایمیل معتبر نیست.'
            : 'Please enter a valid email address.';
        } else if (res.status === 503 || data?.errorCode === 'email_delivery_failed' || data?.errorCode === 'no_email_provider_configured') {
          errorMsg = isFa
            ? 'ارسال ایمیل کد ورود انجام نشد. لطفاً تنظیمات سرویس ایمیل فروشگاه را بررسی کنید یا دقایقی بعد دوباره تلاش کنید.'
            : 'Could not deliver the verification email right now. Please check email server settings or try again shortly.';
        }
        return {
          ok: false,
          cooldownSeconds: data?.retryAfterSeconds,
          error:
            errorMsg ??
            (isFa ? 'ارسال کد تأیید ایمیل ناموفق بود.' : 'Could not send verification code.'),
        };
      }
      return {
        ok: true,
        challengeToken: data.challengeToken,
        cooldownSeconds: data.cooldownSeconds ?? 45,
      };
    } catch {
      return {
        ok: false,
        error: isFa
          ? 'خطای ارتباط با سرور هنگام ارسال کد تأیید ایمیل.'
          : 'Network error while sending verification code.',
      };
    }
  },

  verifyCheckoutEmailOtp: async (email, code, challengeToken, isFa = false) => {
    try {
      const res = await fetch('/api/shop/email-otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          code: code.trim(),
          challengeToken,
        }),
      });
      const data = await parseJsonSafe<{
        ok?: boolean;
        verificationToken?: string;
        errorCode?: string;
        error?: string;
      }>(res);
      if (!res.ok || !data?.ok || !data.verificationToken) {
        let errorMsg = data?.error;
        if (data?.errorCode === 'incorrect_code') {
          errorMsg = isFa
            ? 'کد واردشده اشتباه است. لطفاً کد ۶ رقمی داخل ایمیل را دقیق وارد کنید.'
            : 'Incorrect verification code. Please check your inbox and try again.';
        } else if (data?.errorCode === 'code_expired') {
          errorMsg = isFa
            ? 'اعتبار این کد تمام شده است. لطفاً کد جدید درخواست کنید.'
            : 'This verification code has expired. Please request a new code.';
        } else if (data?.errorCode === 'too_many_attempts') {
          errorMsg = isFa
            ? 'تعداد تلاش‌های ناموفق زیاد بود. لطفاً کد جدید دریافت کنید.'
            : 'Too many failed attempts. Please request a new verification code.';
        } else if (data?.errorCode === 'email_mismatch') {
          errorMsg = isFa
            ? 'ایمیل تغییر کرده است. لطفاً برای ایمیل جدید کد تأیید بگیرید.'
            : 'Email address changed. Please request a code for the current email.';
        }
        return {
          ok: false,
          error:
            errorMsg ??
            (isFa ? 'تأیید کد ایمیل ناموفق بود.' : 'Could not verify the email code.'),
        };
      }
      return {
        ok: true,
        verificationToken: data.verificationToken,
      };
    } catch {
      return {
        ok: false,
        error: isFa
          ? 'خطای ارتباط با سرور هنگام بررسی کد تأیید.'
          : 'Network error while verifying code.',
      };
    }
  },

  submitOrder: async (form, isFa = false) => {
    const cart = get().cart;
    if (cart.length === 0) return null;

    set({ checkoutBusy: true, checkoutError: null });
    try {
      const custToken = useCustomerStore.getState().token;
      const res = await fetch('/api/shop/orders', {
        method: 'POST',
        headers: authHeaders(custToken),
        body: JSON.stringify({
          items: cart,
          currency: get().currency,
          ...form,
        }),
      });
      const data = await parseJsonSafe<{
        order?: ShopOrder;
        customerEmailSent?: boolean;
        customerEmailError?: string | null;
        customerEmailDetail?: string | null;
        paymentInstructions?: ShopPaymentInstructions;
        errorCode?: string;
        error?: string;
      }>(res);
      if (!res.ok || !data?.order) {
        const localizedError =
          data?.errorCode === 'email_not_verified'
            ? isFa
              ? 'لطفاً ابتدا ایمیل خود را با کد ۶ رقمی ارسال‌شده تأیید کنید تا بتوانید ادامه دهید.'
              : 'Please verify your email with the 6-digit code sent to your inbox before placing your order.'
            : data?.error ??
              (isFa ? 'ثبت سفارش انجام نشد. لطفاً دوباره تلاش کنید.' : 'Could not place order.');
        set({
          checkoutBusy: false,
          checkoutError: localizedError,
        });
        void get().loadProducts(useSiteSettingsStore.getState().isAdmin);
        return null;
      }

      writeStoredCart([]);
      realtimeClient?.broadcastCart([]);
      const shouldOpenCardPortal = data.order.paymentMethod !== 'cod';
      set({
        cart: [],
        lastOrder: data.order,
        lastOrderPhone: form.phone,
        paymentInstructions: data.paymentInstructions ?? get().paymentInstructions,
        lastOrderEmailSent: Boolean(data.customerEmailSent),
        lastCustomerEmailError: data.customerEmailError ?? null,
        lastCustomerEmailDetail: data.customerEmailDetail ?? null,
        drawerMode: 'receipt',
        drawerOpen: !shouldOpenCardPortal,
        paymentPortalOpen: shouldOpenCardPortal,
        checkoutBusy: false,
        checkoutError: null,
        paymentProofError: null,
        orderMessageError: null,
      });
      realtimeClient?.refreshScope();
      void get().loadProducts(useSiteSettingsStore.getState().isAdmin);
      if (custToken) {
        useCustomerStore.getState().syncOrderUpdate(data.order);
        void useCustomerStore.getState().refreshMe();
      }
      return data.order;
    } catch {
      set({
        checkoutBusy: false,
        checkoutError: isFa
          ? 'خطای ارتباط با سرور هنگام ثبت سفارش.'
          : 'Network error while submitting order.',
      });
      return null;
    }
  },

  trackOrder: async (orderCode, phone, isFa = false) => {
    set({
      trackBusy: true,
      trackError: null,
      trackedOrder: null,
      paymentProofError: null,
      orderMessageError: null,
    });
    try {
      const res = await fetch('/api/shop/orders/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderCode: orderCode.trim(), phone: phone.trim() }),
      });
      const data = await parseJsonSafe<{
        summary?: TrackedOrderSummary;
        paymentInstructions?: ShopPaymentInstructions;
        error?: string;
      }>(res);
      if (!res.ok || !data?.summary) {
        set({
          trackBusy: false,
          trackError:
            data?.error ??
            (isFa
              ? 'سفارشی با این کد رهگیری و شماره تماس یافت نشد.'
              : 'No matching order found for that code and phone number.'),
        });
        return false;
      }
      set({
        trackedOrder: data.summary,
        trackedPhoneInput: phone.trim(),
        paymentInstructions: data.paymentInstructions ?? get().paymentInstructions,
        trackBusy: false,
        trackError: null,
      });
      realtimeClient?.refreshScope();
      return true;
    } catch {
      set({
        trackBusy: false,
        trackError: isFa
          ? 'خطای ارتباط با سرور در استعلام سفارش.'
          : 'Could not reach server for order tracking.',
      });
      return false;
    }
  },

  submitPaymentProof: async (
    orderCode,
    phone,
    paymentRef,
    isFa = false,
    receiptImageDataUrl
  ) => {
    set({ paymentProofBusy: true, paymentProofError: null });
    try {
      const res = await fetch('/api/shop/orders/payment-proof', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderCode: orderCode.trim(),
          phone: phone.trim(),
          paymentRef: paymentRef.trim(),
          ...(receiptImageDataUrl ? { receiptImageDataUrl } : {}),
        }),
      });
      const data = await parseJsonSafe<{
        summary?: TrackedOrderSummary;
        paymentInstructions?: ShopPaymentInstructions;
        customerEmailSent?: boolean;
        customerEmailError?: string | null;
        customerEmailDetail?: string | null;
        error?: string;
      }>(res);
      if (!res.ok || !data?.summary) {
        set({
          paymentProofBusy: false,
          paymentProofError:
            data?.error ??
            (isFa ? 'ثبت شماره پیگیری پرداخت ناموفق بود.' : 'Could not submit payment reference.'),
        });
        return false;
      }
      const summary = data.summary;
      set((state) => ({
        paymentProofBusy: false,
        paymentProofError: null,
        paymentInstructions: data.paymentInstructions ?? state.paymentInstructions,
        lastCustomerEmailError: data.customerEmailError ?? null,
        lastCustomerEmailDetail: data.customerEmailDetail ?? null,
        lastOrder:
          state.lastOrder?.orderCode === summary.orderCode
            ? {
                ...state.lastOrder,
                status: summary.status,
                paymentStatus: summary.paymentStatus,
                paymentRef: summary.paymentRef,
                paymentSubmittedAt: summary.paymentSubmittedAt,
                receiptImageDataUrl: summary.receiptImageDataUrl,
                invoiceNumber: summary.invoiceNumber,
                invoiceIssuedAt: summary.invoiceIssuedAt,
                updatedAt: summary.updatedAt,
              }
            : state.lastOrder,
        trackedOrder:
          state.trackedOrder?.orderCode === summary.orderCode
            ? summary
            : state.trackedOrder,
      }));
      return true;
    } catch {
      set({
        paymentProofBusy: false,
        paymentProofError: isFa
          ? 'خطای شبکه هنگام ثبت رسید پرداخت.'
          : 'Network error submitting payment reference.',
      });
      return false;
    }
  },

  sendCustomerOrderMessage: async (orderCode, phone, message, isFa = false) => {
    set({ orderMessageBusy: true, orderMessageError: null });
    try {
      const res = await fetch('/api/shop/orders/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderCode: orderCode.trim(),
          phone: phone.trim(),
          message: message.trim(),
        }),
      });
      const data = await parseJsonSafe<{
        summary?: TrackedOrderSummary;
        error?: string;
      }>(res);
      if (!res.ok || !data?.summary) {
        set({
          orderMessageBusy: false,
          orderMessageError:
            data?.error ??
            (isFa ? 'ارسال پیام انجام نشد.' : 'Could not send message.'),
        });
        return false;
      }
      const summary = data.summary;
      set((state) => ({
        orderMessageBusy: false,
        orderMessageError: null,
        lastOrder:
          state.lastOrder?.orderCode === summary.orderCode
            ? {
                ...state.lastOrder,
                messages: summary.messages,
                updatedAt: summary.updatedAt,
              }
            : state.lastOrder,
        trackedOrder:
          state.trackedOrder?.orderCode === summary.orderCode
            ? summary
            : state.trackedOrder,
      }));
      return true;
    } catch {
      set({
        orderMessageBusy: false,
        orderMessageError: isFa
          ? 'خطای ارتباط با سرور هنگام ارسال پیام.'
          : 'Network error sending message.',
      });
      return false;
    }
  },

  loadOrders: async () => {
    const token = useSiteSettingsStore.getState().sessionToken;
    if (!token) return;
    set({ ordersBusy: true, adminError: null });
    try {
      const res = await fetch('/api/shop/orders', {
        headers: authHeaders(token),
      });
      const data = await parseJsonSafe<{ orders?: ShopOrder[]; error?: string }>(res);
      if (!res.ok || !Array.isArray(data?.orders)) {
        set({
          ordersBusy: false,
          ordersLoaded: true,
          adminError: data?.error ?? 'Could not load orders.',
        });
        return;
      }
      set({ orders: data.orders, ordersLoaded: true, ordersBusy: false });
    } catch {
      set({ ordersBusy: false, ordersLoaded: true });
    }
  },

  updateOrderStatus: async (
    id,
    status,
    adminNote,
    restoreStockOnCancel = true,
    paymentStatus,
    trackingCode
  ) => {
    const token = useSiteSettingsStore.getState().sessionToken;
    if (!token) return false;
    set({ ordersBusy: true, adminError: null });
    try {
      const res = await fetch(`/api/shop/orders/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: authHeaders(token),
        body: JSON.stringify({
          status,
          adminNote,
          restoreStockOnCancel,
          ...(paymentStatus ? { paymentStatus } : {}),
          ...(trackingCode !== undefined ? { trackingCode } : {}),
        }),
      });
      const data = await parseJsonSafe<{
        order?: ShopOrder;
        customerInvoiceEmailSent?: boolean;
        customerEmailSent?: boolean;
        customerEmailError?: string | null;
        customerEmailDetail?: string | null;
        error?: string;
      }>(res);
      if (!res.ok || !data?.order) {
        set({
          ordersBusy: false,
          adminError: data?.error ?? 'Failed to update order status.',
        });
        return false;
      }
      set((state) => ({
        orders: state.orders.map((o) => (o.id === id ? data.order! : o)),
        ordersBusy: false,
        lastInvoiceEmailSent: Boolean(data.customerInvoiceEmailSent),
        lastCustomerEmailSent: Boolean(
          data.customerEmailSent || data.customerInvoiceEmailSent
        ),
        lastCustomerEmailError: data.customerEmailError ?? null,
        lastCustomerEmailDetail: data.customerEmailDetail ?? null,
        lastOrder:
          state.lastOrder?.orderCode === data.order!.orderCode
            ? data.order!
            : state.lastOrder,
      }));
      void get().loadProducts(true);
      return true;
    } catch {
      set({ ordersBusy: false, adminError: 'Network error updating order.' });
      return false;
    }
  },

  sendAdminOrderMessage: async (orderId, message) => {
    const token = useSiteSettingsStore.getState().sessionToken;
    if (!token) return false;
    set({ ordersBusy: true, adminError: null });
    try {
      const res = await fetch(`/api/shop/orders/${encodeURIComponent(orderId)}/message`, {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify({ message: message.trim() }),
      });
      const data = await parseJsonSafe<{
        order?: ShopOrder;
        customerEmailSent?: boolean;
        customerEmailError?: string | null;
        customerEmailDetail?: string | null;
        error?: string;
      }>(res);
      if (!res.ok || !data?.order) {
        set({
          ordersBusy: false,
          adminError: data?.error ?? 'Failed to send reply.',
        });
        return false;
      }
      set((state) => ({
        orders: state.orders.map((o) => (o.id === orderId ? data.order! : o)),
        ordersBusy: false,
        lastCustomerEmailSent: Boolean(data.customerEmailSent),
        lastCustomerEmailError: data.customerEmailError ?? null,
        lastCustomerEmailDetail: data.customerEmailDetail ?? null,
      }));
      return true;
    } catch {
      set({ ordersBusy: false, adminError: 'Network error sending reply.' });
      return false;
    }
  },

  resendOrderEmail: async (id, kind = 'auto') => {
    const token = useSiteSettingsStore.getState().sessionToken;
    if (!token) {
      return { ok: false, sent: false, error: 'Admin sign-in required.' };
    }
    set({ ordersBusy: true, adminError: null });
    try {
      const res = await fetch(`/api/shop/orders/${encodeURIComponent(id)}/resend-email`, {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify({ kind }),
      });
      const data = await parseJsonSafe<{
        ok?: boolean;
        sent?: boolean;
        kind?: string;
        channel?: string | null;
        order?: ShopOrder;
        error?: string;
        customerEmailError?: string | null;
        customerEmailDetail?: string | null;
      }>(res);
      if (!res.ok) {
        const errCode = data?.customerEmailError ?? data?.error ?? 'email_delivery_failed';
        const errDetail = data?.customerEmailDetail ?? null;
        set({
          ordersBusy: false,
          lastCustomerEmailSent: false,
          lastCustomerEmailError: errCode,
          lastCustomerEmailDetail: errDetail,
          adminError: errCode,
        });
        return { ok: false, sent: false, error: errCode, detail: errDetail };
      }
      const sent = Boolean(data?.sent);
      const errCode = sent
        ? null
        : (data?.customerEmailError ?? data?.error ?? 'email_delivery_failed');
      const errDetail = sent ? null : (data?.customerEmailDetail ?? null);
      set((state) => ({
        ordersBusy: false,
        orders: data?.order
          ? state.orders.map((o) => (o.id === id ? data.order! : o))
          : state.orders,
        lastCustomerEmailSent: sent,
        lastCustomerEmailError: errCode,
        lastCustomerEmailDetail: errDetail,
      }));
      return {
        ok: true,
        sent,
        kind: data?.kind,
        channel: data?.channel ?? null,
        error: errCode ?? undefined,
        detail: errDetail,
      };
    } catch {
      set({
        ordersBusy: false,
        adminError: 'Network error sending order email.',
      });
      return { ok: false, sent: false, error: 'network_error', detail: null };
    }
  },

  deleteOrder: async (id) => {
    const token = useSiteSettingsStore.getState().sessionToken;
    if (!token) return false;
    set({ ordersBusy: true, adminError: null });
    try {
      const res = await fetch(`/api/shop/orders/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders(token),
      });
      if (!res.ok) {
        set({ ordersBusy: false, adminError: 'Failed to delete order.' });
        return false;
      }
      set((state) => ({
        orders: state.orders.filter((o) => o.id !== id),
        ordersBusy: false,
      }));
      return true;
    } catch {
      set({ ordersBusy: false, adminError: 'Network error deleting order.' });
      return false;
    }
  },

  applyLiveProductUpsert: (product) => {
    const isAdmin = useSiteSettingsStore.getState().isAdmin;
    set((state) => {
      const nextProducts = mergeUpsertedProduct(state.products, product, isAdmin);
      writeCachedProducts(nextProducts.filter((p) => p.isPublic));
      const reconciled = reconcileCartWithProducts(state.cart, nextProducts);
      if (reconciled.changed) {
        writeStoredCart(reconciled.cart);
      }
      return {
        products: nextProducts,
        productsLoaded: true,
        ...(reconciled.changed ? { cart: reconciled.cart } : {}),
      };
    });
  },

  applyLiveProductDelete: (productId) => {
    set((state) => {
      const nextProducts = removeProductById(state.products, productId);
      if (nextProducts === state.products) return state;
      writeCachedProducts(nextProducts.filter((p) => p.isPublic));
      const reconciled = reconcileCartWithProducts(state.cart, nextProducts);
      if (reconciled.changed) {
        writeStoredCart(reconciled.cart);
      }
      return {
        products: nextProducts,
        ...(reconciled.changed ? { cart: reconciled.cart } : {}),
      };
    });
  },

  applyLiveProductsSync: (incomingProducts) => {
    const isAdmin = useSiteSettingsStore.getState().isAdmin;
    const filtered = isAdmin
      ? incomingProducts
      : incomingProducts.filter((p) => p.isPublic);
    writeCachedProducts(filtered.filter((p) => p.isPublic));
    set((state) => {
      const reconciled = reconcileCartWithProducts(state.cart, filtered);
      if (reconciled.changed) {
        writeStoredCart(reconciled.cart);
      }
      return {
        products: filtered,
        productsLoaded: true,
        ...(reconciled.changed ? { cart: reconciled.cart } : {}),
      };
    });
  },

  applyLivePaymentInstructions: (instructions) => {
    if (!instructions) return;
    set({ paymentInstructions: instructions });
  },

  applyLiveOrderCreated: (order) => {
    set((state) => ({
      orders: mergeOrderIntoList(state.orders, order),
      ordersLoaded: true,
    }));
  },

  applyLiveOrderUpdated: (order) => {
    const summary = shopOrderToTrackedSummary(order);
    const codeUpper = order.orderCode.toUpperCase();
    set((state) => ({
      orders: mergeOrderIntoList(state.orders, order),
      lastOrder:
        state.lastOrder?.orderCode.toUpperCase() === codeUpper
          ? order
          : state.lastOrder,
      trackedOrder:
        state.trackedOrder?.orderCode.toUpperCase() === codeUpper
          ? summary
          : state.trackedOrder,
      invoiceOrder:
        state.invoiceOrder?.orderCode.toUpperCase() === codeUpper
          ? order
          : state.invoiceOrder,
    }));
  },

  applyLiveTrackedOrderSummary: (summary) => {
    const codeUpper = summary.orderCode.toUpperCase();
    set((state) => {
      const nextLastOrder = applySummaryToShopOrder(state.lastOrder, summary);
      const nextInvoiceOrder =
        state.invoiceOrder?.orderCode.toUpperCase() === codeUpper
          ? 'address' in state.invoiceOrder
            ? applySummaryToShopOrder(state.invoiceOrder, summary)
            : summary
          : state.invoiceOrder;
      return {
        lastOrder: nextLastOrder,
        trackedOrder:
          state.trackedOrder?.orderCode.toUpperCase() === codeUpper
            ? summary
            : state.trackedOrder,
        invoiceOrder: nextInvoiceOrder,
      };
    });
  },

  applyLiveOrderDeleted: (orderId, orderCode) => {
    const codeUpper = orderCode?.toUpperCase();
    set((state) => ({
      orders: removeOrderById(state.orders, orderId),
      trackedOrder:
        codeUpper && state.trackedOrder?.orderCode.toUpperCase() === codeUpper
          ? null
          : state.trackedOrder,
    }));
  },

  applyCrossTabCart: (incomingCart) => {
    const reconciled = reconcileCartWithProducts(incomingCart, get().products);
    set({ cart: reconciled.cart });
  },

  applyCrossTabCurrency: (currency) => {
    set({ currency });
  },

  refreshTrackedOrdersSilently: async () => {
    const state = get();
    const targets: Array<{ orderCode: string; phone: string }> = [];
    if (state.trackedOrder && state.trackedPhoneInput) {
      targets.push({
        orderCode: state.trackedOrder.orderCode,
        phone: state.trackedPhoneInput,
      });
    }
    if (state.lastOrder && (state.lastOrderPhone || state.lastOrder.phone)) {
      const codeUpper = state.lastOrder.orderCode.toUpperCase();
      if (!targets.some((t) => t.orderCode.toUpperCase() === codeUpper)) {
        targets.push({
          orderCode: state.lastOrder.orderCode,
          phone: state.lastOrderPhone || state.lastOrder.phone,
        });
      }
    }
    for (const target of targets) {
      try {
        const res = await fetch('/api/shop/orders/track', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(target),
        });
        const data = await parseJsonSafe<{
          summary?: TrackedOrderSummary;
          paymentInstructions?: ShopPaymentInstructions;
        }>(res);
        if (res.ok && data?.summary) {
          get().applyLiveTrackedOrderSummary(data.summary);
          if (data.paymentInstructions) {
            get().applyLivePaymentInstructions(data.paymentInstructions);
          }
        }
      } catch {
        // Ignore silent refresh failure
      }
    }
  },

  toggleWishlist: (productId) => {
    const current = get().wishlistIds;
    const exists = current.includes(productId);
    const next = exists
      ? current.filter((id) => id !== productId)
      : [productId, ...current].slice(0, 40);
    writeStoredIdList(WISHLIST_STORAGE_KEY, next);
    set({ wishlistIds: next });
  },

  recordRecentlyViewed: (productId) => {
    if (!productId) return;
    const current = get().recentlyViewedIds;
    const next = [productId, ...current.filter((id) => id !== productId)].slice(0, 8);
    writeStoredIdList(RECENTLY_VIEWED_STORAGE_KEY, next);
    set({ recentlyViewedIds: next });
  },

  loadReviews: async (productId) => {
    try {
      const url = productId
        ? `/api/shop/reviews?productId=${encodeURIComponent(productId)}`
        : '/api/shop/reviews';
      const res = await fetch(url, { cache: 'no-store' });
      const data = await parseJsonSafe<{
        reviews?: ShopProductReview[];
        summaries?: Record<string, ProductRatingSummary>;
      }>(res);
      if (!res.ok || !data) {
        set({ reviewsLoaded: true });
        return;
      }
      const list = Array.isArray(data.reviews) ? data.reviews : [];
      set((state) => {
        const nextByProduct = { ...state.reviewsByProduct };
        if (productId) {
          nextByProduct[productId] = list.filter((r) => r.productId === productId);
        } else {
          const grouped: Record<string, ShopProductReview[]> = {};
          for (const rev of list) {
            if (!grouped[rev.productId]) grouped[rev.productId] = [];
            grouped[rev.productId].push(rev);
          }
          for (const key of Object.keys(nextByProduct)) {
            delete nextByProduct[key];
          }
          Object.assign(nextByProduct, grouped);
        }
        return {
          reviewsByProduct: nextByProduct,
          ratingSummaries: productId
            ? { ...state.ratingSummaries, ...(data.summaries ?? {}) }
            : { ...(data.summaries ?? {}) },
          reviewsLoaded: true,
        };
      });
    } catch {
      set({ reviewsLoaded: true });
    }
  },

  submitReview: async (input, isFa = false) => {
    set({ reviewsBusy: true });
    try {
      const custToken = useCustomerStore.getState().token;
      const res = await fetch('/api/shop/reviews', {
        method: 'POST',
        headers: authHeaders(custToken),
        body: JSON.stringify(input),
      });
      const data = await parseJsonSafe<{
        ok?: boolean;
        status?: string;
        verifiedPurchase?: boolean;
        review?: ShopProductReview;
        summary?: ProductRatingSummary;
        error?: string;
      }>(res);
      if (!res.ok || !data?.ok) {
        set({ reviewsBusy: false });
        return {
          ok: false,
          error:
            data?.error ??
            (isFa ? 'ثبت نظر ناموفق بود. لطفاً دوباره تلاش کنید.' : 'Could not submit review.'),
        };
      }
      set((state) => {
        const nextByProduct = { ...state.reviewsByProduct };
        if (data.status === 'approved' && data.review) {
          const existing = nextByProduct[input.productId] ?? [];
          if (!existing.some((r) => r.id === data.review!.id)) {
            nextByProduct[input.productId] = [data.review, ...existing];
          }
        }
        return {
          reviewsBusy: false,
          reviewsByProduct: nextByProduct,
          ratingSummaries: data.summary
            ? { ...state.ratingSummaries, [input.productId]: data.summary }
            : state.ratingSummaries,
        };
      });
      if (custToken) {
        void useCustomerStore.getState().refreshMe();
      }
      return {
        ok: true,
        status: data.status,
        verifiedPurchase: data.verifiedPurchase,
      };
    } catch {
      set({ reviewsBusy: false });
      return {
        ok: false,
        error: isFa
          ? 'خطای شبکه هنگام ارسال نظر.'
          : 'Network error while submitting review.',
      };
    }
  },

  loadAdminReviews: async (productId) => {
    const token = useSiteSettingsStore.getState().sessionToken;
    if (!token) return;
    set({ adminReviewsBusy: true, adminError: null });
    try {
      const url = productId
        ? `/api/shop/reviews/admin?productId=${encodeURIComponent(productId)}`
        : '/api/shop/reviews/admin';
      const res = await fetch(url, { headers: authHeaders(token), cache: 'no-store' });
      const data = await parseJsonSafe<{ reviews?: ShopProductReview[]; error?: string }>(res);
      if (!res.ok || !Array.isArray(data?.reviews)) {
        set({
          adminReviewsBusy: false,
          adminError: data?.error ?? 'Could not load reviews.',
        });
        return;
      }
      set({ adminReviews: data.reviews, adminReviewsBusy: false });
    } catch {
      set({ adminReviewsBusy: false });
    }
  },

  createAdminReview: async (input) => {
    const token = useSiteSettingsStore.getState().sessionToken;
    if (!token) return false;
    set({ adminReviewsBusy: true, adminError: null });
    try {
      const res = await fetch('/api/shop/reviews/admin', {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify(input),
      });
      const data = await parseJsonSafe<{
        review?: ShopProductReview;
        summary?: ProductRatingSummary;
        error?: string;
      }>(res);
      if (!res.ok || !data?.review) {
        set({
          adminReviewsBusy: false,
          adminError: data?.error ?? 'Could not add review.',
        });
        return false;
      }
      set((state) => ({
        adminReviews: [data.review!, ...state.adminReviews],
        adminReviewsBusy: false,
        ratingSummaries: data.summary
          ? { ...state.ratingSummaries, [input.productId]: data.summary }
          : state.ratingSummaries,
      }));
      void get().loadReviews(input.productId);
      return true;
    } catch {
      set({ adminReviewsBusy: false, adminError: 'Network error adding review.' });
      return false;
    }
  },

  moderateReview: async (id, patch) => {
    const token = useSiteSettingsStore.getState().sessionToken;
    if (!token) return false;
    set({ adminReviewsBusy: true, adminError: null });
    try {
      const res = await fetch(`/api/shop/reviews/admin/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: authHeaders(token),
        body: JSON.stringify(patch),
      });
      const data = await parseJsonSafe<{
        review?: ShopProductReview;
        summary?: ProductRatingSummary;
        error?: string;
      }>(res);
      if (!res.ok || !data?.review) {
        set({
          adminReviewsBusy: false,
          adminError: data?.error ?? 'Could not update review.',
        });
        return false;
      }
      const updated = data.review;
      set((state) => ({
        adminReviews: state.adminReviews.map((r) => (r.id === id ? updated : r)),
        adminReviewsBusy: false,
        ratingSummaries: data.summary
          ? { ...state.ratingSummaries, [updated.productId]: data.summary }
          : state.ratingSummaries,
      }));
      void get().loadReviews(updated.productId);
      return true;
    } catch {
      set({ adminReviewsBusy: false, adminError: 'Network error moderating review.' });
      return false;
    }
  },

  deleteReview: async (id) => {
    const token = useSiteSettingsStore.getState().sessionToken;
    if (!token) return false;
    set({ adminReviewsBusy: true, adminError: null });
    try {
      const existing = get().adminReviews.find((r) => r.id === id);
      const res = await fetch(`/api/shop/reviews/admin/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders(token),
      });
      if (!res.ok) {
        set({ adminReviewsBusy: false, adminError: 'Could not delete review.' });
        return false;
      }
      set((state) => ({
        adminReviews: state.adminReviews.filter((r) => r.id !== id),
        adminReviewsBusy: false,
      }));
      if (existing) {
        void get().loadReviews(existing.productId);
      } else {
        void get().loadReviews();
      }
      return true;
    } catch {
      set({ adminReviewsBusy: false, adminError: 'Network error deleting review.' });
      return false;
    }
  },

  applyLiveReviewUpdated: (productId, summary) => {
    if (summary) {
      set((state) => ({
        ratingSummaries: { ...state.ratingSummaries, [productId]: summary },
      }));
    }
    void get().loadReviews(productId);
    if (useSiteSettingsStore.getState().isAdmin) {
      void get().loadAdminReviews();
    }
  },

  batchUpdateProducts: async (ids, action, delta) => {
    const token = useSiteSettingsStore.getState().sessionToken;
    if (!token || ids.length === 0) return false;
    set({ productsBusy: true, adminError: null });
    try {
      const res = await fetch('/api/shop/products/batch', {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify({ ids, action, ...(delta !== undefined ? { delta } : {}) }),
      });
      const data = await parseJsonSafe<{
        products?: ShopProduct[];
        error?: string;
      }>(res);
      if (!res.ok || !Array.isArray(data?.products)) {
        set({
          productsBusy: false,
          adminError: data?.error ?? 'Batch product update failed.',
        });
        return false;
      }
      writeCachedProducts(data.products.filter((p) => p.isPublic));
      set({ products: data.products, productsBusy: false });
      return true;
    } catch {
      set({ productsBusy: false, adminError: 'Network error during batch update.' });
      return false;
    }
  },

  validateCoupon: async (code, subtotalToman, subtotalUsd, isFa = false) => {
    try {
      const res = await fetch('/api/shop/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, subtotalToman, subtotalUsd }),
      });
      const data = await parseJsonSafe<CouponValidationResult>(res);
      if (!data) {
        return {
          valid: false,
          code,
          discountToman: 0,
          discountUsd: 0,
          messageEn: 'Could not validate coupon right now.',
          messageFa: 'بررسی کد تخفیف ممکن نشد.',
        };
      }
      return data;
    } catch {
      return {
        valid: false,
        code,
        discountToman: 0,
        discountUsd: 0,
        messageEn: isFa
          ? 'خطای ارتباط با سرور هنگام بررسی کد تخفیف.'
          : 'Network error validating coupon.',
        messageFa: 'خطای ارتباط با سرور هنگام بررسی کد تخفیف.',
      };
    }
  },

  loadAdminCoupons: async () => {
    const token = useSiteSettingsStore.getState().sessionToken;
    if (!token) return;
    set({ couponsBusy: true, adminError: null });
    try {
      const res = await fetch('/api/shop/coupons/admin', {
        headers: authHeaders(token),
        cache: 'no-store',
      });
      const data = await parseJsonSafe<{ coupons?: ShopCoupon[]; error?: string }>(res);
      if (!res.ok || !Array.isArray(data?.coupons)) {
        set({
          couponsBusy: false,
          adminError: data?.error ?? 'Could not load coupons.',
        });
        return;
      }
      set({ coupons: data.coupons, couponsBusy: false });
    } catch {
      set({ couponsBusy: false });
    }
  },

  saveCoupon: async (input) => {
    const token = useSiteSettingsStore.getState().sessionToken;
    if (!token) return false;
    set({ couponsBusy: true, adminError: null });
    try {
      const res = await fetch('/api/shop/coupons/admin', {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify(input),
      });
      const data = await parseJsonSafe<{
        coupons?: ShopCoupon[];
        error?: string;
      }>(res);
      if (!res.ok || !Array.isArray(data?.coupons)) {
        set({
          couponsBusy: false,
          adminError: data?.error ?? 'Could not save coupon.',
        });
        return false;
      }
      set({ coupons: data.coupons, couponsBusy: false });
      return true;
    } catch {
      set({ couponsBusy: false, adminError: 'Network error saving coupon.' });
      return false;
    }
  },

  deleteCoupon: async (id) => {
    const token = useSiteSettingsStore.getState().sessionToken;
    if (!token) return false;
    set({ couponsBusy: true, adminError: null });
    try {
      const res = await fetch(`/api/shop/coupons/admin/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders(token),
      });
      const data = await parseJsonSafe<{
        coupons?: ShopCoupon[];
        error?: string;
      }>(res);
      if (!res.ok) {
        set({
          couponsBusy: false,
          adminError: data?.error ?? 'Could not delete coupon.',
        });
        return false;
      }
      set((state) => ({
        coupons: Array.isArray(data?.coupons)
          ? data.coupons
          : state.coupons.filter((c) => c.id !== id),
        couponsBusy: false,
      }));
      return true;
    } catch {
      set({ couponsBusy: false, adminError: 'Network error deleting coupon.' });
      return false;
    }
  },

  loadAdminCustomers: async () => {
    const token = useSiteSettingsStore.getState().sessionToken;
    if (!token) return;
    set({ customersBusy: true, adminError: null });
    try {
      const res = await fetch('/api/shop/customers/admin', {
        headers: authHeaders(token),
        cache: 'no-store',
      });
      const data = await parseJsonSafe<{
        customers?: AdminCustomerSummary[];
        error?: string;
      }>(res);
      if (!res.ok || !Array.isArray(data?.customers)) {
        set({
          customersBusy: false,
          adminError: data?.error ?? 'Could not load customers.',
        });
        return;
      }
      set({ customers: data.customers, customersBusy: false });
    } catch {
      set({ customersBusy: false });
    }
  },

  toggleCustomerActive: async (id, isActive) => {
    const token = useSiteSettingsStore.getState().sessionToken;
    if (!token) return false;
    set({ customersBusy: true, adminError: null });
    try {
      const res = await fetch(`/api/shop/customers/admin/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: authHeaders(token),
        body: JSON.stringify({ isActive }),
      });
      const data = await parseJsonSafe<{ ok?: boolean; error?: string }>(res);
      if (!res.ok || !data?.ok) {
        set({
          customersBusy: false,
          adminError: data?.error ?? 'Could not update customer status.',
        });
        return false;
      }
      set((state) => ({
        customers: state.customers.map((c) =>
          c.id === id ? { ...c, isActive } : c
        ),
        customersBusy: false,
      }));
      return true;
    } catch {
      set({ customersBusy: false, adminError: 'Network error updating customer.' });
      return false;
    }
  },
}));

registerBootstrapShopConsumer((products) => {
  const typed = products as ShopProduct[];
  writeCachedProducts(typed.filter((p) => p.isPublic));
  const reconciled = reconcileCartWithProducts(useShopStore.getState().cart, typed);
  if (reconciled.changed) {
    writeStoredCart(reconciled.cart);
  }
  useShopStore.setState({
    products: typed,
    productsLoaded: true,
    ...(reconciled.changed ? { cart: reconciled.cart } : {}),
  });
});

function startShopRealtimeClient(): void {
  if (realtimeClient || typeof window === 'undefined') return;
  realtimeClient = new ShopRealtimeClient({
    getAuthContext: () => {
      const s = useSiteSettingsStore.getState();
      return { isAdmin: s.isAdmin, sessionToken: s.sessionToken };
    },
    getOrderSubscriptionTargets: () => {
      const s = useShopStore.getState();
      const targets: Array<{ orderCode: string; phone: string }> = [];
      if (s.trackedOrder && s.trackedPhoneInput) {
        targets.push({
          orderCode: s.trackedOrder.orderCode,
          phone: s.trackedPhoneInput,
        });
      }
      if (s.lastOrder && (s.lastOrderPhone || s.lastOrder.phone)) {
        targets.push({
          orderCode: s.lastOrder.orderCode,
          phone: s.lastOrderPhone || s.lastOrder.phone,
        });
      }
      return targets;
    },
    onProductUpserted: (product) => {
      useShopStore.getState().applyLiveProductUpsert(product);
    },
    onProductDeleted: (productId) => {
      useShopStore.getState().applyLiveProductDelete(productId);
    },
    onProductsSynced: (products) => {
      useShopStore.getState().applyLiveProductsSync(products);
    },
    onSettingsUpdated: (settings, paymentInstructions, updatedAt) => {
      useSiteSettingsStore.getState().applyRemoteSettings(settings, updatedAt);
      useShopStore.getState().applyLivePaymentInstructions(paymentInstructions);
    },
    onOrderCreated: (order) => {
      useShopStore.getState().applyLiveOrderCreated(order);
    },
    onOrderUpdated: (order) => {
      useShopStore.getState().applyLiveOrderUpdated(order);
      useCustomerStore.getState().syncOrderUpdate(order);
    },
    onTrackedOrderUpdated: (summary) => {
      useShopStore.getState().applyLiveTrackedOrderSummary(summary);
      if (useCustomerStore.getState().token) {
        void useCustomerStore.getState().refreshMe();
      }
    },
    onOrderDeleted: (orderId, orderCode) => {
      useShopStore.getState().applyLiveOrderDeleted(orderId, orderCode);
    },
    onReviewUpdated: (productId, summary) => {
      useShopStore.getState().applyLiveReviewUpdated(productId, summary);
    },
    onCrossTabCartSync: (cart) => {
      useShopStore.getState().applyCrossTabCart(cart);
    },
    onCrossTabCurrencySync: (currency) => {
      useShopStore.getState().applyCrossTabCurrency(currency);
    },
    onReconnectResync: async ({ products, settings, orders, reviews }) => {
      const isAdmin = useSiteSettingsStore.getState().isAdmin;
      const tasks: Array<Promise<unknown>> = [];
      if (products) {
        tasks.push(useShopStore.getState().loadProducts(isAdmin));
      }
      if (settings) {
        tasks.push(useSiteSettingsStore.getState().loadSettings());
      }
      if (orders) {
        if (isAdmin) {
          tasks.push(useShopStore.getState().loadOrders());
        }
        tasks.push(useShopStore.getState().refreshTrackedOrdersSilently());
        if (useCustomerStore.getState().token) {
          tasks.push(useCustomerStore.getState().refreshMe());
        }
      }
      if (reviews) {
        tasks.push(useShopStore.getState().loadReviews());
        if (isAdmin) {
          tasks.push(useShopStore.getState().loadAdminReviews());
        }
      }
      await Promise.allSettled(tasks);
    },
  });

  realtimeClient.start();

  // Automatically upgrade/downgrade live SSE scope when admin signs in or out
  let prevAdmin = useSiteSettingsStore.getState().isAdmin;
  let prevToken = useSiteSettingsStore.getState().sessionToken;
  useSiteSettingsStore.subscribe((state) => {
    if (state.isAdmin !== prevAdmin || state.sessionToken !== prevToken) {
      prevAdmin = state.isAdmin;
      prevToken = state.sessionToken;
      realtimeClient?.refreshScope();
      void useShopStore.getState().loadProducts(state.isAdmin);
      if (state.isAdmin && state.sessionToken) {
        void useShopStore.getState().loadOrders();
        void useShopStore.getState().loadAdminReviews();
        void useShopStore.getState().loadAdminCoupons();
        void useShopStore.getState().loadAdminCustomers();
      }
    }
  });
}

export function initShopSync(): void {
  if (shopInitialized || typeof window === 'undefined') return;
  shopInitialized = true;
  startShopRealtimeClient();
  void useShopStore.getState().loadReviews();
  const pendingBootstrap = getBootstrapPromise();
  if (pendingBootstrap) {
    void pendingBootstrap.then((ok) => {
      if (!ok && !useShopStore.getState().productsLoaded) {
        void useShopStore.getState().loadProducts(useSiteSettingsStore.getState().isAdmin);
      }
    });
    return;
  }
  void useShopStore.getState().loadProducts(useSiteSettingsStore.getState().isAdmin);
}
