import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  GraduationCap,
  Instagram,
  Languages as LanguagesIcon,
  Layers,
  Linkedin,
  MapPin,
  Minus,
  MousePointerClick,
  Move,
  Move3d,
  Orbit,
  Plus,
  Quote,
  RotateCcw,
  Send,
  Settings,
  ShoppingBag,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  PROJECT_CATEGORIES,
  type ImageAsset,
  type ProjectCategory,
  type ProjectItem,
} from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { useShopStore } from '../store/useShopStore';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';
import { useSpaceStore, type SectorIndex } from '../store/useSpaceStore';
import {
  getActiveSpaceEngine,
  getVisibleSectorIds,
  isSectorEnabled,
} from '../three/engine/engineBridge';
import { PortfolioImage } from './PortfolioImage';
import { SubspaceUplinkForm } from './SubspaceUplinkForm';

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
  const togglePanelOpen = useSpaceStore((s) => s.togglePanelOpen);
  const hasInteracted = useSpaceStore((s) => s.hasInteracted);
  const markInteracted = useSpaceStore((s) => s.markInteracted);
  const audioEnabled = useSpaceStore((s) => s.audioEnabled);
  const toggleAudio = useSpaceStore((s) => s.toggleAudio);
  const setViewMode = useSpaceStore((s) => s.setViewMode);
  const openStoreView = useSpaceStore((s) => s.openStoreView);

  const openAdminModal = useSiteSettingsStore((s) => s.openAdminModal);
  const cartCount = useShopStore((s) => s.cart.reduce((sum, i) => sum + i.quantity, 0));
  const {
    isRtl,
    toggleLanguage,
    t,
    data,
    siteSettings,
    announcement,
    getCategoryLabel,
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

  const [projectCategory, setProjectCategory] = useState<ProjectCategory>('All');
  const [archiveTab, setArchiveTab] = useState<'certs' | 'workshops' | 'testimonial'>(
    'certs'
  );

  // Keep Sector 04 sub-tab pointed at an enabled archive category
  useEffect(() => {
    if (
      availableArchiveTabs.length > 0 &&
      !availableArchiveTabs.includes(archiveTab)
    ) {
      setArchiveTab(availableArchiveTabs[0]);
    }
  }, [archiveTab, availableArchiveTabs]);

  // Sync 3D artifact clicks to Storefront, ProjectDetailModal, or Section Info Panel
  useEffect(() => {
    if (!inspectionTarget) return;

    if (inspectionTarget.kind === 'store') {
      setInspectionTarget(null);
      if (siteSettings.showShop) {
        openStoreView();
      }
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
    openStoreView,
    projects,
    setInspectionTarget,
    setPanelOpen,
    siteSettings.showShop,
  ]);

  // Intuitive Keyboard Navigation: ArrowUp/Down/Left/Right, PageUp/Down, Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'Escape') {
        if (useSpaceStore.getState().cameraOffsetActive) {
          getActiveSpaceEngine()?.resetView();
        }
      } else if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        getActiveSpaceEngine()?.stepSector(1);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        getActiveSpaceEngine()?.stepSector(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const goToSector = (sector: SectorIndex) => {
    markInteracted();
    setInspectionTarget(null);
    getActiveSpaceEngine()?.warpToSector(sector);
  };

  const stepSector = (dir: -1 | 1) => {
    markInteracted();
    getActiveSpaceEngine()?.stepSector(dir);
  };

  const resetCamera = () => {
    getActiveSpaceEngine()?.resetView();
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

  return (
    <div
      dir="ltr"
      className="pointer-events-none fixed inset-0 z-20 flex h-dvh w-full max-w-full flex-col justify-between overflow-hidden"
    >
      {/* =====================================================================
          TOP NAVIGATION BAR (Floating Liquid Glass HUD Capsule)
      ===================================================================== */}
      <div className="pointer-events-none w-full px-2 pt-2 sm:px-3.5 sm:pt-3">
        <header className="glass-hud-bar pointer-events-auto mx-auto w-full max-w-[1600px] rounded-2xl px-2.5 py-2 sm:px-4 sm:py-2.5">
          <div className="flex w-full min-w-0 items-center justify-between gap-1.5 sm:gap-2.5">
            {/* Brand */}
            <button
              type="button"
              onClick={() => goToSector(0)}
              aria-label={t.hud.goToAboutAria}
              dir={isRtl ? 'rtl' : 'ltr'}
              className="flex min-w-0 shrink items-center gap-2 text-start focus:outline-none"
            >
              <span className="glass-hud-chip inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-cyan-400/45 font-mono text-xs font-bold text-cyan-300">
                {profile.shortMark}
              </span>
              <div className="hidden min-w-0 sm:block lg:hidden 2xl:block">
                <p className="max-w-[150px] truncate text-sm font-semibold tracking-tight text-white">
                  {profile.name}
                </p>
                <p className="max-w-[150px] truncate font-mono text-[10px] text-cyan-400">
                  {t.hud.brandSubtitle}
                </p>
              </div>
            </button>

            {/* Clear Desktop Navigation (Liquid Glass Capsule) */}
            <nav
              aria-label={t.hud.navAria}
              dir={isRtl ? 'rtl' : 'ltr'}
              className="glass-hud-chip hidden min-w-0 flex-1 items-center justify-center gap-1 overflow-x-auto rounded-full border border-white/15 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden xl:flex"
            >
              {visibleSectorIds.map((sectorId) => {
                const meta = sectionMeta[sectorId];
                const isActive = displaySector === sectorId;
                return (
                  <button
                    key={sectorId}
                    type="button"
                    onClick={() => goToSector(sectorId)}
                    className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition-all 2xl:px-3 ${
                      isActive
                        ? 'glass-hud-cta border-cyan-300/55 text-white'
                        : 'border-transparent bg-transparent text-slate-100/85 hover:border-white/18 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="me-1 font-mono text-[10px] opacity-70">
                      {meta.number}
                    </span>
                    {meta.label}
                  </button>
                );
              })}
            </nav>

            {/* Clean Action Controls (Liquid Glass Pills — Never clips off-screen) */}
            <div className="flex min-w-0 flex-wrap items-center justify-end gap-1 sm:flex-nowrap sm:gap-1.5">
              {cameraOffsetActive && (
                <button
                  type="button"
                  onClick={resetCamera}
                  aria-label={t.hud.resetViewAria}
                  title={t.hud.resetViewTitle}
                  className="glass-hud-chip inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[#f59e0b]/55 bg-[#f59e0b]/20 text-xs font-medium text-[#fde68a] transition-all hover:bg-[#f59e0b]/30 2xl:w-auto 2xl:px-3"
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden 2xl:inline">{t.hud.resetView}</span>
                </button>
              )}

              <button
                type="button"
                onClick={showOrbitOverview}
                aria-label={t.hud.orbitMapAria}
                title={t.hud.orbitMapTitle}
                className="glass-hud-chip inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-white/18 text-xs font-medium text-slate-100 transition-all hover:border-cyan-400/60 hover:bg-white/12 hover:text-cyan-200 md:w-auto md:px-3 xl:w-8 xl:px-0 2xl:w-auto 2xl:px-3"
              >
                <Orbit className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                <span className="hidden md:inline xl:hidden 2xl:inline">
                  {t.hud.orbitMap}
                </span>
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
                className={`glass-hud-chip inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border text-xs font-medium transition-all sm:w-auto sm:px-3 xl:w-8 xl:px-0 2xl:w-auto 2xl:px-3 ${
                  freeOrbit
                    ? 'border-[#10b981]/65 bg-[#10b981]/24 text-emerald-200'
                    : 'border-white/18 text-slate-100 hover:border-cyan-400/60 hover:bg-white/12 hover:text-cyan-200'
                }`}
              >
                <Move3d className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline xl:hidden 2xl:inline">
                  {freeOrbit ? t.hud.flyOn : t.hud.free3D}
                </span>
              </button>

              <button
                type="button"
                onClick={togglePanelOpen}
                aria-label={panelOpen ? t.hud.hidePanelAria : t.hud.showInfoAria}
                title={panelOpen ? t.hud.hidePanelTitle : t.hud.showInfoTitle}
                className="glass-hud-chip inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-white/18 text-xs font-medium text-slate-100 transition-all hover:border-cyan-400/60 hover:bg-white/12 hover:text-cyan-200 md:w-auto md:px-3 xl:w-8 xl:px-0 2xl:w-auto 2xl:px-3"
              >
                {panelOpen ? (
                  <EyeOff className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Eye className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="hidden md:inline xl:hidden 2xl:inline">
                  {panelOpen ? t.hud.hidePanel : t.hud.showInfo}
                </span>
              </button>

              {siteSettings.showShop && (
                <button
                  type="button"
                  onClick={openStoreView}
                  data-testid="hud-open-store"
                  aria-label={t.shop.title}
                  title={t.shop.title}
                  className="glass-hud-chip relative inline-flex h-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-emerald-400/45 bg-emerald-500/18 px-2.5 text-[11px] font-semibold text-emerald-200 transition-all hover:border-emerald-300/75 hover:bg-emerald-500/28 sm:gap-1.5 sm:px-3 sm:text-xs"
                >
                  <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden md:inline xl:hidden 2xl:inline">
                    {t.navbar.shopShort}
                  </span>
                  {cartCount > 0 && (
                    <span className="rounded-full bg-emerald-400 px-1.5 font-mono text-[10px] font-bold text-[#02040a] tabular-nums">
                      {cartCount}
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setViewMode('2D')}
                aria-label={t.hud.simpleViewAria}
                title={t.hud.simpleViewTitle}
                className="glass-hud-chip inline-flex h-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-white/18 px-2.5 text-[11px] font-medium text-slate-100 transition-all hover:border-[#10b981]/60 hover:bg-white/12 hover:text-emerald-200 sm:gap-1.5 sm:px-3 sm:text-xs"
              >
                <Layers className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline 2xl:hidden">
                  {t.hud.simpleViewShort}
                </span>
                <span className="hidden 2xl:inline">
                  {t.hud.simpleView}
                </span>
              </button>

              {/* Language Switcher (EN <-> فارسی) */}
              <button
                type="button"
                onClick={toggleLanguage}
                aria-label={t.switchLangAria}
                title={t.switchLangTitle}
                className="glass-hud-chip inline-flex h-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-amber-400/50 bg-amber-500/18 px-2.5 text-[11px] font-semibold text-amber-100 transition-all hover:border-amber-300/75 hover:bg-amber-500/28 sm:gap-1.5 sm:px-3 sm:text-xs"
              >
                <LanguagesIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{t.switchLangShort}</span>
              </button>

              <button
                type="button"
                onClick={toggleAudio}
                aria-pressed={audioEnabled}
                aria-label={audioEnabled ? t.hud.audioMuteAria : t.hud.audioEnableAria}
                title={audioEnabled ? t.hud.audioMuteAria : t.hud.audioEnableAria}
                className={`glass-hud-chip inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-all ${
                  audioEnabled
                    ? 'border-cyan-400/60 bg-cyan-500/24 text-cyan-200'
                    : 'border-white/18 text-slate-200 hover:border-cyan-400/55 hover:bg-white/12 hover:text-white'
                }`}
              >
                {audioEnabled ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={openAdminModal}
                aria-label={t.adminAria}
                title={t.adminTitle}
                className="glass-hud-chip inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/18 text-slate-100 transition-all hover:border-cyan-400/60 hover:bg-white/12 hover:text-cyan-200"
              >
                <Settings className="h-3.5 w-3.5" />
              </button>

              <a
                href={profile.cvUrl}
                download={profile.cvFilename}
                aria-label={t.hud.downloadCv}
                title={t.hud.downloadCv}
                className="glass-hud-cta hidden h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-cyan-300/60 px-3 text-xs font-semibold text-white md:inline-flex"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden lg:inline xl:hidden 2xl:inline">
                  {t.hud.cvShort}
                </span>
              </a>
            </div>
          </div>

          {/* Mobile / Tablet / Compact Laptop Section Tabs (below xl) */}
          <nav
            aria-label={t.hud.mobileNavAria}
            dir={isRtl ? 'rtl' : 'ltr'}
            className="mt-2 grid grid-cols-3 gap-1 sm:grid-cols-6 xl:hidden"
          >
            {visibleSectorIds.map((sectorId) => {
              const meta = sectionMeta[sectorId];
              const isActive = displaySector === sectorId;
              return (
                <button
                  key={sectorId}
                  type="button"
                  onClick={() => goToSector(sectorId)}
                  className={`flex min-h-[30px] min-w-0 items-center justify-center gap-1 rounded-full border px-1.5 py-1 text-[11px] font-medium transition-all sm:px-2 sm:text-xs ${
                    isActive
                      ? 'glass-hud-cta border-cyan-300/60 text-white'
                      : 'glass-hud-chip border-white/14 text-slate-100 hover:border-white/25 hover:bg-white/12 hover:text-white'
                  }`}
                >
                  <span className="shrink-0 font-mono text-[9px] opacity-70 sm:text-[10px]">
                    {meta.number}
                  </span>
                  <span className="truncate">{meta.label}</span>
                </button>
              );
            })}
          </nav>
        </header>
      </div>

      {/* =====================================================================
          MIDDLE STAGE: LEFT VERTICAL STEPPER + RIGHT DETAILS PANEL
      ===================================================================== */}
      <div className="relative flex min-h-0 flex-1 items-start justify-between overflow-hidden p-3 sm:p-5">
        {/* Left-Edge Interactive Section Stepper (Liquid Glass Capsule) */}
        <nav
          aria-label={t.hud.stepperAria}
          className="glass-hud-panel pointer-events-auto my-auto hidden flex-col gap-2 rounded-2xl px-2.5 py-3 md:flex"
        >
          {visibleSectorIds.map((sectorId) => {
            const meta = sectionMeta[sectorId];
            const isActive = displaySector === sectorId;
            return (
              <button
                key={sectorId}
                type="button"
                onClick={() => goToSector(sectorId)}
                className="group flex items-center gap-2.5 py-0.5 text-left focus:outline-none"
              >
                <span
                  className={`block rounded-full transition-all duration-200 ${
                    isActive
                      ? 'h-3 w-3 scale-110 border border-cyan-300 bg-cyan-300 shadow-[0_0_12px_rgb(var(--accent-rgb)/0.75)]'
                      : 'h-2.5 w-2.5 border border-white/40 bg-white/15 group-hover:border-cyan-300'
                  }`}
                />
                <span
                  dir={isRtl ? 'rtl' : 'ltr'}
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition-all ${
                    isActive
                      ? 'glass-hud-cta border-cyan-300/60 text-white opacity-100'
                      : 'glass-hud-chip border-white/18 text-slate-100 opacity-0 group-hover:opacity-100'
                  }`}
                >
                  {meta.number} · {meta.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Compact On-Screen 3D Movement & Zoom Pad (Active in Free 3D Move mode) */}
        {freeOrbit && (
          <div
            aria-label={t.hud.dpadAria}
            className="glass-hud-panel pointer-events-auto absolute bottom-3 left-3 z-30 flex items-end gap-2 rounded-2xl p-2.5 text-slate-100 select-none sm:left-5"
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
                className="glass-hud-chip flex h-8 w-8 items-center justify-center rounded-xl border border-white/18 text-slate-100 active:border-cyan-400 active:bg-cyan-500/28 active:text-cyan-200 hover:border-cyan-400/60 hover:bg-white/12"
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
                className="glass-hud-chip flex h-8 w-8 items-center justify-center rounded-xl border border-white/18 text-slate-100 active:border-cyan-400 active:bg-cyan-500/28 active:text-cyan-200 hover:border-cyan-400/60 hover:bg-white/12"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label={t.hud.resetPos}
                title={t.hud.resetView}
                onClick={resetCamera}
                className="glass-hud-chip flex h-8 w-8 items-center justify-center rounded-xl border border-[#f59e0b]/50 bg-[#f59e0b]/18 text-[#fde68a] hover:border-[#f59e0b] hover:bg-[#f59e0b]/28"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label={t.hud.moveRight}
                title={t.hud.moveRight}
                onPointerDown={() => startMove(0, 1, 0)}
                onPointerUp={stopMove}
                onPointerLeave={stopMove}
                onPointerCancel={stopMove}
                className="glass-hud-chip flex h-8 w-8 items-center justify-center rounded-xl border border-white/18 text-slate-100 active:border-cyan-400 active:bg-cyan-500/28 active:text-cyan-200 hover:border-cyan-400/60 hover:bg-white/12"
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
                className="glass-hud-chip flex h-8 w-8 items-center justify-center rounded-xl border border-white/18 text-slate-100 active:border-cyan-400 active:bg-cyan-500/28 active:text-cyan-200 hover:border-cyan-400/60 hover:bg-white/12"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <div />
            </div>

            {/* Vertical Altitude (Up/Down) + 3D Zoom (+/-) */}
            <div className="flex flex-col gap-1 border-l border-white/16 pl-2">
              <div className="flex gap-1">
                <button
                  type="button"
                  aria-label={t.hud.moveUp}
                  title={t.hud.moveUp}
                  onPointerDown={() => startMove(0, 0, 1)}
                  onPointerUp={stopMove}
                  onPointerLeave={stopMove}
                  onPointerCancel={stopMove}
                  className="glass-hud-chip flex h-8 w-8 items-center justify-center rounded-xl border border-white/18 text-emerald-200 hover:border-[#10b981] hover:bg-white/12"
                >
                  <ChevronUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label={t.hud.zoomIn}
                  title={t.hud.zoomIn}
                  onClick={() => nudgeZoom(-0.24)}
                  className="glass-hud-chip flex h-8 w-8 items-center justify-center rounded-xl border border-white/18 text-cyan-300 hover:border-cyan-400 hover:bg-white/12"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  aria-label={t.hud.moveDown}
                  title={t.hud.moveDown}
                  onPointerDown={() => startMove(0, 0, -1)}
                  onPointerUp={stopMove}
                  onPointerLeave={stopMove}
                  onPointerCancel={stopMove}
                  className="glass-hud-chip flex h-8 w-8 items-center justify-center rounded-xl border border-white/18 text-emerald-200 hover:border-[#10b981] hover:bg-white/12"
                >
                  <ChevronDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label={t.hud.zoomOut}
                  title={t.hud.zoomOut}
                  onClick={() => nudgeZoom(0.35)}
                  className="glass-hud-chip flex h-8 w-8 items-center justify-center rounded-xl border border-white/18 text-cyan-300 hover:border-cyan-400 hover:bg-white/12"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
              </div>
              <span className="mt-0.5 text-center font-mono text-[9px] text-slate-200/85">
                WASD · Q/E · DRAG
              </span>
            </div>
          </div>
        )}

        {/* Compact One-Tap Zoom & Reset Quick Controls (Liquid Glass Capsule) */}
        {!freeOrbit && (
          <div
            className={`glass-hud-panel pointer-events-auto absolute bottom-3 left-3 z-10 flex-col gap-1.5 rounded-full p-1.5 ${
              panelOpen ? 'hidden md:flex' : 'flex'
            }`}
          >
            <button
              type="button"
              aria-label={t.hud.zoomIn}
              title={t.hud.zoomIn}
              onClick={() => nudgeZoom(-0.24)}
              className="glass-hud-chip flex h-9 w-9 items-center justify-center rounded-full border border-white/18 text-cyan-300 transition-all hover:border-cyan-400/65 hover:bg-white/12 active:bg-cyan-500/24"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label={t.hud.zoomOut}
              title={t.hud.zoomOut}
              onClick={() => nudgeZoom(0.32)}
              className="glass-hud-chip flex h-9 w-9 items-center justify-center rounded-full border border-white/18 text-cyan-300 transition-all hover:border-cyan-400/65 hover:bg-white/12 active:bg-cyan-500/24"
            >
              <Minus className="h-4 w-4" />
            </button>
            {cameraOffsetActive && (
              <button
                type="button"
                aria-label={t.hud.resetViewAria}
                title={t.hud.resetView}
                onClick={resetCamera}
                className="glass-hud-chip flex h-9 w-9 items-center justify-center rounded-full border border-amber-400/55 bg-amber-500/20 text-amber-100 transition-all hover:bg-amber-500/30"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {/* First-Visit Onboarding Guide (Floating Liquid Glass Pill) */}
        {siteSettings.showOnboardingGuide && !hasInteracted && !freeOrbit && (
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            className="glass-hud-panel pointer-events-auto absolute bottom-3 left-1/2 hidden max-w-[calc(100vw-6rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full px-4 py-2 text-xs text-slate-100 xl:flex"
          >
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <Move className="h-3.5 w-3.5 shrink-0 text-[#10b981]" />
              {t.hud.guideDrag}
            </span>
            <span className="text-white/25">|</span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <Move3d className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
              {t.hud.guideZoom}
            </span>
            <span className="text-white/25">|</span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <MousePointerClick className="h-3.5 w-3.5 shrink-0 text-[#f59e0b]" />
              {t.hud.guideClick}
            </span>
            <button
              type="button"
              onClick={markInteracted}
              aria-label={t.hud.dismissGuide}
              className="ms-1 shrink-0 rounded-full p-0.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Right-Side Collapsible Portfolio Details Panel (Liquid Glass Card) */}
        {panelOpen && (
          <aside
            data-allow-scroll="true"
            dir={isRtl ? 'rtl' : 'ltr'}
            aria-label={t.hud.detailsAria}
            className="glass-hud-panel pointer-events-auto ml-auto flex max-h-full w-full max-w-[440px] flex-col rounded-2xl text-slate-100"
          >
            {/* Panel Header */}
            <div className="flex items-start justify-between gap-3 border-b border-white/12 px-4 py-3">
              <div className="min-w-0">
                <p className="font-mono text-[11px] font-semibold text-cyan-300">
                  {t.hud.sectionPrefix} {currentPosLabel} / {totalVisibleLabel} —{' '}
                  {isRtl ? activeMeta.label : activeMeta.label.toUpperCase()}
                </p>
                <p className="mt-0.5 truncate text-xs text-slate-200/80">
                  {activeMeta.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                aria-label={t.hud.hideDetailsAria}
                className="glass-hud-chip inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/18 text-slate-200 hover:border-cyan-400/60 hover:bg-white/12 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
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
              data-allow-scroll="true"
              className="flex-1 space-y-4 overflow-y-auto px-4 py-4"
            >
              {/* -------- SECTION 01: ABOUT -------- */}
              {displaySector === 0 && (
                <>
                  {announcement && (
                    <div className="border border-[#10b981]/40 bg-[#10b981]/10 px-3 py-2 text-xs font-medium text-emerald-300">
                      {announcement}
                    </div>
                  )}

                  <div className="flex items-start gap-3.5">
                    <div className="w-20 shrink-0 overflow-hidden border border-cyan-500/40">
                      <PortfolioImage
                        asset={profile.profileImage}
                        aspectClass="aspect-[4/5]"
                        compact
                        showSlotHint={false}
                        onOpenLightbox={() => onOpenLightbox([profile.profileImage], 0)}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="text-lg font-bold tracking-tight text-white">
                        {profile.name}
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-cyan-500">
                        {profile.headline}
                      </p>
                      <p className="mt-1.5 inline-flex items-center gap-1 font-mono text-[11px] text-slate-400">
                        <MapPin className="h-3 w-3 shrink-0 text-[#10b981]" />
                        <span>{profile.location}</span>
                        <span>·</span>
                        <span dir="ltr">{profile.websiteDisplay}</span>
                      </p>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-300">{profile.bio}</p>

                  {/* 3 Key Highlights */}
                  <div className="space-y-2">
                    {heroKpis.map((kpi) => (
                      <div
                        key={kpi.title}
                        className="border border-slate-800 bg-[#081022] px-3 py-2.5"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-cyan-500">
                            {kpi.metric}
                          </span>
                          <span className="text-xs font-medium text-white">
                            {kpi.title}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-400">{kpi.detail}</p>
                      </div>
                    ))}
                  </div>

                  {/* Quick Actions */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {siteSettings.showProjects && (
                      <button
                        type="button"
                        onClick={() => goToSector(2)}
                        className="bg-cyan-500 px-3 py-2 text-xs font-semibold text-[#02040a] transition-colors hover:bg-cyan-300"
                      >
                        {t.hud.viewProjects}
                      </button>
                    )}
                    {siteSettings.showContact && (
                      <button
                        type="button"
                        onClick={() => goToSector(5)}
                        className="border border-cyan-500/40 bg-[#081022] px-3 py-2 text-xs font-semibold text-cyan-500 transition-colors hover:bg-cyan-500/10"
                      >
                        {t.hud.contactMe}
                      </button>
                    )}
                    <a
                      href={profile.linkedin}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 border border-slate-800 bg-[#081022] px-3 py-2 text-xs text-slate-200 hover:border-cyan-500"
                    >
                      <Linkedin className="h-3.5 w-3.5 text-cyan-500" />
                      {t.contact.linkedin}
                    </a>
                    <a
                      href={profile.cvUrl}
                      download={profile.cvFilename}
                      className="inline-flex items-center justify-center gap-1.5 border border-slate-800 bg-[#081022] px-3 py-2 text-xs text-slate-200 hover:border-[#10b981]"
                    >
                      <Download className="h-3.5 w-3.5 text-[#10b981]" />
                      {t.hud.downloadCv}
                    </a>
                    <a
                      href={profile.telegram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 border border-slate-800 bg-[#081022] px-3 py-2 text-xs text-slate-200 hover:border-sky-400 hover:text-sky-300"
                    >
                      <Send className="h-3.5 w-3.5 text-sky-400" />
                      {t.contact.telegram}
                    </a>
                    <a
                      href={profile.instagram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 border border-slate-800 bg-[#081022] px-3 py-2 text-xs text-slate-200 hover:border-amber-400 hover:text-amber-300"
                    >
                      <Instagram className="h-3.5 w-3.5 text-amber-400" />
                      {t.contact.instagram}
                    </a>
                  </div>

                  {/* Admin-authored Custom Sections inside About */}
                  {siteSettings.showCustomSections &&
                    customSections &&
                    customSections.length > 0 && (
                      <div className="space-y-2.5 border-t border-slate-800 pt-3">
                        {customSections.map((sec) => (
                          <div
                            key={sec.id}
                            className="border border-cyan-500/25 bg-[#081022] p-3"
                          >
                            {sec.kicker && (
                              <p className="font-mono text-[10px] text-[#10b981]">
                                {sec.kicker}
                              </p>
                            )}
                            {sec.title && (
                              <h3 className="mt-0.5 text-xs font-bold text-white">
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
                            {sec.linkUrl && (
                              <a
                                href={sec.linkUrl}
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
                        className={`border p-3 transition-colors ${
                          isHighlighted
                            ? 'border-cyan-500 bg-[#0a182e]'
                            : 'border-slate-800 bg-[#081022]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-xs font-bold text-white">{exp.role}</h3>
                            <p className="font-mono text-[11px] text-cyan-500">
                              {exp.company}
                            </p>
                          </div>
                          <span className="shrink-0 font-mono text-[10px] text-slate-400">
                            {exp.duration}
                          </span>
                        </div>

                        <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-slate-300">
                          {exp.summaryPoints.map((pt, i) => (
                            <li key={i}>• {pt}</li>
                          ))}
                        </ul>

                        {exp.taCourses && exp.taCourses.length > 0 && (
                          <div className="mt-2.5 border-t border-slate-800 pt-2">
                            <p className="font-mono text-[10px] tracking-wider text-[#f59e0b]">
                              {t.hud.taCoursesHeader(exp.taCourses.length)}
                            </p>
                            <div className="mt-1.5 divide-y divide-slate-800/70">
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

                        <p
                          dir="ltr"
                          className="mt-2 font-mono text-[10px] text-slate-400"
                        >
                          {exp.tags.join(' · ')}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* -------- SECTION 03: PROJECTS -------- */}
              {displaySector === 2 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-1">
                    {PROJECT_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setProjectCategory(cat)}
                        className={`border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          projectCategory === cat
                            ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                            : 'border-slate-800 bg-[#081022] text-slate-400 hover:text-white'
                        }`}
                      >
                        {getCategoryLabel(cat)}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2.5">
                    {filteredProjects.map((project) => (
                      <button
                        key={project.id}
                        type="button"
                        onClick={() => onSelectProject(project)}
                        className="group block w-full border border-slate-800 bg-[#081022] p-3 text-start transition-colors hover:border-cyan-500 hover:bg-[#0b1830]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-mono text-[10px] text-cyan-500">
                            {getCategoryLabel(project.category)} · {project.organization}
                          </p>
                          <span className="shrink-0 font-mono text-[10px] text-[#f59e0b] opacity-85 group-hover:opacity-100">
                            {t.hud.openCard}
                          </span>
                        </div>
                        <h3 className="mt-1 text-xs font-bold text-white">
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
                    ))}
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
                        className={`border p-3 transition-colors ${
                          isGroupActive
                            ? `${accentStyles.border} bg-[#0a182e]`
                            : 'border-slate-800 bg-[#081022]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className={`h-2.5 w-2.5 shrink-0 ${accentStyles.dot}`} />
                            <h3 className="text-xs font-bold text-white">{sg.title}</h3>
                          </div>
                          <span className={`font-mono text-[10px] ${accentStyles.text}`}>
                            {t.hud.moonsLabel(sg.skills.length)}
                          </span>
                        </div>
                        <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                          {sg.subtitle}
                        </p>
                        <div dir="ltr" className="mt-2.5 flex flex-wrap gap-1.5">
                          {sg.skills.map((skill, sIdx) => {
                            const isMoonActive =
                              isGroupActive && inspectedSkillIndex === sIdx;
                            return (
                              <span
                                key={skill}
                                className={`border px-2 py-0.5 font-mono text-[10px] transition-colors ${
                                  isMoonActive
                                    ? accentStyles.tagActive
                                    : 'border-slate-800 bg-[#050b18] text-slate-300'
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
                    className={`border p-3 transition-colors ${
                      inspectedAcademicPlanet
                        ? 'border-[#a78bfa] bg-[#0d1430]'
                        : 'border-slate-800 bg-[#081022]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-wider text-[#f59e0b]">
                        <GraduationCap className="h-3.5 w-3.5" />
                        {t.hud.educationHeader(education.length)}
                      </p>
                      <span className="h-2.5 w-2.5 bg-[#a78bfa]" />
                    </div>
                    <div className="mt-2 space-y-2.5">
                      {education.map((edu, eIdx) => {
                        const isEduActive = inspectedEducationIndex === eIdx;
                        return (
                          <div
                            key={edu.institution}
                            className={`border-s-2 ps-2.5 transition-colors ${
                              isEduActive
                                ? 'border-[#f59e0b] bg-[#f59e0b]/10 py-1 pe-2'
                                : 'border-cyan-500/40'
                            }`}
                          >
                            <p className="text-xs font-semibold text-white">
                              {edu.institution}
                            </p>
                            {edu.subInstitution && (
                              <p className="text-[11px] text-slate-300">
                                {edu.subInstitution}
                              </p>
                            )}
                            <p className="font-mono text-[10px] text-cyan-500">
                              {edu.degree} · {edu.timeline}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              {edu.detail}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div
                    className={`border p-3 transition-colors ${
                      inspectedAcademicPlanet
                        ? 'border-[#a78bfa] bg-[#0d1430]'
                        : 'border-slate-800 bg-[#081022]'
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
                            className={`flex items-center justify-between gap-2 px-1.5 py-1 text-xs transition-colors ${
                              isLangActive
                                ? 'border border-cyan-500/60 bg-cyan-500/15'
                                : ''
                            }`}
                          >
                            <div>
                              <span className="font-medium text-white">{lang.name}</span>
                              <span className="ms-2 font-mono text-[10px] text-slate-400">
                                {lang.proficiency}
                              </span>
                            </div>
                            <div className="flex gap-1">
                              {[1, 2, 3, 4, 5].map((lvl) => (
                                <span
                                  key={lvl}
                                  className={`h-1.5 w-3 ${
                                    lvl <= lang.level ? 'bg-cyan-500' : 'bg-slate-800'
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
                      className={`grid gap-1 ${
                        availableArchiveTabs.length === 3
                          ? 'grid-cols-3'
                          : 'grid-cols-2'
                      }`}
                    >
                      {siteSettings.showCertifications && (
                        <button
                          type="button"
                          onClick={() => setArchiveTab('certs')}
                          className={`inline-flex items-center justify-center gap-1 border py-1.5 text-[11px] font-medium ${
                            archiveTab === 'certs'
                              ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                              : 'border-slate-800 bg-[#081022] text-slate-400 hover:text-white'
                          }`}
                        >
                          <Award className="h-3.5 w-3.5" />
                          {t.hud.certsTab(certifications.length)}
                        </button>
                      )}
                      {siteSettings.showWorkshops && (
                        <button
                          type="button"
                          onClick={() => setArchiveTab('workshops')}
                          className={`inline-flex items-center justify-center gap-1 border py-1.5 text-[11px] font-medium ${
                            archiveTab === 'workshops'
                              ? 'border-[#10b981] bg-[#10b981]/15 text-[#10b981]'
                              : 'border-slate-800 bg-[#081022] text-slate-400 hover:text-white'
                          }`}
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          {t.hud.workshopsTab}
                        </button>
                      )}
                      {siteSettings.showTestimonials && (
                        <button
                          type="button"
                          onClick={() => setArchiveTab('testimonial')}
                          className={`inline-flex items-center justify-center gap-1 border py-1.5 text-[11px] font-medium ${
                            archiveTab === 'testimonial'
                              ? 'border-[#f59e0b] bg-[#f59e0b]/15 text-[#f59e0b]'
                              : 'border-slate-800 bg-[#081022] text-slate-400 hover:text-white'
                          }`}
                        >
                          <Quote className="h-3.5 w-3.5" />
                          {t.hud.reviewTab}
                        </button>
                      )}
                    </div>
                  )}

                  {siteSettings.showCertifications && archiveTab === 'certs' && (
                    <div className="space-y-2.5">
                      {certifications.map((cert) => (
                        <div
                          key={cert.id}
                          className="border border-slate-800 bg-[#081022] p-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="text-xs font-semibold text-white">
                                {cert.title}
                              </h3>
                              <p className="mt-0.5 font-mono text-[10px] text-cyan-500">
                                {cert.issuer} · {cert.issued}
                              </p>
                              {cert.instructor && (
                                <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                                  {t.hud.instructorLabel} {cert.instructor}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenLightbox([cert.image], 0)}
                              className="shrink-0 border border-slate-700 px-2 py-1 text-[11px] text-slate-200 hover:border-cyan-500 hover:text-cyan-500"
                            >
                              {t.hud.viewBtn}
                            </button>
                          </div>
                          {cert.verifyUrl && (
                            <a
                              href={cert.verifyUrl}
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
                          className="border border-slate-800 bg-[#081022] p-3"
                        >
                          <div className="overflow-hidden border border-slate-800">
                            <PortfolioImage
                              asset={ws.image}
                              aspectClass="aspect-[16/9]"
                              compact
                              onOpenLightbox={() => onOpenLightbox([ws.image], 0)}
                            />
                          </div>
                          <h3 className="mt-2.5 text-xs font-bold text-white">
                            {ws.title}
                          </h3>
                          <p className="mt-0.5 font-mono text-[10px] text-[#10b981]">
                            {ws.role} · {ws.host}
                          </p>
                          <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                            {ws.format}
                          </p>
                          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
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
                          className="border border-[#f59e0b]/40 bg-[#081022] p-3.5"
                        >
                          <div className="flex items-center gap-3 border-b border-slate-800 pb-3">
                            <div className="h-11 w-11 shrink-0 overflow-hidden border border-slate-700">
                              <PortfolioImage
                                asset={rev.logo}
                                aspectClass="aspect-square"
                                compact
                                showSlotHint={false}
                                onOpenLightbox={() => onOpenLightbox([rev.logo], 0)}
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-white">
                                {rev.author}
                              </p>
                              <p className="font-mono text-[10px] text-[#f59e0b]">
                                {rev.role}
                              </p>
                              <p className="font-mono text-[10px] text-slate-400">
                                {rev.relationship}
                                {rev.relationship && rev.date ? ' · ' : ''}
                                {rev.date}
                              </p>
                            </div>
                          </div>

                          <div className="mt-3 space-y-2.5 text-[11px] leading-relaxed text-slate-200">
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
              {displaySector === 5 && <SubspaceUplinkForm />}

              {/* Natural Flow Button at Bottom of Every Section */}
              {nextSector !== null && (
                <div className="border-t border-slate-800 pt-3">
                  <button
                    type="button"
                    onClick={() => goToSector(nextSector)}
                    className="flex w-full items-center justify-between border border-slate-700 bg-[#081022] px-3.5 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500 hover:text-cyan-500"
                  >
                    <span>
                      {t.hud.nextSection} {sectionMeta[nextSector].number}{' '}
                      {sectionMeta[nextSector].label}
                    </span>
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* =====================================================================
          CLEAN BOTTOM PROGRESS & PREVIOUS / NEXT CONTROLS (Floating Liquid Glass Capsule)
      ===================================================================== */}
      <div className="pointer-events-none w-full px-2 pb-2 sm:px-3.5 sm:pb-3">
        <footer
          dir={isRtl ? 'rtl' : 'ltr'}
          className="glass-hud-bar pointer-events-auto mx-auto w-full max-w-[1600px] rounded-2xl px-3 py-2 sm:px-4"
        >
          <div className="flex w-full min-w-0 items-center justify-between gap-2 sm:gap-3">
            {/* Current Section & Segmented Progress Bar */}
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <span className="min-w-0 truncate text-xs font-semibold text-white">
                <span className="me-1.5 font-mono text-cyan-300">
                  {currentPosLabel}/{totalVisibleLabel}
                </span>
                {activeMeta.label}
              </span>
              <div className="hidden shrink-0 items-center gap-1 sm:flex">
                {visibleSectorIds.map((sectorId) => (
                  <button
                    key={sectorId}
                    type="button"
                    onClick={() => goToSector(sectorId)}
                    aria-label={`${t.hud.jumpToPrefix} ${sectionMeta[sectorId].label}`}
                    className={`h-1.5 rounded-full transition-all ${
                      displaySector === sectorId
                        ? 'w-7 bg-cyan-300 shadow-[0_0_10px_rgb(var(--accent-rgb)/0.65)]'
                        : sectorId < displaySector
                          ? 'w-4 bg-cyan-400/50 hover:bg-cyan-300'
                          : 'w-4 bg-white/22 hover:bg-white/40'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Crisp Previous / Next Navigation Buttons */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <span className="hidden text-[11px] text-slate-200/85 xl:inline">
                {freeOrbit ? t.hud.footerHintFly : t.hud.footerHintOrbit}
              </span>
              <button
                type="button"
                onClick={() => stepSector(-1)}
                disabled={prevSector === null}
                className="glass-hud-chip inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-white/18 px-3 text-xs font-medium text-slate-100 transition-all hover:border-cyan-400/60 hover:bg-white/12 hover:text-cyan-200 disabled:opacity-35 sm:px-3.5"
              >
                {isRtl ? (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ChevronLeft className="h-3.5 w-3.5 shrink-0" />
                )}
                {t.hud.previous}
              </button>
              <button
                type="button"
                onClick={() => stepSector(1)}
                disabled={nextSector === null}
                className="glass-hud-cta inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-cyan-300/60 px-3 text-xs font-semibold text-white disabled:opacity-35 sm:px-3.5"
              >
                {t.hud.next}
                {isRtl ? (
                  <ChevronLeft className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                )}
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};
