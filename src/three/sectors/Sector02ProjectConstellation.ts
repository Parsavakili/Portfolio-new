import * as THREE from 'three';
import { makeBuiltInItemId } from '../../cms/cmsTypes';
import { PROJECTS } from '../../data/portfolio';
import { useSiteSettingsStore } from '../../store/useSiteSettingsStore';
import { createMiniCcsAssembly } from '../miniccs/MiniCcsAssembly';
import {
  attachSubjectPedestal,
  createInstrumentClusterModel,
  createLineFollowerRobotModel,
  createStereoMicModel,
  createVisionCameraModel,
  createVoiceAssistantModel,
  type SubjectModelBundle,
} from '../subjectModels';
import {
  getSectorWaypoint,
  localToSectorWorld,
  rotateOffsetY,
  syncSectorGroupOrbit,
} from '../engine/flightPath';
import type { CosmicSectorModule, SpaceEngine } from '../engine/SpaceEngine';

interface ProjectSubjectNode {
  projectId: string;
  cmsId: string;
  pivot: THREE.Group;
  ringMat: THREE.MeshBasicMaterial;
  animateModel?: (elapsed: number, hover: number, dt?: number) => void;
  basePos: THREE.Vector3;
  phase: number;
  hoverTarget: number;
  hoverValue: number;
}

/**
 * SECTOR 02 — PROJECT CONSTELLATION (Orbiting around Parsa Vakili Core)
 * Six bespoke composite 3D models arranged in an unobstructed hexagonal gallery —
 * 1-to-1 mapped to all 6 real `PROJECTS`.
 */
export function createSector02ProjectConstellation(engine: SpaceEngine): CosmicSectorModule {
  const wp = getSectorWaypoint(2);
  const group = new THREE.Group();
  group.position.set(wp.anchorPos[0], wp.anchorPos[1], wp.anchorPos[2]);
  group.rotation.y = wp.facingYaw;

  const disposables: Array<{ dispose: () => void }> = [];
  const unregisterFns: Array<() => void> = [];
  const nodes: ProjectSubjectNode[] = [];

  // Subtle wide orbital guide ring framing the 6 project models
  const nexusGeo = new THREE.TorusGeometry(8.8, 0.04, 10, 96);
  const nexusMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 0.75,
    transparent: true,
    opacity: 0.34,
  });
  const nexusRing = new THREE.Mesh(nexusGeo, nexusMat);
  nexusRing.rotation.x = Math.PI * 0.46;
  group.add(nexusRing);
  disposables.push(nexusGeo, nexusMat);

  PROJECTS.forEach((project, idx) => {
    const angle = (idx / PROJECTS.length) * Math.PI * 2 - Math.PI / 6;
    const radius = 8.4;
    const lx = Math.cos(angle) * radius;
    const ly = Math.sin(angle * 2) * 2.0;
    const lz = Math.sin(angle) * radius * 0.62;
    const localPos: [number, number, number] = [lx, ly, lz];

    const pivot = new THREE.Group();
    pivot.position.set(lx, ly, lz);
    group.add(pivot);

    let bundle: SubjectModelBundle;
    let accentHex = 0x22d3ee;
    let secondaryHex = 0x10b981;

    if (project.id === 'miniccs') {
      const maxAniso = Math.min(
        engine.renderer.capabilities.getMaxAnisotropy() || 4,
        engine.isMobile ? 2 : 6
      );
      const miniCcs = createMiniCcsAssembly(maxAniso, { includeShadowPlane: false });
      const holder = new THREE.Group();
      holder.position.set(0, 0.28, 0);
      holder.rotation.set(0.32, -0.25, 0.08);
      holder.scale.setScalar(0.58);
      holder.add(miniCcs.root);
      bundle = {
        group: holder,
        disposables: [{ dispose: () => miniCcs.dispose() }],
        animate: (elapsed, hover, dt = 0.016) => {
          miniCcs.update(Math.min(dt, 0.05), elapsed, hover > 0.35 ? 1 : 0, null);
        },
      };
      accentHex = 0x22d3ee;
      secondaryHex = 0x10b981;
    } else if (project.id === 'instrument-cluster') {
      bundle = createInstrumentClusterModel(engine.renderer);
      bundle.group.scale.setScalar(1.0);
      accentHex = 0x22d3ee;
      secondaryHex = 0xf59e0b;
    } else if (project.id === 'magma-agent') {
      bundle = createVoiceAssistantModel(engine.renderer);
      bundle.group.scale.setScalar(0.98);
      accentHex = 0xf59e0b;
      secondaryHex = 0x22d3ee;
    } else if (project.id === 'line-follower-robot') {
      bundle = createLineFollowerRobotModel();
      bundle.group.scale.setScalar(1.12);
      accentHex = 0x10b981;
      secondaryHex = 0xf59e0b;
    } else if (project.id === 'face-recognition') {
      bundle = createVisionCameraModel();
      bundle.group.scale.setScalar(1.04);
      accentHex = 0x22d3ee;
      secondaryHex = 0x10b981;
    } else {
      bundle = createStereoMicModel(engine.renderer);
      bundle.group.scale.setScalar(1.02);
      accentHex = 0x10b981;
      secondaryHex = 0xf59e0b;
    }

    pivot.add(bundle.group);
    disposables.push(...bundle.disposables);

    const pedestal = attachSubjectPedestal(pivot, 2.15, accentHex, secondaryHex);
    disposables.push(...pedestal.disposables);

    const node: ProjectSubjectNode = {
      projectId: project.id,
      cmsId: makeBuiltInItemId('project', project.id),
      pivot,
      ringMat: pedestal.ringMat,
      animateModel: bundle.animate,
      basePos: new THREE.Vector3(lx, ly, lz),
      phase: idx * 1.05,
      hoverTarget: 0,
      hoverValue: 0,
    };
    nodes.push(node);

    unregisterFns.push(
      engine.registerInteractive(
        pivot,
        {
          id: `project:${project.id}`,
          kind: 'project',
          sector: 2,
          label: project.title,
          subtitle: `${project.category} · ${project.organization}`,
          worldPosition: localToSectorWorld(wp.anchorPos, wp.facingYaw, localPos),
          inspectOffset: rotateOffsetY([0, 1.8, 10.8], wp.facingYaw),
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
    id: 2,
    group,
    update: (dt, elapsed, _warp, orbitTime = elapsed) => {
      syncSectorGroupOrbit(2, orbitTime, group);
      nexusRing.rotation.z = elapsed * 0.06;
      const storeState = useSiteSettingsStore.getState();
      const hiddenIds = storeState.settings.hiddenProjectIds;
      const cmsMap = storeState.cmsItemsMap;
      const isAdmin = storeState.isAdmin;

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const cmsOverride = cmsMap[n.cmsId];
        const isHidden =
          hiddenIds.includes(n.projectId) ||
          Boolean(cmsOverride?.deleted) ||
          Boolean(cmsOverride && !cmsOverride.isPublic && !isAdmin);
        n.pivot.visible = !isHidden;
        if (isHidden) continue;

        n.hoverValue = THREE.MathUtils.damp(n.hoverValue, n.hoverTarget, 7.5, dt);
        n.ringMat.opacity = 0.35 + n.hoverValue * 0.55;
        const bobRate = 0.65 + (i % 4) * 0.16;
        const spinRate = (i % 2 === 0 ? 1 : -1) * (0.22 + i * 0.055);
        n.pivot.position.y = n.basePos.y + Math.sin(elapsed * bobRate + n.phase) * 0.28;
        n.pivot.rotation.y = elapsed * spinRate + n.phase;
        n.pivot.scale.setScalar(1 + n.hoverValue * 0.14);
        n.animateModel?.(elapsed, n.hoverValue, dt);
      }
    },
    dispose: () => {
      unregisterFns.forEach((fn) => fn());
      disposables.forEach((d) => d.dispose());
    },
  };
}
