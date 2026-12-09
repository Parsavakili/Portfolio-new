import React, { useId, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Mail,
  RotateCcw,
  Send,
} from 'lucide-react';
import { usePortfolioI18n } from '../i18n/translations';
import {
  CONTACT_INQUIRY_TYPES,
  CONTACT_LIMITS,
  INQUIRY_TYPE_META,
  type ContactDraft,
  type ContactInquiryType,
} from '../contact/contactTypes';
import {
  validateContactDraft,
  type ContactValidationErrors,
} from '../contact/contactLogic';

interface ContactInquiryFormProps {
  variant: '2d' | '3d';
}

interface SubmitSuccessState {
  referenceCode: string;
  email: string;
  autoReplyEmailSent: boolean;
  adminEmailSent: boolean;
}

const INITIAL_DRAFT: ContactDraft = {
  inquiryType: 'project',
  name: '',
  email: '',
  phoneOrTelegram: '',
  subject: '',
  message: '',
  budget: '',
  timeline: '',
  website: '',
};

export const ContactInquiryForm: React.FC<ContactInquiryFormProps> = ({
  variant,
}) => {
  const { language, isRtl } = usePortfolioI18n();
  const isFa = language === 'fa';
  const uid = useId();

  const [draft, setDraft] = useState<ContactDraft>(INITIAL_DRAFT);
  const [fieldErrors, setFieldErrors] = useState<ContactValidationErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<SubmitSuccessState | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const is3D = variant === '3d';
  const showProjectFields = INQUIRY_TYPE_META[draft.inquiryType].showProjectFields;

  const updateField = <K extends keyof ContactDraft>(
    key: K,
    value: ContactDraft[K]
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    if (key in fieldErrors) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key as keyof ContactValidationErrors];
        return next;
      });
    }
    if (serverError) setServerError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    const checked = validateContactDraft(draft, isFa);
    if (!checked.ok) {
      setFieldErrors(checked.errors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const resp = await fetch('/api/contact/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...checked.sanitized,
          language,
          source: variant,
        }),
      });
      const data = (await resp.json().catch(() => null)) as
        | {
            ok?: boolean;
            referenceCode?: string;
            adminEmailSent?: boolean;
            autoReplyEmailSent?: boolean;
            error?: string;
          }
        | null;

      if (resp.status === 429) {
        setServerError(
          isFa
            ? 'تعداد پیام‌های ارسالی بیش از حد مجاز است. لطفاً چند دقیقه بعد دوباره تلاش کنید.'
            : data?.error || 'Too many messages sent. Please wait a few minutes.'
        );
        setSubmitting(false);
        return;
      }

      if (!resp.ok || !data?.ok || !data.referenceCode) {
        setServerError(
          data?.error ||
            (isFa
              ? 'ارسال پیام با خطا مواجه شد. لطفاً دوباره تلاش کنید.'
              : 'Could not send your message right now. Please try again.')
        );
        setSubmitting(false);
        return;
      }

      setSuccess({
        referenceCode: data.referenceCode,
        email: checked.sanitized.email,
        autoReplyEmailSent: Boolean(data.autoReplyEmailSent),
        adminEmailSent: Boolean(data.adminEmailSent),
      });
      setSubmitting(false);
    } catch {
      setServerError(
        isFa
          ? 'خطا در برقراری ارتباط با سرور. لطفاً اتصال اینترنت را بررسی کنید.'
          : 'Could not reach the server. Please check your connection.'
      );
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setDraft(INITIAL_DRAFT);
    setFieldErrors({});
    setServerError(null);
    setSuccess(null);
    setCopiedCode(false);
  };

  const handleCopyRef = async () => {
    if (!success) return;
    try {
      await navigator.clipboard.writeText(success.referenceCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const inputBase = is3D
    ? 'w-full border border-slate-700/90 bg-[#050a17] px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 transition-colors focus:border-cyan-400 focus:outline-none'
    : 'w-full rounded-xl border border-slate-300/80 bg-white/80 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400';

  const labelBase = is3D
    ? 'mb-1 block font-mono text-[10px] font-medium text-slate-300'
    : 'mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200';

  const errorTextClass = is3D
    ? 'mt-1 text-[10px] text-rose-400'
    : 'mt-1 text-xs text-rose-600 dark:text-rose-400';

  if (success) {
    return (
      <div
        data-testid={`contact-form-success-${variant}`}
        className={
          is3D
            ? 'space-y-3 border border-emerald-500/40 bg-[#07131e] p-4'
            : 'lg-card-2d rounded-2xl p-6 sm:p-7'
        }
      >
        <div className="flex items-start gap-3">
          <CheckCircle2
            className={`mt-0.5 shrink-0 ${
              is3D
                ? 'h-5 w-5 text-emerald-400'
                : 'h-6 w-6 text-emerald-600 dark:text-[#10B981]'
            }`}
          />
          <div className="min-w-0 flex-1 space-y-2">
            <h3
              className={
                is3D
                  ? 'text-sm font-bold text-white'
                  : 'text-lg font-bold text-slate-950 dark:text-white'
              }
            >
              {isFa
                ? 'پیام شما با موفقیت ثبت شد'
                : 'Your message has been received'}
            </h3>
            <p
              className={
                is3D
                  ? 'text-xs leading-relaxed text-slate-300'
                  : 'text-sm leading-relaxed text-slate-600 dark:text-slate-300'
              }
            >
              {isFa
                ? 'درخواست شما در صندوق پیام ذخیره شد و در کوتاه‌ترین زمان به ایمیل شما پاسخ داده خواهد شد.'
                : 'Your inquiry has been logged in our inbox and we will reply to your email shortly.'}
            </p>

            <div
              className={
                is3D
                  ? 'flex flex-wrap items-center justify-between gap-2 border border-slate-700/80 bg-[#040914] px-3 py-2'
                  : 'flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/90 px-4 py-3 dark:border-white/12 dark:bg-slate-950/60'
              }
            >
              <div>
                <p
                  className={
                    is3D
                      ? 'font-mono text-[10px] text-slate-400'
                      : 'text-[11px] font-medium text-slate-500 dark:text-slate-400'
                  }
                >
                  {isFa ? 'کد پیگیری پیام' : 'Message Reference Code'}
                </p>
                <p
                  dir="ltr"
                  data-testid={`contact-ref-code-${variant}`}
                  className={
                    is3D
                      ? 'font-mono text-sm font-bold tabular-nums text-emerald-300'
                      : 'font-mono text-base font-bold tabular-nums text-cyan-700 dark:text-cyan-300'
                  }
                >
                  {success.referenceCode}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyRef}
                className={
                  is3D
                    ? 'inline-flex items-center gap-1 border border-slate-700 px-2.5 py-1 font-mono text-[10px] text-slate-200 hover:border-cyan-400 hover:text-cyan-300'
                    : 'inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-cyan-500 hover:text-cyan-700 dark:border-white/15 dark:bg-white/5 dark:text-slate-200 dark:hover:border-cyan-400'
                }
              >
                {copiedCode ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    <span>{isFa ? 'کپی شد' : 'Copied'}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>{isFa ? 'کپی کد' : 'Copy Code'}</span>
                  </>
                )}
              </button>
            </div>

            <div
              className={`flex items-center gap-2 ${
                is3D
                  ? 'text-[11px] text-slate-300'
                  : 'text-xs text-slate-600 dark:text-slate-400'
              }`}
            >
              <Mail className="h-3.5 w-3.5 shrink-0 text-cyan-500" />
              <span>
                {success.autoReplyEmailSent
                  ? isFa
                    ? `ایمیل تأیید دریافت به نشانی ${success.email} ارسال شد.`
                    : `A confirmation email was sent to ${success.email}.`
                  : isFa
                    ? `ایمیل پاسخ به نشانی ${success.email} ارسال خواهد شد.`
                    : `Replies will be sent to ${success.email}.`}
              </span>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={handleReset}
                className={
                  is3D
                    ? 'inline-flex items-center gap-1.5 border border-cyan-500/50 bg-cyan-500/10 px-3 py-1.5 font-mono text-[11px] font-semibold text-cyan-300 transition-colors hover:bg-cyan-500/20'
                    : 'inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-cyan-500 hover:text-cyan-700 dark:border-white/15 dark:bg-white/5 dark:text-slate-100 dark:hover:border-cyan-400'
                }
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{isFa ? 'ارسال پیام جدید' : 'Send Another Message'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      data-testid={`contact-inquiry-form-${variant}`}
      className={
        is3D
          ? 'space-y-3 border border-slate-800 bg-[#070d1d] p-3.5'
          : 'lg-card-2d rounded-2xl p-6 sm:p-7'
      }
    >
      {!is3D && (
        <div className="mb-5 border-b border-slate-200/70 pb-4 dark:border-white/10">
          <h3 className="text-lg font-bold tracking-tight text-slate-950 dark:text-white">
            {isFa ? 'ارسال پیام و درخواست پروژه' : 'Send a Message or Project Inquiry'}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {isFa
              ? 'فرم زیر را پر کنید تا پیام شما مستقیم ثبت شود و ایمیل تأیید با کد پیگیری برایتان ارسال گردد.'
              : 'Fill out the form below to submit your inquiry directly and receive an instant confirmation email.'}
          </p>
        </div>
      )}

      {/* Inquiry Type Segmented Selector */}
      <div>
        <span className={labelBase}>
          {isFa ? 'نوع درخواست' : 'Inquiry Type'}
        </span>
        <div
          role="radiogroup"
          aria-label={isFa ? 'نوع درخواست' : 'Inquiry Type'}
          className={
            is3D
              ? 'flex flex-wrap gap-1'
              : 'flex flex-wrap gap-1.5 rounded-xl bg-slate-100/90 p-1 dark:bg-slate-950/70'
          }
        >
          {CONTACT_INQUIRY_TYPES.map((type: ContactInquiryType) => {
            const active = draft.inquiryType === type;
            const meta = INQUIRY_TYPE_META[type];
            const label = is3D
              ? isFa
                ? meta.shortFa
                : meta.shortEn
              : isFa
                ? meta.fa
                : meta.en;
            return (
              <button
                key={type}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => updateField('inquiryType', type)}
                className={
                  is3D
                    ? `whitespace-nowrap border px-2 py-1 font-mono text-[10px] font-medium transition-colors ${
                        active
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                          : 'border-slate-800 bg-[#050a17] text-slate-400 hover:border-slate-600 hover:text-slate-200'
                      }`
                    : `whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-white text-slate-950 shadow-sm dark:bg-cyan-500/20 dark:text-cyan-200'
                          : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-200'
                      }`
                }
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Honeypot field — invisible to humans, traps automated spam */}
      <div aria-hidden="true" className="hidden">
        <label htmlFor={`${uid}-website`}>Website</label>
        <input
          id={`${uid}-website`}
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={draft.website ?? ''}
          onChange={(e) => updateField('website', e.target.value)}
        />
      </div>

      {/* Name + Email */}
      <div className={is3D ? 'space-y-2.5' : 'mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2'}>
        <div>
          <label htmlFor={`${uid}-name`} className={labelBase}>
            {isFa ? 'نام و نام خانوادگی *' : 'Full Name *'}
          </label>
          <input
            id={`${uid}-name`}
            type="text"
            required
            maxLength={CONTACT_LIMITS.nameMax}
            value={draft.name}
            onChange={(e) => updateField('name', e.target.value)}
            placeholder={isFa ? 'مثلاً: علی رضایی' : 'e.g., Alex Morgan'}
            aria-invalid={Boolean(fieldErrors.name)}
            className={inputBase}
          />
          {fieldErrors.name && (
            <p className={errorTextClass} role="alert">
              {fieldErrors.name}
            </p>
          )}
        </div>

        <div>
          <label htmlFor={`${uid}-email`} className={labelBase}>
            {isFa ? 'آدرس ایمیل *' : 'Email Address *'}
          </label>
          <input
            id={`${uid}-email`}
            type="email"
            dir="ltr"
            required
            maxLength={CONTACT_LIMITS.emailMax}
            value={draft.email}
            onChange={(e) => updateField('email', e.target.value)}
            placeholder="you@example.com"
            aria-invalid={Boolean(fieldErrors.email)}
            className={inputBase}
          />
          {fieldErrors.email && (
            <p className={errorTextClass} role="alert">
              {fieldErrors.email}
            </p>
          )}
        </div>
      </div>

      {/* Subject + Optional Phone/Telegram */}
      <div className={is3D ? 'space-y-2.5' : 'mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2'}>
        <div>
          <label htmlFor={`${uid}-subject`} className={labelBase}>
            {isFa ? 'موضوع پیام *' : 'Subject *'}
          </label>
          <input
            id={`${uid}-subject`}
            type="text"
            required
            maxLength={CONTACT_LIMITS.subjectMax}
            value={draft.subject}
            onChange={(e) => updateField('subject', e.target.value)}
            placeholder={
              isFa
                ? 'مثلاً: طراحی برد STM32 یا همکاری پروژه'
                : 'e.g., Custom STM32 PCB or Firmware'
            }
            aria-invalid={Boolean(fieldErrors.subject)}
            className={inputBase}
          />
          {fieldErrors.subject && (
            <p className={errorTextClass} role="alert">
              {fieldErrors.subject}
            </p>
          )}
        </div>

        <div>
          <label htmlFor={`${uid}-phone`} className={labelBase}>
            {isFa ? 'تلفن یا آیدی تلگرام (اختیاری)' : 'Phone or Telegram (Optional)'}
          </label>
          <input
            id={`${uid}-phone`}
            type="text"
            dir="ltr"
            maxLength={CONTACT_LIMITS.phoneMax}
            value={draft.phoneOrTelegram}
            onChange={(e) => updateField('phoneOrTelegram', e.target.value)}
            placeholder={isFa ? '@username یا 0912...' : '@username or +1...'}
            className={inputBase}
          />
        </div>
      </div>

      {/* Conditional Project / Consultation Details */}
      {showProjectFields && (
        <div className={is3D ? 'grid grid-cols-2 gap-2' : 'mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2'}>
          <div>
            <label htmlFor={`${uid}-budget`} className={labelBase}>
              {isFa ? 'بودجه تخمینی (اختیاری)' : 'Estimated Budget (Optional)'}
            </label>
            <input
              id={`${uid}-budget`}
              type="text"
              maxLength={CONTACT_LIMITS.budgetMax}
              value={draft.budget}
              onChange={(e) => updateField('budget', e.target.value)}
              placeholder={isFa ? 'مثلاً: ۱۵ تا ۳۰ میلیون تومان' : 'e.g., $500 – $2,000'}
              className={inputBase}
            />
          </div>
          <div>
            <label htmlFor={`${uid}-timeline`} className={labelBase}>
              {isFa ? 'زمان‌بندی مورد نظر (اختیاری)' : 'Target Timeline (Optional)'}
            </label>
            <input
              id={`${uid}-timeline`}
              type="text"
              maxLength={CONTACT_LIMITS.timelineMax}
              value={draft.timeline}
              onChange={(e) => updateField('timeline', e.target.value)}
              placeholder={isFa ? 'مثلاً: ۳ تا ۴ هفته' : 'e.g., 3–4 weeks'}
              className={inputBase}
            />
          </div>
        </div>
      )}

      {/* Message Body */}
      <div className={is3D ? '' : 'mt-4'}>
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={`${uid}-message`} className={labelBase}>
            {isFa ? 'شرح پیام یا جزئیات پروژه *' : 'Message / Project Details *'}
          </label>
          <span
            dir="ltr"
            className={`font-mono text-[10px] tabular-nums ${
              is3D ? 'text-slate-500' : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {draft.message.length}/{CONTACT_LIMITS.messageMax}
          </span>
        </div>
        <textarea
          id={`${uid}-message`}
          required
          rows={is3D ? 3 : 4}
          maxLength={CONTACT_LIMITS.messageMax}
          value={draft.message}
          onChange={(e) => updateField('message', e.target.value)}
          placeholder={
            isFa
              ? 'توضیحات فنی، اهداف پروژه یا سؤال خود را بنویسید...'
              : 'Describe your technical goals, hardware/software scope, or question...'
          }
          aria-invalid={Boolean(fieldErrors.message)}
          className={`${inputBase} resize-y`}
        />
        {fieldErrors.message && (
          <p className={errorTextClass} role="alert">
            {fieldErrors.message}
          </p>
        )}
      </div>

      {/* Server Error Alert */}
      {serverError && (
        <div
          role="alert"
          className={
            is3D
              ? 'flex items-start gap-2 border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-300'
              : 'mt-4 flex items-start gap-2 rounded-xl border border-rose-300/80 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300'
          }
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      {/* Submit Action */}
      <div className={is3D ? 'pt-1' : 'mt-5 flex flex-wrap items-center justify-between gap-3'}>
        {!is3D && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isFa
              ? 'پاسخ مستقیم به ایمیل شما ارسال می‌شود.'
              : 'Replies are delivered directly to your email.'}
          </p>
        )}
        <button
          type="submit"
          disabled={submitting}
          data-testid={`contact-submit-btn-${variant}`}
          className={
            is3D
              ? 'inline-flex w-full items-center justify-center gap-1.5 bg-cyan-500 px-3.5 py-2 font-mono text-[11px] font-semibold text-[#02040a] transition-colors hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60'
              : 'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-cyan-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-cyan-500 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400'
          }
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{isFa ? 'در حال ارسال...' : 'Sending...'}</span>
            </>
          ) : (
            <>
              <Send className={`h-4 w-4 ${isRtl ? '-scale-x-100' : ''}`} />
              <span>{isFa ? 'ارسال پیام' : 'Send Message'}</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
};
