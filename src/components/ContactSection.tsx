import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Github,
  Globe,
  Instagram,
  Linkedin,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  Youtube,
} from 'lucide-react';
import { usePortfolioI18n } from '../i18n/translations';
import { LiquidGlassSurface } from './LiquidGlassSurface';
import { ContactInquiryForm } from './ContactInquiryForm';

export const ContactSection: React.FC = () => {
  const { t, data, siteSettings, isRtl } = usePortfolioI18n();
  const profile = data.profile;
  const [copied, setCopied] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(profile.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = profile.email;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    }
  };

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText(profile.phone);
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 2400);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = profile.phone;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 2400);
    }
  };

  const hasSocialLinks = Boolean(
    (siteSettings.showTelegram && profile.telegram) ||
      (siteSettings.showInstagram && profile.instagram) ||
      (siteSettings.showLinkedin && profile.linkedin) ||
      (siteSettings.showGithub && profile.github) ||
      (siteSettings.showWebsite && profile.website) ||
      siteSettings.whatsappUrl ||
      siteSettings.youtubeUrl ||
      siteSettings.xUrl
  );

  return (
    <section id="contact" className="py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="typo-ui text-xs font-semibold uppercase tracking-[0.08em] text-cyan-700 dark:text-cyan-400">
            {t.contact.kicker}
          </p>
          <h2 className="typo-heading mt-2 text-3xl font-bold text-slate-950 sm:text-4xl dark:text-white">
            {t.contact.title}
          </h2>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
            {t.contact.subtitle}
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          {/* Primary Interactive Contact & Project Inquiry Form */}
          {siteSettings.enableContactForm && (
            <div className="lg:col-span-7">
              <ContactInquiryForm variant="2d" />
            </div>
          )}

          {/* Direct Channels + External Engineering Profiles */}
          <div
            className={
              siteSettings.enableContactForm
                ? 'space-y-4 lg:col-span-5'
                : 'grid grid-cols-1 gap-6 md:grid-cols-2 lg:col-span-12'
            }
          >
            {/* Compact Direct Email & Phone Liquid Glass Sheet */}
            <div className="lg-card-2d divide-y divide-slate-200/60 overflow-hidden rounded-2xl dark:divide-white/10">
              {siteSettings.showEmail && profile.email && (
                <div className="p-4.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="typo-ui inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <Mail className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                      {t.contact.email}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyEmail}
                      className="typo-hud inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-300/80 bg-white/70 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-all hover:border-cyan-500/60 hover:text-cyan-700 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500 dark:border-white/18 dark:bg-white/10 dark:text-slate-200 dark:hover:border-cyan-400/60 dark:hover:text-cyan-300"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600 dark:text-[#10B981]" />
                          {t.contact.copied}
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          {t.contact.copy}
                        </>
                      )}
                    </button>
                  </div>
                  <a
                    href={`mailto:${profile.email}`}
                    dir="ltr"
                    className="typo-spec mt-1.5 inline-block break-all text-sm font-semibold text-slate-950 transition-colors hover:text-cyan-700 dark:text-white dark:hover:text-cyan-400"
                  >
                    {profile.email}
                  </a>
                </div>
              )}

              {siteSettings.showPhone && profile.phone && (
                <div className="p-4.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="typo-ui inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <Phone className="h-3.5 w-3.5 text-emerald-600 dark:text-[#10B981]" />
                      {t.contact.phone}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyPhone}
                      className="typo-hud inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-300/80 bg-white/70 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-all hover:border-emerald-500/60 hover:text-emerald-700 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500 dark:border-white/18 dark:bg-white/10 dark:text-slate-200 dark:hover:border-[#10B981]/60 dark:hover:text-[#10B981]"
                    >
                      {copiedPhone ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600 dark:text-[#10B981]" />
                          {t.contact.copied}
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          {t.contact.copy}
                        </>
                      )}
                    </button>
                  </div>
                  <a
                    href={`tel:${profile.phone}`}
                    dir="ltr"
                    className="typo-spec mt-1.5 inline-block text-sm font-semibold tabular-nums text-slate-950 transition-colors hover:text-emerald-700 dark:text-white dark:hover:text-[#10B981]"
                  >
                    {profile.phoneDisplay}
                  </a>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 p-4.5">
                <div className="flex items-center gap-2.5">
                  <MapPin className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {t.contact.location}
                    </p>
                    <p className="typo-spec text-xs text-slate-500 dark:text-slate-400">
                      {profile.location}
                    </p>
                  </div>
                </div>
                {siteSettings.showCvDownload && (
                  <LiquidGlassSurface
                    as="div"
                    variant="adaptive"
                    bezel={10}
                    scale={20}
                    className="inline-flex rounded-full"
                  >
                    <a
                      href={profile.cvUrl}
                      download={profile.cvFilename}
                      className="lg-pill-btn typo-hud inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {t.contact.downloadCv}
                    </a>
                  </LiquidGlassSurface>
                )}
              </div>
            </div>

            {/* External Social & Engineering Profiles */}
            {hasSocialLinks && (
              <div className="lg-card-2d divide-y divide-slate-200/60 overflow-hidden rounded-2xl dark:divide-white/10">
                {siteSettings.showTelegram && profile.telegram && (
                  <a
                    href={profile.telegram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 px-4.5 py-3.5 transition-colors hover:bg-slate-950/4 dark:hover:bg-white/6"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Send className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {t.contact.telegram}
                        </p>
                        <p dir="ltr" className="typo-spec truncate text-xs text-slate-500 dark:text-slate-400">
                          {profile.telegramDisplay || profile.telegram.replace(/^https?:\/\/(www\.)?/, '')}
                        </p>
                      </div>
                    </div>
                    <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
                  </a>
                )}

                {siteSettings.showInstagram && profile.instagram && (
                  <a
                    href={profile.instagram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 px-4.5 py-3.5 transition-colors hover:bg-slate-950/4 dark:hover:bg-white/6"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Instagram className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {t.contact.instagram}
                        </p>
                        <p dir="ltr" className="typo-spec truncate text-xs text-slate-500 dark:text-slate-400">
                          {profile.instagramDisplay || profile.instagram.replace(/^https?:\/\/(www\.)?/, '')}
                        </p>
                      </div>
                    </div>
                    <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
                  </a>
                )}

                {siteSettings.showLinkedin && profile.linkedin && (
                  <a
                    href={profile.linkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 px-4.5 py-3.5 transition-colors hover:bg-slate-950/4 dark:hover:bg-white/6"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Linkedin className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {t.contact.linkedin}
                        </p>
                        <p dir="ltr" className="typo-spec truncate text-xs text-slate-500 dark:text-slate-400">
                          {profile.linkedin.replace(/^https?:\/\/(www\.)?/, '')}
                        </p>
                      </div>
                    </div>
                    <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
                  </a>
                )}

                {siteSettings.showGithub && profile.github && (
                  <a
                    href={profile.github}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 px-4.5 py-3.5 transition-colors hover:bg-slate-950/4 dark:hover:bg-white/6"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Github className="h-4 w-4 shrink-0 text-slate-700 dark:text-slate-300" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {t.contact.github}
                        </p>
                        <p dir="ltr" className="typo-spec truncate text-xs text-slate-500 dark:text-slate-400">
                          {profile.githubDisplay || profile.github.replace(/^https?:\/\/(www\.)?/, '')}
                        </p>
                      </div>
                    </div>
                    <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
                  </a>
                )}

                {siteSettings.showWebsite && profile.website && (
                  <a
                    href={profile.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 px-4.5 py-3.5 transition-colors hover:bg-slate-950/4 dark:hover:bg-white/6"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Globe className="h-4 w-4 shrink-0 text-emerald-600 dark:text-[#10B981]" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {t.contact.website}
                        </p>
                        <p dir="ltr" className="typo-spec truncate text-xs text-slate-500 dark:text-slate-400">
                          {profile.website.replace(/^https?:\/\/(www\.)?/, '')}
                        </p>
                      </div>
                    </div>
                    <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
                  </a>
                )}

                {siteSettings.whatsappUrl && (
                  <a
                    href={siteSettings.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 px-4.5 py-3.5 transition-colors hover:bg-slate-950/4 dark:hover:bg-white/6"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <MessageCircle className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {isRtl ? 'واتساپ' : 'WhatsApp'}
                        </p>
                        <p dir="ltr" className="typo-spec truncate text-xs text-slate-500 dark:text-slate-400">
                          {siteSettings.whatsappUrl.replace(/^https?:\/\/(www\.)?/, '')}
                        </p>
                      </div>
                    </div>
                    <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
                  </a>
                )}

                {siteSettings.youtubeUrl && (
                  <a
                    href={siteSettings.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 px-4.5 py-3.5 transition-colors hover:bg-slate-950/4 dark:hover:bg-white/6"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Youtube className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {isRtl ? 'یوتیوب' : 'YouTube'}
                        </p>
                        <p dir="ltr" className="typo-spec truncate text-xs text-slate-500 dark:text-slate-400">
                          {siteSettings.youtubeUrl.replace(/^https?:\/\/(www\.)?/, '')}
                        </p>
                      </div>
                    </div>
                    <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
                  </a>
                )}

                {siteSettings.xUrl && (
                  <a
                    href={siteSettings.xUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 px-4.5 py-3.5 transition-colors hover:bg-slate-950/4 dark:hover:bg-white/6"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <ExternalLink className="h-4 w-4 shrink-0 text-slate-700 dark:text-slate-300" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          X (Twitter)
                        </p>
                        <p dir="ltr" className="typo-spec truncate text-xs text-slate-500 dark:text-slate-400">
                          {siteSettings.xUrl.replace(/^https?:\/\/(www\.)?/, '')}
                        </p>
                      </div>
                    </div>
                    <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
