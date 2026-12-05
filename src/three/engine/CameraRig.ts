import * as THREE from 'three';
import type { ArtifactMeta, SectorIndex } from '../../store/useSpaceStore';
import { createFlightCurves, getNearestSector, getSectorWaypoint } from './flightPath';

export interface CameraRigTelemetry {
  progress: number;
  targetProgress: number;
  warpVelocity: number;
  isWarping: boolean;
  activeSector: SectorIndex;
  position: THREE.Vector3;
  hasCustomView: boolean;
}

const BASE_FOV = 54;
const WARP_PEAK_FOV = 66;
const WARP_DURATION_SEC = 0.85;
const MAX_WARP_VELOCITY = 2.8;

export class CameraRig {
  public readonly camera: THREE.PerspectiveCamera;

  private readonly cameraCurve: THREE.CatmullRomCurve3;
  private readonly lookAtCurve: THREE.CatmullRomCurve3;

  // Spline flight state
  private currentSector: SectorIndex = 0;
  private currentProgress = 0;
  private targetProgress = 0;
  private smoothedVelocity = 0;
  private bankAngle = 0;
  private currentFov = BASE_FOV;

  // Comfortable Sector Warp Jump state
  private warpActive = false;
  private warpElapsed = 0;
  private warpStartProgress = 0;
  private warpEndProgress = 0;

  // Subtle pointer parallax
  private pointerTargetX = 0;
  private pointerTargetY = 0;
  private pointerX = 0;
  private pointerY = 0;

  // Effortless Drag-to-Orbit around current anchor (works anytime without locking scroll!)
  private dragYawTarget = 0;
  private dragPitchTarget = 0;
  private dragYaw = 0;
  private dragPitch = 0;

  // Artifact Inspection focus state
  private inspecting = false;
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
  private readonly scratchTangent = new THREE.Vector3();
  private readonly scratchNextTangent = new THREE.Vector3();
  private readonly scratchRight = new THREE.Vector3();
  private readonly scratchUp = new THREE.Vector3(0, 1, 0);
  private readonly scratchLookMatrix = new THREE.Matrix4();
  private readonly scratchTargetQuat = new THREE.Quaternion();
  private readonly scratchRollQuat = new THREE.Quaternion();
  private readonly scratchForwardAxis = new THREE.Vector3(0, 0, 1);
  private readonly scratchSpherical = new THREE.Spherical();

  constructor(
    _domElement: HTMLElement,
    width: number,
    height: number,
    initialPanelOpen: boolean
  ) {
    const curves = createFlightCurves();
    this.cameraCurve = curves.cameraCurve;
    this.lookAtCurve = curves.lookAtCurve;

    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    this.panelOpen = initialPanelOpen;

    this.camera = new THREE.PerspectiveCamera(
      BASE_FOV,
      this.viewportWidth / this.viewportHeight,
      0.1,
      1200
    );

    const startWp = getSectorWaypoint(0);
    this.camera.position.set(
      startWp.cameraPos[0],
      startWp.cameraPos[1],
      startWp.cameraPos[2]
    );
    this.camera.lookAt(
      startWp.lookAtPos[0],
      startWp.lookAtPos[1],
      startWp.lookAtPos[2]
    );

    this.recomputeFramingTarget();
    this.currentShiftPx = this.targetShiftPx;
    this.applyViewOffset();
  }

  public setViewportSize(width: number, height: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    this.camera.aspect = this.viewportWidth / this.viewportHeight;
    this.recomputeFramingTarget();
    this.applyViewOffset();
  }

  public setPanelOpen(open: boolean): void {
    this.panelOpen = open;
    this.recomputeFramingTarget();
  }

  private recomputeFramingTarget(): void {
    // Shift 3D center smoothly left when the right-side info panel is open on desktop
    // so 3D hardware sits cleanly centered in the unobstructed left stage.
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
      // Positive X view-offset shifts the rendered subject toward the left side of the viewport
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

  /**
   * Effortless drag-to-rotate around the active sector or inspected artifact.
   */
  public addDragOrbit(deltaX: number, deltaY: number): void {
    this.dragYawTarget = THREE.MathUtils.clamp(
      this.dragYawTarget - deltaX * 0.0055,
      -1.35,
      1.35
    );
    this.dragPitchTarget = THREE.MathUtils.clamp(
      this.dragPitchTarget + deltaY * 0.0042,
      -0.62,
      0.62
    );
  }

  public resetView(): void {
    this.inspecting = false;
    this.dragYawTarget = 0;
    this.dragPitchTarget = 0;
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
    const wp = getSectorWaypoint(sector);
    this.currentSector = sector;
    this.inspecting = false;
    this.dragYawTarget = 0;
    this.dragPitchTarget = 0;

    const delta = Math.abs(wp.t - this.currentProgress);
    if (delta < 0.004) {
      this.targetProgress = wp.t;
      this.warpActive = false;
      return;
    }

    this.warpStartProgress = this.currentProgress;
    this.warpEndProgress = wp.t;
    this.targetProgress = wp.t;
    this.warpElapsed = 0;
    this.warpActive = true;
  }

  public inspectArtifact(meta: ArtifactMeta): void {
    this.warpActive = false;
    this.inspecting = true;
    this.dragYawTarget = 0;
    this.dragPitchTarget = 0;

    const [ax, ay, az] = meta.worldPosition;
    const offset = meta.inspectOffset ?? [0, 1.3, 9.5];
    this.inspectLookGoal.set(ax, ay, az);
    this.inspectCamGoal.set(ax + offset[0], ay + offset[1], az + offset[2]);
  }

  public exitInspection(): void {
    if (!this.inspecting) return;
    this.inspecting = false;
    this.dragYawTarget = 0;
    this.dragPitchTarget = 0;
  }

  public isWarping(): boolean {
    return this.warpActive;
  }

  public hasCustomView(): boolean {
    return (
      this.inspecting ||
      Math.abs(this.dragYawTarget) > 0.03 ||
      Math.abs(this.dragPitchTarget) > 0.03
    );
  }

  public update(dt: number): CameraRigTelemetry {
    const safeDt = Math.min(dt, 0.05);

    // Smooth pointer parallax & drag-orbit angles
    this.pointerX = THREE.MathUtils.damp(this.pointerX, this.pointerTargetX, 5.0, safeDt);
    this.pointerY = THREE.MathUtils.damp(this.pointerY, this.pointerTargetY, 5.0, safeDt);
    this.dragYaw = THREE.MathUtils.damp(this.dragYaw, this.dragYawTarget, 7.5, safeDt);
    this.dragPitch = THREE.MathUtils.damp(this.dragPitch, this.dragPitchTarget, 7.5, safeDt);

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

    let instantWarpVel = 0;
    let targetFov = BASE_FOV;

    if (this.inspecting) {
      // Orbit smoothly around the inspected artifact using dragYaw / dragPitch
      this.scratchOffset.subVectors(this.inspectCamGoal, this.inspectLookGoal);
      this.scratchSpherical.setFromVector3(this.scratchOffset);
      this.scratchSpherical.theta += this.dragYaw;
      this.scratchSpherical.phi = THREE.MathUtils.clamp(
        this.scratchSpherical.phi + this.dragPitch,
        0.35,
        Math.PI - 0.35
      );
      this.scratchOffset.setFromSpherical(this.scratchSpherical);
      this.scratchPos.copy(this.inspectLookGoal).add(this.scratchOffset);

      this.camera.position.lerp(this.scratchPos, 1 - Math.exp(-6.5 * safeDt));
      this.scratchLookMatrix.lookAt(
        this.camera.position,
        this.inspectLookGoal,
        this.scratchUp
      );
      this.scratchTargetQuat.setFromRotationMatrix(this.scratchLookMatrix);
      this.camera.quaternion.slerp(this.scratchTargetQuat, 1 - Math.exp(-8.5 * safeDt));
    } else {
      if (this.warpActive) {
        this.warpElapsed += safeDt;
        const u = Math.min(1, this.warpElapsed / WARP_DURATION_SEC);
        // Smooth cubic-quintic ease-in-out
        const eased = u * u * u * (u * (u * 6 - 15) + 10);
        this.currentProgress = THREE.MathUtils.lerp(
          this.warpStartProgress,
          this.warpEndProgress,
          eased
        );

        // Gentle, comfortable speed sensation (never dizzying)
        const bell = Math.sin(u * Math.PI);
        const jumpScale = THREE.MathUtils.clamp(
          Math.abs(this.warpEndProgress - this.warpStartProgress) * 2.6,
          0.45,
          1.0
        );
        instantWarpVel = bell * MAX_WARP_VELOCITY * jumpScale;
        targetFov =
          BASE_FOV + (WARP_PEAK_FOV - BASE_FOV) * Math.pow(bell, 1.4) * jumpScale;

        if (u >= 1) {
          this.warpActive = false;
          this.currentProgress = this.warpEndProgress;
          this.targetProgress = this.warpEndProgress;
        }
      } else {
        this.currentProgress = THREE.MathUtils.damp(
          this.currentProgress,
          this.targetProgress,
          6.0,
          safeDt
        );
      }

      // Sample spline positions without heap allocation (exact waypoint lock at t = 0, 0.2, ..., 1.0)
      this.cameraCurve.getPoint(this.currentProgress, this.scratchPos);
      this.lookAtCurve.getPoint(this.currentProgress, this.scratchLook);
      this.cameraCurve.getTangent(this.currentProgress, this.scratchTangent);

      // Apply effortless drag-to-orbit around the current sector anchor
      if (Math.abs(this.dragYaw) > 0.001 || Math.abs(this.dragPitch) > 0.001) {
        this.scratchOffset.subVectors(this.scratchPos, this.scratchLook);
        this.scratchSpherical.setFromVector3(this.scratchOffset);
        this.scratchSpherical.theta += this.dragYaw;
        this.scratchSpherical.phi = THREE.MathUtils.clamp(
          this.scratchSpherical.phi + this.dragPitch,
          0.45,
          Math.PI - 0.45
        );
        this.scratchOffset.setFromSpherical(this.scratchSpherical);
        this.scratchPos.copy(this.scratchLook).add(this.scratchOffset);
      }

      // Gentle banking roll during transitions (kept subtle for comfort)
      const lookAheadT = Math.min(1, this.currentProgress + 0.025);
      this.cameraCurve.getTangent(lookAheadT, this.scratchNextTangent);
      const lateralCurvature = this.scratchNextTangent.x - this.scratchTangent.x;
      const desiredBank = this.warpActive
        ? THREE.MathUtils.clamp(-lateralCurvature * 0.55, -0.09, 0.09)
        : THREE.MathUtils.clamp(-this.pointerX * 0.022, -0.04, 0.04);
      this.bankAngle = THREE.MathUtils.damp(this.bankAngle, desiredBank, 5.0, safeDt);

      // Subtle living parallax when resting on a sector
      this.scratchRight.crossVectors(this.scratchTangent, this.scratchUp).normalize();
      const parallaxAmp = this.warpActive ? 0.2 : 1.05;
      this.scratchPos.addScaledVector(this.scratchRight, this.pointerX * parallaxAmp);
      this.scratchPos.y += this.pointerY * (parallaxAmp * 0.45);

      const posAlpha = this.warpActive
        ? 1 - Math.exp(-15 * safeDt)
        : 1 - Math.exp(-8.5 * safeDt);
      this.camera.position.lerp(this.scratchPos, posAlpha);

      this.scratchLookMatrix.lookAt(
        this.camera.position,
        this.scratchLook,
        this.scratchUp
      );
      this.scratchTargetQuat.setFromRotationMatrix(this.scratchLookMatrix);
      this.scratchRollQuat.setFromAxisAngle(this.scratchForwardAxis, this.bankAngle);
      this.scratchTargetQuat.multiply(this.scratchRollQuat);

      this.camera.quaternion.slerp(this.scratchTargetQuat, 1 - Math.exp(-9.5 * safeDt));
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

    return {
      progress: this.currentProgress,
      targetProgress: this.targetProgress,
      warpVelocity: this.smoothedVelocity,
      isWarping: this.warpActive,
      activeSector: this.warpActive
        ? this.currentSector
        : getNearestSector(this.currentProgress),
      position: this.camera.position,
      hasCustomView: this.hasCustomView(),
    };
  }

  public dispose(): void {
    this.camera.clearViewOffset();
  }
}
