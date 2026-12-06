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
  MapPin,
  Phone,
  Send,
} from 'lucide-react';
import { PROFILE } from '../data/portfolio';

type FormStatus = 'idle' | 'submitting' | 'success' | 'error';

export const ContactSection: React.FC = () => {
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
      setTimeout(() => setCopied(false), 2400);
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
      setTimeout(() => setCopied(false), 2400);
    }
  };

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText(PROFILE.phone);
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 2400);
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
      setTimeout(() => setCopiedPhone(false), 2400);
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
          subject: `Portfolio Inquiry from ${name.trim()}`,
          message: message.trim(),
        },
        { publicKey: PROFILE.emailJs.publicKey }
      );
      setStatus('success');
      setFeedback('Message sent successfully. I will respond as soon as possible.');
      setName('');
      setEmail('');
      setMessage('');
    } catch {
      setStatus('error');
      setFeedback(
        `Unable to send via form right now. Please email me directly at ${PROFILE.email}.`
      );
    }
  };

  return (
    <section id="contact" className="py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="font-mono text-xs font-medium text-cyan-700 dark:text-[#00E5FF]">
            Collaboration &amp; Engineering Inquiries
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
            Get in Touch
          </h2>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
            Open to embedded systems, automotive electronics, PCB design, and R&amp;D engineering
            opportunities. Reach out directly or send a message below.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Direct Channels */}
          <div className="space-y-4 lg:col-span-5">
            {/* Email Card with One-Click Copy + mailto */}
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 dark:border-slate-800/90 dark:bg-[#0F1626]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                  <Mail className="h-3.5 w-3.5 text-cyan-600 dark:text-[#00E5FF]" />
                  Email
                </span>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-medium text-slate-700 transition-colors hover:border-cyan-500 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-[#00E5FF] dark:hover:text-[#00E5FF]"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-[#10B981]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <a
                href={`mailto:${PROFILE.email}`}
                className="mt-2 block break-all font-mono text-sm font-semibold text-slate-950 transition-colors hover:text-cyan-700 dark:text-white dark:hover:text-[#00E5FF]"
              >
                {PROFILE.email}
              </a>
            </div>

            {/* Phone Card with One-Click Copy + tel: */}
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 dark:border-slate-800/90 dark:bg-[#0F1626]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                  <Phone className="h-3.5 w-3.5 text-emerald-600 dark:text-[#10B981]" />
                  Phone
                </span>
                <button
                  type="button"
                  onClick={handleCopyPhone}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-medium text-slate-700 transition-colors hover:border-emerald-500 hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-[#10B981] dark:hover:text-[#10B981]"
                >
                  {copiedPhone ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-[#10B981]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <a
                href={`tel:${PROFILE.phone}`}
                dir="ltr"
                className="mt-2 block font-mono text-sm font-semibold tabular-nums text-slate-950 transition-colors hover:text-emerald-700 dark:text-white dark:hover:text-[#10B981]"
              >
                {PROFILE.phoneDisplay}
              </a>
            </div>

            {/* External Profiles */}
            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/90 bg-white dark:divide-slate-800/80 dark:border-slate-800/90 dark:bg-[#0F1626]">
              <a
                href={PROFILE.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/50"
              >
                <div className="flex items-center gap-3">
                  <Linkedin className="h-4 w-4 text-cyan-600 dark:text-[#00E5FF]" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">LinkedIn</p>
                    <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      linkedin.com/in/parsa-vakili-4254a3289
                    </p>
                  </div>
                </div>
                <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
              </a>

              <a
                href={PROFILE.website}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/50"
              >
                <div className="flex items-center gap-3">
                  <Globe className="h-4 w-4 text-emerald-600 dark:text-[#10B981]" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">Website</p>
                    <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {PROFILE.website}
                    </p>
                  </div>
                </div>
                <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
              </a>

              <a
                href={PROFILE.telegram}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/50"
              >
                <div className="flex items-center gap-3">
                  <Send className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">Telegram</p>
                    <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      t.me/parsavakili ({PROFILE.telegramDisplay})
                    </p>
                  </div>
                </div>
                <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
              </a>

              <a
                href={PROFILE.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/50"
              >
                <div className="flex items-center gap-3">
                  <Instagram className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">Instagram</p>
                    <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      instagram.com/digitalparsa ({PROFILE.instagramDisplay})
                    </p>
                  </div>
                </div>
                <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
              </a>

              <a
                href={PROFILE.github}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-900/50"
              >
                <div className="flex items-center gap-3">
                  <Github className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">GitHub</p>
                    <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {PROFILE.githubDisplay}
                    </p>
                  </div>
                </div>
                <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
              </a>

              <div className="flex items-center gap-3 p-4">
                <MapPin className="h-4 w-4 text-cyan-600 dark:text-[#00E5FF]" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Location</p>
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {PROFILE.location}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Contact Form */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 lg:col-span-7 dark:border-slate-800/90 dark:bg-[#0F1626]">
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              {status === 'success' && (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-[#10B981]" />
                  <span>{feedback}</span>
                </div>
              )}

              {status === 'error' && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <span>{feedback}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="contact-name"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    className="mt-2 w-full rounded-lg border border-slate-300 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700 dark:bg-[#0A0E17] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#00E5FF] dark:focus:ring-[#00E5FF]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contact-email"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Email
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-2 w-full rounded-lg border border-slate-300 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700 dark:bg-[#0A0E17] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#00E5FF] dark:focus:ring-[#00E5FF]/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="contact-message"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Message
                </label>
                <textarea
                  id="contact-message"
                  rows={5}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tell me about your embedded hardware project, team, or role..."
                  className="mt-2 w-full resize-y rounded-lg border border-slate-300 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 focus:border-cyan-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700 dark:bg-[#0A0E17] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-[#00E5FF] dark:focus:ring-[#00E5FF]/20"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  Direct dispatch to {PROFILE.email}
                </p>

                <button
                  type="submit"
                  disabled={status === 'submitting'}
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] dark:bg-[#00E5FF] dark:text-[#0A0E17] dark:hover:bg-cyan-300"
                >
                  <Send className="h-4 w-4" />
                  {status === 'submitting' ? 'Sending...' : 'Send Message'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
};
