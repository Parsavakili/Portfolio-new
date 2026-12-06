import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ORBIT_PHI,
  MIN_ORBIT_PHI,
  computeOrbitDragStep,
  resolveTwoFingerGesture,
} from './orbitControls';

test('dragging down decreases phi (pulls 3D scene down with finger) and dragging right decreases theta', () => {
  const res = computeOrbitDragStep({
    deltaX: 60,
    deltaY: 60,
    basePhi: 1.15,
    currentYawTarget: 0,
    currentPitchTarget: 0,
    viewportWidth: 390,
    viewportHeight: 844,
  });

  assert.ok(res.nextYawTarget < 0, `expected negative yaw delta on right drag, got ${res.nextYawTarget}`);
  assert.ok(
    res.nextPitchTarget < 0,
    `expected negative pitch delta (phi decreases) on downward drag, got ${res.nextPitchTarget}`
  );
});

test('pitch target clamps directly to [MIN_ORBIT_PHI, MAX_ORBIT_PHI] with zero overshoot deadzone', () => {
  const basePhi = 1.15;

  // Extreme downward drag -> should clamp exactly at MIN_ORBIT_PHI - basePhi
  const topClamped = computeOrbitDragStep({
    deltaX: 0,
    deltaY: 5000,
    basePhi,
    currentYawTarget: 0,
    currentPitchTarget: 0,
    viewportWidth: 390,
    viewportHeight: 844,
  });
  assert.ok(Math.abs(basePhi + topClamped.nextPitchTarget - MIN_ORBIT_PHI) < 1e-6);

  // Extreme upward drag -> should stay above orbital plane at MAX_ORBIT_PHI (never flip upside-down)
  const bottomClamped = computeOrbitDragStep({
    deltaX: 0,
    deltaY: -5000,
    basePhi,
    currentYawTarget: 0,
    currentPitchTarget: 0,
    viewportWidth: 390,
    viewportHeight: 844,
  });
  assert.ok(Math.abs(basePhi + bottomClamped.nextPitchTarget - MAX_ORBIT_PHI) < 1e-6);

  // Immediately dragging back down moves phi immediately on the very first pixel (no deadzone!)
  const immediateReturn = computeOrbitDragStep({
    deltaX: 0,
    deltaY: 20,
    basePhi,
    currentYawTarget: 0,
    currentPitchTarget: bottomClamped.nextPitchTarget,
    viewportWidth: 390,
    viewportHeight: 844,
  });
  assert.ok(immediateReturn.nextPitchTarget < bottomClamped.nextPitchTarget);
});

test('resolveTwoFingerGesture isolates pinch zoom from parallel 2-finger pan', () => {
  // Pure pinch-in (zoom out) with slight 2px hand tremor
  const pinch = resolveTwoFingerGesture({
    prevDist: 200,
    nextDist: 140,
    midDx: 2,
    midDy: -2,
  });
  assert.ok(pinch.zoomDelta > 0.35, `expected strong zoom out on pinch, got ${pinch.zoomDelta}`);
  assert.ok(Math.abs(pinch.panDx) < 0.5, `expected pan suppressed during pinch, got ${pinch.panDx}`);

  // Pure parallel 2-finger pan with tiny 1px finger spread noise
  const pan = resolveTwoFingerGesture({
    prevDist: 180,
    nextDist: 181,
    midDx: 24,
    midDy: -16,
  });
  assert.equal(pan.zoomDelta, 0);
  assert.equal(pan.panDx, 24);
  assert.equal(pan.panDy, -16);
});
