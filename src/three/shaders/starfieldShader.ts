import * as THREE from 'three';

/**
 * Shader 3: Relativistic Warp-Drive Starfield
 * GPU-driven 9,000+ multi-spectral starfield (O/B blue-white, A/F white,
 * G warm solar, K amber) rendered as stretchable hyperspace streak quads
 * modulated by `uWarpVelocity` and per-star twinkle phase.
 */

const STARFIELD_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aOffset;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;

  uniform float uTime;
  uniform float uWarpVelocity;
  uniform float uCameraZ;
  uniform float uFieldDepth;

  varying vec3 vColor;
  varying vec2 vUv;
  varying float vTwinkle;
  varying float vWarp;

  void main() {
    vUv = uv;
    vColor = aColor;
    vWarp = uWarpVelocity;

    // Infinite wrapping star tunnel centered around camera Z so stars never run out
    vec3 starPos = aOffset;
    float relZ = mod(starPos.z - uCameraZ + uFieldDepth * 0.5, uFieldDepth) - uFieldDepth * 0.5;
    starPos.z = uCameraZ + relZ;

    // Subtle per-star harmonic twinkle
    vTwinkle = 0.72 + 0.28 * sin(uTime * (1.8 + aPhase * 2.2) + aPhase * 31.415);

    // Distance attenuation & soft wrap fade near cylinder edges
    float edgeFade = 1.0 - smoothstep(uFieldDepth * 0.36, uFieldDepth * 0.5, abs(relZ));
    vTwinkle *= edgeFade;

    // Transform quad in view space: stretch radially/along Z during hyperspace warp
    vec4 mvCenter = modelViewMatrix * vec4(starPos, 1.0);
    float streakLength = aSize * (1.0 + uWarpVelocity * 11.5);
    float width = aSize * mix(1.0, 0.55, clamp(uWarpVelocity * 0.3, 0.0, 0.65));

    // Direction away from screen center for relativistic radial streak elongation
    vec2 radialDir = normalize(mvCenter.xy + vec2(0.0001, 0.0001));
    vec2 perpDir = vec2(-radialDir.y, radialDir.x);

    vec2 localPos = position.xy;
    vec2 displaced = perpDir * (localPos.x * width) + radialDir * (localPos.y * streakLength);

    mvCenter.xy += displaced;
    gl_Position = projectionMatrix * mvCenter;
  }
`;

const STARFIELD_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec3 vColor;
  varying vec2 vUv;
  varying float vTwinkle;
  varying float vWarp;

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;

    // Core pinpoint glow + smooth Gaussian falloff along stretched streak
    float distSq = centered.x * centered.x * (1.0 + vWarp * 1.4) + centered.y * centered.y;
    float glow = exp(-distSq * 4.2);
    float core = exp(-distSq * 18.0);

    float alpha = clamp(glow * vTwinkle, 0.0, 1.0);
    if (alpha < 0.015) discard;

    // Slight blue-shift along hyperspace streak core at high warp velocity
    vec3 warpTint = mix(vColor, vec3(0.65, 0.94, 1.0), clamp(vWarp * 0.22, 0.0, 0.55));
    vec3 finalCol = warpTint * (0.9 + core * 1.45);

    gl_FragColor = vec4(finalCol, alpha);
  }
`;

export interface StarfieldBundle {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  setStarCountRatio: (ratio: number) => void;
  update: (elapsed: number, warpVelocity: number, cameraZ: number) => void;
  dispose: () => void;
}

// Blackbody-inspired spectral palette (O, B, A, F, G, K)
const SPECTRAL_PALETTE = [
  new THREE.Color('#93c5fd'), // O-type blue-white
  new THREE.Color('#bae6fd'), // B-type ion blue-white
  new THREE.Color('#f8fafc'), // A-type pure white
  new THREE.Color('#fef3c7'), // F/G-type warm solar white
  new THREE.Color('#fcd34d'), // G-type golden star
  new THREE.Color('#f59e0b'), // K-type solar amber
];

export function createWarpStarfield(starCount = 9000): StarfieldBundle {
  const fieldDepth = 260;
  const baseQuad = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = baseQuad.index;
  geometry.attributes.position = baseQuad.attributes.position;
  geometry.attributes.uv = baseQuad.attributes.uv;
  baseQuad.dispose();

  const offsets = new Float32Array(starCount * 3);
  const colors = new Float32Array(starCount * 3);
  const sizes = new Float32Array(starCount);
  const phases = new Float32Array(starCount);

  // Deterministic pseudo-random distribution for consistent framing
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < starCount; i++) {
    // Hollow cylindrical distribution keeping direct camera lens corridor clear
    const radius = 14 + Math.pow(rand(), 0.72) * 155;
    const theta = rand() * Math.PI * 2;
    const z = (rand() - 0.5) * fieldDepth;

    offsets[i * 3] = Math.cos(theta) * radius;
    offsets[i * 3 + 1] = Math.sin(theta) * radius * 0.78;
    offsets[i * 3 + 2] = z;

    // Weighted spectral distribution (mostly white/blue-white, occasional amber giants)
    const rSpec = rand();
    const paletteIndex =
      rSpec < 0.22 ? 0 : rSpec < 0.45 ? 1 : rSpec < 0.72 ? 2 : rSpec < 0.87 ? 3 : rSpec < 0.95 ? 4 : 5;
    const c = SPECTRAL_PALETTE[paletteIndex];
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;

    sizes[i] = 0.14 + Math.pow(rand(), 3.2) * 0.65;
    phases[i] = rand();
  }

  geometry.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
  geometry.setAttribute('aColor', new THREE.InstancedBufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.InstancedBufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
  geometry.instanceCount = starCount;

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uWarpVelocity: { value: 0 },
      uCameraZ: { value: 48 },
      uFieldDepth: { value: fieldDepth },
    },
    vertexShader: STARFIELD_VERTEX_SHADER,
    fragmentShader: STARFIELD_FRAGMENT_SHADER,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;

  return {
    mesh,
    material,
    setStarCountRatio: (ratio: number) => {
      geometry.instanceCount = Math.max(
        1800,
        Math.floor(starCount * THREE.MathUtils.clamp(ratio, 0.2, 1))
      );
    },
    update: (elapsed: number, warpVelocity: number, cameraZ: number) => {
      material.uniforms.uTime.value = elapsed;
      material.uniforms.uWarpVelocity.value = warpVelocity;
      material.uniforms.uCameraZ.value = cameraZ;
    },
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}
