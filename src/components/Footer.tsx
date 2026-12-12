import React from 'react';
import { ArrowUp, Settings } from 'lucide-react';
import { usePortfolioI18n } from '../i18n/translations';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';
import { LiquidGlassSurface } from './LiquidGlassSurface';

export const Footer: React.FC = () => {
  const { t, data, footerCopyright } = usePortfolioI18n();
  const openAdminModal = useSiteSettingsStore((s) => s.openAdminModal);
  const profile = data.profile;

  return (
    <footer className="px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-4 sm:px-6 lg:px-8">
      <LiquidGlassSurface
        as="div"
        variant="adaptive"
        bezel={14}
        scale={22}
        className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 rounded-2xl px-5 py-4 text-center sm:flex-row sm:rounded-full sm:py-2.5 sm:text-start"
      >
        <p className="font-mono text-xs text-slate-700 dark:text-slate-300">
          {footerCopyright}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-1 text-xs font-medium">
          <a
            href={profile.linkedin}
            target="_blank"
            rel="noopener noreferrer"
            className="lg-item px-2.5 py-1"
          >
            {t.contact.linkedin}
          </a>
          <a
            href={profile.telegram}
            target="_blank"
            rel="noopener noreferrer"
            className="lg-item px-2.5 py-1"
          >
            {t.contact.telegram}
          </a>
          <a
            href={profile.instagram}
            target="_blank"
            rel="noopener noreferrer"
            className="lg-item px-2.5 py-1"
          >
            {t.contact.instagram}
          </a>
          <a
            href={profile.github}
            target="_blank"
            rel="noopener noreferrer"
            className="lg-item px-2.5 py-1"
          >
            {t.contact.github}
          </a>
          <a
            href={`mailto:${profile.email}`}
            className="lg-item px-2.5 py-1"
          >
            {t.footer.email}
          </a>
          <a
            href={`tel:${profile.phone}`}
            dir="ltr"
            className="lg-item px-2.5 py-1 font-mono tabular-nums"
          >
            {profile.phoneDisplay}
          </a>
          <button
            type="button"
            onClick={openAdminModal}
            className="lg-item inline-flex items-center gap-1 px-2.5 py-1"
          >
            <Settings className="h-3.5 w-3.5" />
            {t.adminLabel}
          </button>
          <a
            href="#about"
            className="lg-item lg-item--active inline-flex items-center gap-1 px-2.5 py-1 font-mono"
          >
            {t.footer.top}
            <ArrowUp className="h-3.5 w-3.5" />
          </a>
        </div>
      </LiquidGlassSurface>
    </footer>
  );
};
