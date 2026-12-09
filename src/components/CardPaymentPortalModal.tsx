import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  ImagePlus,
  PackageSearch,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { usePortfolioI18n } from '../i18n/translations';
import {
  PAYMENT_STATUS_META,
  formatBankCardNumber,
  formatShopPrice,
  resolveInvoiceNumber,
} from '../shop/shopLogic';
import type { PaymentStatus } from '../shop/shopTypes';
import { useShopStore } from '../store/useShopStore';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';
import { compressReceiptImageFile } from '../utils/receiptImage';
import { useBodyScrollLock } from '../utils/scrollLock';

export const CardPaymentPortalModal: React.FC = () => {
  const { language, isRtl, t } = usePortfolioI18n();
  const isFa = language === 'fa';

  const paymentPortalOpen = useShopStore((s) => s.paymentPortalOpen);
  const drawerMode = useShopStore((s) => s.drawerMode);
  const lastOrder = useShopStore((s) => s.lastOrder);
  const lastOrderPhone = useShopStore((s) => s.lastOrderPhone);
  const trackedOrder = useShopStore((s) => s.trackedOrder);
  const trackedPhoneInput = useShopStore((s) => s.trackedPhoneInput);
  const paymentProofBusy = useShopStore((s) => s.paymentProofBusy);
  const paymentProofError = useShopStore((s) => s.paymentProofError);
  const shopPaymentInstructions = useShopStore((s) => s.paymentInstructions);

  const closePaymentPortal = useShopStore((s) => s.closePaymentPortal);
  const openInvoiceModal = useShopStore((s) => s.openInvoiceModal);
  const openDrawer = useShopStore((s) => s.openDrawer);
  const submitPaymentProof = useShopStore((s) => s.submitPaymentProof);

  const siteSettings = useSiteSettingsStore((s) => s.settings);
  const loadSettings = useSiteSettingsStore((s) => s.loadSettings);

  const activeOrder =
    drawerMode === 'track' && trackedOrder ? trackedOrder : lastOrder ?? trackedOrder;
  const authPhone =
    drawerMode === 'track' && trackedOrder
      ? trackedPhoneInput || lastOrderPhone
      : lastOrderPhone || (lastOrder ? lastOrder.phone : '') || trackedPhoneInput;

  const [paymentRef, setPaymentRef] = useState('');
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | undefined>(undefined);
  const [localError, setLocalError] = useState<string | null>(null);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);
  const [copiedIban, setCopiedIban] = useState(false);
  const [draggingOver, setDraggingOver] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!paymentPortalOpen) return;
    void loadSettings();
  }, [paymentPortalOpen, loadSettings]);

  useEffect(() => {
    if (!paymentPortalOpen || !activeOrder) return;
    setPaymentRef(activeOrder.paymentRef || '');
    setReceiptDataUrl(activeOrder.receiptImageDataUrl);
    setLocalError(null);
    setSubmittedSuccess(false);
  }, [paymentPortalOpen, activeOrder?.orderCode]);

  useBodyScrollLock(Boolean(paymentPortalOpen));

  useEffect(() => {
    if (!paymentPortalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePaymentPortal();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [paymentPortalOpen, closePaymentPortal]);

  if (!paymentPortalOpen || !activeOrder) return null;

  const paymentStatus: PaymentStatus =
    activeOrder.paymentStatus ??
    (activeOrder.paymentMethod === 'cod' ? 'cod' : 'unpaid');
  const statusMeta = PAYMENT_STATUS_META[paymentStatus] ?? PAYMENT_STATUS_META.unpaid;
  const invoiceNumber = resolveInvoiceNumber(activeOrder);

  const rawCard = (
    siteSettings.shopCardNumber ||
    shopPaymentInstructions?.cardNumber ||
    ''
  ).trim();
  const formattedCard = rawCard ? formatBankCardNumber(rawCard) : '';
  const bankName = (
    siteSettings.shopBankName ||
    shopPaymentInstructions?.bankName ||
    ''
  ).trim();
  const cardHolder = (
    siteSettings.shopCardHolder ||
    shopPaymentInstructions?.cardHolder ||
    ''
  ).trim();
  const ibanClean = (
    siteSettings.shopIban ||
    shopPaymentInstructions?.iban ||
    ''
  ).trim();
  const gatewayLink = (
    siteSettings.shopPaymentLink ||
    shopPaymentInstructions?.paymentLink ||
    ''
  ).trim();
  const bankTitle = [bankName, cardHolder].filter(Boolean).join(' · ');

  const handleCopy = async (value: string, kind: 'card' | 'iban') => {
    try {
      await navigator.clipboard.writeText(value);
      if (kind === 'card') {
        setCopiedCard(true);
        window.setTimeout(() => setCopiedCard(false), 1800);
      } else {
        setCopiedIban(true);
        window.setTimeout(() => setCopiedIban(false), 1800);
      }
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const processReceiptFile = async (file: File | null | undefined) => {
    if (!file) return;
    setLocalError(null);
    setCompressing(true);
    try {
      const compressed = await compressReceiptImageFile(file, isFa);
      setReceiptDataUrl(compressed);
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : isFa
            ? 'خطا در پردازش عکس رسید.'
            : 'Could not process receipt image.'
      );
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!authPhone) {
      setLocalError(
        isFa
          ? 'برای ارسال رسید، ابتدا سفارش را از بخش پیگیری با شماره تماس باز کنید.'
          : 'Open this order with phone verification from Order Tracking first.'
      );
      return;
    }

    if (paymentRef.trim().length < 3 && !receiptDataUrl) {
      setLocalError(
        isFa
          ? 'لطفاً عکس رسید کارت‌به‌کارت را آپلود کنید یا شماره پیگیری بانکی را وارد نمایید.'
          : 'Please upload the transfer receipt image or enter your bank tracking number.'
      );
      return;
    }

    const ok = await submitPaymentProof(
      activeOrder.orderCode,
      authPhone,
      paymentRef.trim() || 'RECEIPT-IMG',
      isFa,
      receiptDataUrl
    );
    if (ok) {
      setSubmittedSuccess(true);
    }
  };

  const isSubmittedOrVerified =
    paymentStatus === 'submitted' || paymentStatus === 'verified' || submittedSuccess;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isFa ? 'درگاه پرداخت کارت‌به‌کارت و ارسال رسید' : 'Card-to-Card Payment Portal'}
      data-allow-scroll="true"
      dir={isRtl ? 'rtl' : 'ltr'}
      onClick={closePaymentPortal}
      data-testid="card-payment-portal-modal"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-[#02040a]/80 p-3 backdrop-blur-sm sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="my-auto flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-[#F8FAFC] text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-[#0A0E17] dark:text-slate-100"
      >
        {/* Modal Header */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-[#060B16]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-600/30 bg-cyan-500/10 text-cyan-700 dark:border-cyan-500/30 dark:text-cyan-500">
              <CreditCard className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-950 dark:text-white">
                {isFa ? 'درگاه اختصاصی کارت‌به‌کارت و ثبت رسید' : 'Card-to-Card Payment Portal'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isFa ? 'سفارش' : 'Order'}{' '}
                <span dir="ltr" className="font-mono font-semibold text-cyan-700 dark:text-cyan-500">
                  {activeOrder.orderCode}
                </span>{' '}
                ·{' '}
                <span dir="ltr" className="font-mono">
                  {invoiceNumber}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openInvoiceModal(activeOrder)}
              data-testid="portal-open-invoice-btn"
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:border-cyan-600 hover:text-cyan-700 dark:border-slate-700 dark:bg-[#0B1221] dark:text-slate-200 dark:hover:border-cyan-500 dark:hover:text-cyan-500"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>
                {paymentStatus === 'verified'
                  ? isFa
                    ? 'فاکتور رسمی تاییدشده'
                    : 'Official Invoice'
                  : isFa
                    ? 'پیش‌فاکتور آنی (PDF)'
                    : 'Proforma Invoice'}
              </span>
            </button>
            <button
              type="button"
              onClick={closePaymentPortal}
              aria-label={isFa ? 'بستن' : 'Close'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-cyan-600 hover:text-slate-950 dark:border-slate-800 dark:text-slate-300 dark:hover:border-cyan-500 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Scrollable Two-Column Content */}
        <div
          data-allow-scroll="true"
          className="grid flex-1 gap-5 overflow-y-auto overscroll-contain touch-pan-y p-5 lg:grid-cols-12"
        >
          {/* LEFT / TOP: BANK CARD & AMOUNT SUMMARY */}
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#060B16]">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {isFa ? 'مبلغ قابل واریز' : 'Exact Amount Due'}
                </span>
                <span
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                    statusMeta.tone === 'emerald'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-[#10B981]'
                      : statusMeta.tone === 'cyan'
                        ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-500'
                        : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {isFa ? statusMeta.labelFa : statusMeta.labelEn}
                </span>
              </div>

              <p
                data-testid="portal-amount-due"
                className="mt-3 font-mono text-2xl font-extrabold tabular-nums text-slate-950 dark:text-cyan-500"
              >
                {formatShopPrice(
                  activeOrder.totalToman,
                  activeOrder.totalUsd,
                  activeOrder.currency,
                  language
                )}
              </p>

              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {isFa
                  ? 'پیش‌فاکتور سفارش به شماره '
                  : 'Order proforma '}
                <span dir="ltr" className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                  {invoiceNumber}
                </span>
                {isFa
                  ? ' صادر شد و پس از تایید واریز توسط فروشنده به فاکتور رسمی ارتقا می‌یابد.'
                  : ' is ready and upgrades to a verified paid invoice upon seller approval.'}
              </p>
            </div>

            {/* Bank Card Block */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#060B16]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-950 dark:text-white">
                  {isFa ? '۱. اطلاعات کارت جهت واریز' : '1. Destination Bank Card'}
                </p>
                {bankTitle && (
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {bankTitle}
                  </span>
                )}
              </div>

              {formattedCard ? (
                <div className="rounded-xl border border-cyan-600/25 bg-slate-950 p-4 text-white dark:border-cyan-500/30 dark:bg-[#0B1221]">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>{bankName || (isFa ? 'کارت بانکی فروشنده' : 'Seller Bank Card')}</span>
                    <span>{cardHolder || 'Parsa Vakili'}</span>
                  </div>
                  <p
                    dir="ltr"
                    data-testid="portal-card-number"
                    className="mt-3 font-mono text-lg font-bold tracking-wider tabular-nums text-cyan-500"
                  >
                    {formattedCard}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleCopy(formattedCard.replace(/-/g, ''), 'card')}
                    className="mt-3 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/80 text-xs font-semibold text-slate-100 hover:border-cyan-500 hover:text-cyan-500"
                  >
                    {copiedCard ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span>{t.shop.copied}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>{isFa ? 'کپی شماره کارت ۱۶ رقمی' : 'Copy 16-Digit Card Number'}</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-800 dark:text-amber-200">
                  {isFa
                    ? 'شماره کارت هنوز در پنل ادمین ثبت نشده است. می‌توانید پس از هماهنگی با فروشنده از بخش گفتگوی سفارش، رسید خود را اینجا آپلود کنید.'
                    : 'Seller bank card number has not been entered in Admin yet. You can coordinate via Order Chat or upload your receipt below once paid.'}
                </div>
              )}

              {ibanClean && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-[#090F1E]">
                  <div className="min-w-0">
                    <span className="block text-[10px] text-slate-500">
                      {isFa ? 'شماره شبا' : 'IBAN / Sheba'}
                    </span>
                    <span dir="ltr" className="block truncate font-mono text-xs font-semibold">
                      {ibanClean}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(ibanClean, 'iban')}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-slate-300 px-2.5 text-[11px] font-medium hover:border-cyan-600 dark:border-slate-700"
                  >
                    {copiedIban ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedIban ? t.shop.copied : isFa ? 'کپی' : 'Copy'}</span>
                  </button>
                </div>
              )}

              {gatewayLink && (
                <a
                  href={gatewayLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500 dark:bg-[#10B981] dark:text-[#02040a]"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>{isFa ? 'پرداخت آنلاین مستقیم (درگاه)' : 'Pay via Online Gateway'}</span>
                </a>
              )}
            </div>

            <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-white p-3.5 text-[11px] leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-[#060B16] dark:text-slate-300">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-[#10B981]" />
              <span>
                {isFa
                  ? 'بلافاصله پس از ثبت عکس رسید، ایمیل اطلاع‌رسانی برای فروشنده ارسال می‌شود و پس از تایید، فاکتور رسمی خرید به ایمیل شما ارسال و در همین صفحه فعال خواهد شد.'
                  : 'Once your receipt is uploaded, the seller receives an instant alert. Upon verification, your official paid invoice is emailed automatically.'}
              </span>
            </div>
          </div>

          {/* RIGHT / BOTTOM: RECEIPT IMAGE UPLOAD + TRACKING NUMBER */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#060B16] lg:col-span-7">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                  {isFa ? '۲. آپلود تصویر رسید کارت‌به‌کارت' : '2. Upload Transfer Receipt Image'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {isFa
                    ? 'اسکرین‌شات رسید انتقال وجه (JPG، PNG یا WebP) و در صورت تمایل شماره پیگیری بانکی را ثبت کنید.'
                    : 'Attach a screenshot or photo of your transfer slip (JPG, PNG, or WebP) and optional bank ref code.'}
                </p>
              </div>

              {(localError || paymentProofError) && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                  <span>{localError || paymentProofError}</span>
                </div>
              )}

              {isSubmittedOrVerified && (
                <div
                  data-testid="portal-receipt-success"
                  className="flex items-start gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs text-emerald-800 dark:text-emerald-200"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-[#10B981]" />
                  <div className="space-y-1">
                    <p className="font-bold">
                      {paymentStatus === 'verified'
                        ? isFa
                          ? 'پرداخت شما تایید و فاکتور رسمی صادر شد!'
                          : 'Payment verified and official invoice issued!'
                        : isFa
                          ? 'رسید پرداخت شما با موفقیت ثبت و برای فروشنده ایمیل شد.'
                          : 'Receipt uploaded and seller has been notified via email.'}
                    </p>
                    <p className="opacity-85">
                      {paymentStatus === 'verified'
                        ? isFa
                          ? 'اکنون می‌توانید فاکتور رسمی تاییدشده خرید را با مهر فروشنده مشاهده و پرینت بگیرید.'
                          : 'You can now view and print/save your verified official purchase invoice.'
                        : isFa
                          ? 'پس از بررسی و تایید توسط فروشنده، فاکتور رسمی خرید به‌صورت خودکار صادر خواهد شد.'
                          : 'As soon as the seller confirms the transfer, your official invoice unlocks automatically.'}
                    </p>
                  </div>
                </div>
              )}

              {/* Upload Dropzone / Preview */}
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  data-testid="portal-receipt-file-input"
                  onChange={(e) => void processReceiptFile(e.target.files?.[0])}
                  className="sr-only"
                />

                {receiptDataUrl ? (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#0B1221]">
                    <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#050914]">
                      <img
                        src={receiptDataUrl}
                        alt={isFa ? 'پیش‌نمایش رسید پرداخت' : 'Uploaded receipt preview'}
                        data-testid="portal-receipt-preview-img"
                        className="mx-auto max-h-64 w-full object-contain"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={paymentStatus === 'verified'}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-[11px] font-semibold text-slate-700 hover:border-cyan-600 disabled:opacity-50 dark:border-slate-700 dark:bg-[#090F1E] dark:text-slate-200"
                      >
                        <ImagePlus className="h-3.5 w-3.5" />
                        <span>{isFa ? 'تعویض تصویر رسید' : 'Replace Receipt Image'}</span>
                      </button>
                      {paymentStatus !== 'verified' && (
                        <button
                          type="button"
                          onClick={() => {
                            setReceiptDataUrl(undefined);
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-medium text-rose-500 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{isFa ? 'حذف تصویر' : 'Remove'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDraggingOver(true);
                    }}
                    onDragLeave={() => setDraggingOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDraggingOver(false);
                      void processReceiptFile(e.dataTransfer.files?.[0]);
                    }}
                    className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors ${
                      draggingOver
                        ? 'border-cyan-600 bg-cyan-50/70 dark:border-cyan-500 dark:bg-cyan-500/10'
                        : 'border-slate-300 bg-slate-50/80 hover:border-cyan-600 dark:border-slate-700 dark:bg-[#090F1E] dark:hover:border-cyan-500'
                    }`}
                  >
                    <Upload className="h-7 w-7 text-cyan-700 dark:text-cyan-500" />
                    <p className="mt-2.5 text-xs font-bold text-slate-900 dark:text-white">
                      {compressing
                        ? isFa
                          ? 'در حال بهینه‌سازی تصویر...'
                          : 'Optimizing receipt image...'
                        : isFa
                          ? 'برای آپلود عکس رسید کلیک کنید یا فایل را اینجا بکشید'
                          : 'Click to upload receipt screenshot or drag and drop'}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      JPG, PNG, WebP
                    </p>
                  </div>
                )}
              </div>

              {/* Bank Tracking Ref */}
              <div>
                <label
                  htmlFor="portal-payment-ref"
                  className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {isFa
                    ? 'شماره پیگیری بانکی / ۴ رقم آخر کارت مبدا (اختیاری در صورت آپلود عکس)'
                    : 'Bank Tracking Code / Last 4 Card Digits (Optional if image attached)'}
                </label>
                <input
                  id="portal-payment-ref"
                  type="text"
                  dir="ltr"
                  disabled={paymentStatus === 'verified'}
                  data-testid="portal-payment-ref-input"
                  placeholder={isFa ? 'مثلاً 843219 یا TRX-9091' : 'e.g. TRX-9091'}
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-[#090F1E] dark:text-slate-100 dark:focus:border-cyan-500"
                />
              </div>

              {paymentStatus !== 'verified' && (
                <button
                  type="submit"
                  disabled={paymentProofBusy || compressing}
                  data-testid="portal-submit-receipt-btn"
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 text-xs font-bold text-white transition-colors hover:bg-cyan-700 disabled:opacity-50 dark:bg-cyan-500 dark:text-[#0A0E17] dark:hover:bg-cyan-300"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {paymentProofBusy
                      ? isFa
                        ? 'در حال ثبت و اطلاع‌رسانی...'
                        : 'Submitting & Notifying Seller...'
                      : isSubmittedOrVerified
                        ? isFa
                          ? 'به‌روزرسانی رسید و ارسال مجدد'
                          : 'Update & Resubmit Receipt'
                        : isFa
                          ? 'ثبت نهایی رسید و ارسال به فروشنده'
                          : 'Submit Receipt & Notify Seller'}
                  </span>
                </button>
              )}
            </form>

            {/* Bottom Navigation Actions */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  closePaymentPortal();
                  openDrawer('track');
                }}
                className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 px-3.5 text-xs font-semibold text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:text-slate-200"
              >
                <PackageSearch className="h-4 w-4" />
                <span>{isFa ? 'پیگیری سفارش و گفتگو' : 'Order Tracking & Chat'}</span>
              </button>

              <button
                type="button"
                onClick={() => openInvoiceModal(activeOrder)}
                data-testid="portal-bottom-invoice-btn"
                className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500 dark:bg-[#10B981] dark:text-[#02040a]"
              >
                <FileText className="h-4 w-4" />
                <span>
                  {paymentStatus === 'verified'
                    ? isFa
                      ? 'مشاهده و پرینت فاکتور رسمی'
                      : 'View & Print Official Invoice'
                    : isFa
                      ? 'مشاهده و پرینت پیش‌فاکتور آنی'
                      : 'View & Print Proforma Invoice'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
