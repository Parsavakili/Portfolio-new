import React, { useState } from 'react';
import {
  Ban,
  Crown,
  LogOut,
  Search,
  Shield,
  Sliders,
} from 'lucide-react';
import type { UserTier } from '../../../services/tiers/tierPolicyEngine';

interface ManagedUser {
  id: string;
  name: string;
  email: string;
  tier: UserTier;
  status: 'active' | 'suspended';
  tokensUsedThisMonth: number;
  spiderPagesCrawled: number;
  lastActive: number;
  activeSessionCount: number;
}

const INITIAL_USERS: ManagedUser[] = [
  {
    id: 'usr-parsa-01',
    name: 'Parsa Vakili',
    email: 'parsa.vakili84@gmail.com',
    tier: 'admin',
    status: 'active',
    tokensUsedThisMonth: 142800,
    spiderPagesCrawled: 64,
    lastActive: Date.now() - 1000 * 60 * 5,
    activeSessionCount: 2,
  },
  {
    id: 'usr-vip-02',
    name: 'Dr. Sarah Chen',
    email: 'sarah.chen@ai-council.org',
    tier: 'vip',
    status: 'active',
    tokensUsedThisMonth: 89400,
    spiderPagesCrawled: 32,
    lastActive: Date.now() - 1000 * 60 * 45,
    activeSessionCount: 1,
  },
  {
    id: 'usr-reg-03',
    name: 'Alireza Mohammadi',
    email: 'alireza.m@tehran-research.ir',
    tier: 'regular',
    status: 'active',
    tokensUsedThisMonth: 18200,
    spiderPagesCrawled: 8,
    lastActive: Date.now() - 1000 * 3600 * 2,
    activeSessionCount: 1,
  },
  {
    id: 'usr-guest-04',
    name: 'Anonymous Guest (Mobile)',
    email: 'guest-77a1@device.fingerprint',
    tier: 'guest',
    status: 'active',
    tokensUsedThisMonth: 4200,
    spiderPagesCrawled: 2,
    lastActive: Date.now() - 1000 * 60 * 12,
    activeSessionCount: 1,
  },
];

interface UserTierTabProps {
  isRtl: boolean;
  canEdit: boolean;
}

export const UserTierTab: React.FC<UserTierTabProps> = ({
  isRtl,
  canEdit,
}) => {
  const [users, setUsers] = useState<ManagedUser[]>(INITIAL_USERS);
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | UserTier>('all');
  const [notice, setNotice] = useState<string | null>(null);

  // Policy Matrix editable parameters
  const [policyMatrix, setPolicyMatrix] = useState({
    guest: { rpd: 20, maxTokensPerTurn: 4096, spiderCrawlCap: 3, allowedModels: 'Gemini Flash' },
    regular: { rpd: 100, maxTokensPerTurn: 8192, spiderCrawlCap: 15, allowedModels: 'Gemini Pro + Flash' },
    vip: { rpd: 500, maxTokensPerTurn: 16384, spiderCrawlCap: 100, allowedModels: 'Nemotron 550B, Kimi K3.1, Gemini Pro' },
    admin: { rpd: 9999, maxTokensPerTurn: 32768, spiderCrawlCap: 500, allowedModels: 'All Models (OrcaRouter + Gemini)' },
  });

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase());
    const matchesTier = tierFilter === 'all' || u.tier === tierFilter;
    return matchesSearch && matchesTier;
  });

  const handleChangeTier = (userId: string, newTier: UserTier) => {
    if (!canEdit) return;
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, tier: newTier } : u))
    );
    setNotice(isRtl ? 'سطح دسترسی کاربر به‌روزرسانی شد.' : `Updated user tier to ${newTier.toUpperCase()}`);
    setTimeout(() => setNotice(null), 3000);
  };

  const handleToggleStatus = (userId: string) => {
    if (!canEdit) return;
    setUsers((prev) =>
      prev.map((u) =>
        u.id === userId
          ? { ...u, status: u.status === 'active' ? 'suspended' : 'active' }
          : u
      )
    );
  };

  const handleForceSignOut = (userId: string) => {
    if (!canEdit) return;
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, activeSessionCount: 0 } : u))
    );
    setNotice(isRtl ? 'تمام سشن‌های فعال کاربر خاتمه یافت.' : 'Active sessions terminated for user.');
    setTimeout(() => setNotice(null), 3000);
  };

  return (
    <div className="space-y-6 text-slate-200">
      {/* Search & Filter Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3 w-full md:w-auto">
          <div className="relative flex-1 md:w-80">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              aria-label={isRtl ? 'جستجوی کاربر یا ایمیل' : 'Search user or email'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isRtl ? 'جستجوی کاربر یا ایمیل...' : 'Search user or email...'}
              className="w-full rounded-xl border border-white/10 bg-slate-900/60 pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
            />
          </div>

          <select
            aria-label={isRtl ? 'فیلتر سطح کاربری' : 'Filter by user tier'}
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value as any)}
            className="rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-xs text-white focus:outline-none"
          >
            <option value="all">{isRtl ? 'همه سطوح کاربری' : 'All Tiers'}</option>
            <option value="guest">Guest</option>
            <option value="regular">Regular</option>
            <option value="vip">VIP</option>
            <option value="admin">Admin</option>
          </select>
        </div>

        {notice && (
          <span className="text-xs font-semibold text-emerald-400 bg-emerald-950/60 border border-emerald-500/30 px-3 py-1.5 rounded-xl animate-fade-in">
            {notice}
          </span>
        )}
      </div>

      {/* Users Table */}
      <div className="overflow-x-auto rounded-2xl border border-white/10 bg-slate-900/40 backdrop-blur-sm">
        <table className="w-full text-start text-xs">
          <thead>
            <tr className="border-b border-white/10 bg-slate-950/60 text-slate-400 text-[11px] font-semibold">
              <th className="p-3 text-start">{isRtl ? 'کاربر' : 'User'}</th>
              <th className="p-3 text-start">{isRtl ? 'سطح دسترسی (Tier)' : 'Tier'}</th>
              <th className="p-3 text-start">{isRtl ? 'وضعیت' : 'Status'}</th>
              <th className="p-3 text-start">{isRtl ? 'مصرف توکن این ماه' : 'Monthly Tokens'}</th>
              <th className="p-3 text-start">{isRtl ? 'صفحات وب اسکرپ‌شده' : 'Spider Crawls'}</th>
              <th className="p-3 text-start">{isRtl ? 'سشن‌های فعال' : 'Active Sessions'}</th>
              <th className="p-3 text-end">{isRtl ? 'عملیات' : 'Actions'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {filteredUsers.map((u) => {
              const isSuspended = u.status === 'suspended';
              return (
                <tr key={u.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="p-3">
                    <div className="font-semibold text-white">{u.name}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{u.email}</div>
                  </td>
                  <td className="p-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase border ${
                        u.tier === 'admin'
                          ? 'border-purple-500/40 bg-purple-500/20 text-purple-200'
                          : u.tier === 'vip'
                            ? 'border-amber-500/40 bg-amber-500/20 text-amber-200'
                            : u.tier === 'regular'
                              ? 'border-cyan-500/40 bg-cyan-500/20 text-cyan-200'
                              : 'border-slate-500/40 bg-slate-500/20 text-slate-300'
                      }`}
                    >
                      {u.tier === 'admin' && <Shield className="h-3 w-3" />}
                      {u.tier === 'vip' && <Crown className="h-3 w-3" />}
                      {u.tier}
                    </span>
                  </td>
                  <td className="p-3">
                    <span
                      className={`inline-block h-2 w-2 rounded-full me-1.5 ${
                        isSuspended ? 'bg-rose-500' : 'bg-emerald-400'
                      }`}
                    />
                    <span className="capitalize text-slate-300">{u.status}</span>
                  </td>
                  <td className="p-3 font-mono text-cyan-300">
                    {u.tokensUsedThisMonth.toLocaleString()}
                  </td>
                  <td className="p-3 font-mono text-slate-300">
                    {u.spiderPagesCrawled} pages
                  </td>
                  <td className="p-3 font-mono text-slate-300">
                    {u.activeSessionCount} active
                  </td>
                  <td className="p-3 text-end space-x-1.5 space-x-reverse">
                    {canEdit && (
                      <>
                        <select
                          aria-label={isRtl ? `تغییر سطح کاربری ${u.name}` : `Change tier for ${u.name}`}
                          value={u.tier}
                          onChange={(e) => handleChangeTier(u.id, e.target.value as UserTier)}
                          className="rounded-lg border border-white/10 bg-slate-800 px-2 py-1 text-[11px] text-slate-200"
                        >
                          <option value="guest">Guest</option>
                          <option value="regular">Regular</option>
                          <option value="vip">VIP</option>
                          <option value="admin">Admin</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(u.id)}
                          title={isSuspended ? 'Activate' : 'Suspend'}
                          className="rounded-lg border border-white/10 p-1 text-slate-400 hover:text-white"
                        >
                          <Ban className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleForceSignOut(u.id)}
                          title="Force sign out"
                          className="rounded-lg border border-white/10 p-1 text-slate-400 hover:text-rose-400"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Tier Policy Matrix Editor */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sliders className="h-4 w-4 text-cyan-400" />
              <span>{isRtl ? 'ماتریس سهمیه‌ها و دسترسی مدل‌ها به تفکیک سطوح' : 'Tier Policy & Quota Matrix Editor'}</span>
            </h3>
            <p className="text-xs text-slate-400">
              {isRtl ? 'تعیین سقف درخواست روزانه، سهمیه خزش وب و مدل‌های مجاز برای هر سطح.' : 'Configure daily message limits, Spider Crawler budgets, and model whitelists per tier.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {(['guest', 'regular', 'vip', 'admin'] as const).map((t) => {
            const pol = policyMatrix[t];
            return (
              <div
                key={t}
                className="rounded-xl border border-white/10 bg-slate-950/60 p-3.5 space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between border-b border-white/10 pb-1.5 font-bold uppercase text-cyan-300">
                  <span>{t}</span>
                  <span className="text-[10px] text-slate-400">Policy</span>
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] text-slate-400">{isRtl ? 'سقف پیام روزانه (RPD)' : 'Requests Per Day'}</span>
                  <input
                    type="number"
                    aria-label={isRtl ? `سقف پیام روزانه برای سطح ${t}` : `Requests per day limit for ${t} tier`}
                    disabled={!canEdit}
                    value={pol.rpd}
                    onChange={(e) =>
                      setPolicyMatrix({
                        ...policyMatrix,
                        [t]: { ...pol, rpd: parseInt(e.target.value, 10) || 0 },
                      })
                    }
                    className="w-full rounded-lg border border-white/10 bg-slate-900 px-2 py-1 text-xs text-white"
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] text-slate-400">{isRtl ? 'سقف صفحات وب اسکرپر' : 'Spider Crawl Pages'}</span>
                  <input
                    type="number"
                    aria-label={isRtl ? `سقف صفحات خزیده‌شده برای سطح ${t}` : `Crawled pages limit for ${t} tier`}
                    disabled={!canEdit}
                    value={pol.spiderCrawlCap}
                    onChange={(e) =>
                      setPolicyMatrix({
                        ...policyMatrix,
                        [t]: { ...pol, spiderCrawlCap: parseInt(e.target.value, 10) || 0 },
                      })
                    }
                    className="w-full rounded-lg border border-white/10 bg-slate-900 px-2 py-1 text-xs text-white"
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] text-slate-400">{isRtl ? 'مدل‌های مجاز' : 'Allowed Models'}</span>
                  <div className="text-[10px] font-mono text-slate-300 bg-slate-900/80 p-1.5 rounded border border-white/5">
                    {pol.allowedModels}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
