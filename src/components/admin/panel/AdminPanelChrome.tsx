import React from 'react';
import { AlertCircle, Check, LogOut, RotateCcw, Save, X } from 'lucide-react';
import { AdminAuthGate } from '../../AdminAuthGate';
import {
  TAB_SETTINGS_KEYS,
  type AdminTab,
  type AdminTabGroup,
  type AdminTabItem,
} from './adminTabConfig';

export interface AdjustmentNote {
  field: string;
  note: string;
}

export const AdminSignInModal: React.FC<{
  signInDialogRef: React.RefObject<HTMLDivElement | null>;
  isFa: boolean;
  isRtl: boolean;
  authReady: boolean;
  authChecking?: boolean;
  errorMessage: string | null;
  onClearError: () => void;
  onClose: () => void;
}> = React.memo(({
  signInDialogRef,
  isFa,
  isRtl,
  authReady,
  authChecking = false,
  errorMessage,
  onClearError,
  onClose,
}) => (
  <div
    ref={signInDialogRef}
    tabIndex={-1}
    role="dialog"
    aria-modal="true"
    aria-label={isFa ? 'ورود' : 'Sign In'}
    data-allow-scroll="true"
    dir={isRtl ? 'rtl' : 'ltr'}
    onClick={onClose}
    className="pwa-modal-safe-y fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-black/75 px-4 backdrop-blur-sm"
  >
    <div
      onClick={(e) => e.stopPropagation()}
      className="lg-panel-readable relative w-full max-w-md overflow-hidden rounded-3xl text-slate-100"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label={isFa ? 'بستن' : 'Close'}
        className="lg-item absolute end-3.5 top-3.5 z-10 inline-flex h-8 w-8 items-center justify-center"
      >
        <X className="h-4 w-4" />
      </button>

      {errorMessage && (
        <div className="flex items-center justify-between gap-3 border-b border-rose-500/35 bg-rose-500/10 px-4 py-2.5 pe-14 text-xs text-rose-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={onClearError}
            className="text-rose-300 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {!authReady || authChecking ? (
        <div className="flex items-center justify-center p-12 text-xs text-slate-400">
          {isFa ? 'در حال بررسی نشست...' : 'Checking session...'}
        </div>
      ) : (
        <AdminAuthGate isFa={isFa} />
      )}
    </div>
  </div>
));

export const AdminPanelHeader: React.FC<{
  isFa: boolean;
  activeGroupMeta: AdminTabGroup;
  activeTabMeta: AdminTabItem;
  hasUnsavedChanges: boolean;
  adminIdentity: string | null;
  authMethod: string | null;
  authBusy: boolean;
  errorMessage: string | null;
  onSignOut: () => void;
  onRequestClose: () => void;
  onClearError: () => void;
}> = React.memo(({
  isFa,
  activeGroupMeta,
  activeTabMeta,
  hasUnsavedChanges,
  adminIdentity,
  authMethod,
  authBusy,
  errorMessage,
  onSignOut,
  onRequestClose,
  onClearError,
}) => (
  <>
    <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/12 bg-white/[0.03] px-3 py-2.5 sm:gap-3 sm:px-4">
      <div className="flex min-w-0 items-center gap-1.5 text-xs sm:gap-2">
        <span className="typo-hud shrink-0 font-mono text-[11px] font-bold tracking-wide text-cyan-300">
          {isFa ? 'پنل مدیریت' : 'ADMIN CONSOLE'}
        </span>
        <span className="text-white/30" aria-hidden="true">
          /
        </span>
        <span className="typo-ui hidden truncate text-slate-300/80 sm:inline">
          {activeGroupMeta.title}
        </span>
        <span className="hidden text-white/30 sm:inline" aria-hidden="true">
          /
        </span>
        <span className="typo-heading truncate font-semibold text-white">{activeTabMeta.label}</span>
        {hasUnsavedChanges && (
          <span className="typo-hud hidden shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 text-[10px] font-medium text-amber-200 md:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            {isFa ? 'ذخیره‌نشده' : 'Unsaved'}
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        {adminIdentity && (
          <div className="lg-tile flex items-center gap-2 rounded-full px-2.5 py-1 text-[11px] sm:px-3">
            <span
              dir="ltr"
              className="typo-code hidden max-w-[140px] truncate font-mono text-slate-200 sm:inline"
            >
              {adminIdentity}
            </span>
            <span className="hidden text-white/30 sm:inline" aria-hidden="true">
              ·
            </span>
            <span className="hidden whitespace-nowrap text-slate-300/80 sm:inline">
              {authMethod === 'manual'
                ? isFa
                  ? 'ورود دستی'
                  : 'Manual'
                : isFa
                  ? 'گوگل'
                  : 'Google'}
            </span>
            <button
              type="button"
              disabled={authBusy}
              onClick={onSignOut}
              className="inline-flex items-center gap-1 whitespace-nowrap text-rose-300 hover:text-rose-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{isFa ? 'خروج' : 'Sign out'}</span>
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={onRequestClose}
          aria-label={isFa ? 'بستن' : 'Close'}
          className="lg-item inline-flex h-9 w-9 shrink-0 items-center justify-center sm:h-8 sm:w-8"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </header>

    {errorMessage && (
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
        <div className="flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorMessage}</span>
        </div>
        <button
          type="button"
          onClick={onClearError}
          aria-label={isFa ? 'بستن پیام خطا' : 'Dismiss error'}
          className="text-rose-300 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    )}
  </>
));

export const AdminStatusBanners: React.FC<{
  isFa: boolean;
  savedNotice: string | null;
  onDismissSavedNotice: () => void;
  draftChanges: AdjustmentNote[];
  showAdjustmentsBanner: boolean;
  lastAdjustments: AdjustmentNote[];
  onDismissAdjustments: () => void;
}> = React.memo(({
  isFa,
  savedNotice,
  onDismissSavedNotice,
  draftChanges,
  showAdjustmentsBanner,
  lastAdjustments,
  onDismissAdjustments,
}) => (
  <>
    {savedNotice && (
      <div
        role="status"
        className="mb-4 flex items-center justify-between gap-2 border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300"
      >
        <span className="flex items-center gap-2">
          <Check className="h-4 w-4 shrink-0" />
          <span>{savedNotice}</span>
        </span>
        <button
          type="button"
          onClick={onDismissSavedNotice}
          aria-label={isFa ? 'بستن پیام' : 'Dismiss notice'}
          className="text-emerald-300/70 hover:text-emerald-200"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    )}

    {draftChanges.length > 0 && (
      <div className="mb-4 border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
        <p className="mb-1 font-semibold">
          {isFa
            ? 'این مقادیر هنگام ذخیره برای معتبر ماندن تنظیم می‌شوند:'
            : 'These values will be normalized when you save:'}
        </p>
        <ul className="space-y-0.5">
          {draftChanges.slice(0, 6).map((adj) => (
            <li key={adj.field} className="typo-code font-mono text-[11px]">
              {adj.field}: {adj.note}
            </li>
          ))}
        </ul>
      </div>
    )}

    {showAdjustmentsBanner && (
      <div className="mb-4 flex items-start justify-between gap-3 border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
        <div>
          <p className="mb-1 font-semibold">
            {isFa
              ? 'این مقادیر برای معتبر ماندن تنظیمات اصلاح شدند:'
              : 'These values were adjusted so the settings stay valid:'}
          </p>
          <ul className="space-y-0.5">
            {lastAdjustments.map((adj) => (
              <li key={adj.field} className="typo-code font-mono text-[11px]">
                {adj.field}: {adj.note}
              </li>
            ))}
          </ul>
        </div>
        <button
          type="button"
          onClick={onDismissAdjustments}
          aria-label={isFa ? 'بستن هشدار' : 'Dismiss notice'}
          className="shrink-0 text-amber-300/80 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    )}
  </>
));

export const AdminStickyFooter: React.FC<{
  isFa: boolean;
  tab: AdminTab;
  hasUnsavedChanges: boolean;
  lastSavedAt: string | null;
  saveBusy: boolean;
  onResetTab: () => void;
  onDiscard: () => void;
  onSave: () => void;
}> = React.memo(({
  isFa,
  tab,
  hasUnsavedChanges,
  lastSavedAt,
  saveBusy,
  onResetTab,
  onDiscard,
  onSave,
}) => (
  <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/12 bg-white/[0.03] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:py-3">
    <div className="text-[11px] text-slate-300/85">
      {hasUnsavedChanges
        ? isFa
          ? 'تغییرات ذخیره‌نشده دارید.'
          : 'You have unsaved changes.'
        : lastSavedAt
          ? isFa
            ? 'آخرین ذخیره هماهنگ است.'
            : 'All settings synced with database.'
          : isFa
            ? 'در حال استفاده از تنظیمات پیش‌فرض.'
            : 'Using default settings.'}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      {TAB_SETTINGS_KEYS[tab] && (
        <button
          type="button"
          data-testid="admin-reset-tab"
          disabled={saveBusy}
          onClick={onResetTab}
          className="lg-btn inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs text-slate-300 hover:text-white sm:h-8"
        >
          <RotateCcw className="h-3 w-3" />
          <span>{isFa ? 'بازنشانی این تب' : 'Reset Tab'}</span>
        </button>
      )}
      {hasUnsavedChanges && (
        <button
          type="button"
          onClick={onDiscard}
          className="lg-btn h-10 rounded-xl px-3 text-xs sm:h-8"
        >
          {isFa ? 'لغو تغییرات' : 'Discard'}
        </button>
      )}
      <button
        type="button"
        disabled={saveBusy || !hasUnsavedChanges}
        onClick={onSave}
        className="lg-btn--prominent inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-xs font-semibold sm:h-8"
      >
        <Save className="h-3.5 w-3.5" />
        {saveBusy
          ? isFa
            ? 'در حال ذخیره...'
            : 'Saving...'
          : isFa
            ? 'ذخیره تنظیمات سایت'
            : 'Save Site Settings'}
      </button>
    </div>
  </footer>
));

export const AdminUnsavedCloseDialog: React.FC<{
  confirmCloseDialogRef: React.RefObject<HTMLDivElement | null>;
  isFa: boolean;
  saveBusy: boolean;
  onKeepEditing: () => void;
  onDiscardAndClose: () => void;
  onSaveAndClose: () => void;
}> = React.memo(({
  confirmCloseDialogRef,
  isFa,
  saveBusy,
  onKeepEditing,
  onDiscardAndClose,
  onSaveAndClose,
}) => (
  <div
    ref={confirmCloseDialogRef}
    tabIndex={-1}
    role="alertdialog"
    aria-modal="true"
    aria-label={isFa ? 'تغییرات ذخیره‌نشده' : 'Unsaved Changes'}
    onClick={onKeepEditing}
    className="absolute inset-0 z-20 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
  >
    <div
      onClick={(e) => e.stopPropagation()}
      className="lg-panel-readable w-full max-w-md rounded-2xl p-5 text-slate-100"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
        <div>
          <h3 className="typo-heading text-sm font-bold text-white">
            {isFa ? 'تغییرات ذخیره‌نشده دارید' : 'You have unsaved changes'}
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-200/90">
            {isFa
              ? 'قبل از بستن پنل مدیریت، تغییرات ویرایش‌شده را ذخیره کنید یا بدون ذخیره ببندید.'
              : 'Choose whether to save your pending edits before closing the admin console or discard them.'}
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={onKeepEditing}
          className="lg-btn h-8 rounded-xl px-3 text-xs font-medium"
        >
          {isFa ? 'ادامه ویرایش' : 'Keep Editing'}
        </button>
        <button
          type="button"
          onClick={onDiscardAndClose}
          className="lg-btn h-8 rounded-xl px-3 text-xs font-semibold text-rose-300 ring-1 ring-rose-400/40"
        >
          {isFa ? 'بستن بدون ذخیره' : 'Discard & Close'}
        </button>
        <button
          type="button"
          disabled={saveBusy}
          onClick={onSaveAndClose}
          className="lg-btn--prominent inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-xs font-semibold"
        >
          <Save className="h-3.5 w-3.5" />
          <span>
            {saveBusy
              ? isFa
                ? 'در حال ذخیره...'
                : 'Saving...'
              : isFa
                ? 'ذخیره و بستن'
                : 'Save & Close'}
          </span>
        </button>
      </div>
    </div>
  </div>
));
