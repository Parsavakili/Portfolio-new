export const NAV_LIQUID_DURATION_MS = 820;

export interface ClickRectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface LiquidWaveFrame {
  displacementScale: number;
  baseFreqX: string;
  baseFreqY: string;
  offsetX: number;
  offsetY: number;
}

/**
 * Computes clamped pointer coordinates (%) relative to the clicked navigation
 * pill so the liquid ripple radiates outward from the actual tap/click point.
 * Keyboard activations (0, 0) fall back cleanly to the pill center (50%, 50%).
 */
export function computeRelativeClickPoint(
  clientX: number,
  clientY: number,
  rect: ClickRectLike
): { xPercent: number; yPercent: number } {
  if (
    !Number.isFinite(rect.width) ||
    !Number.isFinite(rect.height) ||
    rect.width <= 0 ||
    rect.height <= 0
  ) {
    return { xPercent: 50, yPercent: 50 };
  }

  if (clientX === 0 && clientY === 0) {
    return { xPercent: 50, yPercent: 50 };
  }

  const rawX = ((clientX - rect.left) / rect.width) * 100;
  const rawY = ((clientY - rect.top) / rect.height) * 100;

  return {
    xPercent: Math.round(Math.min(96, Math.max(4, rawX)) * 10) / 10,
    yPercent: Math.round(Math.min(90, Math.max(10, rawY)) * 10) / 10,
  };
}

/**
 * Splits a navigation label strictly on whitespace words so multi-word titles
 * can ripple word-by-word without EVER breaking Persian/Arabic cursive glyphs.
 */
export function splitLabelForLiquidWave(label: string): string[] {
  const words = label.trim().split(/\s+/).filter(Boolean);
  return words.length > 0 ? words : [label];
}

/**
 * Computes damped traveling fluid turbulence + SVG displacement parameters for
 * progress in [0, 1]. Returns displacementScale === 0 at both endpoints so
 * resting text stays razor-sharp, while mid-wave ripples travel horizontally
 * across text and glyphs like real liquid.
 */
export function computeLiquidWaveFrame(progress: number): LiquidWaveFrame {
  const t = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 1));
  if (t <= 0 || t >= 1) {
    return {
      displacementScale: 0,
      baseFreqX: '0.0200',
      baseFreqY: '0.0880',
      offsetX: 0,
      offsetY: 0,
    };
  }

  const attack = Math.sin(Math.min(1, t * 5.2) * (Math.PI / 2));
  const decay = Math.pow(1 - t, 1.18);
  const crest = 0.64 + 0.36 * Math.abs(Math.sin(t * Math.PI * 3.8));
  const displacementScale = Math.round(attack * decay * crest * 24 * 100) / 100;

  const freqX = 0.02 + t * 0.014;
  const freqY = 0.088 + 0.036 * Math.sin(t * Math.PI * 2.2);
  const offsetX = Math.round(t * 72 * 10) / 10;
  const offsetY = Math.round(Math.sin(t * Math.PI * 2.5) * 9 * 10) / 10;

  return {
    displacementScale,
    baseFreqX: freqX.toFixed(4),
    baseFreqY: freqY.toFixed(4),
    offsetX,
    offsetY,
  };
}
