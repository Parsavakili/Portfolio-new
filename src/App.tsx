import { lazy, Suspense, useEffect, useState } from 'react';
import type { ImageAsset, ProjectItem } from './data/portfolio';
import { useSpaceStore } from './store/useSpaceStore';
import { SpaceHud } from './components/SpaceHud';
import { TargetingReticle } from './components/TargetingReticle';
import { TelemetryPreloader } from './components/TelemetryPreloader';

// Lazy-load Three.js 3D viewport, 2D view, and modals so initial HTML + HUD paint immediately
const LazySpaceViewport = lazy(() =>
  import('./components/SpaceViewport').then((m) => ({ default: m.SpaceViewport }))
);
const LazyPortfolio2DView = lazy(() =>
  import('./components/Portfolio2DView').then((m) => ({
    default: m.Portfolio2DView,
  }))
);
const LazyProjectDetailModal = lazy(() =>
  import('./components/ProjectDetailModal').then((m) => ({
    default: m.ProjectDetailModal,
  }))
);
const LazyLightboxModal = lazy(() =>
  import('./components/LightboxModal').then((m) => ({
    default: m.LightboxModal,
  }))
);

interface LightboxState {
  images: ImageAsset[];
  index: number;
}

export function App() {
  const viewMode = useSpaceStore((s) => s.viewMode);
  const setViewMode = useSpaceStore((s) => s.setViewMode);
  const webglSupported = useSpaceStore((s) => s.webglSupported);
  const setInspectionTarget = useSpaceStore((s) => s.setInspectionTarget);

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
  const [selectedProject, setSelectedProject] = useState<ProjectItem | null>(null);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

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

  const openLightbox = (images: ImageAsset[], index = 0) => {
    setLightbox({ images, index });
  };

  const handleCloseProjectModal = () => {
    setSelectedProject(null);
    if (useSpaceStore.getState().inspectionTarget?.kind === 'project') {
      setInspectionTarget(null);
    }
  };

  return (
    <>
      {viewMode === '3D' ? (
        <div className="relative h-screen w-screen overflow-hidden bg-[#02040a] text-slate-100">
          <TelemetryPreloader />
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
          <TargetingReticle />
          <SpaceHud
            onSelectProject={setSelectedProject}
            onOpenLightbox={openLightbox}
          />
        </div>
      ) : (
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center bg-[#0A0E17] font-mono text-xs text-cyan-300">
              Loading Simple View...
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
            onSelectProject={setSelectedProject}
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
    </>
  );
}

export default App;
