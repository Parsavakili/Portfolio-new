import React from 'react';
import { PackageSearch, ShoppingBag, X } from 'lucide-react';
import { CartCheckoutFooter } from './shop/CartCheckoutFooter';
import { CartViewStep } from './shop/CartViewStep';
import { CheckoutFormStep } from './shop/CheckoutFormStep';
import {
  OrderReceiptView,
  OrderTrackingView,
} from './shop/ReceiptAndTrackViews';
import { useCartCheckoutController } from './shop/useCartCheckoutController';

export const CartCheckoutDrawer: React.FC = () => {
  const controller = useCartCheckoutController();
  const {
    isRtl,
    isFa,
    t,
    drawerOpen,
    drawerMode,
    dialogRef,
    closeDrawer,
    setDrawerMode,
  } = controller;

  if (!drawerOpen) return null;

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
            <h3
              id="cart-drawer-title"
              className="truncate text-base font-bold tracking-tight text-slate-950 sm:text-lg dark:text-white"
            >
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
          {drawerMode === 'cart' && <CartViewStep controller={controller} />}
          {drawerMode === 'checkout' && (
            <CheckoutFormStep controller={controller} />
          )}
          {drawerMode === 'receipt' && (
            <OrderReceiptView controller={controller} />
          )}
          {drawerMode === 'track' && (
            <OrderTrackingView controller={controller} />
          )}
        </div>

        {/* Sticky Footer Totals & Action for Cart / Checkout */}
        <CartCheckoutFooter controller={controller} />
      </div>
    </div>
  );
};
