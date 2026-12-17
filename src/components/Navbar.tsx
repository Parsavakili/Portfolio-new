import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Box,
  Brain,
  ChevronDown,
  Download,
  Languages as LanguagesIcon,
  Menu,
  Moon,
  ShoppingBag,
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

const PRIMARY_DESKTOP_HREFS = new Set([
  '#about',
  '#projects',
  '#experience',
  '#shop',
  '#blog',
  '#contact',
]);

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
  const [moreOpen, setMoreOpen] = useState(false);
  const [activeHref, setActiveHref] = useState<string>('#about');
  const navRef = useRef<HTMLElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const moreMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const headerWrapRef = useRef<HTMLDivElement | null>(null);

  const visibleLinks = useMemo(
    () =>
      t.navbar.links.filter((link) => {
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
      }),
    [t.navbar.links, siteSettings]
  );

  const primaryDesktopLinks = useMemo(
    () => visibleLinks.filter((l) => PRIMARY_DESKTOP_HREFS.has(l.href)),
    [visibleLinks]
  );
  const secondaryDesktopLinks = useMemo(
    () => visibleLinks.filter((l) => !PRIMARY_DESKTOP_HREFS.has(l.href)),
    [visibleLinks]
  );
  const isSecondaryActive = secondaryDesktopLinks.some(
    (l) => l.href === activeHref
  );
  const mobileSectionLinks = useMemo(
    () => visibleLinks.filter((l) => l.href !== '#shop' && l.href !== '#blog'),
    [visibleLinks]
  );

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

  useEffect(() => {
    if (!moreOpen && !mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (moreOpen) moreMenuButtonRef.current?.focus();
        setMoreOpen(false);
        if (mobileOpen) mobileMenuButtonRef.current?.focus();
        setMobileOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (moreOpen && moreMenuRef.current && target && !moreMenuRef.current.contains(target)) {
        setMoreOpen(false);
      }
      if (mobileOpen && headerWrapRef.current && target && !headerWrapRef.current.contains(target)) {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [moreOpen, mobileOpen]);

  const showCv = siteSettings.showNavCvButton && siteSettings.showCvDownload;
  const hasDesktopUtility =
    siteSettings.showNavLangToggle ||
    siteSettings.showNavViewSwitch ||
    siteSettings.showNavThemeToggle ||
    (siteSettings.aiEnabled && siteSettings.aiShowInNavbar);

  return (
    <div
      ref={headerWrapRef}
      className={`${
        siteSettings.stickyNavbar ? 'sticky top-0' : 'relative'
      } pwa-nav-safe-top z-40 px-2.5 sm:px-4`}
    >
      <header className="lg-scroll-buoy mx-auto flex max-w-7xl items-center justify-between gap-2">
        {/* Zone 1: Brand Wordmark */}
        {siteSettings.showNavBrand ? (
          <LiquidGlassSurface
            as="div"
            variant="adaptive"
            bezel={9}
            scale={18}
            className="inline-flex h-[28px] !min-h-0 min-w-0 max-w-[148px] shrink items-center rounded-full p-[2px] sm:max-w-[200px] lg:h-10 lg:p-1 lg:shrink-0"
          >
            <a
              href="#about"
              onClick={() => setActiveHref('#about')}
              className="lg-item typo-display inline-flex !h-[24px] !min-h-0 min-w-0 items-center truncate whitespace-nowrap px-2 text-[11px] font-bold tracking-tight sm:px-2.5 lg:!h-8 lg:px-3 lg:text-[14px]"
            >
              <span className="truncate">{profile.name}</span>
            </a>
          </LiquidGlassSurface>
        ) : (
          <div aria-hidden="true" className="hidden lg:block" />
        )}

        {/* Zone 2: Clean Single-Row Desktop Navigation + Compact "More" Popover */}
        <div ref={moreMenuRef} className="relative hidden min-w-0 items-center lg:flex">
          <LiquidGlassSurface
            as="nav"
            surfaceRef={navRef}
            aria-label={t.navbar.primaryAria}
            variant="adaptive"
            bezel={12}
            scale={26}
            className="typo-hud lg-has-slider inline-flex h-10 min-w-0 items-center gap-0.5 rounded-full p-1"
          >
            <LiquidSliderIndicator
              containerRef={navRef}
              activeKey={`${isSecondaryActive ? '#__more__' : activeHref}-${isRtl ? 'rtl' : 'ltr'}`}
              variant="adaptive"
            />
            {primaryDesktopLinks.map((link) =>
              link.href === '#shop' ? (
                <button
                  key={link.href}
                  type="button"
                  onClick={openStoreView}
                  data-testid="nav-open-store"
                  className="lg-item relative inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-500/12 xl:px-3 dark:text-emerald-300"
                >
                  <ShoppingBag className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-300" />
                  {renderWaveWords(link.label)}
                  {cartCount > 0 && (
                    <span className="typo-telemetry inline-flex min-w-[16px] items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-white tabular-nums dark:bg-emerald-400 dark:text-[#02040a]">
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
                  className="lg-item relative inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold text-cyan-700 transition-colors hover:bg-cyan-500/12 xl:px-3 dark:text-cyan-300"
                >
                  <BookOpen className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-300" />
                  {renderWaveWords(link.label)}
                </button>
              ) : (
                <a
                  key={link.href}
                  href={link.href}
                  aria-current={activeHref === link.href ? 'location' : undefined}
                  data-liquid-active={activeHref === link.href ? 'true' : undefined}
                  onClick={() => setActiveHref(link.href)}
                  className={`lg-item relative inline-flex h-8 shrink-0 items-center whitespace-nowrap px-2.5 text-xs font-medium xl:px-3 ${
                    activeHref === link.href ? 'lg-item--slid-active font-semibold' : ''
                  }`}
                >
                  {renderWaveWords(link.label)}
                </a>
              )
            )}

            {secondaryDesktopLinks.length > 0 && (
              <button
                ref={moreMenuButtonRef}
                type="button"
                onClick={() => setMoreOpen((prev) => !prev)}
                aria-expanded={moreOpen}
                aria-controls="desktop-more-sections"
                data-liquid-active={isSecondaryActive ? 'true' : undefined}
                className={`lg-item relative inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap px-2.5 text-xs font-medium ${
                  isSecondaryActive ? 'lg-item--slid-active font-semibold' : ''
                }`}
              >
                <span>{isRtl ? 'بیشتر' : 'More'}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                    moreOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            )}
          </LiquidGlassSurface>

          {secondaryDesktopLinks.length > 0 && moreOpen && (
            <nav
              id="desktop-more-sections"
              aria-label={isRtl ? 'بخش‌های بیشتر سایت' : 'Additional site sections'}
              className="absolute end-0 top-[calc(100%+8px)] z-50 min-w-[168px] rounded-2xl border border-slate-200/80 bg-white/95 p-1.5 shadow-xl backdrop-blur-xl dark:border-white/12 dark:bg-[#0D1322]/95"
            >
              {secondaryDesktopLinks.map((link) => {
                const isActive = activeHref === link.href;
                return (
                  <a
                    key={link.href}
                    href={link.href}
                    aria-current={isActive ? 'location' : undefined}
                    onClick={() => {
                      setActiveHref(link.href);
                      setMoreOpen(false);
                    }}
                    className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                      isActive
                        ? 'bg-cyan-500/15 font-semibold text-cyan-700 dark:text-cyan-300'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/8'
                    }`}
                  >
                    <span>{link.label}</span>
                  </a>
                );
              })}
            </nav>
          )}
        </div>

        {/* Zone 3: Compact Utilities Capsule + Single Primary CTA */}
        <div className="flex shrink-0 items-center gap-1.5">
          <LiquidGlassSurface
            as="div"
            variant="adaptive"
            bezel={9}
            scale={20}
            className={`typo-hud h-[28px] !min-h-0 shrink-0 items-center gap-0.5 rounded-full p-[2px] lg:h-10 lg:p-1 ${
              hasDesktopUtility ? 'inline-flex' : 'inline-flex lg:hidden'
            }`}
          >
            {siteSettings.showNavLangToggle && (
              <button
                type="button"
                onClick={toggleLanguage}
                aria-label={t.switchLangAria}
                title={t.switchLangTitle}
                className="lg-item inline-flex !h-[24px] !min-h-0 shrink-0 items-center gap-1 whitespace-nowrap px-2 text-[10.5px] font-semibold lg:!h-8 lg:text-[11px]"
              >
                <LanguagesIcon className="h-3 w-3 shrink-0 lg:h-3.5 lg:w-3.5" />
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
                  className="lg-item hidden !h-[24px] w-[24px] !min-h-0 shrink-0 items-center justify-center whitespace-nowrap sm:inline-flex lg:!h-8 lg:w-8 2xl:w-auto 2xl:gap-1 2xl:px-2.5 2xl:text-[11px] 2xl:font-semibold"
                >
                  <Box className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" />
                  <span className="hidden 2xl:inline">{t.navbar.view3D}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onToggle3D}
                  aria-label={effects3D ? t.navbar.disable3D : t.navbar.enable3D}
                  aria-pressed={effects3D}
                  title={effects3D ? t.navbar.scene3DOn : t.navbar.scene3DOff}
                  className={`lg-item hidden !h-[24px] w-[24px] !min-h-0 shrink-0 items-center justify-center whitespace-nowrap sm:inline-flex lg:!h-8 lg:w-8 ${
                    effects3D ? 'lg-item--active' : ''
                  }`}
                >
                  <Box className="h-3.5 w-3.5 shrink-0" />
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
                className="lg-item inline-flex !h-[24px] w-[24px] !min-h-0 shrink-0 items-center justify-center lg:!h-8 lg:w-8"
              >
                {theme === 'dark' ? (
                  <Sun className="h-3 w-3 lg:h-3.5 lg:w-3.5" />
                ) : (
                  <Moon className="h-3 w-3 lg:h-3.5 lg:w-3.5" />
                )}
              </button>
            )}

            <PWAInstallButton compact />

            {siteSettings.aiEnabled && siteSettings.aiShowInNavbar && (
              <button
                type="button"
                onClick={() => setAiChatOpen(true)}
                data-testid="nav-open-ai"
                aria-label={isRtl ? 'ماگما AI' : 'Magma AI'}
                title={isRtl ? 'ماگما AI' : 'Magma AI'}
                className="lg-item relative hidden !h-[24px] w-[24px] !min-h-0 shrink-0 items-center justify-center gap-1.5 rounded-full text-emerald-700 transition-colors hover:bg-emerald-500/12 sm:inline-flex lg:!h-8 lg:w-8 xl:w-auto xl:px-2.5 xl:text-[11px] xl:font-semibold dark:text-emerald-200"
              >
                <Brain className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden xl:inline">{isRtl ? 'ماگما AI' : 'Magma AI'}</span>
              </button>
            )}

            {siteSettings.showShop && (
              <button
                type="button"
                onClick={openStoreView}
                aria-label={t.shop.title}
                title={t.shop.title}
                className="lg-item relative inline-flex !h-[24px] !min-h-0 shrink-0 items-center justify-center gap-1 rounded-full bg-emerald-500/15 px-1.5 text-[10.5px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-500/25 sm:px-2 dark:bg-emerald-500/20 dark:text-emerald-300 lg:hidden"
              >
                <ShoppingBag className="h-3 w-3 shrink-0" />
                <span className="hidden sm:inline">{t.navbar.shopShort}</span>
                {cartCount > 0 && (
                  <span className="inline-flex min-w-[14px] items-center justify-center rounded-full bg-emerald-500 px-1 font-mono text-[9px] font-bold leading-3.5 tabular-nums text-white dark:bg-emerald-400 dark:text-[#0A0E17]">
                    {cartCount}
                  </span>
                )}
              </button>
            )}

            <button
              ref={mobileMenuButtonRef}
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={t.navbar.toggleMenu}
              aria-controls="portfolio-mobile-navigation"
              aria-expanded={mobileOpen}
              className={`lg-item inline-flex !h-[24px] w-[24px] !min-h-0 shrink-0 items-center justify-center lg:hidden ${
                mobileOpen ? 'lg-item--active' : ''
              }`}
            >
              {mobileOpen ? (
                <X className="h-3.5 w-3.5" />
              ) : (
                <Menu className="h-3.5 w-3.5" />
              )}
            </button>
          </LiquidGlassSurface>

          {/* Single Prominent Trailing Action (Download CV) */}
          {showCv && (
            <LiquidGlassSurface
              as="div"
              variant="adaptive"
              prominent
              bezel={11}
              scale={22}
              className="hidden h-10 shrink-0 items-center rounded-full lg:inline-flex"
            >
              <a
                href={profile.cvUrl}
                download={profile.cvFilename}
                title={t.navbar.downloadCv}
                className="lg-pill-btn typo-hud inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold xl:px-3.5"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden xl:inline">{t.navbar.downloadCv}</span>
                <span className="xl:hidden">{t.hud.cvShort}</span>
              </a>
            </LiquidGlassSurface>
          )}
        </div>
      </header>

      {/* Ultra-Compact Docked Single-Column OLED Mobile Side Panel */}
      <aside
        id="portfolio-mobile-navigation"
        aria-label={t.navbar.mobileAria}
        aria-hidden={!mobileOpen}
        data-allow-scroll="true"
        className={`magma-side-drawer typo-hud absolute end-2.5 top-[calc(100%+6px)] z-50 flex w-[176px] min-w-[164px] max-w-[196px] flex-col space-y-2 overflow-y-auto overscroll-contain [touch-action:pan-y_pinch-zoom] rounded-2xl p-2 max-h-[calc(100dvh-3.75rem)] transition-[transform,opacity,visibility] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none sm:end-4 lg:hidden ${
          mobileOpen
            ? 'visible translate-x-0 opacity-100 pointer-events-auto'
            : `invisible pointer-events-none opacity-0 ${
                isRtl ? '-translate-x-4' : 'translate-x-4'
              }`
        }`}
      >
        {/* 1. Top Quick-Action Buttons (28px, single vertical column) */}
        <div className="flex flex-col gap-1">
          {siteSettings.showShop && (
            <button
              type="button"
              tabIndex={mobileOpen ? undefined : -1}
              onClick={() => {
                setMobileOpen(false);
                openStoreView();
              }}
              className="magma-drawer-btn flex !h-[28px] w-full !min-h-0 items-center justify-between gap-1.5 !rounded-lg !py-1 !px-2.5 text-[11px] font-medium text-emerald-300 active:scale-[0.97]"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t.navbar.shopShort}</span>
              </span>
              {cartCount > 0 && (
                <span className="inline-flex min-w-[14px] items-center justify-center rounded-full bg-emerald-500 px-1 text-[9px] font-bold text-[#02040a] tabular-nums">
                  {cartCount}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            tabIndex={mobileOpen ? undefined : -1}
            onClick={() => {
              setMobileOpen(false);
              openBlogView();
            }}
            data-testid="mobile-nav-open-blog"
            className="magma-drawer-btn flex !h-[28px] w-full !min-h-0 items-center gap-1.5 !rounded-lg !py-1 !px-2.5 text-[11px] font-medium text-cyan-300 active:scale-[0.97]"
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{isRtl ? 'وبلاگ' : 'Blog'}</span>
          </button>

          {siteSettings.aiEnabled && siteSettings.aiShowInNavbar && (
            <button
              type="button"
              tabIndex={mobileOpen ? undefined : -1}
              onClick={() => {
                setMobileOpen(false);
                setAiChatOpen(true);
              }}
              data-testid="mobile-nav-open-ai"
              className="magma-drawer-btn flex !h-[28px] w-full !min-h-0 items-center gap-1.5 !rounded-lg !py-1 !px-2.5 text-[11px] font-medium text-emerald-200 active:scale-[0.97]"
            >
              <Brain className="h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
              <span className="truncate">{isRtl ? 'ماگما AI' : 'Magma AI'}</span>
            </button>
          )}

          {siteSettings.showNavViewSwitch && (
            <button
              type="button"
              tabIndex={mobileOpen ? undefined : -1}
              onClick={() => {
                setMobileOpen(false);
                if (onLaunchSpace3D) {
                  onLaunchSpace3D();
                } else {
                  onToggle3D();
                }
              }}
              className="magma-drawer-btn flex !h-[28px] w-full !min-h-0 items-center gap-1.5 !rounded-lg !py-1 !px-2.5 text-[11px] font-medium text-slate-200 active:scale-[0.97]"
            >
              <Box className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
              <span className="truncate">{t.navbar.view3D}</span>
            </button>
          )}
        </div>

        {/* 2. Middle Section Links (24px, single vertical column) */}
        <nav
          id="mobile-nav-sections-list"
          aria-label={t.navbar.mobileAria}
          className="flex flex-col gap-0.5 border-t border-white/[0.07] pt-1.5"
        >
          {mobileSectionLinks.map((link) => {
            const isActive = activeHref === link.href;
            return (
              <a
                key={link.href}
                href={link.href}
                tabIndex={mobileOpen ? undefined : -1}
                aria-current={isActive ? 'location' : undefined}
                onClick={() => {
                  setActiveHref(link.href);
                  setMobileOpen(false);
                }}
                className={`magma-drawer-link flex !h-[24px] w-full !min-h-0 items-center !rounded-md !py-0.5 !px-2.5 text-[11px] font-medium active:scale-[0.97] ${
                  isActive ? 'magma-drawer-link--active font-semibold' : ''
                }`}
              >
                <span className="truncate">{link.label}</span>
              </a>
            );
          })}
        </nav>

        {/* 3. Bottom CTA Buttons (28px, single vertical column) */}
        <div className="flex flex-col gap-1 border-t border-white/[0.07] pt-1.5">
          {showCv && (
            <a
              href={profile.cvUrl}
              download={profile.cvFilename}
              tabIndex={mobileOpen ? undefined : -1}
              onClick={() => setMobileOpen(false)}
              className="magma-drawer-link--active flex !h-[28px] w-full !min-h-0 items-center justify-center gap-1.5 whitespace-nowrap !rounded-lg border border-white/15 !py-1 !px-2.5 text-[11px] font-medium text-white active:scale-[0.97]"
            >
              <Download className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t.navbar.downloadCv}</span>
            </a>
          )}
          <PWAInstallButton
            shortLabel
            tabIndex={mobileOpen ? undefined : -1}
            iconClassName="h-3.5 w-3.5 shrink-0 text-cyan-300"
            className="magma-drawer-btn flex !h-[28px] w-full !min-h-0 items-center justify-center gap-1.5 whitespace-nowrap !rounded-lg !py-1 !px-2.5 text-[11px] font-medium text-cyan-200 active:scale-[0.97]"
          />
        </div>
      </aside>
    </div>
  );
};
