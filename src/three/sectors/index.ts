import type { SectorIndex } from '../../store/useSpaceStore';
import type { CosmicSectorModule, SpaceEngine } from '../engine/SpaceEngine';
import { createSector00CommandOrbit } from './Sector00CommandOrbit';
import { createSector01MissionChronicle } from './Sector01MissionChronicle';
import { createSector02ProjectConstellation } from './Sector02ProjectConstellation';
import { createSector03TelemetryMatrix } from './Sector03TelemetryMatrix';
import { createSector04ArchiveMonoliths } from './Sector04ArchiveMonoliths';
import { createSector05SubspaceComms } from './Sector05SubspaceComms';

const SECTOR_FACTORIES: Array<{
  id: SectorIndex;
  build: (engine: SpaceEngine) => CosmicSectorModule;
}> = [
  { id: 0, build: createSector00CommandOrbit },
  { id: 1, build: createSector01MissionChronicle },
  { id: 2, build: createSector02ProjectConstellation },
  { id: 3, build: createSector03TelemetryMatrix },
  { id: 4, build: createSector04ArchiveMonoliths },
  { id: 5, build: createSector05SubspaceComms },
];

/**
 * Progressively mounts all 6 cosmic sectors without blocking the main thread:
 * - Sector 00 mounts immediately so Frame 1 renders the hero 3D core with zero lag.
 * - Sectors 01..05 hydrate one-per-tick in staggered idle frames (~45ms apart),
 *   preventing mobile Safari/Android startup freezes and memory spikes.
 */
export function mountCosmicSectors(engine: SpaceEngine): () => void {
  let cancelled = false;
  const unregisters: Array<() => void> = [];
  const timerIds: number[] = [];

  // 1. Mount Sector 00 immediately for instant first frame
  unregisters.push(engine.registerSector(SECTOR_FACTORIES[0].build(engine)));

  // 2. Hydrate Sectors 01..05 progressively across subsequent frames
  const scheduleRest = (index: number) => {
    if (cancelled || index >= SECTOR_FACTORIES.length) return;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      try {
        unregisters.push(engine.registerSector(SECTOR_FACTORIES[index].build(engine)));
      } catch {
        // Ignore if engine was disposed mid-hydration
      }
      scheduleRest(index + 1);
    }, 45);
    timerIds.push(timer);
  };

  scheduleRest(1);

  return () => {
    cancelled = true;
    timerIds.forEach((id) => window.clearTimeout(id));
    unregisters.forEach((fn) => fn());
  };
}
