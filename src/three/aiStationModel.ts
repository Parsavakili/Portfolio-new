import * as THREE from 'three';
import { attachOrbitalTelemetryRig } from './electronicComponents';

export interface AiStationBundle {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  neuralCoreGroup: THREE.Group;
  coreCrystal: THREE.Mesh;
  synapseOrbitGroup: THREE.Group;
  haloRing: THREE.Mesh;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  setStationAppearance: (titleText: string, accentHex: string) => void;
  disposables: Array<{ dispose: () => void }>;
}

function createAiSignTexture(
  renderer: THREE.WebGLRenderer,
  titleText = 'AI · هوش مصنوعی',
  accentHex = '#06b6d4'
): THREE.CanvasTexture {
  const safeTitle = titleText.trim().slice(0, 32) || 'AI · هوش مصنوعی';
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const bgGrad = ctx.createLinearGradient(0, 0, 512, 192);
    bgGrad.addColorStop(0, '#04121f');
    bgGrad.addColorStop(1, '#061f24');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 512, 192);

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 492, 172);

    ctx.strokeStyle = 'rgba(16, 185, 129, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, 472, 152);

    // 4-point neural star emblem on left
    ctx.save();
    ctx.translate(64, 96);
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.quadraticCurveTo(6, -6, 30, 0);
    ctx.quadraticCurveTo(6, 6, 0, 30);
    ctx.quadraticCurveTo(-6, 6, -30, 0);
    ctx.quadraticCurveTo(-6, -6, 0, -30);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 36px "Outfit", "Estedad", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(safeTitle, 112, 84, 375);

    ctx.fillStyle = '#34d399';
    ctx.font = '600 18px "IBM Plex Mono", "JetBrains Mono", monospace';
    ctx.fillText('SCIENCE · BLOG · PORTFOLIO CHAT ▸', 112, 134);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 3D Orbital Gemini AI Neural Observatory
 * Bespoke composite procedural station inside the 3D Solar System:
 * - Stepped octagonal obsidian & satin-alloy quantum deck with luminous cyan-emerald collar
 * - Levitating faceted neural Icosahedron crystal core inside a glowing halo ring
 * - 3 orbiting neural synapse beacon nodes connected conceptually to the core
 * - Dual-sided bilingual AI · هوش مصنوعی marquee signboard & twin counter-rotating gyro rings
 */
export function createAiStationModel(
  renderer: THREE.WebGLRenderer
): AiStationBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x0b1526,
    roughness: 0.72,
    metalness: 0.22,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.28,
    metalness: 0.24,
  });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.4,
    roughness: 0.22,
    metalness: 0.2,
  });
  const emeraldGlowMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.25,
    roughness: 0.24,
    metalness: 0.2,
  });
  const amberAccentMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.75,
    roughness: 0.3,
    metalness: 0.24,
  });

  disposables.push(
    obsidianMat,
    alloyMat,
    cyanGlowMat,
    emeraldGlowMat,
    amberAccentMat
  );

  // 1. Stepped octagonal neural observatory plinth
  const baseGeo = new THREE.CylinderGeometry(2.28, 2.65, 0.36, 8);
  const baseMesh = new THREE.Mesh(baseGeo, obsidianMat);
  baseMesh.position.y = -0.34;
  group.add(baseMesh);

  const deckGeo = new THREE.CylinderGeometry(1.86, 2.12, 0.24, 8);
  const deckMesh = new THREE.Mesh(deckGeo, alloyMat);
  deckMesh.position.y = -0.04;
  group.add(deckMesh);

  const collarGeo = new THREE.TorusGeometry(2.38, 0.085, 14, 56);
  const collarMesh = new THREE.Mesh(collarGeo, cyanGlowMat);
  collarMesh.rotation.x = Math.PI / 2;
  collarMesh.position.y = -0.18;
  group.add(collarMesh);

  // 4 neural emitter pylons around the octagon rim
  const pylonGeo = new THREE.CylinderGeometry(0.055, 0.085, 0.68, 10);
  const crystalTipGeo = new THREE.OctahedronGeometry(0.11, 0);
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const px = Math.cos(angle) * 1.98;
    const pz = Math.sin(angle) * 1.98;
    const pylon = new THREE.Mesh(pylonGeo, alloyMat);
    pylon.position.set(px, 0.26, pz);
    group.add(pylon);

    const tip = new THREE.Mesh(
      crystalTipGeo,
      i % 2 === 0 ? cyanGlowMat : emeraldGlowMat
    );
    tip.position.set(px, 0.66, pz);
    group.add(tip);
  }
  disposables.push(baseGeo, deckGeo, collarGeo, pylonGeo, crystalTipGeo);

  // 2. Central Levitating Faceted Neural Core & Halo Ring
  const neuralCoreGroup = new THREE.Group();
  neuralCoreGroup.position.set(0, 1.56, 0);
  group.add(neuralCoreGroup);

  const emitterRingGeo = new THREE.TorusGeometry(0.95, 0.045, 10, 40);
  const emitterRing = new THREE.Mesh(emitterRingGeo, emeraldGlowMat);
  emitterRing.rotation.x = Math.PI / 2;
  emitterRing.position.set(0, 0.14, 0);
  group.add(emitterRing);

  const crystalGeo = new THREE.IcosahedronGeometry(0.76, 1);
  const coreCrystal = new THREE.Mesh(crystalGeo, cyanGlowMat);
  neuralCoreGroup.add(coreCrystal);

  const innerFrameGeo = new THREE.IcosahedronGeometry(0.92, 0);
  const innerFrameMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    wireframe: true,
    transparent: true,
    opacity: 0.72,
  });
  const innerFrame = new THREE.Mesh(innerFrameGeo, innerFrameMat);
  neuralCoreGroup.add(innerFrame);

  const haloGeo = new THREE.TorusGeometry(1.36, 0.05, 12, 48);
  const haloRing = new THREE.Mesh(haloGeo, emeraldGlowMat);
  haloRing.rotation.x = Math.PI / 2 - 0.35;
  neuralCoreGroup.add(haloRing);

  disposables.push(
    emitterRingGeo,
    crystalGeo,
    innerFrameGeo,
    innerFrameMat,
    haloGeo
  );

  // 3. Orbiting Synapse Beacon Satellites
  const synapseOrbitGroup = new THREE.Group();
  synapseOrbitGroup.position.set(0, 1.62, 0);
  group.add(synapseOrbitGroup);

  const beaconGeo = new THREE.OctahedronGeometry(0.18, 0);
  const ringFinGeo = new THREE.TorusGeometry(0.28, 0.025, 8, 20);
  for (let i = 0; i < 3; i++) {
    const theta = (i / 3) * Math.PI * 2;
    const r = 1.68;
    const beaconPivot = new THREE.Group();
    beaconPivot.position.set(
      Math.cos(theta) * r,
      Math.sin(theta * 2) * 0.28,
      Math.sin(theta) * r
    );
    const beacon = new THREE.Mesh(
      beaconGeo,
      i === 0 ? cyanGlowMat : i === 1 ? emeraldGlowMat : amberAccentMat
    );
    const beaconRing = new THREE.Mesh(ringFinGeo, alloyMat);
    beaconRing.rotation.x = Math.PI / 2;
    beaconPivot.add(beacon, beaconRing);
    synapseOrbitGroup.add(beaconPivot);
  }
  disposables.push(beaconGeo, ringFinGeo);

  // 4. Dual-sided Bilingual AI Marquee Signboard
  let lastSignTitle = 'AI · هوش مصنوعی';
  let lastSignAccent = '#06B6D4';
  let currentSignTex = createAiSignTexture(renderer, lastSignTitle, lastSignAccent);
  const signGeo = new THREE.PlaneGeometry(3.55, 1.32);
  const signMat = new THREE.MeshBasicMaterial({
    map: currentSignTex,
    side: THREE.DoubleSide,
  });
  const signFrameGeo = new THREE.BoxGeometry(3.72, 1.48, 0.12);
  const signFrame = new THREE.Mesh(signFrameGeo, alloyMat);
  signFrame.position.set(0, -1.24, 1.98);
  group.add(signFrame);

  const signFront = new THREE.Mesh(signGeo, signMat);
  signFront.position.set(0, -1.24, 2.05);
  const signBack = new THREE.Mesh(signGeo, signMat);
  signBack.position.set(0, -1.24, 1.91);
  signBack.rotation.y = Math.PI;
  group.add(signFront, signBack);
  disposables.push(
    { dispose: () => currentSignTex.dispose() },
    signGeo,
    signMat,
    signFrameGeo
  );

  // 5. Twin Counter-Rotating Orbital Telemetry Gyro Rings
  const rig = attachOrbitalTelemetryRig(group, 3.22, 0x06b6d4, 0x10b981);
  rig.outerRing.position.y = 1.15;
  rig.innerRing.position.y = 1.15;
  disposables.push(...rig.disposables);

  // 6. Invisible Raycast Hit Volume for reliable click/hover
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

  const setStationAppearance = (titleText: string, accentHex: string) => {
    const nextTitle = titleText.trim().slice(0, 32) || 'AI · هوش مصنوعی';
    const nextAccent = /^#[0-9a-fA-F]{6}$/.test(accentHex.trim())
      ? accentHex.trim().toUpperCase()
      : '#06B6D4';
    if (nextTitle === lastSignTitle && nextAccent === lastSignAccent) {
      return;
    }
    lastSignTitle = nextTitle;
    lastSignAccent = nextAccent;

    const prevTex = currentSignTex;
    currentSignTex = createAiSignTexture(renderer, nextTitle, nextAccent);
    signMat.map = currentSignTex;
    signMat.needsUpdate = true;
    prevTex.dispose();

    cyanGlowMat.color.set(nextAccent);
    cyanGlowMat.emissive.set(nextAccent);
  };

  return {
    group,
    hitMesh,
    neuralCoreGroup,
    coreCrystal,
    synapseOrbitGroup,
    haloRing,
    outerRing: rig.outerRing,
    innerRing: rig.innerRing,
    setStationAppearance,
    disposables,
  };
}
