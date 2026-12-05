/**
 * Cinematic Post-Processing ShaderPass
 * Dynamic velocity-linked Chromatic Aberration + Radial Vignette + Subtle Film Grain.
 */

export const CinematicPostShader = {
  name: 'CinematicPostShader',
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uWarpVelocity: { value: 0 },
    uVignetteStrength: { value: 0.42 },
    uGrainIntensity: { value: 0.028 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;

    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;

    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uWarpVelocity;
    uniform float uVignetteStrength;
    uniform float uGrainIntensity;

    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 offset = vUv - 0.5;
      float dist = length(offset);

      // Velocity-linked chromatic aberration (razor-crisp at rest, dynamic dispersion during warp)
      float caAmount = 0.0008 + clamp(uWarpVelocity, 0.0, 4.5) * 0.0038;
      vec2 caShift = offset * dist * caAmount;

      float r = texture2D(tDiffuse, clamp(vUv + caShift, 0.0, 1.0)).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, clamp(vUv - caShift, 0.0, 1.0)).b;

      vec3 col = vec3(r, g, b);

      // Dynamic radial vignette intensifying slightly at hyperspace speeds
      float vigStrength = uVignetteStrength + clamp(uWarpVelocity, 0.0, 4.5) * 0.055;
      float vig = smoothstep(0.95, 0.28, dist * (1.0 + vigStrength * 0.45));
      col *= mix(1.0 - vigStrength * 0.55, 1.0, vig);

      // Subtle cinema-grade procedural film grain
      float grain = (rand(vUv * 512.0 + fract(uTime * 17.3)) - 0.5) * uGrainIntensity;
      col += grain;

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};
