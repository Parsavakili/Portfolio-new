import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Github,
  Globe,
  Instagram,
  Linkedin,
  Mail,
  Phone,
  Send,
} from 'lucide-react';
import { PROFILE } from '../data/portfolio';

type FormStatus = 'idle' | 'submitting' | 'success' | 'error';

export const SubspaceUplinkForm: React.FC = () => {
  const [copied, setCopied] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<FormStatus>('idle');
  const [feedback, setFeedback] = useState('');

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(PROFILE.email);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = PROFILE.email;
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
      await navigator.clipboard.writeText(PROFILE.phone);
      setCopiedPhone(true);
      window.setTimeout(() => setCopiedPhone(false), 2200);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = PROFILE.phone;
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

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return;

    setStatus('submitting');
    setFeedback('');

    try {
      const { default: emailjs } = await import('@emailjs/browser');
      await emailjs.send(
        PROFILE.emailJs.serviceId,
        PROFILE.emailJs.templateId,
        {
          name: name.trim(),
          email: email.trim(),
          subject: `Orbital Telemetry Inquiry from ${name.trim()}`,
          message: message.trim(),
        },
        { publicKey: PROFILE.emailJs.publicKey }
      );
      setStatus('success');
      setFeedback('Transmission confirmed. Parsa will respond promptly.');
      setName('');
      setEmail('');
      setMessage('');
    } catch {
      setStatus('error');
      setFeedback(`Uplink failed. Email directly at ${PROFILE.email}.`);
    }
  };

  return (
    <div className="space-y-4">
      {/* Direct Signal Channels */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 border border-slate-800 bg-[#070d1d] px-3 py-2">
          <a
            href={`mailto:${PROFILE.email}`}
            className="flex min-w-0 items-center gap-2 font-mono text-[11px] text-cyan-300 hover:text-white"
          >
            <Mail className="h-3.5 w-3.5 shrink-0 text-[#22d3ee]" />
            <span className="truncate">{PROFILE.email}</span>
          </a>
          <button
            type="button"
            onClick={handleCopyEmail}
            className="inline-flex shrink-0 items-center gap-1 border border-slate-700 px-2 py-0.5 font-mono text-[10px] text-slate-300 hover:border-[#22d3ee] hover:text-[#22d3ee]"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-[#10b981]" />
                COPIED
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                COPY
              </>
            )}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 border border-slate-800 bg-[#070d1d] px-3 py-2">
          <a
            href={`tel:${PROFILE.phone}`}
            dir="ltr"
            className="flex min-w-0 items-center gap-2 font-mono text-[11px] tabular-nums text-emerald-300 hover:text-white"
          >
            <Phone className="h-3.5 w-3.5 shrink-0 text-[#10b981]" />
            <span className="truncate">{PROFILE.phoneDisplay}</span>
          </a>
          <button
            type="button"
            onClick={handleCopyPhone}
            className="inline-flex shrink-0 items-center gap-1 border border-slate-700 px-2 py-0.5 font-mono text-[10px] text-slate-300 hover:border-[#10b981] hover:text-[#10b981]"
          >
            {copiedPhone ? (
              <>
                <Check className="h-3 w-3 text-[#10b981]" />
                COPIED
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                COPY
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <a
            href={PROFILE.telegram}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 border border-slate-800 bg-[#070d1d] px-2.5 py-2 text-slate-200 transition-colors hover:border-sky-400 hover:text-sky-300"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Send className="h-3.5 w-3.5 shrink-0 text-sky-400" />
              <span className="min-w-0 leading-tight">
                <span className="block text-[11px] font-semibold text-white">Telegram</span>
                <span className="block font-mono text-[10px] text-sky-300/90">
                  {PROFILE.telegramDisplay}
                </span>
              </span>
            </span>
            <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
          </a>
          <a
            href={PROFILE.instagram}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 border border-slate-800 bg-[#070d1d] px-2.5 py-2 text-slate-200 transition-colors hover:border-amber-400 hover:text-amber-300"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Instagram className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span className="min-w-0 leading-tight">
                <span className="block text-[11px] font-semibold text-white">Instagram</span>
                <span className="block font-mono text-[10px] text-amber-300/90">
                  {PROFILE.instagramDisplay}
                </span>
              </span>
            </span>
            <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
          </a>
          <a
            href={PROFILE.linkedin}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-1.5 border border-slate-800 bg-[#070d1d] px-2.5 py-2 font-mono text-[11px] text-slate-200 transition-colors hover:border-[#22d3ee] hover:text-[#22d3ee]"
          >
            <span className="inline-flex items-center gap-1.5">
              <Linkedin className="h-3.5 w-3.5 text-[#22d3ee]" />
              LinkedIn
            </span>
            <ExternalLink className="h-3 w-3 opacity-60" />
          </a>
          <div className="flex items-center gap-1.5">
            <a
              href={PROFILE.github}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-1 items-center justify-center gap-1.5 border border-slate-800 bg-[#070d1d] px-2 py-2 font-mono text-[11px] text-slate-200 transition-colors hover:border-[#22d3ee] hover:text-[#22d3ee]"
            >
              <Github className="h-3.5 w-3.5" />
              GitHub
            </a>
            <a
              href={PROFILE.website}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Personal Website"
              className="flex items-center justify-center border border-slate-800 bg-[#070d1d] px-2.5 py-2 font-mono text-[11px] text-slate-200 transition-colors hover:border-[#10b981] hover:text-[#10b981]"
              title={PROFILE.website}
            >
              <Globe className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>

      {/* Live EmailJS Subspace Dispatch Form */}
      <form onSubmit={handleSubmit} className="space-y-3" noValidate>
        {status === 'success' && (
          <div className="flex items-start gap-2 border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10b981]" />
            <span>{feedback}</span>
          </div>
        )}
        {status === 'error' && (
          <div className="flex items-start gap-2 border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
            <span>{feedback}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Commander / Your Name"
            aria-label="Your Name"
            className="w-full border border-slate-800 bg-[#040812] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#22d3ee] focus:outline-none"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Return Frequency (Email)"
            aria-label="Your Email"
            className="w-full border border-slate-800 bg-[#040812] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#22d3ee] focus:outline-none"
          />
        </div>

        <textarea
          rows={3}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Transmission payload (embedded hardware project, automotive R&D, or inquiry)..."
          aria-label="Message"
          className="w-full resize-none border border-slate-800 bg-[#040812] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#22d3ee] focus:outline-none"
        />

        <button
          type="submit"
          disabled={status === 'submitting'}
          className="inline-flex w-full items-center justify-center gap-2 bg-[#22d3ee] px-4 py-2 font-mono text-xs font-semibold tracking-wide text-[#02040a] transition-colors hover:bg-cyan-300 disabled:opacity-60"
        >
          <Send className="h-3.5 w-3.5" />
          {status === 'submitting' ? 'TRANSMITTING UPLINK...' : 'TRANSMIT SUBSPACE SIGNAL'}
        </button>
      </form>
    </div>
  );
};
