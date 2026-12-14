import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, X } from 'lucide-react';
import { useBodyScrollLock } from '../utils/scrollLock';
import { GuestbookSection } from './GuestbookSection';

interface BoundaryState {
  hasError: boolean;
}

export class GuestbookErrorBoundary extends React.Component<
  { isFa: boolean; children: React.ReactNode },
  BoundaryState
> {
  constructor(props: { isFa: boolean; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    // Keep any isolated guestbook rendering anomaly from crashing the whole site.
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center gap-3 p-8 text-center text-sm text-slate-300">
          <AlertCircle className="h-6 w-6 text-amber-400" aria-hidden="true" />
          <p>
            {this.props.isFa
              ? 'در بارگذاری دفتر مهمان مشکلی پیش آمد.'
              : 'Something went wrong while loading the guestbook.'}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="min-h-[40px] rounded-xl border border-cyan-400/50 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
          >
            {this.props.isFa ? 'تلاش مجدد' : 'Try again'}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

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

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isFa ? 'دفتر مهمان' : 'Guestbook'}
      data-allow-scroll="true"
      dir={isFa ? 'rtl' : 'ltr'}
      className="pwa-modal-safe-y pointer-events-auto fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain bg-black/75 px-2.5 backdrop-blur-sm sm:px-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="lg-panel-readable relative my-auto w-full max-w-4xl overflow-hidden rounded-3xl text-slate-100"
      >
        <div className="flex items-center justify-between border-b border-white/12 px-4 py-3">
          <h2 className="text-sm font-semibold">
            {isFa ? 'دفتر مهمان' : 'Guestbook'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={isFa ? 'بستن' : 'Close'}
            className="lg-item inline-flex h-10 w-10 items-center justify-center sm:h-9 sm:w-9"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div
          data-allow-scroll="true"
          className="max-h-[84dvh] overflow-y-auto overscroll-contain [touch-action:pan-y_pinch-zoom]"
        >
          <GuestbookErrorBoundary isFa={isFa}>
            <GuestbookSection inModal />
          </GuestbookErrorBoundary>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modal, document.body);
  }
  return modal;
};
