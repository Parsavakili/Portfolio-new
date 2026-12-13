import React, { useRef, useState } from 'react';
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
import { LiquidSliderIndicator } from './LiquidSliderIndicator';

export const SubspaceUplinkForm: React.FC = () => {
  const { language, t, data } = usePortfolioI18n();
  const isFa = language === 'fa';
  const profile = data.profile;
  const [mode, setMode] = useState<'form' | 'channels'>('form');
  const tabsRef = useRef<HTMLDivElement | null>(null);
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
        ref={tabsRef}
        role="tablist"
        aria-label={isFa ? 'بخش‌های تماس' : 'Contact Tabs'}
        className="lg-tile lg-has-slider grid grid-cols-2 gap-1 rounded-full p-1"
      >
        <LiquidSliderIndicator
          containerRef={tabsRef}
          activeKey={`${mode}-${isFa ? 'fa' : 'en'}`}
          variant="dark"
        />
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'form'}
          data-liquid-active={mode === 'form' ? 'true' : undefined}
          onClick={() => setMode('form')}
          className={`lg-item px-2.5 py-1.5 font-mono text-[11px] font-semibold ${
            mode === 'form' ? 'lg-item--slid-active text-white' : 'text-slate-300'
          }`}
        >
          {isFa ? 'ارسال پیام سریع' : 'Send Message'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'channels'}
          data-liquid-active={mode === 'channels' ? 'true' : undefined}
          onClick={() => setMode('channels')}
          className={`lg-item px-2.5 py-1.5 font-mono text-[11px] font-semibold ${
            mode === 'channels' ? 'lg-item--slid-active text-white' : 'text-slate-300'
          }`}
        >
          {isFa ? 'راه‌های ارتباطی' : 'Direct Contact'}
        </button>
      </div>

      {mode === 'form' ? (
        <ContactInquiryForm variant="3d" />
      ) : (
        <>
          <p className="text-xs leading-relaxed text-slate-200/90">{t.contact.hudIntro}</p>

          {/* Direct Signal Channels */}
          <div className="space-y-2">
            <div className="lg-tile flex items-center justify-between gap-2 px-3.5 py-2.5">
              <a
                href={`mailto:${profile.email}`}
                dir="ltr"
                className="flex min-w-0 items-center gap-2 font-mono text-[11px] text-cyan-200 hover:text-white"
              >
                <Mail className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
                <span className="truncate">{profile.email}</span>
              </a>
              <button
                type="button"
                onClick={handleCopyEmail}
                className="lg-chip inline-flex shrink-0 items-center gap-1 px-2.5 py-1 font-mono text-[10px]"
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

            <div className="lg-tile flex items-center justify-between gap-2 px-3.5 py-2.5">
              <a
                href={`tel:${profile.phone}`}
                dir="ltr"
                className="flex min-w-0 items-center gap-2 font-mono text-[11px] tabular-nums text-emerald-200 hover:text-white"
              >
                <Phone className="h-3.5 w-3.5 shrink-0 text-[#10b981]" />
                <span className="truncate">{profile.phoneDisplay}</span>
              </a>
              <button
                type="button"
                onClick={handleCopyPhone}
                className="lg-chip inline-flex shrink-0 items-center gap-1 px-2.5 py-1 font-mono text-[10px]"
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

            <div className="lg-tile flex items-center gap-2 px-3.5 py-2 font-mono text-[11px] text-slate-200">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
              <span>{profile.location}</span>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <a
                href={profile.telegram}
                target="_blank"
                rel="noopener noreferrer"
                className="lg-btn flex items-center justify-between gap-2 px-3 py-2 text-slate-100 hover:text-sky-200"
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
                className="lg-btn flex items-center justify-between gap-2 px-3 py-2 text-slate-100 hover:text-amber-200"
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
                className="lg-btn flex items-center justify-between gap-1.5 px-3 py-2 font-mono text-[11px]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Linkedin className="h-3.5 w-3.5 text-cyan-300" />
                  {t.contact.linkedin}
                </span>
                <ExternalLink className="h-3 w-3 opacity-60" />
              </a>
              <div className="flex items-center gap-1.5">
                <a
                  href={profile.github}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="lg-btn flex flex-1 items-center justify-center gap-1.5 px-2 py-2 font-mono text-[11px]"
                >
                  <Github className="h-3.5 w-3.5" />
                  {t.contact.github}
                </a>
                <a
                  href={profile.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t.contact.personalWebsiteAria}
                  className="lg-btn flex items-center justify-center px-2.5 py-2 font-mono text-[11px]"
                  title={profile.website}
                >
                  <Globe className="h-3.5 w-3.5 text-emerald-300" />
                </a>
              </div>
            </div>
          </div>

          {/* Direct Action Links */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <a
              href={`mailto:${profile.email}`}
              className="lg-btn--prominent inline-flex items-center justify-center gap-1.5 px-3 py-2 font-mono text-[11px] font-semibold tracking-wide"
            >
              <Mail className="h-3.5 w-3.5" />
              {t.contact.emailDirectly}
            </a>
            <a
              href={`tel:${profile.phone}`}
              className="lg-btn inline-flex items-center justify-center gap-1.5 px-3 py-2 font-mono text-[11px] font-semibold tracking-wide text-emerald-200 ring-1 ring-emerald-400/35"
            >
              <Phone className="h-3.5 w-3.5 text-emerald-300" />
              {t.contact.callNowUpper}
            </a>
          </div>

          <a
            href={profile.cvUrl}
            download={profile.cvFilename}
            className="lg-btn flex w-full items-center justify-center gap-2 px-3.5 py-2 font-mono text-[11px] font-medium"
          >
            <Download className="h-3.5 w-3.5 text-cyan-300" />
            {t.contact.downloadResumePdf}
          </a>
        </>
      )}
    </div>
  );
};
