import React from 'react';
import {
  AlertTriangle,
  FolderKanban,
  Save,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import {
  SHOP_CATEGORY_LABELS,
  computeDiscountPercent,
} from '../../shop/shopLogic';
import type { ProductCategoryId } from '../../shop/shopTypes';
import {
  BADGE_PRESETS,
  LEAD_TIME_PRESETS,
  SHOP_ADMIN_INPUT_CLASS,
  WARRANTY_PRESETS,
  slugifyTitle,
} from './productEditorConstants';
import { ProductPhotoGallerySection } from './ProductPhotoGallerySection';
import type { ShopAdminController } from './useShopAdminController';

interface ProductEditorFormProps {
  isFa: boolean;
  ctrl: ShopAdminController;
}

export const ProductEditorForm: React.FC<ProductEditorFormProps> = ({
  isFa,
  ctrl,
}) => {
  const { editing, setEditing } = ctrl;
  if (!editing) return null;

  const discountPct = computeDiscountPercent(
    editing.priceToman,
    editing.compareAtToman
  );

  return (
    <form onSubmit={ctrl.handleSave} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <h3 className="text-sm font-bold text-white">
          {isFa ? 'ویرایش / ثبت محصول فروشگاه' : 'Edit / Create Store Product'}
        </h3>
        <button
          type="button"
          onClick={() => setEditing(null)}
          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-700 bg-[#050914] px-3 text-xs text-slate-300 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
          <span>{isFa ? 'بازگشت' : 'Cancel'}</span>
        </button>
      </div>

      {/* Optional quick-fill collapsed by default so standalone products come first */}
      <details className="rounded-xl border border-slate-800 bg-[#050914] p-3">
        <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-cyan-400">
          <FolderKanban className="h-3.5 w-3.5" />
          <span>
            {isFa
              ? 'پر کردن اختیاری از روی پروژه‌های پورتفولیو'
              : 'Optional: Quick-fill from a portfolio project'}
          </span>
        </summary>
        <select
          id="shop-project-prefill"
          aria-label={
            isFa
              ? 'پرکردن سریع محصول از پروژه نمونه‌کار'
              : 'Quick-fill product from portfolio project'
          }
          defaultValue=""
          onChange={(e) => {
            if (e.target.value) ctrl.applyProjectTemplate(e.target.value);
          }}
          className="lg-select mt-2.5 w-full py-2 text-base sm:text-xs"
        >
          <option value="">
            {isFa
              ? '— انتخاب پروژه برای پر کردن اطلاعات و تصویر —'
              : '— Select a portfolio project to prefill fields —'}
          </option>
          {ctrl.projectTemplates.map((p) => (
            <option key={p.en.id} value={p.en.id}>
              {isFa ? p.fa.title : p.en.title}
            </option>
          ))}
        </select>
      </details>

      {/* Direct Photo Uploader + Visual Gallery Manager */}
      <ProductPhotoGallerySection
        isFa={isFa}
        editing={editing}
        setEditing={setEditing}
        draftPayloadBytes={ctrl.draftPayloadBytes}
        payloadOverLimit={ctrl.payloadOverLimit}
        uploadBusy={ctrl.uploadBusy}
        uploadError={ctrl.uploadError}
        dragOver={ctrl.dragOver}
        setDragOver={ctrl.setDragOver}
        manualUrlInput={ctrl.manualUrlInput}
        setManualUrlInput={ctrl.setManualUrlInput}
        photoInputRef={ctrl.photoInputRef}
        handlePhotoFiles={ctrl.handlePhotoFiles}
        handleAddManualUrl={ctrl.handleAddManualUrl}
        setCoverPhoto={ctrl.setCoverPhoto}
        movePhoto={ctrl.movePhoto}
        removePhoto={ctrl.removePhoto}
      />

      {/* Titles */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs text-slate-300">
            {isFa ? 'نام محصول (انگلیسی) *' : 'Product Title (EN) *'}
          </label>
          <input
            aria-label={isFa ? 'نام محصول به انگلیسی' : 'Product title in English'}
            type="text"
            dir="ltr"
            required
            data-testid="admin-product-title-en"
            value={editing.titleEn}
            onChange={(e) => setEditing({ ...editing, titleEn: e.target.value })}
            className={SHOP_ADMIN_INPUT_CLASS}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-slate-300">
            {isFa ? 'نام محصول (فارسی) *' : 'Product Title (FA) *'}
          </label>
          <input
            aria-label={isFa ? 'نام محصول به فارسی' : 'Product title in Persian'}
            type="text"
            dir="rtl"
            required
            data-testid="admin-product-title-fa"
            value={editing.titleFa}
            onChange={(e) => setEditing({ ...editing, titleFa: e.target.value })}
            className={SHOP_ADMIN_INPUT_CLASS}
          />
        </div>
      </div>

      {/* Slug, SKU & Category */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-xs text-slate-300">
              {isFa ? 'شناسه یکتا (Slug)' : 'Product ID (Slug)'}
            </label>
            <button
              type="button"
              onClick={() => {
                const s = slugifyTitle(editing.titleEn);
                if (!s) return;
                setEditing({
                  ...editing,
                  id: s,
                  sku: `PV-${s.replace(/-/g, '').slice(0, 6).toUpperCase()}`,
                });
              }}
              className="inline-flex items-center gap-1 text-[10px] text-cyan-400 hover:underline"
            >
              <Sparkles className="h-3 w-3" />
              {isFa ? 'ساخت خودکار' : 'Auto'}
            </button>
          </div>
          <input
            aria-label={isFa ? 'شناسه محصول' : 'Product ID'}
            type="text"
            dir="ltr"
            required
            value={editing.id}
            onChange={(e) => setEditing({ ...editing, id: e.target.value })}
            className={SHOP_ADMIN_INPUT_CLASS}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-slate-300">SKU</label>
          <input
            aria-label={isFa ? 'شناسه انبارداری محصول (SKU)' : 'Product SKU'}
            type="text"
            dir="ltr"
            required
            value={editing.sku}
            onChange={(e) => setEditing({ ...editing, sku: e.target.value })}
            className={SHOP_ADMIN_INPUT_CLASS}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-slate-300">
            {isFa ? 'دسته‌بندی' : 'Category'}
          </label>
          <select
            aria-label={isFa ? 'دسته‌بندی محصول' : 'Product category'}
            value={editing.category}
            onChange={(e) =>
              setEditing({
                ...editing,
                category: e.target.value as ProductCategoryId,
              })
            }
            className="lg-select w-full py-2 text-base sm:text-xs"
          >
            {(
              [
                'can-automotive',
                'pcb-modules',
                'robotics-kits',
                'software-licenses',
              ] as ProductCategoryId[]
            ).map((cat) => (
              <option key={cat} value={cat}>
                {SHOP_CATEGORY_LABELS[isFa ? 'fa' : 'en'][cat]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Short Card Spec */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs text-slate-300">
            {isFa ? 'خلاصه کوتاه کارت (انگلیسی)' : 'Short Card Spec (EN)'}
          </label>
          <input
            aria-label={
              isFa
                ? 'خلاصه کارت محصول به انگلیسی'
                : 'Product card summary in English'
            }
            type="text"
            dir="ltr"
            value={editing.subtitleEn}
            onChange={(e) =>
              setEditing({ ...editing, subtitleEn: e.target.value })
            }
            className={SHOP_ADMIN_INPUT_CLASS}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-slate-300">
            {isFa ? 'خلاصه کوتاه کارت (فارسی)' : 'Short Card Spec (FA)'}
          </label>
          <input
            aria-label={
              isFa ? 'خلاصه کارت محصول به فارسی' : 'Product card summary in Persian'
            }
            type="text"
            dir="rtl"
            value={editing.subtitleFa}
            onChange={(e) =>
              setEditing({ ...editing, subtitleFa: e.target.value })
            }
            className={SHOP_ADMIN_INPUT_CLASS}
          />
        </div>
      </div>

      {/* Pricing + Compare-At Discount + Inventory */}
      <div className="space-y-3 rounded-xl border border-slate-800 bg-[#050914] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-white">
            {isFa ? 'قیمت‌گذاری، تخفیف و موجودی انبار' : 'Pricing, Discount & Stock'}
          </span>
          {discountPct > 0 && (
            <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
              {isFa ? `${discountPct}٪ تخفیف فعال` : `${discountPct}% OFF active`}
            </span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa ? 'قیمت فروش (تومان) *' : 'Price (Toman) *'}
            </label>
            <input
              aria-label={isFa ? 'قیمت به تومان' : 'Price in Toman'}
              type="number"
              min={0}
              dir="ltr"
              required
              value={editing.priceToman}
              onChange={(e) =>
                setEditing({
                  ...editing,
                  priceToman: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className={SHOP_ADMIN_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa
                ? 'قیمت قبل از تخفیف (تومان - اختیاری)'
                : 'Compare-at Toman (optional)'}
            </label>
            <input
              aria-label={
                isFa ? 'قیمت قبل از تخفیف به تومان' : 'Compare-at price in Toman'
              }
              type="number"
              min={0}
              dir="ltr"
              value={editing.compareAtToman ?? ''}
              onChange={(e) =>
                setEditing({
                  ...editing,
                  compareAtToman: e.target.value
                    ? Math.max(0, Number(e.target.value) || 0)
                    : undefined,
                })
              }
              className={SHOP_ADMIN_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa ? 'موجودی انبار *' : 'Stock Count *'}
            </label>
            <input
              aria-label={isFa ? 'تعداد موجودی انبار' : 'Inventory stock count'}
              type="number"
              min={0}
              dir="ltr"
              required
              value={editing.stockCount}
              onChange={(e) =>
                setEditing({
                  ...editing,
                  stockCount: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                })
              }
              className={SHOP_ADMIN_INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa ? 'قیمت فروش (دلار) *' : 'Price (USD) *'}
            </label>
            <input
              aria-label={isFa ? 'قیمت به دلار' : 'Price in USD'}
              type="number"
              min={0}
              step="0.5"
              dir="ltr"
              required
              value={editing.priceUsd}
              onChange={(e) =>
                setEditing({
                  ...editing,
                  priceUsd: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className={SHOP_ADMIN_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa
                ? 'قیمت قبل از تخفیف (دلار - اختیاری)'
                : 'Compare-at USD (optional)'}
            </label>
            <input
              aria-label={
                isFa ? 'قیمت قبل از تخفیف به دلار' : 'Compare-at price in USD'
              }
              type="number"
              min={0}
              step="0.5"
              dir="ltr"
              value={editing.compareAtUsd ?? ''}
              onChange={(e) =>
                setEditing({
                  ...editing,
                  compareAtUsd: e.target.value
                    ? Math.max(0, Number(e.target.value) || 0)
                    : undefined,
                })
              }
              className={SHOP_ADMIN_INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa ? 'ترتیب نمایش' : 'Sort Order'}
            </label>
            <input
              aria-label={isFa ? 'ترتیب نمایش محصول' : 'Product display order'}
              type="number"
              min={0}
              dir="ltr"
              value={editing.sortOrder}
              onChange={(e) =>
                setEditing({
                  ...editing,
                  sortOrder: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                })
              }
              className={SHOP_ADMIN_INPUT_CLASS}
            />
          </div>
        </div>
      </div>

      {/* Custom Highlight Badge */}
      <div className="space-y-2 rounded-xl border border-slate-800 bg-[#050914] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
            <Tag className="h-3.5 w-3.5 text-emerald-400" />
            {isFa ? 'نشان ویژه روی کارت (اختیاری)' : 'Product Badge Pill (optional)'}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {BADGE_PRESETS.map((b) => (
              <button
                key={b.en}
                type="button"
                onClick={() =>
                  setEditing({ ...editing, badgeEn: b.en, badgeFa: b.fa })
                }
                className="rounded-lg border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:border-cyan-500 hover:text-white"
              >
                {isFa ? b.fa : b.en}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            aria-label={isFa ? 'نشان محصول به انگلیسی' : 'Product badge in English'}
            type="text"
            dir="ltr"
            maxLength={40}
            placeholder="Badge EN (e.g. New)"
            value={editing.badgeEn ?? ''}
            onChange={(e) => setEditing({ ...editing, badgeEn: e.target.value })}
            className={SHOP_ADMIN_INPUT_CLASS}
          />
          <input
            aria-label={isFa ? 'نشان محصول به فارسی' : 'Product badge in Persian'}
            type="text"
            dir="rtl"
            maxLength={40}
            placeholder="نشان فارسی (مثلاً جدید)"
            value={editing.badgeFa ?? ''}
            onChange={(e) => setEditing({ ...editing, badgeFa: e.target.value })}
            className={SHOP_ADMIN_INPUT_CLASS}
          />
        </div>
      </div>

      {/* Lead Time & Warranty with Quick Presets */}
      <div className="space-y-2.5 rounded-xl border border-slate-800 bg-[#050914] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-white">
            {isFa ? 'زمان ارسال و گارانتی' : 'Dispatch Time & Warranty'}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {LEAD_TIME_PRESETS.map((lt) => (
              <button
                key={lt.en}
                type="button"
                onClick={() =>
                  setEditing({
                    ...editing,
                    leadTimeEn: lt.en,
                    leadTimeFa: lt.fa,
                  })
                }
                className="rounded-lg border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:border-cyan-500"
              >
                {isFa ? lt.fa : lt.en}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            aria-label={isFa ? 'زمان ارسال به انگلیسی' : 'Dispatch time in English'}
            type="text"
            dir="ltr"
            placeholder="Dispatch EN"
            value={editing.leadTimeEn}
            onChange={(e) => setEditing({ ...editing, leadTimeEn: e.target.value })}
            className={SHOP_ADMIN_INPUT_CLASS}
          />
          <input
            aria-label={isFa ? 'زمان ارسال به فارسی' : 'Dispatch time in Persian'}
            type="text"
            dir="rtl"
            placeholder="زمان ارسال (فارسی)"
            value={editing.leadTimeFa}
            onChange={(e) => setEditing({ ...editing, leadTimeFa: e.target.value })}
            className={SHOP_ADMIN_INPUT_CLASS}
          />
        </div>

        <div className="flex flex-wrap gap-1.5 pt-1">
          {WARRANTY_PRESETS.map((w) => (
            <button
              key={w.en}
              type="button"
              onClick={() =>
                setEditing({
                  ...editing,
                  warrantyEn: w.en,
                  warrantyFa: w.fa,
                })
              }
              className="rounded-lg border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:border-emerald-500"
            >
              {isFa ? w.fa : w.en}
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            aria-label={isFa ? 'گارانتی به انگلیسی' : 'Warranty in English'}
            type="text"
            dir="ltr"
            placeholder="Warranty EN"
            value={editing.warrantyEn}
            onChange={(e) => setEditing({ ...editing, warrantyEn: e.target.value })}
            className={SHOP_ADMIN_INPUT_CLASS}
          />
          <input
            aria-label={isFa ? 'گارانتی به فارسی' : 'Warranty in Persian'}
            type="text"
            dir="rtl"
            placeholder="ضمانت و پشتیبانی (فارسی)"
            value={editing.warrantyFa}
            onChange={(e) => setEditing({ ...editing, warrantyFa: e.target.value })}
            className={SHOP_ADMIN_INPUT_CLASS}
          />
        </div>
      </div>

      {/* Full Description */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs text-slate-300">
            {isFa ? 'توضیحات کامل (انگلیسی)' : 'Full Description (EN)'}
          </label>
          <textarea
            aria-label={
              isFa
                ? 'توضیحات کامل محصول به انگلیسی'
                : 'Full product description in English'
            }
            rows={3}
            dir="ltr"
            value={editing.descriptionEn}
            onChange={(e) =>
              setEditing({ ...editing, descriptionEn: e.target.value })
            }
            className={SHOP_ADMIN_INPUT_CLASS}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-slate-300">
            {isFa ? 'توضیحات کامل (فارسی)' : 'Full Description (FA)'}
          </label>
          <textarea
            aria-label={
              isFa
                ? 'توضیحات کامل محصول به فارسی'
                : 'Full product description in Persian'
            }
            rows={3}
            dir="rtl"
            value={editing.descriptionFa}
            onChange={(e) =>
              setEditing({ ...editing, descriptionFa: e.target.value })
            }
            className={SHOP_ADMIN_INPUT_CLASS}
          />
        </div>
      </div>

      {/* Technical Specs */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs text-slate-300">
            {isFa ? 'ویژگی‌های فنی (هر خط یک مورد - EN)' : 'Tech Specs (1 per line - EN)'}
          </label>
          <textarea
            aria-label={
              isFa
                ? 'ویژگی‌های فنی به انگلیسی'
                : 'Technical specifications in English'
            }
            rows={3}
            dir="ltr"
            value={ctrl.specsEnText}
            onChange={(e) => ctrl.setSpecsEnText(e.target.value)}
            className={SHOP_ADMIN_INPUT_CLASS}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-slate-300">
            {isFa ? 'ویژگی‌های فنی (هر خط یک مورد - FA)' : 'Tech Specs (1 per line - FA)'}
          </label>
          <textarea
            aria-label={
              isFa ? 'ویژگی‌های فنی به فارسی' : 'Technical specifications in Persian'
            }
            rows={3}
            dir="rtl"
            value={ctrl.specsFaText}
            onChange={(e) => ctrl.setSpecsFaText(e.target.value)}
            className={SHOP_ADMIN_INPUT_CLASS}
          />
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs text-slate-300">
          {isFa ? 'برچسب‌های جستجو (جدا شده با کاما)' : 'Search Tags (comma-separated)'}
        </label>
        <input
          aria-label={isFa ? 'برچسب‌های جستجوی محصول' : 'Product search tags'}
          type="text"
          dir="ltr"
          value={ctrl.tagsText}
          onChange={(e) => ctrl.setTagsText(e.target.value)}
          placeholder="STM32, CAN, PCB, Automotive"
          className={SHOP_ADMIN_INPUT_CLASS}
        />
      </div>

      {/* Variants Editor */}
      <div className="space-y-2 rounded-xl border border-slate-800 bg-[#050914] p-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-white">
            {isFa
              ? 'نسخه‌ها و مدل‌های قابل انتخاب (Variants)'
              : 'Product Variants / Options'}
          </span>
          <button
            type="button"
            onClick={ctrl.addVariantRow}
            className="min-h-[34px] rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-cyan-500/20"
          >
            {isFa ? '+ افزودن مدل' : '+ Add Option'}
          </button>
        </div>
        {editing.variants.map((v, idx) => (
          <div
            key={v.id}
            className="grid gap-2 border-t border-slate-800 pt-2 sm:grid-cols-5"
          >
            <input
              aria-label={
                isFa
                  ? 'برچسب گونه محصول به انگلیسی'
                  : 'Product variant label in English'
              }
              type="text"
              dir="ltr"
              placeholder="Label EN"
              value={v.labelEn}
              onChange={(e) =>
                ctrl.updateVariantRow(idx, { labelEn: e.target.value })
              }
              className={SHOP_ADMIN_INPUT_CLASS}
            />
            <input
              aria-label={
                isFa
                  ? 'برچسب گونه محصول به فارسی'
                  : 'Product variant label in Persian'
              }
              type="text"
              dir="rtl"
              placeholder="عنوان فارسی"
              value={v.labelFa}
              onChange={(e) =>
                ctrl.updateVariantRow(idx, { labelFa: e.target.value })
              }
              className={SHOP_ADMIN_INPUT_CLASS}
            />
            <input
              aria-label={
                isFa
                  ? 'تغییر قیمت گونه محصول به تومان'
                  : 'Variant price change in Toman'
              }
              type="number"
              dir="ltr"
              placeholder="+/- Toman"
              value={v.priceDeltaToman}
              onChange={(e) =>
                ctrl.updateVariantRow(idx, {
                  priceDeltaToman: Number(e.target.value) || 0,
                })
              }
              className={SHOP_ADMIN_INPUT_CLASS}
            />
            <input
              aria-label={
                isFa
                  ? 'تغییر قیمت گونه محصول به دلار'
                  : 'Variant price change in USD'
              }
              type="number"
              dir="ltr"
              placeholder="+/- USD"
              value={v.priceDeltaUsd}
              onChange={(e) =>
                ctrl.updateVariantRow(idx, {
                  priceDeltaUsd: Number(e.target.value) || 0,
                })
              }
              className={SHOP_ADMIN_INPUT_CLASS}
            />
            <button
              type="button"
              onClick={() => ctrl.removeVariantRow(idx)}
              className="min-h-[38px] rounded-xl border border-rose-500/40 px-2 text-xs text-rose-300 hover:bg-rose-500/15"
            >
              {isFa ? 'حذف' : 'Remove'}
            </button>
          </div>
        ))}
      </div>

      {/* Toggles */}
      <div className="grid gap-2.5 rounded-xl border border-slate-800 bg-[#050914] p-3 sm:grid-cols-3">
        <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-xs text-slate-200">
          <input
            type="checkbox"
            checked={editing.isPublic}
            onChange={(e) =>
              setEditing({ ...editing, isPublic: e.target.checked })
            }
            className="h-4 w-4 accent-[#10B981]"
          />
          <span>{isFa ? 'نمایش در فروشگاه عمومی' : 'Visible in public store'}</span>
        </label>
        <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-xs text-slate-200">
          <input
            type="checkbox"
            checked={editing.featured}
            onChange={(e) =>
              setEditing({ ...editing, featured: e.target.checked })
            }
            className="h-4 w-4 accent-amber-400"
          />
          <span>{isFa ? 'محصول ویژه (Spotlight)' : 'Featured Spotlight'}</span>
        </label>
        <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-xs text-slate-200">
          <input
            type="checkbox"
            checked={editing.allowReviews !== false}
            onChange={(e) =>
              setEditing({ ...editing, allowReviews: e.target.checked })
            }
            className="h-4 w-4 accent-cyan-400"
          />
          <span>{isFa ? 'امکان ثبت نظر مشتریان' : 'Allow Customer Reviews'}</span>
        </label>
      </div>

      {ctrl.payloadOverLimit && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/50 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>
            {isFa
              ? 'حجم کل داده‌های محصول از سقف مجاز پایگاه داده بیشتر شده است. لطفاً یکی از تصاویر اضافه را حذف کنید.'
              : 'Total product payload exceeds the 850 KB database document limit. Remove an extra photo before saving.'}
          </span>
        </div>
      )}

      <div className="flex justify-end gap-2 border-t border-slate-800 pt-3">
        <button
          type="submit"
          disabled={ctrl.productsBusy || ctrl.uploadBusy || ctrl.payloadOverLimit}
          data-testid="admin-save-product-btn"
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-cyan-500 px-5 text-xs font-semibold text-[#02040a] hover:bg-cyan-300 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          <span>{isFa ? 'ذخیره محصول' : 'Save Product'}</span>
        </button>
      </div>
    </form>
  );
};
