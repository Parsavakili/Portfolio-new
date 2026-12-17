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

interface AdminContactFormsControlsProps {
  draft: SiteSettings;
  updateField: UpdateFieldFn;
  isFa: boolean;
}

export const AdminContactFormsControls: React.FC<AdminContactFormsControlsProps> = ({
  draft,
  updateField,
  isFa,
}) => (
  <div className="space-y-4 border-t border-slate-800 pt-4">
    {/* Extra Social Channels */}
    <AdminCard
      title={isFa ? 'شبکه‌های اجتماعی تکمیلی (اختیاری)' : 'Additional Social Channels (Optional)'}
      description={
        isFa
          ? 'اگر لینک وارد شود، به‌صورت خودکار در بخش معرفی و بخش تماس نمایش داده می‌شود.'
          : 'Any filled URL automatically appears in both the Hero social bar and Contact channels.'
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="admin-contact-whatsappUrl" className="mb-1 block text-[11px] font-medium text-slate-300">
            {isFa ? 'لینک واتساپ (WhatsApp)' : 'WhatsApp URL'}
          </label>
          <input
            id="admin-contact-whatsappUrl"
            type="url"
            dir="ltr"
            placeholder="https://wa.me/989..."
            maxLength={SITE_SETTINGS_LIMITS.whatsappUrl.max}
            value={draft.whatsappUrl}
            onChange={(e) => updateField('whatsappUrl', e.target.value)}
            className={ADMIN_INPUT_CLASS}
          />
        </div>
        <div>
          <label htmlFor="admin-contact-youtubeUrl" className="mb-1 block text-[11px] font-medium text-slate-300">
            {isFa ? 'لینک کانال یوتیوب (YouTube)' : 'YouTube URL'}
          </label>
          <input
            id="admin-contact-youtubeUrl"
            type="url"
            dir="ltr"
            placeholder="https://youtube.com/@..."
            maxLength={SITE_SETTINGS_LIMITS.youtubeUrl.max}
            value={draft.youtubeUrl}
            onChange={(e) => updateField('youtubeUrl', e.target.value)}
            className={ADMIN_INPUT_CLASS}
          />
        </div>
        <div>
          <label htmlFor="admin-contact-xUrl" className="mb-1 block text-[11px] font-medium text-slate-300">
            {isFa ? 'لینک X (توییتر)' : 'X (Twitter) URL'}
          </label>
          <input
            id="admin-contact-xUrl"
            type="url"
            dir="ltr"
            placeholder="https://x.com/..."
            maxLength={SITE_SETTINGS_LIMITS.xUrl.max}
            value={draft.xUrl}
            onChange={(e) => updateField('xUrl', e.target.value)}
            className={ADMIN_INPUT_CLASS}
          />
        </div>
      </div>
    </AdminCard>

    {/* Per-Channel Visibility Matrix */}
    <AdminCard
      title={isFa ? 'کنترل نمایش تک‌تک کانال‌های ارتباطی' : 'Per-Channel Visibility Controls'}
      description={
        isFa
          ? 'هر کانال را می‌توانید بدون پاک کردن لینک، موقتاً در کل سایت مخفی کنید (ذخیره فوری).'
          : 'Hide or show individual channels site-wide without deleting their URLs (saved immediately).'
      }
    >
      <div className="grid gap-x-6 divide-y divide-slate-800/80 sm:grid-cols-2 sm:divide-y-0">
        <div className="divide-y divide-slate-800/80">
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'نمایش ایمیل' : 'Show Email'}
            checked={draft.showEmail}
            onChange={(v) => updateField('showEmail', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'نمایش شماره تلفن' : 'Show Phone'}
            checked={draft.showPhone}
            onChange={(v) => updateField('showPhone', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'نمایش تلگرام' : 'Show Telegram'}
            checked={draft.showTelegram}
            onChange={(v) => updateField('showTelegram', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'نمایش اینستاگرام' : 'Show Instagram'}
            checked={draft.showInstagram}
            onChange={(v) => updateField('showInstagram', v)}
          />
        </div>
        <div className="divide-y divide-slate-800/80">
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'نمایش لینکدین' : 'Show LinkedIn'}
            checked={draft.showLinkedin}
            onChange={(v) => updateField('showLinkedin', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'نمایش گیت‌هاب' : 'Show GitHub'}
            checked={draft.showGithub}
            onChange={(v) => updateField('showGithub', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'نمایش وب‌سایت' : 'Show Website'}
            checked={draft.showWebsite}
            onChange={(v) => updateField('showWebsite', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'نمایش دانلود رزومه (CV)' : 'Show CV Download Links'}
            checked={draft.showCvDownload}
            onChange={(v) => updateField('showCvDownload', v)}
          />
        </div>
      </div>
    </AdminCard>

    {/* Contact Form Behavior */}
    <AdminCard
      title={isFa ? 'تنظیمات فرم تماس و سفارش پروژه' : 'Contact Inquiry Form Behavior'}
    >
      <div className="space-y-4">
        <div className="divide-y divide-slate-800/80">
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'فعال بودن فرم ارسال پیام در بخش تماس' : 'Enable Contact Inquiry Form'}
            hint={
              isFa
                ? 'در صورت غیرفعال بودن، فقط راه‌های ارتباطی مستقیم نمایش داده می‌شوند.'
                : 'When disabled, only your direct contact and social channels are shown.'
            }
            checked={draft.enableContactForm}
            onChange={(v) => updateField('enableContactForm', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'نمایش فیلدهای بودجه و زمان‌بندی پروژه' : 'Show Budget & Timeline Fields'}
            checked={draft.contactShowBudgetTimeline}
            onChange={(v) => updateField('contactShowBudgetTimeline', v)}
          />
        </div>

        <AdminSegmentedChoice
          label={isFa ? 'نوع درخواست پیش‌فرض فرم' : 'Default Inquiry Type'}
          value={draft.contactDefaultInquiryType}
          columns={3}
          onChange={(v) => updateField('contactDefaultInquiryType', v)}
          options={[
            { value: 'project', label: isFa ? 'پروژه' : 'Project' },
            { value: 'collaboration', label: isFa ? 'همکاری' : 'Collaboration' },
            { value: 'consultation', label: isFa ? 'مشاوره' : 'Consultation' },
            { value: 'support', label: isFa ? 'پشتیبانی' : 'Support' },
            { value: 'general', label: isFa ? 'پیام عمومی' : 'General' },
          ]}
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="admin-contact-contactFormTitleEn" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'عنوان سفارشی فرم (انگلیسی)' : 'Custom Form Title (EN)'}
            </label>
            <input
              id="admin-contact-contactFormTitleEn"
              type="text"
              dir="ltr"
              maxLength={SITE_SETTINGS_LIMITS.contactFormTitleEn.max}
              value={draft.contactFormTitleEn}
              onChange={(e) => updateField('contactFormTitleEn', e.target.value)}
              placeholder="Send a Message or Project Inquiry"
              className={ADMIN_INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="admin-contact-contactFormTitleFa" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'عنوان سفارشی فرم (فارسی)' : 'Custom Form Title (FA)'}
            </label>
            <input
              id="admin-contact-contactFormTitleFa"
              type="text"
              dir="rtl"
              maxLength={SITE_SETTINGS_LIMITS.contactFormTitleFa.max}
              value={draft.contactFormTitleFa}
              onChange={(e) => updateField('contactFormTitleFa', e.target.value)}
              placeholder="ارسال پیام و درخواست پروژه"
              className={ADMIN_INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="admin-contact-contactSuccessMsgEn" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'پیام تأیید پس از ارسال (انگلیسی)' : 'Custom Success Message (EN)'}
            </label>
            <textarea
              id="admin-contact-contactSuccessMsgEn"
              rows={2}
              dir="ltr"
              maxLength={SITE_SETTINGS_LIMITS.contactSuccessMsgEn.max}
              value={draft.contactSuccessMsgEn}
              onChange={(e) => updateField('contactSuccessMsgEn', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="admin-contact-contactSuccessMsgFa" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'پیام تأیید پس از ارسال (فارسی)' : 'Custom Success Message (FA)'}
            </label>
            <textarea
              id="admin-contact-contactSuccessMsgFa"
              rows={2}
              dir="rtl"
              maxLength={SITE_SETTINGS_LIMITS.contactSuccessMsgFa.max}
              value={draft.contactSuccessMsgFa}
              onChange={(e) => updateField('contactSuccessMsgFa', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
        </div>
      </div>
    </AdminCard>

    {/* Guestbook Controls */}
    <AdminCard
      title={isFa ? 'تنظیمات دفتر مهمان (Guestbook)' : 'Guestbook Display & Policy'}
    >
      <div className="space-y-3">
        <AdminToggleRow
          isFa={isFa}
          label={isFa ? 'اجازه ثبت لینک عمومی توسط بازدیدکننده' : 'Allow Optional Public Link Field'}
          checked={draft.guestbookAllowPublicLink}
          onChange={(v) => updateField('guestbookAllowPublicLink', v)}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="admin-contact-guestbookTitleEn" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'عنوان بخش (انگلیسی)' : 'Guestbook Heading (EN)'}
            </label>
            <input
              id="admin-contact-guestbookTitleEn"
              type="text"
              dir="ltr"
              maxLength={SITE_SETTINGS_LIMITS.guestbookTitleEn.max}
              value={draft.guestbookTitleEn}
              onChange={(e) => updateField('guestbookTitleEn', e.target.value)}
              placeholder="Leave a message"
              className={ADMIN_INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="admin-contact-guestbookTitleFa" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'عنوان بخش (فارسی)' : 'Guestbook Heading (FA)'}
            </label>
            <input
              id="admin-contact-guestbookTitleFa"
              type="text"
              dir="rtl"
              maxLength={SITE_SETTINGS_LIMITS.guestbookTitleFa.max}
              value={draft.guestbookTitleFa}
              onChange={(e) => updateField('guestbookTitleFa', e.target.value)}
              placeholder="ثبت پیام در دفتر مهمان"
              className={ADMIN_INPUT_CLASS}
            />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="admin-contact-guestbookIntroEn" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'توضیح مقدمه (انگلیسی)' : 'Guestbook Intro (EN)'}
            </label>
            <textarea
              id="admin-contact-guestbookIntroEn"
              rows={2}
              dir="ltr"
              maxLength={SITE_SETTINGS_LIMITS.guestbookIntroEn.max}
              value={draft.guestbookIntroEn}
              onChange={(e) => updateField('guestbookIntroEn', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="admin-contact-guestbookIntroFa" className="mb-1 block text-[11px] font-medium text-slate-300">
              {isFa ? 'توضیح مقدمه (فارسی)' : 'Guestbook Intro (FA)'}
            </label>
            <textarea
              id="admin-contact-guestbookIntroFa"
              rows={2}
              dir="rtl"
              maxLength={SITE_SETTINGS_LIMITS.guestbookIntroFa.max}
              value={draft.guestbookIntroFa}
              onChange={(e) => updateField('guestbookIntroFa', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>
        </div>
      </div>
    </AdminCard>
  </div>
);
