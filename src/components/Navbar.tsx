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
import { LiquidGlassSurface } from './LiquidGlassSurface';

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
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-1.5 sm:gap-2">
        {/* Capsule 1: Brand Wordmark */}
        <LiquidGlassSurface
          as="div"
          variant="adaptive"
          bezel={11}
          scale={22}
          className="inline-flex h-9.5 shrink-0 items-center rounded-full p-1"
        >
          <a
            href="#about"
            className="lg-item inline-flex h-7.5 items-center truncate whitespace-nowrap px-3 text-xs font-bold tracking-tight sm:text-sm"
          >
            {profile.name}
          </a>
        </LiquidGlassSurface>

        {/* Capsule 2: Section Navigation Links ONLY (HIG Tab Bar / Section Bar Rule) */}
        <LiquidGlassSurface
          as="nav"
          aria-label={t.navbar.primaryAria}
          variant="adaptive"
          bezel={12}
          scale={26}
          className="hidden h-9.5 min-w-0 items-center gap-0.5 overflow-x-auto rounded-full p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex"
        >
          {visibleLinks.map((link) =>
            link.href === '#shop' ? (
              <button
                key={link.href}
                type="button"
                onClick={openStoreView}
                data-testid="nav-open-store"
                className="lg-item relative inline-flex h-7.5 shrink-0 items-center whitespace-nowrap px-2.5 text-xs font-semibold text-emerald-700 dark:text-[#10B981]"
              >
                {link.label}
              </button>
            ) : (
              <a
                key={link.href}
                href={link.href}
                className="lg-item relative inline-flex h-7.5 shrink-0 items-center whitespace-nowrap px-2.5 text-xs font-medium"
              >
                {link.label}
              </a>
            )
          )}
        </LiquidGlassSurface>

        {/* Right Side: Utilities Capsule + Separate Prominent CTA Capsule */}
        <div className="flex shrink-0 items-center gap-1.5">
          {/* Capsule 3: Shared Utilities Toolbar Group (zero nested backdrop-filter) */}
          <LiquidGlassSurface
            as="div"
            variant="adaptive"
            bezel={11}
            scale={24}
            className="inline-flex h-9.5 shrink-0 items-center gap-0.5 rounded-full p-1"
          >
            <button
              type="button"
              onClick={toggleLanguage}
              aria-label={t.switchLangAria}
              title={t.switchLangTitle}
              className="lg-item inline-flex h-7.5 shrink-0 items-center gap-1 whitespace-nowrap px-2 text-[11px] font-semibold sm:px-2.5"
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
                className="lg-item inline-flex h-7.5 items-center gap-1 whitespace-nowrap px-2.5 text-[11px] font-semibold"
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
                className={`lg-item inline-flex h-7.5 items-center gap-1 whitespace-nowrap px-2.5 font-mono text-[11px] font-medium ${
                  effects3D ? 'lg-item--active' : ''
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
              className="lg-item inline-flex h-7.5 w-7.5 items-center justify-center"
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
                className="lg-item relative inline-flex h-7.5 w-7.5 items-center justify-center"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                {cartCount > 0 && (
                  <span className="absolute -end-0.5 -top-0.5 inline-flex min-w-[15px] items-center justify-center rounded-full bg-cyan-600 px-1 font-mono text-[9px] font-bold leading-3.5 tabular-nums text-white dark:bg-cyan-400 dark:text-[#0A0E17]">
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
              className="lg-item hidden h-7.5 w-7.5 items-center justify-center sm:inline-flex"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={t.navbar.toggleMenu}
              aria-expanded={mobileOpen}
              className={`lg-item inline-flex h-7.5 w-7.5 items-center justify-center lg:hidden ${
                mobileOpen ? 'lg-item--active' : ''
              }`}
            >
              {mobileOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </button>
          </LiquidGlassSurface>

          {/* Capsule 4: Single Prominent Trailing Action (Download CV) */}
          <LiquidGlassSurface
            as="div"
            variant="adaptive"
            prominent
            bezel={11}
            scale={22}
            className="hidden rounded-full sm:inline-flex"
          >
            <a
              href={profile.cvUrl}
              download={profile.cvFilename}
              className="lg-pill-btn inline-flex h-9.5 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[11px] font-semibold"
            >
              <Download className="h-3.5 w-3.5" />
              {t.navbar.downloadCv}
            </a>
          </LiquidGlassSurface>
        </div>
      </header>

      {/* Mobile Dropdown Sheet (Floating Liquid Glass Card) */}
      {mobileOpen && (
        <LiquidGlassSurface
          as="div"
          variant="adaptive"
          bezel={16}
          scale={24}
          data-allow-scroll="true"
          className="mx-auto mt-2 max-h-[75vh] max-w-5xl overflow-y-auto overscroll-contain rounded-2xl p-3 lg:hidden"
        >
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
                  className="lg-item rounded-xl px-3 py-2.5 text-start text-sm font-semibold text-emerald-700 dark:text-[#10B981]"
                >
                  {link.label}
                </button>
              ) : (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className="lg-item rounded-xl px-3 py-2.5 text-sm font-medium"
                >
                  {link.label}
                </a>
              )
            )}
          </nav>

          <div className="mt-3 flex items-center gap-2 border-t border-slate-300/45 pt-3 dark:border-white/12">
            <a
              href={profile.cvUrl}
              download={profile.cvFilename}
              onClick={() => setMobileOpen(false)}
              className="lg-item lg-item--active inline-flex h-9.5 flex-1 items-center justify-center gap-2 whitespace-nowrap px-4 text-sm font-semibold"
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
              className="lg-item inline-flex h-9.5 w-9.5 items-center justify-center"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </LiquidGlassSurface>
      )}
    </div>
  );
};
