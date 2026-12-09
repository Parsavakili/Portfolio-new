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
import { ContactInquiryForm } from './ContactInquiryForm';

export const SubspaceUplinkForm: React.FC = () => {
  const { language, t, data } = usePortfolioI18n();
  const isFa = language === 'fa';
  const profile = data.profile;
  const [mode, setMode] = useState<'form' | 'channels'>('form');
  const [copied, setCopied] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(profile.email);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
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
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText(profile.phone);
      setCopiedPhone(true);
      window.setTimeout(() => setCopiedPhone(false), 2200);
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
      window.setTimeout(() => setCopiedPhone(false), 2200);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Mode Switcher: Quick Message Form vs Direct Channels */}
      <div
        role="tablist"
        aria-label={isFa ? 'بخش‌های تماس' : 'Contact Tabs'}
        className="grid grid-cols-2 gap-1 border border-slate-800 bg-[#050a17] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'form'}
          onClick={() => setMode('form')}
          className={`px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors ${
            mode === 'form'
              ? 'bg-cyan-500/20 text-cyan-200'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {isFa ? 'ارسال پیام سریع' : 'Send Message'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'channels'}
          onClick={() => setMode('channels')}
          className={`px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors ${
            mode === 'channels'
              ? 'bg-cyan-500/20 text-cyan-200'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {isFa ? 'کانال‌های مستقیم' : 'Direct Channels'}
        </button>
      </div>

      {mode === 'form' ? (
        <ContactInquiryForm variant="3d" />
      ) : (
        <>
          <p className="text-xs leading-relaxed text-slate-300">{t.contact.hudIntro}</p>

          {/* Direct Signal Channels */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 border border-slate-800 bg-[#070d1d] px-3 py-2.5">
              <a
                href={`mailto:${profile.email}`}
                dir="ltr"
                className="flex min-w-0 items-center gap-2 font-mono text-[11px] text-cyan-300 hover:text-white"
              >
                <Mail className="h-3.5 w-3.5 shrink-0 text-cyan-500" />
                <span className="truncate">{profile.email}</span>
              </a>
          <button
            type="button"
            onClick={handleCopyEmail}
            className="inline-flex shrink-0 items-center gap-1 border border-slate-700 px-2 py-0.5 font-mono text-[10px] text-slate-300 hover:border-cyan-500 hover:text-cyan-500"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-[#10b981]" />
                {t.contact.copiedUpper}
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                {t.contact.copyUpper}
              </>
            )}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 border border-slate-800 bg-[#070d1d] px-3 py-2.5">
          <a
            href={`tel:${profile.phone}`}
            dir="ltr"
            className="flex min-w-0 items-center gap-2 font-mono text-[11px] tabular-nums text-emerald-300 hover:text-white"
          >
            <Phone className="h-3.5 w-3.5 shrink-0 text-[#10b981]" />
            <span className="truncate">{profile.phoneDisplay}</span>
          </a>
          <button
            type="button"
            onClick={handleCopyPhone}
            className="inline-flex shrink-0 items-center gap-1 border border-slate-700 px-2 py-0.5 font-mono text-[10px] text-slate-300 hover:border-[#10b981] hover:text-[#10b981]"
          >
            {copiedPhone ? (
              <>
                <Check className="h-3 w-3 text-[#10b981]" />
                {t.contact.copiedUpper}
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                {t.contact.copyUpper}
              </>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2 border border-slate-800/80 bg-[#070d1d]/70 px-3 py-2 font-mono text-[11px] text-slate-300">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-cyan-500" />
          <span>{profile.location}</span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <a
            href={profile.telegram}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 border border-slate-800 bg-[#070d1d] px-2.5 py-2 text-slate-200 transition-colors hover:border-sky-400 hover:text-sky-300"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Send className="h-3.5 w-3.5 shrink-0 text-sky-400" />
              <span className="min-w-0 leading-tight">
                <span className="block text-[11px] font-semibold text-white">
                  {t.contact.telegram}
                </span>
                <span dir="ltr" className="block font-mono text-[10px] text-sky-300/90">
                  {profile.telegramDisplay}
                </span>
              </span>
            </span>
            <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
          </a>
          <a
            href={profile.instagram}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 border border-slate-800 bg-[#070d1d] px-2.5 py-2 text-slate-200 transition-colors hover:border-amber-400 hover:text-amber-300"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Instagram className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span className="min-w-0 leading-tight">
                <span className="block text-[11px] font-semibold text-white">
                  {t.contact.instagram}
                </span>
                <span dir="ltr" className="block font-mono text-[10px] text-amber-300/90">
                  {profile.instagramDisplay}
                </span>
              </span>
            </span>
            <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
          </a>
          <a
            href={profile.linkedin}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-1.5 border border-slate-800 bg-[#070d1d] px-2.5 py-2 font-mono text-[11px] text-slate-200 transition-colors hover:border-cyan-500 hover:text-cyan-500"
          >
            <span className="inline-flex items-center gap-1.5">
              <Linkedin className="h-3.5 w-3.5 text-cyan-500" />
              {t.contact.linkedin}
            </span>
            <ExternalLink className="h-3 w-3 opacity-60" />
          </a>
          <div className="flex items-center gap-1.5">
            <a
              href={profile.github}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-1 items-center justify-center gap-1.5 border border-slate-800 bg-[#070d1d] px-2 py-2 font-mono text-[11px] text-slate-200 transition-colors hover:border-cyan-500 hover:text-cyan-500"
            >
              <Github className="h-3.5 w-3.5" />
              {t.contact.github}
            </a>
            <a
              href={profile.website}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t.contact.personalWebsiteAria}
              className="flex items-center justify-center border border-slate-800 bg-[#070d1d] px-2.5 py-2 font-mono text-[11px] text-slate-200 transition-colors hover:border-[#10b981] hover:text-[#10b981]"
              title={profile.website}
            >
              <Globe className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>

      {/* Direct Action Links */}
      <div className="grid grid-cols-2 gap-2 pt-1">
        <a
          href={`mailto:${profile.email}`}
          className="inline-flex items-center justify-center gap-1.5 bg-cyan-500 px-3 py-2 font-mono text-[11px] font-semibold tracking-wide text-[#02040a] transition-colors hover:bg-cyan-300"
        >
          <Mail className="h-3.5 w-3.5" />
          {t.contact.emailDirectly}
        </a>
        <a
          href={`tel:${profile.phone}`}
          className="inline-flex items-center justify-center gap-1.5 border border-emerald-500/50 bg-emerald-500/10 px-3 py-2 font-mono text-[11px] font-semibold tracking-wide text-emerald-300 transition-colors hover:border-emerald-400 hover:bg-emerald-500/20"
        >
          <Phone className="h-3.5 w-3.5" />
          {t.contact.callNowUpper}
        </a>
      </div>

      <a
        href={profile.cvUrl}
        download={profile.cvFilename}
        className="flex w-full items-center justify-center gap-2 border border-slate-700 bg-[#081022] px-3.5 py-2 font-mono text-[11px] font-medium text-slate-200 transition-colors hover:border-cyan-500 hover:text-cyan-500"
      >
        <Download className="h-3.5 w-3.5" />
        {t.contact.downloadResumePdf}
      </a>
        </>
      )}
    </div>
  );
};
