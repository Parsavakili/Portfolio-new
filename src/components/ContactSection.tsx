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
  Phone,
  Send,
} from 'lucide-react';
import { usePortfolioI18n } from '../i18n/translations';

export const ContactSection: React.FC = () => {
  const { t, data } = usePortfolioI18n();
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

  return (
    <section id="contact" className="py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="font-mono text-xs font-medium text-cyan-700 dark:text-[#00E5FF]">
            {t.contact.kicker}
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
            {t.contact.title}
          </h2>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
            {t.contact.subtitle}
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Primary Direct Contact Cards */}
          <div className="space-y-4 lg:col-span-6">
            {/* Email Card with One-Click Copy + mailto */}
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 dark:border-slate-800/90 dark:bg-[#0F1626]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                  <Mail className="h-3.5 w-3.5 text-cyan-600 dark:text-[#00E5FF]" />
                  {t.contact.email}
                </span>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-medium text-slate-700 transition-colors hover:border-cyan-500 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-[#00E5FF] dark:hover:text-[#00E5FF]"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-[#10B981]" />
                      {t.contact.copied}
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      {t.contact.copy}
                    </>
                  )}
                </button>
              </div>
              <a
                href={`mailto:${profile.email}`}
                dir="ltr"
                className="mt-2 inline-block break-all font-mono text-sm font-semibold text-slate-950 transition-colors hover:text-cyan-700 dark:text-white dark:hover:text-[#00E5FF]"
              >
                {profile.email}
              </a>
              <div>
                <a
                  href={`mailto:${profile.email}`}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-cyan-700 dark:bg-[#00E5FF] dark:text-[#0A0E17] dark:hover:bg-cyan-300"
                >
                  <Mail className="h-3.5 w-3.5" />
                  {t.contact.sendEmail}
                </a>
              </div>
            </div>

            {/* Phone Card with One-Click Copy + tel: */}
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 dark:border-slate-800/90 dark:bg-[#0F1626]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                  <Phone className="h-3.5 w-3.5 text-emerald-600 dark:text-[#10B981]" />
                  {t.contact.phone}
                </span>
                <button
                  type="button"
                  onClick={handleCopyPhone}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-medium text-slate-700 transition-colors hover:border-emerald-500 hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-[#10B981] dark:hover:text-[#10B981]"
                >
                  {copiedPhone ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-[#10B981]" />
                      {t.contact.copied}
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      {t.contact.copy}
                    </>
                  )}
                </button>
              </div>
              <a
                href={`tel:${profile.phone}`}
                dir="ltr"
                className="mt-2 inline-block font-mono text-sm font-semibold tabular-nums text-slate-950 transition-colors hover:text-emerald-700 dark:text-white dark:hover:text-[#10B981]"
              >
                {profile.phoneDisplay}
              </a>
              <div>
                <a
                  href={`tel:${profile.phone}`}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg border border-emerald-600/40 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:border-emerald-500 hover:bg-emerald-500/20 dark:text-emerald-300"
                >
                  <Phone className="h-3.5 w-3.5" />
                  {t.contact.callNow}
                </a>
              </div>
            </div>

            {/* Location & Resume */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-5 dark:border-slate-800/90 dark:bg-[#0F1626]">
              <div className="flex items-center gap-3">
                <MapPin className="h-4 w-4 text-cyan-600 dark:text-[#00E5FF]" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {t.contact.location}
                  </p>
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {profile.location}
                  </p>
                </div>
              </div>
              <a
                href={profile.cvUrl}
                download={profile.cvFilename}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-cyan-600 hover:text-cyan-700 dark:border-slate-700 dark:text-slate-200 dark:hover:border-[#00E5FF] dark:hover:text-[#00E5FF]"
              >
                <Download className="h-3.5 w-3.5" />
                {t.contact.downloadCv}
              </a>
            </div>
          </div>

          {/* External Social & Engineering Profiles */}
          <div className="lg:col-span-6">
            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/90 bg-white dark:divide-slate-800/80 dark:border-slate-800/90 dark:bg-[#0F1626]">
              <a
                href={profile.telegram}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 p-4.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/50"
              >
                <div className="flex items-center gap-3">
                  <Send className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {t.contact.telegram}
                    </p>
                    <p dir="ltr" className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {profile.telegram.replace(/^https?:\/\/(www\.)?/, '')}
                      {profile.telegramDisplay ? ` (${profile.telegramDisplay})` : ''}
                    </p>
                  </div>
                </div>
                <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
              </a>

              <a
                href={profile.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 p-4.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/50"
              >
                <div className="flex items-center gap-3">
                  <Instagram className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {t.contact.instagram}
                    </p>
                    <p dir="ltr" className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {profile.instagram.replace(/^https?:\/\/(www\.)?/, '')}
                      {profile.instagramDisplay ? ` (${profile.instagramDisplay})` : ''}
                    </p>
                  </div>
                </div>
                <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
              </a>

              <a
                href={profile.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 p-4.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/50"
              >
                <div className="flex items-center gap-3">
                  <Linkedin className="h-4 w-4 text-cyan-600 dark:text-[#00E5FF]" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {t.contact.linkedin}
                    </p>
                    <p dir="ltr" className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {profile.linkedin.replace(/^https?:\/\/(www\.)?/, '')}
                    </p>
                  </div>
                </div>
                <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
              </a>

              <a
                href={profile.github}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 p-4.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/50"
              >
                <div className="flex items-center gap-3">
                  <Github className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {t.contact.github}
                    </p>
                    <p dir="ltr" className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {profile.githubDisplay || profile.github.replace(/^https?:\/\/(www\.)?/, '')}
                    </p>
                  </div>
                </div>
                <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
              </a>

              <a
                href={profile.website}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 p-4.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/50"
              >
                <div className="flex items-center gap-3">
                  <Globe className="h-4 w-4 text-emerald-600 dark:text-[#10B981]" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {t.contact.website}
                    </p>
                    <p dir="ltr" className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {profile.website.replace(/^https?:\/\/(www\.)?/, '')}
                    </p>
                  </div>
                </div>
                <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
