export interface SilkHeroMountResult {
  (): void;
}

export interface SilkHeroGlobalApi {
  mount: (root: HTMLElement) => SilkHeroMountResult;
}

declare global {
  interface Window {
    SilkHero?: SilkHeroGlobalApi;
  }
}

const MAX_X = 0.9;
const MAX_Y = 0.75;
const LIGHT_Z = 0.85;
const REST_X = 0.7;
const REST_Y = 0.45;
const MAX_PIXELS = 1_200_000;
const MAX_DPR = 1.5;

const VERTEX_SHADER = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision highp float;

varying vec2 v_uv;
uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_light;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float lowFreqWarp(vec2 p, float t) {
  vec2 drift = vec2(t * 0.04, -t * 0.029);
  float n1 = vnoise(p * 0.68 + drift);
  float n2 = vnoise(p * 1.28 - drift * 0.75 + vec2(9.4, 3.7));
  return (n1 * 0.68 + n2 * 0.32) * 2.0 - 1.0;
}

float satinHeight(vec2 p, float t) {
  float wA = lowFreqWarp(p, t);
  float wB = lowFreqWarp(p + vec2(5.2, -3.8), t * 0.88);
  vec2 q = p + 0.34 * vec2(wA, wB);

  // Broad crossing satin folds (frequencies ~2.1 and ~1.1 rad/unit) + gentle third ripple
  float f1 = sin(dot(q, vec2(1.82, 1.05)) + t * 0.12);
  float f2 = sin(dot(q, vec2(-0.62, 0.91)) - t * 0.09 + 1.15);
  float f3 = sin(dot(q, vec2(1.18, -1.32)) + t * 0.07 + 2.4) * 0.24;
  float ridges = f1 * 0.52 + f2 * 0.44 + f3;

  // Deep diagonal Gaussian trough cutting across the folds and swaying slowly over time
  float sway = 0.14 * sin(t * 0.11 + p.x * 0.65) + 0.09 * wA;
  float diagDist = dot(q - vec2(0.12, 0.06), normalize(vec2(0.68, -0.73))) + sway;
  float trough = -0.92 * exp(-(diagDist * diagDist) / 0.145);

  return ridges * 0.56 + trough;
}

void main() {
  float aspect = u_res.x / max(u_res.y, 1.0);
  // Aspect-correct coordinates scaled by 1.5
  vec2 p = vec2((v_uv.x - 0.5) * aspect, v_uv.y - 0.5) * 1.5;

  // Finite differences 0.03 units apart, scaled by 0.75 so folds read cleanly without crinkling
  const float eps = 0.03;
  float hC = satinHeight(p, u_time);
  float hX = satinHeight(p + vec2(eps, 0.0), u_time);
  float hY = satinHeight(p + vec2(0.0, eps), u_time);

  vec2 grad = vec2(hX - hC, hY - hC) / eps;
  vec3 N = normalize(vec3(-grad * 0.75, 1.0));

  vec3 L = normalize(vec3(u_light.x, u_light.y, 0.85));
  vec3 V = normalize(vec3(-p.x * 0.14, -p.y * 0.14, 1.0));
  vec3 R = reflect(-L, N);

  float ndotl = max(dot(N, L), 0.0);
  float rdotv = max(dot(R, V), 0.0);

  // Nocturne violet satin palette
  vec3 colFold      = vec3(0.03529, 0.02353, 0.07451); // #090613
  vec3 colShadow    = vec3(0.20000, 0.14118, 0.35294); // #33245a
  vec3 colLit       = vec3(0.47059, 0.37647, 0.72157); // #7860b8
  vec3 colHighlight = vec3(0.74118, 0.61961, 0.97647); // #bd9ef9
  vec3 colPeak      = vec3(0.94118, 0.87059, 1.00000); // #f0deff

  // Cavity term from height darkens deep folds and diagonal trough
  float cavity = smoothstep(-0.98, 0.52, hC);

  // Diffuse body (power 1.7), lit cloth (power 7), crisp satin highlight (power 14)
  float bodyTerm = pow(ndotl, 1.7);
  float litTerm  = pow(ndotl, 7.0);
  float specTerm = pow(rdotv, 14.0);
  float peakTerm = pow(rdotv, 34.0);

  vec3 col = mix(colFold, colShadow, cavity * (0.28 + 0.72 * bodyTerm));
  col = mix(col, colLit, bodyTerm * (0.38 + 0.62 * cavity));
  col += (colLit * 0.42 + colHighlight * 0.36) * litTerm * (0.45 + 0.55 * cavity);

  // Touch of violet sheen on steep sides of folds
  float steepSide = pow(clamp(1.0 - N.z, 0.0, 1.0), 1.35);
  col += colShadow * steepSide * (0.24 + 0.38 * ndotl);

  // Crisp satin ridge highlight & peak glint
  col = mix(col, colHighlight, clamp(specTerm * (0.62 + 0.38 * cavity), 0.0, 0.92));
  col = mix(col, colPeak, clamp(peakTerm * 0.82, 0.0, 0.88));

  // Faint bloom pooling where the steered key light lands on the stage
  vec2 lightStage = vec2(u_light.x * 0.62 * aspect, u_light.y * 0.62);
  float pool = exp(-dot(p - lightStage, p - lightStage) * 1.45);
  col += colHighlight * pool * (0.08 + 0.14 * specTerm);

  // Calm lower-left copy corner: radial falloff centered near (10%, 18%)
  vec2 copyDelta = (v_uv - vec2(0.10, 0.18)) * vec2(aspect * 0.78, 1.15);
  float copyCalm = smoothstep(0.06, 0.88, length(copyDelta));
  col = mix(col * 0.24 + colFold * 0.52, col, mix(0.28, 1.0, copyCalm));

  // Quiet the top quarter by up to 48% (smoothstep from 76% height to top edge)
  float topQuiet = smoothstep(0.76, 1.0, v_uv.y);
  col *= 1.0 - 0.48 * topQuiet;

  // Soft photographic vignette
  vec2 vigUv = v_uv - 0.5;
  float vignette = 1.0 - smoothstep(0.32, 0.92, length(vigUv * vec2(1.08, 1.12)));
  col *= mix(0.60, 1.0, vignette);

  // Animated photographic film grain at ~4% strength
  float grainSeed = fract(u_time * 11.73);
  float grain = hash21(gl_FragCoord.xy + vec2(grainSeed * 173.1, grainSeed * 91.7)) - 0.5;
  col += grain * 0.04;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

const COMPASS_SECTORS = [
  'Top',
  'Upper right',
  'Right',
  'Lower right',
  'Bottom',
  'Lower left',
  'Left',
  'Upper left',
] as const;

export interface LightReadout {
  from: string;
  elevationDeg: number;
  bearingDeg: number;
  ariaValueText: string;
}

/**
 * Computes compass sector, elevation, and bearing directly from normalize(x, y, 0.85).
 */
export function computeLightReadout(x: number, y: number): LightReadout {
  const lenXY = Math.hypot(x, y);
  const invLen3 = 1 / Math.hypot(lenXY, LIGHT_Z);
  const nx = x * invLen3;
  const ny = y * invLen3;
  const nz = LIGHT_Z * invLen3;
  const nLenXY = Math.hypot(nx, ny);

  const elevationDeg = Math.round((Math.atan2(nz, nLenXY) * 180) / Math.PI);

  // Bearing in degrees [0, 359] clockwise from Top (+Y)
  let bearingDeg = 0;
  if (lenXY > 1e-5) {
    const rawDeg = (Math.atan2(nx, ny) * 180) / Math.PI;
    bearingDeg = ((Math.round(rawDeg) % 360) + 360) % 360;
  }

  let from: string;
  if (lenXY < 0.12) {
    from = 'Overhead';
  } else {
    const rawAngle = (Math.atan2(nx, ny) * 180) / Math.PI;
    const wrapped = ((rawAngle % 360) + 360) % 360;
    const sectorIdx = Math.floor((wrapped + 22.5) / 45) % 8;
    from = COMPASS_SECTORS[sectorIdx];
  }

  return {
    from,
    elevationDeg,
    bearingDeg,
    ariaValueText: `${from}, elevation ${elevationDeg} degrees`,
  };
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function mountSilkHero(root: HTMLElement): SilkHeroMountResult {
  if (!root) {
    return () => {};
  }

  const canvas = root.querySelector<HTMLCanvasElement>('.sk__canvas');
  const inspectorEl = root.querySelector<HTMLElement>('.sk__inspector');
  const padEl = root.querySelector<HTMLElement>('.sk__pad');
  const beamEl = root.querySelector<SVGLineElement>('[data-sk-beam]');
  const bulbEl = root.querySelector<HTMLElement>('[data-sk-bulb]');
  const poolEl = root.querySelector<HTMLElement>('[data-sk-pool]');
  const fromEl = root.querySelector<HTMLElement>('[data-sk-from]');
  const elevEl = root.querySelector<HTMLElement>('[data-sk-elevation]');

  if (!canvas) {
    root.setAttribute('data-sk-webgl', 'false');
    return () => {};
  }

  // Initialize WebGL1 context
  let gl: WebGLRenderingContext | null = null;
  try {
    gl =
      (canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      }) as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
  } catch {
    gl = null;
  }

  if (!gl) {
    root.setAttribute('data-sk-webgl', 'false');
    return () => {};
  }

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  const program = gl.createProgram();

  if (!vs || !fs || !program) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    if (program) gl.deleteProgram(program);
    root.setAttribute('data-sk-webgl', 'false');
    return () => {};
  }

  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    gl.deleteProgram(program);
    root.setAttribute('data-sk-webgl', 'false');
    return () => {};
  }

  root.setAttribute('data-sk-webgl', 'true');

  // Full-screen triangle: (-1, -1), (3, -1), (-1, 3)
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW
  );

  const posLoc = gl.getAttribLocation(program, 'a_pos');
  const uRes = gl.getUniformLocation(program, 'u_res');
  const uTime = gl.getUniformLocation(program, 'u_time');
  const uLight = gl.getUniformLocation(program, 'u_light');

  gl.useProgram(program);
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  // Light state: resting place (0.7, 0.45)
  let targetX = REST_X;
  let targetY = REST_Y;
  let smoothX = REST_X;
  let smoothY = REST_Y;

  // Written pad state tracking (only touch DOM when moved)
  let writtenX = Number.NaN;
  let writtenY = Number.NaN;
  let padWidth = 0;
  let padHeight = 0;

  let padDragging = false;
  let activePointerId: number | null = null;
  let fastSmoothUntil = 0;

  const reducedMotionQuery =
    typeof window !== 'undefined' && 'matchMedia' in window
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
  let reducedMotion = Boolean(reducedMotionQuery?.matches);

  let inView = true;
  let pageVisible = typeof document !== 'undefined' ? !document.hidden : true;
  let rafId = 0;
  let running = false;
  let simTime = 3.4; // Start at a rich non-zero phase so folds look organic on frame 1
  let lastFrameTs = 0;
  let disposed = false;

  const updateAriaFromTarget = () => {
    if (!padEl) return;
    const readout = computeLightReadout(targetX, targetY);
    padEl.setAttribute('aria-valuenow', String(readout.bearingDeg));
    padEl.setAttribute('aria-valuetext', readout.ariaValueText);
  };

  const measurePad = () => {
    if (!padEl) return;
    const rect = padEl.getBoundingClientRect();
    padWidth = rect.width;
    padHeight = rect.height;
  };

  const syncPadVisualsFromSmooth = (force = false) => {
    if (
      !force &&
      Math.abs(smoothX - writtenX) < 0.0004 &&
      Math.abs(smoothY - writtenY) < 0.0004
    ) {
      return;
    }

    writtenX = smoothX;
    writtenY = smoothY;

    if (beamEl) {
      // SVG viewBox is -90 -75 180 150 (hundredths of a light unit; SVG +Y points downward)
      beamEl.setAttribute('x2', (smoothX * 100).toFixed(2));
      beamEl.setAttribute('y2', (-smoothY * 100).toFixed(2));
    }

    if (padEl && (padWidth === 0 || padHeight === 0)) {
      measurePad();
    }

    if (padWidth > 0 && padHeight > 0) {
      const px = ((smoothX + MAX_X) / (2 * MAX_X)) * padWidth;
      const py = ((MAX_Y - smoothY) / (2 * MAX_Y)) * padHeight;
      const transformCss = `translate3d(${px.toFixed(2)}px, ${py.toFixed(2)}px, 0)`;
      if (bulbEl) bulbEl.style.transform = transformCss;
      if (poolEl) poolEl.style.transform = transformCss;
    }

    const readout = computeLightReadout(smoothX, smoothY);
    if (fromEl && fromEl.textContent !== readout.from) {
      fromEl.textContent = readout.from;
    }
    const elevText = `${readout.elevationDeg}°`;
    if (elevEl && elevEl.textContent !== elevText) {
      elevEl.textContent = elevText;
    }
  };

  const sizeCanvas = (): boolean => {
    if (!gl) return false;
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, rect.width);
    const cssH = Math.max(1, rect.height);
    const baseDpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const pixelBudgetScale = Math.min(
      1,
      Math.sqrt(MAX_PIXELS / Math.max(1, cssW * cssH * baseDpr * baseDpr))
    );
    const effScale = baseDpr * pixelBudgetScale;
    const w = Math.max(1, Math.round(cssW * effScale));
    const h = Math.max(1, Math.round(cssH * effScale));

    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
      return true;
    }
    return false;
  };

  const drawSingleFrame = () => {
    if (!gl || disposed) return;
    gl.useProgram(program);
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, simTime);
    gl.uniform2f(uLight, smoothX, smoothY);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const shouldAnimate = () => !disposed && !reducedMotion && inView && pageVisible;

  const stopLoop = () => {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    running = false;
    lastFrameTs = 0;
  };

  const tick = (now: number) => {
    if (!shouldAnimate()) {
      running = false;
      rafId = 0;
      return;
    }

    const dt =
      lastFrameTs > 0 ? Math.min(0.1, Math.max(0.001, (now - lastFrameTs) / 1000)) : 1 / 60;
    lastFrameTs = now;
    simTime += dt;

    // Smoothing time constant: ~0.1s while pad is active or within 0.5s of key press, ~0.6s otherwise
    const tau = padDragging || now < fastSmoothUntil ? 0.1 : 0.6;
    const alpha = 1 - Math.exp(-dt / tau);
    smoothX += (targetX - smoothX) * alpha;
    smoothY += (targetY - smoothY) * alpha;

    syncPadVisualsFromSmooth(false);
    drawSingleFrame();

    rafId = window.requestAnimationFrame(tick);
  };

  const ensureLoop = () => {
    if (shouldAnimate() && !running) {
      running = true;
      lastFrameTs = 0;
      rafId = window.requestAnimationFrame(tick);
    }
  };

  const snapAndRedrawIfReduced = () => {
    if (reducedMotion) {
      smoothX = targetX;
      smoothY = targetY;
      syncPadVisualsFromSmooth(false);
      drawSingleFrame();
    } else {
      ensureLoop();
    }
  };

  // Hero ambient pointer steering (ignores movement over the inspector & ignores reduced-motion)
  const onHeroPointerMove = (e: PointerEvent) => {
    if (reducedMotion || padDragging) return;
    if (inspectorEl) {
      const targetNode = e.target as Node | null;
      if (targetNode && inspectorEl.contains(targetNode)) {
        return;
      }
      const inspRect = inspectorEl.getBoundingClientRect();
      if (
        inspRect.width > 0 &&
        e.clientX >= inspRect.left &&
        e.clientX <= inspRect.right &&
        e.clientY >= inspRect.top &&
        e.clientY <= inspRect.bottom
      ) {
        return;
      }
    }

    const rect = root.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = 1 - ((e.clientY - rect.top) / rect.height) * 2;
    targetX = clamp(nx * MAX_X, -MAX_X, MAX_X);
    targetY = clamp(ny * MAX_Y, -MAX_Y, MAX_Y);
    updateAriaFromTarget();
    ensureLoop();
  };

  // Key Light Pad pointer capture & dragging
  const placeLightFromPadEvent = (e: PointerEvent) => {
    if (!padEl) return;
    const rect = padEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    padWidth = rect.width;
    padHeight = rect.height;

    const rx = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const ry = clamp((e.clientY - rect.top) / rect.height, 0, 1);

    targetX = (rx * 2 - 1) * MAX_X;
    targetY = (1 - ry * 2) * MAX_Y;
    updateAriaFromTarget();
    snapAndRedrawIfReduced();
  };

  const onPadPointerDown = (e: PointerEvent) => {
    if (!padEl || (e.button !== 0 && e.pointerType === 'mouse')) return;
    e.preventDefault();
    e.stopPropagation();
    padEl.focus({ preventScroll: true });
    padDragging = true;
    activePointerId = e.pointerId;
    try {
      padEl.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer id
    }
    placeLightFromPadEvent(e);
  };

  const onPadPointerMove = (e: PointerEvent) => {
    if (!padDragging || (activePointerId !== null && e.pointerId !== activePointerId)) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    placeLightFromPadEvent(e);
  };

  const endPadDrag = (e: PointerEvent) => {
    if (!padDragging || (activePointerId !== null && e.pointerId !== activePointerId)) {
      return;
    }
    padDragging = false;
    if (padEl) {
      try {
        if (padEl.hasPointerCapture(e.pointerId)) {
          padEl.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }
    }
    activePointerId = null;
  };

  // Keyboard aiming on the pad slider
  const onPadKeyDown = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.2 : 0.05;
    let handled = true;

    switch (e.key) {
      case 'ArrowLeft':
        targetX = clamp(targetX - step, -MAX_X, MAX_X);
        break;
      case 'ArrowRight':
        targetX = clamp(targetX + step, -MAX_X, MAX_X);
        break;
      case 'ArrowUp':
        targetY = clamp(targetY + step, -MAX_Y, MAX_Y);
        break;
      case 'ArrowDown':
        targetY = clamp(targetY - step, -MAX_Y, MAX_Y);
        break;
      case 'Home':
        targetX = REST_X;
        targetY = REST_Y;
        break;
      default:
        handled = false;
    }

    if (!handled) return;
    e.preventDefault();
    fastSmoothUntil = performance.now() + 500;
    updateAriaFromTarget();
    snapAndRedrawIfReduced();
  };

  // Resize handling: size canvas from its own box and redraw 1 frame immediately
  const handleResize = () => {
    if (disposed) return;
    sizeCanvas();
    measurePad();
    syncPadVisualsFromSmooth(true);
    drawSingleFrame();
  };

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(canvas);
    if (padEl) resizeObserver.observe(padEl);
  } else {
    window.addEventListener('resize', handleResize);
  }

  // Sleep loop when off screen or tab hidden
  let intersectionObserver: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    intersectionObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === root) {
            inView = entry.isIntersecting && entry.intersectionRatio > 0;
          }
        }
        if (inView) {
          ensureLoop();
        } else {
          stopLoop();
        }
      },
      { threshold: 0 }
    );
    intersectionObserver.observe(root);
  }

  const onVisibilityChange = () => {
    pageVisible = !document.hidden;
    if (pageVisible) {
      ensureLoop();
    } else {
      stopLoop();
    }
  };

  const onReducedMotionChange = (e: MediaQueryListEvent) => {
    reducedMotion = e.matches;
    if (reducedMotion) {
      stopLoop();
      smoothX = targetX;
      smoothY = targetY;
      syncPadVisualsFromSmooth(true);
      drawSingleFrame();
    } else {
      ensureLoop();
    }
  };

  root.addEventListener('pointermove', onHeroPointerMove, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);
  reducedMotionQuery?.addEventListener('change', onReducedMotionChange);

  if (padEl) {
    padEl.addEventListener('pointerdown', onPadPointerDown);
    padEl.addEventListener('pointermove', onPadPointerMove);
    padEl.addEventListener('pointerup', endPadDrag);
    padEl.addEventListener('pointercancel', endPadDrag);
    padEl.addEventListener('keydown', onPadKeyDown);
  }

  // Initial sizing, ARIA sync, visual placement, and immediate first frame
  sizeCanvas();
  measurePad();
  updateAriaFromTarget();
  syncPadVisualsFromSmooth(true);
  drawSingleFrame();
  ensureLoop();

  return () => {
    if (disposed) return;
    disposed = true;
    stopLoop();

    root.removeEventListener('pointermove', onHeroPointerMove);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    reducedMotionQuery?.removeEventListener('change', onReducedMotionChange);
    window.removeEventListener('resize', handleResize);

    if (padEl) {
      padEl.removeEventListener('pointerdown', onPadPointerDown);
      padEl.removeEventListener('pointermove', onPadPointerMove);
      padEl.removeEventListener('pointerup', endPadDrag);
      padEl.removeEventListener('pointercancel', endPadDrag);
      padEl.removeEventListener('keydown', onPadKeyDown);
    }

    resizeObserver?.disconnect();
    intersectionObserver?.disconnect();

    if (gl) {
      if (vbo) gl.deleteBuffer(vbo);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    }
  };
}

export const SilkHeroApi: SilkHeroGlobalApi = {
  mount: mountSilkHero,
};

if (typeof window !== 'undefined') {
  window.SilkHero = SilkHeroApi;
}
