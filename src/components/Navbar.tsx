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
    <header className="sticky top-0 z-40 border-b border-slate-200/85 bg-white/90 backdrop-blur-md transition-colors dark:border-slate-800/85 dark:bg-[#0A0E17]/90">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:gap-6 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#about"
          className="min-w-0 truncate whitespace-nowrap text-sm font-bold tracking-tight text-slate-950 transition-colors hover:text-cyan-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 sm:text-base dark:text-white dark:hover:text-cyan-500"
        >
          {profile.name}
        </a>

        {/* Zone 2: Clean Single-Line Navigation Links */}
        <nav
          aria-label={t.navbar.primaryAria}
          className="hidden items-center gap-6 lg:flex"
        >
          {visibleLinks.map((link) =>
            link.href === '#shop' ? (
              <button
                key={link.href}
                type="button"
                onClick={openStoreView}
                data-testid="nav-open-store"
                className="relative shrink-0 whitespace-nowrap py-1 text-sm font-semibold text-emerald-700 transition-colors hover:text-emerald-600 after:absolute after:inset-x-0 after:bottom-0 after:h-px after:origin-center after:scale-x-0 after:bg-emerald-500 after:transition-transform after:duration-200 hover:after:scale-x-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 dark:text-[#10B981] dark:hover:text-emerald-300"
              >
                {link.label}
              </button>
            ) : (
              <a
                key={link.href}
                href={link.href}
                className="relative shrink-0 whitespace-nowrap py-1 text-sm font-medium text-slate-600 transition-colors hover:text-slate-950 after:absolute after:inset-x-0 after:bottom-0 after:h-px after:origin-center after:scale-x-0 after:bg-cyan-600 after:transition-transform after:duration-200 hover:after:scale-x-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 dark:text-slate-300 dark:hover:text-white dark:after:bg-cyan-500"
              >
                {link.label}
              </a>
            )
          )}
        </nav>

        {/* Zone 3: Compact Utilities + Single Primary CTA */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={t.switchLangAria}
            title={t.switchLangTitle}
            className="inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200/90 bg-slate-50/80 px-2 text-xs font-semibold text-slate-700 transition-colors hover:border-cyan-500/60 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 sm:gap-1.5 sm:px-2.5 dark:border-slate-800 dark:bg-[#0F1626] dark:text-slate-200 dark:hover:border-cyan-500/60 dark:hover:text-cyan-500"
          >
            <LanguagesIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{t.switchLangShort}</span>
          </button>

          {onLaunchSpace3D ? (
            <button
              type="button"
              onClick={onLaunchSpace3D}
              aria-label={t.navbar.view3D}
              title={t.navbar.view3D}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200/90 bg-slate-50/80 px-2.5 text-xs font-semibold text-slate-800 transition-colors hover:border-cyan-500/60 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 dark:border-slate-800 dark:bg-[#0F1626] dark:text-slate-200 dark:hover:border-cyan-500/60 dark:hover:text-cyan-500"
            >
              <Box className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-500" />
              <span className="hidden sm:inline">{t.navbar.view3D}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggle3D}
              aria-label={effects3D ? t.navbar.disable3D : t.navbar.enable3D}
              aria-pressed={effects3D}
              title={effects3D ? t.navbar.scene3DOn : t.navbar.scene3DOff}
              className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 font-mono text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                effects3D
                  ? 'border-cyan-500/60 bg-cyan-50 text-cyan-800 dark:border-cyan-500/50 dark:bg-cyan-500/10 dark:text-cyan-500'
                  : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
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
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200/90 text-slate-700 transition-colors hover:border-cyan-500/60 hover:text-cyan-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 dark:border-slate-800 dark:text-slate-300 dark:hover:border-cyan-500/60 dark:hover:text-cyan-500"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          {siteSettings.showShop && (
            <button
              type="button"
              onClick={openStoreView}
              aria-label={t.shop.title}
              title={t.shop.title}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200/90 text-slate-700 transition-colors hover:border-emerald-500/60 hover:text-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 dark:border-slate-800 dark:text-slate-300 dark:hover:border-[#10B981]/60 dark:hover:text-[#10B981]"
            >
              <ShoppingBag className="h-4 w-4" />
              {cartCount > 0 && (
                <span className="absolute -end-1 -top-1 inline-flex min-w-[16px] items-center justify-center rounded-full bg-cyan-600 px-1 font-mono text-[10px] font-bold leading-4 tabular-nums text-white dark:bg-cyan-500 dark:text-[#0A0E17]">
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
            className="hidden h-9 w-9 items-center justify-center rounded-lg border border-slate-200/90 text-slate-500 transition-colors hover:border-cyan-500/60 hover:text-cyan-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 sm:inline-flex dark:border-slate-800 dark:text-slate-400 dark:hover:border-cyan-500/60 dark:hover:text-cyan-500"
          >
            <Settings className="h-4 w-4" />
          </button>

          <a
            href={profile.cvUrl}
            download={profile.cvFilename}
            className="hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-950 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 sm:inline-flex dark:bg-cyan-500 dark:text-[#0A0E17] dark:hover:bg-cyan-300"
          >
            <Download className="h-3.5 w-3.5" />
            {t.navbar.downloadCv}
          </a>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={t.navbar.toggleMenu}
            aria-expanded={mobileOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 lg:hidden dark:border-slate-800 dark:text-slate-200"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 pb-5 pt-3 lg:hidden dark:border-slate-800 dark:bg-[#0A0E17]">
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

          <div className="mt-4 flex items-center gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <a
              href={profile.cvUrl}
              download={profile.cvFilename}
              onClick={() => setMobileOpen(false)}
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-slate-950 px-4 text-sm font-semibold text-white dark:bg-cyan-500 dark:text-[#0A0E17]"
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
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 dark:border-slate-800 dark:text-slate-200"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
