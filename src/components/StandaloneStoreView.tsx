import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Box,
  Languages as LanguagesIcon,
  Layers,
  Moon,
  Settings,
  ShoppingBag,
  Sun,
} from 'lucide-react';
import type { ImageAsset } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { useShopStore } from '../store/useShopStore';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';
import { useSpaceStore } from '../store/useSpaceStore';
import { ShopSection } from './ShopSection';
import { LiquidGlassSurface } from './LiquidGlassSurface';

interface StandaloneStoreViewProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenLightbox: (images: ImageAsset[], index?: number) => void;
}

export const StandaloneStoreView: React.FC<StandaloneStoreViewProps> = ({
  theme,
  onToggleTheme,
  onOpenLightbox,
}) => {
  const { isRtl, t, data, footerCopyright, toggleLanguage } = usePortfolioI18n();
  const webglSupported = useSpaceStore((s) => s.webglSupported);
  const previousPortfolioView = useSpaceStore((s) => s.previousPortfolioView);
  const exitStoreView = useSpaceStore((s) => s.exitStoreView);
  const openAdminModal = useSiteSettingsStore((s) => s.openAdminModal);
  const openDrawer = useShopStore((s) => s.openDrawer);
  const cartCount = useShopStore((s) =>
    s.cart.reduce((sum, item) => sum + item.quantity, 0)
  );

  const BackIcon = isRtl ? ArrowRight : ArrowLeft;
  const preferredTarget =
    previousPortfolioView === '3D' && webglSupported ? '3D' : '2D';

  return (
    <div
      data-testid="standalone-store-view"
      className="flex min-h-dvh flex-col overflow-x-clip bg-[#F8FAFC] text-slate-900 transition-colors duration-200 dark:bg-[#0A0E17] dark:text-slate-100"
    >
      {/* Dedicated Top Navigation Bar (HIG Grouped Liquid Glass Storefront Capsules) */}
      <div className="sticky top-0 z-40 px-2 pt-1.5 sm:px-4 sm:pt-2">
        <header className="mx-auto flex max-w-5xl items-center justify-between gap-1.5 sm:gap-2">
          {/* Left Capsule: Back Navigation & View Switchers */}
          <LiquidGlassSurface
            as="div"
            variant="adaptive"
            bezel={11}
            scale={24}
            className="inline-flex h-10 min-w-0 max-w-[48%] items-center gap-0.5 rounded-full p-1 sm:h-9.5 sm:max-w-none"
          >
            <button
              type="button"
              onClick={() => exitStoreView(preferredTarget)}
              data-testid="store-back-btn"
              className="lg-item inline-flex h-8 min-w-0 items-center gap-1 whitespace-nowrap px-2 text-[11px] font-semibold sm:h-7.5 sm:px-3"
            >
              <BackIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate sm:hidden">
                {isRtl ? 'بازگشت' : 'Back'}
              </span>
              <span className="hidden sm:inline">
                {preferredTarget === '3D'
                  ? t.shop.backToUniverse
                  : t.shop.backToPortfolio}
              </span>
            </button>

            {webglSupported && preferredTarget !== '3D' && (
              <button
                type="button"
                onClick={() => exitStoreView('3D')}
                title={t.shop.backToUniverse}
                className="lg-item hidden h-7.5 shrink-0 items-center gap-1 whitespace-nowrap px-2.5 text-[11px] font-semibold md:inline-flex"
              >
                <Box className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                <span>{t.navbar.view3D}</span>
              </button>
            )}

            {preferredTarget !== '2D' && (
              <button
                type="button"
                onClick={() => exitStoreView('2D')}
                title={t.shop.backToPortfolio}
                className="lg-item hidden h-7.5 shrink-0 items-center gap-1 whitespace-nowrap px-2.5 text-[11px] font-semibold md:inline-flex"
              >
                <Layers className="h-3.5 w-3.5 text-emerald-600 dark:text-[#10B981]" />
                <span>{t.shop.portfolioShort}</span>
              </button>
            )}
          </LiquidGlassSurface>

          {/* Center Capsule: Storefront Identity */}
          <LiquidGlassSurface
            as="div"
            variant="adaptive"
            bezel={11}
            scale={22}
            className="hidden h-9.5 min-w-0 items-center gap-2 rounded-full px-3.5 lg:inline-flex"
          >
            <p className="truncate text-xs font-bold text-slate-950 dark:text-white">
              {data.profile.name}
            </p>
            <span className="font-mono text-[9px] text-emerald-700 dark:text-[#10B981]">
              {t.shop.storefrontBadge}
            </span>
          </LiquidGlassSurface>

          {/* Right Side: Utilities Capsule + Separate Prominent Cart CTA Capsule */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <LiquidGlassSurface
              as="div"
              variant="adaptive"
              bezel={11}
              scale={24}
              className="inline-flex h-10 shrink-0 items-center gap-0.5 rounded-full p-1 sm:h-9.5"
            >
              <button
                type="button"
                onClick={toggleLanguage}
                aria-label={t.switchLangAria}
                title={t.switchLangTitle}
                className="lg-item inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap px-2 text-[11px] font-semibold sm:h-7.5 sm:px-2.5"
              >
                <LanguagesIcon className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
                <span>{t.switchLangShort}</span>
              </button>

              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={
                  theme === 'dark' ? t.navbar.switchToLight : t.navbar.switchToDark
                }
                title={
                  theme === 'dark' ? t.navbar.switchToLight : t.navbar.switchToDark
                }
                className="lg-item inline-flex h-8 w-8 shrink-0 items-center justify-center sm:h-7.5 sm:w-7.5"
              >
                {theme === 'dark' ? (
                  <Sun className="h-3.5 w-3.5" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={openAdminModal}
                aria-label={t.adminAria}
                title={t.adminTitle}
                className="lg-item inline-flex h-8 w-8 shrink-0 items-center justify-center sm:h-7.5 sm:w-7.5"
              >
                <Settings className="h-3.5 w-3.5" />
              </button>
            </LiquidGlassSurface>

            {/* Single Prominent Trailing CTA: Cart */}
            <LiquidGlassSurface
              as="div"
              variant="adaptive"
              prominent
              bezel={11}
              scale={22}
              className="inline-flex shrink-0 rounded-full"
            >
              <button
                type="button"
                onClick={() => openDrawer('cart')}
                data-testid="shop-open-cart"
                aria-label={t.navbar.cartAria}
                className="lg-pill-btn relative inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold sm:h-9.5 sm:px-3"
              >
                <ShoppingBag className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
                <span className="hidden sm:inline">{t.shop.cartBtn}</span>
                <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-slate-950/15 px-1 font-mono text-[10px] font-bold tabular-nums sm:min-w-[16px] sm:text-[9px] dark:bg-white/20">
                  {cartCount}
                </span>
              </button>
            </LiquidGlassSurface>
          </div>
        </header>
      </div>

      {/* Main Dedicated Storefront Content */}
      <main className="flex-1">
        <ShopSection onOpenLightbox={onOpenLightbox} standalone />
      </main>

      {/* Minimal Store Footer (Floating Liquid Glass Capsule) */}
      <footer className="px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-4 sm:px-6 lg:px-8">
        <LiquidGlassSurface
          as="div"
          variant="adaptive"
          bezel={12}
          scale={22}
          className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2.5 rounded-2xl px-4 py-3.5 text-center text-xs text-slate-600 sm:flex-row sm:rounded-full sm:px-5 sm:py-2.5 sm:text-start dark:text-slate-300"
        >
          <p>{footerCopyright}</p>
          <div className="flex flex-wrap items-center justify-center gap-1">
            <button
              type="button"
              onClick={() => exitStoreView('2D')}
              className="lg-item px-3 py-1.5 font-medium"
            >
              {t.shop.backToPortfolio}
            </button>
            {webglSupported && (
              <button
                type="button"
                onClick={() => exitStoreView('3D')}
                className="lg-item px-3 py-1.5 font-medium"
              >
                {t.shop.backToUniverse}
              </button>
            )}
          </div>
        </LiquidGlassSurface>
      </footer>
    </div>
  );
};
