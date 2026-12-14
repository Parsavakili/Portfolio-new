import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Expand,
  Heart,
  Images,
  Minus,
  Plus,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  X,
} from 'lucide-react';
import type { ImageAsset } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import {
  SHOP_CATEGORY_LABELS,
  computeDiscountPercent,
  formatShopPrice,
  getUnitPrices,
} from '../shop/shopLogic';
import { useShopStore } from '../store/useShopStore';
import { isMiniCcsProduct } from '../utils/miniccsDetection';
import { PortfolioImage } from './PortfolioImage';
import { ProductReviewsSection } from './ProductReviewsSection';
import { useBodyScrollLock } from '../utils/scrollLock';

const LazyMiniCcs3DViewer = lazy(() =>
  import('./MiniCcs3DViewer').then((m) => ({ default: m.MiniCcs3DViewer }))
);

interface ProductDetailModalProps {
  onOpenLightbox: (images: ImageAsset[], index: number) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  onOpenLightbox,
}) => {
  const { language, isRtl, t, siteSettings } = usePortfolioI18n();
  const isFa = language === 'fa';

  const selectedProductId = useShopStore((s) => s.selectedProductId);
  const products = useShopStore((s) => s.products);
  const productsLoaded = useShopStore((s) => s.productsLoaded);
  const currency = useShopStore((s) => s.currency);
  const wishlistIds = useShopStore((s) => s.wishlistIds);
  const ratingSummaries = useShopStore((s) => s.ratingSummaries);
  const closeProductModal = useShopStore((s) => s.closeProductModal);
  const openProductModal = useShopStore((s) => s.openProductModal);
  const addToCart = useShopStore((s) => s.addToCart);
  const openDrawer = useShopStore((s) => s.openDrawer);
  const toggleWishlist = useShopStore((s) => s.toggleWishlist);

  const product = selectedProductId
    ? products.find((p) => p.id === selectedProductId) ?? null
    : null;

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [mediaView, setMediaView] = useState<'3d' | 'gallery'>('gallery');
  const [variantId, setVariantId] = useState<string | undefined>(undefined);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const isMiniCcs = isMiniCcsProduct(product);

  // Reset modal selection state ONLY when opening a different product (not on live price/stock updates)
  useEffect(() => {
    if (!product) return;
    setActiveImageIdx(0);
    setMediaView(isMiniCcsProduct(product) ? '3d' : 'gallery');
    setVariantId(product.variants[0]?.id);
    setQty(1);
    setAdded(false);
    setCopiedLink(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id]);

  // Reconcile variant, quantity, and gallery index seamlessly when live product edits arrive
  useEffect(() => {
    if (!product) return;
    const galleryLen =
      product.galleryUrls.length > 0
        ? product.galleryUrls.length
        : product.imageUrl
          ? 1
          : 0;
    setActiveImageIdx((prev) =>
      galleryLen > 0 && prev >= galleryLen ? 0 : prev
    );
    setVariantId((prev) => {
      if (product.variants.length === 0) return undefined;
      if (prev && product.variants.some((v) => v.id === prev)) return prev;
      return product.variants[0]?.id;
    });
    const maxQty = Math.max(1, product.stockCount);
    setQty((prev) => (prev > maxQty ? maxQty : prev < 1 ? 1 : prev));
  }, [product]);

  // If the product is deleted or hidden by admin while open, close the modal cleanly
  useEffect(() => {
    if (productsLoaded && selectedProductId && !product) {
      closeProductModal();
    }
  }, [productsLoaded, selectedProductId, product, closeProductModal]);

  useBodyScrollLock(Boolean(product));

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeProductModal();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [product, closeProductModal]);

  const relatedProducts = useMemo(() => {
    if (!product) return [];
    const currentTags = new Set(product.tags.map((tag) => tag.toLowerCase()));
    return products
      .filter((p) => p.id !== product.id && p.isPublic)
      .map((p) => {
        let score = p.category === product.category ? 3 : 0;
        for (const tag of p.tags) {
          if (currentTags.has(tag.toLowerCase())) score += 1;
        }
        if (p.stockCount > 0) score += 0.5;
        return { p, score };
      })
      .sort((a, b) => b.score - a.score || a.p.sortOrder - b.p.sortOrder)
      .slice(0, 3)
      .map((entry) => entry.p);
  }, [product, products]);

  if (!product) return null;

  const title = isFa ? product.titleFa : product.titleEn;
  const subtitle = isFa ? product.subtitleFa : product.subtitleEn;
  const description = isFa ? product.descriptionFa : product.descriptionEn;
  const specs = isFa ? product.specsFa : product.specsEn;
  const leadTime = isFa ? product.leadTimeFa : product.leadTimeEn;
  const warranty = isFa ? product.warrantyFa : product.warrantyEn;
  const badgeText = (isFa ? product.badgeFa : product.badgeEn)?.trim() || '';
  const isWishlisted = wishlistIds.includes(product.id);
  const reviewsEnabled =
    siteSettings.shopEnableReviews && product.allowReviews !== false;
  const ratingSummary = ratingSummaries[product.id];

  const gallery =
    product.galleryUrls.length > 0
      ? product.galleryUrls
      : [product.imageUrl].filter(Boolean);
  const imageAssets: ImageAsset[] = (
    gallery.length > 0 ? gallery : ['']
  ).map((src, idx) => ({
    src,
    alt: `${title} (${idx + 1})`,
    caption: subtitle,
    slotLabel: product.sku,
    blueprint: product.blueprint as ImageAsset['blueprint'],
    label: product.sku,
  }));
  const currentAsset = imageAssets[activeImageIdx] ?? imageAssets[0];

  const { unitToman, unitUsd } = getUnitPrices(product, variantId);
  const outOfStock = product.stockCount <= 0;
  const lowStock = product.stockCount > 0 && product.stockCount <= 3;
  const hasCompareAtInCurrency =
    currency === 'USD'
      ? Boolean(product.compareAtUsd && product.compareAtUsd > product.priceUsd)
      : Boolean(product.compareAtToman && product.compareAtToman > product.priceToman);
  const showCompareAt =
    hasCompareAtInCurrency &&
    (product.variants.length === 0 || variantId === product.variants[0]?.id);
  const discountPct = showCompareAt
    ? computeDiscountPercent(
        currency === 'USD' ? product.priceUsd : product.priceToman,
        currency === 'USD' ? product.compareAtUsd : product.compareAtToman
      )
    : 0;

  const handleAddAndOpenCart = (openCartAfter: boolean) => {
    if (outOfStock) return;
    addToCart(product.id, variantId, qty);
    if (openCartAfter) {
      closeProductModal();
      openDrawer('cart');
    } else {
      setAdded(true);
      window.setTimeout(() => setAdded(false), 1400);
    }
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/#shop?item=${encodeURIComponent(product.id)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title, text: subtitle || title, url });
        return;
      }
    } catch {
      // Fallback to clipboard when native share sheet is dismissed/unavailable
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const jumpToReviews = () => {
    const el = document.getElementById('product-reviews-section');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shop-product-modal-title"
      data-allow-scroll="true"
      dir={isRtl ? 'rtl' : 'ltr'}
      onClick={closeProductModal}
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-[#02040a]/75 p-2.5 backdrop-blur-sm sm:p-6"
    >
      <div
        data-allow-scroll="true"
        onClick={(e) => e.stopPropagation()}
        className="lg-modal-adaptive relative max-h-[92dvh] w-full max-w-4xl overflow-y-auto overscroll-contain [touch-action:pan-y_pinch-zoom] rounded-3xl"
      >
        <div className="sticky top-0 z-20 flex items-center justify-between gap-2.5 border-b border-slate-200/70 bg-white/80 px-4 py-3.5 backdrop-blur-md sm:gap-4 sm:px-6 sm:py-4 dark:border-white/12 dark:bg-[#091122]/85">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="typo-ui truncate text-[11px] font-medium text-cyan-700 sm:text-xs dark:text-cyan-300">
                {SHOP_CATEGORY_LABELS[language][product.category]} ·{' '}
                <span dir="ltr" className="typo-spec">
                  {product.sku}
                </span>
              </p>
              {badgeText && (
                <span className="rounded-full border border-emerald-500/40 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  {badgeText}
                </span>
              )}
            </div>
            <h3
              id="shop-product-modal-title"
              className="mt-0.5 truncate text-lg font-bold tracking-tight text-slate-950 sm:text-2xl dark:text-white"
            >
              {title}
            </h3>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              aria-pressed={isWishlisted}
              aria-label={isWishlisted ? t.shop.wishlistRemove : t.shop.wishlistAdd}
              title={isWishlisted ? t.shop.wishlistRemove : t.shop.wishlistAdd}
              data-testid="modal-wishlist-btn"
              className={`lg-btn--adaptive inline-flex h-10 w-10 items-center justify-center rounded-full sm:h-9 sm:w-9 ${
                isWishlisted ? 'text-rose-500 dark:text-rose-400' : ''
              }`}
            >
              <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-current' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => void handleShare()}
              aria-label={copiedLink ? t.shop.linkCopied : t.shop.shareBtn}
              title={copiedLink ? t.shop.linkCopied : t.shop.shareBtn}
              className="lg-btn--adaptive inline-flex h-10 w-10 items-center justify-center rounded-full sm:h-9 sm:w-9"
            >
              {copiedLink ? (
                <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Share2 className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={closeProductModal}
              aria-label={isFa ? 'بستن' : 'Close'}
              className="lg-btn--adaptive inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full sm:h-9 sm:w-9"
            >
              <X className="h-4.5 w-4.5 sm:h-4 sm:w-4" />
            </button>
          </div>
        </div>

        <div className="grid gap-5 p-4 sm:gap-8 sm:p-6 lg:grid-cols-12">
          {/* Left Sticky Media Gallery / Interactive 3D PCB */}
          <div className="min-w-0 space-y-3 lg:col-span-6">
            {isMiniCcs && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 rounded-full border border-slate-200/80 bg-slate-100/80 p-1 dark:border-white/15 dark:bg-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => setMediaView('3d')}
                    className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors ${
                      mediaView === '3d'
                        ? 'bg-cyan-500 text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    <Box className="h-3.5 w-3.5 shrink-0" />
                    <span>{isFa ? 'مدل سه‌بعدی تعاملی' : 'Interactive 3D'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMediaView('gallery')}
                    className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors ${
                      mediaView === 'gallery'
                        ? 'bg-cyan-500 text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    <Images className="h-3.5 w-3.5 shrink-0" />
                    <span>{isFa ? 'تصاویر محصول' : 'Photos'}</span>
                  </button>
                </div>
                {discountPct > 0 && (
                  <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 font-mono text-[11px] font-bold text-white shadow">
                    {isFa ? `${discountPct}٪ تخفیف` : `${discountPct}% OFF`}
                  </span>
                )}
              </div>
            )}

            {isMiniCcs && mediaView === '3d' ? (
              <div
                dir="ltr"
                className="relative overflow-hidden rounded-xl border border-slate-700/70 bg-[#0b1322]"
              >
                <Suspense
                  fallback={
                    <div className="flex aspect-[4/3] w-full items-center justify-center bg-[#0b1322] font-mono text-xs text-slate-300">
                      {isFa
                        ? 'در حال بارگذاری مدل سه‌بعدی MINICCS...'
                        : 'Loading 3D MINICCS V.1...'}
                    </div>
                  }
                >
                  <LazyMiniCcs3DViewer
                    language={language}
                    aspectClassName="aspect-[4/3]"
                    lazyMountInViewport={false}
                  />
                </Suspense>
              </div>
            ) : (
              <>
                <div
                  dir="ltr"
                  className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <PortfolioImage
                    asset={currentAsset}
                    aspectClass="aspect-[4/3]"
                    onOpenLightbox={() => onOpenLightbox(imageAssets, activeImageIdx)}
                  />
                  {!isMiniCcs && discountPct > 0 && (
                    <span className="absolute start-2.5 top-2.5 z-10 rounded-full bg-emerald-600 px-2.5 py-0.5 font-mono text-[11px] font-bold text-white shadow">
                      {isFa ? `${discountPct}٪ تخفیف` : `${discountPct}% OFF`}
                    </span>
                  )}
                  {imageAssets.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label={t.lightbox.prevImage}
                        onClick={() =>
                          setActiveImageIdx(
                            (prev) => (prev - 1 + imageAssets.length) % imageAssets.length
                          )
                        }
                        className="absolute left-2.5 top-1/2 z-20 inline-flex h-10 w-10 shrink-0 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-slate-950/75 text-white shadow-md backdrop-blur-md transition-all hover:border-cyan-400/70 active:scale-95"
                      >
                        <ChevronLeft className="h-5 w-5 shrink-0" />
                      </button>
                      <button
                        type="button"
                        aria-label={t.lightbox.nextImage}
                        onClick={() =>
                          setActiveImageIdx((prev) => (prev + 1) % imageAssets.length)
                        }
                        className="absolute right-2.5 top-1/2 z-20 inline-flex h-10 w-10 shrink-0 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-slate-950/75 text-white shadow-md backdrop-blur-md transition-all hover:border-cyan-400/70 active:scale-95"
                      >
                        <ChevronRight className="h-5 w-5 shrink-0" />
                      </button>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  {imageAssets.length > 1 && (
                    <div className="flex flex-wrap gap-1.5">
                      {imageAssets.map((img, i) => (
                        <button
                          key={`${img.src}-${i}`}
                          type="button"
                          onClick={() => setActiveImageIdx(i)}
                          className={`min-h-[36px] min-w-[36px] rounded-md border px-2.5 py-1 font-mono text-xs transition-colors ${
                            i === activeImageIdx
                              ? 'border-cyan-600 bg-cyan-50 text-cyan-900 dark:border-cyan-500 dark:bg-cyan-500/15 dark:text-cyan-400'
                              : 'border-slate-200 text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:text-slate-400 dark:hover:text-white'
                          }`}
                        >
                          {i + 1}
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenLightbox(imageAssets, activeImageIdx)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 font-mono text-xs text-cyan-700 hover:underline dark:text-cyan-400"
                  >
                    <Expand className="h-3.5 w-3.5" />
                    {t.projects.openFullscreen}
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Right Purchase Module */}
          <div className="flex min-w-0 flex-col lg:col-span-6">
            {reviewsEnabled && ratingSummary && ratingSummary.totalCount > 0 && (
              <button
                type="button"
                onClick={jumpToReviews}
                className="mb-3 inline-flex w-fit items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-400/20 dark:text-amber-300"
              >
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                <span className="typo-telemetry tabular-nums">
                  {ratingSummary.averageRating.toFixed(1)}
                </span>
                <span className="opacity-75">
                  ({t.shop.reviewsCountLabel(ratingSummary.totalCount)})
                </span>
              </button>
            )}

            <p className="text-[15px] leading-relaxed text-slate-600 dark:text-slate-300">
              {description || subtitle}
            </p>

            {/* Price & Stock */}
            <div className="mt-5 flex flex-wrap items-baseline justify-between gap-3 border-y border-slate-200 py-4 dark:border-slate-800">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <span className="typo-telemetry text-2xl font-bold tabular-nums text-slate-950 sm:text-3xl dark:text-white">
                  {formatShopPrice(unitToman, unitUsd, currency, language)}
                </span>
                {showCompareAt && (
                  <span className="font-mono text-sm tabular-nums text-slate-400 line-through">
                    {formatShopPrice(
                      product.compareAtToman ?? product.priceToman,
                      product.compareAtUsd ?? product.priceUsd,
                      currency,
                      language
                    )}
                  </span>
                )}
              </div>

              <span
                className={`font-mono text-xs font-semibold tabular-nums ${
                  outOfStock
                    ? 'text-rose-600 dark:text-rose-400'
                    : lowStock
                      ? 'text-amber-600 dark:text-amber-300'
                      : 'text-emerald-700 dark:text-[#10B981]'
                }`}
              >
                {outOfStock
                  ? t.shop.outOfStockLabel
                  : lowStock
                    ? t.shop.lowStockLabel(product.stockCount)
                    : t.shop.inStockLabel(product.stockCount)}
              </span>
            </div>

            {/* Variants */}
            {product.variants.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {t.shop.variantTitle}
                </p>
                <div className="flex flex-wrap gap-2">
                  {product.variants.map((v) => {
                    const selected = v.id === variantId;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setVariantId(v.id)}
                        className={`lg-btn--adaptive min-h-[40px] rounded-xl px-3 py-2 text-xs font-medium ${
                          selected
                            ? 'ring-2 ring-cyan-500/70 text-cyan-900 dark:text-cyan-200'
                            : ''
                        }`}
                      >
                        {isFa ? v.labelFa : v.labelEn}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quantity Stepper + Buy CTAs */}
            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
              <div className="lg-tile--adaptive inline-flex h-11 self-start items-center rounded-xl sm:h-10 sm:self-auto">
                <button
                  type="button"
                  disabled={outOfStock || qty <= 1}
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="inline-flex h-full w-11 items-center justify-center text-slate-600 hover:text-slate-950 disabled:opacity-35 sm:w-9 dark:text-slate-300 dark:hover:text-white"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[2.2rem] text-center font-mono text-sm font-semibold tabular-nums text-slate-950 dark:text-white">
                  {qty}
                </span>
                <button
                  type="button"
                  disabled={outOfStock || qty >= product.stockCount}
                  onClick={() => setQty((q) => Math.min(product.stockCount, q + 1))}
                  aria-label="Increase quantity"
                  className="inline-flex h-full w-11 items-center justify-center text-slate-600 hover:text-slate-950 disabled:opacity-35 sm:w-9 dark:text-slate-300 dark:hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="typo-hud flex flex-1 items-center gap-2">
                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => handleAddAndOpenCart(false)}
                  className={`inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-all disabled:opacity-40 sm:h-10 ${
                    added
                      ? 'bg-emerald-600 text-white dark:bg-[#10B981] dark:text-[#0A0E17]'
                      : 'lg-btn--adaptive'
                  }`}
                >
                  {added ? (
                    <>
                      <Check className="h-4 w-4" />
                      <span>{t.shop.addedFeedback}</span>
                    </>
                  ) : (
                    <span>{t.shop.addToCart}</span>
                  )}
                </button>

                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => handleAddAndOpenCart(true)}
                  className="lg-btn--prominent inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold sm:h-10"
                >
                  <ShoppingBag className="h-4 w-4 shrink-0" />
                  <span>{t.shop.proceedCheckout}</span>
                </button>
              </div>
            </div>

            {/* Dispatch & Warranty */}
            <div className="lg-tile--adaptive mt-5 grid grid-cols-1 gap-2 p-3.5 text-xs">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                <Truck className="h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-300" />
                <span>
                  <strong className="font-semibold">{t.shop.leadTimeLabel}:</strong>{' '}
                  {leadTime}
                </span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-[#10B981]" />
                <span>
                  <strong className="font-semibold">{t.shop.warrantyLabel}:</strong>{' '}
                  {warranty}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Specifications List */}
        {specs.length > 0 && (
          <div className="border-t border-slate-200 px-4 py-4 sm:px-6 sm:py-5 dark:border-slate-800">
            <h4 className="text-sm font-semibold text-slate-700 dark:text-cyan-300/90">
              {t.shop.specsTitle}
            </h4>
            <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {specs.map((line, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300"
                >
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-[#10B981]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Customer Reviews & Star Ratings */}
        {reviewsEnabled && <ProductReviewsSection product={product} />}

        {/* Related Hardware Strip */}
        {relatedProducts.length > 0 && (
          <div className="border-t border-slate-200 px-4 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-6 dark:border-slate-800">
            <h4 className="mb-3 text-sm font-bold text-slate-900 dark:text-white">
              {t.shop.relatedProductsTitle}
            </h4>
            <div className="grid gap-3 sm:grid-cols-3">
              {relatedProducts.map((rel) => {
                const relTitle = isFa ? rel.titleFa : rel.titleEn;
                const relPrice = getUnitPrices(rel, rel.variants[0]?.id);
                return (
                  <button
                    key={rel.id}
                    type="button"
                    onClick={() => openProductModal(rel.id)}
                    className="lg-tile--adaptive flex items-center gap-3 rounded-2xl p-2.5 text-start transition-transform hover:-translate-y-0.5"
                  >
                    <img
                      src={rel.imageUrl}
                      alt={relTitle}
                      className="h-14 w-16 shrink-0 rounded-xl border border-slate-200/80 object-cover dark:border-slate-800"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-slate-950 dark:text-white">
                        {relTitle}
                      </p>
                      <p className="mt-1 font-mono text-[11px] font-semibold tabular-nums text-cyan-700 dark:text-cyan-300">
                        {formatShopPrice(
                          relPrice.unitToman,
                          relPrice.unitUsd,
                          currency,
                          language
                        )}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
