import { computePinchZoomDelta } from './cameraZoom';

/**
 * Polar angle (phi) bounds in radians from the +Y zenith:
 * - MIN_ORBIT_PHI (~14° from top-down): avoids gimbal lock directly overhead.
 * - MAX_ORBIT_PHI (~84°, just above horizon): prevents flipping upside-down underneath
 *   the orbital plane where horizontal drag would feel reversed and disorienting.
 */
export const MIN_ORBIT_PHI = 0.24;
export const MAX_ORBIT_PHI = 1.46;

export interface OrbitDragInput {
  deltaX: number;
  deltaY: number;
  basePhi: number;
  currentYawTarget: number;
  currentPitchTarget: number;
  viewportWidth: number;
  viewportHeight: number;
  /** Optional sensitivity multiplier (default 1.0). */
  speedMultiplier?: number;
}

export interface OrbitDragResult {
  nextYawTarget: number;
  nextPitchTarget: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Computes intuitive, non-inverted 3D orbital drag rotation matching standard
 * direct-manipulation 3D viewers (Three.js OrbitControls, Sketchfab, Google Maps 3D):
 * - Dragging RIGHT (deltaX > 0) decreases theta so the front of the 3D scene moves RIGHT.
 * - Dragging DOWN (deltaY > 0) decreases phi (tilts camera higher) so the 3D scene moves DOWN
 *   with your finger instead of moving backwards.
 * - Clamps pitch directly against basePhi so dragging back never hits a laggy dead zone.
 */
export function computeOrbitDragStep(input: OrbitDragInput): OrbitDragResult {
  const dx = Number.isFinite(input.deltaX) ? input.deltaX : 0;
  const dy = Number.isFinite(input.deltaY) ? input.deltaY : 0;
  const minDim = Math.max(
    360,
    Math.min(
      Number.isFinite(input.viewportWidth) && input.viewportWidth > 0 ? input.viewportWidth : 1280,
      Number.isFinite(input.viewportHeight) && input.viewportHeight > 0 ? input.viewportHeight : 720
    )
  );
  const mult = Number.isFinite(input.speedMultiplier) ? (input.speedMultiplier as number) : 1.0;

  // One full swipe across the short viewport edge rotates ~165° horizontally and ~115° vertically
  const yawSpeed = (Math.PI * 0.92 * mult) / minDim;
  const pitchSpeed = (Math.PI * 0.64 * mult) / minDim;

  const nextYawTarget = input.currentYawTarget - dx * yawSpeed;

  const safeBasePhi = Number.isFinite(input.basePhi) ? input.basePhi : 1.1;
  const minPitchOffset = MIN_ORBIT_PHI - safeBasePhi;
  const maxPitchOffset = MAX_ORBIT_PHI - safeBasePhi;
  const rawPitchTarget = input.currentPitchTarget - dy * pitchSpeed;
  const nextPitchTarget = clamp(rawPitchTarget, minPitchOffset, maxPitchOffset);

  return { nextYawTarget, nextPitchTarget };
}

export interface TwoFingerGestureInput {
  prevDist: number;
  nextDist: number;
  midDx: number;
  midDy: number;
}

export interface TwoFingerGestureResult {
  zoomDelta: number;
  panDx: number;
  panDy: number;
}

/**
 * Separates 2-finger pinch-to-zoom from 2-finger pan so pinching zooms cleanly
 * without sliding the orbit off-center, and parallel 2-finger dragging pans
 * smoothly without accidental zoom jitter.
 */
export function resolveTwoFingerGesture(input: TwoFingerGestureInput): TwoFingerGestureResult {
  const distChange = Math.abs(input.nextDist - input.prevDist);
  const midMove = Math.hypot(input.midDx, input.midDy);

  const rawZoom = computePinchZoomDelta(input.prevDist, input.nextDist);

  // Dominant pinch gesture: prioritize smooth zoom and suppress accidental drift
  if (distChange > 2.5 && distChange >= midMove * 0.75) {
    return {
      zoomDelta: rawZoom,
      panDx: input.midDx * 0.18,
      panDy: input.midDy * 0.18,
    };
  }

  // Dominant parallel 2-finger drag: smooth 1:1 pan without micro-zoom jitter
  if (midMove > 2.0 && midMove > distChange * 1.4) {
    return {
      zoomDelta: 0,
      panDx: input.midDx,
      panDy: input.midDy,
    };
  }

  // Balanced combined move
  return {
    zoomDelta: rawZoom * 0.85,
    panDx: input.midDx * 0.7,
    panDy: input.midDy * 0.7,
  };
}
