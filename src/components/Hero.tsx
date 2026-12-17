import React from 'react';
import { ArrowDownRight, Globe, Mail, MapPin } from 'lucide-react';
import type { ImageAsset } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { sanitizeSafeHref } from '../utils/safeUrl';
import { PortfolioImage } from './PortfolioImage';
import { Tilt3DCard } from './Tilt3DCard';
import { LiquidGlassSurface } from './LiquidGlassSurface';

interface HeroProps {
  onOpenLightbox: (images: ImageAsset[], index?: number) => void;
  effects3D: boolean;
}

export const Hero: React.FC<HeroProps> = ({ onOpenLightbox, effects3D }) => {
  const { t, data, announcement, siteSettings, isRtl } = usePortfolioI18n();
  const { profile, heroKpis } = data;

  const announcementToneClass: Record<typeof siteSettings.announcementTone, string> = {
    emerald: 'text-emerald-800 dark:text-emerald-300',
    cyan: 'text-cyan-800 dark:text-cyan-300',
    amber: 'text-amber-800 dark:text-amber-300',
    rose: 'text-rose-800 dark:text-rose-300',
  };

  const heroTagline =
    (isRtl ? siteSettings.heroTaglineFa : siteSettings.heroTaglineEn).trim() ||
    (isRtl
      ? 'دقت در طراحی، پایداری در اجرا'
      : 'Precision in design, reliability in hardware');

  const primaryCtaLabel =
    (isRtl ? siteSettings.heroPrimaryCtaFa : siteSettings.heroPrimaryCtaEn).trim() ||
    t.hero.viewProjects;
  const secondaryCtaLabel =
    (isRtl ? siteSettings.heroSecondaryCtaFa : siteSettings.heroSecondaryCtaEn).trim() ||
    t.hero.contactMe;

  const availabilityLabel =
    (isRtl ? siteSettings.availabilityLabelFa : siteSettings.availabilityLabelEn).trim() ||
    (siteSettings.availabilityStatus === 'busy'
      ? isRtl
        ? 'ظرفیت محدود'
        : 'Limited Availability'
      : isRtl
        ? 'آماده همکاری در پروژه‌ها'
        : 'Available for Projects');

  const portraitLeft =
    (isRtl ? siteSettings.portraitCaptionLeftFa : siteSettings.portraitCaptionLeftEn).trim() ||
    t.hero.portraitLeft;
  const portraitRight =
    siteSettings.portraitCaptionRight.trim() || t.hero.portraitRight;

  const heroSocialLinks = [
    siteSettings.showLinkedin && profile.linkedin
      ? { href: profile.linkedin, label: t.contact.linkedin }
      : null,
    siteSettings.showGithub && profile.github
      ? { href: profile.github, label: t.contact.github }
      : null,
    siteSettings.showTelegram && profile.telegram
      ? { href: profile.telegram, label: t.contact.telegram }
      : null,
    siteSettings.showInstagram && profile.instagram
      ? { href: profile.instagram, label: t.contact.instagram }
      : null,
    siteSettings.whatsappUrl
      ? { href: siteSettings.whatsappUrl, label: isRtl ? 'واتساپ' : 'WhatsApp' }
      : null,
    siteSettings.youtubeUrl
      ? { href: siteSettings.youtubeUrl, label: isRtl ? 'یوتیوب' : 'YouTube' }
      : null,
    siteSettings.xUrl
      ? { href: siteSettings.xUrl, label: 'X' }
      : null,
  ].filter((item): item is { href: string; label: string } => item !== null);

  return (
    <section
      id="about"
      className="relative overflow-hidden border-b border-slate-200/70 dark:border-slate-800/70"
    >
      {/* Subtle architectural ambient gradient */}
      {siteSettings.showAmbientOrbs && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 right-1/4 h-96 w-96 rounded-full bg-cyan-500/10 blur-3xl dark:bg-cyan-500/10"
        />
      )}

      <div className="relative mx-auto max-w-6xl px-4 pb-12 pt-6 sm:px-6 sm:pb-16 sm:pt-14 lg:px-8 lg:pb-24 lg:pt-20">
        {announcement && (
          <LiquidGlassSurface
            as="div"
            variant="adaptive"
            bezel={12}
            scale={22}
            className={`mb-6 rounded-2xl px-4 py-2.5 text-sm font-semibold sm:mb-8 ${
              announcementToneClass[siteSettings.announcementTone] ??
              announcementToneClass.emerald
            }`}
          >
            {sanitizeSafeHref(siteSettings.announcementLinkUrl) ? (
              <a
                href={sanitizeSafeHref(siteSettings.announcementLinkUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 underline decoration-current/40 underline-offset-4 hover:decoration-current"
              >
                {announcement}
              </a>
            ) : (
              announcement
            )}
          </LiquidGlassSurface>
        )}

        {/* Split-Screen Editorial Hero */}
        <div className="grid grid-cols-1 items-stretch gap-8 sm:gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Primary Typographic Hierarchy */}
          <div
            className={`flex flex-col justify-center ${
              siteSettings.showHeroPortrait ? 'lg:col-span-7' : 'lg:col-span-12'
            }`}
          >
            {/* Location, Website & Availability Metadata Row */}
            {(siteSettings.showHeroLocationPill ||
              siteSettings.availabilityStatus !== 'hidden') && (
              <div className="flex flex-wrap items-center gap-2">
                {siteSettings.showHeroLocationPill && (
                  <LiquidGlassSurface
                    as="div"
                    variant="adaptive"
                    bezel={8}
                    scale={16}
                    data-testid="hero-location-pill"
                    className="typo-ui inline-flex h-[26px] max-w-full items-center gap-2 whitespace-nowrap rounded-full px-2.5 text-[10.5px] font-medium text-slate-700 dark:text-slate-200"
                  >
                    <span className="inline-flex items-center gap-1 truncate">
                      <MapPin className="h-3 w-3 shrink-0 text-cyan-600 dark:text-cyan-400" />
                      <span className="truncate">{profile.location}</span>
                    </span>
                    {siteSettings.showWebsite && profile.website && (
                      <>
                        <span
                          aria-hidden="true"
                          className="text-slate-400 dark:text-slate-500"
                        >
                          |
                        </span>
                        <a
                          href={profile.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          dir="ltr"
                          className="typo-spec inline-flex items-center gap-1 text-[10.5px] font-medium transition-colors hover:text-cyan-600 dark:hover:text-cyan-400"
                        >
                          <Globe className="h-3 w-3 shrink-0 text-emerald-600 dark:text-[#10B981]" />
                          <span>{profile.websiteDisplay}</span>
                        </a>
                      </>
                    )}
                  </LiquidGlassSurface>
                )}

                {siteSettings.availabilityStatus !== 'hidden' && (
                  <LiquidGlassSurface
                    as="div"
                    variant="adaptive"
                    bezel={8}
                    scale={16}
                    data-testid="hero-availability-badge"
                    className="typo-ui inline-flex h-[26px] items-center gap-1.5 rounded-full px-2.5 text-[10.5px] font-semibold text-slate-800 dark:text-slate-100"
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        siteSettings.availabilityStatus === 'busy'
                          ? 'bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.75)]'
                          : 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.75)]'
                      }`}
                    />
                    <span>{availabilityLabel}</span>
                  </LiquidGlassSurface>
                )}
              </div>
            )}

            <h1 className="typo-display mt-4 text-3xl font-extrabold text-slate-950 [text-wrap:balance] sm:mt-5 sm:text-5xl lg:text-[3.5rem] dark:text-white">
              {profile.name}
            </h1>

            <p className="typo-ui mt-3.5 text-sm font-semibold leading-relaxed text-cyan-700 sm:mt-4 sm:text-base dark:text-cyan-400">
              {profile.headline}
            </p>

            <p className="typo-editorial mt-4 max-w-2xl text-[15px] leading-relaxed text-slate-600 sm:mt-5 sm:text-base dark:text-slate-300">
              {profile.bio}
            </p>

            {/* Bespoke Calligraphic Signature & Handwritten Engineering Motto */}
            {siteSettings.showHeroSignature && (
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-s-2 border-cyan-500/45 ps-3.5 dark:border-cyan-400/45">
                <span
                  className={`typo-calligraphy text-slate-900 dark:text-cyan-100 ${
                    isRtl ? 'text-2xl sm:text-[28px]' : 'text-[26px] sm:text-[30px]'
                  }`}
                >
                  {profile.name}
                </span>
                <span
                  aria-hidden="true"
                  className="h-px w-6 bg-slate-300 dark:bg-white/20"
                />
                <span
                  className={`typo-handwritten text-cyan-800/90 dark:text-emerald-300/90 ${
                    isRtl ? 'text-[15px] sm:text-[17px]' : 'text-[22px] sm:text-2xl'
                  }`}
                >
                  {heroTagline}
                </span>
              </div>
            )}

            {/* Primary (Prominent Tinted Liquid Glass) & Secondary (Untinted Liquid Glass) Action Pair */}
            {siteSettings.showHeroCtaButtons &&
              (siteSettings.showProjects || siteSettings.showContact) && (
                <div className="mt-8 flex flex-wrap items-center gap-3">
                  {siteSettings.showProjects && (
                    <LiquidGlassSurface
                      as="div"
                      variant="adaptive"
                      prominent
                      bezel={12}
                      scale={24}
                      className="inline-flex rounded-full"
                    >
                      <a
                        href="#projects"
                        className="lg-pill-btn typo-hud inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full px-5 text-sm font-bold"
                      >
                        {primaryCtaLabel}
                        <ArrowDownRight className="h-4 w-4 rtl:-scale-x-100" />
                      </a>
                    </LiquidGlassSurface>
                  )}

                  {siteSettings.showContact && (
                    <LiquidGlassSurface
                      as="div"
                      variant="adaptive"
                      bezel={12}
                      scale={24}
                      className="inline-flex rounded-full"
                    >
                      <a
                        href="#contact"
                        className="lg-pill-btn typo-hud inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full px-5 text-sm font-semibold text-slate-900 dark:text-slate-100"
                      >
                        <Mail className="h-4 w-4" />
                        {secondaryCtaLabel}
                      </a>
                    </LiquidGlassSurface>
                  )}
                </div>
              )}

            {/* Grouped Social Links Liquid Glass Capsule */}
            {siteSettings.showHeroSocials && heroSocialLinks.length > 0 && (
              <div className="mt-6">
                <LiquidGlassSurface
                  as="div"
                  variant="adaptive"
                  bezel={10}
                  scale={20}
                  className="typo-hud inline-flex max-w-full flex-nowrap items-center gap-0.5 overflow-x-auto scrollbar-none rounded-full p-1 text-xs font-semibold"
                >
                  {heroSocialLinks.map((social) => (
                    <a
                      key={social.label}
                      href={social.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="lg-item inline-flex min-h-[34px] shrink-0 items-center whitespace-nowrap px-3 py-1"
                    >
                      {social.label}
                    </a>
                  ))}
                </LiquidGlassSurface>
              </div>
            )}
          </div>

          {/* Crisp Single-Elevation Liquid Glass Portrait Card */}
          {siteSettings.showHeroPortrait && (
            <div className="flex items-center justify-center lg:col-span-5 lg:justify-end">
              <Tilt3DCard
                disabled={!effects3D || !siteSettings.enableCardTilt}
                maxTilt={6}
                className="w-full max-w-sm rounded-2xl lg:max-w-none"
              >
                <div className="lg-card-2d lg-card-2d--interactive overflow-hidden rounded-2xl p-2.5">
                  <PortfolioImage
                    asset={profile.profileImage}
                    aspectClass="aspect-[4/5]"
                    className="rounded-xl"
                    priority
                    onOpenLightbox={() =>
                      onOpenLightbox([profile.profileImage], 0)
                    }
                  />
                  <div className="flex items-center justify-between gap-2 px-2 pb-1 pt-3 text-xs text-slate-600 dark:text-slate-300">
                    <span className="typo-ui font-medium">{portraitLeft}</span>
                    <span
                      dir="ltr"
                      className="typo-hud font-mono text-[11px] font-semibold tabular-nums text-emerald-700 dark:text-[#10B981]"
                    >
                      {portraitRight}
                    </span>
                  </div>
                </div>
              </Tilt3DCard>
            </div>
          )}
        </div>

        {/* Full-Width Highlights Strip (Liquid Glass KPI Cards) */}
        {siteSettings.showHeroKpis && (
          <div className="mt-14 grid grid-cols-1 gap-4 border-t border-slate-200/70 pt-10 md:grid-cols-3 dark:border-slate-800/70">
            {heroKpis.map((kpi) => (
              <div
                key={kpi.title}
                className="lg-card-2d lg-card-2d--interactive rounded-2xl p-5"
              >
                <p className="typo-telemetry text-lg font-bold tabular-nums text-cyan-700 dark:text-cyan-400">
                  {kpi.metric}
                </p>
                <h2 className="typo-heading mt-1.5 text-sm font-semibold text-slate-950 dark:text-white">
                  {kpi.title}
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                  {kpi.detail}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
