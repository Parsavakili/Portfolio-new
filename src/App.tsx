import { lazy, Suspense, useEffect, useState } from 'react';
import type { ImageAsset, ProjectItem } from './data/portfolio';
import { useSpaceStore } from './store/useSpaceStore';
import { SpaceHud } from './components/SpaceHud';
import { TargetingReticle } from './components/TargetingReticle';
import { TelemetryPreloader } from './components/TelemetryPreloader';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { ProjectsSection } from './components/ProjectsSection';
import { ExperienceSection } from './components/ExperienceSection';
import { WorkshopsSection } from './components/WorkshopsSection';
import { EducationSkillsSection } from './components/EducationSkillsSection';
import { CertificationsSection } from './components/CertificationsSection';
import { TestimonialSection } from './components/TestimonialSection';
import { ContactSection } from './components/ContactSection';
import { Footer } from './components/Footer';
import { ProjectDetailModal } from './components/ProjectDetailModal';
import { LightboxModal } from './components/LightboxModal';
import { ScrollCircuitRail } from './components/ScrollCircuitRail';

// Lazy-load Three.js WebGL viewports so initial HTML + UI paint instantaneously on mobile & desktop
const LazySpaceViewport = lazy(() =>
  import('./components/SpaceViewport').then((m) => ({ default: m.SpaceViewport }))
);
const LazyElectronicsScene3D = lazy(() =>
  import('./components/ElectronicsScene3D').then((m) => ({
    default: m.ElectronicsScene3D,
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

  useEffect(() => {
    if (viewMode !== '2D') return;
    const elements = document.querySelectorAll<HTMLElement>('.reveal-section');
    if (typeof IntersectionObserver === 'undefined') {
      elements.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.06, rootMargin: '0px 0px -20px 0px' }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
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
        <div className="relative min-h-screen bg-[#F8FAFC] text-slate-900 transition-colors duration-200 dark:bg-[#0A0E17] dark:text-slate-100">
          {effects3D && (
            <Suspense fallback={null}>
              <LazyElectronicsScene3D theme={theme} enabled={effects3D} />
            </Suspense>
          )}
          <ScrollCircuitRail />

          <div className="relative z-10">
            <Navbar
              theme={theme}
              onToggleTheme={() =>
                setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
              }
              effects3D={effects3D}
              onToggle3D={() => setEffects3D((prev) => !prev)}
              onLaunchSpace3D={
                webglSupported ? () => setViewMode('3D') : undefined
              }
            />

            <main>
              <Hero onOpenLightbox={openLightbox} effects3D={effects3D} />

              <div className="reveal-section">
                <ProjectsSection
                  onSelectProject={setSelectedProject}
                  onOpenLightbox={openLightbox}
                  effects3D={effects3D}
                />
              </div>

              <div className="reveal-section">
                <ExperienceSection />
              </div>

              <div className="reveal-section">
                <WorkshopsSection
                  onOpenLightbox={openLightbox}
                  effects3D={effects3D}
                />
              </div>

              <div className="reveal-section">
                <EducationSkillsSection />
              </div>

              <div className="reveal-section">
                <CertificationsSection
                  onOpenLightbox={openLightbox}
                  effects3D={effects3D}
                />
              </div>

              <div className="reveal-section">
                <TestimonialSection
                  onOpenLightbox={openLightbox}
                  effects3D={effects3D}
                />
              </div>

              <div className="reveal-section">
                <ContactSection />
              </div>
            </main>

            <Footer />
          </div>
        </div>
      )}

      <ProjectDetailModal
        project={selectedProject}
        onClose={handleCloseProjectModal}
        onOpenLightbox={openLightbox}
      />

      {lightbox && (
        <LightboxModal
          images={lightbox.images}
          initialIndex={lightbox.index}
          onClose={() => setLightbox(null)}
        />
      )}
    </>
  );
}

export default App;
