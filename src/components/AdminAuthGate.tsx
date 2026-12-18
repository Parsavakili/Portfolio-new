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
  UserPlus,
} from 'lucide-react';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';
import {
  evaluatePasswordStrength,
  isValidUsername,
} from '../utils/passwordPolicy';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';

interface AdminAuthGateProps {
  isFa: boolean;
}

const INPUT_CLASS =
  'lg-input w-full px-3.5 py-2.5 text-base sm:text-xs text-slate-100 placeholder:text-slate-400/75';

function formatCountdown(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const AdminAuthGate: React.FC<AdminAuthGateProps> = ({ isFa }) => {
  const needsSetup = useSiteSettingsStore((s) => s.needsSetup);
  const envOverrideActive = useSiteSettingsStore((s) => s.envOverrideActive);
  const storageEphemeral = useSiteSettingsStore((s) => s.storageEphemeral);
  const storageBackend = useSiteSettingsStore((s) => s.storageBackend);
  const apiUnavailable = useSiteSettingsStore((s) => s.apiUnavailable);
  const authBusy = useSiteSettingsStore((s) => s.authBusy);
  const authNotice = useSiteSettingsStore((s) => s.authNotice);
  const errorMessage = useSiteSettingsStore((s) => s.errorMessage);
  const lockoutUntilMs = useSiteSettingsStore((s) => s.lockoutUntilMs);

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
  const [rememberMe, setRememberMe] = useState(true);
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
    const ok = await signInManual(username, password, isFa, rememberMe);
    if (ok) {
      setPassword('');
    }
  };

  return (
    <div className="p-6 sm:p-7">
      <div className="w-full">
        {/* Credentials come from env vars: the panel must not imply otherwise. */}
        {envOverrideActive && (
          <p className="mb-4 border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-[11px] text-sky-200">
            {isFa
              ? 'نام کاربری و رمز از متغیرهای محیطی سرور (ADMIN_USERNAME / ADMIN_PASSWORD) خوانده می‌شود؛ نه از پنل.'
              : 'Username and password come from the server environment variables (ADMIN_USERNAME / ADMIN_PASSWORD), not from this panel.'}
          </p>
        )}

        {/* Durable backend confirmation: the admin can see persistence is real. */}
        {!storageEphemeral && storageBackend === 'firestore' && (
          <p className="mb-4 border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200">
            {isFa
              ? 'ذخیره‌سازی دائمی فعال است (Firestore). تنظیمات، حساب مدیر، گالری، فروشگاه و کتاب مهمان با ری‌استارت پاک نمی‌شوند.'
              : 'Durable storage is active (Firestore). Settings, the admin account, gallery, shop and guestbook survive a restart.'}
          </p>
        )}

        {/* Non-sensitive storage notice when running on temporary disk */}
        {storageEphemeral && (
          <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
            <p>
              {isFa
                ? 'توجه: فضای ذخیره‌سازی سرور در حالت موقت است و تغییرات ممکن است پس از ری‌استارت بازنشانی شوند.'
                : 'Notice: Server storage is currently running in temporary mode; changes may reset after a restart.'}
            </p>
          </div>
        )}

        {/* Header */}
        <div className="mb-5 flex items-center gap-3.5 pe-8">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-cyan-500/35 bg-cyan-500/10 text-cyan-500">
            {needsSetup ? (
              <UserPlus className="h-5 w-5" />
            ) : (
              <Lock className="h-5 w-5" />
            )}
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-bold tracking-tight text-white">
              {needsSetup
                ? isFa
                  ? 'راه‌اندازی اولیه حساب مدیر'
                  : 'Initial Admin Setup'
                : isFa
                  ? 'ورود به پنل مدیریت'
                  : 'Admin Sign-In'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              {needsSetup
                ? isFa
                  ? 'یک نام کاربری و رمز عبور قوی برای مدیریت سایت تعریف کنید.'
                  : 'Create a username and strong password to manage this site.'
                : isFa
                  ? 'برای مدیریت محتوا و تنظیمات سایت وارد شوید.'
                  : 'Authenticate to manage portfolio content and settings.'}
            </p>
          </div>
        </div>

        {/* Positive Notice */}
        {authNotice && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-200">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <span>{authNotice}</span>
          </div>
        )}

        {/* Generic Service Unavailable Banner (no internal paths or host details) */}
        {apiUnavailable && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>
              {isFa
                ? 'سرویس احراز هویت موقتاً در دسترس نیست. لطفاً کمی بعد دوباره تلاش کنید.'
                : 'Authentication service is temporarily unavailable. Please try again later.'}
            </span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            aria-live="assertive"
            className="mb-4 flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-100"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Lockout Countdown Banner */}
        {isLockedOut && !needsSetup && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                {isFa
                  ? 'ورود موقتاً محدود شده است. زمان باقی‌مانده:'
                  : 'Sign-in temporarily locked. Try again in:'}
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

        {/* Primary Form: First-Run Setup OR Manual Strong Login */}
        {needsSetup ? (
          <form onSubmit={handleSetupSubmit} className="space-y-3.5">
            <div>
              <label htmlFor="admin-setup-username" className="mb-1.5 block text-xs font-medium text-slate-300">
                {isFa ? 'نام کاربری (۳ تا ۳۲ کاراکتر)' : 'Username (3–32 characters)'}
              </label>
              <input
                id="admin-setup-username"
                type="text"
                dir="ltr"
                required
                minLength={3}
                maxLength={32}
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={isFa ? 'نام کاربری' : 'Enter username'}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="admin-setup-password" className="mb-1.5 block text-xs font-medium text-slate-300">
                {isFa ? 'رمز عبور قوی' : 'Strong Password'}
              </label>
              <div className="relative">
                <input
                  id="admin-setup-password"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  required
                  minLength={12}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className={`${INPUT_CLASS} pe-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 end-0 flex items-center px-3 text-slate-400 transition-colors hover:text-white"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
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
              <label htmlFor="admin-setup-confirm-password" className="mb-1.5 block text-xs font-medium text-slate-300">
                {isFa ? 'تکرار رمز عبور' : 'Confirm Password'}
              </label>
              <input
                id="admin-setup-confirm-password"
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
              className="lg-btn--prominent inline-flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap px-4 text-xs font-semibold"
            >
              <KeyRound className="h-4 w-4" />
              <span>
                {authBusy
                  ? isFa
                    ? 'در حال ثبت...'
                    : 'Creating Account...'
                  : isFa
                    ? 'ثبت حساب و ورود'
                    : 'Create Account & Sign In'}
              </span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleManualLoginSubmit} className="space-y-3.5">
            <div>
              <label htmlFor="admin-login-username" className="mb-1.5 block text-xs font-medium text-slate-300">
                {isFa ? 'نام کاربری' : 'Username'}
              </label>
              <input
                id="admin-login-username"
                type="text"
                dir="ltr"
                required
                disabled={isLockedOut}
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={isFa ? 'نام کاربری' : 'Enter username'}
                className={`${INPUT_CLASS} disabled:opacity-50`}
              />
            </div>

            <div>
              <label htmlFor="admin-login-password" className="mb-1.5 block text-xs font-medium text-slate-300">
                {isFa ? 'رمز عبور' : 'Password'}
              </label>
              <div className="relative">
                <input
                  id="admin-login-password"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  required
                  disabled={isLockedOut}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className={`${INPUT_CLASS} pe-10 disabled:opacity-50`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 end-0 flex items-center px-3 text-slate-400 transition-colors hover:text-white"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <label
              htmlFor="admin-login-remember-me"
              className="flex cursor-pointer select-none items-center gap-2 text-xs text-slate-300"
            >
              <input
                id="admin-login-remember-me"
                type="checkbox"
                disabled={isLockedOut}
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-white/25 bg-white/10 accent-cyan-400 focus:ring-2 focus:ring-cyan-400/50 disabled:opacity-50"
              />
              <span>{isFa ? 'مرا به خاطر بسپار' : 'Remember me'}</span>
            </label>

            <button
              type="submit"
              disabled={authBusy || isLockedOut}
              className="lg-btn--prominent inline-flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap px-4 text-xs font-semibold"
            >
              <LogIn className="h-4 w-4" />
              <span>
                {authBusy
                  ? isFa
                    ? 'در حال ورود...'
                    : 'Signing In...'
                  : isFa
                    ? 'ورود'
                    : 'Sign In'}
              </span>
            </button>
          </form>
        )}

        {/* Divider */}
        <div className="my-5 flex items-center gap-3 text-[11px] text-slate-400">
          <div className="h-px flex-1 bg-white/12" />
          <span>{isFa ? 'یا' : 'or'}</span>
          <div className="h-px flex-1 bg-white/12" />
        </div>

        {/* Google Sign-In */}
        <button
          type="button"
          disabled={authBusy}
          onClick={() => void signInWithGoogle(isFa)}
          className="lg-btn inline-flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap px-4 text-xs font-medium"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-4 w-4 shrink-0"
          >
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.01c-1.08.72-2.45 1.15-4.05 1.15-3.12 0-5.76-2.11-6.7-4.94H1.29v3.1A12 12 0 0 0 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.3 14.29a7.2 7.2 0 0 1 0-4.58v-3.1H1.29a12 12 0 0 0 0 10.78l4.01-3.1z"
            />
            <path
              fill="#EA4335"
              d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l4.01 3.1c.94-2.83 3.58-4.94 6.7-4.94z"
            />
          </svg>
          <span>{isFa ? 'ورود با حساب گوگل' : 'Continue with Google'}</span>
        </button>
      </div>
    </div>
  );
};
