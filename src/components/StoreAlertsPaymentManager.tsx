import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Check,
  CreditCard,
  Mail,
  Save,
  Send,
  Server,
  Webhook,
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
  gmailConfigured?: boolean;
  gmailUser?: string;
  resendConfigured?: boolean;
  resendSandboxOnly?: boolean;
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
  const [notifyEmail, setNotifyEmail] = useState('');

  const [alertsBusy, setAlertsBusy] = useState(false);
  const [testBusy, setTestBusy] = useState(false);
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
      setTelegramBotToken('');
      setSmtpPass('');
      setGmailAppPassword('');
      setResendApiKey('');
      setAlertsNotice(
        isFa
          ? 'تنظیمات SMTP و اطلاع‌رسانی با موفقیت روی سرور ذخیره شد.'
          : 'Server SMTP & alert channels updated successfully.'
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
            ? ' هشدار: Resend در حالت تستی است و فقط به ایمیل خودتان ارسال می‌کند؛ برای ارسال به ایمیل مشتریان، SMTP یا جیمیل App Password را ذخیره کنید.'
            : ' Note: Resend is in sandbox mode (owner email only); configure SMTP or Gmail App Password to deliver emails to customers.'
          : '';
        setAlertsNotice(
          isFa
            ? `پیام تست با موفقیت از طریق (${sent.join('، ')}) ارسال شد.${sandboxWarn}${
                errs.length > 0 ? ` خطاها: ${errs.join('، ')}` : ''
              }`
            : `Test alert delivered via: ${sent.join(', ')}.${sandboxWarn}${
                errs.length > 0 ? ` Errors: ${errs.join(', ')}` : ''
              }`
        );
      } else {
        setAlertsError(
          errs.length > 0
            ? isFa
              ? `ارسال ناموفق (${errs.join('، ')}). توکن/چت‌آیدی یا لینک وب‌هوک را بررسی کنید.`
              : `Test alert failed (${errs.join(', ')}). Check your tokens or webhook URL.`
            : isFa
              ? 'هنوز هیچ کانال اطلاع‌رسانی فعالی تنظیم نشده است. ابتدا توکن و Chat ID تلگرام یا وب‌هوک را ذخیره کنید.'
              : 'No active alert channel configured yet. Save Telegram, Webhook, or Resend credentials first.'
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
              rows={3}
              dir="rtl"
              maxLength={800}
              placeholder={isFa ? 'مثلاً: پس از واریز، ۴ رقم آخر کارت مبدا را ثبت کنید.' : ''}
              value={payInstructionsFa}
              onChange={(e) => setPayInstructionsFa(e.target.value)}
              className={INPUT_CLASS}
            />
            <textarea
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

        {/* Channel Status Summary */}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <div className="border border-slate-800 bg-[#090F1E] px-3 py-2 text-[11px]">
            <p className="font-semibold text-slate-300">
              {isFa ? 'سرور SMTP اختصاصی' : 'Custom SMTP'}
            </p>
            <p
              data-testid="admin-smtp-status-text"
              className={`mt-0.5 truncate font-mono tabular-nums ${
                notifyStatus?.smtpConfigured
                  ? 'text-emerald-400'
                  : 'text-slate-500'
              }`}
            >
              {notifyStatus?.smtpConfigured
                ? `${notifyStatus.smtpHost || 'SMTP'}:${notifyStatus.smtpPort || 587}`
                : isFa
                  ? 'تنظیم نشده'
                  : 'Not set'}
              {notifyStatus?.envOverrides?.smtp ? ' (ENV)' : ''}
            </p>
          </div>
          <div className="border border-slate-800 bg-[#090F1E] px-3 py-2 text-[11px]">
            <p className="font-semibold text-slate-300">
              {isFa ? 'جیمیل شخصی' : 'Gmail SMTP'}
            </p>
            <p
              className={`mt-0.5 font-mono ${
                notifyStatus?.gmailConfigured
                  ? 'text-emerald-400'
                  : 'text-slate-500'
              }`}
            >
              {notifyStatus?.gmailConfigured
                ? isFa
                  ? 'فعال'
                  : 'Active'
                : isFa
                  ? 'تنظیم نشده'
                  : 'Not set'}
              {notifyStatus?.envOverrides?.gmail ? ' (ENV)' : ''}
            </p>
          </div>
          <div className="border border-slate-800 bg-[#090F1E] px-3 py-2 text-[11px]">
            <p className="font-semibold text-slate-300">
              {isFa ? 'سرویس Resend' : 'Resend API'}
            </p>
            <p
              className={`mt-0.5 font-mono ${
                notifyStatus?.resendConfigured
                  ? 'text-emerald-400'
                  : 'text-slate-500'
              }`}
            >
              {notifyStatus?.resendConfigured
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
            type="url"
            dir="ltr"
            placeholder="https://discord.com/api/webhooks/..."
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>

        {/* Email Engine: Custom SMTP -> Gmail SMTP -> Resend API */}
        <div className="space-y-4 border border-slate-800/80 bg-[#090F1E]/60 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <Mail className="h-3.5 w-3.5 text-emerald-400" />
              <span>
                {isFa
                  ? '۳. ارسال ایمیل برای خریدار و ادمین (SMTP اختصاصی / جیمیل / Resend)'
                  : '3. Customer & Admin Email Engine (Custom SMTP / Gmail / Resend)'}
              </span>
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-400">
            {isFa
              ? 'ایمیل‌های دوزبانه (فارسی + انگلیسی) در تمام مراحل خرید (ثبت سفارش، ثبت رسید، تأیید و فاکتور رسمی، تغییر وضعیت ارسال و پاسخ ادمین) برای خریدار و هشدارهای سفارش برای ادمین ارسال می‌شوند. اولویت ارسال: SMTP اختصاصی ← جیمیل ← Resend.'
              : 'Bilingual (Persian + English) emails are sent to customers at every stage (order placed, payment receipt, verified invoice, shipping updates, admin replies) and to the admin on store events. Priority: Custom SMTP → Gmail → Resend.'}
          </p>

          {notifyStatus?.resendSandboxOnly && (
            <div
              data-testid="admin-resend-sandbox-warning"
              className="flex items-start gap-2 border border-amber-500/50 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>
                {isFa
                  ? 'هشدار مهم ایمیل مشتریان: اکنون فقط Resend با آدرس تستی (onboarding@resend.dev) فعال است. Resend پیام تست را به ایمیل خودتان می‌فرستد، اما ارسال ایمیل خرید و فاکتور به ایمیل مشتریان را مسدود می‌کند! برای ارسال قطعی ایمیل به مشتریان، همین پایین «روش الف (SMTP اختصاصی)» یا «روش ب (جیمیل با رمز ۱۶ رقمی App Password)» را ذخیره کنید.'
                  : 'Important: Resend is running in sandbox mode (onboarding@resend.dev), which delivers test alerts to your admin email only and blocks customer purchase/invoice emails. Configure Custom SMTP (Option A) or Gmail App Password (Option B) below so customers receive order and invoice emails.'}
              </span>
            </div>
          )}

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-300">
              {isFa
                ? 'ایمیل دریافت‌کننده هشدارهای ادمین (سفارش جدید، رسید و پیام مشتری)'
                : 'Admin Alert Recipient Email'}
            </label>
            <input
              type="email"
              dir="ltr"
              data-testid="admin-notify-email-input"
              placeholder="parsa.vakili84@gmail.com"
              value={notifyEmail}
              onChange={(e) => setNotifyEmail(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          {/* 3A: Custom SMTP Server (Primary) */}
          <div className="space-y-3 border-t border-slate-800 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                <Server className="h-3.5 w-3.5" />
                <span>
                  {isFa
                    ? 'روش الف: سرور SMTP اختصاصی (پیشنهادی — دامنه شخصی، Mailgun، Brevo، Zoho، cPanel)'
                    : 'Option A: Custom SMTP Server (Recommended — Domain Mail, Mailgun, Brevo, Zoho, cPanel)'}
                </span>
              </div>
              {notifyStatus?.smtpHasPassword &&
                !notifyStatus?.envOverrides?.smtp && (
                  <button
                    type="button"
                    onClick={() => void handleClearSecret('smtp')}
                    className="text-[11px] text-rose-400 hover:underline"
                  >
                    {isFa ? 'حذف رمز SMTP' : 'Clear SMTP Password'}
                  </button>
                )}
            </div>

            {notifyStatus?.envOverrides?.smtp && (
              <p className="border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1.5 font-mono text-[11px] text-cyan-300">
                {isFa
                  ? 'متغیرهای محیطی Vercel (SMTP_HOST و ...) فعال هستند و بر مقادیر ذخیره شده در پنل اولویت دارند.'
                  : 'Vercel environment variables (SMTP_HOST, etc.) are active and take priority over panel values.'}
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <label className="mb-1 block text-[11px] text-slate-300">
                  {isFa ? 'آدرس سرور (SMTP Host)' : 'SMTP Host'}
                </label>
                <input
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
                  data-testid="admin-smtp-secure-select"
                  value={smtpSecure}
                  onChange={(e) => setSmtpSecure(e.target.value as SmtpSecureMode)}
                  className={INPUT_CLASS}
                >
                  <option value="auto">
                    {isFa ? 'خودکار (Auto)' : 'Auto (465 SSL / 587 TLS)'}
                  </option>
                  <option value="ssl">SSL / TLS (465)</option>
                  <option value="starttls">STARTTLS (587)</option>
                </select>
              </div>

              <div className="sm:col-span-6">
                <label className="mb-1 block text-[11px] text-slate-300">
                  {isFa ? 'نام کاربری SMTP (Username)' : 'SMTP Username'}
                </label>
                <input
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

              <div className="sm:col-span-6">
                <label className="mb-1 block text-[11px] text-slate-300">
                  {isFa ? 'رمز عبور SMTP (Password)' : 'SMTP Password'}
                </label>
                <input
                  type="password"
                  dir="ltr"
                  autoComplete="new-password"
                  data-testid="admin-smtp-pass-input"
                  placeholder={
                    notifyStatus?.smtpHasPassword
                      ? isFa
                        ? '•••••••••••• (ذخیره شده — برای تغییر وارد کنید)'
                        : '•••••••••••• (stored — enter to replace)'
                      : 'SMTP password / secret'
                  }
                  value={smtpPass}
                  onChange={(e) => setSmtpPass(e.target.value)}
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>

              <div className="sm:col-span-6">
                <label className="mb-1 block text-[11px] text-slate-300">
                  {isFa ? 'ایمیل فرستنده (From Email)' : 'From Email'}
                </label>
                <input
                  type="email"
                  dir="ltr"
                  data-testid="admin-smtp-from-email-input"
                  placeholder="orders@yourdomain.com"
                  value={smtpFromEmail}
                  onChange={(e) => setSmtpFromEmail(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="sm:col-span-6">
                <label className="mb-1 block text-[11px] text-slate-300">
                  {isFa ? 'نام نمایشی فرستنده (From Name)' : 'From Name'}
                </label>
                <input
                  type="text"
                  data-testid="admin-smtp-from-name-input"
                  placeholder="Parsa Vakili Store"
                  value={smtpFromName}
                  onChange={(e) => setSmtpFromName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-slate-400">
              {isFa
                ? 'در Vercel می‌توانید همین مقادیر را با متغیرهای SMTP_HOST، SMTP_PORT، SMTP_SECURE، SMTP_USER، SMTP_PASS، SMTP_FROM_EMAIL و SMTP_FROM_NAME تنظیم کنید تا اولویت داشته باشند.'
                : 'In Vercel, you can also set SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, SMTP_FROM_EMAIL, and SMTP_FROM_NAME to override panel values.'}
            </p>
          </div>

          {/* 3B: Personal Gmail SMTP */}
          <div className="space-y-2 border-t border-slate-800 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-cyan-300">
                {isFa
                  ? 'روش ب: جیمیل شخصی (پشتیبان — ارسال همراه با عکس پیوست رسید مشتری)'
                  : 'Option B: Personal Gmail SMTP (Fallback — includes receipt photo attachment)'}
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
            <p className="text-[11px] leading-relaxed text-slate-400">
              {isFa
                ? 'در حساب گوگل وارد بخش Security ← 2-Step Verification ← App Passwords شوید و یک رمز ۱۶ کاراکتری بسازید. (رمز اصلی اکانت گوگل را وارد نکنید)'
                : 'In Google Account → Security → 2-Step Verification → App Passwords, generate a 16-character App Password (never enter your main Google password).'}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="email"
                dir="ltr"
                data-testid="admin-gmail-user-input"
                placeholder="parsa.vakili84@gmail.com"
                value={gmailUser}
                onChange={(e) => setGmailUser(e.target.value)}
                className={INPUT_CLASS}
              />
              <input
                type="password"
                dir="ltr"
                autoComplete="off"
                data-testid="admin-gmail-pass-input"
                placeholder={
                  notifyStatus?.gmailConfigured
                    ? isFa
                      ? '•••••••••••• (ذخیره شده — برای تغییر وارد کنید)'
                      : '•••••••••••• (stored — enter to replace)'
                    : 'Gmail App Password (16 chars)'
                }
                value={gmailAppPassword}
                onChange={(e) => setGmailAppPassword(e.target.value)}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
          </div>

          {/* 3C: Resend API */}
          <div className="space-y-2 border-t border-slate-800 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-slate-300">
                {isFa
                  ? 'روش ج: سرویس Resend API (گزینه پشتیبان HTTPS)'
                  : 'Option C: Resend HTTPS API (Fallback)'}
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
