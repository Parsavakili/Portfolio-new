import React, { Suspense, useEffect, useState } from 'react';
import type { ImageAsset, ProjectItem } from '../data/portfolio';
import { usePortfolioI18n } from '../i18n/translations';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import { Navbar } from './Navbar';
import { Hero } from './Hero';
import { ProjectsSection } from './ProjectsSection';
import { ExperienceSection } from './ExperienceSection';
import { WorkshopsSection } from './WorkshopsSection';
import { EducationSkillsSection } from './EducationSkillsSection';
import { CertificationsSection } from './CertificationsSection';
import { TestimonialSection } from './TestimonialSection';
import { GuestbookSection } from './GuestbookSection';
import { GuestbookErrorBoundary } from './GuestbookModal';
import { ContactSection } from './ContactSection';
import { CustomSectionsView } from './CustomSectionsView';
import { BlogSpotlightSection } from './BlogSpotlightSection';
import { Footer } from './Footer';
import { ScrollCircuitRail } from './ScrollCircuitRail';

const LazyElectronicsScene3D = lazyWithRetry(() =>
  import('./ElectronicsScene3D').then((m) => ({
    default: m.ElectronicsScene3D,
  }))
);

class Background3DBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(): void {
    // Decorative background layer failed to load; keep the 2D portfolio running cleanly.
  }

  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

interface Portfolio2DViewProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  effects3D: boolean;
  onToggle3D: () => void;
  onLaunchSpace3D?: () => void;
  onSelectProject: (project: ProjectItem) => void;
  onOpenLightbox: (images: ImageAsset[], index?: number) => void;
}

export const Portfolio2DView: React.FC<Portfolio2DViewProps> = ({
  theme,
  onToggleTheme,
  effects3D,
  onToggle3D,
  onLaunchSpace3D,
  onSelectProject,
  onOpenLightbox,
}) => {
  const { isRtl } = usePortfolioI18n();
  const siteSettings = useSiteSettingsStore((s) => s.settings);
  // Defer decorative 3D PCB background until after initial 2D Hero paint so
  // Classic view opens immediately without waiting for the Three.js vendor chunk,
  // and restrict it to wide desktop viewports (>= 1280px) so mobile & tablet
  // typography is never obstructed by floating 3D hardware meshes.
  const [isWideDesktop, setIsWideDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(min-width: 1280px)').matches;
  });
  const [sceneReady, setSceneReady] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 1280px)');
    const handleChange = () => setIsWideDesktop(mq.matches);
    handleChange();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener(handleChange);
    return () => mq.removeListener(handleChange);
  }, []);

  useEffect(() => {
    if (!effects3D || !isWideDesktop) return;
    if (sceneReady) return;
    let cancelled = false;
    const enable = () => {
      if (!cancelled) setSceneReady(true);
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(enable, { timeout: 700 });
      return () => {
        cancelled = true;
        w.cancelIdleCallback?.(id);
      };
    }
    const timer = window.setTimeout(enable, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [effects3D, isWideDesktop, sceneReady]);

  // Scroll reveals for `.reveal-section` and `.lg-scroll-reveal` are managed
  // globally by `<ScrollLiquidController />` across every view and modal.

  const effectiveTilt3D = effects3D && isWideDesktop && siteSettings.enableCardTilt;

  // Maps a section id to whether the admin currently shows it.
  const sectionVisibility: Record<string, boolean> = {
    projects: siteSettings.showProjects,
    experience: siteSettings.showExperience,
    workshops: siteSettings.showWorkshops,
    skillsEdu: siteSettings.showSkillsEdu,
    certifications: siteSettings.showCertifications,
    testimonials: siteSettings.showTestimonials,
    customSections: siteSettings.showCustomSections,
    contact: siteSettings.showContact,
  };

  return (
    <div className="pv-surface-canvas relative min-h-dvh overflow-x-clip pcb-grid-bg text-slate-900 transition-colors duration-200 dark:text-slate-100">
      {/* Ambient optical glow orbs so Liquid Glass surfaces & refracting rims have rich gradients to bend */}
      {siteSettings.showAmbientOrbs && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        >
          <div className="absolute -top-28 start-[8%] h-[28rem] w-[28rem] rounded-full bg-cyan-500/14 blur-3xl dark:bg-cyan-500/12" />
          <div className="absolute top-[36%] -end-24 h-[26rem] w-[26rem] rounded-full bg-emerald-500/12 blur-3xl dark:bg-[#10B981]/10" />
          <div className="absolute bottom-[12%] start-[22%] h-[24rem] w-[24rem] rounded-full bg-sky-500/10 blur-3xl dark:bg-cyan-400/8" />
        </div>
      )}

      {effects3D && isWideDesktop && siteSettings.enable2dBgScene && sceneReady && (
        <Background3DBoundary>
          <Suspense fallback={null}>
            <LazyElectronicsScene3D theme={theme} enabled={effects3D && isWideDesktop} />
          </Suspense>
        </Background3DBoundary>
      )}
      {siteSettings.showScrollCircuitRail && <ScrollCircuitRail />}

      <div className="relative z-10">
        <a href="#main-content" className="skip-to-content">
          {isRtl ? 'پرش به محتوای اصلی' : 'Skip to main content'}
        </a>
        <Navbar
          theme={theme}
          onToggleTheme={onToggleTheme}
          effects3D={effects3D}
          onToggle3D={onToggle3D}
          onLaunchSpace3D={onLaunchSpace3D}
        />

        <main id="main-content" tabIndex={-1} className="focus:outline-none">
          <Hero onOpenLightbox={onOpenLightbox} effects3D={effectiveTilt3D} />

          {/* Section visibility AND ordering are both admin-controlled. */}
          {siteSettings.sectionOrder.map((sectionId) => {
            // The guestbook lives in the recommendations slot but can be shown
            // on its own, so that slot stays open if either one is enabled.
            const isTestimonialsSlot = sectionId === 'testimonials';
            if (
              isTestimonialsSlot
                ? !siteSettings.showTestimonials && !siteSettings.showGuestbook
                : !sectionVisibility[sectionId]
            ) {
              return null;
            }
            return (
              <div
                key={sectionId}
                className={`reveal-section ${
                  siteSettings.enableScrollReveal ? '' : 'is-visible'
                } ${
                  sectionId === 'projects'
                    ? ''
                    : '[content-visibility:auto] [contain-intrinsic-size:auto_620px]'
                }`}
              >
                {sectionId === 'projects' && (
                  <ProjectsSection
                    onSelectProject={onSelectProject}
                    onOpenLightbox={onOpenLightbox}
                    effects3D={effectiveTilt3D}
                  />
                )}
                {sectionId === 'experience' && (
                  <ExperienceSection onSelectProject={onSelectProject} />
                )}
                {sectionId === 'workshops' && (
                  <WorkshopsSection
                    onOpenLightbox={onOpenLightbox}
                    effects3D={effectiveTilt3D}
                  />
                )}
                {sectionId === 'skillsEdu' && <EducationSkillsSection />}
                {sectionId === 'certifications' && (
                  <CertificationsSection
                    onOpenLightbox={onOpenLightbox}
                    effects3D={effectiveTilt3D}
                  />
                )}
                {sectionId === 'testimonials' && (
                  <>
                    {siteSettings.showTestimonials && (
                      <TestimonialSection
                        onOpenLightbox={onOpenLightbox}
                        effects3D={effectiveTilt3D}
                      />
                    )}
                    {siteSettings.showGuestbook && (
                      <GuestbookErrorBoundary isFa={isRtl}>
                        <GuestbookSection />
                      </GuestbookErrorBoundary>
                    )}
                  </>
                )}
                {sectionId === 'customSections' && (
                  <CustomSectionsView onOpenLightbox={onOpenLightbox} />
                )}
                {sectionId === 'contact' && (
                  <>
                    <BlogSpotlightSection />
                    <ContactSection />
                  </>
                )}
              </div>
            );
          })}
          {!siteSettings.showContact && (
            <div
              className={`reveal-section ${
                siteSettings.enableScrollReveal ? '' : 'is-visible'
              }`}
            >
              <BlogSpotlightSection />
            </div>
          )}
        </main>

        <div
          className={`lg-scroll-reveal ${
            siteSettings.enableScrollReveal ? '' : 'is-visible'
          }`}
        >
          <Footer />
        </div>
      </div>
    </div>
  );
};
