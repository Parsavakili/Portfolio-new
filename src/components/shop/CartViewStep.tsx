import React from 'react';
import { Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { SHIPPING_RATES, formatShopPrice } from '../../shop/shopLogic';
import type { CartCheckoutController } from './useCartCheckoutController';

interface CartViewStepProps {
  controller: CartCheckoutController;
}

export const CartViewStep: React.FC<CartViewStepProps> = ({ controller }) => {
  const {
    language,
    isFa,
    t,
    currency,
    shippingMethod,
    setShippingMethod,
    availableShippingMethods,
    shippingPricing,
    totals,
    closeDrawer,
    updateCartQty,
    removeFromCart,
  } = controller;

  if (totals.resolvedItems.length === 0) {
    return (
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
    );
  }

  return (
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
                <p className="typo-card truncate text-xs font-bold text-slate-950 dark:text-white">
                  {isFa ? line.product.titleFa : line.product.titleEn}
                </p>
                <button
                  type="button"
                  onClick={() => removeFromCart(line.product.id, line.variant?.id)}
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
                    aria-label={isFa ? 'کاهش تعداد' : 'Decrease quantity'}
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
                    aria-label={isFa ? 'افزایش تعداد' : 'Increase quantity'}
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
      <div className="typo-ui rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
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
  );
};
