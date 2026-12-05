import * as THREE from 'three';
import { PROFILE } from '../../data/portfolio';
import {
  attachOrbitalTelemetryRig,
  createCapacitorModel,
  createInductorModel,
  createMicrocontrollerModel,
  createPcbBoardModel,
  createSolarWingArray,
} from '../electronicComponents';
import { createAtmosphereMaterial } from '../shaders/atmosphereShader';
import { createHologramMaterial } from '../shaders/hologramShader';
import { getSectorWaypoint } from '../engine/flightPath';
import type { CosmicSectorModule, SpaceEngine } from '../engine/SpaceEngine';

/**
 * SECTOR 00 — COMMAND ORBIT (0, 0, 26)
 * Hero centerpiece: Oversized zero-gravity STM32 Silicon Orbital Core
 * encircled by dual holographic gyroscopes, Rayleigh energy field,
 * photovoltaic solar wings, and 3 orbiting hardware micro-satellites.
 */
export function createSector00CommandOrbit(engine: SpaceEngine): CosmicSectorModule {
  const wp = getSectorWaypoint(0);
  const group = new THREE.Group();
  group.position.set(wp.anchorPos[0], wp.anchorPos[1], wp.anchorPos[2]);

  const disposables: Array<{ dispose: () => void }> = [];
  const unregisterFns: Array<() => void> = [];

  // 1. Central Zero-Gravity STM32 Core
  const corePivot = new THREE.Group();
  group.add(corePivot);

  const mcu = createMicrocontrollerModel(engine.renderer);
  mcu.group.scale.setScalar(2.35);
  mcu.group.rotation.set(0.52, 0.35, -0.18);
  corePivot.add(mcu.group);
  disposables.push(...mcu.disposables);

  // Twin photovoltaic solar wings flanking the orbital core
  const solarWings = createSolarWingArray(engine.renderer, 9.6);
  solarWings.group.rotation.set(0.28, 0.15, -0.12);
  corePivot.add(solarWings.group);
  disposables.push(...solarWings.disposables);

  // Dual glowing orbital telemetry rings
  const rig = attachOrbitalTelemetryRig(corePivot, 4.2, 0x22d3ee, 0xf59e0b);
  disposables.push(...rig.disposables);

  // Outer Holographic Energy Shield Sphere (Shader 4)
  const shieldGeo = new THREE.IcosahedronGeometry(3.25, 2);
  const shieldMat = createHologramMaterial({
    color: '#22d3ee',
    accentColor: '#f59e0b',
    opacity: 0.42,
  });
  const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
  corePivot.add(shieldMesh);
  disposables.push(shieldGeo, shieldMat);

  // Atmospheric Rayleigh limb shell (Shader 5)
  const atmoGeo = new THREE.SphereGeometry(3.55, 32, 24);
  const atmoMat = createAtmosphereMaterial('#22d3ee', '#10b981', 1.1, 3.6);
  const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
  corePivot.add(atmoMesh);
  disposables.push(atmoGeo, atmoMat);

  // 2. Three Orbiting Micro-Satellites (MiniCCS PCB, Toroidal Inductor, Capacitor)
  const satOrbitGroup = new THREE.Group();
  group.add(satOrbitGroup);

  const pcbSat = createPcbBoardModel(engine.renderer);
  pcbSat.group.scale.setScalar(0.82);
  pcbSat.group.position.set(6.4, 1.35, 0.8);
  satOrbitGroup.add(pcbSat.group);
  disposables.push(...pcbSat.disposables);

  const inductorSat = createInductorModel();
  inductorSat.group.scale.setScalar(0.92);
  inductorSat.group.position.set(-5.8, -1.6, 2.2);
  satOrbitGroup.add(inductorSat.group);
  disposables.push(...inductorSat.disposables);

  const capSat = createCapacitorModel(engine.renderer);
  capSat.group.scale.setScalar(0.85);
  capSat.group.position.set(-2.2, 4.1, -4.6);
  satOrbitGroup.add(capSat.group);
  disposables.push(...capSat.disposables);

  // 3. Ambient Orbital Micro-Thruster Dust Ring (InstancedMesh)
  const dustCount = 120;
  const dustGeo = new THREE.OctahedronGeometry(0.055, 0);
  const dustMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const dustInst = new THREE.InstancedMesh(dustGeo, dustMat, dustCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < dustCount; i++) {
    const theta = (i / dustCount) * Math.PI * 2;
    const r = 5.4 + ((i * 1.618) % 3.4);
    const y = Math.sin(i * 2.13) * 1.4;
    dummy.position.set(Math.cos(theta) * r, y, Math.sin(theta) * r);
    dummy.scale.setScalar(0.5 + ((i * 0.37) % 1.0));
    dummy.updateMatrix();
    dustInst.setMatrixAt(i, dummy.matrix);
  }
  dustInst.instanceMatrix.needsUpdate = true;
  dustInst.computeBoundingSphere();
  group.add(dustInst);
  disposables.push(dustGeo, dustMat);

  // 4. Register interactive Command Core target
  let hoverTarget = 0;
  let hoverValue = 0;
  unregisterFns.push(
    engine.registerInteractive(
      corePivot,
      {
        id: 'command-core',
        kind: 'core',
        sector: 0,
        label: PROFILE.name,
        subtitle: 'COMMAND ORBIT · EMBEDDED & AUTOMOTIVE HARDWARE CORE',
        worldPosition: [...wp.anchorPos],
        inspectOffset: [0, 1.5, 11.5],
      },
      {
        onHover: (hovered) => {
          hoverTarget = hovered ? 1 : 0;
        },
      }
    )
  );

  return {
    id: 0,
    group,
    update: (dt, elapsed) => {
      hoverValue = THREE.MathUtils.damp(hoverValue, hoverTarget, 7, dt);
      shieldMat.uniforms.uTime.value = elapsed;
      shieldMat.uniforms.uHover.value = hoverValue;
      shieldMat.uniforms.uGlitch.value = hoverValue * 0.65;

      corePivot.position.y = Math.sin(elapsed * 0.75) * 0.35;
      mcu.group.rotation.y = 0.35 + elapsed * 0.24;
      rig.outerRing.rotation.z = elapsed * 0.32;
      rig.innerRing.rotation.z = -elapsed * 0.45;
      shieldMesh.rotation.y = -elapsed * 0.14;

      const scaleBoost = 1 + hoverValue * 0.06;
      corePivot.scale.setScalar(scaleBoost);

      satOrbitGroup.rotation.y = elapsed * 0.18;
      pcbSat.group.rotation.y = elapsed * 0.65;
      inductorSat.group.rotation.x = elapsed * 0.55;
      capSat.group.rotation.z = elapsed * 0.48;
      dustInst.rotation.y = -elapsed * 0.08;
    },
    dispose: () => {
      unregisterFns.forEach((fn) => fn());
      disposables.forEach((d) => d.dispose());
    },
  };
}
