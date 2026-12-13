import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_SCROLL_LIQUID_STATE,
  computeScrollImpulse,
  computeScrollProgress,
  stepScrollLiquidState,
} from './scrollLiquidPhysics.ts';

describe('scrollLiquidPhysics', () => {
  it('computes clamped scroll progress safely', () => {
    assert.equal(computeScrollProgress(0, 2000, 800), 0);
    assert.equal(computeScrollProgress(600, 2000, 800), 0.5);
    assert.equal(computeScrollProgress(1500, 2000, 800), 1);
    assert.equal(computeScrollProgress(100, 500, 800), 0);
    assert.equal(computeScrollProgress(Number.NaN, 2000, 800), 0);
  });

  it('normalizes scroll impulse with sign and bounds', () => {
    assert.equal(computeScrollImpulse(0, 16), 0);
    assert.ok(computeScrollImpulse(24, 16) > 0);
    assert.ok(computeScrollImpulse(-24, 16) < 0);
    assert.equal(computeScrollImpulse(500, 16), 1);
    assert.equal(computeScrollImpulse(-500, 16), -1);
  });

  it('reacts to scroll motion and settles back to idle cleanly', () => {
    let state = INITIAL_SCROLL_LIQUID_STATE;
    state = stepScrollLiquidState(state, 0.4, 0.85, 16.6);
    assert.equal(state.isSettled, false);
    assert.ok(state.energy > 0.1);
    assert.ok(state.velocity > 0.2);
    assert.ok(state.sheenX > INITIAL_SCROLL_LIQUID_STATE.sheenX);

    // Let physics coast with zero impulse until settled
    for (let i = 0; i < 120; i++) {
      state = stepScrollLiquidState(state, 0.4, 0, 16.6);
      if (state.isSettled) break;
    }

    assert.equal(state.isSettled, true);
    assert.equal(state.velocity, 0);
    assert.equal(state.energy, 0);
    assert.equal(state.progress, 0.4);
  });
});
