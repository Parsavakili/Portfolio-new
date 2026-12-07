import * as THREE from 'three';

/**
 * Electronic Components Constellation Field ("Electronic Stars")
 * Replaces generic white star dots with a GPU-instanced constellation of 8 crisp,
 * recognizable electronic components painted onto a high-resolution 4x2 atlas:
 *   0: Axial 4-Band Resistor
 *   1: QFP Microcontroller IC (24 gull-wing pins)
 *   2: Electrolytic Capacitor
 *   3: Glowing Cyan/Emerald LED
 *   4: TO-92 Transistor (3 leads)
 *   5: SMD 103 Chip Component
 *   6: Copper Toroidal Inductor Coil
 *   7: Glass Axial Diode (1N4148 amber-gold)
 */

const COMPONENT_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aOffset;
  attribute float aSize;
  attribute float aPhase;
  attribute float aTileIndex;
  attribute float aRotPhase;
  attribute float aRotSpeed;

  uniform float uTime;
  uniform float uWarpVelocity;

  varying vec2 vAtlasUv;
  varying float vTwinkle;
  varying float vAlpha;

  void main() {
    // Subtle organic zero-gravity drift without ever colliding with the portfolio core
    vec3 worldPos = aOffset;
    worldPos.y += sin(uTime * 0.45 + aPhase * 6.2831) * 0.85;

    vec4 mvCenter = modelViewMatrix * vec4(worldPos, 1.0);
    float viewDist = -mvCenter.z;

    // Fade smoothly if camera approaches too close (prevents oversized lens photobombs)
    float nearFade = smoothstep(34.0, 62.0, viewDist);
    float farFade = 1.0 - smoothstep(210.0, 290.0, viewDist);
    vAlpha = nearFade * farFade;

    // Subtle star-like harmonic electronic shimmer
    vTwinkle = 0.82 + 0.18 * sin(uTime * (1.5 + aPhase * 1.9) + aPhase * 31.415);

    // Gentle 2D billboard rotation in view space
    float angle = aRotPhase + uTime * aRotSpeed;
    float ca = cos(angle);
    float sa = sin(angle);
    vec2 rotPos = vec2(
      position.x * ca - position.y * sa,
      position.x * sa + position.y * ca
    );

    float scaleBoost = 1.0 + uWarpVelocity * 0.16;
    mvCenter.xy += rotPos * (aSize * scaleBoost);
    gl_Position = projectionMatrix * mvCenter;

    // Compute sub-tile UV inside 4 columns x 2 rows sprite atlas
    float col = mod(aTileIndex, 4.0);
    float row = floor(aTileIndex / 4.0);
    // Canvas y=0 is top; WebGL texture v=1 is top -> flip row index
    float vRow = 1.0 - row;
    vAtlasUv = vec2((col + uv.x) / 4.0, (vRow + uv.y) / 2.0);
  }
`;

const COMPONENT_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uAtlas;
  uniform float uOpacity;

  varying vec2 vAtlasUv;
  varying float vTwinkle;
  varying float vAlpha;

  void main() {
    if (vAlpha < 0.02) discard;

    vec4 tex = texture2D(uAtlas, vAtlasUv);
    float alpha = clamp(tex.a * vAlpha * (0.42 + 0.18 * vTwinkle) * uOpacity, 0.0, 1.0);
    if (alpha < 0.03) discard;

    // Understated atmospheric tint so component stars recede cleanly behind foreground models
    vec3 col = tex.rgb * (0.66 + 0.22 * vTwinkle) * vec3(0.88, 0.97, 0.96);
    gl_FragColor = vec4(col, alpha);
  }
`;

export interface StarfieldBundle {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  setStarCountRatio: (ratio: number) => void;
  setOpacity: (opacity: number) => void;
  update: (elapsed: number, warpVelocity: number, cameraZ: number) => void;
  dispose: () => void;
}

/**
 * Procedurally paints 8 crisp, high-contrast electronic components onto a 1024x512
 * (4x2) transparent CanvasTexture atlas (256x256 per component).
 */
function createElectronicComponentsAtlas(): THREE.CanvasTexture {
  const tile = 256;
  const cols = 4;
  const rows = 2;
  const canvas = document.createElement('canvas');
  canvas.width = tile * cols;
  canvas.height = tile * rows;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const drawTile = (col: number, row: number, drawFn: (cx: number, cy: number) => void) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(col * tile, row * tile, tile, tile);
      ctx.clip();
      ctx.translate(col * tile + tile / 2, row * tile + tile / 2);
      drawFn(0, 0);
      ctx.restore();
    };

    const drawSoftAura = (color: string, radius = 92) => {
      const g = ctx.createRadialGradient(0, 0, 10, 0, 0, radius);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();
    };

    // -----------------------------------------------------------------------
    // 0: Axial 4-Band Resistor
    // -----------------------------------------------------------------------
    drawTile(0, 0, () => {
      drawSoftAura('rgba(245, 158, 11, 0.24)', 94);

      // Metallic silver wire leads
      const leadGrad = ctx.createLinearGradient(0, -6, 0, 6);
      leadGrad.addColorStop(0, '#94a3b8');
      leadGrad.addColorStop(0.5, '#f8fafc');
      leadGrad.addColorStop(1, '#64748b');
      ctx.fillStyle = leadGrad;
      ctx.fillRect(-114, -5, 228, 10);

      // Sculpted tan ceramic dog-bone resistor body
      const bodyGrad = ctx.createLinearGradient(0, -34, 0, 34);
      bodyGrad.addColorStop(0, '#f3d0a4');
      bodyGrad.addColorStop(0.45, '#d6a066');
      bodyGrad.addColorStop(1, '#8c5a2b');
      ctx.fillStyle = bodyGrad;

      ctx.beginPath();
      ctx.roundRect(-66, -32, 132, 64, 24);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 247, 237, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // 4 iconic color-code bands (Red, Violet, Orange, Gold tolerance)
      const bands: Array<[number, string]> = [
        [-42, '#ef4444'],
        [-18, '#a855f7'],
        [6, '#f97316'],
        [36, '#facc15'],
      ];
      bands.forEach(([bx, color]) => {
        ctx.fillStyle = color;
        ctx.fillRect(bx, -30, 12, 60);
      });

      // Top specular sheen
      ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.beginPath();
      ctx.roundRect(-52, -23, 104, 10, 5);
      ctx.fill();
    });

    // -----------------------------------------------------------------------
    // 1: QFP Microcontroller IC Chip (24 gull-wing silver pins)
    // -----------------------------------------------------------------------
    drawTile(1, 0, () => {
      drawSoftAura('rgba(34, 211, 238, 0.28)', 98);

      // Silver-gold gull-wing pins on all 4 sides
      ctx.fillStyle = '#e2e8f0';
      const pins = 6;
      const span = 84;
      for (let i = 0; i < pins; i++) {
        const t = -span / 2 + (i / (pins - 1)) * span;
        // Top & Bottom
        ctx.fillRect(t - 4, -84, 8, 28);
        ctx.fillRect(t - 4, 56, 8, 28);
        // Left & Right
        ctx.fillRect(-84, t - 4, 28, 8);
        ctx.fillRect(56, t - 4, 28, 8);
      }

      // Dark epoxy IC square package
      const icGrad = ctx.createLinearGradient(-56, -56, 56, 56);
      icGrad.addColorStop(0, '#334155');
      icGrad.addColorStop(0.5, '#0f172a');
      icGrad.addColorStop(1, '#1e293b');
      ctx.fillStyle = icGrad;
      ctx.beginPath();
      ctx.roundRect(-58, -58, 116, 116, 10);
      ctx.fill();

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Pin-1 glowing gold orientation dot
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(-38, -38, 6.5, 0, Math.PI * 2);
      ctx.fill();

      // Silkscreen chip marking
      ctx.fillStyle = '#bae6fd';
      ctx.font = '700 26px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('MCU', 0, -2);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
      ctx.font = '600 14px "JetBrains Mono", monospace';
      ctx.fillText('STM32', 0, 24);
    });

    // -----------------------------------------------------------------------
    // 2: Electrolytic Capacitor
    // -----------------------------------------------------------------------
    drawTile(2, 0, () => {
      drawSoftAura('rgba(56, 189, 248, 0.25)', 94);

      // Twin metallic leads extending downward
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-20, 42, 8, 66);
      ctx.fillRect(12, 42, 8, 52);

      // Cylindrical cobalt-blue aluminum sleeve
      const capGrad = ctx.createLinearGradient(-44, 0, 44, 0);
      capGrad.addColorStop(0, '#1e3a8a');
      capGrad.addColorStop(0.35, '#2563eb');
      capGrad.addColorStop(0.75, '#1d4ed8');
      capGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = capGrad;
      ctx.beginPath();
      ctx.roundRect(-44, -68, 88, 114, 14);
      ctx.fill();

      // Bright silver negative polarity stripe on right side
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(16, -64, 16, 106);

      // Minus polarity ticks along stripe
      ctx.fillStyle = '#1e293b';
      for (let m = -46; m <= 24; m += 24) {
        ctx.fillRect(20, m, 8, 10);
      }

      // Metallic aluminum top score-vent cap
      const topGrad = ctx.createRadialGradient(-8, -68, 4, 0, -68, 44);
      topGrad.addColorStop(0, '#f8fafc');
      topGrad.addColorStop(0.6, '#cbd5e1');
      topGrad.addColorStop(1, '#64748b');
      ctx.fillStyle = topGrad;
      ctx.beginPath();
      ctx.ellipse(0, -68, 43, 13, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-44, -68, 88, 114, 14);
      ctx.stroke();
    });

    // -----------------------------------------------------------------------
    // 3: Glowing Cyan/Emerald LED
    // -----------------------------------------------------------------------
    drawTile(3, 0, () => {
      drawSoftAura('rgba(34, 211, 238, 0.45)', 106);

      // Unequal anode (+) and cathode (-) silver leads
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-18, 32, 8, 78);
      ctx.fillRect(10, 32, 8, 60);

      // Translucent glowing LED dome
      const domeGrad = ctx.createRadialGradient(-12, -26, 6, 0, -14, 56);
      domeGrad.addColorStop(0, '#ecfeff');
      domeGrad.addColorStop(0.32, '#22d3ee');
      domeGrad.addColorStop(0.78, '#0891b2');
      domeGrad.addColorStop(1, '#0e7490');
      ctx.fillStyle = domeGrad;
      ctx.beginPath();
      ctx.arc(0, -18, 42, Math.PI, 0);
      ctx.lineTo(42, 26);
      ctx.lineTo(-42, 26);
      ctx.closePath();
      ctx.fill();

      // Base flange collar
      ctx.fillStyle = '#67e8f9';
      ctx.beginPath();
      ctx.roundRect(-48, 22, 96, 14, 5);
      ctx.fill();

      // Bright internal semiconductor die & specular glint
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, -8, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.ellipse(-18, -32, 7, 15, 0.4, 0, Math.PI * 2);
      ctx.fill();
    });

    // -----------------------------------------------------------------------
    // 4: TO-92 Transistor (3 gleaming silver legs)
    // -----------------------------------------------------------------------
    drawTile(0, 1, () => {
      drawSoftAura('rgba(16, 185, 129, 0.24)', 92);

      // 3 silver legs (Emitter, Base, Collector)
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      // Left leg
      ctx.beginPath();
      ctx.moveTo(-22, 18);
      ctx.lineTo(-34, 94);
      ctx.stroke();
      // Center leg
      ctx.beginPath();
      ctx.moveTo(0, 18);
      ctx.lineTo(0, 98);
      ctx.stroke();
      // Right leg
      ctx.beginPath();
      ctx.moveTo(22, 18);
      ctx.lineTo(34, 94);
      ctx.stroke();

      // Matte epoxy TO-92 dome package
      const trGrad = ctx.createLinearGradient(-46, -64, 46, 22);
      trGrad.addColorStop(0, '#475569');
      trGrad.addColorStop(0.5, '#1e293b');
      trGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = trGrad;
      ctx.beginPath();
      ctx.roundRect(-48, -68, 96, 90, [36, 36, 10, 10]);
      ctx.fill();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Silkscreen code
      ctx.fillStyle = '#a7f3d0';
      ctx.font = '700 20px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('2N2222', 0, -22);
    });

    // -----------------------------------------------------------------------
    // 5: SMD 103 Chip Component
    // -----------------------------------------------------------------------
    drawTile(1, 1, () => {
      drawSoftAura('rgba(250, 204, 21, 0.22)', 92);

      // Left & right tinned silver/gold SMD solder terminals
      const capGrad = ctx.createLinearGradient(0, -44, 0, 44);
      capGrad.addColorStop(0, '#f8fafc');
      capGrad.addColorStop(0.5, '#cbd5e1');
      capGrad.addColorStop(1, '#64748b');
      ctx.fillStyle = capGrad;
      ctx.beginPath();
      ctx.roundRect(-84, -44, 168, 88, 12);
      ctx.fill();

      // Dark resistive/ceramic center body
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-52, -42, 104, 84);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-52, -42, 104, 84);

      // Crisp SMD marking
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 38px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('103', 0, 2);
    });

    // -----------------------------------------------------------------------
    // 6: Copper Toroidal Inductor Coil
    // -----------------------------------------------------------------------
    drawTile(2, 1, () => {
      drawSoftAura('rgba(245, 158, 11, 0.3)', 96);

      // Copper wire tails
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-24, 52);
      ctx.lineTo(-32, 102);
      ctx.moveTo(24, 52);
      ctx.lineTo(32, 102);
      ctx.stroke();

      // Dark ferrite torus ring
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 34;
      ctx.beginPath();
      ctx.arc(0, -6, 48, 0, Math.PI * 2);
      ctx.stroke();

      // 14 radial gleaming enamel-copper winding turns
      const turns = 14;
      for (let i = 0; i < turns; i++) {
        const a = (i / turns) * Math.PI * 2;
        const x1 = Math.cos(a) * 28;
        const y1 = -6 + Math.sin(a) * 28;
        const x2 = Math.cos(a + 0.14) * 68;
        const y2 = -6 + Math.sin(a + 0.14) * 68;
        ctx.strokeStyle = i % 2 === 0 ? '#fbbf24' : '#d97706';
        ctx.lineWidth = 8.5;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    });

    // -----------------------------------------------------------------------
    // 7: Glass Axial Diode (1N4148 amber-orange + cathode band)
    // -----------------------------------------------------------------------
    drawTile(3, 1, () => {
      drawSoftAura('rgba(251, 146, 60, 0.34)', 94);

      // Metallic silver axial leads
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-114, -5, 228, 10);

      // Translucent orange-amber glass diode capsule
      const diodeGrad = ctx.createLinearGradient(0, -28, 0, 28);
      diodeGrad.addColorStop(0, '#fed7aa');
      diodeGrad.addColorStop(0.45, '#f97316');
      diodeGrad.addColorStop(1, '#9a3412');
      ctx.fillStyle = diodeGrad;
      ctx.beginPath();
      ctx.roundRect(-58, -26, 116, 52, 18);
      ctx.fill();

      // Crisp black cathode ring on right end
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(24, -25, 16, 50);

      // Specular glass highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.beginPath();
      ctx.roundRect(-44, -18, 60, 8, 4);
      ctx.fill();

      ctx.strokeStyle = 'rgba(254, 215, 170, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-58, -26, 116, 52, 18);
      ctx.stroke();
    });
  }

  const atlas = new THREE.CanvasTexture(canvas);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.generateMipmaps = true;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.magFilter = THREE.LinearFilter;
  atlas.needsUpdate = true;
  return atlas;
}

export function createWarpStarfield(starCount = 620): StarfieldBundle {
  // Rich, crisp electronic component star constellation filling the dark PCB sky
  const clampedCount = Math.max(320, Math.min(starCount, 840));

  const baseQuad = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = baseQuad.index;
  geometry.attributes.position = baseQuad.attributes.position;
  geometry.attributes.uv = baseQuad.attributes.uv;
  baseQuad.dispose();

  const offsets = new Float32Array(clampedCount * 3);
  const sizes = new Float32Array(clampedCount);
  const phases = new Float32Array(clampedCount);
  const tileIndices = new Float32Array(clampedCount);
  const rotPhases = new Float32Array(clampedCount);
  const rotSpeeds = new Float32Array(clampedCount);

  // Deterministic pseudo-random distribution around the orbital PCB portfolio
  let seed = 2026;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < clampedCount; i++) {
    // Distribute electronic component stars across a wide celestial dome above & around
    // the PCB motherboard, keeping the central portfolio & camera lens clear
    const isUpperCanopy = i % 4 === 0;
    let x = 0;
    let y = 0;
    let z = 0;

    if (isUpperCanopy) {
      const r = 24 + rand() * 165;
      const theta = rand() * Math.PI * 2;
      x = Math.cos(theta) * r;
      z = Math.sin(theta) * r;
      y = 28 + rand() * 88;
    } else {
      const radius = 78 + Math.pow(rand(), 0.78) * 155;
      const theta = rand() * Math.PI * 2;
      x = Math.cos(theta) * radius;
      z = Math.sin(theta) * radius;
      // Spread from just above the PCB motherboard horizon up into the upper sky
      y = 2.0 + Math.pow(rand(), 0.9) * 102;
    }

    offsets[i * 3] = x;
    offsets[i * 3 + 1] = y;
    offsets[i * 3 + 2] = z;

    // Star-scale variety: delicate distant component stars + medium recognizable hero components
    sizes[i] = 2.1 + Math.pow(rand(), 1.9) * 2.9;
    phases[i] = rand();
    tileIndices[i] = i % 8;
    rotPhases[i] = (rand() - 0.5) * Math.PI * 2;
    rotSpeeds[i] = (rand() > 0.5 ? 1 : -1) * (0.05 + rand() * 0.16);
  }

  geometry.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
  geometry.setAttribute('aSize', new THREE.InstancedBufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
  geometry.setAttribute('aTileIndex', new THREE.InstancedBufferAttribute(tileIndices, 1));
  geometry.setAttribute('aRotPhase', new THREE.InstancedBufferAttribute(rotPhases, 1));
  geometry.setAttribute('aRotSpeed', new THREE.InstancedBufferAttribute(rotSpeeds, 1));
  geometry.instanceCount = clampedCount;

  const atlas = createElectronicComponentsAtlas();

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlas },
      uTime: { value: 0 },
      uWarpVelocity: { value: 0 },
      uOpacity: { value: 1.0 },
    },
    vertexShader: COMPONENT_VERTEX_SHADER,
    fragmentShader: COMPONENT_FRAGMENT_SHADER,
    transparent: true,
    blending: THREE.NormalBlending,
    depthWrite: false,
    fog: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -2;

  return {
    mesh,
    material,
    setStarCountRatio: (ratio: number) => {
      geometry.instanceCount = Math.max(
        180,
        Math.floor(clampedCount * THREE.MathUtils.clamp(ratio, 0.35, 1))
      );
    },
    setOpacity: (opacity: number) => {
      material.uniforms.uOpacity.value = THREE.MathUtils.clamp(opacity, 0.1, 1.5);
    },
    update: (elapsed: number, warpVelocity: number, _cameraZ: number) => {
      material.uniforms.uTime.value = elapsed;
      material.uniforms.uWarpVelocity.value = warpVelocity;
    },
    dispose: () => {
      geometry.dispose();
      atlas.dispose();
      material.dispose();
    },
  };
}
