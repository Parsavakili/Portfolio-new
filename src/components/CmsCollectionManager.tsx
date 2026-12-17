import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { mergeCmsItems } from '../cms/cmsMerger';
import {
  CMS_ITEM_LIMITS,
  createBlankCmsItem,
  type CmsItemKind,
  type CmsItemRecord,
} from '../cms/cmsTypes';

/** Field-by-field report of values that sanitizeCmsItemPayload would clip. */
function describeClippedFields(record: CmsItemRecord): string[] {
  const notes: string[] = [];
  const checkText = (label: string, value: string, max: number) => {
    if (value.length > max) notes.push(`${label} (${value.length}/${max})`);
  };
  checkText('titleEn', record.titleEn, CMS_ITEM_LIMITS.titleMax);
  checkText('titleFa', record.titleFa, CMS_ITEM_LIMITS.titleMax);
  checkText('subtitleEn', record.subtitleEn, CMS_ITEM_LIMITS.subtitleMax);
  checkText('subtitleFa', record.subtitleFa, CMS_ITEM_LIMITS.subtitleMax);
  checkText('bodyEn', record.bodyEn, CMS_ITEM_LIMITS.bodyMax);
  checkText('bodyFa', record.bodyFa, CMS_ITEM_LIMITS.bodyMax);
  checkText('metaEn', record.metaEn, CMS_ITEM_LIMITS.metaMax);
  checkText('metaFa', record.metaFa, CMS_ITEM_LIMITS.metaMax);
  checkText('extraEn', record.extraEn, CMS_ITEM_LIMITS.extraMax);
  checkText('extraFa', record.extraFa, CMS_ITEM_LIMITS.extraMax);
  checkText('imageUrl', record.imageUrl, CMS_ITEM_LIMITS.urlMax);
  checkText('linkUrl', record.linkUrl, CMS_ITEM_LIMITS.urlMax);
  if (record.bulletsEn.length > CMS_ITEM_LIMITS.bulletsMax)
    notes.push(`bulletsEn (${record.bulletsEn.length}/${CMS_ITEM_LIMITS.bulletsMax})`);
  if (record.bulletsFa.length > CMS_ITEM_LIMITS.bulletsMax)
    notes.push(`bulletsFa (${record.bulletsFa.length}/${CMS_ITEM_LIMITS.bulletsMax})`);
  if (record.tags.length > CMS_ITEM_LIMITS.tagsMax)
    notes.push(`tags (${record.tags.length}/${CMS_ITEM_LIMITS.tagsMax})`);
  return notes;
}
import { getDefaultCmsItems } from '../i18n/translations';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';

interface CmsCollectionManagerProps {
  kind: CmsItemKind;
  isFa: boolean;
}

interface FieldSchema {
  titleLabel: [string, string];
  subtitleLabel?: [string, string];
  metaLabel?: [string, string];
  extraLabel?: [string, string];
  bodyLabel?: [string, string];
  bodyHint?: [string, string];
  bulletsLabel?: [string, string];
  tagsLabel?: [string, string];
  imageLabel?: [string, string];
  linkLabel?: [string, string];
  badgeMode?: 'none' | 'projectCategory' | 'languageLevel' | 'credentialId';
  badgeLabel?: [string, string];
  showFeatured?: boolean;
  singular: [string, string];
}

const KIND_SCHEMAS: Record<CmsItemKind, FieldSchema> = {
  project: {
    singular: ['Project', 'پروژه'],
    titleLabel: ['Project Title', 'عنوان پروژه'],
    subtitleLabel: ['Organization / Client', 'سازمان / کارفرما'],
    bodyLabel: ['Short Tagline', 'توضیح کوتاه (Tagline)'],
    bulletsLabel: [
      'Engineering Highlights (one per line, optional "Label: detail")',
      'ویژگی‌های فنی (هر خط یک مورد؛ اختیاری «عنوان: توضیح»)',
    ],
    tagsLabel: ['Tech Stack (comma-separated)', 'تکنولوژی‌ها (جداشده با کاما)'],
    imageLabel: ['Cover Image URL', 'لینک تصویر اصلی'],
    badgeMode: 'projectCategory',
    badgeLabel: ['Category', 'دسته‌بندی'],
    showFeatured: true,
  },
  experience: {
    singular: ['Experience', 'سابقه کاری'],
    titleLabel: ['Job Role / Title', 'سمت / عنوان شغلی'],
    subtitleLabel: ['Company / Institution', 'شرکت / سازمان'],
    metaLabel: ['Duration (e.g. Jul 2026 – Oct 2026)', 'بازه زمانی'],
    extraLabel: ['Location', 'موقعیت مکانی'],
    bulletsLabel: [
      'Responsibilities & Achievements (one per line)',
      'شرح وظایف و دستاوردها (هر خط یک مورد)',
    ],
    bodyLabel: [
      'TA Courses (optional: Course | Period | Instructor per line)',
      'دروس حل تمرین (اختیاری: هر خط نام درس | بازه | استاد)',
    ],
    tagsLabel: ['Key Skills / Tools (comma-separated)', 'مهارت‌ها و ابزارها (با کاما)'],
    badgeMode: 'none',
  },
  workshop: {
    singular: ['Workshop', 'کارگاه'],
    titleLabel: ['Workshop Title', 'عنوان کارگاه'],
    subtitleLabel: ['Host / Organizer', 'برگزارکننده'],
    metaLabel: ['Your Role (e.g. Instructor)', 'نقش شما (مثلاً مدرس)'],
    extraLabel: ['Format & Duration', 'قالب و مدت برگزاری'],
    bodyLabel: ['Description', 'توضیحات کارگاه'],
    imageLabel: ['Poster Image URL', 'لینک پوستر کارگاه'],
    badgeMode: 'none',
  },
  certification: {
    singular: ['Certification', 'گواهینامه'],
    titleLabel: ['Certificate Title', 'عنوان گواهینامه'],
    subtitleLabel: ['Issuer', 'صادرکننده'],
    metaLabel: ['Issue Date', 'تاریخ صدور'],
    extraLabel: ['Instructor (optional)', 'مدرس (اختیاری)'],
    imageLabel: ['Certificate Image URL', 'لینک تصویر مدرک'],
    linkLabel: ['Verification URL (optional)', 'لینک استعلام مدرک (اختیاری)'],
    badgeMode: 'credentialId',
    badgeLabel: ['Credential ID (optional)', 'شناسه مدرک (اختیاری)'],
  },
  skillGroup: {
    singular: ['Skill Group', 'گروه مهارتی'],
    titleLabel: ['Group Title', 'عنوان دسته مهارت'],
    subtitleLabel: ['Subtitle', 'زیرعنوان توضیحی'],
    tagsLabel: ['Skills List (comma-separated)', 'فهرست مهارت‌ها (جداشده با کاما)'],
    badgeMode: 'none',
  },
  education: {
    singular: ['Education', 'مقطع تحصیلی'],
    titleLabel: ['University / School', 'دانشگاه / مدرسه'],
    extraLabel: ['Sub-Institution (optional)', 'واحد یا دبیرستان (اختیاری)'],
    subtitleLabel: ['Degree / Major', 'مقطع و رشته'],
    metaLabel: ['Timeline / GPA', 'سال تحصیل یا معدل'],
    bodyLabel: ['Focus & Details', 'توضیحات و گرایش'],
    badgeMode: 'none',
  },
  language: {
    singular: ['Language', 'زبان'],
    titleLabel: ['Language Name', 'نام زبان'],
    subtitleLabel: ['Proficiency Label', 'سطح تسلط'],
    badgeMode: 'languageLevel',
    badgeLabel: ['Proficiency Level (1–5)', 'سطح تسلط (۱ تا ۵)'],
  },
  kpi: {
    singular: ['Highlight KPI', 'آمار شاخص'],
    metaLabel: ['Metric Value (e.g. 3.5+ Years)', 'مقدار شاخص (مثلاً +۳.۵ سال)'],
    titleLabel: ['KPI Title', 'عنوان شاخص'],
    subtitleLabel: ['Short Detail', 'توضیح کوتاه'],
    badgeMode: 'none',
  },
  testimonial: {
    singular: ['Recommendation', 'توصیه‌نامه'],
    titleLabel: ['Author Name', 'نام نویسنده'],
    subtitleLabel: ['Author Role & Company', 'سمت و شرکت'],
    extraLabel: ['Relationship (e.g. Direct Manager)', 'نسبت کاری (مثلاً مدیر مستقیم)'],
    metaLabel: ['Date', 'تاریخ'],
    bodyLabel: ['Quote Text (separate paragraphs with blank line)', 'متن توصیه‌نامه (پاراگراف‌ها با یک خط خالی جدا شوند)'],
    imageLabel: ['Organization Logo / Avatar URL', 'لینک لوگو یا تصویر'],
    badgeMode: 'none',
  },
  customSection: {
    singular: ['Custom Section', 'بخش سفارشی'],
    metaLabel: ['Eyebrow / Kicker (optional)', 'برچسب بالایی (اختیاری)'],
    titleLabel: ['Section Heading', 'تیتر اصلی بخش'],
    subtitleLabel: ['Subtitle / Lead', 'زیرتیتر توضیحی'],
    bodyLabel: ['Body Content (paragraphs separated by blank line)', 'متن اصلی (پاراگراف‌ها با خط خالی)'],
    bulletsLabel: ['Bullet List (one item per line)', 'لیست نکات (هر خط یک مورد)'],
    tagsLabel: ['Tags / Keywords (comma-separated)', 'برچسب‌ها (جداشده با کاما)'],
    imageLabel: ['Optional Visual / Photo URL', 'لینک تصویر (اختیاری)'],
    extraLabel: ['CTA Button Label (optional)', 'متن دکمه لینک (اختیاری)'],
    linkLabel: ['CTA Destination URL (optional)', 'آدرس لینک دکمه (اختیاری)'],
    badgeMode: 'none',
    showFeatured: true,
  },
};


const INPUT_CLASS =
  'w-full border border-slate-700/80 bg-[#050914] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none';
const TEXTAREA_CLASS =
  'w-full border border-slate-700/80 bg-[#050914] px-3 py-2 text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none';

function linesToArray(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

function csvToArray(text: string): string[] {
  return text
    .split(/[,،\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export const CmsCollectionManager: React.FC<CmsCollectionManagerProps> = ({
  kind,
  isFa,
}) => {
  const cmsItemsMap = useSiteSettingsStore((s) => s.cmsItemsMap);
  const savedCategories = useSiteSettingsStore(
    (s) => s.settings.projectCategories
  );

  // Project categories come from the admin panel, so a newly added category is
  // immediately selectable here.
  const projectCategoryOptions = useMemo(
    () =>
      savedCategories.map((c) => ({
        value: c.name,
        en: c.labelEn,
        fa: c.labelFa,
      })),
    [savedCategories]
  );
  const cmsBusy = useSiteSettingsStore((s) => s.cmsBusy);
  const saveCmsItem = useSiteSettingsStore((s) => s.saveCmsItem);
  const deleteCmsItem = useSiteSettingsStore((s) => s.deleteCmsItem);
  const restoreCmsItem = useSiteSettingsStore((s) => s.restoreCmsItem);
  const swapCmsItemOrder = useSiteSettingsStore((s) => s.swapCmsItemOrder);

  const schema = KIND_SCHEMAS[kind];
  const label = (pair: [string, string]) => (isFa ? pair[1] : pair[0]);

  const defaultsForKind = useMemo(
    () => getDefaultCmsItems().filter((d) => d.kind === kind),
    [kind]
  );

  const activeItems = useMemo(
    () =>
      mergeCmsItems(getDefaultCmsItems(), cmsItemsMap, true).filter(
        (item) => item.kind === kind
      ),
    [cmsItemsMap, kind]
  );

  const deletedBuiltIns = useMemo(
    () =>
      defaultsForKind.filter((def) => cmsItemsMap[def.id]?.deleted === true),
    [defaultsForKind, cmsItemsMap]
  );

  const [editing, setEditing] = useState<CmsItemRecord | null>(null);
  const [bulletsEnText, setBulletsEnText] = useState('');
  const [bulletsFaText, setBulletsFaText] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [clipConfirmFields, setClipConfirmFields] = useState<string[] | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  };

  const openEditor = (record: CmsItemRecord) => {
    setEditing({ ...record });
    setBulletsEnText(record.bulletsEn.join('\n'));
    setBulletsFaText(record.bulletsFa.join('\n'));
    setTagsText(record.tags.join(', '));
    setConfirmDeleteId(null);
    setClipConfirmFields(null);
  };

  const handleAddNew = () => {
    const maxSort = activeItems.reduce((m, it) => Math.max(m, it.sortOrder), 0);
    const blank = createBlankCmsItem(kind, maxSort + 10);
    openEditor(blank);
  };

  const commitEditorRecord = async (record: CmsItemRecord) => {
    const ok = await saveCmsItem(record);
    if (ok) {
      setEditing(null);
      setClipConfirmFields(null);
      showToast(isFa ? 'تغییرات با موفقیت ذخیره شد.' : 'Item saved live.');
    }
  };

  const handleSaveEditor = async () => {
    if (!editing) return;
    const nextRecord: CmsItemRecord = {
      ...editing,
      bulletsEn: linesToArray(bulletsEnText),
      bulletsFa: linesToArray(bulletsFaText),
      tags: csvToArray(tagsText),
    };
    const clipped = describeClippedFields(nextRecord);
    if (clipped.length > 0 && !clipConfirmFields) {
      setClipConfirmFields(clipped);
      return;
    }
    await commitEditorRecord(nextRecord);
  };

  const handleTogglePublic = async (item: CmsItemRecord) => {
    const ok = await saveCmsItem({ ...item, isPublic: !item.isPublic });
    if (ok) {
      showToast(
        !item.isPublic
          ? isFa
            ? 'آیتم در سایت منتشر شد.'
            : 'Item published.'
          : isFa
            ? 'آیتم مخفی (پیش‌نویس) شد.'
            : 'Item hidden as draft.'
      );
    }
  };

  const handleConfirmDelete = async (item: CmsItemRecord) => {
    const ok = await deleteCmsItem(item);
    if (ok) {
      setConfirmDeleteId(null);
      showToast(isFa ? 'آیتم حذف شد.' : 'Item deleted.');
    }
  };

  const handleRestore = async (id: string) => {
    const ok = await restoreCmsItem(id);
    if (ok) {
      showToast(isFa ? 'آیتم پیش‌فرض بازیابی شد.' : 'Default item restored.');
    }
  };

  // -------------------------------------------------------------------------
  // INLINE ADD / EDIT VIEW
  // -------------------------------------------------------------------------
  if (editing) {
    const isNew = !editing.isBuiltIn && !cmsItemsMap[editing.id];
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="inline-flex h-8 items-center gap-1.5 border border-slate-700 bg-[#050914] px-2.5 text-xs text-slate-200 transition-colors hover:border-cyan-500 hover:text-cyan-500"
            >
              {isFa ? (
                <ArrowRight className="h-3.5 w-3.5" />
              ) : (
                <ArrowLeft className="h-3.5 w-3.5" />
              )}
              {isFa ? 'بازگشت به لیست' : 'Back to List'}
            </button>
            <h3 className="text-sm font-bold text-white">
              {isNew
                ? isFa
                  ? `افزودن ${label(schema.singular)} جدید`
                  : `Add New ${label(schema.singular)}`
                : isFa
                  ? `ویرایش ${label(schema.singular)}`
                  : `Edit ${label(schema.singular)}`}
            </h3>
          </div>

          <div className="flex items-center gap-2">
            {editing.isBuiltIn && editing.isOverridden && (
              <button
                type="button"
                disabled={cmsBusy}
                onClick={async () => {
                  await handleRestore(editing.id);
                  setEditing(null);
                }}
                className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap border border-amber-500/40 bg-amber-500/10 px-2.5 text-xs text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {isFa ? 'بازگشت به پیش‌فرض' : 'Reset Default'}
              </button>
            )}
            <button
              type="button"
              disabled={cmsBusy}
              onClick={handleSaveEditor}
              className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap bg-cyan-500 px-3.5 text-xs font-semibold text-[#02040a] transition-colors hover:bg-cyan-300 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {cmsBusy
                ? isFa
                  ? 'در حال ذخیره...'
                  : 'Saving...'
                : isFa
                  ? 'ذخیره در سایت'
                  : 'Save Item'}
            </button>
          </div>
        </div>

        {clipConfirmFields && clipConfirmFields.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
            <div className="space-y-1">
              <p className="font-semibold">
                {isFa
                  ? 'برخی فیلدها از سقف کاراکتر مجاز بیشترند و هنگام ذخیره کوتاه می‌شوند:'
                  : 'Some fields exceed maximum length and will be trimmed on save:'}
              </p>
              <p dir="ltr" className="font-mono text-[11px] text-amber-300">
                {clipConfirmFields.join(' · ')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={cmsBusy}
                onClick={() => {
                  if (!editing) return;
                  void commitEditorRecord({
                    ...editing,
                    bulletsEn: linesToArray(bulletsEnText),
                    bulletsFa: linesToArray(bulletsFaText),
                    tags: csvToArray(tagsText),
                  });
                }}
                className="h-8 whitespace-nowrap bg-amber-400 px-3 text-xs font-semibold text-[#02040a] hover:bg-amber-300"
              >
                {isFa ? 'تأیید و ذخیره کوتاه‌شده' : 'Trim & Save Anyway'}
              </button>
              <button
                type="button"
                onClick={() => setClipConfirmFields(null)}
                className="h-8 border border-slate-700 bg-[#050914] px-2.5 text-xs text-slate-200 hover:text-white"
              >
                {isFa ? 'بازگشت برای اصلاح' : 'Go Back & Edit'}
              </button>
            </div>
          </div>
        )}

        {/* Status / Visibility / Order Row */}
        <div className="grid gap-3 border-b border-slate-800/80 pb-4 sm:grid-cols-3">
          <label className="flex items-center justify-between gap-2 border border-slate-800 bg-[#050914] px-3 py-2 text-xs">
            <span className="text-slate-300">
              {isFa ? 'نمایش عمومی در سایت' : 'Visible to Visitors'}
            </span>
            <input
              type="checkbox"
              checked={editing.isPublic}
              onChange={(e) =>
                setEditing({ ...editing, isPublic: e.target.checked })
              }
              className="h-4 w-4 accent-cyan-500"
            />
          </label>

          {schema.showFeatured && (
            <label className="flex items-center justify-between gap-2 border border-slate-800 bg-[#050914] px-3 py-2 text-xs">
              <span className="text-slate-300">
                {isFa ? 'آیتم ویژه (Featured)' : 'Featured Highlight'}
              </span>
              <input
                type="checkbox"
                checked={editing.featured}
                onChange={(e) =>
                  setEditing({ ...editing, featured: e.target.checked })
                }
                className="h-4 w-4 accent-[#10B981]"
              />
            </label>
          )}

          <label className="flex items-center justify-between gap-2 border border-slate-800 bg-[#050914] px-3 py-2 text-xs">
            <span className="whitespace-nowrap text-slate-300">
              {isFa ? 'ترتیب نمایش' : 'Sort Order'}
            </span>
            <input
              type="number"
              min={CMS_ITEM_LIMITS.sortOrderMin}
              max={CMS_ITEM_LIMITS.sortOrderMax}
              dir="ltr"
              value={editing.sortOrder}
              onChange={(e) =>
                setEditing({
                  ...editing,
                  sortOrder: Number(e.target.value) || 0,
                })
              }
              className="w-20 border border-slate-700 bg-[#090F1E] px-2 py-1 text-center font-mono text-xs text-white"
            />
          </label>
        </div>

        {/* Badge / Category / Language Level Selector */}
        {schema.badgeMode === 'projectCategory' && (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              {label(schema.badgeLabel!)}
            </label>
            <select
              aria-label={label(schema.badgeLabel!)}
              value={
                editing.badge ||
                projectCategoryOptions[0]?.value ||
                'Hardware & Automotive'
              }
              onChange={(e) =>
                setEditing({ ...editing, badge: e.target.value })
              }
              className="lg-select w-full py-2 text-sm"
            >
              {projectCategoryOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {isFa ? opt.fa : opt.en}
                </option>
              ))}
            </select>
          </div>
        )}

        {schema.badgeMode === 'languageLevel' && (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              {label(schema.badgeLabel!)}
            </label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((lvl) => {
                const active = Number(editing.badge || '3') === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() =>
                      setEditing({ ...editing, badge: String(lvl) })
                    }
                    className={`h-8 w-10 border font-mono text-xs font-semibold transition-colors ${
                      active
                        ? 'border-cyan-500 bg-cyan-500/20 text-cyan-500'
                        : 'border-slate-700 bg-[#050914] text-slate-400 hover:text-white'
                    }`}
                  >
                    {lvl}/5
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {schema.badgeMode === 'credentialId' && (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              {label(schema.badgeLabel!)}
            </label>
            <input
              type="text"
              aria-label={label(schema.badgeLabel!)}
              dir="ltr"
              maxLength={CMS_ITEM_LIMITS.badgeMax}
              value={editing.badge}
              onChange={(e) =>
                setEditing({ ...editing, badge: e.target.value })
              }
              className={INPUT_CLASS}
            />
          </div>
        )}

        {/* Meta (when used as KPI metric or Kicker, put up top!) */}
        {schema.metaLabel && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                {label(schema.metaLabel)} (English)
              </label>
              <input
                aria-label={`${label(schema.metaLabel!)}
                (English)`}                type="text"
                dir="ltr"
                maxLength={CMS_ITEM_LIMITS.metaMax}
                value={editing.metaEn}
                onChange={(e) =>
                  setEditing({ ...editing, metaEn: e.target.value })
                }
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                {label(schema.metaLabel)} (فارسی)
              </label>
              <input
                aria-label={`${label(schema.metaLabel!)}
                (فارسی)`}                type="text"
                dir="rtl"
                maxLength={CMS_ITEM_LIMITS.metaMax}
                value={editing.metaFa}
                onChange={(e) =>
                  setEditing({ ...editing, metaFa: e.target.value })
                }
                className={INPUT_CLASS}
              />
            </div>
          </div>
        )}

        {/* Primary Title EN / FA */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              {label(schema.titleLabel)} (English)
            </label>
            <input
              aria-label={`${label(schema.titleLabel)}
              (English)`}              type="text"
              dir="ltr"
              maxLength={CMS_ITEM_LIMITS.titleMax}
              value={editing.titleEn}
              onChange={(e) =>
                setEditing({ ...editing, titleEn: e.target.value })
              }
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              {label(schema.titleLabel)} (فارسی)
            </label>
            <input
              aria-label={`${label(schema.titleLabel)}
              (فارسی)`}              type="text"
              dir="rtl"
              maxLength={CMS_ITEM_LIMITS.titleMax}
              value={editing.titleFa}
              onChange={(e) =>
                setEditing({ ...editing, titleFa: e.target.value })
              }
              className={INPUT_CLASS}
            />
          </div>
        </div>

        {/* Subtitle EN / FA */}
        {schema.subtitleLabel && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                {label(schema.subtitleLabel)} (English)
              </label>
              <input
                aria-label={`${label(schema.subtitleLabel!)}
                (English)`}                type="text"
                dir="ltr"
                maxLength={CMS_ITEM_LIMITS.subtitleMax}
                value={editing.subtitleEn}
                onChange={(e) =>
                  setEditing({ ...editing, subtitleEn: e.target.value })
                }
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                {label(schema.subtitleLabel)} (فارسی)
              </label>
              <input
                aria-label={`${label(schema.subtitleLabel!)}
                (فارسی)`}                type="text"
                dir="rtl"
                maxLength={CMS_ITEM_LIMITS.subtitleMax}
                value={editing.subtitleFa}
                onChange={(e) =>
                  setEditing({ ...editing, subtitleFa: e.target.value })
                }
                className={INPUT_CLASS}
              />
            </div>
          </div>
        )}

        {/* Extra EN / FA */}
        {schema.extraLabel && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                {label(schema.extraLabel)} (English)
              </label>
              <input
                aria-label={`${label(schema.extraLabel!)}
                (English)`}                type="text"
                dir="ltr"
                maxLength={CMS_ITEM_LIMITS.extraMax}
                value={editing.extraEn}
                onChange={(e) =>
                  setEditing({ ...editing, extraEn: e.target.value })
                }
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                {label(schema.extraLabel)} (فارسی)
              </label>
              <input
                aria-label={`${label(schema.extraLabel!)}
                (فارسی)`}                type="text"
                dir="rtl"
                maxLength={CMS_ITEM_LIMITS.extraMax}
                value={editing.extraFa}
                onChange={(e) =>
                  setEditing({ ...editing, extraFa: e.target.value })
                }
                className={INPUT_CLASS}
              />
            </div>
          </div>
        )}

        {/* Body EN / FA */}
        {schema.bodyLabel && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                {label(schema.bodyLabel)} (English)
              </label>
              <textarea
                aria-label={`${label(schema.bodyLabel!)}
                (English)`}                rows={4}
                dir="ltr"
                maxLength={CMS_ITEM_LIMITS.bodyMax}
                value={editing.bodyEn}
                onChange={(e) =>
                  setEditing({ ...editing, bodyEn: e.target.value })
                }
                className={TEXTAREA_CLASS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                {label(schema.bodyLabel)} (فارسی)
              </label>
              <textarea
                aria-label={`${label(schema.bodyLabel!)}
                (فارسی)`}                rows={4}
                dir="rtl"
                maxLength={CMS_ITEM_LIMITS.bodyMax}
                value={editing.bodyFa}
                onChange={(e) =>
                  setEditing({ ...editing, bodyFa: e.target.value })
                }
                className={TEXTAREA_CLASS}
              />
            </div>
          </div>
        )}

        {/* Bullets EN / FA */}
        {schema.bulletsLabel && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                {label(schema.bulletsLabel)} (English)
              </label>
              <textarea
                aria-label={`${label(schema.bulletsLabel!)}
                (English)`}                rows={4}
                dir="ltr"
                value={bulletsEnText}
                onChange={(e) => setBulletsEnText(e.target.value)}
                className={TEXTAREA_CLASS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                {label(schema.bulletsLabel)} (فارسی)
              </label>
              <textarea
                aria-label={`${label(schema.bulletsLabel!)}
                (فارسی)`}                rows={4}
                dir="rtl"
                value={bulletsFaText}
                onChange={(e) => setBulletsFaText(e.target.value)}
                className={TEXTAREA_CLASS}
              />
            </div>
          </div>
        )}

        {/* Tags */}
        {schema.tagsLabel && (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              {label(schema.tagsLabel)}
            </label>
            <input
              aria-label={label(schema.tagsLabel!)}
              type="text"
              dir="ltr"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="STM32, CAN Bus, Altium Designer, C/C++"
              className={INPUT_CLASS}
            />
          </div>
        )}

        {/* Image URL + Link URL */}
        {(schema.imageLabel || schema.linkLabel) && (
          <div className="grid gap-3 sm:grid-cols-2">
            {schema.imageLabel && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  {label(schema.imageLabel)}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    aria-label={label(schema.imageLabel!)}
                    type="text"
                    dir="ltr"
                    maxLength={CMS_ITEM_LIMITS.urlMax}
                    value={editing.imageUrl}
                    onChange={(e) =>
                      setEditing({ ...editing, imageUrl: e.target.value })
                    }
                    placeholder="https://... or /assets/..."
                    className={INPUT_CLASS}
                  />
                  {editing.imageUrl.trim() && (
                    <img
                      src={editing.imageUrl}
                      alt=""
                      className="h-9 w-9 shrink-0 border border-slate-700 object-cover"
                    />
                  )}
                </div>
              </div>
            )}

            {schema.linkLabel && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  {label(schema.linkLabel)}
                </label>
                <input
                  aria-label={label(schema.linkLabel!)}
                  type="text"
                  dir="ltr"
                  maxLength={CMS_ITEM_LIMITS.urlMax}
                  value={editing.linkUrl}
                  onChange={(e) =>
                    setEditing({ ...editing, linkUrl: e.target.value })
                  }
                  placeholder="https://..."
                  className={INPUT_CLASS}
                />
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // COLLECTION LIST VIEW (Add / Edit / Delete / Hide / Reorder / Restore)
  // -------------------------------------------------------------------------
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <p className="text-xs text-slate-400">
            {isFa
              ? `${activeItems.length} مورد فعال — امکان افزودن، ویرایش، مرتب‌سازی، مخفی‌سازی و حذف کامل`
              : `${activeItems.length} active item(s) — Add, Edit, Reorder, Hide, or Delete anytime`}
          </p>
        </div>

        <button
          type="button"
          disabled={cmsBusy}
          onClick={handleAddNew}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap bg-cyan-500 px-3 text-xs font-semibold text-[#02040a] transition-colors hover:bg-cyan-300 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          {isFa
            ? `افزودن ${label(schema.singular)} جدید`
            : `Add ${label(schema.singular)}`}
        </button>
      </div>

      {toast && (
        <div className="flex items-center gap-2 border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          <Check className="h-3.5 w-3.5 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {activeItems.length === 0 ? (
        <div className="border border-dashed border-slate-800 bg-[#050914] p-6 text-center text-xs text-slate-400">
          {isFa
            ? `هنوز هیچ ${label(schema.singular)} ثبت نشده است. روی دکمه افزودن کلیک کنید.`
            : `No ${label(schema.singular).toLowerCase()} items yet. Click Add to create one.`}
        </div>
      ) : (
        <div className="divide-y divide-slate-800/80 border border-slate-800 bg-[#050914]">
          {activeItems.map((item, idx) => {
            const displayTitle = isFa
              ? item.titleFa || item.titleEn || item.id
              : item.titleEn || item.titleFa || item.id;
            const displaySub = isFa
              ? item.subtitleFa || item.subtitleEn || item.metaFa || item.metaEn
              : item.subtitleEn || item.subtitleFa || item.metaEn || item.metaFa;
            const isConfirming = confirmDeleteId === item.id;

            return (
              <div
                key={item.id}
                className="flex flex-col gap-2 px-3.5 py-3 transition-colors hover:bg-[#081022] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-xs font-semibold text-white">
                      {displayTitle}
                    </span>
                    {!item.isPublic && (
                      <span className="border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                        {isFa ? 'پیش‌نویس مخفی' : 'Hidden Draft'}
                      </span>
                    )}
                    {!item.isBuiltIn ? (
                      <span className="border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                        {isFa ? 'سفارشی' : 'Custom'}
                      </span>
                    ) : item.isOverridden ? (
                      <span className="border border-cyan-500/40 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-medium text-cyan-300">
                        {isFa ? 'ویرایش‌شده' : 'Edited'}
                      </span>
                    ) : null}
                  </div>
                  {displaySub && (
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">
                      {displaySub}
                    </p>
                  )}
                </div>

                {isConfirming ? (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={cmsBusy}
                      onClick={() => handleConfirmDelete(item)}
                      className="h-7 whitespace-nowrap border border-rose-500/60 bg-rose-500/20 px-2.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/30 disabled:opacity-50"
                    >
                      {isFa ? 'تأیید حذف' : 'Confirm Delete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="h-7 whitespace-nowrap border border-slate-700 bg-[#090F1E] px-2 text-[11px] text-slate-300 hover:text-white"
                    >
                      {isFa ? 'انصراف' : 'Cancel'}
                    </button>
                  </div>
                ) : (
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={cmsBusy || idx === 0}
                      onClick={() =>
                        swapCmsItemOrder(item, activeItems[idx - 1])
                      }
                      title={isFa ? 'انتقال به بالا' : 'Move up'}
                      className="inline-flex h-7 w-7 items-center justify-center border border-slate-800 bg-[#090F1E] text-slate-300 hover:border-cyan-500 hover:text-cyan-500 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={cmsBusy || idx === activeItems.length - 1}
                      onClick={() =>
                        swapCmsItemOrder(item, activeItems[idx + 1])
                      }
                      title={isFa ? 'انتقال به پایین' : 'Move down'}
                      className="inline-flex h-7 w-7 items-center justify-center border border-slate-800 bg-[#090F1E] text-slate-300 hover:border-cyan-500 hover:text-cyan-500 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={cmsBusy}
                      onClick={() => handleTogglePublic(item)}
                      title={
                        item.isPublic
                          ? isFa
                            ? 'مخفی کردن از سایت'
                            : 'Hide from site'
                          : isFa
                            ? 'انتشار در سایت'
                            : 'Publish on site'
                      }
                      className={`inline-flex h-7 w-7 items-center justify-center border bg-[#090F1E] transition-colors ${
                        item.isPublic
                          ? 'border-slate-800 text-emerald-400 hover:border-emerald-400'
                          : 'border-amber-500/40 text-amber-300 hover:border-amber-300'
                      }`}
                    >
                      {item.isPublic ? (
                        <Eye className="h-3.5 w-3.5" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={cmsBusy}
                      onClick={() => openEditor(item)}
                      title={isFa ? 'ویرایش' : 'Edit'}
                      className="inline-flex h-7 items-center gap-1 border border-slate-700 bg-[#090F1E] px-2 text-[11px] font-medium text-slate-200 hover:border-cyan-500 hover:text-cyan-500"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>{isFa ? 'ویرایش' : 'Edit'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={cmsBusy}
                      onClick={() => setConfirmDeleteId(item.id)}
                      title={isFa ? 'حذف' : 'Delete'}
                      className="inline-flex h-7 w-7 items-center justify-center border border-slate-800 bg-[#090F1E] text-rose-400 hover:border-rose-500/60 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Deleted Built-In Items Restore Bar */}
      {deletedBuiltIns.length > 0 && (
        <div className="border border-slate-800 bg-[#050914] p-3">
          <p className="text-[11px] font-medium text-slate-400">
            {isFa
              ? 'موارد پیش‌فرض حذف‌شده (قابل بازیابی):'
              : 'Deleted built-in items (restorable):'}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {deletedBuiltIns.map((def) => (
              <button
                key={def.id}
                type="button"
                disabled={cmsBusy}
                onClick={() => handleRestore(def.id)}
                className="inline-flex items-center gap-1.5 border border-slate-700 bg-[#090F1E] px-2.5 py-1 text-[11px] text-slate-300 hover:border-emerald-400 hover:text-emerald-300"
              >
                <RotateCcw className="h-3 w-3" />
                <span>
                  {isFa ? def.titleFa || def.titleEn : def.titleEn || def.titleFa}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
