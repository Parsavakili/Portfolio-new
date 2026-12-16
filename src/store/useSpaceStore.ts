import { create } from 'zustand';
import { parseAppRoute } from '../utils/routing';
import { isWebGLAvailable } from '../utils/webglSupport';

export type SectorIndex = 0 | 1 | 2 | 3 | 4 | 5;
export type ViewMode = '3D' | '2D' | 'STORE' | 'BLOG';
export type QualityTier = 'high' | 'medium' | 'low';
export type Language = 'en' | 'fa';

export interface ArtifactMeta {
  id: string;
  kind:
    | 'core'
    | 'experience'
    | 'project'
    | 'skill'
    | 'certification'
    | 'workshop'
    | 'testimonial'
    | 'comms'
    | 'store'
    | 'ai'
    | 'blog';
  sector: SectorIndex;
  label: string;
  subtitle?: string;
  worldPosition: [number, number, number];
  inspectOffset?: [number, number, number];
}

export interface HoveredTarget {
  meta: ArtifactMeta;
  screenX: number;
  screenY: number;
  visible: boolean;
}

export interface TelemetryCoords {
  x: number;
  y: number;
  z: number;
}

interface SpaceStoreState {
  // Navigation & Flight State
  activeSector: SectorIndex;
  flightProgress: number; // 0.0 -> 1.0 along CatmullRom spline
  targetProgress: number;
  warpVelocity: number; // simulated relativistic speed
  isWarping: boolean;
  cameraCoords: TelemetryCoords;

  // Inspection, Drag-Look & UX State
  inspectionTarget: ArtifactMeta | null;
  freeOrbit: boolean;
  cameraOffsetActive: boolean;
  hoveredTarget: HoveredTarget | null;
  panelOpen: boolean;
  hasInteracted: boolean;

  // Engine, Boot & UX Settings
  language: Language;
  viewMode: ViewMode;
  previousPortfolioView: '3D' | '2D';
  qualityTier: QualityTier;
  fps: number;
  bootProgress: number; // 0 -> 100
  bootComplete: boolean;
  webglSupported: boolean;

  // Actions
  setActiveSector: (sector: SectorIndex) => void;
  setFlightTelemetry: (
    progress: number,
    warpVelocity: number,
    coords: TelemetryCoords,
    activeSector: SectorIndex
  ) => void;
  setTargetProgress: (progress: number) => void;
  setIsWarping: (warping: boolean) => void;
  setInspectionTarget: (target: ArtifactMeta | null) => void;
  setFreeOrbit: (enabled: boolean) => void;
  toggleFreeOrbit: () => void;
  setCameraOffsetActive: (active: boolean) => void;
  setHoveredTarget: (target: HoveredTarget | null) => void;
  setPanelOpen: (open: boolean) => void;
  togglePanelOpen: () => void;
  markInteracted: () => void;
  // Language / View / Theme actions (`persist` defaults to true for explicit user toggles,
  // or false when applying site-wide defaults before the visitor makes a manual choice)
  setLanguage: (lang: Language, persist?: boolean) => void;
  toggleLanguage: () => void;
  setViewMode: (mode: ViewMode, persist?: boolean) => void;
  toggleViewMode: () => void;
  openStoreView: () => void;
  exitStoreView: (target?: '3D' | '2D') => void;
  openBlogView: () => void;
  exitBlogView: (target?: '3D' | '2D') => void;
  aiChatOpen: boolean;
  aiChatInitialPrompt: string | null;
  setAiChatOpen: (open: boolean) => void;
  toggleAiChatOpen: () => void;
  openAiChatWithPrompt: (prompt?: string) => void;
  consumeAiChatInitialPrompt: () => void;
  setQualityTier: (tier: QualityTier) => void;
  setFps: (fps: number) => void;
  setBootProgress: (progress: number) => void;
  setBootComplete: (complete: boolean) => void;
  setWebglSupported: (webglSupported: boolean) => void;
}

const getInitialLanguage = (): Language => {
  if (typeof window === 'undefined') return 'en';
  try {
    const parsedRoute = parseAppRoute(
      window.location.pathname,
      window.location.search,
      window.location.hash
    );
    if (parsedRoute.language) return parsedRoute.language;
    const saved = localStorage.getItem('pv-lang');
    if (saved === 'fa' || saved === 'en') return saved;
    const rawSettings = localStorage.getItem('pv-site-settings-cache-v3');
    if (rawSettings) {
      const parsed = JSON.parse(rawSettings) as { defaultLanguage?: string };
      if (parsed.defaultLanguage === 'fa' || parsed.defaultLanguage === 'en') {
        return parsed.defaultLanguage;
      }
    }
    return 'en';
  } catch {
    return 'en';
  }
};

const persistLanguage = (lang: Language) => {
  try {
    localStorage.setItem('pv-lang', lang);
  } catch {
    // Ignore storage write errors in restricted iframes
  }
};

const getInitialPortfolioView = (): '3D' | '2D' => {
  if (typeof window === 'undefined') return '3D';
  try {
    const parsedRoute = parseAppRoute(
      window.location.pathname,
      window.location.search,
      window.location.hash
    );
    if (parsedRoute.viewMode === '2D' || parsedRoute.viewMode === '3D') {
      return parsedRoute.viewMode;
    }
    const savedView = localStorage.getItem('pv-view');
    if (savedView === '2D' || savedView === '3D') {
      return savedView;
    }
    const rawSettings = localStorage.getItem('pv-site-settings-cache-v3');
    if (rawSettings) {
      const parsed = JSON.parse(rawSettings) as { defaultViewMode?: string };
      if (parsed.defaultViewMode === 'classic') return '2D';
      if (parsed.defaultViewMode === 'space') return '3D';
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return '2D';
    }
  } catch {
    // Ignore media query / storage errors
  }
  return '3D';
};

const getInitialViewMode = (): ViewMode => {
  if (typeof window !== 'undefined') {
    const parsedRoute = parseAppRoute(
      window.location.pathname,
      window.location.search,
      window.location.hash
    );
    if (parsedRoute.viewMode) {
      return parsedRoute.viewMode;
    }
  }
  return getInitialPortfolioView();
};

const getInitialPanelOpen = (): boolean => {
  if (typeof window === 'undefined') return true;
  return window.innerWidth >= 900;
};

const INITIAL_WEBGL_SUPPORTED = isWebGLAvailable();
const RAW_INITIAL_PORTFOLIO_VIEW = getInitialPortfolioView();
const INITIAL_PORTFOLIO_VIEW: '3D' | '2D' =
  RAW_INITIAL_PORTFOLIO_VIEW === '3D' && !INITIAL_WEBGL_SUPPORTED
    ? '2D'
    : RAW_INITIAL_PORTFOLIO_VIEW;
const RAW_INITIAL_VIEW_MODE = getInitialViewMode();
const INITIAL_VIEW_MODE: ViewMode =
  RAW_INITIAL_VIEW_MODE === '3D' && !INITIAL_WEBGL_SUPPORTED
    ? '2D'
    : RAW_INITIAL_VIEW_MODE;

export const useSpaceStore = create<SpaceStoreState>((set) => ({
  activeSector: 0,
  flightProgress: 0,
  targetProgress: 0,
  warpVelocity: 0,
  isWarping: false,
  cameraCoords: { x: 0, y: 4, z: 48 },

  inspectionTarget: null,
  freeOrbit: false,
  cameraOffsetActive: false,
  hoveredTarget: null,
  panelOpen: getInitialPanelOpen(),
  hasInteracted: false,

  language: getInitialLanguage(),
  viewMode: INITIAL_VIEW_MODE,
  previousPortfolioView: INITIAL_PORTFOLIO_VIEW,
  qualityTier: 'high',
  fps: 60,
  bootProgress: INITIAL_WEBGL_SUPPORTED ? 0 : 100,
  bootComplete: !INITIAL_WEBGL_SUPPORTED,
  webglSupported: INITIAL_WEBGL_SUPPORTED,

  setActiveSector: (activeSector) => set({ activeSector }),
  setFlightTelemetry: (flightProgress, warpVelocity, cameraCoords, activeSector) =>
    set({ flightProgress, warpVelocity, cameraCoords, activeSector }),
  setTargetProgress: (targetProgress) =>
    set({ targetProgress: Math.max(0, Math.min(1, targetProgress)) }),
  setIsWarping: (isWarping) => set({ isWarping }),
  setInspectionTarget: (inspectionTarget) =>
    set({
      inspectionTarget,
      cameraOffsetActive: Boolean(inspectionTarget),
    }),
  setFreeOrbit: (freeOrbit) => set({ freeOrbit }),
  toggleFreeOrbit: () => set((s) => ({ freeOrbit: !s.freeOrbit })),
  setCameraOffsetActive: (cameraOffsetActive) => set({ cameraOffsetActive }),
  setHoveredTarget: (hoveredTarget) => set({ hoveredTarget }),
  setPanelOpen: (panelOpen) => set({ panelOpen }),
  togglePanelOpen: () => set((s) => ({ panelOpen: !s.panelOpen })),
  markInteracted: () => set((s) => (s.hasInteracted ? s : { hasInteracted: true })),
  setLanguage: (language, persist = true) => {
    if (persist) {
      persistLanguage(language);
    }
    set({ language });
  },
  toggleLanguage: () =>
    set((s) => {
      const next: Language = s.language === 'en' ? 'fa' : 'en';
      persistLanguage(next);
      return { language: next };
    }),
  setViewMode: (viewMode, persist = true) => {
    if (persist && (viewMode === '2D' || viewMode === '3D')) {
      try {
        localStorage.setItem('pv-view', viewMode);
      } catch {
        // Ignore storage write errors
      }
    }
    set((s) => ({
      viewMode,
      previousPortfolioView:
        viewMode === 'STORE' || viewMode === 'BLOG'
          ? s.previousPortfolioView
          : viewMode,
    }));
  },
  toggleViewMode: () =>
    set((s) => {
      const next: '3D' | '2D' = s.viewMode === '3D' ? '2D' : '3D';
      try {
        localStorage.setItem('pv-view', next);
      } catch {
        // Ignore storage write errors
      }
      return { viewMode: next, previousPortfolioView: next };
    }),
  openStoreView: () =>
    set((s) => {
      const prev: '3D' | '2D' =
        s.viewMode === 'STORE' || s.viewMode === 'BLOG'
          ? s.previousPortfolioView
          : s.viewMode;
      return {
        viewMode: 'STORE',
        previousPortfolioView: prev,
        inspectionTarget: null,
        hoveredTarget: null,
      };
    }),
  exitStoreView: (target) =>
    set((s) => {
      const resolved =
        target ?? (s.webglSupported ? s.previousPortfolioView : '2D');
      return {
        viewMode: resolved === '3D' && !s.webglSupported ? '2D' : resolved,
        previousPortfolioView:
          resolved === '3D' && !s.webglSupported ? '2D' : resolved,
      };
    }),
  openBlogView: () =>
    set((s) => {
      const prev: '3D' | '2D' =
        s.viewMode === 'STORE' || s.viewMode === 'BLOG'
          ? s.previousPortfolioView
          : s.viewMode;
      return {
        viewMode: 'BLOG',
        previousPortfolioView: prev,
        inspectionTarget: null,
        hoveredTarget: null,
      };
    }),
  exitBlogView: (target) =>
    set((s) => {
      const resolved =
        target ?? (s.webglSupported ? s.previousPortfolioView : '2D');
      return {
        viewMode: resolved === '3D' && !s.webglSupported ? '2D' : resolved,
        previousPortfolioView:
          resolved === '3D' && !s.webglSupported ? '2D' : resolved,
      };
    }),
  aiChatOpen: false,
  aiChatInitialPrompt: null,
  setAiChatOpen: (aiChatOpen) => set({ aiChatOpen }),
  toggleAiChatOpen: () => set((s) => ({ aiChatOpen: !s.aiChatOpen })),
  openAiChatWithPrompt: (prompt) =>
    set({
      aiChatOpen: true,
      aiChatInitialPrompt: prompt && prompt.trim() ? prompt.trim() : null,
    }),
  consumeAiChatInitialPrompt: () => set({ aiChatInitialPrompt: null }),
  setQualityTier: (qualityTier) => set({ qualityTier }),
  setFps: (fps) => set({ fps }),
  setBootProgress: (bootProgress) => set({ bootProgress }),
  setBootComplete: (bootComplete) => set({ bootComplete }),
  setWebglSupported: (webglSupported) => set({ webglSupported }),
}));
