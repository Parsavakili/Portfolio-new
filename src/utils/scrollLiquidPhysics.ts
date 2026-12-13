export interface ScrollLiquidState {
  progress: number;
  velocity: number;
  energy: number;
  sheenX: number;
  sheenY: number;
  isSettled: boolean;
}

export const INITIAL_SCROLL_LIQUID_STATE: ScrollLiquidState = {
  progress: 0,
  velocity: 0,
  energy: 0,
  sheenX: 22,
  sheenY: 0,
  isSettled: true,
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Computes normalized vertical scroll progress in [0, 1].
 */
export function computeScrollProgress(
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number
): number {
  if (
    !Number.isFinite(scrollTop) ||
    !Number.isFinite(scrollHeight) ||
    !Number.isFinite(clientHeight)
  ) {
    return 0;
  }
  const maxScroll = scrollHeight - clientHeight;
  if (maxScroll <= 0) return 0;
  return clamp(scrollTop / maxScroll, 0, 1);
}

/**
 * Normalizes a vertical scroll delta into a signed directional impulse [-1, 1].
 */
export function computeScrollImpulse(deltaY: number, dtMs: number): number {
  if (!Number.isFinite(deltaY) || !Number.isFinite(dtMs) || deltaY === 0) {
    return 0;
  }
  const safeDt = Math.max(8, Math.min(120, dtMs));
  // px per ms scaled so brisk scrolling reaches ~0.85..1.0 smoothly
  const pxPerMs = deltaY / safeDt;
  return clamp(pxPerMs / 2.2, -1, 1);
}

/**
 * Advances the spring-damped scroll liquid physics by one animation frame.
 * Returns a deterministic state and `isSettled: true` once velocity & energy
 * have decayed below threshold so the rAF loop can idle at 0% CPU.
 */
export function stepScrollLiquidState(
  prev: ScrollLiquidState,
  targetProgress: number,
  impulse: number,
  dtMs: number
): ScrollLiquidState {
  const safeDt = clamp(dtMs, 4, 64);
  const frameRatio = safeDt / 16.667;
  const clampedTarget = clamp(targetProgress, 0, 1);
  const clampedImpulse = clamp(impulse, -1, 1);

  // Smooth exponential follow for progress
  const progressAlpha = 1 - Math.pow(0.72, frameRatio);
  const nextProgress =
    prev.progress + (clampedTarget - prev.progress) * progressAlpha;

  // Blend new impulse with exponentially damped velocity
  const velocityDecay = Math.pow(0.84, frameRatio);
  const blendedVelocity =
    Math.abs(clampedImpulse) > 0.001
      ? prev.velocity * 0.45 + clampedImpulse * 0.55
      : prev.velocity * velocityDecay;
  const nextVelocity =
    Math.abs(blendedVelocity) < 0.004 ? 0 : clamp(blendedVelocity, -1, 1);

  // Energy rises fast on scroll motion and decays smoothly like liquid surface tension
  const targetEnergy = Math.min(1, Math.abs(nextVelocity) * 1.15);
  const energyRate = targetEnergy > prev.energy ? 0.32 : 0.12;
  const energyAlpha = 1 - Math.pow(1 - energyRate, frameRatio);
  const rawEnergy = prev.energy + (targetEnergy - prev.energy) * energyAlpha;
  const nextEnergy = rawEnergy < 0.005 ? 0 : clamp(rawEnergy, 0, 1);

  // Specular sheen glides smoothly across the glass top rim with progress + velocity lag
  const rawSheenX = 18 + nextProgress * 58 + nextVelocity * 12;
  const sheenX = Number(clamp(rawSheenX, 10, 90).toFixed(2));
  const sheenY = Number(clamp(nextProgress * 100, 0, 100).toFixed(2));

  const progressDiff = Math.abs(clampedTarget - nextProgress);
  const isSettled =
    progressDiff < 0.0008 &&
    nextVelocity === 0 &&
    nextEnergy === 0 &&
    Math.abs(clampedImpulse) < 0.001;

  return {
    progress: isSettled ? clampedTarget : Number(nextProgress.toFixed(4)),
    velocity: isSettled ? 0 : Number(nextVelocity.toFixed(4)),
    energy: isSettled ? 0 : Number(nextEnergy.toFixed(4)),
    sheenX,
    sheenY,
    isSettled,
  };
}
