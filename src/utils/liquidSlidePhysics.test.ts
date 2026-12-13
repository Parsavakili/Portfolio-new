import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialLiquidSlideState,
  measureBoxInContainer,
  stepLiquidSlide,
} from './liquidSlidePhysics.ts';

describe('liquidSlidePhysics', () => {
  it('measures element boxes relative to scrolling containers consistently', () => {
    const box = measureBoxInContainer(
      { left: 260, top: 44, width: 96, height: 34 },
      { left: 100, top: 40 },
      24,
      0
    );
    assert.deepEqual(box, { x: 184, y: 4, width: 96, height: 34 });
  });

  it('stretches horizontally while gliding across tabs and settles cleanly on target', () => {
    let state = createInitialLiquidSlideState({
      x: 10,
      y: 4,
      width: 80,
      height: 32,
    });
    const target = { x: 240, y: 4, width: 110, height: 32 };

    let peakScaleX = 1;
    let peakEnergy = 0;

    for (let i = 0; i < 180; i++) {
      state = stepLiquidSlide(state, target, 16.67, 'x');
      if (state.scaleX > peakScaleX) peakScaleX = state.scaleX;
      if (state.energy > peakEnergy) peakEnergy = state.energy;
      if (state.isSettled) break;
    }

    assert.ok(peakScaleX > 1.08, `Expected visible liquid stretch, got ${peakScaleX}`);
    assert.ok(peakEnergy > 0.3, `Expected visible glide energy, got ${peakEnergy}`);
    assert.equal(state.isSettled, true);
    assert.equal(state.x, target.x);
    assert.equal(state.width, target.width);
    assert.equal(state.scaleX, 1);
    assert.equal(state.scaleY, 1);
    assert.equal(state.skewX, 0);
  });

  it('stretches vertically on y-axis steppers and clamps large frame gaps safely', () => {
    let state = createInitialLiquidSlideState({
      x: 4,
      y: 12,
      width: 14,
      height: 14,
    });
    const target = { x: 4, y: 120, width: 14, height: 14 };

    state = stepLiquidSlide(state, target, 250, 'y');
    assert.equal(state.isSettled, false);
    assert.ok(state.scaleY > 1.0);
    assert.ok(state.scaleX < 1.0);
    assert.ok(Number.isFinite(state.y));
  });
});
