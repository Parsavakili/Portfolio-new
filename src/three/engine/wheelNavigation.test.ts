import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeWheelDelta,
  SECTOR_WHEEL_COOLDOWN_MS,
  SECTOR_WHEEL_STALE_GAP_MS,
  SECTOR_WHEEL_THRESHOLD,
  SectorWheelController,
} from './wheelNavigation';

test('normalizeWheelDelta scales DOM_DELTA_LINE and DOM_DELTA_PAGE consistently', () => {
  assert.equal(normalizeWheelDelta(45, 0), 45);
  assert.equal(normalizeWheelDelta(2, 1), 64);
  assert.equal(normalizeWheelDelta(-1, 2), -400);
  assert.equal(normalizeWheelDelta(Number.NaN, 0), 0);
});

test('SectorWheelController ignores micro jitter and horizontal trackpad swipes', () => {
  const ctrl = new SectorWheelController();

  // Horizontal swipe should not trigger vertical sector hop
  assert.equal(
    ctrl.consume({ deltaX: 120, deltaY: 12, nowMs: 100 }),
    0
  );
  // Sub-pixel jitter ignored
  assert.equal(
    ctrl.consume({ deltaX: 0, deltaY: 0.2, nowMs: 120 }),
    0
  );
  // Small delta below threshold should wait for more scroll
  assert.equal(
    ctrl.consume({ deltaX: 0, deltaY: 30, nowMs: 140 }),
    0
  );
  // Crossing threshold triggers forward hop
  assert.equal(
    ctrl.consume({ deltaX: 0, deltaY: 40, nowMs: 160 }),
    1
  );
});

test('SectorWheelController suppresses cooldown bursts and trackpad inertia tails', () => {
  const ctrl = new SectorWheelController();

  // Trigger initial sector jump at t=1000
  assert.equal(
    ctrl.consume({ deltaX: 0, deltaY: SECTOR_WHEEL_THRESHOLD + 20, nowMs: 1000 }),
    1
  );

  // Events during cooldown must not trigger another jump
  assert.equal(
    ctrl.consume({ deltaX: 0, deltaY: 60, nowMs: 1200 }),
    0
  );
  assert.equal(
    ctrl.consume({ deltaX: 0, deltaY: 40, nowMs: 1500 }),
    0
  );

  // Decelerating inertia stream right after cooldown (< inertia window & < 115ms gap)
  // must be swallowed rather than double-jumping
  const tAfterCooldown = 1000 + SECTOR_WHEEL_COOLDOWN_MS + 30;
  assert.equal(
    ctrl.consume({ deltaX: 0, deltaY: 35, nowMs: tAfterCooldown }),
    0
  );
  assert.equal(
    ctrl.consume({ deltaX: 0, deltaY: 32, nowMs: tAfterCooldown + 25 }),
    0
  );

  // After pausing (> inertia gap), a deliberate discrete scroll wheel click triggers normally
  assert.equal(
    ctrl.consume({ deltaX: 0, deltaY: 90, nowMs: tAfterCooldown + 250 }),
    1
  );
});

test('SectorWheelController resets accumulator on direction flip, stale gap, and manual reset()', () => {
  const ctrl = new SectorWheelController();

  // Partial forward scroll (40 < 64)
  assert.equal(ctrl.consume({ deltaX: 0, deltaY: 40, nowMs: 100 }), 0);

  // Stale gap clears partial scroll so later tiny nudge does not accumulate on old drift
  assert.equal(
    ctrl.consume({
      deltaX: 0,
      deltaY: 35,
      nowMs: 100 + SECTOR_WHEEL_STALE_GAP_MS + 40,
    }),
    0
  );

  // Opposite direction immediately resets accumulator
  assert.equal(
    ctrl.consume({ deltaX: 0, deltaY: -45, nowMs: 400 }),
    0
  );
  assert.equal(
    ctrl.consume({ deltaX: 0, deltaY: -25, nowMs: 420 }),
    -1
  );

  // Manual reset clears pending accumulation
  assert.equal(ctrl.consume({ deltaX: 0, deltaY: 40, nowMs: 2000 }), 0);
  ctrl.reset();
  assert.equal(ctrl.consume({ deltaX: 0, deltaY: 40, nowMs: 2020 }), 0);
});
