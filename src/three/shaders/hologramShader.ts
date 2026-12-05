import * as THREE from 'three';

/**
 * Shader 4: Holographic Telemetry & Energy Shield Shader
 * Fresnel rim glow + animated scanlines + chromatic glitch pulse on hover/selection.
 */

const HOLOGRAM_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uGlitch;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  float hash1(float n) {
    return fract(sin(n) * 43758.5453123);
  }

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Horizontal chromatic telemetry glitch slice displacement when uGlitch > 0
    if (uGlitch > 0.001) {
      float band = floor(pos.y * 12.0 + uTime * 18.0);
      float trigger = step(0.84, hash1(band));
      pos.x += (hash1(band + 13.7) - 0.5) * 0.14 * uGlitch * trigger;
    }

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const HOLOGRAM_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uHover;
  uniform float uGlitch;
  uniform float uOpacity;
  uniform vec3 uColor;
  uniform vec3 uAccentColor;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 normal = normalize(vNormal);
    if (!gl_FrontFacing) normal = -normal;

    // Fresnel edge luminance
    float fresnel = pow(1.0 - max(0.0, dot(viewDir, normal)), 2.6);

    // Fine telemetry scanlines scrolling vertically
    float scanline = 0.5 + 0.5 * sin(vWorldPos.y * 34.0 - uTime * 5.2);
    scanline = mix(0.76, 1.0, scanline);

    // Sweeping vertical holographic data beam
    float sweep = exp(-pow(fract(vUv.y - uTime * 0.24) - 0.5, 2.0) * 32.0);

    // Subtle RGB chromatic split pulse during glitch/hover
    float glitchFlicker = 1.0 + uGlitch * 0.35 * sin(uTime * 48.0 + vUv.y * 20.0);

    vec3 baseCol = mix(uColor, uAccentColor, fresnel * 0.55 + uHover * 0.35);
    vec3 finalCol = baseCol * (0.45 + fresnel * 1.65 + sweep * 0.6 + uHover * 0.45) * scanline * glitchFlicker;

    // Add amber/cyan edge separation hint on glitch
    finalCol.r += uGlitch * fresnel * 0.35;
    finalCol.b += uGlitch * sweep * 0.4;

    float alpha = clamp((0.14 + fresnel * 0.78 + sweep * 0.22 + uHover * 0.18) * uOpacity, 0.0, 0.96);

    gl_FragColor = vec4(finalCol, alpha);
  }
`;

export interface HologramMaterialOptions {
  color?: string | number;
  accentColor?: string | number;
  opacity?: number;
  side?: THREE.Side;
}

export function createHologramMaterial(
  options: HologramMaterialOptions = {}
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uHover: { value: 0 },
      uGlitch: { value: 0 },
      uOpacity: { value: options.opacity ?? 0.85 },
      uColor: { value: new THREE.Color(options.color ?? '#22d3ee') },
      uAccentColor: { value: new THREE.Color(options.accentColor ?? '#f59e0b') },
    },
    vertexShader: HOLOGRAM_VERTEX_SHADER,
    fragmentShader: HOLOGRAM_FRAGMENT_SHADER,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: options.side ?? THREE.DoubleSide,
  });
}
