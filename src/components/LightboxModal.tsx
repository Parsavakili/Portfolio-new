import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Box, ChevronLeft, ChevronRight, Images, Play, X } from 'lucide-react';
import type { ImageAsset } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { isMiniCcsAsset } from '../utils/miniccsDetection';
import { PortfolioImage } from './PortfolioImage';
import { LiquidGlassSurface } from './LiquidGlassSurface';
import { useBodyScrollLock } from '../utils/scrollLock';
import { useAccessibleDialog } from '../utils/useAccessibleDialog';

const LazyMiniCcs3DViewer = lazy(() =>
  import('./MiniCcs3DViewer').then((m) => ({ default: m.MiniCcs3DViewer }))
);

interface LightboxModalProps {
  images: ImageAsset[];
  initialIndex?: number;
  onClose: () => void;
}

export const LightboxModal: React.FC<LightboxModalProps> = ({
  images,
  initialIndex = 0,
  onClose,
}) => {
  const { language, t } = usePortfolioI18n();
  const isFa = language === 'fa';
  const [index, setIndex] = useState(initialIndex);
  const [show3d, setShow3d] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const dialogRef = useAccessibleDialog(images.length > 0, onClose);

  useEffect(() => {
    setIndex(initialIndex);
    setShow3d(false);
  }, [initialIndex, images]);

  useBodyScrollLock(true);

  const goPrev = () => {
    if (images.length <= 1) return;
    setIndex((prev) => (prev - 1 + images.length) % images.length);
  };

  const goNext = () => {
    if (images.length <= 1) return;
    setIndex((prev) => (prev + 1) % images.length);
  };

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (images.length > 1 && e.key === 'ArrowRight') {
        setIndex((prev) => (prev + 1) % images.length);
      }
      if (images.length > 1 && e.key === 'ArrowLeft') {
        setIndex((prev) => (prev - 1 + images.length) % images.length);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [images.length, onClose]);

  const active = images[index];
  if (!active) return null;
  const miniCcsAvailable = isMiniCcsAsset(active);
  const is3dActive = miniCcsAvailable && show3d;

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1 || images.length <= 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || e.changedTouches.length !== 1 || images.length <= 1) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.25) {
      if (dx < 0) {
        goNext();
      } else {
        goPrev();
      }
    }
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={active.caption}
      data-allow-scroll="true"
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-[#02040a]/92 p-3 backdrop-blur-xs sm:p-8"
      onClick={onClose}
    >
      <div
        data-allow-scroll="true"
        className="relative flex max-h-[94dvh] w-full max-w-4xl flex-col gap-3 sm:gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2.5 text-slate-200 sm:gap-4">
          <LiquidGlassSurface
            as="div"
            bezel={10}
            scale={20}
            className="min-w-0 flex-1 rounded-2xl px-3.5 py-1.5 sm:flex-initial sm:rounded-full sm:px-4"
          >
            <p className="truncate text-xs font-medium text-white sm:text-sm">{active.caption}</p>
            {(active.label || images.length > 1) && (
              <p className="truncate font-mono text-[11px] tabular-nums text-slate-300">
                {active.label ?? ''}
                {active.label && images.length > 1 ? ' · ' : ''}
                {images.length > 1 ? `${index + 1} / ${images.length}` : ''}
              </p>
            )}
          </LiquidGlassSurface>

          <div className="flex shrink-0 items-center gap-2">
            {miniCcsAvailable && (
              <div className="inline-flex items-center gap-0.5 rounded-full border border-white/25 bg-slate-950/80 p-0.5 shadow-lg backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => setShow3d(true)}
                  className={`inline-flex min-h-[30px] items-center gap-1 rounded-full px-3 font-mono text-xs font-semibold transition-colors ${
                    is3dActive
                      ? 'bg-cyan-400 text-[#020617]'
                      : 'text-slate-200 hover:bg-white/12 hover:text-white'
                  }`}
                >
                  <Box className="h-3.5 w-3.5 shrink-0" />
                  <span>{isFa ? 'سه‌بعدی' : '3D'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShow3d(false)}
                  className={`inline-flex min-h-[30px] items-center gap-1 rounded-full px-3 font-mono text-xs font-semibold transition-colors ${
                    !is3dActive
                      ? 'bg-cyan-400 text-[#020617]'
                      : 'text-slate-200 hover:bg-white/12 hover:text-white'
                  }`}
                >
                  <Images className="h-3.5 w-3.5 shrink-0" />
                  <span>{isFa ? 'تصویر' : 'Photo'}</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label={t.lightbox.closeViewer}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/25 bg-slate-950/80 text-slate-100 shadow-lg backdrop-blur-md transition-all hover:border-cyan-400/60 hover:bg-slate-900 active:scale-95 sm:h-10 sm:w-10"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div
          dir="ltr"
          onTouchStart={is3dActive ? undefined : handleTouchStart}
          onTouchEnd={is3dActive ? undefined : handleTouchEnd}
          className="relative overflow-hidden rounded-2xl border border-white/16 bg-[#0D1321] shadow-2xl"
        >
          {is3dActive ? (
            <Suspense
              fallback={
                <div
                  className="flex w-full items-center justify-center bg-[#0b1322] font-mono text-xs text-slate-300"
                  style={{ height: 'clamp(340px, 58dvh, 540px)' }}
                >
                  {isFa ? 'در حال بارگذاری مدل سه‌بعدی MINICCS...' : 'Loading 3D MINICCS PCB...'}
                </div>
              }
            >
              <LazyMiniCcs3DViewer
                language={language}
                heightStyle="clamp(340px, 58dvh, 540px)"
                lazyMountInViewport={false}
              />
            </Suspense>
          ) : (
            <>
              <PortfolioImage
                asset={active}
                aspectClass="aspect-[4/3] sm:aspect-[16/10] max-h-[62dvh] sm:max-h-[72dvh]"
                imgClassName={active.bgClass ? 'object-contain' : 'object-contain bg-slate-950'}
                showSlotHint
              />

              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={goPrev}
                    aria-label={t.lightbox.prevImage}
                    className="absolute left-2.5 top-1/2 z-20 inline-flex h-11 w-11 shrink-0 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-slate-950/75 text-white shadow-lg backdrop-blur-md transition-all hover:border-cyan-400/70 hover:bg-slate-900/95 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 sm:left-3.5"
                  >
                    <ChevronLeft className="h-5 w-5 shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    aria-label={t.lightbox.nextImage}
                    className="absolute right-2.5 top-1/2 z-20 inline-flex h-11 w-11 shrink-0 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-slate-950/75 text-white shadow-lg backdrop-blur-md transition-all hover:border-cyan-400/70 hover:bg-slate-900/95 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 sm:right-3.5"
                  >
                    <ChevronRight className="h-5 w-5 shrink-0" />
                  </button>
                </>
              )}
            </>
          )}
        </div>

        {!is3dActive && images.length > 1 && (
          <div className="flex max-w-full justify-center">
            <LiquidGlassSurface
              as="div"
              bezel={11}
              scale={22}
              className="inline-flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto scrollbar-none rounded-full p-1"
            >
              {images.map((img, i) => (
                <button
                  key={img.src}
                  type="button"
                  onClick={() => setIndex(i)}
                  className={`lg-item inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1 font-mono text-xs ${
                    i === index ? 'lg-item--active font-semibold' : ''
                  }`}
                >
                  {img.mediaType === 'video' && <Play className="h-3 w-3 shrink-0 fill-current" />}
                  {i + 1}
                  {img.label ? `. ${img.label}` : ''}
                </button>
              ))}
            </LiquidGlassSurface>
          </div>
        )}
      </div>
    </div>
  );
};
