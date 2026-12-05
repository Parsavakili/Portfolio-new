import React, { useState } from 'react';
import { Box, Download, Linkedin, Mail, Menu, Moon, Sun, X } from 'lucide-react';
import { PROFILE } from '../data/portfolio';

interface NavbarProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  effects3D: boolean;
  onToggle3D: () => void;
  onLaunchSpace3D?: () => void;
}

const NAV_LINKS = [
  { label: 'About', href: '#about' },
  { label: 'Projects', href: '#projects' },
  { label: 'Experience', href: '#experience' },
  { label: 'Teaching', href: '#teaching' },
  { label: 'Certifications', href: '#certifications' },
  { label: 'Testimonials', href: '#testimonials' },
  { label: 'Contact', href: '#contact' },
];

export const Navbar: React.FC<NavbarProps> = ({
  theme,
  onToggleTheme,
  effects3D,
  onToggle3D,
  onLaunchSpace3D,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 transition-colors dark:border-slate-800/90 dark:bg-[#0A0E17]/95">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand Wordmark */}
        <a
          href="#about"
          className="shrink-0 whitespace-nowrap text-base font-semibold tracking-tight text-slate-900 transition-colors hover:text-cyan-600 dark:text-white dark:hover:text-[#00E5FF]"
        >
          {PROFILE.name}
        </a>

        {/* Desktop Nav Links */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-5 lg:flex">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="shrink-0 whitespace-nowrap text-sm font-medium text-slate-600 transition-colors hover:text-slate-950 dark:text-slate-300 dark:hover:text-[#00E5FF]"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-2">
          <a
            href={PROFILE.linkedin}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="LinkedIn Profile"
            title="LinkedIn"
            className="hidden h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-cyan-500/60 hover:text-cyan-600 sm:inline-flex dark:border-slate-800 dark:text-slate-300 dark:hover:border-[#00E5FF]/50 dark:hover:text-[#00E5FF]"
          >
            <Linkedin className="h-4 w-4" />
          </a>

          <a
            href={`mailto:${PROFILE.email}`}
            aria-label="Send Email"
            title={PROFILE.email}
            className="hidden h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-cyan-500/60 hover:text-cyan-600 sm:inline-flex dark:border-slate-800 dark:text-slate-300 dark:hover:border-[#00E5FF]/50 dark:hover:text-[#00E5FF]"
          >
            <Mail className="h-4 w-4" />
          </a>

          {onLaunchSpace3D ? (
            <button
              type="button"
              onClick={onLaunchSpace3D}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-cyan-500/70 bg-cyan-50 px-3 text-xs font-semibold text-cyan-800 transition-colors hover:bg-cyan-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] dark:border-[#22d3ee]/60 dark:bg-[#22d3ee]/15 dark:text-[#22d3ee] dark:hover:bg-[#22d3ee]/25"
            >
              <Box className="h-3.5 w-3.5" />
              <span>3D View</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggle3D}
              aria-label={effects3D ? 'Disable 3D effects' : 'Enable 3D effects'}
              aria-pressed={effects3D}
              title={effects3D ? '3D Scene: On' : '3D Scene: Off'}
              className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 font-mono text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] ${
                effects3D
                  ? 'border-cyan-500/60 bg-cyan-50 text-cyan-800 dark:border-[#00E5FF]/50 dark:bg-[#00E5FF]/10 dark:text-[#00E5FF]'
                  : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Box className="h-3.5 w-3.5" />
              <span>3D</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 transition-colors hover:border-cyan-500/60 hover:text-cyan-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] dark:border-slate-800 dark:text-slate-300 dark:hover:border-[#00E5FF]/50 dark:hover:text-[#00E5FF]"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <a
            href={PROFILE.cvUrl}
            download={PROFILE.cvFilename}
            className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-cyan-700 sm:inline-flex dark:bg-[#00E5FF] dark:text-[#0A0E17] dark:hover:bg-cyan-300"
          >
            <Download className="h-3.5 w-3.5" />
            Download CV
          </a>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 lg:hidden dark:border-slate-800 dark:text-slate-200"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 pb-5 pt-3 lg:hidden dark:border-slate-800 dark:bg-[#0A0E17]">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-slate-800/70 dark:hover:text-[#00E5FF]"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <a
              href={PROFILE.cvUrl}
              download={PROFILE.cvFilename}
              onClick={() => setMobileOpen(false)}
              className="inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white dark:bg-[#00E5FF] dark:text-[#0A0E17]"
            >
              <Download className="h-4 w-4" />
              Download CV
            </a>
            <a
              href={PROFILE.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 dark:border-slate-800 dark:text-slate-200"
              aria-label="LinkedIn"
            >
              <Linkedin className="h-4 w-4" />
            </a>
            <a
              href={`mailto:${PROFILE.email}`}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 dark:border-slate-800 dark:text-slate-200"
              aria-label="Email"
            >
              <Mail className="h-4 w-4" />
            </a>
          </div>
        </div>
      )}
    </header>
  );
};
