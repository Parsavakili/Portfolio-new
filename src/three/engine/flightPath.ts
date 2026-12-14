import * as THREE from 'three';
import type { SectorIndex } from '../../store/useSpaceStore';

export interface SectorWaypoint {
  id: SectorIndex;
  code: string;
  name: string;
  subtitle: string;
  t: number; // Normalized index [0..1]
  orbitRadius: number; // Dedicated orbital distance from Central Core (0, 0, 0)
  orbitSpeed: number; // Angular velocity (rad/s) around Central Core
  initialAngleDeg: number; // Starting orbital azimuth at t = 0
  elevationY: number;
  camDist: number;
  camLiftY: number;
  facingYaw: number; // Radian Y-rotation so local +Z faces radially outward from core (0,0,0)
  cameraPos: [number, number, number];
  lookAtPos: [number, number, number];
  anchorPos: [number, number, number];
}

export interface OrbitRingSpec {
  id: string;
  radius: number;
  speed: number;
  initialAngleDeg: number;
  elevationY: number;
  colorHex: number;
  opacity: number;
  tubeRadius: number;
}

/**
 * Legacy median orbital radius exported for compatibility.
 * Each sector & station now orbits the Central Core on its own dedicated ring.
 */
export const CORE_ORBIT_RADIUS = 39.5;

export const OVERVIEW_VIEW = {
  cameraPos: [0, 76, 138] as [number, number, number],
  lookAtPos: [0, 0, -4] as [number, number, number],
};

/**
 * Dedicated orbital parameters for the interactive Hardware & Projects Store Pavilion
 * orbiting in the closest inner ring around the Central Core.
 */
export const STORE_ORBIT_CONFIG: OrbitRingSpec = {
  id: 'store:hub',
  radius: 16.5,
  speed: 0.58,
  initialAngleDeg: -36,
  elevationY: 1.5,
  colorHex: 0x10b981,
  opacity: 0.34,
  tubeRadius: 0.075,
};

/**
 * Dedicated orbital parameters for the interactive Gemini AI Neural Observatory
 * orbiting cleanly between the Store Pavilion and Blog Observatory.
 */
export const AI_ORBIT_CONFIG: OrbitRingSpec = {
  id: 'ai:hub',
  radius: 25.5,
  speed: 0.36,
  initialAngleDeg: 18,
  elevationY: 2.3,
  colorHex: 0x06b6d4,
  opacity: 0.36,
  tubeRadius: 0.075,
};

/**
 * Dedicated orbital parameters for the interactive Blog, Cloud Media & Discussion
 * Observatory orbiting cleanly on its own luminous violet-cyan ring.
 */
export const BLOG_ORBIT_CONFIG: OrbitRingSpec = {
  id: 'blog:hub',
  radius: 34.5,
  speed: 0.24,
  initialAngleDeg: 68,
  elevationY: 2.0,
  colorHex: 0xa855f7,
  opacity: 0.34,
  tubeRadius: 0.075,
};

export interface ComputedOrbitalPose {
  angleRad: number;
  facingYaw: number;
  anchorPos: [number, number, number];
  lookAtPos: [number, number, number];
  cameraPos: [number, number, number];
}

export function computeOrbitalPoseAtTime(
  orbitRadius: number,
  orbitSpeed: number,
  initialAngleDeg: number,
  elevationY: number,
  camDist: number,
  camLiftY: number,
  orbitTimeSec: number
): ComputedOrbitalPose {
  const safeTime = Number.isFinite(orbitTimeSec) ? orbitTimeSec : 0;
  const angleRad = (initialAngleDeg * Math.PI) / 180 + safeTime * orbitSpeed;
  const sinA = Math.sin(angleRad);
  const cosA = Math.cos(angleRad);
  const ax = Number((sinA * orbitRadius).toFixed(4));
  const az = Number((cosA * orbitRadius).toFixed(4));
  const cx = Number((sinA * (orbitRadius + camDist)).toFixed(4));
  const cz = Number((cosA * (orbitRadius + camDist)).toFixed(4));
  const cy = Number((elevationY + camLiftY).toFixed(4));

  return {
    angleRad,
    facingYaw: angleRad,
    anchorPos: [ax, elevationY, az],
    lookAtPos: [ax, elevationY, az],
    cameraPos: [cx, cy, cz],
  };
}

function makeOrbitalSector(
  id: SectorIndex,
  code: string,
  name: string,
  subtitle: string,
  t: number,
  orbitRadius: number,
  orbitSpeed: number,
  initialAngleDeg: number,
  elevationY: number,
  camDist: number,
  camLiftY: number
): SectorWaypoint {
  const initialPose = computeOrbitalPoseAtTime(
    orbitRadius,
    orbitSpeed,
    initialAngleDeg,
    elevationY,
    camDist,
    camLiftY,
    0
  );

  return {
    id,
    code,
    name,
    subtitle,
    t,
    orbitRadius,
    orbitSpeed,
    initialAngleDeg,
    elevationY,
    camDist,
    camLiftY,
    facingYaw: initialPose.facingYaw,
    anchorPos: initialPose.anchorPos,
    lookAtPos: initialPose.lookAtPos,
    cameraPos: initialPose.cameraPos,
  };
}

/**
 * Keplerian-inspired Core-centric Solar System:
 * - Sector 00 (Parsa Vakili Identity Core) sits at the exact center (0, 0, 0).
 * - Store Pavilion & Sectors 01–05 each occupy their own distinct concentric orbital radius
 *   with unique angular speeds (inner rings orbit faster, outer rings glide majestically).
 * - Radii are spaced so adjacent sub-model clusters clear one another across all 360° of travel.
 */
export const SECTOR_WAYPOINTS: readonly SectorWaypoint[] = [
  {
    id: 0,
    code: 'CORE 00',
    name: 'PARSA VAKILI CORE',
    subtitle: 'Central Identity Core & Orbital Command Hub',
    t: 0.0,
    orbitRadius: 0,
    orbitSpeed: 0,
    initialAngleDeg: 0,
    elevationY: 0,
    camDist: 72,
    camLiftY: 32,
    facingYaw: 0,
    cameraPos: [0, 32, 72],
    lookAtPos: [0, 0, -2],
    anchorPos: [0, 0, 0],
  },
  makeOrbitalSector(
    1,
    'ORBIT 01',
    'EXPERIENCE',
    'CROUSE R&D, Maintenance, Metable, IUST TA & FardAmaan',
    0.2,
    53.0,
    0.108,
    -104,
    1.2,
    24.0,
    6.0
  ),
  makeOrbitalSector(
    2,
    'ORBIT 02',
    'PROJECTS',
    'Six Bespoke 3D Hardware, Automotive & AI Creations',
    0.4,
    76.0,
    0.051,
    -152,
    1.0,
    26.0,
    6.4
  ),
  makeOrbitalSector(
    3,
    'ORBIT 03',
    'SKILLS & EDU',
    '4 Skill & Academic Planets with Orbiting Capability Moons',
    0.6,
    89.0,
    0.035,
    168,
    -0.4,
    28.5,
    6.8
  ),
  makeOrbitalSector(
    4,
    'ORBIT 04',
    'CREDENTIALS',
    'Certifications, IUST Workshops & Manager Endorsement',
    0.8,
    64.0,
    0.074,
    136,
    1.2,
    22.5,
    5.4
  ),
  makeOrbitalSector(
    5,
    'ORBIT 05',
    'CONTACT',
    'Direct Contact Telephone & Communication Channels',
    1.0,
    43.5,
    0.16,
    112,
    1.8,
    21.5,
    5.6
  ),
] as const;

export const SYSTEM_ORBIT_RINGS: readonly OrbitRingSpec[] = [
  STORE_ORBIT_CONFIG,
  AI_ORBIT_CONFIG,
  BLOG_ORBIT_CONFIG,
  {
    id: 'sector:5',
    radius: SECTOR_WAYPOINTS[5].orbitRadius,
    speed: SECTOR_WAYPOINTS[5].orbitSpeed,
    initialAngleDeg: SECTOR_WAYPOINTS[5].initialAngleDeg,
    elevationY: SECTOR_WAYPOINTS[5].elevationY,
    colorHex: 0x38bdf8,
    opacity: 0.28,
    tubeRadius: 0.065,
  },
  {
    id: 'sector:1',
    radius: SECTOR_WAYPOINTS[1].orbitRadius,
    speed: SECTOR_WAYPOINTS[1].orbitSpeed,
    initialAngleDeg: SECTOR_WAYPOINTS[1].initialAngleDeg,
    elevationY: SECTOR_WAYPOINTS[1].elevationY,
    colorHex: 0x22d3ee,
    opacity: 0.26,
    tubeRadius: 0.075,
  },
  {
    id: 'sector:4',
    radius: SECTOR_WAYPOINTS[4].orbitRadius,
    speed: SECTOR_WAYPOINTS[4].orbitSpeed,
    initialAngleDeg: SECTOR_WAYPOINTS[4].initialAngleDeg,
    elevationY: SECTOR_WAYPOINTS[4].elevationY,
    colorHex: 0xf59e0b,
    opacity: 0.24,
    tubeRadius: 0.075,
  },
  {
    id: 'sector:2',
    radius: SECTOR_WAYPOINTS[2].orbitRadius,
    speed: SECTOR_WAYPOINTS[2].orbitSpeed,
    initialAngleDeg: SECTOR_WAYPOINTS[2].initialAngleDeg,
    elevationY: SECTOR_WAYPOINTS[2].elevationY,
    colorHex: 0x22d3ee,
    opacity: 0.24,
    tubeRadius: 0.085,
  },
  {
    id: 'sector:3',
    radius: SECTOR_WAYPOINTS[3].orbitRadius,
    speed: SECTOR_WAYPOINTS[3].orbitSpeed,
    initialAngleDeg: SECTOR_WAYPOINTS[3].initialAngleDeg,
    elevationY: SECTOR_WAYPOINTS[3].elevationY,
    colorHex: 0xa78bfa,
    opacity: 0.22,
    tubeRadius: 0.09,
  },
] as const;

export function getSectorWaypointAtTime(
  sector: SectorIndex,
  orbitTimeSec: number
): SectorWaypoint {
  const base = SECTOR_WAYPOINTS[sector];
  if (sector === 0 || base.orbitRadius <= 0 || base.orbitSpeed === 0) {
    return base;
  }
  const pose = computeOrbitalPoseAtTime(
    base.orbitRadius,
    base.orbitSpeed,
    base.initialAngleDeg,
    base.elevationY,
    base.camDist,
    base.camLiftY,
    orbitTimeSec
  );
  return {
    ...base,
    facingYaw: pose.facingYaw,
    anchorPos: pose.anchorPos,
    lookAtPos: pose.lookAtPos,
    cameraPos: pose.cameraPos,
  };
}

export function getStoreOrbitAngle(orbitTimeSec: number): number {
  const safeTime = Number.isFinite(orbitTimeSec) ? orbitTimeSec : 0;
  return (STORE_ORBIT_CONFIG.initialAngleDeg * Math.PI) / 180 + safeTime * STORE_ORBIT_CONFIG.speed;
}

export function getAiOrbitAngle(orbitTimeSec: number): number {
  const safeTime = Number.isFinite(orbitTimeSec) ? orbitTimeSec : 0;
  return (AI_ORBIT_CONFIG.initialAngleDeg * Math.PI) / 180 + safeTime * AI_ORBIT_CONFIG.speed;
}

export function getBlogOrbitAngle(orbitTimeSec: number): number {
  const safeTime = Number.isFinite(orbitTimeSec) ? orbitTimeSec : 0;
  return (BLOG_ORBIT_CONFIG.initialAngleDeg * Math.PI) / 180 + safeTime * BLOG_ORBIT_CONFIG.speed;
}

/**
 * Updates a cosmic sector's root Three.js group transform to its exact orbital position
 * and outward-facing rotation at `orbitTimeSec`.
 */
export function syncSectorGroupOrbit(
  sector: SectorIndex,
  orbitTimeSec: number,
  group: THREE.Object3D
): SectorWaypoint {
  const wp = getSectorWaypointAtTime(sector, orbitTimeSec);
  group.position.set(wp.anchorPos[0], wp.anchorPos[1], wp.anchorPos[2]);
  group.rotation.y = wp.facingYaw;
  return wp;
}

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
