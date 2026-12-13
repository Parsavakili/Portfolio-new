import * as THREE from 'three';
import type { ArtifactMeta, SectorIndex } from '../../store/useSpaceStore';
import {
  CAMERA_FAR_PLANE,
  clampFreeOffsetCoords,
  computeDefaultZoomScale,
  computeNextZoomScale,
} from './cameraZoom';
import {
  OVERVIEW_VIEW,
  SECTOR_WAYPOINTS,
  getSectorWaypoint,
  getSectorWaypointAtTime,
  rotateOffsetY,
} from './flightPath';
import {
  createInitialIdleOrbitState,
  isIdleOrbitActive,
  resetIdleOrbitTimer,
  stepIdleOrbitState,
  type IdleOrbitState,
} from './idleOrbit';
import {
  MAX_ORBIT_PHI,
  MIN_ORBIT_PHI,
  computeOrbitDragStep,
} from './orbitControls';

export interface CameraRigTelemetry {
  progress: number;
  targetProgress: number;
  warpVelocity: number;
  isWarping: boolean;
  activeSector: SectorIndex;
  position: THREE.Vector3;
  hasCustomView: boolean;
  zoomScale: number;
  idleOrbitActive: boolean;
  orbitYaw: number;
  orbitPitch: number;
}

const BASE_FOV = 54;
const WARP_PEAK_FOV = 62;
const TRANSITION_DURATION_SEC = 0.85;
const MAX_WARP_VELOCITY = 2.0;

const FLY_SPEED_BASE = 24;
const FLY_SPEED_BOOST = 46;

export class CameraRig {
  public readonly camera: THREE.PerspectiveCamera;

  // Current active sector & smooth 3D orbital arc transition state
  private currentSector: SectorIndex = 0;
  private overviewActive = false;
  private currentProgress = 0;
  private targetProgress = 0;
  private smoothedVelocity = 0;
  private bankAngle = 0;
  private baseFov = BASE_FOV;
  private currentFov = BASE_FOV;

  // Smooth orbital arc transition between any two viewpoints around the Central Core
  private warpActive = false;
  private warpElapsed = 0;
  private readonly fromCam = new THREE.Vector3();
  private readonly fromLook = new THREE.Vector3();
  private readonly midCam = new THREE.Vector3();
  private readonly toCam = new THREE.Vector3();
  private readonly toLook = new THREE.Vector3();

  // Current resting anchor (either sector waypoint or overview)
  private readonly baseCam = new THREE.Vector3();
  private readonly baseLook = new THREE.Vector3();

  // Subtle pointer parallax
  private pointerTargetX = 0;
  private pointerTargetY = 0;
  private pointerX = 0;
  private pointerY = 0;

  // Full 360° 3D Orbit + Dolly Zoom + Free 3D Spatial Translation
  private dragYawTarget = 0;
  private dragPitchTarget = 0;
  private dragYaw = 0;
  private dragPitch = 0;

  // Gentle automatic orbital rotation when entering site or idling
  private idleOrbitState: IdleOrbitState = createInitialIdleOrbitState();
  private idleOrbitSuppressed = false;
  private idleOrbitSpeedMultiplier = 1.0;

  private zoomScaleTarget = 1.0;
  private zoomScale = 1.0;

  private readonly freeOffsetTarget = new THREE.Vector3();
  private readonly freeOffset = new THREE.Vector3();

  // Continuous 3D flight velocity input (WASD/QE or on-screen 3D pad)
  private moveForward = 0;
  private moveRight = 0;
  private moveUp = 0;
  private moveBoost = false;

  // Artifact Inspection focus state
  private inspecting = false;
  private inspectTargetMeta: ArtifactMeta | null = null;
  private lastOrbitTime = 0;
  private readonly inspectCamGoal = new THREE.Vector3();
  private readonly inspectLookGoal = new THREE.Vector3();

  // Viewport & asymmetric panel framing
  private viewportWidth = 1280;
  private viewportHeight = 720;
  private panelOpen = true;
  private currentShiftPx = 0;
  private targetShiftPx = 0;

  // Pre-allocated scratch math objects (zero per-frame heap allocation)
  private readonly scratchPos = new THREE.Vector3();
  private readonly scratchLook = new THREE.Vector3();
  private readonly scratchOffset = new THREE.Vector3();
  private readonly scratchRight = new THREE.Vector3();
  private readonly scratchForward = new THREE.Vector3();
  private readonly scratchCamUp = new THREE.Vector3();
  private readonly scratchUp = new THREE.Vector3(0, 1, 0);
  private readonly scratchLookMatrix = new THREE.Matrix4();
  private readonly scratchTargetQuat = new THREE.Quaternion();
  private readonly scratchRollQuat = new THREE.Quaternion();
  private readonly scratchForwardAxis = new THREE.Vector3(0, 0, 1);
  private readonly scratchSpherical = new THREE.Spherical();
  private readonly scratchQ1 = new THREE.Vector3();
  private readonly scratchQ2 = new THREE.Vector3();

  constructor(
    _domElement: HTMLElement,
    width: number,
    height: number,
    initialPanelOpen: boolean
  ) {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    this.panelOpen = initialPanelOpen;

    this.camera = new THREE.PerspectiveCamera(
      BASE_FOV,
      this.viewportWidth / this.viewportHeight,
      0.1,
      CAMERA_FAR_PLANE
    );

    const startWp = getSectorWaypoint(0);
    this.baseCam.set(startWp.cameraPos[0], startWp.cameraPos[1], startWp.cameraPos[2]);
    this.baseLook.set(startWp.lookAtPos[0], startWp.lookAtPos[1], startWp.lookAtPos[2]);

    const initialZoom = this.getDefaultZoomForCurrentView();
    this.zoomScale = initialZoom;
    this.zoomScaleTarget = initialZoom;

    this.scratchOffset.subVectors(this.baseCam, this.baseLook).multiplyScalar(initialZoom);
    this.toCam.copy(this.baseLook).add(this.scratchOffset);
    this.toLook.copy(this.baseLook);

    this.camera.position.copy(this.toCam);
    this.camera.lookAt(this.baseLook);

    this.recomputeFramingTarget();
    this.currentShiftPx = this.targetShiftPx;
    this.applyViewOffset();
  }

  private getDefaultZoomForCurrentView(): number {
    if (this.inspecting) return 1.0;
    const isEntryOrOverview = this.overviewActive || this.currentSector === 0;
    return computeDefaultZoomScale(this.viewportWidth, this.viewportHeight, isEntryOrOverview);
  }

  public getZoomScale(): number {
    return this.zoomScale;
  }

  public setViewportSize(width: number, height: number): void {
    const wasCustom = this.hasCustomView();
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    if (!wasCustom) {
      const nextDefault = this.getDefaultZoomForCurrentView();
      this.zoomScaleTarget = nextDefault;
      if (!this.warpActive) {
        this.zoomScale = nextDefault;
      }
    }
    this.recomputeFramingTarget();
    this.applyViewOffset();
  }

  public setPanelOpen(open: boolean): void {
    this.panelOpen = open;
    this.recomputeFramingTarget();
  }

  private recomputeFramingTarget(): void {
    if (this.panelOpen && this.viewportWidth >= 900) {
      this.targetShiftPx = Math.min(210, this.viewportWidth * 0.145);
    } else {
      this.targetShiftPx = 0;
    }
  }

  private applyViewOffset(): void {
    if (Math.abs(this.currentShiftPx) < 0.5) {
      this.camera.clearViewOffset();
    } else {
      this.camera.setViewOffset(
        this.viewportWidth,
        this.viewportHeight,
        this.currentShiftPx,
        0,
        this.viewportWidth,
        this.viewportHeight
      );
    }
    this.camera.updateProjectionMatrix();
  }

  public setPointerNormalized(nx: number, ny: number): void {
    this.pointerTargetX = THREE.MathUtils.clamp(nx, -1, 1);
    this.pointerTargetY = THREE.MathUtils.clamp(ny, -1, 1);
  }

  public notifyUserActivity(): void {
    this.idleOrbitState = resetIdleOrbitTimer(this.idleOrbitState);
  }

  public setIdleOrbitSuppressed(suppressed: boolean): void {
    this.idleOrbitSuppressed = suppressed;
  }

  public setIdleOrbitSpeed(speed: number): void {
    this.idleOrbitSpeedMultiplier = THREE.MathUtils.clamp(speed, 0.0, 2.0);
  }

  public setBaseFov(fov: number): void {
    const clamped = THREE.MathUtils.clamp(Number.isFinite(fov) ? fov : BASE_FOV, 38, 72);
    this.baseFov = clamped;
    this.currentFov = clamped;
    this.camera.fov = clamped;
    this.camera.updateProjectionMatrix();
  }

  /**
   * Full 360° 3D orbital rotation around the active focal anchor (or Parsa's Central Core)
   * with natural non-inverted horizontal & vertical direct manipulation.
   */
  public addDragOrbit(deltaX: number, deltaY: number, speedMultiplier = 1.0): void {
    this.notifyUserActivity();
    if (this.inspecting) {
      this.scratchOffset.subVectors(this.inspectCamGoal, this.inspectLookGoal);
    } else {
      this.scratchOffset.subVectors(this.baseCam, this.baseLook);
    }
    this.scratchSpherical.setFromVector3(this.scratchOffset);

    const { nextYawTarget, nextPitchTarget } = computeOrbitDragStep({
      deltaX,
      deltaY,
      basePhi: this.scratchSpherical.phi,
      currentYawTarget: this.dragYawTarget,
      currentPitchTarget: this.dragPitchTarget,
      viewportWidth: this.viewportWidth,
      viewportHeight: this.viewportHeight,
      speedMultiplier,
    });

    this.dragYawTarget = nextYawTarget;
    this.dragPitchTarget = nextPitchTarget;
  }

  /**
   * 3D spatial pan (Right-drag / Shift+drag / 2-finger drag) in camera local plane.
   */
  public addPan(deltaX: number, deltaY: number): void {
    this.notifyUserActivity();
    this.warpActive = false;
    this.camera.getWorldDirection(this.scratchForward);
    this.scratchRight.crossVectors(this.scratchForward, this.scratchUp).normalize();
    this.scratchCamUp.crossVectors(this.scratchRight, this.scratchForward).normalize();

    const scale = 0.036 * this.zoomScale;
    this.freeOffsetTarget.addScaledVector(this.scratchRight, -deltaX * scale);
    this.freeOffsetTarget.addScaledVector(this.scratchCamUp, deltaY * scale);
    this.clampFreeOffset();
  }

  /**
   * Smooth 3D dolly zoom in/out (positive zooms out, negative zooms in).
   */
  public addZoom(delta: number): void {
    this.notifyUserActivity();
    this.zoomScaleTarget = computeNextZoomScale(this.zoomScaleTarget, delta);
  }

  /**
   * Fly directly along the camera forward axis (used by Free 3D Move wheel).
   */
  public dollyForward(distance: number): void {
    this.notifyUserActivity();
    this.warpActive = false;
    this.camera.getWorldDirection(this.scratchForward);
    this.freeOffsetTarget.addScaledVector(this.scratchForward, distance);
    this.clampFreeOffset();
  }

  /**
   * Continuous 3D movement input from WASD/QE keys or on-screen 3D pad.
   */
  public setMoveInput(forward: number, right: number, up: number, boost = false): void {
    if (forward !== 0 || right !== 0 || up !== 0) {
      this.notifyUserActivity();
    }
    this.moveForward = forward;
    this.moveRight = right;
    this.moveUp = up;
    this.moveBoost = boost;
  }

  private clampFreeOffset(): void {
    // Generous orbital bubble centered around Parsa Vakili Core (0, 0, 0)
    const clamped = clampFreeOffsetCoords(
      this.freeOffsetTarget.x,
      this.freeOffsetTarget.y,
      this.freeOffsetTarget.z
    );
    this.freeOffsetTarget.set(clamped.x, clamped.y, clamped.z);
  }

  /**
   * Starts a smooth curved 3D orbital arc transition that gracefully clears the central core.
   */
  private startOrbitalTransition(
    targetCam: [number, number, number],
    targetLook: [number, number, number]
  ): void {
    this.fromCam.copy(this.camera.position);
    this.fromLook.copy(this.baseLook).add(this.freeOffset);
    this.baseCam.set(targetCam[0], targetCam[1], targetCam[2]);
    this.baseLook.set(targetLook[0], targetLook[1], targetLook[2]);

    const targetDefaultZoom = this.getDefaultZoomForCurrentView();
    this.scratchOffset.subVectors(this.baseCam, this.baseLook).multiplyScalar(targetDefaultZoom);
    this.toCam.copy(this.baseLook).add(this.scratchOffset);
    this.toLook.copy(this.baseLook);

    // Compute a safe outward-curving quadratic control point so transitions orbit around
    // the Central Core smoothly instead of clipping straight through (0, 0, 0).
    this.midCam.copy(this.fromCam).add(this.toCam).multiplyScalar(0.5);
    const radialXZ = Math.hypot(this.midCam.x, this.midCam.z);
    const minOrbitRadius = 38;
    if (radialXZ < minOrbitRadius && this.fromCam.distanceTo(this.toCam) > 12) {
      const pushDirX = radialXZ > 0.5 ? this.midCam.x / radialXZ : 0;
      const pushDirZ = radialXZ > 0.5 ? this.midCam.z / radialXZ : 1;
      this.midCam.x = pushDirX * minOrbitRadius;
      this.midCam.z = pushDirZ * minOrbitRadius;
      this.midCam.y = Math.max(this.midCam.y, 12);
    }

    this.dragYawTarget = 0;
    this.dragPitchTarget = 0;
    this.dragYaw = 0;
    this.dragPitch = 0;
    this.idleOrbitState = { idleSeconds: 0, blend: 0, yaw: 0 };
    this.zoomScaleTarget = targetDefaultZoom;
    this.zoomScale = targetDefaultZoom;
    this.freeOffsetTarget.set(0, 0, 0);
    this.freeOffset.set(0, 0, 0);

    if (this.fromCam.distanceTo(this.toCam) < 0.5) {
      this.warpActive = false;
      return;
    }

    this.warpElapsed = 0;
    this.warpActive = true;
  }

  public showOverview(): void {
    this.inspecting = false;
    this.inspectTargetMeta = null;
    this.overviewActive = true;
    this.currentSector = 0;
    this.targetProgress = 0;
    this.startOrbitalTransition(OVERVIEW_VIEW.cameraPos, OVERVIEW_VIEW.lookAtPos);
  }

  public resetView(): void {
    this.inspecting = false;
    this.inspectTargetMeta = null;
    this.overviewActive = false;
    const wp = getSectorWaypointAtTime(this.currentSector, this.lastOrbitTime);
    this.startOrbitalTransition(wp.cameraPos, wp.lookAtPos);
  }

  public getCurrentSector(): SectorIndex {
    return this.currentSector;
  }

  public stepSector(direction: -1 | 1): SectorIndex {
    const next = Math.max(0, Math.min(5, this.currentSector + direction)) as SectorIndex;
    this.warpToSector(next);
    return next;
  }

  public warpToSector(sector: SectorIndex): void {
    const wp = getSectorWaypointAtTime(sector, this.lastOrbitTime);
    this.currentSector = sector;
    this.overviewActive = false;
    this.inspecting = false;
    this.inspectTargetMeta = null;
    this.targetProgress = wp.t;
    this.startOrbitalTransition(wp.cameraPos, wp.lookAtPos);
  }

  public inspectArtifact(meta: ArtifactMeta): void {
    this.warpActive = false;
    this.overviewActive = false;
    this.inspecting = true;
    this.inspectTargetMeta = meta;
    this.currentSector = meta.sector;
    this.dragYawTarget = 0;
    this.dragPitchTarget = 0;
    this.zoomScaleTarget = 1.0;
    this.freeOffsetTarget.set(0, 0, 0);

    const [ax, ay, az] = meta.worldPosition;
    const baseSectorYaw = getSectorWaypoint(meta.sector).facingYaw;
    const liveSectorYaw = getSectorWaypointAtTime(meta.sector, this.lastOrbitTime).facingYaw;
    const baseOffset = meta.inspectOffset ?? [0, 1.5, 10.5];
    const offset =
      meta.sector > 0
        ? rotateOffsetY(baseOffset, liveSectorYaw - baseSectorYaw)
        : baseOffset;
    this.inspectLookGoal.set(ax, ay, az);
    this.inspectCamGoal.set(ax + offset[0], ay + offset[1], az + offset[2]);
  }

  public syncInspectWorldPosition(worldPos: THREE.Vector3, orbitTime: number): void {
    if (!this.inspecting || !this.inspectTargetMeta) return;
    const meta = this.inspectTargetMeta;
    const baseSectorYaw = getSectorWaypoint(meta.sector).facingYaw;
    const liveSectorYaw = getSectorWaypointAtTime(meta.sector, orbitTime).facingYaw;
    const baseOffset = meta.inspectOffset ?? [0, 1.5, 10.5];
    const offset =
      meta.sector > 0
        ? rotateOffsetY(baseOffset, liveSectorYaw - baseSectorYaw)
        : baseOffset;
    this.inspectLookGoal.copy(worldPos);
    this.inspectCamGoal.set(
      worldPos.x + offset[0],
      worldPos.y + offset[1],
      worldPos.z + offset[2]
    );
  }

  public exitInspection(): void {
    if (!this.inspecting) return;
    this.inspecting = false;
    this.inspectTargetMeta = null;
    const wp = getSectorWaypointAtTime(this.currentSector, this.lastOrbitTime);
    this.startOrbitalTransition(wp.cameraPos, wp.lookAtPos);
  }

  public isWarping(): boolean {
    return this.warpActive;
  }

  public hasCustomView(): boolean {
    const defaultZoom = this.getDefaultZoomForCurrentView();
    return (
      this.inspecting ||
      this.overviewActive ||
      Math.abs(this.dragYawTarget) > 0.03 ||
      Math.abs(this.dragPitchTarget) > 0.03 ||
      Math.abs(this.zoomScaleTarget - defaultZoom) > 0.04 ||
      this.freeOffsetTarget.lengthSq() > 0.08
    );
  }

  private getClosestSectorToPosition(
    pos: THREE.Vector3,
    orbitTime: number
  ): SectorIndex {
    let bestId: SectorIndex = this.currentSector;
    let bestDistSq = Infinity;
    for (let i = 0; i < SECTOR_WAYPOINTS.length; i++) {
      const wp = getSectorWaypointAtTime(SECTOR_WAYPOINTS[i].id, orbitTime);
      const dx = pos.x - wp.anchorPos[0];
      const dy = pos.y - wp.anchorPos[1];
      const dz = pos.z - wp.anchorPos[2];
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestId = wp.id;
      }
    }
    return bestId;
  }

  public update(dt: number, orbitTime = this.lastOrbitTime): CameraRigTelemetry {
    const safeDt = Math.min(dt, 0.05);
    this.lastOrbitTime = orbitTime;

    // Continuously track moving orbital sectors so camera frames never lag behind revolving planets
    if (!this.overviewActive && !this.inspecting && this.currentSector > 0) {
      const liveWp = getSectorWaypointAtTime(this.currentSector, orbitTime);
      this.baseCam.set(liveWp.cameraPos[0], liveWp.cameraPos[1], liveWp.cameraPos[2]);
      this.baseLook.set(liveWp.lookAtPos[0], liveWp.lookAtPos[1], liveWp.lookAtPos[2]);
      if (this.warpActive) {
        const targetDefaultZoom = this.getDefaultZoomForCurrentView();
        this.scratchOffset
          .subVectors(this.baseCam, this.baseLook)
          .multiplyScalar(targetDefaultZoom);
        this.toCam.copy(this.baseLook).add(this.scratchOffset);
        this.toLook.copy(this.baseLook);
      }
    }

    // Apply continuous 3D flight input (WASD / Q / E / On-screen 3D Pad)
    let freeFlySpeedMag = 0;
    if (this.moveForward !== 0 || this.moveRight !== 0 || this.moveUp !== 0) {
      this.warpActive = false;
      const speed = (this.moveBoost ? FLY_SPEED_BOOST : FLY_SPEED_BASE) * safeDt;

      this.camera.getWorldDirection(this.scratchForward);
      this.scratchRight.crossVectors(this.scratchForward, this.scratchUp).normalize();

      if (this.moveForward !== 0) {
        this.freeOffsetTarget.addScaledVector(this.scratchForward, this.moveForward * speed);
      }
      if (this.moveRight !== 0) {
        this.freeOffsetTarget.addScaledVector(this.scratchRight, this.moveRight * speed);
      }
      if (this.moveUp !== 0) {
        this.freeOffsetTarget.y += this.moveUp * speed;
      }
      this.clampFreeOffset();
      freeFlySpeedMag = this.moveBoost ? 1.4 : 0.75;
    }

    // Smooth pointer parallax, 360° orbit, zoom, and 3D translation
    this.pointerX = THREE.MathUtils.damp(this.pointerX, this.pointerTargetX, 5.0, safeDt);
    this.pointerY = THREE.MathUtils.damp(this.pointerY, this.pointerTargetY, 5.0, safeDt);
    this.dragYaw = THREE.MathUtils.damp(this.dragYaw, this.dragYawTarget, 9.5, safeDt);
    this.dragPitch = THREE.MathUtils.damp(this.dragPitch, this.dragPitchTarget, 9.5, safeDt);
    this.zoomScale = THREE.MathUtils.damp(this.zoomScale, this.zoomScaleTarget, 8.5, safeDt);

    const freeLerp = 1 - Math.exp(-9.0 * safeDt);
    this.freeOffset.lerp(this.freeOffsetTarget, freeLerp);
    this.currentProgress = THREE.MathUtils.damp(
      this.currentProgress,
      this.targetProgress,
      6.0,
      safeDt
    );

    // Smooth asymmetric viewport framing shift when panel opens/closes
    const prevShift = this.currentShiftPx;
    this.currentShiftPx = THREE.MathUtils.damp(
      this.currentShiftPx,
      this.targetShiftPx,
      6.5,
      safeDt
    );
    if (Math.abs(this.currentShiftPx - prevShift) > 0.25) {
      this.applyViewOffset();
    }

    let instantWarpVel = freeFlySpeedMag;
    let targetFov = this.baseFov + freeFlySpeedMag * 2.5;

    const orbitSuppressed =
      this.idleOrbitSuppressed ||
      this.inspecting ||
      this.warpActive ||
      this.moveForward !== 0 ||
      this.moveRight !== 0 ||
      this.moveUp !== 0;

    this.idleOrbitState = stepIdleOrbitState(this.idleOrbitState, {
      dt: safeDt,
      suppressed: orbitSuppressed,
      speedMultiplier: this.idleOrbitSpeedMultiplier,
    });

    if (this.inspecting) {
      this.scratchLook.copy(this.inspectLookGoal).add(this.freeOffset);
      this.scratchOffset.subVectors(this.inspectCamGoal, this.inspectLookGoal);
      this.scratchSpherical.setFromVector3(this.scratchOffset);
      this.scratchSpherical.radius *= this.zoomScale;
      this.scratchSpherical.theta += this.dragYaw;
      this.scratchSpherical.phi = THREE.MathUtils.clamp(
        this.scratchSpherical.phi + this.dragPitch,
        MIN_ORBIT_PHI,
        MAX_ORBIT_PHI
      );
      this.scratchOffset.setFromSpherical(this.scratchSpherical);
      this.scratchPos.copy(this.scratchLook).add(this.scratchOffset);

      this.camera.position.lerp(this.scratchPos, 1 - Math.exp(-8.5 * safeDt));
      this.scratchLookMatrix.lookAt(this.camera.position, this.scratchLook, this.scratchUp);
      this.scratchTargetQuat.setFromRotationMatrix(this.scratchLookMatrix);
      this.camera.quaternion.slerp(this.scratchTargetQuat, 1 - Math.exp(-10.0 * safeDt));
    } else if (this.warpActive) {
      // Smooth curved 3D quadratic Bezier orbital glide around the Central Core
      this.warpElapsed += safeDt;
      const u = Math.min(1, this.warpElapsed / TRANSITION_DURATION_SEC);
      const eased = u * u * u * (u * (u * 6 - 15) + 10);

      this.scratchQ1.lerpVectors(this.fromCam, this.midCam, eased);
      this.scratchQ2.lerpVectors(this.midCam, this.toCam, eased);
      this.scratchPos.lerpVectors(this.scratchQ1, this.scratchQ2, eased);
      this.scratchLook.lerpVectors(this.fromLook, this.toLook, eased);

      const bell = Math.sin(u * Math.PI);
      instantWarpVel = bell * MAX_WARP_VELOCITY;
      targetFov = this.baseFov + (WARP_PEAK_FOV - BASE_FOV) * Math.pow(bell, 1.4);

      this.camera.position.copy(this.scratchPos);
      this.scratchLookMatrix.lookAt(this.camera.position, this.scratchLook, this.scratchUp);
      this.scratchTargetQuat.setFromRotationMatrix(this.scratchLookMatrix);
      this.camera.quaternion.slerp(this.scratchTargetQuat, 1 - Math.exp(-12.0 * safeDt));

      if (u >= 1) {
        this.warpActive = false;
      }
    } else {
      // Resting / Orbiting / Free-Flying cleanly around active focal anchor (or Parsa's Core!)
      this.scratchOffset.subVectors(this.baseCam, this.baseLook);
      this.scratchSpherical.setFromVector3(this.scratchOffset);
      this.scratchSpherical.radius *= this.zoomScale;
      this.scratchSpherical.theta += this.dragYaw + this.idleOrbitState.yaw;
      this.scratchSpherical.phi = THREE.MathUtils.clamp(
        this.scratchSpherical.phi + this.dragPitch,
        MIN_ORBIT_PHI,
        MAX_ORBIT_PHI
      );
      this.scratchOffset.setFromSpherical(this.scratchSpherical);

      this.scratchLook.copy(this.baseLook).add(this.freeOffset);
      this.scratchPos.copy(this.scratchLook).add(this.scratchOffset);

      // Gentle living parallax when resting
      this.camera.getWorldDirection(this.scratchForward);
      this.scratchRight.crossVectors(this.scratchForward, this.scratchUp).normalize();
      const parallaxAmp = this.hasCustomView() ? 0.12 : 0.75;
      this.scratchPos.addScaledVector(this.scratchRight, this.pointerX * parallaxAmp);
      this.scratchPos.y += this.pointerY * (parallaxAmp * 0.35);

      const desiredBank = THREE.MathUtils.clamp(-this.pointerX * 0.015, -0.03, 0.03);
      this.bankAngle = THREE.MathUtils.damp(this.bankAngle, desiredBank, 5.0, safeDt);

      this.camera.position.lerp(this.scratchPos, 1 - Math.exp(-10.0 * safeDt));
      this.scratchLookMatrix.lookAt(this.camera.position, this.scratchLook, this.scratchUp);
      this.scratchTargetQuat.setFromRotationMatrix(this.scratchLookMatrix);
      this.scratchRollQuat.setFromAxisAngle(this.scratchForwardAxis, this.bankAngle);
      this.scratchTargetQuat.multiply(this.scratchRollQuat);

      this.camera.quaternion.slerp(this.scratchTargetQuat, 1 - Math.exp(-11.0 * safeDt));
    }

    // Smooth velocity & FOV update
    this.smoothedVelocity = THREE.MathUtils.damp(
      this.smoothedVelocity,
      instantWarpVel,
      7.0,
      safeDt
    );
    const nextFov = THREE.MathUtils.damp(this.currentFov, targetFov, 8.0, safeDt);
    if (Math.abs(nextFov - this.currentFov) > 0.02) {
      this.currentFov = nextFov;
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    const activeSector: SectorIndex =
      this.warpActive || this.overviewActive
        ? this.currentSector
        : this.freeOffset.lengthSq() > 25
          ? this.getClosestSectorToPosition(this.scratchLook, orbitTime)
          : this.currentSector;

    return {
      progress: this.currentProgress,
      targetProgress: this.targetProgress,
      warpVelocity: this.smoothedVelocity,
      isWarping: this.warpActive,
      activeSector,
      position: this.camera.position,
      hasCustomView: this.hasCustomView(),
      zoomScale: this.zoomScale,
      idleOrbitActive: isIdleOrbitActive(this.idleOrbitState),
      orbitYaw: this.dragYaw + this.idleOrbitState.yaw,
      orbitPitch: this.dragPitch,
    };
  }

  public dispose(): void {
    this.camera.clearViewOffset();
  }
}
