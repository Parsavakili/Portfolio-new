import { create } from 'zustand';
import { DEFAULT_SHOP_PRODUCTS } from '../data/shopDefaults';
import { clampQuantityForStock, makeCartKey } from '../shop/shopLogic';
import type {
  CartItem,
  CheckoutFormInput,
  OrderStatus,
  PaymentStatus,
  ShippingMethod,
  ShopCurrency,
  ShopOrder,
  ShopPaymentInstructions,
  ShopProduct,
  TrackedOrderSummary,
} from '../shop/shopTypes';
import {
  getBootstrapPromise,
  registerBootstrapShopConsumer,
  useSiteSettingsStore,
} from './useSiteSettingsStore';

const CART_STORAGE_KEY = 'pv-shop-cart-v1';
const CURRENCY_STORAGE_KEY = 'pv-shop-currency-v1';
const PRODUCTS_CACHE_KEY = 'pv-shop-products-cache-v1';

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
    paymentStatus?: PaymentStatus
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
}

let shopInitialized = false;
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

  setCurrency: (currency) => {
    writeStoredCurrency(currency);
    set({ currency });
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
  openProductModal: (productId) => set({ selectedProductId: productId }),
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
  },

  removeFromCart: (productId, variantId) => {
    const key = makeCartKey(productId, variantId);
    const next = get().cart.filter(
      (c) => makeCartKey(c.productId, c.variantId) !== key
    );
    writeStoredCart(next);
    set({ cart: next });
  },

  clearCart: () => {
    writeStoredCart([]);
    set({ cart: [] });
  },

  loadProducts: async (asAdmin = false) => {
    try {
      const token = asAdmin ? useSiteSettingsStore.getState().sessionToken : null;
      const res = await fetch('/api/shop/products', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await parseJsonSafe<{ products?: ShopProduct[] }>(res);
      if (res.ok && Array.isArray(data?.products)) {
        if (!asAdmin) {
          writeCachedProducts(data.products);
        }
        set({ products: data.products, productsLoaded: true });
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
      const res = await fetch('/api/shop/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
      void get().loadProducts(useSiteSettingsStore.getState().isAdmin);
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
    paymentStatus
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
}));

registerBootstrapShopConsumer((products) => {
  const typed = products as ShopProduct[];
  writeCachedProducts(typed);
  useShopStore.setState({ products: typed, productsLoaded: true });
});

export function initShopSync(): void {
  if (shopInitialized || typeof window === 'undefined') return;
  shopInitialized = true;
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
