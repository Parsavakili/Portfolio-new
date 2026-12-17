import React from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  CreditCard,
  KeyRound,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import {
  PAYMENT_METHOD_LABELS,
  SHIPPING_RATES,
  normalizeDigitsForPhone,
} from '../../shop/shopLogic';
import type { PaymentMethod } from '../../shop/shopTypes';
import {
  CHECKOUT_INPUT_CLASS,
  type CartCheckoutController,
} from './useCartCheckoutController';

interface CheckoutFormStepProps {
  controller: CartCheckoutController;
}

export const CheckoutFormStep: React.FC<CheckoutFormStepProps> = ({
  controller,
}) => {
  const {
    isFa,
    t,
    checkoutError,
    form,
    setForm,
    fieldErrors,
    setFieldErrors,
    isEmailVerified,
    otpVerifiedEmail,
    setOtpVerifiedToken,
    setOtpVerifiedEmail,
    otpChallengeToken,
    setOtpChallengeToken,
    otpCodeInput,
    setOtpCodeInput,
    otpSendBusy,
    otpVerifyBusy,
    otpError,
    setOtpError,
    otpNotice,
    setOtpNotice,
    otpCooldownSec,
    availableShippingMethods,
    setShippingMethod,
    resolvedFormattedCard,
    resolvedBankName,
    resolvedCardHolder,
    resolvedIban,
    resolvedGatewayLink,
    copiedCard,
    handleCopyText,
    handleSendEmailOtp,
    handleVerifyEmailOtp,
    handleCheckoutSubmit,
  } = controller;

  return (
    <form
      id="shop-checkout-form"
      onSubmit={handleCheckoutSubmit}
      className="space-y-4"
    >
      {checkoutError && (
        <div
          role="alert"
          aria-live="assertive"
          className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
          <span>{checkoutError}</span>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor="checkout-name"
            className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            {t.shop.customerName} *
          </label>
          <input
            id="checkout-name"
            type="text"
            required
            placeholder={isFa ? 'مثلاً علی رضایی' : 'e.g. Ali Rezaei'}
            aria-invalid={Boolean(fieldErrors.customerName)}
            aria-describedby={
              fieldErrors.customerName ? 'checkout-name-error' : undefined
            }
            value={form.customerName}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, customerName: e.target.value }))
            }
            className={CHECKOUT_INPUT_CLASS}
          />
          {fieldErrors.customerName && (
            <p
              id="checkout-name-error"
              role="alert"
              className="mt-1 text-[11px] text-rose-500"
            >
              {fieldErrors.customerName}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="checkout-phone"
            className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            {t.shop.phone} *
          </label>
          <input
            id="checkout-phone"
            type="tel"
            dir="ltr"
            required
            placeholder="09123456789"
            aria-invalid={Boolean(fieldErrors.phone)}
            aria-describedby={
              fieldErrors.phone ? 'checkout-phone-error' : undefined
            }
            value={form.phone}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, phone: e.target.value }))
            }
            className={CHECKOUT_INPUT_CLASS}
          />
          {fieldErrors.phone && (
            <p
              id="checkout-phone-error"
              role="alert"
              className="mt-1 text-[11px] text-rose-500"
            >
              {fieldErrors.phone}
            </p>
          )}
        </div>
      </div>

      <div className="lg-tile--adaptive space-y-2.5 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="checkout-email"
            className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
          >
            {t.shop.email} *
          </label>
          {isEmailVerified && (
            <span
              data-testid="checkout-email-verified-badge"
              className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{isFa ? 'ایمیل تأیید شد' : 'Verified'}</span>
            </span>
          )}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="checkout-email"
            aria-invalid={Boolean(fieldErrors.email || otpError)}
            aria-describedby={
              [
                fieldErrors.email ? 'checkout-email-error' : '',
                otpError ? 'checkout-otp-error' : '',
              ]
                .filter(Boolean)
                .join(' ') || undefined
            }
            data-testid="checkout-email-input"
            type="email"
            dir="ltr"
            required
            placeholder="name@example.com"
            value={form.email}
            onChange={(e) => {
              const nextEmail = e.target.value;
              setForm((prev) => ({ ...prev, email: nextEmail }));
              if (nextEmail.trim().toLowerCase() !== otpVerifiedEmail) {
                setOtpVerifiedToken('');
                setOtpVerifiedEmail('');
              }
              setOtpChallengeToken('');
              setOtpCodeInput('');
              setOtpError(null);
              setOtpNotice(null);
              setFieldErrors((prev) => ({ ...prev, email: undefined }));
            }}
            className={`${CHECKOUT_INPUT_CLASS} flex-1`}
          />

          {!isEmailVerified && (
            <button
              type="button"
              disabled={otpSendBusy || otpCooldownSec > 0 || !form.email.trim()}
              onClick={() => void handleSendEmailOtp()}
              data-testid="checkout-send-otp-btn"
              className="lg-btn--prominent inline-flex h-9.5 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-[11px] font-semibold disabled:opacity-50"
            >
              <Mail className="h-3.5 w-3.5 shrink-0" />
              <span>
                {otpSendBusy
                  ? isFa
                    ? 'در حال ارسال...'
                    : 'Sending...'
                  : otpCooldownSec > 0
                    ? isFa
                      ? `ارسال مجدد (${otpCooldownSec}s)`
                      : `Resend (${otpCooldownSec}s)`
                    : otpChallengeToken
                      ? isFa
                        ? 'ارسال مجدد کد'
                        : 'Resend Code'
                      : isFa
                        ? 'ارسال کد ورود'
                        : 'Send Code'}
              </span>
            </button>
          )}
        </div>

        {!isEmailVerified && (
          <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
            {isFa
              ? 'برای ادامه خرید و اطمینان از ارسال فاکتور رسمی، ابتدا کد ورود ۶ رقمی به این ایمیل ارسال و بررسی می‌شود.'
              : 'A 6-digit verification code will be sent to this email and checked before you can proceed.'}
          </p>
        )}

        {otpNotice && !isEmailVerified && (
          <p
            role="status"
            aria-live="polite"
            className="rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-2 text-[11px] text-cyan-800 dark:text-cyan-200"
          >
            {otpNotice}
          </p>
        )}

        {!isEmailVerified && otpChallengeToken && (
          <div className="space-y-2 border-t border-slate-200/70 pt-2.5 dark:border-white/10">
            <label
              htmlFor="checkout-otp-code"
              className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-800 dark:text-slate-200"
            >
              <KeyRound className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
              <span>
                {isFa
                  ? 'کد ورود ۶ رقمی ارسال‌شده به ایمیل را وارد کنید:'
                  : 'Enter the 6-digit code sent to your email:'}
              </span>
            </label>
            <div className="flex gap-2">
              <input
                id="checkout-otp-code"
                data-testid="checkout-otp-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                dir="ltr"
                maxLength={6}
                placeholder="123456"
                value={otpCodeInput}
                onChange={(e) => {
                  const clean = normalizeDigitsForPhone(e.target.value).slice(
                    0,
                    6
                  );
                  setOtpCodeInput(clean);
                  setOtpError(null);
                }}
                className={`${CHECKOUT_INPUT_CLASS} flex-1 text-center font-mono text-base sm:text-sm font-bold tracking-[0.35em]`}
              />
              <button
                type="button"
                disabled={otpVerifyBusy || otpCodeInput.length !== 6}
                onClick={() => void handleVerifyEmailOtp()}
                data-testid="checkout-verify-otp-btn"
                className="lg-btn--prominent inline-flex h-9.5 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-4 text-xs font-semibold disabled:opacity-50"
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {otpVerifyBusy
                    ? isFa
                      ? 'بررسی...'
                      : 'Checking...'
                    : isFa
                      ? 'تأیید و ورود'
                      : 'Verify'}
                </span>
              </button>
            </div>
          </div>
        )}

        {isEmailVerified && (
          <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
            {isFa
              ? 'هویت ایمیل شما با موفقیت تأیید شد. فاکتور و وضعیت سفارش به همین ایمیل ارسال می‌شود.'
              : 'Your email is verified. Order confirmation and invoices will be sent here.'}
          </p>
        )}

        {otpError && (
          <p
            id="checkout-otp-error"
            role="alert"
            data-testid="checkout-otp-error"
            className="flex items-center gap-1.5 text-[11px] text-rose-500"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{otpError}</span>
          </p>
        )}

        {fieldErrors.email && (
          <p
            id="checkout-email-error"
            role="alert"
            data-testid="checkout-email-error"
            className="flex items-center gap-1.5 text-[11px] text-rose-500"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{fieldErrors.email}</span>
          </p>
        )}
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
          {t.shop.shippingMethod}
        </label>
        <div
          className={`grid gap-2 ${
            availableShippingMethods.length === 2
              ? 'sm:grid-cols-2'
              : 'sm:grid-cols-3'
          }`}
        >
          {availableShippingMethods.map((m) => {
            const rate = SHIPPING_RATES[m];
            const active = form.shippingMethod === m;
            return (
              <button
                key={m}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setShippingMethod(m);
                  setForm((prev) => ({ ...prev, shippingMethod: m }));
                }}
                className={`rounded-lg border p-2.5 text-start text-xs transition-colors ${
                  active
                    ? 'border-cyan-600 bg-cyan-50/70 text-cyan-950 dark:border-cyan-500 dark:bg-cyan-500/15 dark:text-cyan-500'
                    : 'border-slate-200 text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:text-slate-300'
                }`}
              >
                <p className="font-semibold">
                  {isFa ? rate.labelFa : rate.labelEn}
                </p>
                <p className="mt-0.5 text-[10px] opacity-75">
                  {isFa ? rate.etaFa : rate.etaEn}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {form.shippingMethod !== 'pickup' && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="checkout-city"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {t.shop.city} *
              </label>
              <input
                id="checkout-city"
                type="text"
                required
                aria-invalid={Boolean(fieldErrors.city)}
                aria-describedby={
                  fieldErrors.city ? 'checkout-city-error' : undefined
                }
                placeholder={isFa ? 'تهران' : 'Tehran'}
                value={form.city}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, city: e.target.value }))
                }
                className={CHECKOUT_INPUT_CLASS}
              />
              {fieldErrors.city && (
                <p
                  id="checkout-city-error"
                  role="alert"
                  className="mt-1 text-[11px] text-rose-500"
                >
                  {fieldErrors.city}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="checkout-postal"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {t.shop.postalCode} *
              </label>
              <input
                id="checkout-postal"
                aria-invalid={Boolean(fieldErrors.postalCode)}
                aria-describedby={
                  fieldErrors.postalCode ? 'checkout-postal-error' : undefined
                }
                data-testid="checkout-postal-input"
                type="text"
                inputMode="numeric"
                dir="ltr"
                required
                placeholder={isFa ? 'مثلاً 1456789012' : 'e.g. 1456789012'}
                value={form.postalCode}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, postalCode: e.target.value }));
                  setFieldErrors((prev) => ({ ...prev, postalCode: undefined }));
                }}
                className={CHECKOUT_INPUT_CLASS}
              />
              {fieldErrors.postalCode && (
                <p
                  id="checkout-postal-error"
                  role="alert"
                  data-testid="checkout-postal-error"
                  className="mt-1 text-[11px] text-rose-500"
                >
                  {fieldErrors.postalCode}
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="checkout-address"
              className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {t.shop.address} *
            </label>
            <textarea
              id="checkout-address"
              rows={2}
              required
              aria-invalid={Boolean(fieldErrors.address)}
              aria-describedby={
                fieldErrors.address ? 'checkout-address-error' : undefined
              }
              value={form.address}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, address: e.target.value }))
              }
              className={CHECKOUT_INPUT_CLASS}
            />
            {fieldErrors.address && (
              <p
                id="checkout-address-error"
                role="alert"
                className="mt-1 text-[11px] text-rose-500"
              >
                {fieldErrors.address}
              </p>
            )}
          </div>
        </>
      )}

      <div>
        <p className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
          {t.shop.paymentMethod}
        </p>
        <div className="space-y-2">
          {(['card_to_card', 'cod', 'invoice'] as PaymentMethod[]).map((pm) => {
            const meta = PAYMENT_METHOD_LABELS[pm];
            const active = form.paymentMethod === pm;
            return (
              <label
                key={pm}
                className={`block cursor-pointer rounded-lg border p-2.5 text-xs transition-colors ${
                  active
                    ? 'border-cyan-600 bg-cyan-50/70 dark:border-cyan-500 dark:bg-cyan-500/10'
                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold">
                  <input
                    type="radio"
                    name="payment-method"
                    checked={active}
                    onChange={() =>
                      setForm((prev) => ({ ...prev, paymentMethod: pm }))
                    }
                    className="accent-cyan-600 dark:accent-cyan-500"
                  />
                  <span>{isFa ? meta.labelFa : meta.labelEn}</span>
                </div>
                <p className="mt-1 ps-5 text-[11px] text-slate-500 dark:text-slate-400">
                  {isFa ? meta.hintFa : meta.hintEn}
                </p>
              </label>
            );
          })}
        </div>

        {form.paymentMethod !== 'cod' &&
          (resolvedFormattedCard || resolvedIban || resolvedGatewayLink) && (
            <div
              data-testid="checkout-bank-card-preview"
              className="mt-3 space-y-2 rounded-xl border border-cyan-600/35 bg-cyan-50/70 p-3.5 text-xs dark:border-cyan-500/35 dark:bg-[#0B1221]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                  <CreditCard className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-400" />
                  <span>
                    {isFa
                      ? 'اطلاعات کارت مقصد جهت واریز'
                      : 'Destination Card for Payment'}
                  </span>
                </span>
                {(resolvedBankName || resolvedCardHolder) && (
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {[resolvedBankName, resolvedCardHolder]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                )}
              </div>

              {resolvedFormattedCard && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-[#060B16]">
                  <span
                    dir="ltr"
                    data-testid="checkout-card-number"
                    className="typo-spec text-sm font-bold tracking-wider tabular-nums text-cyan-700 dark:text-cyan-400"
                  >
                    {resolvedFormattedCard}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyText(
                        resolvedFormattedCard.replace(/-/g, ''),
                        'card'
                      )
                    }
                    className="inline-flex h-7 items-center gap-1 rounded border border-slate-300 px-2 font-mono text-[10px] font-semibold text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:text-slate-200"
                  >
                    {copiedCard ? (
                      <Check className="h-3 w-3 text-emerald-500" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>{copiedCard ? t.shop.copied : isFa ? 'کپی' : 'Copy'}</span>
                  </button>
                </div>
              )}

              {resolvedIban && (
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  {isFa ? 'شبا:' : 'IBAN:'}{' '}
                  <span dir="ltr" className="font-mono font-semibold">
                    {resolvedIban}
                  </span>
                </p>
              )}
            </div>
          )}
      </div>

      <div>
        <label
          htmlFor="checkout-notes"
          className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
        >
          {t.shop.orderNotes}
        </label>
        <textarea
          id="checkout-notes"
          rows={2}
          value={form.notes}
          onChange={(e) =>
            setForm((prev) => ({ ...prev, notes: e.target.value }))
          }
          className={CHECKOUT_INPUT_CLASS}
        />
      </div>
    </form>
  );
};
