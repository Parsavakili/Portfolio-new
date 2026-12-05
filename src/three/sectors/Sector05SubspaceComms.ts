import * as THREE from 'three';
import { PROFILE } from '../../data/portfolio';
import {
  attachOrbitalTelemetryRig,
  createParabolicDishModel,
} from '../electronicComponents';
import { createShockwaveMaterial } from '../shaders/atmosphereShader';
import { getSectorWaypoint, rotateOffsetY } from '../engine/flightPath';
import type { CosmicSectorModule, SpaceEngine } from '../engine/SpaceEngine';

/**
 * SECTOR 05 — SUBSPACE COMMS ARRAY (0, 4, -234)
 * Deep-space parabolic transceiver dish tilted toward the distant Gargantua
 * Singularity, continuously transmitting expanding GLSL subspace pulse waves.
 */
export function createSector05SubspaceComms(engine: SpaceEngine): CosmicSectorModule {
  const wp = getSectorWaypoint(5);
  const group = new THREE.Group();
  group.position.set(wp.anchorPos[0], wp.anchorPos[1], wp.anchorPos[2]);
  group.rotation.y = wp.facingYaw;

  const disposables: Array<{ dispose: () => void }> = [];
  const unregisterFns: Array<() => void> = [];

  const dishPivot = new THREE.Group();
  dishPivot.rotation.set(-0.55, 0.25, -0.14);
  group.add(dishPivot);

  const dish = createParabolicDishModel();
  dish.group.scale.setScalar(1.38);
  dishPivot.add(dish.group);
  disposables.push(...dish.disposables);

  const rig = attachOrbitalTelemetryRig(dishPivot, 5.2, 0x22d3ee, 0xf59e0b);
  disposables.push(...rig.disposables);

  // Expanding Subspace Transmission Shockwave Plane (Shader 5)
  const waveGeo = new THREE.PlaneGeometry(14.5, 14.5);
  const waveMat = createShockwaveMaterial('#22d3ee', '#f59e0b', 0.34);
  const waveMesh = new THREE.Mesh(waveGeo, waveMat);
  waveMesh.rotation.x = -Math.PI / 2;
  waveMesh.position.y = 4.65;
  dishPivot.add(waveMesh);
  disposables.push(waveGeo, waveMat);

  let hoverTarget = 0;
  let hoverValue = 0;

  unregisterFns.push(
    engine.registerInteractive(
      dishPivot,
      {
        id: 'comms:subspace-array',
        kind: 'comms',
        sector: 5,
        label: 'Subspace Comms Array',
        subtitle: `DIRECT UPLINK · ${PROFILE.email}`,
        worldPosition: [...wp.anchorPos],
        inspectOffset: rotateOffsetY([0, 2.4, 13.5], wp.facingYaw),
      },
      {
        onHover: (hovered) => {
          hoverTarget = hovered ? 1 : 0;
        },
      }
    )
  );

  return {
    id: 5,
    group,
    update: (dt, elapsed) => {
      hoverValue = THREE.MathUtils.damp(hoverValue, hoverTarget, 7, dt);
      waveMat.uniforms.uTime.value = elapsed;
      waveMat.uniforms.uSpeed.value = 0.34 + hoverValue * 0.22;

      dishPivot.rotation.y = 0.25 + Math.sin(elapsed * 0.35) * 0.28;
      rig.outerRing.rotation.z = elapsed * 0.35;
      rig.innerRing.rotation.z = -elapsed * 0.5;
      dishPivot.scale.setScalar(1 + hoverValue * 0.07);
    },
    dispose: () => {
      unregisterFns.forEach((fn) => fn());
      disposables.forEach((d) => d.dispose());
    },
  };
}
