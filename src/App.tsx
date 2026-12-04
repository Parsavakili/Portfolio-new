import { useEffect, useState } from 'react';
import type { ImageAsset, ProjectItem } from './data/portfolio';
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
import { ElectronicsScene3D } from './components/ElectronicsScene3D';
import { ScrollCircuitRail } from './components/ScrollCircuitRail';

interface LightboxState {
  images: ImageAsset[];
  index: number;
}

export function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window === 'undefined') return 'dark';
    try {
      return localStorage.getItem('pv-theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [effects3D, setEffects3D] = useState<boolean>(true);
  const [selectedProject, setSelectedProject] = useState<ProjectItem | null>(null);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('pv-theme', theme);
    } catch {
      // Ignore storage write errors in restricted iframes
    }
  }, [theme]);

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
      { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const openLightbox = (images: ImageAsset[], index = 0) => {
    setLightbox({ images, index });
  };

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-slate-900 transition-colors duration-200 dark:bg-[#0A0E17] dark:text-slate-100">
      {/* Full-Viewport Scroll-Driven 3D Electronic Components Scene */}
      <ElectronicsScene3D theme={theme} enabled={effects3D} />

      {/* Top Scroll Progress Trace & Desktop Section Waypoint Rail */}
      <ScrollCircuitRail />

      {/* Semantic Foreground DOM Layer */}
      <div className="relative z-10">
        <Navbar
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          effects3D={effects3D}
          onToggle3D={() => setEffects3D((prev) => !prev)}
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
            <WorkshopsSection onOpenLightbox={openLightbox} effects3D={effects3D} />
          </div>

          <div className="reveal-section">
            <EducationSkillsSection />
          </div>

          <div className="reveal-section">
            <CertificationsSection onOpenLightbox={openLightbox} effects3D={effects3D} />
          </div>

          <div className="reveal-section">
            <TestimonialSection onOpenLightbox={openLightbox} effects3D={effects3D} />
          </div>

          <div className="reveal-section">
            <ContactSection />
          </div>
        </main>

        <Footer />
      </div>

      <ProjectDetailModal
        project={selectedProject}
        onClose={() => setSelectedProject(null)}
        onOpenLightbox={openLightbox}
      />

      {lightbox && (
        <LightboxModal
          images={lightbox.images}
          initialIndex={lightbox.index}
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
}

export default App;
