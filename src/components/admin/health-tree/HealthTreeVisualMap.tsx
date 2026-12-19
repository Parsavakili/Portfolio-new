import React, { useEffect, useState } from 'react';
import { Maximize2, Minimize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { HealthTreeCanvas } from './HealthTreeCanvas';
import type { HealthTreeFilter, HealthTreeNode } from './types';

export interface HealthTreeVisualMapProps {
  rootNode: HealthTreeNode | null;
  isFa: boolean;
  filter: HealthTreeFilter;
  expandedIds: Set<string>;
  selectedNodeId: string | null;
  onSelect: (id: string) => void;
  onToggleExpand: (id: string) => void;
}

export const HealthTreeVisualMap: React.FC<HealthTreeVisualMapProps> = ({
  rootNode,
  isFa,
  filter,
  expandedIds,
  selectedNodeId,
  onSelect,
  onToggleExpand,
}) => {
  const [zoom, setZoom] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    if (!fullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreen]);

  const zoomOut = () => setZoom((z) => Math.max(0.6, Math.round((z - 0.15) * 100) / 100));
  const zoomIn = () => setZoom((z) => Math.min(1.6, Math.round((z + 0.15) * 100) / 100));
  const resetFit = () => setZoom(1);

  const stage = (
    <div
      data-testid="health-tree-visual-map"
      className={`flex flex-col rounded-2xl border border-white/14 bg-[#030712] ${
        fullscreen ? 'fixed inset-3 z-50 shadow-2xl' : 'w-full min-w-0 max-w-full overflow-hidden'
      }`}
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
        <span className="text-xs font-semibold text-slate-200">
          {isFa ? 'نقشه بصری معماری سلامت' : 'Health Topology Visual Map'}
        </span>
        <div className="flex max-w-full flex-wrap items-center gap-1.5" dir="ltr">
          <button
            type="button"
            onClick={zoomOut}
            aria-label="Zoom out"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/[0.04] text-slate-200 hover:border-white/30"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[3.2rem] text-center font-mono text-xs text-slate-200">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={zoomIn}
            aria-label="Zoom in"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/[0.04] text-slate-200 hover:border-white/30"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={resetFit}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2 text-xs text-slate-200 hover:border-white/30"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Fit</span>
          </button>
          <button
            type="button"
            onClick={() => setFullscreen((v) => !v)}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/25"
          >
            {fullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
            <span>{fullscreen ? (isFa ? 'بستن' : 'Exit') : isFa ? 'تمام‌صفحه' : 'Fullscreen'}</span>
          </button>
        </div>
      </div>

      <div className="min-h-[360px] min-w-0 max-w-full flex-1 overflow-auto p-3">
        <div
          className="origin-top-left min-w-[920px] transition-transform"
          style={{ transform: `scale(${zoom})` }}
        >
          <HealthTreeCanvas
            rootNode={rootNode}
            isFa={isFa}
            filter={filter}
            expandedIds={expandedIds}
            selectedNodeId={selectedNodeId}
            onSelect={onSelect}
            onToggleExpand={onToggleExpand}
          />
        </div>
      </div>
    </div>
  );

  if (fullscreen) {
    return (
      <>
        <div className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm" onClick={() => setFullscreen(false)} />
        {stage}
      </>
    );
  }
  return stage;
};
