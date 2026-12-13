import * as THREE from 'three';
import { EDUCATION, LANGUAGES, SKILL_GROUPS } from '../../data/portfolio';
import {
  getSectorWaypoint,
  localToSectorWorld,
  rotateOffsetY,
  syncSectorGroupOrbit,
} from '../engine/flightPath';
import type { CosmicSectorModule, SpaceEngine } from '../engine/SpaceEngine';

interface OrbitingMoonHandle {
  orbitPivot: THREE.Group;
  moonMesh: THREE.Mesh;
  speed: number;
  baseAngle: number;
  radius: number;
  hoverTarget: number;
  hoverValue: number;
}

interface SkillPlanetHandle {
  root: THREE.Group;
  planetMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  baseY: number;
  phase: number;
  spinSpeed: number;
  hoverTarget: number;
  hoverValue: number;
  moons: OrbitingMoonHandle[];
}

const isCompactDevice = (): boolean =>
  typeof window !== 'undefined' &&
  (window.innerWidth < 768 || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent));

/**
 * Compact display label for individual skill moons so every orbiting moon
 * is immediately readable in 3D space without visual clutter.
 */
function shortenSkillLabel(skill: string): string {
  const map: Record<string, string> = {
    'ARM Architecture': 'ARM Arch',
    'Bare-Metal Programming': 'Bare-Metal',
    'CAN Bus (High-Speed & Fault-Tolerant Low-Speed)': 'CAN Bus',
    'Automotive Electronics': 'Automotive',
    'Microcontrollers': 'MCUs',
    'PID Control Systems': 'PID Ctrl',
    'Altium Designer': 'Altium PCB',
    'Schematic Capture': 'Schematics',
    'PCB Layout & DFM': 'PCB & DFM',
    'Hardware Architecture Design': 'HW Arch',
    'Prototyping & Validation': 'Prototyping',
    'Micro Soldering': 'Soldering',
    'Component-Level Troubleshooting': 'Repair/Debug',
    'Industrial Maintenance': 'Ind. Maint.',
    'Analog & Digital Circuit Design': 'Analog/Dig',
    'OpenCV & Computer Vision': 'OpenCV / CV',
    'Django & Django REST Framework (DRF)': 'Django DRF',
    'Back-End Web Development': 'Back-End',
    'HTML5 / CSS3 / JavaScript': 'Web JS/CSS',
  };
  return map[skill] ?? skill;
}

/**
 * Generates a procedural equirectangular planet surface CanvasTexture tailored
 * to each engineering domain (silicon traces, PCB copper, neural data bands, or academic globe).
 */
function createPlanetTexture(
  renderer: THREE.WebGLRenderer,
  theme: 'embedded' | 'pcb' | 'software' | 'academic'
): THREE.CanvasTexture {
  const compact = isCompactDevice();
  const w = compact ? 256 : 512;
  const h = compact ? 128 : 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const palettes = {
      embedded: { bg1: '#05152b', bg2: '#0b2d52', accent: '#22d3ee', secondary: '#0ea5e9' },
      pcb: { bg1: '#05221a', bg2: '#0b4232', accent: '#10b981', secondary: '#f59e0b' },
      software: { bg1: '#1d1206', bg2: '#3f2409', accent: '#f59e0b', secondary: '#22d3ee' },
      academic: { bg1: '#11163a', bg2: '#1f2b66', accent: '#a78bfa', secondary: '#f59e0b' },
    }[theme];

    // Atmospheric banded gradient base
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, palettes.bg1);
    grad.addColorStop(0.28, palettes.bg2);
    grad.addColorStop(0.5, palettes.bg1);
    grad.addColorStop(0.75, palettes.bg2);
    grad.addColorStop(1, palettes.bg1);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle planetary atmospheric latitude bands
    for (let i = 0; i < 9; i++) {
      const y = (i / 9) * h + h * 0.05;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(0, y, w, h * 0.045);
    }

    // Domain-specific surface circuitry / meridians
    ctx.strokeStyle = palettes.accent;
    ctx.globalAlpha = 0.52;
    ctx.lineWidth = compact ? 1.2 : 2;

    for (let row = 1; row <= 5; row++) {
      const y = (row / 6) * h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += w / 16) {
        const step = Math.sin((x / w) * Math.PI * 4 + row * 1.4) > 0.2 ? (compact ? 6 : 12) : 0;
        ctx.lineTo(x, y + step);
      }
      ctx.stroke();
    }

    // Glowing surface vias / continental nodes
    ctx.globalAlpha = 0.85;
    for (let i = 0; i < 28; i++) {
      const x = ((i * 73) % 97) * (w / 97);
      const y = ((i * 41) % 79 + 10) * (h / 100);
      const r = compact ? 1.8 : 3.2;
      ctx.fillStyle = i % 3 === 0 ? palettes.secondary : palettes.accent;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bright equatorial telemetry band
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = palettes.accent;
    ctx.fillRect(0, h * 0.49, w, compact ? 1.5 : 3);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), compact ? 2 : 4);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp floating sprite badge for planet titles and orbiting skill moons.
 */
function createLabelSprite(
  renderer: THREE.WebGLRenderer,
  text: string,
  accentHex: string,
  variant: 'planet' | 'moon'
): {
  sprite: THREE.Sprite;
  disposables: Array<{ dispose: () => void }>;
} {
  const compact = isCompactDevice();
  const isPlanet = variant === 'planet';
  const w = isPlanet ? (compact ? 256 : 384) : compact ? 160 : 224;
  const h = isPlanet ? (compact ? 64 : 96) : compact ? 44 : 58;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, w, h);

    // Dark obsidian telemetry pill backdrop
    const pad = 4;
    ctx.fillStyle = isPlanet ? 'rgba(4, 10, 24, 0.92)' : 'rgba(6, 13, 28, 0.86)';
    ctx.fillRect(pad, pad, w - pad * 2, h - pad * 2);

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = isPlanet ? (compact ? 2.5 : 4) : compact ? 1.5 : 2.5;
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

    // Subtle left accent bar on planet titles
    if (isPlanet) {
      ctx.fillStyle = accentHex;
      ctx.fillRect(pad, pad, compact ? 6 : 9, h - pad * 2);
    }

    ctx.fillStyle = isPlanet ? '#ffffff' : '#e2e8f0';
    ctx.font = isPlanet
      ? `700 ${compact ? 17 : 25}px "JetBrains Mono", monospace`
      : `600 ${compact ? 14 : 19}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2 + (isPlanet ? 3 : 0), h / 2 + 1, w - 20);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), compact ? 2 : 4);
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  if (isPlanet) {
    sprite.scale.set(4.1, 1.02, 1);
  } else {
    sprite.scale.set(1.78, 0.46, 1);
  }

  return { sprite, disposables: [tex, mat] };
}

/**
 * SECTOR 03 — PLANETARY SKILLS & ACADEMIC SYSTEM (Orbiting Parsa Vakili Core)
 * Four distinct separated planetary systems, each with a custom-textured rotating
 * planet, Saturn-style telemetry ring, floating title plaque, and individually
 * orbiting labeled moons for EVERY real skill, degree, and language:
 *  1. Embedded & Automotive Planet (13 skill moons across 2 lunar orbits)
 *  2. Hardware, PCB & Digital Planet (11 skill moons across 2 lunar orbits)
 *  3. Software, AI & Web Planet (7 skill moons)
 *  4. Education & Languages Planet (2 golden academic moons + 5 language moons)
 */
export function createSector03TelemetryMatrix(engine: SpaceEngine): CosmicSectorModule {
  const wp = getSectorWaypoint(3);
  const group = new THREE.Group();
  group.position.set(wp.anchorPos[0], wp.anchorPos[1], wp.anchorPos[2]);
  group.rotation.y = wp.facingYaw;

  const disposables: Array<{ dispose: () => void }> = [];
  const unregisterFns: Array<() => void> = [];
  const planets: SkillPlanetHandle[] = [];

  interface MoonSpec {
    id: string;
    label: string;
    fullTitle: string;
    subtitle: string;
    orbitRadius: number;
    orbitTiltX: number;
    orbitTiltZ: number;
    angle: number;
    speed: number;
    moonScale: number;
    colorHex: string;
  }

  interface PlanetSpec {
    id: string;
    title: string;
    shortBanner: string;
    subtitle: string;
    theme: 'embedded' | 'pcb' | 'software' | 'academic';
    accentHex: string;
    ringHex: string;
    radius: number;
    localPos: [number, number, number];
    ringTilt: [number, number, number];
    moons: MoonSpec[];
  }

  // Helper to build evenly spaced lunar orbits (splits large groups cleanly into inner + outer moons)
  const buildSkillMoons = (
    groupId: string,
    groupTitle: string,
    skills: string[],
    primaryHex: string,
    secondaryHex: string
  ): MoonSpec[] => {
    const split = skills.length > 8;
    const innerCount = split ? Math.ceil(skills.length * 0.45) : skills.length;

    return skills.map((skill, idx) => {
      const isOuter = split && idx >= innerCount;
      const ringIdx = isOuter ? idx - innerCount : idx;
      const ringTotal = isOuter ? skills.length - innerCount : innerCount;
      const orbitRadius = isOuter ? 3.55 : split ? 2.45 : 2.95;
      const angle = (ringIdx / ringTotal) * Math.PI * 2 + (isOuter ? 0.35 : 0);

      return {
        id: `skill-moon:${groupId}:${idx}`,
        label: shortenSkillLabel(skill),
        fullTitle: skill,
        subtitle: `${groupTitle} · Skill Moon`,
        orbitRadius,
        orbitTiltX: isOuter ? -0.34 : 0.24,
        orbitTiltZ: isOuter ? 0.18 : -0.16,
        angle,
        speed: (isOuter ? -0.22 : 0.32) + (idx % 3) * 0.015,
        moonScale: isOuter ? 0.27 : 0.31,
        colorHex: idx % 2 === 0 ? primaryHex : secondaryHex,
      };
    });
  };

  // Academic & Language moons for Planet 4
  const academicMoons: MoonSpec[] = [
    ...EDUCATION.map((edu, idx): MoonSpec => ({
      id: `skill-moon:education:${idx}`,
      label: idx === 0 ? 'IUST · B.Sc. EE' : 'Sampad · 19.68',
      fullTitle: `${edu.institution} — ${edu.degree}`,
      subtitle: edu.timeline,
      orbitRadius: 2.35,
      orbitTiltX: 0.42,
      orbitTiltZ: -0.28,
      angle: idx * Math.PI + 0.4,
      speed: 0.34,
      moonScale: 0.36,
      colorHex: '#f59e0b',
    })),
    ...LANGUAGES.map((lang, idx): MoonSpec => ({
      id: `skill-moon:language:${idx}`,
      label: `${lang.name}`,
      fullTitle: `${lang.name} (${lang.proficiency})`,
      subtitle: `Language Proficiency · ${lang.level}/5`,
      orbitRadius: 3.45,
      orbitTiltX: -0.22,
      orbitTiltZ: 0.14,
      angle: (idx / LANGUAGES.length) * Math.PI * 2,
      speed: -0.24,
      moonScale: 0.22 + lang.level * 0.028,
      colorHex: idx < 2 ? '#22d3ee' : '#a78bfa',
    })),
  ];

  const sg0 = SKILL_GROUPS[0];
  const sg1 = SKILL_GROUPS[1];
  const sg2 = SKILL_GROUPS[2];

  const planetSpecs: PlanetSpec[] = [
    {
      id: `skill:${sg0.id}`,
      title: sg0.title,
      shortBanner: 'EMBEDDED & AUTO',
      subtitle: `${sg0.skills.length} Skills · ${sg0.subtitle}`,
      theme: 'embedded',
      accentHex: '#22d3ee',
      ringHex: '#38bdf8',
      radius: 1.55,
      localPos: [-7.2, 2.0, 2.0],
      ringTilt: [1.18, 0.2, -0.18],
      moons: buildSkillMoons(sg0.id, sg0.title, sg0.skills, '#22d3ee', '#38bdf8'),
    },
    {
      id: `skill:${sg1.id}`,
      title: sg1.title,
      shortBanner: 'HARDWARE & PCB',
      subtitle: `${sg1.skills.length} Skills · ${sg1.subtitle}`,
      theme: 'pcb',
      accentHex: '#10b981',
      ringHex: '#f59e0b',
      radius: 1.48,
      localPos: [7.2, 1.8, 2.2],
      ringTilt: [1.24, -0.22, 0.22],
      moons: buildSkillMoons(sg1.id, sg1.title, sg1.skills, '#10b981', '#f59e0b'),
    },
    {
      id: `skill:${sg2.id}`,
      title: sg2.title,
      shortBanner: 'SOFTWARE & AI',
      subtitle: `${sg2.skills.length} Skills · ${sg2.subtitle}`,
      theme: 'software',
      accentHex: '#f59e0b',
      ringHex: '#22d3ee',
      radius: 1.38,
      localPos: [0.0, -4.1, 4.2],
      ringTilt: [1.12, 0.14, 0.24],
      moons: buildSkillMoons(sg2.id, sg2.title, sg2.skills, '#f59e0b', '#22d3ee'),
    },
    {
      id: 'education-languages',
      title: 'Education & Languages',
      shortBanner: 'EDUCATION & LANG',
      subtitle: `${EDUCATION[0].institution} · ${LANGUAGES.length} Languages`,
      theme: 'academic',
      accentHex: '#a78bfa',
      ringHex: '#f59e0b',
      radius: 1.34,
      localPos: [0.0, 4.6, -3.6],
      ringTilt: [1.3, -0.16, -0.2],
      moons: academicMoons,
    },
  ];

  // Luminous constellation filaments gently linking the 4 skill planets together
  const linkMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.16,
  });
  disposables.push(linkMat);
  const linkPairs: Array<[number, number]> = [
    [0, 1],
    [0, 2],
    [1, 2],
    [0, 3],
    [1, 3],
  ];
  for (const [a, b] of linkPairs) {
    const pa = new THREE.Vector3(...planetSpecs[a].localPos);
    const pb = new THREE.Vector3(...planetSpecs[b].localPos);
    const mid = pa.clone().lerp(pb, 0.5);
    mid.y += 0.45;
    const curve = new THREE.CatmullRomCurve3([pa, mid, pb]);
    const tubeGeo = new THREE.TubeGeometry(curve, 20, 0.028, 6, false);
    group.add(new THREE.Mesh(tubeGeo, linkMat));
    disposables.push(tubeGeo);
  }

  // Shared lunar sphere geometry (reused across all moons for fast rendering)
  const sharedMoonGeo = new THREE.SphereGeometry(1, 16, 12);
  const sharedHitGeo = new THREE.SphereGeometry(1, 12, 8);
  const sharedHitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  disposables.push(sharedMoonGeo, sharedHitGeo, sharedHitMat);

  planetSpecs.forEach((spec, pIdx) => {
    const root = new THREE.Group();
    root.position.set(spec.localPos[0], spec.localPos[1], spec.localPos[2]);
    group.add(root);

    // 1. Main Textured 3D Planet Sphere
    const planetTex = createPlanetTexture(engine.renderer, spec.theme);
    const planetGeo = new THREE.SphereGeometry(spec.radius, 32, 24);
    const planetMat = new THREE.MeshStandardMaterial({
      map: planetTex,
      emissiveMap: planetTex,
      emissive: new THREE.Color(spec.accentHex),
      emissiveIntensity: 0.32,
      roughness: 0.42,
      metalness: 0.32,
    });
    const planetMesh = new THREE.Mesh(planetGeo, planetMat);
    root.add(planetMesh);
    disposables.push(planetTex, planetGeo, planetMat);

    // Crisp rim halo shell around planet surface
    const rimGeo = new THREE.TorusGeometry(spec.radius * 1.12, 0.022, 8, 48);
    const rimMat = new THREE.MeshBasicMaterial({
      color: spec.accentHex,
      transparent: true,
      opacity: 0.48,
    });
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.rotation.x = Math.PI / 2;
    root.add(rimMesh);
    disposables.push(rimGeo, rimMat);

    // 2. Saturn-style Planar Telemetry Ring
    const ringGeo = new THREE.RingGeometry(spec.radius * 1.28, spec.radius * 1.56, 56);
    const ringMat = new THREE.MeshBasicMaterial({
      color: spec.ringHex,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.set(spec.ringTilt[0], spec.ringTilt[1], spec.ringTilt[2]);
    root.add(ringMesh);
    disposables.push(ringGeo, ringMat);

    // 3. Floating Planet Domain Banner above the Planet
    const titleBadge = createLabelSprite(
      engine.renderer,
      spec.shortBanner,
      spec.accentHex,
      'planet'
    );
    titleBadge.sprite.position.set(0, spec.radius + 1.05, 0);
    root.add(titleBadge.sprite);
    disposables.push(...titleBadge.disposables);

    // Invisible click target on planet core
    const planetHit = new THREE.Mesh(sharedHitGeo, sharedHitMat);
    planetHit.scale.setScalar(spec.radius * 1.22);
    root.add(planetHit);

    // 4. Draw clean orbital track rings for each unique lunar radius on this planet
    const uniqueOrbits = new Map<string, { r: number; tx: number; tz: number }>();
    for (const m of spec.moons) {
      const key = `${m.orbitRadius.toFixed(2)}_${m.orbitTiltX.toFixed(2)}`;
      if (!uniqueOrbits.has(key)) {
        uniqueOrbits.set(key, { r: m.orbitRadius, tx: m.orbitTiltX, tz: m.orbitTiltZ });
      }
    }
    uniqueOrbits.forEach((orb) => {
      const trackGeo = new THREE.TorusGeometry(orb.r, 0.015, 8, 64);
      const trackMat = new THREE.MeshBasicMaterial({
        color: spec.accentHex,
        transparent: true,
        opacity: 0.25,
      });
      const track = new THREE.Mesh(trackGeo, trackMat);
      track.rotation.set(Math.PI / 2 + orb.tx, 0, orb.tz);
      root.add(track);
      disposables.push(trackGeo, trackMat);
    });

    // 5. Build Every Individual Orbiting Skill / Academic / Language Moon
    const moonHandles: OrbitingMoonHandle[] = [];
    const moonMatCache = new Map<string, THREE.MeshStandardMaterial>();

    spec.moons.forEach((m) => {
      let mMat = moonMatCache.get(m.colorHex);
      if (!mMat) {
        const col = new THREE.Color(m.colorHex);
        mMat = new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.72,
          roughness: 0.28,
          metalness: 0.65,
        });
        moonMatCache.set(m.colorHex, mMat);
        disposables.push(mMat);
      }

      // Tilted orbital plane container for this moon
      const orbitPlane = new THREE.Group();
      orbitPlane.rotation.set(m.orbitTiltX, 0, m.orbitTiltZ);
      root.add(orbitPlane);

      const orbitPivot = new THREE.Group();
      orbitPivot.position.set(
        Math.cos(m.angle) * m.orbitRadius,
        0,
        Math.sin(m.angle) * m.orbitRadius
      );
      orbitPlane.add(orbitPivot);

      const moonMesh = new THREE.Mesh(sharedMoonGeo, mMat);
      moonMesh.scale.setScalar(m.moonScale);
      orbitPivot.add(moonMesh);

      // Tiny orbital mini-ring around prominent moons
      if (m.moonScale >= 0.3) {
        const miniRingGeo = new THREE.TorusGeometry(m.moonScale * 1.48, 0.012, 6, 20);
        const miniRingMat = new THREE.MeshBasicMaterial({
          color: m.colorHex,
          transparent: true,
          opacity: 0.48,
        });
        const miniRing = new THREE.Mesh(miniRingGeo, miniRingMat);
        miniRing.rotation.x = Math.PI * 0.42;
        orbitPivot.add(miniRing);
        disposables.push(miniRingGeo, miniRingMat);
      }

      // Crisp floating skill name label right above the moon
      const moonBadge = createLabelSprite(engine.renderer, m.label, m.colorHex, 'moon');
      moonBadge.sprite.position.set(0, m.moonScale + 0.36, 0);
      orbitPivot.add(moonBadge.sprite);
      disposables.push(...moonBadge.disposables);

      // Click proxy on the moon for easy selection
      const moonHit = new THREE.Mesh(sharedHitGeo, sharedHitMat);
      moonHit.scale.setScalar(Math.max(0.55, m.moonScale * 1.9));
      orbitPivot.add(moonHit);

      const mHandle: OrbitingMoonHandle = {
        orbitPivot,
        moonMesh,
        speed: m.speed,
        baseAngle: m.angle,
        radius: m.orbitRadius,
        hoverTarget: 0,
        hoverValue: 0,
      };
      moonHandles.push(mHandle);

      // Register each individual moon as a clickable interactive artifact!
      unregisterFns.push(
        engine.registerInteractive(
          orbitPivot,
          {
            id: m.id,
            kind: 'skill',
            sector: 3,
            label: m.fullTitle,
            subtitle: m.subtitle,
            worldPosition: localToSectorWorld(wp.anchorPos, wp.facingYaw, spec.localPos),
            inspectOffset: rotateOffsetY([0, 1.6, 9.6], wp.facingYaw),
          },
          {
            onHover: (hovered) => {
              mHandle.hoverTarget = hovered ? 1 : 0;
            },
          }
        )
      );
    });

    const planetSpinSpeeds = [0.48, 0.21, -0.35, 0.16] as const;
    const pHandle: SkillPlanetHandle = {
      root,
      planetMesh,
      ringMesh,
      baseY: spec.localPos[1],
      phase: pIdx * 1.45,
      spinSpeed: planetSpinSpeeds[pIdx] ?? 0.24 + pIdx * 0.07,
      hoverTarget: 0,
      hoverValue: 0,
      moons: moonHandles,
    };
    planets.push(pHandle);

    // Register the main Planet as a clickable interactive target
    unregisterFns.push(
      engine.registerInteractive(
        planetHit,
        {
          id: spec.id,
          kind: 'skill',
          sector: 3,
          label: spec.title,
          subtitle: spec.subtitle,
          worldPosition: localToSectorWorld(wp.anchorPos, wp.facingYaw, spec.localPos),
          inspectOffset: rotateOffsetY([0, 1.8, 10.6], wp.facingYaw),
        },
        {
          onHover: (hovered) => {
            pHandle.hoverTarget = hovered ? 1 : 0;
          },
        }
      )
    );
  });

  const planetBobRates = [0.94, 0.61, 0.78, 0.49] as const;
  const planetRingRates = [0.26, -0.18, 0.31, -0.12] as const;

  return {
    id: 3,
    group,
    update: (dt, elapsed, _warp, orbitTime = elapsed) => {
      syncSectorGroupOrbit(3, orbitTime, group);
      for (let i = 0; i < planets.length; i++) {
        const p = planets[i];
        p.hoverValue = THREE.MathUtils.damp(p.hoverValue, p.hoverTarget, 7, dt);
        p.root.position.y =
          p.baseY + Math.sin(elapsed * (planetBobRates[i] ?? 0.72) + p.phase) * 0.24;
        p.planetMesh.rotation.y = elapsed * p.spinSpeed;
        p.ringMesh.rotation.z = elapsed * (planetRingRates[i] ?? 0.14);

        const planetScale = 1 + p.hoverValue * 0.09;
        p.planetMesh.scale.setScalar(planetScale);

        // Orbit each individual skill moon around its parent planet at its own distinct speed!
        for (let j = 0; j < p.moons.length; j++) {
          const m = p.moons[j];
          m.hoverValue = THREE.MathUtils.damp(m.hoverValue, m.hoverTarget, 8, dt);
          const theta = m.baseAngle + elapsed * m.speed;
          m.orbitPivot.position.set(
            Math.cos(theta) * m.radius,
            0,
            Math.sin(theta) * m.radius
          );
          m.moonMesh.rotation.y = elapsed * (0.62 + (j % 4) * 0.28);
          m.orbitPivot.scale.setScalar(1 + m.hoverValue * 0.32);
        }
      }
    },
    dispose: () => {
      unregisterFns.forEach((fn) => fn());
      disposables.forEach((d) => d.dispose());
    },
  };
}
