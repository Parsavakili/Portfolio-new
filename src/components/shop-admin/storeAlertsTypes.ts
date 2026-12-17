/** Parses a money input field; keeps the previous value when the field is not a number. */
export function parseMoneyInput(raw: string, fallback: number): number {
  const cleaned = raw.replace(/[^\d.]/g, '');
  const parsed = Number.parseFloat(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return Math.min(parsed, 500_000_000);
}

export const ALERTS_INPUT_CLASS =
  'w-full border border-slate-700/80 bg-[#050914] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none';

export type SmtpSecureMode = 'auto' | 'ssl' | 'starttls';
export type EmailPrimaryProvider = 'auto' | 'gmail' | 'smtp' | 'resend';

export interface NotificationStatusResponse {
  telegramConfigured: boolean;
  telegramChatId: string;
  webhookConfigured: boolean;
  webhookUrl: string;
  webhookHost?: string;
  smtpConfigured?: boolean;
  smtpHost?: string;
  smtpPort?: number;
  smtpSecure?: SmtpSecureMode;
  smtpUser?: string;
  smtpHasPassword?: boolean;
  smtpFromEmail?: string;
  smtpFromName?: string;
  smtpMissingPassword?: boolean;
  smtpResendHost?: boolean;
  smtpWebmailFromMismatch?: boolean;
  gmailConfigured?: boolean;
  gmailUser?: string;
  resendConfigured?: boolean;
  resendSandboxOnly?: boolean;
  emailPrimaryProvider?: EmailPrimaryProvider;
  providerOrder?: Array<'gmail' | 'smtp' | 'resend'>;
  decryptionWarnings?: {
    telegram: boolean;
    resend: boolean;
    gmail: boolean;
    smtp: boolean;
  };
  emailConfigured: boolean;
  notifyEmail: string;
  envOverrides?: {
    telegram?: boolean;
    webhook?: boolean;
    smtp?: boolean;
    gmail?: boolean;
    email?: boolean;
  };
  updatedAt?: string | null;
}

export interface VerifyProvidersResponse {
  providerOrder: Array<'gmail' | 'smtp' | 'resend'>;
  decryptionWarnings: {
    telegram: boolean;
    resend: boolean;
    gmail: boolean;
    smtp: boolean;
  };
  channels: {
    gmail: {
      configured: boolean;
      ok: boolean;
      port?: number;
      durationMs: number;
      errorCode?: string;
      errorDetail?: string;
      user?: string;
    };
    smtp: {
      configured: boolean;
      ok: boolean;
      host?: string;
      port?: number;
      durationMs: number;
      errorCode?: string;
      errorDetail?: string;
      warnings: string[];
    };
    resend: {
      configured: boolean;
      ok: boolean;
      sandboxOnly: boolean;
      from: string;
    };
  };
}

export interface CustomerTestResponse {
  mode?: string;
  recipient?: string;
  sent: boolean;
  channel: 'gmail' | 'smtp' | 'resend' | null;
  senderUsed?: string | null;
  errorCode?: string | null;
  errorDetail?: string | null;
  attemptedChannels?: string[];
  resendSandboxOnly?: boolean;
  error?: string;
}

export function formatDiagnosticError(
  code: string | null | undefined,
  isFa: boolean
): string {
  switch (code) {
    case 'secret_decrypt_failed':
      return isFa
        ? 'رمز ذخیره‌شده قابل رمزگشایی نیست (احتمالاً کلید سرور تغییر کرده). رمز را مجدداً وارد و ذخیره کنید.'
        : 'Stored credential could not be decrypted. Please re-enter and save it.';
    case 'no_email_provider':
      return isFa
        ? 'هیچ سرویس ایمیلی فعال نیست. آدرس جیمیل و رمز ۱۶ رقمی App Password را وارد و ذخیره کنید.'
        : 'No email provider is active. Enter your Gmail address and 16-character App Password and save.';
    case 'invalid_customer_email':
      return isFa
        ? 'آدرس ایمیل واردشده معتبر نیست.'
        : 'The recipient email address is invalid.';
    case 'gmail_auth_failed':
      return isFa
        ? 'جیمیل احراز هویت را رد کرد. مطمئن شوید از رمز ۱۶ کاراکتری App Password استفاده کرده‌اید (نه رمز اصلی جیمیل) و تایید دومرحله‌ای گوگل فعال است.'
        : 'Gmail rejected login. Ensure 2-Step Verification is enabled and you entered a 16-character Google App Password (not your main password).';
    case 'smtp_auth_failed':
      return isFa
        ? 'نام کاربری یا رمز سرور SMTP اختصاصی اشتباه است.'
        : 'Custom SMTP username or password was rejected.';
    case 'relay_denied':
      return isFa
        ? 'سرور SMTP ارسال به ایمیل‌های خارجی (مشتریان) را مسدود کرده است (Relay Denied). از جیمیل شخصی استفاده کنید.'
        : 'SMTP server blocked relaying to external customer addresses (Relay Denied). Switch to Personal Gmail.';
    case 'sender_mismatch':
      return isFa
        ? 'آدرس فرستنده (From Email) با حساب SMTP شما همخوانی ندارد و توسط سرور رد شد.'
        : 'The From Email address does not match your SMTP account and was rejected by the server.';
    case 'recipient_rejected':
      return isFa
        ? 'سرور ایمیل گیرنده را نپذیرفت. آدرس ایمیل مشتری یا محدودیت سرور SMTP را بررسی کنید.'
        : 'Recipient address was rejected by the mail server.';
    case 'resend_domain_unverified':
      return isFa
        ? 'سرویس Resend بدون دامنه تأییدشده فقط به ایمیل خودتان ارسال می‌کند و ایمیل مشتریان را مسدود می‌کند. جیمیل شخصی را فعال کنید.'
        : 'Resend sandbox blocks external customer emails until a domain is verified. Use Personal Gmail instead.';
    case 'resend_invalid_key':
      return isFa
        ? 'کلید API سرویس Resend نامعتبر است.'
        : 'Resend API key is invalid.';
    case 'smtp_timeout':
      return isFa
        ? 'اتصال به سرور ایمیل بیش از حد طول کشید (Timeout). پورت ۴۶۵ یا ۵۸۷ را بررسی کنید.'
        : 'Connection to the mail server timed out. Check port 465/587.';
    case 'smtp_connection_failed':
      return isFa
        ? 'برقراری اتصال به سرور ایمیل ناموفق بود (خطای شبکه یا نام میزبان).'
        : 'Could not connect to the mail server (network or hostname error).';
    default:
      return isFa
        ? 'ارسال ایمیل ناموفق بود. جزئیات فنی خطا را در زیر بررسی کنید.'
        : 'Email delivery failed. Check the server diagnostic detail below.';
  }
}

export function channelDisplayName(ch: string, isFa: boolean): string {
  if (ch === 'gmail') return isFa ? 'جیمیل' : 'Gmail';
  if (ch === 'smtp') return isFa ? 'SMTP اختصاصی' : 'Custom SMTP';
  if (ch === 'resend') return 'Resend';
  return ch;
}
