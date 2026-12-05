import { useCallback, useEffect, useState } from 'react';
import { useSpaceStore, type HoveredTarget } from '../store/useSpaceStore';
import { getActiveSpaceEngine } from '../three/engine/SpaceEngine';
import type { ScreenProjectionResult } from '../three/engine/InteractionRaycaster';

/**
 * Returns the live screen-space projection of the currently hovered 3D artifact
 * (driven directly by InteractionRaycaster inside the engine tick loop).
 */
export function useHoveredArtifactProjection(): HoveredTarget | null {
  return useSpaceStore((state) => state.hoveredTarget);
}

/**
 * Projects an arbitrary 3D world coordinate into live 2D HUD viewport coordinates
 * synchronized with camera movement along the Catmull-Rom flight spline.
 */
export function useScreenProjection(
  worldPosition: [number, number, number] | null
): ScreenProjectionResult {
  const cameraCoords = useSpaceStore((state) => state.cameraCoords);
  const viewMode = useSpaceStore((state) => state.viewMode);

  const compute = useCallback((): ScreenProjectionResult => {
    if (!worldPosition || viewMode !== '3D') {
      return { x: 0, y: 0, visible: false };
    }
    const engine = getActiveSpaceEngine();
    if (!engine) {
      return { x: 0, y: 0, visible: false };
    }
    return engine.projectWorldToScreen(worldPosition);
  }, [worldPosition, viewMode]);

  const [projection, setProjection] = useState<ScreenProjectionResult>(compute);

  useEffect(() => {
    setProjection(compute());
  }, [compute, cameraCoords]);

  return projection;
}
