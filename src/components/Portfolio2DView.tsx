import React, { lazy, Suspense, useEffect } from 'react';
import type { ImageAsset, ProjectItem } from '../data/portfolio';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';
import { Navbar } from './Navbar';
import { Hero } from './Hero';
import { ProjectsSection } from './ProjectsSection';
import { ExperienceSection } from './ExperienceSection';
import { WorkshopsSection } from './WorkshopsSection';
import { EducationSkillsSection } from './EducationSkillsSection';
import { CertificationsSection } from './CertificationsSection';
import { TestimonialSection } from './TestimonialSection';
import { ContactSection } from './ContactSection';
import { CustomSectionsView } from './CustomSectionsView';
import { Footer } from './Footer';
import { ScrollCircuitRail } from './ScrollCircuitRail';

const LazyElectronicsScene3D = lazy(() =>
  import('./ElectronicsScene3D').then((m) => ({
    default: m.ElectronicsScene3D,
  }))
);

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
  const siteSettings = useSiteSettingsStore((s) => s.settings);

  useEffect(() => {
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
  }, [
    siteSettings.showProjects,
    siteSettings.showExperience,
    siteSettings.showWorkshops,
    siteSettings.showSkillsEdu,
    siteSettings.showCertifications,
    siteSettings.showTestimonials,
    siteSettings.showContact,
    siteSettings.showCustomSections,
  ]);

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#F8FAFC] pcb-grid-bg text-slate-900 transition-colors duration-200 dark:bg-[#0A0E17] dark:text-slate-100">
      {/* Ambient optical glow orbs so Liquid Glass surfaces & refracting rims have rich gradients to bend */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="absolute -top-28 start-[8%] h-[28rem] w-[28rem] rounded-full bg-cyan-500/14 blur-3xl dark:bg-cyan-500/12" />
        <div className="absolute top-[36%] -end-24 h-[26rem] w-[26rem] rounded-full bg-emerald-500/12 blur-3xl dark:bg-[#10B981]/10" />
        <div className="absolute bottom-[12%] start-[22%] h-[24rem] w-[24rem] rounded-full bg-sky-500/10 blur-3xl dark:bg-cyan-400/8" />
      </div>

      {effects3D && (
        <Suspense fallback={null}>
          <LazyElectronicsScene3D theme={theme} enabled={effects3D} />
        </Suspense>
      )}
      <ScrollCircuitRail />

      <div className="relative z-10">
        <Navbar
          theme={theme}
          onToggleTheme={onToggleTheme}
          effects3D={effects3D}
          onToggle3D={onToggle3D}
          onLaunchSpace3D={onLaunchSpace3D}
        />

        <main>
          <Hero onOpenLightbox={onOpenLightbox} effects3D={effects3D} />

          {siteSettings.showProjects && (
            <div className="reveal-section">
              <ProjectsSection
                onSelectProject={onSelectProject}
                onOpenLightbox={onOpenLightbox}
                effects3D={effects3D}
              />
            </div>
          )}

          {siteSettings.showExperience && (
            <div className="reveal-section">
              <ExperienceSection />
            </div>
          )}

          {siteSettings.showWorkshops && (
            <div className="reveal-section">
              <WorkshopsSection
                onOpenLightbox={onOpenLightbox}
                effects3D={effects3D}
              />
            </div>
          )}

          {siteSettings.showSkillsEdu && (
            <div className="reveal-section">
              <EducationSkillsSection />
            </div>
          )}

          {siteSettings.showCertifications && (
            <div className="reveal-section">
              <CertificationsSection
                onOpenLightbox={onOpenLightbox}
                effects3D={effects3D}
              />
            </div>
          )}

          {siteSettings.showTestimonials && (
            <div className="reveal-section">
              <TestimonialSection
                onOpenLightbox={onOpenLightbox}
                effects3D={effects3D}
              />
            </div>
          )}

          {siteSettings.showCustomSections && (
            <div className="reveal-section">
              <CustomSectionsView onOpenLightbox={onOpenLightbox} />
            </div>
          )}

          {siteSettings.showContact && (
            <div className="reveal-section">
              <ContactSection />
            </div>
          )}
        </main>

        <Footer />
      </div>
    </div>
  );
};
