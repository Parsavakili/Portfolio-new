import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { useBodyScrollLock } from '../utils/scrollLock';
import { GuestbookSection } from './GuestbookSection';

/**
 * Modal wrapper so the guestbook is reachable from the 3D HUD as well, without
 * pulling the whole 2D layout into the space view.
 */
export const GuestbookModal: React.FC<{
  isFa: boolean;
  onClose: () => void;
}> = ({ isFa, onClose }) => {
  useBodyScrollLock(true);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isFa ? 'دفتر مهمان‌ها' : 'Guestbook'}
      data-allow-scroll="true"
      className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto overscroll-contain bg-black/75 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="lg-panel-readable relative my-auto w-full max-w-4xl overflow-hidden rounded-3xl text-slate-100"
      >
        <div className="flex items-center justify-between border-b border-white/12 px-4 py-3">
          <h2 className="text-sm font-semibold">
            {isFa ? 'دفتر مهمان‌ها' : 'Guestbook'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={isFa ? 'بستن' : 'Close'}
            className="lg-item inline-flex h-8 w-8 items-center justify-center"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div
          data-allow-scroll="true"
          className="max-h-[82dvh] overflow-y-auto overscroll-contain [touch-action:pan-y_pinch-zoom]"
        >
          <GuestbookSection />
        </div>
      </div>
    </div>
  );
};
