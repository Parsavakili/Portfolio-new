import React, { useState } from 'react';
import {
  Box,
  Download,
  Languages as LanguagesIcon,
  Menu,
  Moon,
  Settings,
  ShoppingBag,
  Sun,
  X,
} from 'lucide-react';
import { usePortfolioI18n } from '../i18n/translations';
import { useShopStore } from '../store/useShopStore';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';
import { useSpaceStore } from '../store/useSpaceStore';

interface NavbarProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  effects3D: boolean;
  onToggle3D: () => void;
  onLaunchSpace3D?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  theme,
  onToggleTheme,
  effects3D,
  onToggle3D,
  onLaunchSpace3D,
}) => {
  const { t, data, siteSettings, toggleLanguage } = usePortfolioI18n();
  const openAdminModal = useSiteSettingsStore((s) => s.openAdminModal);
  const openStoreView = useSpaceStore((s) => s.openStoreView);
  const cart = useShopStore((s) => s.cart);
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const profile = data.profile;
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleLinks = t.navbar.links.filter((link) => {
    const href: string = link.href;
    if (href === '#projects') return siteSettings.showProjects;
    if (href === '#shop') return siteSettings.showShop;
    if (href === '#experience') return siteSettings.showExperience;
    if (href === '#teaching') return siteSettings.showWorkshops;
    if (href === '#skills') return siteSettings.showSkillsEdu;
    if (href === '#certifications') return siteSettings.showCertifications;
    if (href === '#testimonials') return siteSettings.showTestimonials;
    if (href === '#contact') return siteSettings.showContact;
    return true;
  });

  return (
    <div className="sticky top-0 z-40 px-2 pt-1.5 sm:px-4 sm:pt-2">
      <header className="glass-nav-bar mx-auto max-w-5xl rounded-full transition-colors">
        <div className="flex h-11 items-center justify-between gap-2 px-3 sm:h-12 sm:gap-3 sm:px-4">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#about"
            className="min-w-0 truncate whitespace-nowrap text-xs font-bold tracking-tight text-slate-950 transition-colors hover:text-cyan-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 sm:text-sm dark:text-white dark:hover:text-cyan-400"
          >
            {profile.name}
          </a>

          {/* Zone 2: Clean Single-Line Navigation Links (Compact Liquid Glass Capsule) */}
          <nav
            aria-label={t.navbar.primaryAria}
            className="glass-nav-chip hidden items-center gap-0.5 rounded-full border border-white/65 px-1.5 py-0.5 lg:flex dark:border-white/15"
          >
            {visibleLinks.map((link) =>
              link.href === '#shop' ? (
                <button
                  key={link.href}
                  type="button"
                  onClick={openStoreView}
                  data-testid="nav-open-store"
                  className="relative shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-500/12 hover:text-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 dark:text-[#10B981] dark:hover:bg-emerald-500/18 dark:hover:text-emerald-300"
                >
                  {link.label}
                </button>
              ) : (
                <a
                  key={link.href}
                  href={link.href}
                  className="relative shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium text-slate-700 transition-colors hover:bg-white/65 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 dark:text-slate-200 dark:hover:bg-white/12 dark:hover:text-white"
                >
                  {link.label}
                </a>
              )
            )}
          </nav>

          {/* Zone 3: Compact Utilities + Single Primary CTA */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={toggleLanguage}
              aria-label={t.switchLangAria}
              title={t.switchLangTitle}
              className="glass-nav-chip inline-flex h-7.5 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-white/70 px-2 text-[11px] font-semibold text-slate-700 transition-all hover:border-cyan-500/60 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 sm:px-2.5 dark:border-white/18 dark:text-slate-100 dark:hover:border-cyan-400/60 dark:hover:text-cyan-300"
            >
              <LanguagesIcon className="h-3 w-3 shrink-0" />
              <span>{t.switchLangShort}</span>
            </button>

            {onLaunchSpace3D ? (
              <button
                type="button"
                onClick={onLaunchSpace3D}
                aria-label={t.navbar.view3D}
                title={t.navbar.view3D}
                className="glass-nav-chip inline-flex h-7.5 items-center gap-1 whitespace-nowrap rounded-full border border-white/70 px-2.5 text-[11px] font-semibold text-slate-800 transition-all hover:border-cyan-500/60 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 dark:border-white/18 dark:text-slate-100 dark:hover:border-cyan-400/60 dark:hover:text-cyan-300"
              >
                <Box className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                <span className="hidden sm:inline">{t.navbar.view3D}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onToggle3D}
                aria-label={effects3D ? t.navbar.disable3D : t.navbar.enable3D}
                aria-pressed={effects3D}
                title={effects3D ? t.navbar.scene3DOn : t.navbar.scene3DOff}
                className={`glass-nav-chip inline-flex h-7.5 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 font-mono text-[11px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                  effects3D
                    ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-800 dark:border-cyan-400/60 dark:bg-cyan-500/20 dark:text-cyan-200'
                    : 'border-white/70 text-slate-600 hover:border-slate-400 dark:border-white/18 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Box className="h-3.5 w-3.5" />
                <span>3D</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                theme === 'dark' ? t.navbar.switchToLight : t.navbar.switchToDark
              }
              title={
                theme === 'dark' ? t.navbar.switchToLight : t.navbar.switchToDark
              }
              className="glass-nav-chip inline-flex h-7.5 w-7.5 items-center justify-center rounded-full border border-white/70 text-slate-700 transition-all hover:border-cyan-500/60 hover:text-cyan-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 dark:border-white/18 dark:text-slate-200 dark:hover:border-cyan-400/60 dark:hover:text-cyan-300"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>

            {siteSettings.showShop && (
              <button
                type="button"
                onClick={openStoreView}
                aria-label={t.shop.title}
                title={t.shop.title}
                className="glass-nav-chip relative inline-flex h-7.5 w-7.5 items-center justify-center rounded-full border border-white/70 text-slate-700 transition-all hover:border-emerald-500/60 hover:text-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 dark:border-white/18 dark:text-slate-200 dark:hover:border-[#10B981]/60 dark:hover:text-[#10B981]"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                {cartCount > 0 && (
                  <span className="absolute -end-1 -top-1 inline-flex min-w-[15px] items-center justify-center rounded-full bg-cyan-600 px-1 font-mono text-[9px] font-bold leading-3.5 tabular-nums text-white dark:bg-cyan-500 dark:text-[#0A0E17]">
                    {cartCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={openAdminModal}
              aria-label={t.adminAria}
              title={t.adminTitle}
              className="glass-nav-chip hidden h-7.5 w-7.5 items-center justify-center rounded-full border border-white/70 text-slate-600 transition-all hover:border-cyan-500/60 hover:text-cyan-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 sm:inline-flex dark:border-white/18 dark:text-slate-300 dark:hover:border-cyan-400/60 dark:hover:text-cyan-300"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>

            <a
              href={profile.cvUrl}
              download={profile.cvFilename}
              className="glass-hud-cta hidden h-7.5 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-cyan-500/50 px-3 text-[11px] font-semibold text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 sm:inline-flex dark:border-cyan-300/60 dark:text-white"
            >
              <Download className="h-3 w-3" />
              {t.navbar.downloadCv}
            </a>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={t.navbar.toggleMenu}
              aria-expanded={mobileOpen}
              className="glass-nav-chip inline-flex h-7.5 w-7.5 items-center justify-center rounded-full border border-white/70 text-slate-700 lg:hidden dark:border-white/18 dark:text-slate-200"
            >
              {mobileOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="mt-1 rounded-2xl border-t border-slate-300/45 px-4 pb-4 pt-2.5 lg:hidden dark:border-white/12">
          <nav aria-label={t.navbar.mobileAria} className="flex flex-col gap-1">
            {visibleLinks.map((link) =>
              link.href === '#shop' ? (
                <button
                  key={link.href}
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    openStoreView();
                  }}
                  className="rounded-lg px-3 py-2.5 text-start text-sm font-semibold text-emerald-700 transition-colors hover:bg-slate-100 hover:text-emerald-600 dark:text-[#10B981] dark:hover:bg-slate-800/70"
                >
                  {link.label}
                </button>
              ) : (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-slate-800/70 dark:hover:text-cyan-500"
                >
                  {link.label}
                </a>
              )
            )}
          </nav>

          <div className="mt-4 flex items-center gap-2 border-t border-slate-300/45 pt-4 dark:border-white/12">
            <a
              href={profile.cvUrl}
              download={profile.cvFilename}
              onClick={() => setMobileOpen(false)}
              className="glass-hud-cta inline-flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-cyan-500/50 px-4 text-sm font-semibold text-slate-950 dark:border-cyan-300/60 dark:text-white"
            >
              <Download className="h-4 w-4" />
              {t.navbar.downloadCv}
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                openAdminModal();
              }}
              aria-label={t.adminAria}
              className="glass-nav-chip inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/70 text-slate-700 dark:border-white/18 dark:text-slate-200"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
      </header>
    </div>
  );
};
