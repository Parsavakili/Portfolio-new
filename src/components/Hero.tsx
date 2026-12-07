import React from 'react';
import { ArrowDownRight, ExternalLink, Globe, Mail, MapPin } from 'lucide-react';
import type { ImageAsset } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { PortfolioImage } from './PortfolioImage';
import { Tilt3DCard } from './Tilt3DCard';

interface HeroProps {
  onOpenLightbox: (images: ImageAsset[], index?: number) => void;
  effects3D: boolean;
}

export const Hero: React.FC<HeroProps> = ({ onOpenLightbox, effects3D }) => {
  const { t, data, announcement } = usePortfolioI18n();
  const { profile, heroKpis } = data;

  return (
    <section
      id="about"
      className="relative overflow-hidden border-b border-slate-200/80 pcb-grid-bg dark:border-slate-800/80"
    >
      {/* Subtle radial glow behind hero */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-1/4 h-96 w-96 rounded-full bg-cyan-500/10 blur-3xl dark:bg-[#00E5FF]/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-1/4 h-80 w-80 rounded-full bg-emerald-500/10 blur-3xl dark:bg-[#10B981]/8"
      />

      <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pt-16 lg:px-8 lg:pb-20 lg:pt-20">
        {announcement && (
          <div className="mb-8 border border-emerald-600/35 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-900 dark:border-[#10B981]/35 dark:bg-[#10B981]/10 dark:text-emerald-300">
            {announcement}
          </div>
        )}

        {/* Split-Screen Hero */}
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Primary Typographic Hierarchy */}
          <div className="flex flex-col justify-center lg:col-span-7">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-cyan-600 dark:text-[#00E5FF]" />
                {profile.location}
              </span>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                ·
              </span>
              <a
                href={profile.website}
                target="_blank"
                rel="noopener noreferrer"
                dir="ltr"
                className="inline-flex items-center gap-1.5 text-slate-700 transition-colors hover:text-cyan-600 dark:text-slate-300 dark:hover:text-[#00E5FF]"
              >
                <Globe className="h-3.5 w-3.5 text-emerald-600 dark:text-[#10B981]" />
                {profile.websiteDisplay}
              </a>
            </div>

            <h1 className="mt-4 text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl lg:text-[3.5rem] lg:leading-[1.12] dark:text-white">
              {profile.name}
            </h1>

            <p className="mt-4 font-mono text-sm leading-relaxed text-cyan-700 sm:text-[15px] dark:text-[#00E5FF]">
              {profile.headline}
            </p>

            <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
              {profile.bio}
            </p>

            {/* Primary CTAs */}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href="#projects"
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition-all duration-150 hover:bg-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] dark:bg-[#00E5FF] dark:text-[#0A0E17] dark:hover:bg-cyan-300"
              >
                {t.hero.viewProjects}
                <ArrowDownRight className="h-4 w-4" />
              </a>

              <a
                href="#contact"
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white/95 px-5 py-3 text-sm font-semibold text-slate-900 transition-colors duration-150 hover:border-cyan-600 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] dark:border-slate-700 dark:bg-[#111827]/95 dark:text-slate-100 dark:hover:border-[#00E5FF] dark:hover:text-[#00E5FF]"
              >
                <Mail className="h-4 w-4" />
                {t.hero.contactMe}
              </a>

              <a
                href={profile.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-3 text-sm font-medium text-slate-700 transition-colors hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] dark:text-slate-300 dark:hover:text-[#00E5FF]"
              >
                {t.contact.linkedin}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>

              <a
                href={profile.telegram}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-3 text-sm font-medium text-slate-700 transition-colors hover:text-sky-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] dark:text-slate-300 dark:hover:text-sky-400"
              >
                {t.contact.telegram}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>

              <a
                href={profile.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-3 text-sm font-medium text-slate-700 transition-colors hover:text-amber-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] dark:text-slate-300 dark:hover:text-amber-400"
              >
                {t.contact.instagram}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {/* 3D Portrait Card */}
          <div className="flex items-center justify-center lg:col-span-5 lg:justify-end">
            <Tilt3DCard
              disabled={!effects3D}
              maxTilt={7}
              className="w-full max-w-sm rounded-2xl lg:max-w-none"
            >
              <div className="relative">
                <div
                  aria-hidden="true"
                  className="absolute -inset-px rounded-2xl bg-gradient-to-br from-[#00E5FF]/55 via-slate-300/40 to-[#10B981]/55 opacity-85 blur-[1px] dark:from-[#00E5FF]/50 dark:via-slate-700/30 dark:to-[#10B981]/50"
                />
                <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 p-2 shadow-xl shadow-slate-900/10 dark:border-slate-800 dark:bg-[#0E1422]/95 dark:shadow-black/50">
                  <PortfolioImage
                    asset={profile.profileImage}
                    aspectClass="aspect-[4/5]"
                    className="rounded-xl"
                    onOpenLightbox={() => onOpenLightbox([profile.profileImage], 0)}
                  />
                  <div className="flex items-center justify-between gap-2 px-2.5 pb-1 pt-3 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                    <span>{t.hero.portraitLeft}</span>
                    <span dir="ltr" className="text-emerald-600 dark:text-[#10B981]">
                      {t.hero.portraitRight}
                    </span>
                  </div>
                </div>
              </div>
            </Tilt3DCard>
          </div>
        </div>

        {/* Full-Width Quick Highlights Strip (KPIs) */}
        <div className="mt-12 grid grid-cols-1 gap-4 border-t border-slate-200/80 pt-8 md:grid-cols-3 dark:border-slate-800/80">
          {heroKpis.map((kpi) => (
            <Tilt3DCard
              key={kpi.title}
              disabled={!effects3D}
              maxTilt={5}
              className="rounded-xl border border-slate-200/90 bg-white/92 p-5 shadow-sm transition-colors hover:border-cyan-500/60 dark:border-slate-800/90 dark:bg-[#0F1626]/92 dark:hover:border-[#00E5FF]/50"
            >
              <p className="font-mono text-lg font-semibold tabular-nums text-cyan-700 dark:text-[#00E5FF]">
                {kpi.metric}
              </p>
              <h2 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                {kpi.title}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {kpi.detail}
              </p>
            </Tilt3DCard>
          ))}
        </div>
      </div>
    </section>
  );
};
