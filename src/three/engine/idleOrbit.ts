export const IDLE_ORBIT_SPEED_RAD = 0.11;
export const IDLE_RESUME_DELAY_SEC = 3.5;

export interface IdleOrbitState {
  idleSeconds: number;
  blend: number;
  yaw: number;
}

export interface IdleOrbitStepInput {
  dt: number;
  /** True while the user is actively dragging, flying, warping, inspecting, or typing. */
  suppressed: boolean;
  /** Admin-configurable speed multiplier (0 disables auto-orbit; 1 is default). */
  speedMultiplier?: number;
}

/**
 * Starts already eligible for gentle orbital rotation right on site entry,
 * ramping smoothly up from a soft initial blend so first paint feels alive immediately.
 */
export function createInitialIdleOrbitState(): IdleOrbitState {
  return {
    idleSeconds: IDLE_RESUME_DELAY_SEC,
    blend: 0.45,
    yaw: 0,
  };
}

/**
 * Resets idle timer immediately when any user activity occurs while preserving
 * the accumulated yaw angle so the scene never snaps back unexpectedly.
 */
export function resetIdleOrbitTimer(state: IdleOrbitState): IdleOrbitState {
  return {
    idleSeconds: 0,
    blend: state.blend,
    yaw: state.yaw,
  };
}

/**
 * Pure per-frame update for the idle orbital rotation controller.
 * - While suppressed or before IDLE_RESUME_DELAY_SEC elapses, rapidly eases speed to 0.
 * - Once idle past IDLE_RESUME_DELAY_SEC, smoothly accelerates to IDLE_ORBIT_SPEED_RAD.
 */
export function stepIdleOrbitState(
  state: IdleOrbitState,
  input: IdleOrbitStepInput
): IdleOrbitState {
  const safeDt = Number.isFinite(input.dt) && input.dt > 0 ? Math.min(input.dt, 0.1) : 0;
  if (safeDt === 0) return state;

  const speedMult =
    typeof input.speedMultiplier === 'number' && Number.isFinite(input.speedMultiplier)
      ? Math.max(0, Math.min(2.0, input.speedMultiplier))
      : 1.0;

  if (input.suppressed || speedMult <= 0.001) {
    const dampedBlend = state.blend * Math.exp(-14 * safeDt);
    const nextBlend = dampedBlend < 0.005 ? 0 : dampedBlend;
    return {
      idleSeconds: speedMult <= 0.001 ? state.idleSeconds : 0,
      blend: nextBlend,
      yaw: state.yaw,
    };
  }

  const nextIdle = state.idleSeconds + safeDt;
  if (nextIdle < IDLE_RESUME_DELAY_SEC) {
    const dampedBlend = state.blend * Math.exp(-12 * safeDt);
    const nextBlend = dampedBlend < 0.005 ? 0 : dampedBlend;
    return {
      idleSeconds: nextIdle,
      blend: nextBlend,
      yaw: state.yaw,
    };
  }

  const nextBlend = 1 - (1 - state.blend) * Math.exp(-1.8 * safeDt);
  const nextYaw = state.yaw + IDLE_ORBIT_SPEED_RAD * speedMult * nextBlend * safeDt;
  return {
    idleSeconds: nextIdle,
    blend: nextBlend,
    yaw: nextYaw,
  };
}

export function isIdleOrbitActive(state: IdleOrbitState): boolean {
  return state.idleSeconds >= IDLE_RESUME_DELAY_SEC && state.blend > 0.05;
}
