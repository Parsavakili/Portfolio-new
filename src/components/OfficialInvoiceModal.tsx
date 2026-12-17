import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Clock, FileText, Printer, ShieldCheck, X } from 'lucide-react';
import { usePortfolioI18n } from '../i18n/translations';
import {
  PAYMENT_METHOD_LABELS,
  SHIPPING_RATES,
  formatBankCardNumber,
  formatInvoiceDate,
  formatShopPrice,
  resolveInvoiceNumber,
} from '../shop/shopLogic';
import type { PaymentStatus, ShopOrder } from '../shop/shopTypes';
import { resolveLiveInvoiceOrder } from '../shop/shopLiveSync';
import { useShopStore } from '../store/useShopStore';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';
import { useBodyScrollLock } from '../utils/scrollLock';
import { useAccessibleDialog } from '../utils/useAccessibleDialog';

function isFullShopOrder(order: unknown): order is ShopOrder {
  return Boolean(order && typeof order === 'object' && 'address' in order);
}

export const OfficialInvoiceModal: React.FC = () => {
  const { language, isRtl, data } = usePortfolioI18n();
  const isFa = language === 'fa';

  const invoiceModalOpen = useShopStore((s) => s.invoiceModalOpen);
  const invoiceOrder = useShopStore((s) => s.invoiceOrder);
  const orders = useShopStore((s) => s.orders);
  const drawerMode = useShopStore((s) => s.drawerMode);
  const lastOrder = useShopStore((s) => s.lastOrder);
  const trackedOrder = useShopStore((s) => s.trackedOrder);
  const lastOrderPhone = useShopStore((s) => s.lastOrderPhone);
  const trackedPhoneInput = useShopStore((s) => s.trackedPhoneInput);
  const closeInvoiceModal = useShopStore((s) => s.closeInvoiceModal);
  const shopPaymentInstructions = useShopStore((s) => s.paymentInstructions);

  const siteSettings = useSiteSettingsStore((s) => s.settings);
  const loadSettings = useSiteSettingsStore((s) => s.loadSettings);

  const order = resolveLiveInvoiceOrder(
    invoiceOrder,
    orders,
    lastOrder,
    trackedOrder,
    drawerMode
  );
  const dialogRef = useAccessibleDialog(
    Boolean(invoiceModalOpen && order),
    closeInvoiceModal,
  );

  useBodyScrollLock(Boolean(invoiceModalOpen && order));

  useEffect(() => {
    if (!invoiceModalOpen) return;
    void loadSettings();
  }, [invoiceModalOpen, loadSettings]);

  useEffect(() => {
    if (!invoiceModalOpen || !order) return;
    document.body.classList.add('invoice-print-open');

    return () => {
      document.body.classList.remove('invoice-print-open');
    };
  }, [invoiceModalOpen, order, closeInvoiceModal]);

  if (!invoiceModalOpen || !order || typeof document === 'undefined') return null;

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

  const paymentStatus: PaymentStatus =
    order.paymentStatus ?? (order.paymentMethod === 'cod' ? 'cod' : 'unpaid');
  const isVerified = paymentStatus === 'verified';
  const invoiceNo = resolveInvoiceNumber(order);
  const issuedDate = formatInvoiceDate(
    (isVerified && order.invoiceIssuedAt) || order.createdAt,
    language
  );

  const buyerPhone = isFullShopOrder(order)
    ? order.phone
    : lastOrderPhone || trackedPhoneInput || '';
  const buyerEmail = isFullShopOrder(order) ? order.email : '';
  const buyerAddress = isFullShopOrder(order) ? order.address : '';
  const buyerPostal = isFullShopOrder(order) ? order.postalCode : '';

  const sellerEmail = siteSettings.email.trim() || data.profile.email;
  const sellerPhone = siteSettings.phone.trim() || data.profile.phone;
  const sellerName = isFa ? 'فروشگاه مهندسی پارسا وکیلی' : 'Parsa Vakili Hardware Engineering';

  const modalContent = (
    <div
      id="official-invoice-portal"
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={isFa ? 'فاکتور خرید فروشگاه' : 'Purchase Invoice'}
      data-allow-scroll="true"
      dir={isRtl ? 'rtl' : 'ltr'}
      onClick={closeInvoiceModal}
      data-testid="official-invoice-modal"
      className="fixed inset-0 z-[60] flex flex-col items-center overflow-y-auto overscroll-contain [touch-action:pan-y_pinch-zoom] bg-[#02040a]/85 p-2.5 backdrop-blur-sm sm:p-6"
    >
      {/* Top Action Bar (Hidden when printing) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="lg-surface no-print mb-3 flex w-full max-w-3xl flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 text-white"
      >
        <div className="flex items-center gap-2 text-xs">
          <FileText className="h-4 w-4 text-cyan-300" />
          <span className="font-bold">
            {isVerified
              ? isFa
                ? 'فاکتور رسمی خرید تأییدشده'
                : 'Official Verified Purchase Invoice'
              : isFa
                ? 'پیش‌فاکتور سفارش'
                : 'Proforma Order Invoice'}
          </span>
          <span dir="ltr" className="typo-spec text-cyan-300">
            {invoiceNo}
          </span>
        </div>

        <div className="typo-hud flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            data-testid="invoice-print-btn"
            className="lg-btn--prominent inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-bold"
          >
            <Printer className="h-4 w-4" />
            <span>{isFa ? 'چاپ / ذخیره PDF فاکتور' : 'Print / Save PDF'}</span>
          </button>
          <button
            type="button"
            onClick={closeInvoiceModal}
            aria-label={isFa ? 'بستن فاکتور' : 'Close invoice'}
            className="lg-item inline-flex h-9 w-9 items-center justify-center"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Printable White A4 Invoice Sheet */}
      <article
        id="official-invoice-sheet"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl rounded-xl border border-slate-300 bg-white p-4 text-slate-900 shadow-2xl print:max-w-none print:rounded-none print:border-0 print:p-2 print:shadow-none sm:p-8"
      >
        {/* Document Masthead */}
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {sellerName}
            </p>
            <h1
              data-testid="invoice-document-title"
              className="mt-1 text-xl font-extrabold text-slate-950"
            >
              {isVerified
                ? isFa
                  ? 'فاکتور رسمی فروش کالا و سخت‌افزار'
                  : 'Official Paid Sales Invoice'
                : isFa
                  ? 'پیش‌فاکتور سفارش (در انتظار تأیید واریز)'
                  : 'Proforma Invoice (Pending Verification)'}
            </h1>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold ${
              isVerified
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                : 'border-amber-500 bg-amber-50 text-amber-800'
            }`}
          >
            {isVerified ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            ) : (
              <Clock className="h-4 w-4 text-amber-700" />
            )}
            <span>
              {isVerified
                ? isFa
                  ? 'تأییدشده و تسویه کامل'
                  : 'PAID · VERIFIED'
                : isFa
                  ? 'پیش‌فاکتور — در انتظار تأیید'
                  : 'PROFORMA · UNVERIFIED'}
            </span>
          </div>
        </header>

        {/* Serial & Metadata Bar */}
        <div className="mt-4 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs sm:grid-cols-4">
          <div>
            <span className="block text-[10px] text-slate-500">
              {isFa ? 'شماره فاکتور' : 'Invoice Serial'}
            </span>
            <strong dir="ltr" data-testid="invoice-serial-number" className="typo-spec tabular-nums text-slate-950">
              {invoiceNo}
            </strong>
          </div>
          <div>
            <span className="block text-[10px] text-slate-500">
              {isFa ? 'کد سفارش' : 'Order Code'}
            </span>
            <strong dir="ltr" className="typo-spec tabular-nums text-slate-950">
              {order.orderCode}
            </strong>
          </div>
          <div>
            <span className="block text-[10px] text-slate-500">
              {isFa ? 'تاریخ صدور' : 'Issue Date'}
            </span>
            <strong className="typo-spec tabular-nums text-slate-950">{issuedDate}</strong>
          </div>
          <div>
            <span className="block text-[10px] text-slate-500">
              {isFa ? 'روش و پیگیری پرداخت' : 'Payment Method / Ref'}
            </span>
            <strong className="text-slate-950">
              {isFa
                ? PAYMENT_METHOD_LABELS[order.paymentMethod].labelFa
                : PAYMENT_METHOD_LABELS[order.paymentMethod].labelEn}
              {order.paymentRef ? (
                <>
                  {' · '}
                  <span dir="ltr" className="typo-spec tabular-nums">
                    {order.paymentRef}
                  </span>
                </>
              ) : null}
            </strong>
          </div>
        </div>

        {/* Seller & Buyer Parties */}
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-200 p-3.5 text-xs">
            <p className="mb-1.5 border-b border-slate-200 pb-1 font-bold text-slate-900">
              {isFa ? 'مشخصات فروشنده' : 'Seller Details'}
            </p>
            <p className="font-semibold text-slate-950">{sellerName}</p>
            <p className="mt-1 text-slate-600">
              {isFa ? 'ایمیل:' : 'Email:'}{' '}
              <span dir="ltr" className="font-mono">
                {sellerEmail}
              </span>
            </p>
            {sellerPhone && (
              <p className="mt-0.5 text-slate-600">
                {isFa ? 'تلفن:' : 'Phone:'}{' '}
                <span dir="ltr" className="font-mono">
                  {sellerPhone}
                </span>
              </p>
            )}
            <p className="mt-0.5 text-slate-600">
              {isFa ? 'ارسال:' : 'Shipping:'}{' '}
              {isFa
                ? SHIPPING_RATES[order.shippingMethod].labelFa
                : SHIPPING_RATES[order.shippingMethod].labelEn}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 p-3.5 text-xs">
            <p className="mb-1.5 border-b border-slate-200 pb-1 font-bold text-slate-900">
              {isFa ? 'مشخصات خریدار' : 'Buyer Details'}
            </p>
            <p className="font-semibold text-slate-950">{order.customerName}</p>
            {buyerPhone && (
              <p className="mt-1 text-slate-600">
                {isFa ? 'شماره تماس:' : 'Phone:'}{' '}
                <span dir="ltr" className="font-mono">
                  {buyerPhone}
                </span>
              </p>
            )}
            {buyerEmail && (
              <p className="mt-0.5 text-slate-600">
                {isFa ? 'ایمیل:' : 'Email:'}{' '}
                <span dir="ltr" className="font-mono">
                  {buyerEmail}
                </span>
              </p>
            )}
            <p className="mt-0.5 text-slate-600">
              {order.city ? `${order.city}` : ''}
              {buyerAddress ? ` — ${buyerAddress}` : ''}
              {buyerPostal ? ` (${buyerPostal})` : ''}
            </p>
          </div>
        </div>

        {/* Itemized Table */}
        <div className="mt-5 overflow-x-auto rounded-lg border border-slate-300">
          <table className="w-full min-w-[500px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-300 bg-slate-100 text-slate-700">
                <th className="px-3 py-2.5 text-start font-bold">#</th>
                <th className="px-3 py-2.5 text-start font-bold">
                  {isFa ? 'شرح کالا / نسخه' : 'Item & Variant'}
                </th>
                <th className="px-3 py-2.5 text-center font-bold">
                  {isFa ? 'تعداد' : 'Qty'}
                </th>
                <th className="px-3 py-2.5 text-end font-bold">
                  {isFa ? 'مبلغ واحد' : 'Unit Price'}
                </th>
                <th className="px-3 py-2.5 text-end font-bold">
                  {isFa ? 'جمع کل' : 'Line Total'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {order.items.map((item, idx) => (
                <tr key={`${item.productId}-${idx}`}>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-slate-500">
                    {idx + 1}
                  </td>
                  <td className="px-3 py-2.5">
                    <p className="font-semibold text-slate-950">
                      {isFa ? item.titleFa : item.titleEn}
                    </p>
                    {(item.variantLabelFa || item.variantLabelEn || item.sku) && (
                      <p className="text-[11px] text-slate-500">
                        {isFa
                          ? item.variantLabelFa || item.variantLabelEn
                          : item.variantLabelEn || item.variantLabelFa}
                        {item.sku ? (
                          <>
                            {' · '}
                            <span dir="ltr" className="font-mono tabular-nums">
                              SKU: {item.sku}
                            </span>
                          </>
                        ) : null}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-center font-mono font-semibold tabular-nums">
                    {item.quantity}
                  </td>
                  <td className="px-3 py-2.5 text-end font-mono tabular-nums text-slate-700">
                    {formatShopPrice(
                      item.unitPriceToman,
                      item.unitPriceUsd,
                      order.currency,
                      language
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-end font-mono font-semibold tabular-nums text-slate-950">
                    {formatShopPrice(
                      item.unitPriceToman * item.quantity,
                      item.unitPriceUsd * item.quantity,
                      order.currency,
                      language
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Proforma Payment Card & Transfer Details */}
        {!isVerified &&
          order.paymentMethod !== 'cod' &&
          (formattedCard || ibanClean || gatewayLink) && (
            <div
              data-testid="invoice-proforma-payment-box"
              className="mt-4 rounded-lg border border-cyan-600/35 bg-cyan-50/70 p-3.5 text-xs text-slate-900"
            >
              <p className="font-bold text-slate-950">
                {isFa
                  ? 'اطلاعات کارت و واریز پیش‌فاکتور'
                  : 'Proforma Payment & Card Transfer Details'}
              </p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {formattedCard && (
                  <p>
                    <span className="text-slate-600">
                      {isFa ? 'شماره کارت:' : 'Card Number:'}{' '}
                    </span>
                    <strong dir="ltr" className="font-mono text-sm text-slate-950">
                      {formattedCard}
                    </strong>
                  </p>
                )}
                {(bankName || cardHolder) && (
                  <p>
                    <span className="text-slate-600">
                      {isFa ? 'بانک / صاحب حساب:' : 'Bank / Holder:'}{' '}
                    </span>
                    <strong className="text-slate-950">
                      {[bankName, cardHolder].filter(Boolean).join(' · ')}
                    </strong>
                  </p>
                )}
                {ibanClean && (
                  <p className="sm:col-span-2">
                    <span className="text-slate-600">{isFa ? 'شبا:' : 'IBAN:'} </span>
                    <strong dir="ltr" className="font-mono text-slate-950">
                      {ibanClean}
                    </strong>
                  </p>
                )}
                {gatewayLink && (
                  <p className="truncate sm:col-span-2">
                    <span className="text-slate-600">
                      {isFa ? 'درگاه پرداخت:' : 'Payment Link:'}{' '}
                    </span>
                    <span dir="ltr" className="font-mono text-cyan-800">
                      {gatewayLink}
                    </span>
                  </p>
                )}
              </div>
            </div>
          )}

        {/* Totals & Official Verification Stamp */}
        <div className="mt-5 flex flex-col justify-between gap-4 border-t border-slate-200 pt-4 sm:flex-row sm:items-end">
          <div className="max-w-sm">
            {isVerified ? (
              <div
                data-testid="invoice-verified-stamp"
                className="inline-flex items-center gap-2.5 rounded-xl border-2 border-emerald-600 bg-emerald-50/70 px-4 py-2.5 text-emerald-900"
              >
                <ShieldCheck className="h-6 w-6 shrink-0 text-emerald-700" />
                <div className="text-[11px] leading-snug">
                  <p className="font-extrabold">
                    {isFa
                      ? 'تأییدشده توسط پارسا وکیلی'
                      : 'Verified Paid by Parsa Vakili'}
                  </p>
                  <p className="font-mono text-[10px] text-emerald-700">
                    {order.invoiceIssuedAt
                      ? formatInvoiceDate(order.invoiceIssuedAt, language)
                      : issuedDate}
                  </p>
                  <p
                    className={`typo-calligraphy mt-1 text-emerald-950 ${
                      isFa ? 'text-base' : 'text-xl'
                    }`}
                  >
                    {isFa ? 'پارسا وکیلی' : 'Parsa Vakili'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-900">
                <p>
                  {isFa
                    ? 'این سند پیش‌فاکتور است و پس از تأیید رسید پرداخت توسط فروشنده، نسخه رسمی و تأییدشده صادر می‌شود.'
                    : 'This is a proforma invoice. Once your payment receipt is verified by the seller, the official verified invoice will be issued.'}
                </p>
                <p
                  className={`typo-calligraphy text-amber-950 ${
                    isFa ? 'text-base' : 'text-lg'
                  }`}
                >
                  {isFa ? 'پارسا وکیلی' : 'Parsa Vakili'}
                </p>
              </div>
            )}
          </div>

          <div className="w-full space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs sm:w-72">
            <div className="flex justify-between text-slate-600">
              <span>{isFa ? 'جمع اقلام' : 'Subtotal'}</span>
              <span className="font-mono tabular-nums">
                {formatShopPrice(
                  order.subtotalToman,
                  order.subtotalUsd,
                  order.currency,
                  language
                )}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>{isFa ? 'هزینه ارسال' : 'Shipping'}</span>
              <span className="font-mono tabular-nums">
                {order.shippingToman === 0 && order.shippingUsd === 0
                  ? isFa
                    ? 'رایگان'
                    : 'Free'
                  : formatShopPrice(
                      order.shippingToman,
                      order.shippingUsd,
                      order.currency,
                      language
                    )}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-extrabold text-slate-950">
              <span>{isFa ? 'مبلغ کل فاکتور' : 'Grand Total'}</span>
              <span data-testid="invoice-grand-total" className="font-mono tabular-nums">
                {formatShopPrice(
                  order.totalToman,
                  order.totalUsd,
                  order.currency,
                  language
                )}
              </span>
            </div>
          </div>
        </div>
      </article>
    </div>
  );

  return createPortal(modalContent, document.body);
};
