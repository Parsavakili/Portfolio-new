import React, { useEffect } from 'react';
import {
  INITIAL_SCROLL_LIQUID_STATE,
  computeScrollImpulse,
  computeScrollProgress,
  stepScrollLiquidState,
  type ScrollLiquidState,
} from '../utils/scrollLiquidPhysics';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';

const REVEAL_SELECTOR = '.reveal-section, .lg-scroll-reveal';

/**
 * Global Scroll Liquid Controller:
 * 1. Tracks both window scrolling and inner scrollable containers (modals,
 *    drawers, 3D HUD panel) to smoothly drive CSS variables (`--scroll-progress`,
 *    `--scroll-velocity`, `--scroll-energy`, `--scroll-sheen-x`, `--scroll-sheen-y`)
 *    across all Liquid Glass surfaces with 0% idle CPU when settled.
 * 2. Observes all `.reveal-section` and `.lg-scroll-reveal` elements across
 *    every view (2D Portfolio, Standalone Store, Modals, Custom Sections) and
 *    triggers fluid meniscus reveals while clearing `transform` on settle so
 *    nested `backdrop-filter` never breaks.
 */
export const ScrollLiquidController: React.FC = () => {
  const enableScrollReveal = useSiteSettingsStore(
    (s) => s.settings.enableScrollReveal
  );

  // Part 1: Velocity-driven Liquid Glass scroll refraction & sheen physics
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const root = document.documentElement;
    const reducedMotionQuery = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    );

    let state: ScrollLiquidState = { ...INITIAL_SCROLL_LIQUID_STATE };
    let targetProgress = computeScrollProgress(
      window.scrollY,
      document.documentElement.scrollHeight,
      window.innerHeight
    );
    let pendingImpulse = 0;
    let lastWindowY = window.scrollY;
    let lastScrollTime = performance.now();
    let lastFrameTime = performance.now();
    let rafId = 0;

    // Track last scrollTop per inner scrollable container without leaking nodes
    const innerScrollTops = new WeakMap<Element, number>();

    const applyVarsToRoot = (next: ScrollLiquidState) => {
      root.style.setProperty('--scroll-progress', next.progress.toFixed(4));
      root.style.setProperty('--scroll-velocity', next.velocity.toFixed(4));
      root.style.setProperty('--scroll-energy', next.energy.toFixed(4));
      root.style.setProperty('--scroll-sheen-x', `${next.sheenX}%`);
      root.style.setProperty('--scroll-sheen-y', `${next.sheenY}%`);
      if (next.energy > 0.04) {
        root.setAttribute('data-scrolling', 'true');
      } else {
        root.removeAttribute('data-scrolling');
      }
    };

    // Initialize clean baseline variables
    state = { ...INITIAL_SCROLL_LIQUID_STATE, progress: targetProgress };
    applyVarsToRoot(state);

    const tick = (now: number) => {
      const dtMs = now - lastFrameTime;
      lastFrameTime = now;

      const impulse = pendingImpulse;
      pendingImpulse = 0;

      state = stepScrollLiquidState(state, targetProgress, impulse, dtMs);
      applyVarsToRoot(state);

      if (!state.isSettled) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const scheduleLoop = () => {
      if (!rafId) {
        lastFrameTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handleWindowScroll = () => {
      const now = performance.now();
      const y = window.scrollY;
      const deltaY = y - lastWindowY;
      const dtMs = Math.max(8, now - lastScrollTime);
      lastWindowY = y;
      lastScrollTime = now;

      targetProgress = computeScrollProgress(
        y,
        document.documentElement.scrollHeight,
        window.innerHeight
      );

      if (reducedMotionQuery.matches) {
        state = {
          progress: targetProgress,
          velocity: 0,
          energy: 0,
          sheenX: 22,
          sheenY: Number((targetProgress * 100).toFixed(2)),
          isSettled: true,
        };
        applyVarsToRoot(state);
        return;
      }

      pendingImpulse = computeScrollImpulse(deltaY, dtMs);
      scheduleLoop();
    };

    // Captured scroll handles inner scrollable containers (Admin modal, Cart drawer, 3D HUD panel)
    const handleCapturedScroll = (event: Event) => {
      const target = event.target;
      if (
        !(target instanceof HTMLElement) ||
        target === document.documentElement ||
        target === document.body
      ) {
        return;
      }
      if (reducedMotionQuery.matches) return;

      const now = performance.now();
      const prevTop = innerScrollTops.get(target) ?? target.scrollTop;
      const nextTop = target.scrollTop;
      innerScrollTops.set(target, nextTop);

      const deltaY = nextTop - prevTop;
      if (Math.abs(deltaY) < 0.5) return;

      const dtMs = Math.max(8, now - lastScrollTime);
      lastScrollTime = now;

      pendingImpulse = computeScrollImpulse(deltaY, dtMs);
      scheduleLoop();
    };

    window.addEventListener('scroll', handleWindowScroll, { passive: true });
    document.addEventListener('scroll', handleCapturedScroll, {
      passive: true,
      capture: true,
    });

    return () => {
      window.removeEventListener('scroll', handleWindowScroll);
      document.removeEventListener('scroll', handleCapturedScroll, {
        capture: true,
      });
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      root.removeAttribute('data-scrolling');
    };
  }, []);

  // Part 2: Site-wide IntersectionObserver + MutationObserver for liquid scroll reveals
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const revealAllImmediately = () => {
      document.querySelectorAll<HTMLElement>(REVEAL_SELECTOR).forEach((el) => {
        el.classList.add('is-visible');
      });
    };

    if (
      !enableScrollReveal ||
      reducedMotion ||
      typeof IntersectionObserver === 'undefined'
    ) {
      revealAllImmediately();
      return;
    }

    const observed = new WeakSet<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight * 0.96) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.04, rootMargin: '0px 0px -16px 0px' }
    );

    const revealVisibleInViewport = (rootNode: ParentNode = document) => {
      const candidates = rootNode.querySelectorAll<HTMLElement>(
        '.reveal-section:not(.is-visible), .lg-scroll-reveal:not(.is-visible)'
      );
      if (candidates.length === 0) return;
      const viewportH = window.innerHeight || 900;

      candidates.forEach((el) => {
        const rect = el.getBoundingClientRect();
        // Reveal if inside viewport OR scrolled past (handles fast jumps & #anchor links)
        if (rect.top < viewportH * 0.96 && (rect.height > 0 || rect.bottom <= viewportH)) {
          el.classList.add('is-visible');
          io.unobserve(el);
          return;
        }
        if (!observed.has(el)) {
          observed.add(el);
          io.observe(el);
        }
      });
    };

    revealVisibleInViewport(document);

    // Passive scroll sweep guarantees content-visibility:auto or rapid anchor jumps
    // never leave a section stuck invisible.
    let scrollSweepRaf = 0;
    const onScrollSweep = () => {
      if (scrollSweepRaf) return;
      scrollSweepRaf = window.requestAnimationFrame(() => {
        scrollSweepRaf = 0;
        revealVisibleInViewport(document);
      });
    };
    window.addEventListener('scroll', onScrollSweep, { passive: true });
    window.addEventListener('resize', onScrollSweep, { passive: true });

    // Watch for lazy views (2D Portfolio, Standalone Store, category switches, modals)
    const mo = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const node of Array.from(m.addedNodes)) {
          if (!(node instanceof HTMLElement)) continue;
          if (node.matches(REVEAL_SELECTOR)) {
            if (!node.classList.contains('is-visible')) {
              const rect = node.getBoundingClientRect();
              if (rect.height > 0 && rect.top < (window.innerHeight || 900) * 0.96) {
                node.classList.add('is-visible');
              } else if (!observed.has(node)) {
                observed.add(node);
                io.observe(node);
              }
            }
          }
          if (node.childElementCount > 0) {
            revealVisibleInViewport(node);
          }
        }
      }
    });

    mo.observe(document.body, { childList: true, subtree: true });

    // Safety sweep after layout/font settle so nothing above-fold stays hidden
    const sweepTimer = window.setTimeout(() => {
      revealVisibleInViewport(document);
    }, 260);

    return () => {
      window.clearTimeout(sweepTimer);
      if (scrollSweepRaf) window.cancelAnimationFrame(scrollSweepRaf);
      window.removeEventListener('scroll', onScrollSweep);
      window.removeEventListener('resize', onScrollSweep);
      mo.disconnect();
      io.disconnect();
    };
  }, [enableScrollReveal]);

  return null;
};
