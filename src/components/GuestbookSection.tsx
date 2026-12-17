import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, MessageSquarePlus, RefreshCw, Send } from 'lucide-react';
import { usePortfolioI18n } from '../i18n/translations';
import { useGuestbookStore } from '../store/useGuestbookStore';
import {
  GUESTBOOK_LIMITS,
  normalizeGuestbookContact,
} from '../guestbook/guestbookTypes';

interface GuestbookSectionProps {
  /** True when rendered inside the always-dark 3D GuestbookModal. */
  inModal?: boolean;
}

/**
 * Anonymous guestbook. Visitors can post without an account; every message is
 * held for admin approval before it appears in the public list.
 */
export const GuestbookSection: React.FC<GuestbookSectionProps> = ({ inModal = false }) => {
  const { isRtl, siteSettings } = usePortfolioI18n();
  const isFa = isRtl;

  const entries = useGuestbookStore((s) => s.entries);
  const entriesLoaded = useGuestbookStore((s) => s.entriesLoaded);
  const entriesBusy = useGuestbookStore((s) => s.entriesBusy);
  const entriesError = useGuestbookStore((s) => s.entriesError);
  const loadEntries = useGuestbookStore((s) => s.loadEntries);

  const submitEntry = useGuestbookStore((s) => s.submitEntry);
  const submitBusy = useGuestbookStore((s) => s.submitBusy);
  const submitDone = useGuestbookStore((s) => s.submitDone);
  const submitError = useGuestbookStore((s) => s.submitError);
  const resetSubmitState = useGuestbookStore((s) => s.resetSubmitState);

  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  // Honeypot: hidden from humans, irresistible to naive bots.
  const [honeypot, setHoneypot] = useState('');
  const openedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    if (!entriesLoaded) void loadEntries();
  }, [entriesLoaded, loadEntries]);

  const allowPublicLink = siteSettings?.guestbookAllowPublicLink ?? true;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await submitEntry({
      name,
      message,
      contact: allowPublicLink ? contact : '',
      elapsedMs: Date.now() - openedAtRef.current,
      honeypot,
    });
    if (ok) {
      setName('');
      setMessage('');
      setContact('');
      openedAtRef.current = Date.now();
    }
  };

  const approved = (Array.isArray(entries) ? entries : []).slice(0, 50);
  const remaining = Math.max(0, GUESTBOOK_LIMITS.messageMax - message.length);

  const customTitle = (
    (isFa ? siteSettings?.guestbookTitleFa : siteSettings?.guestbookTitleEn) ?? ''
  ).trim();
  const customIntro = (
    (isFa ? siteSettings?.guestbookIntroFa : siteSettings?.guestbookIntroEn) ?? ''
  ).trim();

  const inputClass = inModal
    ? 'w-full rounded-xl border border-white/15 bg-slate-900/80 px-3.5 py-2.5 text-base text-slate-100 outline-none transition-colors placeholder:text-slate-400/75 focus:border-cyan-400 sm:text-sm'
    : 'w-full rounded-xl border border-slate-300/80 bg-white/85 px-3.5 py-2.5 text-base text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-cyan-500 sm:text-sm dark:border-white/15 dark:bg-slate-900/60 dark:text-slate-100 dark:placeholder:text-slate-500';

  const cardSurfaceClass = inModal
    ? 'rounded-2xl border border-white/12 bg-white/[0.04]'
    : 'lg-card-2d rounded-2xl';

  const idSuffix = inModal ? '-modal' : '';

  return (
    <section
      id={inModal ? undefined : 'guestbook'}
      className={
        inModal
          ? 'py-5 sm:py-6'
          : 'border-b border-slate-200/70 py-16 sm:py-20 dark:border-slate-800/70'
      }
    >
      <div className={inModal ? 'px-4 sm:px-6' : 'mx-auto max-w-6xl px-4 sm:px-6 lg:px-8'}>
        <div className="max-w-2xl">
          <p
            className={`typo-ui text-xs font-semibold uppercase tracking-[0.08em] ${
              inModal ? 'text-emerald-400' : 'text-emerald-700 dark:text-[#10B981]'
            }`}
          >
            {isFa ? 'دفتر مهمان' : 'Guestbook'}
          </p>
          <h2
            className={`typo-heading mt-1.5 font-bold tracking-tight ${
              inModal
                ? 'text-xl text-white sm:text-2xl'
                : 'text-2xl text-slate-950 sm:text-4xl dark:text-white'
            }`}
          >
            {customTitle || (isFa ? 'ثبت پیام در دفتر مهمان' : 'Leave a message')}
          </h2>
          <p
            className={`typo-editorial mt-2 text-sm leading-6 ${
              inModal ? 'text-slate-300' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {customIntro ||
              (isFa
                ? 'بدون نیاز به حساب کاربری می‌توانید به‌صورت ناشناس پیام بگذارید. آدرس IP شما ذخیره نمی‌شود و هر پیام پس از تأیید در همین بخش نمایش داده می‌شود.'
                : 'Leave a message anonymously—no account required and your IP address is not stored. Messages appear here once approved.')}
          </p>
        </div>

        <div
          className={`${
            inModal ? 'mt-6' : 'mt-8 sm:mt-10'
          } grid gap-6 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:gap-8`}
        >
          {/* ---------------- form ---------------- */}
          <form
            onSubmit={handleSubmit}
            className={`${cardSurfaceClass} p-4 sm:p-6`}
            noValidate
          >
            {submitDone ? (
              <div
                className={`flex items-start gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-3.5 text-sm ${
                  inModal ? 'text-emerald-300' : 'text-emerald-700 dark:text-emerald-300'
                }`}
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="space-y-2">
                  <p>
                    {isFa
                      ? 'پیام شما ثبت شد و پس از تأیید در همین بخش نمایش داده می‌شود.'
                      : 'Your message was received and will appear here once approved.'}
                  </p>
                  <button
                    type="button"
                    onClick={resetSubmitState}
                    className="min-h-[36px] text-xs font-semibold underline underline-offset-2"
                  >
                    {isFa ? 'ارسال پیام دیگر' : 'Send another message'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="mb-3">
                  <label
                    htmlFor={`guestbook-name${idSuffix}`}
                    className={`mb-1 block text-xs font-medium ${
                      inModal ? 'text-slate-300' : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {isFa ? 'نام یا نام مستعار' : 'Name or nickname'}
                  </label>
                  <input
                    id={`guestbook-name${idSuffix}`}
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={GUESTBOOK_LIMITS.nameMax}
                    autoComplete="off"
                    className={inputClass}
                    placeholder={isFa ? 'مثلاً: یک مهندس کنجکاو' : 'e.g. a curious engineer'}
                  />
                </div>

                <div className="mb-3">
                  <label
                    htmlFor={`guestbook-message${idSuffix}`}
                    className={`mb-1 block text-xs font-medium ${
                      inModal ? 'text-slate-300' : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {isFa ? 'متن پیام' : 'Message'}
                  </label>
                  <textarea
                    id={`guestbook-message${idSuffix}`}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    rows={4}
                    maxLength={GUESTBOOK_LIMITS.messageMax}
                    className={`${inputClass} resize-y`}
                    placeholder={
                      isFa ? 'خوشحال می‌شوم نظر یا پیام شما را بخوانم…' : 'Share a note or feedback…'
                    }
                  />
                  <p className="typo-hud mt-1 text-end font-mono text-[11px] text-slate-400">
                    {remaining}
                  </p>
                </div>

                {allowPublicLink && (
                  <div className="mb-4">
                    <label
                      htmlFor={`guestbook-contact${idSuffix}`}
                      className={`mb-1 block text-xs font-medium ${
                        inModal ? 'text-slate-300' : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {isFa ? 'لینک دلخواه (اختیاری)' : 'Optional link (public)'}
                    </label>
                    <input
                      id={`guestbook-contact${idSuffix}`}
                      type="text"
                      dir="ltr"
                      value={contact}
                      onChange={(e) => setContact(e.target.value)}
                      maxLength={GUESTBOOK_LIMITS.contactMax}
                      autoComplete="off"
                      className={inputClass}
                      placeholder="https://…"
                    />
                    <p className="mt-1 text-[11px] text-slate-400">
                      {isFa
                        ? 'از نوشتن ایمیل یا شماره تماس خودداری کنید؛ این بخش عمومی است.'
                        : 'Do not enter an email or phone number; this field is public.'}
                    </p>
                  </div>
                )}

                {/* Honeypot: visually hidden, never focusable, ignored by screen readers */}
                <div aria-hidden="true" className="absolute h-0 w-0 overflow-hidden opacity-0">
                  <label htmlFor={`guestbook-website${idSuffix}`}>Website</label>
                  <input
                    id={`guestbook-website${idSuffix}`}
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                  />
                </div>

                {submitError && (
                  <p
                    role="alert"
                    className={`mb-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs ${
                      inModal ? 'text-rose-300' : 'text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {submitError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitBusy}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-bold text-[#02040a] transition-colors hover:bg-cyan-300 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {submitBusy
                    ? isFa
                      ? 'در حال ارسال…'
                      : 'Sending…'
                    : isFa
                      ? 'ارسال برای بازبینی'
                      : 'Submit for review'}
                </button>
              </>
            )}
          </form>

          {/* ---------------- approved messages ---------------- */}
          <div>
            <div className="mb-4 flex items-center justify-between gap-2">
              <h3
                className={`typo-heading flex items-center gap-2 text-sm font-semibold ${
                  inModal ? 'text-white' : 'text-slate-900 dark:text-white'
                }`}
              >
                <MessageSquarePlus
                  className={`h-4 w-4 ${
                    inModal ? 'text-cyan-400' : 'text-cyan-600 dark:text-cyan-400'
                  }`}
                  aria-hidden="true"
                />
                {isFa ? 'پیام‌های تأییدشده' : 'Approved messages'}
                {approved.length > 0 && (
                  <span className="typo-hud font-mono text-xs text-slate-400">
                    ({approved.length})
                  </span>
                )}
              </h3>
              {entriesBusy ? (
                <span className="text-xs text-slate-400">
                  {isFa ? 'در حال بارگذاری…' : 'Loading…'}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void loadEntries()}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
                    inModal
                      ? 'border-white/15 bg-white/5 text-slate-300 hover:border-cyan-400/50 hover:text-white'
                      : 'border-slate-300/80 bg-white/70 text-slate-600 hover:border-cyan-500 dark:border-white/15 dark:bg-white/5 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  {isFa ? 'بروزرسانی' : 'Refresh'}
                </button>
              )}
            </div>

            {entriesError && (
              <div
                className={`mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs ${
                  inModal ? 'text-amber-200' : 'text-amber-700 dark:text-amber-300'
                }`}
              >
                <span>{entriesError}</span>
                <button
                  type="button"
                  onClick={() => void loadEntries()}
                  className="font-semibold underline underline-offset-2"
                >
                  {isFa ? 'تلاش مجدد' : 'Retry'}
                </button>
              </div>
            )}

            {!entriesBusy && approved.length === 0 && !entriesError && (
              <div
                className={`${cardSurfaceClass} p-6 text-sm ${
                  inModal ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {isFa
                  ? 'هنوز پیامی ثبت نشده است.'
                  : 'No messages yet.'}
              </div>
            )}

            <ul className="space-y-3">
              {approved.map((entry) => {
                const safeLink = normalizeGuestbookContact(entry.contact);
                const replyText = typeof entry.adminReply === 'string' ? entry.adminReply : '';
                const dateText = formatDate(entry.createdAt, isFa);
                return (
                  <li key={entry.id} className={`${cardSurfaceClass} p-4 sm:p-5`}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p
                        className={`typo-card text-base font-bold ${
                          inModal ? 'text-white' : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {String(entry.name || (isFa ? 'مهمان' : 'Guest'))}
                      </p>
                      {dateText && (
                        <time
                          dateTime={typeof entry.createdAt === 'string' ? entry.createdAt : undefined}
                          className="typo-hud font-mono text-[11px] tabular-nums text-slate-400"
                        >
                          {dateText}
                        </time>
                      )}
                    </div>

                    <p
                      className={`typo-editorial mt-2 whitespace-pre-wrap break-words text-[15px] leading-7 ${
                        inModal ? 'text-slate-200' : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {String(entry.message || '')}
                    </p>

                    {safeLink && (
                      <a
                        href={safeLink}
                        target="_blank"
                        rel="noopener noreferrer nofollow ugc"
                        className={`mt-2 inline-block break-all font-mono text-[11px] underline underline-offset-2 ${
                          inModal ? 'text-cyan-300' : 'text-cyan-700 dark:text-cyan-400'
                        }`}
                      >
                        {safeLink.replace(/^https?:\/\//, '')}
                      </a>
                    )}

                    {replyText && (
                      <div className="mt-3 rounded-e-lg border-s-2 border-emerald-500/60 bg-emerald-500/10 px-3 py-2">
                        <p
                          className={`typo-ui mb-1 text-[11px] font-semibold ${
                            inModal ? 'text-emerald-300' : 'text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {isFa ? 'پاسخ پارسا وکیلی' : 'Reply from Parsa Vakili'}
                        </p>
                        <p
                          className={`typo-editorial whitespace-pre-wrap break-words text-sm leading-6 ${
                            inModal ? 'text-slate-200' : 'text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {replyText}
                        </p>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
};

function formatDate(iso: unknown, isFa: boolean): string {
  if (typeof iso !== 'string' || !iso.trim()) return '';
  try {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return iso.slice(0, 10);
    return parsed.toLocaleDateString(isFa ? 'fa-IR' : 'en-GB', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}
