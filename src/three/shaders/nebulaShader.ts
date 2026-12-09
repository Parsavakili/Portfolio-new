import * as THREE from 'three';

/**
 * Printed Circuit Board (PCB) Backdrop Sky-Dome & Infinite Motherboard Floor
 * Replaces deep-space nebula with an authentic dark emerald FR-4 PCB universe:
 * - Matte emerald-obsidian solder mask with copper-pour hatch
 * - 45-degree chamfered differential copper traces & signal buses
 * - ENIG gold-plated circular via pads, QFP footprints & silkscreen markings
 * - Subtle travelling cyan/amber electrical pulses along copper routing
 */

export interface NebulaDomeBundle {
  mesh: THREE.Mesh;
  update: (elapsed: number, warpVelocity: number) => void;
  setIntensity: (intensity: number) => void;
  dispose: () => void;
}

export interface PcbFloorBundle {
  mesh: THREE.Mesh;
  update: (elapsed: number, warpVelocity: number) => void;
  setIntensity: (intensity: number) => void;
  dispose: () => void;
}

function createSeededRandom(seedInit: number): () => number {
  let seed = seedInit;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/**
 * Draws authentic 45-degree chamfered PCB routing traces, gold vias,
 * QFP IC landing footprints, SMD pads, and engineering silkscreen onto a canvas.
 */
function paintPcbPattern(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  options: {
    seed: number;
    isSkyDome: boolean;
    busCount: number;
    icCount: number;
    smdCount: number;
  }
): void {
  const rand = createSeededRandom(options.seed);
  const grid = options.isSkyDome ? 32 : 32;

  // 1. Deep dark emerald FR-4 solder mask base
  if (options.isSkyDome) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#020b09');
    grad.addColorStop(0.28, '#041713');
    grad.addColorStop(0.5, '#07241c');
    grad.addColorStop(0.72, '#041713');
    grad.addColorStop(1.0, '#020b09');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = '#041914';
    ctx.fillRect(0, 0, w, h);
  }

  // 2. Subtle fiberglass weave / ground-plane copper-pour grid
  ctx.strokeStyle = options.isSkyDome
    ? 'rgba(16, 86, 68, 0.16)'
    : 'rgba(18, 108, 82, 0.24)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= w; x += grid) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += grid) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
    ctx.stroke();
  }

  // Soft ambient copper-emerald glow zones for spatial depth
  const glowPools = options.isSkyDome ? 7 : 4;
  for (let i = 0; i < glowPools; i++) {
    const cx = rand() * w;
    const cy = options.isSkyDome ? h * (0.25 + rand() * 0.5) : rand() * h;
    const r = (options.isSkyDome ? 210 : 190) + rand() * 140;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    if (i % 3 === 0) {
      g.addColorStop(0, 'rgba(34, 211, 238, 0.085)');
      g.addColorStop(1, 'rgba(4, 25, 20, 0)');
    } else if (i % 3 === 1) {
      g.addColorStop(0, 'rgba(16, 185, 129, 0.11)');
      g.addColorStop(1, 'rgba(4, 25, 20, 0)');
    } else {
      g.addColorStop(0, 'rgba(245, 158, 11, 0.065)');
      g.addColorStop(1, 'rgba(4, 25, 20, 0)');
    }
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  // Helper to draw an ENIG gold-plated via pad
  const drawVia = (vx: number, vy: number, outerR: number, glow = false) => {
    if (glow) {
      ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
      ctx.beginPath();
      ctx.arc(vx, vy, outerR * 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#d4a12a';
    ctx.beginPath();
    ctx.arc(vx, vy, outerR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = Math.max(0.8, outerR * 0.22);
    ctx.beginPath();
    ctx.arc(vx, vy, outerR * 0.82, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#03100d';
    ctx.beginPath();
    ctx.arc(vx, vy, outerR * 0.44, 0, Math.PI * 2);
    ctx.fill();
  };

  // 3. Multi-lane 45-degree chamfered PCB copper traces & differential buses
  for (let b = 0; b < options.busCount; b++) {
    const lanes = rand() < 0.35 ? 3 : rand() < 0.7 ? 2 : 1;
    const lanePitch = 8;
    let x = Math.floor(rand() * (w / grid)) * grid;
    let y = options.isSkyDome
      ? Math.floor((0.14 + rand() * 0.72) * (h / grid)) * grid
      : Math.floor(rand() * (h / grid)) * grid;

    const horizontalStart = rand() > 0.45;
    const segs = 3 + Math.floor(rand() * 4);
    const isSignalAccent = b % 5 === 0;

    const pts: Array<[number, number]> = [[x, y]];
    let dirX = horizontalStart ? (rand() > 0.5 ? 1 : -1) : 0;
    let dirY = horizontalStart ? 0 : rand() > 0.5 ? 1 : -1;

    for (let s = 0; s < segs; s++) {
      const straightLen = (2 + Math.floor(rand() * 5)) * grid;
      x += dirX * straightLen;
      y += dirY * straightLen;
      pts.push([x, y]);

      // 45-degree chamfer corner before orthogonal turn
      const diagLen = (1 + Math.floor(rand() * 2)) * (grid * 0.5);
      const nextDirX = dirX === 0 ? (rand() > 0.5 ? 1 : -1) : 0;
      const nextDirY = dirY === 0 ? (rand() > 0.5 ? 1 : -1) : 0;
      x += (dirX + nextDirX) * diagLen;
      y += (dirY + nextDirY) * diagLen;
      pts.push([x, y]);

      dirX = nextDirX;
      dirY = nextDirY;
    }

    for (let l = 0; l < lanes; l++) {
      const off = (l - (lanes - 1) * 0.5) * lanePitch;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Etched copper ridge under green solder mask
      ctx.strokeStyle = isSignalAccent
        ? options.isSkyDome
          ? 'rgba(34, 211, 238, 0.34)'
          : 'rgba(34, 211, 238, 0.44)'
        : options.isSkyDome
          ? 'rgba(16, 138, 104, 0.42)'
          : 'rgba(20, 152, 114, 0.56)';
      ctx.lineWidth = isSignalAccent ? 2.6 : 3.0;

      ctx.beginPath();
      pts.forEach(([px, py], idx) => {
        const ox = px + off;
        const oy = py + off;
        if (idx === 0) ctx.moveTo(ox, oy);
        else ctx.lineTo(ox, oy);
      });
      ctx.stroke();

      // Thin specular copper highlight center line
      ctx.strokeStyle = isSignalAccent
        ? 'rgba(165, 243, 252, 0.35)'
        : 'rgba(52, 211, 153, 0.25)';
      ctx.lineWidth = 1.0;
      ctx.stroke();

      // Terminate both ends of each trace with gold vias
      const [sx, sy] = pts[0];
      const [ex, ey] = pts[pts.length - 1];
      drawVia(sx + off, sy + off, isSignalAccent ? 5.2 : 4.4, isSignalAccent);
      drawVia(ex + off, ey + off, isSignalAccent ? 5.2 : 4.4, isSignalAccent);
    }
  }

  // 4. QFP Microcontroller Land Patterns (4-sided gold pads + silkscreen courtyard)
  const icDesignators = ['U1 STM32', 'U2 CAN_TX', 'U3 MCU', 'U4 FPGA', 'U5 ADC', 'U6 PMIC'];
  for (let i = 0; i < options.icCount; i++) {
    const cx = Math.floor((0.12 + rand() * 0.76) * (w / grid)) * grid;
    const cy = options.isSkyDome
      ? Math.floor((0.2 + rand() * 0.6) * (h / grid)) * grid
      : Math.floor((0.12 + rand() * 0.76) * (h / grid)) * grid;
    const size = 56 + Math.floor(rand() * 3) * 18;
    const half = size * 0.5;
    const pinsPerSide = 8;

    // Dark exposed thermal ground pad
    ctx.fillStyle = 'rgba(10, 58, 45, 0.65)';
    ctx.fillRect(cx - half * 0.52, cy - half * 0.52, size * 0.52, size * 0.52);

    // Crisp silkscreen courtyard outline
    ctx.strokeStyle = 'rgba(203, 244, 232, 0.38)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cx - half, cy - half, size, size);

    // Pin-1 silkscreen orientation dot
    ctx.fillStyle = 'rgba(34, 211, 238, 0.7)';
    ctx.beginPath();
    ctx.arc(cx - half + 8, cy - half + 8, 3, 0, Math.PI * 2);
    ctx.fill();

    // 4-sided ENIG gold SMD solder pads
    ctx.fillStyle = '#d9a52c';
    const padLen = 10;
    const padWid = 3.5;
    const span = size * 0.76;
    for (let p = 0; p < pinsPerSide; p++) {
      const t = -span * 0.5 + (p / (pinsPerSide - 1)) * span;
      // Top & bottom pads
      ctx.fillRect(cx + t - padWid * 0.5, cy - half - padLen - 2, padWid, padLen);
      ctx.fillRect(cx + t - padWid * 0.5, cy + half + 2, padWid, padLen);
      // Left & right pads
      ctx.fillRect(cx - half - padLen - 2, cy + t - padWid * 0.5, padLen, padWid);
      ctx.fillRect(cx + half + 2, cy + t - padWid * 0.5, padLen, padWid);
    }

    // Silkscreen designator label
    ctx.fillStyle = 'rgba(203, 244, 232, 0.45)';
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(icDesignators[i % icDesignators.length], cx, cy);
  }

  // 5. SMD 0805 Passive Footprints (Resistors & Capacitors) + Pin Headers + Silkscreen
  const smdPrefixes = ['R', 'C', 'L', 'D'];
  for (let i = 0; i < options.smdCount; i++) {
    const cx = Math.floor(rand() * (w / grid)) * grid + grid * 0.5;
    const cy = options.isSkyDome
      ? Math.floor((0.15 + rand() * 0.7) * (h / grid)) * grid + grid * 0.5
      : Math.floor(rand() * (h / grid)) * grid + grid * 0.5;
    const horizontal = rand() > 0.5;

    ctx.fillStyle = '#cf9c29';
    if (horizontal) {
      ctx.fillRect(cx - 11, cy - 4, 7, 8);
      ctx.fillRect(cx + 4, cy - 4, 7, 8);
      ctx.strokeStyle = 'rgba(203, 244, 232, 0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - 13, cy - 6, 26, 12);
    } else {
      ctx.fillRect(cx - 4, cy - 11, 8, 7);
      ctx.fillRect(cx - 4, cy + 4, 8, 7);
      ctx.strokeStyle = 'rgba(203, 244, 232, 0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - 6, cy - 13, 12, 26);
    }

    if (i % 3 === 0) {
      ctx.fillStyle = 'rgba(203, 244, 232, 0.34)';
      ctx.font = '600 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${smdPrefixes[i % 4]}${10 + i}`, cx, cy - 10);
    }
  }

  // 6. Ground-plane via stitching arrays along board edges & rail lines
  const stitchCount = options.isSkyDome ? 70 : 54;
  for (let i = 0; i < stitchCount; i++) {
    const vx = Math.floor(rand() * (w / grid)) * grid;
    const vy = options.isSkyDome
      ? Math.floor((0.12 + rand() * 0.76) * (h / grid)) * grid
      : Math.floor(rand() * (h / grid)) * grid;
    drawVia(vx, vy, 3.2, false);
  }
}

function createPcbAtmosphereSkyTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Deep, understated emerald-obsidian PCB atmosphere so hero 3D models stand out
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#010505');
    grad.addColorStop(0.3, '#020908');
    grad.addColorStop(0.47, '#03120e');
    grad.addColorStop(0.52, '#041712');
    grad.addColorStop(0.62, '#020c0a');
    grad.addColorStop(1.0, '#010505');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Very soft emerald-cyan ambient glow along the horizon band
    const pools: Array<[number, number, number, string]> = [
      [90, 126, 105, 'rgba(16, 185, 129, 0.055)'],
      [230, 130, 125, 'rgba(34, 211, 238, 0.045)'],
      [380, 124, 110, 'rgba(16, 185, 129, 0.05)'],
      [460, 132, 90, 'rgba(245, 158, 11, 0.03)'],
      [155, 133, 88, 'rgba(245, 158, 11, 0.025)'],
    ];
    pools.forEach(([cx, cy, r, color]) => {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(2, 11, 9, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

const PCB_SKY_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldDir;

  void main() {
    vUv = uv;
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PCB_SKY_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uPcbMap;
  uniform float uTime;
  uniform float uWarpVelocity;
  uniform float uIntensity;

  varying vec2 vUv;
  varying vec3 vWorldDir;

  void main() {
    vec3 baseCol = texture2D(uPcbMap, vUv).rgb;

    // Razor-sharp analytical micro-grid etched faintly into the distant horizon dome (zero texture blur)
    float horizonBand = exp(-pow(vWorldDir.y * 3.4, 2.0));
    float az = atan(vWorldDir.x, vWorldDir.z);
    float el = asin(clamp(vWorldDir.y, -1.0, 1.0));
    vec2 gridCoord = vec2(az * 24.0, el * 24.0);
    vec2 cell = abs(fract(gridCoord - 0.5) - 0.5);
    float line = 1.0 - smoothstep(0.0, 0.045, min(cell.x, cell.y));

    float pulse = 0.5 + 0.5 * sin(az * 6.0 - uTime * 0.9);
    vec3 col = baseCol;
    col += vec3(0.04, 0.24, 0.20) * line * horizonBand * (0.28 + 0.16 * pulse + uWarpVelocity * 0.12);

    gl_FragColor = vec4(col * uIntensity, 1.0);
  }
`;

export function createNebulaSkyDome(isLightweight = false): NebulaDomeBundle {
  const texture = createPcbAtmosphereSkyTexture();

  if (isLightweight) {
    const geometry = new THREE.SphereGeometry(1200, 28, 18);
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      color: new THREE.Color(1, 1, 1),
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = -10;

    return {
      mesh,
      update: (elapsed: number) => {
        mesh.rotation.y = elapsed * 0.004;
      },
      setIntensity: (intensity: number) => {
        const clamped = Math.min(1.5, Math.max(0.1, intensity));
        material.color.setRGB(clamped, clamped, clamped);
      },
      dispose: () => {
        geometry.dispose();
        texture.dispose();
        material.dispose();
      },
    };
  }

  const geometry = new THREE.SphereGeometry(1200, 36, 24);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uPcbMap: { value: texture },
      uTime: { value: 0 },
      uWarpVelocity: { value: 0 },
      uIntensity: { value: 1.0 },
    },
    vertexShader: PCB_SKY_VERTEX_SHADER,
    fragmentShader: PCB_SKY_FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;

  return {
    mesh,
    update: (elapsed: number, warpVelocity: number) => {
      mesh.rotation.y = elapsed * 0.004;
      material.uniforms.uTime.value = elapsed;
      material.uniforms.uWarpVelocity.value = warpVelocity;
    },
    setIntensity: (intensity: number) => {
      material.uniforms.uIntensity.value = Math.min(1.5, Math.max(0.1, intensity));
    },
    dispose: () => {
      geometry.dispose();
      texture.dispose();
      material.dispose();
    },
  };
}

const PCB_FLOOR_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec2 vWorldXZ;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldXZ = worldPos.xz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const PCB_FLOOR_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uBoardTex;
  uniform float uTime;
  uniform float uWarpVelocity;
  uniform float uTileRepeat;
  uniform float uFadeInner;
  uniform float uFadeOuter;
  uniform float uIntensity;

  varying vec2 vUv;
  varying vec2 vWorldXZ;

  void main() {
    float dist = length(vWorldXZ);
    float radialFade = 1.0 - smoothstep(uFadeInner, uFadeOuter, dist);
    if (radialFade < 0.01) discard;

    vec2 tiledUv = vUv * uTileRepeat;
    vec3 boardCol = texture2D(uBoardTex, tiledUv).rgb;

    // Detect copper traces & gold pads from brightness/chroma for subtle live signal flow
    float traceEnergy = smoothstep(0.09, 0.34, boardCol.g + boardCol.b * 0.65);
    float ringWave = 0.5 + 0.5 * sin(dist * 0.16 - uTime * 1.35);
    float busSweep = 0.5 + 0.5 * sin((vWorldXZ.x + vWorldXZ.y) * 0.11 + uTime * 0.95);
    float pulse = pow(ringWave * busSweep, 2.8) * traceEnergy;

    // Soften brightness & desaturate slightly so the PCB acts as an understated backdrop
    // and never competes with Parsa's Core or the 3D sector models above it
    float luma = dot(boardCol, vec3(0.299, 0.587, 0.114));
    vec3 mutedBoard = mix(vec3(luma * 0.72, luma * 1.05, luma * 0.95), boardCol, 0.62);
    float centerSoften = mix(0.72, 1.0, smoothstep(8.0, 52.0, dist));
    float coreHalo = exp(-pow((dist - 32.0) * 0.09, 2.0)) * 0.08;

    vec3 finalCol = mutedBoard * 0.45 * centerSoften;
    finalCol += vec3(0.06, 0.36, 0.42) * pulse * (0.24 + uWarpVelocity * 0.15) * centerSoften;
    finalCol += vec3(0.03, 0.22, 0.18) * coreHalo;

    gl_FragColor = vec4(finalCol * uIntensity, radialFade * 0.54);
  }
`;

/**
 * Vast 3D Printed Circuit Board motherboard plane seated cleanly beneath the
 * entire orbital portfolio (y = -7.2) with smooth radial horizon fade.
 */
export function createPcbMotherboardFloor(
  renderer: THREE.WebGLRenderer,
  isLightweight = false
): PcbFloorBundle {
  const size = isLightweight ? 512 : 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    if (size !== 1024) {
      ctx.scale(size / 1024, size / 1024);
    }
    paintPcbPattern(ctx, 1024, 1024, {
      seed: 9109,
      isSkyDome: false,
      busCount: isLightweight ? 30 : 44,
      icCount: isLightweight ? 5 : 7,
      smdCount: isLightweight ? 28 : 42,
    });
  }

  const boardTex = new THREE.CanvasTexture(canvas);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  boardTex.wrapS = THREE.RepeatWrapping;
  boardTex.wrapT = THREE.RepeatWrapping;
  boardTex.anisotropy = Math.min(
    renderer.capabilities.getMaxAnisotropy(),
    isLightweight ? 4 : 8
  );
  boardTex.needsUpdate = true;

  const geometry = new THREE.PlaneGeometry(360, 360, 1, 1);
  geometry.rotateX(-Math.PI / 2);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uBoardTex: { value: boardTex },
      uTime: { value: 0 },
      uWarpVelocity: { value: 0 },
      uTileRepeat: { value: 5.5 },
      uFadeInner: { value: 78.0 },
      uFadeOuter: { value: 174.0 },
      uIntensity: { value: 1.0 },
    },
    vertexShader: PCB_FLOOR_VERTEX_SHADER,
    fragmentShader: PCB_FLOOR_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(0, -7.2, 0);
  mesh.renderOrder = -5;

  return {
    mesh,
    update: (elapsed: number, warpVelocity: number) => {
      material.uniforms.uTime.value = elapsed;
      material.uniforms.uWarpVelocity.value = warpVelocity;
    },
    setIntensity: (intensity: number) => {
      material.uniforms.uIntensity.value = Math.min(1.5, Math.max(0.1, intensity));
    },
    dispose: () => {
      geometry.dispose();
      boardTex.dispose();
      material.dispose();
    },
  };
}
