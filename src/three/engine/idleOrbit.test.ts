import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IDLE_ORBIT_SPEED_RAD,
  IDLE_RESUME_DELAY_SEC,
  createInitialIdleOrbitState,
  isIdleOrbitActive,
  resetIdleOrbitTimer,
  stepIdleOrbitState,
} from './idleOrbit';

test('idle orbit rotates gently immediately upon site entry', () => {
  let state = createInitialIdleOrbitState();
  assert.equal(isIdleOrbitActive(state), true);

  for (let i = 0; i < 20; i++) {
    state = stepIdleOrbitState(state, { dt: 0.05, suppressed: false });
  }

  assert.ok(state.yaw > 0.05, `expected positive yaw on entry, got ${state.yaw}`);
  assert.ok(state.blend > 0.85, `expected smooth ramp toward full speed, got ${state.blend}`);
});

test('user activity immediately halts orbit without snapping accumulated yaw', () => {
  let state = createInitialIdleOrbitState();
  for (let i = 0; i < 20; i++) {
    state = stepIdleOrbitState(state, { dt: 0.05, suppressed: false });
  }
  const yawAtInteraction = state.yaw;

  state = resetIdleOrbitTimer(state);
  assert.equal(state.yaw, yawAtInteraction);
  assert.equal(isIdleOrbitActive(state), false);

  for (let i = 0; i < 15; i++) {
    state = stepIdleOrbitState(state, { dt: 0.05, suppressed: false });
  }

  assert.equal(state.yaw, yawAtInteraction);
  assert.ok(state.blend < 0.02, `expected speed damped near 0 during activity, got ${state.blend}`);
});

test('orbit resumes smoothly only after IDLE_RESUME_DELAY_SEC of inactivity', () => {
  let state = resetIdleOrbitTimer(createInitialIdleOrbitState());

  // Step for almost the full delay — should stay paused
  const preDelaySteps = Math.floor((IDLE_RESUME_DELAY_SEC - 0.2) / 0.05);
  for (let i = 0; i < preDelaySteps; i++) {
    state = stepIdleOrbitState(state, { dt: 0.05, suppressed: false });
  }
  assert.equal(state.yaw, 0);
  assert.equal(isIdleOrbitActive(state), false);

  // Step 2 more seconds past delay — should smoothly resume rotating
  for (let i = 0; i < 40; i++) {
    state = stepIdleOrbitState(state, { dt: 0.05, suppressed: false });
  }
  assert.equal(isIdleOrbitActive(state), true);
  assert.ok(
    state.yaw > IDLE_ORBIT_SPEED_RAD * 0.5,
    `expected resumed idle rotation, got yaw=${state.yaw}`
  );
});

test('suppressed state (dragging, flying, inspecting, warping) keeps orbit paused indefinitely', () => {
  let state = createInitialIdleOrbitState();
  for (let i = 0; i < 120; i++) {
    state = stepIdleOrbitState(state, { dt: 0.05, suppressed: true });
  }
  assert.equal(state.yaw, 0);
  assert.equal(state.blend, 0);
  assert.equal(isIdleOrbitActive(state), false);
});
