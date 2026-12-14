import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Box,
  Download,
  Languages as LanguagesIcon,
  Menu,
  Moon,
  ShoppingBag,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { usePortfolioI18n } from '../i18n/translations';
import { useShopStore } from '../store/useShopStore';
import { useSpaceStore } from '../store/useSpaceStore';
import { LiquidGlassSurface } from './LiquidGlassSurface';
import { LiquidSliderIndicator } from './LiquidSliderIndicator';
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
  const { isRtl, t, data, siteSettings, toggleLanguage } = usePortfolioI18n();
  const openStoreView = useSpaceStore((s) => s.openStoreView);
  const openBlogView = useSpaceStore((s) => s.openBlogView);
  const setAiChatOpen = useSpaceStore((s) => s.setAiChatOpen);
  const cart = useShopStore((s) => s.cart);
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const profile = data.profile;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeHref, setActiveHref] = useState<string>('#about');
  const navRef = useRef<HTMLElement | null>(null);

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

  useEffect(() => {
    const sectionLinks = visibleLinks.filter(
      (l) => l.href !== '#shop' && l.href !== '#blog'
    );
    const handleScrollSpy = () => {
      const triggerOffset = Math.min(260, window.innerHeight * 0.32);
      const positioned: Array<{ href: string; top: number }> = [];
      for (const link of sectionLinks) {
        const id = link.href.replace(/^#/, '');
        const el = document.getElementById(id);
        if (el) {
          positioned.push({ href: link.href, top: el.getBoundingClientRect().top });
        }
      }
      positioned.sort((a, b) => a.top - b.top);

      let current: string = positioned[0]?.href ?? sectionLinks[0]?.href ?? '#about';
      for (const item of positioned) {
        if (item.top <= triggerOffset) {
          current = item.href;
        }
      }
      setActiveHref((prev) => (prev === current ? prev : current));
    };

    handleScrollSpy();
    window.addEventListener('scroll', handleScrollSpy, { passive: true });
    window.addEventListener('resize', handleScrollSpy, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScrollSpy);
      window.removeEventListener('resize', handleScrollSpy);
    };
  }, [visibleLinks]);

  const showCv = siteSettings.showNavCvButton && siteSettings.showCvDownload;
  const hasDesktopUtility =
    siteSettings.showNavLangToggle ||
    siteSettings.showNavViewSwitch ||
    siteSettings.showNavThemeToggle;

  return (
    <div
      className={`${
        siteSettings.stickyNavbar ? 'sticky top-0' : 'relative'
      } pwa-nav-safe-top z-40 px-2 sm:px-4`}
    >
      <header className="lg-scroll-buoy mx-auto flex max-w-6xl items-center justify-between gap-1.5 sm:gap-2">
        {/* Capsule 1: Brand Wordmark */}
        {siteSettings.showNavBrand ? (
          <LiquidGlassSurface
            as="div"
            variant="adaptive"
            bezel={11}
            scale={22}
            className="inline-flex h-10 min-w-0 max-w-[120px] items-center rounded-full p-1 sm:h-9.5 sm:max-w-none sm:shrink-0"
          >
            <a
              href="#about"
              onClick={() => setActiveHref('#about')}
              className="lg-item typo-display inline-flex h-8 min-w-0 items-center truncate whitespace-nowrap px-2 text-xs font-bold tracking-tight sm:h-7.5 sm:px-3 sm:text-[14px]"
            >
              <span className="truncate">{profile.name}</span>
            </a>
          </LiquidGlassSurface>
        ) : (
          <div aria-hidden="true" className="hidden lg:block" />
        )}

        {/* Capsule 2: Section Navigation Links ONLY (HIG Tab Bar / Section Bar Rule) */}
        <LiquidGlassSurface
          as="nav"
          surfaceRef={navRef}
          aria-label={t.navbar.primaryAria}
          variant="adaptive"
          bezel={12}
          scale={26}
          className="typo-hud lg-has-slider hidden h-9.5 min-w-0 items-center gap-0.5 overflow-x-auto rounded-full p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex"
        >
          <LiquidSliderIndicator
            containerRef={navRef}
            activeKey={`${activeHref}-${isRtl ? 'rtl' : 'ltr'}`}
            variant="adaptive"
          />
          {visibleLinks.map((link) =>
            link.href === '#shop' ? (
              <button
                key={link.href}
                type="button"
                onClick={openStoreView}
                data-testid="nav-open-store"
                className="lg-item relative inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-500/45 bg-emerald-500/15 px-3.5 text-[13px] font-bold text-emerald-800 shadow-[0_0_14px_rgba(16,185,129,0.22)] transition-all hover:scale-[1.03] hover:bg-emerald-500/25 dark:border-emerald-400/50 dark:bg-emerald-500/20 dark:text-emerald-300"
              >
                <ShoppingBag className="h-4.5 w-4.5 shrink-0 text-emerald-600 dark:text-emerald-300" />
                {renderWaveWords(link.label)}
                {cartCount > 0 && (
                  <span className="typo-telemetry inline-flex min-w-[17px] items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-white tabular-nums dark:bg-emerald-400 dark:text-[#02040a]">
                    {cartCount}
                  </span>
                )}
              </button>
            ) : link.href === '#blog' ? (
              <button
                key={link.href}
                type="button"
                onClick={openBlogView}
                data-testid="nav-open-blog"
                className="lg-item relative inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-cyan-500/40 bg-cyan-500/12 px-3 text-[12.5px] font-bold text-cyan-800 transition-all hover:scale-[1.03] hover:bg-cyan-500/20 dark:border-cyan-400/45 dark:bg-cyan-500/15 dark:text-cyan-300"
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-300" />
                {renderWaveWords(link.label)}
              </button>
            ) : (
              <a
                key={link.href}
                href={link.href}
                data-liquid-active={activeHref === link.href ? 'true' : undefined}
                onClick={() => setActiveHref(link.href)}
                className={`lg-item relative inline-flex h-7.5 shrink-0 items-center whitespace-nowrap px-2.5 text-xs font-medium ${
                  activeHref === link.href
                    ? 'lg-item--slid-active font-semibold'
                    : ''
                }`}
              >
                {renderWaveWords(link.label)}
              </a>
            )
          )}
        </LiquidGlassSurface>

        {/* Right Side: Utilities Capsule + Separate Prominent CTA Capsule */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          {/* Capsule 3: Shared Utilities Toolbar Group (zero nested backdrop-filter) */}
          <LiquidGlassSurface
            as="div"
            variant="adaptive"
            bezel={11}
            scale={24}
            className={`typo-hud h-10 shrink-0 items-center gap-0.5 rounded-full p-1 sm:h-9.5 ${
              hasDesktopUtility ? 'inline-flex' : 'inline-flex lg:hidden'
            }`}
          >
            {siteSettings.showNavLangToggle && (
              <button
                type="button"
                onClick={toggleLanguage}
                aria-label={t.switchLangAria}
                title={t.switchLangTitle}
                className="lg-item inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap px-1.5 text-[11px] font-semibold sm:h-7.5 sm:px-2.5"
              >
                <LanguagesIcon className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
                <span>{t.switchLangShort}</span>
              </button>
            )}

            {siteSettings.showNavViewSwitch &&
              (onLaunchSpace3D ? (
                <button
                  type="button"
                  onClick={onLaunchSpace3D}
                  aria-label={t.navbar.view3D}
                  title={t.navbar.view3D}
                  className="lg-item inline-flex h-8 items-center gap-1 whitespace-nowrap px-1.5 text-[11px] font-semibold sm:h-7.5 sm:px-2.5"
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
                  className={`lg-item inline-flex h-8 items-center gap-1 whitespace-nowrap px-1.5 font-mono text-[11px] font-semibold sm:h-7.5 sm:px-2.5 ${
                    effects3D ? 'lg-item--active' : ''
                  }`}
                >
                  <Box className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">3D</span>
                </button>
              ))}

            {siteSettings.showNavThemeToggle && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={
                  theme === 'dark' ? t.navbar.switchToLight : t.navbar.switchToDark
                }
                title={
                  theme === 'dark' ? t.navbar.switchToLight : t.navbar.switchToDark
                }
                className="lg-item inline-flex h-8 w-8 items-center justify-center sm:h-7.5 sm:w-7.5"
              >
                {theme === 'dark' ? (
                  <Sun className="h-3.5 w-3.5" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )}
              </button>
            )}

            <PWAInstallButton compact />

            {siteSettings.aiEnabled && siteSettings.aiShowInNavbar && (
              <button
                type="button"
                onClick={() => setAiChatOpen(true)}
                data-testid="nav-open-ai"
                aria-label={isRtl ? 'دستیار هوش مصنوعی' : 'AI Assistant'}
                title={isRtl ? 'دستیار هوش مصنوعی' : 'AI Assistant'}
                className="lg-item relative hidden h-8 shrink-0 items-center justify-center gap-1 rounded-full border border-cyan-500/40 bg-cyan-500/12 px-2 text-[11px] font-bold text-cyan-800 transition-transform hover:scale-105 sm:inline-flex sm:h-7.5 sm:px-2.5 dark:border-cyan-400/45 dark:bg-cyan-500/15 dark:text-cyan-200"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-300" />
                <span>{isRtl ? 'هوش مصنوعی' : 'AI'}</span>
              </button>
            )}

            {siteSettings.showShop && (
              <button
                type="button"
                onClick={openStoreView}
                aria-label={t.shop.title}
                title={t.shop.title}
                className="lg-item relative inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-full border border-emerald-500/45 bg-emerald-500/15 px-2.5 text-[12px] font-bold text-emerald-800 shadow-[0_0_12px_rgba(16,185,129,0.2)] transition-transform hover:scale-105 sm:gap-1.5 sm:px-3 sm:text-[14px] dark:border-emerald-400/50 dark:bg-emerald-500/20 dark:text-emerald-300 lg:hidden"
              >
                <ShoppingBag className="h-4 w-4 shrink-0 sm:h-4.5 sm:w-4.5" />
                <span>{t.navbar.shopShort}</span>
                {cartCount > 0 && (
                  <span className="inline-flex min-w-[16px] items-center justify-center rounded-full bg-emerald-500 px-1 font-mono text-[9px] font-bold leading-3.5 tabular-nums text-white dark:bg-emerald-400 dark:text-[#0A0E17]">
                    {cartCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={t.navbar.toggleMenu}
              aria-expanded={mobileOpen}
              className={`lg-item inline-flex h-8 w-8 items-center justify-center sm:h-7.5 sm:w-7.5 lg:hidden ${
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
          {showCv && (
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
                className="lg-pill-btn typo-hud inline-flex h-9.5 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13px] font-semibold"
              >
                <Download className="h-3.5 w-3.5" />
                {t.navbar.downloadCv}
              </a>
            </LiquidGlassSurface>
          )}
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
          className="typo-hud mx-auto mt-2 max-h-[75dvh] max-w-5xl overflow-y-auto overscroll-contain [touch-action:pan-y_pinch-zoom] rounded-2xl p-3 lg:hidden"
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
                  className="lg-item flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2.5 text-start text-base font-bold text-emerald-700 dark:text-emerald-300"
                >
                  <ShoppingBag className="h-5 w-5 shrink-0" />
                  <span>{link.label}</span>
                </button>
              ) : link.href === '#blog' ? (
                <button
                  key={link.href}
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    openBlogView();
                  }}
                  data-testid="mobile-nav-open-blog"
                  className="lg-item flex min-h-[44px] items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/12 px-3.5 py-2.5 text-start text-base font-bold text-cyan-800 dark:text-cyan-300"
                >
                  <BookOpen className="h-5 w-5 shrink-0" />
                  <span>{link.label}</span>
                </button>
              ) : (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className="lg-item flex min-h-[42px] items-center rounded-xl px-3 py-2 text-sm font-medium"
                >
                  {link.label}
                </a>
              )
            )}

            {siteSettings.aiEnabled && siteSettings.aiShowInNavbar && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  setAiChatOpen(true);
                }}
                data-testid="mobile-nav-open-ai"
                className="lg-item flex min-h-[44px] items-center gap-2 rounded-xl border border-indigo-500/40 bg-indigo-500/12 px-3.5 py-2.5 text-start text-base font-bold text-indigo-800 dark:text-indigo-200"
              >
                <Sparkles className="h-5 w-5 shrink-0" />
                <span>{isRtl ? 'گفتگو با دستیار هوشمند' : 'Ask AI Assistant'}</span>
              </button>
            )}
          </nav>

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-300/45 pt-3 dark:border-white/12">
            {showCv && (
              <a
                href={profile.cvUrl}
                download={profile.cvFilename}
                onClick={() => setMobileOpen(false)}
                className="lg-item lg-item--active inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 whitespace-nowrap px-4 text-sm font-semibold"
              >
                <Download className="h-4 w-4" />
                {t.navbar.downloadCv}
              </a>
            )}
            <PWAInstallButton className="lg-item inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-cyan-500/40 bg-cyan-500/12 px-4 text-sm font-semibold text-cyan-700 dark:text-cyan-200" />
          </div>
        </LiquidGlassSurface>
      )}
    </div>
  );
};
