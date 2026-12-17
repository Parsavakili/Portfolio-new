import React, { useEffect, useRef, useState } from 'react';
import { Check, Download, Eye, EyeOff, KeyRound, RotateCcw, Upload } from 'lucide-react';
import {
  DEFAULT_SITE_SETTINGS,
  useSiteSettingsStore,
  type SiteSettings,
} from '../../../store/useSiteSettingsStore';
import { evaluatePasswordStrength, isValidUsername } from '../../../utils/passwordPolicy';
import { PasswordStrengthMeter } from '../../PasswordStrengthMeter';
import { INPUT_CLASS } from './adminTabConfig';

export const AdminSecurityTab: React.FC<{
  isFa: boolean;
  authNotice: string | null;
  adminIdentity: string | null;
  authMethod: string | null;
  adminUsername: string | null;
  needsSetup: boolean;
  envOverrideActive: boolean;
  authBusy: boolean;
  clearError: () => void;
  clearAuthNotice: () => void;
  setSavedNotice: (notice: string | null) => void;
  setupManualAdmin: (username: string, password: string, isFa: boolean) => Promise<boolean>;
  updateManualCredentials: (
    currentPassword: string,
    username: string,
    newPassword: string,
    isFa: boolean
  ) => Promise<boolean>;
}> = ({
  isFa,
  authNotice,
  adminIdentity,
  authMethod,
  adminUsername,
  needsSetup,
  envOverrideActive,
  authBusy,
  clearError,
  clearAuthNotice,
  setSavedNotice,
  setupManualAdmin,
  updateManualCredentials,
}) => {
  const [secCurrentPassword, setSecCurrentPassword] = useState('');
  const [secUsername, setSecUsername] = useState(adminUsername ?? '');
  const [secNewPassword, setSecNewPassword] = useState('');
  const [secConfirmPassword, setSecConfirmPassword] = useState('');
  const [secShowPasswords, setSecShowPasswords] = useState(false);

  useEffect(() => {
    setSecUsername(adminUsername ?? '');
  }, [adminUsername]);

  const handleSecuritySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    clearAuthNotice();
    setSavedNotice(null);

    if (needsSetup) {
      if (!isValidUsername(secUsername)) {
        useSiteSettingsStore.setState({
          errorMessage: isFa
            ? 'نام کاربری باید بین ۳ تا ۳۲ کاراکتر مجاز باشد.'
            : 'Username must be 3–32 valid characters.',
        });
        return;
      }
      if (!evaluatePasswordStrength(secNewPassword, secUsername).isValid) {
        useSiteSettingsStore.setState({
          errorMessage: isFa
            ? 'رمز عبور باید تمام شرایط رمز قوی را رعایت کند.'
            : 'Password must satisfy all strong password requirements.',
        });
        return;
      }
      if (secNewPassword !== secConfirmPassword) {
        useSiteSettingsStore.setState({
          errorMessage: isFa
            ? 'رمز عبور و تکرار آن یکسان نیستند.'
            : 'Password and confirmation do not match.',
        });
        return;
      }
      const ok = await setupManualAdmin(secUsername, secNewPassword, isFa);
      if (ok) {
        setSecNewPassword('');
        setSecConfirmPassword('');
      }
      return;
    }

    if (secNewPassword) {
      if (!evaluatePasswordStrength(secNewPassword, secUsername).isValid) {
        useSiteSettingsStore.setState({
          errorMessage: isFa
            ? 'رمز عبور جدید باید تمام شرایط رمز قوی را رعایت کند.'
            : 'New password must satisfy all strong password requirements.',
        });
        return;
      }
      if (secNewPassword !== secConfirmPassword) {
        useSiteSettingsStore.setState({
          errorMessage: isFa
            ? 'رمز عبور جدید و تکرار آن یکسان نیستند.'
            : 'New password and confirmation do not match.',
        });
        return;
      }
    }

    const ok = await updateManualCredentials(
      secCurrentPassword,
      secUsername,
      secNewPassword,
      isFa
    );
    if (ok) {
      setSecCurrentPassword('');
      setSecNewPassword('');
      setSecConfirmPassword('');
    }
  };

  return (
    <div className="space-y-5">
      {authNotice && (
        <div className="flex items-start gap-2 border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>{authNotice}</span>
        </div>
      )}

      <div className="grid gap-3 border border-slate-800 bg-[#050914] p-4 sm:grid-cols-2">
        <div>
          <p className="text-[11px] text-slate-500">{isFa ? 'حساب فعال' : 'Active Identity'}</p>
          <p dir="ltr" className="mt-1 font-mono text-xs text-white">
            {adminIdentity ?? '—'}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-slate-500">
            {isFa ? 'روش ورود فعلی' : 'Sign-In Method'}
          </p>
          <p className="mt-1 text-xs font-medium text-cyan-500">
            {authMethod === 'manual'
              ? isFa
                ? 'نام کاربری و رمز عبور قوی'
                : 'Strong Username & Password'
              : isFa
                ? 'حساب گوگل (OAuth)'
                : 'Google Sign-In (OAuth)'}
          </p>
        </div>
      </div>

      <div className="border border-slate-800 bg-[#050914] p-4">
        <h3 className="text-xs font-bold text-white">
          {needsSetup
            ? isFa
              ? 'ایجاد نام کاربری و رمز عبور قوی برای ورود دستی'
              : 'Set Up Manual Strong Login Credentials'
            : isFa
              ? 'تغییر نام کاربری یا رمز عبور ورود دستی'
              : 'Change Manual Login Username or Password'}
        </h3>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
          {isFa
            ? 'ورود دستی مستقیماً روی سرور برنامه با رمزنگاری scrypt و محافظت در برابر حملات Brute-Force کار می‌کند و هیچ نیازی به فایربیس یا VPN ندارد.'
            : 'Manual login runs directly on your backend server with salted scrypt hashing and brute-force lockout protection—no Google/Firebase access required.'}
        </p>

        {envOverrideActive ? (
          <div className="mt-4 border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            {isFa
              ? 'متغیرهای محیطی ADMIN_USERNAME و ADMIN_PASSWORD روی سرور فعال هستند و اولویت دارند. برای تغییر نام کاربری یا رمز عبور، آن‌ها را از بخش Secrets سرور ویرایش کنید.'
              : 'Server environment variables ADMIN_USERNAME and ADMIN_PASSWORD are active and override database credentials. Update them in your server Secrets panel.'}
          </div>
        ) : (
          <form onSubmit={handleSecuritySubmit} className="mt-4 space-y-3">
            {!needsSetup && (
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-300">
                  {isFa ? 'رمز عبور فعلی (برای تأیید هویت)' : 'Current Password (required)'}
                </label>
                <div className="relative">
                  <input
                    aria-label={
                      isFa
                        ? 'رمز عبور فعلی برای تأیید هویت'
                        : 'Current password for identity verification'
                    }
                    type={secShowPasswords ? 'text' : 'password'}
                    dir="ltr"
                    required
                    autoComplete="current-password"
                    value={secCurrentPassword}
                    onChange={(e) => setSecCurrentPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className={`${INPUT_CLASS} pe-9`}
                  />
                  <button
                    type="button"
                    onClick={() => setSecShowPasswords((p) => !p)}
                    aria-label="Toggle password visibility"
                    className="absolute inset-y-0 end-0 flex items-center px-2.5 text-slate-400 hover:text-white"
                  >
                    {secShowPasswords ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                {isFa
                  ? 'نام کاربری ورود دستی (۳ تا ۳۲ کاراکتر)'
                  : 'Manual Login Username (3–32 chars)'}
              </label>
              <input
                aria-label={isFa ? 'نام کاربری ورود دستی' : 'Manual login username'}
                type="text"
                dir="ltr"
                required
                minLength={3}
                maxLength={32}
                autoComplete="username"
                value={secUsername}
                onChange={(e) => setSecUsername(e.target.value)}
                placeholder={isFa ? 'نام کاربری' : 'Enter username'}
                className={INPUT_CLASS}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-300">
                  {needsSetup
                    ? isFa
                      ? 'رمز عبور قوی'
                      : 'Strong Password'
                    : isFa
                      ? 'رمز عبور جدید (اختیاری)'
                      : 'New Strong Password (optional)'}
                </label>
                <input
                  aria-label={isFa ? 'رمز عبور جدید' : 'New password'}
                  type={secShowPasswords ? 'text' : 'password'}
                  dir="ltr"
                  required={needsSetup}
                  minLength={secNewPassword ? 12 : undefined}
                  autoComplete="new-password"
                  value={secNewPassword}
                  onChange={(e) => setSecNewPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-300">
                  {isFa ? 'تکرار رمز عبور جدید' : 'Confirm New Password'}
                </label>
                <input
                  aria-label={isFa ? 'تکرار رمز عبور جدید' : 'Confirm new password'}
                  type={secShowPasswords ? 'text' : 'password'}
                  dir="ltr"
                  required={Boolean(secNewPassword) || needsSetup}
                  autoComplete="new-password"
                  value={secConfirmPassword}
                  onChange={(e) => setSecConfirmPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            {(secNewPassword.length > 0 || needsSetup) && (
              <PasswordStrengthMeter
                password={secNewPassword}
                username={secUsername}
                isFa={isFa}
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-slate-500">
                {isFa
                  ? 'پس از ذخیره، تمام نشست‌های قدیمی به‌طور خودکار باطل می‌شوند.'
                  : 'Saving automatically revokes all previous sessions.'}
              </span>
              <button
                type="submit"
                disabled={authBusy}
                className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap bg-cyan-500 px-4 text-xs font-semibold text-[#02040a] transition-colors hover:bg-cyan-300 disabled:opacity-45"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>
                  {authBusy
                    ? isFa
                      ? 'در حال ذخیره...'
                      : 'Saving...'
                    : needsSetup
                      ? isFa
                        ? 'فعال‌سازی ورود دستی'
                        : 'Enable Manual Login'
                      : isFa
                        ? 'ذخیره تغییرات امنیتی'
                        : 'Update Credentials'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export const AdminBackupTab: React.FC<{
  isFa: boolean;
  saveBusy: boolean;
  cmsBusy: boolean;
  hasRemoteOverrides: boolean;
  cmsCount: number;
  confirmResetSettings: boolean;
  setConfirmResetSettings: React.Dispatch<React.SetStateAction<boolean>>;
  confirmResetCms: boolean;
  setConfirmResetCms: React.Dispatch<React.SetStateAction<boolean>>;
  onExportBackup: () => void;
  onImportFile: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  onResetSettings: () => Promise<boolean>;
  onResetCms: () => Promise<boolean>;
  setDraft: React.Dispatch<React.SetStateAction<SiteSettings>>;
  setSavedNotice: (notice: string | null) => void;
}> = ({
  isFa,
  saveBusy,
  cmsBusy,
  hasRemoteOverrides,
  cmsCount,
  confirmResetSettings,
  setConfirmResetSettings,
  confirmResetCms,
  setConfirmResetCms,
  onExportBackup,
  onImportFile,
  onResetSettings,
  onResetCms,
  setDraft,
  setSavedNotice,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="space-y-5">
      <div className="border border-slate-800 bg-[#050914] p-4">
        <h3 className="text-xs font-bold text-white">
          {isFa ? 'پشتیبان‌گیری و بازیابی کامل (JSON)' : 'Full Export & Import Backup (JSON)'}
        </h3>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
          {isFa
            ? 'تمام تنظیمات سایت و تمام محتوای اضافه‌شده یا ویرایش‌شده (پروژه‌ها، سوابق، بخش‌های سفارشی و...) را در یک فایل JSON دانلود یا بازیابی کنید.'
            : 'Export all Site Settings and every CMS override/custom item as a single JSON file, or restore a previous backup anytime.'}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex h-8 items-center gap-1.5 border border-cyan-500/50 bg-cyan-500/10 px-3 text-xs font-semibold text-cyan-500 hover:bg-cyan-500/20"
          >
            <Download className="h-3.5 w-3.5" />
            {isFa ? 'دانلود بکاپ کامل JSON' : 'Export JSON Backup'}
          </button>
          <button
            type="button"
            disabled={saveBusy || cmsBusy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-8 items-center gap-1.5 border border-slate-700 bg-[#090F1E] px-3 text-xs font-semibold text-slate-200 hover:border-[#10B981] hover:text-[#10B981] disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            {isFa ? 'بازیابی از فایل JSON' : 'Import JSON Backup'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={onImportFile}
            className="hidden"
          />
        </div>
      </div>

      <div className="space-y-3 border border-rose-500/30 bg-rose-500/5 p-4">
        <h3 className="text-xs font-bold text-rose-300">
          {isFa ? 'بازنشانی به حالت پیش‌فرض' : 'Reset to Factory Defaults'}
        </h3>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rose-500/20 pt-3">
          <span className="text-xs text-slate-300">
            {isFa
              ? 'بازنشانی تنظیمات کلی سایت (پروفایل، لینک‌ها، ظاهر)'
              : 'Reset Site Settings (Profile, Links, Theme)'}
          </span>
          {confirmResetSettings ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={saveBusy}
                onClick={async () => {
                  const ok = await onResetSettings();
                  setConfirmResetSettings(false);
                  if (ok) {
                    setDraft(DEFAULT_SITE_SETTINGS);
                    setSavedNotice(
                      isFa
                        ? 'تنظیمات سایت به حالت پیش‌فرض برگشت.'
                        : 'Site settings reset to defaults.'
                    );
                  }
                }}
                className="h-7 border border-rose-500 bg-rose-500/25 px-2.5 text-[11px] font-semibold text-rose-100"
              >
                {isFa ? 'تأیید بازنشانی' : 'Confirm Reset'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetSettings(false)}
                className="h-7 border border-slate-700 bg-[#090F1E] px-2 text-[11px] text-slate-300"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={!hasRemoteOverrides || saveBusy}
              onClick={() => setConfirmResetSettings(true)}
              className="inline-flex h-8 items-center gap-1.5 border border-rose-500/50 bg-[#090F1E] px-3 text-xs text-rose-300 hover:bg-rose-500/15 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {isFa ? 'بازنشانی تنظیمات' : 'Reset Settings'}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rose-500/20 pt-3">
          <span className="text-xs text-slate-300">
            {isFa
              ? `بازنشانی کل محتوای CMS (${cmsCount} تغییر ذخیره‌شده)`
              : `Reset all CMS Content (${cmsCount} saved items/overrides)`}
          </span>
          {confirmResetCms ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={cmsBusy}
                onClick={async () => {
                  const ok = await onResetCms();
                  setConfirmResetCms(false);
                  if (ok) {
                    setSavedNotice(
                      isFa
                        ? 'تمام تغییرات محتوا به پیش‌فرض بازنشانی شد.'
                        : 'All CMS items reset to built-in defaults.'
                    );
                  }
                }}
                className="h-7 border border-rose-500 bg-rose-500/25 px-2.5 text-[11px] font-semibold text-rose-100"
              >
                {isFa ? 'تأیید پاک‌سازی' : 'Confirm Clear All'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetCms(false)}
                className="h-7 border border-slate-700 bg-[#090F1E] px-2 text-[11px] text-slate-300"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={cmsCount === 0 || cmsBusy}
              onClick={() => setConfirmResetCms(true)}
              className="inline-flex h-8 items-center gap-1.5 border border-rose-500/50 bg-[#090F1E] px-3 text-xs text-rose-300 hover:bg-rose-500/15 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {isFa ? 'بازنشانی کل محتوا' : 'Reset All Content'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
