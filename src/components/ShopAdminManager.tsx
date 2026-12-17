import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FolderKanban,
  ImagePlus,
  Images,
  Loader2,
  MessageSquareText,
  Minus,
  Package,
  PackagePlus,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { getPortfolioData } from '../i18n/translations';
import {
  SHOP_CATEGORY_LABELS,
  buildProductsCsv,
  computeDiscountPercent,
  formatShopPrice,
} from '../shop/shopLogic';
import type {
  ProductCategoryId,
  ShopProduct,
  ShopProductReview,
  ShopProductVariant,
  ShopReviewStatus,
} from '../shop/shopTypes';
import { useShopStore } from '../store/useShopStore';
import {
  MAX_PRODUCT_SAFE_BYTES,
  compressProductImageFile,
  estimateProductPayloadBytes,
  formatBytesCompact,
} from '../utils/imageUpload';

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-700/80 bg-[#050914] px-3 py-2 text-base text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none sm:text-xs';

const MAX_GALLERY_PHOTOS = 6;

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
    compareAtToman: undefined,
    compareAtUsd: undefined,
    stockCount: 5,
    leadTimeEn: 'Ships within 2–3 business days',
    leadTimeFa: 'ارسال ظرف ۲ تا ۳ روز کاری',
    warrantyEn: '6-month hardware warranty',
    warrantyFa: '۶ ماه ضمانت سخت‌افزار',
    badgeEn: '',
    badgeFa: '',
    allowReviews: true,
    imageUrl: '/assets/aistudio/image.png__1__fe8edbf3.jpeg',
    galleryUrls: ['/assets/aistudio/image.png__1__fe8edbf3.jpeg'],
    blueprint: 'pcb',
    variants: [],
    isPublic: true,
    featured: false,
    sortOrder: nextOrder,
  };
}

function slugifyTitle(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

const BADGE_PRESETS = [
  { en: 'New', fa: 'جدید' },
  { en: 'Best Seller', fa: 'پرفروش' },
  { en: 'Limited', fa: 'موجودی محدود' },
  { en: 'Lab Edition', fa: 'نسخه آزمایشگاهی' },
];

const LEAD_TIME_PRESETS = [
  { en: 'Ready to ship (Same day)', fa: 'آماده ارسال (ارسال فوری)' },
  { en: 'Ships within 2–3 business days', fa: 'ارسال ظرف ۲ تا ۳ روز کاری' },
  { en: 'Custom build: 5–7 business days', fa: 'ساخت سفارشی: ۵ تا ۷ روز کاری' },
];

const WARRANTY_PRESETS = [
  { en: '6-month hardware warranty', fa: '۶ ماه ضمانت سخت‌افزار' },
  { en: '1-year lab replacement warranty', fa: '۱ سال گارانتی تعویض آزمایشگاهی' },
  { en: 'Lifetime direct engineer support', fa: 'پشتیبانی مادام‌العمر طراح' },
];

const BUILTIN_GALLERY_ASSETS = [
  '/assets/aistudio/image.png__1__fe8edbf3.jpeg',
  '/assets/aistudio/image.png__2__4bac2a0f.jpeg',
  '/assets/aistudio/image.png__5__760629ab.jpeg',
  '/assets/aistudio/image.png__6__4bac2a0f.jpeg',
  '/assets/aistudio/image.png__8__280c1a5e.jpeg',
  '/assets/aistudio/instrument-cluster-bench.jpg',
  '/assets/aistudio/robot-hardware-cropped.jpg',
  '/assets/aistudio/robot-bluetooth-test-cropped.jpg',
  '/assets/aistudio/altium-workshop-cropped.jpg',
  '/assets/aistudio/face-recognition-cropped.jpg',
];

interface ShopAdminManagerProps {
  isFa: boolean;
}

export const ShopAdminManager: React.FC<ShopAdminManagerProps> = ({ isFa }) => {
  const products = useShopStore((s) => s.products);
  const productsBusy = useShopStore((s) => s.productsBusy);
  const adminError = useShopStore((s) => s.adminError);
  const adminReviews = useShopStore((s) => s.adminReviews);
  const adminReviewsBusy = useShopStore((s) => s.adminReviewsBusy);

  const loadProducts = useShopStore((s) => s.loadProducts);
  const saveProduct = useShopStore((s) => s.saveProduct);
  const deleteProduct = useShopStore((s) => s.deleteProduct);
  const resetDefaultProducts = useShopStore((s) => s.resetDefaultProducts);
  const batchUpdateProducts = useShopStore((s) => s.batchUpdateProducts);
  const loadAdminReviews = useShopStore((s) => s.loadAdminReviews);
  const createAdminReview = useShopStore((s) => s.createAdminReview);
  const moderateReview = useShopStore((s) => s.moderateReview);
  const deleteReview = useShopStore((s) => s.deleteReview);

  const [subTab, setSubTab] = useState<'products' | 'reviews'>('products');

  // Catalog search, filter & batch selection controls
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ProductCategoryId>('all');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'public' | 'hidden' | 'low-stock' | 'out-of-stock'
  >('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBatchDelete, setConfirmBatchDelete] = useState(false);

  // Product editor state
  const [editing, setEditing] = useState<ShopProduct | null>(null);
  const [specsEnText, setSpecsEnText] = useState('');
  const [specsFaText, setSpecsFaText] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [manualUrlInput, setManualUrlInput] = useState('');
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Reviews tab state
  const [reviewStatusFilter, setReviewStatusFilter] = useState<'all' | ShopReviewStatus>('all');
  const [reviewProductFilter, setReviewProductFilter] = useState<string>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [showAddReview, setShowAddReview] = useState(false);
  const [newRevProductId, setNewRevProductId] = useState('');
  const [newRevRating, setNewRevRating] = useState(5);
  const [newRevAuthor, setNewRevAuthor] = useState('');
  const [newRevTitle, setNewRevTitle] = useState('');
  const [newRevComment, setNewRevComment] = useState('');
  const [newRevVerified, setNewRevVerified] = useState(true);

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
    void loadAdminReviews();
  }, [loadProducts, loadAdminReviews]);

  const showToast = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3200);
  };

  const pendingReviewsCount = useMemo(
    () => adminReviews.filter((r) => r.status === 'pending').length,
    [adminReviews]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (statusFilter === 'public' && !p.isPublic) return false;
      if (statusFilter === 'hidden' && p.isPublic) return false;
      if (statusFilter === 'low-stock' && !(p.stockCount > 0 && p.stockCount <= 3)) {
        return false;
      }
      if (statusFilter === 'out-of-stock' && p.stockCount > 0) return false;
      if (!q) return true;
      return (
        p.titleEn.toLowerCase().includes(q) ||
        p.titleFa.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [products, searchQuery, categoryFilter, statusFilter]);

  const toggleSelectProduct = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
    setConfirmBatchDelete(false);
  };

  const handleBatchAction = async (
    action: 'publish' | 'hide' | 'stock_add' | 'delete',
    delta?: number
  ) => {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    const ok = await batchUpdateProducts(selectedIds, action, delta);
    if (ok) {
      setSelectedIds([]);
      setConfirmBatchDelete(false);
      showToast(
        isFa
          ? `عملیات گروهی روی ${count} محصول انجام شد.`
          : `Batch action applied to ${count} product(s).`
      );
    }
  };

  const handleMoveProductOrder = async (indexInFiltered: number, dir: -1 | 1) => {
    const targetIdx = indexInFiltered + dir;
    if (targetIdx < 0 || targetIdx >= filteredProducts.length) return;
    const current = filteredProducts[indexInFiltered];
    const neighbor = filteredProducts[targetIdx];
    const orderA = current.sortOrder;
    const orderB =
      neighbor.sortOrder === orderA ? orderA + dir * 10 : neighbor.sortOrder;
    await saveProduct({ ...current, sortOrder: orderB });
    await saveProduct({ ...neighbor, sortOrder: orderA });
  };

  const handleExportProductsCsv = () => {
    const csv = buildProductsCsv(filteredProducts);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `store-catalog-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const startEdit = (product: ShopProduct) => {
    const cloned = JSON.parse(JSON.stringify(product)) as ShopProduct;
    const mergedGallery = Array.from(
      new Set([cloned.imageUrl, ...cloned.galleryUrls].filter(Boolean))
    ).slice(0, MAX_GALLERY_PHOTOS);
    cloned.galleryUrls = mergedGallery;
    cloned.imageUrl = mergedGallery[0] ?? '';
    cloned.allowReviews = cloned.allowReviews ?? true;

    setEditing(cloned);
    setSpecsEnText(cloned.specsEn.join('\n'));
    setSpecsFaText(cloned.specsFa.join('\n'));
    setTagsText(cloned.tags.join(', '));
    setManualUrlInput('');
    setUploadError(null);
    setNotice(null);
  };

  const startNew = () => {
    const maxOrder = products.reduce((m, p) => Math.max(m, p.sortOrder), 0);
    const fresh = makeEmptyProduct(maxOrder + 10);
    startEdit(fresh);
  };

  const duplicateProduct = (product: ShopProduct) => {
    const suffix = Date.now().toString(36).slice(-4);
    const maxOrder = products.reduce((m, p) => Math.max(m, p.sortOrder), 0);
    const copy: ShopProduct = {
      ...(JSON.parse(JSON.stringify(product)) as ShopProduct),
      id: `${product.id}-${suffix}`,
      sku: `${product.sku}-${suffix.toUpperCase()}`,
      titleEn: `${product.titleEn} (Copy)`,
      titleFa: `${product.titleFa} (کپی)`,
      isPublic: false,
      featured: false,
      sortOrder: maxOrder + 10,
    };
    startEdit(copy);
  };

  const applyProjectTemplate = (projectId: string) => {
    if (!editing || !projectId) return;
    const match = projectTemplates.find((p) => p.en.id === projectId);
    if (!match) return;
    const { en, fa } = match;
    const photoUrls = en.images
      .filter((img) => img.mediaType !== 'video')
      .map((img) => img.src)
      .slice(0, MAX_GALLERY_PHOTOS);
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
    setTagsText(en.techStack.join(', '));
  };

  const handlePhotoFiles = async (files: FileList | File[]) => {
    if (!editing) return;
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (list.length === 0) {
      setUploadError(
        isFa ? 'لطفاً فایل تصویری معتبر انتخاب کنید.' : 'Please choose valid image files.'
      );
      return;
    }

    const availableSlots = MAX_GALLERY_PHOTOS - editing.galleryUrls.length;
    if (availableSlots <= 0) {
      setUploadError(
        isFa
          ? `حداکثر ${MAX_GALLERY_PHOTOS} تصویر برای هر محصول مجاز است.`
          : `Maximum ${MAX_GALLERY_PHOTOS} photos allowed per product.`
      );
      return;
    }

    setUploadBusy(true);
    setUploadError(null);
    const toProcess = list.slice(0, availableSlots);
    const addedUrls: string[] = [];

    try {
      for (const file of toProcess) {
        const compressed = await compressProductImageFile(file);
        addedUrls.push(compressed);
      }

      setEditing((prev) => {
        if (!prev) return prev;
        const nextGallery = [...prev.galleryUrls, ...addedUrls].slice(
          0,
          MAX_GALLERY_PHOTOS
        );
        return {
          ...prev,
          galleryUrls: nextGallery,
          imageUrl: prev.imageUrl && nextGallery.includes(prev.imageUrl)
            ? prev.imageUrl
            : (nextGallery[0] ?? ''),
        };
      });
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : isFa
            ? 'فشرده‌سازی تصویر ناموفق بود.'
            : 'Could not compress image file.'
      );
    } finally {
      setUploadBusy(false);
    }
  };

  const handleAddManualUrl = () => {
    if (!editing) return;
    const url = manualUrlInput.trim();
    if (!url) return;
    if (editing.galleryUrls.length >= MAX_GALLERY_PHOTOS) {
      setUploadError(
        isFa
          ? `حداکثر ${MAX_GALLERY_PHOTOS} تصویر مجاز است.`
          : `Maximum ${MAX_GALLERY_PHOTOS} photos allowed.`
      );
      return;
    }
    if (editing.galleryUrls.includes(url)) {
      setManualUrlInput('');
      return;
    }
    const nextGallery = [...editing.galleryUrls, url];
    setEditing({
      ...editing,
      galleryUrls: nextGallery,
      imageUrl: editing.imageUrl || url,
    });
    setManualUrlInput('');
    setUploadError(null);
  };

  const setCoverPhoto = (url: string) => {
    if (!editing) return;
    const reordered = [url, ...editing.galleryUrls.filter((u) => u !== url)];
    setEditing({ ...editing, imageUrl: url, galleryUrls: reordered });
  };

  const movePhoto = (idx: number, dir: -1 | 1) => {
    if (!editing) return;
    const target = idx + dir;
    if (target < 0 || target >= editing.galleryUrls.length) return;
    const copy = [...editing.galleryUrls];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setEditing({
      ...editing,
      galleryUrls: copy,
      imageUrl: copy[0] ?? '',
    });
  };

  const removePhoto = (idx: number) => {
    if (!editing) return;
    const nextGallery = editing.galleryUrls.filter((_, i) => i !== idx);
    setEditing({
      ...editing,
      galleryUrls: nextGallery,
      imageUrl: nextGallery[0] ?? '',
    });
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

  const buildCandidatePayload = (draft: ShopProduct): ShopProduct => {
    const cleanId = draft.id.trim().replace(/[^a-zA-Z0-9_-]/g, '-');
    const galleryUrls = draft.galleryUrls.filter(Boolean).slice(0, MAX_GALLERY_PHOTOS);
    const primaryImg = draft.imageUrl.trim() || galleryUrls[0] || '';
    const mergedGallery =
      primaryImg && !galleryUrls.includes(primaryImg)
        ? [primaryImg, ...galleryUrls].slice(0, MAX_GALLERY_PHOTOS)
        : galleryUrls;

    return {
      ...draft,
      id: cleanId || `hw-${Date.now().toString(36)}`,
      imageUrl: primaryImg,
      galleryUrls: mergedGallery,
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
  };

  const draftPayloadBytes = useMemo(() => {
    if (!editing) return 0;
    return estimateProductPayloadBytes(buildCandidatePayload(editing));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, specsEnText, specsFaText, tagsText]);

  const payloadOverLimit = draftPayloadBytes > MAX_PRODUCT_SAFE_BYTES;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || payloadOverLimit) return;

    const payload = buildCandidatePayload(editing);
    const ok = await saveProduct(payload);
    if (ok) {
      setEditing(null);
      showToast(isFa ? 'محصول با موفقیت ذخیره شد.' : 'Product saved successfully.');
    }
  };

  const filteredAdminReviews = useMemo(() => {
    return adminReviews.filter((rev) => {
      if (reviewStatusFilter !== 'all' && rev.status !== reviewStatusFilter) return false;
      if (reviewProductFilter !== 'all' && rev.productId !== reviewProductFilter) {
        return false;
      }
      return true;
    });
  }, [adminReviews, reviewStatusFilter, reviewProductFilter]);

  const handleCreateAdminReview = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetPid = newRevProductId || products[0]?.id;
    if (!targetPid || !newRevAuthor.trim() || !newRevComment.trim()) return;
    const ok = await createAdminReview({
      productId: targetPid,
      rating: newRevRating,
      authorName: newRevAuthor.trim(),
      title: newRevTitle.trim() || undefined,
      comment: newRevComment.trim(),
      verifiedPurchase: newRevVerified,
      status: 'approved',
    });
    if (ok) {
      setNewRevAuthor('');
      setNewRevTitle('');
      setNewRevComment('');
      setNewRevRating(5);
      setShowAddReview(false);
      showToast(
        isFa ? 'نظر تأییدشده با موفقیت اضافه شد.' : 'Customer review added live.'
      );
    }
  };

  // ==================== PRODUCT EDITOR FORM ====================
  if (editing) {
    const discountPct = computeDiscountPercent(
      editing.priceToman,
      editing.compareAtToman
    );
    const sizePct = Math.min(
      100,
      Math.round((draftPayloadBytes / MAX_PRODUCT_SAFE_BYTES) * 100)
    );

    return (
      <form onSubmit={handleSave} className="space-y-4">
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
            aria-label={isFa ? 'پرکردن سریع محصول از پروژه نمونه‌کار' : 'Quick-fill product from portfolio project'}
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) applyProjectTemplate(e.target.value);
            }}
            className="lg-select mt-2.5 w-full py-2 text-base sm:text-xs"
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
        </details>

        {/* Direct Photo Uploader + Visual Gallery Manager */}
        <div className="space-y-3 rounded-xl border border-cyan-500/30 bg-[#050914] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ImagePlus className="h-4 w-4 text-cyan-400" />
              <span className="text-xs font-bold text-white">
                {isFa
                  ? `تصاویر محصول (${editing.galleryUrls.length} از ${MAX_GALLERY_PHOTOS})`
                  : `Product Photos (${editing.galleryUrls.length}/${MAX_GALLERY_PHOTOS})`}
              </span>
            </div>

            <div className="flex items-center gap-2 font-mono text-[10px]">
              <span
                className={
                  payloadOverLimit
                    ? 'font-bold text-rose-400'
                    : sizePct > 75
                      ? 'text-amber-300'
                      : 'text-emerald-300'
                }
              >
                {formatBytesCompact(draftPayloadBytes, isFa)} /{' '}
                {formatBytesCompact(MAX_PRODUCT_SAFE_BYTES, isFa)}
              </span>
              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-all ${
                    payloadOverLimit
                      ? 'bg-rose-500'
                      : sizePct > 75
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                  }`}
                  style={{ width: `${sizePct}%` }}
                />
              </div>
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer.files?.length) {
                void handlePhotoFiles(e.dataTransfer.files);
              }
            }}
            className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
              dragOver
                ? 'border-cyan-400 bg-cyan-500/10'
                : 'border-slate-700/80 bg-slate-950/50 hover:border-cyan-500/60'
            }`}
          >
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              multiple
              data-testid="admin-product-photo-input"
              onChange={(e) => {
                if (e.target.files?.length) {
                  void handlePhotoFiles(e.target.files);
                }
                e.target.value = '';
              }}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadBusy || editing.galleryUrls.length >= MAX_GALLERY_PHOTOS}
              onClick={() => photoInputRef.current?.click()}
              data-testid="admin-upload-photo-btn"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-cyan-500/50 bg-cyan-500/15 px-4 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
            >
              {uploadBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              <span>
                {uploadBusy
                  ? isFa
                    ? 'در حال فشرده‌سازی و ثبت...'
                    : 'Compressing & Adding...'
                  : isFa
                    ? 'آپلود عکس از دستگاه (تکی یا چندتایی)'
                    : 'Upload Photos from Device (Multi-select)'}
              </span>
            </button>
            <p className="text-[11px] text-slate-400">
              {isFa
                ? 'فایل‌ها به‌صورت خودکار به WebP/JPEG بهینه‌سازی می‌شوند و نیاز به لینک خارجی نیست.'
                : 'Photos are automatically resized & compressed in your browser before saving.'}
            </p>
          </div>

          {uploadError && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{uploadError}</span>
            </div>
          )}

          {/* Thumbnail Strip with Reorder, Cover & Delete */}
          {editing.galleryUrls.length > 0 && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {editing.galleryUrls.map((url, idx) => {
                const isCover = url === editing.imageUrl || (idx === 0 && !editing.imageUrl);
                return (
                  <div
                    key={`${url.slice(0, 48)}-${idx}`}
                    data-testid={`admin-gallery-item-${idx}`}
                    className={`relative overflow-hidden rounded-xl border bg-slate-950 p-1.5 ${
                      isCover ? 'border-cyan-400' : 'border-slate-800'
                    }`}
                  >
                    <img
                      src={url}
                      alt={`Photo ${idx + 1}`}
                      className="aspect-[4/3] w-full rounded-lg object-cover"
                    />
                    <div className="mt-1.5 flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => setCoverPhoto(url)}
                        className={`inline-flex min-h-[28px] items-center gap-1 rounded-md px-1.5 text-[10px] font-semibold ${
                          isCover
                            ? 'bg-cyan-500/20 text-cyan-300'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Star className={`h-3 w-3 ${isCover ? 'fill-cyan-300' : ''}`} />
                        <span>{isCover ? (isFa ? 'اصلی' : 'Cover') : isFa ? 'انتخاب' : 'Set'}</span>
                      </button>

                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => movePhoto(idx, -1)}
                          aria-label="Move photo left"
                          className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-300 hover:bg-slate-800 disabled:opacity-30"
                        >
                          <ArrowLeft className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === editing.galleryUrls.length - 1}
                          onClick={() => movePhoto(idx, 1)}
                          aria-label="Move photo right"
                          className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-300 hover:bg-slate-800 disabled:opacity-30"
                        >
                          <ArrowRight className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removePhoto(idx)}
                          aria-label="Remove photo"
                          className="inline-flex h-7 w-7 items-center justify-center rounded text-rose-400 hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Optional Paste URL */}
          <div className="flex gap-2">
            <input
              aria-label={isFa ? 'نشانی تصویر محصول' : 'Product image URL'}
              type="text"
              dir="ltr"
              value={manualUrlInput}
              onChange={(e) => setManualUrlInput(e.target.value)}
              placeholder={
                isFa
                  ? 'یا لینک تصویر (https://... یا /assets/...) را وارد کنید'
                  : 'Or paste image URL (https://... or /assets/...)'
              }
              className={INPUT_CLASS}
            />
            <button
              type="button"
              onClick={handleAddManualUrl}
              className="min-h-[38px] shrink-0 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-200 hover:border-cyan-500"
            >
              {isFa ? '+ افزودن لینک' : '+ Add URL'}
            </button>
          </div>

          {/* Built-in Local Gallery Asset Picker */}
          <details className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
            <summary className="flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-cyan-300">
              <Images className="h-3.5 w-3.5" />
              <span>
                {isFa
                  ? 'انتخاب سریع از گالری تصاویر داخلی سایت'
                  : 'Pick from built-in site image gallery'}
              </span>
            </summary>
            <div className="mt-2.5 grid grid-cols-5 gap-2 sm:grid-cols-5">
              {BUILTIN_GALLERY_ASSETS.map((assetUrl) => {
                const alreadyAdded = editing.galleryUrls.includes(assetUrl);
                return (
                  <button
                    key={assetUrl}
                    type="button"
                    disabled={
                      alreadyAdded ||
                      editing.galleryUrls.length >= MAX_GALLERY_PHOTOS
                    }
                    onClick={() => {
                      const nextGallery = [...editing.galleryUrls, assetUrl].slice(
                        0,
                        MAX_GALLERY_PHOTOS
                      );
                      setEditing({
                        ...editing,
                        galleryUrls: nextGallery,
                        imageUrl: editing.imageUrl || assetUrl,
                      });
                    }}
                    className={`group relative overflow-hidden rounded-lg border transition-all disabled:opacity-40 ${
                      alreadyAdded
                        ? 'border-emerald-500'
                        : 'border-slate-700 hover:border-cyan-400'
                    }`}
                  >
                    <img
                      src={assetUrl}
                      alt="Gallery preset"
                      className="aspect-square w-full object-cover"
                    />
                    {alreadyAdded && (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-emerald-300">
                        <Check className="h-4 w-4" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </details>
        </div>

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
              className={INPUT_CLASS}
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
              className={INPUT_CLASS}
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
              className={INPUT_CLASS}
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
              className={INPUT_CLASS}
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
              aria-label={isFa ? 'خلاصه کارت محصول به انگلیسی' : 'Product card summary in English'}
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
              aria-label={isFa ? 'خلاصه کارت محصول به فارسی' : 'Product card summary in Persian'}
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
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">
                {isFa ? 'قیمت قبل از تخفیف (تومان - اختیاری)' : 'Compare-at Toman (optional)'}
              </label>
              <input
                aria-label={isFa ? 'قیمت قبل از تخفیف به تومان' : 'Compare-at price in Toman'}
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
                className={INPUT_CLASS}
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
                className={INPUT_CLASS}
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
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">
                {isFa ? 'قیمت قبل از تخفیف (دلار - اختیاری)' : 'Compare-at USD (optional)'}
              </label>
              <input
                aria-label={isFa ? 'قیمت قبل از تخفیف به دلار' : 'Compare-at price in USD'}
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
                className={INPUT_CLASS}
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
                className={INPUT_CLASS}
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
              className={INPUT_CLASS}
            />
            <input
              aria-label={isFa ? 'نشان محصول به فارسی' : 'Product badge in Persian'}
              type="text"
              dir="rtl"
              maxLength={40}
              placeholder="نشان فارسی (مثلاً جدید)"
              value={editing.badgeFa ?? ''}
              onChange={(e) => setEditing({ ...editing, badgeFa: e.target.value })}
              className={INPUT_CLASS}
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
              className={INPUT_CLASS}
            />
            <input
              aria-label={isFa ? 'زمان ارسال به فارسی' : 'Dispatch time in Persian'}
              type="text"
              dir="rtl"
              placeholder="زمان ارسال (فارسی)"
              value={editing.leadTimeFa}
              onChange={(e) => setEditing({ ...editing, leadTimeFa: e.target.value })}
              className={INPUT_CLASS}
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
              className={INPUT_CLASS}
            />
            <input
              aria-label={isFa ? 'گارانتی به فارسی' : 'Warranty in Persian'}
              type="text"
              dir="rtl"
              placeholder="ضمانت و پشتیبانی (فارسی)"
              value={editing.warrantyFa}
              onChange={(e) => setEditing({ ...editing, warrantyFa: e.target.value })}
              className={INPUT_CLASS}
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
              aria-label={isFa ? 'توضیحات کامل محصول به انگلیسی' : 'Full product description in English'}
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
              aria-label={isFa ? 'توضیحات کامل محصول به فارسی' : 'Full product description in Persian'}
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

        {/* Technical Specs */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              {isFa ? 'ویژگی‌های فنی (هر خط یک مورد - EN)' : 'Tech Specs (1 per line - EN)'}
            </label>
            <textarea
              aria-label={isFa ? 'ویژگی‌های فنی به انگلیسی' : 'Technical specifications in English'}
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
              aria-label={isFa ? 'ویژگی‌های فنی به فارسی' : 'Technical specifications in Persian'}
              rows={3}
              dir="rtl"
              value={specsFaText}
              onChange={(e) => setSpecsFaText(e.target.value)}
              className={INPUT_CLASS}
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
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="STM32, CAN, PCB, Automotive"
            className={INPUT_CLASS}
          />
        </div>

        {/* Variants Editor */}
        <div className="space-y-2 rounded-xl border border-slate-800 bg-[#050914] p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">
              {isFa ? 'نسخه‌ها و مدل‌های قابل انتخاب (Variants)' : 'Product Variants / Options'}
            </span>
            <button
              type="button"
              onClick={addVariantRow}
              className="min-h-[34px] rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-cyan-500/20"
            >
              {isFa ? '+ افزودن مدل' : '+ Add Option'}
            </button>
          </div>
          {editing.variants.map((v, idx) => (
            <div key={v.id} className="grid gap-2 border-t border-slate-800 pt-2 sm:grid-cols-5">
              <input
                aria-label={isFa ? 'برچسب گونه محصول به انگلیسی' : 'Product variant label in English'}
                type="text"
                dir="ltr"
                placeholder="Label EN"
                value={v.labelEn}
                onChange={(e) => updateVariantRow(idx, { labelEn: e.target.value })}
                className={INPUT_CLASS}
              />
              <input
                aria-label={isFa ? 'برچسب گونه محصول به فارسی' : 'Product variant label in Persian'}
                type="text"
                dir="rtl"
                placeholder="عنوان فارسی"
                value={v.labelFa}
                onChange={(e) => updateVariantRow(idx, { labelFa: e.target.value })}
                className={INPUT_CLASS}
              />
              <input
                aria-label={isFa ? 'تغییر قیمت گونه محصول به تومان' : 'Variant price change in Toman'}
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
                aria-label={isFa ? 'تغییر قیمت گونه محصول به دلار' : 'Variant price change in USD'}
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
              onChange={(e) => setEditing({ ...editing, isPublic: e.target.checked })}
              className="h-4 w-4 accent-[#10B981]"
            />
            <span>{isFa ? 'نمایش در فروشگاه عمومی' : 'Visible in public store'}</span>
          </label>
          <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={editing.featured}
              onChange={(e) => setEditing({ ...editing, featured: e.target.checked })}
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

        {payloadOverLimit && (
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
            disabled={productsBusy || uploadBusy || payloadOverLimit}
            data-testid="admin-save-product-btn"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-cyan-500 px-5 text-xs font-semibold text-[#02040a] hover:bg-cyan-300 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{isFa ? 'ذخیره محصول' : 'Save Product'}</span>
          </button>
        </div>
      </form>
    );
  }

  // ==================== MAIN CATALOG / REVIEWS VIEW ====================
  return (
    <div className="space-y-4">
      {/* Sub-Tabs Switcher: Products vs Customer Reviews */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('products')}
            data-testid="shop-admin-subtab-products"
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
              subTab === 'products'
                ? 'border-cyan-500 bg-cyan-500/15 text-cyan-300'
                : 'border-slate-800 bg-[#050914] text-slate-400 hover:text-white'
            }`}
          >
            <Package className="h-3.5 w-3.5" />
            <span>
              {isFa ? `محصولات (${products.length})` : `Products (${products.length})`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('reviews')}
            data-testid="shop-admin-subtab-reviews"
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
              subTab === 'reviews'
                ? 'border-cyan-500 bg-cyan-500/15 text-cyan-300'
                : 'border-slate-800 bg-[#050914] text-slate-400 hover:text-white'
            }`}
          >
            <MessageSquareText className="h-3.5 w-3.5" />
            <span>{isFa ? 'نظرات مشتریان' : 'Customer Reviews'}</span>
            {pendingReviewsCount > 0 && (
              <span className="inline-flex min-w-[1.15rem] items-center justify-center rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#02040a]">
                {pendingReviewsCount}
              </span>
            )}
          </button>
        </div>

        {subTab === 'products' && (
          <div className="flex flex-wrap items-center gap-2">
            {filteredProducts.length > 0 && (
              <button
                type="button"
                onClick={handleExportProductsCsv}
                data-testid="admin-export-products-csv-btn"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-500/45 bg-emerald-500/10 px-2.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{isFa ? 'خروجی CSV' : 'CSV'}</span>
              </button>
            )}
            {products.length > 0 &&
              (confirmReset ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={async () => {
                      await resetDefaultProducts();
                      setConfirmReset(false);
                    }}
                    className="min-h-[38px] rounded-xl border border-rose-500 bg-rose-500/20 px-2.5 text-[11px] font-semibold text-rose-100"
                  >
                    {isFa ? 'تأیید پاک‌سازی' : 'Confirm Clear'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="min-h-[38px] rounded-xl border border-slate-700 bg-[#050914] px-2 text-[11px] text-slate-300"
                  >
                    {isFa ? 'انصراف' : 'Cancel'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-700 bg-[#050914] px-2.5 text-xs text-slate-300 hover:border-rose-400 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{isFa ? 'خالی کردن فروشگاه' : 'Clear Store'}</span>
                </button>
              ))}

            <button
              type="button"
              onClick={startNew}
              data-testid="admin-add-product-btn"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 text-xs font-semibold text-[#02040a] hover:bg-cyan-300"
            >
              <PackagePlus className="h-3.5 w-3.5" />
              <span>{isFa ? 'افزودن محصول جدید' : 'Add Product'}</span>
            </button>
          </div>
        )}
      </div>

      {adminError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          {adminError}
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          <Check className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* ==================== TAB A: PRODUCTS CATALOG ==================== */}
      {subTab === 'products' && (
        <div className="space-y-3">
          {/* Fast Filter Toolbar */}
          {products.length > 0 && (
            <div className="grid gap-2 sm:grid-cols-12">
              <div className="relative sm:col-span-6">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  aria-label={isFa ? 'جستجوی محصولات' : 'Search products'}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isFa ? 'جستجو در نام، SKU یا برچسب...' : 'Search title, SKU or tag...'}
                  className={`${INPUT_CLASS} ps-8`}
                />
              </div>
              <select
                aria-label={isFa ? 'فیلتر دسته‌بندی محصولات' : 'Filter products by category'}
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as 'all' | ProductCategoryId)
                }
                className="lg-select py-2 text-base sm:col-span-3 sm:text-xs"
              >
                <option value="all">{isFa ? 'همه دسته‌ها' : 'All Categories'}</option>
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
              <select
                aria-label={isFa ? 'فیلتر وضعیت محصولات' : 'Filter products by status'}
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value as
                      | 'all'
                      | 'public'
                      | 'hidden'
                      | 'low-stock'
                      | 'out-of-stock'
                  )
                }
                className="lg-select py-2 text-base sm:col-span-3 sm:text-xs"
              >
                <option value="all">{isFa ? 'همه وضعیت‌ها' : 'All Statuses'}</option>
                <option value="public">{isFa ? 'منتشرشده' : 'Public'}</option>
                <option value="hidden">{isFa ? 'مخفی' : 'Hidden'}</option>
                <option value="low-stock">{isFa ? 'موجودی کم (≤۳)' : 'Low Stock (≤3)'}</option>
                <option value="out-of-stock">{isFa ? 'ناموجود (۰)' : 'Out of Stock'}</option>
              </select>
            </div>
          )}

          {/* Multi-Select Batch Actions Bar */}
          {selectedIds.length > 0 && (
            <div
              data-testid="admin-products-batch-bar"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/45 bg-cyan-500/10 px-3.5 py-2.5 text-xs"
            >
              <span className="font-bold text-cyan-200">
                {isFa
                  ? `${selectedIds.length} محصول انتخاب شده`
                  : `${selectedIds.length} selected`}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={productsBusy}
                  onClick={() => void handleBatchAction('publish')}
                  className="min-h-[34px] rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                >
                  {isFa ? 'انتشار' : 'Publish'}
                </button>
                <button
                  type="button"
                  disabled={productsBusy}
                  onClick={() => void handleBatchAction('hide')}
                  className="min-h-[34px] rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
                >
                  {isFa ? 'مخفی‌سازی' : 'Hide'}
                </button>
                <button
                  type="button"
                  disabled={productsBusy}
                  onClick={() => void handleBatchAction('stock_add', 5)}
                  className="min-h-[34px] rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25"
                >
                  {isFa ? '+۵ موجودی' : '+5 Stock'}
                </button>
                {confirmBatchDelete ? (
                  <button
                    type="button"
                    disabled={productsBusy}
                    onClick={() => void handleBatchAction('delete')}
                    className="min-h-[34px] rounded-lg border border-rose-500 bg-rose-500/25 px-2.5 text-[11px] font-bold text-rose-100"
                  >
                    {isFa ? 'تأیید حذف گروهی' : 'Confirm Delete'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={productsBusy}
                    onClick={() => setConfirmBatchDelete(true)}
                    className="min-h-[34px] rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20"
                  >
                    {isFa ? 'حذف گروهی' : 'Delete'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedIds([]);
                    setConfirmBatchDelete(false);
                  }}
                  className="min-h-[34px] rounded-lg border border-slate-700 px-2 text-[11px] text-slate-300 hover:text-white"
                >
                  {isFa ? 'لغو' : 'Clear'}
                </button>
              </div>
            </div>
          )}

          {products.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#050914] p-6 text-center">
              <p className="text-xs font-semibold text-slate-200">
                {isFa ? 'فروشگاه در حال حاضر خالی است.' : 'Your store catalog is currently empty.'}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                {isFa
                  ? 'برای افزودن محصول مستقل با آپلود عکس یا ایمپورت پروژه، دکمه «افزودن محصول جدید» را بزنید.'
                  : 'Click "Add Product" to create a standalone product with photos or prefill from a project.'}
              </p>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#050914] p-5 text-center text-xs text-slate-400">
              {isFa ? 'محصولی با این فیلتر پیدا نشد.' : 'No products match the active filter.'}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredProducts.map((p, rowIdx) => {
                const disc = computeDiscountPercent(p.priceToman, p.compareAtToman);
                const photoCount = Math.max(
                  p.galleryUrls.length,
                  p.imageUrl ? 1 : 0
                );
                const isSelected = selectedIds.includes(p.id);
                return (
                  <div
                    key={p.id}
                    data-testid={`admin-product-row-${p.id}`}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-[#050914] p-3 ${
                      isSelected ? 'border-cyan-500/70' : 'border-slate-800'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectProduct(p.id)}
                        aria-label={`Select ${p.titleEn}`}
                        className="h-4 w-4 shrink-0 accent-cyan-500"
                      />
                      <div className="flex shrink-0 flex-col gap-0.5">
                        <button
                          type="button"
                          disabled={productsBusy || rowIdx === 0}
                          onClick={() => void handleMoveProductOrder(rowIdx, -1)}
                          aria-label={isFa ? 'انتقال به بالا' : 'Move up'}
                          className="inline-flex h-5 w-5 items-center justify-center rounded border border-slate-800 text-slate-400 hover:border-cyan-500 hover:text-white disabled:opacity-25"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={
                            productsBusy || rowIdx === filteredProducts.length - 1
                          }
                          onClick={() => void handleMoveProductOrder(rowIdx, 1)}
                          aria-label={isFa ? 'انتقال به پایین' : 'Move down'}
                          className="inline-flex h-5 w-5 items-center justify-center rounded border border-slate-800 text-slate-400 hover:border-cyan-500 hover:text-white disabled:opacity-25"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </div>
                      <div className="relative shrink-0">
                        <img
                          src={p.imageUrl}
                          alt={isFa ? p.titleFa : p.titleEn}
                          className="h-14 w-16 rounded-lg border border-slate-800 object-cover"
                        />
                        {photoCount > 1 && (
                          <span className="absolute bottom-0.5 end-0.5 rounded bg-black/75 px-1 font-mono text-[9px] text-white">
                            {photoCount}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[10px] text-cyan-400">
                            {p.sku}
                          </span>
                          {p.featured && (
                            <span className="rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                              ★ {isFa ? 'ویژه' : 'Featured'}
                            </span>
                          )}
                          {disc > 0 && (
                            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                              -{disc}%
                            </span>
                          )}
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
                          {formatShopPrice(p.priceToman, p.priceUsd, 'USD', 'en')}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {confirmDeleteId === p.id ? (
                        <>
                          <button
                            type="button"
                            disabled={productsBusy}
                            onClick={async () => {
                              await deleteProduct(p.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[36px] whitespace-nowrap rounded-lg border border-rose-500 bg-rose-500/20 px-2.5 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/30 disabled:opacity-50"
                          >
                            {isFa ? 'تأیید حذف' : 'Confirm Delete'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[36px] rounded-lg border border-slate-700 bg-[#050914] px-2 text-[11px] text-slate-300 hover:text-white"
                          >
                            {isFa ? 'انصراف' : 'Cancel'}
                          </button>
                        </>
                      ) : (
                        <>
                          {/* Inline Stock Stepper */}
                          <div
                            dir="ltr"
                            className="inline-flex h-9 items-center rounded-lg border border-slate-700 bg-slate-950"
                            title={isFa ? 'تنظیم سریع موجودی' : 'Quick stock adjuster'}
                          >
                            <button
                              type="button"
                              disabled={productsBusy || p.stockCount <= 0}
                              onClick={() =>
                                void saveProduct({
                                  ...p,
                                  stockCount: Math.max(0, p.stockCount - 1),
                                })
                              }
                              aria-label="Decrease stock"
                              className="inline-flex h-full w-8 items-center justify-center text-slate-300 hover:text-white disabled:opacity-30"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="min-w-[2.1rem] text-center font-mono text-[11px] font-bold tabular-nums text-slate-200">
                              {p.stockCount}
                            </span>
                            <button
                              type="button"
                              disabled={productsBusy}
                              onClick={() =>
                                void saveProduct({
                                  ...p,
                                  stockCount: p.stockCount + 1,
                                })
                              }
                              aria-label="Increase stock"
                              className="inline-flex h-full w-8 items-center justify-center text-slate-300 hover:text-white disabled:opacity-30"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={productsBusy}
                            onClick={() =>
                              void saveProduct({ ...p, featured: !p.featured })
                            }
                            title={isFa ? 'تغییر وضعیت ویژه' : 'Toggle Featured'}
                            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 ${
                              p.featured
                                ? 'text-amber-300'
                                : 'text-slate-400 hover:text-amber-300'
                            }`}
                          >
                            <Star className={`h-3.5 w-3.5 ${p.featured ? 'fill-amber-300' : ''}`} />
                          </button>

                          <button
                            type="button"
                            disabled={productsBusy}
                            onClick={() =>
                              void saveProduct({ ...p, isPublic: !p.isPublic })
                            }
                            title={p.isPublic ? (isFa ? 'مخفی کردن' : 'Hide') : isFa ? 'نمایش' : 'Show'}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:border-cyan-500 hover:text-cyan-400"
                          >
                            {p.isPublic ? (
                              <Eye className="h-3.5 w-3.5" />
                            ) : (
                              <EyeOff className="h-3.5 w-3.5 text-amber-300" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => duplicateProduct(p)}
                            title={isFa ? 'کپی محصول' : 'Duplicate'}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:border-cyan-500 hover:text-cyan-400"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => startEdit(p)}
                            className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-700 px-2.5 text-xs text-slate-200 hover:border-cyan-500 hover:text-cyan-400"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>{isFa ? 'ویرایش' : 'Edit'}</span>
                          </button>

                          <button
                            type="button"
                            disabled={productsBusy}
                            onClick={() => setConfirmDeleteId(p.id)}
                            aria-label={isFa ? 'حذف محصول' : 'Delete product'}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 text-rose-400 hover:border-rose-500 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB B: CUSTOMER REVIEWS MODERATOR ==================== */}
      {subTab === 'reviews' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="grid flex-1 gap-2 sm:grid-cols-2">
              <select
                aria-label={isFa ? 'فیلتر وضعیت دیدگاه‌ها' : 'Filter reviews by status'}
                value={reviewStatusFilter}
                onChange={(e) =>
                  setReviewStatusFilter(e.target.value as 'all' | ShopReviewStatus)
                }
                className="lg-select py-2 text-base sm:text-xs"
              >
                <option value="all">{isFa ? 'همه وضعیت‌ها' : 'All Review Statuses'}</option>
                <option value="pending">{isFa ? 'در انتظار تأیید' : 'Pending Moderation'}</option>
                <option value="approved">{isFa ? 'تأییدشده' : 'Approved'}</option>
                <option value="rejected">{isFa ? 'ردشده' : 'Rejected'}</option>
              </select>

              <select
                aria-label={isFa ? 'فیلتر دیدگاه‌ها بر اساس محصول' : 'Filter reviews by product'}
                value={reviewProductFilter}
                onChange={(e) => setReviewProductFilter(e.target.value)}
                className="lg-select py-2 text-base sm:text-xs"
              >
                <option value="all">{isFa ? 'همه محصولات' : 'All Products'}</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {isFa ? p.titleFa : p.titleEn}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowAddReview((v) => !v);
                if (!newRevProductId && products[0]) {
                  setNewRevProductId(products[0].id);
                }
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-cyan-500/50 bg-cyan-500/15 px-3 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{isFa ? 'افزودن نظر تأییدشده' : 'Add Verified Review'}</span>
            </button>
          </div>

          {showAddReview && (
            <form
              onSubmit={handleCreateAdminReview}
              className="space-y-3 rounded-xl border border-cyan-500/35 bg-[#050914] p-3.5"
            >
              <div className="grid gap-2.5 sm:grid-cols-3">
                <select
                  aria-label={isFa ? 'محصول برای دیدگاه جدید' : 'Product for new review'}
                  value={newRevProductId || products[0]?.id || ''}
                  onChange={(e) => setNewRevProductId(e.target.value)}
                  className="lg-select py-2 text-base sm:text-xs"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {isFa ? p.titleFa : p.titleEn}
                    </option>
                  ))}
                </select>
                <input
                  aria-label={isFa ? 'نام مشتری نویسنده دیدگاه' : 'Review author customer name'}
                  type="text"
                  required
                  value={newRevAuthor}
                  onChange={(e) => setNewRevAuthor(e.target.value)}
                  placeholder={isFa ? 'نام مشتری *' : 'Customer Name *'}
                  className={INPUT_CLASS}
                />
                <select
                  aria-label={isFa ? 'امتیاز دیدگاه جدید' : 'New review rating'}
                  value={newRevRating}
                  onChange={(e) => setNewRevRating(Number(e.target.value))}
                  className="lg-select py-2 text-base sm:text-xs"
                >
                  {[5, 4, 3, 2, 1].map((s) => (
                    <option key={s} value={s}>
                      {s} ★
                    </option>
                  ))}
                </select>
              </div>
              <input
                aria-label={isFa ? 'عنوان دیدگاه مشتری' : 'Customer review headline'}
                type="text"
                value={newRevTitle}
                onChange={(e) => setNewRevTitle(e.target.value)}
                placeholder={isFa ? 'تیتر نظر (اختیاری)' : 'Headline (optional)'}
                className={INPUT_CLASS}
              />
              <textarea
                aria-label={isFa ? 'متن دیدگاه مشتری' : 'Customer review text'}
                rows={2}
                required
                value={newRevComment}
                onChange={(e) => setNewRevComment(e.target.value)}
                placeholder={isFa ? 'متن نظر مشتری *' : 'Review text *'}
                className={INPUT_CLASS}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={newRevVerified}
                    onChange={(e) => setNewRevVerified(e.target.checked)}
                    className="h-4 w-4 accent-[#10B981]"
                  />
                  <span>{isFa ? 'نشان خریدار تأییدشده' : 'Mark as Verified Purchase'}</span>
                </label>
                <button
                  type="submit"
                  disabled={adminReviewsBusy || products.length === 0}
                  className="min-h-[38px] rounded-xl bg-cyan-500 px-4 text-xs font-semibold text-[#02040a] hover:bg-cyan-300 disabled:opacity-50"
                >
                  {isFa ? 'ثبت و انتشار' : 'Publish Review'}
                </button>
              </div>
            </form>
          )}

          {filteredAdminReviews.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#050914] p-6 text-center text-xs text-slate-400">
              {isFa
                ? 'نظری با فیلتر انتخاب‌شده یافت نشد.'
                : 'No customer reviews match this filter yet.'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredAdminReviews.map((rev: ShopProductReview) => {
                const matchedProd = products.find((p) => p.id === rev.productId);
                const replyValue =
                  replyDrafts[rev.id] !== undefined
                    ? replyDrafts[rev.id]
                    : (rev.adminReply ?? '');
                return (
                  <div
                    key={rev.id}
                    data-testid={`admin-review-row-${rev.id}`}
                    className="space-y-2.5 rounded-xl border border-slate-800 bg-[#050914] p-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-white">
                            {rev.authorName}
                          </span>
                          <span className="font-mono text-[11px] text-amber-300">
                            {'★'.repeat(rev.rating)}
                          </span>
                          {rev.verifiedPurchase && (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                              <ShieldCheck className="h-3 w-3" />
                              {isFa ? 'خریدار' : 'Verified'}
                            </span>
                          )}
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              rev.status === 'approved'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : rev.status === 'rejected'
                                  ? 'bg-rose-500/15 text-rose-300'
                                  : 'bg-amber-400/15 text-amber-300'
                            }`}
                          >
                            {rev.status === 'approved'
                              ? isFa
                                ? 'منتشرشده'
                                : 'Approved'
                              : rev.status === 'rejected'
                                ? isFa
                                  ? 'ردشده'
                                  : 'Rejected'
                                : isFa
                                  ? 'در انتظار'
                                  : 'Pending'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-cyan-400">
                          {matchedProd
                            ? isFa
                              ? matchedProd.titleFa
                              : matchedProd.titleEn
                            : rev.productId}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {rev.status !== 'approved' && (
                          <button
                            type="button"
                            disabled={adminReviewsBusy}
                            onClick={() =>
                              void moderateReview(rev.id, { status: 'approved' })
                            }
                            className="min-h-[34px] rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-2.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
                          >
                            {isFa ? 'تأیید و انتشار' : 'Approve'}
                          </button>
                        )}
                        {rev.status !== 'rejected' && (
                          <button
                            type="button"
                            disabled={adminReviewsBusy}
                            onClick={() =>
                              void moderateReview(rev.id, { status: 'rejected' })
                            }
                            className="min-h-[34px] rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20"
                          >
                            {isFa ? 'رد کردن' : 'Reject'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={adminReviewsBusy}
                          onClick={() => void deleteReview(rev.id)}
                          aria-label={isFa ? 'حذف نظر' : 'Delete review'}
                          className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-slate-700 text-rose-400 hover:border-rose-500 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {rev.title && (
                      <p className="text-xs font-semibold text-slate-100">{rev.title}</p>
                    )}
                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-300">
                      {rev.comment}
                    </p>

                    <div className="flex gap-2 border-t border-slate-800/80 pt-2">
                      <input
                        aria-label={isFa ? 'پاسخ مدیر به دیدگاه' : 'Admin reply to review'}
                        type="text"
                        value={replyValue}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({
                            ...prev,
                            [rev.id]: e.target.value,
                          }))
                        }
                        placeholder={
                          isFa ? 'پاسخ فروشنده (نمایش عمومی)...' : 'Public seller reply...'
                        }
                        className={INPUT_CLASS}
                      />
                      <button
                        type="button"
                        disabled={adminReviewsBusy}
                        onClick={() =>
                          void moderateReview(rev.id, {
                            adminReply: replyValue.trim(),
                          }).then((ok) => {
                            if (ok) {
                              showToast(isFa ? 'پاسخ ذخیره شد.' : 'Reply saved.');
                            }
                          })
                        }
                        className="min-h-[38px] shrink-0 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
                      >
                        {isFa ? 'ثبت پاسخ' : 'Save Reply'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
