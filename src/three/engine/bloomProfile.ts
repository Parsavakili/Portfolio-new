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
  return THREE.MathUtils.clamp(0.3 + 0.7 * glowIntensity, 0.32, 1.35);
}

export function computeBloomProfile(
  glowIntensity: number,
  tier: QualityTier
): BloomProfile | null {
  // 'low' means the composer is bypassed entirely (software WebGL / weak GPU).
  if (tier === 'low') return null;

  const intensity = THREE.MathUtils.clamp(glowIntensity, 0, 1.5);
  if (intensity <= 0.001) return null;

  // 'medium' is the FPS-watchdog tier that weak GPUs get downgraded to; it must
  // stay meaningfully cheaper than 'high'.
  const tierScale = tier === 'medium' ? 0.78 : 1;

  return {
    strength: 0.42 * tierScale * Math.sqrt(intensity),
    // Constant so the halo footprint does not change while dragging the slider.
    threshold: 0.72,
    radius: 0.34,
  };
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
