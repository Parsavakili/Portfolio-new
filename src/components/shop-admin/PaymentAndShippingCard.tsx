import React from 'react';
import { AlertCircle, Check, CreditCard, Save } from 'lucide-react';
import { SITE_SETTINGS_LIMITS } from '../../store/useSiteSettingsStore';
import { ALERTS_INPUT_CLASS } from './storeAlertsTypes';
import type { StoreAlertsController } from './useStoreAlertsController';

interface PaymentAndShippingCardProps {
  isFa: boolean;
  ctrl: StoreAlertsController;
}

export const PaymentAndShippingCard: React.FC<PaymentAndShippingCardProps> = ({
  isFa,
  ctrl,
}) => {
  return (
    <form
      onSubmit={ctrl.handleSavePaymentDetails}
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

      {ctrl.paymentNotice && (
        <div className="flex items-center gap-2 border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          <Check className="h-4 w-4 shrink-0" />
          <span>{ctrl.paymentNotice}</span>
        </div>
      )}
      {ctrl.paymentError && (
        <div className="flex items-center gap-2 border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{ctrl.paymentError}</span>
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
            value={ctrl.bankName}
            onChange={(e) => ctrl.setBankName(e.target.value)}
            className={ALERTS_INPUT_CLASS}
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
            value={ctrl.cardHolder}
            onChange={(e) => ctrl.setCardHolder(e.target.value)}
            className={ALERTS_INPUT_CLASS}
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
            value={ctrl.cardNumber}
            onChange={(e) => ctrl.setCardNumber(e.target.value)}
            className={`${ALERTS_INPUT_CLASS} font-mono`}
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
            value={ctrl.iban}
            onChange={(e) => ctrl.setIban(e.target.value)}
            className={`${ALERTS_INPUT_CLASS} font-mono`}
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
            value={ctrl.paymentLink}
            onChange={(e) => ctrl.setPaymentLink(e.target.value)}
            className={ALERTS_INPUT_CLASS}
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
            value={ctrl.supportWhatsapp}
            onChange={(e) => ctrl.setSupportWhatsapp(e.target.value)}
            className={`${ALERTS_INPUT_CLASS} font-mono`}
          />
        </div>
      </div>

      {/* ---------- Shipping fees & free-shipping thresholds ---------- */}
      <div className="border-t border-slate-800 pt-3">
        <p className="mb-1 text-xs font-semibold text-white">
          {isFa
            ? 'کرایه ارسال و آستانه ارسال رایگان'
            : 'Shipping Fees & Free Shipping'}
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
              aria-label={
                isFa
                  ? 'هزینه پست پیشتاز به تومان'
                  : 'Standard shipping fee in Toman'
              }
              type="number"
              min={0}
              step={1000}
              dir="ltr"
              value={ctrl.shippingPostToman}
              onChange={(e) => ctrl.setShippingPostToman(e.target.value)}
              className={`${ALERTS_INPUT_CLASS} font-mono`}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'پست پیشتاز (دلار)' : 'Post shipping (USD)'}
            </label>
            <input
              aria-label={
                isFa ? 'هزینه پست پیشتاز به دلار' : 'Standard shipping fee in USD'
              }
              type="number"
              min={0}
              step={0.5}
              dir="ltr"
              value={ctrl.shippingPostUsd}
              onChange={(e) => ctrl.setShippingPostUsd(e.target.value)}
              className={`${ALERTS_INPUT_CLASS} font-mono`}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa
                ? 'پست سفارشی/پیشتاز سریع (تومان)'
                : 'Express shipping (Toman)'}
            </label>
            <input
              aria-label={
                isFa ? 'هزینه ارسال سریع به تومان' : 'Express shipping fee in Toman'
              }
              type="number"
              min={0}
              step={1000}
              dir="ltr"
              value={ctrl.shippingExpressToman}
              onChange={(e) => ctrl.setShippingExpressToman(e.target.value)}
              className={`${ALERTS_INPUT_CLASS} font-mono`}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'ارسال سریع (دلار)' : 'Express shipping (USD)'}
            </label>
            <input
              aria-label={
                isFa ? 'هزینه ارسال سریع به دلار' : 'Express shipping fee in USD'
              }
              type="number"
              min={0}
              step={0.5}
              dir="ltr"
              value={ctrl.shippingExpressUsd}
              onChange={(e) => ctrl.setShippingExpressUsd(e.target.value)}
              className={`${ALERTS_INPUT_CLASS} font-mono`}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa
                ? 'آستانه ارسال رایگان (تومان)'
                : 'Free shipping above (Toman)'}
            </label>
            <input
              aria-label={
                isFa
                  ? 'حداقل مبلغ ارسال رایگان به تومان'
                  : 'Free shipping threshold in Toman'
              }
              type="number"
              min={0}
              step={10000}
              dir="ltr"
              value={ctrl.freeThresholdToman}
              onChange={(e) => ctrl.setFreeThresholdToman(e.target.value)}
              className={`${ALERTS_INPUT_CLASS} font-mono`}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'آستانه ارسال رایگان (دلار)' : 'Free shipping above (USD)'}
            </label>
            <input
              aria-label={
                isFa
                  ? 'حداقل مبلغ ارسال رایگان به دلار'
                  : 'Free shipping threshold in USD'
              }
              type="number"
              min={0}
              step={1}
              dir="ltr"
              value={ctrl.freeThresholdUsd}
              onChange={(e) => ctrl.setFreeThresholdUsd(e.target.value)}
              className={`${ALERTS_INPUT_CLASS} font-mono`}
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
            aria-label={
              isFa ? 'دستورالعمل پرداخت به فارسی' : 'Payment instructions in Persian'
            }
            rows={3}
            dir="rtl"
            maxLength={800}
            placeholder={
              isFa ? 'مثلاً: پس از واریز، ۴ رقم آخر کارت مبدا را ثبت کنید.' : ''
            }
            value={ctrl.payInstructionsFa}
            onChange={(e) => ctrl.setPayInstructionsFa(e.target.value)}
            className={ALERTS_INPUT_CLASS}
          />
          <textarea
            aria-label={
              isFa
                ? 'دستورالعمل پرداخت به انگلیسی'
                : 'Payment instructions in English'
            }
            rows={3}
            maxLength={800}
            placeholder="e.g. After the transfer, submit the last 4 digits of the sender card."
            value={ctrl.payInstructionsEn}
            onChange={(e) => ctrl.setPayInstructionsEn(e.target.value)}
            className={ALERTS_INPUT_CLASS}
          />
        </div>
      </div>

      <div className="flex justify-end border-t border-slate-800/80 pt-3">
        <button
          type="submit"
          disabled={ctrl.saveBusy}
          data-testid="admin-save-payment-btn"
          className="inline-flex h-8 items-center gap-1.5 bg-cyan-500 px-4 text-xs font-semibold text-[#02040a] transition-colors hover:bg-cyan-300 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          <span>
            {ctrl.saveBusy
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
  );
};
