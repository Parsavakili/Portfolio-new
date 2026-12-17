import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, RotateCcw, Search } from 'lucide-react';
import {
  DEFAULT_SITE_SETTINGS,
  SECTION_ORDER_IDS,
  SITE_SETTINGS_LIMITS,
  type SectionOrderId,
  type SiteSettings,
} from '../../../store/useSiteSettingsStore';
import { AdminProjectsLayoutControls } from '../AdminProjectsStoreControls';
import { AdminSeoMaintenanceControls } from '../AdminSeoMaintenanceControls';
import {
  INPUT_CLASS,
  SECTION_ORDER_META,
  SECTION_TOGGLE_ROWS,
} from './adminTabConfig';

export interface ProjectHideCandidate {
  id: string;
  titleEn: string;
  titleFa: string;
}

export const AdminSectionsTab: React.FC<{
  draft: SiteSettings;
  updateField: <K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) => void;
  applySettingsBatch: (patch: Partial<SiteSettings>, label: string) => void;
  projectHideCandidates: ProjectHideCandidate[];
  isFa: boolean;
}> = ({ draft, updateField, applySettingsBatch, projectHideCandidates, isFa }) => {
  const [projectHideSearch, setProjectHideSearch] = useState('');

  const filteredHideProjects = useMemo(() => {
    const q = projectHideSearch.trim().toLowerCase();
    if (!q) return projectHideCandidates;
    return projectHideCandidates.filter(
      (p) =>
        p.titleEn.toLowerCase().includes(q) ||
        p.titleFa.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
    );
  }, [projectHideCandidates, projectHideSearch]);

  const moveSection = (id: string, direction: -1 | 1) => {
    const order = [...draft.sectionOrder];
    const idx = order.indexOf(id);
    if (idx < 0) return;
    const target = idx + direction;
    if (target < 0 || target >= order.length) return;
    [order[idx], order[target]] = [order[target], order[idx]];
    updateField(
      'sectionOrder',
      order.filter((x) => (SECTION_ORDER_IDS as readonly string[]).includes(x))
    );
  };

  const toggleProjectHidden = (projectId: string, hidden: boolean) => {
    const current = draft.hiddenProjectIds.filter((x) => x !== projectId);
    const next = hidden
      ? [...current, projectId].slice(0, SITE_SETTINGS_LIMITS.hiddenProjectIdsMax)
      : current;
    updateField('hiddenProjectIds', next);
  };

  const isSectionVisibleById = (id: SectionOrderId): boolean => {
    switch (id) {
      case 'projects':
        return draft.showProjects;
      case 'experience':
        return draft.showExperience;
      case 'workshops':
        return draft.showWorkshops;
      case 'skillsEdu':
        return draft.showSkillsEdu;
      case 'certifications':
        return draft.showCertifications;
      case 'testimonials':
        return draft.showTestimonials;
      case 'customSections':
        return draft.showCustomSections;
      case 'contact':
        return draft.showContact;
      default:
        return true;
    }
  };

  return (
    <div className="space-y-5">
      <AdminProjectsLayoutControls
        draft={draft}
        updateField={updateField}
        onApplyPreset={applySettingsBatch}
        isFa={isFa}
      />

      <div>
        <p className="mb-2 text-xs text-slate-400">
          {isFa
            ? 'با تغییر هر کلید، نمایش آن بخش در نمای سه‌بعدی و دوبعدی فوراً اعمال و ذخیره می‌شود.'
            : 'Toggle any section on or off across both 3D Space HUD and Classic 2D View (saved immediately).'}
        </p>
        <div className="divide-y divide-slate-800/80 border border-slate-800 bg-[#050914]">
          {SECTION_TOGGLE_ROWS.map((row) => {
            const enabled = Boolean(draft[row.key]);
            return (
              <div
                key={row.key}
                className="flex items-center justify-between gap-3 px-4 py-3 text-xs transition-colors hover:bg-[#081022]"
              >
                <span className="font-medium text-slate-200">{isFa ? row.fa : row.en}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() =>
                    updateField(row.key, !enabled as SiteSettings[typeof row.key])
                  }
                  className="inline-flex shrink-0 items-center gap-2.5"
                >
                  <span
                    className={`text-[11px] font-medium ${
                      enabled ? 'text-emerald-400' : 'text-slate-500'
                    }`}
                  >
                    {enabled ? (isFa ? 'نمایش' : 'Visible') : isFa ? 'مخفی' : 'Hidden'}
                  </span>
                  <span
                    dir="ltr"
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                      enabled
                        ? 'border-emerald-400/60 bg-emerald-500/25'
                        : 'border-slate-700 bg-slate-800'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                        enabled
                          ? 'translate-x-4 bg-emerald-400'
                          : 'translate-x-0.5 bg-slate-400'
                      }`}
                    />
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-white">
              {isFa ? 'ترتیب نمایش بخش‌ها' : 'Section Display Order'}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              {isFa
                ? 'ترتیب بخش‌ها در نمای دو‌بعدی و مسیر سفر سه‌بعدی. پس از جابه‌جایی، دکمه ذخیره را بزنید.'
                : 'Applies to both the 2D layout and the 3D journey order. Click Save Settings below after reordering.'}
            </p>
          </div>
          {JSON.stringify(draft.sectionOrder) !==
            JSON.stringify(DEFAULT_SITE_SETTINGS.sectionOrder) && (
            <button
              type="button"
              onClick={() =>
                updateField('sectionOrder', [...DEFAULT_SITE_SETTINGS.sectionOrder])
              }
              className="inline-flex h-7 items-center gap-1 border border-slate-700 bg-[#050914] px-2.5 text-[11px] text-slate-300 hover:border-cyan-500 hover:text-cyan-400"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{isFa ? 'ترتیب پیش‌فرض' : 'Reset Order'}</span>
            </button>
          )}
        </div>

        <div className="mt-2 divide-y divide-slate-800/80 border border-slate-800 bg-[#050914]">
          {draft.sectionOrder.map((id, idx) => {
            const meta = SECTION_ORDER_META[id as SectionOrderId];
            if (!meta) return null;
            const sectionVisible = isSectionVisibleById(id as SectionOrderId);
            return (
              <div
                key={id}
                className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    dir="ltr"
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center border border-slate-800 bg-[#090F1E] font-mono text-[10px] font-semibold tabular-nums text-cyan-400"
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="truncate font-medium text-slate-200">
                    {isFa ? meta.fa : meta.en}
                  </span>
                  <span
                    className={`shrink-0 border px-1.5 py-0.5 text-[10px] ${
                      sectionVisible
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        : 'border-slate-700 bg-slate-800/70 text-slate-500'
                    }`}
                  >
                    {sectionVisible ? (isFa ? 'فعال' : 'Visible') : isFa ? 'مخفی' : 'Hidden'}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label={isFa ? 'انتقال به بالا' : 'Move up'}
                    disabled={idx === 0}
                    onClick={() => moveSection(id, -1)}
                    className="inline-flex h-8 w-8 items-center justify-center border border-slate-700 bg-[#090F1E] text-slate-300 hover:border-cyan-500 hover:text-cyan-400 disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={isFa ? 'انتقال به پایین' : 'Move down'}
                    disabled={idx === draft.sectionOrder.length - 1}
                    onClick={() => moveSection(id, 1)}
                    className="inline-flex h-8 w-8 items-center justify-center border border-slate-700 bg-[#090F1E] text-slate-300 hover:border-cyan-500 hover:text-cyan-400 disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-white">
              {isFa ? 'پنهان‌کردن پروژه‌های خاص' : 'Hide Specific Projects'}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              {isFa
                ? 'پروژه در پنل ادمین باقی می‌ماند ولی از دید بازدیدکننده مخفی می‌شود.'
                : 'Keeps projects in your CMS while hiding them from public visitors.'}
            </p>
          </div>
          <span className="font-mono text-[11px] tabular-nums text-slate-400">
            {isFa
              ? `${draft.hiddenProjectIds.length} مخفی از ${projectHideCandidates.length}`
              : `${draft.hiddenProjectIds.length} / ${projectHideCandidates.length} hidden`}
          </span>
        </div>

        {projectHideCandidates.length > 4 && (
          <div className="relative mt-2">
            <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              aria-label={isFa ? 'جستجو برای پنهان‌کردن پروژه' : 'Search projects to hide'}
              type="search"
              value={projectHideSearch}
              onChange={(e) => setProjectHideSearch(e.target.value)}
              placeholder={isFa ? 'جستجوی پروژه...' : 'Filter projects...'}
              className="w-full border border-slate-800 bg-[#050914] py-1.5 pe-3 ps-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>
        )}

        <div
          data-allow-scroll="true"
          className="mt-2 max-h-60 divide-y divide-slate-800/80 overflow-y-auto overscroll-contain border border-slate-800 bg-[#050914]"
        >
          {filteredHideProjects.map((proj) => {
            const hidden = draft.hiddenProjectIds.includes(proj.id);
            return (
              <div
                key={proj.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-[#081022]"
              >
                <span className="min-w-0 truncate text-slate-200">
                  {isFa ? proj.titleFa || proj.titleEn : proj.titleEn}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={hidden}
                  onClick={() => toggleProjectHidden(proj.id, !hidden)}
                  className="inline-flex shrink-0 items-center gap-2"
                >
                  <span
                    className={`text-[11px] font-medium ${
                      hidden ? 'text-rose-400' : 'text-slate-400'
                    }`}
                  >
                    {hidden
                      ? isFa
                        ? 'مخفی از بازدیدکننده'
                        : 'Hidden'
                      : isFa
                        ? 'در معرض نمایش'
                        : 'Public'}
                  </span>
                  <span
                    dir="ltr"
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                      hidden
                        ? 'border-rose-400/60 bg-rose-500/25'
                        : 'border-slate-700 bg-slate-800'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                        hidden ? 'translate-x-4 bg-rose-400' : 'translate-x-0.5 bg-slate-400'
                      }`}
                    />
                  </span>
                </button>
              </div>
            );
          })}
          {filteredHideProjects.length === 0 && (
            <div className="px-4 py-6 text-center text-xs text-slate-500">
              {isFa ? 'پروژه‌ای مطابق جستجو پیدا نشد.' : 'No matching projects found.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const AdminSeoTab: React.FC<{
  draft: SiteSettings;
  updateField: <K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) => void;
  isFa: boolean;
}> = ({ draft, updateField, isFa }) => (
  <div className="space-y-5">
    <AdminSeoMaintenanceControls draft={draft} updateField={updateField} isFa={isFa} />
    <div className="border border-slate-800 bg-[#050914] p-4">
      <p className="text-xs font-semibold text-white">
        {isFa ? 'عنوان و توضیحات سئو' : 'SEO Title & Description'}
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
        {isFa
          ? 'این مقادیر در تب مرورگر و پیش‌نمایش گوگل/شبکه‌های اجتماعی استفاده می‌شوند.'
          : 'Used for the browser tab title and search/social previews.'}
      </p>
      <div className="mt-3 space-y-3">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-300">
            {isFa ? 'عنوان (انگلیسی)' : 'Title (English)'}
          </label>
          <input
            aria-label={isFa ? 'عنوان سئوی انگلیسی' : 'SEO title in English'}
            type="text"
            className={INPUT_CLASS}
            maxLength={SITE_SETTINGS_LIMITS.metaTitleEn.max}
            value={draft.metaTitleEn}
            onChange={(e) => updateField('metaTitleEn', e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-300">
            {isFa ? 'عنوان (فارسی)' : 'Title (Persian)'}
          </label>
          <input
            aria-label={isFa ? 'عنوان سئوی فارسی' : 'SEO title in Persian'}
            type="text"
            dir="rtl"
            className={INPUT_CLASS}
            maxLength={SITE_SETTINGS_LIMITS.metaTitleFa.max}
            value={draft.metaTitleFa}
            onChange={(e) => updateField('metaTitleFa', e.target.value)}
          />
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label className="block text-[11px] font-medium text-slate-300">
              {isFa ? 'توضیحات متا (انگلیسی)' : 'Meta description (English)'}
            </label>
            <span className="font-mono text-[10px] tabular-nums text-slate-500">
              {draft.metaDescriptionEn.length}/{SITE_SETTINGS_LIMITS.metaDescriptionEn.max}
            </span>
          </div>
          <textarea
            aria-label={isFa ? 'توضیحات متای انگلیسی' : 'Meta description in English'}
            rows={3}
            dir="ltr"
            className={INPUT_CLASS}
            maxLength={SITE_SETTINGS_LIMITS.metaDescriptionEn.max}
            value={draft.metaDescriptionEn}
            onChange={(e) => updateField('metaDescriptionEn', e.target.value)}
          />
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label className="block text-[11px] font-medium text-slate-300">
              {isFa ? 'توضیحات متا (فارسی)' : 'Meta description (Persian)'}
            </label>
            <span className="font-mono text-[10px] tabular-nums text-slate-500">
              {draft.metaDescriptionFa.length}/{SITE_SETTINGS_LIMITS.metaDescriptionFa.max}
            </span>
          </div>
          <textarea
            aria-label={isFa ? 'توضیحات متای فارسی' : 'Meta description in Persian'}
            rows={3}
            dir="rtl"
            className={INPUT_CLASS}
            maxLength={SITE_SETTINGS_LIMITS.metaDescriptionFa.max}
            value={draft.metaDescriptionFa}
            onChange={(e) => updateField('metaDescriptionFa', e.target.value)}
          />
        </div>
      </div>
    </div>

    <div className="border border-slate-800 bg-[#050914] p-4">
      <p className="text-xs font-semibold text-white">
        {isFa ? 'فایل رزومه (CV)' : 'CV Download'}
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
        {isFa
          ? 'آدرس فایل و نامی که هنگام دانلود پیشنهاد می‌شود.'
          : 'File URL and the filename suggested on download.'}
      </p>
      <div className="mt-3 space-y-3">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-300">
            {isFa ? 'آدرس فایل رزومه' : 'CV file URL'}
          </label>
          <input
            aria-label={isFa ? 'آدرس فایل رزومه برای دانلود' : 'Resume download file URL'}
            type="text"
            dir="ltr"
            placeholder="/Parsa_Vakili_Resume.pdf"
            className={INPUT_CLASS}
            maxLength={SITE_SETTINGS_LIMITS.cvUrl.max}
            value={draft.cvUrl}
            onChange={(e) => updateField('cvUrl', e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-300">
            {isFa ? 'نام فایل هنگام دانلود' : 'Download filename'}
          </label>
          <input
            aria-label={isFa ? 'نام فایل برای دانلود رزومه' : 'Resume download filename'}
            type="text"
            dir="ltr"
            className={INPUT_CLASS}
            maxLength={SITE_SETTINGS_LIMITS.cvFilename.max}
            value={draft.cvFilename}
            onChange={(e) => updateField('cvFilename', e.target.value)}
          />
        </div>
      </div>
    </div>

    <div className="border border-slate-800 bg-[#050914] p-4">
      <p className="text-xs font-semibold text-white">
        {isFa ? 'متن راهنمای پرداخت در صفحه سفارش' : 'Payment instructions shown to customers'}
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
        {isFa
          ? 'اگر خالی باشد، متن پیش‌فرض نمایش داده می‌شود.'
          : 'Leave empty to keep the built-in default text.'}
      </p>
      <div className="mt-3 space-y-3">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-300">
            {isFa ? 'متن (انگلیسی)' : 'Instructions (English)'}
          </label>
          <textarea
            aria-label={isFa ? 'دستورالعمل پرداخت به انگلیسی' : 'Payment instructions in English'}
            rows={3}
            className={INPUT_CLASS}
            maxLength={800}
            value={draft.shopPaymentInstructionsEn}
            onChange={(e) => updateField('shopPaymentInstructionsEn', e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-300">
            {isFa ? 'متن (فارسی)' : 'Instructions (Persian)'}
          </label>
          <textarea
            aria-label={isFa ? 'دستورالعمل پرداخت به فارسی' : 'Payment instructions in Persian'}
            rows={3}
            dir="rtl"
            className={INPUT_CLASS}
            maxLength={800}
            value={draft.shopPaymentInstructionsFa}
            onChange={(e) => updateField('shopPaymentInstructionsFa', e.target.value)}
          />
        </div>
      </div>
    </div>
  </div>
);
