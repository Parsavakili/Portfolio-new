import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Box,
  Languages as LanguagesIcon,
  Layers,
  Moon,
  ShoppingBag,
  Sun,
} from 'lucide-react';
import type { ImageAsset } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { useShopStore } from '../store/useShopStore';
import { useSpaceStore } from '../store/useSpaceStore';
import { ShopSection } from './ShopSection';
import { LiquidGlassSurface } from './LiquidGlassSurface';
import { PWAInstallButton } from './PWAInstallButton';
import { splitLabelForLiquidWave } from '../utils/navLiquidWave';

const renderWaveWords = (label: string) => (
  <span className="lg-nav-label">
    {splitLabelForLiquidWave(label).map((word, idx) => (
      <span
        key={`${idx}-${word}`}
        style={{ '--word-idx': idx } as React.CSSProperties}
        className="lg-nav-word"
      >
        {word}
      </span>
    ))}
  </span>
);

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
  const openBlogView = useSpaceStore((s) => s.openBlogView);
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
      className="pcb-grid-bg relative flex min-h-dvh flex-col bg-[#F8FAFC] text-slate-900 transition-colors duration-200 dark:bg-[#070B14] dark:text-slate-100"
    >
      {/* Top Liquid Scroll Progress Meniscus */}
      <div aria-hidden="true" className="lg-scroll-meniscus-bar">
        <div className="lg-scroll-meniscus-fill" />
      </div>
      {/* Soft luminous optical backdrop blooms so Liquid Glass surfaces refract real depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-0 overflow-hidden"
      >
        <div className="absolute -top-32 start-1/4 h-[28rem] w-[28rem] rounded-full bg-emerald-400/12 blur-[110px] dark:bg-emerald-500/14" />
        <div className="absolute top-1/3 -end-24 h-[26rem] w-[26rem] rounded-full bg-cyan-400/12 blur-[120px] dark:bg-cyan-500/14" />
        <div className="absolute bottom-0 start-1/3 h-[22rem] w-[22rem] rounded-full bg-amber-300/8 blur-[110px] dark:bg-emerald-400/8" />
      </div>

      <a href="#main-content" className="skip-to-content">
        {isRtl ? 'پرش به محتوای اصلی' : 'Skip to main content'}
      </a>

      {/* Dedicated Top Navigation Bar (Compact Uniform-Height Liquid Glass Capsules) */}
      <div className="pwa-nav-safe-top sticky top-0 z-40 px-2.5 sm:px-4">
        <header className="lg-scroll-buoy mx-auto flex max-w-7xl items-center justify-between gap-2">
          {/* Left Capsule: Back Navigation & Quick View Switchers */}
          <LiquidGlassSurface
            as="div"
            variant="adaptive"
            bezel={11}
            scale={24}
            className="typo-hud inline-flex h-10 min-w-0 shrink items-center gap-0.5 rounded-full p-1"
          >
            <button
              type="button"
              onClick={() => exitStoreView(preferredTarget)}
              data-testid="store-back-btn"
              className="lg-item inline-flex h-8 min-w-0 items-center gap-1 whitespace-nowrap px-2.5 text-xs font-semibold sm:px-3"
            >
              <BackIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate sm:hidden">
                {isRtl ? 'بازگشت' : 'Back'}
              </span>
              <span className="hidden sm:inline">
                {renderWaveWords(
                  preferredTarget === '3D'
                    ? t.shop.backToUniverse
                    : t.shop.backToPortfolio
                )}
              </span>
            </button>

            {webglSupported && preferredTarget !== '3D' && (
              <button
                type="button"
                onClick={() => exitStoreView('3D')}
                title={t.shop.backToUniverse}
                aria-label={t.shop.backToUniverse}
                className="lg-item hidden h-8 shrink-0 items-center gap-1 whitespace-nowrap px-2.5 text-xs font-semibold md:inline-flex"
              >
                <Box className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" />
                {renderWaveWords(t.navbar.view3D)}
              </button>
            )}

            {preferredTarget !== '2D' && (
              <button
                type="button"
                onClick={() => exitStoreView('2D')}
                title={t.shop.backToPortfolio}
                aria-label={t.shop.backToPortfolio}
                className="lg-item hidden h-8 shrink-0 items-center gap-1 whitespace-nowrap px-2.5 text-xs font-semibold md:inline-flex"
              >
                <Layers className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-[#10B981]" />
                {renderWaveWords(t.shop.portfolioShort)}
              </button>
            )}

            <button
              type="button"
              onClick={openBlogView}
              data-testid="store-open-blog-btn"
              aria-label={isRtl ? 'وبلاگ' : 'Blog'}
              title={isRtl ? 'وبلاگ' : 'Blog'}
              className="lg-item inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap text-xs font-semibold sm:w-auto sm:px-2.5"
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" />
              <span className="hidden sm:inline">
                {renderWaveWords(isRtl ? 'وبلاگ' : 'Blog')}
              </span>
            </button>
          </LiquidGlassSurface>

          {/* Center Capsule: Storefront Identity */}
          <LiquidGlassSurface
            as="div"
            variant="adaptive"
            bezel={11}
            scale={22}
            className="hidden h-10 min-w-0 items-center gap-2 rounded-full px-4 lg:inline-flex"
          >
            <p className="typo-display truncate text-sm font-bold text-slate-950 dark:text-white">
              {data.profile.name}
            </p>
            <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">
              ·
            </span>
            <span className="typo-hud whitespace-nowrap text-xs font-semibold text-emerald-700 dark:text-[#10B981]">
              {t.shop.storefrontBadge}
            </span>
          </LiquidGlassSurface>

          {/* Right Side: Utilities Capsule + Separate Prominent Cart CTA Capsule */}
          <div className="flex shrink-0 items-center gap-1.5">
            <LiquidGlassSurface
              as="div"
              variant="adaptive"
              bezel={11}
              scale={24}
              className="typo-hud inline-flex h-10 shrink-0 items-center gap-0.5 rounded-full p-1"
            >
              <button
                type="button"
                onClick={toggleLanguage}
                aria-label={t.switchLangAria}
                title={t.switchLangTitle}
                className="lg-item inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap px-2 text-[11px] font-semibold"
              >
                <LanguagesIcon className="h-3.5 w-3.5 shrink-0" />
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
                className="lg-item inline-flex h-8 w-8 shrink-0 items-center justify-center"
              >
                {theme === 'dark' ? (
                  <Sun className="h-3.5 w-3.5" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )}
              </button>

              <PWAInstallButton compact />
            </LiquidGlassSurface>

            {/* Single Prominent Trailing CTA: Cart */}
            <LiquidGlassSurface
              as="div"
              variant="adaptive"
              prominent
              bezel={11}
              scale={22}
              className="inline-flex h-10 shrink-0 items-center rounded-full"
            >
              <button
                type="button"
                onClick={() => openDrawer('cart')}
                data-testid="shop-open-cart"
                aria-label={t.navbar.cartAria}
                className="lg-pill-btn typo-hud relative inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold sm:px-3.5"
              >
                <ShoppingBag className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">{t.shop.cartBtn}</span>
                <span className="typo-telemetry inline-flex min-w-[17px] items-center justify-center rounded-full bg-slate-950/15 px-1 text-[10px] font-bold tabular-nums dark:bg-white/20">
                  {cartCount}
                </span>
              </button>
            </LiquidGlassSurface>
          </div>
        </header>
      </div>

      {/* Main Dedicated Storefront Content */}
      <main id="main-content" tabIndex={-1} className="relative z-10 flex-1 overflow-x-clip focus:outline-none">
        <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6 lg:px-8">
          <nav
            aria-label={isRtl ? 'مسیر راهنما' : 'Breadcrumb'}
            className="typo-hud flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"
          >
            <ol className="flex flex-wrap items-center gap-1.5">
              <li>
                <button
                  type="button"
                  onClick={() => exitStoreView(preferredTarget)}
                  className="rounded px-1 py-0.5 font-medium text-slate-600 transition-colors hover:text-cyan-700 dark:text-slate-300 dark:hover:text-cyan-300"
                >
                  {isRtl ? 'خانه' : 'Home'}
                </button>
              </li>
              <li aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                /
              </li>
              <li>
                <span
                  aria-current="page"
                  className="font-semibold text-slate-900 dark:text-slate-100"
                >
                  {t.shop.storefrontBadge}
                </span>
              </li>
            </ol>
          </nav>
        </div>
        <ShopSection onOpenLightbox={onOpenLightbox} standalone />
      </main>

      {/* Minimal Store Footer (Floating Liquid Glass Capsule) */}
      <footer className="lg-scroll-reveal relative z-10 px-4 pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+4.5rem))] pt-4 sm:px-6 lg:px-8 lg:pb-[max(4.5rem,env(safe-area-inset-bottom))]">
        <LiquidGlassSurface
          as="div"
          variant="adaptive"
          bezel={12}
          scale={22}
          className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2.5 rounded-2xl px-4 py-3.5 text-center text-xs text-slate-600 sm:flex-row sm:rounded-full sm:px-5 sm:py-2.5 sm:text-start dark:text-slate-300"
        >
          <p className="text-xs font-medium">{footerCopyright}</p>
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
            <PWAInstallButton compact />
          </div>
        </LiquidGlassSurface>
      </footer>
    </div>
  );
};
