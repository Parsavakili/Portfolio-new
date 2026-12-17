import React from 'react';
import { LayoutGrid } from 'lucide-react';
import {
  SITE_SETTINGS_LIMITS,
  type SiteSettings,
} from '../../store/useSiteSettingsStore';
import {
  ADMIN_INPUT_CLASS,
  AdminCard,
  AdminSegmentedChoice,
  AdminToggleRow,
} from './AdminControlPrimitives';

type UpdateFieldFn = <K extends keyof SiteSettings>(
  key: K,
  value: SiteSettings[K]
) => void;

const SECTION_LAYOUT_PRESETS: Array<{
  id: string;
  labelEn: string;
  labelFa: string;
  patch: Partial<SiteSettings>;
}> = [
  {
    id: 'full-showcase',
    labelEn: 'Show Everything',
    labelFa: 'نمایش تمام بخش‌ها',
    patch: {
      showProjects: true,
      showShop: true,
      showExperience: true,
      showWorkshops: true,
      showSkillsEdu: true,
      showCertifications: true,
      showTestimonials: true,
      showGuestbook: true,
      showCustomSections: true,
      showContact: true,
    },
  },
  {
    id: 'minimal-cv',
    labelEn: 'Focused Resume',
    labelFa: 'رزومه متمرکز و خلاصه',
    patch: {
      showProjects: true,
      showShop: false,
      showExperience: true,
      showWorkshops: false,
      showSkillsEdu: true,
      showCertifications: true,
      showTestimonials: false,
      showGuestbook: false,
      showCustomSections: false,
      showContact: true,
    },
  },
  {
    id: 'hardware-store-focus',
    labelEn: 'Projects + Store',
    labelFa: 'تمرکز روی پروژه‌ها و فروشگاه',
    patch: {
      showProjects: true,
      showShop: true,
      showExperience: true,
      showWorkshops: true,
      showSkillsEdu: false,
      showCertifications: false,
      showTestimonials: true,
      showGuestbook: false,
      showCustomSections: true,
      showContact: true,
    },
  },
];

interface AdminProjectsLayoutControlsProps {
  draft: SiteSettings;
  updateField: UpdateFieldFn;
  onApplyPreset: (patch: Partial<SiteSettings>, label: string) => void;
  isFa: boolean;
}

export const AdminProjectsLayoutControls: React.FC<AdminProjectsLayoutControlsProps> = ({
  draft,
  updateField,
  onApplyPreset,
  isFa,
}) => (
  <div className="space-y-4">
    {/* 1-Click Section Visibility Presets */}
    <AdminCard
      tone="cyan"
      title={isFa ? 'پریست‌های سریع نمایش بخش‌ها' : 'Quick Section Visibility Presets'}
      description={
        isFa
          ? 'مجموعه بخش‌های نمایشی سایت را با یک کلیک بین حالت کامل، رزومه خلاصه یا تمرکز فروشگاهی تغییر دهید.'
          : 'Switch all section visibility flags at once with a single click.'
      }
    >
      <div className="grid gap-2 sm:grid-cols-3">
        {SECTION_LAYOUT_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() =>
              onApplyPreset(preset.patch, isFa ? preset.labelFa : preset.labelEn)
            }
            className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2.5 text-start text-xs font-semibold text-slate-200 transition-all hover:border-cyan-400/60 hover:text-white"
          >
            <LayoutGrid className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
            <span>{isFa ? preset.labelFa : preset.labelEn}</span>
          </button>
        ))}
      </div>
    </AdminCard>

    {/* Projects Showcase Layout Controls */}
    <AdminCard
      title={isFa ? 'چیدمان و جزئیات کارت‌های پروژه' : 'Projects Grid & Card Layout'}
      description={
        isFa
          ? 'تعداد ستون‌ها، دسته‌بندی پیش‌فرض و اطلاعات نمایشی روی کارت‌های پروژه را تنظیم کنید.'
          : 'Customize grid columns, default filter tab, highlights, and tech stack tags on project cards.'
      }
    >
      <div className="space-y-4">
        <AdminSegmentedChoice
          label={isFa ? 'تعداد ستون در دسکتاپ' : 'Desktop Grid Columns'}
          value={draft.projectsGridColumns}
          columns={2}
          testIdPrefix="projects-cols"
          onChange={(v) => updateField('projectsGridColumns', v)}
          options={[
            { value: 2, label: isFa ? '۲ ستونه (نمایش بزرگ)' : '2 Columns (Editorial)' },
            { value: 3, label: isFa ? '۳ ستونه (تراکم بیشتر)' : '3 Columns (Compact Grid)' },
          ]}
        />

        <div>
          <label htmlFor="admin-projects-projectsDefaultCategory" className="mb-1 block text-[11px] font-medium text-slate-300">
            {isFa ? 'دسته‌بندی پیش‌فرض هنگام باز شدن سایت' : 'Default Active Category'}
          </label>
          <select
            id="admin-projects-projectsDefaultCategory"
            value={draft.projectsDefaultCategory}
            onChange={(e) =>
              updateField('projectsDefaultCategory', e.target.value)
            }
            className="lg-select w-full py-2 text-xs"
          >
            <option value="All">
              {isFa ? 'همه پروژه‌ها (All)' : 'All Projects'}
            </option>
            {draft.projectCategories.map((cat) => (
              <option key={cat.name} value={cat.name}>
                {isFa ? cat.labelFa : cat.labelEn}
              </option>
            ))}
          </select>
        </div>

        <div className="divide-y divide-slate-800/80">
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'نمایش نوار فیلتر دسته‌بندی‌ها' : 'Show Category Filter Bar'}
            checked={draft.showProjectCategoryFilter}
            onChange={(v) => updateField('showProjectCategoryFilter', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'نمایش نکات کلیدی مهندسی روی کارت' : 'Show Engineering Highlights on Cards'}
            checked={draft.showProjectHighlights}
            onChange={(v) => updateField('showProjectHighlights', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'نمایش لیست فناوری‌ها (Tech Stack)' : 'Show Tech Stack Line on Cards'}
            checked={draft.showProjectTechStack}
            onChange={(v) => updateField('showProjectTechStack', v)}
          />
        </div>
      </div>
    </AdminCard>
  </div>
);

interface AdminShopBehaviorControlsProps {
  draft: SiteSettings;
  updateField: UpdateFieldFn;
  isFa: boolean;
}

export const AdminShopBehaviorControls: React.FC<AdminShopBehaviorControlsProps> = ({
  draft,
  updateField,
  isFa,
}) => (
  <div className="space-y-4">
    <AdminCard
      title={isFa ? 'عنوان و زیرعنوان اختصاصی فروشگاه' : 'Storefront Headline Overrides'}
      description={
        isFa
          ? 'اگر خالی بماند، عنوان و زیرعنوان پیش‌فرض فروشگاه نمایش داده می‌شود.'
          : 'Leave empty to use the built-in storefront heading and subtitle.'
      }
    >
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="admin-projects-shopTitleEn" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'عنوان فروشگاه (انگلیسی)' : 'Storefront Title (EN)'}
            </label>
            <input
              id="admin-projects-shopTitleEn"
              type="text"
              dir="ltr"
              maxLength={SITE_SETTINGS_LIMITS.shopTitleEn.max}
              value={draft.shopTitleEn}
              onChange={(e) => updateField('shopTitleEn', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="admin-projects-shopTitleFa" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'عنوان فروشگاه (فارسی)' : 'Storefront Title (FA)'}
            </label>
            <input
              id="admin-projects-shopTitleFa"
              type="text"
              dir="rtl"
              maxLength={SITE_SETTINGS_LIMITS.shopTitleFa.max}
              value={draft.shopTitleFa}
              onChange={(e) => updateField('shopTitleFa', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="admin-projects-shopSubtitleEn" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'زیرعنوان فروشگاه (انگلیسی)' : 'Storefront Subtitle (EN)'}
            </label>
            <textarea
              id="admin-projects-shopSubtitleEn"
              rows={2}
              dir="ltr"
              maxLength={SITE_SETTINGS_LIMITS.shopSubtitleEn.max}
              value={draft.shopSubtitleEn}
              onChange={(e) => updateField('shopSubtitleEn', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="admin-projects-shopSubtitleFa" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'زیرعنوان فروشگاه (فارسی)' : 'Storefront Subtitle (FA)'}
            </label>
            <textarea
              id="admin-projects-shopSubtitleFa"
              rows={2}
              dir="rtl"
              maxLength={SITE_SETTINGS_LIMITS.shopSubtitleFa.max}
              value={draft.shopSubtitleFa}
              onChange={(e) => updateField('shopSubtitleFa', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
        </div>
      </div>
    </AdminCard>

    <AdminCard
      title={isFa ? 'ارز، چیدمان کاتالوگ و گزینه‌های ارسال' : 'Currency, Catalog Grid & Checkout Options'}
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <AdminSegmentedChoice
            label={isFa ? 'ارز پیش‌فرض نمایش قیمت‌ها' : 'Default Display Currency'}
            value={draft.shopDefaultCurrency}
            columns={2}
            onChange={(v) => updateField('shopDefaultCurrency', v)}
            options={[
              { value: 'TOMAN', label: isFa ? 'تومان (TOMAN)' : 'TOMAN' },
              { value: 'USD', label: isFa ? 'دلار (USD $)' : 'USD ($)' },
            ]}
          />

          <AdminSegmentedChoice
            label={isFa ? 'تعداد ستون کارت‌های محصول' : 'Product Grid Columns'}
            value={draft.shopGridColumns}
            columns={2}
            onChange={(v) => updateField('shopGridColumns', v)}
            options={[
              { value: 2, label: isFa ? '۲ ستونه' : '2 Columns' },
              { value: 3, label: isFa ? '۳ ستونه (پیش‌فرض)' : '3 Columns (Default)' },
            ]}
          />
        </div>

        <div className="divide-y divide-slate-800/80">
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'اجازه تغییر ارز (تومان / دلار) به مشتری' : 'Allow Customers to Switch Currency'}
            checked={draft.shopAllowCurrencySwitch}
            onChange={(v) => updateField('shopAllowCurrencySwitch', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'نمایش کارت محصول ویژه (Featured Spotlight)' : 'Show Featured Hardware Spotlight'}
            checked={draft.shopShowFeaturedSpotlight}
            onChange={(v) => updateField('shopShowFeaturedSpotlight', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'نمایش نوار تضمین‌های مهندسی (آزمون و ارسال)' : 'Show Engineering Guarantees Strip'}
            checked={draft.shopShowGuaranteesStrip}
            onChange={(v) => updateField('shopShowGuaranteesStrip', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'نمایش نوار جستجو و مرتب‌سازی محصولات' : 'Show Search & Sort Controls'}
            checked={draft.shopShowSearchAndSort}
            onChange={(v) => updateField('shopShowSearchAndSort', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'نمایش محصولات ناموجود در کاتالوگ' : 'Show Out-of-Stock Products'}
            checked={draft.shopShowOutOfStock}
            onChange={(v) => updateField('shopShowOutOfStock', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'فعال بودن گزینه ارسال اکسپرس در تسویه حساب' : 'Enable Express Shipping at Checkout'}
            checked={draft.shopEnableExpressShipping}
            onChange={(v) => updateField('shopEnableExpressShipping', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'فعال‌سازی نظرات و امتیازدهی ستاره‌ای مشتریان روی محصولات' : 'Enable Customer Reviews & Star Ratings'}
            checked={draft.shopEnableReviews}
            onChange={(v) => updateField('shopEnableReviews', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'انتشار خودکار نظرات ثبت‌شده بدون نیاز به تأیید دستی' : 'Auto-Approve Customer Reviews Immediately'}
            checked={draft.shopAutoApproveReviews}
            onChange={(v) => updateField('shopAutoApproveReviews', v)}
          />
        </div>
      </div>
    </AdminCard>
  </div>
);
