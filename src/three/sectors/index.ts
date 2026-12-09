import type { SectorIndex } from '../../store/useSpaceStore';
import type { CosmicSectorModule, SpaceEngine } from '../engine/SpaceEngine';
import { createSector00CommandOrbit } from './Sector00CommandOrbit';

type SectorLoader = {
  id: SectorIndex;
  load: () => Promise<(engine: SpaceEngine) => CosmicSectorModule>;
};

const LAZY_SECTOR_LOADERS: SectorLoader[] = [
  {
    id: 1,
    load: () =>
      import('./Sector01MissionChronicle').then(
        (m) => m.createSector01MissionChronicle
      ),
  },
  {
    id: 2,
    load: () =>
      import('./Sector02ProjectConstellation').then(
        (m) => m.createSector02ProjectConstellation
      ),
  },
  {
    id: 3,
    load: () =>
      import('./Sector03TelemetryMatrix').then(
        (m) => m.createSector03TelemetryMatrix
      ),
  },
  {
    id: 4,
    load: () =>
      import('./Sector04ArchiveMonoliths').then(
        (m) => m.createSector04ArchiveMonoliths
      ),
  },
  {
    id: 5,
    load: () =>
      import('./Sector05SubspaceComms').then(
        (m) => m.createSector05SubspaceComms
      ),
  },
];

/**
 * Progressively mounts all 6 cosmic sectors without blocking the main thread:
 * - Sector 00 mounts immediately so Frame 1 renders the hero 3D core with zero lag.
 * - Sectors 01..05 code-split and hydrate one-per-tick in staggered idle frames,
 *   keeping the initial 3D bundle small and preventing startup freezes.
 */
export function mountCosmicSectors(engine: SpaceEngine): () => void {
  let cancelled = false;
  const unregisters: Array<() => void> = [];
  const timerIds: number[] = [];

  // 1. Mount Sector 00 immediately for instant first frame
  unregisters.push(engine.registerSector(createSector00CommandOrbit(engine)));

  // 2. Code-split & hydrate Sectors 01..05 progressively across subsequent frames
  const scheduleRest = (index: number) => {
    if (cancelled || index >= LAZY_SECTOR_LOADERS.length) return;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const entry = LAZY_SECTOR_LOADERS[index];
      void entry
        .load()
        .then((build) => {
          if (cancelled) return;
          try {
            unregisters.push(engine.registerSector(build(engine)));
          } catch {
            // Ignore if engine was disposed mid-hydration
          }
          scheduleRest(index + 1);
        })
        .catch(() => {
          // Continue hydrating remaining sectors if one chunk failed transiently
          scheduleRest(index + 1);
        });
    }, 35);
    timerIds.push(timer);
  };

  scheduleRest(0);

  return () => {
    cancelled = true;
    timerIds.forEach((id) => window.clearTimeout(id));
    unregisters.forEach((fn) => fn());
  };
}
