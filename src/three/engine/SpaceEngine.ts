import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  useSpaceStore,
  type ArtifactMeta,
  type QualityTier,
  type SectorIndex,
} from '../../store/useSpaceStore';
import { useSiteSettingsStore } from '../../store/useSiteSettingsStore';
import { acquireWebGL2Context } from '../../utils/webglSupport';
import {
  createNebulaSkyDome,
  createPcbMotherboardFloor,
  type NebulaDomeBundle,
  type PcbFloorBundle,
} from '../shaders/nebulaShader';
import { createWarpStarfield, type StarfieldBundle } from '../shaders/starfieldShader';
import { CameraRig } from './CameraRig';
import {
  BASE_FOG_DENSITY,
  computeFogDensityForZoom,
} from './cameraZoom';
import {
  getActiveSpaceEngine,
  getVisibleSectorIds,
  isSectorEnabled,
  setActiveSpaceEngine,
  type SpaceEngineBridge,
} from './engineBridge';
import { resolveTwoFingerGesture } from './orbitControls';
import {
  InteractionRaycaster,
  type InteractiveCallbacks,
  type ScreenProjectionResult,
} from './InteractionRaycaster';
import {
  CINEMATIC_PASS_MIN_WIDTH,
  PostProcessingPipeline,
} from './PostProcessingPipeline';
import { computeBulbMultiplier } from './bloomProfile';
import {
  createWatchdogState,
  stepWatchdog,
  type WatchdogState,
} from './qualityWatchdog';
import {
  hasOpenBlockingModal,
  isInteractiveScrollTarget,
  normalizeWheelDelta,
  SectorWheelController,
} from './wheelNavigation';

export { getActiveSpaceEngine };

export interface CosmicSectorModule {
  id: SectorIndex;
  group: THREE.Group;
  update: (dt: number, elapsed: number, warpVelocity: number, orbitTime?: number) => void;
  dispose: () => void;
}

export interface SpaceEngineOptions {
  starCount?: number;
  enableWheelFlight?: boolean;
}

function detectMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.innerWidth < 900 ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
  );
}

function detectSoftwareWebGL(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
      : String(gl.getParameter(gl.RENDERER));
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
}

export class SpaceEngine implements SpaceEngineBridge {
  public readonly scene: THREE.Scene;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly cameraRig: CameraRig;
  public readonly raycaster: InteractionRaycaster;
  public readonly isSoftwareGl: boolean;
  public readonly isMobile: boolean;

  private readonly container: HTMLElement;
  private readonly postPipeline: PostProcessingPipeline;
  private glowIntensity = 1;
  private readonly nebula: NebulaDomeBundle;
  private readonly pcbFloor: PcbFloorBundle;
  private readonly starfield: StarfieldBundle;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private envInitTimerId: number | null = null;
  private readonly ionCyanRim: THREE.DirectionalLight;

  private readonly sectors = new Map<SectorIndex, CosmicSectorModule>();
  private readonly enableWheelFlight: boolean;

  // Frame loop & software-GL pacing
  private rafId: number | null = null;
  private softwareTimerId: number | null = null;
  private contextLostFallbackTimer: number | null = null;
  private disposed = false;
  private contextLost = false;
  private pageHidden = false;
  private prefersReducedMotion = false;
  private reducedMotionQuery: MediaQueryList | null = null;
  private startTime = 0;
  private lastFrameTime = 0;
  private orbitTime = 0;
  private lastWarpVelocity = 0;
  private planetOrbitSpeed = 1.0;
  private fogDensityScale = 1.0;
  private starDensityScale = 1.0;
  private wheelSectorNavEnabled = true;
  private preferredQualityTier: 'auto' | 'high' | 'medium' | 'low' = 'auto';

  // Rolling FPS & adaptive quality monitor
  private frameCounter = 0;
  private fpsWindowStart = 0;
  private watchdog: WatchdogState = createWatchdogState();

  // Throttled store sync
  private lastTelemetrySyncMs = 0;

  // Magnetic sector-snap wheel debounce & trackpad inertia guard
  private readonly wheelController = new SectorWheelController();

  // Effortless pointer 3D orbit (left-drag) & 3D pan (right/middle/shift-drag)
  private dragMode: 'none' | 'orbit' | 'pan' = 'none';
  private dragLastX = 0;
  private dragLastY = 0;
  private lastActivityPointerX: number | null = null;
  private lastActivityPointerY: number | null = null;

  // Touch gesture state (1-finger smooth 3D orbit, 2-finger stabilized pinch-zoom & pan)
  private touchStartX: number | null = null;
  private touchStartY: number | null = null;
  private pinchStartDist: number | null = null;
  private pinchLastMidX: number | null = null;
  private pinchLastMidY: number | null = null;

  // Continuous 3D movement inputs (WASD / QE keys + on-screen 3D pad)
  private readonly pressedKeys = new Set<string>();
  private virtualForward = 0;
  private virtualRight = 0;
  private virtualUp = 0;

  // Store subscription cleanup
  private readonly unsubscribeStore: () => void;
  private readonly unsubscribeSettings: () => void;

  // Pre-allocated scratch vectors for external projections & live orbit tracking
  private readonly scratchProjVec = new THREE.Vector3();
  private readonly scratchInspectPos = new THREE.Vector3();

  constructor(container: HTMLElement, options: SpaceEngineOptions = {}) {
    this.container = container;
    this.enableWheelFlight = options.enableWheelFlight ?? true;
    this.isMobile = detectMobileDevice();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const store = useSpaceStore.getState();
    store.setBootProgress(20);

    const acquired = acquireWebGL2Context({
      alpha: false,
      powerPreference: this.isMobile ? 'default' : 'high-performance',
      stencil: false,
      failIfMajorPerformanceCaveat: false,
    });
    if (!acquired) {
      throw new Error('WEBGL_UNAVAILABLE');
    }

    // 1. Renderer setup with cinema ACES Filmic tone mapping & mobile-safe VRAM profile
    this.renderer = new THREE.WebGLRenderer({
      canvas: acquired.canvas,
      context: acquired.context,
      antialias: !acquired.isSoftwareGl,
      alpha: false,
      powerPreference: this.isMobile ? 'default' : 'high-performance',
      stencil: false,
      failIfMajorPerformanceCaveat: false,
    });

    this.isSoftwareGl = acquired.isSoftwareGl || detectSoftwareWebGL(this.renderer);
    const targetDpr = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.75 : 2);
    this.renderer.setPixelRatio(targetDpr);
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.isMobile ? 1.24 : 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = false;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.cursor = 'grab';
    this.renderer.domElement.style.touchAction = 'none';

    container.appendChild(this.renderer.domElement);

    // 2. Scene, Fog & Deferred IBL RoomEnvironment (avoids synchronous cubemap bake blocking Frame 1)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#03110e');
    this.scene.fog = new THREE.FogExp2(0x03110e, BASE_FOG_DENSITY);
    this.scene.environmentIntensity = this.isMobile ? 0.85 : 0.72;

    this.envInitTimerId = window.setTimeout(() => {
      this.envInitTimerId = null;
      if (this.disposed || this.contextLost) return;
      try {
        const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
        const roomEnvironment = new RoomEnvironment();
        this.envRenderTarget = pmremGenerator.fromScene(roomEnvironment, 0.04);
        roomEnvironment.dispose();
        pmremGenerator.dispose();
        this.scene.environment = this.envRenderTarget.texture;
      } catch {
        // Keep 3-point lighting rig active if IBL generation is interrupted
      }
    }, 60);

    // 3. Balanced cosmic 3-point lighting rig
    const hemiLight = new THREE.HemisphereLight(0x88d8ff, 0x090f24, 0.75);
    this.scene.add(hemiLight);

    const solarKey = new THREE.DirectionalLight(0xfff1d6, 2.25);
    solarKey.position.set(42, 34, 48);
    this.scene.add(solarKey);

    this.ionCyanRim = new THREE.DirectionalLight(0x22d3ee, 1.6);
    this.ionCyanRim.position.set(-48, 12, -32);
    this.scene.add(this.ionCyanRim);

    const amberCounterRim = new THREE.DirectionalLight(0xf59e0b, 0.9);
    amberCounterRim.position.set(28, -26, -120);
    this.scene.add(amberCounterRim);

    store.setBootProgress(50);

    // 4. Camera Rig, Raycaster & Post-Processing Pipeline
    // Software WebGL bypasses the composer entirely (it cannot afford extra FBOs).
    // Every real GPU gets the SAME cheap glow profile: a small clamped bloom
    // target for all devices, plus the full-resolution cinematic pass only on
    // wide viewports. Phones and laptops therefore cost roughly the same.
    const bypassPost = this.isSoftwareGl;
    const enableCinematicPass = width >= CINEMATIC_PASS_MIN_WIDTH;
    this.cameraRig = new CameraRig(
      this.renderer.domElement,
      width,
      height,
      store.panelOpen
    );
    this.raycaster = new InteractionRaycaster(
      this.renderer.domElement,
      this.cameraRig.camera
    );
    this.postPipeline = new PostProcessingPipeline(
      this.renderer,
      this.scene,
      this.cameraRig.camera,
      width,
      height,
      bypassPost,
      enableCinematicPass
    );

    if (this.isSoftwareGl) {
      store.setQualityTier('low');
      this.postPipeline.setQualityTier('low');
    }

    // 5. PCB Backdrop Sky-Dome, Seamless Motherboard Floor & Electronic Component Starfield
    this.nebula = createNebulaSkyDome(this.isMobile || this.isSoftwareGl);
    this.scene.add(this.nebula.mesh);

    this.pcbFloor = createPcbMotherboardFloor(
      this.renderer,
      this.isMobile || this.isSoftwareGl
    );
    this.scene.add(this.pcbFloor.mesh);

    const initialStars = this.isSoftwareGl
      ? 480
      : this.isMobile
        ? 520
        : Math.min(options.starCount ?? 680, 720);
    this.starfield = createWarpStarfield(initialStars);
    this.scene.add(this.starfield.mesh);

    const initialSettings = useSiteSettingsStore.getState().settings;
    this.setPcbBackgroundIntensity(initialSettings.pcbBackgroundIntensity);
    this.setStarfieldOpacity(initialSettings.starfieldOpacity);
    this.setAutoOrbitSpeed(initialSettings.autoOrbitSpeed);
    this.setGlowIntensity(initialSettings.glowIntensity);
    this.setPlanetOrbitSpeed(initialSettings.planetOrbitSpeed);
    this.setSceneExposure(initialSettings.sceneExposure);
    this.setFogDensityScale(initialSettings.fogDensityScale);
    this.setSpaceBgColor(initialSettings.spaceBgColor);
    this.setStarDensityScale(initialSettings.starDensityScale);
    this.setCameraFov(initialSettings.cameraFov);
    this.setEnableWheelSectorNav(initialSettings.enableWheelSectorNav);
    this.setPreferredQualityTier(initialSettings.preferredQualityTier);
    this.ionCyanRim.color.set(initialSettings.accentColor || '#00E5FF');

    this.unsubscribeSettings = useSiteSettingsStore.subscribe((state, prev) => {
      if (
        state.settings.pcbBackgroundIntensity !==
        prev.settings.pcbBackgroundIntensity
      ) {
        this.setPcbBackgroundIntensity(state.settings.pcbBackgroundIntensity);
      }
      if (state.settings.starfieldOpacity !== prev.settings.starfieldOpacity) {
        this.setStarfieldOpacity(state.settings.starfieldOpacity);
      }
      if (state.settings.autoOrbitSpeed !== prev.settings.autoOrbitSpeed) {
        this.setAutoOrbitSpeed(state.settings.autoOrbitSpeed);
      }
      if (state.settings.glowIntensity !== prev.settings.glowIntensity) {
        this.setGlowIntensity(state.settings.glowIntensity);
      }
      if (state.settings.planetOrbitSpeed !== prev.settings.planetOrbitSpeed) {
        this.setPlanetOrbitSpeed(state.settings.planetOrbitSpeed);
      }
      if (state.settings.sceneExposure !== prev.settings.sceneExposure) {
        this.setSceneExposure(state.settings.sceneExposure);
      }
      if (state.settings.fogDensityScale !== prev.settings.fogDensityScale) {
        this.setFogDensityScale(state.settings.fogDensityScale);
      }
      if (state.settings.spaceBgColor !== prev.settings.spaceBgColor) {
        this.setSpaceBgColor(state.settings.spaceBgColor);
      }
      if (state.settings.starDensityScale !== prev.settings.starDensityScale) {
        this.setStarDensityScale(state.settings.starDensityScale);
      }
      if (state.settings.cameraFov !== prev.settings.cameraFov) {
        this.setCameraFov(state.settings.cameraFov);
      }
      if (
        state.settings.enableWheelSectorNav !==
        prev.settings.enableWheelSectorNav
      ) {
        this.setEnableWheelSectorNav(state.settings.enableWheelSectorNav);
      }
      if (
        state.settings.preferredQualityTier !==
        prev.settings.preferredQualityTier
      ) {
        this.setPreferredQualityTier(state.settings.preferredQualityTier);
      }
      if (state.settings.accentColor !== prev.settings.accentColor) {
        this.ionCyanRim.color.set(state.settings.accentColor || '#00E5FF');
      }
      this.syncSectorVisibility(state.settings);
    });

    store.setBootProgress(82);

    // 6. Subscribe to Zustand store actions (Panel Framing, Inspection, Quality)
    this.unsubscribeStore = useSpaceStore.subscribe((state, prev) => {
      if (state.panelOpen !== prev.panelOpen) {
        this.cameraRig.setPanelOpen(state.panelOpen);
      }
      if (state.inspectionTarget !== prev.inspectionTarget) {
        if (state.inspectionTarget) {
          this.cameraRig.inspectArtifact(state.inspectionTarget);
        } else {
          this.cameraRig.exitInspection();
        }
      }
      if (state.qualityTier !== prev.qualityTier) {
        this.applyQualityTier(state.qualityTier);
      }
    });

    // 7. Bind DOM & WebGL Context Lifecycle Events
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('pointerdown', this.handleWindowUserActivity, { passive: true });
    window.addEventListener('touchstart', this.handleWindowUserActivity, { passive: true });
    window.addEventListener('pointermove', this.handleWindowPointerMove, { passive: true });
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      this.reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.prefersReducedMotion = this.reducedMotionQuery.matches;
      this.reducedMotionQuery.addEventListener?.('change', this.handleReducedMotionChange);
    }

    this.renderer.domElement.addEventListener('pointerdown', this.handleCanvasPointerDown);
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenu);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.handleContextRestored
    );

    if (this.enableWheelFlight) {
      window.addEventListener('wheel', this.handleWheel, { passive: false });
      this.renderer.domElement.addEventListener('touchstart', this.handleTouchStart, {
        passive: true,
      });
      this.renderer.domElement.addEventListener('touchmove', this.handleTouchMove, {
        passive: false,
      });
      this.renderer.domElement.addEventListener('touchend', this.handleTouchEnd, {
        passive: true,
      });
    }

    setActiveSpaceEngine(this);
    this.startTime = performance.now();
    this.lastFrameTime = this.startTime;
    this.fpsWindowStart = this.startTime;
    this.pageHidden = document.visibilityState === 'hidden';

    store.setBootProgress(100);
    store.setBootComplete(true);

    if (!this.pageHidden) {
      this.scheduleNextFrame();
    }
  }

  public registerSector(sector: CosmicSectorModule): () => void {
    const existing = this.sectors.get(sector.id);
    if (existing) {
      this.scene.remove(existing.group);
      existing.dispose();
    }
    sector.group.visible = isSectorEnabled(
      sector.id,
      useSiteSettingsStore.getState().settings
    );
    this.sectors.set(sector.id, sector);
    this.scene.add(sector.group);
    this.applyGlowToObject(sector.group);
    return () => {
      const cur = this.sectors.get(sector.id);
      if (cur === sector) {
        this.scene.remove(sector.group);
        sector.dispose();
        this.sectors.delete(sector.id);
      }
    };
  }

  private syncSectorVisibility(
    settings = useSiteSettingsStore.getState().settings
  ): void {
    this.sectors.forEach((sec) => {
      sec.group.visible = isSectorEnabled(sec.id, settings);
    });
    const store = useSpaceStore.getState();
    if (!isSectorEnabled(store.activeSector, settings)) {
      this.warpToSector(0);
    }
    if (
      store.inspectionTarget &&
      !isSectorEnabled(store.inspectionTarget.sector, settings)
    ) {
      store.setInspectionTarget(null);
    }
  }

  public registerInteractive(
    object: THREE.Object3D,
    meta: ArtifactMeta,
    callbacks?: InteractiveCallbacks
  ): () => void {
    return this.raycaster.registerInteractive(object, meta, callbacks);
  }

  public warpToSector(sector: SectorIndex): void {
    const settings = useSiteSettingsStore.getState().settings;
    const resolvedSector: SectorIndex = isSectorEnabled(sector, settings)
      ? sector
      : 0;
    const store = useSpaceStore.getState();
    store.markInteracted();
    if (store.inspectionTarget) {
      store.setInspectionTarget(null);
    }
    this.cameraRig.warpToSector(resolvedSector);
    store.setActiveSector(resolvedSector);
    store.setCameraOffsetActive(false);
    store.setIsWarping(this.cameraRig.isWarping());
  }

  public stepSector(direction: -1 | 1): void {
    const settings = useSiteSettingsStore.getState().settings;
    const visibleIds = getVisibleSectorIds(settings);
    const current = this.cameraRig.getCurrentSector();
    const curIdx = visibleIds.indexOf(current);
    let next: SectorIndex = current;
    if (curIdx === -1) {
      next = 0;
    } else {
      const targetIdx = Math.max(
        0,
        Math.min(visibleIds.length - 1, curIdx + direction)
      );
      next = visibleIds[targetIdx];
    }
    if (next === current) return;
    this.warpToSector(next);
  }

  public resetView(): void {
    this.cameraRig.resetView();
    const store = useSpaceStore.getState();
    store.setInspectionTarget(null);
    store.setCameraOffsetActive(false);
  }

  public showOverview(): void {
    const store = useSpaceStore.getState();
    store.markInteracted();
    store.setInspectionTarget(null);
    store.setActiveSector(0);
    this.cameraRig.showOverview();
    store.setCameraOffsetActive(true);
    store.setIsWarping(this.cameraRig.isWarping());
  }

  public setVirtualMove(forward: number, right: number, up: number): void {
    this.virtualForward = forward;
    this.virtualRight = right;
    this.virtualUp = up;
    if (forward !== 0 || right !== 0 || up !== 0) {
      useSpaceStore.getState().markInteracted();
    }
    this.syncMoveInput();
  }

  public nudgeZoom(delta: number): void {
    this.cameraRig.addZoom(delta);
    useSpaceStore.getState().markInteracted();
  }

  private syncMoveInput(): void {
    const keyFwd =
      (this.pressedKeys.has('KeyW') ? 1 : 0) - (this.pressedKeys.has('KeyS') ? 1 : 0);
    const keyRight =
      (this.pressedKeys.has('KeyD') ? 1 : 0) - (this.pressedKeys.has('KeyA') ? 1 : 0);
    const keyUp =
      (this.pressedKeys.has('KeyE') ? 1 : 0) - (this.pressedKeys.has('KeyQ') ? 1 : 0);
    const boost =
      this.pressedKeys.has('ShiftLeft') || this.pressedKeys.has('ShiftRight');

    const fwd = Math.max(-1, Math.min(1, keyFwd + this.virtualForward));
    const right = Math.max(-1, Math.min(1, keyRight + this.virtualRight));
    const up = Math.max(-1, Math.min(1, keyUp + this.virtualUp));
    this.cameraRig.setMoveInput(fwd, right, up, boost);
  }

  public inspectArtifact(meta: ArtifactMeta): void {
    const store = useSpaceStore.getState();
    store.markInteracted();
    store.setInspectionTarget(meta);
  }

  public exitInspection(): void {
    useSpaceStore.getState().setInspectionTarget(null);
  }

  public projectWorldToScreen(
    worldPosition: [number, number, number]
  ): ScreenProjectionResult {
    this.scratchProjVec.set(worldPosition[0], worldPosition[1], worldPosition[2]);
    return this.raycaster.projectWorldToScreen(
      this.scratchProjVec,
      this.container.clientWidth,
      this.container.clientHeight
    );
  }

  private applyQualityTier(tier: QualityTier): void {
    // Keep crisp Retina sharpness on phones (never blur down to DPR=1 unless software GL)
    const rawDpr = window.devicePixelRatio || 1;
    const dpr = this.isSoftwareGl
      ? 1
      : tier === 'high'
        ? Math.min(rawDpr, this.isMobile ? 1.75 : 2)
        : tier === 'medium'
          ? Math.min(rawDpr, 1.5)
          : Math.min(rawDpr, 1.25);

    this.renderer.setPixelRatio(dpr);
    this.postPipeline.setQualityTier(tier);
    this.postPipeline.resize(
      Math.max(1, this.container.clientWidth),
      Math.max(1, this.container.clientHeight)
    );

    const tierStarBase = tier === 'high' ? 1.0 : tier === 'medium' ? 0.75 : 0.55;
    this.starfield.setStarCountRatio(
      THREE.MathUtils.clamp(tierStarBase * this.starDensityScale, 0.2, 1.0)
    );
  }

  private scheduleNextFrame(): void {
    if (this.disposed || this.contextLost || this.pageHidden) return;

    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed && !this.contextLost && !this.pageHidden) {
          this.tick();
        }
      });
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(fn: () => void): void {
    const gl = this.renderer.getContext();
    const waitCooldown = () => {
      this.softwareTimerId = window.setTimeout(fn, 80);
    };

    if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (sync) {
        gl.flush();
        const poll = () => {
          if (this.disposed) {
            gl.deleteSync(sync);
            return;
          }
          const status = gl.clientWaitSync(sync, 0, 0);
          if (
            status === gl.ALREADY_SIGNALED ||
            status === gl.CONDITION_SATISFIED ||
            status === gl.WAIT_FAILED
          ) {
            gl.deleteSync(sync);
            waitCooldown();
          } else {
            this.softwareTimerId = window.setTimeout(poll, 16);
          }
        };
        poll();
        return;
      }
    }

    gl.finish();
    waitCooldown();
  }

  private tick = (): void => {
    if (this.disposed || this.contextLost || this.pageHidden) return;

    const now = performance.now();
    const dt = Math.min((now - this.lastFrameTime) / 1000, 0.05);
    const elapsed = (now - this.startTime) / 1000;
    this.lastFrameTime = now;

    // 1. Update camera flight, drag-orbit, idle auto-orbit & asymmetric panel framing
    const activeEl = document.activeElement as HTMLElement | null;
    const isTypingInForm = Boolean(
      activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT' ||
          activeEl.isContentEditable)
    );
    const isActivelyInteracting =
      this.dragMode !== 'none' ||
      this.touchStartX !== null ||
      this.pinchStartDist !== null ||
      isTypingInForm ||
      this.prefersReducedMotion;
    this.cameraRig.setIdleOrbitSuppressed(isActivelyInteracting);

    // Freeze ambient continuous motion when user enables prefers-reduced-motion
    const ambientDt = this.prefersReducedMotion ? 0 : dt;
    const ambientElapsed = this.prefersReducedMotion ? 0 : elapsed;
    this.orbitTime += ambientDt * this.planetOrbitSpeed;

    // 1b. Update all mounted 3D cosmic sectors FIRST so their orbital world matrices
    //     are current for camera tracking & live artifact inspection!
    this.sectors.forEach((sector) => {
      if (sector.group.visible) {
        sector.update(ambientDt, ambientElapsed, this.lastWarpVelocity, this.orbitTime);
      }
    });

    const inspectTarget = useSpaceStore.getState().inspectionTarget;
    if (
      inspectTarget &&
      this.raycaster.getLiveWorldPosition(inspectTarget.id, this.scratchInspectPos)
    ) {
      this.cameraRig.syncInspectWorldPosition(this.scratchInspectPos, this.orbitTime);
    }

    const telemetry = this.cameraRig.update(dt, this.orbitTime);

    // Dynamically ease fog density when zoomed far out so distant sectors stay bright
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density =
        computeFogDensityForZoom(telemetry.zoomScale) * this.fogDensityScale;
    }

    const ambientWarp = this.prefersReducedMotion ? 0 : telemetry.warpVelocity;
    this.lastWarpVelocity = ambientWarp;

    // 2. Keep PCB sky-dome centered on camera & animate PCB motherboard trace pulses
    this.nebula.mesh.position.copy(telemetry.position);
    this.nebula.update(ambientElapsed, ambientWarp);
    this.pcbFloor.update(ambientElapsed, ambientWarp);

    // 3. Update Electronic Component Constellation Starfield
    this.starfield.update(ambientElapsed, ambientWarp, telemetry.position.z);

    // 4. Render scene (direct high-DPR render on mobile/software GL, bloom composer on desktop)
    this.postPipeline.render(ambientElapsed, ambientWarp);

    // 6. Keep HUD Targeting Reticle projected tightly onto any hovered 3D artifact
    this.raycaster.syncHoveredProjection(
      this.container.clientWidth,
      this.container.clientHeight
    );

    // 7. Throttled telemetry sync (~20Hz)
    if (now - this.lastTelemetrySyncMs >= 50) {
      this.lastTelemetrySyncMs = now;
      const store = useSpaceStore.getState();
      const resolvedActiveSector = isSectorEnabled(
        telemetry.activeSector,
        useSiteSettingsStore.getState().settings
      )
        ? telemetry.activeSector
        : 0;
      store.setFlightTelemetry(
        telemetry.progress,
        telemetry.warpVelocity,
        {
          x: telemetry.position.x,
          y: telemetry.position.y,
          z: telemetry.position.z,
        },
        resolvedActiveSector
      );
      if (store.isWarping !== telemetry.isWarping) {
        store.setIsWarping(telemetry.isWarping);
      }
      if (store.cameraOffsetActive !== telemetry.hasCustomView) {
        store.setCameraOffsetActive(telemetry.hasCustomView);
      }
      const zoomLabel = telemetry.zoomScale.toFixed(2);
      if (this.container.dataset.zoomScale !== zoomLabel) {
        this.container.dataset.zoomScale = zoomLabel;
      }
      const idleLabel = telemetry.idleOrbitActive ? 'active' : 'paused';
      if (this.container.dataset.idleOrbit !== idleLabel) {
        this.container.dataset.idleOrbit = idleLabel;
      }
      this.container.dataset.orbitYaw = telemetry.orbitYaw.toFixed(4);
      this.container.dataset.orbitPitch = telemetry.orbitPitch.toFixed(4);
    }

    // 8. Adaptive FPS watchdog (ignores first 2.5s startup hydration so it never falsely downgrades quality!)
    this.frameCounter++;
    const fpsElapsed = now - this.fpsWindowStart;
    if (fpsElapsed >= 1000) {
      const measuredFps = Math.round((this.frameCounter * 1000) / fpsElapsed);
      this.frameCounter = 0;
      this.fpsWindowStart = now;

      const store = useSpaceStore.getState();
      store.setFps(measuredFps);

      if (!this.isSoftwareGl && elapsed > 2.5 && this.preferredQualityTier === 'auto') {
        // Downgrade when frames drop, and recover when they are healthy again.
        // Recovery matters: the renderer used to latch at 'low' forever after a
        // single stall, which permanently changed the glow look.
        const step = stepWatchdog(this.watchdog, measuredFps, store.qualityTier);
        this.watchdog = {
          lowFpsStreaks: step.lowFpsStreaks,
          highFpsStreaks: step.highFpsStreaks,
        };
        if (step.nextTier) {
          store.setQualityTier(step.nextTier);
        }
      }
    }

    this.scheduleNextFrame();
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.cameraRig.setViewportSize(width, height);
    this.renderer.setSize(width, height);
    this.postPipeline.resize(width, height);
  };

  private handleContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };

  private handleWindowUserActivity = (): void => {
    this.cameraRig.notifyUserActivity();
  };

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (hasOpenBlockingModal()) return;
    if (isInteractiveScrollTarget(event.target)) {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    }
    this.cameraRig.notifyUserActivity();
    if (useSpaceStore.getState().viewMode !== '3D') return;

    if (
      event.code === 'KeyW' ||
      event.code === 'KeyA' ||
      event.code === 'KeyS' ||
      event.code === 'KeyD' ||
      event.code === 'KeyQ' ||
      event.code === 'KeyE' ||
      event.code === 'ShiftLeft' ||
      event.code === 'ShiftRight'
    ) {
      this.pressedKeys.add(event.code);
      if (event.code !== 'ShiftLeft' && event.code !== 'ShiftRight') {
        useSpaceStore.getState().markInteracted();
      }
      this.syncMoveInput();
    }
  };

  private handleKeyUp = (event: KeyboardEvent): void => {
    if (this.pressedKeys.delete(event.code)) {
      this.syncMoveInput();
    }
  };

  private handleWindowBlur = (): void => {
    if (this.pressedKeys.size > 0 || this.virtualForward || this.virtualRight || this.virtualUp) {
      this.pressedKeys.clear();
      this.virtualForward = 0;
      this.virtualRight = 0;
      this.virtualUp = 0;
      this.syncMoveInput();
    }
  };

  private handleVisibilityChange = (): void => {
    this.pageHidden = document.visibilityState === 'hidden';
    if (this.pageHidden) {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.softwareTimerId !== null) {
        window.clearTimeout(this.softwareTimerId);
        this.softwareTimerId = null;
      }
    } else if (!this.disposed && !this.contextLost) {
      this.lastFrameTime = performance.now();
      this.fpsWindowStart = this.lastFrameTime;
      this.frameCounter = 0;
      this.scheduleNextFrame();
    }
  };

  private handleCanvasPointerDown = (event: PointerEvent): void => {
    if (hasOpenBlockingModal()) return;
    this.cameraRig.notifyUserActivity();
    if (event.pointerType === 'touch') return;
    if (event.button === 2 || event.button === 1 || (event.button === 0 && event.shiftKey)) {
      this.dragMode = 'pan';
      this.renderer.domElement.style.cursor = 'move';
    } else if (event.button === 0) {
      this.dragMode = 'orbit';
      this.renderer.domElement.style.cursor = 'grabbing';
    } else {
      return;
    }
    this.dragLastX = event.clientX;
    this.dragLastY = event.clientY;
  };

  private handleWindowPointerMove = (event: PointerEvent): void => {
    if (window.innerWidth === 0 || window.innerHeight === 0) return;
    if (hasOpenBlockingModal()) {
      if (this.dragMode !== 'none') {
        this.dragMode = 'none';
        this.renderer.domElement.style.cursor = 'grab';
      }
      return;
    }

    if (
      this.lastActivityPointerX === null ||
      this.lastActivityPointerY === null ||
      Math.hypot(
        event.clientX - this.lastActivityPointerX,
        event.clientY - this.lastActivityPointerY
      ) >= 4
    ) {
      this.lastActivityPointerX = event.clientX;
      this.lastActivityPointerY = event.clientY;
      this.cameraRig.notifyUserActivity();
    }

    if (this.dragMode !== 'none') {
      const dx = event.clientX - this.dragLastX;
      const dy = event.clientY - this.dragLastY;
      this.dragLastX = event.clientX;
      this.dragLastY = event.clientY;
      if (Math.abs(dx) > 0 || Math.abs(dy) > 0) {
        if (this.dragMode === 'pan') {
          this.cameraRig.addPan(dx, dy);
        } else {
          this.cameraRig.addDragOrbit(dx, dy);
        }
        useSpaceStore.getState().markInteracted();
      }
      return;
    }

    const nx = (event.clientX / window.innerWidth) * 2 - 1;
    const ny = -((event.clientY / window.innerHeight) * 2 - 1);
    this.cameraRig.setPointerNormalized(nx, ny);
  };

  private handlePointerUp = (): void => {
    if (this.dragMode === 'none') return;
    this.dragMode = 'none';
    this.renderer.domElement.style.cursor = 'grab';
  };

  private handleWheel = (event: WheelEvent): void => {
    if (hasOpenBlockingModal() || isInteractiveScrollTarget(event.target)) {
      this.wheelController.reset();
      return;
    }

    const store = useSpaceStore.getState();
    if (store.viewMode !== '3D') return;

    this.cameraRig.notifyUserActivity();
    event.preventDefault();

    const dy = normalizeWheelDelta(event.deltaY, event.deltaMode);

    // Free 3D Move mode: wheel glides smoothly forward/backward through 3D space!
    if (store.freeOrbit) {
      const clampedDelta = Math.max(-180, Math.min(180, dy));
      this.cameraRig.dollyForward(-clampedDelta * 0.08);
      store.markInteracted();
      return;
    }

    // Pinch-to-zoom on trackpad / Ctrl+Wheel: smooth 3D zoom in/out anytime
    if (event.ctrlKey || event.altKey) {
      const clampedDelta = Math.max(-120, Math.min(120, dy));
      this.cameraRig.addZoom(clampedDelta * 0.0045);
      store.markInteracted();
      return;
    }

    if (!this.wheelSectorNavEnabled) {
      return;
    }

    const dir = this.wheelController.consume({
      deltaX: event.deltaX,
      deltaY: event.deltaY,
      deltaMode: event.deltaMode,
      nowMs: performance.now(),
    });
    if (dir !== 0) {
      this.stepSector(dir);
    }
  };

  private handleTouchStart = (event: TouchEvent): void => {
    if (hasOpenBlockingModal() || isInteractiveScrollTarget(event.target)) {
      this.touchStartX = null;
      this.touchStartY = null;
      this.pinchStartDist = null;
      return;
    }
    this.cameraRig.notifyUserActivity();
    if (event.touches.length === 1) {
      this.touchStartX = event.touches[0].clientX;
      this.touchStartY = event.touches[0].clientY;
      this.pinchStartDist = null;
      this.pinchLastMidX = null;
      this.pinchLastMidY = null;
    } else if (event.touches.length >= 2) {
      const t0 = event.touches[0];
      const t1 = event.touches[1];
      this.pinchStartDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      this.pinchLastMidX = (t0.clientX + t1.clientX) * 0.5;
      this.pinchLastMidY = (t0.clientY + t1.clientY) * 0.5;
      this.touchStartX = null;
      this.touchStartY = null;
    }
  };

  private handleTouchMove = (event: TouchEvent): void => {
    const store = useSpaceStore.getState();
    if (store.viewMode !== '3D') return;

    if (hasOpenBlockingModal() || isInteractiveScrollTarget(event.target)) return;

    // 2-Finger Pinch-to-Zoom & 3D Spatial Pan (stabilized so pinch doesn't slide off-center)
    if (event.touches.length >= 2) {
      event.preventDefault();
      const t0 = event.touches[0];
      const t1 = event.touches[1];
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      const midX = (t0.clientX + t1.clientX) * 0.5;
      const midY = (t0.clientY + t1.clientY) * 0.5;

      if (
        this.pinchStartDist !== null &&
        this.pinchLastMidX !== null &&
        this.pinchLastMidY !== null
      ) {
        const gesture = resolveTwoFingerGesture({
          prevDist: this.pinchStartDist,
          nextDist: dist,
          midDx: midX - this.pinchLastMidX,
          midDy: midY - this.pinchLastMidY,
        });
        if (gesture.zoomDelta !== 0) {
          this.cameraRig.addZoom(gesture.zoomDelta);
        }
        if (Math.abs(gesture.panDx) > 0.1 || Math.abs(gesture.panDy) > 0.1) {
          this.cameraRig.addPan(gesture.panDx, gesture.panDy);
        }
      }

      this.pinchStartDist = dist;
      this.pinchLastMidX = midX;
      this.pinchLastMidY = midY;
      store.markInteracted();
      return;
    }

    if (
      event.touches.length !== 1 ||
      this.touchStartX === null ||
      this.touchStartY === null
    ) {
      return;
    }

    const curX = event.touches[0].clientX;
    const curY = event.touches[0].clientY;
    const dx = curX - this.touchStartX;
    const dy = curY - this.touchStartY;

    event.preventDefault();

    // 1-finger drag always smoothly rotates the 3D orbit (no accidental sector jumps!)
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
      this.cameraRig.addDragOrbit(dx, dy, 1.05);
      this.touchStartX = curX;
      this.touchStartY = curY;
      store.markInteracted();
    }
  };

  private handleTouchEnd = (event: TouchEvent): void => {
    // Seamless finger handoff: releasing 1 finger from a 2-finger pinch re-anchors cleanly
    if (event.touches.length === 1) {
      this.touchStartX = event.touches[0].clientX;
      this.touchStartY = event.touches[0].clientY;
      this.pinchStartDist = null;
      this.pinchLastMidX = null;
      this.pinchLastMidY = null;
      return;
    }

    this.touchStartX = null;
    this.touchStartY = null;
    this.pinchStartDist = null;
    this.pinchLastMidX = null;
    this.pinchLastMidY = null;
  };

  private handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    // Safety fallback: if mobile GPU evicts WebGL and doesn't restore within 1.5s,
    // gracefully open Simple View so the visitor NEVER gets a blank screen.
    if (this.contextLostFallbackTimer !== null) {
      window.clearTimeout(this.contextLostFallbackTimer);
    }
    this.contextLostFallbackTimer = window.setTimeout(() => {
      if (this.contextLost && !this.disposed) {
        const store = useSpaceStore.getState();
        store.setWebglSupported(false);
        store.setViewMode('2D');
      }
    }, 1500);
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    if (this.contextLostFallbackTimer !== null) {
      window.clearTimeout(this.contextLostFallbackTimer);
      this.contextLostFallbackTimer = null;
    }
    this.lastFrameTime = performance.now();
    this.scheduleNextFrame();
  };

  public setPcbBackgroundIntensity(intensity: number): void {
    this.nebula.setIntensity(intensity);
    this.pcbFloor.setIntensity(intensity);
  }

  public setStarfieldOpacity(opacity: number): void {
    this.starfield.setOpacity(opacity);
  }

  private handleReducedMotionChange = (event: MediaQueryListEvent): void => {
    this.prefersReducedMotion = event.matches;
    if (this.prefersReducedMotion) {
      this.cameraRig.setIdleOrbitSuppressed(true);
    }
  };

  public setAutoOrbitSpeed(speed: number): void {
    this.cameraRig.setIdleOrbitSpeed(this.prefersReducedMotion ? 0 : speed);
  }

  /**
   * Live "Glow Intensity" control (Admin -> Appearance). Applies a bloom profile
   * scaled for the current device and dims the lamp emission by the matching
   * factor, so one slider produces the same look on phones and desktops.
   */
  public setGlowIntensity(intensity: number): void {
    const clamped = THREE.MathUtils.clamp(
      Number.isFinite(intensity) ? intensity : 1,
      0,
      1.5
    );
    this.glowIntensity = clamped;
    this.postPipeline.setGlowIntensity(clamped);
    // UnrealBloomPass only blooms pixels above its threshold, so dimming the
    // pass alone would make lamps stop glowing instead of glowing softer.
    // Scale the emissive bulbs by the matching factor as well.
    this.sectors.forEach((sector) => this.applyGlowToObject(sector.group));
  }

  public setPlanetOrbitSpeed(speed: number): void {
    this.planetOrbitSpeed = THREE.MathUtils.clamp(
      Number.isFinite(speed) ? speed : 1.0,
      0.0,
      2.5
    );
  }

  public setSceneExposure(exposure: number): void {
    const clamped = THREE.MathUtils.clamp(
      Number.isFinite(exposure) ? exposure : 1.15,
      0.6,
      1.8
    );
    this.renderer.toneMappingExposure = clamped;
  }

  public setFogDensityScale(scale: number): void {
    this.fogDensityScale = THREE.MathUtils.clamp(
      Number.isFinite(scale) ? scale : 1.0,
      0.0,
      2.0
    );
  }

  public setSpaceBgColor(hex: string): void {
    const valid = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#03110E';
    this.scene.background = new THREE.Color(valid);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.set(valid);
    }
  }

  public setStarDensityScale(scale: number): void {
    this.starDensityScale = THREE.MathUtils.clamp(
      Number.isFinite(scale) ? scale : 1.0,
      0.25,
      1.5
    );
    const tier = useSpaceStore.getState().qualityTier;
    const tierStarBase = tier === 'high' ? 1.0 : tier === 'medium' ? 0.75 : 0.55;
    this.starfield.setStarCountRatio(
      THREE.MathUtils.clamp(tierStarBase * this.starDensityScale, 0.2, 1.0)
    );
  }

  public setCameraFov(fov: number): void {
    this.cameraRig.setBaseFov(fov);
  }

  public setEnableWheelSectorNav(enabled: boolean): void {
    this.wheelSectorNavEnabled = Boolean(enabled);
  }

  public setPreferredQualityTier(tier: 'auto' | 'high' | 'medium' | 'low'): void {
    this.preferredQualityTier = tier;
    if (tier !== 'auto' && !this.isSoftwareGl) {
      useSpaceStore.getState().setQualityTier(tier);
      this.applyQualityTier(tier);
    }
  }

  private applyGlowToObject(root: THREE.Object3D): void {
    const multiplier = computeBulbMultiplier(this.glowIntensity);
    root.traverse((child) => {
      const withMaterial = child as THREE.Mesh;
      const raw = withMaterial.material as
        | THREE.Material
        | THREE.Material[]
        | undefined;
      if (!raw) return;
      const materials = Array.isArray(raw) ? raw : [raw];
      for (const material of materials) {
        const lit = material as THREE.MeshStandardMaterial;
        if (typeof lit.emissiveIntensity !== 'number') continue;
        const cached = lit.userData.__baseEmissiveIntensity;
        const base =
          typeof cached === 'number' ? cached : lit.emissiveIntensity;
        lit.userData.__baseEmissiveIntensity = base;
        // Wide but bounded: the dial must be clearly visible without letting a
        // stray material blow out into a white blob.
        lit.emissiveIntensity = THREE.MathUtils.clamp(
          base * multiplier,
          0.02,
          6
        );
      }
    });
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.softwareTimerId !== null) {
      window.clearTimeout(this.softwareTimerId);
      this.softwareTimerId = null;
    }
    if (this.envInitTimerId !== null) {
      window.clearTimeout(this.envInitTimerId);
      this.envInitTimerId = null;
    }
    if (this.contextLostFallbackTimer !== null) {
      window.clearTimeout(this.contextLostFallbackTimer);
      this.contextLostFallbackTimer = null;
    }

    this.unsubscribeStore();
    this.unsubscribeSettings();

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointerdown', this.handleWindowUserActivity);
    window.removeEventListener('touchstart', this.handleWindowUserActivity);
    window.removeEventListener('pointermove', this.handleWindowPointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.reducedMotionQuery?.removeEventListener?.(
      'change',
      this.handleReducedMotionChange
    );
    this.renderer.domElement.removeEventListener('pointerdown', this.handleCanvasPointerDown);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.handleContextRestored
    );

    if (this.enableWheelFlight) {
      window.removeEventListener('wheel', this.handleWheel);
      this.renderer.domElement.removeEventListener('touchstart', this.handleTouchStart);
      this.renderer.domElement.removeEventListener('touchmove', this.handleTouchMove);
      this.renderer.domElement.removeEventListener('touchend', this.handleTouchEnd);
    }

    this.sectors.forEach((sector) => {
      this.scene.remove(sector.group);
      sector.dispose();
    });
    this.sectors.clear();

    this.raycaster.dispose();
    this.cameraRig.dispose();
    this.postPipeline.dispose();
    this.nebula.dispose();
    this.pcbFloor.dispose();
    this.starfield.dispose();
    this.envRenderTarget?.dispose();
    this.envRenderTarget = null;
    this.renderer.dispose();

    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }

    if (getActiveSpaceEngine() === this) {
      setActiveSpaceEngine(null);
    }
  }
}
