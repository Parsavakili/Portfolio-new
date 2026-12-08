import { create } from 'zustand';

export type SectorIndex = 0 | 1 | 2 | 3 | 4 | 5;
export type ViewMode = '3D' | '2D' | 'STORE';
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
    | 'store';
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
  audioEnabled: boolean;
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
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  setViewMode: (mode: ViewMode) => void;
  toggleViewMode: () => void;
  openStoreView: () => void;
  exitStoreView: (target?: '3D' | '2D') => void;
  setQualityTier: (tier: QualityTier) => void;
  setFps: (fps: number) => void;
  setAudioEnabled: (enabled: boolean) => void;
  toggleAudio: () => void;
  setBootProgress: (progress: number) => void;
  setBootComplete: (complete: boolean) => void;
  setWebglSupported: (webglSupported: boolean) => void;
}

const getInitialLanguage = (): Language => {
  if (typeof window === 'undefined') return 'en';
  try {
    return localStorage.getItem('pv-lang') === 'fa' ? 'fa' : 'en';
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
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return '2D';
    }
  } catch {
    // Ignore media query errors
  }
  return '3D';
};

const getInitialViewMode = (): ViewMode => {
  if (typeof window !== 'undefined') {
    const hash = window.location.hash.toLowerCase();
    if (hash === '#store' || hash === '#shop' || hash === '#/store' || hash === '#/shop') {
      return 'STORE';
    }
  }
  return getInitialPortfolioView();
};

const getInitialPanelOpen = (): boolean => {
  if (typeof window === 'undefined') return true;
  return window.innerWidth >= 900;
};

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
  viewMode: getInitialViewMode(),
  previousPortfolioView: getInitialPortfolioView(),
  qualityTier: 'high',
  fps: 60,
  audioEnabled: false,
  bootProgress: 0,
  bootComplete: false,
  webglSupported: true,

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
  setLanguage: (language) => {
    persistLanguage(language);
    set({ language });
  },
  toggleLanguage: () =>
    set((s) => {
      const next: Language = s.language === 'en' ? 'fa' : 'en';
      persistLanguage(next);
      return { language: next };
    }),
  setViewMode: (viewMode) =>
    set((s) => ({
      viewMode,
      previousPortfolioView:
        viewMode === 'STORE'
          ? s.previousPortfolioView
          : viewMode,
    })),
  toggleViewMode: () =>
    set((s) => {
      const next: '3D' | '2D' = s.viewMode === '3D' ? '2D' : '3D';
      return { viewMode: next, previousPortfolioView: next };
    }),
  openStoreView: () =>
    set((s) => {
      const prev: '3D' | '2D' =
        s.viewMode === 'STORE' ? s.previousPortfolioView : s.viewMode;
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
  setQualityTier: (qualityTier) => set({ qualityTier }),
  setFps: (fps) => set({ fps }),
  setAudioEnabled: (audioEnabled) => set({ audioEnabled }),
  toggleAudio: () => set((s) => ({ audioEnabled: !s.audioEnabled })),
  setBootProgress: (bootProgress) => set({ bootProgress }),
  setBootComplete: (bootComplete) => set({ bootComplete }),
  setWebglSupported: (webglSupported) => set({ webglSupported }),
}));
