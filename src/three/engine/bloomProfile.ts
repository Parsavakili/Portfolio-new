import * as THREE from 'three';
import type { QualityTier } from '../../store/useSpaceStore';

/**
 * Pure helpers that translate the admin "Glow Intensity" setting into concrete
 * UnrealBloomPass parameters. Kept framework-free so they can be unit tested
 * without a WebGL context.
 *
 * Design rules (deliberately identical for phones AND laptops):
 *
 * 1. One cheap glow profile everywhere. There is no "desktop profile" any more:
 *    the bloom chain always runs at a small fixed-size render target and the
 *    cinematic grain/aberration pass is only ever enabled on big viewports, so a
 *    laptop GPU pays roughly the same cost as a phone.
 * 2. No HiDPI oversampling. Bloom resolution is derived from a fixed pixel
 *    budget instead of CSS pixels * devicePixelRatio, otherwise a 2x screen
 *    allocates ~2x the bloom pixels and produces noticeably wider halos than a
 *    1x screen. The halo is now device independent.
 * 3. Compositing is kept at native resolution so the optimised image is never
 *    resampled (no soft look) — bloom is the only thing that is downscaled.
 */

export interface BloomProfile {
  /** UnrealBloomPass `strength`. */
  strength: number;
  /** UnrealBloomPass `threshold` (luminance above which a pixel blooms). */
  threshold: number;
  /** UnrealBloomPass `radius`. */
  radius: number;
}

/**
 * Bulb-level emission multiplier applied at the three.js level (NOT at the
 * bloom pass level). UnrealBloomPass operates on a *thresholded* image: if a
 * lamp is dimmed below the bloom threshold it stops glowing altogether instead
 * of glowing softer. Shrinking the emissive values together with the bloom
 * strength keeps the halo footprint identical while reducing overexposure.
 */
export function computeBulbMultiplier(glowIntensity: number): number {
  const g = THREE.MathUtils.clamp(
    Number.isFinite(glowIntensity) ? glowIntensity : 1,
    0,
    GLOW_MAX
  );
  // Wide response so the slider is actually visible: ~9x from the bottom of the
  // dial to the top. The previous curve only spanned 0.44-1.35 (a 3x range), so
  // most of the dial sat in a visually identical band and read as dead.
  return 0.18 + 1.32 * g;
}

/** Upper bound of the admin "Glow Intensity" dial. */
export const GLOW_MAX = 1.5;


export function computeBloomProfile(
  glowIntensity: number,
  tier: QualityTier
): BloomProfile | null {
  const intensity = THREE.MathUtils.clamp(
    Number.isFinite(glowIntensity) ? glowIntensity : 1,
    0,
    GLOW_MAX
  );
  if (intensity <= 0.001) return null;

  // 'medium'/'low' are the FPS-watchdog tiers that weak GPUs get downgraded to.
  // They must stay meaningfully cheaper than 'high' --- but they must still
  // bloom. Returning null here used to switch bloom off completely, which made
  // the admin "Glow Intensity" slider a genuine no-op on any machine the
  // watchdog had downgraded. Only devices whose composer is bypassed entirely
  // (software WebGL) are handled by the caller, via the bulb emission path.
  const tierScale = tier === 'medium' ? 0.78 : tier === 'low' ? 0.55 : 1;

  // Strength now scales *linearly* over a wider band. sqrt() compressed the top
  // of the dial to a ~3% difference, which is why the slider felt dead.
  const strength = (0.10 + 0.55 * intensity) * tierScale;
  // Lower threshold as intensity rises: more of the scene crosses into the
  // bloom, so the glow spreads instead of only getting brighter.
  const threshold = 0.88 - 0.24 * (intensity / GLOW_MAX);
  // Radius grows a little too, widening the halo at the top of the range.
  const radius = 0.28 + 0.20 * (intensity / GLOW_MAX);

  return { strength, threshold, radius };
}

/** Fixed bloom render-target budget, in device pixels, for every device. */
export const BLOOM_TARGET_MAX_WIDTH = 900;
export const BLOOM_TARGET_SCALE = 0.42;

/**
 * Bloom render-target resolution in *device* pixels, capped by a fixed pixel
 * budget so laptops/4K monitors cannot allocate a giant bloom chain.
 *
 * devicePixelRatio is intentionally NOT multiplied in: bloom is a blur, so
 * sampling it at 1x is visually lossless while halving its cost on HiDPI
 * screens (and it is what makes the halo width identical on 1x and 2x).
 */
export function computeBloomResolution(
  cssWidth: number,
  cssHeight: number,
  maxWidth: number = BLOOM_TARGET_MAX_WIDTH
): { width: number; height: number } {
  // Guard against NaN/Infinity sizes from a detached container.
  const safeCssWidth =
    Number.isFinite(cssWidth) && cssWidth > 0 ? cssWidth : 1;
  const safeCssHeight =
    Number.isFinite(cssHeight) && cssHeight > 0 ? cssHeight : 1;

  const budgetWidth = Math.max(1, maxWidth);
  const budgetScale = BLOOM_TARGET_SCALE;

  let width = safeCssWidth * budgetScale;
  let height = safeCssHeight * budgetScale;

  // On very large logical viewports (or a huge DPR) clamp the bloom chain.
  const overBudget = width / budgetWidth;
  if (overBudget > 1) {
    width /= overBudget;
    height /= overBudget;
  }

  return {
    width: Math.max(1, Math.round(width)),
    height: Math.max(1, Math.round(height)),
  };
}
