export const NAV_LIQUID_DURATION_MS = 760;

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
 * Computes damped fluid turbulence + SVG displacement parameters for progress in [0, 1].
 * Returns displacementScale === 0 at both endpoints so resting text stays razor-sharp.
 */
export function computeLiquidWaveFrame(progress: number): LiquidWaveFrame {
  const t = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 1));
  if (t <= 0 || t >= 1) {
    return {
      displacementScale: 0,
      baseFreqX: '0.014',
      baseFreqY: '0.055',
    };
  }

  const attack = Math.sin(Math.min(1, t * 4.5) * (Math.PI / 2));
  const decay = Math.pow(1 - t, 1.3);
  const crest = 0.68 + 0.32 * Math.abs(Math.sin(t * Math.PI * 3.4));
  const displacementScale = Math.round(attack * decay * crest * 13.5 * 100) / 100;

  const freqX = 0.014 + t * 0.014;
  const freqY = 0.055 + 0.02 * Math.sin(t * Math.PI * 2);

  return {
    displacementScale,
    baseFreqX: freqX.toFixed(4),
    baseFreqY: freqY.toFixed(4),
  };
}
