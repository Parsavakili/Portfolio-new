import React, { Suspense, useEffect, useRef, useState } from 'react';
import type { ImageAsset, ProjectItem } from './data/portfolio';
import { usePortfolioI18n } from './i18n/translations';
import { useSpaceStore } from './store/useSpaceStore';
import {
  initSiteSettingsSync,
  useSiteSettingsStore,
} from './store/useSiteSettingsStore';
import { initShopSync, useShopStore } from './store/useShopStore';
import { SpaceHud } from './components/SpaceHud';
import { TargetingReticle } from './components/TargetingReticle';
import { TelemetryPreloader } from './components/TelemetryPreloader';
import { lazyWithRetry } from './utils/lazyWithRetry';

// Resilient lazy imports with automatic retries so transient network hiccups never crash the app
const LazySpaceViewport = lazyWithRetry(() =>
  import('./components/SpaceViewport').then((m) => ({ default: m.SpaceViewport }))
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

export function App() {
  const viewMode = useSpaceStore((s) => s.viewMode);
  const setViewMode = useSpaceStore((s) => s.setViewMode);
  const setLanguage = useSpaceStore((s) => s.setLanguage);
  const webglSupported = useSpaceStore((s) => s.webglSupported);
  const setInspectionTarget = useSpaceStore((s) => s.setInspectionTarget);
  const adminModalOpen = useSiteSettingsStore((s) => s.adminModalOpen);
  const settingsLoaded = useSiteSettingsStore((s) => s.settingsLoaded);
  const hasRemoteOverrides = useSiteSettingsStore((s) => s.hasRemoteOverrides);
  const siteSettings = useSiteSettingsStore((s) => s.settings);
  const selectedShopProductId = useShopStore((s) => s.selectedProductId);
  const drawerOpen = useShopStore((s) => s.drawerOpen);
  const paymentPortalOpen = useShopStore((s) => s.paymentPortalOpen);
  const invoiceModalOpen = useShopStore((s) => s.invoiceModalOpen);
  const { language, isRtl, t, data } = usePortfolioI18n();

  const appliedDefaultsRef = useRef(false);

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window === 'undefined') return 'dark';
    try {
      return localStorage.getItem('pv-theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  // In Simple View (2D), keep background WebGL off on small mobile screens for instant speed
  const [effects3D, setEffects3D] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : true
  );
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  const selectedProject = selectedProjectId
    ? (data.projects.find((p) => p.id === selectedProjectId) ?? null)
    : null;

  // Boot auth listener, site settings, and hardware store catalog once
  useEffect(() => {
    initSiteSettingsSync();
    initShopSync();
  }, []);

  // Apply admin-configured defaults once for visitors without local overrides
  useEffect(() => {
    if (!settingsLoaded || !hasRemoteOverrides || appliedDefaultsRef.current) {
      return;
    }
    appliedDefaultsRef.current = true;
    try {
      if (!localStorage.getItem('pv-lang')) {
        setLanguage(siteSettings.defaultLanguage);
      }
      if (!localStorage.getItem('pv-theme')) {
        setTheme(siteSettings.defaultTheme);
      }
      if (
        siteSettings.defaultViewMode === 'classic' &&
        useSpaceStore.getState().viewMode === '3D'
      ) {
        setViewMode('2D');
      }
    } catch {
      // Ignore storage read issues in restricted iframes
    }
  }, [
    settingsLoaded,
    hasRemoteOverrides,
    siteSettings.defaultLanguage,
    siteSettings.defaultTheme,
    siteSettings.defaultViewMode,
    setLanguage,
    setViewMode,
  ]);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = language;
    root.dir = isRtl ? 'rtl' : 'ltr';
    document.title = t.documentTitle;
    root.style.setProperty('--accent-primary', siteSettings.accentColor || '#00E5FF');
  }, [language, isRtl, t.documentTitle, siteSettings.accentColor]);

  useEffect(() => {
    const root = document.documentElement;
    if (viewMode === '3D' || theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('pv-theme', theme);
    } catch {
      // Ignore storage write errors in restricted iframes
    }
  }, [theme, viewMode]);

  useEffect(() => {
    if (viewMode === '3D') {
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = '';
      };
    }
    document.body.style.overflow = '';
    return undefined;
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
      {viewMode === '3D' ? (
        <div className="relative h-screen w-screen overflow-hidden bg-[#02040a] text-slate-100">
          <TelemetryPreloader />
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
            </Suspense>
          </SpaceViewportBoundary>
          <TargetingReticle />
          <SpaceHud
            onSelectProject={handleSelectProject}
            onOpenLightbox={openLightbox}
          />
        </div>
      ) : viewMode === 'STORE' ? (
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center bg-[#0A0E17] font-mono text-xs text-emerald-300">
              {t.shop.loadingStoreTitle}
            </div>
          }
        >
          <LazyStandaloneStoreView
            theme={theme}
            onToggleTheme={() =>
              setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
            }
            onOpenLightbox={openLightbox}
          />
        </Suspense>
      ) : (
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center bg-[#0A0E17] font-mono text-xs text-cyan-300">
              {t.loadingSimpleView}
            </div>
          }
        >
          <LazyPortfolio2DView
            theme={theme}
            onToggleTheme={() =>
              setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
            }
            effects3D={effects3D}
            onToggle3D={() => setEffects3D((prev) => !prev)}
            onLaunchSpace3D={
              webglSupported ? () => setViewMode('3D') : undefined
            }
            onSelectProject={handleSelectProject}
            onOpenLightbox={openLightbox}
          />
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
