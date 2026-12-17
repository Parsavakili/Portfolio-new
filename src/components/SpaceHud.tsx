import React, { Suspense } from 'react';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import { SpaceHudDetailsPanel } from './space-hud/SpaceHudDetailsPanel';
import {
  SpaceHudBottomBar,
  SpaceHudStageControls,
} from './space-hud/SpaceHudStageOverlays';
import { SpaceHudTopNav } from './space-hud/SpaceHudTopNav';
import {
  useSpaceHudController,
  type SpaceHudProps,
} from './space-hud/useSpaceHudController';

const LazyGuestbookModal = lazyWithRetry(() =>
  import('./GuestbookModal').then((m) => ({ default: m.GuestbookModal }))
);

export const SpaceHud: React.FC<SpaceHudProps> = ({
  onSelectProject,
  onOpenLightbox,
}) => {
  const controller = useSpaceHudController({
    onSelectProject,
    onOpenLightbox,
  });

  return (
    <div
      dir="ltr"
      className="pointer-events-none fixed inset-0 z-20 flex h-dvh w-full max-w-full flex-col justify-between overflow-hidden"
    >
      <SpaceHudTopNav controller={controller} />

      {/* =====================================================================
          MIDDLE STAGE: LEFT VERTICAL STEPPER + RIGHT DETAILS PANEL
      ===================================================================== */}
      <div className="relative flex min-h-0 flex-1 items-start justify-between overflow-hidden px-2.5 py-1.5 sm:px-4 sm:py-2">
        <SpaceHudStageControls controller={controller} />
        <SpaceHudDetailsPanel controller={controller} />
      </div>

      {/* =====================================================================
          CLEAN BOTTOM GROUPED CAPSULES: PROGRESS + ZOOM/RESET + PREV/NEXT
      ===================================================================== */}
      <SpaceHudBottomBar controller={controller} />

      {controller.guestbookOpen && (
        <Suspense fallback={null}>
          <LazyGuestbookModal
            isFa={controller.isRtl}
            onClose={() => controller.setGuestbookOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
};
