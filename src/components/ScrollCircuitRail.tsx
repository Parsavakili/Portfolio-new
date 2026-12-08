import React, { useEffect, useMemo, useState } from 'react';
import { usePortfolioI18n } from '../i18n/translations';
import { LiquidGlassSurface } from './LiquidGlassSurface';

export const ScrollCircuitRail: React.FC = () => {
  const { t, isRtl, siteSettings } = usePortfolioI18n();
  const [progress, setProgress] = useState(0);
  const [activeId, setActiveId] = useState('about');

  const visibleWaypoints = useMemo(
    () =>
      t.rail.waypoints.filter((wp) => {
        if (wp.id === 'projects') return siteSettings.showProjects;
        if (wp.id === 'experience') return siteSettings.showExperience;
        if (wp.id === 'teaching') return siteSettings.showWorkshops;
        if (wp.id === 'skills') return siteSettings.showSkillsEdu;
        if (wp.id === 'certifications') return siteSettings.showCertifications;
        if (wp.id === 'testimonials') return siteSettings.showTestimonials;
        if (wp.id === 'contact') return siteSettings.showContact;
        return true;
      }),
    [t.rail.waypoints, siteSettings]
  );

  useEffect(() => {
    const handleScroll = () => {
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      setProgress(ratio);

      const triggerY = window.scrollY + window.innerHeight * 0.35;
      let current: string = visibleWaypoints[0]?.id ?? 'about';
      for (const wp of visibleWaypoints) {
        const el = document.getElementById(wp.id);
        if (el && el.offsetTop <= triggerY) {
          current = wp.id;
        }
      }
      setActiveId(current);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [visibleWaypoints]);

  return (
    <>
      {/* Ultra-thin copper/cyan top scroll progress trace */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed left-0 right-0 top-0 z-50 h-[2px] bg-transparent"
      >
        <div
          style={{
            transform: `scaleX(${progress})`,
            transformOrigin: isRtl ? '100% 50%' : '0% 50%',
          }}
          className="h-full w-full bg-gradient-to-r from-cyan-500 via-cyan-400 to-[#10B981] transition-transform duration-75"
        />
      </div>

      {/* Edge Floating Liquid Glass Section Waypoint Capsule (2XL desktop) */}
      <div className="pointer-events-none fixed end-3 top-1/2 z-30 hidden -translate-y-1/2 2xl:block">
        <LiquidGlassSurface
          as="nav"
          aria-label={t.rail.aria}
          variant="adaptive"
          bezel={8}
          scale={18}
          className="pointer-events-auto flex flex-col items-center gap-2 rounded-full px-1.5 py-2.5"
        >
          {visibleWaypoints.map((wp) => {
            const active = activeId === wp.id;
            return (
              <a
                key={wp.id}
                href={`#${wp.id}`}
                title={wp.label}
                className="group relative flex items-center justify-center p-0.5 focus:outline-none"
              >
                <span
                  className={`pointer-events-none absolute end-full me-2.5 whitespace-nowrap rounded-full border border-slate-300/80 bg-white/95 px-2.5 py-0.5 font-mono text-[10px] font-medium text-slate-800 opacity-0 shadow-md transition-opacity group-hover:opacity-100 dark:border-white/18 dark:bg-slate-950/90 dark:text-slate-100 ${
                    active ? 'font-semibold text-cyan-700 dark:text-cyan-300' : ''
                  }`}
                >
                  {wp.label}
                </span>
                <span
                  className={`block rounded-full transition-all duration-200 ${
                    active
                      ? 'h-2.5 w-2.5 scale-110 bg-cyan-500 shadow-[0_0_8px_rgb(var(--accent-rgb)/0.75)] dark:bg-cyan-400'
                      : 'h-2 w-2 border border-slate-400/80 bg-slate-300/40 group-hover:border-cyan-500 dark:border-white/40 dark:bg-white/15 dark:group-hover:border-cyan-400'
                  }`}
                />
              </a>
            );
          })}
        </LiquidGlassSurface>
      </div>
    </>
  );
};
