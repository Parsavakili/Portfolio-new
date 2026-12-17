import React from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Minus,
  MousePointerClick,
  Move,
  Move3d,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { LiquidGlassSurface } from '../LiquidGlassSurface';
import { LiquidSliderIndicator } from '../LiquidSliderIndicator';
import type { SpaceHudController } from './useSpaceHudController';

interface SpaceHudOverlayProps {
  controller: SpaceHudController;
}

export const SpaceHudStageControls: React.FC<SpaceHudOverlayProps> = ({
  controller,
}) => {
  const {
    isRtl,
    t,
    siteSettings,
    stepperNavRef,
    displaySector,
    visibleSectorIds,
    sectionMeta,
    formatTwoDigits,
    goToSector,
    freeOrbit,
    startMove,
    stopMove,
    resetCamera,
    hasInteracted,
    panelOpen,
    markInteracted,
  } = controller;

  return (
    <>
      {/* Left-Edge Interactive Section Stepper (Ultra-Slim Liquid Glass Capsule) */}
      {siteSettings.show3dStepper ? (
        <LiquidGlassSurface
          as="nav"
          surfaceRef={stepperNavRef}
          aria-label={t.hud.stepperAria}
          bezel={8}
          scale={18}
          className="lg-has-slider pointer-events-auto my-auto hidden flex-col gap-1.5 rounded-full px-1.5 py-2 md:flex"
        >
          <LiquidSliderIndicator
            containerRef={stepperNavRef}
            activeKey={displaySector}
            axis="y"
            variant="dark"
          />
          {visibleSectorIds.map((sectorId, idx) => {
            const meta = sectionMeta[sectorId];
            const seqNumber = formatTwoDigits(idx + 1);
            const isActive = displaySector === sectorId;
            return (
              <button
                key={sectorId}
                type="button"
                data-liquid-active={isActive ? 'true' : undefined}
                onClick={() => goToSector(sectorId)}
                title={`${seqNumber} · ${meta.label}`}
                className="group relative flex h-5 w-5 items-center justify-center rounded-full focus:outline-none"
              >
                <span
                  className={`block rounded-full transition-all duration-200 ${
                    isActive
                      ? 'h-2.5 w-2.5 scale-110 border border-cyan-300 bg-cyan-300 shadow-[0_0_10px_rgb(var(--accent-rgb)/0.8)]'
                      : 'h-2 w-2 border border-white/40 bg-white/15 group-hover:border-cyan-300 group-hover:bg-cyan-300/40'
                  }`}
                />
                <span
                  dir={isRtl ? 'rtl' : 'ltr'}
                  className="pointer-events-none absolute left-full ml-2.5 whitespace-nowrap rounded-full border border-white/18 bg-slate-950/90 px-2.5 py-0.5 text-[11px] font-medium text-slate-100 opacity-0 shadow-lg transition-opacity group-hover:opacity-100"
                >
                  {seqNumber} · {meta.label}
                </span>
              </button>
            );
          })}
        </LiquidGlassSurface>
      ) : (
        <div aria-hidden="true" className="hidden md:block" />
      )}

      {/* Compact On-Screen 3D Movement & Zoom Pad (Active in Free 3D Move mode) */}
      {freeOrbit && (
        <LiquidGlassSurface
          as="div"
          aria-label={t.hud.dpadAria}
          bezel={14}
          scale={24}
          className="pointer-events-auto absolute bottom-2 left-2.5 z-30 flex items-end gap-1.5 rounded-2xl p-2 text-slate-100 select-none sm:left-4"
        >
          {/* Planar Forward / Back / Left / Right D-Pad */}
          <div className="grid grid-cols-3 gap-1">
            <div />
            <button
              type="button"
              aria-label={t.hud.moveForward}
              title={t.hud.moveForward}
              onPointerDown={() => startMove(1, 0, 0)}
              onPointerUp={stopMove}
              onPointerLeave={stopMove}
              onPointerCancel={stopMove}
              className="lg-item flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-white/14 sm:h-7 sm:w-7"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <div />
            <button
              type="button"
              aria-label={t.hud.moveLeft}
              title={t.hud.moveLeft}
              onPointerDown={() => startMove(0, -1, 0)}
              onPointerUp={stopMove}
              onPointerLeave={stopMove}
              onPointerCancel={stopMove}
              className="lg-item flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-white/14 sm:h-7 sm:w-7"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label={t.hud.resetPos}
              title={t.hud.resetView}
              onClick={resetCamera}
              className="lg-item lg-item--active flex h-8.5 w-8.5 items-center justify-center rounded-lg text-amber-200 sm:h-7 sm:w-7"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
            <button
              type="button"
              aria-label={t.hud.moveRight}
              title={t.hud.moveRight}
              onPointerDown={() => startMove(0, 1, 0)}
              onPointerUp={stopMove}
              onPointerLeave={stopMove}
              onPointerCancel={stopMove}
              className="lg-item flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-white/14 sm:h-7 sm:w-7"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <div />
            <button
              type="button"
              aria-label={t.hud.moveBackward}
              title={t.hud.moveBackward}
              onPointerDown={() => startMove(-1, 0, 0)}
              onPointerUp={stopMove}
              onPointerLeave={stopMove}
              onPointerCancel={stopMove}
              className="lg-item flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-white/14 sm:h-7 sm:w-7"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
            <div />
          </div>

          {/* Vertical Altitude (Up/Down) */}
          <div className="flex flex-col gap-1 border-l border-white/16 pl-1.5">
            <button
              type="button"
              aria-label={t.hud.moveUp}
              title={t.hud.moveUp}
              onPointerDown={() => startMove(0, 0, 1)}
              onPointerUp={stopMove}
              onPointerLeave={stopMove}
              onPointerCancel={stopMove}
              className="lg-item flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-white/14 text-emerald-200 sm:h-7 sm:w-7"
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label={t.hud.moveDown}
              title={t.hud.moveDown}
              onPointerDown={() => startMove(0, 0, -1)}
              onPointerUp={stopMove}
              onPointerLeave={stopMove}
              onPointerCancel={stopMove}
              className="lg-item flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-white/14 text-emerald-200 sm:h-7 sm:w-7"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            <span className="mt-0.5 text-center font-mono text-[8px] text-slate-200/80">
              WASD · Q/E
            </span>
          </div>
        </LiquidGlassSurface>
      )}

      {/* First-Visit Onboarding Guide (Compact Floating Liquid Glass Pill) */}
      {siteSettings.showOnboardingGuide && !hasInteracted && !freeOrbit && (
        <LiquidGlassSurface
          as="div"
          dir={isRtl ? 'rtl' : 'ltr'}
          bezel={10}
          scale={22}
          className={`pointer-events-auto absolute bottom-2 hidden -translate-x-1/2 items-center gap-2.5 rounded-full px-3 py-1 text-[11px] text-slate-100 transition-all duration-300 xl:flex ${
            panelOpen
              ? 'left-[calc(50%-225px)] max-w-[calc(100vw-31rem)]'
              : 'left-1/2 max-w-[calc(100vw-5rem)]'
          }`}
        >
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <Move className="h-3 w-3 shrink-0 text-[#10b981]" />
            {t.hud.guideDrag}
          </span>
          <span className="text-white/25">|</span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <Move3d className="h-3 w-3 shrink-0 text-cyan-300" />
            {t.hud.guideZoom}
          </span>
          <span className="text-white/25">|</span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <MousePointerClick className="h-3 w-3 shrink-0 text-[#f59e0b]" />
            {t.hud.guideClick}
          </span>
          <button
            type="button"
            onClick={markInteracted}
            aria-label={t.hud.dismissGuide}
            className="lg-item ms-0.5 shrink-0 p-0.5"
          >
            <X className="h-3 w-3" />
          </button>
        </LiquidGlassSurface>
      )}
    </>
  );
};

export const SpaceHudBottomBar: React.FC<SpaceHudOverlayProps> = ({
  controller,
}) => {
  const {
    isRtl,
    t,
    panelOpen,
    setPanelOpen,
    activeMeta,
    currentPosLabel,
    totalVisibleLabel,
    visibleSectorIds,
    sectionMeta,
    displaySector,
    resolvedVisibleIdx,
    goToSector,
    nudgeZoom,
    resetCamera,
    cameraOffsetActive,
    stepSector,
    prevSector,
    nextSector,
  } = controller;

  return (
    <div className="pointer-events-none flex w-full justify-center px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-3 sm:pb-2">
      <footer
        dir={isRtl ? 'rtl' : 'ltr'}
        className="pointer-events-none inline-flex max-w-full items-center gap-1.5 sm:gap-2"
      >
        {/* Capsule 1: Current Section (clickable details toggle) & Segmented Progress Bar */}
        <LiquidGlassSurface
          as="div"
          bezel={11}
          scale={24}
          className="typo-hud pointer-events-auto inline-flex h-10 min-w-0 items-center gap-1.5 rounded-full p-1 sm:h-8.5 sm:gap-2 sm:px-3 sm:py-0"
        >
          <button
            type="button"
            onClick={() => setPanelOpen(!panelOpen)}
            data-testid="hud-toggle-panel"
            aria-expanded={panelOpen}
            aria-label={
              panelOpen
                ? t.hud.hideDetailsAria
                : isRtl
                  ? `نمایش جزئیات بخش ${activeMeta.label}`
                  : `Show ${activeMeta.label} details`
            }
            title={
              panelOpen
                ? t.hud.hideDetailsAria
                : isRtl
                  ? 'باز کردن جزئیات این بخش'
                  : 'Open section details'
            }
            className="lg-item inline-flex h-8 max-w-[144px] min-w-0 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold text-white sm:h-7 sm:max-w-[200px] sm:px-1.5 md:max-w-none"
          >
            <span className="min-w-0 truncate">
              <span className="typo-telemetry me-1 text-[10px] tabular-nums text-cyan-300">
                {currentPosLabel}/{totalVisibleLabel}
              </span>
              {activeMeta.label}
            </span>
            {panelOpen ? (
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-cyan-300/90" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5 shrink-0 text-cyan-300/90" />
            )}
          </button>
          <div className="hidden shrink-0 items-center gap-1 md:flex">
            {visibleSectorIds.map((sectorId, idx) => (
              <button
                key={sectorId}
                type="button"
                onClick={() => goToSector(sectorId)}
                aria-label={`${t.hud.jumpToPrefix} ${sectionMeta[sectorId].label}`}
                className={`h-1 rounded-full transition-all ${
                  displaySector === sectorId
                    ? 'w-5 bg-cyan-300 shadow-[0_0_8px_rgb(var(--accent-rgb)/0.65)]'
                    : idx < resolvedVisibleIdx
                      ? 'w-3 bg-cyan-400/50 hover:bg-cyan-300'
                      : 'w-3 bg-white/22 hover:bg-white/40'
                }`}
              />
            ))}
          </div>
        </LiquidGlassSurface>

        {/* Capsule 2: Bottom-Docked ZoomOut / Reset / ZoomIn Group (Fixed width — zero layout shift) */}
        <LiquidGlassSurface
          as="div"
          dir="ltr"
          bezel={11}
          scale={24}
          className="pointer-events-auto inline-flex h-9.5 shrink-0 items-center gap-0.5 rounded-full p-1 sm:h-8.5"
        >
          <button
            type="button"
            aria-label={t.hud.zoomOut}
            title={t.hud.zoomOut}
            onClick={() => nudgeZoom(0.32)}
            className="lg-item inline-flex h-7.5 w-7.5 shrink-0 items-center justify-center sm:h-6.5 sm:w-6.5"
          >
            <Minus className="h-3.5 w-3.5 shrink-0" />
          </button>
          <button
            type="button"
            aria-label={t.hud.resetViewAria}
            title={t.hud.resetViewTitle}
            onClick={resetCamera}
            disabled={!cameraOffsetActive}
            className={`lg-item inline-flex h-7.5 w-7.5 shrink-0 items-center justify-center sm:h-6.5 sm:w-6.5 ${
              cameraOffsetActive ? 'lg-item--active text-amber-200' : ''
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
          </button>
          <button
            type="button"
            aria-label={t.hud.zoomIn}
            title={t.hud.zoomIn}
            onClick={() => nudgeZoom(-0.24)}
            className="lg-item inline-flex h-7.5 w-7.5 shrink-0 items-center justify-center sm:h-6.5 sm:w-6.5"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
          </button>
        </LiquidGlassSurface>

        {/* Capsule 3: Previous / Next Section Stepper Group */}
        <LiquidGlassSurface
          as="div"
          bezel={11}
          scale={24}
          className="typo-hud pointer-events-auto inline-flex h-9.5 shrink-0 items-center gap-0.5 rounded-full p-1 sm:h-8.5"
        >
          <button
            type="button"
            onClick={() => stepSector(-1)}
            disabled={prevSector === null}
            aria-label={t.hud.previous}
            className="lg-item inline-flex h-7.5 shrink-0 items-center gap-1 whitespace-nowrap px-2.5 text-[11px] font-medium sm:h-6.5"
          >
            {isRtl ? (
              <ChevronRight className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
            ) : (
              <ChevronLeft className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
            )}
            <span className="hidden sm:inline">{t.hud.previous}</span>
          </button>
          <button
            type="button"
            onClick={() => stepSector(1)}
            disabled={nextSector === null}
            aria-label={t.hud.next}
            className="lg-item lg-item--active inline-flex h-7.5 shrink-0 items-center gap-1 whitespace-nowrap px-2.5 text-[11px] font-semibold sm:h-6.5"
          >
            <span className="hidden sm:inline">{t.hud.next}</span>
            {isRtl ? (
              <ChevronLeft className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
            )}
          </button>
        </LiquidGlassSurface>
      </footer>
    </div>
  );
};
