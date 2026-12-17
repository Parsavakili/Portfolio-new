import React, { useState } from 'react';
import { useAccessibleDialog } from '../../utils/useAccessibleDialog';
import {
  CheckCircle2,
  Crown,
  LogOut,
  Smartphone,
  User,
  X,
} from 'lucide-react';
import type { UserTier } from '../../services/tiers/tierPolicyEngine';

export interface AccountModalProps {
  isOpen: boolean;
  isRtl: boolean;
  isAuthenticated: boolean;
  userEmail?: string;
  userTier?: UserTier;
  onClose: () => void;
  onLoginSuccess?: (email: string, tier: UserTier) => void;
  onLogout?: () => void;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  isRtl,
  isAuthenticated,
  userEmail = 'parsa.vakili84@gmail.com',
  userTier = 'admin',
  onClose,
  onLoginSuccess,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'quotas' | 'billing' | 'security'>('profile');
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'otp'>('signin');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const dialogRef = useAccessibleDialog(isOpen, onClose);

  if (!isOpen) return null;

  // Quota metrics for currently active user
  const quota = {
    messagesUsed: userTier === 'admin' ? 84 : 18,
    messagesCap: userTier === 'admin' ? 9999 : userTier === 'vip' ? 500 : 100,
    tokensUsed: userTier === 'admin' ? 142800 : 24100,
    tokensCap: userTier === 'admin' ? 1000000 : 100000,
    crawlsUsed: 12,
    crawlsCap: userTier === 'admin' ? 500 : 25,
    renewalDays: 14,
  };

  const handleSimulatedAuth = (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim()) return;
    onLoginSuccess?.(emailInput.trim(), 'regular');
    setNotice(isRtl ? 'با موفقیت وارد شدید!' : 'Logged in successfully!');
    setTimeout(() => {
      setNotice(null);
      onClose();
    }, 1500);
  };

  const handleLogoutAll = () => {
    setNotice(isRtl ? 'خروج از تمام دستگاه‌ها با موفقیت انجام شد.' : 'Logged out of all active devices.');
    setTimeout(() => {
      onLogout?.();
      onClose();
    }, 1500);
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={isAuthenticated ? (isRtl ? 'حساب کاربری و مدیریت سهمیه‌ها' : 'Account & Quota Center') : (isRtl ? 'ورود یا ثبت‌نام در دستیار پارسا' : 'Sign In or Create Account')}
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-md"
    >
      <div className="w-full max-w-2xl rounded-3xl border border-cyan-400/30 bg-[#0B1220] shadow-2xl shadow-cyan-950/40 text-slate-100 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-slate-950/70 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-400/40">
              <User className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                {isAuthenticated
                  ? isRtl ? 'حساب کاربری و مدیریت سهمیه‌ها' : 'Account & Quota Center'
                  : isRtl ? 'ورود یا ثبت‌نام در دستیار پارسا' : 'Sign In or Create Account'}
              </h3>
              <p className="text-[11px] text-slate-400 font-mono">
                {isAuthenticated ? userEmail : 'Guest Mode • 1 Free Question'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isRtl ? 'بستن حساب کاربری' : 'Close account'}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Notice Banner */}
        {notice && (
          <div className="bg-emerald-950/80 border-b border-emerald-500/30 px-5 py-2 text-xs font-semibold text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            <span>{notice}</span>
          </div>
        )}

        {/* Content */}
        {!isAuthenticated ? (
          // Guest Auth Form
          <div className="p-6 space-y-4">
            <div className="flex gap-2 border-b border-white/10 pb-3">
              <button
                type="button"
                onClick={() => setAuthMode('signin')}
                className={`flex-1 py-2 text-xs font-bold rounded-xl border transition-all ${
                  authMode === 'signin'
                    ? 'border-cyan-400/60 bg-cyan-500/20 text-white'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`}
              >
                {isRtl ? 'ورود با ایمیل' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('signup')}
                className={`flex-1 py-2 text-xs font-bold rounded-xl border transition-all ${
                  authMode === 'signup'
                    ? 'border-cyan-400/60 bg-cyan-500/20 text-white'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`}
              >
                {isRtl ? 'ثبت‌نام جدید' : 'Create Account'}
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('otp')}
                className={`flex-1 py-2 text-xs font-bold rounded-xl border transition-all ${
                  authMode === 'otp'
                    ? 'border-cyan-400/60 bg-cyan-500/20 text-white'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`}
              >
                {isRtl ? 'ورود با پیامک (OTP)' : 'Phone OTP'}
              </button>
            </div>

            <form onSubmit={handleSimulatedAuth} className="space-y-3 pt-2">
              {authMode !== 'otp' ? (
                <>
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">
                      {isRtl ? 'آدرس ایمیل' : 'Email Address'}
                    </label>
                    <input
                      type="email"
                      required
                      aria-label={isRtl ? 'آدرس ایمیل' : 'Email address'}
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="you@domain.com"
                      className="w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">
                      {isRtl ? 'رمز عبور' : 'Password'}
                    </label>
                    <input
                      type="password"
                      required
                      aria-label={isRtl ? 'رمز عبور' : 'Password'}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">
                    {isRtl ? 'شماره موبایل' : 'Mobile Phone Number'}
                  </label>
                  <input
                    type="tel"
                    required
                    aria-label={isRtl ? 'شماره موبایل' : 'Mobile phone number'}
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="+98 912 345 6789"
                    className="w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none font-mono"
                  />
                </div>
              )}

              <button
                type="submit"
                className="w-full rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 py-2.5 text-xs font-bold text-white shadow-lg shadow-cyan-900/40 hover:opacity-95 transition-opacity mt-4"
              >
                {authMode === 'signup'
                  ? isRtl ? 'ایجاد حساب کاربری' : 'Complete Registration'
                  : isRtl ? 'ورود به حساب کاربری' : 'Sign In Now'}
              </button>
            </form>
          </div>
        ) : (
          // Authenticated User Panel with Tabs
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {/* Nav Tabs */}
            <div className="flex gap-2 border-b border-white/10 pb-3">
              {[
                { id: 'profile', labelEn: 'Profile & Plan', labelFa: 'پروفایل و اشتراک' },
                { id: 'quotas', labelEn: 'Quotas & Usage', labelFa: 'سهمیه‌ها و مصرف' },
                { id: 'billing', labelEn: 'Upgrade & Billing', labelFa: 'ارتقا و فاکتور' },
                { id: 'security', labelEn: 'Security & 2FA', labelFa: 'امنیت و دستگاه‌ها' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
                    activeTab === tab.id
                      ? 'border border-cyan-400/60 bg-cyan-500/20 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {isRtl ? tab.labelFa : tab.labelEn}
                </button>
              ))}
            </div>

            {/* Profile & Plan Tab */}
            {activeTab === 'profile' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-2xl border border-cyan-400/30 bg-cyan-950/20 p-4">
                  <div className="space-y-1">
                    <div className="text-xs text-slate-400 font-semibold">{isRtl ? 'سطح اشتراک فعال' : 'Active Membership Tier'}</div>
                    <div className="text-base font-bold text-white uppercase flex items-center gap-2">
                      <Crown className="h-4 w-4 text-amber-400" />
                      <span>{userTier} PLAN</span>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-cyan-300 bg-cyan-950/80 border border-cyan-400/40 px-2.5 py-1 rounded-lg">
                    Renews in {quota.renewalDays} days
                  </span>
                </div>

                <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4 space-y-2 text-xs">
                  <div className="flex justify-between py-1 border-b border-white/5">
                    <span className="text-slate-400">{isRtl ? 'ایمیل ثبت‌شده' : 'Registered Email'}</span>
                    <span className="font-mono text-white">{userEmail}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-white/5">
                    <span className="text-slate-400">{isRtl ? 'وضعیت حساب' : 'Account Status'}</span>
                    <span className="text-emerald-400 font-semibold">Active & Verified</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400">{isRtl ? 'شناسه کاربری' : 'User UUID'}</span>
                    <span className="font-mono text-slate-400 text-[10px]">usr-parsa-77a1</span>
                  </div>
                </div>
              </div>
            )}

            {/* Quotas & Usage Tab */}
            {activeTab === 'quotas' && (
              <div className="space-y-4">
                {/* Messages Quota Bar */}
                <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4 space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300 font-semibold">{isRtl ? 'پیام‌های ارسالی امروز' : 'Daily AI Messages'}</span>
                    <span className="font-mono text-cyan-300">{quota.messagesUsed} / {quota.messagesCap}</span>
                  </div>
                  <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-cyan-400 rounded-full"
                      style={{ width: `${Math.min(100, (quota.messagesUsed / quota.messagesCap) * 100)}%` }}
                    />
                  </div>
                </div>

                {/* Tokens Quota Bar */}
                <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4 space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300 font-semibold">{isRtl ? 'توکن‌های مصرفی این ماه' : 'Monthly LLM Tokens'}</span>
                    <span className="font-mono text-purple-300">{quota.tokensUsed.toLocaleString()} / {quota.tokensCap.toLocaleString()}</span>
                  </div>
                  <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-purple-500 rounded-full"
                      style={{ width: `${Math.min(100, (quota.tokensUsed / quota.tokensCap) * 100)}%` }}
                    />
                  </div>
                </div>

                {/* Spider Crawl Quota Bar */}
                <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4 space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300 font-semibold">{isRtl ? 'صفحات وب اسکرپ‌شده (Spider Crawls)' : 'Zero-Token Spider Crawls'}</span>
                    <span className="font-mono text-emerald-300">{quota.crawlsUsed} / {quota.crawlsCap}</span>
                  </div>
                  <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 rounded-full"
                      style={{ width: `${Math.min(100, (quota.crawlsUsed / quota.crawlsCap) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Billing & Upgrade Tab */}
            {activeTab === 'billing' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-cyan-400/40 bg-slate-900/70 p-4 space-y-3">
                  <div className="font-bold text-white text-sm">VIP Council Pass</div>
                  <p className="text-xs text-slate-400">
                    {isRtl ? 'دسترسی کامل به مدل نموتران ۵۵۰ بی، کیمی ۳.۱ پرو و سیمفونی ۴ مرحله‌ای.' : 'Unlimited access to Nemotron 550B, Kimi K3.1 Pro, and 4-stage Symphony Council.'}
                  </p>
                  <div className="text-lg font-black text-white font-mono">$19 / month</div>
                  <button
                    type="button"
                    onClick={() => {
                      setNotice(isRtl ? 'درخواست ارتقا به VIP ثبت شد.' : 'VIP upgrade initiated.');
                      setTimeout(() => setNotice(null), 3000);
                    }}
                    className="w-full rounded-xl bg-cyan-600 hover:bg-cyan-500 py-2 text-xs font-bold text-white transition-colors"
                  >
                    {isRtl ? 'ارتقا به VIP' : 'Upgrade to VIP'}
                  </button>
                </div>

                <div className="rounded-2xl border border-purple-500/40 bg-slate-900/70 p-4 space-y-3">
                  <div className="font-bold text-white text-sm">Enterprise Dedicated</div>
                  <p className="text-xs text-slate-400">
                    {isRtl ? 'حل مسائل در مقیاس صنعتی با NVIDIA cuOpt، سهمیه نامحدود و SLA ۹۹.۹٪.' : 'Custom cuOpt GPU solver instances, dedicated quotas, and custom fine-tuning.'}
                  </p>
                  <div className="text-lg font-black text-white font-mono">Custom Quote</div>
                  <button
                    type="button"
                    onClick={() => {
                      setNotice(isRtl ? 'درخواست مشاوره سازمانی ارسال شد.' : 'Enterprise inquiry sent.');
                      setTimeout(() => setNotice(null), 3000);
                    }}
                    className="w-full rounded-xl bg-purple-600 hover:bg-purple-500 py-2 text-xs font-bold text-white transition-colors"
                  >
                    {isRtl ? 'تماس با ما' : 'Contact Enterprise'}
                  </button>
                </div>
              </div>
            )}

            {/* Security & 2FA Tab */}
            {activeTab === 'security' && (
              <div className="space-y-4 text-xs">
                <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/50 p-4">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-white flex items-center gap-2">
                      <Smartphone className="h-4 w-4 text-cyan-400" />
                      <span>{isRtl ? 'احراز هویت دو مرحله‌ای (2FA / OTP)' : 'Two-Factor Authentication'}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {isRtl ? 'امنیت ورود با پیامک یا Authenticator App' : 'Additional security via SMS or Authenticator App'}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    aria-label={isRtl ? 'فعال‌سازی احراز هویت دو مرحله‌ای' : 'Enable two-factor authentication'}
                    checked={twoFactorEnabled}
                    onChange={(e) => setTwoFactorEnabled(e.target.checked)}
                    className="h-4 w-4 rounded accent-cyan-500"
                  />
                </div>

                <div className="flex items-center justify-between rounded-2xl border border-rose-500/30 bg-rose-950/20 p-4">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-rose-300 flex items-center gap-2">
                      <LogOut className="h-4 w-4" />
                      <span>{isRtl ? 'خروج از تمام دستگاه‌ها' : 'Sign Out of All Devices'}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {isRtl ? 'ابطال تمام سشن‌ها و توکن‌های ورود فعال' : 'Invalidates all current sessions & refresh tokens'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogoutAll}
                    className="rounded-xl border border-rose-500/40 bg-rose-600/30 hover:bg-rose-600 text-rose-100 px-3 py-1.5 text-xs font-semibold transition-colors"
                  >
                    {isRtl ? 'خروج فوری' : 'Log Out All'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
