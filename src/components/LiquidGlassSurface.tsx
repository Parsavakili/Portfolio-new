import React, { useEffect, useId, useRef } from 'react';

interface NavigatorUADataLike {
  brands?: Array<{ brand: string; version?: string }>;
}

/**
 * Generates an sRGB signed-distance-field (SDF) rounded-rectangle displacement
 * map data URL where R encodes X displacement and G encodes Y displacement:
 * - Neutral 128 in the flat interior so text/content stays undistorted.
 * - Quadratic rim curve (`t * t`) within `bezel` pixels of the rounded edge so
 *   background pixels bend like a thick convex lens near the rim.
 */
const displacementCache = new Map<string, string>();

function getDisplacementMapUrl(
  width: number,
  height: number,
  radius: number,
  bezel: number
): string {
  // Compute the displacement map at half resolution capped to 192x96:
  // SVG <feImage preserveAspectRatio="none"> upscales smoothly, cutting CPU SDF work by 4x-16x.
  const scaleFactor = Math.min(0.5, 192 / Math.max(1, width), 96 / Math.max(1, height));
  const w = Math.max(8, Math.round(width * scaleFactor));
  const h = Math.max(8, Math.round(height * scaleFactor));
  const r = Math.min(
    Math.round(radius * scaleFactor),
    Math.floor(Math.min(w, h) / 2)
  );
  const b = Math.max(
    2,
    Math.min(Math.round(bezel * scaleFactor), Math.floor(Math.min(w, h) / 2))
  );
  const key = `${w}x${h}:r${r}:b${b}`;

  const cached = displacementCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(w, h);
  const halfW = w / 2;
  const halfH = h / 2;

  const sdf = (x: number, y: number): number => {
    const qx = Math.abs(x - halfW) - (halfW - r);
    const qy = Math.abs(y - halfH) - (halfH - r);
    return (
      Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
      Math.min(Math.max(qx, qy), 0) -
      r
    );
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const inset = -sdf(x, y);
      let dx = 0;
      let dy = 0;
      if (inset > 0 && inset < b) {
        const nx = sdf(x + 1, y) - sdf(x - 1, y);
        const ny = sdf(x, y + 1) - sdf(x, y - 1);
        const len = Math.hypot(nx, ny) || 1;
        const t = 1 - inset / b;
        const strength = t * t;
        dx = (-nx / len) * strength;
        dy = (-ny / len) * strength;
      }
      const idx = (y * w + x) * 4;
      img.data[idx] = Math.round(128 + dx * 127);
      img.data[idx + 1] = Math.round(128 + dy * 127);
      img.data[idx + 2] = 128;
      img.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const url = canvas.toDataURL();
  if (displacementCache.size > 48) {
    const firstKey = displacementCache.keys().next().value;
    if (firstKey) displacementCache.delete(firstKey);
  }
  displacementCache.set(key, url);
  return url;
}

function canRenderSvgBackdropRefraction(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  // Every browser on iOS/iPadOS uses WebKit unless in EU alt-engine mode; guard UA.
  if (/iPad|iPhone|iPod/.test(navigator.userAgent)) {
    return false;
  }
  // Keep mobile & touch viewports on crisp Tier 1 CSS glass (no SVG displacement warp or GPU jank)
  if (
    window.innerWidth < 768 ||
    window.matchMedia('(hover: none) and (pointer: coarse)').matches
  ) {
    return false;
  }
  const uaData = (navigator as Navigator & { userAgentData?: NavigatorUADataLike })
    .userAgentData;
  return uaData?.brands?.some((b) => b.brand === 'Chromium') ?? false;
}

export interface LiquidGlassSurfaceProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'div' | 'nav' | 'header' | 'footer' | 'aside';
  variant?: 'dark' | 'adaptive';
  prominent?: boolean;
  /** Corner radius in px used for SDF lens curvature (default 999 for pills, 20 for cards) */
  radius?: number;
  /** Rim bezel thickness in px where refraction bends background pixels (default 14) */
  bezel?: number;
  /** Displacement scale in px (default 26) */
  scale?: number;
  /** Optional external ref to the rendered surface DOM element */
  surfaceRef?: React.RefObject<HTMLElement | null>;
}

export const LiquidGlassSurface: React.FC<LiquidGlassSurfaceProps> = ({
  as: Component = 'div',
  variant = 'dark',
  prominent = false,
  radius = 999,
  bezel = 14,
  scale = 26,
  surfaceRef,
  className = '',
  style,
  children,
  ...rest
}) => {
  const rawId = useId();
  const filterId = `lg-refract-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const elRef = useRef<HTMLElement | null>(null);
  const feImageRef = useRef<SVGFEImageElement | null>(null);

  const assignSurfaceRef = (node: HTMLElement | null) => {
    elRef.current = node;
    if (surfaceRef && 'current' in surfaceRef) {
      (surfaceRef as React.MutableRefObject<HTMLElement | null>).current = node;
    }
  };

  useEffect(() => {
    const el = elRef.current;
    const feImg = feImageRef.current;
    if (!el || !feImg) return;

    const isChromium = canRenderSvgBackdropRefraction();
    if (!isChromium) {
      el.classList.remove('lg-is-refracting');
      el.style.removeProperty('--lg-filter');
      return;
    }

    const solidQuery = window.matchMedia(
      '(prefers-reduced-transparency: reduce), (prefers-contrast: more)'
    );

    let idleHandle: number | undefined;
    let initTimer: number | undefined;
    let debounceTimer: number | undefined;

    const updateLens = () => {
      if (solidQuery.matches) {
        el.classList.remove('lg-is-refracting');
        el.style.removeProperty('--lg-filter');
        return;
      }

      const rect = el.getBoundingClientRect();
      if (rect.width < 56 || rect.height < 28) {
        el.classList.remove('lg-is-refracting');
        el.style.removeProperty('--lg-filter');
        return;
      }

      const effectiveRadius = Math.min(
        radius,
        Math.floor(Math.min(rect.width, rect.height) / 2)
      );
      const dataUrl = getDisplacementMapUrl(
        rect.width,
        rect.height,
        effectiveRadius,
        bezel
      );
      if (!dataUrl) return;

      feImg.setAttribute('width', `${Math.round(rect.width)}`);
      feImg.setAttribute('height', `${Math.round(rect.height)}`);
      feImg.setAttribute('href', dataUrl);
      el.style.setProperty('--lg-filter', `url(#${filterId})`);
      el.classList.add('lg-is-refracting');
    };

    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      idleHandle = w.requestIdleCallback(updateLens, { timeout: 250 });
    } else {
      initTimer = window.setTimeout(updateLens, 60);
    }

    const observer = new ResizeObserver(() => {
      window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(updateLens, 120);
    });
    observer.observe(el);

    const handlePrefChange = () => updateLens();
    solidQuery.addEventListener('change', handlePrefChange);

    return () => {
      if (idleHandle !== undefined) w.cancelIdleCallback?.(idleHandle);
      window.clearTimeout(initTimer);
      window.clearTimeout(debounceTimer);
      observer.disconnect();
      solidQuery.removeEventListener('change', handlePrefChange);
    };
  }, [bezel, filterId, radius]);

  const variantClass =
    variant === 'adaptive' ? 'lg-surface lg-surface--adaptive' : 'lg-surface';
  const prominentClass = prominent ? 'lg-surface--prominent' : '';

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
          id={filterId}
          x="0%"
          y="0%"
          width="100%"
          height="100%"
          colorInterpolationFilters="sRGB"
        >
          <feImage
            ref={feImageRef}
            x="0"
            y="0"
            preserveAspectRatio="none"
            result="map"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="map"
            scale={scale}
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </svg>
      {React.createElement(
        Component,
        {
          ref: assignSurfaceRef,
          className: `${variantClass} ${prominentClass} ${className}`.trim(),
          style,
          ...rest,
        },
        children
      )}
    </>
  );
};
