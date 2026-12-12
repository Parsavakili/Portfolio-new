import * as THREE from 'three';
import { attachOrbitalTelemetryRig } from './electronicComponents';

export interface StoreStationBundle {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  emblemGroup: THREE.Group;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  disposables: Array<{ dispose: () => void }>;
}

function createStoreSignTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#041219';
    ctx.fillRect(0, 0, 512, 192);

    // Emerald & cyan storefront marquee border
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 492, 172);

    ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, 472, 152);

    // Vector shopping bag icon on left side of marquee
    ctx.save();
    ctx.translate(64, 98);
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, -24, 14, Math.PI, 0);
    ctx.stroke();

    ctx.fillStyle = '#10b981';
    ctx.fillRect(-24, -18, 48, 48);
    ctx.fillStyle = '#041219';
    ctx.fillRect(-10, -4, 20, 6);
    ctx.restore();

    // Bilingual store signage
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 42px "Outfit", "Estedad", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('STORE · فروشگاه', 112, 84);

    ctx.fillStyle = '#22d3ee';
    ctx.font = '600 20px "IBM Plex Mono", "JetBrains Mono", monospace';
    ctx.fillText('CLICK TO ENTER HARDWARE SHOP ▸', 112, 134);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 3D Orbital Storefront Pavilion & Shopping Bag Beacon
 * Distinctly readable storefront icon inside the cosmic orbital system:
 * - Stepped metallic dock pedestal + emerald deck ring
 * - Boutique awning canopy (alternating emerald & pearl storefront ribs)
 * - Floating beveled 3D shopping bag symbol with chrome arch handles
 * - Dual-sided STORE marquee signboard & orbital telemetry rings
 */
export function createStoreStationModel(
  renderer: THREE.WebGLRenderer
): StoreStationBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.48,
    metalness: 0.65,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.92,
  });
  const emeraldMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.95,
    roughness: 0.28,
    metalness: 0.55,
  });
  const pearlMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.35,
    metalness: 0.15,
  });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.7,
  });
  const bagMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.55,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.6,
    roughness: 0.2,
    metalness: 0.94,
  });
  disposables.push(
    obsidianMat,
    titaniumMat,
    emeraldMat,
    pearlMat,
    cyanGlowMat,
    bagMat,
    goldMat
  );

  // 1. Stepped octagonal dock base & glowing deck collar
  const baseGeo = new THREE.CylinderGeometry(2.35, 2.75, 0.42, 8);
  const baseMesh = new THREE.Mesh(baseGeo, obsidianMat);
  baseMesh.position.y = -1.65;
  group.add(baseMesh);

  const collarGeo = new THREE.TorusGeometry(2.48, 0.065, 10, 48);
  const collarMesh = new THREE.Mesh(collarGeo, emeraldMat);
  collarMesh.rotation.x = Math.PI / 2;
  collarMesh.position.y = -1.42;
  group.add(collarMesh);

  // 2. Pavilion Corner Columns & Window Showcase Frame
  const pillarGeo = new THREE.CylinderGeometry(0.08, 0.1, 2.05, 10);
  const pillarOffsets: Array<[number, number]> = [
    [-1.48, -1.05],
    [1.48, -1.05],
    [-1.48, 1.05],
    [1.48, 1.05],
  ];
  pillarOffsets.forEach(([px, pz]) => {
    const pillar = new THREE.Mesh(pillarGeo, titaniumMat);
    pillar.position.set(px, -0.45, pz);
    group.add(pillar);
  });

  // Interior glass display counter block
  const counterGeo = new THREE.BoxGeometry(2.4, 0.65, 1.45);
  const counterMesh = new THREE.Mesh(counterGeo, obsidianMat);
  counterMesh.position.set(0, -1.1, 0);
  group.add(counterMesh);

  const counterTrimGeo = new THREE.BoxGeometry(2.48, 0.08, 1.52);
  const counterTrim = new THREE.Mesh(counterTrimGeo, cyanGlowMat);
  counterTrim.position.set(0, -0.76, 0);
  group.add(counterTrim);

  // 3. Boutique Striped Storefront Awning Canopy (9 alternating ribs)
  const canopyRoofGeo = new THREE.BoxGeometry(3.45, 0.14, 2.5);
  const canopyRoof = new THREE.Mesh(canopyRoofGeo, obsidianMat);
  canopyRoof.position.set(0, 0.62, 0);
  group.add(canopyRoof);

  const stripeCount = 9;
  const stripeGeo = new THREE.BoxGeometry(0.36, 0.16, 0.88);
  for (let i = 0; i < stripeCount; i++) {
    const xPos = -1.44 + i * 0.36;
    const mat = i % 2 === 0 ? emeraldMat : pearlMat;

    const frontRib = new THREE.Mesh(stripeGeo, mat);
    frontRib.position.set(xPos, 0.44, 1.42);
    frontRib.rotation.x = 0.42;
    group.add(frontRib);

    const backRib = new THREE.Mesh(stripeGeo, mat);
    backRib.position.set(xPos, 0.44, -1.42);
    backRib.rotation.x = -0.42;
    group.add(backRib);
  }

  // 4. Dual-Sided Illuminated STORE Marquee Signboard on Roof Front/Back
  const signTex = createStoreSignTexture(renderer);
  const signBoardGeo = new THREE.BoxGeometry(3.8, 1.4, 0.22);
  const signFrontMat = new THREE.MeshBasicMaterial({ map: signTex });
  const signBoard = new THREE.Mesh(signBoardGeo, [
    obsidianMat,
    obsidianMat,
    obsidianMat,
    obsidianMat,
    signFrontMat,
    signFrontMat,
  ]);
  signBoard.position.set(0, 1.42, 0);
  group.add(signBoard);

  // 5. Floating Iconic 3D Shopping Bag Symbol above Marquee (rotates & bobs)
  const emblemGroup = new THREE.Group();
  emblemGroup.position.set(0, 3.15, 0);
  emblemGroup.scale.setScalar(1.38);
  group.add(emblemGroup);

  const bagBodyShape = new THREE.Shape();
  bagBodyShape.moveTo(-0.56, -0.62);
  bagBodyShape.lineTo(0.56, -0.62);
  bagBodyShape.lineTo(0.46, 0.48);
  bagBodyShape.lineTo(-0.46, 0.48);
  bagBodyShape.closePath();

  const bagBodyGeo = new THREE.ExtrudeGeometry(bagBodyShape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  bagBodyGeo.center();
  const bagMesh = new THREE.Mesh(bagBodyGeo, bagMat);
  emblemGroup.add(bagMesh);

  // Gold storefront clasp bar across bag center
  const claspGeo = new THREE.BoxGeometry(0.32, 0.14, 0.64);
  const claspMesh = new THREE.Mesh(claspGeo, goldMat);
  claspMesh.position.y = 0.06;
  emblemGroup.add(claspMesh);

  // Twin curved chrome bag handles (front & back)
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.24, 0.44, 0),
    new THREE.Vector3(-0.2, 0.88, 0),
    new THREE.Vector3(0, 1.0, 0),
    new THREE.Vector3(0.2, 0.88, 0),
    new THREE.Vector3(0.24, 0.44, 0),
  ]);
  const handleGeo = new THREE.TubeGeometry(handleCurve, 20, 0.045, 8, false);
  const handleFront = new THREE.Mesh(handleGeo, titaniumMat);
  handleFront.position.z = 0.16;
  const handleBack = new THREE.Mesh(handleGeo, titaniumMat);
  handleBack.position.z = -0.16;
  emblemGroup.add(handleFront, handleBack);

  // 6. Orbital Telemetry Rings framing the Store Station
  const rig = attachOrbitalTelemetryRig(group, 3.25, 0x10b981, 0x22d3ee);

  // 7. Generous invisible hit sphere for effortless raycast hover/click
  const hitGeo = new THREE.SphereGeometry(3.85, 14, 10);
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.position.y = 0.5;
  group.add(hitMesh);

  disposables.push(
    baseGeo,
    collarGeo,
    pillarGeo,
    counterGeo,
    counterTrimGeo,
    canopyRoofGeo,
    stripeGeo,
    signTex,
    signBoardGeo,
    signFrontMat,
    bagBodyGeo,
    claspGeo,
    handleGeo,
    hitGeo,
    hitMat,
    ...rig.disposables
  );

  return {
    group,
    hitMesh,
    emblemGroup,
    outerRing: rig.outerRing,
    innerRing: rig.innerRing,
    disposables,
  };
}
