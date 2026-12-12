import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Expand,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Truck,
  X,
} from 'lucide-react';
import type { ImageAsset } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import {
  SHOP_CATEGORY_LABELS,
  formatShopPrice,
  getUnitPrices,
} from '../shop/shopLogic';
import { useShopStore } from '../store/useShopStore';
import { PortfolioImage } from './PortfolioImage';
import { useBodyScrollLock } from '../utils/scrollLock';

interface ProductDetailModalProps {
  onOpenLightbox: (images: ImageAsset[], index: number) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  onOpenLightbox,
}) => {
  const { language, isRtl, t } = usePortfolioI18n();
  const isFa = language === 'fa';

  const selectedProductId = useShopStore((s) => s.selectedProductId);
  const products = useShopStore((s) => s.products);
  const currency = useShopStore((s) => s.currency);
  const closeProductModal = useShopStore((s) => s.closeProductModal);
  const addToCart = useShopStore((s) => s.addToCart);
  const openDrawer = useShopStore((s) => s.openDrawer);

  const product = selectedProductId
    ? products.find((p) => p.id === selectedProductId) ?? null
    : null;

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [variantId, setVariantId] = useState<string | undefined>(undefined);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    if (!product) return;
    setActiveImageIdx(0);
    setVariantId(product.variants[0]?.id);
    setQty(1);
    setAdded(false);
  }, [product]);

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

  if (!product) return null;

  const title = isFa ? product.titleFa : product.titleEn;
  const subtitle = isFa ? product.subtitleFa : product.subtitleEn;
  const description = isFa ? product.descriptionFa : product.descriptionEn;
  const specs = isFa ? product.specsFa : product.specsEn;
  const leadTime = isFa ? product.leadTimeFa : product.leadTimeEn;
  const warranty = isFa ? product.warrantyFa : product.warrantyEn;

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
        <div className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200/70 bg-white/75 px-4 py-3.5 backdrop-blur-md sm:gap-4 sm:px-6 sm:py-4 dark:border-white/12 dark:bg-[#091122]/75">
          <div className="min-w-0">
            <p className="typo-ui truncate text-[11px] font-medium text-cyan-700 sm:text-xs dark:text-cyan-300">
              {SHOP_CATEGORY_LABELS[language][product.category]} ·{' '}
              <span dir="ltr" className="typo-spec">
                {product.sku}
              </span>
            </p>
            <h3
              id="shop-product-modal-title"
              className="mt-0.5 truncate text-lg font-bold tracking-tight text-slate-950 sm:text-2xl dark:text-white"
            >
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={closeProductModal}
            aria-label={isFa ? 'بستن' : 'Close'}
            className="lg-btn--adaptive inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full sm:h-9 sm:w-9"
          >
            <X className="h-4.5 w-4.5 sm:h-4 sm:w-4" />
          </button>
        </div>

        <div className="grid gap-5 p-4 sm:gap-8 sm:p-6 lg:grid-cols-12">
          {/* Left Sticky Media Gallery */}
          <div className="space-y-3 lg:col-span-6">
            <div
              dir="ltr"
              className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800"
            >
              <PortfolioImage
                asset={currentAsset}
                aspectClass="aspect-[4/3]"
                onOpenLightbox={() => onOpenLightbox(imageAssets, activeImageIdx)}
              />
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
                      className={`rounded-md border px-2.5 py-1 font-mono text-xs transition-colors ${
                        i === activeImageIdx
                          ? 'border-cyan-600 bg-cyan-50 text-cyan-900 dark:border-cyan-500 dark:bg-cyan-500/15 dark:text-cyan-500'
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
                className="inline-flex items-center gap-1.5 font-mono text-xs text-cyan-700 hover:underline dark:text-cyan-500"
              >
                <Expand className="h-3.5 w-3.5" />
                {t.projects.openFullscreen}
              </button>
            </div>
          </div>

          {/* Right Purchase Module */}
          <div className="flex flex-col lg:col-span-6">
            <p className="text-[15px] leading-relaxed text-slate-600 dark:text-slate-300">
              {description || subtitle}
            </p>

            {/* Price & Stock */}
            <div className="mt-5 flex flex-wrap items-baseline justify-between gap-3 border-y border-slate-200 py-4 dark:border-slate-800">
              <div className="flex items-baseline gap-3">
                <span className="typo-telemetry text-2xl font-bold tabular-nums text-slate-950 sm:text-3xl dark:text-white">
                  {formatShopPrice(unitToman, unitUsd, currency, language)}
                </span>
                {product.compareAtToman &&
                  product.compareAtToman > product.priceToman &&
                  variantId === product.variants[0]?.id && (
                    <span className="font-mono text-sm tabular-nums text-slate-400 line-through">
                      {formatShopPrice(
                        product.compareAtToman,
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
                    : 'text-emerald-700 dark:text-[#10B981]'
                }`}
              >
                {outOfStock
                  ? t.shop.outOfStockLabel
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
                        className={`lg-btn--adaptive rounded-xl px-3 py-2 text-xs font-medium ${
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
                  className="inline-flex h-full w-10 items-center justify-center text-slate-600 hover:text-slate-950 disabled:opacity-35 sm:w-9 dark:text-slate-300 dark:hover:text-white"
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
                  className="inline-flex h-full w-10 items-center justify-center text-slate-600 hover:text-slate-950 disabled:opacity-35 sm:w-9 dark:text-slate-300 dark:hover:text-white"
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
      </div>
    </div>
  );
};
