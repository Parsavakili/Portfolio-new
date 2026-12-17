import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Users,
} from 'lucide-react';
import { formatShopPrice } from '../shop/shopLogic';
import { useShopStore } from '../store/useShopStore';

interface ShopCustomersAdminManagerProps {
  isFa: boolean;
}

export const ShopCustomersAdminManager: React.FC<ShopCustomersAdminManagerProps> = ({
  isFa,
}) => {
  const customers = useShopStore((s) => s.customers);
  const customersBusy = useShopStore((s) => s.customersBusy);
  const adminError = useShopStore((s) => s.adminError);
  const loadAdminCustomers = useShopStore((s) => s.loadAdminCustomers);
  const toggleCustomerActive = useShopStore((s) => s.toggleCustomerActive);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');

  useEffect(() => {
    void loadAdminCustomers();
  }, [loadAdminCustomers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      if (statusFilter === 'active' && !c.isActive) return false;
      if (statusFilter === 'suspended' && c.isActive) return false;
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.phone && c.phone.toLowerCase().includes(q)) ||
        (c.city && c.city.toLowerCase().includes(q))
      );
    });
  }, [customers, query, statusFilter]);

  const stats = useMemo(() => {
    let verified = 0;
    let active = 0;
    let totalOrders = 0;
    for (const c of customers) {
      if (c.emailVerified) verified += 1;
      if (c.isActive) active += 1;
      totalOrders += c.orderCount || 0;
    }
    return { total: customers.length, verified, active, totalOrders };
  }, [customers]);

  return (
    <div data-testid="admin-shop-customers-panel" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <Users className="h-4 w-4 text-cyan-400" />
            <span>
              {isFa
                ? `مشتریان ثبت‌نام‌شده فروشگاه (${customers.length})`
                : `Registered Store Customers (${customers.length})`}
            </span>
          </h3>
          <p className="text-[11px] text-slate-400">
            {isFa
              ? 'مشاهده وضعیت تأیید ایمیل، تعداد سفارش‌ها، مجموع خرید و فعال/مسدودسازی حساب مشتریان.'
              : 'Review verified emails, order history totals, and activate or suspend customer accounts.'}
          </p>
        </div>

        <button
          type="button"
          disabled={customersBusy}
          onClick={() => void loadAdminCustomers()}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-700 bg-[#050914] px-3 text-xs text-slate-200 hover:border-cyan-500 hover:text-cyan-400"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${customersBusy ? 'animate-spin' : ''}`} />
          <span>{isFa ? 'بروزرسانی' : 'Refresh'}</span>
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#050914] p-3">
          <p className="text-[10px] text-slate-400">
            {isFa ? 'کل مشتریان عضو' : 'Total Members'}
          </p>
          <p className="mt-1 font-mono text-lg font-extrabold tabular-nums text-white">
            {stats.total}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#050914] p-3">
          <p className="text-[10px] text-slate-400">
            {isFa ? 'ایمیل تأییدشده' : 'Email Verified'}
          </p>
          <p className="mt-1 font-mono text-lg font-extrabold tabular-nums text-emerald-300">
            {stats.verified}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#050914] p-3">
          <p className="text-[10px] text-slate-400">
            {isFa ? 'حساب‌های فعال' : 'Active Accounts'}
          </p>
          <p className="mt-1 font-mono text-lg font-extrabold tabular-nums text-cyan-300">
            {stats.active}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#050914] p-3">
          <p className="text-[10px] text-slate-400">
            {isFa ? 'مجموع سفارش اعضا' : 'Member Orders'}
          </p>
          <p className="mt-1 font-mono text-lg font-extrabold tabular-nums text-amber-300">
            {stats.totalOrders}
          </p>
        </div>
      </div>

      {/* Search & Status Filter */}
      <div className="grid gap-2 sm:grid-cols-12">
        <div className="relative sm:col-span-8">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            aria-label={isFa ? 'جستجوی مشتریان فروشگاه' : 'Search shop customers'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isFa
                ? 'جستجو بر اساس نام، ایمیل، تلفن یا شهر...'
                : 'Search by name, email, phone, or city...'
            }
            className="w-full rounded-xl border border-slate-700/80 bg-[#050914] py-2 ps-8 pe-3 text-base text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none sm:text-xs"
          />
        </div>
        <select
          aria-label={isFa ? 'فیلتر وضعیت حساب مشتری' : 'Filter customer account status'}
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as 'all' | 'active' | 'suspended')
          }
          className="lg-select py-2 text-base sm:col-span-4 sm:text-xs"
        >
          <option value="all">{isFa ? 'همه حساب‌ها' : 'All Accounts'}</option>
          <option value="active">{isFa ? 'فقط فعال' : 'Active Only'}</option>
          <option value="suspended">{isFa ? 'فقط مسدودشده' : 'Suspended Only'}</option>
        </select>
      </div>

      {adminError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          {adminError}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#050914] p-7 text-center text-xs text-slate-400">
          {customers.length === 0
            ? isFa
              ? 'هنوز کاربری در بخش مشتریان فروشگاه ثبت‌نام نکرده است.'
              : 'No store customers have registered yet.'
            : isFa
              ? 'مشتری با این جستجو پیدا نشد.'
              : 'No customers match your search.'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((c) => (
            <div
              key={c.id}
              data-testid={`admin-customer-row-${c.id}`}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#050914] p-3.5 text-xs"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-white">{c.fullName}</span>
                  {c.emailVerified && (
                    <span className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                      <ShieldCheck className="h-3 w-3" />
                      {isFa ? 'ایمیل تأییدشده' : 'Verified'}
                    </span>
                  )}
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      c.isActive
                        ? 'bg-cyan-500/15 text-cyan-300'
                        : 'bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {c.isActive
                      ? isFa
                        ? 'فعال'
                        : 'Active'
                      : isFa
                        ? 'مسدود'
                        : 'Suspended'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                  <span dir="ltr" className="inline-flex items-center gap-1 font-mono text-cyan-300">
                    <Mail className="h-3 w-3" />
                    {c.email}
                  </span>
                  {c.phone && (
                    <span dir="ltr" className="inline-flex items-center gap-1 font-mono text-slate-300">
                      <Phone className="h-3 w-3" />
                      {c.phone}
                    </span>
                  )}
                  {c.city && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {c.city}
                    </span>
                  )}
                </div>

                <p className="text-[10px] text-slate-500">
                  {isFa ? 'عضویت:' : 'Joined:'}{' '}
                  {new Date(c.createdAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-GB')}
                  {c.lastLoginAt
                    ? ` · ${isFa ? 'آخرین ورود:' : 'Last login:'} ${new Date(c.lastLoginAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-GB')}`
                    : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="text-end">
                  <p className="inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums text-white">
                    <ShoppingBag className="h-3.5 w-3.5 text-emerald-400" />
                    {isFa ? `${c.orderCount} سفارش` : `${c.orderCount} orders`}
                  </p>
                  <p className="font-mono text-[11px] tabular-nums text-emerald-300">
                    {formatShopPrice(
                      c.totalSpentToman,
                      c.totalSpentUsd,
                      'TOMAN',
                      isFa ? 'fa' : 'en'
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={customersBusy}
                  onClick={() => void toggleCustomerActive(c.id, !c.isActive)}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 text-[11px] font-semibold disabled:opacity-50 ${
                    c.isActive
                      ? 'border-rose-500/45 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                      : 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                  }`}
                >
                  {c.isActive ? (
                    <>
                      <Ban className="h-3.5 w-3.5" />
                      <span>{isFa ? 'مسدودسازی' : 'Suspend'}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{isFa ? 'فعال‌سازی' : 'Activate'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
