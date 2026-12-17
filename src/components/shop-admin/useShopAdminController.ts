import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getPortfolioData } from '../../i18n/translations';
import { buildProductsCsv } from '../../shop/shopLogic';
import type {
  ProductCategoryId,
  ShopProduct,
  ShopProductVariant,
  ShopReviewStatus,
} from '../../shop/shopTypes';
import { useShopStore } from '../../store/useShopStore';
import {
  MAX_PRODUCT_SAFE_BYTES,
  compressProductImageFile,
  estimateProductPayloadBytes,
} from '../../utils/imageUpload';
import {
  MAX_GALLERY_PHOTOS,
  makeEmptyProduct,
} from './productEditorConstants';

export type ShopProductStatusFilter =
  | 'all'
  | 'public'
  | 'hidden'
  | 'low-stock'
  | 'out-of-stock';

export function useShopAdminController(isFa: boolean) {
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
  const [statusFilter, setStatusFilter] = useState<ShopProductStatusFilter>('all');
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
  const [reviewStatusFilter, setReviewStatusFilter] = useState<
    'all' | ShopReviewStatus
  >('all');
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
          imageUrl:
            prev.imageUrl && nextGallery.includes(prev.imageUrl)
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

  const updateVariantRow = (idx: number, patch: Partial<ShopProductVariant>) => {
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

  return {
    products,
    productsBusy,
    adminError,
    adminReviewsBusy,
    saveProduct,
    deleteProduct,
    resetDefaultProducts,
    moderateReview,
    deleteReview,
    subTab,
    setSubTab,
    searchQuery,
    setSearchQuery,
    categoryFilter,
    setCategoryFilter,
    statusFilter,
    setStatusFilter,
    selectedIds,
    setSelectedIds,
    confirmBatchDelete,
    setConfirmBatchDelete,
    editing,
    setEditing,
    specsEnText,
    setSpecsEnText,
    specsFaText,
    setSpecsFaText,
    tagsText,
    setTagsText,
    manualUrlInput,
    setManualUrlInput,
    uploadBusy,
    uploadError,
    dragOver,
    setDragOver,
    notice,
    confirmReset,
    setConfirmReset,
    confirmDeleteId,
    setConfirmDeleteId,
    photoInputRef,
    reviewStatusFilter,
    setReviewStatusFilter,
    reviewProductFilter,
    setReviewProductFilter,
    replyDrafts,
    setReplyDrafts,
    showAddReview,
    setShowAddReview,
    newRevProductId,
    setNewRevProductId,
    newRevRating,
    setNewRevRating,
    newRevAuthor,
    setNewRevAuthor,
    newRevTitle,
    setNewRevTitle,
    newRevComment,
    setNewRevComment,
    newRevVerified,
    setNewRevVerified,
    projectTemplates,
    showToast,
    pendingReviewsCount,
    filteredProducts,
    toggleSelectProduct,
    handleBatchAction,
    handleMoveProductOrder,
    handleExportProductsCsv,
    startEdit,
    startNew,
    duplicateProduct,
    applyProjectTemplate,
    handlePhotoFiles,
    handleAddManualUrl,
    setCoverPhoto,
    movePhoto,
    removePhoto,
    addVariantRow,
    updateVariantRow,
    removeVariantRow,
    draftPayloadBytes,
    payloadOverLimit,
    handleSave,
    filteredAdminReviews,
    handleCreateAdminReview,
  };
}

export type ShopAdminController = ReturnType<typeof useShopAdminController>;
