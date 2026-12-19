import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { ImageAsset, ProjectItem } from './data/portfolio';
import { usePortfolioI18n } from './i18n/translations';
import { useSpaceStore } from './store/useSpaceStore';
import {
  initSiteSettingsSync,
  useSiteSettingsStore,
} from './store/useSiteSettingsStore';
import { initShopSync, useShopStore } from './store/useShopStore';
import { useBlogStore } from './store/useBlogStore';
import {
  AppLoadingScreen,
  SuspenseLoadingView,
} from './components/AppLoadingScreen';
import { lazyWithRetry } from './utils/lazyWithRetry';
import { resolveInitialTheme } from './utils/bootPreferences';
import {
  buildAppUrl,
  buildCanonicalUrl,
  isUnknownAppRoute,
  parseAppRoute,
} from './utils/routing';
import {
  buildAlternateHreflangUrls,
  buildRouteJsonLd,
} from './utils/seoMetadata';
import { useBodyScrollLock } from './utils/scrollLock';
import { applySiteAppearanceToRoot } from './utils/siteAppearance';
import { LiquidButtonWaveController } from './components/LiquidButtonWaveController';
import { ScrollLiquidController } from './components/ScrollLiquidController';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AiAssistantLauncher } from './components/AiAssistantLauncher';


// Resilient lazy imports with automatic retries so transient network hiccups never crash the app
const LazySpaceViewport = lazyWithRetry(() =>
  import('./components/SpaceViewport').then((m) => ({ default: m.SpaceViewport }))
);
const LazySpaceHud = lazyWithRetry(() =>
  import('./components/SpaceHud').then((m) => ({ default: m.SpaceHud }))
);
const LazyTargetingReticle = lazyWithRetry(() =>
  import('./components/TargetingReticle').then((m) => ({
    default: m.TargetingReticle,
  }))
);
const LazyPortfolio2DView = lazyWithRetry(() =>
  import('./components/Portfolio2DView').then((m) => ({
    default: m.Portfolio2DView,
  }))
);
const LazyProjectDetailModal = lazyWithRetry(() =>
  import('./components/ProjectDetailModal').then((m) => ({
    default: m.ProjectDetailModal,
  }))
);
const LazyLightboxModal = lazyWithRetry(() =>
  import('./components/LightboxModal').then((m) => ({
    default: m.LightboxModal,
  }))
);
const LazyAdminPanelModal = lazyWithRetry(() =>
  import('./components/AdminPanelModal').then((m) => ({
    default: m.AdminPanelModal,
  }))
);
const LazyProductDetailModal = lazyWithRetry(() =>
  import('./components/ProductDetailModal').then((m) => ({
    default: m.ProductDetailModal,
  }))
);
const LazyCartCheckoutDrawer = lazyWithRetry(() =>
  import('./components/CartCheckoutDrawer').then((m) => ({
    default: m.CartCheckoutDrawer,
  }))
);
const LazyStandaloneStoreView = lazyWithRetry(() =>
  import('./components/StandaloneStoreView').then((m) => ({
    default: m.StandaloneStoreView,
  }))
);
const LazyStandaloneBlogView = lazyWithRetry(() =>
  import('./components/StandaloneBlogView').then((m) => ({
    default: m.StandaloneBlogView,
  }))
);
const LazyCardPaymentPortalModal = lazyWithRetry(() =>
  import('./components/CardPaymentPortalModal').then((m) => ({
    default: m.CardPaymentPortalModal,
  }))
);
const LazyAiAssistantWidget = lazyWithRetry(() =>
  import('./components/AiAssistantWidget').then((m) => ({
    default: m.AiAssistantWidget,
  }))
);
const LazyOfficialInvoiceModal = lazyWithRetry(() =>
  import('./components/OfficialInvoiceModal').then((m) => ({
    default: m.OfficialInvoiceModal,
  }))
);
const LazyNotFoundView = lazyWithRetry(() =>
  import('./components/NotFoundView').then((m) => ({
    default: m.NotFoundView,
  }))
);

class SpaceViewportBoundary extends React.Component<
  { children: React.ReactNode; onFallbackTo2D: () => void },
  { failed: boolean }
> {
  constructor(props: { children: React.ReactNode; onFallbackTo2D: () => void }) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(): void {
    const store = useSpaceStore.getState();
    store.setBootProgress(100);
    store.setBootComplete(true);
    this.props.onFallbackTo2D();
  }

  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

interface LightboxState {
  images: ImageAsset[];
  index: number;
}

const ViewReadyBeacon: React.FC<{ onReady: () => void }> = ({ onReady }) => {
  useEffect(() => {
    onReady();
  }, [onReady]);
  return null;
};

export function App() {
  const viewMode = useSpaceStore((s) => s.viewMode);
  const setViewMode = useSpaceStore((s) => s.setViewMode);
  const exitStoreView = useSpaceStore((s) => s.exitStoreView);
  const setLanguage = useSpaceStore((s) => s.setLanguage);
  const webglSupported = useSpaceStore((s) => s.webglSupported);
  const bootProgress = useSpaceStore((s) => s.bootProgress);
  const bootComplete = useSpaceStore((s) => s.bootComplete);
  const setInspectionTarget = useSpaceStore((s) => s.setInspectionTarget);
  const setPanelOpen = useSpaceStore((s) => s.setPanelOpen);
  const aiChatOpen = useSpaceStore((s) => s.aiChatOpen);
  const adminModalOpen = useSiteSettingsStore((s) => s.adminModalOpen);
  const isAdmin = useSiteSettingsStore((s) => s.isAdmin);
  const openAdminModal = useSiteSettingsStore((s) => s.openAdminModal);
  const settingsLoaded = useSiteSettingsStore((s) => s.settingsLoaded);
  const hasRemoteOverrides = useSiteSettingsStore((s) => s.hasRemoteOverrides);
  const siteSettings = useSiteSettingsStore((s) => s.settings);
  const selectedShopProductId = useShopStore((s) => s.selectedProductId);
  const setShopCurrency = useShopStore((s) => s.setCurrency);
  const shopProducts = useShopStore((s) => s.products);
  const productsLoaded = useShopStore((s) => s.productsLoaded);
  const openProductModal = useShopStore((s) => s.openProductModal);
  const closeProductModal = useShopStore((s) => s.closeProductModal);
  const drawerOpen = useShopStore((s) => s.drawerOpen);
  const paymentPortalOpen = useShopStore((s) => s.paymentPortalOpen);
  const invoiceModalOpen = useShopStore((s) => s.invoiceModalOpen);
  const { language, isRtl, t, data } = usePortfolioI18n();

  const [viewChunkReady, setViewChunkReady] = useState(false);
  const [docLoaded, setDocLoaded] = useState(() =>
    typeof document !== 'undefined' ? document.readyState === 'complete' : true
  );
  const [minBeatDone, setMinBeatDone] = useState(false);
  const [failsafeDone, setFailsafeDone] = useState(false);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const [aiWidgetLoaded, setAiWidgetLoaded] = useState(false);

  const markViewReady = useCallback(() => {
    setViewChunkReady(true);
  }, []);

  const blogPosts = useBlogStore((s) => s.posts);
  const selectedBlogSlug = useBlogStore((s) => s.selectedPostSlug);
  const setSelectedBlogSlug = useBlogStore((s) => s.setSelectedPostSlug);
  const loadPublicBlogPosts = useBlogStore((s) => s.loadPublicPosts);
  const [notFoundPath, setNotFoundPath] = useState<string | null>(() =>
    typeof window !== 'undefined' && isUnknownAppRoute(window.location.pathname)
      ? window.location.pathname
      : null
  );

  const initialRouteRef = useRef(
    typeof window !== 'undefined'
      ? parseAppRoute(
          window.location.pathname,
          window.location.search,
          window.location.hash
        )
      : {
          viewMode: null,
          language: null,
          projectId: null,
          productId: null,
          blogSlug: null,
          isExplicitRoute: false,
        }
  );
  const appliedDefaultsRef = useRef(false);
  const historyInitializedRef = useRef(false);
  const suppressNextPushRef = useRef(false);
  const prevDefaultsRef = useRef({
    defaultLanguage: siteSettings.defaultLanguage,
    defaultTheme: siteSettings.defaultTheme,
    defaultViewMode: siteSettings.defaultViewMode,
  });

  // Precedence on boot: visitor's explicit choice (`pv-theme`) -> cached admin
  // default -> built-in dark theme. See utils/bootPreferences.
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window === 'undefined') return 'dark';
    let read: ((key: string) => string | null) | null = null;
    try {
      read = (key) => localStorage.getItem(key);
    } catch {
      read = null;
    }
    return resolveInitialTheme(read, siteSettings.defaultTheme);
  });

  const handleToggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('pv-theme', next);
      } catch {
        // Ignore storage write errors in restricted iframes
      }
      return next;
    });
  };

  // In Simple View (2D), keep background WebGL off on small mobile screens for instant speed
  const [effects3D, setEffects3D] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : true
  );
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    () => initialRouteRef.current.projectId
  );
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  const selectedProject = selectedProjectId
    ? (data.projects.find((p) => p.id === selectedProjectId) ?? null)
    : null;

  const selectedProduct = selectedShopProductId
    ? (shopProducts.find((p) => p.id === selectedShopProductId) ?? null)
    : null;

  const activeBlogPost = selectedBlogSlug
    ? (blogPosts.find((p) => p.slug === selectedBlogSlug || p.id === selectedBlogSlug) ?? null)
    : null;

  // Boot auth listener, site settings, hardware store catalog, and initial /product/:id or /blog/:slug deep link
  useEffect(() => {
    initSiteSettingsSync();
    initShopSync();
    if (initialRouteRef.current.productId) {
      openProductModal(initialRouteRef.current.productId);
    }
    if (initialRouteRef.current.blogSlug) {
      setSelectedBlogSlug(initialRouteRef.current.blogSlug);
      void loadPublicBlogPosts();
    }
  }, [openProductModal, setSelectedBlogSlug, loadPublicBlogPosts]);

  useEffect(() => {
    if (aiChatOpen) setAiWidgetLoaded(true);
  }, [aiChatOpen]);

  // Track full page readiness (window load + minimum beat + 4.5s hard failsafe)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleLoad = () => setDocLoaded(true);
    if (document.readyState === 'complete') {
      setDocLoaded(true);
    } else {
      window.addEventListener('load', handleLoad, { once: true });
    }
    const minTimer = window.setTimeout(() => setMinBeatDone(true), 550);
    const maxTimer = window.setTimeout(() => setFailsafeDone(true), 4500);
    return () => {
      window.removeEventListener('load', handleLoad);
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
    };
  }, []);

  const viewEngineReady =
    viewMode === '3D' && webglSupported ? bootComplete : true;
  const storeCatalogReady = viewMode === 'STORE' ? productsLoaded : true;
  const rawAppReady =
    settingsLoaded &&
    viewChunkReady &&
    docLoaded &&
    viewEngineReady &&
    storeCatalogReady;
  const readySignal = failsafeDone || (rawAppReady && minBeatDone);

  useEffect(() => {
    if (!readySignal || initialLoadComplete) return;
    const timer = window.setTimeout(() => {
      setInitialLoadComplete(true);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [readySignal, initialLoadComplete]);

  let computedProgress = 18;
  if (settingsLoaded) computedProgress += 20;
  if (viewChunkReady) computedProgress += 22;
  if (docLoaded) computedProgress += 15;
  if (viewMode === '3D' && webglSupported) {
    computedProgress += Math.round(
      (Math.min(100, Math.max(0, bootProgress)) / 100) * 25
    );
  } else if (viewMode === 'STORE') {
    computedProgress += productsLoaded ? 25 : 10;
  } else {
    computedProgress += 25;
  }
  const loadingProgress =
    readySignal || initialLoadComplete ? 100 : Math.min(96, computedProgress);

  // Listen for browser Back/Forward (`popstate`) to keep History API routing in sync
  useEffect(() => {
    const onPopState = () => {
      if (isUnknownAppRoute(window.location.pathname)) {
        const route = parseAppRoute(
          window.location.pathname,
          window.location.search,
          window.location.hash
        );
        if (route.language && route.language !== useSpaceStore.getState().language) {
          setLanguage(route.language, false);
        }
        setSelectedProjectId(null);
        setSelectedBlogSlug(null);
        if (useShopStore.getState().selectedProductId) {
          closeProductModal();
        }
        setNotFoundPath(window.location.pathname);
        return;
      }
      setNotFoundPath(null);
      const route = parseAppRoute(
        window.location.pathname,
        window.location.search,
        window.location.hash
      );
      suppressNextPushRef.current = true;
      if (route.language && route.language !== useSpaceStore.getState().language) {
        setLanguage(route.language, false);
      }
      if (route.productId) {
        if (useSpaceStore.getState().viewMode !== 'STORE') {
          setViewMode('STORE', false);
        }
        openProductModal(route.productId);
        setSelectedProjectId(null);
        return;
      }
      if (useShopStore.getState().selectedProductId) {
        closeProductModal();
      }
      if (route.projectId) {
        setSelectedProjectId(route.projectId);
        if (route.viewMode) {
          setViewMode(route.viewMode, false);
        }
        return;
      }
      setSelectedProjectId(null);
      if (route.viewMode === 'BLOG') {
        setSelectedBlogSlug(route.blogSlug);
        setViewMode('BLOG', false);
        return;
      }
      setSelectedBlogSlug(null);
      if (route.viewMode) {
        const targetMode =
          route.viewMode === '3D' && !useSpaceStore.getState().webglSupported
            ? '2D'
            : route.viewMode;
        setViewMode(targetMode, false);
      } else {
        const fallback = useSpaceStore.getState().webglSupported ? '3D' : '2D';
        setViewMode(fallback, false);
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [closeProductModal, openProductModal, setLanguage, setSelectedBlogSlug, setViewMode]);

  // Push / replace clean browser URLs whenever viewMode, language, project, product, or blog post changes
  useEffect(() => {
    if (typeof window === 'undefined' || notFoundPath) return;
    const nextUrl = buildAppUrl({
      viewMode,
      language,
      projectId: selectedProjectId,
      productId: selectedShopProductId,
      blogSlug: viewMode === 'BLOG' ? selectedBlogSlug : null,
      hash: window.location.hash,
    });
    const currentUrl = `${window.location.pathname}${window.location.hash}`;
    if (nextUrl === currentUrl) {
      historyInitializedRef.current = true;
      suppressNextPushRef.current = false;
      return;
    }
    try {
      if (!historyInitializedRef.current || suppressNextPushRef.current) {
        window.history.replaceState(null, '', nextUrl);
      } else {
        window.history.pushState(null, '', nextUrl);
      }
    } catch {
      // Ignore History API restrictions in sandboxed origins
    }
    historyInitializedRef.current = true;
    suppressNextPushRef.current = false;
  }, [notFoundPath, viewMode, language, selectedProjectId, selectedShopProductId, selectedBlogSlug]);

  // Apply admin-configured defaults ONLY for visitors without explicit local or URL overrides,
  // and live-apply whenever an admin updates defaultLanguage / defaultTheme / defaultViewMode!
  useEffect(() => {
    if (!settingsLoaded) {
      return;
    }

    const prev = prevDefaultsRef.current;
    const isFirstSync = !appliedDefaultsRef.current;
    appliedDefaultsRef.current = true;
    prevDefaultsRef.current = {
      defaultLanguage: siteSettings.defaultLanguage,
      defaultTheme: siteSettings.defaultTheme,
      defaultViewMode: siteSettings.defaultViewMode,
    };

    try {
      if (isFirstSync) {
        if (hasRemoteOverrides) {
          const hasExplicitLang =
            Boolean(initialRouteRef.current.language) ||
            Boolean(localStorage.getItem('pv-lang'));
          if (!hasExplicitLang) {
            setLanguage(siteSettings.defaultLanguage, false);
          }

          const hasExplicitTheme = Boolean(localStorage.getItem('pv-theme'));
          if (!hasExplicitTheme) {
            setTheme(siteSettings.defaultTheme);
          }

          if (!siteSettings.hudDefaultPanelOpen) {
            setPanelOpen(false);
          }

          setShopCurrency(siteSettings.shopDefaultCurrency);

          const hasExplicitView =
            initialRouteRef.current.isExplicitRoute ||
            Boolean(localStorage.getItem('pv-view'));
          if (!hasExplicitView) {
            const curView = useSpaceStore.getState().viewMode;
            if (curView !== 'STORE' && curView !== 'BLOG') {
              const targetMode =
                siteSettings.defaultViewMode === 'classic' ? '2D' : '3D';
              if (targetMode === '3D' && !webglSupported) {
                setViewMode('2D', false);
              } else if (curView !== targetMode) {
                setViewMode(targetMode, false);
              }
            }
          }
        }
        return;
      }

      // Live update when admin saves or resets default settings during the session
      if (prev.defaultLanguage !== siteSettings.defaultLanguage) {
        localStorage.removeItem('pv-lang');
        setLanguage(siteSettings.defaultLanguage, false);
      }
      if (prev.defaultTheme !== siteSettings.defaultTheme) {
        localStorage.removeItem('pv-theme');
        setTheme(siteSettings.defaultTheme);
      }
      if (prev.defaultViewMode !== siteSettings.defaultViewMode) {
        localStorage.removeItem('pv-view');
        const curView = useSpaceStore.getState().viewMode;
        if (curView !== 'STORE' && curView !== 'BLOG') {
          const targetMode =
            siteSettings.defaultViewMode === 'classic' ? '2D' : '3D';
          if (targetMode === '3D' && !webglSupported) {
            setViewMode('2D', false);
          } else {
            setViewMode(targetMode, false);
          }
        }
      }
    } catch {
      // Ignore storage read/write issues in restricted iframes
    }
  }, [
    settingsLoaded,
    hasRemoteOverrides,
    siteSettings.defaultLanguage,
    siteSettings.defaultTheme,
    siteSettings.defaultViewMode,
    siteSettings.hudDefaultPanelOpen,
    siteSettings.shopDefaultCurrency,
    webglSupported,
    setLanguage,
    setPanelOpen,
    setShopCurrency,
    setViewMode,
  ]);

  // Guard Standalone Storefront view if admin disables showShop
  useEffect(() => {
    if (settingsLoaded && !siteSettings.showShop && viewMode === 'STORE') {
      exitStoreView();
    }
  }, [settingsLoaded, siteSettings.showShop, viewMode, exitStoreView]);

  // Enforce admin-configured currency live when currency switching is disabled
  useEffect(() => {
    if (settingsLoaded && !siteSettings.shopAllowCurrencySwitch) {
      setShopCurrency(siteSettings.shopDefaultCurrency);
    }
  }, [
    settingsLoaded,
    siteSettings.shopAllowCurrencySwitch,
    siteSettings.shopDefaultCurrency,
    setShopCurrency,
  ]);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = language;
    root.dir = isRtl ? 'rtl' : 'ltr';

    const baseTitle =
      (isRtl ? siteSettings.metaTitleFa : siteSettings.metaTitleEn).trim() ||
      t.documentTitle;
    const baseDescription = (
      isRtl ? siteSettings.metaDescriptionFa : siteSettings.metaDescriptionEn
    ).trim();

    let resolvedTitle = baseTitle;
    let resolvedDescription = baseDescription;

    const resolvedShopTitle =
      (isRtl ? siteSettings.shopTitleFa : siteSettings.shopTitleEn).trim() ||
      t.shop.title;
    const resolvedShopSubtitle =
      (isRtl ? siteSettings.shopSubtitleFa : siteSettings.shopSubtitleEn).trim() ||
      t.shop.subtitle;

    if (notFoundPath) {
      resolvedTitle = isRtl
        ? `۴۰۴ — صفحه پیدا نشد | ${data.profile.name}`
        : `404 — Page Not Found | ${data.profile.name}`;
      resolvedDescription = isRtl
        ? 'صفحه مورد نظر در این وب‌سایت وجود ندارد.'
        : 'The requested page could not be found on this website.';
    } else if (selectedProduct) {
      const prodTitle = isRtl ? selectedProduct.titleFa : selectedProduct.titleEn;
      const prodSub = isRtl
        ? selectedProduct.subtitleFa
        : selectedProduct.subtitleEn;
      resolvedTitle = `${prodTitle} | ${resolvedShopTitle}`;
      resolvedDescription = prodSub || baseDescription;
    } else if (selectedProject) {
      resolvedTitle = `${selectedProject.title} | ${data.profile.name}`;
      resolvedDescription = selectedProject.tagline || baseDescription;
    } else if (viewMode === 'STORE') {
      resolvedTitle = `${resolvedShopTitle} | ${data.profile.name}`;
      resolvedDescription = resolvedShopSubtitle || baseDescription;
    } else if (viewMode === 'BLOG') {
      const blogLabel = isRtl ? 'وبلاگ و گپ‌وگفت' : 'Blog & Journal';
      if (activeBlogPost) {
        const postTitle = isRtl
          ? activeBlogPost.titleFa || activeBlogPost.titleEn
          : activeBlogPost.titleEn || activeBlogPost.titleFa;
        const postExcerpt = isRtl
          ? activeBlogPost.excerptFa || activeBlogPost.excerptEn
          : activeBlogPost.excerptEn || activeBlogPost.excerptFa;
        resolvedTitle = `${postTitle} | ${blogLabel}`;
        resolvedDescription = postExcerpt || baseDescription;
      } else {
        resolvedTitle = `${blogLabel} | ${data.profile.name}`;
        resolvedDescription = isRtl
          ? 'نوشته‌ها، خبرهای تازه، موزیک‌های منتخب و گپ‌وگفت صمیمی در وبلاگ پارسا وکیلی.'
          : 'Personal notes, fresh news, favorite music, and friendly conversations on Parsa Vakili’s blog.';
      }
    }

    document.title = resolvedTitle;

    const setMeta = (attr: 'name' | 'property', key: string, content: string) => {
      if (!content) return;
      let tag = document.head.querySelector<HTMLMetaElement>(
        `meta[${attr}="${key}"]`
      );
      if (!tag) {
        tag = document.createElement('meta');
        tag.setAttribute(attr, key);
        document.head.appendChild(tag);
      }
      tag.setAttribute('content', content);
    };

    setMeta('property', 'og:title', resolvedTitle);
    setMeta('name', 'twitter:title', resolvedTitle);
    if (resolvedDescription) {
      setMeta('name', 'description', resolvedDescription);
      setMeta('property', 'og:description', resolvedDescription);
      setMeta('name', 'twitter:description', resolvedDescription);
    }

    const canonicalOrigin =
      siteSettings.website && /^https?:\/\//i.test(siteSettings.website)
        ? siteSettings.website
        : 'https://parsavakili.ir';
    const canonicalUrl = buildCanonicalUrl(canonicalOrigin, {
      viewMode,
      language,
      projectId: selectedProjectId,
      productId: selectedShopProductId,
      blogSlug: viewMode === 'BLOG' ? selectedBlogSlug : null,
    });
    setMeta('property', 'og:url', canonicalUrl);
    let canonicalLink = document.head.querySelector<HTMLLinkElement>(
      'link[rel="canonical"]'
    );
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', canonicalUrl);

    // Reciprocal EN / FA / x-default hreflang alternate links
    const alternates = buildAlternateHreflangUrls(canonicalOrigin, {
      viewMode,
      language,
      projectId: selectedProjectId,
      productId: selectedShopProductId,
      blogSlug: viewMode === 'BLOG' ? selectedBlogSlug : null,
    });
    for (const alt of alternates) {
      let altLink = document.head.querySelector<HTMLLinkElement>(
        `link[rel="alternate"][hreflang="${alt.hreflang}"]`
      );
      if (!altLink) {
        altLink = document.createElement('link');
        altLink.setAttribute('rel', 'alternate');
        altLink.setAttribute('hreflang', alt.hreflang);
        document.head.appendChild(altLink);
      }
      altLink.setAttribute('href', alt.href);
    }

    // Dynamic Schema.org JSON-LD matching visible route content
    const jsonLdPayload = buildRouteJsonLd({
      origin: canonicalOrigin,
      canonicalUrl,
      language,
      viewMode,
      siteName: data.profile.name,
      description: resolvedDescription || t.documentTitle,
      product: selectedProduct
        ? {
            id: selectedProduct.id,
            sku: selectedProduct.sku,
            title: isRtl ? selectedProduct.titleFa : selectedProduct.titleEn,
            subtitle: isRtl
              ? selectedProduct.subtitleFa
              : selectedProduct.subtitleEn,
            imageUrl: selectedProduct.imageUrl,
            priceToman: selectedProduct.priceToman,
            priceUsd: selectedProduct.priceUsd,
            currency: useShopStore.getState().currency,
            stockCount: selectedProduct.stockCount,
          }
        : null,
      project: selectedProject
        ? {
            id: selectedProject.id,
            title: selectedProject.title,
            summary: selectedProject.tagline,
            organization: selectedProject.organization,
            imageUrl: selectedProject.images?.[0]?.src,
          }
        : null,
    });
    let routeJsonLd = document.head.querySelector<HTMLScriptElement>(
      'script#pv-route-jsonld[type="application/ld+json"]'
    );
    if (!routeJsonLd) {
      routeJsonLd = document.createElement('script');
      routeJsonLd.id = 'pv-route-jsonld';
      routeJsonLd.type = 'application/ld+json';
      document.head.appendChild(routeJsonLd);
    }
    routeJsonLd.textContent = JSON.stringify(jsonLdPayload);

    const keywords = (
      isRtl ? siteSettings.metaKeywordsFa : siteSettings.metaKeywordsEn
    ).trim();
    if (keywords) {
      setMeta('name', 'keywords', keywords);
    }
    if (siteSettings.ogImageUrl.trim()) {
      setMeta('property', 'og:image', siteSettings.ogImageUrl.trim());
      setMeta('name', 'twitter:image', siteSettings.ogImageUrl.trim());
    }
    setMeta(
      'name',
      'robots',
      notFoundPath || siteSettings.robotsNoIndex
        ? 'noindex, nofollow'
        : 'index, follow'
    );

    applySiteAppearanceToRoot(root, siteSettings);
  }, [
    language,
    isRtl,
    t.documentTitle,
    t.shop.title,
    t.shop.subtitle,
    data.profile.name,
    notFoundPath,
    activeBlogPost,
    viewMode,
    selectedProject,
    selectedProjectId,
    selectedProduct,
    selectedShopProductId,
    selectedBlogSlug,
    siteSettings.accentColor,
    siteSettings.secondaryAccentColor,
    siteSettings.surfacePreset,
    siteSettings.fontPresetFa,
    siteSettings.fontPresetEn,
    siteSettings.fontScale,
    siteSettings.borderRadiusStyle,
    siteSettings.glassBlurStrength,
    siteSettings.enableLiquidButtonWave,
    siteSettings.liquidWaveIntensity,
    siteSettings.website,
    siteSettings.metaTitleEn,
    siteSettings.metaTitleFa,
    siteSettings.metaDescriptionEn,
    siteSettings.metaDescriptionFa,
    siteSettings.metaKeywordsEn,
    siteSettings.metaKeywordsFa,
    siteSettings.ogImageUrl,
    siteSettings.robotsNoIndex,
    siteSettings.shopTitleEn,
    siteSettings.shopTitleFa,
    siteSettings.shopSubtitleEn,
    siteSettings.shopSubtitleFa,
  ]);

  useEffect(() => {
    const root = document.documentElement;
    if (viewMode === '3D' || theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme, viewMode]);

  useBodyScrollLock(viewMode === '3D');

  useEffect(() => {
    if ((viewMode === 'STORE' || viewMode === 'BLOG') && typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, [viewMode]);

  const handleSelectProject = (project: ProjectItem) => {
    setSelectedProjectId(project.id);
  };

  const openLightbox = (images: ImageAsset[], index = 0) => {
    setLightbox({ images, index });
  };

  const handleCloseProjectModal = () => {
    setSelectedProjectId(null);
    if (useSpaceStore.getState().inspectionTarget?.kind === 'project') {
      setInspectionTarget(null);
    }
  };

  const showMaintenanceGate =
    settingsLoaded && siteSettings.maintenanceMode && !isAdmin;

  return (
    <>
      <LiquidButtonWaveController />
      <ScrollLiquidController />
      <OfflineIndicator />
      {siteSettings.showLoadingScreen && (
        <AppLoadingScreen
          visible={!initialLoadComplete}
          progress={loadingProgress}
          isFa={isRtl}
          theme={theme}
          viewMode={viewMode}
        />
      )}

      {siteSettings.maintenanceMode && isAdmin && (
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          className="fixed bottom-3 start-3 z-[95] flex items-center gap-2 rounded-full border border-amber-400/50 bg-amber-950/90 px-3.5 py-1.5 text-[11px] font-semibold text-amber-200 shadow-lg backdrop-blur-md"
        >
          <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
          <span>
            {isRtl
              ? 'حالت نگهداری فعال است (فقط برای مدیر نمایش داده می‌شود)'
              : 'Maintenance mode active (visible only to signed-in admin)'}
          </span>
          <button
            type="button"
            onClick={openAdminModal}
            className="rounded-full border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-amber-100 hover:bg-amber-400/25"
          >
            {isRtl ? 'پنل مدیریت' : 'Admin'}
          </button>
        </div>
      )}

      {showMaintenanceGate ? (
        <main
          dir={isRtl ? 'rtl' : 'ltr'}
          data-testid="maintenance-screen"
          className="pv-surface-canvas flex min-h-dvh flex-col items-center justify-center px-6 py-16 text-center text-slate-900 dark:text-slate-100"
        >
          <div className="lg-card-2d max-w-lg rounded-3xl p-8 sm:p-10">
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
              {isRtl ? 'به‌روزرسانی سیستم' : 'System Maintenance'}
            </span>
            <h1 className="typo-display mt-5 text-3xl font-extrabold text-slate-950 dark:text-white">
              {(isRtl
                ? siteSettings.maintenanceTitleFa
                : siteSettings.maintenanceTitleEn) ||
                (isRtl ? 'در حال به‌روزرسانی سایت' : 'Scheduled Maintenance')}
            </h1>
            <p className="mt-4 text-sm leading-7 text-slate-600 dark:text-slate-300">
              {(isRtl
                ? siteSettings.maintenanceMessageFa
                : siteSettings.maintenanceMessageEn) ||
                (isRtl
                  ? 'در حال اعمال تغییرات فنی هستیم. لطفاً کمی بعد سر بزنید.'
                  : 'We are currently updating the site. Please check back shortly.')}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              {siteSettings.showEmail && siteSettings.email && (
                <a
                  href={`mailto:${siteSettings.email}`}
                  className="lg-btn--adaptive inline-flex h-10 items-center rounded-full px-4 text-xs font-semibold"
                >
                  {siteSettings.email}
                </a>
              )}
              <button
                type="button"
                onClick={openAdminModal}
                data-testid="maintenance-admin-btn"
                className="inline-flex h-10 items-center rounded-full border border-cyan-500/45 bg-cyan-500/15 px-4 text-xs font-semibold text-cyan-700 transition-colors hover:bg-cyan-500/25 dark:text-cyan-300"
              >
                {isRtl ? 'ورود مدیر سایت' : 'Admin Sign-In'}
              </button>
            </div>
          </div>
          <ViewReadyBeacon onReady={markViewReady} />
        </main>
      ) : notFoundPath ? (
        <Suspense
          fallback={
            <SuspenseLoadingView
              label={isRtl ? 'در حال بارگذاری...' : 'Loading...'}
              theme={theme}
            />
          }
        >
          <LazyNotFoundView
            requestedPath={notFoundPath}
            theme={theme}
            onToggleTheme={handleToggleTheme}
            onGoHome={() => {
              setNotFoundPath(null);
              setViewMode(webglSupported ? '3D' : '2D', false);
            }}
            onGoStore={() => {
              setNotFoundPath(null);
              setViewMode('STORE', false);
            }}
            onGoBlog={() => {
              setNotFoundPath(null);
              setSelectedBlogSlug(null);
              setViewMode('BLOG', false);
            }}
          />
          <ViewReadyBeacon onReady={markViewReady} />
        </Suspense>
      ) : viewMode === '3D' ? (
        <>
          <a href="#main-content" className="skip-to-content">
            {isRtl ? 'پرش به نمای اصلی' : 'Skip to main 3D view'}
          </a>
          <main id="main-content" tabIndex={-1} className="relative h-dvh w-full overflow-hidden bg-[#02040a] text-slate-100 focus:outline-none">
          <SpaceViewportBoundary onFallbackTo2D={() => setViewMode('2D')}>
            <Suspense
              fallback={
                <div
                  aria-hidden="true"
                  className="fixed inset-0 z-0 bg-gradient-to-b from-[#02040a] via-[#070e21] to-[#02040a]"
                />
              }
            >
              <LazySpaceViewport />
              <ViewReadyBeacon onReady={markViewReady} />
            </Suspense>
          </SpaceViewportBoundary>
          <Suspense fallback={null}>
            {siteSettings.showTargetingReticle && <LazyTargetingReticle />}
            <LazySpaceHud
              onSelectProject={handleSelectProject}
              onOpenLightbox={openLightbox}
            />
          </Suspense>
          </main>
        </>
      ) : viewMode === 'STORE' ? (
        <Suspense
          fallback={
            <SuspenseLoadingView
              label={t.shop.loadingStoreTitle}
              theme={theme}
            />
          }
        >
          <LazyStandaloneStoreView
            theme={theme}
            onToggleTheme={handleToggleTheme}
            onOpenLightbox={openLightbox}
          />
          <ViewReadyBeacon onReady={markViewReady} />
        </Suspense>
      ) : viewMode === 'BLOG' ? (
        <Suspense
          fallback={
            <SuspenseLoadingView
              label={isRtl ? 'در حال بارگذاری وبلاگ...' : 'Loading Blog...'}
              theme={theme}
            />
          }
        >
          <LazyStandaloneBlogView
            theme={theme}
            onToggleTheme={handleToggleTheme}
          />
          <ViewReadyBeacon onReady={markViewReady} />
        </Suspense>
      ) : (
        <Suspense
          fallback={
            <SuspenseLoadingView label={t.loadingSimpleView} theme={theme} />
          }
        >
          <LazyPortfolio2DView
            theme={theme}
            onToggleTheme={handleToggleTheme}
            effects3D={effects3D}
            onToggle3D={() => setEffects3D((prev) => !prev)}
            onLaunchSpace3D={
              webglSupported ? () => setViewMode('3D') : undefined
            }
            onSelectProject={handleSelectProject}
            onOpenLightbox={openLightbox}
          />
          <ViewReadyBeacon onReady={markViewReady} />
        </Suspense>
      )}

      {selectedProject && (
        <Suspense fallback={null}>
          <LazyProjectDetailModal
            project={selectedProject}
            onClose={handleCloseProjectModal}
            onOpenLightbox={openLightbox}
          />
        </Suspense>
      )}

      {lightbox && (
        <Suspense fallback={null}>
          <LazyLightboxModal
            images={lightbox.images}
            initialIndex={lightbox.index}
            onClose={() => setLightbox(null)}
          />
        </Suspense>
      )}

      {adminModalOpen && (
        <Suspense fallback={null}>
          <LazyAdminPanelModal />
        </Suspense>
      )}

      {selectedShopProductId && (
        <Suspense fallback={null}>
          <LazyProductDetailModal onOpenLightbox={openLightbox} />
        </Suspense>
      )}

      {drawerOpen && (
        <Suspense fallback={null}>
          <LazyCartCheckoutDrawer />
        </Suspense>
      )}

      {paymentPortalOpen && (
        <Suspense fallback={null}>
          <LazyCardPaymentPortalModal />
        </Suspense>
      )}

      {invoiceModalOpen && (
        <Suspense fallback={null}>
          <LazyOfficialInvoiceModal />
        </Suspense>
      )}

      <AiAssistantLauncher />
      {(aiChatOpen || aiWidgetLoaded) && (
        <Suspense fallback={null}>
          <LazyAiAssistantWidget hideLauncher />
        </Suspense>
      )}
    </>
  );
}

export default App;
