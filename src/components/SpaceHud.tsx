import React, { Suspense, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  MessageSquarePlus,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  BookOpen,
  Brain,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  ExternalLink,
  GraduationCap,
  Instagram,
  Languages as LanguagesIcon,
  Layers,
  Linkedin,
  MapPin,
  Menu,
  Minus,
  MousePointerClick,
  Move,
  Move3d,
  Orbit,
  Plus,
  Quote,
  RotateCcw,
  Send,
  ShoppingBag,
  X,
} from 'lucide-react';
import {
  type ImageAsset,
  type ProjectCategory,
  type ProjectItem,
} from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { useShopStore } from '../store/useShopStore';
import { useSpaceStore, type SectorIndex } from '../store/useSpaceStore';
import {
  getActiveSpaceEngine,
  getVisibleSectorIds,
  isSectorEnabled,
} from '../three/engine/engineBridge';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import { PortfolioImage } from './PortfolioImage';
import { LiquidGlassSurface } from './LiquidGlassSurface';
import { LiquidSliderIndicator } from './LiquidSliderIndicator';
import { PWAInstallButton } from './PWAInstallButton';
import {
  hasOpenBlockingModal,
  isInteractiveScrollTarget,
} from '../three/engine/wheelNavigation';
import {
  NAV_LIQUID_DURATION_MS,
  computeLiquidWaveFrame,
  computeRelativeClickPoint,
  splitLabelForLiquidWave,
} from '../utils/navLiquidWave';
import { sanitizeSafeHref } from '../utils/safeUrl';

const LazyGuestbookModal = lazyWithRetry(() =>
  import('./GuestbookModal').then((m) => ({ default: m.GuestbookModal }))
);
const LazySubspaceUplinkForm = lazyWithRetry(() =>
  import('./SubspaceUplinkForm').then((m) => ({ default: m.SubspaceUplinkForm }))
);

interface SpaceHudProps {
  onSelectProject: (project: ProjectItem) => void;
  onOpenLightbox: (images: ImageAsset[], index?: number) => void;
}

export const SpaceHud: React.FC<SpaceHudProps> = ({
  onSelectProject,
  onOpenLightbox,
}) => {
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

  const cartCount = useShopStore((s) => s.cart.reduce((sum, i) => sum + i.quantity, 0));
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
  ).filter((t): t is 'certs' | 'workshops' | 'testimonial' => t !== null);

  const [guestbookOpen, setGuestbookOpen] = useState(false);
  const [hudMenuOpen, setHudMenuOpen] = useState(false);
  const [projectCategory, setProjectCategory] = useState<ProjectCategory>('All');
  const [archiveTab, setArchiveTab] = useState<'certs' | 'workshops' | 'testimonial'>(
    'certs'
  );
  const [liquidWave, setLiquidWave] = useState<{
    sector: SectorIndex;
    epoch: number;
    xPercent: number;
    yPercent: number;
  } | null>(null);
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
      if (hudHeaderWrapRef.current && target && !hudHeaderWrapRef.current.contains(target)) {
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
  }, [liquidWave]);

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
    <div
      dir="ltr"
      className="pointer-events-none fixed inset-0 z-20 flex h-dvh w-full max-w-full flex-col justify-between overflow-hidden"
    >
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
                aria-label={isRtl ? 'سایت دو بعدی (نمای کلاسیک)' : '2D Site (Classic View)'}
                title={isRtl ? 'مشاهده سایت دو بعدی (نمای کلاسیک)' : 'Switch to 2D Site (Classic View)'}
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
              <span className="hidden xl:inline">{isRtl ? 'وبلاگ' : 'Blog'}</span>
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
                <Brain className="h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
                <span className="hidden xl:inline">{isRtl ? 'ماگما AI' : 'Magma AI'}</span>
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
                style={{ flex: 1, border: '1px solid rgba(255, 255, 255, 0.12)' }}
                className="h-8 shrink-0 px-2.5 rounded-lg flex items-center justify-center gap-1.5 text-[11px] font-medium whitespace-nowrap transition-all bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.07] text-slate-300"
              >
                <Move3d className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                <span>
                  {freeOrbit ? t.hud.flyShortOn : t.hud.free3D}
                </span>
              </button>

              {siteSettings.showNavViewSwitch && (
                <button
                  type="button"
                  onClick={() => {
                    setHudMenuOpen(false);
                    setViewMode('2D');
                  }}
                  style={{ flex: 1, border: '1px solid rgba(255, 255, 255, 0.12)' }}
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
                  style={{ flex: 1, border: '1px solid rgba(255, 255, 255, 0.12)' }}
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

      {/* =====================================================================
          MIDDLE STAGE: LEFT VERTICAL STEPPER + RIGHT DETAILS PANEL
      ===================================================================== */}
      <div className="relative flex min-h-0 flex-1 items-start justify-between overflow-hidden px-2.5 py-1.5 sm:px-4 sm:py-2">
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

        {/* Right-Side Collapsible Portfolio Details Panel (Readable Panel Glass) */}
        {panelOpen && (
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
              {/* -------- SECTION 01: ABOUT -------- */}
              {displaySector === 0 && (
                <>
                  {announcement && (
                    <div className="lg-tile border border-[#10b981]/35 bg-[#10b981]/12 px-3 py-2 text-xs font-medium text-emerald-200">
                      {announcement}
                    </div>
                  )}

                  <div className="flex items-start gap-3.5">
                    <div className="w-20 shrink-0 overflow-hidden rounded-2xl border border-white/20 shadow-lg shadow-black/30">
                      <PortfolioImage
                        asset={profile.profileImage}
                        aspectClass="aspect-[4/5]"
                        compact
                        priority
                        showSlotHint={false}
                        onOpenLightbox={() => onOpenLightbox([profile.profileImage], 0)}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="typo-display text-xl font-bold text-white">
                        {profile.name}
                      </h2>
                      <p className="typo-ui mt-1 text-xs font-medium leading-relaxed text-cyan-400">
                        {profile.headline}
                      </p>
                      <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-slate-400">
                        <MapPin className="h-3 w-3 shrink-0 text-[#10b981]" />
                        <span>{profile.location}</span>
                        <span>·</span>
                        <span dir="ltr" className="font-mono text-[10px]">
                          {profile.websiteDisplay}
                        </span>
                      </p>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-300">{profile.bio}</p>

                  {siteSettings.showHeroSignature && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-s-2 border-cyan-400/50 ps-3">
                      <span
                        className={`typo-calligraphy text-cyan-100 ${
                          isRtl ? 'text-base' : 'text-xl'
                        }`}
                      >
                        {profile.name}
                      </span>
                      <span
                        className={`typo-handwritten text-emerald-300/90 ${
                          isRtl ? 'text-xs' : 'text-base'
                        }`}
                      >
                        {(isRtl
                          ? siteSettings.heroTaglineFa
                          : siteSettings.heroTaglineEn
                        ).trim() ||
                          (isRtl
                            ? 'دقت در طراحی، پایداری در اجرا'
                            : 'Precision in design, reliability in hardware')}
                      </span>
                    </div>
                  )}

                  {/* 3 Key Highlights */}
                  {siteSettings.showHeroKpis && (
                    <div className="space-y-2">
                      {heroKpis.map((kpi) => (
                        <div
                          key={kpi.title}
                          className="lg-tile px-3.5 py-2.5"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="typo-telemetry text-sm font-bold tabular-nums text-cyan-300">
                              {kpi.metric}
                            </span>
                            <span className="typo-heading text-xs font-semibold text-white">
                              {kpi.title}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-300/85">{kpi.detail}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Quick Actions */}
                  <div className="typo-hud grid grid-cols-2 gap-2 pt-1">
                    {siteSettings.showProjects && (
                      <button
                        type="button"
                        onClick={() => goToSector(2)}
                        className="lg-btn--prominent px-3 py-2 text-xs font-semibold"
                      >
                        {t.hud.viewProjects}
                      </button>
                    )}
                    {siteSettings.showContact && (
                      <button
                        type="button"
                        onClick={() => goToSector(5)}
                        className="lg-btn lg-btn--accent px-3 py-2 text-xs font-semibold"
                      >
                        {t.hud.contactMe}
                      </button>
                    )}
                    {siteSettings.showShop && (
                      <button
                        type="button"
                        onClick={openStoreView}
                        className="lg-btn inline-flex items-center justify-center gap-1.5 border-emerald-400/35 px-3 py-2 text-xs font-semibold text-emerald-200 hover:border-emerald-300/60"
                      >
                        <ShoppingBag className="h-3.5 w-3.5 text-emerald-400" />
                        {isRtl ? 'فروشگاه' : 'Store'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={openBlogView}
                      className="lg-btn inline-flex items-center justify-center gap-1.5 border-violet-400/35 px-3 py-2 text-xs font-semibold text-violet-200 hover:border-violet-300/60"
                    >
                      <BookOpen className="h-3.5 w-3.5 text-violet-400" />
                      {isRtl ? 'وبلاگ و گپ‌وگفت' : 'Blog & Stories'}
                    </button>
                    {siteSettings.aiEnabled && (
                      <button
                        type="button"
                        onClick={() => setAiChatOpen(true)}
                        data-testid="hud-sector0-open-ai"
                        className="lg-btn inline-flex items-center justify-center gap-2 border-emerald-400/35 px-3 py-2 text-xs font-semibold text-emerald-100 hover:border-emerald-300/60"
                      >
                        <Brain className="h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
                        {isRtl ? 'ماگما AI' : 'Magma AI'}
                      </button>
                    )}
                    <a
                      href={profile.linkedin}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="lg-btn inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium"
                    >
                      <Linkedin className="h-3.5 w-3.5 text-cyan-300" />
                      {t.contact.linkedin}
                    </a>
                    <a
                      href={profile.cvUrl}
                      download={profile.cvFilename}
                      className="lg-btn inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium"
                    >
                      <Download className="h-3.5 w-3.5 text-[#10b981]" />
                      {t.hud.downloadCv}
                    </a>
                    <a
                      href={profile.telegram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="lg-btn inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium hover:text-sky-200"
                    >
                      <Send className="h-3.5 w-3.5 text-sky-400" />
                      {t.contact.telegram}
                    </a>
                    <a
                      href={profile.instagram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="lg-btn inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium hover:text-amber-200"
                    >
                      <Instagram className="h-3.5 w-3.5 text-amber-400" />
                      {t.contact.instagram}
                    </a>
                  </div>

                  {/* Admin-authored Custom Sections inside About */}
                  {siteSettings.showCustomSections &&
                    customSections &&
                    customSections.length > 0 && (
                      <div className="space-y-2.5 border-t border-white/12 pt-3">
                        {customSections.map((sec) => (
                          <div
                            key={sec.id}
                            className="lg-tile p-3.5"
                          >
                            {sec.kicker && (
                              <p className="font-mono text-[10px] text-[#10b981]">
                                {sec.kicker}
                              </p>
                            )}
                            {sec.title && (
                              <h3 className="typo-card mt-0.5 text-xs font-bold text-white">
                                {sec.title}
                              </h3>
                            )}
                            {sec.subtitle && (
                              <p className="mt-0.5 text-[11px] text-cyan-500">
                                {sec.subtitle}
                              </p>
                            )}
                            {sec.body && (
                              <p className="mt-1.5 whitespace-pre-line text-[11px] leading-relaxed text-slate-300">
                                {sec.body}
                              </p>
                            )}
                            {sec.bullets.length > 0 && (
                              <ul className="mt-1.5 space-y-1 text-[11px] text-slate-300">
                                {sec.bullets.map((b, i) => (
                                  <li key={i}>• {b}</li>
                                ))}
                              </ul>
                            )}
                            {sec.tags.length > 0 && (
                              <p
                                dir="ltr"
                                className="mt-2 font-mono text-[10px] text-slate-400"
                              >
                                {sec.tags.join(' · ')}
                              </p>
                            )}
                            {sanitizeSafeHref(sec.linkUrl) && (
                              <a
                                href={sanitizeSafeHref(sec.linkUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-2 inline-flex items-center gap-1 font-mono text-[10px] text-cyan-500 hover:underline"
                              >
                                {sec.linkLabel || (isRtl ? 'مشاهده' : 'Open')}
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                </>
              )}

              {/* -------- SECTION 02: EXPERIENCE -------- */}
              {displaySector === 1 && (
                <div className="space-y-3">
                  {experiences.map((exp) => {
                    const isHighlighted = inspectedExperienceId === exp.id;
                    return (
                      <div
                        key={exp.id}
                        className={`lg-tile p-3.5 ${
                          isHighlighted ? 'lg-tile--active' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-white">{exp.role}</h3>
                            <p className="typo-ui text-[11px] font-medium text-cyan-300">
                              {exp.company}
                            </p>
                          </div>
                          <span className="shrink-0 font-mono text-[10px] text-slate-300/80">
                            {exp.duration}
                          </span>
                        </div>

                        <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-slate-200/90">
                          {exp.summaryPoints.map((pt, i) => (
                            <li key={i}>• {pt}</li>
                          ))}
                        </ul>

                        {exp.taCourses && exp.taCourses.length > 0 && (
                          <div className="mt-2.5 border-t border-white/12 pt-2">
                            <p className="font-mono text-[10px] tracking-wider text-[#f59e0b]">
                              {t.hud.taCoursesHeader(exp.taCourses.length)}
                            </p>
                            <div className="mt-1.5 divide-y divide-white/10">
                              {exp.taCourses.map((c) => (
                                <div
                                  key={`${c.course}-${c.period}`}
                                  className="flex flex-wrap items-baseline justify-between gap-x-2 py-1.5 text-[11px] first:pt-0 last:pb-0"
                                >
                                  <span className="font-medium text-slate-100">
                                    {c.course}
                                  </span>
                                  <span className="font-mono text-[10px] tabular-nums text-slate-400">
                                    {c.instructor} · {c.period}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <p
                            dir="ltr"
                            className="font-mono text-[10px] text-slate-400"
                          >
                            {exp.tags.join(' · ')}
                          </p>
                          {(exp.id === 'crouse-rd' ||
                            exp.tags.some((tag) => /miniccs/i.test(tag)) ||
                            exp.summaryPoints.some((pt) => /miniccs/i.test(pt))) &&
                            (() => {
                              const miniProject = projects.find(
                                (p) => p.id === 'miniccs' || /miniccs/i.test(p.title)
                              );
                              if (!miniProject) return null;
                              return (
                                <button
                                  type="button"
                                  onClick={() => onSelectProject(miniProject)}
                                  className="inline-flex items-center gap-1 rounded-full border border-cyan-400/45 bg-cyan-500/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-300 transition-colors hover:bg-cyan-500/25"
                                >
                                  <span>{isRtl ? 'مدل 3D MiniCCS' : 'MiniCCS 3D'}</span>
                                </button>
                              );
                            })()}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* -------- SECTION 03: PROJECTS -------- */}
              {displaySector === 2 && (
                <div className="space-y-3">
                  <div
                    ref={hudProjectsFilterRef}
                    className="lg-has-slider flex flex-wrap gap-1.5 rounded-2xl bg-white/[0.04] p-1"
                  >
                    <LiquidSliderIndicator
                      containerRef={hudProjectsFilterRef}
                      activeKey={`${projectCategory}-${isRtl ? 'rtl' : 'ltr'}`}
                      axis="both"
                      variant="dark"
                    />
                    {([
                      'All',
                      ...projectCategories.map(
                        (c) => c.name as Exclude<ProjectCategory, 'All'>
                      ),
                    ] as ProjectCategory[]).map((cat) => {
                      const isSelected = projectCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          data-liquid-active={isSelected ? 'true' : undefined}
                          onClick={() => setProjectCategory(cat)}
                          className={`lg-item px-3 py-1 text-[11px] font-medium ${
                            isSelected ? 'lg-item--slid-active font-semibold' : ''
                          }`}
                        >
                          {getProjectCategoryLabel(cat)}
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-2.5">
                    {filteredProjects.map((project) => {
                      const isMiniCcs =
                        project.id === 'miniccs' || /miniccs/i.test(project.title);
                      return (
                        <button
                          key={project.id}
                          type="button"
                          onClick={() => onSelectProject(project)}
                          className="lg-tile lg-tile--interactive group block w-full p-3.5 text-start"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-mono text-[10px] text-cyan-500">
                              {getProjectCategoryLabel(project.category)} ·{' '}
                              {project.organization}
                            </p>
                            <span className="shrink-0 font-mono text-[10px] text-[#f59e0b] opacity-85 group-hover:opacity-100">
                              {isMiniCcs
                                ? isRtl
                                  ? 'مدل 3D تعاملی ↗'
                                  : 'Interactive 3D ↗'
                                : t.hud.openCard}
                            </span>
                          </div>
                          <h3 className="typo-card mt-1 text-xs font-bold text-white">
                            {project.title}
                          </h3>
                          <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                            {project.tagline}
                          </p>
                          <p
                            dir="ltr"
                            className="mt-2 font-mono text-[10px] text-slate-400"
                          >
                            {project.techStack.join(' · ')}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* -------- SECTION 04: SKILLS & EDUCATION (4 PLANETARY SYSTEMS) -------- */}
              {displaySector === 3 && (
                <div className="space-y-3.5">
                  {skillGroups.map((sg, groupIdx) => {
                    const isGroupActive = inspectedSkillGroupId === sg.id;
                    const accentStyles = [
                      {
                        border: 'border-cyan-500',
                        dot: 'bg-cyan-500',
                        text: 'text-cyan-500',
                        tagActive: 'border-cyan-500 bg-cyan-500/20 text-white',
                      },
                      {
                        border: 'border-[#10b981]',
                        dot: 'bg-[#10b981]',
                        text: 'text-[#10b981]',
                        tagActive: 'border-[#10b981] bg-[#10b981]/20 text-white',
                      },
                      {
                        border: 'border-[#f59e0b]',
                        dot: 'bg-[#f59e0b]',
                        text: 'text-[#f59e0b]',
                        tagActive: 'border-[#f59e0b] bg-[#f59e0b]/20 text-white',
                      },
                    ][groupIdx] ?? {
                      border: 'border-cyan-500',
                      dot: 'bg-cyan-500',
                      text: 'text-cyan-500',
                      tagActive: 'border-cyan-500 bg-cyan-500/20 text-white',
                    };

                    return (
                      <div
                        key={sg.id}
                        className={`lg-tile p-3.5 ${
                          isGroupActive ? 'lg-tile--active' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${accentStyles.dot}`} />
                            <h3 className="text-xs font-bold text-white">{sg.title}</h3>
                          </div>
                          <span className={`font-mono text-[10px] ${accentStyles.text}`}>
                            {t.hud.moonsLabel(sg.skills.length)}
                          </span>
                        </div>
                        <p className="mt-0.5 font-mono text-[10px] text-slate-300/80">
                          {sg.subtitle}
                        </p>
                        <div dir="ltr" className="mt-2.5 flex flex-wrap gap-1.5">
                          {sg.skills.map((skill, sIdx) => {
                            const isMoonActive =
                              isGroupActive && inspectedSkillIndex === sIdx;
                            return (
                              <span
                                key={skill}
                                className={`lg-chip px-2.5 py-0.5 font-mono text-[10px] ${
                                  isMoonActive ? 'lg-chip--active' : ''
                                }`}
                              >
                                {skill}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  <div
                    className={`lg-tile p-3.5 ${
                      inspectedAcademicPlanet ? 'lg-tile--active' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-wider text-[#f59e0b]">
                        <GraduationCap className="h-3.5 w-3.5" />
                        {t.hud.educationHeader(education.length)}
                      </p>
                      <span className="h-2.5 w-2.5 rounded-full bg-[#a78bfa]" />
                    </div>
                    <div className="mt-2 space-y-2.5">
                      {education.map((edu, eIdx) => {
                        const isEduActive = inspectedEducationIndex === eIdx;
                        return (
                          <div
                            key={edu.institution}
                            className={`border-s-2 ps-2.5 transition-colors ${
                              isEduActive
                                ? 'rounded-e-lg border-[#f59e0b] bg-[#f59e0b]/12 py-1 pe-2'
                                : 'border-cyan-400/45'
                            }`}
                          >
                            <p className="typo-card text-xs font-semibold text-white">
                              {edu.institution}
                            </p>
                            {edu.subInstitution && (
                              <p className="text-[11px] text-slate-200/90">
                                {edu.subInstitution}
                              </p>
                            )}
                            <p className="font-mono text-[10px] text-cyan-300">
                              {edu.degree} · {edu.timeline}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-300/80">
                              {edu.detail}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div
                    className={`lg-tile p-3.5 ${
                      inspectedAcademicPlanet ? 'lg-tile--active' : ''
                    }`}
                  >
                    <p className="font-mono text-[10px] tracking-wider text-[#10b981]">
                      {t.hud.languagesHeader(languages.length)}
                    </p>
                    <div className="mt-2 space-y-1.5">
                      {languages.map((lang, lIdx) => {
                        const isLangActive = inspectedLanguageIndex === lIdx;
                        return (
                          <div
                            key={lang.name}
                            className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs transition-colors ${
                              isLangActive
                                ? 'bg-cyan-500/18 ring-1 ring-cyan-400/50'
                                : ''
                            }`}
                          >
                            <div>
                              <span className="typo-ui font-medium text-white">{lang.name}</span>
                              <span className="ms-2 font-mono text-[10px] text-slate-300/80">
                                {lang.proficiency}
                              </span>
                            </div>
                            <div className="flex gap-1">
                              {[1, 2, 3, 4, 5].map((lvl) => (
                                <span
                                  key={lvl}
                                  className={`h-1.5 w-3 rounded-full ${
                                    lvl <= lang.level ? 'bg-cyan-400' : 'bg-white/15'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* -------- SECTION 05: CREDENTIALS, WORKSHOPS & REVIEW -------- */}
              {displaySector === 4 && (
                <div className="space-y-3">
                  {availableArchiveTabs.length > 1 && (
                    <div
                      ref={archiveTabsRef}
                      className={`lg-has-slider grid gap-1.5 rounded-2xl bg-white/[0.04] p-1 ${
                        availableArchiveTabs.length === 3
                          ? 'grid-cols-3'
                          : 'grid-cols-2'
                      }`}
                    >
                      <LiquidSliderIndicator
                        containerRef={archiveTabsRef}
                        activeKey={`${archiveTab}-${isRtl ? 'rtl' : 'ltr'}`}
                        axis="both"
                        variant="dark"
                      />
                      {siteSettings.showCertifications && (
                        <button
                          type="button"
                          data-liquid-active={archiveTab === 'certs' ? 'true' : undefined}
                          onClick={() => setArchiveTab('certs')}
                          className={`lg-item inline-flex items-center justify-center gap-1 py-1.5 text-[11px] font-medium ${
                            archiveTab === 'certs'
                              ? 'lg-item--slid-active font-semibold'
                              : ''
                          }`}
                        >
                          <Award className="h-3.5 w-3.5 text-cyan-300" />
                          {t.hud.certsTab(certifications.length)}
                        </button>
                      )}
                      {siteSettings.showWorkshops && (
                        <button
                          type="button"
                          data-liquid-active={
                            archiveTab === 'workshops' ? 'true' : undefined
                          }
                          onClick={() => setArchiveTab('workshops')}
                          className={`lg-item inline-flex items-center justify-center gap-1 py-1.5 text-[11px] font-medium ${
                            archiveTab === 'workshops'
                              ? 'lg-item--slid-active font-semibold text-emerald-200'
                              : ''
                          }`}
                        >
                          <BookOpen className="h-3.5 w-3.5 text-[#10b981]" />
                          {t.hud.workshopsTab}
                        </button>
                      )}
                      {siteSettings.showTestimonials && (
                        <button
                          type="button"
                          data-liquid-active={
                            archiveTab === 'testimonial' ? 'true' : undefined
                          }
                          onClick={() => setArchiveTab('testimonial')}
                          className={`lg-item inline-flex items-center justify-center gap-1 py-1.5 text-[11px] font-medium ${
                            archiveTab === 'testimonial'
                              ? 'lg-item--slid-active font-semibold text-amber-200'
                              : ''
                          }`}
                        >
                          <Quote className="h-3.5 w-3.5 text-[#f59e0b]" />
                          {t.hud.reviewTab}
                        </button>
                      )}
                      {siteSettings.showGuestbook && (
                        <button
                          type="button"
                          onClick={() => setGuestbookOpen(true)}
                          className="lg-item inline-flex items-center justify-center gap-1 py-1.5 text-[11px] font-medium"
                        >
                          <MessageSquarePlus className="h-3.5 w-3.5 text-cyan-300" />
                          {isRtl ? 'دفتر مهمان' : 'Guestbook'}
                        </button>
                      )}
                    </div>
                  )}

                  {siteSettings.showCertifications && archiveTab === 'certs' && (
                    <div className="space-y-2.5">
                      {certifications.map((cert) => (
                        <div
                          key={cert.id}
                          className="lg-tile p-3.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="typo-card text-xs font-semibold text-white">
                                {cert.title}
                              </h3>
                              <p className="mt-0.5 font-mono text-[10px] text-cyan-300">
                                {cert.issuer} · {cert.issued}
                              </p>
                              {cert.instructor && (
                                <p className="mt-0.5 flex flex-wrap items-baseline gap-1 font-mono text-[10px] text-slate-300/80">
                                  <span>{t.hud.instructorLabel}</span>
                                  <span
                                    className={`typo-handwritten text-slate-100 ${
                                      isRtl ? 'text-xs' : 'text-sm'
                                    }`}
                                  >
                                    {cert.instructor}
                                  </span>
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenLightbox([cert.image], 0)}
                              className="lg-btn shrink-0 px-2.5 py-1 text-[11px]"
                            >
                              {t.hud.viewBtn}
                            </button>
                          </div>
                          {sanitizeSafeHref(cert.verifyUrl) && (
                            <a
                              href={sanitizeSafeHref(cert.verifyUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-2 inline-flex items-center gap-1 font-mono text-[10px] text-[#10b981] hover:underline"
                            >
                              {t.hud.verifyCredential}{' '}
                              <span dir="ltr">{cert.credentialId}</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {siteSettings.showWorkshops && archiveTab === 'workshops' && (
                    <div className="space-y-3">
                      {workshops.map((ws) => (
                        <div
                          key={ws.id}
                          className="lg-tile p-3.5"
                        >
                          <div className="overflow-hidden rounded-xl border border-white/15">
                            <PortfolioImage
                              asset={ws.image}
                              aspectClass="aspect-[16/9]"
                              compact
                              onOpenLightbox={() => onOpenLightbox([ws.image], 0)}
                            />
                          </div>
                          <h3 className="typo-card mt-2.5 text-sm font-bold text-white">
                            {ws.title}
                          </h3>
                          <p className="mt-0.5 font-mono text-[10px] text-[#10b981]">
                            {ws.role} · {ws.host}
                          </p>
                          <p className="mt-0.5 font-mono text-[10px] text-slate-300/80">
                            {ws.format}
                          </p>
                          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-200/90">
                            {ws.description}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {siteSettings.showTestimonials && archiveTab === 'testimonial' && (
                    <div className="space-y-3">
                      {(testimonials && testimonials.length > 0
                        ? testimonials
                        : [{ id: 'primary', ...testimonial }]
                      ).map((rev) => (
                        <div
                          key={rev.id}
                          className="lg-tile p-3.5 ring-1 ring-[#f59e0b]/35"
                        >
                          <div className="flex items-center gap-3 border-b border-white/12 pb-3">
                            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-white/20">
                              <PortfolioImage
                                asset={rev.logo}
                                aspectClass="aspect-square"
                                compact
                                showSlotHint={false}
                                onOpenLightbox={() => onOpenLightbox([rev.logo], 0)}
                              />
                            </div>
                            <div className="min-w-0">
                              <p
                                className={`typo-calligraphy text-white ${
                                  isRtl ? 'text-lg' : 'text-xl'
                                }`}
                              >
                                {rev.author}
                              </p>
                              <p className="text-[11px] font-medium text-[#f59e0b]">
                                {rev.role}
                              </p>
                              <p className="text-[10px] tabular-nums text-slate-300/80">
                                {rev.relationship}
                                {rev.relationship && rev.date ? ' · ' : ''}
                                {rev.date}
                              </p>
                            </div>
                          </div>

                          <div className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-200">
                            {rev.paragraphs.map((para, idx) => (
                              <p key={idx}>{para}</p>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* -------- SECTION 06: CONTACT -------- */}
              {displaySector === 5 && (
                <Suspense fallback={null}>
                  <LazySubspaceUplinkForm />
                </Suspense>
              )}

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
        )}
      </div>

      {/* =====================================================================
          CLEAN BOTTOM GROUPED CAPSULES: PROGRESS + ZOOM/RESET + PREV/NEXT
          (Separate Liquid Glass capsules per HIG ToolbarSpacer rule; zero layout shift)
      ===================================================================== */}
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

      {guestbookOpen && (
        <Suspense fallback={null}>
          <LazyGuestbookModal isFa={isRtl} onClose={() => setGuestbookOpen(false)} />
        </Suspense>
      )}
    </div>
  );
};
