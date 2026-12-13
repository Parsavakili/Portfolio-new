export const LIQUID_BUTTON_SELECTOR = [
  'button',
  '[role="button"]',
  'a.lg-item',
  'a.lg-pill-btn',
  'a.lg-btn',
  'a.lg-btn--prominent',
  'a.lg-btn--adaptive',
  'a.lg-chip',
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

/**
 * Determines whether a clicked button / interactive pill should receive the
 * global liquid splash + waving-text effect. Excludes disabled controls,
 * tiny <18px stepper dots, giant multi-line project cards, and HUD sector tabs
 * that already render their own word-staggered liquid wave.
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

  // Exclude inline unstyled heading link buttons (e.g., <h3><button>Title</button></h3>)
  const isStyledButton =
    el.classList.contains('lg-item') ||
    el.classList.contains('lg-pill-btn') ||
    el.classList.contains('lg-btn') ||
    el.classList.contains('lg-btn--prominent') ||
    el.classList.contains('lg-btn--adaptive') ||
    el.classList.contains('lg-chip');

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
 * Resolves the nearest eligible liquid-button ancestor from an event target.
 */
export function findLiquidButtonTarget(startNode: EventTarget | null): HTMLElement | null {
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
