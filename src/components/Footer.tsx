import React from 'react';
import { ArrowUp, Settings } from 'lucide-react';
import { usePortfolioI18n } from '../i18n/translations';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';
import { LiquidGlassSurface } from './LiquidGlassSurface';

export const Footer: React.FC = () => {
  const { t, data, footerCopyright, siteSettings } = usePortfolioI18n();
  const openAdminModal = useSiteSettingsStore((s) => s.openAdminModal);
  const profile = data.profile;

  const hasActions =
    siteSettings.showFooterSocials ||
    siteSettings.showFooterContact ||
    siteSettings.showFooterBackToTop;

  return (
    <footer className="px-4 pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+4.5rem))] pt-4 sm:px-6 lg:px-8 lg:pb-[max(4.5rem,env(safe-area-inset-bottom))]">
      <LiquidGlassSurface
        as="div"
        variant="adaptive"
        bezel={14}
        scale={22}
        className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 rounded-2xl px-5 py-4 text-center sm:flex-row sm:rounded-full sm:py-2.5 sm:text-start"
      >
        <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
          {footerCopyright}
        </p>

        {hasActions && (
          <div className="typo-hud flex flex-wrap items-center justify-center gap-1 text-xs font-semibold">
            {siteSettings.showFooterSocials && (
              <>
                {siteSettings.showLinkedin && profile.linkedin && (
                  <a
                    href={profile.linkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="lg-item px-2.5 py-1"
                  >
                    {t.contact.linkedin}
                  </a>
                )}
                {siteSettings.showTelegram && profile.telegram && (
                  <a
                    href={profile.telegram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="lg-item px-2.5 py-1"
                  >
                    {t.contact.telegram}
                  </a>
                )}
                {siteSettings.showInstagram && profile.instagram && (
                  <a
                    href={profile.instagram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="lg-item px-2.5 py-1"
                  >
                    {t.contact.instagram}
                  </a>
                )}
                {siteSettings.showGithub && profile.github && (
                  <a
                    href={profile.github}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="lg-item px-2.5 py-1"
                  >
                    {t.contact.github}
                  </a>
                )}
              </>
            )}
            {siteSettings.showFooterContact && (
              <>
                {siteSettings.showEmail && profile.email && (
                  <a
                    href={`mailto:${profile.email}`}
                    className="lg-item px-2.5 py-1"
                  >
                    {t.footer.email}
                  </a>
                )}
                {siteSettings.showPhone && profile.phone && (
                  <a
                    href={`tel:${profile.phone}`}
                    dir="ltr"
                    className="lg-item typo-spec px-2.5 py-1 tabular-nums"
                  >
                    {profile.phoneDisplay}
                  </a>
                )}
              </>
            )}
            {siteSettings.showFooterBackToTop && (
              <a
                href="#about"
                className="lg-item lg-item--active inline-flex items-center gap-1 px-2.5 py-1 font-mono"
              >
                {t.footer.top}
                <ArrowUp className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}
      </LiquidGlassSurface>

      {/* Discreet owner-only console trigger at the very end of the 2D page */}
      <div className="mx-auto mt-3 flex max-w-6xl justify-center">
        <button
          type="button"
          onClick={openAdminModal}
          aria-label={t.adminAria}
          title={t.adminTitle}
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-slate-400/50 transition-opacity hover:text-slate-600 hover:opacity-100 focus-visible:opacity-100 dark:text-slate-500/40 dark:hover:text-slate-300"
        >
          <Settings className="h-2.5 w-2.5" />
          <span>{t.adminLabel}</span>
        </button>
      </div>
    </footer>
  );
};
