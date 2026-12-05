import * as THREE from 'three';
import type { SectorIndex } from '../../store/useSpaceStore';

export interface SectorWaypoint {
  id: SectorIndex;
  code: string;
  name: string;
  subtitle: string;
  t: number; // Normalized spline parameter [0..1]
  cameraPos: [number, number, number];
  lookAtPos: [number, number, number];
  anchorPos: [number, number, number];
}

export const SINGULARITY_POSITION: [number, number, number] = [26, 16, -315];
export const SINGULARITY_SCALE = 24;

export const SECTOR_WAYPOINTS: readonly SectorWaypoint[] = [
  {
    id: 0,
    code: 'SECTOR 00',
    name: 'COMMAND ORBIT',
    subtitle: 'Orbital Hardware Core & Identity Telemetry',
    t: 0.0,
    cameraPos: [0, 4, 48],
    lookAtPos: [0, 0, 26],
    anchorPos: [0, 0, 26],
  },
  {
    id: 1,
    code: 'SECTOR 01',
    name: 'MISSION CHRONICLE',
    subtitle: 'CROUSE R&D Satellite & IUST Academic Array',
    t: 0.2,
    cameraPos: [-18, 12, 17],
    lookAtPos: [-10, 4, -22],
    anchorPos: [-10, 4, -22],
  },
  {
    id: 2,
    code: 'SECTOR 02',
    name: 'PROJECT CONSTELLATION',
    subtitle: 'Six Deployed Hardware & Embedded Probes',
    t: 0.4,
    cameraPos: [18, 2, -30],
    lookAtPos: [8, -2, -74],
    anchorPos: [8, -2, -74],
  },
  {
    id: 3,
    code: 'SECTOR 03',
    name: 'CORE TELEMETRY & NEURAL MATRIX',
    subtitle: 'Orbital Hardware / Firmware / Software Skill Rings',
    t: 0.6,
    cameraPos: [-26, -12, -98],
    lookAtPos: [-6, -8, -128],
    anchorPos: [-6, -8, -128],
  },
  {
    id: 4,
    code: 'SECTOR 04',
    name: 'ARCHIVE MONOLITHS',
    subtitle: 'Certifications, Workshops & Endorsement Beacons',
    t: 0.8,
    cameraPos: [24, 12, -152],
    lookAtPos: [6, 8, -180],
    anchorPos: [6, 8, -180],
  },
  {
    id: 5,
    code: 'SECTOR 05',
    name: 'SUBSPACE COMMS ARRAY',
    subtitle: 'Deep-Space Transceiver & Direct Uplink',
    t: 1.0,
    cameraPos: [0, 6, -206],
    lookAtPos: [0, 4, -234],
    anchorPos: [0, 4, -234],
  },
] as const;

export interface FlightCurves {
  cameraCurve: THREE.CatmullRomCurve3;
  lookAtCurve: THREE.CatmullRomCurve3;
}

export function createFlightCurves(): FlightCurves {
  const cameraPoints = SECTOR_WAYPOINTS.map(
    (wp) => new THREE.Vector3(wp.cameraPos[0], wp.cameraPos[1], wp.cameraPos[2])
  );
  const lookAtPoints = SECTOR_WAYPOINTS.map(
    (wp) => new THREE.Vector3(wp.lookAtPos[0], wp.lookAtPos[1], wp.lookAtPos[2])
  );

  // Centripetal Catmull-Rom guarantees zero loops or cusps across uneven chord lengths
  const cameraCurve = new THREE.CatmullRomCurve3(cameraPoints, false, 'centripetal', 0.5);
  const lookAtCurve = new THREE.CatmullRomCurve3(lookAtPoints, false, 'centripetal', 0.5);

  return { cameraCurve, lookAtCurve };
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
