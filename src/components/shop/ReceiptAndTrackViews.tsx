import React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Mail,
  PackageCheck,
  PackageSearch,
  Truck,
} from 'lucide-react';
import { formatShopPrice } from '../../shop/shopLogic';
import {
  OrderPaymentAndCommsPanel,
  OrderStatusPill,
} from './OrderPaymentAndCommsPanel';
import {
  CHECKOUT_INPUT_CLASS,
  type CartCheckoutController,
} from './useCartCheckoutController';

interface ReceiptAndTrackProps {
  controller: CartCheckoutController;
}

export const OrderReceiptView: React.FC<ReceiptAndTrackProps> = ({
  controller,
}) => {
  const {
    language,
    isFa,
    t,
    lastOrder,
    lastOrderPhone,
    lastOrderEmailSent,
    copiedCode,
    handleCopyText,
    setDrawerMode,
    closeDrawer,
  } = controller;

  if (!lastOrder) return null;

  return (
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

      <OrderPaymentAndCommsPanel
        order={lastOrder}
        authPhone={lastOrderPhone || lastOrder.phone}
        controller={controller}
      />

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
  );
};

export const OrderTrackingView: React.FC<ReceiptAndTrackProps> = ({
  controller,
}) => {
  const {
    language,
    isRtl,
    isFa,
    t,
    trackCodeInput,
    setTrackCodeInput,
    trackPhoneInput,
    setTrackPhoneInput,
    trackError,
    trackBusy,
    trackedOrder,
    trackedPhoneFromStore,
    lastOrderPhone,
    handleTrackSubmit,
    setDrawerMode,
  } = controller;

  return (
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
            className={`${CHECKOUT_INPUT_CLASS} font-mono uppercase`}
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
            className={CHECKOUT_INPUT_CLASS}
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
            <OrderStatusPill status={trackedOrder.status} isFa={isFa} />
          </div>

          {trackedOrder.trackingCode && (
            <div className="flex items-center gap-2 rounded-lg border border-sky-500/35 bg-sky-500/10 p-2.5 text-[11px] text-sky-900 dark:text-sky-200">
              <Truck className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
              <span>
                <strong>
                  {isFa ? 'کد رهگیری مرسوله: ' : 'Courier Tracking: '}
                </strong>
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

      {trackedOrder && (
        <OrderPaymentAndCommsPanel
          order={trackedOrder}
          authPhone={trackedPhoneFromStore || trackPhoneInput || lastOrderPhone}
          controller={controller}
        />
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
  );
};
