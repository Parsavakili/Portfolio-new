import React from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Send,
  XCircle,
} from 'lucide-react';
import {
  ALERTS_INPUT_CLASS,
  channelDisplayName,
  formatDiagnosticError,
} from './storeAlertsTypes';
import type { StoreAlertsController } from './useStoreAlertsController';

interface MailDiagnosticsBoxProps {
  isFa: boolean;
  ctrl: StoreAlertsController;
}

export const MailDiagnosticsBox: React.FC<MailDiagnosticsBoxProps> = ({
  isFa,
  ctrl,
}) => {
  const { verifyReport, customerTestResult } = ctrl;

  return (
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
          disabled={ctrl.verifyBusy || ctrl.alertsBusy}
          data-testid="admin-verify-mail-btn"
          onClick={() => void ctrl.handleVerifyProviders()}
          className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap border border-cyan-500/50 bg-cyan-500/10 px-2.5 text-[11px] font-semibold text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-50"
        >
          <Activity
            className={`h-3 w-3 ${ctrl.verifyBusy ? 'animate-pulse' : ''}`}
          />
          <span>
            {ctrl.verifyBusy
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
        <div data-testid="admin-verify-report" className="space-y-1.5 text-[11px]">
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
            aria-label={
              isFa
                ? 'ایمیل مشتری برای ارسال آزمایشی'
                : 'Customer email for test send'
            }
            type="email"
            dir="ltr"
            data-testid="admin-customer-test-email-input"
            placeholder="customer@example.com"
            value={ctrl.customerTestEmail}
            onChange={(e) => ctrl.setCustomerTestEmail(e.target.value)}
            className={`${ALERTS_INPUT_CLASS} flex-1 font-mono`}
          />
          <button
            type="button"
            disabled={ctrl.customerTestBusy || ctrl.alertsBusy}
            data-testid="admin-customer-test-btn"
            onClick={() => void ctrl.handleSendCustomerTest()}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap border border-emerald-500/50 bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>
              {ctrl.customerTestBusy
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
  );
};
