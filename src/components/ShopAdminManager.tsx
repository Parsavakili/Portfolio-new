import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Eye,
  EyeOff,
  FolderKanban,
  PackagePlus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { getPortfolioData } from '../i18n/translations';
import { SHOP_CATEGORY_LABELS, formatShopPrice } from '../shop/shopLogic';
import type {
  ProductCategoryId,
  ShopProduct,
  ShopProductVariant,
} from '../shop/shopTypes';
import { useShopStore } from '../store/useShopStore';

const INPUT_CLASS =
  'w-full border border-slate-700/80 bg-[#050914] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none';

function makeEmptyProduct(nextOrder: number): ShopProduct {
  const slug = `hw-${Date.now().toString(36)}`;
  return {
    id: slug,
    sku: `PV-${slug.slice(-4).toUpperCase()}`,
    category: 'pcb-modules',
    titleEn: '',
    titleFa: '',
    subtitleEn: '',
    subtitleFa: '',
    descriptionEn: '',
    descriptionFa: '',
    specsEn: [],
    specsFa: [],
    tags: [],
    priceToman: 1_500_000,
    priceUsd: 25,
    stockCount: 5,
    leadTimeEn: 'Ships within 2–3 business days',
    leadTimeFa: 'ارسال ظرف ۲ تا ۳ روز کاری',
    warrantyEn: '6-month hardware warranty',
    warrantyFa: '۶ ماه ضمانت سخت‌افزار',
    imageUrl: '/assets/aistudio/image.png__1__fe8edbf3.jpeg',
    galleryUrls: ['/assets/aistudio/image.png__1__fe8edbf3.jpeg'],
    blueprint: 'pcb',
    variants: [],
    isPublic: true,
    featured: false,
    sortOrder: nextOrder,
  };
}

interface ShopAdminManagerProps {
  isFa: boolean;
}

export const ShopAdminManager: React.FC<ShopAdminManagerProps> = ({ isFa }) => {
  const products = useShopStore((s) => s.products);
  const productsBusy = useShopStore((s) => s.productsBusy);
  const adminError = useShopStore((s) => s.adminError);
  const loadProducts = useShopStore((s) => s.loadProducts);
  const saveProduct = useShopStore((s) => s.saveProduct);
  const deleteProduct = useShopStore((s) => s.deleteProduct);
  const resetDefaultProducts = useShopStore((s) => s.resetDefaultProducts);

  const [editing, setEditing] = useState<ShopProduct | null>(null);
  const [specsEnText, setSpecsEnText] = useState('');
  const [specsFaText, setSpecsFaText] = useState('');
  const [galleryText, setGalleryText] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const projectTemplates = useMemo(() => {
    const enProjects = getPortfolioData('en').projects;
    const faProjects = getPortfolioData('fa').projects;
    return enProjects.map((en) => ({
      en,
      fa: faProjects.find((f) => f.id === en.id) ?? en,
    }));
  }, []);

  useEffect(() => {
    void loadProducts(true);
  }, [loadProducts]);

  const startEdit = (product: ShopProduct) => {
    setEditing(JSON.parse(JSON.stringify(product)) as ShopProduct);
    setSpecsEnText(product.specsEn.join('\n'));
    setSpecsFaText(product.specsFa.join('\n'));
    setGalleryText(product.galleryUrls.join('\n'));
    setTagsText(product.tags.join(', '));
    setNotice(null);
  };

  const startNew = () => {
    const maxOrder = products.reduce((m, p) => Math.max(m, p.sortOrder), 0);
    const fresh = makeEmptyProduct(maxOrder + 10);
    startEdit(fresh);
  };

  const applyProjectTemplate = (projectId: string) => {
    if (!editing || !projectId) return;
    const match = projectTemplates.find((p) => p.en.id === projectId);
    if (!match) return;
    const { en, fa } = match;
    const photoUrls = en.images
      .filter((img) => img.mediaType !== 'video')
      .map((img) => img.src);
    const primaryUrl = photoUrls[0] || en.images[0]?.src || '';
    const mappedCategory: ProductCategoryId =
      en.category === 'Hardware & Automotive'
        ? 'can-automotive'
        : en.category === 'Embedded & Robotics'
          ? 'robotics-kits'
          : 'software-licenses';

    setEditing({
      ...editing,
      id: en.id,
      sku: `PV-${en.id.slice(0, 6).toUpperCase()}`,
      category: mappedCategory,
      titleEn: en.title,
      titleFa: fa.title,
      subtitleEn: en.tagline,
      subtitleFa: fa.tagline,
      descriptionEn: en.highlights.map((h) => h.text).join('\n'),
      descriptionFa: fa.highlights.map((h) => h.text).join('\n'),
      imageUrl: primaryUrl,
      galleryUrls: photoUrls,
      blueprint: en.images[0]?.blueprint || 'pcb',
      tags: en.techStack,
    });
    setSpecsEnText(
      en.highlights.map((h) => (h.label ? `${h.label}: ${h.text}` : h.text)).join('\n')
    );
    setSpecsFaText(
      fa.highlights.map((h) => (h.label ? `${h.label}: ${h.text}` : h.text)).join('\n')
    );
    setGalleryText(photoUrls.join('\n'));
    setTagsText(en.techStack.join(', '));
  };

  const addVariantRow = () => {
    if (!editing) return;
    const nextVar: ShopProductVariant = {
      id: `v-${editing.variants.length + 1}`,
      labelEn: '',
      labelFa: '',
      priceDeltaToman: 0,
      priceDeltaUsd: 0,
    };
    setEditing({ ...editing, variants: [...editing.variants, nextVar] });
  };

  const updateVariantRow = (
    idx: number,
    patch: Partial<ShopProductVariant>
  ) => {
    if (!editing) return;
    const next = editing.variants.map((v, i) => (i === idx ? { ...v, ...patch } : v));
    setEditing({ ...editing, variants: next });
  };

  const removeVariantRow = (idx: number) => {
    if (!editing) return;
    setEditing({
      ...editing,
      variants: editing.variants.filter((_, i) => i !== idx),
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;

    const cleanId = editing.id.trim().replace(/[^a-zA-Z0-9_-]/g, '-');
    const galleryUrls = galleryText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const primaryImg = editing.imageUrl.trim() || galleryUrls[0] || '';

    const payload: ShopProduct = {
      ...editing,
      id: cleanId || `hw-${Date.now().toString(36)}`,
      imageUrl: primaryImg,
      galleryUrls:
        primaryImg && !galleryUrls.includes(primaryImg)
          ? [primaryImg, ...galleryUrls]
          : galleryUrls,
      specsEn: specsEnText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      specsFa: specsFaText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      tags: tagsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    };

    const ok = await saveProduct(payload);
    if (ok) {
      setEditing(null);
      setNotice(isFa ? 'محصول با موفقیت ذخیره شد.' : 'Product saved successfully.');
      window.setTimeout(() => setNotice(null), 3000);
    }
  };

  if (editing) {
    return (
      <form onSubmit={handleSave} className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="text-sm font-bold text-white">
            {isFa ? 'ویرایش / ثبت محصول فروشگاه' : 'Edit / Create Store Product'}
          </h3>
          <button
            type="button"
            onClick={() => setEditing(null)}
            className="inline-flex h-8 items-center gap-1 border border-slate-700 bg-[#050914] px-2.5 text-xs text-slate-300 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
            <span>{isFa ? 'بازگشت' : 'Cancel'}</span>
          </button>
        </div>

        {/* Optional quick-fill selector to import a chosen portfolio project */}
        <div className="border border-cyan-500/25 bg-[#050914] p-3">
          <label
            htmlFor="shop-project-prefill"
            className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-cyan-500"
          >
            <FolderKanban className="h-3.5 w-3.5" />
            <span>
              {isFa
                ? 'پر کردن سریع از روی یکی از پروژه‌های من (اختیاری)'
                : 'Quick-fill from one of your portfolio projects (optional)'}
            </span>
          </label>
          <select
            id="shop-project-prefill"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) applyProjectTemplate(e.target.value);
            }}
            className={INPUT_CLASS}
          >
            <option value="">
              {isFa
                ? '— انتخاب پروژه برای پر کردن اطلاعات و تصویر —'
                : '— Select a portfolio project to prefill fields —'}
            </option>
            {projectTemplates.map((p) => (
              <option key={p.en.id} value={p.en.id}>
                {isFa ? p.fa.title : p.en.title}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa ? 'شناسه یکتا (Slug)' : 'Product ID (Slug)'}
            </label>
            <input
              type="text"
              dir="ltr"
              required
              value={editing.id}
              onChange={(e) => setEditing({ ...editing, id: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">SKU</label>
            <input
              type="text"
              dir="ltr"
              required
              value={editing.sku}
              onChange={(e) => setEditing({ ...editing, sku: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa ? 'دسته‌بندی' : 'Category'}
            </label>
            <select
              value={editing.category}
              onChange={(e) =>
                setEditing({
                  ...editing,
                  category: e.target.value as ProductCategoryId,
                })
              }
              className={INPUT_CLASS}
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

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa ? 'نام محصول (انگلیسی)' : 'Product Title (EN)'}
            </label>
            <input
              type="text"
              dir="ltr"
              required
              value={editing.titleEn}
              onChange={(e) => setEditing({ ...editing, titleEn: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa ? 'نام محصول (فارسی)' : 'Product Title (FA)'}
            </label>
            <input
              type="text"
              dir="rtl"
              required
              value={editing.titleFa}
              onChange={(e) => setEditing({ ...editing, titleFa: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa ? 'خلاصه کوتاه کارت (انگلیسی)' : 'Short Card Spec (EN)'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={editing.subtitleEn}
              onChange={(e) =>
                setEditing({ ...editing, subtitleEn: e.target.value })
              }
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa ? 'خلاصه کوتاه کارت (فارسی)' : 'Short Card Spec (FA)'}
            </label>
            <input
              type="text"
              dir="rtl"
              value={editing.subtitleFa}
              onChange={(e) =>
                setEditing({ ...editing, subtitleFa: e.target.value })
              }
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa ? 'قیمت (تومان)' : 'Price (Toman)'}
            </label>
            <input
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
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa ? 'قیمت (دلار)' : 'Price (USD)'}
            </label>
            <input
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
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa ? 'موجودی انبار' : 'Stock Count'}
            </label>
            <input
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
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa ? 'ترتیب نمایش' : 'Sort Order'}
            </label>
            <input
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
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa ? 'توضیحات کامل (انگلیسی)' : 'Full Description (EN)'}
            </label>
            <textarea
              rows={3}
              dir="ltr"
              value={editing.descriptionEn}
              onChange={(e) =>
                setEditing({ ...editing, descriptionEn: e.target.value })
              }
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa ? 'توضیحات کامل (فارسی)' : 'Full Description (FA)'}
            </label>
            <textarea
              rows={3}
              dir="rtl"
              value={editing.descriptionFa}
              onChange={(e) =>
                setEditing({ ...editing, descriptionFa: e.target.value })
              }
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa ? 'ویژگی‌های فنی (هر خط یک مورد - EN)' : 'Tech Specs (1 per line - EN)'}
            </label>
            <textarea
              rows={3}
              dir="ltr"
              value={specsEnText}
              onChange={(e) => setSpecsEnText(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa ? 'ویژگی‌های فنی (هر خط یک مورد - FA)' : 'Tech Specs (1 per line - FA)'}
            </label>
            <textarea
              rows={3}
              dir="rtl"
              value={specsFaText}
              onChange={(e) => setSpecsFaText(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa ? 'آدرس تصویر اصلی' : 'Primary Image URL'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={editing.imageUrl}
              onChange={(e) => setEditing({ ...editing, imageUrl: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa ? 'برچسب‌ها (جدا شده با کاما)' : 'Search Tags (comma-separated)'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs text-slate-300">
            {isFa ? 'لینک گالری تصاویر (هر خط یک لینک)' : 'Gallery URLs (one per line)'}
          </label>
          <textarea
            rows={2}
            dir="ltr"
            value={galleryText}
            onChange={(e) => setGalleryText(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        {/* Variants Editor */}
        <div className="space-y-2 border border-slate-800 bg-[#050914] p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">
              {isFa ? 'نسخه‌ها و مدل‌های قابل انتخاب (Variants)' : 'Product Variants / Options'}
            </span>
            <button
              type="button"
              onClick={addVariantRow}
              className="border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-500 hover:bg-cyan-500/20"
            >
              {isFa ? '+ افزودن مدل' : '+ Add Option'}
            </button>
          </div>
          {editing.variants.map((v, idx) => (
            <div key={v.id} className="grid gap-2 border-t border-slate-800 pt-2 sm:grid-cols-5">
              <input
                type="text"
                dir="ltr"
                placeholder="Label EN"
                value={v.labelEn}
                onChange={(e) => updateVariantRow(idx, { labelEn: e.target.value })}
                className={INPUT_CLASS}
              />
              <input
                type="text"
                dir="rtl"
                placeholder="عنوان فارسی"
                value={v.labelFa}
                onChange={(e) => updateVariantRow(idx, { labelFa: e.target.value })}
                className={INPUT_CLASS}
              />
              <input
                type="number"
                dir="ltr"
                placeholder="+/- Toman"
                value={v.priceDeltaToman}
                onChange={(e) =>
                  updateVariantRow(idx, {
                    priceDeltaToman: Number(e.target.value) || 0,
                  })
                }
                className={INPUT_CLASS}
              />
              <input
                type="number"
                dir="ltr"
                placeholder="+/- USD"
                value={v.priceDeltaUsd}
                onChange={(e) =>
                  updateVariantRow(idx, { priceDeltaUsd: Number(e.target.value) || 0 })
                }
                className={INPUT_CLASS}
              />
              <button
                type="button"
                onClick={() => removeVariantRow(idx)}
                className="border border-rose-500/40 px-2 text-xs text-rose-300 hover:bg-rose-500/15"
              >
                {isFa ? 'حذف' : 'Remove'}
              </button>
            </div>
          ))}
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-200">
          <input
            type="checkbox"
            checked={editing.isPublic}
            onChange={(e) => setEditing({ ...editing, isPublic: e.target.checked })}
            className="h-4 w-4 accent-[#10B981]"
          />
          <span>
            {isFa
              ? 'محصول در فروشگاه عمومی نمایش داده شود'
              : 'Visible in public store'}
          </span>
        </label>

        <div className="flex justify-end gap-2 border-t border-slate-800 pt-3">
          <button
            type="submit"
            disabled={productsBusy}
            className="inline-flex h-9 items-center gap-1.5 bg-cyan-500 px-4 text-xs font-semibold text-[#02040a] hover:bg-cyan-300 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{isFa ? 'ذخیره محصول' : 'Save Product'}</span>
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-white">
            {isFa ? 'محصولات فروشگاه سخت‌افزار' : 'Storefront Products'}
          </h3>
          <p className="text-[11px] text-slate-400">
            {isFa
              ? 'افزودن، قیمت‌گذاری تومانی و دلاری، کنترل موجودی انبار و مدل‌های هر محصول.'
              : 'Manage built hardware items, dual currency pricing, variants, and inventory.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {products.length > 0 &&
            (confirmReset ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={async () => {
                    await resetDefaultProducts();
                    setConfirmReset(false);
                  }}
                  className="h-8 border border-rose-500 bg-rose-500/20 px-2.5 text-[11px] font-semibold text-rose-100"
                >
                  {isFa ? 'تأیید پاک‌سازی' : 'Confirm Clear'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="h-8 border border-slate-700 bg-[#050914] px-2 text-[11px] text-slate-300"
                >
                  {isFa ? 'انصراف' : 'Cancel'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex h-8 items-center gap-1 border border-slate-700 bg-[#050914] px-2.5 text-xs text-slate-300 hover:border-rose-400 hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{isFa ? 'خالی کردن فروشگاه' : 'Clear Store'}</span>
              </button>
            ))}

          <button
            type="button"
            onClick={startNew}
            data-testid="admin-add-product-btn"
            className="inline-flex h-8 items-center gap-1.5 bg-cyan-500 px-3 text-xs font-semibold text-[#02040a] hover:bg-cyan-300"
          >
            <PackagePlus className="h-3.5 w-3.5" />
            <span>{isFa ? 'افزودن محصول' : 'Add Product'}</span>
          </button>
        </div>
      </div>

      {adminError && (
        <div className="border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          {adminError}
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          <Check className="h-4 w-4" />
          <span>{notice}</span>
        </div>
      )}

      <div className="space-y-2">
        {products.length === 0 && (
          <div className="border border-slate-800 bg-[#050914] p-6 text-center">
            <p className="text-xs font-semibold text-slate-200">
              {isFa
                ? 'فروشگاه در حال حاضر خالی است.'
                : 'Your store catalog is currently empty.'}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              {isFa
                ? 'برای قرار دادن پروژه‌ها یا محصولات سخت‌افزاری، دکمه «افزودن محصول» را بزنید.'
                : 'Click "Add Product" to create an item from scratch or import one of your projects.'}
            </p>
          </div>
        )}
        {products.map((p) => (
          <div
            key={p.id}
            className="flex flex-wrap items-center justify-between gap-3 border border-slate-800 bg-[#050914] p-3"
          >
            <div className="flex min-w-0 items-center gap-3">
              <img
                src={p.imageUrl}
                alt={isFa ? p.titleFa : p.titleEn}
                className="h-12 w-16 shrink-0 border border-slate-800 object-cover"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-cyan-500">
                    {p.sku}
                  </span>
                  {!p.isPublic && (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] text-amber-300">
                      <EyeOff className="h-3 w-3" />
                      {isFa ? 'مخفی' : 'Hidden'}
                    </span>
                  )}
                </div>
                <p className="truncate text-xs font-bold text-white">
                  {isFa ? p.titleFa : p.titleEn}
                </p>
                <p className="font-mono text-[11px] tabular-nums text-slate-400">
                  {formatShopPrice(p.priceToman, p.priceUsd, 'TOMAN', isFa ? 'fa' : 'en')} ·{' '}
                  {formatShopPrice(p.priceToman, p.priceUsd, 'USD', 'en')} ·{' '}
                  {isFa ? `موجودی: ${p.stockCount}` : `Stock: ${p.stockCount}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {confirmDeleteId === p.id ? (
                <>
                  <button
                    type="button"
                    disabled={productsBusy}
                    onClick={async () => {
                      await deleteProduct(p.id);
                      setConfirmDeleteId(null);
                    }}
                    className="h-8 whitespace-nowrap border border-rose-500 bg-rose-500/20 px-2.5 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/30 disabled:opacity-50"
                  >
                    {isFa ? 'تأیید حذف' : 'Confirm Delete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="h-8 border border-slate-700 bg-[#050914] px-2 text-[11px] text-slate-300 hover:text-white"
                  >
                    {isFa ? 'انصراف' : 'Cancel'}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={productsBusy}
                    onClick={() => void saveProduct({ ...p, isPublic: !p.isPublic })}
                    title={p.isPublic ? (isFa ? 'مخفی کردن' : 'Hide') : (isFa ? 'نمایش' : 'Show')}
                    className="inline-flex h-8 w-8 items-center justify-center border border-slate-700 text-slate-300 hover:border-cyan-500 hover:text-cyan-500"
                  >
                    {p.isPublic ? (
                      <Eye className="h-3.5 w-3.5" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 text-amber-300" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(p)}
                    className="inline-flex h-8 items-center gap-1 border border-slate-700 px-2.5 text-xs text-slate-200 hover:border-cyan-500 hover:text-cyan-500"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>{isFa ? 'ویرایش' : 'Edit'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={productsBusy}
                    onClick={() => setConfirmDeleteId(p.id)}
                    aria-label={isFa ? 'حذف محصول' : 'Delete product'}
                    className="inline-flex h-8 w-8 items-center justify-center border border-slate-700 text-rose-400 hover:border-rose-500 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
