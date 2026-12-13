import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  CheckCircle2,
  Cpu,
  Eye,
  Images,
  PackageSearch,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Truck,
  X,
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
import { Tilt3DCard } from './Tilt3DCard';

interface ShopSectionProps {
  onOpenLightbox: (images: ImageAsset[], index?: number) => void;
  standalone?: boolean;
}

type SortKey = 'featured' | 'price-asc' | 'price-desc' | 'stock';

export const ShopSection: React.FC<ShopSectionProps> = ({
  onOpenLightbox,
  standalone = true,
}) => {
  const { language, t, siteSettings } = usePortfolioI18n();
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
  const [sortBy, setSortBy] = useState<SortKey>('featured');
  const [selectedVariantByProduct, setSelectedVariantByProduct] = useState<
    Record<string, string>
  >({});
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  const publicProducts = useMemo(
    () =>
      products.filter(
        (p) => p.isPublic && (siteSettings.shopShowOutOfStock || p.stockCount > 0)
      ),
    [products, siteSettings.shopShowOutOfStock]
  );

  const featuredProduct = useMemo(() => {
    if (!siteSettings.shopShowFeaturedSpotlight || publicProducts.length === 0) {
      return null;
    }
    return (
      publicProducts.find((p) => p.featured && p.stockCount > 0) ??
      publicProducts.find((p) => p.stockCount > 0) ??
      publicProducts[0]
    );
  }, [publicProducts, siteSettings.shopShowFeaturedSpotlight]);

  const filtered = useMemo(() => {
    const base = filterShopProducts(products, {
      category,
      query: siteSettings.shopShowSearchAndSort ? query : '',
      inStockOnly: inStockOnly || !siteSettings.shopShowOutOfStock,
      includePrivate: false,
    });
    if (!siteSettings.shopShowSearchAndSort || sortBy === 'featured') return base;
    const copy = [...base];
    if (sortBy === 'price-asc') {
      copy.sort((a, b) =>
        currency === 'USD' ? a.priceUsd - b.priceUsd : a.priceToman - b.priceToman
      );
    } else if (sortBy === 'price-desc') {
      copy.sort((a, b) =>
        currency === 'USD' ? b.priceUsd - a.priceUsd : b.priceToman - a.priceToman
      );
    } else if (sortBy === 'stock') {
      copy.sort((a, b) => b.stockCount - a.stockCount);
    }
    return copy;
  }, [
    products,
    category,
    query,
    inStockOnly,
    sortBy,
    currency,
    siteSettings.shopShowOutOfStock,
    siteSettings.shopShowSearchAndSort,
  ]);

  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleQuickAdd = (product: ShopProduct) => {
    if (product.stockCount <= 0) return;
    const chosenVariant =
      selectedVariantByProduct[product.id] ?? product.variants[0]?.id;
    addToCart(product.id, chosenVariant, 1);
    setJustAddedId(product.id);
    window.setTimeout(() => {
      setJustAddedId((curr) => (curr === product.id ? null : curr));
    }, 1300);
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

  const getDiscountPercent = (product: ShopProduct, activeVariantId?: string): number | null => {
    if (
      !product.compareAtToman ||
      product.compareAtToman <= product.priceToman ||
      (product.variants.length > 0 && activeVariantId !== product.variants[0]?.id)
    ) {
      return null;
    }
    const pct = Math.round(
      ((product.compareAtToman - product.priceToman) / product.compareAtToman) * 100
    );
    return pct >= 3 ? pct : null;
  };

  const hasActiveFilters = category !== 'All' || query.trim().length > 0 || inStockOnly;
  const featuredTitle = featuredProduct
    ? isFa
      ? featuredProduct.titleFa
      : featuredProduct.titleEn
    : '';
  const featuredSubtitle = featuredProduct
    ? isFa
      ? featuredProduct.subtitleFa
      : featuredProduct.subtitleEn
    : '';
  const featuredPrices = featuredProduct
    ? getUnitPrices(featuredProduct, featuredProduct.variants[0]?.id)
    : null;
  const featuredDiscount = featuredProduct
    ? getDiscountPercent(featuredProduct, featuredProduct.variants[0]?.id)
    : null;
  const featuredAdded = featuredProduct ? justAddedId === featuredProduct.id : false;

  const guarantees = isFa
    ? [
        {
          icon: Cpu,
          title: 'آزمون آزمایشگاهی واقعی',
          desc: 'بررسی تک‌تک بردها پیش از بسته‌بندی',
        },
        {
          icon: Truck,
          title: 'ارسال ایمن و قابل پیگیری',
          desc: 'بسته‌بندی آنتی‌استاتیک و رهگیری آنلاین',
        },
        {
          icon: ShieldCheck,
          title: 'پشتیبانی مستقیم طراح',
          desc: 'راهنمای راه‌اندازی و مشاوره فنی اختصاصی',
        },
      ]
    : [
        {
          icon: Cpu,
          title: 'Bench-Tested Hardware',
          desc: 'Every unit verified before dispatch',
        },
        {
          icon: Truck,
          title: 'Tracked Anti-Static Shipping',
          desc: 'ESD-safe packaging & live order tracking',
        },
        {
          icon: ShieldCheck,
          title: 'Direct Engineer Support',
          desc: 'Setup docs & direct technical guidance',
        },
      ];

  return (
    <section
      id={standalone ? undefined : 'shop'}
      className={
        standalone
          ? 'py-5 sm:py-10'
          : 'border-b border-slate-200/70 py-14 sm:py-20 dark:border-slate-800/70'
      }
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* ===================================================================
            FLAGSHIP STOREFRONT HERO SHOWCASE (Liquid Glass Architectural Frame)
        =================================================================== */}
        <div className="lg-card-2d relative overflow-hidden rounded-3xl p-5 sm:p-8 lg:p-10">
          {/* Subtle internal ambient sheen */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -end-20 -top-24 h-72 w-72 rounded-full bg-emerald-400/14 blur-3xl dark:bg-emerald-500/16"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 start-1/4 h-64 w-64 rounded-full bg-cyan-400/12 blur-3xl dark:bg-cyan-500/14"
          />

          <div
            className={`relative grid grid-cols-1 gap-7 lg:items-center ${
              featuredProduct ? 'lg:grid-cols-12 lg:gap-10' : ''
            }`}
          >
            {/* Left Editorial Brand & Storefront Action Controls */}
            <div className={featuredProduct ? 'lg:col-span-7' : 'max-w-3xl'}>
              <p className="typo-ui text-xs font-semibold uppercase tracking-[0.08em] text-emerald-700 sm:text-xs dark:text-[#10B981]">
                {t.shop.kicker}
              </p>

              {standalone ? (
                <h1 className="typo-display mt-2.5 bg-gradient-to-l from-slate-950 via-slate-900 to-cyan-800 bg-clip-text text-4xl font-extrabold text-transparent sm:text-5xl lg:text-[3.35rem] dark:from-white dark:via-cyan-100 dark:to-emerald-300">
                  {(isFa ? siteSettings.shopTitleFa : siteSettings.shopTitleEn).trim() ||
                    t.shop.title}
                </h1>
              ) : (
                <h2 className="typo-display mt-2.5 bg-gradient-to-l from-slate-950 via-slate-900 to-cyan-800 bg-clip-text text-3xl font-extrabold text-transparent sm:text-4xl lg:text-[3rem] dark:from-white dark:via-cyan-100 dark:to-emerald-300">
                  {(isFa ? siteSettings.shopTitleFa : siteSettings.shopTitleEn).trim() ||
                    t.shop.title}
                </h2>
              )}

              <p className="mt-3.5 max-w-2xl text-[15px] text-slate-600 sm:text-[17px] dark:text-slate-300">
                {(isFa ? siteSettings.shopSubtitleFa : siteSettings.shopSubtitleEn).trim() ||
                  t.shop.subtitle}
              </p>

              {/* Storefront Control Row: Currency + Order Tracking + Cart */}
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                {siteSettings.shopAllowCurrencySwitch && (
                  <LiquidGlassSurface
                    as="div"
                    role="group"
                    aria-label="Currency"
                    variant="adaptive"
                    bezel={10}
                    scale={22}
                    className="typo-hud inline-flex items-center gap-0.5 rounded-full p-1"
                  >
                    <button
                      type="button"
                      onClick={() => setCurrency('TOMAN')}
                      className={`lg-item px-3.5 py-1.5 text-xs font-semibold ${
                        currency === 'TOMAN' ? 'lg-item--active' : ''
                      }`}
                    >
                      {isFa ? 'تومان' : 'TOMAN'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrency('USD')}
                      className={`lg-item px-3.5 py-1.5 text-xs font-semibold ${
                        currency === 'USD' ? 'lg-item--active' : ''
                      }`}
                    >
                      USD $
                    </button>
                  </LiquidGlassSurface>
                )}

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
                    className="lg-pill-btn typo-hud inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-xs font-semibold text-slate-800 dark:text-slate-100"
                  >
                    <PackageSearch className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" />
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
                      className="lg-pill-btn typo-hud inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-semibold"
                    >
                      <ShoppingBag className="h-4 w-4 shrink-0" />
                      <span>{t.shop.cartBtn}</span>
                      <span className="typo-telemetry inline-flex min-w-[20px] items-center justify-center rounded-full bg-slate-950/15 px-1.5 py-0.5 text-[11px] tabular-nums dark:bg-white/20">
                        {cartItemCount}
                      </span>
                    </button>
                  </LiquidGlassSurface>
                )}
              </div>

              {/* Bespoke Lab Signature & Handwritten Craftsmanship Seal */}
              <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-700 dark:text-slate-200">
                <span
                  className={`typo-handwritten text-emerald-700 dark:text-emerald-300 ${
                    isFa ? 'text-base sm:text-lg' : 'text-xl sm:text-2xl'
                  }`}
                >
                  {isFa
                    ? 'مونتاژ و کالیبره‌شده در آزمایشگاه'
                    : 'Assembled & lab-calibrated'}
                </span>
                <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">
                  —
                </span>
                <span
                  className={`typo-calligraphy text-slate-900 dark:text-white ${
                    isFa ? 'text-lg sm:text-xl' : 'text-2xl sm:text-[26px]'
                  }`}
                >
                  {isFa ? 'پارسا وکیلی' : 'Parsa Vakili'}
                </span>
              </div>

              {/* Clean Hairline-Separated Engineering Guarantees Strip (Zero Pill Spam) */}
              {siteSettings.shopShowGuaranteesStrip && (
                <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-200/70 pt-5 sm:grid-cols-3 dark:border-white/10">
                  {guarantees.map((g) => {
                    const Icon = g.icon;
                    return (
                      <div key={g.title} className="flex items-start gap-2.5">
                        <Icon
                          className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-[#10B981]"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            {g.title}
                          </p>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                            {g.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right Featured Hardware Spotlight */}
            {featuredProduct && featuredPrices && (
              <div className="lg:col-span-5">
                <div className="lg-tile--adaptive overflow-hidden rounded-2xl p-3.5 sm:p-4">
                  <div className="mb-2.5 flex items-center justify-between gap-2 px-1 text-[11px]">
                    <span className="typo-ui font-semibold text-emerald-700 dark:text-[#10B981]">
                      {isFa ? 'انتخاب ویژه مهندسی' : 'Featured Hardware'}
                    </span>
                    <span dir="ltr" className="typo-spec tabular-nums text-slate-500 dark:text-slate-400">
                      {featuredProduct.sku}
                    </span>
                  </div>

                  <div className="group relative overflow-hidden rounded-xl border border-slate-200/70 dark:border-white/10">
                    <div className="transition-transform duration-300 group-hover:scale-[1.03]">
                      <PortfolioImage
                        asset={toImageAsset(featuredProduct)}
                        aspectClass="aspect-[4/3]"
                        priority
                        onOpenLightbox={() => openProductModal(featuredProduct.id)}
                      />
                    </div>
                  </div>

                  <div className="mt-3.5 px-1">
                    <h3 className="typo-card text-xl font-bold text-slate-950 sm:text-2xl dark:text-white">
                      <button
                        type="button"
                        onClick={() => openProductModal(featuredProduct.id)}
                        className="text-start transition-colors hover:text-cyan-700 focus:outline-none dark:hover:text-cyan-300"
                      >
                        {featuredTitle}
                      </button>
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {featuredSubtitle}
                    </p>

                    <div className="mt-3.5 flex items-baseline justify-between gap-2 border-t border-slate-200/60 pt-3 dark:border-white/10">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="typo-telemetry text-xl font-bold tabular-nums text-slate-950 sm:text-2xl dark:text-white">
                          {formatShopPrice(
                            featuredPrices.unitToman,
                            featuredPrices.unitUsd,
                            currency,
                            language
                          )}
                        </span>
                        {featuredDiscount && (
                          <span className="typo-telemetry text-xs font-bold tabular-nums text-emerald-700 dark:text-[#10B981]">
                            {isFa ? `${featuredDiscount}٪ تخفیف` : `${featuredDiscount}% off`}
                          </span>
                        )}
                      </div>
                      <span
                        className={`typo-spec text-[11px] font-semibold tabular-nums ${
                          featuredProduct.stockCount <= 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-700 dark:text-[#10B981]'
                        }`}
                      >
                        {featuredProduct.stockCount <= 0
                          ? t.shop.outOfStockLabel
                          : t.shop.inStockLabel(featuredProduct.stockCount)}
                      </span>
                    </div>

                    <div className="typo-hud mt-3.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openProductModal(featuredProduct.id)}
                        className="lg-btn--adaptive inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold"
                      >
                        <Eye className="h-3.5 w-3.5 shrink-0" />
                        <span>{t.shop.quickView}</span>
                      </button>
                      <button
                        type="button"
                        disabled={featuredProduct.stockCount <= 0}
                        onClick={() => handleQuickAdd(featuredProduct)}
                        className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-all active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 ${
                          featuredAdded
                            ? 'bg-emerald-600 text-white dark:bg-[#10B981] dark:text-[#0A0E17]'
                            : 'border border-emerald-500/55 bg-gradient-to-r from-cyan-500/35 to-emerald-500/35 text-slate-950 shadow-[inset_0_1px_0_rgb(255_255_255/0.7)] hover:from-cyan-500/50 hover:to-emerald-500/50 dark:border-emerald-400/55 dark:text-white'
                        }`}
                      >
                        {featuredAdded ? (
                          <>
                            <Check className="h-4 w-4 shrink-0" />
                            <span>{t.shop.addedFeedback}</span>
                          </>
                        ) : (
                          <>
                            <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              {featuredProduct.stockCount <= 0
                                ? t.shop.outOfStockLabel
                                : t.shop.addToCart}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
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
            <h2 className="typo-heading mt-5 text-2xl font-bold text-slate-950 sm:text-3xl dark:text-white">
              {productsLoaded ? t.shop.emptyStoreTitle : t.shop.loadingStoreTitle}
            </h2>
            <p className="mx-auto mt-2.5 max-w-lg text-base text-slate-600 dark:text-slate-400">
              {t.shop.emptyStoreDesc}
            </p>
          </div>
        ) : (
          <>
            {/* =================================================================
                UNIFIED LIQUID GLASS DISCOVERY BAR: CATEGORIES + SEARCH + SORT
            ================================================================= */}
            <div className="mt-7 flex flex-col gap-3 sm:mt-9 xl:flex-row xl:items-center xl:justify-between">
              <LiquidGlassSurface
                as="div"
                role="tablist"
                aria-label="Product categories"
                variant="adaptive"
                bezel={12}
                scale={24}
                className="typo-hud inline-flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto scrollbar-none rounded-full p-1"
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
                      className={`lg-item min-h-[36px] shrink-0 whitespace-nowrap px-3.5 py-1.5 text-xs font-medium ${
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

              {siteSettings.shopShowSearchAndSort && (
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                  {/* Search Input */}
                  <div className="lg-card-2d relative min-w-0 flex-1 rounded-full sm:w-52 sm:flex-initial">
                    <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 sm:h-3.5 sm:w-3.5" />
                    <input
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={t.shop.searchPlaceholder}
                      aria-label={t.shop.searchPlaceholder}
                      className="min-h-[42px] w-full rounded-full bg-transparent pe-8 ps-10 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none sm:min-h-[38px] sm:ps-9 sm:text-xs dark:text-slate-100"
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => setQuery('')}
                        aria-label={isFa ? 'پاک کردن جستجو' : 'Clear search'}
                        className="absolute end-2.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Sort Dropdown inside Liquid Glass Capsule */}
                  <div className="flex items-center gap-2">
                    <div className="lg-card-2d relative inline-flex items-center rounded-full px-3">
                      <ArrowUpDown
                        className="pointer-events-none h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400"
                        aria-hidden="true"
                      />
                      <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as SortKey)}
                        aria-label={isFa ? 'مرتب‌سازی محصولات' : 'Sort products'}
                        className="min-h-[38px] cursor-pointer appearance-none bg-transparent pe-2 ps-2 text-xs font-semibold text-slate-800 focus:outline-none dark:text-slate-100"
                      >
                        <option value="featured" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                          {isFa ? 'پیشنهادی' : 'Featured'}
                        </option>
                        <option value="price-asc" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                          {isFa ? 'ارزان‌ترین' : 'Price: Low to High'}
                        </option>
                        <option value="price-desc" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                          {isFa ? 'گران‌ترین' : 'Price: High to Low'}
                        </option>
                        <option value="stock" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                          {isFa ? 'بیشترین موجودی' : 'Most In Stock'}
                        </option>
                      </select>
                    </div>

                    {/* In-Stock Toggle */}
                    {siteSettings.shopShowOutOfStock && (
                      <LiquidGlassSurface
                        as="div"
                        variant="adaptive"
                        bezel={10}
                        scale={20}
                        className="inline-flex shrink-0 rounded-full p-0.5"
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
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Quiet Catalog Status Line */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/60 pb-3 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
              <p className="font-medium tabular-nums">
                {isFa
                  ? `نمایش ${filtered.length} محصول از ${publicProducts.length}`
                  : `Showing ${filtered.length} of ${publicProducts.length} items`}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setCategory('All');
                    setQuery('');
                    setInStockOnly(false);
                    setSortBy('featured');
                  }}
                  className="font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
                >
                  {t.shop.resetFilters}
                </button>
              )}
            </div>

            {/* =================================================================
                PRODUCT CATALOG GRID (Studio Hardware Cards)
            ================================================================= */}
            {filtered.length === 0 ? (
              <div className="lg-card-2d mt-8 rounded-3xl p-10 text-center">
                <p className="text-base text-slate-600 dark:text-slate-300">
                  {t.shop.emptyFiltered}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCategory('All');
                    setQuery('');
                    setInStockOnly(false);
                    setSortBy('featured');
                  }}
                  className="lg-btn--adaptive mt-4 inline-flex h-10 items-center rounded-full px-5 text-xs font-semibold"
                >
                  {t.shop.resetFilters}
                </button>
              </div>
            ) : (
              <div
                className={`mt-7 grid grid-cols-1 gap-6 ${
                  siteSettings.shopGridColumns === 2
                    ? 'md:grid-cols-2'
                    : 'md:grid-cols-2 lg:grid-cols-3'
                }`}
              >
                {filtered.map((product) => {
                  const title = isFa ? product.titleFa : product.titleEn;
                  const subtitle = isFa ? product.subtitleFa : product.subtitleEn;
                  const specs = (isFa ? product.specsFa : product.specsEn).slice(0, 2);
                  const activeVariantId =
                    selectedVariantByProduct[product.id] ?? product.variants[0]?.id;
                  const { unitToman, unitUsd } = getUnitPrices(product, activeVariantId);
                  const outOfStock = product.stockCount <= 0;
                  const isAdded = justAddedId === product.id;
                  const discountPct = getDiscountPercent(product, activeVariantId);
                  const galleryCount =
                    product.galleryUrls.length > 0 ? product.galleryUrls.length : 1;

                  return (
                    <Tilt3DCard
                      key={product.id}
                      disabled={!siteSettings.enableCardTilt}
                      maxTilt={3.2}
                      className="group flex h-full flex-col rounded-2xl transition-transform duration-200 hover:-translate-y-1"
                    >
                      <article
                        data-testid={`shop-card-${product.id}`}
                        className="lg-card-2d lg-card-2d--interactive flex h-full flex-col overflow-hidden rounded-2xl"
                      >
                        {/* Uniform 4:3 Studio Media Area */}
                        <div className="relative overflow-hidden border-b border-slate-200/70 dark:border-white/10">
                          <div className="transition-transform duration-300 group-hover:scale-[1.03]">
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

                          {/* Subtle Photo Count + Quick-View Overlay Affordances */}
                          {galleryCount > 1 && (
                            <div
                              dir="ltr"
                              className="pointer-events-none absolute bottom-2.5 start-2.5 inline-flex items-center gap-1 rounded-full border border-white/20 bg-slate-950/70 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-100 backdrop-blur-md"
                            >
                              <Images className="h-3 w-3" aria-hidden="true" />
                              <span>{galleryCount}</span>
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => openProductModal(product.id)}
                            aria-label={`${t.shop.quickView} — ${title}`}
                            className="absolute bottom-2.5 end-2.5 inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-slate-950/70 text-white opacity-90 shadow-md backdrop-blur-md transition-all hover:scale-105 hover:border-cyan-400/70 hover:text-cyan-200 sm:opacity-0 sm:group-hover:opacity-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {/* Card Body — Structured Studio Rhythm */}
                        <div className="flex flex-1 flex-col p-4 sm:p-5">
                          {/* 1. Quiet 1-line Category · SKU + Stock */}
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="typo-ui truncate font-medium text-cyan-700 dark:text-cyan-400">
                              {SHOP_CATEGORY_LABELS[language][product.category]} ·{' '}
                              <span dir="ltr" className="typo-spec tabular-nums">
                                {product.sku}
                              </span>
                            </span>
                            <span
                              className={`typo-spec shrink-0 font-semibold tabular-nums ${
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

                          {/* 2. Product Title & Subtitle */}
                          <h3 className="typo-card mt-2.5 text-[17px] font-bold text-slate-950 dark:text-white">
                            <button
                              type="button"
                              onClick={() => openProductModal(product.id)}
                              className="text-start transition-colors hover:text-cyan-700 focus:outline-none dark:hover:text-cyan-300"
                            >
                              {title}
                            </button>
                          </h3>
                          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                            {subtitle}
                          </p>

                          {/* 3. Engineering Highlights Preview (Top 2 real specs) */}
                          {specs.length > 0 && (
                            <ul className="mt-3.5 space-y-1.5 border-t border-slate-200/60 pt-3 text-[11px] text-slate-600 dark:border-white/10 dark:text-slate-300">
                              {specs.map((spec, idx) => (
                                <li key={idx} className="flex items-start gap-1.5 leading-snug">
                                  <CheckCircle2
                                    className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600 dark:text-[#10B981]"
                                    aria-hidden="true"
                                  />
                                  <span className="line-clamp-1">{spec}</span>
                                </li>
                              ))}
                            </ul>
                          )}

                          {/* 4. Variant Selector (Tactile Liquid Glass Pills) */}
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
                                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all ${
                                      selected
                                        ? 'border-cyan-500/70 bg-cyan-500/15 text-cyan-900 shadow-[inset_0_1px_0_rgb(255_255_255/0.45)] dark:border-cyan-400/65 dark:bg-cyan-500/20 dark:text-cyan-200'
                                        : 'border-slate-200/80 bg-white/50 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-white/12 dark:bg-white/5 dark:text-slate-300 dark:hover:border-white/25 dark:hover:text-white'
                                    }`}
                                  >
                                    {isFa ? v.labelFa : v.labelEn}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* 5. Price & Primary Actions */}
                          <div className="mt-auto pt-4">
                            <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-slate-200/70 pt-3.5 dark:border-white/10">
                              <div className="flex flex-wrap items-baseline gap-2">
                                <span className="typo-telemetry text-xl font-bold tabular-nums text-slate-950 sm:text-[22px] dark:text-white">
                                  {formatShopPrice(unitToman, unitUsd, currency, language)}
                                </span>
                                {product.compareAtToman &&
                                  product.compareAtToman > product.priceToman &&
                                  (product.variants.length === 0 ||
                                    activeVariantId === product.variants[0]?.id) && (
                                    <span className="typo-spec text-xs tabular-nums text-slate-400 line-through">
                                      {formatShopPrice(
                                        product.compareAtToman,
                                        product.compareAtUsd ?? product.priceUsd,
                                        currency,
                                        language
                                      )}
                                    </span>
                                  )}
                              </div>

                              {discountPct && (
                                <span className="typo-telemetry text-[11px] font-bold tabular-nums text-emerald-700 dark:text-[#10B981]">
                                  {isFa ? `${discountPct}٪ تخفیف` : `${discountPct}% off`}
                                </span>
                              )}
                            </div>

                            <div className="typo-hud mt-3 flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openProductModal(product.id)}
                                className="inline-flex min-h-[42px] flex-1 items-center justify-center rounded-full border border-slate-300/80 bg-white/70 px-3 text-xs font-semibold text-slate-800 transition-all hover:border-cyan-600 hover:text-cyan-700 active:scale-[0.97] sm:min-h-[38px] dark:border-white/18 dark:bg-white/10 dark:text-slate-200 dark:hover:border-cyan-400 dark:hover:text-cyan-300"
                              >
                                {t.shop.quickView}
                              </button>
                              <button
                                type="button"
                                disabled={outOfStock}
                                onClick={() => handleQuickAdd(product)}
                                data-testid={`add-to-cart-${product.id}`}
                                className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-all active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-[38px] ${
                                  isAdded
                                    ? 'bg-emerald-600 text-white dark:bg-[#10B981] dark:text-[#0A0E17]'
                                    : 'border border-cyan-500/55 bg-gradient-to-r from-cyan-500/30 to-emerald-500/30 text-slate-950 shadow-[inset_0_1px_0_rgb(255_255_255/0.7)] hover:from-cyan-500/45 hover:to-emerald-500/45 dark:border-cyan-400/55 dark:text-white'
                                }`}
                              >
                                {isAdded ? (
                                  <>
                                    <Check className="h-4 w-4 shrink-0" />
                                    <span>{t.shop.addedFeedback}</span>
                                  </>
                                ) : (
                                  <>
                                    <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
                                    <span>
                                      {outOfStock ? t.shop.outOfStockLabel : t.shop.addToCart}
                                    </span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    </Tilt3DCard>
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
