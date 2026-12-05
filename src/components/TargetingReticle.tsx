import React from 'react';
import { useHoveredArtifactProjection } from '../hooks/useScreenProjection';

/**
 * 2D HUD Targeting Reticle dynamically locked onto any hovered 3D artifact
 * in space (zero backdrop-blur over WebGL for optimal GPU compositing).
 */
export const TargetingReticle: React.FC = () => {
  const hovered = useHoveredArtifactProjection();

  if (!hovered || !hovered.visible) return null;

  return (
    <div
      aria-hidden="true"
      style={{
        transform: `translate3d(${hovered.screenX}px, ${hovered.screenY}px, 0)`,
      }}
      className="pointer-events-none fixed left-0 top-0 z-20 -translate-x-1/2 -translate-y-1/2 transition-opacity duration-150"
    >
      {/* Outer Corner Brackets */}
      <div className="relative h-14 w-14">
        <span className="absolute left-0 top-0 h-3 w-3 border-l-2 border-t-2 border-[#22d3ee]" />
        <span className="absolute right-0 top-0 h-3 w-3 border-r-2 border-t-2 border-[#22d3ee]" />
        <span className="absolute bottom-0 left-0 h-3 w-3 border-b-2 border-l-2 border-[#22d3ee]" />
        <span className="absolute bottom-0 right-0 h-3 w-3 border-b-2 border-r-2 border-[#22d3ee]" />
        <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 bg-[#f59e0b]" />
      </div>

      {/* Target Callout Label */}
      <div className="absolute left-16 top-1/2 w-56 -translate-y-1/2 border border-cyan-500/45 bg-[#050914]/95 px-3 py-2 shadow-lg">
        <p className="truncate font-mono text-[10px] tracking-wider text-[#22d3ee]">
          LOCK · CLICK TO INSPECT
        </p>
        <p className="mt-0.5 truncate text-xs font-semibold text-white">
          {hovered.meta.label}
        </p>
        {hovered.meta.subtitle && (
          <p className="mt-0.5 truncate font-mono text-[10px] text-slate-400">
            {hovered.meta.subtitle}
          </p>
        )}
      </div>
    </div>
  );
};
