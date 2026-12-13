import React, { useEffect, useRef, useState } from 'react';
import {
  NAV_LIQUID_DURATION_MS,
  computeLiquidWaveFrame,
  computeRelativeClickPoint,
} from '../utils/navLiquidWave';
import { findLiquidButtonTarget } from '../utils/globalLiquidButtons';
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
}

interface TrackedWave {
  id: number;
  el: HTMLElement;
  startedAt: number;
}

/**
 * Global Liquid Button Wave Engine:
 * Applies origin-aware liquid droplet ripples, specular fluid sweeps,
 * elastic jelly squish, and SVG displacement text-wave across every
 * button & interactive pill CTA across the application without mutating
 * any React-managed button children.
 */
export const LiquidButtonWaveController: React.FC = () => {
  const [ripples, setRipples] = useState<ActiveRipplePortal[]>([]);
  const turbulenceRef = useRef<SVGFETurbulenceElement | null>(null);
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
      }
    };

    const cleanupWave = (wave: TrackedWave) => {
      // Only remove the waving class if no newer wave owns the same element
      const stillOwned = trackedWavesRef.current.some(
        (other) => other.id !== wave.id && other.el === wave.el
      );
      if (!stillOwned && wave.el.isConnected) {
        wave.el.removeAttribute('data-lg-waving');
      }
      portalRefs.current.delete(wave.id);
    };

    const tick = (now: number) => {
      const remaining: TrackedWave[] = [];
      let newestProgress = 1;
      let latestStartedAt = -1;

      for (const wave of trackedWavesRef.current) {
        const elapsed = now - wave.startedAt;
        if (elapsed >= NAV_LIQUID_DURATION_MS + 40) {
          cleanupWave(wave);
          continue;
        }
        remaining.push(wave);

        if (wave.startedAt > latestStartedAt) {
          latestStartedAt = wave.startedAt;
          newestProgress = Math.min(1, elapsed / NAV_LIQUID_DURATION_MS);
        }

        // Keep portal bounds aligned with the button during scroll or squish
        const portalEl = portalRefs.current.get(wave.id);
        if (portalEl && wave.el.isConnected) {
          const r = wave.el.getBoundingClientRect();
          portalEl.style.left = `${r.left}px`;
          portalEl.style.top = `${r.top}px`;
          portalEl.style.width = `${r.width}px`;
          portalEl.style.height = `${r.height}px`;
        }
      }

      if (remaining.length !== trackedWavesRef.current.length) {
        const activeIds = new Set(remaining.map((w) => w.id));
        setRipples((prev) => prev.filter((item) => activeIds.has(item.id)));
      }
      trackedWavesRef.current = remaining;

      if (
        remaining.length > 0 &&
        displacementRef.current &&
        turbulenceRef.current
      ) {
        const intensity =
          useSiteSettingsStore.getState().settings.liquidWaveIntensity ?? 1.0;
        const frame = computeLiquidWaveFrame(newestProgress);
        turbulenceRef.current.setAttribute(
          'baseFrequency',
          `${frame.baseFreqX} ${frame.baseFreqY}`
        );
        displacementRef.current.setAttribute(
          'scale',
          `${(frame.displacementScale * intensity).toFixed(2)}`
        );
        rafIdRef.current = window.requestAnimationFrame(tick);
      } else {
        rafIdRef.current = 0;
        stopLoopIfIdle();
      }
    };

    const handleGlobalClick = (e: MouseEvent) => {
      if (reducedMotionQuery.matches) return;
      if (!useSiteSettingsStore.getState().settings.enableLiquidButtonWave) {
        return;
      }

      const targetBtn = findLiquidButtonTarget(e.target);
      if (!targetBtn) return;

      const rect = targetBtn.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const { xPercent, yPercent } = computeRelativeClickPoint(
        e.clientX,
        e.clientY,
        rect
      );

      // Restart CSS squish + wave animation cleanly on repeated rapid clicks
      targetBtn.removeAttribute('data-lg-waving');
      void targetBtn.offsetWidth;
      targetBtn.setAttribute('data-lg-waving', 'true');

      const computedRadius = window.getComputedStyle(targetBtn).borderRadius;
      const id = nextIdRef.current++;
      const wave: TrackedWave = {
        id,
        el: targetBtn,
        startedAt: performance.now(),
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
        },
      ]);

      if (!rafIdRef.current) {
        rafIdRef.current = window.requestAnimationFrame(tick);
      }
    };

    document.addEventListener('click', handleGlobalClick, { capture: true });

    return () => {
      document.removeEventListener('click', handleGlobalClick, { capture: true });
      if (rafIdRef.current) {
        window.cancelAnimationFrame(rafIdRef.current);
      }
      for (const wave of trackedWavesRef.current) {
        if (wave.el.isConnected) {
          wave.el.removeAttribute('data-lg-waving');
        }
      }
      trackedWavesRef.current = [];
      portalRefs.current.clear();
      if (displacementRef.current) {
        displacementRef.current.setAttribute('scale', '0');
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
          x="-20%"
          y="-50%"
          width="140%"
          height="200%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            ref={turbulenceRef}
            type="fractalNoise"
            baseFrequency="0.014 0.055"
            numOctaves={2}
            seed={5}
            result="globalLiquidNoise"
          />
          <feDisplacementMap
            ref={displacementRef}
            in="SourceGraphic"
            in2="globalLiquidNoise"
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
              } as React.CSSProperties
            }
            className="lg-global-ripple-portal"
          >
            <span className="lg-nav-ripple-burst" />
            <span className="lg-nav-sheen-sweep" />
          </div>
        ))}
      </div>
    </>
  );
};
