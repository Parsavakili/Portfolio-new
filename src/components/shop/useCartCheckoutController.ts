import React, { useEffect, useState } from 'react';
import { usePortfolioI18n } from '../../i18n/translations';
import { useBodyScrollLock } from '../../utils/scrollLock';
import { useAccessibleDialog } from '../../utils/useAccessibleDialog';
import {
  calculateCartTotals,
  formatBankCardNumber,
  normalizeDigitsForPhone,
  resolveShippingPricing,
  validateCheckoutForm,
} from '../../shop/shopLogic';
import type {
  CheckoutFormInput,
  CouponValidationResult,
  ShippingMethod,
} from '../../shop/shopTypes';
import { useCustomerStore } from '../../store/useCustomerStore';
import { useShopStore } from '../../store/useShopStore';
import { useSiteSettingsStore } from '../../store/useSiteSettingsStore';

export const CHECKOUT_INPUT_CLASS =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-[#090F1E] dark:text-slate-100 dark:focus:border-cyan-500';

export const useCartCheckoutController = () => {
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
      setCouponFeedback(
        isFa ? res.messageFa ?? res.messageEn ?? null : res.messageEn ?? null
      );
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
          : document.querySelector<HTMLElement>(
              '#shop-checkout-form input, #shop-checkout-form textarea'
            );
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

  return {
    language,
    isRtl,
    isFa,
    t,
    data,
    drawerOpen,
    drawerMode,
    currency,
    shippingMethod,
    lastOrder,
    lastOrderPhone,
    checkoutBusy,
    checkoutError,
    trackedOrder,
    trackedPhoneFromStore,
    trackBusy,
    trackError,
    paymentProofBusy,
    paymentProofError,
    orderMessageBusy,
    orderMessageError,
    lastOrderEmailSent,
    siteSettings,
    closeDrawer,
    dialogRef,
    setDrawerMode,
    openPaymentPortal,
    openInvoiceModal,
    setShippingMethod,
    updateCartQty,
    removeFromCart,
    submitPaymentProof,
    sendCustomerOrderMessage,
    form,
    setForm,
    fieldErrors,
    setFieldErrors,
    otpChallengeToken,
    setOtpChallengeToken,
    otpCodeInput,
    setOtpCodeInput,
    otpVerifiedEmail,
    setOtpVerifiedToken,
    setOtpVerifiedEmail,
    otpSendBusy,
    otpVerifyBusy,
    otpError,
    setOtpError,
    otpNotice,
    setOtpNotice,
    otpCooldownSec,
    isEmailVerified,
    trackCodeInput,
    setTrackCodeInput,
    trackPhoneInput,
    setTrackPhoneInput,
    copiedCode,
    copiedCard,
    copiedIban,
    paymentRefInput,
    setPaymentRefInput,
    paymentSavedNotice,
    setPaymentSavedNotice,
    chatDraft,
    setChatDraft,
    couponInput,
    setCouponInput,
    appliedCoupon,
    setAppliedCoupon,
    couponBusy,
    couponFeedback,
    setCouponFeedback,
    availableShippingMethods,
    resolvedFormattedCard,
    resolvedBankName,
    resolvedCardHolder,
    resolvedIban,
    resolvedGatewayLink,
    shippingPricing,
    totals,
    handleApplyCoupon,
    handleClearCoupon,
    handleSendEmailOtp,
    handleVerifyEmailOtp,
    handleCheckoutSubmit,
    handleTrackSubmit,
    handleCopyText,
  };
};

export type CartCheckoutController = ReturnType<typeof useCartCheckoutController>;
