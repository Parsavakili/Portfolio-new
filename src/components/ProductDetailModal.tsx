import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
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
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-[#02040a]/85 p-4 sm:p-6"
    >
      <div
        data-allow-scroll="true"
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto overscroll-contain touch-pan-y rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-cyan-500/35 dark:bg-[#050914]"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4 dark:border-slate-800 dark:bg-[#050914]">
          <div className="min-w-0">
            <p className="font-mono text-xs text-cyan-700 dark:text-cyan-500">
              {SHOP_CATEGORY_LABELS[language][product.category]} · {product.sku}
            </p>
            <h3
              id="shop-product-modal-title"
              className="mt-0.5 truncate text-lg font-bold text-slate-950 dark:text-white"
            >
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={closeProductModal}
            aria-label={isFa ? 'بستن' : 'Close'}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-cyan-600 hover:text-slate-950 dark:border-slate-700 dark:text-slate-300 dark:hover:border-cyan-500 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-8 p-6 lg:grid-cols-12">
          {/* Left Sticky Media Gallery */}
          <div className="space-y-3 lg:col-span-6">
            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
              <PortfolioImage
                asset={currentAsset}
                aspectClass="aspect-[4/3]"
                onOpenLightbox={() => onOpenLightbox(imageAssets, activeImageIdx)}
              />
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
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {description || subtitle}
            </p>

            {/* Price & Stock */}
            <div className="mt-5 flex flex-wrap items-baseline justify-between gap-3 border-y border-slate-200 py-4 dark:border-slate-800">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-2xl font-bold tabular-nums text-slate-950 dark:text-white">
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
                <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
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
                        className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-cyan-600 bg-cyan-50 text-cyan-950 dark:border-cyan-500 dark:bg-cyan-500/15 dark:text-cyan-500'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0B1221] dark:text-slate-300'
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
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <div className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-[#0B1221]">
                <button
                  type="button"
                  disabled={outOfStock || qty <= 1}
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="inline-flex h-full w-9 items-center justify-center text-slate-600 hover:text-slate-950 disabled:opacity-35 dark:text-slate-300 dark:hover:text-white"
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
                  className="inline-flex h-full w-9 items-center justify-center text-slate-600 hover:text-slate-950 disabled:opacity-35 dark:text-slate-300 dark:hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={outOfStock}
                onClick={() => handleAddAndOpenCart(false)}
                className={`inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors disabled:opacity-40 ${
                  added
                    ? 'bg-emerald-600 text-white dark:bg-[#10B981] dark:text-[#0A0E17]'
                    : 'border border-slate-300 bg-white text-slate-900 hover:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1221] dark:text-white dark:hover:border-cyan-500'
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
                className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 text-xs font-semibold text-white transition-colors hover:bg-cyan-700 disabled:opacity-40 dark:bg-cyan-500 dark:text-[#0A0E17] dark:hover:bg-cyan-300"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>{t.shop.proceedCheckout}</span>
              </button>
            </div>

            {/* Dispatch & Warranty */}
            <div className="mt-5 grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-[#0B1221]">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <Truck className="h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-500" />
                <span>
                  <strong className="font-semibold">{t.shop.leadTimeLabel}:</strong>{' '}
                  {leadTime}
                </span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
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
          <div className="border-t border-slate-200 px-6 py-5 dark:border-slate-800">
            <h4 className="font-mono text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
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
