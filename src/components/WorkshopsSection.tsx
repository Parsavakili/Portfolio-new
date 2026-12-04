import React from 'react';
import { Expand } from 'lucide-react';
import { WORKSHOPS, type ImageAsset } from '../data/portfolio';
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
  return (
    <section
      id="teaching"
      className="border-b border-slate-200/80 py-20 dark:border-slate-800/80"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="font-mono text-xs font-medium text-emerald-700 dark:text-[#10B981]">
            Community Instruction &amp; Technical Mentorship
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
            Workshops &amp; Technical Teaching
          </h2>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
            Beyond university teaching assistantships, I design and instruct practical engineering
            workshops hosted by the Electrical Engineering Scientific Association at IUST.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
          {WORKSHOPS.map((workshop) => (
            <Tilt3DCard
              key={workshop.id}
              disabled={!effects3D}
              maxTilt={4.5}
              className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-sm transition-colors hover:border-emerald-500/60 dark:border-slate-800/90 dark:bg-[#0F1626]/95 dark:hover:border-[#10B981]/50"
            >
              <article className="flex h-full flex-col">
                <div className="border-b border-slate-200/80 dark:border-slate-800/80">
                  <PortfolioImage
                    asset={workshop.image}
                    aspectClass="aspect-[16/10]"
                    onOpenLightbox={() => onOpenLightbox([workshop.image], 0)}
                  />
                </div>

                <div className="flex flex-1 flex-col p-6">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                    <span className="text-emerald-700 dark:text-[#10B981]">{workshop.role}</span>
                    <span aria-hidden="true">·</span>
                    <span>{workshop.host}</span>
                  </div>

                  <h3 className="mt-2 text-xl font-bold leading-snug text-slate-950 dark:text-white">
                    {workshop.title}
                  </h3>

                  <p className="mt-2 font-mono text-xs text-cyan-700 dark:text-[#00E5FF]">
                    {workshop.format}
                  </p>

                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {workshop.description}
                  </p>

                  <div className="mt-auto pt-5">
                    <button
                      type="button"
                      onClick={() => onOpenLightbox([workshop.image], 0)}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-xs font-medium text-slate-700 transition-colors hover:text-cyan-700 dark:text-slate-300 dark:hover:text-[#00E5FF]"
                    >
                      <Expand className="h-3.5 w-3.5" />
                      Inspect Workshop Poster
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
