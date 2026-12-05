import * as THREE from 'three';

/**
 * Shader 5: Planetary Atmosphere Limb Scattering & Subspace Energy Pulse
 *  - `createAtmosphereMaterial`: View-dependent Rayleigh-style limb scattering halo
 *  - `createShockwaveMaterial`: Expanding subspace transmission ring pulses for Comms Array
 */

const ATMOSPHERE_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vWorldPos;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const ATMOSPHERE_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform vec3 uColorInner;
  uniform vec3 uColorOuter;
  uniform vec3 uSunDir;
  uniform float uIntensity;
  uniform float uPower;

  varying vec3 vNormal;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    // Rayleigh-inspired limb scattering strongest at grazing viewing angles
    float rim = 1.0 - max(0.0, dot(N, V));
    float scatter = pow(clamp(rim, 0.0, 1.0), uPower);

    // Subtle day/night hemisphere modulation from distant starlight
    float sunWrap = clamp(dot(N, L) * 0.5 + 0.65, 0.25, 1.15);

    vec3 col = mix(uColorInner, uColorOuter, rim) * scatter * sunWrap * uIntensity;
    float alpha = clamp(scatter * sunWrap * 0.9, 0.0, 1.0);

    gl_FragColor = vec4(col, alpha);
  }
`;

const SHOCKWAVE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHOCKWAVE_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uSpeed;
  uniform vec3 uColor;
  uniform vec3 uSecondaryColor;

  varying vec2 vUv;

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float dist = length(centered);
    if (dist > 1.0) discard;

    // 3 concentric expanding subspace pulse waves
    float waveSum = 0.0;
    for (int i = 0; i < 3; i++) {
      float offset = float(i) / 3.0;
      float radius = fract(uTime * uSpeed + offset);
      float ring = exp(-pow((dist - radius) * 22.0, 2.0));
      float fade = (1.0 - radius) * smoothstep(0.0, 0.12, radius);
      waveSum += ring * fade;
    }

    // Fine polar telemetry ticks around outer perimeter
    float angle = atan(centered.y, centered.x);
    float ticks = smoothstep(0.92, 0.99, abs(sin(angle * 24.0))) * smoothstep(0.86, 0.92, dist) * (1.0 - smoothstep(0.95, 1.0, dist));

    vec3 col = mix(uColor, uSecondaryColor, dist) * (waveSum * 1.45 + ticks * 0.55);
    float alpha = clamp(waveSum * 0.85 + ticks * 0.35, 0.0, 0.95);
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(col, alpha);
  }
`;

export function createAtmosphereMaterial(
  colorInner = '#22d3ee',
  colorOuter = '#0ea5e9',
  intensity = 1.35,
  power = 3.2
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColorInner: { value: new THREE.Color(colorInner) },
      uColorOuter: { value: new THREE.Color(colorOuter) },
      uSunDir: { value: new THREE.Vector3(0.6, 0.5, 0.6).normalize() },
      uIntensity: { value: intensity },
      uPower: { value: power },
    },
    vertexShader: ATMOSPHERE_VERTEX_SHADER,
    fragmentShader: ATMOSPHERE_FRAGMENT_SHADER,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide,
  });
}

export function createShockwaveMaterial(
  color = '#22d3ee',
  secondaryColor = '#f59e0b',
  speed = 0.28
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSpeed: { value: speed },
      uColor: { value: new THREE.Color(color) },
      uSecondaryColor: { value: new THREE.Color(secondaryColor) },
    },
    vertexShader: SHOCKWAVE_VERTEX_SHADER,
    fragmentShader: SHOCKWAVE_FRAGMENT_SHADER,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}
