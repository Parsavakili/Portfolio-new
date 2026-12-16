import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  probeWebGLSupport,
  acquireWebGL2Context,
  isWebGLAvailable,
  resetWebGLProbeCacheForTests,
} from './webglSupport';

const originalDocument = globalThis.document;

function stubDocument(
  getContextImpl: (type: string, attrs?: WebGLContextAttributes) => unknown
) {
  (globalThis as unknown as { document: unknown }).document = {
    createElement: (tag: string) => {
      assert.equal(tag, 'canvas');
      return {
        getContext: getContextImpl,
      };
    },
  };
}

describe('webglSupport', () => {
  beforeEach(() => {
    resetWebGLProbeCacheForTests();
  });

  afterEach(() => {
    resetWebGLProbeCacheForTests();
    (globalThis as unknown as { document: unknown }).document = originalDocument;
  });

  it('returns supported: true in non-DOM environments', () => {
    (globalThis as unknown as { document: unknown }).document = undefined;
    assert.deepEqual(probeWebGLSupport(), {
      supported: true,
      isSoftwareGl: false,
    });
    assert.equal(acquireWebGL2Context(), null);
  });

  it('silently detects unavailable WebGL2 without throwing', () => {
    const requestedTypes: string[] = [];
    stubDocument((type) => {
      requestedTypes.push(type);
      return null;
    });

    const probe = probeWebGLSupport();
    assert.deepEqual(probe, { supported: false, isSoftwareGl: true });
    assert.equal(isWebGLAvailable(), false);
    assert.equal(acquireWebGL2Context(), null);
    assert.ok(requestedTypes.every((t) => t === 'webgl2'));
  });

  it('detects SwiftShader software renderer and releases probe context', () => {
    let lostContextCalls = 0;
    const mockGl = {
      RENDERER: 0x1f01,
      getExtension: (name: string) => {
        if (name === 'WEBGL_debug_renderer_info') {
          return { UNMASKED_RENDERER_WEBGL: 0x9246 };
        }
        if (name === 'WEBGL_lose_context') {
          return {
            loseContext: () => {
              lostContextCalls += 1;
            },
          };
        }
        return null;
      },
      getParameter: () => 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))',
    };

    stubDocument((type) => (type === 'webgl2' ? mockGl : null));

    const probe = probeWebGLSupport();
    assert.deepEqual(probe, { supported: true, isSoftwareGl: true });
    assert.equal(lostContextCalls, 1);
  });

  it('falls back to minimal attributes when high-performance/MSAA WebGL2 context fails', () => {
    const mockGl = {
      RENDERER: 0x1f01,
      getExtension: () => null,
      getParameter: () => 'ANGLE (NVIDIA GeForce)',
    };

    let callIndex = 0;
    stubDocument((type, attrs) => {
      if (type !== 'webgl2') return null;
      callIndex += 1;
      // Probe succeeds
      if (callIndex === 1) return mockGl;
      // First acquire attempt with high-performance fails
      if (attrs?.powerPreference === 'high-performance') return null;
      // Fallback attempt succeeds
      return mockGl;
    });

    const acquired = acquireWebGL2Context({
      powerPreference: 'high-performance',
      antialias: true,
    });
    assert.ok(acquired !== null);
    assert.equal(acquired.context, mockGl as unknown as WebGL2RenderingContext);
    assert.equal(acquired.isSoftwareGl, false);
  });
});
