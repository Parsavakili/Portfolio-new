import * as THREE from 'three';
import { attachOrbitalTelemetryRig } from './electronicComponents';

export interface BlogStationBundle {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  codexGroup: THREE.Group;
  dishGroup: THREE.Group;
  signalRingInner: THREE.Mesh;
  signalRingOuter: THREE.Mesh;
  eqBars: THREE.Mesh[];
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  disposables: Array<{ dispose: () => void }>;
}

function createBlogSignTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const bgGrad = ctx.createLinearGradient(0, 0, 512, 192);
    bgGrad.addColorStop(0, '#09071a');
    bgGrad.addColorStop(1, '#071426');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 512, 192);

    // Violet & cyan luminous border
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 492, 172);

    ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, 472, 152);

    // Open codex + broadcast waves emblem on left
    ctx.save();
    ctx.translate(64, 98);
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.quadraticCurveTo(-18, -22, -32, -14);
    ctx.lineTo(-32, 22);
    ctx.quadraticCurveTo(-18, 14, 0, 22);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.quadraticCurveTo(18, -22, 32, -14);
    ctx.lineTo(32, 22);
    ctx.quadraticCurveTo(18, 14, 0, 22);
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -24, 10, Math.PI * 1.2, Math.PI * 1.8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -24, 18, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.restore();

    // Bilingual marquee text
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 42px "Outfit", "Estedad", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('BLOG · وبلاگ', 112, 84);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '600 19px "IBM Plex Mono", "JetBrains Mono", monospace';
    ctx.fillText('NEWS · CLOUD MEDIA · DISCUSSIONS ▸', 112, 134);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  tex.needsUpdate = true;
  return tex;
}

function createCodexPageTexture(
  renderer: THREE.WebGLRenderer,
  side: 'left' | 'right'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 256, 320);

    ctx.strokeStyle = 'rgba(168, 85, 247, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 240, 304);

    if (side === 'left') {
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(26, 28, 130, 12);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(26, 50, 198, 16);

      ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
      const widths = [194, 182, 200, 165, 188, 196, 150];
      widths.forEach((w, i) => {
        ctx.fillRect(26, 86 + i * 20, w, 7);
      });

      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(26, 238, 200, 52);
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(40, 254, 92, 7);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
      ctx.fillRect(40, 268, 156, 6);
    } else {
      ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
      ctx.fillRect(24, 28, 208, 118);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(24, 28, 208, 118);

      const bars = [24, 44, 62, 38, 72, 54, 66, 32, 48, 28];
      bars.forEach((h, i) => {
        ctx.fillStyle = i % 2 === 0 ? '#a855f7' : '#22d3ee';
        ctx.fillRect(38 + i * 18, 126 - h, 10, h);
      });

      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(46, 178, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(42, 171);
      ctx.lineTo(54, 178);
      ctx.lineTo(42, 185);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.fillRect(72, 175, 156, 6);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(72, 175, 96, 6);

      ctx.fillStyle = 'rgba(226, 232, 240, 0.68)';
      [184, 198, 162, 140].forEach((w, i) => {
        ctx.fillRect(26, 212 + i * 20, w, 7);
      });
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 3D Orbital Blog, Cloud Media & Discussion Observatory
 * Bespoke composite procedural station inside the 3D Solar System:
 * - Stepped octagonal obsidian & brushed-titanium broadcast deck with luminous violet collar
 * - Floating beveled open holographic codex/journal with custom CanvasTexture pages & gold spine
 * - Curved 6-bar animated 3D audio equalizer arc behind the codex
 * - Hovering parabolic LatheGeometry cloud-media satellite dish with radiating signal wave rings
 * - Dual-sided bilingual BLOG marquee signboard & counter-rotating orbital gyro rings
 */
export function createBlogStationModel(
  renderer: THREE.WebGLRenderer
): BlogStationBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.56,
    metalness: 0.45,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.9,
  });
  const ceramicDishMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.62,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const violetGlowMat = new THREE.MeshStandardMaterial({
    color: 0xa855f7,
    emissive: 0x9333ea,
    emissiveIntensity: 1.35,
    roughness: 0.24,
    metalness: 0.35,
  });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.3,
    roughness: 0.24,
    metalness: 0.3,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.5,
    roughness: 0.2,
    metalness: 0.94,
  });
  disposables.push(
    obsidianMat,
    titaniumMat,
    ceramicDishMat,
    violetGlowMat,
    cyanGlowMat,
    goldMat
  );

  // 1. Stepped octagonal observatory plinth
  const baseGeo = new THREE.CylinderGeometry(2.34, 2.7, 0.36, 8);
  const baseMesh = new THREE.Mesh(baseGeo, obsidianMat);
  baseMesh.position.y = -0.34;
  group.add(baseMesh);

  const deckGeo = new THREE.CylinderGeometry(1.9, 2.16, 0.24, 8);
  const deckMesh = new THREE.Mesh(deckGeo, titaniumMat);
  deckMesh.position.y = -0.04;
  group.add(deckMesh);

  const collarGeo = new THREE.TorusGeometry(2.42, 0.085, 14, 56);
  const collarMesh = new THREE.Mesh(collarGeo, violetGlowMat);
  collarMesh.rotation.x = Math.PI / 2;
  collarMesh.position.y = -0.18;
  group.add(collarMesh);

  // 4 corner broadcast antenna pylons around the octagon rim
  const pylonGeo = new THREE.CylinderGeometry(0.055, 0.085, 0.62, 10);
  const beaconTipGeo = new THREE.SphereGeometry(0.085, 12, 10);
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const px = Math.cos(angle) * 2.02;
    const pz = Math.sin(angle) * 2.02;
    const pylon = new THREE.Mesh(pylonGeo, titaniumMat);
    pylon.position.set(px, 0.24, pz);
    group.add(pylon);

    const tip = new THREE.Mesh(beaconTipGeo, i % 2 === 0 ? cyanGlowMat : goldMat);
    tip.position.set(px, 0.58, pz);
    group.add(tip);
  }
  disposables.push(baseGeo, deckGeo, collarGeo, pylonGeo, beaconTipGeo);

  // 2. Central Floating Holographic Open Journal / Codex
  const codexGroup = new THREE.Group();
  codexGroup.position.set(0, 1.38, 0.14);
  codexGroup.rotation.x = 0.24;
  group.add(codexGroup);

  const emitterRingGeo = new THREE.TorusGeometry(0.92, 0.045, 10, 40);
  const emitterRing = new THREE.Mesh(emitterRingGeo, cyanGlowMat);
  emitterRing.rotation.x = Math.PI / 2;
  emitterRing.position.set(0, 0.16, 0.14);
  group.add(emitterRing);
  disposables.push(emitterRingGeo);

  const spineGeo = new THREE.CylinderGeometry(0.085, 0.085, 1.44, 14);
  const spineMesh = new THREE.Mesh(spineGeo, goldMat);
  codexGroup.add(spineMesh);
  disposables.push(spineGeo);

  const pageShape = new THREE.Shape();
  pageShape.moveTo(0, -0.68);
  pageShape.lineTo(1.02, -0.68);
  pageShape.lineTo(1.02, 0.68);
  pageShape.lineTo(0, 0.68);
  pageShape.closePath();

  const pageGeo = new THREE.ExtrudeGeometry(pageShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  pageGeo.translate(0, 0, -0.0275);
  disposables.push(pageGeo);

  const leftPagePivot = new THREE.Group();
  leftPagePivot.rotation.y = Math.PI - 0.34;
  const leftCoverMesh = new THREE.Mesh(pageGeo, obsidianMat);
  leftPagePivot.add(leftCoverMesh);

  const leftPageTex = createCodexPageTexture(renderer, 'left');
  const leftPageMat = new THREE.MeshBasicMaterial({
    map: leftPageTex,
    side: THREE.DoubleSide,
  });
  const pageFaceGeo = new THREE.PlaneGeometry(0.92, 1.24);
  const leftFace = new THREE.Mesh(pageFaceGeo, leftPageMat);
  leftFace.position.set(0.51, 0, -0.056);
  leftFace.rotation.y = Math.PI;
  leftPagePivot.add(leftFace);
  codexGroup.add(leftPagePivot);

  const rightPagePivot = new THREE.Group();
  rightPagePivot.rotation.y = 0.34;
  const rightCoverMesh = new THREE.Mesh(pageGeo, obsidianMat);
  rightPagePivot.add(rightCoverMesh);

  const rightPageTex = createCodexPageTexture(renderer, 'right');
  const rightPageMat = new THREE.MeshBasicMaterial({
    map: rightPageTex,
    side: THREE.DoubleSide,
  });
  const rightFace = new THREE.Mesh(pageFaceGeo, rightPageMat);
  rightFace.position.set(0.51, 0, 0.056);
  rightPagePivot.add(rightFace);
  codexGroup.add(rightPagePivot);

  disposables.push(pageFaceGeo, leftPageTex, leftPageMat, rightPageTex, rightPageMat);

  // 3. Curved 6-Bar Animated 3D Audio Equalizer Arc behind the codex
  const eqBars: THREE.Mesh[] = [];
  const eqGeo = new THREE.BoxGeometry(0.14, 1.0, 0.12);
  eqGeo.translate(0, 0.5, 0);
  disposables.push(eqGeo);

  const eqCount = 6;
  for (let i = 0; i < eqCount; i++) {
    const t = i / (eqCount - 1);
    const arcAngle = (t - 0.5) * 1.15;
    const radius = 1.48;
    const mat = i % 2 === 0 ? violetGlowMat : cyanGlowMat;
    const bar = new THREE.Mesh(eqGeo, mat);
    bar.position.set(Math.sin(arcAngle) * radius, 0.14, -Math.cos(arcAngle) * radius + 0.18);
    bar.rotation.y = -arcAngle;
    bar.scale.y = 0.45 + Math.sin(t * Math.PI) * 0.55;
    group.add(bar);
    eqBars.push(bar);
  }

  // 4. Hovering Parabolic Cloud-Media Relay Satellite Dish (LatheGeometry) & Signal Rings
  const dishGroup = new THREE.Group();
  dishGroup.position.set(0, 3.05, -0.08);
  group.add(dishGroup);

  const dishProfile = [
    new THREE.Vector2(0.02, 0.0),
    new THREE.Vector2(0.28, 0.04),
    new THREE.Vector2(0.58, 0.16),
    new THREE.Vector2(0.86, 0.36),
    new THREE.Vector2(1.02, 0.54),
  ];
  const dishGeo = new THREE.LatheGeometry(dishProfile, 28);
  const dishMesh = new THREE.Mesh(dishGeo, ceramicDishMat);
  dishMesh.rotation.x = 0.32;
  dishGroup.add(dishMesh);

  const dishRimGeo = new THREE.TorusGeometry(1.02, 0.04, 10, 32);
  const dishRim = new THREE.Mesh(dishRimGeo, violetGlowMat);
  dishRim.rotation.x = Math.PI / 2 + 0.32;
  dishRim.position.set(0, 0.51, 0.16);
  dishGroup.add(dishRim);

  const mastGeo = new THREE.CylinderGeometry(0.032, 0.045, 0.72, 10);
  const mast = new THREE.Mesh(mastGeo, goldMat);
  mast.position.set(0, 0.36, 0.11);
  mast.rotation.x = 0.32;
  dishGroup.add(mast);

  const emitterGeo = new THREE.OctahedronGeometry(0.16, 1);
  const emitter = new THREE.Mesh(emitterGeo, cyanGlowMat);
  emitter.position.set(0, 0.72, 0.23);
  dishGroup.add(emitter);

  const signalInnerGeo = new THREE.TorusGeometry(0.46, 0.032, 10, 32);
  const signalRingInner = new THREE.Mesh(signalInnerGeo, cyanGlowMat);
  signalRingInner.rotation.x = Math.PI / 2 + 0.32;
  signalRingInner.position.set(0, 0.94, 0.3);
  dishGroup.add(signalRingInner);

  const signalOuterGeo = new THREE.TorusGeometry(0.76, 0.026, 10, 36);
  const signalRingOuter = new THREE.Mesh(signalOuterGeo, violetGlowMat);
  signalRingOuter.rotation.x = Math.PI / 2 + 0.32;
  signalRingOuter.position.set(0, 1.18, 0.38);
  dishGroup.add(signalRingOuter);

  disposables.push(
    dishGeo,
    dishRimGeo,
    mastGeo,
    emitterGeo,
    signalInnerGeo,
    signalOuterGeo
  );

  // 5. Dual-sided Bilingual BLOG Marquee Signboard
  const signTex = createBlogSignTexture(renderer);
  const signGeo = new THREE.PlaneGeometry(3.55, 1.32);
  const signMat = new THREE.MeshBasicMaterial({
    map: signTex,
    side: THREE.DoubleSide,
  });
  const signFrameGeo = new THREE.BoxGeometry(3.72, 1.48, 0.12);
  const signFrame = new THREE.Mesh(signFrameGeo, titaniumMat);
  signFrame.position.set(0, -1.24, 1.98);
  group.add(signFrame);

  const signFront = new THREE.Mesh(signGeo, signMat);
  signFront.position.set(0, -1.24, 2.05);
  const signBack = new THREE.Mesh(signGeo, signMat);
  signBack.position.set(0, -1.24, 1.91);
  signBack.rotation.y = Math.PI;
  group.add(signFront, signBack);
  disposables.push(signTex, signGeo, signMat, signFrameGeo);

  // 6. Twin Counter-Rotating Orbital Telemetry Gyro Rings
  const rig = attachOrbitalTelemetryRig(group, 3.25, 0xa855f7, 0x22d3ee);
  rig.outerRing.position.y = 1.15;
  rig.innerRing.position.y = 1.15;
  disposables.push(...rig.disposables);

  // 7. Generous Invisible Raycast Hit Volume for effortless click/hover
  const hitGeo = new THREE.CylinderGeometry(3.15, 3.15, 5.8, 16);
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.position.y = 1.15;
  group.add(hitMesh);
  disposables.push(hitGeo, hitMat);

  return {
    group,
    hitMesh,
    codexGroup,
    dishGroup,
    signalRingInner,
    signalRingOuter,
    eqBars,
    outerRing: rig.outerRing,
    innerRing: rig.innerRing,
    disposables,
  };
}
