import * as THREE from 'three';
import type { SectorIndex } from '../../store/useSpaceStore';

export interface SectorWaypoint {
  id: SectorIndex;
  code: string;
  name: string;
  subtitle: string;
  t: number; // Normalized index [0..1]
  facingYaw: number; // Radian Y-rotation so local +Z faces radially outward from core (0,0,0)
  cameraPos: [number, number, number];
  lookAtPos: [number, number, number];
  anchorPos: [number, number, number];
}

export const CORE_ORBIT_RADIUS = 32;

export const OVERVIEW_VIEW = {
  cameraPos: [0, 38, 56] as [number, number, number],
  lookAtPos: [0, 0, -2] as [number, number, number],
};

function makeOrbitalSector(
  id: SectorIndex,
  code: string,
  name: string,
  subtitle: string,
  t: number,
  angleDeg: number,
  elevationY: number,
  camDist: number,
  camLiftY: number
): SectorWaypoint {
  const rad = (angleDeg * Math.PI) / 180;
  const sinA = Math.sin(rad);
  const cosA = Math.cos(rad);
  const ax = Number((sinA * CORE_ORBIT_RADIUS).toFixed(2));
  const az = Number((cosA * CORE_ORBIT_RADIUS).toFixed(2));
  const cx = Number((sinA * (CORE_ORBIT_RADIUS + camDist)).toFixed(2));
  const cz = Number((cosA * (CORE_ORBIT_RADIUS + camDist)).toFixed(2));

  return {
    id,
    code,
    name,
    subtitle,
    t,
    facingYaw: rad,
    anchorPos: [ax, elevationY, az],
    lookAtPos: [ax, elevationY, az],
    cameraPos: [cx, Number((elevationY + camLiftY).toFixed(2)), cz],
  };
}

/**
 * Core-centric orbital system:
 * Sector 00 (Parsa Vakili Identity Core) sits at the exact center (0, 0, 0).
 * Sectors 01–05 orbit symmetrically around him at radius R = 32 (every ~72°),
 * each facing radially outward so orbiting and navigating around the core feels effortless.
 */
export const SECTOR_WAYPOINTS: readonly SectorWaypoint[] = [
  {
    id: 0,
    code: 'CORE 00',
    name: 'PARSA VAKILI CORE',
    subtitle: 'Central Identity Core & Orbital Command Hub',
    t: 0.0,
    facingYaw: 0,
    cameraPos: [0, 8.2, 24.5],
    lookAtPos: [0, 0.2, 0],
    anchorPos: [0, 0, 0],
  },
  makeOrbitalSector(
    1,
    'ORBIT 01',
    'EXPERIENCE',
    'CROUSE R&D, Maintenance, Metable, IUST TA & FardAmaan',
    0.2,
    -68,
    1.2,
    23.5,
    5.8
  ),
  makeOrbitalSector(
    2,
    'ORBIT 02',
    'PROJECTS',
    'Six Bespoke 3D Hardware, Automotive & AI Creations',
    0.4,
    68,
    1.0,
    25.0,
    6.2
  ),
  makeOrbitalSector(
    3,
    'ORBIT 03',
    'SKILLS & EDU',
    '4 Skill & Academic Planets with Orbiting Capability Moons',
    0.6,
    138,
    -0.5,
    27.5,
    6.4
  ),
  makeOrbitalSector(
    4,
    'ORBIT 04',
    'CREDENTIALS',
    'Certifications, IUST Workshops & Manager Endorsement',
    0.8,
    -138,
    1.2,
    22.0,
    5.2
  ),
  makeOrbitalSector(
    5,
    'ORBIT 05',
    'CONTACT',
    'Deep-Space Parabolic Comms Dish & Direct Uplink',
    1.0,
    180,
    2.2,
    21.0,
    5.6
  ),
] as const;

/**
 * Transforms a sector-local [x, y, z] point into exact world space,
 * respecting the sector's anchor position and outward-facing Y rotation.
 */
export function localToSectorWorld(
  anchor: [number, number, number],
  facingYaw: number,
  local: [number, number, number]
): [number, number, number] {
  const c = Math.cos(facingYaw);
  const s = Math.sin(facingYaw);
  const wx = anchor[0] + local[0] * c + local[2] * s;
  const wy = anchor[1] + local[1];
  const wz = anchor[2] - local[0] * s + local[2] * c;
  return [wx, wy, wz];
}

/**
 * Rotates a local camera inspectOffset [ox, oy, oz] by the sector's facingYaw
 * so clicking any 3D model always frames it cleanly from the front/outward side.
 */
export function rotateOffsetY(
  offset: [number, number, number],
  facingYaw: number
): [number, number, number] {
  const c = Math.cos(facingYaw);
  const s = Math.sin(facingYaw);
  return [offset[0] * c + offset[2] * s, offset[1], -offset[0] * s + offset[2] * c];
}

export function getSectorWaypoint(sector: SectorIndex): SectorWaypoint {
  return SECTOR_WAYPOINTS[sector];
}

export function getNearestSector(t: number): SectorIndex {
  const clamped = THREE.MathUtils.clamp(t, 0, 1);
  let bestId: SectorIndex = 0;
  let bestDist = Infinity;

  for (let i = 0; i < SECTOR_WAYPOINTS.length; i++) {
    const wp = SECTOR_WAYPOINTS[i];
    const dist = Math.abs(clamped - wp.t);
    if (dist < bestDist) {
      bestDist = dist;
      bestId = wp.id;
    }
  }
  return bestId;
}
