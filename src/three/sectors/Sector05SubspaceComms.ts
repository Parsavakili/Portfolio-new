import * as THREE from 'three';
import { PROFILE } from '../../data/portfolio';
import {
  attachOrbitalTelemetryRig,
  createTelephoneModel,
} from '../electronicComponents';
import { createShockwaveMaterial } from '../shaders/atmosphereShader';
import { getSectorWaypoint, rotateOffsetY } from '../engine/flightPath';
import type { CosmicSectorModule, SpaceEngine } from '../engine/SpaceEngine';

/**
 * SECTOR 05 — DIRECT CONTACT TELEPHONE HUB
 * Sculpted 3D telephone with arched handset, coiled cord, illuminated keypad,
 * and pulsing call-wave arcs signaling direct communication channels.
 */
export function createSector05SubspaceComms(engine: SpaceEngine): CosmicSectorModule {
  const wp = getSectorWaypoint(5);
  const group = new THREE.Group();
  group.position.set(wp.anchorPos[0], wp.anchorPos[1], wp.anchorPos[2]);
  group.rotation.y = wp.facingYaw;

  const disposables: Array<{ dispose: () => void }> = [];
  const unregisterFns: Array<() => void> = [];

  const phonePivot = new THREE.Group();
  phonePivot.position.y = -0.8;
  phonePivot.rotation.set(0.16, 0.22, 0);
  group.add(phonePivot);

  const telephone = createTelephoneModel(engine.renderer);
  telephone.group.scale.setScalar(1.32);
  phonePivot.add(telephone.group);
  disposables.push(...telephone.disposables);

  const rig = attachOrbitalTelemetryRig(phonePivot, 5.2, 0x22d3ee, 0xf59e0b);
  disposables.push(...rig.disposables);

  // Subtle expanding communication ripple beneath the telephone base
  const waveGeo = new THREE.PlaneGeometry(13.5, 13.5);
  const waveMat = createShockwaveMaterial('#22d3ee', '#f59e0b', 0.34);
  const waveMesh = new THREE.Mesh(waveGeo, waveMat);
  waveMesh.rotation.x = -Math.PI / 2;
  waveMesh.position.y = -0.15;
  phonePivot.add(waveMesh);
  disposables.push(waveGeo, waveMat);

  let hoverTarget = 0;
  let hoverValue = 0;
  const baseHandsetY = telephone.handsetGroup.position.y;

  unregisterFns.push(
    engine.registerInteractive(
      phonePivot,
      {
        id: 'comms:contact-telephone',
        kind: 'comms',
        sector: 5,
        label: 'Direct Contact Line',
        subtitle: `${PROFILE.phoneDisplay} · ${PROFILE.email}`,
        worldPosition: [...wp.anchorPos],
        inspectOffset: rotateOffsetY([0, 2.2, 12.8], wp.facingYaw),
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
      waveMat.uniforms.uSpeed.value = 0.34 + hoverValue * 0.24;

      // Gentle welcoming sway so keypad & handset profile read cleanly from all angles
      phonePivot.rotation.y = 0.22 + Math.sin(elapsed * 0.42) * 0.26;

      // Subtle incoming-call lift & gentle ring vibration on the handset when hovered
      const ringBurst = Math.max(0, Math.sin(elapsed * 1.4));
      const ringShake =
        (hoverValue * 0.08 + ringBurst * 0.018) * Math.sin(elapsed * 26);
      telephone.handsetGroup.position.y = baseHandsetY + hoverValue * 0.28 + ringBurst * 0.04;
      telephone.handsetGroup.rotation.z = ringShake;

      // Soft pulsing expansion on the 3 signal arcs above the handset
      telephone.signalArcs.forEach((arc, idx) => {
        const phase = (elapsed * 1.35 - idx * 0.28) % 1;
        const pulse = 0.94 + Math.sin(phase * Math.PI) * (0.1 + hoverValue * 0.08);
        arc.scale.setScalar(pulse);
      });

      rig.outerRing.rotation.z = elapsed * 0.35;
      rig.innerRing.rotation.z = -elapsed * 0.5;
      phonePivot.scale.setScalar(1 + hoverValue * 0.07);
    },
    dispose: () => {
      unregisterFns.forEach((fn) => fn());
      disposables.forEach((d) => d.dispose());
    },
  };
}
