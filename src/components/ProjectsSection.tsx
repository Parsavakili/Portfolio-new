import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Box, ChevronLeft, ChevronRight, Images, Play } from 'lucide-react';
import {
  type ImageAsset,
  type ProjectCategory,
  type ProjectItem,
} from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { isMiniCcsProject } from '../utils/miniccsDetection';
import { PortfolioImage } from './PortfolioImage';
import { Tilt3DCard } from './Tilt3DCard';
import { LiquidGlassSurface } from './LiquidGlassSurface';
import { LiquidSliderIndicator } from './LiquidSliderIndicator';

const LazyMiniCcs3DViewer = lazy(() =>
  import('./MiniCcs3DViewer').then((m) => ({ default: m.MiniCcs3DViewer }))
);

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
  const { language, isRtl, t, data, projectCategories, getProjectCategoryLabel, siteSettings } =
    usePortfolioI18n();
  const isFa = language === 'fa';
  const filterTablistRef = useRef<HTMLElement | null>(null);

  // 'All' + the admin-edited category names, in the admin's order.
  const categoryFilters: ProjectCategory[] = useMemo(
    () => [
      'All',
      ...projectCategories.map((c) => c.name as Exclude<ProjectCategory, 'All'>),
    ],
    [projectCategories]
  );
  const projects = data.projects;
  const resolvedDefaultCategory: ProjectCategory = useMemo(() => {
    const desired = siteSettings.projectsDefaultCategory as ProjectCategory;
    return categoryFilters.includes(desired) ? desired : 'All';
  }, [categoryFilters, siteSettings.projectsDefaultCategory]);

  const [activeCategory, setActiveCategory] = useState<ProjectCategory>(
    resolvedDefaultCategory
  );
  const [cardImageIndex, setCardImageIndex] = useState<Record<string, number>>({});
  const [cardMediaMode, setCardMediaMode] = useState<Record<string, '3d' | 'gallery'>>({});

  useEffect(() => {
    setActiveCategory(resolvedDefaultCategory);
  }, [resolvedDefaultCategory]);

  const filteredProjects = useMemo(() => {
    if (activeCategory === 'All') return projects;
    return projects.filter((p) => p.category === activeCategory);
  }, [activeCategory, projects]);

  const getCount = (cat: ProjectCategory) =>
    cat === 'All' ? projects.length : projects.filter((p) => p.category === cat).length;

  return (
    <section
      id="projects"
      className="border-b border-slate-200/70 py-14 sm:py-20 dark:border-slate-800/70"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Section Heading + Interactive Liquid Glass Segmented Filter */}
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="typo-ui text-xs font-semibold uppercase tracking-[0.08em] text-cyan-700 dark:text-cyan-400">
              {t.projects.kicker}
            </p>
            <h2 className="typo-heading mt-2 text-3xl font-bold text-slate-950 sm:text-4xl dark:text-white">
              {t.projects.title}
            </h2>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
              {t.projects.subtitle}
            </p>
          </div>

          {/* Authentic Liquid Glass Segmented Tab Bar */}
          {siteSettings.showProjectCategoryFilter && (
            <LiquidGlassSurface
              as="div"
              surfaceRef={filterTablistRef}
              role="tablist"
              aria-label={t.projects.filterAria}
              variant="adaptive"
              bezel={12}
              scale={24}
              className="typo-hud lg-has-slider inline-flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto scrollbar-none rounded-full p-1 lg:flex-wrap lg:overflow-visible"
            >
              <LiquidSliderIndicator
                containerRef={filterTablistRef}
                activeKey={`${activeCategory}-${isRtl ? 'rtl' : 'ltr'}`}
                axis="both"
                variant="adaptive"
                autoScrollActive
              />
              {categoryFilters.map((category) => {
                const selected = activeCategory === category;
                return (
                  <button
                    key={category}
                    role="tab"
                    type="button"
                    aria-selected={selected}
                    data-liquid-active={selected ? 'true' : undefined}
                    onClick={() => setActiveCategory(category)}
                    className={`lg-item min-h-[36px] shrink-0 whitespace-nowrap px-3 py-1.5 text-xs font-medium ${
                      selected ? 'lg-item--slid-active font-semibold' : ''
                    }`}
                  >
                    {getProjectCategoryLabel(category)}{' '}
                    <span className="font-mono tabular-nums opacity-70">
                      ({getCount(category)})
                    </span>
                  </button>
                );
              })}
            </LiquidGlassSurface>
          )}
        </div>

        {/* Projects Grid */}
        {filteredProjects.length === 0 ? (
          <div className="lg-card-2d mt-10 rounded-2xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            {getProjectCategoryLabel(activeCategory)} — 0
          </div>
        ) : (
          <div
            className={`mt-10 grid grid-cols-1 gap-6 ${
              siteSettings.projectsGridColumns === 3
                ? 'md:grid-cols-2 lg:grid-cols-3'
                : 'md:grid-cols-2'
            }`}
          >
            {filteredProjects.map((project) => {
              const isMiniCcs = isMiniCcsProject(project);
              const mediaMode = isMiniCcs
                ? cardMediaMode[project.id] ?? '3d'
                : 'gallery';
              const show3dViewer = isMiniCcs && mediaMode === '3d';
              const rawIdx = cardImageIndex[project.id] ?? 0;
              const activeImgIdx =
                rawIdx >= 0 && rawIdx < project.images.length ? rawIdx : 0;
              const activeAsset = project.images[activeImgIdx] ?? project.images[0];

              return (
                <Tilt3DCard
                  key={project.id}
                  disabled={
                    !effects3D ||
                    !siteSettings.enableCardTilt ||
                    show3dViewer ||
                    activeAsset?.mediaType === 'video'
                  }
                  maxTilt={4.5}
                  className="lg-card-2d lg-card-2d--interactive flex flex-col overflow-hidden rounded-2xl"
                >
                  <article className="flex h-full flex-col">
                    {/* Media Container */}
                    <div
                      dir="ltr"
                      className="relative border-b border-slate-200/70 dark:border-white/10"
                    >
                      {show3dViewer ? (
                        <Suspense
                          fallback={
                            <div className="flex aspect-[16/10] w-full items-center justify-center bg-[#0b1322] font-mono text-xs text-slate-300">
                              {isFa
                                ? 'در حال بارگذاری مدل سه‌بعدی MINICCS...'
                                : 'Loading 3D MINICCS PCB...'}
                            </div>
                          }
                        >
                          <LazyMiniCcs3DViewer
                            language={language}
                            compact
                            aspectClassName="aspect-[16/10]"
                          />
                        </Suspense>
                      ) : (
                        <PortfolioImage
                          asset={activeAsset}
                          aspectClass="aspect-[16/10]"
                          hideExpandHint={isMiniCcs}
                          onOpenLightbox={() => onOpenLightbox(project.images, activeImgIdx)}
                        />
                      )}

                      {isMiniCcs && (
                        <div className="absolute right-2 top-2 z-20 inline-flex items-center gap-0.5 rounded-full border border-white/25 bg-slate-950/82 p-0.5 shadow-lg backdrop-blur-md sm:right-2.5 sm:top-2.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCardMediaMode((prev) => ({
                                ...prev,
                                [project.id]: '3d',
                              }));
                            }}
                            className={`inline-flex min-h-[26px] items-center gap-1 rounded-full px-2.5 font-mono text-[10px] font-semibold transition-colors ${
                              show3dViewer
                                ? 'bg-cyan-400 text-[#020617]'
                                : 'text-slate-200 hover:bg-white/12 hover:text-white'
                            }`}
                          >
                            <Box className="h-3 w-3 shrink-0" />
                            <span>3D</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCardMediaMode((prev) => ({
                                ...prev,
                                [project.id]: 'gallery',
                              }));
                            }}
                            className={`inline-flex min-h-[26px] items-center gap-1 rounded-full px-2.5 font-mono text-[10px] font-semibold transition-colors ${
                              !show3dViewer
                                ? 'bg-cyan-400 text-[#020617]'
                                : 'text-slate-200 hover:bg-white/12 hover:text-white'
                            }`}
                          >
                            <Images className="h-3 w-3 shrink-0" />
                            <span>{isFa ? 'تصاویر' : 'Photos'}</span>
                          </button>
                        </div>
                      )}

                      {!show3dViewer &&
                        project.images.length > 1 &&
                        activeAsset?.mediaType !== 'video' && (
                        <>
                          <button
                            type="button"
                            aria-label={t.lightbox.prevImage}
                            onClick={(e) => {
                              e.stopPropagation();
                              setCardImageIndex((prev) => ({
                                ...prev,
                                [project.id]:
                                  (activeImgIdx - 1 + project.images.length) %
                                  project.images.length,
                              }));
                            }}
                            className="absolute left-2.5 top-1/2 z-20 inline-flex h-9 w-9 shrink-0 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-slate-950/70 text-white shadow-md backdrop-blur-md transition-all hover:border-cyan-400/70 hover:bg-slate-900/90 active:scale-95"
                          >
                            <ChevronLeft className="h-4.5 w-4.5 shrink-0" />
                          </button>
                          <button
                            type="button"
                            aria-label={t.lightbox.nextImage}
                            onClick={(e) => {
                              e.stopPropagation();
                              setCardImageIndex((prev) => ({
                                ...prev,
                                [project.id]:
                                  (activeImgIdx + 1) % project.images.length,
                              }));
                            }}
                            className="absolute right-2.5 top-1/2 z-20 inline-flex h-9 w-9 shrink-0 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-slate-950/70 text-white shadow-md backdrop-blur-md transition-all hover:border-cyan-400/70 hover:bg-slate-900/90 active:scale-95"
                          >
                            <ChevronRight className="h-4.5 w-4.5 shrink-0" />
                          </button>
                        </>
                      )}

                      {!show3dViewer && project.images.length > 1 && (
                        <div
                          dir="ltr"
                          className={`absolute z-20 flex max-w-[calc(100%-1.5rem)] items-center gap-1 overflow-x-auto scrollbar-none rounded-full border border-white/25 bg-slate-950/75 px-2 py-1 shadow-lg ${
                            activeAsset?.mediaType === 'video'
                              ? 'top-3 left-3'
                              : 'bottom-2.5 right-2.5 sm:bottom-3 sm:right-3'
                          }`}
                        >
                          <Images className="ml-0.5 h-3.5 w-3.5 shrink-0 text-slate-200" aria-hidden="true" />
                          {project.images.map((img, i) => (
                            <button
                              key={img.src}
                              type="button"
                              aria-label={t.projects.viewMedia(img.label, i)}
                              onClick={() =>
                                setCardImageIndex((prev) => ({ ...prev, [project.id]: i }))
                              }
                              className={`inline-flex min-h-[28px] min-w-[28px] shrink-0 items-center justify-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] transition-colors ${
                                i === activeImgIdx
                                  ? 'bg-cyan-400 font-semibold text-[#020617]'
                                  : 'text-slate-200 hover:bg-white/12 hover:text-white'
                              }`}
                            >
                              {img.mediaType === 'video' ? (
                                <>
                                  <Play className="h-2.5 w-2.5 shrink-0 fill-current" />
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
                    <div className="flex flex-1 flex-col p-4 sm:p-6">
                      {/* Quiet 1-line unboxed metadata kicker */}
                      <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-cyan-700 dark:text-cyan-400">
                          {getProjectCategoryLabel(project.category)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{project.organization}</span>
                      </div>

                      <h3 className="typo-card mt-2.5 text-lg font-bold text-slate-950 dark:text-white">
                        {project.title}
                      </h3>

                      <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                        {project.tagline}
                      </p>

                      {/* Concise Engineering Highlights Preview */}
                      {siteSettings.showProjectHighlights && (
                        <ul className="mt-4 space-y-2 border-t border-slate-200/60 pt-4 text-sm text-slate-600 dark:border-white/10 dark:text-slate-300">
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
                      )}

                      {/* Tech Stack + Details CTA */}
                      <div className="mt-auto pt-5">
                        {siteSettings.showProjectTechStack && (
                          <p
                            dir="ltr"
                            className="typo-spec border-t border-slate-200/60 pt-3.5 text-[11px] leading-5 text-slate-500 dark:border-white/10 dark:text-slate-400"
                          >
                            {project.techStack.join(' · ')}
                          </p>
                        )}

                        <div className="mt-4 flex items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => onSelectProject(project)}
                            className="typo-hud inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-300/80 bg-white/70 px-3.5 py-1.5 text-xs font-semibold text-slate-900 shadow-xs transition-all hover:border-cyan-500/60 hover:bg-white hover:text-cyan-700 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500 dark:border-white/18 dark:bg-white/10 dark:text-slate-100 dark:hover:border-cyan-400/60 dark:hover:bg-white/16 dark:hover:text-cyan-300"
                          >
                            {t.projects.fullSpecs}
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>

                          {siteSettings.showProjectHighlights &&
                            project.highlights.length > 3 && (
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
