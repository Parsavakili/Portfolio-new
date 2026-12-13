import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { ImageAsset, ProjectItem } from './data/portfolio';
import { usePortfolioI18n } from './i18n/translations';
import { useSpaceStore } from './store/useSpaceStore';
import {
  initSiteSettingsSync,
  useSiteSettingsStore,
} from './store/useSiteSettingsStore';
import { initShopSync, useShopStore } from './store/useShopStore';
import {
  AppLoadingScreen,
  SuspenseLoadingView,
} from './components/AppLoadingScreen';
import { lazyWithRetry } from './utils/lazyWithRetry';
import { resolveInitialTheme } from './utils/bootPreferences';
import {
  buildAppUrl,
  buildCanonicalUrl,
  parseAppRoute,
} from './utils/routing';
import { useBodyScrollLock } from './utils/scrollLock';
import { LiquidButtonWaveController } from './components/LiquidButtonWaveController';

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
const LazyCardPaymentPortalModal = lazyWithRetry(() =>
  import('./components/CardPaymentPortalModal').then((m) => ({
    default: m.CardPaymentPortalModal,
  }))
);
const LazyOfficialInvoiceModal = lazyWithRetry(() =>
  import('./components/OfficialInvoiceModal').then((m) => ({
    default: m.OfficialInvoiceModal,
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

function hexToRgbChannels(hex: string): string {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex.trim())
    ? hex.trim().slice(1)
    : '00E5FF';
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `${r} ${g} ${b}`;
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
  const adminModalOpen = useSiteSettingsStore((s) => s.adminModalOpen);
  const settingsLoaded = useSiteSettingsStore((s) => s.settingsLoaded);
  const hasRemoteOverrides = useSiteSettingsStore((s) => s.hasRemoteOverrides);
  const siteSettings = useSiteSettingsStore((s) => s.settings);
  const selectedShopProductId = useShopStore((s) => s.selectedProductId);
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

  const markViewReady = useCallback(() => {
    setViewChunkReady(true);
  }, []);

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

  // Boot auth listener, site settings, hardware store catalog, and initial /product/:id deep link
  useEffect(() => {
    initSiteSettingsSync();
    initShopSync();
    if (initialRouteRef.current.productId) {
      openProductModal(initialRouteRef.current.productId);
    }
  }, [openProductModal]);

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
  }, [closeProductModal, openProductModal, setLanguage, setViewMode]);

  // Push / replace clean browser URLs whenever viewMode, language, project, or product changes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nextUrl = buildAppUrl({
      viewMode,
      language,
      projectId: selectedProjectId,
      productId: selectedShopProductId,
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
  }, [viewMode, language, selectedProjectId, selectedShopProductId]);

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

          const hasExplicitView =
            initialRouteRef.current.isExplicitRoute ||
            Boolean(localStorage.getItem('pv-view'));
          if (!hasExplicitView) {
            const curView = useSpaceStore.getState().viewMode;
            if (curView !== 'STORE') {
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
        if (curView !== 'STORE') {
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
    webglSupported,
    setLanguage,
    setViewMode,
  ]);

  // Guard Standalone Storefront view if admin disables showShop
  useEffect(() => {
    if (settingsLoaded && !siteSettings.showShop && viewMode === 'STORE') {
      exitStoreView();
    }
  }, [settingsLoaded, siteSettings.showShop, viewMode, exitStoreView]);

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

    if (selectedProduct) {
      const prodTitle = isRtl ? selectedProduct.titleFa : selectedProduct.titleEn;
      const prodSub = isRtl
        ? selectedProduct.subtitleFa
        : selectedProduct.subtitleEn;
      resolvedTitle = `${prodTitle} | ${t.shop.title}`;
      resolvedDescription = prodSub || baseDescription;
    } else if (selectedProject) {
      resolvedTitle = `${selectedProject.title} | ${data.profile.name}`;
      resolvedDescription = selectedProject.tagline || baseDescription;
    } else if (viewMode === 'STORE') {
      resolvedTitle = `${t.shop.title} | ${data.profile.name}`;
      resolvedDescription = t.shop.subtitle || baseDescription;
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

    const accentHex = siteSettings.accentColor || '#00E5FF';
    root.style.setProperty('--accent-primary', accentHex);
    root.style.setProperty('--accent-rgb', hexToRgbChannels(accentHex));
  }, [
    language,
    isRtl,
    t.documentTitle,
    t.shop.title,
    t.shop.subtitle,
    data.profile.name,
    viewMode,
    selectedProject,
    selectedProjectId,
    selectedProduct,
    selectedShopProductId,
    siteSettings.accentColor,
    siteSettings.website,
    siteSettings.metaTitleEn,
    siteSettings.metaTitleFa,
    siteSettings.metaDescriptionEn,
    siteSettings.metaDescriptionFa,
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
    if (viewMode === 'STORE' && typeof window !== 'undefined') {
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

  return (
    <>
      <LiquidButtonWaveController />
      <AppLoadingScreen
        visible={!initialLoadComplete}
        progress={loadingProgress}
        isFa={isRtl}
        theme={theme}
        viewMode={viewMode}
      />

      {viewMode === '3D' ? (
        <div className="relative h-dvh w-full overflow-hidden bg-[#02040a] text-slate-100">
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
            <LazyTargetingReticle />
            <LazySpaceHud
              onSelectProject={handleSelectProject}
              onOpenLightbox={openLightbox}
            />
          </Suspense>
        </div>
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
    </>
  );
}

export default App;
