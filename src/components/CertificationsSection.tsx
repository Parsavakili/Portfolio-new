import React from 'react';
import { Expand, ExternalLink } from 'lucide-react';
import type { ImageAsset } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { sanitizeSafeHref } from '../utils/safeUrl';
import { PortfolioImage } from './PortfolioImage';
import { Tilt3DCard } from './Tilt3DCard';

interface CertificationsSectionProps {
  onOpenLightbox: (images: ImageAsset[], index?: number) => void;
  effects3D: boolean;
}

export const CertificationsSection: React.FC<CertificationsSectionProps> = ({
  onOpenLightbox,
  effects3D,
}) => {
  const { t, data, isRtl } = usePortfolioI18n();

  return (
    <section
      id="certifications"
      className="border-b border-slate-200/70 py-20 dark:border-slate-800/70"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="typo-ui text-xs font-semibold uppercase tracking-[0.08em] text-cyan-700 dark:text-cyan-400">
            {t.certifications.kicker}
          </p>
          <h2 className="typo-heading mt-2 text-3xl font-bold text-slate-950 sm:text-4xl dark:text-white">
            {t.certifications.title}
          </h2>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
            {t.certifications.subtitle}
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {data.certifications.map((cert) => (
            <Tilt3DCard
              key={cert.id}
              disabled={!effects3D}
              maxTilt={5}
              className="lg-card-2d lg-card-2d--interactive flex flex-col overflow-hidden rounded-2xl"
            >
              <article className="flex h-full flex-col">
                <div className="border-b border-slate-200/70 dark:border-white/10">
                  <PortfolioImage
                    asset={cert.image}
                    aspectClass="aspect-[4/3]"
                    onOpenLightbox={() => onOpenLightbox([cert.image], 0)}
                  />
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="typo-spec flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="text-cyan-700 dark:text-cyan-400">{cert.issuer}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{cert.issued}</span>
                  </div>

                  <h3 className="typo-card mt-2 text-base font-bold text-slate-950 dark:text-white">
                    {cert.title}
                  </h3>

                  {(cert.instructor || cert.credentialId) && (
                    <div className="typo-spec mt-3 space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                      {cert.instructor && (
                        <p className="flex flex-wrap items-baseline gap-1.5">
                          <span>{t.certifications.instructor}</span>
                          <span
                            className={`typo-handwritten text-slate-800 dark:text-slate-100 ${
                              isRtl ? 'text-[13px] sm:text-[15px]' : 'text-[17px] sm:text-[19px]'
                            }`}
                          >
                            {cert.instructor}
                          </span>
                        </p>
                      )}
                      {cert.credentialId && (
                        <p>
                          {t.certifications.credentialId}{' '}
                          <span
                            dir="ltr"
                            className="inline-block font-semibold text-emerald-700 dark:text-[#10B981]"
                          >
                            {cert.credentialId}
                          </span>
                        </p>
                      )}
                    </div>
                  )}

                  <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/60 pt-4 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => onOpenLightbox([cert.image], 0)}
                      className="typo-hud inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-300/80 bg-white/70 px-3 py-1 text-xs font-medium text-slate-800 transition-all hover:border-cyan-500/60 hover:bg-white hover:text-cyan-700 active:scale-[0.97] dark:border-white/18 dark:bg-white/10 dark:text-slate-200 dark:hover:border-cyan-400/60 dark:hover:text-cyan-300"
                    >
                      <Expand className="h-3.5 w-3.5" />
                      {t.certifications.preview}
                    </button>

                    {sanitizeSafeHref(cert.verifyUrl) && (
                      <a
                        href={sanitizeSafeHref(cert.verifyUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="typo-hud inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-emerald-700 transition-colors hover:underline dark:text-[#10B981]"
                      >
                        {t.certifications.verifyCredential}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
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
