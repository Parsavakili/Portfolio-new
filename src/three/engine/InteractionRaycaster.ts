import * as THREE from 'three';
import { useSpaceStore, type ArtifactMeta } from '../../store/useSpaceStore';

export const INTERACTIVE_LAYER = 1;

export interface InteractiveCallbacks {
  onHover?: (hovered: boolean) => void;
  onClick?: (meta: ArtifactMeta) => void;
}

interface RegisteredInteractive {
  object: THREE.Object3D;
  meta: ArtifactMeta;
  callbacks?: InteractiveCallbacks;
}

export interface ScreenProjectionResult {
  x: number;
  y: number;
  visible: boolean;
}

const HOVER_THROTTLE_MS = 32; // ~30Hz raycast cadence

export class InteractionRaycaster {
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2(99, 99);
  private readonly registry = new Map<string, RegisteredInteractive>();
  private readonly interactiveObjects: THREE.Object3D[] = [];

  private readonly domElement: HTMLElement;
  private readonly camera: THREE.Camera;

  private hoveredId: string | null = null;
  private lastRaycastMs = 0;
  private pointerInside = false;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private enabled = true;

  // Scratch vectors to avoid per-frame allocations
  private readonly scratchWorldPos = new THREE.Vector3();
  private readonly scratchProjected = new THREE.Vector3();

  constructor(domElement: HTMLElement, camera: THREE.Camera) {
    this.domElement = domElement;
    this.camera = camera;
    this.raycaster.layers.set(INTERACTIVE_LAYER);

    this.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.domElement.addEventListener('pointerleave', this.handlePointerLeave);
    this.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.domElement.addEventListener('click', this.handleClick);
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.clearHover();
    }
  }

  public registerInteractive(
    object: THREE.Object3D,
    meta: ArtifactMeta,
    callbacks?: InteractiveCallbacks
  ): () => void {
    // Enable interactive raycast layer across object subtree while keeping default render layer 0
    object.traverse((child) => {
      child.layers.enable(INTERACTIVE_LAYER);
      child.userData.artifactId = meta.id;
    });

    if (this.registry.has(meta.id)) {
      this.unregisterInteractive(meta.id);
    }

    this.registry.set(meta.id, { object, meta, callbacks });
    this.interactiveObjects.push(object);

    return () => this.unregisterInteractive(meta.id);
  }

  public unregisterInteractive(id: string): void {
    const entry = this.registry.get(id);
    if (!entry) return;

    if (this.hoveredId === id) {
      this.clearHover();
    }

    const idx = this.interactiveObjects.indexOf(entry.object);
    if (idx !== -1) {
      this.interactiveObjects.splice(idx, 1);
    }
    this.registry.delete(id);
  }

  public getLiveWorldPosition(id: string, out: THREE.Vector3): boolean {
    const entry = this.registry.get(id);
    if (!entry) return false;
    entry.object.getWorldPosition(out);
    return true;
  }

  public projectWorldToScreen(
    worldPos: THREE.Vector3,
    viewportWidth: number,
    viewportHeight: number,
    target: ScreenProjectionResult = { x: 0, y: 0, visible: false }
  ): ScreenProjectionResult {
    this.scratchProjected.copy(worldPos).project(this.camera);
    const inFront = this.scratchProjected.z >= -1 && this.scratchProjected.z <= 1;
    target.x = (this.scratchProjected.x * 0.5 + 0.5) * viewportWidth;
    target.y = (-this.scratchProjected.y * 0.5 + 0.5) * viewportHeight;
    target.visible =
      inFront &&
      target.x >= -80 &&
      target.x <= viewportWidth + 80 &&
      target.y >= -80 &&
      target.y <= viewportHeight + 80;
    return target;
  }

  /**
   * Called each frame by SpaceEngine to keep the targeting reticle smoothly
   * locked onto moving/orbiting 3D artifacts without re-raycasting at 60Hz.
   */
  public syncHoveredProjection(viewportWidth: number, viewportHeight: number): void {
    if (!this.hoveredId) return;
    const entry = this.registry.get(this.hoveredId);
    if (!entry) {
      this.clearHover();
      return;
    }

    entry.object.getWorldPosition(this.scratchWorldPos);
    const proj = this.projectWorldToScreen(
      this.scratchWorldPos,
      viewportWidth,
      viewportHeight
    );

    const store = useSpaceStore.getState();
    const prev = store.hoveredTarget;
    if (
      !prev ||
      prev.meta.id !== entry.meta.id ||
      Math.abs(prev.screenX - proj.x) > 0.75 ||
      Math.abs(prev.screenY - proj.y) > 0.75 ||
      prev.visible !== proj.visible
    ) {
      store.setHoveredTarget({
        meta: {
          ...entry.meta,
          worldPosition: [
            this.scratchWorldPos.x,
            this.scratchWorldPos.y,
            this.scratchWorldPos.z,
          ],
        },
        screenX: proj.x,
        screenY: proj.y,
        visible: proj.visible,
      });
    }
  }

  private resolveHitId(): string | null {
    if (!this.enabled || !this.pointerInside || this.interactiveObjects.length === 0) {
      return null;
    }

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactiveObjects, true);
    for (let i = 0; i < hits.length; i++) {
      // Skip any mesh whose ancestor chain is hidden (visible === false)
      let visCheck: THREE.Object3D | null = hits[i].object;
      let isVisible = true;
      while (visCheck) {
        if (!visCheck.visible) {
          isVisible = false;
          break;
        }
        visCheck = visCheck.parent;
      }
      if (!isVisible) continue;

      let current: THREE.Object3D | null = hits[i].object;
      while (current) {
        const artifactId = current.userData.artifactId as string | undefined;
        if (artifactId && this.registry.has(artifactId)) {
          return artifactId;
        }
        current = current.parent;
      }
    }
    return null;
  }

  private updateNdcFromEvent(event: PointerEvent | MouseEvent): void {
    const rect = this.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    this.pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerMove = (event: PointerEvent): void => {
    this.pointerInside = true;
    this.updateNdcFromEvent(event);

    const now = performance.now();
    if (now - this.lastRaycastMs < HOVER_THROTTLE_MS) return;
    this.lastRaycastMs = now;

    const hitId = this.resolveHitId();
    if (hitId === this.hoveredId) return;

    if (this.hoveredId) {
      const prevEntry = this.registry.get(this.hoveredId);
      prevEntry?.callbacks?.onHover?.(false);
    }

    this.hoveredId = hitId;

    if (hitId) {
      const nextEntry = this.registry.get(hitId);
      nextEntry?.callbacks?.onHover?.(true);
      this.domElement.style.cursor = 'pointer';
      const rect = this.domElement.getBoundingClientRect();
      this.syncHoveredProjection(rect.width, rect.height);
    } else {
      this.domElement.style.cursor = 'grab';
      useSpaceStore.getState().setHoveredTarget(null);
    }
  };

  private handlePointerDown = (event: PointerEvent): void => {
    this.pointerDownX = event.clientX;
    this.pointerDownY = event.clientY;
  };

  private handlePointerLeave = (): void => {
    this.pointerInside = false;
    this.clearHover();
  };

  private handleClick = (event: MouseEvent): void => {
    if (!this.enabled) return;
    // Ignore drag gestures (e.g., OrbitControls rotation)
    const moveDist = Math.hypot(
      event.clientX - this.pointerDownX,
      event.clientY - this.pointerDownY
    );
    if (moveDist > 6) return;

    this.pointerInside = true;
    this.updateNdcFromEvent(event);
    const hitId = this.resolveHitId();
    if (!hitId) return;

    const entry = this.registry.get(hitId);
    if (!entry) return;

    entry.object.getWorldPosition(this.scratchWorldPos);
    const liveMeta: ArtifactMeta = {
      ...entry.meta,
      worldPosition: [
        this.scratchWorldPos.x,
        this.scratchWorldPos.y,
        this.scratchWorldPos.z,
      ],
    };

    entry.callbacks?.onClick?.(liveMeta);
    useSpaceStore.getState().setInspectionTarget(liveMeta);
  };

  private clearHover(): void {
    if (this.hoveredId) {
      const prevEntry = this.registry.get(this.hoveredId);
      prevEntry?.callbacks?.onHover?.(false);
      this.hoveredId = null;
    }
    this.domElement.style.cursor = 'default';
    if (useSpaceStore.getState().hoveredTarget !== null) {
      useSpaceStore.getState().setHoveredTarget(null);
    }
  }

  public dispose(): void {
    this.clearHover();
    this.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.domElement.removeEventListener('pointerleave', this.handlePointerLeave);
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.domElement.removeEventListener('click', this.handleClick);
    this.registry.clear();
    this.interactiveObjects.length = 0;
  }
}
