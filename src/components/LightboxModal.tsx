import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Play, X } from 'lucide-react';
import type { ImageAsset } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { PortfolioImage } from './PortfolioImage';
import { LiquidGlassSurface } from './LiquidGlassSurface';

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
  const { t } = usePortfolioI18n();
  const [index, setIndex] = useState(initialIndex);

  useEffect(() => {
    setIndex(initialIndex);
  }, [initialIndex, images]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (images.length > 1 && e.key === 'ArrowRight') {
        setIndex((prev) => (prev + 1) % images.length);
      }
      if (images.length > 1 && e.key === 'ArrowLeft') {
        setIndex((prev) => (prev - 1 + images.length) % images.length);
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [images.length, onClose]);

  const active = images[index];
  if (!active) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={active.caption}
      data-allow-scroll="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#02040a]/90 p-4 backdrop-blur-xs sm:p-8"
      onClick={onClose}
    >
      <div
        data-allow-scroll="true"
        className="relative flex w-full max-w-4xl flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 text-slate-200">
          <LiquidGlassSurface
            as="div"
            bezel={10}
            scale={20}
            className="min-w-0 rounded-full px-4 py-1.5"
          >
            <p className="truncate text-sm font-medium text-white">{active.caption}</p>
            {(active.label || images.length > 1) && (
              <p className="truncate font-mono text-[11px] tabular-nums text-slate-300">
                {active.label ?? ''}
                {active.label && images.length > 1 ? ' · ' : ''}
                {images.length > 1 ? `${index + 1} / ${images.length}` : ''}
              </p>
            )}
          </LiquidGlassSurface>

          <LiquidGlassSurface
            as="div"
            bezel={10}
            scale={20}
            className="inline-flex shrink-0 rounded-full"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label={t.lightbox.closeViewer}
              className="lg-pill-btn inline-flex h-9.5 w-9.5 items-center justify-center rounded-full text-slate-100"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </LiquidGlassSurface>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-white/16 bg-[#0D1321] shadow-2xl">
          <PortfolioImage
            asset={active}
            aspectClass="aspect-[16/10]"
            imgClassName={active.bgClass ? 'object-contain' : 'object-contain bg-slate-950'}
            showSlotHint
          />

          {images.length > 1 && (
            <>
              <LiquidGlassSurface
                as="div"
                bezel={10}
                scale={22}
                className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full"
              >
                <button
                  type="button"
                  onClick={() => setIndex((prev) => (prev - 1 + images.length) % images.length)}
                  aria-label={t.lightbox.prevImage}
                  className="lg-pill-btn inline-flex h-10 w-10 items-center justify-center rounded-full text-white"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              </LiquidGlassSurface>
              <LiquidGlassSurface
                as="div"
                bezel={10}
                scale={22}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full"
              >
                <button
                  type="button"
                  onClick={() => setIndex((prev) => (prev + 1) % images.length)}
                  aria-label={t.lightbox.nextImage}
                  className="lg-pill-btn inline-flex h-10 w-10 items-center justify-center rounded-full text-white"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </LiquidGlassSurface>
            </>
          )}
        </div>

        {images.length > 1 && (
          <div className="flex justify-center">
            <LiquidGlassSurface
              as="div"
              bezel={11}
              scale={22}
              className="inline-flex flex-wrap justify-center gap-1 rounded-full p-1"
            >
              {images.map((img, i) => (
                <button
                  key={img.src}
                  type="button"
                  onClick={() => setIndex(i)}
                  className={`lg-item inline-flex items-center gap-1.5 px-3 py-1 font-mono text-xs ${
                    i === index ? 'lg-item--active font-semibold' : ''
                  }`}
                >
                  {img.mediaType === 'video' && <Play className="h-3 w-3 fill-current" />}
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
