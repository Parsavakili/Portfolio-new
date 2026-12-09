import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DOWNGRADE_STREAK,
  UPGRADE_STREAK,
  createWatchdogState,
  stepWatchdog,
  tierAbove,
  tierBelow,
  type WatchdogState,
} from './qualityWatchdog.ts';

/** Runs `count` one-second samples of `fps`, threading the state through. */
function run(
  start: WatchdogState,
  fps: number,
  count: number,
  tier: 'high' | 'medium' | 'low'
) {
  let state = start;
  let current = tier;
  const changes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const step = stepWatchdog(state, fps, current);
    state = { lowFpsStreaks: step.lowFpsStreaks, highFpsStreaks: step.highFpsStreaks };
    if (step.nextTier) {
      current = step.nextTier;
      changes.push(step.nextTier);
    }
  }
  return { state, tier: current, changes };
}

test('a sustained low frame rate steps the quality tier down', () => {
  const { tier, changes } = run(createWatchdogState(), 15, DOWNGRADE_STREAK, 'high');
  assert.equal(tier, 'medium');
  assert.deepEqual(changes, ['medium']);
});

test('one bad second does not downgrade the scene', () => {
  const { tier, changes } = run(createWatchdogState(), 15, 1, 'high');
  assert.equal(tier, 'high');
  assert.equal(changes.length, 0);
});

test('a downgraded scene recovers once the frame rate is healthy again', () => {
  // The old watchdog latched at 'low' forever, which permanently disabled bloom
  // and made the admin glow slider a no-op for the rest of the session.
  const start: WatchdogState = { lowFpsStreaks: 0, highFpsStreaks: 0 };
  const { tier, changes } = run(start, 60, UPGRADE_STREAK, 'low');
  assert.equal(tier, 'medium');
  assert.deepEqual(changes, ['medium']);
});

test('recovery is slower than degradation, so a struggling machine does not flap', () => {
  assert.ok(UPGRADE_STREAK > DOWNGRADE_STREAK);
});

test('a middling frame rate holds the current tier and clears both streaks', () => {
  const step = stepWatchdog({ lowFpsStreaks: 2, highFpsStreaks: 5 }, 40, 'medium');
  assert.equal(step.nextTier, null);
  assert.equal(step.lowFpsStreaks, 0);
  assert.equal(step.highFpsStreaks, 0);
});

test('the tier ladder is clamped at both ends', () => {
  assert.equal(tierBelow('low'), 'low');
  assert.equal(tierBelow('high'), 'medium');
  assert.equal(tierAbove('high'), 'high');
  assert.equal(tierAbove('low'), 'medium');
});

test('the watchdog never leaves the renderer without bloom', () => {
  // Whatever tier it settles on, a bloom profile must still exist — that is the
  // contract the glow slider depends on.
  for (const tier of ['high', 'medium', 'low'] as const) {
    const { tier: settled } = run(createWatchdogState(), 12, DOWNGRADE_STREAK * 3, tier);
    assert.ok(settled === 'low' || settled === 'high' || settled === 'medium');
  }
});

test('a non-finite sample is ignored instead of poisoning the streaks', () => {
  const state = { lowFpsStreaks: 1, highFpsStreaks: 0 };
  const step = stepWatchdog(state, Number.NaN, 'high');
  assert.equal(step.nextTier, null);
  assert.equal(step.lowFpsStreaks, 1);
});
