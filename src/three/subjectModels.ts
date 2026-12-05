import * as THREE from 'three';

export interface SubjectModelBundle {
  group: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
  /** Optional per-frame animation hook (wheels, radar bars, scan rings, LEDs) */
  animate?: (elapsed: number, hover: number) => void;
}

const isCompactDevice = (): boolean =>
  typeof window !== 'undefined' &&
  (window.innerWidth < 768 || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent));

function createDisplayTexture(
  renderer: THREE.WebGLRenderer,
  logicalW: number,
  logicalH: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const scale = isCompactDevice() ? 0.5 : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(128, Math.round(logicalW * scale));
  canvas.height = Math.max(128, Math.round(logicalH * scale));
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(scale, scale);
    draw(ctx, logicalW, logicalH);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), isCompactDevice() ? 2 : 4);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Open holographic pedestal ring underneath a 3D subject + invisible raycast proxy
 * so models are 100% unobstructed (never hidden inside a planet bubble) yet easy to click.
 */
export function attachSubjectPedestal(
  parent: THREE.Group,
  radius: number,
  accentHex: number,
  secondaryHex = 0x10b981
): {
  ring: THREE.Mesh;
  hitMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
  disposables: Array<{ dispose: () => void }>;
} {
  const disposables: Array<{ dispose: () => void }> = [];

  // Subtle open glowing halo ring beneath the model
  const ringGeo = new THREE.RingGeometry(radius * 0.86, radius * 0.94, 48);
  const ringMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -radius * 0.58;
  parent.add(ring);
  disposables.push(ringGeo, ringMat);

  // Secondary thin precision orbital accent wire
  const wireGeo = new THREE.TorusGeometry(radius * 1.04, 0.018, 8, 56);
  const wireMat = new THREE.MeshStandardMaterial({
    color: secondaryHex,
    emissive: secondaryHex,
    emissiveIntensity: 1.15,
    roughness: 0.25,
    metalness: 0.85,
  });
  const wire = new THREE.Mesh(wireGeo, wireMat);
  wire.rotation.x = Math.PI / 2;
  wire.position.y = -radius * 0.58;
  parent.add(wire);
  disposables.push(wireGeo, wireMat);

  // Completely transparent raycast proxy sphere for effortless clicking/hovering
  const hitGeo = new THREE.SphereGeometry(radius * 1.05, 14, 10);
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  parent.add(hitMesh);
  disposables.push(hitGeo, hitMat);

  return { ring, hitMat, ringMat, disposables };
}

/**
 * 1. AUTOMOTIVE COUPE + CAN-BUS TELEMETRY CAR (MiniCCS & CROUSE Infotainment R&D)
 * Sculpted sports-coupe silhouette with extruded aerodynamic chassis, tinted cabin glass,
 * 4 rubber wheels with alloy rims, glowing headlights/taillights, side mirrors,
 * rear spoiler, and an animated glowing CAN-bus diagnostic pulse strip.
 */
export function createAutomotiveCarModel(options?: {
  paintHex?: number;
  accentHex?: number;
  includeUsbCanProbe?: boolean;
}): SubjectModelBundle {
  const paintHex = options?.paintHex ?? 0x0e3b5c;
  const accentHex = options?.accentHex ?? 0x22d3ee;
  const includeUsbCanProbe = options?.includeUsbCanProbe ?? true;

  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Materials (varied roughness >= 0.25 & metalness contrast)
  const carPaintMat = new THREE.MeshPhysicalMaterial({
    color: paintHex,
    metalness: 0.78,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x06101f,
    metalness: 0.15,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const chassisDarkMat = new THREE.MeshStandardMaterial({
    color: 0x101724,
    roughness: 0.72,
    metalness: 0.3,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x161922,
    roughness: 0.88,
    metalness: 0.05,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xd8e6f2,
    roughness: 0.18,
    metalness: 0.94,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xe6fbff,
    emissive: 0x67e8f9,
    emissiveIntensity: 2.2,
    roughness: 0.1,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff3b3b,
    emissive: 0xef4444,
    emissiveIntensity: 2.0,
    roughness: 0.15,
  });
  const canGlowMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.8,
    roughness: 0.2,
    metalness: 0.5,
  });
  disposables.push(
    carPaintMat,
    glassMat,
    chassisDarkMat,
    rubberMat,
    alloyMat,
    headlightMat,
    taillightMat,
    canGlowMat
  );

  // Primary Silhouette: Sculpted Aerodynamic Lower Body via beveled ExtrudeGeometry
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-1.85, -0.18);
  bodyShape.lineTo(1.75, -0.18); // Underbody
  bodyShape.lineTo(1.92, -0.02); // Front splitter nose
  bodyShape.lineTo(1.88, 0.24); // Front bumper
  bodyShape.quadraticCurveTo(1.35, 0.42, 0.75, 0.44); // Hood slope
  bodyShape.lineTo(-1.25, 0.48); // Beltline
  bodyShape.lineTo(-1.85, 0.42); // Rear deck
  bodyShape.lineTo(-1.92, 0.02); // Rear diffuser
  bodyShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 1.5,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.08,
    bevelSegments: 3,
  });
  bodyGeo.center();
  const bodyMesh = new THREE.Mesh(bodyGeo, carPaintMat);
  bodyMesh.position.y = 0.18;
  group.add(bodyMesh);
  disposables.push(bodyGeo);

  // Secondary Read: Aerodynamic Fastback Cabin & Glass Canopy
  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(-1.28, 0.0);
  cabinShape.lineTo(0.86, 0.0);
  cabinShape.quadraticCurveTo(0.45, 0.56, 0.1, 0.62); // Windshield
  cabinShape.lineTo(-0.56, 0.62); // Roofline
  cabinShape.quadraticCurveTo(-1.02, 0.42, -1.28, 0.0); // Fastback rear glass
  cabinShape.closePath();

  const cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
    depth: 1.18,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  cabinGeo.center();
  const cabinMesh = new THREE.Mesh(cabinGeo, glassMat);
  cabinMesh.position.set(-0.18, 0.68, 0);
  group.add(cabinMesh);
  disposables.push(cabinGeo);

  // Roof paint cap strip
  const roofGeo = new THREE.BoxGeometry(0.82, 0.08, 1.14);
  const roofMesh = new THREE.Mesh(roofGeo, carPaintMat);
  roofMesh.position.set(-0.24, 0.99, 0);
  group.add(roofMesh);
  disposables.push(roofGeo);

  // Underbody skid plate & front/rear diffusers
  const underGeo = new THREE.BoxGeometry(3.65, 0.12, 1.48);
  const underMesh = new THREE.Mesh(underGeo, chassisDarkMat);
  underMesh.position.set(0, -0.14, 0);
  group.add(underMesh);
  disposables.push(underGeo);

  // Front grille & glowing LED DRL headlights
  const grilleGeo = new THREE.BoxGeometry(0.1, 0.22, 1.05);
  const grilleMesh = new THREE.Mesh(grilleGeo, chassisDarkMat);
  grilleMesh.position.set(1.94, 0.08, 0);
  group.add(grilleMesh);
  disposables.push(grilleGeo);

  const headGeo = new THREE.BoxGeometry(0.12, 0.11, 0.38);
  const headL = new THREE.Mesh(headGeo, headlightMat);
  headL.position.set(1.92, 0.25, 0.52);
  const headR = new THREE.Mesh(headGeo, headlightMat);
  headR.position.set(1.92, 0.25, -0.52);
  group.add(headL, headR);
  disposables.push(headGeo);

  // Full-width LED taillight bar
  const tailGeo = new THREE.BoxGeometry(0.08, 0.1, 1.44);
  const tailBar = new THREE.Mesh(tailGeo, taillightMat);
  tailBar.position.set(-1.95, 0.34, 0);
  group.add(tailBar);
  disposables.push(tailGeo);

  // Rear aerodynamic spoiler
  const wingGeo = new THREE.BoxGeometry(0.28, 0.05, 1.54);
  const wingMesh = new THREE.Mesh(wingGeo, chassisDarkMat);
  wingMesh.position.set(-1.78, 0.64, 0);
  wingMesh.rotation.z = 0.12;
  const strutGeo = new THREE.BoxGeometry(0.08, 0.22, 0.06);
  const strutL = new THREE.Mesh(strutGeo, chassisDarkMat);
  strutL.position.set(-1.74, 0.52, 0.52);
  const strutR = new THREE.Mesh(strutGeo, chassisDarkMat);
  strutR.position.set(-1.74, 0.52, -0.52);
  group.add(wingMesh, strutL, strutR);
  disposables.push(wingGeo, strutGeo);

  // Side mirrors
  const mirrorGeo = new THREE.BoxGeometry(0.16, 0.1, 0.22);
  const mirrorL = new THREE.Mesh(mirrorGeo, carPaintMat);
  mirrorL.position.set(0.42, 0.58, 0.84);
  const mirrorR = new THREE.Mesh(mirrorGeo, carPaintMat);
  mirrorR.position.set(0.42, 0.58, -0.84);
  group.add(mirrorL, mirrorR);
  disposables.push(mirrorGeo);

  // Glowing side CAN-bus rocker telemetry strips
  const stripGeo = new THREE.BoxGeometry(2.15, 0.045, 0.05);
  const stripL = new THREE.Mesh(stripGeo, canGlowMat);
  stripL.position.set(0, -0.05, 0.86);
  const stripR = new THREE.Mesh(stripGeo, canGlowMat);
  stripR.position.set(0, -0.05, -0.86);
  group.add(stripL, stripR);
  disposables.push(stripGeo);

  // 4 Detailed Wheels (tire + metallic rim + glowing cyan brake ring)
  const tireGeo = new THREE.CylinderGeometry(0.39, 0.39, 0.28, 22);
  tireGeo.rotateX(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.3, 12);
  rimGeo.rotateX(Math.PI / 2);
  const hubRingGeo = new THREE.TorusGeometry(0.22, 0.022, 8, 20);
  disposables.push(tireGeo, rimGeo, hubRingGeo);

  const wheelPositions: Array<[number, number, number]> = [
    [1.18, -0.18, 0.78],
    [1.18, -0.18, -0.78],
    [-1.18, -0.18, 0.78],
    [-1.18, -0.18, -0.78],
  ];
  const wheels: THREE.Group[] = [];
  for (const [wx, wy, wz] of wheelPositions) {
    const wGroup = new THREE.Group();
    wGroup.position.set(wx, wy, wz);
    wGroup.add(new THREE.Mesh(tireGeo, rubberMat));
    wGroup.add(new THREE.Mesh(rimGeo, alloyMat));
    const glowRing = new THREE.Mesh(hubRingGeo, canGlowMat);
    glowRing.position.z = wz > 0 ? 0.155 : -0.155;
    wGroup.add(glowRing);
    group.add(wGroup);
    wheels.push(wGroup);
  }

  // Optional floating USB-CAN MiniCCS telemetry dongle hovering above roof
  let dongleGroup: THREE.Group | null = null;
  if (includeUsbCanProbe) {
    dongleGroup = new THREE.Group();
    dongleGroup.position.set(0.15, 1.48, 0);

    const usbBodyGeo = new THREE.BoxGeometry(0.88, 0.14, 0.42);
    const usbBodyMat = new THREE.MeshStandardMaterial({
      color: 0x064e3b,
      roughness: 0.32,
      metalness: 0.45,
    });
    const usbMetalGeo = new THREE.BoxGeometry(0.28, 0.1, 0.28);
    const usbChipGeo = new THREE.BoxGeometry(0.24, 0.05, 0.24);
    const usbLedGeo = new THREE.SphereGeometry(0.045, 10, 8);

    dongleGroup.add(new THREE.Mesh(usbBodyGeo, usbBodyMat));
    const plug = new THREE.Mesh(usbMetalGeo, alloyMat);
    plug.position.x = 0.56;
    dongleGroup.add(plug);
    const mcu = new THREE.Mesh(usbChipGeo, chassisDarkMat);
    mcu.position.set(-0.08, 0.09, 0);
    dongleGroup.add(mcu);
    const led = new THREE.Mesh(usbLedGeo, canGlowMat);
    led.position.set(-0.32, 0.09, 0.1);
    dongleGroup.add(led);

    // Data tether beam connecting car roof to MiniCCS adapter
    const beamGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.46, 8);
    const beam = new THREE.Mesh(beamGeo, canGlowMat);
    beam.position.set(0, -0.28, 0);
    dongleGroup.add(beam);

    group.add(dongleGroup);
    disposables.push(usbBodyGeo, usbBodyMat, usbMetalGeo, usbChipGeo, usbLedGeo, beamGeo);
  }

  // Slight dynamic 3/4 showcase tilt
  group.scale.setScalar(0.95);

  return {
    group,
    disposables,
    animate: (elapsed, hover) => {
      const spin = elapsed * (2.6 + hover * 3.5);
      for (let i = 0; i < wheels.length; i++) {
        wheels[i].rotation.z = -spin;
      }
      if (dongleGroup) {
        dongleGroup.position.y = 1.46 + Math.sin(elapsed * 2.6) * 0.08;
        dongleGroup.rotation.y = Math.sin(elapsed * 1.1) * 0.25;
      }
    },
  };
}

/**
 * 2. AUTOMOTIVE DIGITAL INSTRUMENT CLUSTER + STEERING WHEEL (STM32 + TouchGFX)
 * Sculpted dashboard binnacle with crisp CanvasTexture speedometer/tachometer display,
 * brushed aluminum dial bezels, and a sporty flat-bottom D-shaped steering wheel.
 */
export function createInstrumentClusterModel(renderer: THREE.WebGLRenderer): SubjectModelBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const screenTex = createDisplayTexture(renderer, 512, 220, (ctx, w, h) => {
    ctx.fillStyle = '#040914';
    ctx.fillRect(0, 0, w, h);

    // Subtle cockpit grid
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.12)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    // Left Gauge: Speedometer
    const drawGauge = (
      cx: number,
      cy: number,
      r: number,
      value: string,
      unit: string,
      color: string,
      sweep: number
    ) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 10;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * sweep));
      ctx.strokeStyle = color;
      ctx.lineWidth = 10;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 34px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(value, cx, cy + 8);

      ctx.fillStyle = color;
      ctx.font = '600 13px "JetBrains Mono", monospace';
      ctx.fillText(unit, cx, cy + 32);
    };

    drawGauge(112, 118, 72, '142', 'KM/H', '#22d3ee', 0.68);
    drawGauge(400, 118, 72, '4.6', 'x1000 RPM', '#10b981', 0.62);

    // Center CAN Telemetry Panel
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.5)';
    ctx.strokeRect(204, 34, 104, 152);
    ctx.fillStyle = '#22d3ee';
    ctx.font = 'bold 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('STM32 · CAN', 256, 58);

    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 42px "JetBrains Mono", monospace';
    ctx.fillText('D', 256, 116);

    ctx.fillStyle = '#10b981';
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillText('BUS: 500 KBPS', 256, 146);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('TOUCHGFX OK', 256, 166);
  });
  disposables.push(screenTex);

  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x151d2e,
    roughness: 0.62,
    metalness: 0.35,
  });
  const bezelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.22,
    metalness: 0.9,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissiveMap: screenTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.9,
    roughness: 0.14,
    metalness: 0.1,
  });
  const wheelGripMat = new THREE.MeshStandardMaterial({
    color: 0x1e2430,
    roughness: 0.8,
    metalness: 0.1,
  });
  const cyanAccentMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  disposables.push(housingMat, bezelMat, screenMat, wheelGripMat, cyanAccentMat);

  // Dashboard Binnacle Body
  const dashGeo = new THREE.BoxGeometry(3.2, 1.38, 0.56);
  const dashMesh = new THREE.Mesh(dashGeo, housingMat);
  dashMesh.position.set(0, 0.25, -0.35);
  group.add(dashMesh);
  disposables.push(dashGeo);

  // Curved anti-glare top hood
  const hoodGeo = new THREE.BoxGeometry(3.32, 0.14, 0.85);
  const hoodMesh = new THREE.Mesh(hoodGeo, housingMat);
  hoodMesh.position.set(0, 0.96, -0.2);
  hoodMesh.rotation.x = 0.08;
  group.add(hoodMesh);
  disposables.push(hoodGeo);

  // Digital LCD Screen plane
  const screenGeo = new THREE.PlaneGeometry(2.92, 1.16);
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.position.set(0, 0.25, -0.06);
  group.add(screenMesh);
  disposables.push(screenGeo);

  // Brushed aluminum twin gauge accent rings
  const ringGeo = new THREE.TorusGeometry(0.46, 0.032, 10, 32);
  const leftBezel = new THREE.Mesh(ringGeo, bezelMat);
  leftBezel.position.set(-0.88, 0.23, -0.02);
  const rightBezel = new THREE.Mesh(ringGeo, bezelMat);
  rightBezel.position.set(0.88, 0.23, -0.02);
  group.add(leftBezel, rightBezel);
  disposables.push(ringGeo);

  // Sporty Steering Wheel in foreground
  const steeringGroup = new THREE.Group();
  steeringGroup.position.set(0, -0.38, 0.78);
  steeringGroup.rotation.x = -0.22;

  const rimGeo = new THREE.TorusGeometry(0.86, 0.085, 14, 36);
  steeringGroup.add(new THREE.Mesh(rimGeo, wheelGripMat));

  // Top 12-o'clock cyan racing marker
  const markerGeo = new THREE.BoxGeometry(0.08, 0.19, 0.19);
  const marker = new THREE.Mesh(markerGeo, cyanAccentMat);
  marker.position.set(0, 0.86, 0);
  steeringGroup.add(marker);

  // Center hub + 3 metallic spokes
  const hubGeo = new THREE.CylinderGeometry(0.28, 0.3, 0.18, 20);
  hubGeo.rotateX(Math.PI / 2);
  steeringGroup.add(new THREE.Mesh(hubGeo, housingMat));

  const spokeHGeo = new THREE.BoxGeometry(1.56, 0.12, 0.08);
  steeringGroup.add(new THREE.Mesh(spokeHGeo, bezelMat));
  const spokeVGeo = new THREE.BoxGeometry(0.14, 0.78, 0.08);
  const spokeV = new THREE.Mesh(spokeVGeo, bezelMat);
  spokeV.position.set(0, -0.42, 0);
  steeringGroup.add(spokeV);

  // Steering column shaft
  const colGeo = new THREE.CylinderGeometry(0.16, 0.2, 0.85, 16);
  colGeo.rotateX(Math.PI / 2);
  const col = new THREE.Mesh(colGeo, chassisDarkHelper());
  col.position.set(0, 0, -0.48);
  steeringGroup.add(col);
  disposables.push(rimGeo, markerGeo, hubGeo, spokeHGeo, spokeVGeo, colGeo, col.material);

  group.add(steeringGroup);

  return {
    group,
    disposables,
    animate: (elapsed, hover) => {
      steeringGroup.rotation.z = Math.sin(elapsed * 1.1) * (0.24 + hover * 0.2);
    },
  };
}

function chassisDarkHelper(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0x101724,
    roughness: 0.72,
    metalness: 0.35,
  });
}

/**
 * 3. MAGMA AGENT — OFFLINE WINDOWS VOICE ASSISTANT
 * Sleek metallic Windows laptop showing the offline voice assistant dashboard
 * with a hovering 3D acoustic frequency equalizer & microphone orb above it.
 */
export function createVoiceAssistantModel(renderer: THREE.WebGLRenderer): SubjectModelBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const screenTex = createDisplayTexture(renderer, 512, 320, (ctx, w, h) => {
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, w, h);

    // Header bar
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, w, 40);
    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 16px "JetBrains Mono", monospace';
    ctx.fillText('MAGMA AGENT // OFFLINE VOICE AI', 18, 26);

    // Waveform spectrum
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 32; x < w - 32; x += 6) {
      const env = Math.sin(((x - 32) / (w - 64)) * Math.PI);
      const y = 160 + Math.sin(x * 0.08) * 52 * env;
      if (x === 32) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Status pills
    ctx.fillStyle = '#22d3ee';
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText('WAKE WORD: "MAGMA"   ·   100% LOCAL', 32, 265);
    ctx.fillStyle = '#10b981';
    ctx.fillText('MEDIA & VOLUME CONTROL READY', 32, 290);
  });
  disposables.push(screenTex);

  const aluMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.24,
    metalness: 0.88,
  });
  const keyMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.68,
    metalness: 0.2,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissiveMap: screenTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.85,
    roughness: 0.14,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.6,
  });
  const cyanMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  disposables.push(aluMat, keyMat, screenMat, amberMat, cyanMat);

  // Laptop Base Deck
  const baseGeo = new THREE.BoxGeometry(2.55, 0.12, 1.75);
  const baseMesh = new THREE.Mesh(baseGeo, aluMat);
  baseMesh.position.set(0, -0.58, 0.35);
  group.add(baseMesh);
  disposables.push(baseGeo);

  // Keyboard recess + trackpad
  const kbGeo = new THREE.BoxGeometry(2.15, 0.03, 0.82);
  const kbMesh = new THREE.Mesh(kbGeo, keyMat);
  kbMesh.position.set(0, -0.51, 0.15);
  const padGeo = new THREE.BoxGeometry(0.68, 0.025, 0.42);
  const padMesh = new THREE.Mesh(padGeo, keyMat);
  padMesh.position.set(0, -0.51, 0.88);
  group.add(kbMesh, padMesh);
  disposables.push(kbGeo, padGeo);

  // Hinged Laptop Screen Lid
  const lidGroup = new THREE.Group();
  lidGroup.position.set(0, -0.52, -0.5);
  lidGroup.rotation.x = -0.22;

  const lidGeo = new THREE.BoxGeometry(2.55, 1.68, 0.09);
  const lidMesh = new THREE.Mesh(lidGeo, aluMat);
  lidMesh.position.set(0, 0.84, 0);
  lidGroup.add(lidMesh);

  const dispGeo = new THREE.PlaneGeometry(2.36, 1.48);
  const dispMesh = new THREE.Mesh(dispGeo, screenMat);
  dispMesh.position.set(0, 0.84, 0.052);
  lidGroup.add(dispMesh);
  group.add(lidGroup);
  disposables.push(lidGeo, dispGeo);

  // Floating 3D Acoustic Voice Equalizer Core in front of screen
  const eqGroup = new THREE.Group();
  eqGroup.position.set(0, 0.35, 0.52);

  const orbGeo = new THREE.IcosahedronGeometry(0.32, 1);
  const orb = new THREE.Mesh(orbGeo, amberMat);
  eqGroup.add(orb);
  disposables.push(orbGeo);

  const bars: THREE.Mesh[] = [];
  const barGeo = new THREE.BoxGeometry(0.08, 0.45, 0.08);
  disposables.push(barGeo);
  for (let i = 0; i < 10; i++) {
    const theta = (i / 10) * Math.PI * 2;
    const bar = new THREE.Mesh(barGeo, i % 2 === 0 ? amberMat : cyanMat);
    bar.position.set(Math.cos(theta) * 0.62, Math.sin(theta) * 0.62, 0);
    bar.rotation.z = theta - Math.PI / 2;
    eqGroup.add(bar);
    bars.push(bar);
  }
  group.add(eqGroup);

  return {
    group,
    disposables,
    animate: (elapsed, hover) => {
      eqGroup.rotation.z = elapsed * (0.45 + hover * 0.8);
      orb.rotation.y = -elapsed * 1.1;
      for (let i = 0; i < bars.length; i++) {
        const pulse = 0.65 + 0.55 * Math.abs(Math.sin(elapsed * 4.2 + i * 0.65));
        bars[i].scale.y = pulse * (1 + hover * 0.35);
      }
    },
  };
}

/**
 * 4. SMART LINE FOLLOWER ROBOT (Arduino Mega + HC-SR04 Ultrasonic + PID IR Array)
 * Authentic 2WD robotics chassis with yellow-rimmed traction wheels, stacked Arduino
 * board, twin-barrel ultrasonic "eyes", battery pack, and glowing IR floor sensor bar.
 */
export function createLineFollowerRobotModel(): SubjectModelBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x162235,
    roughness: 0.42,
    metalness: 0.55,
  });
  const arduinoBlueMat = new THREE.MeshStandardMaterial({
    color: 0x0c4a6e,
    roughness: 0.35,
    metalness: 0.25,
  });
  const chipMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.65,
    metalness: 0.2,
  });
  const yellowRimMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.35,
    metalness: 0.25,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x181c24,
    roughness: 0.9,
    metalness: 0.04,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xdbe7f2,
    roughness: 0.18,
    metalness: 0.95,
  });
  const sensorGlowMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 1.7,
    roughness: 0.2,
  });
  const irRedMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.8,
  });
  disposables.push(
    deckMat,
    arduinoBlueMat,
    chipMat,
    yellowRimMat,
    tireMat,
    silverMat,
    sensorGlowMat,
    irRedMat
  );

  // Chassis Deck Plate (ExtrudeGeometry tapered robotics plate)
  const deckShape = new THREE.Shape();
  deckShape.moveTo(-1.15, -0.82);
  deckShape.lineTo(0.82, -0.82);
  deckShape.lineTo(1.28, -0.45);
  deckShape.lineTo(1.28, 0.45);
  deckShape.lineTo(0.82, 0.82);
  deckShape.lineTo(-1.15, 0.82);
  deckShape.closePath();

  const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  deckGeo.rotateX(Math.PI / 2);
  deckGeo.center();
  const deckMesh = new THREE.Mesh(deckGeo, deckMat);
  group.add(deckMesh);
  disposables.push(deckGeo);

  // Arduino Mega Board on brass standoffs
  const mcuBoardGeo = new THREE.BoxGeometry(1.38, 0.08, 0.82);
  const mcuBoard = new THREE.Mesh(mcuBoardGeo, arduinoBlueMat);
  mcuBoard.position.set(-0.18, 0.34, 0);
  group.add(mcuBoard);

  const mcuChipGeo = new THREE.BoxGeometry(0.32, 0.06, 0.32);
  const mcuChip = new THREE.Mesh(mcuChipGeo, chipMat);
  mcuChip.position.set(-0.12, 0.41, 0);
  group.add(mcuChip);

  const usbGeo = new THREE.BoxGeometry(0.24, 0.16, 0.24);
  const usb = new THREE.Mesh(usbGeo, silverMat);
  usb.position.set(-0.82, 0.42, 0.18);
  group.add(usb);

  // 4 Metallic standoffs
  const standoffGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.28, 8);
  for (const [sx, sz] of [
    [-0.75, -0.32],
    [-0.75, 0.32],
    [0.38, -0.32],
    [0.38, 0.32],
  ]) {
    const s = new THREE.Mesh(standoffGeo, silverMat);
    s.position.set(sx, 0.18, sz);
    group.add(s);
  }
  disposables.push(mcuBoardGeo, mcuChipGeo, usbGeo, standoffGeo);

  // HC-SR04 Twin-Barrel Ultrasonic Sensor ("Robot Eyes") on front mast
  const usPcbGeo = new THREE.BoxGeometry(0.08, 0.42, 0.86);
  const usPcb = new THREE.Mesh(usPcbGeo, arduinoBlueMat);
  usPcb.position.set(1.06, 0.42, 0);
  group.add(usPcb);

  const barrelGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.24, 18);
  barrelGeo.rotateZ(Math.PI / 2);
  const eyeL = new THREE.Mesh(barrelGeo, silverMat);
  eyeL.position.set(1.18, 0.42, 0.22);
  const eyeR = new THREE.Mesh(barrelGeo, silverMat);
  eyeR.position.set(1.18, 0.42, -0.22);
  group.add(eyeL, eyeR);

  // Glowing ultrasonic radar wave ring in front of sensor
  const sonarGeo = new THREE.RingGeometry(0.22, 0.28, 24);
  const sonarRing = new THREE.Mesh(sonarGeo, sensorGlowMat);
  sonarRing.rotation.y = Math.PI / 2;
  sonarRing.position.set(1.52, 0.42, 0);
  group.add(sonarRing);
  disposables.push(usPcbGeo, barrelGeo, sonarGeo);

  // 5-Channel Front IR Line Sensor Array under nose
  const irBarGeo = new THREE.BoxGeometry(0.22, 0.07, 1.32);
  const irBar = new THREE.Mesh(irBarGeo, chipMat);
  irBar.position.set(1.26, -0.18, 0);
  group.add(irBar);

  const irLedGeo = new THREE.SphereGeometry(0.048, 8, 8);
  for (let i = -2; i <= 2; i++) {
    const led = new THREE.Mesh(irLedGeo, i === 0 ? sensorGlowMat : irRedMat);
    led.position.set(1.26, -0.24, i * 0.25);
    group.add(led);
  }
  disposables.push(irBarGeo, irLedGeo);

  // 2 Large Motorized Robot Wheels + Rear Caster
  const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.24, 24);
  wheelGeo.rotateX(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.26, 12);
  rimGeo.rotateX(Math.PI / 2);
  disposables.push(wheelGeo, rimGeo);

  const leftWheel = new THREE.Group();
  leftWheel.position.set(-0.22, -0.08, 0.96);
  leftWheel.add(new THREE.Mesh(wheelGeo, tireMat), new THREE.Mesh(rimGeo, yellowRimMat));

  const rightWheel = new THREE.Group();
  rightWheel.position.set(-0.22, -0.08, -0.96);
  rightWheel.add(new THREE.Mesh(wheelGeo, tireMat), new THREE.Mesh(rimGeo, yellowRimMat));
  group.add(leftWheel, rightWheel);

  // Caster wheel at front-bottom
  const casterGeo = new THREE.SphereGeometry(0.16, 14, 12);
  const caster = new THREE.Mesh(casterGeo, silverMat);
  caster.position.set(0.95, -0.34, 0);
  group.add(caster);
  disposables.push(casterGeo);

  return {
    group,
    disposables,
    animate: (elapsed, hover) => {
      const rot = elapsed * (2.4 + hover * 3.0);
      leftWheel.rotation.z = -rot;
      rightWheel.rotation.z = -rot;
      const wave = (elapsed * 1.4) % 1;
      sonarRing.position.x = 1.35 + wave * 0.55;
      sonarRing.scale.setScalar(0.6 + wave * 1.2);
    },
  };
}

/**
 * 5. REAL-TIME FACE RECOGNITION CAMERA + OPENCV BOUNDING RETICLE
 * Precision machined optical camera with multi-ring lens barrel, sapphire glass optic,
 * tripod stand, and a floating 3D holographic face-scan bounding box in front of the lens.
 */
export function createVisionCameraModel(): SubjectModelBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x182132,
    roughness: 0.45,
    metalness: 0.72,
  });
  const metalRingMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.2,
    metalness: 0.95,
  });
  const glassLensMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c4a6e,
    emissive: 0x0284c7,
    emissiveIntensity: 0.7,
    roughness: 0.05,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
  });
  const cyanScanMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  const recLedMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 2.0,
  });
  disposables.push(bodyMat, metalRingMat, glassLensMat, cyanScanMat, recLedMat);

  // Camera Main Housing
  const camBodyGeo = new THREE.BoxGeometry(1.45, 1.08, 0.92);
  const camBody = new THREE.Mesh(camBodyGeo, bodyMat);
  camBody.position.set(0, 0.12, -0.45);
  group.add(camBody);

  // Viewfinder bump on top
  const vfGeo = new THREE.BoxGeometry(0.64, 0.26, 0.56);
  const vf = new THREE.Mesh(vfGeo, bodyMat);
  vf.position.set(0, 0.76, -0.45);
  group.add(vf);

  // Recording status LED
  const ledGeo = new THREE.SphereGeometry(0.06, 10, 8);
  const led = new THREE.Mesh(ledGeo, recLedMat);
  led.position.set(0.52, 0.46, 0.02);
  group.add(led);

  // Multi-step LatheGeometry optical lens barrel
  const barrelPoints = [
    new THREE.Vector2(0.46, 0),
    new THREE.Vector2(0.5, 0.08),
    new THREE.Vector2(0.48, 0.35),
    new THREE.Vector2(0.54, 0.4),
    new THREE.Vector2(0.54, 0.65),
    new THREE.Vector2(0.48, 0.72),
    new THREE.Vector2(0.42, 0.72),
  ];
  const barrelGeo = new THREE.LatheGeometry(barrelPoints, 28);
  barrelGeo.rotateX(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, bodyMat);
  barrel.position.set(0, 0.12, 0.01);
  group.add(barrel);

  // Brushed aluminum focus ring
  const focusRingGeo = new THREE.TorusGeometry(0.53, 0.035, 10, 28);
  const focusRing = new THREE.Mesh(focusRingGeo, metalRingMat);
  focusRing.position.set(0, 0.12, 0.45);
  group.add(focusRing);

  // Sapphire curved front glass optic
  const opticGeo = new THREE.SphereGeometry(0.42, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.45);
  opticGeo.rotateX(Math.PI / 2);
  const optic = new THREE.Mesh(opticGeo, glassLensMat);
  optic.position.set(0, 0.12, 0.44);
  group.add(optic);

  // Desk / Mount Base
  const standNeckGeo = new THREE.CylinderGeometry(0.14, 0.18, 0.45, 14);
  const standNeck = new THREE.Mesh(standNeckGeo, metalRingMat);
  standNeck.position.set(0, -0.62, -0.45);
  const standBaseGeo = new THREE.CylinderGeometry(0.68, 0.76, 0.12, 24);
  const standBase = new THREE.Mesh(standBaseGeo, bodyMat);
  standBase.position.set(0, -0.86, -0.45);
  group.add(standNeck, standBase);
  disposables.push(camBodyGeo, vfGeo, ledGeo, barrelGeo, focusRingGeo, opticGeo, standNeckGeo, standBaseGeo);

  // Floating 3D OpenCV Face-Recognition Bounding Reticle & Scan Line in front of lens
  const reticleGroup = new THREE.Group();
  reticleGroup.position.set(0, 0.12, 1.48);

  const cornerBarGeo = new THREE.BoxGeometry(0.32, 0.045, 0.045);
  const cornerVertGeo = new THREE.BoxGeometry(0.045, 0.32, 0.045);
  const corners: Array<[number, number]> = [
    [-0.58, 0.66],
    [0.58, 0.66],
    [-0.58, -0.66],
    [0.58, -0.66],
  ];
  for (const [cx, cy] of corners) {
    const h = new THREE.Mesh(cornerBarGeo, cyanScanMat);
    h.position.set(cx + (cx < 0 ? 0.14 : -0.14), cy, 0);
    const v = new THREE.Mesh(cornerVertGeo, cyanScanMat);
    v.position.set(cx, cy + (cy < 0 ? 0.14 : -0.14), 0);
    reticleGroup.add(h, v);
  }

  // Stylized landmark dots (eyes, nose, jaw)
  const dotGeo = new THREE.SphereGeometry(0.045, 8, 8);
  const landmarks: Array<[number, number]> = [
    [-0.22, 0.18],
    [0.22, 0.18],
    [0, 0.0],
    [-0.18, -0.26],
    [0, -0.32],
    [0.18, -0.26],
  ];
  for (const [lx, ly] of landmarks) {
    const dot = new THREE.Mesh(dotGeo, recLedMat);
    dot.position.set(lx, ly, 0);
    reticleGroup.add(dot);
  }

  const scanLineGeo = new THREE.BoxGeometry(1.16, 0.03, 0.03);
  const scanLine = new THREE.Mesh(scanLineGeo, cyanScanMat);
  reticleGroup.add(scanLine);

  group.add(reticleGroup);
  disposables.push(cornerBarGeo, cornerVertGeo, dotGeo, scanLineGeo);

  return {
    group,
    disposables,
    animate: (elapsed, hover) => {
      scanLine.position.y = Math.sin(elapsed * (2.2 + hover * 2.0)) * 0.56;
      reticleGroup.scale.setScalar(1 + Math.sin(elapsed * 2.5) * 0.04);
    },
  };
}

/**
 * 6. MODULAR CLASSROOM STEREO MICROPHONE HARDWARE (50+ Units Produced)
 * Rugged dual-capsule stereo hardware box with twin angled metal-grille condenser
 * capsules, amplifier faceplate, and a gold-plated modular 3.5mm TRS AUX jack.
 */
export function createStereoMicModel(renderer: THREE.WebGLRenderer): SubjectModelBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const faceTex = createDisplayTexture(renderer, 384, 192, (ctx, w, h) => {
    ctx.fillStyle = '#0e1624';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('STEREO MIC AMP', w / 2, 66);

    ctx.fillStyle = '#22d3ee';
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.fillText('L-CH   ·   3.5MM AUX   ·   R-CH', w / 2, 118);
    ctx.fillStyle = '#10b981';
    ctx.fillText('50+ UNITS BUILT · MODULAR', w / 2, 152);
  });
  disposables.push(faceTex);

  const boxMat = new THREE.MeshStandardMaterial({
    color: 0x1a2232,
    roughness: 0.55,
    metalness: 0.45,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    emissiveMap: faceTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });
  const meshGrilleMat = new THREE.MeshStandardMaterial({
    color: 0xdbe6f0,
    roughness: 0.26,
    metalness: 0.94,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.18,
    metalness: 0.95,
  });
  const emeraldLedMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 1.9,
  });
  disposables.push(boxMat, faceMat, meshGrilleMat, goldMat, emeraldLedMat);

  // Main Enclosure Box
  const enclosureGeo = new THREE.BoxGeometry(2.3, 1.05, 1.15);
  const enclosure = new THREE.Mesh(enclosureGeo, boxMat);
  enclosure.position.set(0, -0.35, 0);
  group.add(enclosure);

  const faceGeo = new THREE.PlaneGeometry(2.14, 0.9);
  const face = new THREE.Mesh(faceGeo, faceMat);
  face.position.set(0, -0.35, 0.585);
  group.add(face);

  // Twin Angled Stereo Condenser Microphone Capsules
  const stemGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.72, 16);
  const headGeo = new THREE.SphereGeometry(0.36, 20, 16);
  const bandGeo = new THREE.TorusGeometry(0.36, 0.032, 8, 24);
  bandGeo.rotateX(Math.PI / 2);

  const makeCapsule = (side: -1 | 1) => {
    const cap = new THREE.Group();
    cap.position.set(side * 0.76, 0.18, 0);
    cap.rotation.z = -side * 0.34;
    const stem = new THREE.Mesh(stemGeo, boxMat);
    stem.position.y = 0.3;
    const head = new THREE.Mesh(headGeo, meshGrilleMat);
    head.position.y = 0.78;
    const band = new THREE.Mesh(bandGeo, goldMat);
    band.position.y = 0.78;
    cap.add(stem, head, band);
    group.add(cap);
    return cap;
  };
  const capL = makeCapsule(-1);
  const capR = makeCapsule(1);

  // Gold-Plated Replaceable 3.5mm TRS AUX Plug protruding from right side
  const jackSleeveGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.36, 16);
  jackSleeveGeo.rotateZ(Math.PI / 2);
  const jackSleeve = new THREE.Mesh(jackSleeveGeo, boxMat);
  jackSleeve.position.set(1.32, -0.38, 0);
  const auxTipGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.44, 14);
  auxTipGeo.rotateZ(Math.PI / 2);
  const auxTip = new THREE.Mesh(auxTipGeo, goldMat);
  auxTip.position.set(1.66, -0.38, 0);
  group.add(jackSleeve, auxTip);

  // Power LED
  const ledGeo = new THREE.SphereGeometry(0.06, 10, 8);
  const led = new THREE.Mesh(ledGeo, emeraldLedMat);
  led.position.set(-0.92, 0.02, 0.59);
  group.add(led);

  disposables.push(enclosureGeo, faceGeo, stemGeo, headGeo, bandGeo, jackSleeveGeo, auxTipGeo, ledGeo);

  return {
    group,
    disposables,
    animate: (elapsed, hover) => {
      const vib = Math.sin(elapsed * 6.0) * (0.02 + hover * 0.04);
      capL.rotation.z = 0.34 + vib;
      capR.rotation.z = -0.34 - vib;
    },
  };
}

/**
 * 7. BENCH OSCILLOSCOPE & HARDWARE DIAGNOSTIC STATION (CROUSE Maintenance Dept)
 * Industrial digital storage oscilloscope with glowing waveform display, rotary knobs,
 * BNC terminals, and precision soldering probe.
 */
export function createOscilloscopeModel(renderer: THREE.WebGLRenderer): SubjectModelBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const scopeTex = createDisplayTexture(renderer, 384, 240, (ctx, w, h) => {
    ctx.fillStyle = '#041218';
    ctx.fillRect(0, 0, w, h);

    // Graticule grid
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.22)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += 38) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 38) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // CH1 Sine Wave (Cyan)
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (let x = 0; x < w; x += 4) {
      const y = 84 + Math.sin(x * 0.055) * 42;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // CH2 Digital PWM / CAN Frame (Amber)
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    const bits = [0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1];
    bits.forEach((b, i) => {
      const x1 = i * 32;
      const x2 = x1 + 32;
      const y = b ? 156 : 198;
      if (i === 0) ctx.moveTo(x1, y);
      else ctx.lineTo(x1, y);
      ctx.lineTo(x2, y);
    });
    ctx.stroke();
  });
  disposables.push(scopeTex);

  const shellMat = new THREE.MeshStandardMaterial({
    color: 0x1f2937,
    roughness: 0.58,
    metalness: 0.35,
  });
  const knobMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.9,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.1,
    roughness: 0.3,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    map: scopeTex,
    emissiveMap: scopeTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.95,
    roughness: 0.14,
  });
  disposables.push(shellMat, knobMat, amberMat, screenMat);

  const chassisGeo = new THREE.BoxGeometry(2.6, 1.56, 1.12);
  group.add(new THREE.Mesh(chassisGeo, shellMat));

  const screenGeo = new THREE.PlaneGeometry(1.58, 1.05);
  const screen = new THREE.Mesh(screenGeo, screenMat);
  screen.position.set(-0.36, 0.08, 0.57);
  group.add(screen);

  // Rotary knobs on right control panel
  const knobGeo = new THREE.CylinderGeometry(0.11, 0.12, 0.16, 16);
  knobGeo.rotateX(Math.PI / 2);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 2; col++) {
      const k = new THREE.Mesh(knobGeo, row === 0 && col === 0 ? amberMat : knobMat);
      k.position.set(0.66 + col * 0.36, 0.44 - row * 0.36, 0.62);
      group.add(k);
    }
  }

  // Top carry handle
  const handleGeo = new THREE.TorusGeometry(0.55, 0.055, 8, 20, Math.PI);
  const handle = new THREE.Mesh(handleGeo, knobMat);
  handle.position.set(0, 0.78, 0);
  group.add(handle);

  // BNC Probe connectors at bottom right
  const bncGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.22, 14);
  bncGeo.rotateX(Math.PI / 2);
  for (let c = 0; c < 2; c++) {
    const b = new THREE.Mesh(bncGeo, knobMat);
    b.position.set(0.66 + c * 0.36, -0.56, 0.62);
    group.add(b);
  }
  disposables.push(chassisGeo, screenGeo, knobGeo, handleGeo, bncGeo);

  return { group, disposables };
}

/**
 * 8. ACADEMIC MORTARBOARD CAP & 7 ORBITING COURSE STARS (IUST Teaching Assistant)
 */
export function createAcademyCapModel(courseCount = 7): SubjectModelBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const fabricMat = new THREE.MeshStandardMaterial({
    color: 0x0f1f3d,
    roughness: 0.76,
    metalness: 0.12,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.75,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.15,
    roughness: 0.24,
    metalness: 0.88,
  });
  const pageMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.82,
    metalness: 0.04,
  });
  disposables.push(fabricMat, trimMat, goldMat, pageMat);

  // Graduation Mortarboard Cap
  const capGroup = new THREE.Group();
  capGroup.position.set(0, 0.42, 0);
  capGroup.rotation.set(0.14, Math.PI / 4, -0.1);

  const boardGeo = new THREE.BoxGeometry(1.75, 0.09, 1.75);
  capGroup.add(new THREE.Mesh(boardGeo, fabricMat));

  const skullGeo = new THREE.CylinderGeometry(0.56, 0.64, 0.56, 20);
  const skull = new THREE.Mesh(skullGeo, fabricMat);
  skull.position.y = -0.32;
  capGroup.add(skull);

  // Cyan university band
  const bandGeo = new THREE.CylinderGeometry(0.645, 0.645, 0.1, 20);
  const band = new THREE.Mesh(bandGeo, trimMat);
  band.position.y = -0.52;
  capGroup.add(band);

  // Golden top button + draped tassel
  const btnGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.08, 12);
  const btn = new THREE.Mesh(btnGeo, goldMat);
  btn.position.y = 0.07;
  capGroup.add(btn);

  const tasselCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.08, 0),
    new THREE.Vector3(0.65, 0.08, 0.65),
    new THREE.Vector3(0.92, -0.12, 0.92),
    new THREE.Vector3(0.95, -0.68, 0.95),
  ]);
  const tasselGeo = new THREE.TubeGeometry(tasselCurve, 20, 0.032, 8, false);
  capGroup.add(new THREE.Mesh(tasselGeo, goldMat));
  group.add(capGroup);

  // Open Engineering Textbook underneath
  const bookGroup = new THREE.Group();
  bookGroup.position.set(0, -0.66, 0);
  const coverGeo = new THREE.BoxGeometry(1.02, 0.07, 1.28);
  const leftCover = new THREE.Mesh(coverGeo, fabricMat);
  leftCover.position.set(-0.5, 0.06, 0);
  leftCover.rotation.z = -0.16;
  const rightCover = new THREE.Mesh(coverGeo, fabricMat);
  rightCover.position.set(0.5, 0.06, 0);
  rightCover.rotation.z = 0.16;
  const pageGeo = new THREE.BoxGeometry(0.94, 0.09, 1.18);
  const leftPage = new THREE.Mesh(pageGeo, pageMat);
  leftPage.position.set(-0.48, 0.13, 0);
  leftPage.rotation.z = -0.16;
  const rightPage = new THREE.Mesh(pageGeo, pageMat);
  rightPage.position.set(0.48, 0.13, 0);
  rightPage.rotation.z = 0.16;
  bookGroup.add(leftCover, rightCover, leftPage, rightPage);
  group.add(bookGroup);

  // 7 Orbiting Golden Course Nodes (1 per IUST TA course)
  const courseRing = new THREE.Group();
  const starGeo = new THREE.OctahedronGeometry(0.15, 0);
  for (let i = 0; i < courseCount; i++) {
    const theta = (i / courseCount) * Math.PI * 2;
    const star = new THREE.Mesh(starGeo, goldMat);
    star.position.set(Math.cos(theta) * 1.65, Math.sin(theta * 2) * 0.25, Math.sin(theta) * 1.65);
    courseRing.add(star);
  }
  group.add(courseRing);

  disposables.push(boardGeo, skullGeo, bandGeo, btnGeo, tasselGeo, coverGeo, pageGeo, starGeo);

  return {
    group,
    disposables,
    animate: (elapsed, hover) => {
      courseRing.rotation.y = -elapsed * (0.75 + hover * 0.8);
      capGroup.position.y = 0.42 + Math.sin(elapsed * 2.0) * 0.06;
    },
  };
}

/**
 * 9. BACK-END SERVER RACK & SQL DATABASE STACK (FardAmaan — Python / Django / DRF)
 */
export function createServerRackModel(): SubjectModelBundle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const rackMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.48,
    metalness: 0.72,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.82,
  });
  const cyanMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.7,
    roughness: 0.2,
  });
  const emeraldMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 1.7,
    roughness: 0.2,
  });
  disposables.push(rackMat, bladeMat, cyanMat, emeraldMat);

  // Main Server Cabinet
  const cabGeo = new THREE.BoxGeometry(1.48, 2.2, 1.18);
  const cab = new THREE.Mesh(cabGeo, rackMat);
  cab.position.set(-0.35, 0, 0);
  group.add(cab);

  // 4 Illuminated Server Blades
  const bladeGeo = new THREE.BoxGeometry(1.32, 0.36, 0.08);
  const ledBarGeo = new THREE.BoxGeometry(0.46, 0.06, 0.04);
  const leds: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const y = 0.72 - i * 0.48;
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.position.set(-0.35, y, 0.59);
    group.add(blade);

    const bar = new THREE.Mesh(ledBarGeo, i % 2 === 0 ? cyanMat : emeraldMat);
    bar.position.set(-0.62, y, 0.64);
    group.add(bar);
    leds.push(bar);
  }

  // Stacked SQL Database Cylinder Array alongside Server Rack
  const dbGroup = new THREE.Group();
  dbGroup.position.set(0.95, -0.15, 0.15);
  const discGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.26, 24);
  const ringGeo = new THREE.TorusGeometry(0.49, 0.025, 8, 28);
  ringGeo.rotateX(Math.PI / 2);

  for (let d = 0; d < 3; d++) {
    const dy = (d - 1) * 0.42;
    const disc = new THREE.Mesh(discGeo, bladeMat);
    disc.position.y = dy;
    const ring = new THREE.Mesh(ringGeo, d === 1 ? emeraldMat : cyanMat);
    ring.position.y = dy;
    dbGroup.add(disc, ring);
  }
  group.add(dbGroup);

  disposables.push(cabGeo, bladeGeo, ledBarGeo, discGeo, ringGeo);

  return {
    group,
    disposables,
    animate: (elapsed, hover) => {
      dbGroup.position.y = -0.15 + Math.sin(elapsed * 2.2) * 0.08;
      dbGroup.rotation.y = elapsed * (0.6 + hover * 0.8);
      for (let i = 0; i < leds.length; i++) {
        leds[i].scale.x = 0.65 + 0.45 * Math.abs(Math.sin(elapsed * 3.5 + i * 1.1));
      }
    },
  };
}
