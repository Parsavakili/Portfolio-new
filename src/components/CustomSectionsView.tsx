import React from 'react';
import { ExternalLink } from 'lucide-react';
import type { ImageAsset } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { sanitizeSafeHref } from '../utils/safeUrl';
import { PortfolioImage } from './PortfolioImage';
import { LiquidGlassSurface } from './LiquidGlassSurface';

interface CustomSectionsViewProps {
  onOpenLightbox: (images: ImageAsset[], index?: number) => void;
}

export const CustomSectionsView: React.FC<CustomSectionsViewProps> = ({
  onOpenLightbox,
}) => {
  const { data, isRtl } = usePortfolioI18n();
  const sections = data.customSections ?? [];

  if (sections.length === 0) return null;

  return (
    <div id="custom-sections">
      {sections.map((sec) => {
        const paragraphs = sec.body
          .split(/\n{2,}/)
          .map((p) => p.trim())
          .filter(Boolean);
        const hasImage = Boolean(sec.imageUrl.trim());
        const imgAsset: ImageAsset | null = hasImage
          ? {
              src: sec.imageUrl,
              alt: sec.title || 'Custom section visual',
              caption: sec.subtitle || sec.title,
              slotLabel: sec.title,
              blueprint: 'prototype',
            }
          : null;

        return (
          <section
            key={sec.id}
            className="border-b border-slate-200/70 py-20 dark:border-slate-800/70"
          >
            <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
              <div className="lg-card-2d rounded-3xl p-6 sm:p-10">
                <div className="max-w-3xl">
                  {sec.kicker && (
                    <p className="typo-ui text-xs font-semibold uppercase tracking-[0.08em] text-emerald-700 dark:text-[#10B981]">
                      {sec.kicker}
                    </p>
                  )}
                  {sec.title && (
                    <h2 className="typo-heading mt-2 text-3xl font-bold text-slate-950 sm:text-4xl dark:text-white">
                      {sec.title}
                    </h2>
                  )}
                  {sec.subtitle && (
                    <p className="mt-3 text-base leading-7 text-slate-600 dark:text-slate-300">
                      {sec.subtitle}
                    </p>
                  )}
                </div>

                <div
                  className={`mt-8 grid gap-8 ${
                    imgAsset ? 'lg:grid-cols-12 lg:items-start' : ''
                  }`}
                >
                  <div className={imgAsset ? 'space-y-4 lg:col-span-7' : 'space-y-4'}>
                    {paragraphs.length > 0 && (
                      <div className="space-y-3 text-[15px] leading-7 text-slate-700 dark:text-slate-200">
                        {paragraphs.map((p, idx) => (
                          <p key={idx}>{p}</p>
                        ))}
                      </div>
                    )}

                    {sec.bullets.length > 0 && (
                      <ul className="space-y-2 border-s-2 border-cyan-500/40 ps-4 text-sm leading-6 text-slate-700 dark:text-slate-200">
                        {sec.bullets.map((b, idx) => (
                          <li key={idx}>{b}</li>
                        ))}
                      </ul>
                    )}

                    {sec.tags.length > 0 && (
                      <div dir="ltr" className="flex flex-wrap gap-2 pt-1">
                        {sec.tags.map((tag) => (
                          <span
                            key={tag}
                            className="typo-spec rounded-full border border-slate-300/80 bg-white/60 px-3 py-1 text-xs text-slate-700 dark:border-white/14 dark:bg-white/8 dark:text-cyan-300"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}

                    {sanitizeSafeHref(sec.linkUrl) && (
                      <div className="pt-2">
                        <LiquidGlassSurface
                          as="div"
                          variant="adaptive"
                          prominent
                          bezel={10}
                          scale={22}
                          className="inline-flex rounded-full"
                        >
                          <a
                            href={sanitizeSafeHref(sec.linkUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="lg-pill-btn typo-hud inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold"
                          >
                            <span>
                              {sec.linkLabel ||
                                (isRtl ? 'مشاهده لینک' : 'Open Link')}
                            </span>
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        </LiquidGlassSurface>
                      </div>
                    )}
                  </div>

                  {imgAsset && (
                    <div className="overflow-hidden rounded-2xl border border-slate-200/80 lg:col-span-5 dark:border-white/14">
                      <PortfolioImage
                        asset={imgAsset}
                        aspectClass="aspect-[16/10]"
                        showSlotHint={false}
                        onOpenLightbox={() => onOpenLightbox([imgAsset], 0)}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
};
