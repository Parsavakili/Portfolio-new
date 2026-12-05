import * as THREE from 'three';
import { EDUCATION, SKILL_GROUPS } from '../../data/portfolio';
import { createInductorModel, createMosfetModel } from '../electronicComponents';
import { createAtmosphereMaterial } from '../shaders/atmosphereShader';
import { createHologramMaterial } from '../shaders/hologramShader';
import { getSectorWaypoint } from '../engine/flightPath';
import type { CosmicSectorModule, SpaceEngine } from '../engine/SpaceEngine';

interface SkillRingHandle {
  group: THREE.Group;
  holoMat: THREE.ShaderMaterial;
  speed: number;
  hoverTarget: number;
  hoverValue: number;
}

/**
 * SECTOR 03 — CORE TELEMETRY & NEURAL MATRIX (-6, -8, -128)
 * Three nested gyroscopic orbital rings representing all 3 `SKILL_GROUPS`
 * surrounding a toroidal power inductor core + Education & Languages beacon.
 */
export function createSector03TelemetryMatrix(engine: SpaceEngine): CosmicSectorModule {
  const wp = getSectorWaypoint(3);
  const group = new THREE.Group();
  group.position.set(wp.anchorPos[0], wp.anchorPos[1], wp.anchorPos[2]);

  const disposables: Array<{ dispose: () => void }> = [];
  const unregisterFns: Array<() => void> = [];
  const ringHandles: SkillRingHandle[] = [];

  // Central Power Core (Toroidal Inductor + MOSFET heat core + Rayleigh glow)
  const centerCore = new THREE.Group();
  group.add(centerCore);

  const inductor = createInductorModel();
  inductor.group.scale.setScalar(1.85);
  centerCore.add(inductor.group);
  disposables.push(...inductor.disposables);

  const mosfet = createMosfetModel(engine.renderer);
  mosfet.group.scale.setScalar(1.1);
  mosfet.group.position.set(0, -0.2, 0);
  centerCore.add(mosfet.group);
  disposables.push(...mosfet.disposables);

  const coreAtmoGeo = new THREE.SphereGeometry(2.35, 28, 20);
  const coreAtmoMat = createAtmosphereMaterial('#22d3ee', '#f59e0b', 1.25, 3.0);
  centerCore.add(new THREE.Mesh(coreAtmoGeo, coreAtmoMat));
  disposables.push(coreAtmoGeo, coreAtmoMat);

  let coreHoverTarget = 0;
  let coreHoverValue = 0;

  unregisterFns.push(
    engine.registerInteractive(
      centerCore,
      {
        id: 'education-languages',
        kind: 'skill',
        sector: 3,
        label: 'Academic Core & Languages',
        subtitle: `${EDUCATION[0].institution} · 5 Languages`,
        worldPosition: [...wp.anchorPos],
        inspectOffset: [-2.5, 1.2, 9.5],
      },
      {
        onHover: (hovered) => {
          coreHoverTarget = hovered ? 1 : 0;
        },
      }
    )
  );

  // Three nested gyroscopic rings — 1 per real SKILL_GROUPS entry
  const ringColors = ['#22d3ee', '#10b981', '#f59e0b'];
  const ringRadii = [4.5, 6.4, 8.3];
  const ringTilts: Array<[number, number, number]> = [
    [0.42, 0.15, 0.0],
    [-0.52, 0.35, 0.25],
    [0.24, -0.45, -0.35],
  ];

  SKILL_GROUPS.forEach((sg, idx) => {
    const ringGroup = new THREE.Group();
    const tilt = ringTilts[idx] ?? [0.2, 0, 0];
    ringGroup.rotation.set(tilt[0], tilt[1], tilt[2]);
    group.add(ringGroup);

    const radius = ringRadii[idx] ?? 5 + idx * 2;
    const hex = ringColors[idx] ?? '#22d3ee';
    const col = new THREE.Color(hex);

    const torusGeo = new THREE.TorusGeometry(radius, 0.09, 14, 96);
    const holoMat = createHologramMaterial({
      color: hex,
      accentColor: '#ffffff',
      opacity: 0.78,
    });
    const torusMesh = new THREE.Mesh(torusGeo, holoMat);
    ringGroup.add(torusMesh);
    disposables.push(torusGeo, holoMat);

    // Skill nodes distributed evenly around the ring (1 node per real skill!)
    const nodeGeo = new THREE.OctahedronGeometry(0.24, 0);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.85,
    });
    disposables.push(nodeGeo, nodeMat);

    const skillCount = sg.skills.length;
    for (let s = 0; s < skillCount; s++) {
      const theta = (s / skillCount) * Math.PI * 2;
      const node = new THREE.Mesh(nodeGeo, nodeMat);
      node.position.set(Math.cos(theta) * radius, Math.sin(theta) * radius, 0);
      ringGroup.add(node);
    }

    const handle: SkillRingHandle = {
      group: ringGroup,
      holoMat,
      speed: (idx % 2 === 0 ? 1 : -1) * (0.18 - idx * 0.03),
      hoverTarget: 0,
      hoverValue: 0,
    };
    ringHandles.push(handle);

    unregisterFns.push(
      engine.registerInteractive(
        ringGroup,
        {
          id: `skill:${sg.id}`,
          kind: 'skill',
          sector: 3,
          label: sg.title,
          subtitle: `${sg.skills.length} Capabilities · ${sg.subtitle}`,
          worldPosition: [...wp.anchorPos],
          inspectOffset: [-3.5, 2.2, 13.5],
        },
        {
          onHover: (hovered) => {
            handle.hoverTarget = hovered ? 1 : 0;
          },
        }
      )
    );
  });

  return {
    id: 3,
    group,
    update: (dt, elapsed) => {
      coreHoverValue = THREE.MathUtils.damp(coreHoverValue, coreHoverTarget, 7, dt);
      centerCore.rotation.y = elapsed * 0.35;
      centerCore.rotation.x = Math.sin(elapsed * 0.5) * 0.16;
      centerCore.scale.setScalar(1 + coreHoverValue * 0.12);

      for (let i = 0; i < ringHandles.length; i++) {
        const rh = ringHandles[i];
        rh.hoverValue = THREE.MathUtils.damp(rh.hoverValue, rh.hoverTarget, 7, dt);
        rh.holoMat.uniforms.uTime.value = elapsed;
        rh.holoMat.uniforms.uHover.value = rh.hoverValue;
        rh.holoMat.uniforms.uGlitch.value = rh.hoverValue * 0.65;
        rh.group.rotation.z += dt * rh.speed * (1 + rh.hoverValue * 0.8);
      }
    },
    dispose: () => {
      unregisterFns.forEach((fn) => fn());
      disposables.forEach((d) => d.dispose());
    },
  };
}
