import { sanitizeEmailHeaderValue } from './securityHelpers.ts';

/**
 * Bilingual (Persian RTL + English LTR) transactional email templates for both
 * customers and store admins. Inlined into api/index.ts by scripts/build-api.mjs
 * and unit-tested directly in api/_lib/emailTemplates.test.ts.
 */

export interface EmailOrderItemView {
  titleEn: string;
  titleFa: string;
  variantLabelEn?: string;
  variantLabelFa?: string;
  quantity: number;
  unitPriceToman: number;
  unitPriceUsd: number;
}

export interface EmailOrderView {
  orderCode: string;
  invoiceNumber?: string;
  customerName: string;
  phone: string;
  email: string;
  city: string;
  postalCode?: string;
  address: string;
  shippingMethod: 'post' | 'express' | 'pickup';
  paymentMethod: 'card_to_card' | 'cod' | 'invoice';
  paymentStatus?: 'unpaid' | 'submitted' | 'verified' | 'cod';
  paymentRef?: string;
  currency: 'TOMAN' | 'USD';
  subtotalToman: number;
  shippingToman: number;
  totalToman: number;
  subtotalUsd: number;
  shippingUsd: number;
  totalUsd: number;
  status: 'pending' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
  notes?: string;
  adminNote?: string;
  items: EmailOrderItemView[];
}

export interface EmailPaymentInstructions {
  bankName?: string;
  cardHolder?: string;
  cardNumber?: string;
  iban?: string;
  paymentLink?: string;
}

export interface EmailSellerDetails {
  storeNameFa?: string;
  storeNameEn?: string;
  email?: string;
  phone?: string;
}

export interface RenderedEmailPayload {
  subject: string;
  text: string;
  html: string;
}

const ORDER_STATUS_LABELS: Record<
  EmailOrderView['status'],
  { fa: string; en: string; color: string; bg: string }
> = {
  pending: {
    fa: 'ثبت شده — در انتظار بررسی',
    en: 'Pending Review',
    color: '#b45309',
    bg: '#fef3c7',
  },
  confirmed: {
    fa: 'تأیید شده',
    en: 'Confirmed',
    color: '#0369a1',
    bg: '#e0f2fe',
  },
  processing: {
    fa: 'در حال آماده‌سازی و بسته‌بندی',
    en: 'Processing & Packing',
    color: '#0369a1',
    bg: '#e0f2fe',
  },
  shipped: {
    fa: 'ارسال شده',
    en: 'Shipped',
    color: '#047857',
    bg: '#d1fae5',
  },
  delivered: {
    fa: 'تحویل داده شده',
    en: 'Delivered',
    color: '#047857',
    bg: '#d1fae5',
  },
  cancelled: {
    fa: 'لغو شده',
    en: 'Cancelled',
    color: '#be123c',
    bg: '#ffe4e6',
  },
};

const SHIPPING_LABELS: Record<EmailOrderView['shippingMethod'], { fa: string; en: string }> = {
  post: { fa: 'پست پیشتاز', en: 'Standard Post' },
  express: { fa: 'ارسال سریع / تیپاکس', en: 'Express Courier' },
  pickup: { fa: 'تحویل حضوری', en: 'Local Pickup' },
};

const PAYMENT_METHOD_LABELS_EMAIL: Record<
  EmailOrderView['paymentMethod'],
  { fa: string; en: string }
> = {
  card_to_card: { fa: 'کارت‌به‌کارت / واریز بانکی', en: 'Bank Card Transfer' },
  cod: { fa: 'پرداخت در محل', en: 'Cash on Delivery' },
  invoice: { fa: 'صدور پیش‌فاکتور رسمی', en: 'Official Proforma Invoice' },
};

function escapeEmailHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeEmailDigits(raw: string): string {
  const persianZero = '۰'.charCodeAt(0);
  const arabicZero = '٠'.charCodeAt(0);
  let out = '';
  for (const ch of raw) {
    const code = ch.charCodeAt(0);
    if (code >= persianZero && code <= persianZero + 9) {
      out += String(code - persianZero);
    } else if (code >= arabicZero && code <= arabicZero + 9) {
      out += String(code - arabicZero);
    } else if (ch >= '0' && ch <= '9') {
      out += ch;
    }
  }
  return out;
}

function formatEmailCardNumber(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  const digits = normalizeEmailDigits(trimmed).slice(0, 16);
  if (!digits) return trimmed;
  return digits.replace(/(\d{4})(?=\d)/g, '$1-');
}

function formatEmailAmount(
  toman: number,
  usd: number,
  currency: 'TOMAN' | 'USD',
  lang: 'fa' | 'en'
): string {
  if (currency === 'USD') {
    return `$${new Intl.NumberFormat('en-US', {
      minimumFractionDigits: usd % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(usd)}`;
  }
  const formatted = new Intl.NumberFormat('en-US').format(Math.round(toman));
  return lang === 'fa' ? `${formatted} تومان` : `${formatted} Toman`;
}

function buildItemsTableHtml(order: EmailOrderView): string {
  const rows = order.items
    .map((item) => {
      const titleFa = escapeEmailHtml(item.titleFa || item.titleEn);
      const titleEn = escapeEmailHtml(item.titleEn || item.titleFa);
      const variant = item.variantLabelFa || item.variantLabelEn;
      const variantHtml = variant
        ? `<div style="font-size:11px;color:#64748b;margin-top:2px;">${escapeEmailHtml(variant)}</div>`
        : '';
      const lineTotalFa = formatEmailAmount(
        item.unitPriceToman * item.quantity,
        item.unitPriceUsd * item.quantity,
        order.currency,
        'fa'
      );
      return `<tr>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:right;">
          <div style="font-weight:600;color:#0f172a;">${titleFa}</div>
          <div style="font-size:11px;color:#475569;direction:ltr;text-align:right;">${titleEn}</div>
          ${variantHtml}
        </td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:center;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums;color:#0f172a;">${item.quantity}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:left;direction:ltr;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums;font-weight:600;color:#0f172a;white-space:nowrap;">${escapeEmailHtml(lineTotalFa)}</td>
      </tr>`;
    })
    .join('');

  const subtotalStr = formatEmailAmount(
    order.subtotalToman,
    order.subtotalUsd,
    order.currency,
    'fa'
  );
  const shippingStr =
    (order.currency === 'USD' ? order.shippingUsd : order.shippingToman) === 0
      ? 'رایگان / Free'
      : formatEmailAmount(order.shippingToman, order.shippingUsd, order.currency, 'fa');
  const totalStr = formatEmailAmount(order.totalToman, order.totalUsd, order.currency, 'fa');

  return `<table role="presentation" style="width:100%;border-collapse:collapse;font-size:13px;margin:16px 0;border:1px solid #e2e8f0;">
    <thead>
      <tr style="background:#f8fafc;">
        <th style="padding:10px 12px;text-align:right;border-bottom:1px solid #cbd5e1;color:#334155;font-size:12px;">محصول / Item</th>
        <th style="padding:10px 12px;text-align:center;border-bottom:1px solid #cbd5e1;color:#334155;font-size:12px;">تعداد / Qty</th>
        <th style="padding:10px 12px;text-align:left;border-bottom:1px solid #cbd5e1;color:#334155;font-size:12px;">مبلغ / Total</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
    <tfoot>
      <tr style="background:#f8fafc;">
        <td colspan="2" style="padding:8px 12px;text-align:right;color:#475569;font-size:12px;">جمع اقلام / Subtotal</td>
        <td style="padding:8px 12px;text-align:left;direction:ltr;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums;color:#334155;">${escapeEmailHtml(subtotalStr)}</td>
      </tr>
      <tr style="background:#f8fafc;">
        <td colspan="2" style="padding:8px 12px;text-align:right;color:#475569;font-size:12px;">هزینه ارسال / Shipping</td>
        <td style="padding:8px 12px;text-align:left;direction:ltr;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums;color:#334155;">${escapeEmailHtml(shippingStr)}</td>
      </tr>
      <tr style="background:#0f172a;color:#ffffff;">
        <td colspan="2" style="padding:11px 12px;text-align:right;font-weight:700;font-size:13px;">مبلغ کل قابل پرداخت / Grand Total</td>
        <td style="padding:11px 12px;text-align:left;direction:ltr;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums;font-weight:700;font-size:14px;color:#34d399;white-space:nowrap;">${escapeEmailHtml(totalStr)}</td>
      </tr>
    </tfoot>
  </table>`;
}

function wrapBilingualShell(opts: {
  badgeFa: string;
  badgeEn: string;
  titleFa: string;
  titleEn: string;
  codeLabel?: string;
  bodyHtml: string;
  footerFa?: string;
  footerEn?: string;
}): string {
  const footerFa = opts.footerFa ?? 'فروشگاه سخت‌افزار و پروژه‌های پارسا وکیلی';
  const footerEn = opts.footerEn ?? 'Parsa Vakili Hardware Store';
  return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /></head>
<body style="margin:0;padding:20px 12px;background:#f1f5f9;font-family:Tahoma,'Segoe UI',Arial,sans-serif;color:#0f172a;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;">
    <div style="background:#0a1326;color:#f8fafc;padding:20px 24px;border-bottom:2px solid #06b6d4;">
      <div style="font-size:11px;color:#67e8f9;letter-spacing:0.04em;margin-bottom:6px;">
        ${escapeEmailHtml(opts.badgeFa)} &nbsp;·&nbsp; <span style="direction:ltr;display:inline-block;">${escapeEmailHtml(opts.badgeEn)}</span>
      </div>
      <h1 style="margin:0;font-size:18px;line-height:1.45;color:#ffffff;">${escapeEmailHtml(opts.titleFa)}</h1>
      <p style="margin:4px 0 0;font-size:13px;color:#cbd5e1;direction:ltr;text-align:left;">${escapeEmailHtml(opts.titleEn)}</p>
      ${
        opts.codeLabel
          ? `<div style="margin-top:10px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;color:#34d399;direction:ltr;text-align:left;">${escapeEmailHtml(opts.codeLabel)}</div>`
          : ''
      }
    </div>
    <div style="padding:22px 24px;font-size:13px;line-height:1.8;color:#1e293b;">
      ${opts.bodyHtml}
    </div>
    <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;display:flex;justify-content:space-between;">
      <div>${escapeEmailHtml(footerFa)}</div>
      <div style="direction:ltr;text-align:left;">${escapeEmailHtml(footerEn)}</div>
    </div>
  </div>
</body>
</html>`;
}

/** 1. Customer email on new order placement (Purchase Confirmation + Proforma Invoice). */
export function buildCustomerOrderPlacedEmail(
  order: EmailOrderView,
  payment?: EmailPaymentInstructions,
  seller?: EmailSellerDetails
): RenderedEmailPayload {
  const invoiceNo = order.invoiceNumber || order.orderCode.replace(/^PV-/, 'INV-');
  const shipLabel = SHIPPING_LABELS[order.shippingMethod];
  const payLabel = PAYMENT_METHOD_LABELS_EMAIL[order.paymentMethod];
  const totalFa = formatEmailAmount(order.totalToman, order.totalUsd, order.currency, 'fa');
  const totalEn = formatEmailAmount(order.totalToman, order.totalUsd, order.currency, 'en');

  const formattedCard = formatEmailCardNumber(payment?.cardNumber);
  const bankName = (payment?.bankName ?? '').trim();
  const cardHolder = (payment?.cardHolder ?? '').trim();
  const iban = (payment?.iban ?? '').trim();
  const safePaymentLink =
    payment?.paymentLink && /^https?:\/\//i.test(payment.paymentLink.trim())
      ? payment.paymentLink.trim()
      : '';

  const paymentLinesFa: string[] = [];
  const paymentLinesEn: string[] = [];
  if (order.paymentMethod !== 'cod' && payment) {
    if (formattedCard) {
      paymentLinesFa.push(`شماره کارت: ${formattedCard}${bankName ? ` (${bankName})` : ''}`);
      paymentLinesEn.push(`Card Number: ${formattedCard}${bankName ? ` (${bankName})` : ''}`);
    }
    if (cardHolder) {
      paymentLinesFa.push(`به نام: ${cardHolder}`);
      paymentLinesEn.push(`Account Holder: ${cardHolder}`);
    }
    if (iban) {
      paymentLinesFa.push(`شماره شبا: ${iban}`);
      paymentLinesEn.push(`IBAN: ${iban}`);
    }
    if (safePaymentLink) {
      paymentLinesFa.push(`لینک پرداخت آنلاین: ${safePaymentLink}`);
      paymentLinesEn.push(`Online Payment Link: ${safePaymentLink}`);
    }
  }

  const paymentBoxHtml =
    paymentLinesFa.length > 0
      ? `<div style="margin:16px 0;padding:16px;background:#0a1326;color:#f8fafc;border:1px solid #06b6d4;">
          <div style="font-weight:700;color:#67e8f9;margin-bottom:8px;font-size:13px;">اطلاعات کارت و واریز پیش‌فاکتور / Destination Bank Card &amp; Payment</div>
          ${
            formattedCard
              ? `<div style="margin:8px 0;padding:10px 12px;background:#0f172a;border:1px solid #1e293b;">
                  <div style="font-size:11px;color:#94a3b8;">${escapeEmailHtml(bankName || 'کارت بانکی فروشنده / Bank Card')}${cardHolder ? ` · ${escapeEmailHtml(cardHolder)}` : ''}</div>
                  <div style="margin-top:4px;font-size:17px;font-weight:700;letter-spacing:0.06em;color:#22d3ee;direction:ltr;text-align:left;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${escapeEmailHtml(formattedCard)}</div>
                </div>`
              : ''
          }
          ${
            !formattedCard && cardHolder
              ? `<div style="font-size:12px;color:#e2e8f0;margin-bottom:4px;"><strong>به نام / Holder:</strong> ${escapeEmailHtml(cardHolder)}</div>`
              : ''
          }
          ${
            iban
              ? `<div style="font-size:12px;color:#e2e8f0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;margin-top:4px;">شماره شبا / IBAN: <span style="direction:ltr;display:inline-block;">${escapeEmailHtml(iban)}</span></div>`
              : ''
          }
          ${
            safePaymentLink
              ? `<div style="margin-top:10px;">
                  <a href="${escapeEmailHtml(safePaymentLink)}" style="display:inline-block;padding:8px 14px;background:#10b981;color:#02040a;font-weight:700;font-size:12px;text-decoration:none;">پرداخت آنلاین از طریق درگاه / Pay via Online Gateway</a>
                </div>`
              : ''
          }
          <div style="margin-top:10px;font-size:12px;color:#cbd5e1;">
            پس از واریز، کد پیگیری بانکی یا تصویر رسید را در بخش «پیگیری سفارش» فروشگاه ثبت کنید تا فاکتور رسمی تاییدشده صادر و ایمیل شود.
          </div>
          <div style="margin-top:4px;font-size:11px;color:#94a3b8;direction:ltr;text-align:left;">
            After payment, submit your bank reference or receipt image in Order Tracking to receive your verified official invoice.
          </div>
        </div>`
      : '';

  const destinationDisplay = order.city
    ? `${order.city}${order.address ? ` — ${order.address}` : ''}${order.postalCode ? ` (${order.postalCode})` : ''}`
    : order.address || 'تحویل حضوری / In-person Pickup';
  const sellerDisplay = seller?.storeNameFa || 'فروشگاه مهندسی پارسا وکیلی';

  const bodyHtml = `
    <p style="margin:0 0 10px;">
      با سلام <strong>${escapeEmailHtml(order.customerName)}</strong> عزیز،<br/>
      سفارش و پیش‌فاکتور خرید شما با موفقیت ثبت شد. کد پیگیری سفارش شما <strong style="font-family:ui-monospace,monospace;">${escapeEmailHtml(order.orderCode)}</strong> و شماره پیش‌فاکتور <strong style="font-family:ui-monospace,monospace;">${escapeEmailHtml(invoiceNo)}</strong> است.
    </p>
    <p style="margin:0 0 14px;direction:ltr;text-align:left;color:#334155;border-top:1px solid #e2e8f0;padding-top:10px;">
      Hello <strong>${escapeEmailHtml(order.customerName)}</strong>,<br/>
      Your purchase order and proforma invoice are confirmed. Tracking code: <strong style="font-family:ui-monospace,monospace;">${escapeEmailHtml(order.orderCode)}</strong> (Invoice: <strong style="font-family:ui-monospace,monospace;">${escapeEmailHtml(invoiceNo)}</strong>).
    </p>
    <table role="presentation" style="width:100%;border-collapse:collapse;border:1px solid #cbd5e1;background:#f8fafc;font-size:12px;margin-bottom:12px;">
      <tbody>
        <tr>
          <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#475569;width:36%;">فروشنده / Seller</td>
          <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-weight:600;">${escapeEmailHtml(sellerDisplay)}${seller?.phone ? ` · <span style="direction:ltr;display:inline-block;font-family:ui-monospace,monospace;">${escapeEmailHtml(seller.phone)}</span>` : ''}</td>
        </tr>
        <tr>
          <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#475569;">خریدار / Buyer</td>
          <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-weight:600;">${escapeEmailHtml(order.customerName)} · <span style="direction:ltr;display:inline-block;font-family:ui-monospace,monospace;">${escapeEmailHtml(order.phone)}</span></td>
        </tr>
        <tr>
          <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#475569;">روش ارسال / Shipping</td>
          <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#0f172a;">${escapeEmailHtml(shipLabel.fa)} (${escapeEmailHtml(shipLabel.en)})</td>
        </tr>
        <tr>
          <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#475569;">روش پرداخت / Payment</td>
          <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#0f172a;">${escapeEmailHtml(payLabel.fa)} (${escapeEmailHtml(payLabel.en)})</td>
        </tr>
        <tr>
          <td style="padding:7px 10px;color:#475569;">مقصد / Destination</td>
          <td style="padding:7px 10px;color:#0f172a;">${escapeEmailHtml(destinationDisplay)}</td>
        </tr>
      </tbody>
    </table>
    ${buildItemsTableHtml(order)}
    ${paymentBoxHtml}
  `;

  const subject = sanitizeEmailHeaderValue(
    `تأیید خرید و پیش‌فاکتور ${order.orderCode} | Order & Proforma ${order.orderCode}`
  );
  const text = [
    `با سلام ${order.customerName} عزیز،`,
    `سفارش شما با کد پیگیری ${order.orderCode} و شماره پیش‌فاکتور ${invoiceNo} ثبت شد.`,
    `مبلغ کل: ${totalFa}`,
    `روش ارسال: ${shipLabel.fa} | روش پرداخت: ${payLabel.fa}`,
    `مقصد: ${destinationDisplay}`,
    ...paymentLinesFa,
    '',
    '---',
    `Hello ${order.customerName},`,
    `Your order ${order.orderCode} (Proforma Invoice ${invoiceNo}) has been placed.`,
    `Grand Total: ${totalEn}`,
    `Shipping: ${shipLabel.en} | Payment: ${payLabel.en}`,
    ...paymentLinesEn,
  ].join('\n');

  return {
    subject,
    text,
    html: wrapBilingualShell({
      badgeFa: 'تأیید خرید و پیش‌فاکتور آنی',
      badgeEn: 'ORDER CONFIRMATION & PROFORMA',
      titleFa: `سفارش ${order.orderCode} با موفقیت ثبت شد`,
      titleEn: `Order ${order.orderCode} Confirmed`,
      codeLabel: `Order: ${order.orderCode}  |  Proforma: ${invoiceNo}`,
      bodyHtml,
    }),
  };
}

/** 2. Customer email when payment proof / receipt is submitted. */
export function buildCustomerPaymentProofEmail(order: EmailOrderView): RenderedEmailPayload {
  const invoiceNo = order.invoiceNumber || order.orderCode.replace(/^PV-/, 'INV-');
  const totalFa = formatEmailAmount(order.totalToman, order.totalUsd, order.currency, 'fa');
  const totalEn = formatEmailAmount(order.totalToman, order.totalUsd, order.currency, 'en');
  const refDisplay = order.paymentRef || 'تصویر رسید ضمیمه شده / Receipt Image';

  const bodyHtml = `
    <p style="margin:0 0 10px;">
      با سلام <strong>${escapeEmailHtml(order.customerName)}</strong> عزیز،<br/>
      رسید / کد پیگیری پرداخت شما برای سفارش <strong style="font-family:ui-monospace,monospace;">${escapeEmailHtml(order.orderCode)}</strong> ثبت شد و هم‌اکنون در صف بررسی فروشنده قرار دارد. پس از تأیید، فاکتور رسمی خرید برای شما ایمیل خواهد شد.
    </p>
    <p style="margin:0 0 14px;direction:ltr;text-align:left;color:#334155;border-top:1px solid #e2e8f0;padding-top:10px;">
      Hello <strong>${escapeEmailHtml(order.customerName)}</strong>,<br/>
      We received your payment receipt / reference for order <strong style="font-family:ui-monospace,monospace;">${escapeEmailHtml(order.orderCode)}</strong>. Once verified by the seller, your official invoice will be emailed to you.
    </p>
    <div style="padding:12px 14px;background:#f8fafc;border:1px solid #cbd5e1;font-size:12px;">
      <div><strong>کد پیگیری پرداخت / Payment Ref:</strong> <span style="font-family:ui-monospace,monospace;">${escapeEmailHtml(refDisplay)}</span></div>
      <div><strong>مبلغ سفارش / Amount:</strong> <span style="font-family:ui-monospace,monospace;">${escapeEmailHtml(totalFa)} (${escapeEmailHtml(totalEn)})</span></div>
      <div><strong>وضعیت فعلی / Status:</strong> در انتظار تأیید فروشنده · Pending Verification</div>
    </div>
  `;

  const subject = sanitizeEmailHeaderValue(
    `رسید پرداخت سفارش ${order.orderCode} دریافت شد | Payment Receipt Received`
  );
  const text = [
    `با سلام ${order.customerName} عزیز،`,
    `رسید پرداخت شما برای سفارش ${order.orderCode} ثبت شد و در انتظار بررسی است.`,
    `کد پیگیری پرداخت: ${refDisplay}`,
    `مبلغ: ${totalFa}`,
    '',
    '---',
    `Hello ${order.customerName},`,
    `Your payment proof for order ${order.orderCode} has been received and is pending verification.`,
    `Payment Ref: ${refDisplay}`,
    `Amount: ${totalEn}`,
  ].join('\n');

  return {
    subject,
    text,
    html: wrapBilingualShell({
      badgeFa: 'دریافت رسید پرداخت',
      badgeEn: 'RECEIPT RECEIVED',
      titleFa: `رسید پرداخت سفارش ${order.orderCode} ثبت شد`,
      titleEn: `Payment Proof Received for ${order.orderCode}`,
      codeLabel: `Order: ${order.orderCode}  |  Invoice: ${invoiceNo}`,
      bodyHtml,
    }),
  };
}

/** 3 & 4. Customer email on Payment Verified (Official Invoice) or Order Status Change. */
export function buildCustomerOrderStatusEmail(
  order: EmailOrderView,
  opts: { isPaidOfficial: boolean },
  seller?: EmailSellerDetails
): RenderedEmailPayload {
  const invoiceNo = order.invoiceNumber || order.orderCode.replace(/^PV-/, 'INV-');
  const statusMeta = ORDER_STATUS_LABELS[order.status] ?? ORDER_STATUS_LABELS.pending;
  const shipLabel = SHIPPING_LABELS[order.shippingMethod];
  const payLabel = PAYMENT_METHOD_LABELS_EMAIL[order.paymentMethod];
  const totalFa = formatEmailAmount(order.totalToman, order.totalUsd, order.currency, 'fa');
  const totalEn = formatEmailAmount(order.totalToman, order.totalUsd, order.currency, 'en');

  const noteHtml = order.adminNote
    ? `<div style="margin:14px 0;padding:12px 14px;background:#f8fafc;border:1px solid #cbd5e1;font-size:12px;">
        <div style="font-weight:700;color:#0f172a;margin-bottom:4px;">یادداشت فروشنده / Seller Note &amp; Tracking Info</div>
        <div style="white-space:pre-wrap;color:#334155;">${escapeEmailHtml(order.adminNote)}</div>
      </div>`
    : '';

  const destinationDisplay = order.city
    ? `${order.city}${order.address ? ` — ${order.address}` : ''}${order.postalCode ? ` (${order.postalCode})` : ''}`
    : order.address || 'تحویل حضوری / In-person Pickup';
  const sellerNameFa = seller?.storeNameFa || 'فروشگاه مهندسی پارسا وکیلی';
  const sellerNameEn = seller?.storeNameEn || 'Parsa Vakili Hardware Engineering';

  const officialPartyHtml = opts.isPaidOfficial
    ? `<div style="margin:14px 0;padding:12px 14px;background:#ecfdf5;border:2px solid #059669;color:#065f46;font-size:12px;">
        <div style="font-weight:700;font-size:13px;">تأییدشده و تسویه کامل · PAID &amp; VERIFIED</div>
        <div style="margin-top:4px;">شماره فاکتور رسمی / Invoice Serial: <strong style="font-family:ui-monospace,monospace;">${escapeEmailHtml(invoiceNo)}</strong></div>
      </div>
      <table role="presentation" style="width:100%;border-collapse:collapse;border:1px solid #cbd5e1;background:#f8fafc;font-size:12px;margin-bottom:12px;">
        <tbody>
          <tr>
            <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#475569;width:36%;">فروشنده / Seller</td>
            <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-weight:600;">${escapeEmailHtml(sellerNameFa)} (${escapeEmailHtml(sellerNameEn)})${seller?.email ? ` · <span style="direction:ltr;display:inline-block;font-family:ui-monospace,monospace;">${escapeEmailHtml(seller.email)}</span>` : ''}${seller?.phone ? ` · <span style="direction:ltr;display:inline-block;font-family:ui-monospace,monospace;">${escapeEmailHtml(seller.phone)}</span>` : ''}</td>
          </tr>
          <tr>
            <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#475569;">خریدار / Buyer</td>
            <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-weight:600;">${escapeEmailHtml(order.customerName)} · <span style="direction:ltr;display:inline-block;font-family:ui-monospace,monospace;">${escapeEmailHtml(order.phone)}</span></td>
          </tr>
          <tr>
            <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#475569;">روش پرداخت و پیگیری / Payment</td>
            <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#0f172a;">${escapeEmailHtml(payLabel.fa)} (${escapeEmailHtml(payLabel.en)})${order.paymentRef ? ` · <strong style="font-family:ui-monospace,monospace;">${escapeEmailHtml(order.paymentRef)}</strong>` : ''}</td>
          </tr>
          <tr>
            <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#475569;">روش ارسال / Shipping</td>
            <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#0f172a;">${escapeEmailHtml(shipLabel.fa)} (${escapeEmailHtml(shipLabel.en)})</td>
          </tr>
          <tr>
            <td style="padding:7px 10px;color:#475569;">مقصد / Destination</td>
            <td style="padding:7px 10px;color:#0f172a;">${escapeEmailHtml(destinationDisplay)}</td>
          </tr>
        </tbody>
      </table>`
    : '';

  const introFa = opts.isPaidOfficial
    ? `پرداخت شما برای سفارش <strong style="font-family:ui-monospace,monospace;">${escapeEmailHtml(order.orderCode)}</strong> با موفقیت تأیید شد و فاکتور رسمی خرید به شماره <strong style="font-family:ui-monospace,monospace;">${escapeEmailHtml(invoiceNo)}</strong> صادر گردید.`
    : `وضعیت سفارش <strong style="font-family:ui-monospace,monospace;">${escapeEmailHtml(order.orderCode)}</strong> به‌روزرسانی شد.`;

  const introEn = opts.isPaidOfficial
    ? `Your payment for order <strong style="font-family:ui-monospace,monospace;">${escapeEmailHtml(order.orderCode)}</strong> has been verified and your official invoice <strong style="font-family:ui-monospace,monospace;">${escapeEmailHtml(invoiceNo)}</strong> is issued below.`
    : `The status of your order <strong style="font-family:ui-monospace,monospace;">${escapeEmailHtml(order.orderCode)}</strong> has been updated.`;

  const bodyHtml = `
    <p style="margin:0 0 10px;">
      با سلام <strong>${escapeEmailHtml(order.customerName)}</strong> عزیز،<br/>
      ${introFa}
    </p>
    <p style="margin:0 0 14px;direction:ltr;text-align:left;color:#334155;border-top:1px solid #e2e8f0;padding-top:10px;">
      Hello <strong>${escapeEmailHtml(order.customerName)}</strong>,<br/>
      ${introEn}
    </p>
    <div style="padding:10px 14px;background:${statusMeta.bg};color:${statusMeta.color};font-weight:700;font-size:13px;border:1px solid #cbd5e1;">
      وضعیت سفارش: ${escapeEmailHtml(statusMeta.fa)} &nbsp;·&nbsp; <span style="direction:ltr;display:inline-block;">Status: ${escapeEmailHtml(statusMeta.en)}</span>
    </div>
    ${officialPartyHtml}
    ${noteHtml}
    ${buildItemsTableHtml(order)}
  `;

  const subject = sanitizeEmailHeaderValue(
    opts.isPaidOfficial
      ? `فاکتور رسمی خرید ${invoiceNo} | Official Invoice ${invoiceNo}`
      : `به‌روزرسانی سفارش ${order.orderCode}: ${statusMeta.fa} | Order ${statusMeta.en}`
  );

  const text = [
    `با سلام ${order.customerName} عزیز،`,
    opts.isPaidOfficial
      ? `پرداخت شما برای سفارش ${order.orderCode} تأیید شد و فاکتور رسمی ${invoiceNo} صادر گردید.`
      : `وضعیت سفارش ${order.orderCode} به «${statusMeta.fa}» تغییر یافت.`,
    `مبلغ کل: ${totalFa}`,
    opts.isPaidOfficial ? `خریدار: ${order.customerName} (${order.phone}) | ارسال: ${shipLabel.fa}` : '',
    order.paymentRef ? `کد پیگیری پرداخت: ${order.paymentRef}` : '',
    order.adminNote ? `توضیحات فروشنده: ${order.adminNote}` : '',
    '',
    '---',
    `Hello ${order.customerName},`,
    opts.isPaidOfficial
      ? `Your payment for order ${order.orderCode} is verified. Official invoice: ${invoiceNo}.`
      : `Your order ${order.orderCode} status is now: ${statusMeta.en}.`,
    `Grand Total: ${totalEn}`,
    order.adminNote ? `Seller Note: ${order.adminNote}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    subject,
    text,
    html: wrapBilingualShell({
      badgeFa: opts.isPaidOfficial ? 'فاکتور رسمی پرداخت‌شده' : 'به‌روزرسانی وضعیت سفارش',
      badgeEn: opts.isPaidOfficial ? 'OFFICIAL PAID INVOICE' : 'ORDER STATUS UPDATE',
      titleFa: opts.isPaidOfficial
        ? `فاکتور رسمی ${invoiceNo}`
        : `وضعیت سفارش ${order.orderCode}: ${statusMeta.fa}`,
      titleEn: opts.isPaidOfficial
        ? `Official Paid Invoice ${invoiceNo}`
        : `Order ${order.orderCode} — ${statusMeta.en}`,
      codeLabel: `Order: ${order.orderCode}  |  Invoice: ${invoiceNo}`,
      bodyHtml,
    }),
  };
}

/** 5. Customer email when admin sends a reply message on the order. */
export function buildCustomerAdminReplyEmail(
  order: EmailOrderView,
  replyBody: string,
  senderName: string
): RenderedEmailPayload {
  const safeSender = sanitizeEmailHeaderValue(senderName || 'Store Support', 80);
  const bodyHtml = `
    <p style="margin:0 0 10px;">
      با سلام <strong>${escapeEmailHtml(order.customerName)}</strong> عزیز،<br/>
      پاسخ جدیدی از طرف فروشنده برای سفارش <strong style="font-family:ui-monospace,monospace;">${escapeEmailHtml(order.orderCode)}</strong> ثبت شد:
    </p>
    <p style="margin:0 0 14px;direction:ltr;text-align:left;color:#334155;border-top:1px solid #e2e8f0;padding-top:10px;">
      Hello <strong>${escapeEmailHtml(order.customerName)}</strong>,<br/>
      The store admin sent a new reply regarding your order <strong style="font-family:ui-monospace,monospace;">${escapeEmailHtml(order.orderCode)}</strong>:
    </p>
    <div style="margin:14px 0;padding:14px 16px;background:#f8fafc;border:1px solid #cbd5e1;">
      <div style="font-size:11px;color:#64748b;margin-bottom:6px;">فرستنده / From: <strong>${escapeEmailHtml(safeSender)}</strong></div>
      <div style="white-space:pre-wrap;font-size:13px;color:#0f172a;">${escapeEmailHtml(replyBody)}</div>
    </div>
    <p style="margin:10px 0 0;font-size:12px;color:#475569;">
      برای مشاهده سابقه گفتگو و ارسال پاسخ، وارد بخش «پیگیری سفارش» در فروشگاه شوید.
    </p>
  `;

  const subject = sanitizeEmailHeaderValue(
    `پاسخ جدید برای سفارش ${order.orderCode} | New Reply on Order ${order.orderCode}`
  );
  const text = [
    `با سلام ${order.customerName} عزیز،`,
    `پاسخ جدید فروشنده (${safeSender}) برای سفارش ${order.orderCode}:`,
    '',
    replyBody,
    '',
    '---',
    `Hello ${order.customerName},`,
    `New reply from ${safeSender} regarding order ${order.orderCode}:`,
    '',
    replyBody,
  ].join('\n');

  return {
    subject,
    text,
    html: wrapBilingualShell({
      badgeFa: 'پاسخ پشتیبانی سفارش',
      badgeEn: 'ORDER SUPPORT REPLY',
      titleFa: `پاسخ جدید روی سفارش ${order.orderCode}`,
      titleEn: `New Message on Order ${order.orderCode}`,
      codeLabel: `Order: ${order.orderCode}`,
      bodyHtml,
    }),
  };
}

/** 6. Admin alert email (new order, payment receipt, customer message, or SMTP test). */
export function buildAdminNotificationEmail(opts: {
  eventType: 'new_order' | 'payment_proof' | 'customer_message' | 'test';
  titleFa: string;
  titleEn: string;
  lines: string[];
  order?: EmailOrderView;
}): RenderedEmailPayload {
  const badges: Record<typeof opts.eventType, { fa: string; en: string }> = {
    new_order: { fa: 'هشدار سفارش جدید ادمین', en: 'ADMIN NEW ORDER ALERT' },
    payment_proof: { fa: 'هشدار ثبت رسید پرداخت', en: 'ADMIN PAYMENT PROOF ALERT' },
    customer_message: { fa: 'پیام جدید خریدار', en: 'ADMIN CUSTOMER MESSAGE' },
    test: { fa: 'تست اتصال SMTP و اطلاع‌رسانی', en: 'SMTP & ALERT TEST' },
  };
  const badge = badges[opts.eventType];

  const linesHtml = opts.lines
    .map(
      (line) =>
        `<div style="padding:4px 0;border-bottom:1px solid #f1f5f9;font-size:13px;color:#1e293b;">${escapeEmailHtml(line)}</div>`
    )
    .join('');

  const bodyHtml = `
    <div style="margin-bottom:14px;">${linesHtml}</div>
    ${opts.order ? buildItemsTableHtml(opts.order) : ''}
  `;

  const subject = sanitizeEmailHeaderValue(`${opts.titleFa} | ${opts.titleEn}`);
  const text = [opts.titleFa, opts.titleEn, '', ...opts.lines].join('\n');

  return {
    subject,
    text,
    html: wrapBilingualShell({
      badgeFa: badge.fa,
      badgeEn: badge.en,
      titleFa: opts.titleFa,
      titleEn: opts.titleEn,
      codeLabel: opts.order
        ? `Order: ${opts.order.orderCode}${opts.order.invoiceNumber ? `  |  Invoice: ${opts.order.invoiceNumber}` : ''}`
        : undefined,
      bodyHtml,
    }),
  };
}

export interface EmailContactInquiryView {
  referenceCode: string;
  inquiryType: 'project' | 'collaboration' | 'consultation' | 'support' | 'general';
  name: string;
  email: string;
  phoneOrTelegram?: string;
  subject: string;
  message: string;
  budget?: string;
  timeline?: string;
  source?: '2d' | '3d';
}

const CONTACT_INQUIRY_LABELS: Record<
  EmailContactInquiryView['inquiryType'],
  { fa: string; en: string }
> = {
  project: { fa: 'سفارش پروژه', en: 'Project Request' },
  collaboration: { fa: 'همکاری و تیم', en: 'Collaboration' },
  consultation: { fa: 'مشاوره فنی', en: 'Technical Consultation' },
  support: { fa: 'پشتیبانی سخت‌افزار', en: 'Hardware Support' },
  general: { fa: 'پیام عمومی', en: 'General Inquiry' },
};

/** 7. Admin alert email on new Contact / Project Inquiry submission. */
export function buildContactAdminAlertEmail(
  inquiry: EmailContactInquiryView
): RenderedEmailPayload {
  const typeLabel =
    CONTACT_INQUIRY_LABELS[inquiry.inquiryType] ?? CONTACT_INQUIRY_LABELS.general;
  const safeSubject = sanitizeEmailHeaderValue(inquiry.subject, 120);
  const safeName = sanitizeEmailHeaderValue(inquiry.name, 80);

  const metaRows: Array<{ label: string; value: string; ltr?: boolean }> = [
    { label: 'نوع درخواست / Type', value: `${typeLabel.fa} · ${typeLabel.en}` },
    { label: 'فرستنده / Sender', value: inquiry.name },
    { label: 'ایمیل / Email', value: inquiry.email, ltr: true },
  ];
  if (inquiry.phoneOrTelegram) {
    metaRows.push({
      label: 'تلفن یا تلگرام / Phone or Telegram',
      value: inquiry.phoneOrTelegram,
      ltr: true,
    });
  }
  if (inquiry.budget) {
    metaRows.push({ label: 'بودجه تخمینی / Budget', value: inquiry.budget });
  }
  if (inquiry.timeline) {
    metaRows.push({ label: 'زمان‌بندی / Timeline', value: inquiry.timeline });
  }

  const metaHtml = metaRows
    .map(
      (r) =>
        `<tr>
          <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#475569;font-size:12px;width:42%;">${escapeEmailHtml(r.label)}</td>
          <td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:12px;font-weight:600;${r.ltr ? 'direction:ltr;text-align:left;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;' : ''}">${escapeEmailHtml(r.value)}</td>
        </tr>`
    )
    .join('');

  const bodyHtml = `
    <p style="margin:0 0 12px;">
      پیام جدیدی از طریق فرم تماس سایت ثبت شد. می‌توانید مستقیم به همین ایمیل Reply بزنید یا از داخل <strong>پنل ادمین ← صندوق پیام‌ها</strong> پاسخ دهید.
    </p>
    <p style="margin:0 0 14px;direction:ltr;text-align:left;color:#475569;font-size:12px;">
      A new inquiry arrived from your portfolio contact form. You can reply directly to this email or respond from Admin Panel → Messages Inbox.
    </p>
    <table role="presentation" style="width:100%;border-collapse:collapse;border:1px solid #cbd5e1;background:#f8fafc;margin-bottom:16px;">
      <tbody>${metaHtml}</tbody>
    </table>
    <div style="padding:14px 16px;background:#ffffff;border:1px solid #cbd5e1;">
      <div style="font-size:12px;font-weight:700;color:#0f172a;margin-bottom:6px;">موضوع / Subject: ${escapeEmailHtml(inquiry.subject)}</div>
      <div style="white-space:pre-wrap;font-size:13px;color:#1e293b;">${escapeEmailHtml(inquiry.message)}</div>
    </div>
  `;

  const subject = sanitizeEmailHeaderValue(
    `پیام جدید [${inquiry.referenceCode}] ${typeLabel.fa}: ${safeSubject} | From ${safeName}`
  );
  const text = [
    `پیام جدید از فرم تماس سایت (${inquiry.referenceCode})`,
    `نوع درخواست: ${typeLabel.fa} (${typeLabel.en})`,
    `فرستنده: ${inquiry.name}`,
    `ایمیل: ${inquiry.email}`,
    inquiry.phoneOrTelegram ? `تلفن/تلگرام: ${inquiry.phoneOrTelegram}` : '',
    inquiry.budget ? `بودجه: ${inquiry.budget}` : '',
    inquiry.timeline ? `زمان‌بندی: ${inquiry.timeline}` : '',
    `موضوع: ${inquiry.subject}`,
    '',
    inquiry.message,
  ]
    .filter(Boolean)
    .join('\n');

  return {
    subject,
    text,
    html: wrapBilingualShell({
      badgeFa: 'پیام جدید فرم تماس و پروژه',
      badgeEn: 'NEW PORTFOLIO INQUIRY',
      titleFa: `${typeLabel.fa}: ${inquiry.subject}`,
      titleEn: `${typeLabel.en} from ${inquiry.name}`,
      codeLabel: `Ref: ${inquiry.referenceCode}  |  Source: ${(inquiry.source || '2d').toUpperCase()}`,
      bodyHtml,
      footerFa: 'پورتفولیو و پروژه‌های پارسا وکیلی',
      footerEn: 'Parsa Vakili Portfolio & Studio',
    }),
  };
}

/** 8. Automatic bilingual confirmation email to the visitor after submitting a contact inquiry. */
export function buildContactVisitorAutoReplyEmail(
  inquiry: EmailContactInquiryView,
  ownerInfo?: { ownerNameFa?: string; ownerNameEn?: string; website?: string }
): RenderedEmailPayload {
  const typeLabel =
    CONTACT_INQUIRY_LABELS[inquiry.inquiryType] ?? CONTACT_INQUIRY_LABELS.general;
  const ownerFa = ownerInfo?.ownerNameFa || 'پارسا وکیلی';
  const ownerEn = ownerInfo?.ownerNameEn || 'Parsa Vakili';

  const bodyHtml = `
    <p style="margin:0 0 10px;">
      با سلام <strong>${escapeEmailHtml(inquiry.name)}</strong> عزیز،<br/>
      پیام شما با موضوع «<strong>${escapeEmailHtml(inquiry.subject)}</strong>» با موفقیت دریافت و در سیستم ثبت شد. در کوتاه‌ترین زمان ممکن آن را بررسی کرده و به همین آدرس ایمیل پاسخ خواهم داد.
    </p>
    <p style="margin:0 0 14px;direction:ltr;text-align:left;color:#334155;border-top:1px solid #e2e8f0;padding-top:10px;">
      Hello <strong>${escapeEmailHtml(inquiry.name)}</strong>,<br/>
      Thank you for reaching out. Your ${escapeEmailHtml(typeLabel.en.toLowerCase())} regarding <strong>${escapeEmailHtml(inquiry.subject)}</strong> has been received and logged. ${escapeEmailHtml(ownerEn)} will review it and reply to this email shortly.
    </p>
    <div style="margin:14px 0;padding:14px 16px;background:#f8fafc;border:1px solid #cbd5e1;font-size:12px;">
      <div style="margin-bottom:4px;"><strong>کد پیگیری / Reference Code:</strong> <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#0369a1;font-weight:700;">${escapeEmailHtml(inquiry.referenceCode)}</span></div>
      <div style="margin-bottom:4px;"><strong>نوع درخواست / Inquiry Type:</strong> ${escapeEmailHtml(typeLabel.fa)} · ${escapeEmailHtml(typeLabel.en)}</div>
      <div style="margin-top:8px;padding-top:8px;border-top:1px solid #e2e8f0;white-space:pre-wrap;color:#334155;">${escapeEmailHtml(inquiry.message)}</div>
    </div>
    <p style="margin:0;font-size:12px;color:#475569;">
      با احترام، ${escapeEmailHtml(ownerFa)}
    </p>
  `;

  const subject = sanitizeEmailHeaderValue(
    `دریافت پیام شما [${inquiry.referenceCode}] | Message Received (${inquiry.referenceCode})`
  );
  const text = [
    `با سلام ${inquiry.name} عزیز،`,
    `پیام شما با موضوع «${inquiry.subject}» و کد پیگیری ${inquiry.referenceCode} دریافت شد.`,
    `در اسرع وقت پاسخ شما ارسال خواهد شد.`,
    '',
    '---',
    `Hello ${inquiry.name},`,
    `We received your message "${inquiry.subject}" (Ref: ${inquiry.referenceCode}).`,
    `${ownerEn} will review it and reply shortly.`,
  ].join('\n');

  return {
    subject,
    text,
    html: wrapBilingualShell({
      badgeFa: 'تأیید دریافت پیام',
      badgeEn: 'INQUIRY RECEIVED',
      titleFa: `پیام شما با کد ${inquiry.referenceCode} ثبت شد`,
      titleEn: `Your message (${inquiry.referenceCode}) has been received`,
      codeLabel: `Ref: ${inquiry.referenceCode}`,
      bodyHtml,
      footerFa: 'پورتفولیو و پروژه‌های پارسا وکیلی',
      footerEn: 'Parsa Vakili Portfolio & Studio',
    }),
  };
}

/** 9. Direct bilingual admin reply email sent from Admin Messages Inbox to the visitor. */
export function buildContactAdminReplyEmail(opts: {
  referenceCode: string;
  visitorName: string;
  originalSubject: string;
  originalMessage: string;
  replyBody: string;
  senderName: string;
}): RenderedEmailPayload {
  const safeSender = sanitizeEmailHeaderValue(opts.senderName || 'Parsa Vakili', 80);
  const safeSubject = sanitizeEmailHeaderValue(opts.originalSubject, 120);

  const bodyHtml = `
    <p style="margin:0 0 10px;">
      با سلام <strong>${escapeEmailHtml(opts.visitorName)}</strong> عزیز،<br/>
      پاسخ پیام شما با کد پیگیری <strong style="font-family:ui-monospace,monospace;">${escapeEmailHtml(opts.referenceCode)}</strong> ارسال شد:
    </p>
    <p style="margin:0 0 14px;direction:ltr;text-align:left;color:#334155;border-top:1px solid #e2e8f0;padding-top:10px;">
      Hello <strong>${escapeEmailHtml(opts.visitorName)}</strong>,<br/>
      Here is a reply to your inquiry (<strong style="font-family:ui-monospace,monospace;">${escapeEmailHtml(opts.referenceCode)}</strong>):
    </p>
    <div style="margin:14px 0;padding:16px;background:#f8fafc;border:1px solid #cbd5e1;">
      <div style="font-size:11px;color:#64748b;margin-bottom:8px;">پاسخ از / Reply from: <strong>${escapeEmailHtml(safeSender)}</strong></div>
      <div style="white-space:pre-wrap;font-size:13px;color:#0f172a;line-height:1.8;">${escapeEmailHtml(opts.replyBody)}</div>
    </div>
    <div style="margin-top:16px;padding:12px 14px;background:#ffffff;border:1px solid #e2e8f0;font-size:12px;color:#64748b;">
      <div style="font-weight:600;color:#475569;margin-bottom:4px;">پیام اصلی شما / Your Original Message (${escapeEmailHtml(opts.originalSubject)}):</div>
      <div style="white-space:pre-wrap;">${escapeEmailHtml(opts.originalMessage)}</div>
    </div>
  `;

  const subject = sanitizeEmailHeaderValue(
    `پاسخ: ${safeSubject} [${opts.referenceCode}] | Re: ${safeSubject}`
  );
  const text = [
    `با سلام ${opts.visitorName} عزیز،`,
    `پاسخ ${safeSender} به پیام شما (${opts.referenceCode} - ${opts.originalSubject}):`,
    '',
    opts.replyBody,
    '',
    '---',
    `Hello ${opts.visitorName},`,
    `Reply from ${safeSender} regarding "${opts.originalSubject}" (${opts.referenceCode}):`,
    '',
    opts.replyBody,
  ].join('\n');

  return {
    subject,
    text,
    html: wrapBilingualShell({
      badgeFa: 'پاسخ مستقیم به پیام شما',
      badgeEn: 'DIRECT REPLY',
      titleFa: `پاسخ به: ${opts.originalSubject}`,
      titleEn: `Re: ${opts.originalSubject}`,
      codeLabel: `Ref: ${opts.referenceCode}`,
      bodyHtml,
      footerFa: 'پورتفولیو و پروژه‌های پارسا وکیلی',
      footerEn: 'Parsa Vakili Portfolio & Studio',
    }),
  };
}

/** 10. Admin alert email when a visitor posts a new Guestbook entry awaiting moderation. */
export function buildGuestbookAdminAlertEmail(entry: {
  id: string;
  name: string;
  message: string;
  contact?: string;
  status: 'pending' | 'approved' | 'rejected';
}): RenderedEmailPayload {
  const safeName = sanitizeEmailHeaderValue(entry.name, 80);
  const statusFa =
    entry.status === 'pending'
      ? 'در انتظار تأیید ادمین'
      : entry.status === 'approved'
        ? 'تأییدشده'
        : 'ردشده';
  const statusEn =
    entry.status === 'pending'
      ? 'Pending Admin Approval'
      : entry.status === 'approved'
        ? 'Approved'
        : 'Rejected';

  const bodyHtml = `
    <p style="margin:0 0 10px;">
      یک نظر جدید توسط <strong>${escapeEmailHtml(entry.name)}</strong> در <strong>دفتر مهمان سایت</strong> ثبت شد. برای تأیید، پاسخ یا مدیریت آن وارد پنل ادمین ← دفتر مهمان‌ها شوید.
    </p>
    <p style="margin:0 0 14px;direction:ltr;text-align:left;color:#475569;font-size:12px;">
      A new guestbook entry was submitted by <strong>${escapeEmailHtml(entry.name)}</strong>. Open Admin Panel → Guestbook to approve, reply, or moderate it.
    </p>
    <div style="padding:14px 16px;background:#f8fafc;border:1px solid #cbd5e1;font-size:13px;">
      <div style="font-size:12px;color:#475569;margin-bottom:6px;">
        <strong>وضعیت / Status:</strong> ${escapeEmailHtml(statusFa)} · ${escapeEmailHtml(statusEn)}
        ${entry.contact ? `<br/><strong>وب‌سایت / Link:</strong> <span style="direction:ltr;display:inline-block;font-family:ui-monospace,monospace;">${escapeEmailHtml(entry.contact)}</span>` : ''}
      </div>
      <div style="white-space:pre-wrap;color:#0f172a;margin-top:8px;padding-top:8px;border-top:1px solid #e2e8f0;">${escapeEmailHtml(entry.message)}</div>
    </div>
  `;

  const subject = sanitizeEmailHeaderValue(
    `نظر جدید در دفتر مهمان از ${safeName} | New Guestbook Entry from ${safeName}`
  );
  const text = [
    `نظر جدید در دفتر مهمان سایت`,
    `نویسنده: ${entry.name}`,
    `وضعیت: ${statusFa} (${statusEn})`,
    entry.contact ? `لینک: ${entry.contact}` : '',
    '',
    entry.message,
  ]
    .filter(Boolean)
    .join('\n');

  return {
    subject,
    text,
    html: wrapBilingualShell({
      badgeFa: 'اعلان دفتر مهمان',
      badgeEn: 'GUESTBOOK ALERT',
      titleFa: `پیام جدید در دفتر مهمان از ${entry.name}`,
      titleEn: `New Guestbook Note from ${entry.name}`,
      codeLabel: `Guestbook ID: ${entry.id.slice(0, 12)}`,
      bodyHtml,
      footerFa: 'پورتفولیو و پروژه‌های پارسا وکیلی',
      footerEn: 'Parsa Vakili Portfolio & Studio',
    }),
  };
}

/** 11. Bilingual 6-digit email verification / entry OTP code for store checkout. */
export function buildEmailOtpVerificationEmail(opts: {
  code: string;
  email: string;
  expiresMinutes: number;
  storeNameFa?: string;
  storeNameEn?: string;
}): RenderedEmailPayload {
  const safeCode = normalizeEmailDigits(opts.code).slice(0, 8) || '000000';
  const mins = Math.max(1, Math.min(60, Math.round(opts.expiresMinutes || 10)));
  const storeFa = sanitizeEmailHeaderValue(
    opts.storeNameFa || 'فروشگاه مهندسی پارسا وکیلی',
    80
  );
  const storeEn = sanitizeEmailHeaderValue(
    opts.storeNameEn || 'Parsa Vakili Hardware Store',
    80
  );

  const bodyHtml = `
    <p style="margin:0 0 10px;">
      برای تأیید ایمیل و ادامه ورود به ثبت سفارش در <strong>${escapeEmailHtml(storeFa)}</strong>، کد ۶ رقمی زیر را در فرم فروشگاه وارد کنید:
    </p>
    <p style="margin:0 0 16px;direction:ltr;text-align:left;color:#475569;font-size:12px;">
      Enter the 6-digit verification code below in <strong>${escapeEmailHtml(storeEn)}</strong> to verify your email and continue checkout:
    </p>
    <div style="margin:16px 0;padding:18px 16px;background:#0f172a;border:2px solid #06b6d4;text-align:center;">
      <div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">کد ورود و تأیید ایمیل · Verification Code</div>
      <div style="direction:ltr;display:inline-block;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;font-weight:800;letter-spacing:0.32em;color:#22d3ee;padding-left:0.32em;">${escapeEmailHtml(safeCode)}</div>
      <div style="margin-top:8px;font-size:11px;color:#cbd5e1;">
        اعتبار کد: ${mins} دقیقه &nbsp;·&nbsp; <span style="direction:ltr;display:inline-block;">Valid for ${mins} minutes</span>
      </div>
    </div>
    <p style="margin:10px 0 0;font-size:12px;color:#64748b;">
      اگر شما درخواست این کد را نداده‌اید، این ایمیل را نادیده بگیرید. کد خود را در اختیار دیگران قرار ندهید.
    </p>
    <p style="margin:4px 0 0;direction:ltr;text-align:left;font-size:11px;color:#64748b;">
      If you did not request this code, you can safely ignore this email. Never share your verification code.
    </p>
  `;

  const subject = sanitizeEmailHeaderValue(
    `کد تأیید ایمیل: ${safeCode} | Verification Code: ${safeCode}`
  );
  const text = [
    `${storeFa}`,
    `کد ورود و تأیید ایمیل شما: ${safeCode}`,
    `این کد تا ${mins} دقیقه معتبر است.`,
    '',
    '---',
    `${storeEn}`,
    `Your email verification code: ${safeCode}`,
    `This code expires in ${mins} minutes.`,
    'If you did not request this code, please ignore this email.',
  ].join('\n');

  return {
    subject,
    text,
    html: wrapBilingualShell({
      badgeFa: 'کد ورود و تأیید ایمیل',
      badgeEn: 'EMAIL VERIFICATION CODE',
      titleFa: 'تأیید آدرس ایمیل برای ادامه خرید',
      titleEn: 'Verify Your Email to Continue Checkout',
      codeLabel: `Code expires in ${mins} min`,
      bodyHtml,
      footerFa: storeFa,
      footerEn: storeEn,
    }),
  };
}

