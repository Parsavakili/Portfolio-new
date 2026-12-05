import * as THREE from 'three';
import { EXPERIENCES } from '../../data/portfolio';
import {
  attachOrbitalTelemetryRig,
  createLedModel,
  createMicrocontrollerModel,
  createMosfetModel,
  createPcbBoardModel,
  createSolarWingArray,
} from '../electronicComponents';
import { createHologramMaterial } from '../shaders/hologramShader';
import { getSectorWaypoint } from '../engine/flightPath';
import type { CosmicSectorModule, SpaceEngine } from '../engine/SpaceEngine';

interface ChronicleNode {
  pivot: THREE.Group;
  holoMat: THREE.ShaderMaterial;
  baseY: number;
  phase: number;
  hoverTarget: number;
  hoverValue: number;
}

/**
 * SECTOR 01 — MISSION CHRONICLE (-10, 4, -22)
 * Five zero-gravity orbital stations linked along an illuminated transfer arc,
 * representing every real career role from `EXPERIENCES` (including the 7-node
 * IUST Teaching Assistant Academic Orbital Array).
 */
export function createSector01MissionChronicle(engine: SpaceEngine): CosmicSectorModule {
  const wp = getSectorWaypoint(1);
  const group = new THREE.Group();
  group.position.set(wp.anchorPos[0], wp.anchorPos[1], wp.anchorPos[2]);

  const disposables: Array<{ dispose: () => void }> = [];
  const unregisterFns: Array<() => void> = [];
  const nodes: ChronicleNode[] = [];

  // Staggered orbital arc positions for all 5 EXPERIENCES
  const localCoords: Array<[number, number, number]> = [
    [-7.4, 2.2, 3.6], // CROUSE Infotainment R&D (Flagship)
    [-3.6, -1.6, 1.4], // CROUSE Tech & Maintenance
    [0.4, 2.6, -0.4], // Metable Electronic Engineer
    [4.8, -0.6, -2.6], // IUST Teaching Assistant (7 courses)
    [8.2, 2.0, -5.0], // FardAmaan Back-End Developer
  ];

  // Illuminated orbital transfer spline connecting all 5 career milestones
  const arcPts = localCoords.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const arcCurve = new THREE.CatmullRomCurve3(arcPts, false, 'centripetal');
  const arcGeo = new THREE.TubeGeometry(arcCurve, 72, 0.055, 8, false);
  const arcMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.4,
    roughness: 0.25,
    metalness: 0.8,
  });
  group.add(new THREE.Mesh(arcGeo, arcMat));
  disposables.push(arcGeo, arcMat);

  let taRingGroup: THREE.Group | null = null;

  EXPERIENCES.forEach((exp, idx) => {
    const [lx, ly, lz] = localCoords[idx] ?? [idx * 3.5 - 7, 0, 0];
    const pivot = new THREE.Group();
    pivot.position.set(lx, ly, lz);
    group.add(pivot);

    // Distinct space-grade hardware silhouette per real career entry
    if (exp.id === 'crouse-rd') {
      const pcb = createPcbBoardModel(engine.renderer);
      pcb.group.scale.setScalar(1.05);
      pivot.add(pcb.group);
      const wings = createSolarWingArray(engine.renderer, 4.8);
      wings.group.position.y = -0.35;
      pivot.add(wings.group);
      const rig = attachOrbitalTelemetryRig(pivot, 2.1, 0x22d3ee, 0xf59e0b);
      disposables.push(...pcb.disposables, ...wings.disposables, ...rig.disposables);
    } else if (exp.id === 'crouse-maint') {
      const mosfet = createMosfetModel(engine.renderer);
      mosfet.group.scale.setScalar(1.15);
      pivot.add(mosfet.group);
      const rig = attachOrbitalTelemetryRig(pivot, 1.7, 0xf59e0b, 0x22d3ee);
      disposables.push(...mosfet.disposables, ...rig.disposables);
    } else if (exp.id === 'metable') {
      const mcu = createMicrocontrollerModel(engine.renderer);
      mcu.group.scale.setScalar(1.15);
      pivot.add(mcu.group);
      const rig = attachOrbitalTelemetryRig(pivot, 1.75, 0x10b981, 0x22d3ee);
      disposables.push(...mcu.disposables, ...rig.disposables);
    } else if (exp.id === 'iust-ta') {
      // Academic Orbital Array with 7 glowing orbiting course beacons
      const coreGeo = new THREE.OctahedronGeometry(0.95, 1);
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0x0f1b33,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.65,
        roughness: 0.25,
        metalness: 0.88,
      });
      pivot.add(new THREE.Mesh(coreGeo, coreMat));
      disposables.push(coreGeo, coreMat);

      taRingGroup = new THREE.Group();
      pivot.add(taRingGroup);
      const courseCount = exp.taCourses?.length ?? 7;
      const orbGeo = new THREE.SphereGeometry(0.18, 16, 12);
      const orbMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.5,
        roughness: 0.2,
      });
      disposables.push(orbGeo, orbMat);
      for (let c = 0; c < courseCount; c++) {
        const theta = (c / courseCount) * Math.PI * 2;
        const orb = new THREE.Mesh(orbGeo, orbMat);
        orb.position.set(Math.cos(theta) * 1.95, Math.sin(theta * 2) * 0.28, Math.sin(theta) * 1.95);
        taRingGroup.add(orb);
      }
      const rig = attachOrbitalTelemetryRig(pivot, 2.25, 0x22d3ee, 0x10b981);
      disposables.push(...rig.disposables);
    } else {
      const led = createLedModel(0x22d3ee, engine.isSoftwareGl);
      led.group.scale.setScalar(1.25);
      pivot.add(led.group);
      const rig = attachOrbitalTelemetryRig(pivot, 1.65, 0x22d3ee, 0xf59e0b);
      disposables.push(...led.disposables, ...rig.disposables);
    }

    // Subtle holographic field shell for clickability & hover feedback
    const holoGeo = new THREE.SphereGeometry(2.15, 20, 16);
    const holoMat = createHologramMaterial({
      color: idx === 0 || idx === 3 ? '#22d3ee' : '#10b981',
      accentColor: '#f59e0b',
      opacity: 0.28,
    });
    const holoShell = new THREE.Mesh(holoGeo, holoMat);
    pivot.add(holoShell);
    disposables.push(holoGeo, holoMat);

    const node: ChronicleNode = {
      pivot,
      holoMat,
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
          worldPosition: [wp.anchorPos[0] + lx, wp.anchorPos[1] + ly, wp.anchorPos[2] + lz],
          inspectOffset: [-2.6, 1.6, 11.4],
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
    update: (dt, elapsed) => {
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        n.hoverValue = THREE.MathUtils.damp(n.hoverValue, n.hoverTarget, 7, dt);
        n.holoMat.uniforms.uTime.value = elapsed;
        n.holoMat.uniforms.uHover.value = n.hoverValue;
        n.holoMat.uniforms.uGlitch.value = n.hoverValue * 0.75;
        n.pivot.position.y = n.baseY + Math.sin(elapsed * 0.9 + n.phase) * 0.28;
        n.pivot.rotation.y = elapsed * (0.22 + i * 0.04);
        n.pivot.scale.setScalar(1 + n.hoverValue * 0.12);
      }
      if (taRingGroup) {
        taRingGroup.rotation.y = -elapsed * 0.65;
      }
    },
    dispose: () => {
      unregisterFns.forEach((fn) => fn());
      disposables.forEach((d) => d.dispose());
    },
  };
}
