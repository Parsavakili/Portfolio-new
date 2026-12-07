import React, { useEffect, useState } from 'react';
import { usePortfolioI18n } from '../i18n/translations';

const WAYPOINT_IDS = [
  'about',
  'projects',
  'experience',
  'teaching',
  'skills',
  'certifications',
  'testimonials',
  'contact',
] as const;

export const ScrollCircuitRail: React.FC = () => {
  const { t, isRtl } = usePortfolioI18n();
  const [progress, setProgress] = useState(0);
  const [activeId, setActiveId] = useState('about');

  useEffect(() => {
    const handleScroll = () => {
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      setProgress(ratio);

      const triggerY = window.scrollY + window.innerHeight * 0.35;
      let current: string = WAYPOINT_IDS[0];
      for (const id of WAYPOINT_IDS) {
        const el = document.getElementById(id);
        if (el && el.offsetTop <= triggerY) {
          current = id;
        }
      }
      setActiveId(current);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <>
      {/* Ultra-thin copper/cyan top scroll progress trace */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed left-0 right-0 top-16 z-40 h-[2px] bg-transparent"
      >
        <div
          style={{
            transform: `scaleX(${progress})`,
            transformOrigin: isRtl ? '100% 50%' : '0% 50%',
          }}
          className="h-full w-full bg-gradient-to-r from-[#00E5FF] via-cyan-400 to-[#10B981] transition-transform duration-75"
        />
      </div>

      {/* Edge PCB Trace Section Waypoints (XL desktop only, unobtrusive) */}
      <nav
        aria-label={t.rail.aria}
        className="fixed end-4 top-1/2 z-30 hidden -translate-y-1/2 flex-col items-end gap-2.5 2xl:flex"
      >
        {t.rail.waypoints.map((wp) => {
          const active = activeId === wp.id;
          return (
            <a
              key={wp.id}
              href={`#${wp.id}`}
              className="group flex items-center gap-2 py-0.5 text-end focus:outline-none"
            >
              <span
                className={`font-mono text-[10px] tracking-tight transition-all duration-150 ${
                  active
                    ? 'translate-x-0 font-semibold text-cyan-700 opacity-100 dark:text-[#00E5FF]'
                    : 'text-slate-500 opacity-0 group-hover:opacity-100 dark:text-slate-400'
                }`}
              >
                {wp.label}
              </span>
              <span
                className={`block transition-all duration-200 ${
                  active
                    ? 'h-2.5 w-2.5 rotate-45 border border-cyan-600 bg-[#00E5FF] dark:border-[#00E5FF]'
                    : 'h-2 w-2 rounded-full border border-slate-400 bg-transparent group-hover:border-[#00E5FF] dark:border-slate-600'
                }`}
              />
            </a>
          );
        })}
      </nav>
    </>
  );
};
