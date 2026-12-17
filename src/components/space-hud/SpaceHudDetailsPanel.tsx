import React from 'react';
import { ArrowDown, X } from 'lucide-react';
import {
  SectorAboutSection,
  SectorExperienceSection,
  SectorProjectsSection,
} from './SectorAboutAndWorkSections';
import {
  SectorArchiveSection,
  SectorContactSection,
  SectorSkillsSection,
} from './SectorSkillsAndArchiveSections';
import type { SpaceHudController } from './useSpaceHudController';

interface SpaceHudDetailsPanelProps {
  controller: SpaceHudController;
}

export const SpaceHudDetailsPanel: React.FC<SpaceHudDetailsPanelProps> = ({
  controller,
}) => {
  const {
    panelOpen,
    isRtl,
    t,
    currentPosLabel,
    totalVisibleLabel,
    activeMeta,
    closeDetailsPanel,
    inspectionTarget,
    focusedLocalized,
    resetCamera,
    panelScrollRef,
    displaySector,
    nextSector,
    goToSector,
    formatTwoDigits,
    resolvedVisibleIdx,
    sectionMeta,
  } = controller;

  if (!panelOpen) return null;

  return (
    <aside
      data-allow-scroll="true"
      data-hud-panel="true"
      dir={isRtl ? 'rtl' : 'ltr'}
      aria-label={t.hud.detailsAria}
      className="lg-panel-readable pointer-events-auto ml-auto flex max-h-full w-full max-w-[440px] flex-col overflow-hidden overscroll-contain rounded-2xl text-slate-100"
    >
      {/* Panel Header */}
      <div className="flex items-start justify-between gap-3 border-b border-white/12 px-4 py-3">
        <div className="min-w-0">
          <p className="typo-hud flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
            <span className="typo-telemetry text-[11px] tabular-nums opacity-85">
              {currentPosLabel}/{totalVisibleLabel}
            </span>
            <span aria-hidden="true" className="opacity-40">
              ·
            </span>
            <span className={isRtl ? '' : 'uppercase tracking-[0.06em]'}>
              {activeMeta.label}
            </span>
          </p>
          <p className="mt-0.5 truncate text-xs text-slate-200/80">
            {activeMeta.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={closeDetailsPanel}
          aria-label={t.hud.hideDetailsAria}
          className="lg-item inline-flex h-9 w-9 shrink-0 items-center justify-center sm:h-7 sm:w-7"
        >
          <X className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
        </button>
      </div>

      {/* Active 3D Focus Notice */}
      {inspectionTarget &&
        inspectionTarget.kind !== 'project' &&
        focusedLocalized && (
          <div className="flex items-center justify-between gap-2 border-b border-[#f59e0b]/30 bg-[#f59e0b]/10 px-4 py-2 text-xs text-[#f59e0b]">
            <span className="truncate font-medium">
              {t.hud.focusedPrefix} {focusedLocalized.label}
            </span>
            <button
              type="button"
              onClick={resetCamera}
              className="shrink-0 font-mono text-[10px] underline hover:text-white"
            >
              {t.hud.reset}
            </button>
          </div>
        )}

      {/* Scrollable Real Portfolio Content */}
      <div
        ref={panelScrollRef}
        data-allow-scroll="true"
        className="flex-1 space-y-4 overflow-y-auto overscroll-contain [touch-action:pan-y_pinch-zoom] px-3.5 pt-3.5 pb-6 sm:px-4 sm:pt-4 sm:pb-5"
      >
        {displaySector === 0 && <SectorAboutSection controller={controller} />}
        {displaySector === 1 && (
          <SectorExperienceSection controller={controller} />
        )}
        {displaySector === 2 && (
          <SectorProjectsSection controller={controller} />
        )}
        {displaySector === 3 && <SectorSkillsSection controller={controller} />}
        {displaySector === 4 && (
          <SectorArchiveSection controller={controller} />
        )}
        {displaySector === 5 && <SectorContactSection />}

        {/* Natural Flow Button at Bottom of Every Section */}
        {nextSector !== null && (
          <div className="border-t border-white/12 pt-3">
            <button
              type="button"
              onClick={() => goToSector(nextSector)}
              className="lg-btn flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-medium"
            >
              <span>
                {t.hud.nextSection} {formatTwoDigits(resolvedVisibleIdx + 2)}{' '}
                {sectionMeta[nextSector].label}
              </span>
              <ArrowDown className="h-3.5 w-3.5 text-cyan-300" />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
