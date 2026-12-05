import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_FOG_DENSITY,
  FREE_OFFSET_BOUNDS,
  MAX_ZOOM_SCALE,
  MIN_ZOOM_OUT_FOG_DENSITY,
  MIN_ZOOM_SCALE,
  clampFreeOffsetCoords,
  computeFogDensityForZoom,
  computeNextZoomScale,
  computePinchZoomDelta,
} from './cameraZoom';

test('computeNextZoomScale allows deep zoom-out far beyond legacy 2.8 limit up to MAX_ZOOM_SCALE', () => {
  let zoom = 1.0;
  for (let i = 0; i < 12; i++) {
    zoom = computeNextZoomScale(zoom, 0.35);
  }
  assert.equal(zoom, MAX_ZOOM_SCALE);
  assert.ok(MAX_ZOOM_SCALE >= 7.0);
});

test('computeNextZoomScale clamps zoom-in at MIN_ZOOM_SCALE and guards extreme deltas', () => {
  assert.equal(computeNextZoomScale(0.4, -0.9), MIN_ZOOM_SCALE);
  assert.equal(computeNextZoomScale(1.0, 50), 2.2);
  assert.equal(computeNextZoomScale(1.0, Number.NaN), 1.0);
});

test('computePinchZoomDelta maps pinch-in to positive zoom-out delta and ignores tiny distances', () => {
  const zoomOutDelta = computePinchZoomDelta(200, 120);
  assert.ok(zoomOutDelta > 0.5, `expected strong zoom-out delta, got ${zoomOutDelta}`);

  const zoomInDelta = computePinchZoomDelta(120, 200);
  assert.ok(zoomInDelta < -0.5, `expected strong zoom-in delta, got ${zoomInDelta}`);

  assert.equal(computePinchZoomDelta(5, 10), 0);
});

test('computeFogDensityForZoom lowers fog smoothly at deep zoom-out', () => {
  assert.equal(computeFogDensityForZoom(1.0), BASE_FOG_DENSITY);
  assert.equal(computeFogDensityForZoom(MAX_ZOOM_SCALE), MIN_ZOOM_OUT_FOG_DENSITY);

  const midFog = computeFogDensityForZoom(4.0);
  assert.ok(midFog < BASE_FOG_DENSITY && midFog > MIN_ZOOM_OUT_FOG_DENSITY);
});

test('clampFreeOffsetCoords keeps free-fly translation inside expanded cosmic bounds', () => {
  const clamped = clampFreeOffsetCoords(500, -300, -400);
  assert.deepEqual(clamped, {
    x: FREE_OFFSET_BOUNDS.maxX,
    y: FREE_OFFSET_BOUNDS.minY,
    z: FREE_OFFSET_BOUNDS.minZ,
  });
});
