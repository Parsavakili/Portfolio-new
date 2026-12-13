export const LIQUID_BUTTON_SELECTOR = [
  'button',
  'select',
  '[role="button"]',
  'nav a',
  'a.lg-item',
  'a.lg-pill-btn',
  'a.lg-btn',
  'a.lg-btn--prominent',
  'a.lg-btn--adaptive',
  'a.lg-chip',
  '.lg-select',
  '.lg-select--adaptive',
].join(', ');

export interface ElementRectLike {
  width: number;
  height: number;
}

export interface LiquidButtonElementLike {
  tagName: string;
  hasAttribute: (name: string) => boolean;
  getAttribute: (name: string) => string | null;
  classList: { contains: (cls: string) => boolean };
  closest?: (selector: string) => unknown;
}

export type LiquidWaveMode = 'full' | 'compact';

/**
 * Determines whether a clicked button, interactive pill, or select control
 * should receive the global liquid splash + elastic wave effect. Excludes
 * disabled controls, tiny <18px stepper dots, giant multi-line project cards,
 * and HUD sector tabs that already render their own word-staggered wave.
 */
export function isEligibleLiquidButton(
  el: LiquidButtonElementLike | null,
  rect?: ElementRectLike
): boolean {
  if (!el) return false;
  if (el.hasAttribute('disabled')) return false;
  if (el.getAttribute('aria-disabled') === 'true') return false;
  if (el.getAttribute('data-no-liquid') === 'true') return false;
  if (el.getAttribute('data-liquid-nav') === 'true') return false;

  // Exclude full-card wrappers (e.g., 3D HUD project card tiles)
  if (el.classList.contains('lg-tile')) return false;

  const isSelect = el.tagName.toUpperCase() === 'SELECT';

  // Exclude inline unstyled heading link buttons (e.g., <h3><button>Title</button></h3>)
  const isStyledButton =
    isSelect ||
    el.classList.contains('lg-item') ||
    el.classList.contains('lg-pill-btn') ||
    el.classList.contains('lg-btn') ||
    el.classList.contains('lg-btn--prominent') ||
    el.classList.contains('lg-btn--adaptive') ||
    el.classList.contains('lg-chip') ||
    el.classList.contains('lg-select') ||
    el.classList.contains('lg-select--adaptive');

  if (el.closest?.('h1, h2, h3, h4') && !isStyledButton) {
    return false;
  }

  if (rect) {
    if (!Number.isFinite(rect.width) || !Number.isFinite(rect.height)) {
      return false;
    }
    // Skip tiny indicator dots (<18px) or giant full-width non-button panels (>120px tall)
    if (rect.width < 18 || rect.height < 18) return false;
    if (rect.height > 120 && !isStyledButton) return false;
  }

  return true;
}

/**
 * Computes a proportional droplet ripple diameter (in px) so wide checkout
 * buttons and compact icon buttons both get a physically balanced splash.
 */
export function computeLiquidRippleDiameter(rect?: ElementRectLike): number {
  if (!rect || !Number.isFinite(rect.width) || !Number.isFinite(rect.height)) {
    return 78;
  }
  const longestSide = Math.max(rect.width, rect.height);
  if (longestSide <= 0) return 78;
  return Math.round(Math.min(340, Math.max(44, longestSide * 0.92)));
}

/**
 * Selects whether a waving control should use the full SVG displacement wave
 * or the compact squish + portal ripple mode. Compact square icon buttons and
 * native <select> controls avoid SVG displacement so icons never clip and
 * native OS select popups stay crisp.
 */
export function resolveLiquidWaveMode(
  el: Pick<LiquidButtonElementLike, 'tagName'>,
  rect?: ElementRectLike
): LiquidWaveMode {
  if (el.tagName.toUpperCase() === 'SELECT') {
    return 'compact';
  }
  if (rect && Number.isFinite(rect.width) && Number.isFinite(rect.height)) {
    if (rect.width <= 38 && rect.height <= 38) {
      return 'compact';
    }
  }
  return 'full';
}

/**
 * Resolves the nearest eligible liquid-button or liquid-select ancestor from
 * an event target.
 */
export function findLiquidButtonTarget(
  startNode: EventTarget | null
): HTMLElement | null {
  if (typeof Element === 'undefined' || !startNode) return null;

  let baseEl: Element | null = null;
  if (startNode instanceof Element) {
    baseEl = startNode;
  } else if (typeof Node !== 'undefined' && startNode instanceof Node) {
    baseEl = startNode.parentElement;
  }

  if (!baseEl) return null;
  const candidate = baseEl.closest(LIQUID_BUTTON_SELECTOR);
  if (!(candidate instanceof HTMLElement)) return null;

  const rect = candidate.getBoundingClientRect();
  return isEligibleLiquidButton(candidate, rect) ? candidate : null;
}
