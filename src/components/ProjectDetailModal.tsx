import React, { useEffect, useState } from 'react';
import { CheckCircle2, Expand, Play, X } from 'lucide-react';
import type { ImageAsset, ProjectItem } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { PortfolioImage } from './PortfolioImage';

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#02040a]/88 p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        data-allow-scroll="true"
        className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto border border-cyan-500/35 bg-white shadow-2xl dark:border-cyan-500/40 dark:bg-[#050914]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4 dark:border-cyan-500/25 dark:bg-[#050914]">
          <div className="min-w-0">
            <p className="font-mono text-xs text-cyan-700 dark:text-[#22d3ee]">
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
          <button
            type="button"
            onClick={onClose}
            aria-label={t.projects.closeModalAria}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-cyan-500 hover:text-slate-950 dark:border-slate-700 dark:text-slate-300 dark:hover:border-[#00E5FF] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-6 p-6">
          {/* Gallery */}
          <div className="space-y-3">
            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
              <PortfolioImage
                asset={currentImage}
                aspectClass="aspect-[16/10]"
                onOpenLightbox={() => onOpenLightbox(project.images, activeImageIndex)}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {project.images.length > 1 ? (
                <div className="flex flex-wrap gap-2">
                  {project.images.map((img, i) => (
                    <button
                      key={img.src}
                      type="button"
                      onClick={() => setActiveImageIndex(i)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-mono text-xs transition-colors ${
                        i === activeImageIndex
                          ? 'border-cyan-600 bg-cyan-50 text-cyan-800 dark:border-[#00E5FF] dark:bg-[#00E5FF]/10 dark:text-[#00E5FF]'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {img.mediaType === 'video' ? (
                        <>
                          <Play className="h-3 w-3 fill-current" />
                          {t.projects.videoLabel}: {img.label ?? t.projects.demo}
                        </>
                      ) : (
                        <>
                          {t.projects.photoLabel} {i + 1}:{' '}
                          {img.label ?? img.src.replace('/images/', '')}
                        </>
                      )}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  {currentImage.caption}
                </span>
              )}

              <button
                type="button"
                onClick={() => onOpenLightbox(project.images, activeImageIndex)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-xs font-medium text-cyan-700 hover:underline dark:text-[#00E5FF]"
              >
                <Expand className="h-3.5 w-3.5" />
                {t.projects.openFullscreen}
              </button>
            </div>
          </div>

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
          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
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
