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
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  CERTIFICATIONS,
  EDUCATION,
  EXPERIENCES,
  HERO_KPIS,
  LANGUAGES,
  PROFILE,
  PROJECT_CATEGORIES,
  PROJECTS,
  SKILL_GROUPS,
  TESTIMONIAL,
  WORKSHOPS,
  type ImageAsset,
  type ProjectCategory,
  type ProjectItem,
} from '../data/portfolio';
import { useSpaceStore, type SectorIndex } from '../store/useSpaceStore';
import { getActiveSpaceEngine, SECTOR_IDS } from '../three/engine/engineBridge';
import { PortfolioImage } from './PortfolioImage';
import { SubspaceUplinkForm } from './SubspaceUplinkForm';

interface SpaceHudProps {
  onSelectProject: (project: ProjectItem) => void;
  onOpenLightbox: (images: ImageAsset[], index?: number) => void;
}

const SECTION_META: Record<
  SectorIndex,
  { number: string; label: string; subtitle: string }
> = {
  0: {
    number: '01',
    label: 'About',
    subtitle: 'Embedded Systems & Automotive Hardware Engineer',
  },
  1: {
    number: '02',
    label: 'Experience',
    subtitle: 'CROUSE PJS Co., Metable, IUST (7 TA Courses) & FardAmaan',
  },
  2: {
    number: '03',
    label: 'Projects',
    subtitle: 'Click any 3D probe or card below to inspect details',
  },
  3: {
    number: '04',
    label: 'Skills & Edu',
    subtitle: 'Technical Stack, IUST Education & Languages',
  },
  4: {
    number: '05',
    label: 'Credentials',
    subtitle: 'Certifications, IUST Workshops & Manager Recommendation',
  },
  5: {
    number: '06',
    label: 'Contact',
    subtitle: 'Phone, Email, Telegram, Instagram & LinkedIn',
  },
};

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

  const [projectCategory, setProjectCategory] = useState<ProjectCategory>('All');
  const [archiveTab, setArchiveTab] = useState<'certs' | 'workshops' | 'testimonial'>(
    'certs'
  );

  // Sync 3D artifact clicks to either ProjectDetailModal or Section Info Panel
  useEffect(() => {
    if (!inspectionTarget) return;

    if (inspectionTarget.kind === 'project') {
      const slug = inspectionTarget.id.replace('project:', '');
      const matched = PROJECTS.find((p) => p.id === slug);
      if (matched) {
        onSelectProject(matched);
      }
      return;
    }

    setPanelOpen(true);
    if (inspectionTarget.kind === 'certification') setArchiveTab('certs');
    if (inspectionTarget.kind === 'workshop') setArchiveTab('workshops');
    if (inspectionTarget.kind === 'testimonial') setArchiveTab('testimonial');
  }, [inspectionTarget, onSelectProject, setPanelOpen]);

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

  const displaySector: SectorIndex = inspectionTarget
    ? inspectionTarget.sector
    : activeSector;
  const activeMeta = SECTION_META[displaySector];
  const nextSector =
    displaySector < 5 ? ((displaySector + 1) as SectorIndex) : null;

  const filteredProjects =
    projectCategory === 'All'
      ? PROJECTS
      : PROJECTS.filter((p) => p.category === projectCategory);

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

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* =====================================================================
          TOP NAVIGATION BAR (Clean, human-friendly labels, zero blur over WebGL)
      ===================================================================== */}
      <header className="pointer-events-auto border-b border-cyan-500/20 bg-[#050914]/94 px-2.5 py-2 sm:px-5 sm:py-2.5">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-1.5 sm:gap-3">
          {/* Brand */}
          <button
            type="button"
            onClick={() => goToSector(0)}
            aria-label="Go to About section"
            className="flex shrink-0 items-center gap-2.5 text-left focus:outline-none"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center border border-[#22d3ee]/60 bg-[#081529] font-mono text-xs font-bold text-[#22d3ee]">
              {PROFILE.shortMark}
            </span>
            <div className="hidden sm:block lg:hidden xl:block">
              <p className="text-sm font-semibold tracking-tight text-white">
                {PROFILE.name}
              </p>
              <p className="font-mono text-[10px] text-[#22d3ee]">
                Embedded &amp; Hardware Engineer
              </p>
            </div>
          </button>

          {/* Clear 6-Section Desktop Navigation */}
          <nav
            aria-label="Portfolio sections"
            className="hidden items-center gap-1 lg:flex"
          >
            {SECTOR_IDS.map((sectorId) => {
              const meta = SECTION_META[sectorId];
              const isActive = displaySector === sectorId;
              return (
                <button
                  key={sectorId}
                  type="button"
                  onClick={() => goToSector(sectorId)}
                  className={`whitespace-nowrap border px-2 py-1.5 text-xs font-medium transition-colors 2xl:px-3 ${
                    isActive
                      ? 'border-[#22d3ee] bg-[#22d3ee]/15 text-[#22d3ee]'
                      : 'border-transparent bg-transparent text-slate-300 hover:border-slate-700 hover:bg-[#0a1326] hover:text-white'
                  }`}
                >
                  <span className="mr-1.5 font-mono text-[10px] opacity-65">
                    {meta.number}
                  </span>
                  {meta.label}
                </button>
              );
            })}
          </nav>

          {/* Clean Action Controls */}
          <div className="flex min-w-0 shrink-0 items-center gap-1 sm:gap-1.5">
            {cameraOffsetActive && (
              <button
                type="button"
                onClick={resetCamera}
                aria-label="Reset 3D camera view"
                title="Reset 3D camera angle"
                className="inline-flex h-8 w-8 items-center justify-center gap-1.5 border border-[#f59e0b]/60 bg-[#f59e0b]/15 text-xs font-medium text-[#f59e0b] transition-colors hover:bg-[#f59e0b]/25 2xl:w-auto 2xl:px-2.5"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden 2xl:inline">Reset View</span>
              </button>
            )}

            <button
              type="button"
              onClick={showOrbitOverview}
              aria-label="Orbit Map overview"
              title="Zoom out to see all sections orbiting around Parsa Vakili's central core"
              className="inline-flex h-8 w-8 items-center justify-center gap-1.5 border border-slate-700 bg-[#081022] text-xs font-medium text-slate-200 transition-colors hover:border-[#22d3ee] hover:text-[#22d3ee] md:w-auto md:px-2.5 lg:w-8 lg:px-0 2xl:w-auto 2xl:px-2.5"
            >
              <Orbit className="h-3.5 w-3.5 shrink-0 text-[#22d3ee]" />
              <span className="hidden md:inline lg:hidden 2xl:inline">Orbit Map</span>
            </button>

            <button
              type="button"
              onClick={() => {
                markInteracted();
                toggleFreeOrbit();
              }}
              aria-pressed={freeOrbit}
              aria-label={freeOrbit ? 'Disable Free 3D Move' : 'Enable Free 3D Move'}
              title={
                freeOrbit
                  ? 'Free 3D Move active (WASD, Wheel Fly, 360° Orbit, Pan & 3D Pad)'
                  : 'Enable Free 3D Move controls (fly freely in 3D space)'
              }
              className={`inline-flex h-8 items-center gap-1 border px-2 text-[11px] font-medium transition-colors sm:gap-1.5 sm:px-2.5 sm:text-xs ${
                freeOrbit
                  ? 'border-[#10b981] bg-[#10b981]/20 text-[#10b981]'
                  : 'border-slate-700 bg-[#081022] text-slate-200 hover:border-[#22d3ee] hover:text-[#22d3ee]'
              }`}
            >
              <Move3d className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">{freeOrbit ? 'Fly' : '3D'}</span>
              <span className="hidden sm:inline">{freeOrbit ? '3D Fly: ON' : 'Free 3D'}</span>
            </button>

            <button
              type="button"
              onClick={togglePanelOpen}
              aria-label={panelOpen ? 'Hide info panel' : 'Show section details'}
              title={panelOpen ? 'Hide info panel for full 3D view' : 'Show section details'}
              className="inline-flex h-8 w-8 items-center justify-center gap-1.5 border border-slate-700 bg-[#081022] text-xs font-medium text-slate-200 transition-colors hover:border-[#22d3ee] hover:text-[#22d3ee] md:w-auto md:px-2.5 lg:w-8 lg:px-0 xl:w-auto xl:px-2.5"
            >
              {panelOpen ? (
                <EyeOff className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Eye className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="hidden md:inline lg:hidden xl:inline">
                {panelOpen ? 'Hide Panel' : 'Show Info'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('2D')}
              aria-label="Switch to Simple View"
              title="Switch to classic scrollable portfolio layout"
              className="inline-flex h-8 items-center gap-1 border border-slate-700 bg-[#081022] px-2 text-[11px] font-medium text-slate-200 transition-colors hover:border-[#10b981] hover:text-[#10b981] sm:gap-1.5 sm:px-2.5 sm:text-xs"
            >
              <Layers className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">2D</span>
              <span className="hidden sm:inline">Simple View</span>
            </button>

            <button
              type="button"
              onClick={toggleAudio}
              aria-pressed={audioEnabled}
              aria-label={audioEnabled ? 'Mute ambient sound' : 'Enable subtle space audio'}
              title={audioEnabled ? 'Mute ambient sound' : 'Enable subtle space audio'}
              className={`inline-flex h-8 w-8 items-center justify-center border transition-colors ${
                audioEnabled
                  ? 'border-[#22d3ee] bg-[#22d3ee]/15 text-[#22d3ee]'
                  : 'border-slate-700 bg-[#081022] text-slate-400 hover:border-cyan-500/50 hover:text-white'
              }`}
            >
              {audioEnabled ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
            </button>

            <a
              href={PROFILE.cvUrl}
              download={PROFILE.cvFilename}
              className="hidden h-8 items-center gap-1.5 bg-[#22d3ee] px-3 text-xs font-semibold text-[#02040a] transition-colors hover:bg-cyan-300 sm:inline-flex"
            >
              <Download className="h-3.5 w-3.5" />
              CV
            </a>
          </div>
        </div>

        {/* Mobile / Tablet Section Tabs (3x2 grid on mobile, 6-column bar on tablet) */}
        <nav
          aria-label="Mobile sections"
          className="mt-2 grid grid-cols-3 gap-1 sm:grid-cols-6 lg:hidden"
        >
          {SECTOR_IDS.map((sectorId) => {
            const meta = SECTION_META[sectorId];
            const isActive = displaySector === sectorId;
            return (
              <button
                key={sectorId}
                type="button"
                onClick={() => goToSector(sectorId)}
                className={`flex min-h-[30px] min-w-0 items-center justify-center gap-1 border px-1.5 py-1 text-[11px] font-medium transition-colors sm:px-2 sm:text-xs ${
                  isActive
                    ? 'border-[#22d3ee] bg-[#22d3ee]/15 text-[#22d3ee]'
                    : 'border-slate-800 bg-[#081022] text-slate-300 hover:text-white'
                }`}
              >
                <span className="shrink-0 font-mono text-[9px] opacity-65 sm:text-[10px]">
                  {meta.number}
                </span>
                <span className="truncate">{meta.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* =====================================================================
          MIDDLE STAGE: LEFT VERTICAL STEPPER + RIGHT DETAILS PANEL
      ===================================================================== */}
      <div className="relative flex min-h-0 flex-1 items-start justify-between overflow-hidden p-3 sm:p-5">
        {/* Left-Edge Interactive Section Stepper (Desktop) */}
        <nav
          aria-label="Quick section jump"
          className="pointer-events-auto my-auto hidden flex-col gap-2 pl-1 md:flex"
        >
          {SECTOR_IDS.map((sectorId) => {
            const meta = SECTION_META[sectorId];
            const isActive = displaySector === sectorId;
            return (
              <button
                key={sectorId}
                type="button"
                onClick={() => goToSector(sectorId)}
                className="group flex items-center gap-2.5 py-1 text-left focus:outline-none"
              >
                <span
                  className={`block transition-all duration-200 ${
                    isActive
                      ? 'h-3 w-3 rotate-45 border border-[#22d3ee] bg-[#22d3ee]'
                      : 'h-2.5 w-2.5 border border-slate-500 bg-[#050914] group-hover:border-[#22d3ee]'
                  }`}
                />
                <span
                  className={`border px-2 py-0.5 text-xs font-medium transition-all ${
                    isActive
                      ? 'border-[#22d3ee]/50 bg-[#050914]/92 text-[#22d3ee] opacity-100'
                      : 'border-slate-800 bg-[#050914]/90 text-slate-300 opacity-0 group-hover:opacity-100'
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
            aria-label="3D Free Movement Controls"
            className="pointer-events-auto absolute bottom-3 left-3 z-30 flex items-end gap-2 border border-cyan-500/35 bg-[#050914]/94 p-2.5 text-slate-200 shadow-2xl select-none sm:left-5"
          >
            {/* Planar Forward / Back / Left / Right D-Pad */}
            <div className="grid grid-cols-3 gap-1">
              <div />
              <button
                type="button"
                aria-label="Move Forward (W)"
                title="Fly Forward (W)"
                onPointerDown={() => startMove(1, 0, 0)}
                onPointerUp={stopMove}
                onPointerLeave={stopMove}
                onPointerCancel={stopMove}
                className="flex h-8 w-8 items-center justify-center border border-slate-700 bg-[#081022] text-slate-200 active:border-[#22d3ee] active:bg-[#22d3ee]/20 active:text-[#22d3ee] hover:border-[#22d3ee]"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <div />
              <button
                type="button"
                aria-label="Move Left (A)"
                title="Strafe Left (A)"
                onPointerDown={() => startMove(0, -1, 0)}
                onPointerUp={stopMove}
                onPointerLeave={stopMove}
                onPointerCancel={stopMove}
                className="flex h-8 w-8 items-center justify-center border border-slate-700 bg-[#081022] text-slate-200 active:border-[#22d3ee] active:bg-[#22d3ee]/20 active:text-[#22d3ee] hover:border-[#22d3ee]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Reset 3D Position"
                title="Reset View"
                onClick={resetCamera}
                className="flex h-8 w-8 items-center justify-center border border-slate-800 bg-[#0b152a] text-[#f59e0b] hover:border-[#f59e0b]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Move Right (D)"
                title="Strafe Right (D)"
                onPointerDown={() => startMove(0, 1, 0)}
                onPointerUp={stopMove}
                onPointerLeave={stopMove}
                onPointerCancel={stopMove}
                className="flex h-8 w-8 items-center justify-center border border-slate-700 bg-[#081022] text-slate-200 active:border-[#22d3ee] active:bg-[#22d3ee]/20 active:text-[#22d3ee] hover:border-[#22d3ee]"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <div />
              <button
                type="button"
                aria-label="Move Backward (S)"
                title="Fly Backward (S)"
                onPointerDown={() => startMove(-1, 0, 0)}
                onPointerUp={stopMove}
                onPointerLeave={stopMove}
                onPointerCancel={stopMove}
                className="flex h-8 w-8 items-center justify-center border border-slate-700 bg-[#081022] text-slate-200 active:border-[#22d3ee] active:bg-[#22d3ee]/20 active:text-[#22d3ee] hover:border-[#22d3ee]"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <div />
            </div>

            {/* Vertical Altitude (Up/Down) + 3D Zoom (+/-) */}
            <div className="flex flex-col gap-1 border-l border-slate-800 pl-2">
              <div className="flex gap-1">
                <button
                  type="button"
                  aria-label="Move Up (E)"
                  title="Move Up (E)"
                  onPointerDown={() => startMove(0, 0, 1)}
                  onPointerUp={stopMove}
                  onPointerLeave={stopMove}
                  onPointerCancel={stopMove}
                  className="flex h-8 w-8 items-center justify-center border border-slate-700 bg-[#081022] text-[#10b981] hover:border-[#10b981]"
                >
                  <ChevronUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Zoom In"
                  title="Zoom In"
                  onClick={() => nudgeZoom(-0.24)}
                  className="flex h-8 w-8 items-center justify-center border border-slate-700 bg-[#081022] text-[#22d3ee] hover:border-[#22d3ee]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  aria-label="Move Down (Q)"
                  title="Move Down (Q)"
                  onPointerDown={() => startMove(0, 0, -1)}
                  onPointerUp={stopMove}
                  onPointerLeave={stopMove}
                  onPointerCancel={stopMove}
                  className="flex h-8 w-8 items-center justify-center border border-slate-700 bg-[#081022] text-[#10b981] hover:border-[#10b981]"
                >
                  <ChevronDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Zoom Out"
                  title="Zoom Out"
                  onClick={() => nudgeZoom(0.35)}
                  className="flex h-8 w-8 items-center justify-center border border-slate-700 bg-[#081022] text-[#22d3ee] hover:border-[#22d3ee]"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
              </div>
              <span className="mt-0.5 text-center font-mono text-[9px] text-slate-400">
                WASD · Q/E · DRAG
              </span>
            </div>
          </div>
        )}

        {/* Compact One-Tap Zoom & Reset Quick Controls (always handy for touch & trackpad UX) */}
        {!freeOrbit && (
          <div
            className={`pointer-events-auto absolute bottom-3 left-3 z-10 flex-col gap-1 border border-slate-700/80 bg-[#050914]/94 p-1 shadow-xl ${
              panelOpen ? 'hidden md:flex' : 'flex'
            }`}
          >
            <button
              type="button"
              aria-label="Zoom In"
              title="Zoom In"
              onClick={() => nudgeZoom(-0.24)}
              className="flex h-9 w-9 items-center justify-center border border-slate-800 bg-[#081022] text-[#22d3ee] transition-colors hover:border-[#22d3ee] active:bg-cyan-500/20"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Zoom Out"
              title="Zoom Out"
              onClick={() => nudgeZoom(0.32)}
              className="flex h-9 w-9 items-center justify-center border border-slate-800 bg-[#081022] text-[#22d3ee] transition-colors hover:border-[#22d3ee] active:bg-cyan-500/20"
            >
              <Minus className="h-4 w-4" />
            </button>
            {cameraOffsetActive && (
              <button
                type="button"
                aria-label="Reset Camera View"
                title="Reset View"
                onClick={resetCamera}
                className="flex h-9 w-9 items-center justify-center border border-amber-400/50 bg-amber-500/15 text-amber-300 transition-colors hover:bg-amber-500/25"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {/* First-Visit Onboarding Guide (auto-fades after first scroll/drag/click) */}
        {!hasInteracted && !freeOrbit && (
          <div className="pointer-events-auto absolute bottom-3 left-1/2 hidden -translate-x-1/2 items-center gap-4 border border-cyan-500/35 bg-[#050914]/94 px-4 py-2 text-xs text-slate-200 shadow-xl md:flex">
            <span className="inline-flex items-center gap-1.5">
              <Move className="h-3.5 w-3.5 text-[#10b981]" />
              Drag to rotate · Right-drag or 2-finger to move
            </span>
            <span className="text-slate-600">|</span>
            <span className="inline-flex items-center gap-1.5">
              <Move3d className="h-3.5 w-3.5 text-[#22d3ee]" />
              Pinch or +/− to zoom
            </span>
            <span className="text-slate-600">|</span>
            <span className="inline-flex items-center gap-1.5">
              <MousePointerClick className="h-3.5 w-3.5 text-[#f59e0b]" />
              Click any 3D model to inspect
            </span>
            <button
              type="button"
              onClick={markInteracted}
              aria-label="Dismiss guide"
              className="ml-1 text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Right-Side Collapsible Portfolio Details Panel */}
        {panelOpen && (
          <aside
            data-allow-scroll="true"
            aria-label="Section details"
            className="pointer-events-auto ml-auto flex max-h-full w-full max-w-[440px] flex-col border border-cyan-500/30 bg-[#050914]/94 text-slate-100 shadow-2xl"
          >
            {/* Panel Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 px-4 py-3">
              <div className="min-w-0">
                <p className="font-mono text-[11px] font-semibold text-[#22d3ee]">
                  SECTION {activeMeta.number} / 06 — {activeMeta.label.toUpperCase()}
                </p>
                <p className="mt-0.5 truncate text-xs text-slate-400">
                  {activeMeta.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                aria-label="Hide details panel"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center border border-slate-800 text-slate-400 hover:border-[#22d3ee] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Active 3D Focus Notice */}
            {inspectionTarget && inspectionTarget.kind !== 'project' && (
              <div className="flex items-center justify-between gap-2 border-b border-[#f59e0b]/30 bg-[#f59e0b]/10 px-4 py-2 text-xs text-[#f59e0b]">
                <span className="truncate font-medium">
                  Focused: {inspectionTarget.label}
                </span>
                <button
                  type="button"
                  onClick={resetCamera}
                  className="shrink-0 font-mono text-[10px] underline hover:text-white"
                >
                  Reset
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
                  <div className="flex items-start gap-3.5">
                    <div className="w-20 shrink-0 overflow-hidden border border-cyan-500/40">
                      <PortfolioImage
                        asset={PROFILE.profileImage}
                        aspectClass="aspect-[4/5]"
                        compact
                        showSlotHint={false}
                        onOpenLightbox={() => onOpenLightbox([PROFILE.profileImage], 0)}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="text-lg font-bold tracking-tight text-white">
                        {PROFILE.name}
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-[#22d3ee]">
                        {PROFILE.headline}
                      </p>
                      <p className="mt-1.5 inline-flex items-center gap-1 font-mono text-[11px] text-slate-400">
                        <MapPin className="h-3 w-3 text-[#10b981]" />
                        {PROFILE.location} · {PROFILE.websiteDisplay}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-300">{PROFILE.bio}</p>

                  {/* 3 Key Highlights */}
                  <div className="space-y-2">
                    {HERO_KPIS.map((kpi) => (
                      <div
                        key={kpi.title}
                        className="border border-slate-800 bg-[#081022] px-3 py-2.5"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-[#22d3ee]">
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
                    <button
                      type="button"
                      onClick={() => goToSector(2)}
                      className="bg-[#22d3ee] px-3 py-2 text-xs font-semibold text-[#02040a] transition-colors hover:bg-cyan-300"
                    >
                      View Projects →
                    </button>
                    <button
                      type="button"
                      onClick={() => goToSector(5)}
                      className="border border-cyan-500/40 bg-[#081022] px-3 py-2 text-xs font-semibold text-[#22d3ee] transition-colors hover:bg-[#22d3ee]/10"
                    >
                      Contact Me
                    </button>
                    <a
                      href={PROFILE.linkedin}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 border border-slate-800 bg-[#081022] px-3 py-2 text-xs text-slate-200 hover:border-[#22d3ee]"
                    >
                      <Linkedin className="h-3.5 w-3.5 text-[#22d3ee]" />
                      LinkedIn
                    </a>
                    <a
                      href={PROFILE.cvUrl}
                      download={PROFILE.cvFilename}
                      className="inline-flex items-center justify-center gap-1.5 border border-slate-800 bg-[#081022] px-3 py-2 text-xs text-slate-200 hover:border-[#10b981]"
                    >
                      <Download className="h-3.5 w-3.5 text-[#10b981]" />
                      Download CV
                    </a>
                    <a
                      href={PROFILE.telegram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 border border-slate-800 bg-[#081022] px-3 py-2 text-xs text-slate-200 hover:border-sky-400 hover:text-sky-300"
                    >
                      <Send className="h-3.5 w-3.5 text-sky-400" />
                      Telegram
                    </a>
                    <a
                      href={PROFILE.instagram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 border border-slate-800 bg-[#081022] px-3 py-2 text-xs text-slate-200 hover:border-amber-400 hover:text-amber-300"
                    >
                      <Instagram className="h-3.5 w-3.5 text-amber-400" />
                      Instagram
                    </a>
                  </div>
                </>
              )}

              {/* -------- SECTION 02: EXPERIENCE -------- */}
              {displaySector === 1 && (
                <div className="space-y-3">
                  {EXPERIENCES.map((exp) => {
                    const isHighlighted = inspectedExperienceId === exp.id;
                    return (
                      <div
                        key={exp.id}
                        className={`border p-3 transition-colors ${
                          isHighlighted
                            ? 'border-[#22d3ee] bg-[#0a182e]'
                            : 'border-slate-800 bg-[#081022]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-xs font-bold text-white">{exp.role}</h3>
                            <p className="font-mono text-[11px] text-[#22d3ee]">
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
                              IUST TA COURSES ({exp.taCourses.length} CORE COURSES)
                            </p>
                            <div className="mt-1.5 space-y-1">
                              {exp.taCourses.map((c) => (
                                <div
                                  key={`${c.course}-${c.period}`}
                                  className="flex flex-wrap items-baseline justify-between gap-x-2 border-l-2 border-cyan-500/40 pl-2 text-[11px]"
                                >
                                  <span className="font-medium text-slate-100">
                                    {c.course}
                                  </span>
                                  <span className="font-mono text-[10px] text-slate-400">
                                    {c.instructor} · {c.period}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <p className="mt-2 font-mono text-[10px] text-slate-400">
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
                            ? 'border-[#22d3ee] bg-[#22d3ee]/15 text-[#22d3ee]'
                            : 'border-slate-800 bg-[#081022] text-slate-400 hover:text-white'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2.5">
                    {filteredProjects.map((project) => (
                      <button
                        key={project.id}
                        type="button"
                        onClick={() => onSelectProject(project)}
                        className="group block w-full border border-slate-800 bg-[#081022] p-3 text-left transition-colors hover:border-[#22d3ee] hover:bg-[#0b1830]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-mono text-[10px] text-[#22d3ee]">
                            {project.category} · {project.organization}
                          </p>
                          <span className="shrink-0 font-mono text-[10px] text-[#f59e0b] opacity-85 group-hover:opacity-100">
                            Open →
                          </span>
                        </div>
                        <h3 className="mt-1 text-xs font-bold text-white">
                          {project.title}
                        </h3>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                          {project.tagline}
                        </p>
                        <p className="mt-2 font-mono text-[10px] text-slate-400">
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
                  {SKILL_GROUPS.map((sg, groupIdx) => {
                    const isGroupActive = inspectedSkillGroupId === sg.id;
                    const accentStyles = [
                      {
                        border: 'border-[#22d3ee]',
                        dot: 'bg-[#22d3ee]',
                        text: 'text-[#22d3ee]',
                        tagActive: 'border-[#22d3ee] bg-[#22d3ee]/20 text-white',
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
                      border: 'border-[#22d3ee]',
                      dot: 'bg-[#22d3ee]',
                      text: 'text-[#22d3ee]',
                      tagActive: 'border-[#22d3ee] bg-[#22d3ee]/20 text-white',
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
                            {sg.skills.length} Moons
                          </span>
                        </div>
                        <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                          {sg.subtitle}
                        </p>
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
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
                        EDUCATION ({EDUCATION.length} MOONS)
                      </p>
                      <span className="h-2.5 w-2.5 bg-[#a78bfa]" />
                    </div>
                    <div className="mt-2 space-y-2.5">
                      {EDUCATION.map((edu, eIdx) => {
                        const isEduActive = inspectedEducationIndex === eIdx;
                        return (
                          <div
                            key={edu.institution}
                            className={`border-l-2 pl-2.5 transition-colors ${
                              isEduActive
                                ? 'border-[#f59e0b] bg-[#f59e0b]/10 py-1 pr-2'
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
                            <p className="font-mono text-[10px] text-[#22d3ee]">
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
                      LANGUAGES ({LANGUAGES.length} MOONS)
                    </p>
                    <div className="mt-2 space-y-1.5">
                      {LANGUAGES.map((lang, lIdx) => {
                        const isLangActive = inspectedLanguageIndex === lIdx;
                        return (
                          <div
                            key={lang.name}
                            className={`flex items-center justify-between gap-2 px-1.5 py-1 text-xs transition-colors ${
                              isLangActive
                                ? 'border border-[#22d3ee]/60 bg-[#22d3ee]/15'
                                : ''
                            }`}
                          >
                            <div>
                              <span className="font-medium text-white">{lang.name}</span>
                              <span className="ml-2 font-mono text-[10px] text-slate-400">
                                {lang.proficiency}
                              </span>
                            </div>
                            <div className="flex gap-1">
                              {[1, 2, 3, 4, 5].map((lvl) => (
                                <span
                                  key={lvl}
                                  className={`h-1.5 w-3 ${
                                    lvl <= lang.level ? 'bg-[#22d3ee]' : 'bg-slate-800'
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
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      onClick={() => setArchiveTab('certs')}
                      className={`inline-flex items-center justify-center gap-1 border py-1.5 text-[11px] font-medium ${
                        archiveTab === 'certs'
                          ? 'border-[#22d3ee] bg-[#22d3ee]/15 text-[#22d3ee]'
                          : 'border-slate-800 bg-[#081022] text-slate-400 hover:text-white'
                      }`}
                    >
                      <Award className="h-3.5 w-3.5" />
                      Certs ({CERTIFICATIONS.length})
                    </button>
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
                      Workshops
                    </button>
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
                      Review
                    </button>
                  </div>

                  {archiveTab === 'certs' && (
                    <div className="space-y-2.5">
                      {CERTIFICATIONS.map((cert) => (
                        <div
                          key={cert.id}
                          className="border border-slate-800 bg-[#081022] p-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="text-xs font-semibold text-white">
                                {cert.title}
                              </h3>
                              <p className="mt-0.5 font-mono text-[10px] text-[#22d3ee]">
                                {cert.issuer} · {cert.issued}
                              </p>
                              {cert.instructor && (
                                <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                                  Instructor: {cert.instructor}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenLightbox([cert.image], 0)}
                              className="shrink-0 border border-slate-700 px-2 py-1 text-[11px] text-slate-200 hover:border-[#22d3ee] hover:text-[#22d3ee]"
                            >
                              View
                            </button>
                          </div>
                          {cert.verifyUrl && (
                            <a
                              href={cert.verifyUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-2 inline-flex items-center gap-1 font-mono text-[10px] text-[#10b981] hover:underline"
                            >
                              Verify Credential {cert.credentialId}
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {archiveTab === 'workshops' && (
                    <div className="space-y-3">
                      {WORKSHOPS.map((ws) => (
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

                  {archiveTab === 'testimonial' && (
                    <div className="border border-[#f59e0b]/40 bg-[#081022] p-3.5">
                      <div className="flex items-center gap-3 border-b border-slate-800 pb-3">
                        <div className="h-11 w-11 shrink-0 overflow-hidden border border-slate-700">
                          <PortfolioImage
                            asset={TESTIMONIAL.logo}
                            aspectClass="aspect-square"
                            compact
                            showSlotHint={false}
                            onOpenLightbox={() => onOpenLightbox([TESTIMONIAL.logo], 0)}
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white">
                            {TESTIMONIAL.author}
                          </p>
                          <p className="font-mono text-[10px] text-[#f59e0b]">
                            {TESTIMONIAL.role}
                          </p>
                          <p className="font-mono text-[10px] text-slate-400">
                            {TESTIMONIAL.relationship} · {TESTIMONIAL.date}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 space-y-2.5 text-[11px] leading-relaxed text-slate-200">
                        {TESTIMONIAL.paragraphs.map((para, idx) => (
                          <p key={idx}>{para}</p>
                        ))}
                      </div>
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
                    className="flex w-full items-center justify-between border border-slate-700 bg-[#081022] px-3.5 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-[#22d3ee] hover:text-[#22d3ee]"
                  >
                    <span>
                      Next Section: {SECTION_META[nextSector].number}{' '}
                      {SECTION_META[nextSector].label}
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
          CLEAN BOTTOM PROGRESS & PREVIOUS / NEXT CONTROLS
      ===================================================================== */}
      <footer className="pointer-events-auto border-t border-cyan-500/20 bg-[#050914]/94 px-3 py-2 sm:px-5">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3">
          {/* Current Section & Segmented Progress Bar */}
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-white">
              <span className="mr-1.5 font-mono text-[#22d3ee]">
                {activeMeta.number}/06
              </span>
              {activeMeta.label}
            </span>
            <div className="hidden items-center gap-1 sm:flex">
              {SECTOR_IDS.map((sectorId) => (
                <button
                  key={sectorId}
                  type="button"
                  onClick={() => goToSector(sectorId)}
                  aria-label={`Jump to ${SECTION_META[sectorId].label}`}
                  className={`h-1.5 transition-all ${
                    displaySector === sectorId
                      ? 'w-7 bg-[#22d3ee]'
                      : sectorId < displaySector
                        ? 'w-4 bg-cyan-500/45 hover:bg-cyan-400'
                        : 'w-4 bg-slate-800 hover:bg-slate-600'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Crisp Previous / Next Navigation Buttons */}
          <div className="flex items-center gap-2">
            <span className="hidden text-[11px] text-slate-400 xl:inline">
              {freeOrbit
                ? '3D Fly: WASD/QE · Wheel Fly · Drag to rotate · Right-drag to move'
                : 'Drag to rotate · Right-drag to move · Pinch / +− to zoom · Scroll sections'}
            </span>
            <button
              type="button"
              onClick={() => stepSector(-1)}
              disabled={displaySector === 0}
              className="inline-flex h-8 items-center gap-1 border border-slate-700 bg-[#081022] px-3 text-xs font-medium text-slate-200 transition-colors hover:border-[#22d3ee] hover:text-[#22d3ee] disabled:opacity-35"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Previous
            </button>
            <button
              type="button"
              onClick={() => stepSector(1)}
              disabled={displaySector === 5}
              className="inline-flex h-8 items-center gap-1 bg-[#22d3ee] px-3 text-xs font-semibold text-[#02040a] transition-colors hover:bg-cyan-300 disabled:opacity-35"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
