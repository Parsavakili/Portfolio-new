import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Images, Play } from 'lucide-react';
import {
  PROJECT_CATEGORIES,
  type ImageAsset,
  type ProjectCategory,
  type ProjectItem,
} from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { PortfolioImage } from './PortfolioImage';
import { Tilt3DCard } from './Tilt3DCard';

interface ProjectsSectionProps {
  onSelectProject: (project: ProjectItem) => void;
  onOpenLightbox: (images: ImageAsset[], index?: number) => void;
  effects3D: boolean;
}

export const ProjectsSection: React.FC<ProjectsSectionProps> = ({
  onSelectProject,
  onOpenLightbox,
  effects3D,
}) => {
  const { t, data, getCategoryLabel } = usePortfolioI18n();
  const projects = data.projects;
  const [activeCategory, setActiveCategory] = useState<ProjectCategory>('All');
  const [cardImageIndex, setCardImageIndex] = useState<Record<string, number>>({});

  const filteredProjects = useMemo(() => {
    if (activeCategory === 'All') return projects;
    return projects.filter((p) => p.category === activeCategory);
  }, [activeCategory, projects]);

  const getCount = (cat: ProjectCategory) =>
    cat === 'All' ? projects.length : projects.filter((p) => p.category === cat).length;

  return (
    <section
      id="projects"
      className="border-b border-slate-200/80 py-20 dark:border-slate-800/80"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Section Heading + Interactive Segmented Filter */}
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-medium text-cyan-700 dark:text-[#00E5FF]">
              {t.projects.kicker}
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
              {t.projects.title}
            </h2>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
              {t.projects.subtitle}
            </p>
          </div>

          {/* Segmented Filter Control */}
          <div
            role="tablist"
            aria-label={t.projects.filterAria}
            className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/90 p-1 dark:border-slate-800 dark:bg-[#0F1626]/95"
          >
            {PROJECT_CATEGORIES.map((category) => {
              const selected = activeCategory === category;
              return (
                <button
                  key={category}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => setActiveCategory(category)}
                  className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                    selected
                      ? 'bg-white text-slate-950 shadow-sm dark:bg-[#00E5FF] dark:text-[#0A0E17]'
                      : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {getCategoryLabel(category)}{' '}
                  <span className="font-mono tabular-nums opacity-75">
                    ({getCount(category)})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Projects Grid */}
        {filteredProjects.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-slate-200/90 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800/90 dark:bg-[#0F1626] dark:text-slate-400">
            {getCategoryLabel(activeCategory)} — 0
          </div>
        ) : (
        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
          {filteredProjects.map((project) => {
            const rawIdx = cardImageIndex[project.id] ?? 0;
            const activeImgIdx =
              rawIdx >= 0 && rawIdx < project.images.length ? rawIdx : 0;
            const activeAsset = project.images[activeImgIdx] ?? project.images[0];

            return (
              <Tilt3DCard
                key={project.id}
                disabled={!effects3D || activeAsset.mediaType === 'video'}
                maxTilt={4.5}
                className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-sm transition-colors duration-200 hover:border-cyan-500/60 dark:border-slate-800/90 dark:bg-[#0F1626]/95 dark:hover:border-[#00E5FF]/50"
              >
                <article className="flex h-full flex-col">
                  {/* Media Container */}
                  <div className="relative border-b border-slate-200/80 dark:border-slate-800/80">
                    <PortfolioImage
                      asset={activeAsset}
                      aspectClass="aspect-[16/10]"
                      onOpenLightbox={() => onOpenLightbox(project.images, activeImgIdx)}
                    />

                    {project.images.length > 1 && (
                      <div
                        dir="ltr"
                        className={`absolute z-20 flex items-center gap-1 rounded-lg border border-white/15 bg-slate-950/90 p-1 ${
                          activeAsset.mediaType === 'video'
                            ? 'top-3 left-3'
                            : 'bottom-3 right-3'
                        }`}
                      >
                        <Images className="ml-1.5 h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
                        {project.images.map((img, i) => (
                          <button
                            key={img.src}
                            type="button"
                            aria-label={t.projects.viewMedia(img.label, i)}
                            onClick={() =>
                              setCardImageIndex((prev) => ({ ...prev, [project.id]: i }))
                            }
                            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[11px] transition-colors ${
                              i === activeImgIdx
                                ? 'bg-[#00E5FF] font-semibold text-[#0A0E17]'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            {img.mediaType === 'video' ? (
                              <>
                                <Play className="h-2.5 w-2.5 fill-current" />
                                <span>{t.projects.demo}</span>
                              </>
                            ) : (
                              i + 1
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Card Content */}
                  <div className="flex flex-1 flex-col p-6">
                    {/* Quiet 1-line unboxed metadata kicker */}
                    <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                      <span className="text-cyan-700 dark:text-[#00E5FF]">
                        {getCategoryLabel(project.category)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{project.organization}</span>
                    </div>

                    <h3 className="mt-2.5 text-lg font-bold leading-snug text-slate-950 dark:text-white">
                      {project.title}
                    </h3>

                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {project.tagline}
                    </p>

                    {/* Concise Engineering Highlights Preview */}
                    <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-sm text-slate-600 dark:border-slate-800/80 dark:text-slate-300">
                      {project.highlights.slice(0, 3).map((highlight, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {highlight.label ? (
                            <>
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {highlight.label}:{' '}
                              </span>
                              {highlight.text}
                            </>
                          ) : (
                            highlight.text
                          )}
                        </li>
                      ))}
                    </ul>

                    {/* Tech Stack + Details CTA */}
                    <div className="mt-auto pt-5">
                      <p
                        dir="ltr"
                        className="border-t border-slate-100 pt-3.5 font-mono text-[11px] leading-5 text-slate-500 dark:border-slate-800/80 dark:text-slate-400"
                      >
                        {project.techStack.join(' · ')}
                      </p>

                      <div className="mt-4 flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => onSelectProject(project)}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-900 transition-colors hover:border-cyan-600 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-100 dark:hover:border-[#00E5FF] dark:hover:text-[#00E5FF]"
                        >
                          {t.projects.fullSpecs}
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>

                        {project.highlights.length > 3 && (
                          <span className="font-mono text-[11px] text-emerald-700 dark:text-[#10B981]">
                            {t.projects.moreSpecs(project.highlights.length - 3)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              </Tilt3DCard>
            );
          })}
        </div>
        )}
      </div>
    </section>
  );
};
