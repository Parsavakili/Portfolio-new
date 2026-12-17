import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  KeyRound,
  Mail,
  MessageCircle,
  MessageSquare,
  Minus,
  PackageCheck,
  PackageSearch,
  Phone,
  Plus,
  Send,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { usePortfolioI18n } from '../i18n/translations';
import { useBodyScrollLock } from '../utils/scrollLock';
import { useAccessibleDialog } from '../utils/useAccessibleDialog';
import {
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
  SHIPPING_RATES,
  buildOrderEmailUrl,
  buildOrderTelegramUrl,
  buildOrderWhatsappUrl,
  calculateCartTotals,
  resolveShippingPricing,
  formatBankCardNumber,
  formatShopPrice,
  normalizeDigitsForPhone,
  resolveInvoiceNumber,
  validateCheckoutForm,
} from '../shop/shopLogic';
import type {
  CheckoutFormInput,
  CouponValidationResult,
  PaymentMethod,
  PaymentStatus,
  ShippingMethod,
  ShopOrder,
  TrackedOrderSummary,
} from '../shop/shopTypes';
import { useCustomerStore } from '../store/useCustomerStore';
import { useShopStore } from '../store/useShopStore';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';

const INPUT_CLASS =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-[#090F1E] dark:text-slate-100 dark:focus:border-cyan-500';

export const CartCheckoutDrawer: React.FC = () => {
  const { language, isRtl, t, data } = usePortfolioI18n();
  const isFa = language === 'fa';

  const drawerOpen = useShopStore((s) => s.drawerOpen);
  const drawerMode = useShopStore((s) => s.drawerMode);
  const products = useShopStore((s) => s.products);
  const cart = useShopStore((s) => s.cart);
  const currency = useShopStore((s) => s.currency);
  const shippingMethod = useShopStore((s) => s.shippingMethod);
  const lastOrder = useShopStore((s) => s.lastOrder);
  const lastOrderPhone = useShopStore((s) => s.lastOrderPhone);
  const checkoutBusy = useShopStore((s) => s.checkoutBusy);
  const checkoutError = useShopStore((s) => s.checkoutError);
  const trackedOrder = useShopStore((s) => s.trackedOrder);
  const trackedPhoneFromStore = useShopStore((s) => s.trackedPhoneInput);
  const trackBusy = useShopStore((s) => s.trackBusy);
  const trackError = useShopStore((s) => s.trackError);
  const paymentProofBusy = useShopStore((s) => s.paymentProofBusy);
  const paymentProofError = useShopStore((s) => s.paymentProofError);
  const orderMessageBusy = useShopStore((s) => s.orderMessageBusy);
  const orderMessageError = useShopStore((s) => s.orderMessageError);
  const shopPaymentInstructions = useShopStore((s) => s.paymentInstructions);
  const lastOrderEmailSent = useShopStore((s) => s.lastOrderEmailSent);

  const siteSettings = useSiteSettingsStore((s) => s.settings);
  const loadSettings = useSiteSettingsStore((s) => s.loadSettings);

  const closeDrawer = useShopStore((s) => s.closeDrawer);
  const dialogRef = useAccessibleDialog(drawerOpen, closeDrawer);
  const setDrawerMode = useShopStore((s) => s.setDrawerMode);
  const openPaymentPortal = useShopStore((s) => s.openPaymentPortal);
  const openInvoiceModal = useShopStore((s) => s.openInvoiceModal);
  const setShippingMethod = useShopStore((s) => s.setShippingMethod);
  const updateCartQty = useShopStore((s) => s.updateCartQty);
  const removeFromCart = useShopStore((s) => s.removeFromCart);
  const sendCheckoutEmailOtp = useShopStore((s) => s.sendCheckoutEmailOtp);
  const verifyCheckoutEmailOtp = useShopStore((s) => s.verifyCheckoutEmailOtp);
  const submitOrder = useShopStore((s) => s.submitOrder);
  const trackOrder = useShopStore((s) => s.trackOrder);
  const submitPaymentProof = useShopStore((s) => s.submitPaymentProof);
  const sendCustomerOrderMessage = useShopStore((s) => s.sendCustomerOrderMessage);
  const validateCoupon = useShopStore((s) => s.validateCoupon);
  const signedInCustomer = useCustomerStore((s) => s.customer);

  const [form, setForm] = useState<CheckoutFormInput>({
    customerName: '',
    phone: '',
    email: '',
    city: '',
    postalCode: '',
    address: '',
    shippingMethod: 'post',
    paymentMethod: 'card_to_card',
    notes: '',
  });
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof CheckoutFormInput, string>>
  >({});

  const [otpChallengeToken, setOtpChallengeToken] = useState('');
  const [otpCodeInput, setOtpCodeInput] = useState('');
  const [otpVerifiedToken, setOtpVerifiedToken] = useState('');
  const [otpVerifiedEmail, setOtpVerifiedEmail] = useState('');
  const [otpSendBusy, setOtpSendBusy] = useState(false);
  const [otpVerifyBusy, setOtpVerifyBusy] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [otpCooldownSec, setOtpCooldownSec] = useState(0);

  const [trackCodeInput, setTrackCodeInput] = useState('');
  const [trackPhoneInput, setTrackPhoneInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);
  const [copiedIban, setCopiedIban] = useState(false);
  const [paymentRefInput, setPaymentRefInput] = useState('');
  const [paymentSavedNotice, setPaymentSavedNotice] = useState(false);
  const [chatDraft, setChatDraft] = useState('');

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<CouponValidationResult | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponFeedback, setCouponFeedback] = useState<string | null>(null);

  const availableShippingMethods: ShippingMethod[] =
    siteSettings.shopEnableExpressShipping
      ? ['post', 'express', 'pickup']
      : ['post', 'pickup'];

  useEffect(() => {
    if (!siteSettings.shopEnableExpressShipping && shippingMethod === 'express') {
      setShippingMethod('post');
      return;
    }
    setForm((prev) => ({ ...prev, shippingMethod }));
  }, [shippingMethod, siteSettings.shopEnableExpressShipping, setShippingMethod]);

  useEffect(() => {
    if (otpCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldownSec((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldownSec]);

  useBodyScrollLock(drawerOpen);

  useEffect(() => {
    if (!drawerOpen) return;
    void loadSettings();
  }, [drawerOpen, loadSettings]);

  // Auto-fill checkout fields from signed-in customer profile when empty
  useEffect(() => {
    if (!drawerOpen || !signedInCustomer) return;
    setForm((prev) => ({
      ...prev,
      customerName: prev.customerName || signedInCustomer.fullName || '',
      phone: prev.phone || signedInCustomer.phone || '',
      email: prev.email || signedInCustomer.email || '',
      city: prev.city || signedInCustomer.city || '',
      postalCode: prev.postalCode || signedInCustomer.postalCode || '',
      address: prev.address || signedInCustomer.address || '',
    }));
  }, [drawerOpen, signedInCustomer]);

  if (!drawerOpen) return null;

  const resolvedCardNumber = (
    siteSettings.shopCardNumber ||
    shopPaymentInstructions?.cardNumber ||
    ''
  ).trim();
  const resolvedFormattedCard = resolvedCardNumber
    ? formatBankCardNumber(resolvedCardNumber)
    : '';
  const resolvedBankName = (
    siteSettings.shopBankName ||
    shopPaymentInstructions?.bankName ||
    ''
  ).trim();
  const resolvedCardHolder = (
    siteSettings.shopCardHolder ||
    shopPaymentInstructions?.cardHolder ||
    ''
  ).trim();
  const resolvedIban = (
    siteSettings.shopIban ||
    shopPaymentInstructions?.iban ||
    ''
  ).trim();
  const resolvedGatewayLink = (
    siteSettings.shopPaymentLink ||
    shopPaymentInstructions?.paymentLink ||
    ''
  ).trim();

  const shippingPricing = resolveShippingPricing(siteSettings);
  const baseTotals = calculateCartTotals(
    cart,
    products,
    form.shippingMethod,
    shippingPricing
  );
  const totals = calculateCartTotals(
    cart,
    products,
    form.shippingMethod,
    shippingPricing,
    appliedCoupon?.valid
      ? {
          discountToman: appliedCoupon.discountToman,
          discountUsd: appliedCoupon.discountUsd,
        }
      : undefined
  );

  const handleApplyCoupon = async () => {
    const clean = couponInput.trim();
    if (!clean) return;
    setCouponBusy(true);
    setCouponFeedback(null);
    const res = await validateCoupon(
      clean,
      baseTotals.subtotalToman,
      baseTotals.subtotalUsd,
      isFa
    );
    setCouponBusy(false);
    if (!res.valid) {
      setAppliedCoupon(null);
      setCouponFeedback(isFa ? res.messageFa ?? res.messageEn ?? null : res.messageEn ?? null);
      return;
    }
    setAppliedCoupon(res);
    setCouponInput(res.code);
    setCouponFeedback(isFa ? res.messageFa ?? null : res.messageEn ?? null);
  };

  const handleClearCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponFeedback(null);
  };

  const normalizedFormEmail = form.email.trim().toLowerCase();
  const isVerifiedByCustomerAccount = Boolean(
    signedInCustomer &&
      signedInCustomer.emailVerified &&
      signedInCustomer.email.trim().toLowerCase() === normalizedFormEmail &&
      normalizedFormEmail.length > 0
  );
  const isEmailVerified =
    isVerifiedByCustomerAccount ||
    Boolean(
      otpVerifiedToken &&
        otpVerifiedEmail &&
        otpVerifiedEmail === normalizedFormEmail
    );

  const handleSendEmailOtp = async () => {
    const emailTrimmed = form.email.trim();
    if (!emailTrimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      setFieldErrors((prev) => ({
        ...prev,
        email: isFa
          ? 'ابتدا یک ایمیل معتبر وارد کنید.'
          : 'Please enter a valid email address first.',
      }));
      return;
    }
    setOtpSendBusy(true);
    setOtpError(null);
    setOtpNotice(null);
    setFieldErrors((prev) => ({ ...prev, email: undefined }));

    const result = await sendCheckoutEmailOtp(emailTrimmed, isFa);
    setOtpSendBusy(false);
    if (!result.ok || !result.challengeToken) {
      setOtpError(result.error ?? null);
      if (result.cooldownSeconds && result.cooldownSeconds > 0) {
        setOtpCooldownSec(result.cooldownSeconds);
      }
      return;
    }
    setOtpChallengeToken(result.challengeToken);
    setOtpCodeInput('');
    setOtpCooldownSec(result.cooldownSeconds ?? 45);
    setOtpNotice(
      isFa
        ? `کد ورود ۶ رقمی به ${emailTrimmed} ارسال شد. صندوق ورودی (و پوشه Spam) را بررسی کنید.`
        : `A 6-digit verification code was sent to ${emailTrimmed}. Check your inbox (and spam folder).`
    );
  };

  const handleVerifyEmailOtp = async () => {
    const emailTrimmed = form.email.trim();
    const digits = normalizeDigitsForPhone(otpCodeInput);
    if (digits.length !== 6) {
      setOtpError(
        isFa
          ? 'لطفاً کد ۶ رقمی ارسال‌شده به ایمیل را کامل وارد کنید.'
          : 'Please enter the full 6-digit code sent to your email.'
      );
      return;
    }
    if (!otpChallengeToken) {
      setOtpError(
        isFa
          ? 'ابتدا دکمه «ارسال کد ورود» را بزنید.'
          : 'Please request a verification code first.'
      );
      return;
    }

    setOtpVerifyBusy(true);
    setOtpError(null);
    const result = await verifyCheckoutEmailOtp(
      emailTrimmed,
      digits,
      otpChallengeToken,
      isFa
    );
    setOtpVerifyBusy(false);
    if (!result.ok || !result.verificationToken) {
      setOtpError(result.error ?? null);
      return;
    }
    setOtpVerifiedToken(result.verificationToken);
    setOtpVerifiedEmail(emailTrimmed.toLowerCase());
    setOtpChallengeToken('');
    setOtpCodeInput('');
    setOtpNotice(null);
    setOtpError(null);
    setFieldErrors((prev) => ({ ...prev, email: undefined }));
  };

  const handleCheckoutSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const check = validateCheckoutForm(form, language);
    const nextErrors = { ...check.errors };
    if (!nextErrors.email && !isEmailVerified) {
      nextErrors.email = isFa
        ? 'ابتدا کد ورود ارسال‌شده به ایمیل خود را دریافت و تأیید کنید تا اجازه ادامه و ثبت سفارش داده شود.'
        : 'Please verify the 6-digit code sent to your email before continuing.';
    }
    setFieldErrors(nextErrors);
    const invalidKeys = Object.keys(nextErrors);
    if (invalidKeys.length > 0) {
      const errorFieldIds: Record<string, string> = {
        customerName: 'checkout-name',
        phone: 'checkout-phone',
        email: 'checkout-email',
        city: 'checkout-city',
        postalCode: 'checkout-postal',
        address: 'checkout-address',
        notes: 'checkout-notes',
      };
      const targetId = errorFieldIds[invalidKeys[0]];
      window.requestAnimationFrame(() => {
        const target = targetId
          ? document.getElementById(targetId)
          : document.querySelector<HTMLElement>('#shop-checkout-form input, #shop-checkout-form textarea');
        target?.focus();
      });
      return;
    }

    const order = await submitOrder(
      {
        ...form,
        emailVerificationToken: otpVerifiedToken,
        ...(appliedCoupon?.valid ? { couponCode: appliedCoupon.code } : {}),
      },
      isFa
    );
    if (order) {
      setTrackCodeInput(order.orderCode);
      setTrackPhoneInput(order.phone);
      setPaymentRefInput(order.paymentRef || '');
      setPaymentSavedNotice(false);
      setChatDraft('');
      setFieldErrors({});
      setOtpChallengeToken('');
      setOtpCodeInput('');
      setOtpVerifiedToken('');
      setOtpVerifiedEmail('');
      setOtpError(null);
      setOtpNotice(null);
      setOtpCooldownSec(0);
      setAppliedCoupon(null);
      setCouponInput('');
      setCouponFeedback(null);
    }
  };

  const handleTrackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await trackOrder(trackCodeInput, trackPhoneInput, isFa);
    if (ok) {
      setPaymentSavedNotice(false);
    }
  };

  const handleCopyText = async (
    value: string,
    target: 'code' | 'card' | 'iban'
  ) => {
    try {
      await navigator.clipboard.writeText(value);
      if (target === 'code') {
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 1800);
      } else if (target === 'card') {
        setCopiedCard(true);
        window.setTimeout(() => setCopiedCard(false), 1800);
      } else {
        setCopiedIban(true);
        window.setTimeout(() => setCopiedIban(false), 1800);
      }
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const renderStatusPill = (status: keyof typeof ORDER_STATUS_META) => {
    const meta = ORDER_STATUS_META[status] ?? ORDER_STATUS_META.pending;
    const toneClass =
      meta.tone === 'emerald'
        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-[#10B981]'
        : meta.tone === 'amber'
          ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
          : meta.tone === 'rose'
            ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
            : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-500';

    return (
      <span
        className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${toneClass}`}
      >
        {isFa ? meta.labelFa : meta.labelEn}
      </span>
    );
  };

  const renderPaymentStatusPill = (pStatus?: PaymentStatus) => {
    const resolved = pStatus ?? 'unpaid';
    const meta = PAYMENT_STATUS_META[resolved] ?? PAYMENT_STATUS_META.unpaid;
    const toneClass =
      meta.tone === 'emerald'
        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-[#10B981]'
        : meta.tone === 'amber'
          ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
          : meta.tone === 'cyan'
            ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-500'
            : 'border-slate-500/40 bg-slate-500/10 text-slate-700 dark:text-slate-300';

    return (
      <span
        data-testid="order-payment-status-pill"
        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${toneClass}`}
      >
        {isFa ? meta.labelFa : meta.labelEn}
      </span>
    );
  };

  const renderPaymentAndCommsPanel = (
    order: ShopOrder | TrackedOrderSummary,
    authPhone: string
  ) => {
    const paymentStatus: PaymentStatus =
      order.paymentStatus ?? (order.paymentMethod === 'cod' ? 'cod' : 'unpaid');
    const formattedCard = resolvedFormattedCard;
    const ibanClean = resolvedIban;
    const gatewayLink = resolvedGatewayLink;
    const hasConfiguredPaymentMethod = Boolean(
      gatewayLink || formattedCard || ibanClean
    );

    const telegramHref = buildOrderTelegramUrl(
      siteSettings.telegram || data.profile.telegram,
      order,
      language
    );
    const whatsappHref = siteSettings.shopSupportWhatsapp.trim()
      ? buildOrderWhatsappUrl(siteSettings.shopSupportWhatsapp, order, language)
      : null;
    const emailHref = buildOrderEmailUrl(
      siteSettings.email || data.profile.email,
      order,
      language
    );
    const phoneHref = siteSettings.phone.trim() || data.profile.phone;
    const messages = order.messages ?? [];

    return (
      <div className="space-y-4">
        {/* 1. PAYMENT INSTRUCTIONS & RECEIPT REF */}
        <div className="lg-tile--adaptive space-y-3 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-slate-950 dark:text-white">
              <CreditCard className="h-4 w-4 text-cyan-700 dark:text-cyan-300" />
              <span>
                {isFa ? 'پرداخت هزینه سفارش' : 'Order Payment'}
              </span>
            </div>
            {renderPaymentStatusPill(paymentStatus)}
          </div>

          <div className="lg-tile--adaptive flex items-center justify-between rounded-xl px-3 py-2">
            <span className="text-slate-600 dark:text-slate-300">
              {isFa ? 'مبلغ قابل پرداخت' : 'Amount Due'}
            </span>
            <span className="typo-telemetry text-sm font-bold tabular-nums text-cyan-700 dark:text-cyan-300">
              {formatShopPrice(
                order.totalToman,
                order.totalUsd,
                order.currency,
                language
              )}
            </span>
          </div>

          {/* Quick Launch: Official/Proforma Invoice & Dedicated Card Payment Portal */}
          <div className="flex flex-wrap gap-2">
            {order.paymentMethod !== 'cod' && paymentStatus !== 'verified' && (
              <button
                type="button"
                onClick={openPaymentPortal}
                data-testid="open-payment-portal-btn"
                className="lg-btn--prominent typo-hud inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-center text-[11px] font-semibold sm:h-9 sm:whitespace-nowrap"
              >
                <CreditCard className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {isFa
                    ? 'درگاه کارت‌به‌کارت و آپلود رسید'
                    : 'Card Portal & Receipt Upload'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openInvoiceModal(order)}
              data-testid="open-invoice-modal-btn"
              className="lg-btn--adaptive typo-hud inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-center text-[11px] font-semibold sm:h-9 sm:whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>
                {paymentStatus === 'verified'
                  ? isFa
                    ? `فاکتور رسمی (${resolveInvoiceNumber(order)})`
                    : `Official Invoice (${resolveInvoiceNumber(order)})`
                  : isFa
                    ? `پیش‌فاکتور (${resolveInvoiceNumber(order)})`
                    : `Proforma Invoice (${resolveInvoiceNumber(order)})`}
              </span>
            </button>
          </div>

          {order.receiptImageDataUrl && (
            <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-[#060B16]">
              <p className="mb-1.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                {isFa ? 'تصویر رسید ثبت‌شده:' : 'Uploaded Transfer Receipt:'}
              </p>
              <img
                src={order.receiptImageDataUrl}
                alt={isFa ? 'رسید پرداخت سفارش' : 'Order receipt'}
                className="max-h-36 w-full rounded border border-slate-200 object-contain dark:border-slate-800"
              />
            </div>
          )}

          {paymentStatus === 'verified' ? (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-emerald-700 dark:text-[#10B981]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                {isFa
                  ? 'پرداخت شما توسط فروشنده تأیید شده است و فاکتور رسمی خرید آماده چاپ/دانلود است.'
                  : 'Your payment has been verified and your official purchase invoice is ready.'}
              </span>
            </div>
          ) : order.paymentMethod === 'cod' ? (
            <p className="leading-relaxed text-slate-600 dark:text-slate-300">
              {isFa
                ? 'روش «پرداخت در محل» انتخاب شده است. هزینه هنگام تحویل مرسوله تسویه می‌شود.'
                : 'Cash/POS on delivery is selected. You will pay upon inspection at delivery.'}
            </p>
          ) : (
            <div className="space-y-3">
              {gatewayLink && (
                <a
                  href={gatewayLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 dark:bg-[#10B981] dark:text-[#02040a]"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>
                    {isFa
                      ? 'پرداخت آنلاین از طریق درگاه'
                      : 'Pay via Online Gateway'}
                  </span>
                </a>
              )}

              {(formattedCard || ibanClean) && (
                <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-[#060B16]">
                  {resolvedBankName || resolvedCardHolder ? (
                    <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      {resolvedBankName}
                      {resolvedBankName && resolvedCardHolder ? ' · ' : ''}
                      {resolvedCardHolder}
                    </p>
                  ) : null}

                  {formattedCard && (
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="block text-[10px] text-slate-500">
                          {isFa ? 'شماره کارت' : 'Card Number'}
                        </span>
                        <span
                          dir="ltr"
                          data-testid="receipt-card-number"
                          className="typo-spec text-sm font-bold tracking-wider text-slate-950 dark:text-white"
                        >
                          {formattedCard}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyText(formattedCard.replace(/-/g, ''), 'card')
                        }
                        className="inline-flex h-7 items-center gap-1 rounded border border-slate-300 px-2 font-mono text-[10px] text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:text-slate-200"
                      >
                        {copiedCard ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{copiedCard ? t.shop.copied : isFa ? 'کپی کارت' : 'Copy'}</span>
                      </button>
                    </div>
                  )}

                  {ibanClean && (
                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 dark:border-slate-800/80">
                      <div className="min-w-0">
                        <span className="block text-[10px] text-slate-500">
                          {isFa ? 'شماره شبا' : 'IBAN'}
                        </span>
                        <span
                          dir="ltr"
                          className="typo-spec block truncate text-[11px] font-semibold text-slate-800 dark:text-slate-200"
                        >
                          {ibanClean}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyText(ibanClean, 'iban')}
                        className="inline-flex h-7 shrink-0 items-center gap-1 rounded border border-slate-300 px-2 font-mono text-[10px] text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:text-slate-200"
                      >
                        {copiedIban ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{copiedIban ? t.shop.copied : isFa ? 'کپی شبا' : 'Copy'}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {!hasConfiguredPaymentMethod && (
                <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
                  {(isFa
                    ? siteSettings.shopPaymentInstructionsFa
                    : siteSettings.shopPaymentInstructionsEn
                  ).trim() ||
                    (isFa
                      ? 'سفارش شما با موفقیت ثبت شده است. برای دریافت شماره کارت/درگاه و هماهنگی واریز، از دکمه‌های ارتباط مستقیم یا گفتگوی زیر پیام ارسال کنید.'
                      : 'Your order is reserved. Use the direct contact buttons or order chat below to receive transfer/gateway details.')}
                </p>
              )}

              {/* Submit Payment Reference Form */}
              <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  {isFa
                    ? 'پس از واریز، کد پیگیری / ۴ رقم آخر کارت مبدا را ثبت کنید:'
                    : 'Already paid? Submit your bank tracking ref / last 4 card digits:'}
                </p>

                {order.paymentRef && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-2 text-[11px] text-cyan-900 dark:text-cyan-200">
                    <span>
                      {isFa ? 'کد پیگیری ثبت‌شده:' : 'Submitted Ref:'}{' '}
                      <strong dir="ltr" className="font-mono">
                        {order.paymentRef}
                      </strong>
                    </span>
                    {order.paymentSubmittedAt && (
                      <span className="font-mono text-[10px] opacity-75">
                        {new Date(order.paymentSubmittedAt).toLocaleTimeString()}
                      </span>
                    )}
                  </div>
                )}

                {paymentProofError && (
                  <p role="alert" className="text-[11px] text-rose-500">{paymentProofError}</p>
                )}
                {paymentSavedNotice && (
                  <p role="status" aria-live="polite" className="text-[11px] text-emerald-600 dark:text-emerald-400">
                    {isFa
                      ? 'شماره پیگیری پرداخت برای فروشنده ارسال و ثبت شد.'
                      : 'Payment reference sent to seller.'}
                  </p>
                )}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!paymentRefInput.trim() || !authPhone) return;
                    const ok = await submitPaymentProof(
                      order.orderCode,
                      authPhone,
                      paymentRefInput,
                      isFa
                    );
                    if (ok) {
                      setPaymentSavedNotice(true);
                    }
                  }}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <input
                    type="text"
                    dir="ltr"
                    required
                    aria-label={isFa ? 'شماره پیگیری پرداخت' : 'Payment reference number'}
                    data-testid="payment-ref-input"
                    placeholder={
                      isFa ? 'مثلاً 843219 یا TRX-...' : 'e.g. TRX-843219'
                    }
                    value={paymentRefInput}
                    onChange={(e) => setPaymentRefInput(e.target.value)}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                  <button
                    type="submit"
                    disabled={paymentProofBusy || !authPhone}
                    data-testid="submit-payment-ref-btn"
                    className="typo-hud inline-flex h-10 shrink-0 items-center justify-center rounded-lg bg-slate-950 px-3 text-[11px] font-semibold text-white hover:bg-cyan-700 disabled:opacity-50 sm:h-8 dark:bg-cyan-500 dark:text-[#0A0E17]"
                  >
                    {paymentProofBusy
                      ? isFa
                        ? 'ثبت...'
                        : 'Saving...'
                      : isFa
                        ? 'ثبت فیش پرداخت'
                        : 'Submit Proof'}
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>

        {/* 2. DIRECT CONTACT CHANNELS + ORDER CHAT */}
        <div className="space-y-3 rounded-xl border border-slate-200 p-4 text-xs dark:border-slate-800">
          <p className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
            <MessageSquare className="h-4 w-4 text-cyan-700 dark:text-cyan-500" />
            <span>
              {isFa ? 'ارتباط مستقیم با فروشنده' : 'Direct Seller Communication'}
            </span>
          </p>

          <div className="grid grid-cols-2 gap-2">
            {telegramHref && (
              <a
                href={telegramHref}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="order-telegram-link"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-cyan-600/40 bg-cyan-500/10 px-2.5 text-[11px] font-semibold text-cyan-800 hover:bg-cyan-500/20 dark:text-cyan-500"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{isFa ? 'ارسال به تلگرام' : 'Telegram DM'}</span>
              </a>
            )}
            {whatsappHref && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-emerald-600/40 bg-emerald-500/10 px-2.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-[#10B981]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>{isFa ? 'واتساپ' : 'WhatsApp'}</span>
              </a>
            )}
            <a
              href={phoneHref}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:bg-[#090F1E] dark:text-slate-200"
            >
              <Phone className="h-3.5 w-3.5" />
              <span>{isFa ? 'تماس تلفنی' : 'Call Seller'}</span>
            </a>
            {emailHref && (
              <a
                href={emailHref}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:bg-[#090F1E] dark:text-slate-200"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>{isFa ? 'ایمیل' : 'Email'}</span>
              </a>
            )}
          </div>

          {/* Bidirectional Built-in Order Chat */}
          <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
            <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {isFa
                ? 'گفتگوی مستقیم روی همین سفارش (ثبت دائمی):'
                : 'Order Message Thread:'}
            </p>

            {messages.length > 0 ? (
              <div className="max-h-44 space-y-2 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-[#060B16]">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] ${
                      msg.sender === 'admin'
                        ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100'
                        : 'border border-cyan-500/30 bg-cyan-500/10 text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    <div className="mb-0.5 flex items-center justify-between gap-2 text-[10px] opacity-75">
                      <span className="font-bold">
                        {msg.sender === 'admin'
                          ? isFa
                            ? 'پارسا وکیلی (فروشنده)'
                            : 'Parsa Vakili (Seller)'
                          : isFa
                            ? 'شما'
                            : 'You'}
                      </span>
                      <span dir="ltr" className="font-mono">
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap leading-relaxed">{msg.body}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isFa
                  ? 'اگر سوالی درباره زمان ارسال، نسخه محصول یا پرداخت دارید همین‌جا بفرستید.'
                  : 'Ask a question about dispatch timing, customization, or payment right here.'}
              </p>
            )}

            {orderMessageError && (
              <p role="alert" className="text-[11px] text-rose-500">{orderMessageError}</p>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!chatDraft.trim() || !authPhone) return;
                const ok = await sendCustomerOrderMessage(
                  order.orderCode,
                  authPhone,
                  chatDraft,
                  isFa
                );
                if (ok) {
                  setChatDraft('');
                }
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                required
                aria-label={isFa ? 'پیام به فروشنده' : 'Message to seller'}
                data-testid="order-chat-input"
                placeholder={
                  isFa ? 'پیام خود را بنویسید...' : 'Write a message to seller...'
                }
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                className={INPUT_CLASS}
              />
              <button
                type="submit"
                disabled={orderMessageBusy || !authPhone}
                data-testid="order-chat-send-btn"
                className="inline-flex h-10 shrink-0 items-center justify-center gap-1 rounded-lg bg-slate-950 px-3.5 text-[11px] font-semibold text-white hover:bg-cyan-700 disabled:opacity-50 sm:h-8 dark:bg-cyan-500 dark:text-[#0A0E17]"
              >
                <Send className="h-3 w-3" />
                <span>{isFa ? 'ارسال' : 'Send'}</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
      data-allow-scroll="true"
      dir={isRtl ? 'rtl' : 'ltr'}
      onClick={closeDrawer}
      className="fixed inset-0 z-50 flex justify-end overscroll-contain bg-[#02040a]/70 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="lg-modal-adaptive flex h-dvh w-full max-w-lg flex-col rounded-s-none sm:rounded-s-3xl text-slate-900 dark:text-slate-100"
      >
        {/* Drawer Header + Mode Switcher */}
        <header className="flex shrink-0 items-center justify-between gap-2.5 border-b border-slate-200/70 bg-white/50 px-4 pb-3.5 pt-[max(0.875rem,var(--pwa-nav-pt))] sm:gap-3 sm:px-5 sm:pb-4 dark:border-white/12 dark:bg-white/[0.03]">
          <div className="flex min-w-0 items-center gap-2">
            <ShoppingBag className="h-5 w-5 shrink-0 text-cyan-700 dark:text-cyan-300" />
            <h3 id="cart-drawer-title" className="truncate text-base font-bold tracking-tight text-slate-950 sm:text-lg dark:text-white">
              {drawerMode === 'cart'
                ? t.shop.cartTitle
                : drawerMode === 'checkout'
                  ? t.shop.checkoutTitle
                  : drawerMode === 'receipt'
                    ? t.shop.receiptTitle
                    : t.shop.trackTitle}
            </h3>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {drawerMode !== 'track' && (
              <button
                type="button"
                onClick={() => setDrawerMode('track')}
                className="lg-btn--adaptive typo-hud inline-flex h-10 items-center gap-1 rounded-full px-3 text-xs font-semibold sm:h-8"
              >
                <PackageSearch className="h-3.5 w-3.5 shrink-0" />
                <span>{t.shop.trackOrderBtn}</span>
              </button>
            )}
            <button
              type="button"
              onClick={closeDrawer}
              aria-label={isFa ? 'بستن' : 'Close'}
              className="lg-btn--adaptive inline-flex h-10 w-10 items-center justify-center rounded-full sm:h-8 sm:w-8"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Scrollable Body */}
        <div
          data-allow-scroll="true"
          className="flex-1 overflow-y-auto overscroll-contain [touch-action:pan-y_pinch-zoom] p-4 sm:p-5"
        >
          {/* ==================== CART VIEW ==================== */}
          {drawerMode === 'cart' && (
            <>
              {totals.resolvedItems.length === 0 ? (
                <div className="py-16 text-center">
                  <ShoppingBag className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
                  <p className="mt-4 text-base text-slate-600 dark:text-slate-300">
                    {t.shop.emptyCart}
                  </p>
                  <button
                    type="button"
                    onClick={closeDrawer}
                    className="lg-btn--prominent typo-hud mt-5 inline-flex h-10 items-center rounded-full px-5 text-sm font-bold"
                  >
                    {t.shop.browseStore}
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Free Shipping Progress Notice */}
                  <div className="lg-tile--adaptive px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200">
                    {totals.freeShippingQualified
                      ? t.shop.freeShippingUnlocked
                      : t.shop.freeShippingRemaining(
                          formatShopPrice(
                            totals.amountToFreeShippingToman,
                            totals.amountToFreeShippingUsd,
                            currency,
                            language
                          )
                        )}
                  </div>

                  {/* Line Items */}
                  <div className="lg-tile--adaptive divide-y divide-slate-200/70 dark:divide-white/10">
                    {totals.resolvedItems.map((line) => (
                      <div key={line.cartKey} className="flex gap-3 p-3.5">
                        <img
                          src={line.product.imageUrl}
                          alt={isFa ? line.product.titleFa : line.product.titleEn}
                          className="h-16 w-20 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-800"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className="truncate text-xs font-bold text-slate-950 dark:text-white">
                              {isFa ? line.product.titleFa : line.product.titleEn}
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                removeFromCart(line.product.id, line.variant?.id)
                              }
                              aria-label={isFa ? 'حذف' : 'Remove item'}
                              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                            >
                              <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                            </button>
                          </div>

                          {line.variant && (
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {isFa ? line.variant.labelFa : line.variant.labelEn}
                            </p>
                          )}

                          <div className="mt-2.5 flex items-center justify-between gap-2">
                            <div className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 sm:h-7 sm:rounded-md dark:border-slate-700 dark:bg-[#090F1E]">
                              <button
                                type="button"
                                onClick={() =>
                                  updateCartQty(
                                    line.product.id,
                                    line.variant?.id,
                                    line.quantity - 1
                                  )
                                }
                                aria-label="Decrease quantity"
                                className="inline-flex h-full w-10 items-center justify-center text-slate-600 hover:text-slate-950 sm:w-7 dark:text-slate-300"
                              >
                                <Minus className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                              </button>
                              <span className="typo-telemetry min-w-[1.8rem] text-center text-xs font-semibold tabular-nums">
                                {line.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={line.quantity >= line.product.stockCount}
                                onClick={() =>
                                  updateCartQty(
                                    line.product.id,
                                    line.variant?.id,
                                    line.quantity + 1
                                  )
                                }
                                aria-label="Increase quantity"
                                className="inline-flex h-full w-10 items-center justify-center text-slate-600 hover:text-slate-950 disabled:opacity-35 sm:w-7 dark:text-slate-300"
                              >
                                <Plus className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                              </button>
                            </div>

                            <span className="typo-telemetry text-xs font-bold tabular-nums text-slate-950 dark:text-white">
                              {formatShopPrice(
                                line.lineToman,
                                line.lineUsd,
                                currency,
                                language
                              )}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Quick Shipping Estimator */}
                  <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                    <p className="mb-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {t.shop.shippingMethod}
                    </p>
                    <div className="space-y-1.5">
                      {availableShippingMethods.map((m) => {
                        const rate =
                          m === 'pickup'
                            ? { ...SHIPPING_RATES.pickup, toman: 0, usd: 0 }
                            : { ...SHIPPING_RATES[m], ...shippingPricing[m] };
                        const isFreePost = m === 'post' && totals.freeShippingQualified;
                        const active = shippingMethod === m;
                        return (
                          <label
                            key={m}
                            className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
                              active
                                ? 'border-cyan-600 bg-cyan-50/70 dark:border-cyan-500 dark:bg-cyan-500/10'
                                : 'border-slate-200 hover:border-slate-300 dark:border-slate-800'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="radio"
                                name="cart-shipping"
                                checked={active}
                                onChange={() => setShippingMethod(m)}
                                className="accent-cyan-600 dark:accent-cyan-500"
                              />
                              <span>{isFa ? rate.labelFa : rate.labelEn}</span>
                            </div>
                            <span className="typo-telemetry text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                              {m === 'pickup' || isFreePost
                                ? t.shop.freeLabel
                                : formatShopPrice(rate.toman, rate.usd, currency, language)}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* ==================== CHECKOUT FORM ==================== */}
          {drawerMode === 'checkout' && (
            <form
              id="shop-checkout-form"
              onSubmit={handleCheckoutSubmit}
              className="space-y-4"
            >
              {checkoutError && (
                <div role="alert" aria-live="assertive" className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                  <span>{checkoutError}</span>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="checkout-name"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    {t.shop.customerName} *
                  </label>
                  <input
                    id="checkout-name"
                    type="text"
                    required
                    placeholder={isFa ? 'مثلاً علی رضایی' : 'e.g. Ali Rezaei'}
                    aria-invalid={Boolean(fieldErrors.customerName)}
                    aria-describedby={fieldErrors.customerName ? 'checkout-name-error' : undefined}
                    value={form.customerName}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, customerName: e.target.value }))
                    }
                    className={INPUT_CLASS}
                  />
                  {fieldErrors.customerName && (
                    <p id="checkout-name-error" role="alert" className="mt-1 text-[11px] text-rose-500">
                      {fieldErrors.customerName}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="checkout-phone"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    {t.shop.phone} *
                  </label>
                  <input
                    id="checkout-phone"
                    type="tel"
                    dir="ltr"
                    required
                    placeholder="09123456789"
                    aria-invalid={Boolean(fieldErrors.phone)}
                    aria-describedby={fieldErrors.phone ? 'checkout-phone-error' : undefined}
                    value={form.phone}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, phone: e.target.value }))
                    }
                    className={INPUT_CLASS}
                  />
                  {fieldErrors.phone && (
                    <p id="checkout-phone-error" role="alert" className="mt-1 text-[11px] text-rose-500">{fieldErrors.phone}</p>
                  )}
                </div>
              </div>

              <div className="lg-tile--adaptive space-y-2.5 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="checkout-email"
                    className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                  >
                    {t.shop.email} *
                  </label>
                  {isEmailVerified && (
                    <span
                      data-testid="checkout-email-verified-badge"
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>{isFa ? 'ایمیل تأیید شد' : 'Verified'}</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="checkout-email"
                    aria-invalid={Boolean(fieldErrors.email || otpError)}
                    aria-describedby={[
                      fieldErrors.email ? 'checkout-email-error' : '',
                      otpError ? 'checkout-otp-error' : '',
                    ].filter(Boolean).join(' ') || undefined}
                    data-testid="checkout-email-input"
                    type="email"
                    dir="ltr"
                    required
                    placeholder="name@example.com"
                    value={form.email}
                    onChange={(e) => {
                      const nextEmail = e.target.value;
                      setForm((prev) => ({ ...prev, email: nextEmail }));
                      if (nextEmail.trim().toLowerCase() !== otpVerifiedEmail) {
                        setOtpVerifiedToken('');
                        setOtpVerifiedEmail('');
                      }
                      setOtpChallengeToken('');
                      setOtpCodeInput('');
                      setOtpError(null);
                      setOtpNotice(null);
                      setFieldErrors((prev) => ({ ...prev, email: undefined }));
                    }}
                    className={`${INPUT_CLASS} flex-1`}
                  />

                  {!isEmailVerified && (
                    <button
                      type="button"
                      disabled={otpSendBusy || otpCooldownSec > 0 || !form.email.trim()}
                      onClick={() => void handleSendEmailOtp()}
                      data-testid="checkout-send-otp-btn"
                      className="lg-btn--prominent inline-flex h-9.5 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-[11px] font-semibold disabled:opacity-50"
                    >
                      <Mail className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {otpSendBusy
                          ? isFa
                            ? 'در حال ارسال...'
                            : 'Sending...'
                          : otpCooldownSec > 0
                            ? isFa
                              ? `ارسال مجدد (${otpCooldownSec}s)`
                              : `Resend (${otpCooldownSec}s)`
                            : otpChallengeToken
                              ? isFa
                                ? 'ارسال مجدد کد'
                                : 'Resend Code'
                              : isFa
                                ? 'ارسال کد ورود'
                                : 'Send Code'}
                      </span>
                    </button>
                  )}
                </div>

                {!isEmailVerified && (
                  <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                    {isFa
                      ? 'برای ادامه خرید و اطمینان از ارسال فاکتور رسمی، ابتدا کد ورود ۶ رقمی به این ایمیل ارسال و بررسی می‌شود.'
                      : 'A 6-digit verification code will be sent to this email and checked before you can proceed.'}
                  </p>
                )}

                {otpNotice && !isEmailVerified && (
                  <p role="status" aria-live="polite" className="rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-2 text-[11px] text-cyan-800 dark:text-cyan-200">
                    {otpNotice}
                  </p>
                )}

                {!isEmailVerified && otpChallengeToken && (
                  <div className="space-y-2 border-t border-slate-200/70 pt-2.5 dark:border-white/10">
                    <label
                      htmlFor="checkout-otp-code"
                      className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-800 dark:text-slate-200"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                      <span>
                        {isFa
                          ? 'کد ورود ۶ رقمی ارسال‌شده به ایمیل را وارد کنید:'
                          : 'Enter the 6-digit code sent to your email:'}
                      </span>
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="checkout-otp-code"
                        data-testid="checkout-otp-input"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        dir="ltr"
                        maxLength={6}
                        placeholder="123456"
                        value={otpCodeInput}
                        onChange={(e) => {
                          const clean = normalizeDigitsForPhone(e.target.value).slice(0, 6);
                          setOtpCodeInput(clean);
                          setOtpError(null);
                        }}
                        className={`${INPUT_CLASS} flex-1 text-center font-mono text-base sm:text-sm font-bold tracking-[0.35em]`}
                      />
                      <button
                        type="button"
                        disabled={otpVerifyBusy || otpCodeInput.length !== 6}
                        onClick={() => void handleVerifyEmailOtp()}
                        data-testid="checkout-verify-otp-btn"
                        className="lg-btn--prominent inline-flex h-9.5 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-4 text-xs font-semibold disabled:opacity-50"
                      >
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {otpVerifyBusy
                            ? isFa
                              ? 'بررسی...'
                              : 'Checking...'
                            : isFa
                              ? 'تأیید و ورود'
                              : 'Verify'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {isEmailVerified && (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                    {isFa
                      ? 'هویت ایمیل شما با موفقیت تأیید شد. فاکتور و وضعیت سفارش به همین ایمیل ارسال می‌شود.'
                      : 'Your email is verified. Order confirmation and invoices will be sent here.'}
                  </p>
                )}

                {otpError && (
                  <p
                    id="checkout-otp-error"
                    role="alert"
                    data-testid="checkout-otp-error"
                    className="flex items-center gap-1.5 text-[11px] text-rose-500"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{otpError}</span>
                  </p>
                )}

                {fieldErrors.email && (
                  <p
                    id="checkout-email-error"
                    role="alert"
                    data-testid="checkout-email-error"
                    className="flex items-center gap-1.5 text-[11px] text-rose-500"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{fieldErrors.email}</span>
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t.shop.shippingMethod}
                </label>
                <div
                  className={`grid gap-2 ${
                    availableShippingMethods.length === 2
                      ? 'sm:grid-cols-2'
                      : 'sm:grid-cols-3'
                  }`}
                >
                  {availableShippingMethods.map((m) => {
                    const rate = SHIPPING_RATES[m];
                    const active = form.shippingMethod === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setShippingMethod(m);
                          setForm((prev) => ({ ...prev, shippingMethod: m }));
                        }}
                        className={`rounded-lg border p-2.5 text-start text-xs transition-colors ${
                          active
                            ? 'border-cyan-600 bg-cyan-50/70 text-cyan-950 dark:border-cyan-500 dark:bg-cyan-500/15 dark:text-cyan-500'
                            : 'border-slate-200 text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:text-slate-300'
                        }`}
                      >
                        <p className="font-semibold">
                          {isFa ? rate.labelFa : rate.labelEn}
                        </p>
                        <p className="mt-0.5 text-[10px] opacity-75">
                          {isFa ? rate.etaFa : rate.etaEn}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {form.shippingMethod !== 'pickup' && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="checkout-city"
                        className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        {t.shop.city} *
                      </label>
                      <input
                        id="checkout-city"
                        type="text"
                        required
                        aria-invalid={Boolean(fieldErrors.city)}
                        aria-describedby={fieldErrors.city ? 'checkout-city-error' : undefined}
                        placeholder={isFa ? 'تهران' : 'Tehran'}
                        value={form.city}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, city: e.target.value }))
                        }
                        className={INPUT_CLASS}
                      />
                      {fieldErrors.city && (
                        <p id="checkout-city-error" role="alert" className="mt-1 text-[11px] text-rose-500">
                          {fieldErrors.city}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="checkout-postal"
                        className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        {t.shop.postalCode} *
                      </label>
                      <input
                        id="checkout-postal"
                        aria-invalid={Boolean(fieldErrors.postalCode)}
                        aria-describedby={fieldErrors.postalCode ? 'checkout-postal-error' : undefined}
                        data-testid="checkout-postal-input"
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        required
                        placeholder={isFa ? 'مثلاً 1456789012' : 'e.g. 1456789012'}
                        value={form.postalCode}
                        onChange={(e) => {
                          setForm((prev) => ({ ...prev, postalCode: e.target.value }));
                          setFieldErrors((prev) => ({ ...prev, postalCode: undefined }));
                        }}
                        className={INPUT_CLASS}
                      />
                      {fieldErrors.postalCode && (
                        <p
                          id="checkout-postal-error"
                          role="alert"
                          data-testid="checkout-postal-error"
                          className="mt-1 text-[11px] text-rose-500"
                        >
                          {fieldErrors.postalCode}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="checkout-address"
                      className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      {t.shop.address} *
                    </label>
                    <textarea
                      id="checkout-address"
                      rows={2}
                      required
                      aria-invalid={Boolean(fieldErrors.address)}
                      aria-describedby={fieldErrors.address ? 'checkout-address-error' : undefined}
                      value={form.address}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, address: e.target.value }))
                      }
                      className={INPUT_CLASS}
                    />
                    {fieldErrors.address && (
                      <p id="checkout-address-error" role="alert" className="mt-1 text-[11px] text-rose-500">
                        {fieldErrors.address}
                      </p>
                    )}
                  </div>
                </>
              )}

              <div>
                <p className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t.shop.paymentMethod}
                </p>
                <div className="space-y-2">
                  {(['card_to_card', 'cod', 'invoice'] as PaymentMethod[]).map((pm) => {
                    const meta = PAYMENT_METHOD_LABELS[pm];
                    const active = form.paymentMethod === pm;
                    return (
                      <label
                        key={pm}
                        className={`block cursor-pointer rounded-lg border p-2.5 text-xs transition-colors ${
                          active
                            ? 'border-cyan-600 bg-cyan-50/70 dark:border-cyan-500 dark:bg-cyan-500/10'
                            : 'border-slate-200 hover:border-slate-300 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-2 font-semibold">
                          <input
                            type="radio"
                            name="payment-method"
                            checked={active}
                            onChange={() =>
                              setForm((prev) => ({ ...prev, paymentMethod: pm }))
                            }
                            className="accent-cyan-600 dark:accent-cyan-500"
                          />
                          <span>{isFa ? meta.labelFa : meta.labelEn}</span>
                        </div>
                        <p className="mt-1 ps-5 text-[11px] text-slate-500 dark:text-slate-400">
                          {isFa ? meta.hintFa : meta.hintEn}
                        </p>
                      </label>
                    );
                  })}
                </div>

                {form.paymentMethod !== 'cod' &&
                  (resolvedFormattedCard || resolvedIban || resolvedGatewayLink) && (
                    <div
                      data-testid="checkout-bank-card-preview"
                      className="mt-3 space-y-2 rounded-xl border border-cyan-600/35 bg-cyan-50/70 p-3.5 text-xs dark:border-cyan-500/35 dark:bg-[#0B1221]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                          <CreditCard className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-400" />
                          <span>
                            {isFa
                              ? 'اطلاعات کارت مقصد جهت واریز'
                              : 'Destination Card for Payment'}
                          </span>
                        </span>
                        {(resolvedBankName || resolvedCardHolder) && (
                          <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            {[resolvedBankName, resolvedCardHolder].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </div>

                      {resolvedFormattedCard && (
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-[#060B16]">
                          <span
                            dir="ltr"
                            data-testid="checkout-card-number"
                            className="typo-spec text-sm font-bold tracking-wider tabular-nums text-cyan-700 dark:text-cyan-400"
                          >
                            {resolvedFormattedCard}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyText(
                                resolvedFormattedCard.replace(/-/g, ''),
                                'card'
                              )
                            }
                            className="inline-flex h-7 items-center gap-1 rounded border border-slate-300 px-2 font-mono text-[10px] font-semibold text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:text-slate-200"
                          >
                            {copiedCard ? (
                              <Check className="h-3 w-3 text-emerald-500" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            <span>{copiedCard ? t.shop.copied : isFa ? 'کپی' : 'Copy'}</span>
                          </button>
                        </div>
                      )}

                      {resolvedIban && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          {isFa ? 'شبا:' : 'IBAN:'}{' '}
                          <span dir="ltr" className="font-mono font-semibold">
                            {resolvedIban}
                          </span>
                        </p>
                      )}
                    </div>
                  )}
              </div>

              <div>
                <label
                  htmlFor="checkout-notes"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {t.shop.orderNotes}
                </label>
                <textarea
                  id="checkout-notes"
                  rows={2}
                  value={form.notes}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  className={INPUT_CLASS}
                />
              </div>
            </form>
          )}

          {/* ==================== ORDER RECEIPT VIEW ==================== */}
          {drawerMode === 'receipt' && lastOrder && (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-[#10B981]">
                  <CheckCircle2 className="h-5 w-5 shrink-0" />
                  <p className="text-sm font-bold">{t.shop.receiptTitle}</p>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-white/80 px-3 py-2.5 dark:bg-[#060B16]/80">
                  <div>
                    <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      {t.shop.orderCodeLabel}
                    </p>
                    <p
                      dir="ltr"
                      data-testid="order-receipt-code"
                      className="typo-spec text-base font-bold text-slate-950 dark:text-cyan-500"
                    >
                      {lastOrder.orderCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyText(lastOrder.orderCode, 'code')}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-300 px-2.5 font-mono text-[11px] font-semibold text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:text-slate-200"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        <span>{t.shop.copied}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>{t.shop.copyCode}</span>
                      </>
                    )}
                  </button>
                </div>

                {lastOrder.email && lastOrderEmailSent !== null && (
                  <p
                    data-testid="receipt-email-status"
                    className={`mt-2.5 flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                      lastOrderEmailSent
                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                        : 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                    }`}
                  >
                    <Mail className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {lastOrderEmailSent
                        ? isFa
                          ? `ایمیل تأیید خرید و پیش‌فاکتور به ${lastOrder.email} ارسال شد.`
                          : `Order confirmation & proforma invoice emailed to ${lastOrder.email}.`
                        : isFa
                          ? 'ایمیل خودکار ارسال نشد؛ جزئیات پرداخت کارت و پیش‌فاکتور چاپی در همین صفحه در دسترس است.'
                          : 'Automatic email could not be delivered yet; full card details and printable invoice are available right here.'}
                    </span>
                  </p>
                )}
              </div>

              {renderPaymentAndCommsPanel(lastOrder, lastOrderPhone || lastOrder.phone)}

              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 text-xs dark:divide-slate-800 dark:border-slate-800">
                {lastOrder.items.map((item, idx) => (
                  <div
                    key={`${item.productId}-${idx}`}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {isFa ? item.titleFa : item.titleEn} × {item.quantity}
                      </p>
                      {(item.variantLabelFa || item.variantLabelEn) && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {isFa ? item.variantLabelFa : item.variantLabelEn}
                        </p>
                      )}
                    </div>
                    <span className="typo-telemetry font-semibold tabular-nums">
                      {formatShopPrice(
                        item.unitPriceToman * item.quantity,
                        item.unitPriceUsd * item.quantity,
                        lastOrder.currency,
                        language
                      )}
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between px-3.5 py-2.5 font-semibold">
                  <span>{t.shop.total}</span>
                  <span className="typo-telemetry tabular-nums text-cyan-700 dark:text-cyan-500">
                    {formatShopPrice(
                      lastOrder.totalToman,
                      lastOrder.totalUsd,
                      lastOrder.currency,
                      language
                    )}
                  </span>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setDrawerMode('track')}
                  className="typo-hud inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:border-cyan-600 dark:border-slate-700 dark:text-slate-200"
                >
                  <PackageSearch className="h-4 w-4" />
                  <span>{t.shop.viewTracking}</span>
                </button>
                <button
                  type="button"
                  onClick={closeDrawer}
                  className="typo-hud inline-flex h-10 flex-1 items-center justify-center rounded-lg bg-slate-950 text-xs font-semibold text-white dark:bg-cyan-500 dark:text-[#0A0E17]"
                >
                  {t.shop.newOrderMore}
                </button>
              </div>
            </div>
          )}

          {/* ==================== ORDER TRACKING VIEW ==================== */}
          {drawerMode === 'track' && (
            <div className="space-y-4">
              <form onSubmit={handleTrackSubmit} className="space-y-3">
                <div>
                  <label
                    htmlFor="track-code"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    {t.shop.orderCodeLabel}
                  </label>
                  <input
                    id="track-code"
                    type="text"
                    dir="ltr"
                    required
                    placeholder={t.shop.trackCodePlaceholder}
                    value={trackCodeInput}
                    onChange={(e) => setTrackCodeInput(e.target.value)}
                    className={`${INPUT_CLASS} font-mono uppercase`}
                  />
                </div>
                <div>
                  <label
                    htmlFor="track-phone"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    {t.shop.phone}
                  </label>
                  <input
                    id="track-phone"
                    type="tel"
                    dir="ltr"
                    required
                    placeholder={t.shop.trackPhonePlaceholder}
                    value={trackPhoneInput}
                    onChange={(e) => setTrackPhoneInput(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>

                {trackError && (
                  <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                    <span>{trackError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={trackBusy}
                  className="typo-hud inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-slate-950 text-xs font-semibold text-white transition-colors hover:bg-cyan-700 disabled:opacity-50 sm:h-10 dark:bg-cyan-500 dark:text-[#0A0E17] dark:hover:bg-cyan-300"
                >
                  <PackageSearch className="h-4 w-4" />
                  <span>{trackBusy ? t.shop.trackingBusy : t.shop.trackSubmit}</span>
                </button>
              </form>

              {trackedOrder && (
                <div
                  data-testid="tracked-order-result"
                  className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs dark:border-slate-800 dark:bg-[#0B1221]"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                    <div>
                      <p className="typo-spec text-sm font-bold text-slate-950 dark:text-cyan-500">
                        {trackedOrder.orderCode}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {trackedOrder.customerName}
                        {trackedOrder.city ? ` · ${trackedOrder.city}` : ''}
                      </p>
                    </div>
                    {renderStatusPill(trackedOrder.status)}
                  </div>

                  {trackedOrder.trackingCode && (
                    <div className="flex items-center gap-2 rounded-lg border border-sky-500/35 bg-sky-500/10 p-2.5 text-[11px] text-sky-900 dark:text-sky-200">
                      <Truck className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
                      <span>
                        <strong>{isFa ? 'کد رهگیری مرسوله: ' : 'Courier Tracking: '}</strong>
                        <span dir="ltr" className="font-mono font-bold">
                          {trackedOrder.trackingCode}
                        </span>
                      </span>
                    </div>
                  )}

                  {trackedOrder.adminNote && (
                    <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 p-2.5 text-[11px] text-cyan-900 dark:text-cyan-200">
                      <PackageCheck className="mb-1 inline-block me-1.5 h-3.5 w-3.5" />
                      {trackedOrder.adminNote}
                    </div>
                  )}

                  <ul className="space-y-1.5">
                    {trackedOrder.items.map((it, idx) => (
                      <li
                        key={`${it.productId}-${idx}`}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="text-slate-700 dark:text-slate-300">
                          {isFa ? it.titleFa : it.titleEn} × {it.quantity}
                        </span>
                        <span className="typo-telemetry tabular-nums">
                          {formatShopPrice(
                            it.unitPriceToman * it.quantity,
                            it.unitPriceUsd * it.quantity,
                            trackedOrder.currency,
                            language
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div className="flex items-center justify-between border-t border-slate-200 pt-2.5 font-semibold dark:border-slate-800">
                    <span>{t.shop.total}</span>
                    <span className="typo-telemetry tabular-nums">
                      {formatShopPrice(
                        trackedOrder.totalToman,
                        trackedOrder.totalUsd,
                        trackedOrder.currency,
                        language
                      )}
                    </span>
                  </div>
                </div>
              )}

              {trackedOrder &&
                renderPaymentAndCommsPanel(
                  trackedOrder,
                  trackedPhoneFromStore || trackPhoneInput || lastOrderPhone
                )}

              <button
                type="button"
                onClick={() => setDrawerMode('cart')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-700 hover:underline dark:text-cyan-500"
              >
                {isRtl ? (
                  <ArrowRight className="h-3.5 w-3.5" />
                ) : (
                  <ArrowLeft className="h-3.5 w-3.5" />
                )}
                <span>{t.shop.backToCart}</span>
              </button>
            </div>
          )}
        </div>

        {/* Sticky Footer Totals & Action for Cart / Checkout */}
        {(drawerMode === 'cart' || drawerMode === 'checkout') &&
          totals.resolvedItems.length > 0 && (
            <footer className="shrink-0 space-y-3 border-t border-slate-200/70 bg-white/55 px-4 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-4 dark:border-white/12 dark:bg-white/[0.03]">
              {/* Promo / Discount Code Box */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <Tag className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      dir="ltr"
                      aria-label={isFa ? 'کد تخفیف' : 'Discount code'}
                      data-testid="checkout-coupon-input"
                      value={couponInput}
                      onChange={(e) => {
                        setCouponInput(e.target.value.toUpperCase());
                        if (appliedCoupon) setAppliedCoupon(null);
                        setCouponFeedback(null);
                      }}
                      placeholder={isFa ? 'کد تخفیف (مثلاً OFF15)' : 'Promo code (e.g. OFF15)'}
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white ps-8 pe-2.5 font-mono text-xs uppercase text-slate-900 placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-[#090F1E] dark:text-slate-100"
                    />
                  </div>
                  {appliedCoupon?.valid ? (
                    <button
                      type="button"
                      onClick={handleClearCoupon}
                      className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 text-[11px] font-semibold text-rose-700 dark:text-rose-300"
                    >
                      {isFa ? 'حذف' : 'Remove'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={couponBusy || !couponInput.trim()}
                      onClick={() => void handleApplyCoupon()}
                      data-testid="checkout-coupon-apply-btn"
                      className="lg-btn--adaptive inline-flex h-9 shrink-0 items-center justify-center rounded-lg px-3 text-[11px] font-semibold disabled:opacity-50"
                    >
                      {couponBusy
                        ? isFa
                          ? 'بررسی...'
                          : 'Checking...'
                        : isFa
                          ? 'اعمال کد'
                          : 'Apply'}
                    </button>
                  )}
                </div>
                {couponFeedback && (
                  <p
                    role={appliedCoupon?.valid ? 'status' : 'alert'}
                    aria-live={appliedCoupon?.valid ? 'polite' : 'assertive'}
                    data-testid="checkout-coupon-feedback"
                    className={`text-[11px] ${
                      appliedCoupon?.valid
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-rose-600 dark:text-rose-300'
                    }`}
                  >
                    {couponFeedback}
                  </p>
                )}
              </div>

              <div className="space-y-1 text-xs">
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>{t.shop.subtotal}</span>
                  <span className="typo-telemetry tabular-nums">
                    {formatShopPrice(
                      totals.subtotalToman,
                      totals.subtotalUsd,
                      currency,
                      language
                    )}
                  </span>
                </div>
                {(totals.discountToman > 0 || totals.discountUsd > 0) && (
                  <div className="flex justify-between font-medium text-emerald-700 dark:text-emerald-300">
                    <span>
                      {isFa ? 'تخفیف' : 'Discount'}
                      {appliedCoupon?.code ? ` (${appliedCoupon.code})` : ''}
                    </span>
                    <span className="typo-telemetry tabular-nums">
                      -
                      {formatShopPrice(
                        totals.discountToman,
                        totals.discountUsd,
                        currency,
                        language
                      )}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>{t.shop.shipping}</span>
                  <span className="typo-telemetry tabular-nums">
                    {totals.shippingToman === 0 && totals.shippingUsd === 0
                      ? t.shop.freeLabel
                      : formatShopPrice(
                          totals.shippingToman,
                          totals.shippingUsd,
                          currency,
                          language
                        )}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-200/70 pt-2 text-sm font-bold text-slate-950 dark:border-white/12 dark:text-white">
                  <span>{t.shop.total}</span>
                  <span className="typo-telemetry tabular-nums text-cyan-700 dark:text-cyan-300">
                    {formatShopPrice(
                      totals.totalToman,
                      totals.totalUsd,
                      currency,
                      language
                    )}
                  </span>
                </div>
              </div>

              {drawerMode === 'cart' ? (
                <button
                  type="button"
                  onClick={() => setDrawerMode('checkout')}
                  data-testid="proceed-checkout-btn"
                  className="lg-btn--prominent typo-hud inline-flex h-11 w-full items-center justify-center rounded-xl text-xs font-semibold sm:h-10"
                >
                  {t.shop.proceedCheckout}
                </button>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setDrawerMode('cart')}
                    className="lg-btn--adaptive typo-hud inline-flex h-11 items-center justify-center rounded-xl px-3.5 text-xs font-semibold sm:h-10"
                  >
                    {t.shop.backToCart}
                  </button>
                  <button
                    type="button"
                    disabled={checkoutBusy}
                    onClick={() => void handleCheckoutSubmit()}
                    data-testid="place-order-submit"
                    className="lg-btn--prominent typo-hud inline-flex h-11 flex-1 items-center justify-center rounded-xl text-xs font-semibold sm:h-10"
                  >
                    {checkoutBusy ? t.shop.placingOrder : t.shop.placeOrder}
                  </button>
                </div>
              )}
            </footer>
          )}
      </div>
    </div>
  );
};
