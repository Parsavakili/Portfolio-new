import React from 'react';
import { Brain } from 'lucide-react';
import { usePortfolioI18n } from '../i18n/translations';
import { useSpaceStore } from '../store/useSpaceStore';
import { resolveMagmaAssistantName } from './chat/MagmaMascot';

/** Sculptural OLED low-power launcher; the heavier chat workspace loads only on demand. */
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

  const assistantName = resolveMagmaAssistantName(
    isRtl ? siteSettings.aiAssistantNameFa : siteSettings.aiAssistantNameEn,
    isRtl
  );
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
      className={`magma-launcher-3d fixed z-30 ${visibilityClass} h-[34px] w-[34px] !min-h-0 items-center justify-center gap-2 rounded-full p-0 text-xs font-bold text-[#F4F4F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A36] focus-visible:ring-offset-2 focus-visible:ring-offset-[#07070A] lg:h-10 lg:w-auto lg:px-3 ${positionClass}`}
    >
      <Brain className="h-4 w-4 shrink-0 text-[#FF5A36]" aria-hidden="true" />
      <span
        className={`hidden max-w-[160px] truncate lg:inline ${
          isRtl ? 'magma-display-fa text-[13px]' : 'magma-tech-en text-[13px]'
        }`}
      >
        {assistantName}
      </span>
    </button>
  );
};
