import React from 'react';
import { ArrowDownRight, Globe, Mail, MapPin } from 'lucide-react';
import type { ImageAsset } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { PortfolioImage } from './PortfolioImage';
import { Tilt3DCard } from './Tilt3DCard';

interface HeroProps {
  onOpenLightbox: (images: ImageAsset[], index?: number) => void;
  effects3D: boolean;
}

export const Hero: React.FC<HeroProps> = ({ onOpenLightbox, effects3D }) => {
  const { t, data, announcement, siteSettings } = usePortfolioI18n();
  const { profile, heroKpis } = data;

  return (
    <section
      id="about"
      className="relative overflow-hidden border-b border-slate-200/80 pcb-grid-bg dark:border-slate-800/80"
    >
      {/* Subtle architectural ambient gradient */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 right-1/4 h-96 w-96 rounded-full bg-cyan-500/8 blur-3xl dark:bg-cyan-500/8"
      />

      <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pt-16 lg:px-8 lg:pb-24 lg:pt-20">
        {announcement && (
          <div className="mb-8 rounded-lg border border-emerald-600/30 bg-emerald-50/90 px-4 py-2.5 text-sm font-medium text-emerald-900 dark:border-[#10B981]/30 dark:bg-[#10B981]/10 dark:text-emerald-300">
            {announcement}
          </div>
        )}

        {/* Split-Screen Editorial Hero */}
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Primary Typographic Hierarchy */}
          <div className="flex flex-col justify-center lg:col-span-7">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-500" />
                {profile.location}
              </span>
              <span
                aria-hidden="true"
                className="text-slate-400 dark:text-slate-600"
              >
                ·
              </span>
              <a
                href={profile.website}
                target="_blank"
                rel="noopener noreferrer"
                dir="ltr"
                className="inline-flex items-center gap-1.5 text-slate-700 transition-colors hover:text-cyan-600 dark:text-slate-300 dark:hover:text-cyan-500"
              >
                <Globe className="h-3.5 w-3.5 text-emerald-600 dark:text-[#10B981]" />
                {profile.websiteDisplay}
              </a>
            </div>

            <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-slate-950 sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08] dark:text-white">
              {profile.name}
            </h1>

            <p className="mt-4 font-mono text-sm font-medium leading-relaxed text-cyan-700 sm:text-[15px] dark:text-cyan-500">
              {profile.headline}
            </p>

            <p className="mt-5 max-w-2xl text-[15px] leading-7 text-slate-600 sm:text-base sm:leading-relaxed dark:text-slate-300">
              {profile.bio}
            </p>

            {/* Primary & Secondary Action Pair */}
            {(siteSettings.showProjects || siteSettings.showContact) && (
              <div className="mt-8 flex flex-wrap items-center gap-3">
                {siteSettings.showProjects && (
                  <a
                    href="#projects"
                    className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-lg bg-slate-950 px-5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 dark:bg-cyan-500 dark:text-[#0A0E17] dark:hover:bg-cyan-300"
                  >
                    {t.hero.viewProjects}
                    <ArrowDownRight className="h-4 w-4" />
                  </a>
                )}

                {siteSettings.showContact && (
                  <a
                    href="#contact"
                    className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-900 transition-colors duration-150 hover:border-cyan-600 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-100 dark:hover:border-cyan-500 dark:hover:text-cyan-500"
                  >
                    <Mail className="h-4 w-4" />
                    {t.hero.contactMe}
                  </a>
                )}
              </div>
            )}

            {/* Quiet Unboxed Profile Links */}
            <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <a
                href={profile.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                className="transition-colors hover:text-cyan-700 dark:hover:text-cyan-500"
              >
                {t.contact.linkedin}
              </a>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                ·
              </span>
              <a
                href={profile.github}
                target="_blank"
                rel="noopener noreferrer"
                className="transition-colors hover:text-cyan-700 dark:hover:text-cyan-500"
              >
                {t.contact.github}
              </a>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                ·
              </span>
              <a
                href={profile.telegram}
                target="_blank"
                rel="noopener noreferrer"
                className="transition-colors hover:text-sky-600 dark:hover:text-sky-400"
              >
                {t.contact.telegram}
              </a>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                ·
              </span>
              <a
                href={profile.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="transition-colors hover:text-amber-600 dark:hover:text-amber-400"
              >
                {t.contact.instagram}
              </a>
            </div>
          </div>

          {/* Crisp Single-Elevation Portrait Card */}
          <div className="flex items-center justify-center lg:col-span-5 lg:justify-end">
            <Tilt3DCard
              disabled={!effects3D}
              maxTilt={6}
              className="w-full max-w-sm rounded-2xl lg:max-w-none"
            >
              <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-2.5 shadow-lg shadow-slate-900/5 dark:border-slate-800 dark:bg-[#0E1422] dark:shadow-black/40">
                <PortfolioImage
                  asset={profile.profileImage}
                  aspectClass="aspect-[4/5]"
                  className="rounded-xl"
                  onOpenLightbox={() =>
                    onOpenLightbox([profile.profileImage], 0)
                  }
                />
                <div className="flex items-center justify-between gap-2 px-2 pb-1 pt-3 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                  <span>{t.hero.portraitLeft}</span>
                  <span
                    dir="ltr"
                    className="font-medium text-emerald-700 dark:text-[#10B981]"
                  >
                    {t.hero.portraitRight}
                  </span>
                </div>
              </div>
            </Tilt3DCard>
          </div>
        </div>

        {/* Full-Width Highlights Strip (KPIs) */}
        <div className="mt-14 grid grid-cols-1 gap-4 border-t border-slate-200/80 pt-10 md:grid-cols-3 dark:border-slate-800/80">
          {heroKpis.map((kpi) => (
            <div
              key={kpi.title}
              className="rounded-xl border border-slate-200/90 bg-white p-5 transition-colors hover:border-cyan-500/50 dark:border-slate-800/90 dark:bg-[#0F1626] dark:hover:border-cyan-500/45"
            >
              <p className="font-mono text-lg font-semibold tabular-nums text-cyan-700 dark:text-cyan-500">
                {kpi.metric}
              </p>
              <h2 className="mt-1.5 text-sm font-semibold text-slate-950 dark:text-white">
                {kpi.title}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {kpi.detail}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
