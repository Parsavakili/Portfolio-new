import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  Edit3,
  Package,
  Plus,
  RefreshCw,
  Tag,
  TicketPercent,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  ORDER_STATUS_META,
  computeShopAnalytics,
  formatShopPrice,
  normalizeCouponCode,
} from '../shop/shopLogic';
import type {
  OrderStatus,
  ShopCoupon,
  ShopCouponDiscountType,
} from '../shop/shopTypes';
import { useShopStore } from '../store/useShopStore';

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-700/80 bg-[#050914] px-3 py-2 text-base text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none sm:text-xs';

interface ShopAnalyticsCouponsManagerProps {
  isFa: boolean;
}

export const ShopAnalyticsCouponsManager: React.FC<ShopAnalyticsCouponsManagerProps> = ({
  isFa,
}) => {
  const products = useShopStore((s) => s.products);
  const productsBusy = useShopStore((s) => s.productsBusy);
  const orders = useShopStore((s) => s.orders);
  const adminReviews = useShopStore((s) => s.adminReviews);
  const coupons = useShopStore((s) => s.coupons);
  const couponsBusy = useShopStore((s) => s.couponsBusy);
  const customers = useShopStore((s) => s.customers);
  const adminError = useShopStore((s) => s.adminError);

  const loadProducts = useShopStore((s) => s.loadProducts);
  const loadOrders = useShopStore((s) => s.loadOrders);
  const loadAdminReviews = useShopStore((s) => s.loadAdminReviews);
  const loadAdminCoupons = useShopStore((s) => s.loadAdminCoupons);
  const loadAdminCustomers = useShopStore((s) => s.loadAdminCustomers);
  const saveProduct = useShopStore((s) => s.saveProduct);
  const saveCoupon = useShopStore((s) => s.saveCoupon);
  const deleteCoupon = useShopStore((s) => s.deleteCoupon);

  // Coupon editor state
  const [editingCouponId, setEditingCouponId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<ShopCouponDiscountType>('percent');
  const [discountValue, setDiscountValue] = useState(10);
  const [minSubtotalToman, setMinSubtotalToman] = useState(0);
  const [minSubtotalUsd, setMinSubtotalUsd] = useState(0);
  const [maxUses, setMaxUses] = useState(0);
  const [expiresAt, setExpiresAt] = useState('');
  const [descriptionFa, setDescriptionFa] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    void loadProducts(true);
    void loadOrders();
    void loadAdminReviews();
    void loadAdminCoupons();
    void loadAdminCustomers();
  }, [
    loadProducts,
    loadOrders,
    loadAdminReviews,
    loadAdminCoupons,
    loadAdminCustomers,
  ]);

  const analytics = useMemo(
    () => computeShopAnalytics(products, orders, customers, adminReviews),
    [products, orders, customers, adminReviews]
  );

  const paidOrdersCount = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status !== 'cancelled' &&
          (o.paymentStatus === 'verified' || o.status === 'delivered')
      ).length,
    [orders]
  );

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stockCount <= 5).sort((a, b) => a.stockCount - b.stockCount),
    [products]
  );

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3000);
  };

  const resetCouponForm = () => {
    setEditingCouponId(null);
    setCode('');
    setDiscountType('percent');
    setDiscountValue(10);
    setMinSubtotalToman(0);
    setMinSubtotalUsd(0);
    setMaxUses(0);
    setExpiresAt('');
    setDescriptionFa('');
    setDescriptionEn('');
    setIsActive(true);
  };

  const startEditCoupon = (c: ShopCoupon) => {
    setEditingCouponId(c.id);
    setCode(c.code);
    setDiscountType(c.discountType);
    setDiscountValue(c.discountValue);
    setMinSubtotalToman(c.minSubtotalToman || 0);
    setMinSubtotalUsd(c.minSubtotalUsd || 0);
    setMaxUses(c.maxUses || 0);
    setExpiresAt(c.expiresAt ? c.expiresAt.slice(0, 10) : '');
    setDescriptionFa(c.descriptionFa || '');
    setDescriptionEn(c.descriptionEn || '');
    setIsActive(c.isActive);
    setFormOpen(true);
  };

  const handleCouponSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = normalizeCouponCode(code);
    if (cleanCode.length < 3) return;
    const ok = await saveCoupon({
      ...(editingCouponId ? { id: editingCouponId } : {}),
      code: cleanCode,
      discountType,
      discountValue: Number(discountValue) || 0,
      minSubtotalToman: Number(minSubtotalToman) || 0,
      minSubtotalUsd: Number(minSubtotalUsd) || 0,
      maxUses: Number(maxUses) || 0,
      expiresAt: expiresAt ? `${expiresAt}T23:59:59.000Z` : null,
      descriptionFa: descriptionFa.trim(),
      descriptionEn: descriptionEn.trim(),
      isActive,
    });
    if (ok) {
      resetCouponForm();
      setFormOpen(false);
      showToast(
        isFa ? `کد تخفیف ${cleanCode} با موفقیت ذخیره شد.` : `Coupon ${cleanCode} saved.`
      );
    }
  };

  const handleQuickRestock = async (productId: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    const ok = await saveProduct({ ...prod, stockCount: prod.stockCount + 5 });
    if (ok) {
      showToast(
        isFa
          ? `موجودی «${prod.titleFa}» به ${prod.stockCount + 5} عدد افزایش یافت.`
          : `Restocked ${prod.titleEn} (+5).`
      );
    }
  };

  const allStatuses: OrderStatus[] = [
    'pending',
    'confirmed',
    'processing',
    'shipped',
    'delivered',
    'cancelled',
  ];

  return (
    <div data-testid="admin-shop-analytics-panel" className="space-y-5">
      {/* Header + Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <BarChart3 className="h-4 w-4 text-cyan-400" />
            <span>
              {isFa ? 'نمای کلی فروش، موجودی و کدهای تخفیف' : 'Store Analytics & Promo Coupons'}
            </span>
          </h3>
          <p className="text-[11px] text-slate-400">
            {isFa
              ? 'گزارش زنده درآمد، وضعیت سفارش‌ها، کالاهای پرفروش، هشدار اتمام موجودی و مدیریت کد تخفیف.'
              : 'Live revenue KPIs, order status breakdown, low-stock quick restock, and discount coupon management.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            void loadProducts(true);
            void loadOrders();
            void loadAdminCoupons();
            void loadAdminCustomers();
            void loadAdminReviews();
          }}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-700 bg-[#050914] px-3 text-xs text-slate-200 hover:border-cyan-500 hover:text-cyan-400"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${couponsBusy ? 'animate-spin' : ''}`} />
          <span>{isFa ? 'بروزرسانی آمار' : 'Refresh Stats'}</span>
        </button>
      </div>

      {adminError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          {adminError}
        </div>
      )}
      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          <Check className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* KPI Metrics Grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#050914] p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>{isFa ? 'فروش کل (غیرلغو)' : 'Total Revenue'}</span>
            <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
          </div>
          <p className="mt-1.5 font-mono text-base font-extrabold tabular-nums text-white">
            {formatShopPrice(
              analytics.totalRevenueToman,
              analytics.totalRevenueUsd,
              'TOMAN',
              isFa ? 'fa' : 'en'
            )}
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-cyan-400">
            {formatShopPrice(
              analytics.totalRevenueToman,
              analytics.totalRevenueUsd,
              'USD',
              'en'
            )}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#050914] p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>{isFa ? 'درآمد تأییدشده (واریز قطعی)' : 'Verified Paid Revenue'}</span>
            <Check className="h-3.5 w-3.5 text-cyan-400" />
          </div>
          <p className="mt-1.5 font-mono text-base font-extrabold tabular-nums text-emerald-300">
            {formatShopPrice(
              analytics.verifiedRevenueToman,
              analytics.verifiedRevenueUsd,
              'TOMAN',
              isFa ? 'fa' : 'en'
            )}
          </p>
          <p className="mt-0.5 text-[11px] tabular-nums text-slate-400">
            {isFa
              ? `${paidOrdersCount} پرداخت تأییدشده · ${analytics.pendingPaymentOrders} در انتظار`
              : `${paidOrdersCount} verified · ${analytics.pendingPaymentOrders} pending`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#050914] p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>{isFa ? 'سفارش‌ها و محصولات' : 'Orders & Catalog'}</span>
            <Package className="h-3.5 w-3.5 text-amber-400" />
          </div>
          <p className="mt-1.5 font-mono text-base font-extrabold tabular-nums text-white">
            {analytics.totalOrders}{' '}
            <span className="text-xs font-normal text-slate-400">
              {isFa ? 'سفارش' : 'orders'}
            </span>
          </p>
          <p className="mt-0.5 text-[11px] tabular-nums text-slate-400">
            {isFa
              ? `${products.length} کالا · ${analytics.lowStockProducts.length} کم‌موجود · ${analytics.outOfStockProducts.length} ناموجود`
              : `${products.length} items · ${analytics.lowStockProducts.length} low · ${analytics.outOfStockProducts.length} out`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#050914] p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>{isFa ? 'مشتریان و نظرات' : 'Customers & Reviews'}</span>
            <Users className="h-3.5 w-3.5 text-sky-400" />
          </div>
          <p className="mt-1.5 font-mono text-base font-extrabold tabular-nums text-white">
            {analytics.totalCustomers}{' '}
            <span className="text-xs font-normal text-slate-400">
              {isFa ? 'عضو فروشگاه' : 'members'}
            </span>
          </p>
          <p className="mt-0.5 text-[11px] tabular-nums text-slate-400">
            {isFa
              ? `${analytics.verifiedCustomers} ایمیل تأییدشده · ${analytics.pendingReviewsCount} نظر در انتظار`
              : `${analytics.verifiedCustomers} verified · ${analytics.pendingReviewsCount} pending reviews`}
          </p>
        </div>
      </div>

      {/* Status Breakdown + Top Products */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2.5 rounded-xl border border-slate-800 bg-[#050914] p-4">
          <h4 className="text-xs font-bold text-white">
            {isFa ? 'توزیع وضعیت سفارش‌ها' : 'Order Status Breakdown'}
          </h4>
          <div className="space-y-2">
            {allStatuses.map((st) => {
              const count = analytics.statusBreakdown[st] ?? 0;
              const pct =
                analytics.totalOrders > 0
                  ? Math.round((count / analytics.totalOrders) * 100)
                  : 0;
              const meta = ORDER_STATUS_META[st];
              return (
                <div key={st} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300">
                      {isFa ? meta.labelFa : meta.labelEn}
                    </span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full ${
                        st === 'delivered'
                          ? 'bg-emerald-400'
                          : st === 'cancelled'
                            ? 'bg-rose-500'
                            : st === 'pending'
                              ? 'bg-amber-400'
                              : 'bg-cyan-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5 rounded-xl border border-slate-800 bg-[#050914] p-4">
          <h4 className="text-xs font-bold text-white">
            {isFa ? 'پرفروش‌ترین محصولات' : 'Top-Selling Products'}
          </h4>
          {analytics.topProducts.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              {isFa ? 'هنوز فروشی ثبت نشده است.' : 'No sales recorded yet.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-800/80 text-xs">
              {analytics.topProducts.map((tp) => (
                <div
                  key={tp.productId}
                  className="flex items-center justify-between gap-2 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-100">
                      {isFa ? tp.titleFa || tp.titleEn : tp.titleEn}
                    </p>
                    <p className="text-[11px] tabular-nums text-slate-400">
                      {isFa ? `${tp.unitsSold} عدد فروش` : `${tp.unitsSold} units sold`}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-emerald-300">
                    {formatShopPrice(
                      tp.revenueToman,
                      tp.revenueUsd,
                      'TOMAN',
                      isFa ? 'fa' : 'en'
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Low Stock / Out of Stock Quick Restock */}
      {lowStockProducts.length > 0 && (
        <div className="space-y-2.5 rounded-xl border border-amber-500/35 bg-amber-500/5 p-4">
          <h4 className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              {isFa
                ? `هشدار موجودی کم یا ناموجود (${lowStockProducts.length} محصول)`
                : `Low / Out-of-Stock Alerts (${lowStockProducts.length})`}
            </span>
          </h4>
          <div className="grid gap-2 sm:grid-cols-2">
            {lowStockProducts.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#050914] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-white">
                    {isFa ? p.titleFa : p.titleEn}
                  </p>
                  <p className="font-mono text-[10px] tabular-nums text-amber-300">
                    {p.stockCount === 0
                      ? isFa
                        ? 'ناموجود (0)'
                        : 'Out of stock (0)'
                      : isFa
                        ? `فقط ${p.stockCount} عدد باقی مانده`
                        : `Only ${p.stockCount} left`}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={productsBusy}
                  onClick={() => void handleQuickRestock(p.id)}
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-2.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                >
                  <Plus className="h-3 w-3" />
                  <span>{isFa ? '+۵ موجودی' : '+5 Stock'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== PROMO / DISCOUNT COUPONS CRUD ==================== */}
      <div className="space-y-3 rounded-xl border border-slate-800 bg-[#050914] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="flex items-center gap-1.5 text-xs font-bold text-white">
              <TicketPercent className="h-4 w-4 text-emerald-400" />
              <span>
                {isFa
                  ? `کدهای تخفیف فروشگاه (${coupons.length})`
                  : `Store Promo / Discount Coupons (${coupons.length})`}
              </span>
            </h4>
            <p className="text-[11px] text-slate-400">
              {isFa
                ? 'کدهای درصدی یا مبلغ ثابت با محدودیت سقف استفاده، حداقل سبد خرید و تاریخ انقضا بسازید.'
                : 'Create percentage or fixed-amount promo codes with min subtotal, usage cap, and expiry.'}
            </p>
          </div>
          <button
            type="button"
            data-testid="admin-new-coupon-btn"
            onClick={() => {
              if (formOpen) {
                resetCouponForm();
                setFormOpen(false);
              } else {
                resetCouponForm();
                setFormOpen(true);
              }
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 text-xs font-semibold text-[#02040a] hover:bg-cyan-300"
          >
            {formOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            <span>
              {formOpen
                ? isFa
                  ? 'بستن فرم'
                  : 'Close Form'
                : isFa
                  ? 'کد تخفیف جدید'
                  : 'New Coupon'}
            </span>
          </button>
        </div>

        {formOpen && (
          <form
            onSubmit={handleCouponSubmit}
            data-testid="admin-coupon-form"
            className="space-y-3 rounded-xl border border-cyan-500/35 bg-[#090F1E] p-3.5"
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] text-slate-300">
                  {isFa ? 'کد تخفیف (انگلیسی) *' : 'Coupon Code *'}
                </label>
                <input
                  aria-label={isFa ? 'کد تخفیف' : 'Coupon code'}
                  type="text"
                  dir="ltr"
                  required
                  minLength={3}
                  maxLength={32}
                  data-testid="admin-coupon-code-input"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="WELCOME15"
                  className={`${INPUT_CLASS} font-mono uppercase`}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-300">
                  {isFa ? 'نوع تخفیف' : 'Discount Type'}
                </label>
                <select
                  aria-label={isFa ? 'نوع تخفیف' : 'Discount type'}
                  value={discountType}
                  onChange={(e) =>
                    setDiscountType(e.target.value as ShopCouponDiscountType)
                  }
                  className="lg-select w-full py-2 text-base sm:text-xs"
                >
                  <option value="percent">{isFa ? 'درصدی (%)' : 'Percentage (%)'}</option>
                  <option value="fixed_toman">
                    {isFa ? 'مبلغ ثابت (تومان)' : 'Fixed Amount (Toman)'}
                  </option>
                  <option value="fixed_usd">
                    {isFa ? 'مبلغ ثابت (دلار)' : 'Fixed Amount (USD)'}
                  </option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-300">
                  {isFa ? 'مقدار تخفیف *' : 'Discount Value *'}
                </label>
                <input
                  aria-label={isFa ? 'مقدار تخفیف' : 'Discount value'}
                  type="number"
                  dir="ltr"
                  required
                  min={1}
                  max={discountType === 'percent' ? 100 : 500000000}
                  step={discountType === 'fixed_usd' ? '0.5' : '1'}
                  data-testid="admin-coupon-value-input"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(Number(e.target.value) || 0)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] text-slate-300">
                  {isFa ? 'حداقل سبد (تومان)' : 'Min Subtotal (Toman)'}
                </label>
                <input
                  aria-label={isFa ? 'حداقل مبلغ سبد به تومان' : 'Minimum subtotal in Toman'}
                  type="number"
                  dir="ltr"
                  min={0}
                  value={minSubtotalToman}
                  onChange={(e) => setMinSubtotalToman(Number(e.target.value) || 0)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-300">
                  {isFa ? 'حداقل سبد (دلار)' : 'Min Subtotal (USD)'}
                </label>
                <input
                  aria-label={isFa ? 'حداقل مبلغ سبد به دلار' : 'Minimum subtotal in USD'}
                  type="number"
                  dir="ltr"
                  min={0}
                  step="0.5"
                  value={minSubtotalUsd}
                  onChange={(e) => setMinSubtotalUsd(Number(e.target.value) || 0)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-300">
                  {isFa ? 'سقف استفاده (۰=نامحدود)' : 'Max Uses (0=unlimited)'}
                </label>
                <input
                  aria-label={isFa ? 'حداکثر تعداد استفاده' : 'Maximum uses'}
                  type="number"
                  dir="ltr"
                  min={0}
                  value={maxUses}
                  onChange={(e) => setMaxUses(Number(e.target.value) || 0)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-300">
                  {isFa ? 'تاریخ انقضا (اختیاری)' : 'Expires On (optional)'}
                </label>
                <input
                  aria-label={isFa ? 'تاریخ انقضای کد تخفیف' : 'Coupon expiration date'}
                  type="date"
                  dir="ltr"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <input
                aria-label={isFa ? 'توضیحات فارسی کد تخفیف' : 'Coupon description in Persian'}
                type="text"
                dir="rtl"
                value={descriptionFa}
                onChange={(e) => setDescriptionFa(e.target.value)}
                placeholder={isFa ? 'توضیح فارسی (اختیاری)' : 'Persian description (optional)'}
                className={INPUT_CLASS}
              />
              <input
                aria-label={isFa ? 'توضیحات انگلیسی کد تخفیف' : 'Coupon description in English'}
                type="text"
                dir="ltr"
                value={descriptionEn}
                onChange={(e) => setDescriptionEn(e.target.value)}
                placeholder="English description (optional)"
                className={INPUT_CLASS}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 accent-[#10B981]"
                />
                <span>{isFa ? 'کد تخفیف فعال باشد' : 'Coupon active'}</span>
              </label>
              <button
                type="submit"
                disabled={couponsBusy}
                data-testid="admin-coupon-save-btn"
                className="min-h-[38px] rounded-xl bg-emerald-500 px-4 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                {editingCouponId
                  ? isFa
                    ? 'ذخیره ویرایش کد'
                    : 'Update Coupon'
                  : isFa
                    ? 'ساخت کد تخفیف'
                    : 'Create Coupon'}
              </button>
            </div>
          </form>
        )}

        {coupons.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-800 p-5 text-center text-xs text-slate-500">
            {isFa
              ? 'هنوز کد تخفیفی ساخته نشده است.'
              : 'No promo coupons created yet.'}
          </p>
        ) : (
          <div className="space-y-2">
            {coupons.map((c) => (
              <div
                key={c.id}
                data-testid={`admin-coupon-row-${c.code}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#090F1E] p-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      dir="ltr"
                      className="inline-flex items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 font-mono text-xs font-bold text-cyan-300"
                    >
                      <Tag className="h-3 w-3" />
                      {c.code}
                    </span>
                    <span className="font-mono font-bold tabular-nums text-emerald-300">
                      {c.discountType === 'percent'
                        ? `${c.discountValue}%`
                        : c.discountType === 'fixed_toman'
                          ? `${c.discountValue.toLocaleString(isFa ? 'fa-IR' : 'en-US')} ${isFa ? 'تومان' : 'Toman'}`
                          : `$${c.discountValue}`}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        c.isActive
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-slate-700 text-slate-400'
                      }`}
                    >
                      {c.isActive
                        ? isFa
                          ? 'فعال'
                          : 'Active'
                        : isFa
                          ? 'غیرفعال'
                          : 'Paused'}
                    </span>
                  </div>
                  <p className="text-[11px] tabular-nums text-slate-400">
                    {isFa ? 'مصرف:' : 'Used:'} {c.usedCount}
                    {c.maxUses > 0 ? ` / ${c.maxUses}` : ` / ∞`}
                    {c.expiresAt
                      ? ` · ${isFa ? 'انقضا:' : 'Exp:'} ${new Date(c.expiresAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-GB')}`
                      : ''}
                    {(isFa ? c.descriptionFa : c.descriptionEn)
                      ? ` · ${isFa ? c.descriptionFa : c.descriptionEn}`
                      : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={couponsBusy}
                    onClick={() =>
                      void saveCoupon({
                        id: c.id,
                        code: c.code,
                        descriptionEn: c.descriptionEn,
                        descriptionFa: c.descriptionFa,
                        discountType: c.discountType,
                        discountValue: c.discountValue,
                        minSubtotalToman: c.minSubtotalToman,
                        minSubtotalUsd: c.minSubtotalUsd,
                        maxUses: c.maxUses,
                        expiresAt: c.expiresAt ?? null,
                        isActive: !c.isActive,
                      })
                    }
                    className="min-h-[34px] rounded-lg border border-slate-700 px-2.5 text-[11px] font-semibold text-slate-200 hover:border-cyan-500"
                  >
                    {c.isActive
                      ? isFa
                        ? 'غیرفعال‌سازی'
                        : 'Pause'
                      : isFa
                        ? 'فعال‌سازی'
                        : 'Activate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => startEditCoupon(c)}
                    className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:border-cyan-500 hover:text-cyan-400"
                    aria-label="Edit coupon"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={couponsBusy}
                    onClick={() => void deleteCoupon(c.id)}
                    className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-slate-700 text-rose-400 hover:border-rose-500 hover:bg-rose-500/10"
                    aria-label="Delete coupon"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
