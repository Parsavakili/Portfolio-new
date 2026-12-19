import React, { Suspense, lazy, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Box,
  Check,
  CheckCircle2,
  Cpu,
  Eye,
  Heart,
  History,
  Images,
  PackageSearch,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Star,
  Truck,
  X,
} from 'lucide-react';
import type { ImageAsset } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { isMiniCcsProduct } from '../utils/miniccsDetection';
import {
  SHOP_CATEGORY_LABELS,
  type ShopSortMode,
  computeDiscountPercent,
  filterShopProducts,
  formatShopPrice,
  getUnitPrices,
  matchStorePolicyAnswer,
  resolveShippingPricing,
  sortShopProducts,
} from '../shop/shopLogic';
import { SHOP_CATEGORIES, type ShopCategory, type ShopProduct } from '../shop/shopTypes';
import { useShopStore } from '../store/useShopStore';
import { PortfolioImage } from './PortfolioImage';
import { LiquidGlassSurface } from './LiquidGlassSurface';
import { LiquidSliderIndicator } from './LiquidSliderIndicator';
import { Tilt3DCard } from './Tilt3DCard';
import { CustomerAccountBar } from './CustomerAccountBar';

const LazyMiniCcs3DViewer = lazy(() =>
  import('./MiniCcs3DViewer').then((m) => ({ default: m.MiniCcs3DViewer }))
);

interface ShopSectionProps {
  onOpenLightbox: (images: ImageAsset[], index?: number) => void;
  standalone?: boolean;
}

type SortKey = ShopSortMode;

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
  const wishlistIds = useShopStore((s) => s.wishlistIds);
  const recentlyViewedIds = useShopStore((s) => s.recentlyViewedIds);
  const ratingSummaries = useShopStore((s) => s.ratingSummaries);
  const setCurrency = useShopStore((s) => s.setCurrency);
  const addToCart = useShopStore((s) => s.addToCart);
  const toggleWishlist = useShopStore((s) => s.toggleWishlist);
  const openDrawer = useShopStore((s) => s.openDrawer);
  const openProductModal = useShopStore((s) => s.openProductModal);

  const [category, setCategory] = useState<ShopCategory>('All');
  const [query, setQuery] = useState('');
  const currencyGroupRef = useRef<HTMLElement | null>(null);
  const categoryTablistRef = useRef<HTMLElement | null>(null);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [wishlistOnly, setWishlistOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('featured');
  const [selectedVariantByProduct, setSelectedVariantByProduct] = useState<
    Record<string, string>
  >({});
  const [cardMediaMode, setCardMediaMode] = useState<Record<string, '3d' | 'gallery'>>({});
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  const publicProducts = useMemo(
    () =>
      products.filter(
        (p) => p.isPublic && (siteSettings.shopShowOutOfStock || p.stockCount > 0)
      ),
    [products, siteSettings.shopShowOutOfStock]
  );

  const recentlyViewedProducts = useMemo(
    () =>
      recentlyViewedIds
        .map((id) => publicProducts.find((p) => p.id === id))
        .filter((p): p is ShopProduct => Boolean(p))
        .slice(0, 4),
    [recentlyViewedIds, publicProducts]
  );

  const savedPublicCount = useMemo(
    () => publicProducts.filter((p) => wishlistIds.includes(p.id)).length,
    [publicProducts, wishlistIds]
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
    let base = filterShopProducts(products, {
      category,
      query: siteSettings.shopShowSearchAndSort ? query : '',
      inStockOnly: inStockOnly || !siteSettings.shopShowOutOfStock,
      includePrivate: false,
    });
    if (wishlistOnly) {
      base = base.filter((p) => wishlistIds.includes(p.id));
    }
    const activeSort: SortKey = siteSettings.shopShowSearchAndSort ? sortBy : 'featured';
    return sortShopProducts(base, activeSort, currency, ratingSummaries);
  }, [
    products,
    category,
    query,
    inStockOnly,
    wishlistOnly,
    wishlistIds,
    sortBy,
    currency,
    ratingSummaries,
    siteSettings.shopShowOutOfStock,
    siteSettings.shopShowSearchAndSort,
  ]);

  const policyAnswer = useMemo(() => {
    if (!siteSettings.shopShowSearchAndSort || !query.trim()) return null;
    const pricing = resolveShippingPricing(siteSettings);
    return matchStorePolicyAnswer(query, language, currency, pricing);
  }, [query, language, currency, siteSettings]);

  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const resolveActiveVariantId = (product: ShopProduct): string | undefined => {
    const saved = selectedVariantByProduct[product.id];
    if (saved && product.variants.some((v) => v.id === saved)) {
      return saved;
    }
    return product.variants[0]?.id;
  };

  const handleQuickAdd = (product: ShopProduct) => {
    if (product.stockCount <= 0) return;
    const chosenVariant = resolveActiveVariantId(product);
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
      product.variants.length > 0 &&
      activeVariantId !== product.variants[0]?.id
    ) {
      return null;
    }
    const pct = computeDiscountPercent(
      currency === 'USD' ? product.priceUsd : product.priceToman,
      currency === 'USD' ? product.compareAtUsd : product.compareAtToman
    );
    return pct >= 3 ? pct : null;
  };

  const hasActiveFilters =
    category !== 'All' || query.trim().length > 0 || inStockOnly || wishlistOnly;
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
  const featuredIsMiniCcs = isMiniCcsProduct(featuredProduct);
  const featuredShow3d =
    featuredIsMiniCcs && (cardMediaMode['featured-spotlight'] ?? '3d') === '3d';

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
            STORE CUSTOMER AUTH & ACCOUNT PORTAL (Separate from Admin Panel)
        =================================================================== */}
        <CustomerAccountBar />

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

              <p className="typo-editorial mt-3.5 max-w-2xl text-[15px] text-slate-600 sm:text-[17px] dark:text-slate-300">
                {(isFa ? siteSettings.shopSubtitleFa : siteSettings.shopSubtitleEn).trim() ||
                  t.shop.subtitle}
              </p>

              {/* Storefront Control Row: Currency + Order Tracking + Cart */}
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                {siteSettings.shopAllowCurrencySwitch && (
                  <LiquidGlassSurface
                    as="div"
                    surfaceRef={currencyGroupRef}
                    role="group"
                    aria-label="Currency"
                    variant="adaptive"
                    bezel={10}
                    scale={22}
                    className="typo-hud lg-has-slider inline-flex items-center gap-0.5 rounded-full p-1"
                  >
                    <LiquidSliderIndicator
                      containerRef={currencyGroupRef}
                      activeKey={`${currency}-${isFa ? 'fa' : 'en'}`}
                      variant="adaptive"
                    />
                    <button
                      type="button"
                      data-liquid-active={currency === 'TOMAN' ? 'true' : undefined}
                      onClick={() => setCurrency('TOMAN')}
                      className={`lg-item px-3.5 py-1.5 text-xs font-semibold ${
                        currency === 'TOMAN' ? 'lg-item--slid-active' : ''
                      }`}
                    >
                      {isFa ? 'تومان' : 'TOMAN'}
                    </button>
                    <button
                      type="button"
                      data-liquid-active={currency === 'USD' ? 'true' : undefined}
                      onClick={() => setCurrency('USD')}
                      className={`lg-item px-3.5 py-1.5 text-xs font-semibold ${
                        currency === 'USD' ? 'lg-item--slid-active' : ''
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
                          <p className="typo-card text-xs font-bold text-slate-900 dark:text-white">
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

                  <div
                    dir="ltr"
                    className="group relative overflow-hidden rounded-xl border border-slate-200/70 dark:border-white/10"
                  >
                    {featuredShow3d ? (
                      <Suspense
                        fallback={
                          <div className="flex aspect-[4/3] w-full items-center justify-center bg-[#0b1322] font-mono text-xs text-slate-300">
                            {isFa
                              ? 'در حال بارگذاری مدل سه‌بعدی MINICCS...'
                              : 'Loading 3D MINICCS PCB...'}
                          </div>
                        }
                      >
                        <LazyMiniCcs3DViewer
                          language={language}
                          compact
                          aspectClassName="aspect-[4/3]"
                        />
                      </Suspense>
                    ) : (
                      <div className="transition-transform duration-300 group-hover:scale-[1.03]">
                        <PortfolioImage
                          asset={toImageAsset(featuredProduct)}
                          aspectClass="aspect-[4/3]"
                          hideExpandHint={featuredIsMiniCcs}
                          priority
                          onOpenLightbox={() => openProductModal(featuredProduct.id)}
                        />
                      </div>
                    )}
                    {featuredIsMiniCcs && (
                      <div className="absolute right-2 top-2 z-20 inline-flex items-center gap-0.5 rounded-full border border-white/25 bg-slate-950/82 p-0.5 shadow-lg backdrop-blur-md">
                        <button
                          type="button"
                          onClick={() =>
                            setCardMediaMode((prev) => ({
                              ...prev,
                              'featured-spotlight': '3d',
                            }))
                          }
                          className={`typo-hud inline-flex min-h-[26px] items-center gap-1 rounded-full px-2.5 font-mono text-[10px] font-semibold transition-colors ${
                            featuredShow3d
                              ? 'bg-cyan-400 text-[#020617]'
                              : 'text-slate-200 hover:bg-white/12 hover:text-white'
                          }`}
                        >
                          <Box className="h-3 w-3 shrink-0" />
                          <span>3D</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCardMediaMode((prev) => ({
                              ...prev,
                              'featured-spotlight': 'gallery',
                            }))
                          }
                          className={`typo-hud inline-flex min-h-[26px] items-center gap-1 rounded-full px-2.5 font-mono text-[10px] font-semibold transition-colors ${
                            !featuredShow3d
                              ? 'bg-cyan-400 text-[#020617]'
                              : 'text-slate-200 hover:bg-white/12 hover:text-white'
                          }`}
                        >
                          <Images className="h-3 w-3 shrink-0" />
                          <span>{isFa ? 'تصاویر' : 'Photos'}</span>
                        </button>
                      </div>
                    )}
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
                surfaceRef={categoryTablistRef}
                role="group"
                aria-label={isFa ? 'دسته‌بندی محصولات' : 'Product categories'}
                variant="adaptive"
                bezel={12}
                scale={24}
                className="typo-hud lg-has-slider inline-flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto scrollbar-none rounded-full p-1"
              >
                <LiquidSliderIndicator
                  containerRef={categoryTablistRef}
                  activeKey={`${category}-${isFa ? 'fa' : 'en'}`}
                  variant="adaptive"
                  autoScrollActive
                />
                {SHOP_CATEGORIES.map((cat) => {
                  const selected = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={selected}
                      data-liquid-active={selected ? 'true' : undefined}
                      onClick={() => setCategory(cat)}
                      className={`lg-item min-h-[36px] shrink-0 whitespace-nowrap px-3.5 py-1.5 text-xs font-medium ${
                        selected ? 'lg-item--slid-active font-semibold' : ''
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
                  {/* Search Input with explicit submit & clear controls */}
                  <form
                    role="search"
                    onSubmit={(e) => e.preventDefault()}
                    className="lg-card-2d relative flex min-w-0 flex-1 items-center rounded-full sm:w-56 sm:flex-initial"
                  >
                    <input
                      type="search"
                      dir="auto"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={t.shop.searchPlaceholder}
                      aria-label={t.shop.searchPlaceholder}
                      className="min-h-[42px] w-full rounded-full bg-transparent pe-16 ps-4 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none sm:min-h-[38px] sm:text-xs dark:text-slate-100"
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => setQuery('')}
                        aria-label={isFa ? 'پاک کردن جستجو' : 'Clear search'}
                        className="absolute end-9 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="submit"
                      aria-label={isFa ? 'جستجو در فروشگاه' : 'Search store'}
                      className="absolute end-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-cyan-600/12 text-cyan-700 transition-colors hover:bg-cyan-600/20 dark:bg-cyan-400/15 dark:text-cyan-300"
                    >
                      <Search className="h-3.5 w-3.5" />
                    </button>
                  </form>

                  {/* Sort Dropdown & Filters */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative inline-flex items-center">
                      <ArrowUpDown
                        className="pointer-events-none absolute start-3 top-1/2 z-10 h-3.5 w-3.5 -translate-y-1/2 text-cyan-600 dark:text-cyan-400"
                        aria-hidden="true"
                      />
                      <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as SortKey)}
                        aria-label={isFa ? 'مرتب‌سازی محصولات' : 'Sort products'}
                        data-testid="shop-sort-select"
                        className="lg-select--adaptive min-h-[42px] ps-8 text-base font-semibold sm:min-h-[38px] sm:text-xs"
                      >
                        <option value="featured">
                          {isFa ? 'پیشنهادی' : 'Featured'}
                        </option>
                        <option value="rating">
                          {t.shop.sortRating}
                        </option>
                        <option value="price-asc">
                          {isFa ? 'ارزان‌ترین' : 'Price: Low to High'}
                        </option>
                        <option value="price-desc">
                          {isFa ? 'گران‌ترین' : 'Price: High to Low'}
                        </option>
                        <option value="stock">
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
                          className={`lg-item inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-xs font-medium sm:min-h-[34px] ${
                            inStockOnly ? 'lg-item--active text-emerald-700 dark:text-[#10B981]' : ''
                          }`}
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                          <span>{t.shop.inStockOnly}</span>
                        </button>
                      </LiquidGlassSurface>
                    )}

                    {/* Saved / Wishlist Filter */}
                    {savedPublicCount > 0 && (
                      <LiquidGlassSurface
                        as="div"
                        variant="adaptive"
                        bezel={10}
                        scale={20}
                        className="inline-flex shrink-0 rounded-full p-0.5"
                      >
                        <button
                          type="button"
                          aria-pressed={wishlistOnly}
                          onClick={() => setWishlistOnly((v) => !v)}
                          data-testid="shop-wishlist-filter"
                          className={`lg-item inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-xs font-medium sm:min-h-[34px] ${
                            wishlistOnly ? 'lg-item--active text-rose-600 dark:text-rose-300' : ''
                          }`}
                        >
                          <Heart
                            className={`h-3.5 w-3.5 ${
                              wishlistOnly ? 'fill-rose-500 text-rose-500' : ''
                            }`}
                          />
                          <span>{t.shop.savedChip(savedPublicCount)}</span>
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
                    setWishlistOnly(false);
                    setSortBy('featured');
                  }}
                  className="font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
                >
                  {t.shop.resetFilters}
                </button>
              )}
            </div>

            {/* Instant Policy Answer for Non-Product Searches (Shipping, Warranty, Payment, Tracking) */}
            {policyAnswer && (
              <div
                role="status"
                aria-live="polite"
                data-testid="shop-policy-answer"
                className="lg-card-2d mt-5 flex flex-col gap-3 rounded-2xl border border-cyan-500/30 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-bold text-cyan-700 dark:text-cyan-300">
                    {policyAnswer.title}
                  </p>
                  <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                    {policyAnswer.body}
                  </p>
                </div>
                {policyAnswer.action === 'open-track' && (
                  <button
                    type="button"
                    onClick={() => openDrawer('track')}
                    className="lg-btn--prominent inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-bold"
                  >
                    <PackageSearch className="h-4 w-4" />
                    <span>{t.shop.trackOrderBtn}</span>
                  </button>
                )}
              </div>
            )}

            {/* =================================================================
                PRODUCT CATALOG GRID (Studio Hardware Cards)
            ================================================================= */}
            {filtered.length === 0 ? (
              <div className="lg-card-2d mt-8 rounded-3xl p-8 text-center sm:p-10">
                <p className="text-base text-slate-700 dark:text-slate-200">
                  {query.trim() ? (
                    isFa ? (
                      <>
                        محصولی برای «<bdi dir="auto" className="font-bold">{query.trim()}</bdi>» یافت نشد.
                      </>
                    ) : (
                      <>
                        No hardware items matched &ldquo;
                        <bdi dir="auto" className="font-bold">
                          {query.trim()}
                        </bdi>
                        &rdquo;.
                      </>
                    )
                  ) : (
                    t.shop.emptyFiltered
                  )}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {SHOP_CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setCategory(cat);
                        setQuery('');
                        setInStockOnly(false);
                      }}
                      className="lg-btn--adaptive inline-flex h-9 items-center rounded-full px-3.5 text-xs font-medium"
                    >
                      {SHOP_CATEGORY_LABELS[language][cat]}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setCategory('All');
                      setQuery('');
                      setInStockOnly(false);
                      setWishlistOnly(false);
                      setSortBy('featured');
                    }}
                    className="lg-btn--prominent inline-flex h-9 items-center rounded-full px-4 text-xs font-semibold"
                  >
                    {t.shop.resetFilters}
                  </button>
                </div>
              </div>
            ) : (
              <div
                className={`mt-7 grid grid-cols-1 gap-6 ${
                  siteSettings.shopGridColumns === 2
                    ? 'md:grid-cols-2'
                    : 'md:grid-cols-2 lg:grid-cols-3'
                }`}
              >
                {filtered.map((product, cardIdx) => {
                  const title = isFa ? product.titleFa : product.titleEn;
                  const subtitle = isFa ? product.subtitleFa : product.subtitleEn;
                  const specs = (isFa ? product.specsFa : product.specsEn).slice(0, 2);
                  const badgeText = (isFa ? product.badgeFa : product.badgeEn)?.trim() || '';
                  const activeVariantId = resolveActiveVariantId(product);
                  const { unitToman, unitUsd } = getUnitPrices(product, activeVariantId);
                  const outOfStock = product.stockCount <= 0;
                  const lowStock = product.stockCount > 0 && product.stockCount <= 3;
                  const isAdded = justAddedId === product.id;
                  const isWishlisted = wishlistIds.includes(product.id);
                  const ratingSummary = ratingSummaries[product.id];
                  const discountPct = getDiscountPercent(product, activeVariantId);
                  const galleryCount =
                    product.galleryUrls.length > 0 ? product.galleryUrls.length : 1;
                  const isMiniCcs = isMiniCcsProduct(product);
                  const show3dViewer =
                    isMiniCcs && (cardMediaMode[product.id] ?? '3d') === '3d';

                  return (
                    <div
                      key={product.id}
                      style={
                        {
                          '--reveal-delay': `${Math.min(cardIdx, 5) * 55}ms`,
                        } as React.CSSProperties
                      }
                      className="lg-scroll-reveal h-full"
                    >
                    <Tilt3DCard
                      disabled={!siteSettings.enableCardTilt || show3dViewer}
                      maxTilt={3.2}
                      className="group flex h-full flex-col rounded-2xl transition-transform duration-200 hover:-translate-y-1"
                    >
                      <article
                        data-testid={`shop-card-${product.id}`}
                        className="lg-card-2d lg-card-2d--interactive flex h-full flex-col overflow-hidden rounded-2xl"
                      >
                        {/* Uniform 4:3 Studio Media Area */}
                        <div className="relative overflow-hidden border-b border-slate-200/70 dark:border-white/10">
                          {show3dViewer ? (
                            <div dir="ltr">
                              <Suspense
                                fallback={
                                  <div className="flex aspect-[4/3] w-full items-center justify-center bg-[#0b1322] font-mono text-xs text-slate-300">
                                    {isFa
                                      ? 'در حال بارگذاری مدل سه‌بعدی MINICCS...'
                                      : 'Loading 3D MINICCS PCB...'}
                                  </div>
                                }
                              >
                                <LazyMiniCcs3DViewer
                                  language={language}
                                  compact
                                  aspectClassName="aspect-[4/3]"
                                />
                              </Suspense>
                            </div>
                          ) : (
                            <div className="transition-transform duration-300 group-hover:scale-[1.03]">
                              <PortfolioImage
                                asset={toImageAsset(product)}
                                aspectClass="aspect-[4/3]"
                                hideExpandHint={isMiniCcs}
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
                          )}

                          {/* Top Corner Badges + Wishlist Heart */}
                          {!show3dViewer && (badgeText || discountPct) && (
                            <div className="pointer-events-none absolute start-2.5 top-2.5 z-10 flex flex-wrap gap-1.5">
                              {badgeText && (
                                <span className="rounded-full border border-white/25 bg-slate-950/75 px-2.5 py-0.5 text-[10px] font-bold text-cyan-200 backdrop-blur-md">
                                  {badgeText}
                                </span>
                              )}
                              {discountPct && (
                                <span className="rounded-full bg-emerald-600 px-2 py-0.5 font-mono text-[10px] font-bold text-white shadow">
                                  -{discountPct}%
                                </span>
                              )}
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => toggleWishlist(product.id)}
                            aria-pressed={isWishlisted}
                            aria-label={isWishlisted ? t.shop.wishlistRemove : t.shop.wishlistAdd}
                            data-testid={`wishlist-btn-${product.id}`}
                            className={`absolute end-2.5 top-2.5 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md transition-all active:scale-95 ${
                              isWishlisted
                                ? 'border-rose-400/60 bg-rose-500/20 text-rose-400'
                                : 'border-white/25 bg-slate-950/65 text-slate-200 hover:border-rose-400/60 hover:text-rose-300'
                            }`}
                          >
                            <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-current' : ''}`} />
                          </button>

                          {/* 3D / Photos Switcher on MiniCCS Product Cards OR Subtle Photo Count */}
                          {isMiniCcs ? (
                            <div
                              dir="ltr"
                              className="absolute bottom-2.5 start-2.5 z-20 inline-flex items-center gap-0.5 rounded-full border border-white/25 bg-slate-950/82 p-0.5 shadow-lg backdrop-blur-md"
                            >
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCardMediaMode((prev) => ({
                                    ...prev,
                                    [product.id]: '3d',
                                  }));
                                }}
                                className={`typo-hud inline-flex min-h-[24px] items-center gap-1 rounded-full px-2 font-mono text-[10px] font-semibold transition-colors ${
                                  show3dViewer
                                    ? 'bg-cyan-400 text-[#020617]'
                                    : 'text-slate-200 hover:bg-white/12 hover:text-white'
                                }`}
                              >
                                <Box className="h-3 w-3 shrink-0" />
                                <span>3D</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCardMediaMode((prev) => ({
                                    ...prev,
                                    [product.id]: 'gallery',
                                  }));
                                }}
                                className={`typo-hud inline-flex min-h-[24px] items-center gap-1 rounded-full px-2 font-mono text-[10px] font-semibold transition-colors ${
                                  !show3dViewer
                                    ? 'bg-cyan-400 text-[#020617]'
                                    : 'text-slate-200 hover:bg-white/12 hover:text-white'
                                }`}
                              >
                                <Images className="h-3 w-3 shrink-0" />
                                <span>{isFa ? 'تصاویر' : 'Photos'}</span>
                              </button>
                            </div>
                          ) : (
                            galleryCount > 1 && (
                              <div
                                dir="ltr"
                                className="typo-hud pointer-events-none absolute bottom-2.5 start-2.5 inline-flex items-center gap-1 rounded-full border border-white/20 bg-slate-950/70 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-100 backdrop-blur-md"
                              >
                                <Images className="h-3 w-3" aria-hidden="true" />
                                <span>{galleryCount}</span>
                              </div>
                            )
                          )}

                          <button
                            type="button"
                            onClick={() => openProductModal(product.id)}
                            aria-label={`${t.shop.quickView} — ${title}`}
                            className="absolute bottom-2.5 end-2.5 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-slate-950/70 text-white opacity-90 shadow-md backdrop-blur-md transition-all hover:scale-105 hover:border-cyan-400/70 hover:text-cyan-200 sm:opacity-0 sm:group-hover:opacity-100"
                          >
                            <Eye className="h-4 w-4" />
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

                          {/* 2. Product Title & Rating + Subtitle */}
                          <h3 className="typo-card mt-2.5 text-[17px] font-bold text-slate-950 dark:text-white">
                            <button
                              type="button"
                              onClick={() => openProductModal(product.id)}
                              className="text-start transition-colors hover:text-cyan-700 focus:outline-none dark:hover:text-cyan-300"
                            >
                              {title}
                            </button>
                          </h3>
                          {siteSettings.shopEnableReviews &&
                            product.allowReviews !== false &&
                            ratingSummary &&
                            ratingSummary.totalCount > 0 && (
                              <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                                <span className="tabular-nums">
                                  {ratingSummary.averageRating.toFixed(1)}
                                </span>
                                <span className="text-slate-400">
                                  ({ratingSummary.totalCount})
                                </span>
                              </div>
                            )}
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
                                {(currency === 'USD'
                                  ? Boolean(
                                      product.compareAtUsd &&
                                        product.compareAtUsd > product.priceUsd
                                    )
                                  : Boolean(
                                      product.compareAtToman &&
                                        product.compareAtToman > product.priceToman
                                    )) &&
                                  (product.variants.length === 0 ||
                                    activeVariantId === product.variants[0]?.id) && (
                                    <span className="typo-spec text-xs tabular-nums text-slate-400 line-through">
                                      {formatShopPrice(
                                        product.compareAtToman ?? product.priceToman,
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
                                className="lg-btn--adaptive inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full px-3 text-xs font-semibold sm:min-h-[38px]"
                              >
                                {t.shop.quickView}
                              </button>
                              <button
                                type="button"
                                disabled={outOfStock}
                                onClick={() => handleQuickAdd(product)}
                                data-testid={`add-to-cart-${product.id}`}
                                className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-[38px] ${
                                  isAdded
                                    ? 'bg-emerald-600 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.5)] dark:bg-[#10B981] dark:text-[#0A0E17]'
                                    : 'lg-btn--prominent'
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
                    </div>
                  );
                })}
              </div>
            )}

            {/* Recently Viewed Compact Strip */}
            {recentlyViewedProducts.length > 0 && (
              <div className="mt-9 border-t border-slate-200/70 pt-6 dark:border-white/10">
                <div className="mb-3 flex items-center gap-2">
                  <History className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                  <h3 className="typo-heading text-sm font-bold text-slate-900 dark:text-white">
                    {t.shop.recentlyViewedTitle}
                  </h3>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {recentlyViewedProducts.map((recent) => {
                    const recentTitle = isFa ? recent.titleFa : recent.titleEn;
                    const recentPrices = getUnitPrices(recent, recent.variants[0]?.id);
                    return (
                      <button
                        key={recent.id}
                        type="button"
                        onClick={() => openProductModal(recent.id)}
                        aria-label={`${recentTitle} — ${formatShopPrice(
                          recentPrices.unitToman,
                          recentPrices.unitUsd,
                          currency,
                          language
                        )}`}
                        className="lg-card-2d lg-card-2d--interactive flex items-center gap-3 rounded-2xl p-2.5 text-start transition-transform hover:-translate-y-0.5"
                      >
                        <img
                          src={recent.imageUrl}
                          alt={recentTitle}
                          className="h-14 w-16 shrink-0 rounded-xl border border-slate-200/80 object-cover dark:border-white/10"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="typo-card truncate text-xs font-bold text-slate-950 dark:text-white">
                            {recentTitle}
                          </p>
                          <p className="typo-telemetry mt-1 font-mono text-[11px] font-semibold tabular-nums text-cyan-700 dark:text-cyan-300">
                            {formatShopPrice(
                              recentPrices.unitToman,
                              recentPrices.unitUsd,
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
          </>
        )}
      </div>
    </section>
  );
};
