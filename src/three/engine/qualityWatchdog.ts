import type { QualityTier } from '../../store/useSpaceStore';

/**
 * Pure decision logic for the adaptive FPS watchdog.
 *
 * The engine used to *latch*: three bad seconds downgraded the renderer and
 * nothing ever upgraded it again. Because the old bloom profile returned `null`
 * for `'low'`, one transient stall (a background tab, a GC pause, a late shader
 * compile) could silently switch bloom off for the rest of the session — which
 * made the admin "Glow Intensity" slider look completely broken.
 *
 * Keeping the arithmetic here means the downgrade/recovery ladder can be tested
 * without a WebGL context.
 */

/** Below this measured FPS a downgrade streak accumulates. */
export const DOWNGRADE_FPS = 26;
/** Consecutive bad seconds required before stepping down one tier. */
export const DOWNGRADE_STREAK = 3;

/** At or above this FPS a recovery streak accumulates. */
export const UPGRADE_FPS = 48;
/** Consecutive good seconds required before stepping up one tier. */
export const UPGRADE_STREAK = 8;

export interface WatchdogState {
  lowFpsStreaks: number;
  highFpsStreaks: number;
}

export interface WatchdogStep extends WatchdogState {
  /** Tier to move to, or `null` when the current tier should be kept. */
  nextTier: QualityTier | null;
}

export function createWatchdogState(): WatchdogState {
  return { lowFpsStreaks: 0, highFpsStreaks: 0 };
}

/** The tier one step down, or the same tier when already at the floor. */
export function tierBelow(tier: QualityTier): QualityTier {
  if (tier === 'high') return 'medium';
  if (tier === 'medium') return 'low';
  return 'low';
}

/** The tier one step up, or the same tier when already at the ceiling. */
export function tierAbove(tier: QualityTier): QualityTier {
  if (tier === 'low') return 'medium';
  if (tier === 'medium') return 'high';
  return 'high';
}

/**
 * Advances the watchdog by one one-second sample.
 *
 * Recovery is deliberately slower than degradation (8 streaks vs 3) and needs a
 * clearly healthy frame rate, so a machine that genuinely cannot cope does not
 * oscillate between tiers.
 */
export function stepWatchdog(
  state: WatchdogState,
  measuredFps: number,
  currentTier: QualityTier
): WatchdogStep {
  if (!Number.isFinite(measuredFps)) {
    return { ...state, nextTier: null };
  }

  if (measuredFps < DOWNGRADE_FPS) {
    const lowFpsStreaks = state.lowFpsStreaks + 1;
    if (lowFpsStreaks >= DOWNGRADE_STREAK) {
      return {
        lowFpsStreaks: 0,
        highFpsStreaks: 0,
        nextTier: tierBelow(currentTier),
      };
    }
    return { lowFpsStreaks, highFpsStreaks: 0, nextTier: null };
  }

  if (measuredFps >= UPGRADE_FPS) {
    const highFpsStreaks = state.highFpsStreaks + 1;
    if (highFpsStreaks >= UPGRADE_STREAK) {
      return {
        lowFpsStreaks: 0,
        highFpsStreaks: 0,
        nextTier: tierAbove(currentTier),
      };
    }
    return { lowFpsStreaks: 0, highFpsStreaks, nextTier: null };
  }

  // Middling frame rate: healthy enough not to degrade, not good enough to
  // reward. Hold the current tier and clear both streaks.
  return { lowFpsStreaks: 0, highFpsStreaks: 0, nextTier: null };
}
