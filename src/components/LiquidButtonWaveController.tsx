import React, { useEffect, useRef, useState } from 'react';
import {
  NAV_LIQUID_DURATION_MS,
  computeLiquidWaveFrame,
  computeRelativeClickPoint,
} from '../utils/navLiquidWave';
import {
  computeLiquidRippleDiameter,
  findLiquidButtonTarget,
  resolveLiquidWaveMode,
} from '../utils/globalLiquidButtons';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';

interface ActiveRipplePortal {
  id: number;
  left: number;
  top: number;
  width: number;
  height: number;
  borderRadius: string;
  xPercent: number;
  yPercent: number;
  rippleSize: number;
}

interface TrackedWave {
  id: number;
  el: HTMLElement;
  capsuleEl: HTMLElement | null;
  startedAt: number;
  useSvgDisplacement: boolean;
}

/**
 * Global Liquid Button & Select Wave Engine:
 * Applies origin-aware dual concentric liquid droplet ripples, specular fluid sweeps,
 * elastic jelly squish, sympathetic glass capsule pulse, and traveling SVG water-wave
 * distortion so BOTH the glass surface AND text wave like liquid across every
 * navbar link, button, CTA pill, and <select> dropdown without mutating React children.
 */
export const LiquidButtonWaveController: React.FC = () => {
  const [ripples, setRipples] = useState<ActiveRipplePortal[]>([]);
  const turbulenceRef = useRef<SVGFETurbulenceElement | null>(null);
  const offsetRef = useRef<SVGFEOffsetElement | null>(null);
  const displacementRef = useRef<SVGFEDisplacementMapElement | null>(null);
  const portalRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const trackedWavesRef = useRef<TrackedWave[]>([]);
  const nextIdRef = useRef(1);
  const rafIdRef = useRef(0);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const reducedMotionQuery = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    );

    const stopLoopIfIdle = () => {
      if (trackedWavesRef.current.length === 0) {
        if (rafIdRef.current) {
          window.cancelAnimationFrame(rafIdRef.current);
          rafIdRef.current = 0;
        }
        if (displacementRef.current) {
          displacementRef.current.setAttribute('scale', '0');
        }
        if (offsetRef.current) {
          offsetRef.current.setAttribute('dx', '0');
          offsetRef.current.setAttribute('dy', '0');
        }
      }
    };

    const cleanupWave = (wave: TrackedWave) => {
      const stillOwned = trackedWavesRef.current.some(
        (other) => other.id !== wave.id && other.el === wave.el
      );
      if (!stillOwned && wave.el.isConnected) {
        wave.el.removeAttribute('data-lg-waving');
      }
      if (wave.capsuleEl) {
        const capsuleStillOwned = trackedWavesRef.current.some(
          (other) => other.id !== wave.id && other.capsuleEl === wave.capsuleEl
        );
        if (!capsuleStillOwned && wave.capsuleEl.isConnected) {
          wave.capsuleEl.removeAttribute('data-lg-capsule-wave');
        }
      }
      portalRefs.current.delete(wave.id);
    };

    const tick = (now: number) => {
      const remaining: TrackedWave[] = [];
      let newestDisplacementProgress = 1;
      let latestDisplacementStart = -1;

      for (const wave of trackedWavesRef.current) {
        const elapsed = now - wave.startedAt;
        if (elapsed >= NAV_LIQUID_DURATION_MS + 40) {
          cleanupWave(wave);
          continue;
        }
        remaining.push(wave);

        if (wave.useSvgDisplacement && wave.startedAt > latestDisplacementStart) {
          latestDisplacementStart = wave.startedAt;
          newestDisplacementProgress = Math.min(
            1,
            elapsed / NAV_LIQUID_DURATION_MS
          );
        }

        // Keep portal bounds aligned with the control during scroll or squish,
        // and hide immediately if occluded by a newly opened modal/drawer or unmounted.
        const portalEl = portalRefs.current.get(wave.id);
        if (portalEl) {
          if (!wave.el.isConnected) {
            portalEl.style.opacity = '0';
          } else {
            const r = wave.el.getBoundingClientRect();
            const cx = r.left + r.width / 2;
            const cy = r.top + r.height / 2;
            const topEl =
              r.width > 0 && r.height > 0
                ? document.elementFromPoint(cx, cy)
                : null;
            const visibleAtCenter =
              !!topEl && (topEl === wave.el || wave.el.contains(topEl));
            if (!visibleAtCenter) {
              portalEl.style.opacity = '0';
            } else {
              const progress = Math.min(1, elapsed / NAV_LIQUID_DURATION_MS);
              portalEl.style.opacity =
                progress > 0.72
                  ? String(Math.max(0, (1 - progress) / 0.28))
                  : '1';
              portalEl.style.left = `${r.left}px`;
              portalEl.style.top = `${r.top}px`;
              portalEl.style.width = `${r.width}px`;
              portalEl.style.height = `${r.height}px`;
            }
          }
        }
      }

      if (remaining.length !== trackedWavesRef.current.length) {
        const activeIds = new Set(remaining.map((w) => w.id));
        setRipples((prev) => prev.filter((item) => activeIds.has(item.id)));
      }
      trackedWavesRef.current = remaining;

      if (remaining.length > 0) {
        if (displacementRef.current && turbulenceRef.current) {
          if (latestDisplacementStart >= 0) {
            const intensity =
              useSiteSettingsStore.getState().settings.liquidWaveIntensity ??
              1.0;
            const frame = computeLiquidWaveFrame(newestDisplacementProgress);
            turbulenceRef.current.setAttribute(
              'baseFrequency',
              `${frame.baseFreqX} ${frame.baseFreqY}`
            );
            if (offsetRef.current) {
              offsetRef.current.setAttribute('dx', `${frame.offsetX}`);
              offsetRef.current.setAttribute('dy', `${frame.offsetY}`);
            }
            displacementRef.current.setAttribute(
              'scale',
              `${(frame.displacementScale * intensity).toFixed(2)}`
            );
          } else {
            displacementRef.current.setAttribute('scale', '0');
          }
        }
        rafIdRef.current = window.requestAnimationFrame(tick);
      } else {
        rafIdRef.current = 0;
        stopLoopIfIdle();
      }
    };

    const triggerWaveOnTarget = (
      targetEl: HTMLElement,
      clientX?: number,
      clientY?: number
    ) => {
      if (reducedMotionQuery.matches) return;
      if (targetEl.closest('.magma-shell, .magma-launcher-3d, .magma-side-drawer, [data-magma-eco="true"]')) {
        return;
      }
      if (!useSiteSettingsStore.getState().settings.enableLiquidButtonWave) {
        return;
      }

      const rect = targetEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const clickX =
        typeof clientX === 'number' && clientX > 0
          ? clientX
          : rect.left + rect.width / 2;
      const clickY =
        typeof clientY === 'number' && clientY > 0
          ? clientY
          : rect.top + rect.height / 2;

      const { xPercent, yPercent } = computeRelativeClickPoint(
        clickX,
        clickY,
        rect
      );
      const waveMode = resolveLiquidWaveMode(targetEl, rect);
      const rippleSize = computeLiquidRippleDiameter(rect);

      // Restart CSS squish + text wave animation cleanly on repeated rapid clicks
      targetEl.removeAttribute('data-lg-waving');
      void targetEl.offsetWidth;
      targetEl.setAttribute('data-lg-waving', waveMode);

      // Sympathetic liquid glass pulse on parent navbar / toolbar capsule
      const parentCapsule = targetEl.closest<HTMLElement>('.lg-surface');
      const capsuleEl =
        parentCapsule && parentCapsule !== targetEl ? parentCapsule : null;
      if (capsuleEl) {
        capsuleEl.removeAttribute('data-lg-capsule-wave');
        void capsuleEl.offsetWidth;
        capsuleEl.setAttribute('data-lg-capsule-wave', 'true');
      }

      const computedRadius = window.getComputedStyle(targetEl).borderRadius;
      const id = nextIdRef.current++;
      const wave: TrackedWave = {
        id,
        el: targetEl,
        capsuleEl,
        startedAt: performance.now(),
        useSvgDisplacement: waveMode === 'full',
      };

      trackedWavesRef.current = [
        ...trackedWavesRef.current.slice(-5),
        wave,
      ];

      setRipples((prev) => [
        ...prev.slice(-5),
        {
          id,
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
          borderRadius: computedRadius || '9999px',
          xPercent,
          yPercent,
          rippleSize,
        },
      ]);

      if (!rafIdRef.current) {
        rafIdRef.current = window.requestAnimationFrame(tick);
      }
    };

    const handleGlobalClick = (e: MouseEvent) => {
      const targetBtn = findLiquidButtonTarget(e.target);
      if (!targetBtn) return;
      triggerWaveOnTarget(targetBtn, e.clientX, e.clientY);
    };

    const handleGlobalChange = (e: Event) => {
      if (!(e.target instanceof HTMLSelectElement)) return;
      const targetSelect = findLiquidButtonTarget(e.target);
      if (!targetSelect) return;
      triggerWaveOnTarget(targetSelect);
    };

    const SHEEN_SELECTOR =
      '.lg-btn, .lg-btn--prominent, .lg-btn--adaptive, .lg-pill-btn';
    let activeSheenEl: HTMLElement | null = null;

    const clearActiveSheen = () => {
      if (activeSheenEl && activeSheenEl.isConnected) {
        activeSheenEl.style.setProperty('--ptr-active', '0');
      }
      activeSheenEl = null;
    };

    const handleGlobalPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || reducedMotionQuery.matches) return;
      if (!useSiteSettingsStore.getState().settings.enableLiquidButtonWave) {
        clearActiveSheen();
        return;
      }
      const nextEl =
        e.target instanceof Element
          ? e.target.closest<HTMLElement>(SHEEN_SELECTOR)
          : null;
      if (nextEl !== activeSheenEl) {
        clearActiveSheen();
        activeSheenEl = nextEl;
      }
      if (!activeSheenEl) return;
      const rect = activeSheenEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const { xPercent, yPercent } = computeRelativeClickPoint(
        e.clientX,
        e.clientY,
        rect
      );
      activeSheenEl.style.setProperty('--ptr-x', `${xPercent}%`);
      activeSheenEl.style.setProperty('--ptr-y', `${yPercent}%`);
      activeSheenEl.style.setProperty('--ptr-active', '1');
    };

    document.addEventListener('click', handleGlobalClick, { capture: true });
    document.addEventListener('change', handleGlobalChange, { capture: true });
    document.addEventListener('pointermove', handleGlobalPointerMove, {
      passive: true,
    });
    window.addEventListener('pointerout', clearActiveSheen, { passive: true });

    return () => {
      document.removeEventListener('click', handleGlobalClick, { capture: true });
      document.removeEventListener('change', handleGlobalChange, {
        capture: true,
      });
      document.removeEventListener('pointermove', handleGlobalPointerMove);
      window.removeEventListener('pointerout', clearActiveSheen);
      clearActiveSheen();
      if (rafIdRef.current) {
        window.cancelAnimationFrame(rafIdRef.current);
      }
      for (const wave of trackedWavesRef.current) {
        if (wave.el.isConnected) {
          wave.el.removeAttribute('data-lg-waving');
        }
        if (wave.capsuleEl && wave.capsuleEl.isConnected) {
          wave.capsuleEl.removeAttribute('data-lg-capsule-wave');
        }
      }
      trackedWavesRef.current = [];
      portalRefs.current.clear();
      if (displacementRef.current) {
        displacementRef.current.setAttribute('scale', '0');
      }
      if (offsetRef.current) {
        offsetRef.current.setAttribute('dx', '0');
        offsetRef.current.setAttribute('dy', '0');
      }
    };
  }, []);

  return (
    <>
      <svg
        width="0"
        height="0"
        aria-hidden="true"
        focusable="false"
        className="pointer-events-none fixed left-0 top-0 h-0 w-0 overflow-hidden"
      >
        <filter
          id="global-liquid-button-wave"
          x="-25%"
          y="-60%"
          width="150%"
          height="220%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            ref={turbulenceRef}
            type="fractalNoise"
            baseFrequency="0.0200 0.0880"
            numOctaves={2}
            seed={5}
            result="globalLiquidNoise"
          />
          <feOffset
            ref={offsetRef}
            in="globalLiquidNoise"
            dx={0}
            dy={0}
            result="globalLiquidFlow"
          />
          <feDisplacementMap
            ref={displacementRef}
            in="SourceGraphic"
            in2="globalLiquidFlow"
            scale={0}
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </svg>

      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[9999] overflow-hidden"
      >
        {ripples.map((r) => (
          <div
            key={r.id}
            ref={(node) => {
              if (node) {
                portalRefs.current.set(r.id, node);
              } else {
                portalRefs.current.delete(r.id);
              }
            }}
            style={
              {
                left: `${r.left}px`,
                top: `${r.top}px`,
                width: `${r.width}px`,
                height: `${r.height}px`,
                borderRadius: r.borderRadius,
                '--wave-x': `${r.xPercent}%`,
                '--wave-y': `${r.yPercent}%`,
                '--ripple-size': `${r.rippleSize}px`,
              } as React.CSSProperties
            }
            className="lg-global-ripple-portal"
          >
            <span className="lg-nav-ripple-burst" />
            <span className="lg-nav-ripple-burst lg-nav-ripple-burst--echo" />
            <span className="lg-nav-sheen-sweep" />
          </div>
        ))}
      </div>
    </>
  );
};
