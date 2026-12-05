import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { QualityTier } from '../../store/useSpaceStore';
import { CinematicPostShader } from '../shaders/cinematicPostShader';

export class PostProcessingPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.Camera;
  private readonly bypassComposer: boolean;

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private cinematicPass: ShaderPass | null = null;
  private qualityTier: QualityTier = 'high';

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    width: number,
    height: number,
    bypassComposer: boolean
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.bypassComposer = bypassComposer;

    // On mobile & software WebGL, bypass multi-FBO EffectComposer to prevent
    // iOS/Android VRAM out-of-memory crashes and preserve sharp native DPR!
    if (!bypassComposer) {
      this.composer = new EffectComposer(renderer);
      this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      this.composer.setSize(width, height);

      const renderPass = new RenderPass(scene, camera);
      this.composer.addPass(renderPass);

      // Half-resolution bloom is visually identical and ~3.5x faster on GPU
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(
          Math.max(1, Math.floor(width * 0.5)),
          Math.max(1, Math.floor(height * 0.5))
        ),
        0.65,
        0.42,
        0.74
      );
      this.composer.addPass(this.bloomPass);

      this.cinematicPass = new ShaderPass(CinematicPostShader);
      this.composer.addPass(this.cinematicPass);

      const outputPass = new OutputPass();
      this.composer.addPass(outputPass);
    }
  }

  public setQualityTier(tier: QualityTier): void {
    this.qualityTier = tier;
    if (!this.composer || !this.bloomPass || !this.cinematicPass) return;

    if (tier === 'high') {
      this.bloomPass.enabled = true;
      this.bloomPass.strength = 0.65;
      this.cinematicPass.enabled = true;
    } else if (tier === 'medium') {
      this.bloomPass.enabled = true;
      this.bloomPass.strength = 0.5;
      this.cinematicPass.enabled = true;
    } else {
      this.bloomPass.enabled = false;
      this.cinematicPass.enabled = false;
    }
  }

  public resize(width: number, height: number): void {
    if (!this.composer) return;
    const dpr =
      this.qualityTier === 'high'
        ? Math.min(window.devicePixelRatio || 1, 1.75)
        : Math.min(window.devicePixelRatio || 1, 1.25);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
    if (this.bloomPass) {
      this.bloomPass.resolution.set(
        Math.max(1, Math.floor(width * 0.5)),
        Math.max(1, Math.floor(height * 0.5))
      );
    }
  }

  public render(elapsed: number, warpVelocity: number): void {
    if (this.bypassComposer || !this.composer || this.qualityTier === 'low') {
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
