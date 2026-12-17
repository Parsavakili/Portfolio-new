import React, { useEffect, useMemo, useState } from 'react';
import { useAccessibleDialog } from '../utils/useAccessibleDialog';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Mail,
  MessageSquare,
  Phone,
  RefreshCw,
  Save,
  Search,
  Send,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
  SHIPPING_RATES,
  buildOrderShareMessage,
  buildOrdersCsv,
  formatShopPrice,
  resolveInvoiceNumber,
} from '../shop/shopLogic';
import type {
  OrderEmailDeliveryKind,
  OrderStatus,
  PaymentStatus,
  ShopOrder,
} from '../shop/shopTypes';
import { useShopStore } from '../store/useShopStore';

const ALL_STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
];

const ALL_PAYMENT_STATUSES: PaymentStatus[] = [
  'unpaid',
  'submitted',
  'verified',
  'cod',
];

function formatEmailKindLabel(
  kind: OrderEmailDeliveryKind,
  isFa: boolean
): string {
  switch (kind) {
    case 'confirmation':
      return isFa ? 'تأیید خرید' : 'Order confirmation';
    case 'payment_proof':
      return isFa ? 'دریافت رسید' : 'Payment proof';
    case 'invoice':
      return isFa ? 'فاکتور رسمی' : 'Official invoice';
    case 'status':
      return isFa ? 'وضعیت سفارش' : 'Status update';
    case 'reply':
      return isFa ? 'پاسخ ادمین' : 'Admin reply';
  }
}

function formatCustomerEmailError(
  code: string | null | undefined,
  isFa: boolean,
  detail?: string | null
): string {
  let base: string;
  switch (code) {
    case 'resend_domain_unverified':
      base = isFa
        ? 'ایمیل به مشتری ارسال نشد: سرویس Resend بدون دامنه تأییدشده فقط به ایمیل ادمین می‌فرستد. از تب «پرداخت و هشدارها» جیمیل شخصی را فعال کنید.'
        : 'Customer email blocked by Resend sandbox. Enable Personal Gmail App Password in Store Alerts & Payment.';
      break;
    case 'resend_invalid_key':
      base = isFa
        ? 'کلید API سرویس Resend نامعتبر است.'
        : 'Resend API key is invalid.';
      break;
    case 'no_email_provider':
      base = isFa
        ? 'هیچ سرویس ایمیلی (جیمیل یا SMTP) در تب «پرداخت و هشدارها» تنظیم نشده است.'
        : 'No email provider configured in Store Alerts & Payment tab.';
      break;
    case 'secret_decrypt_failed':
      base = isFa
        ? 'رمز ایمیل ذخیره‌شده قابل رمزگشایی نیست؛ از تب «پرداخت و هشدارها» رمز را مجدداً ذخیره کنید.'
        : 'Stored email password could not be decrypted; re-save it in Store Alerts & Payment.';
      break;
    case 'relay_denied':
      base = isFa
        ? 'سرور SMTP ارسال به ایمیل مشتریان خارجی را مسدود کرده است (Relay Denied). در تب «پرداخت و هشدارها» روی جیمیل شخصی قرار دهید.'
        : 'SMTP server rejected external customer relay. Switch primary email to Personal Gmail in Store Alerts & Payment.';
      break;
    case 'sender_mismatch':
      base = isFa
        ? 'آدرس فرستنده (From Email) با حساب SMTP همخوانی ندارد و توسط سرور رد شد.'
        : 'SMTP From address mismatch rejected by mail server.';
      break;
    case 'recipient_rejected':
      base = isFa
        ? 'سرور ایمیل آدرس گیرنده مشتری را نپذیرفت.'
        : 'Mail server rejected the customer recipient address.';
      break;
    case 'smtp_auth_failed':
      base = isFa
        ? 'احراز هویت سرور SMTP رد شد (نام کاربری یا رمز SMTP نادرست است).'
        : 'SMTP authentication failed. Check SMTP username/password.';
      break;
    case 'gmail_auth_failed':
      base = isFa
        ? 'احراز هویت جیمیل رد شد (رمز ۱۶ رقمی App Password جیمیل را بررسی کنید).'
        : 'Gmail App Password authentication failed.';
      break;
    case 'smtp_timeout':
      base = isFa
        ? 'اتصال به سرور ایمیل با تایم‌اوت مواجه شد.'
        : 'Email server connection timed out.';
      break;
    case 'smtp_connection_failed':
      base = isFa
        ? 'برقراری اتصال با سرور ایمیل ناموفق بود.'
        : 'Could not connect to the email server.';
      break;
    case 'invalid_customer_email':
      base = isFa
        ? 'آدرس ایمیل مشتری نامعتبر است.'
        : 'Customer email address is invalid.';
      break;
    default:
      base = isFa
        ? 'ارسال ایمیل به مشتری ناموفق بود. در تب «پرداخت و هشدارها» عیب‌یاب را اجرا کنید.'
        : 'Could not deliver email to customer. Run diagnostics in Store Alerts & Payment.';
      break;
  }
  return detail ? `${base} [${detail}]` : base;
}

interface OrdersAdminManagerProps {
  isFa: boolean;
}

export const OrdersAdminManager: React.FC<OrdersAdminManagerProps> = ({ isFa }) => {
  const orders = useShopStore((s) => s.orders);
  const ordersBusy = useShopStore((s) => s.ordersBusy);
  const adminError = useShopStore((s) => s.adminError);
  const lastInvoiceEmailSent = useShopStore((s) => s.lastInvoiceEmailSent);
  const lastCustomerEmailSent = useShopStore((s) => s.lastCustomerEmailSent);
  const lastCustomerEmailError = useShopStore((s) => s.lastCustomerEmailError);
  const lastCustomerEmailDetail = useShopStore((s) => s.lastCustomerEmailDetail);
  const loadOrders = useShopStore((s) => s.loadOrders);
  const updateOrderStatus = useShopStore((s) => s.updateOrderStatus);
  const sendAdminOrderMessage = useShopStore((s) => s.sendAdminOrderMessage);
  const resendOrderEmail = useShopStore((s) => s.resendOrderEmail);
  const deleteOrder = useShopStore((s) => s.deleteOrder);
  const openInvoiceModal = useShopStore((s) => s.openInvoiceModal);

  const [filterStatus, setFilterStatus] = useState<'all' | OrderStatus>('all');
  const [filterPayment, setFilterPayment] = useState<'all' | PaymentStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<
    'newest' | 'oldest' | 'highest_total' | 'lowest_total'
  >('newest');
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [draftTrackingCodes, setDraftTrackingCodes] = useState<Record<string, string>>(
    {}
  );
  const [draftStatuses, setDraftStatuses] = useState<Record<string, OrderStatus>>({});
  const [draftPaymentStatuses, setDraftPaymentStatuses] = useState<
    Record<string, PaymentStatus>
  >({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [verifiedBannerCode, setVerifiedBannerCode] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{
    text: string;
    tone: 'success' | 'error' | 'info';
  } | null>(null);
  const [receiptZoomUrl, setReceiptZoomUrl] = useState<string | null>(null);
  const receiptDialogRef = useAccessibleDialog(Boolean(receiptZoomUrl), () => setReceiptZoomUrl(null));
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = orders.filter((o) => {
      if (filterStatus !== 'all' && o.status !== filterStatus) return false;
      const pStatus: PaymentStatus =
        o.paymentStatus ?? (o.paymentMethod === 'cod' ? 'cod' : 'unpaid');
      if (filterPayment !== 'all' && pStatus !== filterPayment) return false;
      if (!q) return true;
      return (
        o.orderCode.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        (o.email && o.email.toLowerCase().includes(q)) ||
        o.phone.toLowerCase().includes(q) ||
        (o.city && o.city.toLowerCase().includes(q)) ||
        (o.trackingCode && o.trackingCode.toLowerCase().includes(q)) ||
        (o.couponCode && o.couponCode.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') {
        return (a.createdAt || '').localeCompare(b.createdAt || '');
      }
      if (sortBy === 'highest_total') {
        return (b.totalToman || 0) - (a.totalToman || 0);
      }
      if (sortBy === 'lowest_total') {
        return (a.totalToman || 0) - (b.totalToman || 0);
      }
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }, [orders, filterStatus, filterPayment, searchQuery, sortBy]);

  const handleExportOrdersCsv = () => {
    const csv = buildOrdersCsv(filtered);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `store-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSaveOrder = async (order: ShopOrder) => {
    const nextStatus = draftStatuses[order.id] ?? order.status;
    const nextPaymentStatus =
      draftPaymentStatuses[order.id] ??
      order.paymentStatus ??
      (order.paymentMethod === 'cod' ? 'cod' : 'unpaid');
    const nextNote =
      draftNotes[order.id] !== undefined ? draftNotes[order.id] : order.adminNote;
    const nextTrackingCode =
      draftTrackingCodes[order.id] !== undefined
        ? draftTrackingCodes[order.id].trim()
        : (order.trackingCode ?? '');
    const ok = await updateOrderStatus(
      order.id,
      nextStatus,
      nextNote,
      true,
      nextPaymentStatus,
      nextTrackingCode
    );
    if (ok) {
      setDraftStatuses((prev) => {
        if (!(order.id in prev)) return prev;
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
      setDraftPaymentStatuses((prev) => {
        if (!(order.id in prev)) return prev;
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
      setDraftNotes((prev) => {
        if (!(order.id in prev)) return prev;
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
      setDraftTrackingCodes((prev) => {
        if (!(order.id in prev)) return prev;
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
      const {
        lastCustomerEmailSent: mailed,
        lastCustomerEmailError: mailErr,
        lastCustomerEmailDetail: mailDetail,
      } = useShopStore.getState();
      setActionNotice(
        mailed
          ? {
              tone: 'success',
              text: isFa
                ? `تغییرات سفارش ${order.orderCode} ذخیره شد و ایمیل اطلاع‌رسانی برای خریدار ارسال گردید.`
                : `Order ${order.orderCode} updated and customer notification email sent.`,
            }
          : order.email && mailErr
            ? {
                tone: 'error',
                text: `${
                  isFa
                    ? `تغییرات سفارش ${order.orderCode} ذخیره شد، اما `
                    : `Order ${order.orderCode} saved, but `
                }${formatCustomerEmailError(mailErr, isFa, mailDetail)}`,
              }
            : {
                tone: 'info',
                text: isFa
                  ? `تغییرات سفارش ${order.orderCode} ذخیره شد.`
                  : `Order ${order.orderCode} updated.`,
              }
      );
    }
  };

  const handleConfirmPaid = async (order: ShopOrder) => {
    const nextStatus = order.status === 'pending' ? 'confirmed' : order.status;
    const nextNote =
      draftNotes[order.id] !== undefined ? draftNotes[order.id] : order.adminNote;
    const ok = await updateOrderStatus(
      order.id,
      nextStatus,
      nextNote,
      true,
      'verified'
    );
    if (ok) {
      setDraftStatuses((prev) => {
        if (!(order.id in prev)) return prev;
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
      setDraftPaymentStatuses((prev) => {
        if (!(order.id in prev)) return prev;
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
      setDraftNotes((prev) => {
        if (!(order.id in prev)) return prev;
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
      setVerifiedBannerCode(order.orderCode);
    }
  };

  const handleResendOrderEmail = async (order: ShopOrder) => {
    setActionNotice(null);
    const kind = order.paymentStatus === 'verified' ? 'invoice' : 'confirmation';
    const result = await resendOrderEmail(order.id, kind);
    if (result.ok && result.sent) {
      setActionNotice({
        tone: 'success',
        text: isFa
          ? `ایمیل ${kind === 'invoice' ? 'فاکتور رسمی' : 'تأیید خرید و پیش‌فاکتور'} با موفقیت به ${order.email} ارسال شد${result.channel ? ` (${result.channel})` : ''}.`
          : `${kind === 'invoice' ? 'Official invoice' : 'Order confirmation'} email sent to ${order.email}${result.channel ? ` via ${result.channel}` : ''}.`,
      });
    } else {
      setActionNotice({
        tone: 'error',
        text: formatCustomerEmailError(
          result.error || 'email_delivery_failed',
          isFa,
          result.detail
        ),
      });
    }
  };

  const handleCopySummary = async (order: ShopOrder) => {
    try {
      const summary = buildOrderShareMessage(order, isFa ? 'fa' : 'en');
      await navigator.clipboard.writeText(
        `${summary}\nPhone: ${order.phone}${order.address ? `\nAddress: ${order.city} — ${order.address}` : ''}`
      );
      setCopiedId(order.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-white">
            {isFa ? 'سفارش‌های ثبت‌شده مشتریان' : 'Customer Orders'}
          </h3>
          <p className="text-[11px] text-slate-400">
            {isFa
              ? 'بررسی فیش پرداخت، تأیید واریز، پاسخ به پیام‌های مشتری، تماس مستقیم و تغییر وضعیت ارسال.'
              : 'Verify submitted payment proofs, reply to customer order messages, contact buyers, and update fulfillment.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportOrdersCsv}
            data-testid="admin-export-orders-csv-btn"
            className="inline-flex h-8 items-center gap-1.5 border border-emerald-500/45 bg-emerald-500/10 px-3 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isFa ? 'خروجی CSV' : 'Export CSV'}</span>
          </button>

          <button
            type="button"
            disabled={ordersBusy}
            onClick={() => void loadOrders()}
            className="inline-flex h-8 items-center gap-1.5 border border-slate-700 bg-[#050914] px-3 text-xs text-slate-200 hover:border-cyan-500 hover:text-cyan-500"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${ordersBusy ? 'animate-spin' : ''}`} />
            <span>{isFa ? 'به‌روزرسانی' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Search, Payment Status Filter & Sort Bar */}
      <div className="grid gap-2 sm:grid-cols-12">
        <div className="relative sm:col-span-6">
          <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            aria-label={isFa ? 'جستجوی سفارش‌ها' : 'Search orders'}
            type="search"
            data-testid="admin-orders-search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isFa
                ? 'جستجو با کد سفارش، نام مشتری، ایمیل، تلفن، شهر یا کد رهگیری...'
                : 'Search order code, name, email, phone, city, or tracking...'
            }
            className="h-9 w-full border border-slate-700 bg-[#050914] ps-8 pe-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
        </div>
        <select
          aria-label={isFa ? 'فیلتر وضعیت پرداخت' : 'Filter by payment status'}
          value={filterPayment}
          onChange={(e) =>
            setFilterPayment(e.target.value as 'all' | PaymentStatus)
          }
          className="lg-select h-9 text-xs sm:col-span-3"
        >
          <option value="all">
            {isFa ? 'همه وضعیت‌های پرداخت' : 'All Payments'}
          </option>
          {ALL_PAYMENT_STATUSES.map((pst) => (
            <option key={pst} value={pst}>
              {isFa ? PAYMENT_STATUS_META[pst].labelFa : PAYMENT_STATUS_META[pst].labelEn}
            </option>
          ))}
        </select>
        <select
          aria-label={isFa ? 'مرتب‌سازی سفارش‌ها' : 'Sort orders'}
          value={sortBy}
          onChange={(e) =>
            setSortBy(
              e.target.value as
                | 'newest'
                | 'oldest'
                | 'highest_total'
                | 'lowest_total'
            )
          }
          className="lg-select h-9 text-xs sm:col-span-3"
        >
          <option value="newest">{isFa ? 'جدیدترین سفارش' : 'Newest First'}</option>
          <option value="oldest">{isFa ? 'قدیمی‌ترین سفارش' : 'Oldest First'}</option>
          <option value="highest_total">
            {isFa ? 'بیشترین مبلغ' : 'Highest Total'}
          </option>
          <option value="lowest_total">
            {isFa ? 'کمترین مبلغ' : 'Lowest Total'}
          </option>
        </select>
      </div>

      {/* Status Filter */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setFilterStatus('all')}
          className={`border px-2.5 py-1 text-[11px] font-medium ${
            filterStatus === 'all'
              ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
              : 'border-slate-800 bg-[#050914] text-slate-400 hover:text-white'
          }`}
        >
          {isFa ? `همه (${orders.length})` : `All (${orders.length})`}
        </button>
        {ALL_STATUSES.map((st) => {
          const count = orders.filter((o) => o.status === st).length;
          const meta = ORDER_STATUS_META[st];
          return (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStatus(st)}
              className={`border px-2.5 py-1 text-[11px] font-medium ${
                filterStatus === st
                  ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                  : 'border-slate-800 bg-[#050914] text-slate-400 hover:text-white'
              }`}
            >
              {isFa ? meta.labelFa : meta.labelEn} ({count})
            </button>
          );
        })}
      </div>

      {adminError && (
        <div className="border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          {adminError}
        </div>
      )}

      {verifiedBannerCode && (
        <div
          data-testid="admin-invoice-verified-banner"
          className="flex items-center justify-between gap-2 border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200"
        >
          <span>
            {isFa
              ? `پرداخت سفارش ${verifiedBannerCode} تأیید و فاکتور رسمی صادر شد.${
                  lastInvoiceEmailSent || lastCustomerEmailSent
                    ? ' (ایمیل فاکتور برای مشتری ارسال گردید)'
                    : lastCustomerEmailError
                      ? ` (${formatCustomerEmailError(lastCustomerEmailError, true, lastCustomerEmailDetail)})`
                      : ''
                }`
              : `Payment verified & official invoice issued for ${verifiedBannerCode}.${
                  lastInvoiceEmailSent || lastCustomerEmailSent
                    ? ' (Customer invoice email sent)'
                    : lastCustomerEmailError
                      ? ` (${formatCustomerEmailError(lastCustomerEmailError, false, lastCustomerEmailDetail)})`
                      : ''
                }`}
          </span>
          <button
            type="button"
            onClick={() => setVerifiedBannerCode(null)}
            className="text-emerald-300 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {actionNotice && (
        <div
          data-testid="admin-order-action-notice"
          className={`flex items-center justify-between gap-2 border px-3 py-2 text-xs ${
            actionNotice.tone === 'error'
              ? 'border-rose-500/45 bg-rose-500/10 text-rose-200'
              : actionNotice.tone === 'success'
                ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-200'
                : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200'
          }`}
        >
          <span>{actionNotice.text}</span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-current opacity-75 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="border border-slate-800 bg-[#050914] p-8 text-center text-xs text-slate-400">
          {isFa ? 'سفارشی در این وضعیت ثبت نشده است.' : 'No orders match this status.'}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((order) => {
            const currentStatus = draftStatuses[order.id] ?? order.status;
            const resolvedPaymentStatus: PaymentStatus =
              order.paymentStatus ??
              (order.paymentMethod === 'cod' ? 'cod' : 'unpaid');
            const currentPaymentStatus =
              draftPaymentStatuses[order.id] ?? resolvedPaymentStatus;
            const currentNote =
              draftNotes[order.id] !== undefined
                ? draftNotes[order.id]
                : order.adminNote;
            const currentTracking =
              draftTrackingCodes[order.id] !== undefined
                ? draftTrackingCodes[order.id]
                : (order.trackingCode ?? '');
            const paymentMeta =
              PAYMENT_STATUS_META[resolvedPaymentStatus] ??
              PAYMENT_STATUS_META.unpaid;
            const messages = order.messages ?? [];
            const replyDraft = replyDrafts[order.id] ?? '';

            return (
              <div
                key={order.id}
                data-testid={`admin-order-${order.orderCode}`}
                className="space-y-3 border border-slate-800 bg-[#050914] p-4 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 pb-2.5">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span dir="ltr" className="font-mono text-sm font-bold text-cyan-500">
                        {order.orderCode}
                      </span>
                      <span dir="ltr" className="border border-slate-700 bg-[#090F1E] px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                        {resolveInvoiceNumber(order)}
                      </span>
                      <span
                        className={`border px-2 py-0.5 text-[10px] font-semibold ${
                          paymentMeta.tone === 'emerald'
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                            : paymentMeta.tone === 'cyan'
                              ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-500'
                              : paymentMeta.tone === 'amber'
                                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                                : 'border-slate-700 bg-slate-800/60 text-slate-300'
                        }`}
                      >
                        {isFa ? paymentMeta.labelFa : paymentMeta.labelEn}
                      </span>
                      {order.couponCode && (
                        <span className="inline-flex items-center gap-1 border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                          <Tag className="h-2.5 w-2.5" />
                          {order.couponCode}
                        </span>
                      )}
                      {order.trackingCode && (
                        <span className="inline-flex items-center gap-1 border border-sky-500/35 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
                          <Truck className="h-2.5 w-2.5" />
                          {order.trackingCode}
                        </span>
                      )}
                      <span className="font-mono text-[10px] text-slate-500">
                        {new Date(order.createdAt).toLocaleString()}
                      </span>
                    </div>

                    <p className="font-semibold text-white">
                      {order.customerName} ·{' '}
                      <span dir="ltr" className="font-mono text-emerald-300">
                        {order.phone}
                      </span>
                      {order.email && (
                        <>
                          {' · '}
                          <span dir="ltr" className="font-mono text-cyan-400">
                            {order.email}
                          </span>
                        </>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {order.city ? `${order.city} — ` : ''}
                      {order.address || (isFa ? 'تحویل حضوری' : 'In-person pickup')}
                      {order.postalCode ? ` (${order.postalCode})` : ''}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {isFa
                        ? `${SHIPPING_RATES[order.shippingMethod].labelFa} · ${PAYMENT_METHOD_LABELS[order.paymentMethod].labelFa}`
                        : `${SHIPPING_RATES[order.shippingMethod].labelEn} · ${PAYMENT_METHOD_LABELS[order.paymentMethod].labelEn}`}
                    </p>

                    {order.email && order.emailDelivery && (
                      <p
                        data-testid={`admin-order-email-status-${order.orderCode}`}
                        className={`flex flex-wrap items-center gap-1.5 text-[11px] ${
                          order.emailDelivery.status === 'sent'
                            ? 'text-emerald-300'
                            : 'text-amber-300'
                        }`}
                      >
                        {order.emailDelivery.status === 'sent' ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : (
                          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                        )}
                        {order.emailDelivery.status === 'sent' ? (
                          <span>
                            {isFa
                              ? `ایمیل ${formatEmailKindLabel(order.emailDelivery.kind, true)} ارسال شد`
                              : `${formatEmailKindLabel(order.emailDelivery.kind, false)} emailed`}
                            {order.emailDelivery.channel
                              ? ` · ${order.emailDelivery.channel.toUpperCase()}`
                              : ''}
                            {' · '}
                            <span dir="ltr" className="font-mono text-[10px] tabular-nums text-slate-400">
                              {new Date(order.emailDelivery.updatedAt).toLocaleTimeString()}
                            </span>
                          </span>
                        ) : (
                          <span>
                            {isFa
                              ? `ارسال ایمیل ${formatEmailKindLabel(order.emailDelivery.kind, true)} ناموفق`
                              : `${formatEmailKindLabel(order.emailDelivery.kind, false)} email failed`}
                            {' · '}
                            {formatCustomerEmailError(
                              order.emailDelivery.errorCode,
                              isFa,
                              order.emailDelivery.errorDetail
                            )}
                          </span>
                        )}
                      </p>
                    )}

                    {order.paymentRef && (
                      <p className="inline-block border border-cyan-500/35 bg-cyan-500/10 px-2 py-1 text-[11px] text-cyan-200">
                        {isFa ? 'کد پیگیری پرداخت:' : 'Payment Ref:'}{' '}
                        <strong dir="ltr" className="font-mono text-white">
                          {order.paymentRef}
                        </strong>
                      </p>
                    )}

                    {order.receiptImageDataUrl && (
                      <div className="mt-2 space-y-1 border border-slate-800 bg-[#090F1E] p-2">
                        <p className="flex items-center gap-1.5 text-[10px] font-semibold text-cyan-300">
                          <ImageIcon className="h-3 w-3" />
                          <span>
                            {isFa
                              ? 'تصویر رسید آپلودشده مشتری (برای بزرگ‌نمایی کلیک کنید):'
                              : 'Uploaded Payment Receipt (click to zoom):'}
                          </span>
                        </p>
                        <button
                          type="button"
                          onClick={() => setReceiptZoomUrl(order.receiptImageDataUrl || null)}
                          className="block overflow-hidden border border-slate-700 hover:border-cyan-500"
                        >
                          <img
                            src={order.receiptImageDataUrl}
                            alt={`Receipt ${order.orderCode}`}
                            data-testid="admin-order-receipt-img"
                            className="max-h-28 w-auto object-contain"
                          />
                        </button>
                      </div>
                    )}

                    {order.notes && (
                      <p className="text-[11px] text-amber-300">
                        {isFa ? 'یادداشت مشتری:' : 'Customer note:'} {order.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    <p className="font-mono text-sm font-bold tabular-nums text-white">
                      {formatShopPrice(
                        order.totalToman,
                        order.totalUsd,
                        order.currency,
                        isFa ? 'fa' : 'en'
                      )}
                    </p>

                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <a
                        href={`tel:${order.phone}`}
                        className="inline-flex h-7 items-center gap-1 border border-slate-700 bg-[#090F1E] px-2 text-[11px] text-slate-200 hover:border-cyan-500"
                      >
                        <Phone className="h-3 w-3" />
                        <span>{isFa ? 'تماس' : 'Call'}</span>
                      </a>
                      {order.email && (
                        <a
                          href={`mailto:${order.email}?subject=${encodeURIComponent(`Order ${order.orderCode}`)}`}
                          className="inline-flex h-7 items-center gap-1 border border-slate-700 bg-[#090F1E] px-2 text-[11px] text-slate-200 hover:border-cyan-500"
                        >
                          <Mail className="h-3 w-3" />
                          <span>{isFa ? 'ایمیل' : 'Email'}</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleCopySummary(order)}
                        className="inline-flex h-7 items-center gap-1 border border-slate-700 bg-[#090F1E] px-2 text-[11px] text-slate-200 hover:border-cyan-500"
                      >
                        {copiedId === order.id ? (
                          <Check className="h-3 w-3 text-emerald-400" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>
                          {copiedId === order.id
                            ? isFa
                              ? 'کپی شد'
                              : 'Copied'
                            : isFa
                              ? 'کپی مشخصات'
                              : 'Copy'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openInvoiceModal(order)}
                        data-testid={`admin-view-invoice-${order.orderCode}`}
                        className="inline-flex h-7 items-center gap-1 border border-slate-700 bg-[#090F1E] px-2 text-[11px] text-slate-200 hover:border-cyan-500"
                      >
                        <FileText className="h-3 w-3" />
                        <span>{isFa ? 'فاکتور' : 'Invoice'}</span>
                      </button>
                      {order.email && (
                        <button
                          type="button"
                          disabled={ordersBusy}
                          onClick={() => void handleResendOrderEmail(order)}
                          data-testid={`admin-resend-email-${order.orderCode}`}
                          className="inline-flex h-7 items-center gap-1 border border-cyan-500/45 bg-cyan-500/10 px-2 text-[11px] font-medium text-cyan-400 hover:bg-cyan-500/20 disabled:opacity-50"
                        >
                          <Send className="h-3 w-3" />
                          <span>
                            {resolvedPaymentStatus === 'verified'
                              ? isFa
                                ? 'ارسال ایمیل فاکتور'
                                : 'Email Invoice'
                              : isFa
                                ? 'ارسال ایمیل خرید'
                                : 'Email Receipt'}
                          </span>
                        </button>
                      )}
                      {resolvedPaymentStatus !== 'verified' && (
                        <button
                          type="button"
                          disabled={ordersBusy}
                          data-testid={`confirm-paid-${order.orderCode}`}
                          onClick={() => void handleConfirmPaid(order)}
                          className="inline-flex h-7 items-center gap-1 border border-emerald-500/50 bg-emerald-500/15 px-2 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          <span>
                            {isFa
                              ? 'تأیید و صدور فاکتور رسمی'
                              : 'Confirm & Issue Invoice'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Line Items */}
                <ul className="space-y-1 text-[11px] text-slate-300">
                  {order.items.map((item, idx) => (
                    <li
                      key={`${item.productId}-${idx}`}
                      className="flex justify-between gap-2"
                    >
                      <span>
                        {isFa ? item.titleFa : item.titleEn}{' '}
                        {item.variantLabelFa || item.variantLabelEn
                          ? `(${isFa ? item.variantLabelFa : item.variantLabelEn})`
                          : ''}{' '}
                        × {item.quantity}
                      </span>
                      <span className="font-mono tabular-nums text-slate-400">
                        {formatShopPrice(
                          item.unitPriceToman * item.quantity,
                          item.unitPriceUsd * item.quantity,
                          order.currency,
                          isFa ? 'fa' : 'en'
                        )}
                      </span>
                    </li>
                  ))}
                </ul>

                {/* Order Messages / Customer Chat */}
                <div className="space-y-2 border-t border-slate-800/80 pt-3">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                    <MessageSquare className="h-3.5 w-3.5 text-cyan-500" />
                    <span>
                      {isFa
                        ? `پیام‌های این سفارش (${messages.length})`
                        : `Order Chat (${messages.length})`}
                    </span>
                  </p>
                  {messages.length > 0 && (
                    <div className="max-h-36 space-y-1.5 overflow-y-auto border border-slate-800 bg-[#090F1E] p-2.5">
                      {messages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`border px-2.5 py-1.5 text-[11px] ${
                            msg.sender === 'admin'
                              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100'
                              : 'border-cyan-500/30 bg-cyan-500/10 text-slate-100'
                          }`}
                        >
                          <div className="mb-0.5 flex items-center justify-between gap-2 text-[10px] text-slate-400">
                            <span className="font-semibold text-white">
                              {msg.sender === 'admin'
                                ? isFa
                                  ? 'شما (ادمین)'
                                  : 'You (Seller)'
                                : order.customerName}
                            </span>
                            <span dir="ltr" className="font-mono">
                              {new Date(msg.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap">{msg.body}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex gap-2">
                    <input
                      aria-label={isFa ? 'پاسخ مدیر به مشتری' : 'Admin reply to customer'}
                      type="text"
                      data-testid="admin-order-reply-input"
                      placeholder={
                        isFa
                          ? 'پاسخ مستقیم به مشتری در صفحه پیگیری سفارش...'
                          : 'Send reply visible in customer tracking drawer...'
                      }
                      value={replyDraft}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({
                          ...prev,
                          [order.id]: e.target.value,
                        }))
                      }
                      className="h-8 flex-1 border border-slate-700 bg-[#090F1E] px-2.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={ordersBusy || !replyDraft.trim()}
                      data-testid="admin-order-reply-send"
                      onClick={async () => {
                        if (!replyDraft.trim()) return;
                        const ok = await sendAdminOrderMessage(
                          order.id,
                          replyDraft
                        );
                        if (ok) {
                          setReplyDrafts((prev) => ({
                            ...prev,
                            [order.id]: '',
                          }));
                          const {
                            lastCustomerEmailSent: mailed,
                            lastCustomerEmailError: mailErr,
                            lastCustomerEmailDetail: mailDetail,
                          } = useShopStore.getState();
                          setActionNotice(
                            mailed
                              ? {
                                  tone: 'success',
                                  text: isFa
                                    ? `پاسخ برای سفارش ${order.orderCode} ثبت و به ایمیل خریدار ارسال شد.`
                                    : `Reply saved and emailed to customer (${order.orderCode}).`,
                                }
                              : order.email && mailErr
                                ? {
                                    tone: 'error',
                                    text: `${
                                      isFa
                                        ? `پاسخ ثبت شد، اما `
                                        : 'Reply saved, but '
                                    }${formatCustomerEmailError(mailErr, isFa, mailDetail)}`,
                                  }
                                : {
                                    tone: 'info',
                                    text: isFa
                                      ? `پاسخ برای سفارش ${order.orderCode} ثبت شد.`
                                      : `Reply saved on order ${order.orderCode}.`,
                                  }
                          );
                        }
                      }}
                      className="inline-flex h-8 items-center gap-1 border border-cyan-500/50 bg-cyan-500/15 px-3 text-xs font-semibold text-cyan-500 hover:bg-cyan-500/25 disabled:opacity-45"
                    >
                      <Send className="h-3 w-3" />
                      <span>{isFa ? 'ارسال پاسخ' : 'Reply'}</span>
                    </button>
                  </div>
                </div>

                {/* Status, Payment Status, Courier Tracking & Admin Note Controls */}
                <div className="grid gap-2 border-t border-slate-800 pt-3 sm:grid-cols-12">
                  <div className="sm:col-span-3">
                    <select
                      aria-label="Order status"
                      value={currentStatus}
                      onChange={(e) =>
                        setDraftStatuses((prev) => ({
                          ...prev,
                          [order.id]: e.target.value as OrderStatus,
                        }))
                      }
                      className="lg-select h-8 w-full text-xs"
                    >
                      {ALL_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {isFa
                            ? ORDER_STATUS_META[st].labelFa
                            : ORDER_STATUS_META[st].labelEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <select
                      aria-label="Payment status"
                      value={currentPaymentStatus}
                      onChange={(e) =>
                        setDraftPaymentStatuses((prev) => ({
                          ...prev,
                          [order.id]: e.target.value as PaymentStatus,
                        }))
                      }
                      className="lg-select h-8 w-full text-xs"
                    >
                      {ALL_PAYMENT_STATUSES.map((pst) => (
                        <option key={pst} value={pst}>
                          {isFa
                            ? PAYMENT_STATUS_META[pst].labelFa
                            : PAYMENT_STATUS_META[pst].labelEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      aria-label={isFa ? 'کد رهگیری مرسوله' : 'Shipment tracking code'}
                      type="text"
                      dir="ltr"
                      data-testid={`admin-order-tracking-${order.orderCode}`}
                      placeholder={
                        isFa
                          ? 'کد رهگیری پستی / تیپاکس...'
                          : 'Parcel tracking code...'
                      }
                      value={currentTracking}
                      onChange={(e) =>
                        setDraftTrackingCodes((prev) => ({
                          ...prev,
                          [order.id]: e.target.value,
                        }))
                      }
                      className="h-8 w-full border border-slate-700 bg-[#090F1E] px-2.5 font-mono text-xs text-sky-200 placeholder:font-sans placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      aria-label={isFa ? 'یادداشت مدیر برای مشتری' : 'Admin note for customer'}
                      type="text"
                      placeholder={
                        isFa
                          ? 'یادداشت مدیر برای مشتری...'
                          : 'Admin note for customer...'
                      }
                      value={currentNote}
                      onChange={(e) =>
                        setDraftNotes((prev) => ({
                          ...prev,
                          [order.id]: e.target.value,
                        }))
                      }
                      className="h-8 w-full border border-slate-700 bg-[#090F1E] px-2.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-1.5 sm:col-span-12">
                    {confirmDeleteId === order.id ? (
                      <>
                        <button
                          type="button"
                          disabled={ordersBusy}
                          onClick={async () => {
                            await deleteOrder(order.id);
                            setConfirmDeleteId(null);
                          }}
                          className="h-8 whitespace-nowrap border border-rose-500 bg-rose-500/20 px-2.5 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/30 disabled:opacity-50"
                        >
                          {isFa ? 'تأیید حذف' : 'Confirm Delete'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-8 border border-slate-700 bg-[#090F1E] px-2 text-[11px] text-slate-300 hover:text-white"
                        >
                          {isFa ? 'انصراف' : 'Cancel'}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={ordersBusy}
                          onClick={() => void handleSaveOrder(order)}
                          className="inline-flex h-8 flex-1 items-center justify-center gap-1 bg-[#10B981] px-2.5 text-xs font-semibold text-[#02040a] hover:bg-emerald-400 disabled:opacity-50"
                        >
                          <Save className="h-3.5 w-3.5" />
                          <span>{isFa ? 'ثبت' : 'Save'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={ordersBusy}
                          onClick={() => setConfirmDeleteId(order.id)}
                          aria-label={isFa ? 'حذف سفارش' : 'Delete order'}
                          className="inline-flex h-8 w-8 items-center justify-center border border-slate-700 text-rose-400 hover:border-rose-500 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Receipt Image Inspection Lightbox */}
      {receiptZoomUrl && (
        <div
          ref={receiptDialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={isFa ? 'پیش‌نمایش کامل رسید پرداخت' : 'Full payment receipt preview'}
          data-allow-scroll="true"
          onClick={() => setReceiptZoomUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-black/85 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[92dvh] w-full max-w-2xl border border-slate-700 bg-[#050914] p-3"
          >
            <button
              type="button"
              onClick={() => setReceiptZoomUrl(null)}
              aria-label={isFa ? 'بستن' : 'Close'}
              className="mb-2 inline-flex h-9 w-9 items-center justify-center border border-slate-700 text-slate-300 hover:border-cyan-500 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={receiptZoomUrl}
              alt={isFa ? 'رسید کامل پرداخت' : 'Full receipt preview'}
              className="mx-auto max-h-[78dvh] w-auto max-w-full object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};
