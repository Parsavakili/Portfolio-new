import React from 'react';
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

interface AdminHeroExtendedControlsProps {
  draft: SiteSettings;
  updateField: UpdateFieldFn;
  isFa: boolean;
}

export const AdminHeroExtendedControls: React.FC<AdminHeroExtendedControlsProps> = ({
  draft,
  updateField,
  isFa,
}) => (
  <div className="space-y-4 border-t border-slate-800 pt-4">
    {/* Announcement Tone & Optional Link */}
    <AdminCard
      title={isFa ? 'استایل و لینک نوار اعلان' : 'Announcement Tone & Link'}
      description={
        isFa
          ? 'رنگ نوار اعلان بالای صفحه و لینک اختیاری هنگام کلیک روی آن را تنظیم کنید.'
          : 'Choose the announcement banner color accent and optional click-through URL.'
      }
    >
      <div className="space-y-3">
        <AdminSegmentedChoice
          label={isFa ? 'رنگ نوار اعلان' : 'Banner Accent Tone'}
          value={draft.announcementTone}
          columns={4}
          onChange={(v) => updateField('announcementTone', v)}
          options={[
            { value: 'emerald', label: isFa ? 'زمردی' : 'Emerald' },
            { value: 'cyan', label: isFa ? 'فیروزه‌ای' : 'Cyan' },
            { value: 'amber', label: isFa ? 'کهربایی' : 'Amber' },
            { value: 'rose', label: isFa ? 'رز' : 'Rose' },
          ]}
        />
        <div>
          <label htmlFor="admin-hero-announcementLinkUrl" className="mb-1 block text-[11px] font-medium text-slate-300">
            {isFa ? 'لینک نوار اعلان (اختیاری)' : 'Announcement Link URL (Optional)'}
          </label>
          <input
            id="admin-hero-announcementLinkUrl"
            type="url"
            dir="ltr"
            placeholder="https://..."
            maxLength={SITE_SETTINGS_LIMITS.announcementLinkUrl.max}
            value={draft.announcementLinkUrl}
            onChange={(e) => updateField('announcementLinkUrl', e.target.value)}
            className={ADMIN_INPUT_CLASS}
          />
        </div>
      </div>
    </AdminCard>

    {/* Availability Badge */}
    <AdminCard
      title={isFa ? 'نشان وضعیت همکاری (Availability Badge)' : 'Availability Status Badge'}
      description={
        isFa
          ? 'نشان زنده بالای عنوان اصلی صفحه اول برای اعلام آمادگی پروژه یا ظرفیت محدود.'
          : 'Live status indicator next to your location pill on the hero header.'
      }
    >
      <div className="space-y-3">
        <AdminSegmentedChoice
          label={isFa ? 'وضعیت فعلی' : 'Current Status'}
          value={draft.availabilityStatus}
          columns={3}
          testIdPrefix="admin-availability"
          onChange={(v) => updateField('availabilityStatus', v)}
          options={[
            { value: 'available', label: isFa ? 'آماده همکاری (سبز)' : 'Available (Green)' },
            { value: 'busy', label: isFa ? 'ظرفیت محدود (نارنجی)' : 'Busy / Limited (Amber)' },
            { value: 'hidden', label: isFa ? 'مخفی' : 'Hidden' },
          ]}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="admin-hero-availabilityLabelEn" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'متن نشان (انگلیسی)' : 'Custom Badge Label (English)'}
            </label>
            <input
              id="admin-hero-availabilityLabelEn"
              type="text"
              dir="ltr"
              placeholder="Available for Projects"
              maxLength={SITE_SETTINGS_LIMITS.availabilityLabelEn.max}
              value={draft.availabilityLabelEn}
              onChange={(e) => updateField('availabilityLabelEn', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="admin-hero-availabilityLabelFa" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'متن نشان (فارسی)' : 'Custom Badge Label (Persian)'}
            </label>
            <input
              id="admin-hero-availabilityLabelFa"
              type="text"
              dir="rtl"
              placeholder="آماده همکاری در پروژه‌ها"
              maxLength={SITE_SETTINGS_LIMITS.availabilityLabelFa.max}
              value={draft.availabilityLabelFa}
              onChange={(e) => updateField('availabilityLabelFa', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
        </div>
      </div>
    </AdminCard>

    {/* Hero Motto, CTA Labels & Portrait Captions */}
    <AdminCard
      title={isFa ? 'متن‌های سفارشی صفحه اول (شعار، دکمه‌ها و کپشن عکس)' : 'Hero Copy Overrides (Motto, CTAs & Portrait)'}
      description={
        isFa
          ? 'اگر هر فیلدی خالی باشد متن پیش‌فرض سایت استفاده می‌شود.'
          : 'Leave any field empty to keep the built-in default copy.'
      }
    >
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="admin-hero-heroTaglineEn" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'شعار کنار امضا (انگلیسی)' : 'Signature Motto (English)'}
            </label>
            <input
              id="admin-hero-heroTaglineEn"
              type="text"
              dir="ltr"
              placeholder="Precision in design, reliability in hardware"
              maxLength={SITE_SETTINGS_LIMITS.heroTaglineEn.max}
              value={draft.heroTaglineEn}
              onChange={(e) => updateField('heroTaglineEn', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="admin-hero-heroTaglineFa" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'شعار کنار امضا (فارسی)' : 'Signature Motto (Persian)'}
            </label>
            <input
              id="admin-hero-heroTaglineFa"
              type="text"
              dir="rtl"
              placeholder="دقت در طراحی، پایداری در اجرا"
              maxLength={SITE_SETTINGS_LIMITS.heroTaglineFa.max}
              value={draft.heroTaglineFa}
              onChange={(e) => updateField('heroTaglineFa', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="admin-hero-heroPrimaryCtaEn" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'دکمه اصلی اول (انگلیسی)' : 'Primary CTA Label (English)'}
            </label>
            <input
              id="admin-hero-heroPrimaryCtaEn"
              type="text"
              dir="ltr"
              placeholder="View Projects"
              maxLength={SITE_SETTINGS_LIMITS.heroPrimaryCtaEn.max}
              value={draft.heroPrimaryCtaEn}
              onChange={(e) => updateField('heroPrimaryCtaEn', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="admin-hero-heroPrimaryCtaFa" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'دکمه اصلی اول (فارسی)' : 'Primary CTA Label (Persian)'}
            </label>
            <input
              id="admin-hero-heroPrimaryCtaFa"
              type="text"
              dir="rtl"
              placeholder="مشاهده پروژه‌ها"
              maxLength={SITE_SETTINGS_LIMITS.heroPrimaryCtaFa.max}
              value={draft.heroPrimaryCtaFa}
              onChange={(e) => updateField('heroPrimaryCtaFa', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="admin-hero-heroSecondaryCtaEn" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'دکمه دوم (انگلیسی)' : 'Secondary CTA Label (English)'}
            </label>
            <input
              id="admin-hero-heroSecondaryCtaEn"
              type="text"
              dir="ltr"
              placeholder="Contact Me"
              maxLength={SITE_SETTINGS_LIMITS.heroSecondaryCtaEn.max}
              value={draft.heroSecondaryCtaEn}
              onChange={(e) => updateField('heroSecondaryCtaEn', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="admin-hero-heroSecondaryCtaFa" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'دکمه دوم (فارسی)' : 'Secondary CTA Label (Persian)'}
            </label>
            <input
              id="admin-hero-heroSecondaryCtaFa"
              type="text"
              dir="rtl"
              placeholder="تماس با من"
              maxLength={SITE_SETTINGS_LIMITS.heroSecondaryCtaFa.max}
              value={draft.heroSecondaryCtaFa}
              onChange={(e) => updateField('heroSecondaryCtaFa', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="admin-hero-portraitCaptionLeftEn" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'کپشن کارت عکس (انگلیسی)' : 'Portrait Caption (EN)'}
            </label>
            <input
              id="admin-hero-portraitCaptionLeftEn"
              type="text"
              dir="ltr"
              maxLength={SITE_SETTINGS_LIMITS.portraitCaptionLeftEn.max}
              value={draft.portraitCaptionLeftEn}
              onChange={(e) => updateField('portraitCaptionLeftEn', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="admin-hero-portraitCaptionLeftFa" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'کپشن کارت عکس (فارسی)' : 'Portrait Caption (FA)'}
            </label>
            <input
              id="admin-hero-portraitCaptionLeftFa"
              type="text"
              dir="rtl"
              maxLength={SITE_SETTINGS_LIMITS.portraitCaptionLeftFa.max}
              value={draft.portraitCaptionLeftFa}
              onChange={(e) => updateField('portraitCaptionLeftFa', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="admin-hero-portraitCaptionRight" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'کد فنی گوشه عکس' : 'Portrait Badge (LTR)'}
            </label>
            <input
              id="admin-hero-portraitCaptionRight"
              type="text"
              dir="ltr"
              placeholder="EE · M.Sc."
              maxLength={SITE_SETTINGS_LIMITS.portraitCaptionRight.max}
              value={draft.portraitCaptionRight}
              onChange={(e) => updateField('portraitCaptionRight', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
        </div>
      </div>
    </AdminCard>

    {/* Hero Element Visibility Switches */}
    <AdminCard
      title={isFa ? 'کنترل نمایش اجزای بخش معرفی (Hero)' : 'Hero Element Visibility'}
      description={
        isFa
          ? 'هر جزء از صفحه معرفی را جداگانه فعال یا مخفی کنید (ذخیره فوری).'
          : 'Toggle individual Hero modules on or off (saved immediately).'
      }
    >
      <div className="divide-y divide-slate-800/80">
        <AdminToggleRow
          isFa={isFa}
          label={isFa ? 'کارت تصویر پرتره' : 'Portrait Photo Card'}
          checked={draft.showHeroPortrait}
          onChange={(v) => updateField('showHeroPortrait', v)}
        />
        <AdminToggleRow
          isFa={isFa}
          label={isFa ? 'امضای خوشنویسی و شعار مهندسی' : 'Calligraphic Signature & Motto'}
          checked={draft.showHeroSignature}
          onChange={(v) => updateField('showHeroSignature', v)}
        />
        <AdminToggleRow
          isFa={isFa}
          label={isFa ? 'نوار آمارهای کلیدی (KPIs)' : 'Key Highlights (KPI Strip)'}
          checked={draft.showHeroKpis}
          onChange={(v) => updateField('showHeroKpis', v)}
        />
        <AdminToggleRow
          isFa={isFa}
          label={isFa ? 'دکمه‌های اقدام اصلی (پروژه‌ها و تماس)' : 'Primary & Secondary CTA Buttons'}
          checked={draft.showHeroCtaButtons}
          onChange={(v) => updateField('showHeroCtaButtons', v)}
        />
        <AdminToggleRow
          isFa={isFa}
          label={isFa ? 'کپسول لینک‌های شبکه‌های اجتماعی' : 'Social Links Capsule'}
          checked={draft.showHeroSocials}
          onChange={(v) => updateField('showHeroSocials', v)}
        />
        <AdminToggleRow
          isFa={isFa}
          label={isFa ? 'کپسول موقعیت مکانی و وب‌سایت' : 'Location & Website Pill'}
          checked={draft.showHeroLocationPill}
          onChange={(v) => updateField('showHeroLocationPill', v)}
        />
      </div>
    </AdminCard>
  </div>
);

interface AdminNavigationControlsProps {
  draft: SiteSettings;
  updateField: UpdateFieldFn;
  isFa: boolean;
}

export const AdminNavigationControls: React.FC<AdminNavigationControlsProps> = ({
  draft,
  updateField,
  isFa,
}) => (
  <div className="space-y-4">
    <AdminCard
      title={isFa ? 'تنظیمات نوار ناوبری بالا (Navbar & 3D HUD)' : 'Top Navigation Bar (2D & 3D HUD)'}
      description={
        isFa
          ? 'تمام کنترل‌های نوار بالای سایت را با ذخیره فوری مدیریت کنید.'
          : 'Control sticky behavior and every utility button in the top navigation bar (saved immediately).'
      }
    >
      <div className="divide-y divide-slate-800/80">
        <AdminToggleRow
          isFa={isFa}
          label={isFa ? 'چسبندگی نوار ناوبری هنگام اسکرول (Sticky)' : 'Sticky Top Navbar on Scroll'}
          hint={
            isFa
              ? 'در صورت خاموش بودن، نوار بالا هنگام اسکرول صفحه ثابت نمی‌ماند.'
              : 'Keep the classic 2D header pinned while visitors scroll down.'
          }
          checked={draft.stickyNavbar}
          onChange={(v) => updateField('stickyNavbar', v)}
          testId="admin-toggle-stickyNavbar"
        />
        <AdminToggleRow
          isFa={isFa}
          label={isFa ? 'نمایش نام / لوگوی برند در نوار بالا' : 'Show Brand Wordmark in Navbar'}
          checked={draft.showNavBrand}
          onChange={(v) => updateField('showNavBrand', v)}
        />
        <AdminToggleRow
          isFa={isFa}
          label={isFa ? 'نمایش دکمه تغییر زبان (FA / EN)' : 'Show Language Switcher Button'}
          checked={draft.showNavLangToggle}
          onChange={(v) => updateField('showNavLangToggle', v)}
        />
        <AdminToggleRow
          isFa={isFa}
          label={isFa ? 'نمایش دکمه تغییر حالت تیره / روشن' : 'Show Dark / Light Theme Toggle'}
          checked={draft.showNavThemeToggle}
          onChange={(v) => updateField('showNavThemeToggle', v)}
        />
        <AdminToggleRow
          isFa={isFa}
          label={isFa ? 'نمایش دکمه جابه‌جایی نمای سه‌بعدی / دوبعدی' : 'Show 3D / 2D View Switch Button'}
          checked={draft.showNavViewSwitch}
          onChange={(v) => updateField('showNavViewSwitch', v)}
        />
        <AdminToggleRow
          isFa={isFa}
          label={isFa ? 'نمایش دکمه دانلود رزومه در نوار بالا' : 'Show Download CV Action in Navbar'}
          checked={draft.showNavCvButton}
          onChange={(v) => updateField('showNavCvButton', v)}
        />
      </div>
    </AdminCard>

    <AdminCard
      title={isFa ? 'تنظیمات فوتر پایین صفحه' : 'Footer Controls'}
      description={
        isFa
          ? 'انتخاب کنید کدام لینک‌ها در کپسول پایین صفحه دوبعدی نمایش داده شوند.'
          : 'Choose which link groups appear in the classic 2D footer capsule.'
      }
    >
      <div className="divide-y divide-slate-800/80">
        <AdminToggleRow
          isFa={isFa}
          label={isFa ? 'نمایش شبکه‌های اجتماعی در فوتر' : 'Show Social Links in Footer'}
          checked={draft.showFooterSocials}
          onChange={(v) => updateField('showFooterSocials', v)}
        />
        <AdminToggleRow
          isFa={isFa}
          label={isFa ? 'نمایش ایمیل و تلفن در فوتر' : 'Show Email & Phone in Footer'}
          checked={draft.showFooterContact}
          onChange={(v) => updateField('showFooterContact', v)}
        />
        <AdminToggleRow
          isFa={isFa}
          label={isFa ? 'نمایش دکمه بازگشت به بالا' : 'Show Back-to-Top Button'}
          checked={draft.showFooterBackToTop}
          onChange={(v) => updateField('showFooterBackToTop', v)}
        />
      </div>
    </AdminCard>

    <AdminCard
      title={isFa ? 'تجربه ورود اولیه' : 'Initial Boot Experience'}
    >
      <div className="divide-y divide-slate-800/80">
        <AdminToggleRow
          isFa={isFa}
          label={isFa ? 'نمایش صفحه بارگذاری منظومه سه‌بعدی' : 'Show 3D Boot Loading Overlay'}
          hint={
            isFa
              ? 'در صورت غیرفعال بودن، صحنه سه‌بعدی بدون صفحه لودینگ اولیه ظاهر می‌شود.'
              : 'When disabled, the 3D scene appears immediately without the initial loading overlay.'
          }
          checked={draft.showLoadingScreen}
          onChange={(v) => updateField('showLoadingScreen', v)}
        />
      </div>
    </AdminCard>
  </div>
);
