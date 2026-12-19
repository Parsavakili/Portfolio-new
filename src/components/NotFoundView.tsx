import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Home,
  Languages as LanguagesIcon,
  Moon,
  ShoppingBag,
  Sun,
} from 'lucide-react';
import { usePortfolioI18n } from '../i18n/translations';
import { LiquidGlassSurface } from './LiquidGlassSurface';

interface NotFoundViewProps {
  requestedPath: string;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onGoHome: () => void;
  onGoStore: () => void;
  onGoBlog: () => void;
}

export const NotFoundView: React.FC<NotFoundViewProps> = ({
  requestedPath,
  theme,
  onToggleTheme,
  onGoHome,
  onGoStore,
  onGoBlog,
}) => {
  const { isRtl, t, data, toggleLanguage } = usePortfolioI18n();
  const BackIcon = isRtl ? ArrowRight : ArrowLeft;

  return (
    <div
      data-testid="not-found-view"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="pv-surface-canvas pcb-grid-bg relative flex min-h-dvh flex-col text-slate-900 transition-colors duration-200 dark:text-slate-100"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="absolute -top-28 start-[12%] h-[24rem] w-[24rem] rounded-full bg-cyan-500/14 blur-3xl dark:bg-cyan-500/12" />
        <div className="absolute bottom-0 end-[10%] h-[24rem] w-[24rem] rounded-full bg-emerald-500/12 blur-3xl dark:bg-[#10B981]/10" />
      </div>

      <div className="pwa-nav-safe-top relative z-10 px-3 pt-3 sm:px-6">
        <header className="mx-auto flex max-w-5xl items-center justify-between gap-2">
          <LiquidGlassSurface
            as="div"
            variant="adaptive"
            bezel={10}
            scale={20}
            className="inline-flex h-10 items-center rounded-full p-1"
          >
            <button
              type="button"
              onClick={onGoHome}
              className="lg-item typo-display inline-flex h-8 items-center gap-1.5 px-3 text-xs font-bold"
            >
              <span>{data.profile.name}</span>
            </button>
          </LiquidGlassSurface>

          <LiquidGlassSurface
            as="div"
            variant="adaptive"
            bezel={10}
            scale={20}
            className="typo-hud inline-flex h-10 items-center gap-0.5 rounded-full p-1"
          >
            <button
              type="button"
              onClick={toggleLanguage}
              aria-label={t.switchLangAria}
              title={t.switchLangTitle}
              className="lg-item inline-flex h-8 items-center gap-1 whitespace-nowrap px-2.5 text-[11px] font-semibold"
            >
              <LanguagesIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{t.switchLangShort}</span>
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                theme === 'dark' ? t.navbar.switchToLight : t.navbar.switchToDark
              }
              title={
                theme === 'dark' ? t.navbar.switchToLight : t.navbar.switchToDark
              }
              className="lg-item inline-flex h-8 w-8 items-center justify-center"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
          </LiquidGlassSurface>
        </header>
      </div>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <div className="lg-card-2d w-full max-w-lg rounded-3xl p-7 text-center sm:p-10">
          <p
            dir="ltr"
            className="typo-telemetry text-6xl font-extrabold tracking-tight text-cyan-600 sm:text-7xl dark:text-cyan-400"
          >
            404
          </p>
          <h1 className="typo-display mt-3 text-2xl font-extrabold text-slate-950 sm:text-3xl dark:text-white">
            {isRtl ? 'صفحه مورد نظر پیدا نشد' : 'Page Not Found'}
          </h1>
          <p className="mt-3 text-sm leading-7 text-slate-600 dark:text-slate-300">
            {isRtl
              ? 'نشانی واردشده وجود ندارد یا ممکن است جابه‌جا شده باشد.'
              : 'The address you requested does not exist or may have moved.'}
          </p>
          {requestedPath && (
            <p
              dir="ltr"
              className="mx-auto mt-4 inline-block max-w-full truncate rounded-xl border border-slate-200/80 bg-slate-100/80 px-3 py-1.5 font-mono text-xs text-slate-700 dark:border-white/10 dark:bg-slate-900/70 dark:text-slate-300"
            >
              {requestedPath}
            </p>
          )}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              data-testid="not-found-home-btn"
              onClick={onGoHome}
              className="lg-btn--prominent inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 text-xs font-bold"
            >
              <BackIcon className="h-4 w-4 shrink-0" />
              <Home className="h-3.5 w-3.5 shrink-0" />
              <span>{isRtl ? 'بازگشت به صفحه اصلی' : 'Back to Home'}</span>
            </button>
            <button
              type="button"
              onClick={onGoStore}
              className="lg-btn--adaptive inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
            >
              <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
              <span>{isRtl ? 'فروشگاه' : 'Store'}</span>
            </button>
            <button
              type="button"
              onClick={onGoBlog}
              className="lg-btn--adaptive inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold"
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              <span>{isRtl ? 'وبلاگ' : 'Blog'}</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
