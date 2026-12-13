import React, { useEffect, useLayoutEffect, useRef } from 'react';
import {
  createInitialLiquidSlideState,
  measureBoxInContainer,
  stepLiquidSlide,
  type LiquidBox,
  type LiquidSlideAxis,
  type LiquidSlideState,
} from '../utils/liquidSlidePhysics';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';

interface LiquidSliderIndicatorProps {
  containerRef: React.RefObject<HTMLElement | null>;
  activeKey: string | number | null;
  activeSelector?: string;
  itemSelector?: string;
  axis?: LiquidSlideAxis;
  variant?: 'dark' | 'adaptive';
  rounded?: 'full' | 'xl';
  autoScrollActive?: boolean;
  className?: string;
}

/**
 * Optical Liquid Glass Sliding Droplet Indicator:
 * Physically flows, stretches along its travel vector, refracts with luminous
 * edge glow, and settles with elastic jelly physics between active buttons/tabs.
 * Also renders a soft magnetic hover droplet that flows smoothly beneath the
 * pointer across sibling controls inside the same glass track.
 */
export const LiquidSliderIndicator: React.FC<LiquidSliderIndicatorProps> = ({
  containerRef,
  activeKey,
  activeSelector = '[data-liquid-active="true"]',
  itemSelector = 'button, a',
  axis = 'x',
  variant = 'dark',
  rounded = 'full',
  autoScrollActive = false,
  className = '',
}) => {
  const activePillRef = useRef<HTMLSpanElement | null>(null);
  const hoverPillRef = useRef<HTMLSpanElement | null>(null);
  const stateRef = useRef<LiquidSlideState | null>(null);
  const targetRef = useRef<LiquidBox | null>(null);
  const rafRef = useRef(0);
  const lastFrameRef = useRef(0);
  const enableLiquidWave = useSiteSettingsStore(
    (s) => s.settings.enableLiquidButtonWave
  );

  const paintActivePill = (st: LiquidSlideState, visible: boolean) => {
    const pill = activePillRef.current;
    if (!pill) return;
    if (!visible || st.width <= 0 || st.height <= 0) {
      pill.style.opacity = '0';
      return;
    }
    pill.style.opacity = '1';
    pill.style.width = `${st.width.toFixed(2)}px`;
    pill.style.height = `${st.height.toFixed(2)}px`;
    pill.style.transform = `translate3d(${st.x.toFixed(2)}px, ${st.y.toFixed(2)}px, 0) scale(${st.scaleX}, ${st.scaleY}) skewX(${st.skewX}deg)`;
    pill.style.setProperty('--slide-energy', st.energy.toFixed(3));
  };

  const measureElementInContainer = (
    container: HTMLElement,
    el: HTMLElement
  ): LiquidBox | null => {
    // Walk offsetParent chain to container so CSS click-squish transforms and RTL scroll never distort coordinates
    let x = 0;
    let y = 0;
    let curr: HTMLElement | null = el;
    let reachedContainer = false;
    while (curr) {
      if (curr === container) {
        reachedContainer = true;
        break;
      }
      x += curr.offsetLeft;
      y += curr.offsetTop;
      const parent = curr.offsetParent as HTMLElement | null;
      if (!parent) break;
      curr = parent;
    }
    if (reachedContainer && el.offsetWidth > 0 && el.offsetHeight > 0) {
      return {
        x,
        y,
        width: el.offsetWidth,
        height: el.offsetHeight,
      };
    }

    const cRect = container.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    if (eRect.width <= 0 || eRect.height <= 0 || cRect.width <= 0) {
      return null;
    }
    return measureBoxInContainer(
      eRect,
      cRect,
      container.scrollLeft,
      container.scrollTop
    );
  };

  useLayoutEffect(() => {
    const container =
      containerRef.current ?? activePillRef.current?.parentElement ?? null;
    if (!container) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animateMotion = enableLiquidWave && !reducedMotion;

    const measureActive = (): { box: LiquidBox; el: HTMLElement } | null => {
      const activeEl = container.querySelector<HTMLElement>(activeSelector);
      if (!activeEl) return null;
      const box = measureElementInContainer(container, activeEl);
      if (!box) return null;
      return { el: activeEl, box };
    };

    const tick = (now: number) => {
      const target = targetRef.current;
      const current = stateRef.current;
      if (!target || !current) {
        rafRef.current = 0;
        return;
      }
      const dtMs = now - lastFrameRef.current;
      lastFrameRef.current = now;
      const next = stepLiquidSlide(current, target, dtMs, axis);
      stateRef.current = next;
      paintActivePill(next, true);

      if (!next.isSettled) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = 0;
      }
    };

    const syncToActive = (immediate: boolean) => {
      const measured = measureActive();
      if (!measured) {
        targetRef.current = null;
        if (stateRef.current) {
          paintActivePill(stateRef.current, false);
        } else if (activePillRef.current) {
          activePillRef.current.style.opacity = '0';
        }
        return;
      }

      if (autoScrollActive && axis === 'x') {
        try {
          measured.el.scrollIntoView({
            behavior: animateMotion && !immediate ? 'smooth' : 'auto',
            block: 'nearest',
            inline: 'center',
          });
        } catch {
          // Ignore if scrollIntoView options unsupported
        }
      }

      targetRef.current = measured.box;

      if (immediate || !animateMotion || !stateRef.current) {
        const snapped = createInitialLiquidSlideState(measured.box);
        stateRef.current = snapped;
        paintActivePill(snapped, true);
        if (rafRef.current) {
          window.cancelAnimationFrame(rafRef.current);
          rafRef.current = 0;
        }
        return;
      }

      if (!rafRef.current) {
        lastFrameRef.current = performance.now();
        rafRef.current = window.requestAnimationFrame(tick);
      }
    };

    // First mount snaps directly; subsequent activeKey changes glide & stretch like liquid
    const isInitial = stateRef.current === null;
    syncToActive(isInitial);

    let lastContainerW = Math.round(container.clientWidth);
    let lastContainerH = Math.round(container.clientHeight);

    const handleResize = () => syncToActive(true);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        const nextW = Math.round(container.clientWidth);
        const nextH = Math.round(container.clientHeight);
        // Ignore ResizeObserver's initial fire when container size did not actually change
        if (
          nextW === lastContainerW &&
          nextH === lastContainerH &&
          stateRef.current !== null
        ) {
          return;
        }
        lastContainerW = nextW;
        lastContainerH = nextH;
        if (nextW > 0 && nextH > 0) {
          syncToActive(true);
        }
      });
      ro.observe(container);
    }
    window.addEventListener('resize', handleResize, { passive: true });

    // Re-sync after web fonts settle on initial mount only
    const fontSettleTimer = isInitial
      ? window.setTimeout(() => {
          if (!rafRef.current) syncToActive(true);
        }, 280)
      : undefined;

    return () => {
      if (fontSettleTimer !== undefined) window.clearTimeout(fontSettleTimer);
      ro?.disconnect();
      window.removeEventListener('resize', handleResize);
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, [
    containerRef,
    activeKey,
    activeSelector,
    axis,
    autoScrollActive,
    enableLiquidWave,
  ]);

  // Magnetic Liquid Hover Droplet across sibling buttons inside the container
  useEffect(() => {
    const container =
      containerRef.current ?? activePillRef.current?.parentElement ?? null;
    const hoverEl = hoverPillRef.current;
    if (!container || !hoverEl) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!enableLiquidWave || reducedMotion) {
      hoverEl.style.opacity = '0';
      return;
    }

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>(
        itemSelector
      );
      if (!target || !container.contains(target)) {
        hoverEl.style.opacity = '0';
        return;
      }
      if (target.getAttribute('data-liquid-active') === 'true') {
        hoverEl.style.opacity = '0';
        return;
      }

      const box = measureElementInContainer(container, target);
      if (!box) return;

      hoverEl.style.width = `${box.width.toFixed(1)}px`;
      hoverEl.style.height = `${box.height.toFixed(1)}px`;
      hoverEl.style.transform = `translate3d(${box.x.toFixed(1)}px, ${box.y.toFixed(1)}px, 0)`;
      hoverEl.style.opacity = '1';
    };

    const handlePointerLeave = () => {
      hoverEl.style.opacity = '0';
    };

    container.addEventListener('pointermove', handlePointerMove, {
      passive: true,
    });
    container.addEventListener('pointerleave', handlePointerLeave, {
      passive: true,
    });

    return () => {
      container.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [containerRef, itemSelector, enableLiquidWave]);

  const radiusClass = rounded === 'xl' ? 'rounded-xl' : 'rounded-full';
  const variantClass =
    variant === 'adaptive'
      ? 'lg-liquid-slider-pill--adaptive'
      : 'lg-liquid-slider-pill--dark';

  return (
    <>
      <span
        ref={hoverPillRef}
        aria-hidden="true"
        className={`lg-liquid-hover-blob ${
          variant === 'adaptive' ? 'lg-liquid-hover-blob--adaptive' : ''
        } ${radiusClass}`}
      />
      <span
        ref={activePillRef}
        aria-hidden="true"
        data-testid="liquid-slider-pill"
        className={`lg-liquid-slider-pill ${variantClass} ${radiusClass} ${className}`}
      />
    </>
  );
};
