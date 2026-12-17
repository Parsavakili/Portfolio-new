import React from 'react';
import { AlertCircle, Mail, Server, Trash2 } from 'lucide-react';
import { MailDiagnosticsBox } from './MailDiagnosticsBox';
import {
  ALERTS_INPUT_CLASS,
  channelDisplayName,
  type EmailPrimaryProvider,
  type SmtpSecureMode,
} from './storeAlertsTypes';
import type { StoreAlertsController } from './useStoreAlertsController';

interface EmailEngineConfigSectionProps {
  isFa: boolean;
  ctrl: StoreAlertsController;
}

export const EmailEngineConfigSection: React.FC<
  EmailEngineConfigSectionProps
> = ({ isFa, ctrl }) => {
  const { notifyStatus } = ctrl;

  return (
    <div className="space-y-4 border border-slate-800/80 bg-[#090F1E]/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-white">
          <Mail className="h-3.5 w-3.5 text-emerald-400" />
          <span>
            {isFa
              ? '۳. ارسال ایمیل خرید و فاکتور به مشتری و ادمین (جیمیل / SMTP / Resend)'
              : '3. Customer & Admin Email Engine (Gmail / Custom SMTP / Resend)'}
          </span>
        </div>
        {notifyStatus?.providerOrder && (
          <span className="font-mono text-[11px] text-slate-400">
            {isFa ? 'ترتیب ارسال:' : 'Fallback order:'}{' '}
            {notifyStatus.providerOrder
              .map((p) => channelDisplayName(p, isFa))
              .join(' → ')}
          </span>
        )}
      </div>

      <p className="text-[11px] leading-relaxed text-slate-400">
        {isFa
          ? 'ایمیل‌های دوزبانه (فارسی + انگلیسی) در تمام مراحل خرید (ثبت سفارش، ثبت رسید، تأیید و فاکتور رسمی، تغییر وضعیت ارسال و پاسخ ادمین) برای خریدار ارسال می‌شوند. در صورت خطا در سرویس اصلی، سیستم به‌طور خودکار سراغ سرویس پشتیبان می‌رود.'
          : 'Bilingual (Persian + English) emails are sent to customers at every stage (order placed, payment receipt, verified invoice, shipping updates, admin replies). If the primary provider rejects or fails, the server automatically falls back to the next configured provider.'}
      </p>

      {/* Primary Email Provider Selector */}
      <div className="space-y-1.5 border border-slate-800 bg-[#050914] p-2.5">
        <p className="text-[11px] font-semibold text-slate-200">
          {isFa ? 'سرویس اصلی ارسال ایمیل:' : 'Primary Email Provider:'}
        </p>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {(
            [
              {
                id: 'gmail',
                labelFa: 'جیمیل شخصی (پیشنهادی)',
                labelEn: 'Gmail (Recommended)',
              },
              {
                id: 'smtp',
                labelFa: 'SMTP اختصاصی',
                labelEn: 'Custom SMTP',
              },
              {
                id: 'resend',
                labelFa: 'Resend API',
                labelEn: 'Resend API',
              },
              {
                id: 'auto',
                labelFa: 'خودکار (جیمیل ← SMTP)',
                labelEn: 'Auto (Gmail → SMTP)',
              },
            ] as Array<{
              id: EmailPrimaryProvider;
              labelFa: string;
              labelEn: string;
            }>
          ).map((opt) => {
            const active = ctrl.emailPrimaryProvider === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`admin-email-primary-${opt.id}`}
                onClick={() => ctrl.setEmailPrimaryProvider(opt.id)}
                className={`whitespace-nowrap border px-2.5 py-1.5 text-center text-[11px] font-semibold transition-colors ${
                  active
                    ? 'border-cyan-500 bg-cyan-500/15 text-cyan-300'
                    : 'border-slate-800 bg-[#090F1E] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                {isFa ? opt.labelFa : opt.labelEn}
              </button>
            );
          })}
        </div>
      </div>

      {/* Diagnostic Alerts for Misconfigurations */}
      {(notifyStatus?.decryptionWarnings?.gmail ||
        notifyStatus?.decryptionWarnings?.smtp ||
        notifyStatus?.decryptionWarnings?.resend) && (
        <div
          data-testid="admin-decrypt-warning"
          className="flex items-start gap-2 border border-amber-500/50 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <span>
            {isFa
              ? 'هشدار امنیتی رمز ذخیره‌شده: رمز عبور ذخیره‌شده ایمیل قابل رمزگشایی نیست (معمولاً پس از تغییر کلید محیطی سرور رخ می‌دهد). لطفاً رمز App Password جیمیل یا رمز SMTP را یک‌بار دیگر وارد و ذخیره کنید.'
              : 'Stored email credential could not be decrypted (usually after a server key change). Re-enter your Gmail App Password or SMTP password below and click Save.'}
          </span>
        </div>
      )}

      {(notifyStatus?.smtpResendHost ||
        notifyStatus?.smtpWebmailFromMismatch ||
        notifyStatus?.smtpMissingPassword) && (
        <div
          data-testid="admin-smtp-config-warning"
          className="flex flex-wrap items-start justify-between gap-2 border border-amber-500/50 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-200"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div className="space-y-1">
              {notifyStatus?.smtpResendHost && (
                <p>
                  {isFa
                    ? 'هاست SMTP شما روی smtp.resend.com تنظیم شده است؛ بدون دامنه تأییدشده، Resend فقط به ایمیل ادمین ارسال می‌کند و ایمیل مشتریان را رد می‌کند.'
                    : 'Your Custom SMTP points to smtp.resend.com, which blocks external customer recipients unless your domain is verified.'}
                </p>
              )}
              {notifyStatus?.smtpWebmailFromMismatch && (
                <p>
                  {isFa
                    ? 'ایمیل فرستنده (From Email) در SMTP اختصاصی از دامنه عمومی (مثل gmail/yahoo) است که روی سرور SMTP غیرجیمیل باعث رد شدن ایمیل مشتریان (Relay/SPF) می‌شود.'
                    : 'Your Custom SMTP From Email uses a consumer webmail domain on a non-Gmail SMTP host, which causes external customer rejections.'}
                </p>
              )}
              {notifyStatus?.smtpMissingPassword && (
                <p>
                  {isFa
                    ? 'آدرس سرور SMTP ثبت شده ولی رمز عبور SMTP ذخیره نشده است.'
                    : 'Custom SMTP host is set, but no SMTP password is saved.'}
                </p>
              )}
            </div>
          </div>
          {!notifyStatus?.envOverrides?.smtp && (
            <button
              type="button"
              disabled={ctrl.alertsBusy}
              onClick={() => void ctrl.handleClearSmtpConfig()}
              className="inline-flex h-7 items-center gap-1 whitespace-nowrap border border-amber-400/50 bg-amber-400/15 px-2.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-400/25 disabled:opacity-50"
            >
              <Trash2 className="h-3 w-3" />
              <span>
                {isFa ? 'پاک‌سازی SMTP و سوییچ به جیمیل' : 'Clear SMTP & Use Gmail'}
              </span>
            </button>
          )}
        </div>
      )}

      {notifyStatus?.resendSandboxOnly && (
        <div
          data-testid="admin-resend-sandbox-warning"
          className="flex items-start gap-2 border border-amber-500/50 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <span>
            {isFa
              ? 'هشدار: اکنون فقط Resend در حالت تستی (onboarding@resend.dev) فعال است و فقط به ایمیل ادمین می‌فرستد. برای ارسال قطعی ایمیل خرید و فاکتور به مشتریان، «روش ۱: جیمیل شخصی با App Password» را در زیر تنظیم و ذخیره کنید.'
              : 'Warning: Only Resend sandbox mode (onboarding@resend.dev) is active, which blocks customer emails. Configure Option 1 (Personal Gmail App Password) below.'}
          </span>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-300">
            {isFa
              ? 'ایمیل دریافت‌کننده هشدارهای ادمین'
              : 'Admin Alert Recipient Email'}
          </label>
          <input
            aria-label={
              isFa
                ? 'ایمیل دریافت‌کننده هشدارهای ادمین'
                : 'Admin alert recipient email'
            }
            type="email"
            dir="ltr"
            data-testid="admin-notify-email-input"
            placeholder="parsa.vakili84@gmail.com"
            value={ctrl.notifyEmail}
            onChange={(e) => ctrl.setNotifyEmail(e.target.value)}
            className={ALERTS_INPUT_CLASS}
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-300">
            {isFa
              ? 'نام نمایشی فرستنده (From Name)'
              : 'Sender Display Name (From Name)'}
          </label>
          <input
            aria-label={
              isFa ? 'نام نمایشی فرستنده ایمیل' : 'Email sender display name'
            }
            type="text"
            data-testid="admin-smtp-from-name-input"
            placeholder="Parsa Vakili Store"
            value={ctrl.smtpFromName}
            onChange={(e) => ctrl.setSmtpFromName(e.target.value)}
            className={ALERTS_INPUT_CLASS}
          />
        </div>
      </div>

      {/* 3A: Personal Gmail with 16-char App Password (Option 1 — Recommended) */}
      <div className="space-y-3 border-t border-slate-800 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-bold text-emerald-300">
            {isFa
              ? 'روش ۱: جیمیل شخصی با رمز ۱۶ رقمی App Password (پیشنهادی — مطمئن‌ترین ارسال به مشتریان)'
              : 'Option 1: Personal Gmail with 16-Char App Password (Recommended — Reliable Customer Delivery)'}
          </p>
          {notifyStatus?.gmailConfigured &&
            !notifyStatus?.envOverrides?.gmail && (
              <button
                type="button"
                onClick={() => void ctrl.handleClearSecret('gmail')}
                className="text-[11px] text-rose-400 hover:underline"
              >
                {isFa ? 'حذف رمز جیمیل' : 'Clear Gmail App Password'}
              </button>
            )}
        </div>

        <div className="space-y-1 border border-slate-800/90 bg-[#050914] px-3 py-2 text-[11px] leading-relaxed text-slate-400">
          {isFa ? (
            <>
              <p className="font-semibold text-slate-200">
                راهنمای سریع ساخت App Password جیمیل (۱ دقیقه):
              </p>
              <p>
                ۱) در حساب گوگل{' '}
                <span className="font-mono text-cyan-400" dir="ltr">
                  myaccount.google.com/security
                </span>{' '}
                تایید دومرحله‌ای (2-Step Verification) را روشن کنید.
              </p>
              <p>
                ۲) وارد بخش{' '}
                <span className="font-mono text-cyan-400" dir="ltr">
                  myaccount.google.com/apppasswords
                </span>{' '}
                شوید، نام دلخواه (مثلاً Store) بنویسید و رمز ۱۶ حرفی ساخته‌شده
                را کپی و اینجا وارد کنید (فاصله‌ها خودکار حذف می‌شوند — رمز اصلی
                جیمیل را وارد نکنید).
              </p>
            </>
          ) : (
            <>
              <p className="font-semibold text-slate-200">
                Quick Gmail App Password Setup (1 minute):
              </p>
              <p>
                1) Enable 2-Step Verification in{' '}
                <span className="font-mono text-cyan-400">
                  myaccount.google.com/security
                </span>
                .
              </p>
              <p>
                2) Open{' '}
                <span className="font-mono text-cyan-400">
                  myaccount.google.com/apppasswords
                </span>
                , generate a 16-character App Password, and paste it below
                (spaces are stripped automatically; never use your main Google
                password).
              </p>
            </>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] text-slate-300">
              {isFa ? 'آدرس جیمیل فرستنده' : 'Gmail Address'}
            </label>
            <input
              aria-label={isFa ? 'نشانی جیمیل فرستنده' : 'Sender Gmail address'}
              type="email"
              dir="ltr"
              data-testid="admin-gmail-user-input"
              placeholder="parsa.vakili84@gmail.com"
              value={ctrl.gmailUser}
              onChange={(e) => ctrl.setGmailUser(e.target.value)}
              className={ALERTS_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-300">
              {isFa ? 'رمز ۱۶ کاراکتری App Password' : '16-Character App Password'}
            </label>
            <input
              aria-label={isFa ? 'رمز برنامه جیمیل' : 'Gmail app password'}
              type="password"
              dir="ltr"
              autoComplete="new-password"
              data-testid="admin-gmail-pass-input"
              placeholder={
                notifyStatus?.gmailConfigured
                  ? isFa
                    ? '•••••••••••• (ذخیره شده — برای تغییر وارد کنید)'
                    : '•••••••••••• (stored — enter to replace)'
                  : 'xxxx xxxx xxxx xxxx'
              }
              value={ctrl.gmailAppPassword}
              onChange={(e) => ctrl.setGmailAppPassword(e.target.value)}
              className={`${ALERTS_INPUT_CLASS} font-mono`}
            />
          </div>
        </div>
      </div>

      {/* LIVE DIAGNOSTICS & CUSTOMER TEST EMAIL TOOL */}
      <MailDiagnosticsBox isFa={isFa} ctrl={ctrl} />

      {/* 3B: Custom SMTP Server (Option 2 — Optional / Advanced) */}
      <div className="space-y-3 border-t border-slate-800 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
            <Server className="h-3.5 w-3.5 text-cyan-400" />
            <span>
              {isFa
                ? 'روش ۲: سرور SMTP اختصاصی (اختیاری — دامنه شخصی، Mailgun، Brevo، Zoho، cPanel)'
                : 'Option 2: Custom SMTP Server (Optional — Domain Mail, Mailgun, Brevo, Zoho, cPanel)'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {(ctrl.smtpHost || ctrl.smtpUser || notifyStatus?.smtpHasPassword) &&
              !notifyStatus?.envOverrides?.smtp && (
                <button
                  type="button"
                  disabled={ctrl.alertsBusy}
                  data-testid="admin-clear-smtp-config-btn"
                  onClick={() => void ctrl.handleClearSmtpConfig()}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300 hover:underline disabled:opacity-50"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>
                    {isFa
                      ? 'پاک‌سازی و غیرفعال‌کردن SMTP اختصاصی'
                      : 'Clear & Disable Custom SMTP'}
                  </span>
                </button>
              )}
            {notifyStatus?.smtpHasPassword && !notifyStatus?.envOverrides?.smtp && (
              <button
                type="button"
                onClick={() => void ctrl.handleClearSecret('smtp')}
                className="text-[11px] text-rose-400 hover:underline"
              >
                {isFa ? 'حذف رمز SMTP' : 'Clear Password'}
              </button>
            )}
          </div>
        </div>

        {notifyStatus?.envOverrides?.smtp && (
          <p className="border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1.5 font-mono text-[11px] text-cyan-300">
            {isFa
              ? 'متغیرهای محیطی سرور (SMTP_HOST و ...) فعال هستند و بر مقادیر پنل اولویت دارند.'
              : 'Server environment variables (SMTP_HOST, etc.) are active and override panel values.'}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-6">
            <label className="mb-1 block text-[11px] text-slate-300">
              {isFa ? 'آدرس سرور (SMTP Host)' : 'SMTP Host'}
            </label>
            <input
              aria-label={isFa ? 'نام میزبان سرور SMTP' : 'SMTP server host'}
              type="text"
              dir="ltr"
              data-testid="admin-smtp-host-input"
              placeholder="smtp.yourdomain.com"
              value={ctrl.smtpHost}
              onChange={(e) => ctrl.setSmtpHost(e.target.value)}
              className={`${ALERTS_INPUT_CLASS} font-mono`}
            />
          </div>

          <div className="sm:col-span-3">
            <div className="mb-1 flex items-center justify-between gap-1">
              <label className="text-[11px] text-slate-300">
                {isFa ? 'پورت (Port)' : 'Port'}
              </label>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => {
                    ctrl.setSmtpPort('465');
                    ctrl.setSmtpSecure('ssl');
                  }}
                  className="border border-slate-700 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 hover:border-cyan-500 hover:text-cyan-300"
                >
                  465
                </button>
                <button
                  type="button"
                  onClick={() => {
                    ctrl.setSmtpPort('587');
                    ctrl.setSmtpSecure('starttls');
                  }}
                  className="border border-slate-700 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 hover:border-cyan-500 hover:text-cyan-300"
                >
                  587
                </button>
              </div>
            </div>
            <input
              aria-label={isFa ? 'درگاه سرور SMTP' : 'SMTP server port'}
              type="number"
              dir="ltr"
              min={1}
              max={65535}
              data-testid="admin-smtp-port-input"
              value={ctrl.smtpPort}
              onChange={(e) => ctrl.setSmtpPort(e.target.value)}
              className={`${ALERTS_INPUT_CLASS} font-mono tabular-nums`}
            />
          </div>

          <div className="sm:col-span-3">
            <label className="mb-1 block text-[11px] text-slate-300">
              {isFa ? 'امنیت اتصال (TLS)' : 'Encryption'}
            </label>
            <select
              aria-label={
                isFa ? 'روش رمزنگاری اتصال SMTP' : 'SMTP connection encryption'
              }
              data-testid="admin-smtp-secure-select"
              value={ctrl.smtpSecure}
              onChange={(e) =>
                ctrl.setSmtpSecure(e.target.value as SmtpSecureMode)
              }
              className="lg-select w-full py-2 text-sm"
            >
              <option value="auto">
                {isFa ? 'خودکار (Auto)' : 'Auto (465 SSL / 587 TLS)'}
              </option>
              <option value="ssl">SSL / TLS (465)</option>
              <option value="starttls">STARTTLS (587)</option>
            </select>
          </div>

          <div className="sm:col-span-4">
            <label className="mb-1 block text-[11px] text-slate-300">
              {isFa ? 'نام کاربری SMTP (Username)' : 'SMTP Username'}
            </label>
            <input
              aria-label={isFa ? 'نام کاربری SMTP' : 'SMTP username'}
              type="text"
              dir="ltr"
              autoComplete="off"
              data-testid="admin-smtp-user-input"
              placeholder="orders@yourdomain.com"
              value={ctrl.smtpUser}
              onChange={(e) => ctrl.setSmtpUser(e.target.value)}
              className={`${ALERTS_INPUT_CLASS} font-mono`}
            />
          </div>

          <div className="sm:col-span-4">
            <label className="mb-1 block text-[11px] text-slate-300">
              {isFa ? 'رمز عبور SMTP (Password)' : 'SMTP Password'}
            </label>
            <input
              aria-label={isFa ? 'رمز عبور SMTP' : 'SMTP password'}
              type="password"
              dir="ltr"
              autoComplete="new-password"
              data-testid="admin-smtp-pass-input"
              placeholder={
                notifyStatus?.smtpHasPassword
                  ? isFa
                    ? '•••••••••••• (ذخیره شده)'
                    : '•••••••••••• (stored)'
                  : 'SMTP password / secret'
              }
              value={ctrl.smtpPass}
              onChange={(e) => ctrl.setSmtpPass(e.target.value)}
              className={`${ALERTS_INPUT_CLASS} font-mono`}
            />
          </div>

          <div className="sm:col-span-4">
            <label className="mb-1 block text-[11px] text-slate-300">
              {isFa ? 'ایمیل فرستنده (From Email)' : 'From Email'}
            </label>
            <input
              aria-label={isFa ? 'نشانی فرستنده SMTP' : 'SMTP sender email'}
              type="email"
              dir="ltr"
              data-testid="admin-smtp-from-email-input"
              placeholder="orders@yourdomain.com"
              value={ctrl.smtpFromEmail}
              onChange={(e) => ctrl.setSmtpFromEmail(e.target.value)}
              className={ALERTS_INPUT_CLASS}
            />
          </div>
        </div>
      </div>

      {/* 3C: Resend API */}
      <div className="space-y-2 border-t border-slate-800 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-bold text-slate-300">
            {isFa
              ? 'روش ۳: سرویس Resend API (گزینه پشتیبان HTTPS — نیازمند دامنه تأییدشده برای مشتریان)'
              : 'Option 3: Resend HTTPS API (Fallback — requires verified domain for customer emails)'}
          </p>
          {notifyStatus?.resendConfigured &&
            !notifyStatus?.envOverrides?.email && (
              <button
                type="button"
                onClick={() => void ctrl.handleClearSecret('resend')}
                className="text-[11px] text-rose-400 hover:underline"
              >
                {isFa ? 'حذف کلید Resend' : 'Clear API key'}
              </button>
            )}
        </div>
        <input
          aria-label={isFa ? 'کلید API سرویس Resend' : 'Resend API key'}
          type="password"
          dir="ltr"
          autoComplete="off"
          data-testid="admin-resend-key-input"
          placeholder={
            notifyStatus?.resendConfigured
              ? 're_•••••• (stored — enter to replace)'
              : 'Resend API Key (re_...)'
          }
          value={ctrl.resendApiKey}
          onChange={(e) => ctrl.setResendApiKey(e.target.value)}
          className={`${ALERTS_INPUT_CLASS} font-mono`}
        />
      </div>
    </div>
  );
};
