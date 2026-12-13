import * as THREE from 'three';
import { makeBuiltInItemId } from '../../cms/cmsTypes';
import { EXPERIENCES } from '../../data/portfolio';
import { useSiteSettingsStore } from '../../store/useSiteSettingsStore';
import { createPcbBoardModel } from '../electronicComponents';
import {
  attachSubjectPedestal,
  createAcademyCapModel,
  createAutomotiveCarModel,
  createOscilloscopeModel,
  createServerRackModel,
  type SubjectModelBundle,
} from '../subjectModels';
import {
  getSectorWaypoint,
  localToSectorWorld,
  rotateOffsetY,
  syncSectorGroupOrbit,
} from '../engine/flightPath';
import type { CosmicSectorModule, SpaceEngine } from '../engine/SpaceEngine';

interface ChronicleNode {
  cmsId: string;
  pivot: THREE.Group;
  ringMat: THREE.MeshBasicMaterial;
  animateModel?: (elapsed: number, hover: number) => void;
  baseY: number;
  phase: number;
  hoverTarget: number;
  hoverValue: number;
}

/**
 * SECTOR 01 — EXPERIENCE ORBIT (Orbiting around Parsa Vakili Core)
 * Five bespoke 3D engineering models linked along a curved arc facing outward:
 * 1. CROUSE Infotainment R&D → Automotive Infotainment Car
 * 2. CROUSE Maintenance Dept → Digital Oscilloscope & Diagnostics Bench
 * 3. Metable Electronic Engineer → Multi-Layer Altium PCB Board
 * 4. IUST Teaching Assistant → Academic Mortarboard Cap + Textbook + 7 Course Stars
 * 5. FardAmaan Back-End Developer → Server Rack & SQL Database Stack
 */
export function createSector01MissionChronicle(engine: SpaceEngine): CosmicSectorModule {
  const wp = getSectorWaypoint(1);
  const group = new THREE.Group();
  group.position.set(wp.anchorPos[0], wp.anchorPos[1], wp.anchorPos[2]);
  group.rotation.y = wp.facingYaw;

  const disposables: Array<{ dispose: () => void }> = [];
  const unregisterFns: Array<() => void> = [];
  const nodes: ChronicleNode[] = [];

  // Compact curved orbital arc for all 5 EXPERIENCES (faces local +Z = radially outward)
  const localCoords: Array<[number, number, number]> = [
    [-7.6, 1.5, -1.6], // CROUSE Infotainment R&D
    [-3.9, -1.4, 1.5], // CROUSE Tech & Maintenance
    [0.0, 2.0, 2.2], // Metable Electronic Engineer
    [4.0, -1.2, 1.3], // IUST Teaching Assistant (7 courses)
    [7.6, 1.4, -1.8], // FardAmaan Back-End Developer
  ];

  // Illuminated spline linking all 5 career milestones
  const arcPts = localCoords.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const arcCurve = new THREE.CatmullRomCurve3(arcPts, false, 'centripetal');
  const arcGeo = new THREE.TubeGeometry(arcCurve, 72, 0.045, 8, false);
  const arcMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.2,
    roughness: 0.25,
    metalness: 0.8,
  });
  group.add(new THREE.Mesh(arcGeo, arcMat));
  disposables.push(arcGeo, arcMat);

  EXPERIENCES.forEach((exp, idx) => {
    const localPos = localCoords[idx] ?? ([idx * 3.2 - 6.4, 0, 0] as [number, number, number]);
    const [lx, ly, lz] = localPos;
    const pivot = new THREE.Group();
    pivot.position.set(lx, ly, lz);
    group.add(pivot);

    let accentHex = 0x22d3ee;
    let secondaryHex = 0x10b981;
    let animateModel: ((elapsed: number, hover: number) => void) | undefined;

    if (exp.id === 'crouse-rd') {
      const car: SubjectModelBundle = createAutomotiveCarModel({
        paintHex: 0x1e3a5f,
        accentHex: 0xf59e0b,
        includeUsbCanProbe: false,
      });
      car.group.scale.setScalar(0.92);
      pivot.add(car.group);
      disposables.push(...car.disposables);
      animateModel = car.animate;
      accentHex = 0x22d3ee;
      secondaryHex = 0xf59e0b;
    } else if (exp.id === 'crouse-maint') {
      const scope = createOscilloscopeModel(engine.renderer);
      scope.group.scale.setScalar(0.9);
      pivot.add(scope.group);
      disposables.push(...scope.disposables);
      accentHex = 0xf59e0b;
      secondaryHex = 0x22d3ee;
    } else if (exp.id === 'metable') {
      const pcb = createPcbBoardModel(engine.renderer);
      pcb.group.scale.setScalar(1.05);
      pcb.group.rotation.x = 0.35;
      pivot.add(pcb.group);
      disposables.push(...pcb.disposables);
      accentHex = 0x10b981;
      secondaryHex = 0x22d3ee;
    } else if (exp.id === 'iust-ta') {
      const academy = createAcademyCapModel(exp.taCourses?.length ?? 7);
      academy.group.scale.setScalar(1.0);
      pivot.add(academy.group);
      disposables.push(...academy.disposables);
      animateModel = academy.animate;
      accentHex = 0x22d3ee;
      secondaryHex = 0xf59e0b;
    } else {
      const server = createServerRackModel();
      server.group.scale.setScalar(0.94);
      pivot.add(server.group);
      disposables.push(...server.disposables);
      animateModel = server.animate;
      accentHex = 0x22d3ee;
      secondaryHex = 0x10b981;
    }

    const pedestal = attachSubjectPedestal(pivot, 1.95, accentHex, secondaryHex);
    disposables.push(...pedestal.disposables);

    const node: ChronicleNode = {
      cmsId: makeBuiltInItemId('experience', exp.id),
      pivot,
      ringMat: pedestal.ringMat,
      animateModel,
      baseY: ly,
      phase: idx * 1.25,
      hoverTarget: 0,
      hoverValue: 0,
    };
    nodes.push(node);

    unregisterFns.push(
      engine.registerInteractive(
        pivot,
        {
          id: `exp:${exp.id}`,
          kind: 'experience',
          sector: 1,
          label: `${exp.company} — ${exp.role}`,
          subtitle: exp.duration,
          worldPosition: localToSectorWorld(wp.anchorPos, wp.facingYaw, localPos),
          inspectOffset: rotateOffsetY([0, 1.8, 10.6], wp.facingYaw),
        },
        {
          onHover: (hovered) => {
            node.hoverTarget = hovered ? 1 : 0;
          },
        }
      )
    );
  });

  return {
    id: 1,
    group,
    update: (dt, elapsed, _warp, orbitTime = elapsed) => {
      syncSectorGroupOrbit(1, orbitTime, group);
      const storeState = useSiteSettingsStore.getState();
      const cmsMap = storeState.cmsItemsMap;
      const isAdmin = storeState.isAdmin;

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const cmsOverride = cmsMap[n.cmsId];
        const isHidden =
          Boolean(cmsOverride?.deleted) ||
          Boolean(cmsOverride && !cmsOverride.isPublic && !isAdmin);
        n.pivot.visible = !isHidden;
        if (isHidden) continue;

        n.hoverValue = THREE.MathUtils.damp(n.hoverValue, n.hoverTarget, 7, dt);
        n.ringMat.opacity = 0.35 + n.hoverValue * 0.55;
        n.pivot.position.y = n.baseY + Math.sin(elapsed * 0.9 + n.phase) * 0.24;
        n.pivot.rotation.y = elapsed * (0.24 + i * 0.03);
        n.pivot.scale.setScalar(1 + n.hoverValue * 0.12);
        n.animateModel?.(elapsed, n.hoverValue);
      }
    },
    dispose: () => {
      unregisterFns.forEach((fn) => fn());
      disposables.forEach((d) => d.dispose());
    },
  };
}
