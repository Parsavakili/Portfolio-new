import * as THREE from 'three';

export interface ProceduralAssetBundle {
  group: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
}

function isCompactDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.innerWidth < 900 ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
  );
}

function createSilkscreenTexture(
  renderer: THREE.WebGLRenderer,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  width = 512,
  height = 512
): THREE.CanvasTexture {
  const scale = isCompactDevice() ? 0.5 : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(128, Math.round(width * scale));
  canvas.height = Math.max(128, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (scale !== 1) {
      ctx.scale(scale, scale);
    }
    draw(ctx, width, height);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), isCompactDevice() ? 2 : 4);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1. STM32 LQFP-64 Microcontroller Chip (Composite Multi-Part PBR Model)
 */
export function createMicrocontrollerModel(
  renderer: THREE.WebGLRenderer
): ProceduralAssetBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const topTex = createSilkscreenTexture(renderer, (ctx, w, h) => {
    ctx.fillStyle = '#141923';
    ctx.fillRect(0, 0, w, h);

    // Subtle matte grain
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.12)';
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, w - 40, h - 40);

    // Pin-1 alignment dimple
    ctx.beginPath();
    ctx.arc(68, 68, 18, 0, Math.PI * 2);
    ctx.fillStyle = '#0A0E17';
    ctx.fill();
    ctx.strokeStyle = '#00E5FF';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Laser-etched markings
    ctx.fillStyle = '#E2E8F0';
    ctx.font = 'bold 46px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('STM32F103', w / 2, h / 2 - 22);

    ctx.fillStyle = '#00E5FF';
    ctx.font = '600 28px "JetBrains Mono", monospace';
    ctx.fillText('ARM CORTEX-M3', w / 2, h / 2 + 28);

    ctx.fillStyle = '#10B981';
    ctx.font = '500 22px "JetBrains Mono", monospace';
    ctx.fillText('CAN · 72MHz · LQFP64', w / 2, h / 2 + 78);
  });
  disposables.push(topTex);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x161b26,
    roughness: 0.72,
    metalness: 0.12,
  });
  const topMat = new THREE.MeshStandardMaterial({
    map: topTex,
    roughness: 0.58,
    metalness: 0.18,
  });
  const leadMat = new THREE.MeshStandardMaterial({
    color: 0xdbe4ee,
    roughness: 0.2,
    metalness: 0.94,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe6b84c,
    roughness: 0.22,
    metalness: 0.96,
  });
  disposables.push(bodyMat, topMat, leadMat, goldMat);

  // Main epoxy body
  const bodyGeo = new THREE.BoxGeometry(1.7, 0.24, 1.7);
  const bodyMesh = new THREE.Mesh(bodyGeo, [
    bodyMat,
    bodyMat,
    topMat,
    bodyMat,
    bodyMat,
    bodyMat,
  ]);
  group.add(bodyMesh);
  disposables.push(bodyGeo);

  // Beveled upper step
  const capGeo = new THREE.BoxGeometry(1.52, 0.05, 1.52);
  const capMesh = new THREE.Mesh(capGeo, topMat);
  capMesh.position.y = 0.13;
  group.add(capMesh);
  disposables.push(capGeo);

  // Exposed copper thermal pad underneath
  const padGeo = new THREE.BoxGeometry(0.9, 0.03, 0.9);
  const padMesh = new THREE.Mesh(padGeo, goldMat);
  padMesh.position.y = -0.125;
  group.add(padMesh);
  disposables.push(padGeo);

  // 4x12 Gull-wing metallic pins using InstancedMesh for single draw call
  const pinsPerSide = 12;
  const totalPins = pinsPerSide * 4;
  const pinHorizGeo = new THREE.BoxGeometry(0.24, 0.04, 0.055);
  const pinFootGeo = new THREE.BoxGeometry(0.08, 0.11, 0.055);
  disposables.push(pinHorizGeo, pinFootGeo);

  const pinHorizInst = new THREE.InstancedMesh(pinHorizGeo, leadMat, totalPins);
  const pinFootInst = new THREE.InstancedMesh(pinFootGeo, leadMat, totalPins);

  const dummy = new THREE.Object3D();
  let idx = 0;
  for (let side = 0; side < 4; side++) {
    const angle = (side * Math.PI) / 2;
    for (let i = 0; i < pinsPerSide; i++) {
      const offset = -0.68 + (i / (pinsPerSide - 1)) * 1.36;

      // Upper shoulder
      dummy.position.set(0.95, -0.02, offset);
      dummy.rotation.set(0, 0, 0);
      dummy.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
      dummy.rotation.y = angle;
      dummy.updateMatrix();
      pinHorizInst.setMatrixAt(idx, dummy.matrix);

      // Lower bent foot
      dummy.position.set(1.06, -0.08, offset);
      dummy.rotation.set(0, 0, 0);
      dummy.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
      dummy.rotation.y = angle;
      dummy.updateMatrix();
      pinFootInst.setMatrixAt(idx, dummy.matrix);

      idx++;
    }
  }
  pinHorizInst.instanceMatrix.needsUpdate = true;
  pinFootInst.instanceMatrix.needsUpdate = true;
  pinHorizInst.computeBoundingSphere();
  pinFootInst.computeBoundingSphere();
  group.add(pinHorizInst, pinFootInst);

  return { group, disposables };
}

/**
 * 2. MiniCCS USB-to-CAN 2-Layer PCB Board Assembly (Composite Multi-Part Model)
 */
export function createPcbBoardModel(
  renderer: THREE.WebGLRenderer
): ProceduralAssetBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const pcbTex = createSilkscreenTexture(
    renderer,
    (ctx, w, h) => {
      // Deep emerald-obsidian solder mask
      ctx.fillStyle = '#072227';
      ctx.fillRect(0, 0, w, h);

      // Subtle copper ground-plane hatch
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.14)';
      ctx.lineWidth = 2;
      for (let x = 0; x < w; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 24) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Differential CAN bus copper traces
      ctx.strokeStyle = '#00E5FF';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(60, 110);
      ctx.lineTo(180, 110);
      ctx.lineTo(220, 150);
      ctx.lineTo(440, 150);
      ctx.stroke();

      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(60, 145);
      ctx.lineTo(170, 145);
      ctx.lineTo(210, 185);
      ctx.lineTo(440, 185);
      ctx.stroke();

      // Gold via rings
      const vias = [
        [95, 68],
        [150, 210],
        [330, 68],
        [390, 212],
        [455, 85],
        [455, 200],
      ];
      vias.forEach(([vx, vy]) => {
        ctx.beginPath();
        ctx.arc(vx, vy, 10, 0, Math.PI * 2);
        ctx.fillStyle = '#E6B84C';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(vx, vy, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#061217';
        ctx.fill();
      });

      // Silkscreen branding
      ctx.fillStyle = '#F1F5F9';
      ctx.font = 'bold 28px "JetBrains Mono", monospace';
      ctx.fillText('MiniCCS · CAN-USB', 28, 52);

      ctx.fillStyle = '#00E5FF';
      ctx.font = '600 18px "JetBrains Mono", monospace';
      ctx.fillText('HS-CAN / FT-CAN · 120R', 28, 240);
    },
    512,
    256
  );
  disposables.push(pcbTex);

  const boardMat = new THREE.MeshStandardMaterial({
    map: pcbTex,
    roughness: 0.42,
    metalness: 0.25,
  });
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0x0b3a3d,
    roughness: 0.7,
    metalness: 0.1,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xd9e2ec,
    roughness: 0.2,
    metalness: 0.94,
  });
  const icMat = new THREE.MeshStandardMaterial({
    color: 0x151922,
    roughness: 0.75,
    metalness: 0.12,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe6b84c,
    roughness: 0.22,
    metalness: 0.96,
  });
  const cyanLedMat = new THREE.MeshStandardMaterial({
    color: 0x00e5ff,
    emissive: 0x00e5ff,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });
  const emeraldLedMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  disposables.push(boardMat, edgeMat, metalMat, icMat, goldMat, cyanLedMat, emeraldLedMat);

  // FR-4 PCB Substrate
  const boardGeo = new THREE.BoxGeometry(2.6, 0.12, 1.3);
  const boardMesh = new THREE.Mesh(boardGeo, [
    edgeMat,
    edgeMat,
    boardMat,
    edgeMat,
    edgeMat,
    edgeMat,
  ]);
  group.add(boardMesh);
  disposables.push(boardGeo);

  // USB-A Metallic Plug Housing
  const usbGeo = new THREE.BoxGeometry(0.68, 0.28, 0.66);
  const usbMesh = new THREE.Mesh(usbGeo, metalMat);
  usbMesh.position.set(-1.55, 0.08, 0);
  group.add(usbMesh);
  disposables.push(usbGeo);

  // Central STM32 IC on PCB
  const mcuGeo = new THREE.BoxGeometry(0.62, 0.14, 0.62);
  const mcuMesh = new THREE.Mesh(mcuGeo, icMat);
  mcuMesh.position.set(-0.08, 0.13, 0);
  group.add(mcuMesh);
  disposables.push(mcuGeo);

  // Dual CAN Transceiver ICs
  const phyGeo = new THREE.BoxGeometry(0.32, 0.11, 0.24);
  const phy1 = new THREE.Mesh(phyGeo, icMat);
  phy1.position.set(0.55, 0.11, -0.26);
  const phy2 = new THREE.Mesh(phyGeo, icMat);
  phy2.position.set(0.55, 0.11, 0.26);
  group.add(phy1, phy2);
  disposables.push(phyGeo);

  // 1206 Termination Resistors + Gold Pads
  const smdGeo = new THREE.BoxGeometry(0.18, 0.08, 0.1);
  const res1 = new THREE.Mesh(smdGeo, goldMat);
  res1.position.set(0.88, 0.1, -0.14);
  const res2 = new THREE.Mesh(smdGeo, goldMat);
  res2.position.set(0.88, 0.1, 0.14);
  group.add(res1, res2);
  disposables.push(smdGeo);

  // 4-Pin CAN Terminal Header Block
  const hdrGeo = new THREE.BoxGeometry(0.28, 0.34, 0.92);
  const hdrMesh = new THREE.Mesh(hdrGeo, icMat);
  hdrMesh.position.set(1.16, 0.22, 0);
  group.add(hdrMesh);
  disposables.push(hdrGeo);

  const pinGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.24, 10);
  disposables.push(pinGeo);
  [-0.3, -0.1, 0.1, 0.3].forEach((zPos) => {
    const pin = new THREE.Mesh(pinGeo, goldMat);
    pin.rotation.z = Math.PI / 2;
    pin.position.set(1.36, 0.22, zPos);
    group.add(pin);
  });

  // Status SMD LEDs (TX/RX CAN indicators)
  const ledGeo = new THREE.BoxGeometry(0.11, 0.07, 0.08);
  const led1 = new THREE.Mesh(ledGeo, cyanLedMat);
  led1.position.set(-0.75, 0.1, -0.35);
  const led2 = new THREE.Mesh(ledGeo, emeraldLedMat);
  led2.position.set(-0.75, 0.1, 0.35);
  group.add(led1, led2);
  disposables.push(ledGeo);

  return { group, disposables };
}

/**
 * 3. Axial Carbon-Film Resistor (LatheGeometry Body + Color Bands + Bent Leads)
 */
export function createResistorModel(): ProceduralAssetBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Contoured ceramic dumbbell profile via LatheGeometry
  const points = [
    new THREE.Vector2(0.05, -0.78),
    new THREE.Vector2(0.28, -0.74),
    new THREE.Vector2(0.32, -0.58),
    new THREE.Vector2(0.25, -0.34),
    new THREE.Vector2(0.25, 0.34),
    new THREE.Vector2(0.32, 0.58),
    new THREE.Vector2(0.28, 0.74),
    new THREE.Vector2(0.05, 0.78),
  ];
  const bodyGeo = new THREE.LatheGeometry(points, 28);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xd9b382,
    roughness: 0.52,
    metalness: 0.08,
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.rotation.z = Math.PI / 2;
  group.add(bodyMesh);
  disposables.push(bodyGeo, bodyMat);

  // Precision color bands (Brown, Black, Red, Gold — 1k Ohm ±5%)
  const bandSpecs = [
    { x: -0.38, color: 0x7c3f1c, metalness: 0.05 },
    { x: -0.14, color: 0x111827, metalness: 0.05 },
    { x: 0.1, color: 0xdc2626, metalness: 0.05 },
    { x: 0.38, color: 0xe6b84c, metalness: 0.9 },
  ];
  const bandGeo = new THREE.CylinderGeometry(0.262, 0.262, 0.11, 24);
  disposables.push(bandGeo);

  bandSpecs.forEach((b) => {
    const bMat = new THREE.MeshStandardMaterial({
      color: b.color,
      roughness: b.metalness > 0.5 ? 0.22 : 0.45,
      metalness: b.metalness,
    });
    const band = new THREE.Mesh(bandGeo, bMat);
    band.rotation.z = Math.PI / 2;
    band.position.x = b.x;
    group.add(band);
    disposables.push(bMat);
  });

  // Bent axial metallic copper-tinned leads via TubeGeometry
  const leadMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.18,
    metalness: 0.95,
  });
  disposables.push(leadMat);

  const leftCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.76, 0, 0),
    new THREE.Vector3(-1.25, 0, 0),
    new THREE.Vector3(-1.38, -0.12, 0),
    new THREE.Vector3(-1.4, -0.68, 0),
  ]);
  const rightCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.76, 0, 0),
    new THREE.Vector3(1.25, 0, 0),
    new THREE.Vector3(1.38, -0.12, 0),
    new THREE.Vector3(1.4, -0.68, 0),
  ]);
  const leftLeadGeo = new THREE.TubeGeometry(leftCurve, 18, 0.045, 10, false);
  const rightLeadGeo = new THREE.TubeGeometry(rightCurve, 18, 0.045, 10, false);
  group.add(new THREE.Mesh(leftLeadGeo, leadMat), new THREE.Mesh(rightLeadGeo, leadMat));
  disposables.push(leftLeadGeo, rightLeadGeo);

  return { group, disposables };
}

/**
 * 4. Electrolytic Aluminum Capacitor (Composite PBR Can + Polarity Stripe + Vent Top)
 */
export function createCapacitorModel(
  renderer: THREE.WebGLRenderer
): ProceduralAssetBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const sleeveTex = createSilkscreenTexture(renderer, (ctx, w, h) => {
    ctx.fillStyle = '#0B162C';
    ctx.fillRect(0, 0, w, h);

    // Polarity negative stripe
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(36, 0, 74, h);
    ctx.fillStyle = '#0A0E17';
    ctx.font = 'bold 42px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (let y = 85; y < h; y += 110) {
      ctx.fillText('−', 73, y);
    }

    // Technical capacitor ratings
    ctx.fillStyle = '#00E5FF';
    ctx.font = 'bold 40px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('470µF', 155, 195);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 30px "JetBrains Mono", monospace';
    ctx.fillText('35V · 105°C', 155, 255);

    ctx.fillStyle = '#10B981';
    ctx.font = '500 24px "JetBrains Mono", monospace';
    ctx.fillText('LOW ESR', 155, 310);
  });
  disposables.push(sleeveTex);

  const sleeveMat = new THREE.MeshStandardMaterial({
    map: sleeveTex,
    roughness: 0.36,
    metalness: 0.45,
  });
  const aluMat = new THREE.MeshStandardMaterial({
    color: 0xdbe4ee,
    roughness: 0.2,
    metalness: 0.94,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x11151d,
    roughness: 0.88,
    metalness: 0.05,
  });
  disposables.push(sleeveMat, aluMat, rubberMat);

  // Main cylindrical body
  const canGeo = new THREE.CylinderGeometry(0.56, 0.56, 1.48, 32, 1, true);
  const canMesh = new THREE.Mesh(canGeo, sleeveMat);
  group.add(canMesh);
  disposables.push(canGeo);

  // Brushed aluminum scored top vent plate
  const topGeo = new THREE.CylinderGeometry(0.52, 0.56, 0.08, 32);
  const topMesh = new THREE.Mesh(topGeo, aluMat);
  topMesh.position.y = 0.74;
  group.add(topMesh);
  disposables.push(topGeo);

  // Top vent score cross grooves
  const grooveGeo = new THREE.BoxGeometry(0.68, 0.02, 0.04);
  const g1 = new THREE.Mesh(grooveGeo, rubberMat);
  g1.position.y = 0.785;
  const g2 = new THREE.Mesh(grooveGeo, rubberMat);
  g2.position.y = 0.785;
  g2.rotation.y = Math.PI / 2;
  group.add(g1, g2);
  disposables.push(grooveGeo);

  // Bottom rubber bung
  const bottomGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.08, 32);
  const bottomMesh = new THREE.Mesh(bottomGeo, rubberMat);
  bottomMesh.position.y = -0.74;
  group.add(bottomMesh);
  disposables.push(bottomGeo);

  // Dual radial pins (anode slightly longer)
  const pinAnodeGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.85, 12);
  const pinCathodeGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.68, 12);
  const anode = new THREE.Mesh(pinAnodeGeo, aluMat);
  anode.position.set(0.2, -1.16, 0);
  const cathode = new THREE.Mesh(pinCathodeGeo, aluMat);
  cathode.position.set(-0.2, -1.08, 0);
  group.add(anode, cathode);
  disposables.push(pinAnodeGeo, pinCathodeGeo);

  return { group, disposables };
}

/**
 * 5. Toroidal Copper Power Inductor (Ferrite Core + 18 Enameled Copper Windings)
 */
export function createInductorModel(): ProceduralAssetBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const ferriteMat = new THREE.MeshStandardMaterial({
    color: 0x1e2530,
    roughness: 0.76,
    metalness: 0.24,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xd97736,
    roughness: 0.22,
    metalness: 0.94,
  });
  disposables.push(ferriteMat, copperMat);

  // Dark ferrite toroid core
  const coreGeo = new THREE.TorusGeometry(0.72, 0.24, 20, 42);
  const coreMesh = new THREE.Mesh(coreGeo, ferriteMat);
  group.add(coreMesh);
  disposables.push(coreGeo);

  // 18 radial copper wire loops around the ferrite core via InstancedMesh
  const windingCount = 18;
  const loopGeo = new THREE.TorusGeometry(0.285, 0.045, 10, 22);
  const loopsInst = new THREE.InstancedMesh(loopGeo, copperMat, windingCount);
  const dummy = new THREE.Object3D();

  for (let i = 0; i < windingCount; i++) {
    const theta = (i / windingCount) * Math.PI * 2;
    dummy.position.set(Math.cos(theta) * 0.72, Math.sin(theta) * 0.72, 0);
    dummy.rotation.set(Math.PI / 2, theta + 0.14, 0);
    dummy.updateMatrix();
    loopsInst.setMatrixAt(i, dummy.matrix);
  }
  loopsInst.instanceMatrix.needsUpdate = true;
  loopsInst.computeBoundingSphere();
  group.add(loopsInst);
  disposables.push(loopGeo);

  // Twin copper exit leads
  const leadGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.78, 10);
  const leadL = new THREE.Mesh(leadGeo, copperMat);
  leadL.position.set(-0.24, -1.06, 0.12);
  const leadR = new THREE.Mesh(leadGeo, copperMat);
  leadR.position.set(0.24, -1.06, -0.12);
  group.add(leadL, leadR);
  disposables.push(leadGeo);

  return { group, disposables };
}

/**
 * 6. TO-220 Power MOSFET (Brushed Aluminum Heatsink Tab + Epoxy Body + 3 Leads)
 */
export function createMosfetModel(
  renderer: THREE.WebGLRenderer
): ProceduralAssetBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const bodyTex = createSilkscreenTexture(
    renderer,
    (ctx, w, h) => {
      ctx.fillStyle = '#141820';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#E2E8F0';
      ctx.font = 'bold 48px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('IRF540N', w / 2, h / 2 - 14);
      ctx.fillStyle = '#00E5FF';
      ctx.font = '600 28px "JetBrains Mono", monospace';
      ctx.fillText('100V · 33A · GDS', w / 2, h / 2 + 44);
    },
    256,
    256
  );
  disposables.push(bodyTex);

  const tabMat = new THREE.MeshStandardMaterial({
    color: 0xdbe4ee,
    roughness: 0.22,
    metalness: 0.94,
  });
  const epoxyMat = new THREE.MeshStandardMaterial({
    color: 0x141820,
    roughness: 0.76,
    metalness: 0.1,
  });
  const frontMat = new THREE.MeshStandardMaterial({
    map: bodyTex,
    roughness: 0.62,
    metalness: 0.15,
  });
  disposables.push(tabMat, epoxyMat, frontMat);

  // Metal heatsink tab with real circular mounting hole using ExtrudeGeometry
  const tabShape = new THREE.Shape();
  tabShape.moveTo(-0.55, 0);
  tabShape.lineTo(0.55, 0);
  tabShape.lineTo(0.55, 0.72);
  tabShape.lineTo(-0.55, 0.72);
  tabShape.closePath();

  const hole = new THREE.Path();
  hole.absarc(0, 0.38, 0.19, 0, Math.PI * 2, true);
  tabShape.holes.push(hole);

  const tabGeo = new THREE.ExtrudeGeometry(tabShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  const tabMesh = new THREE.Mesh(tabGeo, tabMat);
  tabMesh.position.set(0, 0.32, -0.18);
  group.add(tabMesh);
  disposables.push(tabGeo);

  // Epoxy molded package
  const pkgGeo = new THREE.BoxGeometry(1.12, 0.92, 0.42);
  const pkgMesh = new THREE.Mesh(pkgGeo, [
    epoxyMat,
    epoxyMat,
    epoxyMat,
    epoxyMat,
    frontMat,
    epoxyMat,
  ]);
  pkgMesh.position.set(0, -0.1, 0);
  group.add(pkgMesh);
  disposables.push(pkgGeo);

  // 3 Gate-Drain-Source pins
  const pinGeo = new THREE.BoxGeometry(0.11, 0.95, 0.07);
  disposables.push(pinGeo);
  [-0.32, 0, 0.32].forEach((x) => {
    const pin = new THREE.Mesh(pinGeo, tabMat);
    pin.position.set(x, -0.98, 0.04);
    group.add(pin);
  });

  return { group, disposables };
}

/**
 * 7. Translucent Emissive Cyan/Emerald LED Diode
 */
export function createLedModel(
  accentHex: number,
  isSoftwareGl: boolean
): ProceduralAssetBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const lensMat = new THREE.MeshPhysicalMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.48,
    roughness: 0.12,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: isSoftwareGl ? 0.72 : 0.84,
  });
  const leadMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.2,
    metalness: 0.94,
  });
  disposables.push(lensMat, leadMat);

  // Domed top
  const domeGeo = new THREE.SphereGeometry(0.38, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  const domeMesh = new THREE.Mesh(domeGeo, lensMat);
  domeMesh.position.y = 0.28;
  group.add(domeMesh);

  // Cylindrical body
  const cylGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.56, 24);
  const cylMesh = new THREE.Mesh(cylGeo, lensMat);
  group.add(cylMesh);

  // Bottom rim flange
  const rimGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.1, 24);
  const rimMesh = new THREE.Mesh(rimGeo, lensMat);
  rimMesh.position.y = -0.3;
  group.add(rimMesh);

  // Internal anvil & reflector
  const anvilGeo = new THREE.BoxGeometry(0.18, 0.32, 0.05);
  const anvilMesh = new THREE.Mesh(anvilGeo, leadMat);
  anvilMesh.position.set(-0.08, 0.02, 0);
  group.add(anvilMesh);

  // Dual leads
  const leadLongGeo = new THREE.BoxGeometry(0.055, 0.95, 0.055);
  const leadShortGeo = new THREE.BoxGeometry(0.055, 0.78, 0.055);
  const leadA = new THREE.Mesh(leadLongGeo, leadMat);
  leadA.position.set(0.13, -0.82, 0);
  const leadK = new THREE.Mesh(leadShortGeo, leadMat);
  leadK.position.set(-0.13, -0.74, 0);
  group.add(leadA, leadK);

  disposables.push(domeGeo, cylGeo, rimGeo, anvilGeo, leadLongGeo, leadShortGeo);

  return { group, disposables };
}

// ============================================================================
// OPTIONAL .GLB ASSET SWAP HOOKS (Zero external dependencies out-of-the-box)
// ============================================================================
export type GlbAssetResolver = () => Promise<THREE.Object3D | null>;
const glbOverrideRegistry = new Map<string, GlbAssetResolver>();

/**
 * Modular hook allowing future external .glb models to replace any procedural
 * hardware core by ID without modifying cosmic sector logic.
 */
export function registerGlbAssetOverride(id: string, resolver: GlbAssetResolver): void {
  glbOverrideRegistry.set(id, resolver);
}

export function getGlbAssetOverride(id: string): GlbAssetResolver | undefined {
  return glbOverrideRegistry.get(id);
}

// ============================================================================
// SPACE-GRADE ZERO-GRAVITY ORBITAL HARDWARE EXTENSIONS
// ============================================================================

/**
 * Attaches aerospace-grade glowing telemetry rings & titanium truss brackets
 * around any electronic component to elevate it into a zero-gravity orbital probe.
 */
export function attachOrbitalTelemetryRig(
  target: THREE.Group,
  radius = 1.6,
  accentHex = 0x22d3ee,
  secondaryHex = 0xf59e0b
): {
  disposables: Array<{ dispose: () => void }>;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
} {
  const disposables: Array<{ dispose: () => void }> = [];

  const outerGeo = new THREE.TorusGeometry(radius, 0.022, 12, 72);
  const outerMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.45,
    roughness: 0.25,
    metalness: 0.85,
  });
  const outerRing = new THREE.Mesh(outerGeo, outerMat);
  outerRing.rotation.x = Math.PI * 0.42;
  target.add(outerRing);

  const innerGeo = new THREE.TorusGeometry(radius * 0.82, 0.014, 10, 64);
  const innerMat = new THREE.MeshStandardMaterial({
    color: secondaryHex,
    emissive: secondaryHex,
    emissiveIntensity: 1.15,
    roughness: 0.3,
    metalness: 0.85,
  });
  const innerRing = new THREE.Mesh(innerGeo, innerMat);
  innerRing.rotation.x = -Math.PI * 0.32;
  innerRing.rotation.y = Math.PI * 0.22;
  target.add(innerRing);

  // 4 aerospace gold-anodized sensor nodes mounted along outer perimeter
  const nodeGeo = new THREE.OctahedronGeometry(0.08, 0);
  const nodeMat = new THREE.MeshStandardMaterial({
    color: 0xe6b84c,
    emissive: accentHex,
    emissiveIntensity: 0.45,
    roughness: 0.22,
    metalness: 0.96,
  });
  for (let i = 0; i < 4; i++) {
    const theta = (i / 4) * Math.PI * 2;
    const node = new THREE.Mesh(nodeGeo, nodeMat);
    node.position.set(Math.cos(theta) * radius, Math.sin(theta) * radius, 0);
    outerRing.add(node);
  }

  disposables.push(outerGeo, outerMat, innerGeo, innerMat, nodeGeo, nodeMat);
  return { disposables, outerRing, innerRing };
}

/**
 * Twin aerospace photovoltaic solar wings with gold-bus grid canvas texture.
 */
export function createSolarWingArray(
  renderer: THREE.WebGLRenderer,
  span = 3.2
): ProceduralAssetBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const cellTex = createSilkscreenTexture(
    renderer,
    (ctx, w, h) => {
      ctx.fillStyle = '#07142b';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
      ctx.lineWidth = 2;
      const cols = 8;
      const rows = 4;
      for (let x = 0; x <= cols; x++) {
        ctx.beginPath();
        ctx.moveTo((x / cols) * w, 0);
        ctx.lineTo((x / cols) * w, h);
        ctx.stroke();
      }
      for (let y = 0; y <= rows; y++) {
        ctx.beginPath();
        ctx.moveTo(0, (y / rows) * h);
        ctx.lineTo(w, (y / rows) * h);
        ctx.stroke();
      }

      // Gold micro-busbars
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
    },
    256,
    128
  );
  disposables.push(cellTex);

  const panelMat = new THREE.MeshStandardMaterial({
    map: cellTex,
    roughness: 0.24,
    metalness: 0.72,
    emissive: 0x0b2545,
    emissiveIntensity: 0.4,
  });
  const strutMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.25,
    metalness: 0.92,
  });
  const wingGeo = new THREE.BoxGeometry(span * 0.42, 0.045, 0.85);
  const strutGeo = new THREE.CylinderGeometry(0.032, 0.032, span * 0.96, 8);
  disposables.push(panelMat, strutMat, wingGeo, strutGeo);

  const strut = new THREE.Mesh(strutGeo, strutMat);
  strut.rotation.z = Math.PI / 2;
  group.add(strut);

  const leftWing = new THREE.Mesh(wingGeo, panelMat);
  leftWing.position.x = -span * 0.34;
  const rightWing = new THREE.Mesh(wingGeo, panelMat);
  rightWing.position.x = span * 0.34;
  group.add(leftWing, rightWing);

  return { group, disposables };
}

/**
 * Space-Grade Parabolic Deep-Space Communications Dish (for Sector 05 Comms Array)
 */
export function createParabolicDishModel(): ProceduralAssetBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Smooth parabolic reflector dish via LatheGeometry
  const dishPts: THREE.Vector2[] = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const r = t * 3.1;
    const y = 0.14 * r * r;
    dishPts.push(new THREE.Vector2(r, y));
  }
  const dishGeo = new THREE.LatheGeometry(dishPts, 48);
  const dishMat = new THREE.MeshStandardMaterial({
    color: 0x162033,
    roughness: 0.32,
    metalness: 0.84,
    side: THREE.DoubleSide,
  });
  const dishMesh = new THREE.Mesh(dishGeo, dishMat);
  group.add(dishMesh);

  // Outer glowing rim collar
  const rimGeo = new THREE.TorusGeometry(3.12, 0.055, 12, 64);
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.9,
  });
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  rimMesh.rotation.x = Math.PI / 2;
  rimMesh.position.y = 0.14 * 3.1 * 3.1;
  group.add(rimMesh);

  // Quad feed-horn tripod struts
  const strutMat = new THREE.MeshStandardMaterial({
    color: 0xdbe4ee,
    roughness: 0.22,
    metalness: 0.94,
  });
  const strutGeo = new THREE.CylinderGeometry(0.035, 0.045, 2.75, 8);
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const strut = new THREE.Mesh(strutGeo, strutMat);
    strut.position.set(Math.cos(angle) * 1.15, 1.75, Math.sin(angle) * 1.15);
    strut.lookAt(0, 3.05, 0);
    strut.rotateX(Math.PI / 2);
    group.add(strut);
  }

  // Central feed horn emitter & solar amber beacon core
  const hornGeo = new THREE.CylinderGeometry(0.22, 0.38, 0.56, 20);
  const hornMesh = new THREE.Mesh(hornGeo, strutMat);
  hornMesh.position.y = 2.95;
  group.add(hornMesh);

  const emitterGeo = new THREE.SphereGeometry(0.24, 24, 18);
  const emitterMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const emitterMesh = new THREE.Mesh(emitterGeo, emitterMat);
  emitterMesh.position.y = 3.28;
  group.add(emitterMesh);

  // Base pedestal & azimuth ring
  const baseGeo = new THREE.CylinderGeometry(0.95, 1.35, 0.72, 24);
  const baseMesh = new THREE.Mesh(baseGeo, dishMat);
  baseMesh.position.y = -0.38;
  group.add(baseMesh);

  disposables.push(
    dishGeo,
    dishMat,
    rimGeo,
    rimMat,
    strutMat,
    strutGeo,
    hornGeo,
    emitterGeo,
    emitterMat,
    baseGeo
  );

  return { group, disposables };
}

/**
 * Obsidian-and-Cyan Holographic Archive Monolith (for Certifications, Workshops & Testimonials)
 */
export function createArchiveMonolithModel(
  renderer: THREE.WebGLRenderer,
  title: string,
  subtitle: string,
  accentHex = '#22d3ee'
): ProceduralAssetBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const faceTex = createSilkscreenTexture(
    renderer,
    (ctx, w, h) => {
      ctx.fillStyle = '#060c1a';
      ctx.fillRect(0, 0, w, h);

      // Subtle holographic frame
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 4;
      ctx.strokeRect(18, 18, w - 36, h - 36);

      // Corner telemetry brackets
      ctx.fillStyle = accentHex;
      ctx.fillRect(18, 18, 42, 6);
      ctx.fillRect(w - 60, h - 24, 42, 6);

      // Scanlines
      ctx.fillStyle = 'rgba(34, 211, 238, 0.06)';
      for (let y = 26; y < h - 26; y += 10) {
        ctx.fillRect(22, y, w - 44, 2);
      }

      // Header tag
      ctx.fillStyle = accentHex;
      ctx.font = '600 22px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(subtitle.slice(0, 32).toUpperCase(), 40, 82);

      // Wrapped title lines
      ctx.fillStyle = '#F8FAFC';
      ctx.font = 'bold 34px "Inter", sans-serif';
      const words = title.split(' ');
      let line = '';
      let y = 152;
      for (let i = 0; i < words.length; i++) {
        const test = line ? `${line} ${words[i]}` : words[i];
        if (test.length > 20 && line) {
          ctx.fillText(line, 40, y);
          line = words[i];
          y += 46;
        } else {
          line = test;
        }
      }
      if (line) {
        ctx.fillText(line, 40, y);
      }

      // Bottom telemetry stamp
      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 18px "JetBrains Mono", monospace';
      ctx.fillText('CLICK TO INSPECT ARCHIVE ▸', 40, h - 52);
    },
    512,
    640
  );
  disposables.push(faceTex);

  const edgeColor = new THREE.Color(accentHex);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x0b1224,
    roughness: 0.34,
    metalness: 0.85,
  });
  const frontMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    emissive: edgeColor,
    emissiveIntensity: 0.16,
    roughness: 0.25,
    metalness: 0.45,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: edgeColor,
    emissive: edgeColor,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.9,
  });
  disposables.push(bodyMat, frontMat, trimMat);

  const slabGeo = new THREE.BoxGeometry(2.4, 3.1, 0.22);
  const slab = new THREE.Mesh(slabGeo, [
    bodyMat,
    bodyMat,
    bodyMat,
    bodyMat,
    frontMat,
    frontMat,
  ]);
  group.add(slab);

  const barGeo = new THREE.BoxGeometry(2.54, 0.06, 0.28);
  const topBar = new THREE.Mesh(barGeo, trimMat);
  topBar.position.y = 1.58;
  const botBar = new THREE.Mesh(barGeo, trimMat);
  botBar.position.y = -1.58;
  group.add(topBar, botBar);

  disposables.push(slabGeo, barGeo);

  return { group, disposables };
}

