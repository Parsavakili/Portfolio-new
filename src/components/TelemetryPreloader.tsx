import React, { useEffect, useState } from 'react';
import { useSpaceStore } from '../store/useSpaceStore';

/**
 * Lightweight, non-blocking 3D engine readiness indicator.
 * Never blocks the screen or prevents immediate interaction on mobile phones.
 */
export const TelemetryPreloader: React.FC = () => {
  const bootProgress = useSpaceStore((s) => s.bootProgress);
  const bootComplete = useSpaceStore((s) => s.bootComplete);
  const [dismissed, setDismissed] = useState(false);

  // Dismiss quickly once boot finishes OR after a strict 1.8s failsafe timeout
  useEffect(() => {
    const delay = bootComplete ? 220 : 1800;
    const timer = window.setTimeout(() => setDismissed(true), delay);
    return () => window.clearTimeout(timer);
  }, [bootComplete]);

  if (dismissed) return null;

  return (
    <div
      aria-hidden={bootComplete}
      className={`pointer-events-none fixed left-1/2 top-16 z-30 -translate-x-1/2 transition-opacity duration-300 ${
        bootComplete ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <div className="flex items-center gap-3 border border-cyan-500/35 bg-[#050914]/95 px-3.5 py-2 shadow-lg">
        <span className="h-2 w-2 animate-pulse bg-[#22d3ee]" />
        <span className="font-mono text-[11px] text-cyan-300">
          Loading 3D Scene {Math.min(100, Math.round(bootProgress))}%
        </span>
      </div>
    </div>
  );
};
