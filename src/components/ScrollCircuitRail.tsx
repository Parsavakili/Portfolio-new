import React, { useEffect, useState } from 'react';

const WAYPOINTS = [
  { id: 'about', label: 'About' },
  { id: 'projects', label: 'Projects' },
  { id: 'experience', label: 'Experience' },
  { id: 'teaching', label: 'Teaching' },
  { id: 'skills', label: 'Skills' },
  { id: 'certifications', label: 'Certs' },
  { id: 'testimonials', label: 'Review' },
  { id: 'contact', label: 'Contact' },
];

export const ScrollCircuitRail: React.FC = () => {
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
      let current = WAYPOINTS[0].id;
      for (const wp of WAYPOINTS) {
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
  }, []);

  return (
    <>
      {/* Ultra-thin copper/cyan top scroll progress trace */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed left-0 right-0 top-16 z-40 h-[2px] bg-transparent"
      >
        <div
          style={{ transform: `scaleX(${progress})`, transformOrigin: '0% 50%' }}
          className="h-full w-full bg-gradient-to-r from-[#00E5FF] via-cyan-400 to-[#10B981] transition-transform duration-75"
        />
      </div>

      {/* Right-edge PCB Trace Section Waypoints (XL desktop only, unobtrusive) */}
      <nav
        aria-label="Section scroll rail"
        className="fixed right-4 top-1/2 z-30 hidden -translate-y-1/2 flex-col items-end gap-2.5 2xl:flex"
      >
        {WAYPOINTS.map((wp) => {
          const active = activeId === wp.id;
          return (
            <a
              key={wp.id}
              href={`#${wp.id}`}
              className="group flex items-center gap-2 py-0.5 text-right focus:outline-none"
            >
              <span
                className={`font-mono text-[10px] tracking-tight transition-all duration-150 ${
                  active
                    ? 'translate-x-0 font-semibold text-cyan-700 opacity-100 dark:text-[#00E5FF]'
                    : 'translate-x-1 text-slate-500 opacity-0 group-hover:translate-x-0 group-hover:opacity-100 dark:text-slate-400'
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
