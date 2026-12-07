import React from 'react';
import { ArrowUp, Settings } from 'lucide-react';
import { usePortfolioI18n } from '../i18n/translations';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';

export const Footer: React.FC = () => {
  const { t, data, footerCopyright } = usePortfolioI18n();
  const openAdminModal = useSiteSettingsStore((s) => s.openAdminModal);
  const profile = data.profile;

  return (
    <footer className="border-t border-slate-200/80 bg-white py-8 dark:border-slate-800/80 dark:bg-[#0A0E17]">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-center sm:flex-row sm:px-6 sm:text-start lg:px-8">
        <p className="font-mono text-xs text-slate-600 dark:text-slate-400">
          {footerCopyright}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-medium text-slate-600 dark:text-slate-400">
          <a
            href={profile.linkedin}
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors hover:text-cyan-700 dark:hover:text-[#00E5FF]"
          >
            {t.contact.linkedin}
          </a>
          <a
            href={profile.telegram}
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors hover:text-sky-600 dark:hover:text-sky-400"
          >
            {t.contact.telegram}
          </a>
          <a
            href={profile.instagram}
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors hover:text-amber-600 dark:hover:text-amber-400"
          >
            {t.contact.instagram}
          </a>
          <a
            href={profile.github}
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors hover:text-cyan-700 dark:hover:text-[#00E5FF]"
          >
            {t.contact.github}
          </a>
          <a
            href={`mailto:${profile.email}`}
            className="transition-colors hover:text-cyan-700 dark:hover:text-[#00E5FF]"
          >
            {t.footer.email}
          </a>
          <a
            href={`tel:${profile.phone}`}
            dir="ltr"
            className="font-mono tabular-nums transition-colors hover:text-emerald-600 dark:hover:text-[#10B981]"
          >
            {profile.phoneDisplay}
          </a>
          <button
            type="button"
            onClick={openAdminModal}
            className="inline-flex items-center gap-1 transition-colors hover:text-cyan-700 dark:hover:text-[#00E5FF]"
          >
            <Settings className="h-3.5 w-3.5" />
            {t.adminLabel}
          </button>
          <a
            href="#about"
            className="inline-flex items-center gap-1 font-mono text-slate-700 transition-colors hover:text-cyan-700 dark:text-slate-300 dark:hover:text-[#00E5FF]"
          >
            {t.footer.top}
            <ArrowUp className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </footer>
  );
};
