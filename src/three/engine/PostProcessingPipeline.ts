import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { QualityTier } from '../../store/useSpaceStore';
import { CinematicPostShader } from '../shaders/cinematicPostShader';
import { computeBloomProfile, computeBloomResolution } from './bloomProfile';

export const CINEMATIC_PASS_MIN_WIDTH = 1024;

/**
 * Glow pipeline used by EVERY device (phones and laptops alike).
 *
 * Cost control, in order of impact:
 * - The bloom chain always renders into a small clamped target (~900px wide at
 *   most), so fillrate does not grow with monitor size or devicePixelRatio.
 * - The cinematic grain/aberration pass is a full-resolution fragment pass, so
 *   it only runs on wide viewports where it is actually visible.
 * - Compositing stays at native pixel ratio so the final image is never
 *   resampled (a lower ratio there would blur the whole 3D view, not just glow).
 */
export class PostProcessingPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.Camera;
  private readonly bypassComposer: boolean;

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private cinematicPass: ShaderPass | null = null;
  private qualityTier: QualityTier = 'high';
  private glowIntensity = 1;
  private renderWidth = 1;
  private renderHeight = 1;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    width: number,
    height: number,
    bypassComposer: boolean,
    /**
     * Enables the full-resolution cinematic pass. Callers pass `true` only for
     * wide viewports; it is off on phones and small laptop windows.
     */
    enableCinematicPass = false
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.bypassComposer = bypassComposer;
    this.renderWidth = Math.max(1, width);
    this.renderHeight = Math.max(1, height);

    // Software WebGL bypasses the multi-FBO composer entirely.
    if (!this.bypassComposer) {
      this.composer = new EffectComposer(renderer);
      this.composer.setPixelRatio(this.resolveComposerDpr());
      this.composer.setSize(this.renderWidth, this.renderHeight);

      const renderPass = new RenderPass(scene, camera);
      this.composer.addPass(renderPass);

      const resolution = this.resolveBloomResolution(
        this.renderWidth,
        this.renderHeight
      );
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(resolution.width, resolution.height),
        0.42,
        0.34,
        0.72
      );
      this.composer.addPass(this.bloomPass);

      if (enableCinematicPass) {
        this.cinematicPass = new ShaderPass(CinematicPostShader);
        this.composer.addPass(this.cinematicPass);
        this.syncCinematicPassForWidth();
      }

      const outputPass = new OutputPass();
      this.composer.addPass(outputPass);

      this.applyGlow();
    }
  }

  private bypassComposerNow(): boolean {
    return this.bypassComposer || !this.composer;
  }

  private resolveComposerDpr(): number {
    // Keep the composite at the renderer's native ratio so the optimised frame
    // is not resampled; only the bloom chain is downscaled.
    const raw = this.renderer.getPixelRatio() || window.devicePixelRatio || 1;
    return Math.min(raw, this.qualityTier === 'high' ? 2 : 1.5);
  }

  private resolveBloomResolution(
    width: number,
    height: number
  ): { width: number; height: number } {
    return computeBloomResolution(width, height);
  }

  /** Recomputes strength/threshold/enabled from the current glow setting. */
  private applyGlow(): void {
    if (!this.bloomPass) return;
    const profile = computeBloomProfile(this.glowIntensity, this.qualityTier);
    if (!profile) {
      this.bloomPass.enabled = false;
      return;
    }
    this.bloomPass.enabled = true;
    this.bloomPass.strength = profile.strength;
    this.bloomPass.threshold = profile.threshold;
    this.bloomPass.radius = profile.radius;
  }

  /**
   * Bypasses the cinematic pass when the viewport becomes narrow (e.g. a laptop
   * window resized to a phone-like width), so the expensive full-resolution pass
   * never runs where it is not wanted.
   */
  private syncCinematicPassForWidth(): void {
    if (!this.cinematicPass) return;
    this.cinematicPass.enabled =
      this.qualityTier !== 'low' &&
      this.renderWidth >= CINEMATIC_PASS_MIN_WIDTH;
  }

  public setQualityTier(tier: QualityTier): void {
    this.qualityTier = tier;
    if (this.bypassComposerNow()) return;

    if (this.composer) {
      this.composer.setPixelRatio(this.resolveComposerDpr());
      this.composer.setSize(this.renderWidth, this.renderHeight);
    }
    this.applyGlow();
    this.syncCinematicPassForWidth();
  }

  /**
   * Admin-controlled glow amount. `1` is the balanced default, `0` disables the
   * bloom pass entirely (a plain, cheapest render) and values are clamped to the
   * range exposed by the settings slider.
   */
  public setGlowIntensity(glowIntensity: number): void {
    this.glowIntensity = Number.isFinite(glowIntensity) ? glowIntensity : 1;
    this.applyGlow();
  }

  public resize(width: number, height: number): void {
    this.renderWidth = Math.max(1, width);
    this.renderHeight = Math.max(1, height);
    if (!this.composer) return;
    this.composer.setPixelRatio(this.resolveComposerDpr());
    this.composer.setSize(this.renderWidth, this.renderHeight);
    if (this.bloomPass) {
      const resolution = this.resolveBloomResolution(
        this.renderWidth,
        this.renderHeight
      );
      this.bloomPass.resolution.set(resolution.width, resolution.height);
    }
    this.applyGlow();
    this.syncCinematicPassForWidth();
  }

  public render(elapsed: number, warpVelocity: number): void {
    const tierAllowsComposer = this.qualityTier !== 'low';
    if (this.bypassComposer || !this.composer || !tierAllowsComposer) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.cinematicPass) {
      this.cinematicPass.uniforms.uTime.value = elapsed;
      this.cinematicPass.uniforms.uWarpVelocity.value = warpVelocity;
    }

    this.composer.render();
  }

  public dispose(): void {
    if (this.bloomPass) {
      this.bloomPass.dispose();
      this.bloomPass = null;
    }
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    this.cinematicPass = null;
  }
}
