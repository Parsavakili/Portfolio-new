import React from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  Mail,
  MessageCircle,
  MessageSquare,
  Phone,
  Send,
} from 'lucide-react';
import {
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  buildOrderEmailUrl,
  buildOrderTelegramUrl,
  buildOrderWhatsappUrl,
  formatShopPrice,
  resolveInvoiceNumber,
} from '../../shop/shopLogic';
import type {
  PaymentStatus,
  ShopOrder,
  TrackedOrderSummary,
} from '../../shop/shopTypes';
import {
  CHECKOUT_INPUT_CLASS,
  type CartCheckoutController,
} from './useCartCheckoutController';

interface OrderStatusPillProps {
  status: keyof typeof ORDER_STATUS_META;
  isFa: boolean;
}

export const OrderStatusPill: React.FC<OrderStatusPillProps> = ({
  status,
  isFa,
}) => {
  const meta = ORDER_STATUS_META[status] ?? ORDER_STATUS_META.pending;
  const toneClass =
    meta.tone === 'emerald'
      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-[#10B981]'
      : meta.tone === 'amber'
        ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
        : meta.tone === 'rose'
          ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-500';

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${toneClass}`}
    >
      {isFa ? meta.labelFa : meta.labelEn}
    </span>
  );
};

interface PaymentStatusPillProps {
  paymentStatus?: PaymentStatus;
  isFa: boolean;
}

export const PaymentStatusPill: React.FC<PaymentStatusPillProps> = ({
  paymentStatus,
  isFa,
}) => {
  const resolved = paymentStatus ?? 'unpaid';
  const meta = PAYMENT_STATUS_META[resolved] ?? PAYMENT_STATUS_META.unpaid;
  const toneClass =
    meta.tone === 'emerald'
      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-[#10B981]'
      : meta.tone === 'amber'
        ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
        : meta.tone === 'cyan'
          ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-500'
          : 'border-slate-500/40 bg-slate-500/10 text-slate-700 dark:text-slate-300';

  return (
    <span
      data-testid="order-payment-status-pill"
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${toneClass}`}
    >
      {isFa ? meta.labelFa : meta.labelEn}
    </span>
  );
};

interface OrderPaymentAndCommsPanelProps {
  order: ShopOrder | TrackedOrderSummary;
  authPhone: string;
  controller: CartCheckoutController;
}

export const OrderPaymentAndCommsPanel: React.FC<
  OrderPaymentAndCommsPanelProps
> = ({ order, authPhone, controller }) => {
  const {
    language,
    isFa,
    t,
    data,
    siteSettings,
    resolvedFormattedCard,
    resolvedBankName,
    resolvedCardHolder,
    resolvedIban,
    resolvedGatewayLink,
    openPaymentPortal,
    openInvoiceModal,
    handleCopyText,
    copiedCard,
    copiedIban,
    paymentProofError,
    paymentSavedNotice,
    setPaymentSavedNotice,
    paymentRefInput,
    setPaymentRefInput,
    submitPaymentProof,
    paymentProofBusy,
    orderMessageError,
    chatDraft,
    setChatDraft,
    sendCustomerOrderMessage,
    orderMessageBusy,
  } = controller;

  const paymentStatus: PaymentStatus =
    order.paymentStatus ?? (order.paymentMethod === 'cod' ? 'cod' : 'unpaid');
  const formattedCard = resolvedFormattedCard;
  const ibanClean = resolvedIban;
  const gatewayLink = resolvedGatewayLink;
  const hasConfiguredPaymentMethod = Boolean(
    gatewayLink || formattedCard || ibanClean
  );

  const telegramHref = buildOrderTelegramUrl(
    siteSettings.telegram || data.profile.telegram,
    order,
    language
  );
  const whatsappHref = siteSettings.shopSupportWhatsapp.trim()
    ? buildOrderWhatsappUrl(siteSettings.shopSupportWhatsapp, order, language)
    : null;
  const emailHref = buildOrderEmailUrl(
    siteSettings.email || data.profile.email,
    order,
    language
  );
  const phoneHref = siteSettings.phone.trim() || data.profile.phone;
  const messages = order.messages ?? [];

  return (
    <div className="space-y-4">
      {/* 1. PAYMENT INSTRUCTIONS & RECEIPT REF */}
      <div className="lg-tile--adaptive space-y-3 p-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-slate-950 dark:text-white">
            <CreditCard className="h-4 w-4 text-cyan-700 dark:text-cyan-300" />
            <span>{isFa ? 'پرداخت هزینه سفارش' : 'Order Payment'}</span>
          </div>
          <PaymentStatusPill paymentStatus={paymentStatus} isFa={isFa} />
        </div>

        <div className="lg-tile--adaptive flex items-center justify-between rounded-xl px-3 py-2">
          <span className="text-slate-600 dark:text-slate-300">
            {isFa ? 'مبلغ قابل پرداخت' : 'Amount Due'}
          </span>
          <span className="typo-telemetry text-sm font-bold tabular-nums text-cyan-700 dark:text-cyan-300">
            {formatShopPrice(
              order.totalToman,
              order.totalUsd,
              order.currency,
              language
            )}
          </span>
        </div>

        {/* Quick Launch: Official/Proforma Invoice & Dedicated Card Payment Portal */}
        <div className="flex flex-wrap gap-2">
          {order.paymentMethod !== 'cod' && paymentStatus !== 'verified' && (
            <button
              type="button"
              onClick={openPaymentPortal}
              data-testid="open-payment-portal-btn"
              className="lg-btn--prominent typo-hud inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-center text-[11px] font-semibold sm:h-9 sm:whitespace-nowrap"
            >
              <CreditCard className="h-3.5 w-3.5 shrink-0" />
              <span>
                {isFa
                  ? 'درگاه کارت‌به‌کارت و آپلود رسید'
                  : 'Card Portal & Receipt Upload'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openInvoiceModal(order)}
            data-testid="open-invoice-modal-btn"
            className="lg-btn--adaptive typo-hud inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-center text-[11px] font-semibold sm:h-9 sm:whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>
              {paymentStatus === 'verified'
                ? isFa
                  ? `فاکتور رسمی (${resolveInvoiceNumber(order)})`
                  : `Official Invoice (${resolveInvoiceNumber(order)})`
                : isFa
                  ? `پیش‌فاکتور (${resolveInvoiceNumber(order)})`
                  : `Proforma Invoice (${resolveInvoiceNumber(order)})`}
            </span>
          </button>
        </div>

        {order.receiptImageDataUrl && (
          <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-[#060B16]">
            <p className="mb-1.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
              {isFa ? 'تصویر رسید ثبت‌شده:' : 'Uploaded Transfer Receipt:'}
            </p>
            <img
              src={order.receiptImageDataUrl}
              alt={isFa ? 'رسید پرداخت سفارش' : 'Order receipt'}
              className="max-h-36 w-full rounded border border-slate-200 object-contain dark:border-slate-800"
            />
          </div>
        )}

        {paymentStatus === 'verified' ? (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-emerald-700 dark:text-[#10B981]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              {isFa
                ? 'پرداخت شما توسط فروشنده تأیید شده است و فاکتور رسمی خرید آماده چاپ/دانلود است.'
                : 'Your payment has been verified and your official purchase invoice is ready.'}
            </span>
          </div>
        ) : order.paymentMethod === 'cod' ? (
          <p className="leading-relaxed text-slate-600 dark:text-slate-300">
            {isFa
              ? 'روش «پرداخت در محل» انتخاب شده است. هزینه هنگام تحویل مرسوله تسویه می‌شود.'
              : 'Cash/POS on delivery is selected. You will pay upon inspection at delivery.'}
          </p>
        ) : (
          <div className="space-y-3">
            {gatewayLink && (
              <a
                href={gatewayLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 dark:bg-[#10B981] dark:text-[#02040a]"
              >
                <ExternalLink className="h-4 w-4" />
                <span>
                  {isFa
                    ? 'پرداخت آنلاین از طریق درگاه'
                    : 'Pay via Online Gateway'}
                </span>
              </a>
            )}

            {(formattedCard || ibanClean) && (
              <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-[#060B16]">
                {resolvedBankName || resolvedCardHolder ? (
                  <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    {resolvedBankName}
                    {resolvedBankName && resolvedCardHolder ? ' · ' : ''}
                    {resolvedCardHolder}
                  </p>
                ) : null}

                {formattedCard && (
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="block text-[10px] text-slate-500">
                        {isFa ? 'شماره کارت' : 'Card Number'}
                      </span>
                      <span
                        dir="ltr"
                        data-testid="receipt-card-number"
                        className="typo-spec text-sm font-bold tracking-wider text-slate-950 dark:text-white"
                      >
                        {formattedCard}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyText(formattedCard.replace(/-/g, ''), 'card')
                      }
                      className="inline-flex h-7 items-center gap-1 rounded border border-slate-300 px-2 font-mono text-[10px] text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:text-slate-200"
                    >
                      {copiedCard ? (
                        <Check className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedCard ? t.shop.copied : isFa ? 'کپی کارت' : 'Copy'}</span>
                    </button>
                  </div>
                )}

                {ibanClean && (
                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 dark:border-slate-800/80">
                    <div className="min-w-0">
                      <span className="block text-[10px] text-slate-500">
                        {isFa ? 'شماره شبا' : 'IBAN'}
                      </span>
                      <span
                        dir="ltr"
                        className="typo-spec block truncate text-[11px] font-semibold text-slate-800 dark:text-slate-200"
                      >
                        {ibanClean}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyText(ibanClean, 'iban')}
                      className="inline-flex h-7 shrink-0 items-center gap-1 rounded border border-slate-300 px-2 font-mono text-[10px] text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:text-slate-200"
                    >
                      {copiedIban ? (
                        <Check className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedIban ? t.shop.copied : isFa ? 'کپی شبا' : 'Copy'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {!hasConfiguredPaymentMethod && (
              <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
                {(isFa
                  ? siteSettings.shopPaymentInstructionsFa
                  : siteSettings.shopPaymentInstructionsEn
                ).trim() ||
                  (isFa
                    ? 'سفارش شما با موفقیت ثبت شده است. برای دریافت شماره کارت/درگاه و هماهنگی واریز، از دکمه‌های ارتباط مستقیم یا گفتگوی زیر پیام ارسال کنید.'
                    : 'Your order is reserved. Use the direct contact buttons or order chat below to receive transfer/gateway details.')}
              </p>
            )}

            {/* Submit Payment Reference Form */}
            <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                {isFa
                  ? 'پس از واریز، کد پیگیری / ۴ رقم آخر کارت مبدا را ثبت کنید:'
                  : 'Already paid? Submit your bank tracking ref / last 4 card digits:'}
              </p>

              {order.paymentRef && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-2 text-[11px] text-cyan-900 dark:text-cyan-200">
                  <span>
                    {isFa ? 'کد پیگیری ثبت‌شده:' : 'Submitted Ref:'}{' '}
                    <strong dir="ltr" className="font-mono">
                      {order.paymentRef}
                    </strong>
                  </span>
                  {order.paymentSubmittedAt && (
                    <span className="font-mono text-[10px] opacity-75">
                      {new Date(order.paymentSubmittedAt).toLocaleTimeString()}
                    </span>
                  )}
                </div>
              )}

              {paymentProofError && (
                <p role="alert" className="text-[11px] text-rose-500">
                  {paymentProofError}
                </p>
              )}
              {paymentSavedNotice && (
                <p
                  role="status"
                  aria-live="polite"
                  className="text-[11px] text-emerald-600 dark:text-emerald-400"
                >
                  {isFa
                    ? 'شماره پیگیری پرداخت برای فروشنده ارسال و ثبت شد.'
                    : 'Payment reference sent to seller.'}
                </p>
              )}

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!paymentRefInput.trim() || !authPhone) return;
                  const ok = await submitPaymentProof(
                    order.orderCode,
                    authPhone,
                    paymentRefInput,
                    isFa
                  );
                  if (ok) {
                    setPaymentSavedNotice(true);
                  }
                }}
                className="flex flex-col gap-2 sm:flex-row"
              >
                <input
                  type="text"
                  dir="ltr"
                  required
                  aria-label={
                    isFa ? 'شماره پیگیری پرداخت' : 'Payment reference number'
                  }
                  data-testid="payment-ref-input"
                  placeholder={isFa ? 'مثلاً 843219 یا TRX-...' : 'e.g. TRX-843219'}
                  value={paymentRefInput}
                  onChange={(e) => setPaymentRefInput(e.target.value)}
                  className={`${CHECKOUT_INPUT_CLASS} font-mono`}
                />
                <button
                  type="submit"
                  disabled={paymentProofBusy || !authPhone}
                  data-testid="submit-payment-ref-btn"
                  className="typo-hud inline-flex h-10 shrink-0 items-center justify-center rounded-lg bg-slate-950 px-3 text-[11px] font-semibold text-white hover:bg-cyan-700 disabled:opacity-50 sm:h-8 dark:bg-cyan-500 dark:text-[#0A0E17]"
                >
                  {paymentProofBusy
                    ? isFa
                      ? 'ثبت...'
                      : 'Saving...'
                    : isFa
                      ? 'ثبت فیش پرداخت'
                      : 'Submit Proof'}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* 2. DIRECT CONTACT CHANNELS + ORDER CHAT */}
      <div className="space-y-3 rounded-xl border border-slate-200 p-4 text-xs dark:border-slate-800">
        <p className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
          <MessageSquare className="h-4 w-4 text-cyan-700 dark:text-cyan-500" />
          <span>
            {isFa ? 'ارتباط مستقیم با فروشنده' : 'Direct Seller Communication'}
          </span>
        </p>

        <div className="grid grid-cols-2 gap-2">
          {telegramHref && (
            <a
              href={telegramHref}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="order-telegram-link"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-cyan-600/40 bg-cyan-500/10 px-2.5 text-[11px] font-semibold text-cyan-800 hover:bg-cyan-500/20 dark:text-cyan-500"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{isFa ? 'ارسال به تلگرام' : 'Telegram DM'}</span>
            </a>
          )}
          {whatsappHref && (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-emerald-600/40 bg-emerald-500/10 px-2.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-[#10B981]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>{isFa ? 'واتساپ' : 'WhatsApp'}</span>
            </a>
          )}
          <a
            href={phoneHref}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:bg-[#090F1E] dark:text-slate-200"
          >
            <Phone className="h-3.5 w-3.5" />
            <span>{isFa ? 'تماس تلفنی' : 'Call Seller'}</span>
          </a>
          {emailHref && (
            <a
              href={emailHref}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:border-cyan-600 dark:border-slate-700 dark:bg-[#090F1E] dark:text-slate-200"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>{isFa ? 'ایمیل' : 'Email'}</span>
            </a>
          )}
        </div>

        {/* Bidirectional Built-in Order Chat */}
        <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
          <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            {isFa
              ? 'گفتگوی مستقیم روی همین سفارش (ثبت دائمی):'
              : 'Order Message Thread:'}
          </p>

          {messages.length > 0 ? (
            <div className="max-h-44 space-y-2 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-[#060B16]">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] ${
                    msg.sender === 'admin'
                      ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100'
                      : 'border border-cyan-500/30 bg-cyan-500/10 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  <div className="mb-0.5 flex items-center justify-between gap-2 text-[10px] opacity-75">
                    <span className="font-bold">
                      {msg.sender === 'admin'
                        ? isFa
                          ? 'پارسا وکیلی (فروشنده)'
                          : 'Parsa Vakili (Seller)'
                        : isFa
                          ? 'شما'
                          : 'You'}
                    </span>
                    <span dir="ltr" className="font-mono">
                      {new Date(msg.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap leading-relaxed">{msg.body}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isFa
                ? 'اگر سوالی درباره زمان ارسال، نسخه محصول یا پرداخت دارید همین‌جا بفرستید.'
                : 'Ask a question about dispatch timing, customization, or payment right here.'}
            </p>
          )}

          {orderMessageError && (
            <p role="alert" className="text-[11px] text-rose-500">
              {orderMessageError}
            </p>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!chatDraft.trim() || !authPhone) return;
              const ok = await sendCustomerOrderMessage(
                order.orderCode,
                authPhone,
                chatDraft,
                isFa
              );
              if (ok) {
                setChatDraft('');
              }
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              required
              aria-label={isFa ? 'پیام به فروشنده' : 'Message to seller'}
              data-testid="order-chat-input"
              placeholder={
                isFa ? 'پیام خود را بنویسید...' : 'Write a message to seller...'
              }
              value={chatDraft}
              onChange={(e) => setChatDraft(e.target.value)}
              className={CHECKOUT_INPUT_CLASS}
            />
            <button
              type="submit"
              disabled={orderMessageBusy || !authPhone}
              data-testid="order-chat-send-btn"
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1 rounded-lg bg-slate-950 px-3.5 text-[11px] font-semibold text-white hover:bg-cyan-700 disabled:opacity-50 sm:h-8 dark:bg-cyan-500 dark:text-[#0A0E17]"
            >
              <Send className="h-3 w-3" />
              <span>{isFa ? 'ارسال' : 'Send'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
