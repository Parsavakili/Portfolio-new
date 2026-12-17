import React from 'react';
import { Tag } from 'lucide-react';
import { formatShopPrice } from '../../shop/shopLogic';
import type { CartCheckoutController } from './useCartCheckoutController';

interface CartCheckoutFooterProps {
  controller: CartCheckoutController;
}

export const CartCheckoutFooter: React.FC<CartCheckoutFooterProps> = ({
  controller,
}) => {
  const {
    language,
    isFa,
    t,
    drawerMode,
    setDrawerMode,
    currency,
    totals,
    couponInput,
    setCouponInput,
    appliedCoupon,
    setAppliedCoupon,
    couponBusy,
    couponFeedback,
    setCouponFeedback,
    handleApplyCoupon,
    handleClearCoupon,
    checkoutBusy,
    handleCheckoutSubmit,
  } = controller;

  if (
    (drawerMode !== 'cart' && drawerMode !== 'checkout') ||
    totals.resolvedItems.length === 0
  ) {
    return null;
  }

  return (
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
              placeholder={
                isFa ? 'کد تخفیف (مثلاً OFF15)' : 'Promo code (e.g. OFF15)'
              }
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
  );
};
