import React from 'react';
import { Expand } from 'lucide-react';
import type { ImageAsset } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { PortfolioImage } from './PortfolioImage';
import { Tilt3DCard } from './Tilt3DCard';

interface WorkshopsSectionProps {
  onOpenLightbox: (images: ImageAsset[], index?: number) => void;
  effects3D: boolean;
}

export const WorkshopsSection: React.FC<WorkshopsSectionProps> = ({
  onOpenLightbox,
  effects3D,
}) => {
  const { t, data, isRtl } = usePortfolioI18n();
  const workshops = data.workshops;

  return (
    <section
      id="teaching"
      className="border-b border-slate-200/70 py-20 dark:border-slate-800/70"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="typo-ui text-xs font-semibold uppercase tracking-[0.08em] text-emerald-700 dark:text-[#10B981]">
            {t.workshops.kicker}
          </p>
          <h2 className="typo-heading mt-2 text-3xl font-bold text-slate-950 sm:text-4xl dark:text-white">
            {t.workshops.title}
          </h2>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
            {t.workshops.subtitle}
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
          {workshops.map((workshop) => (
            <Tilt3DCard
              key={workshop.id}
              disabled={!effects3D}
              maxTilt={4.5}
              className="lg-card-2d lg-card-2d--interactive flex flex-col overflow-hidden rounded-2xl"
            >
              <article className="flex h-full flex-col">
                <div className="border-b border-slate-200/70 dark:border-white/10">
                  <PortfolioImage
                    asset={workshop.image}
                    aspectClass="aspect-[16/10]"
                    onOpenLightbox={() => onOpenLightbox([workshop.image], 0)}
                  />
                </div>

                <div className="flex flex-1 flex-col p-6">
                  <div className="typo-spec flex flex-wrap items-baseline gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span
                      className={`typo-handwritten text-emerald-700 dark:text-[#10B981] ${
                        isRtl ? 'text-sm sm:text-base' : 'text-lg sm:text-xl'
                      }`}
                    >
                      {workshop.role}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{workshop.host}</span>
                  </div>

                  <h3 className="typo-card mt-2 text-xl font-bold text-slate-950 dark:text-white">
                    {workshop.title}
                  </h3>

                  <p className="typo-spec mt-2 text-xs text-cyan-700 dark:text-cyan-400">
                    {workshop.format}
                  </p>

                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {workshop.description}
                  </p>

                  <div className="mt-auto pt-5">
                    <button
                      type="button"
                      onClick={() => onOpenLightbox([workshop.image], 0)}
                      className="typo-hud inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-300/80 bg-white/70 px-3 py-1 text-xs font-medium text-slate-800 transition-all hover:border-cyan-500/60 hover:bg-white hover:text-cyan-700 active:scale-[0.97] dark:border-white/18 dark:bg-white/10 dark:text-slate-200 dark:hover:border-cyan-400/60 dark:hover:text-cyan-300"
                    >
                      <Expand className="h-3.5 w-3.5" />
                      {t.workshops.inspectPoster}
                    </button>
                  </div>
                </div>
              </article>
            </Tilt3DCard>
          ))}
        </div>
      </div>
    </section>
  );
};
