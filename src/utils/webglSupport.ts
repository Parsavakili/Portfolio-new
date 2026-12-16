export interface WebGLProbeResult {
  supported: boolean;
  isSoftwareGl: boolean;
}

export interface AcquiredWebGL2Context {
  canvas: HTMLCanvasElement;
  context: WebGL2RenderingContext;
  isSoftwareGl: boolean;
}

let cachedProbe: WebGLProbeResult | null = null;

function inspectSoftwareGl(gl: WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) ?? '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
      rendererStr
    );
  } catch {
    return false;
  }
}

/**
 * Probes WebGL2 capability silently without invoking `THREE.WebGLRenderer`.
 * Three.js r163+ strictly requires a `'webgl2'` context; probing `'webgl2'`
 * directly prevents Three.js from attaching `webglcontextcreationerror` and
 * logging errors when GPU drivers or ANGLE configs are unavailable
 * (e.g. FEATURE_FAILURE_EGL_NO_CONFIG / FEATURE_FAILURE_WEBGL_EXHAUSTED_DRIVERS).
 * Immediately releases the probe context via `WEBGL_lose_context`.
 */
export function probeWebGLSupport(): WebGLProbeResult {
  if (typeof document === 'undefined') {
    return { supported: true, isSoftwareGl: false };
  }
  if (cachedProbe !== null) {
    return cachedProbe;
  }

  try {
    const canvas = document.createElement('canvas');
    const attrs: WebGLContextAttributes = {
      failIfMajorPerformanceCaveat: false,
      antialias: false,
      alpha: false,
    };
    const gl =
      (canvas.getContext('webgl2', attrs) as WebGL2RenderingContext | null) ??
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null);

    if (!gl) {
      cachedProbe = { supported: false, isSoftwareGl: true };
      return cachedProbe;
    }

    const isSoftwareGl = inspectSoftwareGl(gl);

    try {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      // Ignore cleanup errors on constrained WebGL implementations
    }

    cachedProbe = { supported: true, isSoftwareGl };
    return cachedProbe;
  } catch {
    cachedProbe = { supported: false, isSoftwareGl: true };
    return cachedProbe;
  }
}

/**
 * Silently creates a `<canvas>` and acquires a `'webgl2'` context for passing
 * directly into `new THREE.WebGLRenderer({ canvas, context, ... })`.
 * If the requested attributes fail (e.g. MSAA or high-performance EGL config
 * rejected by the driver), retries with minimal safe attributes before returning
 * `null`. Never invokes `THREE.WebGLRenderer` when WebGL2 cannot be created.
 */
export function acquireWebGL2Context(
  options: WebGLContextAttributes = {}
): AcquiredWebGL2Context | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const probe = probeWebGLSupport();
  if (!probe.supported) {
    return null;
  }

  const attemptList: (WebGLContextAttributes | undefined)[] = [
    {
      alpha: false,
      depth: true,
      stencil: false,
      antialias: !probe.isSoftwareGl,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
      ...options,
    },
    {
      alpha: options.alpha ?? false,
      depth: options.depth ?? true,
      stencil: false,
      antialias: false,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
    },
    undefined,
  ];

  for (const attrs of attemptList) {
    try {
      const canvas = document.createElement('canvas');
      const gl = (
        attrs ? canvas.getContext('webgl2', attrs) : canvas.getContext('webgl2')
      ) as WebGL2RenderingContext | null;
      if (gl) {
        const isSoftwareGl = probe.isSoftwareGl || inspectSoftwareGl(gl);
        return { canvas, context: gl, isSoftwareGl };
      }
    } catch {
      // Try next fallback attribute profile
    }
  }

  cachedProbe = { supported: false, isSoftwareGl: true };
  return null;
}

export function isWebGLAvailable(): boolean {
  return probeWebGLSupport().supported;
}

export function isSoftwareWebGL(): boolean {
  return probeWebGLSupport().isSoftwareGl;
}

export function resetWebGLProbeCacheForTests(): void {
  cachedProbe = null;
}
