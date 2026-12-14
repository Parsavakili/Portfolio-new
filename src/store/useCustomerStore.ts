import { create } from 'zustand';
import type {
  ShopCustomerProfile,
  ShopOrder,
  ShopPaymentInstructions,
  ShopProductReview,
} from '../shop/shopTypes';

export type CustomerAuthTab = 'login' | 'register' | 'reset';
export type CustomerDashTab =
  | 'orders'
  | 'wishlist'
  | 'profile'
  | 'reviews'
  | 'security';

async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function customerAuthHeaders(token: string | null): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

interface CustomerState {
  // Security: customer Bearer session token lives strictly in JS memory, never localStorage/sessionStorage.
  token: string | null;
  customer: ShopCustomerProfile | null;
  orders: ShopOrder[];
  reviews: ShopProductReview[];
  paymentInstructions: ShopPaymentInstructions | null;

  busy: boolean;
  actionBusy: boolean;
  error: string | null;
  notice: string | null;

  panelOpen: boolean;
  authTab: CustomerAuthTab;
  dashTab: CustomerDashTab;

  setPanelOpen: (open: boolean) => void;
  setAuthTab: (tab: CustomerAuthTab) => void;
  setDashTab: (tab: CustomerDashTab) => void;
  clearFeedback: () => void;

  register: (
    input: {
      fullName: string;
      email: string;
      password: string;
      phone?: string;
      emailVerificationToken: string;
    },
    isFa?: boolean
  ) => Promise<boolean>;

  login: (
    input: { email: string; password: string },
    isFa?: boolean
  ) => Promise<boolean>;

  resetPassword: (
    input: {
      email: string;
      newPassword: string;
      emailVerificationToken: string;
    },
    isFa?: boolean
  ) => Promise<boolean>;

  logout: () => void;
  refreshMe: () => Promise<void>;

  updateProfile: (
    patch: {
      fullName: string;
      phone: string;
      city: string;
      postalCode: string;
      address: string;
    },
    isFa?: boolean
  ) => Promise<boolean>;

  changePassword: (
    currentPassword: string,
    newPassword: string,
    isFa?: boolean
  ) => Promise<boolean>;

  submitCustomerPaymentProof: (
    orderId: string,
    paymentRef: string,
    receiptImageDataUrl?: string,
    isFa?: boolean
  ) => Promise<boolean>;

  sendCustomerOrderMessage: (
    orderId: string,
    text: string,
    isFa?: boolean
  ) => Promise<boolean>;

  syncOrderUpdate: (order: ShopOrder) => void;
}

export const useCustomerStore = create<CustomerState>((set, get) => ({
  token: null,
  customer: null,
  orders: [],
  reviews: [],
  paymentInstructions: null,

  busy: false,
  actionBusy: false,
  error: null,
  notice: null,

  panelOpen: false,
  authTab: 'login',
  dashTab: 'orders',

  setPanelOpen: (open) => set({ panelOpen: open, error: null, notice: null }),
  setAuthTab: (tab) => set({ authTab: tab, error: null, notice: null }),
  setDashTab: (tab) => set({ dashTab: tab, error: null, notice: null }),
  clearFeedback: () => set({ error: null, notice: null }),

  register: async (input, isFa = false) => {
    set({ busy: true, error: null, notice: null });
    try {
      const res = await fetch('/api/shop/customer/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = await parseJsonSafe<{
        token?: string;
        customer?: ShopCustomerProfile;
        orders?: ShopOrder[];
        reviews?: ShopProductReview[];
        paymentInstructions?: ShopPaymentInstructions;
        error?: string;
      }>(res);
      if (!res.ok || !data?.token || !data.customer) {
        set({
          busy: false,
          error:
            data?.error ??
            (isFa ? 'ثبت‌نام انجام نشد. لطفاً دوباره تلاش کنید.' : 'Registration failed.'),
        });
        return false;
      }
      set({
        token: data.token,
        customer: data.customer,
        orders: Array.isArray(data.orders) ? data.orders : [],
        reviews: Array.isArray(data.reviews) ? data.reviews : [],
        paymentInstructions: data.paymentInstructions ?? null,
        busy: false,
        error: null,
        notice: isFa
          ? 'حساب کاربری شما با موفقیت ساخته شد.'
          : 'Your store account has been created.',
        dashTab: 'orders',
        panelOpen: true,
      });
      return true;
    } catch {
      set({
        busy: false,
        error: isFa
          ? 'خطای ارتباط با سرور هنگام ثبت‌نام.'
          : 'Network error while creating account.',
      });
      return false;
    }
  },

  login: async (input, isFa = false) => {
    set({ busy: true, error: null, notice: null });
    try {
      const res = await fetch('/api/shop/customer/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = await parseJsonSafe<{
        token?: string;
        customer?: ShopCustomerProfile;
        orders?: ShopOrder[];
        reviews?: ShopProductReview[];
        paymentInstructions?: ShopPaymentInstructions;
        error?: string;
      }>(res);
      if (!res.ok || !data?.token || !data.customer) {
        set({
          busy: false,
          error:
            data?.error ??
            (isFa ? 'ایمیل یا رمز عبور نادرست است.' : 'Invalid email or password.'),
        });
        return false;
      }
      set({
        token: data.token,
        customer: data.customer,
        orders: Array.isArray(data.orders) ? data.orders : [],
        reviews: Array.isArray(data.reviews) ? data.reviews : [],
        paymentInstructions: data.paymentInstructions ?? null,
        busy: false,
        error: null,
        notice: null,
        dashTab: 'orders',
        panelOpen: true,
      });
      return true;
    } catch {
      set({
        busy: false,
        error: isFa
          ? 'خطای ارتباط با سرور هنگام ورود.'
          : 'Network error while signing in.',
      });
      return false;
    }
  },

  resetPassword: async (input, isFa = false) => {
    set({ busy: true, error: null, notice: null });
    try {
      const res = await fetch('/api/shop/customer/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = await parseJsonSafe<{ ok?: boolean; error?: string }>(res);
      if (!res.ok || !data?.ok) {
        set({
          busy: false,
          error:
            data?.error ??
            (isFa ? 'بازیابی رمز عبور انجام نشد.' : 'Could not reset password.'),
        });
        return false;
      }
      set({
        busy: false,
        error: null,
        authTab: 'login',
        notice: isFa
          ? 'رمز عبور با موفقیت تغییر کرد. اکنون وارد شوید.'
          : 'Password updated successfully. You can sign in now.',
      });
      return true;
    } catch {
      set({
        busy: false,
        error: isFa
          ? 'خطای ارتباط با سرور هنگام بازیابی رمز.'
          : 'Network error while resetting password.',
      });
      return false;
    }
  },

  logout: () => {
    set({
      token: null,
      customer: null,
      orders: [],
      reviews: [],
      paymentInstructions: null,
      error: null,
      notice: null,
      panelOpen: false,
      authTab: 'login',
    });
  },

  refreshMe: async () => {
    const token = get().token;
    if (!token) return;
    try {
      const res = await fetch('/api/shop/customer/me', {
        headers: customerAuthHeaders(token),
        cache: 'no-store',
      });
      if (res.status === 401) {
        get().logout();
        return;
      }
      const data = await parseJsonSafe<{
        customer?: ShopCustomerProfile;
        orders?: ShopOrder[];
        reviews?: ShopProductReview[];
        paymentInstructions?: ShopPaymentInstructions;
      }>(res);
      if (!res.ok || !data?.customer) return;
      set({
        customer: data.customer,
        orders: Array.isArray(data.orders) ? data.orders : get().orders,
        reviews: Array.isArray(data.reviews) ? data.reviews : get().reviews,
        paymentInstructions: data.paymentInstructions ?? get().paymentInstructions,
      });
    } catch {
      // Keep existing state on transient network failure
    }
  },

  updateProfile: async (patch, isFa = false) => {
    const token = get().token;
    if (!token) return false;
    set({ actionBusy: true, error: null, notice: null });
    try {
      const res = await fetch('/api/shop/customer/profile', {
        method: 'PATCH',
        headers: customerAuthHeaders(token),
        body: JSON.stringify(patch),
      });
      if (res.status === 401) {
        get().logout();
        return false;
      }
      const data = await parseJsonSafe<{
        customer?: ShopCustomerProfile;
        error?: string;
      }>(res);
      if (!res.ok || !data?.customer) {
        set({
          actionBusy: false,
          error:
            data?.error ??
            (isFa ? 'ذخیره اطلاعات پروفایل انجام نشد.' : 'Could not save profile.'),
        });
        return false;
      }
      set({
        customer: data.customer,
        actionBusy: false,
        error: null,
        notice: isFa
          ? 'اطلاعات پروفایل و نشانی شما ذخیره شد.'
          : 'Profile & shipping address saved.',
      });
      return true;
    } catch {
      set({
        actionBusy: false,
        error: isFa
          ? 'خطای شبکه هنگام ذخیره پروفایل.'
          : 'Network error while saving profile.',
      });
      return false;
    }
  },

  changePassword: async (currentPassword, newPassword, isFa = false) => {
    const token = get().token;
    if (!token) return false;
    set({ actionBusy: true, error: null, notice: null });
    try {
      const res = await fetch('/api/shop/customer/change-password', {
        method: 'POST',
        headers: customerAuthHeaders(token),
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await parseJsonSafe<{
        token?: string;
        customer?: ShopCustomerProfile;
        error?: string;
      }>(res);
      if (!res.ok || !data?.token || !data.customer) {
        set({
          actionBusy: false,
          error:
            data?.error ??
            (isFa ? 'تغییر رمز عبور انجام نشد.' : 'Could not change password.'),
        });
        return false;
      }
      set({
        token: data.token,
        customer: data.customer,
        actionBusy: false,
        error: null,
        notice: isFa
          ? 'رمز عبور با موفقیت تغییر یافت.'
          : 'Password changed successfully.',
      });
      return true;
    } catch {
      set({
        actionBusy: false,
        error: isFa
          ? 'خطای شبکه هنگام تغییر رمز عبور.'
          : 'Network error changing password.',
      });
      return false;
    }
  },

  submitCustomerPaymentProof: async (
    orderId,
    paymentRef,
    receiptImageDataUrl,
    isFa = false
  ) => {
    const token = get().token;
    if (!token) return false;
    set({ actionBusy: true, error: null, notice: null });
    try {
      const res = await fetch(
        `/api/shop/customer/orders/${encodeURIComponent(orderId)}/payment-proof`,
        {
          method: 'POST',
          headers: customerAuthHeaders(token),
          body: JSON.stringify({
            paymentRef: paymentRef.trim(),
            ...(receiptImageDataUrl ? { receiptImageDataUrl } : {}),
          }),
        }
      );
      const data = await parseJsonSafe<{ order?: ShopOrder; error?: string }>(res);
      if (!res.ok || !data?.order) {
        set({
          actionBusy: false,
          error:
            data?.error ??
            (isFa ? 'ثبت رسید پرداخت انجام نشد.' : 'Could not submit payment proof.'),
        });
        return false;
      }
      set((state) => ({
        actionBusy: false,
        error: null,
        notice: isFa
          ? 'رسید پرداخت برای بررسی ثبت شد.'
          : 'Payment proof submitted for review.',
        orders: state.orders.map((o) => (o.id === data.order!.id ? data.order! : o)),
      }));
      return true;
    } catch {
      set({
        actionBusy: false,
        error: isFa
          ? 'خطای شبکه هنگام ارسال رسید پرداخت.'
          : 'Network error submitting payment proof.',
      });
      return false;
    }
  },

  sendCustomerOrderMessage: async (orderId, text, isFa = false) => {
    const token = get().token;
    if (!token) return false;
    set({ actionBusy: true, error: null, notice: null });
    try {
      const res = await fetch(
        `/api/shop/customer/orders/${encodeURIComponent(orderId)}/message`,
        {
          method: 'POST',
          headers: customerAuthHeaders(token),
          body: JSON.stringify({ text: text.trim() }),
        }
      );
      const data = await parseJsonSafe<{ order?: ShopOrder; error?: string }>(res);
      if (!res.ok || !data?.order) {
        set({
          actionBusy: false,
          error:
            data?.error ??
            (isFa ? 'ارسال پیام انجام نشد.' : 'Could not send message.'),
        });
        return false;
      }
      set((state) => ({
        actionBusy: false,
        error: null,
        orders: state.orders.map((o) => (o.id === data.order!.id ? data.order! : o)),
      }));
      return true;
    } catch {
      set({
        actionBusy: false,
        error: isFa
          ? 'خطای شبکه هنگام ارسال پیام.'
          : 'Network error sending message.',
      });
      return false;
    }
  },

  syncOrderUpdate: (order) => {
    const cust = get().customer;
    if (!cust) return;
    const matches =
      order.customerId === cust.id ||
      (order.email && order.email.trim().toLowerCase() === cust.email.trim().toLowerCase());
    if (!matches) return;
    set((state) => {
      const idx = state.orders.findIndex((o) => o.id === order.id);
      if (idx === -1) {
        return { orders: [order, ...state.orders] };
      }
      const next = [...state.orders];
      next[idx] = order;
      return { orders: next };
    });
  },
}));
