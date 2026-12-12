import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, MessageSquarePlus, Send, ShieldCheck } from 'lucide-react';
import { usePortfolioI18n } from '../i18n/translations';
import { useGuestbookStore } from '../store/useGuestbookStore';
import { GUESTBOOK_LIMITS } from '../guestbook/guestbookTypes';

const INPUT_CLASS =
  'w-full rounded-lg border border-slate-300/80 bg-white/80 px-3 py-2 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-cyan-500 dark:border-white/15 dark:bg-slate-900/60 dark:text-slate-100 dark:placeholder:text-slate-500';

/**
 * Anonymous guestbook. Visitors can post without an account; every message is
 * held for admin approval before it appears in the public list.
 */
export const GuestbookSection: React.FC = () => {
  const { isRtl } = usePortfolioI18n();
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await submitEntry({
      name,
      message,
      contact,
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

  const approved = entries.slice(0, 50);
  const remaining = GUESTBOOK_LIMITS.messageMax - message.length;

  return (
    <section
      id="guestbook"
      className="border-b border-slate-200/70 py-20 dark:border-slate-800/70"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-emerald-700 dark:text-[#10B981]">
            {isFa ? 'دفتر مهمان‌ها' : 'Guestbook'}
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
            {isFa ? 'پیام تازه بگذار' : 'Leave a message'}
          </h2>
          <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
            {isFa
              ? 'می‌توانی کاملاً ناشناس پیام بنویسی. هیچ حساب کاربری لازم نیست و آدرس IP تو ذخیره نمی‌شود. هر پیام پس از تأیید مدیر سایت در همین صفحه نمایش داده می‌شود.'
              : 'You can write completely anonymously. No account is needed and your IP address is not stored. Messages appear on this page after the site owner approves them.'}
          </p>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
          {/* ---------------- form ---------------- */}
          <form
            onSubmit={handleSubmit}
            className="lg-card-2d rounded-2xl p-6"
            noValidate
          >
            <div className="mb-4 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>
                {isFa
                  ? 'پیام تو قبل از انتشار بازبینی می‌شود.'
                  : 'Your message is reviewed before it is published.'}
              </span>
            </div>

            {submitDone ? (
              <div className="flex items-start gap-2 border border-emerald-500/40 bg-emerald-500/10 px-3 py-3 text-sm text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="space-y-2">
                  <p>
                    {isFa
                      ? 'پیامت ثبت شد. بعد از تأیید مدیر در همین صفحه نمایش داده می‌شود.'
                      : 'Your message was received. It will appear here once approved.'}
                  </p>
                  <button
                    type="button"
                    onClick={resetSubmitState}
                    className="text-xs font-semibold underline underline-offset-2"
                  >
                    {isFa ? 'ارسال پیام دیگر' : 'Send another message'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="mb-3">
                  <label
                    htmlFor="guestbook-name"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    {isFa ? 'نام یا نام مستعار' : 'Name or nickname'}
                  </label>
                  <input
                    id="guestbook-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={GUESTBOOK_LIMITS.nameMax}
                    autoComplete="off"
                    className={INPUT_CLASS}
                    placeholder={isFa ? 'مثلاً: یک مهندس کنجکاو' : 'e.g. a curious engineer'}
                  />
                </div>

                <div className="mb-3">
                  <label
                    htmlFor="guestbook-message"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    {isFa ? 'متن پیام' : 'Message'}
                  </label>
                  <textarea
                    id="guestbook-message"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    rows={5}
                    maxLength={GUESTBOOK_LIMITS.messageMax}
                    className={`${INPUT_CLASS} resize-y`}
                    placeholder={
                      isFa ? 'سلام! خوشحال می‌شوم نظرت را بخوانم…' : 'Hi! I would love to hear from you…'
                    }
                  />
                  <p className="mt-1 text-end font-mono text-[11px] text-slate-400">
                    {remaining}
                  </p>
                </div>

                <div className="mb-4">
                  <label
                    htmlFor="guestbook-contact"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    {isFa ? 'لینک دلخواه (اختیاری)' : 'Optional link (public)'}
                  </label>
                  <input
                    id="guestbook-contact"
                    type="text"
                    dir="ltr"
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    maxLength={GUESTBOOK_LIMITS.contactMax}
                    autoComplete="off"
                    className={INPUT_CLASS}
                    placeholder="https://…"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    {isFa
                      ? 'ایمیل یا شماره ننویس؛ این فیلد عمومی است.'
                      : 'Do not put an email or phone number here — this field is public.'}
                  </p>
                </div>

                {/* Honeypot: visually hidden, never focusable, ignored by screen readers */}
                <div aria-hidden="true" className="absolute h-0 w-0 overflow-hidden opacity-0">
                  <label htmlFor="guestbook-website">Website</label>
                  <input
                    id="guestbook-website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                  />
                </div>

                {submitError && (
                  <p className="mb-3 border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                    {submitError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitBusy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-bold text-[#02040a] transition-colors hover:bg-cyan-300 disabled:opacity-50"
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
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <MessageSquarePlus className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                {isFa ? 'پیام‌های تأییدشده' : 'Approved messages'}
                {approved.length > 0 && (
                  <span className="font-mono text-xs text-slate-400">
                    ({approved.length})
                  </span>
                )}
              </h3>
              {entriesBusy && (
                <span className="text-xs text-slate-400">{isFa ? 'در حال بارگذاری…' : 'Loading…'}</span>
              )}
            </div>

            {entriesError && (
              <p className="mb-3 border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                {entriesError}
              </p>
            )}

            {!entriesBusy && approved.length === 0 && !entriesError && (
              <div className="lg-card-2d rounded-2xl p-6 text-sm text-slate-500 dark:text-slate-400">
                {isFa
                  ? 'هنوز پیام تأییدشده‌ای نیست. اولین نفر باش!'
                  : 'No approved messages yet. Be the first to write one.'}
              </div>
            )}

            <ul className="space-y-3">
              {approved.map((entry) => (
                <li key={entry.id} className="lg-card-2d rounded-2xl p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-base font-bold text-slate-900 dark:text-white">
                      {entry.name}
                    </p>
                    <time
                      dateTime={entry.createdAt}
                      className="font-mono text-[11px] tabular-nums text-slate-400"
                    >
                      {formatDate(entry.createdAt, isFa)}
                    </time>
                  </div>

                  <p className="mt-2 whitespace-pre-wrap break-words text-[15px] leading-7 text-slate-700 dark:text-slate-200">
                    {entry.message}
                  </p>

                  {entry.contact && (
                    <a
                      href={entry.contact}
                      target="_blank"
                      rel="noopener noreferrer nofollow ugc"
                      className="mt-2 inline-block break-all font-mono text-[11px] text-cyan-700 underline underline-offset-2 dark:text-cyan-400"
                    >
                      {entry.contact.replace(/^https?:\/\//, '')}
                    </a>
                  )}

                  {entry.adminReply && (
                    <div className="mt-3 border-s-2 border-emerald-500/60 bg-emerald-500/5 px-3 py-2">
                      <p className="mb-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        {isFa ? 'پاسخ مدیر سایت' : 'Reply from the site owner'}
                      </p>
                      <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-700 dark:text-slate-200">
                        {entry.adminReply}
                      </p>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
};

function formatDate(iso: string, isFa: boolean): string {
  try {
    return new Date(iso).toLocaleDateString(isFa ? 'fa-IR' : 'en-GB', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}
