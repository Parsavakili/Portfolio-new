import * as THREE from 'three';
import { makeBuiltInItemId } from '../../cms/cmsTypes';
import { CERTIFICATIONS, TESTIMONIAL, WORKSHOPS } from '../../data/portfolio';
import { useSiteSettingsStore } from '../../store/useSiteSettingsStore';
import {
  attachOrbitalTelemetryRig,
  createArchiveMonolithModel,
} from '../electronicComponents';
import { createHologramMaterial } from '../shaders/hologramShader';
import {
  getSectorWaypoint,
  localToSectorWorld,
  rotateOffsetY,
  syncSectorGroupOrbit,
} from '../engine/flightPath';
import type { CosmicSectorModule, SpaceEngine } from '../engine/SpaceEngine';

interface MonolithNode {
  kind: 'certification' | 'workshop' | 'testimonial';
  cmsId: string;
  pivot: THREE.Group;
  holoMat: THREE.ShaderMaterial;
  baseY: number;
  phase: number;
  hoverTarget: number;
  hoverValue: number;
}

/**
 * SECTOR 04 — ARCHIVE MONOLITHS (6, 8, -180)
 * Curved celestial gallery of obsidian-and-cyan holographic monoliths for all
 * 5 `CERTIFICATIONS`, 2 `WORKSHOPS`, and the golden Endorsement Beacon for
 * Behrouz Nourian's `TESTIMONIAL` (CROUSE PJS Co.).
 */
export function createSector04ArchiveMonoliths(engine: SpaceEngine): CosmicSectorModule {
  const wp = getSectorWaypoint(4);
  const group = new THREE.Group();
  group.position.set(wp.anchorPos[0], wp.anchorPos[1], wp.anchorPos[2]);
  group.rotation.y = wp.facingYaw;

  const disposables: Array<{ dispose: () => void }> = [];
  const unregisterFns: Array<() => void> = [];
  const monoliths: MonolithNode[] = [];

  type ArchiveSpec = {
    id: string;
    cmsId: string;
    kind: 'certification' | 'workshop' | 'testimonial';
    title: string;
    subtitle: string;
    accent: string;
    pos: [number, number, number];
    rotY: number;
  };

  const specs: ArchiveSpec[] = [
    // Upper arc: 5 Certifications
    ...CERTIFICATIONS.map((cert, i): ArchiveSpec => {
      const u = (i - 2) / 2; // -1 .. +1
      return {
        id: `cert:${cert.id}`,
        cmsId: makeBuiltInItemId('certification', cert.id),
        kind: 'certification',
        title: cert.title,
        subtitle: `${cert.issuer} · ${cert.issued}`,
        accent: '#22d3ee',
        pos: [u * 8.6, 2.35 - Math.abs(u) * 0.9, -Math.abs(u) * 3.2],
        rotY: -u * 0.42,
      };
    }),
    // Lower left & right: 2 IUST Workshops
    ...WORKSHOPS.map((ws, i): ArchiveSpec => {
      const side = i === 0 ? -1 : 1;
      return {
        id: `workshop:${ws.id}`,
        cmsId: makeBuiltInItemId('workshop', ws.id),
        kind: 'workshop',
        title: ws.title,
        subtitle: `${ws.role} · IUST`,
        accent: '#10b981',
        pos: [side * 5.6, -2.55, 1.4],
        rotY: -side * 0.28,
      };
    }),
    // Lower center hero beacon: Behrouz Nourian Endorsement
    {
      id: 'testimonial:behrouz-nourian',
      cmsId: makeBuiltInItemId('testimonial', 'primary'),
      kind: 'testimonial',
      title: `Endorsement: ${TESTIMONIAL.author}`,
      subtitle: 'CROUSE (P.J.S) CO. · DIRECT MANAGER',
      accent: '#f59e0b',
      pos: [0, -2.15, 2.8],
      rotY: 0,
    },
  ];

  specs.forEach((spec, idx) => {
    const pivot = new THREE.Group();
    pivot.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    pivot.rotation.y = spec.rotY;
    group.add(pivot);

    const bundle = createArchiveMonolithModel(
      engine.renderer,
      spec.title,
      spec.subtitle,
      spec.accent
    );
    bundle.group.scale.setScalar(spec.kind === 'testimonial' ? 1.12 : 0.96);
    pivot.add(bundle.group);
    disposables.push(...bundle.disposables);

    if (spec.kind === 'testimonial') {
      const rig = attachOrbitalTelemetryRig(pivot, 2.35, 0xf59e0b, 0x22d3ee);
      disposables.push(...rig.disposables);
    }

    // Subtle glowing holographic backing frame
    const frameGeo = new THREE.BoxGeometry(2.65, 3.35, 0.36);
    const holoMat = createHologramMaterial({
      color: spec.accent,
      accentColor: '#ffffff',
      opacity: 0.24,
    });
    const frameMesh = new THREE.Mesh(frameGeo, holoMat);
    pivot.add(frameMesh);
    disposables.push(frameGeo, holoMat);

    const node: MonolithNode = {
      kind: spec.kind,
      cmsId: spec.cmsId,
      pivot,
      holoMat,
      baseY: spec.pos[1],
      phase: idx * 0.85,
      hoverTarget: 0,
      hoverValue: 0,
    };
    monoliths.push(node);

    unregisterFns.push(
      engine.registerInteractive(
        pivot,
        {
          id: spec.id,
          kind: spec.kind,
          sector: 4,
          label: spec.title,
          subtitle: spec.subtitle,
          worldPosition: localToSectorWorld(wp.anchorPos, wp.facingYaw, spec.pos),
          inspectOffset: rotateOffsetY([0, 0.5, 8.2], wp.facingYaw),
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
    id: 4,
    group,
    update: (dt, elapsed, _warp, orbitTime = elapsed) => {
      syncSectorGroupOrbit(4, orbitTime, group);
      const storeState = useSiteSettingsStore.getState();
      const settings = storeState.settings;
      const cmsMap = storeState.cmsItemsMap;
      const isAdmin = storeState.isAdmin;

      for (let i = 0; i < monoliths.length; i++) {
        const m = monoliths[i];
        const kindVisible =
          m.kind === 'certification'
            ? settings.showCertifications
            : m.kind === 'workshop'
              ? settings.showWorkshops
              : settings.showTestimonials;
        const cmsOverride = cmsMap[m.cmsId];
        const isHidden =
          !kindVisible ||
          Boolean(cmsOverride?.deleted) ||
          Boolean(cmsOverride && !cmsOverride.isPublic && !isAdmin);
        m.pivot.visible = !isHidden;
        if (isHidden) continue;

        m.hoverValue = THREE.MathUtils.damp(m.hoverValue, m.hoverTarget, 7, dt);
        m.holoMat.uniforms.uTime.value = elapsed;
        m.holoMat.uniforms.uHover.value = m.hoverValue;
        m.holoMat.uniforms.uGlitch.value = m.hoverValue * 0.7;
        m.pivot.position.y = m.baseY + Math.sin(elapsed * 0.8 + m.phase) * 0.2;
        m.pivot.scale.setScalar(1 + m.hoverValue * 0.1);
      }
    },
    dispose: () => {
      unregisterFns.forEach((fn) => fn());
      disposables.forEach((d) => d.dispose());
    },
  };
}
