export const MIN_ZOOM_SCALE = 0.34;
export const MAX_ZOOM_SCALE = 7.5;
export const CAMERA_FAR_PLANE = 2800;

export const DEFAULT_DESKTOP_ENTRY_ZOOM = 1.25;
export const MAX_MOBILE_ENTRY_ZOOM = 2.25;
export const MAX_MOBILE_SECTOR_ZOOM = 1.45;

export const FREE_OFFSET_BOUNDS = {
  minX: -240,
  maxX: 240,
  minY: -140,
  maxY: 180,
  minZ: -240,
  maxZ: 240,
} as const;

export const BASE_FOG_DENSITY = 0.002;
export const MIN_ZOOM_OUT_FOG_DENSITY = 0.00055;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Computes the default resting zoom scale for the active view and viewport aspect ratio.
 * On entry (Sector 00 / Overview), pulls further back so the full 6-sector orbital
 * constellation is immediately visible—with extra zoom-out on portrait mobile screens.
 */
export function computeDefaultZoomScale(
  viewportWidth: number,
  viewportHeight: number,
  isEntryOrOverview: boolean
): number {
  const safeW = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1280;
  const safeH = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 720;
  const aspect = safeW / safeH;

  if (isEntryOrOverview) {
    if (aspect >= 1.25) {
      return DEFAULT_DESKTOP_ENTRY_ZOOM;
    }
    const portraitFactor = clamp((1.25 - aspect) / (1.25 - 0.48), 0, 1);
    return Number(
      (
        DEFAULT_DESKTOP_ENTRY_ZOOM +
        portraitFactor * (MAX_MOBILE_ENTRY_ZOOM - DEFAULT_DESKTOP_ENTRY_ZOOM)
      ).toFixed(3)
    );
  }

  if (aspect >= 1.0) {
    return 1.0;
  }
  const narrowFactor = clamp((1.0 - aspect) / (1.0 - 0.48), 0, 1);
  return Number((1.0 + narrowFactor * (MAX_MOBILE_SECTOR_ZOOM - 1.0)).toFixed(3));
}

/**
 * Computes the next multiplicative zoom scale with safe per-step clamping
 * across the expanded [MIN_ZOOM_SCALE, MAX_ZOOM_SCALE] range.
 */
export function computeNextZoomScale(currentScale: number, delta: number): number {
  const safeCurrent = Number.isFinite(currentScale) && currentScale > 0 ? currentScale : 1;
  const safeDelta = Number.isFinite(delta) ? clamp(delta, -0.65, 1.2) : 0;
  return clamp(safeCurrent * (1 + safeDelta), MIN_ZOOM_SCALE, MAX_ZOOM_SCALE);
}

/**
 * Converts a two-finger pinch distance change into a responsive zoom delta.
 * Pinching fingers closer together (nextDist < prevDist) produces a positive delta (zoom out).
 */
export function computePinchZoomDelta(prevDist: number, nextDist: number): number {
  if (!Number.isFinite(prevDist) || !Number.isFinite(nextDist) || prevDist <= 8) {
    return 0;
  }
  const ratio = (prevDist - nextDist) / prevDist;
  return clamp(ratio * 1.45, -0.55, 0.85);
}

/**
 * Smoothly reduces exponential fog density as the user zooms far out so the
 * entire 6-sector orbital constellation remains crisp and legible from deep space.
 */
export function computeFogDensityForZoom(zoomScale: number): number {
  const safeZoom = Number.isFinite(zoomScale) ? zoomScale : 1;
  const t = clamp((safeZoom - 1.2) / (MAX_ZOOM_SCALE - 1.2), 0, 1);
  return (1 - t) * BASE_FOG_DENSITY + t * MIN_ZOOM_OUT_FOG_DENSITY;
}

/**
 * Clamps Free 3D spatial translation coordinates inside the expanded cosmic bubble.
 */
export function clampFreeOffsetCoords(
  x: number,
  y: number,
  z: number
): { x: number; y: number; z: number } {
  return {
    x: clamp(x, FREE_OFFSET_BOUNDS.minX, FREE_OFFSET_BOUNDS.maxX),
    y: clamp(y, FREE_OFFSET_BOUNDS.minY, FREE_OFFSET_BOUNDS.maxY),
    z: clamp(z, FREE_OFFSET_BOUNDS.minZ, FREE_OFFSET_BOUNDS.maxZ),
  };
}
