import type { SiteSettings } from '../../store/useSiteSettingsStore';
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
  setGlowIntensity: (intensity: number) => void;
  setPlanetOrbitSpeed: (speed: number) => void;
  setSceneExposure: (exposure: number) => void;
  setFogDensityScale: (scale: number) => void;
  setSpaceBgColor: (hex: string) => void;
  setStarDensityScale: (scale: number) => void;
  setCameraFov: (fov: number) => void;
  setEnableWheelSectorNav: (enabled: boolean) => void;
  setPreferredQualityTier: (tier: 'auto' | 'high' | 'medium' | 'low') => void;
  projectWorldToScreen: (
    worldPosition: [number, number, number]
  ) => ScreenProjectionLike;
}

export const SECTOR_IDS: readonly SectorIndex[] = [0, 1, 2, 3, 4, 5] as const;

export function isSectorEnabled(
  sector: SectorIndex,
  settings: Pick<
    SiteSettings,
    | 'showExperience'
    | 'showProjects'
    | 'showSkillsEdu'
    | 'showCertifications'
    | 'showWorkshops'
    | 'showTestimonials'
    | 'showContact'
  >
): boolean {
  if (sector === 1) return settings.showExperience;
  if (sector === 2) return settings.showProjects;
  if (sector === 3) return settings.showSkillsEdu;
  if (sector === 4) {
    return (
      settings.showCertifications ||
      settings.showWorkshops ||
      settings.showTestimonials
    );
  }
  if (sector === 5) return settings.showContact;
  return true;
}

/** Section id ↔ 3D sector mapping (sector 0 is the identity core, always first). */
const SECTION_TO_SECTOR: Record<string, SectorIndex> = {
  experience: 1,
  projects: 2,
  skillsEdu: 3,
  certifications: 4,
  workshops: 4,
  testimonials: 4,
  contact: 5,
};

/**
 * Sector visiting order derived from the admin's section order.
 * Sector 4 covers certifications/workshops/testimonials, so it is placed at the
 * first position any of those sections appears in. Sector 0 (identity core) is
 * always first and unknown sections are ignored.
 */
export function getSectorOrder(
  settings: Pick<SiteSettings, 'sectionOrder'>
): SectorIndex[] {
  const order: SectorIndex[] = [0];
  for (const sectionId of settings.sectionOrder) {
    const sector = SECTION_TO_SECTOR[sectionId];
    if (sector === undefined) continue;
    if (order.includes(sector)) continue;
    order.push(sector);
  }
  // Any sector the admin did not mention must still be reachable.
  SECTOR_IDS.forEach((id) => {
    if (!order.includes(id)) order.push(id);
  });
  return order;
}

export function getVisibleSectorIds(
  settings: Pick<
    SiteSettings,
    | 'showExperience'
    | 'showProjects'
    | 'showSkillsEdu'
    | 'showCertifications'
    | 'showWorkshops'
    | 'showTestimonials'
    | 'showContact'
    | 'sectionOrder'
  >
): SectorIndex[] {
  const visible = new Set(
    SECTOR_IDS.filter((id) => isSectorEnabled(id, settings))
  );
  return getSectorOrder(settings).filter((id) => visible.has(id));
}

let activeSpaceEngine: SpaceEngineBridge | null = null;

export function setActiveSpaceEngine(engine: SpaceEngineBridge | null): void {
  activeSpaceEngine = engine;
}

export function getActiveSpaceEngine(): SpaceEngineBridge | null {
  return activeSpaceEngine;
}
