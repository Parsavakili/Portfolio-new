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
          ? 'py-10 sm:py-14'
          : 'border-b border-slate-200/80 bg-slate-50/85 py-20 dark:border-slate-800/80 dark:bg-[#080C14]/85'
      }
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Header + Cart & Order Tracking Toolbar */}
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-medium text-emerald-700 dark:text-[#10B981]">
              {t.shop.kicker}
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl dark:text-white">
              {t.shop.title}
            </h1>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
              {t.shop.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Currency Switcher */}
            <div
              role="group"
              aria-label="Currency"
              className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-800 dark:bg-[#0F1626]"
            >
              <button
                type="button"
                onClick={() => setCurrency('TOMAN')}
                className={`rounded-md px-2.5 py-1.5 font-mono text-xs font-semibold transition-colors ${
                  currency === 'TOMAN'
                    ? 'bg-slate-950 text-white dark:bg-[#00E5FF] dark:text-[#0A0E17]'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {isFa ? 'تومان' : 'TOMAN'}
              </button>
              <button
                type="button"
                onClick={() => setCurrency('USD')}
                className={`rounded-md px-2.5 py-1.5 font-mono text-xs font-semibold transition-colors ${
                  currency === 'USD'
                    ? 'bg-slate-950 text-white dark:bg-[#00E5FF] dark:text-[#0A0E17]'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                USD $
              </button>
            </div>

            <button
              type="button"
              onClick={() => openDrawer('track')}
              className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 transition-colors hover:border-cyan-600 hover:text-cyan-700 dark:border-slate-700 dark:bg-[#0F1626] dark:text-slate-200 dark:hover:border-[#00E5FF] dark:hover:text-[#00E5FF]"
            >
              <PackageSearch className="h-4 w-4 shrink-0" />
              <span>{t.shop.trackOrderBtn}</span>
            </button>

            {!standalone && (
              <button
                type="button"
                onClick={() => openDrawer('cart')}
                data-testid="shop-open-cart"
                className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg bg-slate-950 px-4 text-xs font-semibold text-white transition-colors hover:bg-cyan-700 dark:bg-[#00E5FF] dark:text-[#0A0E17] dark:hover:bg-cyan-300"
              >
                <ShoppingBag className="h-4 w-4 shrink-0" />
                <span>{t.shop.cartBtn}</span>
                <span className="inline-flex min-w-[20px] items-center justify-center rounded bg-white/20 px-1.5 py-0.5 font-mono text-[11px] tabular-nums dark:bg-[#0A0E17]/15">
                  {cartItemCount}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Empty Storefront State (when zero public items have been added by admin yet) */}
        {publicProducts.length === 0 ? (
          <div
            data-testid="store-empty-state"
            className="mt-10 rounded-2xl border border-slate-200/90 bg-white p-10 text-center shadow-sm sm:p-14 dark:border-slate-800/90 dark:bg-[#0F1626]"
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
            {/* Search + Category Filter Strip (only shown when store has published products) */}
            <div className="mt-8 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div
                role="tablist"
                aria-label="Product categories"
                className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 xl:flex-nowrap dark:border-slate-800 dark:bg-[#0F1626]"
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
                      className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors sm:text-xs ${
                        selected
                          ? 'bg-slate-950 text-white dark:bg-[#00E5FF] dark:text-[#0A0E17]'
                          : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {SHOP_CATEGORY_LABELS[language][cat]}{' '}
                      <span className="font-mono tabular-nums opacity-75">
                        ({getCategoryCount(cat)})
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap">
                <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-initial">
                  <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t.shop.searchPlaceholder}
                    aria-label={t.shop.searchPlaceholder}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white pe-3 ps-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none dark:border-slate-800 dark:bg-[#0F1626] dark:text-slate-100 dark:focus:border-[#00E5FF]"
                  />
                </div>

                <button
                  type="button"
                  aria-pressed={inStockOnly}
                  onClick={() => setInStockOnly((v) => !v)}
                  className={`inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                    inStockOnly
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-[#10B981] dark:bg-[#10B981]/15 dark:text-[#10B981]'
                      : 'border-slate-200 bg-white text-slate-600 hover:text-slate-950 dark:border-slate-800 dark:bg-[#0F1626] dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>{t.shop.inStockOnly}</span>
                </button>
              </div>
            </div>

            {/* Product Grid */}
            {filtered.length === 0 ? (
              <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#0F1626]">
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
                  className="mt-4 inline-flex h-9 items-center rounded-lg border border-slate-300 px-4 text-xs font-semibold text-slate-800 transition-colors hover:border-cyan-600 dark:border-slate-700 dark:text-slate-200 dark:hover:border-[#00E5FF]"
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
                  className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-colors hover:border-cyan-500/60 dark:border-slate-800/90 dark:bg-[#0F1626] dark:hover:border-[#00E5FF]/50"
                >
                  {/* Uniform 4:3 Media Area */}
                  <div className="border-b border-slate-200/80 dark:border-slate-800/80">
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
                  <div className="flex flex-1 flex-col p-5">
                    {/* 1. Quiet 1-line Category + Stock */}
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="truncate text-cyan-700 dark:text-[#00E5FF]">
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
                        className="text-start transition-colors hover:text-cyan-700 focus:outline-none dark:hover:text-[#00E5FF]"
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
                                  ? 'border-cyan-600 bg-cyan-50 text-cyan-900 dark:border-[#00E5FF] dark:bg-[#00E5FF]/15 dark:text-[#00E5FF]'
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
                          className="inline-flex h-9 flex-1 items-center justify-center rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-800 transition-colors hover:border-cyan-600 hover:text-cyan-700 dark:border-slate-700 dark:bg-[#090F1E] dark:text-slate-200 dark:hover:border-[#00E5FF] dark:hover:text-[#00E5FF]"
                        >
                          {t.shop.quickView}
                        </button>
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => handleQuickAdd(product)}
                          data-testid={`add-to-cart-${product.id}`}
                          className={`inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                            isAdded
                              ? 'bg-emerald-600 text-white dark:bg-[#10B981] dark:text-[#0A0E17]'
                              : 'bg-slate-950 text-white hover:bg-cyan-700 dark:bg-[#00E5FF] dark:text-[#0A0E17] dark:hover:bg-cyan-300'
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
