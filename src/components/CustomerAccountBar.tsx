import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  CreditCard,
  FileText,
  Heart,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MessageSquare,
  Package,
  RefreshCw,
  Send,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  User,
  UserPlus,
} from 'lucide-react';
import { usePortfolioI18n } from '../i18n/translations';
import { formatShopPrice, normalizeDigitsForPhone } from '../shop/shopLogic';
import type { OrderStatus, PaymentStatus, ShopOrder } from '../shop/shopTypes';
import {
  useCustomerStore,
  type CustomerAuthTab,
  type CustomerDashTab,
} from '../store/useCustomerStore';
import { useShopStore } from '../store/useShopStore';

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-300/80 bg-white/90 px-3 py-2 text-base text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none sm:text-xs dark:border-slate-700/80 dark:bg-[#091122] dark:text-slate-100 dark:focus:border-cyan-400';

const ORDER_STATUS_BADGE: Record<
  OrderStatus,
  { labelFa: string; labelEn: string; cls: string }
> = {
  pending: {
    labelFa: 'در انتظار تأیید',
    labelEn: 'Pending',
    cls: 'border-amber-500/40 bg-amber-500/12 text-amber-800 dark:text-amber-300',
  },
  confirmed: {
    labelFa: 'تأیید شده',
    labelEn: 'Confirmed',
    cls: 'border-cyan-500/40 bg-cyan-500/12 text-cyan-800 dark:text-cyan-300',
  },
  processing: {
    labelFa: 'در حال آماده‌سازی',
    labelEn: 'Processing',
    cls: 'border-indigo-500/40 bg-indigo-500/12 text-indigo-800 dark:text-indigo-300',
  },
  shipped: {
    labelFa: 'ارسال شده',
    labelEn: 'Shipped',
    cls: 'border-sky-500/40 bg-sky-500/12 text-sky-800 dark:text-sky-300',
  },
  delivered: {
    labelFa: 'تحویل شده',
    labelEn: 'Delivered',
    cls: 'border-emerald-500/40 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300',
  },
  cancelled: {
    labelFa: 'لغو شده',
    labelEn: 'Cancelled',
    cls: 'border-rose-500/40 bg-rose-500/12 text-rose-800 dark:text-rose-300',
  },
};

const PAYMENT_STATUS_BADGE: Record<
  PaymentStatus,
  { labelFa: string; labelEn: string; cls: string }
> = {
  unpaid: {
    labelFa: 'در انتظار پرداخت',
    labelEn: 'Unpaid',
    cls: 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300',
  },
  submitted: {
    labelFa: 'رسید ارسال شد',
    labelEn: 'Proof Sent',
    cls: 'border-cyan-500/35 bg-cyan-500/10 text-cyan-800 dark:text-cyan-300',
  },
  verified: {
    labelFa: 'پرداخت تأیید شد',
    labelEn: 'Paid & Verified',
    cls: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
  },
  cod: {
    labelFa: 'پرداخت در محل',
    labelEn: 'Cash on Delivery',
    cls: 'border-slate-400/40 bg-slate-500/10 text-slate-700 dark:text-slate-300',
  },
};

export interface CustomerAccountBarProps {
  context?: 'shop' | 'blog';
}

export const CustomerAccountBar: React.FC<CustomerAccountBarProps> = ({
  context = 'shop',
}) => {
  const { language } = usePortfolioI18n();
  const isFa = language === 'fa';

  const token = useCustomerStore((s) => s.token);
  const customer = useCustomerStore((s) => s.customer);
  const orders = useCustomerStore((s) => s.orders);
  const reviews = useCustomerStore((s) => s.reviews);
  const busy = useCustomerStore((s) => s.busy);
  const actionBusy = useCustomerStore((s) => s.actionBusy);
  const error = useCustomerStore((s) => s.error);
  const notice = useCustomerStore((s) => s.notice);
  const panelOpen = useCustomerStore((s) => s.panelOpen);
  const authTab = useCustomerStore((s) => s.authTab);
  const dashTab = useCustomerStore((s) => s.dashTab);

  const setPanelOpen = useCustomerStore((s) => s.setPanelOpen);
  const setAuthTab = useCustomerStore((s) => s.setAuthTab);
  const setDashTab = useCustomerStore((s) => s.setDashTab);
  const clearFeedback = useCustomerStore((s) => s.clearFeedback);
  const register = useCustomerStore((s) => s.register);
  const login = useCustomerStore((s) => s.login);
  const resetPassword = useCustomerStore((s) => s.resetPassword);
  const logout = useCustomerStore((s) => s.logout);
  const refreshMe = useCustomerStore((s) => s.refreshMe);
  const updateProfile = useCustomerStore((s) => s.updateProfile);
  const changePassword = useCustomerStore((s) => s.changePassword);
  const submitCustomerPaymentProof = useCustomerStore(
    (s) => s.submitCustomerPaymentProof
  );
  const sendCustomerOrderMessage = useCustomerStore((s) => s.sendCustomerOrderMessage);

  const products = useShopStore((s) => s.products);
  const currency = useShopStore((s) => s.currency);
  const wishlistIds = useShopStore((s) => s.wishlistIds);
  const toggleWishlist = useShopStore((s) => s.toggleWishlist);
  const addToCart = useShopStore((s) => s.addToCart);
  const openProductModal = useShopStore((s) => s.openProductModal);
  const openInvoiceModal = useShopStore((s) => s.openInvoiceModal);
  const sendCheckoutEmailOtp = useShopStore((s) => s.sendCheckoutEmailOtp);
  const verifyCheckoutEmailOtp = useShopStore((s) => s.verifyCheckoutEmailOtp);

  // Guest Login Form State
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Guest Register & Reset Form State (with Email OTP)
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [otpChallengeToken, setOtpChallengeToken] = useState('');
  const [otpCodeInput, setOtpCodeInput] = useState('');
  const [otpVerifiedToken, setOtpVerifiedToken] = useState('');
  const [otpVerifiedEmail, setOtpVerifiedEmail] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpLocalError, setOtpLocalError] = useState<string | null>(null);
  const [otpLocalNotice, setOtpLocalNotice] = useState<string | null>(null);

  // Signed-in Profile Form State
  const [profName, setProfName] = useState('');
  const [profPhone, setProfPhone] = useState('');
  const [profCity, setProfCity] = useState('');
  const [profPostal, setProfPostal] = useState('');
  const [profAddress, setProfAddress] = useState('');

  // Signed-in Change Password State
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [passLocalErr, setPassLocalErr] = useState<string | null>(null);

  // Order interaction local states
  const [copiedTrackingId, setCopiedTrackingId] = useState<string | null>(null);
  const [proofOrderId, setProofOrderId] = useState<string | null>(null);
  const [proofRefInput, setProofRefInput] = useState('');
  const [chatOrderId, setChatOrderId] = useState<string | null>(null);
  const [chatMsgInput, setChatMsgInput] = useState('');

  // Sync profile inputs when customer loads/updates
  useEffect(() => {
    if (!customer) return;
    setProfName(customer.fullName || '');
    setProfPhone(customer.phone || '');
    setProfCity(customer.city || '');
    setProfPostal(customer.postalCode || '');
    setProfAddress(customer.address || '');
  }, [customer]);

  // OTP resend cooldown timer
  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldown]);

  const normalizedRegEmail = regEmail.trim().toLowerCase();
  const isRegEmailVerified = Boolean(
    otpVerifiedToken && normalizedRegEmail && otpVerifiedEmail === normalizedRegEmail
  );

  const wishlistProducts = useMemo(
    () => products.filter((p) => p.isPublic && wishlistIds.includes(p.id)),
    [products, wishlistIds]
  );

  const productsById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const handleSendOtp = async () => {
    const emailClean = regEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailClean)) {
      setOtpLocalError(
        isFa ? 'لطفاً یک ایمیل معتبر وارد کنید.' : 'Please enter a valid email address.'
      );
      return;
    }
    setOtpBusy(true);
    setOtpLocalError(null);
    setOtpLocalNotice(null);
    clearFeedback();
    const res = await sendCheckoutEmailOtp(emailClean, isFa);
    setOtpBusy(false);
    if (!res.ok || !res.challengeToken) {
      setOtpLocalError(
        res.error ??
          (isFa
            ? 'ارسال کد تأیید ایمیل انجام نشد.'
            : 'Could not send email verification code.')
      );
      return;
    }
    setOtpChallengeToken(res.challengeToken);
    setOtpCooldown(res.cooldownSeconds ?? 60);
    setOtpLocalNotice(
      isFa
        ? `کد ۶ رقمی به ${emailClean} ارسال شد. لطفاً صندوق ورودی یا اسپم را بررسی کنید.`
        : `A 6-digit code was sent to ${emailClean}. Check your inbox or spam folder.`
    );
  };

  const handleVerifyOtp = async () => {
    const code = normalizeDigitsForPhone(otpCodeInput).slice(0, 6);
    if (code.length !== 6 || !otpChallengeToken) {
      setOtpLocalError(
        isFa ? 'کد ۶ رقمی را کامل وارد کنید.' : 'Enter the complete 6-digit code.'
      );
      return;
    }
    setOtpBusy(true);
    setOtpLocalError(null);
    const res = await verifyCheckoutEmailOtp(
      regEmail.trim(),
      code,
      otpChallengeToken,
      isFa
    );
    setOtpBusy(false);
    if (!res.ok || !res.verificationToken) {
      setOtpLocalError(
        res.error ?? (isFa ? 'کد واردشده نادرست است.' : 'Invalid verification code.')
      );
      return;
    }
    setOtpVerifiedToken(res.verificationToken);
    setOtpVerifiedEmail(regEmail.trim().toLowerCase());
    setOtpChallengeToken('');
    setOtpCodeInput('');
    setOtpLocalNotice(null);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await login({ email: loginEmail.trim(), password: loginPassword }, isFa);
    if (ok) {
      setLoginPassword('');
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isRegEmailVerified) {
      setOtpLocalError(
        isFa
          ? 'ابتدا ایمیل خود را با کد ۶ رقمی تأیید کنید.'
          : 'Please verify your email with the 6-digit code first.'
      );
      return;
    }
    const ok = await register(
      {
        fullName: regName.trim(),
        email: regEmail.trim(),
        password: regPassword,
        phone: regPhone.trim(),
        emailVerificationToken: otpVerifiedToken,
      },
      isFa
    );
    if (ok) {
      setRegPassword('');
      setOtpVerifiedToken('');
      setOtpVerifiedEmail('');
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isRegEmailVerified) {
      setOtpLocalError(
        isFa
          ? 'ابتدا ایمیل خود را با کد ۶ رقمی تأیید کنید.'
          : 'Please verify your email with the 6-digit code first.'
      );
      return;
    }
    const ok = await resetPassword(
      {
        email: regEmail.trim(),
        newPassword: regPassword,
        emailVerificationToken: otpVerifiedToken,
      },
      isFa
    );
    if (ok) {
      setLoginEmail(regEmail.trim());
      setRegPassword('');
      setOtpVerifiedToken('');
      setOtpVerifiedEmail('');
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfile(
      {
        fullName: profName.trim(),
        phone: profPhone.trim(),
        city: profCity.trim(),
        postalCode: profPostal.trim(),
        address: profAddress.trim(),
      },
      isFa
    );
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassLocalErr(null);
    if (newPass !== confirmPass) {
      setPassLocalErr(
        isFa
          ? 'رمز عبور جدید و تکرار آن یکسان نیستند.'
          : 'New password and confirmation do not match.'
      );
      return;
    }
    const ok = await changePassword(curPass, newPass, isFa);
    if (ok) {
      setCurPass('');
      setNewPass('');
      setConfirmPass('');
    }
  };

  const handleCopyTracking = async (order: ShopOrder) => {
    if (!order.trackingCode) return;
    try {
      await navigator.clipboard.writeText(order.trackingCode);
      setCopiedTrackingId(order.id);
      window.setTimeout(() => setCopiedTrackingId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSendProof = async (orderId: string) => {
    if (proofRefInput.trim().length < 3) return;
    const ok = await submitCustomerPaymentProof(orderId, proofRefInput.trim(), undefined, isFa);
    if (ok) {
      setProofOrderId(null);
      setProofRefInput('');
    }
  };

  const handleSendChat = async (orderId: string) => {
    if (chatMsgInput.trim().length < 2) return;
    const ok = await sendCustomerOrderMessage(orderId, chatMsgInput.trim(), isFa);
    if (ok) {
      setChatMsgInput('');
    }
  };

  const openGuestTab = (tab: CustomerAuthTab) => {
    setAuthTab(tab);
    setPanelOpen(true);
    setOtpLocalError(null);
    setOtpLocalNotice(null);
  };

  const isSignedIn = Boolean(token && customer);

  return (
    <div
      data-testid="customer-account-bar"
      className="lg-card-2d mb-5 overflow-hidden rounded-2xl border border-slate-200/80 dark:border-white/12"
    >
      {/* Compact Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
        {isSignedIn && customer ? (
          <>
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 text-sm font-extrabold text-slate-950 shadow-sm">
                {(customer.fullName || customer.email || '?').slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    data-testid="customer-display-name"
                    className="truncate text-sm font-bold text-slate-900 dark:text-white"
                  >
                    {customer.fullName}
                  </span>
                  {customer.emailVerified && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                      <ShieldCheck className="h-3 w-3" />
                      <span>{isFa ? 'ایمیل تأییدشده' : 'Verified'}</span>
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                  <span dir="ltr" className="truncate font-mono">
                    {customer.email}
                  </span>
                  <span className="tabular-nums font-medium text-cyan-700 dark:text-cyan-300">
                    {isFa ? `${orders.length} سفارش` : `${orders.length} orders`}
                  </span>
                  <span className="tabular-nums text-rose-600 dark:text-rose-300">
                    {isFa
                      ? `${wishlistProducts.length} علاقه‌مندی`
                      : `${wishlistProducts.length} saved`}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = !panelOpen;
                  setPanelOpen(next);
                  if (next) void refreshMe();
                }}
                data-testid="customer-toggle-dashboard-btn"
                className="lg-btn--prominent inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
              >
                <Package className="h-4 w-4 shrink-0" />
                <span>
                  {isFa ? 'پنل کاربری و سفارشات من' : 'My Account & Orders'}
                </span>
                {panelOpen ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={logout}
                data-testid="customer-logout-btn"
                className="lg-btn--adaptive inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-rose-700 dark:text-rose-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{isFa ? 'خروج' : 'Sign Out'}</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300">
                <User className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {context === 'blog'
                    ? isFa
                      ? 'بیا همراه شو و گپ بزن!'
                      : 'Join the Conversation!'
                    : isFa
                      ? 'حساب کاربری خریداران فروشگاه'
                      : 'Store Customer Account'}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  {context === 'blog'
                    ? isFa
                      ? 'با یه عضویت ساده می‌تونی توی وبلاگ نظر بذاری، با بقیه گپ بزنی و سفارش‌های فروشگاهت رو هم ببینی.'
                      : 'Sign in or join in seconds to chat on the blog and keep track of your store orders.'
                    : isFa
                      ? 'برای مشاهده سفارش‌ها، کد رهگیری پستی، علاقه‌مندی‌ها و خرید سریع‌تر وارد شوید یا با ایمیل ثبت‌نام کنید.'
                      : 'Sign in or register with email verification to view orders, tracking codes, saved items, and faster checkout.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  panelOpen && authTab === 'login'
                    ? setPanelOpen(false)
                    : openGuestTab('login')
                }
                data-testid="customer-open-login-btn"
                className="lg-btn--adaptive inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-slate-900 dark:text-white"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>{isFa ? 'ورود کاربران' : 'Sign In'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  panelOpen && authTab === 'register'
                    ? setPanelOpen(false)
                    : openGuestTab('register')
                }
                data-testid="customer-open-register-btn"
                className="lg-btn--prominent inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>{isFa ? 'ثبت‌نام با ایمیل' : 'Register'}</span>
              </button>
            </div>
          </>
        )}
      </div>

      {/* Expandable Account / Auth Body */}
      {panelOpen && (
        <div
          data-testid="customer-account-panel"
          className="border-t border-slate-200/80 bg-white/55 px-4 py-4 sm:px-5 sm:py-5 dark:border-white/10 dark:bg-[#070D1B]/75"
        >
          {/* Global feedback banners */}
          {error && (
            <div
              role="alert"
              data-testid="customer-auth-error"
              className="mb-3.5 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div
              role="status"
              data-testid="customer-auth-notice"
              className="mb-3.5 flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-200"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              <span>{notice}</span>
            </div>
          )}

          {/* ==================== GUEST AUTH TABS ==================== */}
          {!isSignedIn ? (
            <div>
              <div className="mb-4 flex flex-wrap items-center gap-1.5 border-b border-slate-200/80 pb-3 dark:border-white/10">
                {(
                  [
                    { id: 'login', fa: 'ورود با ایمیل و رمز', en: 'Sign In', icon: LogIn },
                    {
                      id: 'register',
                      fa: 'ثبت‌نام + تأیید ایمیل',
                      en: 'Register + Email OTP',
                      icon: UserPlus,
                    },
                    { id: 'reset', fa: 'فراموشی رمز عبور', en: 'Reset Password', icon: KeyRound },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = authTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => openGuestTab(tab.id)}
                      data-testid={`customer-auth-tab-${tab.id}`}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950'
                          : 'border border-slate-300/70 bg-white/70 text-slate-700 hover:border-cyan-500/60 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{isFa ? tab.fa : tab.en}</span>
                    </button>
                  );
                })}
              </div>

              {/* LOGIN FORM */}
              {authTab === 'login' && (
                <form
                  onSubmit={handleLoginSubmit}
                  data-testid="customer-login-form"
                  className="grid max-w-2xl gap-3 sm:grid-cols-2"
                >
                  <div>
                    <label htmlFor="customer-login-email-field" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isFa ? 'ایمیل *' : 'Email *'}
                    </label>
                    <input
                      id="customer-login-email-field"
                      type="email"
                      dir="ltr"
                      required
                      autoComplete="email"
                      data-testid="customer-login-email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="name@example.com"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="customer-login-password-field" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isFa ? 'رمز عبور *' : 'Password *'}
                    </label>
                    <input
                      id="customer-login-password-field"
                      type="password"
                      dir="ltr"
                      required
                      autoComplete="current-password"
                      data-testid="customer-login-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
                    <button
                      type="button"
                      onClick={() => openGuestTab('reset')}
                      className="text-xs font-medium text-cyan-700 hover:underline dark:text-cyan-400"
                    >
                      {isFa ? 'رمز عبور را فراموش کرده‌اید؟' : 'Forgot your password?'}
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      data-testid="customer-login-submit"
                      className="lg-btn--prominent inline-flex min-h-[42px] items-center gap-2 rounded-xl px-5 text-xs font-bold disabled:opacity-50"
                    >
                      <LogIn className="h-4 w-4" />
                      <span>
                        {busy
                          ? isFa
                            ? 'در حال ورود...'
                            : 'Signing in...'
                          : isFa
                            ? 'ورود به حساب فروشگاه'
                            : 'Sign In to Store'}
                      </span>
                    </button>
                  </div>
                </form>
              )}

              {/* REGISTER & RESET PASSWORD FORMS (SHARED EMAIL OTP VERIFICATION) */}
              {(authTab === 'register' || authTab === 'reset') && (
                <form
                  onSubmit={authTab === 'register' ? handleRegisterSubmit : handleResetSubmit}
                  data-testid={
                    authTab === 'register' ? 'customer-register-form' : 'customer-reset-form'
                  }
                  className="max-w-2xl space-y-3.5"
                >
                  {authTab === 'register' && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {isFa ? 'نام و نام خانوادگی *' : 'Full Name *'}
                        </label>
                        <input
                          type="text"
                          required
                          minLength={2}
                          maxLength={100}
                          data-testid="customer-reg-name"
                          aria-label={isFa ? 'نام و نام خانوادگی' : 'Full name'}
                          value={regName}
                          onChange={(e) => setRegName(e.target.value)}
                          placeholder={isFa ? 'مثلاً علی رضایی' : 'e.g. Ali Rezaei'}
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {isFa ? 'شماره تماس (اختیاری)' : 'Phone Number (optional)'}
                        </label>
                        <input
                          type="tel"
                          dir="ltr"
                          maxLength={40}
                          data-testid="customer-reg-phone"
                          aria-label={isFa ? 'شماره تماس' : 'Phone number'}
                          value={regPhone}
                          onChange={(e) => setRegPhone(e.target.value)}
                          placeholder="09123456789"
                          className={INPUT_CLASS}
                        />
                      </div>
                    </div>
                  )}

                  {/* Email + 6-digit OTP Verification Box */}
                  <div className="lg-tile--adaptive space-y-2.5 rounded-xl p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {isFa
                          ? 'ایمیل و احراز هویت با کد ۶ رقمی *'
                          : 'Email Address & 6-Digit Verification *'}
                      </label>
                      {isRegEmailVerified && (
                        <span
                          data-testid="customer-email-verified-badge"
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>{isFa ? 'ایمیل تأیید شد' : 'Email Verified'}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="email"
                        dir="ltr"
                        required
                        data-testid="customer-reg-email"
                        aria-label={isFa ? 'ایمیل برای ثبت‌نام و دریافت کد تأیید' : 'Email for registration and verification code'}
                        value={regEmail}
                        onChange={(e) => {
                          const next = e.target.value;
                          setRegEmail(next);
                          if (next.trim().toLowerCase() !== otpVerifiedEmail) {
                            setOtpVerifiedToken('');
                            setOtpVerifiedEmail('');
                          }
                          setOtpChallengeToken('');
                          setOtpCodeInput('');
                          setOtpLocalError(null);
                          setOtpLocalNotice(null);
                        }}
                        placeholder="name@example.com"
                        className={`${INPUT_CLASS} flex-1`}
                      />
                      {!isRegEmailVerified && (
                        <button
                          type="button"
                          disabled={otpBusy || otpCooldown > 0 || !regEmail.trim()}
                          onClick={() => void handleSendOtp()}
                          data-testid="customer-send-otp-btn"
                          className="lg-btn--prominent inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-xs font-semibold disabled:opacity-50"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          <span>
                            {otpBusy
                              ? isFa
                                ? 'ارسال...'
                                : 'Sending...'
                              : otpCooldown > 0
                                ? isFa
                                  ? `ارسال مجدد (${otpCooldown}s)`
                                  : `Resend (${otpCooldown}s)`
                                : isFa
                                  ? 'ارسال کد تأیید ایمیل'
                                  : 'Send Code'}
                          </span>
                        </button>
                      )}
                    </div>

                    {otpLocalNotice && !isRegEmailVerified && (
                      <p role="status" aria-live="polite" className="rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-2 text-[11px] text-cyan-800 dark:text-cyan-200">
                        {otpLocalNotice}
                      </p>
                    )}

                    {!isRegEmailVerified && otpChallengeToken && (
                      <div className="flex flex-col gap-2 border-t border-slate-200/70 pt-2.5 sm:flex-row dark:border-white/10">
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          maxLength={6}
                          data-testid="customer-otp-input"
                          aria-label={isFa ? 'کد تأیید ایمیل ۶ رقمی' : '6-digit email verification code'}
                          value={otpCodeInput}
                          onChange={(e) => {
                            setOtpCodeInput(
                              normalizeDigitsForPhone(e.target.value).slice(0, 6)
                            );
                            setOtpLocalError(null);
                          }}
                          placeholder="123456"
                          className={`${INPUT_CLASS} flex-1 text-center font-mono font-bold tracking-[0.35em]`}
                        />
                        <button
                          type="button"
                          disabled={otpBusy || otpCodeInput.length !== 6}
                          onClick={() => void handleVerifyOtp()}
                          data-testid="customer-verify-otp-btn"
                          className="lg-btn--prominent inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-50"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>{isFa ? 'تأیید کد ایمیل' : 'Verify Code'}</span>
                        </button>
                      </div>
                    )}

                    {otpLocalError && (
                      <p
                        role="alert"
                        data-testid="customer-otp-error"
                        className="flex items-center gap-1.5 text-[11px] text-rose-600 dark:text-rose-300"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        <span>{otpLocalError}</span>
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {authTab === 'register'
                        ? isFa
                          ? 'رمز عبور (حداقل ۸ کاراکتر شامل حرف و عدد) *'
                          : 'Password (min 8 chars with letter & number) *'
                        : isFa
                          ? 'رمز عبور جدید (حداقل ۸ کاراکتر شامل حرف و عدد) *'
                          : 'New Password (min 8 chars with letter & number) *'}
                    </label>
                    <input
                      type="password"
                      dir="ltr"
                      required
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                      data-testid="customer-reg-password"
                      aria-label={authTab === 'register' ? (isFa ? 'رمز عبور جدید' : 'New password') : (isFa ? 'رمز عبور جدید برای بازنشانی' : 'New password for reset')}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Example1234"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={busy || !isRegEmailVerified}
                      data-testid={
                        authTab === 'register'
                          ? 'customer-register-submit'
                          : 'customer-reset-submit'
                      }
                      className="lg-btn--prominent inline-flex min-h-[42px] items-center gap-2 rounded-xl px-5 text-xs font-bold disabled:opacity-50"
                    >
                      {authTab === 'register' ? (
                        <UserPlus className="h-4 w-4" />
                      ) : (
                        <KeyRound className="h-4 w-4" />
                      )}
                      <span>
                        {busy
                          ? isFa
                            ? 'لطفاً صبر کنید...'
                            : 'Please wait...'
                          : authTab === 'register'
                            ? isFa
                              ? 'تکمیل ثبت‌نام و ورود'
                              : 'Create Account'
                            : isFa
                              ? 'ثبت رمز عبور جدید'
                              : 'Update Password'}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            /* ==================== SIGNED-IN CUSTOMER DASHBOARD ==================== */
            <div>
              {/* Dashboard Tab Row */}
              <div className="mb-4 flex items-center gap-1.5 overflow-x-auto border-b border-slate-200/80 pb-3 dark:border-white/10">
                {(
                  [
                    {
                      id: 'orders' as CustomerDashTab,
                      fa: `سفارشات من (${orders.length})`,
                      en: `My Orders (${orders.length})`,
                      icon: Package,
                    },
                    {
                      id: 'wishlist' as CustomerDashTab,
                      fa: `علاقه‌مندی‌ها (${wishlistProducts.length})`,
                      en: `Wishlist (${wishlistProducts.length})`,
                      icon: Heart,
                    },
                    {
                      id: 'profile' as CustomerDashTab,
                      fa: 'پروفایل و آدرس',
                      en: 'Profile & Address',
                      icon: User,
                    },
                    {
                      id: 'reviews' as CustomerDashTab,
                      fa: `نظرات من (${reviews.length})`,
                      en: `My Reviews (${reviews.length})`,
                      icon: Star,
                    },
                    {
                      id: 'security' as CustomerDashTab,
                      fa: 'امنیت و رمز',
                      en: 'Security',
                      icon: Lock,
                    },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = dashTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDashTab(tab.id)}
                      data-testid={`customer-dash-tab-${tab.id}`}
                      className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950'
                          : 'border border-slate-300/70 bg-white/70 text-slate-700 hover:border-cyan-500/60 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{isFa ? tab.fa : tab.en}</span>
                    </button>
                  );
                })}
              </div>

              {/* ---------- TAB 1: MY ORDERS ---------- */}
              {dashTab === 'orders' && (
                <div data-testid="customer-orders-tab" className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isFa
                        ? 'تمامی سفارش‌های ثبت‌شده با حساب یا ایمیل شما به‌صورت زنده همگام‌سازی می‌شوند.'
                        : 'All orders linked to your account or verified email sync here live.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => void refreshMe()}
                      className="lg-btn--adaptive inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-[11px] font-semibold"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>{isFa ? 'بروزرسانی' : 'Refresh'}</span>
                    </button>
                  </div>

                  {orders.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300/80 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      <ShoppingBag className="mx-auto mb-2 h-6 w-6 opacity-50" />
                      <p>
                        {isFa
                          ? 'هنوز سفارشی ثبت نکرده‌اید. پس از ثبت اولین سفارش، جزئیات، فاکتور و کد رهگیری آن اینجا نمایش داده می‌شود.'
                          : 'No orders yet. Once you place an order, invoices, status, and tracking details will appear here.'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {orders.map((order) => {
                        const statusMeta =
                          ORDER_STATUS_BADGE[order.status] ?? ORDER_STATUS_BADGE.pending;
                        const payMeta =
                          PAYMENT_STATUS_BADGE[
                            order.paymentStatus ??
                              (order.paymentMethod === 'cod' ? 'cod' : 'unpaid')
                          ];
                        const canSubmitProof =
                          order.status !== 'cancelled' &&
                          order.paymentMethod !== 'cod' &&
                          order.paymentStatus !== 'verified';
                        const isProofOpen = proofOrderId === order.id;
                        const isChatOpen = chatOrderId === order.id;

                        return (
                          <article
                            key={order.id}
                            data-testid={`customer-order-card-${order.orderCode}`}
                            className="lg-tile--adaptive space-y-3 rounded-2xl p-4"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200/70 pb-3 dark:border-white/10">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    dir="ltr"
                                    className="font-mono text-sm font-extrabold text-cyan-700 dark:text-cyan-300"
                                  >
                                    {order.orderCode}
                                  </span>
                                  <span
                                    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${statusMeta.cls}`}
                                  >
                                    {isFa ? statusMeta.labelFa : statusMeta.labelEn}
                                  </span>
                                  <span
                                    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${payMeta.cls}`}
                                  >
                                    {isFa ? payMeta.labelFa : payMeta.labelEn}
                                  </span>
                                  {order.couponCode && (
                                    <span className="inline-flex items-center rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                      {order.couponCode}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {new Date(order.createdAt).toLocaleString(
                                    isFa ? 'fa-IR' : 'en-GB'
                                  )}
                                  {order.city ? ` · ${order.city}` : ''}
                                </p>
                              </div>

                              <div className="text-end">
                                <p className="typo-telemetry text-sm font-extrabold tabular-nums text-slate-950 dark:text-white">
                                  {formatShopPrice(
                                    order.totalToman,
                                    order.totalUsd,
                                    order.currency,
                                    language
                                  )}
                                </p>
                                {(order.discountToman ?? 0) > 0 && (
                                  <p className="text-[10px] tabular-nums text-emerald-700 dark:text-emerald-300">
                                    {isFa ? 'تخفیف: ' : 'Saved: '}
                                    {formatShopPrice(
                                      order.discountToman ?? 0,
                                      order.discountUsd ?? 0,
                                      order.currency,
                                      language
                                    )}
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* Courier Tracking Code Banner */}
                            {order.trackingCode && (
                              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/35 bg-sky-500/10 px-3 py-2 text-xs">
                                <div className="flex items-center gap-2 text-sky-900 dark:text-sky-200">
                                  <Truck className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                                  <span className="font-semibold">
                                    {isFa ? 'کد رهگیری مرسوله:' : 'Courier Tracking:'}
                                  </span>
                                  <span dir="ltr" className="font-mono font-bold">
                                    {order.trackingCode}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleCopyTracking(order)}
                                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-sky-500/40 bg-white/70 px-2 text-[11px] font-semibold text-sky-900 dark:bg-slate-900/70 dark:text-sky-200"
                                >
                                  {copiedTrackingId === order.id ? (
                                    <Check className="h-3 w-3 text-emerald-500" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                  <span>
                                    {copiedTrackingId === order.id
                                      ? isFa
                                        ? 'کپی شد'
                                        : 'Copied'
                                      : isFa
                                        ? 'کپی'
                                        : 'Copy'}
                                  </span>
                                </button>
                              </div>
                            )}

                            {/* Items summary */}
                            <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                              {order.items.map((it, idx) => (
                                <li
                                  key={`${it.productId}-${idx}`}
                                  className="flex items-center justify-between gap-2"
                                >
                                  <span className="truncate">
                                    {isFa ? it.titleFa : it.titleEn}
                                    {(it.variantLabelFa || it.variantLabelEn) && (
                                      <span className="ms-1 text-[11px] opacity-75">
                                        ({isFa ? it.variantLabelFa : it.variantLabelEn})
                                      </span>
                                    )}{' '}
                                    × {it.quantity}
                                  </span>
                                  <span className="shrink-0 font-mono text-[11px] tabular-nums">
                                    {formatShopPrice(
                                      it.unitPriceToman * it.quantity,
                                      it.unitPriceUsd * it.quantity,
                                      order.currency,
                                      language
                                    )}
                                  </span>
                                </li>
                              ))}
                            </ul>

                            {order.adminNote && (
                              <p className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-[11px] text-cyan-900 dark:text-cyan-200">
                                <strong>{isFa ? 'یادداشت فروشگاه: ' : 'Store Note: '}</strong>
                                {order.adminNote}
                              </p>
                            )}

                            {/* Action Buttons */}
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => openInvoiceModal(order)}
                                className="lg-btn--adaptive inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold"
                              >
                                <FileText className="h-3.5 w-3.5" />
                                <span>
                                  {order.paymentStatus === 'verified'
                                    ? isFa
                                      ? 'فاکتور رسمی'
                                      : 'Official Invoice'
                                    : isFa
                                      ? 'پیش‌فاکتور'
                                      : 'Proforma Invoice'}
                                </span>
                              </button>

                              {canSubmitProof && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setProofOrderId(isProofOpen ? null : order.id);
                                    setProofRefInput(order.paymentRef || '');
                                  }}
                                  className="lg-btn--adaptive inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                                >
                                  <CreditCard className="h-3.5 w-3.5" />
                                  <span>
                                    {order.paymentRef
                                      ? isFa
                                        ? 'ویرایش کد پیگیری پرداخت'
                                        : 'Update Payment Ref'
                                      : isFa
                                        ? 'ثبت رسید / کد پرداخت'
                                        : 'Submit Payment Proof'}
                                  </span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  setChatOrderId(isChatOpen ? null : order.id)
                                }
                                className="lg-btn--adaptive inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold"
                              >
                                <MessageSquare className="h-3.5 w-3.5" />
                                <span>
                                  {isFa ? 'پیام به پشتیبانی' : 'Order Chat'}
                                  {(order.messages?.length ?? 0) > 0
                                    ? ` (${order.messages?.length ?? 0})`
                                    : ''}
                                </span>
                              </button>
                            </div>

                            {/* Inline Payment Proof Box */}
                            {isProofOpen && (
                              <div className="flex flex-col gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 sm:flex-row">
                                <input
                                  type="text"
                                  dir="ltr"
                                  aria-label={isFa ? 'کد پیگیری تراکنش' : 'Transaction reference number'}
                                  value={proofRefInput}
                                  onChange={(e) => setProofRefInput(e.target.value)}
                                  placeholder={
                                    isFa
                                      ? 'کد پیگیری تراکنش کارت به کارت...'
                                      : 'Transaction reference number...'
                                  }
                                  className={`${INPUT_CLASS} flex-1 font-mono`}
                                />
                                <button
                                  type="button"
                                  disabled={actionBusy || proofRefInput.trim().length < 3}
                                  onClick={() => void handleSendProof(order.id)}
                                  className="lg-btn--prominent inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-50"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>{isFa ? 'ثبت رسید' : 'Submit'}</span>
                                </button>
                              </div>
                            )}

                            {/* Inline Order Support Chat */}
                            {isChatOpen && (
                              <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-white/60 p-3 dark:border-white/10 dark:bg-slate-950/60">
                                {order.messages && order.messages.length > 0 ? (
                                  <div className="max-h-48 space-y-2 overflow-y-auto">
                                    {order.messages.map((m) => (
                                      <div
                                        key={m.id}
                                        className={`rounded-lg px-3 py-2 text-xs ${
                                          m.sender === 'admin'
                                            ? 'border border-cyan-500/30 bg-cyan-500/10 text-cyan-950 dark:text-cyan-100'
                                            : 'border border-slate-200 bg-slate-100/80 text-slate-900 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100'
                                        }`}
                                      >
                                        <div className="mb-0.5 flex items-center justify-between text-[10px] opacity-75">
                                          <span className="font-bold">
                                            {m.sender === 'admin'
                                              ? isFa
                                                ? 'پشتیبانی فروشگاه'
                                                : 'Store Support'
                                              : m.senderName}
                                          </span>
                                          <span>
                                            {new Date(m.createdAt).toLocaleString(
                                              isFa ? 'fa-IR' : 'en-GB'
                                            )}
                                          </span>
                                        </div>
                                        <p className="whitespace-pre-wrap">{m.body}</p>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {isFa
                                      ? 'سؤال یا درخواستی درباره این سفارش دارید؟ اینجا بنویسید.'
                                      : 'Have a question about this order? Write a message below.'}
                                  </p>
                                )}
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    aria-label={isFa ? `پیام پشتیبانی سفارش ${order.orderCode}` : `Support message for order ${order.orderCode}`}
                                    value={chatMsgInput}
                                    onChange={(e) => setChatMsgInput(e.target.value)}
                                    placeholder={
                                      isFa ? 'متن پیام شما...' : 'Write your message...'
                                    }
                                    className={`${INPUT_CLASS} flex-1`}
                                  />
                                  <button
                                    type="button"
                                    disabled={actionBusy || chatMsgInput.trim().length < 2}
                                    onClick={() => void handleSendChat(order.id)}
                                    className="lg-btn--prominent inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-50"
                                  >
                                    <Send className="h-3.5 w-3.5" />
                                    <span>{isFa ? 'ارسال' : 'Send'}</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* ---------- TAB 2: WISHLIST ---------- */}
              {dashTab === 'wishlist' && (
                <div data-testid="customer-wishlist-tab">
                  {wishlistProducts.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300/80 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      <Heart className="mx-auto mb-2 h-6 w-6 opacity-50" />
                      <p>
                        {isFa
                          ? 'لیست علاقه‌مندی‌های شما خالی است. با زدن آیکون قلب روی محصولات، آن‌ها را ذخیره کنید.'
                          : 'Your wishlist is empty. Tap the heart icon on any product to save it here.'}
                      </p>
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {wishlistProducts.map((p) => (
                        <div
                          key={p.id}
                          className="lg-tile--adaptive flex items-center gap-3 rounded-2xl p-3"
                        >
                          <img
                            src={p.imageUrl}
                            alt={isFa ? p.titleFa : p.titleEn}
                            className="h-16 w-16 shrink-0 rounded-xl object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                              {isFa ? p.titleFa : p.titleEn}
                            </p>
                            <p className="mt-0.5 text-xs font-semibold tabular-nums text-cyan-700 dark:text-cyan-300">
                              {formatShopPrice(p.priceToman, p.priceUsd, currency, language)}
                            </p>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => openProductModal(p.id)}
                                className="rounded-lg border border-slate-300 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:border-cyan-500 dark:border-slate-700 dark:text-slate-200"
                              >
                                {isFa ? 'جزئیات' : 'View'}
                              </button>
                              {p.stockCount > 0 && (
                                <button
                                  type="button"
                                  onClick={() => addToCart(p.id, p.variants[0]?.id, 1)}
                                  className="rounded-lg bg-cyan-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-cyan-500"
                                >
                                  {isFa ? '+ سبد' : '+ Cart'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => toggleWishlist(p.id)}
                                className="rounded-lg border border-rose-500/35 px-2 py-1 text-[10px] font-semibold text-rose-600 dark:text-rose-300"
                              >
                                {isFa ? 'حذف' : 'Remove'}
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ---------- TAB 3: PROFILE & ADDRESS ---------- */}
              {dashTab === 'profile' && customer && (
                <form
                  onSubmit={handleProfileSave}
                  data-testid="customer-profile-form"
                  className="max-w-2xl space-y-3.5"
                >
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {isFa
                      ? 'این اطلاعات به‌طور خودکار در فرم تسویه‌حساب پر می‌شوند تا خرید بعدی سریع‌تر انجام شود.'
                      : 'Saved details automatically pre-fill your checkout form for faster ordering.'}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {isFa ? 'نام و نام خانوادگی *' : 'Full Name *'}
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        aria-label={isFa ? 'نام و نام خانوادگی' : 'Full name'}
                        value={profName}
                        onChange={(e) => setProfName(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {isFa ? 'ایمیل تأییدشده' : 'Verified Email'}
                      </label>
                      <input
                        type="email"
                        dir="ltr"
                        disabled
                        aria-label={isFa ? 'ایمیل تأییدشده' : 'Verified email'}
                        value={customer.email}
                        className={`${INPUT_CLASS} cursor-not-allowed opacity-70`}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {isFa ? 'شماره تماس' : 'Phone'}
                      </label>
                      <input
                        type="tel"
                        dir="ltr"
                        aria-label={isFa ? 'شماره تماس' : 'Phone number'}
                        value={profPhone}
                        onChange={(e) => setProfPhone(e.target.value)}
                        placeholder="09123456789"
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {isFa ? 'شهر' : 'City'}
                      </label>
                      <input
                        type="text"
                        aria-label={isFa ? 'شهر' : 'City'}
                        value={profCity}
                        onChange={(e) => setProfCity(e.target.value)}
                        placeholder={isFa ? 'تهران' : 'Tehran'}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {isFa ? 'کد پستی' : 'Postal Code'}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        inputMode="numeric"
                        aria-label={isFa ? 'کد پستی' : 'Postal code'}
                        value={profPostal}
                        onChange={(e) => setProfPostal(e.target.value)}
                        placeholder="1456789012"
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isFa ? 'نشانی کامل ارسال' : 'Full Shipping Address'}
                    </label>
                    <textarea
                      rows={2}
                      aria-label={isFa ? 'نشانی کامل ارسال' : 'Full shipping address'}
                      value={profAddress}
                      onChange={(e) => setProfAddress(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={actionBusy}
                      data-testid="customer-profile-save-btn"
                      className="lg-btn--prominent inline-flex min-h-[42px] items-center gap-2 rounded-xl px-5 text-xs font-bold disabled:opacity-50"
                    >
                      <Check className="h-4 w-4" />
                      <span>
                        {actionBusy
                          ? isFa
                            ? 'در حال ذخیره...'
                            : 'Saving...'
                          : isFa
                            ? 'ذخیره اطلاعات پروفایل'
                            : 'Save Profile'}
                      </span>
                    </button>
                  </div>
                </form>
              )}

              {/* ---------- TAB 4: MY REVIEWS ---------- */}
              {dashTab === 'reviews' && (
                <div data-testid="customer-reviews-tab" className="space-y-3">
                  {reviews.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300/80 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      <Star className="mx-auto mb-2 h-6 w-6 opacity-50" />
                      <p>
                        {isFa
                          ? 'هنوز دیدگاهی روی محصولات ثبت نکرده‌اید.'
                          : 'You have not submitted any product reviews yet.'}
                      </p>
                    </div>
                  ) : (
                    reviews.map((rev) => {
                      const prod = productsById.get(rev.productId);
                      return (
                        <div
                          key={rev.id}
                          className="lg-tile--adaptive space-y-1.5 rounded-2xl p-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              {prod
                                ? isFa
                                  ? prod.titleFa
                                  : prod.titleEn
                                : rev.productId}
                            </span>
                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                                  rev.status === 'approved'
                                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                    : rev.status === 'rejected'
                                      ? 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                                      : 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                {rev.status === 'approved'
                                  ? isFa
                                    ? 'منتشر شده'
                                    : 'Published'
                                  : rev.status === 'rejected'
                                    ? isFa
                                      ? 'رد شده'
                                      : 'Rejected'
                                    : isFa
                                      ? 'در انتظار بررسی'
                                      : 'Pending'}
                              </span>
                              <span className="inline-flex items-center gap-0.5 text-amber-400">
                                {[1, 2, 3, 4, 5].map((s) => (
                                  <Star
                                    key={s}
                                    className={`h-3 w-3 ${
                                      s <= rev.rating
                                        ? 'fill-amber-400 text-amber-400'
                                        : 'text-slate-300 dark:text-slate-600'
                                    }`}
                                  />
                                ))}
                              </span>
                            </div>
                          </div>
                          {rev.title && (
                            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                              {rev.title}
                            </p>
                          )}
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            {rev.comment}
                          </p>
                          {rev.adminReply && (
                            <div className="rounded-lg border-s-2 border-cyan-500 bg-cyan-500/10 px-3 py-1.5 text-[11px] text-cyan-900 dark:text-cyan-200">
                              <strong>{isFa ? 'پاسخ فروشگاه: ' : 'Store Reply: '}</strong>
                              {rev.adminReply}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* ---------- TAB 5: SECURITY / CHANGE PASSWORD ---------- */}
              {dashTab === 'security' && (
                <form
                  onSubmit={handlePasswordChange}
                  data-testid="customer-security-form"
                  className="max-w-lg space-y-3"
                >
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isFa ? 'رمز عبور فعلی *' : 'Current Password *'}
                    </label>
                    <input
                      type="password"
                      dir="ltr"
                      required
                      aria-label={isFa ? 'رمز عبور فعلی' : 'Current password'}
                      value={curPass}
                      onChange={(e) => setCurPass(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isFa
                        ? 'رمز عبور جدید (حداقل ۸ کاراکتر شامل حرف و عدد) *'
                        : 'New Password (min 8 chars with letter & number) *'}
                    </label>
                    <input
                      type="password"
                      dir="ltr"
                      required
                      minLength={8}
                      aria-label={isFa ? 'رمز عبور جدید' : 'New password'}
                      value={newPass}
                      onChange={(e) => setNewPass(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {isFa ? 'تکرار رمز عبور جدید *' : 'Confirm New Password *'}
                    </label>
                    <input
                      type="password"
                      dir="ltr"
                      required
                      minLength={8}
                      aria-label={isFa ? 'تکرار رمز عبور جدید' : 'Confirm new password'}
                      value={confirmPass}
                      onChange={(e) => setConfirmPass(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  {passLocalErr && (
                    <p role="alert" className="text-xs text-rose-600 dark:text-rose-300">
                      {passLocalErr}
                    </p>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={actionBusy}
                      className="lg-btn--prominent inline-flex min-h-[42px] items-center gap-2 rounded-xl px-5 text-xs font-bold disabled:opacity-50"
                    >
                      <Lock className="h-4 w-4" />
                      <span>
                        {actionBusy
                          ? isFa
                            ? 'در حال تغییر...'
                            : 'Updating...'
                          : isFa
                            ? 'تغییر رمز عبور'
                            : 'Update Password'}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
