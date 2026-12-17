import React, { useEffect, useRef, useState } from 'react';
import {
  type ImageAsset,
  type ProjectCategory,
  type ProjectItem,
} from '../../data/portfolio';
import { usePortfolioI18n } from '../../i18n/translations';
import { useShopStore } from '../../store/useShopStore';
import { useSpaceStore, type SectorIndex } from '../../store/useSpaceStore';
import {
  getActiveSpaceEngine,
  getVisibleSectorIds,
  isSectorEnabled,
} from '../../three/engine/engineBridge';
import {
  hasOpenBlockingModal,
  isInteractiveScrollTarget,
} from '../../three/engine/wheelNavigation';
import {
  NAV_LIQUID_DURATION_MS,
  computeLiquidWaveFrame,
  computeRelativeClickPoint,
} from '../../utils/navLiquidWave';

export interface SpaceHudProps {
  onSelectProject: (project: ProjectItem) => void;
  onOpenLightbox: (images: ImageAsset[], index?: number) => void;
}

export interface LiquidWaveState {
  sector: SectorIndex;
  epoch: number;
  xPercent: number;
  yPercent: number;
}

export const useSpaceHudController = ({
  onSelectProject,
  onOpenLightbox,
}: SpaceHudProps) => {
  const activeSector = useSpaceStore((s) => s.activeSector);
  const inspectionTarget = useSpaceStore((s) => s.inspectionTarget);
  const setInspectionTarget = useSpaceStore((s) => s.setInspectionTarget);
  const freeOrbit = useSpaceStore((s) => s.freeOrbit);
  const toggleFreeOrbit = useSpaceStore((s) => s.toggleFreeOrbit);
  const cameraOffsetActive = useSpaceStore((s) => s.cameraOffsetActive);
  const panelOpen = useSpaceStore((s) => s.panelOpen);
  const setPanelOpen = useSpaceStore((s) => s.setPanelOpen);
  const hasInteracted = useSpaceStore((s) => s.hasInteracted);
  const markInteracted = useSpaceStore((s) => s.markInteracted);
  const setViewMode = useSpaceStore((s) => s.setViewMode);
  const openStoreView = useSpaceStore((s) => s.openStoreView);
  const openBlogView = useSpaceStore((s) => s.openBlogView);
  const setAiChatOpen = useSpaceStore((s) => s.setAiChatOpen);

  const cartCount = useShopStore((s) =>
    s.cart.reduce((sum, i) => sum + i.quantity, 0)
  );
  const {
    isRtl,
    toggleLanguage,
    t,
    data,
    siteSettings,
    announcement,
    projectCategories,
    getProjectCategoryLabel,
    translateArtifact,
  } = usePortfolioI18n();

  const {
    profile,
    heroKpis,
    projects,
    experiences,
    workshops,
    education,
    skillGroups,
    certifications,
    testimonial,
    testimonials,
    languages,
    customSections,
  } = data;

  const sectionMeta = t.hud.sections;
  const visibleSectorIds = getVisibleSectorIds(siteSettings);

  const availableArchiveTabs = (
    [
      siteSettings.showCertifications ? 'certs' : null,
      siteSettings.showWorkshops ? 'workshops' : null,
      siteSettings.showTestimonials ? 'testimonial' : null,
    ] as const
  ).filter((tab): tab is 'certs' | 'workshops' | 'testimonial' => tab !== null);

  const [guestbookOpen, setGuestbookOpen] = useState(false);
  const [hudMenuOpen, setHudMenuOpen] = useState(false);
  const [projectCategory, setProjectCategory] =
    useState<ProjectCategory>('All');
  const [archiveTab, setArchiveTab] = useState<
    'certs' | 'workshops' | 'testimonial'
  >('certs');
  const [liquidWave, setLiquidWave] = useState<LiquidWaveState | null>(null);

  const hudHeaderWrapRef = useRef<HTMLDivElement | null>(null);
  const panelScrollRef = useRef<HTMLDivElement | null>(null);
  const desktopNavRef = useRef<HTMLElement | null>(null);
  const mobileNavRef = useRef<HTMLDivElement | null>(null);
  const stepperNavRef = useRef<HTMLElement | null>(null);
  const hudProjectsFilterRef = useRef<HTMLDivElement | null>(null);
  const archiveTabsRef = useRef<HTMLDivElement | null>(null);
  const waveTurbulenceRef = useRef<SVGFETurbulenceElement | null>(null);
  const waveOffsetRef = useRef<SVGFEOffsetElement | null>(null);
  const waveDisplacementRef = useRef<SVGFEDisplacementMapElement | null>(null);

  // Keep Sector 04 sub-tab pointed at an enabled archive category
  useEffect(() => {
    if (
      availableArchiveTabs.length > 0 &&
      !availableArchiveTabs.includes(archiveTab)
    ) {
      setArchiveTab(availableArchiveTabs[0]);
    }
  }, [archiveTab, availableArchiveTabs]);

  const lastHandledInspectionRef = useRef<typeof inspectionTarget>(null);

  // Sync 3D artifact clicks to Storefront, ProjectDetailModal, or Section Info Panel
  useEffect(() => {
    if (!inspectionTarget) {
      lastHandledInspectionRef.current = null;
      return;
    }
    if (lastHandledInspectionRef.current === inspectionTarget) return;
    lastHandledInspectionRef.current = inspectionTarget;

    if (inspectionTarget.kind === 'store') {
      setInspectionTarget(null);
      if (siteSettings.showShop) {
        openStoreView();
      }
      return;
    }

    if (inspectionTarget.kind === 'ai') {
      setInspectionTarget(null);
      if (siteSettings.aiEnabled) {
        setAiChatOpen(true);
      }
      return;
    }

    if (inspectionTarget.kind === 'blog') {
      setInspectionTarget(null);
      openBlogView();
      return;
    }

    if (inspectionTarget.kind === 'project') {
      const slug = inspectionTarget.id.replace('project:', '');
      const matched = projects.find((p) => p.id === slug);
      if (matched) {
        onSelectProject(matched);
      }
      return;
    }

    setPanelOpen(true);
    if (inspectionTarget.kind === 'certification') setArchiveTab('certs');
    if (inspectionTarget.kind === 'workshop') setArchiveTab('workshops');
    if (inspectionTarget.kind === 'testimonial') setArchiveTab('testimonial');
  }, [
    inspectionTarget,
    onSelectProject,
    openBlogView,
    openStoreView,
    projects,
    setAiChatOpen,
    setInspectionTarget,
    setPanelOpen,
    siteSettings.aiEnabled,
    siteSettings.showShop,
  ]);

  // Intuitive Keyboard Navigation: ArrowUp/Down/PageUp/PageDown, Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (hasOpenBlockingModal()) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        if (useSpaceStore.getState().cameraOffsetActive) {
          getActiveSpaceEngine()?.resetView();
        }
      } else if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        if (isInteractiveScrollTarget(target)) return;
        e.preventDefault();
        getActiveSpaceEngine()?.stepSector(1);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        if (isInteractiveScrollTarget(target)) return;
        e.preventDefault();
        getActiveSpaceEngine()?.stepSector(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!hudMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHudMenuOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        hudHeaderWrapRef.current &&
        target &&
        !hudHeaderWrapRef.current.contains(target)
      ) {
        setHudMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [hudMenuOpen]);

  useEffect(() => {
    if (!liquidWave) return;

    const displacementEl = waveDisplacementRef.current;
    const turbulenceEl = waveTurbulenceRef.current;
    const offsetEl = waveOffsetRef.current;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const startTime = performance.now();

    const intensity = Math.max(
      0.35,
      Math.min(2.2, siteSettings.liquidWaveIntensity ?? 1.0)
    );

    if (!reducedMotion && displacementEl && turbulenceEl) {
      const tick = (now: number) => {
        const progress = Math.min(1, (now - startTime) / NAV_LIQUID_DURATION_MS);
        const frame = computeLiquidWaveFrame(progress);
        turbulenceEl.setAttribute(
          'baseFrequency',
          `${frame.baseFreqX} ${frame.baseFreqY}`
        );
        displacementEl.setAttribute(
          'scale',
          `${(frame.displacementScale * intensity).toFixed(2)}`
        );
        if (offsetEl) {
          offsetEl.setAttribute('dx', `${frame.offsetX}`);
          offsetEl.setAttribute('dy', `${frame.offsetY}`);
        }
        if (progress < 1) {
          rafId = window.requestAnimationFrame(tick);
        }
      };
      rafId = window.requestAnimationFrame(tick);
    }

    const clearTimer = window.setTimeout(() => {
      if (waveDisplacementRef.current) {
        waveDisplacementRef.current.setAttribute('scale', '0');
      }
      if (waveOffsetRef.current) {
        waveOffsetRef.current.setAttribute('dx', '0');
        waveOffsetRef.current.setAttribute('dy', '0');
      }
      setLiquidWave((current) =>
        current?.epoch === liquidWave.epoch ? null : current
      );
    }, NAV_LIQUID_DURATION_MS + 40);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.clearTimeout(clearTimer);
      if (waveDisplacementRef.current) {
        waveDisplacementRef.current.setAttribute('scale', '0');
      }
      if (waveOffsetRef.current) {
        waveOffsetRef.current.setAttribute('dx', '0');
        waveOffsetRef.current.setAttribute('dy', '0');
      }
    };
  }, [liquidWave, siteSettings.liquidWaveIntensity]);

  const goToSector = (sector: SectorIndex) => {
    markInteracted();
    setInspectionTarget(null);
    getActiveSpaceEngine()?.warpToSector(sector);
  };

  const handleNavSectorClick = (
    sector: SectorIndex,
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    if (siteSettings.enableLiquidButtonWave) {
      const { xPercent, yPercent } = computeRelativeClickPoint(
        e.clientX,
        e.clientY,
        e.currentTarget.getBoundingClientRect()
      );
      setLiquidWave((prev) => ({
        sector,
        epoch: (prev?.epoch ?? 0) + 1,
        xPercent,
        yPercent,
      }));
    }
    goToSector(sector);
  };

  const stepSector = (dir: -1 | 1) => {
    markInteracted();
    getActiveSpaceEngine()?.stepSector(dir);
  };

  const resetCamera = () => {
    getActiveSpaceEngine()?.resetView();
  };

  const closeDetailsPanel = () => {
    setPanelOpen(false);
    if (useSpaceStore.getState().inspectionTarget) {
      getActiveSpaceEngine()?.resetView();
      setInspectionTarget(null);
    }
  };

  const showOrbitOverview = () => {
    markInteracted();
    setPanelOpen(false);
    getActiveSpaceEngine()?.showOverview();
  };

  const startMove = (fwd: number, right: number, up: number) => {
    getActiveSpaceEngine()?.setVirtualMove(fwd, right, up);
  };

  const stopMove = () => {
    getActiveSpaceEngine()?.setVirtualMove(0, 0, 0);
  };

  const nudgeZoom = (delta: number) => {
    getActiveSpaceEngine()?.nudgeZoom(delta);
  };

  const rawDisplaySector: SectorIndex = inspectionTarget
    ? inspectionTarget.sector
    : activeSector;
  const displaySector: SectorIndex = isSectorEnabled(
    rawDisplaySector,
    siteSettings
  )
    ? rawDisplaySector
    : 0;

  useEffect(() => {
    if (panelScrollRef.current) {
      panelScrollRef.current.scrollTop = 0;
    }
  }, [displaySector]);

  const activeMeta = sectionMeta[displaySector];
  const currentVisibleIdx = visibleSectorIds.indexOf(displaySector);
  const resolvedVisibleIdx = currentVisibleIdx >= 0 ? currentVisibleIdx : 0;
  const prevSector =
    resolvedVisibleIdx > 0 ? visibleSectorIds[resolvedVisibleIdx - 1] : null;
  const nextSector =
    resolvedVisibleIdx < visibleSectorIds.length - 1
      ? visibleSectorIds[resolvedVisibleIdx + 1]
      : null;

  const formatTwoDigits = (n: number): string => {
    const padded = String(n).padStart(2, '0');
    if (!isRtl) return padded;
    return padded.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
  };

  const currentPosLabel = formatTwoDigits(resolvedVisibleIdx + 1);
  const totalVisibleLabel = formatTwoDigits(visibleSectorIds.length);

  const filteredProjects =
    projectCategory === 'All'
      ? projects
      : projects.filter((p) => p.category === projectCategory);

  const inspectedExperienceId =
    inspectionTarget?.kind === 'experience'
      ? inspectionTarget.id.replace('exp:', '')
      : null;

  // Parse clicked Skill Planet or individual Skill/Education/Language Moon
  const inspectedSkillId =
    inspectionTarget?.kind === 'skill' ? inspectionTarget.id : null;
  let inspectedSkillGroupId: string | null = null;
  let inspectedSkillIndex: number | null = null;
  let inspectedEducationIndex: number | null = null;
  let inspectedLanguageIndex: number | null = null;
  let inspectedAcademicPlanet = false;

  if (inspectedSkillId) {
    if (inspectedSkillId === 'education-languages') {
      inspectedAcademicPlanet = true;
    } else if (inspectedSkillId.startsWith('skill:')) {
      inspectedSkillGroupId = inspectedSkillId.slice('skill:'.length);
    } else if (inspectedSkillId.startsWith('skill-moon:')) {
      const parts = inspectedSkillId.split(':');
      if (parts[1] === 'education') {
        inspectedAcademicPlanet = true;
        inspectedEducationIndex = Number(parts[2]);
      } else if (parts[1] === 'language') {
        inspectedAcademicPlanet = true;
        inspectedLanguageIndex = Number(parts[2]);
      } else {
        inspectedSkillGroupId = parts[1] ?? null;
        inspectedSkillIndex = Number(parts[2]);
      }
    }
  }

  const focusedLocalized = inspectionTarget
    ? translateArtifact(inspectionTarget)
    : null;

  return {
    onSelectProject,
    onOpenLightbox,
    inspectionTarget,
    freeOrbit,
    toggleFreeOrbit,
    cameraOffsetActive,
    panelOpen,
    setPanelOpen,
    hasInteracted,
    markInteracted,
    setViewMode,
    openStoreView,
    openBlogView,
    setAiChatOpen,
    cartCount,
    isRtl,
    toggleLanguage,
    t,
    siteSettings,
    announcement,
    projectCategories,
    getProjectCategoryLabel,
    profile,
    heroKpis,
    projects,
    experiences,
    workshops,
    education,
    skillGroups,
    certifications,
    testimonial,
    testimonials,
    languages,
    customSections,
    sectionMeta,
    visibleSectorIds,
    availableArchiveTabs,
    guestbookOpen,
    setGuestbookOpen,
    hudMenuOpen,
    setHudMenuOpen,
    projectCategory,
    setProjectCategory,
    archiveTab,
    setArchiveTab,
    liquidWave,
    hudHeaderWrapRef,
    panelScrollRef,
    desktopNavRef,
    mobileNavRef,
    stepperNavRef,
    hudProjectsFilterRef,
    archiveTabsRef,
    waveTurbulenceRef,
    waveOffsetRef,
    waveDisplacementRef,
    goToSector,
    handleNavSectorClick,
    stepSector,
    resetCamera,
    closeDetailsPanel,
    showOrbitOverview,
    startMove,
    stopMove,
    nudgeZoom,
    displaySector,
    activeMeta,
    resolvedVisibleIdx,
    prevSector,
    nextSector,
    formatTwoDigits,
    currentPosLabel,
    totalVisibleLabel,
    filteredProjects,
    inspectedExperienceId,
    inspectedSkillGroupId,
    inspectedSkillIndex,
    inspectedEducationIndex,
    inspectedLanguageIndex,
    inspectedAcademicPlanet,
    focusedLocalized,
  };
};

export type SpaceHudController = ReturnType<typeof useSpaceHudController>;
