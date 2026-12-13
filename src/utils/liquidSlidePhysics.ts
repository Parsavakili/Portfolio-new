export interface LiquidBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LiquidSlideState {
  x: number;
  y: number;
  width: number;
  height: number;
  vx: number;
  vy: number;
  vw: number;
  vh: number;
  scaleX: number;
  scaleY: number;
  skewX: number;
  energy: number;
  isSettled: boolean;
}

export type LiquidSlideAxis = 'x' | 'y' | 'both';

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.min(max, Math.max(min, v));
}

export function createInitialLiquidSlideState(box: LiquidBox): LiquidSlideState {
  return {
    x: box.x,
    y: box.y,
    width: Math.max(0, box.width),
    height: Math.max(0, box.height),
    vx: 0,
    vy: 0,
    vw: 0,
    vh: 0,
    scaleX: 1,
    scaleY: 1,
    skewX: 0,
    energy: 0,
    isSettled: true,
  };
}

/**
 * Computes an element's box relative to a scrollable container's inner content
 * coordinate system. Using getBoundingClientRect + scrollLeft/scrollTop works
 * identically in both LTR and RTL without browser-specific offsetLeft quirks.
 */
export function measureBoxInContainer(
  elRect: { left: number; top: number; width: number; height: number },
  containerRect: { left: number; top: number },
  scrollLeft: number,
  scrollTop: number
): LiquidBox {
  return {
    x: elRect.left - containerRect.left + scrollLeft,
    y: elRect.top - containerRect.top + scrollTop,
    width: Math.max(0, elRect.width),
    height: Math.max(0, elRect.height),
  };
}

/**
 * Advances a spring-damped liquid glass droplet indicator toward a target box.
 * Produces real inertia, gentle jelly overshoot, and volume-conserving liquid
 * stretch along the travel axis. Returns `isSettled: true` once motion ceases
 * so the caller can stop requestAnimationFrame cleanly (0% idle CPU).
 */
export function stepLiquidSlide(
  prev: LiquidSlideState,
  target: LiquidBox,
  dtMs: number,
  axis: LiquidSlideAxis = 'x'
): LiquidSlideState {
  // Cap dt so tab switches or frame stalls never explode the spring integrator
  const dt = clamp(dtMs, 4, 32) / 1000;
  const stiffness = 310;
  const damping = 22;

  const ax = (target.x - prev.x) * stiffness - prev.vx * damping;
  const ay = (target.y - prev.y) * stiffness - prev.vy * damping;
  const aw = (target.width - prev.width) * stiffness - prev.vw * damping;
  const ah = (target.height - prev.height) * stiffness - prev.vh * damping;

  const vx = prev.vx + ax * dt;
  const vy = prev.vy + ay * dt;
  const vw = prev.vw + aw * dt;
  const vh = prev.vh + ah * dt;

  const x = prev.x + vx * dt;
  const y = prev.y + vy * dt;
  const width = Math.max(4, prev.width + vw * dt);
  const height = Math.max(4, prev.height + vh * dt);

  const posErr =
    Math.abs(target.x - x) +
    Math.abs(target.y - y) +
    Math.abs(target.width - width) +
    Math.abs(target.height - height);
  const velMag = Math.hypot(vx, vy, vw, vh);

  if (posErr < 0.28 && velMag < 4) {
    return {
      x: target.x,
      y: target.y,
      width: Math.max(0, target.width),
      height: Math.max(0, target.height),
      vx: 0,
      vy: 0,
      vw: 0,
      vh: 0,
      scaleX: 1,
      scaleY: 1,
      skewX: 0,
      energy: 0,
      isSettled: true,
    };
  }

  // Volume-conserving liquid droplet stretch along travel direction
  let scaleX = 1;
  let scaleY = 1;
  let skewX = 0;

  if (axis === 'y') {
    const stretch = 1 + clamp(Math.abs(vy) * 0.00052, 0, 0.34);
    scaleY = stretch;
    scaleX = 1 / Math.sqrt(stretch);
  } else {
    const dominantSpeed =
      axis === 'both' ? Math.max(Math.abs(vx), Math.abs(vy)) : Math.abs(vx);
    const stretch = 1 + clamp(dominantSpeed * 0.00052, 0, 0.34);
    if (axis === 'both' && Math.abs(vy) > Math.abs(vx) * 1.35) {
      scaleY = stretch;
      scaleX = 1 / Math.sqrt(stretch);
    } else {
      scaleX = stretch;
      scaleY = 1 / Math.sqrt(stretch);
      skewX = clamp(-vx * 0.011, -11, 11);
    }
  }

  const speed = Math.hypot(vx, vy);
  const energy = clamp(speed / 850, 0, 1);

  return {
    x,
    y,
    width,
    height,
    vx,
    vy,
    vw,
    vh,
    scaleX: Number(scaleX.toFixed(4)),
    scaleY: Number(scaleY.toFixed(4)),
    skewX: Number(skewX.toFixed(2)),
    energy: Number(energy.toFixed(3)),
    isSettled: false,
  };
}
