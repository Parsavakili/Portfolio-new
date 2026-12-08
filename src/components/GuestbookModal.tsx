import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { GuestbookSection } from './GuestbookSection';

/**
 * Modal wrapper so the guestbook is reachable from the 3D HUD as well, without
 * pulling the whole 2D layout into the space view.
 */
export const GuestbookModal: React.FC<{
  isFa: boolean;
  onClose: () => void;
}> = ({ isFa, onClose }) => {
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
      className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/80 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative my-auto w-full max-w-4xl overflow-hidden border border-slate-800 bg-[#060B16] text-slate-100 shadow-2xl shadow-black/60"
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <h2 className="text-sm font-semibold">
            {isFa ? 'دفتر مهمان‌ها' : 'Guestbook'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={isFa ? 'بستن' : 'Close'}
            className="inline-flex h-8 w-8 items-center justify-center border border-slate-700 bg-[#090F1E] text-slate-300 transition-colors hover:border-cyan-500 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="max-h-[80vh] overflow-y-auto">
          <GuestbookSection />
        </div>
      </div>
    </div>
  );
};
