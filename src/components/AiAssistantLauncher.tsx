import React from 'react';
import { Sparkles } from 'lucide-react';
import { usePortfolioI18n } from '../i18n/translations';
import { useSpaceStore } from '../store/useSpaceStore';

function toRgba(hex: string, alpha: number): string {
  const normalized = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : '06B6D4';
  const value = Number.parseInt(normalized, 16);
  const red = (value >> 16) & 255;
  const green = (value >> 8) & 255;
  const blue = value & 255;
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

/** Small always-available trigger; the heavier chat workspace loads only on demand. */
export const AiAssistantLauncher: React.FC = () => {
  const { isRtl, siteSettings } = usePortfolioI18n();
  const viewMode = useSpaceStore((state) => state.viewMode);
  const freeOrbit = useSpaceStore((state) => state.freeOrbit);
  const panelOpen = useSpaceStore((state) => state.panelOpen);
  const aiChatOpen = useSpaceStore((state) => state.aiChatOpen);
  const setAiChatOpen = useSpaceStore((state) => state.setAiChatOpen);

  if (!siteSettings.aiEnabled || !siteSettings.aiShowFloatingLauncher || aiChatOpen) {
    return null;
  }

  const assistantName = isRtl
    ? siteSettings.aiAssistantNameFa
    : siteSettings.aiAssistantNameEn;
  const accent = /^#[0-9a-f]{6}$/i.test(siteSettings.aiAccentColor)
    ? siteSettings.aiAccentColor
    : '#06B6D4';
  const position = siteSettings.aiWidgetPosition || 'auto';
  const positionClass =
    position === 'left'
      ? viewMode === '3D' && freeOrbit
        ? 'bottom-44 left-3.5 sm:bottom-48 sm:left-5'
        : viewMode === '3D'
          ? 'bottom-[4.5rem] left-3.5 xl:bottom-5 xl:left-5'
          : 'bottom-[max(1rem,env(safe-area-inset-bottom))] left-3.5 sm:bottom-5 sm:left-5'
      : position === 'right'
        ? viewMode === '3D'
          ? 'bottom-[4.5rem] right-3.5 xl:bottom-5 xl:right-5'
          : 'bottom-[max(1rem,env(safe-area-inset-bottom))] right-3.5 sm:bottom-5 sm:right-5'
        : viewMode === '3D'
          ? freeOrbit
            ? 'bottom-44 left-3.5 sm:bottom-48 sm:left-5'
            : 'bottom-[4.5rem] end-3.5 xl:bottom-5 xl:left-5 xl:right-auto'
          : 'bottom-[max(1rem,env(safe-area-inset-bottom))] end-3.5 sm:bottom-5 sm:end-5';
  const visibilityClass =
    viewMode === '3D'
      ? siteSettings.aiShowInNavbar
        ? 'hidden xl:inline-flex'
        : panelOpen
          ? 'hidden md:inline-flex'
          : 'inline-flex'
      : 'inline-flex';

  return (
    <button
      type="button"
      onClick={() => setAiChatOpen(true)}
      data-testid="ai-assistant-launcher"
      dir={isRtl ? 'rtl' : 'ltr'}
      aria-label={isRtl ? `باز کردن ${assistantName}` : `Open ${assistantName}`}
      title={assistantName}
      style={{
        borderColor: toRgba(accent, 0.55),
        boxShadow: `0 8px 28px ${toRgba(accent, 0.28)}`,
      }}
      className={`fixed z-30 ${visibilityClass} h-12 w-12 items-center justify-center gap-2 rounded-full border bg-[#050d1c]/95 p-0 text-xs font-semibold text-white backdrop-blur-md transition-transform hover:scale-[1.04] active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 lg:h-11 lg:w-auto lg:px-4 ${positionClass}`}
    >
      <Sparkles className="h-4.5 w-4.5 shrink-0 lg:h-4 lg:w-4" style={{ color: accent }} />
      <span className="hidden max-w-[160px] truncate lg:inline">{assistantName}</span>
    </button>
  );
};
