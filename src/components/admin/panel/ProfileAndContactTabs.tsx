import React from 'react';
import {
  SITE_SETTINGS_LIMITS,
  type SiteSettings,
} from '../../../store/useSiteSettingsStore';
import { AdminContactFormsControls } from '../AdminContactFormsControls';
import { AdminHeroExtendedControls } from '../AdminHeroNavControls';
import { INPUT_CLASS } from './adminTabConfig';

interface AdminDraftTabProps {
  draft: SiteSettings;
  updateField: <K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) => void;
  isFa: boolean;
}

export const AdminProfileTab: React.FC<AdminDraftTabProps> = ({
  draft,
  updateField,
  isFa,
}) => (
  <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-3">
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-300">
          {isFa ? 'نام (انگلیسی)' : 'Full Name (EN)'}
        </label>
        <input
          aria-label={isFa ? 'نام به انگلیسی' : 'Full name in English'}
          type="text"
          dir="ltr"
          maxLength={SITE_SETTINGS_LIMITS.nameEn.max}
          value={draft.nameEn}
          onChange={(e) => updateField('nameEn', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-300">
          {isFa ? 'نام (فارسی)' : 'Full Name (FA)'}
        </label>
        <input
          aria-label={isFa ? 'نام به فارسی' : 'Full name in Persian'}
          type="text"
          dir="rtl"
          maxLength={SITE_SETTINGS_LIMITS.nameFa.max}
          value={draft.nameFa}
          onChange={(e) => updateField('nameFa', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-300">
          {isFa ? 'نشان کوتاه لوگو (مثلاً PV)' : 'Brand Mark (e.g. PV)'}
        </label>
        <input
          aria-label={isFa ? 'نشان کوتاه برند' : 'Short brand mark'}
          type="text"
          dir="ltr"
          maxLength={SITE_SETTINGS_LIMITS.shortMark.max}
          value={draft.shortMark}
          onChange={(e) => updateField('shortMark', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
    </div>

    <div>
      <label className="mb-1 block text-xs font-medium text-slate-300">
        {isFa ? 'لینک عکس پروفایل' : 'Profile Portrait Image URL'}
      </label>
      <div className="flex items-center gap-2.5">
        <input
          aria-label={isFa ? 'نشانی تصویر پروفایل' : 'Profile portrait image URL'}
          type="text"
          dir="ltr"
          maxLength={SITE_SETTINGS_LIMITS.profileImageUrl.max}
          value={draft.profileImageUrl}
          onChange={(e) => updateField('profileImageUrl', e.target.value)}
          className={INPUT_CLASS}
        />
        {draft.profileImageUrl.trim() && (
          <img
            src={draft.profileImageUrl}
            alt=""
            className="h-9 w-9 shrink-0 border border-slate-700 object-cover"
          />
        )}
      </div>
    </div>

    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-300">
          {isFa ? 'عنوان تخصصی (انگلیسی)' : 'Headline (EN)'}
        </label>
        <input
          aria-label={isFa ? 'عنوان تخصصی به انگلیسی' : 'Professional headline in English'}
          type="text"
          dir="ltr"
          maxLength={SITE_SETTINGS_LIMITS.headlineEn.max}
          value={draft.headlineEn}
          onChange={(e) => updateField('headlineEn', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-300">
          {isFa ? 'عنوان تخصصی (فارسی)' : 'Headline (FA)'}
        </label>
        <input
          aria-label={isFa ? 'عنوان تخصصی به فارسی' : 'Professional headline in Persian'}
          type="text"
          dir="rtl"
          maxLength={SITE_SETTINGS_LIMITS.headlineFa.max}
          value={draft.headlineFa}
          onChange={(e) => updateField('headlineFa', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
    </div>

    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <div className="mb-1 flex items-center justify-between gap-2">
          <label className="block text-xs font-medium text-slate-300">
            {isFa ? 'بیوگرافی (انگلیسی)' : 'Summary / Bio (EN)'}
          </label>
          <span className="font-mono text-[10px] tabular-nums text-slate-500">
            {draft.summaryEn.length}/{SITE_SETTINGS_LIMITS.summaryEn.max}
          </span>
        </div>
        <textarea
          aria-label={isFa ? 'زندگی‌نامه یا خلاصه به انگلیسی' : 'Biography or summary in English'}
          rows={4}
          dir="ltr"
          maxLength={SITE_SETTINGS_LIMITS.summaryEn.max}
          value={draft.summaryEn}
          onChange={(e) => updateField('summaryEn', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
      <div>
        <div className="mb-1 flex items-center justify-between gap-2">
          <label className="block text-xs font-medium text-slate-300">
            {isFa ? 'بیوگرافی (فارسی)' : 'Summary / Bio (FA)'}
          </label>
          <span className="font-mono text-[10px] tabular-nums text-slate-500">
            {draft.summaryFa.length}/{SITE_SETTINGS_LIMITS.summaryFa.max}
          </span>
        </div>
        <textarea
          aria-label={isFa ? 'زندگی‌نامه یا خلاصه به فارسی' : 'Biography or summary in Persian'}
          rows={4}
          dir="rtl"
          maxLength={SITE_SETTINGS_LIMITS.summaryFa.max}
          value={draft.summaryFa}
          onChange={(e) => updateField('summaryFa', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
    </div>

    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-300">
          {isFa ? 'موقعیت مکانی (انگلیسی)' : 'Location (EN)'}
        </label>
        <input
          aria-label={isFa ? 'موقعیت مکانی به انگلیسی' : 'Location in English'}
          type="text"
          dir="ltr"
          maxLength={SITE_SETTINGS_LIMITS.locationEn.max}
          value={draft.locationEn}
          onChange={(e) => updateField('locationEn', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-300">
          {isFa ? 'موقعیت مکانی (فارسی)' : 'Location (FA)'}
        </label>
        <input
          aria-label={isFa ? 'موقعیت مکانی به فارسی' : 'Location in Persian'}
          type="text"
          dir="rtl"
          maxLength={SITE_SETTINGS_LIMITS.locationFa.max}
          value={draft.locationFa}
          onChange={(e) => updateField('locationFa', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
    </div>

    <div className="border-t border-slate-800 pt-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-semibold text-white">
          {isFa ? 'نمایش نوار اعلان (Announcement Banner)' : 'Show Announcement Banner'}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={draft.showAnnouncement}
          onClick={() => updateField('showAnnouncement', !draft.showAnnouncement)}
          className="inline-flex items-center gap-2 text-xs"
        >
          <span
            className={`text-[11px] font-medium ${
              draft.showAnnouncement ? 'text-emerald-400' : 'text-slate-500'
            }`}
          >
            {draft.showAnnouncement ? (isFa ? 'فعال' : 'On') : isFa ? 'مخفی' : 'Off'}
          </span>
          <span
            dir="ltr"
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
              draft.showAnnouncement
                ? 'border-emerald-400/60 bg-emerald-500/25'
                : 'border-slate-700 bg-slate-800'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                draft.showAnnouncement
                  ? 'translate-x-4 bg-emerald-400'
                  : 'translate-x-0.5 bg-slate-400'
              }`}
            />
          </span>
        </button>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <input
          aria-label={isFa ? 'متن نوار اعلان به انگلیسی' : 'Announcement banner text in English'}
          type="text"
          dir="ltr"
          maxLength={SITE_SETTINGS_LIMITS.announcementEn.max}
          value={draft.announcementEn}
          onChange={(e) => updateField('announcementEn', e.target.value)}
          placeholder="Announcement (English)"
          className={INPUT_CLASS}
        />
        <input
          aria-label={isFa ? 'متن نوار اعلان به فارسی' : 'Announcement banner text in Persian'}
          type="text"
          dir="rtl"
          maxLength={SITE_SETTINGS_LIMITS.announcementFa.max}
          value={draft.announcementFa}
          onChange={(e) => updateField('announcementFa', e.target.value)}
          placeholder="متن نوار اعلان (فارسی)"
          className={INPUT_CLASS}
        />
      </div>
    </div>

    <div className="border-t border-slate-800 pt-4">
      <p className="mb-2 text-xs font-semibold text-white">
        {isFa ? 'متن کپی‌رایت فوتر' : 'Footer Copyright Text'}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <input
          aria-label={isFa ? 'متن حق نشر پابرگ به انگلیسی' : 'Footer copyright text in English'}
          type="text"
          dir="ltr"
          maxLength={SITE_SETTINGS_LIMITS.footerCopyrightEn.max}
          value={draft.footerCopyrightEn}
          onChange={(e) => updateField('footerCopyrightEn', e.target.value)}
          className={INPUT_CLASS}
        />
        <input
          aria-label={isFa ? 'متن حق نشر پابرگ به فارسی' : 'Footer copyright text in Persian'}
          type="text"
          dir="rtl"
          maxLength={SITE_SETTINGS_LIMITS.footerCopyrightFa.max}
          value={draft.footerCopyrightFa}
          onChange={(e) => updateField('footerCopyrightFa', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
    </div>

    <AdminHeroExtendedControls draft={draft} updateField={updateField} isFa={isFa} />
  </div>
);

export const AdminContactTab: React.FC<AdminDraftTabProps> = ({
  draft,
  updateField,
  isFa,
}) => (
  <div className="space-y-5">
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-300">
          {isFa ? 'ایمیل مستقیم' : 'Email Address'}
        </label>
        <input
          aria-label={isFa ? 'نشانی ایمیل' : 'Email address'}
          type="email"
          dir="ltr"
          maxLength={SITE_SETTINGS_LIMITS.email.max}
          value={draft.email}
          onChange={(e) => updateField('email', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-300">
          {isFa ? 'لینک فایل رزومه (PDF)' : 'Resume PDF URL'}
        </label>
        <input
          aria-label={isFa ? 'نشانی فایل رزومه' : 'Resume file URL'}
          type="text"
          dir="ltr"
          maxLength={SITE_SETTINGS_LIMITS.cvUrl.max}
          value={draft.cvUrl}
          onChange={(e) => updateField('cvUrl', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-300">
          {isFa ? 'شماره تماس (فرمت tel:)' : 'Phone (tel: URI)'}
        </label>
        <input
          aria-label={isFa ? 'شماره تماس' : 'Phone number'}
          type="text"
          dir="ltr"
          maxLength={SITE_SETTINGS_LIMITS.phone.max}
          value={draft.phone}
          onChange={(e) => updateField('phone', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-300">
          {isFa ? 'نمایش شماره تماس' : 'Phone Display'}
        </label>
        <input
          aria-label={isFa ? 'متن نمایشی شماره تماس' : 'Phone display text'}
          type="text"
          dir="ltr"
          maxLength={SITE_SETTINGS_LIMITS.phoneDisplay.max}
          value={draft.phoneDisplay}
          onChange={(e) => updateField('phoneDisplay', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-300">
          {isFa ? 'لینک تلگرام' : 'Telegram URL'}
        </label>
        <input
          aria-label={isFa ? 'نشانی تلگرام' : 'Telegram URL'}
          type="url"
          dir="ltr"
          maxLength={SITE_SETTINGS_LIMITS.telegram.max}
          value={draft.telegram}
          onChange={(e) => updateField('telegram', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-300">
          {isFa ? 'آیدی نمایشی تلگرام' : 'Telegram Handle'}
        </label>
        <input
          aria-label={isFa ? 'نام نمایشی تلگرام' : 'Telegram handle'}
          type="text"
          dir="ltr"
          maxLength={SITE_SETTINGS_LIMITS.telegramDisplay.max}
          value={draft.telegramDisplay}
          onChange={(e) => updateField('telegramDisplay', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-300">
          {isFa ? 'لینک اینستاگرام' : 'Instagram URL'}
        </label>
        <input
          aria-label={isFa ? 'نشانی اینستاگرام' : 'Instagram URL'}
          type="url"
          dir="ltr"
          maxLength={SITE_SETTINGS_LIMITS.instagram.max}
          value={draft.instagram}
          onChange={(e) => updateField('instagram', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-300">
          {isFa ? 'آیدی نمایشی اینستاگرام' : 'Instagram Handle'}
        </label>
        <input
          aria-label={isFa ? 'نام نمایشی اینستاگرام' : 'Instagram handle'}
          type="text"
          dir="ltr"
          maxLength={SITE_SETTINGS_LIMITS.instagramDisplay.max}
          value={draft.instagramDisplay}
          onChange={(e) => updateField('instagramDisplay', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-300">
          {isFa ? 'لینک لینکدین' : 'LinkedIn URL'}
        </label>
        <input
          aria-label={isFa ? 'نشانی لینکدین' : 'LinkedIn URL'}
          type="url"
          dir="ltr"
          maxLength={SITE_SETTINGS_LIMITS.linkedin.max}
          value={draft.linkedin}
          onChange={(e) => updateField('linkedin', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-300">
          {isFa ? 'وب‌سایت شخصی' : 'Website URL'}
        </label>
        <input
          aria-label={isFa ? 'نشانی وب‌سایت شخصی' : 'Personal website URL'}
          type="url"
          dir="ltr"
          maxLength={SITE_SETTINGS_LIMITS.website.max}
          value={draft.website}
          onChange={(e) => updateField('website', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-300">
          {isFa ? 'لینک گیت‌هاب' : 'GitHub URL'}
        </label>
        <input
          aria-label={isFa ? 'نشانی گیت‌هاب' : 'GitHub URL'}
          type="url"
          dir="ltr"
          maxLength={SITE_SETTINGS_LIMITS.github.max}
          value={draft.github}
          onChange={(e) => updateField('github', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-300">
          {isFa ? 'متن نمایشی گیت‌هاب' : 'GitHub Display'}
        </label>
        <input
          aria-label={isFa ? 'متن نمایشی گیت‌هاب' : 'GitHub display text'}
          type="text"
          dir="ltr"
          maxLength={SITE_SETTINGS_LIMITS.githubDisplay.max}
          value={draft.githubDisplay}
          onChange={(e) => updateField('githubDisplay', e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
    </div>

    <AdminContactFormsControls draft={draft} updateField={updateField} isFa={isFa} />
  </div>
);
