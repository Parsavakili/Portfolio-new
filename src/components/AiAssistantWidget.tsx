import React, { Suspense, lazy } from 'react';
import { Brain } from 'lucide-react';
import { usePortfolioI18n } from '../i18n/translations';
import { useSpaceStore } from '../store/useSpaceStore';
import { resolveMagmaAssistantName } from './chat/MagmaMascot';
import { computeWidgetLayoutClasses } from './ai-assistant/launcherLayout';

const LazyAiAssistantDialog = lazy(() => import('./ai-assistant/AiAssistantDialog'));

export { normalizePersianMarkdown } from './ai-assistant/markdownNormalize';

export const AiAssistantWidget: React.FC<{ hideLauncher?: boolean }> = ({
  hideLauncher = false,
}) => {
  const { isRtl, siteSettings } = usePortfolioI18n();
  const viewMode = useSpaceStore((s) => s.viewMode);
  const freeOrbit = useSpaceStore((s) => s.freeOrbit);
  const panelOpen = useSpaceStore((s) => s.panelOpen);
  const aiChatOpen = useSpaceStore((s) => s.aiChatOpen);
  const setAiChatOpen = useSpaceStore((s) => s.setAiChatOpen);

  if (!siteSettings.aiEnabled) {
    return null;
  }

  const assistantName = resolveMagmaAssistantName(
    isRtl ? siteSettings.aiAssistantNameFa : siteSettings.aiAssistantNameEn,
    isRtl
  );
  const layout = computeWidgetLayoutClasses({
    posChoice: siteSettings.aiWidgetPosition,
    viewMode,
    freeOrbit,
    aiShowInNavbar: Boolean(siteSettings.aiShowInNavbar),
    panelOpen,
    isRtl,
  });

  return (
    <>
      {!hideLauncher && !aiChatOpen && siteSettings.aiShowFloatingLauncher && (
        <button
          type="button"
          onClick={() => setAiChatOpen(true)}
          data-testid="ai-assistant-launcher"
          dir={isRtl ? 'rtl' : 'ltr'}
          aria-label={isRtl ? `باز کردن ${assistantName}` : `Open ${assistantName}`}
          title={assistantName}
          className={`magma-launcher-3d fixed z-30 ${layout.launcherVisibilityClass} h-[34px] w-[34px] !min-h-0 items-center justify-center gap-2 rounded-full p-0 text-xs font-bold text-[#F4F4F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A36] focus-visible:ring-offset-2 focus-visible:ring-offset-[#07070A] lg:h-10 lg:w-auto lg:px-3 ${layout.launcherPosClass}`}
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
      )}

      {aiChatOpen && (
        <Suspense fallback={null}>
          <LazyAiAssistantDialog />
        </Suspense>
      )}
    </>
  );
};
