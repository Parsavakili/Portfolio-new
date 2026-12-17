import React, { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { usePortfolioI18n } from '../i18n/translations';
import { useAccessibleDialog } from '../utils/useAccessibleDialog';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
  iconClassName?: string;
  shortLabel?: boolean;
  tabIndex?: number;
  style?: React.CSSProperties;
}

/**
 * In-app install prompt for mobile & desktop PWA installation.
 * Hides cleanly once already running in standalone app mode.
 * Supports one-tap Chrome/Android install AND clear Persian/English
 * iOS Safari Share -> Add to Home Screen guide.
 */
export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  className = '',
  iconClassName,
  shortLabel = false,
  tabIndex,
  style,
}) => {
  const { canPrompt, isIos, isInstalled, promptInstall } = usePWAInstall();
  const { isRtl } = usePortfolioI18n();
  const isFa = isRtl;
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [fallbackGuideOpen, setFallbackGuideOpen] = useState(false);
  const guideDialogRef = useAccessibleDialog(iosGuideOpen || fallbackGuideOpen, () => {
    setIosGuideOpen(false);
    setFallbackGuideOpen(false);
  });

  if (isInstalled) return null;

  // Hide on desktop browsers that don't expose install prompt unless iOS/mobile compact menu wants instructions
  const showDirectPrompt = canPrompt;
  const isTouchViewport =
    typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

  if (!showDirectPrompt && !isIos && (compact || !isTouchViewport)) {
    return null;
  }

  const handleClick = async () => {
    if (showDirectPrompt) {
      await promptInstall();
      return;
    }
    if (isIos) {
      setIosGuideOpen(true);
      return;
    }
    setFallbackGuideOpen(true);
  };

  const resolvedIconClass = iconClassName || 'h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-300';

  return (
    <>
      <button
        type="button"
        tabIndex={tabIndex}
        onClick={() => void handleClick()}
        data-testid="pwa-install-btn"
        aria-label={isFa ? 'نصب وب‌اپلیکیشن روی گوشی' : 'Install Web App'}
        title={isFa ? 'نصب به‌عنوان اپلیکیشن موبایل (PWA)' : 'Install as App (PWA)'}
        style={style}
        className={
          className ||
          (compact
            ? 'lg-item inline-flex !h-[24px] w-[24px] !min-h-0 shrink-0 items-center justify-center rounded-full lg:!h-8 lg:w-8'
            : 'lg-item inline-flex !h-[28px] !min-h-0 items-center justify-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/12 px-2.5 py-1 text-[11px] font-medium text-cyan-800 hover:bg-cyan-500/20 dark:text-cyan-200')
        }
      >
        {compact ? (
          <Smartphone className={resolvedIconClass} />
        ) : (
          <Download className={resolvedIconClass} />
        )}
        {!compact && (
          <span className="truncate">
            {isFa
              ? shortLabel
                ? 'نصب اپلیکیشن'
                : 'نصب روی گوشی (وب‌اپلیکیشن)'
              : 'Install App'}
          </span>
        )}
      </button>

      {(iosGuideOpen || fallbackGuideOpen) && (
        <div
          ref={guideDialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={isFa ? 'راهنمای نصب وب‌اپلیکیشن' : 'Install Web App Guide'}
          dir={isFa ? 'rtl' : 'ltr'}
          onClick={() => {
            setIosGuideOpen(false);
            setFallbackGuideOpen(false);
          }}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="lg-panel-readable w-full max-w-sm rounded-3xl p-5 text-slate-100 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/12 pb-3">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-cyan-300" />
                <h3 className="text-sm font-bold text-white">
                  {isFa ? 'نصب اپلیکیشن روی موبایل' : 'Install on Your Device'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIosGuideOpen(false);
                  setFallbackGuideOpen(false);
                }}
                aria-label={isFa ? 'بستن' : 'Close'}
                className="lg-item inline-flex h-9 w-9 items-center justify-center"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {iosGuideOpen ? (
              <ol className="mt-4 space-y-3 text-xs leading-6 text-slate-200">
                <li className="flex items-start gap-2.5">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cyan-500/20 font-mono text-[11px] font-bold text-cyan-300">
                    1
                  </span>
                  <span>
                    {isFa ? (
                      <>
                        در مرورگر Safari دکمه <strong className="text-white">Share</strong> (آیکون{' '}
                        <Share className="inline h-3.5 w-3.5 text-cyan-300" />) را لمس کنید.
                      </>
                    ) : (
                      <>
                        Tap the <strong className="text-white">Share</strong> icon (
                        <Share className="inline h-3.5 w-3.5 text-cyan-300" />) in Safari.
                      </>
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cyan-500/20 font-mono text-[11px] font-bold text-cyan-300">
                    2
                  </span>
                  <span>
                    {isFa ? (
                      <>
                        گزینه <strong className="text-white">Add to Home Screen</strong> (
                        <PlusSquare className="inline h-3.5 w-3.5 text-emerald-300" />) را انتخاب کرده و{' '}
                        <strong className="text-white">Add</strong> را بزنید.
                      </>
                    ) : (
                      <>
                        Choose <strong className="text-white">Add to Home Screen</strong> (
                        <PlusSquare className="inline h-3.5 w-3.5 text-emerald-300" />) and tap{' '}
                        <strong className="text-white">Add</strong>.
                      </>
                    )}
                  </span>
                </li>
              </ol>
            ) : (
              <p className="mt-4 text-xs leading-6 text-slate-200">
                {isFa
                  ? 'از منوی سه‌نقطه مرورگر (Chrome / Edge / Samsung Internet) گزینه «Install app» یا «Add to Home screen» را بزنید تا سایت به‌صورت اپلیکیشن مستقل روی گوشی ذخیره شود.'
                  : 'Open your browser menu and select “Install app” or “Add to Home screen” to save this site as a standalone application.'}
              </p>
            )}

            <button
              type="button"
              onClick={() => {
                setIosGuideOpen(false);
                setFallbackGuideOpen(false);
              }}
              className="mt-5 min-h-[42px] w-full rounded-xl bg-cyan-500 px-4 py-2 text-xs font-bold text-[#02040a] hover:bg-cyan-400"
            >
              {isFa ? 'متوجه شدم' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
