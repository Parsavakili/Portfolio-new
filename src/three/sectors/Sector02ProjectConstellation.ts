import * as THREE from 'three';
import { PROJECTS } from '../../data/portfolio';
import {
  attachOrbitalTelemetryRig,
  createCapacitorModel,
  createInductorModel,
  createMicrocontrollerModel,
  createPcbBoardModel,
  createResistorModel,
  createSolarWingArray,
} from '../electronicComponents';
import { createHologramMaterial } from '../shaders/hologramShader';
import { getSectorWaypoint } from '../engine/flightPath';
import type { CosmicSectorModule, SpaceEngine } from '../engine/SpaceEngine';

interface ProjectProbe {
  pivot: THREE.Group;
  holoMat: THREE.ShaderMaterial;
  basePos: THREE.Vector3;
  phase: number;
  hoverTarget: number;
  hoverValue: number;
}

/**
 * SECTOR 02 — PROJECT CONSTELLATION (8, -2, -74)
 * Six bespoke orbital hardware probes arranged in a 3D hexagonal constellation
 * around a central telemetry beacon — 1-to-1 mapped to all 6 real `PROJECTS`.
 */
export function createSector02ProjectConstellation(engine: SpaceEngine): CosmicSectorModule {
  const wp = getSectorWaypoint(2);
  const group = new THREE.Group();
  group.position.set(wp.anchorPos[0], wp.anchorPos[1], wp.anchorPos[2]);

  const disposables: Array<{ dispose: () => void }> = [];
  const unregisterFns: Array<() => void> = [];
  const probes: ProjectProbe[] = [];

  // Central Telemetry Nexus Ring
  const nexusGeo = new THREE.TorusGeometry(9.6, 0.045, 10, 96);
  const nexusMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 0.9,
    transparent: true,
    opacity: 0.42,
  });
  const nexusRing = new THREE.Mesh(nexusGeo, nexusMat);
  nexusRing.rotation.x = Math.PI * 0.44;
  group.add(nexusRing);
  disposables.push(nexusGeo, nexusMat);

  PROJECTS.forEach((project, idx) => {
    const angle = (idx / PROJECTS.length) * Math.PI * 2 - Math.PI / 6;
    const radius = 9.4;
    const lx = Math.cos(angle) * radius;
    const ly = Math.sin(angle * 2) * 2.4;
    const lz = Math.sin(angle) * radius * 0.62;

    const pivot = new THREE.Group();
    pivot.position.set(lx, ly, lz);
    group.add(pivot);

    // Bespoke procedural aerospace probe silhouette per project
    if (project.id === 'miniccs') {
      const pcb = createPcbBoardModel(engine.renderer);
      pcb.group.scale.setScalar(1.22);
      pivot.add(pcb.group);
      const wings = createSolarWingArray(engine.renderer, 4.4);
      wings.group.position.y = -0.35;
      pivot.add(wings.group);
      const rig = attachOrbitalTelemetryRig(pivot, 2.25, 0x22d3ee, 0x10b981);
      disposables.push(...pcb.disposables, ...wings.disposables, ...rig.disposables);
    } else if (project.id === 'instrument-cluster') {
      // Curved holographic cockpit instrument display arc + STM32 core
      const mcu = createMicrocontrollerModel(engine.renderer);
      mcu.group.scale.setScalar(1.1);
      pivot.add(mcu.group);
      const dialGeo = new THREE.TorusGeometry(1.1, 0.08, 12, 48, Math.PI * 1.35);
      const dialMat = new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x22d3ee,
        emissiveIntensity: 1.7,
        roughness: 0.2,
      });
      const leftDial = new THREE.Mesh(dialGeo, dialMat);
      leftDial.position.set(-0.9, 0.45, 0.5);
      leftDial.rotation.z = Math.PI * 0.82;
      const rightDial = new THREE.Mesh(dialGeo, dialMat);
      rightDial.position.set(0.9, 0.45, 0.5);
      rightDial.rotation.z = Math.PI * 0.82;
      pivot.add(leftDial, rightDial);
      const rig = attachOrbitalTelemetryRig(pivot, 2.25, 0x22d3ee, 0xf59e0b);
      disposables.push(...mcu.disposables, dialGeo, dialMat, ...rig.disposables);
    } else if (project.id === 'magma-agent') {
      // Pulsating acoustic voice core with concentric sound wave toruses
      const coreGeo = new THREE.OctahedronGeometry(0.82, 2);
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.3,
        roughness: 0.2,
        metalness: 0.85,
      });
      pivot.add(new THREE.Mesh(coreGeo, coreMat));
      disposables.push(coreGeo, coreMat);
      const rig = attachOrbitalTelemetryRig(pivot, 2.05, 0xf59e0b, 0x22d3ee);
      disposables.push(...rig.disposables);
    } else if (project.id === 'line-follower-robot') {
      // Autonomous PID rover pod with inductor core & ultrasonic emitter cones
      const ind = createInductorModel();
      ind.group.scale.setScalar(1.15);
      pivot.add(ind.group);
      const coneGeo = new THREE.ConeGeometry(0.32, 0.72, 16);
      const coneMat = new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x10b981,
        emissiveIntensity: 1.4,
        roughness: 0.25,
      });
      const coneL = new THREE.Mesh(coneGeo, coneMat);
      coneL.position.set(-0.55, 0.35, 0.85);
      coneL.rotation.x = Math.PI / 2;
      const coneR = new THREE.Mesh(coneGeo, coneMat);
      coneR.position.set(0.55, 0.35, 0.85);
      coneR.rotation.x = Math.PI / 2;
      pivot.add(coneL, coneR);
      const rig = attachOrbitalTelemetryRig(pivot, 2.05, 0x10b981, 0x22d3ee);
      disposables.push(...ind.disposables, coneGeo, coneMat, ...rig.disposables);
    } else if (project.id === 'face-recognition') {
      // Optical Computer Vision Sentinel Aperture
      const cap = createCapacitorModel(engine.renderer);
      cap.group.scale.setScalar(0.95);
      cap.group.rotation.x = Math.PI / 2;
      pivot.add(cap.group);
      const lensGeo = new THREE.CylinderGeometry(0.62, 0.72, 0.26, 28);
      const lensMat = new THREE.MeshPhysicalMaterial({
        color: 0x22d3ee,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.9,
        roughness: 0.08,
        metalness: 0.2,
        clearcoat: 1.0,
      });
      const lens = new THREE.Mesh(lensGeo, lensMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.z = 0.82;
      pivot.add(lens);
      const rig = attachOrbitalTelemetryRig(pivot, 2.0, 0x22d3ee, 0xf59e0b);
      disposables.push(...cap.disposables, lensGeo, lensMat, ...rig.disposables);
    } else {
      // Classroom Stereo Microphone Modular Hardware Array
      const res = createResistorModel();
      res.group.scale.setScalar(1.1);
      pivot.add(res.group);
      const micGeo = new THREE.SphereGeometry(0.42, 20, 16);
      const micMat = new THREE.MeshStandardMaterial({
        color: 0xdbe4ee,
        roughness: 0.25,
        metalness: 0.95,
      });
      const micL = new THREE.Mesh(micGeo, micMat);
      micL.position.set(-0.95, 0.55, 0);
      const micR = new THREE.Mesh(micGeo, micMat);
      micR.position.set(0.95, 0.55, 0);
      pivot.add(micL, micR);
      const rig = attachOrbitalTelemetryRig(pivot, 2.0, 0x10b981, 0xf59e0b);
      disposables.push(...res.disposables, micGeo, micMat, ...rig.disposables);
    }

    // Holographic containment sphere for crisp raycast selection & glitch feedback
    const holoGeo = new THREE.SphereGeometry(2.35, 22, 16);
    const holoMat = createHologramMaterial({
      color: project.featured ? '#22d3ee' : '#10b981',
      accentColor: '#f59e0b',
      opacity: 0.3,
    });
    const holoMesh = new THREE.Mesh(holoGeo, holoMat);
    pivot.add(holoMesh);
    disposables.push(holoGeo, holoMat);

    const probe: ProjectProbe = {
      pivot,
      holoMat,
      basePos: new THREE.Vector3(lx, ly, lz),
      phase: idx * 1.05,
      hoverTarget: 0,
      hoverValue: 0,
    };
    probes.push(probe);

    unregisterFns.push(
      engine.registerInteractive(
        pivot,
        {
          id: `project:${project.id}`,
          kind: 'project',
          sector: 2,
          label: project.title,
          subtitle: `${project.category} · ${project.organization}`,
          worldPosition: [wp.anchorPos[0] + lx, wp.anchorPos[1] + ly, wp.anchorPos[2] + lz],
          inspectOffset: [2.8, 1.8, 12.2],
        },
        {
          onHover: (hovered) => {
            probe.hoverTarget = hovered ? 1 : 0;
          },
        }
      )
    );
  });

  return {
    id: 2,
    group,
    update: (dt, elapsed) => {
      nexusRing.rotation.z = elapsed * 0.08;
      for (let i = 0; i < probes.length; i++) {
        const p = probes[i];
        p.hoverValue = THREE.MathUtils.damp(p.hoverValue, p.hoverTarget, 7.5, dt);
        p.holoMat.uniforms.uTime.value = elapsed;
        p.holoMat.uniforms.uHover.value = p.hoverValue;
        p.holoMat.uniforms.uGlitch.value = p.hoverValue * 0.85;
        p.pivot.position.y = p.basePos.y + Math.sin(elapsed * 0.85 + p.phase) * 0.34;
        p.pivot.rotation.y = elapsed * 0.28 + p.phase;
        p.pivot.scale.setScalar(1 + p.hoverValue * 0.14);
      }
    },
    dispose: () => {
      unregisterFns.forEach((fn) => fn());
      disposables.forEach((d) => d.dispose());
    },
  };
}
