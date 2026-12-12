import React, { useMemo, useState } from 'react';
import {
  Check,
  PackageSearch,
  Search,
  ShoppingBag,
  SlidersHorizontal,
} from 'lucide-react';
import type { ImageAsset } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import {
  SHOP_CATEGORY_LABELS,
  filterShopProducts,
  formatShopPrice,
  getUnitPrices,
} from '../shop/shopLogic';
import { SHOP_CATEGORIES, type ShopCategory, type ShopProduct } from '../shop/shopTypes';
import { useShopStore } from '../store/useShopStore';
import { PortfolioImage } from './PortfolioImage';
import { LiquidGlassSurface } from './LiquidGlassSurface';

interface ShopSectionProps {
  onOpenLightbox: (images: ImageAsset[], index?: number) => void;
  standalone?: boolean;
}

export const ShopSection: React.FC<ShopSectionProps> = ({
  onOpenLightbox,
  standalone = true,
}) => {
  const { language, t } = usePortfolioI18n();
  const isFa = language === 'fa';

  const products = useShopStore((s) => s.products);
  const productsLoaded = useShopStore((s) => s.productsLoaded);
  const currency = useShopStore((s) => s.currency);
  const cart = useShopStore((s) => s.cart);
  const setCurrency = useShopStore((s) => s.setCurrency);
  const addToCart = useShopStore((s) => s.addToCart);
  const openDrawer = useShopStore((s) => s.openDrawer);
  const openProductModal = useShopStore((s) => s.openProductModal);

  const [category, setCategory] = useState<ShopCategory>('All');
  const [query, setQuery] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [selectedVariantByProduct, setSelectedVariantByProduct] = useState<
    Record<string, string>
  >({});
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  const publicProducts = useMemo(
    () => products.filter((p) => p.isPublic),
    [products]
  );

  const filtered = useMemo(
    () =>
      filterShopProducts(products, {
        category,
        query,
        inStockOnly,
        includePrivate: false,
      }),
    [products, category, query, inStockOnly]
  );

  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleQuickAdd = (product: ShopProduct) => {
    const chosenVariant =
      selectedVariantByProduct[product.id] ?? product.variants[0]?.id;
    addToCart(product.id, chosenVariant, 1);
    setJustAddedId(product.id);
    window.setTimeout(() => {
      setJustAddedId((curr) => (curr === product.id ? null : curr));
    }, 1200);
  };

  const toImageAsset = (product: ShopProduct): ImageAsset => ({
    src: product.imageUrl,
    alt: isFa ? product.titleFa : product.titleEn,
    caption: isFa ? product.subtitleFa : product.subtitleEn,
    slotLabel: product.sku,
    blueprint: product.blueprint as ImageAsset['blueprint'],
    label: product.sku,
  });

  const getCategoryCount = (cat: ShopCategory) =>
    cat === 'All'
      ? publicProducts.length
      : publicProducts.filter((p) => p.category === cat).length;

  return (
    <section
      id={standalone ? undefined : 'shop'}
      className={
        standalone
          ? 'py-6 sm:py-14'
          : 'border-b border-slate-200/70 py-14 sm:py-20 dark:border-slate-800/70'
      }
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Header + Cart & Order Tracking Toolbar */}
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-medium text-emerald-700 dark:text-[#10B981]">
              {t.shop.kicker}
            </p>
            {standalone ? (
              <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
                {t.shop.title}
              </h1>
            ) : (
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
                {t.shop.title}
              </h2>
            )}
            <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
              {t.shop.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Currency Switcher (Liquid Glass Segmented Capsule) */}
            <LiquidGlassSurface
              as="div"
              role="group"
              aria-label="Currency"
              variant="adaptive"
              bezel={10}
              scale={22}
              className="inline-flex items-center gap-0.5 rounded-full p-1"
            >
              <button
                type="button"
                onClick={() => setCurrency('TOMAN')}
                className={`lg-item px-3 py-1 font-mono text-xs font-semibold ${
                  currency === 'TOMAN' ? 'lg-item--active' : ''
                }`}
              >
                {isFa ? 'تومان' : 'TOMAN'}
              </button>
              <button
                type="button"
                onClick={() => setCurrency('USD')}
                className={`lg-item px-3 py-1 font-mono text-xs font-semibold ${
                  currency === 'USD' ? 'lg-item--active' : ''
                }`}
              >
                USD $
              </button>
            </LiquidGlassSurface>

            <LiquidGlassSurface
              as="div"
              variant="adaptive"
              bezel={10}
              scale={22}
              className="inline-flex rounded-full"
            >
              <button
                type="button"
                onClick={() => openDrawer('track')}
                className="lg-pill-btn inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
              >
                <PackageSearch className="h-4 w-4 shrink-0" />
                <span>{t.shop.trackOrderBtn}</span>
              </button>
            </LiquidGlassSurface>

            {!standalone && (
              <LiquidGlassSurface
                as="div"
                variant="adaptive"
                prominent
                bezel={10}
                scale={22}
                className="inline-flex rounded-full"
              >
                <button
                  type="button"
                  onClick={() => openDrawer('cart')}
                  data-testid="shop-open-cart"
                  className="lg-pill-btn inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full px-4 text-xs font-semibold"
                >
                  <ShoppingBag className="h-4 w-4 shrink-0" />
                  <span>{t.shop.cartBtn}</span>
                  <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-slate-950/15 px-1.5 py-0.5 font-mono text-[11px] tabular-nums dark:bg-white/20">
                    {cartItemCount}
                  </span>
                </button>
              </LiquidGlassSurface>
            )}
          </div>
        </div>

        {/* Empty Storefront State (when zero public items have been added by admin yet) */}
        {publicProducts.length === 0 ? (
          <div
            data-testid="store-empty-state"
            className="lg-card-2d mt-10 rounded-3xl p-10 text-center sm:p-14"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-[#10B981]">
              <ShoppingBag className="h-7 w-7" />
            </div>
            <h2 className="mt-5 text-xl font-bold text-slate-950 sm:text-2xl dark:text-white">
              {productsLoaded ? t.shop.emptyStoreTitle : t.shop.loadingStoreTitle}
            </h2>
            <p className="mx-auto mt-2.5 max-w-lg text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {t.shop.emptyStoreDesc}
            </p>
          </div>
        ) : (
          <>
            {/* Search + Category Filter Strip (Liquid Glass Capsules) */}
            <div className="mt-6 flex flex-col gap-3 sm:mt-8 xl:flex-row xl:items-center xl:justify-between">
              <LiquidGlassSurface
                as="div"
                role="tablist"
                aria-label="Product categories"
                variant="adaptive"
                bezel={12}
                scale={24}
                className="inline-flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto scrollbar-none rounded-full p-1"
              >
                {SHOP_CATEGORIES.map((cat) => {
                  const selected = category === cat;
                  return (
                    <button
                      key={cat}
                      role="tab"
                      type="button"
                      aria-selected={selected}
                      onClick={() => setCategory(cat)}
                      className={`lg-item min-h-[36px] shrink-0 whitespace-nowrap px-3 py-1.5 text-xs font-medium ${
                        selected ? 'lg-item--active font-semibold' : ''
                      }`}
                    >
                      {SHOP_CATEGORY_LABELS[language][cat]}{' '}
                      <span className="font-mono tabular-nums opacity-70">
                        ({getCategoryCount(cat)})
                      </span>
                    </button>
                  );
                })}
              </LiquidGlassSurface>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="lg-card-2d relative min-w-0 flex-1 rounded-full sm:w-56 sm:flex-initial">
                  <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 sm:h-3.5 sm:w-3.5" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t.shop.searchPlaceholder}
                    aria-label={t.shop.searchPlaceholder}
                    className="min-h-[42px] w-full rounded-full bg-transparent pe-3.5 ps-10 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none sm:min-h-[38px] sm:ps-9 sm:text-xs dark:text-slate-100"
                  />
                </div>

                <LiquidGlassSurface
                  as="div"
                  variant="adaptive"
                  bezel={10}
                  scale={20}
                  className="inline-flex shrink-0 self-start rounded-full p-0.5 sm:self-auto"
                >
                  <button
                    type="button"
                    aria-pressed={inStockOnly}
                    onClick={() => setInStockOnly((v) => !v)}
                    className={`lg-item inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-xs font-medium sm:min-h-[34px] ${
                      inStockOnly ? 'lg-item--active text-emerald-700 dark:text-[#10B981]' : ''
                    }`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>{t.shop.inStockOnly}</span>
                  </button>
                </LiquidGlassSurface>
              </div>
            </div>

            {/* Product Grid */}
            {filtered.length === 0 ? (
              <div className="lg-card-2d mt-8 rounded-2xl p-10 text-center">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {t.shop.emptyFiltered}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCategory('All');
                    setQuery('');
                    setInStockOnly(false);
                  }}
                  className="mt-4 inline-flex h-9 items-center rounded-full border border-slate-300/80 bg-white/70 px-4 text-xs font-semibold text-slate-800 transition-colors hover:border-cyan-600 dark:border-white/18 dark:bg-white/10 dark:text-slate-200 dark:hover:border-cyan-400"
                >
                  {t.shop.resetFilters}
                </button>
              </div>
            ) : (
              <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((product) => {
              const title = isFa ? product.titleFa : product.titleEn;
              const subtitle = isFa ? product.subtitleFa : product.subtitleEn;
              const activeVariantId =
                selectedVariantByProduct[product.id] ?? product.variants[0]?.id;
              const { unitToman, unitUsd } = getUnitPrices(product, activeVariantId);
              const outOfStock = product.stockCount <= 0;
              const isAdded = justAddedId === product.id;

              return (
                <article
                  key={product.id}
                  data-testid={`shop-card-${product.id}`}
                  className="lg-card-2d lg-card-2d--interactive flex flex-col overflow-hidden rounded-2xl"
                >
                  {/* Uniform 4:3 Media Area */}
                  <div className="border-b border-slate-200/70 dark:border-white/10">
                    <PortfolioImage
                      asset={toImageAsset(product)}
                      aspectClass="aspect-[4/3]"
                      onOpenLightbox={() =>
                        onOpenLightbox(
                          (product.galleryUrls.length > 0
                            ? product.galleryUrls
                            : [product.imageUrl]
                          ).map((src) => ({
                            src,
                            alt: title,
                            caption: subtitle,
                            slotLabel: product.sku,
                            blueprint: product.blueprint as ImageAsset['blueprint'],
                            label: product.sku,
                          })),
                          0
                        )
                      }
                    />
                  </div>

                  {/* Card Body — Clean 4-part rhythm */}
                  <div className="flex flex-1 flex-col p-4 sm:p-5">
                    {/* 1. Quiet 1-line Category + Stock */}
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="truncate text-cyan-700 dark:text-cyan-500">
                        {SHOP_CATEGORY_LABELS[language][product.category]} · {product.sku}
                      </span>
                      <span
                        className={`shrink-0 tabular-nums ${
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

                    {/* 2. Product Title & Spec Line */}
                    <h3 className="mt-2 text-base font-bold leading-snug text-slate-950 dark:text-white">
                      <button
                        type="button"
                        onClick={() => openProductModal(product.id)}
                        className="text-start transition-colors hover:text-cyan-700 focus:outline-none dark:hover:text-cyan-500"
                      >
                        {title}
                      </button>
                    </h3>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {subtitle}
                    </p>

                    {/* 3. Variant Selector (only when variants exist) */}
                    {product.variants.length > 0 && (
                      <div className="mt-3.5 flex flex-wrap gap-1.5">
                        {product.variants.map((v) => {
                          const selected = v.id === activeVariantId;
                          return (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() =>
                                setSelectedVariantByProduct((prev) => ({
                                  ...prev,
                                  [product.id]: v.id,
                                }))
                              }
                              className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                                selected
                                  ? 'border-cyan-600 bg-cyan-50 text-cyan-900 dark:border-cyan-500 dark:bg-cyan-500/15 dark:text-cyan-500'
                                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:bg-[#090F1E] dark:text-slate-400 dark:hover:text-slate-200'
                              }`}
                            >
                              {isFa ? v.labelFa : v.labelEn}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* 4. Price + Primary Actions */}
                    <div className="mt-auto pt-4">
                      <div className="flex items-baseline gap-2.5 border-t border-slate-100 pt-3.5 dark:border-slate-800/80">
                        <span className="font-mono text-lg font-bold tabular-nums text-slate-950 dark:text-white">
                          {formatShopPrice(unitToman, unitUsd, currency, language)}
                        </span>
                        {product.compareAtToman &&
                          product.compareAtToman > product.priceToman &&
                          activeVariantId === product.variants[0]?.id && (
                            <span className="font-mono text-xs tabular-nums text-slate-400 line-through">
                              {formatShopPrice(
                                product.compareAtToman,
                                product.compareAtUsd ?? product.priceUsd,
                                currency,
                                language
                              )}
                            </span>
                          )}
                      </div>

                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openProductModal(product.id)}
                          className="inline-flex min-h-[42px] flex-1 items-center justify-center rounded-full border border-slate-300/80 bg-white/70 px-3 text-xs font-semibold text-slate-800 transition-all hover:border-cyan-600 hover:text-cyan-700 active:scale-[0.97] sm:min-h-[36px] dark:border-white/18 dark:bg-white/10 dark:text-slate-200 dark:hover:border-cyan-400 dark:hover:text-cyan-300"
                        >
                          {t.shop.quickView}
                        </button>
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => handleQuickAdd(product)}
                          data-testid={`add-to-cart-${product.id}`}
                          className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-all active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-[36px] ${
                            isAdded
                              ? 'bg-emerald-600 text-white dark:bg-[#10B981] dark:text-[#0A0E17]'
                              : 'border border-cyan-500/50 bg-cyan-500/25 text-slate-950 shadow-[inset_0_1px_0_rgb(255_255_255/0.65)] hover:bg-cyan-500/38 dark:border-cyan-400/55 dark:bg-cyan-500/30 dark:text-white dark:hover:bg-cyan-500/42'
                          }`}
                        >
                          {isAdded ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              <span>{t.shop.addedFeedback}</span>
                            </>
                          ) : (
                            <span>
                              {outOfStock ? t.shop.outOfStockLabel : t.shop.addToCart}
                            </span>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};
