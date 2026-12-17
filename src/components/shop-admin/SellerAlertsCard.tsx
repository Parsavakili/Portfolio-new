import React from 'react';
import { AlertCircle, Bell, Check, Save, Send, Webhook } from 'lucide-react';
import { EmailEngineConfigSection } from './EmailEngineConfigSection';
import { ALERTS_INPUT_CLASS } from './storeAlertsTypes';
import type { StoreAlertsController } from './useStoreAlertsController';

interface SellerAlertsCardProps {
  isFa: boolean;
  ctrl: StoreAlertsController;
}

export const SellerAlertsCard: React.FC<SellerAlertsCardProps> = ({
  isFa,
  ctrl,
}) => {
  const { notifyStatus } = ctrl;

  return (
    <form
      onSubmit={ctrl.handleSaveAlerts}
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
          disabled={ctrl.testBusy || ctrl.alertsBusy}
          onClick={() => void ctrl.handleTestAlert()}
          data-testid="admin-test-alert-btn"
          className="inline-flex h-8 items-center gap-1.5 border border-amber-400/50 bg-amber-400/10 px-3 text-xs font-semibold text-amber-300 hover:bg-amber-400/20 disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          <span>
            {ctrl.testBusy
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
            {notifyStatus?.envOverrides?.email &&
            !notifyStatus?.envOverrides?.smtp &&
            !notifyStatus?.envOverrides?.gmail
              ? ' (ENV)'
              : ''}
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

      {ctrl.alertsNotice && (
        <div className="flex items-center gap-2 border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          <Check className="h-4 w-4 shrink-0" />
          <span>{ctrl.alertsNotice}</span>
        </div>
      )}
      {ctrl.alertsError && (
        <div className="flex items-center gap-2 border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{ctrl.alertsError}</span>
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
                onClick={() => void ctrl.handleClearSecret('telegram')}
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
              value={ctrl.telegramBotToken}
              onChange={(e) => ctrl.setTelegramBotToken(e.target.value)}
              className={`${ALERTS_INPUT_CLASS} font-mono`}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-300">
              {isFa ? 'چت‌آیدی عددی شما (Chat ID)' : 'Telegram Chat ID'}
            </label>
            <input
              aria-label={
                isFa ? 'شناسه عددی چت تلگرام' : 'Telegram numeric chat ID'
              }
              type="text"
              dir="ltr"
              placeholder="123456789"
              value={ctrl.telegramChatId}
              onChange={(e) => ctrl.setTelegramChatId(e.target.value)}
              className={`${ALERTS_INPUT_CLASS} font-mono`}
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
          value={ctrl.webhookUrl}
          onChange={(e) => ctrl.setWebhookUrl(e.target.value)}
          className={`${ALERTS_INPUT_CLASS} font-mono`}
        />
      </div>

      {/* Email Engine: Gmail Primary -> Custom SMTP -> Resend API + Live Diagnostics */}
      <EmailEngineConfigSection isFa={isFa} ctrl={ctrl} />

      <div className="flex justify-end border-t border-slate-800/80 pt-3">
        <button
          type="submit"
          disabled={ctrl.alertsBusy}
          data-testid="admin-save-alerts-btn"
          className="inline-flex h-8 items-center gap-1.5 bg-[#10B981] px-4 text-xs font-semibold text-[#02040a] transition-colors hover:bg-emerald-400 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          <span>
            {ctrl.alertsBusy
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
  );
};
