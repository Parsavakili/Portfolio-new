import * as THREE from 'three';

/**
 * Shader 1: Volumetric Deep-Space Nebula Sky-Dome
 * Multi-octave 3D Simplex Noise + FBM with organic domain warping,
 * shifting between Abyssal Void (#02040a), Deep Indigo (#0b1129),
 * Ion Cyan (#22d3ee), and Solar Amber (#f59e0b).
 */

const NEBULA_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const NEBULA_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uWarpVelocity;
  uniform vec3 uColorVoid;
  uniform vec3 uColorIndigo;
  uniform vec3 uColorCyan;
  uniform vec3 uColorAmber;

  varying vec3 vWorldDir;
  varying vec2 vUv;

  // Compact Ashima 3D Simplex Noise
  vec4 permute(vec4 x) {
    return mod(((x * 34.0) + 1.0) * x, 289.0);
  }
  vec4 taylorInvSqrt(vec4 r) {
    return 1.79284291400159 - 0.85373472095314 * r;
  }

  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);

    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);

    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;

    i = mod(i, 289.0);
    vec4 p = permute(
      permute(
        permute(i.z + vec4(0.0, i1.z, i2.z, 1.0))
        + i.y + vec4(0.0, i1.y, i2.y, 1.0)
      )
      + i.x + vec4(0.0, i1.x, i2.x, 1.0)
    );

    float n_ = 1.0 / 7.0;
    vec3 ns = n_ * D.wyz - D.xzx;

    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);

    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);

    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);

    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));

    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);

    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x;
    p1 *= norm.y;
    p2 *= norm.z;
    p3 *= norm.w;

    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }

  float fbm(vec3 p) {
    float value = 0.0;
    float amp = 0.54;
    float freq = 1.0;
    for (int i = 0; i < 3; i++) {
      value += amp * snoise(p * freq);
      freq *= 2.08;
      amp *= 0.5;
    }
    return value;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float slowTime = uTime * 0.025;

    // Streamlined domain-warped coordinates for wispy galactic filaments
    vec3 q = vec3(
      fbm(dir * 1.45 + vec3(0.0, slowTime, 0.0)),
      fbm(dir * 1.45 + vec3(5.2, -slowTime * 0.8, 1.3)),
      fbm(dir * 1.45 + vec3(2.1, 3.7, slowTime * 0.6))
    );

    float density = fbm(dir * 2.05 + 1.25 * q + vec3(1.7, -slowTime * 0.4, 4.1));
    float ridge = 1.0 - abs(snoise(dir * 3.2 + q * 1.15));
    ridge = pow(clamp(ridge, 0.0, 1.0), 3.0);

    // Galactic plane concentration band tilted across the sky-dome
    float galacticBand = exp(-pow(dir.y * 1.65 + dir.x * 0.45, 2.0) * 2.4);

    // Layer colors smoothly
    vec3 col = mix(uColorVoid, uColorIndigo, smoothstep(-0.45, 0.55, density + galacticBand * 0.35));

    // Ion Cyan cosmic ionization filaments
    float cyanMask = smoothstep(0.16, 0.76, density * 0.75 + ridge * 0.55) * (0.45 + galacticBand * 0.65);
    col = mix(col, uColorCyan * 0.54, cyanMask * 0.58);

    // Solar Amber warm dust lanes along high-energy ridges
    float amberMask = smoothstep(0.28, 0.86, q.x * 0.65 + ridge * 0.6) * galacticBand;
    col += uColorAmber * amberMask * 0.25;

    // Subtle deep dust absorption voids for cinematic contrast
    float dustOcclusion = smoothstep(0.15, 0.72, q.z);
    col *= mix(1.0, 0.55, dustOcclusion * 0.6);

    // Subtle hyperspace luminance shift during warp
    col += uColorCyan * (uWarpVelocity * 0.025) * galacticBand;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export interface NebulaDomeBundle {
  mesh: THREE.Mesh;
  update: (elapsed: number, warpVelocity: number) => void;
  dispose: () => void;
}

function createBakedNebulaTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Deep obsidian base
    const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
    baseGrad.addColorStop(0, '#02040a');
    baseGrad.addColorStop(0.45, '#070d20');
    baseGrad.addColorStop(0.55, '#0b132e');
    baseGrad.addColorStop(1, '#02040a');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    // Layered soft galactic nebula clouds (Ion Cyan, Deep Indigo, Solar Amber)
    const clouds: Array<[number, number, number, string]> = [
      [240, 235, 210, 'rgba(34, 211, 238, 0.16)'],
      [520, 270, 260, 'rgba(14, 116, 144, 0.18)'],
      [780, 225, 220, 'rgba(34, 211, 238, 0.14)'],
      [380, 255, 165, 'rgba(245, 158, 11, 0.10)'],
      [710, 275, 150, 'rgba(245, 158, 11, 0.09)'],
      [120, 270, 180, 'rgba(30, 58, 138, 0.22)'],
      [920, 250, 190, 'rgba(30, 58, 138, 0.22)'],
    ];

    clouds.forEach(([cx, cy, r, color]) => {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, color);
      g.addColorStop(0.55, color.replace(/0\.\d+\)/, '0.04)'));
      g.addColorStop(1, 'rgba(2, 4, 10, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    });

    // Subtle distant micro-starfield dust embedded in sky-dome
    let seed = 4201;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 420; i++) {
      const sx = rand() * w;
      const sy = rand() * h;
      const sr = 0.5 + rand() * 1.1;
      const alpha = 0.2 + rand() * 0.55;
      ctx.fillStyle =
        i % 7 === 0
          ? `rgba(186, 230, 253, ${alpha})`
          : i % 11 === 0
            ? `rgba(253, 224, 71, ${alpha * 0.85})`
            : `rgba(248, 250, 252, ${alpha})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createNebulaSkyDome(isLightweight = false): NebulaDomeBundle {
  if (isLightweight) {
    const geometry = new THREE.SphereGeometry(1200, 24, 16);
    const texture = createBakedNebulaTexture();
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = -10;

    return {
      mesh,
      update: (elapsed: number) => {
        mesh.rotation.y = elapsed * 0.008;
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
      uTime: { value: 0 },
      uWarpVelocity: { value: 0 },
      uColorVoid: { value: new THREE.Color('#02040a') },
      uColorIndigo: { value: new THREE.Color('#0b1129') },
      uColorCyan: { value: new THREE.Color('#22d3ee') },
      uColorAmber: { value: new THREE.Color('#f59e0b') },
    },
    vertexShader: NEBULA_VERTEX_SHADER,
    fragmentShader: NEBULA_FRAGMENT_SHADER,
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
      material.uniforms.uTime.value = elapsed;
      material.uniforms.uWarpVelocity.value = warpVelocity;
    },
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}
