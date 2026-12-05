import * as THREE from 'three';

/**
 * Shader 2: Singularity / Gargantua Accretion Disk Centerpiece
 * Includes:
 *  - Swirling relativistic plasma accretion disk with Doppler-shifted inner core
 *  - Gravitational photon ring + Fresnel event-horizon lensing halo
 */

const ACCRETION_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vLocalPos;

  void main() {
    vUv = uv;
    vLocalPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ACCRETION_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec3 uInnerColor;
  uniform vec3 uOuterColor;
  uniform vec3 uCyanAccent;

  varying vec2 vUv;
  varying vec3 vLocalPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise2d(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm2(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * noise2d(p);
      p = p * 2.05 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    // Polar coordinates on annular disk plane
    vec2 p = vLocalPos.xy;
    float r = length(p);
    float angle = atan(p.y, p.x);

    // Normalized radial coordinate across ring [1.08 .. 3.6]
    float radialT = clamp((r - 1.08) / (3.55 - 1.08), 0.0, 1.0);

    // Differential Keplerian orbital shear (inner plasma orbits faster)
    float angularVel = (1.6 / (0.35 + radialT)) * uTime * 0.42;
    float spiralAngle = angle + angularVel + log(r + 0.001) * 3.8;

    vec2 polarSample = vec2(spiralAngle * 2.2, radialT * 7.5 - uTime * 0.14);
    float filaments = fbm2(polarSample);
    float fineStreaks = fbm2(vec2(spiralAngle * 5.4, radialT * 14.0));

    // Radial brightness profile with razor-sharp inner ISCO photon edge
    float innerEdge = smoothstep(0.0, 0.09, radialT);
    float outerFade = 1.0 - smoothstep(0.45, 1.0, radialT);
    float photonEdge = exp(-pow((radialT - 0.065) * 16.0, 2.0));

    // Relativistic Doppler beaming (brighter on approaching left limb)
    float doppler = 0.72 + 0.52 * smoothstep(-1.0, 1.0, -cos(angle - 0.4));

    float intensity = (0.38 + filaments * 0.95 + fineStreaks * 0.45) * innerEdge * outerFade * doppler;
    intensity += photonEdge * 1.45;

    // Temperature gradient: scorching white-amber inner -> solar amber mid -> ionized cyan rim
    vec3 tempCol = mix(uInnerColor, uOuterColor, smoothstep(0.04, 0.62, radialT));
    tempCol = mix(tempCol, uCyanAccent, smoothstep(0.62, 0.98, radialT) * 0.45);
    tempCol += vec3(1.0, 0.97, 0.88) * photonEdge * 1.1;

    float alpha = clamp(intensity * 0.92, 0.0, 1.0) * innerEdge * outerFade;
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(tempCol * intensity * 1.35, alpha);
  }
`;

const HALO_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;

  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const HALO_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec3 uPhotonColor;
  uniform vec3 uRimColor;

  varying vec3 vNormal;
  varying vec3 vViewPos;

  void main() {
    vec3 viewDir = normalize(vViewPos);
    float ndotv = clamp(dot(normalize(vNormal), viewDir), 0.0, 1.0);

    // Gravitational lensing photon ring concentrated near event horizon limb
    float fresnel = pow(1.0 - ndotv, 3.8);
    float innerRing = exp(-pow((ndotv - 0.22) * 11.0, 2.0));
    float pulse = 0.92 + 0.08 * sin(uTime * 1.7);

    vec3 color = mix(uRimColor, uPhotonColor, innerRing) * (fresnel * 1.7 + innerRing * 1.5) * pulse;
    float alpha = clamp((fresnel * 0.85 + innerRing * 0.95), 0.0, 1.0);

    gl_FragColor = vec4(color, alpha);
  }
`;

export interface SingularityBundle {
  group: THREE.Group;
  update: (elapsed: number) => void;
  dispose: () => void;
}

export function createSingularityLandmark(): SingularityBundle {
  const group = new THREE.Group();

  // 1. Pitch-black Event Horizon Core
  const coreGeo = new THREE.SphereGeometry(1.0, 48, 36);
  const coreMat = new THREE.MeshBasicMaterial({ color: 0x010205 });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  group.add(coreMesh);

  // 2. Gravitational Photon Ring & Fresnel Lensing Shell
  const haloGeo = new THREE.SphereGeometry(1.26, 48, 36);
  const haloMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPhotonColor: { value: new THREE.Color('#fde68a') },
      uRimColor: { value: new THREE.Color('#22d3ee') },
    },
    vertexShader: HALO_VERTEX_SHADER,
    fragmentShader: HALO_FRAGMENT_SHADER,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  group.add(haloMesh);

  // 3. Primary Equatorial Accretion Disk
  const diskGeo = new THREE.RingGeometry(1.06, 3.6, 128, 6);
  const diskMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uInnerColor: { value: new THREE.Color('#fffbeb') },
      uOuterColor: { value: new THREE.Color('#f59e0b') },
      uCyanAccent: { value: new THREE.Color('#22d3ee') },
    },
    vertexShader: ACCRETION_VERTEX_SHADER,
    fragmentShader: ACCRETION_FRAGMENT_SHADER,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const primaryDisk = new THREE.Mesh(diskGeo, diskMat);
  primaryDisk.rotation.x = Math.PI * 0.42;
  primaryDisk.rotation.y = -0.18;
  group.add(primaryDisk);

  // 4. Gravitationally Lensed Secondary Vertical Arc (Interstellar Gargantua effect)
  const lensedGeo = new THREE.RingGeometry(1.08, 2.35, 96, 4);
  const lensedDisk = new THREE.Mesh(lensedGeo, diskMat);
  lensedDisk.rotation.x = Math.PI * 0.06;
  lensedDisk.rotation.z = 0.22;
  group.add(lensedDisk);

  return {
    group,
    update: (elapsed: number) => {
      diskMat.uniforms.uTime.value = elapsed;
      haloMat.uniforms.uTime.value = elapsed;
      primaryDisk.rotation.z = elapsed * 0.04;
    },
    dispose: () => {
      coreGeo.dispose();
      coreMat.dispose();
      haloGeo.dispose();
      haloMat.dispose();
      diskGeo.dispose();
      lensedGeo.dispose();
      diskMat.dispose();
    },
  };
}
