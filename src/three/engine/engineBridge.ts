import type { SectorIndex } from '../../store/useSpaceStore';

export interface ScreenProjectionLike {
  x: number;
  y: number;
  visible: boolean;
}

/**
 * Lightweight zero-Three.js interface for the active 3D SpaceEngine.
 * Importing this bridge from HUD/UI components keeps Three.js (~1.3 MB)
 * strictly inside the lazy-loaded SpaceViewport chunk for instant initial paint.
 */
export interface SpaceEngineBridge {
  warpToSector: (sector: SectorIndex) => void;
  stepSector: (direction: -1 | 1) => void;
  resetView: () => void;
  showOverview: () => void;
  setVirtualMove: (forward: number, right: number, up: number) => void;
  nudgeZoom: (delta: number) => void;
  setPcbBackgroundIntensity: (intensity: number) => void;
  setStarfieldOpacity: (opacity: number) => void;
  setAutoOrbitSpeed: (speed: number) => void;
  projectWorldToScreen: (
    worldPosition: [number, number, number]
  ) => ScreenProjectionLike;
}

export const SECTOR_IDS: readonly SectorIndex[] = [0, 1, 2, 3, 4, 5] as const;

let activeSpaceEngine: SpaceEngineBridge | null = null;

export function setActiveSpaceEngine(engine: SpaceEngineBridge | null): void {
  activeSpaceEngine = engine;
}

export function getActiveSpaceEngine(): SpaceEngineBridge | null {
  return activeSpaceEngine;
}
