import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Play, X } from 'lucide-react';
import type { ImageAsset } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { PortfolioImage } from './PortfolioImage';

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#02040a]/95 p-4 sm:p-8"
      onClick={onClose}
    >
      <div
        data-allow-scroll="true"
        className="relative flex w-full max-w-4xl flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 text-slate-200">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-white">{active.caption}</p>
            {(active.label || images.length > 1) && (
              <p className="truncate font-mono text-xs tabular-nums text-slate-400">
                {active.label ?? ''}
                {active.label && images.length > 1 ? ' · ' : ''}
                {images.length > 1 ? `${index + 1} / ${images.length}` : ''}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.lightbox.closeViewer}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/90 text-slate-200 transition-colors hover:border-[#00E5FF] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-[#0D1321]">
          <PortfolioImage
            asset={active}
            aspectClass="aspect-[16/10]"
            imgClassName={active.bgClass ? 'object-contain' : 'object-contain bg-slate-950'}
            showSlotHint
          />

          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setIndex((prev) => (prev - 1 + images.length) % images.length)}
                aria-label={t.lightbox.prevImage}
                className="absolute left-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg border border-slate-700 bg-slate-950/80 text-white transition-colors hover:border-[#00E5FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF]"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setIndex((prev) => (prev + 1) % images.length)}
                aria-label={t.lightbox.nextImage}
                className="absolute right-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg border border-slate-700 bg-slate-950/80 text-white transition-colors hover:border-[#00E5FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF]"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
        </div>

        {images.length > 1 && (
          <div className="flex flex-wrap justify-center gap-2">
            {images.map((img, i) => (
              <button
                key={img.src}
                type="button"
                onClick={() => setIndex(i)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-mono text-xs transition-colors ${
                  i === index
                    ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                    : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                }`}
              >
                {img.mediaType === 'video' && <Play className="h-3 w-3 fill-current" />}
                {i + 1}
                {img.label ? `. ${img.label}` : ''}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
