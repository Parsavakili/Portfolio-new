import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Bell,
  Check,
  CheckCircle2,
  CreditCard,
  Mail,
  Save,
  Send,
  Server,
  Trash2,
  Webhook,
  XCircle,
} from 'lucide-react';
import {
  SITE_SETTINGS_LIMITS,
  useSiteSettingsStore,
} from '../store/useSiteSettingsStore';

/** Parses a money input field; keeps the previous value when the field is not a number. */
function parseMoneyInput(raw: string, fallback: number): number {
  const cleaned = raw.replace(/[^\d.]/g, '');
  const parsed = Number.parseFloat(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return Math.min(parsed, 500_000_000);
}

const INPUT_CLASS =
  'w-full border border-slate-700/80 bg-[#050914] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none';

type SmtpSecureMode = 'auto' | 'ssl' | 'starttls';
type EmailPrimaryProvider = 'auto' | 'gmail' | 'smtp' | 'resend';

interface NotificationStatusResponse {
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

interface VerifyProvidersResponse {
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

interface CustomerTestResponse {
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

function formatDiagnosticError(code: string | null | undefined, isFa: boolean): string {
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
      return isFa ? 'آدرس ایمیل واردشده معتبر نیست.' : 'The recipient email address is invalid.';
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
      return isFa ? 'کلید API سرویس Resend نامعتبر است.' : 'Resend API key is invalid.';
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

function channelDisplayName(ch: string, isFa: boolean): string {
  if (ch === 'gmail') return isFa ? 'جیمیل' : 'Gmail';
  if (ch === 'smtp') return isFa ? 'SMTP اختصاصی' : 'Custom SMTP';
  if (ch === 'resend') return 'Resend';
  return ch;
}

interface StoreAlertsPaymentManagerProps {
  isFa: boolean;
}

export const StoreAlertsPaymentManager: React.FC<
  StoreAlertsPaymentManagerProps
> = ({ isFa }) => {
  const settings = useSiteSettingsStore((s) => s.settings);
  const sessionToken = useSiteSettingsStore((s) => s.sessionToken);
  const saveBusy = useSiteSettingsStore((s) => s.saveBusy);
  const saveSettings = useSiteSettingsStore((s) => s.saveSettings);

  // Payment & customer direct support details (saved into SiteSettings)
  const [bankName, setBankName] = useState(settings.shopBankName);
  const [cardHolder, setCardHolder] = useState(settings.shopCardHolder);
  const [cardNumber, setCardNumber] = useState(settings.shopCardNumber);
  const [iban, setIban] = useState(settings.shopIban);
  const [paymentLink, setPaymentLink] = useState(settings.shopPaymentLink);
  const [shippingPostToman, setShippingPostToman] = useState(
    String(settings.shippingPostToman)
  );
  const [shippingExpressToman, setShippingExpressToman] = useState(
    String(settings.shippingExpressToman)
  );
  const [shippingPostUsd, setShippingPostUsd] = useState(
    String(settings.shippingPostUsd)
  );
  const [shippingExpressUsd, setShippingExpressUsd] = useState(
    String(settings.shippingExpressUsd)
  );
  const [freeThresholdToman, setFreeThresholdToman] = useState(
    String(settings.freeShippingThresholdToman)
  );
  const [freeThresholdUsd, setFreeThresholdUsd] = useState(
    String(settings.freeShippingThresholdUsd)
  );
  const [payInstructionsEn, setPayInstructionsEn] = useState(
    settings.shopPaymentInstructionsEn
  );
  const [payInstructionsFa, setPayInstructionsFa] = useState(
    settings.shopPaymentInstructionsFa
  );
  const [supportWhatsapp, setSupportWhatsapp] = useState(
    settings.shopSupportWhatsapp
  );
  const [paymentNotice, setPaymentNotice] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  useEffect(() => {
    setBankName(settings.shopBankName);
    setCardHolder(settings.shopCardHolder);
    setCardNumber(settings.shopCardNumber);
    setIban(settings.shopIban);
    setPaymentLink(settings.shopPaymentLink);
    setSupportWhatsapp(settings.shopSupportWhatsapp);
    setShippingPostToman(String(settings.shippingPostToman));
    setShippingExpressToman(String(settings.shippingExpressToman));
    setShippingPostUsd(String(settings.shippingPostUsd));
    setShippingExpressUsd(String(settings.shippingExpressUsd));
    setFreeThresholdToman(String(settings.freeShippingThresholdToman));
    setFreeThresholdUsd(String(settings.freeShippingThresholdUsd));
    setPayInstructionsEn(settings.shopPaymentInstructionsEn);
    setPayInstructionsFa(settings.shopPaymentInstructionsFa);
  }, [settings]);

  // Seller notification & Custom SMTP channels (saved privately on server)
  const [notifyStatus, setNotifyStatus] =
    useState<NotificationStatusResponse | null>(null);
  const [telegramBotToken, setTelegramBotToken] = useState('');
  const [telegramChatId, setTelegramChatId] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpSecure, setSmtpSecure] = useState<SmtpSecureMode>('auto');
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [smtpFromEmail, setSmtpFromEmail] = useState('');
  const [smtpFromName, setSmtpFromName] = useState('Parsa Vakili Store');
  const [gmailUser, setGmailUser] = useState('');
  const [gmailAppPassword, setGmailAppPassword] = useState('');
  const [resendApiKey, setResendApiKey] = useState('');
  const [emailPrimaryProvider, setEmailPrimaryProvider] =
    useState<EmailPrimaryProvider>('gmail');
  const [notifyEmail, setNotifyEmail] = useState('');

  const [alertsBusy, setAlertsBusy] = useState(false);
  const [testBusy, setTestBusy] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyReport, setVerifyReport] =
    useState<VerifyProvidersResponse | null>(null);
  const [customerTestEmail, setCustomerTestEmail] = useState('');
  const [customerTestBusy, setCustomerTestBusy] = useState(false);
  const [customerTestResult, setCustomerTestResult] =
    useState<CustomerTestResponse | null>(null);
  const [alertsNotice, setAlertsNotice] = useState<string | null>(null);
  const [alertsError, setAlertsError] = useState<string | null>(null);

  const loadNotificationConfig = useCallback(async () => {
    if (!sessionToken) return;
    try {
      const res = await fetch('/api/admin/notifications', {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as NotificationStatusResponse;
      setNotifyStatus(data);
      setTelegramChatId(data.telegramChatId || '');
      setWebhookUrl(data.webhookUrl || '');
      setSmtpHost(data.smtpHost || '');
      setSmtpPort(String(data.smtpPort || 587));
      setSmtpSecure(data.smtpSecure || 'auto');
      setSmtpUser(data.smtpUser || '');
      setSmtpFromEmail(data.smtpFromEmail || '');
      setSmtpFromName(data.smtpFromName || 'Parsa Vakili Store');
      setGmailUser(data.gmailUser || '');
      setEmailPrimaryProvider(data.emailPrimaryProvider || 'auto');
      setNotifyEmail(data.notifyEmail || '');
    } catch {
      // Ignore network hiccup on initial load
    }
  }, [sessionToken]);

  useEffect(() => {
    void loadNotificationConfig();
  }, [loadNotificationConfig]);

  const handleSavePaymentDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentNotice(null);
    setPaymentError(null);

    const trimmedLink = paymentLink.trim();
    if (
      trimmedLink &&
      !/^https?:\/\//i.test(trimmedLink)
    ) {
      setPaymentError(
        isFa
          ? 'لینک درگاه پرداخت باید با https:// یا http:// شروع شود.'
          : 'Payment gateway link must start with https:// or http://.'
      );
      return;
    }

    const ok = await saveSettings({
      ...settings,
      shopBankName: bankName.trim(),
      shopCardHolder: cardHolder.trim(),
      shopCardNumber: cardNumber.trim(),
      shopIban: iban.trim(),
      shopPaymentLink: trimmedLink,
      shopSupportWhatsapp: supportWhatsapp.trim(),
      shippingPostToman: parseMoneyInput(shippingPostToman, settings.shippingPostToman),
      shippingExpressToman: parseMoneyInput(
        shippingExpressToman,
        settings.shippingExpressToman
      ),
      shippingPostUsd: parseMoneyInput(shippingPostUsd, settings.shippingPostUsd),
      shippingExpressUsd: parseMoneyInput(
        shippingExpressUsd,
        settings.shippingExpressUsd
      ),
      freeShippingThresholdToman: parseMoneyInput(
        freeThresholdToman,
        settings.freeShippingThresholdToman
      ),
      freeShippingThresholdUsd: parseMoneyInput(
        freeThresholdUsd,
        settings.freeShippingThresholdUsd
      ),
      shopPaymentInstructionsEn: payInstructionsEn.trim(),
      shopPaymentInstructionsFa: payInstructionsFa.trim(),
    });
    if (ok) {
      setPaymentNotice(
        isFa
          ? 'اطلاعات پرداخت و پشتیبانی مشتری با موفقیت ذخیره شد.'
          : 'Customer payment & support details saved.'
      );
      window.setTimeout(() => setPaymentNotice(null), 3500);
    } else {
      setPaymentError(
        isFa
          ? 'ذخیره اطلاعات پرداخت ناموفق بود.'
          : 'Could not save payment settings.'
      );
    }
  };

  const handleSaveAlerts = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken) return;
    setAlertsBusy(true);
    setAlertsNotice(null);
    setAlertsError(null);
    try {
      const res = await fetch('/api/admin/notifications', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          ...(telegramBotToken.trim()
            ? { telegramBotToken: telegramBotToken.trim() }
            : {}),
          telegramChatId: telegramChatId.trim(),
          webhookUrl: webhookUrl.trim(),
          smtpHost: smtpHost.trim(),
          smtpPort: Number.parseInt(smtpPort, 10) || 587,
          smtpSecure,
          smtpUser: smtpUser.trim(),
          ...(smtpPass.trim() ? { smtpPass: smtpPass.trim() } : {}),
          smtpFromEmail: smtpFromEmail.trim(),
          smtpFromName: smtpFromName.trim(),
          gmailUser: gmailUser.trim(),
          ...(gmailAppPassword.trim()
            ? { gmailAppPassword: gmailAppPassword.trim() }
            : {}),
          ...(resendApiKey.trim()
            ? { resendApiKey: resendApiKey.trim() }
            : {}),
          emailPrimaryProvider,
          notifyEmail: notifyEmail.trim(),
        }),
      });
      const data = (await res.json()) as NotificationStatusResponse & {
        error?: string;
      };
      if (!res.ok) {
        setAlertsError(
          data?.error ??
            (isFa
              ? 'ذخیره تنظیمات اطلاع‌رسانی انجام نشد.'
              : 'Could not save notification settings.')
        );
        setAlertsBusy(false);
        return;
      }
      setNotifyStatus(data);
      setEmailPrimaryProvider(data.emailPrimaryProvider || emailPrimaryProvider);
      setTelegramBotToken('');
      setSmtpPass('');
      setGmailAppPassword('');
      setResendApiKey('');
      setVerifyReport(null);
      setCustomerTestResult(null);
      setAlertsNotice(
        isFa
          ? 'تنظیمات ایمیل و اطلاع‌رسانی با موفقیت روی سرور ذخیره شد. اکنون می‌توانید اتصال و ایمیل آزمایشی مشتری را بررسی کنید.'
          : 'Server email & alert channels saved. You can now verify connections and send a customer test email.'
      );
    } catch {
      setAlertsError(
        isFa
          ? 'خطای ارتباط با سرور هنگام ذخیره تنظیمات اطلاع‌رسانی.'
          : 'Network error saving alert settings.'
      );
    } finally {
      setAlertsBusy(false);
    }
  };

  const handleClearSecret = async (
    target: 'telegram' | 'resend' | 'gmail' | 'smtp'
  ) => {
    if (!sessionToken) return;
    setAlertsBusy(true);
    setAlertsNotice(null);
    setAlertsError(null);
    try {
      const res = await fetch('/api/admin/notifications', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify(
          target === 'telegram'
            ? { clearTelegramToken: true }
            : target === 'smtp'
              ? { clearSmtpPassword: true }
              : target === 'gmail'
                ? { clearGmailPassword: true }
                : { clearResendKey: true }
        ),
      });
      if (res.ok) {
        const data = (await res.json()) as NotificationStatusResponse;
        setNotifyStatus(data);
        setVerifyReport(null);
        setAlertsNotice(
          isFa ? 'کلید/رمز قبلی پاک شد.' : 'Stored secret credential cleared.'
        );
      }
    } catch {
      setAlertsError(isFa ? 'خطای شبکه.' : 'Network error.');
    } finally {
      setAlertsBusy(false);
    }
  };

  const handleClearSmtpConfig = async () => {
    if (!sessionToken) return;
    setAlertsBusy(true);
    setAlertsNotice(null);
    setAlertsError(null);
    try {
      const res = await fetch('/api/admin/notifications', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          clearSmtpConfig: true,
          emailPrimaryProvider: 'gmail',
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as NotificationStatusResponse;
        setNotifyStatus(data);
        setSmtpHost('');
        setSmtpPort('587');
        setSmtpSecure('auto');
        setSmtpUser('');
        setSmtpPass('');
        setSmtpFromEmail('');
        setEmailPrimaryProvider(data.emailPrimaryProvider || 'gmail');
        setVerifyReport(null);
        setCustomerTestResult(null);
        setAlertsNotice(
          isFa
            ? 'تنظیمات SMTP اختصاصی پاک‌سازی و غیرفعال شد و اولویت ارسال روی جیمیل قرار گرفت.'
            : 'Custom SMTP cleared & disabled; primary email provider switched to Gmail.'
        );
      } else {
        setAlertsError(
          isFa ? 'پاک‌سازی SMTP انجام نشد.' : 'Could not clear Custom SMTP.'
        );
      }
    } catch {
      setAlertsError(isFa ? 'خطای شبکه.' : 'Network error.');
    } finally {
      setAlertsBusy(false);
    }
  };

  const handleVerifyProviders = async () => {
    if (!sessionToken) return;
    setVerifyBusy(true);
    setAlertsError(null);
    try {
      const res = await fetch('/api/admin/notifications/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      const data = (await res.json()) as VerifyProvidersResponse & {
        error?: string;
      };
      if (!res.ok) {
        setAlertsError(
          data?.error ??
            (isFa ? 'بررسی اتصال ناموفق بود.' : 'Connection check failed.')
        );
        return;
      }
      setVerifyReport(data);
    } catch {
      setAlertsError(
        isFa ? 'خطای شبکه در بررسی اتصال سرور ایمیل.' : 'Network error verifying mail servers.'
      );
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleSendCustomerTest = async () => {
    if (!sessionToken) return;
    const targetEmail = customerTestEmail.trim();
    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setCustomerTestResult({
        sent: false,
        channel: null,
        errorCode: 'invalid_customer_email',
      });
      return;
    }
    setCustomerTestBusy(true);
    setCustomerTestResult(null);
    try {
      const res = await fetch('/api/admin/notifications/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          mode: 'customer',
          testRecipientEmail: targetEmail,
        }),
      });
      const data = (await res.json()) as CustomerTestResponse;
      if (!res.ok) {
        setCustomerTestResult({
          sent: false,
          channel: null,
          recipient: targetEmail,
          errorCode: data?.errorCode || 'email_delivery_failed',
          errorDetail: data?.errorDetail || data?.error || null,
        });
        return;
      }
      setCustomerTestResult(data);
    } catch {
      setCustomerTestResult({
        sent: false,
        channel: null,
        recipient: targetEmail,
        errorCode: 'smtp_connection_failed',
        errorDetail: isFa ? 'خطای شبکه در ارتباط با سرور' : 'Network error contacting API',
      });
    } finally {
      setCustomerTestBusy(false);
    }
  };

  const handleTestAlert = async () => {
    if (!sessionToken) return;
    setTestBusy(true);
    setAlertsNotice(null);
    setAlertsError(null);
    try {
      const res = await fetch('/api/admin/notifications/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      const data = (await res.json()) as {
        sentChannels?: string[];
        errors?: string[];
        resendSandboxOnly?: boolean;
      };
      const sent = data?.sentChannels ?? [];
      const errs = data?.errors ?? [];
      if (sent.length > 0) {
        const sandboxWarn = data?.resendSandboxOnly
          ? isFa
            ? ' هشدار: Resend در حالت تستی است و فقط به ایمیل خودتان ارسال می‌کند؛ برای ارسال به ایمیل مشتریان، جیمیل شخصی با App Password را ذخیره کنید.'
            : ' Note: Resend is in sandbox mode (owner email only); configure Personal Gmail App Password to deliver emails to customers.'
          : '';
        setAlertsNotice(
          isFa
            ? `پیام تست ادمین با موفقیت از طریق (${sent.join('، ')}) ارسال شد.${sandboxWarn}${
                errs.length > 0 ? ` خطاها: ${errs.join('، ')}` : ''
              }`
            : `Admin test alert delivered via: ${sent.join(', ')}.${sandboxWarn}${
                errs.length > 0 ? ` Errors: ${errs.join(', ')}` : ''
              }`
        );
      } else {
        setAlertsError(
          errs.length > 0
            ? isFa
              ? `ارسال ناموفق (${errs.join('، ')}). تنظیمات ایمیل، توکن تلگرام یا وب‌هوک را بررسی کنید.`
              : `Test alert failed (${errs.join(', ')}). Check your email, Telegram, or webhook config.`
            : isFa
              ? 'هنوز هیچ کانال اطلاع‌رسانی فعالی تنظیم نشده است. ابتدا جیمیل شخصی یا تلگرام را ذخیره کنید.'
              : 'No active alert channel configured yet. Save Gmail, Telegram, or Webhook credentials first.'
        );
      }
    } catch {
      setAlertsError(
        isFa ? 'خطای شبکه در ارسال تست.' : 'Network error sending test alert.'
      );
    } finally {
      setTestBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ================= CARD 1: CUSTOMER PAYMENT & DIRECT CONTACT ================= */}
      <form
        onSubmit={handleSavePaymentDetails}
        className="space-y-4 border border-slate-800 bg-[#050914] p-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-start gap-2.5">
            <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-cyan-500" />
            <div>
              <h3 className="text-sm font-bold text-white">
                {isFa
                  ? 'اطلاعات پرداخت و تسویه مشتری'
                  : 'Customer Payment & Support Details'}
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {isFa
                  ? 'این مشخصات بلافاصله بعد از ثبت سفارش روی رسید مشتری و صفحه پیگیری نمایش داده می‌شود تا خریدار پرداخت را انجام داده و شماره پیگیری واریز را ثبت کند.'
                  : 'Shown on Order Receipt and Track Order so customers know exactly where to pay and submit their payment reference.'}
              </p>
            </div>
          </div>
        </div>

        {paymentNotice && (
          <div className="flex items-center gap-2 border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
            <Check className="h-4 w-4 shrink-0" />
            <span>{paymentNotice}</span>
          </div>
        )}
        {paymentError && (
          <div className="flex items-center gap-2 border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{paymentError}</span>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="admin-shop-bank"
              className="mb-1 block text-xs font-medium text-slate-300"
            >
              {isFa ? 'نام بانک' : 'Bank Name'}
            </label>
            <input
              id="admin-shop-bank"
              type="text"
              maxLength={SITE_SETTINGS_LIMITS.shopBankName.max}
              placeholder={isFa ? 'مثلاً بانک ملت' : 'e.g. Bank Mellat'}
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label
              htmlFor="admin-shop-holder"
              className="mb-1 block text-xs font-medium text-slate-300"
            >
              {isFa ? 'نام صاحب حساب / کارت' : 'Account / Card Holder Name'}
            </label>
            <input
              id="admin-shop-holder"
              data-testid="admin-shop-holder-input"
              type="text"
              maxLength={SITE_SETTINGS_LIMITS.shopCardHolder.max}
              placeholder={isFa ? 'پارسا وکیلی' : 'Parsa Vakili'}
              value={cardHolder}
              onChange={(e) => setCardHolder(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label
              htmlFor="admin-shop-card"
              className="mb-1 block text-xs font-medium text-slate-300"
            >
              {isFa ? 'شماره کارت ۱۶ رقمی' : '16-Digit Bank Card Number'}
            </label>
            <input
              id="admin-shop-card"
              data-testid="admin-shop-card-input"
              type="text"
              dir="ltr"
              maxLength={SITE_SETTINGS_LIMITS.shopCardNumber.max}
              placeholder="6104-3379-XXXX-XXXX"
              value={cardNumber}
              onChange={(e) => setCardNumber(e.target.value)}
              className={`${INPUT_CLASS} font-mono`}
            />
          </div>

          <div>
            <label
              htmlFor="admin-shop-iban"
              className="mb-1 block text-xs font-medium text-slate-300"
            >
              {isFa ? 'شماره شبا (اختیاری)' : 'IBAN / Sheba (Optional)'}
            </label>
            <input
              id="admin-shop-iban"
              type="text"
              dir="ltr"
              maxLength={SITE_SETTINGS_LIMITS.shopIban.max}
              placeholder="IR000000000000000000000000"
              value={iban}
              onChange={(e) => setIban(e.target.value)}
              className={`${INPUT_CLASS} font-mono`}
            />
          </div>

          <div>
            <label
              htmlFor="admin-shop-paylink"
              className="mb-1 block text-xs font-medium text-slate-300"
            >
              {isFa
                ? 'لینک درگاه پرداخت آنلاین (زرین‌پال / زیبال / IDPay)'
                : 'Online Payment Gateway Link (ZarinPal / Zibal / Stripe)'}
            </label>
            <input
              id="admin-shop-paylink"
              type="url"
              dir="ltr"
              maxLength={SITE_SETTINGS_LIMITS.shopPaymentLink.max}
              placeholder="https://zarinp.al/..."
              value={paymentLink}
              onChange={(e) => setPaymentLink(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label
              htmlFor="admin-shop-whatsapp"
              className="mb-1 block text-xs font-medium text-slate-300"
            >
              {isFa
                ? 'شماره واتساپ پشتیبانی فروشگاه (اختیاری)'
                : 'Support WhatsApp Number (Optional)'}
            </label>
            <input
              id="admin-shop-whatsapp"
              type="tel"
              dir="ltr"
              maxLength={SITE_SETTINGS_LIMITS.shopSupportWhatsapp.max}
              placeholder="+989144020676"
              value={supportWhatsapp}
              onChange={(e) => setSupportWhatsapp(e.target.value)}
              className={`${INPUT_CLASS} font-mono`}
            />
          </div>
        </div>

        {/* ---------- Shipping fees & free-shipping thresholds ---------- */}
        <div className="border-t border-slate-800 pt-3">
          <p className="mb-1 text-xs font-semibold text-white">
            {isFa ? 'کرایه ارسال و آستانه ارسال رایگان' : 'Shipping Fees & Free Shipping'}
          </p>
          <p className="mb-3 text-[11px] leading-relaxed text-slate-400">
            {isFa
              ? 'مبلغ نهایی هر سفارش در سرور با همین اعداد محاسبه می‌شود؛ پس با قیمتی که مشتری می‌بیند همیشه یکی است.'
              : 'The server recalculates every order total from these numbers, so the customer is charged exactly what the storefront shows.'}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                {isFa ? 'پست پیشتاز (تومان)' : 'Post shipping (Toman)'}
              </label>
              <input
                aria-label={isFa ? 'هزینه پست پیشتاز به تومان' : 'Standard shipping fee in Toman'}
                type="number"
                min={0}
                step={1000}
                dir="ltr"
                value={shippingPostToman}
                onChange={(e) => setShippingPostToman(e.target.value)}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                {isFa ? 'پست پیشتاز (دلار)' : 'Post shipping (USD)'}
              </label>
              <input
                aria-label={isFa ? 'هزینه پست پیشتاز به دلار' : 'Standard shipping fee in USD'}
                type="number"
                min={0}
                step={0.5}
                dir="ltr"
                value={shippingPostUsd}
                onChange={(e) => setShippingPostUsd(e.target.value)}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                {isFa ? 'پست سفارشی/پیشتاز سریع (تومان)' : 'Express shipping (Toman)'}
              </label>
              <input
                aria-label={isFa ? 'هزینه ارسال سریع به تومان' : 'Express shipping fee in Toman'}
                type="number"
                min={0}
                step={1000}
                dir="ltr"
                value={shippingExpressToman}
                onChange={(e) => setShippingExpressToman(e.target.value)}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                {isFa ? 'ارسال سریع (دلار)' : 'Express shipping (USD)'}
              </label>
              <input
                aria-label={isFa ? 'هزینه ارسال سریع به دلار' : 'Express shipping fee in USD'}
                type="number"
                min={0}
                step={0.5}
                dir="ltr"
                value={shippingExpressUsd}
                onChange={(e) => setShippingExpressUsd(e.target.value)}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                {isFa ? 'آستانه ارسال رایگان (تومان)' : 'Free shipping above (Toman)'}
              </label>
              <input
                aria-label={isFa ? 'حداقل مبلغ ارسال رایگان به تومان' : 'Free shipping threshold in Toman'}
                type="number"
                min={0}
                step={10000}
                dir="ltr"
                value={freeThresholdToman}
                onChange={(e) => setFreeThresholdToman(e.target.value)}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                {isFa ? 'آستانه ارسال رایگان (دلار)' : 'Free shipping above (USD)'}
              </label>
              <input
                aria-label={isFa ? 'حداقل مبلغ ارسال رایگان به دلار' : 'Free shipping threshold in USD'}
                type="number"
                min={0}
                step={1}
                dir="ltr"
                value={freeThresholdUsd}
                onChange={(e) => setFreeThresholdUsd(e.target.value)}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
          </div>
        </div>

        {/* ---------- Custom payment instructions ---------- */}
        <div className="border-t border-slate-800 pt-3">
          <p className="mb-1 text-xs font-semibold text-white">
            {isFa ? 'متن راهنمای پرداخت (اختیاری)' : 'Payment Instructions (optional)'}
          </p>
          <p className="mb-3 text-[11px] leading-relaxed text-slate-400">
            {isFa
              ? 'اگر خالی بماند، متن پیش‌فرض نمایش داده می‌شود.'
              : 'Leave empty to keep the built-in default copy.'}
          </p>
          <div className="grid gap-3">
            <textarea
              aria-label={isFa ? 'دستورالعمل پرداخت به فارسی' : 'Payment instructions in Persian'}
              rows={3}
              dir="rtl"
              maxLength={800}
              placeholder={isFa ? 'مثلاً: پس از واریز، ۴ رقم آخر کارت مبدا را ثبت کنید.' : ''}
              value={payInstructionsFa}
              onChange={(e) => setPayInstructionsFa(e.target.value)}
              className={INPUT_CLASS}
            />
            <textarea
              aria-label={isFa ? 'دستورالعمل پرداخت به انگلیسی' : 'Payment instructions in English'}
              rows={3}
              maxLength={800}
              placeholder="e.g. After the transfer, submit the last 4 digits of the sender card."
              value={payInstructionsEn}
              onChange={(e) => setPayInstructionsEn(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-800/80 pt-3">
          <button
            type="submit"
            disabled={saveBusy}
            data-testid="admin-save-payment-btn"
            className="inline-flex h-8 items-center gap-1.5 bg-cyan-500 px-4 text-xs font-semibold text-[#02040a] transition-colors hover:bg-cyan-300 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>
              {saveBusy
                ? isFa
                  ? 'در حال ذخیره...'
                  : 'Saving...'
                : isFa
                  ? 'ذخیره اطلاعات پرداخت'
                  : 'Save Payment Details'}
            </span>
          </button>
        </div>
      </form>

      {/* ================= CARD 2: INSTANT SELLER NOTIFICATIONS ================= */}
      <form
        onSubmit={handleSaveAlerts}
        className="space-y-4 border border-slate-800 bg-[#050914] p-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-start gap-2.5">
            <Bell className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <h3 className="text-sm font-bold text-white">
                {isFa
                  ? 'اطلاع‌رسانی آنی سفارش به شما (تلگرام / وب‌هوک / ایمیل)'
                  : 'Instant Seller Alerts (Telegram / Webhook / Email)'}
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {isFa
                  ? 'به‌محض ثبت سفارش جدید، ثبت شماره پیگیری واریز توسط مشتری یا ارسال پیام جدید در گفتگو، سرور فوراً اعلان می‌فرستد. توکن‌ها محرمانه در سرور نگهداری می‌شوند.'
                  : 'Triggered immediately whenever a customer places an order, submits a payment reference, or sends an order chat message. Secrets remain private on the server.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={testBusy || alertsBusy}
            onClick={() => void handleTestAlert()}
            data-testid="admin-test-alert-btn"
            className="inline-flex h-8 items-center gap-1.5 border border-amber-400/50 bg-amber-400/10 px-3 text-xs font-semibold text-amber-300 hover:bg-amber-400/20 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>
              {testBusy
                ? isFa
                  ? 'در حال ارسال تست...'
                  : 'Sending...'
                : isFa
                  ? 'ارسال پیام تست'
                  : 'Send Test Alert'}
            </span>
          </button>
        </div>

        {/* Channel Status Summary (Gmail-first) */}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <div className="border border-slate-800 bg-[#090F1E] px-3 py-2 text-[11px]">
            <p className="font-semibold text-slate-300">
              {isFa ? 'جیمیل شخصی' : 'Personal Gmail'}
            </p>
            <p
              data-testid="admin-gmail-status-text"
              className={`mt-0.5 truncate font-mono tabular-nums ${
                notifyStatus?.decryptionWarnings?.gmail
                  ? 'text-amber-400'
                  : notifyStatus?.gmailConfigured
                    ? 'text-emerald-400'
                    : 'text-slate-500'
              }`}
            >
              {notifyStatus?.decryptionWarnings?.gmail
                ? isFa
                  ? 'نیاز به ثبت مجدد رمز'
                  : 'Re-enter App Password'
                : notifyStatus?.gmailConfigured
                  ? notifyStatus.gmailUser || (isFa ? 'فعال' : 'Active')
                  : isFa
                    ? 'تنظیم نشده'
                    : 'Not set'}
              {notifyStatus?.envOverrides?.gmail ? ' (ENV)' : ''}
            </p>
          </div>
          <div className="border border-slate-800 bg-[#090F1E] px-3 py-2 text-[11px]">
            <p className="font-semibold text-slate-300">
              {isFa ? 'سرور SMTP اختصاصی' : 'Custom SMTP'}
            </p>
            <p
              data-testid="admin-smtp-status-text"
              className={`mt-0.5 truncate font-mono tabular-nums ${
                notifyStatus?.decryptionWarnings?.smtp ||
                notifyStatus?.smtpMissingPassword
                  ? 'text-amber-400'
                  : notifyStatus?.smtpConfigured
                    ? 'text-emerald-400'
                    : 'text-slate-500'
              }`}
            >
              {notifyStatus?.decryptionWarnings?.smtp
                ? isFa
                  ? 'نیاز به ثبت مجدد رمز'
                  : 'Re-enter password'
                : notifyStatus?.smtpMissingPassword
                  ? isFa
                    ? 'رمز SMTP وارد نشده'
                    : 'Password missing'
                  : notifyStatus?.smtpConfigured
                    ? `${notifyStatus.smtpHost || 'SMTP'}:${notifyStatus.smtpPort || 587}`
                    : isFa
                      ? 'غیرفعال'
                      : 'Inactive'}
              {notifyStatus?.envOverrides?.smtp ? ' (ENV)' : ''}
            </p>
          </div>
          <div className="border border-slate-800 bg-[#090F1E] px-3 py-2 text-[11px]">
            <p className="font-semibold text-slate-300">
              {isFa ? 'سرویس Resend' : 'Resend API'}
            </p>
            <p
              className={`mt-0.5 font-mono ${
                notifyStatus?.resendSandboxOnly
                  ? 'text-amber-400'
                  : notifyStatus?.resendConfigured
                    ? 'text-emerald-400'
                    : 'text-slate-500'
              }`}
            >
              {notifyStatus?.resendSandboxOnly
                ? isFa
                  ? 'حالت تستی (فقط ادمین)'
                  : 'Sandbox (admin only)'
                : notifyStatus?.resendConfigured
                  ? isFa
                    ? 'فعال'
                    : 'Active'
                  : isFa
                    ? 'تنظیم نشده'
                    : 'Not set'}
              {notifyStatus?.envOverrides?.email && !notifyStatus?.envOverrides?.smtp && !notifyStatus?.envOverrides?.gmail ? ' (ENV)' : ''}
            </p>
          </div>
          <div className="border border-slate-800 bg-[#090F1E] px-3 py-2 text-[11px]">
            <p className="font-semibold text-slate-300">
              {isFa ? 'ربات تلگرام' : 'Telegram Bot'}
            </p>
            <p
              className={`mt-0.5 font-mono ${
                notifyStatus?.telegramConfigured
                  ? 'text-emerald-400'
                  : 'text-slate-500'
              }`}
            >
              {notifyStatus?.telegramConfigured
                ? isFa
                  ? 'فعال و متصل'
                  : 'Active'
                : isFa
                  ? 'تنظیم نشده'
                  : 'Not set'}
              {notifyStatus?.envOverrides?.telegram ? ' (ENV)' : ''}
            </p>
          </div>
          <div className="border border-slate-800 bg-[#090F1E] px-3 py-2 text-[11px]">
            <p className="font-semibold text-slate-300">
              {isFa ? 'وب‌هوک HTTPS' : 'HTTPS Webhook'}
            </p>
            <p
              className={`mt-0.5 truncate font-mono ${
                notifyStatus?.webhookConfigured
                  ? 'text-emerald-400'
                  : 'text-slate-500'
              }`}
            >
              {notifyStatus?.webhookConfigured
                ? notifyStatus.webhookHost || (isFa ? 'فعال' : 'Active')
                : isFa
                  ? 'تنظیم نشده'
                  : 'Not set'}
              {notifyStatus?.envOverrides?.webhook ? ' (ENV)' : ''}
            </p>
          </div>
        </div>

        {alertsNotice && (
          <div className="flex items-center gap-2 border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
            <Check className="h-4 w-4 shrink-0" />
            <span>{alertsNotice}</span>
          </div>
        )}
        {alertsError && (
          <div className="flex items-center gap-2 border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{alertsError}</span>
          </div>
        )}

        {/* Telegram Bot Setup */}
        <div className="space-y-3 border border-slate-800/80 bg-[#090F1E]/60 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-white">
              {isFa ? '۱. اتصال ربات تلگرام (پیشنهادی)' : '1. Telegram Bot Alerts'}
            </p>
            {notifyStatus?.telegramConfigured &&
              !notifyStatus?.envOverrides?.telegram && (
                <button
                  type="button"
                  onClick={() => void handleClearSecret('telegram')}
                  className="text-[11px] text-rose-400 hover:underline"
                >
                  {isFa ? 'حذف توکن فعلی' : 'Clear stored token'}
                </button>
              )}
          </div>
          <p className="text-[11px] leading-relaxed text-slate-400">
            {isFa
              ? 'در تلگرام از ربات @BotFather یک ربات بسازید و توکن را وارد کنید، سپس ربات خودتان را /start بزنید و شناسه عددی خود را از @userinfobot بگیرید.'
              : 'Create a bot via @BotFather, paste its token below, press /start on your bot, and enter your numeric Chat ID from @userinfobot.'}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] text-slate-300">
                {isFa ? 'توکن ربات تلگرام (Bot Token)' : 'Telegram Bot Token'}
              </label>
              <input
                aria-label={isFa ? 'توکن ربات تلگرام' : 'Telegram bot token'}
                type="password"
                dir="ltr"
                autoComplete="off"
                placeholder={
                  notifyStatus?.telegramConfigured
                    ? isFa
                      ? '•••••••• (ذخیره شده — برای تغییر وارد کنید)'
                      : '•••••••• (stored — enter to replace)'
                    : '123456789:AAH...'
                }
                value={telegramBotToken}
                onChange={(e) => setTelegramBotToken(e.target.value)}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-300">
                {isFa ? 'چت‌آیدی عددی شما (Chat ID)' : 'Telegram Chat ID'}
              </label>
              <input
                aria-label={isFa ? 'شناسه عددی چت تلگرام' : 'Telegram numeric chat ID'}
                type="text"
                dir="ltr"
                placeholder="123456789"
                value={telegramChatId}
                onChange={(e) => setTelegramChatId(e.target.value)}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
          </div>
        </div>

        {/* Webhook Setup */}
        <div className="space-y-2 border border-slate-800/80 bg-[#090F1E]/60 p-3">
          <div className="flex items-center gap-2 text-xs font-bold text-white">
            <Webhook className="h-3.5 w-3.5 text-cyan-500" />
            <span>
              {isFa
                ? '۲. وب‌هوک HTTPS (دیسکورد، n8n، Zapier، بله)'
                : '2. HTTPS Webhook (Discord / n8n / Zapier)'}
            </span>
          </div>
          <input
            aria-label={isFa ? 'نشانی وب‌هوک اعلان‌ها' : 'Notification webhook URL'}
            type="url"
            dir="ltr"
            placeholder="https://discord.com/api/webhooks/..."
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>

        {/* Email Engine: Gmail Primary -> Custom SMTP -> Resend API + Live Diagnostics */}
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
                ] as Array<{ id: EmailPrimaryProvider; labelFa: string; labelEn: string }>
              ).map((opt) => {
                const active = emailPrimaryProvider === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`admin-email-primary-${opt.id}`}
                    onClick={() => setEmailPrimaryProvider(opt.id)}
                    className={`border px-2.5 py-1.5 text-center text-[11px] font-semibold whitespace-nowrap transition-colors ${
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
                  disabled={alertsBusy}
                  onClick={() => void handleClearSmtpConfig()}
                  className="inline-flex h-7 items-center gap-1 border border-amber-400/50 bg-amber-400/15 px-2.5 text-[11px] font-semibold text-amber-200 whitespace-nowrap hover:bg-amber-400/25 disabled:opacity-50"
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
                aria-label={isFa ? 'ایمیل دریافت‌کننده هشدارهای ادمین' : 'Admin alert recipient email'}
                type="email"
                dir="ltr"
                data-testid="admin-notify-email-input"
                placeholder="parsa.vakili84@gmail.com"
                value={notifyEmail}
                onChange={(e) => setNotifyEmail(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                {isFa ? 'نام نمایشی فرستنده (From Name)' : 'Sender Display Name (From Name)'}
              </label>
              <input
                aria-label={isFa ? 'نام نمایشی فرستنده ایمیل' : 'Email sender display name'}
                type="text"
                data-testid="admin-smtp-from-name-input"
                placeholder="Parsa Vakili Store"
                value={smtpFromName}
                onChange={(e) => setSmtpFromName(e.target.value)}
                className={INPUT_CLASS}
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
                    onClick={() => void handleClearSecret('gmail')}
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
                    ۱) در حساب گوگل <span className="font-mono text-cyan-400" dir="ltr">myaccount.google.com/security</span> تایید دومرحله‌ای (2-Step Verification) را روشن کنید.
                  </p>
                  <p>
                    ۲) وارد بخش <span className="font-mono text-cyan-400" dir="ltr">myaccount.google.com/apppasswords</span> شوید، نام دلخواه (مثلاً Store) بنویسید و رمز ۱۶ حرفی ساخته‌شده را کپی و اینجا وارد کنید (فاصله‌ها خودکار حذف می‌شوند — رمز اصلی جیمیل را وارد نکنید).
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold text-slate-200">
                    Quick Gmail App Password Setup (1 minute):
                  </p>
                  <p>
                    1) Enable 2-Step Verification in{' '}
                    <span className="font-mono text-cyan-400">myaccount.google.com/security</span>.
                  </p>
                  <p>
                    2) Open{' '}
                    <span className="font-mono text-cyan-400">myaccount.google.com/apppasswords</span>,
                    generate a 16-character App Password, and paste it below (spaces are stripped automatically; never use your main Google password).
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
                  value={gmailUser}
                  onChange={(e) => setGmailUser(e.target.value)}
                  className={INPUT_CLASS}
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
                  value={gmailAppPassword}
                  onChange={(e) => setGmailAppPassword(e.target.value)}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
            </div>
          </div>

          {/* LIVE DIAGNOSTICS & CUSTOMER TEST EMAIL TOOL */}
          <div
            data-testid="admin-email-diagnostics-box"
            className="space-y-3 border border-cyan-500/30 bg-[#050914] p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-300">
                <Activity className="h-3.5 w-3.5" />
                <span>
                  {isFa
                    ? 'عیب‌یاب زنده اتصال و تست ارسال ایمیل به مشتری'
                    : 'Live Mail Diagnostics & Customer Delivery Test'}
                </span>
              </div>
              <button
                type="button"
                disabled={verifyBusy || alertsBusy}
                data-testid="admin-verify-mail-btn"
                onClick={() => void handleVerifyProviders()}
                className="inline-flex h-7 items-center gap-1.5 border border-cyan-500/50 bg-cyan-500/10 px-2.5 text-[11px] font-semibold text-cyan-300 whitespace-nowrap hover:bg-cyan-500/20 disabled:opacity-50"
              >
                <Activity className={`h-3 w-3 ${verifyBusy ? 'animate-pulse' : ''}`} />
                <span>
                  {verifyBusy
                    ? isFa
                      ? 'در حال بررسی...'
                      : 'Checking...'
                    : isFa
                      ? 'بررسی اتصال سرورها'
                      : 'Verify Connections'}
                </span>
              </button>
            </div>

            {verifyReport && (
              <div
                data-testid="admin-verify-report"
                className="space-y-1.5 text-[11px]"
              >
                {/* Gmail row */}
                <div className="flex flex-wrap items-center justify-between gap-2 border border-slate-800 bg-[#090F1E] px-2.5 py-1.5">
                  <div className="flex items-center gap-1.5">
                    {verifyReport.channels.gmail.ok ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    ) : verifyReport.channels.gmail.configured ||
                      verifyReport.decryptionWarnings.gmail ? (
                      <XCircle className="h-3.5 w-3.5 text-rose-400" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 text-slate-500" />
                    )}
                    <span className="font-semibold text-slate-200">
                      {isFa ? 'جیمیل شخصی' : 'Personal Gmail'}
                    </span>
                    {verifyReport.channels.gmail.user && (
                      <span dir="ltr" className="font-mono text-slate-400">
                        · {verifyReport.channels.gmail.user}
                      </span>
                    )}
                  </div>
                  <div className="font-mono tabular-nums">
                    {verifyReport.channels.gmail.ok ? (
                      <span className="text-emerald-400">
                        {isFa
                          ? `متصل · پورت ${verifyReport.channels.gmail.port} · ${verifyReport.channels.gmail.durationMs}ms`
                          : `Connected · port ${verifyReport.channels.gmail.port} · ${verifyReport.channels.gmail.durationMs}ms`}
                      </span>
                    ) : verifyReport.channels.gmail.configured ||
                      verifyReport.decryptionWarnings.gmail ? (
                      <span className="text-rose-300">
                        {verifyReport.channels.gmail.errorCode || 'failed'}
                      </span>
                    ) : (
                      <span className="text-slate-500">
                        {isFa ? 'تنظیم نشده' : 'Not configured'}
                      </span>
                    )}
                  </div>
                  {!verifyReport.channels.gmail.ok &&
                    (verifyReport.channels.gmail.errorCode ||
                      verifyReport.channels.gmail.errorDetail) && (
                      <div className="w-full space-y-0.5 border-t border-slate-800/80 pt-1 text-[10px]">
                        <p className="text-amber-200">
                          {formatDiagnosticError(
                            verifyReport.channels.gmail.errorCode,
                            isFa
                          )}
                        </p>
                        {verifyReport.channels.gmail.errorDetail && (
                          <p dir="ltr" className="font-mono text-slate-400">
                            {verifyReport.channels.gmail.errorDetail}
                          </p>
                        )}
                      </div>
                    )}
                </div>

                {/* Custom SMTP row */}
                <div className="flex flex-wrap items-center justify-between gap-2 border border-slate-800 bg-[#090F1E] px-2.5 py-1.5">
                  <div className="flex items-center gap-1.5">
                    {verifyReport.channels.smtp.ok ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    ) : verifyReport.channels.smtp.configured ||
                      verifyReport.decryptionWarnings.smtp ? (
                      <XCircle className="h-3.5 w-3.5 text-rose-400" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 text-slate-500" />
                    )}
                    <span className="font-semibold text-slate-200">
                      {isFa ? 'SMTP اختصاصی' : 'Custom SMTP'}
                    </span>
                    {verifyReport.channels.smtp.host && (
                      <span dir="ltr" className="font-mono text-slate-400">
                        · {verifyReport.channels.smtp.host}:
                        {verifyReport.channels.smtp.port}
                      </span>
                    )}
                  </div>
                  <div className="font-mono tabular-nums">
                    {verifyReport.channels.smtp.ok ? (
                      <span className="text-emerald-400">
                        {isFa
                          ? `متصل · ${verifyReport.channels.smtp.durationMs}ms`
                          : `Connected · ${verifyReport.channels.smtp.durationMs}ms`}
                      </span>
                    ) : verifyReport.channels.smtp.configured ||
                      verifyReport.decryptionWarnings.smtp ? (
                      <span className="text-rose-300">
                        {verifyReport.channels.smtp.errorCode || 'failed'}
                      </span>
                    ) : (
                      <span className="text-slate-500">
                        {isFa ? 'غیرفعال' : 'Inactive'}
                      </span>
                    )}
                  </div>
                  {!verifyReport.channels.smtp.ok &&
                    (verifyReport.channels.smtp.errorCode ||
                      verifyReport.channels.smtp.errorDetail) && (
                      <div className="w-full space-y-0.5 border-t border-slate-800/80 pt-1 text-[10px]">
                        <p className="text-amber-200">
                          {formatDiagnosticError(
                            verifyReport.channels.smtp.errorCode,
                            isFa
                          )}
                        </p>
                        {verifyReport.channels.smtp.errorDetail && (
                          <p dir="ltr" className="font-mono text-slate-400">
                            {verifyReport.channels.smtp.errorDetail}
                          </p>
                        )}
                      </div>
                    )}
                </div>

                {/* Resend row */}
                <div className="flex flex-wrap items-center justify-between gap-2 border border-slate-800 bg-[#090F1E] px-2.5 py-1.5">
                  <div className="flex items-center gap-1.5">
                    {verifyReport.channels.resend.configured &&
                    !verifyReport.channels.resend.sandboxOnly ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    ) : verifyReport.channels.resend.configured ? (
                      <AlertCircle className="h-3.5 w-3.5 text-amber-400" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 text-slate-500" />
                    )}
                    <span className="font-semibold text-slate-200">Resend API</span>
                  </div>
                  <div className="font-mono text-[10px]">
                    {verifyReport.channels.resend.configured ? (
                      verifyReport.channels.resend.sandboxOnly ? (
                        <span className="text-amber-300">
                          {isFa
                            ? 'حالت تستی (فقط ایمیل ادمین)'
                            : 'Sandbox (admin only)'}
                        </span>
                      ) : (
                        <span className="text-emerald-400">
                          {verifyReport.channels.resend.from}
                        </span>
                      )
                    ) : (
                      <span className="text-slate-500">
                        {isFa ? 'تنظیم نشده' : 'Not configured'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Send Live Test Email to an External Customer Address */}
            <div className="space-y-2 pt-1">
              <label className="block text-[11px] font-medium text-slate-300">
                {isFa
                  ? 'ارسال ایمیل آزمایشی خرید و پیش‌فاکتور به یک آدرس ایمیل مشتری (غیر از ایمیل ادمین):'
                  : 'Send a sample Customer Order & Proforma Invoice email to a customer address:'}
              </label>
              <div className="flex flex-wrap gap-2 sm:flex-nowrap">
                <input
                  aria-label={isFa ? 'ایمیل مشتری برای ارسال آزمایشی' : 'Customer email for test send'}
                  type="email"
                  dir="ltr"
                  data-testid="admin-customer-test-email-input"
                  placeholder="customer@example.com"
                  value={customerTestEmail}
                  onChange={(e) => setCustomerTestEmail(e.target.value)}
                  className={`${INPUT_CLASS} flex-1 font-mono`}
                />
                <button
                  type="button"
                  disabled={customerTestBusy || alertsBusy}
                  data-testid="admin-customer-test-btn"
                  onClick={() => void handleSendCustomerTest()}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 border border-emerald-500/50 bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-300 whitespace-nowrap hover:bg-emerald-500/25 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>
                    {customerTestBusy
                      ? isFa
                        ? 'در حال ارسال...'
                        : 'Sending...'
                      : isFa
                        ? 'ارسال تست مشتری'
                        : 'Send Customer Test'}
                  </span>
                </button>
              </div>

              {customerTestResult && (
                <div
                  data-testid="admin-customer-test-result"
                  className={`space-y-1 border px-3 py-2 text-[11px] ${
                    customerTestResult.sent
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                  }`}
                >
                  {customerTestResult.sent ? (
                    <div className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      <div className="space-y-0.5">
                        <p className="font-semibold">
                          {isFa
                            ? `ایمیل نمونه خرید و پیش‌فاکتور با موفقیت به ${customerTestResult.recipient} ارسال شد.`
                            : `Sample customer order & proforma invoice delivered to ${customerTestResult.recipient}.`}
                        </p>
                        <p className="font-mono text-[10px] text-emerald-300/90">
                          {isFa ? 'سرویس:' : 'Channel:'}{' '}
                          {channelDisplayName(customerTestResult.channel || '', isFa)}
                          {customerTestResult.senderUsed
                            ? ` · ${isFa ? 'فرستنده:' : 'From:'} ${customerTestResult.senderUsed}`
                            : ''}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2">
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                      <div className="space-y-1">
                        <p className="font-semibold">
                          {formatDiagnosticError(customerTestResult.errorCode, isFa)}
                        </p>
                        {customerTestResult.attemptedChannels &&
                          customerTestResult.attemptedChannels.length > 0 && (
                            <p className="font-mono text-[10px] text-rose-300/90">
                              {isFa ? 'سرویس‌های بررسی‌شده:' : 'Attempted:'}{' '}
                              {customerTestResult.attemptedChannels
                                .map((c) => channelDisplayName(c, isFa))
                                .join(' → ')}
                            </p>
                          )}
                        {customerTestResult.errorDetail && (
                          <p
                            dir="ltr"
                            className="border border-rose-500/30 bg-[#050914] px-2 py-1 font-mono text-[10px] text-rose-200"
                          >
                            {customerTestResult.errorDetail}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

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
                {(smtpHost || smtpUser || notifyStatus?.smtpHasPassword) &&
                  !notifyStatus?.envOverrides?.smtp && (
                    <button
                      type="button"
                      disabled={alertsBusy}
                      data-testid="admin-clear-smtp-config-btn"
                      onClick={() => void handleClearSmtpConfig()}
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
                {notifyStatus?.smtpHasPassword &&
                  !notifyStatus?.envOverrides?.smtp && (
                    <button
                      type="button"
                      onClick={() => void handleClearSecret('smtp')}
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
                  value={smtpHost}
                  onChange={(e) => setSmtpHost(e.target.value)}
                  className={`${INPUT_CLASS} font-mono`}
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
                        setSmtpPort('465');
                        setSmtpSecure('ssl');
                      }}
                      className="border border-slate-700 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 hover:border-cyan-500 hover:text-cyan-300"
                    >
                      465
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSmtpPort('587');
                        setSmtpSecure('starttls');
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
                  value={smtpPort}
                  onChange={(e) => setSmtpPort(e.target.value)}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
              </div>

              <div className="sm:col-span-3">
                <label className="mb-1 block text-[11px] text-slate-300">
                  {isFa ? 'امنیت اتصال (TLS)' : 'Encryption'}
                </label>
                <select
                  aria-label={isFa ? 'روش رمزنگاری اتصال SMTP' : 'SMTP connection encryption'}
                  data-testid="admin-smtp-secure-select"
                  value={smtpSecure}
                  onChange={(e) => setSmtpSecure(e.target.value as SmtpSecureMode)}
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
                  value={smtpUser}
                  onChange={(e) => setSmtpUser(e.target.value)}
                  className={`${INPUT_CLASS} font-mono`}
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
                  value={smtpPass}
                  onChange={(e) => setSmtpPass(e.target.value)}
                  className={`${INPUT_CLASS} font-mono`}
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
                  value={smtpFromEmail}
                  onChange={(e) => setSmtpFromEmail(e.target.value)}
                  className={INPUT_CLASS}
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
                    onClick={() => void handleClearSecret('resend')}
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
              value={resendApiKey}
              onChange={(e) => setResendApiKey(e.target.value)}
              className={`${INPUT_CLASS} font-mono`}
            />
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-800/80 pt-3">
          <button
            type="submit"
            disabled={alertsBusy}
            data-testid="admin-save-alerts-btn"
            className="inline-flex h-8 items-center gap-1.5 bg-[#10B981] px-4 text-xs font-semibold text-[#02040a] transition-colors hover:bg-emerald-400 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>
              {alertsBusy
                ? isFa
                  ? 'در حال ذخیره...'
                  : 'Saving...'
                : isFa
                  ? 'ذخیره تنظیمات اطلاع‌رسانی'
                  : 'Save Alert Settings'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};
