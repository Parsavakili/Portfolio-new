import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Box, CheckCircle2, ChevronLeft, ChevronRight, Expand, Images, Play, X } from 'lucide-react';
import type { ImageAsset, ProjectItem } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { isMiniCcsProject } from '../utils/miniccsDetection';
import { PortfolioImage } from './PortfolioImage';
import { LiquidGlassSurface } from './LiquidGlassSurface';
import { useBodyScrollLock } from '../utils/scrollLock';

const LazyMiniCcs3DViewer = lazy(() =>
  import('./MiniCcs3DViewer').then((m) => ({ default: m.MiniCcs3DViewer }))
);

interface ProjectDetailModalProps {
  project: ProjectItem | null;
  onClose: () => void;
  onOpenLightbox: (images: ImageAsset[], index: number) => void;
}

export const ProjectDetailModal: React.FC<ProjectDetailModalProps> = ({
  project,
  onClose,
  onOpenLightbox,
}) => {
  const { t, language, getCategoryLabel } = usePortfolioI18n();
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [mediaView, setMediaView] = useState<'3d' | 'gallery'>('3d');
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const isMiniCcs = isMiniCcsProject(project);
  const isFa = language === 'fa';

  useEffect(() => {
    setActiveImageIndex(0);
    setMediaView(isMiniCcsProject(project) ? '3d' : 'gallery');
  }, [project]);

  useBodyScrollLock(Boolean(project));

  useEffect(() => {
    if (!project) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [project, onClose]);

  if (!project) return null;

  const currentImage = project.images[activeImageIndex] ?? project.images[0];
  const hasMultipleImages = project.images.length > 1;

  const goPrev = () => {
    if (!hasMultipleImages) return;
    setActiveImageIndex((prev) => (prev - 1 + project.images.length) % project.images.length);
  };

  const goNext = () => {
    if (!hasMultipleImages) return;
    setActiveImageIndex((prev) => (prev + 1) % project.images.length);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1 || !hasMultipleImages) return;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || e.changedTouches.length !== 1 || !hasMultipleImages) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.25) {
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
      data-allow-scroll="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-2.5 backdrop-blur-xs sm:p-6"
      onClick={onClose}
    >
      <div
        data-allow-scroll="true"
        className="lg-modal-adaptive relative max-h-[92dvh] w-full max-w-3xl overflow-y-auto overscroll-contain [touch-action:pan-y_pinch-zoom] rounded-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="sticky top-0 z-20 flex items-start justify-between gap-3 border-b border-slate-200/70 bg-white/75 px-4 py-3.5 backdrop-blur-md sm:gap-4 sm:px-6 sm:py-4 dark:border-white/12 dark:bg-[#091122]/75">
          <div className="min-w-0">
            <p className="typo-ui truncate text-[11px] text-cyan-700 sm:text-xs dark:text-cyan-400">
              {t.projects.modalPrefix} {getCategoryLabel(project.category)} ·{' '}
              {project.organization}
            </p>
            <h3
              id="project-modal-title"
              className="typo-heading mt-1 text-base font-bold tracking-tight text-slate-950 sm:text-xl dark:text-white"
            >
              {project.title}
            </h3>
          </div>
          <LiquidGlassSurface
            as="div"
            variant="adaptive"
            bezel={9}
            scale={18}
            className="inline-flex shrink-0 rounded-full"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label={t.projects.closeModalAria}
              className="lg-pill-btn inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-700 sm:h-9 sm:w-9 dark:text-slate-200"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </LiquidGlassSurface>
        </div>

        {/* Body */}
        <div className="space-y-5 p-4 sm:space-y-6 sm:p-6">
          {/* Mode Switcher for MiniCCS (Interactive 3D PCB vs Renders Gallery) */}
          {isMiniCcs && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <LiquidGlassSurface
                as="div"
                variant="adaptive"
                bezel={10}
                scale={20}
                className="inline-flex items-center gap-1 rounded-full p-1"
              >
                <button
                  type="button"
                  onClick={() => setMediaView('3d')}
                  className={`lg-item typo-hud inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap px-3.5 py-1 text-xs ${
                    mediaView === '3d' ? 'lg-item--active font-semibold' : ''
                  }`}
                >
                  <Box className="h-3.5 w-3.5 shrink-0" />
                  {isFa ? 'مدل سه‌بعدی تعاملی' : 'Interactive 3D PCB'}
                </button>
                <button
                  type="button"
                  onClick={() => setMediaView('gallery')}
                  className={`lg-item typo-hud inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap px-3.5 py-1 text-xs ${
                    mediaView === 'gallery' ? 'lg-item--active font-semibold' : ''
                  }`}
                >
                  <Images className="h-3.5 w-3.5 shrink-0" />
                  {isFa ? 'تصاویر Altium PCB' : 'Altium PCB Renders'}
                </button>
              </LiquidGlassSurface>
              {mediaView === '3d' && (
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {isFa
                    ? 'نگه داشتن = نمای گسترده قطعات · رها کردن = بازگشت'
                    : 'Press & hold = exploded view · Release = reassemble'}
                </span>
              )}
            </div>
          )}

          {/* Interactive 3D MINICCS V.1 Hardware Model */}
          {isMiniCcs && mediaView === '3d' ? (
            <Suspense
              fallback={
                <div
                  className="flex w-full items-center justify-center rounded-2xl border border-slate-700/70 bg-[#0b1322] font-mono text-xs text-slate-300"
                  style={{ height: 'clamp(330px, 50dvh, 490px)' }}
                >
                  {isFa ? 'در حال بارگذاری مدل سه‌بعدی MINICCS V.1...' : 'Loading 3D MINICCS V.1 hardware model...'}
                </div>
              }
            >
              <LazyMiniCcs3DViewer
                language={language}
                lazyMountInViewport={false}
              />
            </Suspense>
          ) : (
            /* Gallery */
            currentImage && (
              <div className="space-y-3">
                <div
                  dir="ltr"
                  onTouchStart={handleTouchStart}
                  onTouchEnd={handleTouchEnd}
                  className="relative overflow-hidden rounded-2xl border border-slate-200/80 dark:border-white/12"
                >
                  <PortfolioImage
                    asset={currentImage}
                    aspectClass="aspect-[16/10]"
                    onOpenLightbox={() => onOpenLightbox(project.images, activeImageIndex)}
                  />

                {hasMultipleImages && currentImage.mediaType !== 'video' && (
                  <>
                    <button
                      type="button"
                      onClick={goPrev}
                      aria-label={t.lightbox.prevImage}
                      className="absolute left-2.5 top-1/2 z-20 inline-flex h-10 w-10 shrink-0 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-slate-950/75 text-white shadow-lg backdrop-blur-md transition-all hover:border-cyan-400/70 hover:bg-slate-900 active:scale-95"
                    >
                      <ChevronLeft className="h-5 w-5 shrink-0" />
                    </button>
                    <button
                      type="button"
                      onClick={goNext}
                      aria-label={t.lightbox.nextImage}
                      className="absolute right-2.5 top-1/2 z-20 inline-flex h-10 w-10 shrink-0 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-slate-950/75 text-white shadow-lg backdrop-blur-md transition-all hover:border-cyan-400/70 hover:bg-slate-900 active:scale-95"
                    >
                      <ChevronRight className="h-5 w-5 shrink-0" />
                    </button>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {hasMultipleImages ? (
                  <LiquidGlassSurface
                    as="div"
                    variant="adaptive"
                    bezel={10}
                    scale={20}
                    className="inline-flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto scrollbar-none rounded-full p-1"
                  >
                    {project.images.map((img, i) => (
                      <button
                        key={img.src}
                        type="button"
                        onClick={() => setActiveImageIndex(i)}
                        className={`lg-item typo-hud inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1 text-xs ${
                          i === activeImageIndex ? 'lg-item--active font-semibold' : ''
                        }`}
                      >
                        {img.mediaType === 'video' ? (
                          <>
                            <Play className="h-3 w-3 shrink-0 fill-current" />
                            {t.projects.videoLabel}: {img.label ?? t.projects.demo}
                          </>
                        ) : (
                          <>
                            {t.projects.photoLabel} {i + 1}
                            {img.label ? `: ${img.label}` : ''}
                          </>
                        )}
                      </button>
                    ))}
                  </LiquidGlassSurface>
                ) : (
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {currentImage.caption}
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => onOpenLightbox(project.images, activeImageIndex)}
                  className="typo-hud inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-300/80 bg-white/70 px-3 py-1 text-xs font-medium text-cyan-700 transition-all hover:border-cyan-500/60 active:scale-[0.97] dark:border-white/18 dark:bg-white/10 dark:text-cyan-300"
                >
                  <Expand className="h-3.5 w-3.5" />
                  {t.projects.openFullscreen}
                </button>
              </div>
            </div>
            )
          )}

          <p className="text-base leading-relaxed text-slate-700 dark:text-slate-200">
            {project.tagline}
          </p>

          {/* Key Engineering Highlights */}
          <div>
            <h4 className="typo-ui text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
              {t.projects.highlightsTitle}
            </h4>
            <ul className="mt-3 space-y-3">
              {project.highlights.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-[#10B981]" />
                  <span>
                    {item.label && (
                      <strong className="font-semibold text-slate-950 dark:text-white">
                        {item.label}:{' '}
                      </strong>
                    )}
                    {item.text}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Technical Stack */}
          <div className="border-t border-slate-200/70 pt-4 dark:border-white/10">
            <h4 className="typo-ui text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
              {t.projects.stackTitle}
            </h4>
            <p
              dir="ltr"
              className="typo-spec mt-2 text-xs leading-6 text-slate-700 dark:text-slate-300"
            >
              {project.techStack.join(' · ')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
