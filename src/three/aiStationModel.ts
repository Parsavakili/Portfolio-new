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
  update: (elapsed: number) => void;
  disposables: Array<{ dispose: () => void }>;
}

// Reusable scratch vector to ensure zero GC inside the per-frame render loop
const _pulsePos = new THREE.Vector3();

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

    // Stylized wired-brain emblem on left
    ctx.save();
    ctx.translate(64, 96);

    // Subtle outer circuit ring
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();

    // Left & right stylized cerebral lobes
    ctx.strokeStyle = accentHex;
    ctx.fillStyle = 'rgba(6, 182, 212, 0.2)';
    ctx.lineWidth = 3;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(dir * 10, -2, 11, 20, dir * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Circuit wire traces radiating from the brain icon
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    const leads: Array<[number, number, number, number]> = [
      [-18, -12, -30, -18],
      [-20, 4, -32, 6],
      [18, -12, 30, -18],
      [20, 4, 32, 6],
      [0, 18, 0, 31],
    ];
    for (const [x1, y1, x2, y2] of leads) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(x2, y2, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 36px "Outfit", "Estedad", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(safeTitle, 112, 84, 375);

    ctx.fillStyle = '#34d399';
    ctx.font = '600 18px "IBM Plex Mono", "JetBrains Mono", monospace';
    ctx.fillText('NEURAL AI · SCIENCE · PORTFOLIO ▸', 112, 134);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural cortical bio-circuit albedo texture with subtle sulci veins and micro-traces.
 */
function createCortexTexture(
  renderer: THREE.WebGLRenderer,
  accentHex = '#06b6d4'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#13314a');
    grad.addColorStop(0.5, '#1b4761');
    grad.addColorStop(1, '#10283d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Organic folded ridge shading bands
    ctx.strokeStyle = 'rgba(224, 247, 255, 0.22)';
    ctx.lineWidth = 4;
    for (let y = 12; y < 256; y += 22) {
      ctx.beginPath();
      for (let x = 0; x <= 256; x += 8) {
        const wave = Math.sin(x * 0.07 + y * 0.14) * 6 + Math.cos(x * 0.035 - y * 0.08) * 4;
        if (x === 0) ctx.moveTo(x, y + wave);
        else ctx.lineTo(x, y + wave);
      }
      ctx.stroke();
    }

    // Subtle micro-circuit traces etched across the cybernetic cortex
    ctx.strokeStyle = accentHex;
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 16; i++) {
      const sx = (i * 47) % 240 + 8;
      const sy = (i * 71) % 240 + 8;
      const mx = sx + ((i % 2 === 0 ? 1 : -1) * 28);
      const my = sy + 14;
      const ex = mx + ((i % 3 === 0 ? 1 : -1) * 20);
      const ey = my;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(mx, my);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ex, ey, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#34d399';
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedurally sculpts an anatomically recognizable cerebral hemisphere
 * (left: side = -1, right: side = 1) with gyri ridges, sulci grooves,
 * frontal taper, temporal lobe bulge, and flattened medial fissure wall.
 */
function createBrainHemisphereGeometry(side: -1 | 1): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 38, 28);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);

    // Flatten medial wall facing the central longitudinal fissure (x = 0)
    const isMedial = nx * side < 0;
    const xScale = isMedial ? 0.14 : 0.62;
    let x = nx * xScale;

    // Elongated anterior (+Z frontal) to posterior (-Z occipital) dome
    let y = ny * 0.78;
    let z = nz * 1.18;

    // Taper the frontal lobe slightly narrower & gently arched
    if (nz > 0.15) {
      const frontT = (nz - 0.15) / 0.85;
      x *= 1 - frontT * 0.24;
      y *= 1 - frontT * 0.14;
    }

    // Flatten inferior ventral surface slightly while creating temporal lobe bulge on outer-lower flank
    if (ny < 0) {
      y *= 0.84;
    }
    const temporalMask =
      Math.max(0, 1 - Math.hypot((ny + 0.26) * 2.1, (nz - 0.04) * 1.55)) *
      Math.max(0, nx * side);
    x += side * temporalMask * 0.18;
    y -= temporalMask * 0.06;

    // Slight posterior occipital overhang
    if (nz < -0.35 && ny > -0.1) {
      const occT = (-nz - 0.35) / 0.65;
      y += occT * 0.06;
    }

    // Multi-frequency gyri & sulci cortical folds (deep crisp valleys, rounded puffy ridges)
    // Fade fold depth on the flat medial fissure wall so the center split stays crisp
    const foldWeight = isMedial ? 0.18 : 1.0;
    const warpX = nx * 5.2 + Math.sin(nz * 4.4 + ny * 3.1) * 0.75;
    const warpY = ny * 5.6 + Math.cos(nx * 4.8 - nz * 3.7) * 0.7;
    const warpZ = nz * 6.4 + Math.sin(ny * 4.2 + nx * 3.4) * 0.75;

    const ridge1 = 1 - Math.abs(Math.sin(warpX * 1.15 + warpZ * 0.95));
    const ridge2 = 1 - Math.abs(Math.sin(warpY * 1.35 - warpZ * 1.1 + side * 0.6));
    const ridge3 = 0.5 + 0.5 * Math.cos(warpX * 1.7 + warpY * 1.4 - warpZ * 0.8);
    const cortexDisp = ((ridge1 * 0.52 + ridge2 * 0.34 + ridge3 * 0.14) - 0.52) * 0.125 * foldWeight;

    // Push outward roughly along the local surface normal
    const radialLen = Math.hypot(x, y, z) || 1;
    x += (x / radialLen) * cortexDisp;
    y += (y / radialLen) * cortexDisp;
    z += (z / radialLen) * cortexDisp;

    // Shift hemisphere outward from longitudinal fissure so the central cleft reads unmistakably
    x += side * 0.34;

    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Procedurally sculpts a horizontally striated cerebellum lobe (مخچه).
 */
function createCerebellumLobeGeometry(side: -1 | 1): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.32, 22, 18);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i) * 1.15;
    let y = pos.getY(i) * 0.74;
    let z = pos.getZ(i) * 0.96;

    // Fine horizontal cerebellar folia striations
    const striation = Math.sin(y * 42 + z * 8) * 0.018;
    x += (x >= 0 ? 1 : -1) * striation * 0.6;
    z += striation;

    pos.setXYZ(i, x + side * 0.29, y - 0.48, z - 0.68);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a compact cybernetic neural plug socket aligned radially onto the brain cortex.
 */
function createNeuralPort(
  position: THREE.Vector3,
  socketGeo: THREE.BufferGeometry,
  collarGeo: THREE.BufferGeometry,
  metalMat: THREE.Material,
  glowMat: THREE.Material
): THREE.Group {
  const port = new THREE.Group();
  port.position.copy(position);

  // Align cylinder +Y axis radially outward from the brain center
  const dir = position.clone().normalize();
  port.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

  const socket = new THREE.Mesh(socketGeo, metalMat);
  const collar = new THREE.Mesh(collarGeo, glowMat);
  collar.position.y = 0.03;
  collar.rotation.x = Math.PI / 2;
  port.add(socket, collar);
  return port;
}

/**
 * 3D Orbital AI Wired Cybernetic Brain Observatory
 * Bespoke composite procedural station inside the 3D Solar System:
 * - Stepped octagonal obsidian & satin-alloy quantum deck with 4 perimeter terminal pylons & umbilical power cables
 * - Anatomically sculpted dual-hemisphere 3D brain (gyri/sulci folds, cerebellum, brainstem, corpus callosum glow core)
 * - Full 3D neural wiring harness: cortical plug sockets, sweeping copper/armored/fiber-optic cables into a CPU collector collar,
 *   and inter-hemispheric patch wires with live animated electrical signal pulses
 * - Dual-sided bilingual AI · هوش مصنوعی marquee signboard & twin counter-rotating gyro rings
 */
export function createAiStationModel(
  renderer: THREE.WebGLRenderer
): AiStationBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Varied PBR material palette (roughness delta >= 0.25 across adjacent materials)
  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x0b1526,
    roughness: 0.72,
    metalness: 0.22,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.26,
    metalness: 0.62,
  });
  const copperWireMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0x92400e,
    emissiveIntensity: 0.28,
    roughness: 0.24,
    metalness: 0.85,
  });
  const darkCableMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.58,
    metalness: 0.35,
  });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.45,
    roughness: 0.2,
    metalness: 0.22,
  });
  const emeraldGlowMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.3,
    roughness: 0.22,
    metalness: 0.2,
  });
  const amberAccentMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.85,
    roughness: 0.28,
    metalness: 0.3,
  });

  let currentCortexTex = createCortexTexture(renderer, '#06b6d4');
  const brainCortexMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    map: currentCortexTex,
    emissive: 0x0891b2,
    emissiveIntensity: 0.42,
    roughness: 0.38,
    metalness: 0.24,
  });
  const cerebellumMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0e7490,
    emissiveIntensity: 0.34,
    roughness: 0.48,
    metalness: 0.28,
  });
  const brainstemMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    emissive: 0x0e7490,
    emissiveIntensity: 0.22,
    roughness: 0.42,
    metalness: 0.52,
  });

  disposables.push(
    obsidianMat,
    alloyMat,
    copperWireMat,
    darkCableMat,
    cyanGlowMat,
    emeraldGlowMat,
    amberAccentMat,
    brainCortexMat,
    cerebellumMat,
    brainstemMat,
    { dispose: () => currentCortexTex.dispose() }
  );

  // 1. Stepped octagonal neural observatory plinth & base power cables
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

  const emitterRingGeo = new THREE.TorusGeometry(0.92, 0.05, 10, 40);
  const emitterRing = new THREE.Mesh(emitterRingGeo, emeraldGlowMat);
  emitterRing.rotation.x = Math.PI / 2;
  emitterRing.position.set(0, 0.14, 0);
  group.add(emitterRing);

  // 4 neural terminal pylons + curved deck power umbilicals feeding the central inductive ring
  const pylonGeo = new THREE.CylinderGeometry(0.06, 0.09, 0.68, 10);
  const crystalTipGeo = new THREE.OctahedronGeometry(0.11, 0);
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const px = cosA * 1.98;
    const pz = sinA * 1.98;

    const pylon = new THREE.Mesh(pylonGeo, alloyMat);
    pylon.position.set(px, 0.26, pz);
    group.add(pylon);

    const tip = new THREE.Mesh(
      crystalTipGeo,
      i % 2 === 0 ? cyanGlowMat : emeraldGlowMat
    );
    tip.position.set(px, 0.66, pz);
    group.add(tip);

    // Base power cable curving cleanly from each pylon down across the deck to the central emitter ring
    const deckWireCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cosA * 1.9, 0.44, sinA * 1.9),
      new THREE.Vector3(cosA * 1.52, 0.28, sinA * 1.52),
      new THREE.Vector3(cosA * 1.18, 0.14, sinA * 1.18),
      new THREE.Vector3(cosA * 0.92, 0.14, sinA * 0.92),
    ]);
    const deckWireGeo = new THREE.TubeGeometry(deckWireCurve, 18, 0.034, 7, false);
    const deckWireMesh = new THREE.Mesh(
      deckWireGeo,
      i % 2 === 0 ? copperWireMat : darkCableMat
    );
    group.add(deckWireMesh);
    disposables.push(deckWireGeo);
  }
  disposables.push(baseGeo, deckGeo, collarGeo, emitterRingGeo, pylonGeo, crystalTipGeo);

  // 2. Central Levitating Wired 3D Cybernetic Brain Assembly
  const neuralCoreGroup = new THREE.Group();
  neuralCoreGroup.position.set(0, 1.72, 0);
  group.add(neuralCoreGroup);

  // Left & Right sculpted cerebral hemispheres
  const leftHemiGeo = createBrainHemisphereGeometry(-1);
  const rightHemiGeo = createBrainHemisphereGeometry(1);
  const leftHemi = new THREE.Mesh(leftHemiGeo, brainCortexMat);
  const rightHemi = new THREE.Mesh(rightHemiGeo, brainCortexMat);
  neuralCoreGroup.add(leftHemi, rightHemi);

  // Twin striated cerebellum lobes at lower rear
  const leftCerebGeo = createCerebellumLobeGeometry(-1);
  const rightCerebGeo = createCerebellumLobeGeometry(1);
  const leftCereb = new THREE.Mesh(leftCerebGeo, cerebellumMat);
  const rightCereb = new THREE.Mesh(rightCerebGeo, cerebellumMat);
  neuralCoreGroup.add(leftCereb, rightCereb);

  // Tapered brainstem descending into the cybernetic CPU collector bus
  const stemGeo = new THREE.CylinderGeometry(0.24, 0.16, 0.68, 14);
  const stemMesh = new THREE.Mesh(stemGeo, brainstemMat);
  stemMesh.position.set(0, -0.78, -0.22);
  stemMesh.rotation.x = 0.2;
  neuralCoreGroup.add(stemMesh);

  // Machined metallic neural CPU collector collar beneath the brainstem (where all brain wires terminate)
  const cpuHubGeo = new THREE.CylinderGeometry(0.46, 0.38, 0.18, 12);
  const cpuHub = new THREE.Mesh(cpuHubGeo, alloyMat);
  cpuHub.position.set(0, -1.06, -0.14);
  neuralCoreGroup.add(cpuHub);

  const cpuRingGeo = new THREE.TorusGeometry(0.48, 0.04, 10, 32);
  const cpuRing = new THREE.Mesh(cpuRingGeo, cyanGlowMat);
  cpuRing.rotation.x = Math.PI / 2;
  cpuRing.position.set(0, -1.06, -0.14);
  neuralCoreGroup.add(cpuRing);

  // Glowing inner corpus-callosum neural core nestled inside the longitudinal fissure
  // (also serves as `coreCrystal` for backwards-compatible gentle inner spin)
  const coreGeo = new THREE.OctahedronGeometry(0.26, 1);
  const coreCrystal = new THREE.Mesh(coreGeo, emeraldGlowMat);
  coreCrystal.position.set(0, 0.08, 0.02);
  neuralCoreGroup.add(coreCrystal);

  // Equatorial neural telemetry halo ring framing the wired brain
  const haloGeo = new THREE.TorusGeometry(1.52, 0.042, 12, 52);
  const haloRing = new THREE.Mesh(haloGeo, emeraldGlowMat);
  haloRing.rotation.x = Math.PI / 2 - 0.3;
  neuralCoreGroup.add(haloRing);

  disposables.push(
    leftHemiGeo,
    rightHemiGeo,
    leftCerebGeo,
    rightCerebGeo,
    stemGeo,
    cpuHubGeo,
    cpuRingGeo,
    coreGeo,
    haloGeo
  );

  // 2b. 3D Neural Wiring Harness (Cortical Sockets + Curved Cables + Animated Pulses)
  const portSocketGeo = new THREE.CylinderGeometry(0.055, 0.068, 0.09, 10);
  const portCollarGeo = new THREE.TorusGeometry(0.062, 0.015, 8, 16);
  const pulseSphereGeo = new THREE.SphereGeometry(0.048, 10, 8);
  disposables.push(portSocketGeo, portCollarGeo, pulseSphereGeo);

  const animatedPulses: Array<{
    mesh: THREE.Mesh;
    curve: THREE.CatmullRomCurve3;
    speed: number;
    offset: number;
  }> = [];

  const addWiredConduit = (
    points: THREE.Vector3[],
    radius: number,
    wireMat: THREE.Material,
    portGlowMat: THREE.Material,
    pulseMat: THREE.Material | null,
    pulseSpeed = 0.42,
    pulseOffset = 0
  ) => {
    const curve = new THREE.CatmullRomCurve3(points);
    const tubeGeo = new THREE.TubeGeometry(curve, 24, radius, 8, false);
    const tubeMesh = new THREE.Mesh(tubeGeo, wireMat);
    neuralCoreGroup.add(tubeMesh);
    disposables.push(tubeGeo);

    // Mount cybernetic jack socket at cortical entry point
    const entryPort = createNeuralPort(
      points[0],
      portSocketGeo,
      portCollarGeo,
      alloyMat,
      portGlowMat
    );
    neuralCoreGroup.add(entryPort);

    if (pulseMat) {
      const pulseMesh = new THREE.Mesh(pulseSphereGeo, pulseMat);
      neuralCoreGroup.add(pulseMesh);
      animatedPulses.push({
        mesh: pulseMesh,
        curve,
        speed: pulseSpeed,
        offset: pulseOffset,
      });
    }
  };

  // 5 symmetric pairs of cortical wires routing from brain lobes down into the CPU collector hub
  const hubY = -1.06;
  const hubZ = -0.14;
  for (const side of [-1, 1] as const) {
    const phaseShift = side === -1 ? 0 : 0.45;

    // 1) Frontal lobe fiber-optic conduit (cyan glow)
    addWiredConduit(
      [
        new THREE.Vector3(side * 0.44, 0.24, 0.94),
        new THREE.Vector3(side * 0.78, 0.16, 1.04),
        new THREE.Vector3(side * 0.98, -0.34, 0.62),
        new THREE.Vector3(side * 0.64, -0.84, 0.22),
        new THREE.Vector3(side * 0.34, hubY, hubZ + 0.26),
      ],
      0.028,
      cyanGlowMat,
      cyanGlowMat,
      amberAccentMat,
      0.46,
      0.1 + phaseShift
    );

    // 2) Parietal crown main copper bus wire
    addWiredConduit(
      [
        new THREE.Vector3(side * 0.56, 0.64, 0.12),
        new THREE.Vector3(side * 0.98, 0.62, 0.14),
        new THREE.Vector3(side * 1.18, -0.05, 0.02),
        new THREE.Vector3(side * 0.84, -0.78, -0.08),
        new THREE.Vector3(side * 0.44, hubY, hubZ),
      ],
      0.032,
      copperWireMat,
      emeraldGlowMat,
      cyanGlowMat,
      0.38,
      0.32 + phaseShift
    );

    // 3) Temporal side armored telemetry wire
    addWiredConduit(
      [
        new THREE.Vector3(side * 0.88, -0.08, 0.24),
        new THREE.Vector3(side * 1.12, -0.26, 0.16),
        new THREE.Vector3(side * 0.92, -0.72, -0.02),
        new THREE.Vector3(side * 0.42, hubY, hubZ + 0.12),
      ],
      0.026,
      darkCableMat,
      cyanGlowMat,
      emeraldGlowMat,
      0.52,
      0.64 + phaseShift
    );

    // 4) Occipital rear emerald neural cable
    addWiredConduit(
      [
        new THREE.Vector3(side * 0.48, 0.26, -0.96),
        new THREE.Vector3(side * 0.78, 0.14, -1.16),
        new THREE.Vector3(side * 0.74, -0.58, -1.04),
        new THREE.Vector3(side * 0.46, -0.96, -0.56),
        new THREE.Vector3(side * 0.28, hubY, hubZ - 0.34),
      ],
      0.028,
      emeraldGlowMat,
      emeraldGlowMat,
      cyanGlowMat,
      0.41,
      0.82 + phaseShift
    );

    // 5) Upper rear-parietal copper feeder cable
    addWiredConduit(
      [
        new THREE.Vector3(side * 0.42, 0.62, -0.54),
        new THREE.Vector3(side * 0.82, 0.52, -0.72),
        new THREE.Vector3(side * 0.98, -0.24, -0.66),
        new THREE.Vector3(side * 0.56, -0.88, -0.38),
        new THREE.Vector3(side * 0.38, hubY, hubZ - 0.2),
      ],
      0.024,
      copperWireMat,
      amberAccentMat,
      null
    );
  }

  // 3 Inter-hemispheric bridge patch cables arching cleanly across the central fissure
  const bridgeSpecs: Array<{
    z: number;
    yStart: number;
    yPeak: number;
    xSpan: number;
    mat: THREE.Material;
    offset: number;
  }> = [
    { z: 0.58, yStart: 0.56, yPeak: 0.86, xSpan: 0.38, mat: cyanGlowMat, offset: 0.0 },
    { z: 0.0, yStart: 0.72, yPeak: 1.02, xSpan: 0.44, mat: copperWireMat, offset: 0.35 },
    { z: -0.56, yStart: 0.6, yPeak: 0.88, xSpan: 0.4, mat: emeraldGlowMat, offset: 0.7 },
  ];

  for (const b of bridgeSpecs) {
    const pLeft = new THREE.Vector3(-b.xSpan, b.yStart, b.z);
    const pMid = new THREE.Vector3(0, b.yPeak, b.z);
    const pRight = new THREE.Vector3(b.xSpan, b.yStart, b.z);
    const bridgeCurve = new THREE.CatmullRomCurve3([pLeft, pMid, pRight]);
    const bridgeGeo = new THREE.TubeGeometry(bridgeCurve, 18, 0.025, 8, false);
    const bridgeMesh = new THREE.Mesh(bridgeGeo, b.mat);
    neuralCoreGroup.add(bridgeMesh);
    disposables.push(bridgeGeo);

    neuralCoreGroup.add(
      createNeuralPort(pLeft, portSocketGeo, portCollarGeo, alloyMat, cyanGlowMat),
      createNeuralPort(pRight, portSocketGeo, portCollarGeo, alloyMat, emeraldGlowMat)
    );

    const bridgePulse = new THREE.Mesh(pulseSphereGeo, amberAccentMat);
    neuralCoreGroup.add(bridgePulse);
    animatedPulses.push({
      mesh: bridgePulse,
      curve: bridgeCurve,
      speed: 0.55,
      offset: b.offset,
    });
  }

  // 3. Orbiting Synapse Data-Packet Satellites
  const synapseOrbitGroup = new THREE.Group();
  synapseOrbitGroup.position.set(0, 1.72, 0);
  group.add(synapseOrbitGroup);

  const beaconGeo = new THREE.OctahedronGeometry(0.16, 0);
  const ringFinGeo = new THREE.TorusGeometry(0.26, 0.024, 8, 20);
  for (let i = 0; i < 3; i++) {
    const theta = (i / 3) * Math.PI * 2;
    const r = 1.88;
    const beaconPivot = new THREE.Group();
    beaconPivot.position.set(
      Math.cos(theta) * r,
      Math.sin(theta * 2) * 0.26,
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
  rig.outerRing.position.y = 1.2;
  rig.innerRing.position.y = 1.2;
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
  hitMesh.position.y = 1.2;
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

    const prevSignTex = currentSignTex;
    currentSignTex = createAiSignTexture(renderer, nextTitle, nextAccent);
    signMat.map = currentSignTex;
    signMat.needsUpdate = true;
    prevSignTex.dispose();

    const prevCortexTex = currentCortexTex;
    currentCortexTex = createCortexTexture(renderer, nextAccent);
    brainCortexMat.map = currentCortexTex;
    brainCortexMat.emissive.set(nextAccent);
    brainCortexMat.needsUpdate = true;
    prevCortexTex.dispose();

    cyanGlowMat.color.set(nextAccent);
    cyanGlowMat.emissive.set(nextAccent);
  };

  const update = (elapsed: number) => {
    // Animate electrical neural pulses gliding cleanly along every cortical wire & bridge
    for (let i = 0; i < animatedPulses.length; i++) {
      const p = animatedPulses[i];
      const u = (elapsed * p.speed + p.offset) % 1;
      p.curve.getPointAt(u, _pulsePos);
      p.mesh.position.copy(_pulsePos);
      const pulseScale = 0.78 + 0.35 * Math.sin(elapsed * 5.0 + i * 1.3);
      p.mesh.scale.setScalar(pulseScale);
    }

    // Subtle living neural cortex emissive breathing
    brainCortexMat.emissiveIntensity = 0.36 + 0.14 * Math.sin(elapsed * 2.2);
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
    update,
    disposables,
  };
}
