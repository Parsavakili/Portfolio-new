import React from 'react';
import { AlertTriangle } from 'lucide-react';
import {
  SITE_SETTINGS_LIMITS,
  type SiteSettings,
} from '../../store/useSiteSettingsStore';
import {
  ADMIN_INPUT_CLASS,
  AdminCard,
  AdminToggleRow,
} from './AdminControlPrimitives';

type UpdateFieldFn = <K extends keyof SiteSettings>(
  key: K,
  value: SiteSettings[K]
) => void;

interface AdminSeoMaintenanceControlsProps {
  draft: SiteSettings;
  updateField: UpdateFieldFn;
  isFa: boolean;
}

export const AdminSeoMaintenanceControls: React.FC<AdminSeoMaintenanceControlsProps> = ({
  draft,
  updateField,
  isFa,
}) => (
  <div className="space-y-4">
    {/* Maintenance Mode Gate */}
    <AdminCard
      tone="amber"
      title={isFa ? 'حالت تعمیرات و بروزرسانی (Maintenance Mode)' : 'Maintenance Mode Gate'}
      description={
        isFa
          ? 'هنگام فعال بودن، بازدیدکنندگان عمومی صفحه اطلاع‌رسانی تعمیرات را می‌بینند؛ اما شما به‌عنوان مدیر همیشه به سایت و پنل مدیریت دسترسی کامل دارید.'
          : 'When enabled, public visitors see a maintenance screen while signed-in admins keep full access (with an Admin Sign-In button always available).'
      }
    >
      <div className="space-y-3">
        <AdminToggleRow
          isFa={isFa}
          danger
          testId="admin-toggle-maintenanceMode"
          label={isFa ? 'فعال‌سازی حالت تعمیرات برای بازدیدکنندگان' : 'Enable Public Maintenance Mode'}
          checked={draft.maintenanceMode}
          onChange={(v) => updateField('maintenanceMode', v)}
        />

        {draft.maintenanceMode && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>
              {isFa
                ? 'حالت تعمیرات هم‌اکنون فعال است و بازدیدکنندگان عادی پیام زیر را می‌بینند.'
                : 'Maintenance mode is currently LIVE for public visitors.'}
            </span>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="admin-seo-maintenanceTitleEn" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'عنوان صفحه تعمیرات (انگلیسی)' : 'Maintenance Title (EN)'}
            </label>
            <input
              id="admin-seo-maintenanceTitleEn"
              type="text"
              dir="ltr"
              maxLength={SITE_SETTINGS_LIMITS.maintenanceTitleEn.max}
              value={draft.maintenanceTitleEn}
              onChange={(e) => updateField('maintenanceTitleEn', e.target.value)}
              placeholder="Site Under Scheduled Maintenance"
              className={ADMIN_INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="admin-seo-maintenanceTitleFa" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'عنوان صفحه تعمیرات (فارسی)' : 'Maintenance Title (FA)'}
            </label>
            <input
              id="admin-seo-maintenanceTitleFa"
              type="text"
              dir="rtl"
              maxLength={SITE_SETTINGS_LIMITS.maintenanceTitleFa.max}
              value={draft.maintenanceTitleFa}
              onChange={(e) => updateField('maintenanceTitleFa', e.target.value)}
              placeholder="سایت در حال بروزرسانی است"
              className={ADMIN_INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="admin-seo-maintenanceMessageEn" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'پیام توضیحی تعمیرات (انگلیسی)' : 'Maintenance Message (EN)'}
            </label>
            <textarea
              id="admin-seo-maintenanceMessageEn"
              rows={2}
              dir="ltr"
              maxLength={SITE_SETTINGS_LIMITS.maintenanceMessageEn.max}
              value={draft.maintenanceMessageEn}
              onChange={(e) => updateField('maintenanceMessageEn', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="admin-seo-maintenanceMessageFa" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'پیام توضیحی تعمیرات (فارسی)' : 'Maintenance Message (FA)'}
            </label>
            <textarea
              id="admin-seo-maintenanceMessageFa"
              rows={2}
              dir="rtl"
              maxLength={SITE_SETTINGS_LIMITS.maintenanceMessageFa.max}
              value={draft.maintenanceMessageFa}
              onChange={(e) => updateField('maintenanceMessageFa', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
        </div>
      </div>
    </AdminCard>

    {/* Extended SEO, Keywords, OG Image & Indexing */}
    <AdminCard
      title={isFa ? 'تنظیمات پیشرفته سئو و اشتراک‌گذاری' : 'Advanced SEO, OpenGraph & Indexing'}
    >
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="admin-seo-metaKeywordsEn" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'کلمات کلیدی متا (انگلیسی)' : 'Meta Keywords (EN)'}
            </label>
            <input
              id="admin-seo-metaKeywordsEn"
              type="text"
              dir="ltr"
              placeholder="STM32, PCB Design, Robotics, Embedded Systems"
              maxLength={SITE_SETTINGS_LIMITS.metaKeywordsEn.max}
              value={draft.metaKeywordsEn}
              onChange={(e) => updateField('metaKeywordsEn', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="admin-seo-metaKeywordsFa" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'کلمات کلیدی متا (فارسی)' : 'Meta Keywords (FA)'}
            </label>
            <input
              id="admin-seo-metaKeywordsFa"
              type="text"
              dir="rtl"
              placeholder="طراحی برد، سیستم نهفته، رباتیک، الکترونیک"
              maxLength={SITE_SETTINGS_LIMITS.metaKeywordsFa.max}
              value={draft.metaKeywordsFa}
              onChange={(e) => updateField('metaKeywordsFa', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <label htmlFor="admin-seo-ogImageUrl" className="mb-1 block text-[11px] font-medium text-slate-300">
            {isFa ? 'آدرس تصویر پیش‌نمایش شبکه‌های اجتماعی (OG Image URL)' : 'Social Share Preview Image (og:image URL)'}
          </label>
          <input
            id="admin-seo-ogImageUrl"
            type="text"
            dir="ltr"
            placeholder="https://... or /images/og-cover.png"
            maxLength={SITE_SETTINGS_LIMITS.ogImageUrl.max}
            value={draft.ogImageUrl}
            onChange={(e) => updateField('ogImageUrl', e.target.value)}
            className={ADMIN_INPUT_CLASS}
          />
        </div>

        <AdminToggleRow
          isFa={isFa}
          label={isFa ? 'جلوگیری از ایندکس شدن در موتورهای جستجو (noindex)' : 'Discourage Search Engine Indexing (robots noindex)'}
          hint={
            isFa
              ? 'فقط در صورتی روشن کنید که نمی‌خواهید سایت فعلاً در نتایج گوگل نمایش داده شود.'
              : 'Enable only while keeping the site private or staging.'
          }
          checked={draft.robotsNoIndex}
          onChange={(v) => updateField('robotsNoIndex', v)}
        />
      </div>
    </AdminCard>
  </div>
);
