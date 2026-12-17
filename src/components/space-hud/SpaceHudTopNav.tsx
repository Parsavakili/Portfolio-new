import React from 'react';
import {
  BookOpen,
  Brain,
  Download,
  Languages as LanguagesIcon,
  Layers,
  Menu,
  Move3d,
  Orbit,
  ShoppingBag,
  X,
} from 'lucide-react';
import { LiquidGlassSurface } from '../LiquidGlassSurface';
import { LiquidSliderIndicator } from '../LiquidSliderIndicator';
import { PWAInstallButton } from '../PWAInstallButton';
import { splitLabelForLiquidWave } from '../../utils/navLiquidWave';
import type { SpaceHudController } from './useSpaceHudController';

interface SpaceHudTopNavProps {
  controller: SpaceHudController;
}

export const SpaceHudTopNav: React.FC<SpaceHudTopNavProps> = ({
  controller,
}) => {
  const {
    isRtl,
    t,
    profile,
    siteSettings,
    visibleSectorIds,
    sectionMeta,
    displaySector,
    liquidWave,
    hudHeaderWrapRef,
    desktopNavRef,
    mobileNavRef,
    waveTurbulenceRef,
    waveOffsetRef,
    waveDisplacementRef,
    freeOrbit,
    toggleFreeOrbit,
    markInteracted,
    goToSector,
    handleNavSectorClick,
    showOrbitOverview,
    setViewMode,
    openBlogView,
    setAiChatOpen,
    openStoreView,
    cartCount,
    toggleLanguage,
    hudMenuOpen,
    setHudMenuOpen,
  } = controller;

  const renderSectorNavTabs = (isMobile: boolean) =>
    visibleSectorIds.map((sectorId) => {
      const meta = sectionMeta[sectorId];
      const isActive = displaySector === sectorId;
      const isWaving = liquidWave?.sector === sectorId;
      const waveEpoch = isWaving ? liquidWave.epoch : 0;
      const words = splitLabelForLiquidWave(meta.label);
      const clickStyle = isWaving
        ? ({
            '--wave-x': `${liquidWave.xPercent}%`,
            '--wave-y': `${liquidWave.yPercent}%`,
          } as React.CSSProperties)
        : undefined;

      return (
        <button
          key={sectorId}
          type="button"
          data-liquid-nav="true"
          data-liquid-active={isActive ? 'true' : undefined}
          onClick={(e) => handleNavSectorClick(sectorId, e)}
          style={clickStyle}
          className={`${isMobile ? '' : 'lg-item'} lg-nav-tab typo-nav-pill shrink-0 whitespace-nowrap ${
            isMobile
              ? 'inline-flex items-center justify-center px-3 py-1 rounded-full text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors'
              : 'inline-flex h-7.5 items-center justify-center px-2.5 text-[11.5px] xl:px-3 xl:text-xs'
          } ${
            isMobile
              ? isActive
                ? 'bg-teal-400/18 border border-teal-400/35 text-white shadow-[0_0_10px_rgba(45,212,191,0.18)]'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
              : isActive
                ? 'lg-item--slid-active font-semibold text-white'
                : ''
          }`}
        >
          {isWaving && (
            <>
              <span
                key={`ripple-${waveEpoch}`}
                aria-hidden="true"
                className="lg-nav-ripple-burst"
              />
              <span
                key={`ripple-echo-${waveEpoch}`}
                aria-hidden="true"
                className="lg-nav-ripple-burst lg-nav-ripple-burst--echo"
              />
              <span
                key={`sheen-${waveEpoch}`}
                aria-hidden="true"
                className="lg-nav-sheen-sweep"
              />
            </>
          )}
          <span
            key={`pill-${isWaving ? waveEpoch : 'idle'}`}
            className={`lg-nav-pill-body ${
              isWaving ? 'lg-nav-pill-body--waving' : ''
            }`}
          >
            <span
              className={`lg-nav-label ${
                isWaving ? 'lg-nav-label--waving' : ''
              }`}
            >
              {words.map((word, wordIdx) => (
                <span
                  key={`${wordIdx}-${word}`}
                  style={{ '--word-idx': wordIdx } as React.CSSProperties}
                  className="lg-nav-word"
                >
                  {word}
                </span>
              ))}
            </span>
          </span>
        </button>
      );
    });

  return (
    <>
      <svg
        width="0"
        height="0"
        aria-hidden="true"
        focusable="false"
        className="pointer-events-none fixed left-0 top-0 h-0 w-0 overflow-hidden"
      >
        <filter
          id="hud-nav-liquid-wave"
          x="-25%"
          y="-60%"
          width="150%"
          height="220%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            ref={waveTurbulenceRef}
            type="fractalNoise"
            baseFrequency="0.0200 0.0880"
            numOctaves={2}
            seed={3}
            result="liquidNoise"
          />
          <feOffset
            ref={waveOffsetRef}
            in="liquidNoise"
            dx={0}
            dy={0}
            result="liquidFlow"
          />
          <feDisplacementMap
            ref={waveDisplacementRef}
            in="SourceGraphic"
            in2="liquidFlow"
            scale={0}
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </svg>
      <h1 className="sr-only">
        {profile.name} — {profile.headline}
      </h1>

      {/* =====================================================================
          TOP NAVIGATION & TOOLBARS (Compact Uniform-Height Liquid Glass Bar)
      ===================================================================== */}
      <div
        ref={hudHeaderWrapRef}
        className="pwa-nav-safe-top pointer-events-none flex w-full flex-col items-center gap-1.5 px-2 sm:px-3"
      >
        <header className="pointer-events-none mx-auto flex w-full max-w-7xl min-w-0 flex-nowrap items-center justify-between gap-1.5 sm:gap-2">
          {/* Zone 1: Brand + 3D Scene Camera Controls (Single Compact Capsule) */}
          <LiquidGlassSurface
            as="div"
            bezel={11}
            scale={24}
            className="pointer-events-auto inline-flex h-9.5 shrink-0 items-center gap-0.5 rounded-full border border-white/15 bg-[#061015]/75 p-1 backdrop-blur-xl"
          >
            {siteSettings.showNavBrand && (
              <>
                <button
                  type="button"
                  onClick={() => goToSector(0)}
                  aria-label={t.hud.goToAboutAria}
                  title={profile.name}
                  dir={isRtl ? 'rtl' : 'ltr'}
                  className="lg-item typo-hud inline-flex h-7.5 shrink-0 items-center gap-1.5 px-2 text-start"
                >
                  <span className="typo-telemetry text-[11px] font-bold text-cyan-300">
                    {profile.shortMark}
                  </span>
                  <span className="typo-display hidden max-w-[136px] truncate text-xs font-bold tracking-tight text-white 2xl:inline">
                    {profile.name}
                  </span>
                </button>
                <span
                  aria-hidden="true"
                  className="mx-0.5 h-4 w-px shrink-0 bg-white/15"
                />
              </>
            )}

            <button
              type="button"
              onClick={showOrbitOverview}
              aria-label={t.hud.orbitMapAria}
              title={t.hud.orbitMapTitle}
              className="lg-item inline-flex h-7.5 w-7.5 shrink-0 items-center justify-center"
            >
              <Orbit className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
            </button>

            <button
              type="button"
              onClick={() => {
                markInteracted();
                toggleFreeOrbit();
              }}
              aria-pressed={freeOrbit}
              aria-label={freeOrbit ? t.hud.free3DAriaOn : t.hud.free3DAriaOff}
              title={freeOrbit ? t.hud.free3DTitleOn : t.hud.free3DTitleOff}
              className={`lg-item hidden h-7.5 w-7.5 shrink-0 items-center justify-center gap-1 whitespace-nowrap text-[11px] font-semibold sm:inline-flex 2xl:w-auto 2xl:px-2.5 ${
                freeOrbit ? 'lg-item--active text-emerald-200' : ''
              }`}
            >
              <Move3d
                className={`h-3.5 w-3.5 shrink-0 ${
                  freeOrbit ? 'text-emerald-300' : ''
                }`}
              />
              <span className="hidden 2xl:inline">
                {freeOrbit ? t.hud.flyShortOn : t.hud.free3D}
              </span>
            </button>

            {siteSettings.showNavViewSwitch && (
              <button
                type="button"
                onClick={() => setViewMode('2D')}
                data-testid="hud-switch-2d"
                aria-label={
                  isRtl ? 'سایت دو بعدی (نمای کلاسیک)' : '2D Site (Classic View)'
                }
                title={
                  isRtl
                    ? 'مشاهده سایت دو بعدی (نمای کلاسیک)'
                    : 'Switch to 2D Site (Classic View)'
                }
                className="lg-item inline-flex h-7.5 w-7.5 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full text-cyan-200 transition-colors hover:bg-cyan-500/18 hover:text-white 2xl:w-auto 2xl:px-2.5"
              >
                <Layers className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
                <span className="hidden 2xl:inline text-[11px] font-semibold">
                  {isRtl ? 'سایت دو بعدی' : '2D Site'}
                </span>
              </button>
            )}
          </LiquidGlassSurface>

          {/* Zone 2: Desktop Sector Navigation Tabs (Single Clean Row) */}
          <LiquidGlassSurface
            as="nav"
            surfaceRef={desktopNavRef}
            aria-label={t.hud.navAria}
            dir={isRtl ? 'rtl' : 'ltr'}
            bezel={12}
            scale={26}
            className={`typo-nav-pill lg-nav-capsule lg-has-slider pointer-events-auto hidden h-9.5 min-w-0 items-center gap-0.5 overflow-x-auto rounded-full p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex ${
              liquidWave ? 'lg-nav-capsule--rippling' : ''
            }`}
          >
            <LiquidSliderIndicator
              containerRef={desktopNavRef}
              activeKey={`${displaySector}-${isRtl ? 'rtl' : 'ltr'}`}
              variant="dark"
            />
            {renderSectorNavTabs(false)}
          </LiquidGlassSurface>

          {/* Zone 3: Unified Portals + Utilities Capsule (Same Exact h-9.5 Height) */}
          <LiquidGlassSurface
            as="div"
            bezel={11}
            scale={24}
            className="typo-hud pointer-events-auto inline-flex h-9.5 shrink-0 items-center gap-0.5 rounded-full border border-white/15 bg-[#061015]/75 p-1 backdrop-blur-xl"
          >
            <button
              type="button"
              onClick={openBlogView}
              data-testid="hud-open-blog"
              aria-label={isRtl ? 'وبلاگ و گپ‌وگفت' : 'Blog & Stories'}
              title={isRtl ? 'وبلاگ و گپ‌وگفت' : 'Blog & Stories'}
              className="lg-item inline-flex h-7.5 w-7.5 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full text-cyan-200 transition-colors hover:bg-cyan-500/15 hover:text-white xl:w-auto xl:px-2.5 xl:text-xs xl:font-semibold"
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
              <span className="hidden xl:inline">
                {isRtl ? 'وبلاگ' : 'Blog'}
              </span>
            </button>

            {siteSettings.aiEnabled && siteSettings.aiShowInNavbar && (
              <button
                type="button"
                onClick={() => setAiChatOpen(true)}
                data-testid="hud-open-ai"
                aria-label={isRtl ? 'باز کردن ماگما AI' : 'Open Magma AI'}
                title={isRtl ? 'ماگما AI' : 'Magma AI'}
                className="lg-item inline-flex h-7.5 w-7.5 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-emerald-100 transition-colors hover:bg-emerald-500/18 hover:text-white xl:w-auto xl:px-2.5 xl:text-xs xl:font-semibold"
              >
                <Brain
                  className="h-3.5 w-3.5 shrink-0 text-emerald-300"
                  aria-hidden="true"
                />
                <span className="hidden xl:inline">
                  {isRtl ? 'ماگما AI' : 'Magma AI'}
                </span>
              </button>
            )}

            {siteSettings.showShop && (
              <button
                type="button"
                onClick={openStoreView}
                data-testid="hud-open-store"
                aria-label={t.shop.title}
                title={t.shop.title}
                className="lg-item relative inline-flex h-7.5 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-emerald-500/22 px-2 text-xs font-semibold text-emerald-100 transition-colors hover:bg-emerald-500/32 hover:text-white sm:px-2.5"
              >
                <ShoppingBag className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                <span className="hidden sm:inline">{t.navbar.shopShort}</span>
                {cartCount > 0 && (
                  <span className="typo-telemetry inline-flex min-w-[15px] items-center justify-center rounded-full bg-emerald-400 px-1 text-[9px] font-bold text-[#02040a] tabular-nums">
                    {cartCount}
                  </span>
                )}
              </button>
            )}

            {siteSettings.showNavLangToggle && (
              <>
                <span
                  aria-hidden="true"
                  className="mx-0.5 h-4 w-px shrink-0 bg-white/15"
                />
                <button
                  type="button"
                  onClick={toggleLanguage}
                  aria-label={t.switchLangAria}
                  title={t.switchLangTitle}
                  className="lg-item inline-flex h-7.5 shrink-0 items-center justify-center gap-1 whitespace-nowrap px-2 text-[11px] font-semibold"
                >
                  <LanguagesIcon className="h-3 w-3 shrink-0 text-amber-300" />
                  <span>{t.switchLangShort}</span>
                </button>
              </>
            )}

            {siteSettings.showNavCvButton && siteSettings.showCvDownload && (
              <a
                href={profile.cvUrl}
                download={profile.cvFilename}
                aria-label={t.hud.downloadCv}
                title={t.hud.downloadCv}
                className="lg-item hidden h-7.5 w-7.5 shrink-0 items-center justify-center gap-1 whitespace-nowrap text-[11px] font-semibold text-white lg:inline-flex 2xl:w-auto 2xl:px-2.5"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden 2xl:inline">{t.hud.cvShort}</span>
              </a>
            )}

            <div className="hidden lg:inline-flex">
              <PWAInstallButton compact />
            </div>

            <button
              type="button"
              onClick={() => setHudMenuOpen((prev) => !prev)}
              aria-label={t.navbar.toggleMenu}
              aria-expanded={hudMenuOpen}
              className={`lg-item inline-flex h-7.5 w-7.5 shrink-0 items-center justify-center lg:hidden ${
                hudMenuOpen ? 'lg-item--active' : ''
              }`}
            >
              {hudMenuOpen ? (
                <X className="h-3.5 w-3.5" />
              ) : (
                <Menu className="h-3.5 w-3.5" />
              )}
            </button>
          </LiquidGlassSurface>
        </header>

        {/* Mobile & Tablet Quick Controls Dropdown Sheet (< lg) */}
        {hudMenuOpen && (
          <LiquidGlassSurface
            as="div"
            bezel={14}
            scale={22}
            dir={isRtl ? 'rtl' : 'ltr'}
            className="typo-hud pointer-events-auto w-full max-w-md rounded-xl p-1 bg-[#050d12]/55 backdrop-blur-md border border-white/[0.08] shadow-none lg:hidden"
            style={{ border: '1px solid rgba(255, 255, 255, 0.12)' }}
          >
            <div className="flex flex-row items-center gap-1.5 w-full overflow-x-auto no-scrollbar scrollbar-none [touch-action:pan-x]">
              <button
                type="button"
                onClick={() => {
                  markInteracted();
                  toggleFreeOrbit();
                  setHudMenuOpen(false);
                }}
                aria-pressed={freeOrbit}
                style={{
                  flex: 1,
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                }}
                className="h-8 shrink-0 px-2.5 rounded-lg flex items-center justify-center gap-1.5 text-[11px] font-medium whitespace-nowrap transition-all bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.07] text-slate-300"
              >
                <Move3d className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                <span>{freeOrbit ? t.hud.flyShortOn : t.hud.free3D}</span>
              </button>

              {siteSettings.showNavViewSwitch && (
                <button
                  type="button"
                  onClick={() => {
                    setHudMenuOpen(false);
                    setViewMode('2D');
                  }}
                  style={{
                    flex: 1,
                    border: '1px solid rgba(255, 255, 255, 0.12)',
                  }}
                  className="h-8 shrink-0 px-2.5 rounded-lg flex items-center justify-center gap-1.5 text-[11px] font-medium whitespace-nowrap transition-all bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.07] text-slate-300"
                >
                  <Layers className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
                  <span>{isRtl ? 'سایت دو بعدی' : '2D Site'}</span>
                </button>
              )}

              {siteSettings.showNavCvButton && siteSettings.showCvDownload && (
                <a
                  href={profile.cvUrl}
                  download={profile.cvFilename}
                  onClick={() => setHudMenuOpen(false)}
                  style={{
                    flex: 1,
                    border: '1px solid rgba(255, 255, 255, 0.12)',
                  }}
                  className="h-8 shrink-0 px-2.5 rounded-lg flex items-center justify-center gap-1.5 text-[11px] font-medium whitespace-nowrap transition-all bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.07] text-slate-300"
                >
                  <Download className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
                  <span>{t.navbar.downloadCv}</span>
                </a>
              )}

              <PWAInstallButton
                style={{
                  flex: 1,
                  border: '1px solid rgba(45, 212, 191, 0.35)',
                  backgroundColor: 'rgba(20, 184, 166, 0.15)',
                }}
                className="h-8 shrink-0 px-2.5 rounded-lg flex items-center justify-center gap-1.5 text-[11px] font-medium whitespace-nowrap transition-all bg-teal-400/15 hover:bg-teal-400/25 border border-teal-400/30 text-teal-200 [&>svg]:h-3.5 [&>svg]:w-3.5"
              />
            </div>
          </LiquidGlassSurface>
        )}

        {/* Mobile & Tablet (< lg): Compact Horizontal Sector Strip */}
        <div className="pointer-events-none relative flex w-full max-w-full justify-center">
          <LiquidGlassSurface
            as="nav"
            aria-label={t.hud.mobileNavAria}
            dir={isRtl ? 'rtl' : 'ltr'}
            bezel={10}
            scale={22}
            className={`typo-nav-pill lg-nav-capsule pointer-events-auto w-full max-w-full rounded-full border border-white/[0.08] bg-[#050d12]/55 p-0.5 backdrop-blur-md shadow-lg lg:hidden ${
              liquidWave ? 'lg-nav-capsule--rippling' : ''
            }`}
            style={{ border: '1px solid rgba(255, 255, 255, 0.12)' }}
          >
            <div
              ref={mobileNavRef}
              className="lg-has-slider flex h-7 w-full flex-row items-center gap-0.5 overflow-x-auto no-scrollbar scrollbar-none scroll-smooth [mask-image:linear-gradient(to_right,black_88%,transparent)] pr-5 [touch-action:pan-x]"
            >
              <LiquidSliderIndicator
                containerRef={mobileNavRef}
                activeKey={`${displaySector}-${isRtl ? 'rtl' : 'ltr'}`}
                variant="dark"
                autoScrollActive
              />
              {renderSectorNavTabs(true)}
            </div>
          </LiquidGlassSurface>
        </div>
      </div>
    </>
  );
};
