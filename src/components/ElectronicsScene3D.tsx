import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';
import { acquireWebGL2Context } from '../utils/webglSupport';
import {
  createCapacitorModel,
  createInductorModel,
  createLedModel,
  createMicrocontrollerModel,
  createMosfetModel,
  createPcbBoardModel,
  createResistorModel,
  type ProceduralAssetBundle,
} from '../three/electronicComponents';

interface ElectronicsScene3DProps {
  theme: 'dark' | 'light';
  enabled: boolean;
}

interface FloatingActor {
  group: THREE.Group;
  baseX: number;
  baseY: number;
  baseZ: number;
  scrollParallaxY: number;
  scrollDriftX: number;
  rotSpeedX: number;
  rotSpeedY: number;
  rotSpeedZ: number;
  scrollSpin: number;
  bobAmp: number;
  bobFreq: number;
  phase: number;
  baseRot: THREE.Euler;
}

function detectSoftwareWebGL(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const ElectronicsScene3D: React.FC<ElectronicsScene3DProps> = ({
  theme,
  enabled,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const themeRef = useRef<'dark' | 'light'>(theme);
  const enabledRef = useRef<boolean>(enabled);
  const [webglFailed, setWebglFailed] = useState(false);

  themeRef.current = theme;
  enabledRef.current = enabled;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const acquired = acquireWebGL2Context({
      alpha: true,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: false,
    });
    if (!acquired) {
      setWebglFailed(true);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: acquired.canvas,
        context: acquired.context,
        antialias: !acquired.isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
        failIfMajorPerformanceCaveat: false,
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const isSoftwareGl = acquired.isSoftwareGl || detectSoftwareWebGL(renderer);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.appendChild(renderer.domElement);

    // Scene + Fog
    const scene = new THREE.Scene();
    const darkFogColor = new THREE.Color(0x0a0e17);
    const lightFogColor = new THREE.Color(0xf8fafc);
    const fog = new THREE.FogExp2(
      themeRef.current === 'dark' ? darkFogColor.getHex() : lightFogColor.getHex(),
      0.022
    );
    scene.fog = fog;

    // Camera
    const camera = new THREE.PerspectiveCamera(
      46,
      window.innerWidth / window.innerHeight,
      0.1,
      120
    );
    camera.position.set(0, 0, 14.5);

    // Collect all disposables for clean unmount
    const disposables: Array<{ dispose: () => void }> = [];

    // Defer studio environment map generation until after Frame 1 paints
    let envInitTimer: number | null = window.setTimeout(() => {
      envInitTimer = null;
      if (disposed) return;
      try {
        const pmremGenerator = new THREE.PMREMGenerator(renderer);
        const roomEnv = new RoomEnvironment();
        const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
        roomEnv.dispose();
        pmremGenerator.dispose();
        scene.environment = envTarget.texture;
        disposables.push(envTarget);
      } catch {
        // Keep 3-point studio lighting active
      }
    }, 60);

    // Balanced 3-Point Warm/Cool Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xa5f3fc, 0x0f172a, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.2);
    keyLight.position.set(8, 12, 10);
    scene.add(keyLight);

    const rimCyanLight = new THREE.DirectionalLight(0x00e5ff, 1.5);
    rimCyanLight.position.set(-10, -4, 6);
    scene.add(rimCyanLight);

    const fillEmeraldLight = new THREE.DirectionalLight(0x10b981, 0.95);
    fillEmeraldLight.position.set(10, -14, 4);
    scene.add(fillEmeraldLight);

    // Disposables array declared above so deferred IBL can register cleanly

    // ------------------------------------------------------------------------
    // 3D Vertical PCB Trace Corridor (Glides downward as you scroll)
    // ------------------------------------------------------------------------
    const corridorGroup = new THREE.Group();
    scene.add(corridorGroup);

    const traceMatCyan = new THREE.MeshStandardMaterial({
      color: 0x00e5ff,
      emissive: 0x00e5ff,
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.7,
      transparent: true,
      opacity: 0.34,
    });
    const traceMatEmerald = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.4,
      roughness: 0.3,
      metalness: 0.7,
      transparent: true,
      opacity: 0.3,
    });
    disposables.push(traceMatCyan, traceMatEmerald);

    const traceSpecs = [
      {
        pts: [
          new THREE.Vector3(-9.2, 10, -5),
          new THREE.Vector3(-9.2, 2, -5),
          new THREE.Vector3(-7.6, 0, -5),
          new THREE.Vector3(-7.6, -12, -5),
          new THREE.Vector3(-9.4, -14, -5),
          new THREE.Vector3(-9.4, -30, -5),
          new THREE.Vector3(-7.8, -33, -5),
          new THREE.Vector3(-7.8, -48, -5),
        ],
        mat: traceMatCyan,
      },
      {
        pts: [
          new THREE.Vector3(9.4, 10, -5.5),
          new THREE.Vector3(9.4, -3, -5.5),
          new THREE.Vector3(7.9, -5.2, -5.5),
          new THREE.Vector3(7.9, -18, -5.5),
          new THREE.Vector3(9.6, -20.5, -5.5),
          new THREE.Vector3(9.6, -35, -5.5),
          new THREE.Vector3(8.1, -38, -5.5),
          new THREE.Vector3(8.1, -48, -5.5),
        ],
        mat: traceMatEmerald,
      },
      {
        pts: [
          new THREE.Vector3(-10.5, 8, -8),
          new THREE.Vector3(-10.5, -9, -8),
          new THREE.Vector3(-8.8, -11, -8),
          new THREE.Vector3(-8.8, -28, -8),
          new THREE.Vector3(-10.6, -31, -8),
          new THREE.Vector3(-10.6, -48, -8),
        ],
        mat: traceMatEmerald,
      },
      {
        pts: [
          new THREE.Vector3(10.8, 8, -8),
          new THREE.Vector3(10.8, -11, -8),
          new THREE.Vector3(8.9, -14, -8),
          new THREE.Vector3(8.9, -32, -8),
          new THREE.Vector3(10.7, -35, -8),
          new THREE.Vector3(10.7, -48, -8),
        ],
        mat: traceMatCyan,
      },
    ];

    traceSpecs.forEach((spec) => {
      const curve = new THREE.CatmullRomCurve3(spec.pts, false, 'catmullrom', 0.08);
      const tubeGeo = new THREE.TubeGeometry(curve, 110, 0.042, 6, false);
      corridorGroup.add(new THREE.Mesh(tubeGeo, spec.mat));
      disposables.push(tubeGeo);
    });

    // Instanced 3D Gold PCB Solder Vias + Signal Pulse Nodes along the scroll corridor
    const viaCount = 72;
    const viaGeo = new THREE.TorusGeometry(0.14, 0.045, 8, 16);
    const viaMat = new THREE.MeshStandardMaterial({
      color: 0xe6b84c,
      roughness: 0.25,
      metalness: 0.94,
    });
    const viaInst = new THREE.InstancedMesh(viaGeo, viaMat, viaCount);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < viaCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (6.8 + ((i * 1.37) % 4.6));
      const y = 8 - i * 0.78;
      const z = -3.8 - ((i * 2.13) % 6.2);
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, side * 0.28, 0);
      const scale = 0.75 + ((i * 0.19) % 0.65);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      viaInst.setMatrixAt(i, dummy.matrix);
    }
    viaInst.instanceMatrix.needsUpdate = true;
    viaInst.computeBoundingSphere();
    corridorGroup.add(viaInst);
    disposables.push(viaGeo, viaMat);

    // Traveling CAN data packets (glowing spheres gliding down traces)
    const packetCount = 24;
    const packetGeo = new THREE.SphereGeometry(0.085, 10, 10);
    const packetMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
    const packetInst = new THREE.InstancedMesh(packetGeo, packetMat, packetCount);
    packetInst.frustumCulled = false;
    corridorGroup.add(packetInst);
    disposables.push(packetGeo, packetMat);

    // ------------------------------------------------------------------------
    // Hero Electronic Components Fleet (Arranged along scroll corridor flanks)
    // ------------------------------------------------------------------------
    const actors: FloatingActor[] = [];

    const registerActor = (
      bundle: ProceduralAssetBundle,
      config: Omit<FloatingActor, 'group' | 'baseRot'> & {
        scale: number;
        rot: [number, number, number];
      }
    ) => {
      disposables.push(...bundle.disposables);
      bundle.group.scale.setScalar(config.scale);
      bundle.group.position.set(config.baseX, config.baseY, config.baseZ);
      const baseRot = new THREE.Euler(config.rot[0], config.rot[1], config.rot[2]);
      bundle.group.rotation.copy(baseRot);
      scene.add(bundle.group);
      actors.push({
        group: bundle.group,
        baseX: config.baseX,
        baseY: config.baseY,
        baseZ: config.baseZ,
        scrollParallaxY: config.scrollParallaxY,
        scrollDriftX: config.scrollDriftX,
        rotSpeedX: config.rotSpeedX,
        rotSpeedY: config.rotSpeedY,
        rotSpeedZ: config.rotSpeedZ,
        scrollSpin: config.scrollSpin,
        bobAmp: config.bobAmp,
        bobFreq: config.bobFreq,
        phase: config.phase,
        baseRot,
      });
    };

    // 1. Hero Left — STM32 LQFP-64 MCU (accompanies user down top half of page!)
    registerActor(createMicrocontrollerModel(renderer), {
      baseX: -6.9,
      baseY: 2.3,
      baseZ: 0.4,
      scale: 1.18,
      rot: [0.68, 0.35, -0.22],
      scrollParallaxY: -18.5,
      scrollDriftX: 1.25,
      rotSpeedX: 0.16,
      rotSpeedY: 0.34,
      rotSpeedZ: 0.08,
      scrollSpin: 3.4,
      bobAmp: 0.32,
      bobFreq: 0.9,
      phase: 0.2,
    });

    // 2. Hero Right / Projects — MiniCCS USB-to-CAN 2-Layer PCB Assembly
    registerActor(createPcbBoardModel(renderer), {
      baseX: 7.3,
      baseY: -3.2,
      baseZ: 0.6,
      scale: 1.15,
      rot: [0.55, -0.58, 0.18],
      scrollParallaxY: -16.0,
      scrollDriftX: -1.15,
      rotSpeedX: 0.12,
      rotSpeedY: -0.28,
      rotSpeedZ: 0.06,
      scrollSpin: -3.2,
      bobAmp: 0.28,
      bobFreq: 0.85,
      phase: 1.4,
    });

    // 3. Mid-Left — Toroidal Copper Power Inductor
    registerActor(createInductorModel(), {
      baseX: -7.6,
      baseY: -9.6,
      baseZ: -0.5,
      scale: 1.22,
      rot: [0.32, 0.45, 0.15],
      scrollParallaxY: -14.5,
      scrollDriftX: 1.1,
      rotSpeedX: 0.22,
      rotSpeedY: 0.32,
      rotSpeedZ: -0.1,
      scrollSpin: 4.1,
      bobAmp: 0.34,
      bobFreq: 1.05,
      phase: 2.1,
    });

    // 4. Mid-Right — Electrolytic Capacitor (470uF 35V)
    registerActor(createCapacitorModel(renderer), {
      baseX: 7.4,
      baseY: -14.8,
      baseZ: 0.1,
      scale: 1.15,
      rot: [0.24, -0.4, -0.35],
      scrollParallaxY: -13.5,
      scrollDriftX: -1.1,
      rotSpeedX: 0.14,
      rotSpeedY: 0.42,
      rotSpeedZ: 0.09,
      scrollSpin: 3.8,
      bobAmp: 0.3,
      bobFreq: 0.95,
      phase: 3.1,
    });

    // 5. Lower-Left — Axial 1kΩ Carbon-Film Resistor
    registerActor(createResistorModel(), {
      baseX: -7.2,
      baseY: -20.5,
      baseZ: 0.5,
      scale: 1.12,
      rot: [0.42, 0.3, 0.52],
      scrollParallaxY: -12.8,
      scrollDriftX: 0.95,
      rotSpeedX: 0.28,
      rotSpeedY: 0.22,
      rotSpeedZ: 0.14,
      scrollSpin: -4.4,
      bobAmp: 0.26,
      bobFreq: 1.15,
      phase: 4.0,
    });

    // 6. Lower-Right — TO-220 Power MOSFET (IRF540N)
    registerActor(createMosfetModel(renderer), {
      baseX: 7.5,
      baseY: -26.2,
      baseZ: -0.2,
      scale: 1.24,
      rot: [0.28, -0.52, 0.12],
      scrollParallaxY: -12.0,
      scrollDriftX: -0.95,
      rotSpeedX: 0.15,
      rotSpeedY: -0.36,
      rotSpeedZ: 0.08,
      scrollSpin: 3.6,
      bobAmp: 0.28,
      bobFreq: 0.88,
      phase: 5.2,
    });

    // 7. Upper-Right Accent — Cyan LED Diode
    registerActor(createLedModel(0x00e5ff, isSoftwareGl), {
      baseX: 7.9,
      baseY: 3.4,
      baseZ: -1.4,
      scale: 0.95,
      rot: [0.22, -0.3, -0.42],
      scrollParallaxY: -21.0,
      scrollDriftX: -0.85,
      rotSpeedX: 0.24,
      rotSpeedY: 0.45,
      rotSpeedZ: 0.12,
      scrollSpin: 4.8,
      bobAmp: 0.35,
      bobFreq: 1.25,
      phase: 0.7,
    });

    // 8. Bottom-Left Accent — Emerald LED Diode
    registerActor(createLedModel(0x10b981, isSoftwareGl), {
      baseX: -7.1,
      baseY: -31.8,
      baseZ: -0.6,
      scale: 1.05,
      rot: [0.35, 0.4, 0.38],
      scrollParallaxY: -11.5,
      scrollDriftX: 0.9,
      rotSpeedX: -0.2,
      rotSpeedY: 0.4,
      rotSpeedZ: 0.15,
      scrollSpin: -4.2,
      bobAmp: 0.3,
      bobFreq: 1.1,
      phase: 2.7,
    });

    // 9. Secondary Depth STM32 Chip near bottom CTA
    registerActor(createMicrocontrollerModel(renderer), {
      baseX: 6.9,
      baseY: -36.8,
      baseZ: -1.1,
      scale: 1.05,
      rot: [0.62, -0.45, 0.25],
      scrollParallaxY: -10.0,
      scrollDriftX: -0.8,
      rotSpeedX: -0.14,
      rotSpeedY: 0.3,
      rotSpeedZ: 0.08,
      scrollSpin: 3.5,
      bobAmp: 0.26,
      bobFreq: 0.92,
      phase: 4.5,
    });

    // Shaders compile lazily on first draw so mount stays non-blocking

    // ------------------------------------------------------------------------
    // Scroll, Pointer & Resize Listeners (Zero GC inside render loop)
    // ------------------------------------------------------------------------
    let targetScroll = 0;
    let smoothScroll = 0;
    let pointerX = 0;
    let pointerY = 0;
    let smoothPointerX = 0;
    let smoothPointerY = 0;
    let viewportScaleX = 1;

    const updateScrollTarget = () => {
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      targetScroll = THREE.MathUtils.clamp(window.scrollY / maxScroll, 0, 1);
    };

    const updateViewportSizing = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      // Tuck flanking components slightly inward/outward cleanly by aspect ratio
      viewportScaleX = THREE.MathUtils.clamp((w / h) / 1.55, 0.52, 1.18);
    };

    const handlePointerMove = (e: PointerEvent) => {
      pointerX = (e.clientX / window.innerWidth) * 2 - 1;
      pointerY = (e.clientY / window.innerHeight) * 2 - 1;
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };

    updateScrollTarget();
    updateViewportSizing();

    window.addEventListener('scroll', updateScrollTarget, { passive: true });
    window.addEventListener('resize', updateViewportSizing);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    // ------------------------------------------------------------------------
    // Render Loop with Software-WebGL `afterDraw` Pacing
    // ------------------------------------------------------------------------
    const startTimeMs = performance.now();
    let lastFrameMs = startTimeMs;
    const packetDummy = new THREE.Object3D();
    let frameId = 0;
    let disposed = false;
    let pageHidden =
      typeof document !== 'undefined' && document.visibilityState === 'hidden';

    const cancelScheduled = () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed || pageHidden) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed || pageHidden) return;

      const nowMs = performance.now();
      const delta = Math.min((nowMs - lastFrameMs) / 1000, 0.05);
      const elapsed = (nowMs - startTimeMs) / 1000;
      lastFrameMs = nowMs;

      // Adapt lighting/fog & trace colors/intensity smoothly to Dark/Light theme and live SiteSettings
      const isDark = themeRef.current === 'dark';
      const liveSettings = useSiteSettingsStore.getState().settings;
      const accentHex = liveSettings.accentColor || '#00E5FF';
      const pcbIntensity = liveSettings.pcbBackgroundIntensity;
      const starOpacity = liveSettings.starfieldOpacity;
      const speedMul = liveSettings.autoOrbitSpeed;

      rimCyanLight.color.set(accentHex);
      traceMatCyan.color.set(accentHex);
      traceMatCyan.emissive.set(accentHex);
      packetMat.color.set(accentHex);

      fog.color.lerp(isDark ? darkFogColor : lightFogColor, 0.12);
      hemiLight.intensity = THREE.MathUtils.damp(
        hemiLight.intensity,
        (isDark ? 0.9 : 1.35) * Math.max(0.5, pcbIntensity),
        6,
        delta
      );
      traceMatCyan.opacity = (isDark ? 0.34 : 0.22) * pcbIntensity;
      traceMatEmerald.opacity = (isDark ? 0.3 : 0.2) * pcbIntensity;
      viaMat.opacity = Math.min(1, starOpacity);
      viaMat.transparent = starOpacity < 0.99;

      if (enabledRef.current) {
        // Exponentially damped scroll & pointer interpolation
        const dampSpeed = prefersReducedMotion ? 18 : 6.5;
        smoothScroll = THREE.MathUtils.damp(smoothScroll, targetScroll, dampSpeed, delta);
        smoothPointerX = THREE.MathUtils.damp(smoothPointerX, pointerX, 4.5, delta);
        smoothPointerY = THREE.MathUtils.damp(smoothPointerY, pointerY, 4.5, delta);

        // Camera smoothly descends down the 3D circuit corridor as user scrolls
        const camY = -smoothScroll * 46;
        camera.position.x = smoothPointerX * 0.85;
        camera.position.y = camY - smoothPointerY * 0.55;
        camera.position.z = 14.5 - Math.sin(smoothScroll * Math.PI) * 1.1;
        camera.lookAt(smoothPointerX * 0.22, camY - 0.6, -2.5);

        // Animate each 3D electronic component traveling downward with scroll + gentle orbit
        const motionMul = prefersReducedMotion ? 0 : speedMul;
        const actorScaleMul = starOpacity <= 0.15 ? 0.65 : 1;
        for (let i = 0; i < actors.length; i++) {
          const actor = actors[i];
          actor.group.visible = starOpacity > 0.05;
          const bob = Math.sin(elapsed * actor.bobFreq + actor.phase) * actor.bobAmp * motionMul;

          // Scroll-driven downward travel (differential parallax makes parts glide past smoothly)
          actor.group.position.x =
            (actor.baseX + Math.sin(smoothScroll * Math.PI * 2 + actor.phase) * actor.scrollDriftX) *
            viewportScaleX *
            actorScaleMul;
          actor.group.position.y =
            actor.baseY + smoothScroll * actor.scrollParallaxY + bob;
          actor.group.position.z =
            actor.baseZ + Math.cos(smoothScroll * Math.PI * 2 + actor.phase) * 0.7;

          actor.group.rotation.x =
            actor.baseRot.x +
            elapsed * actor.rotSpeedX * motionMul +
            smoothScroll * actor.scrollSpin * 0.45;
          actor.group.rotation.y =
            actor.baseRot.y +
            elapsed * actor.rotSpeedY * motionMul +
            smoothScroll * actor.scrollSpin;
          actor.group.rotation.z =
            actor.baseRot.z +
            elapsed * actor.rotSpeedZ * motionMul +
            smoothPointerX * 0.14;
        }

        // Animate traveling CAN signal data pulses gliding down the vertical PCB rails
        for (let i = 0; i < packetCount; i++) {
          const lane = i % 4;
          const side = lane % 2 === 0 ? -1 : 1;
          const baseX = (lane < 2 ? 8.5 : 9.8) * side * viewportScaleX;
          const baseZ = lane < 2 ? -5.2 : -8.0;
          const cycle = ((elapsed * 0.18 + i / packetCount + smoothScroll * 0.55) % 1);
          const yPos = 10 - cycle * 58;
          packetDummy.position.set(baseX, yPos, baseZ);
          packetDummy.scale.setScalar(0.85 + Math.sin(elapsed * 4 + i) * 0.25);
          packetDummy.updateMatrix();
          packetInst.setMatrixAt(i, packetDummy.matrix);
        }
        packetInst.instanceMatrix.needsUpdate = true;

        renderer.render(scene, camera);
      } else {
        renderer.clear();
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    const handleVisibilityChange = () => {
      pageHidden = document.visibilityState === 'hidden';
      if (pageHidden) {
        cancelScheduled();
      } else if (!disposed) {
        lastFrameMs = performance.now();
        tick();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    if (!pageHidden) {
      tick();
    }

    return () => {
      disposed = true;
      if (envInitTimer !== null) {
        window.clearTimeout(envInitTimer);
        envInitTimer = null;
      }
      cancelScheduled();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('scroll', updateScrollTarget);
      window.removeEventListener('resize', updateViewportSizing);
      window.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);

      disposables.forEach((d) => {
        try {
          d.dispose();
        } catch {
          // Ignore double-dispose
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglFailed) {
    return null;
  }

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 transition-opacity duration-300 ${
        enabled ? 'opacity-35 dark:opacity-45' : 'opacity-0'
      }`}
    />
  );
};
