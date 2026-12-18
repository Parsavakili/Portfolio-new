import React, { useMemo, useState } from 'react';
import {
  Ban,
  Crown,
  Eraser,
  RotateCcw,
  Search,
  ShieldOff,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type { BlockedIdentifierEntry, TrackedClientSummary } from './types';

interface TrafficClientsAndOpsProps {
  isFa: boolean;
  clients: TrackedClientSummary[];
  trackedClientCount: number;
  vipIdentifiers: string[];
  blockedIdentifiers: BlockedIdentifierEntry[];
  actionBusyKey: string | null;
  onAction: (payload: Record<string, unknown>, busyKey: string) => Promise<void>;
}

function formatRemainingMs(expiresAt: number, isFa: boolean): string {
  const diffSec = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
  if (diffSec < 60) return isFa ? `${diffSec} ثانیه` : `${diffSec}s`;
  const mins = Math.ceil(diffSec / 60);
  if (mins < 60) return isFa ? `${mins} دقیقه` : `${mins}m`;
  const hrs = Math.round((mins / 60) * 10) / 10;
  return isFa ? `${hrs} ساعت` : `${hrs}h`;
}

export const TrafficClientsAndOps: React.FC<TrafficClientsAndOpsProps> = ({
  isFa,
  clients,
  trackedClientCount,
  vipIdentifiers,
  blockedIdentifiers,
  actionBusyKey,
  onAction,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | 'P0' | 'P1' | 'P2' | 'blocked'>('all');
  const [manualId, setManualId] = useState('');
  const [manualDuration, setManualDuration] = useState<15 | 60 | 1440>(60);
  const [manualReason, setManualReason] = useState('');
  const [pendingConfirmOp, setPendingConfirmOp] = useState<
    null | 'clear_public_cache' | 'reset_limits' | 'drain_queue'
  >(null);

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clients.filter((c) => {
      if (tierFilter === 'blocked' && !c.isBlocked) return false;
      if (tierFilter !== 'all' && tierFilter !== 'blocked' && c.tier !== tierFilter) {
        return false;
      }
      if (!q) return true;
      return (
        c.maskedClient.toLowerCase().includes(q) ||
        c.clientKey.toLowerCase().includes(q) ||
        c.tier.toLowerCase().includes(q)
      );
    });
  }, [clients, searchQuery, tierFilter]);

  const handleManualVip = () => {
    const cleaned = manualId.trim().toLowerCase();
    if (!cleaned) return;
    void onAction({ action: 'toggle_vip', clientKey: cleaned }, `vip:${cleaned}`);
    setManualId('');
  };

  const handleManualBan = () => {
    const cleaned = manualId.trim().toLowerCase();
    if (!cleaned) return;
    void onAction(
      {
        action: 'block_client',
        clientKey: cleaned,
        durationMin: manualDuration,
        ...(manualReason.trim() ? { reason: manualReason.trim() } : {}),
      },
      `ban:${cleaned}`
    );
    setManualId('');
    setManualReason('');
  };

  const opsCards: Array<{
    id: 'clear_public_cache' | 'reset_limits' | 'drain_queue';
    labelFa: string;
    labelEn: string;
    descFa: string;
    descEn: string;
    confirmFa: string;
    confirmEn: string;
    icon: React.ReactNode;
    danger?: boolean;
  }> = [
    {
      id: 'clear_public_cache',
      labelFa: 'پاک‌سازی کش عمومی',
      labelEn: 'Clear Public Cache',
      descFa: 'حذف فوری کش SWR مسیرهای خواندنی (تنظیمات، وبلاگ، فروشگاه، CMS).',
      descEn: 'Immediately flush SWR read cache (settings, blog, shop, CMS).',
      confirmFa: 'تأیید پاک‌سازی کش',
      confirmEn: 'Confirm Clear Cache',
      icon: <Eraser className="h-3.5 w-3.5 text-cyan-400" />,
    },
    {
      id: 'reset_limits',
      labelFa: 'بازنشانی تمام محدودیت‌ها',
      labelEn: 'Reset All Rate Limits',
      descFa: 'صفر کردن پنجره RPM و سهمیه روزانه تمام کاربران روی Vercel و Render.',
      descEn: 'Reset RPM windows and daily quotas for all tracked clients across Vercel & Render.',
      confirmFa: 'تأیید بازنشانی سهمیه‌ها',
      confirmEn: 'Confirm Reset Limits',
      icon: <RotateCcw className="h-3.5 w-3.5 text-amber-400" />,
    },
    {
      id: 'drain_queue',
      labelFa: 'تخلیه صف انتظار',
      labelEn: 'Drain Waiting Queue',
      descFa: 'رد محترمانه (503) درخواست‌های منتظر در صف بدون قطع کارهای در حال اجرا.',
      descEn: 'Gracefully shed waiting queued jobs (503) without interrupting active streams.',
      confirmFa: 'تأیید تخلیه صف',
      confirmEn: 'Confirm Drain Queue',
      icon: <Trash2 className="h-3.5 w-3.5 text-rose-400" />,
      danger: true,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Section 5: Active Users / Rate-Limit & Access Control */}
      <section
        aria-label={isFa ? 'کاربران فعال و کنترل دسترسی' : 'Active Users and Access Control'}
        className="border border-slate-800 bg-[#050914] p-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              {isFa
                ? 'کاربران فعال، سهمیه و کنترل دسترسی (VIP / مسدودسازی)'
                : 'Active Users, Rate Limits & Access Control'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              {isFa
                ? `کل شناسه‌های ردیابی‌شده: ${trackedClientCount} (حداکثر ۲٬۰۰۰ کلید در حافظه)`
                : `Tracked client buckets: ${trackedClientCount} (bounded at 2,000 keys max)`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500 ltr:left-2.5 rtl:right-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isFa ? 'جستجو IP یا شناسه...' : 'Filter IP or ID...'}
                className="w-44 border border-slate-700 bg-[#03070f] py-1.5 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-cyan-500 ltr:pl-8 ltr:pr-2.5 rtl:pl-2.5 rtl:pr-8"
              />
            </div>

            <div className="flex border border-slate-800 bg-[#03070f]">
              {(['all', 'P0', 'P1', 'P2', 'blocked'] as const).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTierFilter(tf)}
                  className={`px-2 py-1.5 font-mono text-[11px] transition-colors ${
                    tierFilter === tf
                      ? 'bg-cyan-500/20 text-cyan-300'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tf === 'all'
                    ? isFa
                      ? 'همه'
                      : 'ALL'
                    : tf === 'blocked'
                      ? isFa
                        ? 'مسدود'
                        : 'BAN'
                      : tf}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Manual VIP / Ban Controls */}
        <div className="mt-3 grid gap-2 border border-slate-800 bg-[#03070f] p-3 lg:grid-cols-[1.4fr_1fr_auto_auto_auto]">
          <input
            type="text"
            dir="ltr"
            value={manualId}
            onChange={(e) => setManualId(e.target.value)}
            placeholder={
              isFa
                ? 'شناسه کاربر یا IP (مثلاً ip:203.0.113.5 یا user:abc)'
                : 'Client key or IP (e.g. ip:203.0.113.5 or user:abc)'
            }
            className="border border-slate-700 bg-[#050914] px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-cyan-500"
          />
          <input
            type="text"
            value={manualReason}
            onChange={(e) => setManualReason(e.target.value)}
            placeholder={isFa ? 'دلیل مسدودسازی (اختیاری)' : 'Ban reason (optional)'}
            className="border border-slate-700 bg-[#050914] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-cyan-500"
          />
          <select
            aria-label={isFa ? 'مدت مسدودسازی' : 'Ban duration'}
            value={manualDuration}
            onChange={(e) => setManualDuration(Number(e.target.value) as 15 | 60 | 1440)}
            className="border border-slate-700 bg-[#050914] px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-cyan-500"
          >
            <option value={15}>{isFa ? '۱۵ دقیقه' : '15 min'}</option>
            <option value={60}>{isFa ? '۱ ساعت' : '1 hour'}</option>
            <option value={1440}>{isFa ? '۲۴ ساعت' : '24 hours'}</option>
          </select>
          <button
            type="button"
            disabled={!manualId.trim() || actionBusyKey !== null}
            onClick={handleManualVip}
            className="inline-flex items-center justify-center gap-1.5 border border-amber-500/60 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20 disabled:opacity-40"
          >
            <Crown className="h-3.5 w-3.5" />
            <span>{isFa ? 'تغییر VIP' : 'Toggle VIP'}</span>
          </button>
          <button
            type="button"
            disabled={!manualId.trim() || actionBusyKey !== null}
            onClick={handleManualBan}
            className="inline-flex items-center justify-center gap-1.5 border border-rose-500/60 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20 disabled:opacity-40"
          >
            <Ban className="h-3.5 w-3.5" />
            <span>{isFa ? 'مسدود موقت' : 'Temp Ban'}</span>
          </button>
        </div>

        {/* Active Clients Table */}
        <div className="mt-3 overflow-x-auto border border-slate-800">
          <table className="w-full min-w-[760px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-[#03070f] text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="px-3 py-2 text-start">{isFa ? 'شناسه (ماسک‌شده)' : 'Client'}</th>
                <th className="px-3 py-2 text-start">{isFa ? 'سطح' : 'Tier'}</th>
                <th className="px-3 py-2 text-end">{isFa ? 'فعال' : 'Active'}</th>
                <th className="px-3 py-2 text-end">{isFa ? 'RPM (سبک/سنگین/خزنده)' : 'RPM (L/H/C)'}</th>
                <th className="px-3 py-2 text-end">{isFa ? 'سنگین روز' : 'Daily H'}</th>
                <th className="px-3 py-2 text-end">429</th>
                <th className="px-3 py-2 text-end">{isFa ? 'عملیات' : 'Controls'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filteredClients.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-xs text-slate-500">
                    {clients.length === 0
                      ? isFa
                        ? 'هنوز هیچ کاربری در پنجره فعال ثبت نشده است.'
                        : 'No tracked clients in the active window yet.'
                      : isFa
                        ? 'نتیجه‌ای با فیلتر انتخاب‌شده یافت نشد.'
                        : 'No clients match the current filter.'}
                  </td>
                </tr>
              ) : (
                filteredClients.map((c) => {
                  const isAdmin = c.tier === 'P0';
                  return (
                    <tr key={c.clientKey} className="hover:bg-slate-900/40">
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-200" dir="ltr">
                        <div>{c.maskedClient}</div>
                        {c.isBlocked && c.blockedUntil && (
                          <div className="mt-0.5 text-[10px] text-rose-400">
                            {isFa ? 'مسدود تا: ' : 'Blocked: '}
                            {formatRemainingMs(c.blockedUntil, isFa)}
                            {c.blockedReason ? ` — ${c.blockedReason}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1.5 ${
                            c.tier === 'P0'
                              ? 'text-cyan-300'
                              : c.tier === 'P1'
                                ? 'text-emerald-300'
                                : 'text-slate-300'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 ${
                              c.tier === 'P0'
                                ? 'bg-cyan-400'
                                : c.tier === 'P1'
                                  ? 'bg-emerald-400'
                                  : 'bg-slate-400'
                            }`}
                          />
                          {c.tier}
                          {c.isVip ? ' · VIP' : ''}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-end font-mono tabular-nums text-slate-200">
                        {c.activeStreams}
                      </td>
                      <td
                        className="px-3 py-2 text-end font-mono tabular-nums text-slate-300"
                        dir="ltr"
                      >
                        {c.rpmLightUsed} / {c.rpmHeavyUsed} / {c.rpmCrawlUsed}
                      </td>
                      <td className="px-3 py-2 text-end font-mono tabular-nums text-slate-300">
                        {c.dailyHeavyUsed}
                      </td>
                      <td
                        className={`px-3 py-2 text-end font-mono tabular-nums ${
                          c.rateLimitedCount > 0 ? 'text-amber-300' : 'text-slate-500'
                        }`}
                      >
                        {c.rateLimitedCount}
                      </td>
                      <td className="px-3 py-2 text-end">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1">
                          {!isAdmin && (
                            <button
                              type="button"
                              disabled={actionBusyKey !== null}
                              onClick={() =>
                                void onAction(
                                  { action: 'toggle_vip', clientKey: c.clientKey },
                                  `vip:${c.clientKey}`
                                )
                              }
                              className={`border px-2 py-1 text-[10px] font-medium transition-colors disabled:opacity-40 ${
                                c.isVip
                                  ? 'border-amber-500/70 bg-amber-500/15 text-amber-200'
                                  : 'border-slate-700 text-slate-300 hover:border-amber-500/60 hover:text-amber-200'
                              }`}
                            >
                              {c.isVip ? (isFa ? 'لغو VIP' : 'Un-VIP') : 'VIP'}
                            </button>
                          )}

                          {!isAdmin && !c.isBlocked && (
                            <>
                              {([15, 60, 1440] as const).map((mins) => (
                                <button
                                  key={mins}
                                  type="button"
                                  disabled={actionBusyKey !== null}
                                  onClick={() =>
                                    void onAction(
                                      {
                                        action: 'block_client',
                                        clientKey: c.clientKey,
                                        durationMin: mins,
                                      },
                                      `ban:${c.clientKey}:${mins}`
                                    )
                                  }
                                  className="border border-slate-700 px-1.5 py-1 font-mono text-[10px] text-rose-300 hover:border-rose-500/70 hover:bg-rose-500/10 disabled:opacity-40"
                                >
                                  {mins === 15 ? '15m' : mins === 60 ? '1h' : '24h'}
                                </button>
                              ))}
                            </>
                          )}

                          {c.isBlocked && (
                            <button
                              type="button"
                              disabled={actionBusyKey !== null}
                              onClick={() =>
                                void onAction(
                                  { action: 'unblock_client', clientKey: c.clientKey },
                                  `unban:${c.clientKey}`
                                )
                              }
                              className="border border-emerald-500/60 bg-emerald-500/10 px-2 py-1 text-[10px] font-medium text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-40"
                            >
                              {isFa ? 'رفع مسدودیت' : 'Unban'}
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={actionBusyKey !== null}
                            onClick={() =>
                              void onAction(
                                { action: 'reset_limits', clientKey: c.clientKey },
                                `reset:${c.clientKey}`
                              )
                            }
                            className="border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:border-cyan-500/60 hover:text-cyan-200 disabled:opacity-40"
                          >
                            {isFa ? 'ریست سهمیه' : 'Reset'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Saved VIP & Blocklist Summary */}
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div className="border border-slate-800 bg-[#03070f] p-3">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5 text-amber-400" />
                {isFa ? 'فهرست VIP (ارتقا به P1)' : 'VIP Allowlist (Promoted to P1)'}
              </span>
              <span className="font-mono text-[10px] tabular-nums text-slate-500">
                {vipIdentifiers.length}
              </span>
            </div>
            {vipIdentifiers.length === 0 ? (
              <p className="mt-2 text-[11px] text-slate-500">
                {isFa ? 'شناسه‌ای در فهرست VIP ثبت نشده است.' : 'No VIP identifiers configured.'}
              </p>
            ) : (
              <div className="mt-2 divide-y divide-slate-800/80 border border-slate-800">
                {vipIdentifiers.map((id) => (
                  <div
                    key={id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px]"
                  >
                    <span className="truncate font-mono text-slate-200" dir="ltr">
                      {id}
                    </span>
                    <button
                      type="button"
                      disabled={actionBusyKey !== null}
                      onClick={() =>
                        void onAction({ action: 'toggle_vip', clientKey: id }, `vip:${id}`)
                      }
                      className="text-[10px] text-rose-300 hover:text-rose-200 disabled:opacity-40"
                    >
                      {isFa ? 'حذف' : 'Remove'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border border-slate-800 bg-[#03070f] p-3">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <ShieldOff className="h-3.5 w-3.5 text-rose-400" />
                {isFa ? 'فهرست مسدودی‌های موقت (403)' : 'Active Temporary Bans (403)'}
              </span>
              <span className="font-mono text-[10px] tabular-nums text-slate-500">
                {blockedIdentifiers.length}
              </span>
            </div>
            {blockedIdentifiers.length === 0 ? (
              <p className="mt-2 text-[11px] text-slate-500">
                {isFa ? 'هیچ کاربری در حال حاضر مسدود نیست.' : 'No active temporary bans.'}
              </p>
            ) : (
              <div className="mt-2 divide-y divide-slate-800/80 border border-slate-800">
                {blockedIdentifiers.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0">
                      <span className="block truncate font-mono text-slate-200" dir="ltr">
                        {entry.id}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-rose-300">
                        {formatRemainingMs(entry.expiresAt, isFa)}
                        {entry.reason ? ` · ${entry.reason}` : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={actionBusyKey !== null}
                      onClick={() =>
                        void onAction(
                          { action: 'unblock_client', clientKey: entry.id },
                          `unban:${entry.id}`
                        )
                      }
                      className="shrink-0 border border-emerald-500/60 px-2 py-0.5 text-[10px] text-emerald-200 hover:bg-emerald-500/15 disabled:opacity-40"
                    >
                      {isFa ? 'رفع مسدودیت' : 'Unban'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Section 6: Confirmation-Guarded Quick Operations Bar */}
      <section
        aria-label={isFa ? 'عملیات فوری با تأیید دو مرحله‌ای' : 'Confirmation-Guarded Quick Operations'}
        className="border border-slate-800 bg-[#050914] p-4"
      >
        <h3 className="text-sm font-semibold text-white">
          {isFa ? 'عملیات فوری سیستم (با تأیید دو مرحله‌ای)' : 'Quick Operations (Confirmation-Guarded)'}
        </h3>
        <div className="mt-3 grid gap-2.5 md:grid-cols-3">
          {opsCards.map((op) => {
            const isConfirming = pendingConfirmOp === op.id;
            return (
              <div
                key={op.id}
                className="flex flex-col justify-between gap-3 border border-slate-800 bg-[#03070f] p-3"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-white">
                    {op.icon}
                    <span>{isFa ? op.labelFa : op.labelEn}</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                    {isFa ? op.descFa : op.descEn}
                  </p>
                </div>

                {!isConfirming ? (
                  <button
                    type="button"
                    data-testid={`traffic-op-${op.id}`}
                    disabled={actionBusyKey !== null}
                    onClick={() => setPendingConfirmOp(op.id)}
                    className={`w-full border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 ${
                      op.danger
                        ? 'border-rose-500/50 text-rose-200 hover:border-rose-400 hover:bg-rose-500/10'
                        : 'border-slate-700 text-slate-200 hover:border-cyan-500 hover:text-cyan-200'
                    }`}
                  >
                    {isFa ? op.labelFa : op.labelEn}
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid={`traffic-op-confirm-${op.id}`}
                      disabled={actionBusyKey !== null}
                      onClick={() => {
                        setPendingConfirmOp(null);
                        void onAction({ action: op.id }, `op:${op.id}`);
                      }}
                      className="flex-1 border border-rose-500 bg-rose-500/20 px-2.5 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-500/30 disabled:opacity-40"
                    >
                      {isFa ? op.confirmFa : op.confirmEn}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingConfirmOp(null)}
                      className="border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white"
                    >
                      {isFa ? 'لغو' : 'Cancel'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
