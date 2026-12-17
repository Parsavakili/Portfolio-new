import React, { useCallback, useEffect, useState } from 'react';
import { useSiteSettingsStore } from '../../store/useSiteSettingsStore';
import {
  parseMoneyInput,
  type CustomerTestResponse,
  type EmailPrimaryProvider,
  type NotificationStatusResponse,
  type SmtpSecureMode,
  type VerifyProvidersResponse,
} from './storeAlertsTypes';

export function useStoreAlertsController(isFa: boolean) {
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
    if (trimmedLink && !/^https?:\/\//i.test(trimmedLink)) {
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
      shippingPostToman: parseMoneyInput(
        shippingPostToman,
        settings.shippingPostToman
      ),
      shippingExpressToman: parseMoneyInput(
        shippingExpressToman,
        settings.shippingExpressToman
      ),
      shippingPostUsd: parseMoneyInput(
        shippingPostUsd,
        settings.shippingPostUsd
      ),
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
          ...(resendApiKey.trim() ? { resendApiKey: resendApiKey.trim() } : {}),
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
        isFa
          ? 'خطای شبکه در بررسی اتصال سرور ایمیل.'
          : 'Network error verifying mail servers.'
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
        errorDetail: isFa
          ? 'خطای شبکه در ارتباط با سرور'
          : 'Network error contacting API',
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

  return {
    saveBusy,
    bankName,
    setBankName,
    cardHolder,
    setCardHolder,
    cardNumber,
    setCardNumber,
    iban,
    setIban,
    paymentLink,
    setPaymentLink,
    shippingPostToman,
    setShippingPostToman,
    shippingExpressToman,
    setShippingExpressToman,
    shippingPostUsd,
    setShippingPostUsd,
    shippingExpressUsd,
    setShippingExpressUsd,
    freeThresholdToman,
    setFreeThresholdToman,
    freeThresholdUsd,
    setFreeThresholdUsd,
    payInstructionsEn,
    setPayInstructionsEn,
    payInstructionsFa,
    setPayInstructionsFa,
    supportWhatsapp,
    setSupportWhatsapp,
    paymentNotice,
    paymentError,
    notifyStatus,
    telegramBotToken,
    setTelegramBotToken,
    telegramChatId,
    setTelegramChatId,
    webhookUrl,
    setWebhookUrl,
    smtpHost,
    setSmtpHost,
    smtpPort,
    setSmtpPort,
    smtpSecure,
    setSmtpSecure,
    smtpUser,
    setSmtpUser,
    smtpPass,
    setSmtpPass,
    smtpFromEmail,
    setSmtpFromEmail,
    smtpFromName,
    setSmtpFromName,
    gmailUser,
    setGmailUser,
    gmailAppPassword,
    setGmailAppPassword,
    resendApiKey,
    setResendApiKey,
    emailPrimaryProvider,
    setEmailPrimaryProvider,
    notifyEmail,
    setNotifyEmail,
    alertsBusy,
    testBusy,
    verifyBusy,
    verifyReport,
    customerTestEmail,
    setCustomerTestEmail,
    customerTestBusy,
    customerTestResult,
    alertsNotice,
    alertsError,
    handleSavePaymentDetails,
    handleSaveAlerts,
    handleClearSecret,
    handleClearSmtpConfig,
    handleVerifyProviders,
    handleSendCustomerTest,
    handleTestAlert,
  };
}

export type StoreAlertsController = ReturnType<typeof useStoreAlertsController>;
