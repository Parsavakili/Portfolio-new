import React, { useEffect, useState } from 'react';
import { CheckCircle2, Expand, Play, X } from 'lucide-react';
import type { ImageAsset, ProjectItem } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { PortfolioImage } from './PortfolioImage';
import { LiquidGlassSurface } from './LiquidGlassSurface';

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
  const { t, getCategoryLabel } = usePortfolioI18n();
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  useEffect(() => {
    setActiveImageIndex(0);
  }, [project?.id]);

  useEffect(() => {
    if (!project) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [project, onClose]);

  if (!project) return null;

  const currentImage = project.images[activeImageIndex] ?? project.images[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
      data-allow-scroll="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs sm:p-6"
      onClick={onClose}
    >
      <div
        data-allow-scroll="true"
        className="lg-card-2d relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white/88! dark:bg-[#080f1f]/86!"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200/80 bg-white/88 px-6 py-4 backdrop-blur-md dark:border-white/12 dark:bg-[#080f1f]/88">
          <div className="min-w-0">
            <p className="font-mono text-xs text-cyan-700 dark:text-cyan-400">
              {t.projects.modalPrefix} {getCategoryLabel(project.category)} ·{' '}
              {project.organization}
            </p>
            <h3
              id="project-modal-title"
              className="mt-1 text-lg font-bold text-slate-950 sm:text-xl dark:text-white"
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
              className="lg-pill-btn inline-flex h-8.5 w-8.5 items-center justify-center rounded-full text-slate-700 dark:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </LiquidGlassSurface>
        </div>

        {/* Body */}
        <div className="space-y-6 p-6">
          {/* Gallery */}
          {currentImage && (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-white/12">
                <PortfolioImage
                  asset={currentImage}
                  aspectClass="aspect-[16/10]"
                  onOpenLightbox={() => onOpenLightbox(project.images, activeImageIndex)}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {project.images.length > 1 ? (
                  <LiquidGlassSurface
                    as="div"
                    variant="adaptive"
                    bezel={10}
                    scale={20}
                    className="inline-flex flex-wrap gap-1 rounded-full p-1"
                  >
                    {project.images.map((img, i) => (
                      <button
                        key={img.src}
                        type="button"
                        onClick={() => setActiveImageIndex(i)}
                        className={`lg-item inline-flex items-center gap-1.5 px-3 py-1 font-mono text-xs ${
                          i === activeImageIndex ? 'lg-item--active font-semibold' : ''
                        }`}
                      >
                        {img.mediaType === 'video' ? (
                          <>
                            <Play className="h-3 w-3 fill-current" />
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
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-300/80 bg-white/70 px-3 py-1 font-mono text-xs font-medium text-cyan-700 transition-all hover:border-cyan-500/60 active:scale-[0.97] dark:border-white/18 dark:bg-white/10 dark:text-cyan-300"
                >
                  <Expand className="h-3.5 w-3.5" />
                  {t.projects.openFullscreen}
                </button>
              </div>
            </div>
          )}

          <p className="text-base leading-relaxed text-slate-700 dark:text-slate-200">
            {project.tagline}
          </p>

          {/* Key Engineering Highlights */}
          <div>
            <h4 className="font-mono text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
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
            <h4 className="font-mono text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
              {t.projects.stackTitle}
            </h4>
            <p
              dir="ltr"
              className="mt-2 font-mono text-xs leading-6 text-slate-700 dark:text-slate-300"
            >
              {project.techStack.join(' · ')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
