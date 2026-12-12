import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  ChevronDown,
  ChevronUp,
  Cpu,
  Eye,
  Hand,
  Layers,
  Lock,
  RotateCcw,
  Unlock,
} from 'lucide-react';
import { createMiniCcsAssembly, type MiniCcsAssemblyHandle } from '../three/miniccs/MiniCcsAssembly';
import type { MiniCcsComponentSpec } from '../three/miniccs/miniccsSpec';

interface MiniCcs3DViewerProps {
  language: 'en' | 'fa';
}

type CameraPresetKey = 'iso' | 'top' | 'bottom';

const CAMERA_PRESETS: Record<
  CameraPresetKey,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  iso: { pos: [3.2, 3.35, 5.25], target: [0.25, 0.1, 0] },
  top: { pos: [0.25, 6.9, 0.45], target: [0.25, 0.0, 0] },
  bottom: { pos: [0.25, -6.9, -0.45], target: [0.25, 0.0, 0] },
};

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const MiniCcs3DViewer: React.FC<MiniCcs3DViewerProps> = ({ language }) => {
  const isFa = language === 'fa';
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [isHolding, setIsHolding] = useState(false);
  const [lockedExplode, setLockedExplode] = useState(false);
  const [activePreset, setActivePreset] = useState<CameraPresetKey>('iso');
  const [dockExpanded, setDockExpanded] = useState(true);
  const [inspectedPart, setInspectedPart] = useState<MiniCcsComponentSpec | null>(null);

  // Refs shared with the imperative Three.js animation loop (never remounts canvas)
  const pointerHoldRef = useRef(false);
  const lockedExplodeRef = useRef(false);
  const highlightedIdRef = useRef<string | null>(null);
  const cameraGoalRef = useRef<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
  } | null>(null);

  useEffect(() => {
    lockedExplodeRef.current = lockedExplode;
  }, [lockedExplode]);

  const applyCameraPreset = useCallback((preset: CameraPresetKey) => {
    setActivePreset(preset);
    const cfg = CAMERA_PRESETS[preset];
    cameraGoalRef.current = {
      pos: new THREE.Vector3(cfg.pos[0], cfg.pos[1], cfg.pos[2]),
      target: new THREE.Vector3(cfg.target[0], cfg.target[1], cfg.target[2]),
    };
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();

    // ── Renderer & Studio Color Pipeline ────────────────────────────────────
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initW = Math.max(container.clientWidth, 320);
    const initH = Math.max(container.clientHeight, 260);
    renderer.setSize(initW, initH);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    // ── Scene, Background, Fog & Mandatory Studio RoomEnvironment ───────────
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1322);
    scene.fog = new THREE.FogExp2(0x0b1322, 0.022);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // ── Camera & OrbitControls (Full 360° Top + Bottom Inspection) ──────────
    const camera = new THREE.PerspectiveCamera(36, initW / initH, 0.1, 80);
    camera.position.set(...CAMERA_PRESETS.iso.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.iso.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 3.2;
    controls.maxDistance = 12.5;
    controls.minPolarAngle = 0.08;
    controls.maxPolarAngle = Math.PI - 0.08;
    controls.rotateSpeed = 0.85;
    controls.zoomSpeed = 0.9;
    controls.update();

    const cancelCameraGoal = () => {
      cameraGoalRef.current = null;
    };
    controls.addEventListener('start', cancelCameraGoal);

    // ── Industrial Studio 3-Point Lighting + Balanced Softbox ───────────────
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e8, 1.55);
    keyLight.position.set(5.5, 9.0, 5.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1.0;
      keyLight.shadow.camera.far = 24;
      keyLight.shadow.camera.left = -5.5;
      keyLight.shadow.camera.right = 5.5;
      keyLight.shadow.camera.top = 4.5;
      keyLight.shadow.camera.bottom = -4.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xb8e6ff, 0.95);
    rimLight.position.set(-6.5, 4.2, -5.5);
    scene.add(rimLight);

    const underFillLight = new THREE.DirectionalLight(0xe2f3ff, 1.05);
    underFillLight.position.set(1.5, -7.5, -2.5);
    scene.add(underFillLight);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const overheadSoftbox = new THREE.RectAreaLight(0xffffff, 1.1, 8.5, 3.6);
      overheadSoftbox.position.set(0.5, 5.8, 1.2);
      overheadSoftbox.lookAt(0.25, 0, 0);
      scene.add(overheadSoftbox);
    }

    // ── Build Photorealistic MINICCS V.1 Hardware Assembly ──────────────────
    const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy() || 4, 8);
    const assembly: MiniCcsAssemblyHandle = createMiniCcsAssembly(maxAnisotropy);
    scene.add(assembly.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // ── Touch / Pointer Hold-to-Explode + Component Raycast Inspection ──────
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let activePointers = 0;
    let lastRaycastMs = 0;

    const pickComponentAt = (clientX: number, clientY: number): MiniCcsComponentSpec | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(assembly.inspectableObjects, true);
      for (const hit of hits) {
        const compId = hit.object.userData.componentId as string | undefined;
        if (compId) {
          return assembly.getComponentSpec(compId) ?? null;
        }
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      activePointers += 1;
      pointerHoldRef.current = true;
      setIsHolding(true);

      const picked = pickComponentAt(e.clientX, e.clientY);
      if (picked) {
        highlightedIdRef.current = picked.id;
        setInspectedPart(picked);
      }
    };

    const releasePointer = () => {
      activePointers = Math.max(0, activePointers - 1);
      if (activePointers === 0 && pointerHoldRef.current) {
        pointerHoldRef.current = false;
        setIsHolding(false);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const now = performance.now();
      if (now - lastRaycastMs < 55) return;
      lastRaycastMs = now;

      const picked = pickComponentAt(e.clientX, e.clientY);
      const nextId = picked?.id ?? null;
      if (nextId !== highlightedIdRef.current) {
        highlightedIdRef.current = nextId;
        setInspectedPart(picked);
        renderer.domElement.style.cursor = picked ? 'pointer' : 'grab';
      }
    };

    const onPointerLeave = () => {
      if (highlightedIdRef.current !== null) {
        highlightedIdRef.current = null;
        setInspectedPart(null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);
    window.addEventListener('blur', releasePointer);

    // ── Responsive Resize Observer ──────────────────────────────────────────
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(Math.floor(entry.contentRect.width), 1);
      const h = Math.max(Math.floor(entry.contentRect.height), 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // ── Continuous Physics + Studio Loop (Software-WebGL Safe Pacing) ───────
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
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
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      // Smooth damped camera preset transitions
      const goal = cameraGoalRef.current;
      if (goal) {
        const lambda = 7.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, goal.pos.x, lambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, goal.pos.y, lambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, goal.pos.z, lambda, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, goal.target.x, lambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, goal.target.y, lambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, goal.target.z, lambda, dt);
        if (
          camera.position.distanceToSquared(goal.pos) < 0.0008 &&
          controls.target.distanceToSquared(goal.target) < 0.0008
        ) {
          camera.position.copy(goal.pos);
          controls.target.copy(goal.target);
          cameraGoalRef.current = null;
        }
      }

      // Gentle idle hover breathing when assembled & untouched
      const explodeTarget = pointerHoldRef.current || lockedExplodeRef.current ? 1 : 0;
      assembly.root.position.y = Math.sin(elapsed * 1.45) * 0.035 * (1 - explodeTarget * 0.6);

      assembly.update(dt, elapsed, explodeTarget, highlightedIdRef.current);
      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', cancelCameraGoal);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('pointerup', releasePointer);
      window.removeEventListener('pointercancel', releasePointer);
      window.removeEventListener('blur', releasePointer);
      assembly.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const explodedActive = isHolding || lockedExplode;

  return (
    <div
      className="relative w-full overflow-hidden rounded-2xl border border-slate-700/70 bg-[#0b1322] shadow-2xl select-none"
      style={{ height: 'clamp(330px, 50dvh, 490px)' }}
    >
      {/* Dedicated Isolated WebGL Canvas Mount */}
      <div
        ref={mountRef}
        className="h-full w-full touch-none cursor-grab active:cursor-grabbing"
        aria-label={
          isFa
            ? 'مدل سه‌بعدی تعاملی برد MINICCS V.1 — لمس و نگه دارید تا قطعات بیرون بپرند'
            : 'Interactive 3D MINICCS V.1 PCB model — touch and hold to explode components'
        }
      />

      {/* Compact Top Hardware Spec / Inspected Part Readout */}
      <div
        dir={isFa ? 'rtl' : 'ltr'}
        className="pointer-events-none absolute top-2 left-2 right-2 z-10 flex items-start justify-between gap-2 sm:top-3 sm:left-3 sm:right-3"
      >
        <div className="min-w-0 max-w-[70%] rounded-xl border border-white/14 bg-[#091120]/84 px-2.5 py-1.5 text-white shadow-lg sm:max-w-[72%] sm:px-3 sm:py-2">
          {inspectedPart ? (
            <div className="space-y-0.5">
              <div className="typo-hud flex items-center gap-1.5 text-[11px] font-semibold text-cyan-300 sm:text-xs">
                <Cpu className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
                <span className="truncate">{isFa ? inspectedPart.titleFa : inspectedPart.titleEn}</span>
              </div>
              <p className="line-clamp-2 text-[10px] leading-snug text-slate-200 sm:text-xs">
                {isFa ? inspectedPart.roleFa : inspectedPart.roleEn}
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Layers className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <div className="min-w-0">
                <p className="typo-telemetry truncate text-[11px] font-semibold text-white sm:text-xs">
                  {isFa ? 'MINICCS V.1 · رابط CAN' : 'MINICCS V.1 · CAN Interface'}
                </p>
                <p className="hidden text-[11px] text-slate-300 sm:block">
                  {explodedActive
                    ? isFa
                      ? 'رها کنید تا قطعات سر جایشان برگردند'
                      : 'Release to snap components back'
                    : isFa
                      ? 'نگه دارید تا قطعات بیرون بپرند · بکشید برای چرخش'
                      : 'Hold to explode parts · Drag to orbit 360°'}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Static State Indicator Badge (No pulsing dot) */}
        <div className="typo-hud inline-flex shrink-0 items-center gap-1 rounded-full border border-white/14 bg-[#091120]/84 px-2 py-1 text-[10px] font-medium text-slate-200 shadow-lg sm:gap-1.5 sm:px-2.5 sm:py-1.5 sm:text-[11px]">
          <Hand className="h-3 w-3 text-cyan-400 sm:h-3.5 sm:w-3.5" />
          <span>
            {explodedActive
              ? isFa
                ? 'باز'
                : 'EXPLODED'
              : isFa
                ? 'مونتاژ'
                : 'ASSEMBLED'}
          </span>
        </div>
      </div>

      {/* Collapsible Unified Bottom Control Dock (Zero Viewport Occlusion) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-2.5 z-10 flex flex-col items-center px-2.5 sm:bottom-3">
        <button
          type="button"
          onClick={() => setDockExpanded((v) => !v)}
          aria-label={
            dockExpanded
              ? isFa
                ? 'بستن نوار کنترل'
                : 'Collapse controls'
              : isFa
                ? 'باز کردن نوار کنترل'
                : 'Expand controls'
          }
          className="pointer-events-auto mb-1 inline-flex h-6 items-center gap-1 rounded-full border border-white/15 bg-[#091120]/88 px-2.5 font-mono text-[10px] text-slate-300 transition-colors hover:border-cyan-400/50 hover:text-white"
        >
          {dockExpanded ? (
            <ChevronDown className="h-3 w-3" />
          ) : (
            <ChevronUp className="h-3 w-3" />
          )}
          <span>{isFa ? 'کنترل‌ها' : 'Controls'}</span>
        </button>

        {dockExpanded && (
          <div
            dir={isFa ? 'rtl' : 'ltr'}
            className="pointer-events-auto flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto scrollbar-none rounded-full border border-white/16 bg-[#091120]/90 p-1 shadow-xl"
          >
            {(
              [
                { key: 'iso', labelFa: 'ایزومتریک', labelEn: 'Iso' },
                { key: 'top', labelFa: 'روی برد', labelEn: 'Top' },
                { key: 'bottom', labelFa: 'زیر برد', labelEn: 'Bottom' },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => applyCameraPreset(item.key)}
                className={`inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full px-3 font-mono text-[11px] font-medium transition-colors ${
                  activePreset === item.key
                    ? 'bg-cyan-500/25 text-cyan-200 ring-1 ring-cyan-400/50'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Eye className="h-3 w-3 shrink-0" />
                {isFa ? item.labelFa : item.labelEn}
              </button>
            ))}

            <span className="mx-0.5 h-4 w-px shrink-0 bg-white/15" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setLockedExplode((v) => !v)}
              className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full px-3 font-mono text-[11px] font-medium transition-colors ${
                lockedExplode
                  ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/55'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`}
            >
              {lockedExplode ? (
                <Lock className="h-3 w-3 shrink-0" />
              ) : (
                <Unlock className="h-3 w-3 shrink-0" />
              )}
              {lockedExplode
                ? isFa
                  ? 'بستن قطعات'
                  : 'Reassemble'
                : isFa
                  ? 'قفل نمای باز'
                  : 'Lock Explode'}
            </button>

            <button
              type="button"
              onClick={() => {
                setLockedExplode(false);
                setInspectedPart(null);
                highlightedIdRef.current = null;
                applyCameraPreset('iso');
              }}
              aria-label={isFa ? 'بازنشانی نما' : 'Reset view'}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
