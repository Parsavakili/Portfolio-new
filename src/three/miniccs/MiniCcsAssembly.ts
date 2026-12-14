import * as THREE from 'three';
import {
  MINICCS_COMPONENTS,
  MM_TO_WORLD,
  PCB_SPEC,
  stepExplodeSpring,
  type MiniCcsComponentSpec,
  type SpringState,
} from './miniccsSpec';
import { createCleanIcTopTexture, createMiniCcsPcbTextures } from './miniccsTextures';

const M = MM_TO_WORLD;

interface ArticulatedPart {
  spec: MiniCcsComponentSpec;
  group: THREE.Group;
  homePos: THREE.Vector3;
  explodeDelta: THREE.Vector3;
  homeRot: THREE.Euler;
  explodeTilt: THREE.Euler;
  spring: SpringState;
  stiffness: number;
  damping: number;
  delaySec: number;
  highlightMeshes: THREE.Mesh[];
  emissiveLeds?: Array<{ mat: THREE.MeshStandardMaterial; baseIntensity: number; phase: number }>;
}

export interface MiniCcsAssemblyHandle {
  root: THREE.Group;
  inspectableObjects: THREE.Object3D[];
  update: (
    dt: number,
    elapsed: number,
    explodeTarget: number,
    highlightedId: string | null
  ) => { maxExplode: number; isSettled: boolean };
  getComponentSpec: (id: string) => MiniCcsComponentSpec | undefined;
  dispose: () => void;
}

function createPcbOutlineShape(): THREE.Shape {
  const halfL = PCB_SPEC.lengthMm * 0.5 * M;
  const halfW = PCB_SPEC.widthMm * 0.5 * M;
  const rc = PCB_SPEC.rightChamferMm * M;
  const lc = PCB_SPEC.leftChamferMm * M;

  const shape = new THREE.Shape();
  shape.moveTo(-halfL + lc, -halfW);
  shape.lineTo(halfL - rc, -halfW);
  shape.lineTo(halfL, -halfW + rc);
  shape.lineTo(halfL, halfW - rc);
  shape.lineTo(halfL - rc, halfW);
  shape.lineTo(-halfL + lc, halfW);
  shape.lineTo(-halfL, halfW - lc);
  shape.lineTo(-halfL, -halfW + lc);
  shape.closePath();
  return shape;
}

function applyPlanarPcbUVs(geo: THREE.ShapeGeometry, isBottom: boolean): void {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const L = PCB_SPEC.lengthMm * M;
  const W = PCB_SPEC.widthMm * M;
  const halfL = L * 0.5;
  const halfW = W * 0.5;

  for (let i = 0; i < pos.count; i++) {
    const sx = pos.getX(i);
    const sy = pos.getY(i);
    const u = (sx + halfL) / L;
    const v = isBottom ? (halfW - sy) / W : (sy + halfW) / W;
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

export interface CreateMiniCcsAssemblyOptions {
  includeShadowPlane?: boolean;
}

export function createMiniCcsAssembly(
  maxAnisotropy: number,
  options?: CreateMiniCcsAssemblyOptions
): MiniCcsAssemblyHandle {
  const includeShadowPlane = options?.includeShadowPlane ?? true;
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposables.push(t);
    return t;
  };

  // ── Shared Procedural Textures & PBR Material Library ─────────────────────
  const pcbTextures = createMiniCcsPcbTextures(maxAnisotropy);
  disposables.push(pcbTextures);

  const fr4EdgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x76824d,
      roughness: 0.72,
      metalness: 0.05,
    })
  );

  const pcbTopMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: pcbTextures.topMap,
      bumpMap: pcbTextures.topBumpMap,
      bumpScale: 0.011,
      roughnessMap: pcbTextures.topRoughnessMap,
      roughness: 0.4,
      metalness: 0.18,
      clearcoat: 0.55,
      clearcoatRoughness: 0.24,
      envMapIntensity: 1.0,
    })
  );

  const pcbBottomMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: pcbTextures.bottomMap,
      bumpMap: pcbTextures.bottomBumpMap,
      bumpScale: 0.011,
      roughnessMap: pcbTextures.bottomRoughnessMap,
      roughness: 0.42,
      metalness: 0.18,
      clearcoat: 0.52,
      clearcoatRoughness: 0.26,
      envMapIntensity: 1.0,
    })
  );

  const epoxyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x20242a,
      roughness: 0.68,
      metalness: 0.06,
      envMapIntensity: 0.7,
    })
  );

  const tinLeadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdce2e8,
      roughness: 0.22,
      metalness: 0.92,
      envMapIntensity: 1.25,
    })
  );

  const goldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe2b74a,
      roughness: 0.22,
      metalness: 0.94,
      clearcoat: 0.16,
      envMapIntensity: 1.3,
    })
  );

  const brushedNickelMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xc2c5ca,
      roughnessMap: pcbTextures.brushedMetalRoughness,
      roughness: 0.34,
      metalness: 0.84,
      anisotropy: 0.6,
      clearcoat: 0.08,
      envMapIntensity: 1.15,
    })
  );

  const darkInsulatorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x15171b,
      roughness: 0.54,
      metalness: 0.08,
    })
  );

  // Authentic saturated industrial Phoenix polyamide green (resists lighting washout)
  const phoenixGreenMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x2fd651,
      roughness: 0.5,
      metalness: 0.02,
      clearcoat: 0.06,
      clearcoatRoughness: 0.5,
    })
  );

  const phoenixCavityMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e8f34,
      roughness: 0.68,
      metalness: 0.03,
    })
  );

  const mlccCeramicMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb9894b,
      roughness: 0.34,
      metalness: 0.08,
      envMapIntensity: 0.95,
    })
  );

  const resistorBodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x191c22,
      roughness: 0.3,
      metalness: 0.12,
    })
  );

  const crystalCeramicMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x767268,
      roughness: 0.56,
      metalness: 0.14,
    })
  );

  const crystalLidMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xb8b5ae,
      roughnessMap: pcbTextures.brushedMetalRoughness,
      roughness: 0.28,
      metalness: 0.88,
      envMapIntensity: 1.25,
    })
  );

  // Authentic medium-grey molded diode body with dark-charcoal cathode stripe
  const diodeBodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x767b82,
      roughness: 0.58,
      metalness: 0.08,
    })
  );

  const cathodeBandMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22252b,
      roughness: 0.45,
      metalness: 0.1,
    })
  );

  const plccWhiteMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xebedf0,
      roughness: 0.34,
      metalness: 0.02,
      clearcoat: 0.24,
      clearcoatRoughness: 0.28,
    })
  );

  const plccWellMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9aa2ac,
      roughness: 0.46,
      metalness: 0.08,
    })
  );

  const ferriteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b3d46,
      roughness: 0.52,
      metalness: 0.18,
      envMapIntensity: 0.85,
    })
  );

  const ferriteCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b4e57,
      roughness: 0.46,
      metalness: 0.22,
      envMapIntensity: 0.9,
    })
  );

  const darkHoleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x101712,
      roughness: 0.9,
      metalness: 0.05,
    })
  );

  // Shared clean IC top materials (Pin-1 dot only — zero confidential part markings)
  const icTopLeftMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: trackTex(createCleanIcTopTexture('top-left', maxAnisotropy)),
      roughness: 0.64,
      metalness: 0.06,
    })
  );
  const icBottomRightMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: trackTex(createCleanIcTopTexture('bottom-right', maxAnisotropy)),
      roughness: 0.64,
      metalness: 0.06,
    })
  );
  const icLeftDotMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: trackTex(createCleanIcTopTexture('bottom-left', maxAnisotropy)),
      roughness: 0.66,
      metalness: 0.06,
    })
  );

  // ── 1. BUILD CHAMFERED FR-4 PCB SUBSTRATE ──────────────────────────────────
  const pcbGroup = new THREE.Group();
  const pcbShape = createPcbOutlineShape();
  const halfT = PCB_SPEC.thicknessMm * 0.5 * M;

  const coreGeo = trackGeo(
    new THREE.ExtrudeGeometry(pcbShape, {
      depth: PCB_SPEC.thicknessMm * M,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 2,
    })
  );
  coreGeo.rotateX(-Math.PI / 2);
  coreGeo.translate(0, -halfT, 0);
  const coreMesh = new THREE.Mesh(coreGeo, fr4EdgeMat);
  coreMesh.castShadow = true;
  coreMesh.receiveShadow = true;
  pcbGroup.add(coreMesh);

  const topFaceGeo = trackGeo(new THREE.ShapeGeometry(pcbShape));
  applyPlanarPcbUVs(topFaceGeo, false);
  topFaceGeo.rotateX(-Math.PI / 2);
  const topFaceMesh = new THREE.Mesh(topFaceGeo, pcbTopMat);
  topFaceMesh.position.y = halfT + 0.009;
  topFaceMesh.receiveShadow = true;
  pcbGroup.add(topFaceMesh);

  const bottomFaceGeo = trackGeo(new THREE.ShapeGeometry(pcbShape));
  applyPlanarPcbUVs(bottomFaceGeo, true);
  bottomFaceGeo.rotateX(Math.PI / 2);
  const bottomFaceMesh = new THREE.Mesh(bottomFaceGeo, pcbBottomMat);
  bottomFaceMesh.position.y = -halfT - 0.009;
  bottomFaceMesh.receiveShadow = true;
  pcbGroup.add(bottomFaceMesh);

  // 3D Plated gold eyelets for SWD, BOOT0, CANRES
  const ringOuterGeo = trackGeo(
    new THREE.CylinderGeometry(0.95 * M, 0.95 * M, (PCB_SPEC.thicknessMm + 0.14) * M, 18)
  );
  const ringHoleGeo = trackGeo(
    new THREE.CylinderGeometry(0.5 * M, 0.5 * M, (PCB_SPEC.thicknessMm + 0.18) * M, 14)
  );
  const platedHoles: Array<[number, number]> = [
    [-4.6, -8.1], [-2.06, -8.1], [0.48, -8.1], [3.02, -8.1], [5.56, -8.1],
    [-7.8, -1.2], [-6.1, -2.9],
    [-15.5, 9.0], [-13.0, 9.0],
  ];
  for (const [hx, hz] of platedHoles) {
    const goldRing = new THREE.Mesh(ringOuterGeo, goldMat);
    goldRing.position.set(hx * M, 0, hz * M);
    pcbGroup.add(goldRing);
    const holeCore = new THREE.Mesh(ringHoleGeo, darkHoleMat);
    holeCore.position.set(hx * M, 0, hz * M);
    pcbGroup.add(holeCore);
  }

  root.add(pcbGroup);

  // ── 2. REFINED COMPOSITE PACKAGE BUILDERS ──────────────────────────────────
  const buildGullWingLead = (
    lengthMm: number,
    widthMm: number,
    dropMm: number,
    dirX: number
  ): THREE.Group => {
    const lead = new THREE.Group();
    const t = 0.15 * M;
    const w = widthMm * M;
    const upperLen = lengthMm * 0.4 * M;
    const footLen = lengthMm * 0.5 * M;
    const drop = dropMm * M;

    const shoulder = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(upperLen, t, w)), tinLeadMat);
    shoulder.position.set(dirX * upperLen * 0.5, drop, 0);
    lead.add(shoulder);

    const kneeLen = Math.hypot(lengthMm * 0.24 * M, drop);
    const knee = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(t, kneeLen, w)), tinLeadMat);
    knee.position.set(dirX * (upperLen + lengthMm * 0.11 * M), drop * 0.5, 0);
    knee.rotation.z = dirX * 0.25;
    lead.add(knee);

    const foot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(footLen, t, w)), tinLeadMat);
    foot.position.set(dirX * (upperLen + lengthMm * 0.21 * M + footLen * 0.42), t * 0.5, 0);
    lead.add(foot);

    return lead;
  };

  /**
   * Right-angle 4-pin shrouded green industrial terminal block matching the exact
   * stepped profile, 4 notched outer-left keying tabs, smooth top shell, recessed
   * left shroud cavity, and 4 silver through-hole legs visible on the bottom side.
   */
  const buildPhoenixTerminalBlock = (): { group: THREE.Group; highlight: THREE.Mesh[] } => {
    const g = new THREE.Group();
    const bodyW = 10.6 * M; // Main smooth housing
    const bodyH = 7.8 * M;
    const bodyD = 20.6 * M;

    // Main smooth housing (clean flat top & right wall facing the ICs)
    const main = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(bodyW, bodyH, bodyD)),
      phoenixGreenMat
    );
    main.position.set(0.6 * M, bodyH * 0.5, 0);
    main.castShadow = true;
    main.receiveShadow = true;
    g.add(main);

    // Outer-left stepped flange rim overhanging smoothly past the PCB left edge
    const flangeW = 1.4 * M;
    const flange = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(flangeW, bodyH * 0.96, bodyD + 0.3 * M)),
      phoenixGreenMat
    );
    flange.position.set(-bodyW * 0.5 + 0.1 * M, bodyH * 0.48, 0);
    flange.castShadow = true;
    g.add(flange);

    // Subtle upper-half keying notches along the top/left rim (keeping bottom silhouette straight)
    const toothGeo = trackGeo(new THREE.BoxGeometry(0.65 * M, bodyH * 0.55, 2.35 * M));
    const toothZs = [-8.7, -4.75, 0, 4.75, 8.7];
    for (const tz of toothZs) {
      const tooth = new THREE.Mesh(toothGeo, phoenixGreenMat);
      tooth.position.set(-bodyW * 0.5 - 0.62 * M, bodyH * 0.68, tz * M);
      g.add(tooth);
    }

    // Recessed left-facing shroud cavity + 4 horizontal internal pins + 4 bottom silver legs
    const cavity = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.6 * M, bodyH * 0.64, bodyD - 2.0 * M)),
      phoenixCavityMat
    );
    cavity.position.set(-bodyW * 0.5 - 0.1 * M, bodyH * 0.5, 0);
    g.add(cavity);

    const pinZs = [-7.62, -2.54, 2.54, 7.62];
    const bladeGeo = trackGeo(new THREE.BoxGeometry(3.4 * M, 0.85 * M, 0.85 * M));
    const thLegGeo = trackGeo(new THREE.BoxGeometry(1.05 * M, 3.1 * M, 0.95 * M));
    const seamGeo = trackGeo(new THREE.BoxGeometry(bodyW * 0.88, 0.12 * M, 0.16 * M));

    for (let i = 0; i < pinZs.length; i++) {
      const pz = pinZs[i];
      // Internal contact blade inside left cavity
      const blade = new THREE.Mesh(bladeGeo, tinLeadMat);
      blade.position.set(-bodyW * 0.5 + 0.2 * M, bodyH * 0.5, pz * M);
      g.add(blade);

      // Silver-tinned through-hole solder leg protruding cleanly out the bottom gold oval pads
      // Local X offset +2.9mm puts pin at world x = -22.4 + 2.9 = -19.5 mm!
      const leg = new THREE.Mesh(thLegGeo, tinLeadMat);
      leg.position.set(2.9 * M, -1.35 * M, pz * M);
      g.add(leg);

      // Subtle hairline molding seam between adjacent bays
      if (i < pinZs.length - 1) {
        const seam = new THREE.Mesh(seamGeo, phoenixCavityMat);
        seam.position.set(0.6 * M, bodyH + 0.01 * M, (pz + 2.54) * M);
        g.add(seam);
      }
    }

    return { group: g, highlight: [main, flange] };
  };

  /**
   * Sleek brushed-nickel USB 2.0 Type-A Male connector sitting cleanly flush on
   * top of the PCB with hollow front opening, dark inner tongue, 4 gold contacts,
   * dual-tone top/bottom locking windows, top-only center slit, 4 gold SMD fingers,
   * and 2 heavy silver mounting legs through the bottom oval gold pads.
   */
  const buildUsbAMaleConnector = (): { group: THREE.Group; highlight: THREE.Mesh[] } => {
    const g = new THREE.Group();
    const len = 18.8 * M; // x = 19.0 (rear) -> 37.8 (front tip)
    const h = 4.5 * M;
    const w = 12.0 * M;
    const wall = 0.38 * M;
    const centerY = h * 0.5; // bottom of shell flush on top PCB face!

    const topWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, wall, w)), brushedNickelMat);
    topWall.position.set(0, centerY + h * 0.5 - wall * 0.5, 0);
    topWall.castShadow = true;
    topWall.receiveShadow = true;
    g.add(topWall);

    const botWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, wall, w)), brushedNickelMat);
    botWall.position.set(0, centerY - h * 0.5 + wall * 0.5, 0);
    botWall.castShadow = true;
    g.add(botWall);

    const sideWallGeo = trackGeo(new THREE.BoxGeometry(len, h - wall * 2, wall));
    for (const sz of [-1, 1]) {
      const side = new THREE.Mesh(sideWallGeo, brushedNickelMat);
      side.position.set(0, centerY, sz * (w * 0.5 - wall * 0.5));
      side.castShadow = true;
      g.add(side);
    }

    // Dark recessed interior backplate & black front-lip inner shadow frame
    const rearWall = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.65 * M, h - wall * 1.1, w - wall * 1.1)),
      darkInsulatorMat
    );
    rearWall.position.set(-len * 0.5 + 0.35 * M, centerY, 0);
    g.add(rearWall);

    // Inner thermoplastic tongue + 4 gold contact strips
    const tongue = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(len - 2.2 * M, 1.5 * M, w - 1.4 * M)),
      darkInsulatorMat
    );
    tongue.position.set(-0.4 * M, centerY - 0.85 * M, 0);
    g.add(tongue);

    const contactGeo = trackGeo(new THREE.BoxGeometry(len - 3.2 * M, 0.2 * M, 0.84 * M));
    const contactZs = [-3.5, -1.0, 1.0, 3.5];
    for (const cz of contactZs) {
      const contact = new THREE.Mesh(contactGeo, goldMat);
      contact.position.set(0.1 * M, centerY - 0.05 * M, cz * M);
      g.add(contact);
    }

    // Two-tone rectangular locking windows (top & bottom shells: dark cavity + gold contact glint)
    const winDarkGeo = trackGeo(new THREE.BoxGeometry(2.35 * M, 0.12 * M, 1.9 * M));
    const winGoldGeo = trackGeo(new THREE.BoxGeometry(1.05 * M, 0.13 * M, 1.82 * M));
    for (const sy of [-1, 1]) {
      for (const wz of [-2.75, 2.75]) {
        const yWin = centerY + sy * (h * 0.5 - 0.01 * M);
        const winDark = new THREE.Mesh(winDarkGeo, darkInsulatorMat);
        winDark.position.set(2.8 * M, yWin, wz * M);
        g.add(winDark);

        // Top windows show warm brass/gold contact on the right half just like real render
        if (sy > 0) {
          const winGold = new THREE.Mesh(winGoldGeo, goldMat);
          winGold.position.set(3.45 * M, yWin + 0.01 * M, wz * M);
          g.add(winGold);
        }
      }
    }

    // Center stamped alignment slit — TOP shell ONLY (bottom shell stays clean)
    const dimple = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.55 * M, 0.08 * M, 1.75 * M)),
      ferriteMat
    );
    dimple.position.set(-1.3 * M, centerY + h * 0.5 + 0.01 * M, 0);
    g.add(dimple);

    // 4 gold-plated rear SMD signal leads resting onto PCB top pads (x = 15.6..19.0)
    const smdLeadGeo = trackGeo(new THREE.BoxGeometry(3.4 * M, 0.24 * M, 0.78 * M));
    const smdDropGeo = trackGeo(new THREE.BoxGeometry(0.42 * M, 0.85 * M, 0.78 * M));
    for (const cz of contactZs) {
      const lead = new THREE.Mesh(smdLeadGeo, goldMat);
      lead.position.set(-len * 0.5 - 1.65 * M, 0.14 * M, cz * M);
      g.add(lead);
      const drop = new THREE.Mesh(smdDropGeo, goldMat);
      drop.position.set(-len * 0.5 - 0.12 * M, 0.52 * M, cz * M);
      g.add(drop);
    }

    // 2 heavy silver through-hole mounting shield tabs descending through bottom oval gold pads
    // Local X = -7.8mm -> world x = 28.4 - 7.8 = +20.6 mm!
    const tabGeo = trackGeo(new THREE.BoxGeometry(2.2 * M, 3.1 * M, 0.48 * M));
    for (const sz of [-6.4, 6.4]) {
      const tab = new THREE.Mesh(tabGeo, brushedNickelMat);
      tab.position.set(-7.8 * M, -0.75 * M, sz * M);
      g.add(tab);
    }

    return { group: g, highlight: [topWall, botWall] };
  };

  /**
   * Trapezoidal beveled LQFP-48 microcontroller package with clean matte epoxy
   * top (Pin-1 dot only) and 48 fine gull-wing silver-tin leads.
   */
  const buildLqfp48 = (): { group: THREE.Group; highlight: THREE.Mesh[] } => {
    const g = new THREE.Group();
    const size = 7.0 * M;
    const h = 1.38 * M;
    const lift = 0.12 * M;

    // Lower mold half
    const lower = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(size, h * 0.48, size)),
      epoxyMat
    );
    lower.position.y = lift + h * 0.24;
    lower.castShadow = true;
    lower.receiveShadow = true;
    g.add(lower);

    // Tapered upper beveled mold cap with clean Pin-1 dot top
    const upper = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(size * 0.94, h * 0.54, size * 0.94)),
      [epoxyMat, epoxyMat, icLeftDotMat, epoxyMat, epoxyMat, epoxyMat]
    );
    upper.position.y = lift + h * 0.74;
    upper.castShadow = true;
    upper.receiveShadow = true;
    g.add(upper);

    // 48 individual gull-wing leads (12 per side)
    const pitch = 0.5;
    const start = -5.5 * pitch;
    const halfBody = 3.5 * M;

    for (let i = 0; i < 12; i++) {
      const p = (start + i * pitch) * M;
      const leadL = buildGullWingLead(1.05, 0.22, 0.52, -1);
      leadL.position.set(-halfBody, 0, p);
      g.add(leadL);

      const leadR = buildGullWingLead(1.05, 0.22, 0.52, 1);
      leadR.position.set(halfBody, 0, p);
      g.add(leadR);

      const leadB = buildGullWingLead(1.05, 0.22, 0.52, -1);
      leadB.rotation.y = -Math.PI / 2;
      leadB.position.set(p, 0, -halfBody);
      g.add(leadB);

      const leadF = buildGullWingLead(1.05, 0.22, 0.52, 1);
      leadF.rotation.y = -Math.PI / 2;
      leadF.position.set(p, 0, halfBody);
      g.add(leadF);
    }

    return { group: g, highlight: [upper, lower] };
  };

  /**
   * Clean matte-charcoal SOIC-8 / SOIC-14 / SOIC-16 package with beveled mold
   * profile, Pin-1 white dot only (zero confidential text), and gull-wing leads.
   */
  const buildSoic = (
    pinsTotal: 8 | 14 | 16,
    useBottomRightDot = false
  ): { group: THREE.Group; highlight: THREE.Mesh[] } => {
    const g = new THREE.Group();
    const pinsPerSide = pinsTotal / 2;
    const bodyW = 3.9 * M;
    const bodyH = 1.42 * M;
    const bodyL = (pinsTotal === 16 ? 9.9 : pinsTotal === 14 ? 8.65 : 4.9) * M;
    const lift = 0.14 * M;
    const topMat = pinsTotal === 16 || useBottomRightDot ? icBottomRightMat : icTopLeftMat;

    const lower = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(bodyW, bodyH * 0.5, bodyL)),
      epoxyMat
    );
    lower.position.y = lift + bodyH * 0.25;
    lower.castShadow = true;
    lower.receiveShadow = true;
    g.add(lower);

    const upper = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(bodyW * 0.94, bodyH * 0.52, bodyL * 0.98)),
      [epoxyMat, epoxyMat, topMat, epoxyMat, epoxyMat, epoxyMat]
    );
    upper.position.y = lift + bodyH * 0.74;
    upper.castShadow = true;
    upper.receiveShadow = true;
    g.add(upper);

    const pitch = 1.27;
    const start = -((pinsPerSide - 1) * pitch) * 0.5;
    for (let i = 0; i < pinsPerSide; i++) {
      const zPos = (start + i * pitch) * M;
      const leadL = buildGullWingLead(1.15, 0.42, 0.56, -1);
      leadL.position.set(-bodyW * 0.5, 0, zPos);
      g.add(leadL);

      const leadR = buildGullWingLead(1.15, 0.42, 0.56, 1);
      leadR.position.set(bodyW * 0.5, 0, zPos);
      g.add(leadR);
    }

    return { group: g, highlight: [upper, lower] };
  };

  const buildCrystal3225 = (): { group: THREE.Group; highlight: THREE.Mesh[] } => {
    const g = new THREE.Group();
    const w = 3.2 * M;
    const d = 2.5 * M;

    const base = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w, 0.34 * M, d)),
      crystalCeramicMat
    );
    base.position.y = 0.17 * M;
    base.castShadow = true;
    g.add(base);

    const lid = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w * 0.9, 0.46 * M, d * 0.88)),
      crystalLidMat
    );
    lid.position.y = 0.56 * M;
    lid.castShadow = true;
    g.add(lid);

    const padGeo = trackGeo(new THREE.BoxGeometry(0.75 * M, 0.28 * M, 0.65 * M));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pad = new THREE.Mesh(padGeo, goldMat);
        pad.position.set(sx * (w * 0.5 - 0.32 * M), 0.14 * M, sz * (d * 0.5 - 0.28 * M));
        g.add(pad);
      }
    }

    return { group: g, highlight: [lid, base] };
  };

  /**
   * Medium matte-grey molded rectifier diode with dark-charcoal cathode stripe
   * near the -Z end and wrapped silver terminals (matching the real render).
   */
  const buildDo214ac = (): { group: THREE.Group; highlight: THREE.Mesh[] } => {
    const g = new THREE.Group();
    const w = 2.65 * M;
    const h = 2.05 * M;
    const d = 4.35 * M;

    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), diodeBodyMat);
    body.position.y = 0.16 * M + h * 0.5;
    body.castShadow = true;
    g.add(body);

    // Dark-charcoal polarity cathode band near -Z end (authentic contrast)
    const band = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w + 0.04 * M, h + 0.03 * M, 0.68 * M)),
      cathodeBandMat
    );
    band.position.set(0, 0.16 * M + h * 0.5, -d * 0.31);
    g.add(band);

    const termGeo = trackGeo(new THREE.BoxGeometry(1.6 * M, 1.05 * M, 0.65 * M));
    const footGeo = trackGeo(new THREE.BoxGeometry(1.6 * M, 0.22 * M, 1.2 * M));
    for (const sz of [-1, 1]) {
      const term = new THREE.Mesh(termGeo, tinLeadMat);
      term.position.set(0, 0.62 * M, sz * (d * 0.5 + 0.18 * M));
      g.add(term);

      const foot = new THREE.Mesh(footGeo, tinLeadMat);
      foot.position.set(0, 0.11 * M, sz * (d * 0.5 + 0.38 * M));
      g.add(foot);
    }

    return { group: g, highlight: [body] };
  };

  /**
   * White square PLCC-4 status LED with smooth recessed circular reflector well
   * and glossy glowing warm-amber/orange lens dome (matching Altium render).
   */
  const buildPlccLed = (
    ledHex: number,
    phase: number
  ): {
    group: THREE.Group;
    highlight: THREE.Mesh[];
    emissive: Array<{ mat: THREE.MeshStandardMaterial; baseIntensity: number; phase: number }>;
  } => {
    const g = new THREE.Group();
    const w = 2.85 * M;
    const h = 1.7 * M;
    const d = 3.35 * M;

    const housing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), plccWhiteMat);
    housing.position.y = h * 0.5;
    housing.castShadow = true;
    g.add(housing);

    // Recessed circular optical well disc sitting flush inside top surface
    const well = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.06 * M, 0.92 * M, 0.12 * M, 24)),
      plccWellMat
    );
    well.position.y = h + 0.01 * M;
    g.add(well);

    const ledMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: ledHex,
        emissive: ledHex,
        emissiveIntensity: 1.28,
        roughness: 0.2,
        metalness: 0.05,
      })
    );
    const dome = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.76 * M, 0.78 * M, 0.22 * M, 24)),
      ledMat
    );
    dome.position.y = h + 0.06 * M;
    g.add(dome);

    const leadGeo = trackGeo(new THREE.BoxGeometry(0.45 * M, 0.42 * M, 0.8 * M));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const lead = new THREE.Mesh(leadGeo, tinLeadMat);
        lead.position.set(sx * (w * 0.5 + 0.14 * M), 0.21 * M, sz * (d * 0.3));
        g.add(lead);
      }
    }

    return {
      group: g,
      highlight: [housing],
      emissive: [{ mat: ledMat, baseIntensity: 1.2, phase }],
    };
  };

  const buildSmdLed = (
    ledHex: number,
    isBlue0805: boolean,
    phase: number
  ): {
    group: THREE.Group;
    highlight: THREE.Mesh[];
    emissive: Array<{ mat: THREE.MeshStandardMaterial; baseIntensity: number; phase: number }>;
  } => {
    const g = new THREE.Group();
    const len = (isBlue0805 ? 2.0 : 1.6) * M;
    const w = (isBlue0805 ? 1.25 : 0.85) * M;
    const h = (isBlue0805 ? 0.85 : 0.65) * M;

    const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, h * 0.45, w)), plccWhiteMat);
    base.position.y = h * 0.225;
    g.add(base);

    const ledMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: ledHex,
        emissive: ledHex,
        emissiveIntensity: isBlue0805 ? 1.4 : 1.1,
        roughness: 0.2,
        metalness: 0.05,
      })
    );
    const lens = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(len * 0.64, h * 0.62, w * 0.88)),
      ledMat
    );
    lens.position.y = h * 0.72;
    g.add(lens);

    const capGeo = trackGeo(new THREE.BoxGeometry(0.35 * M, h * 0.52, w + 0.04 * M));
    for (const sx of [-1, 1]) {
      const cap = new THREE.Mesh(capGeo, tinLeadMat);
      cap.position.set(sx * (len * 0.5 - 0.15 * M), h * 0.26, 0);
      g.add(cap);
    }

    return {
      group: g,
      highlight: [base, lens],
      emissive: [{ mat: ledMat, baseIntensity: isBlue0805 ? 1.3 : 0.92, phase }],
    };
  };

  const buildSot23 = (
    pinCount: 3 | 5 | 6
  ): { group: THREE.Group; highlight: THREE.Mesh[] } => {
    const g = new THREE.Group();
    const isTiny = pinCount === 6;
    const bodyW = (isTiny ? 1.25 : 1.6) * M;
    const bodyL = (isTiny ? 2.0 : 2.9) * M;
    const bodyH = (isTiny ? 0.92 : 1.08) * M;

    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bodyW, bodyH, bodyL)), epoxyMat);
    body.position.y = 0.1 * M + bodyH * 0.5;
    body.castShadow = true;
    g.add(body);

    const leftZs = pinCount === 3 ? [-0.95, 0.95] : [-0.95, 0, 0.95];
    const rightZs =
      pinCount === 3 ? [0] : pinCount === 5 ? [-0.95, 0.95] : [-0.65, 0, 0.65];
    const usedLeftZs = pinCount === 6 ? [-0.65, 0, 0.65] : leftZs;

    for (const lz of usedLeftZs) {
      const lead = buildGullWingLead(0.7, 0.34, 0.36, -1);
      lead.position.set(-bodyW * 0.5, 0, lz * M);
      g.add(lead);
    }
    for (const rz of rightZs) {
      const lead = buildGullWingLead(0.7, 0.34, 0.36, 1);
      lead.position.set(bodyW * 0.5, 0, rz * M);
      g.add(lead);
    }

    return { group: g, highlight: [body] };
  };

  /**
   * Shielded drum-core SMD power inductor matching bottom render: chamfered dark
   * ferrite base cradle + cylindrical dark-graphite magnetic core + bright corner
   * solder wraps.
   */
  const buildPowerInductor = (): { group: THREE.Group; highlight: THREE.Mesh[] } => {
    const g = new THREE.Group();
    const size = 4.4 * M;
    const h = 2.05 * M;

    // Chamfered dark ferrite outer base cradle
    const baseOct = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(size * 0.56, size * 0.58, h * 0.62, 8)),
      ferriteMat
    );
    baseOct.rotation.y = Math.PI / 8;
    baseOct.position.y = h * 0.31;
    baseOct.castShadow = true;
    g.add(baseOct);

    // Prominent cylindrical magnetic drum core sitting snugly inside cradle
    const drum = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(size * 0.42, size * 0.43, h * 0.98, 28)),
      ferriteCoreMat
    );
    drum.position.y = h * 0.51;
    drum.castShadow = true;
    g.add(drum);

    // Silver-tinned side electrode wraps
    const tabGeo = trackGeo(new THREE.BoxGeometry(0.65 * M, 0.5 * M, 2.7 * M));
    for (const sx of [-1, 1]) {
      const tab = new THREE.Mesh(tabGeo, tinLeadMat);
      tab.position.set(sx * (size * 0.48), 0.25 * M, 0);
      g.add(tab);
    }

    return { group: g, highlight: [baseOct, drum] };
  };

  const buildSmdPassive = (
    kind: 'mlcc-0603' | 'mlcc-0805' | 'res-0603' | 'res-0805' | 'res-1206'
  ): { group: THREE.Group; highlight: THREE.Mesh[] } => {
    const g = new THREE.Group();
    const dims: Record<typeof kind, [number, number, number]> = {
      'mlcc-0603': [1.6, 0.82, 0.8],
      'mlcc-0805': [2.0, 1.25, 0.95],
      'res-0603': [1.6, 0.82, 0.46],
      'res-0805': [2.0, 1.25, 0.56],
      'res-1206': [3.2, 1.6, 0.68],
    };
    const [lenMm, wMm, hMm] = dims[kind];
    const len = lenMm * M;
    const w = wMm * M;
    const h = hMm * M;
    const isCap = kind.startsWith('mlcc');

    const centerBody = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(len * 0.68, h, w)),
      isCap ? mlccCeramicMat : resistorBodyMat
    );
    centerBody.position.y = h * 0.5;
    centerBody.castShadow = true;
    g.add(centerBody);

    const capW = len * 0.2;
    const capGeo = trackGeo(new THREE.BoxGeometry(capW, h + 0.03 * M, w + 0.04 * M));
    for (const sx of [-1, 1]) {
      const cap = new THREE.Mesh(capGeo, tinLeadMat);
      cap.position.set(sx * (len * 0.5 - capW * 0.5), h * 0.5, 0);
      g.add(cap);
    }

    return { group: g, highlight: [centerBody] };
  };

  // ── 3. INSTANTIATE ALL BOARD COMPONENTS ────────────────────────────────────
  const parts: ArticulatedPart[] = [];
  const specMap = new Map<string, MiniCcsComponentSpec>();
  const inspectableObjects: THREE.Object3D[] = [];

  MINICCS_COMPONENTS.forEach((spec, idx) => {
    specMap.set(spec.id, spec);

    let built: {
      group: THREE.Group;
      highlight: THREE.Mesh[];
      emissive?: Array<{ mat: THREE.MeshStandardMaterial; baseIntensity: number; phase: number }>;
    };

    switch (spec.packageKind) {
      case 'phoenix-4p':
        built = buildPhoenixTerminalBlock();
        break;
      case 'usb-a-male':
        built = buildUsbAMaleConnector();
        break;
      case 'lqfp-48':
        built = buildLqfp48();
        break;
      case 'soic-16':
        built = buildSoic(16);
        break;
      case 'soic-14':
        built = buildSoic(14, spec.side === 'bottom');
        break;
      case 'soic-8':
        built = buildSoic(8);
        break;
      case 'crystal-3225':
        built = buildCrystal3225();
        break;
      case 'do214ac':
        built = buildDo214ac();
        break;
      case 'plcc-led':
        built = buildPlccLed(spec.ledColorHex ?? 0xff701a, idx * 1.3);
        break;
      case 'smd-led-blue':
        built = buildSmdLed(spec.ledColorHex ?? 0x38bdf8, true, idx * 0.9);
        break;
      case 'smd-led-txrx':
        built = buildSmdLed(spec.ledColorHex ?? 0x34d399, false, idx * 2.1);
        break;
      case 'sot-363-6':
        built = buildSot23(6);
        break;
      case 'sot-23-5':
        built = buildSot23(5);
        break;
      case 'sot-23-3':
        built = buildSot23(3);
        break;
      case 'inductor-10u':
        built = buildPowerInductor();
        break;
      default:
        built = buildSmdPassive(spec.packageKind);
        break;
    }

    const mountY = spec.side === 'top' ? halfT + 0.01 : -halfT - 0.01;
    const homePos = new THREE.Vector3(spec.xMm * M, mountY, spec.zMm * M);
    const explodeDelta = new THREE.Vector3(
      spec.explodeOffsetMm[0] * M,
      spec.explodeOffsetMm[1] * M,
      spec.explodeOffsetMm[2] * M
    );

    const rotY = (-spec.rotationDeg * Math.PI) / 180;
    const homeRot =
      spec.side === 'top'
        ? new THREE.Euler(0, rotY, 0)
        : new THREE.Euler(Math.PI, -rotY, 0);

    const explodeTilt = new THREE.Euler(
      spec.explodeTiltRad?.[0] ?? 0,
      spec.explodeTiltRad?.[1] ?? 0,
      spec.explodeTiltRad?.[2] ?? 0
    );

    built.group.position.copy(homePos);
    built.group.rotation.copy(homeRot);

    if (spec.inspectable) {
      built.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.userData.componentId = spec.id;
        }
      });
      inspectableObjects.push(built.group);
    }

    root.add(built.group);

    const stiffness = 195 - spec.tier * 16;
    const damping = 17.5 - spec.tier * 1.1;
    const delaySec = spec.tier * 0.022;

    parts.push({
      spec,
      group: built.group,
      homePos,
      explodeDelta,
      homeRot,
      explodeTilt,
      spring: { value: 0, velocity: 0 },
      stiffness,
      damping,
      delaySec,
      highlightMeshes: built.highlight,
      emissiveLeds: built.emissive,
    });
  });

  // ── 4. LASER-THIN ASSEMBLY GUIDE LINES ─────────────────────────────────────
  const guidePositions = new Float32Array(parts.length * 2 * 3);
  const guideGeo = trackGeo(new THREE.BufferGeometry());
  guideGeo.setAttribute('position', new THREE.BufferAttribute(guidePositions, 3));
  const guideMat = trackMat(
    new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  const guideLines = new THREE.LineSegments(guideGeo, guideMat);
  guideLines.frustumCulled = false;
  root.add(guideLines);

  // ── 5. SOFT STUDIO CONTACT SHADOW PLANE ────────────────────────────────────
  let shadowPlane: THREE.Mesh | null = null;
  if (includeShadowPlane) {
    shadowPlane = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(9.2, 4.1)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: pcbTextures.contactShadowMap,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        })
      )
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0.35, -1.65, 0);
    root.add(shadowPlane);
  }

  // ── 6. ZERO-GC RUNTIME UPDATE LOOP ─────────────────────────────────────────
  let holdTimer = 0;
  let prevTarget = 0;
  let lastHighlightedId: string | null = null;
  const originalEmissiveMap = new WeakMap<THREE.Material, THREE.Color>();

  const setHighlight = (part: ArticulatedPart, active: boolean) => {
    for (const mesh of part.highlightMeshes) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!(m instanceof THREE.MeshStandardMaterial)) continue;
        if (active) {
          if (!originalEmissiveMap.has(m)) {
            originalEmissiveMap.set(m, m.emissive.clone());
          }
          m.emissive.setHex(0x0ea5e9);
          m.emissiveIntensity = Math.max(m.emissiveIntensity, 0.35);
        } else if (originalEmissiveMap.has(m)) {
          m.emissive.copy(originalEmissiveMap.get(m)!);
          m.emissiveIntensity = part.emissiveLeds ? 1.15 : 0;
        }
      }
    }
  };

  const update = (
    dt: number,
    elapsed: number,
    explodeTarget: number,
    highlightedId: string | null
  ): { maxExplode: number; isSettled: boolean } => {
    if (explodeTarget !== prevTarget) {
      holdTimer = 0;
      prevTarget = explodeTarget;
    } else {
      holdTimer += dt;
    }

    if (highlightedId !== lastHighlightedId) {
      for (const part of parts) {
        if (part.spec.id === lastHighlightedId) setHighlight(part, false);
        if (part.spec.id === highlightedId) setHighlight(part, true);
      }
      lastHighlightedId = highlightedId;
    }

    let maxExplode = 0;
    let isSettled = true;
    const posAttr = guideGeo.attributes.position as THREE.BufferAttribute;

    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      const effectiveTarget =
        explodeTarget > 0.5
          ? holdTimer >= p.delaySec
            ? explodeTarget
            : 0
          : explodeTarget;

      p.spring = stepExplodeSpring(p.spring, effectiveTarget, p.stiffness, p.damping, dt);
      const t = p.spring.value;

      if (t > maxExplode) maxExplode = t;
      if (Math.abs(explodeTarget - t) > 0.001 || Math.abs(p.spring.velocity) > 0.004) {
        isSettled = false;
      }

      const px = p.homePos.x + p.explodeDelta.x * t;
      const py = p.homePos.y + p.explodeDelta.y * t;
      const pz = p.homePos.z + p.explodeDelta.z * t;
      p.group.position.set(px, py, pz);

      p.group.rotation.set(
        p.homeRot.x + p.explodeTilt.x * t,
        p.homeRot.y + p.explodeTilt.y * t,
        p.homeRot.z + p.explodeTilt.z * t
      );

      const baseIdx = i * 6;
      guidePositions[baseIdx] = p.homePos.x;
      guidePositions[baseIdx + 1] = p.homePos.y;
      guidePositions[baseIdx + 2] = p.homePos.z;
      guidePositions[baseIdx + 3] = px;
      guidePositions[baseIdx + 4] = py;
      guidePositions[baseIdx + 5] = pz;

      if (p.emissiveLeds) {
        for (const led of p.emissiveLeds) {
          if (p.spec.id === 'DTX' || p.spec.id === 'DRX') {
            const burst = Math.sin(elapsed * 11.5 + led.phase) * Math.sin(elapsed * 3.7 + led.phase);
            led.mat.emissiveIntensity = burst > 0.25 ? 1.85 : 0.45;
          } else {
            led.mat.emissiveIntensity =
              led.baseIntensity + Math.sin(elapsed * 2.6 + led.phase) * 0.2;
          }
        }
      }
    }

    guideMat.opacity = Math.min(0.42, maxExplode * 0.48);
    guideLines.visible = maxExplode > 0.015;
    if (guideLines.visible) {
      posAttr.needsUpdate = true;
    }

    if (shadowPlane) {
      const shadowMat = shadowPlane.material as THREE.MeshBasicMaterial;
      shadowMat.opacity = 0.42 - maxExplode * 0.14;
      shadowPlane.scale.set(1 + maxExplode * 0.14, 1 + maxExplode * 0.14, 1);
    }

    return { maxExplode, isSettled };
  };

  return {
    root,
    inspectableObjects,
    update,
    getComponentSpec: (id) => specMap.get(id),
    dispose: () => {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
