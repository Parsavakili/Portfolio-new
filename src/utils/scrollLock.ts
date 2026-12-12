import { useEffect } from 'react';

let lockCount = 0;
let savedHtmlOverflow = '';
let savedBodyOverflow = '';
let savedBodyPaddingRight = '';
let savedHtmlOverscroll = '';
let savedBodyOverscroll = '';

/**
 * Reference-counted scroll lock for stacked modals/drawers.
 * Prevents background page scroll and scroll-chaining without breaking when
 * two dialogs overlap (e.g. Cart Drawer -> Payment Portal -> Invoice).
 */
export function acquireBodyScrollLock(): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return () => undefined;
  }

  if (lockCount === 0) {
    const docEl = document.documentElement;
    const body = document.body;
    savedHtmlOverflow = docEl.style.overflow;
    savedBodyOverflow = body.style.overflow;
    savedBodyPaddingRight = body.style.paddingRight;
    savedHtmlOverscroll = docEl.style.overscrollBehavior;
    savedBodyOverscroll = body.style.overscrollBehavior;

    const vvScale = window.visualViewport?.scale ?? 1;
    const scrollbarWidth = window.innerWidth - docEl.clientWidth;
    if (vvScale <= 1.01 && scrollbarWidth > 0 && scrollbarWidth < 32) {
      const computedPad = Number.parseFloat(
        window.getComputedStyle(body).paddingRight || '0'
      );
      body.style.paddingRight = `${computedPad + scrollbarWidth}px`;
    }

    docEl.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    docEl.style.overscrollBehavior = 'none';
    body.style.overscrollBehavior = 'none';
  }

  lockCount += 1;
  let released = false;

  return () => {
    if (released) return;
    released = true;
    lockCount = Math.max(0, lockCount - 1);
    if (lockCount === 0) {
      const docEl = document.documentElement;
      const body = document.body;
      docEl.style.overflow = savedHtmlOverflow;
      body.style.overflow = savedBodyOverflow;
      body.style.paddingRight = savedBodyPaddingRight;
      docEl.style.overscrollBehavior = savedHtmlOverscroll;
      body.style.overscrollBehavior = savedBodyOverscroll;
    }
  };
}

/**
 * React hook that acquires a reference-counted body scroll lock whenever `active` is true.
 */
export function useBodyScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return undefined;
    return acquireBodyScrollLock();
  }, [active]);
}
