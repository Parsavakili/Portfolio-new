import React from 'react';
import { ArrowUp } from 'lucide-react';
import { PROFILE } from '../data/portfolio';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-slate-200/80 bg-white py-8 dark:border-slate-800/80 dark:bg-[#0A0E17]">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-center sm:flex-row sm:px-6 sm:text-left lg:px-8">
        <p className="font-mono text-xs text-slate-600 dark:text-slate-400">
          © 2026 Parsa Vakili — Engineered with precision.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-medium text-slate-600 dark:text-slate-400">
          <a
            href={PROFILE.linkedin}
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors hover:text-cyan-700 dark:hover:text-[#00E5FF]"
          >
            LinkedIn
          </a>
          <a
            href={PROFILE.telegram}
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors hover:text-sky-600 dark:hover:text-sky-400"
          >
            Telegram
          </a>
          <a
            href={PROFILE.instagram}
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors hover:text-amber-600 dark:hover:text-amber-400"
          >
            Instagram
          </a>
          <a
            href={PROFILE.github}
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors hover:text-cyan-700 dark:hover:text-[#00E5FF]"
          >
            GitHub
          </a>
          <a
            href={`mailto:${PROFILE.email}`}
            className="transition-colors hover:text-cyan-700 dark:hover:text-[#00E5FF]"
          >
            Email
          </a>
          <a
            href={`tel:${PROFILE.phone}`}
            dir="ltr"
            className="font-mono tabular-nums transition-colors hover:text-emerald-600 dark:hover:text-[#10B981]"
          >
            {PROFILE.phoneDisplay}
          </a>
          <a
            href="#about"
            className="inline-flex items-center gap-1 font-mono text-slate-700 transition-colors hover:text-cyan-700 dark:text-slate-300 dark:hover:text-[#00E5FF]"
          >
            Top
            <ArrowUp className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </footer>
  );
};
