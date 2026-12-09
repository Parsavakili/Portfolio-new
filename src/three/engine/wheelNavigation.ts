export const SECTOR_WHEEL_THRESHOLD = 64;
export const SECTOR_WHEEL_COOLDOWN_MS = 650;
export const SECTOR_WHEEL_STALE_GAP_MS = 180;
export const SECTOR_WHEEL_INERTIA_WINDOW_MS = 1150;
export const SECTOR_WHEEL_INERTIA_GAP_MS = 115;

export interface WheelSample {
  deltaX: number;
  deltaY: number;
  deltaMode?: number;
  nowMs: number;
}

/**
 * Normalizes WheelEvent deltaY to CSS pixel-equivalent units across mouse/trackpad modes.
 */
export function normalizeWheelDelta(delta: number, deltaMode = 0): number {
  if (!Number.isFinite(delta)) return 0;
  if (deltaMode === 1) return delta * 32; // DOM_DELTA_LINE
  if (deltaMode === 2) return delta * 400; // DOM_DELTA_PAGE
  return delta;
}

/**
 * Returns true if any modal/dialog is currently mounted in the document.
 * While a dialog is open, the 3D background engine must ignore wheel, touch,
 * pointer-drag, and navigation key events completely.
 */
export function hasOpenBlockingModal(doc: Document | null = typeof document !== 'undefined' ? document : null): boolean {
  if (!doc) return false;
  return Boolean(doc.querySelector('[role="dialog"], [aria-modal="true"]'));
}

/**
 * Returns true when an event originates inside an overlay panel, dialog,
 * form control, or scrollable inner container that owns its own scrolling.
 */
export function isInteractiveScrollTarget(target: EventTarget | null): boolean {
  if (!target || typeof Element === 'undefined' || !(target instanceof Element)) {
    return false;
  }

  if (
    target.closest(
      '[data-allow-scroll="true"], [data-hud-panel="true"], [role="dialog"], [aria-modal="true"]'
    )
  ) {
    return true;
  }

  if (
    target.closest(
      'input, textarea, select, option, [contenteditable="true"]'
    )
  ) {
    return true;
  }

  // Fallback: detect any scrollable container with overflowing content even if
  // data-allow-scroll wasn't explicitly set on an inner wrapper.
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    let cur: Element | null = target;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      const style = window.getComputedStyle(cur);
      const overflowY = style.overflowY;
      if (
        (overflowY === 'auto' || overflowY === 'scroll') &&
        cur.scrollHeight > cur.clientHeight + 2
      ) {
        return true;
      }
      cur = cur.parentElement;
    }
  }

  return false;
}

/**
 * State machine for 3D sector wheel navigation.
 * Filters horizontal trackpad swipes, stale drift, rapid double triggers, and
 * Mac/precision-trackpad inertia tails so one gesture = strictly one clean sector hop.
 */
export class SectorWheelController {
  private accumulator = 0;
  private lastEventMs = -Infinity;
  private lastJumpMs = -Infinity;
  private lastJumpDir: -1 | 1 | 0 = 0;
  private lastJumpPeakAbs = 0;
  private lastTailDeltaAbs = 0;

  public reset(): void {
    this.accumulator = 0;
    this.lastEventMs = -Infinity;
  }

  public consume(sample: WheelSample): -1 | 1 | 0 {
    const dx = normalizeWheelDelta(sample.deltaX, sample.deltaMode);
    const dy = normalizeWheelDelta(sample.deltaY, sample.deltaMode);
    const absY = Math.abs(dy);
    const absX = Math.abs(dx);
    const now = sample.nowMs;

    // Ignore pure horizontal trackpad gestures or zero/micro jitter
    if (absY < 0.5 || (absX > absY * 1.15 && absY < 16)) {
      return 0;
    }

    const gapSinceLastEvent = now - this.lastEventMs;
    const prevDeltaAbs = this.lastTailDeltaAbs;
    this.lastEventMs = now;

    // Trackpad inertia tail guard: after triggering a sector warp, ignore the
    // lingering decelerating wheel stream from the same flick even right after cooldown.
    const timeSinceJump = now - this.lastJumpMs;
    if (timeSinceJump < SECTOR_WHEEL_COOLDOWN_MS) {
      this.lastTailDeltaAbs = Math.max(absY, prevDeltaAbs * 0.9);
      this.accumulator = 0;
      return 0;
    }

    const dir: -1 | 1 = dy > 0 ? 1 : -1;
    if (
      this.lastJumpDir === dir &&
      timeSinceJump < SECTOR_WHEEL_INERTIA_WINDOW_MS &&
      gapSinceLastEvent < SECTOR_WHEEL_INERTIA_GAP_MS &&
      absY <= Math.max(prevDeltaAbs * 1.15, this.lastJumpPeakAbs * 0.85)
    ) {
      this.lastTailDeltaAbs = absY;
      return 0;
    }

    // Clear stale residual scroll from a previous touch long ago
    if (gapSinceLastEvent > SECTOR_WHEEL_STALE_GAP_MS) {
      this.accumulator = 0;
    }

    // Flip direction cleanly resets accumulator
    if (
      (this.accumulator > 0 && dy < 0) ||
      (this.accumulator < 0 && dy > 0)
    ) {
      this.accumulator = 0;
    }

    this.accumulator += dy;
    this.lastTailDeltaAbs = absY;

    if (Math.abs(this.accumulator) >= SECTOR_WHEEL_THRESHOLD) {
      const jumpDir: -1 | 1 = this.accumulator > 0 ? 1 : -1;
      this.accumulator = 0;
      this.lastJumpMs = now;
      this.lastJumpDir = jumpDir;
      this.lastJumpPeakAbs = absY;
      return jumpDir;
    }

    return 0;
  }
}
