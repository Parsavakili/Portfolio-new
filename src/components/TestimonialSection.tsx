import React from 'react';
import { Quote } from 'lucide-react';
import type { ImageAsset } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { PortfolioImage } from './PortfolioImage';
import { Tilt3DCard } from './Tilt3DCard';

interface TestimonialSectionProps {
  onOpenLightbox: (images: ImageAsset[], index?: number) => void;
  effects3D: boolean;
}

export const TestimonialSection: React.FC<TestimonialSectionProps> = ({
  onOpenLightbox,
  effects3D,
}) => {
  const { t, data, isRtl } = usePortfolioI18n();
  const openQuote = isRtl ? '«' : '“';
  const closeQuote = isRtl ? '»' : '”';
  const items =
    data.testimonials && data.testimonials.length > 0
      ? data.testimonials
      : [{ id: 'primary', ...data.testimonial }];

  if (items.length === 0) return null;

  return (
    <section
      id="testimonials"
      className="border-b border-slate-200/80 bg-slate-50/55 py-20 dark:border-slate-800/80 dark:bg-[#0D1321]/45"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="font-mono text-xs font-medium text-emerald-700 dark:text-[#10B981]">
            {t.testimonial.kicker}
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
            {t.testimonial.title}
          </h2>
        </div>

        <div className="mt-10 space-y-6">
          {items.map((item) => (
            <Tilt3DCard
              key={item.id}
              disabled={!effects3D}
              maxTilt={2.5}
              className="rounded-2xl border border-slate-200/90 bg-white/95 shadow-sm dark:border-slate-800/90 dark:bg-[#0F1626]/95"
            >
              <figure className="p-6 sm:p-10">
                <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-6 dark:border-slate-800/80">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-50 text-cyan-700 dark:border-[#00E5FF]/30 dark:bg-[#00E5FF]/10 dark:text-[#00E5FF]">
                    <Quote className="h-5 w-5" aria-hidden="true" />
                  </div>

                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                    <PortfolioImage
                      asset={item.logo}
                      aspectClass="aspect-square"
                      imgClassName="object-contain p-1 bg-white dark:bg-slate-900"
                      showSlotHint={false}
                      compact
                      onOpenLightbox={() => onOpenLightbox([item.logo], 0)}
                    />
                  </div>
                </div>

                <blockquote className="mt-6 space-y-4 text-[15px] leading-7 text-slate-700 sm:text-base sm:leading-8 dark:text-slate-200">
                  {item.paragraphs.map((paragraph, idx) => (
                    <p key={idx}>
                      {idx === 0 ? openQuote : ''}
                      {paragraph}
                      {idx === item.paragraphs.length - 1 ? closeQuote : ''}
                    </p>
                  ))}
                </blockquote>

                <figcaption className="mt-8 flex flex-col justify-between gap-2 border-t border-slate-100 pt-6 sm:flex-row sm:items-center dark:border-slate-800/80">
                  <div>
                    <p className="text-base font-bold text-slate-950 dark:text-white">
                      {item.author}
                    </p>
                    <p className="mt-0.5 text-sm text-cyan-700 dark:text-[#00E5FF]">
                      {item.role}
                    </p>
                  </div>
                  <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {item.relationship}
                    {item.relationship && item.date ? ' · ' : ''}
                    {item.date}
                  </p>
                </figcaption>
              </figure>
            </Tilt3DCard>
          ))}
        </div>
      </div>
    </section>
  );
};
