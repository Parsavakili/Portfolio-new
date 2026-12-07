import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  useSiteSettingsStore,
} from '../store/useSiteSettingsStore';
import {
  evaluatePasswordStrength,
  isValidUsername,
} from '../utils/passwordPolicy';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';

interface AdminAuthGateProps {
  isFa: boolean;
}

const INPUT_CLASS =
  'w-full border border-slate-700/80 bg-[#050914] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#00E5FF] focus:outline-none';

function formatCountdown(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const AdminAuthGate: React.FC<AdminAuthGateProps> = ({ isFa }) => {
  const needsSetup = useSiteSettingsStore((s) => s.needsSetup);
  const apiUnavailable = useSiteSettingsStore((s) => s.apiUnavailable);
  const envOverrideActive = useSiteSettingsStore((s) => s.envOverrideActive);
  const authBusy = useSiteSettingsStore((s) => s.authBusy);
  const authNotice = useSiteSettingsStore((s) => s.authNotice);
  const lockoutUntilMs = useSiteSettingsStore((s) => s.lockoutUntilMs);
  const attemptsRemaining = useSiteSettingsStore((s) => s.attemptsRemaining);

  const setupManualAdmin = useSiteSettingsStore((s) => s.setupManualAdmin);
  const signInManual = useSiteSettingsStore((s) => s.signInManual);
  const signInWithGoogle = useSiteSettingsStore((s) => s.signInWithGoogle);
  const clearError = useSiteSettingsStore((s) => s.clearError);
  const clearAuthNotice = useSiteSettingsStore((s) => s.clearAuthNotice);
  const clearLockoutIfExpired = useSiteSettingsStore(
    (s) => s.clearLockoutIfExpired
  );

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!lockoutUntilMs) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= lockoutUntilMs) {
        clearLockoutIfExpired();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [lockoutUntilMs, clearLockoutIfExpired]);

  const lockoutRemainingSeconds = lockoutUntilMs
    ? Math.max(0, Math.ceil((lockoutUntilMs - nowMs) / 1000))
    : 0;
  const isLockedOut = lockoutRemainingSeconds > 0;

  const strength = evaluatePasswordStrength(password, username);
  const usernameValid = isValidUsername(username);
  const setupReady =
    usernameValid && strength.isValid && password === confirmPassword;

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    clearAuthNotice();
    if (!usernameValid) {
      useSiteSettingsStore.setState({
        errorMessage: isFa
          ? 'نام کاربری باید بین ۳ تا ۳۲ کاراکتر و فقط شامل حروف انگلیسی، عدد، نقطه، خط تیره یا زیرخط باشد.'
          : 'Username must be 3–32 characters using only letters, numbers, dots, underscores, or hyphens.',
      });
      return;
    }
    if (!strength.isValid) {
      useSiteSettingsStore.setState({
        errorMessage: isFa
          ? 'رمز عبور باید تمام شرایط رمز قوی (حداقل ۱۲ کاراکتر، حروف بزرگ و کوچک، عدد و نماد) را داشته باشد.'
          : 'Password must satisfy all strong password requirements.',
      });
      return;
    }
    if (password !== confirmPassword) {
      useSiteSettingsStore.setState({
        errorMessage: isFa
          ? 'رمز عبور و تکرار آن یکسان نیستند.'
          : 'Password and confirmation do not match.',
      });
      return;
    }
    const ok = await setupManualAdmin(username, password, isFa);
    if (ok) {
      setPassword('');
      setConfirmPassword('');
    }
  };

  const handleManualLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLockedOut) return;
    clearError();
    clearAuthNotice();
    const ok = await signInManual(username, password, isFa);
    if (ok) {
      setPassword('');
    }
  };

  return (
    <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto p-5 sm:p-8">
      <div className="w-full max-w-md border border-slate-800 bg-[#060B16] p-5 sm:p-6">
        {/* Header */}
        <div className="mb-4 flex items-center gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]">
            {needsSetup ? (
              <UserPlus className="h-5 w-5" />
            ) : (
              <Lock className="h-5 w-5" />
            )}
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white">
              {needsSetup
                ? isFa
                  ? 'راه‌اندازی اولیه حساب مدیر (ورود دستی قوی)'
                  : 'First-Run Master Admin Setup'
                : isFa
                  ? 'ورود مدیر سایت'
                  : 'Admin Sign-In'}
            </h3>
            <p className="text-[11px] text-slate-400">
              {needsSetup
                ? isFa
                  ? 'یک نام کاربری و رمز عبور قوی بسازید تا ورود مستقیم بدون نیاز به گوگل فعال شود.'
                  : 'Create your master username and strong password for direct server login (no Google required).'
                : isFa
                  ? 'با نام کاربری و رمز عبور قوی (مستقیم روی سرور) یا حساب گوگل وارد شوید.'
                  : 'Sign in with Manual Strong Login or normal Google Login.'}
            </p>
          </div>
        </div>

        {/* Positive Notice */}
        {authNotice && (
          <div className="mb-4 flex items-start gap-2 border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <span>{authNotice}</span>
          </div>
        )}

        {/* Backend API Unavailable Warning */}
        {apiUnavailable && (
          <div className="mb-4 flex items-start gap-2 border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>
              {isFa
                ? 'مسیرهای سرور (/api) روی این هاست در دسترس نیستند. برای فعال شدن ورود دستی، پروژه را با فایل‌های جدید (api/index.ts و vercel.json) دوباره دیپلوی کنید.'
                : 'Backend API routes (/api) are not responding on this host. Redeploy with the latest server/Vercel API files to enable login.'}
            </span>
          </div>
        )}

        {/* Lockout Countdown Banner */}
        {isLockedOut && !needsSetup && (
          <div className="mb-4 flex items-center justify-between gap-3 border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                {isFa
                  ? 'ورود موقتاً مسدود شده است. زمان باقی‌مانده:'
                  : 'Login temporarily locked. Try again in:'}
              </span>
            </div>
            <span
              dir="ltr"
              className="font-mono text-sm font-bold tabular-nums text-amber-300"
            >
              {formatCountdown(lockoutRemainingSeconds)}
            </span>
          </div>
        )}

        {/* Remaining Attempts Warning */}
        {!isLockedOut &&
          !needsSetup &&
          attemptsRemaining !== null &&
          attemptsRemaining > 0 && (
            <div className="mb-4 flex items-center gap-2 border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-200">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>
                {isFa
                  ? `تعداد تلاش باقی‌مانده پیش از قفل موقت: ${attemptsRemaining}`
                  : `Remaining attempts before temporary lockout: ${attemptsRemaining}`}
              </span>
            </div>
          )}

        {/* Environment Override Hint */}
        {envOverrideActive && !needsSetup && (
          <div className="mb-4 flex items-center gap-2 border border-slate-800 bg-[#050914] px-3 py-2 text-[11px] text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#00E5FF]" />
            <span>
              {isFa
                ? 'اعتبارنامه مدیر از متغیرهای محیطی سرور (Secrets) خوانده می‌شود.'
                : 'Manual admin credentials are managed via server environment secrets.'}
            </span>
          </div>
        )}

        {/* Primary Form: First-Run Setup OR Manual Strong Login */}
        {needsSetup ? (
          <form onSubmit={handleSetupSubmit} className="space-y-3">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                {isFa ? 'نام کاربری مدیر (انگلیسی، ۳ تا ۳۲ کاراکتر)' : 'Admin Username (3–32 chars)'}
              </label>
              <input
                type="text"
                dir="ltr"
                required
                minLength={3}
                maxLength={32}
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="parsa_admin"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                {isFa ? 'رمز عبور قوی' : 'Strong Password'}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  required
                  minLength={12}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className={`${INPUT_CLASS} pe-9`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 end-0 flex items-center px-2.5 text-slate-400 hover:text-white"
                >
                  {showPassword ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            <PasswordStrengthMeter
              password={password}
              username={username}
              isFa={isFa}
            />

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                {isFa ? 'تکرار رمز عبور' : 'Confirm Strong Password'}
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                required
                minLength={12}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••••••"
                className={INPUT_CLASS}
              />
            </div>

            <button
              type="submit"
              disabled={authBusy || !setupReady}
              className="inline-flex h-9 w-full items-center justify-center gap-2 whitespace-nowrap bg-[#00E5FF] px-4 text-xs font-semibold text-[#02040a] transition-colors hover:bg-cyan-300 disabled:opacity-45"
            >
              <KeyRound className="h-4 w-4" />
              <span>
                {authBusy
                  ? isFa
                    ? 'در حال ایجاد حساب...'
                    : 'Creating Account...'
                  : isFa
                    ? 'ثبت حساب مدیر و ورود'
                    : 'Create Master Admin & Sign In'}
              </span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleManualLoginSubmit} className="space-y-3">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                {isFa ? 'نام کاربری' : 'Username'}
              </label>
              <input
                type="text"
                dir="ltr"
                required
                disabled={isLockedOut}
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="parsa_admin"
                className={`${INPUT_CLASS} disabled:opacity-50`}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                {isFa ? 'رمز عبور' : 'Password'}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  required
                  disabled={isLockedOut}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className={`${INPUT_CLASS} pe-9 disabled:opacity-50`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 end-0 flex items-center px-2.5 text-slate-400 hover:text-white"
                >
                  {showPassword ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={authBusy || isLockedOut}
              className="inline-flex h-9 w-full items-center justify-center gap-2 whitespace-nowrap bg-[#00E5FF] px-4 text-xs font-semibold text-[#02040a] transition-colors hover:bg-cyan-300 disabled:opacity-45"
            >
              <LogIn className="h-4 w-4" />
              <span>
                {authBusy
                  ? isFa
                    ? 'در حال بررسی...'
                    : 'Signing In...'
                  : isFa
                    ? 'ورود دستی (نام کاربری و رمز عبور)'
                    : 'Sign In (Manual Strong Login)'}
              </span>
            </button>
          </form>
        )}

        {/* Divider */}
        <div className="my-4 flex items-center gap-3 text-[11px] text-slate-500">
          <div className="h-px flex-1 bg-slate-800" />
          <span>{isFa ? 'یا' : 'OR'}</span>
          <div className="h-px flex-1 bg-slate-800" />
        </div>

        {/* Google Normal Login */}
        <button
          type="button"
          disabled={authBusy}
          onClick={() => void signInWithGoogle(isFa)}
          className="inline-flex h-9 w-full items-center justify-center gap-2 whitespace-nowrap border border-slate-700 bg-[#090F1E] px-4 text-xs font-medium text-slate-200 transition-colors hover:border-[#00E5FF] hover:text-white disabled:opacity-60"
        >
          <LogIn className="h-3.5 w-3.5 text-[#00E5FF]" />
          <span>
            {isFa ? 'ورود عادی با حساب گوگل' : 'Sign in with Google'}
          </span>
        </button>

        <p className="mt-2.5 text-center text-[11px] text-slate-500">
          {isFa
            ? `حساب گوگل مجاز: ${BOOTSTRAPPED_ADMIN_EMAIL}`
            : `Authorized Google account: ${BOOTSTRAPPED_ADMIN_EMAIL}`}
        </p>
      </div>
    </div>
  );
};
