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
      className="flex min-h-screen flex-col bg-[#F8FAFC] text-slate-900 transition-colors duration-200 dark:bg-[#0A0E17] dark:text-slate-100"
    >
      {/* Dedicated Top Navigation Bar (Frosted Glass Storefront Header) */}
      <header className="glass-nav-bar sticky top-0 z-40 border-b border-slate-300/55 transition-colors dark:border-white/12">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
          {/* Left: Back Navigation + Brand Mark */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => exitStoreView(preferredTarget)}
              data-testid="store-back-btn"
              className="glass-nav-chip inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300/65 px-2.5 text-xs font-semibold text-slate-800 transition-colors hover:border-cyan-600 hover:text-cyan-700 sm:px-3 dark:border-white/14 dark:text-slate-100 dark:hover:border-cyan-500/60 dark:hover:text-cyan-400"
            >
              <BackIcon className="h-3.5 w-3.5 shrink-0" />
              <span>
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
                className="glass-nav-chip hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300/60 px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-cyan-600 hover:text-cyan-700 md:inline-flex dark:border-white/14 dark:text-slate-200 dark:hover:border-cyan-500/60 dark:hover:text-cyan-400"
              >
                <Box className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-500" />
                <span>{t.navbar.view3D}</span>
              </button>
            )}

            {preferredTarget !== '2D' && (
              <button
                type="button"
                onClick={() => exitStoreView('2D')}
                title={t.shop.backToPortfolio}
                className="glass-nav-chip hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300/60 px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-cyan-600 hover:text-cyan-700 md:inline-flex dark:border-white/14 dark:text-slate-200 dark:hover:border-cyan-500/60 dark:hover:text-cyan-400"
              >
                <Layers className="h-3.5 w-3.5 text-emerald-600 dark:text-[#10B981]" />
                <span>{t.shop.portfolioShort}</span>
              </button>
            )}

            <div className="hidden min-w-0 border-s border-slate-300/60 ps-3 lg:block dark:border-white/14">
              <p className="truncate text-sm font-bold text-slate-950 dark:text-white">
                {data.profile.name}
              </p>
              <p className="truncate font-mono text-[10px] text-emerald-700 dark:text-[#10B981]">
                {t.shop.storefrontBadge}
              </p>
            </div>
          </div>

          {/* Right: Language, Theme, Cart & Admin */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={toggleLanguage}
              aria-label={t.switchLangAria}
              title={t.switchLangTitle}
              className="glass-nav-chip inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-300/60 px-2 text-xs font-semibold text-slate-700 transition-colors hover:border-cyan-500/60 hover:text-cyan-700 sm:px-2.5 dark:border-white/14 dark:text-slate-100 dark:hover:border-cyan-500/60 dark:hover:text-cyan-400"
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
              className="glass-nav-chip inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-300/60 text-slate-700 transition-colors hover:border-cyan-500/60 hover:text-cyan-600 dark:border-white/14 dark:text-slate-200 dark:hover:border-cyan-500/60 dark:hover:text-cyan-400"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => openDrawer('cart')}
              data-testid="shop-open-cart"
              aria-label={t.navbar.cartAria}
              className="relative inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-900/15 bg-slate-950/85 px-3 text-xs font-semibold text-white backdrop-blur-md transition-all hover:bg-cyan-700 dark:border-cyan-400/55 dark:bg-cyan-500/25 dark:text-cyan-100 dark:hover:bg-cyan-500/38 dark:hover:text-white"
            >
              <ShoppingBag className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">{t.shop.cartBtn}</span>
              <span className="inline-flex min-w-[18px] items-center justify-center rounded bg-white/20 px-1 font-mono text-[10px] font-bold tabular-nums dark:bg-white/15">
                {cartCount}
              </span>
            </button>

            <button
              type="button"
              onClick={openAdminModal}
              aria-label={t.adminAria}
              title={t.adminTitle}
              className="glass-nav-chip inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-300/60 text-slate-600 transition-colors hover:border-cyan-500/60 hover:text-cyan-600 dark:border-white/14 dark:text-slate-300 dark:hover:border-cyan-500/60 dark:hover:text-cyan-400"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Dedicated Storefront Content */}
      <main className="flex-1">
        <ShopSection onOpenLightbox={onOpenLightbox} standalone />
      </main>

      {/* Minimal Store Footer */}
      <footer className="border-t border-slate-200/80 bg-white/80 py-6 dark:border-slate-800/80 dark:bg-[#0A0E17]/80">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 text-xs text-slate-500 sm:px-6 lg:px-8 dark:text-slate-400">
          <p>{footerCopyright}</p>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => exitStoreView('2D')}
              className="font-medium text-slate-700 hover:text-cyan-700 dark:text-slate-300 dark:hover:text-cyan-500"
            >
              {t.shop.backToPortfolio}
            </button>
            {webglSupported && (
              <button
                type="button"
                onClick={() => exitStoreView('3D')}
                className="font-medium text-slate-700 hover:text-cyan-700 dark:text-slate-300 dark:hover:text-cyan-500"
              >
                {t.shop.backToUniverse}
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
};
