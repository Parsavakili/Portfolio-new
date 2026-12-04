import React from 'react';
import { Expand, ExternalLink } from 'lucide-react';
import { CERTIFICATIONS, type ImageAsset } from '../data/portfolio';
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
  return (
    <section
      id="certifications"
      className="border-b border-slate-200/80 py-20 dark:border-slate-800/80"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="font-mono text-xs font-medium text-cyan-700 dark:text-[#00E5FF]">
            Verified Credentials &amp; Honors
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
            Licenses, Certifications &amp; Honors
          </h2>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
            Specialized training in STM32 CAN protocols, Altium Designer PCB engineering, embedded
            systems, competitive programming, and quantum computing.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {CERTIFICATIONS.map((cert) => (
            <Tilt3DCard
              key={cert.id}
              disabled={!effects3D}
              maxTilt={5}
              className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-sm transition-colors hover:border-cyan-500/60 dark:border-slate-800/90 dark:bg-[#0F1626]/95 dark:hover:border-[#00E5FF]/50"
            >
              <article className="flex h-full flex-col">
                <div className="border-b border-slate-200/80 dark:border-slate-800/80">
                  <PortfolioImage
                    asset={cert.image}
                    aspectClass="aspect-[4/3]"
                    onOpenLightbox={() => onOpenLightbox([cert.image], 0)}
                  />
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                    <span className="text-cyan-700 dark:text-[#00E5FF]">{cert.issuer}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{cert.issued}</span>
                  </div>

                  <h3 className="mt-2 text-base font-bold leading-snug text-slate-950 dark:text-white">
                    {cert.title}
                  </h3>

                  {(cert.instructor || cert.credentialId) && (
                    <div className="mt-3 space-y-1 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                      {cert.instructor && <p>Instructor: {cert.instructor}</p>}
                      {cert.credentialId && (
                        <p>
                          Credential ID:{' '}
                          <span className="font-semibold text-emerald-700 dark:text-[#10B981]">
                            {cert.credentialId}
                          </span>
                        </p>
                      )}
                    </div>
                  )}

                  <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800/80">
                    <button
                      type="button"
                      onClick={() => onOpenLightbox([cert.image], 0)}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-xs font-medium text-slate-700 transition-colors hover:text-cyan-700 dark:text-slate-300 dark:hover:text-[#00E5FF]"
                    >
                      <Expand className="h-3.5 w-3.5" />
                      Preview
                    </button>

                    {cert.verifyUrl && (
                      <a
                        href={cert.verifyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 whitespace-nowrap font-mono text-xs font-medium text-emerald-700 transition-colors hover:underline dark:text-[#10B981]"
                      >
                        Verify Credential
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
