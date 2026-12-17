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
      className="border-b border-slate-200/70 py-20 dark:border-slate-800/70"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="typo-ui text-xs font-semibold uppercase tracking-[0.08em] text-emerald-700 dark:text-[#10B981]">
            {t.testimonial.kicker}
          </p>
          <h2 className="typo-heading mt-2 text-3xl font-bold text-slate-950 sm:text-4xl dark:text-white">
            {t.testimonial.title}
          </h2>
        </div>

        <div className="mt-10 space-y-6">
          {items.map((item) => (
            <Tilt3DCard
              key={item.id}
              disabled={!effects3D}
              maxTilt={2.5}
              className="lg-card-2d lg-card-2d--interactive rounded-2xl"
            >
              <figure className="p-6 sm:p-10">
                <div className="flex items-center justify-between gap-4 border-b border-slate-200/60 pb-6 dark:border-white/10">
                  <div className="flex items-center gap-3">
                    <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-500/35 bg-cyan-500/12 text-cyan-700 dark:border-cyan-400/35 dark:bg-cyan-400/12 dark:text-cyan-400">
                      <Quote className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <span
                      className={`typo-handwritten text-cyan-800/90 dark:text-cyan-200/90 ${
                        isRtl ? 'text-[15px] sm:text-base' : 'text-[21px] sm:text-[23px]'
                      }`}
                    >
                      {isRtl ? 'توصیه‌نامه مدیر مستقیم' : 'Manager Recommendation'}
                    </span>
                  </div>

                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-slate-200/80 dark:border-white/15">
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

                <blockquote className="typo-editorial mt-6 space-y-4 text-[15px] leading-relaxed text-slate-700 sm:text-base sm:leading-8 dark:text-slate-200">
                  {item.paragraphs.map((paragraph, idx) => (
                    <p key={idx}>
                      {idx === 0 ? openQuote : ''}
                      {paragraph}
                      {idx === item.paragraphs.length - 1 ? closeQuote : ''}
                    </p>
                  ))}
                </blockquote>

                <figcaption className="mt-8 flex flex-col justify-between gap-2 border-t border-slate-200/60 pt-6 sm:flex-row sm:items-center dark:border-white/10">
                  <div>
                    <p
                      className={`typo-calligraphy text-slate-950 dark:text-white ${
                        isRtl ? 'text-2xl sm:text-[28px]' : 'text-[26px] sm:text-[30px]'
                      }`}
                    >
                      {item.author}
                    </p>
                    <p className="mt-1 text-sm font-medium text-cyan-700 dark:text-cyan-400">
                      {item.role}
                    </p>
                  </div>
                  <p className="typo-spec text-xs tabular-nums text-slate-500 dark:text-slate-400">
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
