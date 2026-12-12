import React, { useEffect, useRef } from 'react';
import { spaceAudio } from '../audio/spaceAudio';
import { useSpaceStore } from '../store/useSpaceStore';
import { SpaceEngine } from '../three/engine/SpaceEngine';
import { mountCosmicSectors } from '../three/sectors';

export const SpaceViewport: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const audioEnabled = useSpaceStore((s) => s.audioEnabled);
  const hoveredId = useSpaceStore((s) => s.hoveredTarget?.meta.id ?? null);
  const isWarping = useSpaceStore((s) => s.isWarping);

  // Sync procedural audio toggle
  useEffect(() => {
    spaceAudio.setEnabled(audioEnabled);
  }, [audioEnabled]);

  // Subtle hover blip when locking onto a new 3D artifact
  useEffect(() => {
    if (hoveredId) {
      spaceAudio.playHoverBlip();
    }
  }, [hoveredId]);

  // Relativistic warp sound cue
  useEffect(() => {
    if (isWarping) {
      spaceAudio.playWarpWhoosh();
    }
  }, [isWarping]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let engine: SpaceEngine | null = null;
    let unmountSectors: (() => void) | null = null;

    try {
      engine = new SpaceEngine(container, {
        starCount: 4200,
        enableWheelFlight: true,
      });
      unmountSectors = mountCosmicSectors(engine);
      useSpaceStore.getState().setWebglSupported(true);
    } catch {
      // Clean fallback to 2D Observatory Deck if browser disables WebGL
      const store = useSpaceStore.getState();
      store.setWebglSupported(false);
      store.setBootProgress(100);
      store.setBootComplete(true);
      store.setViewMode('2D');
      return;
    }

    return () => {
      if (unmountSectors) unmountSectors();
      if (engine) engine.dispose();
      const s = useSpaceStore.getState();
      s.setInspectionTarget(null);
      s.setFreeOrbit(false);
      s.setHoveredTarget(null);
      s.setIsWarping(false);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-label="3D Deep-Space Observatory Canvas"
      className="fixed inset-0 z-0 h-dvh w-full touch-none overflow-hidden bg-[#02040a] select-none"
    />
  );
};
