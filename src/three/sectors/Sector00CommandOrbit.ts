import * as THREE from 'three';
import { PROFILE } from '../../data/portfolio';
import { useSiteSettingsStore } from '../../store/useSiteSettingsStore';
import { useSpaceStore } from '../../store/useSpaceStore';
import {
  attachOrbitalTelemetryRig,
  createMicrocontrollerModel,
} from '../electronicComponents';
import { createMiniCcsAssembly } from '../miniccs/MiniCcsAssembly';
import { INTERACTIVE_LAYER } from '../engine/InteractionRaycaster';
import { isSectorEnabled } from '../engine/engineBridge';
import {
  AI_ORBIT_CONFIG,
  BLOG_ORBIT_CONFIG,
  SECTOR_WAYPOINTS,
  STORE_ORBIT_CONFIG,
  SYSTEM_ORBIT_RINGS,
  getAiOrbitAngle,
  getBlogOrbitAngle,
  getSectorWaypoint,
  getSectorWaypointAtTime,
  getStoreOrbitAngle,
} from '../engine/flightPath';
import type { CosmicSectorModule, SpaceEngine } from '../engine/SpaceEngine';
import { createAiStationModel } from '../aiStationModel';
import { createBlogStationModel } from '../blogStationModel';
import { createStoreStationModel } from '../storeStationModel';

function createIdentityNameplateTexture(
  renderer: THREE.WebGLRenderer,
  nameText: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = 'rgba(5, 11, 24, 0.88)';
    ctx.fillRect(14, 14, 484, 100);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, 484, 100);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px "Sora", "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText((nameText || PROFILE.name).toUpperCase(), 256, 62, 456);

    ctx.fillStyle = accentHex;
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillText('EMBEDDED · AUTOMOTIVE · PCB CORE', 256, 94);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  tex.needsUpdate = true;
  return tex;
}

/**
 * SECTOR 00 — PARSA VAKILI CENTRAL IDENTITY CORE (0, 0, 0)
 * The heart of the entire 3D orbital portfolio:
 * - Double-sided glowing 3D holographic portrait medallion displaying Parsa's real photo
 *   inside a brushed-titanium & gold-pin STM32-inspired circular bezel
 * - Floating nameplate & orbiting STM32 + MiniCCS hardware micro-satellites
 * - System-wide concentric orbital track (R = 32) and 5 glowing radial conduits
 *   linking every orbiting portfolio sector (Experience, Projects, Skills, Credentials, Contact)
 *   directly back to the Central Core!
 */
export function createSector00CommandOrbit(engine: SpaceEngine): CosmicSectorModule {
  const wp = getSectorWaypoint(0);
  const group = new THREE.Group();
  group.position.set(wp.anchorPos[0], wp.anchorPos[1], wp.anchorPos[2]);

  const disposables: Array<{ dispose: () => void }> = [];
  const unregisterFns: Array<() => void> = [];

  // =========================================================================
  // 1. PARSA VAKILI CENTRAL PORTRAIT CORE AT (0, 0, 0)
  // =========================================================================
  const corePivot = new THREE.Group();
  group.add(corePivot);

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.28,
    metalness: 0.9,
  });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.5,
  });
  const goldPinMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.45,
    roughness: 0.2,
    metalness: 0.95,
  });
  const emeraldMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 1.35,
    roughness: 0.25,
  });
  disposables.push(titaniumMat, cyanGlowMat, goldPinMat, emeraldMat);

  // Machined circular titanium medallion housing
  const discBodyGeo = new THREE.CylinderGeometry(2.72, 2.72, 0.34, 48);
  discBodyGeo.rotateX(Math.PI / 2);
  const discBody = new THREE.Mesh(discBodyGeo, titaniumMat);
  corePivot.add(discBody);

  // Outer glowing cyan bezel rings (front & back)
  const bezelGeo = new THREE.TorusGeometry(2.74, 0.085, 14, 64);
  const bezelFront = new THREE.Mesh(bezelGeo, cyanGlowMat);
  bezelFront.position.z = 0.16;
  const bezelBack = new THREE.Mesh(bezelGeo, cyanGlowMat);
  bezelBack.position.z = -0.16;
  corePivot.add(bezelFront, bezelBack);

  // 24 radial gold hardware connector pins around the medallion perimeter (STM32 heritage)
  const pinGeo = new THREE.BoxGeometry(0.11, 0.34, 0.14);
  for (let i = 0; i < 24; i++) {
    const theta = (i / 24) * Math.PI * 2;
    const pin = new THREE.Mesh(pinGeo, goldPinMat);
    pin.position.set(Math.cos(theta) * 2.94, Math.sin(theta) * 2.94, 0);
    pin.rotation.z = theta - Math.PI / 2;
    corePivot.add(pin);
  }
  disposables.push(discBodyGeo, bezelGeo, pinGeo);

  // Real Portrait Photo Texture on BOTH front and back faces of the Central Core!
  const portraitGeo = new THREE.CircleGeometry(2.54, 48);
  const portraitMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
  });
  const loader = new THREE.TextureLoader();
  let disposed = false;
  const initialSettings = useSiteSettingsStore.getState().settings;
  let currentPortraitUrl =
    initialSettings.profileImageUrl.trim() || PROFILE.profileImage.src;
  let activePortraitTex: THREE.Texture | null = null;

  const loadPortraitUrl = (url: string) => {
    const tex = loader.load(url, (loaded) => {
      if (disposed) {
        loaded.dispose();
        return;
      }
      loaded.colorSpace = THREE.SRGBColorSpace;
      loaded.anisotropy = Math.min(engine.renderer.capabilities.getMaxAnisotropy(), 4);
      loaded.needsUpdate = true;
      if (activePortraitTex && activePortraitTex !== loaded) {
        activePortraitTex.dispose();
      }
      activePortraitTex = loaded;
      portraitMat.map = loaded;
      portraitMat.needsUpdate = true;
    });
    if (!activePortraitTex) {
      activePortraitTex = tex;
    }
  };
  loadPortraitUrl(currentPortraitUrl);
  disposables.push(portraitGeo, portraitMat, {
    dispose: () => activePortraitTex?.dispose(),
  });

  const frontPortrait = new THREE.Mesh(portraitGeo, portraitMat);
  frontPortrait.position.z = 0.185;
  const backPortrait = new THREE.Mesh(portraitGeo, portraitMat);
  backPortrait.position.z = -0.185;
  backPortrait.rotation.y = Math.PI;
  corePivot.add(frontPortrait, backPortrait);

  // Floating Nameplate Banner directly beneath the Portrait Core
  let currentNameEn = initialSettings.nameEn || PROFILE.name;
  let currentAccentHex = initialSettings.accentColor || '#00E5FF';
  let plateTex = createIdentityNameplateTexture(
    engine.renderer,
    currentNameEn,
    currentAccentHex
  );
  const plateGeo = new THREE.PlaneGeometry(4.4, 1.1);
  const plateMat = new THREE.MeshBasicMaterial({
    map: plateTex,
    transparent: true,
    side: THREE.DoubleSide,
  });
  const plateMesh = new THREE.Mesh(plateGeo, plateMat);
  plateMesh.position.set(0, -3.72, 0.1);
  corePivot.add(plateMesh);
  disposables.push(
    { dispose: () => plateTex.dispose() },
    plateGeo,
    plateMat
  );

  // Dual Gyroscopic Telemetry Rings cradling the Core
  const rig = attachOrbitalTelemetryRig(corePivot, 4.15, 0x22d3ee, 0xf59e0b);
  disposables.push(...rig.disposables);

  // Invisible click hit-sphere for easy core selection
  const hitGeo = new THREE.SphereGeometry(3.8, 14, 10);
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  corePivot.add(new THREE.Mesh(hitGeo, hitMat));
  disposables.push(hitGeo, hitMat);

  // =========================================================================
  // 2. CLOSE-ORBIT PERSONAL HARDWARE SATELLITES (STM32 Chip + MiniCCS PCB)
  // =========================================================================
  const satOrbitGroup = new THREE.Group();
  group.add(satOrbitGroup);

  const mcuSat = createMicrocontrollerModel(engine.renderer);
  mcuSat.group.scale.setScalar(0.95);
  mcuSat.group.position.set(-6.2, 1.6, 1.4);
  satOrbitGroup.add(mcuSat.group);
  disposables.push(...mcuSat.disposables);

  const miniCcsAniso = Math.min(
    engine.renderer.capabilities.getMaxAnisotropy() || 4,
    engine.isMobile ? 2 : 4
  );
  const pcbSatAssembly = createMiniCcsAssembly(miniCcsAniso, {
    includeShadowPlane: false,
  });
  const pcbSatGroup = new THREE.Group();
  pcbSatGroup.scale.setScalar(0.42);
  pcbSatGroup.position.set(6.2, -1.2, -1.2);
  pcbSatGroup.rotation.set(0.36, 0, -0.18);
  pcbSatGroup.add(pcbSatAssembly.root);
  satOrbitGroup.add(pcbSatGroup);
  disposables.push({ dispose: () => pcbSatAssembly.dispose() });

  // =========================================================================
  // 3. DEDICATED CONCENTRIC ORBITAL RINGS & REVOLVING RADIAL CONDUITS
  // =========================================================================
  const orbitRingHandles: Array<{
    id: string;
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    usesAccent: boolean;
  }> = [];

  for (let i = 0; i < SYSTEM_ORBIT_RINGS.length; i++) {
    const ringSpec = SYSTEM_ORBIT_RINGS[i];
    const trackGeo = new THREE.TorusGeometry(ringSpec.radius, ringSpec.tubeRadius, 10, 144);
    const trackMat = new THREE.MeshBasicMaterial({
      color: ringSpec.colorHex,
      transparent: true,
      opacity: ringSpec.opacity,
    });
    const track = new THREE.Mesh(trackGeo, trackMat);
    track.rotation.x = Math.PI / 2;
    track.position.y = ringSpec.elevationY * 0.25;
    group.add(track);
    disposables.push(trackGeo, trackMat);

    orbitRingHandles.push({
      id: ringSpec.id,
      mesh: track,
      mat: trackMat,
      usesAccent: ringSpec.id === 'sector:1' || ringSpec.id === 'sector:2',
    });
  }

  // Inner reference compass ring (R = 13.5)
  const innerTrackGeo = new THREE.TorusGeometry(13.5, 0.045, 8, 96);
  const innerTrackMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.22,
  });
  const innerTrack = new THREE.Mesh(innerTrackGeo, innerTrackMat);
  innerTrack.rotation.x = Math.PI / 2;
  group.add(innerTrack);
  disposables.push(innerTrackGeo, innerTrackMat);

  // 5 Revolving Luminous Radial Conduits & Anchor Pads locked to Sectors 01–05
  const conduitMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.22,
  });
  const nodePadGeo = new THREE.RingGeometry(4.6, 4.95, 36);
  const nodePadMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.2,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  disposables.push(conduitMat, nodePadGeo, nodePadMat);

  const sectorConduits: Array<{
    sectorId: 1 | 2 | 3 | 4 | 5;
    pivot: THREE.Group;
  }> = [];

  for (let i = 1; i < SECTOR_WAYPOINTS.length; i++) {
    const targetWp = SECTOR_WAYPOINTS[i];
    const r = targetWp.orbitRadius;
    const ey = targetWp.elevationY;
    const pivot = new THREE.Group();
    pivot.rotation.y = targetWp.facingYaw;
    group.add(pivot);

    // Local +Z axis aligns radially outward when rotated by facingYaw
    const startPt = new THREE.Vector3(0, 0, 5.2);
    const endPt = new THREE.Vector3(0, ey, Math.max(8, r - 6.0));
    const midPt = startPt.clone().lerp(endPt, 0.5);
    midPt.y -= 1.2;

    const curve = new THREE.CatmullRomCurve3([startPt, midPt, endPt]);
    const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.04, 6, false);
    const tube = new THREE.Mesh(tubeGeo, conduitMat);
    pivot.add(tube);
    disposables.push(tubeGeo);

    const pad = new THREE.Mesh(nodePadGeo, nodePadMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(0, ey - 4.4, r);
    pivot.add(pad);

    sectorConduits.push({
      sectorId: targetWp.id as 1 | 2 | 3 | 4 | 5,
      pivot,
    });
  }

  // Ambient Orbital Dust Halo around the Central Core
  const dustCount = 110;
  const dustGeo = new THREE.OctahedronGeometry(0.06, 0);
  const dustMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const dustInst = new THREE.InstancedMesh(dustGeo, dustMat, dustCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < dustCount; i++) {
    const theta = (i / dustCount) * Math.PI * 2;
    const r = 6.4 + ((i * 2.17) % 8.5);
    const y = Math.sin(i * 2.13) * 1.6;
    dummy.position.set(Math.cos(theta) * r, y, Math.sin(theta) * r);
    dummy.scale.setScalar(0.5 + ((i * 0.37) % 1.0));
    dummy.updateMatrix();
    dustInst.setMatrixAt(i, dummy.matrix);
  }
  dustInst.instanceMatrix.needsUpdate = true;
  dustInst.computeBoundingSphere();
  group.add(dustInst);
  disposables.push(dustGeo, dustMat);

  // =========================================================================
  // 4. CLICKABLE ORBITAL HARDWARE & PROJECTS STORE PAVILION (Dedicated Inner Orbit)
  // =========================================================================
  const initialStoreAngle = getStoreOrbitAngle(0);
  const storeLocalPos: [number, number, number] = [
    0,
    STORE_ORBIT_CONFIG.elevationY,
    STORE_ORBIT_CONFIG.radius,
  ];
  const initialStoreWorldPos: [number, number, number] = [
    Number((Math.sin(initialStoreAngle) * STORE_ORBIT_CONFIG.radius).toFixed(2)),
    STORE_ORBIT_CONFIG.elevationY,
    Number((Math.cos(initialStoreAngle) * STORE_ORBIT_CONFIG.radius).toFixed(2)),
  ];

  const storeDockGroup = new THREE.Group();
  storeDockGroup.rotation.y = initialStoreAngle;
  group.add(storeDockGroup);

  const storeStart = new THREE.Vector3(0, 0, 5.2);
  const storeEnd = new THREE.Vector3(
    0,
    STORE_ORBIT_CONFIG.elevationY,
    STORE_ORBIT_CONFIG.radius - 4.6
  );
  const storeMid = storeStart.clone().lerp(storeEnd, 0.5);
  storeMid.y -= 1.0;

  const storeConduitCurve = new THREE.CatmullRomCurve3([storeStart, storeMid, storeEnd]);
  const storeConduitGeo = new THREE.TubeGeometry(storeConduitCurve, 24, 0.048, 6, false);
  const storeConduitMesh = new THREE.Mesh(storeConduitGeo, emeraldMat);
  storeDockGroup.add(storeConduitMesh);

  const storePadMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const storePad = new THREE.Mesh(nodePadGeo, storePadMat);
  storePad.rotation.x = -Math.PI / 2;
  storePad.position.set(0, storeLocalPos[1] - 4.1, storeLocalPos[2]);
  storeDockGroup.add(storePad);

  const storeStation = createStoreStationModel(engine.renderer);
  storeStation.group.position.set(...storeLocalPos);
  storeStation.group.scale.setScalar(1.56);
  // Orient storefront marquee cleanly toward outward orbital horizon
  storeStation.group.rotation.y = 0.28;
  storeDockGroup.add(storeStation.group);

  disposables.push(storeConduitGeo, storePadMat, ...storeStation.disposables);

  // =========================================================================
  // 5. CLICKABLE ORBITAL BLOG, CLOUD MEDIA & DISCUSSION OBSERVATORY
  // =========================================================================
  const initialBlogAngle = getBlogOrbitAngle(0);
  const blogLocalPos: [number, number, number] = [
    0,
    BLOG_ORBIT_CONFIG.elevationY,
    BLOG_ORBIT_CONFIG.radius,
  ];
  const initialBlogWorldPos: [number, number, number] = [
    Number((Math.sin(initialBlogAngle) * BLOG_ORBIT_CONFIG.radius).toFixed(2)),
    BLOG_ORBIT_CONFIG.elevationY,
    Number((Math.cos(initialBlogAngle) * BLOG_ORBIT_CONFIG.radius).toFixed(2)),
  ];

  const blogDockGroup = new THREE.Group();
  blogDockGroup.rotation.y = initialBlogAngle;
  group.add(blogDockGroup);

  const blogStart = new THREE.Vector3(0, 0, 5.2);
  const blogEnd = new THREE.Vector3(
    0,
    BLOG_ORBIT_CONFIG.elevationY,
    BLOG_ORBIT_CONFIG.radius - 4.8
  );
  const blogMid = blogStart.clone().lerp(blogEnd, 0.5);
  blogMid.y -= 1.05;

  const blogConduitCurve = new THREE.CatmullRomCurve3([blogStart, blogMid, blogEnd]);
  const blogConduitGeo = new THREE.TubeGeometry(blogConduitCurve, 24, 0.046, 6, false);
  const blogConduitMat = new THREE.MeshStandardMaterial({
    color: 0xa855f7,
    emissive: 0x9333ea,
    emissiveIntensity: 1.2,
    roughness: 0.25,
  });
  const blogConduitMesh = new THREE.Mesh(blogConduitGeo, blogConduitMat);
  blogDockGroup.add(blogConduitMesh);

  const blogPadMat = new THREE.MeshBasicMaterial({
    color: 0xa855f7,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const blogPad = new THREE.Mesh(nodePadGeo, blogPadMat);
  blogPad.rotation.x = -Math.PI / 2;
  blogPad.position.set(0, blogLocalPos[1] - 4.2, blogLocalPos[2]);
  blogDockGroup.add(blogPad);

  const blogStation = createBlogStationModel(engine.renderer);
  blogStation.group.position.set(...blogLocalPos);
  blogStation.group.scale.setScalar(1.48);
  blogStation.group.rotation.y = -0.26;
  blogDockGroup.add(blogStation.group);

  disposables.push(
    blogConduitGeo,
    blogConduitMat,
    blogPadMat,
    ...blogStation.disposables
  );

  // =========================================================================
  // 5b. CLICKABLE ORBITAL GEMINI AI NEURAL OBSERVATORY
  // =========================================================================
  const initialAiAngle = getAiOrbitAngle(0);
  const aiLocalPos: [number, number, number] = [
    0,
    AI_ORBIT_CONFIG.elevationY,
    AI_ORBIT_CONFIG.radius,
  ];
  const initialAiWorldPos: [number, number, number] = [
    Number((Math.sin(initialAiAngle) * AI_ORBIT_CONFIG.radius).toFixed(2)),
    AI_ORBIT_CONFIG.elevationY,
    Number((Math.cos(initialAiAngle) * AI_ORBIT_CONFIG.radius).toFixed(2)),
  ];

  const aiDockGroup = new THREE.Group();
  aiDockGroup.rotation.y = initialAiAngle;
  group.add(aiDockGroup);

  const aiStart = new THREE.Vector3(0, 0, 5.2);
  const aiEnd = new THREE.Vector3(
    0,
    AI_ORBIT_CONFIG.elevationY,
    AI_ORBIT_CONFIG.radius - 4.6
  );
  const aiMid = aiStart.clone().lerp(aiEnd, 0.5);
  aiMid.y -= 1.0;

  const aiConduitCurve = new THREE.CatmullRomCurve3([aiStart, aiMid, aiEnd]);
  const aiConduitGeo = new THREE.TubeGeometry(aiConduitCurve, 24, 0.046, 6, false);
  const aiConduitMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x0891b2,
    emissiveIntensity: 1.2,
    roughness: 0.25,
  });
  const aiConduitMesh = new THREE.Mesh(aiConduitGeo, aiConduitMat);
  aiDockGroup.add(aiConduitMesh);

  const aiPadMat = new THREE.MeshBasicMaterial({
    color: 0x06b6d4,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const aiPad = new THREE.Mesh(nodePadGeo, aiPadMat);
  aiPad.rotation.x = -Math.PI / 2;
  aiPad.position.set(0, aiLocalPos[1] - 4.15, aiLocalPos[2]);
  aiDockGroup.add(aiPad);

  const aiStation = createAiStationModel(engine.renderer);
  aiStation.group.position.set(...aiLocalPos);
  aiStation.group.scale.setScalar(1.46);
  aiStation.group.rotation.y = 0.06;
  aiDockGroup.add(aiStation.group);

  disposables.push(aiConduitGeo, aiConduitMat, aiPadMat, ...aiStation.disposables);

  // Register interactive Central Core target
  let currentAiAccentHex = '#06B6D4';
  let lastSeenAiOrbitTime: number | null = null;
  let aiAccumulatedOrbitTime = 0;
  let hoverTarget = 0;
  let hoverValue = 0;
  let storeHoverTarget = 0;
  let storeHoverValue = 0;
  let aiHoverTarget = 0;
  let aiHoverValue = 0;
  let blogHoverTarget = 0;
  let blogHoverValue = 0;

  unregisterFns.push(
    engine.registerInteractive(
      corePivot,
      {
        id: 'command-core',
        kind: 'core',
        sector: 0,
        label: PROFILE.name,
        subtitle: 'CENTRAL CORE · EMBEDDED & AUTOMOTIVE ENGINEER',
        worldPosition: [0, 0, 0],
        inspectOffset: [0, 1.4, 11.2],
      },
      {
        onHover: (hovered) => {
          hoverTarget = hovered ? 1 : 0;
        },
      }
    )
  );

  unregisterFns.push(
    engine.registerInteractive(
      storeStation.group,
      {
        id: 'store:hub',
        kind: 'store',
        sector: 0,
        label: 'Hardware & Projects Store',
        subtitle: 'Click to Enter Standalone Storefront',
        worldPosition: initialStoreWorldPos,
      },
      {
        onHover: (hovered) => {
          storeHoverTarget = hovered ? 1 : 0;
        },
        onClick: () => {
          if (useSiteSettingsStore.getState().settings.showShop) {
            useSpaceStore.getState().openStoreView();
          }
        },
      }
    )
  );

  unregisterFns.push(
    engine.registerInteractive(
      blogStation.group,
      {
        id: 'blog:hub',
        kind: 'blog',
        sector: 0,
        label: 'Blog & Stories',
        subtitle: 'Click to Read Notes, Music & Chat',
        worldPosition: initialBlogWorldPos,
      },
      {
        onHover: (hovered) => {
          blogHoverTarget = hovered ? 1 : 0;
        },
        onClick: () => {
          useSpaceStore.getState().openBlogView();
        },
      }
    )
  );

  unregisterFns.push(
    engine.registerInteractive(
      aiStation.group,
      {
        id: 'ai:hub',
        kind: 'ai',
        sector: 0,
        label: 'Gemini AI Observatory',
        subtitle: 'Click to Ask About Science, Blog or Portfolio',
        worldPosition: initialAiWorldPos,
      },
      {
        onHover: (hovered) => {
          aiHoverTarget = hovered ? 1 : 0;
        },
        onClick: () => {
          const s = useSiteSettingsStore.getState().settings;
          if (s.aiEnabled) {
            useSpaceStore.getState().setAiChatOpen(true);
          }
        },
      }
    )
  );

  return {
    id: 0,
    group,
    update: (dt, elapsed, _warp, orbitTime = elapsed) => {
      hoverValue = THREE.MathUtils.damp(hoverValue, hoverTarget, 7, dt);
      storeHoverValue = THREE.MathUtils.damp(storeHoverValue, storeHoverTarget, 7, dt);
      aiHoverValue = THREE.MathUtils.damp(aiHoverValue, aiHoverTarget, 7, dt);
      blogHoverValue = THREE.MathUtils.damp(blogHoverValue, blogHoverTarget, 7, dt);

      corePivot.position.y = Math.sin(elapsed * 0.85) * 0.28;
      // Gentle slow breathing sway so Parsa's portrait stays clearly legible from front & orbits smoothly
      corePivot.rotation.y = Math.sin(elapsed * 0.38) * 0.28;
      rig.outerRing.rotation.z = elapsed * 0.34;
      rig.innerRing.rotation.z = -elapsed * 0.46;

      corePivot.scale.setScalar(1 + hoverValue * 0.08);

      const liveSettings = useSiteSettingsStore.getState().settings;
      const nextPortraitUrl =
        liveSettings.profileImageUrl.trim() || PROFILE.profileImage.src;
      if (nextPortraitUrl !== currentPortraitUrl) {
        currentPortraitUrl = nextPortraitUrl;
        loadPortraitUrl(currentPortraitUrl);
      }

      const nextNameEn = liveSettings.nameEn || PROFILE.name;
      const nextAccentHex = liveSettings.accentColor || '#00E5FF';
      if (nextNameEn !== currentNameEn || nextAccentHex !== currentAccentHex) {
        currentNameEn = nextNameEn;
        currentAccentHex = nextAccentHex;
        const oldPlate = plateTex;
        plateTex = createIdentityNameplateTexture(
          engine.renderer,
          currentNameEn,
          currentAccentHex
        );
        plateMat.map = plateTex;
        plateMat.needsUpdate = true;
        oldPlate.dispose();
        cyanGlowMat.color.set(currentAccentHex);
        cyanGlowMat.emissive.set(currentAccentHex);
        for (let r = 0; r < orbitRingHandles.length; r++) {
          if (orbitRingHandles[r].usesAccent) {
            orbitRingHandles[r].mat.color.set(currentAccentHex);
          }
        }
        conduitMat.color.set(currentAccentHex);
        nodePadMat.color.set(currentAccentHex);
        dustMat.color.set(currentAccentHex);
      }

      for (let i = 0; i < sectorConduits.length; i++) {
        const sc = sectorConduits[i];
        const enabled = isSectorEnabled(sc.sectorId, liveSettings);
        sc.pivot.visible = enabled;
        if (enabled) {
          sc.pivot.rotation.y = getSectorWaypointAtTime(sc.sectorId, orbitTime).facingYaw;
        }
      }

      const shopVisible = liveSettings.showShop;
      const aiVisible = liveSettings.aiEnabled && liveSettings.aiShowInSolarSystem;
      for (let r = 0; r < orbitRingHandles.length; r++) {
        const rh = orbitRingHandles[r];
        if (rh.id === 'store:hub') {
          rh.mesh.visible = shopVisible;
        } else if (rh.id === 'ai:hub') {
          rh.mesh.visible = aiVisible;
        } else if (rh.id.startsWith('sector:')) {
          const sid = Number(rh.id.split(':')[1]) as 1 | 2 | 3 | 4 | 5;
          rh.mesh.visible = isSectorEnabled(sid, liveSettings);
        }
      }

      if (storeDockGroup.visible !== shopVisible) {
        storeDockGroup.visible = shopVisible;
        storeStation.group.traverse((child) => {
          if (shopVisible) {
            child.layers.enable(INTERACTIVE_LAYER);
          } else {
            child.layers.disable(INTERACTIVE_LAYER);
          }
        });
      }

      if (shopVisible) {
        storeDockGroup.rotation.y = getStoreOrbitAngle(orbitTime);
        storeStation.group.position.y =
          storeLocalPos[1] + Math.sin(elapsed * 1.15 + 0.8) * 0.26 + storeHoverValue * 0.35;
        storeStation.group.scale.setScalar(1.56 + storeHoverValue * 0.18);
        storeStation.emblemGroup.position.y = 3.15 + Math.sin(elapsed * 2.1) * 0.18;
        storeStation.emblemGroup.rotation.y = elapsed * 0.85;
        storeStation.outerRing.rotation.z = -elapsed * 0.42;
        storeStation.innerRing.rotation.z = elapsed * 0.54;
      }

      const nextAiAccentHex = liveSettings.aiAccentColor || '#06B6D4';
      if (nextAiAccentHex !== currentAiAccentHex) {
        currentAiAccentHex = nextAiAccentHex;
        aiConduitMat.color.set(currentAiAccentHex);
        aiConduitMat.emissive.set(currentAiAccentHex);
        aiPadMat.color.set(currentAiAccentHex);
        for (let r = 0; r < orbitRingHandles.length; r++) {
          if (orbitRingHandles[r].id === 'ai:hub') {
            orbitRingHandles[r].mat.color.set(currentAiAccentHex);
          }
        }
      }

      if (aiDockGroup.visible !== aiVisible) {
        aiDockGroup.visible = aiVisible;
        aiStation.group.traverse((child) => {
          if (aiVisible) {
            child.layers.enable(INTERACTIVE_LAYER);
          } else {
            child.layers.disable(INTERACTIVE_LAYER);
          }
        });
      }

      if (aiVisible) {
        aiStation.setStationAppearance(
          liveSettings.aiSolarStationTitleFa || 'AI · هوش مصنوعی',
          currentAiAccentHex
        );
        const aiSpeedMult = Math.min(
          2.5,
          Math.max(0, liveSettings.aiOrbitSpeedMultiplier ?? 1)
        );
        if (lastSeenAiOrbitTime === null) {
          lastSeenAiOrbitTime = orbitTime;
          aiAccumulatedOrbitTime = orbitTime * aiSpeedMult;
        } else {
          const deltaOrbit = orbitTime - lastSeenAiOrbitTime;
          lastSeenAiOrbitTime = orbitTime;
          aiAccumulatedOrbitTime += deltaOrbit * aiSpeedMult;
        }
        aiDockGroup.rotation.y = getAiOrbitAngle(aiAccumulatedOrbitTime);
        aiStation.group.position.y =
          aiLocalPos[1] + Math.sin(elapsed * 1.25 + 1.4) * 0.28 + aiHoverValue * 0.38;
        aiStation.group.scale.setScalar(1.46 + aiHoverValue * 0.18);
        aiStation.neuralCoreGroup.position.y = 1.72 + Math.sin(elapsed * 1.9) * 0.14;
        aiStation.neuralCoreGroup.rotation.y = elapsed * 0.48;
        aiStation.coreCrystal.rotation.y = -elapsed * 0.9;
        aiStation.coreCrystal.rotation.x = elapsed * 0.42;
        aiStation.haloRing.rotation.z = -elapsed * 0.55;
        aiStation.synapseOrbitGroup.rotation.y = -elapsed * 0.85;
        aiStation.outerRing.rotation.z = elapsed * 0.44;
        aiStation.innerRing.rotation.z = -elapsed * 0.56;
        aiStation.update(elapsed);
      }

      // Animate Blog, Cloud Media & Discussion Observatory on its dedicated orbit
      blogDockGroup.rotation.y = getBlogOrbitAngle(orbitTime);
      blogStation.group.position.y =
        blogLocalPos[1] + Math.sin(elapsed * 1.05 + 2.1) * 0.28 + blogHoverValue * 0.38;
      blogStation.group.scale.setScalar(1.48 + blogHoverValue * 0.18);
      blogStation.codexGroup.position.y = 1.38 + Math.sin(elapsed * 1.9) * 0.14;
      blogStation.codexGroup.rotation.y = Math.sin(elapsed * 0.65) * 0.22;
      blogStation.dishGroup.rotation.y = elapsed * 0.55;
      blogStation.signalRingInner.scale.setScalar(0.92 + Math.sin(elapsed * 3.1) * 0.14);
      blogStation.signalRingOuter.scale.setScalar(0.9 + Math.sin(elapsed * 3.1 - 1.1) * 0.16);
      for (let i = 0; i < blogStation.eqBars.length; i++) {
        const wave = 0.5 + 0.5 * Math.sin(elapsed * 3.6 + i * 1.15);
        blogStation.eqBars[i].scale.y = 0.28 + wave * 0.92;
      }
      blogStation.outerRing.rotation.z = elapsed * 0.38;
      blogStation.innerRing.rotation.z = -elapsed * 0.52;

      satOrbitGroup.rotation.y = elapsed * 0.22;
      mcuSat.group.rotation.y = elapsed * 0.65;
      pcbSatGroup.rotation.y = -elapsed * 0.55;
      pcbSatAssembly.update(Math.min(dt, 0.05), elapsed, 0, null);
      dustInst.rotation.y = -elapsed * 0.06;
    },
    dispose: () => {
      disposed = true;
      unregisterFns.forEach((fn) => fn());
      disposables.forEach((d) => d.dispose());
    },
  };
}
